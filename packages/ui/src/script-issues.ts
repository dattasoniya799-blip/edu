import type { UnifiedLessonScriptDto } from '@jingyun/contracts';

export type DualScriptIssueSeverity = 'error' | 'warning';

export type DualScriptIssueCode =
  | 'empty-slides'
  | 'empty-narration'
  | 'overlong-narration'
  | 'empty-board'
  | 'dangling-focus'
  | 'unknown-live-lab'
  | 'internal-id-leak';

export interface DualScriptIssue {
  code: DualScriptIssueCode;
  severity: DualScriptIssueSeverity;
  /** 1-based slide seq (`slide.seq`) when bound to a slide */
  slideSeq?: number;
  /** 1-based beat seq (`beat.seq`) when bound to a beat */
  beatSeq?: number;
  message: string;
  suggestion: string;
}

export interface DualScriptIssueReport {
  ok: boolean;
  errorCount: number;
  warningCount: number;
  items: DualScriptIssue[];
}

export interface InspectDualScriptOptions {
  maxNarrationChars?: number;
  knownLabIds?: ReadonlySet<string>;
}

export const DEFAULT_MAX_NARRATION_CHARS = 180;

/**
 * 与 DualModeLessonPlayer.tsx 中 LIVE_LAB_REGISTRY 的键保持一致。
 * 独立声明在此处以避免 packages/ui/src 内部产生循环依赖。
 */
export const KNOWN_LIVE_LAB_TEMPLATE_IDS: ReadonlySet<string> = new Set([
  'math-quadratic-parabola',
  'math-plot-functions',
  'math-linear-function',
  'math-pythagorean',
  'phys-buoyancy-archimedes',
  'phys-ohm-circuit',
  'phys-convex-lens',
  'chem-acid-base-ph',
]);

const INTERNAL_IDENTIFIER_PATTERN =
  /\b(kpNodeId|slideSeq|beatSeq|focusBlockId|boardCard|hook_prereq|formula_anatomy|split_live_lab|derivation_chain|misconception_duel|problem_3color|active_checkpoint|four_quadrant_summary)\b/gi;

const TEMPLATE_CODE_PATTERN =
  /(?:母版|模板|template)\s*[:：=]?\s*T[1-8]\b|\bT[1-8]\s*(?:母版|模板|页|[-–—]T[1-8])/gi;

function findLeakedTokens(text: string): string[] {
  const hits: string[] = [];
  const idMatches = text.match(INTERNAL_IDENTIFIER_PATTERN);
  if (idMatches) hits.push(...idMatches);
  const tplMatches = text.match(TEMPLATE_CODE_PATTERN);
  if (tplMatches) hits.push(...tplMatches);
  return [...new Set(hits)];
}

/**
 * 确定性双模课剧本发布前静态体检（纯函数，无副作用，无外部依赖）。
 * 覆盖：空页、空旁白、过长旁白、空板书/空内容块、悬空焦点引用、未注册微实验模板、内部标识泄漏。
 */
