import { Injectable } from '@nestjs/common';
import { GitService } from './git/git.service';

@Injectable()
export class AnalysisService {
  constructor(private readonly gitService: GitService) {}

  async testClone() {
    const path = await this.gitService.cloneRepository(
      'kashifnizamani',
      'chat-app-api',
    );
    console.log('Cloned to:', path);

    await this.gitService.cleanupRepository(path);
  }
}
