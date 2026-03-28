import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CommentCategory } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateCommentDto {
  @ApiProperty()
  @IsUUID()
  studentId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  comment!: string;

  @ApiPropertyOptional({ enum: CommentCategory, default: CommentCategory.GENERAL })
  @IsOptional()
  @IsEnum(CommentCategory)
  category?: CommentCategory;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  visibleToParent?: boolean;
}
