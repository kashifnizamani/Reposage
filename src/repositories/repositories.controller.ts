import { Controller, Get, Param } from '@nestjs/common';
import { GithubService } from '../github/github.service';
import { RepositoriesService } from './repositories.service';

@Controller('repositories')
export class RepositoriesController {
  constructor(
    private readonly githubService: GithubService,
    private readonly repositoriesService: RepositoriesService,
  ) {}

  @Get('user/:userId')
  async getUserRepos(@Param('userId') userId: string) {
    return this.githubService.getReposByUserId(userId);
  }

  @Get(':id')
  async getRepository(@Param('id') id: string) {
    return this.repositoriesService.getRepositoryById(id);
  }
}
