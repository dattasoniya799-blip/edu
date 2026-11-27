import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString } from 'class-validator';
import type { EdgeRelation } from '@jingyun/contracts';

const EDGE_RELATIONS = ['parent_child', 'prerequisite', 'related'] as const satisfies readonly EdgeRelation[];

/** GET /kp/nodes 查询参数(openapi:graphId 必填,grade/chapter/keyword 选填) */
export class KpNodesQueryDto {
  @Type(() => Number)
  @IsInt({ message: 'graphId 必填且必须为整数' })
  graphId: number;

  @IsOptional()
  @IsString()
  grade?: string;

  @IsOptional()
  @IsString()
  chapter?: string;

  @IsOptional()
  @IsString()
  keyword?: string;
}

/** GET /kp/edges 查询参数(openapi:graphId 必填,includeCrossSubject 选填默认 true,relation 可选) */
export class KpEdgesQueryDto {
  @Type(() => Number)
  @IsInt({ message: 'graphId 必填且必须为整数' })
  graphId: number;

  @IsOptional()
  @IsIn(EDGE_RELATIONS, { message: 'relation 必须为 parent_child | prerequisite | related' })
  relation?: EdgeRelation;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (value === true || value === 'true' || value === '1' || value === 1) return true;
    if (value === false || value === 'false' || value === '0' || value === 0) return false;
    return value;
  })
  @IsBoolean({ message: 'includeCrossSubject 必须为布尔值' })
  includeCrossSubject?: boolean;
}
