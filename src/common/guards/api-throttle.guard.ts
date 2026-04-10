import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

@Injectable()
export class ApiThrottleGuard implements CanActivate {
  private static readonly buckets = new Map<string, RateLimitBucket>();

  constructor(
    private readonly reflector: Reflector,
    private readonly configService: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: { sub?: string } }>();
    const actorIp =
      (request.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ??
      request.ip ??
      'unknown';
    const actorKey = request.user?.sub ? `user:${request.user.sub}` : `ip:${actorIp}`;
    const maxRequests = request.user?.sub
      ? this.configService.get<number>('app.globalRateLimitAuthenticatedMax', 240)
      : this.configService.get<number>('app.globalRateLimitMax', 120);
    const windowMs = this.configService.get<number>('app.globalRateLimitWindowMs', 60000);
    const routeKey = `${request.method}:${request.route?.path ?? request.path}`;
    const result = this.consume(`${routeKey}:${actorKey}`, maxRequests, windowMs);

    if (!result.allowed) {
      throw new HttpException(
        'Too many requests. Please wait a moment and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }

  private consume(key: string, maxRequests: number, windowMs: number) {
    const now = Date.now();
    const current = ApiThrottleGuard.buckets.get(key);

    if (!current || current.resetAt <= now) {
      const next: RateLimitBucket = {
        count: 1,
        resetAt: now + windowMs,
      };
      ApiThrottleGuard.buckets.set(key, next);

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
    ApiThrottleGuard.buckets.set(key, current);

    return {
      allowed: true,
      remaining: Math.max(maxRequests - current.count, 0),
      resetAt: current.resetAt,
    };
  }
}
