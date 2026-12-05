/**
 * 智学工坊接口调用唯一入口：contracts createClient（宪法：组件内严禁手写 fetch）。
 *
 * 本文件仅集中保留两处文档化原生 `fetch` 豁免：
 *   1. `streamAiQa`：`POST /api/v1/ai/qa` 采用 `text/event-stream` SSE 流式读取，
 *      无法走仅解析 JSON 的 `createClient`，请求体严格复用契约 `AiQaRequestDto`；
 *   2. `fetchAnimCatalog`：读取同源静态资源 `/anim/catalog.json`（由 `labs/anim-library` 离线构建，
 *      非后端业务 API 端点，开发态由 Vite 中间件直出、生产由 nginx `/anim/` 静态托管）。
 */
import { ApiError, createClient, type AiQaRequestDto } from '@jingyun/contracts';
import { createAutoRefreshFetch, resolveOssUrlAsync, type FigureSrcResolver } from '@jingyun/ui';
import { getToken, tokenStore } from './auth/token';
import type { AnimCatalog } from './lib/animCatalog';

let unauthorizedHandler: () => void = () => {};

/** AuthProvider 挂载时注入(401 → 清 token 跳登录) */
export function setUnauthorizedHandler(fn: () => void): void {
  unauthorizedHandler = fn;
}

const fetchWithAutoRefresh = createAutoRefreshFetch({
  store: tokenStore,
  onUnauthorized: () => unauthorizedHandler(),
});

export const api = createClient({
  getToken,
  fetchImpl: fetchWithAutoRefresh,
});

export type GetData<P extends Parameters<typeof api.get>[0]> =
  Awaited<ReturnType<typeof api.get<P>>> extends { data: infer D } ? D : never;
export type PostData<P extends Parameters<typeof api.post>[0]> =
  Awaited<ReturnType<typeof api.post<P>>> extends { data: infer D } ? D : never;

async function fetchViewUrl(ossKey: string): Promise<string> {
  const r = await api.get('/uploads/view-url', { query: { ossKey } });
  return r.data.url;
}

/** 题目插图源解析器(传给 @jingyun/ui QuestionFigures / OssImage 的 resolveSrc) */
export const resolveFigureSrc: FigureSrcResolver = (ossKey) => resolveOssUrlAsync(ossKey, fetchViewUrl);

/** 业务错误文案(ApiError 的 message 即服务端下发的 message) */
export function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof Error && e.message && e.message !== 'error') return e.message;
  return fallback;
}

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
 * POST /ai/qa (SSE 流式答疑;支持知识点与双模课举手上下文)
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

let animCatalogCache: AnimCatalog | null = null;
let animCatalogPending: Promise<AnimCatalog> | null = null;

export function resetAnimCatalogCache(): void {
  animCatalogCache = null;
  animCatalogPending = null;
}

/**
 * 读取同源静态动画库目录 `/anim/catalog.json`（零依赖离线构建产物，非业务 API）。
 */
export async function fetchAnimCatalog(url = '/anim/catalog.json'): Promise<AnimCatalog> {
  if (animCatalogCache) return animCatalogCache;
  if (animCatalogPending) return animCatalogPending;
  animCatalogPending = fetch(url)
    .then(async (res) => {
      if (!res.ok) throw new Error(`动画库目录加载失败(HTTP ${res.status})`);
      const parsed = (await res.json()) as AnimCatalog;
      animCatalogCache = parsed;
      return parsed;
    })
    .finally(() => {
      animCatalogPending = null;
    });
  return animCatalogPending;
}
