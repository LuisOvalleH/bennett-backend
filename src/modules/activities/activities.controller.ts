import { Body, Controller, Get, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { CreateActivityDto } from './dto/create-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';
import { ActivitiesService } from './activities.service';

@ApiTags('activities')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.TEACHER)
@Controller('activities')
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get('me/assignments/:assignmentId')
  getTeacherActivities(@Param('assignmentId') assignmentId: string, @CurrentUser() user: JwtUser) {
    return this.activitiesService.getTeacherActivities(user.sub, assignmentId);
  }

  @Post('me/assignments/:assignmentId')
  createTeacherActivity(
    @Param('assignmentId') assignmentId: string,
    @Body() dto: CreateActivityDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.activitiesService.createTeacherActivity(
      user.sub,
      assignmentId,
      dto,
      request.ip,
      request.headers['user-agent'],
    );
  }

  @Put('me/:activityId')
  updateTeacherActivity(
    @Param('activityId') activityId: string,
    @Body() dto: UpdateActivityDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.activitiesService.updateTeacherActivity(
      user.sub,
      activityId,
      dto,
      request.ip,
      request.headers['user-agent'],
    );
  }
}
