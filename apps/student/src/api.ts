/**
 * 接口调用唯一入口：contracts createClient（宪法：组件内严禁手写 fetch）。
 *
 * 仓库内仅有的两处文档化原生 `fetch` 豁免均收口于本文件：
 *   1. `uploadAnswerPhoto`：对后端 `/uploads/sts` 下发的预签名绝对 `uploadUrl` 直接 `PUT` 原始字节流
 *      （对象存储直传语义不应携带业务 Bearer 鉴权头，且 `createClient` 仅处理相对 `baseUrl` 的 JSON 端点）；
 *   2. `streamAiQa`：`POST /api/v1/ai/qa` 采用 `text/event-stream` SSE 流式分片读取
 *      （`ReadableStream` 增量解码无法走仅解析 JSON 响应体的 `createClient`，但请求体严格复用契约 `AiQaRequestDto`）。
 */
import { ApiError, createClient, ERROR_CODES, type AiQaRequestDto } from '@jingyun/contracts';
import { resolveOssUrlAsync, type FigureSrcResolver } from '@jingyun/ui';
import { clearTokens, getRefreshToken, getToken, setRefreshToken, setToken } from './auth/token';

let unauthorizedHandler: () => void = () => {};

/** AuthProvider 挂载时注入(401 → 清 token 跳登录) */
export function setUnauthorizedHandler(fn: () => void): void {
  unauthorizedHandler = fn;
}

const rawRefreshClient = createClient({
  fetchImpl: (...args: Parameters<typeof fetch>) => fetch(...args),
});

let refreshInFlight: Promise<string | null> | null = null;

function isRefreshBypassPath(url: string): boolean {
  return /\/api\/v1\/auth(?:\/|$|\?)/.test(url) || /\/api\/v1\/me\/password(?:\/|$|\?)/.test(url);
}

/**
 * 单飞刷新 accessToken:并发 401 共享同一个 POST /api/v1/auth/refresh Promise,
 * 成功后回写新 accessToken/refreshToken;失败返回 null 由调用方统一清态跳登录。
 */
