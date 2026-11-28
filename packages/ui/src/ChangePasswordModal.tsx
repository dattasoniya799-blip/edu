import { useState, type FormEvent } from 'react';
import { ApiError } from '@jingyun/contracts';
import { Button } from './Button';
import { Modal } from './Modal';

export interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitPassword: (oldPassword: string, newPassword: string) => Promise<unknown>;
  onSuccess: () => void;
  /** 平板学生端启用 ≥44px 触控高度 */
  touchFriendly?: boolean;
}

export function ChangePasswordModal({
  open,
  onClose,
  onSubmitPassword,
  onSuccess,
  touchFriendly = false,
}: ChangePasswordModalProps) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const inputCls = touchFriendly
    ? 'min-h-touch w-full rounded-[10px] border-[1.5px] border-line bg-card px-3.5 text-sm text-ink outline-none transition-colors focus:border-primary'
    : 'w-full rounded-[10px] border-[1.5px] border-line bg-card px-3 py-2 text-[13.5px] text-ink outline-none transition-colors focus:border-primary';

  const resetAndClose = () => {
    if (busy) return;
    setOldPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError('');
    onClose();
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setError('');
    if (!oldPassword) {
      setError('请输入原密码');
      return;
    }
    if (newPassword.length < 8) {
      setError('新密码长度不能少于 8 位');
      return;
    }
    if (newPassword === oldPassword) {
      setError('新密码不能与原密码相同');
      return;
    }
    if (confirmPassword !== newPassword) {
      setError('两次输入的新密码不一致');
      return;
    }

    setBusy(true);
    try {
      await onSubmitPassword(oldPassword, newPassword);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onSuccess();
    } catch (err) {
      if (err instanceof ApiError && err.httpStatus === 401) {
        setError('原密码错误');
      } else {
        setError(err instanceof Error && err.message && err.message !== 'error' ? err.message : '修改密码失败,请重试');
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
      footer={
        <>
          <Button className={touchFriendly ? 'min-h-touch' : undefined} onClick={resetAndClose} disabled={busy}>
            取消
          </Button>
          <Button
            variant="primary"
            className={touchFriendly ? 'min-h-touch' : undefined}
            loading={busy}
            disabled={busy}
            onClick={() => void submit()}
          >
            {busy ? '提交中…' : '确认修改'}
          </Button>
        </>
      }
    >
      <form className="flex flex-col gap-3.5" onSubmit={(e) => void submit(e)}>
        <label className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-bold text-ink-2">原密码</span>
          <input
            type="password"
            autoComplete="current-password"
            className={inputCls}
            value={oldPassword}
            onChange={(e) => {
              setOldPassword(e.target.value);
              if (error) setError('');
            }}
            placeholder="请输入当前登录密码"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-bold text-ink-2">新密码</span>
          <input
            type="password"
            autoComplete="new-password"
            className={inputCls}
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              if (error) setError('');
            }}
            placeholder="至少 8 位字符"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-bold text-ink-2">确认新密码</span>
          <input
            type="password"
            autoComplete="new-password"
            className={inputCls}
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (error) setError('');
            }}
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
      </form>
    </Modal>
  );
}
