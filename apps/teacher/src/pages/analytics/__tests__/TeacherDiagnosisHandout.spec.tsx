// @vitest-environment jsdom
/**
 * Stage 4 · 教师端出版级双版讲义 PDF 导出与学生 Graph-CAT 自适应诊断报告单测：
 * 1. 知识点库 KnowledgePage：三级知识点工具区「🖨 导出纸质讲义 PDF」→ 切换「学生课堂挖空笔记版 / 教师红字批注详案版」与「A4 / B5」→ 生成印刷级 PDF 并展示文件名、页数、qrAnchorCode 与下载链接；
 * 2. 试卷库 PaperLibraryPage：试卷操作区「🖨 导出讲义 PDF」→ 按 paperId 导出整卷讲义 PDF；
 * 3. 学情分析页 AnalyticsPage：选中学生吴佳怡 → 并行拉取 Graph-CAT 自适应诊断记录 → 查看完整诊断报告（根源前置断点链 rootGaps、四级掌握分布、推荐补弱路径）→ 导出诊断报告 PDF & 导出该生专属错题周清册 PDF。
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { GenerateHandoutReq } from '@jingyun/contracts';
import { ToastProvider } from '@jingyun/ui';
import { ME_TEACHER, buildHandoutPdfMock } from '../../../mocks/data';
import { handlers } from '../../../mocks/handlers';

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

vi.mock('../../../auth/AuthProvider', () => ({
  useAuth: () => ({
    me: ME_TEACHER,
    ready: true,
    loginWithPassword: vi.fn(),
    logout: vi.fn(),
  }),
}));

import { KnowledgePage } from '../../knowledge/KnowledgePage';
import { PaperLibraryPage } from '../../paper/PaperLibraryPage';
import { AnalyticsPage } from '../AnalyticsPage';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  server.resetHandlers();
});

async function settle(rounds = 14): Promise<void> {
  await act(async () => {
    for (let i = 0; i < rounds; i += 1) await Promise.resolve();
  });
}

async function mountElement(el: JSX.Element): Promise<HTMLElement> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <ToastProvider>
        <MemoryRouter>{el}</MemoryRouter>
      </ToastProvider>,
    );
  });
  await settle();
  return host;
}

const buttonByText = (host: ParentNode, text: string): HTMLButtonElement => {
  const el = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes(text));
  if (!el) throw new Error(`按钮未找到: ${text}`);
  return el;
};

const click = async (el: Element): Promise<void> => {
  await act(async () => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await settle();
};

describe('Stage 4 · 教师端出版级双版讲义 PDF 导出与学生 Graph-CAT 诊断报告', () => {
  it('知识点库：选择三级知识点导出学生挖空版与教师红字详案版讲义 PDF (A4/B5)', async () => {
    const captured: GenerateHandoutReq[] = [];
    server.use(
      http.post('*/api/v1/handouts/pdf', async ({ request }) => {
        const body = (await request.json()) as GenerateHandoutReq;
        captured.push(body);
        return HttpResponse.json({ code: 0, message: 'ok', data: buildHandoutPdfMock(body) });
      }),
    );

    const host = await mountElement(<KnowledgePage />);

    // 切换到 402「一次函数及其图象与性质」
    await click(buttonByText(host, '一次函数及其图象与性质'));

    // 打开导出弹窗
    await click(buttonByText(host, '导出纸质讲义 PDF'));

    const dialog = host.querySelector('[role="dialog"]')!;
    expect(dialog).toBeTruthy();
    expect(dialog.textContent).toContain('出版级讲义 PDF 导出');
    expect(dialog.textContent).toContain('学生课堂挖空笔记版');
    expect(dialog.textContent).toContain('教师红字批注详案版');

    // 先按默认（学生挖空笔记版 + A4）生成
    await click(buttonByText(dialog, '生成印刷级 PDF'));
    expect(captured[0]).toMatchObject({
      kind: 'lesson_student_blank',
      paperSize: 'A4',
      kpNodeIds: [402],
      subject: '数学',
    });
    expect(dialog.textContent).toContain('学生课堂挖空讲义');
    expect(dialog.textContent).toContain('JY-KP-402-STU-A4');
    const link1 = dialog.querySelector<HTMLAnchorElement>('a[download]')!;
    expect(link1).toBeTruthy();
    expect(link1.textContent).toContain('打开 / 下载 PDF');
    expect(link1.href).toContain('https://oss.example.com/');

    // 切换到「教师红字批注详案版」+「B5 书本尺寸」再生成
    await click(buttonByText(dialog, '教师红字批注详案版'));
    await click(buttonByText(dialog, 'B5 书本尺寸'));
    await click(buttonByText(dialog, '生成印刷级 PDF'));

    expect(captured[1]).toMatchObject({
      kind: 'lesson_teacher_key',
      paperSize: 'B5',
      kpNodeIds: [402],
      subject: '数学',
    });
    expect(dialog.textContent).toContain('教师红字详案讲义');
    expect(dialog.textContent).toContain('JY-KP-402-KEY-B5');
    expect(dialog.textContent).toContain('共 3 页 · B5');
  });

  it('试卷库：按 paperId 导出整卷学生空白作答讲义与教师红字详案 PDF', async () => {
    const captured: GenerateHandoutReq[] = [];
    server.use(
      http.post('*/api/v1/handouts/pdf', async ({ request }) => {
        const body = (await request.json()) as GenerateHandoutReq;
        captured.push(body);
        return HttpResponse.json({ code: 0, message: 'ok', data: buildHandoutPdfMock(body) });
      }),
    );

    const host = await mountElement(<PaperLibraryPage />);
    expect(host.textContent).toContain('第4讲 · 随堂练');

    await click(buttonByText(host, '导出讲义 PDF'));
    const dialog = host.querySelector('[role="dialog"]')!;
    expect(dialog).toBeTruthy();
    expect(dialog.textContent).toContain('试卷整卷讲义');
    expect(dialog.textContent).toContain('第4讲 · 随堂练');

    await click(buttonByText(dialog, '生成印刷级 PDF'));
    expect(captured[0]).toMatchObject({
      kind: 'lesson_student_blank',
      paperSize: 'A4',
      paperId: 1,
    });
    expect(dialog.textContent).toContain('JY-P-1-STU-A4');
    expect(dialog.querySelector('a[download]')?.textContent).toContain('打开 / 下载 PDF');
  });

  it('学情分析页：查看学生 Graph-CAT 根源断点诊断报告并导出诊断报告与错题周清册 PDF', async () => {
    const captured: GenerateHandoutReq[] = [];
    server.use(
      http.post('*/api/v1/handouts/pdf', async ({ request }) => {
        const body = (await request.json()) as GenerateHandoutReq;
        captured.push(body);
        return HttpResponse.json({ code: 0, message: 'ok', data: buildHandoutPdfMock(body) });
      }),
    );

    const host = await mountElement(<AnalyticsPage />);
    expect(host.textContent).toContain('吴佳怡');

    // 点击待关注学生「吴佳怡」
    await click(buttonByText(host, '吴佳怡'));

    // 展示 Graph-CAT 自适应知识诊断记录与「导出该生专属错题周清册 PDF」按钮
    expect(host.textContent).toContain('Graph-CAT 自适应知识诊断记录');
    expect(host.textContent).toContain('根源断点 2 处');
    expect(host.textContent).toContain('导出该生专属错题周清册 PDF');

    // 1. 导出该生专属错题周清册 PDF
    await click(buttonByText(host, '导出该生专属错题周清册 PDF'));
    expect(captured[0]).toMatchObject({
      kind: 'student_wrong_booklet',
      studentId: 6,
    });
    expect(host.textContent).toContain('专属错题周清册-数学-吴佳怡-A4.pdf');
    expect(host.textContent).toContain('JY-WB-6-A4');

    // 2. 点击「查看断点报告」打开完整 Graph-CAT 诊断报告 Modal
    await click(buttonByText(host, '查看断点报告'));
    const dialog = host.querySelector('[role="dialog"]')!;
    expect(dialog).toBeTruthy();
    expect(dialog.textContent).toContain('Graph-CAT 诊断报告 · 吴佳怡');
    expect(dialog.textContent).toContain('根源前置断点链 (2)');
    expect(dialog.textContent).toContain('平面直角坐标系与点的坐标');
    expect(dialog.textContent).toContain('受影响后续知识链');
    expect(dialog.textContent).toContain('四级掌握分布');
    expect(dialog.textContent).toContain('已掌握');
    expect(dialog.textContent).toContain('待巩固');
    expect(dialog.textContent).toContain('偏弱');
    expect(dialog.textContent).toContain('前置断点');
    expect(dialog.textContent).toContain('推荐补弱路径');

    // 3. 在诊断报告 Modal 内点击「导出诊断报告 PDF」
    await click(buttonByText(dialog, '导出诊断报告 PDF'));
    expect(captured[1]).toMatchObject({
      kind: 'diagnosis_report',
      diagnosisSessionId: 9001,
    });
    expect(dialog.textContent).toContain('GraphCAT诊断报告-数学-吴佳怡-会话9001-A4.pdf');
    expect(dialog.textContent).toContain('JY-DR-9001-A4');
    expect(dialog.textContent).toContain('有效期 10 分钟');
    expect(dialog.querySelector('a[download]')?.textContent).toContain('打开 / 下载 PDF');
  });

  it('C-6：适配 MasteryBand=untested 未测节点不计入薄弱，以及 HandoutPdfResultDto.degraded 温和提示', async () => {
    server.use(
      http.get('*/api/v1/student/diagnosis/sessions/:id/report', () =>
        HttpResponse.json({
          code: 0,
          message: 'ok',
          data: {
            sessionId: 9001,
            studentId: 6,
            studentName: '吴佳怡',
            subject: '数学',
            status: 'completed',
            scope: { subject: '数学', maxQuestions: 8, candidateNodeCount: 2 },
            answeredCount: 1,
            correctCount: 1,
            totalDurationSec: 60,
            overallScore: 85,
            startedAt: '2026-06-10T09:10:00.000Z',
            completedAt: '2026-06-10T09:11:00.000Z',
            nodes: [
              {
                nodeId: 401,
                code: 'MATH-KB-11-01-K01',
                name: '平面直角坐标系与点的坐标',
                chapter: '第十一章',
                prob: 85,
                band: 'mastered',
                testedDirect: true,
              },
              {
                nodeId: 499,
                code: 'MATH-KB-12-99-K01',
                name: '拓展未抽测节点',
                chapter: '第十二章',
                prob: 50,
                band: 'untested',
                testedDirect: false,
              },
            ],
            rootGaps: [],
            recommendedPath: [],
            history: [],
          },
        }),
      ),
      http.post('*/api/v1/handouts/pdf', async ({ request }) => {
        const body = (await request.json()) as GenerateHandoutReq;
        return HttpResponse.json({
          code: 0,
          message: 'ok',
          data: {
            ...buildHandoutPdfMock(body),
            degraded: true,
            degradedQuestionIds: [12, 18],
          },
        });
      }),
    );

    const host = await mountElement(<AnalyticsPage />);
    await click(buttonByText(host, '吴佳怡'));
    await click(buttonByText(host, '查看断点报告'));

    const dialog = host.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('1 个已评估节点');
    expect(dialog.textContent).toContain('另有 1 个节点未抽测（不计入薄弱）');
    expect(dialog.textContent).toContain('本轮未覆盖抽测');

    await click(buttonByText(dialog, '导出诊断报告 PDF'));
    expect(dialog.querySelector('[data-testid="handout-degraded-notice"]')?.textContent).toContain(
      '温和提示',
    );
    expect(dialog.textContent).toContain('#12、#18');
    expect(dialog.textContent).toContain('有效期 10 分钟');
  });

  it('P1：学情分析页加载全班在册名单(/admin/courses/{id}/roster)，支持选择非「需关注」在册学生下钻并导出周清册', async () => {
    const captured: GenerateHandoutReq[] = [];
    server.use(
      http.post('*/api/v1/handouts/pdf', async ({ request }) => {
        const body = (await request.json()) as GenerateHandoutReq;
        captured.push(body);
        return HttpResponse.json({ code: 0, message: 'ok', data: buildHandoutPdfMock(body) });
      }),
    );

    const host = await mountElement(<AnalyticsPage />);
    // 全班 12 名在册学生全部列出;吴佳怡带「需关注」标签,非需关注学生林小满(id=4)亦可选
    expect(host.textContent).toContain('全部在册 (12)');
    expect(host.textContent).toContain('林小满');

    await click(buttonByText(host, '林小满'));
    expect(host.textContent).toContain('林小满 · 近 30 天');
    expect(host.textContent).toContain('Graph-CAT 自适应知识诊断记录');

    await click(buttonByText(host, '导出该生专属错题周清册 PDF'));
    expect(captured[0]).toMatchObject({
      kind: 'student_wrong_booklet',
      studentId: 4,
    });
  });
});
