import { Injectable } from '@nestjs/common';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

@Injectable()
export class AuthThrottleService {
  private readonly buckets = new Map<string, RateLimitBucket>();

  consume(key: string, maxRequests: number, windowMs: number) {
    const now = Date.now();
    const current = this.buckets.get(key);

    if (!current || current.resetAt <= now) {
      const next: RateLimitBucket = {
        count: 1,
        resetAt: now + windowMs,
      };
      this.buckets.set(key, next);

      return {
        allowed: true,
        remaining: Math.max(maxRequests - 1, 0),
        resetAt: next.resetAt,
      };
    }

    if (current.count >= maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        resetAt: current.resetAt,
      };
    }

    current.count += 1;
    this.buckets.set(key, current);

    return {
      allowed: true,
      remaining: Math.max(maxRequests - current.count, 0),
      resetAt: current.resetAt,
    };
  }
}
