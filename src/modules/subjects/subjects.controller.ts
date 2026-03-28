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
import { CreateSubjectDto } from './dto/create-subject.dto';
import { UpdateSubjectDto } from './dto/update-subject.dto';
import { SubjectsService } from './subjects.service';

@ApiTags('subjects')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('subjects')
export class SubjectsController {
  constructor(private readonly subjectsService: SubjectsService) {}

  @Post()
  create(@Body() dto: CreateSubjectDto, @CurrentUser() user: JwtUser, @Req() request: Request) {
    return this.subjectsService.create(dto, user.sub, request.ip);
  }

  @Get()
  findAll() {
    return this.subjectsService.findAll();
  }

  @Patch(':subjectId')
  update(
    @Param('subjectId') subjectId: string,
    @Body() dto: UpdateSubjectDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.subjectsService.update(subjectId, dto, user.sub, request.ip);
  }

  @Patch(':subjectId/status')
  updateStatus(
    @Param('subjectId') subjectId: string,
    @Body() dto: UpdateActiveStatusDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.subjectsService.updateStatus(subjectId, dto.isActive, user.sub, request.ip);
  }
}
