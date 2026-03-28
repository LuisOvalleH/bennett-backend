import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIP, IsJSON, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateAuditLogDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(120)
  action!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(120)
  entity!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  entityId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsJSON()
  oldValues?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsJSON()
  newValues?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIP()
  ipAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  userAgent?: string;
}

