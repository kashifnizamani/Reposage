import { toolEnvironment } from './tool-environment.util';
it('does not pass application credentials or Node injection settings to tools', () => {
  const previous = { ...process.env };
  try {
    process.env.GEMINI_API_KEY = 'secret'; process.env.DATABASE_URL = 'secret'; process.env.JWT_SECRET = 'secret'; process.env.NODE_OPTIONS = '--require untrusted';
    const env = toolEnvironment();
    expect(env.GEMINI_API_KEY).toBeUndefined(); expect(env.DATABASE_URL).toBeUndefined(); expect(env.JWT_SECRET).toBeUndefined(); expect(env.NODE_OPTIONS).toBeUndefined();
    expect(env.PATH).toBe(process.env.PATH);
  } finally { process.env = previous; }
});
