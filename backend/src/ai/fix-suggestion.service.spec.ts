import { HttpException } from '@nestjs/common';
import {
  buildFixPrompt,
  codeBlockFor,
  FixIssue,
  FixSuggestionService,
  languageOf,
  parseFixResponse,
} from './fix-suggestion.service';

const mockGenerate = jest.fn();
jest.mock('@google/genai', () => ({
  ...jest.requireActual('@google/genai'),
  GoogleGenAI: jest
    .fn()
    .mockImplementation(() => ({ models: { generateContent: mockGenerate } })),
}));

const snippet = [
  "const express = require('express');", // 10
  'const app = express();', // 11
  '', // 12
  "app.get('/run', (req, res) => {", // 13
  '  const result = eval(req.query.code);', // 14  <- flagged
  '  res.send(String(result));', // 15
  '});', // 16
  '', // 17
  'app.listen(3000);', // 18
].join('\n');

const issue = (extra: Partial<FixIssue> = {}): FixIssue => ({
  id: 'i1',
  tool: 'semgrep',
  category: 'security',
  severity: 'high',
  ruleId: 'detect-eval-with-expression',
  title: 'eval',
  description: 'eval with user input',
  filePath: 'src/server.js',
  line: 14,
  endLine: 14,
  relatedFile: null,
  snippet,
  snippetStartLine: 10,
  ...extra,
});

describe('codeBlockFor', () => {
  it('takes the flagged lines plus 2 lines of context from the REAL snippet', () => {
    expect(codeBlockFor(issue())).toEqual({
      startLine: 12,
      code: [
        '',
        "app.get('/run', (req, res) => {",
        '  const result = eval(req.query.code);',
        '  res.send(String(result));',
        '});',
      ].join('\n'),
    });
  });

  it('stays inside the snippet at its edges', () => {
    expect(codeBlockFor(issue({ line: 10, endLine: 10 }))?.startLine).toBe(10);
  });

  it('returns null when a line in the block was shortened (would corrupt the file)', () => {
    const long = 'x'.repeat(240) + ' …';
    expect(
      codeBlockFor(
        issue({
          snippet: snippet.replace('  res.send(String(result));', long),
        }),
      ),
    ).toBeNull();
  });

  it('returns null without a snippet (e.g. reports from before snippets existed)', () => {
    expect(codeBlockFor(issue({ snippet: null }))).toBeNull();
  });
});

describe('buildFixPrompt / parseFixResponse', () => {
  it('marks the flagged line and includes the block to rewrite', () => {
    const prompt = buildFixPrompt(issue(), codeBlockFor(issue()));
    expect(prompt).toContain(
      '>>   14 |   const result = eval(req.query.code);',
    );
    expect(prompt).toContain('CODE TO FIX');
  });

  it('asks for explanation only when there is no code', () => {
    expect(buildFixPrompt(issue({ snippet: null }), null)).toMatch(
      /code is not available/,
    );
  });

  it('parses and cleans the model answer', () => {
    const parsed = parseFixResponse(
      JSON.stringify({
        summary: 'eval runs any code a visitor sends.',
        whyItMatters: 'An attacker could take over your server.',
        steps: ['Remove eval', 'Parse the input safely'],
        fixedCode: '```js\nconst result = Number(req.query.code);\n```',
        changes: ['Replaced eval with Number()'],
        caution: '',
      }),
    );
    expect(parsed.fixedCode).toBe('const result = Number(req.query.code);');
    expect(parsed.steps).toHaveLength(2);
  });

  it('rejects empty or unreadable answers', () => {
    expect(() => parseFixResponse('')).toThrow();
    expect(() => parseFixResponse('not json')).toThrow();
    expect(() => parseFixResponse('{"summary":""}')).toThrow();
  });

  it('detects the language from the file extension', () => {
    expect(languageOf('app/main.py')).toBe('python');
    expect(languageOf('src/App.tsx')).toBe('typescript');
    expect(languageOf('Makefile')).toBe('text');
  });
});

describe('FixSuggestionService.getFix', () => {
  const answer = {
    summary: 'eval runs any code a visitor sends.',
    whyItMatters: 'An attacker could take over your server.',
    steps: ['Remove eval'],
    fixedCode: [
      '',
      "app.get('/run', (req, res) => {",
      '  const result = Number(req.query.code);',
      '  res.send(String(result));',
      '});',
    ].join('\n'),
    changes: ['Replaced eval with Number()'],
    caution: 'Test the /run route.',
  };
  let prisma: any;
  let service: FixSuggestionService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockGenerate.mockResolvedValue({ text: JSON.stringify(answer) });
    prisma = {
      issue: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ ...issue(), fixSuggestion: null }),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    service = new FixSuggestionService(
      { getOrThrow: () => 'key' } as any,
      prisma,
    );
  });

  it('generates, keeps the REAL original code, and saves the suggestion', async () => {
    const fix = await service.getFix('i1');
    expect(fix.originalCode).toBe(codeBlockFor(issue())!.code); // from the repo, not the AI
    expect(fix.originalStartLine).toBe(12);
    expect(fix.fixedCode).toContain('Number(req.query.code)');
    expect(fix.language).toBe('javascript');
    expect(prisma.issue.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'i1' },
        data: expect.objectContaining({ fixSuggestion: fix }),
      }),
    );
    const config = mockGenerate.mock.calls[0][0].config;
    expect(config).toMatchObject({ responseMimeType: 'application/json' });
  });

  it('returns the saved suggestion without calling Gemini again', async () => {
    prisma.issue.findUnique.mockResolvedValue({
      ...issue(),
      fixSuggestion: { summary: 'saved' },
    });
    await expect(service.getFix('i1')).resolves.toEqual({ summary: 'saved' });
    expect(mockGenerate).not.toHaveBeenCalled();
  });

  it('refresh=true generates a new one', async () => {
    prisma.issue.findUnique.mockResolvedValue({
      ...issue(),
      fixSuggestion: { summary: 'saved' },
    });
    await service.getFix('i1', { refresh: true });
    expect(mockGenerate).toHaveBeenCalledTimes(1);
  });

  it('a "fix" identical to the original is shown as steps only', async () => {
    mockGenerate.mockResolvedValue({
      text: JSON.stringify({
        ...answer,
        fixedCode: codeBlockFor(issue())!.code,
      }),
    });
    expect((await service.getFix('i1')).fixedCode).toBeNull();
  });

  it('Gemini errors become clear HTTP errors (e.g. daily limit → 429)', async () => {
    mockGenerate.mockRejectedValue(
      Object.assign(new Error('RESOURCE_EXHAUSTED GenerateRequestsPerDay'), {
        status: 429,
      }),
    );
    const error = await service.getFix('i1').catch((e) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect(error.getStatus()).toBe(429);
    expect(prisma.issue.update).not.toHaveBeenCalled();
  });
});
