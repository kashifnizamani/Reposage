import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Logger,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { GithubOAuthGuard } from './guards/github-oauth.guard';
import { GithubService } from 'src/github/github.service';
import { UsersService } from 'src/users/users.service';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { JwtService } from '@nestjs/jwt';
import express from 'express';
import { AuthenticatedGithubUser } from '../auth/github.strategy';
import { AuthCodeStore } from './auth-code.store';
import { ExchangeCodeDto } from './dto/exchange-code.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly githubService: GithubService,
    private readonly jwtService: JwtService,
    private readonly authCodeStore: AuthCodeStore,
  ) {}

  @Get('github')
  @ApiOperation({ summary: 'Redirects to GitHub for authentication' })
  @UseGuards(GithubOAuthGuard)
  async githubLogin() {}

  @Get('github/callback')
  @UseGuards(GithubOAuthGuard)
  async githubCallback(
    @Req() req: express.Request,
    @Res() res: express.Response,
  ): Promise<void> {
    const user = req.user as AuthenticatedGithubUser;

    const dbUser = await this.usersService.upsertGithubUser({
      githubId: user.githubId,
      username: user.username,
      avatarUrl: user.avatarUrl,
      accessToken: user.accessToken,
    });

    try {
      await this.githubService.syncUserRepos(dbUser.id, user.accessToken);
    } catch (error: any) {
      this.logger.error(`Repository sync failed: ${error.message}`);
    }

    const jwt = this.jwtService.sign({
      username: dbUser.username,
      sub: dbUser.id,
    });

    // Send a one-time code in the URL, NOT the JWT itself.
    // The frontend exchanges it via POST /auth/exchange.
    const code = this.authCodeStore.issue(jwt);

    // Set FRONTEND_URL in .env for deployment; defaults to the Vite dev server.
    const frontendUrl = (process.env.FRONTEND_URL ?? 'http://localhost:5173')
      .split(',')[0]
      .trim()
      .replace(/\/+$/, '');

    res.redirect(`${frontendUrl}/auth/callback?code=${code}`);
  }

  @Post('exchange')
  @HttpCode(200)
  @ApiOperation({ summary: 'Exchange a one-time login code for a JWT' })
  exchange(@Body() dto: ExchangeCodeDto): { token: string } {
    const token = this.authCodeStore.consume(dto.code);
    if (!token) {
      // 400 (not 401) so the frontend interceptor doesn't bounce the page
      throw new BadRequestException(
        'Login code is invalid or expired. Please log in again.',
      );
    }
    return { token };
  }
}
