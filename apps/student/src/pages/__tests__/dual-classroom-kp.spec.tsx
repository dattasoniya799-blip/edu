// @vitest-environment jsdom
/**
 * Stage 3 · 知识库自学中心、双模课堂控场与看双模讲解单测
 * 覆盖：
 * 1. KpCatalogPage（/kp）：学科切换、关键词搜索、章节分组、错误/空态
 * 2. KpHubPage（/kp/:nodeId）：DualModeLessonPlayer 挂载、《53》导读/侧栏/秒测、前置后续跳转、典例自测、举手问小启 SSE 流式答疑
 * 3. 课堂双模与控场：reduceClass view_mode follow_teacher 同步与锁定、LectureSegment 双模与旧课件兼容
 * 4. 错题本 WrongItemCard & 成绩单 ResultView 接入「🎬 看讲解」弹窗 + QuestionExplainerModal 两态
 * 5. MSW handlers 全接口（含未交卷题目 403 防作弊）与 kp/components 目录 min-h-touch 源码扫描
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WrongBookItemDto } from '@jingyun/contracts';
import { ApiError, createClient } from '@jingyun/contracts';
import { ToastProvider } from '@jingyun/ui';

const nav = vi.hoisted(() => vi.fn());
const routeParams = vi.hoisted(() => ({ nodeId: '201' }));
const apiGet = vi.hoisted(() => vi.fn());
const streamAiQaMock = vi.hoisted(() => vi.fn());

vi.mock('react-router-dom', () => ({
  useNavigate: () => nav,
  useParams: () => routeParams,
}));

vi.mock('../../api', () => ({
  api: { get: apiGet, post: vi.fn(), put: vi.fn() },
  errorMessage: (e: unknown, f: string) => (e instanceof Error && e.message ? e.message : f),
  resolveFigureSrc: async (k: string) => k,
  streamAiQa: streamAiQaMock,
}));

import { KpCatalogPage } from '../kp/KpCatalogPage';
import { KpHubPage } from '../kp/KpHubPage';
import { LectureSegment } from '../classroom/LectureSegment';
import { dualLessonForSegment, initialClassState, reduceClass } from '../classroom/machine';
import type { ClassJoinSnapshot } from '../classroom/types';
import { WrongItemCard } from '../wrong/WrongItemCard';
import { ResultView } from '../homework/ResultView';
import type { AttemptWithQuestions } from '../homework/types';
import { CLASS_COURSEWARE, CLASS_DUAL_LESSONS, CLASS_LESSON_TITLE, CLASS_MODE, CLASS_QUESTIONS, CLASS_SEGMENTS, CLASS_SESSION_ID } from '../../mocks/class-data';
import { getKpHubMock, getQuestionExplainerMock, kpCatalogItems } from '../../mocks/kp-dual-data';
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

describe('知识库目录 KpCatalogPage (/kp)', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    nav.mockReset();
    apiGet.mockReset();
    apiGet.mockImplementation(async (_path: string, opts?: { query?: { subject?: string; keyword?: string } }) => {
      const subject = opts?.query?.subject ?? '';
      const keyword = (opts?.query?.keyword ?? '').toLowerCase();
      let items = kpCatalogItems;
      if (subject) items = items.filter((i) => i.subject === subject);
      if (keyword) items = items.filter((i) => i.name.toLowerCase().includes(keyword));
      return { data: { subjects: ['数学', '物理', '化学'], items } };
    });
  });

  it('按章节渲染《53》条目卡片，支持学科切换、搜索与点击跳转', async () => {
    const host = await mountNode(<KpCatalogPage />);
    expect(host.textContent).toContain('阿基米德原理');
    expect(host.textContent).toContain('二次函数顶点式');
    expect(host.textContent).toContain('🎬 双模精讲课');
    expect(host.textContent).toContain('第十章 浮力');

    // 切换物理学科
    const phyBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === '物理');
    expect(phyBtn).toBeTruthy();
    await act(async () => {
      phyBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(apiGet).toHaveBeenLastCalledWith('/student/kp/catalog', { query: { subject: '物理' } });
    expect(host.textContent).toContain('阿基米德原理');
    expect(host.textContent).not.toContain('二次函数顶点式');

    // 点击卡片进入 /kp/201
    const cardBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('阿基米德原理'));
    expect(cardBtn).toBeTruthy();
    await act(async () => {
      cardBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(nav).toHaveBeenCalledWith('/kp/201');
  });

  it('加载失败时渲染重试按钮并可重新加载', async () => {
    apiGet.mockRejectedValueOnce(new Error('网络超时'));
    const host = await mountNode(<KpCatalogPage />);
    expect(host.textContent).toContain('知识库加载失败');
    const retryBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === '重新加载');
    expect(retryBtn).toBeTruthy();
    await act(async () => {
      retryBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(host.textContent).toContain('阿基米德原理');
  });
});

describe('知识点自学中心 KpHubPage (/kp/:nodeId) 与举手问小启', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    nav.mockReset();
    apiGet.mockReset();
    streamAiQaMock.mockReset();
    routeParams.nodeId = '201';
    apiGet.mockImplementation(async (_path: string, opts?: { params?: { nodeId?: number } }) => {
      const hub = getKpHubMock(opts?.params?.nodeId ?? 201);
      return { data: hub };
    });
    streamAiQaMock.mockImplementation(async (_body, handlers: { onDelta: (t: string) => void; onDone?: (id: string) => void }) => {
      handlers.onDelta('先回忆阿基米德原理公式：');
      handlers.onDelta('$F_{\\text{浮}} = \\rho_{\\text{液}} g V_{\\text{排}}$。');
      handlers.onDone?.('req-kp-1');
    });
  });

  it('挂载 DualModeLessonPlayer、《53》精华导读、前置胶囊跳转、典例核对与举手 SSE 答疑', async () => {
    const host = await mountNode(<KpHubPage />);
    expect(host.textContent).toContain('阿基米德原理与浮力计算');
    expect(host.textContent).toContain('一句话直观理解');
    expect(host.textContent).toContain('图解核心要点');
    expect(host.textContent).toContain('易错与拓展侧栏');

    // 秒测答案展开
    const quickBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === '查看秒测答案');
    expect(quickBtn).toBeTruthy();
    await act(async () => {
      quickBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(host.textContent).toContain('浓盐水');

    // 典例核对答案
    const exBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === '核对答案与解析');
    expect(exBtn).toBeTruthy();
    await act(async () => {
      exBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(host.textContent).toContain('标准答案：');

    // 前置节点胶囊跳转
    const prereqBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('浮力的产生原因与影响因素'));
    expect(prereqBtn).toBeTruthy();
    await act(async () => {
      prereqBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(nav).toHaveBeenCalledWith('/kp/202');

    // 举手问小启抽屉 + SSE 流式提问
    const handUpBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('举手问小启'));
    expect(handUpBtn).toBeTruthy();
    await act(async () => {
      handUpBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(host.textContent).toContain('当前定位：第 1 页 · 第 1 拍');

    const chip = [...host.querySelectorAll('button')].find((b) => b.textContent === '这一步没听懂');
    expect(chip).toBeTruthy();
    await act(async () => {
      chip!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(streamAiQaMock).toHaveBeenCalledWith(
      expect.objectContaining({ kpNodeId: 201, slideSeq: 1, beatSeq: 1, message: '这一步没听懂' }),
      expect.any(Object),
    );
    expect(host.textContent).toContain('先回忆阿基米德原理公式');
  });
});

describe('实时课堂双模播放与 follow_teacher 控场同步', () => {
  const snapWithDual: ClassJoinSnapshot = {
    session: {
      id: CLASS_SESSION_ID,
      status: 'live',
      lessonTitle: CLASS_LESSON_TITLE,
      segments: CLASS_SEGMENTS,
      currentSegmentSeq: 2,
      elapsedSec: 60,
      mode: CLASS_MODE,
    },
    me: { segment: 2, currentQuestion: null, answers: [], wrongBookAdded: [], aiChatTail: [] },
    questions: CLASS_QUESTIONS,
    courseware: CLASS_COURSEWARE,
    dualLessons: CLASS_DUAL_LESSONS,
  };

  it('reduceClass: follow_teacher 强制同步视图模式/页码/节拍且拦截学生本地切换；student_free 恢复自由切换', () => {
    let s = reduceClass(initialClassState, { type: 'snapshot', snap: snapWithDual, resumed: false });
    expect(s.dualLessons).toHaveLength(1);
    expect(s.viewPolicy).toBe('student_free');
    expect(s.viewMode).toBe('ppt');

    // 自由模式允许切换
    s = reduceClass(s, { type: 'view_mode', viewMode: 'board' });
    expect(s.viewMode).toBe('board');

    // 教师下发 follow_teacher + split + 第 3 页第 2 拍
    s = reduceClass(s, {
      type: 'control',
      control: { action: 'view_mode', viewMode: 'split', viewPolicy: 'follow_teacher', slideSeq: 3, beatSeq: 2 },
    });
    expect(s.viewPolicy).toBe('follow_teacher');
    expect(s.viewMode).toBe('split');
    expect(s.teacherSlideSeq).toBe(3);
    expect(s.teacherBeatSeq).toBe(2);

    // follow_teacher 锁定下学生端切换无效
    s = reduceClass(s, { type: 'view_mode', viewMode: 'ppt' });
    expect(s.viewMode).toBe('split');

    // 教师切回 student_free 后解锁
    s = reduceClass(s, {
      type: 'control',
      control: { action: 'view_mode', viewMode: 'split', viewPolicy: 'student_free' },
    });
    expect(s.viewPolicy).toBe('student_free');
    s = reduceClass(s, { type: 'view_mode', viewMode: 'ppt' });
    expect(s.viewMode).toBe('ppt');
  });

  it('LectureSegment: 有双模剧本时渲染 DualModeLessonPlayer 与控场提示；无剧本时保留旧课件渲染', () => {
    const dual = dualLessonForSegment(CLASS_DUAL_LESSONS, 2);
    const dualHtml = renderToStaticMarkup(
      <ToastProvider>
        <LectureSegment
          pages={CLASS_COURSEWARE}
          dualLesson={dual}
          viewMode="split"
          viewPolicy="follow_teacher"
          onTouch={() => undefined}
          onDone={() => undefined}
        />
      </ToastProvider>,
    );
    expect(dualHtml).toContain('一次函数的图象与平移规律');
    expect(dualHtml).toContain('老师控场中');

    const legacyHtml = renderToStaticMarkup(
      <ToastProvider>
        <LectureSegment pages={CLASS_COURSEWARE} dualLesson={null} onTouch={() => undefined} onDone={() => undefined} />
      </ToastProvider>,
    );
    expect(legacyHtml).toContain('第 1 / 3 页');
    expect(legacyHtml).not.toContain('老师控场中');
  });
});

describe('错题本与交卷成绩单接入「🎬 看讲解」弹窗', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    apiGet.mockReset();
  });

  const wrongItem: WrongBookItemDto = {
    id: 1, questionId: 13, type: 'single',
    stemLatex: '将直线 $y=2x+1$ 向下平移 $3$ 个单位(  )',
    analysisLatex: '上加下减',
    wrongCount: 1, correctRedoCount: 0, errorTags: ['图象平移符号'], status: 'open',
    sourceName: '第3讲作业', createdAt: '2026-06-07T10:00:00.000Z', subject: '数学',
  };

  it('错题卡点击「🎬 看讲解」打开弹窗并渲染双模讲题剧本；未发布时给出友好提示', async () => {
    apiGet.mockResolvedValueOnce({ data: { explainer: getQuestionExplainerMock(13) } });
    const host = await mountNode(<WrongItemCard item={wrongItem} onRedo={() => undefined} />);
    const btn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('看讲解'));
    expect(btn).toBeTruthy();

    await act(async () => {
      btn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(apiGet).toHaveBeenCalledWith('/student/questions/{questionId}/explainer', { params: { questionId: 13 } });
    expect(document.body.textContent).toContain('第 13 题 · 双模审题与推导讲解');

    // 未发布双模讲解时友好降级
    document.body.innerHTML = '';
    apiGet.mockResolvedValueOnce({ data: { explainer: null } });
    const host2 = await mountNode(<WrongItemCard item={{ ...wrongItem, questionId: 17 }} onRedo={() => undefined} />);
    const btn2 = [...host2.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('看讲解'));
    await act(async () => {
      btn2!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(document.body.textContent).toContain('老师暂未发布本题双模动态讲解，请先参考文字解析');
  });

  it('ResultView 仅在非 in_progress 状态显示「🎬 看讲解」按钮', () => {
    const baseAttempt: AttemptWithQuestions = {
      id: 1, assignmentId: 1, status: 'graded', attemptNo: 1,
      startedAt: '2026-06-10T00:00:00.000Z', submittedAt: '2026-06-10T00:10:00.000Z',
      score: 5, objectiveScore: 5, subjectiveScore: null,
      answers: [{ questionId: 13, response: { choice: 'B' }, isCorrect: true, score: 5, flagged: false }],
      questions: [{
        seq: 1, questionId: 13, score: 5, type: 'single',
        stemLatex: '将直线 $y=2x+1$ 平移(  )',
        figures: [], options: [{ label: 'A', contentLatex: '甲' }, { label: 'B', contentLatex: '乙' }],
        correctAnswer: { choice: 'B' }, analysisLatex: '应选 $B$',
      }],
    };
    const gradedHtml = renderToStaticMarkup(<ResultView attempt={baseAttempt} assignment={null} />);
    expect(gradedHtml).toContain('🎬 看讲解');

    const inProgressHtml = renderToStaticMarkup(
      <ResultView attempt={{ ...baseAttempt, status: 'in_progress' }} assignment={null} />,
    );
    expect(inProgressHtml).not.toContain('看讲解');
  });
});

describe('MSW Handlers：/student/kp/* 与 /student/questions/:id/explainer 403 防作弊', () => {
  const server = setupServer(...handlers);
  beforeAll(() => {
    resetStore();
    server.listen({ onUnhandledRequest: 'error' });
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('已交卷/错题题目返回 200，未交卷题目返回 403；kp catalog 与 hub 正常返回', async () => {
    const client = createClient({ baseUrl: 'http://localhost/api/v1', getToken: () => 'mock-token-student' });
    const cat = await client.get('/student/kp/catalog', { query: { subject: '物理' } });
    expect(cat.data.items.some((i) => i.nodeId === 201)).toBe(true);

    const hub = await client.get('/student/kp/{nodeId}/hub', { params: { nodeId: 105 } });
    expect(hub.data.lesson?.script.slides).toHaveLength(5);

    // qid 13 在错题本/已批改作业中 → 200
    const okExp = await client.get('/student/questions/{questionId}/explainer', { params: { questionId: 13 } });
    expect(okExp.data.explainer?.questionId).toBe(13);

    // qid 2 未交卷且不在错题本中 → 403 防作弊
    let errStatus: number | undefined;
    try {
      await client.get('/student/questions/{questionId}/explainer', { params: { questionId: 2 } });
    } catch (e) {
      if (e instanceof ApiError) errStatus = e.httpStatus;
    }
    expect(errStatus).toBe(403);
  });
});

describe('新增目录触控规范兜底（min-h-touch）', () => {
  it('pages/kp 与 components 下所有 <Button/<button 均带 min-h-touch', () => {
    const srcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const dirs = [path.join(srcRoot, 'pages/kp'), path.join(srcRoot, 'components')];
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = path.join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith('.tsx')) files.push(p);
      }
    };
    dirs.forEach(walk);
    expect(files.length).toBeGreaterThanOrEqual(4);
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/<(Button|button)\b/g)) {
        const windowSrc = src.slice(m.index, (m.index ?? 0) + 300);
        expect(windowSrc, `${path.basename(f)} 第 ${src.slice(0, m.index).split('\n').length} 行的 <${m[1]}> 缺 min-h-touch`).toMatch(/min-h-touch/);
      }
    }
  });
});
