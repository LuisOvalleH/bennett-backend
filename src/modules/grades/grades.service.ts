import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateGradeDto } from './dto/create-grade.dto';
import { UpdateGradeDto } from './dto/update-grade.dto';

@Injectable()
export class GradesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateGradeDto, actorId?: string, ipAddress?: string) {
    try {
      const created = await this.prisma.grade.create({
        data: {
          code: dto.code.trim().toUpperCase(),
          name: dto.name.trim(),
          academicStage: dto.academicStage,
          isActive: dto.isActive ?? true,
        },
      });

      await this.auditService.logAction({
        userId: actorId,
        action: 'GRADE_CREATED',
        entity: 'Grade',
        entityId: created.id,
        newValues: JSON.stringify({
          code: created.code,
          name: created.name,
          academicStage: created.academicStage,
        }),
        ipAddress,
      });

      return created;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A grade with this code or name already exists.');
      }

      throw error;
    }
  }

  findAll() {
    return this.prisma.grade.findMany({
      orderBy: [{ academicStage: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: {
            sections: true,
            enrollments: true,
          },
        },
      },
    });
  }

  async update(id: string, dto: UpdateGradeDto, actorId?: string, ipAddress?: string) {
    const existing = await this.prisma.grade.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Grade not found.');
    }

    try {
      const updated = await this.prisma.grade.update({
        where: { id },
        data: {
          code: dto.code?.trim().toUpperCase(),
          name: dto.name?.trim(),
          academicStage: dto.academicStage,
          isActive: dto.isActive,
        },
      });

      await this.auditService.logAction({
        userId: actorId,
        action: 'GRADE_UPDATED',
        entity: 'Grade',
        entityId: updated.id,
        oldValues: JSON.stringify({
          code: existing.code,
          name: existing.name,
          academicStage: existing.academicStage,
          isActive: existing.isActive,
        }),
        newValues: JSON.stringify({
          code: updated.code,
          name: updated.name,
          academicStage: updated.academicStage,
          isActive: updated.isActive,
        }),
        ipAddress,
      });

      return updated;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A grade with this code or name already exists.');
      }

      throw error;
    }
  }

  async updateStatus(id: string, isActive: boolean, actorId?: string, ipAddress?: string) {
    const existing = await this.prisma.grade.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            sections: {
              where: {
                isActive: true,
              },
            },
            enrollments: {
              where: {
                isActive: true,
                status: 'ACTIVE',
              },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Grade not found.');
    }

    if (!isActive && (existing._count.sections > 0 || existing._count.enrollments > 0)) {
      throw new ConflictException(
        'A grade with active sections or active enrollments cannot be deactivated.',
      );
    }

    const updated = await this.prisma.grade.update({
      where: { id },
      data: {
        isActive,
      },
    });

    await this.auditService.logAction({
      userId: actorId,
      action: isActive ? 'GRADE_REACTIVATED' : 'GRADE_DEACTIVATED',
      entity: 'Grade',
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
