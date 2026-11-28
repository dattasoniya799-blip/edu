/**
 * 课堂监控(原型 v0.4 id=t-monitor)
 * monitor:roster 流驱动(source.ts 抽象,mock 每 5s 一帧)→ 顶部四卡 + 学生卡片网格(卡住红框)+ 告警侧栏
 * 不闪烁:mergeRoster 增量合并保引用 + memo 卡片,未变化的学生卡不重渲
 * 升级 P1-9:默认 viewMode='ppt',内置教师主讲同步翻页器,翻页/翻拍/切模式实时广播 WS class:control
 */
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type {
  ClassControl,
  ClassSnapshot,
  ClassroomViewPolicy,
  DualViewMode,
  KpLessonDto,
  LessonDto,
  ParticipantMonitor,
  SessionStatus,
  SlideSkin,
  UnifiedLessonScriptDto,
} from '@jingyun/contracts';
import {
  Button,
  Card,
  DualModeLessonPlayer,
  EmptyState,
  Modal,
  Skeleton,
  StatCard,
  Tag,
  useToast,
} from '@jingyun/ui';
import { api, type GetData } from '../../api';
import { getToken } from '../../auth/token';
import { PageHead } from '../Shell';
import { fmtClock, fmtDateTime } from '../course/lib/format';
import { SEGMENT_LABEL } from '../lesson/lib/segments';
import { paperQuestions } from '../paper/lib/paperLibrary';
import { deriveStats, mergeRoster, pushAlerts, type AlertEntry } from './lib/roster';
import { createMonitorSource, type MonitorConnState, type MonitorSource } from './source';

const CONN_STATUS_UI: Record<MonitorConnState, { tone: 'primary' | 'green' | 'orange' | 'red'; label: string }> = {
  connecting: { tone: 'primary', label: '◌ 连接中' },
  live: { tone: 'green', label: '● 实时在线' },
  disconnected: { tone: 'orange', label: '⚠ 连接断开' },
  error: { tone: 'red', label: '✕ 连接异常' },
};

/** 随堂练题数兜底(实际取讲次 practice 卷题数) */
const FALLBACK_QUESTION_TOTAL = 5;
/** 首帧等待上限:mock 源立即推第 0 帧、真实 WS 握手秒级,超过即视为连不上 */
const CONNECT_TIMEOUT_MS = 15_000;

const STATE_UI: Record<ParticipantMonitor['state'], { cls: string; label: (p: ParticipantMonitor) => string }> = {
  normal: { cls: 'bg-green-soft text-green', label: () => '正常' },
  stuck: { cls: 'bg-red-soft text-red', label: (p) => `卡住 ${Math.floor(p.stuckSec / 60)} 分钟` },
  hand_up: { cls: 'bg-orange-soft text-orange', label: () => '举手' },
  offline: { cls: 'bg-bg text-ink-3', label: () => '离线' },
};

/** 学生卡(memo:roster 增量合并后,引用不变即不重渲 → 5s 刷新不闪烁) */
const StudentCard = memo(function StudentCard({ p, questionTotal }: { p: ParticipantMonitor; questionTotal: number }) {
  const ui = STATE_UI[p.state];
  const pct = Math.round((p.answeredCount / Math.max(1, questionTotal)) * 100);
  const done = p.currentQuestion == null;
  return (
    <div className={`rounded-lg border bg-card p-3.5 shadow-card ${p.state === 'stuck' ? 'border-[1.5px] border-red' : 'border-line'} ${p.online ? '' : 'opacity-60'}`}>
      <div className="flex items-center gap-2">
        <div className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-pill bg-primary-soft text-[11px] font-bold text-primary">
          {p.studentName.slice(0, 1)}
        </div>
        <b className="truncate text-[13.5px]">{p.studentName}</b>
        <span className={`ml-auto shrink-0 rounded-pill px-2 py-0.5 text-[11.5px] font-semibold tabular-nums ${ui.cls}`}>{ui.label(p)}</span>
      </div>
      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-pill bg-bg">
        <div
          className={`h-full rounded-pill transition-all duration-700 ${p.state === 'stuck' ? 'bg-red' : pct >= 100 ? 'bg-green' : 'bg-primary'}`}
          style={{ width: `${Math.min(100, pct)}%` }}
        />
      </div>
      <small className="mt-1.5 block truncate text-xs tabular-nums text-ink-2">
        {done ? '已完成本环节' : `第 ${p.currentQuestion} 题`} · 正确 {p.correctCount}/{p.answeredCount}
        {p.aiAskCount > 0 && ` · 问 AI ${p.aiAskCount} 次`}
      </small>
    </div>
  );
});

