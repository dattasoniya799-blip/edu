import {
  Component,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ErrorInfo,
  type ReactNode,
} from 'react';
import {
  slideSkins,
  type BoardBeatCardDto,
  type ClassroomViewPolicy,
  type DualViewMode,
  type SlideAnimEmbedDto,
  type SlideBlockDto,
  type SlideGuideStyle,
  type SlideSkin,
  type SlideTemplateCode,
  type UnifiedLessonBeatDto,
  type UnifiedLessonScriptDto,
  type UnifiedLessonSlideDto,
} from '@jingyun/contracts';
import { TexText } from './TexText';

export const SLIDE_TEMPLATE_LABELS: Record<SlideTemplateCode, string> = {
  hook_prereq: 'T1 现象引入',
  formula_anatomy: 'T2 公式解剖',
  split_live_lab: 'T3 左讲右演',
  derivation_chain: 'T4 逐行推导',
  misconception_duel: 'T5 正误对决',
  problem_3color: 'T6 审题三色拆解',
  active_checkpoint: 'T7 随堂预测秒测',
  four_quadrant_summary: 'T8 四色收束卡',
};

export const SLIDE_SKIN_LABELS: Record<SlideSkin, string> = {
  academic: '清爽学院蓝',
  chalk: '沉浸黑板风',
  paper: '暖纸讲义风',
};

export type LiveLabKind =
  | 'quadratic'
  | 'linear'
  | 'pythagorean'
  | 'buoyancy'
  | 'ohm'
  | 'convex_lens'
  | 'acid_base_ph';

/**
 * 显式互动微实验模板注册表(P1-8):
 * 严禁使用 includes('phys') / includes('math') 模糊猜测;未登记的 templateId 一律降级为节拍步骤卡。
 */
export const LIVE_LAB_REGISTRY: Readonly<Record<string, LiveLabKind>> = {
  'math-quadratic-parabola': 'quadratic',
  'math-plot-functions': 'quadratic',
  'math-linear-function': 'linear',
  'math-pythagorean': 'pythagorean',
  'phys-buoyancy-archimedes': 'buoyancy',
  'phys-ohm-circuit': 'ohm',
  'phys-convex-lens': 'convex_lens',
  'chem-acid-base-ph': 'acid_base_ph',
};

export function resolveLiveLabKind(templateId: string): LiveLabKind | null {
  const key = templateId.trim().toLowerCase();
  return LIVE_LAB_REGISTRY[key] ?? null;
}

export interface DualModeLessonPlayerProps {
  script: UnifiedLessonScriptDto;
  viewMode?: DualViewMode;
  onViewModeChange?: (mode: DualViewMode) => void;
  viewPolicy?: ClassroomViewPolicy;
  initialSkin?: SlideSkin;
  onSkinChange?: (skin: SlideSkin) => void;
  /** 兼容初始/受控页序与拍序 */
  activeSlideSeq?: number;
  activeBeatSeq?: number;
  /** 课堂受控同步翻页属性(P1-9):外部教师翻页变化时自动同步内部当前页与当前拍 */
  externalSlideSeq?: number;
  externalBeatSeq?: number;
  /** 教师翻页/翻拍时触发回调,供课堂监控端通过 WS 广播 */
  onStepChange?: (slideSeq: number, beatSeq: number) => void;
  /** 学生处于 follow_teacher 跟随翻页时锁定翻页/切页/连播按钮,顶部提示「跟随老师翻页中」 */
  lockNavigation?: boolean;
  onSelectPrereq?: (node: { nodeId?: number; code: string; name: string }) => void;
  onAskAi?: (ctx: { slideSeq: number; beatSeq: number; slideTitle: string; narration: string }) => void;
  compact?: boolean;
  className?: string;
}

type SkinTokens = (typeof slideSkins)[SlideSkin];

const VIEW_MODE_OPTIONS: { value: DualViewMode; label: string }[] = [
  { value: 'ppt', label: '🖥 动态 PPT' },
  { value: 'split', label: '🌗 双模分屏' },
  { value: 'board', label: '✍️ AI 演算白板' },
];

const SKIN_OPTIONS: SlideSkin[] = ['academic', 'chalk', 'paper'];

const BOARD_KIND_LABELS: Record<BoardBeatCardDto['kind'], string> = {
  heading: '板书标题',
  formula: '核心公式',
  points: '要点推演',
  mistake: '易错警示',
  summary: '收束归纳',
};

const T6_LEGEND: { kind: 'key' | 'data' | 'hidden'; label: string }[] = [
  { kind: 'key', label: '关键限制' },
  { kind: 'data', label: '已知数据' },
  { kind: 'hidden', label: '隐含线索' },
];

const T8_QUADRANT_TITLES = ['核心概念', '红线避坑', '通法通解', '迁移拓展'] as const;

export function resolveInitialIndices(
  slides: UnifiedLessonSlideDto[],
  activeSlideSeq?: number,
  activeBeatSeq?: number,
): { slideIdx: number; beatIdx: number } {
  if (slides.length === 0) return { slideIdx: 0, beatIdx: 0 };
  const foundSlideIdx =
    activeSlideSeq !== undefined ? slides.findIndex((s) => s.seq === activeSlideSeq) : 0;
  const slideIdx = foundSlideIdx >= 0 ? foundSlideIdx : 0;
  const beats = slides[slideIdx]?.beats ?? [];
  if (beats.length === 0) return { slideIdx, beatIdx: 0 };
  const foundBeatIdx =
    activeBeatSeq !== undefined ? beats.findIndex((b) => b.seq === activeBeatSeq) : 0;
  const beatIdx = foundBeatIdx >= 0 ? foundBeatIdx : 0;
  return { slideIdx, beatIdx };
}

export function computeStepBack(
  slides: UnifiedLessonSlideDto[],
  slideIdx: number,
  beatIdx: number,
): { slideIdx: number; beatIdx: number } | null {
  if (slides.length === 0) return null;
  if (beatIdx > 0) return { slideIdx, beatIdx: beatIdx - 1 };
  if (slideIdx > 0) {
    const prevBeats = slides[slideIdx - 1]?.beats ?? [];
    return { slideIdx: slideIdx - 1, beatIdx: Math.max(0, prevBeats.length - 1) };
  }
  return null;
}

export function computeStepForward(
  slides: UnifiedLessonSlideDto[],
  slideIdx: number,
  beatIdx: number,
): { slideIdx: number; beatIdx: number } | null {
  if (slides.length === 0) return null;
  const curBeats = slides[slideIdx]?.beats ?? [];
  if (beatIdx + 1 < curBeats.length) return { slideIdx, beatIdx: beatIdx + 1 };
  if (slideIdx + 1 < slides.length) return { slideIdx: slideIdx + 1, beatIdx: 0 };
  return null;
}

export function isBlockFocused(
  block: SlideBlockDto,
  beat: UnifiedLessonBeatDto | undefined,
  beatIdx: number,
): boolean {
  if (beat?.focusBlockId) return block.id === beat.focusBlockId;
  return block.revealAtBeat === beatIdx;
}

function countDollars(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '$' && (i === 0 || text[i - 1] !== '\\')) count++;
  }
  return count;
}

export interface MarkedSegment {
  text: string;
  kind?: 'key' | 'data' | 'hidden';
}

export function splitTextWithMarks(
  text: string,
  marks?: SlideBlockDto['marks'],
): MarkedSegment[] {
  if (!marks || marks.length === 0 || !text) return [{ text }];

  interface MatchRange {
    start: number;
    end: number;
    kind: 'key' | 'data' | 'hidden';
  }

  const rawMatches: MatchRange[] = [];
  for (const m of marks) {
    if (!m.text) continue;
    const idx = text.indexOf(m.text);
    if (idx < 0) continue;
    let start = idx;
    let end = idx + m.text.length;
    if (countDollars(text.slice(0, start)) % 2 === 1) {
      const prevDollar = text.lastIndexOf('$', start - 1);
      if (prevDollar >= 0) start = prevDollar;
    }
    if (countDollars(text.slice(0, end)) % 2 === 1) {
      const nextDollar = text.indexOf('$', end);
      if (nextDollar >= 0) end = nextDollar + 1;
    }
    rawMatches.push({ start, end, kind: m.kind });
  }

  if (rawMatches.length === 0) return [{ text }];
  rawMatches.sort((a, b) => a.start - b.start || a.end - b.end);

  const accepted: MatchRange[] = [];
  let cursor = 0;
  for (const m of rawMatches) {
    if (m.start >= cursor && m.end > m.start) {
      accepted.push(m);
      cursor = m.end;
    }
  }

  const segments: MarkedSegment[] = [];
  let pos = 0;
  for (const m of accepted) {
    if (m.start > pos) segments.push({ text: text.slice(pos, m.start) });
    segments.push({ text: text.slice(m.start, m.end), kind: m.kind });
    pos = m.end;
  }
  if (pos < text.length) segments.push({ text: text.slice(pos) });
  return segments;
}

export type BoardCircleResult =
  | { mode: 'inline'; before: string; match: string; after: string }
  | { mode: 'callout'; snippet: string }
  | null;

