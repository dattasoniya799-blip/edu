/**
 * 环节② 课件讲解(原型 s-class-lecture):分页查看 + 打点小测软提示
 * 课件分页来自 join 快照的 courseware:
 * - 同源双模课剧本优先渲染 DualModeLessonPlayer；当 viewPolicy === 'follow_teacher' 时透传
 *   externalSlideSeq / externalBeatSeq / lockNavigation={true} 锁定翻页并同步老师画面，
 *   且在 syncSegments 或 follow_teacher 下隐藏「完成讲解，进入随堂练」防止学生脱离老师进度
 * - 结构化页(title/body/narration,可带小测)按文字渲染
 * - 教师挂的普通课件以 `resource{type,name,url}`(签名直链)下发,按类型渲染
 */
import { useState, type ComponentProps, type ComponentType } from 'react';
import type { ClassroomViewPolicy, DualViewMode, UnifiedLessonScriptDto } from '@jingyun/contracts';
import { Button, DualModeLessonPlayer, EmptyState, Tag, TexText, useToast } from '@jingyun/ui';
import type { ChatMsg } from './machine';
import { TutorPanel } from './TutorPanel';
import type { CoursewarePageView } from './types';

type SyncedDualPlayerProps = ComponentProps<typeof DualModeLessonPlayer> & {
  externalSlideSeq?: number;
  externalBeatSeq?: number;
  lockNavigation?: boolean;
};

const SyncedDualModeLessonPlayer = DualModeLessonPlayer as ComponentType<SyncedDualPlayerProps>;

/** 按资源类型渲染课件正文(签名直链有效期约 10 分钟;过期由页面刷新拿新快照重签) */
function ResourceView({ res }: { res: NonNullable<CoursewarePageView['resource']> }) {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <EmptyState
        icon="🖼" text="课件加载失败" hint="直链可能已过期或文件不存在;刷新页面重新进入课堂即可重取" className="py-6"
        action={<a className="text-[13px] font-semibold text-primary hover:underline" href={res.url} target="_blank" rel="noopener noreferrer">在新窗口打开</a>}
      />
    );
  }
  switch (res.type) {
    case 'image':
      return <img src={res.url} alt={res.name} className="max-h-[520px] w-full rounded-md object-contain" onError={() => setBroken(true)} />;
    case 'pdf':
      return <iframe title={res.name} src={res.url} className="h-[520px] w-full rounded-md border border-line bg-card" onError={() => setBroken(true)} />;
    case 'video':
      return <video src={res.url} controls playsInline className="max-h-[520px] w-full rounded-md bg-ink" onError={() => setBroken(true)} />;
    case 'interactive':
      // 单文件交互 HTML:沙箱只放 scripts,不给同源 / 弹窗 / 表单,和实验区 validate-animations 的安全口径一致
      return <iframe title={res.name} src={res.url} sandbox="allow-scripts" className="h-[520px] w-full rounded-md border border-line bg-card" onError={() => setBroken(true)} />;
    default:
      return (
        <EmptyState
          icon="▣" text={res.name} hint="PPT 无法在平板内嵌播放,可下载或在新窗口打开" className="py-6"
          action={<a className="min-h-touch inline-flex items-center rounded-pill bg-primary px-4 text-[13px] font-semibold text-card" href={res.url} target="_blank" rel="noopener noreferrer">打开课件</a>}
        />
      );
  }
}

export interface LectureSegmentProps {
  pages: CoursewarePageView[];
  /** Stage 3:当前讲解环节挂载的同源双模课剧本;有则优先渲染 DualModeLessonPlayer */
  dualLesson?: { segmentSeq: number; kpNodeId: number; script: UnifiedLessonScriptDto } | null;
  viewMode?: DualViewMode;
  viewPolicy?: ClassroomViewPolicy;
  /** 教师开启课堂环节同步 */
  syncSegments?: boolean;
  onViewModeChange?: (mode: DualViewMode) => void;
  activeSlideSeq?: number;
  activeBeatSeq?: number;
  chat?: ChatMsg[];
  guideOnly?: boolean;
  onAskAi?: (text: string) => void;
  /** 双模讲解环节携带 kpNodeId/slideSeq/beatSeq 的 SSE 答疑回调 */
  onHandUpAsk?: (req: { kpNodeId: number; slideSeq: number; beatSeq: number; message: string }) => void;
  /** 活跃信号(心跳 idle 复位) */
  onTouch(): void;
  onDone(): void;
}

