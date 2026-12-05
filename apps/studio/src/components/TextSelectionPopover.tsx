/**
 * 划词追问浮窗（<TextSelectionPopover />）
 * 包裹任意学习文本区域；当用户在区域内划选 2~240 字文本时，在选区上方精准浮出「✨ 问小启」胶囊按钮，
 * 点击后把划选内容回传给小启伴学抽屉并自动清选收起；外部点击、Esc、滚动或清选时自动隐藏。
 */
import type { ReactNode } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

export const MIN_SELECTION_LENGTH = 2;
export const MAX_SELECTION_LENGTH = 240;

const POPOVER_HALF_WIDTH = 64;
const POPOVER_HEIGHT = 38;
const POPOVER_GAP = 10;
const VIEWPORT_MARGIN = 12;

export interface TextSelectionPopoverProps {
  children: ReactNode;
  onAskSelection: (selectedText: string) => void;
  className?: string;
  disabled?: boolean;
}

export interface PopoverRectLike {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface PopoverPosition {
  top: number;
  left: number;
  placement: 'above' | 'below';
}

interface ActivePopover extends PopoverPosition {
  text: string;
}

/**
 * 纯函数：根据选区 DOMRect 与视口尺寸计算 fixed 浮窗安全坐标（不越界、顶边空间不足时自动翻至下方）
 */
export function computePopoverPosition(
  rect: PopoverRectLike,
  viewport: { width: number; height: number },
): PopoverPosition {
  const vw = Math.max(viewport.width, POPOVER_HALF_WIDTH * 2 + VIEWPORT_MARGIN * 2);
  const vh = Math.max(viewport.height, POPOVER_HEIGHT + VIEWPORT_MARGIN * 2);

  const rawLeft = rect.left + rect.width / 2;
  const minLeft = VIEWPORT_MARGIN + POPOVER_HALF_WIDTH;
  const maxLeft = vw - VIEWPORT_MARGIN - POPOVER_HALF_WIDTH;
  const left = Math.round(Math.max(minLeft, Math.min(maxLeft, rawLeft)));

  const aboveTop = rect.top - POPOVER_HEIGHT - POPOVER_GAP;
  if (aboveTop >= VIEWPORT_MARGIN) {
    const top = Math.round(Math.min(vh - POPOVER_HEIGHT - VIEWPORT_MARGIN, aboveTop));
    return { top, left, placement: 'above' };
  }

  const belowTop = rect.bottom + POPOVER_GAP;
  const top = Math.round(
    Math.max(VIEWPORT_MARGIN, Math.min(vh - POPOVER_HEIGHT - VIEWPORT_MARGIN, belowTop)),
  );
  return { top, left, placement: 'below' };
}

function isEditableNode(node: Node | null): boolean {
  let cur: Node | null = node;
  while (cur) {
    if (cur instanceof HTMLElement) {
      const tag = cur.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || cur.isContentEditable) return true;
    }
    cur = cur.parentNode;
  }
  return false;
}

/**
 * 纯函数：从 DOM Selection Range 提取干净划词文本，将 KaTeX 双层 DOM（.katex-mathml + .katex-html）
 * 还原为单份 $<TeX>$ 或剥离重复 .katex-mathml，并折叠多余空白与换行。
 */
