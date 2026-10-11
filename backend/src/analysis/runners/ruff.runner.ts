import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { CliUtil } from '../utils/cli.util';
import { AnalysisIssue } from '../dto/analysis-issue.dto';
import { AnalysisRunner } from './base.runner';
import { mapRuffSeverity } from '../utils/severity.mapper';
import { quote, safeRepoRelativePath } from '../utils/tool-paths.util';

/**
 * Student-friendly Python rules (same rules for every repository):
 *   F    Pyflakes: unused imports/variables, undefined names, redefinitions
 *   E9   syntax / runtime errors
 *   E711 E712  comparisons to None/True/False
 *   E722 bare `except:`
 *   B    flake8-bugbear: likely bugs and design problems
 */
export const RUFF_RULES = 'F,E9,E711,E712,E722,B';

/**
 * Ruff — fast Python linter. Gives Python repositories the same
 * "code quality" coverage that ESLint gives JavaScript/TypeScript.
 */
@Injectable()
export class RuffRunner implements AnalysisRunner {
  private readonly logger = new Logger(RuffRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<AnalysisIssue[]> {
    // --isolated: ignore the repository's own Ruff configuration, so every
    //   repository is judged by the same rules (and cannot switch rules off).
    // --exit-zero: findings are not an error. Run from RepoSage's folder,
    //   never inside the (untrusted) cloned repository.
    const command = [
      'ruff check',
      '--output-format json',
      '--no-cache',
      '--exit-zero',
      '--isolated',
      `--select ${RUFF_RULES}`,
      quote(repoPath),
    ].join(' ');

    let stdout: string;
    try {
      ({ stdout } = await this.cliUtil.runCommand(command, process.cwd()));
    } catch (error: any) {
      this.logger.error('Ruff execution failed', {
        message: error?.message,
        stderr: error?.stderr?.slice?.(0, 500),
      });
      throw new Error(
        /not found|ENOENT|command not found/i.test(
          `${error?.stderr} ${error?.message}`,
        )
          ? 'Ruff is not installed (pip install ruff)'
          : 'Ruff scan failed',
      );
    }

    let findings: any[];
    try {
      findings = JSON.parse(stdout || '[]');
    } catch {
      throw new Error('Ruff returned an invalid report');
    }

    const issues: AnalysisIssue[] = [];
    for (const finding of findings) {
      const filePath = safeRepoRelativePath(repoPath, finding.filename);
      if (!filePath) {
        this.logger.warn(
          `Skipping Ruff finding outside the repository: ${finding.filename}`,
        );
        continue;
      }
      const code: string = finding.code ?? 'invalid-syntax';
      issues.push({
        id: randomUUID(),
        tool: 'ruff',
        category: 'code_quality',
        severity: mapRuffSeverity(code),
        title: code === 'invalid-syntax' ? 'Python syntax error' : code,
        description: finding.message ?? '',
        filePath,
        line: finding.location?.row,
        column: finding.location?.column,
        endLine: finding.end_location?.row,
        ruleId: code,
      });
    }
    return issues;
  }
}
