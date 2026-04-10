# Colegio Bennett Backend

Backend profesional para el sistema escolar Colegio Bennett construido con NestJS, TypeScript, Prisma y Supabase Postgres.

## Stack

- NestJS
- TypeScript
- Prisma ORM
- Supabase Postgres
- JWT + refresh tokens
- Argon2
- class-validator + class-transformer
- Swagger / OpenAPI

## Dominios preparados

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

## Lo que ya incluye esta base

- Arquitectura modular limpia para API REST
- Configuración global con `ConfigModule`
- `ValidationPipe` global
- Swagger en `/docs`
- Health endpoints en `/api/health` y `/api/ready`
- Prefijo global `api`
- `PrismaService` reutilizable
- Autenticación base con login, refresh, logout y `/auth/me`
- RBAC con decorators y guards
- Auditoría base para acciones críticas
- Modelo Prisma inicial alineado con el frontend y las reglas de negocio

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

## Cierre Operativo

- Checklist de salida: [docs/GO_LIVE_CHECKLIST.md](C:/Users/luism/bennett-backend/docs/GO_LIVE_CHECKLIST.md)
- Estado actual del producto: [docs/PRODUCT_STATUS.md](C:/Users/luism/bennett-backend/docs/PRODUCT_STATUS.md)
- Despliegue: [docs/DEPLOYMENT.md](C:/Users/luism/bennett-backend/docs/DEPLOYMENT.md)
- Observabilidad: [docs/OBSERVABILITY.md](C:/Users/luism/bennett-backend/docs/OBSERVABILITY.md)
- Politica de soporte: [docs/SUPPORT_POLICY.md](C:/Users/luism/bennett-backend/docs/SUPPORT_POLICY.md)
- QA funcional por rol: [docs/ROLE_QA_CHECKLIST.md](C:/Users/luism/bennett-backend/docs/ROLE_QA_CHECKLIST.md)
- Piloto y aceptacion: [docs/UAT_SIGNOFF.md](C:/Users/luism/bennett-backend/docs/UAT_SIGNOFF.md)
- Manual admin: [docs/USER_GUIDE_ADMIN.md](C:/Users/luism/bennett-backend/docs/USER_GUIDE_ADMIN.md)
- Manual docente: [docs/USER_GUIDE_TEACHER.md](C:/Users/luism/bennett-backend/docs/USER_GUIDE_TEACHER.md)
- Manual padres: [docs/USER_GUIDE_PARENT.md](C:/Users/luism/bennett-backend/docs/USER_GUIDE_PARENT.md)