function hasBalancedBraces(s: string): boolean {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') {
      i++;
      continue;
    }
    if (s[i] === '{') depth++;
    else if (s[i] === '}') {
      depth--;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

function wrapBareLatexSnippet(trimmed: string): string {
  if (trimmed.includes('$') || trimmed.includes('\\(') || trimmed.includes('\\[')) {
    return trimmed;
  }
  if (/(?:\\[a-zA-Z]+|\^|(?<!_)_(?!_))/.test(trimmed) && hasBalancedBraces(trimmed)) {
    return `$${trimmed}$`;
  }
  return trimmed;
}

export function splitCircleSnippet(bodyLatex: string, snippet?: string | null): BoardCircleResult {
  const trimmed = snippet?.trim();
  if (!trimmed) return null;
  if (!trimmed.includes('$')) {
    const idx = bodyLatex.indexOf(trimmed);
    if (idx >= 0) {
      const before = bodyLatex.slice(0, idx);
      const after = bodyLatex.slice(idx + trimmed.length);
      if (countDollars(before) % 2 === 0 && countDollars(trimmed) % 2 === 0) {
        return { mode: 'inline', before, match: trimmed, after };
      }
    }
  }
  return { mode: 'callout', snippet: wrapBareLatexSnippet(trimmed) };
}

function getTonePalette(
  tone: SlideBlockDto['tone'],
  tokens: SkinTokens,
): { bg: string; border: string; badgeBg: string; badgeText: string } {
  switch (tone) {
    case 'green':
      return { bg: tokens.okSoft, border: tokens.ok, badgeBg: tokens.okSoft, badgeText: tokens.ok };
    case 'red':
      return { bg: tokens.warnSoft, border: tokens.warn, badgeBg: tokens.warnSoft, badgeText: tokens.warn };
    case 'orange':
      return { bg: tokens.goldSoft, border: tokens.gold, badgeBg: tokens.goldSoft, badgeText: tokens.gold };
    case 'violet':
    case 'primary':
    default:
      return {
        bg: tokens.accentSoft,
        border: tokens.accent,
        badgeBg: tokens.accentSoft,
        badgeText: tokens.accent,
      };
  }
}

function getMarkStyle(kind: 'key' | 'data' | 'hidden', tokens: SkinTokens): CSSProperties {
  if (kind === 'key') {
    return {
      backgroundColor: tokens.warnSoft,
      borderBottom: `2.5px solid ${tokens.warn}`,
      color: tokens.ink,
    };
  }
  if (kind === 'data') {
    return {
      backgroundColor: tokens.accentSoft,
      borderBottom: `2.5px solid ${tokens.accent}`,
      color: tokens.ink,
    };
  }
  return {
    backgroundColor: tokens.okSoft,
    borderBottom: `2.5px solid ${tokens.ok}`,
    color: tokens.ink,
  };
}

function getFocusCardStyle(
  focused: boolean,
  guideStyle: SlideGuideStyle,
  tokens: SkinTokens,
  baseBg: string,
  baseBorder: string,
): CSSProperties {
  if (!focused) {
    return {
      backgroundColor: baseBg,
      borderTopWidth: '1.5px',
      borderRightWidth: '1.5px',
      borderBottomWidth: '1.5px',
      borderLeftWidth: '1.5px',
      borderStyle: 'solid',
      borderTopColor: baseBorder,
      borderRightColor: baseBorder,
      borderBottomColor: baseBorder,
      borderLeftColor: baseBorder,
      color: tokens.ink,
    };
  }
  if (guideStyle === 'circle') {
    return {
      backgroundColor: baseBg,
      borderTopWidth: '2.5px',
      borderRightWidth: '2.5px',
      borderBottomWidth: '2.5px',
      borderLeftWidth: '2.5px',
      borderStyle: 'solid',
      borderTopColor: tokens.warn,
      borderRightColor: tokens.warn,
      borderBottomColor: tokens.warn,
      borderLeftColor: tokens.warn,
      boxShadow: `0 0 0 3px ${tokens.warnSoft}`,
      color: tokens.ink,
    };
  }
  if (guideStyle === 'accent_bar') {
    return {
      backgroundColor: tokens.accentSoft,
      borderTopWidth: '1.5px',
      borderRightWidth: '1.5px',
      borderBottomWidth: '1.5px',
      borderLeftWidth: '5px',
      borderStyle: 'solid',
      borderTopColor: tokens.accent,
      borderRightColor: tokens.accent,
      borderBottomColor: tokens.accent,
      borderLeftColor: tokens.accent,
      color: tokens.ink,
    };
  }
  return {
    backgroundColor: baseBg,
    borderTopWidth: '2px',
    borderRightWidth: '2px',
    borderBottomWidth: '2px',
    borderLeftWidth: '2px',
    borderStyle: 'solid',
    borderTopColor: tokens.warn,
    borderRightColor: tokens.warn,
    borderBottomColor: tokens.warn,
    borderLeftColor: tokens.warn,
    boxShadow: `0 0 0 3px ${tokens.warnSoft}`,
    color: tokens.ink,
  };
}

function GuideIndicator({
  focused,
  guideStyle,
  tokens,
}: {
  focused: boolean;
  guideStyle: SlideGuideStyle;
  tokens: SkinTokens;
}) {
  if (!focused) return null;
  if (guideStyle === 'circle') {
    return (
      <span
        data-guide-style="circle"
        className="inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-[11px] font-bold"
        style={{
          backgroundColor: tokens.warnSoft,
          color: tokens.warn,
          border: `1.5px solid ${tokens.warn}`,
        }}
      >
        ⭕ 重点圈注
      </span>
    );
  }
  if (guideStyle === 'accent_bar') {
    return (
      <span
        data-guide-style="accent_bar"
        className="inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-[11px] font-bold"
        style={{ backgroundColor: tokens.accentSoft, color: tokens.accent }}
      >
        ▸ 当前精讲
      </span>
    );
  }
  return (
    <span
      data-guide-style="laser"
      className="inline-flex items-center gap-1.5 rounded-pill px-2 py-0.5 text-[11px] font-bold"
      style={{
        backgroundColor: tokens.warnSoft,
        color: tokens.warn,
        border: `1px solid ${tokens.warn}`,
      }}
    >
      <span className="relative flex h-2.5 w-2.5">
        <span
          className="absolute inline-flex h-full w-full animate-ping rounded-full"
          style={{ backgroundColor: tokens.warn }}
        />
        <span
          className="relative inline-flex h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: tokens.warn }}
        />
      </span>
      🔴 正在讲解
    </span>
  );
}

function SlideBlockCard({
  block,
  focused,
  guideStyle,
  tokens,
  className = '',
  customBadge,
}: {
  block: SlideBlockDto;
  focused: boolean;
  guideStyle: SlideGuideStyle;
  tokens: SkinTokens;
  className?: string;
  customBadge?: string;
}) {
  const palette = getTonePalette(block.tone, tokens);
  const baseBg = block.tone ? palette.bg : tokens.card;
  const baseBorder = block.tone ? palette.border : tokens.line;
  const style = getFocusCardStyle(focused, guideStyle, tokens, baseBg, baseBorder);

  return (
    <div
      data-block-id={block.id}
      data-block-revealed="true"
      data-block-focused={focused ? 'true' : 'false'}
      className={`rounded-md p-3.5 transition-all ${className}`}
      style={style}
    >
      {(block.label || customBadge || focused) && (
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {customBadge && (
              <span
                className="inline-flex items-center rounded-pill px-2 py-0.5 text-[11px] font-bold"
                style={{ backgroundColor: palette.badgeBg, color: palette.badgeText }}
              >
                {customBadge}
              </span>
            )}
            {block.label && (
              <span
                className="text-xs font-bold tracking-wide"
                style={{ color: block.tone ? palette.badgeText : tokens.accent }}
              >
                {block.label}
              </span>
            )}
          </div>
          <GuideIndicator focused={focused} guideStyle={guideStyle} tokens={tokens} />
        </div>
      )}
      <div className="text-[14.5px] leading-relaxed">
        <TexText src={block.bodyLatex} />
      </div>
      {block.noteLatex && (
        <div
          className="mt-2 rounded px-2.5 py-1.5 text-xs leading-relaxed"
          style={{ backgroundColor: tokens.bgSub, color: tokens.muted }}
        >
          <TexText src={block.noteLatex} />
        </div>
      )}
    </div>
  );
}

// ================= 微实验状态与参数解析(状态提升至播放器顶层保活) =================

interface SlideLabState {
  syncedTemplateId: string;
  syncedBeatIdx: number;
  quadratic: { a: number; h: number; k: number };
  linear: { k: number; b: number };
  pythagorean: { a: number; b: number };
  buoyancy: { depth: number };
  ohm: { u: number; r: number };
  convexLens: { u: number };
  acidBasePh: { vol: number };
  genericStep: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function parseStepNumber(val: string | number | undefined, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const m = /-?\d+(\.\d+)?/.exec(val);
    if (m) return Number(m[0]);
  }
  return fallback;
}

function parseNamedNum(stepVal: string, key: string): number | null {
  const m = new RegExp(`\\b${key}\\s*=\\s*(-?\\d+(?:\\.\\d+)?)`, 'i').exec(stepVal);
  return m ? Number(m[1]) : null;
}

function parseQuadraticParams(
  baseParams: Record<string, unknown> | undefined,
  stepVal: string | number | undefined,
): { a: number; h: number; k: number } {
  let a = typeof baseParams?.a === 'number' ? baseParams.a : 1;
  let h = typeof baseParams?.h === 'number' ? baseParams.h : 0;
  let k = typeof baseParams?.k === 'number' ? baseParams.k : 0;
  if (typeof stepVal === 'string') {
    const ma = parseNamedNum(stepVal, 'a');
    const mh = parseNamedNum(stepVal, 'h');
    const mk = parseNamedNum(stepVal, 'k');
    if (ma !== null) a = ma;
    if (mh !== null) h = mh;
    if (mk !== null) k = mk;
    if (ma === null && mh === null && mk === null) {
      const n = Number(stepVal);
      if (Number.isFinite(n)) h = n;
    }
  } else if (typeof stepVal === 'number' && Number.isFinite(stepVal)) {
    h = clamp(stepVal - 1, -3, 3);
  }
  return { a: clamp(a, -2, 2), h: clamp(h, -3, 3), k: clamp(k, -3, 3) };
}

function parseLinearParams(
  baseParams: Record<string, unknown> | undefined,
  stepVal: string | number | undefined,
): { k: number; b: number } {
  let k = typeof baseParams?.k === 'number' ? baseParams.k : 1;
  let b = typeof baseParams?.b === 'number' ? baseParams.b : 1;
  if (typeof stepVal === 'string') {
    const mk = parseNamedNum(stepVal, 'k');
    const mb = parseNamedNum(stepVal, 'b');
    if (mk !== null) k = mk;
    if (mb !== null) b = mb;
  } else if (typeof stepVal === 'number' && Number.isFinite(stepVal)) {
    b = clamp(stepVal, -4, 4);
  }
  return { k: clamp(k, -3, 3), b: clamp(b, -4, 4) };
}

function parsePythagoreanParams(
  baseParams: Record<string, unknown> | undefined,
  stepVal: string | number | undefined,
): { a: number; b: number } {
  let a = typeof baseParams?.a === 'number' ? baseParams.a : 3;
  let b = typeof baseParams?.b === 'number' ? baseParams.b : 4;
  if (typeof stepVal === 'string') {
    const ma = parseNamedNum(stepVal, 'a');
    const mb = parseNamedNum(stepVal, 'b');
    if (ma !== null) a = ma;
    if (mb !== null) b = mb;
  }
  return { a: clamp(a, 2, 6), b: clamp(b, 2, 8) };
}

function parseOhmParams(
  baseParams: Record<string, unknown> | undefined,
  stepVal: string | number | undefined,
): { u: number; r: number } {
  let u =
    typeof baseParams?.u === 'number'
      ? baseParams.u
      : typeof baseParams?.U === 'number'
        ? baseParams.U
        : 6;
  let r =
    typeof baseParams?.r === 'number'
      ? baseParams.r
      : typeof baseParams?.R === 'number'
        ? baseParams.R
        : 10;
  if (typeof stepVal === 'string') {
    const mu = parseNamedNum(stepVal, 'u');
    const mr = parseNamedNum(stepVal, 'r');
    if (mu !== null) u = mu;
    if (mr !== null) r = mr;
  }
  return { u: clamp(u, 1.5, 12), r: clamp(r, 2, 30) };
}

function buildDefaultLabState(anim: SlideAnimEmbedDto, currentBeatIdx: number): SlideLabState {
  const stepVal = anim.stepByBeat?.[currentBeatIdx];
  const baseDepth = typeof anim.params?.h === 'number' ? anim.params.h : 2;
  const baseLensU = typeof anim.params?.u === 'number' ? anim.params.u : 22;
  const basePhVol =
    typeof anim.params?.vol === 'number'
      ? anim.params.vol
      : typeof anim.params?.v === 'number'
        ? anim.params.v
        : 10;
  const totalGenericSteps = Math.max(3, anim.stepByBeat?.length ?? 4);
  return {
    syncedTemplateId: anim.templateId,
    syncedBeatIdx: currentBeatIdx,
    quadratic: parseQuadraticParams(anim.params, stepVal),
    linear: parseLinearParams(anim.params, stepVal),
    pythagorean: parsePythagoreanParams(anim.params, stepVal),
    buoyancy: { depth: clamp(parseStepNumber(stepVal, baseDepth), 0, 10) },
    ohm: parseOhmParams(anim.params, stepVal),
    convexLens: {
      u: clamp(
        typeof stepVal === 'string' && parseNamedNum(stepVal, 'u') !== null
          ? (parseNamedNum(stepVal, 'u') ?? baseLensU)
          : parseStepNumber(stepVal, baseLensU),
        5,
        30,
      ),
    },
    acidBasePh: {
      vol: clamp(
        typeof stepVal === 'string' && parseNamedNum(stepVal, 'v') !== null
          ? (parseNamedNum(stepVal, 'v') ?? basePhVol)
          : parseStepNumber(stepVal, basePhVol),
        0,
        40,
      ),
    },
    genericStep: clamp(currentBeatIdx, 0, totalGenericSteps - 1),
  };
}

function calcTitrationPh(volMl: number): number {
  if (Math.abs(volMl - 20) <= 0.15) return 7;
  if (volMl < 20) {
    const hConc = (0.1 * (20 - volMl)) / (20 + volMl);
    return clamp(-Math.log10(Math.max(1e-7, hConc)), 1, 7);
  }
  const ohConc = (0.1 * (volMl - 20)) / (20 + volMl);
  return clamp(14 + Math.log10(Math.max(1e-7, ohConc)), 7, 13);
}

function LiveLabPanel({
  anim,
  labState,
  onPatchLabState,
  tokens,
}: {
  anim: SlideAnimEmbedDto;
  labState: SlideLabState;
  onPatchLabState: (patch: Partial<SlideLabState>) => void;
  tokens: SkinTokens;
}) {
  const clipId = useId();
  const labKind = resolveLiveLabKind(anim.templateId);

  // 1) 二次函数抛物线动态图
  if (labKind === 'quadratic') {
    const { a, h, k } = labState.quadratic;
    const pts: string[] = [];
    for (let x = -5; x <= 5.01; x += 0.2) {
      const y = a * (x - h) * (x - h) + k;
      const sx = 160 + x * 26;
      const sy = 110 - y * 20;
      pts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`);
    }
    const vx = 160 + h * 26;
    const vy = 110 - k * 20;

    return (
      <div
        data-testid="live-lab-panel"
        data-template-id={anim.templateId}
        data-lab-kind="quadratic"
        className="rounded-md p-3.5"
        style={{
          backgroundColor: tokens.card,
          border: `1.5px solid ${tokens.border}`,
        }}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold" style={{ color: tokens.accent }}>
            🔬 {anim.title}
          </span>
          <span
            className="rounded-pill px-2 py-0.5 font-mono text-[11px] font-semibold"
            style={{ backgroundColor: tokens.accentSoft, color: tokens.accent }}
          >
            y = {a.toFixed(2).replace(/\.00$/, '')}(x {h >= 0 ? `- ${h}` : `+ ${Math.abs(h)}`})²{' '}
            {k >= 0 ? `+ ${k}` : `- ${Math.abs(k)}`}
          </span>
        </div>

        <svg
          viewBox="0 0 320 220"
          className="w-full rounded"
          style={{ backgroundColor: tokens.bgSub, border: `1px solid ${tokens.line}` }}
          role="img"
          aria-label={anim.title}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x="4" y="4" width="312" height="212" />
            </clipPath>
          </defs>
          {[-4, -2, 0, 2, 4].map((gx) => (
            <line
              key={`gx-${gx}`}
              x1={160 + gx * 26}
              y1={6}
              x2={160 + gx * 26}
              y2={214}
              stroke={tokens.line}
              strokeWidth={1}
            />
          ))}
          {[-4, -2, 0, 2, 4].map((gy) => (
            <line
              key={`gy-${gy}`}
              x1={6}
              y1={110 - gy * 20}
              x2={314}
              y2={110 - gy * 20}
              stroke={tokens.line}
              strokeWidth={1}
            />
          ))}
          <line x1="8" y1="110" x2="312" y2="110" stroke={tokens.muted} strokeWidth={1.5} />
          <line x1="160" y1="8" x2="160" y2="212" stroke={tokens.muted} strokeWidth={1.5} />
          <text x="302" y="104" fontSize="11" fill={tokens.muted}>
            x
          </text>
          <text x="166" y="18" fontSize="11" fill={tokens.muted}>
            y
          </text>
          <g clipPath={`url(#${clipId})`}>
            <line
              x1={vx}
              y1={6}
              x2={vx}
              y2={214}
              stroke={tokens.gold}
              strokeDasharray="4 3"
              strokeWidth={1.3}
            />
            <polyline
              fill="none"
              stroke={tokens.accent}
              strokeWidth={2.5}
              points={pts.join(' ')}
            />
            <circle cx={vx} cy={vy} r={4.5} fill={tokens.warn} />
            <text
              x={Math.min(246, Math.max(12, vx + 7))}
              y={Math.min(204, Math.max(18, vy - 7))}
              fontSize="11"
              fontWeight="bold"
              fill={tokens.warn}
            >
              ({h}, {k})
            </text>
          </g>
        </svg>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs" style={{ color: tokens.muted }}>
            <span>开口 a = {a}</span>
            <input
              type="range"
              aria-label="参数 a"
              min={-2}
              max={2}
              step={0.25}
              value={a}
              onChange={(e) =>
                onPatchLabState({ quadratic: { a: Number(e.target.value), h, k } })
              }
              className="min-h-touch w-full cursor-pointer"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs" style={{ color: tokens.muted }}>
            <span>平移 h = {h}</span>
            <input
              type="range"
              aria-label="参数 h"
              min={-3}
              max={3}
              step={0.5}
              value={h}
              onChange={(e) =>
                onPatchLabState({ quadratic: { a, h: Number(e.target.value), k } })
              }
              className="min-h-touch w-full cursor-pointer"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs" style={{ color: tokens.muted }}>
            <span>纵移 k = {k}</span>
            <input
              type="range"
              aria-label="参数 k"
              min={-3}
              max={3}
              step={0.5}
              value={k}
              onChange={(e) =>
                onPatchLabState({ quadratic: { a, h, k: Number(e.target.value) } })
              }
              className="min-h-touch w-full cursor-pointer"
            />
          </label>
        </div>
      </div>
    );
  }

  // 2) 一次函数 y = kx + b 动态直线图
  if (labKind === 'linear') {
    const { k, b } = labState.linear;
    const x1 = -5.5;
    const x2 = 5.5;
    const sx1 = 160 + x1 * 26;
    const sy1 = 110 - (k * x1 + b) * 20;
    const sx2 = 160 + x2 * 26;
    const sy2 = 110 - (k * x2 + b) * 20;
    const yIntY = 110 - b * 20;
    const hasXInt = Math.abs(k) >= 0.1;
    const xIntVal = hasXInt ? -b / k : 0;
    const xIntX = 160 + xIntVal * 26;
    const trendLabel = k > 0 ? 'k > 0 递增' : k < 0 ? 'k < 0 递减' : 'k = 0 常函数';

    return (
      <div
        data-testid="live-lab-panel"
        data-template-id={anim.templateId}
        data-lab-kind="linear"
        className="rounded-md p-3.5"
        style={{ backgroundColor: tokens.card, border: `1.5px solid ${tokens.border}` }}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold" style={{ color: tokens.accent }}>
            📐 {anim.title}
          </span>
          <span
            data-testid="linear-readout"
            className="rounded-pill px-2 py-0.5 font-mono text-[11px] font-semibold"
            style={{ backgroundColor: tokens.accentSoft, color: tokens.accent }}
          >
            y = {k}x {b >= 0 ? `+ ${b}` : `- ${Math.abs(b)}`} · {trendLabel}
          </span>
        </div>

        <svg
          viewBox="0 0 320 220"
          className="w-full rounded"
          style={{ backgroundColor: tokens.bgSub, border: `1px solid ${tokens.line}` }}
          role="img"
          aria-label={anim.title}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x="4" y="4" width="312" height="212" />
            </clipPath>
          </defs>
          {[-4, -2, 0, 2, 4].map((gx) => (
            <line
              key={`lgx-${gx}`}
              x1={160 + gx * 26}
              y1={6}
              x2={160 + gx * 26}
              y2={214}
              stroke={tokens.line}
              strokeWidth={1}
            />
          ))}
          {[-4, -2, 0, 2, 4].map((gy) => (
            <line
              key={`lgy-${gy}`}
              x1={6}
              y1={110 - gy * 20}
              x2={314}
              y2={110 - gy * 20}
              stroke={tokens.line}
              strokeWidth={1}
            />
          ))}
          <line x1="8" y1="110" x2="312" y2="110" stroke={tokens.muted} strokeWidth={1.5} />
          <line x1="160" y1="8" x2="160" y2="212" stroke={tokens.muted} strokeWidth={1.5} />
          <g clipPath={`url(#${clipId})`}>
            <line x1={sx1} y1={sy1} x2={sx2} y2={sy2} stroke={tokens.accent} strokeWidth={2.6} />
            <circle cx={160} cy={yIntY} r={4.5} fill={tokens.warn} />
            <text x={166} y={clamp(yIntY - 6, 18, 204)} fontSize="10.5" fontWeight="bold" fill={tokens.warn}>
              (0, {b})
            </text>
            {hasXInt && xIntX >= 10 && xIntX <= 310 && (
              <g>
                <circle cx={xIntX} cy={110} r={4} fill={tokens.ok} />
                <text
                  x={clamp(xIntX - 18, 10, 260)}
                  y={126}
                  fontSize="10"
                  fontWeight="bold"
                  fill={tokens.ok}
                >
                  ({xIntVal.toFixed(1).replace(/\.0$/, '')}, 0)
                </text>
              </g>
            )}
          </g>
        </svg>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs" style={{ color: tokens.muted }}>
            <span>斜率 k = {k}</span>
            <input
              type="range"
              aria-label="斜率 k"
              min={-3}
              max={3}
              step={0.5}
              value={k}
              onChange={(e) => onPatchLabState({ linear: { k: Number(e.target.value), b } })}
              className="min-h-touch w-full cursor-pointer"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs" style={{ color: tokens.muted }}>
            <span>截距 b = {b}</span>
            <input
              type="range"
              aria-label="截距 b"
              min={-4}
              max={4}
              step={0.5}
              value={b}
              onChange={(e) => onPatchLabState({ linear: { k, b: Number(e.target.value) } })}
              className="min-h-touch w-full cursor-pointer"
            />
          </label>
        </div>
      </div>
    );
  }

  // 3) 勾股定理 a² + b² = c² 正方形面积动态验证
  if (labKind === 'pythagorean') {
    const { a, b } = labState.pythagorean;
    const c = Math.hypot(a, b);
    const a2 = +(a * a).toFixed(2);
    const b2 = +(b * b).toFixed(2);
    const c2 = +(a * a + b * b).toFixed(2);

    const scale = 8.5;
    const x0 = 105;
    const y0 = 140;
    const ap = a * scale;
    const bp = b * scale;
    const ax = x0;
    const ay = y0 - ap;
    const bx = x0 + bp;
    const by = y0;
    // 斜边向外法向量 (ap, -bp)
    const d1x = ax + ap;
    const d1y = ay - bp;
    const d2x = bx + ap;
    const d2y = by - bp;

    return (
      <div
        data-testid="live-lab-panel"
        data-template-id={anim.templateId}
        data-lab-kind="pythagorean"
        className="rounded-md p-3.5"
        style={{ backgroundColor: tokens.card, border: `1.5px solid ${tokens.border}` }}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold" style={{ color: tokens.accent }}>
            📐 {anim.title}
          </span>
          <span
            data-testid="pythagorean-readout"
            className="rounded-pill px-2 py-0.5 font-mono text-[11px] font-semibold"
            style={{ backgroundColor: tokens.okSoft, color: tokens.ok }}
          >
            a² + b² = {a2} + {b2} = {c2} = c² (c ≈ {c.toFixed(2)})
          </span>
        </div>

        <svg
          viewBox="0 0 320 220"
          className="w-full rounded"
          style={{ backgroundColor: tokens.bgSub, border: `1px solid ${tokens.line}` }}
          role="img"
          aria-label="勾股定理面积验证图"
        >
          {/* a² 正方形 */}
          <rect
            x={x0 - ap}
            y={y0 - ap}
            width={ap}
            height={ap}
            fill={tokens.accentSoft}
            stroke={tokens.accent}
            strokeWidth={1.8}
          />
          <text
            x={x0 - ap / 2}
            y={y0 - ap / 2 + 4}
            textAnchor="middle"
            fontSize="10"
            fontWeight="bold"
            fill={tokens.accent}
          >
            a²={a2}
          </text>

          {/* b² 正方形 */}
          <rect
            x={x0}
            y={y0}
            width={bp}
            height={bp}
            fill={tokens.okSoft}
            stroke={tokens.ok}
            strokeWidth={1.8}
          />
          <text
            x={x0 + bp / 2}
            y={y0 + bp / 2 + 4}
            textAnchor="middle"
            fontSize="10"
            fontWeight="bold"
            fill={tokens.ok}
          >
            b²={b2}
          </text>

          {/* c² 斜边正方形 */}
          <polygon
            points={`${ax},${ay} ${bx},${by} ${d2x},${d2y} ${d1x},${d1y}`}
            fill={tokens.warnSoft}
            stroke={tokens.warn}
            strokeWidth={1.8}
          />
          <text
            x={(ax + bx + d1x + d2x) / 4}
            y={(ay + by + d1y + d2y) / 4 + 4}
            textAnchor="middle"
            fontSize="10"
            fontWeight="bold"
            fill={tokens.warn}
          >
            c²={c2}
          </text>

          {/* 直角三角形本体与直角符号 */}
          <polygon
            points={`${x0},${y0} ${ax},${ay} ${bx},${by}`}
            fill={tokens.card}
            stroke={tokens.ink}
            strokeWidth={2}
          />
          <polyline
            fill="none"
            stroke={tokens.muted}
            strokeWidth={1.5}
            points={`${x0},${y0 - 8} ${x0 + 8},${y0 - 8} ${x0 + 8},${y0}`}
          />
        </svg>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs" style={{ color: tokens.muted }}>
            <span>直角边 a = {a}</span>
            <input
              type="range"
              aria-label="直角边 a"
              min={2}
              max={6}
              step={0.5}
              value={a}
              onChange={(e) =>
                onPatchLabState({ pythagorean: { a: Number(e.target.value), b } })
              }
              className="min-h-touch w-full cursor-pointer"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs" style={{ color: tokens.muted }}>
            <span>直角边 b = {b}</span>
            <input
              type="range"
              aria-label="直角边 b"
              min={2}
              max={8}
              step={0.5}
              value={b}
              onChange={(e) =>
                onPatchLabState({ pythagorean: { a, b: Number(e.target.value) } })
              }
              className="min-h-touch w-full cursor-pointer"
            />
          </label>
        </div>
      </div>
    );
  }

  // 4) 阿基米德浮力浸入深度与排开液重弹簧测力计实验
  if (labKind === 'buoyancy') {
    const depth = labState.buoyancy.depth;
    const objectHeight = 5;
    const gravityG = 12;
    const maxF = 10;
    const currentF = Math.min(depth / objectHeight, 1) * maxF;
    const pullF = Math.max(0, gravityG - currentF);
    const waterTopY = 84;
    const blockHeightPx = 44;
    const submergedRatio = Math.min(depth / objectHeight, 1);
    const blockBottomY = waterTopY + (depth / 10) * 84;
    const blockTopY = blockBottomY - blockHeightPx;
    const fArrowLen = Math.max(8, (currentF / maxF) * 40);
    const gArrowLen = 44;

    const plotX = (hVal: number) => 28 + (hVal / 10) * 136;
    const plotY = (fVal: number) => 152 - (fVal / 12) * 116;

    return (
      <div
        data-testid="live-lab-panel"
        data-template-id={anim.templateId}
        data-lab-kind="buoyancy"
        className="rounded-md p-3.5"
        style={{
          backgroundColor: tokens.card,
          border: `1.5px solid ${tokens.border}`,
        }}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold" style={{ color: tokens.accent }}>
            ⚗️ {anim.title}
          </span>
          <span
            data-testid="buoyancy-readout"
            className="rounded-pill px-2 py-0.5 font-mono text-[11px] font-semibold"
            style={{ backgroundColor: tokens.okSoft, color: tokens.ok }}
          >
            h = {depth.toFixed(1)} cm · F浮 = {currentF.toFixed(1)} N · 测力计 {pullF.toFixed(1)} N
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <svg
            viewBox="0 0 160 190"
            className="w-full rounded"
            style={{ backgroundColor: tokens.bgSub, border: `1px solid ${tokens.line}` }}
            role="img"
            aria-label="阿基米德浸深与弹簧测力计实验杯"
          >
            {/* 顶部弹簧测力计外壳 */}
            <rect
              x="66"
              y="6"
              width="28"
              height="26"
              rx="4"
              fill={tokens.card}
              stroke={tokens.accent}
              strokeWidth={1.5}
            />
            <text x="80" y="22" textAnchor="middle" fontSize="8.5" fontWeight="bold" fill={tokens.accent}>
              {pullF.toFixed(1)}N
            </text>
            <rect
              x="30"
              y={waterTopY}
              width="100"
              height="90"
              fill={tokens.accentSoft}
            />
            <line
              x1="30"
              y1={waterTopY}
              x2="130"
              y2={waterTopY}
              stroke={tokens.accent}
              strokeWidth={2}
            />
            <polyline
              fill="none"
              stroke={tokens.border}
              strokeWidth={2.5}
              points="30,38 30,174 130,174 130,38"
            />
            <rect
              x="60"
              y={blockTopY}
              width="40"
              height={blockHeightPx}
              rx="4"
              fill={tokens.goldSoft}
              stroke={tokens.gold}
              strokeWidth={2}
            />
            <line x1="80" y1="32" x2="80" y2={blockTopY} stroke={tokens.muted} strokeWidth={1.5} />
            {currentF > 0 && (
              <g>
                <line
                  x1="72"
                  y1={blockTopY + 22}
                  x2="72"
                  y2={blockTopY + 22 - fArrowLen}
                  stroke={tokens.ok}
                  strokeWidth={2.5}
                />
                <text
                  x="38"
                  y={Math.max(44, blockTopY + 14 - fArrowLen)}
                  fontSize="10"
                  fill={tokens.ok}
                  fontWeight="bold"
                >
                  F浮
                </text>
              </g>
            )}
            <line
              x1="88"
              y1={blockTopY + 22}
              x2="88"
              y2={Math.min(182, blockTopY + 22 + gArrowLen)}
              stroke={tokens.warn}
              strokeWidth={2.5}
            />
            <text
              x="94"
              y={Math.min(184, blockTopY + 24 + gArrowLen)}
              fontSize="10"
              fill={tokens.warn}
              fontWeight="bold"
            >
              G
            </text>
            <text x="10" y="186" fontSize="9.5" fill={tokens.muted}>
              浸没 {Math.round(submergedRatio * 100)}% · G排={currentF.toFixed(1)}N
            </text>
          </svg>

          <svg
            viewBox="0 0 180 190"
            className="w-full rounded"
            style={{ backgroundColor: tokens.bgSub, border: `1px solid ${tokens.line}` }}
            role="img"
            aria-label="F浮与浸深h关系曲线"
          >
            <line x1="28" y1="20" x2="28" y2="152" stroke={tokens.muted} strokeWidth={1.5} />
            <line x1="28" y1="152" x2="170" y2="152" stroke={tokens.muted} strokeWidth={1.5} />
            <text x="10" y="22" fontSize="10" fill={tokens.muted}>
              F浮
            </text>
            <text x="148" y="168" fontSize="10" fill={tokens.muted}>
              h/cm
            </text>
            <polyline
              fill="none"
              stroke={tokens.accent}
              strokeWidth={2.5}
              points={`${plotX(0)},${plotY(0)} ${plotX(5)},${plotY(10)} ${plotX(10)},${plotY(10)}`}
            />
            <line
              x1={plotX(depth)}
              y1={152}
              x2={plotX(depth)}
              y2={plotY(currentF)}
              stroke={tokens.warn}
              strokeDasharray="3 3"
              strokeWidth={1.2}
            />
            <circle cx={plotX(depth)} cy={plotY(currentF)} r={5} fill={tokens.warn} />
            <text x="34" y="180" fontSize="10" fill={tokens.muted}>
              0 → 5cm 线性增大，5cm 后恒定
            </text>
          </svg>
        </div>

        <label className="mt-3 flex flex-col gap-1 text-xs" style={{ color: tokens.muted }}>
          <span>拖动控制浸入深度 h：{depth.toFixed(1)} cm</span>
          <input
            type="range"
            aria-label="浸入深度 h"
            min={0}
            max={10}
            step={0.5}
            value={depth}
            onChange={(e) => onPatchLabState({ buoyancy: { depth: Number(e.target.value) } })}
            className="min-h-touch w-full cursor-pointer"
          />
        </label>
      </div>
    );
  }

  // 5) 欧姆定律串联电路 I = U / R 动态电路图
  if (labKind === 'ohm') {
    const { u, r } = labState.ohm;
    const currentI = u / r;
    const wiperX = 118 + ((r - 2) / 28) * 84;

    return (
      <div
        data-testid="live-lab-panel"
        data-template-id={anim.templateId}
        data-lab-kind="ohm"
        className="rounded-md p-3.5"
        style={{ backgroundColor: tokens.card, border: `1.5px solid ${tokens.border}` }}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold" style={{ color: tokens.accent }}>
            ⚡ {anim.title}
          </span>
          <span
            data-testid="ohm-readout"
            className="rounded-pill px-2 py-0.5 font-mono text-[11px] font-semibold"
            style={{ backgroundColor: tokens.okSoft, color: tokens.ok }}
          >
            U = {u.toFixed(1)} V · R = {r} Ω · I = {currentI.toFixed(2)} A
          </span>
        </div>

        <svg
          viewBox="0 0 320 195"
          className="w-full rounded"
          style={{ backgroundColor: tokens.bgSub, border: `1px solid ${tokens.line}` }}
          role="img"
          aria-label="欧姆定律串联电路图"
        >
          {/* 主回路导线 */}
          <polyline
            fill="none"
            stroke={tokens.ink}
            strokeWidth={2}
            points="44,68 112,68"
          />
          <polyline
            fill="none"
            stroke={tokens.ink}
            strokeWidth={2}
            points="208,68 276,68 276,158 190,158"
          />
          <polyline
            fill="none"
            stroke={tokens.ink}
            strokeWidth={2}
            points="146,158 44,158 44,68"
          />

          {/* 并联电压表支路 */}
          <polyline
            fill="none"
            stroke={tokens.accent}
            strokeWidth={1.6}
            points="96,68 96,26 144,26"
          />
          <polyline
            fill="none"
            stroke={tokens.accent}
            strokeWidth={1.6}
            points="176,26 224,26 224,68"
          />
          <circle cx="160" cy="26" r="16" fill={tokens.card} stroke={tokens.accent} strokeWidth={2} />
          <text x="160" y="30" textAnchor="middle" fontSize="11" fontWeight="bold" fill={tokens.accent}>
            V
          </text>
          <text x="232" y="29" fontSize="10" fontWeight="bold" fill={tokens.accent}>
            {u.toFixed(1)}V
          </text>

          {/* 滑动变阻器/定值电阻 R 与滑片 */}
          <rect
            x="112"
            y="56"
            width="96"
            height="24"
            rx="3"
            fill={tokens.goldSoft}
            stroke={tokens.gold}
            strokeWidth={2}
          />
          <text x="160" y="72" textAnchor="middle" fontSize="10.5" fontWeight="bold" fill={tokens.ink}>
            R = {r} Ω
          </text>
          <line x1={wiperX} y1="42" x2={wiperX} y2="55" stroke={tokens.warn} strokeWidth={2.2} />
          <polygon
            points={`${wiperX - 4},49 ${wiperX + 4},49 ${wiperX},56`}
            fill={tokens.warn}
          />

          {/* 串联电流表 A */}
          <circle cx="44" cy="112" r="17" fill={tokens.card} stroke={tokens.ok} strokeWidth={2} />
          <text x="44" y="116" textAnchor="middle" fontSize="11" fontWeight="bold" fill={tokens.ok}>
            A
          </text>
          <text x="67" y="116" fontSize="10.5" fontWeight="bold" fill={tokens.ok}>
            I = {currentI.toFixed(2)} A
          </text>

          {/* 电源符号 U */}
          <line x1="156" y1="144" x2="156" y2="172" stroke={tokens.warn} strokeWidth={2.5} />
          <line x1="166" y1="150" x2="166" y2="166" stroke={tokens.ink} strokeWidth={3.5} />
          <line x1="146" y1="158" x2="156" y2="158" stroke={tokens.ink} strokeWidth={2} />
          <line x1="166" y1="158" x2="190" y2="158" stroke={tokens.ink} strokeWidth={2} />
          <text x="160" y="186" textAnchor="middle" fontSize="10" fontWeight="bold" fill={tokens.muted}>
            电源 U = {u.toFixed(1)} V（闭合回路 S）
          </text>
        </svg>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs" style={{ color: tokens.muted }}>
            <span>电源电压 U = {u.toFixed(1)} V</span>
            <input
              type="range"
              aria-label="电源电压 U"
              min={1.5}
              max={12}
              step={0.5}
              value={u}
              onChange={(e) => onPatchLabState({ ohm: { u: Number(e.target.value), r } })}
              className="min-h-touch w-full cursor-pointer"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs" style={{ color: tokens.muted }}>
            <span>接入电阻 R = {r} Ω</span>
            <input
              type="range"
              aria-label="接入电阻 R"
              min={2}
              max={30}
              step={1}
              value={r}
              onChange={(e) => onPatchLabState({ ohm: { u, r: Number(e.target.value) } })}
              className="min-h-touch w-full cursor-pointer"
            />
          </label>
        </div>
      </div>
    );
  }

  // 6) 凸透镜物距 u 光路成像规律 (f = 10 cm)
  if (labKind === 'convex_lens') {
    const f = 10;
    const u = labState.convexLens.u;
    const scale = 4.2;
    const cx = 160;
    const cy = 105;
    const objH = 34;
    const objX = cx - u * scale;
    const objTopY = cy - objH;

    const atFocus = Math.abs(u - f) < 0.4;
    const v = atFocus ? 0 : (u * f) / (u - f);
    const imgX = cx + v * scale;
    const mag = atFocus ? 1 : v / u;
    const imgTopY = cy + mag * objH; // v>0 实像倒立(cy 下方), v<0 虚像正立(cy 上方)

    const nature = atFocus
      ? 'u = f · 折射光平行不成像'
      : u > 2 * f
        ? `倒立缩小实像 (v ≈ ${v.toFixed(1)} cm)`
        : Math.abs(u - 2 * f) < 0.4
          ? 'u = 2f · 倒立等大实像'
          : u > f
            ? `倒立放大实像 (v ≈ ${v.toFixed(1)} cm)`
            : `正立放大虚像 (|v| ≈ ${Math.abs(v).toFixed(1)} cm)`;

    return (
      <div
        data-testid="live-lab-panel"
        data-template-id={anim.templateId}
        data-lab-kind="convex_lens"
        className="rounded-md p-3.5"
        style={{ backgroundColor: tokens.card, border: `1.5px solid ${tokens.border}` }}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold" style={{ color: tokens.accent }}>
            🔍 {anim.title}
          </span>
          <span
            data-testid="lens-readout"
            className="rounded-pill px-2 py-0.5 font-mono text-[11px] font-semibold"
            style={{ backgroundColor: tokens.accentSoft, color: tokens.accent }}
          >
            u = {u} cm · {nature}
          </span>
        </div>

        <svg
          viewBox="0 0 320 205"
          className="w-full rounded"
          style={{ backgroundColor: tokens.bgSub, border: `1px solid ${tokens.line}` }}
          role="img"
          aria-label="凸透镜光路成像实验图"
        >
          <defs>
            <clipPath id={clipId}>
              <rect x="4" y="4" width="312" height="197" />
            </clipPath>
          </defs>
          {/* 主光轴与焦点标记 */}
          <line x1="8" y1={cy} x2="312" y2={cy} stroke={tokens.muted} strokeWidth={1.4} />
          {[-2 * f, -f, f, 2 * f].map((mark) => {
            const mx = cx + mark * scale;
            const lbl = Math.abs(mark) === f ? 'F' : '2F';
            return (
              <g key={`fmark-${mark}`}>
                <line x1={mx} y1={cy - 4} x2={mx} y2={cy + 4} stroke={tokens.ink} strokeWidth={1.5} />
                <text x={mx} y={cy + 15} textAnchor="middle" fontSize="9.5" fill={tokens.muted}>
                  {lbl}
                </text>
              </g>
            );
          })}
          {/* 凸透镜 */}
          <line x1={cx} y1="22" x2={cx} y2="188" stroke={tokens.accent} strokeWidth={2.5} />
          <polyline fill="none" stroke={tokens.accent} strokeWidth={2} points={`${cx - 5},29 ${cx},21 ${cx + 5},29`} />
          <polyline fill="none" stroke={tokens.accent} strokeWidth={2} points={`${cx - 5},181 ${cx},189 ${cx + 5},181`} />

          <g clipPath={`url(#${clipId})`}>
            {/* 物体箭头 */}
            <line x1={objX} y1={cy} x2={objX} y2={objTopY} stroke={tokens.warn} strokeWidth={2.8} />
            <polygon points={`${objX - 4},${objTopY + 6} ${objX + 4},${objTopY + 6} ${objX},${objTopY - 2}`} fill={tokens.warn} />

            {/* 平行主光轴光线 → 过右焦点 */}
            <line x1={objX} y1={objTopY} x2={cx} y2={objTopY} stroke={tokens.gold} strokeWidth={1.5} />
            {!atFocus && (
              <>
                <line
                  x1={cx}
                  y1={objTopY}
                  x2={u > f ? imgX : cx + 140}
                  y2={u > f ? imgTopY : objTopY + (140 / (f * scale)) * (cy - objTopY)}
                  stroke={tokens.gold}
                  strokeWidth={1.5}
                />
                {/* 过光心光线 */}
                <line
                  x1={objX}
                  y1={objTopY}
                  x2={u > f ? imgX : cx + 140}
                  y2={u > f ? imgTopY : cy + (140 / (u * scale)) * (cy - objTopY)}
                  stroke={tokens.accent}
                  strokeWidth={1.5}
                />
                {u < f && (
                  <line
                    x1={cx}
                    y1={objTopY}
                    x2={imgX}
                    y2={imgTopY}
                    stroke={tokens.ok}
                    strokeDasharray="3 3"
                    strokeWidth={1.4}
                  />
                )}
                {/* 像箭头 */}
                <line
                  x1={imgX}
                  y1={cy}
                  x2={imgX}
                  y2={imgTopY}
                  stroke={tokens.ok}
                  strokeDasharray={u < f ? '4 3' : undefined}
                  strokeWidth={2.8}
                />
              </>
            )}
          </g>
        </svg>

        <label className="mt-3 flex flex-col gap-1 text-xs" style={{ color: tokens.muted }}>
          <span>调节物距 u = {u} cm（焦距 f = 10 cm）</span>
          <input
            type="range"
            aria-label="物距 u"
            min={5}
            max={30}
            step={1}
            value={u}
            onChange={(e) => onPatchLabState({ convexLens: { u: Number(e.target.value) } })}
            className="min-h-touch w-full cursor-pointer"
          />
        </label>
      </div>
    );
  }

  // 7) 酸碱中和滴定 pH 曲线实验
  if (labKind === 'acid_base_ph') {
    const vol = labState.acidBasePh.vol;
    const phVal = calcTitrationPh(vol);
    const stateLabel =
      Math.abs(phVal - 7) < 0.05 ? '恰好中和(中性)' : phVal < 7 ? '酸过量(酸性)' : '碱过量(碱性)';

    const mapX = (v: number) => 34 + (v / 40) * 196;
    const mapY = (p: number) => 168 - (p / 14) * 142;

    const curvePts: string[] = [];
    for (let v = 0; v <= 40; v += 0.5) {
      curvePts.push(`${mapX(v).toFixed(1)},${mapY(calcTitrationPh(v)).toFixed(1)}`);
    }

    const flaskFill =
      Math.abs(phVal - 7) < 0.05
        ? tokens.okSoft
        : phVal < 7
          ? tokens.warnSoft
          : tokens.accentSoft;
    const flaskStroke =
      Math.abs(phVal - 7) < 0.05 ? tokens.ok : phVal < 7 ? tokens.warn : tokens.accent;

    return (
      <div
        data-testid="live-lab-panel"
        data-template-id={anim.templateId}
        data-lab-kind="acid_base_ph"
        className="rounded-md p-3.5"
        style={{ backgroundColor: tokens.card, border: `1.5px solid ${tokens.border}` }}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold" style={{ color: tokens.accent }}>
            🧪 {anim.title}
          </span>
          <span
            data-testid="ph-readout"
            className="rounded-pill px-2 py-0.5 font-mono text-[11px] font-semibold"
            style={{ backgroundColor: flaskFill, color: flaskStroke }}
          >
            V(NaOH) = {vol} mL · pH = {phVal.toFixed(2)} · {stateLabel}
          </span>
        </div>

        <svg
          viewBox="0 0 320 195"
          className="w-full rounded"
          style={{ backgroundColor: tokens.bgSub, border: `1px solid ${tokens.line}` }}
          role="img"
          aria-label="酸碱中和滴定pH变化曲线"
        >
          {/* 坐标轴 */}
          <line x1="34" y1="18" x2="34" y2="168" stroke={tokens.muted} strokeWidth={1.5} />
          <line x1="34" y1="168" x2="236" y2="168" stroke={tokens.muted} strokeWidth={1.5} />
          <text x="12" y="26" fontSize="10" fill={tokens.muted}>
            pH
          </text>
          <text x="184" y="186" fontSize="9.5" fill={tokens.muted}>
            V(NaOH)/mL
          </text>
          {/* pH=7 中性辅助线 */}
          <line
            x1="34"
            y1={mapY(7)}
            x2="232"
            y2={mapY(7)}
            stroke={tokens.ok}
            strokeDasharray="4 3"
            strokeWidth={1.2}
          />
          <text x="10" y={mapY(7) + 3} fontSize="9.5" fill={tokens.ok} fontWeight="bold">
            7
          </text>
          {/* 滴定曲线与当前点 */}
          <polyline fill="none" stroke={tokens.accent} strokeWidth={2.4} points={curvePts.join(' ')} />
          <circle cx={mapX(vol)} cy={mapY(phVal)} r={5} fill={flaskStroke} />

          {/* 右侧锥形瓶溶液状态示意 */}
          <polygon
            points="266,58 286,58 304,148 248,148"
            fill={tokens.card}
            stroke={tokens.border}
            strokeWidth={2}
          />
          <polygon
            points="255,112 297,112 303,146 249,146"
            fill={flaskFill}
          />
          <text x="276" y="166" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill={flaskStroke}>
            {stateLabel.slice(0, 4)}
          </text>
        </svg>

        <label className="mt-3 flex flex-col gap-1 text-xs" style={{ color: tokens.muted }}>
          <span>滴加 NaOH 溶液体积 V = {vol} mL（20 mL 达滴定终点）</span>
          <input
            type="range"
            aria-label="滴加体积 V"
            min={0}
            max={40}
            step={1}
            value={vol}
            onChange={(e) => onPatchLabState({ acidBasePh: { vol: Number(e.target.value) } })}
            className="min-h-touch w-full cursor-pointer"
          />
        </label>
      </div>
    );
  }

  // 8) 未知 templateId 安全兜底：节拍参数步骤卡（绝不跨科误渲染）
  const stages =
    anim.stepByBeat && anim.stepByBeat.length > 0
      ? anim.stepByBeat.map((s, idx) => `步骤 ${idx + 1}: ${String(s)}`)
      : ['初态观察', '建立关系', '定量推演', '结论验证'];
  const genericStep = clamp(labState.genericStep, 0, Math.max(0, stages.length - 1));

  return (
    <div
      data-testid="live-lab-panel"
      data-template-id={anim.templateId}
      data-lab-kind="step-card"
      className="rounded-md p-3.5"
      style={{
        backgroundColor: tokens.card,
        border: `1.5px solid ${tokens.border}`,
      }}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold" style={{ color: tokens.accent }}>
          🎛 {anim.title}
        </span>
        <span
          className="rounded-pill px-2 py-0.5 text-[11px] font-semibold"
          style={{ backgroundColor: tokens.accentSoft, color: tokens.accent }}
        >
          {stages[genericStep] ?? stages[0]}
        </span>
      </div>
      <svg
        viewBox="0 0 320 120"
        className="w-full rounded"
        style={{ backgroundColor: tokens.bgSub, border: `1px solid ${tokens.line}` }}
        role="img"
        aria-label={anim.title}
      >
        {stages.map((label, idx) => {
          const stepW = 280 / Math.max(1, stages.length - 1);
          const cx = stages.length === 1 ? 160 : 20 + idx * stepW;
          const active = idx === genericStep;
          const reached = idx <= genericStep;
          return (
            <g key={label}>
              {idx > 0 && (
                <line
                  x1={20 + (idx - 1) * stepW}
                  y1={56}
                  x2={cx}
                  y2={56}
                  stroke={reached ? tokens.accent : tokens.line}
                  strokeWidth={3}
                />
              )}
              <circle
                cx={cx}
                cy={56}
                r={active ? 14 : 10}
                fill={active ? tokens.warn : reached ? tokens.accent : tokens.card}
                stroke={active ? tokens.warn : tokens.accent}
                strokeWidth={2}
              />
              <text
                x={cx}
                y={60}
                textAnchor="middle"
                fontSize="11"
                fontWeight="bold"
                fill={active || reached ? tokens.card : tokens.muted}
              >
                {idx + 1}
              </text>
            </g>
          );
        })}
      </svg>
      <label className="mt-2 flex flex-col gap-1 text-xs" style={{ color: tokens.muted }}>
        <span>演进阶段：{stages[genericStep]}</span>
        <input
          type="range"
          aria-label="演进阶段"
          min={0}
          max={Math.max(0, stages.length - 1)}
          step={1}
          value={genericStep}
          onChange={(e) => onPatchLabState({ genericStep: Number(e.target.value) })}
          className="min-h-touch w-full cursor-pointer"
        />
      </label>
    </div>
  );
}

// ================= 局部错误边界(P1-10):单页剧本数据异常不白屏 =================

interface StageErrorBoundaryProps {
  resetKey: string;
  children: ReactNode;
}

interface StageErrorBoundaryState {
  error: Error | null;
}

class LessonStageErrorBoundary extends Component<
  StageErrorBoundaryProps,
  StageErrorBoundaryState
> {
  state: StageErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): StageErrorBoundaryState {
    return { error };
  }

  componentDidUpdate(prevProps: StageErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error !== null) {
      this.setState({ error: null });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.warn('[DualModeLessonPlayer] 单页剧本渲染降级:', error.message, info.componentStack);
  }

  private handleRetry = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div
        role="alert"
        data-testid="lesson-slide-error-fallback"
        className="flex flex-col items-center justify-center gap-2.5 rounded-lg border border-orange bg-orange-soft p-6 text-center text-ink"
      >
        <span className="text-base font-bold text-orange">⚠ 当前页剧本数据异常，已安全降级</span>
        <p className="max-w-md text-xs leading-relaxed text-ink-2">
          本页个别内容格式有误，不影响课堂其余页面正常讲解。您可切换至其他页或点击重试。
        </p>
        <button
          type="button"
          onClick={this.handleRetry}
          className="min-h-touch rounded-md border border-orange bg-card px-3.5 py-1.5 text-xs font-semibold text-orange transition-colors hover:bg-bg"
        >
          重试渲染本页
        </button>
      </div>
    );
  }
}

