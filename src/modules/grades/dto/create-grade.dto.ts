import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AcademicStage } from '@prisma/client';
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateGradeDto {
  @ApiProperty({ example: '1BAS' })
  @IsString()
  @MaxLength(20)
  code!: string;

  @ApiProperty({ example: '1ro Basico' })
  @IsString()
  @MaxLength(100)
  name!: string;

  @ApiProperty({ enum: AcademicStage, example: AcademicStage.MIDDLE_SCHOOL })
  @IsEnum(AcademicStage)
  academicStage!: AcademicStage;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
