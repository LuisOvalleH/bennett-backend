# UAT y Piloto Controlado

Documento base para ejecutar el piloto del colegio y formalizar la aceptacion del sistema.

## Alcance del Piloto

El piloto debe cubrir:

- acceso admin, docente y padre
- gestion academica base
- asistencia diaria
- actividades y calificaciones por unidad
- comentarios docentes
- horario
- boletas por unidad y final
- importacion CSV

## Duracion Recomendada

- preparacion tecnica: `2 a 3 dias`
- carga de datos iniciales: `1 a 3 dias`
- piloto funcional: `1 unidad academica` o minimo `2 semanas`

## Participantes Recomendados

- 1 responsable de administracion / secretaria
- 1 coordinador academico o direccion
- 2 docentes piloto
- 2 a 5 padres piloto
- responsable tecnico del proyecto

## Flujo del Piloto

### Fase 1. Preparacion

- cargar datos reales del grupo piloto
- validar accesos
- validar horarios
- validar asignaciones docente-materia-seccion

### Fase 2. Operacion controlada

- docente toma asistencia diaria
- docente registra actividades y notas
- docente genera comentarios cuando aplique
- padres consultan portal y boletas
- administracion valida cierres de unidad y reportes

### Fase 3. Evaluacion

- registrar hallazgos
- clasificar severidad
- corregir bloqueantes y altas
- repetir pruebas criticas

## Registro de Hallazgos

Usar una tabla con estas columnas:

- ID
- fecha
- rol
- modulo
- descripcion
- severidad
- reproducible
- evidencia
- responsable
- estado

## Matriz de Aceptacion

| Area | Responsable colegio | Criterio | Estado |
| --- | --- | --- | --- |
| Acceso y seguridad | Direccion / Admin | Los 3 roles ingresan y ven solo lo que corresponde | Pendiente |
| Operacion docente | Coordinacion | Asistencia, notas y comentarios funcionan sin confusion | Pendiente |
| Portal padres | Direccion / Padres piloto | Padres consultan informacion correcta de sus hijos | Pendiente |
| Reportes | Administracion | Boletas de unidad y final se generan correctamente | Pendiente |
| Datos | Secretaria | Alumnos, encargados e inscripciones estan correctos | Pendiente |

## Formato de Conformidad

### Observaciones finales

- fortalezas detectadas:
- hallazgos pendientes no bloqueantes:
- decisiones acordadas para fase siguiente:

### Aprobacion

Con esta firma se deja constancia de que el sistema fue validado en entorno controlado y es apto para puesta en marcha segun el alcance acordado.

- nombre:
- cargo:
- fecha:
- firma:

## Criterio de Aceptacion Final

Se recomienda emitir conformidad cuando:

- el checklist de `docs/ROLE_QA_CHECKLIST.md` este completado
- el checklist de `docs/GO_LIVE_CHECKLIST.md` no tenga bloqueantes abiertos
- el colegio haya probado con datos reales
- administracion y direccion acepten por escrito la salida a operacion
