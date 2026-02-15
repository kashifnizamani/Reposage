import { Controller, Get, Param } from '@nestjs/common';
import { GithubService } from '../github/github.service';

@Controller('repositories')
export class RepositoriesController {
  constructor(private readonly githubService: GithubService) {}

  @Get(':userId')
  async getUserRepos(@Param('userId') userId: string) {
    return this.githubService.getReposByUserId(userId);
  }
}
