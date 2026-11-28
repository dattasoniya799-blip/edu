import type { Chunk } from '../types';

export const DEFAULT_SSE_IDLE_TIMEOUT_MS = 45_000;

export interface SseReadOptions {
  /** 单块读取最大空闲等待毫秒数;0 或负数表示不设空闲超时 */
  idleTimeoutMs?: number;
  /** 空闲超时触发时回调(如 abort 底层 fetch AbortController) */
  onAbort?: () => void;
}

/** 脱敏上游 HTTP 报错报文中的 API Key / sk- 令牌并截断长度 */
export function redactUpstreamError(text: string, apiKey?: string, maxLen = 120): string {
  if (!text) return '';
  let out = text;
  if (apiKey && apiKey.trim().length > 0) {
    out = out.split(apiKey.trim()).join('***');
  }
  out = out
    .replace(/sk-[A-Za-z0-9_-]+/g, 'sk-****')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***');
  return out.length > maxLen ? out.slice(0, maxLen) : out;
}

/**
 * OpenAI 兼容 chat/completions 流式响应(SSE)解析 —— openai_compatible 与 qwen 共用。
 * - 逐行取 `data:`,跳过空行 / `[DONE]` / 非法 JSON;
 * - 只取 `choices[0].delta.content`(qwen 思考模式的 `reasoning_content` 不输出、不计入 outChars);
 * - usage 优先取上游 usage 字段(stream_options.include_usage),缺失按 estIn / 输出字符数估;
 * - 末块恒为 `{ delta: '', usage }`(网关据此落账);
 * - 含逐块空闲超时保护与 finally reader.cancel() 释放底层流。
 */
export async function* readOpenAiSse(
  body: ReadableStream<Uint8Array>,
  estIn: number,
  opts?: SseReadOptions,
): AsyncIterable<Chunk> {
  const idleMs = opts?.idleTimeoutMs ?? DEFAULT_SSE_IDLE_TIMEOUT_MS;
  let outChars = 0;
  let usage: Chunk['usage'] | undefined;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  try {
    for (;;) {
      let idleTimer: ReturnType<typeof setTimeout> | undefined;
      let readRes: Awaited<ReturnType<typeof reader.read>>;
      try {
        readRes =
          idleMs > 0
            ? await Promise.race([
                reader.read(),
                new Promise<never>((_, reject) => {
                  idleTimer = setTimeout(() => {
                    opts?.onAbort?.();
                    reject(new Error(`SSE 流式读取空闲超时(${Math.round(idleMs / 1000)}s)`));
                  }, idleMs);
                }),
              ])
            : await reader.read();
      } finally {
        if (idleTimer !== undefined) clearTimeout(idleTimer);
      }
      const { done, value } = readRes;
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const line of lines) {
        const data = line.startsWith('data:') ? line.slice(5).trim() : '';
        if (!data || data === '[DONE]') continue;
        let payload: {
          choices?: { delta?: { content?: string } }[];
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
        try {
          payload = JSON.parse(data);
        } catch {
          continue;
        }
        if (payload.usage) {
          usage = {
            tokensIn: payload.usage.prompt_tokens ?? estIn,
            tokensOut: payload.usage.completion_tokens ?? outChars,
          };
        }
        const delta = payload.choices?.[0]?.delta?.content;
        if (delta) {
          outChars += delta.length;
          yield { delta };
        }
      }
    }
    yield { delta: '', usage: usage ?? { tokensIn: estIn, tokensOut: outChars } };
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
