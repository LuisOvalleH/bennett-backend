import { Module } from '@nestjs/common';
import { AssignmentsModule } from '../assignments/assignments.module';
import { AuditModule } from '../audit/audit.module';
import { ParentsModule } from '../parents/parents.module';
import { GradeRecordsController } from './grade-records.controller';
import { GradeRecordsService } from './grade-records.service';

@Module({
  imports: [ParentsModule, AssignmentsModule, AuditModule],
  controllers: [GradeRecordsController],
  providers: [GradeRecordsService],
  exports: [GradeRecordsService],
})
export class GradeRecordsModule {}
