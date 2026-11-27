/* 通用物理图象 —— 给图象题配图：s–t、v–t、m–V、I–U、温度–时间、F–h 等。描点、连线、标关键点 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, num, geo, dot, pulse } = JY;
  const BOX = [110, 80, 836, 516];
  const COLS = ["main", "ok", "alt", "key"];
  const isNum = v => typeof v === "number" && isFinite(v);
  const isObj = v => v != null && typeof v === "object" && !Array.isArray(v);
  const isStr = v => typeof v === "string";

  /* ---------- 文字：物理量名、单位 ---------- */
  const clean = s => String(s).replace(/[`]/g, "").trim();
  function nameT(n){
    n = clean(n); const m = n.match(/^([A-Za-zρΔλ])(?:_?\{?([^{}]*)\}?)?$/);
    if (m) return "`" + m[1] + "`" + (m[2] ? "_{" + m[2] + "}" : "");
    return n.replace(/[_^{}]/g, "");
  }
  const nameH = n => nameT(n).replace(/`([^`]*)`/g, "<i>$1</i>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");
  const unitT = u => clean(u).replace(/[_{}]/g, "").replace(/\^?([23])(?![0-9])/g, (m, d, i, s) => i > 0 && /[A-Za-z]/.test(s[i - 1] === "^" ? s[i - 2] : s[i - 1]) ? "^{" + d + "}" : m);
  const unitH = u => unitT(u).replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>");
  const axisT = a => nameT(a.name) + (a.unit ? "/" + (/[\/·]/.test(a.unit) ? "(" + unitT(a.unit) + ")" : unitT(a.unit)) : "");
  const withU = (v, a, html) => num(v, 3) + (a.unit ? " " + (html ? unitH(a.unit) : unitT(a.unit)) : "");

  /* ---------- 坐标范围 ---------- */
  function niceStep(raw){ const e = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; }
  function axisRange(vals, origin, n){
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (origin){ lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (hi - lo < 1e-9){ const a = Math.abs(hi) || 1; lo -= a * 0.5; hi += a * 0.5; if (origin){ lo = Math.min(lo, 0); hi = Math.max(hi, 0); } }
    const step = niceStep((hi - lo) / n), a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step;
    // 从 0 开始时角上就是原点 O；否则留半格，让最小的刻度也能写上数
    return { min: Math.abs(a) < 1e-12 && lo >= -1e-12 ? 0 : a - 0.5 * step, max: b + 0.5 * step, step };
  }

  /* ---------- 平滑曲线（单调三次插值，不会冲过数据点） ---------- */
  function smoothRun(p){
    const n = p.length; if (n < 3) return p.slice();
    const dx = [], d = [], m = [];
    for (let i = 0; i < n - 1; i++){ dx[i] = p[i + 1][0] - p[i][0]; d[i] = (p[i + 1][1] - p[i][1]) / dx[i]; }
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] * dx[i] + d[i] * dx[i - 1]) / (dx[i - 1] + dx[i]);
    for (let i = 0; i < n - 1; i++){ if (Math.abs(d[i]) < 1e-12){ m[i] = 0; m[i + 1] = 0; continue; }   // Fritsch–Carlson：限制斜率，保证不冲过数据点
      const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b; if (h > 9){ const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; } }
    const out = [p[0]];
    for (let i = 0; i < n - 1; i++) for (let j = 1; j <= 16; j++){ const t = j / 16, t2 = t * t, t3 = t2 * t;
      out.push([p[i][0] + dx[i] * t, (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * dx[i] * m[i] + (-2 * t3 + 3 * t2) * p[i + 1][1] + (t3 - t2) * dx[i] * m[i + 1]]); }
    return out;
  }
  function curvePts(sr){
    if (!sr.smooth) return sr.points;
    const runs = [[sr.points[0]]];
    for (let i = 1; i < sr.points.length; i++){ const q = sr.points[i]; if (q[0] - runs[runs.length - 1][runs[runs.length - 1].length - 1][0] < 1e-12) runs.push([q]); else runs[runs.length - 1].push(q); }
    const out = []; runs.forEach(r => out.push(...smoothRun(r))); return out;
  }
  /* 折线按长度画出 t 的比例 */
  function polyProg(g, pts, t, o){
    t = clamp(t, 0, 1); if (t <= 0 || pts.length < 2) return;
    const L = []; let tot = 0; for (let i = 1; i < pts.length; i++){ tot += geo.dist(pts[i - 1], pts[i]); L.push(tot); }
    const cut = tot * t, out = [pts[0]];
    for (let i = 1; i < pts.length; i++){ if (L[i - 1] <= cut) out.push(pts[i]); else { const prev = i > 1 ? L[i - 2] : 0, f = (cut - prev) / ((L[i - 1] - prev) || 1); out.push(geo.lerp(pts[i - 1], pts[i], f)); break; } }
    S(g, "polyline", { points: out.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), fill: "none", stroke: o.color, "stroke-width": o.width || 3.4, "stroke-linejoin": "round", "stroke-linecap": "round", opacity: o.opacity });
  }

  /* ---------- 文字摆放：避开线和已经放好的字 ---------- */
  function clipLen(a, b, r){
    let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
    const cl = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const t = q / p; if (p < 0){ if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } return true; };
    return cl(-dx, a[0] - r[0]) && cl(dx, r[2] - a[0]) && cl(-dy, a[1] - r[1]) && cl(dy, r[3] - a[1]) ? Math.max(0, t1 - t0) * Math.hypot(dx, dy) : 0;
  }
  function placer(segs, dots){
    const boxes = [];
    const pl = (cands, txt, size = 20) => {
      const w = String(txt).replace(/[`{}_^]/g, "").split("").reduce((s, c) => s + (/[\u0000-ÿ]/.test(c) ? 0.56 : 1), 0) * size + 6, h = size * 0.95;
      let best = null, bs = Infinity;
      cands.forEach((c, i) => { const r = [c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2]; let sc = i * 3;
        if (r[0] < 8 || r[2] > 952 || r[1] < 54 || r[3] > 590) sc += 1e5;
        segs.forEach(q => { sc += 14 * clipLen(q[0], q[1], [r[0] - 3, r[1] - 3, r[2] + 3, r[3] + 3]); });
        dots.forEach(d => { if (d[0] > r[0] - 7 && d[0] < r[2] + 7 && d[1] > r[1] - 7 && d[1] < r[3] + 7) sc += 300; });
        boxes.forEach(q => { const ow = Math.min(r[2], q[2]) - Math.max(r[0], q[0]), oh = Math.min(r[3], q[3]) - Math.max(r[1], q[1]); if (ow > -3 && oh > -3) sc += 1e4; });
        if (sc < bs){ bs = sc; best = { c, r }; } });
      boxes.push(best.r); return [best.c[0], best.c[1] + size * 0.35];
    };
    pl.block = r => boxes.push(r);
    return pl;
  }

  /* ---------- 校验 ---------- */
  function check(P){
    for (const k of ["x", "y"]){ const a = P[k];
      if (!isObj(a) || !isStr(a.name) || !clean(a.name)) return `“${k}”要写成 { "name": 物理量符号, "unit": 单位 }，如 { "name": "t", "unit": "s" }。`;
      if (clean(a.name).length > 4) return `“${k}”的 name “${a.name}” 太长，请用物理量的符号或不超过 4 个字的名称（如 "t"、"温度"）。`;
      if (a.unit != null && (!isStr(a.unit) || clean(a.unit).length > 6)) return `“${k}”的 unit 必须是不超过 6 个字符的字符串，如 "m/s"、"℃"、"g/cm3"。`; }
    const ser = P.series;
    if (!Array.isArray(ser) || !ser.length || ser.length > 4) return "series 必须是 1~4 条图线组成的数组，每条形如 { \"label\": \"甲\", \"points\": [[0,0],[2,4]] }。";
    const labels = [];
    for (let i = 0; i < ser.length; i++){ const s = ser[i], nm = `第 ${i + 1} 条图线`;
      if (!isObj(s) || !Array.isArray(s.points)) return `${nm}要写成 { "points": [[x, y], ...] }。`;
      if (s.points.length < 2 || s.points.length > 12) return `${nm}有 ${s.points.length} 个点，每条要 2~12 个点。`;
      if (s.points.some(p => !Array.isArray(p) || p.length !== 2 || !isNum(p[0]) || !isNum(p[1]))) return `${nm}的每个点都要写成 [x, y] 两个数。`;
      if (s.points.some(p => Math.abs(p[0]) > 1e6 || Math.abs(p[1]) > 1e6)) return `${nm}里的数太大了（绝对值不超过 1000000）。`;
      for (let j = 1; j < s.points.length; j++) if (s.points[j][0] < s.points[j - 1][0]) return `${nm}的点要按横坐标从小到大排列（横坐标不能减小）：第 ${j} 个点 x = ${num(s.points[j - 1][0])}，第 ${j + 1} 个点 x = ${num(s.points[j][0])}。`;
      for (let j = 2; j < s.points.length; j++) if (s.points[j][0] === s.points[j - 2][0]) return `${nm}有三个点的横坐标都是 ${num(s.points[j][0])}，请去掉多余的点。`;
      if (s.label != null && (!isStr(s.label) || clean(s.label).length > 6)) return `${nm}的 label 必须是不超过 6 个字的字符串，如 "甲"。`;
      if (s.label != null){ if (labels.includes(clean(s.label))) return `图线名称“${s.label}”重复了。`; labels.push(clean(s.label)); }
      if (s.smooth != null && typeof s.smooth !== "boolean") return `${nm}的 smooth 只能是 true 或 false。`;
      if (s.color != null && !COLS.includes(s.color)) return `${nm}的 color 只能是 ${COLS.join("、")} 之一（不填自动配色）。`; }
    const xs = ser.flatMap(s => s.points.map(p => p[0]));
    if (Math.max(...xs) - Math.min(...xs) < 1e-9) return "所有点的横坐标都相同，画不出图象。";
    if (P.marks != null){
      if (!Array.isArray(P.marks) || P.marks.length > 6) return "marks 必须是数组（最多 6 个点），每项形如 { \"x\": 2, \"y\": 4, \"label\": \"A\", \"drop\": true }。";
      for (const m of P.marks){ if (!isObj(m) || !isNum(m.x) || !isNum(m.y)) return "marks 的每一项都要有数值 x、y，如 { \"x\": 2, \"y\": 4 }。";
        if (Math.abs(m.x) > 1e6 || Math.abs(m.y) > 1e6) return "marks 里的数太大了。";
        if (m.label != null && (!isStr(m.label) || clean(m.label).length > 10)) return "marks 的 label 必须是不超过 10 个字的字符串。"; } }
    if (P.title != null && (!isStr(P.title) || clean(P.title).length > 20)) return "title 必须是不超过 20 个字的字符串。";
    return null;
  }

  /* ---------- 由参数算出一切 ---------- */
  function build(P){
    const origin = P.origin !== false, used = P.series.map(s => s.color).filter(Boolean), free = COLS.filter(c => !used.includes(c));
    let fi = 0;
    const ser = P.series.map((s, i) => ({ label: s.label != null ? clean(s.label) : null, points: s.points.map(p => [p[0], p[1]]), smooth: !!s.smooth, color: s.color || free[fi++ % Math.max(1, free.length)] || COLS[i] }));
    const mcol = ["key", "alt", "ok", "main"].find(c => !ser.some(s => s.color === c)) || "ink";
    let marks, auto = false;
    if (P.marks != null) marks = P.marks.map(m => ({ x: m.x, y: m.y, label: m.label != null ? clean(m.label) : null, drop: m.drop !== false }));
    else {   // 没给 marks：自动标出折线的拐点；没有拐点就标最后一个点
      auto = true; marks = [];
      ser.forEach(s => { const p = s.points, c = [];
        if (!s.smooth) for (let i = 1; i < p.length - 1; i++){ const a = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]), b = Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]); if (Math.abs(a - b) > 1e-6) c.push(p[i]); }
        (c.length ? c : [p[p.length - 1]]).forEach(q => marks.push({ x: q[0], y: q[1], label: null, drop: true })); });
      marks = marks.filter((m, i) => marks.findIndex(q => q.x === m.x && q.y === m.y) === i).slice(0, 4);
    }
    const xs = [...ser.flatMap(s => s.points.map(p => p[0])), ...marks.map(m => m.x)], ys = [...ser.flatMap(s => s.points.map(p => p[1])), ...marks.map(m => m.y)];
    const rx = axisRange(xs, origin, 7), ry = axisRange(ys, origin, 5);
    const pl = JY.plane({ xmin: rx.min, xmax: rx.max, ymin: ry.min, ymax: ry.max, box: BOX, equal: false, tickX: rx.step, tickY: ry.step });
    ser.forEach(s => { s.curve = curvePts(s).map(pl.P); s.dots = s.points.map(pl.P); });
    marks.forEach(m => { m.p = pl.P([m.x, m.y]); });
    return { ser, marks, auto, mcol, pl, rx, ry, origin };
  }

  /* 一条图线的特点（讲解用） */
  function shape(s, P){ const r = shape0(s, P); r.t = r.t.replace(/([，；：。、]) +/g, "$1"); return r; }
  function shape0(s, P){
    const p = s.points, x0 = p[0], xn = p[p.length - 1], n = s.label ? s.label : "图线", sp = a => /^[A-Za-zρΔλ]/.test(clean(a.name)) ? " " : "";
    const yN = sp(P.y) + nameH(P.y.name) + sp(P.y), xN = sp(P.x) + nameH(P.x.name) + sp(P.x), yNb = nameH(P.y.name), xNb = nameH(P.x.name);
    const col = p.every(q => Math.abs((xn[0] - x0[0]) * (q[1] - x0[1]) - (xn[1] - x0[1]) * (q[0] - x0[0])) < 1e-9 * (1 + Math.abs(xn[0] - x0[0]) * Math.abs(xn[1] - x0[1] + 1)));
    if (col && Math.abs(xn[0] - x0[0]) > 1e-12){
      const k = (xn[1] - x0[1]) / (xn[0] - x0[0]), b = x0[1] - k * x0[0];
      if (Math.abs(k) < 1e-12) return { t: `${n}平行于横轴：${yN}保持 ${withU(x0[1], P.y, true)} 不变`, k: 0 };
      if (Math.abs(b) < 1e-9 * (1 + Math.abs(x0[1]))){
        const ohm = clean(P.y.unit || "") === "A" && clean(P.x.unit || "") === "V";
        const r = ohm ? `${xNb}/${yNb} = ${num(1 / k, 3)} Ω` : `${yNb}/${xNb} = ${num(k, 3)}${P.x.unit && P.y.unit ? " " + unitH(P.y.unit) + "/" + unitH(P.x.unit) : ""}`;
        return { t: `${n}是过原点的倾斜直线，${yN}与${xN}成正比，${r}`, k }; }
      return { t: `${n}是倾斜直线，${yN}随${xN}均匀${k > 0 ? "增大" : "减小"}`, k: null };
    }
    const flat = []; for (let i = 1; i < p.length; i++) if (Math.abs(p[i][1] - p[i - 1][1]) < 1e-12 && p[i][0] > p[i - 1][0]) flat.push(i);
    if (flat.length){ let i = flat[0], j = i; while (flat.includes(j + 1)) j++;
      return { t: `${n}有一段水平：${xN}从 ${num(p[i - 1][0], 3)} 到 ${num(p[j][0], 3)}${P.x.unit ? " " + unitH(P.x.unit) : ""}，${yN}保持 ${withU(p[i][1], P.y, true)} 不变`, k: null }; }
    const up = xn[1] > x0[1];
    return { t: `${n}${s.smooth ? "是一条平滑曲线" : "是一条折线"}，${yN}随${xN}的增大而${up ? "增大" : xn[1] < x0[1] ? "减小" : "变化"}`, k: null };
  }

  return {
    id: "phys-plot-graph", subject: "物理", module: "通用画图", title: "通用物理图象",
    desc: "给物理图象题配图：s–t、v–t、m–V、I–U、温度–时间、F–h 等。给出两轴的物理量和单位、1~4 条图线的数据点、要标的关键点，按“建坐标—描点—连线—标点”画出，两轴刻度自动取整（不等比例）。",
    kps: ["物理图象的读取", "s–t 图象与 v–t 图象", "m–V 图象与密度", "I–U 图象与电阻", "熔化、凝固、沸腾的温度–时间图象", "描点法作图"],
    params: [
      { key: "x", label: "横轴", type: "json", desc: "{ \"name\": 物理量符号或名称（不超过 4 个字）, \"unit\": 单位 }，如 { \"name\": \"t\", \"unit\": \"s\" }；单位里的 cm3 会写成 cm³" },
      { key: "y", label: "纵轴", type: "json", desc: "同 x，如 { \"name\": \"s\", \"unit\": \"m\" }、{ \"name\": \"温度\", \"unit\": \"℃\" }" },
      { key: "series", label: "图线", type: "json", desc: "1~4 条，每条 { \"label\"?: \"甲\", \"points\": [[0,0],[2,4],[5,4]], \"smooth\"?: false, \"color\"?: \"main\"|\"key\"|\"ok\"|\"alt\" }；每条 2~12 个点，横坐标从小到大（可以相等，表示竖直的一段）" },
      { key: "marks", label: "关键点", type: "json", optional: true, desc: "要标出的点，最多 6 个：[{ \"x\": 2, \"y\": 4, \"label\"?: \"A\", \"drop\"?: true }]，drop 表示向两轴作虚线并标出读数（默认 true）。不填时自动标出折线的拐点（没有拐点标终点）；填 [] 不标" },
      { key: "origin", label: "坐标从 0 开始", type: "bool", optional: true },
      { key: "title", label: "标题", type: "json", optional: true, desc: "字符串，不超过 20 个字，如 \"甲、乙两车的 s–t 图象\"；不填自动写“纵轴–横轴图象”" } ],
    presets: [
      { name: "甲、乙两车的 s–t 图象", p: { x: { name: "t", unit: "s" }, y: { name: "s", unit: "m" }, series: [{ label: "甲", points: [[0, 0], [6, 12]] }, { label: "乙", points: [[0, 0], [6, 6]] }], marks: [{ x: 3, y: 6, label: "", drop: true }], title: "甲、乙两车的 s–t 图象" } },
      { name: "冰的熔化（温度–时间）", p: { x: { name: "t", unit: "min" }, y: { name: "温度", unit: "℃" }, series: [{ points: [[0, -10], [2, 0], [6, 0], [8, 10]] }] } },
      { name: "两种物质的 m–V 图象", p: { x: { name: "V", unit: "cm3" }, y: { name: "m", unit: "g" }, series: [{ label: "a", points: [[0, 0], [10, 27]] }, { label: "b", points: [[0, 0], [20, 20]] }], marks: [{ x: 10, y: 27, label: "A" }, { x: 20, y: 20, label: "B" }] } },
      { name: "小灯泡的 I–U 图象（曲线）", p: { x: { name: "U", unit: "V" }, y: { name: "I", unit: "A" }, series: [{ label: "L", points: [[0, 0], [0.5, 0.12], [1, 0.2], [1.5, 0.25], [2, 0.28], [2.5, 0.3]], smooth: true }, { label: "R", points: [[0, 0], [2.5, 0.25]] }], marks: [{ x: 2.5, y: 0.3, label: "额定状态" }] } },
      { name: "水的沸腾（不从 0 开始）", p: { x: { name: "t", unit: "min" }, y: { name: "温度", unit: "℃" }, series: [{ points: [[0, 90], [1, 92.5], [2, 95], [3, 97], [4, 98], [5, 98], [6, 98]], smooth: true }], marks: [{ x: 4, y: 98, label: "开始沸腾" }], origin: false } },
      { name: "物体浸入水中的 F–h 图象", p: { x: { name: "h", unit: "cm" }, y: { name: "F", unit: "N" }, series: [{ points: [[0, 6], [4, 6], [10, 2], [14, 2]] }], marks: [{ x: 4, y: 6, label: "开始浸入" }, { x: 10, y: 2, label: "完全浸没" }] } },
      { name: "填错的例子（横坐标减小）", p: { x: { name: "t", unit: "s" }, y: { name: "v", unit: "m/s" }, series: [{ points: [[0, 0], [4, 8], [2, 8]] }] }, bad: true } ],
    validate(P){ return check(P); },
    stepNames: ["建立坐标轴", "描点", "连线", "标出关键点", "完整图象"],
    caption(P, s){
      const b = build(P), xn = nameH(P.x.name), yn = nameH(P.y.name), xu = P.x.unit ? unitH(P.x.unit) : "", yu = P.y.unit ? unitH(P.y.unit) : "";
      const nPts = b.ser.reduce((t, q) => t + q.points.length, 0), shp = b.ser.map(q => shape(q, P));
      switch (s){
        case 0: return `横轴表示 ${xn}${xu ? "（单位 " + xu + "）" : ""}，纵轴表示 ${yn}${yu ? "（单位 " + yu + "）" : ""}。每格分别是 ${num(b.rx.step, 4)}${xu ? " " + xu : ""} 和 ${num(b.ry.step, 4)}${yu ? " " + yu : ""}。${b.origin ? "" : "纵轴不从 0 开始。"}`;
        case 1: return `描点：把 ${nPts} 组数据对应的点画到坐标系中${b.ser.length > 1 ? "，不同图线用不同颜色" : ""}。`;
        case 2: { const plain = h => h.replace(/<[^>]+>/g, ""); let t = shp.map(q => q.t).join("；");
          if (plain(t).length > 56) t = shp[0].t + (shp.length > 1 ? "；其余图线同样连好" : "");
          return `${b.ser.some(q => q.smooth) ? "用平滑的线" : "用直线"}把点连起来。${t}。`; }
        case 3: { if (!b.marks.length) return `这组图象没有要标的关键点，直接从图线上读数即可。`;
          const L = b.marks.slice(0, 3).map(m => `${m.label ? m.label + " " : ""}(${withU(m.x, P.x, true)}, ${withU(m.y, P.y, true)})`).join("；");
          return `${b.auto ? "从拐点" : "从关键点"}向两轴作垂线，读出对应的值：${L}${b.marks.length > 3 ? " 等" : ""}。`; }
        default: {
          const prop = b.ser.map((q, i) => ({ q, k: shp[i].k })).filter(o => o.k != null && o.k !== 0 && o.q.label);
          if (prop.length >= 2){ const hi = prop.reduce((a, c) => Math.abs(c.k) > Math.abs(a.k) ? c : a);
            return `完整图象。${prop.map(o => o.q.label).join("、")}都是过原点的直线，${hi.q.label}的图线更陡，${yn}/${xn} 的值更大。`; }
          return `完整图象：${shp[0].t}。`; }
      }
    },
    draw(g, P, s, k){
      const b = build(P), pl = b.pl, { sx, sy, X0, X1, Y0, Y1 } = pl;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const ax0 = clamp(sy(0), Y0, Y1), ay0 = clamp(sx(0), X0, X1);
      // 关键点在轴上的读数（同一位置只写一次）
      const dropX = [], dropY = [];
      b.marks.forEach(m => { if (!m.drop) return; const onX = Math.abs(m.p[1] - ax0) < 2, onY = Math.abs(m.p[0] - ay0) < 2;
        m.lines = !onX && !onY;
        if (!onY && !dropX.some(q => Math.abs(q.px - m.p[0]) < 1)) dropX.push({ px: m.p[0], v: m.x });
        if (!onX && !dropY.some(q => Math.abs(q.py - m.p[1]) < 1)) dropY.push({ py: m.p[1], v: m.y }); });
      // 读数挨得太近的只写一个
      const thin = (arr, k, gap) => arr.sort((p, q) => p[k] - q[k]).filter((q, i, A) => i === 0 || Math.abs(q[k] - A[i - 1][k]) >= gap);
      const dX = thin(dropX, "px", 34), dY = thin(dropY, "py", 18); dropX.length = 0; dropX.push(...dX); dropY.length = 0; dropY.push(...dY);
      const busyX = s >= 3 ? dropX.map(q => [q.px - 14, q.px + 14]) : [], busyY = s >= 3 ? dropY.map(q => q.py) : [];
      pl.grid(g, { opacity: a0 * 0.9, stepX: b.rx.step, stepY: b.ry.step });
      pl.axes(g, { opacity: a0, progress: a0, busyX, busyY, xName: "", yName: axisT(P.y), origin: "O" });
      // 横轴名写在箭头右边，放不下就写在箭头下面
      const xnT = T(g, X1 + 28, ax0 + 7, axisT(P.x), { size: 21, opacity: a0 });
      let xw = 60; try { xw = xnT.getComputedTextLength(); } catch (e) {}
      if (X1 + 28 + xw > 950){ xnT.setAttribute("x", X1 + 22); xnT.setAttribute("y", ax0 + 30); xnT.setAttribute("text-anchor", "end"); }
      T(g, 24, 38, P.title ? clean(P.title) : nameT(P.y.name) + "–" + nameT(P.x.name) + " 图象", { size: 27, fill: "main", weight: 600, halo: false });

      // 文字位置：避开图线、坐标轴、垂线
      const segs = [[[X0 - 12, ax0], [X1 + 22, ax0]], [[ay0, Y1 + 10], [ay0, Y0 - 20]]];
      b.ser.forEach(q => { for (let i = 1; i < q.curve.length; i++) segs.push([q.curve[i - 1], q.curve[i]]); });
      b.marks.forEach(m => { if (m.lines){ segs.push([m.p, [m.p[0], ax0]], [m.p, [ay0, m.p[1]]]); } });
      const allDots = [...b.ser.flatMap(q => q.dots), ...b.marks.map(m => m.p)];
      const place = placer(segs, allDots);
      place.block([X1 + 20, ax0 - 14, X1 + 30 + xw, ax0 + 14]); place.block([ay0 - 110, Y0 - 34, ay0 - 6, Y0 - 2]); place.block([20, 14, 420, 48]);
      dropX.forEach(q => place.block([q.px - 22, ax0 + 6, q.px + 22, ax0 + 30])); dropY.forEach(q => place.block([ay0 - 60, q.py - 11, ay0 - 4, q.py + 11]));
      const mLab = b.marks.map(m => m.label ? place([[m.p[0] + 26, m.p[1] - 18], [m.p[0] - 26, m.p[1] - 18], [m.p[0] + 26, m.p[1] + 22], [m.p[0] - 26, m.p[1] + 22],
        [m.p[0], m.p[1] - 22], [m.p[0], m.p[1] + 26], [m.p[0] + 40, m.p[1]], [m.p[0] - 40, m.p[1]], [m.p[0] + 44, m.p[1] - 30], [m.p[0] - 44, m.p[1] - 30]].map(c => [c[0] + (c[0] > m.p[0] + 1 ? 1 : c[0] < m.p[0] - 1 ? -1 : 0) * clean(m.label).length * 5, c[1]]), m.label, 19) : null);
      const sLab = b.ser.map(q => { if (!q.label) return null; const c = [], L = q.curve, e = L[L.length - 1];
        [[24, -14], [24, 14], [0, -24], [0, 26], [-24, -18]].forEach(d => c.push([e[0] + d[0] + (d[0] > 0 ? q.label.length * 6 : d[0] < 0 ? -q.label.length * 6 : 0), e[1] + d[1]]));
        [0.85, 0.7, 0.55, 0.4, 0.25].forEach(f => { const i = Math.round((L.length - 1) * f), a = L[Math.max(0, i - 1)], bq = L[Math.min(L.length - 1, i + 1)], u = geo.unit(geo.sub(bq, a)), nv = [u[1], -u[0]];
          [1, -1].forEach(sd => c.push([L[i][0] + nv[0] * 24 * sd, L[i][1] + nv[1] * 24 * sd])); });
        return place(c, q.label, 21); });

      // 第 4 步：关键点的垂线和读数（画在图线下面）
      if (a3 > 0) b.marks.forEach((m, i) => { const t = sub(a3, i / b.marks.length * 0.5, i / b.marks.length * 0.5 + 0.5);
        if (m.lines && t > 0){ pl.drop(g, m.x, m.y, { opacity: t, color: "aux" }); } });
      if (a3 > 0){ const t = sub(a3, 0.4, 1);
        dropX.forEach(q => T(g, q.px, ax0 + 22, num(q.v, 4), { size: 16, anchor: "middle", fill: b.mcol, weight: 600, opacity: t }));
        dropY.forEach(q => T(g, ay0 - 9, q.py + 5, num(q.v, 4), { size: 16, anchor: "end", fill: b.mcol, weight: 600, opacity: t })); }
      // 连线
      b.ser.forEach((q, i) => { const n = b.ser.length, t = sub(a2, i / n, (i + 0.85) / n);
        if (a2 > 0) polyProg(g, q.curve, ease(t), { color: q.color, width: 3.4 });
        if (sLab[i]) T(g, sLab[i][0], sLab[i][1], q.label, { size: 21, anchor: "middle", fill: q.color, weight: 600, opacity: sub(a2, (i + 0.6) / n, (i + 1) / n) }); });
      // 描点（最后一步淡出，只留关键点）
      if (a1 > 0){ let c = 0; const nAll = b.ser.reduce((t, q) => t + q.dots.length, 0);
        b.ser.forEach(q => q.dots.forEach(p => { const t = clamp((a1 * (nAll + 2) - c) / 2, 0, 1); c++; if (t <= 0) return;
          dot(g, p, { r: 5 * (0.4 + 0.6 * easeOut(t)), color: q.color, opacity: t * (1 - a4) }); })); }
      // 关键点
      if (a3 > 0) b.marks.forEach((m, i) => { const t = sub(a3, i / b.marks.length * 0.5, i / b.marks.length * 0.5 + 0.5);
        if (t <= 0) return; if (s === 3) pulse(g, m.p, t, b.mcol, 7);
        dot(g, m.p, { r: 6 * easeOut(t), color: b.mcol });
        if (mLab[i]) T(g, mLab[i][0], mLab[i][1], m.label, { size: 19, anchor: "middle", fill: b.mcol, weight: 600, opacity: sub(t, 0.4, 1) }); });
    }
  };
})());
