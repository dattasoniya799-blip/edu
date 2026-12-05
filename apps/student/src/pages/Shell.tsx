/**
 * 学生端外壳(电脑网页 + 平板双端自适应):顶部品牌与核心学习闭环导航
 * 触控目标 ≥ 44px;导航聚焦机构班课核心交付链路:今日学习 → 我的课堂 → 课后作业 → 错题本 → 学情报告
 */
import { useState } from 'react';
import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { ChangePasswordModal, useToast } from '@jingyun/ui';
import { api } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { Stage } from '../Stage';

export const TABS = [
  { to: '/', label: '今日学习' },
  { to: '/courses', label: '我的课堂' },
  { to: '/homework', label: '课后作业' },
  { to: '/wrong-book', label: '错题本' },
  { to: '/report', label: '学情报告' },
];

export function Shell() {
  const { me, ready, logout } = useAuth();
  const { toast } = useToast();
  const [pwdOpen, setPwdOpen] = useState(false);

  if (!ready) return <Stage><div className="flex flex-1 items-center justify-center text-ink-3">加载中…</div></Stage>;
  if (!me) return <Navigate to="/login" replace />;

  return (
    <Stage>
      <header className="sticky top-0 z-20 border-b border-line bg-card/95 backdrop-blur">
        <div className="mx-auto flex min-h-[64px] max-w-[1280px] flex-wrap items-center gap-3 px-4 py-2 sm:px-6">
          <div className="flex shrink-0 items-center gap-2 text-[15px] font-extrabold">
            <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-gradient-to-br from-primary to-primary-deep text-xs font-extrabold text-card">鲸</span>
            <span>鲸云AI教育平台</span>
          </div>
          <nav className="order-3 flex w-full gap-1 overflow-x-auto pb-1 md:order-none md:ml-3 md:w-auto md:pb-0">
            {TABS.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.to === '/'}
                className={({ isActive }) =>
                  `min-h-touch flex shrink-0 items-center rounded-pill px-3.5 text-[13.5px] font-semibold transition-all lg:px-4 ${
                    isActive ? 'bg-primary text-card shadow-btn-sm' : 'text-ink-2 hover:bg-bg hover:text-ink'
                  }`
                }
              >
                {t.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2 text-[13px]">
            <div className="flex h-[30px] w-[30px] items-center justify-center rounded-pill bg-orange-soft text-xs font-extrabold text-orange">
              {me.name.slice(-1)}
            </div>
            <span className="font-semibold text-ink">{me.name}</span>
            <button type="button" className="min-h-touch px-2 text-xs text-ink-3 hover:text-primary" onClick={() => setPwdOpen(true)}>
              修改密码
            </button>
            <button type="button" className="min-h-touch px-2 text-xs text-ink-3 hover:text-primary" onClick={logout}>
              退出
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1280px] flex-1 p-4 sm:p-6">
        <Outlet />
      </main>

      <ChangePasswordModal
        open={pwdOpen}
        onClose={() => setPwdOpen(false)}
        touchFriendly
        onSubmitPassword={(oldPassword, newPassword) => api.put('/me/password', { body: { oldPassword, newPassword } })}
        onSuccess={() => {
          setPwdOpen(false);
          toast('密码已修改,请使用新密码重新登录', { variant: 'success' });
          logout();
        }}
      />
    </Stage>
  );
}
