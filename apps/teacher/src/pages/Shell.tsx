/**
 * 后台布局(原型 .portal:浅色侧边栏 + 58px topbar + 内容区)
 * 激活项 = primarySoft 底 + primary 字(风格基线)
 */
import { useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { ApiError } from '@jingyun/contracts';
import { Button, Modal, useToast } from '@jingyun/ui';
import { api } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { useFeatures } from '../features/FeaturesProvider';

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  /** 分组标题(出现在该项上方) */
  group?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: '工作台', icon: '◧', group: '教 学' },
  { to: '/courses', label: '我的课程', icon: '▦' },
  { to: '/assignments', label: '作业', icon: '✦' },
  { to: '/knowledge', label: '知识点内容库', icon: '📘' },
  { to: '/bank', label: '题库维护', icon: '▤' },
  { to: '/papers', label: '试卷库', icon: '▥' },
  { to: '/resources', label: '资源库', icon: '▣' },
  { to: '/analytics', label: '学情分析', icon: '◔', group: '学 生' },
];

/** 实验室分区(E1):仅当 /features/my 含教师向条目时才挂进导航 */
export const LAB_NAV_ITEM: NavItem = { to: '/lab', label: '实验室', icon: '🧪', group: '内 测' };

export function navItems(hasLabEntries: boolean): NavItem[] {
  return hasLabEntries ? [...NAV_ITEMS, LAB_NAV_ITEM] : NAV_ITEMS;
}

const ROLE_TITLE = '教师工作台';
const CRUMB_PREFIX = '教师端';

const PWD_INPUT_CLS = 'w-full rounded-[10px] border-[1.5px] border-line bg-card px-3 py-2 text-[13.5px] outline-none focus:border-primary';

