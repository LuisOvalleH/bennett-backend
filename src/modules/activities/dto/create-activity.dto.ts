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
  IsNumber,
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

  @ApiPropertyOptional({
    example: 10,
    description:
      'Valor de la actividad dentro de la unidad. Recomendado para el flujo escolar simplificado.',
  })
  @ValidateIf((object) => object.maxScore === undefined && object.weightPercentage === undefined)
  @IsNumber()
  @Min(0.01)
  @Max(100)
  unitPoints?: number;

  @ApiPropertyOptional({
    example: 10,
    description: 'Compatibilidad legacy: puntaje maximo de la actividad.',
  })
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Max(1000)
  maxScore?: number;

  @ApiPropertyOptional({
    example: 10,
    description: 'Compatibilidad legacy: peso porcentual dentro de la unidad.',
  })
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  @Max(100)
  weightPercentage?: number;

  @ApiPropertyOptional({ example: '2026-03-30' })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional({ enum: ActivityStatus, default: ActivityStatus.PUBLISHED })
  @IsOptional()
  @IsEnum(ActivityStatus)
  status?: ActivityStatus;
}
