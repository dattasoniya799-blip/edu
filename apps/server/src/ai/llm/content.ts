import type { ContentPart, Msg } from './types';

/**
 * 图片部件的 token 估算值(上游不回 usage 时的记账兜底)。
 * Qwen-VL 系按 28×28 像素块折 token,一张 1024×768 的题图约 1000 token;取 1024 作固定口径,
 * 与生图的 IMAGE_FALLBACK_USAGE 同理:兜底只求量级一致,真实计费以供应商账单核对。
 */
export const IMAGE_PART_TOKEN_ESTIMATE = 1024;

function parts(m: Msg): ContentPart[] {
  return typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content;
}

/** 消息的纯文本(多模态消息只拼 text 部件,图片部件忽略) */
export function msgText(m: Msg): string {
  if (typeof m.content === 'string') return m.content;
  return m.content
    .filter((p): p is Extract<ContentPart, { type: 'text' }> => p.type === 'text')
    .map((p) => p.text)
    .join('');
}

/** 消息中的图片张数 */
export function msgImageCount(m: Msg): number {
  return parts(m).filter((p) => p.type === 'image_url').length;
}

/**
 * 记账兜底的输入 token 估算:文本按字符数(与原 `content.length` 口径一致,纯文本消息结果不变)
 * + 每张图片 IMAGE_PART_TOKEN_ESTIMATE。
 */
export function msgEstTokens(m: Msg): number {
  return msgText(m).length + msgImageCount(m) * IMAGE_PART_TOKEN_ESTIMATE;
}

/** 整组消息的输入 token 估算 */
export function messagesEstTokens(messages: Msg[]): number {
  return messages.reduce((s, m) => s + msgEstTokens(m), 0);
}
