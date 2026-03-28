import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Parent, Prisma, RoleName, Teacher, User, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { Role } from '../../common/enums/role.enum';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

type UserWithProfiles = User & {
  teacher: Teacher | null;
  parent: Parent | null;
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(input: CreateUserDto, actorId?: string, ipAddress?: string) {
    this.validateRolePayload(input.role, !!input.teacherProfile, !!input.parentProfile);

    const email = input.email.toLowerCase();
    const phone = input.phone?.trim();
    const existingUser = await this.prisma.user.findUnique({ where: { email } });

    if (existingUser) {
      throw new ConflictException('A user with this email already exists.');
    }

    const createdUser = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          phone,
          role: input.role as RoleName,
          status: UserStatus.ACTIVE,
          passwordHash: await argon2.hash(input.password),
          teacher:
            input.role === Role.TEACHER
              ? {
                  create: {
                    employeeCode: input.teacherProfile?.employeeCode,
                    specialty: input.teacherProfile?.specialty,
                  },
                }
              : undefined,
        },
        include: {
          teacher: true,
          parent: true,
        },
      });

      if (input.role === Role.PARENT) {
        const existingParent = await this.findExistingParentByContact(tx, email, phone);

        if (existingParent?.userId && existingParent.userId !== created.id) {
          throw new ConflictException('A parent profile with this contact information is already linked to another user.');
        }

        if (existingParent) {
          await tx.parent.update({
            where: {
              id: existingParent.id,
            },
            data: {
              userId: created.id,
              firstName: input.firstName.trim(),
              lastName: input.lastName.trim(),
              email,
              phonePrimary: phone,
              address: input.parentProfile?.address?.trim(),
            },
          });
        } else {
          await tx.parent.create({
            data: {
              userId: created.id,
              firstName: input.firstName.trim(),
              lastName: input.lastName.trim(),
              email,
              phonePrimary: phone,
              address: input.parentProfile?.address?.trim(),
            },
          });
        }
      }

      return tx.user.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          teacher: true,
          parent: true,
        },
      });
    });

    await this.auditService.logAction({
      userId: actorId,
      action: 'USER_CREATED',
      entity: 'User',
      entityId: createdUser.id,
      newValues: JSON.stringify({
        email: createdUser.email,
        role: createdUser.role,
      }),
      ipAddress,
    });

    return this.sanitizeUser(createdUser);
  }

  async findAll(role?: Role) {
    const users = await this.prisma.user.findMany({
      where: role ? { role: role as RoleName } : undefined,
      include: {
        teacher: true,
        parent: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return users.map((user) => this.sanitizeUser(user));
  }

  async findOneOrThrow(userId: string) {
    const user = await this.findEntityById(userId);

    if (!user) {
      throw new NotFoundException('User not found.');
    }

    return this.sanitizeUser(user);
  }

  async findByEmail(email: string): Promise<UserWithProfiles | null> {
    return this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: {
        teacher: true,
        parent: true,
      },
    });
  }

  async findEntityById(userId: string): Promise<UserWithProfiles | null> {
    return this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        teacher: true,
        parent: true,
      },
    });
  }

  async update(userId: string, input: UpdateUserDto, actorId?: string, ipAddress?: string) {
    const current = await this.findEntityById(userId);

    if (!current) {
      throw new NotFoundException('User not found.');
    }

    if (input.role) {
      this.validateRolePayload(input.role, !!input.teacherProfile, !!input.parentProfile, true);
    }

    if (input.email && input.email.toLowerCase() !== current.email) {
      const duplicate = await this.prisma.user.findUnique({
        where: { email: input.email.toLowerCase() },
      });

      if (duplicate && duplicate.id !== userId) {
        throw new ConflictException('A user with this email already exists.');
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextUser = await tx.user.update({
        where: { id: userId },
        data: {
          email: input.email?.toLowerCase(),
          firstName: input.firstName?.trim(),
          lastName: input.lastName?.trim(),
          phone: input.phone?.trim(),
          role: input.role as RoleName | undefined,
          isActive: input.isActive,
          status: input.status as UserStatus | undefined,
          passwordHash: input.password ? await argon2.hash(input.password) : undefined,
          teacher: input.teacherProfile
            ? {
                upsert: {
                  create: {
                    employeeCode: input.teacherProfile.employeeCode,
                    specialty: input.teacherProfile.specialty,
                    isActive: input.isActive ?? true,
                  },
                  update: {
                    employeeCode: input.teacherProfile.employeeCode,
                    specialty: input.teacherProfile.specialty,
                    isActive: input.isActive,
                  },
                },
              }
            : current.teacher && input.isActive !== undefined
              ? {
                  update: {
                    isActive: input.isActive,
                  },
                }
              : undefined,
        },
        include: {
          teacher: true,
          parent: true,
        },
      });

      if (nextUser.role === Role.PARENT && nextUser.parent && input.isActive !== undefined) {
        await tx.parent.update({
          where: {
            id: nextUser.parent.id,
          },
          data: {
            isActive: input.isActive,
          },
        });
      }

      return nextUser;
    });

    if (updated.role === Role.PARENT) {
      const normalizedEmail = updated.email.toLowerCase();
      const normalizedPhone = updated.phone?.trim();
      const existingParent = updated.parent ?? (await this.findExistingParentByContact(this.prisma, normalizedEmail, normalizedPhone));

      if (existingParent && existingParent.userId && existingParent.userId !== updated.id) {
        throw new ConflictException('A parent profile with this contact information is already linked to another user.');
      }

      if (existingParent) {
        await this.prisma.parent.update({
          where: {
            id: existingParent.id,
          },
          data: {
            userId: updated.id,
            firstName: updated.firstName,
            lastName: updated.lastName,
            email: normalizedEmail,
            phonePrimary: normalizedPhone,
            address: input.parentProfile?.address?.trim() ?? existingParent.address,
          },
        });
      } else {
        await this.prisma.parent.create({
          data: {
            userId: updated.id,
            firstName: updated.firstName,
            lastName: updated.lastName,
            email: normalizedEmail,
            phonePrimary: normalizedPhone,
            address: input.parentProfile?.address?.trim(),
          },
        });
      }
    }

    const refreshedUpdated = await this.findEntityById(userId);

    if (!refreshedUpdated) {
      throw new NotFoundException('User not found after update.');
    }

    await this.auditService.logAction({
      userId: actorId,
      action: 'USER_UPDATED',
      entity: 'User',
      entityId: refreshedUpdated.id,
      oldValues: JSON.stringify({
        email: current.email,
        role: current.role,
        isActive: current.isActive,
      }),
      newValues: JSON.stringify({
        email: refreshedUpdated.email,
        role: refreshedUpdated.role,
        isActive: refreshedUpdated.isActive,
      }),
      ipAddress,
    });

    return this.sanitizeUser(refreshedUpdated);
  }

  async deactivate(userId: string, actorId?: string, ipAddress?: string) {
    const current = await this.findEntityById(userId);

    if (!current) {
      throw new NotFoundException('User not found.');
    }

    if (current.teacher) {
      const activeAssignments = await this.prisma.teacherSubjectAssignment.count({
        where: {
          teacherId: current.teacher.id,
          isActive: true,
        },
      });

      if (activeAssignments > 0) {
        throw new ConflictException(
          'This teacher still has active academic assignments. Deactivate those assignments first.',
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextUser = await tx.user.update({
        where: { id: userId },
        data: {
          isActive: false,
          status: UserStatus.INACTIVE,
          teacher: current.teacher
            ? {
                update: {
                  isActive: false,
                },
              }
            : undefined,
        },
        include: {
          teacher: true,
          parent: true,
        },
      });

      if (current.parent) {
        await tx.parent.update({
          where: {
            id: current.parent.id,
          },
          data: {
            isActive: false,
          },
        });
      }

      return nextUser;
    });

    await this.auditService.logAction({
      userId: actorId,
      action: 'USER_DEACTIVATED',
      entity: 'User',
      entityId: updated.id,
      oldValues: JSON.stringify({
        isActive: current.isActive,
        status: current.status,
      }),
      newValues: JSON.stringify({
        isActive: updated.isActive,
        status: updated.status,
      }),
      ipAddress,
    });

    return this.sanitizeUser(updated);
  }

  async updateRefreshTokenHash(userId: string, refreshTokenHash: string | null): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshTokenHash },
    });
  }

  async markSuccessfulLogin(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: new Date() },
    });
  }

  private sanitizeUser(user: UserWithProfiles) {
    const { passwordHash, refreshTokenHash, ...safeUser } = user;
    void passwordHash;
    void refreshTokenHash;
    return safeUser;
  }

  private validateRolePayload(
    role: Role,
    hasTeacherProfile: boolean,
    hasParentProfile: boolean,
    allowMissingProfiles = false,
  ): void {
    if (role === Role.ADMIN && (hasTeacherProfile || hasParentProfile)) {
      throw new BadRequestException('Admin users cannot carry teacher or parent profiles.');
    }

    if (!allowMissingProfiles && role === Role.TEACHER && !hasTeacherProfile) {
      throw new BadRequestException('Teacher users must include a teacher profile.');
    }

    if (!allowMissingProfiles && role === Role.PARENT && !hasParentProfile) {
      throw new BadRequestException('Parent users must include a parent profile.');
    }
  }

  private async findExistingParentByContact(
    prisma: Prisma.TransactionClient | PrismaService,
    email?: string,
    phonePrimary?: string,
  ) {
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

    return prisma.parent.findFirst({
      where: {
        OR: orFilters,
      },
    });
  }
}
