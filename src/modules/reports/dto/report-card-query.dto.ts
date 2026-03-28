import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class ReportCardQueryDto {
  @ApiPropertyOptional({
    description: 'Optional school year id. When omitted, the current active enrollment is used.',
  })
  @IsOptional()
  @IsUUID()
  schoolYearId?: string;

  @ApiPropertyOptional({
    description: 'Optional academic term id. When provided, the report card is generated for that unit only.',
  })
  @IsOptional()
  @IsUUID()
  termId?: string;
}
