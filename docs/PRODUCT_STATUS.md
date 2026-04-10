# Product Status

Estado funcional actual del sistema Bennett al cierre de esta fase.

## Modulos funcionales

- Autenticacion propia con NestJS
- Roles:
  - `ADMIN`
  - `TEACHER`
  - `PARENT`
- Gestion administrativa:
  - alumnos
  - encargados
  - docentes
  - grados
  - secciones
  - materias
  - asignaciones
  - horarios
- Portal docente:
  - cursos
  - asistencia
  - actividades
  - calificaciones
  - comentarios
  - horario
- Portal padre:
  - hijos vinculados
  - notas
  - asistencia
  - comentarios
  - horario
- Reportes:
  - boleta por unidad
  - boleta final
  - snapshots oficiales
- Importacion:
  - carga masiva de alumnos por CSV
- Auditoria base en acciones criticas

## Reglas de negocio implementadas

- Solo un año escolar activo a la vez.
- Un alumno solo puede tener una inscripcion por año escolar.
- El docente solo trabaja sobre cursos asignados.
- El padre solo ve alumnos vinculados a su perfil.
- No se registran notas ni asistencia a alumnos fuera de la seccion correspondiente.
- Las boletas oficiales se conservan por snapshot.
- Las entidades sensibles se desactivan; no se elimina historial academico.

## Pendientes para 1.0 productivo

- Despliegue definitivo con dominio y SSL.
- Politica formal de backups y monitoreo.
- Ejecucion del piloto y QA funcional con datos reales del colegio.
- Soporte opcional para `.xlsx` ademas de CSV.
- Limpieza futura del historial de migraciones Prisma si se quiere dejar totalmente normalizado.

## Calidad y validacion

- Tests backend criticos implementados y pasando.
- Tests e2e publicos y de auth implementados y pasando.
- Historial de migraciones Prisma reconciliado con la base real.
- Hardening base de seguridad y produccion aplicado.
- Endpoints de salud y readiness disponibles para monitoreo.
- Pipeline CI base disponible en `.github/workflows/backend-ci.yml`.
- Checklist funcional por rol disponible en `docs/ROLE_QA_CHECKLIST.md`.
- Formato de piloto y aceptacion disponible en `docs/UAT_SIGNOFF.md`.
- Guias operativas y de usuario disponibles en `docs/`.

## Decision recomendada

Con el estado actual, el sistema ya es apto para:

- demo comercial seria
- piloto controlado con el colegio
- carga inicial de datos
- puesta en marcha supervisada

Antes de llamarlo version 1.0 de produccion abierta, se recomienda cerrar el checklist de `docs/GO_LIVE_CHECKLIST.md`.
