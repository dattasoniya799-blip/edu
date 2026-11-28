import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AiFeature } from '@jingyun/contracts';
import WebSocket from 'ws';
import type { SpeechProvider, SpeechResult } from '../types';
import { ENV_MODEL } from './openai-compatible.provider';
import { mp3DurationMs } from './mp3-duration';

/** 路由表 provider 名 */
export const COSYVOICE_PROVIDER_NAME = 'bailian_cosyvoice';
/** TTS_MODEL 未配置时的默认模型(亦是 pricing 表键;北京地域 1 元 / 万字符,2026-09 官网) */
export const COSYVOICE_DEFAULT_MODEL = 'cosyvoice-v3-flash';
/** TTS_VOICE 未配置时的默认音色:龙小淳(知性积极,labs/lecture-board 默认同款) */
export const COSYVOICE_DEFAULT_VOICE = 'longxiaochun_v3';
export const DASHSCOPE_TTS_WS_URL = 'wss://dashscope.aliyuncs.com/api-ws/v1/inference';
/** 单次 continue-task 的文本上限(百炼文档 2000 字符);讲解旁白按句切,远用不到 */
export const COSYVOICE_MAX_TEXT = 2000;

const TASK_TIMEOUT_MS = 30_000;
const SAMPLE_RATE = 22050;
const BIT_RATE = 32;

/**
 * 计费字符数:百炼语音合成按输入字符计费 —— 汉字(含日韩汉字)记 2 个字符,
 * 其余(字母 / 数字 / 标点 / 空格)记 1 个。网关把它记进 ai_calls.tokens_in,配 pricing.inPer1k(元 / 千字符)。
 * 口径以百炼控制台账单为准,这里只保证量级一致、可手算。
 */
export function billableChars(text: string): number {
  let n = 0;
  for (const ch of text) n += /\p{Script=Han}/u.test(ch) ? 2 : 1;
  return n;
}

export class CosyVoiceError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'CosyVoiceError';
  }
}

/** 抹掉错误文本里任何像 key 的串(上游错误体理论上不含 key,防御性处理) */
function redact(text: string, key: string): string {
  let out = key && key.length > 6 ? text.split(key).join('***') : text;
  out = out.replace(/\bsk-[A-Za-z0-9_-]{8,}/g, '***').replace(/Bearer\s+[A-Za-z0-9._-]{8,}/gi, 'Bearer ***');
  return out.length > 160 ? `${out.slice(0, 160)}…` : out;
}

interface ServerHeader {
  event?: string;
  task_id?: string;
  error_code?: string;
  error_message?: string;
}

/**
 * 阿里云百炼 · CosyVoice 语音合成适配器(WebSocket 双工协议,纯 TS,不引 SDK)。
 * [2026-09-29 M0-3] 协议与参数移植自 labs/lecture-board/server/src/tts/bailian-cosyvoice.ts(那边有真实调用验证):
 *   连 wss://dashscope.aliyuncs.com/api-ws/v1/inference(头 Authorization: Bearer <key>)
 *   → run-task(streaming=duplex,task_id=UUID)→ task-started → continue-task(整句)+ finish-task
 *   → 收二进制帧拼成 mp3 → task-finished;task-failed 带 error_message 上抛;握手 401/403 = key 无效。
 * 与原型的差异:服务端**每句一条连接**(不做连接复用与串行队列 —— 并发由网关的全局闸控制),
 * 失败只重试 1 次且只重试可重试的错误(超时 / 断连 / 5xx / task-failed),key 错不重试。
 * env:DASHSCOPE_API_KEY(与 qwen 共用)/ DASHSCOPE_TTS_WS_URL(测试注入假服务用)/ TTS_MODEL / TTS_VOICE。
 * 用 `ws` 包而不是 Node 全局 WebSocket:握手要带自定义 Authorization 头。
 */
@Injectable()
export class BailianCosyVoiceProvider implements SpeechProvider {
  readonly name = COSYVOICE_PROVIDER_NAME;

  constructor(private readonly cfg: ConfigService) {}

  private apiKey(): string {
    return (this.cfg.get<string>('DASHSCOPE_API_KEY', '') ?? '').trim();
  }

  private wsUrl(): string {
    return (this.cfg.get<string>('DASHSCOPE_TTS_WS_URL', '') ?? '').trim() || DASHSCOPE_TTS_WS_URL;
  }

  resolveModel(model: string): string {
    if (model && model !== ENV_MODEL) return model;
    return (this.cfg.get<string>('TTS_MODEL', '') ?? '').trim() || COSYVOICE_DEFAULT_MODEL;
  }

