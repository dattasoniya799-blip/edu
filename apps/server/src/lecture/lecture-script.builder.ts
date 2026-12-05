import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type {
  BoardBeatCardDto,
  KpNodeMetaDto,
  QuestionAnswer,
  QuestionFigure,
  QuestionType,
  RubricStep,
  SlideAnimEmbedDto,
  SlideBlockDto,
  SlideCheckpointDto,
  SlideGuideStyle,
  SlideSkin,
  SlideTemplateCode,
  UnifiedLessonBeatDto,
  UnifiedLessonScriptDto,
  UnifiedLessonSlideDto,
} from '@jingyun/contracts';
import { BizException } from '../ai/ai.codes';
import { LlmGatewayService } from '../ai/llm/llm-gateway.service';

export const VALID_TEMPLATES = new Set<SlideTemplateCode>([
  'hook_prereq',
  'formula_anatomy',
  'split_live_lab',
  'derivation_chain',
  'misconception_duel',
  'problem_3color',
  'active_checkpoint',
  'four_quadrant_summary',
]);

export const SUPPORTED_ANIM_TEMPLATES = new Set<string>([
  'math-quadratic-parabola',
  'math-linear-function',
  'math-pythagorean',
  'phys-buoyancy-archimedes',
  'phys-ohm-circuit',
  'phys-convex-lens',
  'chem-acid-base-ph',
]);

const VALID_GUIDE_STYLES = new Set<SlideGuideStyle>(['circle', 'laser', 'accent_bar']);
const VALID_CARD_KINDS = new Set<BoardBeatCardDto['kind']>([
  'heading',
  'formula',
  'points',
  'mistake',
  'summary',
]);
const VALID_TONES = new Set<NonNullable<SlideBlockDto['tone']>>([
  'primary',
  'green',
  'orange',
  'red',
  'violet',
]);

/**
 * 统一深校验同源双模剧本结构（生成、保存草稿、发布双模课及发布讲题剧本共用）。
 */
export function validateUnifiedScript(
  raw: unknown,
  expectedKind?: 'kp_lesson' | 'question_explainer',
): UnifiedLessonScriptDto {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new BadRequestException('script 必须为合法对象');
  }
  const script = raw as UnifiedLessonScriptDto;
  if (expectedKind && script.kind && script.kind !== expectedKind) {
    throw new BadRequestException(`script.kind 必须为 ${expectedKind}`);
  }
  if (!Array.isArray(script.slides) || script.slides.length === 0) {
    throw new BadRequestException('script.slides 必须为非空数组');
  }

  for (let idx = 0; idx < script.slides.length; idx++) {
    const s = script.slides[idx];
    const prefix = `第 ${idx + 1} 页幻灯片`;
    if (!s || typeof s !== 'object' || Array.isArray(s)) {
      throw new BadRequestException(`${prefix}结构无效`);
    }
    if (!VALID_TEMPLATES.has(s.template)) {
      throw new BadRequestException(`${prefix}的 template 非法`);
    }
    if (typeof s.title !== 'string' || !s.title.trim()) {
      throw new BadRequestException(`${prefix}缺少有效的 title`);
    }
    if (typeof s.boardColumnTitle !== 'string' || !s.boardColumnTitle.trim()) {
      throw new BadRequestException(`${prefix}缺少有效的 boardColumnTitle`);
    }
    if (!Array.isArray(s.blocks) || s.blocks.length === 0) {
      throw new BadRequestException(`${prefix}的 blocks 必须为非空数组`);
    }
    for (let bIdx = 0; bIdx < s.blocks.length; bIdx++) {
      const b = s.blocks[bIdx];
      if (
        !b ||
        typeof b !== 'object' ||
        typeof b.id !== 'string' ||
        !b.id.trim() ||
        typeof b.revealAtBeat !== 'number' ||
        !Number.isFinite(b.revealAtBeat) ||
        b.revealAtBeat < 0 ||
        typeof b.bodyLatex !== 'string' ||
        !b.bodyLatex.trim()
      ) {
        throw new BadRequestException(`${prefix}的第 ${bIdx + 1} 个内容块字段无效`);
      }
      if (b.tone !== undefined && !VALID_TONES.has(b.tone)) {
        throw new BadRequestException(`${prefix}的第 ${bIdx + 1} 个内容块 tone 非法`);
      }
    }

    if (!Array.isArray(s.beats) || s.beats.length === 0) {
      throw new BadRequestException(`${prefix}的 beats 必须为非空数组`);
    }
    for (let btIdx = 0; btIdx < s.beats.length; btIdx++) {
      const bt = s.beats[btIdx];
      if (
        !bt ||
        typeof bt !== 'object' ||
        typeof bt.narration !== 'string' ||
        !bt.narration.trim()
      ) {
        throw new BadRequestException(`${prefix}的第 ${btIdx + 1} 个节拍缺少有效旁白`);
      }
      if (bt.guideStyle !== undefined && !VALID_GUIDE_STYLES.has(bt.guideStyle)) {
        throw new BadRequestException(`${prefix}的第 ${btIdx + 1} 个节拍 guideStyle 非法`);
      }
      const bc = bt.boardCard;
      if (
        !bc ||
        typeof bc !== 'object' ||
        typeof bc.id !== 'string' ||
        !bc.id.trim() ||
        !VALID_CARD_KINDS.has(bc.kind) ||
        typeof bc.label !== 'string' ||
        !bc.label.trim() ||
        typeof bc.bodyLatex !== 'string' ||
        !bc.bodyLatex.trim()
      ) {
        throw new BadRequestException(`${prefix}的第 ${btIdx + 1} 个节拍缺少有效同源白板卡`);
      }
    }

    if (s.template === 'active_checkpoint' || s.checkpoint != null) {
      const cp = s.checkpoint;
      if (
        !cp ||
        typeof cp !== 'object' ||
        typeof cp.stemLatex !== 'string' ||
        !cp.stemLatex.trim() ||
        !Array.isArray(cp.options) ||
        cp.options.length < 2 ||
        typeof cp.correctLabel !== 'string' ||
        !cp.correctLabel.trim() ||
        !cp.options.some(
          (o) =>
            o &&
            typeof o.label === 'string' &&
            o.label === cp.correctLabel &&
            typeof o.contentLatex === 'string' &&
            o.contentLatex.trim().length > 0,
        ) ||
        typeof cp.explanationLatex !== 'string' ||
        !cp.explanationLatex.trim()
      ) {
        throw new BadRequestException(`${prefix}的秒测题 checkpoint 结构无效`);
      }
    }

    if (s.template === 'split_live_lab' || s.anim != null) {
      const anim = s.anim;
      if (
        !anim ||
        typeof anim !== 'object' ||
        typeof anim.templateId !== 'string' ||
        !anim.templateId.trim() ||
        typeof anim.title !== 'string' ||
        !anim.title.trim()
      ) {
        throw new BadRequestException(`${prefix}的互动实验 anim 结构无效`);
      }
    }
  }

  return script;
}

export interface RealCheckpointQuestionInput {
  id: number;
  stemLatex: string;
  options: { label: string; contentLatex: string }[];
  correctLabel: string;
  analysisLatex: string | null;
}

export interface KpLessonBuildInput {
  orgId: number;
  userId: number;
  node: {
    id: number;
    code: string;
    name: string;
    subject: string;
    grade: string | null;
    chapter: string | null;
    section: string | null;
    summary: string | null;
    content: string | null;
    meta: KpNodeMetaDto;
  };
  prereqs: {
    nodeId: number;
    code: string;
    name: string;
    crossSubject: boolean;
  }[];
  checkpointQuestion?: RealCheckpointQuestionInput | null;
  defaultSkin: SlideSkin;
  focusNote?: string;
}

export interface QuestionExplainerBuildInput {
  orgId: number;
  userId: number;
  question: {
    id: number;
    type: QuestionType;
    stage: string;
    subject: string;
    chapter: string | null;
    stemLatex: string;
    figures: QuestionFigure[];
    options: { label: string; contentLatex: string; isCorrect?: boolean }[];
    answer: QuestionAnswer | null;
    rubric: RubricStep[];
    analysisLatex: string | null;
    analysisBriefLatex: string | null;
    analysisDetailLatex: string | null;
    tags: { nodeId: number; code: string; name: string }[];
  };
  defaultSkin: SlideSkin;
}

