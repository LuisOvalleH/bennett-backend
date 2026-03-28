import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { AttendanceStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AssignmentsService } from '../assignments/assignments.service';
import { ParentsService } from '../parents/parents.service';
import { CreateAttendanceDto } from './dto/create-attendance.dto';

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assignmentsService: AssignmentsService,
    private readonly auditService: AuditService,
    private readonly parentsService: ParentsService,
  ) {}

  async getTeacherAttendanceSheet(userId: string, assignmentId: string, attendanceDate?: string) {
    const { date, dateString } = this.parseAttendanceDate(attendanceDate);
    const assignment = await this.assignmentsService.findTeacherAssignmentOrThrow(userId, assignmentId);
    const activeEnrollments = await this.assignmentsService.findActiveEnrollmentsForAssignment(
      assignment.schoolYear.id,
      assignment.section.id,
    );

    const session = await this.prisma.attendanceSession.findUnique({
      where: {
        assignmentId_attendanceDate: {
          assignmentId,
          attendanceDate: date,
        },
      },
      include: {
        records: true,
      },
    });

    const recordsByEnrollmentId = new Map(
      session?.records.map((record) => [record.enrollmentId, record]) ?? [],
    );

    const roster = activeEnrollments.map((enrollment) => {
      const existingRecord = recordsByEnrollmentId.get(enrollment.id);

      return {
        enrollmentId: enrollment.id,
        studentId: enrollment.student.id,
        studentCode: enrollment.student.code,
        studentName: `${enrollment.student.firstName} ${enrollment.student.lastName}`.trim(),
        status: existingRecord?.status ?? AttendanceStatus.PRESENT,
        notes: existingRecord?.notes ?? null,
      };
    });

    return {
      assignment: {
        id: assignment.id,
        title: assignment.title,
        subject: assignment.subject,
        section: assignment.section,
        schoolYear: assignment.schoolYear,
      },
      attendanceDate: dateString,
      sessionId: session?.id ?? null,
      notes: session?.notes ?? null,
      roster,
      dailySummary: this.buildDailySummary(roster),
      overallSummary: await this.assignmentsService.getAttendanceSummary(assignment.id),
    };
  }

  async saveTeacherAttendanceSheet(
    userId: string,
    assignmentId: string,
    dto: CreateAttendanceDto,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const { date, dateString } = this.parseAttendanceDate(dto.attendanceDate);
    const assignment = await this.assignmentsService.findTeacherAssignmentOrThrow(userId, assignmentId);

    if (!assignment.schoolYear.isActive) {
      throw new ForbiddenException('Attendance can only be recorded for the active school year.');
    }

    const activeEnrollments = await this.assignmentsService.findActiveEnrollmentsForAssignment(
      assignment.schoolYear.id,
      assignment.section.id,
    );

    if (activeEnrollments.length === 0) {
      throw new BadRequestException('There are no active enrollments for this academic assignment.');
    }

    this.validateAttendancePayload(dto.records, activeEnrollments.map((enrollment) => enrollment.id));

    const existingSession = await this.prisma.attendanceSession.findUnique({
      where: {
        assignmentId_attendanceDate: {
          assignmentId,
          attendanceDate: date,
        },
      },
      include: {
        records: true,
      },
    });

    const savedSession = await this.prisma.$transaction(async (tx) => {
      const session = await tx.attendanceSession.upsert({
        where: {
          assignmentId_attendanceDate: {
            assignmentId,
            attendanceDate: date,
          },
        },
        update: {
          notes: dto.notes?.trim() || null,
          takenByTeacherId: assignment.teacher.id,
        },
        create: {
          assignmentId,
          attendanceDate: date,
          notes: dto.notes?.trim() || null,
          takenByTeacherId: assignment.teacher.id,
        },
      });

      await tx.attendanceRecord.deleteMany({
        where: {
          attendanceSessionId: session.id,
        },
      });

      await tx.attendanceRecord.createMany({
        data: dto.records.map((record) => ({
          attendanceSessionId: session.id,
          enrollmentId: record.enrollmentId,
          status: record.status,
          notes: record.notes?.trim() || null,
        })),
      });

      return tx.attendanceSession.findUniqueOrThrow({
        where: {
          id: session.id,
        },
        include: {
          records: true,
        },
      });
    });

    await this.auditService.logAction({
      userId,
      action: existingSession ? 'ATTENDANCE_UPDATED' : 'ATTENDANCE_CREATED',
      entity: 'AttendanceSession',
      entityId: savedSession.id,
      oldValues: existingSession ? JSON.stringify(this.serializeAuditPayload(existingSession)) : undefined,
      newValues: JSON.stringify(this.serializeAuditPayload(savedSession)),
      ipAddress,
      userAgent,
    });

    return this.getTeacherAttendanceSheet(userId, assignmentId, dateString);
  }

  async getParentAttendanceSummary(userId: string, studentId?: string) {
    const context = await this.parentsService.resolvePortalContext(userId, studentId);
    const selectedStudent = context.selectedStudent;

    if (!selectedStudent) {
      return {
        parent: context.parent,
        selectedStudentId: null,
        children: context.children,
        summary: this.buildParentAttendanceSummary([]),
        courseBreakdown: [],
        recentRecords: [],
      };
    }

    if (!selectedStudent.currentEnrollment) {
      return {
        parent: context.parent,
        selectedStudentId: selectedStudent.id,
        children: context.children,
        summary: this.buildParentAttendanceSummary([]),
        courseBreakdown: [],
        recentRecords: [],
      };
    }

    const records = await this.prisma.attendanceRecord.findMany({
      where: {
        enrollmentId: selectedStudent.currentEnrollment.id,
        attendanceSession: {
          assignment: {
            schoolYearId: selectedStudent.currentEnrollment.schoolYearId,
            sectionId: selectedStudent.currentEnrollment.sectionId,
            isActive: true,
          },
        },
      },
      orderBy: [
        {
          attendanceSession: {
            attendanceDate: 'desc',
          },
        },
        {
          createdAt: 'desc',
        },
      ],
      include: {
        attendanceSession: {
          include: {
            assignment: {
              include: {
                subject: {
                  select: {
                    id: true,
                    code: true,
                    name: true,
                  },
                },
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
              },
            },
          },
        },
      },
    });

    const summary = this.buildParentAttendanceSummary(records);
    const courseBreakdownMap = new Map<
      string,
      {
        assignmentId: string;
        subjectName: string;
        teacherName: string;
        totalSessions: number;
        presentCount: number;
        absentCount: number;
        lateCount: number;
        excusedCount: number;
      }
    >();

    for (const record of records) {
      const assignment = record.attendanceSession.assignment;
      const existing =
        courseBreakdownMap.get(assignment.id) ?? {
          assignmentId: assignment.id,
          subjectName: assignment.subject.name,
          teacherName: `${assignment.teacher.user.firstName} ${assignment.teacher.user.lastName}`.trim(),
          totalSessions: 0,
          presentCount: 0,
          absentCount: 0,
          lateCount: 0,
          excusedCount: 0,
        };

      existing.totalSessions += 1;

      if (record.status === AttendanceStatus.PRESENT) {
        existing.presentCount += 1;
      } else if (record.status === AttendanceStatus.ABSENT) {
        existing.absentCount += 1;
      } else if (record.status === AttendanceStatus.LATE) {
        existing.lateCount += 1;
      } else if (record.status === AttendanceStatus.EXCUSED) {
        existing.excusedCount += 1;
      }

      courseBreakdownMap.set(assignment.id, existing);
    }

    return {
      parent: context.parent,
      selectedStudentId: selectedStudent.id,
      children: context.children,
      summary,
      courseBreakdown: [...courseBreakdownMap.values()].map((course) => ({
        ...course,
        attendancePercentage: this.computeAttendancePercentage(course),
      })),
      recentRecords: records.slice(0, 20).map((record) => ({
        id: record.id,
        attendanceDate: record.attendanceSession.attendanceDate.toISOString().slice(0, 10),
        status: record.status,
        notes: record.notes,
        subjectName: record.attendanceSession.assignment.subject.name,
        teacherName: `${record.attendanceSession.assignment.teacher.user.firstName} ${record.attendanceSession.assignment.teacher.user.lastName}`.trim(),
      })),
    };
  }

  private validateAttendancePayload(
    records: CreateAttendanceDto['records'],
    allowedEnrollmentIds: string[],
  ) {
    const submittedIds = new Set<string>();

    for (const record of records) {
      if (submittedIds.has(record.enrollmentId)) {
        throw new BadRequestException('Attendance records cannot repeat the same enrollment.');
      }

      submittedIds.add(record.enrollmentId);
    }

    if (records.length !== allowedEnrollmentIds.length) {
      throw new BadRequestException(
        'Attendance must be submitted exactly once for every active enrollment in the course.',
      );
    }

    const allowedIds = new Set(allowedEnrollmentIds);

    for (const record of records) {
      if (!allowedIds.has(record.enrollmentId)) {
        throw new BadRequestException(
          'Attendance cannot be registered for students outside the active course enrollment.',
        );
      }
    }
  }

  private buildDailySummary(
    roster: Array<{
      status: AttendanceStatus;
    }>,
  ) {
    const summary = {
      totalStudents: roster.length,
      presentCount: 0,
      absentCount: 0,
      lateCount: 0,
      excusedCount: 0,
    };

    for (const record of roster) {
      if (record.status === AttendanceStatus.PRESENT) {
        summary.presentCount += 1;
      } else if (record.status === AttendanceStatus.ABSENT) {
        summary.absentCount += 1;
      } else if (record.status === AttendanceStatus.LATE) {
        summary.lateCount += 1;
      } else if (record.status === AttendanceStatus.EXCUSED) {
        summary.excusedCount += 1;
      }
    }

    return summary;
  }

  private buildParentAttendanceSummary(
    records: Array<{
      status: AttendanceStatus;
    }>,
  ) {
    const summary = {
      totalSessions: records.length,
      presentCount: 0,
      absentCount: 0,
      lateCount: 0,
      excusedCount: 0,
      attendancePercentage: 0,
    };

    for (const record of records) {
      if (record.status === AttendanceStatus.PRESENT) {
        summary.presentCount += 1;
      } else if (record.status === AttendanceStatus.ABSENT) {
        summary.absentCount += 1;
      } else if (record.status === AttendanceStatus.LATE) {
        summary.lateCount += 1;
      } else if (record.status === AttendanceStatus.EXCUSED) {
        summary.excusedCount += 1;
      }
    }

    summary.attendancePercentage = this.computeAttendancePercentage(summary);

    return summary;
  }

  private computeAttendancePercentage(summary: {
    totalSessions: number;
    presentCount: number;
    lateCount: number;
    excusedCount: number;
  }) {
    if (summary.totalSessions === 0) {
      return 0;
    }

    const attendedCount = summary.presentCount + summary.lateCount + summary.excusedCount;
    return Math.round((attendedCount / summary.totalSessions) * 100);
  }

  private parseAttendanceDate(input?: string) {
    const dateString = input ?? this.getCurrentDateString();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
      throw new BadRequestException('attendanceDate must use YYYY-MM-DD format.');
    }

    return {
      dateString,
      date: new Date(`${dateString}T00:00:00.000Z`),
    };
  }

  private getCurrentDateString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = `${now.getMonth() + 1}`.padStart(2, '0');
    const day = `${now.getDate()}`.padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  private serializeAuditPayload(session: {
    attendanceDate: Date;
    notes: string | null;
    records: Array<{
      enrollmentId: string;
      status: AttendanceStatus;
      notes: string | null;
    }>;
  }) {
    return {
      attendanceDate: session.attendanceDate.toISOString().slice(0, 10),
      notes: session.notes,
      records: session.records
        .map((record) => ({
          enrollmentId: record.enrollmentId,
          status: record.status,
          notes: record.notes,
        }))
        .sort((left, right) => left.enrollmentId.localeCompare(right.enrollmentId)),
    };
  }
}
