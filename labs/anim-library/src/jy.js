/* 鲸云教学动画 · 公共库 jy.js
 * 提供：画图小工具（S / T / arrow / 几何标记 / 坐标系）、几何计算（JY.geo）、参数校验、播放器。
 * 模板文件只做一件事：JY.register({...})。模板里不要直接操作 document，也不要自己写样式。
 */
(function(){
"use strict";
const NS = "http://www.w3.org/2000/svg";
const REDUCED = typeof window !== "undefined" && window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
const W = 960, H = 600;

/* ---------- 基础 ---------- */
const COLORS = new Set(["bg","grid","ink","main","key","aux","ok","alt","mainS","keyS","okS","altS","liquid","soft","obj","shade","aH","aO","aC","aN","aCl","tH","tX"]);
const col = v => COLORS.has(v) ? `var(--s-${v})` : v;
function S(p, tag, a){
  const e = document.createElementNS(NS, tag);
  for (const k in a){ const v = a[k]; if (v == null) continue;
    if (k === "stroke" || k === "fill") e.style[k] = col(v);
    else e.setAttribute(k, v); }
  p.appendChild(e); return e;
}
/* 文字。写法：`x` 斜体字母，_{下标}，^{上标}，其余正体。
 * o: { size=20, anchor="start"|"middle"|"end", fill="ink", weight=400, opacity, halo=true, haloW=5, rotate } */
function T(p, x, y, s, o = {}){
  const size = o.size || 20;
  const t = S(p, "text", { x, y, "text-anchor": o.anchor || "start", "font-size": size, fill: o.fill || "ink",
    opacity: o.opacity, "font-weight": o.weight || 400 });
  t.style.fontFamily = "var(--font-fig)";
  if (o.rotate) t.setAttribute("transform", `rotate(${o.rotate} ${x} ${y})`);
  if (o.halo !== false){ t.style.paintOrder = "stroke"; t.style.stroke = "var(--s-bg)"; t.style.strokeWidth = (o.haloW || 5) + "px"; t.style.strokeLinejoin = "round"; }
  let shift = 0;
  const push = (txt, italic, lvl) => {
    if (!txt) return;
    const ts = S(t, "tspan", {}); ts.textContent = txt;
    if (italic) ts.setAttribute("font-style", "italic");
    const target = lvl === 1 ? -size * 0.36 : lvl === -1 ? size * 0.2 : 0;
    if (target !== shift) ts.setAttribute("dy", target - shift);
    shift = target;
    if (lvl) ts.setAttribute("font-size", size * 0.68);
  };
  const re = /`([^`]*)`|_\{([^}]*)\}|\^\{([^}]*)\}|([^`_^]+|[_^])/g; let m;
  s = String(s);
  while ((m = re.exec(s))){
    if (m[1] != null) push(m[1], true, 0);
    else if (m[2] != null) push(m[2], false, -1);
    else if (m[3] != null) push(m[3], false, 1);
    else push(m[4], false, 0);
  }
  if (shift !== 0){ const ts = S(t, "tspan", { dy: -shift }); ts.textContent = "​"; }
  return t;
}
/* 竖式分数（画在舞台上）。x 是分数中心，y 是分数线的位置。返回占用宽度 */
function fracT(p, x, y, top, bot, o = {}){
  const size = o.size || 20, g = S(p, "g", { opacity: o.opacity });
  const a = T(g, x, y - size * 0.32, top, { ...o, size, anchor: "middle", opacity: null });
  const b = T(g, x, y + size * 0.95, bot, { ...o, size, anchor: "middle", opacity: null });
  let w = size * 0.62 * Math.max(String(top).replace(/[`_^{}]/g, "").length, String(bot).replace(/[`_^{}]/g, "").length) + 6;
  try { w = Math.max(a.getComputedTextLength(), b.getComputedTextLength()) + 6; } catch (e) {}
  S(g, "line", { x1: x - w / 2, y1: y, x2: x + w / 2, y2: y, stroke: o.fill || "ink", "stroke-width": Math.max(1.4, size / 13) });
  return w;
}
function arrow(p, x1, y1, x2, y2, color = "ink", w = 3.5, o = {}){
  const len = Math.hypot(x2 - x1, y2 - y1); if (len < 1) return null;
  const g = S(p, "g", { opacity: o.opacity });
  const head = Math.min(o.head || 13, len * 0.6), ang = Math.atan2(y2 - y1, x2 - x1);
  const bx = x2 - Math.cos(ang) * head * 0.8, by = y2 - Math.sin(ang) * head * 0.8;
  S(g, "line", { x1, y1, x2: bx, y2: by, stroke: color, "stroke-width": w, "stroke-linecap": "round", "stroke-dasharray": o.dash });
  const a1 = ang + 2.62, a2 = ang - 2.62, h = head * 1.1;
  S(g, "polygon", { points: `${x2},${y2} ${x2 + Math.cos(a1) * h},${y2 + Math.sin(a1) * h} ${x2 + Math.cos(a2) * h},${y2 + Math.sin(a2) * h}`, fill: color });
  return g;
}
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
/* 第 i 步引入的元素现在出现了多少：0 还没到，1 已完成 */
const vis = (s, k, i) => s > i ? 1 : s === i ? k : 0;
/* 一步之内再分段：k 走到 [a,b] 这一段的进度 */
const sub = (k, a, b) => clamp((k - a) / (b - a), 0, 1);
function sci(x){ if (x === 0) return "0"; const e = Math.floor(Math.log10(Math.abs(x))); const m = x / 10 ** e; return `${num(m)}×10<sup>${String(e).replace("-", "−")}</sup>`; }
function num(n, d = 2){ const r = Math.round(n * 10 ** d) / 10 ** d; const s = String(Object.is(r, -0) ? 0 : r); return s.replace("-", "−"); }
/* 有理数近似：能化成分母不超过 maxDen 的分数就返回 {n,d}（d>0），否则 null */
function rat(x, maxDen = 12){
  for (let d = 1; d <= maxDen; d++){ const n = Math.round(x * d); if (Math.abs(x - n / d) < 1e-9) return { n, d }; }
  return null;
}
/* 数字写成“−3/2”这样的行内分数；不是简单分数就按小数 */
function numFrac(x, maxDen = 12){ const r = rat(x, maxDen); if (!r) return num(x); if (r.d === 1) return num(r.n); return (r.n < 0 ? "−" : "") + Math.abs(r.n) + "/" + r.d; }
/* 讲解字幕里用的竖式分数（HTML） */
/* 讲解字幕里带横线的根号（HTML）：sqrtH(2) → √2，sqrtH("3² + 1²") */
const sqrtH = x => `<span class="sqrt">√<span>${x}</span></span>`;
const fracH = (a, b) => `<span class="frac"><span>${a}</span><span>${b}</span></span>`;
/* 讲解字幕里的数：简单分数用竖式，其余用小数 */
function numH(x, maxDen = 12){ const r = rat(x, maxDen); if (!r) return num(x); if (r.d === 1) return num(r.n); return (r.n < 0 ? "−" : "") + fracH(Math.abs(r.n), r.d); }
let _uid = 0; const uid = (p = "jy") => p + "-" + (++_uid);

