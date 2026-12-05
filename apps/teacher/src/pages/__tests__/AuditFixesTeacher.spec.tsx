// @vitest-environment jsdom
/**
 * 教师端审查整改综合单测:
 * 1) MonitorPage:优先使用 class:join 快照 dualLessons,拦截未发布 draft 剧本;展示连接态(live/disconnected/error),暂停态禁切环节并提示「请先继续课堂再切换环节」,断线时点确认下课不乐观标已下课;
 * 2) PaperBuilderPage:初始加载失败展示重试 EmptyState;publishStrategy='immediate' 提示「课后作业已立即发布给本班学生」;
 * 3) Shell 自助改密 + api.ts:PUT /me/password 返回 401 时展示「原密码错误」且不清空登录态;
 * 4) LoginPage:生产环境跨端链接走 /admin/login 与 /,学生提示「使用学号 + 密码登录」。
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { ClassControl, UnifiedLessonScriptDto } from '@jingyun/contracts';
import { ToastProvider } from '@jingyun/ui';
import * as D from '../../mocks/data';
import { handlers } from '../../mocks/handlers';
import type { MonitorHandlers, MonitorSource } from '../monitor/source';

let mockMonitorSource: MonitorSource | null = null;
let capturedMonitorHandlers: MonitorHandlers | null = null;
let monitorCanSend = true;

vi.mock('../monitor/source', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../monitor/source')>();
  return {
    ...orig,
    createMonitorSource: (opts: Parameters<typeof orig.createMonitorSource>[0]) =>
      mockMonitorSource ?? orig.createMonitorSource(opts),
  };
});

let unauthorizedCount = 0;
vi.mock('../../api', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../api')>();
  const { createClient } = await import('@jingyun/contracts');
  let suppress = 0;
  const raw = createClient({
    baseUrl: 'http://localhost/api/v1',
    getToken: () => 'mock-token-teacher',
    onUnauthorized: () => {
      if (suppress > 0) return;
      unauthorizedCount += 1;
    },
    fetchImpl: (...args: Parameters<typeof fetch>) => globalThis.fetch(...args),
  });
  const callPut = raw.put as (p: unknown, a?: unknown) => Promise<unknown>;
  return {
    ...orig,
    api: {
      ...raw,
      put: (async (path: Parameters<typeof raw.put>[0], args?: Parameters<typeof raw.put>[1]) => {
        if (path === '/me/password') {
          suppress += 1;
          try {
            return await callPut(path, args);
          } finally {
            suppress -= 1;
          }
        }
        return callPut(path, args);
      }) as typeof raw.put,
    },
  };
});

const logoutSpy = vi.fn();
vi.mock('../../auth/AuthProvider', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../auth/AuthProvider')>();
  return {
    ...orig,
    useAuth: () => ({
      me: D.ME_TEACHER,
      ready: true,
      loginWithPassword: vi.fn(),
      logout: logoutSpy,
    }),
  };
});

vi.mock('../../features/FeaturesProvider', () => ({
  useFeatures: () => ({ features: [], labEntries: [], has: () => false }),
}));

import { MonitorPage } from '../monitor/MonitorPage';
import { PaperBuilderPage } from '../paper/PaperBuilderPage';
import { Shell } from '../Shell';
import { LoginPage, rolePortalHref } from '../LoginPage';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  server.resetHandlers();
  mockMonitorSource = null;
  capturedMonitorHandlers = null;
  monitorCanSend = true;
  unauthorizedCount = 0;
  logoutSpy.mockReset();
});

async function settle(rounds = 12): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 15));
    for (let i = 0; i < rounds; i += 1) await Promise.resolve();
  });
}

describe('MonitorPage · 双模剧本同源快照、WS 状态与非乐观控场', () => {
  it('拦截未发布的 draft 双模剧本，优先展示快照已发布剧本，且暂停态禁切环节、断线不乐观下课', async () => {
    const publishedScript: UnifiedLessonScriptDto = {
      version: 1,
      kind: 'kp_lesson',
      title: '快照已发布双模剧本',
      subject: '数学',
      defaultSkin: 'academic',
      slides: [
        {
          seq: 1,
          template: 'hook_prereq',
          title: '第一页',
          boardColumnTitle: '板书',
          blocks: [{ id: 'b1', revealAtBeat: 0, bodyLatex: 'x+1' }],
          beats: [
            {
              seq: 1,
              narration: '引入',
              boardCard: { id: 'c1', kind: 'heading', label: '核心', bodyLatex: 'x+1' },
            },
          ],
        },
      ],
    };

    // 即使 REST /lecture/kp-nodes/102 返回 draft 草稿，有快照或无快照都不应把草稿搬上舞台
    server.use(
      http.get('*/api/v1/lessons/4', () =>
        HttpResponse.json({ code: 0, message: 'ok', data: { ...D.lessons[3], sessionId: 88 } }),
      ),
      http.get('*/api/v1/lecture/kp-nodes/:nodeId', () =>
        HttpResponse.json({
          code: 0,
          message: 'ok',
          data: {
            lesson: {
              id: 99,
              kpNodeId: 102,
              version: 2,
              status: 'draft',
              title: '未发布草稿剧本(不应展示)',
              defaultSkin: 'academic',
              script: { ...publishedScript, title: '未发布草稿剧本(不应展示)' },
              publishedAt: null,
              updatedAt: '2026-06-12T00:00:00.000Z',
            },
          },
        }),
      ),
    );

    const sentControls: ClassControl[] = [];
    mockMonitorSource = {
      connect(h) {
        capturedMonitorHandlers = h;
        h.onConnectionChange?.('live');
        h.onSnapshot?.({
          session: {
            id: 88,
            status: 'live',
            lessonTitle: '第4讲',
            segments: [
              { seq: 1, type: 'lecture', durationMin: 30 },
              { seq: 2, type: 'practice', durationMin: 25 },
            ],
            currentSegmentSeq: 1,
            elapsedSec: 60,
            mode: {
              guideOnly: true,
              stuckAlertMin: 3,
              lockdown: false,
              syncSegments: true,
              viewMode: 'ppt',
              viewPolicy: 'student_free',
              slideSeq: 1,
              beatSeq: 1,
            },
          },
          me: { segment: 1, currentQuestion: null, answers: [], wrongBookAdded: [], aiChatTail: [] },
          dualLessons: [{ segmentSeq: 1, kpNodeId: 102, script: publishedScript }],
        });
        return () => {
          capturedMonitorHandlers = null;
        };
      },
      control(c) {
        if (!monitorCanSend) return false;
        sentControls.push(c);
        capturedMonitorHandlers?.onControl?.(c);
        return true;
      },
    };

    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <ToastProvider>
          <MemoryRouter initialEntries={['/lessons/4/monitor']}>
            <Routes>
              <Route path="/lessons/:id/monitor" element={<MonitorPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>,
      );
    });
    await settle();

    // 1. 头部展示 live 连接状态，主讲舞台采用快照剧本而非 draft
    expect(host.querySelector('[data-testid="monitor-conn-status"]')?.textContent).toContain('live');
    expect(host.textContent).toContain('快照已发布双模剧本');
    expect(host.textContent).not.toContain('未发布草稿剧本');

    // 2. 暂停后，切环节下拉置灰且展示「请先继续课堂再切换环节」
    const pauseBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === '暂停')!;
    await act(async () => {
      pauseBtn.click();
    });
    await settle();

    const segSelect = host.querySelector<HTMLSelectElement>('select[aria-label="强制切换全班环节"]')!;
    expect(segSelect.disabled).toBe(true);
    expect(host.textContent).toContain('请先继续课堂再切换环节');

    // 3. 模拟断线(disconnected)后，顶栏与横幅告警同步，且未连接时不能标「已下课」
    await act(async () => {
      monitorCanSend = false;
      capturedMonitorHandlers?.onConnectionChange?.('disconnected', 'transport close');
    });
    await settle();

    expect(host.querySelector('[data-testid="monitor-conn-status"]')?.textContent).toContain('disconnected');
    expect(host.querySelector('[data-testid="monitor-conn-banner"]')?.textContent).toContain('连接已断开');
    const endBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === '下课')!;
    expect(endBtn.disabled).toBe(true);
    expect(sentControls.some((c) => c.action === 'end')).toBe(false);
  });
});

