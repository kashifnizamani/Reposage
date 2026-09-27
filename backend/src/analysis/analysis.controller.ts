import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Logger,
  NotFoundException,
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
  ) {}

  /**
   * GUEST FLOW — no auth required.
   * Accepts a full GitHub URL, parses it, and starts an analysis job.
   * Results are ephemeral — nothing is saved to DB.
   * Poll GET /analysis/jobs/:jobId for progress and results.
   */
  @Post('public')
  @ApiOperation({
    summary: 'Start a public (guest) analysis from a GitHub URL',
    description:
      'No authentication required. Accepts a GitHub repo URL, runs all analysis tools, and returns a jobId to poll for results. Results are not persisted.',
  })
  @ApiOkResponse({ type: AnalysisJobResponseDto })
  startPublicAnalysis(@Body() dto: PublicAnalysisDto): AnalysisJobResponseDto {
    let parsed: { owner: string; repo: string };

    try {
      parsed = parseGithubUrl(dto.repoUrl);
    } catch (error: any) {
      throw new BadRequestException(error.message);
    }

    // Reuse the exact same job system — no repositoryId means no DB persistence
    const runDto: RunAnalysisDto = {
      owner: parsed.owner,
      repo: parsed.repo,
    };

    const job = this.analysisService.startAnalysis(runDto);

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
  @UseGuards(JwtAuthGuard)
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

    const job = this.analysisService.startAnalysis({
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
   * Job IDs are random UUIDs, so they can't be guessed.
   */
  @Get('jobs/:jobId')
  @ApiOperation({ summary: 'Poll job status and result' })
  @ApiOkResponse({ type: AnalysisJobResponseDto })
  getJob(@Param('jobId') jobId: string): AnalysisJobResponseDto {
    const job = this.analysisService.getJob(jobId);

    if (!job) {
      throw new NotFoundException(`Job ${jobId} not found`);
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
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async summarize(@Param('reportId') reportId: string, @Request() req: any) {
    // Only the owner of the report's repository may trigger AI summarization
    const report = await assertReportOwner(this.prisma, reportId, req.user.id);

    // Run summarization, then embedding sequentially in background
    this.aiService
      .summarizeAndStore(reportId)
      .then(() =>
        this.embeddingService.embedAndStore(reportId, report.repositoryId),
      )
      .catch((err) =>
        this.logger.error(
          `Summarize/embed failed for report ${reportId}: ${err?.message ?? err}`,
        ),
      );

    return { message: 'Summarization started' };
  }
}
