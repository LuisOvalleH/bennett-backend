# QA Funcional Por Rol

Checklist funcional recomendado para validar Bennett antes del piloto y durante la puesta en marcha.

## Objetivo

Validar que cada rol pueda completar sus tareas reales sin errores criticos, sin ambiguedad operativa y respetando las reglas de negocio del colegio.

## Criterios de severidad

- `Bloqueante`: impide operar el flujo o compromete datos.
- `Alta`: el flujo funciona parcialmente, pero con riesgo operativo o de negocio.
- `Media`: afecta experiencia, claridad o consistencia, pero permite continuar.
- `Baja`: detalle visual, texto o ajuste menor sin impacto funcional fuerte.

## Evidencia recomendada

Para cada caso probado registrar:

- fecha y hora
- rol probado
- ambiente
- usuario usado
- resultado esperado
- resultado obtenido
- evidencia visual o URL
- severidad si hubo hallazgo

## Precondiciones Generales

Antes de iniciar QA funcional deben existir:

- proyecto Supabase exclusivo para Bennett
- backend y frontend desplegados o corriendo localmente
- un `SchoolYear` activo
- grados por area:
  - `Preprimaria`
  - `Primaria`
  - `Basico`
- al menos una seccion por grado a validar
- materias creadas
- docentes creados
- asignaciones docente-materia-seccion activas
- horarios cargados
- al menos 3 alumnos por seccion piloto
- encargados vinculados
- por lo menos un portal de padre activo

## Datos Minimos Recomendados

Para una validacion representativa:

- 1 admin real del colegio
- 2 docentes
- 2 padres con portal
- 6 alumnos:
  - 2 en preprimaria
  - 2 en primaria
  - 2 en basico
- 1 seccion por area
- 2 materias por seccion
- 1 horario por materia

## QA Admin

### Acceso y seguridad

- `ADMIN-01`: login correcto con credenciales validas.
- `ADMIN-02`: rechazo con credenciales invalidas.
- `ADMIN-03`: `/auth/me` devuelve perfil y rol correcto.
- `ADMIN-04`: logout invalida refresh token.

### Estructura academica

- `ADMIN-10`: crear ano escolar.
- `ADMIN-11`: activar ano escolar y confirmar que no existan dos activos.
- `ADMIN-12`: crear grado con area academica correcta.
- `ADMIN-13`: editar grado.
- `ADMIN-14`: desactivar grado sin borrar historial.
- `ADMIN-15`: crear seccion ligada a grado y ano valido.
- `ADMIN-16`: editar seccion.
- `ADMIN-17`: crear materia.
- `ADMIN-18`: editar o desactivar materia.
- `ADMIN-19`: crear asignacion docente-materia-seccion.
- `ADMIN-20`: impedir asignaciones inconsistentes o duplicadas.

### Personas y relaciones

- `ADMIN-30`: crear docente.
- `ADMIN-31`: editar o desactivar docente.
- `ADMIN-32`: crear encargado sin portal.
- `ADMIN-33`: activar portal para encargado existente.
- `ADMIN-34`: impedir duplicado de portal para el mismo encargado.
- `ADMIN-35`: crear alumno con encargado principal.
- `ADMIN-36`: editar alumno.
- `ADMIN-37`: desactivar alumno sin perder historial.
- `ADMIN-38`: validar busqueda y filtros por area, grado, seccion y estado.

### Inscripcion

- `ADMIN-40`: inscribir alumno a ano escolar, grado y seccion validos.
- `ADMIN-41`: impedir dos inscripciones activas del mismo alumno en el mismo ano.
- `ADMIN-42`: marcar retiro o traslado sin borrar informacion academica.

### Operacion academica

