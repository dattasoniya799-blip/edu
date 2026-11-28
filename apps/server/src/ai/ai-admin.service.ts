import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import type {
  AiFeature,
  AiFeatureMode,
  AiFeatureRoutesDto,
  AiProviderConfigDto,
  AiProviderConfigInput,
  AiTestResultDto,
} from '@jingyun/contracts';
import { AuditService } from '../audit/audit.service';
import type { JwtUser } from '../auth/auth.service';
import { REDIS } from '../redis/redis.module';
import { BizException, ERR_AI_IMAGE_KEY_MISSING } from './ai.codes';
import { loadAiConfigJson } from './config-loader';
import { LlmGatewayService } from './llm/llm-gateway.service';
import { ArkImageProvider } from './llm/providers/ark-image.provider';
import { OpenAiCompatibleImageProvider } from './llm/providers/openai-compatible-image.provider';
import {
  DEFAULT_CONCURRENCY,
  OpenAiCompatibleProvider,
  PROVIDER_CONFIG_KEY,
} from './llm/providers/openai-compatible.provider';
import { imageRealEntry, imageRealProvider, ROUTES_OVERRIDE_KEY, RouteTableService } from './llm/route-table.service';
import type { RouteEntry, RouteTable } from './llm/types';

const FEATURES: AiFeature[] = ['qa', 'pre_grading', 'class_companion', 'diagnosis', 'courseware', 'lecture'];
const REAL_PROVIDER = 'openai_compatible';

/** apiKey 脱敏:前缀 + **** + 后 4 位(绝不回明文);过短的整体打码 */
function maskApiKey(key: string): string {
  if (!key) return '';
  if (key.length <= 8) return '****';
  return `${key.slice(0, 3)}****${key.slice(-4)}`;
}

