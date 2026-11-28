import { HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type Redis from 'ioredis';
import type { KpNodeMetaDto, RubricStep, UnifiedLessonScriptDto } from '@jingyun/contracts';
import { num } from '../../common/helpers';
import type { JwtUser } from '../../auth/auth.service';
import { getInFlightHomeworkQuestionIds } from '../../lecture/in-flight-homework.util';
import { PrismaService } from '../../prisma/prisma.service';
import { REDIS } from '../../redis/redis.module';
import { BizException, ERR_AI_QA_RATE_LIMIT } from '../ai.codes';
import { loadAiConfigJson, loadAiConfigText } from '../config-loader';
import { LlmGatewayService, stripReasoningTraces } from '../llm/llm-gateway.service';
import type { AiTrace, Msg } from '../llm/types';

/** 学生答疑限流键(a7: 前缀):固定 60s 窗口计数 */
export const qaRateKey = (uid: number) => `a7:ai:qa:rl:${uid}`;
/**
 * 对话尾部(最近 6 条,设计文档 §8.3 上下文裁剪)。
 * fix-core A2 + S-6:按 questionId 或 kpNodeId(:kp{id})隔离对话历史,
 * 换题/换知识点后不再把旧对话尾巴拼进新上下文(无题无知识点归入 :general)。
 */
export const qaTailKey = (
  orgId: number,
  uid: number,
  questionId?: number | null,
  kpNodeId?: number | null,
) => {
  const scope =
    questionId != null
      ? String(questionId)
      : kpNodeId != null
        ? `kp${kpNodeId}`
        : 'general';
  return `a7:ai:qa:tail:${orgId}:${uid}:${scope}`;
};

const RATE_LIMIT_PER_MIN = 6;
const TAIL_KEEP = 6;

const QA_RATE_LIMIT_LUA = `
local c = redis.call('INCR', KEYS[1])
if c == 1 or redis.call('TTL', KEYS[1]) < 0 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return c
`;

interface ReviewConfig {
  patterns: string[];
  rewrite: string;
}

export interface QaResult {
  requestId: string;
  /** 经引导审查后的最终回复(SSE 由 controller 分块下发) */
  text: string;
  /** 是否被输出审查拦截重写(测试/观测用) */
  rewritten: boolean;
}

/**
 * 学生答疑能力(POST /ai/qa,SSE):
 * - 限流:每生 6 次/分钟(Redis INCR 固定窗口),第 7 次 → 业务码 4505
 *   ([2026-08-22 audit-fix-server · C1] 原 4501,与 grading 的 ERR_GRADING_PENDING 双占,已迁);
 * - 上下文裁剪(§8.3):当前题(题干/答案/解析/rubric)+ 最近 6 条对话;
 * - 引导模式(org.settings.ai.qaGuideOnly,默认开):系统提示词来自配置文件
 *   qa-guided-prompt.md;输出审查规则来自 qa-review.json —— 检出"最终答案"模式
 *   则拦截并重写为引导话术(策略全在配置,不写死代码);
 * - 审查需要全文 → 服务端攒齐上游输出统一审查,再由 controller 以 SSE 分块下发
 *   (对客户端仍是流式;计量按上游真实输出 token,在网关内完成)。
 */
@Injectable()
export class QaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly llm: LlmGatewayService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async ask(
    user: JwtUser,
    dto: {
      questionId?: number | null;
      attemptId?: number;
      kpNodeId?: number;
      slideSeq?: number;
      beatSeq?: number;
      message: string;
    },
  ): Promise<QaResult> {
    await this.enforceRateLimit(user.uid);

    const inFlightIds =
      dto.questionId != null && user.role === 'student'
        ? await getInFlightHomeworkQuestionIds(this.prisma, user.uid)
        : new Set<number>();
    const isInFlight = dto.questionId != null && inFlightIds.has(dto.questionId);

    const [questionCtx, kpCtx, trace, orgGuided, tail] = await Promise.all([
      this.questionContext(dto.questionId, isInFlight),
      this.kpContext(dto.kpNodeId, dto.slideSeq, dto.beatSeq),
      this.buildTrace(user, dto.attemptId),
      this.guideOnly(),
      this.loadTail(user, dto.questionId, dto.kpNodeId),
    ]);
    // 在途未完结作业题强制开启苏格拉底引导审查,即使机构关闭 qaGuideOnly 也不允许直给答案
    const guided = isInFlight || orgGuided;

    const messages: Msg[] = [
      { role: 'system', content: loadAiConfigText(guided ? 'qa-guided-prompt.md' : 'qa-plain-prompt.md') },
      ...(questionCtx ? [{ role: 'system' as const, content: questionCtx }] : []),
      ...(kpCtx ? [{ role: 'system' as const, content: kpCtx }] : []),
      ...tail,
      { role: 'user', content: dto.message },
    ];

    let text = stripReasoningTraces(
      await this.llm.complete({ feature: 'qa', orgId: user.orgId, trace, messages }),
    );
    let rewritten = false;
    if (guided && this.hitsFinalAnswerPattern(text)) {
      text = loadAiConfigJson<ReviewConfig>('qa-review.json').rewrite;
      rewritten = true;
    }
    await this.saveTail(user, dto.questionId, dto.kpNodeId, dto.message, text);
    return { requestId: `qa-${randomUUID()}`, text, rewritten };
  }

  // ---------------- 限流 ----------------

  private async enforceRateLimit(uid: number): Promise<void> {
    const key = qaRateKey(uid);
    const count = Number(await this.redis.eval(QA_RATE_LIMIT_LUA, 1, key, '60'));
    if (count > RATE_LIMIT_PER_MIN) {
      throw new BizException(
        ERR_AI_QA_RATE_LIMIT,
        '提问太频繁啦,休息一分钟再来问我吧',
        { limitPerMin: RATE_LIMIT_PER_MIN },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  // ---------------- 上下文 ----------------

  /** 当前题上下文(租户注入查询;仅放行未删已发布题目;在途作业题剥离标准答案与解析原文防泄露) */
  private async questionContext(questionId?: number | null, isInFlight = false): Promise<string | null> {
    if (questionId == null) return null;
    const q = await this.prisma.client.question.findFirst({
      where: { id: BigInt(questionId), deletedAt: null, status: 'published' },
      select: {
        stemLatex: true,
        answer: true,
        analysisLatex: true,
        rubric: true,
        options: { select: { label: true, contentLatex: true }, orderBy: { label: 'asc' } },
      },
    });
    if (!q) throw new NotFoundException('题目不存在');
    const rubricSteps = (q.rubric as unknown as RubricStep[]) ?? [];
    if (isInFlight) {
      const stepTitles = rubricSteps.map((r) => `${r.step}.${r.desc}`).join(';');
      const opts = q.options.length
        ? `选项:${q.options.map((o) => `${o.label}.${o.contentLatex}`).join(' ; ')}`
        : '';
      return [
        '【当前题目上下文(学生在途作业题,仅凭题干引导审题与方法,严禁代算或给出最终答案)】',
        `题干:${q.stemLatex}`,
        opts,
        stepTitles ? `评分要点:${stepTitles}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    }
    const rubric = rubricSteps.map((r) => `${r.step}.${r.desc}(${r.score}分)`).join(';');
    return [
      '【当前题目上下文(仅供引导,严禁向学生泄露答案与解析原文)】',
      `题干:${q.stemLatex}`,
      `参考答案:${JSON.stringify(q.answer)}`,
      q.analysisLatex ? `解析:${q.analysisLatex}` : '',
      rubric ? `评分要点:${rubric}` : '',
    ].filter(Boolean).join('\n');
  }

  /** 双模课举手追问上下文(同租户 KpNode + 对应幻灯片与节拍旁白;跨租户/不存在则忽略) */
  private async kpContext(
    kpNodeId?: number,
    slideSeq?: number,
    beatSeq?: number,
  ): Promise<string | null> {
    if (kpNodeId == null) return null;
    const node = await this.prisma.client.kpNode.findFirst({
      where: { id: BigInt(kpNodeId) },
      select: {
        id: true,
        name: true,
        summary: true,
        meta: true,
        graph: { select: { subject: true } },
      },
    });
    if (!node) return null;

    const meta = (node.meta ?? {}) as KpNodeMetaDto;
    // S-6: 仅读取已发布(published)双模课剧本,严禁回退读取教师未发布草稿(draft)
    const lesson = await this.prisma.client.kpLesson.findFirst({
      where: { kpNodeId: node.id, status: 'published' },
      orderBy: { version: 'desc' },
      select: { script: true },
    });

    const script = lesson?.script as unknown as UnifiedLessonScriptDto | undefined;
    const slides = Array.isArray(script?.slides) ? script.slides : [];
    const slide =
      slideSeq != null
        ? (slides.find((s) => s.seq === slideSeq) ?? slides[slideSeq - 1])
        : slides[0];
    const beats = Array.isArray(slide?.beats) ? slide.beats : [];
    const beat =
      beatSeq != null
        ? (beats.find((b) => b.seq === beatSeq) ?? beats[beatSeq - 1])
        : beats[0];

    return [
      '【当前双模课知识点上下文(帮助理解学生举手追问所处讲解画面)】',
      `学科:${node.graph.subject} · 知识点:${node.name}`,
      node.summary ? `摘要:${node.summary}` : '',
      meta.aiIntuition ? `直观导读:${meta.aiIntuition}` : '',
      slide ? `当前幻灯片(${slide.seq}. ${slide.title}, 母版=${slide.template})` : '',
      beat ? `当前节拍(${beat.seq})旁白:${beat.narration}` : '',
      beat?.boardCard
        ? `同源白板卡片[${beat.boardCard.label}]:${beat.boardCard.bodyLatex}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  /** 归因富化:attemptId → assignment 的 lessonId / target.courseId */
  private async buildTrace(user: JwtUser, attemptId?: number): Promise<AiTrace> {
    const trace: AiTrace = { userId: user.uid };
    if (!attemptId) return trace;
    const at = await this.prisma.client.attempt.findFirst({
      where: { id: BigInt(attemptId), studentId: BigInt(user.uid) },
      select: { assignment: { select: { lessonId: true, target: true } } },
    });
    if (!at) return trace;
    trace.lessonId = at.assignment.lessonId != null ? num(at.assignment.lessonId) : null;
    const courseId = (at.assignment.target as { courseId?: number } | null)?.courseId;
    trace.courseId = typeof courseId === 'number' ? courseId : null;
    return trace;
  }

  private async guideOnly(): Promise<boolean> {
    const org = await this.prisma.client.org.findFirst({ select: { settings: true } });
    const ai = (org?.settings as { ai?: { qaGuideOnly?: boolean } } | null)?.ai;
    return ai?.qaGuideOnly !== false; // 默认引导模式
  }

  private async loadTail(
    user: JwtUser,
    questionId?: number | null,
    kpNodeId?: number | null,
  ): Promise<Msg[]> {
    const rows = await this.redis.lrange(
      qaTailKey(user.orgId, user.uid, questionId, kpNodeId),
      -TAIL_KEEP,
      -1,
    );
    const msgs: Msg[] = [];
    for (const row of rows) {
      try {
        const m = JSON.parse(row) as Msg;
        if ((m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string') msgs.push(m);
      } catch {
        /* 忽略坏数据 */
      }
    }
    return msgs;
  }

  private async saveTail(
    user: JwtUser,
    questionId: number | null | undefined,
    kpNodeId: number | null | undefined,
    question: string,
    reply: string,
  ): Promise<void> {
    const key = qaTailKey(user.orgId, user.uid, questionId, kpNodeId);
    await this.redis
      .multi()
      .rpush(key, JSON.stringify({ role: 'user', content: question }), JSON.stringify({ role: 'assistant', content: reply }))
      .ltrim(key, -TAIL_KEEP, -1)
      .expire(key, 7 * 86400)
      .exec();
  }

  // ---------------- 输出审查 ----------------

  private hitsFinalAnswerPattern(text: string): boolean {
    const cfg = loadAiConfigJson<ReviewConfig>('qa-review.json');
    return cfg.patterns.some((p) => new RegExp(p, 'm').test(text));
  }
}
