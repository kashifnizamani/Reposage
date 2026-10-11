import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  captureSnippets,
  maskSecrets,
  shannonEntropy,
} from './code-context.util';
import { AnalysisIssue } from '../dto/analysis-issue.dto';

describe('code context', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctx-'));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  const issue = (extra: Partial<AnalysisIssue>): AnalysisIssue => ({
    id: '1',
    tool: 'eslint',
    category: 'code_quality',
    severity: 'low',
    title: 't',
    description: '',
    filePath: 'a.js',
    line: 6,
    ...extra,
  });

  it('captures ±5 lines around the issue with the correct start line', () => {
    const lines = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`);
    fs.writeFileSync(path.join(dir, 'a.js'), lines.join('\n'));
    const snip = captureSnippets(dir, [issue({ line: 10 })])
      .values()
      .next().value!;
    expect(snip.startLine).toBe(5);
    expect(snip.snippet.split('\n')).toEqual(lines.slice(4, 15));
  });

  it('PRIVACY: masks secret values but keeps useful signals', () => {
    fs.writeFileSync(
      path.join(dir, 'a.js'),
      'const key = "AKIAIOSFODNN7REALKEY9";\n',
    );
    const snip = captureSnippets(dir, [
      issue({ category: 'secrets', tool: 'gitleaks', line: 1 }),
    ])
      .values()
      .next().value!;
    expect(snip.snippet).not.toContain('AKIAIOSFODNN7REALKEY9');
    expect(snip.snippet).toMatch(/<masked len=21 entropy=\d\.\d prefix=AKIA>/);
  });

  it('leaves ordinary words, paths and MIME types readable', () => {
    expect(maskSecrets('"Content-Type: application/json"')).toContain(
      'application/json',
    );
    expect(
      maskSecrets('import x from "./components/HeaderComponent"'),
    ).toContain('HeaderComponent');
  });

  it('still masks passwords without digits', () => {
    expect(maskSecrets('password = "SuperSecretPassword"')).not.toContain(
      'SuperSecretPassword',
    );
  });

  it('marks placeholder-looking secrets', () => {
    expect(maskSecrets('token = "your_api_key_goes_here_1234"')).toContain(
      'placeholder-like',
    );
  });

  it('does not mask non-secret issues', () => {
    fs.writeFileSync(
      path.join(dir, 'a.js'),
      'const averyveryverylongidentifier = 1;\n',
    );
    const snip = captureSnippets(dir, [issue({ line: 1 })])
      .values()
      .next().value!;
    expect(snip.snippet).toContain('averyveryverylongidentifier');
  });

  it('skips missing files and files outside the repo', () => {
    const out = captureSnippets(dir, [
      issue({ filePath: 'nope.js' }),
      issue({ filePath: '../../etc/passwd' }),
    ]);
    expect(out.size).toBe(0);
  });

  it('entropy: random strings score higher than repetitive ones', () => {
    expect(shannonEntropy('aaaaaaaaaaaaaaaa')).toBe(0);
    expect(shannonEntropy('q8Z!r2Lp0vX7mN4k')).toBeGreaterThan(3.5);
  });
});
