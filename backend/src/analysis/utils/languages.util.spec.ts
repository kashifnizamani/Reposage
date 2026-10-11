import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { codeQualityCoverage, detectLanguages } from './languages.util';

describe('languages', () => {
  let dir: string;
  beforeEach(() => (dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lang-'))));
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
  const touch = (rel: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), 'x');
  };

  it('counts source files per language, skipping dependency folders', async () => {
    touch('src/a.ts');
    touch('src/b.jsx');
    touch('app/main.py');
    touch('node_modules/lib/x.js');
    touch('.venv/lib/y.py');
    touch('public/app.min.js');
    expect(await detectLanguages(dir)).toEqual({
      'JavaScript/TypeScript': 2,
      Python: 1,
    });
  });

  it('separates checked from notable unchecked languages', () => {
    const coverage = codeQualityCoverage({
      'JavaScript/TypeScript': 40,
      Python: 2,
      Java: 12,
      Go: 1,
    });
    expect(coverage.checked).toEqual(['JavaScript/TypeScript', 'Python']);
    expect(coverage.notChecked).toEqual([{ language: 'Java', files: 12 }]); // Go below threshold
  });
});
