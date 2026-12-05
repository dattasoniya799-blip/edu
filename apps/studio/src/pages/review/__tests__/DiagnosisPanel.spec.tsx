// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@jingyun/ui';
import { api } from '../../../api';
import { DiagnosisPanel } from '../DiagnosisPanel';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function NavHarness({ nextUrl }: { nextUrl: string }) {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" data-testid="nav-trigger" onClick={() => navigate(nextUrl)}>
        go
      </button>
      <DiagnosisPanel />
    </>
  );
}

describe('DiagnosisPanel same-subject chapter URL sync (P2-3)', () => {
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

  it('updates selectedScope immediately when URL chapter changes under the same already-loaded subject', async () => {
    vi.spyOn(api, 'get').mockImplementation((async (path: string) => {
      if (path === '/student/diagnosis/sessions') return { code: 0, message: 'ok', data: [] };
      if (path === '/student/kp/catalog') {
        return {
          code: 0,
          message: 'ok',
          data: {
            subjects: ['数学'],
            total: 2,
            items: [],
            chapters: [
              { grade: '初二', chapter: '第十九章 一次函数', count: 4 },
              { grade: '初三', chapter: '第二十二章 二次函数', count: 3 },
            ],
          },
        };
      }
      throw new Error(`Unexpected GET ${path}`);
    }) as never);

    await act(async () => {
      root.render(
        <ToastProvider>
          <MemoryRouter initialEntries={['/review?tab=diagnosis&subject=数学&chapter=第十九章 一次函数']}>
            <NavHarness nextUrl="/review?tab=diagnosis&subject=数学&chapter=第二十二章 二次函数" />
          </MemoryRouter>
        </ToastProvider>,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(host.textContent).toContain('初二·第十九章 一次函数');
    const summaryBefore = [...host.querySelectorAll('span')].find((el) =>
      el.textContent?.includes('当前已选：'),
    );
    expect(summaryBefore?.textContent).toContain('初二·第十九章 一次函数');

    // 同学科仅切换 chapter URL 参数
    const trigger = host.querySelector('[data-testid="nav-trigger"]') as HTMLButtonElement;
    await act(async () => {
      trigger.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    const summaryAfter = [...host.querySelectorAll('span')].find((el) =>
      el.textContent?.includes('当前已选：'),
    );
    expect(summaryAfter?.textContent).toContain('初三·第二十二章 二次函数');
    expect(summaryAfter?.textContent).not.toContain('全学科综合摸底');
  });
});
