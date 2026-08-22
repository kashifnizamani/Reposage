import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { ConfigModule } from '@nestjs/config';
import { UsersModule } from './users/users.module';
import { RepositoriesModule } from './repositories/repositories.module';
import { CommitsModule } from './commits/commits.module';
import { IssuesModule } from './issues/issues.module';
import { AnalysisModule } from './analysis/analysis.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { GithubService } from './github/github.service';
import { GithubModule } from './github/github.module';
import { ChatModule } from './chat/chat.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    UsersModule,
    RepositoriesModule,
    CommitsModule,
    IssuesModule,
    HealthModule,
    AuthModule,
    GithubModule,
    AnalysisModule,
    ChatModule,
  ],
  controllers: [AppController],
  providers: [AppService, GithubService],
})
export class AppModule {}
