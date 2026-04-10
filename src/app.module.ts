import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import appConfig from './config/app.config';
import authConfig from './config/auth.config';
import databaseConfig from './config/database.config';
import { envValidationSchema } from './config/env.validation';
import { ApiThrottleGuard } from './common/guards/api-throttle.guard';
import { ActivitiesModule } from './modules/activities/activities.module';
import { AssignmentsModule } from './modules/assignments/assignments.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { CalendarModule } from './modules/calendar/calendar.module';
import { CommentsModule } from './modules/comments/comments.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { GradeRecordsModule } from './modules/grade-records/grade-records.module';
import { GradesModule } from './modules/grades/grades.module';
import { HealthModule } from './health/health.module';
import { ParentsModule } from './modules/parents/parents.module';
import { ReportsModule } from './modules/reports/reports.module';
import { RolesModule } from './modules/roles/roles.module';
import { SchoolYearsModule } from './modules/school-years/school-years.module';
import { SectionsModule } from './modules/sections/sections.module';
import { StudentsModule } from './modules/students/students.module';
import { SubjectsModule } from './modules/subjects/subjects.module';
import { TeachersModule } from './modules/teachers/teachers.module';
import { UsersModule } from './modules/users/users.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      expandVariables: true,
      load: [appConfig, authConfig, databaseConfig],
      validationSchema: envValidationSchema,
    }),
    PrismaModule,
    HealthModule,
    AuditModule,
    AuthModule,
    UsersModule,
    RolesModule,
    StudentsModule,
    ParentsModule,
    ReportsModule,
    TeachersModule,
    SchoolYearsModule,
    GradesModule,
    SectionsModule,
    SubjectsModule,
    AssignmentsModule,
    ActivitiesModule,
    GradeRecordsModule,
    AttendanceModule,
    CommentsModule,
    CalendarModule,
    DashboardModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ApiThrottleGuard,
    },
  ],
})
export class AppModule {}
