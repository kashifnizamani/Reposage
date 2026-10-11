import * as fs from 'fs';
import * as path from 'path';
import { AnalysisIssue } from '../dto/analysis-issue.dto';

const MAX_FILE_BYTES = 1024 * 1024;
const MAX_LINE_CHARS = 240;
const MAX_SNIPPET_CHARS = 2000;

/** Words that usually mean a "secret" is a placeholder, not a real credential. */
const PLACEHOLDER_HINT =
  /example|sample|dummy|fake|test|placeholder|changeme|your[_-]?|xxx|000000|123456|redacted/i;

/** Long token-like strings (API keys, passwords, hashes…). */
const TOKEN_LIKE = /[A-Za-z0-9_\-+/=.]{16,}/g;

/** Shannon entropy in bits per character — real secrets are usually > 3.5. */
export function shannonEntropy(value: string): number {
  if (!value) return 0;
  const counts = new Map<string, number>();
  for (const ch of value) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let entropy = 0;
  for (const count of counts.values()) {
    const p = count / value.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

/**
 * Replaces token-like values with a description instead of the value, e.g.
 *   const key = "AKIA...";  ->  const key = "<masked len=20 entropy=3.9 prefix=AKIA>";
 *
 * PRIVACY: leaked secrets are never stored in our DB or sent to Gemini, but
 * the LLM still gets the signals it needs (length, randomness, placeholder words).
 */
/** Does this token look like a credential (not an ordinary word, path or MIME type)? */
function looksLikeSecret(token: string): boolean {
  const mixed = /[0-9]/.test(token) && /[A-Za-z]/.test(token);
  const pathLike = token.includes('/'); // paths, URLs, MIME types
  return (
    mixed || token.length >= 32 || (!pathLike && shannonEntropy(token) >= 3.5)
  );
}

export function maskSecrets(line: string): string {
  return line.replace(TOKEN_LIKE, (token) => {
    if (!looksLikeSecret(token)) return token;
    const entropy = shannonEntropy(token).toFixed(1);
    const placeholder = PLACEHOLDER_HINT.test(token) ? ' placeholder-like' : '';
    return `<masked len=${token.length} entropy=${entropy} prefix=${token.slice(0, 4)}${placeholder}>`;
  });
}

export interface CodeSnippet {
  snippet: string;
  startLine: number;
}

/**
 * Captures the source lines around each issue (±contextLines) while the
 * cloned repo still exists. Used by the AI triage and shown in the UI.
 * Never throws; issues whose file can't be read get no snippet.
 */
export function captureSnippets(
  repoPath: string,
  issues: AnalysisIssue[],
  contextLines = 5,
): Map<AnalysisIssue, CodeSnippet> {
  const repoRoot = path.resolve(repoPath);
  const fileCache = new Map<string, string[] | null>();
  const result = new Map<AnalysisIssue, CodeSnippet>();

  const readLines = (relativePath: string): string[] | null => {
    if (fileCache.has(relativePath)) return fileCache.get(relativePath)!;
    let lines: string[] | null = null;
    try {
      const absolute = path.resolve(repoRoot, relativePath);
      if (absolute.startsWith(repoRoot + path.sep)) {
        const stat = fs.statSync(absolute);
        if (stat.isFile() && stat.size <= MAX_FILE_BYTES) {
          lines = fs.readFileSync(absolute, 'utf-8').split('\n');
        }
      }
    } catch {
      lines = null;
    }
    fileCache.set(relativePath, lines);
    return lines;
  };

  for (const issue of issues) {
    if (!issue.filePath || !issue.line || issue.line < 1) continue;

    const lines = readLines(issue.filePath);
    if (!lines || issue.line > lines.length) continue;

    const endLine = Math.max(issue.endLine ?? issue.line, issue.line);
    const start = Math.max(1, issue.line - contextLines);
    const end = Math.min(lines.length, endLine + contextLines);
    const isSecret = issue.category === 'secrets';

    let snippet = lines
      .slice(start - 1, end)
      .map((raw) => {
        let line = raw.replace(/\r$/, '');
        if (line.length > MAX_LINE_CHARS)
          line = line.slice(0, MAX_LINE_CHARS) + ' …';
        return isSecret ? maskSecrets(line) : line;
      })
      .join('\n');

    if (snippet.length > MAX_SNIPPET_CHARS) {
      snippet = snippet.slice(0, MAX_SNIPPET_CHARS) + '\n…';
    }

    result.set(issue, { snippet, startLine: start });
  }

  return result;
}
