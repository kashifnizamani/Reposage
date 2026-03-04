import { Injectable, Logger } from '@nestjs/common';
import { CliUtil } from '../utils/cli.util';

export interface DuplicationIssue {
  fileA: string;
  fileB: string;
  startLineA: number;
  endLineA: number;
  startLineB: number;
  endLineB: number;
  fragment: string;
  source: 'jscpd';
}

export interface DuplicationResponse {
  status: 'success' | 'error' | 'not_configured';
  totalDuplicationPercentage?: number;
  issues: DuplicationIssue[];
  errorMessage?: string;
}

@Injectable()
export class JscpdRunner {
  private readonly logger = new Logger(JscpdRunner.name);

  constructor(private readonly cliUtil: CliUtil) {}

  async run(repoPath: string): Promise<DuplicationResponse> {
    try {
      const command = 'npx jscpd --reporters json --output report --silent .';

      await this.cliUtil.runCommand(command, repoPath);

      const { stdout } = await this.cliUtil.runCommand(
        'cat report/jscpd-report.json',
        repoPath,
      );

      const parsed = JSON.parse(stdout);

      const issues: DuplicationIssue[] = [];

      for (const duplication of parsed.duplicates) {
        issues.push({
          fileA: duplication.firstFile.name,
          fileB: duplication.secondFile.name,
          startLineA: duplication.firstFile.start,
          endLineA: duplication.firstFile.end,
          startLineB: duplication.secondFile.start,
          endLineB: duplication.secondFile.end,
          fragment: duplication.fragment,
          source: 'jscpd',
        });
      }

      return {
        status: 'success',
        totalDuplicationPercentage: parsed.statistics.total.percentage,
        issues,
      };
    } catch (error: any) {
      return {
        status: 'error',
        issues: [],
        errorMessage: error.message,
      };
    }
  }
}