function isPrivateOrLoopbackHost(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === '0.0.0.0'
  ) {
    return true;
  }
  if (
    host === '::1' ||
    host === '::' ||
    /^(fe80|fc|fd)/i.test(host) ||
    host.startsWith('::ffff:')
  ) {
    return true;
  }
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (m) {
    const [a, b, c, d] = m.slice(1).map(Number);
    if ([a, b, c, d].some((n) => n > 255)) return true;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

/** 校验 AI 接口 baseUrl 合法性与生产环境 SSRF 防护 */
export function assertSafeAiBaseUrl(rawUrl: string, nodeEnv = process.env.NODE_ENV): URL {
  let u: URL;
  try {
    u = new URL(rawUrl.trim());
  } catch {
    throw new BadRequestException('baseUrl 必须为合法的 HTTP(S) URL');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    throw new BadRequestException('baseUrl 仅支持 http 或 https 协议');
  }
  if (nodeEnv === 'production') {
    if (u.protocol !== 'https:') {
      throw new BadRequestException('生产环境 AI 接口 baseUrl 必须使用 https 协议');
    }
    if (isPrivateOrLoopbackHost(u.hostname)) {
      throw new BadRequestException('生产环境禁止将 AI 接口 baseUrl 指向本机、内网或链路本地地址');
    }
  }
  return u;
}

/**
 * AI 接口管理(admin)运行态服务(全局一把,a7:ai:provider / a7:ai:routes 不带 org 前缀):
 * - provider 配置读写(key 脱敏读、留空保留写)、并发闸刷新;
 * - 逐功能真假路由读写(文本 real=openai_compatible;生图 real=env IMAGE_PROVIDER 选中的那家;mock=默认 mock 模型);
 * - 连通性测试(直连 openai_compatible provider,绕开路由/额度;feature=courseware 时打生图供应商)。
 * 写操作记 audit_logs(actor/org 为 admin 本人)。
 */
@Injectable()
export class AiAdminService {
  /** 默认路由表(取各 feature 的标准 mock 模型,不受当前 Redis 覆盖影响) */
  private readonly defaults = loadAiConfigJson<RouteTable>('ai-routes.default.json');

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly cfg: ConfigService,
    private readonly routes: RouteTableService,
    private readonly gateway: LlmGatewayService,
    private readonly provider: OpenAiCompatibleProvider,
    private readonly imageProvider: OpenAiCompatibleImageProvider,
    private readonly arkImageProvider: ArkImageProvider,
    private readonly audit: AuditService,
  ) {}

  // ---------------- provider 配置 ----------------

  async getConfig(): Promise<AiProviderConfigDto> {
    const raw = await this.redis.get(PROVIDER_CONFIG_KEY).catch(() => null);
    if (raw) {
      try {
        const j = JSON.parse(raw) as Partial<AiProviderConfigInput & { apiKey: string }>;
        const concurrency = Number(j.concurrency);
        return {
          baseUrl: j.baseUrl || this.envBaseUrl(),
          model: j.model || this.envModel(),
          apiKeyMasked: maskApiKey(typeof j.apiKey === 'string' ? j.apiKey : ''),
          concurrency: concurrency > 0 ? Math.floor(concurrency) : DEFAULT_CONCURRENCY,
          source: 'runtime',
        };
      } catch {
        // 损坏内容 → 回落 env 口径
      }
    }
    return {
      baseUrl: this.envBaseUrl(),
      model: this.envModel(),
      apiKeyMasked: maskApiKey(this.envKey()),
      concurrency: DEFAULT_CONCURRENCY,
      source: 'env',
    };
  }

  async putConfig(user: JwtUser, dto: AiProviderConfigInput, ip?: string): Promise<null> {
    const nextUrl = assertSafeAiBaseUrl(dto.baseUrl);
    // apiKey 留空/缺省 → 仅当新旧 baseUrl 同 host 时保留现有 key,防换指向第三方主机时把旧 key 盗发出去
    const provided = typeof dto.apiKey === 'string' ? dto.apiKey.trim() : '';
    let apiKey = '';
    if (provided !== '') {
      apiKey = provided;
    } else {
      const prevBase = await this.currentBaseUrl();
      let prevHost = '';
      try {
        prevHost = new URL(prevBase).host.toLowerCase();
      } catch {
        prevHost = '';
      }
      apiKey = prevHost && prevHost === nextUrl.host.toLowerCase() ? await this.currentApiKey() : '';
    }
    const concurrency = Number(dto.concurrency) > 0 ? Math.floor(Number(dto.concurrency)) : DEFAULT_CONCURRENCY;
    const baseUrl = dto.baseUrl.trim();
    const config = { baseUrl, model: dto.model, apiKey, concurrency };
    await this.redis.set(PROVIDER_CONFIG_KEY, JSON.stringify(config));
    this.gateway.setConcurrency(concurrency);
    await this.audit.log({
      actorId: user.uid,
      orgId: user.orgId,
      action: 'admin.ai_config.update',
      targetType: 'ai_provider',
      detail: { baseUrl, model: dto.model, concurrency, apiKeyChanged: provided !== '' || apiKey === '' },
      ip,
    });
    return null;
  }

  /** 现有 baseUrl:运行态 a7:ai:provider 优先,否则 env */
  private async currentBaseUrl(): Promise<string> {
    const raw = await this.redis.get(PROVIDER_CONFIG_KEY).catch(() => null);
    if (raw) {
      try {
        const b = (JSON.parse(raw) as { baseUrl?: unknown }).baseUrl;
        if (typeof b === 'string' && b.trim()) return b.trim();
      } catch {
        // ignore
      }
    }
    return this.envBaseUrl();
  }

  /** 现有 key:运行态 a7:ai:provider 优先,否则 env(不读则回空) */
  private async currentApiKey(): Promise<string> {
    const raw = await this.redis.get(PROVIDER_CONFIG_KEY).catch(() => null);
    if (raw) {
      try {
        const k = (JSON.parse(raw) as { apiKey?: unknown }).apiKey;
        if (typeof k === 'string' && k) return k;
      } catch {
        // ignore
      }
    }
    return this.envKey();
  }

  // ---------------- 逐功能真假路由 ----------------

  async getRoutes(): Promise<AiFeatureRoutesDto> {
    const table = await this.routes.table();
    const modeOf = (f: AiFeature): AiFeatureMode =>
      table.routes[f]?.provider === this.realProviderOf(f) ? 'real' : 'mock';
    return {
      qa: modeOf('qa'),
      pre_grading: modeOf('pre_grading'),
      class_companion: modeOf('class_companion'),
      diagnosis: modeOf('diagnosis'),
      courseware: modeOf('courseware'),
      lecture: modeOf('lecture'),
    };
  }

  async putRoutes(user: JwtUser, dto: Omit<AiFeatureRoutesDto, 'lecture'> & { lecture?: AiFeatureMode }, ip?: string): Promise<null> {
    // [2026-08-22 audit-fix-server · P1-11] 生图是独立 key:切真实前先确认 IMAGE_API_KEY 有值,
    // 否则教师一发起就逐页失败(P0-1 后不再静默降级 mock),而管理员在这一步毫无提示。
    if (dto.courseware === 'real' && !this.envImageKey()) {
      throw new BizException(
        ERR_AI_IMAGE_KEY_MISSING,
        '未配置生图 API Key(IMAGE_API_KEY),无法把「课件生成」切到真实供应商',
        { feature: 'courseware', envVar: 'IMAGE_API_KEY' },
      );
    }
    const currentModes = dto.lecture === undefined ? await this.getRoutes() : null;
    const routes: Record<string, RouteEntry> = {};
    for (const f of FEATURES) {
      const mode: AiFeatureMode =
        f === 'lecture' ? (dto.lecture ?? currentModes?.lecture ?? 'mock') : dto[f];
      routes[f] = this.entryFor(f, mode);
    }
    // 保留现有 pricing 覆盖(若有);仅改 routes
    const existing = await this.redis.get(ROUTES_OVERRIDE_KEY).catch(() => null);
    let pricing: RouteTable['pricing'] | undefined;
    if (existing) {
      try {
        pricing = (JSON.parse(existing) as Partial<RouteTable>).pricing;
      } catch {
        // ignore
      }
    }
    const payload = pricing ? { routes, pricing } : { routes };
    await this.redis.set(ROUTES_OVERRIDE_KEY, JSON.stringify(payload));
    await this.audit.log({
      actorId: user.uid,
      orgId: user.orgId,
      action: 'admin.ai_routes.update',
      targetType: 'ai_routes',
      detail: { ...dto },
      ip,
    });
    return null;
  }

  /**
   * real → 真实供应商 + fallback 回该 feature 的 mock;mock → 默认 mock 条目。
   * courseware 走生图供应商(model 取 IMAGE_MODEL 真实名,见 imageRealEntry);
   * 四个文本能力照旧 openai_compatible + model=env。
   */
  private entryFor(feature: AiFeature, mode: AiFeatureMode): RouteEntry {
    const def = this.defaults.routes[feature];
    const mockProvider = this.mockProviderOf(feature);
    const mockModel = this.mockModelOf(feature);
    if (mode === 'real') {
      return feature === 'courseware'
        ? imageRealEntry(this.cfg)
        : { provider: REAL_PROVIDER, model: 'env', fallback: { provider: 'mock', model: mockModel } };
    }
    return { provider: mockProvider, model: mockModel, fallback: def?.fallback ?? null };
  }

  /**
   * 该 feature 的真实供应商名(生图能力与文本能力不同)。
   * [2026-09-17 ark-image] 生图那家由 env IMAGE_PROVIDER 决定;换供应商后旧的 Redis 覆盖条目
   * 会被判成 mock(provider 名对不上),管理端再切一次 real 即写入新条目 —— 这是期望行为,不做静默迁移。
   */
  private realProviderOf(feature: AiFeature): string {
    return feature === 'courseware' ? imageRealProvider(this.cfg) : REAL_PROVIDER;
  }

  /** 该 feature 的 mock 供应商名(生图能力为 mock_image) */
  private mockProviderOf(feature: AiFeature): string {
    return feature === 'courseware' ? 'mock_image' : 'mock';
  }

  /** 该 feature 的标准 mock 模型(默认表 provider 恒为 mock/mock_image,故取其 model) */
  private mockModelOf(feature: AiFeature): string {
    const def = this.defaults.routes[feature];
    if (def?.provider === this.mockProviderOf(feature)) return def.model;
    return def?.fallback?.model ?? (feature === 'courseware' ? 'mock-image-v1' : 'mock-chat-mini');
  }

  // ---------------- 连通性测试 ----------------

  /**
   * [2026-08-22 audit-fix-server · P1-11] 按 feature 分流:入参此前被整个忽略,
   * 恒测文本供应商 —— 管理员切了「课件生成」再点测试,验的其实是 LLM_API_KEY。
   * courseware → 生图 provider 的最小探活(GET /models,不出图);其余四个文本能力照旧。
   * 两条路径都永不抛错,一律返回结构化 {ok,error}(controller 不该因此 500)。
   */
  async test(feature?: string): Promise<AiTestResultDto> {
    if (feature === 'courseware') {
      // 探活打到 env 选中的那家生图供应商(IMAGE_PROVIDER),与 putRoutes 写入的 real 条目一致
      return imageRealProvider(this.cfg) === 'ark_image'
        ? this.arkImageProvider.testConnection()
        : this.imageProvider.testConnection();
    }
    // 直接用配置好的 openai_compatible provider 打一发极小 prompt(绕开路由/额度);永不抛 500
    return this.provider.testConnection();
  }

  // ---------------- env 兜底 ----------------

  private envBaseUrl(): string {
    return this.cfg.get<string>('LLM_BASE_URL', 'https://api.openai.com/v1');
  }

  private envModel(): string {
    return this.cfg.get<string>('LLM_MODEL', '');
  }

  private envKey(): string {
    return this.cfg.get<string>('LLM_API_KEY', '');
  }

  /** 生图 key(与文本 key 完全独立;只判空,绝不回显) */
  private envImageKey(): string {
    return (this.cfg.get<string>('IMAGE_API_KEY', '') ?? '').trim();
  }
}
