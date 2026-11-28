import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import type Redis from 'ioredis';
import type { Namespace, Socket } from 'socket.io';
import type {
  AnswerResult,
  AttemptQuestionView,
  ClassControl,
  ClassroomViewPolicy,
  ClassSnapshot,
  CoursewarePageView,
  DualViewMode,
  MiniQuizView,
  ParticipantMonitor,
  ParticipantSelfState,
  ParticipantState,
  ResourceType,
  SegmentType,
  SessionStatus,
  UnifiedLessonScriptDto,
} from '@jingyun/contracts';
import { dec, num } from '../common/helpers';
import { QaService } from '../ai/features/qa.service';
import { AssignmentService } from '../assignment/assignment.service';
import { AttemptService } from '../attempt/attempt.service';
import type { JwtUser } from '../auth/auth.service';
import { getJwtSecret } from '../common/env-assert';
import { runAsUser } from '../common/tenant-context';
import { BizException } from '../course/business.exception';
import { GradingService } from '../grading/grading.service';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import { isOssKeyOwned } from '../upload/oss-key.util';
import { signStorageUrl } from '../upload/storage/storage-sign.util';
import {
  clsPrefix,
  kEvents,
  kEventsCursor,
  kInClassLock,
  kMeta,
  kSessionPattern,
  kStu,
  kStuPattern,
  kStuck,
} from './redis-keys';

/** 业务错误(gateway 捕获后向客户端 emit 'exception') */
export class ClsError extends Error {}

/** 课堂实时助教(class:ai_ask)等待 AI 回复上限:超过即给兜底引导,绝不让 WS 处理器挂死 */
const AI_ASK_TIMEOUT_MS = 20_000;
/** 课堂热状态键滚动过期(48 小时):防止无人点击下课的僵尸课堂在 Redis 中永久泄漏 */
const SESSION_KEY_TTL_SEC = 48 * 3600;
const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;
/** 超时 / 限流 / 上游异常时的兜底引导(不泄答案,保证助教总有响应) */
const AI_ASK_FALLBACK =
  '我先陪你理一理思路:把题目的已知条件逐条列出来,再看要求的是什么、它和已知之间差哪一步。你先试着写一写,卡在具体哪一步再告诉我~';

const ROOM = (sid: number) => `session:${sid}`;
const TEACHER_ROOM = (sid: number) => `session:${sid}:teacher`;

// [2026-08-31 假功能下线] 原作答旁白模板常量与 LLM 超时兜底已移除(narration 不再下发);
// 伴学能力的真实实现候选保留在 ai/features/companion.service.ts,重启见需求留档文档。

interface MetaState {
  org_id: string;
  lesson_id: string;
  course_id: string;
  teacher_id: string;
  lesson_title: string;
  status: SessionStatus;
  started_at: string; // ms,'' = 未开始
  paused_at: string;
  paused_total_sec: string;
  current_segment: string;
  mode: string; // JSON(契约 camelCase)
  segments: string; // JSON [{seq,type,durationMin}]
}

interface RosterThrottle {
  lastEmit: number;
  timer: NodeJS.Timeout | null;
}

/**
 * 课堂实时核心(任务卡 A6,设计文档第 7 章):
 * - 服务端是课堂状态唯一权威:热状态在 Redis(7.4 形状,a6: 前缀),作答本体在 PG(A5 通道)
 * - 事件全部 XADD 进 events STREAM,周期消费者批量落 session_events;
 *   participants 周期回写 PG(默认 30s,可经 CLS_WRITEBACK_INTERVAL_MS 注入)
 * - 状态机 scheduled→live→paused⇄live→ended(7.6);ended 结算:参与者归档 +
 *   课后作业经 A4 AssignmentService.create 自动发布(禁止重写发布逻辑)
 * - Redis flush 后 rebuildHotState() 从 PG 最近快照 + session_events 重建(7.5/7.4 落库策略)
 */
