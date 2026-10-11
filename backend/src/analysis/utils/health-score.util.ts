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
 * FYP report (see the DECAY sensitivity analysis in the evaluation).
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
/** Stored with every report so scores from different formula versions are never mixed up. */
export const SCORING_VERSION = 'density-v3-four-scanners';

export const DEFAULT_DECAY = 20;
const MIN_KLOC = 1; // repos smaller than 1000 lines are treated as 1 KLOC
export const CRITICAL_CAP = 59; // max grade D
export const SECRETS_CAP = 69; // max grade C

/** Weighted impact of ONE issue = severityWeight × categoryWeight. */
export function issueImpact(issue: {
  severity: string;
  category: string;
}): number {
  const severityWeight = SEVERITY_WEIGHT[issue.severity] ?? 1;
  const categoryWeight = CATEGORY_WEIGHT[issue.category] ?? 0.5;
  return severityWeight * categoryWeight;
}

/** Σ impact over a list of issues. */
export function totalImpact(
  issues: { severity: string; category: string }[],
): number {
  return issues.reduce((sum, issue) => sum + issueImpact(issue), 0);
}

/**
 * Core scoring function. Everything else (normal score, adjusted score,
 * DECAY sensitivity analysis) goes through here.
 */
export function scoreFromImpact(params: {
  impact: number;
  linesOfCode: number;
  hasCritical: boolean;
  hasSecret: boolean;
  decay?: number;
}): number {
  const decay = params.decay ?? DEFAULT_DECAY;
  const kloc = Math.max((params.linesOfCode || 0) / 1000, MIN_KLOC);
  const density = Math.max(0, params.impact) / kloc;

  let score = 100 * Math.exp(-density / decay);

  if (params.hasCritical) score = Math.min(score, CRITICAL_CAP);
  if (params.hasSecret) score = Math.min(score, SECRETS_CAP);

  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Density-based health score (0–100).
 *
 *   impact  = Σ (severityWeight × categoryWeight)   over ALL issues
 *   density = impact / KLOC                          (weighted issues per 1000 lines)
 *   score   = 100 × e^(−density / DECAY)
 *   then capped if any critical issue or secret exists.
 *
 * @param issues      all issues found (not just the stored top N)
 * @param linesOfCode non-empty source lines; 0/unknown falls back to MIN_KLOC
 */
export function calculateHealthScore(
  issues: AnalysisIssue[],
  linesOfCode = 0,
): number {
  if (issues.length === 0) return 100;

  return scoreFromImpact({
    impact: totalImpact(issues),
    linesOfCode,
    hasCritical: issues.some((i) => i.severity === 'critical'),
    hasSecret: issues.some((i) => i.category === 'secrets'),
  });
}

/**
 * The ORIGINAL (pre-Batch-1) formula: 100 − averageImpact × 5.
 * Not used for the product any more — kept only so the evaluation can
 * compare old vs new formula on the same repositories.
 */
export function calculateLegacyHealthScore(
  issues: { severity: string; category: string }[],
): number {
  if (issues.length === 0) return 100;
  const average = totalImpact(issues) / issues.length;
  return Math.max(Math.round(100 - average * 5), 0);
}

export function getHealthGrade(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}
