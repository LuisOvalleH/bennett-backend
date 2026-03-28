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
import { BulkCreateStudentsDto, CreateStudentDto } from './dto/create-student.dto';
import { StudentDirectoryQueryDto } from './dto/student-directory-query.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { StudentsService } from './students.service';

@ApiTags('students')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Post()
  create(@Body() dto: CreateStudentDto, @CurrentUser() user: JwtUser, @Req() request: Request) {
    return this.studentsService.create(dto, user.sub, request.ip);
  }

  @Post('bulk')
  createBulk(@Body() dto: BulkCreateStudentsDto, @CurrentUser() user: JwtUser, @Req() request: Request) {
    return this.studentsService.createBulk(dto, user.sub, request.ip);
  }

  @Get()
  findAll() {
    return this.studentsService.findAll();
  }

  @Get('admin-directory')
  findAdminDirectory(@Query() query: StudentDirectoryQueryDto) {
    return this.studentsService.findAdminDirectory(query);
  }

  @Patch(':studentId')
  update(
    @Param('studentId') studentId: string,
    @Body() dto: UpdateStudentDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.studentsService.update(studentId, dto, user.sub, request.ip);
  }

  @Patch(':studentId/status')
  updateStatus(
    @Param('studentId') studentId: string,
    @Body() dto: UpdateActiveStatusDto,
    @CurrentUser() user: JwtUser,
    @Req() request: Request,
  ) {
    return this.studentsService.updateStatus(studentId, dto.isActive, user.sub, request.ip);
  }
}
