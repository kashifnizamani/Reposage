import { RepositoriesService } from './repositories.service';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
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
  ForbiddenException,
  Query,
  Patch,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { AnalysisService } from 'src/analysis/analysis.service';
import { parseGithubUrl } from 'src/analysis/utils/github-url-parser.util';
import { AddExternalRepoDto } from './dto/add-external-repo.dto';
import { UpdateIssueStatusDto } from './dto/update-issue-status.dto';
import { FixRequestDto } from './dto/fix-request.dto';
import { FixSuggestionService } from 'src/ai/fix-suggestion.service';
import { RequestQuotaGuard } from 'src/common/guards/request-quota.guard';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  assertIssueOwner,
  assertRepoOwner,
} from 'src/common/utils/ownership.util';

/**
 * Every route here now requires login, and every route that takes an id
 * checks that the logged-in user owns that repository / issue.
 * Response shapes are unchanged, so the frontend keeps working.
 */
@ApiTags('Repositories')
@ApiBearerAuth()
@Controller('repositories')
@UseGuards(JwtAuthGuard)
export class RepositoriesController {
  constructor(
    private readonly repositoriesService: RepositoriesService,
    private readonly analysisService: AnalysisService,
    private readonly prisma: PrismaService,
    @Optional() private readonly fixSuggestions?: FixSuggestionService,
  ) {}

  @Get('user/:userId')
  @ApiOkResponse({ type: [RepoResponseDto] })
  async getUserRepos(
    @Param() params: UserReposParamDto,
    @Request() req: any,
  ): Promise<RepoResponseDto[]> {
    if (params.userId !== req.user.id) {
      throw new ForbiddenException('You can only list your own repositories');
    }
    return this.repositoriesService.getReposByUserId(params.userId);
  }

  @Get('dashboard-stats')
  async getDashboardStats(@Request() req: any) {
    return this.repositoriesService.getDashboardStats(req.user.id);
  }

  @Patch('issues/:issueId/status')
  async updateIssueStatus(
    @Param('issueId') issueId: string,
    @Body() dto: UpdateIssueStatusDto,
    @Request() req: any,
  ) {
    await assertIssueOwner(this.prisma, issueId, req.user.id);

    return this.repositoriesService.updateIssueStatus(
      issueId,
      dto.status,
      dto.note,
    );
  }

  /**
   * "Show me the fix": an AI explanation plus before/after code for one issue.
   * Saved on the issue, so Gemini is called only once (unless refresh=true).
   */
  @Post('issues/:issueId/fix')
  @UseGuards(RequestQuotaGuard)
  @ApiOperation({
    summary: 'AI fix suggestion for an issue (explanation + before/after code)',
  })
  async getFixSuggestion(
    @Param('issueId') issueId: string,
    @Body() dto: FixRequestDto,
    @Request() req: any,
  ) {
    await assertIssueOwner(this.prisma, issueId, req.user.id);
    if (!this.fixSuggestions)
      throw new ServiceUnavailableException(
        'AI fix suggestions are unavailable',
      );
    return this.fixSuggestions.getFix(issueId, {
      refresh: dto?.refresh === true,
    });
  }

  @Get('issues/global')
  async getGlobalIssues(
    @Request() req: any,
    @Query('repoId') repoId?: string,
    @Query('severity') severity?: string,
    @Query('category') category?: string,
    @Query('tool') tool?: string,
    @Query('page') page?: string,
  ) {
    // Already scoped to req.user.id inside the service (ownerId filter)
    const parsedPage = page ? parseInt(page, 10) : 1;

    return this.repositoriesService.getGlobalIssues(req.user.id, {
      repoId,
      severity,
      category,
      tool,
      page: Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1,
      limit: 50,
    });
  }

  @Get(':repoId/reports/:reportId/export')
  async exportReport(
    @Param('repoId') repoId: string,
    @Param('reportId') reportId: string,
    @Request() req: any,
  ) {
    await assertRepoOwner(this.prisma, repoId, req.user.id);
    return this.repositoriesService.exportReport(repoId, reportId);
  }

  @Get(':repoId/history')
  async getRepoHistory(@Param('repoId') repoId: string, @Request() req: any) {
    await assertRepoOwner(this.prisma, repoId, req.user.id);
    return this.repositoriesService.getRepoHistory(repoId);
  }

  @Get(':repoId/diff')
  async getAnalysisDiff(@Param('repoId') repoId: string, @Request() req: any) {
    await assertRepoOwner(this.prisma, repoId, req.user.id);
    return this.repositoriesService.getAnalysisDiff(repoId);
  }

  @Get(':repoId')
  @ApiOkResponse({ type: RepoDetailDto })
  async getRepository(
    @Param() params: RepoIdParamDto,
    @Request() req: any,
  ): Promise<RepoDetailDto> {
    await assertRepoOwner(this.prisma, params.repoId, req.user.id);
    return this.repositoriesService.getRepositoryById(params.repoId);
  }

  @Post('external')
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

    const job = await this.analysisService.startAnalysis({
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
