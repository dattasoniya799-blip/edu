/**
 * msw handlers · 按 packages/contracts/openapi.yaml 全量覆盖(三端共用同一份)
 * 统一响应包 {code,message,data};未带合法 Bearer → 401 {code:4011}
 */
import { http, HttpResponse, type HttpResponseResolver } from 'msw';
import type {
  AnswerResponse, ErrorCause, FeatureStage, FlashcardRating, GenerateHandoutReq, MeDto,
} from '@jingyun/contracts';
import * as D from './data';
import * as F from './features';
import * as K from './kp-dual-data';
import * as S from './student-store';

// 通配任意 origin:浏览器 Service Worker 与 node(冒烟脚本)都能匹配
const BASE = '*/api/v1';

// token ↔ 用户(登录/兑换时签发)
const sessions = new Map<string, MeDto>([
  ['mock-token-admin', D.ME_ADMIN],
  ['mock-token-teacher', D.ME_TEACHER],
  ['mock-token-student', D.ME_STUDENT],
]);

const ok = (data: unknown) => HttpResponse.json({ code: 0, message: 'ok', data });
const okVoid = () => HttpResponse.json({ code: 0, message: 'ok', data: null });
const err = (status: number, code: number, message: string) =>
  HttpResponse.json({ code, message }, { status });

/** student-store 业务错误 → HTTP(4040→404,4000→400,4030→403,其余 409,与真实后端错误码一致) */
function fromStore(fn: () => unknown) {
  try {
    return ok(fn());
  } catch (e) {
    if (e instanceof S.StoreError) {
      const status =
        e.code === 4040 ? 404
        : e.code === 4000 ? 400
        : e.code === 4030 ? 403
        : 409;
      return err(status, e.code, e.message);
    }
    throw e;
  }
}

function currentUser(req: Request): MeDto | null {
  const auth = req.headers.get('Authorization') ?? '';
  const token = auth.replace(/^Bearer\s+/i, '');
  return sessions.get(token) ?? null;
}

/** 鉴权包装:无合法 token → 401(AuthProvider 据此跳登录) */
const authed = (resolver: HttpResponseResolver): HttpResponseResolver => (info) => {
  if (!currentUser(info.request)) return err(401, 4011, '未登录或登录已过期');
  return resolver(info);
};

function paginate<T>(items: T[], url: URL) {
  const page = Number(url.searchParams.get('page') ?? 1);
  const size = Number(url.searchParams.get('size') ?? 20);
  return { items: items.slice((page - 1) * size, page * size), total: items.length };
}

const tokenFor = (me: MeDto) => `mock-token-${me.role}${me.role === 'student' && me.id !== D.ME_STUDENT.id ? `-${me.id}` : ''}`;

