import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  UseFilters,
} from '@nestjs/common';
import type { JwtUser } from '../auth/auth.service';
import { CurrentUser, Roles } from '../common/decorators';
import { BizExceptionFilter } from '../course/business.exception';
import { CreateDiagnosisSessionDto, SubmitDiagnosisAnswerDto } from './diagnosis.dto';
import { DiagnosisService } from './diagnosis.service';

/** 学生端自适应知识诊断接口：/student/diagnosis/* */
@Controller('student/diagnosis')
@UseFilters(BizExceptionFilter)
export class StudentDiagnosisController {
  constructor(private readonly diagnosis: DiagnosisService) {}

  @Post('sessions')
  @Roles('student')
  @HttpCode(200)
  createSession(@CurrentUser() user: JwtUser, @Body() dto: CreateDiagnosisSessionDto) {
    return this.diagnosis.createSession(user, dto);
  }

  @Get('sessions')
  @Roles('student')
  listSessions(@CurrentUser() user: JwtUser) {
    return this.diagnosis.listForStudent(user);
  }

  @Get('sessions/:id/state')
  @Roles('student')
  getState(@CurrentUser() user: JwtUser, @Param('id', ParseIntPipe) id: number) {
    return this.diagnosis.getState(user, id);
  }

  @Post('sessions/:id/answer')
  @Roles('student')
  @HttpCode(200)
  submitAnswer(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitDiagnosisAnswerDto,
  ) {
    return this.diagnosis.submitAnswer(user, id, dto);
  }

  @Get('sessions/:id/report')
  @Roles('student', 'teacher', 'admin')
  getReport(@CurrentUser() user: JwtUser, @Param('id', ParseIntPipe) id: number) {
    return this.diagnosis.getReport(user, id);
  }
}

/** 教师/管理员端学生诊断记录查询接口：/diagnosis/* */
@Controller('diagnosis')
@UseFilters(BizExceptionFilter)
export class DiagnosisController {
  constructor(private readonly diagnosis: DiagnosisService) {}

  @Get('students/:studentId/sessions')
  @Roles('teacher', 'admin')
  listStudentSessions(
    @CurrentUser() user: JwtUser,
    @Param('studentId', ParseIntPipe) studentId: number,
  ) {
    return this.diagnosis.listForStudentByTeacher(user, studentId);
  }
}
