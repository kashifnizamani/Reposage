import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

/** Bounds public scan/AI request bursts; database job admission also bounds work across instances. */
@Injectable()
export class RequestQuotaGuard implements CanActivate {
  private readonly buckets = new Map<
    string,
    { count: number; until: number }
  >();
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const now = Date.now();
    for (const [key, bucket] of this.buckets)
      if (bucket.until <= now) this.buckets.delete(key);
    const key = `${req.user?.id ?? req.ip}:${req.route?.path ?? req.path}`;
    const bucket = this.buckets.get(key) ?? { count: 0, until: now + 60_000 };
    this.buckets.set(key, bucket);
    const limit = req.user ? 10 : 3;
    if (++bucket.count > limit) {
      const response = context.switchToHttp().getResponse();
      response.setHeader('Retry-After', Math.ceil((bucket.until - now) / 1000));
      throw new HttpException(
        'Too many requests. Please wait a minute.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
