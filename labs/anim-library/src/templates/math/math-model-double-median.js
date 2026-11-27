/* 倍长中线：△ABC 的中线 AD 延长一倍到 E，△ADC ≌ △EDB，得 BE = AC、BE ∥ AC，在 △ABE 中得 AB + AC > 2AD */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, poly, dot, angleMark, tick, parMark, pulse, card, fitPoints, clamp } = JY;

  /* ---- 标注排布（与本组其他模板相同的小工具） ---- */
  const textW = (s, size) => { let w = 0; for (const ch of String(s).replace(/[`{}_^]/g, "")) w += /[　-鿿＀-￯△∠≌∽∴∵°]/.test(ch) ? size : size * 0.56; return w; };
  const distSeg = (p, a, b) => { const d = geo.sub(b, a), L2 = geo.dot(d, d) || 1, t = clamp(geo.dot(geo.sub(p, a), d) / L2, 0, 1); return geo.dist(p, [a[0] + d[0] * t, a[1] + d[1] * t]); };
  const segCross = (p, q, a, b) => { const c1 = geo.cross(geo.sub(q, p), geo.sub(a, p)), c2 = geo.cross(geo.sub(q, p), geo.sub(b, p)), c3 = geo.cross(geo.sub(b, a), geo.sub(p, a)), c4 = geo.cross(geo.sub(b, a), geo.sub(q, a)); return c1 * c2 < 0 && c3 * c4 < 0; };
  function placeLabels(items, segs, dots, boxes, area){
    const out = [], placed = boxes; out.score = 0;
    for (const it of items){
      const size = it.size || 20, w = textW(it.text, size) + 4, h = size * 0.9, rr = Math.max(w, h) / 2, gp = it.gap || 4;
      const cands = it.cands || (() => { const c = []; for (const dd of [17, 23, 30]) for (let i = 0; i < 24; i++){ const an = i * Math.PI / 12, u = [Math.cos(an), Math.sin(an)];
        c.push({ c: [it.p[0] + u[0] * (dd + (w / 2 - h / 2) * Math.abs(u[0])), it.p[1] + u[1] * dd], cost: dd * 0.6 + (it.pref ? (1 - geo.dot(u, geo.unit(it.pref))) * 6 : 0) }); } return c; })();
      let best = null, bs = Infinity;
      for (const { c, cost } of cands){
        let sc = cost || 0;
        for (const [a, b] of segs){ const d = distSeg(c, a, b), need = Math.min(rr, h * 0.62) + 4; if (d < need) sc += (need - d) * 12;
          if (distSeg(it.p, a, b) > 2 && segCross(it.p, c, a, b)) sc += 90; }
        for (const q of dots){ const d = geo.dist(c, q), need = Math.min(rr, h * 0.7) + 6; if (d < need) sc += (need - d) * 12; }
        for (const B of placed){ const ox = Math.min(c[0] + w / 2, B[2]) - Math.max(c[0] - w / 2, B[0]), oy = Math.min(c[1] + h / 2, B[3]) - Math.max(c[1] - h / 2, B[1]); if (ox > -gp && oy > -4) sc += (ox + gp) * (oy + 4) * 0.8 + 60; }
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
  function segCands(a, b, text, size){
    const u = geo.unit(geo.sub(b, a)), n = [-u[1], u[0]], w = textW(text, size), out = [];
    for (const t of [0.5, 0.4, 0.6, 0.3, 0.7]) for (const sd of [1, -1]) for (const dd of [10, 16, 24]){
      const m = geo.lerp(a, b, t), off = dd + Math.abs(n[0]) * w / 2 + Math.abs(n[1]) * size * 0.45;
      out.push({ c: [m[0] + n[0] * sd * off, m[1] + n[1] * sd * off], cost: Math.abs(t - 0.5) * 10 + dd * 0.3 }); }
    return out;
  }
  const tickSeg = (a, b, len = 14) => { const m = geo.mid(a, b), u = geo.unit(geo.sub(b, a)), n = [-u[1] * len, u[0] * len]; return [geo.add(m, n), geo.sub(m, n)]; };

  /* ---- 计算 ---- */
  function solve(P){
    const c = P.AB, b = P.AC, A = geo.rad(P.angA), a = Math.sqrt(b * b + c * c - 2 * b * c * Math.cos(A));
    const angB = geo.deg(Math.acos(clamp((c * c + a * a - b * b) / (2 * c * a), -1, 1))), angC = 180 - P.angA - angB;
    const ad = Math.sqrt(Math.max(0, 2 * b * b + 2 * c * c - a * a)) / 2;
    return { a, b, c, angB, angC, ad };
  }
  const AREA = [24, 56, 618, 584];
  function build(P){
    const Z = solve(P), rB = geo.rad(Z.angB);
    const m = { B: [-Z.a / 2, 0], C: [Z.a / 2, 0], D: [0, 0] };
    m.A = [m.B[0] + Z.c * Math.cos(rB), Z.c * Math.sin(rB)]; m.E = [-m.A[0], -m.A[1]];
    const f = fitPoints([m.A, m.B, m.C, m.E], [70, 84, 590, 556]);
    const A = f.P(m.A), B = f.P(m.B), C = f.P(m.C), D = f.P(m.D), E = f.P(m.E);
    const segs = [[A, B], [B, C], [C, A], [A, D], [D, E], [B, E]];
    const rD = 22;
    const arcs = [...arcSegs(A, D, C, rD), ...arcSegs(E, D, B, rD), ...arcSegs(C, A, D, 30), ...arcSegs(B, E, D, 30)];
    const ticks = [tickSeg(B, D), tickSeg(D, C), tickSeg(A, D, 16), tickSeg(D, E, 16), tickSeg(A, C, 18), tickSeg(B, E, 18), tickSeg(geo.lerp(A, C, 0.64), geo.lerp(A, C, 0.8), 12), tickSeg(geo.lerp(B, E, 0.2), geo.lerp(B, E, 0.36), 12)];
    const dots = [A, B, C, D, E], boxes = [];
    const ptL = placeLabels([["A", A], ["B", B], ["C", C], ["D", D], ["E", E]].map(([t, p]) => ({ p, text: t })), [...segs, ...arcs], dots, boxes, AREA);
    const L = { AB: num(Z.c), AC: num(Z.b), BE: num(Z.b) };
    const lenL = placeLabels([
      { p: A, text: L.AB, size: 19, gap: 10, cands: segCands(A, B, L.AB, 19) },
      { p: A, text: L.AC, size: 19, gap: 10, cands: segCands(A, C, L.AC, 19) },
      { p: B, text: L.BE, size: 19, gap: 10, cands: segCands(B, E, L.BE, 19) } ], [...segs, ...arcs, ...ticks], dots, boxes, AREA);
    return { Z, A, B, C, D, E, rD, ptL, lenL, L };
  }

  function board(g, P, Q, s, k){
    const x = 652, Z = Q.Z, big = Math.max(Z.b, Z.c), small = Math.min(Z.b, Z.c);
    const lo = (big - small) / 2, hi = (big + small) / 2, eqS = Math.abs(Z.b - Z.c) < 1e-9;
    const lines = [
      [0, "`BD` = `CD`（`AD` 是中线）", "ink"],
      [1, "延长 `AD` 到 `E`，使 `DE` = `AD`", "ink"],
      [2, "∠`ADC` = ∠`EDB`（对顶角）", "key"],
      [2, "∴ △`ADC` ≌ △`EDB`（SAS）", "ink"],
      [3, "∴ `BE` = `AC`，∠`BED` = ∠`CAD`", "alt"],
      [3, "∴ `BE` ∥ `AC`", "alt"],
      [4, "△`ABE` 中，`AB` + `BE` > `AE`", "ink"],
      [4, "∴ `AB` + `AC` > 2`AD`", "ok"],
      [5, eqS ? `0 < 2\`AD\` < ${num(big)} + ${num(small)}` : `${num(big)} − ${num(small)} < 2\`AD\` < ${num(big)} + ${num(small)}`, "ink"],
      [5, eqS ? `∴ 0 < \`AD\` < ${num(hi)}` : `∴ ${num(lo)} < \`AD\` < ${num(hi)}`, "ok"] ];
    const shown = lines.filter(l => vis(s, k, l[0]) > 0).length; if (!shown) return;
    card(g, x - 14, 84, 300, 20 + 40 * shown);
    lines.forEach((l, i) => { const o = vis(s, k, l[0]); if (o <= 0) return;
      const same = lines.filter(q => q[0] === l[0]), j = same.indexOf(l), n = same.length;
      T(g, x, 117 + 40 * i, l[1], { size: 19, fill: l[2], weight: l[0] >= 4 && j === n - 1 ? 600 : 400, opacity: sub(o, j / n * 0.6, j / n * 0.6 + 0.4), halo: false }); });
  }

  return {
    id: "math-model-double-median", subject: "数学", module: "几何模型", title: "倍长中线",
    desc: "给出 △ABC 的两边 AB、AC 和夹角 ∠A，画出中线 AD，延长 AD 到 E 使 DE = AD，证 △ADC ≌ △EDB，得 BE = AC、BE ∥ AC，再在 △ABE 中用三边关系得 AB + AC > 2AD，求中线 AD 的取值范围。题目出现“中线”“中点”且条件分散时用。",
    kps: ["倍长中线", "全等三角形的判定（SAS）", "对顶角相等", "三角形三边关系", "求中线的取值范围", "内错角相等，两直线平行"],
    params: [
      { key: "AB", label: "AB 的长", min: 2, max: 8, step: 0.5 },
      { key: "AC", label: "AC 的长", min: 2, max: 8, step: 0.5 },
      { key: "angA", label: "∠BAC", min: 30, max: 150, step: 5, unit: "°" } ],
    presets: [
      { name: "AB = 5，AC = 3", p: { AB: 5, AC: 3, angA: 70 } },
      { name: "锐角三角形", p: { AB: 4, AC: 5, angA: 55 } },
      { name: "钝角三角形（∠A 是钝角）", p: { AB: 6, AC: 4, angA: 120 } },
      { name: "直角三角形", p: { AB: 3, AC: 4, angA: 90 } },
      { name: "等腰三角形（AB = AC）", p: { AB: 5, AC: 5, angA: 50 } },
      { name: "填错的例子（三角形太扁）", p: { AB: 8, AC: 2, angA: 150 }, bad: true } ],
    validate(P){
      const Z = solve(P);
      if (Math.min(Z.angB, Z.angC) < 15) return `按 AB = ${num(P.AB)}、AC = ${num(P.AC)}、∠A = ${num(P.angA)}°，∠${Z.angB < Z.angC ? "B" : "C"} 只有约 ${num(Math.min(Z.angB, Z.angC), 0)}°，三角形太扁。请让 AB、AC 的长度更接近，或把 ∠A 调小一些。`;
      return null;
    },
    stepNames: ["中线 AD", "倍长中线", "SAS 证全等", "平行且相等", "三边关系", "求 AD 的范围"],
    caption(P, s){
      const Z = solve(P), big = Math.max(Z.b, Z.c), small = Math.min(Z.b, Z.c);
      switch (s){
        case 0: return `△<i>ABC</i> 中，<i>D</i> 是 <i>BC</i> 的中点，<i>AD</i> 是 <b>中线</b>，<i>BD</i> = <i>CD</i>。条件 <i>AB</i>、<i>AC</i>、<i>AD</i> 分散在两个三角形里。`;
        case 1: return `<b>倍长中线</b>：延长 <i>AD</i> 到 <i>E</i>，使 <i>DE</i> = <i>AD</i>，连接 <i>BE</i>。`;
        case 2: return `<i>AD</i> = <i>ED</i>，∠<i>ADC</i> = ∠<i>EDB</i>（对顶角相等），<i>CD</i> = <i>BD</i>，所以 <b>△<i>ADC</i> ≌ △<i>EDB</i>（SAS）</b>。`;
        case 3: return `由全等，<b><i>BE</i> = <i>AC</i></b>，∠<i>BED</i> = ∠<i>CAD</i>。内错角相等，两直线平行，所以 <b><i>BE</i> ∥ <i>AC</i></b>。`;
        case 4: return `现在 <i>AB</i>、<i>BE</i>（= <i>AC</i>）、<i>AE</i>（= 2<i>AD</i>）集中在 △<i>ABE</i> 里。两边之和大于第三边：<b><i>AB</i> + <i>AC</i> &gt; 2<i>AD</i></b>。`;
        default: return `本题 ${num(big)} − ${num(small)} &lt; 2<i>AD</i> &lt; ${num(big)} + ${num(small)}，所以 <b>${num((big - small) / 2)} &lt; <i>AD</i> &lt; ${num((big + small) / 2)}</b>。实际 <i>AD</i> ≈ ${num(Z.ad)}，确实在范围内。`;
      }
    },
    draw(g, P, s, k){
      const Q = build(P), { Z, A, B, C, D, E } = Q;
      T(g, 24, 38, "倍长中线", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      // 全等三角形的底色
      if (a2 > 0){
        poly(g, [A, D, C], { stroke: "none", fill: "mainS", opacity: 0.8 * sub(a2, 0.4, 0.8) * (1 - 0.6 * a4) });
        poly(g, [E, D, B], { stroke: "none", fill: "okS", opacity: 0.8 * sub(a2, 0.5, 0.9) * (1 - 0.6 * a4) });
      }
      if (a4 > 0) poly(g, [A, B, E], { stroke: "none", fill: "keyS", opacity: 0.7 * sub(a4, 0, 0.5) });
      // 三角形与中线
      seg(g, B, C, { progress: ease(sub(a0, 0, 0.3)) });
      seg(g, C, A, { progress: ease(sub(a0, 0.2, 0.45)) });
      seg(g, A, B, { progress: ease(sub(a0, 0.35, 0.6)) });
      seg(g, A, D, { color: "main", progress: ease(sub(a0, 0.6, 0.85)) });
      if (a0 > 0){ const o = sub(a0, 0.8, 1); tick(g, B, D, 1, { opacity: o }); tick(g, D, C, 1, { opacity: o }); }
      // 倍长：DE = AD，连接 BE（辅助线）
      if (a1 > 0){
        seg(g, D, E, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0, 0.5)) });
        const o = sub(a1, 0.45, 0.6); tick(g, A, D, 2, { color: "main", opacity: o }); tick(g, D, E, 2, { color: "aux", opacity: o });
        seg(g, B, E, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0.6, 1)) });
      }
      // 对顶角
      if (a2 > 0){
        angleMark(g, A, D, C, { r: Q.rD, color: "key", fill: "keyS", progress: sub(a2, 0, 0.4) });
        angleMark(g, E, D, B, { r: Q.rD, color: "key", fill: "keyS", progress: sub(a2, 0.1, 0.5) });
      }
      // BE = AC，BE ∥ AC
      if (a3 > 0){
        seg(g, B, E, { color: "alt", width: 3.2, progress: ease(sub(a3, 0, 0.4)) });
        seg(g, A, C, { color: "alt", width: 3.2, opacity: sub(a3, 0, 0.4) });
        const o = sub(a3, 0.3, 0.6);
        tick(g, A, C, 3, { color: "alt", opacity: o }); tick(g, B, E, 3, { color: "alt", opacity: o });
        angleMark(g, C, A, D, { r: 30, color: "alt", progress: sub(a3, 0.4, 0.7) });
        angleMark(g, B, E, D, { r: 30, color: "alt", progress: sub(a3, 0.5, 0.8) });
        const p = sub(a3, 0.75, 1); if (p > 0){ parMark(g, geo.lerp(A, C, 0.64), geo.lerp(A, C, 0.8), 1, { color: "alt", opacity: p }); parMark(g, geo.lerp(B, E, 0.2), geo.lerp(B, E, 0.36), 1, { color: "alt", opacity: p }); }
      }
      // △ABE 的三边
      if (a4 > 0){
        const t = ease(sub(a4, 0, 0.6));
        seg(g, A, B, { color: "key", width: 3.4, progress: t });
        seg(g, A, E, { color: "key", width: 3.4, progress: t, opacity: 0.9 });
      }
      // 第 6 步：长度
      if (a5 > 0){
        T(g, Q.lenL[0][0], Q.lenL[0][1] + 7, Q.L.AB, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a5, 0, 0.4) });
        T(g, Q.lenL[1][0], Q.lenL[1][1] + 7, Q.L.AC, { size: 19, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a5, 0.1, 0.5) });
        T(g, Q.lenL[2][0], Q.lenL[2][1] + 7, Q.L.BE, { size: 19, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a5, 0.3, 0.7) });
      }
      // 点与名字
      [A, B, C, D].forEach((p, i) => { const o = i < 3 ? sub(a0, 0.1 * i, 0.3 + 0.1 * i) : sub(a0, 0.6, 0.9); dot(g, p, { r: 4, opacity: o }); T(g, Q.ptL[i][0], Q.ptL[i][1] + 7, "`" + "ABCD"[i] + "`", { size: 20, anchor: "middle", opacity: o }); });
      if (a1 > 0){ const o = sub(a1, 0.35, 0.6); dot(g, E, { r: 4, opacity: o }); T(g, Q.ptL[4][0], Q.ptL[4][1] + 7, "`E`", { size: 20, anchor: "middle", opacity: o }); if (s === 1) pulse(g, E, sub(a1, 0.35, 0.8), "key", 7); }
      board(g, P, Q, s, k);
    }
  };
})());
