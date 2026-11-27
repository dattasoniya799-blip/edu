/* 角平分线的性质与判定 */
JY.register((() => {
  const { T, vis, sub, ease, easeOut, num, geo, seg, poly, dot, angleMark, rightAngle, tick, labelPt, pulse, fitPoints } = JY;

  /* 点 p 处已有若干条线（指向 targets），挑一个离这些线都最远的方向写名字 */
  function freeDir(p, targets, pref){
    const as = targets.map(q => Math.atan2(q[1] - p[1], q[0] - p[0]));
    let best = [0, -1], bv = -1;
    for (let i = 0; i < 24; i++){ const a = i * Math.PI / 12; let m = Math.PI;
      as.forEach(b => { let d = Math.abs(a - b) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; m = Math.min(m, d); });
      const v = m + (pref ? 0.15 * (Math.cos(a) * pref[0] + Math.sin(a) * pref[1]) : 0);
      if (v > bv + 1e-9){ bv = v; best = [Math.cos(a), Math.sin(a)]; } }
    return best;
  }
  const rayLen = P => P.op + 3.2;              // 射线长随 OP 变，P 移动后也留在射线上
  /* 第 6 步里 P 在平分线上来回移动：先往一个方向走，再回到原处 */
  const opAt = (P, s, k) => s === 5 ? P.op + 2 * Math.sin(Math.PI * ease(k)) : P.op;
  function build(P){
    const r = geo.rad, half = P.angle / 2;
    const dirA = [1, 0], dirB = [Math.cos(r(P.angle)), Math.sin(r(P.angle))], dirC = [Math.cos(r(half)), Math.sin(r(half))];
    const m = { O: [0, 0], A: geo.mul(dirA, rayLen(P)), B: geo.mul(dirB, rayLen(P)), C: geo.mul(dirC, rayLen(P)) };
    const f = fitPoints([m.O, m.A, m.B, m.C], [90, 92, 870, 470], { maxU: 140 });
    const at = op => { const Pm = geo.mul(dirC, op), Dm = [op * Math.cos(r(half)), 0], Em = geo.mul(dirB, op * Math.cos(r(half)));
      return { P: f.P(Pm), D: f.P(Dm), E: f.P(Em), pd: op * Math.sin(r(half)) }; };
    return { half, O: f.P(m.O), A: f.P(m.A), B: f.P(m.B), C: f.P(m.C), at, u: f.u };
  }
  const len = v => { const a = Math.round(v * 100) / 100; return (Math.abs(v - a) < 1e-9 ? "= " : "≈ ") + num(a) + " cm"; };
  const lenH = v => len(v).replace("≈", "≈");

  return {
    id: "math-tri-bisector", subject: "数学", module: "三角形", title: "角平分线的性质与判定",
    desc: "给出角的大小和点 P 到顶点的距离，在角平分线上取点 P，作 PD、PE 垂直于角的两边，用 AAS 证全等得 PD = PE，再让 P 移动验证，最后讲逆定理（到角两边距离相等的点在角平分线上）。",
    kps: ["角平分线的性质", "角平分线的判定", "点到直线的距离", "全等三角形的判定（AAS、HL）"],
    params: [
      { key: "angle", label: "∠AOB", min: 40, max: 140, step: 5, unit: "°" },
      { key: "op", label: "OP 的长", min: 2, max: 6, step: 0.5, unit: "cm" } ],
    presets: [
      { name: "∠AOB = 60°", p: { angle: 60, op: 4 } },
      { name: "直角", p: { angle: 90, op: 4 } },
      { name: "锐角较小", p: { angle: 40, op: 5 } },
      { name: "钝角", p: { angle: 120, op: 3 } },
      { name: "大钝角、P 离顶点远", p: { angle: 140, op: 6 } } ],
    stepNames: ["角平分线", "取点 P", "作垂线段", "证明全等", "PD = PE", "移动点 P", "逆定理"],
    dur: [1500, 1000, 1500, 1800, 1300, 2600, 2000],
    caption(P, s){
      const h = P.angle / 2, pd = P.op * Math.sin(geo.rad(h));
      switch (s){
        case 0: return `∠<i>AOB</i> = ${num(P.angle)}°，射线 <i>OC</i> 是它的平分线，所以 ∠1 = ∠2 = ${num(h)}°。`;
        case 1: return `在平分线 <i>OC</i> 上任取一点 <i>P</i>，<i>OP</i> = ${num(P.op)} cm。`;
        case 2: return `过 <i>P</i> 作 <i>PD</i> ⊥ <i>OA</i> 于 <i>D</i>，<i>PE</i> ⊥ <i>OB</i> 于 <i>E</i>。<i>PD</i>、<i>PE</i> 就是点 <i>P</i> 到角两边的距离。`;
        case 3: return `在 △<i>PDO</i> 和 △<i>PEO</i> 中，∠<i>PDO</i> = ∠<i>PEO</i> = 90°，∠1 = ∠2，<i>OP</i> = <i>OP</i>，所以 <b>△<i>PDO</i> ≌ △<i>PEO</i>（AAS）</b>。`;
        case 4: return `全等三角形的对应边相等：<b><i>PD</i> = <i>PE</i></b>（${lenH(pd)}）。<b>角平分线上的点到角两边的距离相等</b>。`;
        case 5: return `让点 <i>P</i> 在 <i>OC</i> 上移动，<i>PD</i>、<i>PE</i> 的长跟着变，但两者<b>始终相等</b>。`;
        default: return `反过来，若 <i>PD</i> = <i>PE</i>，由 HL 得 Rt△<i>PDO</i> ≌ Rt△<i>PEO</i>，∠1 = ∠2：<b>角的内部到角两边距离相等的点在角的平分线上</b>。`;
      }
    },
    draw(g, P, s, k){
      const D0 = build(P), { O, A, B, C, half } = D0, cur = D0.at(opAt(P, s, k)), { P: Pp, D, E } = cur;
      T(g, 24, 38, "角平分线的性质与判定", { size: 27, fill: "main", weight: 600, halo: false });

      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a6 = vis(s, k, 6);
      // 第 4 步：两个直角三角形的底色（先画，压在线下面）
      if (a3 > 0){
        const fo = s === 3 ? 1 : 0.6;
        poly(g, [Pp, D, O], { stroke: "none", fill: "okS", opacity: sub(a3, 0, 0.45) * fo });
        poly(g, [Pp, E, O], { stroke: "none", fill: "altS", opacity: sub(a3, 0.3, 0.75) * fo });
      }
      // 第 1 步：角的两边和平分线
      seg(g, O, A, { progress: ease(sub(a0, 0, 0.35)) });
      seg(g, O, B, { progress: ease(sub(a0, 0, 0.35)) });
      const bis = 1 - 0.75 * a6;
      seg(g, O, C, { color: "main", width: 3, progress: ease(sub(a0, 0.35, 0.7)), opacity: bis, dash: a6 > 0 ? "9 7" : null });
      const rr = half < 25 ? 62 : half < 40 ? 48 : 38;
      const angCol = a6 > 0.5 ? "ok" : "key";
      angleMark(g, A, O, C, { r: rr, color: angCol, fill: angCol + "S", label: "1", labelR: rr + 15, progress: sub(a0, 0.6, 0.85) });
      angleMark(g, C, O, B, { r: rr + 6, color: angCol, fill: angCol + "S", label: "2", labelR: rr + 21, progress: sub(a0, 0.75, 1) });
      const lo = sub(a0, 0.2, 0.6);
      labelPt(g, O, "`O`", { dir: freeDir(O, [A, B, C]), dist: 20, opacity: lo });
      labelPt(g, A, "`A`", { dir: geo.unit(geo.sub(A, O)), dist: 18, opacity: lo });
      labelPt(g, B, "`B`", { dir: geo.unit(geo.sub(B, O)), dist: 18, opacity: lo });
      labelPt(g, C, "`C`", { dir: geo.unit(geo.sub(C, O)), dist: 18, fill: "main", opacity: lo * bis });

      // 第 3 步：垂线段 PD、PE
      if (a2 > 0){
        seg(g, Pp, D, { color: "key", width: 3, progress: ease(sub(a2, 0, 0.45)) });
        seg(g, Pp, E, { color: "key", width: 3, progress: ease(sub(a2, 0.3, 0.75)) });
        rightAngle(g, O, D, Pp, { opacity: sub(a2, 0.45, 0.7) });
        rightAngle(g, O, E, Pp, { opacity: sub(a2, 0.7, 0.95) });
        labelPt(g, D, "`D`", { dir: geo.unit(geo.sub(D, Pp)), dist: 20, opacity: sub(a2, 0.3, 0.6) });
        labelPt(g, E, "`E`", { dir: geo.unit(geo.sub(E, Pp)), dist: 20, opacity: sub(a2, 0.6, 0.9) });
        [D, E].forEach((q, i) => dot(g, q, { r: 4, opacity: sub(a2, 0.3 * i + 0.3, 0.3 * i + 0.5) }));
      }
      // 第 6 步：P 走过的位置留下痕迹（灰色），每处的两条垂线段也相等
      const a5 = vis(s, k, 5);
      if (a5 > 0){
        const delta = 2, ek = s === 5 ? ease(k) : 1;
        [0.5, 1].forEach(fr => { const o = Math.min(1, Math.max(0, (ek - Math.asin(fr) / Math.PI) * 12)) * (s > 5 ? 0.7 : 1); if (o <= 0) return;
          const q = D0.at(P.op + delta * fr);
          seg(g, q.P, q.D, { color: "aux", width: 2.2, dash: "6 5", opacity: o });
          seg(g, q.P, q.E, { color: "aux", width: 2.2, dash: "6 5", opacity: o });
          rightAngle(g, O, q.D, q.P, { color: "aux", opacity: o, size: 10 });
          rightAngle(g, O, q.E, q.P, { color: "aux", opacity: o, size: 10 });
          tick(g, q.P, q.D, 2, { color: "aux", opacity: o }); tick(g, q.P, q.E, 2, { color: "aux", opacity: o });
          dot(g, q.P, { r: 4.5, hollow: true, color: "aux", opacity: o }); });
      }
      // 第 5 步起：等长标记
      if (a4 > 0){ tick(g, Pp, D, 2, { color: "key", opacity: a4, width: 2.2 }); tick(g, Pp, E, 2, { color: "key", opacity: a4, width: 2.2 }); }
      // 第 7 步：OP 平分 ∠AOB（用绿色重画射线 OP）
      if (a6 > 0){
        seg(g, O, geo.lerp(O, Pp, 1.25), { color: "ok", width: 3.2, progress: ease(sub(a6, 0.2, 0.7)) });
      }
      // 第 2 步：点 P
      if (a1 > 0){
        if (s === 1) pulse(g, Pp, a1, "main", 8);
        dot(g, Pp, { r: 5.5 * easeOut(a1), color: "main" });
        labelPt(g, Pp, "`P`", { dir: freeDir(Pp, a2 > 0 ? [O, C, D, E] : [O, C], [0, -1]), dist: 21, fill: "main", weight: 600, opacity: a1 });
      }
      dot(g, O, { r: 4, opacity: a0 });

      // 舞台下方的式子：同一位置，后一步的让前一步淡出
      const lines = [
        [a3 * (1 - a4), `△\`PDO\` ≌ △\`PEO\`（AAS）`, "ok"],
        [a4 * (1 - a6), `\`PD\` = \`PE\` ${len(cur.pd)}`, "key"],
        [a6, "`PD` = `PE`  ⇒  点 `P` 在 ∠`AOB` 的平分线上", "ok"] ];
      lines.forEach(([o, t, c]) => { if (o > 0.01) T(g, 480, 552, t, { size: 27, anchor: "middle", fill: c, weight: 600, opacity: o }); });
    }
  };
})());
