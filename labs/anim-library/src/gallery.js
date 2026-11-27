(() => {
"use strict";
const $ = id => document.getElementById(id);
const ORDER = window.JY_ORDER || JY.templates.map(t => t.id);   // 显示顺序：src/order.json，build 时注入
const list = ORDER.map(id => JY.byId[id]).filter(Boolean);
const player = JY.createPlayer($("root"), {});
let current = null, skin = "paper";
const subjects = [...new Set(list.map(t => t.subject))];
$("lead").textContent = `${subjects.join("、")}共 ${list.length} 个动画模板。左边选一个，逐步播放；右边换数字，看同一个模板怎么适应不同的题。`;

function groups(filter){
  const out = [];
  for (const t of list){
    if (filter && !(t.title + " " + t.module + " " + t.kps.join(" ") + " " + (t.desc || "")).toLowerCase().includes(filter)) continue;
    let s = out.find(x => x.subject === t.subject); if (!s) out.push(s = { subject: t.subject, mods: [] });
    let m = s.mods.find(x => x.name === t.module); if (!m) s.mods.push(m = { name: t.module, items: [] });
    m.items.push(t);
  }
  return out;
}
function drawTree(){
  const f = $("q").value.trim().toLowerCase(), g = groups(f), tree = $("tree"); tree.innerHTML = "";
  if (!g.length){ tree.innerHTML = '<p class="none">没有找到。换个词试试。</p>'; return; }
  for (const s of g){
    if (subjects.length > 1){ const h = document.createElement("h2"); h.textContent = s.subject; tree.appendChild(h); }
    for (const m of s.mods){
      const d = document.createElement("details"); d.open = !!f || (current && m.items.includes(current));
      const sum = document.createElement("summary"); sum.innerHTML = `${m.name}<span>${m.items.length}</span>`; d.appendChild(sum);
      const ul = document.createElement("ul");
      for (const t of m.items){ const li = document.createElement("li"), b = document.createElement("button"); b.type = "button"; b.textContent = t.title;
        if (t === current) b.setAttribute("aria-current", "true"); b.addEventListener("click", () => select(t, true)); li.appendChild(b); ul.appendChild(li); }
      d.appendChild(ul); tree.appendChild(d);
    }
  }
}
function drawPick(){
  const p = $("pick"); p.innerHTML = "";
  for (const s of groups("")) for (const m of s.mods){ const og = document.createElement("optgroup"); og.label = (subjects.length > 1 ? s.subject + " · " : "") + m.name;
    for (const t of m.items){ const o = document.createElement("option"); o.value = t.id; o.textContent = t.title; og.appendChild(o); } p.appendChild(og); }
}
function select(t, push){
  current = t; player.load(t); player.setSkin(skin);
  $("t-title").textContent = t.title; $("t-meta").textContent = `${t.subject} · ${t.module}`; $("t-desc").textContent = t.desc || "";
  $("pick").value = t.id; drawTree();
  if (push) history.replaceState(null, "", "#" + t.id);
}
const setSkin = name => { skin = name; player.setSkin(name);
  $("skin-paper").setAttribute("aria-pressed", String(name === "paper")); $("skin-board").setAttribute("aria-pressed", String(name === "board")); };
$("skin-paper").addEventListener("click", () => setSkin("paper")); $("skin-board").addEventListener("click", () => setSkin("board"));
$("q").addEventListener("input", drawTree);
$("pick").addEventListener("change", e => select(JY.byId[e.target.value], true));
window.addEventListener("hashchange", () => { const t = JY.byId[location.hash.slice(1)]; if (t && t !== current) select(t, false); });
drawPick();
select(JY.byId[location.hash.slice(1)] || list[0], false);
window.__gallery = { select: id => select(JY.byId[id], false), setSkin, player, list };
})();
