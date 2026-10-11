import {
  buildTriagePrompt,
  parseTriageResponse,
  TriageInput,
  TriageService,
} from './triage.service';

const mockGenerate = jest.fn();
jest.mock('@google/genai', () => ({
  ...jest.requireActual('@google/genai'),
  GoogleGenAI: jest
    .fn()
    .mockImplementation(() => ({ models: { generateContent: mockGenerate } })),
}));

const input = (id: string, extra: Partial<TriageInput> = {}): TriageInput => ({
  id,
  tool: 'semgrep',
  category: 'security',
  severity: 'high',
  ruleId: 'detect-eval',
  title: 'detect-eval',
  description: 'eval with user input',
  filePath: 'src/app.js',
  line: 3,
  snippet: 'const a = 1;\nconst b = 2;\neval(req.query.x);',
  snippetStartLine: 1,
  ...extra,
});

describe('TriageService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.TRIAGE_MIN_INTERVAL_MS = '1'; // no pacing in tests
    process.env.TRIAGE_BATCH_SIZE = '2';
  });

  afterAll(() => {
    delete process.env.TRIAGE_MIN_INTERVAL_MS;
    delete process.env.TRIAGE_BATCH_SIZE;
  });

  describe('buildTriagePrompt', () => {
    it('includes numbered code and marks the flagged line', () => {
      const prompt = buildTriagePrompt([input('a')], { withContext: true });
      expect(prompt).toContain('### id: a');
      expect(prompt).toContain('>>    3 | eval(req.query.x);');
      expect(prompt).toContain('      1 | const a = 1;');
    });

    it('ABLATION: leaves the code out when withContext is false', () => {
      const prompt = buildTriagePrompt([input('a')], { withContext: false });
      expect(prompt).toContain('rule: detect-eval');
      expect(prompt).not.toContain('eval(req.query.x)');
    });
  });

  describe('parseTriageResponse', () => {
    it('returns one result per input, in input order', () => {
      const text = JSON.stringify([
        {
          id: 'b',
          verdict: 'false_positive',
          confidence: 0.8,
          reason: 'test file',
          fix: 'x',
        },
        {
          id: 'a',
          verdict: 'true_positive',
          confidence: 0.95,
          reason: 'user input',
          fix: 'remove eval',
        },
      ]);
      const out = parseTriageResponse(text, [input('a'), input('b')]);
      expect(out.map((r) => [r.id, r.verdict])).toEqual([
        ['a', 'true_positive'],
        ['b', 'false_positive'],
      ]);
      expect(out[1].fix).toBe(''); // fixes only for real problems
    });

    it('fills missing answers with "uncertain" and sanitises bad values', () => {
      const text =
        '```json\n[{"id":"a","verdict":"maybe","confidence":7,"reason":"?","fix":""}]\n```';
      const out = parseTriageResponse(text, [input('a'), input('b')]);
      expect(out[0]).toMatchObject({ verdict: 'uncertain', confidence: 1 });
      expect(out[1]).toMatchObject({
        id: 'b',
        verdict: 'uncertain',
        confidence: 0,
      });
    });
  });

  describe('classify', () => {
    it('batches issues (TRIAGE_BATCH_SIZE) and uses JSON mode at temperature 0', async () => {
      mockGenerate.mockImplementation(async ({ contents }: any) => ({
        text: JSON.stringify(
          [...contents.matchAll(/### id: (\S+)/g)].map((m: any) => ({
            id: m[1],
            verdict: 'true_positive',
            confidence: 0.9,
            reason: 'r',
            fix: 'f',
          })),
        ),
      }));
      const service = new TriageService(
        { getOrThrow: () => 'key' } as any,
        {} as any,
      );

      const { results, calls } = await service.classify(
        [input('a'), input('b'), input('c')],
        { withContext: true },
      );

      expect(calls).toBe(2);
      expect(results.map((r) => r.id)).toEqual(['a', 'b', 'c']);
      const config = mockGenerate.mock.calls[0][0].config;
      expect(config).toMatchObject({
        temperature: 0,
        responseMimeType: 'application/json',
      });
      expect(config.responseSchema).toBeDefined();
    });

    it('does not retry non-retryable errors', async () => {
      mockGenerate.mockRejectedValue(
        Object.assign(new Error('bad key'), { status: 400 }),
      );
      const service = new TriageService(
        { getOrThrow: () => 'key' } as any,
        {} as any,
      );
      await expect(
        service.classify([input('a')], { withContext: true }),
      ).rejects.toThrow('bad key');
      expect(mockGenerate).toHaveBeenCalledTimes(1);
    });
  });

  describe('computeAdjustedScore', () => {
    const service = (report: any, falsePositives: any[]) =>
      new TriageService(
        { getOrThrow: () => 'key' } as any,
        {
          analysisReport: {
            findUniqueOrThrow: jest.fn().mockResolvedValue(report),
          },
          issue: { findMany: jest.fn().mockResolvedValue(falsePositives) },
        } as any,
      );

    it('is null for old reports without stored impact', async () => {
      await expect(
        service({ impactTotal: null }, []).computeAdjustedScore('r'),
      ).resolves.toBeNull();
    });

    it('removes confident false positives and lifts the secret cap when all secrets were false alarms', async () => {
      const report = {
        impactTotal: 6.3,
        linesOfCode: 20000,
        critical: 0,
        secretsCount: 1,
      };
      const withoutTriage = await service(report, []).computeAdjustedScore('r');
      const adjusted = await service(report, [
        { severity: 'high', category: 'secrets' },
      ]).computeAdjustedScore('r');

      expect(withoutTriage).toBeLessThanOrEqual(69); // secrets cap applies
      expect(adjusted).toBe(100); // the only issue was a false alarm
    });
  });
});
