import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { randomBytes, timingSafeEqual } from 'crypto';

@Injectable()
export class GithubOAuthGuard extends AuthGuard('github') {
  getAuthenticateOptions(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();
    const cookieOptions = {
      httpOnly: true,
      sameSite: 'lax' as const,
      path: '/',
      secure: (process.env.GITHUB_CALLBACK_URL ?? '').startsWith('https:'),
    };
    // With a reverse proxy the external path may include /api; leave cookie
    // available to both local and proxied callbacks.
    if (request.path.endsWith('/callback')) {
      const cookie = (request.headers.cookie ?? '')
        .split(';')
        .map((part: string) => part.trim())
        .find((part: string) => part.startsWith('reposage_oauth_state='))
        ?.split('=')[1];
      const state = request.query.state;
      response.clearCookie('reposage_oauth_state', cookieOptions);
      if (
        typeof state !== 'string' ||
        !cookie ||
        !/^[a-f0-9]{64}$/.test(state) ||
        !/^[a-f0-9]{64}$/.test(cookie) ||
        cookie.length !== state.length ||
        !timingSafeEqual(Buffer.from(cookie), Buffer.from(state))
      ) {
        throw new UnauthorizedException(
          'OAuth state is missing or invalid. Please sign in again.',
        );
      }
      return {};
    }
    const state = randomBytes(32).toString('hex');
    response.cookie('reposage_oauth_state', state, {
      ...cookieOptions,
      maxAge: 5 * 60 * 1000,
    });
    return { state };
  }
}
