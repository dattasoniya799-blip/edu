#!/usr/bin/env node
/* 构建教学动画库。零依赖：node tools/build.mjs
 *
 * 输入 src/：jy.css、jy.js（公共库与播放器）、templates/<学科>/<id>.js（每个模板一个文件）、
 *           order.json（总览页的显示顺序）、gallery.*（总览页）、embed.*（嵌入页）。
 * 输出 dist/：
 *   index.html      总览页，单文件，双击就能离线打开
 *   embed.html      嵌入页，按 id 现取 templates/<id>.js，给 iframe 用（用法见 src/embed.js 顶部）
 *   templates/      每个模板一个 js，平铺
 *   catalog.json    模板目录：学科、模块、知识点、参数说明、步骤、示例参数。给 AI 选模板、填参数用
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src"), DIST = path.join(ROOT, "dist");
const read = f => fs.readFileSync(path.join(SRC, f), "utf8");

/* 1. 收集模板文件 */
const files = {};
for (const sub of fs.readdirSync(path.join(SRC, "templates")).sort()){
  const dir = path.join(SRC, "templates", sub); if (!fs.statSync(dir).isDirectory()) continue;
  for (const f of fs.readdirSync(dir).sort()) if (f.endsWith(".js")) {
    const id = f.slice(0, -3);
    if (files[id]) throw new Error(`模板文件重名：${id}`);
    files[id] = path.join(dir, f);
  }
}

/* 2. 在一个假的 window 里跑 jy.js 和全部模板，拿到注册信息（不画图） */
const ctx = { console, window: {}, matchMedia: () => ({ matches: false }) };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(read("jy.js"), ctx, { filename: "jy.js" });
const JY = ctx.JY;
for (const [id, f] of Object.entries(files)){
  const before = JY.templates.length;
  vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: path.relative(ROOT, f) });
  const added = JY.templates.slice(before);
  if (added.length !== 1 || added[0].id !== id) throw new Error(`${path.relative(ROOT, f)} 必须恰好注册一个 id 为 ${id} 的模板（实际：${added.map(t => t.id).join("、") || "没有"}）`);
}

/* 3. 显示顺序：order.json 里的在前，没列进去的按学科、文件名排在后面并提示 */
const order = JSON.parse(read("order.json"));
const unknown = order.filter(id => !files[id]);
if (unknown.length) throw new Error(`order.json 里有不存在的模板：${unknown.join("、")}`);
const extra = Object.keys(files).filter(id => !order.includes(id));
if (extra.length) console.warn(`提示：这些模板没写进 src/order.json，排在最后：${extra.join("、")}`);
const ids = [...order, ...extra];

/* 4. 写 dist */
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, "templates"), { recursive: true });
const fill = (tpl, map) => tpl.replace(/\/\*@([\w.]+)\*\/|<!--@([\w.]+)-->/g, (m, a, b) => { const k = a || b; if (!(k in map)) throw new Error("未知占位：" + k); return map[k]; });
const body = id => fs.readFileSync(files[id], "utf8").trimEnd();
const common = { "jy.css": read("jy.css").trimEnd(), "jy.js": read("jy.js").trimEnd() };

fs.writeFileSync(path.join(DIST, "index.html"), fill(read("gallery.html"), { ...common,
  "gallery.css": read("gallery.css").trimEnd(), "gallery.js": read("gallery.js").trimEnd(),
  "order.json": JSON.stringify(ids), templates: ids.map(body).join("\n\n") }));
fs.writeFileSync(path.join(DIST, "embed.html"), fill(read("embed.html"), { ...common, "embed.js": read("embed.js").trimEnd() }));
for (const id of ids) fs.copyFileSync(files[id], path.join(DIST, "templates", id + ".js"));

const pick = (o, ks) => Object.fromEntries(ks.filter(k => o[k] != null).map(k => [k, o[k]]));
const byId = Object.fromEntries(JY.templates.map(t => [t.id, t]));
const catalog = {
  version: new Date().toISOString().slice(0, 10),
  count: ids.length,
  usage: "选一个 template，按 params 的说明填参数，交给 embed.html（?t=<id>&p=<JSON>）或 postMessage {type:'jy:show', template, params}。画法、布局、计算都在模板里，只填参数。",
  templates: ids.map(id => { const t = byId[id]; return {
    id, subject: t.subject, module: t.module, title: t.title, desc: t.desc, kps: t.kps,
    steps: t.stepNames,
    params: t.params.map(p => pick(p, ["key", "label", "type", "desc", "optional", "min", "max", "step", "unit", "values", "names"])),
    examples: t.presets.filter(p => !p.bad).map(p => ({ name: p.name, params: p.p })),
  }; }),
};
fs.writeFileSync(path.join(DIST, "catalog.json"), JSON.stringify(catalog, null, 1) + "\n");

const count = s => ids.filter(id => byId[id].subject === s).length;
console.log(`构建完成：${ids.length} 个模板（数学 ${count("数学")}、物理 ${count("物理")}、化学 ${count("化学")}）→ ${path.relative(process.cwd(), DIST) || "dist"}/`);
