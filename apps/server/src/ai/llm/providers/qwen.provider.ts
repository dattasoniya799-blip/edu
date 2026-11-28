import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AiFeature, AiTestResultDto } from '@jingyun/contracts';
import { messagesEstTokens } from '../content';
import type { ChatOptions, Chunk, LlmProvider, Msg } from '../types';
import { ENV_MODEL } from './openai-compatible.provider';
import { readOpenAiSse, redactUpstreamError } from './openai-sse';

/** 路由表 provider 名 */
export const QWEN_PROVIDER_NAME = 'qwen';
/** QWEN_MODEL 未配置时的默认模型(多模态,可识图;labs/lecture-board 识题同款,亦是 pricing 表键) */
export const QWEN_DEFAULT_MODEL = 'qwen3.8-flash';
/** 百炼 OpenAI 兼容端点(北京地域) */
export const DASHSCOPE_COMPAT_BASE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1';

/** 单次调用超时:识图 + 思考实测可到 1–2 分钟(labs/lecture-board TIMEOUT_QWEN_MS 同值) */
const CHAT_TIMEOUT_MS = 180_000;
/** 连通性测试超时 */
const PROBE_TIMEOUT_MS = 20_000;

export interface QwenBuiltRequest {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown> & { model: string; messages: Msg[]; stream: boolean };
}

/**
 * 阿里云百炼 · 千问适配器(OpenAI 兼容 chat/completions,支持多模态 content 数组)。
 * [2026-09-29 M0-3] 讲题进主线(M1)要用它识题图、出剧本;M0 只注册、不进任何 feature 的默认路由,
 * 调用方显式传 `route: { provider: 'qwen', model }`(同 courseware 大纲那一步的先例),
 * `lecture` 功能枚举随契约变更第 1 批落地后再进路由表。
 *
 * 与 openai_compatible 分开而不是复用:那一家是「管理端可在运行态换 base/model/key」的通用文本供应商
 * (Redis a7:ai:provider),而百炼 key 与 CosyVoice 共用、固定厂商,配置只走 env:
 *   DASHSCOPE_API_KEY(必填,缺失则 healthy=false)/ DASHSCOPE_BASE_URL / QWEN_MODEL。
 * 纪律同其他真实供应商:原生 fetch、不引 SDK;key 只在本类内读取,不进日志 / 错误信息 / 出参;
 * 上游错误体最多截 120 字符。
 */
@Injectable()
export class QwenProvider implements LlmProvider {
  readonly name = QWEN_PROVIDER_NAME;

  constructor(private readonly cfg: ConfigService) {}

  private apiKey(): string {
    return (this.cfg.get<string>('DASHSCOPE_API_KEY', '') ?? '').trim();
  }

  private baseUrl(): string {
    const raw = (this.cfg.get<string>('DASHSCOPE_BASE_URL', '') ?? '').trim() || DASHSCOPE_COMPAT_BASE_URL;
    return raw.replace(/\/+$/, '');
  }

  /** 路由表 model = 'env' 时取 QWEN_MODEL(再缺省 QWEN_DEFAULT_MODEL) */
  resolveModel(model: string): string {
    if (model && model !== ENV_MODEL) return model;
    return (this.cfg.get<string>('QWEN_MODEL', '') ?? '').trim() || QWEN_DEFAULT_MODEL;
  }

  healthy(): boolean {
    return !!this.apiKey();
  }

  /** 纯函数:请求构造(单测用;不发网络) */
  buildRequest(req: { model: string; messages: Msg[]; stream: boolean; options?: ChatOptions }): QwenBuiltRequest {
    const o = req.options ?? {};
    return {
      url: `${this.baseUrl()}/chat/completions`,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey()}` },
      body: {
        model: this.resolveModel(req.model),
        messages: req.messages,
        stream: req.stream,
        ...(req.stream ? { stream_options: { include_usage: true } } : {}),
        ...(o.temperature != null ? { temperature: o.temperature } : {}),
        ...(o.maxTokens != null ? { max_tokens: o.maxTokens } : {}),
        ...(o.jsonObject ? { response_format: { type: 'json_object' } } : {}),
        ...(o.thinking != null ? { enable_thinking: o.thinking } : {}),
      },
    };
  }

  async *chat(req: { model: string; messages: Msg[]; feature: AiFeature; options?: ChatOptions }): AsyncIterable<Chunk> {
    const key = this.apiKey();
    if (!key) throw new Error('DASHSCOPE_API_KEY 未配置,qwen 供应商不可用');
    const built = this.buildRequest({ model: req.model, messages: req.messages, stream: true, options: req.options });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), CHAT_TIMEOUT_MS);
    try {
      let res: Response;
      try {
        res = await fetch(built.url, {
          method: 'POST',
          headers: built.headers,
          body: JSON.stringify(built.body),
          signal: ctrl.signal,
        });
      } catch (e) {
        const err = e as Error;
        throw new Error(
          err.name === 'AbortError'
            ? `qwen 调用超时(${CHAT_TIMEOUT_MS / 1000}s)`
            : `qwen 连接失败:${redactUpstreamError(err.message, key)}`,
        );
      }
      if (!res.ok || !res.body) {
        const text = await res.text().catch(() => '');
        const clean = redactUpstreamError(text, key);
        throw new Error(`qwen 上游响应异常:HTTP ${res.status}${clean ? `:${clean}` : ''}`);
      }
      yield* readOpenAiSse(res.body as ReadableStream<Uint8Array>, messagesEstTokens(req.messages), {
        onAbort: () => ctrl.abort(),
      });
    } finally {
      clearTimeout(timer);
      ctrl.abort();
    }
  }

  /**
   * 连通性 / 识图冒烟(tools/smoke-bailian.ts 用):非流式打一发,绕开路由表 / 额度 / 计量。
   * 给 imageUrl 时发一条「文字 + 图片」的多模态消息。永不抛错,结构化返回。
   */
  async testConnection(prompt = '只回:ok', imageUrl?: string, maxTokens = 16): Promise<AiTestResultDto> {
    const started = Date.now();
    const key = this.apiKey();
    if (!key) return { ok: false, latencyMs: 0, sample: null, error: '未配置 DASHSCOPE_API_KEY' };
    const content: Msg['content'] = imageUrl
      ? [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: imageUrl } },
        ]
      : prompt;
    const built = this.buildRequest({
      model: ENV_MODEL,
      messages: [{ role: 'user', content }],
      stream: false,
      options: { maxTokens, thinking: false },
    });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), imageUrl ? CHAT_TIMEOUT_MS : PROBE_TIMEOUT_MS);
    try {
      const res = await fetch(built.url, {
        method: 'POST',
        headers: built.headers,
        body: JSON.stringify(built.body),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        const clean = redactUpstreamError(text, key);
        return {
          ok: false,
          latencyMs: Date.now() - started,
          sample: null,
          error: `上游 HTTP ${res.status}${clean ? `:${clean}` : ''}`,
        };
      }
      const data = (await res.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null;
      return {
        ok: true,
        latencyMs: Date.now() - started,
        sample: String(data?.choices?.[0]?.message?.content ?? '').slice(0, 200),
        error: null,
      };
    } catch (e) {
      const err = e as Error;
      return {
        ok: false,
        latencyMs: Date.now() - started,
        sample: null,
        error: err.name === 'AbortError' ? '连接超时' : redactUpstreamError(err.message || '连接失败', key),
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
