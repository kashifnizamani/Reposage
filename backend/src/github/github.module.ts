import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { GithubService } from './github.service';

@Module({
  imports: [PrismaModule],
  providers: [GithubService],
  exports: [GithubService],
})
export class GithubModule {}
