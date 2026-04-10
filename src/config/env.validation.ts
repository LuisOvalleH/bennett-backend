import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  APP_VERSION: Joi.string().optional(),
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().port().default(3000),
  API_PREFIX: Joi.string().default('api'),
  FRONTEND_URL: Joi.string().required(),
  SWAGGER_ENABLED: Joi.boolean().truthy('true').truthy('1').falsy('false').falsy('0').default(true),
  DATABASE_URL: Joi.string().uri({ scheme: ['postgresql', 'postgres'] }).required(),
  DIRECT_URL: Joi.string().uri({ scheme: ['postgresql', 'postgres'] }).optional(),
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_TTL: Joi.string().required(),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_TTL: Joi.string().required(),
  AUTH_RATE_LIMIT_WINDOW_MS: Joi.number().integer().min(1000).default(60000),
  AUTH_LOGIN_RATE_LIMIT_MAX: Joi.number().integer().min(1).default(10),
  AUTH_REFRESH_RATE_LIMIT_MAX: Joi.number().integer().min(1).default(20),
  GLOBAL_RATE_LIMIT_WINDOW_MS: Joi.number().integer().min(1000).default(60000),
  GLOBAL_RATE_LIMIT_MAX: Joi.number().integer().min(10).default(120),
  GLOBAL_RATE_LIMIT_AUTHENTICATED_MAX: Joi.number().integer().min(10).default(240),
  SWAGGER_PATH: Joi.string().default('docs'),
});