- `ADMIN-50`: crear horario sin traslapar docente.
- `ADMIN-51`: crear horario sin traslapar seccion.
- `ADMIN-52`: editar horario.
- `ADMIN-53`: desactivar y reactivar horario permitido.
- `ADMIN-54`: cerrar unidad activa.
- `ADMIN-55`: confirmar snapshot oficial de boleta al cierre.
- `ADMIN-56`: generar boleta de unidad.
- `ADMIN-57`: generar boleta final.

### Importacion

- `ADMIN-60`: descargar plantilla CSV.
- `ADMIN-61`: cargar archivo valido.
- `ADMIN-62`: detectar filas con error sin romper filas validas.
- `ADMIN-63`: confirmar que Excel/CSV actua como medio de carga y no como fuente oficial.

## QA Docente

### Acceso y contexto

- `TEACHER-01`: login correcto.
- `TEACHER-02`: dashboard muestra solo cursos asignados.
- `TEACHER-03`: no puede acceder ni operar cursos ajenos.
- `TEACHER-04`: horario docente muestra bloques correctos.

### Asistencia

- `TEACHER-10`: abrir asistencia del dia para un curso asignado.
- `TEACHER-11`: marcar presentes, ausentes y tardias.
- `TEACHER-12`: impedir guardar lista incompleta.
- `TEACHER-13`: impedir alumnos duplicados en la misma sesion.
- `TEACHER-14`: actualizar asistencia del mismo dia sin duplicar sesion.
- `TEACHER-15`: resumen historico muestra datos claros de asistencia y no confunde al docente.

### Actividades y notas

- `TEACHER-20`: crear actividad en unidad abierta.
- `TEACHER-21`: impedir actividades que superen 100 puntos configurados en la unidad.
- `TEACHER-22`: cargar notas solo a alumnos inscritos.
- `TEACHER-23`: promedio de unidad se calcula correctamente.
- `TEACHER-24`: promedio final se calcula sobre las 4 unidades.
- `TEACHER-25`: resultado final respeta aprobacion minima de 60.
- `TEACHER-26`: impedir edicion normal en unidad cerrada.

### Comentarios

- `TEACHER-30`: crear comentario interno.
- `TEACHER-31`: crear comentario visible a padres.
- `TEACHER-32`: padre solo ve comentarios marcados visibles.

## QA Padre

### Acceso y vinculacion

- `PARENT-01`: login correcto con portal activo.
- `PARENT-02`: solo ve hijos vinculados.
- `PARENT-03`: no puede acceder datos de alumnos ajenos cambiando URL o ids.

### Portal

- `PARENT-10`: dashboard muestra resumen del hijo seleccionado.
- `PARENT-11`: selector de hijo actualiza correctamente notas, asistencia y comentarios.
- `PARENT-12`: horario del hijo coincide con la seccion inscrita.
- `PARENT-13`: boleta de unidad se genera correctamente.
- `PARENT-14`: boleta final se genera correctamente.
- `PARENT-15`: comentarios visibles aparecen y los internos no.

## Reglas de Negocio a Confirmar

Cada ronda de QA debe confirmar explicitamente:

- solo un ano escolar activo a la vez
- una sola inscripcion activa por alumno y ano
- docente solo opera sus cursos asignados
- padre solo consulta hijos vinculados
- no se registran notas o asistencia para alumnos fuera de la seccion
- no se elimina historial academico critico
- snapshots oficiales de boleta quedan conservados

## Criterio de Salida Para Piloto

El sistema puede pasar a piloto si:

- no existen hallazgos `Bloqueantes`
- no existen hallazgos `Alta` abiertos en auth, asistencia, notas, boletas o portal padres
- los 3 roles completan sus flujos principales
- los snapshots de boleta se generan sin error
- la importacion CSV fue validada con al menos un archivo real del colegio

## Criterio de Salida Para Produccion

El sistema puede pasar a 1.0 productivo si:

- piloto completado con usuarios reales del colegio
- hallazgos `Bloqueantes` y `Alta` cerrados
- responsables del colegio firman conformidad de:
  - administracion
  - coordinacion academica
  - direccion
