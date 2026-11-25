/* 切线长定理：圆外一点引两条切线，切线长相等，OP 平分两切线夹角，OP 垂直平分 AB */
JY.register((() => {
  const { T, vis, sub, ease, num, geo, seg, poly, dot, circle, angleMark, rightAngle, tick, labelPt, labelSeg, pulse } = JY;

  /* 长度写法：能开尽就写数，否则写 ≈ 两位小数 */
  const lenStr = v => { const q = Math.sqrt(v), r = Math.round(q * 100) / 100; return Math.abs(r * r - v) < 1e-9 ? num(r) : "≈ " + num(q); };
  const isExact = v => { const q = Math.sqrt(v), r = Math.round(q * 100) / 100; return Math.abs(r * r - v) < 1e-9; };
  /* labelSeg 的 side：让标注背离参考点 */
  const sideAway = (a, b, ref) => { const m = geo.mid(a, b), u = geo.unit(geo.sub(b, a)), v = [u[1], -u[0]]; return geo.dot(v, geo.sub(ref, m)) > 0 ? -1 : 1; };

  function build(P){
    const r = P.r, d = P.d, t = r * r / d, h = Math.sqrt(r * r - t * t);
    const u = Math.min(780 / (r + d), 200 / r), cy = 290;
    const ox = 480 - (r + d) * u / 2 + r * u;
    const M = (x, y) => [ox + x * u, cy - y * u];
    const O = M(0, 0), Pp = M(d, 0), A = M(t, h), B = M(t, -h), C = M(t, 0);
    const pa2 = d * d - r * r, angP = geo.deg(Math.asin(r / d));
    const ext = q => geo.add(q, geo.mul(geo.unit(geo.sub(q, Pp)), 55));   // 切线越过切点再延长一点
    const ar = angP < 22 ? 78 : angP < 35 ? 56 : 44, L = d * u;
    // OP 长度标在哪：O 与 C 之间，或圆与 P 处角弧之间，取空得多的一段的中点
    const I1 = [14, t * u - 16], I2 = [r * u + 16, L - ar - 26], I = I1[1] - I1[0] > I2[1] - I2[0] ? I1 : I2;
    return { r, d, u, R: r * u, O, P: Pp, A, B, C, pa2, angP, ar, tOP: (I[0] + I[1]) / 2 / L, A2: ext(A), B2: ext(B) };
  }

  return {
    id: "math-circle-tangent-length", subject: "数学", module: "圆", title: "切线长定理",
    desc: "给出圆的半径和圆外一点 P 到圆心的距离，按真实位置作出两条切线 PA、PB，用 HL 证全等，得出切线长相等、OP 平分 ∠APB、OP 垂直平分 AB。讲切线长定理或题目要一张“圆外一点引两切线”的图时用。",
    kps: ["切线长定理", "切线的性质（切线垂直于过切点的半径）", "直角三角形全等的判定（HL）", "勾股定理求切线长", "线段垂直平分线的判定"],
    params: [
      { key: "r", label: "半径 r", min: 1, max: 5, step: 0.5 },
      { key: "d", label: "OP（P 到圆心距离）", min: 2, max: 12, step: 0.5 } ],
    presets: [
      { name: "r = 3，OP = 5", p: { r: 3, d: 5 } },
      { name: "点 P 离圆较远", p: { r: 2, d: 6 } },
      { name: "点 P 离圆较近", p: { r: 4, d: 5 } },
      { name: "两切线夹角 60°（OP = 2r）", p: { r: 2, d: 4 } },
      { name: "r = 2.5，OP = 6.5", p: { r: 2.5, d: 6.5 } },
      { name: "填错的例子（P 在圆内）", p: { r: 4, d: 3 }, bad: true } ],
    validate(P){
      if (P.d <= P.r) return `OP = ${num(P.d)} 不大于半径 ${num(P.r)}，点 P 不在圆外，作不出切线。请让 OP 大于半径。`;
      if (P.d < 1.2 * P.r) return `OP = ${num(P.d)} 只比半径 ${num(P.r)} 大一点，切线太短看不清。请让 OP 至少是半径的 1.2 倍（≥ ${num(1.2 * P.r)}）。`;
      if (P.d > 6 * P.r) return `OP = ${num(P.d)} 超过半径 ${num(P.r)} 的 6 倍，圆画出来太小。请让 OP 不超过 ${num(6 * P.r)}。`;
      return null;
    },
    stepNames: ["圆外一点 P", "两条切线", "连接 OA、OB", "HL 证全等", "PA = PB", "垂直平分 AB"],
    caption(P, s){
      const b = build(P), r = num(P.r), d = num(P.d), pa = lenStr(b.pa2);
      switch (s){
        case 0: return `⊙<i>O</i> 的半径为 ${r}，圆外一点 <i>P</i> 到圆心的距离 <i>OP</i> = ${d}。过点 <i>P</i> 能作圆的几条切线？`;
        case 1: return `过点 <i>P</i> 能作⊙<i>O</i> 的<b>两条</b>切线，切点为 <i>A</i>、<i>B</i>。线段 <i>PA</i>、<i>PB</i> 的长叫做点 <i>P</i> 到⊙<i>O</i> 的<b>切线长</b>。`;
        case 2: return `连接 <i>OA</i>、<i>OB</i>、<i>OP</i>。切线垂直于过切点的半径，所以 <i>OA</i> ⊥ <i>PA</i>，<i>OB</i> ⊥ <i>PB</i>。`;
        case 3: return `在 Rt△<i>PAO</i> 和 Rt△<i>PBO</i> 中，<i>OA</i> = <i>OB</i>（半径），<i>OP</i> = <i>OP</i>（公共边），∴ <b>Rt△<i>PAO</i> ≌ Rt△<i>PBO</i>（HL）</b>。`;
        case 4: return `∴ <b><i>PA</i> = <i>PB</i></b>，<b>∠<i>APO</i> = ∠<i>BPO</i></b>。由勾股定理，<i>PA</i> = √(<i>OP</i><sup>2</sup> − <i>OA</i><sup>2</sup>) ${isExact(b.pa2) ? "= " : ""}${pa}。`;
        default: return `连接 <i>AB</i> 交 <i>OP</i> 于 <i>C</i>。<i>PA</i> = <i>PB</i>，<i>OA</i> = <i>OB</i>，点 <i>P</i>、<i>O</i> 都在 <i>AB</i> 的垂直平分线上，∴ <b><i>OP</i> 垂直平分 <i>AB</i></b>。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { O, A, B, C, R } = b, Pp = b.P;
      T(g, 24, 38, "切线长定理", { size: 27, fill: "main", weight: 600, halo: false });
      const pa = lenStr(b.pa2);
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const bottom = (txt, op, fill) => { if (op > 0.01) T(g, 480, 552, txt, { size: 25, anchor: "middle", fill, weight: 600, opacity: op }); };

      // 第 4 步：两个全等的直角三角形（底色，放最下面）
      if (a3 > 0){
        poly(g, [Pp, A, O], { stroke: "none", fill: "mainS", opacity: ease(sub(a3, 0, 0.5)) });
        poly(g, [Pp, B, O], { stroke: "none", fill: "okS", opacity: ease(sub(a3, 0.3, 0.8)) });
      }
      // 第 1 步：圆和圆外一点
      circle(g, O, R, { progress: ease(sub(a0, 0, 0.6)), start: -90 });
      // 第 2 步：两条切线
      if (a1 > 0){
        seg(g, Pp, b.A2, { progress: ease(sub(a1, 0, 0.6)) });
        seg(g, Pp, b.B2, { progress: ease(sub(a1, 0.3, 0.9)) });
        labelPt(g, A, "`A`", { away: O, dist: 20, opacity: sub(a1, 0.5, 0.8) });
        labelPt(g, B, "`B`", { away: O, dist: 20, opacity: sub(a1, 0.8, 1) });
      }
      // 第 3 步：连半径和 OP
      if (a2 > 0){
        seg(g, O, A, { color: "main", progress: ease(sub(a2, 0, 0.4)) });
        seg(g, O, B, { color: "main", progress: ease(sub(a2, 0.15, 0.55)) });
        seg(g, O, Pp, { color: "main", progress: ease(sub(a2, 0.3, 0.7)) });
        const ra = sub(a2, 0.6, 1);
        if (ra > 0){ rightAngle(g, O, A, Pp, { opacity: ra }); rightAngle(g, O, B, Pp, { opacity: ra }); }
        labelSeg(g, O, Pp, num(P.d), { t: b.tOP, side: 1, dist: 15, fill: "main", opacity: sub(a2, 0.6, 1) });
      }
      // 第 4 步：OA = OB
      if (a3 > 0){
        const tk = sub(a3, 0.5, 0.9);
        if (tk > 0){ tick(g, O, A, 1, { color: "ok", opacity: tk }); tick(g, O, B, 1, { color: "ok", opacity: tk }); }
      }
      // 第 5 步：PA = PB，∠APO = ∠BPO
      if (a4 > 0){
        const ar = b.ar;
        angleMark(g, A, Pp, O, { r: ar, color: "key", progress: ease(sub(a4, 0, 0.5)) });
        angleMark(g, O, Pp, B, { r: ar, color: "key", progress: ease(sub(a4, 0, 0.5)) });
        const tk = sub(a4, 0.4, 0.8);
        if (tk > 0){ tick(g, Pp, A, 2, { color: "key", opacity: tk }); tick(g, Pp, B, 2, { color: "key", opacity: tk }); }
        labelSeg(g, Pp, A, pa, { side: sideAway(Pp, A, O), dist: 25, fill: "key", weight: 600, opacity: sub(a4, 0.5, 1) });
        labelSeg(g, Pp, B, pa, { side: sideAway(Pp, B, O), dist: 25, fill: "key", weight: 600, opacity: sub(a4, 0.5, 1) });
      }
      // 第 6 步：AB 与 OP 垂直，AC = BC
      if (a5 > 0){
        seg(g, A, B, { color: "alt", progress: ease(sub(a5, 0, 0.5)) });
        const ra = sub(a5, 0.5, 0.9);
        if (ra > 0){ rightAngle(g, Pp, C, A, { color: "alt", opacity: ra }); tick(g, A, C, 3, { color: "alt", opacity: ra }); tick(g, C, B, 3, { color: "alt", opacity: ra }); }
        labelPt(g, C, "`C`", { dir: [1, 1], dist: 19, opacity: sub(a5, 0.4, 0.8) });
        dot(g, C, { r: 4, opacity: sub(a5, 0.4, 0.8) });
      }

      // 底部结论
      bottom(`⊙\`O\` 的半径为 ${num(P.r)}，\`OP\` = ${num(P.d)}`, sub(a0, 0.5, 1) * (1 - a1), "ink");
      bottom("\`PA\`、\`PB\` 的长叫做切线长", sub(a1, 0.6, 1) * (1 - a2), "ink");
      bottom("\`OA\` ⊥ \`PA\`，\`OB\` ⊥ \`PB\`", sub(a2, 0.6, 1) * (1 - a3), "main");
      bottom("Rt△\`PAO\` ≌ Rt△\`PBO\`（HL）", sub(a3, 0.6, 1) * (1 - a4), "ok");
      bottom(`\`PA\` = \`PB\` ${pa.startsWith("≈") ? "" : "= "}${pa}，∠\`APO\` = ∠\`BPO\``, sub(a4, 0.6, 1) * (1 - a5), "key");
      bottom("\`PA\` = \`PB\`，\`OP\` 平分 ∠\`APB\`，\`OP\` 垂直平分 \`AB\`", sub(a5, 0.6, 1), "alt");

      // 点最后画
      dot(g, O, { r: 4, opacity: sub(a0, 0, 0.3) });
      labelPt(g, O, "`O`", { dir: [-1, 0.25], dist: 19, opacity: sub(a0, 0, 0.3) });
      const ap = sub(a0, 0.6, 1);
      if (ap > 0){ dot(g, Pp, { r: 4.5 * (0.4 + 0.6 * ap), color: "key" }); labelPt(g, Pp, "`P`", { dir: [1, 0], dist: 18, opacity: ap }); }
      if (s === 0) pulse(g, Pp, sub(a0, 0.6, 1), "key", 8);
      if (a1 > 0){ dot(g, A, { r: 4, opacity: sub(a1, 0.5, 0.8) }); dot(g, B, { r: 4, opacity: sub(a1, 0.8, 1) }); }
    }
  };
})());
