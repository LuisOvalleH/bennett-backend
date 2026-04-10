import { GradeRecordsService } from './grade-records.service';
import { createTypedMock } from '../../../test/helpers/type-factory';

describe('GradeRecordsService', () => {
  const prisma = createTypedMock<any>({
    academicTerm: {
      findMany: jest.fn(),
    },
    activity: {
      findMany: jest.fn(),
    },
  });
  const parentsService = createTypedMock<any>({});
  const assignmentsService = createTypedMock<any>({
    findTeacherAssignmentOrThrow: jest.fn(),
    findActiveEnrollmentsForAssignment: jest.fn(),
  });
  const auditService = createTypedMock<any>({});

  let service: GradeRecordsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new GradeRecordsService(prisma, parentsService, assignmentsService, auditService);
  });

  it('calculates passing and failing students with class average', async () => {
    assignmentsService.findTeacherAssignmentOrThrow.mockResolvedValue({
      id: 'assignment-1',
      title: 'Matematicas 1A',
      subject: { id: 'subject-1', code: 'MAT', name: 'Matemáticas' },
      section: { id: 'section-1', name: 'A', grade: { id: 'grade-1', code: '1B', name: 'Primero Basico' } },
      schoolYear: { id: 'year-1', name: '2026', isActive: true },
    });

    prisma.academicTerm.findMany.mockResolvedValue([
      {
        id: 'term-1',
        name: 'Unidad 1',
        termNumber: 1,
        startDate: new Date('2026-01-10T00:00:00.000Z'),
        endDate: new Date('2026-03-10T00:00:00.000Z'),
        weightPercentage: 25,
        status: 'OPEN',
        isActive: true,
      },
      {
        id: 'term-2',
        name: 'Unidad 2',
        termNumber: 2,
        startDate: new Date('2026-03-11T00:00:00.000Z'),
        endDate: new Date('2026-05-15T00:00:00.000Z'),
        weightPercentage: 25,
        status: 'PLANNED',
        isActive: true,
      },
    ]);

    prisma.activity.findMany.mockResolvedValue([
      {
        id: 'activity-1',
        title: 'Parcial 1',
        maxScore: 100,
        weightPercentage: 100,
        dueDate: new Date('2026-02-15T00:00:00.000Z'),
        status: 'PUBLISHED',
        termId: 'term-1',
        term: { id: 'term-1', name: 'Unidad 1', termNumber: 1, status: 'OPEN' },
        gradeRecords: [
          { enrollmentId: 'enrollment-1', score: 85, feedback: null },
          { enrollmentId: 'enrollment-2', score: 40, feedback: null },
        ],
      },
    ]);

    assignmentsService.findActiveEnrollmentsForAssignment.mockResolvedValue([
      {
        id: 'enrollment-1',
        student: { id: 'student-1', code: 'S001', firstName: 'Juan', lastName: 'Lopez' },
      },
      {
        id: 'enrollment-2',
        student: { id: 'student-2', code: 'S002', firstName: 'Maria', lastName: 'Perez' },
      },
    ]);

    const result = await service.getTeacherGradebook('user-1', 'assignment-1');

    expect(result.summary.studentCount).toBe(2);
    expect(result.summary.classAverage).toBe(62.5);
    expect(result.students[0].passingStatus).toBe('PASSING');
    expect(result.students[1].passingStatus).toBe('FAILING');
    expect(result.students[0].finalAverage).toBe(85);
    expect(result.students[1].finalAverage).toBe(40);
    expect(result.students[0].termSummaries[0].average).toBe(85);
    expect(result.students[1].termSummaries[0].average).toBe(40);
  });
});
