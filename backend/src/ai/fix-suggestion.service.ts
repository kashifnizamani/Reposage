import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI, Type } from '@google/genai';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  EmptyAiResponseError,
  toAiHttpException,
  withGeminiRetry,
} from './gemini-errors.util';

/** What the "Show me the fix" panel displays. Saved on the issue as JSON. */
export interface FixSuggestion {
  /** What is wrong, in simple words. */
  summary: string;
  /** What could go wrong in real life. */
  whyItMatters: string;
  /** Short steps the student can follow. */
  steps: string[];
  /** The exact lines from the repository (taken by RepoSage, never by the AI). */
  originalCode: string | null;
  originalStartLine: number | null;
  /** The same lines, fixed by the AI (null when no code change is suggested). */
  fixedCode: string | null;
  /** One short explanation per change. */
  changes: string[];
  /** What to check after applying the fix (may be empty). */
  caution: string;
  language: string;
  model: string;
  generatedAt: string;
}

export interface FixIssue {
  id: string;
  tool: string;
  category: string;
  severity: string;
  ruleId: string | null;
  title: string;
  description: string;
  filePath: string;
  line: number | null;
  endLine: number | null;
  relatedFile: string | null;
  snippet: string | null;
  snippetStartLine: number | null;
}

const MAX_BLOCK_LINES = 25;

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  py: 'python',
  java: 'java',
  go: 'go',
  rb: 'ruby',
  php: 'php',
  cs: 'csharp',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  rs: 'rust',
  kt: 'kotlin',
  swift: 'swift',
  html: 'html',
  css: 'css',
  json: 'json',
  yml: 'yaml',
  yaml: 'yaml',
  sh: 'bash',
  sql: 'sql',
  vue: 'vue',
};

export function languageOf(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  return LANGUAGE_BY_EXTENSION[ext] ?? 'text';
}

/**
 * The block of code the AI is asked to rewrite: the flagged lines plus two
 * lines of context on each side, cut from the stored snippet. RepoSage picks
 * these lines itself, so the "before" code shown to the student is always
 * the real code from the repository.
 */
export function codeBlockFor(
  issue: Pick<FixIssue, 'snippet' | 'snippetStartLine' | 'line' | 'endLine'>,
): { code: string; startLine: number } | null {
  if (!issue.snippet) return null;
  const lines = issue.snippet.split('\n');
  const first = issue.snippetStartLine ?? 1;
  const last = first + lines.length - 1;

  let from = issue.line ? Math.max(first, issue.line - 2) : first;
  let to = issue.line
    ? Math.min(last, Math.max(issue.endLine ?? issue.line, issue.line) + 2)
    : last;
  if (to - from + 1 > MAX_BLOCK_LINES) to = from + MAX_BLOCK_LINES - 1;
  if (from > to) from = to;

  const block = lines.slice(from - first, to - first + 1);
  if (!block.some((l) => l.trim())) return null;
  // Very long lines are shortened in stored snippets (they end with " …").
  // Replacement code built from shortened lines would corrupt the file, so in
  // that case the student gets the explanation and steps only.
  if (block.some((l) => l.endsWith(' …'))) return null;
  return { code: block.join('\n'), startLine: from };
}

const SYSTEM_PROMPT = `
You are a friendly senior developer mentoring a computer-science student.
A static-analysis tool found ONE problem in the student's code. Fix it and teach the student how and why.

How to write:
- Simple, everyday English and short sentences. Explain any technical term in a few plain words.
- Be encouraging, never harsh.
- Plain text only in every field: no markdown, no asterisks, no code fences.

The fix:
- "fixedCode" must be the COMPLETE "CODE TO FIX" block rewritten: the same lines in the same order, the same
  indentation, changing ONLY what is needed to fix this problem. No line numbers, no "..." placeholders,
  no code outside the block.
- If the right fix needs changes outside this block (for example in another file, or turning duplicated code
  into one shared function), give the best change you can inside the block, or an empty string, and describe
  the rest in "steps".
- If the finding looks like a false alarm (for example test or example code), say so in "summary", return
  "fixedCode" as an empty string and explain in "steps" how to confirm it.
- Values written as <masked len=.. entropy=.. prefix=..> are hidden secrets. Never invent the real value:
  read it from an environment variable instead (e.g. process.env.API_KEY or os.environ["API_KEY"]) and, in
  "caution", tell the student to change (rotate) the leaked secret.
`.trim();

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    whyItMatters: { type: Type.STRING },
    steps: { type: Type.ARRAY, items: { type: Type.STRING } },
    fixedCode: { type: Type.STRING },
    changes: { type: Type.ARRAY, items: { type: Type.STRING } },
    caution: { type: Type.STRING },
  },
  required: [
    'summary',
    'whyItMatters',
    'steps',
    'fixedCode',
    'changes',
    'caution',
  ],
  propertyOrdering: [
    'summary',
    'whyItMatters',
    'steps',
    'fixedCode',
    'changes',
    'caution',
  ],
};

