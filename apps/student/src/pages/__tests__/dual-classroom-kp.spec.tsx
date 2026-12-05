// @vitest-environment jsdom
/**
 * Stage 3 · 知识库自学中心、典例防作弊自测、双模课堂控场与看双模讲解单测
 * 覆盖：
 * 1. KpCatalogPage（/kp）：学科/年级/章节三级筛选、limit=300、total 总数与截断提示、关键词搜索、点击跳转
 * 2. KpHubPage（/kp/:nodeId）：DualModeLessonPlayer 挂载、《53》导读、典例真实自测 POST /check（含在途作业题 403 提示）、举手 SSE 答疑
 * 3. 课堂双模与控场：reduceClass view_mode / syncSegments 同步锁定、LectureSegment externalSlideSeq / externalBeatSeq / lockNavigation 与隐藏提前切环节按钮
 * 4. 错题本 WrongItemCard & 成绩单 ResultView 接入「🎬 看讲解」弹窗
 * 5. MSW handlers 全接口（含典例 403 与讲题 403 防作弊）与 min-h-touch 源码扫描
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
const apiPost = vi.hoisted(() => vi.fn());
const streamAiQaMock = vi.hoisted(() => vi.fn());

vi.mock('react-router-dom', () => ({
  useNavigate: () => nav,
  useParams: () => routeParams,
}));

vi.mock('../../api', () => ({
  api: { get: apiGet, post: apiPost, put: vi.fn() },
  errorMessage: (e: unknown, f: string) => (e instanceof Error && e.message ? e.message : f),
  resolveFigureSrc: async (k: string) => `https://cdn.example.com/${k}`,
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
import { buildKpCatalogMock, getKpHubMock, getQuestionExplainerMock } from '../../mocks/kp-dual-data';
import { handlers } from '../../mocks/handlers';
import { checkKpExample, resetStore, startAttempt } from '../../mocks/student-store';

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
    apiGet.mockImplementation(
      async (
        _path: string,
        opts?: { query?: { subject?: string; grade?: string; chapter?: string; keyword?: string; limit?: number } },
      ) => ({
        data: buildKpCatalogMock(opts?.query ?? {}),
      }),
    );
  });

  it('按年级与章节筛选《53》条目卡片，携带 limit=300，展示总数并支持点击跳转', async () => {
    const host = await mountNode(<KpCatalogPage />);
    expect(apiGet).toHaveBeenLastCalledWith('/student/kp/catalog', { query: { limit: 300 } });
    expect(host.textContent).toContain('共 6 个知识点');
    expect(host.textContent).toContain('阿基米德原理');
    expect(host.textContent).toContain('二次函数顶点式');
    expect(host.textContent).toContain('🎬 双模精讲课');
    expect(host.textContent).not.toContain('进入知识摸底');

    // 切换数学学科 → 展示年级（初二 / 初三）与章节胶囊
    const mathBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === '数学');
    expect(mathBtn).toBeTruthy();
    await act(async () => {
      mathBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(apiGet).toHaveBeenLastCalledWith('/student/kp/catalog', { query: { subject: '数学', limit: 300 } });
    expect(host.textContent).toContain('初二');
    expect(host.textContent).toContain('初三');

    // 筛选「初三」年级 + 「第二十二章 二次函数」章节
    const g3Btn = [...host.querySelectorAll('button')].find((b) => b.textContent === '初三');
    await act(async () => {
      g3Btn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(apiGet).toHaveBeenLastCalledWith('/student/kp/catalog', {
      query: { subject: '数学', grade: '初三', limit: 300 },
    });

    const chBtn = [...host.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').includes('第二十二章 二次函数'),
    );
    expect(chBtn).toBeTruthy();
    await act(async () => {
      chBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(apiGet).toHaveBeenLastCalledWith('/student/kp/catalog', {
      query: { subject: '数学', grade: '初三', chapter: '第二十二章 二次函数', limit: 300 },
    });
    expect(host.textContent).toContain('二次函数顶点式');
    expect(host.textContent).not.toContain('一次函数的图象');

    // 点击卡片进入 /kp/105
    const cardBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('二次函数顶点式'));
    await act(async () => {
      cardBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(nav).toHaveBeenCalledWith('/kp/105');
  });

  it('当 total 大于返回条数时展示按章节精准浏览提示，加载失败时可重试', async () => {
    apiGet.mockRejectedValueOnce(new Error('网络超时'));
    const host = await mountNode(<KpCatalogPage />);
    expect(host.textContent).toContain('知识库加载失败');

    apiGet.mockResolvedValueOnce({
      data: {
        ...buildKpCatalogMock({ limit: 2 }),
        total: 1200,
      },
    });
    const retryBtn = [...host.querySelectorAll('button')].find((b) => b.textContent === '重新加载');
    await act(async () => {
      retryBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(host.textContent).toContain('共 1200 个知识点');
    expect(host.textContent).toContain('已先展示前 2 条');
  });
});

describe('知识点自学中心 KpHubPage (/kp/:nodeId) 典例防作弊自测与举手问小启', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetStore();
    nav.mockReset();
    apiGet.mockReset();
    apiPost.mockReset();
    streamAiQaMock.mockReset();
    routeParams.nodeId = '201';
    apiGet.mockImplementation(async (_path: string, opts?: { params?: { nodeId?: number } }) => {
      const hub = getKpHubMock(opts?.params?.nodeId ?? 201, 'student');
      return { data: hub };
    });
    apiPost.mockImplementation(
      async (
        _path: string,
        opts: { params: { nodeId: number; questionId: number }; body?: { response?: never } },
      ) => ({
        data: checkKpExample(opts.params.nodeId, opts.params.questionId, opts.body?.response),
      }),
    );
    streamAiQaMock.mockImplementation(async (_body, handlers: { onDelta: (t: string) => void; onDone?: (id: string) => void }) => {
      handlers.onDelta('先回忆阿基米德原理公式：');
      handlers.onDelta('$F_{\\text{浮}} = \\rho_{\\text{液}} g V_{\\text{排}}$。');
      handlers.onDone?.('req-kp-1');
    });
  });

  it('典例默认不泄题，点选选项或填写填空后调 POST /check 判分揭晓解析与附图；在途作业题 403 友好提示', async () => {
    const host = await mountNode(<KpHubPage />);
    expect(host.textContent).toContain('阿基米德原理与浮力计算');
    expect(host.textContent).toContain('一句话直观理解');
    // 提交自测前不展示标准答案
    expect(host.textContent).not.toContain('标准答案：');

    // 典例 1（单选题）：先点选 B，再点击「提交自测 / 查看解析」
    const optB = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').startsWith('B'));
    expect(optB).toBeTruthy();
    await act(async () => {
      optB!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    const exBtns = [...host.querySelectorAll('button')].filter((b) => b.textContent === '提交自测 / 查看解析');
    expect(exBtns.length).toBeGreaterThanOrEqual(2);
    await act(async () => {
      exBtns[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(apiPost).toHaveBeenCalledWith('/student/kp/{nodeId}/examples/{questionId}/check', {
      params: { nodeId: 201, questionId: 901 },
      body: { response: { choice: 'B' } },
    });
    expect(host.textContent).toContain('✓ 自测回答正确！');
    expect(host.textContent).toContain('标准答案：');

    // 典例 2（填空题）：模拟后端因在途待交作业返回 403 防作弊
    apiPost.mockRejectedValueOnce(new ApiError(4030, '禁止查看', undefined, 403));
    const blankInput = host.querySelector<HTMLInputElement>('input[aria-label="典例 2 填空答案"]');
    expect(blankInput).toBeTruthy();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
      setter.call(blankInput!, '2');
      blankInput!.dispatchEvent(new Event('input', { bubbles: true }));
      blankInput!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const exBtn2 = [...host.querySelectorAll('button')].find((b) => b.textContent === '提交自测 / 查看解析');
    await act(async () => {
      exBtn2!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(host.textContent).toContain('该题在当前待交作业中，交卷出分后可查看解析');

    // 前置节点胶囊跳转
    const prereqBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('浮力的产生原因与影响因素'));
    await act(async () => {
      prereqBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(nav).toHaveBeenCalledWith('/kp/202');

    // 举手问小启抽屉 + SSE 流式提问
    const handUpBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('举手问小启'));
    await act(async () => {
      handUpBtn!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(host.textContent).toContain('当前定位：第 1 页 · 第 1 拍');

    const chip = [...host.querySelectorAll('button')].find((b) => b.textContent === '这一步没听懂');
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

describe('实时课堂双模播放与 follow_teacher / syncSegments 控场锁定', () => {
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

  it('reduceClass: follow_teacher 同步 slideSeq/beatSeq 至 state 与 session.mode；syncSegments 拦截学生私自跳环节但响应教师 force_segment', () => {
    let s = reduceClass(initialClassState, { type: 'snapshot', snap: snapWithDual, resumed: false });
    expect(s.dualLessons).toHaveLength(1);
    expect(s.viewPolicy).toBe('student_free');

    // 教师下发 follow_teacher + split + 第 3 页第 2 拍
    s = reduceClass(s, {
      type: 'control',
      control: { action: 'view_mode', viewMode: 'split', viewPolicy: 'follow_teacher', slideSeq: 3, beatSeq: 2 },
    });
    expect(s.viewPolicy).toBe('follow_teacher');
    expect(s.viewMode).toBe('split');
    expect(s.teacherSlideSeq).toBe(3);
    expect(s.teacherBeatSeq).toBe(2);
    expect(s.session?.mode.slideSeq).toBe(3);
    expect(s.session?.mode.beatSeq).toBe(2);

    // follow_teacher 锁定下学生端切换视图无效
    s = reduceClass(s, { type: 'view_mode', viewMode: 'ppt' });
    expect(s.viewMode).toBe('split');

    // 开启 syncSegments 快照后，学生本地发 segment 动作不跳段，但教师 force_segment 生效
    const syncSnap: ClassJoinSnapshot = {
      ...snapWithDual,
      session: { ...snapWithDual.session, mode: { ...CLASS_MODE, syncSegments: true } },
    };
    let s2 = reduceClass(initialClassState, { type: 'snapshot', snap: syncSnap, resumed: false });
    expect(s2.seg).toBe(2);
    s2 = reduceClass(s2, { type: 'segment', seq: 3 });
    expect(s2.seg).toBe(2);
    s2 = reduceClass(s2, { type: 'control', control: { action: 'force_segment', segmentSeq: 3 } });
    expect(s2.seg).toBe(3);
  });

  it('LectureSegment: follow_teacher 或 syncSegments 时隐藏「完成讲解,进入随堂练」，自由模式正常显示', () => {
    const dual = dualLessonForSegment(CLASS_DUAL_LESSONS, 2);
    const lockedHtml = renderToStaticMarkup(
      <ToastProvider>
        <LectureSegment
          pages={CLASS_COURSEWARE}
          dualLesson={dual}
          viewMode="split"
          viewPolicy="follow_teacher"
          activeSlideSeq={3}
          activeBeatSeq={2}
          onTouch={() => undefined}
          onDone={() => undefined}
        />
      </ToastProvider>,
    );
    expect(lockedHtml).toContain('一次函数的图象与平移规律');
    expect(lockedHtml).toContain('老师控场中');
    expect(lockedHtml).toContain('第 3 页 · 第 2 拍');
    expect(lockedHtml).toContain('跟随老师进度切环节');
    expect(lockedHtml).not.toContain('完成讲解,进入随堂练');

    const syncFreeHtml = renderToStaticMarkup(
      <ToastProvider>
        <LectureSegment
          pages={CLASS_COURSEWARE}
          dualLesson={dual}
          viewMode="ppt"
          viewPolicy="student_free"
          syncSegments
          onTouch={() => undefined}
          onDone={() => undefined}
        />
      </ToastProvider>,
    );
    expect(syncFreeHtml).not.toContain('完成讲解,进入随堂练');

    const freeHtml = renderToStaticMarkup(
      <ToastProvider>
        <LectureSegment
          pages={CLASS_COURSEWARE}
          dualLesson={dual}
          viewMode="ppt"
          viewPolicy="student_free"
          onTouch={() => undefined}
          onDone={() => undefined}
        />
      </ToastProvider>,
    );
    expect(freeHtml).toContain('完成讲解,进入随堂练');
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

describe('MSW Handlers：/student/kp/* 与防作弊 403 拦截', () => {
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

  it('kp catalog 返回 chapters/total，学生 hub 默认隐藏典例答案，check 判分并在在途作业时返回 403', async () => {
    const client = createClient({ baseUrl: 'http://localhost/api/v1', getToken: () => 'mock-token-student' });
    const cat = await client.get('/student/kp/catalog', { query: { subject: '物理', limit: 300 } });
    expect(cat.data.items.some((i) => i.nodeId === 201)).toBe(true);
    expect(cat.data.chapters?.length).toBeGreaterThan(0);

    const hub = await client.get('/student/kp/{nodeId}/hub', { params: { nodeId: 102 } });
    expect(hub.data.examples[0].correctAnswer).toBeNull();
    expect(hub.data.examples[0].analysisLatex).toBeNull();

    // 未开始作业 2 前，典例 qid 13 可正常 check
    const checked = await client.post('/student/kp/{nodeId}/examples/{questionId}/check', {
      params: { nodeId: 102, questionId: 13 },
      body: { response: { choice: 'B' } },
    });
    expect(checked.data.isCorrect).toBe(true);
    expect(checked.data.correctAnswer).toEqual({ choice: 'B' });

    // 开始包含 qid 13 的订正作业（in_progress）→ 典例 check 返回 403 防作弊
    startAttempt(2);
    let checkErrStatus: number | undefined;
    try {
      await client.post('/student/kp/{nodeId}/examples/{questionId}/check', {
        params: { nodeId: 102, questionId: 13 },
        body: { response: { choice: 'B' } },
      });
    } catch (e) {
      if (e instanceof ApiError) checkErrStatus = e.httpStatus;
    }
    expect(checkErrStatus).toBe(403);

    // qid 2 未交卷且不在错题本中 → explainer 403 防作弊
    let expErrStatus: number | undefined;
    try {
      await client.get('/student/questions/{questionId}/explainer', { params: { questionId: 2 } });
    } catch (e) {
      if (e instanceof ApiError) expErrStatus = e.httpStatus;
    }
    expect(expErrStatus).toBe(403);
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
