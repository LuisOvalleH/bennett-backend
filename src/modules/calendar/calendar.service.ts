import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Weekday } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ParentsService } from '../parents/parents.service';
import { TeachersService } from '../teachers/teachers.service';
import { CreateClassScheduleDto } from './dto/create-class-schedule.dto';
import { ClassScheduleQueryDto } from './dto/class-schedule-query.dto';
import { UpdateClassScheduleDto } from './dto/update-class-schedule.dto';

@Injectable()
export class CalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly teachersService: TeachersService,
    private readonly parentsService: ParentsService,
  ) {}

  async createClassSchedule(dto: CreateClassScheduleDto, actorId?: string, ipAddress?: string) {
    const assignment = await this.prisma.teacherSubjectAssignment.findUnique({
      where: {
        id: dto.assignmentId,
      },
      include: {
        teacher: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
              },
            },
          },
        },
        subject: true,
        schoolYear: true,
        section: {
          include: {
            grade: true,
          },
        },
      },
    });

    if (!assignment || !assignment.isActive) {
      throw new NotFoundException('Academic assignment not found or inactive.');
    }

    const startTime = this.parseTime(dto.startTime);
    const endTime = this.parseTime(dto.endTime);

    if (startTime >= endTime) {
      throw new BadRequestException('The end time must be after the start time.');
    }

    const conflictingSchedule = await this.prisma.classSchedule.findFirst({
      where: {
        dayOfWeek: dto.dayOfWeek,
        isActive: true,
        startTime: {
          lt: endTime,
        },
        endTime: {
          gt: startTime,
        },
        OR: [
          {
            assignment: {
              sectionId: assignment.sectionId,
              schoolYearId: assignment.schoolYearId,
            },
          },
          {
            assignment: {
              teacherId: assignment.teacherId,
              schoolYearId: assignment.schoolYearId,
            },
          },
        ],
      },
    });

    if (conflictingSchedule) {
      throw new ConflictException(
        'This schedule overlaps with another class for the same teacher or section.',
      );
    }

    try {
      const created = await this.prisma.classSchedule.create({
        data: {
          assignmentId: dto.assignmentId,
          dayOfWeek: dto.dayOfWeek,
          startTime,
          endTime,
          room: dto.room?.trim(),
          isActive: dto.isActive ?? true,
        },
        include: this.scheduleInclude,
      });

      await this.auditService.logAction({
        userId: actorId,
        action: 'CLASS_SCHEDULE_CREATED',
        entity: 'ClassSchedule',
        entityId: created.id,
        newValues: JSON.stringify({
          assignmentId: created.assignment.id,
          dayOfWeek: created.dayOfWeek,
          startTime: this.formatTime(created.startTime),
          endTime: this.formatTime(created.endTime),
          room: created.room,
        }),
        ipAddress,
      });

      return this.serializeSchedule(created);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('This exact schedule already exists for the selected assignment.');
      }

      throw error;
    }
  }

  async listAdminSchedules(query: ClassScheduleQueryDto) {
    const schedules = await this.prisma.classSchedule.findMany({
      where: {
        assignment: {
          schoolYearId: query.schoolYearId,
          sectionId: query.sectionId,
          ...(query.includeInactive ? {} : { isActive: true }),
        },
        ...(query.includeInactive ? {} : { isActive: true }),
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      include: this.scheduleInclude,
    });

    return schedules.map((schedule) => this.serializeSchedule(schedule));
  }

  async updateClassSchedule(
    scheduleId: string,
    dto: UpdateClassScheduleDto,
    actorId?: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.classSchedule.findUnique({
      where: {
        id: scheduleId,
      },
      include: this.scheduleInclude,
    });

    if (!existing) {
      throw new NotFoundException('Schedule not found.');
    }

    const assignmentId = dto.assignmentId ?? existing.assignment.id;
    const assignment = await this.prisma.teacherSubjectAssignment.findUnique({
      where: {
        id: assignmentId,
      },
      include: {
        teacher: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
              },
            },
          },
        },
        subject: true,
        schoolYear: true,
        section: {
          include: {
            grade: true,
          },
        },
      },
    });

    if (!assignment || !assignment.isActive) {
      throw new NotFoundException('Academic assignment not found or inactive.');
    }

    const startTime = dto.startTime ? this.parseTime(dto.startTime) : existing.startTime;
    const endTime = dto.endTime ? this.parseTime(dto.endTime) : existing.endTime;

    if (startTime >= endTime) {
      throw new BadRequestException('The end time must be after the start time.');
    }

    const dayOfWeek = dto.dayOfWeek ?? existing.dayOfWeek;
    const conflictingSchedule = await this.prisma.classSchedule.findFirst({
      where: {
        id: {
          not: scheduleId,
        },
        dayOfWeek,
        isActive: true,
        startTime: {
          lt: endTime,
        },
        endTime: {
          gt: startTime,
        },
        OR: [
          {
            assignment: {
              sectionId: assignment.sectionId,
              schoolYearId: assignment.schoolYearId,
            },
          },
          {
            assignment: {
              teacherId: assignment.teacherId,
              schoolYearId: assignment.schoolYearId,
            },
          },
        ],
      },
    });

    if (conflictingSchedule) {
      throw new ConflictException(
        'This schedule overlaps with another class for the same teacher or section.',
      );
    }

    try {
      const updated = await this.prisma.classSchedule.update({
        where: {
          id: scheduleId,
        },
        data: {
          assignmentId: dto.assignmentId,
          dayOfWeek: dto.dayOfWeek,
          startTime: dto.startTime ? startTime : undefined,
          endTime: dto.endTime ? endTime : undefined,
          room: dto.room === undefined ? undefined : dto.room?.trim() || null,
          isActive: dto.isActive,
        },
        include: this.scheduleInclude,
      });

      await this.auditService.logAction({
        userId: actorId,
        action: 'CLASS_SCHEDULE_UPDATED',
        entity: 'ClassSchedule',
        entityId: updated.id,
        oldValues: JSON.stringify({
          assignmentId: existing.assignment.id,
          dayOfWeek: existing.dayOfWeek,
          startTime: this.formatTime(existing.startTime),
          endTime: this.formatTime(existing.endTime),
          room: existing.room,
          isActive: existing.isActive,
        }),
        newValues: JSON.stringify({
          assignmentId: updated.assignment.id,
          dayOfWeek: updated.dayOfWeek,
          startTime: this.formatTime(updated.startTime),
          endTime: this.formatTime(updated.endTime),
          room: updated.room,
          isActive: updated.isActive,
        }),
        ipAddress,
      });

      return this.serializeSchedule(updated);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('This exact schedule already exists for the selected assignment.');
      }

      throw error;
    }
  }

  async updateScheduleStatus(
    scheduleId: string,
    isActive: boolean,
    actorId?: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.classSchedule.findUnique({
      where: {
        id: scheduleId,
      },
      select: {
        id: true,
        isActive: true,
        assignment: {
          select: {
            isActive: true,
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Schedule not found.');
    }

    if (isActive && !existing.assignment.isActive) {
      throw new ConflictException(
        'This schedule cannot be reactivated because its academic assignment is inactive.',
      );
    }

    const updated = await this.prisma.classSchedule.update({
      where: {
        id: scheduleId,
      },
      data: {
        isActive,
      },
      include: this.scheduleInclude,
    });

    await this.auditService.logAction({
      userId: actorId,
      action: isActive ? 'CLASS_SCHEDULE_REACTIVATED' : 'CLASS_SCHEDULE_DEACTIVATED',
      entity: 'ClassSchedule',
      entityId: updated.id,
      oldValues: JSON.stringify({
        isActive: existing.isActive,
      }),
      newValues: JSON.stringify({
        isActive: updated.isActive,
      }),
      ipAddress,
    });

    return this.serializeSchedule(updated);
  }

  async getTeacherSchedule(userId: string) {
    const teacher = await this.teachersService.findCurrentTeacherOrThrow(userId);
    const schedules = await this.prisma.classSchedule.findMany({
      where: {
        isActive: true,
        assignment: {
          teacherId: teacher.id,
          isActive: true,
          schoolYear: {
            isActive: true,
          },
        },
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      include: this.scheduleInclude,
    });

    return {
      teacher: {
        id: teacher.id,
        employeeCode: teacher.employeeCode,
        fullName: `${teacher.user.firstName} ${teacher.user.lastName}`.trim(),
      },
      entries: schedules.map((schedule) => this.serializeSchedule(schedule)),
    };
  }

  async getParentSchedule(userId: string) {
    const parent = await this.parentsService.findCurrentParentOrThrow(userId);
    const students = parent.studentLinks
      .map((link) => {
        const activeEnrollment = link.student.enrollments[0];

        if (!activeEnrollment) {
          return null;
        }

        return {
          id: link.student.id,
          code: link.student.code,
          fullName: `${link.student.firstName} ${link.student.lastName}`.trim(),
          relationship: link.relationship,
          enrollment: activeEnrollment,
        };
      })
      .filter((student): student is NonNullable<typeof student> => !!student);

    const sectionIds = [...new Set(students.map((student) => student.enrollment.sectionId))];

    if (sectionIds.length === 0) {
      return {
        parent: {
          id: parent.id,
          fullName: `${parent.user?.firstName ?? parent.firstName} ${parent.user?.lastName ?? parent.lastName}`.trim(),
        },
        students: [],
      };
    }

    const schedules = await this.prisma.classSchedule.findMany({
      where: {
        isActive: true,
        assignment: {
          sectionId: {
            in: sectionIds,
          },
          isActive: true,
          schoolYear: {
            isActive: true,
          },
        },
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      include: this.scheduleInclude,
    });

    return {
      parent: {
        id: parent.id,
        fullName: `${parent.user?.firstName ?? parent.firstName} ${parent.user?.lastName ?? parent.lastName}`.trim(),
      },
      students: students.map((student) => ({
        id: student.id,
        code: student.code,
        fullName: student.fullName,
        relationship: student.relationship,
        section: student.enrollment.section.name,
        grade: student.enrollment.grade.name,
        schoolYear: student.enrollment.schoolYear.name,
        schedule: schedules
          .filter((schedule) => schedule.assignment.sectionId === student.enrollment.sectionId)
          .map((schedule) => this.serializeSchedule(schedule)),
      })),
    };
  }

  private parseTime(value: string) {
    return new Date(`1970-01-01T${value}:00.000Z`);
  }

  private formatTime(value: Date) {
    return value.toISOString().slice(11, 16);
  }

  private serializeSchedule(
    schedule: Prisma.ClassScheduleGetPayload<{
      include: typeof CalendarService.prototype.scheduleInclude;
    }>,
  ) {
    return {
      id: schedule.id,
      dayOfWeek: schedule.dayOfWeek,
      startTime: this.formatTime(schedule.startTime),
      endTime: this.formatTime(schedule.endTime),
      room: schedule.room,
      isActive: schedule.isActive,
      assignment: {
        id: schedule.assignment.id,
        title: schedule.assignment.title,
        isActive: schedule.assignment.isActive,
        subject: schedule.assignment.subject,
        schoolYear: schedule.assignment.schoolYear,
        section: {
          id: schedule.assignment.section.id,
          name: schedule.assignment.section.name,
          grade: schedule.assignment.section.grade,
        },
        teacher: {
          id: schedule.assignment.teacher.id,
          fullName: `${schedule.assignment.teacher.user.firstName} ${schedule.assignment.teacher.user.lastName}`.trim(),
        },
      },
    };
  }

  private readonly scheduleInclude = {
    assignment: {
      include: {
        teacher: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
              },
            },
          },
        },
        subject: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },
        schoolYear: {
          select: {
            id: true,
            name: true,
            isActive: true,
          },
        },
        section: {
          include: {
            grade: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },
          },
        },
      },
    },
  } satisfies Prisma.ClassScheduleInclude;
}
