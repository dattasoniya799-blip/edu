/**
 * 验收覆盖(M0-3 · 网关多模态 + 百炼两家供应商,2026-09-29):
 * - Msg.content 支持 ContentPart[](文本 + 图片):取文本 / 估 token 口径;纯文本口径不变;
 * - mock 供应商吃多模态消息(回复只看文本部件;tokensIn = 文本长 + 每图 1024);
 * - qwen:请求构造(多模态原样透传、model=env 取 QWEN_MODEL、生成参数映射)、流式解析忽略
 *   reasoning_content、经网关计量(provider=qwen、按 usage 与单价可手算)、无 key 走 fallback、
 *   上游 4xx 报错不含 key;
 * - bailian_cosyvoice:本地假 WebSocket 服务模拟百炼协议 —— run-task 参数、鉴权头、二进制帧拼 mp3、
 *   时长解析、计费字符(汉字 ×2)、网关计量;401 不重试;task-failed 重试 1 次;
 * - resolveSpeech:无 key → mock_speech(静音 mp3,时长按字数估);超额 pause_all 同样封语音;
 * - 全程不发真实网络(fetch 打桩 / 本地 ws)。
 */
import { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import Redis from 'ioredis';
import { WebSocketServer, type WebSocket as WsSocket } from 'ws';
import { num, periodOf, round4 } from '../src/common/helpers';
import { loadAiConfigJson } from '../src/ai/config-loader';
import { IMAGE_PART_TOKEN_ESTIMATE, messagesEstTokens, msgText } from '../src/ai/llm/content';
import { LlmGatewayService, costKey } from '../src/ai/llm/llm-gateway.service';
import { billableChars, COSYVOICE_DEFAULT_VOICE } from '../src/ai/llm/providers/bailian-cosyvoice.provider';
import { MockProvider } from '../src/ai/llm/providers/mock.provider';
import { MOCK_MS_PER_CHAR } from '../src/ai/llm/providers/mock-speech.provider';
import { mp3DurationMs } from '../src/ai/llm/providers/mp3-duration';
import { QWEN_DEFAULT_MODEL, QwenProvider } from '../src/ai/llm/providers/qwen.provider';
import { RouteTableService } from '../src/ai/llm/route-table.service';
import type { Msg, Pricing, RouteTable } from '../src/ai/llm/types';
import { runAsUser } from '../src/common/tenant-context';
import { createApp, raw } from './fixtures/setup';

const FAKE_KEY = 'sk-m0test-dashscope-0123456789';
/** 36 ms 的静音 mp3 帧(MPEG-1 L3 32kbps 32kHz 单声道),假 TTS 服务回它 */
function silentFrames(n: number): Buffer {
  const f = Buffer.alloc(144);
  f[0] = 0xff;
  f[1] = 0xfb;
  f[2] = 0x18;
  f[3] = 0xc4;
  return Buffer.concat(Array.from({ length: n }, () => f));
}

/** 百炼兼容端点的 SSE 流(含一段 reasoning_content,应被忽略) */
function qwenSse(): string {
  const lines = [
    { choices: [{ delta: { reasoning_content: '先看图里的条件……' } }] },
    { choices: [{ delta: { content: '题目:潜艇' } }] },
    { choices: [{ delta: { content: '在水下匀速上浮' } }] },
    { choices: [], usage: { prompt_tokens: 1200, completion_tokens: 30 } },
  ];
  return lines.map((l) => `data: ${JSON.stringify(l)}\n\n`).join('') + 'data: [DONE]\n\n';
}

interface FakeTts {
  url: string;
  connections: number;
  authHeaders: string[];
  runTasks: Record<string, any>[];
  texts: string[];
  /** 前 N 次任务回 task-failed */
  failFirst: number;
  close(): Promise<void>;
}

/** 本地假 CosyVoice 服务:走 run-task → task-started → continue/finish → 二进制帧 → task-finished */
async function startFakeTts(opts: { rejectStatus?: number; frames?: number } = {}): Promise<FakeTts> {
  const state: Omit<FakeTts, 'url' | 'close'> = { connections: 0, authHeaders: [], runTasks: [], texts: [], failFirst: 0 };
  let tasks = 0;
  const wss = new WebSocketServer({
    port: 0,
    host: '127.0.0.1',
    verifyClient: (info, cb) => {
      state.connections++;
      state.authHeaders.push(String(info.req.headers.authorization ?? ''));
      if (opts.rejectStatus) cb(false, opts.rejectStatus, 'Unauthorized');
      else cb(true);
    },
  });
  await new Promise<void>((r) => wss.once('listening', () => r()));
  wss.on('connection', (ws: WsSocket) => {
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      const msg = JSON.parse(data.toString());
      const taskId = msg.header.task_id;
      const reply = (event: string, extra: Record<string, unknown> = {}) =>
        ws.send(JSON.stringify({ header: { event, task_id: taskId, ...extra }, payload: {} }));
      if (msg.header.action === 'run-task') {
        state.runTasks.push(msg.payload);
        reply('task-started');
      } else if (msg.header.action === 'continue-task') {
        state.texts.push(msg.payload.input.text);
      } else if (msg.header.action === 'finish-task') {
        tasks++;
        if (tasks <= state.failFirst) {
          reply('task-failed', { error_code: 'InternalError', error_message: `upstream busy ${FAKE_KEY}` });
          return;
        }
        const audio = silentFrames(opts.frames ?? 10);
        ws.send(audio.subarray(0, 700), { binary: true });
        ws.send(audio.subarray(700), { binary: true });
        reply('result-generated');
        reply('task-finished');
      }
    });
  });
  const port = (wss.address() as AddressInfo).port;
  const fake = state as FakeTts;
  fake.url = `ws://127.0.0.1:${port}`;
  fake.close = () => new Promise<void>((r) => wss.close(() => r()));
  return fake;
}

