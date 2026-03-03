import { Injectable } from '@nestjs/common';
import { GitService } from './git/git.service';
import { CliUtil } from './utils/cli.util';

@Injectable()
export class AnalysisService {
  constructor(
    private readonly gitService: GitService,
    private readonly cliUtil: CliUtil,
  ) {}

  async testClone() {
    const path = await this.gitService.cloneRepository(
      'kashifnizamani',
      'chat-app-api',
    );
    try {
      const result = await this.cliUtil.runCommand('ls', path);
      console.log(result.stdout);
    } finally {
      await this.gitService.cleanupRepository(path);
    }
  }
}
