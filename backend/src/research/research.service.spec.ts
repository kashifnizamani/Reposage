import { ResearchService } from './research.service';

describe('ResearchService.createSample', () => {
  const makePrisma = (candidates: { id: string; tool: string }[]) => {
    const updates: { id: string; order: number }[] = [];
    const prisma: any = {
      analysisReport: { findFirst: jest.fn().mockResolvedValue({ id: 'rep' }) },
      issue: {
        findMany: jest.fn().mockResolvedValue(candidates),
        updateMany: jest.fn().mockResolvedValue({}),
        update: jest.fn(({ where, data }) => {
          updates.push({ id: where.id, order: data.evalSampleOrder });
          return {};
        }),
      },
      $transaction: jest.fn(async (ops: any[]) => ops),
    };
    return { prisma, updates };
  };

  const candidates = [
    ...Array.from({ length: 500 }, (_, i) => ({ id: `e${i}`, tool: 'eslint' })),
    ...Array.from({ length: 60 }, (_, i) => ({ id: `s${i}`, tool: 'semgrep' })),
    ...Array.from({ length: 10 }, (_, i) => ({
      id: `g${i}`,
      tool: 'gitleaks',
    })),
    ...Array.from({ length: 30 }, (_, i) => ({ id: `j${i}`, tool: 'jscpd' })),
  ];

  it('stratifies by tool with a minimum per tool and hits the exact size', async () => {
    const { prisma, updates } = makePrisma(candidates);
    const result = await new ResearchService(prisma).createSample({
      userId: 'u',
      repositoryIds: ['r1'],
      size: 200,
      minPerTool: 30,
      seed: 42,
    });

    expect(result.sampled).toBe(200);
    expect(result.byTool.gitleaks).toBe(10); // all available (fewer than the minimum)
    expect(result.byTool.semgrep).toBeGreaterThanOrEqual(30);
    expect(result.byTool.jscpd).toBe(30);
    expect(new Set(updates.map((u) => u.id)).size).toBe(200);
    expect(updates.map((u) => u.order).sort((a, b) => a - b)).toEqual([
      ...Array(200).keys(),
    ]);
  });

  it('is reproducible with the same seed', async () => {
    const a = makePrisma(candidates);
    const b = makePrisma(candidates);
    const params = {
      userId: 'u',
      repositoryIds: ['r1'],
      size: 100,
      minPerTool: 20,
      seed: 7,
    };
    await new ResearchService(a.prisma).createSample(params);
    await new ResearchService(b.prisma).createSample(params);
    expect(a.updates).toEqual(b.updates);
  });

  it('labelling queue hides the AI verdict (blind labelling)', async () => {
    const prisma: any = {
      issue: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'i1',
            repository: { fullName: 'a/b' },
            humanLabel: null,
            humanLabel2: null,
          },
        ]),
        count: jest.fn().mockResolvedValueOnce(10).mockResolvedValueOnce(4),
      },
    };
    const queue = await new ResearchService(prisma).getLabellingQueue('u', 1);
    const select = prisma.issue.findMany.mock.calls[0][0].select;
    expect(select.aiVerdict).toBeUndefined();
    expect(select.aiReason).toBeUndefined();
    expect(queue).toMatchObject({
      total: 10,
      labeled: 6,
      issues: [{ id: 'i1', repository: 'a/b' }],
    });
  });
});
