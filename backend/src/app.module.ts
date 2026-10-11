import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { ConfigModule } from '@nestjs/config';
import { UsersModule } from './users/users.module';
import { RepositoriesModule } from './repositories/repositories.module';
import { AnalysisModule } from './analysis/analysis.module';
import { AuthModule } from './auth/auth.module';
import { GithubModule } from './github/github.module';
import { ChatModule } from './chat/chat.module';
import { ResearchModule } from './research/research.module';

/**
 * Removed in cleanup:
 * - CommitsModule, IssuesModule, HealthModule (empty modules — issues live in
 *   RepositoriesModule, health check lives in AppController)
 * - GithubService in `providers` (it was registered twice; GithubModule already
 *   provides and exports it)
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    UsersModule,
    RepositoriesModule,
    AuthModule,
    GithubModule,
    AnalysisModule,
    ChatModule,
    ResearchModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
