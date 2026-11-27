// @vitest-environment jsdom
/**
 * Stage 2 · 每日 3 分钟速刷闪卡 (FlashcardDeckCard) RTL 交互测试:
 * 1. 拉取 GET /student/flashcards/today，展示学科/知识点与 KaTeX 公式正面
 * 2. 点击「翻看答案」展开背面答案与四档记忆反馈按钮
 * 3. 打分后调用 POST /student/flashcards/{id}/rate 并推进进度条，全部刷完展示打卡完成态
 * 4. 含错题复考卡时展示「生成今日错题复考单」，点击调用 POST /student/flashcards/review-assignment
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssignmentDto, TodayFlashcardsDto } from '@jingyun/contracts';
import { ToastProvider } from '@jingyun/ui';

const apiGet = vi.hoisted(() => vi.fn());
const apiPost = vi.hoisted(() => vi.fn());
vi.mock('../../api', () => ({
  api: { get: apiGet, post: apiPost },
  errorMessage: (_: unknown, f: string) => f,
}));

import { FlashcardDeckCard } from '../today/FlashcardDeckCard';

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
      frontText: '直线 $y=2x-1$ 向下平移 $2$ 个单位后的解析式？',
      backText: '口诀「上加下减」：$y=2x-3$。',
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

  it('翻卡 → 四档评分 → 进度推进 → 今日打卡完成态', async () => {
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

    // 评分第 1 张 → 切到第 2 张
    await clickByText(host, '掌握 (Good)');
    expect(apiPost).toHaveBeenCalledWith('/student/flashcards/{id}/rate', {
      params: { id: 1 },
      body: { rating: 'good' },
    });
    expect(host.textContent).toContain('已刷 1 / 2');
    expect(host.textContent).toContain('图象的平移');

    // 翻看并评分第 2 张 → 完成态
    await clickByText(host, '翻看答案');
    await clickByText(host, '秒答 (Easy)');
    expect(apiPost).toHaveBeenCalledWith('/student/flashcards/{id}/rate', {
      params: { id: 4 },
      body: { rating: 'easy' },
    });
    expect(host.textContent).toContain('已刷 2 / 2');
    expect(host.textContent).toContain('今日记忆打卡完成');
  });

  it('存在错题复考卡时支持一键生成今日错题复考单', async () => {
    const { host, onReviewCreated } = await renderCard();
    await clickByText(host, '生成今日错题复考单');
    expect(apiPost).toHaveBeenCalledWith('/student/flashcards/review-assignment', { body: {} });
    expect(onReviewCreated).toHaveBeenCalledWith(createdAssignment);
  });
});
