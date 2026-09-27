import { AnalysisIssue } from '../dto/analysis-issue.dto';

const SEVERITY_WEIGHT: Record<string, number> = {
  critical: 10,
  high: 7,
  medium: 4,
  low: 1,
};

const CATEGORY_WEIGHT: Record<string, number> = {
  security: 1.0,
  secrets: 0.9,
  duplication: 0.6,
  code_quality: 0.4,
};

/**
 * Tunable constants — documented so they can be explained / justified in the
 * FYP report.
 *
 * DECAY: how fast the score drops as weighted-issue density grows.
 *   density 0  -> 100
 *   density 5  -> ~78
 *   density 10 -> ~61
 *   density 20 -> ~37
 *
 * CRITICAL_CAP / SECRETS_CAP: a repo with a critical issue or a leaked secret
 * can never look "healthy", no matter how big and clean the rest is.
 */
const DECAY = 20;
const MIN_KLOC = 1; // repos smaller than 1000 lines are treated as 1 KLOC
const CRITICAL_CAP = 59; // max grade D
const SECRETS_CAP = 69; // max grade C

/**
 * Density-based health score (0–100).
 *
 * OLD formula averaged impact per issue, so it ignored how MANY issues exist:
 *   1 critical security issue  -> 50 (D)
 *   500 low lint warnings      -> 98 (A)
 *
 * NEW formula:
 *   impact  = Σ (severityWeight × categoryWeight)   over ALL issues
 *   density = impact / KLOC                          (weighted issues per 1000 lines)
 *   score   = 100 × e^(−density / DECAY)
 *   then capped if any critical issue or secret exists.
 *
 * @param issues      all issues found (not just the stored top 100)
 * @param linesOfCode non-empty source lines; 0/unknown falls back to MIN_KLOC
 */
export function calculateHealthScore(
  issues: AnalysisIssue[],
  linesOfCode = 0,
): number {
  if (issues.length === 0) return 100;

  let totalImpact = 0;
  let hasCritical = false;
  let hasSecret = false;

  for (const issue of issues) {
    const severityWeight = SEVERITY_WEIGHT[issue.severity] ?? 1;
    const categoryWeight = CATEGORY_WEIGHT[issue.category] ?? 0.5;
    totalImpact += severityWeight * categoryWeight;

    if (issue.severity === 'critical') hasCritical = true;
    if (issue.category === 'secrets') hasSecret = true;
  }

  const kloc = Math.max(linesOfCode / 1000, MIN_KLOC);
  const density = totalImpact / kloc;

  let score = 100 * Math.exp(-density / DECAY);

  if (hasCritical) score = Math.min(score, CRITICAL_CAP);
  if (hasSecret) score = Math.min(score, SECRETS_CAP);

  return Math.max(0, Math.min(100, Math.round(score)));
}

export function getHealthGrade(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}
