# Prisma Migrations

## Current status

As of `2026-04-10`, the migration history and the remote Supabase database were reconciled.

Verified with:

```powershell
npm.cmd run prisma:migrate:status
```

Expected result:

```text
Database schema is up to date!
```

## Important historical note

The migration `20260328043000_add_report_card_snapshots` had already been applied manually at the
database level before Prisma recorded it in `_prisma_migrations`. On `2026-04-10`, it was
reconciled with:

```powershell
npx.cmd prisma migrate resolve --applied 20260328043000_add_report_card_snapshots
```

This means the database now matches Prisma's migration history without resetting or recreating data.

## Safe workflow for future schema changes

### Local development

1. Update `prisma/schema.prisma`.
2. Create the migration locally:

```powershell
npm.cmd run prisma:migrate:dev -- --name your_change_name
```

3. Regenerate Prisma Client if needed:

```powershell
npm.cmd run prisma:generate
```

4. Run backend tests:

```powershell
npm.cmd run test
```

5. Build the backend:

```powershell
npm.cmd run build
```

### Production / Render / Supabase

Do not use `prisma migrate dev` against production.

Use:

```powershell
npm.cmd run prisma:migrate:deploy
```

Or, if a migration was applied manually for a controlled reason, reconcile it explicitly with
`prisma migrate resolve`.

## Rules for this project

- Never reset production to fix migration history.
- Never edit previously applied migration SQL lightly.
- Prefer additive migrations over destructive schema changes.
- For critical tables with academic history, preserve data and reconcile history safely.
- Always run `npm.cmd run prisma:migrate:status` before and after production migration work.
