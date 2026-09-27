import { ChatService } from './chat.service';

const mockGenerate = jest.fn();
const mockEmbed = jest.fn();

jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: { generateContent: mockGenerate, embedContent: mockEmbed },
  })),
}));

describe('ChatService (RAG)', () => {
  let prisma: any;
  let embeddingService: any;
  let service: ChatService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockEmbed.mockResolvedValue({ embeddings: [{ values: new Array(768).fill(0.1) }] });
    mockGenerate.mockResolvedValue({ text: 'Fix the eval in src/app.js' });

    prisma = {
      chatSession: {
        findFirst: jest.fn().mockResolvedValue({ id: 's1' }),
        create: jest.fn(),
        update: jest.fn(),
      },
      chatMessage: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() },
    };
    embeddingService = {
      latestEmbeddedReportId: jest.fn().mockResolvedValue('latest-report'),
      similarChunks: jest.fn().mockResolvedValue([
        { content: '[HIGH] no-eval in src/app.js', chunkType: 'issue', metadata: {} },
      ]),
    };
    service = new ChatService(
      { getOrThrow: () => 'test-key' } as any,
      embeddingService,
      prisma,
    );
  });

  it('searches ONLY the latest analysis report', async () => {
    await service.chat('r1', 'repo', 'u1', 'What is critical?', 's1');
    expect(embeddingService.similarChunks).toHaveBeenCalledWith(
      'r1',
      expect.any(Array),
      6,
      'latest-report',
    );
  });

  it('answers without calling Gemini when no analysis data exists', async () => {
    embeddingService.similarChunks.mockResolvedValue([]);
    const res = await service.chat('r1', 'repo', 'u1', 'hi', 's1');
    expect(res.reply).toMatch(/No analysis data/);
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it('sends at most 20 history messages, starting with a user turn', async () => {
    const history = Array.from({ length: 31 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'model',
      content: `m${i}`,
    }));
    prisma.chatMessage.findMany.mockResolvedValue(history);

    await service.chat('r1', 'repo', 'u1', 'next', 's1');

    const contents = mockGenerate.mock.calls[0][0].contents;
    const historyPart = contents.slice(0, -1);
    expect(historyPart.length).toBeLessThanOrEqual(20);
    expect(historyPart[0].role).toBe('user');
    expect(contents[contents.length - 1].parts[0].text).toBe('next');
  });

  it('grounds Gemini with the retrieved context', async () => {
    await service.chat('r1', 'repo', 'u1', 'q', 's1');
    const { systemInstruction } = mockGenerate.mock.calls[0][0].config;
    expect(systemInstruction).toContain('[HIGH] no-eval in src/app.js');
  });
});
