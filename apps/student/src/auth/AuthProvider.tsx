import type { ReactNode } from 'react';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { MeDto, Role } from '@jingyun/contracts';
import { api, setUnauthorizedHandler } from '../api';
import { clearTokens, getToken, setRefreshToken, setToken } from './token';

/** 本端角色:学生(平板) */
export const APP_ROLE: Role = 'student';
export const ROLE_LABEL: Record<Role, string> = { admin: '管理员', teacher: '教师', student: '学生' };

interface AuthCtx {
  me: MeDto | null;
  ready: boolean;
  /** 学生登录:学号 + 密码,换取 JWT(密码登录,取代旧扫码/登录码) */
  loginWithPassword: (studentNo: string, password: string) => Promise<MeDto>;
  logout: () => void;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<MeDto | null>(null);
  const [ready, setReady] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearTokens();
      setMe(null);
      navigate('/login', { replace: true });
    });
  }, [navigate]);

  useEffect(() => {
    if (!getToken()) { setReady(true); return; }
    api.get('/me')
      .then((r) => setMe(r.data))
      .catch(() => clearTokens())
      .finally(() => setReady(true));
  }, []);

  const loginWithPassword = useCallback(async (studentNo: string, password: string) => {
    const r = await api.post('/auth/student/login', {
      body: { studentNo: studentNo.trim(), password },
    });
    const { accessToken, refreshToken, me: who } = r.data;
    if (who.role !== APP_ROLE) {
      throw new Error(`该账号是${ROLE_LABEL[who.role]}账号,请前往${ROLE_LABEL[who.role]}端登录`);
    }
    setToken(accessToken);
    setRefreshToken(refreshToken ?? null);
    setMe(who);
    return who;
  }, []);

  const logout = useCallback(() => {
    api.post('/auth/logout').catch(() => undefined);
    clearTokens();
    setMe(null);
    navigate('/login', { replace: true });
  }, [navigate]);

  const value = useMemo(() => ({ me, ready, loginWithPassword, logout }), [me, ready, loginWithPassword, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth 必须在 <AuthProvider> 内使用');
  return ctx;
}
