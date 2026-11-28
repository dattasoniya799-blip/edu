// @vitest-environment jsdom
/**
 * Stage 2 · 每日 3 分钟速刷闪卡 (FlashcardDeckCard) 交互与端到端闭环单测:
 * 1. 拉取 GET /student/flashcards/today，展示学科/知识点与 KaTeX 公式正面
 * 2. 错题复考卡正面完整展示 figures 配图与 A/B/C/D 选项，支持先预选选项再翻面核对
 * 3. 首次点击「忘了 · 重来 (Again)」调用一次 /rate 后追加到本轮队尾二次巩固，二次翻面确认不再重复调用 /rate
 * 4. 真实语义 MSW 闭环：先刷完今日全部闪卡（due 已推远）→ 打卡完成页点击「生成今日错题复考单」100% 成功
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient, type AssignmentDto, type TodayFlashcardsDto } from '@jingyun/contracts';
import { ToastProvider } from '@jingyun/ui';

const apiGet = vi.hoisted(() => vi.fn());
const apiPost = vi.hoisted(() => vi.fn());
vi.mock('../../api', () => ({
  api: { get: apiGet, post: apiPost },
  errorMessage: (_: unknown, f: string) => f,
  resolveFigureSrc: async (k: string) => `https://cdn.example.com/${k}`,
}));

import { FlashcardDeckCard } from '../today/FlashcardDeckCard';
import { handlers } from '../../mocks/handlers';
import { resetStore } from '../../mocks/student-store';

const mockDeck: TodayFlashcardsDto = {
  dueCount: 2,
  cards: [
    {
      id: 1, cardKey: 'kp:101', cardKind: 'kp_flashcard',
      kpNodeId: 101, kpCode: 'PEP-MATH-21-2', kpName: '一元二次方程求根公式', subject: '数学',
      questionId: null,
      frontText: '写出 $ax^2+bx+c=0$ 的求根公式。',
      backText: '当 $\\Delta \\ge 0$ 时，$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$。',
      state: 2, due: '2026-06-01T00:00:00.000Z', stability: 4, difficulty: 5, reps: 1, lapses: 0, scheduledDays: 3,
    },
    {
      id: 4, cardKey: 'wrong:13', cardKind: 'wrong_question',
      kpNodeId: 104, kpCode: 'PEP-19-4', kpName: '图象的平移', subject: '数学',
      questionId: 13,
      questionType: 'single',
      frontText: '直线 $y=2x-1$ 向下平移 $2$ 个单位后的解析式？',
      backText: '口诀「上加下减」：$y=2x-3$（选 B）。',
      options: [
        { label: 'A', contentLatex: '$y=2x+1$' },
        { label: 'B', contentLatex: '$y=2x-3$' },
        { label: 'C', contentLatex: '$y=4x-1$' },
        { label: 'D', contentLatex: '$y=-2x-1$' },
      ],
      figures: [
        { ossKey: 'demo/figures/q13-stem.png', position: 1, anchor: { target: 'stem' } },
      ],
      state: 3, due: '2026-06-01T00:00:00.000Z', stability: 1, difficulty: 6, reps: 2, lapses: 1, scheduledDays: 1,
    },
  ],
};

const createdAssignment: AssignmentDto = {
  id: 701, paperId: 701, paperName: '今日记忆复考单 · 1 题', lessonId: null, kind: 'review',
  target: { studentIds: [4] }, publishAt: '2026-11-26T00:00:00.000Z', dueAt: null,
  scoreCounted: false, questionCount: 1, totalScore: 5,
};

async function renderCard(onReviewCreated = vi.fn()): Promise<{ host: HTMLElement; onReviewCreated: ReturnType<typeof vi.fn> }> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(
      <ToastProvider>
        <FlashcardDeckCard onReviewCreated={onReviewCreated} />
      </ToastProvider>,
    );
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  return { host, onReviewCreated };
}

async function clickByText(host: HTMLElement, text: string): Promise<void> {
  const btn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes(text));
  if (!btn) throw new Error(`未找到按钮: ${text}`);
  await act(async () => {
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('每日速刷闪卡 FlashcardDeckCard', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    apiGet.mockReset();
    apiPost.mockReset();
    apiGet.mockResolvedValue({ data: mockDeck });
    apiPost.mockImplementation(async (path: string) => {
      if (path.includes('/rate')) {
        return { data: { card: mockDeck.cards[0], scheduledDays: 5, nextDue: '2026-12-01T00:00:00.000Z' } };
      }
      return { data: createdAssignment };
    });
  });

  it('翻卡 → 错题卡正面渲染配图与选项并支持预选 → 四档评分 → 今日打卡完成态', async () => {
    const { host } = await renderCard();
    expect(apiGet).toHaveBeenCalledWith('/student/flashcards/today');
    expect(host.textContent).toContain('一元二次方程求根公式');
    expect(host.textContent).toContain('已刷 0 / 2');
    expect(host.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(1);

    // 翻看第 1 张答案
    await clickByText(host, '翻看答案');
    expect(host.textContent).toContain('重来 (Again)');
    expect(host.textContent).toContain('吃力 (Hard)');
    expect(host.textContent).toContain('掌握 (Good)');
    expect(host.textContent).toContain('秒答 (Easy)');

    // 评分第 1 张 → 切到第 2 张（错题复考卡）
    await clickByText(host, '掌握 (Good)');
    expect(apiPost).toHaveBeenCalledWith('/student/flashcards/{id}/rate', {
      params: { id: 1 },
      body: { rating: 'good' },
    });
    expect(host.textContent).toContain('已刷 1 / 2');
    expect(host.textContent).toContain('图象的平移');

    // 验证错题复考卡正面渲染了 A/B/C/D 选项及配图容器，且支持先点选 B 再翻面核对
    const optGroup = host.querySelector('[aria-label="错题复考选项"]');
    expect(optGroup).toBeTruthy();
    expect(optGroup?.querySelectorAll('button').length).toBe(4);
    expect(host.querySelectorAll('img').length).toBeGreaterThanOrEqual(1);

    await clickByText(optGroup as HTMLElement, 'B');
    await clickByText(host, '翻看答案');
    expect(host.textContent).toContain('你的预选：B');

    await clickByText(host, '秒答 (Easy)');
    expect(apiPost).toHaveBeenCalledWith('/student/flashcards/{id}/rate', {
      params: { id: 4 },
      body: { rating: 'easy' },
    });
    expect(host.textContent).toContain('今日记忆打卡完成');
  });

  it('首次点「忘了 · 重来 (Again)」调一次 /rate 并追加队尾二次巩固，重现确认不再重复调 /rate', async () => {
    const { host } = await renderCard();

    // 第 1 张点 Again → 调一次 /rate(id=1, again)，总队列变为 3 张
    await clickByText(host, '翻看答案');
    await clickByText(host, '重来 (Again)');
    expect(apiPost).toHaveBeenCalledTimes(1);
    expect(apiPost).toHaveBeenLastCalledWith('/student/flashcards/{id}/rate', {
      params: { id: 1 },
      body: { rating: 'again' },
    });
    expect(host.textContent).toContain('已刷 1 / 3');

    // 第 2 张点 Easy → 调一次 /rate(id=4, easy)
    await clickByText(host, '翻看答案');
    await clickByText(host, '秒答 (Easy)');
    expect(apiPost).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain('已刷 2 / 3');

    // 队尾重现第 1 张（带「二次巩固」标记）→ 翻面确认，本地过卡不再调 /rate
    expect(host.textContent).toContain('二次巩固');
    expect(host.textContent).toContain('一元二次方程求根公式');
    await clickByText(host, '翻看答案');
    await clickByText(host, '已巩固，继续下一张');
    expect(apiPost).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain('今日记忆打卡完成');
  });

  it('真实语义 MSW 闭环：先刷完今日全部闪卡 → 再点「生成今日错题复考单」100% 成功', async () => {
    resetStore();
    const server = setupServer(...handlers);
    server.listen({ onUnhandledRequest: 'error' });
    try {
      const realClient = createClient({
        baseUrl: 'http://localhost/api/v1',
        getToken: () => 'mock-token-student',
      });
      apiGet.mockImplementation((p: string, o?: unknown) => realClient.get(p as never, o as never));
      apiPost.mockImplementation((p: string, o?: unknown) => realClient.post(p as never, o as never));

      const { host, onReviewCreated } = await renderCard();
      expect(host.textContent).toContain('已刷 0 / 5');

      // 连续刷完今日全部 5 张闪卡（全部点 Good，将 due 推到 3+ 天后）
      for (let i = 0; i < 5; i++) {
        await clickByText(host, '翻看答案');
        await clickByText(host, '掌握 (Good)');
      }

      expect(host.textContent).toContain('今日记忆打卡完成');
      // 打卡完成页点击「生成今日错题复考单」，依托 lastReview >= 今日零点 100% 成功
      await clickByText(host, '生成今日错题复考单');
      expect(onReviewCreated).toHaveBeenCalledTimes(1);
      expect(onReviewCreated.mock.calls[0][0]).toMatchObject({
        kind: 'review',
        questionCount: 2,
      });
    } finally {
      server.close();
    }
  });
});
