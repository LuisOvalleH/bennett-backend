import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateSubjectDto } from './dto/create-subject.dto';
import { UpdateSubjectDto } from './dto/update-subject.dto';

@Injectable()
export class SubjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateSubjectDto, actorId?: string, ipAddress?: string) {
    try {
      const created = await this.prisma.subject.create({
        data: {
          code: dto.code.trim().toUpperCase(),
          name: dto.name.trim(),
          isActive: dto.isActive ?? true,
        },
      });

      await this.auditService.logAction({
        userId: actorId,
        action: 'SUBJECT_CREATED',
        entity: 'Subject',
        entityId: created.id,
        newValues: JSON.stringify({
          code: created.code,
          name: created.name,
        }),
        ipAddress,
      });

      return created;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A subject with this code or name already exists.');
      }

      throw error;
    }
  }

  findAll() {
    return this.prisma.subject.findMany({
      orderBy: {
        name: 'asc',
      },
      include: {
        _count: {
          select: {
            assignments: true,
          },
        },
      },
    });
  }

  async update(subjectId: string, dto: UpdateSubjectDto, actorId?: string, ipAddress?: string) {
    const existing = await this.prisma.subject.findUnique({
      where: {
        id: subjectId,
      },
    });

    if (!existing) {
      throw new NotFoundException('Subject not found.');
    }

    try {
      const updated = await this.prisma.subject.update({
        where: {
          id: subjectId,
        },
        data: {
          code: dto.code?.trim().toUpperCase(),
          name: dto.name?.trim(),
          isActive: dto.isActive,
        },
      });

      await this.auditService.logAction({
        userId: actorId,
        action: 'SUBJECT_UPDATED',
        entity: 'Subject',
        entityId: updated.id,
        oldValues: JSON.stringify({
          code: existing.code,
          name: existing.name,
          isActive: existing.isActive,
        }),
        newValues: JSON.stringify({
          code: updated.code,
          name: updated.name,
          isActive: updated.isActive,
        }),
        ipAddress,
      });

      return updated;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A subject with this code or name already exists.');
      }

      throw error;
    }
  }

  async updateStatus(subjectId: string, isActive: boolean, actorId?: string, ipAddress?: string) {
    const existing = await this.prisma.subject.findUnique({
      where: {
        id: subjectId,
      },
      include: {
        _count: {
          select: {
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
      throw new NotFoundException('Subject not found.');
    }

    if (!isActive && existing._count.assignments > 0) {
      throw new ConflictException('A subject with active assignments cannot be deactivated.');
    }

    const updated = await this.prisma.subject.update({
      where: {
        id: subjectId,
      },
      data: {
        isActive,
      },
    });

    await this.auditService.logAction({
      userId: actorId,
      action: isActive ? 'SUBJECT_REACTIVATED' : 'SUBJECT_DEACTIVATED',
      entity: 'Subject',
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
