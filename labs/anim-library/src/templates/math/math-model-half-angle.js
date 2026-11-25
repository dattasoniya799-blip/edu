/* 半角模型：正方形 ABCD 中 ∠EAF = 45°，把 △ADF 绕 A 旋转 90° 到 △ABG，证 △AEG ≌ △AEF，得 EF = BE + DF、△CEF 周长 = 2BC */
JY.register((() => {
  const { S, T, vis, sub, ease, num, rat, geo, seg, poly, dot, angleMark, rightAngle, tick, pulse, card, clamp } = JY;

  /* ---- 标注排布（与本组其他模板相同的小工具） ---- */
  const textW = (s, size) => { let w = 0; for (const ch of String(s).replace(/[`{}_^]/g, "")) w += /[　-鿿＀-￯△∠≌∽∴∵°]/.test(ch) ? size : size * 0.56; return w; };
  const distSeg = (p, a, b) => { const d = geo.sub(b, a), L2 = geo.dot(d, d) || 1, t = clamp(geo.dot(geo.sub(p, a), d) / L2, 0, 1); return geo.dist(p, [a[0] + d[0] * t, a[1] + d[1] * t]); };
  const segCross = (p, q, a, b) => { const c1 = geo.cross(geo.sub(q, p), geo.sub(a, p)), c2 = geo.cross(geo.sub(q, p), geo.sub(b, p)), c3 = geo.cross(geo.sub(b, a), geo.sub(p, a)), c4 = geo.cross(geo.sub(b, a), geo.sub(q, a)); return c1 * c2 < 0 && c3 * c4 < 0; };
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
        const gp = it.gap || 4;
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
  function angleCands(A, O, B, r, text, size){
    const a0 = Math.atan2(A[1] - O[1], A[0] - O[0]); let d = Math.atan2(B[1] - O[1], B[0] - O[0]) - a0;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const w = textW(text, size), out = [];
    for (const fr of [0.5, 0.4, 0.6]) for (const dd of [r + w / 2 + 5, r + w / 2 + 11, r + w / 2 + 19, r + w / 2 + 30]){ const an = a0 + d * fr;
      out.push({ c: [O[0] + Math.cos(an) * dd, O[1] + Math.sin(an) * dd], cost: Math.abs(fr - 0.5) * 14 + (dd - r) * 0.3 }); }
    return out;
  }
  function segCands(a, b, text, size, side){
    const u = geo.unit(geo.sub(b, a)), n = [-u[1], u[0]], w = textW(text, size), out = [];
    for (const t of [0.5, 0.4, 0.6, 0.3, 0.7]) for (const sd of side ? [side] : [1, -1]) for (const dd of [10, 16, 24]){
      const m = geo.lerp(a, b, t), off = dd + Math.abs(n[0]) * w / 2 + Math.abs(n[1]) * size * 0.45;
      out.push({ c: [m[0] + n[0] * sd * off, m[1] + n[1] * sd * off], cost: Math.abs(t - 0.5) * 10 + dd * 0.3 }); }
    return out;
  }

  /* ---- 计算 ---- */
  /* 长度的写法：整数、一位小数（如 1.5）、分母不超过 12 的分数，否则约成两位小数 */
  const exact = x => Math.abs(x * 2 - Math.round(x * 2)) < 1e-9 || !!rat(x, 12);
  const fmt = x => { if (Math.abs(x * 2 - Math.round(x * 2)) < 1e-9) return num(x); const r = rat(x, 12); return r ? r.n + "/" + r.d : "≈ " + num(x); };
  const fmtH = x => { if (Math.abs(x * 2 - Math.round(x * 2)) < 1e-9) return num(x); const r = rat(x, 12); return r ? JY.fracH(r.n, r.d) : num(x); };
  const eqT = x => (exact(x) ? "= " : "≈ ") + fmt(x).replace("≈ ", "");
  function solve(P){
    const a = P.a, be = P.BE, df = a * (a - be) / (a + be);
    return { a, be, df, ef: be + df, ce: a - be, cf: a - df, ang1: geo.deg(Math.atan(be / a)), ang2: 45 - geo.deg(Math.atan(be / a)) };
  }
  const SQ = 320, AREA = [24, 56, 618, 584];
  function build(P){
    const Z = solve(P), dfr = Z.df / Z.a, ber = Z.be / Z.a;
    const x0 = 320 - SQ * (1 - dfr) / 2, y0 = 104;
    const A = [x0, y0], B = [x0, y0 + SQ], C = [x0 + SQ, y0 + SQ], D = [x0 + SQ, y0];
    const E = [x0 + SQ * ber, y0 + SQ], F = [x0 + SQ, y0 + SQ * dfr], G = [x0 - SQ * dfr, y0 + SQ];
    // 角弧半径：∠1、∠2 小的时候弧画远一点，数字才写得下
    const rr = d => clamp(15 / geo.rad(d) + 6, 58, 100);
    const r1 = rr(Z.ang1), r2 = rr(Z.ang2), r45 = 34;
    const segs = [[A, B], [B, C], [C, D], [D, A], [A, E], [A, F], [E, F], [A, G], [G, B]];
    const arcs = [...arcSegs(E, A, F, r45), ...arcSegs(B, A, E, r1), ...arcSegs(F, A, D, r2), ...arcSegs(G, A, B, r2), ...arcSegs(G, A, E, r45 + 5)];
    const dots = [A, B, C, D, E, F, G], boxes = [];
    const angL = placeLabels([
      { p: A, text: "45°", size: 17, cands: angleCands(E, A, F, r45, "45°", 17) },
      { p: A, text: "1", size: 17, cands: angleCands(B, A, E, r1, "1", 17) },
      { p: A, text: "2", size: 17, cands: angleCands(F, A, D, r2, "2", 17) },
      { p: A, text: "2", size: 17, cands: angleCands(G, A, B, r2, "2", 17) } ], [...segs, ...arcs], dots, boxes, AREA);
    const ptL = placeLabels([["A", A, [-1, -1]], ["B", B, [-0.3, 1]], ["C", C, [1, 1]], ["D", D, [1, -1]], ["E", E, [0, 1]], ["F", F, [1, 0]], ["G", G, [0, 1]]].map(([t, p, pref]) => ({ p, text: t, pref })),
      [...segs, ...arcs], dots, boxes, AREA);
    const L = { BE: fmt(Z.be), DF: fmt(Z.df), BG: fmt(Z.df), EF: fmt(Z.ef), CE: fmt(Z.ce), CF: fmt(Z.cf) };
    const tickSeg = (a, b) => { const m = geo.mid(a, b), u = geo.unit(geo.sub(b, a)), n = [-u[1] * 14, u[0] * 14]; return [geo.add(m, n), geo.sub(m, n)]; };
    const ticks = [tickSeg(A, G), tickSeg(A, F), tickSeg(G, B), tickSeg(D, F)];
    const lenL = placeLabels([
      { p: E, text: L.BE, size: 18, gap: 14, cands: segCands(B, E, L.BE, 18) },
      { p: G, text: L.BG, size: 18, gap: 14, cands: segCands(G, B, L.BG, 18) },
      { p: F, text: L.DF, size: 18, gap: 14, cands: segCands(D, F, L.DF, 18) },
      { p: E, text: L.EF, size: 18, gap: 14, cands: segCands(E, F, L.EF, 18) },
      { p: C, text: L.CE, size: 18, gap: 14, cands: segCands(E, C, L.CE, 18) },
      { p: C, text: L.CF, size: 18, gap: 14, cands: segCands(F, C, L.CF, 18) } ], [...segs, ...arcs, ...ticks], dots, boxes, AREA);
    return { Z, A, B, C, D, E, F, G, r1, r2, r45, angL, ptL, L, lenL };
  }

  function board(g, P, Q, s, k){
    const x = 652, Z = Q.Z;
    const lines = [
      [0, "∠`EAF` = 45°，`AB` = `AD`", "key"],
      [1, "△`ADF` 绕 `A` 转 90° 得 △`ABG`", "alt"],
      [1, "`AG` = `AF`，`BG` = `DF`", "alt"],
      [2, "∠`ABG` = 90°，`G`、`B`、`E` 共线", "ink"],
      [3, "∠`GAE` = ∠2 + ∠1 = 45°", "key"],
      [3, "∴ △`AEG` ≌ △`AEF`（SAS）", "ink"],
      [4, `∴ \`EF\` = \`BE\` + \`DF\` ${eqT(Z.ef)}`, "ok"],
      [5, `△\`CEF\` 的周长 = 2\`BC\` = ${num(2 * Z.a)}`, "ok"] ];
    const shown = lines.filter(l => vis(s, k, l[0]) > 0).length; if (!shown) return;
    card(g, x - 14, 84, 300, 20 + 42 * shown);
    lines.forEach((l, i) => { const o = vis(s, k, l[0]); if (o <= 0) return;
      const same = lines.filter(m => m[0] === l[0]), j = same.indexOf(l), n = same.length;
      T(g, x, 118 + 42 * i, l[1], { size: 19, fill: l[2], weight: l[0] >= 4 ? 600 : 400, opacity: sub(o, j / n * 0.6, j / n * 0.6 + 0.4), halo: false }); });
  }

  return {
    id: "math-model-half-angle", subject: "数学", module: "几何模型", title: "半角模型",
    desc: "正方形 ABCD 中，E、F 分别在 BC、CD 上，∠EAF = 45°。给出边长和 BE，按 45° 算出 F，演示把 △ADF 绕 A 旋转 90° 到 △ABG，证 △AEF ≌ △AEG，得 EF = BE + DF，△CEF 的周长等于 2BC。题目是“正方形里夹 45° 角”时用。",
    kps: ["半角模型", "旋转构造全等", "全等三角形的判定（SAS）", "正方形的性质", "EF = BE + DF", "三角形周长问题"],
    params: [
      { key: "a", label: "正方形边长", min: 4, max: 10, step: 1 },
      { key: "BE", label: "BE 的长（E 在 BC 上）", min: 1, max: 5, step: 0.5 } ],
    presets: [
      { name: "边长 6，BE = 2", p: { a: 6, BE: 2 } },
      { name: "边长 6，BE = 3", p: { a: 6, BE: 3 } },
      { name: "E 靠近 B", p: { a: 10, BE: 2 } },
      { name: "E 靠近 C", p: { a: 4, BE: 3 } },
      { name: "边长 8，BE = 4（E 是中点）", p: { a: 8, BE: 4 } },
      { name: "填错的例子（BE 比边长还长）", p: { a: 5, BE: 6 }, bad: true } ],
    validate(P){
      if (P.BE >= P.a) return `BE = ${num(P.BE)} 不小于边长 ${num(P.a)}，点 E 不在 BC 上。请让 BE 小于边长。`;
      if (P.BE < 0.15 * P.a - 1e-9) return `BE = ${num(P.BE)} 太短（不到边长的 0.15 倍），E 几乎和 B 重合、F 几乎和 C 重合。请让 BE 在 ${num(0.15 * P.a)} 到 ${num(0.75 * P.a)} 之间。`;
      if (P.BE > 0.75 * P.a + 1e-9) return `BE = ${num(P.BE)} 太长（超过边长的 0.75 倍），按 45° 算出的 F 几乎和 D 重合。请让 BE 在 ${num(0.15 * P.a)} 到 ${num(0.75 * P.a)} 之间。`;
      return null;
    },
    stepNames: ["正方形与半角", "旋转 △ADF", "G、B、E 共线", "SAS 证全等", "EF=BE+DF", "△CEF 的周长"],
    caption(P, s){
      const Z = solve(P);
      switch (s){
        case 0: return `正方形 <i>ABCD</i> 的边长是 ${num(Z.a)}，<i>E</i>、<i>F</i> 分别在 <i>BC</i>、<i>CD</i> 上，∠<i>EAF</i> = 45°，正好是 ∠<i>BAD</i> 的一半。`;
        case 1: return `<i>AB</i> = <i>AD</i>，把 △<i>ADF</i> 绕点 <i>A</i> 顺时针旋转 90°，<i>AD</i> 与 <i>AB</i> 重合，得 △<i>ABG</i>：<i>AG</i> = <i>AF</i>，<i>BG</i> = <i>DF</i>，∠<i>BAG</i> = ∠2。`;
        case 2: return `∠<i>ABG</i> = ∠<i>D</i> = 90°，∠<i>ABG</i> + ∠<i>ABE</i> = 180°，所以 <b><i>G</i>、<i>B</i>、<i>E</i> 三点共线</b>。`;
        case 3: return `∠1 + ∠2 = 90° − 45° = 45°，所以 ∠<i>GAE</i> = ∠<i>EAF</i>。又 <i>AG</i> = <i>AF</i>，<i>AE</i> = <i>AE</i>，得 <b>△<i>AEG</i> ≌ △<i>AEF</i>（SAS）</b>。`;
        case 4: return `所以 <i>EF</i> = <i>GE</i> = <i>BE</i> + <i>BG</i> = <i>BE</i> + <i>DF</i>。本题 <b><i>EF</i> ${exact(Z.df) ? "=" : "≈"} ${fmtH(Z.be)} + ${fmtH(Z.df)} ${exact(Z.ef) ? "=" : "≈"} ${fmtH(Z.ef)}</b>。`;
        default: return `△<i>CEF</i> 的周长 = <i>CE</i> + <i>CF</i> + <i>BE</i> + <i>DF</i> = <i>BC</i> + <i>CD</i>，<b>等于边长的 2 倍：${num(2 * Z.a)}</b>。`;
      }
    },
    draw(g, P, s, k){
      const Q = build(P), { Z, A, B, C, D, E, F, G } = Q;
      T(g, 24, 38, "半角模型", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      // 全等的两个三角形（第 4 步）
      if (a3 > 0){
        poly(g, [A, E, F], { stroke: "none", fill: "keyS", opacity: 0.7 * sub(a3, 0.3, 0.8) });
        poly(g, [A, E, G], { stroke: "none", fill: "okS", opacity: 0.7 * sub(a3, 0.3, 0.8) });
      }
      // 旋转（第 2 步）：△ADF 的影子绕 A 转 90°
      if (a1 > 0){
        poly(g, [A, D, F], { stroke: "none", fill: "altS", opacity: 0.8 * sub(a1, 0, 0.2) * (1 - 0.6 * a3) });
        const ang = Math.PI / 2 * ease(sub(a1, 0.15, 0.85)), q = p => geo.rot(p, A, ang);
        const Dq = q(D), Fq = q(F);
        poly(g, [A, Dq, Fq], { stroke: a1 < 1 ? "alt" : "none", width: 2.2, fill: "altS", opacity: (a1 < 1 ? 0.9 : 0.8) * (1 - 0.6 * a3), fillOpacity: 0.9 });
        angleMark(g, Fq, A, Dq, { r: Q.r2, color: "alt", progress: 1, opacity: sub(a1, 0, 0.2) });
        if (a1 >= 1){ seg(g, A, G, { color: "aux", width: 2.2, dash: true }); seg(g, G, B, { color: "aux", width: 2.2, dash: true }); }
      }
      // 正方形
      const sq = [A, B, C, D];
      for (let i = 0; i < 4; i++) seg(g, sq[i], sq[(i + 1) % 4], { progress: ease(sub(a0, i * 0.1, i * 0.1 + 0.3)) });
      seg(g, A, E, { color: "main", progress: ease(sub(a0, 0.4, 0.65)) });
      seg(g, A, F, { color: "main", progress: ease(sub(a0, 0.45, 0.7)) });
      seg(g, E, F, { color: "main", progress: ease(sub(a0, 0.6, 0.85)) });
      if (a0 > 0){
        const o = sub(a0, 0.3, 0.6);
        [[B, A, D], [A, B, C], [B, C, D], [C, D, A]].forEach(([p, O, r]) => rightAngle(g, p, O, r, { size: 12, opacity: o * 0.8 }));
        angleMark(g, E, A, F, { r: Q.r45, color: "key", fill: "keyS", progress: sub(a0, 0.7, 1) });
        if (a0 > 0.85) T(g, Q.angL[0][0], Q.angL[0][1] + 6, "45°", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: sub(a0, 0.85, 1) });
        angleMark(g, B, A, E, { r: Q.r1, color: "main", progress: sub(a0, 0.75, 1) });
        angleMark(g, F, A, D, { r: Q.r2, color: "alt", progress: sub(a0, 0.75, 1) });
        T(g, Q.angL[1][0], Q.angL[1][1] + 6, "1", { size: 17, anchor: "middle", fill: "main", weight: 600, opacity: sub(a0, 0.85, 1) });
        T(g, Q.angL[2][0], Q.angL[2][1] + 6, "2", { size: 17, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a0, 0.85, 1) });
      }
      if (a1 >= 1 || (s === 1 && k > 0.85)) T(g, Q.angL[3][0], Q.angL[3][1] + 6, "2", { size: 17, anchor: "middle", fill: "alt", weight: 600, opacity: s === 1 ? sub(k, 0.85, 1) : 1 });
      // 等长记号：AG = AF，BG = DF
      if (a1 > 0){ const o = sub(a1, 0.85, 1); tick(g, A, G, 2, { color: "alt", opacity: o }); tick(g, A, F, 2, { color: "alt", opacity: o }); tick(g, G, B, 1, { color: "alt", opacity: o }); tick(g, D, F, 1, { color: "alt", opacity: o }); }
      // 第 3 步：∠ABG 的直角、G B E 一线
      if (a2 > 0){
        rightAngle(g, A, B, G, { size: 12, color: "key", opacity: sub(a2, 0, 0.4) });
        seg(g, G, E, { color: "key", width: 3.4, progress: ease(sub(a2, 0.3, 1)), opacity: 1 - 0.7 * a4 });
      }
      // 第 4 步：∠GAE = 45°
      if (a3 > 0) angleMark(g, G, A, E, { r: Q.r45 + 5, color: "key", progress: sub(a3, 0, 0.5) });
      // 第 5 步：EF = GE
      if (a4 > 0){
        seg(g, G, E, { color: "ok", width: 3.6, progress: ease(sub(a4, 0, 0.5)) });
        seg(g, E, F, { color: "ok", width: 3.6, opacity: sub(a4, 0.3, 0.6) });
        const ls = [[0, Q.L.BE], [1, Q.L.BG], [2, Q.L.DF]];
        ls.forEach(([i, t]) => T(g, Q.lenL[i][0], Q.lenL[i][1] + 6, t, { size: 18, anchor: "middle", opacity: sub(a4, 0.2, 0.6) }));
        T(g, Q.lenL[3][0], Q.lenL[3][1] + 6, Q.L.EF, { size: 18, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0.6, 1) });
      }
      // 第 6 步：△CEF 的周长
      if (a5 > 0){
        poly(g, [C, E, F], { stroke: "ok", width: 3.6, fill: "okS", opacity: sub(a5, 0, 0.5), fillOpacity: 0.5 });
        T(g, Q.lenL[4][0], Q.lenL[4][1] + 6, Q.L.CE, { size: 18, anchor: "middle", fill: "ok", opacity: sub(a5, 0.3, 0.7) });
        T(g, Q.lenL[5][0], Q.lenL[5][1] + 6, Q.L.CF, { size: 18, anchor: "middle", fill: "ok", opacity: sub(a5, 0.3, 0.7) });
      }
      // 点与名字
      const pts = [A, B, C, D, E, F], nm = ["A", "B", "C", "D", "E", "F"];
      pts.forEach((p, i) => { const o = i < 4 ? sub(a0, 0.05 + 0.08 * i, 0.3 + 0.08 * i) : sub(a0, 0.4, 0.7); dot(g, p, { r: 4, opacity: o }); T(g, Q.ptL[i][0], Q.ptL[i][1] + 7, "`" + nm[i] + "`", { size: 20, anchor: "middle", opacity: o }); });
      if (a1 > 0){ const o = sub(a1, 0.8, 1); dot(g, G, { r: 4, color: "alt", opacity: o }); T(g, Q.ptL[6][0], Q.ptL[6][1] + 7, "`G`", { size: 20, anchor: "middle", fill: "alt", opacity: o }); }
      if (s === 2) pulse(g, B, a2, "key", 7);
      board(g, P, Q, s, k);
    }
  };
})());