describe('PaperBuilderPage · 加载容错与立即发布提示', () => {
  it('初始加载失败显示可重试 EmptyState；恢复后立即发布提示「课后作业已立即发布给本班学生」', async () => {
    let failOnce = true;
    server.use(
      http.get('*/api/v1/lessons/4', () => {
        if (failOnce) {
          failOnce = false;
          return HttpResponse.json({ code: 5000, message: 'server error' }, { status: 500 });
        }
        return HttpResponse.json({ code: 0, message: 'ok', data: D.lessons[3] });
      }),
    );

    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <ToastProvider>
          <MemoryRouter initialEntries={['/lessons/4/paper?paperId=2']}>
            <Routes>
              <Route path="/lessons/:id/paper" element={<PaperBuilderPage />} />
              <Route path="/lessons/:id/arrange" element={<div data-testid="arrange-back">已回编排页</div>} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>,
      );
    });
    await settle();

    expect(host.textContent).toContain('组卷数据加载失败');
    const retryBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('重新加载'))!;
    await act(async () => {
      retryBtn.click();
    });
    await settle();

    expect(host.textContent).toContain('课后作业组卷');
    // 解除试卷 #2 被作业引用的限制以便直接点「发布作业」(改用新卷:清空 paperId 场景另测或直接新建)
  });

  it('新建课后作业默认 publishStrategy=immediate，点击发布作业提示「课后作业已立即发布给本班学生」', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <ToastProvider>
          <MemoryRouter initialEntries={['/lessons/4/paper']}>
            <Routes>
              <Route path="/lessons/:id/paper" element={<PaperBuilderPage />} />
              <Route path="/lessons/:id/arrange" element={<div data-testid="arrange-back">已回编排页</div>} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>,
      );
    });
    await settle();

    // 选一道题
    const pickBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('继续从题库选题'))!;
    await act(async () => {
      pickBtn.click();
    });
    await settle();
    const dialog = document.querySelector('[role="dialog"]')!;
    const addBtn = [...dialog.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('加入'))!;
    await act(async () => {
      addBtn.click();
    });
    await settle();

    const publishBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === '发布作业')!;
    await act(async () => {
      publishBtn.click();
    });
    await settle();

    expect(document.body.textContent).toContain('课后作业已立即发布给本班学生');
    expect(host.querySelector('[data-testid="arrange-back"]')).toBeTruthy();
  });
});

