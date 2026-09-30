import { HttpException, HttpStatus, Logger } from '@nestjs/common';

/**
 * Shared handling of Google Gemini API errors (chat, summaries, embeddings).
 *
 * - classifyGeminiError(): what kind of failure is this?
 * - withGeminiRetry():     retry the failures that are worth retrying
 * - toAiHttpException():   turn a failure into a clear message for the user
 */

export type GeminiErrorKind =
  | 'rate_limit' // too many requests per minute (free tier) — temporary
  | 'daily_quota' // daily free-tier quota used up — only resets later
  | 'overloaded' // model busy / Google server error — temporary
  | 'auth' // invalid or missing API key
  | 'network' // server could not reach Google
  | 'bad_response' // Gemini answered, but with nothing usable
  | 'unknown';

export interface GeminiErrorInfo {
  kind: GeminiErrorKind;
  status?: number;
  /** How long Google asked us to wait, when it says so. */
  retryAfterSeconds?: number;
}

/** Thrown by our own code when Gemini returns an empty/unusable answer. */
export class EmptyAiResponseError extends Error {
  constructor(message = 'Gemini returned an empty response') {
    super(message);
    this.name = 'EmptyAiResponseError';
  }
}

function errorText(error: any): string {
  const parts: string[] = [];
  if (error?.message) parts.push(String(error.message));
  for (const extra of [error?.details, error?.error, error?.response?.data]) {
    if (extra) {
      try {
        parts.push(typeof extra === 'string' ? extra : JSON.stringify(extra));
      } catch {
        // ignore circular structures
      }
    }
  }
  if (error?.cause?.code) parts.push(String(error.cause.code));
  if (error?.code && typeof error.code === 'string') parts.push(error.code);
  return parts.join(' ');
}

export function classifyGeminiError(error: any): GeminiErrorInfo {
  if (error instanceof EmptyAiResponseError) return { kind: 'bad_response' };

  const rawStatus = error?.status ?? error?.response?.status ?? error?.code;
  const status = Number.isInteger(Number(rawStatus))
    ? Number(rawStatus)
    : undefined;
  const text = errorText(error);

  // Google includes e.g. "retryDelay": "37s" (or "Please retry in 36.5s")
  const retryMatch =
    /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(text) ??
    /retry in (\d+(?:\.\d+)?)\s*s/i.exec(text);
  const retryAfterSeconds = retryMatch
    ? Math.ceil(parseFloat(retryMatch[1]))
    : undefined;

  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(text)) {
    const daily = /PerDay|per day|daily/i.test(text);
    return {
      kind: daily ? 'daily_quota' : 'rate_limit',
      status: 429,
      retryAfterSeconds,
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    /API key not valid|API_KEY_INVALID|PERMISSION_DENIED|API key expired/i.test(
      text,
    )
  ) {
    return { kind: 'auth', status };
  }

  if (
    (status !== undefined && status >= 500 && status <= 504) ||
    /UNAVAILABLE|overloaded|DEADLINE_EXCEEDED|INTERNAL/.test(text)
  ) {
    return { kind: 'overloaded', status };
  }

  if (
    /fetch failed|ENOTFOUND|ECONNRESET|ETIMEDOUT|ECONNREFUSED|EAI_AGAIN|socket hang up/i.test(
      text,
    )
  ) {
    return { kind: 'network' };
  }

  return { kind: 'unknown', status };
}

