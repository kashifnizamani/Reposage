import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, Profile } from 'passport-github2';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';

@Injectable()
export class GithubStrategy extends PassportStrategy(Strategy, 'github') {
  constructor(
    config: ConfigService,
    private usersService: UsersService,
  ) {
    const clientID = config.get<string>('GITHUB_CLIENT_ID');
    const clientSecret = config.get<string>('GITHUB_CLIENT_SECRET');
    const callbackURL = config.get<string>('GITHUB_CALLBACK_URL');

    if (!clientID || !clientSecret || !callbackURL) {
      throw new Error('Missing GitHub OAuth env variables');
    }

    super({
      clientID,
      clientSecret,
      callbackURL,
      scope: ['read:user', 'public_repo'],
    });
  }

  async validate(accessToken: string, _refreshToken: string, profile: Profile) {
    const githubUsername =
      profile.username || profile.displayName || `user_${profile.id}`;

    const { id, photos } = profile;

    const user = await this.usersService.findOrCreateGithubUser({
      githubId: id,
      username: githubUsername,
      avatarUrl: photos?.[0]?.value,
      accessToken,
    });

    return user;
  }
}
