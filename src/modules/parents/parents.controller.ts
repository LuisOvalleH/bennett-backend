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
import { ActivateParentPortalDto } from './dto/activate-parent-portal.dto';
import { ParentStudentQueryDto } from './dto/parent-student-query.dto';
import { UpdateParentDto } from './dto/update-parent.dto';
import { ParentsService } from './parents.service';

@ApiTags('parents')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('parents')
export class ParentsController {
  constructor(private readonly parentsService: ParentsService) {}

  @Roles(Role.ADMIN)
  @Get()
  findAll() {
    return this.parentsService.findAllForAdmin();
  }

  @Roles(Role.PARENT)
  @Get('me')
  me(@CurrentUser() user: JwtUser, @Query() query: ParentStudentQueryDto) {
    return this.parentsService.getPortalProfile(user.sub, query.studentId);
  }

  @Roles(Role.ADMIN)
  @Post(':id/portal-access')
  activatePortalAccess(
    @Param('id') parentId: string,
    @Body() dto: ActivateParentPortalDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.parentsService.activatePortalAccess(parentId, dto, user.sub, request.ip);
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  update(
    @Param('id') parentId: string,
    @Body() dto: UpdateParentDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.parentsService.update(parentId, dto, user.sub, request.ip);
  }

  @Roles(Role.ADMIN)
  @Patch(':id/status')
  updateStatus(
    @Param('id') parentId: string,
    @Body() dto: UpdateActiveStatusDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.parentsService.updateStatus(parentId, dto.isActive, user.sub, request.ip);
  }
}
