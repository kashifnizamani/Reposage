import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { AnalysisService } from './analysis.service';
import { AnalysisIssue } from './dto/analysis-issue.dto';
import { ApiOkResponse } from '@nestjs/swagger';
import { RunAnalysisDto } from './dto/analysis-run.dto';
import { AnalysisResponse } from './dto/analysis-response.dto';
import { AuthGuard } from '@nestjs/passport';

@Controller('analysis')
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  @Post('eslint')
  @ApiOkResponse({ type: [AnalysisIssue] })
  runEslint(@Body() runAnalysisDto: RunAnalysisDto) {
    return this.analysisService.runEslint(runAnalysisDto);
  }

  @Post('security')
  @ApiOkResponse({ type: [AnalysisIssue] })
  runSecurity(@Body() runAnalysisDto: RunAnalysisDto) {
    return this.analysisService.runSecurity(runAnalysisDto);
  }

  @Post('secrets')
  @ApiOkResponse({ type: [AnalysisIssue] })
  runSecrets(@Body() runAnalysisDto: RunAnalysisDto) {
    return this.analysisService.runSecrets(runAnalysisDto);
  }

  @Post('duplication')
  @ApiOkResponse({ type: [AnalysisIssue] })
  runDuplication(@Body() runAnalysisDto: RunAnalysisDto) {
    return this.analysisService.runDuplication(runAnalysisDto);
  }

  @Post('all')
  @ApiOkResponse({ type: AnalysisResponse })
  runAll(@Body() runAnalysisDto: RunAnalysisDto) {
    return this.analysisService.runAll(runAnalysisDto);
  }
}
