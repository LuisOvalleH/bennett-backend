import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ActivityStatus } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateActivityDto {
  @ApiProperty()
  @IsUUID()
  termId!: string;

  @ApiProperty({ example: 'Examen parcial 1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiProperty({ example: 25 })
  @Min(1)
  @Max(1000)
  maxScore!: number;

  @ApiProperty({ example: 20 })
  @Min(0.01)
  @Max(100)
  weightPercentage!: number;

  @ApiPropertyOptional({ example: '2026-03-30' })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional({ enum: ActivityStatus, default: ActivityStatus.PUBLISHED })
  @IsOptional()
  @IsEnum(ActivityStatus)
  status?: ActivityStatus;
}
