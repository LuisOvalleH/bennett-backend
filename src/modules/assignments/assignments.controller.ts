import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { UpdateActiveStatusDto } from '../../common/dto/update-active-status.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { AssignmentsService } from './assignments.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';

@ApiTags('assignments')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('assignments')
export class AssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Post()
  @Roles(Role.ADMIN)
  create(@Body() dto: CreateAssignmentDto, @CurrentUser() user: JwtUser, @Req() request: Request) {
    return this.assignmentsService.create(dto, user.sub, request.ip);
  }

  @Get()
  @Roles(Role.ADMIN)
  findAll() {
    return this.assignmentsService.findAllAdmin();
  }

  @Get('me')
  @Roles(Role.TEACHER)
  findMine(@CurrentUser() user: JwtUser) {
    return this.assignmentsService.findMyAssignments(user.sub);
  }

  @Patch(':assignmentId')
  @Roles(Role.ADMIN)
  update(
    @Param('assignmentId') assignmentId: string,
    @Body() dto: UpdateAssignmentDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.assignmentsService.update(assignmentId, dto, user.sub, request.ip);
  }

  @Patch(':assignmentId/status')
  @Roles(Role.ADMIN)
  updateStatus(
    @Param('assignmentId') assignmentId: string,
    @Body() dto: UpdateActiveStatusDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.assignmentsService.updateStatus(assignmentId, dto.isActive, user.sub, request.ip);
  }
}