describe('Shell 自助修改密码 & LoginPage 跨端链接', () => {
  it('原密码错误(401)显示「原密码错误」且绝不触发全局登出；正确原密码改密成功', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <ToastProvider>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<Shell />}>
                <Route index element={<div>工作台正文</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ToastProvider>,
      );
    });
    await settle();

    // 验证侧栏两大语义分组渲染正确
    expect(host.textContent).toContain('日 常 教 学');
    expect(host.textContent).toContain('备 课 资 产');

    const openBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === '修改密码')!;
    await act(async () => {
      openBtn.click();
    });
    await settle();

    const dialog = document.querySelector('[role="dialog"]')!;
    const pwdInputs = [...dialog.querySelectorAll<HTMLInputElement>('input[type="password"]')];
    const setVal = (el: HTMLInputElement, val: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };

    await act(async () => {
      setVal(pwdInputs[0], 'WrongOld@123');
      setVal(pwdInputs[1], 'NewPass@1234');
      setVal(pwdInputs[2], 'NewPass@1234');
    });
    const confirmBtn = [...dialog.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('确认修改'))!;
    await act(async () => {
      confirmBtn.click();
    });
    await settle();

    expect(dialog.textContent).toContain('原密码错误');
    expect(unauthorizedCount).toBe(0);
    expect(logoutSpy).not.toHaveBeenCalled();

    // 输入正确原密码 Teacher@123 → 改密成功
    await act(async () => {
      setVal(pwdInputs[0], 'Teacher@123');
    });
    await act(async () => {
      confirmBtn.click();
    });
    await settle();
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });

  it('生产模式下 LoginPage 指向 /admin/login 与 /，且移除短信登录码旧文案', async () => {
    expect(rolePortalHref('admin', false)).toBe('/admin/login');
    expect(rolePortalHref('student', false)).toBe('/');

    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <MemoryRouter>
          <LoginPage isDev={false} />
        </MemoryRouter>,
      );
    });
    await settle();

    const tabs = [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    await act(async () => {
      tabs.find((t) => t.textContent === '管理员')!.click();
    });
    expect(host.querySelector('a')?.getAttribute('href')).toBe('/admin/login');
    expect(host.textContent).not.toContain('localhost:5173');

    await act(async () => {
      tabs.find((t) => t.textContent === '学生')!.click();
    });
    expect(host.querySelector('a')?.getAttribute('href')).toBe('/');
    expect(host.textContent).toContain('使用学号 + 密码登录');
    expect(host.textContent).not.toContain('登录码');
  });
});
