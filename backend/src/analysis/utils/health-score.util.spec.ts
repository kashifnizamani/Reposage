import { calculateHealthScore, getHealthGrade } from './health-score.util';
import { AnalysisIssue } from '../dto/analysis-issue.dto';

const issues = (
  n: number,
  severity: AnalysisIssue['severity'],
  category: AnalysisIssue['category'],
): AnalysisIssue[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${i}`,
    tool: 'eslint',
    title: 't',
    description: 'd',
    filePath: 'f.ts',
    severity,
    category,
  }));

describe('calculateHealthScore', () => {
  it('returns 100 for a repo with no issues', () => {
    expect(calculateHealthScore([], 5000)).toBe(100);
  });

  it('penalises MORE issues more (old formula ignored issue count)', () => {
    const few = calculateHealthScore(issues(10, 'low', 'code_quality'), 20000);
    const many = calculateHealthScore(
      issues(500, 'low', 'code_quality'),
      20000,
    );
    expect(many).toBeLessThan(few);
  });

  it('scores the same issues better in a bigger codebase (density)', () => {
    const list = issues(100, 'medium', 'code_quality');
    expect(calculateHealthScore(list, 100000)).toBeGreaterThan(
      calculateHealthScore(list, 10000),
    );
  });

  it('caps any repo with a critical issue at grade D (<= 59)', () => {
    const score = calculateHealthScore(
      issues(1, 'critical', 'security'),
      500000,
    );
    expect(score).toBeLessThanOrEqual(59);
    expect(getHealthGrade(score)).toBe('D');
  });

  it('caps any repo with a leaked secret at grade C (<= 69)', () => {
    const score = calculateHealthScore(issues(1, 'low', 'secrets'), 500000);
    expect(score).toBeLessThanOrEqual(69);
  });

  it('treats unknown / tiny repos as at least 1 KLOC (no divide-by-zero)', () => {
    const list = issues(5, 'low', 'code_quality');
    expect(calculateHealthScore(list, 0)).toBe(calculateHealthScore(list, 200));
    expect(Number.isFinite(calculateHealthScore(list, 0))).toBe(true);
  });

  it('always stays within 0–100', () => {
    const score = calculateHealthScore(
      issues(5000, 'critical', 'security'),
      1000,
    );
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });

  it('weights security above code quality at equal severity', () => {
    const sec = calculateHealthScore(issues(20, 'high', 'security'), 10000);
    const lint = calculateHealthScore(
      issues(20, 'high', 'code_quality'),
      10000,
    );
    expect(sec).toBeLessThan(lint);
  });
});

describe('getHealthGrade', () => {
  it.each([
    [100, 'A'],
    [90, 'A'],
    [89, 'B'],
    [75, 'B'],
    [74, 'C'],
    [60, 'C'],
    [59, 'D'],
    [40, 'D'],
    [39, 'F'],
    [0, 'F'],
  ])('score %i -> grade %s', (score, grade) => {
    expect(getHealthGrade(score)).toBe(grade);
  });
});
