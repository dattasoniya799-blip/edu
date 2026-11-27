import { IsIn, IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';
import type { ErrorCause } from '@jingyun/contracts';

export const GRADING_ERROR_CAUSES = [
  'reading',
  'concept',
  'calculation',
  'method',
] as const satisfies readonly ErrorCause[];

/** PUT /grading/answers/:id/review */
export class ReviewDto {
  @IsNumber() finalScore: number;
  @IsOptional() @IsString() @MaxLength(500) comment?: string;
  @IsOptional() @IsIn(GRADING_ERROR_CAUSES) errorCause?: ErrorCause;
}

/** GET /grading/assignments/:id/answers?status= */
export class GradingAnswersQueryDto {
  @IsOptional() @IsIn(['pending', 'graded']) status?: 'pending' | 'graded';
}
