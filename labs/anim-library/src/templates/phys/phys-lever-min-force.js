/* 杠杆最小力作图：作用点取离支点最远的点，连支点得最长力臂，过该点作垂线定方向 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, vis, sub, num, geo, seg, dot, arc, rightAngle, labelPt, pulse, fitPoints, freeDir } = JY;
  const rad = geo.rad, BOX = [80, 84, 880, 496];
  /* 三种杠杆（世界坐标，y 向上，支点 O 在原点）：path 是杠杆的折线，res 是阻力一侧的端点，trial 是“试一试”的作用点 P */
  const t20 = rad(20), U = [Math.cos(t20), Math.sin(t20)];
  const SHAPES = {
    straight: { name: "直杠杆", path: [geo.mul(U, -1), [0, 0], geo.mul(U, 2.2)], res: geo.mul(U, -1), trial: geo.mul(U, 1.1) },
    L: { name: "L 形杠杆", path: [[-1, 0], [0, 0], [1.6, 0], [1.6, 1.2]], res: [-1, 0], trial: [0.8, 0] },
    bent: { name: "弯杠杆", path: [[-1.1, -0.35], [0, 0], [1.3, 0.35], [2.1, 1.3]], res: [-1.1, -0.35], trial: [1.3, 0.35] } };
  const perpCW = v => [v[1], -v[0]], perpCCW = v => [-v[1], v[0]];
  function dirWord(v){   // v 是数学坐标（y 向上）里的方向
    const a = (Math.atan2(v[1], v[0]) * 180 / Math.PI + 360) % 360, near = (x, y) => Math.abs(((x - y + 540) % 360) - 180) < 8;
    if (near(a, 0)) return "水平向右"; if (near(a, 90)) return "竖直向上"; if (near(a, 180)) return "水平向左"; if (near(a, 270)) return "竖直向下";
    return a < 90 ? "斜向右上" : a < 180 ? "斜向左上" : a < 270 ? "斜向左下" : "斜向右下";
  }
  function build(P){
    const sh = SHAPES[P.shape], O = [0, 0], B = geo.mul(sh.res, P.pos);
    // 最远点：折线上离 O 最远的点一定是某个顶点
    let A = null, best = -1; sh.path.forEach(p => { const d = geo.len(p); if (d > best + 1e-9){ best = d; A = p; } });
    const l2 = Math.abs(B[0]), OA = best, Pt = sh.trial, OP = geo.len(Pt);
    const ccw2 = -B[0] > 0;                                   // F₂ 竖直向下作用在 B：B 在 O 左侧时使杠杆逆时针转
    const rot = ccw2 ? perpCW : perpCCW;                      // 动力要反着转
    const nA = geo.unit(rot(A)), nP = geo.unit(rot(Pt));
    const F2L = 1.1, F1L = F2L * l2 / OA, FPL = F2L * l2 / OP; // 箭头长度与力成正比
    const m = { O, B, A, Pt, B2: [B[0], B[1] - F2L], A2: geo.add(A, geo.mul(nA, F1L)), P2: geo.add(Pt, geo.mul(nP, FPL)), H2: [B[0], 0],
      Lp: geo.add(A, geo.mul(nA, -0.5)), Lq: geo.add(A, geo.mul(nA, Math.max(F1L, 0) + 0.45)) };
    const aA = Math.atan2(A[1], A[0]);                         // 弧（数学坐标里取几个点用于缩放）
    const arcPts = [-1, -0.5, 0, 0.5, 1].map(t => [OA * Math.cos(aA + t * rad(22)), OA * Math.sin(aA + t * rad(22))]);
    const fit = fitPoints([...sh.path, m.B2, m.A2, m.P2, m.Lp, m.Lq, [B[0], 0.1], [-0.18, -0.3], [0.18, -0.3], ...arcPts], BOX, { maxU: 210 });
    const s = {}; for (const k in m) s[k] = fit.P(m[k]);
    s.path = sh.path.map(fit.P);
    s.aDeg = -aA * 180 / Math.PI;                            // 屏幕角
    return { ...s, u: fit.u, OA, OP, l2, ccw2, nA, name: sh.name, ratio: l2 / OA };
  }

  return {
    id: "phys-lever-min-force", subject: "物理", module: "简单机械", title: "最小力作图",
    desc: "给出杠杆形状（直杠杆 / L 形 / 弯杠杆）和阻力作用点位置，演示杠杆最小动力的作图：找离支点最远的点，连接支点得最长动力臂，过该点作垂线，按使杠杆平衡确定方向。做“画出最小动力”的作图题时用。",
    kps: ["杠杆最小动力的作图", "杠杆的平衡条件", "力臂的画法", "动力臂越长越省力"],
    params: [
      { key: "shape", label: "杠杆形状", values: ["straight", "L", "bent"], names: ["直杠杆（撬棒）", "L 形杠杆", "弯杠杆"] },
      { key: "pos", label: "阻力作用点 B 的位置（OB 占支点左侧杠杆的比例，1 为端点）", min: 0.5, max: 1, step: 0.05 } ],
    presets: [
      { name: "撬棒（直杠杆）", p: { shape: "straight", pos: 1 } },
      { name: "直杠杆，阻力靠近支点", p: { shape: "straight", pos: 0.5 } },
      { name: "L 形杠杆", p: { shape: "L", pos: 1 } },
      { name: "L 形杠杆，阻力在中间", p: { shape: "L", pos: 0.6 } },
      { name: "弯杠杆", p: { shape: "bent", pos: 0.8 } } ],
    stepNames: ["杠杆与阻力", "越长越省力", "找最远的点", "最长动力臂", "定动力方向", "最小的力"],
    caption(P, s){
      const d = build(P), F1 = "<i>F</i><sub>1</sub>", F2 = "<i>F</i><sub>2</sub>", l1 = "<i>l</i><sub>1</sub>", l2 = "<i>l</i><sub>2</sub>";
      switch (s){
        case 0: return `${d.name}绕支点 <i>O</i> 转动，阻力 ${F2} 作用在 <i>B</i> 点、竖直向下。要在杠杆上加一个<b>最小的动力</b>使它平衡，力该画在哪、朝哪？`;
        case 1: return `由 ${F1}${l1} = ${F2}${l2}，${F2} 和 ${l2} 一定时，<b>动力臂越长，动力越小</b>。在 <i>P</i> 点垂直杠杆用力，动力臂只有 <i>OP</i>，需要的力 <i>F</i>′ 较大。`;
        case 2: return `以 <i>O</i> 为圆心画弧：杠杆上<b>离支点最远的点是 <i>A</i></b>，其余各点都在弧内。动力就作用在 <i>A</i> 点。`;
        case 3: return `连接 <i>OA</i>。以 <i>OA</i> 为动力臂，就是<b>最长的动力臂 ${l1}</b>。`;
        case 4: return `过 <i>A</i> 作 <i>OA</i> 的<b>垂线</b>，动力沿这条线。阻力使杠杆${d.ccw2 ? "逆" : "顺"}时针转，动力要使它${d.ccw2 ? "顺" : "逆"}时针转，所以动力<b>${dirWord(d.nA)}</b>。`;
        default: return `${F1} 就是<b>最小的动力</b>：${F1} = ${F2}${l2}/${l1} ≈ ${num(d.ratio)}${F2}，比 <i>F</i>′ 小。口诀：<b>找最远点、连支点、作垂线</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), { O, B, A, Pt, B2, A2, P2, H2, Lp, Lq, path } = d;
      T(g, 24, 38, "杠杆的最小动力", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const U = d.u;

      // 第 3 步：以 O 为圆心的弧（灰色虚线）
      if (a2 > 0){ const R = geo.dist(O, A); arc(g, O, R, d.aDeg - 22, d.aDeg - 22 + 44 * ease(sub(a2, 0, 0.7)), { color: "aux", width: 2.2, dash: "7 6", opacity: 1 - 0.85 * a4 });
        if (sub(a2, 0, 0.5) > 0) seg(g, O, A, { color: "aux", width: 1.6, dash: "4 5", opacity: (1 - a3) * sub(a2, 0, 0.4) }); }
      // 第 5 步：过 A 的垂线
      if (a4 > 0){ seg(g, A, Lp, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a4, 0, 0.5)) }); seg(g, A, Lq, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a4, 0, 0.5)) }); }
      // 第 2 步：阻力的作用线延长、阻力臂
      if (a1 > 0 && geo.dist(H2, B) > 2) seg(g, B, [B[0], H2[1] - 18], { color: "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0, 0.3)) });

      // 杠杆
      const bar = S(g, "g", { opacity: a0 }), pts = path.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
      S(bar, "polyline", { points: pts, fill: "none", stroke: "ink", "stroke-width": 12, "stroke-linejoin": "round", "stroke-linecap": "round" });
      S(bar, "polyline", { points: pts, fill: "none", stroke: "obj", "stroke-width": 7, "stroke-linejoin": "round", "stroke-linecap": "round" });
      const fy = O[1] + 4;
      S(bar, "polygon", { points: `${O[0]},${fy} ${O[0] - 17},${fy + 32} ${O[0] + 17},${fy + 32}`, fill: "soft", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
      S(bar, "line", { x1: O[0] - 30, y1: fy + 33, x2: O[0] + 30, y2: fy + 33, stroke: "ink", "stroke-width": 2.4 });

      // 第 2 步：试一试——P 点垂直杠杆的力 F′，动力臂 OP
      if (a1 > 0){
        seg(g, O, Pt, { color: "alt", width: 9, opacity: 0.4 * sub(a1, 0.3, 0.6) });
        const t = easeOut(sub(a1, 0.5, 1)); if (t > 0) arrow(g, Pt[0], Pt[1], Pt[0] + (P2[0] - Pt[0]) * t, Pt[1] + (P2[1] - Pt[1]) * t, "alt", 3.6);
        rightAngle(g, O, Pt, P2, { color: "alt", size: 11, opacity: sub(a1, 0.7, 1) });
        const u = geo.unit(geo.sub(P2, Pt)), n = [-u[1], u[0]], sg = geo.dot(n, geo.sub(Pt, O)) > 0 ? 1 : -1, L = geo.add(P2, geo.add(geo.mul(u, 6), geo.mul(n, 20 * sg)));
        T(g, L[0], L[1] + 7, "`F`′", { size: 21, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a1, 0.8, 1) });
        // 阻力臂 l₂（从 O 到阻力作用线的垂线段）
        const ga = sub(a1, 0, 0.4);
        seg(g, O, H2, { color: "key", width: 3.2, progress: ease(ga) });
        if (geo.dist(H2, B) > 2) rightAngle(g, O, H2, B, { color: "key", size: 11, opacity: ga });
        T(g, (O[0] + H2[0]) / 2, H2[1] - 12, "`l`_{2}", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: ga });
        T(g, 480, 556, "`F`_{2}`l`_{2} 一定：动力臂越长，动力越小", { size: 25, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a1, 0.6, 1) * (1 - a5) });
      }
      // 阻力 F₂
      if (a0 > 0){ const t = easeOut(sub(a0, 0.5, 1)); if (t > 0) arrow(g, B[0], B[1], B[0], B[1] + (B2[1] - B[1]) * t, "key", 4);
        T(g, B2[0] - 22, B2[1] + 2, "`F`_{2}", { size: 22, anchor: "middle", fill: "key", weight: 600, opacity: sub(a0, 0.8, 1) }); }

      // 第 3 步：最远点 A
      if (a2 > 0 && s === 2) pulse(g, A, sub(a2, 0.6, 1), "key", 8);
      // 第 4 步：OA = 最长的动力臂 l₁
      if (a3 > 0){
        seg(g, O, A, { color: "main", width: 3.4, progress: ease(sub(a3, 0, 0.6)) });
        // 标注放在 OA 的另一侧：避开杠杆折线和 F₁ 箭头
        const u = geo.unit(geo.sub(A, O)), v = [u[1], -u[0]], M = geo.lerp(O, A, 0.72);
        const side = [...path, A2].reduce((acc, p) => acc + geo.dot(v, geo.sub(p, M)), 0) > 0 ? -1 : 1;
        const L = geo.add(M, geo.mul(v, 20 * side));
        T(g, L[0], L[1] + 7, "`l`_{1}", { size: 21, anchor: "middle", fill: "main", weight: 600, opacity: sub(a3, 0.5, 1) });
      }
      // 第 5 步：垂足直角
      if (a4 > 0) rightAngle(g, O, A, Lq, { color: "main", size: 13, opacity: sub(a4, 0.4, 0.8) });
      // 第 6 步：最小的力 F₁
      if (a5 > 0){
        const t = easeOut(sub(a5, 0, 0.6)); if (t > 0) arrow(g, A[0], A[1], A[0] + (A2[0] - A[0]) * t, A[1] + (A2[1] - A[1]) * t, "main", 4.2);
        const u = geo.unit(geo.sub(A2, A)), n = [-u[1], u[0]], sg = geo.dot(n, geo.sub(A, O)) > 0 ? 1 : -1, L = geo.add(A2, geo.add(geo.mul(u, 4), geo.mul(n, 24 * sg)));
        T(g, L[0], L[1] + 7, "`F`_{1}", { size: 22, anchor: "middle", fill: "main", weight: 600, opacity: sub(a5, 0.5, 1) });
        T(g, 480, 556, "`F`_{1} 最小：作用点离支点最远，方向垂直于 `OA`", { size: 25, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a5, 0.5, 1) });
      }

      // 点
      dot(g, O, { r: 5 * easeOut(a0) });
      labelPt(g, O, "`O`", { dir: freeDir(O, [path[0], path[2], [O[0] - 17, fy + 32], [O[0] + 17, fy + 32], H2, A]), dist: 22, size: 21, opacity: sub(a0, 0.3, 0.8) });
      dot(g, B, { r: 4.5, opacity: a0 });
      labelPt(g, B, "`B`", { dir: freeDir(B, [O, B2, path[0], [B[0], H2[1] - 30], [(O[0] + H2[0]) / 2, H2[1] - 14]].filter(p => geo.dist(p, B) > 2)), dist: 20, opacity: sub(a0, 0.4, 0.9) });
      if (a1 > 0){ dot(g, Pt, { r: 4.5, color: "alt", opacity: sub(a1, 0.3, 0.6) });
        labelPt(g, Pt, "`P`", { dir: freeDir(Pt, [O, P2, ...path.filter(p => geo.dist(p, Pt) > 3)]), dist: 20, fill: "alt", opacity: sub(a1, 0.3, 0.6) }); }
      if (a2 > 0){ dot(g, A, { r: 5, color: "key", opacity: sub(a2, 0.5, 0.8) });
        const others = [O, ...path.filter(p => geo.dist(p, A) > 3), Lp, Lq];
        labelPt(g, A, "`A`", { dir: freeDir(A, others), dist: 21, fill: s === 2 ? "key" : "ink", opacity: sub(a2, 0.5, 0.8) }); }
    }
  };
})());
