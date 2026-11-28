// @vitest-environment jsdom
/**
 * 管理端审查整改综合单测:
 * 1) Courses.tsx:支持 <Pager> 翻页访问第 51+ 门课程,且加载失败与空课程状态严格区分;
 * 2) Students.tsx:「编辑」按钮打开弹窗调用 PUT /admin/students/{id} 修改姓名/年级/家长手机/在读课程;
 * 3) RosterModal.tsx:透传后端 409 冲突提示而非笼统「添加失败」;
 * 4) AiConfig.tsx & labels.ts:并发上限校验收敛为 1–64,OVER_POLICY_LABEL.disable_qa 文案更新;
 * 5) Shell.tsx 自助改密 + api.ts + LoginPage.tsx:原密码 401 不清登录态,生产模式跨端链接走 /teacher/login 与 /。
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { ToastProvider } from '@jingyun/ui';
import * as D from '../../mocks/data';
import { handlers } from '../../mocks/handlers';
import { OVER_POLICY_LABEL } from '../../lib/labels';

let unauthorizedCount = 0;
vi.mock('../../api', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../api')>();
  const { createClient } = await import('@jingyun/contracts');
  let suppress = 0;
  const raw = createClient({
    baseUrl: 'http://localhost/api/v1',
    getToken: () => 'mock-token-admin',
    onUnauthorized: () => {
      if (suppress > 0) return;
      unauthorizedCount += 1;
    },
    fetchImpl: (...args: Parameters<typeof fetch>) => globalThis.fetch(...args),
  });
  return {
    ...orig,
    api: {
      ...raw,
      put: (async (path: unknown, args?: unknown) => {
        const callPut = raw.put as (p: unknown, a?: unknown) => Promise<unknown>;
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
      me: D.ME_ADMIN,
      ready: true,
      loginWithPassword: vi.fn(),
      logout: logoutSpy,
    }),
  };
});

import { Courses } from '../Courses';
import { Students } from '../Students';
import { AiConfig } from '../AiConfig';
import { Shell } from '../Shell';
import { LoginPage, rolePortalHref } from '../LoginPage';
import { RosterModal } from '../../components/RosterModal';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

let root: Root | null = null;
const origStudent0 = { ...D.students[0], courses: [...D.students[0].courses] };
const origCourse2Members = [...(D.courseMembers[2] ?? [])];

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  server.resetHandlers();
  unauthorizedCount = 0;
  logoutSpy.mockReset();
  Object.assign(D.students[0], { ...origStudent0, courses: [...origStudent0.courses] });
  D.courseMembers[2] = [...origCourse2Members];
});

async function settle(rounds = 10): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 15));
    for (let i = 0; i < rounds; i += 1) await Promise.resolve();
  });
}

const setInputValue = (el: HTMLInputElement, val: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  setter.call(el, val);
  el.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('Courses · 分页可达第 51+ 门课 & 错误态区分空态', () => {
  it('加载失败显示「课程列表加载失败」重试态，而非「还没有课程」', async () => {
    server.use(
      http.get('*/api/v1/admin/courses', () =>
        HttpResponse.json({ code: 5000, message: 'boom' }, { status: 500 }),
      ),
    );
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(<ToastProvider><Courses /></ToastProvider>);
    });
    await settle();

    expect(host.textContent).toContain('课程列表加载失败');
    expect(host.textContent).not.toContain('还没有课程');
  });

  it('55 门课程通过 <Pager> 翻到第 5 页可查看第 51–55 门课', async () => {
    const manyCourses = Array.from({ length: 55 }, (_, i) => ({
      ...D.courses[0],
      id: i + 1,
      name: `测试课程-${i + 1}`,
    }));
    server.use(
      http.get('*/api/v1/admin/courses', ({ request }) => {
        const url = new URL(request.url);
        const page = Number(url.searchParams.get('page') ?? 1);
        const size = Number(url.searchParams.get('size') ?? 12);
        return HttpResponse.json({
          code: 0,
          message: 'ok',
          data: { items: manyCourses.slice((page - 1) * size, page * size), total: manyCourses.length },
        });
      }),
    );

    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(<ToastProvider><Courses /></ToastProvider>);
    });
    await settle();

    expect(host.textContent).toContain('测试课程-1');
    expect(host.textContent).toContain('共 55 条');

    const page5Btn = [...host.querySelectorAll('button')].find((b) => b.textContent === '5')!;
    await act(async () => {
      page5Btn.click();
    });
    await settle();

    expect(host.textContent).toContain('测试课程-51');
    expect(host.textContent).toContain('测试课程-55');
  });
});

