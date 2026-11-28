/** 接口调用唯一入口:contracts createClient(宪法:禁止手写 fetch) */
import { createClient } from '@jingyun/contracts';
import { createAutoRefreshFetch, resolveOssUrlAsync, type FigureSrcResolver } from '@jingyun/ui';
import { getToken, tokenStore } from './auth/token';

let unauthorizedHandler: () => void = () => {};

/** AuthProvider 挂载时注入(401 续期失败 → 清 token 跳登录) */
export function setUnauthorizedHandler(fn: () => void): void {
  unauthorizedHandler = fn;
}

export const api = createClient({
  getToken,
  fetchImpl: createAutoRefreshFetch({
    store: tokenStore,
    onUnauthorized: () => unauthorizedHandler(),
  }),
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