/**
 * 同源双模课（HTML 动态 PPT ⇄ AI 演算白板）与讲题剧本生成器（Stage 3 C-3）：
 * - 基于八大母版（T1–T8）与三类引导（circle / laser / accent_bar）构建同源剧本；
 * - 经 LlmGatewayService.complete({ feature: 'lecture', ... }) 调用并落账 ai_calls（额度熔断真生效）；
 * - LLM 成功生成标 source: 'llm'，回退模板生成标 source: 'template'；
 * - 模板模式下仅当挂载真实已发布 single 客观例题时才生成 active_checkpoint 秒测页，严禁拼凑假干扰项；
 * - 互动实验 templateId 严格映射到播放器真实支持的 7 大实验模板。
 */
@Injectable()
export class LectureScriptBuilder {
  private readonly logger = new Logger('LectureScriptBuilder');

  constructor(private readonly llm: LlmGatewayService) {}

  async buildKpLessonScript(input: KpLessonBuildInput): Promise<UnifiedLessonScriptDto> {
    const base = this.buildDeterministicKpLesson(input);
    const llmRaw = await this.invokeLectureLlm(
      input.orgId,
      input.userId,
      'kp_lesson',
      {
        subject: input.node.subject,
        kpCode: input.node.code,
        kpName: input.node.name,
        grade: input.node.grade,
        chapter: input.node.chapter,
        summary: input.node.summary,
        content: (input.node.content ?? '').slice(0, 1200),
        meta: {
          aiIntuition: input.node.meta.aiIntuition ?? null,
          imageSummary: input.node.meta.imageSummary ?? null,
          sides: (input.node.meta.sides ?? []).slice(0, 4),
        },
        checkpointQuestion: input.checkpointQuestion ?? null,
        supportedAnimTemplates: [...SUPPORTED_ANIM_TEMPLATES],
        prereqs: input.prereqs,
        focusNote: input.focusNote ?? null,
        baseOutlineTemplates: base.slides.map((s) => ({
          seq: s.seq,
          template: s.template,
          title: s.title,
        })),
      },
    );
    if (!llmRaw) return base;
    return this.mergeScript(base, llmRaw, { forceFirstTemplate: 'hook_prereq' });
  }

  async buildQuestionExplainerScript(input: QuestionExplainerBuildInput): Promise<UnifiedLessonScriptDto> {
    const base = this.buildDeterministicQuestionExplainer(input);
    const llmRaw = await this.invokeLectureLlm(
      input.orgId,
      input.userId,
      'question_explainer',
      {
        questionId: input.question.id,
        type: input.question.type,
        subject: input.question.subject,
        chapter: input.question.chapter,
        stemLatex: input.question.stemLatex,
        figures: input.question.figures,
        options: input.question.options,
        answer: input.question.answer,
        rubric: input.question.rubric,
        analysisLatex: input.question.analysisLatex,
        tags: input.question.tags,
        baseOutlineTemplates: base.slides.map((s) => ({
          seq: s.seq,
          template: s.template,
          title: s.title,
        })),
      },
    );
    if (!llmRaw) return base;
    return this.mergeScript(base, llmRaw, { forceFirstTemplate: 'problem_3color' });
  }

  // ---------------- AI 网关调用（含计量/熔断与安全兜底） ----------------

