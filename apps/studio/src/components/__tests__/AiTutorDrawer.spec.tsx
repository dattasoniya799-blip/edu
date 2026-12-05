// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiModule from '../../api';
import { AiTutorDrawer, buildFollowUpChips, type AiTutorContext } from '../AiTutorDrawer';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe('buildFollowUpChips', () => {
  it('returns 3 guided formula/step chips for question context with formula reply', () => {
    const ctx: AiTutorContext = {
      questionId: 13,
      title: '错题答疑 · 浮力',
      quotedSelection: 'F浮 = ρ液 g V排',
    };
    const chips = buildFollowUpChips(ctx, '先列出核心公式 $F_{\\text{浮}} = \\rho g V_{\\text{排}}$ 再比较排开体积。');
    expect(chips).toHaveLength(3);
    expect(new Set(chips).size).toBe(3);
    expect(chips[0]).toContain('公式');
    expect(chips[2]).toContain('变式');
  });

  it('returns 3 guided reasoning chips for question context without explicit formula', () => {
    const ctx: AiTutorContext = {
      questionId: 18,
      title: '错题答疑 · 审题',
    };
    const chips = buildFollowUpChips(ctx, '先圈出题干里的已知条件，注意关键词不要漏读。');
    expect(chips).toHaveLength(3);
    expect(chips[0]).toContain('第一步');
  });

  it('returns 3 formula/derivation chips when explaining a formula concept', () => {
    const ctx: AiTutorContext = {
      kpNodeId: 105,
      title: '二次函数的平移与顶点式',
    };
    const chips = buildFollowUpChips(ctx, '通过配方法可以推导 $y = a(x-h)^2 + k$。');
    expect(chips).toHaveLength(3);
    expect(chips.some((c) => c.includes('公式'))).toBe(true);
    expect(chips.some((c) => c.includes('生活例子'))).toBe(true);
  });

  it('returns 3 concept explanation chips for general concept context', () => {
    const ctx: AiTutorContext = {
      kpNodeId: 202,
      title: '浮力产生的原因',
    };
    const chips = buildFollowUpChips(ctx, '液体对物体底面的向上托力大于顶面的向下压力。');
    expect(chips).toHaveLength(3);
    expect(chips.some((c) => c.includes('生活例子'))).toBe(true);
    expect(chips.some((c) => c.includes('变式'))).toBe(true);
  });
});

