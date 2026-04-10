import { ConflictException, ForbiddenException } from '@nestjs/common';
import { ActivitiesService } from './activities.service';
import { createTypedMock } from '../../../test/helpers/type-factory';

describe('ActivitiesService', () => {
  const prisma = createTypedMock<any>({
    academicTerm: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
    activity: {
      findMany: jest.fn(),
      aggregate: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  });
  const assignmentsService = createTypedMock<any>({
    findTeacherAssignmentOrThrow: jest.fn(),
  });
  const auditService = createTypedMock<any>({
    logAction: jest.fn(),
  });

  let service: ActivitiesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ActivitiesService(prisma, assignmentsService, auditService);
    jest.spyOn(service, 'getTeacherActivities').mockResolvedValue({ ok: true } as any);
  });

  it('creates a simplified activity using unit points as both score and weight', async () => {
    assignmentsService.findTeacherAssignmentOrThrow.mockResolvedValue({
      id: 'assignment-1',
      schoolYear: { id: 'year-1', isActive: true },
      subject: { id: 'subject-1', name: 'Matematicas' },
      section: { id: 'section-1', name: 'A', grade: { id: 'grade-1', name: 'Primero' } },
    });
    prisma.academicTerm.findFirst.mockResolvedValue({
      id: 'term-1',
      schoolYearId: 'year-1',
      status: 'OPEN',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-03-31T00:00:00.000Z'),
    });
    prisma.activity.aggregate.mockResolvedValue({
      _sum: { weightPercentage: 40 },
    });
    prisma.activity.create.mockResolvedValue({
      id: 'activity-1',
      termId: 'term-1',
      title: 'Tarea 1',
      maxScore: 10,
      weightPercentage: 10,
      term: { termNumber: 1 },
    });

    await service.createTeacherActivity('user-1', 'assignment-1', {
      termId: 'term-1',
      title: 'Tarea 1',
      unitPoints: 10,
      dueDate: '2026-02-10',
    });

    expect(prisma.activity.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          maxScore: expect.anything(),
          weightPercentage: expect.anything(),
        }),
      }),
    );
    const createPayload = prisma.activity.create.mock.calls[0][0].data;
    expect(Number(createPayload.maxScore)).toBe(10);
    expect(Number(createPayload.weightPercentage)).toBe(10);
  });

  it('rejects editing an activity if the updated points exceed 100 in the unit', async () => {
    assignmentsService.findTeacherAssignmentOrThrow.mockResolvedValue({
      id: 'assignment-1',
      schoolYear: { id: 'year-1', isActive: true },
    });
    prisma.activity.findUnique.mockResolvedValue({
      id: 'activity-1',
      assignmentId: 'assignment-1',
      termId: 'term-1',
      title: 'Tarea 1',
      description: null,
      maxScore: 10,
      weightPercentage: 10,
      dueDate: new Date('2026-02-10T00:00:00.000Z'),
      status: 'PUBLISHED',
      isActive: true,
      term: {
        id: 'term-1',
        status: 'OPEN',
        startDate: new Date('2026-01-01T00:00:00.000Z'),
        endDate: new Date('2026-03-31T00:00:00.000Z'),
      },
      assignment: {
        schoolYear: { id: 'year-1', isActive: true },
      },
      gradeRecords: [],
    });
    prisma.activity.aggregate.mockResolvedValue({
      _sum: { weightPercentage: 95 },
    });

    await expect(
      service.updateTeacherActivity('user-1', 'activity-1', {
        unitPoints: 10,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects editing a closed-term activity', async () => {
    assignmentsService.findTeacherAssignmentOrThrow.mockResolvedValue({
      id: 'assignment-1',
      schoolYear: { id: 'year-1', isActive: true },
    });
    prisma.activity.findUnique.mockResolvedValue({
      id: 'activity-1',
      assignmentId: 'assignment-1',
      termId: 'term-1',
      title: 'Tarea 1',
      description: null,
      maxScore: 10,
      weightPercentage: 10,
      dueDate: null,
      status: 'PUBLISHED',
      isActive: true,
      term: {
        id: 'term-1',
        status: 'CLOSED',
        startDate: new Date('2026-01-01T00:00:00.000Z'),
        endDate: new Date('2026-03-31T00:00:00.000Z'),
      },
      assignment: {
        schoolYear: { id: 'year-1', isActive: true },
      },
      gradeRecords: [],
    });

    await expect(
      service.updateTeacherActivity('user-1', 'activity-1', {
        title: 'Nueva tarea',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
