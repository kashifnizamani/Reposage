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

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    UsersModule,
    RepositoriesModule,
    CommitsModule,
    IssuesModule,
    AnalysisModule,
    HealthModule,
    AuthModule,
    GithubModule,
    RepositoriesModule,
  ],
  controllers: [AppController],
  providers: [AppService, GithubService],
})
export class AppModule {}
