import { Body, Controller, Get, Param, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { ParentStudentQueryDto } from '../parents/dto/parent-student-query.dto';
import { CreateGradeRecordDto } from './dto/create-grade-record.dto';
import { GradeRecordsService } from './grade-records.service';

@ApiTags('grade-records')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('grade-records')
export class GradeRecordsController {
  constructor(private readonly gradeRecordsService: GradeRecordsService) {}

  @Get('me/assignments/:assignmentId')
  @Roles(Role.TEACHER)
  getTeacherGradebook(@CurrentUser() user: JwtUser, @Param('assignmentId') assignmentId: string) {
    return this.gradeRecordsService.getTeacherGradebook(user.sub, assignmentId);
  }

  @Put('me/activities/:activityId')
  @Roles(Role.TEACHER)
  saveTeacherActivityGrades(
    @CurrentUser() user: JwtUser,
    @Param('activityId') activityId: string,
    @Body() dto: CreateGradeRecordDto,
  ) {
    return this.gradeRecordsService.saveTeacherActivityGrades(user.sub, activityId, dto);
  }

  @Get('me/parent-summary')
  @Roles(Role.PARENT)
  getParentSummary(@CurrentUser() user: JwtUser, @Query() query: ParentStudentQueryDto) {
    return this.gradeRecordsService.getParentGradeSummary(user.sub, query.studentId);
  }
}
