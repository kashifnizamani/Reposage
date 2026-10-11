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
    mockEmbed.mockResolvedValue({
      embeddings: [{ values: new Array(768).fill(0.1) }],
    });
    mockGenerate.mockResolvedValue({ text: 'Fix the eval in src/app.js' });

    prisma = {
      chatSession: {
        findFirst: jest.fn().mockResolvedValue({ id: 's1' }),
        create: jest.fn().mockResolvedValue({ id: 'new-session' }),
        delete: jest.fn().mockResolvedValue({}),
        update: jest.fn(),
      },
      chatMessage: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'msg-1' }),
        delete: jest.fn().mockResolvedValue({}),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    embeddingService = {
      latestEmbeddedReportId: jest.fn().mockResolvedValue('latest-report'),
      relatedIssues: jest.fn().mockResolvedValue([]),
      similarChunks: jest.fn().mockResolvedValue([
        {
          content: '[HIGH] no-eval in src/app.js',
          chunkType: 'issue',
          metadata: {},
        },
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

  it('does not fall back to older embeddings when the latest report is not ready', async () => {
    embeddingService.latestEmbeddedReportId.mockResolvedValue(null);
    const result = await service.chat('r1', 'repo', 'u1', 'hi', 's1');
    expect(result.sources).toEqual([]);
    expect(embeddingService.similarChunks).not.toHaveBeenCalled();
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it('returns saved source citations with conversation history', async () => {
    prisma.chatMessage.findMany.mockResolvedValue([
      { role: 'model', content: 'answer', sources: [{ chunkType: 'issue' }] },
    ]);
    expect((await service.getSessionMessages('s1'))[0]).toHaveProperty(
      'sources',
      [{ chunkType: 'issue' }],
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
    prisma.chatMessage.findMany.mockResolvedValue(history.slice(-20).reverse());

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

  it('rate limit: answers with 429 + a clear message, and removes the unanswered question', async () => {
    const rateLimit = Object.assign(new Error('RESOURCE_EXHAUSTED quota'), {
      status: 429,
    });
    mockGenerate.mockRejectedValue(rateLimit);

    jest.useFakeTimers();
    const pending = service.chat('r1', 'repo', 'u1', 'q', 's1').catch((e) => e);
    await jest.advanceTimersByTimeAsync(60_000); // skip the automatic retries
    const error = await pending;
    jest.useRealTimers();

    expect(mockGenerate).toHaveBeenCalledTimes(3); // 1 try + 2 retries

    expect(error.getStatus()).toBe(429);
    expect(error.getResponse()).toMatchObject({ code: 'AI_RATE_LIMIT' });
    expect(prisma.chatMessage.delete).toHaveBeenCalledWith({
      where: { id: 'msg-1' },
    });
    expect(prisma.chatSession.delete).not.toHaveBeenCalled(); // existing session kept
  });

  it('failure in a brand-new session also removes the empty session', async () => {
    mockGenerate.mockRejectedValue(
      Object.assign(new Error('UNAVAILABLE overloaded'), { status: 503 }),
    );
    prisma.chatSession.findFirst.mockResolvedValue(null);

    jest.useFakeTimers();
    const pending = service.chat('r1', 'repo', 'u1', 'q').catch((e) => e);
    await jest.advanceTimersByTimeAsync(60_000);
    const error = await pending;
    jest.useRealTimers();

    expect(error.getStatus()).toBe(503);
    expect(prisma.chatSession.delete).toHaveBeenCalledWith({
      where: { id: 'new-session' },
    });
  });
});
