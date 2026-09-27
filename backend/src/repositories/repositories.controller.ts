import { RepositoriesService } from './repositories.service';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { RepoResponseDto } from './dto/repo-response.dto';
import { UserReposParamDto } from './dto/user-repos-param.dto';
import { RepoDetailDto } from './dto/repo-detail.dto';
import { RepoIdParamDto } from './dto/repo-id-param.dto';
import {
  Controller,
  Get,
  Param,
  Post,
  Body,
  UseGuards,
  Request,
  BadRequestException,
  Query,
  Patch,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { AnalysisService } from 'src/analysis/analysis.service';
import { parseGithubUrl } from 'src/analysis/utils/github-url-parser.util';
import { AddExternalRepoDto } from './dto/add-external-repo.dto';
@ApiTags('Repositories')
@Controller('repositories')
export class RepositoriesController {
  constructor(
    private readonly repositoriesService: RepositoriesService,
    private readonly analysisService: AnalysisService,
  ) {}

  @Get('user/:userId')
  @ApiOkResponse({ type: [RepoResponseDto] })
  async getUserRepos(
    @Param() params: UserReposParamDto,
  ): Promise<RepoResponseDto[]> {
    return this.repositoriesService.getReposByUserId(params.userId);
  }

  @Get('dashboard-stats')
  @UseGuards(JwtAuthGuard)
  async getDashboardStats(@Request() req: any) {
    return this.repositoriesService.getDashboardStats(req.user.id);
  }

  @Patch('issues/:issueId/status')
  @UseGuards(JwtAuthGuard)
  async updateIssueStatus(
    @Param('issueId') issueId: string,
    @Body() dto: { status: string; note?: string },
  ) {
    return this.repositoriesService.updateIssueStatus(
      issueId,
      dto.status,
      dto.note,
    );
  }

  @Get('issues/global')
  @UseGuards(JwtAuthGuard)
  async getGlobalIssues(
    @Request() req: any,
    @Query('repoId') repoId?: string,
    @Query('severity') severity?: string,
    @Query('category') category?: string,
    @Query('tool') tool?: string,
    @Query('page') page?: string,
  ) {
    return this.repositoriesService.getGlobalIssues(req.user.id, {
      repoId,
      severity,
      category,
      tool,
      page: page ? parseInt(page) : 1,
      limit: 50,
    });
  }

  @Get(':repoId/history')
  @UseGuards(JwtAuthGuard)
  async getRepoHistory(@Param('repoId') repoId: string) {
    return this.repositoriesService.getRepoHistory(repoId);
  }

  @Get(':repoId/diff')
  @UseGuards(JwtAuthGuard)
  async getAnalysisDiff(@Param('repoId') repoId: string) {
    return this.repositoriesService.getAnalysisDiff(repoId);
  }

  @Get(':repoId')
  @ApiOkResponse({ type: RepoDetailDto })
  async getRepository(@Param() params: RepoIdParamDto): Promise<RepoDetailDto> {
    return this.repositoriesService.getRepositoryById(params.repoId);
  }

  @Post('external')
  @UseGuards(JwtAuthGuard)
  async addExternalAndAnalyze(
    @Body() dto: AddExternalRepoDto,
    @Request() req: any,
  ) {
    let parsed: { owner: string; repo: string };
    try {
      parsed = parseGithubUrl(dto.repoUrl);
    } catch (err: any) {
      throw new BadRequestException(err.message);
    }

    const { repositoryId, isNew } =
      await this.repositoriesService.addExternalRepo(
        req.user.id,
        parsed.owner,
        parsed.repo,
      );

    // Only run analysis if this is a newly added repo
    if (!isNew) {
      return {
        repositoryId,
        jobId: null,
        status: 'existing',
        step: 'Repository already exists',
      };
    }

    const job = this.analysisService.startAnalysis({
      owner: parsed.owner,
      repo: parsed.repo,
      repositoryId,
    });

    return {
      repositoryId,
      jobId: job.id,
      status: job.status,
      step: job.step,
    };
  }
}