export function LectureSegment({
  pages,
  dualLesson,
  viewMode = 'ppt',
  viewPolicy = 'student_free',
  syncSegments = false,
  onViewModeChange,
  activeSlideSeq,
  activeBeatSeq,
  chat = [],
  guideOnly = true,
  onAskAi,
  onHandUpAsk,
  onTouch,
  onDone,
}: LectureSegmentProps) {
  const { toast } = useToast();
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [quizState, setQuizState] = useState<'idle' | 'right' | 'wrong'>('idle');
  const [showTutor, setShowTutor] = useState(true);
  const [prefill, setPrefill] = useState<{ key: number; text: string } | null>(null);
  const [localStep, setLocalStep] = useState<{ slideSeq?: number; beatSeq?: number }>({});

  const locked = viewPolicy === 'follow_teacher';
  const lockSegmentAdvance = locked || syncSegments;

  if (dualLesson) {
    const firstSlide = dualLesson.script.slides[0];
    const curSlideSeq = (locked ? activeSlideSeq : localStep.slideSeq) ?? activeSlideSeq ?? firstSlide?.seq ?? 1;
    const curBeatSeq = (locked ? activeBeatSeq : localStep.beatSeq) ?? activeBeatSeq ?? firstSlide?.beats[0]?.seq ?? 1;
    const syncStepHint =
      locked && activeSlideSeq != null
        ? `（第 ${activeSlideSeq} 页${activeBeatSeq != null ? ` · 第 ${activeBeatSeq} 拍` : ''}）`
        : '';

    return (
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-card px-4 py-2.5 shadow-card">
          <div className="flex flex-wrap items-center gap-2">
            <Tag tone={locked ? 'violet' : 'primary'}>
              {locked ? `🔒 老师控场中 · 画面已同步${syncStepHint}` : '🧭 自由探索模式'}
            </Tag>
            <span className="text-[13px] font-bold text-ink">{dualLesson.script.title}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              className="min-h-touch"
              aria-expanded={showTutor}
              onClick={() => setShowTutor((v) => !v)}
            >
              {showTutor ? '收起小启助教' : '✦ 展开小启助教'}
            </Button>
            {lockSegmentAdvance ? (
              <Tag tone="gray">跟随老师进度切环节</Tag>
            ) : (
              <Button
                variant="primary"
                className="min-h-touch !border-green !bg-green hover:!bg-green"
                onClick={onDone}
              >
                完成讲解,进入随堂练 →
              </Button>
            )}
          </div>
        </div>

        <div className={`grid items-start gap-4 ${showTutor ? 'grid-cols-1 lg:grid-cols-[1fr_300px]' : 'grid-cols-1'}`}>
          <SyncedDualModeLessonPlayer
            script={dualLesson.script}
            viewMode={viewMode}
            onViewModeChange={locked ? undefined : onViewModeChange}
            viewPolicy={viewPolicy}
            initialSkin={dualLesson.script.defaultSkin}
            activeSlideSeq={locked ? activeSlideSeq : undefined}
            activeBeatSeq={locked ? activeBeatSeq : undefined}
            externalSlideSeq={locked ? activeSlideSeq : undefined}
            externalBeatSeq={locked ? activeBeatSeq : undefined}
            lockNavigation={locked}
            onStepChange={(slideSeq, beatSeq) => {
              setLocalStep({ slideSeq, beatSeq });
              onTouch();
            }}
            onAskAi={(ctx) => {
              setLocalStep({ slideSeq: ctx.slideSeq, beatSeq: ctx.beatSeq });
              setShowTutor(true);
              setPrefill({
                key: Date.now(),
                text: `老师讲到第 ${ctx.slideSeq} 页「${ctx.slideTitle}」第 ${ctx.beatSeq} 拍没太听懂：`,
              });
              onTouch();
            }}
          />
          {showTutor && (
            <TutorPanel
              chat={chat}
              guideOnly={guideOnly}
              prefill={prefill}
              onAsk={(text) => {
                if (onHandUpAsk) {
                  onHandUpAsk({
                    kpNodeId: dualLesson.kpNodeId,
                    slideSeq: curSlideSeq,
                    beatSeq: curBeatSeq,
                    message: text,
                  });
                } else {
                  onAskAi?.(text);
                }
                onTouch();
              }}
            />
          )}
        </div>
      </div>
    );
  }

  if (pages.length === 0) {
    return (
      <div className="mx-auto max-w-[860px] rounded-lg border border-line bg-card p-10 shadow-card">
        <EmptyState
          icon="▦"
          text="课件暂不可用"
          hint={lockSegmentAdvance ? '老师正在准备本节课件，请稍候跟随老师进度继续' : '老师还没有上传本节课件,可以先进入随堂练'}
        />
        {!lockSegmentAdvance && (
          <div className="mt-4 flex justify-center">
            <Button variant="primary" className="min-h-touch" onClick={onDone}>进入随堂练 →</Button>
          </div>
        )}
      </div>
    );
  }

  const page = pages[idx];
  const quiz = page.quiz;

  const go = (d: number) => {
    const next = Math.max(0, Math.min(pages.length - 1, idx + d));
    if (next === idx) return;
    setIdx(next);
    setPicked(null);
    setQuizState('idle');
    onTouch();
  };

  const check = () => {
    if (!quiz || !picked) { toast('先选一个答案哦'); return; }
    if (picked === quiz.correct) {
      setQuizState('right');
      toast('答对了!可以进入随堂练了');
    } else {
      setQuizState('wrong');
      toast(quiz.hint); // 软提示:不拦继续
    }
  };

  const finish = () => {
    if (lockSegmentAdvance) return;
    if (quiz && quizState !== 'right') toast('小测还没答对哦——进入随堂练后可以随时问小启'); // 软提示
    onDone();
  };

  return (
    <div className="grid grid-cols-[1fr_300px] items-start gap-4">
      {/* 幻灯片 */}
      <div className="overflow-hidden rounded-lg border border-line bg-card shadow-card">
        {page.resource ? (
          <div className="flex min-h-[420px] flex-col gap-3 p-4">
            <div className="text-[15px] font-extrabold">{page.title}</div>
            <ResourceView res={page.resource} />
          </div>
        ) : (
          <div className="flex min-h-[420px] flex-col items-center justify-center gap-4 bg-gradient-to-br from-card to-primary-soft p-8 text-center">
            <div className="text-lg font-extrabold">{page.title}</div>
            <div className="max-w-[560px] text-[14.5px] leading-9 text-ink-2"><TexText src={page.body} /></div>
          </div>
        )}
        <div className="flex items-center gap-3 border-t border-line px-4 py-2.5">
          <Button className="min-h-touch" disabled={idx === 0} onClick={() => go(-1)}>← 上一页</Button>
          <span className="text-[12.5px] tabular-nums text-ink-2">第 {idx + 1} / {pages.length} 页(本环节节选)</span>
          <Button className="min-h-touch" disabled={idx === pages.length - 1} onClick={() => go(1)}>下一页 →</Button>
          {lockSegmentAdvance ? (
            <span className="ml-auto text-xs font-semibold text-ink-3">跟随老师进度切环节</span>
          ) : (
            <Button variant="primary" className="min-h-touch ml-auto !border-green !bg-green hover:!bg-green" onClick={finish}>
              完成讲解,进入随堂练 →
            </Button>
          )}
        </div>
      </div>

      {/* 右栏:旁白 + 打点小测 */}
      <div className="flex flex-col gap-3">
        {page.narration ? (
          <div className="flex items-start gap-2.5 rounded-md bg-gradient-to-br from-violet to-primary p-3.5 text-[13px] leading-6 text-card">
            <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-card/25 text-[13px]">✦</span>
            <span><TexText src={page.narration} /></span>
          </div>
        ) : (
          <div className="rounded-md border border-line bg-card p-3.5 text-[13px] leading-6 text-ink-2">
            跟着老师看课件;看完点「完成讲解」进入随堂练。有不懂的可以问右侧的 AI 助教。
          </div>
        )}
        {quiz && (
          <div className="rounded-md border-2 border-violet bg-card p-4 shadow-card">
            <div className="mb-2 text-[12.5px] font-bold text-violet">✦ 随堂小测 · 检验一下再继续</div>
            <div className="text-[13.5px] leading-7"><TexText src={quiz.stem} /></div>
            <div className="mt-2.5 flex flex-col gap-2">
              {quiz.options.map((o) => {
                const cls = quizState !== 'idle' && o.label === quiz.correct
                  ? 'border-green bg-green-soft'
                  : quizState === 'wrong' && picked === o.label
                    ? 'border-red bg-red-soft'
                    : picked === o.label
                      ? 'border-primary bg-primary-soft'
                      : 'border-line bg-card hover:border-ink-3';
                return (
                  <button key={o.label} type="button" disabled={quizState === 'right'}
                    onClick={() => { setPicked(o.label); setQuizState('idle'); onTouch(); }}
                    className={`min-h-touch flex items-center gap-2.5 rounded-[11px] border-[1.5px] px-3.5 text-left text-sm transition-all ${cls}`}>
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-pill border border-line bg-bg text-xs font-bold">{o.label}</span>
                    <TexText src={o.contentLatex} />
                  </button>
                );
              })}
            </div>
            <button type="button" onClick={check} disabled={quizState === 'right'}
              className="min-h-touch mt-2.5 w-full rounded-[10px] bg-violet font-bold text-card transition-all disabled:opacity-50">
              {quizState === 'right' ? '✓ 已答对' : '确认'}
            </button>
          </div>
        )}
        <TutorPanel
          chat={chat}
          guideOnly={guideOnly}
          onAsk={(text) => {
            onAskAi?.(text);
            onTouch();
          }}
        />
      </div>
    </div>
  );
}
