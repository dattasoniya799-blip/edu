/**
 * 管理后台登录页 · login-brand 渐变品牌区 + login-card 三角色 Tab
 * 管理员/教师 Tab 提供账密表单(角色不符给出指引);学生 Tab 引导前往电脑网页与平板通用的学生端。
 */
import type { FormEvent } from 'react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Role } from '@jingyun/contracts';
import { Button } from '@jingyun/ui';
import { APP_ROLE, ROLE_LABEL, useAuth } from '../auth/AuthProvider';

const ROLE_NOTES: Record<Role, string> = {
  admin: '管理员登录机构后台，统筹教务排课、AI 模型网关与教学运行看板。',
  teacher: '教师登录智能教学工作台，开展 AI 双模备授课、实时控场与学情追踪。',
  student: '学生端支持电脑浏览器与平板双端访问，使用学号 + 密码即可登录。',
};
const APP_PORTS: Record<Role, string> = { admin: '5173', teacher: '5174', student: '5175' };

/** 跨角色入口地址:开发环境指向对应本地端口,生产环境走同源子路径(/admin/login · /teacher/login · /) */
export function rolePortalHref(target: Role, isDev = import.meta.env.DEV): string {
  if (isDev) {
    return target === 'student'
      ? `http://localhost:${APP_PORTS.student}/`
      : `http://localhost:${APP_PORTS[target]}/login`;
  }
  if (target === 'admin') return '/admin/login';
  if (target === 'teacher') return '/teacher/login';
  return '/';
}

const BRAND_POINTS = [
  { ic: '🎬', t: 'AI 同源双模智慧课堂', s: '八大动态互动母版与 AI 演算白板一键切换，网页与平板全班实时同屏控场' },
  { ic: '🧭', t: '知识图谱自适应诊断', s: '沿先修依赖链路精准溯源薄弱断点，自动生成分层讲义与个性化靶向处方' },
  { ic: '✦', t: 'AI 网关与数字化教务底座', s: '多供应商大模型灵活接入、配额熔断管控与全机构教学效果数据闭环' },
];

