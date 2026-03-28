import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class ParentStudentQueryDto {
  @ApiPropertyOptional({
    description: 'Optional student id linked to the authenticated parent.',
  })
  @IsOptional()
  @IsUUID()
  studentId?: string;
}
