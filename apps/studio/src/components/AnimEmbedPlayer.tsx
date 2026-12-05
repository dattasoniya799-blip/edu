/**
 * 嵌入 labs/anim-library 参数化交互动画舞台（同源 /anim/embed.html）
 * 支持切换坐标纸/黑板皮肤、示例预设、自定义参数重绘与 postMessage 自动高度同步。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Tag } from '@jingyun/ui';
import { buildAnimEmbedUrl, type AnimTemplateMeta } from '../lib/animCatalog';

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
  const [presetIdx, setPresetIdx] = useState(initialPreset);
  const [frameHeight, setFrameHeight] = useState(minHeight);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    setPresetIdx(initialPreset);
    setEmbedError(null);
  }, [template.id, initialPreset]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      const msg = ev.data as { type?: string; height?: number; error?: string | null } | null;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'jy:size' && typeof msg.height === 'number' && msg.height > 200) {
        setFrameHeight(Math.max(minHeight, Math.min(820, Math.ceil(msg.height) + 16)));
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

      <iframe
        ref={iframeRef}
        title={`交互动画 · ${template.title}`}
        src={src}
        style={{ height: `${frameHeight}px` }}
        className="block w-full border-0 bg-card"
      />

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
