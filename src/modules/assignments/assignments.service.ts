import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AttendanceStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { TeachersService } from '../teachers/teachers.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';

@Injectable()
export class AssignmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly teachersService: TeachersService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateAssignmentDto, actorId?: string, ipAddress?: string) {
    const [teacher, subject, schoolYear, section] = await Promise.all([
      this.prisma.teacher.findUnique({
        where: { id: dto.teacherId },
        include: {
          user: {
            select: {
              firstName: true,
              lastName: true,
              isActive: true,
            },
          },
        },
      }),
      this.prisma.subject.findUnique({ where: { id: dto.subjectId } }),
      this.prisma.schoolYear.findUnique({ where: { id: dto.schoolYearId } }),
      this.prisma.section.findUnique({
        where: { id: dto.sectionId },
        include: {
          grade: true,
        },
      }),
    ]);

    if (!teacher || !teacher.isActive || !teacher.user.isActive) {
      throw new NotFoundException('Teacher not found or inactive.');
    }

    if (!subject || !subject.isActive) {
      throw new NotFoundException('Subject not found or inactive.');
    }

    if (!schoolYear) {
      throw new NotFoundException('School year not found.');
    }

    if (!section || !section.isActive) {
      throw new NotFoundException('Section not found or inactive.');
    }

    if (section.schoolYearId !== schoolYear.id) {
      throw new ConflictException('The selected section does not belong to the selected school year.');
    }

    try {
      const created = await this.prisma.teacherSubjectAssignment.create({
        data: {
          teacherId: dto.teacherId,
          subjectId: dto.subjectId,
          schoolYearId: dto.schoolYearId,
          sectionId: dto.sectionId,
          title: dto.title?.trim(),
          weeklyHours: dto.weeklyHours,
          isActive: dto.isActive ?? true,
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

      await this.auditService.logAction({
        userId: actorId,
        action: 'ASSIGNMENT_CREATED',
        entity: 'TeacherSubjectAssignment',
        entityId: created.id,
        newValues: JSON.stringify({
          teacher: `${created.teacher.user.firstName} ${created.teacher.user.lastName}`.trim(),
          subject: created.subject.name,
          section: `${created.section.grade.name} ${created.section.name}`.trim(),
          schoolYear: created.schoolYear.name,
        }),
        ipAddress,
      });

      return created;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          'This teacher already has that subject assigned for the selected section and school year.',
        );
      }

      throw error;
    }
  }

  findAllAdmin() {
    return this.prisma.teacherSubjectAssignment.findMany({
      orderBy: [{ schoolYear: { startDate: 'desc' } }, { subject: { name: 'asc' } }],
      include: {
        teacher: {
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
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
        _count: {
          select: {
            activities: true,
            attendance: true,
          },
        },
      },
    });
  }

  async findMyAssignments(userId: string) {
    const teacher = await this.teachersService.findCurrentTeacherOrThrow(userId);

    const assignments = await this.prisma.teacherSubjectAssignment.findMany({
      where: {
        teacherId: teacher.id,
        isActive: true,
        schoolYear: {
          isActive: true,
        },
        section: {
          isActive: true,
        },
        subject: {
          isActive: true,
        },
      },
      orderBy: [{ schoolYear: { startDate: 'desc' } }, { subject: { name: 'asc' } }],
      include: {
        subject: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },
        section: {
          select: {
            id: true,
            name: true,
            grade: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },
          },
        },
        schoolYear: {
          select: {
            id: true,
            name: true,
            isActive: true,
          },
        },
        attendance: {
          include: {
            records: {
              select: {
                status: true,
              },
            },
          },
        },
        _count: {
          select: {
            activities: true,
          },
        },
      },
    });

    const mappedAssignments = await Promise.all(
      assignments.map(async (assignment) => {
        const studentCount = await this.prisma.enrollment.count({
          where: {
            sectionId: assignment.section.id,
            schoolYearId: assignment.schoolYear.id,
            isActive: true,
            status: 'ACTIVE',
          },
        });

        return this.serializeAssignment(assignment, studentCount);
      }),
    );

