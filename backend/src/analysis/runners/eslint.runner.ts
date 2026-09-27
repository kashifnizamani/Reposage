import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { CliUtil } from '../utils/cli.util';
import { AnalysisIssue } from '../dto/analysis-issue.dto';
import { AnalysisRunner } from './base.runner';
import { mapEslintSeverity } from '../utils/severity.mapper';
import {
  nodeCommand,
  quote,
  resolveLocalNodeBin,
  toRepoRelativePath,
} from '../utils/tool-paths.util';

// Preferred: run eslint's JS entry with our own Node executable (see tool-paths.util.ts).
const ESLINT_ENTRY = resolveLocalNodeBin('eslint');

// Fallback (old behaviour) if the entry file can't be resolved for some reason.
const ESLINT_BIN = path.join(process.cwd(), 'node_modules', '.bin', 'eslint');

const ESLINT_EXECUTABLE = ESLINT_ENTRY
  ? nodeCommand(ESLINT_ENTRY)
  : quote(ESLINT_BIN);

// Minimal flat config we inject so we never rely on the repo's own config.
// The parser is imported via a file:// URL so the import also works on Windows.
const FALLBACK_CONFIG = `
import tsParser from '${
  pathToFileURL(
    path.join(process.cwd(), 'node_modules/@typescript-eslint/parser/dist/index.js'),
  ).href
}';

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

const INJECTED_CONFIG_NAME = '.reposage-eslint.config.mjs';

@Injectable()
export class EslintRunner implements AnalysisRunner {
  private readonly logger = new Logger(EslintRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<AnalysisIssue[]> {
    // Always write our own config — never rely on the repo's config
    // because it may import packages that aren't installed
    const configPath = path.join(repoPath, INJECTED_CONFIG_NAME);
    fs.writeFileSync(configPath, FALLBACK_CONFIG, 'utf-8');

    try {
      // --no-config-lookup: ignore any config files in the repo
      // --config: explicitly point to our injected config
      // cwd stays = repoPath because flat config resolves files relative to it
      const command = `${ESLINT_EXECUTABLE} . --format json --no-error-on-unmatched-pattern --no-config-lookup --config ${quote(configPath)}`;

      const { stdout } = await this.cliUtil.runCommand(command, repoPath);
      return this.parseOutput(stdout, repoPath);
    } catch (error: any) {
      if (error.stdout?.trim()) {
        try {
          return this.parseOutput(error.stdout, repoPath);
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

  private parseOutput(output: string, repoPath: string): AnalysisIssue[] {
    const results = JSON.parse(output);
    const issues: AnalysisIssue[] = [];

    for (const fileResult of results) {
      const relativePath = toRepoRelativePath(repoPath, fileResult.filePath);

      // Skip anything reported on our own injected config file
      if (relativePath === INJECTED_CONFIG_NAME) continue;

      for (const message of fileResult.messages) {
        issues.push({
          id: randomUUID(),
          tool: 'eslint',
          category: 'code_quality',
          severity: mapEslintSeverity(message.severity),
          title: message.ruleId || 'ESLint issue',
          description: message.message,
          filePath: relativePath,
          line: message.line,
          column: message.column,
          ruleId: message.ruleId,
        });
      }
    }

    return issues;
  }
}
