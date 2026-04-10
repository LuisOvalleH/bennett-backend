# Observability Guide

## Current observability baseline

The backend already exposes:

- `GET /api/health`
- `GET /api/ready`
- structured request completion logs with:
  - request id
  - method
  - path
  - status code
  - duration
  - actor when available

## Endpoint intent

- `/api/health`
  - liveness only
  - answers whether the process is running

- `/api/ready`
  - readiness only
  - answers whether the API is ready to serve traffic
  - validates database connectivity
  - returns `503` when degraded

## What to monitor in pilot

- startup failures
- repeated `401` and `429` responses
- readiness degradation
- slow requests over 1500 ms
- unexpected spikes in `500` responses

## Minimum operational review

At least once per day during pilot:

1. check Render runtime logs
2. confirm `/api/ready` is healthy
3. confirm recent login requests are succeeding
4. confirm no repeated Prisma connectivity errors exist

## Recommended next step after pilot

If the colegio approves rollout, the next production-strength improvement should be log shipping or external alerting so the service does not depend on manual Render log review.
