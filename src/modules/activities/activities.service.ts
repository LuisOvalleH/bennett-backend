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
        weightPercentage: Number(term.weightPercentage),
        status: term.status,
        isActive: term.isActive,
        activityCount: termActivities.length,
        configuredWeight: Number(totalWeight.toFixed(2)),
        remainingWeight: Number(Math.max(0, 100 - totalWeight).toFixed(2)),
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
        weightPercentage: Number(activity.weightPercentage),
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

    const dueDate = dto.dueDate ? this.toDateOnly(dto.dueDate) : null;

    if (dueDate && (dueDate < term.startDate || dueDate > term.endDate)) {
      throw new BadRequestException('The activity due date must stay inside the selected academic unit.');
    }

    const configuredWeight = await this.prisma.activity.aggregate({
      where: {
        assignmentId,
        termId: term.id,
        isActive: true,
      },
      _sum: {
        weightPercentage: true,
      },
    });

    const nextTotalWeight = Number(configuredWeight._sum.weightPercentage ?? 0) + dto.weightPercentage;

    if (nextTotalWeight > 100.0001) {
      throw new ConflictException('The selected unit exceeds 100% total activity weight.');
    }

    const created = await this.prisma.activity.create({
      data: {
        assignmentId,
        termId: term.id,
        title: dto.title.trim(),
        description: dto.description?.trim(),
        maxScore: new Prisma.Decimal(dto.maxScore),
        weightPercentage: new Prisma.Decimal(dto.weightPercentage),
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
        weightPercentage: Number(created.weightPercentage),
      }),
      ipAddress,
      userAgent,
    });

    return this.getTeacherActivities(userId, assignmentId);
  }

  private toDateOnly(value: string) {
    return new Date(`${value}T00:00:00.000Z`);
  }
}
