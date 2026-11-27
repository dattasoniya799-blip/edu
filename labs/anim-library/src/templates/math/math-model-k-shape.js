/* 一线三等角（K 型）：直线上三个相等的角 → ∠1 = ∠2 → △ACP ∽ △BPD → 比例式 → 求线段 / 点的坐标 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, numFrac, geo, seg, poly, dot, arrow, angleMark, rightAngle, tick, pulse, fitPoints, fracT, clamp } = JY;

  /* ---- 标注排布（与本组其他模板相同的小工具） ---- */
  const textW = (s, size) => { let w = 0; for (const ch of String(s).replace(/[`{}_^]/g, "")) w += /[　-鿿＀-￯△∠≌∽∴∵°]/.test(ch) ? size : size * 0.56; return w; };
  const distSeg = (p, a, b) => { const d = geo.sub(b, a), L2 = geo.dot(d, d) || 1, t = clamp(geo.dot(geo.sub(p, a), d) / L2, 0, 1); return geo.dist(p, [a[0] + d[0] * t, a[1] + d[1] * t]); };
  const segCross = (p, q, a, b) => { const c1 = geo.cross(geo.sub(q, p), geo.sub(a, p)), c2 = geo.cross(geo.sub(q, p), geo.sub(b, p)), c3 = geo.cross(geo.sub(b, a), geo.sub(p, a)), c4 = geo.cross(geo.sub(b, a), geo.sub(q, a)); return c1 * c2 < 0 && c3 * c4 < 0; };
  /* items: { p, text, size, pref, cands }。cands 给出时只在这些候选中心里挑 */
  function placeLabels(items, segs, dots, boxes, area){
    const out = [], placed = boxes; out.score = 0;
    for (const it of items){
      const size = it.size || 20, w = textW(it.text, size) + 4, h = size * 0.9, rr = Math.max(w, h) / 2;
      const cands = it.cands || (() => { const c = []; for (const dd of [17, 23, 30]) for (let i = 0; i < 24; i++){ const an = i * Math.PI / 12, u = [Math.cos(an), Math.sin(an)];
        c.push({ c: [it.p[0] + u[0] * (dd + (w / 2 - h / 2) * Math.abs(u[0])), it.p[1] + u[1] * dd], cost: dd * 0.6 + (it.pref ? (1 - geo.dot(u, geo.unit(it.pref))) * 6 : 0) }); } return c; })();
      let best = null, bs = Infinity;
      for (const { c, cost } of cands){
        let sc = cost || 0;
        for (const [a, b] of segs){ const d = distSeg(c, a, b), need = Math.min(rr, h * 0.62) + 4; if (d < need) sc += (need - d) * 12;
          if (distSeg(it.p, a, b) > 2 && segCross(it.p, c, a, b)) sc += 90; }
        for (const q of dots){ const d = geo.dist(c, q), need = Math.min(rr, h * 0.7) + 6; if (d < need) sc += (need - d) * 12; }
        for (const B of placed){ const ox = Math.min(c[0] + w / 2, B[2]) - Math.max(c[0] - w / 2, B[0]), oy = Math.min(c[1] + h / 2, B[3]) - Math.max(c[1] - h / 2, B[1]); if (ox > -4 && oy > -4) sc += (ox + 4) * (oy + 4) * 0.8 + 60; }
        if (c[0] - w / 2 < area[0] || c[0] + w / 2 > area[2] || c[1] - h / 2 < area[1] || c[1] + h / 2 > area[3]) sc += 500;
        if (sc < bs){ bs = sc; best = c; }
      }
      out.score += bs; out.push(best); placed.push([best[0] - w / 2, best[1] - h / 2, best[0] + w / 2, best[1] + h / 2]);
    }
    return out;
  }
  function arcSegs(A, O, B, r){
    const a0 = Math.atan2(A[1] - O[1], A[0] - O[0]); let d = Math.atan2(B[1] - O[1], B[0] - O[0]) - a0;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const pts = []; for (let i = 0; i <= 6; i++){ const a = a0 + d * i / 6; pts.push([O[0] + r * Math.cos(a), O[1] + r * Math.sin(a)]); }
    return pts.slice(1).map((q, i) => [pts[i], q]);
  }
  /* 角内的标注候选：沿角平分线附近 */
  function angleCands(A, O, B, r, text, size){
    const a0 = Math.atan2(A[1] - O[1], A[0] - O[0]); let d = Math.atan2(B[1] - O[1], B[0] - O[0]) - a0;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const w = textW(text, size), out = [];
    for (const fr of [0.5, 0.4, 0.6, 0.3, 0.7]) for (const dd of [r + w / 2 + 5, r + w / 2 + 11, r + w / 2 + 19]){ const an = a0 + d * fr;
      out.push({ c: [O[0] + Math.cos(an) * dd, O[1] + Math.sin(an) * dd], cost: Math.abs(fr - 0.5) * 14 + (dd - r) * 0.3 }); }
    return out;
  }
  /* 线段旁的标注候选 */
  function segCands(a, b, text, size){
    const u = geo.unit(geo.sub(b, a)), n = [-u[1], u[0]], w = textW(text, size), out = [];
    for (const t of [0.5, 0.4, 0.6, 0.3, 0.7]) for (const sd of [1, -1]) for (const dd of [12, 18, 26]){
      const m = geo.lerp(a, b, t), off = dd + Math.abs(n[0]) * w / 2 + Math.abs(n[1]) * size * 0.45;
      out.push({ c: [m[0] + n[0] * sd * off, m[1] + n[1] * sd * off], cost: Math.abs(t - 0.5) * 10 + dd * 0.3 }); }
    return out;
  }
  /* 一行公式：parts 是字符串或 { f: [分子, 分母] }，整行以 cx 居中 */
  function row(g, cx, y, parts, o = {}){
    const size = o.size || 26, gg = S(g, "g", { opacity: o.opacity }), gap = size * 0.28;
    const meas = s => { const t = T(gg, 0, y, s, { size, weight: o.weight }); let w; try { w = t.getComputedTextLength(); } catch (e) { w = 0; } if (!(w > 0)) w = textW(s, size); t.remove(); return w; };
    let x = 0;
    parts.forEach((p, i) => { if (i) x += gap;
      if (typeof p === "string"){ T(gg, x, y, p, { size, fill: o.fill, weight: o.weight }); x += meas(p); }
      else { const fs = size * 0.85, w = Math.max(meas(p.f[0]) * 0.85, meas(p.f[1]) * 0.85) + 8; fracT(gg, x + w / 2, y - size * 0.32, p.f[0], p.f[1], { size: fs, fill: o.fill, weight: o.weight }); x += w; } });
    gg.setAttribute("transform", `translate(${(cx - x / 2).toFixed(1)} 0)`);
    return x;
  }

  /* ---- 计算 ---- */
  const AREA = [24, 56, 936, 500];
  function solve(P){
    const r = geo.rad(P.alpha), a = P.AP, b = P.PB, c = P.AC, bd = a * b / c;
    const m = { A: [0, 0], P: [a, 0], B: [a + b, 0], C: [c * Math.cos(r), c * Math.sin(r)], D: [a + b - bd * Math.cos(r), bd * Math.sin(r)] };
    const gam = geo.angle(m.C, m.P, m.A), beta = 180 - P.alpha - gam;   // ∠APC，∠ACP（= ∠BPD）
    return { a, b, c, bd, m, gam, beta, cong: Math.abs(c - b) < 1e-9, right: P.alpha === 90 };
  }
  function build(P){
    const Z = solve(P), m = Z.m, xs = [m.A, m.B, m.C, m.D].map(p => p[0]);
    const span = Math.max(...xs) - Math.min(...xs), L0 = [Math.min(...xs) - 0.1 * span - 0.4, 0], L1 = [Math.max(...xs) + 0.12 * span + 0.5, 0];
    const top = Math.max(m.C[1], m.D[1]);
    const f = fitPoints([L0, L1, m.C, m.D, [L0[0], -0.15 * top], [L0[0], top * 1.12]], [70, 92, 890, 456], { maxU: 160 });
    const A = f.P(m.A), Pp = f.P(m.P), B = f.P(m.B), C = f.P(m.C), D = f.P(m.D), l0 = f.P(L0), l1 = f.P(L1);
    const segs = [[l0, l1], [A, C], [Pp, C], [Pp, D], [B, D]];
    const rA = 26, rB = 26, rP = 26, r1 = 24, r2 = 36;
    const arcs = [...arcSegs(Pp, A, C, rA), ...arcSegs(C, Pp, D, rP), ...arcSegs(Pp, B, D, rB), ...arcSegs(A, C, Pp, r1), ...arcSegs(B, Pp, D, r2), ...arcSegs(A, C, Pp, r1 + 5), ...arcSegs(B, Pp, D, r2 + 5)];
    const dots = [A, Pp, B, C, D], boxes = [];
    const aT = num(P.alpha) + "°";
    const items = [];
    if (!Z.right){ items.push({ p: A, text: aT, size: 17, cands: angleCands(Pp, A, C, rA, aT, 17) }, { p: Pp, text: aT, size: 17, cands: angleCands(C, Pp, D, rP, aT, 17) }, { p: B, text: aT, size: 17, cands: angleCands(Pp, B, D, rB, aT, 17) }); }
    items.push({ p: C, text: "1", size: 17, cands: angleCands(A, C, Pp, r1 + 5, "1", 17) }, { p: Pp, text: "2", size: 17, cands: angleCands(B, Pp, D, r2 + 5, "2", 17) });
    const angL = placeLabels(items, [...segs, ...arcs], dots, boxes, AREA);
    const ptL = placeLabels([{ p: A, text: "A", pref: [0, 1] }, { p: Pp, text: "P", pref: [0, 1] }, { p: B, text: "B", pref: [0, 1] }, { p: C, text: "C" }, { p: D, text: "D" }, { p: l1, text: "l", pref: [0, -1] }],
      [...segs, ...arcs], dots, boxes, AREA);
    // 第 5 步：长度（和坐标）
    const lenT = { AC: num(Z.c), AP: num(Z.a), PB: num(Z.b), BD: numFrac(Z.bd) };
    const tickSeg = (a, b) => { const m = geo.mid(a, b), u = geo.unit(geo.sub(b, a)), n = [-u[1] * 14, u[0] * 14]; return [geo.add(m, n), geo.sub(m, n)]; };
    const ticks = Z.cong ? [tickSeg(A, C), tickSeg(Pp, B)] : [];
    const lenL = placeLabels([
      { p: geo.mid(A, C), text: lenT.AC, size: 19, cands: segCands(A, C, lenT.AC, 19) },
      { p: geo.mid(A, Pp), text: lenT.AP, size: 19, cands: segCands(A, Pp, lenT.AP, 19) },
      { p: geo.mid(Pp, B), text: lenT.PB, size: 19, cands: segCands(Pp, B, lenT.PB, 19) },
      { p: geo.mid(B, D), text: "?", size: 19, cands: segCands(B, D, "?" + lenT.BD, 19) } ], [...segs, ...arcs, ...ticks], dots, boxes, AREA);
    let crd = null;
    if (Z.right){
      const t = { C: `(0, ${num(Z.c)})`, P: `(${num(Z.a)}, 0)`, D: `(${num(Z.a + Z.b)}, ${numFrac(Z.bd)})` };
      const yTop = [A[0], Math.min(C[1], D[1]) - 50];
      crd = { t, yTop, L: placeLabels([{ p: C, text: t.C, size: 18 }, { p: Pp, text: t.P, size: 18 }, { p: D, text: t.D, size: 18 }], [...segs, ...arcs, [[A[0], A[1] + 20], yTop]], dots, boxes, AREA) };
    }
    return { Z, A, P: Pp, B, C, D, l0, l1, rA, rB, rP, r1, r2, angL, ptL, lenL, lenT, crd };
  }

  return {
    id: "math-model-k-shape", subject: "数学", module: "几何模型", title: "一线三等角（K 型）",
    desc: "直线上 A、P、B 三点处有三个相等的角 ∠A = ∠CPD = ∠B，导出 ∠ACP = ∠BPD，得 △ACP ∽ △BPD（一组对应边相等时全等），写出比例式求未知线段；等角为 90° 时就是“一线三垂直”，在坐标系里求点的坐标。",
    kps: ["一线三等角模型", "一线三垂直（K 型）", "三角形的外角性质", "相似三角形的判定与性质", "全等三角形的判定（AAS）", "构造 K 型求点的坐标"],
    params: [
      { key: "alpha", label: "等角的大小 α", min: 40, max: 120, step: 5, unit: "°" },
      { key: "AP", label: "AP 的长", min: 1, max: 5, step: 0.5 },
      { key: "PB", label: "PB 的长", min: 1, max: 5, step: 0.5 },
      { key: "AC", label: "AC 的长", min: 1, max: 5, step: 0.5 } ],
    presets: [
      { name: "一线三垂直（90°）", p: { alpha: 90, AP: 2, PB: 4, AC: 3 } },
      { name: "一线三等角 60°", p: { alpha: 60, AP: 3, PB: 4, AC: 2 } },
      { name: "全等的情形（AC = PB）", p: { alpha: 90, AP: 2, PB: 3, AC: 3 } },
      { name: "等角为钝角 120°", p: { alpha: 120, AP: 4, PB: 3, AC: 2 } },
      { name: "等角 45°", p: { alpha: 45, AP: 3, PB: 3.5, AC: 2.5 } },
      { name: "填错的例子（BD 太长）", p: { alpha: 90, AP: 5, PB: 5, AC: 1 }, bad: true } ],
    validate(P){
      const Z = solve(P);
      if (Z.bd > 7) return `按这组数，BD = AP·PB ÷ AC = ${num(Z.bd)}，比其他线段长太多，画不下。请把 AC 调大，或把 AP、PB 调小，让 AP × PB ÷ AC 不超过 7。`;
      if (Z.bd < 0.8) return `按这组数，BD = AP·PB ÷ AC = ${num(Z.bd)}，太短看不清。请把 AC 调小，或把 AP、PB 调大。`;
      if (Z.beta < 15 || Z.gam < 15) return `这组数下 ∠ACP ≈ ${num(Z.beta, 0)}°、∠APC ≈ ${num(Z.gam, 0)}°，有一个角太小，三角形太扁。请让 AC 与 AP 的长度更接近一些，或把等角 α 调小。`;
      return null;
    },
    stepNames: ["三个等角", "∠1 = ∠2", "两三角形相似", "比例式", "求线段或坐标"],
    caption(P, s){
      const Z = solve(P), al = num(P.alpha);
      switch (s){
        case 0: return Z.right ? `直线 <i>l</i> 上的 <i>A</i>、<i>P</i>、<i>B</i> 三处各有一个直角：∠<i>A</i> = ∠<i>CPD</i> = ∠<i>B</i> = 90°。这叫<b>一线三垂直</b>，也叫 K 型。`
          : `直线 <i>l</i> 上的 <i>A</i>、<i>P</i>、<i>B</i> 三处各有一个角：∠<i>A</i> = ∠<i>CPD</i> = ∠<i>B</i> = ${al}°。三个等角的顶点在一条直线上，叫<b>一线三等角</b>。`;
        case 1: return `∠<i>CPB</i> 是 △<i>ACP</i> 的外角，∠<i>CPB</i> = ∠<i>A</i> + ∠1；又 ∠<i>CPB</i> = ∠<i>CPD</i> + ∠2，而 ∠<i>A</i> = ∠<i>CPD</i>，所以 <b>∠1 = ∠2</b>。`;
        case 2: return Z.cong ? `∠<i>A</i> = ∠<i>B</i>，∠1 = ∠2，且 <i>AC</i> = <i>PB</i> = ${num(Z.c)}，所以 <b>△<i>ACP</i> ≌ △<i>BPD</i>（AAS）</b>，全等是相似的特殊情形。`
          : `∠<i>A</i> = ∠<i>B</i>，∠1 = ∠2，两角分别相等，所以 <b>△<i>ACP</i> ∽ △<i>BPD</i></b>。若再有一组对应边相等（如 <i>AC</i> = <i>PB</i>），就全等。`;
        case 3: return `对应顶点 <i>A</i>↔<i>B</i>，<i>C</i>↔<i>P</i>，<i>P</i>↔<i>D</i>，相似三角形对应边成比例：<b><i>AC</i> : <i>PB</i> = <i>AP</i> : <i>BD</i> = <i>CP</i> : <i>PD</i></b>。`;
        default: return Z.right ? `以 <i>A</i> 为原点、<i>l</i> 为 <i>x</i> 轴建系，<i>C</i>(0, ${num(Z.c)})，<i>P</i>(${num(Z.a)}, 0)，<i>PB</i> = ${num(Z.b)}。由比例式 <i>BD</i> = ${JY.numH(Z.bd)}，得 <b><i>D</i>(${num(Z.a + Z.b)}, ${JY.numH(Z.bd)})</b>。`
          : `已知 <i>AC</i> = ${num(Z.c)}，<i>AP</i> = ${num(Z.a)}，<i>PB</i> = ${num(Z.b)}，由 <i>AC</i> : <i>PB</i> = <i>AP</i> : <i>BD</i>，得 <b><i>BD</i> = ${JY.numH(Z.bd)}</b>。`;
      }
    },
    draw(g, P, s, k){
      const Q = build(P), { Z, A, B, C, D, l0, l1 } = Q, Pp = Q.P;
      T(g, 24, 38, Z.right ? "一线三垂直（K 型）" : "一线三等角", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      // 相似三角形的底色
      if (a2 > 0){
        poly(g, [A, C, Pp], { stroke: "none", fill: "mainS", opacity: 0.8 * sub(a2, 0, 0.5) });
        poly(g, [B, Pp, D], { stroke: "none", fill: "okS", opacity: 0.8 * sub(a2, 0.3, 0.8) });
      }
      // 坐标轴（90° 的最后一步）
      if (Z.right && a4 > 0){
        const o = sub(a4, 0, 0.4);
        arrow(g, A[0], A[1] + 24, A[0], Q.crd.yTop[1], "ink", 2.4, { opacity: o });
        arrow(g, l1[0] - 30, l1[1], l1[0] + 14, l1[1], "ink", 2.4, { opacity: o });
        T(g, A[0] - 12, Q.crd.yTop[1] + 6, "`y`", { size: 21, anchor: "end", opacity: o });
        T(g, l1[0] + 12, l1[1] + 26, "`x`", { size: 21, anchor: "end", opacity: o });
      }
      // 图形
      seg(g, l0, l1, { progress: ease(sub(a0, 0, 0.3)) });
      seg(g, A, C, { progress: ease(sub(a0, 0.2, 0.45)) });
      seg(g, Pp, C, { progress: ease(sub(a0, 0.3, 0.55)) });
      seg(g, Pp, D, { progress: ease(sub(a0, 0.3, 0.55)) });
      seg(g, B, D, { progress: ease(sub(a0, 0.4, 0.65)) });
      // 三个等角
      const eqA = [[Pp, A, C, Q.rA, 0], [C, Pp, D, Q.rP, 1], [Pp, B, D, Q.rB, 2]];
      eqA.forEach(([X, O, Y, r, i]) => { const t = sub(a0, 0.6 + i * 0.1, 0.8 + i * 0.1); if (t <= 0) return;
        if (Z.right) rightAngle(g, X, O, Y, { size: 14, color: "main", opacity: t });
        else { angleMark(g, X, O, Y, { r, color: "main", progress: t }); if (t > 0.5) T(g, Q.angL[i][0], Q.angL[i][1] + 6, num(P.alpha) + "°", { size: 17, anchor: "middle", fill: "main", opacity: sub(t, 0.5, 1) }); } });
      // ∠1、∠2
      if (a1 > 0){
        const j = Z.right ? 0 : 3;
        angleMark(g, A, C, Pp, { r: Q.r1, color: "key", double: true, progress: sub(a1, 0, 0.5) });
        angleMark(g, B, Pp, D, { r: Q.r2, color: "key", double: true, progress: sub(a1, 0.3, 0.8) });
        T(g, Q.angL[j][0], Q.angL[j][1] + 6, "1", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0.3, 0.6) });
        T(g, Q.angL[j + 1][0], Q.angL[j + 1][1] + 6, "2", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0.6, 0.9) });
      }
      // 等长记号（全等时）
      if (Z.cong && a2 > 0){ tick(g, A, C, 1, { color: "ok", opacity: sub(a2, 0.6, 1) }); tick(g, Pp, B, 1, { color: "ok", opacity: sub(a2, 0.6, 1) }); }
      // 第 5 步：长度
      if (a4 > 0){
        const ls = [["AC", 0], ["AP", 1], ["PB", 2]];
        ls.forEach(([n, i]) => T(g, Q.lenL[i][0], Q.lenL[i][1] + 7, Q.lenT[n], { size: 19, anchor: "middle", fill: "ink", opacity: sub(a4, 0.1, 0.4) }));
        T(g, Q.lenL[3][0], Q.lenL[3][1] + 7, Q.lenT.BD, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.6, 1) });
        seg(g, B, D, { color: "key", width: 3.6, opacity: sub(a4, 0.5, 0.9) });
        if (Z.right){ const cL = Q.crd.L, t = Q.crd.t;
          T(g, cL[0][0], cL[0][1] + 6, t.C, { size: 18, anchor: "middle", fill: "aux", opacity: sub(a4, 0.2, 0.5) });
          T(g, cL[1][0], cL[1][1] + 6, t.P, { size: 18, anchor: "middle", fill: "aux", opacity: sub(a4, 0.2, 0.5) });
          T(g, cL[2][0], cL[2][1] + 6, t.D, { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.7, 1) }); }
      }
      // 点与名字
      const pts = [A, Pp, B, C, D], nm = ["A", "P", "B", "C", "D"];
      pts.forEach((p, i) => { const o = sub(a0, 0.1 + 0.08 * i, 0.4 + 0.08 * i); dot(g, p, { r: 4, opacity: o }); T(g, Q.ptL[i][0], Q.ptL[i][1] + 7, "`" + nm[i] + "`", { size: 20, anchor: "middle", opacity: o }); });
      T(g, Q.ptL[5][0], Q.ptL[5][1] + 7, "`l`", { size: 20, anchor: "middle", opacity: sub(a0, 0, 0.3) });
      // 下方的结论式（后一步的式子出现时前一步淡出）
      const y = 556, fo = (o, nx) => o * (1 - nx);
      if (a0 > 0 && fo(sub(a0, 0.8, 1), a1) > 0.01) row(g, 480, y, [Z.right ? "∠`A` = ∠`CPD` = ∠`B` = 90°" : `∠\`A\` = ∠\`CPD\` = ∠\`B\` = ${num(P.alpha)}°`], { fill: "main", weight: 600, opacity: fo(sub(a0, 0.8, 1), a1) });
      if (a1 > 0 && fo(sub(a1, 0.6, 1), a2) > 0.01) row(g, 480, y, ["∠1 = ∠2（∠`ACP` = ∠`BPD`）"], { fill: "key", weight: 600, opacity: fo(sub(a1, 0.6, 1), a2) });
      if (a2 > 0 && fo(sub(a2, 0.5, 1), a3) > 0.01) row(g, 480, y, [Z.cong ? "△`ACP` ≌ △`BPD`（AAS）" : "△`ACP` ∽ △`BPD`"], { fill: "ok", weight: 600, opacity: fo(sub(a2, 0.5, 1), a3) });
      if (a3 > 0 && fo(sub(a3, 0.3, 1), a4) > 0.01) row(g, 480, y, [{ f: ["`AC`", "`PB`"] }, "=", { f: ["`AP`", "`BD`"] }, "=", { f: ["`CP`", "`PD`"] }], { fill: "ink", weight: 600, opacity: fo(sub(a3, 0.3, 1), a4) });
      if (a4 > 0) row(g, 480, y, ["`BD` =", { f: ["`AP` · `PB`", "`AC`"] }, "=", { f: [`${num(Z.a)} × ${num(Z.b)}`, num(Z.c)] }, "= " + numFrac(Z.bd)], { fill: "key", weight: 600, opacity: sub(a4, 0.4, 0.9) });
    }
  };
})());
