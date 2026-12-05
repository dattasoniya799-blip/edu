/**
 * 智学工坊（@jingyun/studio）个人学习空间登录页
 * 复用个人学习账号（学号 + 密码）登录，支持电脑与平板自适应。
 */
import type { FormEvent } from 'react';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Button } from '@jingyun/ui';
import { useAuth } from '../auth/AuthProvider';

const FEATURE_BADGES = [
  '全景知识图谱',
  '232 交互动画',
  '双模微课',
  'AI 伴学',
];

const VALUE_POINTS = [
  {
    icon: '🕸',
    title: '全景知识图谱与超级学习台',
    desc: '按大纲目录与交互依赖图谱双视图串联前置基础与后续延伸，一页精读全部核心考点',
  },
  {
    icon: '🎬',
    title: '232 参数化交互动画 + 双模微课',
    desc: '数理化交互实验随参数实时演示，搭配动态课件与演算白板同屏精讲',
  },
  {
    icon: '✨',
    title: 'AI 伴学 · 图谱诊断与科学记忆',
    desc: '小启实时引导答疑，融合自适应知识摸底、遗忘曲线闪卡与纸质讲义导出',
  },
];

const IS_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

export function LoginPage() {
  const { me, ready, loginWithPassword } = useAuth();
  const navigate = useNavigate();

  const [studentNo, setStudentNo] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (ready && me) {
    return <Navigate to="/" replace />;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      await loginWithPassword(studentNo, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败，请稍后再试');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg font-sans text-ink lg:flex-row">
      {/* 左侧品牌区（渐变与层次均采用 design-tokens 主色/紫语义色） */}
      <section className="relative flex flex-col justify-center overflow-hidden bg-gradient-to-br from-primary-deep via-primary to-violet px-7 py-10 text-card lg:flex-[1.15] lg:px-[72px] lg:py-16">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-[96px] -top-[110px] h-[360px] w-[360px] rounded-pill bg-card/10"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-pill bg-card/[0.07]"
        />

        <div className="relative mb-4 inline-flex w-fit items-center gap-2 rounded-pill bg-card/15 px-3.5 py-1 text-xs font-bold tracking-wide text-card">
          <span>鲸云 · 智学工坊</span>
          <span className="opacity-70">·</span>
          <span>个人 AI 自主学习空间</span>
        </div>

        <h1 className="relative text-[28px] font-extrabold leading-[1.35] sm:text-[36px]">
          一个工坊，
          <br />
          打通所有<em className="rounded-[10px] bg-card/20 px-2.5 not-italic">个人自主学习</em>
        </h1>

        <p className="relative mt-4 max-w-[480px] text-[14.5px] leading-relaxed text-card/85">
          集学科知识图谱、参数化交互动画、双模微课精讲、AI 伴学答疑与科学复习于一体，让每一节数理化知识都清晰可感。
        </p>

        {/* 能力徽章条 */}
        <div className="relative mt-5 flex flex-wrap gap-2">
          {FEATURE_BADGES.map((badge) => (
            <span
              key={badge}
              className="rounded-pill border border-card/25 bg-card/15 px-3 py-1 text-xs font-semibold text-card"
            >
              {badge}
            </span>
          ))}
        </div>

        <div className="relative mt-8 hidden flex-col gap-4 sm:flex">
          {VALUE_POINTS.map((pt) => (
            <div key={pt.title} className="flex items-start gap-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-card/15 text-base">
                {pt.icon}
              </div>
              <div>
                <b className="block text-sm">{pt.title}</b>
                <span className="text-[12.5px] leading-5 text-card/80">{pt.desc}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 右侧个人学习登录卡 */}
      <section className="flex flex-1 items-center justify-center bg-card px-6 py-10 sm:p-10">
        <div className="w-full max-w-[400px]">
          <div className="mb-2 inline-flex items-center gap-2 text-xs font-bold text-primary">
            <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-primary-soft text-xs font-extrabold text-primary">
              鲸
            </span>
            <span>全景知识图谱 · 232 交互动画 · 双模微课 · AI 伴学</span>
          </div>
          <h2 className="text-2xl font-extrabold text-ink">进入智学工坊</h2>
          <p className="mb-6 mt-1.5 text-[13px] text-ink-2">
            使用个人学习账号（学号）登录，自动同步图谱掌握度、闪卡与错题资产
          </p>

          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-ink" htmlFor="studio-studentNo">
                学号
              </label>
              <input
                id="studio-studentNo"
                value={studentNo}
                onChange={(e) => {
                  setStudentNo(e.target.value);
                  if (error) setError('');
                }}
                placeholder="请输入学号（如 S-0001）"
                autoComplete="username"
                className="min-h-touch w-full rounded-[11px] border-[1.5px] border-line bg-card px-3.5 py-[11px] text-sm text-ink outline-none transition-colors focus:border-primary"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-ink" htmlFor="studio-password">
                密码
              </label>
              <input
                id="studio-password"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError('');
                }}
                placeholder="请输入登录密码"
                autoComplete="current-password"
                className="min-h-touch w-full rounded-[11px] border-[1.5px] border-line bg-card px-3.5 py-[11px] text-sm text-ink outline-none transition-colors focus:border-primary"
              />
            </div>

            {error && (
              <div role="alert" className="rounded-[9px] bg-red-soft px-3.5 py-2.5 text-[12.5px] font-medium text-red">
                {error}
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              block
              loading={busy}
              disabled={busy || !studentNo.trim() || !password}
              className="min-h-touch !py-[13px] !text-[15px] shadow-btn"
            >
              {busy ? '正在登录…' : '开启自主学习'}
            </Button>
          </form>

          {IS_MOCK && (
            <div className="mt-5 rounded-md border border-orange/35 bg-orange-soft/70 p-3.5 text-xs text-ink-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-orange">本地离线演示模式（Mock）</span>
                  <div className="mt-1 font-mono text-ink">
                    学号：S-0001 · 密码：Student@123
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStudentNo('S-0001');
                    setPassword('Student@123');
                    setError('');
                  }}
                  className="min-h-touch rounded-pill border border-orange/40 bg-card px-3 text-xs font-semibold text-orange transition-colors hover:bg-orange hover:text-card"
                >
                  一键填入
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 text-center text-xs text-ink-3">
            首次登录或忘记密码，请联系管理员协助重置
          </div>
        </div>
      </section>
    </div>
  );
}
