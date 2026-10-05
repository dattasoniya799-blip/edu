import { Injectable } from '@nestjs/common';
import type { AiFeature } from '@jingyun/contracts';
import type { SpeechProvider, SpeechResult } from '../types';
import { billableChars } from './bailian-cosyvoice.provider';
import { mp3DurationMs } from './mp3-duration';

export const MOCK_SPEECH_PROVIDER_NAME = 'mock_speech';
export const MOCK_SPEECH_MODEL = 'mock-tts-v1';
/** 估算语速:每个非空白字 220 ms(普通话讲解约 4.5 字 / 秒) */
export const MOCK_MS_PER_CHAR = 220;

/**
 * 一帧静音 mp3:MPEG-1 Layer III、32 kbps、32 kHz、单声道;帧长 144 字节、1152 采样 = 36 ms。
 * 帧头 FF FB 18 C4,其余全 0(side info 全 0 = 零长度主数据 = 静音),任何播放器都能解。
 */
const FRAME_BYTES = 144;
const FRAME_MS = 36;
function silentFrame(): Buffer {
  const f = Buffer.alloc(FRAME_BYTES);
  f[0] = 0xff;
  f[1] = 0xfb;
  f[2] = 0x18;
  f[3] = 0xc4;
  return f;
}

/**
 * mock 语音供应商(零网络、确定性):按字数估时长,输出等长静音 mp3。
 * 供未配 DASHSCOPE_API_KEY 的开发环境与 e2e 走通「合成 → 落盘 → 按时长排时间轴」全链路;
 * chars 与真实供应商同口径(billableChars),配 pricing 的 mock-tts-v1 单价可手算。
 */
@Injectable()
export class MockSpeechProvider implements SpeechProvider {
  readonly name = MOCK_SPEECH_PROVIDER_NAME;

  healthy(): boolean {
    return true;
  }

  async synthesize(req: { model: string; text: string; voice?: string; speed?: number; feature: AiFeature }): Promise<SpeechResult> {
    const text = req.text.trim();
    if (!text) throw new Error('语音合成文本为空');
    const speed = Math.min(2, Math.max(0.5, req.speed ?? 1));
    const estMs = (text.replace(/\s+/g, '').length * MOCK_MS_PER_CHAR) / speed;
    const frames = Math.max(1, Math.ceil(estMs / FRAME_MS));
    const one = silentFrame();
    const audio = Buffer.concat(Array.from({ length: frames }, () => one));
    return { audio, mime: 'audio/mpeg', durationMs: mp3DurationMs(audio) ?? frames * FRAME_MS, chars: billableChars(text), mock: true };
  }
}
