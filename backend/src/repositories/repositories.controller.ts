import { Controller, Get, Param } from '@nestjs/common';
import { RepositoriesService } from './repositories.service';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { RepoResponseDto } from './dto/repo-response.dto';
import { UserReposParamDto } from './dto/user-repos-param.dto';
import { RepoDetailDto } from './dto/repo-detail.dto';
import { RepoIdParamDto } from './dto/repo-id-param.dto';

@ApiTags('Repositories')
@Controller('repositories')
export class RepositoriesController {
  constructor(private readonly repositoriesService: RepositoriesService) {}

  @Get('user/:userId')
  @ApiOkResponse({ type: [RepoResponseDto] })
  async getUserRepos(
    @Param() params: UserReposParamDto,
  ): Promise<RepoResponseDto[]> {
    return this.repositoriesService.getReposByUserId(params.userId);
  }

  @Get(':repoId')
  @ApiOkResponse({ type: RepoDetailDto })
  async getRepository(@Param() params: RepoIdParamDto): Promise<RepoDetailDto> {
    return this.repositoriesService.getRepositoryById(params.repoId);
  }
}
