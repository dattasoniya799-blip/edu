/**
 * mock 冒烟:用 msw/node 起同一份 handlers,经 contracts createClient 走登录 → /me → 业务接口
 * (浏览器里 msw 走 Service Worker,此脚本验证 handlers/数据/客户端联通逻辑)
 * 运行:npm run test:mock
 */
import { ApiError, createClient } from '../../../packages/contracts/src/index';
import { setupServer } from 'msw/node';
import { handlers } from '../src/mocks/handlers';
import { resetStore } from '../src/mocks/student-store';

resetStore();
const server = setupServer(...handlers);
server.listen({ onUnhandledRequest: 'error' });

let token: string | null = null;
let sawUnauthorized = false;
const api = createClient({
  baseUrl: 'http://localhost/api/v1',
  getToken: () => token,
  onUnauthorized: () => { sawUnauthorized = true; },
});

const assert = (cond: unknown, msg: string) => { if (!cond) throw new Error(`✗ ${msg}`); console.log(`✓ ${msg}`); };

try {
  // 未登录 → 401 触发 onUnauthorized
  await api.get('/me').catch(() => undefined);
  assert(sawUnauthorized, '未登录访问 /me 触发 401 → onUnauthorized');

  // 管理员登录
  const login = await api.post('/auth/login', { body: { phone: '13800000001', password: 'Admin@123' } });
  token = login.data.accessToken;
  assert(login.data.me.role === 'admin' && login.data.me.orgName === '鲸云演示机构', '管理员 13800000001/Admin@123 登录,机构=鲸云演示机构');

  const me = await api.get('/me');
  assert(me.data.name === '王校长', '/me 返回 王校长');

  const teachers = await api.get('/admin/teachers', { query: { page: 1, size: 20 } });
  assert(teachers.data.total === 2, '教师列表 2 人(seed 口径)');

  const stus = await api.get('/admin/students', { query: { page: 1, size: 50 } });
  assert(stus.data.total === 12, '学生列表 12 人(seed 口径)');

  const dash = await api.get('/admin/dashboard');
  assert(dash.data.studentCount === 12, '管理员总览 studentCount=12');

  // 教师登录 + 题库
  const tLogin = await api.post('/auth/login', { body: { phone: '13800000002', password: 'Teacher@123' } });
  token = tLogin.data.accessToken;
  const qs = await api.get('/questions', { query: { page: 1, size: 50 } });
  assert(qs.data.total === 30, '题库 30 题(seed 口径)');
  const courses = await api.get('/teacher/courses');
  assert(courses.data.length === 2, '教师课程 2 门');

  // 学生学号 + 密码登录
  const sLogin = await api.post('/auth/student/login', {
    body: { studentNo: 'S-0001', password: 'Student@123' },
  });
  token = sLogin.data.accessToken;
  assert(sLogin.data.me.name === '林小满', '学生 S-0001 密码登录为 林小满');
  const today = await api.get('/student/today');
  assert(!!today.data.todayLesson, '/student/today 返回今日课程');
  const wrong = await api.get('/student/wrong-book', { query: { page: 1, size: 20 } });
  assert(wrong.data.total === 6, '错题本 6 条(B5 seed 口径)');

  // 知识目录升级 + 典例防作弊与在途作业 403 拦截
  const cat = await api.get('/student/kp/catalog', { query: { subject: '数学', limit: 300 } });
  assert(
    typeof cat.data.total === 'number' && Array.isArray(cat.data.chapters) && cat.data.chapters.length > 0,
    '/student/kp/catalog 返回 total 与 chapters 章节聚合列表',
  );
  const hub201 = await api.get('/student/kp/{nodeId}/hub', { params: { nodeId: 201 } });
  assert(hub201.data.examples[0]?.correctAnswer === null, '学生端 /hub 典例默认隐藏 correctAnswer 防作弊');
  const exCheck = await api.post('/student/kp/{nodeId}/examples/{questionId}/check', {
    params: { nodeId: 201, questionId: 901 },
    body: { response: { choice: 'B' } },
  });
  assert(exCheck.data.isCorrect === true && exCheck.data.correctAnswer != null, '提交典例自测后判对并揭晓标准答案');

  // B5:作业全流程冒烟(开始 → 在途题典例 403 防作弊 → 答题 → 幂等续答 → 交卷)
  const started = await api.post('/student/attempts', { body: { assignmentId: 2 } });
  const at = started.data as typeof started.data & { questions: { questionId: number; type: string }[] };
  assert(at.status === 'in_progress' && at.questions.length === 3, '开始订正作答:in_progress,题面 3 题随 attempt 下发');

  let blocked403 = false;
  try {
    await api.post('/student/kp/{nodeId}/examples/{questionId}/check', {
      params: { nodeId: 102, questionId: 13 },
      body: { response: { choice: 'B' } },
    });
  } catch (e) {
    if (e instanceof ApiError && e.httpStatus === 403) blocked403 = true;
  }
  assert(blocked403, '在途未交卷作业题调用典例 check 返回 403 防作弊');

  const r1 = await api.put('/student/attempts/{id}/answers/{qid}', {
    params: { id: at.id, qid: at.questions[0].questionId },
    body: { response: { choice: 'A' } as never },
  });
  assert(r1.data.judged === true && r1.data.isCorrect === false && !!r1.data.analysisLatex, '单选判错:即时判分并下发解析');
  const again = await api.post('/student/attempts', { body: { assignmentId: 2 } });
  assert(again.data.id === at.id, '再次 POST 返回同一 in_progress(断点续答)');
  await api.put('/student/attempts/{id}/answers/{qid}', { params: { id: at.id, qid: at.questions[1].questionId }, body: { response: { texts: ['x'] } as never } });
  await api.put('/student/attempts/{id}/answers/{qid}', { params: { id: at.id, qid: at.questions[2].questionId }, body: { response: { photoOssKey: 'mock/up.jpg' } as never } });
  const submitted = await api.post('/student/attempts/{id}/submit', { params: { id: at.id } });
  assert(submitted.data.status === 'submitted', '交卷:含解答题 → submitted 待复核');

  // FSRS 闪卡闭环:先刷完今日全部闪卡(推远 due) → 再生成今日错题复考单(走 lastReview >= 今日零点)
  const deck = await api.get('/student/flashcards/today');
  assert(deck.data.cards.length === 5, '拉取今日待刷闪卡 5 张(含带选项与配图的错题卡)');
  for (const card of deck.data.cards) {
    await api.post('/student/flashcards/{id}/rate', {
      params: { id: card.id },
      body: { rating: 'good' },
    });
  }
  const reviewAsg = await api.post('/student/flashcards/review-assignment', { body: {} });
  assert(reviewAsg.data.kind === 'review' && reviewAsg.data.questionCount > 0, '先刷完今日全部闪卡 → 再生成今日错题复考单成功');

  // Stage 4: Graph-CAT 自适应诊断(含未知学科 400、跳过按钮 skipped:true、untested 节点)+ 讲义 PDF 导出冒烟
  let badSubj400 = false;
  try {
    await api.post('/student/diagnosis/sessions', { body: { subject: '历史' } });
  } catch (e) {
    if (e instanceof ApiError && e.httpStatus === 400) badSubj400 = true;
  }
  assert(badSubj400, '未知诊断学科返回 HTTP 400(不再静默降级为数学)');

  const diagStart = await api.post('/student/diagnosis/sessions', {
    body: { subject: '数学', grade: '初三', chapter: '第二十二章 二次函数' },
  });
  assert(
    diagStart.data.status === 'in_progress' && diagStart.data.maxQuestions === 12 && !!diagStart.data.currentQuestion,
    'Graph-CAT 发起摸底成功(默认 maxQuestions=12)',
  );
  const d1 = await api.post('/student/diagnosis/sessions/{id}/answer', {
    params: { id: diagStart.data.sessionId },
    body: { questionId: diagStart.data.currentQuestion!.questionId, skipped: true, timeSpentSec: 8 },
  });
  assert(d1.data.lastFeedback?.skipped === true && d1.data.lastFeedback.correctAnswer === null, '诊断跳过本题记录 skipped 且不泄题');
  const d2 = await api.post('/student/diagnosis/sessions/{id}/answer', {
    params: { id: diagStart.data.sessionId },
    body: { questionId: d1.data.currentQuestion!.questionId, response: { choices: ['A', 'B'] } },
  });
  const d3 = await api.post('/student/diagnosis/sessions/{id}/answer', {
    params: { id: diagStart.data.sessionId },
    body: { questionId: d2.data.currentQuestion!.questionId, response: { texts: ['(3,1)'] } },
  });
  assert(d3.data.status === 'completed', 'Graph-CAT 3步自适应收敛完成');
  const diagReport = await api.get('/student/diagnosis/sessions/{id}/report', { params: { id: diagStart.data.sessionId } });
  assert(
    diagReport.data.rootGaps.length > 0
    && diagReport.data.recommendedPath.length > 0
    && diagReport.data.nodes.some((n) => n.band === 'untested'),
    '诊断报告含根源断点、提分处方与 untested 未测节点区分',
  );
  const diagPdf = await api.post('/handouts/pdf', { body: { kind: 'diagnosis_report', diagnosisSessionId: diagStart.data.sessionId, paperSize: 'A4' } });
  assert(diagPdf.data.pageCount > 0 && typeof diagPdf.data.degraded === 'boolean' && !!diagPdf.data.qrAnchorCode, '诊断报告 PDF 导出成功');
  const wbPdf = await api.post('/handouts/pdf', { body: { kind: 'student_wrong_booklet', paperSize: 'B5' } });
  assert(wbPdf.data.paperSize === 'B5' && !!wbPdf.data.downloadUrl, '错题周清册 PDF 导出成功');

  // 错误密码
  token = null;
  const bad = await api.post('/auth/login', { body: { phone: '13800000001', password: 'wrong' } }).catch((e) => e);
  assert(bad instanceof Error, '错误密码被拒绝');

  console.log('\nmock 冒烟全部通过');
} finally {
  server.close();
}
