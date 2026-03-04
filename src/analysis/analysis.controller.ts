import { Body, Controller, Post } from '@nestjs/common';
import { AnalysisService } from './analysis.service';

@Controller('analysis')
export class AnalysisController {
  constructor(private readonly analysisService: AnalysisService) {}

  @Post('eslint')
  runEslint(@Body() body: any) {
    return this.analysisService.runEslint(body.owner, body.repo);
  }

  @Post('security')
  runSecurity(@Body() body: any) {
    return this.analysisService.runSecurity(body.owner, body.repo);
  }

  @Post('secrets')
  runSecrets(@Body() body: any) {
    return this.analysisService.runSecrets('OWASP', 'NodeGoat');
  }

  @Post('duplication')
  runDuplication(@Body() body: any) {
    return this.analysisService.runDuplication('OWASP', 'NodeGoat');
  }

  @Post('all')
  runAll(@Body() body: any) {
    return this.analysisService.runAll(body.owner, body.repo);
  }
}
