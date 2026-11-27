import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import type { JwtUser } from '../auth/auth.service';
import { CurrentUser, Roles } from '../common/decorators';
import { StudentKpCatalogQueryDto, StudentKpHubQueryDto } from './lecture.dto';
import { LectureService } from './lecture.service';

/** openapi /student/kp/* & /student/questions/:questionId/explainer */
@Controller('student')
export class StudentKpController {
  constructor(private readonly lecture: LectureService) {}

  @Get('kp/catalog')
  @Roles('student')
  catalog(@CurrentUser() user: JwtUser, @Query() q: StudentKpCatalogQueryDto) {
    return this.lecture.studentKpCatalog(user, q);
  }

  @Get('kp/:nodeId/hub')
  @Roles('student', 'teacher')
  hub(
    @CurrentUser() user: JwtUser,
    @Param('nodeId', ParseIntPipe) nodeId: number,
    @Query() q: StudentKpHubQueryDto,
  ) {
    return this.lecture.studentKpHub(user, nodeId, q);
  }

  @Get('questions/:questionId/explainer')
  @Roles('student', 'teacher')
  questionExplainer(
    @CurrentUser() user: JwtUser,
    @Param('questionId', ParseIntPipe) questionId: number,
  ) {
    return this.lecture.studentQuestionExplainer(user, questionId);
  }
}
