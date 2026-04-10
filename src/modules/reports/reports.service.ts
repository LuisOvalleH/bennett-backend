import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  ActivityStatus,
  AttendanceStatus,
  EnrollmentStatus,
  Prisma,
  ReportCardSnapshotType,
} from '@prisma/client';
import {
  computeWeightedActivityAverage,
  computeWeightedTermAverage,
} from '../../common/utils/gradebook.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ParentsService } from '../parents/parents.service';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly parentsService: ParentsService,
  ) {}

  async getAdminStudentReportCard(studentId: string, schoolYearId?: string, termId?: string) {
    const enrollmentContext = await this.resolveEnrollmentContext(studentId, schoolYearId);
    return this.resolveReportCardResponse(enrollmentContext, termId);
  }

  async getParentStudentReportCard(userId: string, studentId?: string, schoolYearId?: string, termId?: string) {
    const parentContext = await this.parentsService.resolvePortalContext(userId, studentId);

    if (!parentContext.selectedStudent) {
      throw new NotFoundException('No linked student was found for the authenticated parent.');
    }

    const enrollmentContext = await this.resolveEnrollmentContext(
      parentContext.selectedStudent.id,
      schoolYearId,
    );

    return this.resolveReportCardResponse(enrollmentContext, termId);
  }

  async createSnapshotForStudent(
    studentId: string,
    schoolYearId: string | undefined,
    termId: string | undefined,
    actorId?: string,
    options?: {
      isOfficial?: boolean;
    },
  ) {
    const enrollmentContext = await this.resolveEnrollmentContext(studentId, schoolYearId);
    const reportCard = await this.buildStudentReportCard(enrollmentContext, termId);

    return this.persistSnapshot(
      enrollmentContext.enrollment.id,
      enrollmentContext.student.id,
      enrollmentContext.enrollment.schoolYearId,
      termId,
      reportCard,
      actorId,
      options?.isOfficial ?? false,
    );
  }

  async createOfficialSnapshotsForTerm(
    schoolYearId: string,
    termId: string,
    actorId?: string,
    ipAddress?: string,
  ) {
    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        schoolYearId,
        isActive: true,
      },
      include: {
        student: {
          select: {
            id: true,
          },
        },
      },
      orderBy: [{ createdAt: 'asc' }],
    });

    let snapshotCount = 0;

    for (const enrollment of enrollments) {
      await this.createSnapshotForStudent(
        enrollment.student.id,
        schoolYearId,
        termId,
        actorId,
        { isOfficial: true },
      );
      snapshotCount += 1;
    }

    await this.auditService.logAction({
      userId: actorId,
      action: 'REPORT_CARD_SNAPSHOTS_CREATED',
      entity: 'AcademicTerm',
      entityId: termId,
      newValues: JSON.stringify({
        schoolYearId,
        snapshotCount,
        type: ReportCardSnapshotType.TERM,
      }),
      ipAddress,
    });

    return {
      snapshotCount,
      type: ReportCardSnapshotType.TERM,
    };
  }

  async createOfficialFinalSnapshotsForSchoolYear(
    schoolYearId: string,
    actorId?: string,
    ipAddress?: string,
  ) {
    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        schoolYearId,
        isActive: true,
      },
      include: {
        student: {
          select: {
            id: true,
          },
        },
      },
      orderBy: [{ createdAt: 'asc' }],
    });

    let snapshotCount = 0;

    for (const enrollment of enrollments) {
      await this.createSnapshotForStudent(
        enrollment.student.id,
        schoolYearId,
        undefined,
        actorId,
        { isOfficial: true },
      );
      snapshotCount += 1;
    }

    await this.auditService.logAction({
      userId: actorId,
      action: 'FINAL_REPORT_CARD_SNAPSHOTS_CREATED',
      entity: 'SchoolYear',
      entityId: schoolYearId,
      newValues: JSON.stringify({
        schoolYearId,
        snapshotCount,
        type: ReportCardSnapshotType.FINAL,
      }),
      ipAddress,
    });

    return {
      snapshotCount,
      type: ReportCardSnapshotType.FINAL,
    };
  }

  async listAdminStudentSnapshots(studentId: string, schoolYearId?: string) {
    const enrollmentContext = await this.resolveEnrollmentContext(studentId, schoolYearId);
    const snapshots = await this.prisma.reportCardSnapshot.findMany({
      where: {
        studentId: enrollmentContext.student.id,
        schoolYearId: enrollmentContext.enrollment.schoolYearId,
      },
      orderBy: [{ createdAt: 'desc' }],
      include: {
        term: {
          select: {
            id: true,
            name: true,
            termNumber: true,
          },
        },
      },
    });

    return snapshots.map((snapshot) => this.serializeSnapshot(snapshot));
  }

  private async resolveReportCardResponse(
    context: Awaited<ReturnType<ReportsService['resolveEnrollmentContext']>>,
    termId?: string,
  ) {
    const latestOfficialSnapshot = await this.findLatestOfficialSnapshot(
      context.enrollment.id,
      context.enrollment.schoolYearId,
      termId,
    );

    if (latestOfficialSnapshot) {
      return {
        ...(latestOfficialSnapshot.payload as Record<string, unknown>),
        snapshot: this.serializeSnapshot(latestOfficialSnapshot),
      };
    }

    const liveReportCard = await this.buildStudentReportCard(context, termId);

    return {
      ...liveReportCard,
      snapshot: null,
    };
  }

  private async buildStudentReportCard(
    context: Awaited<ReturnType<ReportsService['resolveEnrollmentContext']>>,
    termId?: string,
  ) {
    const { enrollment, student } = context;
    const terms = await this.prisma.academicTerm.findMany({
      where: {
        schoolYearId: enrollment.schoolYearId,
        isActive: true,
      },
      orderBy: [{ termNumber: 'asc' }],
    });

    const selectedTerm = termId
      ? terms.find((term) => term.id === termId)
      : null;

    if (termId && !selectedTerm) {
      throw new NotFoundException('Academic unit not found for the selected school year.');
    }

    const assignments = await this.prisma.teacherSubjectAssignment.findMany({
      where: {
        schoolYearId: enrollment.schoolYearId,
        sectionId: enrollment.sectionId,
        isActive: true,
      },
      orderBy: [{ subject: { name: 'asc' } }],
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
        activities: {
          where: {
            isActive: true,
            status: {
              not: ActivityStatus.ARCHIVED,
            },
            ...(selectedTerm ? { termId: selectedTerm.id } : {}),
          },
          orderBy: [{ term: { termNumber: 'asc' } }, { dueDate: 'asc' }, { createdAt: 'asc' }],
          include: {
            term: true,
            gradeRecords: {
              where: {
                enrollmentId: enrollment.id,
              },
              select: {
                score: true,
                feedback: true,
                gradedAt: true,
              },
            },
          },
        },
      },
    });

    const attendanceSummary = await this.buildAttendanceSummary(
      enrollment.id,
      enrollment.schoolYearId,
      enrollment.sectionId,
      selectedTerm
        ? {
            startDate: selectedTerm.startDate,
            endDate: selectedTerm.endDate,
          }
        : null,
    );

    const courses = assignments.map((assignment) => {
      const gradesByActivityId = new Map<string, number>();

      for (const activity of assignment.activities) {
        const record = activity.gradeRecords[0];

        if (!record) {
          continue;
        }

        gradesByActivityId.set(activity.id, Number(record.score));
      }

      const termSummaries = terms.map((term) => {
        const termActivities = assignment.activities.filter((activity) => activity.termId === term.id);

        return {
          termId: term.id,
          termName: term.name,
          termNumber: term.termNumber,
          average: computeWeightedActivityAverage(
            termActivities.map((activity) => ({
              id: activity.id,
              maxScore: Number(activity.maxScore),
              weightPercentage: Number(activity.weightPercentage),
            })),
            gradesByActivityId,
          ),
        };
      });

      const finalAverage = computeWeightedTermAverage(
        termSummaries.map((termSummary) => ({
          termId: termSummary.termId,
          average: termSummary.average,
        })),
        terms.map((term) => ({
          id: term.id,
          weightPercentage: Number(term.weightPercentage),
        })),
      );

      const reportedAverage = selectedTerm
        ? (termSummaries.find((termSummary) => termSummary.termId === selectedTerm.id)?.average ?? null)
        : finalAverage;

      return {
        assignmentId: assignment.id,
        subject: assignment.subject,
        teacherName: `${assignment.teacher.user.firstName} ${assignment.teacher.user.lastName}`.trim(),
        reportedAverage,
        finalAverage,
        status:
          reportedAverage === null ? 'PENDING' : reportedAverage >= 60 ? 'PASSING' : 'FAILING',
        termSummaries,
        activities: assignment.activities.map((activity) => ({
          id: activity.id,
          title: activity.title,
          dueDate: activity.dueDate ? activity.dueDate.toISOString().slice(0, 10) : null,
          maxScore: Number(activity.maxScore),
          gradingScalePoints: Number(activity.maxScore),
          unitPoints: Number(activity.weightPercentage),
          weightPercentage: Number(activity.weightPercentage),
          usesSimplePointScale:
            Number(activity.maxScore) === Number(activity.weightPercentage),
          termId: activity.term.id,
          termName: activity.term.name,
          termNumber: activity.term.termNumber,
          score: activity.gradeRecords[0] ? Number(activity.gradeRecords[0].score) : null,
          feedback: activity.gradeRecords[0]?.feedback ?? null,
        })),
      };
    });

    const approvedCourses = courses.filter((course) => course.reportedAverage !== null && course.reportedAverage >= 60);
    const failedCourses = courses.filter((course) => course.reportedAverage !== null && course.reportedAverage < 60);
    const pendingCourses = courses.filter((course) => course.reportedAverage === null);
    const completedCourses = courses.filter((course) => course.reportedAverage !== null);

    const overallAverage =
      completedCourses.length > 0
        ? Number(
            (
              completedCourses.reduce(
                (sum, course) => sum + (course.reportedAverage ?? 0),
                0,
              ) / completedCourses.length
            ).toFixed(2),
          )
        : null;

    const promotionStatus = selectedTerm
      ? null
      : pendingCourses.length > 0
        ? 'PENDING'
        : failedCourses.length === 0 && completedCourses.length > 0
          ? 'PROMOTED'
          : 'NOT_PROMOTED';

    const primaryGuardian =
      student.parentLinks.find((link) => link.isPrimaryGuardian && link.isActive) ??
      student.parentLinks.find((link) => link.isActive) ??
      null;

    return {
      generatedAt: new Date().toISOString(),
      reportType: selectedTerm ? 'TERM' : 'FINAL',
      minimumPassingScore: 60,
      schoolYear: {
        id: enrollment.schoolYear.id,
        name: enrollment.schoolYear.name,
      },
      section: {
        id: enrollment.section.id,
        name: enrollment.section.name,
        grade: enrollment.grade,
      },
      student: {
        id: student.id,
        code: student.code,
        firstName: student.firstName,
        lastName: student.lastName,
        fullName: `${student.firstName} ${student.lastName}`.trim(),
      },
      guardian: primaryGuardian
        ? {
            id: primaryGuardian.parent.id,
            fullName: `${primaryGuardian.parent.firstName} ${primaryGuardian.parent.lastName}`.trim(),
            email: primaryGuardian.parent.user?.email ?? primaryGuardian.parent.email,
            phonePrimary: primaryGuardian.parent.user?.phone ?? primaryGuardian.parent.phonePrimary,
            relationship: primaryGuardian.relationship,
          }
        : null,
      terms: terms.map((term) => ({
        id: term.id,
        name: term.name,
        termNumber: term.termNumber,
        startDate: term.startDate.toISOString().slice(0, 10),
        endDate: term.endDate.toISOString().slice(0, 10),
        courseWeightPercentage: Number(term.weightPercentage),
        weightPercentage: Number(term.weightPercentage),
        status: term.status,
      })),
      selectedTerm: selectedTerm
        ? {
            id: selectedTerm.id,
            name: selectedTerm.name,
            termNumber: selectedTerm.termNumber,
            startDate: selectedTerm.startDate.toISOString().slice(0, 10),
            endDate: selectedTerm.endDate.toISOString().slice(0, 10),
            courseWeightPercentage: Number(selectedTerm.weightPercentage),
            weightPercentage: Number(selectedTerm.weightPercentage),
            status: selectedTerm.status,
          }
        : null,
      attendanceSummary,
      summary: {
        overallAverage,
        approvedCoursesCount: approvedCourses.length,
        failedCoursesCount: failedCourses.length,
        pendingCoursesCount: pendingCourses.length,
        totalCoursesCount: courses.length,
        promotionStatus,
      },
      courses,
    };
  }

  private async persistSnapshot(
    enrollmentId: string,
    studentId: string,
    schoolYearId: string,
    termId: string | undefined,
    payload: Awaited<ReturnType<ReportsService['buildStudentReportCard']>>,
    actorId?: string,
    isOfficial = false,
  ) {
    const snapshotKey = this.buildSnapshotKey(enrollmentId, schoolYearId, termId);

    return this.prisma.$transaction(async (tx) => {
      const latest = await tx.reportCardSnapshot.findFirst({
        where: {
          snapshotKey,
        },
        orderBy: [{ version: 'desc' }],
        select: {
          version: true,
        },
      });

      await tx.reportCardSnapshot.updateMany({
        where: {
          snapshotKey,
          isLatest: true,
        },
        data: {
          isLatest: false,
        },
      });

      return tx.reportCardSnapshot.create({
        data: {
          snapshotKey,
          version: (latest?.version ?? 0) + 1,
          type: termId ? ReportCardSnapshotType.TERM : ReportCardSnapshotType.FINAL,
          isOfficial,
          isLatest: true,
          studentId,
          enrollmentId,
          schoolYearId,
          termId: termId ?? null,
          generatedByUserId: actorId,
          payload: payload as Prisma.InputJsonValue,
        },
        include: {
          term: {
            select: {
              id: true,
              name: true,
              termNumber: true,
            },
          },
        },
      });
    });
  }

  private async findLatestOfficialSnapshot(
    enrollmentId: string,
    schoolYearId: string,
    termId?: string,
  ) {
    return this.prisma.reportCardSnapshot.findFirst({
      where: {
        enrollmentId,
        schoolYearId,
        termId: termId ?? null,
        type: termId ? ReportCardSnapshotType.TERM : ReportCardSnapshotType.FINAL,
        isOfficial: true,
        isLatest: true,
      },
      orderBy: [{ createdAt: 'desc' }],
      include: {
        term: {
          select: {
            id: true,
            name: true,
            termNumber: true,
          },
        },
      },
    });
  }

  private buildSnapshotKey(enrollmentId: string, schoolYearId: string, termId?: string) {
    return termId
      ? `TERM:${enrollmentId}:${schoolYearId}:${termId}`
      : `FINAL:${enrollmentId}:${schoolYearId}`;
  }

  private serializeSnapshot(
    snapshot: Prisma.ReportCardSnapshotGetPayload<{
      include: {
        term: {
          select: {
            id: true;
            name: true;
            termNumber: true;
          };
        };
      };
    }>,
  ) {
    return {
      id: snapshot.id,
      type: snapshot.type,
      version: snapshot.version,
      isOfficial: snapshot.isOfficial,
      isLatest: snapshot.isLatest,
      createdAt: snapshot.createdAt.toISOString(),
      term: snapshot.term,
    };
  }

  private async resolveEnrollmentContext(studentId: string, schoolYearId?: string) {
    const student = await this.prisma.student.findUnique({
      where: {
        id: studentId,
      },
      include: {
        enrollments: {
          include: {
            schoolYear: {
              select: {
                id: true,
                name: true,
                isActive: true,
                startDate: true,
              },
            },
            grade: {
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
              },
            },
          },
          orderBy: [{ createdAt: 'desc' }],
        },
        parentLinks: {
          where: {
            isActive: true,
          },
          include: {
            parent: {
              include: {
                user: {
                  select: {
                    email: true,
                    phone: true,
                  },
                },
              },
            },
          },
          orderBy: [{ isPrimaryGuardian: 'desc' }, { createdAt: 'asc' }],
        },
      },
    });

    if (!student || !student.isActive) {
      throw new NotFoundException('Student not found or inactive.');
    }

    const enrollment = schoolYearId
      ? student.enrollments.find((item) => item.schoolYearId === schoolYearId && item.isActive)
      : student.enrollments.find(
          (item) =>
            item.isActive &&
            item.status === EnrollmentStatus.ACTIVE &&
            item.schoolYear.isActive,
        ) ?? student.enrollments.find((item) => item.isActive);

    if (!enrollment) {
      throw new NotFoundException('No enrollment was found for the selected student and school year.');
    }

    return {
      student,
      enrollment,
    };
  }

  private async buildAttendanceSummary(
    enrollmentId: string,
    schoolYearId: string,
    sectionId: string,
    range: { startDate: Date; endDate: Date } | null,
  ) {
    const sessions = await this.prisma.attendanceSession.findMany({
      where: {
        assignment: {
          schoolYearId,
          sectionId,
          isActive: true,
        },
        ...(range
          ? {
              attendanceDate: {
                gte: range.startDate,
                lte: range.endDate,
              },
            }
          : {}),
      },
      include: {
        records: {
          where: {
            enrollmentId,
          },
          select: {
            status: true,
          },
        },
      },
    });

    const summary = {
      sessionsTaken: sessions.length,
      totalRecords: 0,
      presentCount: 0,
      absentCount: 0,
      lateCount: 0,
      excusedCount: 0,
    };

    for (const session of sessions) {
      const record = session.records[0];

      if (!record) {
        continue;
      }

      summary.totalRecords += 1;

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

    const divisor = summary.totalRecords || 1;

    return {
      ...summary,
      presentPercentage: Number(((summary.presentCount / divisor) * 100).toFixed(2)),
      absentPercentage: Number(((summary.absentCount / divisor) * 100).toFixed(2)),
      latePercentage: Number(((summary.lateCount / divisor) * 100).toFixed(2)),
      excusedPercentage: Number(((summary.excusedCount / divisor) * 100).toFixed(2)),
    };
  }
}
