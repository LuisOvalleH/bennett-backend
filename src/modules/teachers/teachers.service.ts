import { Injectable, NotFoundException } from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class TeachersService {
  constructor(private readonly prisma: PrismaService) {}

  async findCurrentTeacherOrThrow(userId: string) {
    const teacher = await this.prisma.teacher.findFirst({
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
            role: true,
          },
        },
      },
    });

    if (!teacher) {
      throw new NotFoundException('Teacher profile not found for the authenticated user.');
    }

    return teacher;
  }

  async getMyProfile(userId: string) {
    const teacher = await this.findCurrentTeacherOrThrow(userId);

    return {
      id: teacher.id,
      employeeCode: teacher.employeeCode,
      specialty: teacher.specialty,
      bio: teacher.bio,
      isActive: teacher.isActive,
      user: teacher.user,
    };
  }
}
