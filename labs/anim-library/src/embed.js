/* 嵌入页：一个动画、一个舞台，给知识点页、课堂、讲题白板用 iframe 嵌。
 *
 * 地址参数（? 或 # 都行）：
 *   t=<模板 id>              必填
 *   p=<参数 JSON>            可选，encodeURIComponent 过的 {...}；不给就用 preset
 *   preset=<序号>            可选，默认 0
 *   step=<序号|last>         可选，默认 last（直接显示画完的样子）；play=1 时从第 0 步播
 *   play=1                   自动从头播放
 *   skin=paper|board         舞台外观，默认 paper
 *   theme=light|dark         页面明暗，默认跟随系统
 *   bar=0 / cap=0            隐藏步骤条 / 讲解字幕（由外层自己驱动时用）
 *
 * postMessage（父页 → 嵌入页），都带 type：
 *   { type:"jy:show", template, params?, preset?, step?, play?, skin? }   换动画或换参数
 *   { type:"jy:go", step, animate? }    跳到某一步（默认带动画）
 *   { type:"jy:play" } / { type:"jy:pause" } / { type:"jy:skin", skin }
 * 嵌入页 → 父页：
 *   { type:"jy:ready" }                                       模板目录可用
 *   { type:"jy:shown", template, title, stepNames, error }    error 为 null 表示参数合法
 *   { type:"jy:size", height }                                 内容高度变了，父页据此调 iframe 高
 *
 * 模板文件按 id 从 ./templates/<id>.js 现取，只加载用到的那个。
 */
(() => {
"use strict";
const root = document.getElementById("root");
const q = new URLSearchParams(location.search + "&" + location.hash.slice(1));
const player = JY.createPlayer(root, { bare: true, skin: q.get("skin") === "board" ? "board" : "paper" });
if (q.get("bar") === "0") root.classList.add("nobar");
if (q.get("cap") === "0") root.classList.add("nocap");
if (q.get("theme") === "light" || q.get("theme") === "dark") document.documentElement.dataset.theme = q.get("theme");

const post = m => { if (parent !== window) parent.postMessage(m, "*"); };
const loading = {};
function need(id){
  if (JY.byId[id]) return Promise.resolve(JY.byId[id]);
  if (!/^[a-z0-9-]+$/.test(id)) return Promise.reject(new Error("模板 id 不合法：" + id));
  return loading[id] || (loading[id] = new Promise((ok, bad) => {
    const s = document.createElement("script"); s.src = "templates/" + id + ".js";
    s.onload = () => JY.byId[id] ? ok(JY.byId[id]) : bad(new Error("模板文件里没有 " + id));
    s.onerror = () => { delete loading[id]; bad(new Error("没有这个模板：" + id)); };
    document.head.appendChild(s);
  }));
}
function fail(msg){
  root.textContent = ""; const p = document.createElement("p"); p.className = "jy-cap err"; p.textContent = msg; root.appendChild(p);
  post({ type: "jy:shown", template: null, title: null, stepNames: [], error: msg });
}
async function show(o){
  let t; try { t = await need(o.template); } catch (e){ return fail(e.message); }
  const n = t.stepNames.length;
  let P = o.params;
  if (P && P.params && P.template) P = P.params;          // 也接受 { template, params } 整段
  if (!P){ const i = Math.max(0, Math.min(t.presets.length - 1, +o.preset || 0)); P = t.presets[i].p; }
  if (player.state.tpl !== t) player.load(t, P);
  const err = player.show(P, 0);
  if (o.skin) player.setSkin(o.skin);
  const step = o.step == null || o.step === "last" ? n - 1 : Math.max(0, Math.min(n - 1, +o.step || 0));
  if (o.play && !err){ root.querySelector(".jy-ctrl .primary").click(); }
  else player.go(step, false);
  post({ type: "jy:shown", template: t.id, title: t.title, stepNames: t.stepNames, error: err || null });
}
window.addEventListener("message", e => {
  const m = e.data; if (!m || typeof m !== "object" || typeof m.type !== "string") return;
  if (m.type === "jy:show") show(m);
  else if (!player.state.tpl) return;
  else if (m.type === "jy:go") player.go(+m.step || 0, m.animate !== false);
  else if (m.type === "jy:play"){ if (!player.state.playing) root.querySelector(".jy-ctrl .primary").click(); }
  else if (m.type === "jy:pause") player.pause();
  else if (m.type === "jy:skin") player.setSkin(m.skin === "board" ? "board" : "paper");
});
let lastH = 0;
new ResizeObserver(() => { const h = Math.ceil(document.documentElement.scrollHeight); if (h !== lastH){ lastH = h; post({ type: "jy:size", height: h }); } }).observe(document.body);
window.__embed = { show, player };
post({ type: "jy:ready" });
const t0 = q.get("t");
if (t0){ let P = null; if (q.get("p")){ try { P = JSON.parse(q.get("p")); } catch (e){ fail("参数 p 不是合法的 JSON。"); return; } }
  show({ template: t0, params: P, preset: q.get("preset"), step: q.get("step"), play: q.get("play") === "1" }); }
})();
