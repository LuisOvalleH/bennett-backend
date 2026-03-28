import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { ReportCardQueryDto } from './report-card-query.dto';

export class ParentReportCardQueryDto extends ReportCardQueryDto {
  @ApiPropertyOptional({
    description: 'Optional child id linked to the authenticated parent.',
  })
  @IsOptional()
  @IsUUID()
  studentId?: string;
}
