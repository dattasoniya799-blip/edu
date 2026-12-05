// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computePopoverPosition,
  extractCleanSelectionText,
  MAX_SELECTION_LENGTH,
  TextSelectionPopover,
} from '../TextSelectionPopover';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

interface MockSelectionOptions {
  text: string;
  anchorNode: Node | null;
  focusNode: Node | null;
  isCollapsed?: boolean;
  rect?: { top: number; bottom: number; left: number; right: number; width: number; height: number };
}

function mockWindowSelection(opts: MockSelectionOptions) {
  const removeAllRanges = vi.fn();
  const rect = opts.rect ?? {
    top: 220,
    bottom: 244,
    left: 300,
    right: 460,
    width: 160,
    height: 24,
  };
  const fakeRange = {
    getBoundingClientRect: () => rect,
    getClientRects: () => [rect],
  };
  const fakeSelection = {
    isCollapsed: opts.isCollapsed ?? false,
    rangeCount: opts.isCollapsed ? 0 : 1,
    anchorNode: opts.anchorNode,
    focusNode: opts.focusNode,
    toString: () => opts.text,
    getRangeAt: () => fakeRange,
    removeAllRanges,
  };
  vi.spyOn(window, 'getSelection').mockReturnValue(fakeSelection as unknown as Selection);
  return { removeAllRanges, fakeSelection };
}

describe('computePopoverPosition', () => {
  it('places popover centered above selection in normal viewport space', () => {
    const pos = computePopoverPosition(
      { top: 200, bottom: 224, left: 300, right: 420, width: 120, height: 24 },
      { width: 1200, height: 800 },
    );
    expect(pos.placement).toBe('above');
    expect(pos.left).toBe(360);
    expect(pos.top).toBeLessThan(200);
    expect(pos.top).toBeGreaterThanOrEqual(12);
  });

  it('flips below selection when selection is near top edge and clamps horizontal bounds', () => {
    const nearLeftTop = computePopoverPosition(
      { top: 10, bottom: 32, left: 4, right: 44, width: 40, height: 22 },
      { width: 600, height: 500 },
    );
    expect(nearLeftTop.placement).toBe('below');
    expect(nearLeftTop.top).toBeGreaterThanOrEqual(32);
    expect(nearLeftTop.left).toBeGreaterThanOrEqual(76);

    const nearRight = computePopoverPosition(
      { top: 180, bottom: 202, left: 570, right: 598, width: 28, height: 22 },
      { width: 600, height: 500 },
    );
    expect(nearRight.left).toBeLessThanOrEqual(600 - 76);
  });
});

