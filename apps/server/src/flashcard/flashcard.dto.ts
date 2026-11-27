import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import type { FlashcardRating } from '@jingyun/contracts';

export const FLASHCARD_RATINGS = [
  'again',
  'hard',
  'good',
  'easy',
] as const satisfies readonly FlashcardRating[];

/** GET /student/flashcards/today 查询参数 */
export class TodayFlashcardsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  subject?: string;
}

/** POST /student/flashcards/:id/rate 请求体 */
export class RateFlashcardDto {
  @IsIn(FLASHCARD_RATINGS)
  rating: FlashcardRating;
}

/** POST /student/flashcards/review-assignment 请求体 */
export class ReviewAssignmentDto {
  @IsOptional()
  @IsString()
  @MaxLength(16)
  subject?: string;
}
