import { ApiPropertyOptional } from '@nestjs/swagger';
import { AcademicStage } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export enum StudentDirectoryStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export enum PortalAccessStatus {
  ACTIVE = 'ACTIVE',
  PENDING = 'PENDING',
}

export class StudentDirectoryQueryDto {
  @ApiPropertyOptional({
    description: 'Search by student full name or code.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  schoolYearId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  gradeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  sectionId?: string;

  @ApiPropertyOptional({ enum: AcademicStage })
  @IsOptional()
  @IsEnum(AcademicStage)
  academicStage?: AcademicStage;

  @ApiPropertyOptional({ enum: StudentDirectoryStatus })
  @IsOptional()
  @IsEnum(StudentDirectoryStatus)
  studentStatus?: StudentDirectoryStatus;

  @ApiPropertyOptional({ enum: PortalAccessStatus })
  @IsOptional()
  @IsEnum(PortalAccessStatus)
  portalAccessStatus?: PortalAccessStatus;
}
