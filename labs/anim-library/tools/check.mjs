#!/usr/bin/env node
/* 自检：在浏览器里把每个模板的每组示例参数、每一步、动画的起点/中点/终点都画一遍。
 *   正常的示例：不许报错；标了 bad 的示例（故意给错参数）：必须给出中文错误说明。
 *   另外检查嵌入页能按地址参数和 postMessage 出图。
 * 先 node tools/build.mjs，再：
 *   node tools/check.mjs                 # 全部
 *   node tools/check.mjs math-eq-balance # 只查一个
 * 需要 Playwright（带 chromium）。本目录不装依赖；找不到时用 ANIM_REQUIRE_FROM 指向装了它的目录，
 *   如 ANIM_REQUIRE_FROM=../lecture-board/server node tools/check.mjs
 */
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
let chromium;
try { ({ chromium } = createRequire(path.join(path.resolve(process.env.ANIM_REQUIRE_FROM || ROOT), "x.js"))("playwright")); }
catch { try { ({ chromium } = await import("playwright")); } catch { console.error("找不到 playwright。用 ANIM_REQUIRE_FROM=<装了 playwright 的目录> 再跑。"); process.exit(2); } }

const only = process.argv[2];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const pageErrors = []; page.on("pageerror", e => pageErrors.push(String(e)));
await page.goto(pathToFileURL(path.join(DIST, "index.html")).href);
await page.waitForFunction(() => window.__gallery);

const res = await page.evaluate(only => {
  const out = { templates: 0, frames: 0, fail: [] };
  const p = window.__gallery.player;
  for (const t of window.__gallery.list){
    if (only && t.id !== only) continue;
    out.templates++; p.load(t);
    t.presets.forEach((pr, i) => {
      for (let s = 0; s < t.stepNames.length; s++) for (const k of [0, 0.5, 1]){
        window.__jyErrors = [];
        const err = p.show(i, s, k); out.frames++;
        if (pr.bad){ if (!err) out.fail.push(`${t.id} 「${pr.name}」是错误示例，却没有报错`); return; }
        if (err) { out.fail.push(`${t.id} 「${pr.name}」参数被拒：${err}`); return; }
        if (window.__jyErrors.length) { out.fail.push(`${t.id} 「${pr.name}」第 ${s + 1} 步 k=${k}：${window.__jyErrors[0].split("\n")[0]}`); return; }
        if (!p.svg.querySelector("*")) { out.fail.push(`${t.id} 「${pr.name}」第 ${s + 1} 步画面是空的`); return; }
      }
    });
  }
  return out;
}, only);

/* 嵌入页：地址参数 + postMessage 各试一次 */
const ids = await page.evaluate(() => window.__gallery.list.map(t => t.id));
const probe = only || ids[0];
const emb = await browser.newPage();
emb.on("pageerror", e => pageErrors.push("embed: " + e));
await emb.goto(pathToFileURL(path.join(DIST, "embed.html")).href + `?t=${probe}&preset=0`);
await emb.waitForFunction(() => window.__embed && window.__embed.player.state.tpl);
const e1 = await emb.evaluate(() => ({ id: window.__embed.player.state.tpl.id, err: window.__embed.player.state.error, n: window.__embed.player.svg.querySelectorAll("*").length }));
if (e1.id !== probe || e1.err || !e1.n) res.fail.push(`嵌入页按地址参数出图失败：${JSON.stringify(e1)}`);
const other = ids.find(id => id !== probe) || probe;
await emb.evaluate(id => window.postMessage({ type: "jy:show", template: id, preset: 0 }, "*"), other);
await emb.waitForFunction(id => window.__embed.player.state.tpl && window.__embed.player.state.tpl.id === id, other, { timeout: 5000 }).catch(() => res.fail.push("嵌入页没响应 postMessage jy:show"));
await emb.evaluate(() => window.postMessage({ type: "jy:show", template: "no-such-template" }, "*"));
await emb.waitForTimeout(300);
if (!(await emb.evaluate(() => document.querySelector(".jy-cap.err")?.textContent || ""))) res.fail.push("嵌入页对不存在的模板没有给出错误");

await browser.close();
for (const e of pageErrors) res.fail.push("页面异常：" + e);
console.log(`查了 ${res.templates} 个模板、${res.frames} 帧。`);
if (res.fail.length){ console.log(`有 ${res.fail.length} 处问题：`); res.fail.slice(0, 50).forEach(f => console.log("  - " + f)); process.exit(1); }
console.log("全部通过。");