describe('Students · 编辑学生 & RosterModal 409 错误透传', () => {
  it('点击「编辑」修改学生姓名/年级/家长手机/报名课程并经 PUT /admin/students/{id} 生效', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(<ToastProvider><Students /></ToastProvider>);
    });
    await settle();

    const firstEditBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === '编辑')!;
    await act(async () => {
      firstEditBtn.click();
    });
    await settle();

    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('编辑学生');
    const nameInput = dialog.querySelector<HTMLInputElement>('input[placeholder="学生姓名"]')!;
    const phoneInput = dialog.querySelector<HTMLInputElement>('input[placeholder="家长联系电话"]')!;
    const gradeSelect = dialog.querySelector<HTMLSelectElement>('select')!;
    const checkboxes = [...dialog.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];

    await act(async () => {
      setInputValue(nameInput, '林小满-已改');
      setInputValue(phoneInput, '13912345678');
      gradeSelect.value = '初三';
      gradeSelect.dispatchEvent(new Event('change', { bubbles: true }));
      // 勾选第 2 门课
      if (checkboxes[1] && !checkboxes[1].checked) checkboxes[1].click();
    });
    await settle();

    const saveBtn = [...dialog.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('保存修改'))!;
    await act(async () => {
      saveBtn.click();
    });
    await settle();

    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(host.textContent).toContain('林小满-已改');
    expect(host.textContent).toContain('初三');
    expect(D.students[0].parentPhone).toBe('13912345678');
    expect(D.students[0].courses.some((c) => c.id === 2)).toBe(true);
  });

  it('RosterModal 入班撞 409 人数上限时展示后端具体错误文案而非通用「添加失败」', async () => {
    server.use(
      http.post('*/api/v1/admin/courses/:id/students', () =>
        HttpResponse.json(
          { code: 4090, message: '课程在册学生不能超过 100 人(本次操作后将达 101 人)' },
          { status: 409 },
        ),
      ),
    );

    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <ToastProvider>
          <RosterModal course={D.courses[1]} onClose={() => {}} onOpenProfile={() => {}} />
        </ToastProvider>,
      );
    });
    await settle();

    const openAddBtn = [...document.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('+ 添加学生'))!;
    await act(async () => {
      openAddBtn.click();
    });
    await settle();

    const dialogs = [...document.querySelectorAll('[role="dialog"]')];
    const subDialog = dialogs[dialogs.length - 1];
    const firstCand = [...subDialog.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('S-0001'))!;
    await act(async () => {
      firstCand.click();
    });
    const confirmBtn = [...subDialog.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('确认添加'))!;
    await act(async () => {
      confirmBtn.click();
    });
    await settle();

    expect(document.body.textContent).toContain('课程在册学生不能超过 100 人');
  });
});

describe('AiConfig 并发上限 64 & labels & Shell 改密 & LoginPage', () => {
  it('OVER_POLICY_LABEL.disable_qa 更新为新口径，AiConfig 拦截并发 > 64', async () => {
    expect(OVER_POLICY_LABEL.disable_qa).toBe('关闭答疑、课件与双模生成(保批改与诊断)');

    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(<ToastProvider><AiConfig /></ToastProvider>);
    });
    await settle();

    expect(host.textContent).toContain('全局并发上限(1–64)');
    const numInput = host.querySelector<HTMLInputElement>('input[type="number"]')!;
    expect(numInput.max).toBe('64');

    await act(async () => {
      setInputValue(numInput, '65');
    });
    const saveBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === '保存配置')!;
    await act(async () => {
      saveBtn.click();
    });
    await settle();

    expect(host.textContent).toContain('并发上限须为 1–64 的整数');
  });

  it('管理员 Shell 自助改密 401 不清 token，且生产模式 LoginPage 指向 /teacher/login 与 /', async () => {
    expect(rolePortalHref('teacher', false)).toBe('/teacher/login');
    expect(rolePortalHref('student', false)).toBe('/');

    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <ToastProvider>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<Shell />}>
                <Route index element={<div>总览正文</div>} />
              </Route>
              <Route path="/login" element={<LoginPage isDev={false} />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>,
      );
    });
    await settle();

    const openBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === '修改密码')!;
    await act(async () => {
      openBtn.click();
    });
    await settle();

    const dialog = document.querySelector('[role="dialog"]')!;
    const pwdInputs = [...dialog.querySelectorAll<HTMLInputElement>('input[type="password"]')];
    await act(async () => {
      setInputValue(pwdInputs[0], 'BadOldPwd');
      setInputValue(pwdInputs[1], 'AdminNew@123');
      setInputValue(pwdInputs[2], 'AdminNew@123');
    });
    const submitBtn = [...dialog.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('确认修改'))!;
    await act(async () => {
      submitBtn.click();
    });
    await settle();

    expect(dialog.textContent).toContain('原密码错误');
    expect(unauthorizedCount).toBe(0);
    expect(logoutSpy).not.toHaveBeenCalled();
  });
});
