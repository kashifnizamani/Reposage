import { Module } from '@nestjs/common';
import { GitService } from './git/git.service';
import { AnalysisService } from './analysis.service';
import { AnalysisController } from './analysis.controller';
import { CliUtil } from './utils/cli.util';

@Module({
  providers: [GitService, AnalysisService, CliUtil],
  exports: [GitService, CliUtil],
  controllers: [AnalysisController],
})
export class AnalysisModule {}
