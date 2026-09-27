import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { randomBytes } from 'crypto';

const CODE_TTL_MS = 60 * 1000; // a login code is valid for 60 seconds

interface PendingLogin {
  jwt: string;
  expiresAt: number;
}

/**
 * One-time login codes.
 *
 * After GitHub login, the backend redirects to the frontend with a random,
 * single-use, 60-second CODE instead of the real JWT. The frontend exchanges
 * the code for the JWT via POST /auth/exchange.
 *
 * Why: a JWT in the URL ends up in browser history, server/proxy logs and
 * Referer headers. A code that expires in 60s and works once is useless there.
 */
@Injectable()
export class AuthCodeStore implements OnModuleDestroy {
  private readonly codes = new Map<string, PendingLogin>();
  private readonly timer: NodeJS.Timeout;

  constructor() {
    this.timer = setInterval(() => this.purgeExpired(), CODE_TTL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /** Stores the JWT and returns a one-time code for it. */
  issue(jwt: string): string {
    const code = randomBytes(32).toString('hex');
    this.codes.set(code, { jwt, expiresAt: Date.now() + CODE_TTL_MS });
    return code;
  }

  /** Returns the JWT once, then forgets the code. Null if unknown/expired/used. */
  consume(code: string): string | null {
    const pending = this.codes.get(code);
    if (!pending) return null;

    this.codes.delete(code); // single use
    return pending.expiresAt >= Date.now() ? pending.jwt : null;
  }

  private purgeExpired(): void {
    const now = Date.now();
    for (const [code, pending] of this.codes.entries()) {
      if (pending.expiresAt < now) this.codes.delete(code);
    }
  }
}
