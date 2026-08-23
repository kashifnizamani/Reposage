import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AnalysisService } from './analysis.service';
import { RunAnalysisDto } from './dto/analysis-run.dto';
import { AnalysisJobResponseDto } from './dto/analysis-job-response.dto';
import { PublicAnalysisDto } from './dto/public-analysis.dto';
import { parseGithubUrl } from './utils/github-url-parser.util';
import { AiService } from 'src/ai/ai.service';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { EmbeddingService } from 'src/ai/embedding.service';
import { PrismaService } from 'src/prisma/prisma.service';

@ApiTags('Analysis')
@Controller('analysis')
export class AnalysisController {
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
   * Accepts owner + repo directly
   */
  @Post('run')
  @ApiOperation({ summary: 'Start a background analysis job (authenticated)' })
  @ApiOkResponse({ type: AnalysisJobResponseDto })
  startAnalysis(@Body() dto: RunAnalysisDto): AnalysisJobResponseDto {
    const job = this.analysisService.startAnalysis(dto);
    return {
      jobId: job.id,
      status: job.status,
      step: job.step,
    };
  }

  /**
   * POLLING ENDPOINT — used by both guest and authenticated flows.
   * Call every 3 seconds until status is 'completed' or 'failed'.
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
  async summarize(@Param('reportId') reportId: string) {
    // Run summarization, then embedding sequentially in background
    this.aiService
      .summarizeAndStore(reportId)
      .then(async () => {
        // Fetch repositoryId from the report
        const report = await this.prisma.analysisReport.findUniqueOrThrow({
          where: { id: reportId },
          select: { repositoryId: true },
        });
        await this.embeddingService.embedAndStore(
          reportId,
          report.repositoryId,
        );
      })
      .catch((err) => console.error('Summarize/embed error:', err));

    return { message: 'Summarization started' };
  }
}
