import { Injectable, Logger } from '@nestjs/common';
import { CliUtil } from '../utils/cli.util';
import { ToolIssue, ToolResponse } from '../types/tool-issue.interface';

@Injectable()
export class EslintRunner {
  private readonly logger = new Logger(EslintRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<ToolResponse> {
    try {
      await this.installDependencies(repoPath);

      const { stdout } = await this.cliUtil.runCommand(
        'npx eslint . --format json --no-error-on-unmatched-pattern',
        repoPath,
      );

      return {
        status: 'success',
        issues: this.parseEslintOutput(stdout),
      };
    } catch (error: any) {
      // ESLint exits with code 1 when lint errors are found — stdout still has valid JSON
      // Guard against empty string as well as undefined
      if (error.stdout != null && error.stdout.trim() !== '') {
        try {
          return {
            status: 'success',
            issues: this.parseEslintOutput(error.stdout),
          };
        } catch (parseError) {
          this.logger.error(
            'Failed to parse ESLint output',
            error.stdout.slice(0, 200),
          );
        }
      }

      // Log stderr too — it contains the actual ESLint failure reason
      this.logger.error('ESLint execution failed', {
        message: error.message,
        stderr: error.stderr?.slice(0, 500),
        stdout: error.stdout?.slice(0, 500),
      });

      return { status: 'error', issues: [], errorMessage: error.message };
    }
  }

  private async installDependencies(repoPath: string) {
    try {
      await this.cliUtil.runCommand(
        'npm install --silent --no-audit --no-fund',
        repoPath,
      );
    } catch (err) {
      this.logger.warn('npm install failed, attempting to lint anyway...');
    }

    // If no ESLint config exists, inject a minimal one so ESLint doesn't abort
    const { existsSync, writeFileSync } = await import('fs');
    const path = await import('path');

    const configFiles = [
      '.eslintrc',
      '.eslintrc.js',
      '.eslintrc.json',
      '.eslintrc.yml',
      'eslint.config.js',
      'eslint.config.cjs',
      'eslint.config.mjs',
    ];
    const hasConfig = configFiles.some((f) =>
      existsSync(path.join(repoPath, f)),
    );

    if (!hasConfig) {
      this.logger.warn('No ESLint config found, injecting minimal config');
      writeFileSync(
        path.join(repoPath, '.eslintrc.json'),
        JSON.stringify({
          env: { node: true, es2021: true },
          extends: ['eslint:recommended'],
        }),
      );
    }
  }

  private parseEslintOutput(output: string): ToolIssue[] {
    const results = JSON.parse(output);
    const issues: ToolIssue[] = [];

    for (const fileResult of results) {
      for (const message of fileResult.messages) {
        issues.push({
          filePath: fileResult.filePath,
          line: message.line,
          column: message.column,
          ruleId: message.ruleId,
          message: message.message,
          severity: message.severity === 2 ? 'error' : 'warning',
          source: 'eslint',
        });
      }
    }

    return issues;
  }
}
