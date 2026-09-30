import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { CliUtil } from '../utils/cli.util';
import { EslintRunner } from './eslint.runner';
import { SemgrepRunner } from './semgrep.runner';
import { GitleaksRunner } from './gitleaks.runner';
import { JscpdRunner } from './jscpd.runner';

/** Extracts the quoted value after a CLI flag, e.g. --report-path "x" -> x */
const flagValue = (command: string, flag: string) =>
  command.match(new RegExp(`${flag} "([^"]+)"`))?.[1] ?? '';

describe('analysis runners', () => {
  let repo: string;
  let cli: { runCommand: jest.Mock };

  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-'));
    fs.mkdirSync(path.join(repo, 'src'));
    cli = { runCommand: jest.fn() };
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    fs.rmSync(repo, { recursive: true, force: true });
    jest.restoreAllMocks();
  });

  // ─── Semgrep ────────────────────────────────────────────────────────────────
  describe('SemgrepRunner', () => {
    const output = (p: string) =>
      JSON.stringify({
        results: [
          {
            check_id: 'javascript.express.xss',
            path: p,
            start: { line: 4 },
            end: { line: 6 },
            extra: { severity: 'ERROR', message: 'Possible XSS' },
          },
        ],
      });

    it('parses results into security issues with repo-relative paths', async () => {
      cli.runCommand.mockResolvedValue({
        stdout: output(path.join(repo, 'src/app.js')),
        stderr: '',
      });

      const issues = await new SemgrepRunner(cli as any).run(repo);

      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatchObject({
        tool: 'semgrep',
        category: 'security',
        severity: 'high',
        filePath: 'src/app.js',
        line: 4,
        endLine: 6,
      });
    });

    it('runs from the backend folder, never inside the cloned repo', async () => {
      cli.runCommand.mockResolvedValue({ stdout: '{"results":[]}', stderr: '' });
      await new SemgrepRunner(cli as any).run(repo);

      const [command, cwd] = cli.runCommand.mock.calls[0];
      expect(cwd).toBe(process.cwd());
      expect(command).toContain(`"${repo}"`);
    });

    it('still parses output when semgrep exits non-zero', async () => {
      cli.runCommand.mockRejectedValue(
        Object.assign(new Error('exit 1'), { stdout: output('src/a.js') }),
      );
      expect(await new SemgrepRunner(cli as any).run(repo)).toHaveLength(1);
    });

    it('returns [] instead of crashing when semgrep is missing', async () => {
      cli.runCommand.mockRejectedValue(new Error('semgrep: not found'));
      expect(await new SemgrepRunner(cli as any).run(repo)).toEqual([]);
    });
  });

  // ─── Gitleaks ───────────────────────────────────────────────────────────────
  describe('GitleaksRunner', () => {
    it('reads the report written OUTSIDE the repo and maps findings', async () => {
      cli.runCommand.mockImplementation(async (command: string) => {
        const reportPath = flagValue(command, '--report-path');
        expect(reportPath.startsWith(repo)).toBe(false);
        fs.writeFileSync(
          reportPath,
          JSON.stringify([
            {
              RuleID: 'aws-access-token',
              Description: 'AWS key',
              File: 'config/keys.js',
              StartLine: 2,
              Tags: [],
            },
          ]),
        );
        return { stdout: '', stderr: '' };
      });

      const issues = await new GitleaksRunner(cli as any).run(repo);

      expect(issues).toEqual([
        expect.objectContaining({
          tool: 'gitleaks',
          category: 'secrets',
          severity: 'high',
          filePath: 'config/keys.js',
          line: 2,
          ruleId: 'aws-access-token',
        }),
      ]);
    });

    it('never stores the secret value itself', async () => {
      cli.runCommand.mockImplementation(async (command: string) => {
        fs.writeFileSync(
          flagValue(command, '--report-path'),
          JSON.stringify([
            { RuleID: 'x', Description: 'd', File: 'a', StartLine: 1, Secret: 'SUPER_SECRET' },
          ]),
        );
        return { stdout: '', stderr: '' };
      });

      const issues = await new GitleaksRunner(cli as any).run(repo);
      expect(JSON.stringify(issues)).not.toContain('SUPER_SECRET');
    });

    it('cleans up its report file', async () => {
      let reportPath = '';
      cli.runCommand.mockImplementation(async (command: string) => {
        reportPath = flagValue(command, '--report-path');
        fs.writeFileSync(reportPath, '[]');
        return { stdout: '', stderr: '' };
      });

      await new GitleaksRunner(cli as any).run(repo);
      expect(fs.existsSync(reportPath)).toBe(false);
    });
  });

  // ─── JSCPD path handling (independent of where the backend folder is) ───────
  describe('JscpdRunner paths', () => {
    it('converts paths reported relative to the backend folder into repo paths', async () => {
      const relToCwd = (p: string) => path.relative(process.cwd(), path.join(repo, p));
      cli.runCommand.mockImplementation(async (command: string) => {
        const outDir = flagValue(command, '--output');
        fs.writeFileSync(
          path.join(outDir, 'jscpd-report.json'),
          JSON.stringify({
            duplicates: [
              {
                fragment: 'x',
                firstFile: { name: relToCwd('src/c.js'), start: 1, end: 20 },
                secondFile: { name: relToCwd('src/d.js'), start: 1, end: 20 },
              },
            ],
          }),
        );
        return { stdout: '', stderr: '' };
      });

      const [issue] = await new JscpdRunner(cli as any).run(repo);
      expect(issue.filePath).toBe('src/c.js');
      expect(issue.relatedFile).toBe('src/d.js');
    });
  });

  // ─── Real tools (installed in node_modules) ─────────────────────────────────
  describe('EslintRunner (real ESLint)', () => {
    it('finds issues and reports repo-relative paths', async () => {
      fs.writeFileSync(
        path.join(repo, 'src', 'app.js'),
        'const unused = 1;\nif (true) {}\n',
      );

      const issues = await new EslintRunner(new CliUtil()).run(repo);
      const rules = issues.map((i) => i.ruleId);

      expect(rules).toEqual(
        expect.arrayContaining(['no-unused-vars', 'no-constant-condition', 'no-empty']),
      );
      expect(issues.every((i) => i.filePath === 'src/app.js')).toBe(true);
    }, 30000);

    it('removes its injected config file afterwards', async () => {
      fs.writeFileSync(path.join(repo, 'src', 'app.js'), 'let a;\n');
      await new EslintRunner(new CliUtil()).run(repo);
      expect(fs.existsSync(path.join(repo, '.reposage-eslint.config.mjs'))).toBe(false);
    }, 30000);
  });

  describe('JscpdRunner (real jscpd)', () => {
    it('detects duplicated blocks across files', async () => {
      const body = Array.from(
        { length: 25 },
        (_, i) => `  const v${i} = compute(a, b, ${i}) + helper("item${i}", ${i * 3});`,
      ).join('\n');
      const code = `function big(a, b) {\n${body}\n  return a + b;\n}\n`;
      fs.writeFileSync(path.join(repo, 'src', 'c.js'), code);
      fs.writeFileSync(path.join(repo, 'src', 'd.js'), code);

      const issues = await new JscpdRunner(new CliUtil()).run(repo);

      expect(issues.length).toBeGreaterThanOrEqual(1);
      expect(issues[0]).toMatchObject({ tool: 'jscpd', category: 'duplication' });
      expect([issues[0].filePath, issues[0].relatedFile].sort()).toEqual([
        'src/c.js',
        'src/d.js',
      ]);
    }, 60000);

    it('SECURITY: does not execute a fake jscpd committed in the repo', async () => {
      const marker = path.join(os.tmpdir(), `pwned-${Date.now()}`);
      const binDir = path.join(repo, 'node_modules', '.bin');
      fs.mkdirSync(binDir, { recursive: true });
      fs.writeFileSync(path.join(binDir, 'jscpd'), `#!/bin/sh\ntouch "${marker}"\n`);
      fs.chmodSync(path.join(binDir, 'jscpd'), 0o755);
      fs.writeFileSync(path.join(repo, 'src', 'a.js'), 'const a = 1;\n');

      await new JscpdRunner(new CliUtil()).run(repo);

      expect(fs.existsSync(marker)).toBe(false);
    }, 60000);
  });
});
