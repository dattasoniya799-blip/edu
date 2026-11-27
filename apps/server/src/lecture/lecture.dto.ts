import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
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

/** PUT /lecture/kp-lessons/:id/publish 请求体 */
export class PublishKpLessonDto {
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
  subject?: string;

  @IsOptional()
  @IsString()
  keyword?: string;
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
