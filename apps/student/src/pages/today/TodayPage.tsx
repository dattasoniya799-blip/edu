/**
 * 今日学习工作台(电脑网页 + 平板双端自适应)
 * 核心动线:今日/待上互动课堂 Hero → 课后作业与错题订正 → 本周学情概览
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CourseDto } from '@jingyun/contracts';
import { Button, Card, EmptyState, Skeleton, Tag, useToast } from '@jingyun/ui';
import { api, type GetData } from '../../api';
import { useAuth } from '../../auth/AuthProvider';
import { formatCorrectRate } from '../../lib/format';
import type { TimelineItem } from '../course/LessonTimeline';
import { canEnterClassroom } from '../course/lib/entry';
import { TaskRow } from './TaskRow';

type TodayData = GetData<'/student/today'>;
type WeekStats = GetData<'/student/report'>['weekStats'];

interface ReadyClassFallback {
  courseName: string;
  lessonTitle: string;
  sessionId: number;
  currentLesson: number;
  totalLessons: number;
}

const fmtDay = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const hm = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  return sameDay ? `今天 ${hm}` : `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
};

export function TodayPage() {
  const { me } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [data, setData] = useState<TodayData | null>(null);
  const [week, setWeek] = useState<WeekStats | null>(null);
  const [primaryCourse, setPrimaryCourse] = useState<CourseDto | null>(null);
  const [readyFallback, setReadyFallback] = useState<ReadyClassFallback | null>(null);
  const [error, setError] = useState(false); // 今日安排加载失败(整页可重试)
  const [weekError, setWeekError] = useState(false); // 本周 mini-stats 加载失败(局部降级)
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    setData(null); setWeek(null); setPrimaryCourse(null); setReadyFallback(null);
    setError(false); setWeekError(false);
    api.get('/student/today')
      .then((r) => {
        if (!alive) return;
        setData(r.data);
        if (!r.data.todayLesson) {
          api.get('/student/courses')
            .then(async (cr) => {
              if (!alive) return;
              const list = (cr.data ?? []) as CourseDto[];
              const first = list[0] ?? null;
              setPrimaryCourse(first);
              if (!first) return;
              const lr = await api.get('/student/courses/{id}/lessons', { params: { id: first.id } });
              if (!alive) return;
              const tl = (lr.data ?? []) as TimelineItem[];
              const openItem = tl.find((it) => canEnterClassroom(it.lesson) && it.sessionId != null);
              if (openItem && openItem.sessionId != null) {
                setReadyFallback({
                  courseName: first.name,
                  lessonTitle: openItem.lesson.title,
                  sessionId: openItem.sessionId,
                  currentLesson: first.currentLesson,
                  totalLessons: first.totalLessons,
                });
              }
            })
            .catch(() => undefined);
        }
      })
      .catch(() => { if (alive) setError(true); });
    api.get('/student/report')
      .then((r) => { if (alive) setWeek(r.data.weekStats); })
      .catch(() => { if (alive) setWeekError(true); });
    return () => { alive = false; };
  }, [reload]);

  const hour = new Date().getHours();
  const greet = hour < 12 ? '上午好' : hour < 18 ? '下午好' : '晚上好';

  if (error) {
    return (
      <div className="mx-auto max-w-[1160px]">
        <Card>
          <EmptyState icon="⚠" text="加载失败" hint="可能是网络波动,请重试"
            action={<Button variant="primary" className="min-h-touch" onClick={() => setReload((n) => n + 1)}>重新加载</Button>} />
        </Card>
      </div>
    );
  }

  const pendingTaskCount = data?.tasks.filter((t) => t.progress.status !== 'submitted' && t.progress.status !== 'graded').length ?? 0;

  return (
    <div className="mx-auto max-w-[1160px]">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-extrabold">{greet}，{me?.name ?? ''} 👋</h2>
          <p className="mt-1 text-[13.5px] text-ink-2">
            {data == null
              ? '正在同步你的今日课堂与学习进度…'
              : data.todayLesson
                ? data.todayLesson.sessionId != null
                  ? '今日互动课堂已开放，进入课堂跟随老师开展双模研习吧'
                  : '今日排课即将开始，老师开启课堂后即可一键进入'
                : readyFallback
                  ? `「${readyFallback.lessonTitle}」在线课堂已开放，可随时进入学习`
                  : pendingTaskCount > 0
                    ? `今日暂无排课，你有 ${pendingTaskCount} 项课后巩固任务待完成`
                    : '今日课后任务已全部结清，可前往错题本巩固薄弱题型或查看本周学情报告'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button className="min-h-touch" onClick={() => navigate('/courses')}>
            查看全部讲次 ›
          </Button>
        </div>
      </div>

      {data?.todayLesson ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-gradient-to-r from-primary to-primary-deep p-5 text-card shadow-btn sm:p-6">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-card/20 text-xl" aria-hidden>▶</div>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="rounded-pill bg-card/20 px-2.5 py-0.5 text-xs font-bold">今日课堂</span>
                <span className="text-xs text-card/85">
                  {fmtDay(data.todayLesson.startAt)} – {new Date(data.todayLesson.endAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <b className="block truncate text-[17px] sm:text-[18px]">{data.todayLesson.courseName} · {data.todayLesson.title}</b>
              <span className="mt-0.5 block text-[12.5px] text-card/85">
                AI 双模互动课件 · 随堂即时练 · 小启助教实时伴学
              </span>
            </div>
          </div>
          <Button variant="secondary" className="min-h-touch shrink-0 !border-0 !bg-card !px-5 !font-bold !text-primary"
            onClick={() => {
              const sid = data.todayLesson?.sessionId;
              if (sid != null) navigate(`/classroom/${sid}`);
              else toast('该讲次尚未发布,老师发布后即可进入课堂');
            }}>
            {data.todayLesson.sessionId != null ? '进入课堂 →' : '讲次准备中'}
          </Button>
        </div>
      ) : readyFallback ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-gradient-to-r from-primary to-primary-deep p-5 text-card shadow-btn sm:p-6">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-card/20 text-xl" aria-hidden>▶</div>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="rounded-pill bg-card/20 px-2.5 py-0.5 text-xs font-bold">待上课堂已开放</span>
                <span className="text-xs text-card/85">进度：第 {readyFallback.currentLesson}/{readyFallback.totalLessons} 讲</span>
              </div>
              <b className="block truncate text-[17px] sm:text-[18px]">{readyFallback.courseName} · {readyFallback.lessonTitle}</b>
              <span className="mt-0.5 block text-[12.5px] text-card/85">
                老师已发布本讲互动课堂，点击右侧按钮立即进入学习
              </span>
            </div>
          </div>
          <Button
            variant="secondary"
            className="min-h-touch shrink-0 !border-0 !bg-card !px-5 !font-bold !text-primary"
            onClick={() => navigate(`/classroom/${readyFallback.sessionId}`)}
          >
            进入课堂 →
          </Button>
        </div>
      ) : primaryCourse ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-primary/25 bg-card p-4 shadow-card sm:p-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Tag tone="primary">主修课程</Tag>
              <b className="text-[15.5px] text-ink">{primaryCourse.name}</b>
            </div>
            <p className="mt-1 text-xs text-ink-2">
              授课教师：{primaryCourse.teacherName} 老师 · 当前进度 第 {primaryCourse.currentLesson}/{primaryCourse.totalLessons} 讲
            </p>
          </div>
          <Button variant="primary" className="min-h-touch shrink-0" onClick={() => navigate('/courses')}>
            进入我的课堂
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-5">
          <Card
            title="课后作业与订正任务"
            extra={
              <Button className="min-h-touch !px-3 !text-xs" onClick={() => navigate('/homework')}>
                全部作业 ›
              </Button>
            }
          >
            {!data ? (
              <Skeleton className="h-16" lines={2} />
            ) : data.tasks.length === 0 ? (
              <EmptyState
                icon="✓"
                text="当前没有待办作业"
                hint="老师布置的课后作业与错题订正单会自动同步到这里"
                action={
                  <Button className="min-h-touch" onClick={() => navigate('/wrong-book')}>
                    前往错题本巩固
                  </Button>
                }
              />
            ) : (
              <div className="flex flex-col gap-3">
                {data.tasks.map((t) => (
                  <TaskRow key={t.assignmentId} task={t}
                    onOpen={(id) => navigate(`/homework/${id}`)}
                    onReview={() => navigate(`/homework/${t.assignmentId}`)} />
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          <Card
            title="本周学情概览"
            extra={
              <Button className="min-h-touch !px-2.5 !text-xs" onClick={() => navigate('/report')}>
                详情 ›
              </Button>
            }
          >
            {weekError ? (
              <div className="py-2 text-center text-[13px] text-ink-3">本周数据加载失败</div>
            ) : !week ? (
              <Skeleton className="h-12" lines={2} />
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-md bg-bg/70 p-3 text-center">
                  <b className="block text-[19px] tabular-nums">{week.answeredCount}</b>
                  <small className="text-xs text-ink-3">完成题目</small>
                </div>
                <div className="rounded-md bg-bg/70 p-3 text-center">
                  <b className="block text-[19px] tabular-nums text-green">{formatCorrectRate(week.correctRate)}</b>
                  <small className="text-xs text-ink-3">平均正确率</small>
                </div>
                <div className="rounded-md bg-bg/70 p-3 text-center">
                  <b className="block text-[19px] tabular-nums">{Math.floor(week.studySec / 3600)}h {Math.round((week.studySec % 3600) / 60)}m</b>
                  <small className="text-xs text-ink-3">学习时长</small>
                </div>
                <div className="rounded-md bg-bg/70 p-3 text-center">
                  <b className="block text-[19px] tabular-nums text-red">{week.wrongOpenCount}</b>
                  <small className="text-xs text-ink-3">待攻克错题</small>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
