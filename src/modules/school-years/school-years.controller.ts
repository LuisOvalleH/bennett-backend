import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { CreateSchoolYearDto } from './dto/create-school-year.dto';
import { SchoolYearsService } from './school-years.service';

@ApiTags('school-years')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('school-years')
export class SchoolYearsController {
  constructor(private readonly schoolYearsService: SchoolYearsService) {}

  @Post()
  create(@Body() dto: CreateSchoolYearDto, @CurrentUser() user: JwtUser, @Req() request: Request) {
    return this.schoolYearsService.create(dto, user.sub, request.ip);
  }

  @Get()
  findAll() {
    return this.schoolYearsService.findAll();
  }

  @Post(':schoolYearId/terms/:termId/close')
  closeTerm(
    @Param('schoolYearId') schoolYearId: string,
    @Param('termId') termId: string,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.schoolYearsService.closeTerm(schoolYearId, termId, user.sub, request.ip);
  }
}
