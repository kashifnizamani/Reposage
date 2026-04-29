import { Module } from '@nestjs/common';
import { RepositoriesController } from './repositories.controller';
import { GithubModule } from 'src/github/github.module';
import { PrismaModule } from 'src/prisma/prisma.module';
import { RepositoriesService } from './repositories.service';

@Module({
  controllers: [RepositoriesController],
  imports: [GithubModule, PrismaModule],
  providers: [RepositoriesService],
})
export class RepositoriesModule {}
