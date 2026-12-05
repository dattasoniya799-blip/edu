/**
 * 智学工坊（@jingyun/studio）MSW Handlers
 * - 严格遵循 packages/contracts/openapi.yaml 响应包 { code, message, data }
 * - 未带合法 Bearer → 401 { code: 4011 }
 */
import { http, HttpResponse, type HttpResponseResolver } from 'msw';
import type {
  AiQaRequestDto,
  AnswerResponse,
  ErrorCause,
  FlashcardRating,
  GenerateHandoutReq,
  MeDto,
} from '@jingyun/contracts';
import * as D from './data';

// 通配任意 origin：浏览器 Service Worker 与 Node 冒烟脚本均可命中
const BASE = '*/api/v1';

const sessions = new Map<string, MeDto>([
  ['mock-studio-token-student', D.ME_STUDENT],
]);

const ok = (data: unknown) => HttpResponse.json({ code: 0, message: 'ok', data });
const okVoid = () => HttpResponse.json({ code: 0, message: 'ok', data: null });
const err = (status: number, code: number, message: string) =>
  HttpResponse.json({ code, message }, { status });

function fromStore(fn: () => unknown) {
  try {
    return ok(fn());
  } catch (e) {
    if (e instanceof D.StudioMockError) {
      return err(e.httpStatus, e.code, e.message);
    }
    throw e;
  }
}

function currentUser(req: Request): MeDto | null {
  const auth = req.headers.get('Authorization') ?? '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  return sessions.get(token) ?? null;
}

const authed = (resolver: HttpResponseResolver): HttpResponseResolver => (info) => {
  if (!currentUser(info.request)) return err(401, 4011, '未登录或登录已过期');
  return resolver(info);
};

function paginate<T>(items: T[], url: URL) {
  const page = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
  const size = Math.max(1, Number(url.searchParams.get('size') ?? 20) || 20);
  return {
    items: items.slice((page - 1) * size, page * size),
    total: items.length,
  };
}

function tokenFor(me: MeDto): string {
  return me.id === D.ME_STUDENT.id ? 'mock-studio-token-student' : `mock-studio-token-student-${me.id}`;
}

