import { AuthCodeStore } from './auth-code.store';

describe('AuthCodeStore (one-time login codes)', () => {
  let store: AuthCodeStore;

  beforeEach(() => {
    jest.useFakeTimers();
    store = new AuthCodeStore();
  });

  afterEach(() => {
    store.onModuleDestroy();
    jest.useRealTimers();
  });

  it('issues a 64-char hex code that returns the JWT', () => {
    const code = store.issue('jwt-abc');
    expect(code).toMatch(/^[0-9a-f]{64}$/);
    expect(store.consume(code)).toBe('jwt-abc');
  });

  it('works only ONCE', () => {
    const code = store.issue('jwt-abc');
    store.consume(code);
    expect(store.consume(code)).toBeNull();
  });

  it('expires after 60 seconds', () => {
    const code = store.issue('jwt-abc');
    jest.setSystemTime(Date.now() + 61_000);
    expect(store.consume(code)).toBeNull();
  });

  it('rejects unknown codes', () => {
    expect(store.consume('f'.repeat(64))).toBeNull();
  });

  it('issues a different code every time', () => {
    expect(store.issue('a')).not.toBe(store.issue('a'));
  });
});