    return mappedAssignments;
  }

  async findTeacherAssignmentOrThrow(userId: string, assignmentId: string) {
    const teacher = await this.teachersService.findCurrentTeacherOrThrow(userId);

    const assignment = await this.prisma.teacherSubjectAssignment.findFirst({
      where: {
        id: assignmentId,
        teacherId: teacher.id,
      },
      include: {
        subject: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },
        section: {
          select: {
            id: true,
            name: true,
            isActive: true,
            grade: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },
          },
        },
        schoolYear: {
          select: {
            id: true,
            name: true,
            isActive: true,
            startDate: true,
            endDate: true,
          },
        },
        teacher: {
          select: {
            id: true,
            userId: true,
          },
        },
        attendance: {
          include: {
            records: {
              select: {
                status: true,
              },
            },
          },
        },
        _count: {
          select: {
            activities: true,
          },
        },
      },
    });

    if (!assignment) {
      throw new NotFoundException('Academic assignment not found for the authenticated teacher.');
    }

    if (!assignment.isActive || !assignment.section.isActive) {
      throw new ForbiddenException('This academic assignment is not active anymore.');
    }

    return assignment;
  }

  async update(assignmentId: string, dto: UpdateAssignmentDto, actorId?: string, ipAddress?: string) {
    const existing = await this.prisma.teacherSubjectAssignment.findUnique({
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
                isActive: true,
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
        _count: {
          select: {
            activities: true,
            attendance: true,
            comments: true,
            events: true,
            schedules: true,
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Academic assignment not found.');
    }

    const targetTeacherId = dto.teacherId ?? existing.teacherId;
    const targetSubjectId = dto.subjectId ?? existing.subjectId;
    const targetSchoolYearId = dto.schoolYearId ?? existing.schoolYearId;
    const targetSectionId = dto.sectionId ?? existing.sectionId;
    const isStructuralChange =
      targetTeacherId !== existing.teacherId ||
      targetSubjectId !== existing.subjectId ||
      targetSchoolYearId !== existing.schoolYearId ||
      targetSectionId !== existing.sectionId;
    const hasAcademicHistory =
      existing._count.activities > 0 ||
      existing._count.attendance > 0 ||
      existing._count.comments > 0 ||
      existing._count.events > 0 ||
      existing._count.schedules > 0;

    if (isStructuralChange && hasAcademicHistory) {
      throw new ConflictException(
        'This assignment already has academic history and only title, weekly hours or status can be updated.',
      );
    }

    if (isStructuralChange) {
      const [teacher, subject, schoolYear, section] = await Promise.all([
        this.prisma.teacher.findUnique({
          where: { id: targetTeacherId },
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
                isActive: true,
              },
            },
          },
        }),
        this.prisma.subject.findUnique({ where: { id: targetSubjectId } }),
        this.prisma.schoolYear.findUnique({ where: { id: targetSchoolYearId } }),
        this.prisma.section.findUnique({
          where: { id: targetSectionId },
          include: {
            grade: true,
          },
        }),
      ]);

      if (!teacher || !teacher.isActive || !teacher.user.isActive) {
        throw new NotFoundException('Teacher not found or inactive.');
      }

      if (!subject || !subject.isActive) {
        throw new NotFoundException('Subject not found or inactive.');
      }

      if (!schoolYear) {
        throw new NotFoundException('School year not found.');
      }

      if (!section || !section.isActive) {
        throw new NotFoundException('Section not found or inactive.');
      }

      if (section.schoolYearId !== schoolYear.id) {
        throw new ConflictException(
          'The selected section does not belong to the selected school year.',
        );
      }
    }

    try {
      const updated = await this.prisma.teacherSubjectAssignment.update({
        where: {
          id: assignmentId,
        },
        data: {
          teacherId: dto.teacherId,
          subjectId: dto.subjectId,
          schoolYearId: dto.schoolYearId,
          sectionId: dto.sectionId,
          title: dto.title === undefined ? undefined : dto.title?.trim() || null,
          weeklyHours: dto.weeklyHours,
          isActive: dto.isActive,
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

      await this.auditService.logAction({
        userId: actorId,
        action: 'ASSIGNMENT_UPDATED',
        entity: 'TeacherSubjectAssignment',
        entityId: updated.id,
        oldValues: JSON.stringify({
          teacherId: existing.teacherId,
          subjectId: existing.subjectId,
          schoolYearId: existing.schoolYearId,
          sectionId: existing.sectionId,
          title: existing.title,
          weeklyHours: existing.weeklyHours,
          isActive: existing.isActive,
        }),
        newValues: JSON.stringify({
          teacherId: updated.teacherId,
          subjectId: updated.subjectId,
          schoolYearId: updated.schoolYearId,
          sectionId: updated.sectionId,
          title: updated.title,
          weeklyHours: updated.weeklyHours,
          isActive: updated.isActive,
        }),
        ipAddress,
      });

      return updated;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          'This teacher already has that subject assigned for the selected section and school year.',
        );
      }

      throw error;
    }
  }

  async updateStatus(assignmentId: string, isActive: boolean, actorId?: string, ipAddress?: string) {
    const existing = await this.prisma.teacherSubjectAssignment.findUnique({
      where: {
        id: assignmentId,
      },
      include: {
        teacher: {
          include: {
            user: {
              select: {
                isActive: true,
              },
            },
          },
        },
        subject: {
          select: {
            isActive: true,
          },
        },
        section: {
          select: {
            isActive: true,
          },
        },
        schoolYear: {
          select: {
            id: true,
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Academic assignment not found.');
    }

    if (isActive) {
      if (!existing.teacher.isActive || !existing.teacher.user.isActive) {
        throw new ConflictException('This assignment cannot be reactivated because the teacher is inactive.');
      }

      if (!existing.subject.isActive) {
        throw new ConflictException('This assignment cannot be reactivated because the subject is inactive.');
      }

      if (!existing.section.isActive) {
        throw new ConflictException('This assignment cannot be reactivated because the section is inactive.');
      }
    }

    const updated = await this.prisma.teacherSubjectAssignment.update({
      where: {
        id: assignmentId,
      },
      data: {
        isActive,
      },
    });

    await this.auditService.logAction({
      userId: actorId,
      action: isActive ? 'ASSIGNMENT_REACTIVATED' : 'ASSIGNMENT_DEACTIVATED',
      entity: 'TeacherSubjectAssignment',
      entityId: updated.id,
      oldValues: JSON.stringify({
        isActive: existing.isActive,
      }),
      newValues: JSON.stringify({
        isActive: updated.isActive,
      }),
      ipAddress,
    });

    return updated;
  }

  async findActiveEnrollmentsForAssignment(schoolYearId: string, sectionId: string) {
    return this.prisma.enrollment.findMany({
      where: {
        schoolYearId,
        sectionId,
        isActive: true,
        status: 'ACTIVE',
        student: {
          isActive: true,
        },
      },
      include: {
        student: {
          select: {
            id: true,
            code: true,
            firstName: true,
            lastName: true,
          },
        },
      },
      orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }],
    });
  }

  async getAttendanceSummary(assignmentId: string) {
    const sessions = await this.prisma.attendanceSession.findMany({
      where: {
        assignmentId,
      },
      include: {
        records: {
          select: {
            status: true,
          },
        },
      },
    });

    return this.buildAttendanceSummary(sessions);
  }

  private serializeAssignment(
    assignment: Prisma.TeacherSubjectAssignmentGetPayload<{
      include: {
        subject: { select: { id: true; code: true; name: true } };
        section: {
          select: {
            id: true;
            name: true;
            grade: { select: { id: true; code: true; name: true } };
          };
        };
        schoolYear: { select: { id: true; name: true; isActive: true } };
        attendance: { include: { records: { select: { status: true } } } };
        _count: { select: { activities: true } };
      };
    }>,
    studentCount: number,
  ) {
    return {
      id: assignment.id,
      title: assignment.title,
      weeklyHours: assignment.weeklyHours,
      isActive: assignment.isActive,
      subject: assignment.subject,
      section: assignment.section,
      schoolYear: assignment.schoolYear,
      studentCount,
      activityCount: assignment._count.activities,
      attendanceSummary: this.buildAttendanceSummary(assignment.attendance),
    };
  }

  private buildAttendanceSummary(
    sessions: Array<{
      records: Array<{
        status: AttendanceStatus;
      }>;
    }>,
  ) {
    const counters = {
      sessionsTaken: sessions.length,
      totalRecords: 0,
      presentCount: 0,
      absentCount: 0,
      lateCount: 0,
      excusedCount: 0,
    };

    for (const session of sessions) {
      for (const record of session.records) {
        counters.totalRecords += 1;

        if (record.status === AttendanceStatus.PRESENT) {
          counters.presentCount += 1;
        } else if (record.status === AttendanceStatus.ABSENT) {
          counters.absentCount += 1;
        } else if (record.status === AttendanceStatus.LATE) {
          counters.lateCount += 1;
        } else if (record.status === AttendanceStatus.EXCUSED) {
          counters.excusedCount += 1;
        }
      }
    }

    const totalRecords = counters.totalRecords || 1;

    return {
      ...counters,
      presentPercentage: Number(((counters.presentCount / totalRecords) * 100).toFixed(2)),
      absentPercentage: Number(((counters.absentCount / totalRecords) * 100).toFixed(2)),
      latePercentage: Number(((counters.lateCount / totalRecords) * 100).toFixed(2)),
      excusedPercentage: Number(((counters.excusedCount / totalRecords) * 100).toFixed(2)),
    };
  }
}
