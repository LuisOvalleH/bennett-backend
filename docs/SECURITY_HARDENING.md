# Security Hardening

## Applied on 2026-04-10

The backend was hardened with the following production-oriented controls:

- Swagger is now controlled by `SWAGGER_ENABLED` and is disabled by default in production unless explicitly enabled.
- JWT validation now re-checks the current user status in the database. A deactivated or suspended user cannot continue using an older access token.
- A global API throttle guard was added for non-public routes.
- CORS is now validated against explicit frontend origins instead of trusting arbitrary values.
- `x-powered-by` is disabled.
- HTTP exception responses are normalized to avoid leaking overly verbose payloads.
- Prisma error responses are now mapped to safer, user-facing messages.

## New environment variables

```env
SWAGGER_ENABLED=true
GLOBAL_RATE_LIMIT_WINDOW_MS=60000
GLOBAL_RATE_LIMIT_MAX=120
GLOBAL_RATE_LIMIT_AUTHENTICATED_MAX=240
```

## Production recommendation

For public production environments:

```env
NODE_ENV=production
SWAGGER_ENABLED=false
```

Keep Swagger enabled only in controlled environments or behind internal access rules.
