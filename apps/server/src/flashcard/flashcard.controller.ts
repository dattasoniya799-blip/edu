import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseFilters,
} from '@nestjs/common';
import type { JwtUser } from '../auth/auth.service';
import { CurrentUser, Roles } from '../common/decorators';
import { BizExceptionFilter } from '../grading/business.exception';
import {
  RateFlashcardDto,
  ReviewAssignmentDto,
  TodayFlashcardsQueryDto,
} from './flashcard.dto';
import { FlashcardService } from './flashcard.service';

/** openapi /student/flashcards/* [student] */
@Controller('student/flashcards')
@UseFilters(BizExceptionFilter)
@Roles('student')
export class FlashcardController {
  constructor(private readonly flashcards: FlashcardService) {}

  @Get('today')
  today(@CurrentUser() user: JwtUser, @Query() q: TodayFlashcardsQueryDto) {
    return this.flashcards.today(user, q);
  }

  @Post('review-assignment')
  @HttpCode(200)
  reviewAssignment(@CurrentUser() user: JwtUser, @Body() dto: ReviewAssignmentDto) {
    return this.flashcards.createReviewAssignment(user, dto);
  }

  @Post(':id/rate')
  @HttpCode(200)
  rate(
    @CurrentUser() user: JwtUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RateFlashcardDto,
  ) {
    return this.flashcards.rate(user, id, dto);
  }
}
