import { PartialType } from '@nestjs/mapped-types';
import { CreateGradeRecordDto } from './create-grade-record.dto';

export class UpdateGradeRecordDto extends PartialType(CreateGradeRecordDto) {}