export function inspectDualScriptIssues(
  script: UnifiedLessonScriptDto,
  options?: InspectDualScriptOptions,
): DualScriptIssueReport {
  const maxNarrationChars = options?.maxNarrationChars ?? DEFAULT_MAX_NARRATION_CHARS;
  const knownLabIds = options?.knownLabIds ?? KNOWN_LIVE_LAB_TEMPLATE_IDS;
  const items: DualScriptIssue[] = [];

  const slides = Array.isArray(script?.slides) ? script.slides : [];
  if (slides.length === 0) {
    items.push({
      code: 'empty-slides',
      severity: 'error',
      message: '剧本未包含任何幻灯片页面（slides 为空）。',
      suggestion: '请重新生成双模课剧本，或至少补充 1 页包含内容块与节拍的幻灯片。',
    });
    return {
      ok: false,
      errorCount: 1,
      warningCount: 0,
      items,
    };
  }

  for (const slide of slides) {
    const blocks = Array.isArray(slide.blocks) ? slide.blocks : [];
    const beats = Array.isArray(slide.beats) ? slide.beats : [];
    const blockIds = new Set(
      blocks
        .map((b) => b.id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0),
    );

    if (blocks.length === 0) {
      items.push({
        code: 'empty-board',
        severity: 'error',
        slideSeq: slide.seq,
        message: `第 ${slide.seq} 页缺少内容块（blocks 为空），画面与板书缺少核心支撑内容。`,
        suggestion: '请为该页添加至少 1 个内容块，并确保对应节拍具备有效板书。',
      });
    } else {
      for (let bIdx = 0; bIdx < blocks.length; bIdx += 1) {
        const blockBody = typeof blocks[bIdx]?.bodyLatex === 'string' ? blocks[bIdx].bodyLatex : '';
        if (blockBody.trim().length === 0) continue;
        const blockLeaks = findLeakedTokens(blockBody);
        if (blockLeaks.length > 0) {
          items.push({
            code: 'internal-id-leak',
            severity: 'warning',
            slideSeq: slide.seq,
            message: `第 ${slide.seq} 页第 ${bIdx + 1} 个内容块正文疑似泄漏内部标识或母版编号：${blockLeaks.join('、')}。`,
            suggestion: '请将内部字段名或母版代号替换为面向学生的自然教学表达。',
          });
        }
      }
    }

    if (slide.template === 'split_live_lab') {
      const rawTemplateId =
        typeof slide.anim?.templateId === 'string' ? slide.anim.templateId.trim() : '';
      const isKnownLab =
        rawTemplateId.length > 0 &&
        (knownLabIds.has(rawTemplateId) || knownLabIds.has(rawTemplateId.toLowerCase()));
      if (!isKnownLab) {
        items.push({
          code: 'unknown-live-lab',
          severity: 'warning',
          slideSeq: slide.seq,
          message: rawTemplateId
            ? `第 ${slide.seq} 页引用了未注册的互动微实验模板「${rawTemplateId}」，播放时将降级为静态步骤卡。`
            : `第 ${slide.seq} 页为「左讲右演」母版但未配置互动微实验模板 ID，播放时将降级为静态步骤卡。`,
          suggestion:
            '请改用已注册的微实验模板 ID（如 math-linear-function、math-quadratic-parabola、phys-buoyancy-archimedes 等），或切换其他版式母版。',
        });
      }
    }

    for (const beat of beats) {
      const narration = typeof beat.narration === 'string' ? beat.narration.trim() : '';
      if (narration.length === 0) {
        items.push({
          code: 'empty-narration',
          severity: 'error',
          slideSeq: slide.seq,
          beatSeq: beat.seq,
          message: `第 ${slide.seq} 页第 ${beat.seq} 拍缺少讲授旁白。`,
          suggestion: '请为该拍补充简洁清晰的口播旁白，确保讲解节奏连贯。',
        });
      } else if (narration.length > maxNarrationChars) {
        items.push({
          code: 'overlong-narration',
          severity: 'warning',
          slideSeq: slide.seq,
          beatSeq: beat.seq,
          message: `第 ${slide.seq} 页第 ${beat.seq} 拍旁白共 ${narration.length} 字（超过 ${maxNarrationChars} 字），单拍旁白偏长，建议拆拍以守「每拍一个想法」。`,
          suggestion: `建议精简旁白至 ${maxNarrationChars} 字以内，或拆分为 2 个节拍逐步讲授。`,
        });
      }

      const card = beat.boardCard;
      const cardLabel = typeof card?.label === 'string' ? card.label.trim() : '';
      const cardBody = typeof card?.bodyLatex === 'string' ? card.bodyLatex.trim() : '';
      const leakedTokenSet = new Set<string>();
      if (narration.length > 0) {
        for (const t of findLeakedTokens(narration)) leakedTokenSet.add(t);
      }
      if (cardLabel.length > 0) {
        for (const t of findLeakedTokens(cardLabel)) leakedTokenSet.add(t);
      }
      if (cardBody.length > 0) {
        for (const t of findLeakedTokens(cardBody)) leakedTokenSet.add(t);
      }
      if (leakedTokenSet.size > 0) {
        items.push({
          code: 'internal-id-leak',
          severity: 'warning',
          slideSeq: slide.seq,
          beatSeq: beat.seq,
          message: `第 ${slide.seq} 页第 ${beat.seq} 拍旁白或板书疑似泄漏内部标识或母版编号：${[...leakedTokenSet].join('、')}。`,
          suggestion: '请将内部字段名或母版代号替换为面向学生的自然教学表达。',
        });
      }

      const hasLabel = cardLabel.length > 0;
      const hasBody = cardBody.length > 0;
      if (!card || !hasLabel || !hasBody) {
        items.push({
          code: 'empty-board',
          severity: 'error',
          slideSeq: slide.seq,
          beatSeq: beat.seq,
          message: !card
            ? `第 ${slide.seq} 页第 ${beat.seq} 拍缺少同源白板卡片（boardCard 为空）。`
            : !hasLabel && !hasBody
              ? `第 ${slide.seq} 页第 ${beat.seq} 拍的板书卡片标题与正文均为空。`
              : !hasLabel
                ? `第 ${slide.seq} 页第 ${beat.seq} 拍的板书卡片缺少标题（label 为空）。`
                : `第 ${slide.seq} 页第 ${beat.seq} 拍的板书卡片缺少正文（bodyLatex 为空）。`,
          suggestion: '请同时补全该拍板书卡片的标题与正文内容，避免演算白板出现空白卡片或发布校验失败。',
        });
      }

      const rawFocusId = typeof beat.focusBlockId === 'string' ? beat.focusBlockId : '';
      if (rawFocusId.trim().length > 0 && !blockIds.has(rawFocusId)) {
        items.push({
          code: 'dangling-focus',
          severity: 'error',
          slideSeq: slide.seq,
          beatSeq: beat.seq,
          message: `第 ${slide.seq} 页第 ${beat.seq} 拍聚焦的内容块「${rawFocusId}」在本页不存在。`,
          suggestion: '请将聚焦引用修正为本页已存在的内容块 ID，或移除无效的焦点引用。',
        });
      }
    }
  }

  let errorCount = 0;
  let warningCount = 0;
  for (const item of items) {
    if (item.severity === 'error') errorCount += 1;
    else warningCount += 1;
  }

  return {
    ok: errorCount === 0,
    errorCount,
    warningCount,
    items,
  };
}
