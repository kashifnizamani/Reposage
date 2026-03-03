import { Controller, Get } from '@nestjs/common';
import { AnalysisService } from './analysis.service';

@Controller('analysis')
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  @Get('test-clone')
  async test() {
    await this.analysisService.testClone();
    return { message: 'Clone test completed' };
  }
}
