import { Module } from '@nestjs/common';
import { GithubStrategy } from './github.strategy';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { GithubModule } from 'src/github/github.module';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { JwtStrategy } from './jwt.strategy';
import { AuthCodeStore } from './auth-code.store';

@Module({
  imports: [
    UsersModule,
    GithubModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: '1d' }, // Token valid for 1 day
      }),
    }),
  ],
  providers: [GithubStrategy, JwtStrategy, AuthCodeStore],

  controllers: [AuthController],
})
export class AuthModule {}