@Injectable()
export class ClassroomService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ClassroomService.name);
  private nsp: Namespace | null = null;
  /** 本实例正在服务的课堂(消费者/回写循环的工作集) */
  private readonly active = new Set<number>();
  private readonly consuming = new Set<number>();
  private readonly hotStateInflight = new Map<number, Promise<void>>();
  private readonly roster = new Map<number, RosterThrottle>();
  private readonly teacherDisconnectTimers = new Map<number, NodeJS.Timeout>();
  private consumerTimer: NodeJS.Timeout | null = null;
  private writebackTimer: NodeJS.Timeout | null = null;

  private readonly throttleMs: number;
  private readonly consumerMs: number;
  private readonly writebackMs: number;
  private readonly teacherDisconnectGraceMs: number;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly assignments: AssignmentService,
    private readonly attempts: AttemptService,
    private readonly grading: GradingService,
    private readonly qa: QaService,
    private readonly cfg: ConfigService,
  ) {
    // 周期可注入(测试用短周期);roster 节流契约值 5s
    this.throttleMs = Number(cfg.get('CLS_ROSTER_THROTTLE_MS', '5000'));
    this.consumerMs = Number(cfg.get('CLS_CONSUMER_INTERVAL_MS', '1000'));
    this.writebackMs = Number(cfg.get('CLS_WRITEBACK_INTERVAL_MS', '30000'));
    this.teacherDisconnectGraceMs = Number(cfg.get('CLS_TEACHER_DISCONNECT_GRACE_MS', '15000'));
  }

  setServer(nsp: Namespace) {
    this.nsp = nsp;
  }

  onModuleInit() {
    this.consumerTimer = setInterval(() => {
      for (const sid of this.active) this.consumeSessionEvents(sid).catch(() => undefined);
    }, this.consumerMs);
    this.consumerTimer.unref();
    this.writebackTimer = setInterval(() => {
      for (const sid of this.active) this.writebackSession(sid).catch(() => undefined);
    }, this.writebackMs);
    this.writebackTimer.unref();
  }

  onModuleDestroy() {
    if (this.consumerTimer) clearInterval(this.consumerTimer);
    if (this.writebackTimer) clearInterval(this.writebackTimer);
    for (const st of this.roster.values()) if (st.timer) clearTimeout(st.timer);
    this.roster.clear();
    for (const timer of this.teacherDisconnectTimers.values()) clearTimeout(timer);
    this.teacherDisconnectTimers.clear();
  }

  // ================= C→S 事件处理(均已处于 runAsUser 租户上下文) =================

  /** class:join:本课成员校验 → 热状态确保/重建 → scheduled→live → 返回 ClassSnapshot(7.5) */
  async join(user: JwtUser, socket: Socket, p: { sessionId: number }): Promise<ClassSnapshot> {
    const sid = Number(p?.sessionId);
    if (!Number.isInteger(sid)) throw new ClsError('sessionId 缺失');

    // 租户注入下查询:他 org 的 session 天然查不到(宪法 §7)
    const session = await this.prisma.client.classSession.findFirst({
      where: { id: BigInt(sid) },
      include: { lesson: { select: { id: true, courseId: true, status: true, scheduledStart: true, course: { select: { teacherId: true } } } } },
    });
    if (!session) throw new ClsError('课堂不存在');
    if (session.status === 'ended') throw new ClsError('课堂已结束');
    // IMPL #9:老师发布即可进——讲次未发布(draft)拒绝;已发布(ready/in_progress 等)即可进入,不看时间
    if (session.lesson.status === 'draft') throw new ClsError('讲次未发布,无法进入课堂');

    // 本课成员校验(7.2):学生=有效选课,教师=本课授课教师
    if (user.role === 'student') {
      const enrolled = await this.prisma.client.courseStudent.findFirst({
        where: { courseId: session.lesson.courseId, studentId: BigInt(user.uid), status: 'active' },
        select: { id: true },
      });
      if (!enrolled) throw new ClsError('不是本课学生');
    } else if (user.role === 'teacher') {
      if (num(session.lesson.course.teacherId) !== user.uid) throw new ClsError('不是本课教师');
    } else {
      throw new ClsError('不是本课成员');
    }

    await this.ensureHotState(sid);

    // 状态机:scheduled → live(IMPL #9:讲次已发布即可开课,去掉"未到时间不可进"的时间门槛;
    // updateMany 条件更新保证只发生一次)
    let meta = await this.getMeta(sid);
    if (meta.status === 'scheduled') {
      const now = new Date();
      const hit = await this.prisma.client.classSession.updateMany({
        where: { id: BigInt(sid), status: 'scheduled' },
        data: { status: 'live', actualStart: now },
      });
      if (hit.count > 0) {
        await this.redis.hset(kMeta(sid), { status: 'live', started_at: String(now.getTime()) });
        await this.redis.expire(kMeta(sid), SESSION_KEY_TTL_SEC);
      }
      meta = await this.getMeta(sid);
    }

    socket.data.sessionId = sid;
    await socket.join(ROOM(sid));
    if (user.role === 'teacher') {
      const pendingTimer = this.teacherDisconnectTimers.get(sid);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        this.teacherDisconnectTimers.delete(sid);
      }
      await socket.join(TEACHER_ROOM(sid));
      this.markDirty(sid); // 教师进场即推一帧 roster(节流内)
      return this.buildSnapshot(sid, user);
    }

    // 学生:参与者落库(joinAt 保留首次)+ 热状态上线
    await this.prisma.client.sessionParticipant.upsert({
      where: { sessionId_studentId: { sessionId: BigInt(sid), studentId: BigInt(user.uid) } },
      update: { leaveAt: null },
      create: {
        sessionId: BigInt(sid),
        studentId: BigInt(user.uid),
        joinAt: new Date(),
        currentSegment: 1,
        state: 'normal',
      } as never,
    });
    const stuKey = kStu(sid, user.uid);
    const name = await this.studentName(user.uid);
    if (await this.redis.exists(stuKey)) {
      await this.redis.hset(stuKey, { online: '1', name });
      if ((await this.redis.hget(stuKey, 'state')) === 'offline') {
        await this.redis.hset(stuKey, { state: 'normal' });
      }
    } else {
      await this.redis.hset(stuKey, {
        segment: '1', q_index: '', answered: '0', correct: '0', wrong: '0',
        state: 'normal', last_heartbeat: String(Date.now()), idle_sec: '0',
        ai_ask_count: '0', name, online: '1', wrong_qids: '[]', ai_chat_tail: '[]',
      });
    }
    await this.redis.expire(stuKey, SESSION_KEY_TTL_SEC);
    await this.xadd(sid, 'join', user.uid, {});
    this.markDirty(sid);

    const snapshot = await this.buildSnapshot(sid, user);
    socket.emit('class:state', await this.selfState(sid, user.uid));
    return snapshot;
  }

  /** class:segment:学生进入某环节 */
  async segment(user: JwtUser, socket: Socket, p: { segmentSeq: number }): Promise<void> {
    const sid = this.requireJoined(socket);
    this.requireStudent(user);
    const seq = Number(p?.segmentSeq);
    const meta = await this.getMeta(sid);
    const segments = JSON.parse(meta.segments) as { seq: number }[];
    if (!segments.some((s) => s.seq === seq)) throw new ClsError('环节不存在');

    const stuKey = kStu(sid, user.uid);
    await this.redis.hset(stuKey, { segment: String(seq) });
    await this.redis.expire(stuKey, SESSION_KEY_TTL_SEC);
    await this.xadd(sid, 'segment_enter', user.uid, { segmentSeq: seq });
    socket.emit('class:state', await this.selfState(sid, user.uid));
    this.markDirty(sid);
  }

  /**
   * class:answer:随堂作答(等价 REST,二选一通道,7.3)。
   * 判分完全复用 A5 AttemptService(start 幂等 + submitAnswer 即时判分),禁止重写口径;
   * 作答本体随 A5 落 PG answers,Redis 仅维护计数热状态 → flush 不丢已答(7.4)。
   */
  async answer(
    user: JwtUser,
    socket: Socket,
    p: { questionId: number; response: Record<string, unknown> },
  ): Promise<AnswerResult> {
    const sid = this.requireJoined(socket);
    this.requireStudent(user);
    const questionId = Number(p?.questionId);
    const meta = await this.getMeta(sid);

    const assignmentId = await this.findInClassAssignment(meta, questionId);
    const attempt = await this.attempts.start(user, assignmentId);
    const r = await this.attempts.submitAnswer(user, attempt.id, questionId, {
      response: p.response,
    });

    // 计数热状态以 PG 为准重算(re-answer/重连都收敛)
    await this.refreshCounters(sid, user.uid, BigInt(meta.lesson_id));
    const stuKey = kStu(sid, user.uid);
    await this.redis.hset(stuKey, { q_index: String(questionId) });
    await this.redis.expire(stuKey, SESSION_KEY_TTL_SEC);
    await this.xadd(sid, 'answer_submit', user.uid, {
      questionId,
      judged: r.judged,
      isCorrect: r.isCorrect,
    });

    socket.emit('class:state', await this.selfState(sid, user.uid));
    this.markDirty(sid);

    // [2026-08-31 假功能下线] 作答旁白(硬编码/模板拼句,曾以 AI 伴学形象呈现)不再生成与下发:
    // 协议字段 narration 本就可空,置 null;class:narration 事件保留在 ws-protocol 中但不再 emit。
    // 重启需求与验收条件见 docs/需求文档/2026-08-31-下线功能需求留档.md(真实 LLM 伴学)。
    return {
      questionId,
      judged: r.judged,
      isCorrect: r.isCorrect,
      correctAnswer: r.correctAnswer,
      narration: null,
    };
  }

  /**
   * class:ai_ask:答疑,回复以 class:ai_chunk 流式下发。
   * 复用 A7 QaService.ask(真实 AI):内部经 LlmGatewayService(真实/mock 由路由表决定,
   * 上游失败有 fallback),含限流(每生 6 次/分,命中抛 4505 BizException)、当前题上下文、
   * 引导模式(org.settings.ai.qaGuideOnly)、输出审查(qa-review.json)、计量自动落账(归因带 userId)。
   * 下发节奏(FIXB · B5):请求发起前先推一帧空 delta 占位分片(学生端即时反馈),
   * 取回完整回复后再按原有分块方式经 class:ai_chunk 续发(末帧 done:true)。
   * 限流命中的 4505 BizException 不在此捕获——交给网关 on() 统一转 'exception' 事件
   *(其 message 即「提问太频繁啦,休息一分钟再来问我吧」,与 ai_ask 其它业务异常下发口径一致,不会让 WS 处理器未捕获崩)。
   */
  async aiAsk(
    user: JwtUser,
    socket: Socket,
    p: { questionId: number | null; message: string },
  ): Promise<void> {
    const sid = this.requireJoined(socket);
    this.requireStudent(user);
    const message = String(p?.message ?? '').slice(0, 2000);
    if (!message) throw new ClsError('message 缺失');

    // 复用 A7 QaService(真实/mock 由路由表;含限流/题面上下文/引导/审查/计量)。
    // 兜底策略:超时(AI_ASK_TIMEOUT_MS)或上游异常 → 给兜底引导,学生端实时助教绝不挂死;
    // 但限流命中的 4505 BizException 原样抛出 —— 交给网关 on() 统一转 'exception'
    //(message 即「提问太频繁啦,休息一分钟再来问我吧」),与其它业务异常下发口径一致。
    const requestId = `qa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    // FIXB · B5(降级实现,原因见报告):QaService 的输出审查必须拿到全文才能判定
    //(qa.service 注释「审查需要全文」;REST /ai/qa 的 SSE 同样是全文审查后由 controller 分块),
    // 且 qa.service.ts 为 A 代理领域不可改造 —— 课中无法拿到真增量流。为免 2-20s 等待期学生端
    // 零反馈,这里在发起 LLM 请求前立即下发一帧空 delta 占位首分片(事件名/负载形状均不变,
    // done=false),前端可据此渲染「助教思考中」;取回全文后按原分块方式续发。
    socket.emit('class:ai_chunk', { requestId, delta: '', done: false });
    let text: string;
    let timeoutHandle: NodeJS.Timeout | null = null;
    try {
      const r = await Promise.race([
        this.qa.ask(user, { questionId: p?.questionId ?? null, message }),
        new Promise<{ text: string }>((_, reject) => {
          timeoutHandle = setTimeout(
            () => reject(new Error('AI_ASK_TIMEOUT')),
            AI_ASK_TIMEOUT_MS,
          );
          timeoutHandle.unref?.();
        }),
      ]);
      text = r.text;
    } catch (e) {
      if (e instanceof BizException) {
        // 限流 4505 → 先补 done 帧收尾本次占位流,再交网关转 'exception'(口径不变,不吞)
        socket.emit('class:ai_chunk', { requestId, delta: '', done: true });
        throw e;
      }
      text = AI_ASK_FALLBACK; // 超时 / 上游异常 → 兜底引导
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }

    const step = Math.max(1, Math.ceil(text.length / 3));
    for (let i = 0; i < text.length; i += step) {
      socket.emit('class:ai_chunk', { requestId, delta: text.slice(i, i + step), done: false });
    }
    socket.emit('class:ai_chunk', { requestId, delta: '', done: true });

    // 课堂侧对话尾部(最近 10 条,供 ClassSnapshot.me.aiChatTail)+ 计数 + 事件流 + roster 脏标。
    // (QaService 另存其自有 qa tail 供 REST 答疑上下文,两者并存无妨)
    const stuKey = kStu(sid, user.uid);
    const tail = this.parseJson<{ role: string; text: string }[]>(
      await this.redis.hget(stuKey, 'ai_chat_tail'), [],
    );
    tail.push({ role: 'user', text: message }, { role: 'assistant', text });
    await this.redis.hset(stuKey, { ai_chat_tail: JSON.stringify(tail.slice(-10)) });
    await this.redis.hincrby(stuKey, 'ai_ask_count', 1);
    await this.redis.expire(stuKey, SESSION_KEY_TTL_SEC);
    await this.xadd(sid, 'ai_ask', user.uid, { questionId: p?.questionId ?? null, message, reply: text });
    this.markDirty(sid);
  }

  /** class:hand_up:举手 → 教师房间 monitor:alert */
  async handUp(user: JwtUser, socket: Socket): Promise<void> {
    const sid = this.requireJoined(socket);
    this.requireStudent(user);
    const stuKey = kStu(sid, user.uid);
    await this.redis.hset(stuKey, { state: 'hand_up' });
    await this.redis.expire(stuKey, SESSION_KEY_TTL_SEC);
    const name = (await this.redis.hget(stuKey, 'name')) ?? '';
    this.emitTeacher(sid, 'monitor:alert', {
      studentId: user.uid,
      studentName: name,
      type: 'hand_up',
      detail: `${name} 举手请求帮助`,
    });
    await this.xadd(sid, 'hand_up', user.uid, {});
    this.markDirty(sid);
  }

  /**
   * class:heartbeat:10s 一次,驱动卡住检测——idleSec 超 mode.stuckAlertMin
   * → 进 stuck ZSET(score=开始停留时间,7.4)并向教师房间发 monitor:alert(去重:ZADD NX)。
   * 重连早期若尚未完成 class:join，静默忽略而非抛 exception 中断前端重连状态机。
   */
  async heartbeat(
    user: JwtUser,
    socket: Socket,
    p: { currentQuestion: number | null; idleSec: number },
  ): Promise<void> {
    const sid = socket.data.sessionId as number | undefined;
    if (!sid || user.role !== 'student') return;
    await this.ensureHotState(sid); // Redis 故障后由心跳/join 触发自动重建
    const idleSec = Math.max(0, Number(p?.idleSec) || 0);
    const stuKey = kStu(sid, user.uid);
    const now = Date.now();

    const fields: Record<string, string> = {
      last_heartbeat: String(now),
      idle_sec: String(idleSec),
      online: '1',
    };
    if (p?.currentQuestion != null) fields.q_index = String(Number(p.currentQuestion));
    await this.redis.hset(stuKey, fields);
    await this.redis.expire(stuKey, SESSION_KEY_TTL_SEC);

    const meta = await this.getMeta(sid);
    const mode = JSON.parse(meta.mode) as { stuckAlertMin: number };
    const thresholdSec = Math.max(1, Number(mode.stuckAlertMin) * 60);
    if (idleSec >= thresholdSec) {
      const stuckSince = Math.round(now / 1000 - idleSec);
      const added = await this.redis.zadd(kStuck(sid), 'NX', stuckSince, String(user.uid));
      await this.redis.expire(kStuck(sid), SESSION_KEY_TTL_SEC);
      if (added) {
        await this.redis.hset(stuKey, { state: 'stuck' });
        const name = (await this.redis.hget(stuKey, 'name')) ?? '';
        this.emitTeacher(sid, 'monitor:alert', {
          studentId: user.uid,
          studentName: name,
          type: 'stuck',
          detail: `已停留 ${Math.round(idleSec / 60)} 分钟(阈值 ${mode.stuckAlertMin} 分钟)`,
        });
        await this.xadd(sid, 'stuck_alert', user.uid, { idleSec, questionId: p?.currentQuestion ?? null });
      }
    } else {
      const removed = await this.redis.zrem(kStuck(sid), String(user.uid));
      if (removed && (await this.redis.hget(stuKey, 'state')) === 'stuck') {
        await this.redis.hset(stuKey, { state: 'normal' });
      }
    }
    this.markDirty(sid);
  }

  /**
   * class:control:课堂控制(仅本课教师)。状态机 7.6,DB 条件更新保证转移合法且幂等;
   * 广播 S→C class:control(契约形状);end → 结算 settle()。
   */
  async control(user: JwtUser, socket: Socket, p: ClassControl): Promise<void> {
    const sid = this.requireJoined(socket);
    const meta = await this.getMeta(sid);
    if (user.role !== 'teacher' || num(BigInt(meta.teacher_id)) !== user.uid) {
      throw new ClsError('仅本课教师可控制课堂');
    }
    const now = Date.now();

    switch (p?.action) {
      case 'pause': {
        await this.transition(sid, ['live'], 'paused');
        await this.redis.hset(kMeta(sid), { status: 'paused', paused_at: String(now) });
        await this.redis.expire(kMeta(sid), SESSION_KEY_TTL_SEC);
        this.broadcast(sid, { action: 'pause' });
        return;
      }
      case 'resume': {
        await this.transition(sid, ['paused'], 'live');
        const pausedAt = Number(meta.paused_at || now);
        const total = Number(meta.paused_total_sec || 0) + Math.round((now - pausedAt) / 1000);
        await this.redis.hset(kMeta(sid), {
          status: 'live', paused_at: '', paused_total_sec: String(total),
        });
        await this.redis.expire(kMeta(sid), SESSION_KEY_TTL_SEC);
        this.broadcast(sid, { action: 'resume' });
        return;
      }
      case 'force_segment': {
        if (meta.status !== 'live') throw new ClsError('仅 live 状态可切换环节');
        const seq = Number(p.segmentSeq);
        const segments = JSON.parse(meta.segments) as { seq: number }[];
        if (!segments.some((s) => s.seq === seq)) throw new ClsError('环节不存在');
        await this.redis.hset(kMeta(sid), { current_segment: String(seq) });
        await this.redis.expire(kMeta(sid), SESSION_KEY_TTL_SEC);
        await this.xadd(sid, 'segment_enter', null, { segmentSeq: seq, forced: true });
        this.broadcast(sid, { action: 'force_segment', segmentSeq: seq });
        this.markDirty(sid);
        return;
      }
      case 'view_mode': {
        if (meta.status === 'ended') throw new ClsError('课堂已结束');
        const VALID_VIEW_MODES: DualViewMode[] = ['ppt', 'board', 'split'];
        const VALID_VIEW_POLICIES: ClassroomViewPolicy[] = ['follow_teacher', 'student_free'];
        if (!VALID_VIEW_MODES.includes(p.viewMode)) throw new ClsError('无效的 viewMode');
        if (!VALID_VIEW_POLICIES.includes(p.viewPolicy)) throw new ClsError('无效的 viewPolicy');
        if (p.slideSeq !== undefined && (!Number.isInteger(Number(p.slideSeq)) || Number(p.slideSeq) < 0)) {
          throw new ClsError('无效的 slideSeq');
        }
        if (p.beatSeq !== undefined && (!Number.isInteger(Number(p.beatSeq)) || Number(p.beatSeq) < 0)) {
          throw new ClsError('无效的 beatSeq');
        }

        const curMode = this.parseJson<Record<string, unknown>>(meta.mode, {});
        const resolvedSlideSeq =
          p.slideSeq !== undefined
            ? Number(p.slideSeq)
            : curMode.slideSeq !== undefined && Number.isFinite(Number(curMode.slideSeq))
              ? Number(curMode.slideSeq)
              : undefined;
        const resolvedBeatSeq =
          p.beatSeq !== undefined
            ? Number(p.beatSeq)
            : curMode.beatSeq !== undefined && Number.isFinite(Number(curMode.beatSeq))
              ? Number(curMode.beatSeq)
              : undefined;

        const nextMode: Record<string, unknown> = {
          ...curMode,
          viewMode: p.viewMode,
          viewPolicy: p.viewPolicy,
        };
        if (resolvedSlideSeq !== undefined) nextMode.slideSeq = resolvedSlideSeq;
        else delete nextMode.slideSeq;
        if (resolvedBeatSeq !== undefined) nextMode.beatSeq = resolvedBeatSeq;
        else delete nextMode.beatSeq;

        await this.redis.hset(kMeta(sid), { mode: JSON.stringify(nextMode) });
        await this.redis.expire(kMeta(sid), SESSION_KEY_TTL_SEC);
        await this.prisma.client.classSession.updateMany({
          where: { id: BigInt(sid) },
          data: { mode: nextMode as object },
        });
        this.broadcast(sid, {
          action: 'view_mode',
          viewMode: p.viewMode,
          viewPolicy: p.viewPolicy,
          ...(resolvedSlideSeq !== undefined ? { slideSeq: resolvedSlideSeq } : {}),
          ...(resolvedBeatSeq !== undefined ? { beatSeq: resolvedBeatSeq } : {}),
        });
        return;
      }
      case 'end': {
        // 可重入收尾：若前次 settle 中途异常导致 DB 已 ended 但 kMeta 仍残留，允许幂等重跑 settle 清理；
        // 且先完成 settle(发布课后作业)再向房间广播 end，保证学生进入总结页立即可见新课后作业。
        if (meta.status !== 'ended') {
          const hit = await this.prisma.client.classSession.updateMany({
            where: { id: BigInt(sid), status: { in: ['live', 'paused'] as never } },
            data: { status: 'ended', actualEnd: new Date() },
          });
          if (!hit.count) {
            const dbRow = await this.prisma.client.classSession.findFirst({
              where: { id: BigInt(sid) },
              select: { status: true },
            });
            if (dbRow?.status !== 'ended') {
              throw new ClsError('非法状态切换:仅 live/paused 可 → ended');
            }
          }
          await this.redis.hset(kMeta(sid), { status: 'ended' });
          await this.redis.expire(kMeta(sid), SESSION_KEY_TTL_SEC);
        }
        await this.settle(sid, { ...meta, status: 'ended' }, user);
        this.broadcast(sid, { action: 'end' });
        return;
      }
      default:
        throw new ClsError('未知控制指令');
    }
  }

  /**
   * 断线处理:
   * - 学生断线:仅当该生在本课堂已无其他活跃 socket 时才置下线与 leaveAt(兼容多标签页/重连交叠)
   * - 教师断线:若本课已无其他在线教师连接且宽限期(默认 15s)内未重连,且当前处于 follow_teacher,
   *   自动降级为 student_free 并向全班广播,避免全班画面永久锁死。
   */
  async onDisconnect(user: JwtUser, socket: Socket): Promise<void> {
    const sid = socket.data.sessionId as number | undefined;
    if (!sid) return;

    if (user.role === 'teacher') {
      const stillOnline = await this.hasOnlineTeacherInRoom(sid, socket.id);
      if (stillOnline) return;

      const prev = this.teacherDisconnectTimers.get(sid);
      if (prev) clearTimeout(prev);

      const timer = setTimeout(() => {
        this.teacherDisconnectTimers.delete(sid);
        this.releaseFollowLockIfTeacherAbsent(sid).catch(() => undefined);
      }, this.teacherDisconnectGraceMs);
      timer.unref();
      this.teacherDisconnectTimers.set(sid, timer);
      return;
    }

    if (user.role !== 'student') return;
    if (await this.hasOnlineStudentInRoom(sid, user.uid, socket.id)) return;
    await this.prisma.client.sessionParticipant.updateMany({
      where: { sessionId: BigInt(sid), studentId: BigInt(user.uid) },
      data: { leaveAt: new Date() },
    });
    if (!(await this.redis.exists(kMeta(sid)))) return; // 已结算/已清键
    const stuKey = kStu(sid, user.uid);
    await this.redis.hset(stuKey, { online: '0', state: 'offline' });
    await this.redis.expire(stuKey, SESSION_KEY_TTL_SEC);
    await this.xadd(sid, 'leave', user.uid, {});
    this.markDirty(sid);
  }

  private async hasOnlineStudentInRoom(
    sid: number,
    studentUid: number,
    excludeSocketId?: string,
  ): Promise<boolean> {
    if (!this.nsp) return false;
    try {
      const sockets = await this.nsp.in(ROOM(sid)).fetchSockets();
      return sockets.some(
        (s) =>
          s.id !== excludeSocketId &&
          (s.data?.user as JwtUser | undefined)?.role === 'student' &&
          (s.data?.user as JwtUser | undefined)?.uid === studentUid &&
          s.data?.sessionId === sid,
      );
    } catch {
      return false;
    }
  }

  private async hasOnlineTeacherInRoom(sid: number, excludeSocketId?: string): Promise<boolean> {
    if (!this.nsp) return false;
    try {
      const sockets = await this.nsp.in(TEACHER_ROOM(sid)).fetchSockets();
      return sockets.some((s) => s.id !== excludeSocketId);
    } catch {
      const room = (
        this.nsp.adapter as unknown as { rooms?: Map<string, Set<string>> } | undefined
      )?.rooms?.get(TEACHER_ROOM(sid));
      if (!room) return false;
      for (const id of room) {
        if (id !== excludeSocketId) return true;
      }
      return false;
    }
  }

  private async releaseFollowLockIfTeacherAbsent(sid: number): Promise<void> {
    if (await this.hasOnlineTeacherInRoom(sid)) return;
    if (!(await this.redis.exists(kMeta(sid)))) return;

    const meta = (await this.redis.hgetall(kMeta(sid))) as unknown as MetaState;
    if (!meta.org_id || meta.status === 'ended') return;

    const curMode = this.parseJson<Record<string, unknown>>(meta.mode, {});
    if (curMode.viewPolicy !== 'follow_teacher') return;

    const viewMode: DualViewMode =
      curMode.viewMode === 'ppt' || curMode.viewMode === 'board' || curMode.viewMode === 'split'
        ? curMode.viewMode
        : 'ppt';
    const slideSeq =
      curMode.slideSeq !== undefined && Number.isFinite(Number(curMode.slideSeq))
        ? Number(curMode.slideSeq)
        : undefined;
    const beatSeq =
      curMode.beatSeq !== undefined && Number.isFinite(Number(curMode.beatSeq))
        ? Number(curMode.beatSeq)
        : undefined;

    const nextMode: Record<string, unknown> = {
      ...curMode,
      viewMode,
      viewPolicy: 'student_free',
    };

    await this.redis.hset(kMeta(sid), { mode: JSON.stringify(nextMode) });
    await this.redis.expire(kMeta(sid), SESSION_KEY_TTL_SEC);
    await this.runAsOrgSystem(meta, () =>
      this.prisma.client.classSession.updateMany({
        where: { id: BigInt(sid) },
        data: { mode: nextMode as object },
      }),
    );

    this.broadcast(sid, {
      action: 'view_mode',
      viewMode,
      viewPolicy: 'student_free',
      ...(slideSeq !== undefined ? { slideSeq } : {}),
      ...(beatSeq !== undefined ? { beatSeq } : {}),
    });
  }

  // ================= 热状态:确保 / 从 PG 重建(7.4 落库策略 + 7.5) =================

  private async ensureHotState(sid: number): Promise<void> {
    if (await this.redis.exists(kMeta(sid))) {
      this.active.add(sid);
      return;
    }
    const existing = this.hotStateInflight.get(sid);
    if (existing) {
      await existing;
      return;
    }

    const task = (async () => {
      const lockKey = `${clsPrefix()}cls:${sid}:rebuild_lock`;
      const token = randomUUID();
      let locked = false;

      for (let i = 0; i < 60; i++) {
        if (await this.redis.exists(kMeta(sid))) {
          this.active.add(sid);
          return;
        }
        const ok = await this.redis.set(lockKey, token, 'PX', 15_000, 'NX').catch(() => 'OK');
        if (ok === 'OK') {
          locked = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 60));
      }

      try {
        if (await this.redis.exists(kMeta(sid))) {
          this.active.add(sid);
          return;
        }
        await this.rebuildHotState(sid);
      } finally {
        if (locked) {
          await this.redis.eval(RELEASE_LOCK_LUA, 1, lockKey, token).catch(() => undefined);
        }
      }
    })();

    this.hotStateInflight.set(sid, task);
    try {
      await task;
    } finally {
      this.hotStateInflight.delete(sid);
    }
  }

  /**
   * Redis 故障/flush 后的恢复函数:从 PG 最近快照重建热状态。
   * - meta:class_sessions + lesson(title/segments/mode 归一化)
   * - stu HASH:session_participants 周期回写的 progress 快照 + answers 重算计数
   *   (作答本体在 PG,不丢已答)+ session_events 重放 AI 对话尾部
   * - 可接受 ≤30s 进度回退(回写周期内的计数/心跳态)
   */
  async rebuildHotState(sid: number): Promise<void> {
    const session = await this.prisma.client.classSession.findFirst({
      where: { id: BigInt(sid) },
      include: {
        lesson: {
          include: {
            segments: { orderBy: { seq: 'asc' } },
            course: { select: { id: true, teacherId: true } },
          },
        },
      },
    });
    if (!session) throw new ClsError('课堂不存在');
    if (session.status === 'ended') throw new ClsError('课堂已结束');

    await this.delSessionKeys(sid); // 清残留半态,整体重建

    const practice = session.lesson.segments.find((s) => s.type === 'practice');
    const practiceCfg = (practice?.config ?? {}) as Record<string, unknown>;
    const mode = this.normalizeMode(session.mode, practiceCfg);
    const segments = session.lesson.segments.map((s) => ({
      seq: s.seq, type: s.type as SegmentType, durationMin: s.durationMin,
    }));

    const participants = await this.prisma.client.sessionParticipant.findMany({
      where: { sessionId: BigInt(sid) },
    });
    const maxSeg = Math.max(
      1,
      ...participants.map((p) => {
        const prog = (p.progress ?? {}) as Record<string, unknown>;
        return Number(prog.segment ?? p.currentSegment ?? 1) || 1;
      }),
    );

    const meta: MetaState = {
      org_id: String(session.orgId),
      lesson_id: String(session.lessonId),
      course_id: String(session.lesson.course.id),
      teacher_id: String(session.lesson.course.teacherId),
      lesson_title: session.lesson.title,
      status: session.status,
      started_at: session.actualStart ? String(session.actualStart.getTime()) : '',
      paused_at: '',
      paused_total_sec: '0',
      current_segment: String(maxSeg),
      mode: JSON.stringify(mode),
      segments: JSON.stringify(segments),
    };
    await this.redis.hset(kMeta(sid), meta as unknown as Record<string, string>);
    await this.redis.expire(kMeta(sid), SESSION_KEY_TTL_SEC);

    for (const p of participants) {
      const hash = await this.buildStudentHashFromPg(sid, session.lessonId, p);
      const stuKey = kStu(sid, num(p.studentId));
      await this.redis.hset(stuKey, hash);
      await this.redis.expire(stuKey, SESSION_KEY_TTL_SEC);
    }
    this.active.add(sid);
  }

  private async buildStudentHashFromPg(
    sid: number,
    lessonId: bigint,
    participant: { studentId: bigint; currentSegment: number | null; state: string; progress: unknown },
  ): Promise<Record<string, string>> {
    const prog = (participant.progress ?? {}) as Record<string, unknown>;
    const answers = await this.studentSessionAnswers(lessonId, num(participant.studentId));
    const correct = answers.filter((a) => a.isCorrect === true).length;
    const tail = await this.rebuildChatTail(sid, num(participant.studentId));
    const state = participant.state === 'offline' ? 'normal' : participant.state;
    return {
      segment: String(Number(prog.segment ?? participant.currentSegment ?? 1) || 1),
      q_index: prog.current_question != null ? String(prog.current_question) : '',
      answered: String(answers.length),
      correct: String(correct),
      wrong: String(answers.length - correct),
      state,
      last_heartbeat: String(Date.now()),
      idle_sec: '0',
      ai_ask_count: String(Number(prog.ai_ask_count ?? tail.filter((t) => t.role === 'user').length) || 0),
      name: await this.studentName(num(participant.studentId)),
      online: '0',
      wrong_qids: JSON.stringify(answers.filter((a) => a.isCorrect === false).map((a) => a.questionId)),
      ai_chat_tail: JSON.stringify(tail),
    };
  }

  /** AI 对话尾部从 session_events(type=ai_ask)重放,取最近 10 条 */
  private async rebuildChatTail(sid: number, studentId: number) {
    const events = await this.prisma.client.sessionEvent.findMany({
      where: { sessionId: BigInt(sid), studentId: BigInt(studentId), type: 'ai_ask' },
      orderBy: { ts: 'desc' },
      take: 5,
    });
    const tail: { role: 'user' | 'assistant'; text: string }[] = [];
    for (const e of events.reverse()) {
      const payload = (e.payload ?? {}) as { message?: string; reply?: string };
      tail.push(
        { role: 'user', text: payload.message ?? '' },
        { role: 'assistant', text: payload.reply ?? '' },
      );
    }
    return tail.slice(-10);
  }

  // ================= snapshot / roster / state =================

  /** ClassSnapshot(契约 ws-protocol.ts;7.5 断线恢复载体) */
  private async buildSnapshot(sid: number, user: JwtUser): Promise<ClassSnapshot> {
    const meta = await this.getMeta(sid);
    const session: ClassSnapshot['session'] = {
      id: sid,
      status: meta.status,
      lessonTitle: meta.lesson_title,
      segments: JSON.parse(meta.segments),
      currentSegmentSeq: Number(meta.current_segment) || 1,
      elapsedSec: this.elapsedSec(meta),
      mode: JSON.parse(meta.mode),
    };
    // 题面/课件为本讲静态内容(随堂练题面 + 课件分页),与角色无关,真实模式下随快照下发
    const content = await this.buildLessonContent(BigInt(meta.lesson_id), Number(meta.org_id));
    if (user.role !== 'student') {
      return {
        session,
        me: { segment: session.currentSegmentSeq, currentQuestion: null, answers: [], wrongBookAdded: [], aiChatTail: [] },
        ...content,
      };
    }
    const stu = await this.redis.hgetall(kStu(sid, user.uid));
    const answers = await this.studentSessionAnswers(BigInt(meta.lesson_id), user.uid);
    return {
      session,
      me: {
        segment: Number(stu.segment) || 1,
        currentQuestion: stu.q_index ? Number(stu.q_index) : null,
        answers,
        wrongBookAdded: this.parseJson<number[]>(stu.wrong_qids, []),
        aiChatTail: this.parseJson(stu.ai_chat_tail, []),
      },
      ...content,
    };
  }

  /**
   * 本讲随堂练题面 + 课件分页(B6 真实模式)。两者均为可选:无内容时省略该键,前端优雅降级。
   * - questions:遍历 practice 段试卷,复用 A5 AttemptService.paperQuestionViews(revealed=false:
   *   课中 correctAnswer/analysisLatex 恒为 null,防作弊),形状与 AttemptDto.questions 一致。
   * - courseware:遍历 lecture 段,仅按「真实存在的结构化逐页内容」组装,无则空(绝不编造)。
   */
  private async buildLessonContent(
    lessonId: bigint,
    orgId: number,
  ): Promise<Pick<ClassSnapshot, 'questions' | 'courseware' | 'practiceBySegment' | 'dualLessons'>> {
    const segments = await this.prisma.client.lessonSegment.findMany({
      where: { lessonId },
      orderBy: { seq: 'asc' },
      include: { resource: { select: { meta: true, type: true, name: true, ossKey: true } } },
    });
    const out: Pick<ClassSnapshot, 'questions' | 'courseware' | 'practiceBySegment' | 'dualLessons'> = {};

    // [2026-10-05 批准·M0-4] 随堂题按 practice 环节归属:questions 仍是扁平全集(形状不变),
    // practiceBySegment 标出每个环节挂了哪几道,学生端据此只出本环节的题。
    const questions: AttemptQuestionView[] = [];
    const practiceBySegment: { segmentSeq: number; questionIds: number[] }[] = [];
    for (const seg of segments) {
      if (seg.type === 'practice' && seg.paperId != null) {
        const views = await this.attempts.paperQuestionViews(seg.paperId, false);
        questions.push(...views);
        practiceBySegment.push({ segmentSeq: seg.seq, questionIds: views.map((v) => v.questionId) });
      }
    }
    if (questions.length) {
      out.questions = questions;
      out.practiceBySegment = practiceBySegment;
    }

    const courseware = this.buildCourseware(segments, orgId);
    if (courseware.length) out.courseware = courseware;

    // [2026-11-26 批准·Stage 3 C-3] 本讲各 lecture 环节挂载的已发布同源双模课剧本
    const lectureKpIds = [
      ...new Set(
        segments
          .filter((s) => s.type === 'lecture' && s.kpNodeId != null)
          .map((s) => s.kpNodeId as bigint),
      ),
    ];
    if (lectureKpIds.length) {
      const lessons = await this.prisma.client.kpLesson.findMany({
        where: { kpNodeId: { in: lectureKpIds }, status: 'published' },
        orderBy: { version: 'desc' },
        select: { kpNodeId: true, script: true },
      });
      const latestByKp = new Map<string, UnifiedLessonScriptDto>();
      for (const l of lessons) {
        const k = String(l.kpNodeId);
        if (!latestByKp.has(k)) {
          latestByKp.set(k, l.script as unknown as UnifiedLessonScriptDto);
        }
      }
      const dualLessons: NonNullable<ClassSnapshot['dualLessons']> = [];
      for (const seg of segments) {
        if (seg.type !== 'lecture' || seg.kpNodeId == null) continue;
        const script = latestByKp.get(String(seg.kpNodeId));
        if (script) {
          dualLessons.push({
            segmentSeq: seg.seq,
            kpNodeId: num(seg.kpNodeId),
            script,
          });
        }
      }
      if (dualLessons.length) out.dualLessons = dualLessons;
    }

    return out;
  }

  /**
   * 课件分页(lecture 段)。真实数据源调查结论(见任务卡):演示库 lecture 段只挂二进制交互课件
   * (Resource type=interactive,oss_key 指向 HTML)+ 整数页码 checkpoints,**无逐页标题/正文/旁白文本**。
   * 因此本函数仅在「config.pages 或 resource.meta.pages 为结构化逐页对象数组(含 title/body)」时组装,
   * 否则返回空——既如实承载未来编排侧采集的逐页内容,又绝不为缺失内容编造 mock 文案。
   */
  private buildCourseware(
    segments: {
      seq: number;
      type: string;
      config: unknown;
      resource: { meta: unknown; type: ResourceType; name: string; ossKey: string } | null;
    }[],
    orgId: number,
  ): CoursewarePageView[] {
    const out: CoursewarePageView[] = [];
    for (const seg of segments) {
      if (seg.type !== 'lecture') continue;
      const cfg = (seg.config ?? {}) as Record<string, unknown>;
      const meta = (seg.resource?.meta ?? {}) as Record<string, unknown>;
      // [2026-08-31 假功能下线] AI 生成课件整体下线:catalog off 只拦新生成,这里把历史已挂讲次的
      // ai_courseware 资源从课堂快照一并排除(课堂零残留;原 P1-8 的整页图签名随之移除)。
      // 教师手工的结构化逐页内容(config.pages / 非 AI 资源的 meta.pages)行为不变。
      if (meta.kind === 'ai_courseware') continue;
      // [2026-10-05 批准·M0-4] 每页打上所属 lecture 环节的 seq:一讲挂多个知识点单元时,
      // 学生端按当前环节过滤,不再每个讲解环节都显示全部课件。
      const pages = this.coursewarePages(cfg.pages ?? meta.pages);
      if (pages.length) {
        out.push(...pages.map((p) => ({ ...p, segmentSeq: seg.seq })));
        continue;
      }
      // [2026-09-02 批准·走查 B-2] 无结构化逐页内容的普通课件(PDF / PPT / 视频 / 图片 / 互动 HTML):
      // 以一页 + 签名直链下发(CoursewarePageView.resource),学生端按 type 渲染;此前这里返回空,
      // 教师挂的课件在课堂里永远显示「暂不可用」。签名前校验 ossKey 属本机构(sec-back #6 同口径)。
      const res = seg.resource;
      if (!res || !isOssKeyOwned(res.ossKey, orgId, ['resource'])) continue;
      out.push({
        title: res.name,
        body: '',
        narration: '',
        resource: { type: res.type, name: res.name, url: this.signResourceUrl(res.ossKey) },
        segmentSeq: seg.seq,
      });
    }
    return out;
  }

  /** 课件签名直链(与 view-url / 批改原稿同机制:HMAC + 10 分钟时效;重连新快照重签) */
  private signResourceUrl(ossKey: string): string {
    const base = this.cfg.get<string>('UPLOAD_PUBLIC_BASE', `http://127.0.0.1:${this.cfg.get('PORT', '3000')}`);
    return signStorageUrl(base, getJwtSecret(this.cfg), ossKey);
  }

  /** 逐页内容数组(对象含 title/body 才视为可渲染逐页;数字总页数 / 整数 checkpoints 等非结构化值 → 跳过) */
  private coursewarePages(raw: unknown): CoursewarePageView[] {
    if (!Array.isArray(raw)) return [];
    const out: CoursewarePageView[] = [];
    for (const p of raw) {
      if (!p || typeof p !== 'object') continue;
      const o = p as Record<string, unknown>;
      if (typeof o.title !== 'string' && typeof o.body !== 'string') continue;
      const page: CoursewarePageView = {
        title: typeof o.title === 'string' ? o.title : '',
        body: typeof o.body === 'string' ? o.body : '',
        narration: typeof o.narration === 'string' ? o.narration : '',
      };
      const quiz = this.miniQuiz(o.quiz);
      if (quiz) page.quiz = quiz;
      out.push(page);
    }
    return out;
  }

  /** 打点小测(lecture 翻页即时小测):stem + options 齐备才视为有效,否则缺省 */
  private miniQuiz(raw: unknown): MiniQuizView | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const o = raw as Record<string, unknown>;
    if (typeof o.stem !== 'string' || !Array.isArray(o.options)) return undefined;
    const options = o.options
      .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
      .map((x) => ({ label: String(x.label ?? ''), contentLatex: String(x.contentLatex ?? '') }));
    return { stem: o.stem, options, correct: String(o.correct ?? ''), hint: String(o.hint ?? '') };
  }

  /** 已答题与判定(作答本体在 PG:本讲 in_class assignment 的最新 attempt) */
  private async studentSessionAnswers(
    lessonId: bigint,
    studentId: number,
  ): Promise<{ questionId: number; isCorrect: boolean | null; score: number | null }[]> {
    const list = await this.prisma.client.assignment.findMany({
      where: { lessonId, kind: 'in_class' },
      select: { id: true },
    });
    if (!list.length) return [];
    const attempts = await this.prisma.client.attempt.findMany({
      where: { assignmentId: { in: list.map((a) => a.id) }, studentId: BigInt(studentId) },
      orderBy: { attemptNo: 'asc' },
      include: { answers: { orderBy: { id: 'asc' } } },
    });
    // 每个 assignment 取最新 attempt
    const latest = new Map<string, (typeof attempts)[number]>();
    for (const at of attempts) latest.set(String(at.assignmentId), at);
    const out: { questionId: number; isCorrect: boolean | null; score: number | null }[] = [];
    for (const at of latest.values()) {
      for (const a of at.answers) {
        out.push({ questionId: num(a.questionId), isCorrect: a.isCorrect, score: dec(a.score) });
      }
    }
    return out;
  }

  private async refreshCounters(sid: number, studentId: number, lessonId: bigint): Promise<void> {
    const answers = await this.studentSessionAnswers(lessonId, studentId);
    const correct = answers.filter((a) => a.isCorrect === true).length;
    const stuKey = kStu(sid, studentId);
    await this.redis.hset(stuKey, {
      answered: String(answers.length),
      correct: String(correct),
      wrong: String(answers.length - correct),
      wrong_qids: JSON.stringify(answers.filter((a) => a.isCorrect === false).map((a) => a.questionId)),
    });
    await this.redis.expire(stuKey, SESSION_KEY_TTL_SEC);
  }

  private async selfState(sid: number, studentId: number): Promise<ParticipantSelfState> {
    const stu = await this.redis.hgetall(kStu(sid, studentId));
    return {
      segment: Number(stu.segment) || 1,
      state: (stu.state || 'normal') as ParticipantState,
      answeredCount: Number(stu.answered) || 0,
      correctCount: Number(stu.correct) || 0,
    };
  }

  /** monitor:roster 节流(契约:5s 一帧,内容为全班最新):trailing-edge 合帧 */
  private markDirty(sid: number): void {
    if (!this.nsp) return;
    let st = this.roster.get(sid);
    if (!st) {
      st = { lastEmit: 0, timer: null };
      this.roster.set(sid, st);
    }
    if (st.timer) return; // 已有待发帧,合并
    const delay = Math.max(0, st.lastEmit + this.throttleMs - Date.now());
    st.timer = setTimeout(() => {
      st!.timer = null;
      st!.lastEmit = Date.now();
      this.emitRoster(sid).catch(() => undefined);
    }, delay);
    st.timer.unref();
  }

  private async emitRoster(sid: number): Promise<void> {
    if (!this.nsp || !(await this.redis.exists(kMeta(sid)))) return;
    const participants = await this.buildRoster(sid);
    this.emitTeacher(sid, 'monitor:roster', { participants });
  }

  private async buildRoster(sid: number): Promise<ParticipantMonitor[]> {
    const keys = await this.scanKeys(kStuPattern(sid));
    const now = Date.now();
    const out: ParticipantMonitor[] = [];
    for (const key of keys) {
      const h = await this.redis.hgetall(key);
      if (!Object.keys(h).length) continue;
      const studentId = Number(key.slice(key.lastIndexOf(':') + 1));
      const stuck = h.state === 'stuck';
      out.push({
        studentId,
        studentName: h.name ?? '',
        segment: Number(h.segment) || 1,
        currentQuestion: h.q_index ? Number(h.q_index) : null,
        answeredCount: Number(h.answered) || 0,
        correctCount: Number(h.correct) || 0,
        state: (h.state || 'normal') as ParticipantState,
        stuckSec: stuck
          ? Math.max(0, Math.round((Number(h.idle_sec) || 0) + (now - (Number(h.last_heartbeat) || now)) / 1000))
          : 0,
        aiAskCount: Number(h.ai_ask_count) || 0,
        online: h.online === '1',
      });
    }
    return out.sort((a, b) => a.studentId - b.studentId);
  }

  // ================= STREAM 消费者 / participants 回写 / 结算 =================

  /** events STREAM → 批量落 session_events(7.4 落库策略;游标推进,防周期重叠,settle 前最后一次 drain) */
  async consumeSessionEvents(sid: number): Promise<void> {
    if (this.consuming.has(sid)) return;
    this.consuming.add(sid);
    try {
      const meta = await this.redis.hgetall(kMeta(sid));
      if (!meta.org_id) return;
      const cursorKey = kEventsCursor(sid);
      const cursor = (await this.redis.get(cursorKey)) ?? null;
      const entries = (await this.redis.xrange(
        kEvents(sid), cursor ? `(${cursor}` : '-', '+', 'COUNT', 500,
      )) as [string, string[]][];
      if (!entries.length) return;

      const rows = entries.map(([, fields]) => {
        const f: Record<string, string> = {};
        for (let i = 0; i < fields.length; i += 2) f[fields[i]] = fields[i + 1];
        return {
          sessionId: BigInt(sid),
          studentId: f.student_id ? BigInt(f.student_id) : null,
          type: f.type,
          payload: this.parseJson<object>(f.payload, {}),
          ts: new Date(Number(f.ts) || Date.now()),
        };
      });
      // 周期任务无请求上下文 → 以 meta 记录的 org 建租户上下文(机制同 ContextMiddleware/runAsUser)
      await this.runAsOrgSystem(meta, () =>
        this.prisma.client.sessionEvent.createMany({ data: rows as never }),
      );
      await this.redis.set(cursorKey, entries[entries.length - 1][0], 'EX', SESSION_KEY_TTL_SEC);
    } finally {
      this.consuming.delete(sid);
    }
  }

  /** participants 周期回写 PG(默认 30s;结算时附带 leaveAt 归档) */
  async writebackSession(sid: number, opts?: { leaveAt?: Date }): Promise<void> {
    const meta = await this.redis.hgetall(kMeta(sid));
    if (!meta.org_id) return;
    const keys = await this.scanKeys(kStuPattern(sid));
    for (const key of keys) {
      const h = await this.redis.hgetall(key);
      if (!Object.keys(h).length) continue;
      const studentId = BigInt(key.slice(key.lastIndexOf(':') + 1));
      await this.runAsOrgSystem(meta, () =>
        this.prisma.client.sessionParticipant.updateMany({
          where: { sessionId: BigInt(sid), studentId },
          data: {
            currentSegment: Number(h.segment) || 1,
            state: (h.state || 'normal') as never,
            progress: {
              segment: Number(h.segment) || 1,
              current_question: h.q_index ? Number(h.q_index) : null,
              answered: Number(h.answered) || 0,
              correct: Number(h.correct) || 0,
              wrong: Number(h.wrong) || 0,
              ai_ask_count: Number(h.ai_ask_count) || 0,
              wrong_qids: this.parseJson<number[]>(h.wrong_qids, []),
              idle_sec: Number(h.idle_sec) || 0,
            },
            ...(opts?.leaveAt ? { leaveAt: opts.leaveAt } : {}),
          },
        }),
      );
    }
  }

  /**
   * ended 结算(7.6):参与者归档(最终回写 + leaveAt)→ 讲次 finished →
   * 课后作业自动发布(homework 环节挂的卷,经 A4 AssignmentService.create,整班 target,
   * 幂等:已存在同卷 homework assignment 则跳过)→ 事件流最后一次 drain → 清本会话 Redis 键。
   */
  private async settle(sid: number, meta: MetaState, byUser: JwtUser): Promise<void> {
    this.active.delete(sid);
    await this.writebackSession(sid, { leaveAt: new Date() });

    const lessonId = BigInt(meta.lesson_id);
    await this.prisma.client.lesson.updateMany({
      where: { id: lessonId },
      data: { status: 'finished' },
    });

    // FIXB · B2:课堂错题入账 —— 本讲 in_class attempts 统一提交并入账(客观题按已有判定
    // 进错题本/掌握度;需复核题不计分不悬挂),使 snapshot.me.wrongBookAdded 宣称的
    // 「本堂新收错题」与错题本真实入账一致;终态上 in_class attempt 不再停留 in_progress。
    await this.grading.settleInClassAttempts(lessonId);

    const hwSegments = await this.prisma.client.lessonSegment.findMany({
      where: { lessonId, type: 'homework', paperId: { not: null } },
      select: { paperId: true },
    });
    const teacherUser: JwtUser = { uid: Number(meta.teacher_id), orgId: byUser.orgId, role: 'teacher' };
    for (const seg of hwSegments) {
      try {
        const existing = await this.prisma.client.assignment.findMany({
          where: { lessonId, kind: 'homework', paperId: seg.paperId! },
          select: { id: true, target: true },
        });
        const targetCourseId = Number(meta.course_id);
        const hasCourseHw = existing.some(
          (row) => Number((row.target as { courseId?: number } | null)?.courseId) === targetCourseId,
        );
        if (hasCourseHw) continue;
        await this.assignments.create(teacherUser, {
          paperId: num(seg.paperId!),
          lessonId: num(lessonId),
          kind: 'homework',
          target: { courseId: targetCourseId },
        } as never);
      } catch (err) {
        this.logger.error(
          `settle homework publish failed (session=${sid}, lesson=${lessonId}, paper=${seg.paperId})`,
          err instanceof Error ? err.stack : String(err),
        );
      }
    }

    for (let waitIdx = 0; waitIdx < 50 && this.consuming.has(sid); waitIdx++) {
      await new Promise((r) => setTimeout(r, 20));
    }
    await this.consumeSessionEvents(sid).catch(() => undefined);
    await this.delSessionKeys(sid);
    const st = this.roster.get(sid);
    if (st?.timer) clearTimeout(st.timer);
    this.roster.delete(sid);
    const tdTimer = this.teacherDisconnectTimers.get(sid);
    if (tdTimer) clearTimeout(tdTimer);
    this.teacherDisconnectTimers.delete(sid);
  }

  // ================= 内部工具 =================

  private requireJoined(socket: Socket): number {
    const sid = socket.data.sessionId as number | undefined;
    if (!sid) throw new ClsError('请先 class:join');
    return sid;
  }

  private requireStudent(user: JwtUser): void {
    if (user.role !== 'student') throw new ClsError('仅学生可执行此操作');
  }

  private async getMeta(sid: number): Promise<MetaState> {
    const meta = (await this.redis.hgetall(kMeta(sid))) as unknown as MetaState;
    if (!meta.org_id) {
      await this.ensureHotState(sid);
      return (await this.redis.hgetall(kMeta(sid))) as unknown as MetaState;
    }
    return meta;
  }

  /** 状态机转移:条件更新保证合法性与幂等(命中 0 行 = 非法切换) */
  private async transition(
    sid: number,
    from: SessionStatus[],
    to: SessionStatus,
    extra: Record<string, unknown> = {},
  ): Promise<void> {
    const hit = await this.prisma.client.classSession.updateMany({
      where: { id: BigInt(sid), status: { in: from as never } },
      data: { status: to as never, ...extra },
    });
    if (!hit.count) throw new ClsError(`非法状态切换:仅 ${from.join('/')} 可 → ${to}`);
  }

  private elapsedSec(meta: MetaState): number {
    if (!meta.started_at) return 0;
    const started = Number(meta.started_at);
    const end = meta.status === 'paused' && meta.paused_at ? Number(meta.paused_at) : Date.now();
    return Math.max(0, Math.round((end - started) / 1000 - Number(meta.paused_total_sec || 0)));
  }

  /** mode 归一化:DB JSON(schema 注释为 snake_case)→ 契约 camelCase;缺省回退 practice 环节配置 */
  private normalizeMode(raw: unknown, practiceCfg: Record<string, unknown>) {
    const m = (raw ?? {}) as Record<string, unknown>;
    const viewMode = m.viewMode ?? m.view_mode;
    const viewPolicy = m.viewPolicy ?? m.view_policy;
    const slideSeq = m.slideSeq ?? m.slide_seq;
    const beatSeq = m.beatSeq ?? m.beat_seq;
    return {
      guideOnly: Boolean(m.guideOnly ?? m.guide_only ?? false),
      stuckAlertMin: Number(m.stuckAlertMin ?? m.stuck_alert_min ?? practiceCfg.stuck_alert_min ?? 5),
      lockdown: Boolean(m.lockdown ?? false),
      syncSegments: Boolean(m.syncSegments ?? m.sync_segments ?? false),
      ...(typeof viewMode === 'string' ? { viewMode: viewMode as DualViewMode } : {}),
      ...(typeof viewPolicy === 'string' ? { viewPolicy: viewPolicy as ClassroomViewPolicy } : {}),
      ...(slideSeq !== undefined && Number.isFinite(Number(slideSeq)) ? { slideSeq: Number(slideSeq) } : {}),
      ...(beatSeq !== undefined && Number.isFinite(Number(beatSeq)) ? { beatSeq: Number(beatSeq) } : {}),
    };
  }

  /**
   * 随堂练习题 → 所属 in_class assignment(A5 判分通道载体)。
   * 题源是本讲 practice 段挂的试卷(lessonSegment.type='practice'.paperId);in_class assignment
   * 是判分载体。讲次发布流程不建该 assignment(历史仅测试 fixture 建),会导致学生作答时
   * findInClassAssignment 找不到而抛错、提交失败 —— 故此处对"题目所属随堂练试卷"**懒建/幂等复用**
   * in_class assignment(覆盖存量已发布讲次,自愈),Redis NX 去重避免并发首答重复建。
   */
  private async findInClassAssignment(meta: MetaState, questionId: number): Promise<number> {
    if (!Number.isInteger(questionId)) throw new ClsError('questionId 缺失');
    const lessonId = BigInt(meta.lesson_id);

    // 本讲随堂练题源(practice 段试卷)
    const practicePapers = (
      await this.prisma.client.lessonSegment.findMany({
        where: { lessonId, type: 'practice', paperId: { not: null } },
        select: { paperId: true },
      })
    ).map((s) => s.paperId as bigint);
    if (!practicePapers.length) throw new ClsError('本课未发布随堂练习');

    // 题目须属于本讲随堂练某卷(防越权/防作弊)
    const pq = await this.prisma.client.paperQuestion.findFirst({
      where: { questionId: BigInt(questionId), paperId: { in: practicePapers } },
      select: { paperId: true },
    });
    if (!pq) throw new ClsError('题目不在本课随堂练习中');

    // 该卷的 in_class assignment:存在即复用,否则懒建
    const found = await this.prisma.client.assignment.findFirst({
      where: { lessonId, kind: 'in_class', paperId: pq.paperId },
      select: { id: true },
    });
    if (found) return num(found.id);
    return num(await this.createInClassAssignment(meta, pq.paperId));
  }

  /** 懒建本讲随堂练 in_class assignment(字段对齐既有判分载体);Redis NX 去重避免并发首答重复建 */
  private async createInClassAssignment(meta: MetaState, paperId: bigint): Promise<bigint> {
    const lessonId = BigInt(meta.lesson_id);
    const reuse = async () =>
      this.prisma.client.assignment.findFirst({
        where: { lessonId, kind: 'in_class', paperId },
        select: { id: true },
      });
    const lockKey = kInClassLock(String(lessonId), String(paperId));
    const got = await this.redis.set(lockKey, '1', 'EX', 10, 'NX').catch(() => null);
    if (got !== 'OK') {
      // 别的请求正在建 → 稍候复查,命中即复用
      await new Promise((r) => setTimeout(r, 150));
      const again = await reuse();
      if (again) return again.id;
    }
    const exist = await reuse(); // 建前再核一次,收敛竞态窗口
    if (exist) return exist.id;
    const created = await this.prisma.client.assignment.create({
      data: {
        orgId: BigInt(meta.org_id),
        paperId,
        lessonId,
        // teacher 锚点(经用户批准的 schema 变更):随堂练归本课授课教师(meta.teacher_id=course.teacherId)
        teacherId: BigInt(meta.teacher_id),
        kind: 'in_class',
        target: { courseId: Number(meta.course_id) },
        gradingPolicy: { objective: 'instant' },
        scoreCounted: true,
      },
      select: { id: true },
    });
    return created.id;
  }

  private async studentName(uid: number): Promise<string> {
    const u = await this.prisma.client.user.findFirst({
      where: { id: BigInt(uid) },
      select: { name: true },
    });
    return u?.name ?? '';
  }

  private async xadd(sid: number, type: string, studentId: number | null, payload: object): Promise<void> {
    const key = kEvents(sid);
    await this.redis.xadd(
      key, '*',
      'type', type,
      'student_id', studentId != null ? String(studentId) : '',
      'payload', JSON.stringify(payload),
      'ts', String(Date.now()),
    );
    await this.redis.expire(key, SESSION_KEY_TTL_SEC);
  }

  private broadcast(sid: number, payload: ClassControl): void {
    this.nsp?.to(ROOM(sid)).emit('class:control', payload);
  }

  private emitTeacher(sid: number, event: string, payload: unknown): void {
    this.nsp?.to(TEACHER_ROOM(sid)).emit(event, payload);
  }

  /** 周期任务/结算的租户上下文(WS 无请求中间件,机制对齐 ContextMiddleware+runAsUser) */
  private runAsOrgSystem<T>(meta: { org_id?: string; teacher_id?: string }, fn: () => Promise<T>): Promise<T> {
    return runAsUser(
      { uid: Number(meta.teacher_id ?? 0), orgId: Number(meta.org_id), role: 'teacher' },
      fn,
    );
  }

  private async scanKeys(pattern: string): Promise<string[]> {
    let cursor = '0';
    const out: string[] = [];
    do {
      const [next, keys] = await this.redis.scan(cursor, 'MATCH', pattern, 'COUNT', 500);
      cursor = next;
      out.push(...keys);
    } while (cursor !== '0');
    return out;
  }

  /** 仅删本会话自己的键(共享 Redis,禁止 FLUSH*) */
  private async delSessionKeys(sid: number): Promise<void> {
    const keys = await this.scanKeys(kSessionPattern(sid));
    if (keys.length) await this.redis.del(...keys);
  }

  private parseJson<T>(s: string | null | undefined, fallback: T): T {
    if (!s) return fallback;
    try {
      return JSON.parse(s) as T;
    } catch {
      return fallback;
    }
  }
}
