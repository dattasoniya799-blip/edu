/** 智学工坊 token 存内存 + localStorage(与学生/教师/管理端独立命名空间，避免多标签串态) */
import { createTokenStore } from '@jingyun/ui';

export const tokenStore = createTokenStore('jingyun.studio.token', 'jingyun.studio.refresh_token');
export const { getToken, setToken, getRefreshToken, setRefreshToken, clearTokens } = tokenStore;
