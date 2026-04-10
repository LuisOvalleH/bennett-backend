import { registerAs } from '@nestjs/config';

const splitOrigins = (value: string | undefined): string[] =>
  value
    ?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean) ?? ['http://localhost:3001'];

const parseBoolean = (value: string | undefined, fallback: boolean) => {
  if (value === undefined) {
    return fallback;
  }

  return ['true', '1', 'yes', 'on'].includes(value.toLowerCase());
};

export default registerAs('app', () => ({
  version: process.env.APP_VERSION ?? process.env.npm_package_version ?? '0.1.0',
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number.parseInt(process.env.PORT ?? '3000', 10),
  apiPrefix: process.env.API_PREFIX ?? 'api',
  swaggerPath: process.env.SWAGGER_PATH ?? 'docs',
  swaggerEnabled: parseBoolean(
    process.env.SWAGGER_ENABLED,
    (process.env.NODE_ENV ?? 'development') !== 'production',
  ),
  frontendOrigins: splitOrigins(process.env.FRONTEND_URL),
  globalRateLimitWindowMs: Number.parseInt(
    process.env.GLOBAL_RATE_LIMIT_WINDOW_MS ?? '60000',
    10,
  ),
  globalRateLimitMax: Number.parseInt(process.env.GLOBAL_RATE_LIMIT_MAX ?? '120', 10),
  globalRateLimitAuthenticatedMax: Number.parseInt(
    process.env.GLOBAL_RATE_LIMIT_AUTHENTICATED_MAX ?? '240',
    10,
  ),
}));

