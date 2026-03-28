import { Body, Controller, Get, Param, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { AttendanceDateQueryDto } from './dto/attendance-date-query.dto';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { ParentStudentQueryDto } from '../parents/dto/parent-student-query.dto';
import { AttendanceService } from './attendance.service';

@ApiTags('attendance')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Get('me/assignments/:assignmentId')
  @Roles(Role.TEACHER)
  getTeacherSheet(
    @Param('assignmentId') assignmentId: string,
    @Query() query: AttendanceDateQueryDto,
    @CurrentUser() user: JwtUser,
  ) {
    return this.attendanceService.getTeacherAttendanceSheet(
      user.sub,
      assignmentId,
      query.attendanceDate,
    );
  }

  @Put('me/assignments/:assignmentId')
  @Roles(Role.TEACHER)
  saveTeacherSheet(
    @Param('assignmentId') assignmentId: string,
    @Body() dto: CreateAttendanceDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.attendanceService.saveTeacherAttendanceSheet(
      user.sub,
      assignmentId,
      dto,
      request.ip,
      request.headers['user-agent'],
    );
  }

  @Get('me/parent-summary')
  @Roles(Role.PARENT)
  getParentSummary(@CurrentUser() user: JwtUser, @Query() query: ParentStudentQueryDto) {
    return this.attendanceService.getParentAttendanceSummary(user.sub, query.studentId);
  }
}
