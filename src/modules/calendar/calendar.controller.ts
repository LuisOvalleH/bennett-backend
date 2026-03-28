import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { UpdateActiveStatusDto } from '../../common/dto/update-active-status.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { CreateClassScheduleDto } from './dto/create-class-schedule.dto';
import { ClassScheduleQueryDto } from './dto/class-schedule-query.dto';
import { UpdateClassScheduleDto } from './dto/update-class-schedule.dto';
import { CalendarService } from './calendar.service';

@ApiTags('calendar')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('calendar')
export class CalendarController {
  constructor(private readonly calendarService: CalendarService) {}

  @Post('schedules')
  @Roles(Role.ADMIN)
  createSchedule(@Body() dto: CreateClassScheduleDto, @CurrentUser() user: JwtUser, @Req() request: Request) {
    return this.calendarService.createClassSchedule(dto, user.sub, request.ip);
  }

  @Get('schedules')
  @Roles(Role.ADMIN)
  listSchedules(@Query() query: ClassScheduleQueryDto) {
    return this.calendarService.listAdminSchedules(query);
  }

  @Get('me/teacher-schedule')
  @Roles(Role.TEACHER)
  getTeacherSchedule(@CurrentUser() user: JwtUser) {
    return this.calendarService.getTeacherSchedule(user.sub);
  }

  @Get('me/parent-schedule')
  @Roles(Role.PARENT)
  getParentSchedule(@CurrentUser() user: JwtUser) {
    return this.calendarService.getParentSchedule(user.sub);
  }

  @Patch('schedules/:scheduleId')
  @Roles(Role.ADMIN)
  updateSchedule(
    @Param('scheduleId') scheduleId: string,
    @Body() dto: UpdateClassScheduleDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.calendarService.updateClassSchedule(scheduleId, dto, user.sub, request.ip);
  }

  @Patch('schedules/:scheduleId/status')
  @Roles(Role.ADMIN)
  updateScheduleStatus(
    @Param('scheduleId') scheduleId: string,
    @Body() dto: UpdateActiveStatusDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.calendarService.updateScheduleStatus(scheduleId, dto.isActive, user.sub, request.ip);
  }
}
