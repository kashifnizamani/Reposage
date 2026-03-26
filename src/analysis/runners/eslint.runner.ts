import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import { CliUtil } from '../utils/cli.util';
import { AnalysisIssue } from '../dto/analysis-issue.dto';
import { AnalysisRunner } from './base.runner';
import { mapEslintSeverity } from '../utils/severity.mapper';

@Injectable()
export class EslintRunner implements AnalysisRunner {
  private readonly logger = new Logger(EslintRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<AnalysisIssue[]> {
    try {
      await this.installDependencies(repoPath);

      const { stdout } = await this.cliUtil.runCommand(
        'npx eslint . --format json --no-error-on-unmatched-pattern',
        repoPath,
      );

      return this.parseEslintOutput(stdout);
    } catch (error: any) {
      // ESLint returns exit code 1 on lint errors → stdout still valid
      if (error.stdout != null && error.stdout.trim() !== '') {
        try {
          return this.parseEslintOutput(error.stdout);
        } catch (parseError) {
          this.logger.error(
            'Failed to parse ESLint output',
            error.stdout.slice(0, 200),
          );
        }
      }

      this.logger.error('ESLint execution failed', {
        message: error.message,
        stderr: error.stderr?.slice(0, 500),
        stdout: error.stdout?.slice(0, 500),
      });

      return [];
    }
  }

  private async installDependencies(repoPath: string) {
    try {
      await this.cliUtil.runCommand(
        'npm install --silent --no-audit --no-fund',
        repoPath,
      );
    } catch {
      this.logger.warn('npm install failed, attempting to lint anyway...');
    }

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

      const configContent = `
export default [
  {
    languageOptions: {
      globals: {
        process: 'readonly',
        __dirname: 'readonly',
        node: true,
      },
      ecmaVersion: 2021,
      sourceType: 'module',
    },
    rules: {
      // This replaces "eslint:recommended" by manually enabling 
      // core rules or importing the @eslint/js package if available.
      "no-unused-vars": "warn",
      "no-undef": "error",
    },
  },
];
`;

      fs.writeFileSync(path.join(repoPath, 'eslint.config.mjs'), configContent);
    }
  }

  private parseEslintOutput(output: string): AnalysisIssue[] {
    const results = JSON.parse(output);

    const issues: AnalysisIssue[] = [];

    for (const fileResult of results) {
      for (const message of fileResult.messages) {
        issues.push({
          id: randomUUID(),

          tool: 'eslint',
          category: 'code_quality',
          severity: mapEslintSeverity(message.severity),

          title: message.ruleId || 'ESLint Issue',
          description: message.message,

          filePath: fileResult.filePath,
          line: message.line,
          column: message.column,

          ruleId: message.ruleId,
        });
      }
    }

    return issues;
  }
}
