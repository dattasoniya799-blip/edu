/* 手拉手模型：两个顶角相等、共顶点 A 的等腰三角形，拉手线 BD = CE，夹角等于顶角 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, poly, dot, angleMark, tick, pulse, fitPoints, card, clamp } = JY;

  /* ---- 标注排布：每个名字在点周围试 24 个方向，避开线段、点、已放好的字和舞台边 ---- */
  const textW = (s, size) => { let w = 0; for (const ch of String(s).replace(/[`{}_^]/g, "")) w += /[　-鿿＀-￯△∠≌∴∵°]/.test(ch) ? size : size * 0.56; return w; };
  const distSeg = (p, a, b) => { const d = geo.sub(b, a), L2 = geo.dot(d, d) || 1, t = clamp(geo.dot(geo.sub(p, a), d) / L2, 0, 1); return geo.dist(p, [a[0] + d[0] * t, a[1] + d[1] * t]); };
  const segCross = (p, q, a, b) => { const c1 = geo.cross(geo.sub(q, p), geo.sub(a, p)), c2 = geo.cross(geo.sub(q, p), geo.sub(b, p)), c3 = geo.cross(geo.sub(b, a), geo.sub(p, a)), c4 = geo.cross(geo.sub(b, a), geo.sub(q, a)); return c1 * c2 < 0 && c3 * c4 < 0; };
  /* items: { p, text, size, pref, cands }。cands 给出时只在这些候选中心里挑 */
  function placeLabels(items, segs, dots, boxes, area){
    const out = [], placed = boxes.slice(); out.score = 0;
    for (const it of items){
      const size = it.size || 20, w = textW(it.text, size) + 4, h = size * 0.9, rr = Math.max(w, h) / 2;
      const cands = it.cands || (() => { const c = []; for (const dd of [17, 23, 30]) for (let i = 0; i < 24; i++){ const an = i * Math.PI / 12, u = [Math.cos(an), Math.sin(an)];
        c.push({ c: [it.p[0] + u[0] * (dd + (w / 2 - h / 2) * Math.abs(u[0])), it.p[1] + u[1] * dd], cost: dd * 0.6 + (it.pref ? (1 - geo.dot(u, geo.unit(it.pref))) * 6 : 0) }); } return c; })();
      let best = null, bs = Infinity;
      for (const { c, cost } of cands){
        let sc = cost || 0;
        for (const [a, b] of segs){ const d = distSeg(c, a, b), need = Math.min(rr, h * 0.62) + 4; if (d < need) sc += (need - d) * 12;
          if (distSeg(it.p, a, b) > 2 && segCross(it.p, c, a, b)) sc += 90; }   // 字和它的点之间隔着一条线
        for (const q of dots){ const d = geo.dist(c, q), need = rr + 6; if (d < need) sc += (need - d) * 12; }
        for (const B of placed){ const ox = Math.min(c[0] + w / 2, B[2]) - Math.max(c[0] - w / 2, B[0]), oy = Math.min(c[1] + h / 2, B[3]) - Math.max(c[1] - h / 2, B[1]); if (ox > -4 && oy > -4) sc += (ox + 4) * (oy + 4) * 0.8 + 60; }
        if (c[0] - w / 2 < area[0] || c[0] + w / 2 > area[2] || c[1] - h / 2 < area[1] || c[1] + h / 2 > area[3]) sc += 500;
        if (sc < bs){ bs = sc; best = c; }
      }
      out.score += bs; out.push(best); placed.push([best[0] - w / 2, best[1] - h / 2, best[0] + w / 2, best[1] + h / 2]);
    }
    return out;
  }
  /* 等长记号放在线段上离交点、标注最远的地方（不一定在正中） */
  function tickAt(g, a, b, n, avoid, o = {}){
    let bt = 0.5, bs = -Infinity;
    for (const t of [0.5, 0.42, 0.58, 0.34, 0.66, 0.27, 0.73]){ const q = geo.lerp(a, b, t); const d = Math.min(40, ...avoid.map(z => geo.dist(z, q))) - Math.abs(t - 0.5) * 20; if (d > bs){ bs = d; bt = t; } }
    return tick(g, geo.lerp(a, b, bt - 0.02), geo.lerp(a, b, bt + 0.02), n, o);
  }
  /* 角的弧（∠AOB 小于 180° 的一侧，半径 r）折成几段线，给标注排布当障碍 */
  function arcSegs(A, O, B, r){
    const a0 = Math.atan2(A[1] - O[1], A[0] - O[0]); let d = Math.atan2(B[1] - O[1], B[0] - O[0]) - a0;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const pts = []; for (let i = 0; i <= 6; i++){ const a = a0 + d * i / 6; pts.push([O[0] + r * Math.cos(a), O[1] + r * Math.sin(a)]); }
    return pts.slice(1).map((q, i) => [pts[i], q]);
  }
  /* 线段两两的交点（不含端点） */
  function crossings(segs){
    const out = [];
    for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++){ const [a, b] = segs[i], [c, d] = segs[j], X = geo.inter(a, b, c, d); if (!X) continue;
      const t = geo.dot(geo.sub(X, a), geo.sub(b, a)) / (geo.dot(geo.sub(b, a), geo.sub(b, a)) || 1), u = geo.dot(geo.sub(X, c), geo.sub(d, c)) / (geo.dot(geo.sub(d, c), geo.sub(d, c)) || 1);
      if (t > 0.01 && t < 0.99 && u > 0.01 && u < 0.99) out.push(X); }
    return out;
  }
  const putLabel = (g, c, text, o = {}) => T(g, c[0], c[1] + (o.size || 20) * 0.35, text, { size: o.size || 20, anchor: "middle", fill: o.fill || "ink", opacity: o.opacity, weight: o.weight });

  /* ---- 计算 ---- */
  const dirv = d => [Math.cos(geo.rad(d)), Math.sin(geo.rad(d))];
  const norm180 = t => { const m = ((t % 360) + 360) % 360; return m > 180 ? 360 - m : m; };   // 转角对应的 ∠BAD（0–180）
  const ratioOf = P => P.ratio == null ? 0.55 : P.ratio;
  /* 数学坐标（y 向上）：A 在原点，AB = 1，AD = ratio。C 是 B 绕 A 逆时针转 α，E 是 D 绕 A 逆时针转 α */
  function rawPts(alpha, theta, r){
    const b0 = -90 - alpha / 2;
    return { A: [0, 0], B: dirv(b0), C: dirv(b0 + alpha), D: geo.mul(dirv(b0 + theta), r), E: geo.mul(dirv(b0 + alpha + theta), r) };
  }
  /* 转动这一步里 θ 的取值：向 ∠BAD = 90° 的一侧转 60° 再转回来 */
  const sweepSign = P => { const m = norm180(P.theta); return ((((P.theta % 360) + 360) % 360) < 180 ? 1 : -1) * (m < 90 ? 1 : -1); };
  const sweepTheta = (P, k) => P.theta + sweepSign(P) * 60 * Math.sin(Math.PI * ease(k));
  /* 画面范围：把转动过程中所有点（含交点 F）都装进去，所以转动时画面不跳 */
  function frame(P){
    const r = ratioOf(P), pts = [];
    for (let j = 0; j <= 12; j++){ const m = rawPts(P.alpha, P.theta + sweepSign(P) * 5 * j, r), F = geo.inter(m.B, m.D, m.C, m.E);
      pts.push(m.A, m.B, m.C, m.D, m.E); if (F && geo.len(F) < 4) pts.push(F); }
    return fitPoints(pts, [84, 100, 566, 552]);
  }
  function build(P, theta){
    const r = ratioOf(P), f = frame(P), m = rawPts(P.alpha, theta, r);
    const A = f.P(m.A), B = f.P(m.B), C = f.P(m.C), D = f.P(m.D), E = f.P(m.E);
    const F = geo.inter(B, D, C, E);
    const tBD = geo.dot(geo.sub(F, B), geo.sub(D, B)) / geo.dot(geo.sub(D, B), geo.sub(D, B));
    const tCE = geo.dot(geo.sub(F, C), geo.sub(E, C)) / geo.dot(geo.sub(E, C), geo.sub(E, C));
    // 夹角取哪一对射线：朝 B、C 一侧（∠BFC）或朝 D、E 一侧（∠DFE），都等于顶角
    const uBD = geo.unit(geo.sub(D, B)), uCE = geo.unit(geo.sub(E, C)), LBD = geo.dist(B, D), LCE = geo.dist(C, E);
    // 交点处有两对对顶角等于顶角：射线 FB、FC 一侧，或射线 FD、FE 一侧。哪边写得下度数就标哪边；画出的部分太短就沿原方向补一段虚线
    const ext = [];   // 拉手线延长到交点（虚线）
    if (tBD < 0) ext.push([B, F]); else if (tBD > 1) ext.push([D, F]);
    if (tCE < 0) ext.push([C, F]); else if (tCE > 1) ext.push([E, F]);
    const base = [[A, B], [A, C], [B, C], [A, D], [A, E], [D, E], [B, D], [C, E], ...ext];
    const dots = [A, B, C, D, E, F], aText = num(P.alpha) + "°", aw = textW(aText, 17), NEED = 44;
    const option = useBC => {
      const sgn = useBC ? -1 : 1, len1 = useBC ? tBD * LBD : (1 - tBD) * LBD, len2 = useBC ? tCE * LCE : (1 - tCE) * LCE, extra = [];
      const ray1 = len1 >= NEED ? (useBC ? B : D) : geo.add(F, geo.mul(uBD, sgn * 60));
      const ray2 = len2 >= NEED ? (useBC ? C : E) : geo.add(F, geo.mul(uCE, sgn * 60));
      if (len1 < NEED) extra.push([F, ray1]); if (len2 < NEED) extra.push([F, ray2]);
      const angName = len1 > 1 && len2 > 1 ? (useBC ? "BFC" : "DFE") : null;
      const rF = clamp(Math.min(geo.dist(F, ray1), geo.dist(F, ray2)) * 0.45, 16, 30);
      const a1 = Math.atan2(ray1[1] - F[1], ray1[0] - F[0]); let da = Math.atan2(ray2[1] - F[1], ray2[0] - F[0]) - a1;
      while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      const cands = [];
      for (const fr of [0.5, 0.38, 0.62, 0.26, 0.74]) for (const dd of [rF + aw / 2 + 5, rF + aw / 2 + 12, rF + aw / 2 + 22]){ const an = a1 + da * fr;
        cands.push({ c: [F[0] + Math.cos(an) * dd, F[1] + Math.sin(an) * dd], cost: Math.abs(fr - 0.5) * 14 + (dd - rF) * 0.3 }); }
      const pl = placeLabels([{ p: F, text: aText, size: 17, cands }], [...base, ...extra], dots, [], [24, 56, 606, 584]);
      return { ray1, ray2, extra, angName, rF, angLab: pl[0], score: pl.score + (angName ? 0 : 40) + extra.length * 12 + (useBC ? 0 : 3) };
    };
    const o1 = option(true), o2 = option(false), op = o1.score <= o2.score ? o1 : o2;
    const { ray1, ray2, extra, angName, rF, angLab } = op;
    const segsAll = [...base, ...extra];
    // ∠BAD 的求法属于哪种情形
    const bad = geo.angle(B, A, D), cad = geo.angle(C, A, D), al = P.alpha;
    const how = cad < 0.5 ? "on" : Math.abs(bad - (al + cad)) < 0.5 ? "add" : Math.abs(bad - (al - cad)) < 0.5 ? "minus" : Math.abs(bad - (cad - al)) < 0.5 ? "rev" : "round";
    const boxes = [[angLab[0] - aw / 2 - 3, angLab[1] - 9, angLab[0] + aw / 2 + 3, angLab[1] + 9]];
    const arcs = [...arcSegs(B, A, C, 20), ...arcSegs(D, A, E, 20), ...arcSegs(B, A, D, 38), ...arcSegs(C, A, E, 44), ...arcSegs(ray1, F, ray2, rF)];
    const labs = placeLabels([
      { p: A, text: "A" }, { p: B, text: "B" }, { p: C, text: "C" }, { p: D, text: "D" }, { p: E, text: "E" }, { p: F, text: "F" }
    ], [...segsAll, ...arcs], dots, boxes, [24, 56, 606, 584]);
    const avoid = [...crossings(segsAll), ...dots, angLab, ...labs];
    return { A, B, C, D, E, F, tBD, tCE, ext, extra, ray1, ray2, angName, rF, angLab, bad, cad, how, labs, avoid, u: f.u };
  }
  const fullBad = P => norm180(P.theta);

  /* 右侧板书 */
  function board(g, P, Q, s, k){
    const x = 632, a = [0, 0, 2, 2, 3, 4, 5].map(i => vis(s, k, i));
    const al = num(P.alpha), bd = num(Q.bad);
    const lines = [
      [0, "`AB` = `AC`，`AD` = `AE`", "ink"],
      [0, `∠\`BAC\` = ∠\`DAE\` = ${al}°`, "alt"],
      [2, `∠\`BAD\` = ∠\`CAE\` = ${bd}°`, "main"],
      [2, "∴ △`ABD` ≌ △`ACE`（SAS）", "ink"],
      [3, "∴ `BD` = `CE`", "key"],
      [4, Q.angName ? `∠\`${Q.angName}\` = ∠\`BAC\` = ${al}°` : `\`BD\`、\`CE\` 相交成 ${al}° 角`, "ok"],
      [5, "转动 △`ADE`，结论不变", "key"] ];
    const cnt = lines.filter(l => vis(s, k, l[0]) > 0).length; if (!cnt) return;
    card(g, x - 14, 86, 318, 22 + 44 * cnt, { opacity: a[0] });
    lines.forEach((l, i) => { const o = vis(s, k, l[0]); if (o <= 0) return;
      const oo = l[0] === 2 && i === 3 ? sub(o, 0.5, 1) : l[0] === 2 ? sub(o, 0, 0.5) : o;
      T(g, x, 122 + 44 * i, l[1], { size: 21, fill: l[2], weight: l[0] >= 3 ? 600 : 400, opacity: oo, halo: false }); });
  }

  function scene(g, P, Q, s, k, live){
    const { A, B, C, D, E, F, labs } = Q;
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
    // 全等三角形的底色（第 3 步）
    if (a2 > 0){
      poly(g, [A, B, D], { stroke: "none", fill: "mainS", opacity: 0.75 * sub(a2, 0.3, 0.7) });
      poly(g, [A, C, E], { stroke: "none", fill: "okS", opacity: 0.75 * sub(a2, 0.5, 0.9) });
    }
    // 两个等腰三角形
    const t1 = ease(sub(a0, 0, 0.45)), t2 = ease(sub(a0, 0.4, 0.85));
    seg(g, A, B, { progress: t1 }); seg(g, A, C, { progress: t1 }); seg(g, B, C, { progress: sub(a0, 0.25, 0.5) });
    seg(g, A, D, { progress: t2 }); seg(g, A, E, { progress: t2 }); seg(g, D, E, { progress: sub(a0, 0.65, 0.9) });
    if (a0 > 0){
      const o = sub(a0, 0.8, 1);
      tickAt(g, A, B, 1, Q.avoid, { opacity: o }); tickAt(g, A, C, 1, Q.avoid, { opacity: o });
      tickAt(g, A, D, 2, Q.avoid, { opacity: o }); tickAt(g, A, E, 2, Q.avoid, { opacity: o });
      angleMark(g, B, A, C, { r: 20, color: "alt", fill: "altS", progress: sub(a0, 0.5, 0.9) });
      angleMark(g, D, A, E, { r: 20, color: "alt", fill: "altS", progress: sub(a0, 0.6, 1) });
    }
    // 拉手线
    if (a1 > 0){
      seg(g, B, D, { color: "key", width: 3.2, progress: ease(sub(a1, 0, 0.55)) });
      seg(g, C, E, { color: "key", width: 3.2, progress: ease(sub(a1, 0.4, 1)) });
    }
    // SAS：∠BAD = ∠CAE
    if (a2 > 0){
      angleMark(g, B, A, D, { r: 38, color: "main", progress: sub(a2, 0, 0.5) });
      angleMark(g, C, A, E, { r: 44, color: "main", progress: sub(a2, 0.2, 0.7) });
    }
    if (a3 > 0){
      tickAt(g, B, D, 3, Q.avoid, { color: "key", opacity: a3 }); tickAt(g, C, E, 3, Q.avoid, { color: "key", opacity: a3 });
      if (s === 3 && !live){ pulse(g, geo.mid(B, D), a3, "key", 6); pulse(g, geo.mid(C, E), a3, "key", 6); }
    }
    // 交点与夹角
    if (a4 > 0){
      Q.ext.forEach(([p, q]) => seg(g, p, q, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a4, 0, 0.4)) }));
      Q.extra.forEach(([p, q]) => seg(g, p, q, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a4, 0.2, 0.5)) }));
      const ao = sub(a4, 0.4, 0.9);
      if (P.alpha === 90){ if (ao > 0) JY.rightAngle(g, Q.ray1, F, Q.ray2, { size: 15, color: "ok", opacity: ao }); }
      else angleMark(g, Q.ray1, F, Q.ray2, { r: Q.rF, color: "ok", fill: "okS", progress: ao });
      if (ao > 0) T(g, Q.angLab[0], Q.angLab[1] + 6, num(P.alpha) + "°", { size: 17, anchor: "middle", fill: "ok", weight: 600, opacity: sub(ao, 0.5, 1) });
    }
    // 点和名字
    const pts = [A, B, C, D, E], names = ["A", "B", "C", "D", "E"];
    pts.forEach((p, i) => { const o = i < 3 ? sub(a0, 0.1, 0.5) : sub(a0, 0.5, 0.9); dot(g, p, { r: 4, opacity: o }); T(g, labs[i][0], labs[i][1] + 7, "`" + names[i] + "`", { size: 20, anchor: "middle", opacity: o }); });
    if (a4 > 0){ const o = sub(a4, 0.25, 0.6); dot(g, F, { r: 4.5, color: "ok", opacity: o }); T(g, labs[5][0], labs[5][1] + 7, "`F`", { size: 20, anchor: "middle", fill: "ok", opacity: o });
      if (s === 4 && !live) pulse(g, F, sub(a4, 0.25, 0.8), "ok", 7); }
  }

  return {
    id: "math-model-hand-in-hand", subject: "数学", module: "几何模型", title: "手拉手模型",
    desc: "两个顶角相等、有公共顶点 A 的等腰三角形 △ABC、△ADE，连拉手线 BD、CE，用 SAS 证 △ABD ≌ △ACE，得 BD = CE，且 BD 与 CE 的夹角等于顶角；最后转动 △ADE 说明结论不变。题目出现“共顶点的两个等边三角形 / 等腰直角三角形”时用。",
    kps: ["手拉手模型", "全等三角形的判定（SAS）", "共顶点的等边三角形", "共顶点的等腰直角三角形", "旋转中的不变量"],
    params: [
      { key: "alpha", label: "顶角 α（60 为等边，90 为等腰直角）", min: 30, max: 120, step: 5, unit: "°" },
      { key: "theta", label: "△ADE 绕 A 逆时针转过的角（从 AD 与 AB 重合算起）", min: 0, max: 355, step: 5, unit: "°" },
      { key: "ratio", label: "AD : AB", min: 0.4, max: 0.7, step: 0.05, optional: true } ],
    presets: [
      { name: "等边三角形（顶角 60°）", p: { alpha: 60, theta: 135, ratio: 0.55 } },
      { name: "等腰直角三角形（顶角 90°）", p: { alpha: 90, theta: 75, ratio: 0.55 } },
      { name: "顶角 120°", p: { alpha: 120, theta: 95, ratio: 0.4 } },
      { name: "小三角形转到另一侧", p: { alpha: 60, theta: 225, ratio: 0.55 } },
      { name: "顶角 40°", p: { alpha: 40, theta: 125, ratio: 0.55 } },
      { name: "填错的例子（转角 180°，三点共线）", p: { alpha: 60, theta: 180, ratio: 0.55 }, bad: true } ],
    validate(P){
      const t = fullBad(P);
      if (t < 15 || t > 165) return `转角 θ = ${num(P.theta)}° 时 A、B、D 几乎在一条直线上，△ABD 不成三角形。请让 θ 离 0°、180°、360° 至少 15°（如 30°~150° 或 210°~330°）。`;
      const r = ratioOf(P), m = rawPts(P.alpha, P.theta, r), F = geo.inter(m.B, m.D, m.C, m.E);
      if (!F) return "两条拉手线平行，求不出交点。请换一个转角。";
      const near = [["A", m.A], ["B", m.B], ["C", m.C], ["D", m.D], ["E", m.E]].find(([, q]) => geo.dist(q, F) < 0.05);
      if (near) return `这个转角下，BD 与 CE 的交点几乎和点 ${near[0]} 重合，图上分不清。请把转角 θ 调大或调小 10° 左右。`;
      return null;
    },
    stepNames: ["共顶点", "连拉手线", "SAS 证全等", "BD = CE", "夹角等于顶角", "转动不变"],
    caption(P, s){
      const Q = build(P, P.theta), al = num(P.alpha), bd = num(Q.bad);
      switch (s){
        case 0: return `△<i>ABC</i>、△<i>ADE</i> 都是等腰三角形，有公共顶点 <i>A</i>：<i>AB</i> = <i>AC</i>，<i>AD</i> = <i>AE</i>，顶角 ∠<i>BAC</i> = ∠<i>DAE</i> = ${al}°。`;
        case 1: return `把对应的“手”拉起来：连接 <i>BD</i>、<i>CE</i>。这两条线段叫<b>拉手线</b>。`;
        case 2: { const w = { on: `点 <i>D</i> 在 <i>AC</i> 上，∠<i>BAD</i> = ∠<i>BAC</i> = ∠<i>DAE</i> = ∠<i>CAE</i>`,
            add: `∠<i>BAC</i>、∠<i>DAE</i> 都加上 ∠<i>CAD</i>，得 ∠<i>BAD</i> = ∠<i>CAE</i>`,
            minus: `∠<i>BAC</i>、∠<i>DAE</i> 都减去 ∠<i>CAD</i>，得 ∠<i>BAD</i> = ∠<i>CAE</i>`,
            rev: `∠<i>CAD</i> 分别减去 ∠<i>BAC</i>、∠<i>DAE</i>，得 ∠<i>BAD</i> = ∠<i>CAE</i>`,
            round: `周角减去 ∠<i>CAD</i> 和相等的顶角，得 ∠<i>BAD</i> = ∠<i>CAE</i>` }[Q.how];
          return `${w} = ${bd}°。又 <i>AB</i> = <i>AC</i>，<i>AD</i> = <i>AE</i>，所以 <b>△<i>ABD</i> ≌ △<i>ACE</i>（SAS）</b>。`; }
        case 3: return `全等三角形的对应边相等，所以<b>拉手线相等：<i>BD</i> = <i>CE</i></b>；对应角也相等：∠<i>ABD</i> = ∠<i>ACE</i>。`;
        case 4: return `设 <i>BD</i>、<i>CE</i> 交于点 <i>F</i>。由 ∠<i>ABD</i> = ∠<i>ACE</i>，再用“8 字形”里的对顶角，得 <b>${Q.angName ? `∠<i>${Q.angName}</i> = ∠<i>BAC</i> = ${al}°` : `直线 <i>BD</i>、<i>CE</i> 相交成 ${al}° 的角`}</b>。`;
        default: return `让 △<i>ADE</i> 绕点 <i>A</i> 转动：拉手线始终相等，<i>BD</i>、<i>CE</i> 相交成的角始终等于顶角 ${al}°。${P.alpha === 90 ? "等腰直角三角形时 <i>BD</i> ⊥ <i>CE</i>。" : ""}`;
      }
    },
    draw(g, P, s, k){
      T(g, 24, 38, "手拉手模型", { size: 27, fill: "main", weight: 600, halo: false });
      let theta = P.theta, live = false;
      if (s === 5 && k < 1){
        theta = sweepTheta(P, k); live = k > 0; }
      const Q = build(P, theta);
      scene(g, P, Q, s, k, live);
      board(g, P, live ? build(P, P.theta) : Q, s, k);
    }
  };
})());
