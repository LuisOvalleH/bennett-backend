import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Parent, Prisma, RoleName, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ActivateParentPortalDto } from './dto/activate-parent-portal.dto';
import { UpdateParentDto } from './dto/update-parent.dto';

@Injectable()
export class ParentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAllForAdmin() {
    const parents = await this.prisma.parent.findMany({
      include: this.adminParentInclude,
      orderBy: [{ createdAt: 'desc' }],
    });

    return parents.map((parent) => this.serializeAdminParent(parent));
  }

  async getPortalProfile(userId: string, studentId?: string) {
    const context = await this.resolvePortalContext(userId, studentId);

    return {
      parent: context.parent,
      selectedStudentId: context.selectedStudent?.id ?? null,
      children: context.children.map((child) => ({
        id: child.id,
        code: child.code,
        fullName: child.fullName,
        relationship: child.relationship,
        currentEnrollment: child.currentEnrollment,
      })),
    };
  }

  async findCurrentParentOrThrow(userId: string) {
    const parent = await this.prisma.parent.findFirst({
      where: {
        userId,
        isActive: true,
        user: {
          isActive: true,
          status: UserStatus.ACTIVE,
        },
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            phone: true,
          },
        },
        studentLinks: {
          where: {
            isActive: true,
          },
          include: {
            student: {
              select: {
                id: true,
                code: true,
                firstName: true,
                lastName: true,
                enrollments: {
                  where: {
                    isActive: true,
                    status: 'ACTIVE',
                    schoolYear: {
                      isActive: true,
                    },
                  },
                  include: {
                    grade: {
                      select: {
                        id: true,
                        name: true,
                      },
                    },
                    section: {
                      select: {
                        id: true,
                        name: true,
                      },
                    },
                    schoolYear: {
                      select: {
                        id: true,
                        name: true,
                        isActive: true,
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

    if (!parent) {
      throw new NotFoundException('Parent profile not found for the authenticated user.');
    }

    return parent;
  }

  async activatePortalAccess(
    parentId: string,
    input: ActivateParentPortalDto,
    actorId?: string,
    ipAddress?: string,
  ) {
    const parent = await this.prisma.parent.findUnique({
      where: {
        id: parentId,
      },
      include: this.adminParentInclude,
    });

    if (!parent || !parent.isActive) {
      throw new NotFoundException('Guardian profile not found or inactive.');
    }

    if (parent.userId) {
      throw new ConflictException('This guardian already has portal access linked.');
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    const normalizedPhone = input.phone?.trim() || parent.phonePrimary || undefined;
    const normalizedAddress = input.address?.trim() || parent.address || undefined;

    const [existingUser, conflictingParent] = await Promise.all([
      this.prisma.user.findUnique({
        where: {
          email: normalizedEmail,
        },
      }),
      this.prisma.parent.findFirst({
        where: {
          id: {
            not: parent.id,
          },
          OR: [
            { email: normalizedEmail },
            ...(normalizedPhone ? [{ phonePrimary: normalizedPhone }] : []),
          ],
        },
      }),
    ]);

    if (existingUser) {
      throw new ConflictException('A portal user with this email already exists.');
    }

    if (conflictingParent) {
      throw new ConflictException(
        'Another guardian profile already uses this email or primary phone number.',
      );
    }

    const activatedParent = await this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email: normalizedEmail,
          firstName: parent.firstName,
          lastName: parent.lastName,
          phone: normalizedPhone,
          role: RoleName.PARENT,
          status: UserStatus.ACTIVE,
          isActive: true,
          passwordHash: await argon2.hash(input.password),
        },
      });

      return tx.parent.update({
        where: {
          id: parent.id,
        },
        data: {
          userId: createdUser.id,
          email: normalizedEmail,
          phonePrimary: normalizedPhone,
          address: normalizedAddress,
          isActive: true,
        },
        include: this.adminParentInclude,
      });
    });

    await this.auditService.logAction({
      userId: actorId,
      action: 'PARENT_PORTAL_ACTIVATED',
      entity: 'Parent',
      entityId: activatedParent.id,
      oldValues: JSON.stringify({
        userId: parent.userId,
        email: parent.email,
        phonePrimary: parent.phonePrimary,
      }),
      newValues: JSON.stringify({
        userId: activatedParent.userId,
        email: activatedParent.email,
        phonePrimary: activatedParent.phonePrimary,
      }),
      ipAddress,
    });

    return this.serializeAdminParent(activatedParent);
  }

  async update(parentId: string, input: UpdateParentDto, actorId?: string, ipAddress?: string) {
    const current = await this.prisma.parent.findUnique({
      where: {
        id: parentId,
      },
      include: this.adminParentInclude,
    });

    if (!current) {
      throw new NotFoundException('Guardian profile not found.');
    }

    const normalizedEmail =
      input.email === undefined ? undefined : input.email?.trim().toLowerCase() || null;
    const normalizedPrimaryPhone =
      input.phonePrimary === undefined ? undefined : input.phonePrimary?.trim() || null;
    const normalizedSecondaryPhone =
      input.phoneSecondary === undefined ? undefined : input.phoneSecondary?.trim() || null;
    const normalizedAddress =
      input.address === undefined ? undefined : input.address?.trim() || null;

    if (current.userId && normalizedEmail === null) {
      throw new BadRequestException('Parents with portal access must keep a valid email address.');
    }

    if (normalizedEmail) {
      const existingUser = await this.prisma.user.findUnique({
        where: {
          email: normalizedEmail,
        },
      });

      if (existingUser && existingUser.id !== current.userId) {
        throw new ConflictException('A portal user with this email already exists.');
      }
    }

    if (normalizedEmail || normalizedPrimaryPhone) {
      const conflictingParent = await this.prisma.parent.findFirst({
        where: {
          id: {
            not: parentId,
          },
          OR: [
            ...(normalizedEmail ? [{ email: normalizedEmail }] : []),
            ...(normalizedPrimaryPhone ? [{ phonePrimary: normalizedPrimaryPhone }] : []),
          ],
        },
      });

      if (conflictingParent) {
        throw new ConflictException(
          'Another guardian profile already uses this email or primary phone number.',
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextParent = await tx.parent.update({
        where: {
          id: parentId,
        },
        data: {
          firstName: input.firstName?.trim(),
          lastName: input.lastName?.trim(),
          email: normalizedEmail,
          phonePrimary: normalizedPrimaryPhone,
          phoneSecondary: normalizedSecondaryPhone,
          address: normalizedAddress,
        },
        include: this.adminParentInclude,
      });

      if (current.userId) {
        await tx.user.update({
          where: {
            id: current.userId,
          },
          data: {
            email:
              normalizedEmail === undefined || normalizedEmail === null
                ? undefined
                : normalizedEmail,
            firstName: input.firstName?.trim(),
            lastName: input.lastName?.trim(),
            phone: normalizedPrimaryPhone === undefined ? undefined : normalizedPrimaryPhone,
          },
        });
      }

      return tx.parent.findUniqueOrThrow({
        where: {
          id: parentId,
        },
        include: this.adminParentInclude,
      });
    });

    await this.auditService.logAction({
      userId: actorId,
      action: 'PARENT_UPDATED',
      entity: 'Parent',
      entityId: updated.id,
      oldValues: JSON.stringify({
        firstName: current.firstName,
        lastName: current.lastName,
        email: current.email,
        phonePrimary: current.phonePrimary,
        phoneSecondary: current.phoneSecondary,
        address: current.address,
      }),
      newValues: JSON.stringify({
        firstName: updated.firstName,
        lastName: updated.lastName,
        email: updated.email,
        phonePrimary: updated.phonePrimary,
        phoneSecondary: updated.phoneSecondary,
        address: updated.address,
      }),
      ipAddress,
    });

    return this.serializeAdminParent(updated);
  }

  async updateStatus(parentId: string, isActive: boolean, actorId?: string, ipAddress?: string) {
    const current = await this.prisma.parent.findUnique({
      where: {
        id: parentId,
      },
      include: this.adminParentInclude,
    });

    if (!current) {
      throw new NotFoundException('Guardian profile not found.');
    }

    if (!isActive) {
      await this.ensureParentCanBeDeactivated(parentId);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextParent = await tx.parent.update({
        where: {
          id: parentId,
        },
        data: {
          isActive,
        },
        include: this.adminParentInclude,
      });

      if (current.userId) {
        await tx.user.update({
          where: {
            id: current.userId,
          },
          data: {
            isActive,
            status: isActive ? UserStatus.ACTIVE : UserStatus.INACTIVE,
          },
        });
      }

      return nextParent;
    });

    await this.auditService.logAction({
      userId: actorId,
      action: isActive ? 'PARENT_REACTIVATED' : 'PARENT_DEACTIVATED',
      entity: 'Parent',
      entityId: updated.id,
      oldValues: JSON.stringify({
        isActive: current.isActive,
        portalUserActive: current.user?.isActive ?? null,
      }),
      newValues: JSON.stringify({
        isActive: updated.isActive,
        portalUserActive: current.user ? isActive : null,
      }),
      ipAddress,
    });

    return this.serializeAdminParent(updated);
  }

  async resolvePortalContext(userId: string, studentId?: string) {
    const parent = await this.findCurrentParentOrThrow(userId);
    const parentSummary = {
      id: parent.id,
      fullName: `${parent.user?.firstName ?? parent.firstName} ${parent.user?.lastName ?? parent.lastName}`.trim(),
      email: parent.user?.email ?? parent.email,
      phonePrimary: parent.user?.phone ?? parent.phonePrimary,
    };

    const children = parent.studentLinks.map((link) => {
      const activeEnrollment = link.student.enrollments.find(
        (enrollment) =>
          enrollment.isActive &&
          enrollment.status === 'ACTIVE' &&
          enrollment.schoolYear.isActive,
      );

      return {
        id: link.student.id,
        code: link.student.code,
        fullName: `${link.student.firstName} ${link.student.lastName}`.trim(),
        relationship: link.relationship,
        currentEnrollment: activeEnrollment
          ? {
              id: activeEnrollment.id,
              schoolYearId: activeEnrollment.schoolYear.id,
              sectionId: activeEnrollment.section.id,
              gradeId: activeEnrollment.grade.id,
              schoolYear: activeEnrollment.schoolYear,
              grade: activeEnrollment.grade,
              section: activeEnrollment.section,
            }
          : null,
      };
    });

    const selectedStudent =
      studentId
        ? children.find((child) => child.id === studentId)
        : children.find((child) => !!child.currentEnrollment) ?? children[0] ?? null;

    if (studentId && !selectedStudent) {
      throw new NotFoundException('Student not linked to the authenticated parent.');
    }

    return {
      parent: parentSummary,
      children,
      selectedStudent,
    };
  }

  async findExistingByContact(email?: string, phonePrimary?: string): Promise<Parent | null> {
    const normalizedEmail = email?.trim().toLowerCase();
    const normalizedPhone = phonePrimary?.trim();
    const orFilters: Prisma.ParentWhereInput[] = [];

    if (normalizedEmail) {
      orFilters.push({ email: normalizedEmail });
      orFilters.push({
        user: {
          email: normalizedEmail,
        },
      });
    }

    if (normalizedPhone) {
      orFilters.push({ phonePrimary: normalizedPhone });
    }

    if (orFilters.length === 0) {
      return null;
    }

    return this.prisma.parent.findFirst({
      where: {
        OR: orFilters,
      },
    });
  }

  private async ensureParentCanBeDeactivated(parentId: string) {
    const activePrimaryLinks = await this.prisma.studentParent.findMany({
      where: {
        parentId,
        isActive: true,
        isPrimaryGuardian: true,
        student: {
          isActive: true,
          deletedAt: null,
        },
      },
      select: {
        studentId: true,
      },
    });

    for (const link of activePrimaryLinks) {
      const alternativePrimaryGuardian = await this.prisma.studentParent.findFirst({
        where: {
          studentId: link.studentId,
          parentId: {
            not: parentId,
          },
          isActive: true,
          isPrimaryGuardian: true,
          parent: {
            isActive: true,
          },
        },
        select: {
          id: true,
        },
      });

      if (!alternativePrimaryGuardian) {
        throw new ConflictException(
          'This guardian is the only active primary guardian for at least one linked student.',
        );
      }
    }
  }

  private serializeAdminParent(
    parent: Prisma.ParentGetPayload<{
      include: typeof ParentsService.prototype.adminParentInclude;
    }>,
  ) {
    const activeStudents = parent.studentLinks
      .filter((link) => link.isActive)
      .map((link) => {
        const activeEnrollment = link.student.enrollments.find(
          (enrollment) =>
            enrollment.isActive &&
            enrollment.status === 'ACTIVE' &&
            enrollment.schoolYear.isActive,
        );

        return {
          id: link.student.id,
          code: link.student.code,
          fullName: `${link.student.firstName} ${link.student.lastName}`.trim(),
          relationship: link.relationship,
          currentEnrollment: activeEnrollment
            ? {
                schoolYear: activeEnrollment.schoolYear,
                grade: activeEnrollment.grade,
                section: activeEnrollment.section,
              }
            : null,
        };
      });

    return {
      id: parent.id,
      firstName: parent.firstName,
      lastName: parent.lastName,
      fullName: `${parent.firstName} ${parent.lastName}`.trim(),
      email: parent.user?.email ?? parent.email,
      phonePrimary: parent.user?.phone ?? parent.phonePrimary,
      phoneSecondary: parent.phoneSecondary,
      address: parent.address,
      isActive: parent.isActive,
      hasPortalAccess: !!parent.userId,
      portalUser: parent.user
        ? {
            id: parent.user.id,
            email: parent.user.email,
            phone: parent.user.phone,
            status: parent.user.status,
            isActive: parent.user.isActive,
          }
        : null,
      linkedStudents: activeStudents,
      linkedStudentsCount: activeStudents.length,
      createdAt: parent.createdAt,
      updatedAt: parent.updatedAt,
    };
  }

  private readonly adminParentInclude = {
    user: {
      select: {
        id: true,
        email: true,
        phone: true,
        status: true,
        isActive: true,
      },
    },
    studentLinks: {
      where: {
        isActive: true,
      },
      include: {
        student: {
          select: {
            id: true,
            code: true,
            firstName: true,
            lastName: true,
            enrollments: {
              where: {
                isActive: true,
              },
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
        },
      },
      orderBy: [{ createdAt: 'asc' }],
    },
  } satisfies Prisma.ParentInclude;
}
