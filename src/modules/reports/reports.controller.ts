import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { ParentReportCardQueryDto } from './dto/parent-report-card-query.dto';
import { ReportCardQueryDto } from './dto/report-card-query.dto';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('admin/students/:studentId/report-card')
  @Roles(Role.ADMIN)
  getAdminStudentReportCard(
    @Param('studentId') studentId: string,
    @Query() query: ReportCardQueryDto,
  ) {
    return this.reportsService.getAdminStudentReportCard(studentId, query.schoolYearId, query.termId);
  }

  @Get('admin/students/:studentId/report-card/snapshots')
  @Roles(Role.ADMIN)
  listAdminStudentReportCardSnapshots(
    @Param('studentId') studentId: string,
    @Query() query: ReportCardQueryDto,
  ) {
    return this.reportsService.listAdminStudentSnapshots(studentId, query.schoolYearId);
  }

  @Post('admin/students/:studentId/report-card/snapshot')
  @Roles(Role.ADMIN)
  createAdminStudentReportCardSnapshot(
    @Param('studentId') studentId: string,
    @Query() query: ReportCardQueryDto,
    @CurrentUser() user: JwtUser,
  ) {
    return this.reportsService.createSnapshotForStudent(
      studentId,
      query.schoolYearId,
      query.termId,
      user.sub,
      { isOfficial: true },
    );
  }

  @Get('me/report-card')
  @Roles(Role.PARENT)
  getParentStudentReportCard(@CurrentUser() user: JwtUser, @Query() query: ParentReportCardQueryDto) {
    return this.reportsService.getParentStudentReportCard(
      user.sub,
      query.studentId,
      query.schoolYearId,
      query.termId,
    );
  }
}