  private async invokeLectureLlm(
    orgId: number,
    userId: number,
    kind: 'kp_lesson' | 'question_explainer',
    context: Record<string, unknown>,
  ): Promise<Record<string, unknown> | null> {
    const presentationDisciplines = [
      '面向学生的讲解文案（narration、speechText、blocks 与 boardCard 正文）必须遵守四条呈现纪律：',
      '1. 先给一句简短实质性定位/回应，再展开下一步引导；',
      '2. 每给出一条关键公式或步骤，紧跟一句大白话物理/几何含义解释；',
      '3. 提及图示/箭头/受力或变化方向时说明明确含义，不把定性示意图当作定量证明；',
      '4. 面向学生的讲解文案中严禁出现任何内部节点 ID、模板代号、字段名或工具名（仅用于 JSON 结构字段本身）。',
    ];
    const systemPrompt =
      kind === 'kp_lesson'
        ? [
            '你是中国初中教研专家，负责生成《同源双模课堂剧本》JSON（UnifiedLessonScriptDto）。',
            '必须严格输出合法 JSON（不含 markdown 代码块），包含 slides 数组。',
            '母版枚举仅限: hook_prereq, formula_anatomy, split_live_lab, derivation_chain, misconception_duel, problem_3color, active_checkpoint, four_quadrant_summary。',
            `若使用 split_live_lab，anim.templateId 仅限: ${[...SUPPORTED_ANIM_TEMPLATES].join(', ')}。`,
            '若 checkpointQuestion 为 null，请勿生成 active_checkpoint 母版；严禁捏造虚假选项。',
            '每个 slide 含 seq, template, title, boardColumnTitle, blocks, beats；每个 beat 含 seq, narration, focusBlockId, guideStyle(circle|laser|accent_bar), boardCard({id,kind,label,bodyLatex,circleSnippet})。',
            '所有数学/理化公式必须使用标准 KaTeX $...$ 语法。',
            ...presentationDisciplines,
          ].join('\n')
        : [
            '你是中国初中名师讲题专家，负责生成《同源双模讲题剧本》JSON（UnifiedLessonScriptDto）。',
            '必须严格输出合法 JSON（不含 markdown 代码块），第 1 页 template 必须为 problem_3color（审题三色拆解，若含 figures 须提示结合题图读条件），第 2 页为 derivation_chain，第 3 页为 four_quadrant_summary。',
            'guideStyle 仅限 circle | laser | accent_bar，每个 beat 都须配同源 boardCard（含 circleSnippet）。',
            '所有公式必须使用标准 KaTeX $...$ 语法。',
            ...presentationDisciplines,
          ].join('\n');

    let text: string;
    try {
      text = await this.llm.complete({
        feature: 'lecture',
        orgId,
        trace: { userId },
        options: { temperature: 0.3, maxTokens: 3200, jsonObject: true },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: JSON.stringify(context) },
        ],
      });
    } catch (e) {
      if (e instanceof BizException) throw e;
      this.logger.warn(`lecture LLM 调用异常，回落确定性剧本: ${(e as Error).message}`);
      return null;
    }

    return this.tryParseJsonObject(text);
  }

  private tryParseJsonObject(text: string): Record<string, unknown> | null {
    const trimmed = (text ?? '').trim();
    if (!trimmed) return null;
    const parse = (s: string) => {
      try {
        const v = JSON.parse(s);
        return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
      } catch {
        return null;
      }
    };
    const direct = parse(trimmed);
    if (direct) return direct;
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) return parse(trimmed.slice(start, end + 1));
    return null;
  }

  private isValidCheckpoint(cp: unknown): cp is SlideCheckpointDto {
    if (!cp || typeof cp !== 'object') return false;
    const o = cp as SlideCheckpointDto;
    return (
      typeof o.stemLatex === 'string' &&
      o.stemLatex.trim().length > 0 &&
      Array.isArray(o.options) &&
      o.options.length >= 2 &&
      typeof o.correctLabel === 'string' &&
      o.options.some(
        (opt) =>
          opt &&
          typeof opt.label === 'string' &&
          opt.label === o.correctLabel &&
          typeof opt.contentLatex === 'string' &&
          opt.contentLatex.trim().length > 0,
      ) &&
      typeof o.explanationLatex === 'string' &&
      o.explanationLatex.trim().length > 0
    );
  }

  private normalizeAnim(rawAnim: unknown, fallback?: SlideAnimEmbedDto | null): SlideAnimEmbedDto | null {
    if (rawAnim && typeof rawAnim === 'object') {
      const a = rawAnim as Record<string, unknown>;
      const tid = typeof a.templateId === 'string' ? a.templateId.trim() : '';
      const title = typeof a.title === 'string' ? a.title.trim() : '';
      if (SUPPORTED_ANIM_TEMPLATES.has(tid) && title) {
        return {
          templateId: tid,
          title,
          ...(a.params && typeof a.params === 'object' ? { params: a.params as Record<string, unknown> } : {}),
          ...(Array.isArray(a.stepByBeat)
            ? { stepByBeat: a.stepByBeat.filter((x): x is string | number => typeof x === 'string' || typeof x === 'number') }
            : {}),
        };
      }
    }
    if (fallback && SUPPORTED_ANIM_TEMPLATES.has(fallback.templateId)) {
      return fallback;
    }
    return null;
  }

  private mergeScript(
    base: UnifiedLessonScriptDto,
    raw: Record<string, unknown>,
    opts: { forceFirstTemplate?: SlideTemplateCode },
  ): UnifiedLessonScriptDto {
    const rawSlides = Array.isArray(raw.slides) ? raw.slides : null;
    if (!rawSlides || rawSlides.length < 3) return base;

    const normalizedSlides: UnifiedLessonSlideDto[] = [];
    for (let idx = 0; idx < rawSlides.length; idx++) {
      const s = rawSlides[idx];
      if (!s || typeof s !== 'object') return base;
      const obj = s as Record<string, unknown>;
      const rawTemplate = String(obj.template ?? '');
      let template = VALID_TEMPLATES.has(rawTemplate as SlideTemplateCode)
        ? (rawTemplate as SlideTemplateCode)
        : null;
      if (!template) return base;
      if (idx === 0 && opts.forceFirstTemplate && template !== opts.forceFirstTemplate) {
        return base;
      }

      const baseSlide = base.slides.find((bs) => bs.template === template);
      let resolvedAnim: SlideAnimEmbedDto | null = null;
      if (template === 'split_live_lab') {
        resolvedAnim = this.normalizeAnim(obj.anim, baseSlide?.anim ?? null);
        if (!resolvedAnim) {
          template = 'derivation_chain';
        }
      }

      let resolvedCheckpoint: SlideCheckpointDto | null = null;
      if (template === 'active_checkpoint') {
        if (baseSlide?.checkpoint) {
          resolvedCheckpoint = baseSlide.checkpoint;
        } else if (this.isValidCheckpoint(obj.checkpoint)) {
          resolvedCheckpoint = obj.checkpoint;
        } else {
          // 无有效真题秒测配置时跳过该幻灯片，禁止下发残缺或假选项秒测
          continue;
        }
      }

      const title =
        typeof obj.title === 'string' && obj.title.trim()
          ? obj.title.trim()
          : base.slides[idx]?.title;
      const boardColumnTitle =
        typeof obj.boardColumnTitle === 'string' && obj.boardColumnTitle.trim()
          ? obj.boardColumnTitle.trim()
          : base.slides[idx]?.boardColumnTitle ?? '演算白板';
      if (!title) return base;

      const rawBlocks = Array.isArray(obj.blocks) ? obj.blocks : [];
      const blocks: SlideBlockDto[] = rawBlocks
        .filter((b): b is Record<string, unknown> => !!b && typeof b === 'object')
        .map((b, bIdx) => ({
          id: typeof b.id === 'string' && b.id.trim() ? b.id.trim() : `s${idx + 1}-b${bIdx + 1}`,
          revealAtBeat:
            typeof b.revealAtBeat === 'number' && Number.isFinite(b.revealAtBeat) && b.revealAtBeat >= 0
              ? Math.floor(b.revealAtBeat)
              : bIdx,
          ...(typeof b.label === 'string' && b.label.trim() ? { label: b.label.trim() } : {}),
          bodyLatex: typeof b.bodyLatex === 'string' ? b.bodyLatex : '',
          ...(typeof b.noteLatex === 'string' && b.noteLatex.trim() ? { noteLatex: b.noteLatex.trim() } : {}),
          ...(VALID_TONES.has(b.tone as NonNullable<SlideBlockDto['tone']>)
            ? { tone: b.tone as NonNullable<SlideBlockDto['tone']> }
            : {}),
          ...(Array.isArray(b.marks)
            ? {
                marks: b.marks
                  .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object')
                  .filter(
                    (m) =>
                      typeof m.text === 'string' &&
                      (m.kind === 'key' || m.kind === 'data' || m.kind === 'hidden'),
                  )
                  .map((m) => ({
                    text: String(m.text),
                    kind: m.kind as 'key' | 'data' | 'hidden',
                  })),
              }
            : {}),
        }))
        .filter((b) => b.bodyLatex.trim().length > 0);

      if (!blocks.length) return base;
      const blockIds = new Set(blocks.map((b) => b.id));

      const rawBeats = Array.isArray(obj.beats) ? obj.beats : [];
      const beats: UnifiedLessonBeatDto[] = rawBeats
        .filter((bt): bt is Record<string, unknown> => !!bt && typeof bt === 'object')
        .map((bt, btIdx): UnifiedLessonBeatDto | null => {
          const narration = typeof bt.narration === 'string' ? bt.narration.trim() : '';
          const bc = bt.boardCard;
          if (!narration || !bc || typeof bc !== 'object') return null;
          const bcObj = bc as Record<string, unknown>;
          const bcBody = typeof bcObj.bodyLatex === 'string' ? bcObj.bodyLatex.trim() : '';
          const bcLabel = typeof bcObj.label === 'string' ? bcObj.label.trim() : '';
          if (!bcBody || !bcLabel) return null;

          const guide = VALID_GUIDE_STYLES.has(bt.guideStyle as SlideGuideStyle)
            ? (bt.guideStyle as SlideGuideStyle)
            : (['accent_bar', 'laser', 'circle'][btIdx % 3] as SlideGuideStyle);
          const focusId =
            typeof bt.focusBlockId === 'string' && blockIds.has(bt.focusBlockId)
              ? bt.focusBlockId
              : blocks[Math.min(btIdx, blocks.length - 1)].id;
          const kind = VALID_CARD_KINDS.has(bcObj.kind as BoardBeatCardDto['kind'])
            ? (bcObj.kind as BoardBeatCardDto['kind'])
            : 'points';

          return {
            seq: btIdx + 1,
            narration,
            speechText:
              typeof bt.speechText === 'string' && bt.speechText.trim()
                ? bt.speechText.trim()
                : narration,
            focusBlockId: focusId,
            guideStyle: guide,
            boardCard: {
              id:
                typeof bcObj.id === 'string' && bcObj.id.trim()
                  ? bcObj.id.trim()
                  : `s${idx + 1}-c${btIdx + 1}`,
              kind,
              label: bcLabel,
              bodyLatex: bcBody,
              circleSnippet: typeof bcObj.circleSnippet === 'string' ? bcObj.circleSnippet : null,
            },
          };
        })
        .filter((x): x is UnifiedLessonBeatDto => x !== null);

      if (!beats.length) return base;

      normalizedSlides.push({
        seq: normalizedSlides.length + 1,
        template,
        title,
        subtitle: typeof obj.subtitle === 'string' ? obj.subtitle : baseSlide?.subtitle ?? null,
        boardColumnTitle,
        ...(normalizedSlides.length === 0 && base.slides[0]?.prereqChips
          ? { prereqChips: base.slides[0].prereqChips }
          : {}),
        ...(typeof obj.formulaHeroLatex === 'string' && obj.formulaHeroLatex.trim()
          ? { formulaHeroLatex: obj.formulaHeroLatex.trim() }
          : baseSlide?.formulaHeroLatex
            ? { formulaHeroLatex: baseSlide.formulaHeroLatex }
            : {}),
        blocks,
        ...(resolvedAnim ? { anim: resolvedAnim } : {}),
        ...(resolvedCheckpoint ? { checkpoint: resolvedCheckpoint } : {}),
        beats,
      });
    }

    if (normalizedSlides.length < 3) return base;

    return {
      ...base,
      source: 'llm',
      title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : base.title,
      slides: normalizedSlides,
    };
  }

  // ---------------- 确定性知识点双模课生成器 ----------------

  public buildDeterministicKpLesson(input: KpLessonBuildInput): UnifiedLessonScriptDto {
    const { node, prereqs, checkpointQuestion, defaultSkin, focusNote } = input;
    const meta = node.meta ?? {};
    const textPool = [node.summary, node.content, meta.imageSummary, meta.aiIntuition]
      .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      .join('\n');

    const formulaHero = this.extractCoreFormula(textPool);
    const keyLines = this.extractKeyLines(node.content || node.summary || '', 3);
    const intuition =
      meta.aiIntuition?.trim() ||
      node.summary?.trim() ||
      `理解「${node.name}」的本质含义、成立条件与常见应用场景。`;

    // T1: hook_prereq
    const slide1Blocks: SlideBlockDto[] = [
      {
        id: 't1-intuition',
        revealAtBeat: 0,
        label: '直观导读',
        bodyLatex: intuition,
        noteLatex: meta.imageSummary ? `图解要点：${this.clip(meta.imageSummary, 90)}` : undefined,
        tone: 'primary',
      },
      {
        id: 't1-prereq',
        revealAtBeat: 1,
        label: '知识脉络',
        bodyLatex: prereqs.length
          ? `学习本节前需先掌握：${prereqs.map((p) => `**${p.name}**`).join('、')}。`
          : `「${node.name}」是${node.subject}${node.chapter ? `（${node.chapter}）` : ''}的核心基础节点。`,
        tone: 'green',
      },
    ];
    if (focusNote?.trim()) {
      slide1Blocks.push({
        id: 't1-focus',
        revealAtBeat: 2,
        label: '本讲教学提示',
        bodyLatex: focusNote.trim(),
        tone: 'orange',
      });
    }

    const slide1Beats: UnifiedLessonBeatDto[] = [
      {
        seq: 1,
        narration: `先建立直观感觉：${intuition}`,
        speechText: `我们先建立对${node.name}的直观感觉。${intuition}`,
        focusBlockId: 't1-intuition',
        guideStyle: 'accent_bar',
        boardCard: {
          id: 'c1-1',
          kind: 'heading',
          label: '核心定位',
          bodyLatex: `${node.name}：${this.clip(intuition, 70)}`,
          circleSnippet: node.name,
        },
      },
      {
        seq: 2,
        narration: prereqs.length
          ? `注意前置衔接：先回顾${prereqs.map((p) => p.name).join('、')}，再过渡到本节规律。`
          : `明确本节在${node.subject}体系中的位置，带着问题进入推导。`,
        speechText: prereqs.length
          ? `在展开之前，先确认前置基础${prereqs[0].name}是否扎实。`
          : `明确本节定位后，我们进入核心规律的解剖。`,
        focusBlockId: 't1-prereq',
        guideStyle: 'circle',
        boardCard: {
          id: 'c1-2',
          kind: 'points',
          label: '前置铺垫',
          bodyLatex: prereqs.length
            ? prereqs.map((p) => `· ${p.name}${p.crossSubject ? '（跨学科）' : ''}`).join('\n')
            : `· 主干入口：${node.name}`,
          circleSnippet: prereqs[0]?.name ?? node.name,
        },
      },
    ];
    if (focusNote?.trim()) {
      slide1Beats.push({
        seq: 3,
        narration: `老师特别提醒：${focusNote.trim()}`,
        speechText: `本节课还要特别关注：${focusNote.trim()}`,
        focusBlockId: 't1-focus',
        guideStyle: 'laser',
        boardCard: {
          id: 'c1-3',
          kind: 'points',
          label: '教师叮嘱',
          bodyLatex: focusNote.trim(),
          circleSnippet: this.clip(focusNote.trim(), 12),
        },
      });
    }

    const slide1: UnifiedLessonSlideDto = {
      seq: 1,
      template: 'hook_prereq',
      title: `${node.name} · 情境导入与前置关联`,
      subtitle: [node.grade, node.chapter, node.section].filter(Boolean).join(' · ') || node.subject,
      boardColumnTitle: '导学与前置图谱',
      prereqChips: prereqs.map((p) => ({
        nodeId: p.nodeId,
        code: p.code,
        name: p.name,
        crossSubject: p.crossSubject,
      })),
      blocks: slide1Blocks,
      beats: slide1Beats,
    };

    // T2 / T4: formula_anatomy or derivation_chain
    const s2Template: SlideTemplateCode = formulaHero ? 'formula_anatomy' : 'derivation_chain';
    const point1 = keyLines[0] || node.summary?.trim() || `${node.name}揭示了核心物理/数量关系。`;
    const point2 = keyLines[1] || '逐项确认每个符号/条件的物理意义与国际单位/取值范围。';
    const point3 = keyLines[2] || '注意公式或定理的适用前提，切忌脱离条件硬套。';

    const slide2: UnifiedLessonSlideDto = {
      seq: 2,
      template: s2Template,
      title: `${node.name} · ${formulaHero ? '公式解剖与物理意义' : '概念精讲与推导链路'}`,
      subtitle: formulaHero ? '抓住等式左右与适用条件' : '从定义出发完成严密推导',
      boardColumnTitle: formulaHero ? '核心公式解剖' : '概念推导链',
      formulaHeroLatex: formulaHero ? `$${formulaHero}$` : null,
      blocks: [
        {
          id: 't2-core',
          revealAtBeat: 0,
          label: formulaHero ? '核心表达' : '核心定义',
          bodyLatex: formulaHero ? `核心关系式：$${formulaHero}$。${point1}` : point1,
          tone: 'primary',
        },
        {
          id: 't2-detail',
          revealAtBeat: 1,
          label: '要素拆解',
          bodyLatex: point2,
          tone: 'green',
        },
        {
          id: 't2-cond',
          revealAtBeat: 2,
          label: '适用边界',
          bodyLatex: point3,
          tone: 'orange',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: formulaHero
            ? `看核心式子 $${formulaHero}$：先锁定等号两边分别代表什么量。`
            : `第一步先明确核心定义：${point1}`,
          speechText: `我们先看最核心的表达。${point1}`,
          focusBlockId: 't2-core',
          guideStyle: 'laser',
          boardCard: {
            id: 'c2-1',
            kind: 'formula',
            label: formulaHero ? '核心公式' : '核心定义',
            bodyLatex: formulaHero ? `$${formulaHero}$` : this.clip(point1, 80),
            circleSnippet: formulaHero ? this.wrapMath(formulaHero) : node.name,
          },
        },
        {
          seq: 2,
          narration: `逐项拆解关键词与单位：${point2}`,
          speechText: `接着把每个关键要素拆开看：${point2}`,
          focusBlockId: 't2-detail',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'c2-2',
            kind: 'points',
            label: '要素拆解',
            bodyLatex: this.clip(point2, 85),
            circleSnippet: this.pickSnippet(point2, node.name),
          },
        },
        {
          seq: 3,
          narration: `最后盯紧前提条件：${point3}`,
          speechText: `记住它的适用条件：${point3}`,
          focusBlockId: 't2-cond',
          guideStyle: 'circle',
          boardCard: {
            id: 'c2-3',
            kind: 'points',
            label: '成立条件',
            bodyLatex: this.clip(point3, 85),
            circleSnippet: '适用',
          },
        },
      ],
    };

    const slides: UnifiedLessonSlideDto[] = [slide1, slide2];

    // T3: split_live_lab（仅在匹配到播放器真实支持的 7 大互动实验模板时生成；否则使用 derivation_chain 推演页）
    const animMeta = this.matchAnimTemplate(
      node.subject,
      `${node.chapter ?? ''} ${node.section ?? ''} ${node.name} ${textPool}`,
    );
    const labSummary =
      meta.imageSummary?.trim() || `通过动态调节关键参数，直观观察「${node.name}」的连续变化过程。`;

    if (animMeta) {
      slides.push({
        seq: slides.length + 1,
        template: 'split_live_lab',
        title: `${node.name} · 左讲右演动态实验`,
        subtitle: '边调控参数、边看实时演化',
        boardColumnTitle: '实验观察与归纳',
        anim: {
          templateId: animMeta.templateId,
          title: animMeta.title,
          params: { subject: node.subject, kpCode: node.code, kpName: node.name },
          stepByBeat: [0, 4, 10],
        },
        blocks: [
          {
            id: 't3-step1',
            revealAtBeat: 0,
            label: '阶段 1 · 初始状态',
            bodyLatex: `观察初始状态下的核心变量关系：${this.clip(labSummary, 80)}`,
            tone: 'primary',
          },
          {
            id: 't3-step2',
            revealAtBeat: 1,
            label: '阶段 2 · 控制变量变化',
            bodyLatex: '单步增大/改变自变量，对比现象或图像斜率、截距、受力的同步变化。',
            tone: 'orange',
          },
          {
            id: 't3-step3',
            revealAtBeat: 2,
            label: '阶段 3 · 定量结论收敛',
            bodyLatex: formulaHero
              ? `实验数据与 $${formulaHero}$ 完全吻合，体现定量因果关系。`
              : `归纳出「${node.name}」在典型场景中的定性与定量变化规律。`,
            tone: 'green',
          },
        ],
        beats: [
          {
            seq: 1,
            narration: '先看实验初始态（步进 0）：明确要控制哪些量不变，观察哪个量变化。',
            speechText: '看右侧演示，初始状态时，我们先确定控制变量。',
            focusBlockId: 't3-step1',
            guideStyle: 'accent_bar',
            boardCard: {
              id: 'c3-1',
              kind: 'points',
              label: '初始设定',
              bodyLatex: this.clip(labSummary, 75),
              circleSnippet: '控制变量',
            },
          },
          {
            seq: 2,
            narration: '推进到中段（步进 4）：注意看右侧数值与图像趋势，思考为什么会这样变化。',
            speechText: '现在把参数调到中间位置，观察图形和读数的同步变化。',
            focusBlockId: 't3-step2',
            guideStyle: 'laser',
            boardCard: {
              id: 'c3-2',
              kind: 'points',
              label: '动态变化',
              bodyLatex: '单变量改变 → 目标量按规律单调/分段响应',
              circleSnippet: '同步响应',
            },
          },
          {
            seq: 3,
            narration: '到达终态（步进 10）：把观察到的现象翻译成考场可用的定量结论。',
            speechText: '到最后一步，我们把现象收敛成可以做题用的定量结论。',
            focusBlockId: 't3-step3',
            guideStyle: 'circle',
            boardCard: {
              id: 'c3-3',
              kind: 'summary',
              label: '实验结论',
              bodyLatex: formulaHero ? `$${formulaHero}$ 规律成立` : `${node.name} 核心变化规律成立`,
              circleSnippet: formulaHero ? this.wrapMath(formulaHero) : node.name,
            },
          },
        ],
      });
    } else {
      slides.push({
        seq: slides.length + 1,
        template: 'derivation_chain',
        title: `${node.name} · 典型情境与应用推演`,
        subtitle: '由核心概念走向标准解题步骤',
        boardColumnTitle: '应用推演板书',
        blocks: [
          {
            id: 't3-scene',
            revealAtBeat: 0,
            label: '步骤 1 · 识别题眼',
            bodyLatex: `从题干或图表中提取关键条件：${this.clip(labSummary, 80)}`,
            tone: 'primary',
          },
          {
            id: 't3-apply',
            revealAtBeat: 1,
            label: '步骤 2 · 匹配规律',
            bodyLatex: formulaHero
              ? `验证适用条件后代入 $${formulaHero}$ 进行严密推演。`
              : `对照「${node.name}」的判定标准逐步核验。`,
            tone: 'green',
          },
        ],
        beats: [
          {
            seq: 1,
            narration: `遇到考查「${node.name}」的问题，第一步先圈出关键条件与研究对象。`,
            speechText: `在具体题目中，第一步先锁定研究对象与已知条件。`,
            focusBlockId: 't3-scene',
            guideStyle: 'accent_bar',
            boardCard: {
              id: 'c3-1',
              kind: 'points',
              label: '识别题眼',
              bodyLatex: this.clip(labSummary, 75),
              circleSnippet: node.name,
            },
          },
          {
            seq: 2,
            narration: '第二步将条件与本节规律逐一对应，完成规范推导。',
            speechText: '第二步代入本节核心规律得出结论。',
            focusBlockId: 't3-apply',
            guideStyle: 'laser',
            boardCard: {
              id: 'c3-2',
              kind: 'summary',
              label: '规律匹配',
              bodyLatex: formulaHero ? `代入 $${formulaHero}$ 求解` : `对照「${node.name}」判据核验`,
              circleSnippet: formulaHero ? this.wrapMath(formulaHero) : node.name,
            },
          },
        ],
      });
    }

    // T5: misconception_duel
    const sides = Array.isArray(meta.sides) ? meta.sides : [];
    const mistakeSide =
      sides.find((s) => /误|错|注|坑|辨/.test(`${s.kind} ${s.title ?? ''} ${s.body}`)) ?? sides[0];
    const tipSide =
      sides.find((s) => s !== mistakeSide && /点|法|技|析|记/.test(`${s.kind} ${s.title ?? ''} ${s.body}`)) ??
      sides[1];

    const misconceptionText = mistakeSide?.body?.trim()
      ? mistakeSide.body.trim()
      : `容易忽略「${node.name}」的成立前提或单位/符号方向，直接套用结论导致出错。`;
    const correctionText = tipSide?.body?.trim()
      ? tipSide.body.trim()
      : `做题时先圈出限定条件与参考量，再代入「${node.name}」对应的公式或判据检验。`;

    slides.push({
      seq: slides.length + 1,
      template: 'misconception_duel',
      title: `${node.name} · 正误对决与避坑指南`,
      subtitle: '对比高频误区与标准解法',
      boardColumnTitle: '易错红线辨析',
      blocks: [
        {
          id: 't5-wrong',
          revealAtBeat: 0,
          label: `常见误区（${mistakeSide?.title || mistakeSide?.kind || '易错点'}）`,
          bodyLatex: misconceptionText,
          tone: 'red',
        },
        {
          id: 't5-right',
          revealAtBeat: 1,
          label: `正确辨析（${tipSide?.title || tipSide?.kind || '点拨'}）`,
          bodyLatex: correctionText,
          tone: 'green',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: `红牌警报！最常踩的坑在这里：${this.clip(misconceptionText, 80)}`,
          speechText: `注意看这个高频误区：${this.clip(misconceptionText, 70)}`,
          focusBlockId: 't5-wrong',
          guideStyle: 'circle',
          boardCard: {
            id: 'c4-1',
            kind: 'mistake',
            label: '易错雷区',
            bodyLatex: this.clip(misconceptionText, 85),
            circleSnippet: this.pickSnippet(misconceptionText, '忽略'),
          },
        },
        {
          seq: 2,
          narration: `正确打开方式：${this.clip(correctionText, 80)}`,
          speechText: `正确的做法应该是：${this.clip(correctionText, 70)}`,
          focusBlockId: 't5-right',
          guideStyle: 'laser',
          boardCard: {
            id: 'c4-2',
            kind: 'points',
            label: '正确拆招',
            bodyLatex: this.clip(correctionText, 85),
            circleSnippet: this.pickSnippet(correctionText, '检验'),
          },
        },
      ],
    });

    // Optional T7: active_checkpoint —— 仅当存在真实已发布 single 客观例题时生成（绝不拼凑假选项）
    if (
      checkpointQuestion &&
      checkpointQuestion.options.length >= 2 &&
      checkpointQuestion.options.some((o) => o.label === checkpointQuestion.correctLabel)
    ) {
      const explanation =
        checkpointQuestion.analysisLatex?.trim() ||
        `依据「${node.name}」核心规律，正确选项为 ${checkpointQuestion.correctLabel}。`;
      const checkpoint: SlideCheckpointDto = {
        stemLatex: checkpointQuestion.stemLatex,
        options: checkpointQuestion.options.map((o) => ({
          label: o.label,
          contentLatex: o.contentLatex,
        })),
        correctLabel: checkpointQuestion.correctLabel,
        explanationLatex: explanation,
      };
      const correctOpt = checkpoint.options.find((o) => o.label === checkpoint.correctLabel);

      slides.push({
        seq: slides.length + 1,
        template: 'active_checkpoint',
        title: `${node.name} · 真题秒测验`,
        subtitle: '先独立作答，再核对解析',
        boardColumnTitle: '随堂真题秒测',
        checkpoint,
        blocks: [
          {
            id: 't7-q',
            revealAtBeat: 0,
            label: '真题秒测',
            bodyLatex: checkpoint.stemLatex,
            tone: 'primary',
          },
          {
            id: 't7-exp',
            revealAtBeat: 1,
            label: `答案与解析（选 ${checkpoint.correctLabel}）`,
            bodyLatex: checkpoint.explanationLatex,
            tone: 'green',
          },
        ],
        beats: [
          {
            seq: 1,
            narration: `先独立思考作答这道真题：${this.clip(checkpoint.stemLatex, 70)}`,
            speechText: `来做一道随堂真题检测：${this.clip(checkpoint.stemLatex, 60)}`,
            focusBlockId: 't7-q',
            guideStyle: 'accent_bar',
            boardCard: {
              id: 'c5-1',
              kind: 'points',
              label: '真题秒测',
              bodyLatex: this.clip(checkpoint.stemLatex, 85),
              circleSnippet: node.name,
            },
          },
          {
            seq: 2,
            narration: `公布答案：选 ${checkpoint.correctLabel}。${this.clip(checkpoint.explanationLatex, 80)}`,
            speechText: `正确答案是 ${checkpoint.correctLabel}。${this.clip(checkpoint.explanationLatex, 70)}`,
            focusBlockId: 't7-exp',
            guideStyle: 'circle',
            boardCard: {
              id: 'c5-2',
              kind: 'summary',
              label: `正解：${checkpoint.correctLabel}`,
              bodyLatex: this.clip(checkpoint.explanationLatex, 90),
              circleSnippet: correctOpt?.contentLatex ?? checkpoint.correctLabel,
            },
          },
        ],
      });
    }

    // T8: four_quadrant_summary
    const summarySeq = slides.length + 1;
    const q1Text = formulaHero ? `核心规律：$${formulaHero}$` : `核心概念：${this.clip(point1, 70)}`;
    const q2Text = this.clip(misconceptionText, 70);
    const q3Text = `审题先标已知量与限制条件，再选「${node.name}」对应关系列式求解。`;
    const q4Text = prereqs.length
      ? `上连「${prereqs[0].name}」，下接综合压轴与跨章迁移题。`
      : `将「${node.name}」与图像、实验探究题结合迁移练习。`;

    slides.push({
      seq: summarySeq,
      template: 'four_quadrant_summary',
      title: `${node.name} · 四象限收束卡`,
      subtitle: '核心定律 · 易错红线 · 解题通法 · 变式迁移',
      boardColumnTitle: '四象限板书总结',
      blocks: [
        { id: 't8-law', revealAtBeat: 0, label: '核心定律', bodyLatex: q1Text, tone: 'primary' },
        { id: 't8-trap', revealAtBeat: 1, label: '易错红线', bodyLatex: q2Text, tone: 'red' },
        { id: 't8-method', revealAtBeat: 2, label: '解题通法', bodyLatex: q3Text, tone: 'green' },
        { id: 't8-transfer', revealAtBeat: 3, label: '变式迁移', bodyLatex: q4Text, tone: 'violet' },
      ],
      beats: [
        {
          seq: 1,
          narration: `收束第一象限——核心定律：${q1Text}`,
          speechText: `总结第一块核心定律：${q1Text}`,
          focusBlockId: 't8-law',
          guideStyle: 'laser',
          boardCard: {
            id: `c${summarySeq}-1`,
            kind: formulaHero ? 'formula' : 'heading',
            label: '① 核心定律',
            bodyLatex: q1Text,
            circleSnippet: formulaHero ? this.wrapMath(formulaHero) : node.name,
          },
        },
        {
          seq: 2,
          narration: `收束第二象限——易错红线：${q2Text}`,
          speechText: `第二块易错红线一定避开：${q2Text}`,
          focusBlockId: 't8-trap',
          guideStyle: 'circle',
          boardCard: {
            id: `c${summarySeq}-2`,
            kind: 'mistake',
            label: '② 易错红线',
            bodyLatex: q2Text,
            circleSnippet: this.pickSnippet(q2Text, '条件'),
          },
        },
        {
          seq: 3,
          narration: `收束第三象限——解题通法：${q3Text}`,
          speechText: `第三块记住解题通法：${q3Text}`,
          focusBlockId: 't8-method',
          guideStyle: 'accent_bar',
          boardCard: {
            id: `c${summarySeq}-3`,
            kind: 'points',
            label: '③ 解题通法',
            bodyLatex: q3Text,
            circleSnippet: '列式求解',
          },
        },
        {
          seq: 4,
          narration: `收束第四象限——变式迁移：${q4Text}`,
          speechText: `最后看变式迁移：${q4Text}`,
          focusBlockId: 't8-transfer',
          guideStyle: 'circle',
          boardCard: {
            id: `c${summarySeq}-4`,
            kind: 'summary',
            label: '④ 变式迁移',
            bodyLatex: q4Text,
            circleSnippet: node.name,
          },
        },
      ],
    });

    return {
      version: 1,
      kind: 'kp_lesson',
      source: 'template',
      title: `${node.name} · 双模精讲`,
      subject: node.subject,
      kpCode: node.code,
      kpName: node.name,
      questionId: null,
      defaultSkin,
      slides,
    };
  }

  // ---------------- 确定性讲题双模剧本生成器 ----------------

  public buildDeterministicQuestionExplainer(input: QuestionExplainerBuildInput): UnifiedLessonScriptDto {
    const { question, defaultSkin } = input;
    const { dataMarks, keyMarks, hiddenMarks, allMarks } = this.extractThreeColorMarks(
      question.stemLatex,
      question.tags,
    );

    const answerText = this.formatAnswer(question.answer, question.options);
    const kpNames = question.tags.map((t) => t.name);
    const kpHint = kpNames.length ? kpNames.join('、') : `${question.subject}核心概念`;
    const figCount = Array.isArray(question.figures) ? question.figures.length : 0;
    const figHint =
      figCount > 0 ? `本题附有 ${figCount} 幅题图，审题时须同步对照图形读取几何/实验状态。` : undefined;

    // Slide 1: 必为 problem_3color
    const slide1: UnifiedLessonSlideDto = {
      seq: 1,
      template: 'problem_3color',
      title: '审题三色拆解 · 抓数据、盯限制、挖隐含',
      subtitle: question.chapter ? `${question.subject} · ${question.chapter}` : question.subject,
      boardColumnTitle: '审题三色标注',
      blocks: [
        {
          id: 'q1-stem',
          revealAtBeat: 0,
          label: '原题干通读',
          bodyLatex: question.stemLatex,
          ...(figHint ? { noteLatex: figHint } : {}),
          tone: 'primary',
          marks: allMarks,
        },
        {
          id: 'q1-data',
          revealAtBeat: 1,
          label: '已知数据（蓝）',
          bodyLatex: dataMarks.length
            ? `提取题面显式数据与关系：${dataMarks.map((m) => m.text).join('；')}${figCount > 0 ? '（并结合附图核对标注量）' : ''}`
            : figCount > 0
              ? `结合题干与 ${figCount} 幅附图提取直接给出的数值、位置或实验读数。`
              : '从题干与选项中读取直接给出的数值、字母或图形关系。',
          tone: 'primary',
          marks: dataMarks,
        },
        {
          id: 'q1-key',
          revealAtBeat: 2,
          label: '关键限制（红）',
          bodyLatex: keyMarks.length
            ? `注意限定词与设问指向：${keyMarks.map((m) => m.text).join('；')}`
            : '圈出设问方向（选正确/错误、求具体值或范围）及边界限定词。',
          tone: 'red',
          marks: keyMarks,
        },
        {
          id: 'q1-hidden',
          revealAtBeat: 3,
          label: '隐含条件与破题思路（绿）',
          bodyLatex: `关联考点「${kpHint}」，由考点性质补全隐含条件后再列式。`,
          tone: 'green',
          marks: hiddenMarks,
        },
      ],
      beats: [
        {
          seq: 1,
          narration:
            figCount > 0
              ? `先通读原题并观察 ${figCount} 幅题图，用三色法拆成「已知 / 限制 / 隐含」。`
              : '先通读原题，不要急着动笔，用三色法把题目拆成「已知 / 限制 / 隐含」。',
          speechText: '我们先通读一遍题目，用三色审题法拆解条件。',
          focusBlockId: 'q1-stem',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'qc1-1',
            kind: 'heading',
            label: '原题定位',
            bodyLatex: this.clip(question.stemLatex, 90),
            circleSnippet: dataMarks[0]?.text ?? keyMarks[0]?.text ?? null,
          },
        },
        {
          seq: 2,
          narration: dataMarks.length
            ? `蓝色标出已知数据：${dataMarks.map((m) => m.text).join('、')}。`
            : '蓝色标出题干与附图中给出的已知条件。',
          speechText: '第一步用蓝色抓出已知数据。',
          focusBlockId: 'q1-data',
          guideStyle: 'laser',
          boardCard: {
            id: 'qc1-2',
            kind: 'points',
            label: '已知（蓝）',
            bodyLatex: dataMarks.length
              ? dataMarks.map((m) => `· ${m.text}`).join('\n')
              : figCount > 0
                ? `· 结合 ${figCount} 幅题图提取显式条件`
                : '· 见题干显式条件',
            circleSnippet: dataMarks[0]?.text ?? null,
          },
        },
        {
          seq: 3,
          narration: keyMarks.length
            ? `红色圈出关键限制词：${keyMarks.map((m) => m.text).join('、')}，防止答非所问。`
            : '红色圈出关键限制条件与设问目标，避免粗心丢分。',
          speechText: '第二步用红色圈出关键限制和设问要求。',
          focusBlockId: 'q1-key',
          guideStyle: 'circle',
          boardCard: {
            id: 'qc1-3',
            kind: 'mistake',
            label: '限制（红）',
            bodyLatex: keyMarks.length
              ? keyMarks.map((m) => `· ${m.text}`).join('\n')
              : '· 核对设问方向与边界',
            circleSnippet: keyMarks[0]?.text ?? '限制',
          },
        },
        {
          seq: 4,
          narration: `绿色挖出隐含条件：调用「${kpHint}」建立已知与未知之间的桥梁。`,
          speechText: `最后用绿色挖出隐含条件，串联知识点${kpHint}。`,
          focusBlockId: 'q1-hidden',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'qc1-4',
            kind: 'points',
            label: '隐含与思路（绿）',
            bodyLatex: `调用「${kpHint}」建立关系式`,
            circleSnippet: kpNames[0] ?? '隐含条件',
          },
        },
      ],
    };

    // Slide 2: derivation_chain
    const rawAnalysis =
      question.analysisDetailLatex?.trim() ||
      question.analysisLatex?.trim() ||
      question.analysisBriefLatex?.trim() ||
      `结合「${kpHint}」逐步化简求解。`;

    const stepLines = question.rubric.length
      ? question.rubric.map((r) => `步骤 ${r.step}（${r.score}分）：${r.desc}`)
      : this.extractKeyLines(rawAnalysis, 3);
    const step1 = stepLines[0] || rawAnalysis;
    const step2 = stepLines[1] || '代入已知数值化简计算，核对符号与单位一致性。';

    const derivationFormula =
      this.extractCoreFormula(rawAnalysis) || this.extractCoreFormula(question.stemLatex);

    const slide2: UnifiedLessonSlideDto = {
      seq: 2,
      template: 'derivation_chain',
      title: '严密推导与标准答案',
      subtitle: '步步有据，规范作答',
      boardColumnTitle: '逐行推导板书',
      formulaHeroLatex: derivationFormula ? `$${derivationFormula}$` : null,
      blocks: [
        {
          id: 'q2-step1',
          revealAtBeat: 0,
          label: '第 1 步 · 建立关系',
          bodyLatex: step1,
          tone: 'primary',
        },
        {
          id: 'q2-step2',
          revealAtBeat: 1,
          label: '第 2 步 · 代入求解',
          bodyLatex: step2,
          tone: 'green',
        },
        {
          id: 'q2-ans',
          revealAtBeat: 2,
          label: '标准答案',
          bodyLatex: `**标准答案**：${answerText}${question.analysisLatex ? `\n\n完整解析：${question.analysisLatex}` : ''}`,
          tone: 'orange',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: `推导第一步：${this.clip(step1, 80)}`,
          speechText: `第一步先列出依据：${this.clip(step1, 70)}`,
          focusBlockId: 'q2-step1',
          guideStyle: 'laser',
          boardCard: {
            id: 'qc2-1',
            kind: 'formula',
            label: '步骤 1',
            bodyLatex: this.clip(step1, 85),
            circleSnippet: derivationFormula ? this.wrapMath(derivationFormula) : kpNames[0] || null,
          },
        },
        {
          seq: 2,
          narration: `推导第二步：${this.clip(step2, 80)}`,
          speechText: `第二步代入条件计算：${this.clip(step2, 70)}`,
          focusBlockId: 'q2-step2',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'qc2-2',
            kind: 'points',
            label: '步骤 2',
            bodyLatex: this.clip(step2, 85),
            circleSnippet: this.pickSnippet(step2, '代入'),
          },
        },
        {
          seq: 3,
          narration: `综上得出标准答案：${answerText}。`,
          speechText: `最终答案是${answerText}。`,
          focusBlockId: 'q2-ans',
          guideStyle: 'circle',
          boardCard: {
            id: 'qc2-3',
            kind: 'summary',
            label: '标准答案',
            bodyLatex: answerText,
            circleSnippet: this.clip(answerText, 20),
          },
        },
      ],
    };

    // Slide 3: four_quadrant_summary
    const slide3: UnifiedLessonSlideDto = {
      seq: 3,
      template: 'four_quadrant_summary',
      title: '考点收束与举一反三',
      subtitle: '会一道题，通一类题',
      boardColumnTitle: '讲题四维收束',
      blocks: [
        {
          id: 'q3-kp',
          revealAtBeat: 0,
          label: '核心考点',
          bodyLatex: `本题核心考查：**${kpHint}**`,
          tone: 'primary',
        },
        {
          id: 'q3-trap',
          revealAtBeat: 1,
          label: '易错坑点',
          bodyLatex: keyMarks.length
            ? `警惕题干限定「${keyMarks.map((m) => m.text).join('、')}」，切忌忽略符号或特殊边界。`
            : '警惕计算符号错误、漏看限定词或单位不统一导致的失分。',
          tone: 'red',
        },
        {
          id: 'q3-method',
          revealAtBeat: 2,
          label: '解题通法',
          bodyLatex: '三色审题（数据/限制/隐含）→ 匹配知识点模型 → 规范列式并反向验算。',
          tone: 'green',
        },
        {
          id: 'q3-var',
          revealAtBeat: 3,
          label: '举一反三',
          bodyLatex: `试着改变题目中的关键参数或把已知与设问互换，检验自己是否真正掌握「${kpHint}」。`,
          tone: 'violet',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: `明确考点归属：本题落点在「${kpHint}」。`,
          speechText: `复盘一下，这道题考的核心知识点是${kpHint}。`,
          focusBlockId: 'q3-kp',
          guideStyle: 'laser',
          boardCard: {
            id: 'qc3-1',
            kind: 'heading',
            label: '① 核心考点',
            bodyLatex: kpHint,
            circleSnippet: kpNames[0] ?? question.subject,
          },
        },
        {
          seq: 2,
          narration: '最容易丢分的地方在于忽略红色限定词和隐含前提。',
          speechText: '千万注意避开限制条件和符号方面的坑。',
          focusBlockId: 'q3-trap',
          guideStyle: 'circle',
          boardCard: {
            id: 'qc3-2',
            kind: 'mistake',
            label: '② 易错坑点',
            bodyLatex: keyMarks.length
              ? `限定词：${keyMarks.map((m) => m.text).join('、')}`
              : '符号与边界检验',
            circleSnippet: keyMarks[0]?.text ?? '检验',
          },
        },
        {
          seq: 3,
          narration: '固化通用套路：先三色审题，再按模型列式，最后代入验算。',
          speechText: '遇到同类题就按三色审题、建模、验算三步走。',
          focusBlockId: 'q3-method',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'qc3-3',
            kind: 'points',
            label: '③ 解题通法',
            bodyLatex: '审题三色 → 模型列式 → 代入验算',
            circleSnippet: '三色审题',
          },
        },
        {
          seq: 4,
          narration: '试着用条件互换法做一道变式题，做到举一反三！',
          speechText: '课后可以把条件和结论对调，自己检验一下是否真正过关。',
          focusBlockId: 'q3-var',
          guideStyle: 'circle',
          boardCard: {
            id: 'qc3-4',
            kind: 'summary',
            label: '④ 举一反三',
            bodyLatex: `围绕「${kpHint}」进行已知/未知互换迁移`,
            circleSnippet: '举一反三',
          },
        },
      ],
    };

    return {
      version: 1,
      kind: 'question_explainer',
      source: 'template',
      title: `题目 #${question.id} · 三色审题精讲`,
      subject: question.subject,
      kpCode: question.tags[0]?.code ?? null,
      kpName: question.tags[0]?.name ?? null,
      questionId: question.id,
      defaultSkin,
      slides: [slide1, slide2, slide3],
    };
  }

  // ---------------- 辅助解析工具 ----------------

  private extractCoreFormula(text: string): string | null {
    const matches = [...text.matchAll(/\$([^$]+)\$/g)].map((m) => m[1].trim());
    const eq = matches.find((f) => /=|\\approx|\\propto|\\rightarrow|\\xlongequal/.test(f) && f.length <= 64);
    if (eq) return eq;
    const inlineEq = text.match(/([A-Za-z][A-Za-z0-9_{}^\\]*\s*=\s*[^\n，。；;]{1,40})/);
    return inlineEq ? inlineEq[1].trim() : null;
  }

  private extractKeyLines(text: string, count: number): string[] {
    const entities: string[] = [];
    const normalized = text
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&[A-Za-z0-9#]{2,12};/g, (m) => {
        const idx = entities.length;
        entities.push(m);
        return `\uE000ENT${idx}\uE001`;
      });
    const lines = normalized
      .split(/[\n。；;]+/)
      .map((s) =>
        s
          .replace(/\uE000ENT(\d+)\uE001/g, (_, idxStr) => entities[Number(idxStr)] ?? '')
          .replace(/^[-*·\d.\s]+/, '')
          .trim(),
      )
      .filter((s) => s.length >= 4);
    return lines.slice(0, count);
  }

  /**
   * 互动实验模板精确映射（P1-7）：
   * 仅映射到播放器真实注册支持的 7 个实验 ID，未命中返回 null（不塞不存在的假实验 ID）。
   */
  private matchAnimTemplate(subject: string, text: string): { templateId: string; title: string } | null {
    if (subject === '数学') {
      if (/二次函数|抛物线|顶点式|对称轴/.test(text)) {
        return { templateId: 'math-quadratic-parabola', title: '二次函数抛物线动态实验' };
      }
      if (/一次函数|正比例|斜率|截距/.test(text)) {
        return { templateId: 'math-linear-function', title: '一次函数与正比例动态实验' };
      }
      if (/勾股|直角三角形|弦图|斜边/.test(text)) {
        return { templateId: 'math-pythagorean', title: '勾股定理几何推演实验' };
      }
      return null;
    }
    if (subject === '物理') {
      if (/浮力|压强|阿基米德|排开|帕斯卡|托里拆利|连通器|沉浮|浮沉/.test(text)) {
        return { templateId: 'phys-buoyancy-archimedes', title: '阿基米德浮力实时实验' };
      }
      if (/电流|电压|电阻|欧姆|电功|电功率|电路|串联|并联|焦耳|伏安/.test(text)) {
        return { templateId: 'phys-ohm-circuit', title: '欧姆定律与电功率电路实验' };
      }
      if (/凸透镜|凹透镜|透镜|光学|折射|成像|焦点|焦距|放大镜|照相机|投影仪/.test(text)) {
        return { templateId: 'phys-convex-lens', title: '凸透镜成像与光学折射实验' };
      }
      return null;
    }
    if (subject === '化学') {
      if (/酸|碱|盐|中和|pH|指示剂|石蕊|酚酞|复分解/.test(text)) {
        return { templateId: 'chem-acid-base-ph', title: '酸碱中和与溶液 pH 动态实验' };
      }
      return null;
    }
    return null;
  }

  private extractThreeColorMarks(
    stemLatex: string,
    tags: { name: string }[],
  ): {
    dataMarks: { text: string; kind: 'data' }[];
    keyMarks: { text: string; kind: 'key' }[];
    hiddenMarks: { text: string; kind: 'hidden' }[];
    allMarks: { text: string; kind: 'key' | 'data' | 'hidden' }[];
  } {
    const dataSet = new Set<string>();
    for (const m of stemLatex.matchAll(/\$[^$]+\$/g)) {
      if (m[0].length <= 40) dataSet.add(m[0]);
    }
    for (const m of stemLatex.matchAll(
      /\b\d+(?:\.\d+)?(?:\s*(?:cm|m|km|g|kg|N|Pa|J|W|V|A|Ω|s|min|h|℃|%|度|个|倍|单位))?/g,
    )) {
      if (m[0].trim()) dataSet.add(m[0].trim());
    }
    const dataMarks = [...dataSet].slice(0, 4).map((text) => ({ text, kind: 'data' as const }));

    const keyKeywords = [
      '不经过', '经过', '最大值', '最小值', '至少', '至多', '恰好', '一定', '恒为', '保持不变',
      '静止', '匀速', '浸没', '漂浮', '完全反应', '过量', '整数', '取值范围', '错误的是', '正确的是',
      '向上平移', '向下平移', '向左平移', '向右平移', '不成立',
    ];
    const keyMarks = keyKeywords
      .filter((kw) => stemLatex.includes(kw))
      .slice(0, 4)
      .map((text) => ({ text, kind: 'key' as const }));

    const hiddenMarks = tags.slice(0, 3).map((t) => ({ text: t.name, kind: 'hidden' as const }));

    return {
      dataMarks,
      keyMarks,
      hiddenMarks,
      allMarks: [...dataMarks, ...keyMarks, ...hiddenMarks],
    };
  }

  private formatAnswer(
    answer: QuestionAnswer | null,
    options: { label: string; contentLatex: string; isCorrect?: boolean }[],
  ): string {
    if (!answer) return '见解析';
    if ('choice' in answer) {
      const opt = options.find((o) => o.label === answer.choice);
      return opt ? `${answer.choice}（${opt.contentLatex}）` : answer.choice;
    }
    if ('choices' in answer) return answer.choices.join('、');
    if ('texts' in answer) return answer.texts.join('；');
    if ('referenceLatex' in answer) return answer.referenceLatex;
    return '见解析';
  }

  private wrapMath(formula: string): string {
    const t = formula.trim();
    if (!t) return t;
    if (t.startsWith('$') && t.endsWith('$')) return t;
    return `$${t}$`;
  }

  private clip(s: string, maxLen: number): string {
    return clipSafeLatex(s, maxLen);
  }

  private pickSnippet(text: string, fallback: string): string {
    const tokens = text.match(/\$[^$]+\$|[\u4e00-\u9fa5A-Za-z0-9]{2,8}/g);
    return tokens?.[0] ?? fallback;
  }
}

