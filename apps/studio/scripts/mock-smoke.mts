/**
 * 智学工坊（@jingyun/studio）MSW Mock 冒烟脚本
 * 使用 msw/node 挂载同一份 handlers，经 @jingyun/contracts createClient 验证全量核心接口。
 * 运行：npm -w @jingyun/studio run test:mock
 */
import { setupServer } from 'msw/node';
import { ApiError, createClient } from '../../../packages/contracts/src/index';
import { resetStudioMockState } from '../src/mocks/data';
import { handlers } from '../src/mocks/handlers';

resetStudioMockState();
const server = setupServer(...handlers);
server.listen({ onUnhandledRequest: 'error' });

let token: string | null = null;
let sawUnauthorized = false;

const api = createClient({
  baseUrl: 'http://localhost/api/v1',
  getToken: () => token,
  onUnauthorized: () => {
    sawUnauthorized = true;
  },
});

const assert = (cond: unknown, msg: string) => {
  if (!cond) throw new Error(`✗ ${msg}`);
  console.log(`✓ ${msg}`);
};

try {
  // 1. 未登录访问受保护端点触发 401
  await api.get('/me').catch(() => undefined);
  assert(sawUnauthorized, '未登录访问 /me 触发 401 → onUnauthorized');

  // 2. 错误密码拒绝
  let badLoginRejected = false;
  try {
    await api.post('/auth/student/login', { body: { studentNo: 'S-0001', password: 'wrong' } });
  } catch (e) {
    if (e instanceof ApiError && e.httpStatus === 401) badLoginRejected = true;
  }
  assert(badLoginRejected, '错误密码登录被 401 拒绝');

  // 3. 个人学习账号登录 + /me + /auth/refresh + /me/password + /features/my
  const login = await api.post('/auth/student/login', {
    body: { studentNo: 'S-0001', password: 'Student@123' },
  });
  token = login.data.accessToken;
  assert(login.data.me.name === '林小满' && login.data.me.role === 'student', '个人学习账号 S-0001 登录成功');

  const me = await api.get('/me');
  assert(me.data.id === login.data.me.id, 'GET /me 返回当前学习者信息');

  const refreshed = await api.post('/auth/refresh', {
    body: { refreshToken: login.data.refreshToken ?? '' },
  });
  token = refreshed.data.accessToken;
  assert(!!token, 'POST /auth/refresh 刷新访问令牌成功');

  await api.put('/me/password', { body: { oldPassword: 'Student@123', newPassword: 'NewPass@123' } });
  assert(true, 'PUT /me/password 校验通过');

  const features = await api.get('/features/my');
  assert(
    features.data.features.some((f) => f.key === 'graph_diagnosis')
    && features.data.features.some((f) => f.key === 'flashcard_fsrs'),
    'GET /features/my 返回智学工坊可用功能列表',
  );

  // 4. 知识图谱（数学/物理/化学 + 跨学科先修边 + 404 边界）
  const graphs = await api.get('/kp/graphs');
  assert(graphs.data.length === 3, 'GET /kp/graphs 返回数理化 3 张主干图谱');

  const phyNodes = await api.get('/kp/nodes', { query: { graphId: 2 } });
  assert(phyNodes.data.length >= 5, 'GET /kp/nodes 返回物理图谱节点');

  const phyEdges = await api.get('/kp/edges', { query: { graphId: 2, includeCrossSubject: true } });
  assert(
    phyEdges.data.length > 0 && phyEdges.data.some((e) => e.crossSubject),
    'GET /kp/edges 返回图谱先修边且含跨学科桥接边',
  );

  let unknownGraph404 = false;
  try {
    await api.get('/kp/nodes', { query: { graphId: 999 } });
  } catch (e) {
    if (e instanceof ApiError && e.httpStatus === 404) unknownGraph404 = true;
  }
  assert(unknownGraph404, 'GET /kp/nodes 不存在的图谱返回 404');

  // 5. 知识点目录、超级学习台 Hub、典例自测与双模讲题
  const catalog = await api.get('/student/kp/catalog', { query: { limit: 300 } });
  assert(
    catalog.data.items.length >= 18
    && (catalog.data.chapters?.length ?? 0) > 0
    && catalog.data.subjects.length === 3,
    'GET /student/kp/catalog 返回数理化全量目录与章节汇总',
  );

  const hub201 = await api.get('/student/kp/{nodeId}/hub', { params: { nodeId: 201 } });
  assert(
    hub201.data.lesson != null
    && hub201.data.prereqs.length > 0
    && hub201.data.examples[0]?.correctAnswer === null,
    'GET /student/kp/201/hub 返回双模微课、先修链且典例默认隐藏答案',
  );

  // 5.1 P1-1：典例自测空作答拦截（400）
  let emptyCheck400 = false;
  try {
    await api.post('/student/kp/{nodeId}/examples/{questionId}/check', {
      params: { nodeId: 105, questionId: 902 },
      body: {},
    });
  } catch (e) {
    if (e instanceof ApiError && e.httpStatus === 400) emptyCheck400 = true;
  }
  assert(emptyCheck400, 'POST /student/kp/105/examples/902/check 空作答返回 HTTP 400');

  // 5.2 P0-2：未自测且非错题的典例请求双模讲题拦截（403）
  let uncheckedExplainer403 = false;
  try {
    await api.get('/student/questions/{questionId}/explainer', { params: { questionId: 902 } });
  } catch (e) {
    if (e instanceof ApiError && e.httpStatus === 403) uncheckedExplainer403 = true;
  }
  assert(uncheckedExplainer403, 'GET /student/questions/902/explainer 未自测典例返回 HTTP 403');

  // 5.3 有效自测后解锁该典例双模讲题（200）
  const exCheck902 = await api.post('/student/kp/{nodeId}/examples/{questionId}/check', {
    params: { nodeId: 105, questionId: 902 },
    body: { response: { choice: 'B' } },
  });
  assert(
    exCheck902.data.judged === true && exCheck902.data.isCorrect === true && exCheck902.data.correctAnswer != null,
    'POST /student/kp/105/examples/902/check 判分并揭晓解析',
  );

  const explainer902 = await api.get('/student/questions/{questionId}/explainer', { params: { questionId: 902 } });
  assert(
    explainer902.data.explainer != null && explainer902.data.explainer.script.slides.length >= 2,
    'GET /student/questions/902/explainer 自测通过后解锁返回 HTTP 200',
  );

  const exCheck = await api.post('/student/kp/{nodeId}/examples/{questionId}/check', {
    params: { nodeId: 201, questionId: 901 },
    body: { response: { choice: 'B' } },
  });
  assert(
    exCheck.data.judged === true && exCheck.data.isCorrect === true && exCheck.data.correctAnswer != null,
    'POST /student/kp/201/examples/901/check 判分并揭晓解析',
  );

  const explainer = await api.get('/student/questions/{questionId}/explainer', { params: { questionId: 13 } });
  assert(explainer.data.explainer != null && explainer.data.explainer.script.slides.length >= 2, 'GET /student/questions/13/explainer 错题本题目返回双模讲题剧本');

  // 6. Graph-CAT 自适应诊断全流程（未知学科 400 + 发起 + state 续测 + 跳过 + 收敛 + 报告）
  let badDiagSubj = false;
  try {
    await api.post('/student/diagnosis/sessions', { body: { subject: '历史' } });
  } catch (e) {
    if (e instanceof ApiError && e.httpStatus === 400) badDiagSubj = true;
  }
  assert(badDiagSubj, '未知诊断学科返回 HTTP 400');

  const sessionsBefore = await api.get('/student/diagnosis/sessions');
  assert(sessionsBefore.data.length >= 1, 'GET /student/diagnosis/sessions 返回历史诊断记录');

  const diagStart = await api.post('/student/diagnosis/sessions', {
    body: { subject: '物理', maxQuestions: 8 },
  });
  assert(diagStart.data.status === 'in_progress' && !!diagStart.data.currentQuestion, 'POST /student/diagnosis/sessions 发起物理摸底成功');

  const diagState = await api.get('/student/diagnosis/sessions/{id}/state', {
    params: { id: diagStart.data.sessionId },
  });
  assert(diagState.data.currentQuestion?.questionId === diagStart.data.currentQuestion?.questionId, 'GET /student/diagnosis/sessions/:id/state 断点续测一致');

  const step1 = await api.post('/student/diagnosis/sessions/{id}/answer', {
    params: { id: diagStart.data.sessionId },
    body: { questionId: diagStart.data.currentQuestion!.questionId, skipped: true, timeSpentSec: 9 },
  });
  assert(step1.data.lastFeedback?.skipped === true && step1.data.lastFeedback.correctAnswer === null, '诊断跳过本题记录 skipped 且不泄题');

  const step2 = await api.post('/student/diagnosis/sessions/{id}/answer', {
    params: { id: diagStart.data.sessionId },
    body: { questionId: step1.data.currentQuestion!.questionId, response: { choices: ['A', 'B', 'D'] }, timeSpentSec: 15 },
  });
  const step3 = await api.post('/student/diagnosis/sessions/{id}/answer', {
    params: { id: diagStart.data.sessionId },
    body: { questionId: step2.data.currentQuestion!.questionId, response: { texts: ['3'] }, timeSpentSec: 12 },
  });
  assert(step3.data.status === 'completed', 'Graph-CAT 3 步自适应收敛完成');

  const diagReport = await api.get('/student/diagnosis/sessions/{id}/report', {
    params: { id: diagStart.data.sessionId },
  });
  assert(
    diagReport.data.rootGaps.length > 0
    && diagReport.data.recommendedPath.length > 0
    && diagReport.data.nodes.some((n) => n.band === 'untested'),
    'GET /student/diagnosis/sessions/:id/report 返回断点链、补强处方与未测节点',
  );

  // 7. FSRS 科学记忆闪卡全流程
  const deck = await api.get('/student/flashcards/today');
  assert(deck.data.cards.length === 5, 'GET /student/flashcards/today 返回 5 张到期闪卡');
  for (const card of deck.data.cards) {
    const rated = await api.post('/student/flashcards/{id}/rate', {
      params: { id: card.id },
      body: { rating: 'good' },
    });
    assert(rated.data.scheduledDays >= 3, `POST /student/flashcards/${card.id}/rate FSRS 评分成功`);
  }
  const reviewAsg = await api.post('/student/flashcards/review-assignment', { body: {} });
  assert(reviewAsg.data.kind === 'review' && reviewAsg.data.questionCount > 0, 'POST /student/flashcards/review-assignment 生成复考单成功');

  // 8. 个人错题本 + 错因标注 + 锁定拦截 + 重练 + 学习报告
  const wrongOpen = await api.get('/student/wrong-book', { query: { page: 1, size: 20, status: 'open' } });
  assert(wrongOpen.data.items.length >= 4, 'GET /student/wrong-book 返回多学科待巩固错题');

  await api.put('/student/wrong-book/cause', { body: { questionId: 13, cause: 'concept' } });
  assert(true, 'PUT /student/wrong-book/cause 标记错因成功');

  let lockedCause409 = false;
  try {
    await api.put('/student/wrong-book/cause', { body: { questionId: 906, cause: 'reading' } });
  } catch (e) {
    if (e instanceof ApiError && e.httpStatus === 409) lockedCause409 = true;
  }
  assert(lockedCause409, 'PUT /student/wrong-book/cause 已锁定归因返回 409');

  const redoSingle = await api.post('/student/wrong-book/{id}/redo', { params: { id: 1 } });
  assert(redoSingle.data.kind === 'wrong_redo' && redoSingle.data.questionCount === 1, '错题单题重练接口正常');

  // 8.1 P1-7：错题重练站内作答全链路（assignments → start attempt → detail → answer → submit graded）
  const assignmentsAll = await api.get('/student/assignments', { query: { status: 'all' } });
  assert(
    assignmentsAll.data.some((a) => a.id === redoSingle.data.id),
    'GET /student/assignments?status=all 包含新生成的错题重练单',
  );

  const startedAttempt = await api.post('/student/attempts', { body: { assignmentId: redoSingle.data.id } });
  assert(
    startedAttempt.data.status === 'in_progress'
    && startedAttempt.data.questions.length === 1
    && startedAttempt.data.questions[0].correctAnswer === null,
    'POST /student/attempts 启动重练作答且作答中隐藏标准答案',
  );

  const fetchedAttempt = await api.get('/student/attempts/{id}', { params: { id: startedAttempt.data.id } });
  assert(fetchedAttempt.data.id === startedAttempt.data.id, 'GET /student/attempts/:id 断点续答快照一致');

  const redoQid = startedAttempt.data.questions[0].questionId;
  const ansRes = await api.put('/student/attempts/{id}/answers/{qid}', {
    params: { id: startedAttempt.data.id, qid: redoQid },
    body: { response: { choice: 'B' }, flagged: false, timeSpentSec: 12 },
  });
  assert(ansRes.data.judged === true && ansRes.data.isCorrect === true, 'PUT /student/attempts/:id/answers/:qid 即时判分正确');

  const submittedAttempt = await api.post('/student/attempts/{id}/submit', {
    params: { id: startedAttempt.data.id },
  });
  assert(
    submittedAttempt.data.status === 'graded'
    && submittedAttempt.data.score === 5
    && submittedAttempt.data.questions[0].correctAnswer != null,
    'POST /student/attempts/:id/submit 交卷自动出分并揭晓答案与解析',
  );

  const redoAll = await api.post('/student/wrong-book/redo-all');
  assert(redoAll.data.kind === 'wrong_redo' && redoAll.data.questionCount > 0, '错题一键重练全部接口正常');

  const report = await api.get('/student/report');
  assert(report.data.mastery.length > 0 && report.data.weekStats.answeredCount > 0, 'GET /student/report 返回掌握度与本周学习统计');

  // 9. Typst PDF 导出（诊断报告 / 错题清册 / 自选考点速查讲义）
  const diagPdf = await api.post('/handouts/pdf', {
    body: { kind: 'diagnosis_report', diagnosisSessionId: diagStart.data.sessionId, paperSize: 'A4' },
  });
  const wrongPdf = await api.post('/handouts/pdf', {
    body: { kind: 'student_wrong_booklet', subject: '物理', paperSize: 'B5' },
  });
  const cheatPdf = await api.post('/handouts/pdf', {
    body: { kind: 'lesson_student_blank', kpNodeIds: [104, 105, 201], paperSize: 'A4' },
  });
  assert(
    diagPdf.data.pageCount > 0
    && wrongPdf.data.paperSize === 'B5'
    && cheatPdf.data.kind === 'lesson_student_blank'
    && cheatPdf.data.downloadUrl.startsWith('data:application/pdf;base64,'),
    'POST /handouts/pdf 三类 PDF（诊断报告 / 错题清册 / 速查讲义）均导出成功',
  );

  // 10. 插图签名直链 + SSE 小启答疑 + 登出
  const viewUrl = await api.get('/uploads/view-url', { query: { ossKey: 'demo/figures/math-q13-stem.svg' } });
  assert(viewUrl.data.url.startsWith('data:image/svg+xml;base64,'), 'GET /uploads/view-url 返回可用插图直链');

  const sseRes = await fetch('http://localhost/api/v1/ai/qa', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ kpNodeId: 201, message: '浮力为什么与深度无关？' }),
  });
  const sseText = await sseRes.text();
  assert(
    sseRes.ok && sseText.includes('event: delta') && sseText.includes('event: done'),
    'POST /ai/qa 返回合法 SSE 流（含 delta 与 done 事件）',
  );

  await api.post('/auth/logout');
  assert(true, 'POST /auth/logout 正常退出');

  console.log('\n智学工坊 MSW mock 冒烟全部通过');
} finally {
  server.close();
}
