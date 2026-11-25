/* 杠杆的五要素与力臂：支点、动力、阻力、动力臂、阻力臂；力臂 = 支点到力的作用线的距离 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, vis, sub, num, geo, seg, dot, rightAngle, angleMark, labelPt, labelSeg, pulse, fitPoints, freeDir, card } = JY;
  const rad = geo.rad, dirv = d => [Math.cos(rad(d)), Math.sin(rad(d))];
  const BOX = [76, 92, 680, 504];

  /* 世界坐标（y 向上）里算好，再整体缩放进舞台。F₂ 竖直向下作用在 OB 段的端点 B；
     F₁ 作用在 OA 段上的 A 点，与射线 AO 成 θ 角，方向取使杠杆平衡的一侧，大小按 F₁l₁ = F₂l₂ 算 */
  function build(P){
    const bent = P.shape === "bent", LA = bent ? 1.35 : 1.6, LB = 1.0;
    const aDir = (bent ? 105 : 180) - P.tilt, bDir = -P.tilt, uA = dirv(aDir), uB = dirv(bDir);
    const m = { O: [0, 0], Ae: geo.mul(uA, LA), Be: geo.mul(uB, LB) };
    m.A = geo.mul(uA, LA * P.pos); m.B = m.Be;
    const f1 = dirv(aDir + 180 - P.theta);                               // F₁ 的方向（使杠杆逆时针转）
    const OA = LA * P.pos, l1 = OA * Math.sin(rad(P.theta)), l2 = LB * Math.cos(rad(P.tilt)), OB = LB;
    const F2L = 0.62, F1L = F2L * l2 / l1;                                // 箭头长度与力的大小成正比
    m.A2 = geo.add(m.A, geo.mul(f1, F1L)); m.B2 = [m.B[0], m.B[1] - F2L];
    m.H1 = geo.foot(m.O, m.A, m.A2); m.H2 = [m.B[0], 0];
    // 作用线（虚线）的两端：盖住箭头、垂足，再各多出一段
    const mg = 0.2, t1 = geo.dot(geo.sub(m.H1, m.A), f1);
    m.E1a = geo.add(m.A, geo.mul(f1, Math.min(0, t1) - mg)); m.E1b = geo.add(m.A, geo.mul(f1, Math.max(F1L, t1) + mg));
    m.E2a = [m.B[0], Math.max(m.B[1], 0) + mg]; m.E2b = [m.B[0], m.B2[1] - mg];
    const pts = [m.O, m.Ae, m.Be, m.A2, m.B2, m.H1, m.H2, m.E1a, m.E1b, m.E2a, m.E2b, [-0.15, -0.28], [0.15, -0.28]];
    const f = fitPoints(pts, BOX, { maxU: 230 });
    const s = {}; for (const k in m) s[k] = f.P(m[k]);
    return { ...s, u: f.u, OA, l1, l2, OB, bent, perp: Math.abs(P.theta - 90) < 1e-6, flat: P.tilt < 1e-6 };
  }

  return {
    id: "phys-lever-elements", subject: "物理", module: "简单机械", title: "杠杆的五要素与力臂",
    desc: "给出杠杆形状（直/弯）、动力作用点位置、动力与杠杆的夹角和杠杆倾斜角，分步画出支点、动力、阻力、力的作用线，从支点作垂线得到动力臂和阻力臂。讲杠杆五要素、画力臂时用。",
    kps: ["杠杆的五要素", "力臂的画法", "力的作用线", "力臂是支点到力的作用线的距离"],
    params: [
      { key: "shape", label: "杠杆形状", values: ["straight", "bent"], names: ["直杠杆", "弯杠杆"] },
      { key: "theta", label: "θ（动力与杠杆 AO 的夹角）", min: 40, max: 140, step: 5, unit: "°" },
      { key: "pos", label: "动力作用点 A 的位置（OA 占这段杠杆的比例，1 为端点）", min: 0.5, max: 1, step: 0.05 },
      { key: "tilt", label: "杠杆倾斜角", min: 0, max: 25, step: 5, unit: "°" } ],
    presets: [
      { name: "直杠杆，斜着用力", p: { shape: "straight", theta: 60, pos: 1, tilt: 15 } },
      { name: "水平杠杆，动力垂直杠杆", p: { shape: "straight", theta: 90, pos: 1, tilt: 0 } },
      { name: "弯杠杆", p: { shape: "bent", theta: 90, pos: 1, tilt: 10 } },
      { name: "弯杠杆，斜着拉", p: { shape: "bent", theta: 125, pos: 0.8, tilt: 0 } },
      { name: "作用点在中间、倾斜较大", p: { shape: "straight", theta: 130, pos: 0.6, tilt: 25 } } ],
    stepNames: ["杠杆与支点", "动力和阻力", "力的作用线", "动力臂", "阻力臂", "辨析力臂"],
    caption(P, s){
      const d = build(P), F1 = "<i>F</i><sub>1</sub>", F2 = "<i>F</i><sub>2</sub>", l1 = "<i>l</i><sub>1</sub>", l2 = "<i>l</i><sub>2</sub>";
      switch (s){
        case 0: return `这是一根${d.bent ? "弯" : "直"}杠杆，它能绕固定点 <i>O</i> 转动，<i>O</i> 叫做<b>支点</b>。`;
        case 1: return `使杠杆转动的力叫<b>动力 ${F1}</b>，作用在 <i>A</i> 点，与杠杆成 ${num(P.theta)}°；阻碍杠杆转动的力叫<b>阻力 ${F2}</b>，作用在 <i>B</i> 点，竖直向下。`;
        case 2: return `沿力的方向画直线，就是<b>力的作用线</b>。箭头以外的部分用虚线延长。`;
        case 3: return `从支点 <i>O</i> 向 ${F1} 的作用线作垂线，<b>垂线段就是动力臂 ${l1}</b>，垂足处标直角。` + (d.perp ? `这里垂足正好在 <i>A</i> 点。` : "");
        case 4: return `同样从 <i>O</i> 向 ${F2} 的作用线作垂线，得到<b>阻力臂 ${l2}</b>。` + (d.flat ? `杠杆水平，${l2} 恰好等于 <i>OB</i>。` : `杠杆是斜的，${l2} 比 <i>OB</i> 短。`);
        default: return d.perp ? `${F1} 与杠杆垂直，所以 ${l1} 恰好等于 <i>OA</i>。斜着用力时 ${l1} 就比 <i>OA</i> 短：<b>力臂是支点到力的作用线的距离</b>。`
          : `${l1} 比 <i>OA</i> 短：<b>力臂是支点到力的作用线的距离，不是支点到作用点的距离</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), { O, Ae, Be, A, B, A2, B2, H1, H2, E1a, E1b, E2a, E2b } = d;
      T(g, 24, 38, "杠杆的五要素与力臂", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);

      // 右侧：五要素一览
      const cg = card(g, 714, 84, 222, 268);
      T(cg, 734, 120, "杠杆五要素", { size: 21, weight: 600, halo: false });
      const rows = [["支点 `O`", a0, "ink"], ["动力 `F`_{1}", a1, "main"], ["阻力 `F`_{2}", sub(a1, 0.3, 1), "key"], ["动力臂 `l`_{1}", a3, "main"], ["阻力臂 `l`_{2}", a4, "key"]];
      rows.forEach(([txt, op, c], i) => { if (op <= 0) return; const y = 166 + i * 42, rg = S(cg, "g", { opacity: op });
        if (i === 0){ S(rg, "polygon", { points: `748,${y - 12} 738,${y + 4} 758,${y + 4}`, fill: "soft", stroke: "ink", "stroke-width": 2 }); dot(rg, [748, y - 12], { r: 3.5 }); }
        else if (i < 3) arrow(rg, 734, y - 6, 776, y - 6, c, 3.4, { head: 11 });
        else { seg(rg, [736, y - 6], [774, y - 6], { color: c, width: 3.4 }); seg(rg, [736, y - 13], [736, y + 1], { color: c, width: 2 }); seg(rg, [774, y - 13], [774, y + 1], { color: c, width: 2 }); }
        T(rg, 790, y, txt, { size: 20, fill: c, halo: false }); });

      // 第 3 步：力的作用线（灰色虚线），画在最下面
      if (a2 > 0){
        seg(g, A, E1a, { color: "aux", width: 2.2, dash: true, progress: ease(a2) });
        seg(g, A, E1b, { color: "aux", width: 2.2, dash: true, progress: ease(a2) });
        seg(g, B, E2a, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a2, 0.2, 1)) });
        seg(g, B, E2b, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a2, 0.2, 1)) });
      }

      // 第 1 步：杠杆与支点
      const bar = S(g, "g", { opacity: a0 });
      const pts = [Ae, O, Be].map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
      S(bar, "polyline", { points: pts, fill: "none", stroke: "ink", "stroke-width": 12, "stroke-linejoin": "round", "stroke-linecap": "round" });
      S(bar, "polyline", { points: pts, fill: "none", stroke: "obj", "stroke-width": 7, "stroke-linejoin": "round", "stroke-linecap": "round" });
      const fy = O[1] + 4;
      S(bar, "polygon", { points: `${O[0]},${fy} ${O[0] - 17},${fy + 32} ${O[0] + 17},${fy + 32}`, fill: "soft", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
      S(bar, "line", { x1: O[0] - 30, y1: fy + 33, x2: O[0] + 30, y2: fy + 33, stroke: "ink", "stroke-width": 2.4 });
      dot(g, O, { r: 5 * easeOut(a0) });
      if (s === 0) pulse(g, O, sub(a0, 0.4, 1), "key", 8);
      const oDir = freeDir(O, [Ae, Be, [O[0] - 17, fy + 32], [O[0] + 17, fy + 32], H1, H2]);
      labelPt(g, O, "`O`", { dir: oDir, dist: 22, size: 21, opacity: sub(a0, 0.4, 1) });

      // 力臂（垂线段）：l₁ 主色，l₂ 红色。标注位置先给 l₂ 定，l₁ 在几个候选位置里挑离 l₂、O 的标注都远的
      const segPos = (H, ref, t, flip) => { const m = geo.lerp(O, H, t), u = geo.unit(geo.sub(H, O)); let v = [u[1], -u[0]];
        let sd = geo.dot(v, geo.sub(ref, geo.mid(O, H))) > 0 ? -1 : 1; if (flip) sd = -sd; return [m[0] + v[0] * sd * 17, m[1] + v[1] * sd * 17]; };
      const oLab = geo.add(O, geo.mul(oDir, 22)), ref1 = d.perp ? A2 : A, ref2 = d.flat ? B2 : B;
      const L2 = segPos(H2, ref2, 0.55, false);
      let L1 = null;
      for (const [t, fl] of [[0.5, false], [0.68, false], [0.35, false], [0.5, true], [0.68, true], [0.82, false]]){
        const c = segPos(H1, ref1, t, fl); if (geo.dist(c, L2) > 36 && geo.dist(c, oLab) > 30){ L1 = c; break; } }
      if (!L1) L1 = segPos(H1, ref1, 0.75, false);
      const armLine = (H, q, col, label, t, L) => {
        if (t <= 0) return;
        seg(g, O, H, { color: col, width: 3.4, progress: ease(sub(t, 0, 0.6)) });
        if (geo.dist(H, q) > 1) rightAngle(g, O, H, q, { color: col, size: 13, opacity: sub(t, 0.55, 0.8) });
        T(g, L[0], L[1] + 7, label, { size: 21, anchor: "middle", fill: col, weight: 600, opacity: sub(t, 0.6, 1) });
      };
      // 垂足处的直角：一条边指向 O，另一条沿作用线指向画出来的那一侧
      const q1 = geo.dist(H1, A) > 2 ? A : A2, q2 = geo.dist(H2, B) > 2 ? B : B2;
      armLine(H1, q1, "main", "`l`_{1}", a3, L1);
      armLine(H2, q2, "key", "`l`_{2}", a4, L2);
      if (s === 3) pulse(g, H1, sub(a3, 0.5, 1), "main", 6);
      if (s === 4) pulse(g, H2, sub(a4, 0.5, 1), "key", 6);

      // 第 6 步：OA 与 l₁ 对比
      if (a5 > 0){
        seg(g, O, A, { color: "alt", width: 9, opacity: 0.45, progress: ease(sub(a5, 0, 0.5)) });
        const msg = d.perp ? "`F`_{1} 与杠杆垂直时，`l`_{1} = `OA`" : "`l`_{1} < `OA`：力臂是支点到力的作用线的距离";
        T(g, 378, 556, msg, { size: 25, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a5, 0.4, 1) });
      }

      // 第 2 步：动力、阻力（箭头从作用点画出，长短按大小）
      if (a1 > 0){
        const p1 = easeOut(sub(a1, 0, 0.6)), p2 = easeOut(sub(a1, 0.3, 0.9));
        if (p1 > 0) arrow(g, A[0], A[1], A[0] + (A2[0] - A[0]) * p1, A[1] + (A2[1] - A[1]) * p1, "main", 4);
        if (p2 > 0) arrow(g, B[0], B[1], B[0], B[1] + (B2[1] - B[1]) * p2, "key", 4);
        const f1u = geo.unit(geo.sub(A2, A)), n1 = [-f1u[1], f1u[0]], sg = geo.dot(n1, geo.sub(A2, O)) > 0 ? 1 : -1;
        const L1 = geo.add(A2, geo.add(geo.mul(f1u, 8), geo.mul(n1, 24 * sg)));
        T(g, L1[0], L1[1] + 8, "`F`_{1}", { size: 22, anchor: "middle", fill: "main", weight: 600, opacity: sub(a1, 0.4, 0.7) });
        const sgB = B[0] >= O[0] ? 1 : -1;
        T(g, B2[0] + 24 * sgB, B2[1] + 2, "`F`_{2}", { size: 22, anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0.7, 1) });
        // θ
        if (!d.perp) angleMark(g, O, A, A2, { r: 26, color: "main", label: num(P.theta) + "°", labelSize: 17, progress: sub(a1, 0.4, 0.9) });
        else rightAngle(g, O, A, A2, { color: "main", size: 12, opacity: sub(a1, 0.5, 0.9) });
      }

      // 作用点
      [A, B].forEach(p => dot(g, p, { r: 4.5, opacity: a0 }));
      const bis = geo.add(A, geo.mul(geo.unit(geo.add(geo.unit(geo.sub(O, A)), geo.unit(geo.sub(A2, A)))), 30));
      const aOthers = [O, bis, ...(P.pos < 0.999 ? [Ae] : []), ...(a1 > 0 ? [A2] : []), ...(a2 > 0 ? [E1a, E1b] : [])];
      labelPt(g, A, "`A`", { dir: freeDir(A, aOthers), dist: 21, opacity: sub(a0, 0.5, 1) });
      const bOthers = [O, ...(a1 > 0 ? [B2] : []), ...(a2 > 0 ? [E2a] : [])];
      labelPt(g, B, "`B`", { dir: freeDir(B, bOthers), dist: 21, opacity: sub(a0, 0.5, 1) });
    }
  };
})());
