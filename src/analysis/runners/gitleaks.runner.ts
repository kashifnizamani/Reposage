import { Injectable, Logger } from '@nestjs/common';
import { CliUtil } from '../utils/cli.util';
import { readFileSync } from 'fs';
import * as path from 'path';
import { unlinkSync, existsSync } from 'fs';

export interface SecretIssue {
  filePath: string;
  line: number;
  ruleId: string;
  description: string;
  severity: string;
  source: 'gitleaks';
}

export interface SecretScanResponse {
  status: 'success' | 'error' | 'not_configured';
  issues: SecretIssue[];
  errorMessage?: string;
}

@Injectable()
export class GitleaksRunner {
  private readonly logger = new Logger(GitleaksRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<SecretScanResponse> {
    try {
      const reportPath = path.join(repoPath, 'gitleaks-report.json');
      const command = `gitleaks detect --source . --report-format json --report-path ${reportPath} --exit-code 0`;

      await this.cliUtil.runCommand(command, repoPath);

      const reportContent = readFileSync(reportPath, 'utf-8');

      // Gitleaks writes empty array when no secrets found
      const issues = this.parseGitleaksOutput(reportContent.trim() || '[]');

      return { status: 'success', issues };
    } catch (error: any) {
      this.logger.error('Gitleaks execution failed', {
        message: error.message,
        stderr: error.stderr,
      });
      return { status: 'error', issues: [], errorMessage: error.message };
    }
  }

  private parseGitleaksOutput(output: string): SecretIssue[] {
    const parsed = JSON.parse(output);
    const issues: SecretIssue[] = [];

    for (const finding of parsed) {
      issues.push({
        filePath: finding.File,
        line: finding.StartLine,
        ruleId: finding.RuleID,
        description: finding.Description,
        severity: finding.Tags?.includes('high') ? 'high' : 'medium',
        source: 'gitleaks',
      });
    }

    return issues;
  }
}
