import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { AnalysisIssue } from '../dto/analysis-issue.dto';

const MAX_FILE_BYTES = 1024 * 1024; // don't read files > 1 MB

/**
 * Gives every issue a stable "fingerprint" so the same problem can be
 * recognised across two analyses even if its line number moved.
 *
 * fingerprint = sha1( tool | rule | file | related file | normalized code line | occurrence )
 *
 * - normalized code line: the actual source line, trimmed, whitespace collapsed
 *   (adding code above an issue shifts its line number but not this text)
 * - occurrence: 0, 1, 2… when the same rule fires on identical lines in one
 *   file, so they don't collapse into one fingerprint
 *
 * Must run BEFORE the cloned repo is deleted. Never throws.
 */
export function assignFingerprints(
  repoPath: string,
  issues: AnalysisIssue[],
): Map<AnalysisIssue, string> {
  const fileCache = new Map<string, string[] | null>();
  const seen = new Map<string, number>();
  const result = new Map<AnalysisIssue, string>();
  const repoRoot = path.resolve(repoPath);

  const readLines = (relativePath: string): string[] | null => {
    if (fileCache.has(relativePath)) return fileCache.get(relativePath)!;

    let lines: string[] | null = null;
    try {
      const absolute = path.resolve(repoRoot, relativePath);
      // Stay inside the cloned repo
      if (absolute.startsWith(repoRoot + path.sep)) {
        const realPath = fs.realpathSync(absolute);
        if (!realPath.startsWith(fs.realpathSync(repoRoot) + path.sep))
          return null;
        const stat = fs.lstatSync(absolute);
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
    let codeLine = '';
    if (issue.filePath && issue.line && issue.line > 0) {
      const lines = readLines(issue.filePath);
      codeLine = (lines?.[issue.line - 1] ?? '').trim().replace(/\s+/g, ' ');
    }

    const base = [
      issue.tool,
      issue.ruleId ?? issue.title,
      issue.filePath,
      issue.relatedFile ?? '',
      codeLine,
    ].join('|');

    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);

    const fingerprint = createHash('sha1')
      .update(`${base}|${occurrence}`)
      .digest('hex');

    result.set(issue, fingerprint);
  }

  return result;
}