const ALERT_UI = {
  stuck: { icon: '⚠', cls: 'bg-red-soft text-red' },
  hand_up: { icon: '✋', cls: 'bg-orange-soft text-orange' },
} as const;

export function MonitorPage() {
  const { id } = useParams();
  const lessonId = Number(id);
  const useMock = import.meta.env.VITE_USE_MOCK === 'true';
  /**
   * 本页是全仓唯一读 `lesson.sessionId` 的地方,而 openapi 的 `Lesson` schema 至今没有这个属性
   * (只有 dto.ts 的 `LessonDto` 有,见 [2026-06-14 批准·B6课堂]),推导类型里因此拿不到它。
   */
  const [lesson, setLesson] = useState<LessonDto | null>(null);
  const [lessonSegments, setLessonSegments] = useState<GetData<'/lessons/{id}/segments'>>([]);
  const [kpLesson, setKpLesson] = useState<KpLessonDto | null>(null);
  const [snapshotDualLessons, setSnapshotDualLessons] = useState<NonNullable<ClassSnapshot['dualLessons']>>([]);
  const [showStagePlayer, setShowStagePlayer] = useState(true);
  /** seq → 环节名(取自讲次编排;mock 流的 segment=3 即随堂练) */
  const [segNames, setSegNames] = useState<Map<number, string>>(new Map());
  const [questionTotal, setQuestionTotal] = useState(FALLBACK_QUESTION_TOTAL);
  const [participants, setParticipants] = useState<ParticipantMonitor[]>([]);
  const [alerts, setAlerts] = useState<AlertEntry[]>([]);
  const [connected, setConnected] = useState(false);
  const [connState, setConnState] = useState<MonitorConnState>('connecting');
  const [connBanner, setConnBanner] = useState<string | null>(null);
  const [lessonError, setLessonError] = useState(false);
  const [connectTimedOut, setConnectTimedOut] = useState(false);
  const [reload, setReload] = useState(0);

  const [sessionStatus, setSessionStatus] = useState<SessionStatus | null>(null);
  const [segments, setSegments] = useState<ClassSnapshot['session']['segments']>([]);
  const [currentSeg, setCurrentSeg] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<DualViewMode>('ppt');
  const [viewPolicy, setViewPolicy] = useState<ClassroomViewPolicy>('student_free');
  const [slideSeq, setSlideSeq] = useState<number>(1);
  const [beatSeq, setBeatSeq] = useState<number>(1);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const sourceRef = useRef<MonitorSource | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    setLessonError(false);
    setLessonSegments([]);
    setKpLesson(null);
    api.get('/lessons/{id}', { params: { id: lessonId } })
      .then((r) => setLesson(r.data as LessonDto))
      .catch(() => setLessonError(true));
    // 随堂练题数 = 讲次 practice 环节挂的卷的题数;同时记录环节知识点以便加载双模课剧本
    api.get('/lessons/{id}/segments', { params: { id: lessonId } })
      .then(async (r) => {
        setLessonSegments(r.data);
        setSegNames(new Map(r.data.map((s) => [s.seq, SEGMENT_LABEL[s.type]])));
        const practice = r.data.find((s) => s.type === 'practice');
        if (practice?.paperId != null) {
          const p = await api.get('/papers/{id}', { params: { id: practice.paperId } });
          const qCount = paperQuestions(p.data).length;
          if (qCount > 0) setQuestionTotal(qCount);
        }
      })
      .catch(() => {});
  }, [lessonId, reload]);

  // 定位当前讲次关联的知识点 ID(优先匹配当前激活讲解环节,否则取首个带 kpNodeId 的环节)
  const activeKpNodeId = useMemo(() => {
    if (lessonSegments.length === 0) return null;
    if (currentSeg != null) {
      const matched = lessonSegments.find((s) => s.seq === currentSeg && s.kpNodeId != null);
      if (matched?.kpNodeId != null) return matched.kpNodeId;
    }
    const firstLecture = lessonSegments.find((s) => s.type === 'lecture' && s.kpNodeId != null);
    if (firstLecture?.kpNodeId != null) return firstLecture.kpNodeId;
    return lessonSegments.find((s) => s.kpNodeId != null)?.kpNodeId ?? null;
  }, [lessonSegments, currentSeg]);

  // 优先取 class:join 快照下发的已发布双模课剧本(与学生端所见完全一致)
  const snapshotDual = useMemo((): { title: string; defaultSkin: SlideSkin; script: UnifiedLessonScriptDto } | null => {
    if (snapshotDualLessons.length === 0) return null;
    const bySeg = currentSeg != null ? snapshotDualLessons.find((d) => d.segmentSeq === currentSeg) : undefined;
    const byKp = activeKpNodeId != null ? snapshotDualLessons.find((d) => d.kpNodeId === activeKpNodeId) : undefined;
    const hit = bySeg ?? byKp ?? snapshotDualLessons[0];
    return hit ? { title: hit.script.title, defaultSkin: hit.script.defaultSkin, script: hit.script } : null;
  }, [snapshotDualLessons, currentSeg, activeKpNodeId]);

  // 快照未携带双模课时兜底查知识点剧本,但严格限定 status === 'published',绝不把未发布草稿搬上讲台
  useEffect(() => {
    if (snapshotDual != null || activeKpNodeId == null) {
      setKpLesson(null);
      return;
    }
    let alive = true;
    api.get('/lecture/kp-nodes/{nodeId}', { params: { nodeId: activeKpNodeId } })
      .then((res) => {
        if (!alive) return;
        const lessonData = res.data.lesson;
        setKpLesson(lessonData?.status === 'published' ? lessonData : null);
      })
      .catch(() => {
        if (alive) setKpLesson(null);
      });
    return () => {
      alive = false;
    };
  }, [activeKpNodeId, snapshotDual]);

  const stageDualLesson = useMemo(
    (): { title: string; defaultSkin: SlideSkin; script: UnifiedLessonScriptDto } | null =>
      snapshotDual ??
      (kpLesson?.status === 'published'
        ? { title: kpLesson.title, defaultSkin: kpLesson.defaultSkin, script: kpLesson.script }
        : null),
    [snapshotDual, kpLesson],
  );

  const sessionId = lesson?.sessionId ?? null;
  const noSession = lesson != null && !useMock && sessionId == null;

  useEffect(() => {
    if (lesson == null) return;
    if (!useMock && sessionId == null) return;
    setConnectTimedOut(false);
    setConnState('connecting');
    setConnBanner(null);
    setSnapshotDualLessons([]);
    const lastErrRef = { msg: '' };
    const source = createMonitorSource({ sessionId: sessionId ?? lessonId, token: getToken() });
    sourceRef.current = source;
    const stop = source.connect({
      onConnectionChange: (nextState, detail) => {
        setConnState(nextState);
        if (nextState === 'live') {
          setConnected(true);
          setConnBanner(null);
          lastErrRef.msg = '';
        } else if (nextState === 'disconnected') {
          setConnBanner(`课堂实时连接已断开(${detail ?? '重连中'}),正在自动重连…`);
        } else if (nextState === 'error' && detail) {
          setConnBanner(`课堂实时连接异常:${detail}`);
        }
      },
      onRoster: (e) => {
        setConnected(true);
        setConnState('live');
        setConnBanner(null);
        setParticipants((prev) => mergeRoster(prev, e.participants));
      },
      onAlert: (e) => setAlerts((prev) => pushAlerts(prev, [e], Date.now())),
      onSnapshot: (snap) => {
        setConnected(true);
        setConnState('live');
        setConnBanner(null);
        setSessionStatus(snap.session.status);
        setSegments(snap.session.segments);
        setCurrentSeg(snap.session.currentSegmentSeq);
        setSnapshotDualLessons(snap.dualLessons ?? []);
        if (snap.session.mode.viewMode) setViewMode(snap.session.mode.viewMode);
        if (snap.session.mode.viewPolicy) setViewPolicy(snap.session.mode.viewPolicy);
        if (snap.session.mode.slideSeq != null) setSlideSeq(snap.session.mode.slideSeq);
        if (snap.session.mode.beatSeq != null) setBeatSeq(snap.session.mode.beatSeq);
      },
      onControl: (c) => {
        if (c.action === 'pause') setSessionStatus('paused');
        else if (c.action === 'resume') setSessionStatus('live');
        else if (c.action === 'end') setSessionStatus('ended');
        else if (c.action === 'force_segment') setCurrentSeg(c.segmentSeq);
        else if (c.action === 'view_mode') {
          setViewMode(c.viewMode);
          setViewPolicy(c.viewPolicy);
          if (c.slideSeq != null) setSlideSeq(c.slideSeq);
          if (c.beatSeq != null) setBeatSeq(c.beatSeq);
        }
      },
      onException: (msg) => {
        setConnBanner(msg);
        if (lastErrRef.msg !== msg) {
          lastErrRef.msg = msg;
          toast(msg, { variant: 'error' });
        }
      },
    });
    const timer = setTimeout(() => {
      setConnectTimedOut(true);
      setConnState((cur) => (cur === 'live' ? cur : 'error'));
    }, CONNECT_TIMEOUT_MS);
    return () => { clearTimeout(timer); stop(); sourceRef.current = null; };
  }, [lessonId, sessionId, useMock, lesson, reload, toast]);

  const control = (c: ClassControl): boolean => {
    if (connState !== 'live') {
      toast('课堂实时连接未就绪,请重连后再操作', { variant: 'error' });
      return false;
    }
    if (c.action === 'force_segment' && sessionStatus === 'paused') {
      toast('请先继续课堂再切换环节', { variant: 'error' });
      return false;
    }
    const sent = sourceRef.current?.control(c) ?? false;
    if (!sent) {
      toast('实时连接已断开,指令未发出', { variant: 'error' });
      return false;
    }
    if (c.action === 'pause') setSessionStatus('paused');
    if (c.action === 'resume') setSessionStatus('live');
    if (c.action === 'force_segment') setCurrentSeg(c.segmentSeq);
    if (c.action === 'view_mode') {
      setViewMode(c.viewMode);
      setViewPolicy(c.viewPolicy);
      if (c.slideSeq != null) setSlideSeq(c.slideSeq);
      if (c.beatSeq != null) setBeatSeq(c.beatSeq);
    }
    return true;
  };

  const emitViewControl = (
    nextMode: DualViewMode,
    nextPolicy: ClassroomViewPolicy,
    nextSlideSeq: number,
    nextBeatSeq: number,
  ) => {
    control({
      action: 'view_mode',
      viewMode: nextMode,
      viewPolicy: nextPolicy,
      slideSeq: nextSlideSeq,
      beatSeq: nextBeatSeq,
    });
  };

  const endClass = () => {
    if (!control({ action: 'end' })) return;
    setSessionStatus('ended');
    setConfirmEnd(false);
    toast('已下课:随堂练已入账,课后作业已推送给学生', { variant: 'success' });
  };
  const ended = sessionStatus === 'ended';
  const paused = sessionStatus === 'paused';
  const isLiveConn = connState === 'live';
  const canDualViewControl = isLiveConn && (sessionStatus === 'live' || sessionStatus === 'paused');

  const stats = useMemo(() => deriveStats(participants), [participants]);

  return (
    <div>
      <PageHead
        title={(
          <span>
            <Link className="text-[15px] font-semibold text-primary hover:underline" to={`/courses${lesson ? `?courseId=${lesson.courseId}` : ''}`}>← 讲次</Link>
            <span className="text-ink-3"> / </span>{lesson?.title ?? '课堂'} · 课堂监控
          </span>
        )}
        sub={`本页仅上课中实时可用,每 5 秒刷新;课后无回放${lesson?.scheduledStart ? ` · ${fmtDateTime(lesson.scheduledStart)}` : ''}`}
        actions={!lessonError && (
          <span data-testid="monitor-conn-status" data-conn-state={noSession ? 'idle' : connState} className="inline-flex items-center gap-2">
            {noSession ? (
              <Tag tone="gray">课堂未开始</Tag>
            ) : (
              <Tag tone={CONN_STATUS_UI[connState].tone}>
                {CONN_STATUS_UI[connState].label} ({connState})
              </Tag>
            )}
          </span>
        )}
      />

      {connBanner && !lessonError && !noSession && (
        <div
          role="alert"
          data-testid="monitor-conn-banner"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-orange bg-orange-soft px-4 py-2.5 text-[13px] text-ink"
        >
          <span>{connBanner}</span>
          {connState !== 'live' && (
            <Button variant="secondary" onClick={() => setReload((n) => n + 1)}>重新连接</Button>
          )}
        </div>
      )}

      {connected && !lessonError && !noSession && (
        <div className={`mb-4 flex flex-col gap-3 rounded-lg border px-4 py-3 shadow-card ${ended ? 'border-line bg-bg' : paused ? 'border-orange bg-orange-soft' : 'border-line bg-card'}`}>
          <div className="flex flex-wrap items-center gap-2.5">
            <b className="text-[13.5px]">课堂控场</b>
            {ended ? (
              <Tag tone="gray">课堂已结束 · 学生端已收到小结</Tag>
            ) : (
              <Tag tone={paused ? 'orange' : 'green'}>{paused ? '已暂停(学生端遮罩中)' : '进行中'}</Tag>
            )}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {segments.length > 0 && (
                <label
                  className="flex items-center gap-1.5 text-[12.5px] text-ink-2"
                  title={paused ? '请先继续课堂再切换环节' : undefined}
                >
                  切到本环节
                  <select
                    value={currentSeg ?? ''}
                    disabled={ended || paused || !isLiveConn}
                    title={paused ? '请先继续课堂再切换环节' : undefined}
                    aria-label="强制切换全班环节"
                    onChange={(e) => { const seq = Number(e.target.value); if (seq) control({ action: 'force_segment', segmentSeq: seq }); }}
                    className="rounded-[10px] border-[1.5px] border-line bg-card px-2.5 py-[6px] text-[13px] text-ink outline-none focus:border-primary disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <option value="">(不强制)</option>
                    {segments.map((sg) => <option key={sg.seq} value={sg.seq}>{sg.seq} · {SEGMENT_LABEL[sg.type]}</option>)}
                  </select>
                  {paused && <span className="text-xs font-semibold text-orange">请先继续课堂再切换环节</span>}
                </label>
              )}
              {paused ? (
                <Button variant="primary" disabled={ended || !isLiveConn} onClick={() => control({ action: 'resume' })}>继续上课</Button>
              ) : (
                <Button disabled={ended || !isLiveConn} onClick={() => control({ action: 'pause' })} title="学生端整屏遮罩「老师暂停了课堂」">暂停</Button>
              )}
              <Button variant="primary" disabled={ended || !isLiveConn} className={ended || !isLiveConn ? '' : '!bg-red !border-red hover:!bg-red'} onClick={() => setConfirmEnd(true)}>下课</Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 border-t border-line pt-2.5">
            <span className="text-[12.5px] font-semibold text-ink-2">双模画面控场</span>
            <div role="group" aria-label="双模画面控制策略" className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { value: 'student_free', label: '🔓 学生自由切换' },
                  { value: 'follow_teacher', label: '🔒 全班跟随老师画面' },
                ] as const
              ).map((opt) => {
                const active = viewPolicy === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={!canDualViewControl}
                    aria-pressed={active}
                    onClick={() => emitViewControl(viewMode, opt.value, slideSeq, beatSeq)}
                    className={`rounded-[9px] border px-2.5 py-1 text-[12.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      active ? 'border-violet bg-violet-soft text-violet' : 'border-line bg-card text-ink-2 hover:border-ink-3'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div role="group" aria-label="双模画面模式" className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
              {(
                [
                  { value: 'ppt', label: '🖥 动态 PPT' },
                  { value: 'split', label: '🌗 双模分屏' },
                  { value: 'board', label: '✍️ AI 白板' },
                ] as const
              ).map((opt) => {
                const active = viewMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={!canDualViewControl}
                    aria-pressed={active}
                    onClick={() => emitViewControl(opt.value, viewPolicy, slideSeq, beatSeq)}
                    className={`rounded-[9px] border px-2.5 py-1 text-[12.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      active ? 'border-primary bg-primary text-card' : 'border-line bg-card text-ink-2 hover:border-ink-3'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 教师主讲同步翻页器：翻页/翻拍实时通过 WS class:control 广播到全班平板 */}
          <div
            data-testid="teacher-sync-pager"
            className="flex flex-col gap-2.5 border-t border-line pt-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                <b className="text-ink">🎬 教师主讲同步翻页器</b>
                <Tag tone={viewPolicy === 'follow_teacher' ? 'violet' : 'primary'}>
                  广播位置：第 {slideSeq} 页 · 第 {beatSeq} 拍
                </Tag>
                {stageDualLesson && (
                  <span className="text-ink-2">
                    当前剧本：{stageDualLesson.title}（共 {stageDualLesson.script.slides.length} 页）
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {!stageDualLesson && (
                  <>
                    <button
                      type="button"
                      disabled={!canDualViewControl || slideSeq <= 1}
                      onClick={() => emitViewControl(viewMode, viewPolicy, Math.max(1, slideSeq - 1), 1)}
                      className="rounded-[8px] border border-line bg-card px-2.5 py-1 text-[12px] font-semibold text-ink-2 hover:border-ink-3 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      ← 上一页
                    </button>
                    <button
                      type="button"
                      disabled={!canDualViewControl}
                      onClick={() => emitViewControl(viewMode, viewPolicy, slideSeq + 1, 1)}
                      className="rounded-[8px] border border-line bg-card px-2.5 py-1 text-[12px] font-semibold text-ink-2 hover:border-ink-3 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      下一页 →
                    </button>
                    <button
                      type="button"
                      disabled={!canDualViewControl || beatSeq <= 1}
                      onClick={() => emitViewControl(viewMode, viewPolicy, slideSeq, Math.max(1, beatSeq - 1))}
                      className="rounded-[8px] border border-line bg-card px-2.5 py-1 text-[12px] font-semibold text-ink-2 hover:border-ink-3 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      ← 上一拍
                    </button>
                    <button
                      type="button"
                      disabled={!canDualViewControl}
                      onClick={() => emitViewControl(viewMode, viewPolicy, slideSeq, beatSeq + 1)}
                      className="rounded-[8px] border border-primary bg-primary px-2.5 py-1 text-[12px] font-semibold text-card disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      下一拍 →
                    </button>
                  </>
                )}
                {stageDualLesson && (
                  <button
                    type="button"
                    onClick={() => setShowStagePlayer((v) => !v)}
                    className="rounded-[8px] border border-line bg-card px-2.5 py-1 text-[12px] font-semibold text-primary hover:border-primary"
                  >
                    {showStagePlayer ? '收起主讲舞台' : '展开主讲舞台'}
                  </button>
                )}
              </div>
            </div>

            {stageDualLesson && showStagePlayer && (
              <DualModeLessonPlayer
                script={stageDualLesson.script}
                viewMode={viewMode}
                onViewModeChange={(nextMode) =>
                  emitViewControl(nextMode, viewPolicy, slideSeq, beatSeq)
                }
                initialSkin={stageDualLesson.defaultSkin}
                externalSlideSeq={slideSeq}
                externalBeatSeq={beatSeq}
                lockNavigation={!canDualViewControl}
                onStepChange={(nextSlide, nextBeat) =>
                  emitViewControl(viewMode, viewPolicy, nextSlide, nextBeat)
                }
                compact
              />
            )}
          </div>
        </div>
      )}

      <Modal
        open={confirmEnd}
        title="确认下课?"
        onClose={() => setConfirmEnd(false)}
        footer={(
          <>
            <Button onClick={() => setConfirmEnd(false)}>再等等</Button>
            <Button variant="primary" disabled={!isLiveConn} onClick={endClass}>确认下课</Button>
          </>
        )}
      >
        <p className="text-sm leading-7 text-ink-2">下课后:随堂练未交的自动交卷入账,挂在本讲的课后作业推送给全班,学生端进入课堂小结。课堂结束后不能再进入。</p>
      </Modal>

      {lessonError ? (
        <div className="rounded-lg border border-line bg-card shadow-card">
          <EmptyState
            icon="⚠"
            text="讲次信息加载失败"
            hint="拿不到讲次就无法判断课堂是否在进行中,请重试"
            action={<Button variant="primary" onClick={() => setReload((n) => n + 1)}>重新加载</Button>}
          />
        </div>
      ) : noSession ? (
        <div className="rounded-lg border border-line bg-card shadow-card">
          <EmptyState
            icon="◷"
            text="课堂未开始"
            hint="该讲次暂无进行中的课堂会话;待教师发布/开课后,这里实时显示每个学生的进度。"
          />
        </div>
      ) : !connected && connectTimedOut ? (
        <div className="rounded-lg border border-line bg-card shadow-card">
          <EmptyState
            icon="⚠"
            text="课堂实时数据未连上"
            hint="已等待 15 秒仍未收到首帧。可能是网络波动或课堂会话已结束,可重试连接。"
            action={<Button variant="primary" onClick={() => setReload((n) => n + 1)}>重新连接</Button>}
          />
        </div>
      ) : !connected ? (
        <>
          <div className="mb-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full" />)}
          </div>
          <Skeleton lines={2} className="h-24 w-full" />
        </>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard
              ribbon="primary" label="环节进度"
              value={stats.majoritySegment != null
                ? `环节 ${stats.majoritySegment} · ${segNames.get(stats.majoritySegment) ?? '随堂练'}`
                : '—'}
              delta={`${stats.online}/${stats.total} 人在堂`}
            />
            <StatCard
              ribbon="green" label="全班实时正确率"
              value={stats.correctRate != null ? `${stats.correctRate}%` : '—'}
              delta="按已作答题目实时统计"
            />
            <StatCard
              ribbon="red" label="卡住提醒"
              value={stats.stuckCount}
              delta={stats.stuckCount > 0 ? `${stats.stuckNames.join('、')} 停留超 3 分钟` : '暂无卡住学生'}
            />
            <StatCard
              ribbon="violet" label="AI 答疑次数"
              value={stats.aiAskTotal}
              delta={stats.handUpCount > 0 ? `另有 ${stats.handUpCount} 人举手请求当面讲解` : 'AI 引导式答疑进行中'}
            />
          </div>

          <div className="grid items-start gap-4" style={{ gridTemplateColumns: 'minmax(0,1fr) 280px' }}>
            {participants.length === 0 ? (
              <div className="rounded-lg border border-line bg-card shadow-card">
                <EmptyState icon="◔" text="暂无学生在堂" hint="学生进入课堂后,这里实时显示每个人的进度" />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
                {participants.map((p) => <StudentCard key={p.studentId} p={p} questionTotal={questionTotal} />)}
              </div>
            )}

            {/* 告警侧栏 */}
            <Card title="告警" bodyClassName="p-3">
              {alerts.length === 0 ? (
                <EmptyState icon="✓" text="暂无告警" hint="卡住超 3 分钟或举手会在此提醒" className="py-8" />
              ) : (
                <div className="flex max-h-[520px] flex-col gap-2 overflow-auto">
                  {alerts.map((a) => {
                    const ui = ALERT_UI[a.alert.type];
                    return (
                      <div key={a.key} className="flex items-start gap-2.5 rounded-md border border-line px-3 py-2.5">
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-pill text-[12px] ${ui.cls}`}>{ui.icon}</span>
                        <div className="min-w-0 text-[12.5px] leading-snug">
                          <b>{a.alert.studentName}</b>
                          <span className="text-ink-2"> · {a.alert.type === 'stuck' ? '卡住' : '举手'}</span>
                          <div className="text-ink-2">{a.alert.detail}</div>
                          <div className="mt-0.5 text-[11px] tabular-nums text-ink-3">{fmtClock(a.at)}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
