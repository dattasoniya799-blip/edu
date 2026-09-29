import type { Chunk } from '../types';

/**
 * OpenAI 兼容 chat/completions 流式响应(SSE)解析 —— openai_compatible 与 qwen 共用。
 * - 逐行取 `data:`,跳过空行 / `[DONE]` / 非法 JSON;
 * - 只取 `choices[0].delta.content`(qwen 思考模式的 `reasoning_content` 不输出、不计入 outChars);
 * - usage 优先取上游 usage 字段(stream_options.include_usage),缺失按 estIn / 输出字符数估;
 * - 末块恒为 `{ delta: '', usage }`(网关据此落账)。
 * [2026-09-29 M0-3] 自 OpenAiCompatibleProvider.chat 原样抽出,行为不变。
 */
export async function* readOpenAiSse(body: ReadableStream<Uint8Array>, estIn: number): AsyncIterable<Chunk> {
  let outChars = 0;
  let usage: Chunk['usage'] | undefined;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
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
}
