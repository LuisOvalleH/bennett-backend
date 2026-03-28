import { registerAs } from '@nestjs/config';

export default registerAs('auth', () => ({
  accessTokenSecret: process.env.JWT_ACCESS_SECRET ?? '',
  accessTokenTtl: process.env.JWT_ACCESS_TTL ?? '15m',
  refreshTokenSecret: process.env.JWT_REFRESH_SECRET ?? '',
  refreshTokenTtl: process.env.JWT_REFRESH_TTL ?? '7d',
  rateLimitWindowMs: Number.parseInt(process.env.AUTH_RATE_LIMIT_WINDOW_MS ?? '60000', 10),
  loginRateLimitMax: Number.parseInt(process.env.AUTH_LOGIN_RATE_LIMIT_MAX ?? '10', 10),
  refreshRateLimitMax: Number.parseInt(process.env.AUTH_REFRESH_RATE_LIMIT_MAX ?? '20', 10),
}));
