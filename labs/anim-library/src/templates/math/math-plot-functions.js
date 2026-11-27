/* 通用函数图象 —— 给题目配图：若干条函数（一次 / 二次 / 反比例 / 水平线 / 竖直线 / 折线）、点、着色 */
JY.register((() => {
  const { S, T, fracT, vis, sub, ease, easeOut, num, rat, dot, poly, seg, pulse, clamp } = JY;
  const BOX = [64, 78, 900, 572];
  const TYPES = ["linear", "quadratic", "inverse", "hline", "vline", "polyline"];
  const TNAME = { linear: "一次函数", quadratic: "二次函数", inverse: "反比例函数", hline: "水平线", vline: "竖直线", polyline: "折线" };
  const COLS = ["main", "key", "ok", "alt"];
  const isNum = v => typeof v === "number" && isFinite(v);
  const BIG = 1000;

  /* ---------- 式子（字符串用 T 的写法，分数用 {f:[分子, 分母]}） ---------- */
  const R = x => rat(x, 12);
  const nItems = v => { const r = R(v); if (!r || r.d === 1) return [num(v)]; return [r.n < 0 ? "−" : "", { f: [String(Math.abs(r.n)), String(r.d)] }]; };
  function term(c, body, first){
    const out = [c < 0 ? (first ? "−" : " − ") : (first ? "" : " + ")], m = Math.abs(c), r = R(m);
    if (body && Math.abs(m - 1) < 1e-12) out.push(body);
    else if (r && r.d > 1){ out.push({ f: [String(r.n), String(r.d)] }); if (body) out.push(body); }
    else out.push(num(m) + (body || ""));
    return out;
  }
  function lin(cs, bodies){ const out = []; cs.forEach((c, i) => { if (Math.abs(c) < 1e-12) return; out.push(...term(c, bodies[i], !out.length)); }); return out.length ? out : ["0"]; }
  /* 用户写的标注：没有反引号时，把拉丁字母变斜体、y1 写成 y₁、x^2 写成 x² */
  function pretty(s){
    s = String(s).replace(/-/g, "−");
    if (s.includes("`")) return s;
    s = s.replace(/\^(\d+)/g, "^{$1}").replace(/(^|[^A-Za-z])([A-Za-z])(\d+)(?![\d.])/g, "$1$2_{$3}");
    return s.replace(/[A-Za-z]/g, "`$&`").replace(/`_\{/g, "`_{");
  }
  function fnItems(f){
    if (f.label != null) return [pretty(f.label)];
    switch (f.type){
      case "linear": return ["`y` = ", ...lin([f.k, f.b], ["`x`", ""])];
      case "quadratic": return ["`y` = ", ...lin([f.a, f.b, f.c], ["`x`^{2}", "`x`", ""])];
      case "inverse": return ["`y` = " + (f.k < 0 ? "−" : ""), { f: [num(Math.abs(f.k)), "`x`"] }];
      case "hline": return ["`y` = ", ...nItems(f.y)];
      case "vline": return ["`x` = ", ...nItems(f.x)];
      default: return null;
    }
  }
  const hs = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");
  const html = items => items.map(it => typeof it === "string" ? hs(it) : JY.fracH(hs(it.f[0]), hs(it.f[1]))).join("");
  /* 在 g 里排一行式子（起点 0、基线 0），返回 { g, w, h } */
  function rowAt(g, items, o){
    const size = o.size, gg = S(g, "g", { opacity: o.opacity }), sp = size * 0.27; let cur = 0, tall = false;
    items.forEach(it => {
      if (it == null || it === "") return;
      if (typeof it === "string"){
        const lead = it.match(/^ */)[0].length, trail = it.match(/ *$/)[0].length, body = it.trim(); cur += lead * sp; if (!body) return;
        const t = T(gg, cur, 0, body, { size, fill: o.fill, weight: o.weight, haloW: 6 });
        let w = body.replace(/[`{}_^]/g, "").length * size * 0.52; try { const m = t.getComputedTextLength(); if (m > 0) w = m; } catch (e) {}
        cur += w + trail * sp;
      } else {
        tall = true; const fg = S(gg, "g", {}), fs = Math.max(15, size * 0.8);
        const w = fracT(fg, 0, -size * 0.32, it.f[0], it.f[1], { size: fs, fill: o.fill, weight: o.weight, haloW: 5 });
        fg.setAttribute("transform", `translate(${(cur + w / 2 + 1).toFixed(1)},0)`); cur += w + 2;
      }
    });
    return { g: gg, w: cur, h: tall ? size * 1.85 : size * 0.86 };
  }

  /* ---------- 标注避让 ---------- */
  function placer(bound){
    const lines = [], boxes = [];
    const DIR = { r: [1, 0], l: [-1, 0], u: [0, -1], d: [0, 1], ur: [1, -1], ul: [-1, -1], dr: [1, 1], dl: [-1, 1] };
    const hit = (a, b, r) => { let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
      const c = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const t = q / p; if (p < 0){ if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } return true; };
      return c(-dx, a[0] - r[0]) && c(dx, r[2] - a[0]) && c(-dy, a[1] - r[1]) && c(dy, r[3] - a[1]); };
    const ovl = (r, q, m) => r[0] < q[2] + m && r[2] > q[0] - m && r[1] < q[3] + m && r[3] > q[1] - m;
    const score = (r, own) => { let pen = 0;
      if (r[0] < bound[0] || r[1] < bound[1] || r[2] > bound[2] || r[3] > bound[3]) pen += 3000;
      boxes.forEach(q => { if (ovl(r, q, 4)) pen += 200; });
      const rr = [r[0] - 3, r[1] - 2, r[2] + 3, r[3] + 2];
      lines.forEach((L, li) => { for (let j = 0; j + 1 < L.length; j++) if (hit(L[j], L[j + 1], rr)){ pen += li === own ? 60 : 90; break; } });
      return pen; };
    return {
      line(pts){ lines.push(pts); return lines.length - 1; },
      box(r){ boxes.push(r); },
      pt(p, rad = 7){ boxes.push([p[0] - rad, p[1] - rad, p[0] + rad, p[1] + rad]); },
      /* 在若干个候选锚点（按优先顺序）周围找位置。lab = { g, w, h, size }。返回所用的锚点 */
      place(lab, anchors, o = {}){
        const dirs = o.dirs || ["ur", "ul", "dr", "dl", "u", "d", "r", "l"], dist = o.dist == null ? 9 : o.dist; let best = null;
        anchors.forEach((p, ai) => dirs.forEach((nm, di) => { const d = DIR[nm], f = d[0] && d[1] ? 0.72 : 1;
          [0, 12, 26, 44].forEach(ex => {
            const cx = p[0] + d[0] * (dist * f + ex + lab.w / 2), cy = p[1] + d[1] * (dist * f + ex + lab.h / 2), r = [cx - lab.w / 2, cy - lab.h / 2, cx + lab.w / 2, cy + lab.h / 2];
            const pen = score(r, o.own) + ai * (o.anchorCost || 4) + di * 2 + ex * 0.9;
            if (!best || pen < best.pen) best = { pen, cx, cy, r, p };
          }); }));
        lab.g.setAttribute("transform", `translate(${(best.cx - lab.w / 2).toFixed(1)},${(best.cy + lab.size * 0.3).toFixed(1)})`);
        boxes.push(best.r); return best;
      }
    };
  }

  /* ---------- 参数整理与校验 ---------- */
  function norm(P){
    const F = P.functions;
    if (!Array.isArray(F)) return { error: "functions 必须是数组，如 [{\"type\":\"linear\",\"k\":2,\"b\":1}]。" };
    if (F.length < 1 || F.length > 4) return { error: `functions 要有 1 ~ 4 条函数，现在是 ${F.length} 条。` };
    const fns = [];
    for (let i = 0; i < F.length; i++){
      const f = F[i], nm = `第 ${i + 1} 条函数`;
      if (!f || typeof f !== "object" || Array.isArray(f)) return { error: `${nm}必须是对象，如 {"type":"linear","k":2,"b":1}。` };
      if (!TYPES.includes(f.type)) return { error: `${nm}的 type 只能是 linear、quadratic、inverse、hline、vline、polyline 之一，现在是 ${JSON.stringify(f.type)}。` };
      const need = { linear: ["k", "b"], quadratic: ["a", "b", "c"], inverse: ["k"], hline: ["y"], vline: ["x"], polyline: [] }[f.type];
      for (const key of need) if (!isNum(f[key])) return { error: `${nm}（${TNAME[f.type]}）要给数值 ${need.join("、")}，缺少或不是数：${key}。` };
      for (const key of need) if (Math.abs(f[key]) > BIG) return { error: `${nm}的 ${key} = ${num(f[key])} 太大了，请让各系数的绝对值不超过 ${BIG}。` };
      if (f.type === "quadratic" && f.a === 0) return { error: `${nm}是二次函数，a 不能等于 0（a = 0 时请用 linear）。` };
      if (f.type === "inverse" && f.k === 0) return { error: `${nm}是反比例函数 y = k/x，k 不能等于 0。` };
      const g = { type: f.type, i };
      need.forEach(k => g[k] = f[k]);
      if (f.type === "polyline"){
        const pts = f.points;
        if (!Array.isArray(pts) || pts.length < 2 || pts.length > 20 || pts.some(p => !Array.isArray(p) || p.length !== 2 || !isNum(p[0]) || !isNum(p[1]) || Math.abs(p[0]) > BIG || Math.abs(p[1]) > BIG))
          return { error: `${nm}是折线，points 必须是 2 ~ 20 个 [x, y]，如 [[0,0],[2,4],[5,4]]。` };
        for (let j = 1; j < pts.length; j++) if (pts[j][0] === pts[j - 1][0] && pts[j][1] === pts[j - 1][1]) return { error: `${nm}的折线有两个相邻的点重合：(${num(pts[j][0])}, ${num(pts[j][1])})。` };
        g.points = pts.map(p => [p[0], p[1]]); g.mono = pts.every((p, j) => j === 0 || p[0] > pts[j - 1][0]);
      }
      if (f.label != null){ if (typeof f.label !== "string" || !f.label.trim() || f.label.length > 24) return { error: `${nm}的 label 必须是 1 ~ 24 个字的字符串。` }; g.label = f.label.trim(); }
      if (f.color != null){ if (!COLS.includes(f.color)) return { error: `${nm}的 color 只能是 main、key、ok、alt 之一。` }; g.color = f.color; }
      else g.color = COLS[i];
      if (f.dash != null){ if (typeof f.dash !== "boolean") return { error: `${nm}的 dash 必须是 true 或 false。` }; g.dash = f.dash; }
      for (const key of ["from", "to"]) if (f[key] != null){
        if (f.type === "polyline") return { error: `${nm}是折线，不用 from / to，折线的范围由 points 决定。` };
        if (!isNum(f[key]) || Math.abs(f[key]) > BIG) return { error: `${nm}的 ${key} 必须是数（绝对值不超过 ${BIG}）。` };
        g[key] = f[key]; }
      if (g.from != null && g.to != null && !(g.from < g.to)) return { error: `${nm}的 from（${num(g.from)}）必须小于 to（${num(g.to)}）。` };
      if (f.type === "inverse" && g.from != null && g.to != null && g.from <= 0 && g.to >= 0 && (g.from === 0 || g.to === 0)){ /* 端点为 0 可以，自动断开 */ }
      fns.push(g);
    }
    // 点
    const pts = [];
    if (P.points != null){
      if (!Array.isArray(P.points)) return { error: "points 必须是数组，每项 { \"x\": 2, \"y\": 3, \"label\": \"A\" }。" };
      if (P.points.length > 10) return { error: `points 最多 10 个，现在是 ${P.points.length} 个。` };
      for (let i = 0; i < P.points.length; i++){
        let p = P.points[i]; if (Array.isArray(p) && p.length === 2) p = { x: p[0], y: p[1] };
        if (!p || typeof p !== "object" || !isNum(p.x) || !isNum(p.y)) return { error: `第 ${i + 1} 个点要写成 { "x": 数, "y": 数 }，可加 "label"、"hollow"、"drop"。` };
        if (Math.abs(p.x) > BIG || Math.abs(p.y) > BIG) return { error: `第 ${i + 1} 个点的坐标太大了（绝对值请不超过 ${BIG}）。` };
        if (p.label != null && (typeof p.label !== "string" || p.label.length > 16)) return { error: `第 ${i + 1} 个点的 label 必须是不超过 16 个字的字符串。` };
        for (const key of ["hollow", "drop"]) if (p[key] != null && typeof p[key] !== "boolean") return { error: `第 ${i + 1} 个点的 ${key} 必须是 true 或 false。` };
        pts.push({ x: p.x, y: p.y, label: p.label ? p.label.trim() : null, hollow: !!p.hollow, drop: !!p.drop });
      }
    }
    // 画面范围
    let win = null;
    if (P.window != null){
      const w = P.window;
      if (!w || typeof w !== "object" || !["xmin", "xmax", "ymin", "ymax"].every(k => isNum(w[k]))) return { error: "window 要写成 { \"xmin\": -5, \"xmax\": 5, \"ymin\": -4, \"ymax\": 6 }，四个都必须是数。不确定就不要给 window，模板会自动取。" };
      if (!(w.xmin < w.xmax) || !(w.ymin < w.ymax)) return { error: "window 里必须 xmin < xmax，ymin < ymax。" };
      if (w.xmax - w.xmin < 0.5 || w.ymax - w.ymin < 0.5 || w.xmax - w.xmin > 2000 || w.ymax - w.ymin > 2000) return { error: "window 的宽、高要在 0.5 ~ 2000 之间。" };
      win = { xmin: w.xmin, xmax: w.xmax, ymin: w.ymin, ymax: w.ymax };
    }
    if (P.equal != null && typeof P.equal !== "boolean") return { error: "equal 必须是 true 或 false。" };
    // 着色
    let shades = [];
    if (P.shade != null){
      const L = Array.isArray(P.shade) ? P.shade : [P.shade];
      if (L.length > 3) return { error: "shade 最多 3 块。" };
      for (let i = 0; i < L.length; i++){
        const s = L[i], nm = L.length > 1 ? `第 ${i + 1} 块着色` : "着色（shade）";
        if (!s || typeof s !== "object" || !Array.isArray(s.between) || s.between.length !== 2) return { error: `${nm}要写成 { "between": [0, 1], "from": 0, "to": 3 }，between 是两条函数在 functions 里的序号（从 0 数），也可以写 [0, "x"] 表示与 x 轴之间。` };
        const [a, b] = s.between, okIdx = v => Number.isInteger(v) && v >= 0 && v < fns.length;
        if (!okIdx(a) || !(okIdx(b) || b === "x") || a === b) return { error: `${nm}的 between = ${JSON.stringify(s.between)} 不对：要两个不同的序号（0 ~ ${fns.length - 1}），第二个也可以是 "x"（x 轴）。` };
        for (const j of [a, b]) if (j !== "x"){ const t = fns[j].type;
          if (t === "vline") return { error: `${nm}用到的第 ${j + 1} 条是竖直线，不能用来着色。` };
          if (t === "polyline" && !fns[j].mono) return { error: `${nm}用到的第 ${j + 1} 条折线横坐标不是从小到大，不能用来着色。` }; }
        for (const key of ["from", "to"]) if (s[key] != null && (!isNum(s[key]) || Math.abs(s[key]) > BIG)) return { error: `${nm}的 ${key} 必须是数。` };
        if (s.color != null && !COLS.includes(s.color)) return { error: `${nm}的 color 只能是 main、key、ok、alt 之一。` };
        shades.push({ a, b, from: s.from, to: s.to, color: s.color || fns[a].color });
      }
    }
    return { fns, pts, win, shades, equal: P.equal };
  }

  /* 第 i 条函数在 x 处的值（不在定义范围里返回 NaN） */
  function fval(f, x){
    if (f === "x") return 0;
    if (f.from != null && x < f.from - 1e-9) return NaN;
    if (f.to != null && x > f.to + 1e-9) return NaN;
    switch (f.type){
      case "linear": return f.k * x + f.b;
      case "quadratic": return f.a * x * x + f.b * x + f.c;
      case "inverse": return Math.abs(x) < 1e-12 ? NaN : f.k / x;
      case "hline": return f.y;
      case "polyline": { const p = f.points; if (!f.mono || x < p[0][0] - 1e-9 || x > p[p.length - 1][0] + 1e-9) return NaN;
        for (let j = 1; j < p.length; j++) if (x <= p[j][0] + 1e-12){ const t = (x - p[j - 1][0]) / (p[j][0] - p[j - 1][0]); return p[j - 1][1] + (p[j][1] - p[j - 1][1]) * t; }
        return p[p.length - 1][1]; }
      default: return NaN;
    }
  }
  /* 两条函数（或与 x 轴）在 [x0, x1] 里的交点横坐标 */
  function crossings(fa, fb, x0, x1){
    const d = x => fval(fa, x) - (fb === "x" ? 0 : fval(fb, x)), out = [], n = 600;
    let px = x0, pd = d(x0);
    if (Math.abs(pd) < 1e-9) out.push(x0);
    for (let i = 1; i <= n; i++){
      const x = x0 + (x1 - x0) * i / n, v = d(x);
      if (isFinite(v) && Math.abs(v) < 1e-9){ if (!out.length || Math.abs(out[out.length - 1] - x) > 1e-6) out.push(x); }
      else if (isFinite(pd) && isFinite(v) && pd * v < 0 && Math.abs(pd) > 1e-9){
        let lo = px, hi = x, dl = pd;
        for (let k = 0; k < 60; k++){ const m = (lo + hi) / 2, dm = d(m); if (!isFinite(dm)) break; if (dl * dm <= 0) hi = m; else { lo = m; dl = dm; } }
        const r = (lo + hi) / 2; if (Math.abs(d(r)) < 1e-6 && (!out.length || Math.abs(out[out.length - 1] - r) > 1e-6)) out.push(r);
      }
      px = x; pd = v;
    }
    return out;
  }

  /* 自动画面范围 */
  function autoWin(N){
    const xs = [0], ys = [0], add = (x, y) => { if (isFinite(x)) xs.push(x); if (isFinite(y)) ys.push(y); };
    N.fns.forEach(f => {
      const hasD = f.from != null || f.to != null;
      if (f.from != null) add(f.from, f.type === "vline" ? f.from : fval(f, f.from));
      if (f.to != null) add(f.to, f.type === "vline" ? f.to : fval(f, f.to));
      switch (f.type){
        case "linear": if (!hasD){ add(f.k !== 0 ? -f.b / f.k : NaN, f.b); if (f.k === 0) add(-2, NaN), add(2, NaN); } break;
        case "quadratic": { const h = -f.b / (2 * f.a), k = f.c - f.b * f.b / (4 * f.a);
          if (!hasD || ((f.from == null || h >= f.from) && (f.to == null || h <= f.to))) add(h, k);
          if (!hasD){ const D = f.b * f.b - 4 * f.a * f.c; if (D >= 0) [(-f.b - Math.sqrt(D)) / (2 * f.a), (-f.b + Math.sqrt(D)) / (2 * f.a)].forEach(x => add(x, 0));
            add(0, f.c); const w = clamp(Math.sqrt(6.5 / Math.abs(f.a)) + 0.6, 1.8, 3.3); add(h - w, k + Math.sign(f.a) * Math.min(6.5 * Math.abs(f.a), 8)); add(h + w, NaN); }
          break; }
        case "inverse": { const r = clamp(2 * Math.sqrt(Math.abs(f.k)), 2, 12);
          if (!hasD){ add(-r, -r); add(r, r); }
          else { const lo = f.from != null ? f.from : -r, hi = f.to != null ? f.to : r; add(lo, NaN); add(hi, NaN);
            [lo, hi, (lo + hi) / 2].forEach(x => { const y = fval(f, x); if (isFinite(y) && Math.abs(y) <= 3 * r) add(NaN, y); }); }
          break; }
        case "hline": add(NaN, f.y); break;
        case "vline": add(f.x, NaN); break;
        case "polyline": f.points.forEach(p => add(p[0], p[1])); break;
      }
    });
    N.pts.forEach(p => add(p.x, p.y));
    N.shades.forEach(s => { if (s.from != null) add(s.from, NaN); if (s.to != null) add(s.to, NaN); });
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const grow = (a, b, m) => { if (b - a < m){ const c = (a + b) / 2; return [c - m / 2, c + m / 2]; } return [a, b]; };
    [x0, x1] = grow(x0, x1, 4); [y0, y1] = grow(y0, y1, 4);
    const px = 0.08 * (x1 - x0) + 0.6, py = 0.08 * (y1 - y0) + 0.6;
    return { xmin: x0 - px, xmax: x1 + px, ymin: y0 - py, ymax: y1 + py };
  }

  function build(P){
    const N = norm(P); if (N.error) return N;
    const w = N.win || autoWin(N), Wb = BOX[2] - BOX[0], Hb = BOX[3] - BOX[1];
    let ux = Wb / (w.xmax - w.xmin), uy = Hb / (w.ymax - w.ymin), equal = N.equal !== false;
    if (N.equal == null && Math.max(ux, uy) / Math.min(ux, uy) > 2.5) equal = false;
    if (equal) ux = uy = Math.min(ux, uy);
    const pl = JY.plane({ ...w, box: BOX, equal, tickX: JY.niceStep(ux, 44), tickY: JY.niceStep(uy, 38) });
    // 着色范围
    for (let i = 0; i < N.shades.length; i++){
      const s = N.shades[i], fa = N.fns[s.a], fb = s.b === "x" ? "x" : N.fns[s.b], nm = N.shades.length > 1 ? `第 ${i + 1} 块着色` : "着色（shade）";
      if (s.from == null || s.to == null){
        const cr = crossings(fa, fb, pl.xl, pl.xr);
        if (s.from == null && s.to == null){ if (cr.length < 2) return { error: `${nm}没有给 from、to，而这两条线在画面里没有两个交点，围不成区域。请给出 from 和 to。` }; s.from = cr[0]; s.to = cr[1]; }
        else if (s.from == null){ const c = cr.filter(x => x < s.to - 1e-9); if (!c.length) return { error: `${nm}只给了 to，左边找不到两线的交点。请把 from 也写上。` }; s.from = c[c.length - 1]; }
        else { const c = cr.filter(x => x > s.from + 1e-9); if (!c.length) return { error: `${nm}只给了 from，右边找不到两线的交点。请把 to 也写上。` }; s.to = c[0]; }
      }
      if (!(s.from < s.to)) return { error: `${nm}的 from 必须小于 to。` };
      for (let j = 0; j <= 80; j++){ const x = s.from + (s.to - s.from) * j / 80;
        if (!isFinite(fval(fa, x)) || !isFinite(fval(fb, x))) return { error: `${nm}在 x = ${num(x)} 处有一条线没有定义（超出它的范围，或反比例函数的 x = 0）。请调整 from、to。` }; }
      if (s.to < pl.xl || s.from > pl.xr) return { error: `${nm}的范围不在画面里。` };
    }
    // 每条函数在画面里的可见部分（屏幕折线，若干段）
    const vis_ = N.fns.map(f => visible(f, pl));
    for (let i = 0; i < N.fns.length; i++) if (!vis_[i].some(L => L.length > 1)) return { error: `第 ${i + 1} 条函数在画面范围里看不到。${N.win ? "请调整 window，或者不给 window 让模板自动取。" : "请检查它的 from / to。"}` };
    for (let i = 0; i < N.pts.length; i++){ const p = N.pts[i]; if (!pl.inside(p.x, p.y, 4)) return { error: `点 (${num(p.x)}, ${num(p.y)}) 不在画面范围里。请调整 window，或者不给 window。` }; }
    for (let i = 0; i < N.pts.length; i++) for (let j = i + 1; j < N.pts.length; j++){ const a = N.pts[i], b = N.pts[j];
      if (Math.hypot(pl.sx(a.x) - pl.sx(b.x), pl.sy(a.y) - pl.sy(b.y)) < 8) return { error: `点 (${num(a.x)}, ${num(a.y)}) 和 (${num(b.x)}, ${num(b.y)}) 在图上几乎重合，请去掉一个或放大画面。` }; }
    return { ...N, pl, equal, vis: vis_ };
  }
  /* 函数在画面里的屏幕折线（可能断成几段） */
  function visible(f, pl){
    const { sx, sy, X0, X1, Y0, Y1 } = pl, segs = []; let cur = [];
    const inY = y => y >= Y0 - 1 && y <= Y1 + 1, flush = () => { if (cur.length > 1) segs.push(cur); cur = []; };
    if (f.type === "vline"){
      const x = sx(f.x); if (x < X0 - 1 || x > X1 + 1) return [];
      const a = f.from != null ? clamp(sy(f.from), Y0, Y1) : Y1, b = f.to != null ? clamp(sy(f.to), Y0, Y1) : Y0;
      return a - b > 1 ? [[[x, a], [x, b]]] : [];
    }
    if (f.type === "polyline"){
      // 用裁剪：每段线和坐标区相交的部分
      const p = f.points.map(q => [sx(q[0]), sy(q[1])]);
      for (let j = 1; j < p.length; j++){ const c = JY.extend(p[j - 1], p[j], [X0, Y0, X1, Y1]); if (!c) { flush(); continue; }
        const d = [p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]], L2 = d[0] * d[0] + d[1] * d[1];
        const tt = c.map(q => ((q[0] - p[j - 1][0]) * d[0] + (q[1] - p[j - 1][1]) * d[1]) / L2).sort((u, v) => u - v);
        const t0 = Math.max(0, tt[0]), t1 = Math.min(1, tt[1]); if (t1 - t0 < 1e-6){ flush(); continue; }
        const A = [p[j - 1][0] + d[0] * t0, p[j - 1][1] + d[1] * t0], B = [p[j - 1][0] + d[0] * t1, p[j - 1][1] + d[1] * t1];
        if (cur.length && Math.hypot(cur[cur.length - 1][0] - A[0], cur[cur.length - 1][1] - A[1]) > 0.5) flush();
        if (!cur.length) cur.push(A); cur.push(B); }
      flush(); return segs;
    }
    const a = Math.max(f.from != null ? f.from : -Infinity, pl.xl), b = Math.min(f.to != null ? f.to : Infinity, pl.xr);
    if (!(b > a)) return [];
    const n = 300; let prev = null;
    for (let i = 0; i <= n; i++){ const x = a + (b - a) * i / n, y = fval(f, x), py = sy(y);
      if (!isFinite(y) || !inY(py) || (prev != null && Math.abs(py - prev) > (Y1 - Y0))){ flush(); prev = isFinite(y) && inY(py) ? py : null; if (prev != null) cur.push([sx(x), py]); continue; }
      cur.push([sx(x), py]); prev = py; }
    flush(); return segs;
  }
  /* 折线按长度画出一部分 */
  function partial(pts, t){
    if (t >= 1) return pts; const L = []; let tot = 0;
    for (let j = 1; j < pts.length; j++){ const l = Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]); L.push(l); tot += l; }
    let need = tot * t; const out = [pts[0]];
    for (let j = 1; j < pts.length; j++){ if (need >= L[j - 1]){ out.push(pts[j]); need -= L[j - 1]; } else { const u = need / (L[j - 1] || 1); out.push([pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * u, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * u]); break; } }
    return out;
  }
  const strip = h => h.replace(/<[^>]*>/g, "");

  return {
    id: "math-plot-functions", subject: "数学", module: "通用画图", title: "通用函数图象",
    desc: "给题目配函数图：在同一坐标系里画 1~4 条函数（一次、二次、反比例、水平线、竖直线、折线），标点（可空心、可向两轴作垂线），并给两条函数之间的区域着色。没有专门模板的函数图都用它。",
    kps: ["函数图象", "一次函数与反比例函数的交点", "二次函数与一次函数的交点", "分段函数（折线）图象", "函数与图形面积", "数形结合"],
    params: [
      { key: "functions", label: "函数", type: "json", desc: "数组，1~4 项。每项 { \"type\": 类型, 系数…, \"label\"?: 标注, \"color\"?: \"main\"|\"key\"|\"ok\"|\"alt\", \"from\"?: 数, \"to\"?: 数, \"dash\"?: true }。类型与系数：linear {k,b}（y = kx + b）；quadratic {a,b,c}（a ≠ 0）；inverse {k}（y = k/x，k ≠ 0）；hline {y}；vline {x}（它的 from/to 指 y 的范围）；polyline {points: [[x,y],…]}（2~20 个点）。不给 label 就自动写解析式。如 [{\"type\":\"linear\",\"k\":1,\"b\":1},{\"type\":\"inverse\",\"k\":6}]" },
      { key: "points", label: "点", type: "json", optional: true, desc: "数组，最多 10 个，每项 { \"x\": 数, \"y\": 数, \"label\"?: \"A(2, 3)\", \"hollow\"?: true（空心点）, \"drop\"?: true（向两轴作垂线） }" },
      { key: "window", label: "画面范围", type: "json", optional: true, desc: "{ \"xmin\": -5, \"xmax\": 5, \"ymin\": -4, \"ymax\": 6 }。不给就按函数和点自动取（推荐）" },
      { key: "equal", label: "两轴单位长度相同", type: "bool", optional: true },
      { key: "shade", label: "着色", type: "json", optional: true, desc: "{ \"between\": [0, 1], \"from\"?: 数, \"to\"?: 数, \"color\"?: … }：给第 0 条与第 1 条函数之间、x 从 from 到 to 的区域着色（序号从 0 数）；between 的第二项写 \"x\" 表示与 x 轴之间。from/to 不给就取两线的交点。也可以是这样的对象组成的数组（最多 3 块）" } ],
    presets: [
      { name: "一次函数与反比例函数", p: { functions: [{ type: "linear", k: 1, b: 1 }, { type: "inverse", k: 6 }],
        points: [{ x: 2, y: 3, label: "A(2, 3)" }, { x: -3, y: -2, label: "B(−3, −2)" }], shade: { between: [0, 1], from: 2, to: 5 } } },
      { name: "二次函数与直线", p: { functions: [{ type: "quadratic", a: 1, b: -2, c: -3 }, { type: "linear", k: 1, b: -3 }],
        points: [{ x: 0, y: -3, label: "A" }, { x: 3, y: 0, label: "B" }], shade: { between: [1, 0] } } },
      { name: "分段折线", p: { functions: [{ type: "polyline", points: [[0, 0], [2, 4], [5, 4], [7, 0]], label: "s" }],
        points: [{ x: 2, y: 4, label: "A", drop: true }, { x: 5, y: 4, label: "B", drop: true }], shade: { between: [0, "x"], from: 2, to: 5 } } },
      { name: "两条直线与 y 轴围成的区域", p: { functions: [{ type: "linear", k: 1, b: 1, label: "l1" }, { type: "linear", k: -1, b: 3, label: "l2" }],
        points: [{ x: 1, y: 2, label: "P(1, 2)" }, { x: 0, y: 1, label: "A" }, { x: 0, y: 3, label: "B" }], shade: { between: [0, 1], from: 0 } } },
      { name: "自变量有范围", p: { functions: [{ type: "quadratic", a: -1, b: 0, c: 4, from: -1, to: 3 }, { type: "hline", y: -5, dash: true, color: "alt" }],
        points: [{ x: -1, y: 3, label: "(−1, 3)" }, { x: 3, y: -5, hollow: true, label: "(3, −5)" }, { x: 0, y: 4, label: "最高点 (0, 4)" }], shade: { between: [0, 1], from: -1, to: 3, color: "alt" }, equal: false } },
      { name: "填错的例子（a = 0）", p: { functions: [{ type: "quadratic", a: 0, b: 1, c: 2 }] }, bad: true } ],
    validate(P){ const B = build(P); return B.error || null; },
    stepNames: ["建立坐标系", "画出函数", "标出点", "着色完成"],
    dur: (s, P) => s === 1 ? 700 + 650 * (Array.isArray(P.functions) ? Math.min(4, P.functions.length) : 1) : s === 2 ? 1500 : 1300,
    caption(P, s){
      const B = build(P);
      switch (s){
        case 0: return `建立平面直角坐标系，<i>x</i> 从 ${num(B.pl.xl, 1)} 到 ${num(B.pl.xr, 1)}${B.equal ? "，两轴单位长度相同" : "，两轴单位长度不同（按需要拉伸）"}。`;
        case 1: { const L = B.fns.map(f => { const it = fnItems(f); return it ? html(it) : TNAME[f.type]; });
          const one = `依次画出 ${L.join("、")} 的图象。`;
          const rng = B.fns.filter(f => f.from != null || f.to != null && f.type !== "vline").length ? "有范围的只画给定的部分。" : "";
          return strip(one).length + rng.length <= 70 ? one + rng : `依次画出这 ${B.fns.length} 条函数的图象。${rng}`; }
        case 2: { if (!B.pts.length) return "这张图不需要另外标点。";
          const named = B.pts.filter(p => p.label).map(p => hs(pretty(p.label)));
          const extra = B.pts.some(p => p.hollow) ? "空心点表示不包括这一点。" : "";
          const t = named.length ? `标出点 ${named.join("、")}。` : `标出 ${B.pts.length} 个点。`;
          return strip(t).length + extra.length <= 70 ? t + extra : `标出 ${B.pts.length} 个点。${extra}`; }
        default: { if (!B.shades.length) return "函数图画完了，可以直接当题图使用。";
          const s0 = B.shades[0], nm = j => j === "x" ? "<i>x</i> 轴" : (fnItems(B.fns[j]) ? html(fnItems(B.fns[j])) : `第 ${j + 1} 条线`);
          const t = `给 ${nm(s0.a)} 与 ${nm(s0.b)} 之间、<i>x</i> 从 ${num(s0.from)} 到 ${num(s0.to)} 的部分涂色${B.shades.length > 1 ? "（共 " + B.shades.length + " 块）" : ""}。`;
          return strip(t).length <= 70 ? t : `给指定的区域涂上颜色，共 ${B.shades.length} 块。`; }
      }
    },
    draw(g, P, s, k){
      const B = build(P), { pl } = B, a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3);
      T(g, 24, 38, "函数图象", { size: 27, fill: "main", weight: 600, halo: false });
      pl.grid(g, { opacity: a0 * 0.8 });
      const { sx, sy } = pl, nF = B.fns.length;

      // 着色（画在线下面）
      if (a3 > 0) B.shades.forEach((sh, i) => {
        const t = sub(a3, i / B.shades.length * 0.5, i / B.shades.length * 0.5 + 0.6), fa = B.fns[sh.a], fb = sh.b === "x" ? "x" : B.fns[sh.b], n = 160, up = [], dn = [];
        for (let j = 0; j <= n; j++){ const x = sh.from + (sh.to - sh.from) * j / n; up.push([sx(x), sy(fval(fa, x))]); dn.push([sx(x), sy(fval(fb, x))]); }
        const path = poly(g, [...up, ...dn.reverse()], { stroke: null, fill: sh.color + "S", opacity: 0.85 * t });
        path.setAttribute("clip-path", pl.clip(g));
      });
      pl.axes(g, { opacity: a0, progress: a0 });
      // 点的垂线
      if (a2 > 0) B.pts.forEach((p, i) => { if (p.drop) pl.drop(g, p.x, p.y, { opacity: sub(a2, i / B.pts.length * 0.6, i / B.pts.length * 0.6 + 0.4) }); });
      // 函数
      B.fns.forEach((f, i) => {
        const t = sub(a1, i / nF, (i + 1) / nF); if (t <= 0) return;
        const o = { color: f.color, dash: f.dash ? "10 7" : null };
        if (f.type === "vline") B.vis[i].forEach(L => seg(g, L[0], L[1], { color: f.color, width: 3.4, dash: f.dash ? "10 7" : null, progress: ease(t) }));
        else if (f.type === "polyline"){ const pts = f.points.map(q => [sx(q[0]), sy(q[1])]);
          const el = poly(g, partial(pts, ease(t)), { close: false, stroke: f.color, width: 3.4, dash: o.dash }); el.setAttribute("clip-path", pl.clip(g)); }
        else pl.plot(g, x => fval(f, x), { ...o, from: f.from, to: f.to, progress: t, n: 400 });
      });

      // ---- 标注：先点、后函数，位置用整张图算 ----
      const lab = placer([BOX[0] - 50, 50, BOX[2] + 40, 594]), O = [sx(0), sy(0)];
      const own = B.vis.map(segs => segs.map(L => lab.line(L)));
      lab.line([[pl.X0 - 12, clamp(O[1], pl.Y0, pl.Y1)], [pl.X1 + 22, clamp(O[1], pl.Y0, pl.Y1)]]);
      lab.line([[clamp(O[0], pl.X0, pl.X1), pl.Y0 - 20], [clamp(O[0], pl.X0, pl.X1), pl.Y1 + 10]]);
      B.pts.forEach(p => { const q = [sx(p.x), sy(p.y)]; lab.pt(q, 7);
        if (p.drop){ lab.line([q, [q[0], clamp(O[1], pl.Y0, pl.Y1)]]); lab.line([q, [clamp(O[0], pl.X0, pl.X1), q[1]]]); } });
      lab.box([20, 12, 140, 46]);
      if (pl.inside(0, 0)) lab.box([O[0] - 24, O[1] + 6, O[0] - 6, O[1] + 26]);
      lab.box([pl.X1, clamp(O[1], pl.Y0, pl.Y1) + 6, pl.X1 + 22, clamp(O[1], pl.Y0, pl.Y1) + 30]);
      lab.box([clamp(O[0], pl.X0, pl.X1) - 26, pl.Y0 - 30, clamp(O[0], pl.X0, pl.X1) - 6, pl.Y0 - 4]);
      // 点
      B.pts.forEach((p, i) => {
        const t = sub(a2, i / B.pts.length * 0.6, i / B.pts.length * 0.6 + 0.4), q = [sx(p.x), sy(p.y)];
        const L = p.label ? rowAt(g, [pretty(p.label)], { size: 19, fill: "ink", opacity: t }) : null;
        if (L){ L.size = 19; lab.place(L, [q], { dist: 8 }); }
        if (t > 0){ if (s === 2 && t < 1) pulse(g, q, t, "key", 7); dot(g, q, { r: 5.5 * easeOut(t), color: "ink", hollow: p.hollow, width: 2.6 }); }
      });
      B.pts.forEach(p => lab.pt([sx(p.x), sy(p.y)], 12));
      // 函数的标注：沿可见部分挑锚点
      B.fns.forEach((f, i) => {
        const it = fnItems(f); if (!it) return;
        const t = sub(a1, (i + 0.7) / nF, (i + 1) / nF);
        const L = rowAt(g, it, { size: 20, fill: f.color, weight: 600, opacity: t }); L.size = 20;
        const segs = B.vis[i], anchors = [];
        const fr = [0.86, 0.72, 0.94, 0.6, 0.45, 0.3, 0.18, 0.08];
        segs.slice().sort((u, v) => v.length - u.length).forEach(S0 => fr.forEach(q => anchors.push(S0[Math.round(q * (S0.length - 1))])));
        lab.place(L, anchors, { own: own[i][0], anchorCost: 3, dist: 9 });
      });
    }
  };
})());
