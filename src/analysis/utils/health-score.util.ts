import { AnalysisIssue } from '../dto/analysis-issue.dto';

const SEVERITY_WEIGHT = {
  critical: 10,
  high: 7,
  medium: 4,
  low: 1,
};

const CATEGORY_WEIGHT = {
  security: 1.0,
  secrets: 0.9,
  duplication: 0.6,
  code_quality: 0.4,
};

export function calculateHealthScore(issues: AnalysisIssue[]): number {
  if (issues.length === 0) return 100;

  let totalImpact = 0;

  for (const issue of issues) {
    const severityWeight = SEVERITY_WEIGHT[issue.severity] || 1;
    const categoryWeight = CATEGORY_WEIGHT[issue.category] || 0.5;

    totalImpact += severityWeight * categoryWeight;
  }

  // Normalize based on repo size
  const normalizedImpact = totalImpact / issues.length;

  // Convert to score
  const score = 100 - normalizedImpact * 5;

  return Math.max(Math.round(score), 0);
}

export function getHealthGrade(score: number): string {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 40) return 'D';
  return 'F';
}
