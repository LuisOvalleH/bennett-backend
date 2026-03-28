import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AcademicTermStatus, Prisma, SchoolYearStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ReportsService } from '../reports/reports.service';
import { CreateSchoolYearDto } from './dto/create-school-year.dto';

@Injectable()
export class SchoolYearsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly reportsService: ReportsService,
  ) {}

  async create(dto: CreateSchoolYearDto, actorId?: string, ipAddress?: string) {
    const startDate = this.toDateOnly(dto.startDate);
    const endDate = this.toDateOnly(dto.endDate);

    if (startDate >= endDate) {
      throw new BadRequestException('The school year end date must be after the start date.');
    }

    const normalizedName = dto.name.trim();
    const shouldActivate = dto.isActive || dto.status === SchoolYearStatus.ACTIVE;
    const nextStatus = shouldActivate ? SchoolYearStatus.ACTIVE : dto.status ?? SchoolYearStatus.PLANNED;

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        if (shouldActivate) {
          await tx.schoolYear.updateMany({
            where: {
              isActive: true,
            },
            data: {
              isActive: false,
              status: SchoolYearStatus.CLOSED,
            },
          });
        }

        return tx.schoolYear.create({
          data: {
            name: normalizedName,
            startDate,
            endDate,
            status: nextStatus,
            isActive: shouldActivate,
            terms: {
              create: this.buildDefaultTerms(startDate, endDate, shouldActivate),
            },
          },
          include: {
            terms: {
              orderBy: [{ termNumber: 'asc' }],
            },
          },
        });
      });

      await this.auditService.logAction({
        userId: actorId,
        action: 'SCHOOL_YEAR_CREATED',
        entity: 'SchoolYear',
        entityId: created.id,
        newValues: JSON.stringify({
          name: created.name,
          status: created.status,
          isActive: created.isActive,
        }),
        ipAddress,
      });

      return created;
    } catch (error) {
      this.handleKnownPrismaError(error, 'A school year with this name already exists.');
      throw error;
    }
  }

  findAll() {
    return this.prisma.schoolYear.findMany({
      orderBy: [{ isActive: 'desc' }, { startDate: 'desc' }],
      include: {
        terms: {
          orderBy: [{ termNumber: 'asc' }],
        },
        _count: {
          select: {
            sections: true,
            enrollments: true,
            assignments: true,
          },
        },
      },
    });
  }

  async closeTerm(
    schoolYearId: string,
    termId: string,
    actorId?: string,
    ipAddress?: string,
  ) {
    const schoolYear = await this.prisma.schoolYear.findUnique({
      where: {
        id: schoolYearId,
      },
      include: {
        terms: {
          where: {
            isActive: true,
          },
          orderBy: [{ termNumber: 'asc' }],
        },
      },
    });

    if (!schoolYear) {
      throw new NotFoundException('School year not found.');
    }

    const term = schoolYear.terms.find((item) => item.id === termId);

    if (!term) {
      throw new NotFoundException('Academic unit not found for the selected school year.');
    }

    if (term.status !== AcademicTermStatus.OPEN) {
      throw new BadRequestException('Only the currently open academic unit can be closed.');
    }

    const openTerms = schoolYear.terms.filter((item) => item.status === AcademicTermStatus.OPEN);

    if (openTerms.length !== 1 || openTerms[0].id !== term.id) {
      throw new ConflictException(
        'The school year has an inconsistent unit state. Please review the academic units before closing one.',
      );
    }

    const nextTerm = schoolYear.terms.find((item) => item.termNumber === term.termNumber + 1);

    const updatedSchoolYear = await this.prisma.$transaction(async (tx) => {
      await tx.academicTerm.update({
        where: {
          id: term.id,
        },
        data: {
          status: AcademicTermStatus.CLOSED,
        },
      });

      if (nextTerm) {
        await tx.academicTerm.update({
          where: {
            id: nextTerm.id,
          },
          data: {
            status: AcademicTermStatus.OPEN,
          },
        });
      } else {
        await tx.schoolYear.update({
          where: {
            id: schoolYear.id,
          },
          data: {
            status: SchoolYearStatus.CLOSED,
            isActive: false,
          },
        });
      }

      return tx.schoolYear.findUniqueOrThrow({
        where: {
          id: schoolYear.id,
        },
        include: {
          terms: {
            orderBy: [{ termNumber: 'asc' }],
          },
          _count: {
            select: {
              sections: true,
              enrollments: true,
              assignments: true,
            },
          },
        },
      });
    });

    if (nextTerm) {
      await this.reportsService.createOfficialSnapshotsForTerm(
        schoolYear.id,
        term.id,
        actorId,
        ipAddress,
      );
    } else {
      await this.reportsService.createOfficialSnapshotsForTerm(
        schoolYear.id,
        term.id,
        actorId,
        ipAddress,
      );
      await this.reportsService.createOfficialFinalSnapshotsForSchoolYear(
        schoolYear.id,
        actorId,
        ipAddress,
      );
    }

    await this.auditService.logAction({
      userId: actorId,
      action: 'ACADEMIC_TERM_CLOSED',
      entity: 'AcademicTerm',
      entityId: term.id,
      oldValues: JSON.stringify({
        status: term.status,
      }),
      newValues: JSON.stringify({
        status: AcademicTermStatus.CLOSED,
        nextOpenTermId: nextTerm?.id ?? null,
      }),
      ipAddress,
    });

    return updatedSchoolYear;
  }

  async findActiveOrThrow() {
    const schoolYear = await this.prisma.schoolYear.findFirst({
      where: {
        isActive: true,
      },
    });

    if (!schoolYear) {
      throw new NotFoundException('No active school year was found.');
    }

    return schoolYear;
  }

  private toDateOnly(value: string) {
    return new Date(`${value}T00:00:00.000Z`);
  }

  private buildDefaultTerms(startDate: Date, endDate: Date, isActive: boolean) {
    const totalDays = Math.max(1, this.calculateDaySpan(startDate, endDate));
    const baseSegmentLength = Math.floor(totalDays / 4);
    const remainder = totalDays % 4;
    const terms: Array<{
      name: string;
      termNumber: number;
      startDate: Date;
      endDate: Date;
      weightPercentage: Prisma.Decimal;
      status: AcademicTermStatus;
      isActive: boolean;
    }> = [];

    let currentStart = new Date(startDate);

    for (let index = 0; index < 4; index += 1) {
      const segmentLength = baseSegmentLength + (index < remainder ? 1 : 0);
      const currentEnd =
        index === 3
          ? new Date(endDate)
          : this.addDays(currentStart, Math.max(segmentLength - 1, 0));

      terms.push({
        name: `Unidad ${index + 1}`,
        termNumber: index + 1,
        startDate: new Date(currentStart),
        endDate: new Date(currentEnd),
        weightPercentage: new Prisma.Decimal('25.00'),
        status: isActive && index === 0 ? AcademicTermStatus.OPEN : AcademicTermStatus.PLANNED,
        isActive: true,
      });

      currentStart = this.addDays(currentEnd, 1);
    }

    return terms;
  }

  private calculateDaySpan(startDate: Date, endDate: Date) {
    const millisecondsPerDay = 24 * 60 * 60 * 1000;
    return Math.floor((endDate.getTime() - startDate.getTime()) / millisecondsPerDay) + 1;
  }

  private addDays(date: Date, amount: number) {
    const next = new Date(date);
    next.setUTCDate(next.getUTCDate() + amount);
    return next;
  }

  private handleKnownPrismaError(error: unknown, message: string) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException(message);
    }
  }
}
