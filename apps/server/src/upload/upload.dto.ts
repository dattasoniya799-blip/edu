import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** openapi /uploads/sts requestBody */
export const UPLOAD_PURPOSES = ['question_figure', 'resource', 'answer_photo'] as const;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

/** 允许经 /uploads/view-url 换取签名直链的用途前缀(含服务端生成的教师详案 handout_teacher) */
export const VIEWABLE_PURPOSES = [...UPLOAD_PURPOSES, 'handout_teacher'] as const;
export type ViewablePurpose = (typeof VIEWABLE_PURPOSES)[number];

export class StsRequestDto {
  @IsIn(UPLOAD_PURPOSES) purpose: UploadPurpose;
  @IsString() @IsNotEmpty() @MaxLength(128) fileName: string;
}
