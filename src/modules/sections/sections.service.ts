import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';

@Injectable()
export class SectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateSectionDto, actorId?: string, ipAddress?: string) {
    const [grade, schoolYear] = await Promise.all([
      this.prisma.grade.findUnique({ where: { id: dto.gradeId } }),
      this.prisma.schoolYear.findUnique({ where: { id: dto.schoolYearId } }),
    ]);

    if (!grade) {
      throw new NotFoundException('Grade not found.');
    }

    if (!schoolYear) {
      throw new NotFoundException('School year not found.');
    }

    if (!grade.isActive) {
      throw new BadRequestException('Sections cannot be created on inactive grades.');
    }

    try {
      const created = await this.prisma.section.create({
        data: {
          name: dto.name.trim().toUpperCase(),
          gradeId: dto.gradeId,
          schoolYearId: dto.schoolYearId,
          capacity: dto.capacity,
          isActive: dto.isActive ?? true,
        },
        include: {
          grade: true,
          schoolYear: true,
        },
      });

      await this.auditService.logAction({
        userId: actorId,
        action: 'SECTION_CREATED',
        entity: 'Section',
        entityId: created.id,
        newValues: JSON.stringify({
          name: created.name,
          grade: created.grade.name,
          schoolYear: created.schoolYear.name,
        }),
        ipAddress,
      });

      return created;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          'A section with this name already exists for the selected grade and school year.',
        );
      }

      throw error;
    }
  }

  findAll(schoolYearId?: string, gradeId?: string) {
    return this.prisma.section.findMany({
      where: {
        schoolYearId,
        gradeId,
      },
      orderBy: [{ schoolYear: { startDate: 'desc' } }, { grade: { level: 'asc' } }, { name: 'asc' }],
      include: {
        grade: true,
        schoolYear: true,
        _count: {
          select: {
            enrollments: true,
            assignments: true,
          },
        },
      },
    });
  }

  async update(sectionId: string, dto: UpdateSectionDto, actorId?: string, ipAddress?: string) {
    const existing = await this.prisma.section.findUnique({
      where: {
        id: sectionId,
      },
      include: {
        grade: true,
        schoolYear: true,
        _count: {
          select: {
            enrollments: true,
            assignments: true,
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Section not found.');
    }

    const targetGradeId = dto.gradeId ?? existing.gradeId;
    const targetSchoolYearId = dto.schoolYearId ?? existing.schoolYearId;
    const isStructuralChange =
      targetGradeId !== existing.gradeId || targetSchoolYearId !== existing.schoolYearId;

    if (isStructuralChange && (existing._count.enrollments > 0 || existing._count.assignments > 0)) {
      throw new ConflictException(
        'A section with enrollments or assignments cannot change grade or school year.',
      );
    }

    if (isStructuralChange) {
      const [grade, schoolYear] = await Promise.all([
        this.prisma.grade.findUnique({ where: { id: targetGradeId } }),
        this.prisma.schoolYear.findUnique({ where: { id: targetSchoolYearId } }),
      ]);

      if (!grade || !grade.isActive) {
        throw new NotFoundException('Grade not found or inactive.');
      }

      if (!schoolYear) {
        throw new NotFoundException('School year not found.');
      }
    }

    try {
      const updated = await this.prisma.section.update({
        where: {
          id: sectionId,
        },
        data: {
          name: dto.name?.trim().toUpperCase(),
          gradeId: dto.gradeId,
          schoolYearId: dto.schoolYearId,
          capacity: dto.capacity,
          isActive: dto.isActive,
        },
        include: {
          grade: true,
          schoolYear: true,
        },
      });

      await this.auditService.logAction({
        userId: actorId,
        action: 'SECTION_UPDATED',
        entity: 'Section',
        entityId: updated.id,
        oldValues: JSON.stringify({
          name: existing.name,
          gradeId: existing.gradeId,
          schoolYearId: existing.schoolYearId,
          capacity: existing.capacity,
          isActive: existing.isActive,
        }),
        newValues: JSON.stringify({
          name: updated.name,
          gradeId: updated.gradeId,
          schoolYearId: updated.schoolYearId,
          capacity: updated.capacity,
          isActive: updated.isActive,
        }),
        ipAddress,
      });

      return updated;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          'A section with this name already exists for the selected grade and school year.',
        );
      }

      throw error;
    }
  }

  async updateStatus(sectionId: string, isActive: boolean, actorId?: string, ipAddress?: string) {
    const existing = await this.prisma.section.findUnique({
      where: {
        id: sectionId,
      },
      include: {
        _count: {
          select: {
            enrollments: {
              where: {
                isActive: true,
                status: 'ACTIVE',
              },
            },
            assignments: {
              where: {
                isActive: true,
              },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Section not found.');
    }

    if (!isActive && (existing._count.enrollments > 0 || existing._count.assignments > 0)) {
      throw new ConflictException(
        'A section with active enrollments or active assignments cannot be deactivated.',
      );
    }

    const updated = await this.prisma.section.update({
      where: {
        id: sectionId,
      },
      data: {
        isActive,
      },
    });

    await this.auditService.logAction({
      userId: actorId,
      action: isActive ? 'SECTION_REACTIVATED' : 'SECTION_DEACTIVATED',
      entity: 'Section',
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
}
