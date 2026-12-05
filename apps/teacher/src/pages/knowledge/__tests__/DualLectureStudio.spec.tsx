// @vitest-environment jsdom
/**
 * Stage 3 · 教师端同源双模课工坊、以学生视角预览、题库双模讲题与课堂双模控场单测：
 * 1. 知识点库 KpDualLessonPanel：生成八母版双模课（含皮肤与侧重）→ 播放器预览 → 发布至课堂与学生端；
 * 2. 「👁 以学生视角预览」弹窗：紫色预览提示条 + 双模播放器 + 知识点导读 + 前置掌握链 + 典例自测；
 * 3. 题库 BankList + QuestionExplainerModal：打开「双模讲题」→ 生成 T6 审题三色拆解讲解 → 发布；
 * 4. 实时课堂监控页 MonitorPage：策略切换 + 画面指定下发 `view_mode` 控制帧，非 live/paused 态禁用。
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { ClassControl, ClassSnapshot, KpLessonDto } from '@jingyun/contracts';
import { ToastProvider } from '@jingyun/ui';
import { buildKpLessonScript, kpNodes, lessons } from '../../../mocks/data';
import { handlers } from '../../../mocks/handlers';
import type { MonitorHandlers, MonitorSource } from '../../monitor/source';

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

const monitorControlCalls: ClassControl[] = [];
let mockSnapshotStatus: 'live' | 'paused' | 'ended' | 'scheduled' = 'live';
let mockSnapshotViewMode: 'ppt' | 'split' | 'board' = 'split';
let mockSnapshotViewPolicy: 'follow_teacher' | 'student_free' = 'student_free';
let activeMonitorHandlers: MonitorHandlers | null = null;

vi.mock('../../monitor/source', () => ({
  createMonitorSource: (): MonitorSource => ({
    connect(h) {
      activeMonitorHandlers = h;
      const snap: ClassSnapshot = {
        session: {
          id: 99,
          status: mockSnapshotStatus,
          lessonTitle: '第4讲 · 一次函数的图象平移',
          segments: [
            { seq: 1, type: 'lecture', durationMin: 35 },
            { seq: 2, type: 'practice', durationMin: 30 },
          ],
          currentSegmentSeq: 1,
          elapsedSec: 120,
          mode: {
            guideOnly: true,
            stuckAlertMin: 3,
            lockdown: false,
            syncSegments: false,
            viewMode: mockSnapshotViewMode,
            viewPolicy: mockSnapshotViewPolicy,
          },
        },
        me: {
          segment: 1,
          currentQuestion: null,
          answers: [],
          wrongBookAdded: [],
          aiChatTail: [],
        },
      };
      h.onSnapshot?.(snap);
      return () => {
        activeMonitorHandlers = null;
      };
    },
    control(c) {
      monitorControlCalls.push(c);
      activeMonitorHandlers?.onControl?.(c);
      return true;
    },
  }),
}));

import { KnowledgePage } from '../KnowledgePage';
import { KpDualLessonPanel } from '../components/KpDualLessonPanel';
import { BankList } from '../../bank/BankList';
import { MonitorPage } from '../../monitor/MonitorPage';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  server.resetHandlers();
  monitorControlCalls.length = 0;
  mockSnapshotStatus = 'live';
  mockSnapshotViewMode = 'split';
  mockSnapshotViewPolicy = 'student_free';
});

async function settle(rounds = 12): Promise<void> {
  await act(async () => {
    for (let i = 0; i < rounds; i += 1) await Promise.resolve();
  });
}

function mountElement(el: JSX.Element): HTMLElement {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root!.render(<ToastProvider>{el}</ToastProvider>);
  });
  return host;
}

const buttonByText = (host: ParentNode, text: string): HTMLButtonElement => {
  const el = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes(text));
  if (!el) throw new Error(`按钮未找到: ${text}`);
  return el;
};

describe('Stage 3 · 教师端同源双模工坊、学生视角预览、题库讲题与课堂控场', () => {
  it('知识点库：生成八母版双模课 → 显示模板来源徽标 → 微调当前剧本保存草稿并发布至课堂与学生端', async () => {
    const host = mountElement(
      <MemoryRouter>
        <KnowledgePage />
      </MemoryRouter>,
    );
    await settle();

    // 默认选中首个节点 401「平面直角坐标系与点的坐标」，初始未生成双模课
    expect(host.textContent).toContain('同源双模课工坊');
    expect(host.textContent).toContain('未生成');

    // 选择皮肤「沉浸黑板风」与备课侧重说明
    const skinSelect = host.querySelector<HTMLSelectElement>('select[aria-label="默认幻灯片皮肤"]')!;
    await act(async () => {
      skinSelect.value = 'chalk';
      skinSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const noteInput = host.querySelector<HTMLInputElement>('input[aria-label="备课侧重说明"]')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(noteInput, '重点区分四象限符号规律');
      noteInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    // 点击生成
    await act(async () => {
      buttonByText(host, '生成八母版双模课').click();
    });
    await settle();

    expect(host.textContent).toContain('草稿 · v1');
    expect(host.textContent).toContain('知识图谱结构化模板初稿 · 建议审校微调');
    expect(host.querySelector('[data-testid="dual-mode-lesson-player"]')).toBeTruthy();
    expect(host.textContent).toContain('T1 现象引入');
    expect(host.textContent).toContain('T8 四色收束卡');
    expect(host.textContent).toContain('✓ 发布前静态体检通过（0 缺陷）');

    // 打开「微调当前剧本」修改课程总标题、本页标题、核心主角公式、内容块与旁白并保存草稿
    await act(async () => {
      buttonByText(host, '微调当前剧本').click();
    });
    await settle();

    const editor = host.querySelector('[data-testid="kp-lesson-script-editor"]')!;
    expect(editor).toBeTruthy();

    const setInputValue = (el: HTMLInputElement | HTMLTextAreaElement, val: string) => {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')!.set!;
      setter.call(el, val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };

    await act(async () => {
      setInputValue(editor.querySelector<HTMLInputElement>('input[aria-label="课程总标题"]')!, '平面直角坐标系 · 教师审校精讲版');
      setInputValue(editor.querySelector<HTMLInputElement>('input[aria-label="本页标题"]')!, '生活定位与笛卡尔坐标引入');
      setInputValue(editor.querySelector<HTMLInputElement>('input[aria-label="核心主角公式"]')!, '$$d_x = |b|,\\ d_y = |a|$$');
      setInputValue(editor.querySelector<HTMLTextAreaElement>('textarea[aria-label="内容块 1 正文"]')!, '电影院排号与座位号构成有序数对 $(a,b)$。');
      setInputValue(editor.querySelector<HTMLTextAreaElement>('textarea[aria-label="第 1 拍旁白"]')!, '请同学们先找一找自己在教室里的行列坐标。');
    });
    await settle();

    // 点击「保存草稿」调用 PUT /lecture/kp-lessons/{id}
    await act(async () => {
      buttonByText(editor, '保存草稿').click();
    });
    await settle();

    expect(host.textContent).toContain('平面直角坐标系 · 教师审校精讲版');
    expect(host.textContent).toContain('请同学们先找一找自己在教室里的行列坐标。');

    // 点击「发布双模课」把最新 { title, defaultSkin, script } 一并提交到 publish
    await act(async () => {
      buttonByText(editor, '发布双模课').click();
    });
    await settle();

    expect(host.textContent).toContain('已发布 · v1');
    expect(host.textContent).toContain('生活定位与笛卡尔坐标引入');
  });

  it('知识点库：「👁 以学生视角预览」弹窗真实还原学生自学中心（含未发布草稿）', async () => {
    const host = mountElement(
      <MemoryRouter>
        <KnowledgePage />
      </MemoryRouter>,
    );
    await settle();

    // 切换到 403「待定系数法求一次函数解析式」，先生成一个未发布草稿验证预览含草稿
    await act(async () => {
      buttonByText(host, '待定系数法求一次函数解析式').click();
    });
    await settle();
    await act(async () => {
      buttonByText(host, '生成八母版双模课').click();
    });
    await settle();

    // 点击「👁 以学生视角预览」
    await act(async () => {
      buttonByText(host, '以学生视角预览').click();
    });
    await settle();

    const dialog = host.querySelector('[role="dialog"]')!;
    expect(dialog).toBeTruthy();
    expect(dialog.textContent).toContain('当前为教师以学生视角预览模式（含未发布草稿）');
    expect(dialog.textContent).toContain('未发布草稿（仅预览可见）');
    expect(dialog.querySelector('[data-testid="dual-mode-lesson-player"]')).toBeTruthy();
    expect(dialog.textContent).toContain('直观导读与教材精要');
    expect(dialog.textContent).toContain('前置知识掌握链与侧栏提示');
    expect(dialog.textContent).toContain('关联典例自测');

    // 展开典例自测参考答案
    await act(async () => {
      buttonByText(dialog, '自测核对答案').click();
    });
    await settle();
    expect(dialog.textContent).toContain('参考答案:');
  });

  it('题库页：点击「双模讲题」→ 生成 T6 审题三色拆解双模讲解 → 发布讲解', async () => {
    const host = mountElement(
      <MemoryRouter>
        <BankList />
      </MemoryRouter>,
    );
    await settle();

    const explainBtn = buttonByText(host, '双模讲题');
    await act(async () => {
      explainBtn.click();
    });
    await settle();

    const dialog = host.querySelector('[role="dialog"]')!;
    expect(dialog).toBeTruthy();
    expect(dialog.textContent).toContain('题目双模讲解工坊');
    expect(dialog.textContent).toContain('未生成');

    await act(async () => {
      buttonByText(dialog, '生成三色审题双模讲解').click();
    });
    await settle();

    expect(dialog.textContent).toContain('草稿 · v1');
    expect(dialog.textContent).toContain('T6 审题三色拆解');
    expect(dialog.querySelector('[data-testid="dual-mode-lesson-player"]')).toBeTruthy();

    await act(async () => {
      buttonByText(dialog, '发布讲解').click();
    });
    await settle();

    expect(dialog.textContent).toContain('已发布 · v1');
  });

  it('实时课堂监控页：同步初始快照并发送 view_mode 双模控场指令，ended 状态禁用', async () => {
    mockSnapshotStatus = 'live';
    mockSnapshotViewMode = 'ppt';
    mockSnapshotViewPolicy = 'student_free';
    server.use(
      http.get('*/api/v1/lessons/:id', ({ params }) => {
        const l = lessons.find((x) => x.id === Number(params.id)) ?? lessons[3];
        return HttpResponse.json({ code: 0, message: 'ok', data: { ...l, sessionId: 99 } });
      }),
    );

    const host = mountElement(
      <MemoryRouter initialEntries={['/lessons/4/monitor']}>
        <Routes>
          <Route path="/lessons/:id/monitor" element={<MonitorPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await settle();

    expect(host.textContent).toContain('双模画面控场');
    const freeBtn = buttonByText(host, '学生自由切换');
    const followBtn = buttonByText(host, '全班跟随老师画面');
    const pptBtn = buttonByText(host, '动态 PPT');
    const boardBtn = buttonByText(host, 'AI 白板');

    // 初始态回显来自快照
    expect(freeBtn.getAttribute('aria-pressed')).toBe('true');
    expect(pptBtn.getAttribute('aria-pressed')).toBe('true');

    // 切换策略为 follow_teacher
    await act(async () => {
      followBtn.click();
    });
    await settle();
    expect(monitorControlCalls.at(-1)).toEqual({
      action: 'view_mode',
      viewMode: 'ppt',
      viewPolicy: 'follow_teacher',
      slideSeq: 1,
      beatSeq: 1,
    });
    expect(followBtn.getAttribute('aria-pressed')).toBe('true');

    // 切换画面为 board
    await act(async () => {
      boardBtn.click();
    });
    await settle();
    expect(monitorControlCalls.at(-1)).toEqual({
      action: 'view_mode',
      viewMode: 'board',
      viewPolicy: 'follow_teacher',
      slideSeq: 1,
      beatSeq: 1,
    });
    expect(boardBtn.getAttribute('aria-pressed')).toBe('true');

    // 教师在内嵌主讲同步翻页器点击「下一拍 →」，立即向全班广播最新 slideSeq / beatSeq
    const syncPager = host.querySelector('[data-testid="teacher-sync-pager"]')!;
    expect(syncPager).toBeTruthy();
    await act(async () => {
      buttonByText(syncPager, '下一拍').click();
    });
    await settle();
    expect(monitorControlCalls.at(-1)).toEqual({
      action: 'view_mode',
      viewMode: 'board',
      viewPolicy: 'follow_teacher',
      slideSeq: 1,
      beatSeq: 2,
    });

    // 服务端广播 ended 后，双模画面控场按钮应禁用
    await act(async () => {
      activeMonitorHandlers?.onControl?.({ action: 'end' });
    });
    await settle();
    expect(followBtn.disabled).toBe(true);
    expect(boardBtn.disabled).toBe(true);
  });

  it('发布前静态体检：规范剧本显示绿标，含悬空焦点/过长旁白/内部标识泄漏时可展开逐条修复建议并随微调实时更新', async () => {
    const targetNode = kpNodes.find((n) => n.id === 402) ?? kpNodes[0];

    // 1) 规范剧本：显示绿色通过胶囊，无展开列表
    const cleanLesson: KpLessonDto = {
      id: 901,
      kpNodeId: targetNode.id,
      version: 1,
      status: 'draft',
      title: `${targetNode.name} · 体检通过版`,
      defaultSkin: 'academic',
      script: buildKpLessonScript(targetNode, 'academic'),
      publishedAt: null,
      updatedAt: '2026-12-05T00:00:00Z',
    };

    server.use(
      http.get('*/api/v1/lecture/kp-nodes/:nodeId', () =>
        HttpResponse.json({ code: 0, message: 'ok', data: { lesson: cleanLesson } }),
      ),
    );

    const cleanHost = mountElement(<KpDualLessonPanel node={targetNode} />);
    await settle();

    const cleanStrip = cleanHost.querySelector('[data-testid="kp-script-lint-strip"]');
    expect(cleanStrip).toBeTruthy();
    expect(cleanStrip!.textContent).toContain('✓ 发布前静态体检通过（0 缺陷）');
    expect(cleanHost.querySelector('[data-testid="kp-script-lint-toggle"]')).toBeNull();

    // 卸载第一个实例
    act(() => root?.unmount());
    root = null;
    document.body.innerHTML = '';

    // 2) 含 1 项错误（dangling-focus）+ 2 项建议（overlong-narration + internal-id-leak）的剧本
    const flawedScript = buildKpLessonScript(targetNode, 'academic');
    flawedScript.slides[0].beats[0].focusBlockId = 'ghost-block-99';
    flawedScript.slides[0].beats[1].narration =
      `先按 T1 模板与 focusBlockId 引导阅读：${'讲'.repeat(185)}`;

    const flawedLesson: KpLessonDto = {
      ...cleanLesson,
      id: 902,
      script: flawedScript,
    };

    server.use(
      http.get('*/api/v1/lecture/kp-nodes/:nodeId', () =>
        HttpResponse.json({ code: 0, message: 'ok', data: { lesson: flawedLesson } }),
      ),
    );

    const host = mountElement(<KpDualLessonPanel node={targetNode} />);
    await settle();

    const toggle = host.querySelector<HTMLButtonElement>('[data-testid="kp-script-lint-toggle"]')!;
    expect(toggle).toBeTruthy();
    expect(toggle.textContent).toContain('体检发现 1 项错误 / 2 项建议');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(host.querySelector('[data-testid="kp-script-lint-list"]')).toBeNull();

    // 点击徽标展开逐条体检清单
    await act(async () => {
      toggle.click();
    });
    await settle();

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const list = host.querySelector('[data-testid="kp-script-lint-list"]')!;
    expect(list).toBeTruthy();
    const items = list.querySelectorAll('li');
    expect(items.length).toBe(3);
    expect(list.textContent).toContain('第 1 页 · 第 1 拍');
    expect(list.textContent).toContain('ghost-block-99');
    expect(list.textContent).toContain('第 1 页 · 第 2 拍');
    expect(list.textContent).toContain('单拍旁白偏长');
    expect(list.textContent).toContain('focusBlockId');
    expect(list.textContent).toContain('T1');
    expect(list.textContent).toContain('修复建议：');

    // 打开微调面板修正第 2 拍旁白后，建议项实时归零（仅剩 1 项焦点错误）
    await act(async () => {
      buttonByText(host, '微调当前剧本').click();
    });
    await settle();

    const editor = host.querySelector('[data-testid="kp-lesson-script-editor"]')!;
    const beat2Input = editor.querySelector<HTMLTextAreaElement>('textarea[aria-label="第 2 拍旁白"]')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
      setter.call(beat2Input, '抓住斜率与截距对一次函数图象的控制规律。');
      beat2Input.dispatchEvent(new Event('input', { bubbles: true }));
      beat2Input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await settle();

    expect(toggle.textContent).toContain('体检发现 1 项错误 / 0 项建议');
    expect(host.querySelectorAll('[data-testid="kp-script-lint-list"] li').length).toBe(1);
  });
});
