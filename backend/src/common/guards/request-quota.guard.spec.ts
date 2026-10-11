import { RequestQuotaGuard } from './request-quota.guard';

describe('request quotas', () => {
  it('limits public scan bursts and returns a retry interval', () => {
    const response = { setHeader: jest.fn() };
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ ip: 'test', path: '/analysis/public' }),
        getResponse: () => response,
      }),
    } as any;
    const guard = new RequestQuotaGuard();
    for (let i = 0; i < 3; i++) expect(guard.canActivate(context)).toBe(true);
    expect(() => guard.canActivate(context)).toThrow('Too many requests');
    expect(response.setHeader).toHaveBeenCalledWith(
      'Retry-After',
      expect.any(Number),
    );
  });
});
