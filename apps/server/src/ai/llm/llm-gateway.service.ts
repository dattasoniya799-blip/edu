import { HttpStatus, Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type Redis from 'ioredis';
import type { AiFeature } from '@jingyun/contracts';
import { periodOf, round4, utcMonthStart } from '../../common/helpers';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { REDIS } from '../../redis/redis.module';
import { BizException, ERR_AI_QUOTA_EXCEEDED } from '../ai.codes';
import {
  DEFAULT_CONCURRENCY,
  ENV_MODEL,
  OpenAiCompatibleProvider,
  PROVIDER_CONFIG_KEY,
} from './providers/openai-compatible.provider';
import { QwenProvider } from './providers/qwen.provider';
import { messagesEstTokens } from './content';
import { RouteTableService } from './route-table.service';
import { Semaphore } from './semaphore';
import type {
  Chunk,
  ImageProvider,
  ImageResult,
  LlmChatRequest,
  LlmGateway,
  LlmImageRequest,
  LlmProvider,
  LlmSpeechRequest,
  SpeechProvider,
  SpeechResult,
  Usage,
} from './types';

/** org 当月成本 Redis 键(a7: 前缀纪律;额度执行的唯一实时数据源,设计文档 §8.1) */
export const costKey = (orgId: number, period = periodOf()) => `a7:ai:cost:${orgId}:${period}`;
/** 额度告警只发一次的 SETNX 守卫键 */
export const alertKey = (orgId: number, period = periodOf()) => `a7:ai:alert:${orgId}:${period}`;

const COST_KEY_TTL_SEC = 45 * 86400;

/** 剥离推理模型(DeepSeek-R1 / Qwen3 等)可能输出的 <think>...</think> 及未闭合尾部,防推理链泄露或破坏 JSON 提取 */
export function stripReasoningTraces(text: string): string {
  if (!text || !/<think>/i.test(text)) return text;
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/i, '')
    .trim();
}

/**
 * over_policy → 超额时被关闭的能力(契约枚举 disable_qa / pause_all / record_only):
 * - disable_qa:关答疑**与生成课件**,保课堂伴学/预批/诊断(默认)
 * - pause_all:封全部五能力
 * - record_only:全放行,仅记账(不拦截)
 *
 * [2026-08-22 audit-fix-server · S1] `disable_qa` 是 schema 默认值(ai_quotas.over_policy),
 * 原先只封 qa —— 机构月额度用尽后,默认策略下教师仍能提交 20 页任务逐页按张计费,
 * 且 retry 端点可反复触发。生成课件是全仓单价最高的能力,必须随答疑一起默认关闭。
 */
const OVER_POLICY_BLOCKS: Record<string, AiFeature[]> = {
  disable_qa: ['qa', 'courseware', 'lecture'],
  pause_all: ['qa', 'class_companion', 'diagnosis', 'pre_grading', 'courseware', 'lecture'],
  record_only: [],
};

/**
 * [2026-08-22 audit-fix-server · P1-5] 上游不回 usage 时的**每张固定** token 记账口径。
 * 原先兜底成 `tokensIn = 提示词字符数`:风格模板 1.5KB + body + imagePrompt 轻松到 8000,
 * 于是「回 usage」与「不回 usage」两条路径的成本能差好几倍,额度熔断因此不可信。
 * 生图的成本与提示词长度基本无关,取一张 1536×1024 中等质量图的典型 image-output token
 * 数作为固定值;与 pricing.perImage 的按张下限叠加,两条路径记出的账基本一致。
 */
const IMAGE_FALLBACK_USAGE: Usage = { tokensIn: 0, tokensOut: 1568 };

/** 额度/计量共用的最小请求形状(chat 与 image 请求都满足) */
type MeteredRequest = Pick<LlmChatRequest, 'feature' | 'orgId' | 'trace'>;

/**
 * LlmGateway 实现(设计文档 §8.1):
 * 额度预检(Redis 当月成本 × ai_quotas.over_policy)→ 路由表 resolve →
 * 供应商调用(失败走 fallback)→ 计量落账:写 ai_calls(全归因)+
 * INCRBYFLOAT org 当月成本;达 alert_threshold 写一条 audit_logs(每 org 每月一次)。
 * 所有 LLM 调用必须经本网关(宪法 §4),业务模块不见任何供应商 SDK。
 */