describe('TextSelectionPopover', () => {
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
    vi.restoreAllMocks();
  });

  it('shows floating button on valid in-bounds selection, calls onAskSelection, clears selection and hides', () => {
    const onAsk = vi.fn();
    act(() => {
      root.render(
        <TextSelectionPopover onAskSelection={onAsk}>
          <p data-testid="study-text">浮力产生的原因是液体对物体上下表面的压力差。</p>
        </TextSelectionPopover>,
      );
    });

    const p = host.querySelector('[data-testid="study-text"]')!;
    const textNode = p.firstChild!;
    const { removeAllRanges } = mockWindowSelection({
      text: '  上下表面的压力差  ',
      anchorNode: textNode,
      focusNode: textNode,
    });

    act(() => {
      p.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });

    const popover = host.querySelector('[data-testid="text-selection-popover"]') as HTMLElement | null;
    expect(popover).not.toBeNull();
    expect(popover!.style.position).toBe('fixed');
    expect(popover!.textContent).toContain('问小启');

    const btn = popover!.querySelector('button')!;
    act(() => {
      btn.click();
    });

    expect(onAsk).toHaveBeenCalledTimes(1);
    expect(onAsk).toHaveBeenCalledWith('上下表面的压力差');
    expect(removeAllRanges).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[data-testid="text-selection-popover"]')).toBeNull();
  });

  it('ignores selections shorter than 2 chars, longer than 240 chars, outside wrapper, or when disabled', () => {
    const onAsk = vi.fn();
    const outside = document.createElement('div');
    outside.textContent = '外部区域文本';
    document.body.appendChild(outside);

    act(() => {
      root.render(
        <TextSelectionPopover onAskSelection={onAsk}>
          <p data-testid="study-text">一段用于划词校验的正常学习文本。</p>
        </TextSelectionPopover>,
      );
    });

    const p = host.querySelector('[data-testid="study-text"]')!;
    const textNode = p.firstChild!;

    // Too short (1 char)
    mockWindowSelection({ text: '一', anchorNode: textNode, focusNode: textNode });
    act(() => {
      p.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    expect(host.querySelector('[data-testid="text-selection-popover"]')).toBeNull();

    // Too long (> 240 chars)
    mockWindowSelection({
      text: '字'.repeat(MAX_SELECTION_LENGTH + 1),
      anchorNode: textNode,
      focusNode: textNode,
    });
    act(() => {
      p.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    expect(host.querySelector('[data-testid="text-selection-popover"]')).toBeNull();

    // Focus node outside wrapper
    mockWindowSelection({
      text: '跨区域文本',
      anchorNode: textNode,
      focusNode: outside.firstChild!,
    });
    act(() => {
      p.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    expect(host.querySelector('[data-testid="text-selection-popover"]')).toBeNull();

    // Disabled suppresses popover
    act(() => {
      root.render(
        <TextSelectionPopover onAskSelection={onAsk} disabled>
          <p data-testid="study-text">一段用于划词校验的正常学习文本。</p>
        </TextSelectionPopover>,
      );
    });
    const disabledP = host.querySelector('[data-testid="study-text"]')!;
    mockWindowSelection({
      text: '正常学习文本',
      anchorNode: disabledP.firstChild!,
      focusNode: disabledP.firstChild!,
    });
    act(() => {
      disabledP.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    expect(host.querySelector('[data-testid="text-selection-popover"]')).toBeNull();

    outside.remove();
  });

  it('dismisses cleanly on Escape, outside mousedown, scroll, and cleared selection', () => {
    const onAsk = vi.fn();
    act(() => {
      root.render(
        <TextSelectionPopover onAskSelection={onAsk}>
          <p data-testid="study-text">二次函数顶点式可直接读出顶点坐标与对称轴。</p>
        </TextSelectionPopover>,
      );
    });

    const p = host.querySelector('[data-testid="study-text"]')!;
    const textNode = p.firstChild!;

    const openSelection = () => {
      mockWindowSelection({ text: '二次函数顶点式', anchorNode: textNode, focusNode: textNode });
      act(() => {
        p.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      });
      expect(host.querySelector('[data-testid="text-selection-popover"]')).not.toBeNull();
    };

    // Escape
    openSelection();
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(host.querySelector('[data-testid="text-selection-popover"]')).toBeNull();

    // Outside mousedown
    openSelection();
    act(() => {
      document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    expect(host.querySelector('[data-testid="text-selection-popover"]')).toBeNull();

    // Scroll
    openSelection();
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });
    expect(host.querySelector('[data-testid="text-selection-popover"]')).toBeNull();

    // Clearing selection via selectionchange
    openSelection();
    mockWindowSelection({ text: '', anchorNode: null, focusNode: null, isCollapsed: true });
    act(() => {
      document.dispatchEvent(new Event('selectionchange'));
    });
    expect(host.querySelector('[data-testid="text-selection-popover"]')).toBeNull();
  });

  it('extracts clean single TeX formula without KaTeX MathML/HTML duplication', () => {
    const p = document.createElement('p');
    p.innerHTML =
      '抛物线方程 ' +
      '<span class="katex">' +
      '<span class="katex-mathml"><math xmlns="http://www.w3.org/1998/Math/MathML"><semantics>' +
      '<mrow><mi>y</mi><mo>=</mo><mi>a</mi><msup><mi>x</mi><mn>2</mn></msup></mrow>' +
      '<annotation encoding="application/x-tex">y = ax^2</annotation>' +
      '</semantics></math></span>' +
      '<span class="katex-html" aria-hidden="true"><span class="base">' +
      '<span>y</span>\n<span>=</span>\n<span>a</span>\n<span>x</span>\n<span>2</span>' +
      '</span></span>' +
      '</span>' +
      '  的开口方向由   a 决定。';
    document.body.appendChild(p);

    const range = document.createRange();
    range.selectNodeContents(p);
    expect(extractCleanSelectionText(range)).toBe('抛物线方程 $y = ax^2$ 的开口方向由 a 决定。');

    // Selecting only the KaTeX node outputs a single clean $y = ax^2$
    const katexEl = p.querySelector('.katex')!;
    const formulaRange = document.createRange();
    formulaRange.selectNode(katexEl);
    expect(extractCleanSelectionText(formulaRange)).toBe('$y = ax^2$');

    // Fallback when .katex has no annotation: strips .katex-mathml so formula does not duplicate
    const noAnnot = document.createElement('p');
    noAnnot.innerHTML =
      '公式 <span class="katex">' +
      '<span class="katex-mathml"><math><mrow><mi>F</mi><mo>=</mo><mi>m</mi><mi>a</mi></mrow></math></span>' +
      '<span class="katex-html" aria-hidden="true"><span>F</span><span>=</span><span>ma</span></span>' +
      '</span> 成立';
    document.body.appendChild(noAnnot);
    const noAnnotRange = document.createRange();
    noAnnotRange.selectNodeContents(noAnnot);
    expect(extractCleanSelectionText(noAnnotRange)).toBe('公式 F=ma 成立');

    // End-to-end through TextSelectionPopover with a real Range
    const onAsk = vi.fn();
    act(() => {
      root.render(
        <TextSelectionPopover onAskSelection={onAsk}>
          <p
            data-testid="katex-study"
            dangerouslySetInnerHTML={{
              __html:
                '函数 <span class="katex">' +
                '<span class="katex-mathml"><math><semantics><mrow><mi>y</mi><mo>=</mo><mi>a</mi><msup><mi>x</mi><mn>2</mn></msup></mrow>' +
                '<annotation encoding="application/x-tex">y = ax^2</annotation></semantics></math></span>' +
                '<span class="katex-html" aria-hidden="true"><span>y</span>\n<span>=</span>\n<span>ax</span>\n<span>2</span></span>' +
                '</span> 图像',
            }}
          />
        </TextSelectionPopover>,
      );
    });

    const studyP = host.querySelector('[data-testid="katex-study"]')!;
    const realRange = document.createRange();
    realRange.selectNodeContents(studyP);
    realRange.getBoundingClientRect = () =>
      ({ top: 200, bottom: 224, left: 260, right: 420, width: 160, height: 24 }) as DOMRect;
    const fakeSel = {
      isCollapsed: false,
      rangeCount: 1,
      anchorNode: studyP.firstChild,
      focusNode: studyP.lastChild,
      toString: () => 'duplicated\nraw\ntext',
      getRangeAt: () => realRange,
      removeAllRanges: vi.fn(),
    };
    vi.spyOn(window, 'getSelection').mockReturnValue(fakeSel as unknown as Selection);

    act(() => {
      studyP.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    const btn = host.querySelector('[data-testid="text-selection-popover"] button') as HTMLButtonElement | null;
    expect(btn).not.toBeNull();
    act(() => {
      btn!.click();
    });
    expect(onAsk).toHaveBeenCalledWith('函数 $y = ax^2$ 图像');

    p.remove();
    noAnnot.remove();
  });
});
