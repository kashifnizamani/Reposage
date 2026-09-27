import { sortIssues } from './sort.util';
import { buildSummary } from './summary.builder';
import { AnalysisIssue } from '../dto/analysis-issue.dto';

const issue = (
  id: string,
  severity: AnalysisIssue['severity'],
  category: AnalysisIssue['category'],
): AnalysisIssue => ({
  id,
  tool: 'eslint',
  title: id,
  description: '',
  filePath: 'x.ts',
  severity,
  category,
});

describe('sortIssues', () => {
  it('sorts by severity, then by category importance', () => {
    const sorted = sortIssues([
      issue('lint-low', 'low', 'code_quality'),
      issue('sec-high', 'high', 'security'),
      issue('lint-high', 'high', 'code_quality'),
      issue('crit', 'critical', 'secrets'),
    ]);
    expect(sorted.map((i) => i.id)).toEqual([
      'crit',
      'sec-high',
      'lint-high',
      'lint-low',
    ]);
  });
});

describe('buildSummary', () => {
  it('counts by severity and category', () => {
    const summary = buildSummary([
      issue('1', 'high', 'security'),
      issue('2', 'low', 'code_quality'),
      issue('3', 'low', 'code_quality'),
    ]);
    expect(summary.totalIssues).toBe(3);
    expect(summary.bySeverity).toEqual({ critical: 0, high: 1, medium: 0, low: 2 });
    expect(summary.byCategory.code_quality).toBe(2);
    expect(summary.byCategory.security).toBe(1);
  });
});
