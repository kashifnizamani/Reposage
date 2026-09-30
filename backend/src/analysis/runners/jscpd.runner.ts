import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { readFileSync, existsSync, rmSync, mkdirSync } from 'fs';
import * as os from 'os';
import * as path from 'path';

import { CliUtil } from '../utils/cli.util';
import { AnalysisRunner } from './base.runner';
import { AnalysisIssue } from '../dto/analysis-issue.dto';
import { mapDuplicationSeverity } from '../utils/severity.mapper';
import {
  nodeCommand,
  quote,
  resolveLocalNodeBin,
  toRepoRelativePath,
} from '../utils/tool-paths.util';

// Preferred: jscpd from RepoSage's own node_modules, run with our own Node.
const JSCPD_ENTRY = resolveLocalNodeBin('jscpd');

@Injectable()
export class JscpdRunner implements AnalysisRunner {
  private readonly logger = new Logger(JscpdRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<AnalysisIssue[]> {
    // Report goes OUTSIDE the cloned repo, in our own temp folder.
    const reportDir = path.join(
      os.tmpdir(),
      'reposage-analysis',
      `jscpd-${randomUUID()}`,
    );
    const reportFile = path.join(reportDir, 'jscpd-report.json');

    try {
      mkdirSync(reportDir, { recursive: true });

      // SECURITY: previously `npx jscpd` ran INSIDE the cloned repo, so npx
      // could pick up a fake jscpd committed by that repo (remote code
      // execution). Now the command always runs from RepoSage's own folder
      // and the repo is only passed as a path to scan.
      const executable = JSCPD_ENTRY ? nodeCommand(JSCPD_ENTRY) : 'npx jscpd';

      const command = `${executable} ${quote(repoPath)} --reporters json --output ${quote(reportDir)} --silent`;

      await this.cliUtil.runCommand(command, process.cwd());

      if (!existsSync(reportFile)) {
        return [];
      }

      const content = readFileSync(reportFile, 'utf-8');
      return this.parseJscpdOutput(content, repoPath);
    } catch (error: any) {
      // jscpd may exit non-zero but still write a report
      if (existsSync(reportFile)) {
        try {
          return this.parseJscpdOutput(readFileSync(reportFile, 'utf-8'), repoPath);
        } catch {
          // fall through to logging
        }
      }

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

  private parseJscpdOutput(output: string, repoPath: string): AnalysisIssue[] {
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

        filePath: this.toRelative(repoPath, duplication.firstFile.name),
        line: duplication.firstFile.start,
        endLine: duplication.firstFile.end,

        relatedFile: this.toRelative(repoPath, duplication.secondFile.name),
      });
    }

    return issues;
  }

  /**
   * jscpd reports paths relative to the folder it RAN in (RepoSage's own
   * folder), e.g. "../../tmp/reposage-analysis/repo-x/src/a.js". Resolve them
   * against that folder first, then make them relative to the cloned repo.
   */
  private toRelative(repoPath: string, reported: string): string {
    return toRepoRelativePath(repoPath, path.resolve(process.cwd(), reported));
  }
}