  defaultVoice(): string {
    return (this.cfg.get<string>('TTS_VOICE', '') ?? '').trim() || COSYVOICE_DEFAULT_VOICE;
  }

  healthy(): boolean {
    return !!this.apiKey();
  }

  async synthesize(req: { model: string; text: string; voice?: string; speed?: number; feature: AiFeature }): Promise<SpeechResult> {
    const key = this.apiKey();
    if (!key) throw new CosyVoiceError('DASHSCOPE_API_KEY 未配置,bailian_cosyvoice 供应商不可用', false);
    const text = req.text.trim();
    if (!text) throw new CosyVoiceError('语音合成文本为空', false);
    if (text.length > COSYVOICE_MAX_TEXT) throw new CosyVoiceError(`语音合成文本超长(${text.length} > ${COSYVOICE_MAX_TEXT}),请按句切分`, false);
    const model = this.resolveModel(req.model);
    const voice = req.voice?.trim() || this.defaultVoice();
    const rate = Math.min(2, Math.max(0.5, req.speed ?? 1));

    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const audio = await this.runOnce(key, { model, text, voice, rate });
        return { audio, mime: 'audio/mpeg', durationMs: mp3DurationMs(audio) ?? null, chars: billableChars(text) };
      } catch (e) {
        lastError = e;
        if (!(e instanceof CosyVoiceError) || !e.retryable) throw e;
      }
    }
    throw lastError;
  }

  /** 一条连接跑一个合成任务;任何结局都关连接 */
  private runOnce(key: string, p: { model: string; text: string; voice: string; rate: number }): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const taskId = randomUUID();
      const chunks: Buffer[] = [];
      let settled = false;
      const ws = new WebSocket(this.wsUrl(), { headers: { Authorization: `Bearer ${key}`, 'user-agent': 'jingyun-server-tts/1.0' } });

      const done = (err: CosyVoiceError | null, audio?: Buffer): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          if (err) ws.terminate();
          else ws.close();
        } catch {
          /* 已关 */
        }
        if (err) reject(err);
        else resolve(audio!);
      };
      const timer = setTimeout(
        () => done(new CosyVoiceError(`语音合成超时(${TASK_TIMEOUT_MS / 1000}s)`, true)),
        TASK_TIMEOUT_MS,
      );
      const send = (action: string, payload: Record<string, unknown>): void => {
        if (ws.readyState !== WebSocket.OPEN) return;
        ws.send(JSON.stringify({ header: { action, task_id: taskId, streaming: 'duplex' }, payload }));
      };

      ws.once('unexpected-response', (_req, res) => {
        const status = res.statusCode ?? 0;
        if (status === 401 || status === 403) done(new CosyVoiceError(`百炼 API key 无效或无权限(HTTP ${status})`, false, status));
        else done(new CosyVoiceError(`百炼语音服务握手失败(HTTP ${status})`, status >= 500, status));
      });
      ws.on('error', (err: Error) => done(new CosyVoiceError(`百炼语音连接出错:${redact(err.message, key)}`, true)));
      ws.on('close', () => done(new CosyVoiceError('百炼语音服务在任务完成前关闭了连接', true)));
      ws.once('open', () => {
        send('run-task', {
          task_group: 'audio',
          task: 'tts',
          function: 'SpeechSynthesizer',
          model: p.model,
          parameters: {
            text_type: 'PlainText',
            voice: p.voice,
            format: 'mp3',
            sample_rate: SAMPLE_RATE,
            bit_rate: BIT_RATE,
            rate: p.rate,
          },
          input: {},
        });
      });
      ws.on('message', (data: WebSocket.RawData, isBinary: boolean) => {
        if (isBinary) {
          chunks.push(Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer));
          return;
        }
        let header: ServerHeader;
        try {
          header = (JSON.parse(data.toString()) as { header?: ServerHeader }).header ?? {};
        } catch {
          return;
        }
        if (header.task_id && header.task_id !== taskId) return;
        switch (header.event) {
          case 'task-started':
            send('continue-task', { input: { text: p.text } });
            send('finish-task', { input: {} });
            break;
          case 'task-finished': {
            const audio = Buffer.concat(chunks);
            if (!audio.length) done(new CosyVoiceError('百炼语音合成返回空音频', true));
            else done(null, audio);
            break;
          }
          case 'task-failed':
            done(
              new CosyVoiceError(
                `百炼语音合成失败:${redact(header.error_message || header.error_code || '未知错误', key)}`,
                true,
              ),
            );
            break;
          default:
            break;
        }
      });
    });
  }
}