/* ---------- 几何计算（点一律是 [x, y] 数组） ---------- */
const geo = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1]],
  mul: (a, k) => [a[0] * k, a[1] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1],
  cross: (a, b) => a[0] * b[1] - a[1] * b[0],
  len: a => Math.hypot(a[0], a[1]),
  dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
  unit: a => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; },
  mid: (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
  /* 绕 o 旋转 rad 弧度。数学坐标（y 向上）里正角是逆时针；屏幕坐标（y 向下）里正角看起来是顺时针 */
  rot: (p, o, rad) => { const c = Math.cos(rad), s = Math.sin(rad), x = p[0] - o[0], y = p[1] - o[1]; return [o[0] + x * c - y * s, o[1] + x * s + y * c]; },
  /* p 到直线 ab 的垂足 */
  foot: (p, a, b) => { const d = [b[0] - a[0], b[1] - a[1]], t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1); return [a[0] + d[0] * t, a[1] + d[1] * t]; },
  /* p 关于直线 ab 的对称点 */
  reflect: (p, a, b) => { const f = geo.foot(p, a, b); return [2 * f[0] - p[0], 2 * f[1] - p[1]]; },
  /* 直线 ab 与直线 cd 的交点；平行返回 null */
  inter: (a, b, c, d) => { const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0]; if (Math.abs(den) < 1e-12) return null;
    const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den; return [a[0] + r[0] * t, a[1] + r[1] * t]; },
  /* 直线 ab 与圆 (o, r) 的交点：0、1 或 2 个，按从 a 到 b 的方向排序 */
  lineCircle: (a, b, o, r) => { const f = geo.foot(o, a, b), d = geo.dist(f, o); if (d > r + 1e-9) return []; const u = geo.unit(geo.sub(b, a)), h = Math.sqrt(Math.max(0, r * r - d * d));
    return h < 1e-9 ? [f] : [[f[0] - u[0] * h, f[1] - u[1] * h], [f[0] + u[0] * h, f[1] + u[1] * h]]; },
  /* 两圆交点：0、1 或 2 个 */
  circleCircle: (o1, r1, o2, r2) => { const d = geo.dist(o1, o2); if (d < 1e-12 || d > r1 + r2 + 1e-9 || d < Math.abs(r1 - r2) - 1e-9) return [];
    const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - a * a)), u = geo.unit(geo.sub(o2, o1)), m = [o1[0] + u[0] * a, o1[1] + u[1] * a];
    return h < 1e-9 ? [m] : [[m[0] - u[1] * h, m[1] + u[0] * h], [m[0] + u[1] * h, m[1] - u[0] * h]]; },
  centroid: pts => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length],
  /* 三角形内心、外心、垂心 */
  incenter: (A, B, C) => { const a = geo.dist(B, C), b = geo.dist(C, A), c = geo.dist(A, B), s = a + b + c; return [(a * A[0] + b * B[0] + c * C[0]) / s, (a * A[1] + b * B[1] + c * C[1]) / s]; },
  circumcenter: (A, B, C) => { const d = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1])); if (Math.abs(d) < 1e-12) return null;
    const a2 = A[0] * A[0] + A[1] * A[1], b2 = B[0] * B[0] + B[1] * B[1], c2 = C[0] * C[0] + C[1] * C[1];
    return [(a2 * (B[1] - C[1]) + b2 * (C[1] - A[1]) + c2 * (A[1] - B[1])) / d, (a2 * (C[0] - B[0]) + b2 * (A[0] - C[0]) + c2 * (B[0] - A[0])) / d]; },
  orthocenter: (A, B, C) => { const o = geo.circumcenter(A, B, C); return o && [A[0] + B[0] + C[0] - 2 * o[0], A[1] + B[1] + C[1] - 2 * o[1]]; },
  /* ∠AOB 的大小（度，0–180） */
  angle: (A, O, B) => { const u = geo.sub(A, O), v = geo.sub(B, O); return Math.acos(clamp(geo.dot(u, v) / (geo.len(u) * geo.len(v) || 1), -1, 1)) * 180 / Math.PI; },
  area: pts => { let s = 0; for (let i = 0; i < pts.length; i++){ const p = pts[i], q = pts[(i + 1) % pts.length]; s += p[0] * q[1] - q[0] * p[1]; } return Math.abs(s) / 2; },
  rad: d => d * Math.PI / 180, deg: r => r * 180 / Math.PI
};

