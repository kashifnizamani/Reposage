import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';

import { CliUtil } from '../utils/cli.util';
import {
  readFileSync,
  writeFileSync,
  unlinkSync,
  existsSync,
  mkdirSync,
} from 'fs';
import * as os from 'os';
import * as path from 'path';

import { AnalysisRunner } from './base.runner';
import { AnalysisIssue } from '../dto/analysis-issue.dto';
import { mapGitleaksSeverity } from '../utils/severity.mapper';
import { quote, safeRepoRelativePath } from '../utils/tool-paths.util';

@Injectable()
export class GitleaksRunner implements AnalysisRunner {
  private readonly logger = new Logger(GitleaksRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<AnalysisIssue[]> {
    // Report goes OUTSIDE the cloned repo, in our own temp folder.
    const reportDir = path.join(os.tmpdir(), 'reposage-analysis');
    const reportPath = path.join(reportDir, `gitleaks-${randomUUID()}.json`);

    const configPath = path.join(reportDir, `gitleaks-${randomUUID()}.toml`);
    try {
      mkdirSync(reportDir, { recursive: true });

      writeFileSync(configPath, '[extend]\nuseDefault = true\n', {
        flag: 'wx',
      });
      // SECURITY: run from RepoSage's own folder, not inside the cloned repo
      // (on Windows cmd.exe searches the current folder for executables first).
      const command = `gitleaks detect --no-git --source ${quote(repoPath)} --report-format json --report-path ${quote(reportPath)} --exit-code 0 --redact --ignore-gitleaks-allow --config ${quote(configPath)}`;

      await this.cliUtil.runCommand(command, process.cwd());

      if (!existsSync(reportPath)) {
        throw new Error('Gitleaks did not produce a report');
      }

      const reportContent = readFileSync(reportPath, 'utf-8');

      return this.parseGitleaksOutput(reportContent.trim() || '[]', repoPath);
    } catch (error: any) {
      this.logger.error('Gitleaks failed', {
        message: error.message,
        code: error.code,
        stderr: error.stderr,
        stdout: error.stdout,
      });
      throw new Error('Gitleaks scan failed');
    } finally {
      if (existsSync(configPath)) unlinkSync(configPath);
      // cleanup report file
      if (existsSync(reportPath)) {
        try {
          unlinkSync(reportPath);
        } catch {
          this.logger.warn('Failed to delete gitleaks report file');
        }
      }
    }
  }

  private parseGitleaksOutput(
    output: string,
    repoPath: string,
  ): AnalysisIssue[] {
    const parsed = JSON.parse(output);
    const issues: AnalysisIssue[] = [];

    for (const finding of parsed) {
      const filePath = safeRepoRelativePath(repoPath, finding.File);
      if (!filePath) {
        this.logger.warn(
          `Skipping Gitleaks finding outside the repository: ${finding.File}`,
        );
        continue;
      }
      issues.push({
        id: randomUUID(),

        tool: 'gitleaks',
        category: 'secrets',
        severity: mapGitleaksSeverity(finding.Tags?.[0]),

        title: finding.RuleID,
        description: finding.Description,

        filePath,
        line: finding.StartLine,

        ruleId: finding.RuleID,
      });
    }

    return issues;
  }
}
