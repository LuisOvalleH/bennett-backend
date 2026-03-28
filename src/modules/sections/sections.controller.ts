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
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';
import { SectionsService } from './sections.service';

@ApiTags('sections')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('sections')
export class SectionsController {
  constructor(private readonly sectionsService: SectionsService) {}

  @Post()
  create(@Body() dto: CreateSectionDto, @CurrentUser() user: JwtUser, @Req() request: Request) {
    return this.sectionsService.create(dto, user.sub, request.ip);
  }

  @Get()
  findAll(@Query('schoolYearId') schoolYearId?: string, @Query('gradeId') gradeId?: string) {
    return this.sectionsService.findAll(schoolYearId, gradeId);
  }

  @Patch(':sectionId')
  update(
    @Param('sectionId') sectionId: string,
    @Body() dto: UpdateSectionDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.sectionsService.update(sectionId, dto, user.sub, request.ip);
  }

  @Patch(':sectionId/status')
  updateStatus(
    @Param('sectionId') sectionId: string,
    @Body() dto: UpdateActiveStatusDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.sectionsService.updateStatus(sectionId, dto.isActive, user.sub, request.ip);
  }
}
