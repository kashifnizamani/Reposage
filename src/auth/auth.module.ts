import { Module } from '@nestjs/common';
import { GithubStrategy } from './github.strategy';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { GithubModule } from 'src/github/github.module';

@Module({
  imports: [UsersModule, GithubModule],
  providers: [GithubStrategy],
  controllers: [AuthController],
})
export class AuthModule {}
