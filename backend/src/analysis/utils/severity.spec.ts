import { severityRank } from './severity-rank.util';
import {
  mapDuplicationSeverity,
  mapEslintSeverity,
  mapGitleaksSeverity,
  mapSemgrepSeverity,
} from './severity.mapper';

describe('severityRank', () => {
  it('orders critical < high < medium < low (0 = most severe)', () => {
    const ranks = ['critical', 'high', 'medium', 'low'].map(severityRank);
    expect(ranks).toEqual([0, 1, 2, 3]);
  });

  it('is case-insensitive and treats unknown values as low', () => {
    expect(severityRank('HIGH')).toBe(1);
    expect(severityRank('weird')).toBe(3);
    expect(severityRank(undefined)).toBe(3);
  });
});

describe('severity mappers', () => {
  it('maps ESLint 2 -> medium, 1 -> low', () => {
    expect(mapEslintSeverity(2)).toBe('medium');
    expect(mapEslintSeverity(1)).toBe('low');
  });

  it('maps Semgrep levels', () => {
    expect(mapSemgrepSeverity('ERROR')).toBe('high');
    expect(mapSemgrepSeverity('WARNING')).toBe('medium');
    expect(mapSemgrepSeverity('INFO')).toBe('low');
  });

  it('maps Gitleaks tags and defaults to high', () => {
    expect(mapGitleaksSeverity('critical')).toBe('critical');
    expect(mapGitleaksSeverity(undefined as any)).toBe('high');
  });

  it('treats duplication as low', () => {
    expect(mapDuplicationSeverity()).toBe('low');
  });
});
