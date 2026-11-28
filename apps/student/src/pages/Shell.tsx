/**
 * 学生端外壳(平板横屏 1180×820):顶部 logo + 胶囊 Tab(激活 = primary 实底白字)
 * 触控目标 ≥ 44px;按 MVP 裁剪:无学分/连续天数(激励体系延后)
 */
import { useState, type FormEvent } from 'react';
import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { Button, Modal, useToast } from '@jingyun/ui';
import { api, errorMessage } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { Stage } from '../Stage';

const TABS = [
  { to: '/', label: '今日' },
  { to: '/kp', label: '知识库' },
  { to: '/courses', label: '我的课程' },
  { to: '/homework', label: '作业' },
  { to: '/wrong-book', label: '错题本' },
  { to: '/report', label: '报告' },
];

export function Shell() {
  const { me, ready, logout } = useAuth();
  const { toast } = useToast();
  const [pwdOpen, setPwdOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSaving, setPwdSaving] = useState(false);

  if (!ready) return <Stage><div className="flex flex-1 items-center justify-center text-ink-3">加载中…</div></Stage>;
  if (!me) return <Navigate to="/login" replace />;

  const openPwdModal = () => {
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPwdError(null);
    setPwdOpen(true);
  };

  const closePwdModal = () => {
    if (pwdSaving) return;
    setPwdOpen(false);
    setPwdError(null);
  };

  const submitPassword = async (e?: FormEvent) => {
    e?.preventDefault();
    if (pwdSaving) return;
    if (!oldPassword) {
      setPwdError('请输入原密码');
      return;
    }
    if (newPassword.length < 8) {
      setPwdError('新密码至少需要 8 位字符');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('两次输入的新密码不一致');
      return;
    }
    if (newPassword === oldPassword) {
      setPwdError('新密码不能与原密码相同');
      return;
    }
    setPwdSaving(true);
    setPwdError(null);
    try {
      await api.put('/me/password', { body: { oldPassword, newPassword } });
      setPwdOpen(false);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast('密码修改成功', { variant: 'success' });
    } catch (err) {
      setPwdError(errorMessage(err, '修改密码失败,请检查原密码是否正确'));
    } finally {
      setPwdSaving(false);
    }
  };

  return (
    <Stage>
      <div className="flex h-[64px] shrink-0 items-center gap-3.5 border-b border-line bg-card px-6">
        <div className="flex items-center gap-2 text-[15px] font-extrabold">
          <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-gradient-to-br from-primary to-primary-deep text-xs font-extrabold text-card">鲸</span>
          鲸云AI教育平台
        </div>
        <nav className="ml-3.5 flex gap-0.5">
          {TABS.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.to === '/'}
              className={({ isActive }) =>
                `min-h-touch flex items-center rounded-pill px-4 text-[13.5px] font-semibold transition-all ${
                  isActive ? 'bg-primary text-card shadow-btn-sm' : 'text-ink-2 hover:text-ink'
                }`
              }
            >
              {t.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2.5 text-[13px]">
          <div className="flex h-[30px] w-[30px] items-center justify-center rounded-pill bg-orange-soft text-xs font-extrabold text-orange">
            {me.name.slice(-1)}
          </div>
          {me.name}
          <button type="button" className="min-h-touch px-2 text-xs text-ink-3 hover:text-primary" onClick={openPwdModal}>
            修改密码
          </button>
          <button type="button" className="min-h-touch px-2 text-xs text-ink-3 hover:text-primary" onClick={logout}>
            退出
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-auto p-6">
        <Outlet />
      </div>

      <Modal
        open={pwdOpen}
        title="修改密码"
        onClose={closePwdModal}
        footer={
          <>
            <Button className="min-h-touch" disabled={pwdSaving} onClick={closePwdModal}>取消</Button>
            <Button
              variant="primary"
              className="min-h-touch"
              loading={pwdSaving}
              disabled={pwdSaving || !oldPassword || !newPassword || !confirmPassword}
              onClick={() => void submitPassword()}
            >
              确认修改
            </Button>
          </>
        }
      >
        <form className="flex flex-col gap-3.5" onSubmit={(e) => void submitPassword(e)}>
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-ink" htmlFor="stu-old-pwd">原密码</label>
            <input
              id="stu-old-pwd"
              type="password"
              value={oldPassword}
              onChange={(e) => { setOldPassword(e.target.value); setPwdError(null); }}
              placeholder="请输入当前密码"
              autoComplete="current-password"
              className="min-h-touch w-full rounded-[10px] border-[1.5px] border-line bg-card px-3.5 text-sm text-ink outline-none transition-colors focus:border-primary"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-ink" htmlFor="stu-new-pwd">新密码</label>
            <input
              id="stu-new-pwd"
              type="password"
              value={newPassword}
              onChange={(e) => { setNewPassword(e.target.value); setPwdError(null); }}
              placeholder="至少 8 位字符"
              autoComplete="new-password"
              className="min-h-touch w-full rounded-[10px] border-[1.5px] border-line bg-card px-3.5 text-sm text-ink outline-none transition-colors focus:border-primary"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-ink" htmlFor="stu-confirm-pwd">确认新密码</label>
            <input
              id="stu-confirm-pwd"
              type="password"
              value={confirmPassword}
              onChange={(e) => { setConfirmPassword(e.target.value); setPwdError(null); }}
              placeholder="请再次输入新密码"
              autoComplete="new-password"
              className="min-h-touch w-full rounded-[10px] border-[1.5px] border-line bg-card px-3.5 text-sm text-ink outline-none transition-colors focus:border-primary"
            />
          </div>
          {pwdError && (
            <div role="alert" className="rounded-[9px] bg-red-soft px-3.5 py-2 text-xs text-red">
              {pwdError}
            </div>
          )}
        </form>
      </Modal>
    </Stage>
  );
}
