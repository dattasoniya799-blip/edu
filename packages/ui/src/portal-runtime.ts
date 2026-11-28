/**
 * 三端(admin / teacher / student)共享的前端运行态基础设施:
 * 1) `purgeStaleMockWorker`: 真实模式启动前注销残留的 MSW Service Worker,防止 `/api` 被挂死;
 * 2) `createTokenStore`: 内存 + localStorage 双写 token / refreshToken 存储(各端使用独立 storage key);
 * 3) `createAutoRefreshFetch`: 401 单飞静默刷新 `accessToken`(`POST /auth/refresh`),
 *    并对 `/auth/*` 与 `/me/password`(自助改密输错原密码返 401)豁免全局登出。
 */
import { createClient } from '@jingyun/contracts';

export interface PortalTokenStore {
  getToken: () => string | null;
  setToken: (token: string | null) => void;
  getRefreshToken: () => string | null;
  setRefreshToken: (refreshToken: string | null) => void;
  clearTokens: () => void;
}

export function createTokenStore(tokenKey: string, refreshKey = `${tokenKey}.refresh`): PortalTokenStore {
  let token: string | null =
    typeof localStorage !== 'undefined' ? localStorage.getItem(tokenKey) : null;
  let refreshToken: string | null =
    typeof localStorage !== 'undefined' ? localStorage.getItem(refreshKey) : null;

  const setToken = (t: string | null): void => {
    token = t;
    if (typeof localStorage !== 'undefined') {
      if (t) localStorage.setItem(tokenKey, t);
      else localStorage.removeItem(tokenKey);
    }
  };

  const setRefreshToken = (rt: string | null): void => {
    refreshToken = rt;
    if (typeof localStorage !== 'undefined') {
      if (rt) localStorage.setItem(refreshKey, rt);
      else localStorage.removeItem(refreshKey);
    }
  };

  return {
    getToken: () => token,
    setToken,
    getRefreshToken: () => refreshToken,
    setRefreshToken,
    clearTokens: () => {
      setToken(null);
      setRefreshToken(null);
    },
  };
}

function isRefreshBypassPath(url: string): boolean {
  return /\/api\/v1\/auth(?:\/|$|\?)/.test(url) || /\/api\/v1\/me\/password(?:\/|$|\?)/.test(url);
}

export function createAutoRefreshFetch(opts: {
  store: PortalTokenStore;
  onUnauthorized: () => void;
}): typeof fetch {
  const rawRefreshClient = createClient({
    fetchImpl: (...args: Parameters<typeof fetch>) => fetch(...args),
  });
  let refreshInFlight: Promise<string | null> | null = null;

  const tryRefreshAccessToken = (): Promise<string | null> => {
    if (refreshInFlight) return refreshInFlight;
    const rt = opts.store.getRefreshToken();
    if (!rt) return Promise.resolve(null);
    refreshInFlight = (async () => {
      try {
        const r = await rawRefreshClient.post('/auth/refresh', { body: { refreshToken: rt } });
        if (!r.data?.accessToken) return null;
        opts.store.setToken(r.data.accessToken);
        if (r.data.refreshToken) opts.store.setRefreshToken(r.data.refreshToken);
        return r.data.accessToken;
      } catch {
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
    return refreshInFlight;
  };

  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const res = await fetch(input, init);
    if (res.status !== 401 || isRefreshBypassPath(url)) return res;

    const nextToken = await tryRefreshAccessToken();
    if (!nextToken) {
      opts.store.clearTokens();
      opts.onUnauthorized();
      return res;
    }

    const nextHeaders = new Headers(init?.headers);
    nextHeaders.set('Authorization', `Bearer ${nextToken}`);
    const retried = await fetch(input, { ...init, headers: nextHeaders });
    if (retried.status === 401) {
      opts.store.clearTokens();
      opts.onUnauthorized();
    }
    return retried;
  };
}

export async function purgeStaleMockWorker(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    const stale = regs.filter((r) =>
      [r.active, r.installing, r.waiting].some((w) => w?.scriptURL.includes('mockServiceWorker')),
    );
    if (stale.length === 0) return;
    await Promise.all(stale.map((r) => r.unregister()));
    if (typeof window !== 'undefined' && 'caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    console.warn('[mock] 真实模式检测到残留 MSW service worker,已注销并清缓存,重载页面');
    window.location.reload();
    await new Promise<never>(() => {});
  } catch {
    /* 注销失败不阻断启动 */
  }
}
