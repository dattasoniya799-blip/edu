/**
 * 嵌入 labs/anim-library 参数化交互动画舞台（同源 /anim/embed.html）
 * 支持切换坐标纸/黑板皮肤、示例预设、自定义参数重绘、postMessage 自动高度同步，
 * 以及 OpenMAIC v1.5 风格防溢出响应式缩放（自动/100%/85%/75%）与长画布底部滚动提示。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Tag } from '@jingyun/ui';
import { buildAnimEmbedUrl, type AnimTemplateMeta } from '../lib/animCatalog';

export type AnimZoomMode = 'auto' | '1' | '0.85' | '0.75';

export const ANIM_AUTO_SCALE_MIN_WIDTH = 560;
export const ANIM_MAX_VIEWPORT_HEIGHT = 680;

const MIN_SCALE = 0.75;
const MAX_SCALE = 1;
const MAX_NATURAL_HEIGHT = 1200;
const SCROLL_HINT_THRESHOLD_PX = 16;

const ZOOM_OPTIONS: { value: AnimZoomMode; label: string }[] = [
  { value: 'auto', label: '自动' },
  { value: '1', label: '100%' },
  { value: '0.85', label: '85%' },
  { value: '0.75', label: '75%' },
];

/**
 * 纯函数：计算动画舞台缩放比例（auto 模式下容器窄于 560px 时平滑缩放到 [0.75, 1]）
 */
export function computeAnimStageScale(containerWidth: number, zoomMode: AnimZoomMode): number {
  if (zoomMode !== 'auto') {
    const parsed = Number(zoomMode);
    if (!Number.isFinite(parsed)) return MAX_SCALE;
    return Math.max(MIN_SCALE, Math.min(MAX_SCALE, parsed));
  }
  if (containerWidth > 0 && containerWidth < ANIM_AUTO_SCALE_MIN_WIDTH) {
    const ratio = Number((containerWidth / ANIM_AUTO_SCALE_MIN_WIDTH).toFixed(3));
    return Math.max(MIN_SCALE, Math.min(MAX_SCALE, ratio));
  }
  return MAX_SCALE;
}

/**
 * 纯函数：判断当前是否需要展示「下方还有更多交互内容 ↓」浮层提示
 */
export function shouldShowScrollHint(params: {
  contentHeight: number;
  viewportHeight: number;
  scrollTop: number;
}): boolean {
  const { contentHeight, viewportHeight, scrollTop } = params;
  if (viewportHeight <= 0 || contentHeight <= viewportHeight + SCROLL_HINT_THRESHOLD_PX) {
    return false;
  }
  return scrollTop + viewportHeight < contentHeight - SCROLL_HINT_THRESHOLD_PX;
}

export interface AnimEmbedPlayerProps {
  template: AnimTemplateMeta;
  initialPreset?: number;
  customParams?: Record<string, unknown> | null;
  minHeight?: number;
  compact?: boolean;
}

