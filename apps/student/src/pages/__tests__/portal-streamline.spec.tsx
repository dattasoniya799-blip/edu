// @vitest-environment jsdom
/**
 * 学生端班课学习交付精简单测：
 * 1. Shell.tsx：顶栏收敛为 5 个核心班课交付标签（今日学习 / 我的课堂 / 课后作业 / 错题本 / 学情报告），移除 /kp 章节微课入口；
 * 2. TodayPage.tsx：聚焦「今日/待上课堂 Hero + 课后作业与订正任务 + 本周学情概览」，不再内嵌 FlashcardDeckCard 与重复 Graph-CAT 卡片；
 * 3. KpCatalogPage.tsx：深链目录页移除顶部重复 Graph-CAT 横幅（诊断入口统一收口到学情报告页）。
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setupServer } from 'msw/node';
import { ToastProvider } from '@jingyun/ui';
import * as D from '../../mocks/data';
import { handlers } from '../../mocks/handlers';
import { resetStore } from '../../mocks/student-store';

vi.mock('../../api', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../api')>();
  const { createClient } = await import('@jingyun/contracts');
  return {
    ...orig,
    api: createClient({
      baseUrl: 'http://localhost/api/v1',
      getToken: () => 'mock-token-student',
      fetchImpl: (...args: Parameters<typeof fetch>) => globalThis.fetch(...args),
    }),
  };
});

vi.mock('../../auth/AuthProvider', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../auth/AuthProvider')>();
  return {
    ...orig,
    useAuth: () => ({
      me: D.ME_STUDENT,
      ready: true,
      loginWithPassword: vi.fn(),
      logout: vi.fn(),
    }),
  };
});

import { Shell, TABS } from '../Shell';
import { TodayPage } from '../today/TodayPage';
import { KpCatalogPage } from '../kp/KpCatalogPage';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

let root: Root | null = null;
beforeEach(() => {
  resetStore();
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  server.resetHandlers();
});

async function settle(rounds = 10): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 15));
    for (let i = 0; i < rounds; i += 1) await Promise.resolve();
  });
}

describe('学生端导航与页面精简', () => {
  it('Shell 顶栏收敛为 5 个核心班课交付 Tab，不包含 /kp「章节微课」', async () => {
    expect(TABS).toEqual([
      { to: '/', label: '今日学习' },
      { to: '/courses', label: '我的课堂' },
      { to: '/homework', label: '课后作业' },
      { to: '/wrong-book', label: '错题本' },
      { to: '/report', label: '学情报告' },
    ]);

    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <ToastProvider>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<Shell />}>
                <Route index element={<div>今日正文</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ToastProvider>,
      );
    });
    await settle();

    const navLinks = [...host.querySelectorAll<HTMLAnchorElement>('header nav a')];
    expect(navLinks.map((a) => a.textContent)).toEqual([
      '今日学习',
      '我的课堂',
      '课后作业',
      '错题本',
      '学情报告',
    ]);
    expect(navLinks.some((a) => a.getAttribute('href') === '/kp')).toBe(false);
    expect(host.textContent).not.toContain('章节微课');
  });

  it('TodayPage 聚焦课堂 Hero + 课后作业与订正任务 + 本周学情概览，移除内嵌闪卡与重复诊断卡', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <ToastProvider>
          <MemoryRouter initialEntries={['/']}>
            <TodayPage />
          </MemoryRouter>
        </ToastProvider>,
      );
    });
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('林小满');
    expect(text).toContain('课后作业与订正任务');
    expect(text).toContain('本周学情概览');
    // 已移除内嵌闪卡与右侧重复 Graph-CAT 卡片
    expect(text).not.toContain('每日 3 分钟速刷闪卡');
    expect(text).not.toContain('翻看答案');
    expect(text).not.toContain('AI 知识图谱精准诊断');
    expect(text).not.toContain('开始智能摸底');
  });

  it('KpCatalogPage 深链目录仍可正常浏览，但不展示顶部重复 Graph-CAT 诊断横幅', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <ToastProvider>
          <MemoryRouter initialEntries={['/kp']}>
            <KpCatalogPage />
          </MemoryRouter>
        </ToastProvider>,
      );
    });
    await settle();

    const text = host.textContent ?? '';
    expect(text).toContain('章节微课与考点精讲');
    expect(text).toContain('阿基米德原理');
    expect(text).not.toContain('AI 章节断点诊断');
    expect(text).not.toContain('进入知识摸底');
  });
});