async function tryRefreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  const rt = getRefreshToken();
  if (!rt) return null;
  refreshInFlight = (async () => {
    try {
      const r = await rawRefreshClient.post('/auth/refresh', { body: { refreshToken: rt } });
      if (!r.data?.accessToken) return null;
      setToken(r.data.accessToken);
      if (r.data.refreshToken) setRefreshToken(r.data.refreshToken);
      return r.data.accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

async function fetchWithAutoRefresh(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const res = await fetch(input, init);
  if (res.status !== 401 || isRefreshBypassPath(url)) return res;

  const nextToken = await tryRefreshAccessToken();
  if (!nextToken) {
    clearTokens();
    unauthorizedHandler();
    return res;
  }

  const nextHeaders = new Headers(init?.headers);
  nextHeaders.set('Authorization', `Bearer ${nextToken}`);
  const retried = await fetch(input, { ...init, headers: nextHeaders });
  if (retried.status === 401) {
    clearTokens();
    unauthorizedHandler();
  }
  return retried;
}

export const api = createClient({
  getToken,
  fetchImpl: fetchWithAutoRefresh,
});

/**
 * 端点响应 data 的推导类型(从客户端签名反推,页面不再本地重声明报文形状 ——
 * 契约一改立刻编译报错,而 `.data as X` 只要新旧形状部分重叠就照过)。
 */
export type GetData<P extends Parameters<typeof api.get>[0]> =
  Awaited<ReturnType<typeof api.get<P>>> extends { data: infer D } ? D : never;
export type PostData<P extends Parameters<typeof api.post>[0]> =
  Awaited<ReturnType<typeof api.post<P>>> extends { data: infer D } ? D : never;

/**
 * REV-front #1:由 ossKey 换后端签名直链。
 * 2026-08-31 契约收口:`GET /uploads/view-url` 已进 openapi,此处为完全类型化调用
 * (历史上曾因端点不在契约而做类型放宽,已移除)。
 */
async function fetchViewUrl(ossKey: string): Promise<string> {
  const r = await api.get('/uploads/view-url', { query: { ossKey } });
  return r.data.url;
}

/** 题目插图源解析器(传给 @jingyun/ui QuestionFigures / OssImage 的 resolveSrc) */
export const resolveFigureSrc: FigureSrcResolver = (ossKey) => resolveOssUrlAsync(ossKey, fetchViewUrl);

/** 解答题拍照:大小上限(后端 putLocal 上限 25MB,此处留余量给 UI 早拦) */
export const MAX_ANSWER_PHOTO_BYTES = 15 * 1024 * 1024;

/**
 * 解答题拍照真上传(#2,两步直传,契约形状同教师录题插图):
 *   1. POST /uploads/sts(purpose=answer_photo)→ { uploadUrl, ossKey }(走 contracts createClient,带 token)
 *   2. 对 uploadUrl 直接 PUT 原始文件字节 —— 仓库两处文档化原生 fetch 豁免之一(另一处为下方 streamAiQa 的 SSE 流式读取):
 *      uploadUrl 是 sts 下发的预签名**绝对 URL**(local 驱动指向 PUT /uploads/local/{token};OSS 驱动指向外部对象存储),
 *      createClient 只表达相对 baseUrl 的 JSON 契约路径,预签名直传按其语义绕过鉴权头直接 PUT(mock 由 msw 拦截)。
 * 返回入库用的真实 ossKey;任一步失败抛错(调用方提示用户、不落假 key)。
 */
export async function uploadAnswerPhoto(file: File): Promise<string> {
  if (file.size > MAX_ANSWER_PHOTO_BYTES) throw new Error('照片不能超过 15MB,请压缩后重试');
  const sts = await api.post('/uploads/sts', {
    body: { purpose: 'answer_photo', fileName: file.name },
  });
  const { uploadUrl, ossKey } = sts.data;
  const res = await fetch(uploadUrl, { method: 'PUT', body: file });
  if (!res.ok) throw new Error(`照片上传失败(HTTP ${res.status}),请重试`);
  return ossKey;
}

/**
 * 业务错误文案(ApiError 的 message 即服务端下发的 message)
 */
export function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof Error && e.message && e.message !== 'error') return e.message;
  return fallback;
}

/** 复用 @jingyun/contracts 生成的 AiQaRequestDto，保持导出别名向后兼容 */
export type AiQaRequest = AiQaRequestDto;

function parseSseChunk(
  rawBlock: string,
  onDelta: (text: string) => void,
  onDone?: (requestId: string) => void,
): void {
  let event = 'message';
  const dataLines: string[] = [];
  for (const rawLine of rawBlock.split('\n')) {
    const line = rawLine.replace(/\r$/, '');
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
  }
  if (dataLines.length === 0) return;
  const rawData = dataLines.join('\n');
  try {
    const parsed = JSON.parse(rawData) as { text?: string; requestId?: string };
    if (event === 'delta' && typeof parsed.text === 'string') {
      onDelta(parsed.text);
    } else if (event === 'done') {
      onDone?.(parsed.requestId ?? '');
    }
  } catch {
    // 忽略非 JSON 心跳或格式异常分片
  }
}

/**
 * POST /ai/qa (SSE 流式答疑;支持双模课举手上下文 kpNodeId/slideSeq/beatSeq)
 * createClient 仅支持 JSON 响应,故 SSE 流式端点统一收口在 api.ts。
 */
export async function streamAiQa(
  body: AiQaRequest,
  handlers: {
    onDelta: (text: string) => void;
    onDone?: (requestId: string) => void;
    signal?: AbortSignal;
  },
): Promise<void> {
  const token = getToken();
  const res = await fetchWithAutoRefresh('/api/v1/ai/qa', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    signal: handlers.signal,
  });
  if (!res.ok) {
    const errJson = (await res.json().catch(() => ({ message: `HTTP ${res.status}` }))) as {
      code?: number;
      message?: string;
    };
    throw new ApiError(errJson.code ?? -1, errJson.message ?? `HTTP ${res.status}`, undefined, res.status);
  }

  if (!res.body) {
    const full = await res.text();
    for (const block of full.split(/\r?\n\r?\n/)) {
      if (block.trim()) parseSseChunk(block, handlers.onDelta, handlers.onDone);
    }
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const parts = buf.split(/\r?\n\r?\n/);
    buf = parts.pop() ?? '';
    for (const block of parts) {
      if (block.trim()) parseSseChunk(block, handlers.onDelta, handlers.onDone);
    }
  }
  if (buf.trim()) parseSseChunk(buf, handlers.onDelta, handlers.onDone);
}

/**
 * 409·唯一约束冲突(server P2002 →「资源已存在或唯一约束冲突」):
 * dev StrictMode 双发 POST /student/attempts 撞唯一索引的典型症状。
 * 服务端正在做创建幂等化 —— 此类错误重试一次创建即可拿到已有 attempt。
 */
export function isConflictAlreadyExists(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false;
  return e.httpStatus === 409 && (e.message.includes('已存在') || e.message.includes('唯一约束'));
}

/**
 * 409·作业已完成(server BizException 4502「该作业已完成,不可重复作答」):
 * 无 ?attempt= 直开已完成作业时触发 —— 应改从作业列表取 myAttempt.attemptId 看成绩单。
 */
export function isConflictAttemptCompleted(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false;
  return (e.httpStatus === 409 || e.code === ERROR_CODES.ATTEMPT_STATE)
    && (e.message.includes('已完成') || e.message.includes('不可重复作答'));
}
