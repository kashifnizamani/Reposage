import { Module } from '@nestjs/common';
import { GitService } from './git/git.service';
import { AnalysisService } from './analysis.service';
import { AnalysisController } from './analysis.controller';
import { CliUtil } from './utils/cli.util';
import { EslintRunner } from './runners/eslint.runner';
import { SemgrepRunner } from './runners/semgrep.runner';
import { GitleaksRunner } from './runners/gitleaks.runner';
import { JscpdRunner } from './runners/jscpd.runner';
import { RuffRunner } from './runners/ruff.runner';
import { JobStore } from './jobs/job.store';
import { PrismaModule } from 'src/prisma/prisma.module';
import { AiModule } from '../ai/ai.module';
@Module({
  imports: [PrismaModule, AiModule],
  providers: [
    GitService,
    AnalysisService,
    CliUtil,
    EslintRunner,
    SemgrepRunner,
    GitleaksRunner,
    JscpdRunner,
    RuffRunner,
    JobStore,
  ],
  exports: [
    AnalysisService,
    GitService,
    CliUtil,
    EslintRunner,
    SemgrepRunner,
    GitleaksRunner,
    JscpdRunner,
    RuffRunner,
    JobStore,
  ],
  controllers: [AnalysisController],
})
export class AnalysisModule {}
