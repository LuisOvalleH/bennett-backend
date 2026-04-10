import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ActivityStatus, AcademicTermStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AssignmentsService } from '../assignments/assignments.service';
import { AuditService } from '../audit/audit.service';
import { CreateActivityDto } from './dto/create-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';

@Injectable()
export class ActivitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly assignmentsService: AssignmentsService,
    private readonly auditService: AuditService,
  ) {}

  async getTeacherActivities(userId: string, assignmentId: string) {
    const assignment = await this.assignmentsService.findTeacherAssignmentOrThrow(userId, assignmentId);
    const [terms, activities] = await Promise.all([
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
        },
        orderBy: [{ term: { termNumber: 'asc' } }, { dueDate: 'asc' }, { createdAt: 'asc' }],
        include: {
          term: true,
          _count: {
            select: {
              gradeRecords: true,
            },
          },
        },
      }),
    ]);

    const termSummaries = terms.map((term) => {
      const termActivities = activities.filter((activity) => activity.termId === term.id);
      const totalWeight = termActivities.reduce(
        (sum, activity) => sum + Number(activity.weightPercentage),
        0,
      );

      return {
        id: term.id,
        name: term.name,
        termNumber: term.termNumber,
        startDate: term.startDate.toISOString().slice(0, 10),
        endDate: term.endDate.toISOString().slice(0, 10),
        courseWeightPercentage: Number(term.weightPercentage),
        status: term.status,
        isActive: term.isActive,
        activityCount: termActivities.length,
        configuredWeight: Number(totalWeight.toFixed(2)),
        remainingWeight: Number(Math.max(0, 100 - totalWeight).toFixed(2)),
        configuredUnitPoints: Number(totalWeight.toFixed(2)),
        remainingUnitPoints: Number(Math.max(0, 100 - totalWeight).toFixed(2)),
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
      terms: termSummaries,
      activities: activities.map((activity) => ({
        id: activity.id,
        title: activity.title,
        description: activity.description,
        maxScore: Number(activity.maxScore),
        gradingScalePoints: Number(activity.maxScore),
        unitPoints: Number(activity.weightPercentage),
        weightPercentage: Number(activity.weightPercentage),
        usesSimplePointScale:
          Number(activity.maxScore) === Number(activity.weightPercentage),
        dueDate: activity.dueDate ? activity.dueDate.toISOString().slice(0, 10) : null,
        status: activity.status,
        gradeRecordCount: activity._count.gradeRecords,
        term: {
          id: activity.term.id,
          name: activity.term.name,
          termNumber: activity.term.termNumber,
          status: activity.term.status,
        },
      })),
    };
  }

  async createTeacherActivity(
    userId: string,
    assignmentId: string,
    dto: CreateActivityDto,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const assignment = await this.assignmentsService.findTeacherAssignmentOrThrow(userId, assignmentId);

    if (!assignment.schoolYear.isActive) {
      throw new ForbiddenException('Activities can only be created for the active school year.');
    }

    const term = await this.prisma.academicTerm.findFirst({
      where: {
        id: dto.termId,
        schoolYearId: assignment.schoolYear.id,
        isActive: true,
      },
    });

    if (!term) {
      throw new NotFoundException('Academic unit not found for the selected school year.');
    }

    if (term.status === AcademicTermStatus.CLOSED) {
      throw new ForbiddenException('Closed academic units cannot receive new activities.');
    }

    const normalizedScoring = this.normalizeScoring(dto);
    const dueDate = dto.dueDate ? this.toDateOnly(dto.dueDate) : null;

    if (dueDate && (dueDate < term.startDate || dueDate > term.endDate)) {
      throw new BadRequestException('The activity due date must stay inside the selected academic unit.');
    }

    await this.ensureTermHasCapacity(assignmentId, term.id, normalizedScoring.unitPoints);

    const created = await this.prisma.activity.create({
      data: {
        assignmentId,
        termId: term.id,
        title: dto.title.trim(),
        description: dto.description?.trim(),
        maxScore: new Prisma.Decimal(normalizedScoring.maxScore),
        weightPercentage: new Prisma.Decimal(normalizedScoring.weightPercentage),
        dueDate,
        status: dto.status ?? ActivityStatus.PUBLISHED,
        isActive: true,
      },
      include: {
        term: true,
      },
    });

    await this.auditService.logAction({
      userId,
      action: 'ACTIVITY_CREATED',
      entity: 'Activity',
      entityId: created.id,
      newValues: JSON.stringify({
        assignmentId,
        termId: created.termId,
        termNumber: created.term.termNumber,
        title: created.title,
        maxScore: Number(created.maxScore),
        unitPoints: Number(created.weightPercentage),
        weightPercentage: Number(created.weightPercentage),
      }),
      ipAddress,
      userAgent,
    });

    return this.getTeacherActivities(userId, assignmentId);
  }

  async updateTeacherActivity(
    userId: string,
    activityId: string,
    dto: UpdateActivityDto,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
      include: {
        term: true,
        assignment: {
          include: {
            schoolYear: true,
          },
        },
        gradeRecords: {
          select: {
            score: true,
          },
        },
      },
    });

    if (!activity || !activity.isActive) {
      throw new NotFoundException('Activity not found or inactive.');
    }

    await this.assignmentsService.findTeacherAssignmentOrThrow(userId, activity.assignmentId);

    if (!activity.assignment.schoolYear.isActive) {
      throw new ForbiddenException('Activities can only be edited in the active school year.');
    }

    let term = activity.term;

    if (dto.termId && dto.termId !== activity.termId) {
      if (activity.gradeRecords.length > 0) {
        throw new ConflictException(
          'Activities with recorded grades cannot be moved to another academic unit.',
        );
      }

      const nextTerm = await this.prisma.academicTerm.findFirst({
        where: {
          id: dto.termId,
          schoolYearId: activity.assignment.schoolYear.id,
          isActive: true,
        },
      });

      if (!nextTerm) {
        throw new NotFoundException('Academic unit not found for the selected school year.');
      }

      term = nextTerm;
    }

    if (term.status === AcademicTermStatus.CLOSED) {
      throw new ForbiddenException('Closed academic units cannot receive activity changes.');
    }

    const normalizedScoring = this.normalizeScoring(dto, {
      maxScore: Number(activity.maxScore),
      weightPercentage: Number(activity.weightPercentage),
    });
    const dueDate =
      dto.dueDate === undefined
        ? activity.dueDate
        : dto.dueDate
          ? this.toDateOnly(dto.dueDate)
          : null;

    if (dueDate && (dueDate < term.startDate || dueDate > term.endDate)) {
      throw new BadRequestException('The activity due date must stay inside the selected academic unit.');
    }

    const highestRecordedScore = activity.gradeRecords.reduce(
      (max, record) => Math.max(max, Number(record.score)),
      0,
    );

    if (normalizedScoring.maxScore < highestRecordedScore - 0.0001) {
      throw new ConflictException(
        'The activity cannot be reduced below the highest grade already recorded.',
      );
    }

    await this.ensureTermHasCapacity(
      activity.assignmentId,
      term.id,
      normalizedScoring.unitPoints,
      activity.id,
    );

    const updated = await this.prisma.activity.update({
      where: { id: activity.id },
      data: {
        termId: term.id,
        title: dto.title?.trim() ?? activity.title,
        description:
          dto.description === undefined
            ? activity.description
            : dto.description?.trim() || null,
        maxScore: new Prisma.Decimal(normalizedScoring.maxScore),
        weightPercentage: new Prisma.Decimal(normalizedScoring.weightPercentage),
        dueDate,
        status: dto.status ?? activity.status,
      },
      include: {
        term: true,
      },
    });

    await this.auditService.logAction({
      userId,
      action: 'ACTIVITY_UPDATED',
      entity: 'Activity',
      entityId: updated.id,
      oldValues: JSON.stringify({
        termId: activity.termId,
        title: activity.title,
        description: activity.description,
        maxScore: Number(activity.maxScore),
        unitPoints: Number(activity.weightPercentage),
        dueDate: activity.dueDate ? activity.dueDate.toISOString().slice(0, 10) : null,
        status: activity.status,
      }),
      newValues: JSON.stringify({
        termId: updated.termId,
        title: updated.title,
        description: updated.description,
        maxScore: Number(updated.maxScore),
        unitPoints: Number(updated.weightPercentage),
        dueDate: updated.dueDate ? updated.dueDate.toISOString().slice(0, 10) : null,
        status: updated.status,
      }),
      ipAddress,
      userAgent,
    });

    return this.getTeacherActivities(userId, activity.assignmentId);
  }

  private toDateOnly(value: string) {
    return new Date(`${value}T00:00:00.000Z`);
  }

  private normalizeScoring(
    dto: Pick<CreateActivityDto, 'unitPoints' | 'maxScore' | 'weightPercentage'>,
    fallback?: { maxScore: number; weightPercentage: number },
  ) {
    const rawUnitPoints =
      dto.unitPoints ??
      (dto.maxScore !== undefined && dto.weightPercentage !== undefined && dto.maxScore !== dto.weightPercentage
        ? undefined
        : dto.maxScore ?? dto.weightPercentage);

    if (rawUnitPoints !== undefined && rawUnitPoints !== null) {
      return {
        unitPoints: rawUnitPoints,
        maxScore: rawUnitPoints,
        weightPercentage: rawUnitPoints,
      };
    }

    if (dto.maxScore !== undefined && dto.weightPercentage !== undefined) {
      return {
        unitPoints: dto.weightPercentage,
        maxScore: dto.maxScore,
        weightPercentage: dto.weightPercentage,
      };
    }

    if (fallback) {
      return {
        unitPoints: fallback.weightPercentage,
        maxScore: fallback.maxScore,
        weightPercentage: fallback.weightPercentage,
      };
    }

    throw new BadRequestException(
      'An activity requires a unit point value or a valid legacy score and weight combination.',
    );
  }

  private async ensureTermHasCapacity(
    assignmentId: string,
    termId: string,
    nextUnitPoints: number,
    excludedActivityId?: string,
  ) {
    const configuredWeight = await this.prisma.activity.aggregate({
      where: {
        assignmentId,
        termId,
        isActive: true,
        ...(excludedActivityId ? { id: { not: excludedActivityId } } : {}),
      },
      _sum: {
        weightPercentage: true,
      },
    });

    const nextTotalWeight = Number(configuredWeight._sum.weightPercentage ?? 0) + nextUnitPoints;

    if (nextTotalWeight > 100.0001) {
      throw new ConflictException('The selected unit exceeds 100 total points configured.');
    }
  }
}
