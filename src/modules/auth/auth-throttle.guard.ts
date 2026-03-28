import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { AuthThrottleService } from './auth-throttle.service';

@Injectable()
export class AuthThrottleGuard implements CanActivate {
  constructor(
    private readonly configService: ConfigService,
    private readonly authThrottleService: AuthThrottleService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const path = request.route?.path ?? request.path;
    const actorIp =
      (request.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ??
      request.ip ??
      'unknown';
    const windowMs = this.configService.get<number>('auth.rateLimitWindowMs', 60000);
    const maxRequests = path.includes('refresh')
      ? this.configService.get<number>('auth.refreshRateLimitMax', 20)
      : this.configService.get<number>('auth.loginRateLimitMax', 10);
    const key = `${path}:${actorIp}`;
    const result = this.authThrottleService.consume(key, maxRequests, windowMs);

    if (!result.allowed) {
      throw new HttpException(
        'Too many authentication attempts. Please wait a moment and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
