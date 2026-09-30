import { HttpException } from '@nestjs/common';
import {
  classifyGeminiError,
  EmptyAiResponseError,
  toAiHttpException,
  withGeminiRetry,
} from './gemini-errors.util';

// Shapes of real Gemini API errors (status + JSON message body)
const rateLimit = Object.assign(
  new Error(
    '{"error":{"code":429,"message":"You exceeded your current quota. Please retry in 7.5s.","status":"RESOURCE_EXHAUSTED","details":[{"@type":"type.googleapis.com/google.rpc.QuotaFailure","violations":[{"quotaId":"GenerateRequestsPerMinutePerProjectPerModel-FreeTier"}]},{"@type":"type.googleapis.com/google.rpc.RetryInfo","retryDelay":"7s"}]}}',
  ),
  { status: 429 },
);
const dailyQuota = Object.assign(
  new Error(
    '{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","details":[{"violations":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]}]}}',
  ),
  { status: 429 },
);
const overloaded = Object.assign(
  new Error(
    '{"error":{"code":503,"message":"The model is overloaded. Please try again later.","status":"UNAVAILABLE"}}',
  ),
  { status: 503 },
);
const badKey = Object.assign(
  new Error('API key not valid. Please pass a valid API key.'),
  { status: 400 },
);
const network = Object.assign(new TypeError('fetch failed'), {
  cause: { code: 'ENOTFOUND' },
});

describe('classifyGeminiError', () => {
  it.each([
    [rateLimit, 'rate_limit'],
    [dailyQuota, 'daily_quota'],
    [overloaded, 'overloaded'],
    [badKey, 'auth'],
    [network, 'network'],
    [new EmptyAiResponseError(), 'bad_response'],
    [new Error('something else'), 'unknown'],
  ])('%#: classifies as %s', (error, kind) => {
    expect(classifyGeminiError(error).kind).toBe(kind);
  });

  it('reads how long Google asks us to wait', () => {
    expect(classifyGeminiError(rateLimit).retryAfterSeconds).toBe(7);
  });
});

describe('withGeminiRetry', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('retries a temporary error and then succeeds', async () => {
    const work = jest
      .fn()
      .mockRejectedValueOnce(overloaded)
      .mockResolvedValueOnce('ok');
    const promise = withGeminiRetry(work, { label: 'test' });
    await jest.advanceTimersByTimeAsync(5000);
    await expect(promise).resolves.toBe('ok');
    expect(work).toHaveBeenCalledTimes(2);
  });

  it('waits as long as Google asks before retrying', async () => {
    const work = jest
      .fn()
      .mockRejectedValueOnce(rateLimit)
      .mockResolvedValueOnce('ok');
    const promise = withGeminiRetry(work, { label: 'test' });
    await jest.advanceTimersByTimeAsync(6000);
    expect(work).toHaveBeenCalledTimes(1); // still waiting (7 s requested)
    await jest.advanceTimersByTimeAsync(2000);
    await expect(promise).resolves.toBe('ok');
  });

  it('does not retry the daily quota or an invalid key', async () => {
    for (const error of [dailyQuota, badKey]) {
      const work = jest.fn().mockRejectedValue(error);
      await expect(withGeminiRetry(work, { label: 'test' })).rejects.toBe(
        error,
      );
      expect(work).toHaveBeenCalledTimes(1);
    }
  });

  it('gives up immediately when the requested wait is too long for a user to wait', async () => {
    const work = jest.fn().mockRejectedValue(rateLimit); // asks for 7 s
    await expect(
      withGeminiRetry(work, { label: 'test', maxWaitMs: 3000 }),
    ).rejects.toBe(rateLimit);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('stops after the configured number of attempts', async () => {
    const work = jest.fn().mockRejectedValue(overloaded);
    const promise = withGeminiRetry(work, { label: 'test', attempts: 3 });
    const assertion = expect(promise).rejects.toBe(overloaded);
    await jest.advanceTimersByTimeAsync(30_000);
    await assertion;
    expect(work).toHaveBeenCalledTimes(3);
  });
});

describe('toAiHttpException', () => {
  const body = (e: unknown) => toAiHttpException(e).getResponse() as any;

  it('rate limit → 429 with a clear message and the wait time', () => {
    const ex = toAiHttpException(rateLimit);
    expect(ex).toBeInstanceOf(HttpException);
    expect(ex.getStatus()).toBe(429);
    expect(body(rateLimit)).toMatchObject({
      code: 'AI_RATE_LIMIT',
      retryAfterSeconds: 7,
    });
    expect(body(rateLimit).message).toMatch(/wait about 7 seconds/);
  });

  it('daily quota → 429 explaining it resets later', () => {
    expect(body(dailyQuota)).toMatchObject({ code: 'AI_DAILY_QUOTA' });
    expect(body(dailyQuota).message).toMatch(/daily free limit/);
  });

  it('never returns 401 (which would log the user out)', () => {
    for (const e of [
      rateLimit,
      dailyQuota,
      overloaded,
      badKey,
      network,
      new Error('x'),
    ]) {
      expect(toAiHttpException(e).getStatus()).not.toBe(401);
    }
  });
});
