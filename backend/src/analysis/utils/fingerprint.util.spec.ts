import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { assignFingerprints } from './fingerprint.util';
import { AnalysisIssue } from '../dto/analysis-issue.dto';

const issue = (line: number, extra: Partial<AnalysisIssue> = {}): AnalysisIssue => ({
  id: `${line}`,
  tool: 'eslint',
  category: 'code_quality',
  severity: 'low',
  title: 'no-unused-vars',
  ruleId: 'no-unused-vars',
  description: '',
  filePath: 'src/app.js',
  line,
  ...extra,
});

describe('assignFingerprints', () => {
  let dir: string;
  const writeApp = (code: string) =>
    fs.writeFileSync(path.join(dir, 'src', 'app.js'), code);

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fp-'));
    fs.mkdirSync(path.join(dir, 'src'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('gives the SAME fingerprint when code moves to another line', () => {
    writeApp('const unused = 1;\n');
    const before = assignFingerprints(dir, [issue(1)]);
    const fpBefore = [...before.values()][0];

    writeApp('// new header\n// another line\nconst unused = 1;\n');
    const after = assignFingerprints(dir, [issue(3)]);
    const fpAfter = [...after.values()][0];

    expect(fpAfter).toBe(fpBefore);
  });

  it('ignores indentation / whitespace changes', () => {
    writeApp('const unused = 1;\n');
    const a = [...assignFingerprints(dir, [issue(1)]).values()][0];
    writeApp('    const   unused =   1;\n');
    const b = [...assignFingerprints(dir, [issue(1)]).values()][0];
    expect(a).toBe(b);
  });

  it('gives DIFFERENT fingerprints when the code itself changes', () => {
    writeApp('const unused = 1;\n');
    const a = [...assignFingerprints(dir, [issue(1)]).values()][0];
    writeApp('const unusedRenamed = 1;\n');
    const b = [...assignFingerprints(dir, [issue(1)]).values()][0];
    expect(a).not.toBe(b);
  });

  it('keeps identical lines apart with an occurrence counter', () => {
    writeApp('let x;\nlet x;\n');
    const fps = [...assignFingerprints(dir, [issue(1), issue(2)]).values()];
    expect(new Set(fps).size).toBe(2);
  });

  it('never reads files outside the repo', () => {
    const outside = issue(1, { filePath: '../../../../etc/passwd' });
    const inside = issue(1, { filePath: 'src/missing.js' });
    const [a, b] = [...assignFingerprints(dir, [outside, inside]).values()];
    // both fall back to "no code line" without throwing
    expect(a).toMatch(/^[0-9a-f]{40}$/);
    expect(b).toMatch(/^[0-9a-f]{40}$/);
  });
});
