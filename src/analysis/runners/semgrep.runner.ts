import { Injectable, Logger } from '@nestjs/common';
import { CliUtil } from '../utils/cli.util';

export interface SecurityIssue {
  filePath: string;
  line: number;
  ruleId: string;
  message: string;
  severity: string;
  category?: string;
  source: 'semgrep';
}

export interface SecurityToolResponse {
  status: 'success' | 'error' | 'not_configured';
  issues: SecurityIssue[];
  errorMessage?: string;
}

@Injectable()
export class SemgrepRunner {
  private readonly logger = new Logger(SemgrepRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<SecurityToolResponse> {
    try {
      // Run Semgrep with official security rules
      const command = 'semgrep --config=p/owasp-top-ten --json';

      const { stdout } = await this.cliUtil.runCommand(command, repoPath);

      const issues = this.parseSemgrepOutput(stdout);

      return {
        status: 'success',
        issues,
      };
    } catch (error: any) {
      this.logger.error('Semgrep execution failed', error);

      return {
        status: 'error',
        issues: [],
        errorMessage: error.message,
      };
    }
  }

  private parseSemgrepOutput(output: string): SecurityIssue[] {
    const parsed = JSON.parse(output);
    const issues: SecurityIssue[] = [];

    for (const result of parsed.results) {
      issues.push({
        filePath: result.path,
        line: result.start.line,
        ruleId: result.check_id,
        message: result.extra.message,
        severity: result.extra.severity,
        category: result.extra.metadata?.category,
        source: 'semgrep',
      });
    }

    return issues;
  }
}