describe('M0-3 网关多模态 + qwen + bailian_cosyvoice', () => {
  let app: INestApplication;
  let gateway: LlmGatewayService;
  let redis: Redis;
  let orgId: bigint;
  let pricing: Record<string, Pricing>;
  let fetchSpy: jest.SpyInstance | null = null;

  const asAdmin = <T>(fn: () => Promise<T>) => runAsUser({ uid: 0, orgId: num(orgId), role: 'admin' }, fn);
  const lastCall = () => raw.aiCall.findFirstOrThrow({ where: { orgId }, orderBy: { id: 'desc' } });
  const manualCost = (model: string, tIn: number, tOut: number) => {
    const p = pricing[model] ?? pricing.default;
    return round4((tIn / 1000) * p.inPer1k + (tOut / 1000) * p.outPer1k);
  };
  const collect = async (it: AsyncIterable<{ delta: string }>) => {
    let s = '';
    for await (const c of it) s += c.delta;
    return s;
  };

  beforeAll(async () => {
    redis = new Redis(process.env.REDIS_URL ?? 'redis://127.0.0.1:6379');
    app = await createApp();
    gateway = app.get(LlmGatewayService);
    pricing = loadAiConfigJson<RouteTable>('ai-routes.default.json').pricing;
    const org = await raw.org.create({ data: { name: 'M0多模态网关测试机构', settings: {} } });
    orgId = org.id;
  });

  afterEach(() => {
    fetchSpy?.mockRestore();
    fetchSpy = null;
    delete process.env.DASHSCOPE_TTS_WS_URL;
    delete process.env.QWEN_MODEL;
    process.env.DASHSCOPE_API_KEY = '';
  });

  afterAll(async () => {
    await raw.aiCall.deleteMany({ where: { orgId } });
    await raw.aiQuota.deleteMany({ where: { orgId } });
    await redis.del(costKey(num(orgId)));
    await raw.org.deleteMany({ where: { id: orgId } });
    await redis.quit();
    await app.close();
  });

  // ================= Msg.content 多模态 =================

  it('content 工具:纯文本口径不变;多模态只拼文本、每图按 1024 估', () => {
    const plain: Msg = { role: 'user', content: '浮力' };
    const multi: Msg = {
      role: 'user',
      content: [
        { type: 'text', text: '识别这道题:' },
        { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
        { type: 'text', text: '只输出题干' },
      ],
    };
    expect(msgText(plain)).toBe('浮力');
    expect(msgText(multi)).toBe('识别这道题:只输出题干');
    expect(messagesEstTokens([plain])).toBe(2);
    expect(messagesEstTokens([plain, multi])).toBe(2 + '识别这道题:只输出题干'.length + IMAGE_PART_TOKEN_ESTIMATE);
  });

  it('mock 供应商吃多模态消息:回复看文本部件,tokensIn 含图片估算', async () => {
    const mock = app.get(MockProvider);
    const messages: Msg[] = [
      { role: 'user', content: [{ type: 'text', text: '看图' }, { type: 'image_url', image_url: { url: 'https://x/y.png' } }] },
    ];
    let usage: { tokensIn: number; tokensOut: number } | undefined;
    let text = '';
    for await (const c of mock.chat({ model: 'mock-chat-v1', messages, feature: 'qa' })) {
      text += c.delta;
      if (c.usage) usage = c.usage;
    }
    expect(text).toContain('提问长度 2');
    expect(usage!.tokensIn).toBe(2 + IMAGE_PART_TOKEN_ESTIMATE);
  });

  // ================= qwen =================

  it('qwen 请求构造:多模态 content 原样透传;model=env 取 QWEN_MODEL / 缺省;生成参数映射;默认百炼兼容端点', () => {
    process.env.DASHSCOPE_API_KEY = FAKE_KEY;
    const qwen = app.get(QwenProvider);
    const messages: Msg[] = [
      { role: 'system', content: '你是识题助手' },
      { role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }, { type: 'text', text: '识题' }] },
    ];
    const b = qwen.buildRequest({ model: 'env', messages, stream: true, options: { temperature: 0.1, maxTokens: 8000, jsonObject: true, thinking: true } });
    expect(b.url).toBe('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions');
    expect(b.headers.authorization).toBe(`Bearer ${FAKE_KEY}`);
    expect(b.body).toEqual({
      model: QWEN_DEFAULT_MODEL,
      messages,
      stream: true,
      stream_options: { include_usage: true },
      temperature: 0.1,
      max_tokens: 8000,
      response_format: { type: 'json_object' },
      enable_thinking: true,
    });
    process.env.QWEN_MODEL = 'qwen-vl-max';
    const b2 = qwen.buildRequest({ model: 'env', messages, stream: false });
    expect(b2.body).toEqual({ model: 'qwen-vl-max', messages, stream: false });
    // 路由表写死模型名时以路由为准
    expect(qwen.buildRequest({ model: 'qwen3.8-flash', messages, stream: false }).body.model).toBe('qwen3.8-flash');
  });

  it('qwen 经网关:识图消息 → 流式输出(忽略 reasoning_content)→ ai_calls provider=qwen,按 usage × 单价可手算', async () => {
    process.env.DASHSCOPE_API_KEY = FAKE_KEY;
    let sentBody: any = null;
    fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (_url, init) => {
      sentBody = JSON.parse(String((init as RequestInit).body));
      return new Response(qwenSse(), { status: 200, headers: { 'content-type': 'text/event-stream' } });
    });
    const messages: Msg[] = [
      { role: 'user', content: [{ type: 'text', text: '识题' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }] },
    ];
    const text = await asAdmin(() =>
      collect(
        gateway.chat({
          feature: 'qa',
          orgId: num(orgId),
          messages,
          route: { provider: 'qwen', model: 'qwen3.8-flash', fallback: null },
          options: { thinking: true },
        }),
      ),
    );
    expect(text).toBe('题目:潜艇在水下匀速上浮');
    expect(sentBody.messages[0].content[1]).toEqual({ type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } });
    expect(sentBody.enable_thinking).toBe(true);
    const call = await lastCall();
    expect(call.provider).toBe('qwen');
    expect(call.model).toBe('qwen3.8-flash');
    expect(call.status).toBe('ok');
    expect(call.tokensIn).toBe(1200);
    expect(call.tokensOut).toBe(30);
    expect(Number(call.cost)).toBeCloseTo(manualCost('qwen3.8-flash', 1200, 30), 4);
  });

  it('qwen 无 key → 走 fallback(mock);上游 4xx → 报错带状态码、不含 key', async () => {
    const text = await asAdmin(() =>
      collect(
        gateway.chat({
          feature: 'qa',
          orgId: num(orgId),
          messages: [{ role: 'user', content: '你好' }],
          route: { provider: 'qwen', model: 'qwen3.8-flash', fallback: { provider: 'mock', model: 'mock-chat-mini' } },
        }),
      ),
    );
    expect(text).toContain('mock 引导回复');
    expect((await lastCall()).provider).toBe('mock');

    process.env.DASHSCOPE_API_KEY = FAKE_KEY;
    fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Invalid image url' } }), { status: 400 }),
    );
    const err = await asAdmin(() =>
      collect(
        gateway.chat({
          feature: 'qa',
          orgId: num(orgId),
          messages: [{ role: 'user', content: '你好' }],
          route: { provider: 'qwen', model: 'qwen3.8-flash', fallback: null },
        }),
      ).then(() => null, (e: Error) => e),
    );
    expect(err?.message).toContain('HTTP 400');
    expect(err?.message).not.toContain(FAKE_KEY);
    const call = await lastCall();
    expect(call.provider).toBe('qwen');
    expect(call.status).toBe('error');
  });

  // ================= 语音合成 =================

  it('resolveSpeech:无 key → mock_speech(静音 mp3,时长按字数估),计量 tokensIn = 计费字符', async () => {
    expect(await app.get(RouteTableService).resolveSpeech()).toEqual({ provider: 'mock_speech', model: 'mock-tts-v1', fallback: null });
    const text = '浮力等于排开液体的重力。';
    const out = await asAdmin(() => gateway.speech({ feature: 'qa', orgId: num(orgId), text }));
    expect(out.mock).toBe(true);
    expect(out.mime).toBe('audio/mpeg');
    expect(mp3DurationMs(out.audio)).toBe(out.durationMs);
    const est = text.length * MOCK_MS_PER_CHAR;
    expect(Math.abs(out.durationMs! - est)).toBeLessThanOrEqual(36);
    expect(out.chars).toBe(billableChars(text));
    expect(out.chars).toBe(11 * 2 + 1); // 11 个汉字 + 1 个句号
    const call = await lastCall();
    expect(call.provider).toBe('mock_speech');
    expect(call.tokensIn).toBe(out.chars);
    expect(Number(call.cost)).toBeCloseTo(manualCost('mock-tts-v1', out.chars, 0), 4);
  });

  it('bailian_cosyvoice:有 key 自动走真实;协议参数 / 鉴权头 / 二进制帧拼 mp3 / 时长 / 计量', async () => {
    const fake = await startFakeTts({ frames: 10 });
    try {
      process.env.DASHSCOPE_API_KEY = FAKE_KEY;
      process.env.DASHSCOPE_TTS_WS_URL = fake.url;
      expect((await app.get(RouteTableService).resolveSpeech()).provider).toBe('bailian_cosyvoice');
      const text = '潜艇上浮时,浮力不变。';
      const out = await asAdmin(() => gateway.speech({ feature: 'qa', orgId: num(orgId), text, speed: 1.2 }));
      expect(out.mock).toBeUndefined();
      expect(out.audio.equals(silentFrames(10))).toBe(true);
      expect(out.durationMs).toBe(360);
      expect(fake.authHeaders).toEqual([`Bearer ${FAKE_KEY}`]);
      expect(fake.texts).toEqual([text]);
      expect(fake.runTasks[0]).toMatchObject({
        task_group: 'audio',
        task: 'tts',
        function: 'SpeechSynthesizer',
        model: 'cosyvoice-v3-flash',
        parameters: { text_type: 'PlainText', voice: COSYVOICE_DEFAULT_VOICE, format: 'mp3', rate: 1.2 },
      });
      const call = await lastCall();
      expect(call.provider).toBe('bailian_cosyvoice');
      expect(call.model).toBe('cosyvoice-v3-flash');
      expect(call.tokensIn).toBe(billableChars(text));
      expect(Number(call.cost)).toBeCloseTo(manualCost('cosyvoice-v3-flash', billableChars(text), 0), 4);
    } finally {
      await fake.close();
    }
  });

  it('bailian_cosyvoice:握手 401 不重试、报错不含 key;task-failed 重试 1 次后成功', async () => {
    const denied = await startFakeTts({ rejectStatus: 401 });
    try {
      process.env.DASHSCOPE_API_KEY = FAKE_KEY;
      process.env.DASHSCOPE_TTS_WS_URL = denied.url;
      const err = await asAdmin(() => gateway.speech({ feature: 'qa', orgId: num(orgId), text: '测试' })).then(
        () => null,
        (e: Error) => e,
      );
      expect(err?.message).toContain('HTTP 401');
      expect(err?.message).not.toContain(FAKE_KEY);
      expect(denied.connections).toBe(1);
      expect((await lastCall()).status).toBe('error');
    } finally {
      await denied.close();
    }

    const flaky = await startFakeTts({ frames: 3 });
    flaky.failFirst = 1;
    try {
      process.env.DASHSCOPE_TTS_WS_URL = flaky.url;
      const out = await asAdmin(() => gateway.speech({ feature: 'qa', orgId: num(orgId), text: '再试一次', voice: 'longanwen_v3' }));
      expect(out.durationMs).toBe(108);
      expect(flaky.connections).toBe(2);
      expect(flaky.runTasks.map((t) => t.parameters.voice)).toEqual(['longanwen_v3', 'longanwen_v3']);
    } finally {
      await flaky.close();
    }
  });

  it('超额 over_policy=pause_all 同样封语音合成(4504),不落 ok 账', async () => {
    const period = periodOf();
    await raw.aiQuota.create({ data: { orgId, period, monthlyLimit: 1, alertThreshold: 80, overPolicy: 'pause_all' } });
    await redis.set(costKey(num(orgId), period), '5');
    try {
      const before = await raw.aiCall.count({ where: { orgId } });
      const err = await asAdmin(() => gateway.speech({ feature: 'qa', orgId: num(orgId), text: '超额了' })).then(
        () => null,
        (e: any) => e,
      );
      expect(err?.getResponse?.().code).toBe(4504);
      expect(await raw.aiCall.count({ where: { orgId } })).toBe(before);
    } finally {
      await raw.aiQuota.deleteMany({ where: { orgId } });
      await redis.del(costKey(num(orgId), period));
    }
  });
});