/* ---------- 几何画法（屏幕坐标，点是 [x, y]） ---------- */
function dot(g, p, o = {}){
  const r = o.r == null ? 5 : o.r;
  return o.hollow ? S(g, "circle", { cx: p[0], cy: p[1], r, fill: "bg", stroke: o.color || "ink", "stroke-width": o.width || 3, opacity: o.opacity })
    : S(g, "circle", { cx: p[0], cy: p[1], r, fill: o.color || "ink", opacity: o.opacity });
}
/* 线段。progress<1 时只画出前一部分（用于“画线”动画） */
function seg(g, a, b, o = {}){
  const t = o.progress == null ? 1 : clamp(o.progress, 0, 1); if (t <= 0) return null;
  return S(g, "line", { x1: a[0], y1: a[1], x2: lerp(a[0], b[0], t), y2: lerp(a[1], b[1], t), stroke: o.color || "ink", "stroke-width": o.width || 2.6,
    "stroke-linecap": "round", "stroke-dasharray": o.dash === true ? "9 7" : o.dash, opacity: o.opacity });
}
/* 把过 a、b 的直线延长到 box=[x0,y0,x1,y1] 的边界，返回两个端点（没有穿过返回 null） */
function extend(a, b, box = [0, 0, W, H]){
  const [x0, y0, x1, y1] = box, dx = b[0] - a[0], dy = b[1] - a[1]; let t0 = -Infinity, t1 = Infinity;
  const clip = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const r = q / p; if (p < 0){ if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } return true; };
  if (!(clip(-dx, a[0] - x0) && clip(dx, x1 - a[0]) && clip(-dy, a[1] - y0) && clip(dy, y1 - a[1]))) return null;
  return [[a[0] + dx * t0, a[1] + dy * t0], [a[0] + dx * t1, a[1] + dy * t1]];
}
function poly(g, pts, o = {}){
  return S(g, o.close === false ? "polyline" : "polygon", { points: pts.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), fill: o.fill || "none",
    stroke: o.stroke === undefined ? "ink" : o.stroke, "stroke-width": o.width || 2.6, "stroke-linejoin": "round", "stroke-linecap": "round", "stroke-dasharray": o.dash === true ? "9 7" : o.dash,
    opacity: o.opacity, "fill-opacity": o.fillOpacity });
}
/* 圆。progress<1 时从 start 角（度，屏幕上 0 朝右、顺时针为正）开始画出一部分 */
function circle(g, c, r, o = {}){
  const t = o.progress == null ? 1 : clamp(o.progress, 0, 1); if (t <= 0 || r <= 0) return null;
  const a = { fill: o.fill || "none", stroke: o.stroke === undefined ? "ink" : o.stroke, "stroke-width": o.width || 2.6, opacity: o.opacity, "fill-opacity": o.fillOpacity, "stroke-dasharray": o.dash === true ? "9 7" : o.dash };
  if (t >= 1) return S(g, "circle", { cx: c[0], cy: c[1], r, ...a });
  return arc(g, c, r, o.start || 0, (o.start || 0) + 360 * t, { ...o, color: o.stroke === undefined ? "ink" : o.stroke });
}
/* 圆弧：从 a0 到 a1（度，屏幕角：0 朝右，90 朝下）。a1>a0 时顺时针画 */
function arc(g, c, r, a0, a1, o = {}){
  if (Math.abs(a1 - a0) >= 359.999) a1 = a0 + (a1 > a0 ? 359.99 : -359.99);
  const p = a => [c[0] + r * Math.cos(a * Math.PI / 180), c[1] + r * Math.sin(a * Math.PI / 180)], s = p(a0), e = p(a1);
  const d = `M${s[0].toFixed(2)} ${s[1].toFixed(2)}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 1 : 0} ${e[0].toFixed(2)} ${e[1].toFixed(2)}` + (o.sector ? `L${c[0]} ${c[1]}Z` : "");
  return S(g, "path", { d, fill: o.fill || "none", stroke: o.color === undefined ? "ink" : o.color, "stroke-width": o.width || 2.6, "stroke-linecap": "round", "stroke-linejoin": "round",
    "stroke-dasharray": o.dash === true ? "9 7" : o.dash, opacity: o.opacity, "fill-opacity": o.fillOpacity });
}
/* 角的弧形标记：∠AOB（取小于 180° 的那一侧）。o: { r=26, color="key", width=2.2, fill, label, labelSize=17, labelR, double, progress } 返回 {deg, mid:[方向单位向量]} */
function angleMark(g, A, O, B, o = {}){
  const a0 = Math.atan2(A[1] - O[1], A[0] - O[0]), a1 = Math.atan2(B[1] - O[1], B[0] - O[0]);
  let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  const t = o.progress == null ? 1 : clamp(o.progress, 0, 1), r = o.r || 26, color = o.color || "key", degv = Math.abs(d) * 180 / Math.PI;
  const mid = [Math.cos(a0 + d / 2), Math.sin(a0 + d / 2)];
  if (t <= 0) return { deg: degv, mid };
  const A0 = a0 * 180 / Math.PI, A1 = (a0 + d * t) * 180 / Math.PI;
  if (o.fill) arc(g, O, r, A0, A1, { color: "none", fill: o.fill, sector: true, opacity: o.opacity, fillOpacity: o.fillOpacity });
  arc(g, O, r, A0, A1, { color, width: o.width || 2.2, opacity: o.opacity });
  if (o.double) arc(g, O, r + 5, A0, A1, { color, width: o.width || 2.2, opacity: o.opacity });
  if (o.label != null && t > 0.5){ const lr = o.labelR || r + (o.labelSize || 17) * 0.95 + (o.double ? 5 : 0), ls = o.labelSize || 17;
    T(g, O[0] + mid[0] * lr, O[1] + mid[1] * lr + ls * 0.35, o.label, { size: ls, anchor: "middle", fill: color, opacity: (o.opacity == null ? 1 : o.opacity) * sub(t, 0.5, 1) }); }
  return { deg: degv, mid };
}
/* 直角标记：顶点 O，两边方向分别指向 A、B */
function rightAngle(g, A, O, B, o = {}){
  const s = o.size || 13, u = geo.unit(geo.sub(A, O)), v = geo.unit(geo.sub(B, O));
  const p1 = [O[0] + u[0] * s, O[1] + u[1] * s], p2 = [p1[0] + v[0] * s, p1[1] + v[1] * s], p3 = [O[0] + v[0] * s, O[1] + v[1] * s];
  return poly(g, [p1, p2, p3], { close: false, stroke: o.color || "ink", width: o.width || 1.8, opacity: o.opacity });
}
/* 等长标记：在线段 ab 中点画 n 道小短线 */
function tick(g, a, b, n = 1, o = {}){
  const m = geo.mid(a, b), u = geo.unit(geo.sub(b, a)), v = [-u[1], u[0]], s = o.size || 7, gap = 5, gg = S(g, "g", { opacity: o.opacity });
  for (let i = 0; i < n; i++){ const off = (i - (n - 1) / 2) * gap, c = [m[0] + u[0] * off, m[1] + u[1] * off];
    S(gg, "line", { x1: c[0] - v[0] * s + u[0] * 2, y1: c[1] - v[1] * s + u[1] * 2, x2: c[0] + v[0] * s - u[0] * 2, y2: c[1] + v[1] * s - u[1] * 2, stroke: o.color || "ink", "stroke-width": o.width || 2, "stroke-linecap": "round" }); }
  return gg;
}
/* 平行标记：在线段 ab 中点画 n 个小箭头 */
function parMark(g, a, b, n = 1, o = {}){
  const m = geo.mid(a, b), u = geo.unit(geo.sub(b, a)), v = [-u[1], u[0]], s = o.size || 7, gg = S(g, "g", { opacity: o.opacity });
  for (let i = 0; i < n; i++){ const off = (i - (n - 1) / 2) * 8, c = [m[0] + u[0] * off, m[1] + u[1] * off];
    poly(gg, [[c[0] - u[0] * s + v[0] * s * 0.7, c[1] - u[1] * s + v[1] * s * 0.7], c, [c[0] - u[0] * s - v[0] * s * 0.7, c[1] - u[1] * s - v[1] * s * 0.7]], { close: false, stroke: o.color || "ink", width: o.width || 2 }); }
  return gg;
}
/* 给点写标注。位置 = 点 + 方向 × 距离。方向可以直接给 dir:[dx,dy]，或给 away:[x,y]（背离这个点，常用图形重心） */
function labelPt(g, p, text, o = {}){
  let d = o.dir || (o.away ? geo.sub(p, o.away) : [0, -1]); d = geo.unit(d); if (!isFinite(d[0]) || (d[0] === 0 && d[1] === 0)) d = [0, -1];
  const size = o.size || 20, dist = o.dist == null ? 17 : o.dist;
  return T(g, p[0] + d[0] * dist, p[1] + d[1] * dist + size * 0.35, text, { size, anchor: "middle", fill: o.fill || "ink", weight: o.weight, opacity: o.opacity, halo: o.halo });
}
/* 给线段写标注（长度、名称）。side=1 写在从 a 看向 b 的左手侧（屏幕上），-1 写在另一侧 */
function labelSeg(g, a, b, text, o = {}){
  const m = geo.lerp(a, b, o.t == null ? 0.5 : o.t), u = geo.unit(geo.sub(b, a)), side = o.side || 1, v = [u[1] * side, -u[0] * side], size = o.size || 18, dist = o.dist == null ? 15 : o.dist;
  return T(g, m[0] + v[0] * dist, m[1] + v[1] * dist + size * 0.35, text, { size, anchor: "middle", fill: o.fill || "ink", weight: o.weight, opacity: o.opacity });
}
/* 给点的名字找一个空的方向：p 是这个点，others 是从它连出去的线的另一端（或附近要避开的点）。返回单位向量，指向这些方向之间最大的空隙。
 * 用法：labelPt(g, A, "`A`", { dir: freeDir(A, [B, C, D]) }) */