export const handlers = [
  // ================= 认证 =================
  http.post(`${BASE}/auth/login`, async ({ request }) => {
    const body = (await request.json()) as { phone: string; password: string };
    const acc = D.ACCOUNTS.find((a) => a.phone === body.phone && a.password === body.password);
    if (!acc) return err(401, 4010, '手机号或密码不正确');
    const accessToken = tokenFor(acc.me);
    sessions.set(accessToken, acc.me);
    return ok({ accessToken, refreshToken: `mock-refresh-${acc.me.role}`, me: acc.me });
  }),
  http.post(`${BASE}/auth/student/login`, async ({ request }) => {
    const body = (await request.json()) as { studentNo: string; password: string };
    const me = D.STUDENT_LOGINS[body.studentNo?.trim()];
    if (!me || body.password !== D.STUDENT_PASSWORD) return err(401, 4010, '学号或密码不正确');
    const accessToken = tokenFor(me);
    sessions.set(accessToken, me);
    return ok({ accessToken, refreshToken: 'mock-refresh-student', me });
  }),
  http.post(`${BASE}/auth/refresh`, async ({ request }) => {
    const body = (await request.json()) as { refreshToken: string };
    const role = body.refreshToken?.replace('mock-refresh-', '');
    const me = role === 'admin' ? D.ME_ADMIN : role === 'teacher' ? D.ME_TEACHER : role?.startsWith('student') ? D.ME_STUDENT : null;
    if (!me) return err(401, 4013, '刷新令牌无效');
    const accessToken = tokenFor(me);
    sessions.set(accessToken, me);
    return ok({ accessToken, refreshToken: body.refreshToken });
  }),
  http.post(`${BASE}/auth/logout`, authed(() => okVoid())),
  http.get(`${BASE}/me`, (info) => {
    const me = currentUser(info.request);
    return me ? ok(me) : err(401, 4011, '未登录或登录已过期');
  }),
  http.put(`${BASE}/me/password`, authed(() => okVoid())),

  // ================= 管理员 =================
  http.get(`${BASE}/admin/teachers`, authed(({ request }) => {
    const url = new URL(request.url);
    const kw = url.searchParams.get('keyword') ?? '';
    const status = url.searchParams.get('status');
    let list = D.teachers.filter((t) => !kw || t.name.includes(kw) || t.phone.includes(kw) || t.teacherNo.includes(kw));
    if (status) list = list.filter((t) => t.status === status);
    return ok(paginate(list, url));
  })),
  http.post(`${BASE}/admin/teachers`, authed(async ({ request }) => {
    const body = (await request.json()) as { name: string; phone: string; stage: string; subject: string; teacherNo?: string };
    return ok({
      id: 100, name: body.name, teacherNo: body.teacherNo ?? 'T-0100', phone: body.phone,
      stage: body.stage, subject: body.subject, status: 'pending', courseCount: 0, questionCount: 0, resourceCount: 0,
    });
  })),
  http.put(`${BASE}/admin/teachers/:id`, authed(() => okVoid())),
  http.delete(`${BASE}/admin/teachers/:id`, authed(() => okVoid())),
  // 契约把 data.password 定为必填(同 admin 版):此前返 okVoid() 违约,消费方拿不到明文临时密码
  http.post(`${BASE}/admin/teachers/:id/reset-password`, authed(({ params }) =>
    ok({ password: `Qm-${String(params.id).padStart(4, '0')}-${Math.random().toString(36).slice(2, 6)}` }))),

  http.get(`${BASE}/admin/students`, authed(({ request }) => {
    const url = new URL(request.url);
    const kw = url.searchParams.get('keyword') ?? '';
    const courseId = url.searchParams.get('courseId');
    let list = D.students.filter((s) => !kw || s.name.includes(kw) || s.studentNo.includes(kw));
    if (courseId) list = list.filter((s) => s.courses.some((c) => c.id === Number(courseId)));
    return ok(paginate(list, url));
  })),
  http.post(`${BASE}/admin/students`, authed(async ({ request }) => {
    const body = (await request.json()) as { name: string; parentPhone: string; grade: string; studentNo?: string };
    return ok({
      id: 200, name: body.name, studentNo: body.studentNo ?? 'S-0200', parentPhone: body.parentPhone,
      grade: body.grade, status: 'pending', courses: [], weekStudySec: 0,
    });
  })),
  http.put(`${BASE}/admin/students/:id`, authed(() => okVoid())),
  http.get(`${BASE}/admin/students/:id/profile`, authed(({ params }) => {
    const s = D.students.find((x) => x.id === Number(params.id));
    if (!s) return err(404, 4040, '学生不存在');
    return ok({ student: s, mastery: D.mastery, wrongOpenCount: D.wrongBook.length });
  })),
  http.post(`${BASE}/admin/students/:id/reset-password`, authed(({ params }) =>
    ok({ password: `Qm-${String(params.id).padStart(4, '0')}-${Math.random().toString(36).slice(2, 6)}` }))),

  http.get(`${BASE}/admin/courses`, authed(({ request }) => {
    const url = new URL(request.url);
    const kw = url.searchParams.get('keyword') ?? '';
    const classType = url.searchParams.get('classType');
    let list = D.courses.filter((c) => !kw || c.name.includes(kw));
    if (classType) list = list.filter((c) => c.classType === classType);
    return ok(paginate(list, url));
  })),
  http.post(`${BASE}/admin/courses`, authed(async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return ok({ ...D.courses[0], id: 300, name: body.name, status: 'draft', currentLesson: 0, studentCount: 0 });
  })),
  http.put(`${BASE}/admin/courses/:id`, authed(() => okVoid())),
  http.get(`${BASE}/admin/courses/:id/roster`, authed(() => ok(D.courseRoster))),
  http.get(`${BASE}/admin/dashboard`, authed(() => ok(D.adminDashboard))),
  http.get(`${BASE}/admin/ai-usage/summary`, authed(() => ok(D.aiUsageSummary))),
  http.get(`${BASE}/admin/ai-usage/daily`, authed(({ request }) => {
    const days = Number(new URL(request.url).searchParams.get('days') ?? 14);
    return ok(D.aiUsageDaily.slice(-days));
  })),
  http.get(`${BASE}/admin/ai-usage/breakdown`, authed(() => ok(D.aiUsageBreakdown))),
  http.get(`${BASE}/admin/ai-quota`, authed(() => ok(D.aiQuota))),
  http.put(`${BASE}/admin/ai-quota`, authed(() => okVoid())),
  http.get(`${BASE}/admin/settings`, authed((info) => ok(currentUser(info.request)))),
  http.put(`${BASE}/admin/settings`, authed(() => okVoid())),
  http.get(`${BASE}/admin/audit-logs`, authed(({ request }) => ok(paginate(D.auditLogs, new URL(request.url))))),

  // ================= 知识图谱 =================
  http.get(`${BASE}/kp/graphs`, authed(() => ok(D.kpGraphs))),
  http.get(`${BASE}/kp/nodes`, authed(({ request }) => {
    const url = new URL(request.url);
    const graphId = Number(url.searchParams.get('graphId'));
    const kw = url.searchParams.get('keyword') ?? '';
    return ok(D.kpNodes.filter((n) => n.graphId === graphId && (!kw || n.name.includes(kw))));
  })),

  // ================= 题库 =================
  http.get(`${BASE}/questions`, authed(({ request }) => {
    const url = new URL(request.url);
    const kw = url.searchParams.get('keyword') ?? '';
    const type = url.searchParams.get('type');
    const status = url.searchParams.get('status');
    const difficulty = url.searchParams.get('difficulty');
    let list = D.questions.filter((q) => !kw || q.stemLatex.includes(kw));
    if (type) list = list.filter((q) => q.type === type);
    if (status) list = list.filter((q) => q.status === status);
    if (difficulty) list = list.filter((q) => q.difficulty === Number(difficulty));
    return ok(paginate(list, url));
  })),
  http.post(`${BASE}/questions`, authed(async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return ok({ ...D.questions[0], id: 400, ...body, status: 'draft', stats: { correctRate: null, usedInPapers: 0 } });
  })),
  http.get(`${BASE}/questions/:id`, authed(({ params }) => {
    const q = D.questions.find((x) => x.id === Number(params.id));
    return q ? ok(q) : err(404, 4040, '题目不存在');
  })),
  http.put(`${BASE}/questions/:id`, authed(() => okVoid())),
  http.delete(`${BASE}/questions/:id`, authed(() => okVoid())),
  http.post(`${BASE}/questions/:id/publish`, authed(() => okVoid())),
  http.post(`${BASE}/uploads/sts`, authed(async ({ request }) => {
    const body = (await request.json()) as { purpose: string; fileName: string };
    return ok({
      uploadUrl: `https://oss.example.com/upload/${body.purpose}/${encodeURIComponent(body.fileName)}?sig=mock`,
      ossKey: `${body.purpose}/2026/06/${body.fileName}`,
      expiresAt: '2026-06-11T23:59:59.000Z',
    });
  })),
  // 直传两步流第 2 步:预签名 PUT 假端点(解答题拍照真上传 #2;对 uploadUrl 直接 PUT 文件体)
  http.put('https://oss.example.com/upload/*', () => new HttpResponse(null, { status: 200 })),

  // ================= 资源库 =================
  http.get(`${BASE}/resources`, authed(({ request }) => {
    const url = new URL(request.url);
    const type = url.searchParams.get('type');
    let list = D.resources;
    if (type) list = list.filter((r) => r.type === type);
    return ok(paginate(list, url));
  })),
  http.post(`${BASE}/resources`, authed(async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return ok({ ...D.resources[0], id: 500, ...body, usedByLessons: [], createdAt: new Date().toISOString() });
  })),
  http.put(`${BASE}/resources/:id`, authed(() => okVoid())),
  http.delete(`${BASE}/resources/:id`, authed(() => okVoid())),

  // ============ 教师 · 课程/讲次/编排/组卷/发布 ============
  http.get(`${BASE}/teacher/courses`, authed(() => ok(D.courses))),
  http.get(`${BASE}/courses/:id/lessons`, authed(({ params }) =>
    Number(params.id) === 1 ? ok(D.lessons) : ok([]))),
  http.get(`${BASE}/lessons/:id`, authed(({ params }) => {
    const l = D.lessons.find((x) => x.id === Number(params.id));
    return l ? ok(l) : err(404, 4040, '讲次不存在');
  })),
  http.put(`${BASE}/lessons/:id`, authed(() => okVoid())),
  http.get(`${BASE}/lessons/:id/segments`, authed(({ params }) => ok(D.segments[Number(params.id)] ?? []))),
  http.put(`${BASE}/lessons/:id/segments`, authed(() => okVoid())),
  http.post(`${BASE}/lessons/:id/publish`, authed(({ params }) =>
    Number(params.id) === 4
      ? HttpResponse.json({ code: 4201, message: '备课检查未通过', detail: { missing: ['homework'] } }, { status: 422 })
      : okVoid())),
  http.get(`${BASE}/papers`, authed(({ request }) => {
    const url = new URL(request.url);
    const type = url.searchParams.get('type');
    let list = D.papers;
    if (type) list = list.filter((p) => p.type === type);
    return ok(paginate(list, url));
  })),
  http.post(`${BASE}/papers`, authed(async ({ request }) => {
    const body = (await request.json()) as { name: string; type: string };
    return ok({ ...D.papers[0], id: 600, name: body.name, type: body.type, status: 'draft' });
  })),
  http.get(`${BASE}/papers/:id`, authed(({ params }) => {
    const p = D.papers.find((x) => x.id === Number(params.id));
    return p ? ok(p) : err(404, 4040, '试卷不存在');
  })),
  http.put(`${BASE}/papers/:id`, authed(() => okVoid())),
  http.post(`${BASE}/assignments`, authed(async () => ok(D.assignments[0]))),
  http.get(`${BASE}/assignments/:id/progress`, authed(() =>
    ok({ submitted: 12, totalStudents: 12, gradedSubjective: 8, pendingSubjective: 4 }))),

  // ================= 批改 =================
  http.get(`${BASE}/grading/pending`, authed(() => ok(D.gradingPending))),
  http.get(`${BASE}/grading/answers/:id`, authed(() => ok(D.gradingItem))),
  http.put(`${BASE}/grading/answers/:id/review`, authed(() => okVoid())),
  http.post(`${BASE}/grading/assignments/:id/finalize`, authed(() => okVoid())),

  // ================= 学生(B5:有状态 store,attempt 进度持续保存,刷新可断点续答) =================
  http.get(`${BASE}/student/today`, authed(() => ok(S.todayView()))),
  http.get(`${BASE}/student/courses`, authed(() => ok(D.courses))),
  http.get(`${BASE}/student/courses/:id/lessons`, authed(({ params }) => ok(S.lessonTimeline(Number(params.id))))),
  http.get(`${BASE}/student/assignments`, authed(({ request }) => {
    const status = (new URL(request.url).searchParams.get('status') ?? 'pending') as 'pending' | 'done' | 'all';
    return ok(S.listAssignments(status));
  })),
  http.post(`${BASE}/student/attempts`, authed(async ({ request }) => {
    const body = (await request.json()) as { assignmentId: number };
    return fromStore(() => S.startAttempt(body.assignmentId));
  })),
  http.get(`${BASE}/student/attempts/:id`, authed(({ params }) => fromStore(() => S.getAttempt(Number(params.id))))),
  http.put(`${BASE}/student/attempts/:id/answers/:qid`, authed(async ({ params, request }) => {
    const body = (await request.json()) as { response: never; flagged?: boolean };
    return fromStore(() => S.putAnswer(Number(params.id), Number(params.qid), body));
  })),
  http.post(`${BASE}/student/attempts/:id/submit`, authed(({ params }) => fromStore(() => S.submitAttempt(Number(params.id))))),
  http.get(`${BASE}/student/wrong-book`, authed(({ request }) => {
    const url = new URL(request.url);
    return ok(paginate(S.listWrongBook(url.searchParams.get('status') ?? undefined), url));
  })),
  http.post(`${BASE}/student/wrong-book/:id/redo`, authed(({ params }) => fromStore(() => S.redoOne(Number(params.id))))),
  http.post(`${BASE}/student/wrong-book/redo-all`, authed(() => fromStore(() => S.redoAll()))),
  http.put(`${BASE}/student/wrong-book/cause`, authed(async ({ request }) => {
    const body = (await request.json()) as { questionId: number; cause: ErrorCause };
    return fromStore(() => {
      S.updateWrongCause(Number(body.questionId), body.cause);
      return null;
    });
  })),
  http.get(`${BASE}/student/flashcards/today`, authed(({ request }) => {
    const url = new URL(request.url);
    const limitParam = url.searchParams.get('limit');
    const subject = url.searchParams.get('subject') ?? undefined;
    return ok(S.todayFlashcards(limitParam ? Number(limitParam) : undefined, subject));
  })),
  http.post(`${BASE}/student/flashcards/:id/rate`, authed(async ({ params, request }) => {
    const body = (await request.json()) as { rating: FlashcardRating };
    return fromStore(() => S.rateFlashcard(Number(params.id), body.rating));
  })),
  http.post(`${BASE}/student/flashcards/review-assignment`, authed(async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { subject?: string };
    return fromStore(() => S.createReviewAssignment(body?.subject));
  })),
  http.get(`${BASE}/student/report`, authed(() => ok(S.reportView()))),
  http.get(`${BASE}/student/kp/catalog`, authed(({ request }) => {
    const url = new URL(request.url);
    const limitRaw = url.searchParams.get('limit');
    return ok(K.buildKpCatalogMock({
      subject: url.searchParams.get('subject') ?? undefined,
      grade: url.searchParams.get('grade') ?? undefined,
      chapter: url.searchParams.get('chapter') ?? undefined,
      keyword: url.searchParams.get('keyword') ?? undefined,
      limit: limitRaw ? Number(limitRaw) : undefined,
    }));
  })),
  http.get(`${BASE}/student/kp/:nodeId/hub`, authed((info) => {
    const me = currentUser(info.request)!;
    const hub = K.getKpHubMock(Number(info.params.nodeId), me.role);
    return hub ? ok(hub) : err(404, 4040, '知识点不存在');
  })),
  http.post(`${BASE}/student/kp/:nodeId/examples/:questionId/check`, authed(async ({ params, request }) => {
    const body = (await request.json().catch(() => ({}))) as { response?: AnswerResponse };
    return fromStore(() =>
      S.checkKpExample(Number(params.nodeId), Number(params.questionId), body?.response),
    );
  })),
  http.get(`${BASE}/student/questions/:questionId/explainer`, authed((info) => {
    const me = currentUser(info.request)!;
    const qid = Number(info.params.questionId);
    if (me.role === 'student' && !S.canViewExplainer(qid)) {
      return err(403, 4030, '该题尚未交卷或不在错题本中，暂不可查看讲解');
    }
    return ok({ explainer: K.getQuestionExplainerMock(qid) });
  })),
  http.get(`${BASE}/student/resources/:id/view`, authed(({ params }) =>
    ok({ url: `https://oss.example.com/view/${params.id}?sig=mock`, expiresAt: new Date(Date.now() + 10 * 60e3).toISOString() }))),

  // ================= Stage 4: Graph-CAT 图谱二分诊断 & 纸质讲义 PDF =================
  http.get(`${BASE}/student/diagnosis/sessions`, authed(() => ok(S.listDiagnosisSessions()))),
  http.post(`${BASE}/student/diagnosis/sessions`, authed(async ({ request }) => {
    const body = (await request.json()) as { subject: string; grade?: string; chapter?: string; maxQuestions?: number };
    return fromStore(() => S.startDiagnosisSession(body));
  })),
  http.get(`${BASE}/student/diagnosis/sessions/:id/state`, authed(({ params }) =>
    fromStore(() => S.getDiagnosisState(Number(params.id))))),
  http.post(`${BASE}/student/diagnosis/sessions/:id/answer`, authed(async ({ params, request }) => {
    const body = (await request.json()) as {
      questionId: number;
      response?: AnswerResponse | null;
      skipped?: boolean;
      timeSpentSec?: number;
    };
    return fromStore(() => S.submitDiagnosisAnswer(Number(params.id), body));
  })),
  http.get(`${BASE}/student/diagnosis/sessions/:id/report`, authed(({ params }) =>
    fromStore(() => S.getDiagnosisReport(Number(params.id))))),
  http.post(`${BASE}/handouts/pdf`, authed(async ({ request }) => {
    const body = (await request.json()) as GenerateHandoutReq;
    return fromStore(() => S.generateHandoutPdf(body));
  })),

  // ================= 学情(教师) =================
  http.get(`${BASE}/analytics/courses/:id/mastery`, authed(() => ok(D.courseMasteryHeat))),
  http.get(`${BASE}/analytics/courses/:id/attention`, authed(() => ok(D.courseAttention))),
  http.get(`${BASE}/analytics/students/:id`, authed(() =>
    ok({ mastery: D.mastery, wrongOpenCount: S.listWrongBook('open').length, attempts30d: 6 }))),

  // ================= AI =================
  http.post(`${BASE}/ai/qa`, authed(async ({ request }) => {
    const req = (await request.json().catch(() => ({}))) as {
      kpNodeId?: number;
      slideSeq?: number;
      beatSeq?: number;
      message?: string;
    };
    const body = req.kpNodeId != null
      ? [
          `event: delta\ndata: ${JSON.stringify({ text: `收到你在第 ${req.slideSeq ?? 1} 页（第 ${req.beatSeq ?? 1} 拍）的提问！` })}\n\n`,
          `event: delta\ndata: ${JSON.stringify({ text: '我们先抓住这一步的关键条件：想一想公式里哪个量保持不变？' })}\n\n`,
          'event: done\ndata: {"requestId":"mock-kp-req-1"}\n\n',
        ].join('')
      : [
          'event: delta\ndata: {"text":"我们先回忆一下:平移只改 "}\n\n',
          'event: delta\ndata: {"text":"$b$,方向口诀是「上加下减」。你觉得本题应该加还是减?"}\n\n',
          'event: done\ndata: {"requestId":"mock-req-1"}\n\n',
        ].join('');
    return new HttpResponse(body, { headers: { 'Content-Type': 'text/event-stream' } });
  })),
  http.get(`${BASE}/ai/health`, authed(() => ok(D.aiHealth))),

  // ============ 内测区与功能分级(E1:实验室分区 / 路由门禁 / 管理端登记) ============
  http.get(`${BASE}/features/my`, authed((info) => ok({ features: F.myFeatures(currentUser(info.request)!) }))),
  http.get(`${BASE}/admin/features`, authed(() => ok(F.adminFeatures()))),
  http.put(`${BASE}/admin/features/:key`, authed(async ({ params, request }) => {
    const item = F.featureByKey(String(params.key));
    if (!item) return err(404, 4040, '功能不存在');
    const body = (await request.json()) as { stage: FeatureStage };
    if (!['off', 'beta', 'ga'].includes(body.stage)) return err(400, 4000, '阶段取值非法');
    F.featureStages[item.key] = body.stage;
    return okVoid();
  })),
  http.put(`${BASE}/admin/features/:key/whitelist`, authed(async ({ params, request }) => {
    const item = F.featureByKey(String(params.key));
    if (!item) return err(404, 4040, '功能不存在');
    const body = (await request.json()) as { userIds: number[] };
    // replace 语义:整表覆写该 key 的名单(空数组 = 清空)
    F.featureWhitelist[item.key] = [...new Set(body.userIds ?? [])];
    return okVoid();
  })),
];
