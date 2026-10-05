import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import type { AiFeature } from '@jingyun/contracts';
import { REDIS } from '../../redis/redis.module';
import { loadAiConfigJson } from '../config-loader';
import type { Pricing, RouteEntry, RouteTable } from './types';

/** 路由表热更新 Redis 键(a7: 前缀纪律;值为 RouteTable 的部分覆盖 JSON) */
export const ROUTES_OVERRIDE_KEY = 'a7:ai:routes';

/** 真实供应商标识(与 ai-admin.service 口径一致) */
const REAL_PROVIDER = 'openai_compatible';
/**
 * env 配了 LLM_API_KEY 时**默认**走真实供应商的功能。2026-09-02 走查 C-3 起只剩 qa:
 * 预批 / 伴学 / 诊断已于 2026-08-31 下线,若仍随 key 自动切 real,管理端会显示它们「真实」可切,
 * 重启功能时也会直接烧真钱。下线功能保持 mock 基线,重启时由管理端 PUT /admin/ai/routes 显式切 real。
 */
const REAL_DEFAULT_FEATURES: AiFeature[] = ['qa'];

/**
 * [2026-08-22 courseware] 生图是独立供应商与独立 key:文本 key(LLM_API_KEY)配了不代表能出图,
 * 故 courseware 的「默认走真实」由 IMAGE_API_KEY 单独决定(与四个文本能力互不牵连)。
 *
 * [2026-09-17 ark-image] 真实生图供应商有两家,由 env `IMAGE_PROVIDER` 选择(缺省仍是 OpenAI 形状):
 *   openai_compatible_image → gpt-image 系(OpenAI / 中转),ark_image → 火山方舟 Seedream。
 * 两家共用同一组 `IMAGE_*` 变量(与 LLM_* 一样:一组变量、base URL 决定厂商),各自的默认模型名不同。
 */
export const IMAGE_REAL_PROVIDERS = ['openai_compatible_image', 'ark_image'] as const;
export type ImageRealProvider = (typeof IMAGE_REAL_PROVIDERS)[number];
const DEFAULT_IMAGE_REAL_PROVIDER: ImageRealProvider = 'openai_compatible_image';
/** IMAGE_MODEL 未配置时各家的生图模型名(与 provider 内部默认一致,亦是 pricing 表键) */
export const DEFAULT_IMAGE_MODELS: Record<ImageRealProvider, string> = {
  openai_compatible_image: 'gpt-image-2',
  ark_image: 'doubao-seedream-5-0-260128',
};

/** 当前 env 选中的真实生图供应商;非法值回落 openai_compatible_image(管理端「测试连接」会暴露配置问题) */
export function imageRealProvider(cfg: ConfigService): ImageRealProvider {
  const raw = (cfg.get<string>('IMAGE_PROVIDER', '') ?? '').trim();
  return (IMAGE_REAL_PROVIDERS as readonly string[]).includes(raw) ? (raw as ImageRealProvider) : DEFAULT_IMAGE_REAL_PROVIDER;
}

/**
 * courseware=real 的路由条目。与文本能力的 `model:'env'` 不同,这里把**真实模型名**写进条目:
 * 生图 provider 的模型来自 env(接口不收 model 参数),把模型名落进路由表能让
 * ai_calls.model 与 pricing 表(gpt-image-2 / doubao-seedream 单价)对得上,而不是全部落 pricing.default。
 *
 * [2026-08-22 audit-fix-server · P0-1] **fallback 恒为 null**。文本能力回退 mock 时人
 * 一眼看得出是假数据;生图回退 mock 拿到的是一张「合法但全白」的 1×1 PNG,前端 <img>
 * 正常渲染、计量按 mock 单价记账,教师会被告知「N 页已生成完成并存入资源库」而拿到一套
 * 空白课件。真实生图失败必须老实变成 failed 页(业务层本来就有 retry 出口)。
 */
export function imageRealEntry(cfg: ConfigService): RouteEntry {
  const provider = imageRealProvider(cfg);
  const defaultModel = DEFAULT_IMAGE_MODELS[provider];
  return {
    provider,
    model: cfg.get<string>('IMAGE_MODEL', defaultModel) || defaultModel,
    fallback: null,
  };
}

/**
 * [2026-09-29 M0-3] 语音合成(TTS)的路由。TTS 不是独立的 AiFeature(契约枚举,改它要走契约变更),
 * 计量仍记在调用方的 feature 上;路由按 key 是否配置二选一,**不回退 mock**(与生图同理:静音 mp3
 * 能正常播放、时间轴也排得出来,真实失败若静默降级,老师会拿到一段没声音的讲解)。
 * 目前主线没有任何业务调用 speech(),M1 讲题接入时再按 feature 细分。
 */
