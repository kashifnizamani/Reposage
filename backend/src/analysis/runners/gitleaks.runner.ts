import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';

import { CliUtil } from '../utils/cli.util';
import { readFileSync, unlinkSync, existsSync, mkdirSync } from 'fs';
import * as os from 'os';
import * as path from 'path';

import { AnalysisRunner } from './base.runner';
import { AnalysisIssue } from '../dto/analysis-issue.dto';
import { mapGitleaksSeverity } from '../utils/severity.mapper';
import { quote, toRepoRelativePath } from '../utils/tool-paths.util';

@Injectable()
export class GitleaksRunner implements AnalysisRunner {
  private readonly logger = new Logger(GitleaksRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<AnalysisIssue[]> {
    // Report goes OUTSIDE the cloned repo, in our own temp folder.
    const reportDir = path.join(os.tmpdir(), 'reposage-analysis');
    const reportPath = path.join(reportDir, `gitleaks-${randomUUID()}.json`);

    try {
      mkdirSync(reportDir, { recursive: true });

      // SECURITY: run from RepoSage's own folder, not inside the cloned repo
      // (on Windows cmd.exe searches the current folder for executables first).
      const command = `gitleaks detect --source ${quote(repoPath)} --report-format json --report-path ${quote(reportPath)} --exit-code 0`;

      await this.cliUtil.runCommand(command, process.cwd());

      if (!existsSync(reportPath)) {
        return [];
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
      return [];
    } finally {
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

  private parseGitleaksOutput(output: string, repoPath: string): AnalysisIssue[] {
    const parsed = JSON.parse(output);
    const issues: AnalysisIssue[] = [];

    for (const finding of parsed) {
      issues.push({
        id: randomUUID(),

        tool: 'gitleaks',
        category: 'secrets',
        severity: mapGitleaksSeverity(finding.Tags?.[0]),

        title: finding.RuleID,
        description: finding.Description,

        filePath: toRepoRelativePath(repoPath, finding.File),
        line: finding.StartLine,

        ruleId: finding.RuleID,
      });
    }

    return issues;
  }
}