function SlideStage({
  slide,
  skin,
  currentBeatIdx,
  selectedCheckpointLabel,
  onSelectCheckpoint,
  labState,
  onPatchLabState,
  onSelectPrereq,
}: {
  slide: UnifiedLessonSlideDto;
  skin: SlideSkin;
  currentBeatIdx: number;
  selectedCheckpointLabel?: string;
  onSelectCheckpoint: (label: string) => void;
  labState?: SlideLabState;
  onPatchLabState: (patch: Partial<SlideLabState>) => void;
  onSelectPrereq?: DualModeLessonPlayerProps['onSelectPrereq'];
}) {
  const tokens = slideSkins[skin];
  const currentBeat = slide.beats[currentBeatIdx];
  const guideStyle: SlideGuideStyle = currentBeat?.guideStyle ?? 'laser';
  const revealedBlocks = slide.blocks.filter((b) => b.revealAtBeat <= currentBeatIdx);
  const selectedLabel = selectedCheckpointLabel;

  const cssVars = {
    '--slide-bg': tokens.bg,
    '--slide-bg-sub': tokens.bgSub,
    '--slide-card': tokens.card,
    '--slide-border': tokens.border,
    '--slide-line': tokens.line,
    '--slide-ink': tokens.ink,
    '--slide-muted': tokens.muted,
    '--slide-accent': tokens.accent,
    '--slide-accent-soft': tokens.accentSoft,
    '--slide-warn': tokens.warn,
    '--slide-warn-soft': tokens.warnSoft,
    '--slide-ok': tokens.ok,
    '--slide-ok-soft': tokens.okSoft,
    '--slide-gold': tokens.gold,
    '--slide-gold-soft': tokens.goldSoft,
  } as CSSProperties;

  const renderTemplateBody = () => {
    switch (slide.template) {
      case 'hook_prereq': {
        return (
          <div className="space-y-3">
            {revealedBlocks.map((block) => (
              <SlideBlockCard
                key={block.id}
                block={block}
                focused={isBlockFocused(block, currentBeat, currentBeatIdx)}
                guideStyle={guideStyle}
                tokens={tokens}
              />
            ))}
            {slide.prereqChips && slide.prereqChips.length > 0 && (
              <div
                className="rounded-md p-3"
                style={{ backgroundColor: tokens.bgSub, border: `1px solid ${tokens.line}` }}
              >
                <div className="mb-2 text-xs font-bold" style={{ color: tokens.muted }}>
                  前置知识衔接（点击复习）
                </div>
                <div className="flex flex-wrap gap-2">
                  {slide.prereqChips.map((chip) => (
                    <button
                      key={`${chip.code}-${chip.name}`}
                      type="button"
                      onClick={() =>
                        onSelectPrereq?.({
                          nodeId: chip.nodeId,
                          code: chip.code,
                          name: chip.name,
                        })
                      }
                      className="min-h-touch inline-flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-xs font-semibold transition-transform active:scale-[0.98]"
                      style={{
                        backgroundColor: tokens.card,
                        color: tokens.ink,
                        border: `1.5px solid ${tokens.accent}`,
                      }}
                    >
                      {chip.crossSubject && (
                        <span className="rounded-pill bg-violet-soft px-1.5 py-0.5 text-[10px] font-bold text-violet">
                          跨学科
                        </span>
                      )}
                      <span>{chip.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      }

      case 'formula_anatomy': {
        return (
          <div className="space-y-4">
            {slide.formulaHeroLatex && (
              <div
                data-testid="formula-hero-card"
                className="rounded-md px-4 py-5 text-center"
                style={{
                  backgroundColor: tokens.accentSoft,
                  border: `2px solid ${tokens.accent}`,
                  color: tokens.ink,
                }}
              >
                <div
                  className="mb-1 text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: tokens.accent }}
                >
                  核心主角公式
                </div>
                <div className="text-xl font-bold md:text-2xl">
                  <TexText src={slide.formulaHeroLatex} />
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {revealedBlocks.map((block) => (
                <SlideBlockCard
                  key={block.id}
                  block={block}
                  focused={isBlockFocused(block, currentBeat, currentBeatIdx)}
                  guideStyle={guideStyle}
                  tokens={tokens}
                />
              ))}
            </div>
          </div>
        );
      }

      case 'split_live_lab': {
        const effectiveLab =
          slide.anim != null
            ? labState ?? buildDefaultLabState(slide.anim, currentBeatIdx)
            : undefined;
        return (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-3">
              {revealedBlocks.map((block) => (
                <SlideBlockCard
                  key={block.id}
                  block={block}
                  focused={isBlockFocused(block, currentBeat, currentBeatIdx)}
                  guideStyle={guideStyle}
                  tokens={tokens}
                />
              ))}
            </div>
            <div>
              {slide.anim && effectiveLab ? (
                <LiveLabPanel
                  anim={slide.anim}
                  labState={effectiveLab}
                  onPatchLabState={onPatchLabState}
                  tokens={tokens}
                />
              ) : (
                <div
                  className="rounded-md p-4 text-xs"
                  style={{
                    backgroundColor: tokens.bgSub,
                    border: `1px dashed ${tokens.border}`,
                    color: tokens.muted,
                  }}
                >
                  暂无互动实验配置
                </div>
              )}
            </div>
          </div>
        );
      }

      case 'derivation_chain': {
        return (
          <div className="space-y-2.5">
            {revealedBlocks.map((block, idx) => {
              const focused = isBlockFocused(block, currentBeat, currentBeatIdx);
              const style = getFocusCardStyle(
                focused,
                guideStyle,
                tokens,
                tokens.card,
                tokens.line,
              );
              return (
                <div
                  key={block.id}
                  data-block-id={block.id}
                  data-block-revealed="true"
                  data-block-focused={focused ? 'true' : 'false'}
                  className="flex flex-col gap-2 rounded-md p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  style={style}
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                      style={{ backgroundColor: tokens.accentSoft, color: tokens.accent }}
                    >
                      {idx + 1}
                    </span>
                    <div className="text-[15px] font-medium">
                      <TexText src={block.bodyLatex} />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    {(block.noteLatex || block.label) && (
                      <span
                        className="rounded-pill px-2.5 py-1 text-xs font-semibold"
                        style={{ backgroundColor: tokens.bgSub, color: tokens.muted }}
                      >
                        <TexText src={block.noteLatex ?? block.label ?? ''} />
                      </span>
                    )}
                    <GuideIndicator focused={focused} guideStyle={guideStyle} tokens={tokens} />
                  </div>
                </div>
              );
            })}
          </div>
        );
      }

      case 'misconception_duel': {
        return (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {revealedBlocks.map((block) => {
              const isWrong =
                block.tone === 'red' ||
                (block.label ? block.label.includes('误') || block.label.includes('错') : false);
              const isRight =
                block.tone === 'green' ||
                (block.label ? block.label.includes('正') || block.label.includes('解') : false);
              const badge = isWrong ? '✗ 常见误区' : isRight ? '✓ 正确正解' : '⚖️ 辨析总结';
              const isFullSpan = !isWrong && !isRight;
              return (
                <SlideBlockCard
                  key={block.id}
                  block={block}
                  focused={isBlockFocused(block, currentBeat, currentBeatIdx)}
                  guideStyle={guideStyle}
                  tokens={tokens}
                  customBadge={badge}
                  className={isFullSpan ? 'md:col-span-2' : ''}
                />
              );
            })}
          </div>
        );
      }

      case 'problem_3color': {
        const stemBlock = revealedBlocks[0];
        const gridBlocks = revealedBlocks.slice(1);
        const lightsOn = currentBeatIdx > 0 || slide.beats.length <= 1;
        const stemSegments = stemBlock
          ? lightsOn
            ? splitTextWithMarks(stemBlock.bodyLatex, stemBlock.marks)
            : [{ text: stemBlock.bodyLatex }]
          : [];

        return (
          <div className="space-y-3">
            {stemBlock && (
              <div
                data-block-id={stemBlock.id}
                data-block-revealed="true"
                data-block-focused={
                  isBlockFocused(stemBlock, currentBeat, currentBeatIdx) ? 'true' : 'false'
                }
                className="rounded-md p-4"
                style={getFocusCardStyle(
                  isBlockFocused(stemBlock, currentBeat, currentBeatIdx),
                  guideStyle,
                  tokens,
                  tokens.card,
                  tokens.border,
                )}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold" style={{ color: tokens.accent }}>
                      {stemBlock.label ?? '原题审题干'}
                    </span>
                    {lightsOn && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {T6_LEGEND.map((item) => (
                          <span
                            key={item.kind}
                            className="rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
                            style={getMarkStyle(item.kind, tokens)}
                          >
                            {item.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <GuideIndicator
                    focused={isBlockFocused(stemBlock, currentBeat, currentBeatIdx)}
                    guideStyle={guideStyle}
                    tokens={tokens}
                  />
                </div>
                <div className="text-[15px] leading-relaxed">
                  {stemSegments.map((seg, i) =>
                    seg.kind ? (
                      <mark
                        key={i}
                        data-mark-kind={seg.kind}
                        className="rounded px-1 py-0.5 font-semibold"
                        style={getMarkStyle(seg.kind, tokens)}
                      >
                        <TexText src={seg.text} />
                      </mark>
                    ) : (
                      <TexText key={i} src={seg.text} />
                    ),
                  )}
                </div>
              </div>
            )}

            {gridBlocks.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {gridBlocks.map((block) => (
                  <SlideBlockCard
                    key={block.id}
                    block={block}
                    focused={isBlockFocused(block, currentBeat, currentBeatIdx)}
                    guideStyle={guideStyle}
                    tokens={tokens}
                  />
                ))}
              </div>
            )}
          </div>
        );
      }

      case 'active_checkpoint': {
        const cp = slide.checkpoint;
        const answered = Boolean(selectedLabel);
        const isCorrect = answered && cp ? selectedLabel === cp.correctLabel : false;

        return (
          <div className="space-y-3">
            {revealedBlocks.map((block) => (
              <SlideBlockCard
                key={block.id}
                block={block}
                focused={isBlockFocused(block, currentBeat, currentBeatIdx)}
                guideStyle={guideStyle}
                tokens={tokens}
              />
            ))}
            {cp && (
              <div
                data-testid="active-checkpoint-panel"
                className="rounded-md p-4"
                style={{
                  backgroundColor: tokens.card,
                  border: `1.5px solid ${tokens.border}`,
                }}
              >
                <div className="mb-2 text-xs font-bold" style={{ color: tokens.accent }}>
                  ⚡ 随堂预测秒测
                </div>
                <div className="mb-3 text-[15px] font-semibold leading-relaxed">
                  <TexText src={cp.stemLatex} />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {cp.options.map((opt) => {
                    const isPicked = selectedLabel === opt.label;
                    const isAns = opt.label === cp.correctLabel;
                    let optBg: string = tokens.bgSub;
                    let optBorder: string = tokens.line;
                    if (answered) {
                      if (isAns) {
                        optBg = tokens.okSoft;
                        optBorder = tokens.ok;
                      } else if (isPicked) {
                        optBg = tokens.warnSoft;
                        optBorder = tokens.warn;
                      }
                    }
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        data-checkpoint-option={opt.label}
                        onClick={() => onSelectCheckpoint(opt.label)}
                        className="min-h-touch flex items-center gap-2.5 rounded-md px-3.5 py-2.5 text-left text-sm transition-all"
                        style={{
                          backgroundColor: optBg,
                          border: `1.5px solid ${optBorder}`,
                          color: tokens.ink,
                        }}
                      >
                        <span
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                          style={{
                            backgroundColor: tokens.card,
                            border: `1px solid ${optBorder}`,
                            color: tokens.ink,
                          }}
                        >
                          {opt.label}
                        </span>
                        <span className="flex-1">
                          <TexText src={opt.contentLatex} />
                        </span>
                      </button>
                    );
                  })}
                </div>
                {answered && (
                  <div
                    data-testid="checkpoint-feedback"
                    className="mt-3 rounded-md p-3 text-sm"
                    style={{
                      backgroundColor: isCorrect ? tokens.okSoft : tokens.warnSoft,
                      border: `1.5px solid ${isCorrect ? tokens.ok : tokens.warn}`,
                      color: tokens.ink,
                    }}
                  >
                    <div
                      className="mb-1 text-xs font-bold"
                      style={{ color: isCorrect ? tokens.ok : tokens.warn }}
                    >
                      {isCorrect
                        ? '✓ 回答正确！'
                        : `✗ 再想一想（正确答案：${cp.correctLabel}）`}
                    </div>
                    <TexText src={cp.explanationLatex} />
                  </div>
                )}
              </div>
            )}
          </div>
        );
      }

      case 'four_quadrant_summary': {
        const defaultTones: SlideBlockDto['tone'][] = ['primary', 'red', 'green', 'orange'];
        return (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {revealedBlocks.map((block, idx) => {
              const effectiveBlock: SlideBlockDto = block.tone
                ? block
                : { ...block, tone: defaultTones[idx % 4] };
              return (
                <SlideBlockCard
                  key={block.id}
                  block={effectiveBlock}
                  focused={isBlockFocused(block, currentBeat, currentBeatIdx)}
                  guideStyle={guideStyle}
                  tokens={tokens}
                  customBadge={T8_QUADRANT_TITLES[idx] ?? `象限 ${idx + 1}`}
                />
              );
            })}
          </div>
        );
      }

      default: {
        throw new Error(`未知母版类型: ${String((slide as { template?: unknown }).template)}`);
      }
    }
  };

  return (
    <section
      data-testid="lesson-slide-stage"
      data-skin={skin}
      data-template={slide.template}
      className="rounded-lg p-4 md:p-5"
      style={{
        ...cssVars,
        backgroundColor: tokens.bg,
        color: tokens.ink,
        border: `1.5px solid ${tokens.border}`,
      }}
    >
      <div
        className="mb-3.5 flex flex-wrap items-start justify-between gap-2 border-b pb-3"
        style={{ borderColor: tokens.line }}
      >
        <div>
          <span
            className="mb-1.5 inline-flex items-center rounded-pill px-2.5 py-0.5 text-[11px] font-bold"
            style={{ backgroundColor: tokens.accentSoft, color: tokens.accent }}
          >
            {SLIDE_TEMPLATE_LABELS[slide.template]}
          </span>
          <h3 className="text-base font-bold md:text-lg" style={{ color: tokens.ink }}>
            <TexText src={slide.title} />
          </h3>
          {slide.subtitle && (
            <p className="mt-0.5 text-xs md:text-sm" style={{ color: tokens.muted }}>
              <TexText src={slide.subtitle} />
            </p>
          )}
        </div>
        <span
          className="rounded-pill px-2.5 py-0.5 text-[11px] font-semibold"
          style={{ backgroundColor: tokens.bgSub, color: tokens.muted }}
        >
          {SLIDE_SKIN_LABELS[skin]}
        </span>
      </div>

      {renderTemplateBody()}
    </section>
  );
}

function BoardStage({
  slide,
  currentBeatIdx,
}: {
  slide: UnifiedLessonSlideDto;
  currentBeatIdx: number;
}) {
  const board = slideSkins.board;
  const visibleBeats = slide.beats.slice(0, currentBeatIdx + 1);

  return (
    <section
      data-testid="lesson-board-stage"
      className="rounded-lg p-4 md:p-5"
      style={{
        backgroundColor: board.bg,
        color: board.ink,
        border: `1.5px solid ${board.border}`,
        backgroundImage: `radial-gradient(${board.gridDot} 1.15px, transparent 1.15px)`,
        backgroundSize: '18px 18px',
      }}
    >
      <div
        className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b pb-2.5"
        style={{ borderColor: board.gridDot }}
      >
        <div className="flex items-center gap-2">
          <span className="text-base font-bold tracking-wide" style={{ color: board.ink }}>
            ✍️ {slide.boardColumnTitle}
          </span>
        </div>
        <span
          className="rounded-pill px-2.5 py-0.5 text-[11px] font-semibold"
          style={{
            backgroundColor: board.card,
            color: board.muted,
            border: `1px solid ${board.gridDot}`,
          }}
        >
          AI 演算白板 · 已写 {visibleBeats.length}/{slide.beats.length} 拍
        </span>
      </div>

      <div className="space-y-3">
        {visibleBeats.map((beat, idx) => {
          const isActive = idx === currentBeatIdx;
          const card = beat.boardCard;
          const circleRes = splitCircleSnippet(card.bodyLatex, card.circleSnippet);

          return (
            <div
              key={`${beat.seq}-${card.id}`}
              data-board-card-id={card.id}
              data-board-active={isActive ? 'true' : 'false'}
              className="rounded-md p-3.5 transition-all"
              style={{
                backgroundColor: isActive ? board.activeBg : board.card,
                border: isActive ? `2px solid ${board.border}` : `1.5px solid ${board.gridDot}`,
                color: board.ink,
              }}
            >
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="rounded px-1.5 py-0.5 text-[10.5px] font-bold"
                    style={{
                      backgroundColor: board.bg,
                      color: board.muted,
                      border: `1px solid ${board.gridDot}`,
                    }}
                  >
                    {BOARD_KIND_LABELS[card.kind]}
                  </span>
                  <span className="text-xs font-bold" style={{ color: board.ink }}>
                    {card.label}
                  </span>
                </div>
                {isActive && (
                  <span
                    className="inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: board.circleSoft,
                      color: board.circle,
                      border: `1px solid ${board.circle}`,
                    }}
                  >
                    ✍️ 正在板书
                  </span>
                )}
              </div>

              <div className="text-[14.5px] leading-relaxed">
                {circleRes?.mode === 'inline' ? (
                  <>
                    {circleRes.before && <TexText src={circleRes.before} />}
                    <span
                      data-board-circle="true"
                      className="mx-0.5 inline-block rounded-full px-2 py-0.5 font-bold"
                      style={{
                        border: `2px solid ${board.circle}`,
                        backgroundColor: board.circleSoft,
                        color: board.circle,
                      }}
                    >
                      <TexText src={circleRes.match} />
                    </span>
                    {circleRes.after && <TexText src={circleRes.after} />}
                  </>
                ) : (
                  <TexText src={card.bodyLatex} />
                )}
              </div>

              {circleRes?.mode === 'callout' && (
                <div
                  data-board-circle="true"
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
                  style={{
                    border: `2px solid ${board.circle}`,
                    backgroundColor: board.circleSoft,
                    color: board.circle,
                  }}
                >
                  <span>⭕ 重点圈记：</span>
                  <TexText src={circleRes.snippet} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function DualModeLessonPlayerInner({
  script,
  viewMode,
  onViewModeChange,
  viewPolicy = 'student_free',
  initialSkin,
  onSkinChange,
  activeSlideSeq,
  activeBeatSeq,
  externalSlideSeq,
  externalBeatSeq,
  onStepChange,
  lockNavigation = false,
  onSelectPrereq,
  onAskAi,
  compact = false,
  className = '',
}: DualModeLessonPlayerProps) {
  const slides = Array.isArray(script?.slides) ? script.slides : [];
  const isFollowTeacher = viewPolicy === 'follow_teacher';

  const ctrlSlideSeq = externalSlideSeq ?? activeSlideSeq;
  const ctrlBeatSeq = externalBeatSeq ?? activeBeatSeq;

  const initialPos = resolveInitialIndices(slides, ctrlSlideSeq, ctrlBeatSeq);
  const [slideIdx, setSlideIdx] = useState(initialPos.slideIdx);
  const [beatIdx, setBeatIdx] = useState(initialPos.beatIdx);
  const [internalMode, setInternalMode] = useState<DualViewMode>(viewMode ?? 'split');
  const [skin, setSkin] = useState<SlideSkin>(initialSkin ?? script?.defaultSkin ?? 'academic');
  const [isPlaying, setIsPlaying] = useState(false);

  // 提升至播放器顶层的互动状态：确保切白板/分屏/PPT 之间来回切换时 100% 无损保活
  const [checkpointBySlide, setCheckpointBySlide] = useState<Record<string, string>>({});
  const [labStateBySlide, setLabStateBySlide] = useState<Record<string, SlideLabState>>({});

  // 同步外部受控模式（尤其 follow_teacher 场景）
  useEffect(() => {
    if (viewMode !== undefined) setInternalMode(viewMode);
  }, [viewMode]);

  // 同步外部皮肤初值
  useEffect(() => {
    setSkin(initialSkin ?? script?.defaultSkin ?? 'academic');
  }, [initialSkin, script?.defaultSkin]);

  // 同步外部受控页码与拍序 (externalSlideSeq / externalBeatSeq / activeSlideSeq / activeBeatSeq)
  // 且当从自由模式切换至 follow_teacher 而外部尚未指定页/拍时，自动归位第 1 页第 1 拍防学生滞留其他页
  const prevViewPolicyRef = useRef<ClassroomViewPolicy>(viewPolicy);
  useEffect(() => {
    const enteredFollow =
      prevViewPolicyRef.current !== 'follow_teacher' && viewPolicy === 'follow_teacher';
    prevViewPolicyRef.current = viewPolicy;

    if (ctrlSlideSeq === undefined && ctrlBeatSeq === undefined) {
      if (enteredFollow) {
        setIsPlaying(false);
        setSlideIdx(0);
        setBeatIdx(0);
      }
      return;
    }
    const next = resolveInitialIndices(slides, ctrlSlideSeq, ctrlBeatSeq);
    if (ctrlSlideSeq !== undefined || enteredFollow) setSlideIdx(next.slideIdx);
    if (ctrlBeatSeq !== undefined) setBeatIdx(next.beatIdx);
    else if (ctrlSlideSeq !== undefined || enteredFollow) setBeatIdx(0);
  }, [viewPolicy, slides, ctrlSlideSeq, ctrlBeatSeq]);

  // 开启翻页锁定时立即终止自动连播
  useEffect(() => {
    if (lockNavigation) setIsPlaying(false);
  }, [lockNavigation]);

  const effectiveMode: DualViewMode =
    isFollowTeacher && viewMode !== undefined ? viewMode : internalMode;

  const safeSlideIdx = Math.max(0, Math.min(slideIdx, Math.max(0, slides.length - 1)));
  const currentSlide = slides[safeSlideIdx];
  const currentBeats = Array.isArray(currentSlide?.beats) ? currentSlide.beats : [];
  const safeBeatIdx = Math.max(0, Math.min(beatIdx, Math.max(0, currentBeats.length - 1)));
  const currentBeat = currentBeats[safeBeatIdx];

  const jumpTo = (nextSlideIdx: number, nextBeatIdx: number) => {
    if (lockNavigation) return;
    setSlideIdx(nextSlideIdx);
    setBeatIdx(nextBeatIdx);
    const targetSlide = slides[nextSlideIdx];
    const targetBeat = targetSlide?.beats?.[nextBeatIdx];
    if (targetSlide && targetBeat) {
      onStepChange?.(targetSlide.seq, targetBeat.seq);
    }
  };

  const handleStepBack = () => {
    if (lockNavigation) return;
    const prev = computeStepBack(slides, safeSlideIdx, safeBeatIdx);
    if (prev) jumpTo(prev.slideIdx, prev.beatIdx);
  };

  const handleStepForward = () => {
    if (lockNavigation) return;
    const next = computeStepForward(slides, safeSlideIdx, safeBeatIdx);
    if (next) jumpTo(next.slideIdx, next.beatIdx);
  };

  useEffect(() => {
    if (!isPlaying || lockNavigation) return;
    const timer = setInterval(() => {
      const next = computeStepForward(slides, safeSlideIdx, safeBeatIdx);
      if (!next) {
        setIsPlaying(false);
        return;
      }
      setSlideIdx(next.slideIdx);
      setBeatIdx(next.beatIdx);
      const targetSlide = slides[next.slideIdx];
      const targetBeat = targetSlide?.beats?.[next.beatIdx];
      if (targetSlide && targetBeat) {
        onStepChange?.(targetSlide.seq, targetBeat.seq);
      }
    }, 3500);
    return () => clearInterval(timer);
  }, [isPlaying, lockNavigation, slides, safeSlideIdx, safeBeatIdx, onStepChange]);

  const rawCanBack = computeStepBack(slides, safeSlideIdx, safeBeatIdx) !== null;
  const rawCanForward = computeStepForward(slides, safeSlideIdx, safeBeatIdx) !== null;
  const canBack = !lockNavigation && rawCanBack;
  const canForward = !lockNavigation && rawCanForward;

  const handleModeClick = (mode: DualViewMode) => {
    if (isFollowTeacher) return;
    setInternalMode(mode);
    onViewModeChange?.(mode);
  };

  const handleSkinClick = (nextSkin: SlideSkin) => {
    setSkin(nextSkin);
    onSkinChange?.(nextSkin);
  };

  if (!currentSlide) {
    return (
      <div
        data-testid="dual-mode-lesson-player"
        className={`rounded-lg border border-line bg-card p-6 text-center text-sm text-ink-2 ${className}`}
      >
        暂无可播放的课程剧本页面
      </div>
    );
  }

  const scriptKey = `${script.kpCode ?? ''}:${script.questionId ?? ''}:${script.title}`;
  const slideStateKey = `${scriptKey}:${currentSlide.seq}`;
  const savedSlideLab = labStateBySlide[slideStateKey];
  const activeSlideLab =
    currentSlide.anim != null
      ? savedSlideLab &&
        savedSlideLab.syncedBeatIdx === safeBeatIdx &&
        savedSlideLab.syncedTemplateId === currentSlide.anim.templateId
        ? savedSlideLab
        : buildDefaultLabState(currentSlide.anim, safeBeatIdx)
      : undefined;

  const handlePatchCurrentLab = (patch: Partial<SlideLabState>) => {
    if (!currentSlide.anim) return;
    setLabStateBySlide((prev) => {
      const existing = prev[slideStateKey];
      const base =
        existing &&
        existing.syncedBeatIdx === safeBeatIdx &&
        existing.syncedTemplateId === currentSlide.anim!.templateId
          ? existing
          : buildDefaultLabState(currentSlide.anim!, safeBeatIdx);
      return {
        ...prev,
        [slideStateKey]: {
          ...base,
          ...patch,
          syncedTemplateId: currentSlide.anim!.templateId,
          syncedBeatIdx: safeBeatIdx,
        },
      };
    });
  };

  return (
    <div
      data-testid="dual-mode-lesson-player"
      data-view-mode={effectiveMode}
      data-view-policy={viewPolicy}
      data-lock-navigation={lockNavigation ? 'true' : 'false'}
      className={`flex flex-col gap-3 rounded-lg border border-line bg-bg text-ink shadow-card ${
        compact ? 'p-3' : 'p-4 md:p-5'
      } ${className}`}
    >
      {/* 一、顶栏控制区 */}
      <header className="flex flex-col gap-3 rounded-lg border border-line bg-card p-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-bold text-ink md:text-lg">{script.title}</h2>
          <div className="flex flex-wrap items-center gap-1" role="navigation" aria-label="页码导航">
            {slides.map((s, idx) => {
              const active = idx === safeSlideIdx;
              return (
                <button
                  key={s.seq}
                  type="button"
                  disabled={lockNavigation}
                  onClick={() => {
                    if (lockNavigation) return;
                    setIsPlaying(false);
                    jumpTo(idx, 0);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-touch rounded-pill px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-primary text-card shadow-btn-sm'
                      : lockNavigation
                        ? 'cursor-not-allowed border border-line bg-bg text-ink-3'
                        : 'border border-line bg-bg text-ink-2 hover:text-ink'
                  }`}
                >
                  第 {idx + 1} 页
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lockNavigation && (
            <span
              data-testid="lock-navigation-badge"
              className="inline-flex items-center rounded-pill border border-orange bg-orange-soft px-3 py-1 text-xs font-bold text-orange"
            >
              🔒 跟随老师翻页中
            </span>
          )}

          {isFollowTeacher && (
            <span
              data-testid="follow-teacher-badge"
              className="inline-flex items-center rounded-pill border border-orange bg-orange-soft px-3 py-1 text-xs font-bold text-orange"
            >
              🔒 跟随老师画面中
            </span>
          )}

          {/* 双模视图切换器 */}
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-md border border-line bg-bg p-1"
            role="group"
            aria-label="双模视图切换"
          >
            {VIEW_MODE_OPTIONS.map((opt) => {
              const active = effectiveMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={isFollowTeacher}
                  aria-pressed={active}
                  data-view-btn={opt.value}
                  onClick={() => handleModeClick(opt.value)}
                  className={`min-h-touch rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active ? 'bg-primary text-card shadow-btn-sm' : 'text-ink-2 hover:text-ink'
                  } ${isFollowTeacher ? 'cursor-not-allowed' : ''}`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* 三套皮肤自选器 */}
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-md border border-line bg-bg p-1"
            role="group"
            aria-label="幻灯片皮肤切换"
          >
            {SKIN_OPTIONS.map((s) => {
              const active = skin === s;
              const sTokens = slideSkins[s];
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={active}
                  data-skin-btn={s}
                  onClick={() => handleSkinClick(s)}
                  className={`min-h-touch inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    active ? 'bg-card text-ink shadow-tab' : 'text-ink-2 hover:text-ink'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="inline-block h-3 w-3 rounded-full border"
                    style={{
                      backgroundColor: sTokens.bg,
                      borderColor: sTokens.accent,
                    }}
                  />
                  <span>{SLIDE_SKIN_LABELS[s]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* 二、主舞台（PPT / 分屏 / AI 演算白板同源共享同一页与同一拍，局部错误边界护航） */}
      <LessonStageErrorBoundary resetKey={`${currentSlide.seq}-${safeBeatIdx}-${effectiveMode}`}>
        <main
          className={
            effectiveMode === 'split'
              ? 'grid grid-cols-1 items-start gap-4 lg:grid-cols-2'
              : 'grid grid-cols-1 gap-4'
          }
        >
          {(effectiveMode === 'ppt' || effectiveMode === 'split') && (
            <SlideStage
              slide={currentSlide}
              skin={skin}
              currentBeatIdx={safeBeatIdx}
              selectedCheckpointLabel={checkpointBySlide[slideStateKey]}
              onSelectCheckpoint={(lbl) =>
                setCheckpointBySlide((prev) => ({ ...prev, [slideStateKey]: lbl }))
              }
              labState={activeSlideLab}
              onPatchLabState={handlePatchCurrentLab}
              onSelectPrereq={onSelectPrereq}
            />
          )}
          {(effectiveMode === 'board' || effectiveMode === 'split') && (
            <BoardStage slide={currentSlide} currentBeatIdx={safeBeatIdx} />
          )}
        </main>
      </LessonStageErrorBoundary>

      {/* 三、底部共享语音时间轴与交互栏 */}
      <footer className="flex flex-col gap-3 rounded-lg border border-line bg-card p-3 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-ink-2">
            <span className="rounded-pill bg-primary-soft px-2 py-0.5 text-primary">
              🎙 同步旁白
            </span>
            <span data-testid="timeline-progress">
              节拍 {currentBeats.length > 0 ? safeBeatIdx + 1 : 0} / {currentBeats.length} · 第{' '}
              {safeSlideIdx + 1} / {slides.length} 页
            </span>
          </div>
          <div data-testid="lesson-narration" className="text-sm leading-relaxed text-ink">
            {currentBeat?.narration ? <TexText src={currentBeat.narration} /> : '当前页暂无旁白'}
          </div>
          {currentBeats.length > 0 && (
            <div className="flex gap-1" aria-hidden="true">
              {currentBeats.map((b, idx) => (
                <span
                  key={b.seq}
                  className={`h-1.5 flex-1 rounded-pill ${
                    idx <= safeBeatIdx ? 'bg-primary' : 'bg-line'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canBack}
            onClick={() => {
              setIsPlaying(false);
              handleStepBack();
            }}
            className={`min-h-touch rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors ${
              canBack
                ? 'border-line bg-card text-ink hover:border-ink-3'
                : 'cursor-not-allowed border-line bg-bg text-ink-3'
            }`}
          >
            ← 上一拍
          </button>

          <button
            type="button"
            disabled={lockNavigation || (!canForward && !isPlaying)}
            onClick={() => {
              if (lockNavigation) return;
              setIsPlaying((p) => !p);
            }}
            className={`min-h-touch rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors ${
              lockNavigation
                ? 'cursor-not-allowed border-line bg-bg text-ink-3'
                : isPlaying
                  ? 'border-orange bg-orange-soft text-orange'
                  : canForward
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'cursor-not-allowed border-line bg-bg text-ink-3'
            }`}
          >
            {isPlaying ? '⏸ 暂停' : '▶ 自动连播'}
          </button>

          <button
            type="button"
            disabled={!canForward}
            onClick={() => {
              setIsPlaying(false);
              handleStepForward();
            }}
            className={`min-h-touch rounded-md px-3.5 py-2 text-xs font-semibold transition-colors ${
              canForward
                ? 'bg-primary text-card shadow-btn-sm hover:bg-primary-deep'
                : 'cursor-not-allowed bg-bg text-ink-3'
            }`}
          >
            下一拍 →
          </button>

          {onAskAi && (
            <button
              type="button"
              data-testid="ask-ai-button"
              onClick={() =>
                onAskAi({
                  slideSeq: currentSlide.seq,
                  beatSeq: currentBeat?.seq ?? 0,
                  slideTitle: currentSlide.title,
                  narration: currentBeat?.narration ?? '',
                })
              }
              className="min-h-touch rounded-md bg-violet px-3.5 py-2 text-xs font-semibold text-card shadow-btn-sm transition-opacity hover:bg-violet"
            >
              ✋ 举手问小启
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

export function DualModeLessonPlayer(props: DualModeLessonPlayerProps) {
  const resetKey = `${props.script?.title ?? ''}-${props.externalSlideSeq ?? props.activeSlideSeq ?? 0}`;
  return (
    <LessonStageErrorBoundary resetKey={resetKey}>
      <DualModeLessonPlayerInner {...props} />
    </LessonStageErrorBoundary>
  );
}