describe('AiTutorDrawer quotedSelection & follow-up chips', () => {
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

  it('renders quotedSelection in header and clickable follow-up chips below completed assistant reply', async () => {
    const streamSpy = vi
      .spyOn(apiModule, 'streamAiQa')
      .mockImplementation(async (_body, handlers) => {
        handlers.onDelta('这道题的核心公式是 $y = a(x-h)^2 + k$，先观察括号里的符号变化。');
        handlers.onDone?.('req-1');
      });

    const ctx: AiTutorContext = {
      kpNodeId: 105,
      title: '二次函数的平移与顶点式',
      quotedSelection: '左加右减（改 x），上加下减（改 k）',
      initialPrompt: '请结合当前知识点，帮我通俗讲清楚这段内容：「左加右减（改 x），上加下减（改 k）」',
    };

    await act(async () => {
      root.render(<AiTutorDrawer open context={ctx} onClose={() => undefined} />);
      await Promise.resolve();
    });

    const quoted = host.querySelector('[data-testid="ai-tutor-quoted-selection"]');
    expect(quoted?.textContent).toContain('选中片段：');
    expect(quoted?.textContent).toContain('「左加右减（改 x），上加下减（改 k）」');

    const chipsWrap = host.querySelector('[data-testid="ai-tutor-followup-chips"]');
    expect(chipsWrap).not.toBeNull();
    const chipButtons = chipsWrap!.querySelectorAll('button');
    expect(chipButtons).toHaveLength(3);

    await act(async () => {
      chipButtons[0]!.click();
      await Promise.resolve();
    });

    expect(streamSpy).toHaveBeenCalledTimes(2);
    expect(streamSpy.mock.calls[1]?.[0].message).toBe('我试着按公式代入算一步');
  });

  it('clears stale messages and input when switching to a different context', async () => {
    vi.spyOn(apiModule, 'streamAiQa').mockImplementation(async (_body, handlers) => {
      handlers.onDelta('二次函数顶点式可直接读出顶点坐标 $(h, k)$。');
      handlers.onDone?.('req-ctx-1');
    });

    const ctx1: AiTutorContext = {
      kpNodeId: 105,
      title: '二次函数顶点式',
      initialPrompt: '请讲讲顶点式怎么读顶点',
    };

    await act(async () => {
      root.render(<AiTutorDrawer open context={ctx1} onClose={() => undefined} />);
      await Promise.resolve();
    });

    expect(host.querySelectorAll('[data-role="user"]')).toHaveLength(1);
    expect(host.querySelectorAll('[data-role="assistant"]')).toHaveLength(1);

    const inputEl = host.querySelector('input') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(inputEl, '未发送的草稿');
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(inputEl.value).toBe('未发送的草稿');

    // Switch to a different KP context
    const ctx2: AiTutorContext = {
      kpNodeId: 202,
      questionId: 77,
      title: '阿基米德原理 · 典例 1',
    };
    await act(async () => {
      root.render(<AiTutorDrawer open context={ctx2} onClose={() => undefined} />);
      await Promise.resolve();
    });

    expect(host.querySelectorAll('[data-role="user"]')).toHaveLength(0);
    expect(host.querySelectorAll('[data-role="assistant"]')).toHaveLength(0);
    expect(host.querySelector('[data-testid="ai-tutor-body"]')?.textContent).toContain('阿基米德原理 · 典例 1');
    expect((host.querySelector('input') as HTMLInputElement).value).toBe('');
  });

  it('aborts in-flight stream on close and immediately delivers new initialPrompt on reopen', async () => {
    const signals: (AbortSignal | undefined)[] = [];
    const streamSpy = vi
      .spyOn(apiModule, 'streamAiQa')
      .mockImplementation(async (body, handlers) => {
        signals.push(handlers.signal);
        if (body.message === '第一个尚未完成的提问') {
          // Simulate a still-streaming request that never finishes on its own before drawer closes
          await new Promise<void>(() => undefined);
          return;
        }
        handlers.onDelta('这是重新打开后的新回答');
        handlers.onDone?.('req-reopen');
      });

    const ctxFirst: AiTutorContext = {
      kpNodeId: 105,
      title: '探索台 · 直接问小启',
      initialPrompt: '第一个尚未完成的提问',
    };

    await act(async () => {
      root.render(<AiTutorDrawer open context={ctxFirst} onClose={() => undefined} />);
      await Promise.resolve();
    });

    expect(streamSpy).toHaveBeenCalledTimes(1);
    expect(signals[0]?.aborted).toBe(false);

    // Close drawer while first stream is still active
    await act(async () => {
      root.render(<AiTutorDrawer open={false} context={null} onClose={() => undefined} />);
      await Promise.resolve();
    });
    expect(signals[0]?.aborted).toBe(true);

    // Immediately reopen with a brand-new initialPrompt (even under same title)
    const ctxSecond: AiTutorContext = {
      kpNodeId: 105,
      title: '探索台 · 直接问小启',
      initialPrompt: '第二个新提问',
    };
    await act(async () => {
      root.render(<AiTutorDrawer open context={ctxSecond} onClose={() => undefined} />);
      await Promise.resolve();
    });

    expect(streamSpy).toHaveBeenCalledTimes(2);
    expect(streamSpy.mock.calls[1]?.[0].message).toBe('第二个新提问');
    const bodyText = host.querySelector('[data-testid="ai-tutor-body"]')?.textContent ?? '';
    expect(bodyText).toContain('这是重新打开后的新回答');
  });
});