export function AnimEmbedPlayer({
  template,
  initialPreset = 0,
  customParams = null,
  minHeight = 460,
  compact = false,
}: AnimEmbedPlayerProps) {
  const [skin, setSkin] = useState<'paper' | 'board'>('paper');
  const [zoomMode, setZoomMode] = useState<AnimZoomMode>('auto');
  const [presetIdx, setPresetIdx] = useState(initialPreset);
  const [naturalHeight, setNaturalHeight] = useState(minHeight);
  const [containerWidth, setContainerWidth] = useState(0);
  const [viewportClientHeight, setViewportClientHeight] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPresetIdx(initialPreset);
    setNaturalHeight(minHeight);
    setScrollTop(0);
    setEmbedError(null);
    viewportRef.current?.scrollTo?.({ top: 0 });
  }, [template.id, initialPreset, minHeight]);

  // 监听舞台容器宽度与可视高度（SSR/jsdom 安全降级）
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const syncMetrics = () => {
      setContainerWidth(el.clientWidth);
      setViewportClientHeight(el.clientHeight);
    };
    syncMetrics();
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setContainerWidth(entry.contentRect.width || el.clientWidth);
        setViewportClientHeight(entry.contentRect.height || el.clientHeight);
      } else {
        syncMetrics();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      const msg = ev.data as { type?: string; height?: number; error?: string | null } | null;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'jy:size' && typeof msg.height === 'number' && msg.height > 200) {
        setNaturalHeight(Math.max(minHeight, Math.min(MAX_NATURAL_HEIGHT, Math.ceil(msg.height) + 16)));
      } else if (msg.type === 'jy:shown') {
        setEmbedError(msg.error ?? null);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [minHeight]);

  const src = useMemo(
    () =>
      buildAnimEmbedUrl({
        templateId: template.id,
        preset: customParams ? undefined : presetIdx,
        params: customParams ?? undefined,
        skin,
        play: true,
      }),
    [template.id, presetIdx, customParams, skin],
  );

  const scale = computeAnimStageScale(containerWidth, zoomMode);
  const scaledHeight = Math.ceil(naturalHeight * scale);
  const visibleViewportHeight =
    viewportClientHeight > 0
      ? viewportClientHeight
      : Math.min(ANIM_MAX_VIEWPORT_HEIGHT, scaledHeight);
  const showScrollHint = shouldShowScrollHint({
    contentHeight: scaledHeight,
    viewportHeight: visibleViewportHeight,
    scrollTop,
  });

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-bg/60 px-4 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Tag tone="primary">{template.subject}</Tag>
          <Tag tone="gray">{template.module}</Tag>
          <span className="truncate text-[13.5px] font-bold text-ink">{template.title}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!customParams && template.examples.length > 1 && !compact && (
            <div className="flex flex-wrap items-center gap-1">
              {template.examples.map((ex, idx) => (
                <button
                  key={`${template.id}-ex-${idx}`}
                  type="button"
                  onClick={() => setPresetIdx(idx)}
                  className={`rounded-pill border px-2.5 py-1 text-xs font-semibold transition-all ${
                    presetIdx === idx
                      ? 'border-primary bg-primary-soft text-primary'
                      : 'border-line bg-card text-ink-2 hover:border-ink-3'
                  }`}
                >
                  {ex.name}
                </button>
              ))}
            </div>
          )}

          {/* 缩放防溢出切换（自动 / 100% / 85% / 75%） */}
          <div
            role="group"
            aria-label="动画舞台缩放"
            className="inline-flex rounded-[8px] border border-line bg-card p-0.5 text-xs"
          >
            {ZOOM_OPTIONS.map((opt) => {
              const active = zoomMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  title={
                    opt.value === 'auto'
                      ? `自动适配缩放（当前 ${Math.round(scale * 100)}%）`
                      : `固定缩放 ${opt.label}`
                  }
                  onClick={() => setZoomMode(opt.value)}
                  className={`rounded-[6px] px-2 py-1 font-semibold tabular-nums transition-colors ${
                    active ? 'bg-primary text-card' : 'text-ink-2 hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="inline-flex rounded-[8px] border border-line bg-card p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSkin('paper')}
              className={`rounded-[6px] px-2.5 py-1 font-semibold transition-colors ${
                skin === 'paper' ? 'bg-primary text-card' : 'text-ink-2 hover:text-ink'
              }`}
            >
              坐标纸
            </button>
            <button
              type="button"
              onClick={() => setSkin('board')}
              className={`rounded-[6px] px-2.5 py-1 font-semibold transition-colors ${
                skin === 'board' ? 'bg-ink text-card' : 'text-ink-2 hover:text-ink'
              }`}
            >
              黑板
            </button>
          </div>
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-[8px] border border-line bg-card px-2.5 py-1 text-xs font-semibold text-ink-2 hover:border-primary hover:text-primary"
          >
            全屏打开 ↗
          </a>
        </div>
      </div>

      {embedError && (
        <div role="alert" className="border-b border-orange/30 bg-orange-soft/70 px-4 py-2 text-xs font-medium text-orange">
          参数校验提示：{embedError}
        </div>
      )}

      {/* 防溢出滚动舞台容器（封顶 680px + 自动/手动缩放 + 底部滚动引导提示） */}
      <div className="relative">
        <div
          ref={viewportRef}
          data-testid="anim-stage-viewport"
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          className="max-h-[680px] overflow-y-auto overflow-x-hidden bg-card"
        >
          <div style={{ height: `${scaledHeight}px` }} className="relative w-full overflow-hidden">
            <iframe
              ref={iframeRef}
              title={`交互动画 · ${template.title}`}
              src={src}
              style={{
                width: scale < 1 ? `${(100 / scale).toFixed(3)}%` : '100%',
                height: `${naturalHeight}px`,
                transform: scale < 1 ? `scale(${scale})` : undefined,
                transformOrigin: 'top left',
              }}
              className="block border-0 bg-card transition-transform duration-150"
            />
          </div>
        </div>

        {showScrollHint && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <button
              type="button"
              data-testid="anim-scroll-hint"
              onClick={() => viewportRef.current?.scrollBy?.({ top: 240, behavior: 'smooth' })}
              className="pointer-events-auto inline-flex items-center gap-1 rounded-pill border border-primary/35 bg-card/95 px-3.5 py-1.5 text-xs font-semibold text-primary shadow-card transition-all hover:border-primary hover:bg-primary-soft"
            >
              下方还有更多交互内容 ↓
            </button>
          </div>
        )}
      </div>

      {template.desc && !compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-bg/40 px-4 py-2.5 text-xs text-ink-2">
          <span>{template.desc}</span>
          <Button
            className="!px-2.5 !py-1 !text-xs"
            onClick={() => iframeRef.current?.contentWindow?.postMessage({ type: 'jy:play' }, window.location.origin)}
          >
            重播动画 ↻
          </Button>
        </div>
      )}
    </div>
  );
}
