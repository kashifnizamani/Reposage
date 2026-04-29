import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';

import { CliUtil } from '../utils/cli.util';
import { readFileSync, unlinkSync, existsSync } from 'fs';
import * as path from 'path';

import { AnalysisRunner } from './base.runner';
import { AnalysisIssue } from '../dto/analysis-issue.dto';
import { mapGitleaksSeverity } from '../utils/severity.mapper';

@Injectable()
export class GitleaksRunner implements AnalysisRunner {
  private readonly logger = new Logger(GitleaksRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<AnalysisIssue[]> {
    const reportPath = path.join(repoPath, 'gitleaks-report.json');

    try {
      const command = `gitleaks detect --source . --report-format json --report-path ${reportPath} --exit-code 0`;

      await this.cliUtil.runCommand(command, repoPath);

      const reportContent = readFileSync(reportPath, 'utf-8');

      return this.parseGitleaksOutput(reportContent.trim() || '[]');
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

  private parseGitleaksOutput(output: string): AnalysisIssue[] {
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

        filePath: finding.File,
        line: finding.StartLine,

        ruleId: finding.RuleID,
      });
    }

    return issues;
  }
}
