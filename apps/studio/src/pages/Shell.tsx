/**
 * 智学工坊（@jingyun/studio）主工作台外壳
 * 桌面/平板自适应浅色侧边栏（232px，移动端可抽屉折叠）+ 顶部面包屑与快捷检索 + 小启 AI 全局抽屉。
 */
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ChangePasswordModal, useToast } from '@jingyun/ui';
import { api } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { AiTutorDrawer, type AiTutorContext } from '../components/AiTutorDrawer';

export interface StudioNavItem {
  to: string;
  label: string;
  icon: string;
  desc: string;
}

export const NAV_ITEMS: StudioNavItem[] = [
  { to: '/', label: '探索台', icon: '✨', desc: '全局检索与今日学习流' },
  { to: '/knowledge', label: '知识全景', icon: '🕸', desc: '大纲目录与交互图谱' },
  { to: '/animations', label: '交互动画', icon: '🎬', desc: '232 参数化数理化实验' },
  { to: '/review', label: '诊断与记忆', icon: '🧭', desc: '图谱摸底与科学闪卡' },
  { to: '/wrong', label: '错题与讲义', icon: '📓', desc: '错题复盘与纸质讲义' },
];

const GENERAL_TUTOR_CONTEXT: AiTutorContext = {
  title: '随时问小启 · 自主学习模式',
  subtitle: '支持数学、物理、化学概念梳理、公式推导与题型思路启发讲解',
};

function resolveBreadcrumbs(pathname: string): { section: string; detail?: string } {
  if (pathname === '/') return { section: '探索台' };
  if (pathname.startsWith('/knowledge')) return { section: '知识全景' };
  if (pathname.startsWith('/kp/')) return { section: '知识全景', detail: '知识点超级学习台' };
  if (pathname.startsWith('/animations')) return { section: '交互动画' };
  if (pathname.startsWith('/review/diagnosis/')) return { section: '诊断与记忆', detail: '自适应诊断报告' };
  if (pathname.startsWith('/review')) return { section: '诊断与记忆' };
  if (pathname.startsWith('/wrong')) return { section: '错题与讲义' };
  return { section: '探索台' };
}

export function Shell() {
  const { me, ready, logout } = useAuth();
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [tutorOpen, setTutorOpen] = useState(false);

  const crumbs = useMemo(() => resolveBreadcrumbs(location.pathname), [location.pathname]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-sm text-ink-3">
        正在进入智学工坊…
      </div>
    );
  }
  if (!me) return <Navigate to="/login" replace />;

  const renderSidebarBody = () => (
    <>
      <div className="px-5 pb-4 pt-5">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            navigate('/');
          }}
          className="flex w-full items-center gap-2.5 text-left"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-gradient-to-br from-primary to-violet text-sm font-extrabold text-card shadow-btn-sm">
            鲸
          </span>
          <div className="min-w-0">
            <div className="truncate text-[14.5px] font-extrabold tracking-tight text-ink">
              鲸云 · 智学工坊
            </div>
            <div className="truncate text-[11px] font-medium text-ink-3">
              个人 AI 自主学习空间
            </div>
          </div>
        </button>
      </div>

      <nav aria-label="主导航" className="flex flex-1 flex-col gap-1 px-3 py-1">
        {NAV_ITEMS.map((item) => {
          const forceActive = item.to === '/knowledge' && location.pathname.startsWith('/kp/');
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) => {
                const active = isActive || forceActive;
                return `min-h-touch flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-[13.5px] transition-colors ${
                  active
                    ? 'bg-primary-soft font-bold text-primary'
                    : 'font-medium text-ink-2 hover:bg-bg hover:text-ink'
                }`;
              }}
            >
              <span aria-hidden className="w-[20px] shrink-0 text-center text-[15px]">
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="flex flex-col gap-3 border-t border-line p-3.5">
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setTutorOpen(true);
          }}
          className="min-h-touch flex w-full items-center justify-center gap-2 rounded-[10px] border-[1.5px] border-violet/35 bg-violet-soft px-3.5 py-2 text-[13px] font-bold text-violet transition-all hover:border-violet hover:bg-violet hover:text-card"
        >
          <span aria-hidden>✨</span>
          <span>随时问小启</span>
        </button>

        <div className="flex items-center gap-2.5 rounded-[10px] bg-bg/70 px-2.5 py-2 text-[12.5px] text-ink-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill bg-primary-soft text-[13px] font-extrabold text-primary">
            {me.name.slice(0, 1)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate font-bold text-ink">{me.name}</div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px]">
              <button
                type="button"
                className="text-ink-3 transition-colors hover:text-primary"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setPwdOpen(true);
                }}
              >
                修改密码
              </button>
              <span className="text-line">·</span>
              <button
                type="button"
                className="text-ink-3 transition-colors hover:text-red"
                onClick={logout}
              >
                退出登录
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-bg font-sans text-ink">
      {/* 桌面端固定左侧边栏（232px） */}
      <aside className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col border-r border-line bg-card lg:flex">
        {renderSidebarBody()}
      </aside>

      {/* 移动端折叠抽屉侧边栏 */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex bg-ink/35 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            aria-label="移动导航菜单"
            className="flex h-full w-[232px] flex-col border-r border-line bg-card shadow-card"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarBody()}
          </aside>
        </div>
      )}

      {/* 主内容列 */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-[58px] items-center justify-between gap-3 border-b border-line bg-card/95 px-4 backdrop-blur lg:px-7">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              aria-label="打开导航菜单"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="min-h-touch flex w-10 items-center justify-center rounded-[10px] border border-line bg-card text-base text-ink-2 hover:border-primary hover:text-primary lg:hidden"
            >
              ☰
            </button>
            <div className="flex min-w-0 items-center gap-1.5 truncate text-[13px] text-ink-2">
              <span className="hidden sm:inline">智学工坊</span>
              <span className="hidden text-ink-3 sm:inline">/</span>
              <b className="truncate text-ink">{crumbs.section}</b>
              {crumbs.detail && (
                <>
                  <span className="text-ink-3">/</span>
                  <span className="truncate font-semibold text-primary">{crumbs.detail}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/knowledge')}
              className="min-h-touch inline-flex items-center gap-2 rounded-pill border border-line bg-bg px-3.5 text-xs font-semibold text-ink-2 transition-all hover:border-primary hover:bg-primary-soft/60 hover:text-primary"
            >
              <span aria-hidden>🔍</span>
              <span className="hidden sm:inline">检索知识图谱</span>
              <span className="sm:hidden">知识图谱</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 lg:px-7 lg:py-6">
          <Outlet />
        </main>
      </div>

      <ChangePasswordModal
        open={pwdOpen}
        touchFriendly
        onClose={() => setPwdOpen(false)}
        onSubmitPassword={(oldPassword, newPassword) =>
          api.put('/me/password', { body: { oldPassword, newPassword } })
        }
        onSuccess={() => {
          setPwdOpen(false);
          toast('密码已修改，请使用新密码重新登录', { variant: 'success' });
          logout();
        }}
      />

      <AiTutorDrawer
        open={tutorOpen}
        context={GENERAL_TUTOR_CONTEXT}
        onClose={() => setTutorOpen(false)}
      />
    </div>
  );
}

/** 统一页面头部（21px/800 标题 + 副标题 + 右侧操作区） */
export function PageHead({
  title,
  sub,
  actions,
}: {
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[21px] font-extrabold text-ink">{title}</h1>
        {sub && <div className="mt-1 text-[13px] text-ink-2">{sub}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}
