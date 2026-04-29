import { AnalysisIssue } from '../dto/analysis-issue.dto';
import { AnalysisSummary } from '../dto/analysis-summary.dto';

export function buildSummary(issues: AnalysisIssue[]): AnalysisSummary {
  const summary: AnalysisSummary = {
    totalIssues: issues.length,
    bySeverity: {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
    },
    byCategory: {
      security: 0,
      code_quality: 0,
      secrets: 0,
      duplication: 0,
    },
  };

  for (const issue of issues) {
    summary.bySeverity[issue.severity]++;
    summary.byCategory[issue.category]++;
  }

  return summary;
}
