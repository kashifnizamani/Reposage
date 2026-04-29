import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { readFileSync, existsSync, rmSync } from 'fs';
import * as path from 'path';

import { CliUtil } from '../utils/cli.util';
import { AnalysisRunner } from './base.runner';
import { AnalysisIssue } from '../dto/analysis-issue.dto';
import { mapDuplicationSeverity } from '../utils/severity.mapper';

@Injectable()
export class JscpdRunner implements AnalysisRunner {
  private readonly logger = new Logger(JscpdRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<AnalysisIssue[]> {
    const reportDir = path.join(repoPath, 'report');
    const reportFile = path.join(reportDir, 'jscpd-report.json');

    try {
      const command = 'npx jscpd --reporters json --output report --silent .';

      await this.cliUtil.runCommand(command, repoPath);

      if (!existsSync(reportFile)) {
        return [];
      }

      const content = readFileSync(reportFile, 'utf-8');
      return this.parseJscpdOutput(content);
    } catch (error: any) {
      this.logger.error('JSCPD failed', {
        message: error.message,
        code: error.code,
        stderr: error.stderr,
        stdout: error.stdout,
      });
      return [];
    } finally {
      // cleanup report directory
      if (existsSync(reportDir)) {
        try {
          rmSync(reportDir, { recursive: true, force: true });
        } catch {
          this.logger.warn('Failed to cleanup jscpd report directory');
        }
      }
    }
  }

  private parseJscpdOutput(output: string): AnalysisIssue[] {
    const parsed = JSON.parse(output);
    const issues: AnalysisIssue[] = [];

    for (const duplication of parsed.duplicates || []) {
      issues.push({
        id: randomUUID(),

        tool: 'jscpd',
        category: 'duplication',
        severity: mapDuplicationSeverity(),

        title: 'Duplicated Code Block',
        description: duplication.fragment?.slice(0, 200) || 'Duplicate code',

        filePath: duplication.firstFile.name,
        line: duplication.firstFile.start,
        endLine: duplication.firstFile.end,

        relatedFile: duplication.secondFile.name,
      });
    }

    return issues;
  }
}
