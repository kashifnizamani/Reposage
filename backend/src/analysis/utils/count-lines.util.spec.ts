import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { countLinesOfCode } from './count-lines.util';

describe('countLinesOfCode', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'loc-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const write = (rel: string, content: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), content);
  };

  it('counts non-empty lines of source files', async () => {
    write('src/a.ts', 'const a = 1;\n\n  \nconst b = 2;\n');
    write('src/b.py', 'x = 1\ny = 2\nz = 3\n');
    expect(await countLinesOfCode(dir)).toBe(5);
  });

  it('ignores node_modules, .git, build output, lock/config and minified files', async () => {
    write('src/a.js', 'one\n');
    write('node_modules/lib/index.js', 'x\n'.repeat(100));
    write('.git/hooks/x.sh', 'x\n'.repeat(100));
    write('dist/bundle.js', 'x\n'.repeat(100));
    write('package-lock.json', '{}\n'.repeat(100));
    write('public/app.min.js', 'x\n'.repeat(100));
    expect(await countLinesOfCode(dir)).toBe(1);
  });

  it('returns 0 for a missing folder instead of throwing', async () => {
    expect(await countLinesOfCode(path.join(dir, 'nope'))).toBe(0);
  });
});
