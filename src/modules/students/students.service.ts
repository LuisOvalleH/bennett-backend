import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AcademicStage, EnrollmentStatus, ParentRelationship, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ParentsService } from '../parents/parents.service';
import { BulkCreateStudentsDto, CreateStudentDto } from './dto/create-student.dto';
import {
  PortalAccessStatus,
  StudentDirectoryQueryDto,
  StudentDirectoryStatus,
} from './dto/student-directory-query.dto';
import { UpdateStudentDto } from './dto/update-student.dto';

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly parentsService: ParentsService,
  ) {}

  async create(input: CreateStudentDto, actorId?: string, ipAddress?: string) {
    this.validateGuardiansPayload(input.guardians);

    const normalizedCode = input.code.trim().toUpperCase();
    const existingStudent = await this.prisma.student.findUnique({
      where: {
        code: normalizedCode,
      },
    });

    if (existingStudent) {
      throw new ConflictException('A student with this code already exists.');
    }

    const { schoolYear, grade, section } = await this.resolveEnrollmentContext(
      input.enrollment.schoolYearId,
      input.enrollment.gradeId,
      input.enrollment.sectionId,
    );

    const createdStudent = await this.prisma.$transaction(async (tx) => {
      const student = await tx.student.create({
        data: {
          code: normalizedCode,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          birthDate: input.birthDate ? new Date(`${input.birthDate}T00:00:00.000Z`) : undefined,
          gender: input.gender?.trim(),
          address: input.address?.trim(),
        },
      });

      await tx.enrollment.create({
        data: {
          studentId: student.id,
          schoolYearId: schoolYear.id,
          gradeId: grade.id,
          sectionId: section.id,
          enrollmentDate: input.enrollment.enrollmentDate
            ? new Date(`${input.enrollment.enrollmentDate}T00:00:00.000Z`)
            : new Date(),
          status: EnrollmentStatus.ACTIVE,
          isActive: true,
          notes: input.enrollment.notes?.trim(),
        },
      });

      for (const guardian of input.guardians) {
        const normalizedEmail = guardian.email?.trim().toLowerCase();
        const normalizedPhone = guardian.phonePrimary?.trim();

        const existingParent = await this.parentsService.findExistingByContact(
          normalizedEmail,
          normalizedPhone,
        );

        const parent =
          existingParent
            ? await tx.parent.update({
                where: {
                  id: existingParent.id,
                },
                data: {
                  firstName: guardian.firstName.trim(),
                  lastName: guardian.lastName.trim(),
                  email: normalizedEmail ?? existingParent.email,
                  phonePrimary: normalizedPhone ?? existingParent.phonePrimary,
                  phoneSecondary: guardian.phoneSecondary?.trim(),
                  address: guardian.address?.trim(),
                  isActive: true,
                },
              })
            : await tx.parent.create({
                data: {
                  firstName: guardian.firstName.trim(),
                  lastName: guardian.lastName.trim(),
                  email: normalizedEmail,
                  phonePrimary: normalizedPhone,
                  phoneSecondary: guardian.phoneSecondary?.trim(),
                  address: guardian.address?.trim(),
                  isActive: true,
                },
              });

        await tx.studentParent.create({
          data: {
            studentId: student.id,
            parentId: parent.id,
            relationship: guardian.relationship as ParentRelationship,
            isPrimaryGuardian: guardian.isPrimaryGuardian ?? false,
            isEmergencyContact: guardian.isEmergencyContact ?? false,
            isAuthorizedPickup: guardian.isAuthorizedPickup ?? true,
            isActive: true,
          },
        });
      }

      return tx.student.findUniqueOrThrow({
        where: {
          id: student.id,
        },
        include: this.studentInclude,
      });
    });

    await this.auditService.logAction({
      userId: actorId,
      action: 'STUDENT_CREATED',
      entity: 'Student',
      entityId: createdStudent.id,
      newValues: JSON.stringify({
        code: createdStudent.code,
        schoolYear: schoolYear.name,
        grade: grade.name,
        section: section.name,
      }),
      ipAddress,
    });

    return this.serializeStudent(createdStudent);
  }

  async createBulk(input: BulkCreateStudentsDto, actorId?: string, ipAddress?: string) {
    const results: Array<{
      rowNumber: number;
      code: string;
      success: boolean;
      student?: ReturnType<StudentsService['serializeStudent']>;
      error?: string;
    }> = [];

    let rowNumber = 1;

    for (const item of input.items) {
      try {
        const student = await this.create(item, actorId, ipAddress);
        results.push({
          rowNumber,
          code: item.code,
          success: true,
          student,
        });
      } catch (error) {
        results.push({
          rowNumber,
          code: item.code,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown import error.',
        });
      }

      rowNumber += 1;
    }

    return {
      total: results.length,
      successCount: results.filter((result) => result.success).length,
      errorCount: results.filter((result) => !result.success).length,
      results,
    };
  }

  async findAll() {
    const students = await this.prisma.student.findMany({
      include: this.studentInclude,
      orderBy: [{ createdAt: 'desc' }],
    });

    return students.map((student) => this.serializeStudent(student));
  }

  async findAdminDirectory(query: StudentDirectoryQueryDto) {
    const where = this.buildDirectoryWhere(query);
    const [students, primaryGuardianCount, activeEnrollmentCount] = await Promise.all([
      this.prisma.student.findMany({
        where,
        include: this.studentInclude,
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      }),
      this.prisma.studentParent.count({
        where: {
          isActive: true,
          isPrimaryGuardian: true,
          student: where,
        },
      }),
      this.prisma.enrollment.count({
        where: {
          isActive: true,
          status: EnrollmentStatus.ACTIVE,
          student: where,
        },
      }),
    ]);

    const serializedStudents = students.map((student) => this.serializeStudent(student));
    const totalStudents = serializedStudents.length;
    const withPortalCount = serializedStudents.filter((student) =>
      student.guardians.some((guardian) => guardian.hasPortalAccess),
    ).length;
    const withoutPortalCount = serializedStudents.filter((student) =>
      student.guardians.length > 0 && student.guardians.every((guardian) => !guardian.hasPortalAccess),
    ).length;

    return {
      summary: {
        totalStudents,
        activeStudents: serializedStudents.filter((student) => student.isActive).length,
        inactiveStudents: serializedStudents.filter((student) => !student.isActive).length,
        withPortalCount,
        withoutPortalCount,
        withoutPrimaryGuardianCount: Math.max(totalStudents - primaryGuardianCount, 0),
        withoutActiveEnrollmentCount: Math.max(totalStudents - activeEnrollmentCount, 0),
        stageBreakdown: this.normalizeStageBreakdown(serializedStudents),
      },
      items: serializedStudents,
    };
  }

  async update(studentId: string, dto: UpdateStudentDto, actorId?: string, ipAddress?: string) {
    const existing = await this.prisma.student.findUnique({
      where: { id: studentId },
      include: this.studentInclude,
    });

    if (!existing || existing.deletedAt) {
      throw new NotFoundException('Student not found.');
    }

    const currentEnrollment =
      existing.enrollments.find(
        (enrollment) => enrollment.isActive && enrollment.status === EnrollmentStatus.ACTIVE,
      ) ?? existing.enrollments[0] ?? null;

    const primaryGuardianLink =
      existing.parentLinks.find((link) => link.isActive && link.isPrimaryGuardian) ??
      existing.parentLinks[0] ??
      null;

    if (dto.code) {
      const normalizedCode = dto.code.trim().toUpperCase();
      const duplicate = await this.prisma.student.findFirst({
        where: {
          code: normalizedCode,
          id: {
            not: studentId,
          },
        },
        select: {
          id: true,
        },
      });

      if (duplicate) {
        throw new ConflictException('A student with this code already exists.');
      }
    }

    let nextEnrollmentContext:
      | {
          schoolYear: { id: string; name: string };
          grade: { id: string; name: string };
          section: { id: string; name: string };
        }
      | undefined;

    if (dto.enrollment && (dto.enrollment.schoolYearId || dto.enrollment.gradeId || dto.enrollment.sectionId)) {
      if (!currentEnrollment) {
        throw new BadRequestException(
          'This student does not have an active enrollment to update.',
        );
      }

      const targetSchoolYearId = dto.enrollment.schoolYearId ?? currentEnrollment.schoolYear.id;
      const targetGradeId = dto.enrollment.gradeId ?? currentEnrollment.grade.id;
      const targetSectionId = dto.enrollment.sectionId ?? currentEnrollment.section.id;

      const duplicateEnrollment = await this.prisma.enrollment.findFirst({
        where: {
          studentId,
          schoolYearId: targetSchoolYearId,
          id: {
            not: currentEnrollment.id,
          },
        },
        select: {
          id: true,
        },
      });

      if (duplicateEnrollment) {
        throw new ConflictException(
          'The student already has another enrollment registered for the selected school year.',
        );
      }

      nextEnrollmentContext = await this.resolveEnrollmentContext(
        targetSchoolYearId,
        targetGradeId,
        targetSectionId,
      );
    }

    const updatedStudent = await this.prisma.$transaction(async (tx) => {
      await tx.student.update({
        where: { id: studentId },
        data: {
          code: dto.code?.trim().toUpperCase(),
          firstName: dto.firstName?.trim(),
          lastName: dto.lastName?.trim(),
          birthDate:
            dto.birthDate === undefined
              ? undefined
              : dto.birthDate
                ? new Date(`${dto.birthDate}T00:00:00.000Z`)
                : null,
          gender:
            dto.gender === undefined ? undefined : dto.gender?.trim() || null,
          address:
            dto.address === undefined ? undefined : dto.address?.trim() || null,
        },
      });

      if (nextEnrollmentContext && currentEnrollment) {
        await tx.enrollment.update({
          where: {
            id: currentEnrollment.id,
          },
          data: {
            schoolYearId: nextEnrollmentContext.schoolYear.id,
            gradeId: nextEnrollmentContext.grade.id,
            sectionId: nextEnrollmentContext.section.id,
          },
        });
      }

      if (dto.primaryGuardian && primaryGuardianLink) {
        await tx.parent.update({
          where: {
            id: primaryGuardianLink.parent.id,
          },
          data: {
            firstName: dto.primaryGuardian.firstName?.trim(),
            lastName: dto.primaryGuardian.lastName?.trim(),
            email:
              dto.primaryGuardian.email === undefined
                ? undefined
                : dto.primaryGuardian.email.trim().toLowerCase() || null,
            phonePrimary:
              dto.primaryGuardian.phonePrimary === undefined
                ? undefined
                : dto.primaryGuardian.phonePrimary.trim() || null,
            phoneSecondary:
              dto.primaryGuardian.phoneSecondary === undefined
                ? undefined
                : dto.primaryGuardian.phoneSecondary.trim() || null,
            address:
              dto.primaryGuardian.address === undefined
                ? undefined
                : dto.primaryGuardian.address.trim() || null,
          },
        });

        if (dto.primaryGuardian.relationship) {
          await tx.studentParent.update({
            where: {
              id: primaryGuardianLink.id,
            },
            data: {
              relationship: dto.primaryGuardian.relationship,
            },
          });
        }
      }

      return tx.student.findUniqueOrThrow({
        where: {
          id: studentId,
        },
        include: this.studentInclude,
      });
    });

    await this.auditService.logAction({
      userId: actorId,
      action: 'STUDENT_UPDATED',
      entity: 'Student',
      entityId: updatedStudent.id,
      oldValues: JSON.stringify(this.serializeStudent(existing)),
      newValues: JSON.stringify(this.serializeStudent(updatedStudent)),
      ipAddress,
    });

    return this.serializeStudent(updatedStudent);
  }

  async updateStatus(studentId: string, isActive: boolean, actorId?: string, ipAddress?: string) {
    const existing = await this.prisma.student.findUnique({
      where: {
        id: studentId,
      },
      include: this.studentInclude,
    });

    if (!existing || existing.deletedAt) {
      throw new NotFoundException('Student not found.');
    }

    const updated = await this.prisma.student.update({
      where: { id: studentId },
      data: {
        isActive,
      },
      include: this.studentInclude,
    });

    await this.auditService.logAction({
      userId: actorId,
      action: isActive ? 'STUDENT_REACTIVATED' : 'STUDENT_DEACTIVATED',
      entity: 'Student',
      entityId: updated.id,
      oldValues: JSON.stringify({
        isActive: existing.isActive,
      }),
      newValues: JSON.stringify({
        isActive: updated.isActive,
      }),
      ipAddress,
    });

    return this.serializeStudent(updated);
  }

  private async resolveEnrollmentContext(schoolYearId: string, gradeId: string, sectionId: string) {
    const [schoolYear, grade, section] = await Promise.all([
      this.prisma.schoolYear.findUnique({ where: { id: schoolYearId } }),
      this.prisma.grade.findUnique({ where: { id: gradeId } }),
      this.prisma.section.findUnique({ where: { id: sectionId } }),
    ]);

    if (!schoolYear) {
      throw new NotFoundException('School year not found.');
    }

    if (!grade || !grade.isActive) {
      throw new NotFoundException('Grade not found or inactive.');
    }

    if (!section || !section.isActive) {
      throw new NotFoundException('Section not found or inactive.');
    }

    if (section.gradeId !== grade.id || section.schoolYearId !== schoolYear.id) {
      throw new BadRequestException('The selected section does not belong to the selected grade and school year.');
    }

    return {
      schoolYear,
      grade,
      section,
    };
  }

  private validateGuardiansPayload(guardians: CreateStudentDto['guardians']) {
    let primaryGuardianCount = 0;
    const contactKeys = new Set<string>();

    for (const guardian of guardians) {
      const email = guardian.email?.trim().toLowerCase();
      const phone = guardian.phonePrimary?.trim();

      if (!email && !phone) {
        throw new BadRequestException(
          'Each guardian must include at least an email or a primary phone number.',
        );
      }

      if (guardian.isPrimaryGuardian) {
        primaryGuardianCount += 1;
      }

      const contactKey = `${email ?? ''}::${phone ?? ''}`;

      if (contactKeys.has(contactKey)) {
        throw new BadRequestException('Guardians cannot repeat the same contact information in one submission.');
      }

      contactKeys.add(contactKey);
    }

    if (primaryGuardianCount === 0) {
      throw new BadRequestException('At least one guardian must be marked as the primary guardian.');
    }

    if (primaryGuardianCount > 1) {
      throw new BadRequestException('Only one guardian can be marked as the primary guardian.');
    }
  }

  private serializeStudent(
    student: Prisma.StudentGetPayload<{
      include: typeof StudentsService.prototype.studentInclude;
    }>,
  ) {
    const activeEnrollment = student.enrollments.find(
      (enrollment) =>
        enrollment.isActive &&
        enrollment.status === EnrollmentStatus.ACTIVE &&
        enrollment.schoolYear.isActive,
    );

    return {
      id: student.id,
      code: student.code,
      firstName: student.firstName,
      lastName: student.lastName,
      fullName: `${student.firstName} ${student.lastName}`.trim(),
      birthDate: student.birthDate,
      gender: student.gender,
      address: student.address,
      isActive: student.isActive,
      currentEnrollment: activeEnrollment
        ? {
            id: activeEnrollment.id,
            schoolYear: activeEnrollment.schoolYear,
            grade: activeEnrollment.grade,
            section: activeEnrollment.section,
            enrollmentDate: activeEnrollment.enrollmentDate,
            status: activeEnrollment.status,
            assignmentCount: activeEnrollment.section.assignments.length,
          }
        : null,
      guardians: student.parentLinks
        .filter((link) => link.isActive)
        .map((link) => ({
          id: link.parent.id,
          firstName: link.parent.firstName,
          lastName: link.parent.lastName,
          fullName: `${link.parent.firstName} ${link.parent.lastName}`.trim(),
          email: link.parent.user?.email ?? link.parent.email,
          phonePrimary: link.parent.user?.phone ?? link.parent.phonePrimary,
          relationship: link.relationship,
          isPrimaryGuardian: link.isPrimaryGuardian,
          isEmergencyContact: link.isEmergencyContact,
          hasPortalAccess: !!link.parent.userId,
        })),
    };
  }

  private readonly studentInclude = {
    enrollments: {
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
            academicStage: true,
          },
        },
        section: {
          include: {
            assignments: {
              where: {
                isActive: true,
              },
              select: {
                id: true,
              },
            },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    },
    parentLinks: {
      include: {
        parent: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                phone: true,
                status: true,
                isActive: true,
              },
            },
          },
        },
      },
      orderBy: [{ createdAt: 'asc' }],
    },
  } satisfies Prisma.StudentInclude;

  private buildDirectoryWhere(query: StudentDirectoryQueryDto): Prisma.StudentWhereInput {
    const normalizedSearch = query.search?.trim();
    const searchTokens = normalizedSearch?.split(/\s+/).filter(Boolean) ?? [];

    const where: Prisma.StudentWhereInput = {
      deletedAt: null,
      ...(query.studentStatus === StudentDirectoryStatus.ACTIVE
        ? { isActive: true }
        : query.studentStatus === StudentDirectoryStatus.INACTIVE
          ? { isActive: false }
          : {}),
      ...(searchTokens.length > 0
        ? {
            AND: searchTokens.map((token) => ({
              OR: [
                {
                  code: {
                    contains: token,
                    mode: 'insensitive',
                  },
                },
                {
                  firstName: {
                    contains: token,
                    mode: 'insensitive',
                  },
                },
                {
                  lastName: {
                    contains: token,
                    mode: 'insensitive',
                  },
                },
              ],
            })),
          }
        : {}),
      ...(query.portalAccessStatus === PortalAccessStatus.ACTIVE
        ? {
            parentLinks: {
              some: {
                isActive: true,
                parent: {
                  userId: {
                    not: null,
                  },
                },
              },
            },
          }
        : query.portalAccessStatus === PortalAccessStatus.PENDING
          ? {
              parentLinks: {
                some: {
                  isActive: true,
                },
              },
              NOT: {
                parentLinks: {
                  some: {
                    isActive: true,
                    parent: {
                      userId: {
                        not: null,
                      },
                    },
                  },
                },
              },
            }
          : {}),
      ...(query.schoolYearId || query.gradeId || query.sectionId || query.academicStage
        ? {
            enrollments: {
              some: {
                isActive: true,
                status: EnrollmentStatus.ACTIVE,
                ...(query.schoolYearId ? { schoolYearId: query.schoolYearId } : {}),
                ...(query.gradeId ? { gradeId: query.gradeId } : {}),
                ...(query.sectionId ? { sectionId: query.sectionId } : {}),
                ...(query.academicStage
                  ? {
                      grade: {
                        academicStage: query.academicStage,
                      },
                    }
                  : {}),
              },
            },
          }
        : {}),
    };

    return where;
  }

  private normalizeStageBreakdown(students: Array<ReturnType<StudentsService['serializeStudent']>>) {
    const base = [
      { stage: AcademicStage.PREPRIMARY, label: 'Preprimaria', count: 0 },
      { stage: AcademicStage.PRIMARY, label: 'Primaria', count: 0 },
      { stage: AcademicStage.MIDDLE_SCHOOL, label: 'Basico', count: 0 },
    ];

    for (const item of base) {
      item.count = students.filter(
        (student) => student.currentEnrollment?.grade.academicStage === item.stage,
      ).length;
    }

    return base;
  }
}