export const MOCK_SPEECH_ROUTE: RouteEntry = { provider: 'mock_speech', model: 'mock-tts-v1', fallback: null };

export function speechRealEntry(cfg: ConfigService): RouteEntry {
  const model = (cfg.get<string>('TTS_MODEL', '') ?? '').trim() || 'cosyvoice-v3-flash';
  return { provider: 'bailian_cosyvoice', model, fallback: null };
}

/**
 * 路由表(任务卡 A7 选型:config 文件保存默认值 + Redis 覆盖实现热更新):
 * - 默认值:src/ai/config/ai-routes.default.json(feature → provider/model/fallback + 单价表);
 * - 热更新:向 Redis SET a7:ai:routes 写同形状的**部分**JSON(routes/pricing 均可只给改动项),
 *   每次 resolve 时读取合并 —— 切路由不重启即生效(验收项),DEL 该键即回滚默认;
 * - 单价表 pricing 以 model 为键,缺省落 default —— 计费 = tokens/1000 × 单价,可手算。
 */
@Injectable()
export class RouteTableService {
  /** mock 基线默认表(ai-routes.default.json,四功能 provider 恒为 mock) */
  private readonly mockDefaults: RouteTable;

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly cfg: ConfigService,
  ) {
    this.mockDefaults = loadAiConfigJson<RouteTable>('ai-routes.default.json');
  }

  /**
   * 生效默认表:env 配了真实 LLM key(LLM_API_KEY)时,REAL_DEFAULT_FEATURES(当前仅 qa)默认走真实供应商
   * (openai_compatible,model=env,fallback 回各自 mock);其余功能与未配 key 时一样回 mock 基线。
   * 这样真实 AI 不再依赖 Redis 那份易失的运行态覆盖(Redis flush/重启后也不会静默退回 mock)。
   * 懒读 cfg(每次 resolve 时判定),与 OpenAiCompatibleProvider.envKey() 同口径 —— e2e 隔离
   * (E2E_LLM_ISOLATION=1 在每用例前置 LLM_API_KEY='')照旧落 mock,不破坏 a6/a7 既有断言。
   * Redis a7:ai:routes 覆盖仍优先(admin「真实↔mock」开关可逐功能强制覆盖此默认)。
   */
  private effectiveDefaults(): RouteTable {
    const hasRealKey = !!(this.cfg.get<string>('LLM_API_KEY', '') ?? '').trim();
    if (!hasRealKey) return this.mockDefaults;
    const routes = { ...this.mockDefaults.routes };
    for (const f of REAL_DEFAULT_FEATURES) {
      const def = this.mockDefaults.routes[f];
      const mockModel = def?.provider === 'mock' ? def.model : (def?.fallback?.model ?? 'mock-chat-mini');
      routes[f] = { provider: REAL_PROVIDER, model: 'env', fallback: { provider: 'mock', model: mockModel } };
    }
    // courseware(功能已 off):配了 IMAGE_API_KEY 也不再自动切 real,由管理端显式开启;
    // imageRealEntry 仍是 admin 切 real 时的条目来源(ai-admin.service)。
    return { routes, pricing: this.mockDefaults.pricing };
  }

  /** 当前生效全表(env 感知默认 + Redis 覆盖逐 feature/model 合并) */
  async table(): Promise<RouteTable> {
    const base = this.effectiveDefaults();
    const raw = await this.redis.get(ROUTES_OVERRIDE_KEY).catch(() => null);
    if (!raw) return base;
    let override: Partial<RouteTable>;
    try {
      override = JSON.parse(raw) as Partial<RouteTable>;
    } catch {
      return base; // 非法覆盖内容 → 安全回落默认
    }
    return {
      routes: { ...base.routes, ...(override.routes ?? {}) },
      pricing: { ...base.pricing, ...(override.pricing ?? {}) },
    };
  }

  async resolve(feature: AiFeature): Promise<RouteEntry> {
    const t = await this.table();
    const entry = t.routes[feature];
    if (!entry) throw new Error(`路由表缺少 feature=${feature} 的条目`);
    return entry;
  }

  /** TTS 路由:配了 DASHSCOPE_API_KEY → bailian_cosyvoice,否则 mock_speech(懒读 cfg,e2e 隔离可复位) */
  async resolveSpeech(): Promise<RouteEntry> {
    const hasKey = !!(this.cfg.get<string>('DASHSCOPE_API_KEY', '') ?? '').trim();
    return hasKey ? speechRealEntry(this.cfg) : MOCK_SPEECH_ROUTE;
  }

  async pricingOf(model: string): Promise<Pricing> {
    const t = await this.table();
    return t.pricing[model] ?? t.pricing.default ?? { inPer1k: 0, outPer1k: 0 };
  }
}
