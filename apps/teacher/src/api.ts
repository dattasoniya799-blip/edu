/** 接口调用唯一入口:contracts createClient(宪法:禁止手写 fetch) */
import { createClient } from '@jingyun/contracts';
import { resolveOssUrlAsync, type FigureSrcResolver } from '@jingyun/ui';
import { getToken } from './auth/token';

let unauthorizedHandler: () => void = () => {};
/** 自助改密 PUT /me/password 原密码输错会返 401:抑制全局清 token 跳登录,交由弹窗提示「原密码错误」 */
let suppressUnauthorized = 0;

/** AuthProvider 挂载时注入(401 → 清 token 跳登录) */
export function setUnauthorizedHandler(fn: () => void): void {
  unauthorizedHandler = fn;
}

const rawApi = createClient({
  getToken,
  onUnauthorized: () => {
    if (suppressUnauthorized > 0) return;
    unauthorizedHandler();
  },
});

export const api: typeof rawApi = {
  ...rawApi,
  put: (async (path, args) => {
    if (path === '/me/password') {
      suppressUnauthorized += 1;
      try {
        return await rawApi.put(path, args);
      } finally {
        suppressUnauthorized -= 1;
      }
    }
    return rawApi.put(path, args);
  }) as typeof rawApi.put,
};

/**
 * 端点响应 data 的推导类型(与 courseware/lib/coursewareApi.ts 的 PostBody 同一手法:
 * 从客户端签名反推,页面不再本地重声明报文形状 —— 契约一改立刻编译报错,
 * 而 `.data as X` 只要新旧形状部分重叠就照过)。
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
