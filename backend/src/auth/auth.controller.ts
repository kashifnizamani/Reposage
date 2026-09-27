import { Controller, Get, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { GithubService } from 'src/github/github.service';
import { UsersService } from 'src/users/users.service';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { JwtService } from '@nestjs/jwt';
import express from 'express';
import { AuthenticatedGithubUser } from '../auth/github.strategy';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly usersService: UsersService,
    private readonly githubService: GithubService,
    private readonly jwtService: JwtService,
  ) {}

  @Get('github')
  @ApiOperation({ summary: 'Redirects to GitHub for authentication' })
  @UseGuards(AuthGuard('github'))
  async githubLogin() {}

  @Get('github/callback')
  @UseGuards(AuthGuard('github'))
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
    } catch (error) {
      console.error('Repository sync failed:', error.message);
    }

    const jwt = this.jwtService.sign({
      username: dbUser.username,
      sub: dbUser.id,
    });

    // Redirect to frontend with token in URL.
    // Set FRONTEND_URL in .env for deployment; defaults to the Vite dev server.
    const frontendUrl = (
      process.env.FRONTEND_URL ?? 'http://localhost:5173'
    ).replace(/\/+$/, '');

    res.redirect(`${frontendUrl}/auth/callback?token=${jwt}`);
  }
}