function ChangePasswordModal({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const resetAndClose = () => {
    if (busy) return;
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError('');
    onClose();
  };

  const submit = async () => {
    setError('');
    if (!oldPassword) { setError('请输入原密码'); return; }
    if (newPassword.length < 8) { setError('新密码长度不能少于 8 位'); return; }
    if (newPassword === oldPassword) { setError('新密码不能与原密码相同'); return; }
    if (confirmPassword !== newPassword) { setError('两次输入的新密码不一致'); return; }

    setBusy(true);
    try {
      await api.put('/me/password', { body: { oldPassword, newPassword } });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onSuccess();
    } catch (e) {
      if (e instanceof ApiError && e.httpStatus === 401) {
        setError('原密码错误');
      } else {
        setError(e instanceof Error && e.message ? e.message : '修改密码失败,请重试');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title="修改登录密码"
      onClose={resetAndClose}
      width={420}
      footer={(
        <>
          <Button onClick={resetAndClose} disabled={busy}>取消</Button>
          <Button variant="primary" onClick={() => void submit()} disabled={busy}>
            {busy ? '提交中…' : '确认修改'}
          </Button>
        </>
      )}
    >
      <div className="flex flex-col gap-3.5">
        <label className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-bold text-ink-2">原密码</span>
          <input
            type="password"
            autoComplete="current-password"
            className={PWD_INPUT_CLS}
            value={oldPassword}
            onChange={(e) => setOldPassword(e.target.value)}
            placeholder="请输入当前登录密码"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-bold text-ink-2">新密码</span>
          <input
            type="password"
            autoComplete="new-password"
            className={PWD_INPUT_CLS}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="至少 8 位字符"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-bold text-ink-2">确认新密码</span>
          <input
            type="password"
            autoComplete="new-password"
            className={PWD_INPUT_CLS}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="请再次输入新密码"
          />
        </label>
        {error && (
          <div role="alert" className="rounded-[9px] bg-red-soft px-3 py-2 text-xs font-semibold text-red">
            {error}
          </div>
        )}
        <div className="rounded-[10px] bg-bg px-3 py-2 text-xs text-ink-3">
          修改成功后旧登录凭证立即作废,需使用新密码重新登录。
        </div>
      </div>
    </Modal>
  );
}

export function Shell() {
  const { me, ready, logout } = useAuth();
  const { labEntries } = useFeatures();
  const { toast } = useToast();
  const location = useLocation();
  const [pwdOpen, setPwdOpen] = useState(false);
  if (!ready) return <div className="flex min-h-screen items-center justify-center text-ink-3">加载中…</div>;
  if (!me) return <Navigate to="/login" replace />;
  const items = navItems(labEntries.length > 0);
  const current = items.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)))?.label
    // B4 子页面:讲次编排/组卷/监控归「我的课程」;批改复核归「作业」(走查 E-6:此前也归我的课程)
    ?? (/^\/lessons/.test(location.pathname) ? '我的课程'
      : /^\/grading/.test(location.pathname) ? '作业'
      // AI 生成课件向导(/courseware/new)是内测功能,入口在实验室分区,面包屑随之归属「实验室」
      : /^\/courseware/.test(location.pathname) ? '实验室' : '');

  return (
    <div className="flex min-h-screen bg-bg font-sans text-ink">
      <aside className="flex w-[228px] shrink-0 flex-col border-r border-line bg-card">
        <div className="px-5 pb-3 pt-[22px]">
          <div className="flex items-center gap-2 text-[15px] font-extrabold">
            <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-gradient-to-br from-primary to-primary-deep text-xs font-extrabold text-card">鲸</span>
            {me.orgName}
          </div>
          <div className="mt-1 pl-8 text-[11.5px] text-ink-3">{ROLE_TITLE}</div>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 px-3 py-2">
          {items.map((item) => (
            <div key={item.to}>
              {item.group && <div className="px-2.5 pb-1.5 pt-3.5 text-[11px] tracking-[0.08em] text-ink-3">{item.group}</div>}
              <NavLink
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex w-full items-center gap-2.5 rounded-[10px] px-3 py-[9px] text-[13.5px] transition-colors ${
                    isActive ? 'bg-primary-soft font-bold text-primary' : 'font-medium text-ink-2 hover:bg-bg hover:text-ink'
                  }`
                }
              >
                <span className="w-[18px] text-center text-[15px]">{item.icon}</span>
                {item.label}
              </NavLink>
            </div>
          ))}
        </nav>
        <div className="flex items-center gap-2.5 border-t border-line px-4 py-3.5 text-[12.5px] text-ink-2">
          <div className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-pill bg-orange-soft text-[13px] font-extrabold text-orange">
            {me.name.slice(0, 1)}
          </div>
          <div>
            {me.name}
            <div className="mt-0.5 flex items-center gap-2">
              <button type="button" className="text-ink-3 hover:text-primary" onClick={() => setPwdOpen(true)}>修改密码</button>
              <span className="text-line">·</span>
              <button type="button" className="text-ink-3 hover:text-primary" onClick={logout}>退出登录</button>
            </div>
          </div>
        </div>
      </aside>

      <ChangePasswordModal
        open={pwdOpen}
        onClose={() => setPwdOpen(false)}
        onSuccess={() => {
          setPwdOpen(false);
          toast('密码已修改,请使用新密码重新登录', { variant: 'success' });
          logout();
        }}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-[58px] items-center gap-3.5 border-b border-line bg-card px-7">
          <div className="text-[13px] text-ink-2">
            {CRUMB_PREFIX} / <b className="text-ink">{current}</b>
          </div>
        </div>
        <div className="flex-1 p-7">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

/** 页面头(原型 page-head:21px/800 标题 + sub + 右侧 actions) */
export function PageHead({ title, sub, actions }: { title: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="text-[21px] font-extrabold">{title}</h2>
        {sub && <div className="mt-1 text-[13px] text-ink-2">{sub}</div>}
      </div>
      {actions && <div className="flex gap-2.5">{actions}</div>}
    </div>
  );
}
