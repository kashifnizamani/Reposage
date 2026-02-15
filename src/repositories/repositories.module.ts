import { Module } from '@nestjs/common';
import { RepositoriesController } from './repositories.controller';
import { GithubModule } from 'src/github/github.module';

@Module({
  controllers: [RepositoriesController],
  imports: [GithubModule],
})
export class RepositoriesModule {}
