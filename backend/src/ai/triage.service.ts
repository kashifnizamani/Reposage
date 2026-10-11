import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI, Type } from '@google/genai';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  issueImpact,
  scoreFromImpact,
} from 'src/analysis/utils/health-score.util';

export type TriageVerdict = 'true_positive' | 'false_positive' | 'uncertain';

/** What the LLM sees about one issue. */
export interface TriageInput {
  id: string;
  tool: string;
  category: string;
  severity: string;
  ruleId: string | null;
  title: string;
  description: string;
  filePath: string;
  line: number | null;
  snippet: string | null;
  snippetStartLine: number | null;
}

export interface TriageResult {
  id: string;
  verdict: TriageVerdict;
  confidence: number;
  reason: string;
  fix: string;
}

export interface ClassifyOptions {
  /** true = send the code snippet (normal mode). false = rule + message only (ablation). */
  withContext: boolean;
}

const VERDICTS: TriageVerdict[] = [
  'true_positive',
  'false_positive',
  'uncertain',
];

/**
 * Settings (all optional in .env). Defaults are safe for the Gemini FREE tier.
 *   TRIAGE_MODEL            gemini-2.5-flash
 *   TRIAGE_MAX_ISSUES       50     issues verified per report (most severe first)
 *   TRIAGE_BATCH_SIZE       10     issues per Gemini request
 *   TRIAGE_MIN_INTERVAL_MS  7000   pause between requests (free tier ≈ 10 requests/min)
 *   TRIAGE_FP_THRESHOLD     0.7    confidence needed to exclude an issue from the adjusted score
 */
function envNumber(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export const triageSettings = () => ({
  model: process.env.TRIAGE_MODEL || 'gemini-2.5-flash',
  maxIssues: envNumber('TRIAGE_MAX_ISSUES', 50),
  batchSize: envNumber('TRIAGE_BATCH_SIZE', 10),
  minIntervalMs: envNumber('TRIAGE_MIN_INTERVAL_MS', 7000),
  fpThreshold: envNumber('TRIAGE_FP_THRESHOLD', 0.7),
});

const SYSTEM_PROMPT = `
You are a senior software engineer and application-security reviewer.
You verify findings produced by static-analysis tools (ESLint, Semgrep, Gitleaks, JSCPD).

For EACH finding decide:
- "true_positive":  the flagged problem really exists in this code and a reasonable developer should fix or review it.
- "false_positive": the flagged problem does not actually exist, or is harmless in this context
  (for example: test/fixture/example/demo code, a placeholder or dummy secret, generated or vendored code,
  sanitised or constant input, intentional and idiomatic patterns, trivial boilerplate duplication).
- "uncertain":      the information given is not enough to decide.

Rules:
- Judge ONLY from the information provided. Do not assume code you cannot see.
- Masked values look like <masked len=.. entropy=.. prefix=..>. High entropy (> 3.5) and length usually mean a
  real credential; "placeholder-like" or low entropy usually means a dummy value.
- The file path is evidence (e.g. /test/, /__tests__/, /examples/, /fixtures/, .spec., .min.js).
- confidence is your probability (0.0–1.0) that the verdict is correct.
- reason: one short sentence (max 25 words).
- fix: for true positives, one short concrete fix (max 25 words); otherwise an empty string.
- Return exactly one result per finding, using the same "id".
`.trim();

const RESPONSE_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      id: { type: Type.STRING },
      verdict: { type: Type.STRING, enum: VERDICTS },
      confidence: { type: Type.NUMBER },
      reason: { type: Type.STRING },
      fix: { type: Type.STRING },
    },
    required: ['id', 'verdict', 'confidence', 'reason', 'fix'],
    propertyOrdering: ['id', 'verdict', 'confidence', 'reason', 'fix'],
  },
};

// ─── Shared rate limiter ─────────────────────────────────────────────────────
// All Gemini triage calls in this process go through ONE queue, so running
// several triages (or the research scripts) never exceeds the free-tier limit.
let queue: Promise<unknown> = Promise.resolve();
let lastCallAt = 0;

function rateLimited<T>(
  minIntervalMs: number,
  work: () => Promise<T>,
): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastCallAt + minIntervalMs - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCallAt = Date.now();
    return work();
  });
  queue = run.catch(() => undefined); // an error must not block the queue
  return run;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

