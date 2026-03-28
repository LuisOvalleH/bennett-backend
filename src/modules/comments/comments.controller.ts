import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { JwtUser } from '../../common/interfaces/jwt-user.interface';
import { ParentStudentQueryDto } from '../parents/dto/parent-student-query.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { CommentsService } from './comments.service';

@ApiTags('comments')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('comments')
export class CommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Get('me/assignments/:assignmentId')
  @Roles(Role.TEACHER)
  getTeacherComments(@CurrentUser() user: JwtUser, @Param('assignmentId') assignmentId: string) {
    return this.commentsService.getTeacherComments(user.sub, assignmentId);
  }

  @Post('me/assignments/:assignmentId')
  @Roles(Role.TEACHER)
  createTeacherComment(
    @CurrentUser() user: JwtUser,
    @Param('assignmentId') assignmentId: string,
    @Body() dto: CreateCommentDto,
    @Req() request: Request,
  ) {
    return this.commentsService.createTeacherComment(
      user.sub,
      assignmentId,
      dto,
      request.ip,
      request.headers['user-agent'],
    );
  }

  @Get('me/parent-comments')
  @Roles(Role.PARENT)
  getParentComments(@CurrentUser() user: JwtUser, @Query() query: ParentStudentQueryDto) {
    return this.commentsService.getParentComments(user.sub, query.studentId);
  }
}
