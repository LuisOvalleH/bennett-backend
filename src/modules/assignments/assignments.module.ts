import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { TeachersModule } from '../teachers/teachers.module';
import { AssignmentsController } from './assignments.controller';
import { AssignmentsService } from './assignments.service';

@Module({
  imports: [TeachersModule, AuditModule],
  controllers: [AssignmentsController],
  providers: [AssignmentsService],
  exports: [AssignmentsService],
})
export class AssignmentsModule {}
