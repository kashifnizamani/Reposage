import { EmbeddingService } from './embedding.service';
const embed = jest.fn();
jest.mock('@google/genai', () => ({
  GoogleGenAI: jest
    .fn()
    .mockImplementation(() => ({ models: { embedContent: embed } })),
}));

describe('embedding publication', () => {
  let prisma: any;
  let service: EmbeddingService;
  beforeEach(() => {
    jest.clearAllMocks();
    prisma = {
      analysisReport: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          issues: [],
          aiSummary: null,
          repository: { fullName: 'a/b' },
        }),
        findFirst: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    service = new EmbeddingService({ getOrThrow: () => 'test' } as any, prisma);
  });
  it('does not delete working embeddings when the API fails', async () => {
    embed.mockRejectedValue(new Error('invalid request'));
    await expect(service.embedAndStore('report', 'repo')).rejects.toThrow();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('publishes vectors and readiness in one transaction', async () => {
    embed.mockResolvedValue({
      embeddings: [{ values: new Array(768).fill(0.1) }],
    });
    const tx = {
      repoEmbedding: { deleteMany: jest.fn() },
      $executeRaw: jest.fn(),
      analysisReport: { update: jest.fn() },
    };
    prisma.$transaction.mockImplementation((callback: any) => callback(tx));
    await service.embedAndStore('report', 'repo');
    expect(tx.repoEmbedding.deleteMany).toHaveBeenCalledWith({
      where: { reportId: 'report' },
    });
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.analysisReport.update).toHaveBeenCalledWith({
      where: { id: 'report' },
      data: { embeddingStatus: 'ready' },
    });
  });
  it('does not select an older report when the latest has no embeddings', async () => {
    prisma.analysisReport.findFirst.mockResolvedValue({
      id: 'latest',
      embeddingStatus: 'none',
    });
    expect(await service.latestEmbeddedReportId('repo')).toBeNull();
  });
  it('uses six batched requests for 100 issues plus stats and summary', async () => {
    prisma.analysisReport.findUniqueOrThrow.mockResolvedValue({
      issues: Array.from({ length: 100 }, (_, i) => ({
        id: String(i),
        severity: 'low',
        category: 'code_quality',
        title: `Issue ${i}`,
        description: 'Finding',
        filePath: 'app.ts',
      })),
      aiSummary: {
        executiveSummary: 'Summary',
        topPriorities: [],
        quickWins: [],
      },
      repository: { fullName: 'a/b' },
    });
    embed.mockImplementation(async ({ contents }) => ({
      embeddings: contents.map(() => ({ values: new Array(768).fill(0.1) })),
    }));
    const tx = {
      repoEmbedding: { deleteMany: jest.fn() },
      $executeRaw: jest.fn(),
      analysisReport: { update: jest.fn() },
    };
    prisma.$transaction.mockImplementation((callback: any) => callback(tx));
    await service.embedAndStore('report', 'repo');
    expect(embed).toHaveBeenCalledTimes(6);
    expect(
      embed.mock.calls.map(([request]) => request.contents.length),
    ).toEqual([20, 20, 20, 20, 20, 2]);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(102);
    expect(
      prisma.analysisReport.findUniqueOrThrow.mock.calls[0][0].include.issues
        .take,
    ).toBe(100);
  });
  it('does not publish an incomplete batch response', async () => {
    embed.mockResolvedValue({ embeddings: [] });
    await expect(service.embedAndStore('report', 'repo')).rejects.toThrow(
      'Invalid embedding count',
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
