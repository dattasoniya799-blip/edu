// @vitest-environment jsdom
/**
 * P0-1 · 我的课程讲次时间线「进入课堂监控」入口单测:
 * 1) ready 讲次同时展示主按钮「进入课堂监控」与「查看编排」;
 * 2) in_progress 讲次展示主按钮「进入课堂监控」,并隐藏「查看编排」与「调整时间」(后端禁止改进行中编排);
 * 3) draft 讲次不展示「进入课堂监控」。
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { setupServer } from 'msw/node';
import { ToastProvider } from '@jingyun/ui';
import { handlers } from '../../../mocks/handlers';
import * as D from '../../../mocks/data';

vi.mock('../../../api', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../../api')>();
  const { createClient } = await import('@jingyun/contracts');
  return {
    ...orig,
    api: createClient({
      baseUrl: 'http://localhost/api/v1',
      getToken: () => 'mock-token-teacher',
      fetchImpl: (...args: Parameters<typeof fetch>) => globalThis.fetch(...args),
    }),
  };
});

import { CourseLessonsPage } from '../CourseLessonsPage';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

let root: Root | null = null;
const origStatuses = D.lessons.map((l) => l.status);

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  D.lessons.forEach((l, i) => {
    l.status = origStatuses[i];
  });
});

async function settle(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  });
}

async function mountPage(): Promise<HTMLElement> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/courses?courseId=1']}>
          <Routes>
            <Route path="/courses" element={<CourseLessonsPage />} />
            <Route path="/lessons/:id/monitor" element={<div data-testid="monitor-dest">监控页落点</div>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );
  });
  await settle();
  return host;
}

describe('CourseLessonsPage · 课堂监控入口按钮', () => {
  it('ready 讲次展示「进入课堂监控」与「查看编排」;in_progress 讲次仅展示「进入课堂监控」', async () => {
    D.lessons[3].status = 'ready';       // 第4讲
    D.lessons[4].status = 'in_progress'; // 第5讲
    D.lessons[5].status = 'draft';       // 第6讲

    const host = await mountPage();
    const cards = [...host.querySelectorAll('div.mb-4.flex-1')];

    const readyCard = cards.find((c) => (c.textContent ?? '').includes('第4讲'))!;
    expect(readyCard.textContent).toContain('进入课堂监控');
    expect(readyCard.textContent).toContain('查看编排');

    const liveCard = cards.find((c) => (c.textContent ?? '').includes('第5讲'))!;
    expect(liveCard.textContent).toContain('进入课堂监控');
    expect(liveCard.textContent).not.toContain('查看编排');
    expect(liveCard.textContent).not.toContain('调整时间');

    const draftCard = cards.find((c) => (c.textContent ?? '').includes('第6讲'))!;
    expect(draftCard.textContent).not.toContain('进入课堂监控');

    const enterBtn = [...liveCard.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').includes('进入课堂监控'),
    )!;
    await act(async () => {
      enterBtn.click();
    });
    await settle();
    expect(host.querySelector('[data-testid="monitor-dest"]')?.textContent).toContain('监控页落点');
  });
});
