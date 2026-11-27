/* 求二次函数的解析式 —— 一般式 / 顶点式 / 交点式（待定系数法） */
JY.register((() => {
  const { S, T, fracT, vis, sub, ease, easeOut, num, rat, dot, card, pulse } = JY;
  const BOX = [56, 86, 566, 566];
  const PAN = [592, 70, 348, 512];
  const METHODS = ["general", "vertex", "roots"];

  /* ---- 标注自动避让 ---- */
  function placer(bound){
    const lines = [], boxes = [];
    const DIR = { r: [1, 0], l: [-1, 0], u: [0, -1], d: [0, 1], ur: [1, -1], ul: [-1, -1], dr: [1, 1], dl: [-1, 1] };
    const hit = (a, b, r) => { let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
      const c = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const t = q / p; if (p < 0){ if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } return true; };
      return c(-dx, a[0] - r[0]) && c(dx, r[2] - a[0]) && c(-dy, a[1] - r[1]) && c(dy, r[3] - a[1]); };
    const ovl = (r, q, m) => r[0] < q[2] + m && r[2] > q[0] - m && r[1] < q[3] + m && r[3] > q[1] - m;
    return {
      line(pts){ if (pts.length > 1) lines.push(pts); },
      box(r){ boxes.push(r); },
      pt(p, rad = 7){ boxes.push([p[0] - rad, p[1] - rad, p[0] + rad, p[1] + rad]); },
      put(g, p, text, o = {}){
        const size = o.size || 20, el = T(g, p[0], p[1], text, { size, anchor: "middle", fill: o.fill || "ink", weight: o.weight, opacity: o.opacity });
        let w = String(text).replace(/[`{}_^]/g, "").length * size * 0.56;
        try { const m = el.getComputedTextLength(); if (m > 0) w = m; } catch (e) {}
        const h = size * 0.86, dist = o.dist == null ? 9 : o.dist;
        let best = null;
        (o.dirs || ["ur", "ul", "dr", "dl", "u", "d", "r", "l"]).forEach((nm, i) => { const d = DIR[nm], f = d[0] && d[1] ? 0.72 : 1;
          [0, 12, 26].forEach(ex => {
            const cx = p[0] + d[0] * (dist * f + ex + w / 2), cy = p[1] + d[1] * (dist * f + ex + h / 2), r = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
            let pen = i * 3 + ex;
            if (r[0] < bound[0] || r[1] < bound[1] || r[2] > bound[2] || r[3] > bound[3]) pen += 2000;
            boxes.forEach(q => { if (ovl(r, q, 3)) pen += 150; });
            const rr = [r[0] - 2, r[1] - 1, r[2] + 2, r[3] + 1];
            lines.forEach(L => { for (let j = 0; j + 1 < L.length; j++) if (hit(L[j], L[j + 1], rr)){ pen += 70; break; } });
            if (!best || pen < best.pen) best = { pen, cx, cy, r };
          }); });
        el.setAttribute("x", best.cx.toFixed(1)); el.setAttribute("y", (best.cy + size * 0.35).toFixed(1));
        boxes.push(best.r); return el;
      }
    };
  }

  /* ---- 式子：由字符串（T 的写法）和分数 {f:[分子, 分母]} 组成的数组 ---- */
  const R = x => rat(x, 60);
  const fv = x => { const r = R(x); if (!r) return num(x); return r.d === 1 ? num(r.n) : (r.n < 0 ? "−" : "") + Math.abs(r.n) + "/" + r.d; };
  /* 一个数（可带符号）→ 式子 */
  function nItems(v){ const r = R(v); if (!r || r.d === 1) return [num(v)]; return [(r.n < 0 ? "−" : ""), { f: [String(Math.abs(r.n)), String(r.d)] }]; }
  /* 一项：系数 c 乘 body。first 表示是不是第一项 */
  function term(c, body, first){
    const out = [], m = Math.abs(c), r = R(m);
    out.push(c < 0 ? (first ? "−" : " − ") : (first ? "" : " + "));
    if (body && Math.abs(m - 1) < 1e-12) out.push(body);
    else if (r && r.d > 1){ out.push({ f: [String(r.n), String(r.d)] }); if (body) out.push(body); }
    else out.push(num(m) + (body || ""));
    return out;
  }
  function lin(cs, bodies){ const out = []; cs.forEach((c, i) => { if (Math.abs(c) < 1e-12) return; out.push(...term(c, bodies[i], !out.length)); }); return out.length ? out : ["0"]; }
  const shift = h => Math.abs(h) < 1e-12 ? "`x`" : ["(`x` " + (h > 0 ? "− " : "+ "), ...nItems(Math.abs(h)), ")"];
  const flatI = a => [].concat(...a.map(v => Array.isArray(v) ? flatI(v) : [v]));
  /* 一般式 */
  const genItems = (a, b, c) => lin([a, b, c], ["`x`^{2}", "`x`", ""]);
  /* 顶点式 a(x − h)² + k */
  function vtxItems(a, h, k){
    const sh = flatI([shift(h)]), sq = Math.abs(h) < 1e-12 ? ["`x`^{2}"] : [...sh, "^{2}"];
    const out = []; const co = term(a, "", true); if (Math.abs(Math.abs(a) - 1) < 1e-12) out.push(a < 0 ? "−" : ""); else out.push(...co);
    out.push(...sq); if (Math.abs(k) > 1e-12) out.push(...term(k, "", false));
    return out;
  }
  /* 交点式 a(x − x1)(x − x2) */
  function rootItems(a, x1, x2){
    const out = []; if (Math.abs(Math.abs(a) - 1) < 1e-12) out.push(a < 0 ? "−" : ""); else out.push(...term(a, "", true));
    const one = v => Math.abs(v) < 1e-12 ? ["`x`"] : flatI([shift(v)]);
    if (Math.abs(x1) < 1e-12) out.push(...one(x1), ...one(x2)); else out.push(...one(x1), ...one(x2));
    return out;
  }
  /* 带括号的数：负数加括号 */
  const par = v => v < 0 ? ["(", ...nItems(v), ")"] : nItems(v);
  /* 舞台上排一行式子，返回宽度；anchor: start | middle */
  function row(g, x, y, items, o = {}){
    const size = o.size || 20, gg = S(g, "g", { opacity: o.opacity }), inner = S(gg, "g", {}); let cur = 0;
    const sp = size * 0.27;
    items.forEach(it => {
      if (it == null || it === "") return;
      if (typeof it === "string"){
        const lead = it.match(/^ */)[0].length, trail = it.match(/ *$/)[0].length, body = it.trim();
        cur += lead * sp; if (!body){ return; }
        const t = T(inner, cur, y, body, { size, fill: o.fill || "ink", weight: o.weight, halo: false });
        let w = body.replace(/[`{}_^]/g, "").length * size * 0.5; try { w = t.getComputedTextLength(); } catch (e) {}
        cur += w + trail * sp;
      } else {
        const fg = S(inner, "g", {}), w = fracT(fg, 0, y - size * 0.32, it.f[0], it.f[1], { size: Math.max(16, size * 0.8), fill: o.fill || "ink", weight: o.weight, halo: false });
        fg.setAttribute("transform", `translate(${(cur + w / 2 + 1).toFixed(1)},0)`); cur += w + 2;
      }
    });
    let sc = 1; if (o.maxW && cur > o.maxW) sc = Math.max(0.9, o.maxW / cur);
    const x0 = o.anchor === "middle" ? x - cur * sc / 2 : x;
    inner.setAttribute("transform", `translate(${x0.toFixed(1)},${(y * (1 - sc)).toFixed(1)}) scale(${sc.toFixed(3)})`);
    return cur * sc;
  }
  /* 式子 → 讲解字幕 HTML */
  const hs = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");
  const html = items => items.map(it => typeof it === "string" ? hs(it) : JY.fracH(hs(it.f[0]), hs(it.f[1]))).join("");
  const hasFrac = items => items.some(it => it && typeof it === "object");

  function det3(m){ return m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]); }

  /* 结构检查 + 求系数 */
  function solve(P){
    const pts = P.points, M = P.method;
    if (!Array.isArray(pts) || pts.some(p => !Array.isArray(p) || p.length !== 2 || p.some(v => typeof v !== "number" || !isFinite(v))))
      return { error: "points 必须是坐标数组，每项 [x, y]，如 [[-1,0],[3,0],[0,3]]。" };
    const need = M === "vertex" ? 2 : 3;
    if (pts.length !== need) return { error: M === "general" ? `一般式要给 3 个点，现在给了 ${pts.length} 个。` : M === "vertex" ? `顶点式要给 2 个点：第 1 个是顶点，第 2 个是抛物线上另一点。现在给了 ${pts.length} 个。` : `交点式要给 3 个点：前 2 个是与 x 轴的交点，第 3 个是另一点。现在给了 ${pts.length} 个。` };
    if (pts.some(p => Math.abs(p[0]) > 10 || Math.abs(p[1]) > 30)) return { error: "坐标太大了，画不下。请让每个点满足 |x| ≤ 10、|y| ≤ 30。" };
    const xs = pts.map(p => p[0]);
    for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) if (Math.abs(xs[i] - xs[j]) < 1e-9)
      return { error: `有两个点的横坐标都是 ${num(xs[i])}。抛物线上同一个 x 只对应一个 y，请让各点横坐标互不相同。` };
    let a, b, c, h, k, x1, x2;
    if (M === "general"){
      const A = pts.map(p => [p[0] * p[0], p[0], 1]), y = pts.map(p => p[1]), D = det3(A);
      const rep = (j) => A.map((r, i) => r.map((v, jj) => jj === j ? y[i] : v));
      a = det3(rep(0)) / D; b = det3(rep(1)) / D; c = det3(rep(2)) / D;
      if (Math.abs(a) < 1e-9) return { error: "这三个点在同一条直线上，解出来 a = 0，不是二次函数。请换一个不共线的点。" };
    } else if (M === "vertex"){
      [h, k] = pts[0]; const [px, py] = pts[1];
      if (Math.abs(py - k) < 1e-9) return { error: "另一点的纵坐标和顶点相同，解出来 a = 0。抛物线上除顶点外，其他点都不和顶点一样高，请检查数据。" };
      a = (py - k) / ((px - h) * (px - h)); b = -2 * a * h; c = a * h * h + k;
    } else {
      if (Math.abs(pts[0][1]) > 1e-9 || Math.abs(pts[1][1]) > 1e-9) return { error: "交点式的前两个点是抛物线与 x 轴的交点，纵坐标必须是 0，如 [[-1,0],[3,0],[0,3]]。" };
      x1 = pts[0][0]; x2 = pts[1][0]; const [px, py] = pts[2];
      if (Math.abs(py) < 1e-9) return { error: "第 3 个点也在 x 轴上，抛物线与 x 轴最多两个交点，解不出 a。请换一个不在 x 轴上的点。" };
      a = py / ((px - x1) * (px - x2)); b = -a * (x1 + x2); c = a * x1 * x2;
    }
    h = -b / (2 * a); k = c - b * b / (4 * a);
    return { a, b, c, h, k, x1, x2, pts };
  }

  function build(P){
    const sol = solve(P); if (sol.error) return sol;
    const { a, h, k, pts } = sol, f = x => sol.a * x * x + sol.b * x + sol.c;
    const pxs = pts.map(p => p[0]), pys = pts.map(p => p[1]);
    let x0 = Math.min(0, ...pxs), x1 = Math.max(0, ...pxs); const spr = Math.max(x1 - x0, 2);
    if (h > x0 - spr && h < x1 + spr){                       // 顶点不太远：把顶点和已知点关于对称轴的对称点也放进画面
      const lo = x0 - 1.01 * spr, hi = x1 + 1.01 * spr; x0 = Math.min(x0, h); x1 = Math.max(x1, h);
      pxs.forEach(x => { const m = 2 * h - x; if (m > lo && m < hi){ x0 = Math.min(x0, m); x1 = Math.max(x1, m); } }); }
    const vin = h >= x0 - 1e-9 && h <= x1 + 1e-9;
    // 曲线在点附近的样子也要看得到：往外各多看一点
    const xsp = Math.max(x1 - x0, 2); x0 -= 0.16 * xsp + 0.3; x1 += 0.16 * xsp + 0.3;
    const ys = [0, ...pys]; if (vin) ys.push(k);
    let y0 = Math.min(...ys), y1 = Math.max(...ys); const ysp = Math.max(y1 - y0, 2);
    y0 -= 0.14 * ysp + 0.4; y1 += 0.14 * ysp + 0.4;
    const Wb = BOX[2] - BOX[0], Hb = BOX[3] - BOX[1];
    let ux = Wb / (x1 - x0), uy = Hb / (y1 - y0);
    if (Math.max(ux, uy) / Math.min(ux, uy) <= 1.5) ux = uy = Math.min(ux, uy);
    else { if (ux > 3 * uy) ux = 3 * uy; if (uy > 3 * ux) uy = 3 * ux; }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const pl = JY.plane({ xmin: cx - Wb / 2 / ux, xmax: cx + Wb / 2 / ux, ymin: cy - Hb / 2 / uy, ymax: cy + Hb / 2 / uy, box: BOX, equal: false,
      tickX: JY.niceStep(ux, 50), tickY: JY.niceStep(uy, 46) });
    return { ...sol, f, pl };
  }

  /* 文字材料：点名、设、方程、解、结果 */
  function texts(P, B){
    const M = P.method, pts = B.pts, cs = p => `(${fv(p[0])}, ${fv(p[1])})`;
    const names = M === "vertex" ? ["顶点", "`A`"] : ["`A`", "`B`", "`C`"];
    const capN = M === "vertex" ? ["顶点", "<i>A</i>"] : ["<i>A</i>", "<i>B</i>", "<i>C</i>"];
    const general = genItems(B.a, B.b, B.c);
    let setI, eqs, solI, finalI, finalNote = null;
    if (M === "general"){
      setI = ["设 `y` = `a``x`^{2} + `b``x` + `c`"];
      eqs = pts.map(p => [...lin([p[0] * p[0], p[0], 1], ["`a`", "`b`", "`c`"]), " = ", ...nItems(p[1])]);
      solI = ["解得 `a` = ", ...nItems(B.a), "，`b` = ", ...nItems(B.b), "，`c` = ", ...nItems(B.c)];
      finalI = ["`y` = ", ...general];
    } else if (M === "vertex"){
      const [h, k] = pts[0], [px, py] = pts[1];
      setI = ["设 `y` = `a`", ...(Math.abs(h) < 1e-12 ? ["`x`^{2}"] : [...flatI([shift(h)]), "^{2}"]), ...(Math.abs(k) > 1e-12 ? term(k, "", false) : [])];
      const d = px - h;
      eqs = [["`a` · ", ...par(d), "^{2}", ...(Math.abs(k) > 1e-12 ? term(k, "", false) : []), " = ", ...nItems(py)],
             [...lin([d * d], ["`a`"]), " = ", ...nItems(py - k)]];
      solI = ["解得 `a` = ", ...nItems(B.a)];
      finalI = ["`y` = ", ...vtxItems(B.a, h, k)]; finalNote = ["即 `y` = ", ...general];
    } else {
      const x1 = B.x1, x2 = B.x2, [px, py] = pts[2];
      const fac = v => Math.abs(v) < 1e-12 ? ["`x`"] : flatI([shift(v)]);
      setI = ["设 `y` = `a`", ...fac(x1), ...fac(x2)];
      const d1 = px - x1, d2 = px - x2;
      eqs = [["`a` · ", ...par(d1), " · ", ...par(d2), " = ", ...nItems(py)], [...lin([d1 * d2], ["`a`"]), " = ", ...nItems(py)]];
      solI = ["解得 `a` = ", ...nItems(B.a)];
      finalI = ["`y` = ", ...rootItems(B.a, x1, x2)]; finalNote = ["即 `y` = ", ...general];
    }
    if (eqs.length === 2 && JSON.stringify(eqs[1].slice(0, 2)) === JSON.stringify(["", "`a`"])) eqs.pop();   // 第二行就是 a = …，不再重复
    if (finalNote && JSON.stringify(finalNote.slice(1)) === JSON.stringify(finalI.slice(1))) finalNote = null;   // 顶点式和一般式写出来一样
    return { names, capN, cs, setI, eqs, solI, finalI, finalNote, general };
  }

  return {
    id: "math-func-quadratic-find", subject: "数学", module: "函数", title: "求二次函数的解析式",
    desc: "用待定系数法求二次函数解析式：已知三个点用一般式，已知顶点和一点用顶点式，已知与 x 轴两个交点和一点用交点式。分步写出设、代入、解、结果，最后画出抛物线验证经过已知点。",
    kps: ["待定系数法", "二次函数的一般式", "二次函数的顶点式", "二次函数的交点式（两点式）", "三元一次方程组"],
    params: [
      { key: "method", label: "设法", values: METHODS, names: ["一般式（已知三点）", "顶点式（已知顶点和一点）", "交点式（已知与 x 轴两交点和一点）"] },
      { key: "points", label: "已知点", type: "json", desc: "坐标数组，每项 [x, y]，|x| ≤ 10、|y| ≤ 30。一般式给 3 个点，如 [[-1,0],[3,0],[0,3]]；顶点式给 2 个点，第 1 个是顶点，如 [[1,4],[3,0]]；交点式给 3 个点，前 2 个是与 x 轴的交点（纵坐标为 0），如 [[-1,0],[3,0],[0,-3]]" } ],
    presets: [
      { name: "一般式：已知三点", p: { method: "general", points: [[-1, 0], [3, 0], [0, 3]] } },
      { name: "一般式：系数是分数", p: { method: "general", points: [[-4, 0], [2, 0], [0, -2]] } },
      { name: "顶点式：开口向下", p: { method: "vertex", points: [[1, 4], [3, 0]] } },
      { name: "顶点式：开口向上", p: { method: "vertex", points: [[-2, -3], [0, -1]] } },
      { name: "交点式", p: { method: "roots", points: [[-1, 0], [3, 0], [0, -3]] } },
      { name: "填错的例子（三点共线）", p: { method: "general", points: [[0, 1], [1, 2], [2, 3]] }, bad: true } ],
    validate(P){
      const B = build(P); if (B.error) return B.error;
      const sp = B.pts.map(p => B.pl.P(p));
      for (let i = 0; i < sp.length; i++) for (let j = i + 1; j < sp.length; j++) if (JY.geo.dist(sp[i], sp[j]) < 36)
        return `点 (${fv(B.pts[i][0])}, ${fv(B.pts[i][1])}) 和 (${fv(B.pts[j][0])}, ${fv(B.pts[j][1])}) 离得太近，画在图上分不开。请换一个离得远些的点。`;
      return null;
    },
    stepNames: ["描出已知点", "设解析式", "代入列方程", "解方程", "写解析式", "画图验证"],
    dur: [1300, 1300, 1600, 1300, 1300, 1800],
    caption(P, s){
      const B = build(P), X = texts(P, B), M = P.method, list = B.pts.map((p, i) => X.capN[i] + X.cs(p)).join("、");
      const fin = `<i>y</i> = ${html(X.finalI.slice(1))}`;
      switch (s){
        case 0: return M === "vertex" ? `已知抛物线的顶点是 ${X.cs(B.pts[0])}，并且经过点 <i>A</i>${X.cs(B.pts[1])}。先把它们描出来。`
          : M === "roots" ? `已知抛物线与 <i>x</i> 轴交于 <i>A</i>${X.cs(B.pts[0])}、<i>B</i>${X.cs(B.pts[1])}，并且经过点 <i>C</i>${X.cs(B.pts[2])}。先描出来。`
          : `已知抛物线经过 ${list} 三个点。先把它们描出来。`;
        case 1: return M === "vertex" ? `已知顶点，设<b>顶点式</b> ${html(X.setI).replace("设 ", "")}，只剩 <i>a</i> 一个待定系数。`
          : M === "roots" ? `已知与 <i>x</i> 轴的两个交点，设<b>交点式</b> ${html(X.setI).replace("设 ", "")}，只剩 <i>a</i> 待定。`
          : `已知三个一般的点，设<b>一般式</b> <i>y</i> = <i>ax</i><sup>2</sup> + <i>bx</i> + <i>c</i>，有 <i>a</i>、<i>b</i>、<i>c</i> 三个待定系数。`;
        case 2: return M === "general" ? `把三个点的坐标分别代入，得到关于 <i>a</i>、<i>b</i>、<i>c</i> 的<b>三元一次方程组</b>。`
          : `把点 ${M === "vertex" ? "<i>A</i>" + X.cs(B.pts[1]) : "<i>C</i>" + X.cs(B.pts[2])} 的坐标代入，得到关于 <i>a</i> 的一元一次方程。`;
        case 3: return `解${M === "general" ? "方程组" : "这个方程"}，得 <b>${html(X.solI).replace("解得 ", "")}</b>。`;
        case 4: return M === "general" || !X.finalNote ? `所以所求的解析式是 <b>${fin}</b>。` : `所以 <b>${fin}</b>，化成一般式是 <i>y</i> = ${html(X.general)}。`;
        default: return `画出这条抛物线：它经过每一个已知点，${B.a > 0 ? "<i>a</i> &gt; 0，开口向上" : "<i>a</i> &lt; 0，开口向下"}，顶点是 (${fv(B.h)}, ${fv(B.k)})。解析式求对了。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { pl } = B, X = texts(P, B);
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "求二次函数的解析式", { size: 27, fill: "main", weight: 600, halo: false });
      pl.grid(g, { opacity: a0 * 0.8 });
      pl.axes(g, { opacity: a0, progress: a0 });
      if (a5 > 0) pl.plot(g, B.f, { progress: sub(a5, 0, 0.6) });

      const sp = B.pts.map(p => pl.P(p)), O = pl.P([0, 0]);
      const lab = placer([pl.X0 - 40, 54, pl.X1 + 16, 592]);
      const curve = []; for (let i = 0; i <= 140; i++){ const x = pl.xl + (pl.xr - pl.xl) * i / 140, y = pl.sy(B.f(x)); if (y > pl.Y0 - 40 && y < pl.Y1 + 40) curve.push([pl.sx(x), y]); }
      lab.line(curve); lab.line([[pl.X0 - 12, O[1]], [pl.X1 + 22, O[1]]]); lab.line([[O[0], pl.Y0 - 20], [O[0], pl.Y1 + 10]]);
      sp.forEach(p => lab.pt(p, 7));
      if (pl.inside(0, 0)) lab.box([O[0] - 24, O[1] + 6, O[0] - 6, O[1] + 26]);
      lab.box([pl.X1, O[1] + 6, pl.X1 + 22, O[1] + 30]); lab.box([O[0] - 26, pl.Y0 - 30, O[0] - 6, pl.Y0 - 4]);
      // 已知点：依次长出来；最后一步变绿
      sp.forEach((p, i) => { const t = sub(a0, 0.35 + i * 0.18, 0.6 + i * 0.18); if (t <= 0) return;
        const okT = sub(a5, 0.55 + i * 0.12, 0.75 + i * 0.12);
        if (okT > 0 && okT < 1) pulse(g, p, okT, "ok", 8);
        dot(g, p, { r: 6.5 * easeOut(t), color: okT >= 0.5 ? "ok" : "key" });
        lab.put(g, p, X.names[i] + X.cs(B.pts[i]), { size: 19, fill: okT >= 0.5 ? "ok" : "key", opacity: t }); });

      // ---- 右侧推导 ----
      const [cx0, cy0, cw, ch] = PAN, x = cx0 + 18, maxW = cw - 34;
      card(g, cx0, cy0, cw, ch, { opacity: a0 });
      let y = cy0 + 40;
      const put = (items, op, o = {}) => { const fr = hasFrac(items); if (fr) y += 6;
        if (op > 0) row(g, o.x || x, y, items, { size: 20, maxW: maxW - ((o.x || x) - x), opacity: op, ...o }); y += fr ? 44 : 36; };
      put(["已知："], a0, { fill: "aux" }); y -= 6;
      B.pts.forEach((p, i) => put([X.names[i] + X.cs(p)], sub(a0, 0.35 + i * 0.18, 0.6 + i * 0.18), { fill: "key", x: x + 16 }));
      y += 6;
      put(X.setI, a1, { fill: "main", weight: 600 });
      // 方程（组）
      if (P.method === "general"){
        const top = y - 22; X.eqs.forEach((e, i) => put(e, sub(a2, 0.15 + i * 0.25, 0.4 + i * 0.25), { x: x + 22 }));
        const bot = y - 26;
        if (a2 > 0){ const bx = x + 8, my = (top + bot) / 2;
          S(g, "path", { d: `M${bx + 8} ${top} Q${bx} ${top} ${bx} ${top + 8} L${bx} ${my - 6} Q${bx} ${my} ${bx - 6} ${my} Q${bx} ${my} ${bx} ${my + 6} L${bx} ${bot - 8} Q${bx} ${bot} ${bx + 8} ${bot}`,
            fill: "none", stroke: "ink", "stroke-width": 2, opacity: sub(a2, 0, 0.2) }); }
      } else {
        put(["把 " + (P.method === "vertex" ? "`A`" + X.cs(B.pts[1]) : "`C`" + X.cs(B.pts[2])) + " 代入，得"], sub(a2, 0, 0.3), { fill: "aux" });
        X.eqs.forEach((e, i) => put(e, sub(a2, 0.25 + i * 0.35, 0.6 + i * 0.35), { x: x + 16 }));
      }
      put(X.solI, a3, { fill: "key", weight: 600 });
      y += 4;
      put(X.finalI, a4, { size: 23, fill: "main", weight: 600 });
      if (X.finalNote) put(X.finalNote, sub(a4, 0.4, 1), { fill: "main" });
      if (a5 > 0) put(["✓ 抛物线经过所有已知点"], sub(a5, 0.75, 1), { fill: "ok", weight: 600 });
    }
  };
})());