export function LoginPage({ isDev = import.meta.env.DEV }: { isDev?: boolean } = {}) {
  const { loginWithPassword } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState<Role>(APP_ROLE);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await loginWithPassword(phone.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败,请稍后再试');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen font-sans text-ink">
      {/* 品牌区(原型 login-brand;渐变端点均为 design-tokens 主色) */}
      <div className="relative hidden flex-[1.15] flex-col justify-center overflow-hidden bg-gradient-to-br from-primary-deep via-primary to-primary px-[76px] py-16 text-card lg:flex">
        <div className="absolute -right-[100px] -top-[120px] h-[380px] w-[380px] rounded-pill bg-card/10" />
        <div className="absolute -bottom-20 -left-[60px] h-60 w-60 rounded-pill bg-card/[0.06]" />
        <div className="relative mb-4 inline-flex w-fit items-center gap-2 rounded-pill bg-card/15 px-3.5 py-1 text-xs font-bold tracking-wide text-card">
          <span>鲸云 AI 教育平台</span>
          <span className="opacity-70">·</span>
          <span>新一代名师 + AI 双驱教学系统</span>
        </div>
        <h1 className="relative text-[38px] font-extrabold leading-[1.38]">
          名师智慧重塑互动课堂，
          <br />
          AI 引擎驱动<em className="rounded-[10px] bg-card/20 px-2.5 not-italic">因材施教</em>闭环
        </h1>
        <p className="relative mt-[18px] max-w-[460px] text-[15px] leading-relaxed text-card/85">
          集「AI 双模备授课 · 课堂实时控场 · 图谱自适应诊断 · 启发式伴学答疑」于一体，全面适配电脑网页与平板双端学习场景。
        </p>
        <div className="relative mt-[42px] flex flex-col gap-[15px]">
          {BRAND_POINTS.map((p) => (
            <div key={p.t} className="flex items-start gap-[13px]">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-card/15 text-base">{p.ic}</div>
              <div>
                <b className="block text-sm">{p.t}</b>
                <span className="text-[12.5px] text-card/75">{p.s}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 登录卡(原型 login-panel / login-card) */}
      <div className="flex flex-1 items-center justify-center bg-card p-6 sm:p-10">
        <div className="w-full max-w-[400px]">
          <h2 className="text-2xl font-extrabold">登录</h2>
          <p className="mb-6 mt-1.5 text-[13px] text-ink-2">选择你的身份进入对应工作台</p>
          <div className="mb-5 flex rounded-md bg-bg p-1" role="tablist">
            {(['admin', 'teacher', 'student'] as Role[]).map((r) => (
              <button
                key={r}
                type="button"
                role="tab"
                aria-selected={role === r}
                onClick={() => { setRole(r); setError(''); }}
                className={`flex-1 rounded-[9px] py-[9px] text-[13.5px] transition-all ${
                  role === r ? 'bg-card font-bold text-primary shadow-tab' : 'font-medium text-ink-2'
                }`}
              >
                {ROLE_LABEL[r]}
              </button>
            ))}
          </div>
          <div className="mb-[18px] rounded-[9px] bg-primary-soft px-[13px] py-[9px] text-[12.5px] text-primary-deep">
            {ROLE_NOTES[role]}
          </div>

          {role === 'student' ? (
            <div className="rounded-md border border-line bg-bg/50 px-4 py-5 text-center text-[13px] leading-relaxed text-ink-2">
              <div>学生端支持电脑浏览器与平板双端打开，使用学号 + 密码登录。</div>
              <a
                href={rolePortalHref('student', isDev)}
                className="mt-2.5 inline-flex items-center font-semibold text-primary hover:underline"
              >
                前往学生端 ({isDev ? `localhost:${APP_PORTS.student}` : '/'}) →
              </a>
            </div>
          ) : role !== APP_ROLE ? (
            <div className="rounded-md border border-line bg-bg/50 px-4 py-5 text-center text-[13px] leading-relaxed text-ink-2">
              <div>当前为{ROLE_LABEL[APP_ROLE]}端登录入口,请前往{ROLE_LABEL[role]}端登录。</div>
              <a
                href={rolePortalHref(role, isDev)}
                className="mt-2.5 inline-flex items-center font-semibold text-primary hover:underline"
              >
                前往{ROLE_LABEL[role]}端 ({isDev ? `localhost:${APP_PORTS[role]}` : rolePortalHref(role, false)}) →
              </a>
            </div>
          ) : (
            <form onSubmit={onSubmit}>
              <div className="mb-4">
                <label className="mb-1.5 block text-[13px] font-semibold" htmlFor="phone">账号</label>
                <input
                  id="phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="手机号 / 工号"
                  autoComplete="username"
                  className="w-full rounded-[11px] border-[1.5px] border-line bg-card px-3.5 py-[11px] text-sm outline-none transition-colors focus:border-primary"
                />
              </div>
              <div className="mb-4">
                <label className="mb-1.5 block text-[13px] font-semibold" htmlFor="password">密码</label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入密码"
                  autoComplete="current-password"
                  className="w-full rounded-[11px] border-[1.5px] border-line bg-card px-3.5 py-[11px] text-sm outline-none transition-colors focus:border-primary"
                />
              </div>
              {error && <div className="mb-3 rounded-[9px] bg-red-soft px-[13px] py-[9px] text-[12.5px] text-red">{error}</div>}
              <Button
                type="submit"
                variant="primary"
                block
                disabled={busy || !phone || !password}
                className="!py-[13px] !text-[15px] shadow-btn"
              >
                {busy ? '正在登录…' : '进入工作台'}
              </Button>
            </form>
          )}
          <div className="mt-[18px] text-center text-xs text-ink-3">登录即代表同意《用户协议》与《隐私政策》</div>
        </div>
      </div>
    </div>
  );
}
