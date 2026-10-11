import { GithubOAuthGuard } from './github-oauth.guard';

const context = (request: any, response: any) =>
  ({
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  }) as any;
describe('OAuth state binding', () => {
  it('binds the outgoing state to an HttpOnly browser cookie', () => {
    const response = { cookie: jest.fn() };
    const { state } = new GithubOAuthGuard().getAuthenticateOptions(
      context({ path: '/auth/github' }, response),
    );
    expect(state).toMatch(/^[a-f0-9]{64}$/);
    expect(response.cookie).toHaveBeenCalledWith(
      'reposage_oauth_state',
      state,
      expect.objectContaining({ httpOnly: true, sameSite: 'lax' }),
    );
  });
  it('rejects a callback from a different browser', () => {
    expect(() =>
      new GithubOAuthGuard().getAuthenticateOptions(
        context(
          {
            path: '/auth/github/callback',
            query: { state: 'a'.repeat(64) },
            headers: {},
          },
          { clearCookie: jest.fn() },
        ),
      ),
    ).toThrow('OAuth state');
  });
  it('accepts a matching state and clears the cookie', () => {
    const response = { clearCookie: jest.fn() };
    expect(
      new GithubOAuthGuard().getAuthenticateOptions(
        context(
          {
            path: '/auth/github/callback',
            query: { state: 'a'.repeat(64) },
            headers: { cookie: `reposage_oauth_state=${'a'.repeat(64)}` },
          },
          response,
        ),
      ),
    ).toEqual({});
    expect(response.clearCookie).toHaveBeenCalled();
  });
});
