import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { CliUtil } from '../utils/cli.util';
import { AnalysisIssue } from '../dto/analysis-issue.dto';
import { AnalysisRunner } from './base.runner';
import { mapEslintSeverity } from '../utils/severity.mapper';

// Path to ESLint binary inside RepoSage's own node_modules
// This means we NEVER run npm install inside the target repo
const ESLINT_BIN = path.join(process.cwd(), 'node_modules', '.bin', 'eslint');

// Minimal flat config we inject when the repo has no ESLint config of its own
const FALLBACK_CONFIG = `
export default [
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        process: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
        console: 'readonly',
        require: 'readonly',
        module: 'readonly',
        exports: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': 'warn',
      'no-undef': 'error',
      'no-console': 'off',
    },
  },
];
`;

const ESLINT_CONFIG_FILES = [
  '.eslintrc',
  '.eslintrc.js',
  '.eslintrc.cjs',
  '.eslintrc.json',
  '.eslintrc.yml',
  '.eslintrc.yaml',
  'eslint.config.js',
  'eslint.config.cjs',
  'eslint.config.mjs',
];

@Injectable()
export class EslintRunner implements AnalysisRunner {
  private readonly logger = new Logger(EslintRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<AnalysisIssue[]> {
    const injectedConfig = await this.injectFallbackConfigIfNeeded(repoPath);

    try {
      // Run RepoSage's own ESLint binary against the repo path.
      // --no-error-on-unmatched-pattern: silently skip globs that match nothing
      // --no-ignore: don't respect the repo's .eslintignore (we want to see everything)
      const command = `${ESLINT_BIN} . --format json --no-error-on-unmatched-pattern`;

      const { stdout } = await this.cliUtil.runCommand(command, repoPath);
      return this.parseOutput(stdout);
    } catch (error: any) {
      // ESLint exits with code 1 when it finds lint errors — stdout is still valid JSON
      if (error.stdout?.trim()) {
        try {
          return this.parseOutput(error.stdout);
        } catch {
          this.logger.error(
            'Failed to parse ESLint output',
            error.stdout.slice(0, 300),
          );
        }
      }

      this.logger.error('ESLint execution failed', {
        message: error.message,
        stderr: error.stderr?.slice(0, 500),
      });

      return [];
    } finally {
      // Remove the injected config so we don't pollute the temp directory
      if (injectedConfig) {
        try {
          fs.unlinkSync(injectedConfig);
        } catch {
          // non-critical
        }
      }
    }
  }

  // ─── Private helpers ───────────────────────────────────────────────────────

  /**
   * If the repo has no ESLint config, writes a minimal one and returns its path.
   * Returns null if the repo already has a config (nothing to clean up).
   */
  private async injectFallbackConfigIfNeeded(
    repoPath: string,
  ): Promise<string | null> {
    const hasConfig = ESLINT_CONFIG_FILES.some((f) =>
      fs.existsSync(path.join(repoPath, f)),
    );

    if (hasConfig) return null;

    this.logger.warn(
      `No ESLint config found in ${repoPath}, injecting fallback`,
    );

    const configPath = path.join(repoPath, 'eslint.config.mjs');
    fs.writeFileSync(configPath, FALLBACK_CONFIG, 'utf-8');
    return configPath;
  }

  private parseOutput(output: string): AnalysisIssue[] {
    const results = JSON.parse(output);
    const issues: AnalysisIssue[] = [];

    for (const fileResult of results) {
      for (const message of fileResult.messages) {
        issues.push({
          id: randomUUID(),
          tool: 'eslint',
          category: 'code_quality',
          severity: mapEslintSeverity(message.severity),
          title: message.ruleId || 'ESLint issue',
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
