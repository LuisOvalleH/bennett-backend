# Deployment Guide

## Objective

This document defines the safest current deployment path for Bennett Backend in pilot and early production environments.

## Supported environments

- Local development
- Render web service for backend runtime
- Supabase Postgres for primary database

## Required environment variables

The backend must have these values configured before startup:

- `NODE_ENV`
- `API_PREFIX`
- `FRONTEND_URL`
- `DATABASE_URL`
- `DIRECT_URL`
- `JWT_ACCESS_SECRET`
- `JWT_ACCESS_TTL`
- `JWT_REFRESH_SECRET`
- `JWT_REFRESH_TTL`
- `AUTH_RATE_LIMIT_WINDOW_MS`
- `AUTH_LOGIN_RATE_LIMIT_MAX`
- `AUTH_REFRESH_RATE_LIMIT_MAX`
- `GLOBAL_RATE_LIMIT_WINDOW_MS`
- `GLOBAL_RATE_LIMIT_MAX`
- `GLOBAL_RATE_LIMIT_AUTHENTICATED_MAX`
- `SWAGGER_ENABLED`
- `SWAGGER_PATH`

## Render baseline configuration

- Runtime: `Node`
- Build command: `npm install --include=dev && npm run prisma:generate && npm run build`
- Start command: `npm run start:prod`

## Deployment checklist

1. Confirm all CI checks pass.
2. Confirm `npm run test`, `npm run test:e2e` and `npm run build` pass locally.
3. Confirm Prisma migration status is clean with `npm run prisma:migrate:status`.
4. Confirm Render environment variables match the target frontend URL exactly, with no trailing slash mismatch in `FRONTEND_URL`.
5. Deploy backend.
6. Validate:
   - `GET /api`
   - `GET /api/health`
   - `GET /api/ready`
   - login
   - refresh
   - `/auth/me`

## Database changes

- Prefer `prisma migrate dev` only in local development.
- Prefer controlled SQL review for any sensitive production data changes.
- Before applying new schema work to the live database, review `docs/MIGRATIONS.md`.

## Rollback principle

If a release breaks a critical school flow:

1. stop rollout
2. rollback backend to the last healthy deployment
3. confirm `/api/ready` returns `ready`
4. re-test login and one role-based flow before re-opening usage

## Pilot recommendation

For pilot operation:

- keep Swagger disabled in public production unless temporarily needed
- keep one administrator account reserved for support
- record every incident in the UAT checklist during pilot week
