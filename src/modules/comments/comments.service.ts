import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CommentCategory } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AssignmentsService } from '../assignments/assignments.service';
import { AuditService } from '../audit/audit.service';
import { ParentsService } from '../parents/parents.service';
import { CreateCommentDto } from './dto/create-comment.dto';

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parentsService: ParentsService,
    private readonly assignmentsService: AssignmentsService,
    private readonly auditService: AuditService,
  ) {}

  async getTeacherComments(userId: string, assignmentId: string) {
    const assignment = await this.assignmentsService.findTeacherAssignmentOrThrow(userId, assignmentId);
    const [enrollments, comments] = await Promise.all([
      this.assignmentsService.findActiveEnrollmentsForAssignment(
        assignment.schoolYear.id,
        assignment.section.id,
      ),
      this.prisma.studentComment.findMany({
        where: {
          assignmentId,
        },
        orderBy: [{ createdAt: 'desc' }],
        include: {
          student: {
            select: {
              id: true,
              code: true,
              firstName: true,
              lastName: true,
            },
          },
          teacher: {
            include: {
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                },
              },
            },
          },
        },
      }),
    ]);

    return {
      assignment: {
        id: assignment.id,
        title: assignment.title,
        subject: assignment.subject,
        section: assignment.section,
        schoolYear: assignment.schoolYear,
      },
      students: enrollments.map((enrollment) => ({
        enrollmentId: enrollment.id,
        studentId: enrollment.student.id,
        studentCode: enrollment.student.code,
        studentName: `${enrollment.student.firstName} ${enrollment.student.lastName}`.trim(),
      })),
      comments: comments.map((comment) => ({
        id: comment.id,
        studentId: comment.student.id,
        studentCode: comment.student.code,
        studentName: `${comment.student.firstName} ${comment.student.lastName}`.trim(),
        category: comment.category,
        visibleToParent: comment.visibleToParent,
        comment: comment.comment,
        createdAt: comment.createdAt.toISOString(),
        teacherName: `${comment.teacher.user.firstName} ${comment.teacher.user.lastName}`.trim(),
      })),
    };
  }

  async getParentComments(userId: string, studentId?: string) {
    const context = await this.parentsService.resolvePortalContext(userId, studentId);
    const selectedStudent = context.selectedStudent;

    if (!selectedStudent?.currentEnrollment) {
      return {
        parent: context.parent,
        selectedStudentId: selectedStudent?.id ?? null,
        children: context.children,
        summary: {
          totalComments: 0,
          categories: [],
        },
        comments: [],
      };
    }

    const comments = await this.prisma.studentComment.findMany({
      where: {
        studentId: selectedStudent.id,
        visibleToParent: true,
        assignment: {
          isActive: true,
          schoolYearId: selectedStudent.currentEnrollment.schoolYearId,
        },
      },
      orderBy: [{ createdAt: 'desc' }],
      include: {
        assignment: {
          include: {
            subject: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },
          },
        },
        teacher: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
              },
            },
          },
        },
      },
    });

    const categoryMap = new Map<string, number>();

    for (const comment of comments) {
      categoryMap.set(comment.category, (categoryMap.get(comment.category) ?? 0) + 1);
    }

    return {
      parent: context.parent,
      selectedStudentId: selectedStudent.id,
      children: context.children,
      summary: {
        totalComments: comments.length,
        categories: [...categoryMap.entries()].map(([category, total]) => ({
          category,
          total,
        })),
      },
      comments: comments.map((comment) => ({
        id: comment.id,
        category: comment.category,
        comment: comment.comment,
        createdAt: comment.createdAt.toISOString(),
        subjectName: comment.assignment.subject.name,
        teacherName: `${comment.teacher.user.firstName} ${comment.teacher.user.lastName}`.trim(),
      })),
    };
  }

  async createTeacherComment(
    userId: string,
    assignmentId: string,
    dto: CreateCommentDto,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const assignment = await this.assignmentsService.findTeacherAssignmentOrThrow(userId, assignmentId);
    const activeEnrollment = await this.prisma.enrollment.findFirst({
      where: {
        studentId: dto.studentId,
        schoolYearId: assignment.schoolYear.id,
        sectionId: assignment.section.id,
        isActive: true,
        status: 'ACTIVE',
        student: {
          isActive: true,
        },
      },
      select: {
        student: {
          select: {
            id: true,
            code: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    if (!activeEnrollment) {
      throw new BadRequestException(
        'Comments can only be registered for students actively enrolled in this course section.',
      );
    }

    const created = await this.prisma.studentComment.create({
      data: {
        assignmentId,
        studentId: dto.studentId,
        teacherId: assignment.teacher.id,
        comment: dto.comment.trim(),
        category: dto.category ?? CommentCategory.GENERAL,
        visibleToParent: dto.visibleToParent ?? true,
      },
    });

    await this.auditService.logAction({
      userId,
      action: 'STUDENT_COMMENT_CREATED',
      entity: 'StudentComment',
      entityId: created.id,
      newValues: JSON.stringify({
        assignmentId,
        studentId: dto.studentId,
        category: created.category,
        visibleToParent: created.visibleToParent,
      }),
      ipAddress,
      userAgent,
    });

    return this.getTeacherComments(userId, assignmentId);
  }
}