function freeDir(p, others){
  const as = others.map(q => Math.atan2(q[1] - p[1], q[0] - p[0])).filter(a => isFinite(a)).sort((a, b) => a - b);
  if (!as.length) return [0, -1];
  let best = 0, at = as[0] + Math.PI;
  for (let i = 0; i < as.length; i++){ const a = as[i], b = i + 1 < as.length ? as[i + 1] : as[0] + 2 * Math.PI; if (b - a > best){ best = b - a; at = (a + b) / 2; } }
  return [Math.cos(at), Math.sin(at)];
}
/* 强调：从一个点扩散开的圆环，k 从 0 到 1 */
function pulse(g, p, k, color = "key", r = 8){ if (k <= 0 || k >= 1) return; S(g, "circle", { cx: p[0], cy: p[1], r: r + 18 * k, fill: "none", stroke: color, "stroke-width": 2, opacity: 1 - k }); }
/* 一组点等比缩放进 box（数学坐标 y 向上 → 屏幕坐标）。返回 { P(pt)->[x,y], u, sx, sy } */
function fitPoints(pts, box = [80, 70, 880, 560], o = {}){
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (x1 - x0 < 1e-9){ x0 -= 1; x1 += 1; } if (y1 - y0 < 1e-9){ y0 -= 1; y1 += 1; }
  const u = Math.min((box[2] - box[0]) / (x1 - x0), (box[3] - box[1]) / (y1 - y0), o.maxU || Infinity);
  const mx = (box[0] + box[2]) / 2, my = (box[1] + box[3]) / 2, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const sx = x => mx + (x - cx) * u, sy = y => my - (y - cy) * u;
  return { u, sx, sy, P: p => [sx(p[0]), sy(p[1])] };
}
/* 说明卡片（舞台上的一块文字区，背景略深）。返回内容组，原点在卡片左上角内边距处 */
function card(g, x, y, w, h, o = {}){
  const gg = S(g, "g", { opacity: o.opacity });
  S(gg, "rect", { x, y, width: w, height: h, rx: 10, fill: o.fill || "soft", stroke: o.stroke || "none", "stroke-width": 2 });
  return gg;
}
function errorCard(g, msg){
  S(g, "rect", { x: 170, y: 190, width: 620, height: 220, rx: 14, fill: "soft", stroke: "key", "stroke-width": 2.5, "stroke-dasharray": "10 7" });
  T(g, 480, 246, "这组参数画不出来", { size: 26, anchor: "middle", fill: "key", weight: 600, halo: false });
  const lines = []; let cur = "";
  for (const ch of String(msg)){ cur += ch; if (cur.length >= 27 && /[，。；、：,.; ]/.test(ch) || cur.length >= 31){ lines.push(cur); cur = ""; } }
  if (cur) lines.push(cur);
  lines.slice(0, 4).forEach((l, i) => T(g, 480, 292 + i * 30, l, { size: 19, anchor: "middle", halo: false }));
}