@Injectable()
export class TriageService {
  private readonly logger = new Logger(TriageService.name);
  private readonly genAI: GoogleGenAI;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    // GEMINI_BASE_URL (optional): route requests through a proxy / local mock
    const baseUrl = process.env.GEMINI_BASE_URL;
    this.genAI = new GoogleGenAI({
      apiKey: this.config.getOrThrow<string>('GEMINI_API_KEY'),
      ...(baseUrl ? { httpOptions: { baseUrl } } : {}),
    });
  }

  // ─── Public API ────────────────────────────────────────────────────────────

  /**
   * Starts triage of a report in the background (used by the HTTP endpoint).
   * Returns false if a triage for this report is already running.
   */
  async startTriage(reportId: string): Promise<boolean> {
    const report = await this.prisma.analysisReport.findUniqueOrThrow({
      where: { id: reportId },
      select: { triageStatus: true },
    });
    if (report.triageStatus === 'running') return false;

    this.triageReport(reportId).catch((err) =>
      this.logger.error(
        `Triage crashed for ${reportId}: ${err?.message ?? err}`,
      ),
    );
    return true;
  }

  /**
   * Verifies the most severe not-yet-verified issues of a report, stores the
   * verdicts and recomputes the adjusted health score. Safe to re-run: issues
   * that already have a verdict are skipped (so a hit rate limit just resumes).
   */
  async triageReport(reportId: string): Promise<void> {
    const settings = triageSettings();
    const startedAt = Date.now();

    await this.prisma.analysisReport.update({
      where: { id: reportId },
      data: {
        triageStatus: 'running',
        triageError: null,
        triageModel: settings.model,
      },
    });

    try {
      const alreadyVerified = await this.prisma.issue.count({
        where: { reportId, aiVerdict: { not: null } },
      });
      const remaining = Math.max(0, settings.maxIssues - alreadyVerified);

      const issues = remaining
        ? await this.prisma.issue.findMany({
            where: { reportId, aiVerdict: null },
            orderBy: [
              { severityRank: 'asc' },
              { filePath: 'asc' },
              { id: 'asc' },
            ],
            take: remaining,
          })
        : [];

      const { results, calls } = await this.classify(issues, {
        withContext: true,
      });
      await this.saveVerdicts(results);

      const previous = await this.prisma.analysisReport.findUniqueOrThrow({
        where: { id: reportId },
        select: { triageCalls: true, triageDurationMs: true },
      });

      await this.prisma.analysisReport.update({
        where: { id: reportId },
        data: {
          triageStatus: 'completed',
          triageCalls: (previous.triageCalls ?? 0) + calls,
          triageDurationMs:
            (previous.triageDurationMs ?? 0) + (Date.now() - startedAt),
          adjustedScore: await this.computeAdjustedScore(reportId),
        },
      });

      this.logger.log(
        `Triage done for ${reportId}: ${results.length} issues, ${calls} Gemini calls`,
      );
    } catch (error: any) {
      this.logger.error(`Triage failed for ${reportId}: ${error?.message}`);
      await this.prisma.analysisReport.update({
        where: { id: reportId },
        data: {
          triageStatus: 'failed',
          triageError: String(error?.message ?? error).slice(0, 500),
          adjustedScore: await this.computeAdjustedScore(reportId).catch(
            () => null,
          ),
        },
      });
      throw error;
    }
  }

  /**
   * Classifies issues with Gemini in batches. Pure function of its input
   * (does not touch the DB), so the research scripts reuse it for the
   * "with code" vs "without code" ablation.
   */
  async classify(
    issues: TriageInput[],
    options: ClassifyOptions,
  ): Promise<{ results: TriageResult[]; calls: number }> {
    const { batchSize } = triageSettings();
    const results: TriageResult[] = [];
    let calls = 0;

    for (let i = 0; i < issues.length; i += batchSize) {
      const batch = issues.slice(i, i + batchSize);
      const batchResults = await this.classifyBatch(batch, options);
      calls++;
      results.push(...batchResults);
    }

    return { results, calls };
  }

  /**
   * Adjusted health score = the normal formula, but without issues the AI
   * flagged as false positives with confidence ≥ TRIAGE_FP_THRESHOLD.
   * Returns null for reports created before Batch 4 (no impactTotal stored).
   */
  async computeAdjustedScore(reportId: string): Promise<number | null> {
    const report = await this.prisma.analysisReport.findUniqueOrThrow({
      where: { id: reportId },
      select: {
        impactTotal: true,
        linesOfCode: true,
        critical: true,
        secretsCount: true,
      },
    });
    if (report.impactTotal == null) return null;

    const falsePositives = await this.prisma.issue.findMany({
      where: {
        reportId,
        aiVerdict: 'false_positive',
        aiConfidence: { gte: triageSettings().fpThreshold },
      },
      select: { severity: true, category: true },
    });

    const removedImpact = falsePositives.reduce(
      (s, i) => s + issueImpact(i),
      0,
    );
    const removedCritical = falsePositives.filter(
      (i) => i.severity === 'critical',
    ).length;
    const removedSecrets = falsePositives.filter(
      (i) => i.category === 'secrets',
    ).length;

    return scoreFromImpact({
      impact: report.impactTotal - removedImpact,
      linesOfCode: report.linesOfCode ?? 0,
      hasCritical: report.critical - removedCritical > 0,
      hasSecret: report.secretsCount - removedSecrets > 0,
    });
  }

  // ─── Internals ─────────────────────────────────────────────────────────────

  private async saveVerdicts(results: TriageResult[]): Promise<void> {
    const now = new Date();
    // Small batches of updates in one transaction each
    for (let i = 0; i < results.length; i += 25) {
      await this.prisma.$transaction(
        results.slice(i, i + 25).map((r) =>
          this.prisma.issue.update({
            where: { id: r.id },
            data: {
              aiVerdict: r.verdict,
              aiConfidence: r.confidence,
              aiReason: r.reason,
              aiFix: r.fix || null,
              aiVerifiedAt: now,
            },
          }),
        ),
      );
    }
  }

  private async classifyBatch(
    batch: TriageInput[],
    options: ClassifyOptions,
  ): Promise<TriageResult[]> {
    const settings = triageSettings();
    const prompt = buildTriagePrompt(batch, options);
    const maxAttempts = 4;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await rateLimited(settings.minIntervalMs, () =>
          this.genAI.models.generateContent({
            model: settings.model,
            contents: prompt,
            config: {
              systemInstruction: SYSTEM_PROMPT,
              temperature: 0,
              responseMimeType: 'application/json',
              responseSchema: RESPONSE_SCHEMA,
            },
          }),
        );

        return parseTriageResponse(response.text ?? '', batch);
      } catch (error: any) {
        const status = error?.status ?? error?.code;
        const retryable =
          status === 429 ||
          status === 500 ||
          status === 503 ||
          error instanceof SyntaxError;

        if (!retryable || attempt === maxAttempts) throw error;

        const backoff = 15000 * 2 ** (attempt - 1); // 15s, 30s, 60s
        this.logger.warn(
          `Gemini ${status ?? 'error'} — retrying in ${backoff / 1000}s (attempt ${attempt}/${maxAttempts})`,
        );
        await sleep(backoff);
      }
    }
    return []; // unreachable
  }
}

