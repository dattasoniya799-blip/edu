import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import type { JwtUser } from '../auth/auth.service';
import { CurrentUser, Roles } from '../common/decorators';
import {
  GenerateKpLessonDto,
  GenerateQuestionExplainerDto,
  PublishKpLessonDto,
  PublishQuestionExplainerDto,
} from './lecture.dto';
import { LectureService } from './lecture.service';

/** openapi /lecture/* [teacher/admin] */
@Controller('lecture')
export class LectureController {
  constructor(private readonly lecture: LectureService) {}

  @Get('kp-nodes/:nodeId')
  @Roles('teacher', 'admin')
  getKpLesson(@Param('nodeId', ParseIntPipe) nodeId: number) {
    return this.lecture.getKpLesson(nodeId);
  }

  @Post('kp-nodes/:nodeId/generate')
  @Roles('teacher')
  @HttpCode(200)
  generateKpLesson(
    @CurrentUser() user: JwtUser,
    @Param('nodeId', ParseIntPipe) nodeId: number,
    @Body() dto: GenerateKpLessonDto,
  ) {
    return this.lecture.generateKpLesson(user, nodeId, dto);
  }

  @Put('kp-lessons/:id/publish')
  @Roles('teacher')
  publishKpLesson(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PublishKpLessonDto,
  ) {
    return this.lecture.publishKpLesson(user, id, dto);
  }

  @Get('questions/:questionId')
  @Roles('teacher', 'admin')
  getQuestionExplainer(@Param('questionId', ParseIntPipe) questionId: number) {
    return this.lecture.getQuestionExplainer(questionId);
  }

  @Post('questions/:questionId/generate')
  @Roles('teacher')
  @HttpCode(200)
  generateQuestionExplainer(
    @CurrentUser() user: JwtUser,
    @Param('questionId', ParseIntPipe) questionId: number,
    @Body() dto: GenerateQuestionExplainerDto,
  ) {
    return this.lecture.generateQuestionExplainer(user, questionId, dto);
  }

  @Put('question-explainers/:id/publish')
  @Roles('teacher')
  publishQuestionExplainer(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PublishQuestionExplainerDto,
  ) {
    return this.lecture.publishQuestionExplainer(user, id, dto);
  }
}
