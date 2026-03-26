import { AnalysisIssue } from '../dto/analysis-issue.dto';

export function sortIssues(issues: AnalysisIssue[]): AnalysisIssue[] {
  const severityRank = {
    critical: 4,
    high: 3,
    medium: 2,
    low: 1,
  };

  const categoryRank = {
    security: 4,
    secrets: 3,
    duplication: 2,
    code_quality: 1,
  };

  return issues.sort((a, b) => {
    const severityDiff = severityRank[b.severity] - severityRank[a.severity];

    if (severityDiff !== 0) return severityDiff;

    return categoryRank[b.category] - categoryRank[a.category];
  });
}

export function groupDuplications(issues: AnalysisIssue[]) {
  const map = new Map();

  for (const issue of issues) {
    if (issue.category !== 'duplication') continue;

    const key = `${issue.filePath}-${issue.relatedFile}`;

    if (!map.has(key)) {
      map.set(key, { ...issue, count: 1 });
    } else {
      map.get(key).count++;
    }
  }

  return Array.from(map.values());
}
