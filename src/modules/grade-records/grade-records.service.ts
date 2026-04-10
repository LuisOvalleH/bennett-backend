import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AcademicTermStatus, ActivityStatus, Prisma } from '@prisma/client';
import {
  computeWeightedActivityAverage,
  computeWeightedTermAverage,
} from '../../common/utils/gradebook.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AssignmentsService } from '../assignments/assignments.service';
import { AuditService } from '../audit/audit.service';
import { ParentsService } from '../parents/parents.service';
import { CreateGradeRecordDto } from './dto/create-grade-record.dto';

@Injectable()
export class GradeRecordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parentsService: ParentsService,
    private readonly assignmentsService: AssignmentsService,
    private readonly auditService: AuditService,
  ) {}

  async getTeacherGradebook(userId: string, assignmentId: string) {
    const assignment = await this.assignmentsService.findTeacherAssignmentOrThrow(userId, assignmentId);
    const [terms, activities, enrollments] = await Promise.all([
      this.prisma.academicTerm.findMany({
        where: {
          schoolYearId: assignment.schoolYear.id,
          isActive: true,
        },
        orderBy: [{ termNumber: 'asc' }],
      }),
      this.prisma.activity.findMany({
        where: {
          assignmentId,
          isActive: true,
          status: {
            not: ActivityStatus.ARCHIVED,
          },
        },
        orderBy: [{ term: { termNumber: 'asc' } }, { dueDate: 'asc' }, { createdAt: 'asc' }],
        include: {
          term: true,
          gradeRecords: true,
        },
      }),
      this.assignmentsService.findActiveEnrollmentsForAssignment(
        assignment.schoolYear.id,
        assignment.section.id,
      ),
    ]);

    const activitiesByTerm = new Map<string, typeof activities>();

    for (const term of terms) {
      activitiesByTerm.set(
        term.id,
        activities.filter((activity) => activity.termId === term.id),
      );
    }

    const students = enrollments.map((enrollment) => {
      const gradesByActivityId = new Map(
        activities.flatMap((activity) =>
          activity.gradeRecords
            .filter((record) => record.enrollmentId === enrollment.id)
            .map((record) => [activity.id, record] as const),
        ),
      );

      const termSummaries = terms.map((term) => {
        const termActivities = activitiesByTerm.get(term.id) ?? [];
        return {
          termId: term.id,
          termNumber: term.termNumber,
          average: computeWeightedActivityAverage(
            termActivities.map((activity) => ({
              id: activity.id,
              maxScore: Number(activity.maxScore),
              weightPercentage: Number(activity.weightPercentage),
            })),
            new Map(
              [...gradesByActivityId.entries()].map(([activityId, record]) => [
                activityId,
                Number(record.score),
              ]),
            ),
          ),
        };
      });

      const finalAverage = computeWeightedTermAverage(
        termSummaries,
        terms.map((term) => ({
          id: term.id,
          weightPercentage: Number(term.weightPercentage),
        })),
      );

      return {
        enrollmentId: enrollment.id,
        studentId: enrollment.student.id,
        studentCode: enrollment.student.code,
        studentName: `${enrollment.student.firstName} ${enrollment.student.lastName}`.trim(),
        grades: activities.map((activity) => {
          const gradeRecord = gradesByActivityId.get(activity.id);

          return {
            activityId: activity.id,
            score: gradeRecord ? Number(gradeRecord.score) : null,
            feedback: gradeRecord?.feedback ?? null,
          };
        }),
        termSummaries,
        finalAverage,
        passingStatus:
          finalAverage === null ? 'PENDING' : finalAverage >= 60 ? 'PASSING' : 'FAILING',
      };
    });

    const completedStudents = students.filter((student) => student.finalAverage !== null);
    const classAverage =
      completedStudents.length > 0
        ? Number(
            (
              completedStudents.reduce(
                (sum, student) => sum + (student.finalAverage ?? 0),
                0,
              ) / completedStudents.length
            ).toFixed(2),
          )
        : null;

    return {
      assignment: {
        id: assignment.id,
        title: assignment.title,
        subject: assignment.subject,
        section: assignment.section,
        schoolYear: assignment.schoolYear,
      },
      terms: terms.map((term) => ({
        id: term.id,
        name: term.name,
        termNumber: term.termNumber,
        startDate: term.startDate.toISOString().slice(0, 10),
        endDate: term.endDate.toISOString().slice(0, 10),
        courseWeightPercentage: Number(term.weightPercentage),
        status: term.status,
        activityCount: (activitiesByTerm.get(term.id) ?? []).length,
        configuredWeight: Number(
          (
            activitiesByTerm.get(term.id) ?? []
          ).reduce((sum, activity) => sum + Number(activity.weightPercentage), 0).toFixed(2),
        ),
        configuredUnitPoints: Number(
          (
            activitiesByTerm.get(term.id) ?? []
          ).reduce((sum, activity) => sum + Number(activity.weightPercentage), 0).toFixed(2),
        ),
      })),
      activities: activities.map((activity) => ({
        id: activity.id,
        title: activity.title,
        maxScore: Number(activity.maxScore),
        gradingScalePoints: Number(activity.maxScore),
        unitPoints: Number(activity.weightPercentage),
        weightPercentage: Number(activity.weightPercentage),
        usesSimplePointScale:
          Number(activity.maxScore) === Number(activity.weightPercentage),
        dueDate: activity.dueDate ? activity.dueDate.toISOString().slice(0, 10) : null,
        status: activity.status,
        term: {
          id: activity.term.id,
          name: activity.term.name,
          termNumber: activity.term.termNumber,
          status: activity.term.status,
        },
      })),
      students,
      summary: {
        studentCount: students.length,
        classAverage,
      },
    };
  }

  async getParentGradeSummary(userId: string, studentId?: string) {
    const context = await this.parentsService.resolvePortalContext(userId, studentId);
    const selectedStudent = context.selectedStudent;

    if (!selectedStudent?.currentEnrollment) {
      return {
        parent: context.parent,
        selectedStudentId: selectedStudent?.id ?? null,
        children: context.children,
        summary: {
          overallAverage: null as number | null,
          gradedCoursesCount: 0,
          totalCoursesCount: 0,
        },
        courses: [],
      };
    }

    const assignments = await this.prisma.teacherSubjectAssignment.findMany({
      where: {
        isActive: true,
        schoolYearId: selectedStudent.currentEnrollment.schoolYearId,
        sectionId: selectedStudent.currentEnrollment.sectionId,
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
          },
          orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
          include: {
            term: true,
            gradeRecords: {
              where: {
                enrollmentId: selectedStudent.currentEnrollment.id,
              },
              select: {
                id: true,
                score: true,
              },
            },
          },
        },
      },
    });

    const courses = assignments.map((assignment) => {
      const termMap = new Map<number, number[]>();
      let weightedScore = 0;
      let appliedWeight = 0;
      let gradedActivities = 0;

      for (const activity of assignment.activities) {
        const gradeRecord = activity.gradeRecords[0];

        if (!gradeRecord) {
          continue;
        }

        const score = Number(gradeRecord.score);
        const maxScore = Number(activity.maxScore);
        const weight = Number(activity.weightPercentage);
        const normalizedPercentage = maxScore > 0 ? (score / maxScore) * 100 : 0;

        gradedActivities += 1;

        if (activity.term) {
          const currentTermScores = termMap.get(activity.term.termNumber) ?? [];
          currentTermScores.push(Number(normalizedPercentage.toFixed(2)));
          termMap.set(activity.term.termNumber, currentTermScores);
        }

        if (weight > 0) {
          weightedScore += (normalizedPercentage * weight) / 100;
          appliedWeight += weight;
        }
      }

      const termAverages = [...termMap.entries()]
        .sort(([left], [right]) => left - right)
        .map(([termNumber, scores]) => ({
          termNumber,
          average: Number((scores.reduce((sum, value) => sum + value, 0) / scores.length).toFixed(2)),
        }));

      const overallAverage =
        appliedWeight > 0 ? Number(((weightedScore / appliedWeight) * 100).toFixed(2)) : null;

      return {
        assignmentId: assignment.id,
        subject: assignment.subject,
        teacherName: `${assignment.teacher.user.firstName} ${assignment.teacher.user.lastName}`.trim(),
        gradedActivitiesCount: gradedActivities,
        totalActivitiesCount: assignment.activities.length,
        overallAverage,
        termAverages,
        activities: assignment.activities.map((activity) => {
          const gradeRecord = activity.gradeRecords[0];

          return {
            id: activity.id,
            title: activity.title,
            dueDate: activity.dueDate ? activity.dueDate.toISOString().slice(0, 10) : null,
            gradingScalePoints: Number(activity.maxScore),
            unitPoints: Number(activity.weightPercentage),
            term: activity.term
              ? {
                  id: activity.term.id,
                  name: activity.term.name,
                  termNumber: activity.term.termNumber,
                  status: activity.term.status,
                }
              : null,
            score: gradeRecord ? Number(gradeRecord.score) : null,
            feedback: null,
          };
        }),
      };
    });

    const gradedCourses = courses.filter((course) => course.overallAverage !== null);
    const overallAverage =
      gradedCourses.length > 0
        ? Number(
            (
              gradedCourses.reduce(
                (sum, course) => sum + (course.overallAverage ?? 0),
                0,
              ) / gradedCourses.length
            ).toFixed(2),
          )
        : null;

    return {
      parent: context.parent,
      selectedStudentId: selectedStudent.id,
      children: context.children,
      summary: {
        overallAverage,
        gradedCoursesCount: gradedCourses.length,
        totalCoursesCount: courses.length,
      },
      courses,
    };
  }

  async saveTeacherActivityGrades(userId: string, activityId: string, dto: CreateGradeRecordDto) {
    const activity = await this.prisma.activity.findUnique({
      where: {
        id: activityId,
      },
      include: {
        term: true,
        assignment: {
          include: {
            teacher: {
              select: {
                id: true,
                userId: true,
              },
            },
            section: {
              select: {
                id: true,
              },
            },
            schoolYear: {
              select: {
                id: true,
              },
            },
          },
        },
        gradeRecords: {
          select: {
            enrollmentId: true,
            score: true,
            feedback: true,
          },
        },
      },
    });

    if (!activity || !activity.isActive) {
      throw new NotFoundException('Activity not found or inactive.');
    }

    const assignment = await this.assignmentsService.findTeacherAssignmentOrThrow(
      userId,
      activity.assignmentId,
    );

    if (activity.term.status === AcademicTermStatus.CLOSED) {
      throw new ForbiddenException('Closed academic units cannot receive grade changes.');
    }

    const activeEnrollments = await this.assignmentsService.findActiveEnrollmentsForAssignment(
      activity.assignment.schoolYear.id,
      activity.assignment.section.id,
    );
    const allowedEnrollmentIds = new Set(activeEnrollments.map((enrollment) => enrollment.id));
    const submittedIds = new Set<string>();

    for (const record of dto.records) {
      if (submittedIds.has(record.enrollmentId)) {
        throw new BadRequestException('Grade records cannot repeat the same enrollment.');
      }

      submittedIds.add(record.enrollmentId);

      if (!allowedEnrollmentIds.has(record.enrollmentId)) {
        throw new BadRequestException('Grades can only be recorded for actively enrolled students.');
      }

      if (record.score > Number(activity.maxScore)) {
        throw new BadRequestException('A grade cannot exceed the maximum score of the activity.');
      }
    }

    const previousRecords = activity.gradeRecords.map((record) => ({
      enrollmentId: record.enrollmentId,
      score: Number(record.score),
      feedback: record.feedback,
    }));

    await this.prisma.$transaction(
      dto.records.map((record) =>
        this.prisma.gradeRecord.upsert({
          where: {
            activityId_enrollmentId: {
              activityId,
              enrollmentId: record.enrollmentId,
            },
          },
          update: {
            score: new Prisma.Decimal(record.score),
            feedback: record.feedback?.trim() || null,
            gradedAt: new Date(),
            gradedByTeacherId: assignment.teacher.id,
          },
          create: {
            activityId,
            enrollmentId: record.enrollmentId,
            score: new Prisma.Decimal(record.score),
            feedback: record.feedback?.trim() || null,
            gradedAt: new Date(),
            gradedByTeacherId: assignment.teacher.id,
          },
        }),
      ),
    );

    await this.auditService.logAction({
      userId,
      action: 'GRADE_RECORDS_UPSERTED',
      entity: 'Activity',
      entityId: activity.id,
      oldValues: JSON.stringify(previousRecords),
      newValues: JSON.stringify(
        dto.records
          .map((record) => ({
            enrollmentId: record.enrollmentId,
            score: record.score,
            feedback: record.feedback?.trim() || null,
          }))
          .sort((left, right) => left.enrollmentId.localeCompare(right.enrollmentId)),
      ),
    });

    return this.getTeacherGradebook(userId, activity.assignmentId);
  }
}
