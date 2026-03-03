import { Controller, Get } from '@nestjs/common';
import { AnalysisService } from './analysis.service';

@Controller('analysis')
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  @Get('analyze')
  handleAnalyze() {
    return this.analysisService.analyze('kashifnizamani', 'chat-app-api');
  }
}
