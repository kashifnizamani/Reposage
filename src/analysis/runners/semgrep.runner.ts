import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';

import { CliUtil } from '../utils/cli.util';
import { AnalysisRunner } from './base.runner';
import { AnalysisIssue } from '../dto/analysis-issue.dto';
import { mapSemgrepSeverity } from '../utils/severity.mapper';

@Injectable()
export class SemgrepRunner implements AnalysisRunner {
  private readonly logger = new Logger(SemgrepRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<AnalysisIssue[]> {
    try {
      const command = 'semgrep --config=p/owasp-top-ten --json';

      const { stdout } = await this.cliUtil.runCommand(command, repoPath);

      return this.parseSemgrepOutput(stdout);
    } catch (error: any) {
      this.logger.error('Semgrep execution failed', {
        message: error.message,
        stderr: error.stderr,
      });

      return [];
    }
  }

  private parseSemgrepOutput(output: string): AnalysisIssue[] {
    const parsed = JSON.parse(output);
    const issues: AnalysisIssue[] = [];

    for (const result of parsed.results || []) {
      issues.push({
        id: randomUUID(),

        tool: 'semgrep',
        category: 'security',
        severity: mapSemgrepSeverity(result.extra?.severity),

        title: result.check_id,
        description: result.extra?.message,

        filePath: result.path,
        line: result.start?.line,
        endLine: result.end?.line,

        ruleId: result.check_id,
      });
    }

    return issues;
  }
}
