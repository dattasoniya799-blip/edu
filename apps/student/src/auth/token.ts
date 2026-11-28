/** token 存内存 + localStorage(任务卡 B1 要求;同步保存 refreshToken 供 401 单飞静默续期) */
const KEY = 'jingyun.student.token';
const REFRESH_KEY = 'jingyun.student.refresh_token';

let token: string | null = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
let refreshToken: string | null = typeof localStorage !== 'undefined' ? localStorage.getItem(REFRESH_KEY) : null;

export const getToken = (): string | null => token;
export const getRefreshToken = (): string | null => refreshToken;

export function setToken(t: string | null): void {
  token = t;
  if (typeof localStorage !== 'undefined') {
    if (t) localStorage.setItem(KEY, t);
    else localStorage.removeItem(KEY);
  }
}

export function setRefreshToken(rt: string | null): void {
  refreshToken = rt;
  if (typeof localStorage !== 'undefined') {
    if (rt) localStorage.setItem(REFRESH_KEY, rt);
    else localStorage.removeItem(REFRESH_KEY);
  }
}

export function clearTokens(): void {
  setToken(null);
  setRefreshToken(null);
}
