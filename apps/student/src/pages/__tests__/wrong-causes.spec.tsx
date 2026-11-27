// @vitest-environment jsdom
/**
 * Stage 2 · 错题本升级 RTL 交互测试:
 * 1. 四分类错因胶囊渲染与点击乐观更新 + PUT /student/wrong-book/cause
 * 2. errorCauseBy === 'teacher' 显示「教师定因」并禁用覆盖
 * 3. FSRS 下次复考时间格式化展示（今天 / X月X日）
 * 4. 按错因筛选当前错题列表
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WrongBookItemDto } from '@jingyun/contracts';
import { ToastProvider } from '@jingyun/ui';

const nav = vi.hoisted(() => vi.fn());
const apiGet = vi.hoisted(() => vi.fn());
const apiPut = vi.hoisted(() => vi.fn());
const apiPost = vi.hoisted(() => vi.fn());
vi.mock('react-router-dom', () => ({ useNavigate: () => nav }));
vi.mock('../../api', () => ({
  api: { get: apiGet, put: apiPut, post: apiPost },
  errorMessage: (_: unknown, f: string) => f,
}));

import { WrongBookPage } from '../wrong/WrongBookPage';

const todayIso = new Date().toISOString();
const futureDate = new Date(Date.now() + 4 * 86400_000);
const futureLabel = `${futureDate.getMonth() + 1}月${futureDate.getDate()}日`;

const mockWrongItems: WrongBookItemDto[] = [
  {
    id: 1, questionId: 13, type: 'single',
    stemLatex: '将直线 $y=2x+1$ 向下平移 $3$ 个单位',
    analysisLatex: '上加下减',
    wrongCount: 1, correctRedoCount: 0, errorTags: ['图象平移符号'], status: 'open',
    sourceName: '第3讲作业', createdAt: '2026-06-07T10:00:00.000Z', subject: '数学',
    errorCause: null, errorCauseBy: null, nextReviewAt: todayIso,
  },
  {
    id: 2, questionId: 11, type: 'blank',
    stemLatex: '求经过 $(1,2)$ 的解析式',
    analysisLatex: '待定系数',
    wrongCount: 1, correctRedoCount: 0, errorTags: ['待定系数代入'], status: 'open',
    sourceName: '第3讲作业', createdAt: '2026-06-07T10:00:00.000Z', subject: '数学',
    errorCause: 'method', errorCauseBy: 'teacher', nextReviewAt: futureDate.toISOString(),
  },
];

async function renderPage(): Promise<HTMLElement> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(
      <ToastProvider>
        <WrongBookPage />
      </ToastProvider>,
    );
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  return host;
}

describe('错题本错因四分类与 FSRS 复考时间', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    nav.mockReset();
    apiGet.mockReset();
    apiPut.mockReset();
    apiPost.mockReset();
    apiGet.mockImplementation(async (path: string) => {
      if (path === '/student/wrong-book') return { data: { items: mockWrongItems, total: mockWrongItems.length } };
      return { data: [] };
    });
    apiPut.mockResolvedValue({ data: null });
  });

  it('展示下次复考时间（今天 / X月X日）与教师定因禁用态', async () => {
    const host = await renderPage();
    expect(host.textContent).toContain('🧠 下次记忆复考：今天');
    expect(host.textContent).toContain(`🧠 下次记忆复考：${futureLabel}`);
    expect(host.textContent).toContain('教师定因');

    // 第 2 张卡（教师定因）的错因按钮均为 disabled
    const cards = [...host.querySelectorAll('.rounded-lg.border.border-line.bg-card.p-5')];
    expect(cards.length).toBe(2);
    const teacherCardBtns = [...cards[1].querySelectorAll('button')].filter((b) =>
      ['审题失误', '概念不清', '计算粗心', '方法卡壳'].includes(b.textContent ?? ''),
    );
    expect(teacherCardBtns).toHaveLength(4);
    expect(teacherCardBtns.every((b) => b.disabled)).toBe(true);
  });

  it('点击错因胶囊乐观更新 UI 并调用 PUT /student/wrong-book/cause', async () => {
    const host = await renderPage();
    const cards = [...host.querySelectorAll('.rounded-lg.border.border-line.bg-card.p-5')];
    const calcBtn = [...cards[0].querySelectorAll('button')].find((b) => b.textContent === '计算粗心');
    expect(calcBtn).toBeTruthy();

    await act(async () => {
      calcBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(apiPut).toHaveBeenCalledWith('/student/wrong-book/cause', {
      body: { questionId: 13, cause: 'calculation' },
    });
    expect(calcBtn!.getAttribute('aria-pressed')).toBe('true');
  });

  it('按错因筛选错题列表', async () => {
    const host = await renderPage();
    const filterChip = [...host.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').startsWith('方法卡壳 ('),
    );
    expect(filterChip).toBeTruthy();

    await act(async () => {
      filterChip!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });

    expect(host.textContent).toContain('求经过');
    expect(host.textContent).not.toContain('将直线');
  });
});
