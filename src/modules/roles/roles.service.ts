import { Injectable } from '@nestjs/common';
import { Role } from '../../common/enums/role.enum';

@Injectable()
export class RolesService {
  findAll(): Array<{ name: Role; description: string }> {
    return [
      {
        name: Role.ADMIN,
        description: 'Administrador o secretaría con control operativo del sistema escolar.',
      },
      {
        name: Role.TEACHER,
        description: 'Docente con acceso a cursos, asistencia, actividades, notas y comentarios asignados.',
      },
      {
        name: Role.PARENT,
        description: 'Padre de familia con acceso únicamente a los alumnos vinculados.',
      },
    ];
  }
}

