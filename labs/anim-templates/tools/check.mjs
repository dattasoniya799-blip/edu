/**
 * check.mjs — 模板 / 实例校验:
 *   0. 壳 diff(四区之外与 shell.html + 对应桥逐字节一致)
 *   1. 静态红线(体积 ≤ 48 KB、无外链 / 网络 / 存储 / eval;playground 壳无跨窗口;lecture 壳有 window.lecture + lecture:ready)
 *   2. playground 机械规则(复用 labs/playground/tools/validate-animations.mjs --dir)
 *   3. Playwright 运行:lecture 壳收 ready + 逐动作 do + unlock/reset 无报错;playground 壳 375px 无横向溢出、播放有变化、重置回阶段 1
 * 用法:node tools/check.mjs --file <html> | --kind <id> | --all   [--no-runtime]
 * Playwright 从 labs/lecture-board/server 解析(可用 ANIM_REQUIRE_FROM 指向别的含 playwright 的目录)。
 */
import { readFileSync, readdirSync, existsSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { join, dirname, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { shellDiff } from './regions.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const LAB = join(HERE, '..');
const SHELL = readFileSync(join(LAB, 'shell/shell.html'), 'utf8');
const BRIDGE = {
  lecture: readFileSync(join(LAB, 'shell/bridge-lecture.js'), 'utf8').trim(),
  playground: readFileSync(join(LAB, 'shell/bridge-playground.js'), 'utf8').trim(),
};
const REQUIRE_FROM = process.env.ANIM_REQUIRE_FROM || join(LAB, '..', 'lecture-board', 'server');
const requireLB = createRequire(join(REQUIRE_FROM, 'package.json'));
const PLAYGROUND_VALIDATOR = join(LAB, '..', 'playground', 'tools', 'validate-animations.mjs');
export const MAX_BYTES = 48 * 1024;

export function detectShell(html) {
  return html.includes("classList.add('lecture')") ? 'lecture' : 'playground';
}

export function staticIssues(html, shell) {
  const issues = shellDiff(SHELL, html, BRIDGE[shell]);
  const bytes = Buffer.byteLength(html, 'utf8');
  if (bytes > MAX_BYTES) issues.push(`体积 ${(bytes / 1024).toFixed(1)} KB 超 ${MAX_BYTES / 1024} KB`);
  const banned = [
    [/\bfetch\s*\(/, 'fetch('], [/XMLHttpRequest/, 'XMLHttpRequest'], [/\bimport\s*\(/, 'import()'],
    [/<script[^>]+\bsrc\s*=/i, '<script src='], [/<link[^>]+\bhref\s*=/i, '<link href='], [/https?:\/\//i, 'http(s):// 地址'],
    [/\beval\s*\(|\bnew\s+Function\b/, 'eval / new Function'], [/localStorage|sessionStorage|indexedDB|document\.cookie/, '本地存储'],
  ];
  for (const [re, msg] of banned) if (re.test(html)) issues.push(`禁止:${msg}`);
  if (shell === 'playground' && /postMessage|window\.parent|window\.top|window\.opener/.test(html)) issues.push('playground 壳禁止跨窗口访问');
  if (shell === 'lecture' && !(/window\.lecture/.test(html) && /lecture:ready/.test(html))) issues.push('lecture 壳缺 window.lecture / lecture:ready');
  return issues;
}

/** playground 机械规则:把文件放进临时目录跑 labs/playground 的校验器(--dir) */
export function playgroundRules(file) {
  const tmpRoot = join(LAB, 'dist', '.tmp-validate');
  const tmp = join(tmpRoot, '初中');
  rmSync(tmpRoot, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  copyFileSync(file, join(tmp, basename(file)));
  try {
    execFileSync('node', [PLAYGROUND_VALIDATOR, '--dir', tmpRoot], { stdio: 'pipe' });
    return [];
  } catch (e) {
    const text = String(e.stdout || '') + String(e.stderr || '');
    const lines = text.split('\n').filter((l) => /✗|✖|不通过|失败|missing|缺/.test(l) && !/个文件未通过/.test(l));
    return [lines.join(' | ') || `playground 校验器不通过:${text.slice(0, 300)}`];
  } finally {
    rmSync(tmpRoot, { recursive: true, force: true });
  }
}

export async function runtimeIssues(html, shell, actions, shot) {
  const { chromium } = requireLB('playwright');
  const issues = [];
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: shell === 'lecture' ? 480 : 375, height: 700 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    if (shell === 'lecture') {
      await page.setContent(
        '<!doctype html><body style="margin:0"><iframe id="f" sandbox="allow-scripts" style="width:480px;height:300px;border:0"></iframe>' +
        '<script>window.__ready=false;window.__errs=[];addEventListener("message",(e)=>{const d=e.data||{};if(d.type==="lecture:ready")window.__ready=true;if(d.type==="lecture:error")window.__errs.push(String(d.message));});</script></body>',
      );
      await page.evaluate((h) => { document.getElementById('f').srcdoc = h; }, html);
      const ok = await page.waitForFunction(() => window.__ready === true, undefined, { timeout: 3000 }).then(() => true).catch(() => false);
      if (!ok) issues.push('3 s 内未收到 lecture:ready');
      for (const a of actions) {
        await page.evaluate((n) => document.getElementById('f').contentWindow.postMessage({ type: 'lecture:do', name: n, params: {} }, '*'), a);
        await page.waitForTimeout(300);
      }
      if (shot) { mkdirSync(dirname(shot), { recursive: true }); await page.screenshot({ path: shot, clip: { x: 0, y: 0, width: 480, height: 300 } }); shot = null; }
      await page.evaluate(() => document.getElementById('f').contentWindow.postMessage({ type: 'lecture:unlock', params: [] }, '*'));
      await page.waitForTimeout(200);
      await page.evaluate(() => document.getElementById('f').contentWindow.postMessage({ type: 'lecture:reset' }, '*'));
      await page.waitForTimeout(300);
      const errs = await page.evaluate(() => window.__errs);
      if (errs.length) issues.push(`lecture:error:${errs.slice(0, 2).join(' | ')}`);
    } else {
      await page.setContent(html, { waitUntil: 'load' });
      await page.waitForTimeout(200);
      const hasProbe = await page.evaluate(() => typeof window.__kpProbe === 'function');
      if (!hasProbe) issues.push('缺 window.__kpProbe');
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      if (sw > 375) issues.push(`375px 下横向溢出 ${sw}px`);
      if (hasProbe) {
        const before = await page.evaluate(() => JSON.stringify(window.__kpProbe()));
        await page.click('#btnPlay');
        await page.waitForTimeout(1500);
        const during = await page.evaluate(() => JSON.stringify(window.__kpProbe()));
        if (before === during) issues.push('点「播放演示」1.5 s 后探针无变化:演示没在动');
        if (await page.$eval('#btnNext', (b) => !b.disabled)) await page.click('#btnNext');
        await page.waitForTimeout(200);
        await page.click('#btnReset');
        await page.waitForTimeout(600);
        const after = await page.evaluate(() => window.__kpProbe().stage);
        if (after !== 0) issues.push('重置后阶段未回 1');
      }
    }
    await page.waitForTimeout(200);
    if (errors.length) issues.push(`页面错误:${errors.slice(0, 3).join(' | ')}`);
    if (shot) { mkdirSync(dirname(shot), { recursive: true }); await page.screenshot({ path: shot }); }
  } finally {
    await browser.close();
  }
  return issues;
}

export async function checkFile(file, actions = ['play'], opts = {}) {
  const html = readFileSync(file, 'utf8');
  const shell = detectShell(html);
  const issues = staticIssues(html, shell);
  if (shell === 'playground') issues.push(...playgroundRules(file));
  if (!issues.length && !opts.noRuntime) {
    issues.push(...await runtimeIssues(html, shell, actions, join(LAB, 'shots', `${shell}-${basename(file, '.html')}.png`)));
  }
  return { shell, issues };
}

async function main() {
  const argv = process.argv.slice(2);
  const at = (f) => argv.indexOf(f);
  const noRuntime = at('--no-runtime') >= 0;
  const files = [];
  if (at('--file') >= 0) files.push(resolve(argv[at('--file') + 1]));
  if (at('--kind') >= 0) for (const s of ['lecture', 'playground']) files.push(join(LAB, 'dist', s, `${argv[at('--kind') + 1]}.html`));
  if (at('--all') >= 0) {
    for (const s of ['lecture', 'playground']) {
      const d = join(LAB, 'dist', s);
      if (existsSync(d)) for (const f of readdirSync(d)) if (f.endsWith('.html')) files.push(join(d, f));
    }
  }
  if (!files.length) { console.error('用法:node tools/check.mjs --file <html> | --kind <id> | --all [--no-runtime]'); process.exit(2); }
  let bad = 0;
  for (const f of files) {
    const metaPath = join(LAB, 'templates', basename(f, '.html'), 'meta.json');
    let actions = ['play'];
    if (f.includes(`${join('dist')}`) && existsSync(metaPath)) {
      const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
      actions = Object.keys(meta.actions ?? {}).length ? Object.keys(meta.actions) : ['play'];
    } else {
      const m = readFileSync(f, 'utf8').match(/<meta name="templateId" content="([^"]*)"/);
      const mp = m && m[1] ? join(LAB, 'templates', m[1], 'meta.json') : null;
      if (mp && existsSync(mp)) { const meta = JSON.parse(readFileSync(mp, 'utf8')); if (Object.keys(meta.actions ?? {}).length) actions = Object.keys(meta.actions); }
    }
    const { shell, issues } = await checkFile(f, actions, { noRuntime });
    console.log(`${issues.length ? '✗' : '✓'} [${shell}] ${f}${issues.length ? `\n    ${issues.join('\n    ')}` : ''}`);
    if (issues.length) bad++;
  }
  if (bad) process.exit(1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
