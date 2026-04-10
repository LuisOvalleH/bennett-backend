import { NotFoundException } from '@nestjs/common';
import { ParentsService } from './parents.service';
import { createTypedMock } from '../../../test/helpers/type-factory';

describe('ParentsService', () => {
  const prisma = createTypedMock<any>({
    parent: {
      findFirst: jest.fn(),
    },
  });
  const auditService = createTypedMock<any>({});

  let service: ParentsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ParentsService(prisma, auditService);
  });

  it('selects the child with active enrollment by default for the portal context', async () => {
    prisma.parent.findFirst.mockResolvedValue({
      id: 'parent-1',
      firstName: 'Maria',
      lastName: 'Lopez',
      email: 'maria@bennett.edu.gt',
      phonePrimary: '55550000',
      user: {
        id: 'user-1',
        email: 'maria@bennett.edu.gt',
        firstName: 'Maria',
        lastName: 'Lopez',
        phone: '55550000',
      },
      studentLinks: [
        {
          relationship: 'MOTHER',
          student: {
            id: 'student-1',
            code: 'S001',
            firstName: 'Juan',
            lastName: 'Lopez',
            enrollments: [],
          },
        },
        {
          relationship: 'MOTHER',
          student: {
            id: 'student-2',
            code: 'S002',
            firstName: 'Ana',
            lastName: 'Lopez',
            enrollments: [
              {
                id: 'enrollment-1',
                isActive: true,
                status: 'ACTIVE',
                schoolYear: { id: 'year-1', name: '2026', isActive: true },
                grade: { id: 'grade-1', name: 'Primero Basico' },
                section: { id: 'section-1', name: 'A' },
              },
            ],
          },
        },
      ],
    });

    const context = await service.resolvePortalContext('user-1');

    expect(context.selectedStudent?.id).toBe('student-2');
    expect(context.children).toHaveLength(2);
  });

  it('rejects a student not linked to the authenticated parent', async () => {
    prisma.parent.findFirst.mockResolvedValue({
      id: 'parent-1',
      firstName: 'Maria',
      lastName: 'Lopez',
      email: 'maria@bennett.edu.gt',
      phonePrimary: '55550000',
      user: {
        id: 'user-1',
        email: 'maria@bennett.edu.gt',
        firstName: 'Maria',
        lastName: 'Lopez',
        phone: '55550000',
      },
      studentLinks: [],
    });

    await expect(service.resolvePortalContext('user-1', 'student-x')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
