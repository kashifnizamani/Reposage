import { Module } from '@nestjs/common';
import { GitService } from './git/git.service';
import { AnalysisService } from './analysis.service';
import { AnalysisController } from './analysis.controller';
import { CliUtil } from './utils/cli.util';
import { EslintRunner } from './runners/eslint.runner';

@Module({
  providers: [GitService, AnalysisService, CliUtil, EslintRunner],
  exports: [GitService, CliUtil, EslintRunner],
  controllers: [AnalysisController],
})
export class AnalysisModule {}
