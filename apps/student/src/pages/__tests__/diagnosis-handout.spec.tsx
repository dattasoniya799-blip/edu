// @vitest-environment jsdom
/**
 * Stage 4 · Graph-CAT 图谱二分自适应诊断与 Typst 纸质讲义 PDF 导出单测
 * 覆盖：
 * 1. DiagnosisPage (/diagnosis)：年级·章节选择器（GET /student/kp/catalog?subject=...&limit=1）、「这道题我不会（跳过）」、防泄题简洁反馈条、3步收敛跳报告页
 * 2. DiagnosisReportPage (/diagnosis/:sessionId/report)：过滤 untested 未测节点、通俗「掌握度评估」、消灭灰色死路胶囊（Link 直达双模课或五三导读）、PDF 导出与 degraded 温和提示
 * 3. WrongBookPage (/wrong-book)：纸张规格 A4/B5 切换与导出专属二维码错题周清册 PDF
 * 4. MSW Handlers 端到端链路（未知学科 400、默认 maxQuestions=12、skipped:true、untested）
 * 5. 触控 ≥44px（min-h-touch）、0 个 #hex / rgb() 裸色值、组件内 0 个裸 fetch(、api.ts AiQaRequestDto 收口扫描
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, createClient } from '@jingyun/contracts';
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
  Link: ({ to, className, children }: { to: string; className?: string; children: ReactNode }) => (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        e.preventDefault();
        nav(to);
      }}
    >
      {children}
    </a>
  ),
}));

vi.mock('../../api', () => ({
  api: { get: apiGet, post: apiPost, put: apiPut },
  errorMessage: (e: unknown, f: string) => (e instanceof Error && e.message ? e.message : f),
  resolveFigureSrc: async (k: string) => k,
}));

import { DiagnosisPage } from '../diagnosis/DiagnosisPage';
import { DiagnosisReportPage } from '../diagnosis/DiagnosisReportPage';
import { WrongBookPage } from '../wrong/WrongBookPage';
import { buildKpCatalogMock } from '../../mocks/kp-dual-data';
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
  maxQuestions: 12,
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

const step2SkippedState: DiagnosisNextStateDto = {
  sessionId: 910,
  status: 'in_progress',
  subject: '数学',
  answeredCount: 1,
  maxQuestions: 12,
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
    skipped: true,
    correctAnswer: null,
    analysisLatex: null,
  },
};

const step3State: DiagnosisNextStateDto = {
  sessionId: 910,
  status: 'in_progress',
  subject: '数学',
  answeredCount: 2,
  maxQuestions: 12,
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
    correctAnswer: null,
    analysisLatex: null,
  },
};

const completedState: DiagnosisNextStateDto = {
  sessionId: 910,
  status: 'completed',
  subject: '数学',
  answeredCount: 3,
  maxQuestions: 12,
  estimatedMasteryAvg: 66,
  currentQuestion: null,
  lastFeedback: {
    questionId: 8103,
    isCorrect: false,
    correctAnswer: null,
    analysisLatex: null,
  },
};

const mockReport: DiagnosisReportDto = {
  sessionId: 901,
  studentId: 4,
  studentName: '林小满',
  subject: '数学',
  status: 'completed',
  scope: { subject: '数学', grade: '初三', chapter: '第二十二章 二次函数', maxQuestions: 12, candidateNodeCount: 14 },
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
    { nodeId: 107, code: 'PEP-21-2', name: '一元二次方程求根公式', chapter: '第二十一章 一元二次方程', prob: 50, band: 'untested', testedDirect: false },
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
    { step: 1, questionId: 8101, kpNodeId: 104, kpCode: 'PEP-19-4', kpName: '图象的平移', isCorrect: false, skipped: true, timeSpentSec: 12 },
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
    apiGet.mockImplementation(async (p: string, opts?: { query?: { subject?: string; limit?: number } }) => {
      if (p === '/student/diagnosis/sessions') return { data: mockSessions };
      if (p === '/student/kp/catalog') return { data: buildKpCatalogMock(opts?.query ?? {}) };
      if (p === '/student/diagnosis/sessions/{id}/state') return { data: step2SkippedState };
      return { data: null };
    });
  });

  it('支持按年级·章节选择范围、「这道题我不会（跳过）」、防泄题简洁反馈条与 3 步收敛跳报告页', async () => {
    apiPost
      .mockResolvedValueOnce({ data: step1State })
      .mockResolvedValueOnce({ data: step2SkippedState })
      .mockResolvedValueOnce({ data: step3State })
      .mockResolvedValueOnce({ data: completedState });

    const host = await mountNode(<DiagnosisPage />);
    expect(apiGet).toHaveBeenCalledWith('/student/kp/catalog', { query: { subject: '数学', limit: 1 } });
    expect(host.textContent).toContain('全学科综合摸底');
    expect(host.textContent).toContain('初三·第二十二章 二次函数');

    // 选择「初三·第二十二章 二次函数」章节范围 + 「标准 12 题」
    const chapBtn = [...host.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').includes('初三·第二十二章 二次函数'),
    );
    expect(chapBtn).toBeTruthy();
    await act(async () => {
      chapBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const tier12Btn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('标准 12 题'));
    await act(async () => {
      tier12Btn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const startBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('开始图谱二分摸底'));
    await act(async () => {
      startBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(apiPost).toHaveBeenNthCalledWith(1, '/student/diagnosis/sessions', {
      body: { subject: '数学', grade: '初三', chapter: '第二十二章 二次函数', maxQuestions: 12 },
    });
    expect(host.textContent).toContain('第 1 / 12 题');

    // 第 1 题：点击「这道题我不会（跳过）」→ 传 skipped: true
    const skipBtn = [...host.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').includes('这道题我不会（跳过）'),
    );
    expect(skipBtn).toBeTruthy();
    await act(async () => {
      skipBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(apiPost).toHaveBeenNthCalledWith(
      2,
      '/student/diagnosis/sessions/{id}/answer',
      expect.objectContaining({
        params: { id: 910 },
        body: expect.objectContaining({ questionId: 8101, skipped: true }),
      }),
    );
    // 简洁反馈条不泄题
    expect(host.textContent).toContain('已记为待巩固，正在回溯前置基础');
    expect(host.textContent).not.toContain('正确答案：');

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

    expect(host.textContent).toContain('✓ 作答正确，继续探测进阶节点');
    expect(host.textContent).toContain('第 3 / 12 题');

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

  it('过滤 untested 未测节点、使用通俗「掌握度评估」、处方全站 Link 可点击（无灰色死路胶囊）、PDF 导出展示 degraded 提示', async () => {
    const pdfRes: HandoutPdfResultDto = {
      downloadUrl: 'data:application/pdf;base64,JVBERi0=',
      ossKey: 'handouts/diagnosis/901-A4.pdf',
      filename: '鲸云Graph-CAT断点诊断报告-数学-901-A4.pdf',
      pageCount: 4,
      kind: 'diagnosis_report',
      paperSize: 'A4',
      qrAnchorCode: 'JY-DIAG-901-A4',
      degraded: true,
    };
    apiPost.mockResolvedValueOnce({ data: pdfRes });

    const host = await mountNode(<DiagnosisReportPage />);
    expect(host.textContent).toContain('本次精准检测了 4 个核心与关联先修知识点');
    // untested 节点不进入四级星图与薄弱列表
    expect(host.textContent).toContain('全部 (4)');
    expect(host.textContent).not.toContain('一元二次方程求根公式');
    // 生涩术语「后验」已全面替换为通俗「掌握度评估」
    expect(host.textContent).toContain('掌握度评估 34%');
    expect(host.textContent).not.toContain('后验');
    // 消灭灰色死路胶囊
    expect(host.textContent).not.toContain('双模精讲备课中');

    // 第 1 站（有双模课）与第 2 站（暂无双模课）均为可点击 Link
    const link1 = [...host.querySelectorAll('a')].find((a) => (a.textContent ?? '').includes('去听双模精讲课'));
    const link2 = [...host.querySelectorAll('a')].find((a) => (a.textContent ?? '').includes('去学五三知识精要与典例'));
    expect(link1?.getAttribute('href')).toBe('/kp/102');
    expect(link2?.getAttribute('href')).toBe('/kp/104');

    await act(async () => {
      link2!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(nav).toHaveBeenCalledWith('/kp/104');

    // 导出诊断报告 PDF（验证 degraded=true 温和提示与 10 分钟有效期说明）
    const exportBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('导出诊断报告 PDF'));
    await act(async () => {
      exportBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(apiPost).toHaveBeenCalledWith('/handouts/pdf', {
      body: { kind: 'diagnosis_report', diagnosisSessionId: 901, paperSize: 'A4' },
    });
    expect(host.textContent).toContain('10 分钟内有效');
    expect(host.textContent).toContain('部分超纲公式已转为纯文本排版');
    expect(host.textContent).toContain('重新生成');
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
      degraded: false,
    };
    apiPost.mockResolvedValueOnce({ data: pdfRes });

    const host = await mountNode(<WrongBookPage />);

    const b5Btn = [...host.querySelectorAll('button')].find((b) => b.textContent === 'B5');
    await act(async () => {
      b5Btn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const phyChip = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').startsWith('物理 ('));
    await act(async () => {
      phyChip!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const exportBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('导出错题周清册 PDF'));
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
  afterEach(() => {
    resetStore();
    server.resetHandlers();
  });
  afterAll(() => server.close());

  it('未知学科返回 400；Graph-CAT 默认 maxQuestions=12 → skipped + 作答收敛 → 报告含 untested → PDF 生成', async () => {
    const client = createClient({ baseUrl: 'http://localhost/api/v1', getToken: () => 'mock-token-student' });

    let badStatus: number | undefined;
    try {
      await client.post('/student/diagnosis/sessions', { body: { subject: '生物' } });
    } catch (e) {
      if (e instanceof ApiError) badStatus = e.httpStatus;
    }
    expect(badStatus).toBe(400);

    const started = await client.post('/student/diagnosis/sessions', { body: { subject: '物理' } });
    expect(started.data.status).toBe('in_progress');
    expect(started.data.maxQuestions).toBe(12);
    const sid = started.data.sessionId;

    const s1 = await client.post('/student/diagnosis/sessions/{id}/answer', {
      params: { id: sid },
      body: { questionId: started.data.currentQuestion!.questionId, skipped: true },
    });
    expect(s1.data.status).toBe('in_progress');
    expect(s1.data.lastFeedback?.skipped).toBe(true);
    expect(s1.data.lastFeedback?.correctAnswer).toBeNull();

    const s2 = await client.post('/student/diagnosis/sessions/{id}/answer', {
      params: { id: sid },
      body: { questionId: s1.data.currentQuestion!.questionId, response: { choices: ['A', 'B', 'D'] } },
    });
    expect(s2.data.lastFeedback?.isCorrect).toBe(true);

    const s3 = await client.post('/student/diagnosis/sessions/{id}/answer', {
      params: { id: sid },
      body: { questionId: s2.data.currentQuestion!.questionId, response: { texts: ['3'] } },
    });
    expect(s3.data.status).toBe('completed');

    const report = await client.get('/student/diagnosis/sessions/{id}/report', { params: { id: sid } });
    expect(report.data.subject).toBe('物理');
    expect(report.data.nodes.some((n) => n.band === 'untested')).toBe(true);

    const pdf1 = await client.post('/handouts/pdf', {
      body: { kind: 'diagnosis_report', diagnosisSessionId: sid, paperSize: 'A4' },
    });
    expect(pdf1.data.degraded).toBe(false);
    expect(pdf1.data.downloadUrl).toMatch(/^data:application\/pdf;base64,/);
  });
});

describe('红线兜底：min-h-touch / 0 个 #hex 或 rgb() / 0 个组件裸 fetch / api.ts 契约收口', () => {
  it('修改的页面、组件及 api.ts 均符合协作红线', () => {
    const srcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const targets = [
      path.join(srcRoot, 'pages/diagnosis'),
      path.join(srcRoot, 'pages/kp'),
      path.join(srcRoot, 'pages/classroom'),
      path.join(srcRoot, 'pages/wrong/WrongBookPage.tsx'),
      path.join(srcRoot, 'pages/today/TodayPage.tsx'),
      path.join(srcRoot, 'pages/today/FlashcardDeckCard.tsx'),
      path.join(srcRoot, 'pages/report/ReportPage.tsx'),
      path.join(srcRoot, 'components'),
    ];
    const files: string[] = [];
    const walk = (p: string) => {
      if (statSync(p).isDirectory()) {
        for (const f of readdirSync(p)) {
          if (!f.includes('__tests__')) walk(path.join(p, f));
        }
      } else if (p.endsWith('.tsx')) {
        files.push(p);
      }
    };
    targets.forEach(walk);
    expect(files.length).toBeGreaterThanOrEqual(12);

    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/<(Button|button)\b/g)) {
        const windowSrc = src.slice(m.index, (m.index ?? 0) + 300);
        expect(windowSrc, `${path.basename(f)} 存在缺少 min-h-touch 的 <${m[1]}>`).toMatch(/min-h-touch/);
      }
      const noComments = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(noComments, `${path.basename(f)} 不应包含 #hex 裸色值`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(noComments, `${path.basename(f)} 不应包含 rgb() 裸色值`).not.toMatch(/\brgba?\s*\(/);
      expect(noComments, `${path.basename(f)} 不应包含裸 fetch(`).not.toMatch(/\bfetch\s*\(/);
    }

    const apiSrc = readFileSync(path.join(srcRoot, 'api.ts'), 'utf8');
    expect(apiSrc).toContain('AiQaRequestDto');
    expect(apiSrc).not.toContain('export interface AiQaRequest');
    expect(apiSrc).toContain('streamAiQa');
    expect(apiSrc).toContain('uploadAnswerPhoto');
  });
});