@Injectable()
export class LlmGatewayService implements LlmGateway, OnModuleInit {
  private readonly logger = new Logger('LlmGateway');
  private readonly providers = new Map<string, LlmProvider>();
  /** 生图供应商注册表(与 chat 供应商分表:接口不同,路由表 provider 名也不同) */
  private readonly imageProviders = new Map<string, ImageProvider>();
  /** 语音合成供应商注册表(第三张表,2026-09-29 M0-3) */
  private readonly speechProviders = new Map<string, SpeechProvider>();
  /** 全局并发闸:同时在飞的 LLM 调用数(跨四能力的兜底,默认 8,运行态可调) */
  private readonly sem = new Semaphore(DEFAULT_CONCURRENCY);

  constructor(
    private readonly prisma: PrismaService,
    private readonly routes: RouteTableService,
    private readonly audit: AuditService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** 启动时按运行态配置初始化并发上限(PUT /admin/ai/config 后再经 setConcurrency 刷新) */
  async onModuleInit(): Promise<void> {
    const raw = await this.redis.get(PROVIDER_CONFIG_KEY).catch(() => null);
    if (raw) {
      try {
        const n = Number((JSON.parse(raw) as { concurrency?: number }).concurrency);
        if (n > 0) this.sem.setMax(n);
      } catch {
        // 损坏内容 → 保持默认上限
      }
    }
  }

  /** PUT /admin/ai/config 改并发上限时同步刷新闸门 */
  setConcurrency(max: number): void {
    this.sem.setMax(max);
  }

  /** 当前并发上限(可观测/测试用) */
  concurrencyMax(): number {
    return this.sem.getMax();
  }

  /** AiModule 装配时注册供应商适配器 */
  register(provider: LlmProvider): void {
    this.providers.set(provider.name, provider);
  }

  /** AiModule 装配时注册生图供应商适配器 */
  registerImage(provider: ImageProvider): void {
    this.imageProviders.set(provider.name, provider);
  }

  /** AiModule 装配时注册语音合成供应商适配器 */
  registerSpeech(provider: SpeechProvider): void {
    this.speechProviders.set(provider.name, provider);
  }

  providerOf(name: string): LlmProvider | ImageProvider | SpeechProvider | undefined {
    return this.providers.get(name) ?? this.imageProviders.get(name) ?? this.speechProviders.get(name);
  }

  chat(req: LlmChatRequest): AsyncIterable<Chunk> {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    return (async function* () {
      // 全局并发闸:占名额。generator 的 finally 在迭代完成/提前 return/抛错时均触发 → 必释放。
      await self.sem.acquire();
      try {
        const quota = await self.quotaOf();
        await self.enforceQuota(req, quota);
        const route = req.route ?? (await self.routes.resolve(req.feature));
        const startedAt = Date.now();

        // 主路由 → fallback(各供应商首块输出前的失败可切换)
        let active = { provider: route.provider, model: route.model };
        let stream: AsyncIterable<Chunk>;
        try {
          stream = self.mustProvider(active.provider).chat({ model: active.model, messages: req.messages, feature: req.feature, options: req.options });
          stream = await self.primeStream(stream);
        } catch (e) {
          if (!route.fallback) {
            await self.meter(req, active, { tokensIn: 0, tokensOut: 0 }, startedAt, 'error');
            throw e;
          }
          self.logger.warn(`feature=${req.feature} 主路由 ${active.provider}/${active.model} 失败,切换 fallback:${(e as Error).message}`);
          active = { provider: route.fallback.provider, model: route.fallback.model };
          try {
            stream = self.mustProvider(active.provider).chat({ model: active.model, messages: req.messages, feature: req.feature, options: req.options });
            stream = await self.primeStream(stream);
          } catch (e2) {
            await self.meter(req, active, { tokensIn: 0, tokensOut: 0 }, startedAt, 'error');
            throw e2;
          }
        }

        let usage: Usage = { tokensIn: 0, tokensOut: 0 };
        let outChars = 0;
        try {
          for await (const chunk of stream) {
            if (chunk.usage) usage = chunk.usage;
            outChars += chunk.delta.length;
            yield chunk;
          }
        } catch (e) {
          await self.meter(req, active, usage, startedAt, 'error');
          throw e;
        }
        if (!usage.tokensIn && !usage.tokensOut) {
          // 供应商没回 usage 的兜底估算(按字符数)
          usage = { tokensIn: messagesEstTokens(req.messages), tokensOut: outChars };
        }
        await self.meter(req, active, usage, startedAt, 'ok', quota);
      } finally {
        self.sem.release();
      }
    })();
  }

  /** 非流式便捷封装:聚合全文并剥离 <think> 思考块(答疑/预批/大纲/剧本能力共用) */
  async complete(req: Omit<LlmChatRequest, 'stream'>): Promise<string> {
    let text = '';
    for await (const chunk of this.chat({ ...req, stream: false })) text += chunk.delta;
    return stripReasoningTraces(text);
  }

  /**
   * 生图(AI 生成课件逐页出图):与 chat 完全同构的护栏链 ——
   * 额度预检(courseware 已进 pause_all 封禁面)→ 路由 resolve → 全局并发闸(与 chat 共享一把)
   * → 供应商调用(主路由失败走 fallback)→ 计量落账 ai_calls(feature=courseware)。
   * tokens 取上游响应 usage,缺失则按**每张固定 token 数**兜底(IMAGE_FALLBACK_USAGE,
   * 不再按提示词字符数瞎估);费用 = max(pricing.perImage, token 估算),见 meter()。
   *
   * [2026-08-22 audit-fix-server · P0-1] 真实生图条目的 fallback 已置 null,
   * 上游失败不再静默降级成 mock 占位图 —— 错误原样抛给 courseware 业务层置该页 failed。
   */
  async image(req: LlmImageRequest): Promise<ImageResult> {
    const metered: MeteredRequest = {
      feature: req.feature,
      orgId: req.orgId,
      trace: req.trace ?? (req.userId != null ? { userId: req.userId } : undefined),
    };
    await this.sem.acquire();
    try {
      const quota = await this.quotaOf();
      await this.enforceQuota(metered, quota);
      const route = await this.routes.resolve(req.feature);
      const startedAt = Date.now();

      let active = { provider: route.provider, model: route.model };
      let result: ImageResult;
      try {
        result = await this.mustImageProvider(active.provider).generate({ prompt: req.prompt, feature: req.feature });
      } catch (e) {
        if (!route.fallback) {
          await this.meter(metered, active, { tokensIn: 0, tokensOut: 0 }, startedAt, 'error', null, 0);
          throw e;
        }
        this.logger.warn(`feature=${req.feature} 主路由 ${active.provider}/${active.model} 生图失败,切换 fallback:${(e as Error).message}`);
        active = { provider: route.fallback.provider, model: route.fallback.model };
        try {
          result = await this.mustImageProvider(active.provider).generate({ prompt: req.prompt, feature: req.feature });
        } catch (e2) {
          await this.meter(metered, active, { tokensIn: 0, tokensOut: 0 }, startedAt, 'error', null, 0);
          throw e2;
        }
      }
      const usage = result.usage ?? IMAGE_FALLBACK_USAGE;
      await this.meter(metered, active, usage, startedAt, 'ok', quota, 1);
      return result;
    } finally {
      this.sem.release();
    }
  }

  /**
   * [2026-09-29 M0-3] 语音合成(讲题 / 讲课旁白):与 image() 同构的护栏链 ——
   * 额度预检(按调用方 feature 判封禁)→ 路由(req.route ?? resolveSpeech)→ 全局并发闸(与 chat / image 共享)
   * → 供应商调用(有 fallback 才切换;默认条目 fallback=null)→ 计量落账 ai_calls。
   * 记账口径:tokensIn = 计费字符数(SpeechResult.chars),tokensOut = 0;pricing.inPer1k 即「元 / 千字符」。
   */
  async speech(req: LlmSpeechRequest): Promise<SpeechResult> {
    const metered: MeteredRequest = {
      feature: req.feature,
      orgId: req.orgId,
      trace: req.trace ?? (req.userId != null ? { userId: req.userId } : undefined),
    };
    const call = { text: req.text, voice: req.voice, speed: req.speed, feature: req.feature };
    await this.sem.acquire();
    try {
      const quota = await this.quotaOf();
      await this.enforceQuota(metered, quota);
      const route = req.route ?? (await this.routes.resolveSpeech());
      const startedAt = Date.now();

      let active = { provider: route.provider, model: route.model };
      let result: SpeechResult;
      try {
        result = await this.mustSpeechProvider(active.provider).synthesize({ model: active.model, ...call });
      } catch (e) {
        if (!route.fallback) {
          await this.meter(metered, active, { tokensIn: 0, tokensOut: 0 }, startedAt, 'error');
          throw e;
        }
        this.logger.warn(`feature=${req.feature} 主路由 ${active.provider}/${active.model} 语音合成失败,切换 fallback:${(e as Error).message}`);
        active = { provider: route.fallback.provider, model: route.fallback.model };
        try {
          result = await this.mustSpeechProvider(active.provider).synthesize({ model: active.model, ...call });
        } catch (e2) {
          await this.meter(metered, active, { tokensIn: 0, tokensOut: 0 }, startedAt, 'error');
          throw e2;
        }
      }
      await this.meter(metered, active, { tokensIn: result.chars, tokensOut: 0 }, startedAt, 'ok', quota);
      return result;
    } finally {
      this.sem.release();
    }
  }

  // ---------------- 额度护栏 ----------------

  private async quotaOf(): Promise<{ monthlyLimit: number; alertThreshold: number; overPolicy: string } | null> {
    // 经 PrismaService(租户注入)读当月配额;未落当月行时自动沿用最近一个历史月份配额,均无则不限额
    const row = await this.prisma.client.aiQuota.findFirst({
      where: { period: { lte: periodOf() } },
      orderBy: { period: 'desc' },
    });
    if (!row) return null;
    return {
      monthlyLimit: Number(row.monthlyLimit),
      alertThreshold: row.alertThreshold,
      overPolicy: row.overPolicy,
    };
  }

  private async enforceQuota(
    req: MeteredRequest,
    quota: { monthlyLimit: number; overPolicy: string } | null,
  ): Promise<void> {
    if (!quota || quota.monthlyLimit <= 0) return;
    const key = costKey(req.orgId);
    const rawUsed = await this.redis.get(key);
    let used: number;
    if (rawUsed === null) {
      // Redis 重启/冷启动回补:从 ai_calls 汇总当月累计成本并以 NX 写回缓存
      const agg = await this.prisma.client.aiCall.aggregate({
        where: { createdAt: { gte: utcMonthStart() } },
        _sum: { cost: true },
      });
      used = round4(Number(agg._sum.cost ?? 0));
      await this.redis.set(key, String(used), 'EX', COST_KEY_TTL_SEC, 'NX').catch(() => undefined);
    } else {
      used = Number(rawUsed);
    }
    if (used < quota.monthlyLimit) return;
    // 三种合法策略均已直接命中(DTO 已校验枚举);未知值不再兜底 disable_qa,按 record_only 放行
    const blocked = OVER_POLICY_BLOCKS[quota.overPolicy] ?? [];
    if (blocked.includes(req.feature)) {
      throw new BizException(
        ERR_AI_QUOTA_EXCEEDED,
        '本月 AI 额度已用完,该功能暂时关闭,请联系机构管理员',
        { feature: req.feature, overPolicy: quota.overPolicy },
        HttpStatus.CONFLICT,
      );
    }
  }

  // ---------------- 计量落账 ----------------

  /**
   * @param images [2026-08-22 audit-fix-server · P1-5] 本次调用产出的图片张数(chat 恒为 0)。
   *               有 pricing.perImage 时费用取 `max(按张单价 × 张数, token 估算)` ——
   *               上游少报或不报 usage 也不会把最贵的能力记成几分钱。
   */
  private async meter(
    req: MeteredRequest,
    active: { provider: string; model: string },
    usage: Usage,
    startedAt: number,
    status: 'ok' | 'error',
    quota?: { monthlyLimit: number; alertThreshold: number } | null,
    images = 0,
  ): Promise<void> {
    let pricingModel = active.model;
    if (active.model === ENV_MODEL) {
      if (active.provider === 'openai_compatible') {
        const openai = this.providers.get('openai_compatible') as OpenAiCompatibleProvider | undefined;
        const conf = await openai?.resolveConfig().catch(() => null);
        if (conf?.model) pricingModel = conf.model;
      } else if (active.provider === 'qwen') {
        const qwen = this.providers.get('qwen') as QwenProvider | undefined;
        if (qwen) pricingModel = qwen.resolveModel(active.model);
      }
    }
    const pricing = await this.routes.pricingOf(pricingModel);
    const byToken = (usage.tokensIn / 1000) * pricing.inPer1k + (usage.tokensOut / 1000) * pricing.outPer1k;
    const byImage = images > 0 && pricing.perImage != null ? pricing.perImage * images : 0;
    const cost = round4(Math.max(byToken, byImage));
    const trace = req.trace ?? {};
    try {
      // org_id 由 PrismaService 租户注入自动填充(QA=请求上下文;预批 worker=runAsUser;
      // 类型上 orgId 必填而运行时由扩展注入 → as never,与 A5 gradingRecord 同口径)
      await this.prisma.client.aiCall.create({
        data: {
          feature: req.feature,
          userId: trace.userId != null ? BigInt(trace.userId) : null,
          sessionId: trace.sessionId != null ? BigInt(trace.sessionId) : null,
          courseId: trace.courseId != null ? BigInt(trace.courseId) : null,
          lessonId: trace.lessonId != null ? BigInt(trace.lessonId) : null,
          provider: active.provider,
          model: active.model,
          tokensIn: usage.tokensIn,
          tokensOut: usage.tokensOut,
          cost,
          latencyMs: Date.now() - startedAt,
          status,
        } as never,
      });
      if (cost > 0) {
        const cKey = costKey(req.orgId);
        const execRes = await this.redis
          .multi()
          .incrbyfloat(cKey, cost)
          .expire(cKey, COST_KEY_TTL_SEC)
          .exec();
        const total = Number(execRes?.[0]?.[1] ?? 0);
        if (quota && quota.monthlyLimit > 0 && total >= (quota.monthlyLimit * quota.alertThreshold) / 100) {
          await this.alertOnce(req, total, quota);
        }
      }
    } catch (e) {
      // 计量失败只记日志,不影响业务回复(与 AuditService 同口径)
      this.logger.error(`ai_calls 计量写入失败 feature=${req.feature}: ${(e as Error).message}`);
    }
  }

  /** 达 alert_threshold:audit_logs 顶替系统通知(任务卡),每 org 每月只发一次 */
  private async alertOnce(
    req: MeteredRequest,
    total: number,
    quota: { monthlyLimit: number; alertThreshold: number },
  ): Promise<void> {
    const first = await this.redis.set(alertKey(req.orgId), '1', 'EX', 40 * 86400, 'NX');
    if (first !== 'OK') return;
    await this.audit.log({
      actorId: req.trace?.userId ?? 0,
      orgId: req.orgId,
      action: 'ai.quota.alert',
      targetType: 'ai_quota',
      detail: {
        period: periodOf(),
        usedCost: round4(total),
        monthlyLimit: quota.monthlyLimit,
        alertThreshold: quota.alertThreshold,
      },
    });
  }

  private mustProvider(name: string): LlmProvider {
    const p = this.providers.get(name);
    if (!p) throw new Error(`未注册的 LLM 供应商:${name}`);
    return p;
  }

  private mustImageProvider(name: string): ImageProvider {
    const p = this.imageProviders.get(name);
    if (!p) throw new Error(`未注册的生图供应商:${name}`);
    return p;
  }

  private mustSpeechProvider(name: string): SpeechProvider {
    const p = this.speechProviders.get(name);
    if (!p) throw new Error(`未注册的语音合成供应商:${name}`);
    return p;
  }

  /**
   * 预取第一块:把"建连即失败"(如未配 key、网络拒绝)在 fallback 决策点暴露出来,
   * 其后再以原顺序回放。
   */
  private async primeStream(stream: AsyncIterable<Chunk>): Promise<AsyncIterable<Chunk>> {
    const it = stream[Symbol.asyncIterator]();
    let first: IteratorResult<Chunk>;
    try {
      first = await it.next();
    } catch (e) {
      await it.return?.().catch(() => undefined);
      throw e;
    }
    return (async function* () {
      let completed = Boolean(first.done);
      try {
        if (!first.done) yield first.value;
        while (!completed) {
          const n = await it.next();
          if (n.done) {
            completed = true;
            return;
          }
          yield n.value;
        }
      } finally {
        if (!completed) {
          await it.return?.().catch(() => undefined);
        }
      }
    })();
  }
}