const RETRYABLE: GeminiErrorKind[] = ['rate_limit', 'overloaded', 'network'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface RetryOptions {
  /** Used in log messages, e.g. "chat" or "summary". */
  label: string;
  /** Total attempts including the first one (default 3). */
  attempts?: number;
  /**
   * Longest single wait we accept. If Google asks us to wait longer, we stop
   * and report the error instead (a user in the chat should not wait minutes).
   */
  maxWaitMs?: number;
  logger?: Logger;
}

/**
 * Runs a Gemini call and retries temporary failures (per-minute rate limit,
 * overloaded model, network). Waits as long as Google asks, otherwise uses
 * exponential backoff (2s, 4s, 8s … plus a little jitter).
 * Daily quota, invalid key and other errors are thrown immediately.
 */
export async function withGeminiRetry<T>(
  work: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const attempts = options.attempts ?? 3;
  const maxWaitMs = options.maxWaitMs ?? 20_000;

  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      const info = classifyGeminiError(error);
      if (!RETRYABLE.includes(info.kind) || attempt >= attempts) throw error;

      const backoff =
        Math.min(2000 * 2 ** (attempt - 1), 16_000) +
        Math.floor(Math.random() * 500);
      const waitMs = info.retryAfterSeconds
        ? info.retryAfterSeconds * 1000 + 250
        : backoff;
      if (waitMs > maxWaitMs) throw error;

      options.logger?.warn(
        `Gemini ${info.kind} during ${options.label} — retrying in ${Math.round(waitMs / 1000)}s (attempt ${attempt + 1}/${attempts})`,
      );
      await sleep(waitMs);
    }
  }
}

/** User-facing explanation for each kind of failure. */
export function describeGeminiError(info: GeminiErrorInfo): {
  code: string;
  message: string;
  httpStatus: number;
} {
  const wait = info.retryAfterSeconds
    ? `about ${info.retryAfterSeconds} second${info.retryAfterSeconds === 1 ? '' : 's'}`
    : 'about a minute';

  switch (info.kind) {
    case 'rate_limit':
      return {
        code: 'AI_RATE_LIMIT',
        httpStatus: HttpStatus.TOO_MANY_REQUESTS,
        message: `The AI service is receiving too many requests right now (free-tier limit). Please wait ${wait} and try again.`,
      };
    case 'daily_quota':
      return {
        code: 'AI_DAILY_QUOTA',
        httpStatus: HttpStatus.TOO_MANY_REQUESTS,
        message:
          "The AI service's daily free limit has been reached. It will work again after the limit resets (within 24 hours).",
      };
    case 'overloaded':
      return {
        code: 'AI_OVERLOADED',
        httpStatus: HttpStatus.SERVICE_UNAVAILABLE,
        message:
          'The AI model is temporarily overloaded. Please try again in a few seconds.',
      };
    case 'auth':
      return {
        code: 'AI_AUTH',
        httpStatus: HttpStatus.SERVICE_UNAVAILABLE,
        message:
          "The AI service rejected RepoSage's API key. Please check GEMINI_API_KEY in the backend configuration.",
      };
    case 'network':
      return {
        code: 'AI_UNREACHABLE',
        httpStatus: HttpStatus.SERVICE_UNAVAILABLE,
        message:
          "RepoSage could not reach the AI service. Please check the server's internet connection and try again.",
      };
    case 'bad_response':
      return {
        code: 'AI_EMPTY_RESPONSE',
        httpStatus: HttpStatus.BAD_GATEWAY,
        message:
          'The AI returned an empty answer. Please try again or rephrase your question.',
      };
    default:
      return {
        code: 'AI_ERROR',
        httpStatus: HttpStatus.BAD_GATEWAY,
        message:
          'The AI service returned an unexpected error. Please try again.',
      };
  }
}

/**
 * Converts any Gemini failure into an HttpException whose JSON body the
 * frontend can show directly:
 *   { statusCode, code, message, retryAfterSeconds? }
 * Never uses 401, so the frontend does not log the user out.
 */
export function toAiHttpException(error: any): HttpException {
  const info = classifyGeminiError(error);
  const { code, message, httpStatus } = describeGeminiError(info);
  return new HttpException(
    {
      statusCode: httpStatus,
      code,
      message,
      ...(info.retryAfterSeconds && info.kind === 'rate_limit'
        ? { retryAfterSeconds: info.retryAfterSeconds }
        : {}),
    },
    httpStatus,
  );
}
