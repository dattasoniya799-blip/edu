import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import {
  slideSkins,
  type BoardBeatCardDto,
  type ClassroomViewPolicy,
  type DualViewMode,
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

export interface DualModeLessonPlayerProps {
  script: UnifiedLessonScriptDto;
  viewMode?: DualViewMode;
  onViewModeChange?: (mode: DualViewMode) => void;
  viewPolicy?: ClassroomViewPolicy;
  initialSkin?: SlideSkin;
  onSkinChange?: (skin: SlideSkin) => void;
  activeSlideSeq?: number;
  activeBeatSeq?: number;
  onStepChange?: (slideSeq: number, beatSeq: number) => void;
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
    // 若匹配片段恰好落在 $...$ 数学公式内部，自动向外扩展至完整定界符，避免破坏 KaTeX 渲染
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
  return { mode: 'callout', snippet: trimmed };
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
  // laser (default)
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

function parseStepNumber(val: string | number | undefined, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const m = /-?\d+(\.\d+)?/.exec(val);
    if (m) return Number(m[0]);
  }
  return fallback;
}

function parseMathParams(
  baseParams: Record<string, unknown> | undefined,
  stepVal: string | number | undefined,
): { a: number; h: number; k: number } {
  const initA = typeof baseParams?.a === 'number' ? baseParams.a : 1;
  const initH = typeof baseParams?.h === 'number' ? baseParams.h : 0;
  const initK = typeof baseParams?.k === 'number' ? baseParams.k : 0;
  let a = initA;
  let h = initH;
  let k = initK;
  if (typeof stepVal === 'string') {
    const ma = /a\s*=\s*(-?\d+(?:\.\d+)?)/.exec(stepVal);
    const mh = /h\s*=\s*(-?\d+(?:\.\d+)?)/.exec(stepVal);
    const mk = /k\s*=\s*(-?\d+(?:\.\d+)?)/.exec(stepVal);
    if (ma) a = Number(ma[1]);
    if (mh) h = Number(mh[1]);
    if (mk) k = Number(mk[1]);
    if (!ma && !mh && !mk) {
      const n = Number(stepVal);
      if (Number.isFinite(n)) h = n;
    }
  } else if (typeof stepVal === 'number' && Number.isFinite(stepVal)) {
    // 随节拍平滑演示参数变化
    h = Math.max(-3, Math.min(3, stepVal - 1));
  }
  return { a, h, k };
}

function LiveLabPanel({
  anim,
  slideSeq,
  currentBeatIdx,
  tokens,
}: {
  anim: NonNullable<UnifiedLessonSlideDto['anim']>;
  slideSeq: number;
  currentBeatIdx: number;
  tokens: SkinTokens;
}) {
  const clipId = useId();
  const tid = anim.templateId.toLowerCase();
  const stepVal = anim.stepByBeat?.[currentBeatIdx];

  const isMathPlot =
    tid.includes('math') || tid.includes('plot') || tid.includes('func') || tid.includes('parabola');
  const isBuoyancy =
    tid.includes('buoyancy') || tid.includes('archimedes') || tid.includes('phys');

  const derivedMath = useMemo(
    () => parseMathParams(anim.params, stepVal),
    [anim.params, stepVal],
  );
  const derivedDepth = useMemo(() => {
    const base = typeof anim.params?.h === 'number' ? anim.params.h : 2;
    return Math.max(0, Math.min(10, parseStepNumber(stepVal, base)));
  }, [anim.params, stepVal]);
  const totalGenericSteps = Math.max(3, anim.stepByBeat?.length ?? 4);
  const derivedGenericIdx = Math.max(
    0,
    Math.min(totalGenericSteps - 1, currentBeatIdx),
  );

  const [mathParams, setMathParams] = useState(derivedMath);
  const [depth, setDepth] = useState(derivedDepth);
  const [genericStep, setGenericStep] = useState(derivedGenericIdx);

  useEffect(() => {
    setMathParams(derivedMath);
  }, [slideSeq, currentBeatIdx, derivedMath]);

  useEffect(() => {
    setDepth(derivedDepth);
  }, [slideSeq, currentBeatIdx, derivedDepth]);

  useEffect(() => {
    setGenericStep(derivedGenericIdx);
  }, [slideSeq, currentBeatIdx, derivedGenericIdx]);

  if (isMathPlot) {
    const { a, h, k } = mathParams;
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
        className="rounded-md p-3.5"
        style={{
          backgroundColor: tokens.card,
          border: `1.5px solid ${tokens.border}`,
        }}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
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
            <polyline
              fill="none"
              stroke={tokens.accent}
              strokeWidth={2.5}
              points={pts.join(' ')}
            />
            <circle cx={vx} cy={vy} r={4.5} fill={tokens.warn} />
            <text
              x={Math.min(250, Math.max(12, vx + 7))}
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
              onChange={(e) => setMathParams((p) => ({ ...p, a: Number(e.target.value) }))}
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
              onChange={(e) => setMathParams((p) => ({ ...p, h: Number(e.target.value) }))}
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
              onChange={(e) => setMathParams((p) => ({ ...p, k: Number(e.target.value) }))}
              className="min-h-touch w-full cursor-pointer"
            />
          </label>
        </div>
      </div>
    );
  }

  if (isBuoyancy) {
    const objectHeight = 5;
    const maxF = 10;
    const currentF = Math.min(depth / objectHeight, 1) * maxF;
    const waterTopY = 82;
    const blockHeightPx = 46;
    const submergedRatio = Math.min(depth / objectHeight, 1);
    const blockBottomY = waterTopY + (depth / 10) * 86;
    const blockTopY = blockBottomY - blockHeightPx;
    const fArrowLen = Math.max(8, (currentF / maxF) * 44);
    const gArrowLen = 48;

    const plotX = (hVal: number) => 28 + (hVal / 10) * 136;
    const plotY = (fVal: number) => 152 - (fVal / 12) * 116;

    return (
      <div
        data-testid="live-lab-panel"
        data-template-id={anim.templateId}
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
            h = {depth.toFixed(1)} cm · F浮 = {currentF.toFixed(1)} N
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <svg
            viewBox="0 0 160 190"
            className="w-full rounded"
            style={{ backgroundColor: tokens.bgSub, border: `1px solid ${tokens.line}` }}
            role="img"
            aria-label="浸深实验杯"
          >
            <rect
              x="30"
              y={waterTopY}
              width="100"
              height="92"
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
              points="30,36 30,174 130,174 130,36"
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
            <line x1="80" y1="12" x2="80" y2={blockTopY} stroke={tokens.muted} strokeWidth={1.5} />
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
                <text x="42" y={Math.max(24, blockTopY + 14 - fArrowLen)} fontSize="10" fill={tokens.ok} fontWeight="bold">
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
            <text x="12" y="24" fontSize="10" fill={tokens.muted}>
              浸没 {Math.round(submergedRatio * 100)}%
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
            <text x="152" y="168" fontSize="10" fill={tokens.muted}>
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
            <text x="38" y="180" fontSize="10" fill={tokens.muted}>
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
            onChange={(e) => setDepth(Number(e.target.value))}
            className="min-h-touch w-full cursor-pointer"
          />
        </label>
      </div>
    );
  }

  // 通用动态步骤矢量演示台
  const stages = anim.stepByBeat && anim.stepByBeat.length > 0
    ? anim.stepByBeat.map((s, idx) => `步骤 ${idx + 1}: ${String(s)}`)
    : ['初态观察', '建立关系', '定量推演', '结论验证'];

  return (
    <div
      data-testid="live-lab-panel"
      data-template-id={anim.templateId}
      className="rounded-md p-3.5"
      style={{
        backgroundColor: tokens.card,
        border: `1.5px solid ${tokens.border}`,
      }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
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
          onChange={(e) => setGenericStep(Number(e.target.value))}
          className="min-h-touch w-full cursor-pointer"
        />
      </label>
    </div>
  );
}

function SlideStage({
  slide,
  skin,
  currentBeatIdx,
  onSelectPrereq,
}: {
  slide: UnifiedLessonSlideDto;
  skin: SlideSkin;
  currentBeatIdx: number;
  onSelectPrereq?: DualModeLessonPlayerProps['onSelectPrereq'];
}) {
  const tokens = slideSkins[skin];
  const currentBeat = slide.beats[currentBeatIdx];
  const guideStyle: SlideGuideStyle = currentBeat?.guideStyle ?? 'laser';
  const revealedBlocks = slide.blocks.filter((b) => b.revealAtBeat <= currentBeatIdx);

  const [selectedBySlide, setSelectedBySlide] = useState<Record<number, string>>({});
  const selectedLabel = selectedBySlide[slide.seq];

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
                <div className="mb-1 text-[11px] font-bold uppercase tracking-wider" style={{ color: tokens.accent }}>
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
              {slide.anim ? (
                <LiveLabPanel
                  anim={slide.anim}
                  slideSeq={slide.seq}
                  currentBeatIdx={currentBeatIdx}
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
                        onClick={() =>
                          setSelectedBySlide((prev) => ({ ...prev, [slide.seq]: opt.label }))
                        }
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
      <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2 border-b pb-3" style={{ borderColor: tokens.line }}>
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
        <span className="rounded-pill px-2.5 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: tokens.bgSub, color: tokens.muted }}>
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
          style={{ backgroundColor: board.card, color: board.muted, border: `1px solid ${board.gridDot}` }}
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

export function DualModeLessonPlayer({
  script,
  viewMode,
  onViewModeChange,
  viewPolicy = 'student_free',
  initialSkin,
  onSkinChange,
  activeSlideSeq,
  activeBeatSeq,
  onStepChange,
  onSelectPrereq,
  onAskAi,
  compact = false,
  className = '',
}: DualModeLessonPlayerProps) {
  const slides = script.slides;
  const isFollowTeacher = viewPolicy === 'follow_teacher';

  const initialPos = resolveInitialIndices(slides, activeSlideSeq, activeBeatSeq);
  const [slideIdx, setSlideIdx] = useState(initialPos.slideIdx);
  const [beatIdx, setBeatIdx] = useState(initialPos.beatIdx);
  const [internalMode, setInternalMode] = useState<DualViewMode>(viewMode ?? 'split');
  const [skin, setSkin] = useState<SlideSkin>(initialSkin ?? script.defaultSkin ?? 'academic');
  const [isPlaying, setIsPlaying] = useState(false);

  // 同步外部受控模式（尤其 follow_teacher 场景）
  useEffect(() => {
    if (viewMode !== undefined) setInternalMode(viewMode);
  }, [viewMode]);

  // 同步外部皮肤初值
  useEffect(() => {
    setSkin(initialSkin ?? script.defaultSkin ?? 'academic');
  }, [initialSkin, script.defaultSkin]);

  // 同步外部 activeSlideSeq / activeBeatSeq
  useEffect(() => {
    const next = resolveInitialIndices(slides, activeSlideSeq, activeBeatSeq);
    if (activeSlideSeq !== undefined) setSlideIdx(next.slideIdx);
    if (activeBeatSeq !== undefined) setBeatIdx(next.beatIdx);
  }, [slides, activeSlideSeq, activeBeatSeq]);

  const effectiveMode: DualViewMode =
    isFollowTeacher && viewMode !== undefined ? viewMode : internalMode;

  const safeSlideIdx = Math.max(0, Math.min(slideIdx, Math.max(0, slides.length - 1)));
  const currentSlide = slides[safeSlideIdx];
  const currentBeats = currentSlide?.beats ?? [];
  const safeBeatIdx = Math.max(0, Math.min(beatIdx, Math.max(0, currentBeats.length - 1)));
  const currentBeat = currentBeats[safeBeatIdx];

  const jumpTo = (nextSlideIdx: number, nextBeatIdx: number) => {
    setSlideIdx(nextSlideIdx);
    setBeatIdx(nextBeatIdx);
    const targetSlide = slides[nextSlideIdx];
    const targetBeat = targetSlide?.beats[nextBeatIdx];
    if (targetSlide && targetBeat) {
      onStepChange?.(targetSlide.seq, targetBeat.seq);
    }
  };

  const handleStepBack = () => {
    const prev = computeStepBack(slides, safeSlideIdx, safeBeatIdx);
    if (prev) jumpTo(prev.slideIdx, prev.beatIdx);
  };

  const handleStepForward = () => {
    const next = computeStepForward(slides, safeSlideIdx, safeBeatIdx);
    if (next) jumpTo(next.slideIdx, next.beatIdx);
  };

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      const next = computeStepForward(slides, safeSlideIdx, safeBeatIdx);
      if (!next) {
        setIsPlaying(false);
        return;
      }
      setSlideIdx(next.slideIdx);
      setBeatIdx(next.beatIdx);
      const targetSlide = slides[next.slideIdx];
      const targetBeat = targetSlide?.beats[next.beatIdx];
      if (targetSlide && targetBeat) {
        onStepChange?.(targetSlide.seq, targetBeat.seq);
      }
    }, 3500);
    return () => clearInterval(timer);
  }, [isPlaying, slides, safeSlideIdx, safeBeatIdx, onStepChange]);

  const canBack = computeStepBack(slides, safeSlideIdx, safeBeatIdx) !== null;
  const canForward = computeStepForward(slides, safeSlideIdx, safeBeatIdx) !== null;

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

  return (
    <div
      data-testid="dual-mode-lesson-player"
      data-view-mode={effectiveMode}
      data-view-policy={viewPolicy}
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
                  onClick={() => {
                    setIsPlaying(false);
                    jumpTo(idx, 0);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-touch rounded-pill px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-primary text-card shadow-btn-sm'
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

      {/* 二、主舞台（PPT / 分屏 / AI 演算白板同源共享同一页与同一拍） */}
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
            onSelectPrereq={onSelectPrereq}
          />
        )}
        {(effectiveMode === 'board' || effectiveMode === 'split') && (
          <BoardStage slide={currentSlide} currentBeatIdx={safeBeatIdx} />
        )}
      </main>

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
          <p data-testid="lesson-narration" className="text-sm leading-relaxed text-ink">
            {currentBeat?.narration ?? '当前页暂无旁白'}
          </p>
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
            disabled={!canForward && !isPlaying}
            onClick={() => setIsPlaying((p) => !p)}
            className={`min-h-touch rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors ${
              isPlaying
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