export function buildFixPrompt(
  issue: FixIssue,
  block: { code: string; startLine: number } | null,
): string {
  const parts = [
    `Problem found by ${issue.tool} (${issue.category}, severity ${issue.severity}):`,
    `rule: ${issue.ruleId ?? issue.title}`,
    `message: ${(issue.description || '').slice(0, 800)}`,
    `file: ${issue.filePath}${issue.line ? `, line ${issue.line}` : ''}`,
  ];
  if (issue.relatedFile)
    parts.push(`the same code also appears in: ${issue.relatedFile}`);

  if (issue.snippet) {
    const numbered = issue.snippet
      .split('\n')
      .map((text, i) => {
        const n = (issue.snippetStartLine ?? 1) + i;
        const marker =
          issue.line && n >= issue.line && n <= (issue.endLine ?? issue.line)
            ? '>>'
            : '  ';
        return `${marker}${String(n).padStart(5)} | ${text}`;
      })
      .join('\n');
    parts.push(
      '',
      'Surrounding code (">>" marks the flagged lines):',
      numbered,
    );
  }

  if (block) {
    parts.push('', 'CODE TO FIX (rewrite exactly this block):', block.code);
  } else {
    parts.push(
      '',
      'The code is not available. Explain the fix in "steps" and return "fixedCode" as an empty string.',
    );
  }

  parts.push(
    '',
    'Return JSON with: summary (1-2 sentences), whyItMatters (1-2 sentences), steps (2-5 short steps),',
    'fixedCode, changes (1-4 short explanations, one per change), caution (one sentence or empty).',
  );
  return parts.join('\n');
}

export function parseFixResponse(
  text: string,
): Omit<
  FixSuggestion,
  'originalCode' | 'originalStartLine' | 'language' | 'model' | 'generatedAt'
> {
  const clean = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  if (!clean) throw new EmptyAiResponseError();
  let data: any;
  try {
    data = JSON.parse(clean);
  } catch {
    throw new EmptyAiResponseError('Gemini returned an unreadable fix');
  }
  const str = (v: unknown, max: number) =>
    String(v ?? '')
      .trim()
      .slice(0, max);
  const list = (v: unknown, n: number) =>
    (Array.isArray(v) ? v : [])
      .map((x) => str(x, 400))
      .filter(Boolean)
      .slice(0, n);

  const summary = str(data.summary, 600);
  if (!summary) throw new EmptyAiResponseError();
  // Strip accidental code fences around the fixed code
  const fixedCode = String(data.fixedCode ?? '')
    .replace(/^```[\w-]*\n?/, '')
    .replace(/\n?```\s*$/, '')
    .replace(/\s+$/, '');

  return {
    summary,
    whyItMatters: str(data.whyItMatters, 600),
    steps: list(data.steps, 6),
    fixedCode: fixedCode.trim() ? fixedCode.slice(0, 5000) : null,
    changes: list(data.changes, 5),
    caution: str(data.caution, 400),
  };
}

@Injectable()
export class FixSuggestionService {
  private readonly logger = new Logger(FixSuggestionService.name);
  private readonly genAI: GoogleGenAI;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const baseUrl = process.env.GEMINI_BASE_URL;
    this.genAI = new GoogleGenAI({
      apiKey: this.config.getOrThrow<string>('GEMINI_API_KEY'),
      ...(baseUrl ? { httpOptions: { baseUrl } } : {}),
    });
  }

  /**
   * Returns the saved fix for an issue, or generates (and saves) one.
   * `refresh` forces a new suggestion. Ownership is checked by the controller.
   */
  async getFix(
    issueId: string,
    options: { refresh?: boolean } = {},
  ): Promise<FixSuggestion> {
    const issue = await this.prisma.issue.findUnique({
      where: { id: issueId },
      select: {
        id: true,
        tool: true,
        category: true,
        severity: true,
        ruleId: true,
        title: true,
        description: true,
        filePath: true,
        line: true,
        endLine: true,
        relatedFile: true,
        snippet: true,
        snippetStartLine: true,
        fixSuggestion: true,
      },
    });
    if (!issue)
      throw new NotFoundException(`Issue with id ${issueId} not found`);

    if (!options.refresh && issue.fixSuggestion) {
      return issue.fixSuggestion as unknown as FixSuggestion;
    }

    const block = codeBlockFor(issue);
    const model = process.env.FIX_MODEL || 'gemini-2.5-flash';

    let parsed: ReturnType<typeof parseFixResponse>;
    try {
      const response = await withGeminiRetry(
        () =>
          this.genAI.models.generateContent({
            model,
            contents: buildFixPrompt(issue, block),
            config: {
              systemInstruction: SYSTEM_PROMPT,
              temperature: 0.2,
              responseMimeType: 'application/json',
              responseSchema: RESPONSE_SCHEMA,
            },
          }),
        { label: 'fix suggestion', logger: this.logger },
      );
      parsed = parseFixResponse(response.text ?? '');
    } catch (error: any) {
      this.logger.error(
        `Fix suggestion failed for issue ${issueId}: ${error?.message}`,
      );
      throw toAiHttpException(error);
    }

    const suggestion: FixSuggestion = {
      ...parsed,
      // A "fix" identical to the original is no fix: show the steps only
      fixedCode:
        parsed.fixedCode &&
        block &&
        parsed.fixedCode.trim() === block.code.trim()
          ? null
          : parsed.fixedCode,
      originalCode: block?.code ?? null,
      originalStartLine: block?.startLine ?? null,
      language: languageOf(issue.filePath),
      model,
      generatedAt: new Date().toISOString(),
    };

    await this.prisma.issue.update({
      where: { id: issueId },
      data: { fixSuggestion: suggestion as any, fixGeneratedAt: new Date() },
    });
    return suggestion;
  }
}
