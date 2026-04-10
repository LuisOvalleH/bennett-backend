import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AttendanceStatus } from '@prisma/client';
import { AttendanceService } from './attendance.service';
import { createTypedMock } from '../../../test/helpers/type-factory';

describe('AttendanceService', () => {
  const prisma = createTypedMock<any>({
    attendanceSession: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
  });
  const assignmentsService = createTypedMock<any>({
    findTeacherAssignmentOrThrow: jest.fn(),
    findActiveEnrollmentsForAssignment: jest.fn(),
    getAttendanceSummary: jest.fn(),
  });
  const auditService = createTypedMock<any>({
    logAction: jest.fn(),
  });
  const parentsService = createTypedMock<any>({});

  let service: AttendanceService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AttendanceService(prisma, assignmentsService, auditService, parentsService);
  });

  it('rejects attendance when duplicated enrollments are submitted', async () => {
    assignmentsService.findTeacherAssignmentOrThrow.mockResolvedValue({
      id: 'assignment-1',
      teacher: { id: 'teacher-1' },
      schoolYear: { id: 'year-1', isActive: true },
      section: { id: 'section-1' },
    });
    assignmentsService.findActiveEnrollmentsForAssignment.mockResolvedValue([
      { id: 'enrollment-1' },
      { id: 'enrollment-2' },
    ]);

    await expect(
      service.saveTeacherAttendanceSheet('user-1', 'assignment-1', {
        attendanceDate: '2026-04-10',
        records: [
          { enrollmentId: 'enrollment-1', status: AttendanceStatus.PRESENT },
          { enrollmentId: 'enrollment-1', status: AttendanceStatus.ABSENT },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects attendance for inactive school years', async () => {
    assignmentsService.findTeacherAssignmentOrThrow.mockResolvedValue({
      id: 'assignment-1',
      teacher: { id: 'teacher-1' },
      schoolYear: { id: 'year-1', isActive: false },
      section: { id: 'section-1' },
    });

    await expect(
      service.saveTeacherAttendanceSheet('user-1', 'assignment-1', {
        attendanceDate: '2026-04-10',
        records: [],
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects attendance when not all active enrollments are included', async () => {
    assignmentsService.findTeacherAssignmentOrThrow.mockResolvedValue({
      id: 'assignment-1',
      teacher: { id: 'teacher-1' },
      schoolYear: { id: 'year-1', isActive: true },
      section: { id: 'section-1' },
    });
    assignmentsService.findActiveEnrollmentsForAssignment.mockResolvedValue([
      { id: 'enrollment-1' },
      { id: 'enrollment-2' },
    ]);

    await expect(
      service.saveTeacherAttendanceSheet('user-1', 'assignment-1', {
        attendanceDate: '2026-04-10',
        records: [{ enrollmentId: 'enrollment-1', status: AttendanceStatus.PRESENT }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
