import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import type { ErrorCause, WrongStatus } from '@jingyun/contracts';

export const ERROR_CAUSES = [
  'reading',
  'concept',
  'calculation',
  'method',
] as const satisfies readonly ErrorCause[];

/** GET /student/wrong-book 查询参数 */
export class WrongBookQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) size?: number;
  @IsOptional() @IsIn(['open', 'cleared']) status?: WrongStatus;
}

/** PUT /student/wrong-book/cause 请求体 */
export class WrongBookCauseDto {
  @Type(() => Number) @IsInt() @Min(1) questionId: number;
  @IsIn(ERROR_CAUSES) cause: ErrorCause;
}
