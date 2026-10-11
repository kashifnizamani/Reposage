import { AiService } from './ai.service';
const generate = jest.fn();
jest.mock('@google/genai', () => ({
  GoogleGenAI: jest
    .fn()
    .mockImplementation(() => ({ models: { generateContent: generate } })),
}));

describe('AI summary validation', () => {
  let prisma: any;
  let service: AiService;
  beforeEach(() => {
    jest.clearAllMocks();
    prisma = {
      analysisReport: {
        update: jest.fn(),
        findUniqueOrThrow: jest
          .fn()
          .mockResolvedValue({ totalIssues: 0, issues: [] }),
      },
      aiSummary: { upsert: jest.fn() },
    };
    service = new AiService({ getOrThrow: () => 'test' } as any, prisma);
  });
  it('rejects malformed structures without storing a summary', async () => {
    generate.mockResolvedValue({
      text: JSON.stringify({
        executiveSummary: 'ok',
        topPriorities: 'invalid',
        quickWins: [],
      }),
    });
    await expect(service.summarizeAndStore('r1')).rejects.toThrow(
      'required schema',
    );
    expect(prisma.aiSummary.upsert).not.toHaveBeenCalled();
    expect(prisma.analysisReport.update).toHaveBeenLastCalledWith({
      where: { id: 'r1' },
      data: { aiStatus: 'failed' },
    });
  });
  it('clears invented tasks when a report has no findings', async () => {
    generate.mockResolvedValue({
      text: JSON.stringify({
        executiveSummary: 'No findings in this scan.',
        topPriorities: ['invented'],
        quickWins: ['invented'],
      }),
    });
    await service.summarizeAndStore('r1');
    expect(prisma.aiSummary.upsert.mock.calls[0][0].create).toMatchObject({
      topPriorities: [],
      quickWins: [],
    });
  });
});
