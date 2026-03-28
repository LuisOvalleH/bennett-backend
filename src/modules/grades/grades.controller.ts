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
import { CreateGradeDto } from './dto/create-grade.dto';
import { UpdateGradeDto } from './dto/update-grade.dto';
import { GradesService } from './grades.service';

@ApiTags('grades')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('grades')
export class GradesController {
  constructor(private readonly gradesService: GradesService) {}

  @Post()
  create(@Body() dto: CreateGradeDto, @CurrentUser() user: JwtUser, @Req() request: Request) {
    return this.gradesService.create(dto, user.sub, request.ip);
  }

  @Get()
  findAll() {
    return this.gradesService.findAll();
  }

  @Patch(':gradeId')
  update(
    @Param('gradeId') gradeId: string,
    @Body() dto: UpdateGradeDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.gradesService.update(gradeId, dto, user.sub, request.ip);
  }

  @Patch(':gradeId/status')
  updateStatus(
    @Param('gradeId') gradeId: string,
    @Body() dto: UpdateActiveStatusDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.gradesService.updateStatus(gradeId, dto.isActive, user.sub, request.ip);
  }
}
