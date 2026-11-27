/* 三角形的外接圆与内切圆：外心 = 垂直平分线交点，内心 = 角平分线交点 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, poly, dot, circle, angleMark, rightAngle, tick, labelPt, pulse, fitPoints, card } = JY;

  /* p 周围一组射线之间最大空隙的中间方向（写标注用） */
  function freeDir(p, vecs){
    const as = vecs.filter(v => geo.len(v) > 1e-6).map(v => Math.atan2(v[1], v[0])).sort((x, y) => x - y);
    if (!as.length) return [0, -1];
    let best = -1, mid = 0;
    for (let i = 0; i < as.length; i++){ const a0 = as[i], a1 = i + 1 < as.length ? as[i + 1] : as[0] + 2 * Math.PI;
      if (a1 - a0 > best){ best = a1 - a0; mid = (a0 + a1) / 2; } }
    return [Math.cos(mid), Math.sin(mid)];
  }
  /* 点到线段距离 */
  const dSeg = (p, a, b) => { const d = geo.sub(b, a), L = geo.dot(d, d) || 1, t = Math.max(0, Math.min(1, geo.dot(geo.sub(p, a), d) / L)); return geo.dist(p, [a[0] + d[0] * t, a[1] + d[1] * t]); };
  /* 线段 ab 中点两侧选离障碍线段更远的一侧，返回标注中心 */
  function segLabelPos(a, b, dist, obst){
    const m = geo.mid(a, b), u = geo.unit(geo.sub(b, a)), n = [-u[1], u[0]];
    const cands = [geo.add(m, geo.mul(n, dist)), geo.sub(m, geo.mul(n, dist))];
    const score = q => Math.min(...obst.map(o => dSeg(q, o[0], o[1])));
    return score(cands[0]) >= score(cands[1]) ? cands[0] : cands[1];
  }

  function build(P){
    const r = geo.rad, angA = 180 - P.angB - P.angC, a = P.a;
    const b = a * Math.sin(r(P.angB)) / Math.sin(r(angA)), c = a * Math.sin(r(P.angC)) / Math.sin(r(angA));
    const m = { B: [0, 0], C: [a, 0], A: [c * Math.cos(r(P.angB)), c * Math.sin(r(P.angB))] };
    const area = a * m.A[1] / 2, per = a + b + c, R = a / (2 * Math.sin(r(angA))), rin = 2 * area / per;
    const circ = P.kind === "circum";
    let pts = [m.A, m.B, m.C];
    if (circ){ const o = geo.circumcenter(m.A, m.B, m.C); pts = pts.concat([[o[0] - R, o[1] - R], [o[0] + R, o[1] + R]]); }
    const f = fitPoints(pts, circ ? [80, 110, 570, 480] : [70, 100, 580, 478]);
    const A = f.P(m.A), B = f.P(m.B), C = f.P(m.C), G = geo.centroid([A, B, C]);
    const O = geo.circumcenter(A, B, C), I = geo.incenter(A, B, C);
    const big = Math.max(angA, P.angB, P.angC), kindT = big > 90.001 ? "obtuse" : big > 89.999 ? "right" : "acute";
    const bigV = big === angA ? "A" : big === P.angB ? "B" : "C";
    const o = { angA, a, b, c, area, per, R, rin, circ, A, B, C, G, O, I, u: f.u, kindT, bigV, big };
    // 垂直平分线（BC 与 CA）
    o.pb = [[B, C], [C, A]].map(([p, q]) => {
      const M = geo.mid(p, q), uu = geo.unit(geo.sub(q, p)); let n = [-uu[1], uu[0]];
      const OM = geo.dist(O, M);
      if (OM > 1){ if (geo.dot(n, geo.sub(O, M)) < 0) n = geo.mul(n, -1); }
      else { const third = p === B ? A : B; if (geo.dot(n, geo.sub(third, M)) < 0) n = geo.mul(n, -1); }
      const far = Math.max(OM + 46, 70);
      return { M, p, q, n, e0: geo.sub(M, geo.mul(n, 42)), e1: geo.add(M, geo.mul(n, far)) };
    });
    // 角平分线（∠B 与 ∠C）
    o.bis = { B: geo.inter(B, I, A, C), C: geo.inter(C, I, A, B) };
    // 切点（垂足）
    o.D = geo.foot(I, B, C); o.E = geo.foot(I, C, A); o.F = geo.foot(I, A, B);
    o.rpx = geo.dist(I, o.D); o.Rpx = geo.dist(O, A);
    // 圆心标注方向
    if (circ){ const v = [geo.sub(A, O), geo.sub(B, O), geo.sub(C, O)]; o.pb.forEach(l => { v.push(geo.sub(l.e0, O), geo.sub(l.e1, O)); });
      o.cDir = freeDir(O, v.filter(x => geo.len(x) > 3)); }
    else o.cDir = freeDir(I, [geo.sub(A, I), geo.sub(B, I), geo.sub(C, I), geo.sub(o.bis.B, I), geo.sub(o.bis.C, I), geo.sub(o.D, I), geo.sub(o.E, I), geo.sub(o.F, I)]);
    return o;
  }

  const KIND = { acute: "锐角三角形", right: "直角三角形", obtuse: "钝角三角形" };
  const POS = { acute: "外心在三角形内部", right: "外心是斜边的中点", obtuse: "外心在三角形外部" };

  return {
    id: "math-circle-tri-circles", subject: "数学", module: "圆", title: "三角形的外接圆与内切圆",
    desc: "给出三角形的两个角和一边，作外接圆（两边垂直平分线交于外心）或内切圆（两角平分线交于内心），说明外心到三顶点、内心到三边距离相等；外接圆讲锐角、直角、钝角三角形外心的位置，内切圆讲 r = 2S/周长。",
    kps: ["三角形的外接圆与外心", "三角形的内切圆与内心", "线段垂直平分线的性质", "角平分线的性质", "内切圆半径 r = 2S/(a+b+c)", "外心的位置与三角形形状"],
    params: [
      { key: "angB", label: "∠B", min: 20, max: 130, step: 5, unit: "°" },
      { key: "angC", label: "∠C", min: 20, max: 130, step: 5, unit: "°" },
      { key: "a", label: "BC 的长", min: 2, max: 12, step: 1 },
      { key: "kind", label: "作哪个圆", values: ["circum", "in"], names: ["外接圆", "内切圆"] } ],
    presets: [
      { name: "锐角三角形的外接圆", p: { angB: 60, angC: 50, a: 6, kind: "circum" } },
      { name: "直角三角形的外接圆", p: { angB: 55, angC: 35, a: 5, kind: "circum" } },
      { name: "钝角三角形的外接圆", p: { angB: 30, angC: 40, a: 8, kind: "circum" } },
      { name: "三角形的内切圆", p: { angB: 60, angC: 50, a: 6, kind: "in" } },
      { name: "直角三角形的内切圆", p: { angB: 90, angC: 35, a: 6, kind: "in" } },
      { name: "填错的例子（∠B + ∠C 太大）", p: { angB: 100, angC: 70, a: 6, kind: "in" }, bad: true } ],
    validate(P){ const A = 180 - P.angB - P.angC;
      if (A < 20) return `∠B + ∠C = ${num(P.angB + P.angC)}°，剩给 ∠A 的只有 ${num(A)}°，三角形太扁${A <= 0 ? "（根本围不成）" : ""}。请让 ∠B + ∠C 不超过 160°。`;
      const big = Math.max(A, P.angB, P.angC);
      if (P.kind === "in" && big > 120) return `作内切圆时三角形最大的角是 ${num(big)}°，超过 120°，切点挤在钝角顶点旁边看不清。请让三个角都不超过 120°（∠A = 180° − ∠B − ∠C）。`;
      return null; },
    stepNames: ["画三角形", "作两条线", "找交点", "画圆", "距离相等", "结论"],
    caption(P, s){
      const o = build(P), ci = o.circ;
      switch (s){
        case 0: return `△<i>ABC</i> 中，∠<i>B</i> = ${num(P.angB)}°，∠<i>C</i> = ${num(P.angC)}°，<i>BC</i> = ${num(P.a)}。要作它的${ci ? "外接圆：过三个顶点的圆" : "内切圆：与三边都相切的圆"}。`;
        case 1: return ci ? `圆心到 <i>A</i>、<i>B</i>、<i>C</i> 要一样远。作 <i>BC</i>、<i>CA</i> 的<b>垂直平分线</b>：线上的点到线段两端距离相等。`
          : `圆心到三条边要一样远。作 ∠<i>B</i>、∠<i>C</i> 的<b>平分线</b>：角平分线上的点到角两边距离相等。`;
        case 2: return ci ? `两条垂直平分线交于点 <i>O</i>，<i>O</i> 叫做△<i>ABC</i> 的<b>外心</b>。第三条边 <i>AB</i> 的垂直平分线也过 <i>O</i>。`
          : `两条角平分线交于点 <i>I</i>，<i>I</i> 叫做△<i>ABC</i> 的<b>内心</b>。∠<i>A</i> 的平分线也过 <i>I</i>。`;
        case 3: return ci ? `以 <i>O</i> 为圆心、<i>OA</i> 为半径画圆，它经过 <i>A</i>、<i>B</i>、<i>C</i>，就是<b>外接圆</b>。`
          : `过 <i>I</i> 作 <i>ID</i> ⊥ <i>BC</i>，以 <i>I</i> 为圆心、<i>ID</i> 为半径画圆，它与三边都相切，就是<b>内切圆</b>。`;
        case 4: return ci ? `外心到三个顶点的距离相等：<b><i>OA</i> = <i>OB</i> = <i>OC</i> = <i>R</i></b> ≈ ${num(o.R)}。`
          : `内心到三条边的距离相等：<b><i>ID</i> = <i>IE</i> = <i>IF</i> = <i>r</i></b>，<i>D</i>、<i>E</i>、<i>F</i> 是切点。`;
        default: return ci ? `这是${KIND[o.kindT]}，<b>${POS[o.kindT]}</b>。锐角三角形外心在内部，直角三角形在斜边中点，钝角三角形在外部。`
          : `连 <i>IA</i>、<i>IB</i>、<i>IC</i> 把三角形分成三块，<i>S</i> = ½<i>r</i>(<i>a</i> + <i>b</i> + <i>c</i>)，所以 <b><i>r</i> = 2<i>S</i> ÷ 周长</b> ≈ ${num(o.rin)}。`;
      }
    },
    draw(g, P, s, k){
      const o = build(P), { A, B, C, G, O, I } = o, ci = o.circ;
      T(g, 24, 38, ci ? "三角形的外接圆" : "三角形的内切圆", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const Ctr = ci ? O : I;

      // 右侧板书卡片
      const cx = 640, cw = 296, row = i => 128 + i * 35;
      card(g, cx, 88, cw, 380, { opacity: a0 });
      const line = (i, txt, op, o2 = {}) => { if (op > 0.01) T(g, cx + 16, row(i), txt, { size: 19, halo: false, opacity: op, ...o2 }); };
      line(0, `∠\`B\` = ${num(P.angB)}°，∠\`C\` = ${num(P.angC)}°`, sub(a0, 0.5, 1));
      line(1, `∠\`A\` = ${num(o.angA)}°，\`BC\` = ${num(P.a)}`, sub(a0, 0.6, 1));

      // 第 6 步（内切圆）：三块小三角形的底色
      if (!ci && a5 > 0){
        poly(g, [I, B, C], { stroke: "none", fill: "mainS", opacity: sub(a5, 0.2, 0.5) });
        poly(g, [I, C, A], { stroke: "none", fill: "okS", opacity: sub(a5, 0.35, 0.65) });
        poly(g, [I, A, B], { stroke: "none", fill: "altS", opacity: sub(a5, 0.5, 0.8) });
      }

      // 第 1 步：三角形
      seg(g, B, C, { progress: ease(sub(a0, 0, 0.4)) });
      seg(g, C, A, { progress: ease(sub(a0, 0.3, 0.7)) });
      seg(g, A, B, { progress: ease(sub(a0, 0.6, 1)) });
      [["A", A], ["B", B], ["C", C]].forEach(([n, p]) => labelPt(g, p, "`" + n + "`", { away: G, dist: 21, opacity: sub(a0, 0.4, 0.8) }));

      // 第 2 步：两条垂直平分线 / 两条角平分线
      if (a1 > 0){
        if (ci){
          o.pb.forEach((l, i) => {
            const t = sub(a1, i * 0.45, i * 0.45 + 0.55);
            seg(g, l.e0, l.e1, { color: "aux", width: 2.2, dash: true, progress: ease(t) });
            if (t > 0.6){ const op = sub(t, 0.6, 1); rightAngle(g, l.q, l.M, l.e1, { color: "aux", opacity: op });
              tick(g, l.p, l.M, i + 1, { color: "main", opacity: op }); tick(g, l.M, l.q, i + 1, { color: "main", opacity: op }); }
          });
          line(2, "作 `BC`、`CA` 的垂直平分线", sub(a1, 0.5, 1));
        } else {
          [["B", B, A, C, o.bis.B, false], ["C", C, B, A, o.bis.C, true]].forEach(([n, V, X, Y, E, dbl], i) => {
            const t = sub(a1, i * 0.45, i * 0.45 + 0.55), deg = n === "B" ? P.angB : P.angC, rr = deg < 45 ? 50 : deg < 80 ? 38 : 30;
            seg(g, V, E, { color: "aux", width: 2.2, dash: true, progress: ease(t) });
            if (t > 0.5){ const pr = sub(t, 0.5, 1);
              angleMark(g, X, V, I, { r: rr, color: "main", double: dbl, progress: pr });
              angleMark(g, I, V, Y, { r: rr, color: "main", double: dbl, progress: pr }); }
          });
          line(2, "作 ∠`B`、∠`C` 的平分线", sub(a1, 0.5, 1));
        }
      }

      // 第 4 步：画圆
      if (a3 > 0){
        const start = Math.atan2(A[1] - Ctr[1], A[0] - Ctr[0]) * 180 / Math.PI;
        if (ci) circle(g, O, o.Rpx, { stroke: "key", width: 3, progress: ease(a3), start });
        else { seg(g, I, o.D, { color: "key", width: 2.2, progress: ease(sub(a3, 0, 0.3)) });
          circle(g, I, o.rpx, { stroke: "key", width: 3, progress: ease(sub(a3, 0.25, 1)), start: 90 }); }
        line(4, ci ? "⊙`O` 是△`ABC` 的外接圆" : "⊙`I` 是△`ABC` 的内切圆", sub(a3, 0.5, 1), { fill: "key" });
      }

      // 第 5 步：距离相等
      if (a4 > 0){
        if (ci){
          const obst = [[A, B], [B, C], [C, A], [O, A], [O, B], [O, C], ...o.pb.map(l => [l.e0, l.e1])];
          [A, B, C].forEach((V, i) => { const t = sub(a4, i * 0.2, i * 0.2 + 0.5); seg(g, O, V, { color: "main", progress: ease(t) });
            if (t > 0.7){ const q = segLabelPos(O, geo.lerp(O, V, 1.2), 16, obst); T(g, q[0], q[1] + 7, "`R`", { size: 19, anchor: "middle", fill: "main", opacity: sub(t, 0.7, 1) }); } });
          line(5, `\`OA\` = \`OB\` = \`OC\` = \`R\` ≈ ${num(o.R)}`, sub(a4, 0.6, 1), { fill: "main" });
        } else {
          const obst = [[A, B], [B, C], [C, A], [I, o.D], [I, o.E], [I, o.F], [B, o.bis.B], [C, o.bis.C]];
          [[o.D, "D", B, C], [o.E, "E", C, A], [o.F, "F", A, B]].forEach(([F, n, p, q], i) => {
            const t = sub(a4, i * 0.2, i * 0.2 + 0.5);
            if (i > 0) seg(g, I, F, { color: "main", progress: ease(t) });
            if (t > 0.5){ const op = sub(t, 0.5, 1);
              rightAngle(g, I, F, geo.dist(F, q) > geo.dist(F, p) ? q : p, { opacity: op, size: 11 });
              const lp = segLabelPos(I, F, 13, obst); T(g, lp[0], lp[1] + 7, "`r`", { size: 19, anchor: "middle", fill: "main", opacity: op }); }
          });
          line(5, "`ID` = `IE` = `IF` = `r`", sub(a4, 0.6, 1), { fill: "main" });
        }
      }
      if (!ci && a3 > 0){ // 切点 D 在第 4 步就出现，E、F 在第 5 步
        [[o.D, "D", a3], [o.E, "E", sub(a4, 0.2, 0.7)], [o.F, "F", sub(a4, 0.4, 0.9)]].forEach(([F, n, op]) => {
          if (op <= 0) return; dot(g, F, { r: 3.5, color: "key", opacity: op }); labelPt(g, F, "`" + n + "`", { away: I, dist: 19, opacity: op }); });
      }

      // 第 6 步：结论
      if (a5 > 0){
        if (ci){
          const V = { A, B, C }[o.bigV], others = ["A", "B", "C"].filter(x => x !== o.bigV).map(x => ({ A, B, C })[x]);
          const pr = sub(a5, 0, 0.5);
          if (o.kindT === "right"){ rightAngle(g, others[0], V, others[1], { color: "key", width: 2.4, size: 15, opacity: pr });
            seg(g, others[0], others[1], { color: "key", width: 3.4, progress: ease(sub(a5, 0.2, 0.6)) }); }
          else angleMark(g, others[0], V, others[1], { r: 26, color: "key", fill: "keyS", progress: pr });
          if (s === 5) pulse(g, O, sub(a5, 0.4, 1), "key", 9);
          ["acute", "right", "obtuse"].forEach((kd, i) => { const cur = kd === o.kindT;
            line(6 + i, (cur ? "▶ " : "　") + KIND[kd].slice(0, 2) + "：" + POS[kd].replace("三角形", ""), sub(a5, 0.3 + i * 0.15, 0.6 + i * 0.15),
              { fill: cur ? "key" : "aux", weight: cur ? 600 : 400 }); });
        } else {
          seg(g, I, A, { color: "main", progress: ease(sub(a5, 0, 0.3)) });
          line(6, "`S` = ½`r`(`a` + `b` + `c`)", sub(a5, 0.3, 0.6));
          line(7, "∴ `r` = 2`S` ÷ (`a` + `b` + `c`)", sub(a5, 0.45, 0.75), { fill: "key", weight: 600 });
          line(8, `\`S\` ≈ ${num(o.area)}，周长 ≈ ${num(o.per)}`, sub(a5, 0.6, 0.9));
          line(9, `\`r\` ≈ ${num(o.rin)}`, sub(a5, 0.7, 1), { fill: "key", weight: 600 });
        }
      }

      // 第 3 步：交点（最后画，压在线上）
      if (a2 > 0){
        if (s === 2) pulse(g, Ctr, a2, "key", 9);
        dot(g, Ctr, { r: 5, color: "key", opacity: a2 });
        labelPt(g, Ctr, ci ? "`O`" : "`I`", { dir: o.cDir, dist: 18, fill: "key", weight: 600, opacity: a2 });
        line(3, ci ? "交点 `O` 是外心" : "交点 `I` 是内心", sub(a2, 0.4, 1), { fill: "key" });
      }
      [A, B, C].forEach(p => dot(g, p, { r: 4, opacity: a0 }));
    }
  };
})());
