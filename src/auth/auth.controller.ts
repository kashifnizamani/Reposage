import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { GithubService } from 'src/github/github.service';
import { UsersService } from 'src/users/users.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly usersService: UsersService,
    private readonly githubService: GithubService, // ✅ inject it here
  ) {}

  @Get('github')
  @UseGuards(AuthGuard('github'))
  async githubLogin() {}

  @Get('github/callback')
  @UseGuards(AuthGuard('github'))
  async githubCallback(@Req() req) {
    const user = req.user; // returned from GithubStrategy

    // 1️⃣ Ensure user exists in DB
    await this.usersService.upsertGithubUser({
      githubId: user.githubId,
      username: user.username,
      avatarUrl: user.avatarUrl,
      accessToken: user.accessToken,
    });

    // 2️⃣ Sync GitHub repos
    const syncResult = await this.githubService.syncUserRepos(
      user.id, // Prisma User ID
      user.accessToken, // GitHub OAuth token
    );

    // 3️⃣ Return success JSON
    return {
      message: 'GitHub OAuth success + repos synced',
      syncedRepos: syncResult.synced,
      userId: user.id,
    };
  }
}
