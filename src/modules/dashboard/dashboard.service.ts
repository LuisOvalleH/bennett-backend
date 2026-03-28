import { Injectable } from '@nestjs/common';
import { AttendanceStatus, EnrollmentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const SHORT_WEEKDAY_FORMATTER = new Intl.DateTimeFormat('es-GT', {
  weekday: 'short',
  timeZone: 'UTC',
});

const SHORT_MONTH_FORMATTER = new Intl.DateTimeFormat('es-GT', {
  month: 'short',
  timeZone: 'UTC',
});

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getAdminOverview() {
    const schoolYears = await this.prisma.schoolYear.findMany({
      orderBy: [{ isActive: 'desc' }, { startDate: 'desc' }],
      take: 1,
      include: {
        terms: {
          where: {
            isActive: true,
          },
          orderBy: [{ termNumber: 'asc' }],
        },
      },
    });

    const currentSchoolYear = schoolYears[0] ?? null;
    const currentTerm = currentSchoolYear?.terms.find((term) => term.status === 'OPEN') ?? null;

    const [activeTeachers, activeAssignments, parentPortalCount, pendingPortalCount, recentStudents] =
      await Promise.all([
        this.prisma.teacher.count({
          where: {
            isActive: true,
            user: {
              isActive: true,
            },
          },
        }),
        this.prisma.teacherSubjectAssignment.count({
          where: {
            isActive: true,
            ...(currentSchoolYear ? { schoolYearId: currentSchoolYear.id } : {}),
          },
        }),
        this.prisma.parent.count({
          where: {
            isActive: true,
            userId: {
              not: null,
            },
          },
        }),
        this.prisma.parent.count({
          where: {
            isActive: true,
            userId: null,
            studentLinks: {
              some: {
                isActive: true,
              },
            },
          },
        }),
        this.prisma.student.findMany({
          where: {
            deletedAt: null,
          },
          include: {
            enrollments: {
              include: {
                schoolYear: {
                  select: {
                    id: true,
                    name: true,
                    isActive: true,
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
          },
          orderBy: [{ createdAt: 'desc' }],
          take: 5,
        }),
      ]);

    const [studentMetrics, attendanceSummary, attendanceTrend, enrollmentTrend] = await Promise.all([
      this.buildStudentMetrics(currentSchoolYear?.id),
      this.buildAttendanceSummary(currentSchoolYear?.id),
      this.buildAttendanceTrend(currentSchoolYear?.id),
      this.buildEnrollmentTrend(currentSchoolYear),
    ]);

    return {
      schoolYear: currentSchoolYear
        ? {
            id: currentSchoolYear.id,
            name: currentSchoolYear.name,
            status: currentSchoolYear.status,
            isActive: currentSchoolYear.isActive,
          }
        : null,
      currentTerm: currentTerm
        ? {
            id: currentTerm.id,
            name: currentTerm.name,
            termNumber: currentTerm.termNumber,
            startDate: currentTerm.startDate.toISOString().slice(0, 10),
            endDate: currentTerm.endDate.toISOString().slice(0, 10),
            status: currentTerm.status,
          }
        : null,
      summary: {
        totalStudents: studentMetrics.totalStudents,
        monthlyNewStudents: studentMetrics.monthlyNewStudents,
        totalTeachers: activeTeachers,
        activeAssignments,
        attendanceRate: attendanceSummary.attendanceRate,
        attendanceDeltaVsPreviousWeek: attendanceSummary.attendanceDeltaVsPreviousWeek,
        parentPortalCount,
        pendingPortalCount,
      },
      charts: {
        attendanceTrend,
        enrollmentTrend,
      },
      recentStudents: recentStudents.map((student) => {
        const currentEnrollment =
          student.enrollments.find(
            (enrollment) =>
              enrollment.isActive &&
              enrollment.status === EnrollmentStatus.ACTIVE &&
              enrollment.schoolYear.isActive,
          ) ?? student.enrollments[0] ?? null;

        return {
          id: student.id,
          fullName: `${student.firstName} ${student.lastName}`.trim(),
          code: student.code,
          gradeName: currentEnrollment?.grade.name ?? null,
          sectionName: currentEnrollment?.section.name ?? null,
          status: student.isActive ? 'ACTIVE' : 'INACTIVE',
        };
      }),
    };
  }

  private async buildStudentMetrics(schoolYearId?: string) {
    if (schoolYearId) {
      const startOfMonth = this.startOfUtcMonth(new Date());
      const endOfMonth = this.endOfUtcMonth(new Date());

      const [totalStudents, monthlyNewStudents] = await Promise.all([
        this.prisma.enrollment.count({
          where: {
            schoolYearId,
            isActive: true,
            status: EnrollmentStatus.ACTIVE,
            student: {
              isActive: true,
            },
          },
        }),
        this.prisma.enrollment.count({
          where: {
            schoolYearId,
            enrollmentDate: {
              gte: startOfMonth,
              lte: endOfMonth,
            },
          },
        }),
      ]);

      return {
        totalStudents,
        monthlyNewStudents,
      };
    }

    const [totalStudents, monthlyNewStudents] = await Promise.all([
      this.prisma.student.count({
        where: {
          isActive: true,
        },
      }),
      this.prisma.student.count({
        where: {
          createdAt: {
            gte: this.startOfUtcMonth(new Date()),
            lte: this.endOfUtcMonth(new Date()),
          },
        },
      }),
    ]);

    return {
      totalStudents,
      monthlyNewStudents,
    };
  }

  private async buildAttendanceSummary(schoolYearId?: string) {
    if (!schoolYearId) {
      return {
        attendanceRate: 0,
        attendanceDeltaVsPreviousWeek: 0,
      };
    }

    const currentWeekRange = this.getRollingWeekRange(0);
    const previousWeekRange = this.getRollingWeekRange(7);

    const [currentWeekRecords, previousWeekRecords, totalRecords, attendedRecords] = await Promise.all([
      this.prisma.attendanceRecord.findMany({
        where: {
          attendanceSession: {
            assignment: {
              schoolYearId,
            },
            attendanceDate: {
              gte: currentWeekRange.start,
              lte: currentWeekRange.end,
            },
          },
        },
        select: {
          status: true,
        },
      }),
      this.prisma.attendanceRecord.findMany({
        where: {
          attendanceSession: {
            assignment: {
              schoolYearId,
            },
            attendanceDate: {
              gte: previousWeekRange.start,
              lte: previousWeekRange.end,
            },
          },
        },
        select: {
          status: true,
        },
      }),
      this.prisma.attendanceRecord.count({
        where: {
          attendanceSession: {
            assignment: {
              schoolYearId,
            },
          },
        },
      }),
      this.prisma.attendanceRecord.count({
        where: {
          attendanceSession: {
            assignment: {
              schoolYearId,
            },
          },
          status: {
            in: [AttendanceStatus.PRESENT, AttendanceStatus.EXCUSED],
          },
        },
      }),
    ]);

    const currentWeekRate = this.computeAttendanceRateFromStatuses(
      currentWeekRecords.map((record) => record.status),
    );
    const previousWeekRate = this.computeAttendanceRateFromStatuses(
      previousWeekRecords.map((record) => record.status),
    );

    return {
      attendanceRate:
        totalRecords > 0 ? Number(((attendedRecords / totalRecords) * 100).toFixed(2)) : 0,
      attendanceDeltaVsPreviousWeek: Number((currentWeekRate - previousWeekRate).toFixed(2)),
    };
  }

  private async buildAttendanceTrend(schoolYearId?: string) {
    const targetDates = this.getLastFiveWeekdays();

    if (!schoolYearId || targetDates.length === 0) {
      return targetDates.map((date) => ({
        day: this.formatWeekday(date),
        attendanceRate: 0,
      }));
    }

    const records = await this.prisma.attendanceRecord.findMany({
      where: {
        attendanceSession: {
          assignment: {
            schoolYearId,
          },
          attendanceDate: {
            gte: targetDates[0],
            lte: targetDates[targetDates.length - 1],
          },
        },
      },
      select: {
        status: true,
        attendanceSession: {
          select: {
            attendanceDate: true,
          },
        },
      },
    });

    return targetDates.map((date) => {
      const dateKey = this.dateKey(date);
      const statuses = records
        .filter((record) => this.dateKey(record.attendanceSession.attendanceDate) === dateKey)
        .map((record) => record.status);

      return {
        day: this.formatWeekday(date),
        attendanceRate: this.computeAttendanceRateFromStatuses(statuses),
      };
    });
  }

  private async buildEnrollmentTrend(
    schoolYear:
      | {
          id: string;
          startDate: Date;
          endDate: Date;
        }
      | null,
  ) {
    if (!schoolYear) {
      return [];
    }

    const timeline = this.getEnrollmentTimeline(schoolYear.startDate, schoolYear.endDate);
    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        schoolYearId: schoolYear.id,
      },
      select: {
        enrollmentDate: true,
      },
      orderBy: [{ enrollmentDate: 'asc' }],
    });

    const countsByMonth = new Map<string, number>();

    for (const enrollment of enrollments) {
      const key = this.monthKey(enrollment.enrollmentDate);
      countsByMonth.set(key, (countsByMonth.get(key) ?? 0) + 1);
    }

    let cumulative = 0;

    return timeline.map((monthDate) => {
      const key = this.monthKey(monthDate);
      const monthlyCount = countsByMonth.get(key) ?? 0;
      cumulative += monthlyCount;

      return {
        month: this.formatMonth(monthDate),
        newStudents: monthlyCount,
        cumulativeStudents: cumulative,
      };
    });
  }

  private getLastFiveWeekdays() {
    const dates: Date[] = [];
    const cursor = this.startOfUtcDay(new Date());

    while (dates.length < 5) {
      const weekday = cursor.getUTCDay();

      if (weekday !== 0 && weekday !== 6) {
        dates.unshift(new Date(cursor));
      }

      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }

    return dates;
  }

  private getRollingWeekRange(offsetDays: number) {
    const end = this.startOfUtcDay(new Date());
    end.setUTCDate(end.getUTCDate() - offsetDays);

    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - 4);

    return { start, end };
  }

  private getEnrollmentTimeline(startDate: Date, endDate: Date) {
    const current = this.startOfUtcMonth(startDate);
    const limit = this.startOfUtcMonth(new Date(Math.min(endDate.getTime(), Date.now())));
    const months: Date[] = [];

    while (current <= limit) {
      months.push(new Date(current));
      current.setUTCMonth(current.getUTCMonth() + 1);
    }

    return months.slice(-6);
  }

  private computeAttendanceRateFromStatuses(statuses: AttendanceStatus[]) {
    if (statuses.length === 0) {
      return 0;
    }

    const attended = statuses.filter(
      (status) => status === AttendanceStatus.PRESENT || status === AttendanceStatus.EXCUSED,
    ).length;

    return Number(((attended / statuses.length) * 100).toFixed(2));
  }

  private formatWeekday(date: Date) {
    const value = SHORT_WEEKDAY_FORMATTER.format(date).replace('.', '');
    return value.charAt(0).toUpperCase() + value.slice(1, 3);
  }

  private formatMonth(date: Date) {
    const value = SHORT_MONTH_FORMATTER.format(date).replace('.', '');
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  private dateKey(date: Date) {
    return date.toISOString().slice(0, 10);
  }

  private monthKey(date: Date) {
    return date.toISOString().slice(0, 7);
  }

  private startOfUtcDay(date: Date) {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  }

  private startOfUtcMonth(date: Date) {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  }

  private endOfUtcMonth(date: Date) {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
  }
}
