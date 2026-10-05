/**
 * 百炼冒烟(M0-3 验收:Qwen 识图 + CosyVoice 单句),直连两家 provider,**不经网关、不写库、不计量**。
 * 用法(在 apps/server 下): npm run smoke:bailian -- [--image <题图路径>] [--text <一句旁白>] [--out <mp3 路径>]
 *   缺省题图 = labs/lecture-board/题目/03-浮力潜艇/题目.jpg;缺省 mp3 写到系统临时目录。
 * key:读 apps/server/.env 的 DASHSCOPE_API_KEY;没有时回落 ~/.config/edu/bailian.env(或 env LECTURE_BAILIAN_ENV
 *   指向的文件)并提示 —— 服务端本身只认 .env,冒烟过了也要把 key 写进 .env。
 * 纪律:key 不打印、不写盘;任一项失败退出码 1。
 */
import 'dotenv/config';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { BailianCosyVoiceProvider } from '../src/ai/llm/providers/bailian-cosyvoice.provider';
import { QwenProvider } from '../src/ai/llm/providers/qwen.provider';

function arg(name: string, dflt: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : dflt;
}

function ensureKey(): void {
  if ((process.env.DASHSCOPE_API_KEY ?? '').trim()) return;
  const file = process.env.LECTURE_BAILIAN_ENV || join(homedir(), '.config/edu/bailian.env');
  if (!existsSync(file)) return;
  const line = readFileSync(file, 'utf8').split(/\r?\n/).find((l) => l.trim().startsWith('DASHSCOPE_API_KEY='));
  const v = line?.slice(line.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '');
  if (v) {
    process.env.DASHSCOPE_API_KEY = v;
    console.warn(`[提示] apps/server/.env 没有 DASHSCOPE_API_KEY,本次借用 ${file};服务端要用须写进 .env`);
  }
}

async function main(): Promise<void> {
  ensureKey();
  const cfg = new ConfigService();
  const qwen = new QwenProvider(cfg);
  const tts = new BailianCosyVoiceProvider(cfg);
  if (!qwen.healthy()) {
    console.error('✗ 没有 DASHSCOPE_API_KEY(apps/server/.env 与 ~/.config/edu/bailian.env 都没读到)');
    process.exit(1);
  }
  let failed = 0;

  // 1) Qwen 识图
  const image = resolve(arg('image', resolve(__dirname, '../../../labs/lecture-board/题目/03-浮力潜艇/题目.jpg')));
  const ext = extname(image).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  const dataUrl = `data:${mime};base64,${readFileSync(image).toString('base64')}`;
  const model = qwen.resolveModel('env');
  const r = await qwen.testConnection('请把图中题目的题干原文照抄出来(公式用 LaTeX),不要解答,不要多余说明。', dataUrl, 600);
  if (r.ok && r.sample) {
    console.log(`✓ Qwen 识图 ${model} ${r.latencyMs}ms\n  ${r.sample.replace(/\n/g, '\n  ')}`);
  } else {
    failed++;
    console.error(`✗ Qwen 识图 ${model}:${r.error ?? '空回复'}`);
  }

  // 2) CosyVoice 单句
  const text = arg('text', '同学们好,我们来看这道潜艇上浮的浮力题。');
  const out = resolve(arg('out', join(tmpdir(), `jingyun-smoke-cosyvoice-${Date.now()}.mp3`)));
  const started = Date.now();
  try {
    const s = await tts.synthesize({ model: 'env', text, feature: 'qa' });
    writeFileSync(out, s.audio);
    console.log(
      `✓ CosyVoice ${tts.resolveModel('env')} / ${tts.defaultVoice()} ${Date.now() - started}ms:` +
        `${s.audio.length} 字节,时长 ${s.durationMs ?? '?'}ms,计费 ${s.chars} 字符 → ${out}`,
    );
  } catch (e) {
    failed++;
    console.error(`✗ CosyVoice:${(e as Error).message}`);
  }

  process.exit(failed ? 1 : 0);
}

void main();