/**
 * 公式/表格/实体感知的安全截断：
 * 严禁在 `$...$` / `$$...$$` 数学定界符、`{...}` LaTeX 分组、`<table>...</table>` 或 `&...;` HTML 实体中间硬切，
 * 避免白板卡片与摘要出现半截断裂公式。
 */
export function clipSafeLatex(s: string, maxLen: number): string {
  const clean = s.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;

  const spans: Array<[number, number]> = [];

  // 1) <table>...</table> 整块保护(未闭合则保护至末尾)
  const tableLower = clean.toLowerCase();
  let tPos = 0;
  while (tPos < tableLower.length) {
    const open = tableLower.indexOf('<table', tPos);
    if (open === -1) break;
    const close = tableLower.indexOf('</table>', open + 6);
    const end = close === -1 ? clean.length : close + 8;
    spans.push([open, end]);
    tPos = end;
  }

  // 2) HTML 标签与 HTML 实体保护
  for (const m of clean.matchAll(/<\/?[A-Za-z][^>]*>|&[A-Za-z0-9#]{2,12};/g)) {
    if (m.index !== undefined) spans.push([m.index, m.index + m[0].length]);
  }

  // 3) $$...$$ 与 $...$ 公式块保护(忽略转义 \$)
  for (let i = 0; i < clean.length; i++) {
    if (clean[i] === '$' && clean[i - 1] !== '\\') {
      const isDouble = clean[i + 1] === '$';
      const step = isDouble ? 2 : 1;
      let j = i + step;
      let end = clean.length;
      while (j < clean.length) {
        if (clean[j] === '$' && clean[j - 1] !== '\\') {
          if (!isDouble || clean[j + 1] === '$') {
            end = j + step;
            break;
          }
        }
        j++;
      }
      spans.push([i, end]);
      i = end - 1;
    }
  }

  // 4) 裸 LaTeX 命令及 {...} 花括号分组保护(如 \frac{a}{b})
  for (let i = 0; i < clean.length; i++) {
    if (clean[i] === '{' && clean[i - 1] !== '\\') {
      let start = i;
      // 向前吸附紧邻的 \command(如 \frac{1}{2})
      let cmdScan = i - 1;
      while (cmdScan >= 0 && /[A-Za-z]/.test(clean[cmdScan])) cmdScan--;
      if (cmdScan >= 0 && clean[cmdScan] === '\\') start = cmdScan;

      let depth = 1;
      let j = i + 1;
      while (j < clean.length && depth > 0) {
        if (clean[j] === '{' && clean[j - 1] !== '\\') depth++;
        else if (clean[j] === '}' && clean[j - 1] !== '\\') depth--;
        j++;
      }
      // 连续参数组一并吸附(如 \frac{a}{b})
      while (j < clean.length && clean[j] === '{') {
        depth = 1;
        j++;
        while (j < clean.length && depth > 0) {
          if (clean[j] === '{' && clean[j - 1] !== '\\') depth++;
          else if (clean[j] === '}' && clean[j - 1] !== '\\') depth--;
          j++;
        }
      }
      spans.push([start, j]);
      i = j - 1;
    }
  }

  // 合并重叠保护区间
  spans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged: Array<[number, number]> = [];
  for (const [st, ed] of spans) {
    const last = merged[merged.length - 1];
    if (last && st <= last[1]) {
      if (ed > last[1]) last[1] = ed;
    } else {
      merged.push([st, ed]);
    }
  }

  let cut = maxLen;
  for (const [st, ed] of merged) {
    if (st < cut && cut < ed) {
      const grace = Math.max(24, Math.floor(maxLen * 0.6));
      if (ed <= maxLen + grace || st === 0) {
        cut = ed;
      } else {
        cut = st;
      }
      break;
    }
  }

  // 避免在裸反斜杠命令中间截断
  if (cut < clean.length) {
    const tailCmd = /\\[A-Za-z]*$/.exec(clean.slice(0, cut));
    if (tailCmd && tailCmd.index > 0) {
      cut = tailCmd.index;
    }
  }

  if (cut >= clean.length) return clean;
  return `${clean.slice(0, cut).trimEnd()}…`;
}
