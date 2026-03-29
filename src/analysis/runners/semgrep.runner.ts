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
      // --disable-version-check: skips the network call Semgrep makes on every run
      //   to check for updates — saves ~2–3 seconds per analysis
      // --timeout 30: per-file timeout so a single complex file can't hang the whole scan
      // --max-memory 1000: cap memory at 1GB to avoid OOM on large repos
      const command = [
        'semgrep',
        '--config=p/owasp-top-ten',
        '--json',
        '--disable-version-check',
        '--timeout 30',
        '--max-memory 1000',
      ].join(' ');

      const { stdout } = await this.cliUtil.runCommand(command, repoPath);
      return this.parseOutput(stdout);
    } catch (error: any) {
      this.logger.error('Semgrep execution failed', {
        message: error.message,
        stderr: error.stderr?.slice(0, 500),
      });
      return [];
    }
  }

  private parseOutput(output: string): AnalysisIssue[] {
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
