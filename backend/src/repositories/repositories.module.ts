import { Module } from '@nestjs/common';
import { RepositoriesController } from './repositories.controller';
import { GithubModule } from 'src/github/github.module';
import { PrismaModule } from 'src/prisma/prisma.module';
import { RepositoriesService } from './repositories.service';
import { AnalysisModule } from 'src/analysis/analysis.module';
import { AiModule } from 'src/ai/ai.module';

@Module({
  controllers: [RepositoriesController],
  imports: [GithubModule, PrismaModule, AnalysisModule, AiModule],
  providers: [RepositoriesService],
})
export class RepositoriesModule {}
