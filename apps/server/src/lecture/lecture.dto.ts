import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { SlideSkin, UnifiedLessonScriptDto } from '@jingyun/contracts';

const SLIDE_SKINS = ['academic', 'chalk', 'paper'] as const satisfies readonly SlideSkin[];

/** POST /lecture/kp-nodes/:nodeId/generate 请求体 */
export class GenerateKpLessonDto {
  @IsOptional()
  @IsIn(SLIDE_SKINS, { message: 'defaultSkin 必须为 academic | chalk | paper' })
  defaultSkin?: SlideSkin;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  focusNote?: string;
}

/** PUT /lecture/kp-lessons/:id 保存草稿微调请求体 */
export class UpdateKpLessonDto {
  @IsOptional()
  @IsIn(SLIDE_SKINS, { message: 'defaultSkin 必须为 academic | chalk | paper' })
  defaultSkin?: SlideSkin;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  title?: string;

  @IsOptional()
  @IsObject()
  script?: UnifiedLessonScriptDto;
}

/** PUT /lecture/kp-lessons/:id/publish 请求体 */
export class PublishKpLessonDto extends UpdateKpLessonDto {}

/** POST /lecture/questions/:questionId/generate 请求体 */
export class GenerateQuestionExplainerDto {
  @IsOptional()
  @IsIn(SLIDE_SKINS, { message: 'defaultSkin 必须为 academic | chalk | paper' })
  defaultSkin?: SlideSkin;
}

/** PUT /lecture/question-explainers/:id/publish 请求体 */
export class PublishQuestionExplainerDto {
  @IsOptional()
  @IsObject()
  script?: UnifiedLessonScriptDto;
}

/** GET /student/kp/catalog 查询参数 */
export class StudentKpCatalogQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(16)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  grade?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  chapter?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  keyword?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit 必须为整数' })
  @Min(1, { message: 'limit 最小为 1' })
  @Max(600, { message: 'limit 最大为 600' })
  limit?: number;
}

/** GET /student/kp/:nodeId/hub 查询参数 */
export class StudentKpHubQueryDto {
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (value === true || value === 'true' || value === '1' || value === 1) return true;
    if (value === false || value === 'false' || value === '0' || value === 0) return false;
    return value;
  })
  @IsBoolean({ message: 'preview 必须为布尔值' })
  preview?: boolean;
}

/** POST /student/kp/:nodeId/examples/:questionId/check 请求体 */
export class CheckKpExampleDto {
  @IsOptional()
  @IsObject({ message: 'response 必须为对象' })
  response?: Record<string, unknown>;
}
