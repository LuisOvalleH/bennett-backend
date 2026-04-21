# Bennett School Backend

Backend API for a school management platform built with NestJS, TypeScript, Prisma, JWT authentication, RBAC, audit logging, and Supabase Postgres.

## Stack

- NestJS
- TypeScript
- Prisma ORM
- Supabase Postgres
- JWT + refresh tokens
- Argon2
- class-validator + class-transformer
- Swagger / OpenAPI

## Prepared Domains

- `auth`
- `users`
- `roles`
- `students`
- `parents`
- `teachers`
- `school-years`
- `grades`
- `sections`
- `subjects`
- `assignments`
- `activities`
- `grade-records`
- `attendance`
- `comments`
- `calendar`
- `audit`

## Current Capabilities

- Modular REST API architecture
- Global configuration with `ConfigModule`
- `ValidationPipe` global
- Swagger documentation at `/docs`
- Health endpoints at `/api/health` and `/api/ready`
- Global `api` prefix
- Reusable `PrismaService`
- Auth flow with login, refresh, logout, and `/auth/me`
- RBAC with decorators and guards
- Audit logging for critical actions
- Initial Prisma model aligned with school management workflows

## Variables de entorno

Copie `.env.example` a `.env` y complete:

- `DATABASE_URL`
- `DIRECT_URL`
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `FRONTEND_URL`

Opcionales útiles:

- `PORT`
- `API_PREFIX`
- `JWT_ACCESS_TTL`
- `JWT_REFRESH_TTL`
- `AUTH_RATE_LIMIT_WINDOW_MS`
- `AUTH_LOGIN_RATE_LIMIT_MAX`
- `AUTH_REFRESH_RATE_LIMIT_MAX`
- `SWAGGER_PATH`
- `SEED_ADMIN_EMAIL`
- `SEED_ADMIN_PASSWORD`
- `SEED_ADMIN_FIRST_NAME`
- `SEED_ADMIN_LAST_NAME`

## Instalación

```bash
npm install
```

En PowerShell de Windows puede ser más estable usar:

```powershell
npm.cmd install
```

## Supabase

En Supabase use la cadena de conexion PostgreSQL, no el URL del proyecto web.

Busque una opcion como:

- `Connect`
- `ORMs`
- `Prisma` o `Connection string`

Copie la URI PostgreSQL y coloquela en `DATABASE_URL`.

## Prisma

Generar cliente:

```bash
npm run prisma:generate
```

Crear migración local:

```bash
npm run prisma:migrate:dev -- --name init
```

Aplicar migraciones en despliegue:

```bash
npm run prisma:migrate:deploy
```

Abrir Prisma Studio:

```bash
npm run prisma:studio
```

Sembrar usuario administrador inicial:

```bash
npm run prisma:seed:admin
```

## Desarrollo

```bash
npm run start:dev
```

La API quedará disponible en:

- `http://localhost:3000/api`
- `http://localhost:3000/docs`

Para este frontend Vite, el origen local esperado normalmente es:

- `http://localhost:8080`

## Calidad y verificación

Pruebas unitarias e integración:

```bash
npm run test
```

Pruebas e2e:

```bash
npm run test:e2e
```

Verificar estado de migraciones:

```bash
npm run prisma:migrate:status
```

## Notas de diseño

- La autenticación principal vive en NestJS, no en Supabase Auth.
- Supabase se usa como Postgres administrado y podrá usarse después para Storage.
- El esquema usa UUIDs, timestamps consistentes y desactivación en lugar de borrado físico para entidades sensibles.
- Algunas reglas de negocio como “solo un año escolar activo” y validaciones cruzadas de inscripción deben reforzarse en servicios de dominio y, donde convenga, con migraciones SQL específicas.

## Operational Docs

- Go-live checklist: [docs/GO_LIVE_CHECKLIST.md](docs/GO_LIVE_CHECKLIST.md)
- Product status: [docs/PRODUCT_STATUS.md](docs/PRODUCT_STATUS.md)
- Deployment: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- Observability: [docs/OBSERVABILITY.md](docs/OBSERVABILITY.md)
- Support policy: [docs/SUPPORT_POLICY.md](docs/SUPPORT_POLICY.md)
- Role QA checklist: [docs/ROLE_QA_CHECKLIST.md](docs/ROLE_QA_CHECKLIST.md)
- UAT signoff: [docs/UAT_SIGNOFF.md](docs/UAT_SIGNOFF.md)
- Admin guide: [docs/USER_GUIDE_ADMIN.md](docs/USER_GUIDE_ADMIN.md)
- Teacher guide: [docs/USER_GUIDE_TEACHER.md](docs/USER_GUIDE_TEACHER.md)
- Parent guide: [docs/USER_GUIDE_PARENT.md](docs/USER_GUIDE_PARENT.md)
