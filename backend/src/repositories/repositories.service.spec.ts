import { RepositoriesService } from './repositories.service';

const issue = (id: string, extra: Record<string, any> = {}) => ({
  id,
  title: id,
  severity: 'low',
  category: 'code_quality',
  filePath: 'src/app.ts',
  line: 1,
  ruleId: 'rule',
  fingerprint: `fp-${id}`,
  ...extra,
});

describe('RepositoriesService', () => {
  let prisma: any;
  let service: RepositoriesService;

  beforeEach(() => {
    prisma = {
      analysisReport: { findMany: jest.fn().mockResolvedValue([]) },
      healthScore: { findMany: jest.fn().mockResolvedValue([]) },
      issue: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    service = new RepositoriesService(prisma);
  });

  describe('getAnalysisDiff', () => {
    it('returns null with fewer than two reports', async () => {
      prisma.analysisReport.findMany.mockResolvedValue([{ id: 'only' }]);
      expect(await service.getAnalysisDiff('r1')).toBeNull();
    });

    it('matches by fingerprint, so moved code is NOT reported as new/resolved', async () => {
      prisma.analysisReport.findMany.mockResolvedValue([
        {
          id: 'latest',
          totalIssues: 2,
          createdAt: new Date('2026-09-02'),
          healthScore: { score: 70 },
          // same fingerprint "fp-a" but the line moved from 1 to 40
          issues: [
            issue('a', { line: 40, fingerprint: 'fp-a' }),
            issue('new', { fingerprint: 'fp-new' }),
          ],
        },
        {
          id: 'previous',
          totalIssues: 2,
          createdAt: new Date('2026-09-01'),
          healthScore: { score: 80 },
          issues: [
            issue('a', { line: 1, fingerprint: 'fp-a' }),
            issue('gone', { fingerprint: 'fp-gone' }),
          ],
        },
      ]);

      const diff = await service.getAnalysisDiff('r1');

      expect(diff.matchedBy).toBe('fingerprint');
      expect(diff.newIssues.map((i: any) => i.id)).toEqual(['new']);
      expect(diff.resolvedIssues.map((i: any) => i.id)).toEqual(['gone']);
      expect(diff.scoreDelta).toBe(-10);
      expect(diff.totalIssuesDelta).toBe(0);
    });

    it('does not claim issues were resolved when a legacy report was truncated', async () => {
      prisma.analysisReport.findMany.mockResolvedValue([
        { totalIssues: 500, issues: [issue('a')] },
        { totalIssues: 1, issues: [issue('b')] },
      ]);
      expect(await service.getAnalysisDiff('r1')).toBeNull();
    });

    it('falls back to rule:file:line matching for old reports without fingerprints', async () => {
      prisma.analysisReport.findMany.mockResolvedValue([
        {
          id: 'l',
          totalIssues: 1,
          healthScore: null,
          issues: [issue('x', { fingerprint: null, line: 5 })],
        },
        {
          id: 'p',
          totalIssues: 1,
          healthScore: null,
          issues: [issue('y', { fingerprint: null, line: 5 })],
        },
      ]);
      prisma.healthScore.findMany.mockResolvedValue([
        { score: 60 },
        { score: 50 },
      ]);

      const diff = await service.getAnalysisDiff('r1');

      expect(diff.matchedBy).toBe('line');
      expect(diff.newIssuesCount).toBe(0);
      expect(diff.scoreDelta).toBe(10); // from the fallback score query
    });
  });

  describe('getRepoHistory', () => {
    it('uses each report’s linked score, and falls back for unlinked old rows', async () => {
      prisma.analysisReport.findMany.mockResolvedValue([
        { id: 'old', healthScore: null },
        { id: 'new', healthScore: { score: 90, grade: 'A' } },
      ]);
      prisma.healthScore.findMany.mockResolvedValue([
        { score: 40, grade: 'D' },
      ]);

      const history = await service.getRepoHistory('r1');

      expect(history.map((h) => [h.id, h.healthScore, h.grade])).toEqual([
        ['old', 40, 'D'],
        ['new', 90, 'A'],
      ]);
    });
  });

  describe('getGlobalIssues', () => {
    it('scopes to the user and sorts by real severity order', async () => {
      prisma.analysisReport.findMany.mockResolvedValue([
        { id: 'latest-a' },
        { id: 'latest-b' },
      ]);
      await service.getGlobalIssues('u1', {
        severity: 'high',
        page: 2,
        limit: 50,
      });

      const args = prisma.issue.findMany.mock.calls[0][0];
      expect(args.where).toMatchObject({
        repository: { ownerId: 'u1' },
        severity: 'high',
      });
      expect(args.orderBy[0]).toEqual({ severityRank: 'asc' });
      expect(args.where.reportId).toEqual({ in: ['latest-a', 'latest-b'] });
      expect(args.skip).toBe(50);
      expect(args.take).toBe(50);
    });
  });
});
