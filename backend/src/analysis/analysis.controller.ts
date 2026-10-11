import { AiGenerationWorker } from 'src/ai/ai-generation.worker';
import { TriageService } from 'src/ai/triage.service';
import { RequestQuotaGuard } from 'src/common/guards/request-quota.guard';
import {
  BadRequestException,
  Body,
  ServiceUnavailableException,
  Optional,
  Controller,
  Get,
  Logger,
  NotFoundException,
  UnauthorizedException,
  Param,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AnalysisService } from './analysis.service';
import { RunAnalysisDto } from './dto/analysis-run.dto';
import { AnalysisJobResponseDto } from './dto/analysis-job-response.dto';
import { PublicAnalysisDto } from './dto/public-analysis.dto';
import { parseGithubUrl } from './utils/github-url-parser.util';
import { AiService } from 'src/ai/ai.service';
import { OptionalJwtAuthGuard } from 'src/auth/guards/optional-jwt-auth.guard';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { EmbeddingService } from 'src/ai/embedding.service';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  assertReportOwner,
  assertRepoOwner,
} from 'src/common/utils/ownership.util';

@ApiTags('Analysis')
@Controller('analysis')
export class AnalysisController {
  private readonly logger = new Logger(AnalysisController.name);

  constructor(
    private readonly analysisService: AnalysisService,
    private readonly aiService: AiService,
    private readonly embeddingService: EmbeddingService,
    private readonly prisma: PrismaService,
    @Optional() private readonly aiWorker?: AiGenerationWorker,
    @Optional() private readonly triageService?: TriageService,
  ) {}

  /**
   * GUEST FLOW — no auth required.
   * Accepts a full GitHub URL, parses it, and starts an analysis job.
   * Results expire from the temporary job store; no permanent repository history is created.
   * Poll GET /analysis/jobs/:jobId for progress and results.
   */
  @Post('public')
  @UseGuards(RequestQuotaGuard)
  @ApiOperation({
    summary: 'Start a public (guest) analysis from a GitHub URL',
    description:
      'No authentication required. Accepts a GitHub repo URL, runs all analysis tools, and returns a jobId to poll for results. Results expire after one hour.',
  })
  @ApiOkResponse({ type: AnalysisJobResponseDto })
  async startPublicAnalysis(
    @Body() dto: PublicAnalysisDto,
  ): Promise<AnalysisJobResponseDto> {
    let parsed: { owner: string; repo: string };

    try {
      parsed = parseGithubUrl(dto.repoUrl);
    } catch (error: any) {
      throw new BadRequestException(error.message);
    }

    // No repositoryId means no permanent report/issue history.
    const runDto: RunAnalysisDto = {
      owner: parsed.owner,
      repo: parsed.repo,
    };

    const job = await this.analysisService.startAnalysis(runDto);

    return {
      jobId: job.id,
      status: job.status,
      step: job.step,
    };
  }

  /**
   * AUTHENTICATED FLOW.
   * Previously this endpoint had no guard and trusted any repositoryId, so
   * anyone could write reports into anyone's repository.
   * Now: must be logged in, must own the repository, and owner/repo are taken
   * from the database record (not from the request body).
   */
  @Post('run')
  @UseGuards(JwtAuthGuard, RequestQuotaGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Start a background analysis job (authenticated)' })
  @ApiOkResponse({ type: AnalysisJobResponseDto })
  async startAnalysis(
    @Body() dto: RunAnalysisDto,
    @Request() req: any,
  ): Promise<AnalysisJobResponseDto> {
    if (!dto.repositoryId) {
      throw new BadRequestException('repositoryId is required');
    }

    const repo = await assertRepoOwner(
      this.prisma,
      dto.repositoryId,
      req.user.id,
    );

    // Trust the DB, not the body. Fall back to the body only if fullName is odd.
    const [dbOwner, dbRepo] = (repo.fullName ?? '').split('/');
    const owner = dbOwner && dbRepo ? dbOwner : dto.owner;
    const repoName = dbOwner && dbRepo ? dbRepo : dto.repo;

    const job = await this.analysisService.startAnalysis({
      owner,
      repo: repoName,
      repositoryId: repo.id,
    });

    return {
      jobId: job.id,
      status: job.status,
      step: job.step,
    };
  }

  /**
   * POLLING ENDPOINT — used by both guest and authenticated flows.
   * Guest job IDs are random capabilities; authenticated jobs additionally check ownership.
   */
  @Get('active/:repositoryId')
  @UseGuards(JwtAuthGuard)
  async getActiveJob(
    @Param('repositoryId') repositoryId: string,
    @Request() req: any,
  ) {
    await assertRepoOwner(this.prisma, repositoryId, req.user.id);
    const job = await this.analysisService.getActiveJob(repositoryId);
    return job ? { jobId: job.id, status: job.status, step: job.step } : null;
  }

  @Get('jobs/:jobId')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Poll job status and result' })
  @ApiOkResponse({ type: AnalysisJobResponseDto })
  async getJob(
    @Param('jobId') jobId: string,
    @Request() req: any,
  ): Promise<AnalysisJobResponseDto> {
    const job = await this.analysisService.getJob(jobId);

    if (!job) {
      throw new NotFoundException(`Job ${jobId} not found`);
    }

    if (job.repositoryId) {
      if (!req.user)
        throw new UnauthorizedException('Sign in to view this analysis');
      await assertRepoOwner(this.prisma, job.repositoryId, req.user.id);
    }
    return {
      jobId: job.id,
      status: job.status,
      step: job.step,
      result: job.result,
      error: job.error,
    };
  }

  @Post('summarize/:reportId')
  @UseGuards(JwtAuthGuard, RequestQuotaGuard)
  @ApiBearerAuth()
  async summarize(@Param('reportId') reportId: string, @Request() req: any) {
    // Only the owner of the report's repository may trigger AI summarization
    const report = await assertReportOwner(this.prisma, reportId, req.user.id);

    if (!this.aiWorker)
      throw new ServiceUnavailableException('AI worker unavailable');
    await this.aiWorker.enqueue(reportId, report.repositoryId);

    return { message: 'Summarization started' };
  }

  /**
   * AI triage: Gemini verifies the most severe issues of a report as
   * real problem / false alarm / uncertain, then the adjusted score is computed.
   * Runs in the background — poll the repository (latestReport.triageStatus).
   */
  @Post('triage/:reportId')
  @UseGuards(JwtAuthGuard, RequestQuotaGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify issues with AI (false-positive triage)' })
  async triage(@Param('reportId') reportId: string, @Request() req: any) {
    await assertReportOwner(this.prisma, reportId, req.user.id);
    if (!this.triageService)
      throw new ServiceUnavailableException('AI verification unavailable');

    const started = await this.triageService.startTriage(reportId);
    return {
      message: started ? 'Triage started' : 'Triage is already running',
      status: 'running',
    };
  }
}
