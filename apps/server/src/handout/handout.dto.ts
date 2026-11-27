import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import type { GenerateHandoutReq, HandoutKind, HandoutPaperSize } from '@jingyun/contracts';

export const HANDOUT_KINDS = [
  'lesson_student_blank',
  'lesson_teacher_key',
  'diagnosis_report',
  'student_wrong_booklet',
] as const satisfies readonly HandoutKind[];

export const HANDOUT_PAPER_SIZES = ['A4', 'B5'] as const satisfies readonly HandoutPaperSize[];

/** POST /handouts/pdf 请求体 */
export class GenerateHandoutDto implements GenerateHandoutReq {
  @IsIn(HANDOUT_KINDS, {
    message: 'kind 必须为 lesson_student_blank | lesson_teacher_key | diagnosis_report | student_wrong_booklet',
  })
  kind: HandoutKind;

  @IsOptional()
  @IsArray({ message: 'kpNodeIds 必须为数组' })
  @ArrayMinSize(1, { message: 'kpNodeIds 至少包含 1 个知识点' })
  @ArrayMaxSize(10, { message: 'kpNodeIds 最多支持 10 个知识点' })
  @Type(() => Number)
  @IsInt({ each: true, message: 'kpNodeIds 元素必须为整数' })
  @Min(1, { each: true, message: 'kpNodeIds 元素必须大于 0' })
  kpNodeIds?: number[];

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'paperId 必须为整数' })
  @Min(1, { message: 'paperId 必须大于 0' })
  paperId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'diagnosisSessionId 必须为整数' })
  @Min(1, { message: 'diagnosisSessionId 必须大于 0' })
  diagnosisSessionId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'studentId 必须为整数' })
  @Min(1, { message: 'studentId 必须大于 0' })
  studentId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  subject?: string;

  @IsOptional()
  @IsIn(HANDOUT_PAPER_SIZES, { message: 'paperSize 必须为 A4 | B5' })
  paperSize?: HandoutPaperSize;
}