/* ---------- 平面直角坐标系 ---------- */
function niceStep(pxPerUnit, minPx){ const raw = minPx / pxPerUnit; const e = Math.pow(10, Math.floor(Math.log10(raw))); const m = raw / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; }
/* o: { xmin, xmax, ymin, ymax, box=[70,64,910,572], equal=true }。equal=true 时两轴单位长度相同（函数图象默认）。
 * 返回对象：sx/sy 把数学坐标变成屏幕坐标；xl/xr/yb/yt 是实际可见范围；grid/axes/plot/clip 负责画。 */
function plane(o){
  const [X0, Y0, X1, Y1] = o.box || [70, 64, 910, 572];
  let ux = (X1 - X0) / (o.xmax - o.xmin), uy = (Y1 - Y0) / (o.ymax - o.ymin);
  if (o.equal !== false) ux = uy = Math.min(ux, uy);
  const cx = (o.xmin + o.xmax) / 2, cy = (o.ymin + o.ymax) / 2, mx = (X0 + X1) / 2, my = (Y0 + Y1) / 2;
  const sx = x => mx + (x - cx) * ux, sy = y => my - (y - cy) * uy;
  const xl = cx - (X1 - X0) / 2 / ux, xr = cx + (X1 - X0) / 2 / ux, yb = cy - (Y1 - Y0) / 2 / uy, yt = cy + (Y1 - Y0) / 2 / uy;
  const ax0 = clamp(sy(0), Y0, Y1), ay0 = clamp(sx(0), X0, X1); // 坐标轴在屏幕上的位置
  const tx = o.tickX || niceStep(ux, o.equal !== false ? 30 : 40), ty = o.tickY || niceStep(uy, 30);
  const pl = { sx, sy, ux, uy, u: ux, xl, xr, yb, yt, X0, Y0, X1, Y1, tickX: tx, tickY: ty,
    P: p => [sx(p[0]), sy(p[1])],
    inside: (x, y, m = 0) => sx(x) >= X0 + m && sx(x) <= X1 - m && sy(y) >= Y0 + m && sy(y) <= Y1 - m,
    /* 方格 */
    grid(g, q = {}){ const gg = S(g, "g", { opacity: q.opacity }); const gx = q.stepX || (ux >= 14 && tx >= 1 ? Math.min(tx, 1) : tx), gy = q.stepY || (uy >= 14 && ty >= 1 ? Math.min(ty, 1) : ty);
      for (let i = Math.ceil(xl / gx - 1e-9); i * gx <= xr + 1e-9; i++) S(gg, "line", { x1: sx(i * gx), y1: Y0, x2: sx(i * gx), y2: Y1, stroke: "grid", "stroke-width": 1 });
      for (let j = Math.ceil(yb / gy - 1e-9); j * gy <= yt + 1e-9; j++) S(gg, "line", { x1: X0, y1: sy(j * gy), x2: X1, y2: sy(j * gy), stroke: "grid", "stroke-width": 1 });
      return gg; },
    /* 坐标轴。q: { opacity, progress=1(轴伸出的动画), xName="x", yName="y", origin="O", ticks=true, busyX=[[px0,px1]...], busyY=[py...]（这些位置的刻度数字让位给别的标注）, xUnit, yUnit } */
    axes(g, q = {}){ const gg = S(g, "g", { opacity: q.opacity }), t = ease(q.progress == null ? 1 : clamp(q.progress, 0, 1)), busyX = q.busyX || [], busyY = q.busyY || [];
      arrow(gg, X0 - 12, ax0, lerp(X0, X1 + 22, t), ax0, "ink", 2.4);
      arrow(gg, ay0, Y1 + 10, ay0, lerp(Y1, Y0 - 20, t), "ink", 2.4);
      if (q.ticks !== false){
        const showO = q.origin !== false && pl.inside(0, 0);
        for (let i = Math.ceil(xl / tx + 0.02); i * tx <= xr - 0.4 * tx; i++){ const v = i * tx; if (Math.abs(v) < 1e-9) continue; const px = sx(v);
          S(gg, "line", { x1: px, y1: ax0 - 5, x2: px, y2: ax0, stroke: "ink", "stroke-width": 1.6 });
          if (showO && v < 0 && px + num(v, 4).length * 4 > ay0 - 22) continue;   // 紧挨原点 O 的刻度数字不写，免得和 O 撞
          if (!busyX.some(b => px > b[0] - 8 && px < b[1] + 8)) T(gg, px, ax0 + 22, num(v, 4), { size: 16, anchor: "middle", fill: "aux" }).setAttribute("data-tick", "1"); }
        for (let j = Math.ceil(yb / ty + 0.02); j * ty <= yt - 0.4 * ty; j++){ const v = j * ty; if (Math.abs(v) < 1e-9) continue; const py = sy(v);
          S(gg, "line", { x1: ay0, y1: py, x2: ay0 + 5, y2: py, stroke: "ink", "stroke-width": 1.6 });
          if (!busyY.some(b => Math.abs(b - py) < 15)) T(gg, ay0 - 9, py + 5, num(v, 4), { size: 16, anchor: "end", fill: "aux" }).setAttribute("data-tick", "1"); }
      }
      if (q.origin !== false && pl.inside(0, 0)) T(gg, ay0 - 9, ax0 + 21, "`" + (q.origin || "O") + "`", { size: 18, anchor: "end" }).setAttribute("data-tick", "1");
      const xn = q.xName == null ? "`x`" : q.xName, yn = q.yName == null ? "`y`" : q.yName;
      T(gg, X1 + 20, ax0 + 24, xn, { size: 21, anchor: "end" });
      T(gg, ay0 - 12, Y0 - 8, yn, { size: 21, anchor: "end" });
      return gg; },
    /* 裁剪到坐标区，返回 clip-path 属性值 */
    clip(g){ const id = uid("clip"); const cp = S(S(g, "defs", {}), "clipPath", { id }); S(cp, "rect", { x: X0 - 2, y: Y0 - 2, width: X1 - X0 + 4, height: Y1 - Y0 + 4 }); return `url(#${id})`; },
    /* 函数图象。f 返回 NaN/无穷的地方自动断开（如反比例函数在 x=0）。q: { color="main", width=3.6, progress=1, from, to, dash, n=260, opacity } */
    plot(g, f, q = {}){ const t = q.progress == null ? 1 : clamp(q.progress, 0, 1); if (t <= 0) return null;
      const a = q.from == null ? xl : Math.max(q.from, xl), b0 = q.to == null ? xr : Math.min(q.to, xr), b = a + (b0 - a) * ease(t), n = q.n || 260; let d = "", pen = false, prev = null;
      const lim = (Y1 - Y0) * 3;
      for (let i = 0; i <= n; i++){ const x = a + (b - a) * i / n, y = f(x), py = sy(y);
        if (!isFinite(y) || (prev != null && Math.abs(py - prev) > lim)){ pen = false; prev = null; continue; }
        d += (pen ? "L" : "M") + sx(x).toFixed(1) + " " + clamp(py, Y0 - 600, Y1 + 600).toFixed(1); pen = true; prev = py; }
      if (!d) return null;
      return S(g, "path", { d, fill: "none", stroke: q.color || "main", "stroke-width": q.width || 3.6, "stroke-linecap": "round", "stroke-linejoin": "round",
        "stroke-dasharray": q.dash === true ? "9 7" : q.dash, opacity: q.opacity, "clip-path": q.noClip ? null : pl.clip(g) }); },
    /* 坐标区里的点（数学坐标） */
    dot(g, x, y, q = {}){ return dot(g, [sx(x), sy(y)], q); },
    /* 从点向两轴作垂线（虚线），常用于读坐标 */
    drop(g, x, y, q = {}){ const gg = S(g, "g", { opacity: q.opacity });
      if (q.toX !== false) seg(gg, [sx(x), sy(y)], [sx(x), ax0], { color: q.color || "aux", width: 2, dash: "6 6" });
      if (q.toY !== false) seg(gg, [sx(x), sy(y)], [ay0, sy(y)], { color: q.color || "aux", width: 2, dash: "6 6" });
      return gg; }
  };
  return pl;
}

