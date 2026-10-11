import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execSync } from 'child_process';
import { CliUtil } from '../utils/cli.util';
import { RuffRunner } from './ruff.runner';
import { mapRuffSeverity } from '../utils/severity.mapper';

const ruffInstalled = (() => {
  try {
    execSync('ruff --version', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

describe('RuffRunner', () => {
  let repo: string;
  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'ruff-'));
    fs.mkdirSync(path.join(repo, 'app'));
  });
  afterEach(() => fs.rmSync(repo, { recursive: true, force: true }));

  it('maps Ruff JSON output to code-quality issues with repo-relative paths', async () => {
    const cli = {
      runCommand: jest.fn().mockResolvedValue({
        stdout: JSON.stringify([
          {
            code: 'F401',
            message: '`os` imported but unused',
            filename: path.join(repo, 'app/main.py'),
            location: { row: 1, column: 8 },
            end_location: { row: 1, column: 10 },
          },
          {
            code: null,
            message: 'Expected `)`',
            filename: path.join(repo, 'app/bad.py'),
            location: { row: 2, column: 1 },
          },
        ]),
        stderr: '',
      }),
    };
    const issues = await new RuffRunner(cli as any).run(repo);
    expect(issues).toEqual([
      expect.objectContaining({
        tool: 'ruff',
        category: 'code_quality',
        severity: 'low',
        filePath: 'app/main.py',
        line: 1,
        ruleId: 'F401',
      }),
      expect.objectContaining({
        severity: 'high',
        title: 'Python syntax error',
        filePath: 'app/bad.py',
      }),
    ]);
    const [command, cwd] = cli.runCommand.mock.calls[0];
    expect(cwd).toBe(process.cwd()); // never runs inside the cloned repo
    expect(command).toContain('--isolated'); // repo config cannot switch rules off
  });

  it('explains clearly when Ruff is not installed', async () => {
    const cli = {
      runCommand: jest.fn().mockRejectedValue(
        Object.assign(new Error('Command failed'), {
          stderr: '/bin/sh: 1: ruff: not found',
        }),
      ),
    };
    await expect(new RuffRunner(cli as any).run(repo)).rejects.toThrow(
      'Ruff is not installed',
    );
  });

  it('severity: syntax errors high, likely bugs medium, clean-ups low', () => {
    expect(mapRuffSeverity('invalid-syntax')).toBe('high');
    expect(mapRuffSeverity('E999')).toBe('high');
    expect(mapRuffSeverity('F821')).toBe('medium'); // undefined name
    expect(mapRuffSeverity('B006')).toBe('medium');
    expect(mapRuffSeverity('E722')).toBe('medium');
    expect(mapRuffSeverity('F401')).toBe('low');
    expect(mapRuffSeverity('F841')).toBe('low');
  });

  (ruffInstalled ? it : it.skip)(
    "REAL Ruff: finds issues and ignores the repository's own config",
    async () => {
      fs.writeFileSync(
        path.join(repo, 'app/main.py'),
        'import os\n\ndef f(x):\n    if x == None:\n        return undefined_name\n',
      );
      fs.writeFileSync(
        path.join(repo, 'pyproject.toml'),
        '[tool.ruff]\nlint.ignore = ["F401"]\n',
      );

      const issues = await new RuffRunner(new CliUtil()).run(repo);
      const rules = issues.map((i) => i.ruleId);
      expect(rules).toEqual(expect.arrayContaining(['F401', 'E711', 'F821']));
      expect(issues.every((i) => i.filePath === 'app/main.py')).toBe(true);
    },
    30000,
  );
});
