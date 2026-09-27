import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';

import { CliUtil } from '../utils/cli.util';
import { AnalysisRunner } from './base.runner';
import { AnalysisIssue } from '../dto/analysis-issue.dto';
import { mapSemgrepSeverity } from '../utils/severity.mapper';
import { quote, toRepoRelativePath } from '../utils/tool-paths.util';

@Injectable()
export class SemgrepRunner implements AnalysisRunner {
  private readonly logger = new Logger(SemgrepRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<AnalysisIssue[]> {
    try {
      // --disable-version-check: skips the update-check network call (~2–3s)
      // --timeout 30: per-file timeout so one complex file can't hang the scan
      // --max-memory 1000: cap memory at 1GB to avoid OOM on large repos
      //
      // SECURITY: the command runs from RepoSage's own folder, NOT inside the
      // cloned repo. On Windows, cmd.exe looks in the current folder first, so a
      // repo containing semgrep.bat/semgrep.exe could otherwise hijack the call.
      const command = [
        'semgrep',
        '--config=p/owasp-top-ten',
        '--json',
        '--disable-version-check',
        '--timeout 30',
        '--max-memory 1000',
        quote(repoPath),
      ].join(' ');

      const { stdout } = await this.cliUtil.runCommand(command, process.cwd());
      return this.parseOutput(stdout, repoPath);
    } catch (error: any) {
      if (error.stdout?.trim()) {
        try {
          return this.parseOutput(error.stdout, repoPath);
        } catch {
          this.logger.error(
            'Semgrep parse failed',
            error.stdout.slice(0, 1000),
          );
        }
      }

      this.logger.error('Semgrep failed', {
        message: error.message,
        code: error.code,
        stderr: error.stderr,
        stdout: error.stdout,
      });
      return [];
    }
  }

  private parseOutput(output: string, repoPath: string): AnalysisIssue[] {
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
        filePath: toRepoRelativePath(repoPath, result.path),
        line: result.start?.line,
        endLine: result.end?.line,
        ruleId: result.check_id,
      });
    }

    return issues;
  }
}
