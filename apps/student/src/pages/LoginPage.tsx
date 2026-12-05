/**
 * 学生端登录页(电脑浏览器 + 平板双端自适应)· 品牌区 + 三角色 Tab 登录卡
 * 学生 Tab:学号 + 密码登录(调 /auth/student/login);管理员/教师 Tab 引导前往对应工作台。
 */
import type { FormEvent } from 'react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Role } from '@jingyun/contracts';
import { Button } from '@jingyun/ui';
import { ROLE_LABEL, useAuth } from '../auth/AuthProvider';
import { Stage } from '../Stage';

const ROLE_NOTES: Record<Role, string> = {
  admin: '管理员在管理后台统筹教务排课、AI 模型路由与机构运行看板。',
  teacher: '教师在教学工作台开展 AI 双模授课、课堂实时控场与分层学情追踪。',
  student: '支持电脑网页与平板双端同步学习，输入学号与密码即可开启今日课堂。',
};
const APP_PORTS: Record<Role, string> = { admin: '5173', teacher: '5174', student: '5175' };
const APP_PATHS: Record<Role, string> = { admin: '/admin/', teacher: '/teacher/', student: '/' };

const BRAND_POINTS = [
  { ic: '🎬', t: 'AI 双模互动课堂', s: '动态课件与 AI 演算白板同屏联动，课堂实时跟随老师节奏互动研习' },
  { ic: '🧭', t: '知识图谱自适应诊断', s: '沿先修依赖关系精准定位薄弱根源，智能生成千人千面提分路径' },
  { ic: '✦', t: '启发式伴学与科学记忆', s: 'AI 助教苏格拉底式追问点拨，结合遗忘曲线让错题真正融会贯通' },
];

export function roleEntryHint(role: Role, isDev: boolean = Boolean(import.meta.env.DEV)): { prefix: string; target: string; href?: string } {
  if (isDev) {
    return { prefix: '本机调试:', target: `localhost:${APP_PORTS[role]}` };
  }
  return { prefix: '入口路径:', target: APP_PATHS[role], href: APP_PATHS[role] };
}

export function LoginPage() {
  const { loginWithPassword } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState<Role>('student');
  const [studentNo, setStudentNo] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await loginWithPassword(studentNo, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败,请稍后再试');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stage>
      <div className="flex min-h-screen flex-1 flex-col font-sans text-ink lg:flex-row">
        {/* 品牌区(渐变端点均为 design-tokens 主色) */}
        <div className="relative flex flex-col justify-center overflow-hidden bg-gradient-to-br from-primary-deep via-primary to-primary px-8 py-10 text-card lg:flex-[1.15] lg:px-[72px] lg:py-16">
          <div className="absolute -right-[100px] -top-[120px] h-[380px] w-[380px] rounded-pill bg-card/10" />
          <div className="absolute -bottom-20 -left-[60px] h-60 w-60 rounded-pill bg-card/[0.06]" />
          <div className="relative mb-4 inline-flex w-fit items-center gap-2 rounded-pill bg-card/15 px-3.5 py-1 text-xs font-bold tracking-wide text-card">
            <span>鲸云 AI 教育平台</span>
            <span className="opacity-70">·</span>
            <span>网页与平板双端原生协同</span>
          </div>
          <h1 className="relative text-[28px] font-extrabold leading-[1.38] sm:text-[36px]">
            AI 深度赋能每一堂课，
            <br />
            让每个孩子拥有<em className="rounded-[10px] bg-card/20 px-2.5 not-italic">专属智慧学伴</em>
          </h1>
          <p className="relative mt-4 max-w-[460px] text-[14.5px] leading-relaxed text-card/85">
            连接名师课堂与 AI 个性化学习闭环：课中双模互动紧跟思路，课后精准攻克知识盲区，网页与平板无缝衔接。
          </p>
          <div className="relative mt-8 hidden flex-col gap-4 sm:flex">
            {BRAND_POINTS.map((p) => (
              <div key={p.t} className="flex items-start gap-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-card/15 text-base">{p.ic}</div>
                <div>
                  <b className="block text-sm">{p.t}</b>
                  <span className="text-[12.5px] text-card/80">{p.s}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 登录卡 */}
        <div className="flex flex-1 items-center justify-center bg-card px-6 py-10 sm:p-10">
          <div className="w-full max-w-[400px]">
            <h2 className="text-2xl font-extrabold">学生学习空间登录</h2>
            <p className="mb-6 mt-1.5 text-[13px] text-ink-2">支持电脑浏览器与平板设备随时随地进入课堂</p>
            <div className="mb-5 flex rounded-md bg-bg p-1" role="tablist">
              {(['admin', 'teacher', 'student'] as Role[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={role === r}
                  onClick={() => { setRole(r); setError(''); }}
                  className={`min-h-touch flex-1 rounded-[9px] text-[13.5px] transition-all ${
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

            {role !== 'student' ? (
              (() => {
                const hint = roleEntryHint(role);
                return (
                  <div className="rounded-md border border-line bg-bg/50 px-4 py-5 text-center text-[13px] text-ink-2">
                    请前往{ROLE_LABEL[role]}端工作台登录({hint.prefix}
                    {hint.href ? (
                      <a href={hint.href} className="font-mono text-primary hover:underline">{hint.target}</a>
                    ) : (
                      <span className="font-mono text-primary">{hint.target}</span>
                    )}
                    )。
                  </div>
                );
              })()
            ) : (
              <form onSubmit={onSubmit}>
                <div className="mb-4">
                  <label className="mb-1.5 block text-[13px] font-semibold" htmlFor="studentNo">学号</label>
                  <input
                    id="studentNo"
                    value={studentNo}
                    onChange={(e) => setStudentNo(e.target.value)}
                    placeholder="请输入学号（如 S-0001）"
                    autoComplete="username"
                    className="min-h-touch w-full rounded-[11px] border-[1.5px] border-line bg-card px-3.5 py-[11px] text-sm outline-none transition-colors focus:border-primary"
                  />
                </div>
                <div className="mb-4">
                  <label className="mb-1.5 block text-[13px] font-semibold" htmlFor="password">密码</label>
                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="请输入登录密码"
                    autoComplete="current-password"
                    className="min-h-touch w-full rounded-[11px] border-[1.5px] border-line bg-card px-3.5 py-[11px] text-sm outline-none transition-colors focus:border-primary"
                  />
                </div>
                {error && <div className="mb-3 rounded-[9px] bg-red-soft px-[13px] py-[9px] text-[12.5px] text-red">{error}</div>}
                <Button
                  type="submit"
                  variant="primary"
                  block
                  disabled={busy || !studentNo.trim() || !password}
                  className="min-h-touch !py-[13px] !text-[15px] shadow-btn"
                >
                  {busy ? '正在登录…' : '进入学习空间'}
                </Button>
                <div className="mt-3 text-center text-xs text-ink-3">首次登录或忘记密码，请联系授课老师协助重置</div>
              </form>
            )}
            <div className="mt-[18px] text-center text-xs text-ink-3">登录即代表同意《用户协议》与《隐私政策》</div>
          </div>
        </div>
      </div>
    </Stage>
  );
}
