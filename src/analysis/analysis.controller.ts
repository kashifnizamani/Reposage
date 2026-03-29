import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AnalysisService } from './analysis.service';
import { RunAnalysisDto } from './dto/analysis-run.dto';
import { AnalysisJobResponseDto } from './dto/analysis-job-response.dto';

@ApiTags('Analysis')
@Controller('analysis')
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  /**
   * Starts an analysis job and immediately returns the jobId.
   * Poll GET /analysis/jobs/:jobId to track progress.
   */
  @Post('run')
  @ApiOperation({ summary: 'Start a background analysis job' })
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
   * Poll this endpoint every 3–5 seconds from the frontend.
   * Returns status, current step, and result once completed.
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
}
