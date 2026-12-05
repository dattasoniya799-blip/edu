// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AnimTemplateMeta } from '../../lib/animCatalog';
import {
  AnimEmbedPlayer,
  computeAnimStageScale,
  shouldShowScrollHint,
} from '../AnimEmbedPlayer';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const SAMPLE_TPL: AnimTemplateMeta = {
  id: 'phys-circuit-ohm',
  subject: '物理',
  module: '欧姆定律',
  title: '动态电路探究实验',
  desc: '调节滑动变阻器观察电流与电压变化',
  kps: ['欧姆定律'],
  steps: ['闭合开关', '调节滑片'],
  params: [],
  examples: [{ name: '默认电路', params: {} }],
};

describe('computeAnimStageScale & shouldShowScrollHint', () => {
  it('auto-scales smoothly when container width < 560px and clamps to [0.75, 1]', () => {
    expect(computeAnimStageScale(700, 'auto')).toBe(1);
    expect(computeAnimStageScale(560, 'auto')).toBe(1);
    expect(computeAnimStageScale(448, 'auto')).toBeCloseTo(0.8, 3);
    expect(computeAnimStageScale(320, 'auto')).toBe(0.75);
    expect(computeAnimStageScale(0, 'auto')).toBe(1);
  });

  it('honors explicit manual zoom modes', () => {
    expect(computeAnimStageScale(400, '1')).toBe(1);
    expect(computeAnimStageScale(900, '0.85')).toBe(0.85);
    expect(computeAnimStageScale(900, '0.75')).toBe(0.75);
  });

  it('shows scroll hint only when content exceeds viewport and not scrolled to bottom', () => {
    expect(shouldShowScrollHint({ contentHeight: 500, viewportHeight: 680, scrollTop: 0 })).toBe(false);
    expect(shouldShowScrollHint({ contentHeight: 820, viewportHeight: 680, scrollTop: 0 })).toBe(true);
    expect(shouldShowScrollHint({ contentHeight: 820, viewportHeight: 680, scrollTop: 130 })).toBe(false);
  });
});

describe('AnimEmbedPlayer overflow protection', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    host.remove();
  });

  it('switches zoom modes in toolbar and toggles bottom scroll hint on jy:size overflow', () => {
    act(() => {
      root.render(<AnimEmbedPlayer template={SAMPLE_TPL} />);
    });

    const zoomGroup = host.querySelector('[aria-label="动画舞台缩放"]')!;
    expect(zoomGroup.textContent).toContain('自动');
    expect(zoomGroup.textContent).toContain('100%');
    expect(zoomGroup.textContent).toContain('85%');
    expect(zoomGroup.textContent).toContain('75%');

    const btn85 = Array.from(zoomGroup.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '85%',
    )!;
    act(() => {
      btn85.click();
    });

    const iframe = host.querySelector('iframe')!;
    expect(iframe.style.transform).toBe('scale(0.85)');

    // Switch back to 100% and simulate tall jy:size message from iframe
    const btn100 = Array.from(zoomGroup.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '100%',
    )!;
    act(() => {
      btn100.click();
    });
    expect(host.querySelector('[data-testid="anim-scroll-hint"]')).toBeNull();

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source: iframe.contentWindow,
          data: { type: 'jy:size', height: 840 },
        }),
      );
    });

    const hint = host.querySelector('[data-testid="anim-scroll-hint"]');
    expect(hint?.textContent).toContain('下方还有更多交互内容 ↓');

    // Scrolling viewport near bottom hides the hint
    const viewport = host.querySelector('[data-testid="anim-stage-viewport"]') as HTMLDivElement;
    Object.defineProperty(viewport, 'scrollTop', { value: 220, configurable: true });
    act(() => {
      viewport.dispatchEvent(new Event('scroll'));
    });
    expect(host.querySelector('[data-testid="anim-scroll-hint"]')).toBeNull();
  });

  it('applies exact Math.ceil(msg.height) without +16 feedback ratchet on repeated jy:size messages', () => {
    act(() => {
      root.render(<AnimEmbedPlayer template={SAMPLE_TPL} minHeight={460} />);
    });

    const iframe = host.querySelector('iframe')!;
    expect(iframe.style.height).toBe('460px');

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source: iframe.contentWindow,
          data: { type: 'jy:size', height: 520.2 },
        }),
      );
    });
    expect(iframe.style.height).toBe('521px');

    // Repeated report of same settled height must stay 521px (no upward ratchet)
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source: iframe.contentWindow,
          data: { type: 'jy:size', height: 521 },
        }),
      );
    });
    expect(iframe.style.height).toBe('521px');

    // Clamps to [minHeight, 1200]
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source: iframe.contentWindow,
          data: { type: 'jy:size', height: 2400 },
        }),
      );
    });
    expect(iframe.style.height).toBe('1200px');

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          source: iframe.contentWindow,
          data: { type: 'jy:size', height: 300 },
        }),
      );
    });
    expect(iframe.style.height).toBe('460px');
  });
});
