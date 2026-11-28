/** token 存内存 + localStorage(同步保存 refreshToken 供 401 单飞静默续期) */
import { createTokenStore } from '@jingyun/ui';

export const tokenStore = createTokenStore('jingyun.teacher.token', 'jingyun.teacher.refresh_token');
export const { getToken, setToken, getRefreshToken, setRefreshToken, clearTokens } = tokenStore;