export const handlers = [
  // ================= 认证与账号 =================
  http.post(`${BASE}/auth/student/login`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { studentNo?: string; password?: string };
    const me = D.STUDENT_LOGINS[(body.studentNo ?? '').trim()];
    if (!me || body.password !== D.STUDENT_PASSWORD) {
      return err(401, 4010, '学号或密码不正确');
    }
    const accessToken = tokenFor(me);
    sessions.set(accessToken, me);
    return ok({
      accessToken,
      refreshToken: `mock-studio-refresh-${me.id}`,
      me,
    });
  }),

  http.post(`${BASE}/auth/refresh`, async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { refreshToken?: string };
    const rt = body.refreshToken ?? '';
    if (!rt.startsWith('mock-studio-refresh-')) {
      return err(401, 4013, '刷新令牌无效');
    }
    const id = Number(rt.replace('mock-studio-refresh-', ''));
    const me = Object.values(D.STUDENT_LOGINS).find((m) => m.id === id) ?? D.ME_STUDENT;
    const accessToken = tokenFor(me);
    sessions.set(accessToken, me);
    return ok({ accessToken, refreshToken: rt });
  }),

  http.post(`${BASE}/auth/logout`, authed(() => okVoid())),

  http.get(`${BASE}/me`, ({ request }) => {
    const me = currentUser(request);
    return me ? ok(me) : err(401, 4011, '未登录或登录已过期');
  }),

  http.put(`${BASE}/me/password`, authed(async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { oldPassword?: string; newPassword?: string };
    if (!body.oldPassword || !body.newPassword || body.newPassword.length < 6) {
      return err(400, 4000, '请输入合法的原密码与至少 6 位的新密码');
    }
    return okVoid();
  })),

  // ================= 功能目录 =================
  http.get(`${BASE}/features/my`, authed(() => ok({ features: D.STUDIO_FEATURES }))),

  // ================= 学科知识图谱 =================
  http.get(`${BASE}/kp/graphs`, authed(() => ok(D.kpGraphs))),

  http.get(`${BASE}/kp/nodes`, authed(({ request }) => {
    const url = new URL(request.url);
    const graphId = Number(url.searchParams.get('graphId'));
    if (!Number.isFinite(graphId) || graphId <= 0) {
      return err(400, 4000, 'graphId 参数必填');
    }
    return fromStore(() =>
      D.queryKpNodes({
        graphId,
        grade: url.searchParams.get('grade') ?? undefined,
        chapter: url.searchParams.get('chapter') ?? undefined,
        keyword: url.searchParams.get('keyword') ?? undefined,
      }),
    );
  })),

  http.get(`${BASE}/kp/edges`, authed(({ request }) => {
    const url = new URL(request.url);
    const graphId = Number(url.searchParams.get('graphId'));
    if (!Number.isFinite(graphId) || graphId <= 0) {
      return err(400, 4000, 'graphId 参数必填');
    }
    const crossParam = url.searchParams.get('includeCrossSubject');
    const includeCrossSubject = crossParam === 'false' ? false : true;
    return fromStore(() =>
      D.queryKpEdges({
        graphId,
        includeCrossSubject,
        relation: url.searchParams.get('relation') ?? undefined,
      }),
    );
  })),

  // ================= 知识点学习台与双模讲题 =================
  http.get(`${BASE}/student/kp/catalog`, authed(({ request }) => {
    const url = new URL(request.url);
    const limitRaw = url.searchParams.get('limit');
    return ok(
      D.queryStudentKpCatalog({
        subject: url.searchParams.get('subject') ?? undefined,
        grade: url.searchParams.get('grade') ?? undefined,
        chapter: url.searchParams.get('chapter') ?? undefined,
        keyword: url.searchParams.get('keyword') ?? undefined,
        limit: limitRaw ? Number(limitRaw) : undefined,
      }),
    );
  })),

  http.get(`${BASE}/student/kp/:nodeId/hub`, authed(({ params, request }) => {
    const url = new URL(request.url);
    const preview = url.searchParams.get('preview') === 'true';
    return fromStore(() => D.getStudentKpHub(Number(params.nodeId), preview));
  })),

  http.post(`${BASE}/student/kp/:nodeId/examples/:questionId/check`, authed(async ({ params, request }) => {
    const body = (await request.json().catch(() => ({}))) as { response?: AnswerResponse };
    return fromStore(() =>
      D.checkStudentKpExample(Number(params.nodeId), Number(params.questionId), body?.response),
    );
  })),

  http.get(`${BASE}/student/questions/:questionId/explainer`, authed(({ params }) =>
    fromStore(() => ({ explainer: D.getQuestionExplainer(Number(params.questionId)) })))),

  // ================= 站内重练与复考作答（assignments / attempts） =================
  http.get(`${BASE}/student/assignments`, authed(({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get('status') ?? undefined;
    return ok(D.listStudentAssignments(status));
  })),

  http.post(`${BASE}/student/attempts`, authed(async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { assignmentId?: number };
    return fromStore(() => D.startStudentAttempt(Number(body.assignmentId)));
  })),

  http.get(`${BASE}/student/attempts/:id`, authed(({ params }) =>
    fromStore(() => D.getStudentAttempt(Number(params.id))))),

  http.put(`${BASE}/student/attempts/:id/answers/:qid`, authed(async ({ params, request }) => {
    const body = (await request.json().catch(() => ({}))) as {
      response?: AnswerResponse;
      timeSpentSec?: number;
      flagged?: boolean;
    };
    return fromStore(() =>
      D.submitStudentAttemptAnswer(Number(params.id), Number(params.qid), body),
    );
  })),

  http.post(`${BASE}/student/attempts/:id/submit`, authed(({ params }) =>
    fromStore(() => D.submitStudentAttempt(Number(params.id))))),

  // ================= Graph-CAT 图谱自适应诊断 =================
  http.get(`${BASE}/student/diagnosis/sessions`, authed(() => ok(D.listDiagnosisSessions()))),

  http.post(`${BASE}/student/diagnosis/sessions`, authed(async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as {
      subject: string;
      grade?: string;
      chapter?: string;
      maxQuestions?: number;
    };
    return fromStore(() => D.startDiagnosisSession(body));
  })),

  http.get(`${BASE}/student/diagnosis/sessions/:id/state`, authed(({ params }) =>
    fromStore(() => D.getDiagnosisState(Number(params.id))))),

  http.post(`${BASE}/student/diagnosis/sessions/:id/answer`, authed(async ({ params, request }) => {
    const body = (await request.json().catch(() => ({}))) as {
      questionId: number;
      response?: AnswerResponse | null;
      skipped?: boolean;
      timeSpentSec?: number;
    };
    return fromStore(() => D.submitDiagnosisAnswer(Number(params.id), body));
  })),

  http.get(`${BASE}/student/diagnosis/sessions/:id/report`, authed(({ params }) =>
    fromStore(() => D.getDiagnosisReport(Number(params.id))))),

  // ================= FSRS 科学记忆闪卡 =================
  http.get(`${BASE}/student/flashcards/today`, authed(({ request }) => {
    const url = new URL(request.url);
    const limitRaw = url.searchParams.get('limit');
    const subject = url.searchParams.get('subject') ?? undefined;
    return ok(D.getTodayFlashcards(limitRaw ? Number(limitRaw) : undefined, subject));
  })),

  http.post(`${BASE}/student/flashcards/:id/rate`, authed(async ({ params, request }) => {
    const body = (await request.json().catch(() => ({}))) as { rating: FlashcardRating };
    return fromStore(() => D.rateFlashcard(Number(params.id), body.rating));
  })),

  http.post(`${BASE}/student/flashcards/review-assignment`, authed(async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { subject?: string };
    return fromStore(() => D.createFlashcardReviewAssignment(body?.subject));
  })),

  // ================= 个人错题本 =================
  http.get(`${BASE}/student/wrong-book`, authed(({ request }) => {
    const url = new URL(request.url);
    const status = url.searchParams.get('status') ?? undefined;
    return ok(paginate(D.listWrongBook(status), url));
  })),

  http.put(`${BASE}/student/wrong-book/cause`, authed(async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as { questionId: number; cause: ErrorCause };
    return fromStore(() => {
      D.updateWrongCause(Number(body.questionId), body.cause);
      return null;
    });
  })),

  http.post(`${BASE}/student/wrong-book/:id/redo`, authed(({ params }) =>
    fromStore(() => D.redoWrongItem(Number(params.id))))),

  http.post(`${BASE}/student/wrong-book/redo-all`, authed(() =>
    fromStore(() => D.redoAllWrongItems()))),

  // ================= 个人学习报告 =================
  http.get(`${BASE}/student/report`, authed(() => ok(D.getStudentReport()))),

  // ================= Typst 讲义 / 报告 / 错题册 PDF =================
  http.post(`${BASE}/handouts/pdf`, authed(async ({ request }) => {
    const body = (await request.json().catch(() => ({}))) as GenerateHandoutReq;
    return fromStore(() => D.generateHandoutPdf(body));
  })),

  // ================= 小启 AI 流式答疑（SSE） =================
  http.post(`${BASE}/ai/qa`, authed(async ({ request }) => {
    const req = (await request.json().catch(() => ({}))) as Partial<AiQaRequestDto>;
    const msg = (req.message ?? '').trim();
    const chunks: string[] = [];

    if (req.slideSeq != null && req.beatSeq != null) {
      chunks.push(`【mock 引导】收到你在第 ${req.slideSeq} 页第 ${req.beatSeq} 拍的追问！`);
      chunks.push('这一步先抓住核心不变量：对照公式里的每一个物理量或参数符号，试着判断哪一项保持不变？');
    } else if (req.questionId != null) {
      chunks.push(`【mock 引导】针对第 ${req.questionId} 题「${msg || '思路拆解'}」：`);
      chunks.push('我们先不要急着代入算数值，试着圈出题干里的已知条件和核心守恒关系（例如斜率 $k$ 不变或 $F_{\\text{浮}} = G_{\\text{排}}$），你先说说第一步准备列哪个等式？');
    } else {
      chunks.push(`【mock 引导】关于「${msg || '当前考点'}」，我们可以分三步拆解：`);
      chunks.push('① 先看定义与适用前提；② 再核对核心公式里的符号与单位；③ 用一道简单特例检验结论。你现在最卡壳的是哪一步？');
    }

    const sseBody = [
      ...chunks.map((text) => `event: delta\ndata: ${JSON.stringify({ text })}\n\n`),
      `event: done\ndata: ${JSON.stringify({ requestId: 'mock-studio-qa-1' })}\n\n`,
    ].join('');

    return new HttpResponse(sseBody, {
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
    });
  })),

  // ================= 插图签名直链 =================
  http.get(`${BASE}/uploads/view-url`, authed(({ request }) => {
    const url = new URL(request.url);
    const ossKey = url.searchParams.get('ossKey')?.trim();
    if (!ossKey) return err(400, 4000, 'ossKey 必填');
    return ok({ url: D.buildMockFigureUrl(ossKey) });
  })),
];