/* 刻度数字自动让位：坐标轴上的刻度数字如果和别的文字撞在一起，就把刻度数字藏起来。播放器每帧画完后调用，模板不用管。 */
function declutter(svg){
  const ticks = svg.querySelectorAll("text[data-tick]"); if (!ticks.length) return;
  const eff = e => { let o = 1; for (let n = e; n && n !== svg; n = n.parentNode){ const a = n.getAttribute("opacity"); if (a != null && a !== "") o *= parseFloat(a); } return o; };
  const others = [...svg.querySelectorAll("text:not([data-tick])")].filter(t => eff(t) > 0.3).map(t => t.getBoundingClientRect()).filter(r => r.width > 0);
  if (!others.length) return;
  ticks.forEach(t => { const b = t.getBoundingClientRect(), m = b.height * 0.12;
    if (others.some(o => o.left < b.right + 3 && o.right > b.left - 3 && o.top + o.height * 0.18 < b.bottom - m && o.bottom - o.height * 0.18 > b.top + m)) t.setAttribute("opacity", "0"); });
}

/* ---------- 模板登记与参数校验 ---------- */
const TEMPLATES = [], BY_ID = {};
function register(t){
  const need = ["id", "subject", "title", "kps", "params", "presets", "stepNames", "caption", "draw"];
  const miss = need.filter(k => t[k] == null); if (miss.length) throw new Error(`模板 ${t.id || "?"} 缺少字段：${miss.join("、")}`);
  if (BY_ID[t.id]) throw new Error(`模板 id 重复：${t.id}`);
  t.params.forEach(p => { if (!p.type) p.type = p.values ? "enum" : typeof p.min === "number" ? "number" : "json"; });
  TEMPLATES.push(t); BY_ID[t.id] = t; return t;
}
/* 参数校验：先按 params 的声明查类型和范围，再调模板自己的 validate。返回 null 或一句中文错误说明 */
function check(t, P){
  if (!P || typeof P !== "object") return "参数必须是一个对象。";
  for (const p of t.params){ const v = P[p.key];
    if (v == null){ if (p.optional) continue; return `缺少参数“${p.key}”（${p.label}）。`; }
    if (p.type === "number"){ if (typeof v !== "number" || !isFinite(v)) return `参数“${p.key}”（${p.label}）必须是数。`;
      if (v < p.min - 1e-9 || v > p.max + 1e-9) return `参数“${p.key}”（${p.label}）= ${num(v)}，超出范围 ${num(p.min)} ~ ${num(p.max)}。`; }
    else if (p.type === "enum"){ if (!p.values.includes(v)) return `参数“${p.key}”（${p.label}）只能取：${p.values.join("、")}。`; }
    else if (p.type === "bool"){ if (typeof v !== "boolean") return `参数“${p.key}”（${p.label}）必须是 true 或 false。`; }
  }
  if (t.validate){ let r; try { r = t.validate(P); } catch (e){ return "参数检查时出错：" + e.message; } if (r) return String(r); }
  return null;
}
/* JSON 排版：短的对象、数组写在一行 */
function flat(v){
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(flat).join(", ") + "]";
  const ks = Object.keys(v); return ks.length ? "{ " + ks.map(k => JSON.stringify(k) + ": " + flat(v[k])).join(", ") + " }" : "{}";
}
function pretty(v, ind = ""){
  if (v === undefined) return "null"; const f = flat(v);
  if (v === null || typeof v !== "object" || f.length <= 44 - ind.length) return f;
  const n = ind + "  ";
  if (Array.isArray(v)) return "[\n" + v.map(x => n + pretty(x, n)).join(",\n") + "\n" + ind + "]";
  return "{\n" + Object.keys(v).map(k => n + JSON.stringify(k) + ": " + pretty(v[k], n)).join(",\n") + "\n" + ind + "}";
}