export function extractCleanSelectionText(range: Range): string {
  if (typeof document === 'undefined' || typeof range.cloneContents !== 'function') {
    return String(range).replace(/\s+/g, ' ').trim();
  }
  const wrapper = document.createElement('div');
  wrapper.appendChild(range.cloneContents());

  const katexNodes = Array.from(wrapper.querySelectorAll('.katex'));
  for (const el of katexNodes) {
    if (!wrapper.contains(el)) continue;
    const annotation = el.querySelector('annotation[encoding="application/x-tex"]');
    const tex = annotation?.textContent?.trim();
    if (tex) {
      el.replaceWith(document.createTextNode(`$${tex}$`));
    } else {
      el.querySelectorAll('.katex-mathml').forEach((m) => m.remove());
    }
  }

  // 兜底处理选区边界落在 .katex 内部时裸露出的 .katex-mathml
  const strayMathml = Array.from(wrapper.querySelectorAll('.katex-mathml'));
  for (const m of strayMathml) {
    const annotation = m.querySelector('annotation[encoding="application/x-tex"]');
    const tex = annotation?.textContent?.trim();
    const nextSibling = m.nextElementSibling;
    if (tex && nextSibling?.classList.contains('katex-html')) {
      nextSibling.remove();
      m.replaceWith(document.createTextNode(`$${tex}$`));
    } else if (tex && !wrapper.querySelector('.katex-html')) {
      m.replaceWith(document.createTextNode(`$${tex}$`));
    } else {
      m.remove();
    }
  }

  return (wrapper.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function getSelectionRect(range: Range): PopoverRectLike | null {
  const rect = range.getBoundingClientRect();
  if (rect && (rect.width > 0 || rect.height > 0)) {
    return rect;
  }
  const clientRects = range.getClientRects?.();
  if (clientRects && clientRects.length > 0) {
    const first = clientRects[0];
    if (first && (first.width > 0 || first.height > 0)) return first;
  }
  return null;
}

export function TextSelectionPopover({
  children,
  onAskSelection,
  className,
  disabled = false,
}: TextSelectionPopoverProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [popover, setPopover] = useState<ActivePopover | null>(null);

  const dismiss = useCallback(() => {
    setPopover(null);
  }, []);

  const evaluateSelection = useCallback(() => {
    if (disabled || typeof window === 'undefined') {
      setPopover(null);
      return;
    }
    const container = containerRef.current;
    if (!container) return;

    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      setPopover(null);
      return;
    }

    const { anchorNode, focusNode } = sel;
    if (!anchorNode || !focusNode) {
      setPopover(null);
      return;
    }

    if (!container.contains(anchorNode) || !container.contains(focusNode)) {
      setPopover(null);
      return;
    }

    if (isEditableNode(anchorNode) || isEditableNode(focusNode)) {
      setPopover(null);
      return;
    }

    let range: Range;
    try {
      range = sel.getRangeAt(0);
    } catch {
      setPopover(null);
      return;
    }

    const trimmed =
      typeof range.cloneContents === 'function'
        ? extractCleanSelectionText(range)
        : sel.toString().replace(/\s+/g, ' ').trim();
    if (trimmed.length < MIN_SELECTION_LENGTH || trimmed.length > MAX_SELECTION_LENGTH) {
      setPopover(null);
      return;
    }

    const rect = getSelectionRect(range);
    if (!rect) {
      setPopover(null);
      return;
    }

    const pos = computePopoverPosition(rect, {
      width: window.innerWidth || 1024,
      height: window.innerHeight || 768,
    });
    setPopover({ text: trimmed, ...pos });
  }, [disabled]);

  useEffect(() => {
    if (disabled) setPopover(null);
  }, [disabled]);

  useEffect(() => {
    if (disabled || typeof document === 'undefined') return;

    const onDocMouseUp = (ev: MouseEvent) => {
      if (popoverRef.current?.contains(ev.target as Node)) return;
      evaluateSelection();
    };
    const onDocKeyUp = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setPopover(null);
        return;
      }
      evaluateSelection();
    };
    const onDocMouseDown = (ev: MouseEvent) => {
      if (popoverRef.current?.contains(ev.target as Node)) return;
      setPopover(null);
    };
    const onDocKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setPopover(null);
    };
    const onScroll = () => {
      setPopover(null);
    };
    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        setPopover(null);
        return;
      }
      const container = containerRef.current;
      if (
        !container
        || !sel.anchorNode
        || !sel.focusNode
        || !container.contains(sel.anchorNode)
        || !container.contains(sel.focusNode)
      ) {
        setPopover(null);
      }
    };

    document.addEventListener('mouseup', onDocMouseUp);
    document.addEventListener('keyup', onDocKeyUp);
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onDocKeyDown);
    document.addEventListener('selectionchange', onSelectionChange);
    window.addEventListener('scroll', onScroll, true);

    return () => {
      document.removeEventListener('mouseup', onDocMouseUp);
      document.removeEventListener('keyup', onDocKeyUp);
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onDocKeyDown);
      document.removeEventListener('selectionchange', onSelectionChange);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [disabled, evaluateSelection]);

  const handleAskClick = () => {
    if (!popover) return;
    const text = popover.text;
    window.getSelection()?.removeAllRanges();
    dismiss();
    onAskSelection(text);
  };

  return (
    <div ref={containerRef} className={className}>
      {children}
      {popover && (
        <div
          ref={popoverRef}
          data-testid="text-selection-popover"
          data-placement={popover.placement}
          style={{
            position: 'fixed',
            top: `${popover.top}px`,
            left: `${popover.left}px`,
            transform: 'translateX(-50%)',
          }}
          className="z-50"
        >
          <button
            type="button"
            aria-label="划词问小启"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleAskClick}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill border border-violet bg-violet px-3.5 py-2 text-xs font-bold text-card shadow-card transition-all hover:bg-primary hover:border-primary"
          >
            <span aria-hidden>✨</span>
            <span>问小启</span>
          </button>
        </div>
      )}
    </div>
  );
}
