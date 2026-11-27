// @vitest-environment jsdom
/**
 * Stage 4 · Graph-CAT 图谱二分自适应诊断与 Typst 纸质讲义 PDF 导出单测
 * 覆盖：
 * 1. DiagnosisPage (/diagnosis)：历史诊断列表、学科与题量选择、发起摸底、single/multi/blank 3步自适应收敛跳转报告页、继续摸底
 * 2. DiagnosisReportPage (/diagnosis/:sessionId/report)：综合概览、根源前置断点溯源链、优先提分处方直跳 /kp/:nodeId 双模课、四级掌握星图、导出诊断报告 PDF
 * 3. WrongBookPage (/wrong-book)：纸张规格 A4/B5 切换与导出专属二维码错题周清册 PDF
 * 4. MSW Handlers 端到端链路（createClient + setupServer）
 * 5. 触控 ≥44px（min-h-touch）、0 个 #hex 裸色值、组件内 0 个裸 fetch( 源码扫描兜底
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@jingyun/contracts';
import type {
  DiagnosisNextStateDto,
  DiagnosisReportDto,
  DiagnosisSessionSummaryDto,
  HandoutPdfResultDto,
  WrongBookItemDto,
} from '@jingyun/contracts';
import { ToastProvider } from '@jingyun/ui';

const nav = vi.hoisted(() => vi.fn());
const routeParams = vi.hoisted(() => ({ sessionId: '901' }));
const apiGet = vi.hoisted(() => vi.fn());
const apiPost = vi.hoisted(() => vi.fn());
const apiPut = vi.hoisted(() => vi.fn());

vi.mock('react-router-dom', () => ({
  useNavigate: () => nav,
  useParams: () => routeParams,
}));

vi.mock('../../api', () => ({
  api: { get: apiGet, post: apiPost, put: apiPut },
  errorMessage: (e: unknown, f: string) => (e instanceof Error && e.message ? e.message : f),
  resolveFigureSrc: async (k: string) => k,
}));

import { DiagnosisPage } from '../diagnosis/DiagnosisPage';
import { DiagnosisReportPage } from '../diagnosis/DiagnosisReportPage';
import { WrongBookPage } from '../wrong/WrongBookPage';
import { handlers } from '../../mocks/handlers';
import { resetStore } from '../../mocks/student-store';

async function mountNode(el: React.ReactElement): Promise<HTMLElement> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(<ToastProvider>{el}</ToastProvider>);
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  return host;
}

const mockSessions: DiagnosisSessionSummaryDto[] = [
  {
    id: 901,
    studentId: 4,
    subject: '数学',
    status: 'completed',
    answeredCount: 3,
    correctCount: 1,
    maxQuestions: 8,
    rootGapCount: 1,
    startedAt: '2026-11-25T10:00:00.000Z',
    completedAt: '2026-11-25T10:04:10.000Z',
  },
  {
    id: 902,
    studentId: 4,
    subject: '物理',
    status: 'in_progress',
    answeredCount: 1,
    correctCount: 1,
    maxQuestions: 8,
    rootGapCount: 0,
    startedAt: '2026-11-26T08:00:00.000Z',
    completedAt: null,
  },
];

const step1State: DiagnosisNextStateDto = {
  sessionId: 910,
  status: 'in_progress',
  subject: '数学',
  answeredCount: 0,
  maxQuestions: 8,
  estimatedMasteryAvg: 55,
  currentQuestion: {
    seq: 1,
    questionId: 8101,
    score: 10,
    type: 'single',
    stemLatex: '将直线 $y = 2x + 1$ 向下平移 $3$ 个单位长度后，所得直线的解析式为（  ）',
    figures: [],
    options: [
      { label: 'A', contentLatex: '$y = 2x + 4$' },
      { label: 'B', contentLatex: '$y = 2x - 2$' },
    ],
    correctAnswer: null,
    analysisLatex: null,
    kpNodeId: 104,
    kpCode: 'PEP-19-4',
    kpName: '图象的平移',
  },
  lastFeedback: null,
};

const step2State: DiagnosisNextStateDto = {
  sessionId: 910,
  status: 'in_progress',
  subject: '数学',
  answeredCount: 1,
  maxQuestions: 8,
  estimatedMasteryAvg: 48,
  currentQuestion: {
    seq: 2,
    questionId: 8102,
    score: 10,
    type: 'multi',
    stemLatex: '关于一次函数 $y = -2x + 4$，下列说法正确的有（  ）',
    figures: [],
    options: [
      { label: 'A', contentLatex: '过一、二、四象限' },
      { label: 'B', contentLatex: '交 $y$ 轴于 $(0, 4)$' },
      { label: 'C', contentLatex: '$y$ 随 $x$ 增大而增大' },
    ],
    correctAnswer: null,
    analysisLatex: null,
    kpNodeId: 102,
    kpCode: 'PEP-19-2',
    kpName: '一次函数的图象',
  },
  lastFeedback: {
    questionId: 8101,
    isCorrect: false,
    correctAnswer: { choice: 'B' },
    analysisLatex: '上下平移遵循「上加下减」。',
  },
};

const step3State: DiagnosisNextStateDto = {
  sessionId: 910,
  status: 'in_progress',
  subject: '数学',
  answeredCount: 2,
  maxQuestions: 8,
  estimatedMasteryAvg: 62,
  currentQuestion: {
    seq: 3,
    questionId: 8103,
    score: 10,
    type: 'blank',
    stemLatex: '抛物线 $y = 2(x - 3)^2 + 1$ 的顶点坐标为 ________。',
    figures: [],
    options: [],
    correctAnswer: null,
    analysisLatex: null,
    kpNodeId: 105,
    kpCode: 'PEP-22-1',
    kpName: '二次函数顶点式',
  },
  lastFeedback: {
    questionId: 8102,
    isCorrect: true,
    correctAnswer: { choices: ['A', 'B'] },
    analysisLatex: '性质判断正确。',
  },
};

const completedState: DiagnosisNextStateDto = {
  sessionId: 910,
  status: 'completed',
  subject: '数学',
  answeredCount: 3,
  maxQuestions: 8,
  estimatedMasteryAvg: 66,
  currentQuestion: null,
  lastFeedback: {
    questionId: 8103,
    isCorrect: true,
    correctAnswer: { texts: ['(3,1)'] },
    analysisLatex: '顶点坐标 $(3,1)$。',
  },
};

const mockReport: DiagnosisReportDto = {
  sessionId: 901,
  studentId: 4,
  studentName: '林小满',
  subject: '数学',
  status: 'completed',
  scope: { subject: '数学', grade: '初二/初三', chapter: '函数专题', maxQuestions: 8, candidateNodeCount: 14 },
  answeredCount: 3,
  correctCount: 1,
  totalDurationSec: 69,
  overallScore: 61,
  startedAt: '2026-11-25T10:00:00.000Z',
  completedAt: '2026-11-25T10:04:10.000Z',
  nodes: [
    { nodeId: 102, code: 'PEP-19-2', name: '一次函数的图象', chapter: '第十九章 一次函数', prob: 34, band: 'gap', testedDirect: true },
    { nodeId: 104, code: 'PEP-19-4', name: '图象的平移', chapter: '第十九章 一次函数', prob: 46, band: 'weak', testedDirect: true },
    { nodeId: 103, code: 'PEP-19-3', name: '待定系数法', chapter: '第十九章 一次函数', prob: 68, band: 'partial', testedDirect: false },
    { nodeId: 105, code: 'PEP-22-1', name: '二次函数顶点式', chapter: '第二十二章 二次函数', prob: 88, band: 'mastered', testedDirect: true },
  ],
  rootGaps: [
    {
      rootNodeId: 102,
      rootCode: 'PEP-19-2',
      rootName: '一次函数的图象',
      prob: 34,
      affectedNodes: [
        { nodeId: 104, code: 'PEP-19-4', name: '图象的平移' },
        { nodeId: 105, code: 'PEP-22-1', name: '二次函数顶点式' },
      ],
      reason: '图谱溯源显示「一次函数的图象」为最上游前置薄弱点，影响后续图象平移规律理解。',
    },
  ],
  recommendedPath: [
    { seq: 1, nodeId: 102, code: 'PEP-19-2', name: '一次函数的图象', prob: 34, hasDualLesson: true },
    { seq: 2, nodeId: 104, code: 'PEP-19-4', name: '图象的平移', prob: 46, hasDualLesson: false },
  ],
  history: [
    { step: 1, questionId: 8101, kpNodeId: 104, kpCode: 'PEP-19-4', kpName: '图象的平移', isCorrect: false, timeSpentSec: 22 },
    { step: 2, questionId: 8102, kpNodeId: 102, kpCode: 'PEP-19-2', kpName: '一次函数的图象', isCorrect: false, timeSpentSec: 28 },
    { step: 3, questionId: 8103, kpNodeId: 105, kpCode: 'PEP-22-1', kpName: '二次函数顶点式', isCorrect: true, timeSpentSec: 19 },
  ],
};

describe('Graph-CAT 自适应摸底页 DiagnosisPage (/diagnosis)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    nav.mockReset();
    apiGet.mockReset();
    apiPost.mockReset();
    apiGet.mockImplementation(async (p: string) => {
      if (p === '/student/diagnosis/sessions') return { data: mockSessions };
      if (p === '/student/diagnosis/sessions/{id}/state') return { data: step2State };
      return { data: null };
    });
  });

  it('支持发起摸底并完成 single → multi → blank 3步收敛自动跳报告页', async () => {
    apiPost
      .mockResolvedValueOnce({ data: step1State })
      .mockResolvedValueOnce({ data: step2State })
      .mockResolvedValueOnce({ data: step3State })
      .mockResolvedValueOnce({ data: completedState });

    const host = await mountNode(<DiagnosisPage />);
    expect(host.textContent).toContain('Graph-CAT 图谱二分自适应摸底');
    expect(host.textContent).toContain('查看断点报告');
    expect(host.textContent).toContain('继续摸底');

    // 选择「标准 12 题」并点击「🚀 开始图谱二分摸底」
    const tier12Btn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('标准 12 题'));
    expect(tier12Btn).toBeTruthy();
    await act(async () => {
      tier12Btn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const startBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('开始图谱二分摸底'));
    expect(startBtn).toBeTruthy();
    await act(async () => {
      startBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(apiPost).toHaveBeenNthCalledWith(1, '/student/diagnosis/sessions', {
      body: { subject: '数学', maxQuestions: 12 },
    });
    expect(host.textContent).toContain('第 1 / 8 题');
    expect(host.textContent).toContain('PEP-19-4 · 图象的平移');
    expect(host.textContent).toContain('实时预估掌握率 55%');

    // 第 1 题：单选选 A 提交
    const optA = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').startsWith('A'));
    await act(async () => {
      optA!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const submit1 = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('提交本题并继续'));
    await act(async () => {
      submit1!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(apiPost).toHaveBeenNthCalledWith(
      2,
      '/student/diagnosis/sessions/{id}/answer',
      expect.objectContaining({ params: { id: 910 }, body: expect.objectContaining({ questionId: 8101, response: { choice: 'A' } }) }),
    );
    // 展示上一题错题反馈横幅 + 切换到第 2 题多选
    expect(host.textContent).toContain('上一题回答错误');
    expect(host.textContent).toContain('第 2 / 8 题');
    expect(host.textContent).toContain('PEP-19-2 · 一次函数的图象');

    // 第 2 题：多选 A、B 提交
    const mA = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').startsWith('A'));
    const mB = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').startsWith('B'));
    await act(async () => {
      mA!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      mB!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const submit2 = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('提交本题并继续'));
    await act(async () => {
      submit2!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(apiPost).toHaveBeenNthCalledWith(
      3,
      '/student/diagnosis/sessions/{id}/answer',
      expect.objectContaining({ params: { id: 910 }, body: expect.objectContaining({ questionId: 8102, response: { choices: ['A', 'B'] } }) }),
    );
    expect(host.textContent).toContain('上一题回答正确');
    expect(host.textContent).toContain('第 3 / 8 题');
    expect(host.textContent).toContain('PEP-22-1 · 二次函数顶点式');

    // 第 3 题：填空输入 (3,1) 并提交 → 收敛跳报告页
    const input = host.querySelector<HTMLInputElement>('input[aria-label="第 1 空"]');
    expect(input).toBeTruthy();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input!, '(3,1)');
      input!.dispatchEvent(new Event('input', { bubbles: true }));
      input!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const submit3 = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('提交本题并继续'));
    await act(async () => {
      submit3!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(apiPost).toHaveBeenNthCalledWith(
      4,
      '/student/diagnosis/sessions/{id}/answer',
      expect.objectContaining({ params: { id: 910 }, body: expect.objectContaining({ questionId: 8103, response: { texts: ['(3,1)'] } }) }),
    );
    expect(nav).toHaveBeenCalledWith('/diagnosis/910/report');
  });

  it('历史进行中记录点击「继续摸底」拉取 /state 续测', async () => {
    const host = await mountNode(<DiagnosisPage />);
    const resumeBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === '继续摸底');
    expect(resumeBtn).toBeTruthy();
    await act(async () => {
      resumeBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(apiGet).toHaveBeenCalledWith('/student/diagnosis/sessions/{id}/state', { params: { id: 902 } });
    expect(host.textContent).toContain('PEP-19-2 · 一次函数的图象');
  });
});

describe('诊断星图报告页 DiagnosisReportPage (/diagnosis/:sessionId/report)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    nav.mockReset();
    apiGet.mockReset();
    apiPost.mockReset();
    routeParams.sessionId = '901';
    apiGet.mockResolvedValue({ data: mockReport });
  });

  it('渲染根源断点溯源链、提分处方跳双模课、四级星图与导出诊断报告 PDF', async () => {
    const pdfRes: HandoutPdfResultDto = {
      downloadUrl: 'data:application/pdf;base64,JVBERi0=',
      ossKey: 'handouts/diagnosis/901-A4.pdf',
      filename: '鲸云Graph-CAT断点诊断报告-数学-901-A4.pdf',
      pageCount: 4,
      kind: 'diagnosis_report',
      paperSize: 'A4',
      qrAnchorCode: 'JY-DIAG-901-A4',
    };
    apiPost.mockResolvedValueOnce({ data: pdfRes });

    const host = await mountNode(<DiagnosisReportPage />);
    expect(host.textContent).toContain('数学 · Graph-CAT 知识断点星图报告');
    expect(host.textContent).toContain('🚨 根源前置断点溯源链');
    expect(host.textContent).toContain('PEP-19-2 · 一次函数的图象');
    expect(host.textContent).toContain('受其牵连的下游节点');
    expect(host.textContent).toContain('掌握 (1)');
    expect(host.textContent).toContain('熟悉 (1)');
    expect(host.textContent).toContain('薄弱 (1)');
    expect(host.textContent).toContain('断点 (1)');

    // 点击「🎬 立即学双模课」直跳 /kp/102
    const lessonBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('立即学双模课'));
    expect(lessonBtn).toBeTruthy();
    await act(async () => {
      lessonBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(nav).toHaveBeenCalledWith('/kp/102');

    // 点击「🖨 导出诊断报告 PDF」
    const exportBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('导出诊断报告 PDF'));
    expect(exportBtn).toBeTruthy();
    await act(async () => {
      exportBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(apiPost).toHaveBeenCalledWith('/handouts/pdf', {
      body: { kind: 'diagnosis_report', diagnosisSessionId: 901, paperSize: 'A4' },
    });
    expect(host.textContent).toContain('鲸云Graph-CAT断点诊断报告-数学-901-A4.pdf');
    expect(host.textContent).toContain('共 4 页');
    expect(host.textContent).toContain('JY-DIAG-901-A4');
    const link = host.querySelector<HTMLAnchorElement>('a[download]');
    expect(link?.getAttribute('href')).toBe('data:application/pdf;base64,JVBERi0=');
  });
});

describe('错题本导出专属二维码错题周清册 PDF (WrongBookPage)', () => {
  const wrongItems: WrongBookItemDto[] = [
    {
      id: 1, questionId: 13, type: 'single',
      stemLatex: '将直线 $y=2x+1$ 向下平移 $3$ 个单位',
      analysisLatex: '上加下减',
      wrongCount: 1, correctRedoCount: 0, errorTags: ['图象平移符号'], status: 'open',
      sourceName: '第3讲作业', createdAt: '2026-06-07T10:00:00.000Z', subject: '数学',
    },
    {
      id: 2, questionId: 21, type: 'single',
      stemLatex: '浮力公式 $F_{\\text{浮}}=\\rho_{\\text{液}} g V_{\\text{排}}$',
      analysisLatex: '密度指液体密度',
      wrongCount: 1, correctRedoCount: 0, errorTags: ['浮力公式'], status: 'open',
      sourceName: '浮力练习', createdAt: '2026-06-08T10:00:00.000Z', subject: '物理',
    },
  ];

  beforeEach(() => {
    document.body.innerHTML = '';
    nav.mockReset();
    apiGet.mockReset();
    apiPost.mockReset();
    apiGet.mockImplementation(async (p: string) => {
      if (p === '/student/wrong-book') return { data: { items: wrongItems, total: wrongItems.length } };
      return { data: [] };
    });
  });

  it('支持切换 B5 纸张与筛选学科后导出错题周清册 PDF 并展示结果条', async () => {
    const pdfRes: HandoutPdfResultDto = {
      downloadUrl: 'data:application/pdf;base64,JVBERi0=',
      ossKey: 'handouts/wrong-book/4-B5.pdf',
      filename: '鲸云专属错题周清册-物理-B5.pdf',
      pageCount: 3,
      kind: 'student_wrong_booklet',
      paperSize: 'B5',
      qrAnchorCode: 'JY-WB-4-B5',
    };
    apiPost.mockResolvedValueOnce({ data: pdfRes });

    const host = await mountNode(<WrongBookPage />);

    // 切换纸张为 B5
    const b5Btn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'B5');
    expect(b5Btn).toBeTruthy();
    await act(async () => {
      b5Btn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    // 筛选物理学科
    const phyChip = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').startsWith('物理 ('));
    expect(phyChip).toBeTruthy();
    await act(async () => {
      phyChip!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    // 点击「🖨 导出错题周清册 PDF」
    const exportBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('导出错题周清册 PDF'));
    expect(exportBtn).toBeTruthy();
    await act(async () => {
      exportBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(apiPost).toHaveBeenCalledWith('/handouts/pdf', {
      body: { kind: 'student_wrong_booklet', subject: '物理', paperSize: 'B5' },
    });
    expect(host.textContent).toContain('鲸云专属错题周清册-物理-B5.pdf');
    expect(host.textContent).toContain('共 3 页');
    expect(host.textContent).toContain('JY-WB-4-B5');
    expect(host.textContent).toContain('打开/下载 PDF');
  });
});

describe('MSW Handlers：Stage 4 诊断与讲义 PDF 全链路', () => {
  const server = setupServer(...handlers);
  beforeAll(() => {
    resetStore();
    server.listen({ onUnhandledRequest: 'error' });
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('Graph-CAT 发起 → 3 步作答收敛 → 报告查询 → PDF 生成（含诊断报告与错题册）', async () => {
    const client = createClient({ baseUrl: 'http://localhost/api/v1', getToken: () => 'mock-token-student' });
    const list0 = await client.get('/student/diagnosis/sessions');
    expect(list0.data.some((s) => s.id === 901)).toBe(true);

    const started = await client.post('/student/diagnosis/sessions', { body: { subject: '物理', maxQuestions: 8 } });
    expect(started.data.status).toBe('in_progress');
    const sid = started.data.sessionId;

    const s1 = await client.post('/student/diagnosis/sessions/{id}/answer', {
      params: { id: sid },
      body: { questionId: started.data.currentQuestion!.questionId, response: { choice: 'A' } },
    });
    expect(s1.data.status).toBe('in_progress');
    expect(s1.data.lastFeedback?.isCorrect).toBe(false);

    const s2 = await client.post('/student/diagnosis/sessions/{id}/answer', {
      params: { id: sid },
      body: { questionId: s1.data.currentQuestion!.questionId, response: { choices: ['A', 'B', 'D'] } },
    });
    expect(s2.data.status).toBe('in_progress');
    expect(s2.data.lastFeedback?.isCorrect).toBe(true);

    const s3 = await client.post('/student/diagnosis/sessions/{id}/answer', {
      params: { id: sid },
      body: { questionId: s2.data.currentQuestion!.questionId, response: { texts: ['3'] } },
    });
    expect(s3.data.status).toBe('completed');

    const report = await client.get('/student/diagnosis/sessions/{id}/report', { params: { id: sid } });
    expect(report.data.subject).toBe('物理');
    expect(report.data.rootGaps.length).toBeGreaterThan(0);

    const pdf1 = await client.post('/handouts/pdf', {
      body: { kind: 'diagnosis_report', diagnosisSessionId: sid, paperSize: 'A4' },
    });
    expect(pdf1.data.downloadUrl).toMatch(/^data:application\/pdf;base64,/);
    expect(pdf1.data.qrAnchorCode).toContain(`JY-DIAG-${sid}-A4`);

    const pdf2 = await client.post('/handouts/pdf', {
      body: { kind: 'student_wrong_booklet', subject: '数学', paperSize: 'B5' },
    });
    expect(pdf2.data.paperSize).toBe('B5');
    expect(pdf2.data.filename).toContain('数学');
  });
});

describe('Stage 4 规范兜底：min-h-touch / 0 个 #hex / 0 个裸 fetch(', () => {
  it('新增与修改的页面及组件均符合触控、色值与请求规范', () => {
    const srcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const targets = [
      path.join(srcRoot, 'pages/diagnosis'),
      path.join(srcRoot, 'pages/wrong/WrongBookPage.tsx'),
      path.join(srcRoot, 'pages/today/TodayPage.tsx'),
      path.join(srcRoot, 'pages/kp/KpCatalogPage.tsx'),
      path.join(srcRoot, 'pages/report/ReportPage.tsx'),
      path.join(srcRoot, 'components/HandoutPdfBanner.tsx'),
    ];
    const files: string[] = [];
    const walk = (p: string) => {
      if (statSync(p).isDirectory()) {
        for (const f of readdirSync(p)) walk(path.join(p, f));
      } else if (p.endsWith('.tsx')) {
        files.push(p);
      }
    };
    targets.forEach(walk);
    expect(files.length).toBeGreaterThanOrEqual(7);

    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/<(Button|button)\b/g)) {
        const windowSrc = src.slice(m.index, (m.index ?? 0) + 260);
        expect(windowSrc, `${path.basename(f)} 存在缺少 min-h-touch 的 <${m[1]}>`).toMatch(/min-h-touch/);
      }
      expect(src, `${path.basename(f)} 不应包含 #hex 裸色值`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${path.basename(f)} 不应包含裸 fetch(`).not.toMatch(/\bfetch\s*\(/);
    }
  });
});