/* ---------- 播放器 ---------- */
/* createPlayer(root, { bare=false, skin="paper" }) → { load(tpl, P?), show(presetIndex|P, step, k), setSkin, go, state } */
function createPlayer(root, opt = {}){
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  root.classList.add("jy"); if (opt.bare) root.classList.add("bare");
  root.innerHTML = "";
  const work = h("div", "jy-work"), left = h("section", "jy-left"), right = h("aside", "jy-right");
  const stage = h("div", "jy-stage skin-" + (opt.skin || "paper"));
  const svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("role", "img"); stage.appendChild(svg);
  const cap = h("p", "jy-cap"); cap.setAttribute("aria-live", "polite"); const capId = uid("cap"); cap.id = capId; svg.setAttribute("aria-labelledby", capId);
  const bar = h("div", "jy-bar"), steps = h("ol", "jy-steps"), ctrl = h("div", "jy-ctrl");
  const bPrev = h("button", "", "上一步"), bPlay = h("button", "primary", "从头播放"), bNext = h("button", "", "下一步");
  [bPrev, bPlay, bNext].forEach(b => { b.type = "button"; ctrl.appendChild(b); });
  bar.append(steps, ctrl); left.append(stage, cap, bar);
  const boxPre = h("div", "", "<h2>换一组数</h2>"), presets = h("div", "jy-chips"); boxPre.appendChild(presets);
  const boxSl = h("div", "", "<h2>自己调</h2>"), sliders = h("div", "jy-sliders"); boxSl.appendChild(sliders);
  const boxJs = h("div", "", "<h2>接口只需要给出这些</h2>"), json = h("textarea", "jy-json"); json.spellcheck = false; json.setAttribute("aria-label", "参数 JSON");
  const jbar = h("div", "jy-jsonbar"), bApply = h("button", "", "按这段参数画"); bApply.type = "button"; const jmsg = h("span", "jy-note"); jmsg.style.margin = "0"; jbar.append(bApply, jmsg);
  boxJs.append(json, jbar, h("p", "jy-note", "画法、布局和计算都在模板里，模型只填这几个数。"));
  const boxKp = h("div", "", "<h2>适用的知识点</h2>"), kps = h("ul", "jy-kps"); boxKp.appendChild(kps);
  right.append(boxPre, boxSl, boxJs, boxKp); work.append(left, right); root.appendChild(work);

  const st = { tpl: null, P: null, preset: 0, step: 0, k: 1, view: null, raf: 0, timer: 0, playing: false, error: null };
  const HOLD = 1500;
  const durOf = s => { const d = st.tpl.dur; return typeof d === "function" ? d(s, st.P) : Array.isArray(d) ? (d[s] || 1300) : d || 1300; };
  function render(){
    svg.textContent = ""; const g = S(svg, "g", {});
    if (st.error){ errorCard(g, st.error); return; }
    try { st.tpl.draw(g, st.P, st.step, st.k, st.view); declutter(svg); }
    catch (e){ svg.textContent = ""; errorCard(S(svg, "g", {}), "绘制出错：" + e.message); (window.__jyErrors = window.__jyErrors || []).push(`${st.tpl.id} step ${st.step} k ${st.k}: ${e.stack || e.message}`); }
  }
  function refreshUI(){
    const t = st.tpl; cap.classList.toggle("err", !!st.error);
    if (st.error) cap.textContent = st.error;
    else { try { cap.innerHTML = t.caption(st.P, st.step, st.view); } catch (e){ cap.textContent = "讲解文字出错：" + e.message; (window.__jyErrors = window.__jyErrors || []).push(`${t.id} caption ${st.step}: ${e.message}`); } }
    [...steps.children].forEach((li, i) => { const b = li.firstChild; b.classList.toggle("done", i < st.step); if (i === st.step) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
    bPrev.disabled = st.step === 0; bNext.disabled = st.step === t.stepNames.length - 1;
    bPlay.textContent = st.playing ? "暂停" : "从头播放";
    if (document.activeElement !== json) json.value = pretty({ template: t.id, params: st.P });
    json.rows = Math.min(16, json.value.split("\n").length + 1);
  }
  function stopAnim(){ cancelAnimationFrame(st.raf); clearTimeout(st.timer); }
  function animateStep(done){
    stopAnim();
    if (REDUCED || st.error){ st.k = 1; render(); done && (st.timer = setTimeout(done, HOLD)); return; }
    const t0 = performance.now(), D = durOf(st.step); st.k = 0;
    const tick = now => { st.k = clamp((now - t0) / D, 0, 1); render();
      if (st.k < 1) st.raf = requestAnimationFrame(tick); else if (done) st.timer = setTimeout(done, HOLD); };
    st.raf = requestAnimationFrame(tick);
  }
  function go(step, animate = true){
    const n = st.tpl.stepNames.length; st.step = clamp(step, 0, n - 1); refreshUI();
    if (animate) animateStep(st.playing ? () => { if (st.step < n - 1) go(st.step + 1); else { st.playing = false; refreshUI(); } } : null);
    else { stopAnim(); st.k = 1; render(); }
  }
  function pause(){ st.playing = false; stopAnim(); st.k = 1; render(); refreshUI(); }
  function syncInputs(){
    st.tpl.params.forEach(p => { const el = root.querySelector(`[data-key="${p.key}"]`); if (!el) return; const v = st.P[p.key];
      if (p.type === "number"){ if (v == null){ el.value = p.min; el.nextSibling.textContent = "未填"; } else { el.value = v; el.nextSibling.textContent = num(v, 4) + (p.unit ? " " + p.unit : ""); } }
      else if (p.type === "enum") el.value = String(p.values.indexOf(v));
      else if (p.type === "bool") el.checked = !!v; });
  }
  function setParams(P, presetIndex = -1){
    st.P = JSON.parse(JSON.stringify(P)); st.preset = presetIndex; st.error = check(st.tpl, st.P); st.view = null;
    if (!st.error && st.tpl.fit){ try { st.view = st.tpl.fit(st.P); } catch (e){ st.error = "计算画面范围时出错：" + e.message; } }
    [...presets.children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === presetIndex)));
    syncInputs();
  }
  function changed(final){
    st.playing = false; stopAnim(); st.preset = -1; [...presets.children].forEach(b => b.setAttribute("aria-pressed", "false"));
    st.error = check(st.tpl, st.P);
    if (!st.error && st.tpl.fit && (!st.view || final && (!st.tpl.needsRefit || st.tpl.needsRefit(st.P, st.view)))){ try { st.view = st.tpl.fit(st.P); } catch (e){ st.error = "计算画面范围时出错：" + e.message; } }
    st.k = 1; render(); refreshUI();
  }
  function load(t, P){
    stopAnim(); st.playing = false; st.tpl = t;
    steps.innerHTML = ""; t.stepNames.forEach((name, j) => { const li = h("li"), b = h("button", "", `<span class="n">${j + 1}</span>${name}`); b.type = "button";
      b.addEventListener("click", () => { st.playing = false; go(j); }); li.appendChild(b); steps.appendChild(li); });
    presets.innerHTML = ""; t.presets.forEach((p, j) => { const b = h("button", p.bad ? "bad" : ""); b.type = "button"; b.textContent = p.name;
      b.addEventListener("click", () => { st.playing = false; setParams(p.p, j); go(st.step, false); refreshUI(); }); presets.appendChild(b); });
    sliders.innerHTML = ""; const ui = t.params.filter(p => p.type !== "json"); boxSl.hidden = !ui.length;
    ui.forEach(p => { const lab = h("label"), name = h("span"); name.textContent = p.label; let inp;
      if (p.type === "number"){ inp = h("input"); inp.type = "range"; inp.min = p.min; inp.max = p.max; inp.step = p.step || 1; const out = h("output");
        inp.addEventListener("input", () => { st.P[p.key] = Math.round(+inp.value * 1e6) / 1e6; out.textContent = num(st.P[p.key], 4) + (p.unit ? " " + p.unit : ""); changed(false); });
        inp.addEventListener("change", () => changed(true)); lab.append(name, inp, out); }
      else if (p.type === "enum"){ inp = h("select"); p.values.forEach((v, i) => { const op = h("option"); op.value = String(i); op.textContent = (p.names && p.names[i]) || String(v); inp.appendChild(op); });
        inp.addEventListener("change", () => { st.P[p.key] = p.values[+inp.value]; changed(true); }); lab.className = "wide"; lab.append(name, inp); }
      else { inp = h("input"); inp.type = "checkbox"; inp.addEventListener("change", () => { st.P[p.key] = inp.checked; changed(true); }); lab.className = "wide"; lab.append(name, inp); }
      inp.dataset.key = p.key; sliders.appendChild(lab); });
    kps.innerHTML = t.kps.map(x => `<li>${x}</li>`).join("");
    if (P) setParams(P, -1); else setParams(t.presets[0].p, 0);
    go(t.stepNames.length - 1, false);
  }
  bApply.addEventListener("click", () => { let o; try { o = JSON.parse(json.value); } catch (e){ jmsg.textContent = "这段不是合法的 JSON。"; return; }
    jmsg.textContent = ""; const P = o && o.params ? o.params : o; setParams(P, -1); st.playing = false; go(st.step, false); json.blur(); refreshUI(); });
  bPrev.addEventListener("click", () => { st.playing = false; go(st.step - 1, false); });
  bNext.addEventListener("click", () => { st.playing = false; go(st.step + 1); });
  bPlay.addEventListener("click", () => { if (st.playing) return pause(); st.playing = true; go(0); });
  root.addEventListener("keydown", e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === "ArrowRight"){ st.playing = false; go(st.step + 1); } else if (e.key === "ArrowLeft"){ st.playing = false; go(st.step - 1, false); } });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (st.tpl) render(); });
  const setSkin = name => { stage.classList.toggle("skin-paper", name === "paper"); stage.classList.toggle("skin-board", name === "board"); };
  return { load, go, pause, setSkin, state: st, svg, stage, cap,
    /* 检查用：直接摆到某个预设（或一组参数）的某一步、某个进度 */
    show(presetOrP, step, k = 1){ if (typeof presetOrP === "number") setParams(st.tpl.presets[presetOrP].p, presetOrP); else setParams(presetOrP, -1);
      stopAnim(); st.playing = false; st.step = clamp(step, 0, st.tpl.stepNames.length - 1); st.k = k; refreshUI(); render(); return st.error; } };
}

window.JY = { W, H, S, T, fracT, arrow, ease, easeOut, clamp, lerp, vis, sub, num, sci, rat, numFrac, numH, fracH, sqrtH, freeDir, uid, geo,
  dot, seg, extend, poly, circle, arc, angleMark, rightAngle, tick, parMark, labelPt, labelSeg, pulse, fitPoints, card, errorCard,
  plane, niceStep, register, check, pretty, createPlayer, templates: TEMPLATES, byId: BY_ID };
})();
