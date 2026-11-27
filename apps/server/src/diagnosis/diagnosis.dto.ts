import { Type } from 'class-transformer';
import {
  IsDefined,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** POST /student/diagnosis/sessions 请求体 */
export class CreateDiagnosisSessionDto {
  @IsString()
  @IsNotEmpty({ message: 'subject 不能为空' })
  @MaxLength(16)
  subject: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  grade?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  chapter?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'maxQuestions 必须为整数' })
  @Min(5, { message: 'maxQuestions 最小为 5' })
  @Max(20, { message: 'maxQuestions 最大为 20' })
  maxQuestions?: number;
}

/** POST /student/diagnosis/sessions/:id/answer 请求体 */
export class SubmitDiagnosisAnswerDto {
  @Type(() => Number)
  @IsInt({ message: 'questionId 必须为整数' })
  @Min(1)
  questionId: number;

  @IsDefined({ message: 'response 不能为空' })
  @IsObject({ message: 'response 必须为对象' })
  response: Record<string, unknown>;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'timeSpentSec 必须为非负整数' })
  @Min(0)
  timeSpentSec?: number;
}