// ─── Prompt + parsing (exported for tests) ───────────────────────────────────

export function buildTriagePrompt(
  batch: TriageInput[],
  options: ClassifyOptions,
): string {
  const findings = batch.map((issue) => {
    const lines = [
      `### id: ${issue.id}`,
      `tool: ${issue.tool} | category: ${issue.category} | severity: ${issue.severity}`,
      `rule: ${issue.ruleId ?? issue.title}`,
      `message: ${(issue.description || '').slice(0, 400)}`,
      `file: ${issue.filePath}${issue.line ? `:${issue.line}` : ''}`,
    ];

    if (options.withContext) {
      if (issue.snippet) {
        const numbered = issue.snippet
          .split('\n')
          .map((text, i) => {
            const n = (issue.snippetStartLine ?? 1) + i;
            const marker = n === issue.line ? '>>' : '  ';
            return `${marker}${String(n).padStart(5)} | ${text}`;
          })
          .join('\n');
        lines.push(
          'code (">>" marks the flagged line):',
          '```',
          numbered,
          '```',
        );
      } else {
        lines.push('code: (not available)');
      }
    }
    return lines.join('\n');
  });

  return `Verify these ${batch.length} static-analysis findings.\n\n${findings.join('\n\n')}`;
}

export function parseTriageResponse(
  text: string,
  batch: TriageInput[],
): TriageResult[] {
  const clean = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  const parsed = JSON.parse(clean);
  const list: any[] = Array.isArray(parsed) ? parsed : (parsed?.results ?? []);

  const byId = new Map<string, any>();
  for (const item of list) {
    if (item && typeof item.id === 'string') byId.set(item.id, item);
  }

  // Exactly one result per input issue, in input order
  return batch.map((issue) => {
    const item = byId.get(issue.id);
    if (!item) {
      return {
        id: issue.id,
        verdict: 'uncertain' as const,
        confidence: 0,
        reason: 'The model returned no verdict for this finding.',
        fix: '',
      };
    }

    const verdict: TriageVerdict = VERDICTS.includes(item.verdict)
      ? item.verdict
      : 'uncertain';
    const confidence = Math.min(1, Math.max(0, Number(item.confidence) || 0));

    return {
      id: issue.id,
      verdict,
      confidence: Math.round(confidence * 100) / 100,
      reason: String(item.reason ?? '').slice(0, 300),
      fix:
        verdict === 'true_positive' ? String(item.fix ?? '').slice(0, 300) : '',
    };
  });
}
