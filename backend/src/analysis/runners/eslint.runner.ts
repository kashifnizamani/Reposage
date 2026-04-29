import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { CliUtil } from '../utils/cli.util';
import { AnalysisIssue } from '../dto/analysis-issue.dto';
import { AnalysisRunner } from './base.runner';
import { mapEslintSeverity } from '../utils/severity.mapper';

// Path to ESLint binary inside RepoSage's own node_modules

const ESLINT_BIN = path.join(process.cwd(), 'node_modules', '.bin', 'eslint');

// Minimal flat config we inject when the repo has no ESLint config of its own
const FALLBACK_CONFIG = `
import tsParser from '${path.join(process.cwd(), 'node_modules/@typescript-eslint/parser/dist/index.js')}';

export default [
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx', '**/*.mjs', '**/*.cjs'],
    languageOptions: {
      parser: tsParser,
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
        Buffer: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': 'warn',
      'no-undef': 'off',
      'no-console': 'off',
      'no-constant-condition': 'warn',
      'no-duplicate-case': 'error',
      'no-empty': 'warn',
      'no-unreachable': 'warn',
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
    // Always write our own config — never rely on the repo's config
    // because it may import packages that aren't installed
    const configPath = path.join(repoPath, '.reposage-eslint.config.mjs');
    fs.writeFileSync(configPath, FALLBACK_CONFIG, 'utf-8');

    try {
      // --no-config-lookup: tells ESLint to ignore any config files in the repo
      // --config: explicitly points to our injected config
      const command = `${ESLINT_BIN} . --format json --no-error-on-unmatched-pattern --no-config-lookup --config ${configPath}`;

      const { stdout } = await this.cliUtil.runCommand(command, repoPath);
      return this.parseOutput(stdout);
    } catch (error: any) {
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
      // Always clean up our injected config
      try {
        fs.unlinkSync(configPath);
      } catch {
        // non-critical
      }
    }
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
