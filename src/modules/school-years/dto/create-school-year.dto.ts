import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SchoolYearStatus } from '@prisma/client';
import { IsBoolean, IsDateString, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateSchoolYearDto {
  @ApiProperty({ example: '2026' })
  @IsString()
  @MaxLength(50)
  name!: string;

  @ApiProperty({ example: '2026-01-12' })
  @IsDateString()
  startDate!: string;

  @ApiProperty({ example: '2026-10-30' })
  @IsDateString()
  endDate!: string;

  @ApiPropertyOptional({ enum: SchoolYearStatus, default: SchoolYearStatus.PLANNED })
  @IsOptional()
  @IsEnum(SchoolYearStatus)
  status?: SchoolYearStatus;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
