import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { GithubService } from 'src/github/github.service';
import { UsersService } from 'src/users/users.service';
import { ApiTags, ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { UserResponseDto } from 'src/users/dto/user-response.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly usersService: UsersService,
    private readonly githubService: GithubService,
  ) {}

  @Get('github')
  @ApiOperation({ summary: 'Redirects to GitHub for authentication' })
  @UseGuards(AuthGuard('github'))
  async githubLogin() {}

  @ApiOkResponse({ type: UserResponseDto })
  @Get('github/callback')
  @UseGuards(AuthGuard('github'))
  async githubCallback(@Req() req): Promise<UserResponseDto> {
    const user = req.user; // Data from GithubStrategy

    // Sync User and GET the database record (contains the UUID 'id')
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

    return dbUser;
  }
}
