# Go-Live Checklist

Checklist recomendado para dejar Bennett en produccion de forma ordenada.

## 1. Infraestructura

- Confirmar dominio principal del colegio y subdominios:
  - `api.colegio...`
  - `app.colegio...`
- Configurar DNS y SSL.
- Definir hosting de frontend y backend.
- Confirmar acceso productivo a Supabase y politicas de backup.
- Confirmar `FRONTEND_URL` productivo en backend.

## 2. Seguridad

- Reemplazar secretos JWT temporales por valores largos y unicos.
- Confirmar variables:
  - `JWT_ACCESS_SECRET`
  - `JWT_REFRESH_SECRET`
  - `AUTH_RATE_LIMIT_WINDOW_MS`
  - `AUTH_LOGIN_RATE_LIMIT_MAX`
  - `AUTH_REFRESH_RATE_LIMIT_MAX`
- Validar CORS solo contra dominios reales del frontend.
- Confirmar que Swagger quede protegido o deshabilitado en produccion si el colegio lo requiere.
- Crear cuenta admin real y remover credenciales de semilla temporales.

## 3. Base de datos

- Verificar que el proyecto Supabase sea exclusivo para Bennett.
- Aplicar migraciones pendientes antes de abrir el sistema al colegio.
- Ejecutar `prisma generate`.
- Confirmar tablas de snapshots de boletas y catalogos academicos.
- Realizar prueba de restauracion basica desde backup.

## 4. Datos iniciales

- Crear año escolar activo correcto.
- Crear grados por area:
  - Preprimaria
  - Primaria
  - Basico
- Crear secciones por grado.
- Crear materias.
- Crear docentes.
- Crear asignaciones docente-materia-seccion.
- Crear horarios.
- Cargar alumnos y encargados.
- Activar portal solo a encargados autorizados.

## 5. Validacion funcional

- Probar login admin, docente y padre.
- Probar refresh token y logout.
- Probar alta y desactivacion de alumnos, docentes, padres, materias, secciones y asignaciones.
- Probar asistencia diaria real desde docente.
- Probar actividades y calificaciones por unidad.
- Probar comentarios visibles para padres.
- Probar boleta por unidad y boleta final.
- Probar cierre de unidad y generacion automatica de snapshots oficiales.
- Probar importacion CSV con filas validas y filas con error.

## 6. Operacion

- Definir responsable interno del colegio para administracion del sistema.
- Dar capacitacion inicial a:
  - Secretaria / administracion
  - Docentes
  - Padres piloto si aplica
- Definir canal de soporte.
- Definir ventana de mantenimiento y protocolo de incidentes.

## 7. Observaciones tecnicas

- El historial academico no debe borrarse.
- Si un alumno se retira o traslada, debe quedar inactivo o con estado academico historico, no eliminado.
- Las boletas oficiales deben conservarse como snapshots.
- El flujo de importacion debe tratar el Excel como medio de carga, no como fuente oficial de verdad.
