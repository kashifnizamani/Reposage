import { Module } from '@nestjs/common';
import { GitService } from './git/git.service';
import { AnalysisService } from './analysis.service';
import { AnalysisController } from './analysis.controller';

@Module({
  providers: [GitService, AnalysisService],
  exports: [GitService],
  controllers: [AnalysisController],
})
export class AnalysisModule {}
