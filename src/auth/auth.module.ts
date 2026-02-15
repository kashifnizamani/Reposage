import { Module } from '@nestjs/common';
import { GithubStrategy } from './github.strategy';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';

@Module({
  imports: [UsersModule],
  providers: [GithubStrategy],
  controllers: [AuthController],
})
export class AuthModule {}
