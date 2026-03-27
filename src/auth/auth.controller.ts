import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { GithubService } from 'src/github/github.service';
import { UsersService } from 'src/users/users.service';
import { ApiTags, ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { AuthResponseDto } from './dto/authResponse.dto';
import { plainToInstance } from 'class-transformer';
import { JwtService } from '@nestjs/jwt';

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

  @ApiOkResponse({ type: AuthResponseDto })
  @Get('github/callback')
  @UseGuards(AuthGuard('github'))
  async githubCallback(@Req() req): Promise<AuthResponseDto> {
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

    const jwt = this.jwtService.sign({
      username: dbUser.username,
      sub: dbUser.id,
    });

    // Wrap the response in the new DTO
    return plainToInstance(
      AuthResponseDto,
      {
        user: dbUser,
        accessToken: jwt,
      },
      { excludeExtraneousValues: true },
    );
  }
}
