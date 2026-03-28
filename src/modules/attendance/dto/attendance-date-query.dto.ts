import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional } from 'class-validator';

export class AttendanceDateQueryDto {
  @ApiPropertyOptional({
    description: 'Attendance date in YYYY-MM-DD format. Defaults to the current local date.',
    example: '2026-03-25',
  })
  @IsOptional()
  @IsDateString()
  attendanceDate?: string;
}
