/* 液体压强：U 形管压强计探究液体内部压强的特点，高度差按 Δh = ρ液·h / ρ水 画（理想情况，U 形管里是水） */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, seg, pulse } = JY;
  const PX = 13, CL = 300, CR = 500, CB = 560, YS = CB - 20 * PX, CT = YS - 28, MX = 410;  // 容器（液深 20 cm）
  const XA = 80, XB = 160, UT = 110, UB = 500, R = 330, HX = MX - 62;          // U 形管（左管开口，右管接探头）
  const LIQ = { water: { n: "水", rho: 1.0, op: 0.75 }, salt: { n: "盐水", rho: 1.2, op: 1 }, alcohol: { n: "酒精", rho: 0.8, op: 0.5 } };
  const ANG = { down: 90, up: -90, side: 0 }, DIRN = { down: "朝下", up: "朝上", side: "朝侧面" };

  function build(P){
    const h2 = P.h <= 10 ? P.h + 6 : P.h - 6;
    const liq2 = P.liquid === "water" ? "salt" : "water";
    const others = ["down", "side", "up"].filter(d => d !== P.dir);
    const dh = (liq, h) => LIQ[liq].rho * h;                                  // U 形管高度差（cm）
    const rows = [
      { liq: P.liquid, h: P.h, dir: P.dir, step: 1 },
      { liq: P.liquid, h: P.h, dir: others[0], step: 2, at: 0.22 },
      { liq: P.liquid, h: P.h, dir: others[1], step: 2, at: 0.55 },
      { liq: P.liquid, h: h2, dir: P.dir, step: 3 },
      { liq: liq2, h: h2, dir: P.dir, step: 4 } ].map(r => ({ ...r, dh: dh(r.liq, r.h) }));
    return { h2, liq2, others, rows, p: LIQ[P.liquid].rho * 1000 * 10 * P.h / 100 };
  }
  /* 第 s 步、进度 k 时探头的状态：膜中心深度（cm，负数表示在液面上方）、液体密度、膜的朝向（屏幕角度） */
  function state(P, B, s, k){
    const r1 = LIQ[P.liquid], r2 = LIQ[B.liq2];
    let depth = P.h, rho = r1.rho, op = r1.op, mix = 0, ang = ANG[P.dir];
    if (s === 0) depth = -2;
    else if (s === 1) depth = lerp(-2, P.h, ease(sub(k, 0, 0.75)));
    else if (s === 2){
      const seq = [ANG[P.dir], ANG[B.others[0]], ANG[B.others[1]], ANG[P.dir]];
      const i = Math.min(2, Math.floor(k * 3)), t = ease(sub(k * 3 - i, 0, 0.66));
      ang = lerp(seq[i], seq[i + 1], k >= 1 ? 1 : t);
    }
    else if (s === 3) depth = lerp(P.h, B.h2, ease(sub(k, 0, 0.75)));
    else if (s === 4){ depth = B.h2; mix = ease(sub(k, 0.1, 0.7)); }
    else if (s === 5){ const t = ease(sub(k, 0, 0.4)); depth = lerp(B.h2, P.h, t); mix = 1 - t; }
    rho = lerp(r1.rho, r2.rho, mix); op = lerp(r1.op, r2.op, mix);
    return { depth, rho, op, mix, ang, dh: depth > 0 ? rho * depth : 0 };
  }
  /* 文字太宽就缩小字号 */
  function fitT(g, x, y, s, o, maxW){
    const t = T(g, x, y, s, o), w = t.getComputedTextLength();
    if (w > maxW){ g.removeChild(t); return T(g, x, y, s, { ...o, size: Math.max(15, (o.size || 20) * maxW / w) }); }
    return t;
  }

  function drawProbe(g, M, ang, p){
    const n = [Math.cos(ang * Math.PI / 180), Math.sin(ang * Math.PI / 180)], t = [-n[1], n[0]], D = 20, Wd = 17;
    const at = (a, b) => [M[0] + n[0] * a + t[0] * b, M[1] + n[1] * a + t[1] * b];
    const A = at(-D, 0), b = [-n[0], -n[1]];
    // 软管：从探头背面引出一小段硬管，再绕到探头左侧向上，接到 U 形管右管
    const S1 = [A[0] + b[0] * 14, A[1] + b[1] * 14], E = [HX, Math.min(S1[1] - 40, M[1] - 50)];
    const c1 = [A[0] + b[0] * 40, Math.min(CB - 8, A[1] + b[1] * 40)], c2 = [HX, Math.min(CB - 8, E[1] + 50)];
    const f = q => q[0].toFixed(1) + " " + q[1].toFixed(1);
    const d = `M${f(A)} L${f(S1)} C${f(c1)} ${f(c2)} ${f(E)} C${HX} 50 ${XB} 50 ${XB} ${UT}`;
    S(g, "path", { d, fill: "none", stroke: "ink", "stroke-width": 9, "stroke-linecap": "butt", "stroke-linejoin": "round" });
    S(g, "path", { d, fill: "none", stroke: "bg", "stroke-width": 4, "stroke-linecap": "butt", "stroke-linejoin": "round" });
    // 金属盒
    const box = [at(0, -Wd), at(-D, -Wd), at(-D, Wd), at(0, Wd)];
    S(g, "polygon", { points: box.map(q => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" "), fill: "soft", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
    // 橡皮膜：受压向里凹
    const bulge = Math.min(7, p / 300), e1 = at(0, -Wd), e2 = at(0, Wd), c = at(-bulge * 2, 0);
    S(g, "path", { d: `M${e1[0].toFixed(1)} ${e1[1].toFixed(1)} Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${e2[0].toFixed(1)} ${e2[1].toFixed(1)}`, fill: "none", stroke: "main", "stroke-width": 3.4, "stroke-linecap": "round" });
  }

  return {
    id: "phys-pressure-liquid", subject: "物理", module: "压强", title: "液体压强",
    desc: "用 U 形管压强计探究液体内部压强：同一深度各方向相等、深度越深压强越大、密度越大压强越大，高度差按 ρ液h 画并记入表格；最后用 p = ρgh 计算并说明 h 是到自由液面的竖直距离。",
    kps: ["液体压强的特点", "探究液体压强与深度、密度的关系（压强计、转换法、控制变量法）", "液体压强公式 p = ρgh", "深度 h 的含义"],
    params: [
      { key: "h", label: "探头深度 h", min: 2, max: 16, step: 1, unit: "cm" },
      { key: "liquid", label: "液体", values: ["water", "salt", "alcohol"], names: ["水", "盐水（1.2 g/cm³）", "酒精（0.8 g/cm³）"] },
      { key: "dir", label: "橡皮膜朝向", values: ["down", "up", "side"], names: ["朝下", "朝上", "朝侧面"] } ],
    presets: [
      { name: "水中 10 cm 深处", p: { h: 10, liquid: "water", dir: "down" } },
      { name: "盐水，橡皮膜朝侧面", p: { h: 8, liquid: "salt", dir: "side" } },
      { name: "酒精，橡皮膜朝上", p: { h: 12, liquid: "alcohol", dir: "up" } },
      { name: "浅处（2 cm）", p: { h: 2, liquid: "water", dir: "side" } },
      { name: "深处（16 cm）盐水", p: { h: 16, liquid: "salt", dir: "up" } } ],
    stepNames: ["压强计", "放入液体", "各个方向", "改变深度", "换种液体", "p = ρgh", "h 的含义"],
    caption(P, s){
      const B = build(P), ln = LIQ[P.liquid].n, ln2 = LIQ[B.liq2].n, deeper = B.h2 > P.h, denser = LIQ[B.liq2].rho > LIQ[P.liquid].rho;
      switch (s){
        case 0: return `压强计：探头上的橡皮膜受到压强，U 形管两侧液面就出现高度差；<b>高度差越大，压强越大</b>。`;
        case 1: return `把探头放进${ln}里 ${num(P.h)} cm 深处，橡皮膜${DIRN[P.dir]}，U 形管两侧液面出现高度差 Δ<i>h</i>。`;
        case 2: return `深度不变，转动探头让橡皮膜朝各个方向，高度差不变：<b>同一深度，液体向各个方向的压强相等</b>。`;
        case 3: return `把探头${deeper ? "下移" : "上移"}到 ${num(B.h2)} cm 深处，高度差变${deeper ? "大" : "小"}：<b>同种液体，深度越深，压强越大</b>。`;
        case 4: return `深度仍是 ${num(B.h2)} cm，把${ln}换成密度更${denser ? "大" : "小"}的${ln2}，高度差变${denser ? "大" : "小"}：<b>深度相同时，液体密度越大，压强越大</b>。`;
        case 5: return `液体压强 <i>p</i> = <i>ρgh</i>。${ln}中 ${num(P.h)} cm 深处：<i>p</i> = ${LIQ[P.liquid].rho.toFixed(1)}×10<sup>3</sup> kg/m³ × 10 N/kg × ${num(P.h / 100)} m = <b>${num(B.p)} Pa</b>。`;
        default: return `公式里的 <i>h</i> 是从<b>自由液面</b>到该处的<b>竖直距离</b>，不是到容器底的距离。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), st = state(P, B, s, k), a0 = vis(s, k, 0), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
      T(g, 24, 38, "液体压强", { size: 27, fill: "main", weight: 600, halo: false });
      // ---- U 形管 ----
      S(g, "rect", { x: 44, y: UT - 14, width: 152, height: 466, rx: 8, fill: "soft", opacity: a0 });
      const ud = `M${XA} ${UT} L${XA} ${UB} A40 40 0 0 0 ${XB} ${UB} L${XB} ${UT}`;
      S(g, "path", { d: ud, fill: "none", stroke: "ink", "stroke-width": 26 });
      S(g, "path", { d: ud, fill: "none", stroke: "bg", "stroke-width": 21 });
      const dpx = st.dh * PX, yA = R - dpx / 2, yB = R + dpx / 2;
      S(g, "path", { d: `M${XA} ${yA.toFixed(1)} L${XA} ${UB} A40 40 0 0 0 ${XB} ${UB} L${XB} ${yB.toFixed(1)}`, fill: "none", stroke: "keyS", "stroke-width": 21 });
      [[XA, yA], [XB, yB]].forEach(([x, y]) => S(g, "line", { x1: x - 10.5, y1: y, x2: x + 10.5, y2: y, stroke: "key", "stroke-width": 2.4 }));
      seg(g, [XA - 24, R], [XB + 24, R], { color: "aux", width: 1.6, dash: "5 5" });
      T(g, XA, UT - 24, "U 形管", { size: 17, anchor: "middle", fill: "aux", opacity: a0 });
      if (dpx > 6){
        const xd = 206, o = s === 0 ? 0 : 1;
        seg(g, [XA + 13, yA], [xd + 6, yA], { color: "aux", width: 1.6, dash: "4 4", opacity: o });
        seg(g, [XB + 13, yB], [xd + 6, yB], { color: "aux", width: 1.6, dash: "4 4", opacity: o });
        arrow(g, xd, (yA + yB) / 2, xd, yA, "key", 2.2, { head: Math.min(10, dpx / 2.4), opacity: o });
        arrow(g, xd, (yA + yB) / 2, xd, yB, "key", 2.2, { head: Math.min(10, dpx / 2.4), opacity: o });
        T(g, xd + 10, (yA + yB) / 2 + 7, "Δ`h`", { size: 20, fill: "key", weight: 600, opacity: o });
      }
      // ---- 容器和液体 ----
      S(g, "rect", { x: CL, y: YS, width: CR - CL, height: CB - YS, fill: "liquid", "fill-opacity": st.op });
      S(g, "line", { x1: CL, y1: YS, x2: CR, y2: YS, stroke: "main", "stroke-width": 2 });
      S(g, "path", { d: `M${CL - 12} ${CT} L${CL} ${CT + 8} L${CL} ${CB} L${CR} ${CB} L${CR} ${CT + 8} L${CR + 12} ${CT}`, fill: "none", stroke: "ink", "stroke-width": 4, "stroke-linejoin": "round", "stroke-linecap": "round" });
      S(g, "line", { x1: CL - 30, y1: CB + 3, x2: CR + 30, y2: CB + 3, stroke: "ink", "stroke-width": 2 });
      const n1 = LIQ[P.liquid].n, n2 = LIQ[B.liq2].n;
      T(g, CL + 12, CB - 12, n1, { size: 18, fill: "ink", opacity: 1 - st.mix, halo: false });
      if (st.mix > 0) T(g, CL + 12, CB - 12, n2, { size: 18, fill: "ink", opacity: st.mix, halo: false });
      // ---- 探头 ----
      const M = [MX, YS + st.depth * PX], pNow = st.depth > 0 ? st.rho * 100 * st.depth : 0;
      drawProbe(g, M, st.ang, pNow);
      // 深度 h：自由液面到膜中心的竖直距离
      if (st.depth > 0.3){
        const xh = 522, emph = sub(a6, 0, 0.5), col = emph > 0 ? "key" : "aux";
        seg(g, [MX + 20, M[1]], [xh + 8, M[1]], { color: col, width: 1.6, dash: "4 4" });
        seg(g, [CR, YS], [xh + 8, YS], { color: col, width: 1.6, dash: "4 4" });
        arrow(g, xh, (YS + M[1]) / 2, xh, YS, col, 2.2 + emph, { head: Math.min(10, st.depth * PX / 2.4) });
        arrow(g, xh, (YS + M[1]) / 2, xh, M[1], col, 2.2 + emph, { head: Math.min(10, st.depth * PX / 2.4) });
        T(g, xh + 10, (YS + M[1]) / 2 + 7, "`h`", { size: 21, fill: col, weight: 600 });
        if (a6 > 0){ T(g, CR - 8, YS - 9, "自由液面", { size: 17, fill: "key", anchor: "end", opacity: emph });
          if (s === 6) pulse(g, [xh, (YS + M[1]) / 2], sub(a6, 0.3, 1), "key", 14); }
      }
      // ---- 记录表 ----
      const tx0 = 586, tx1 = 936, cols = [612, 692, 792, 892];
      const ga = S(g, "g", { opacity: vis(s, k, 1) > 0 ? 1 : 0 });
      S(ga, "line", { x1: tx0, y1: 64, x2: tx1, y2: 64, stroke: "ink", "stroke-width": 1.8 });
      S(ga, "line", { x1: tx0, y1: 96, x2: tx1, y2: 96, stroke: "ink", "stroke-width": 1.2 });
      S(ga, "line", { x1: tx0, y1: 248, x2: tx1, y2: 248, stroke: "ink", "stroke-width": 1.8 });
      ["液体", "深度 `h`/cm", "橡皮膜朝向", "Δ`h`/cm"].forEach((h, i) => T(ga, cols[i], 87, h, { size: 17, anchor: "middle", weight: 600, halo: false }));
      B.rows.forEach((r, i) => {
        const o = r.step < s ? 1 : r.step === s ? (r.at != null ? sub(k, r.at, r.at + 0.1) : sub(k, 0.75, 0.9)) : 0;
        if (o <= 0) return;
        const y = 123 + i * 30, col = r.step === s ? "key" : "ink";
        [LIQ[r.liq].n, num(r.h), DIRN[r.dir].replace("朝", "向"), r.dh.toFixed(1)].forEach((v, j) => T(g, cols[j], y, v, { size: 18, anchor: "middle", fill: col, opacity: o, halo: false }));
      });
      // ---- 三条规律 ----
      const rules = ["① 同一深度，液体向各个方向的压强相等", "② 同种液体，深度越深，压强越大", "③ 深度相同，液体密度越大，压强越大"];
      rules.forEach((r, i) => { const o = vis(s, k, i + 2); if (o > 0) fitT(g, tx0, 288 + i * 32, r, { size: 18, fill: "ok", weight: 600, opacity: sub(o, 0.7, 1), halo: false }, tx1 - tx0); });
      // ---- 计算 ----
      if (a5 > 0){
        const o = sub(a5, 0.4, 0.8), rho = LIQ[P.liquid].rho;
        fitT(g, tx0, 400, "`p` = `ρgh`　（`h` = " + num(P.h) + " cm = " + num(P.h / 100) + " m）", { size: 21, opacity: o, halo: false }, tx1 - tx0);
        fitT(g, tx0, 436, "= " + rho.toFixed(1) + "×10^{3} kg/m^{3} × 10 N/kg × " + num(P.h / 100) + " m", { size: 19, opacity: sub(a5, 0.55, 0.9), halo: false }, tx1 - tx0);
        T(g, tx0, 472, "= " + num(B.p) + " Pa", { size: 22, fill: "key", weight: 600, opacity: sub(a5, 0.7, 1), halo: false });
      }
      if (a6 > 0){
        const o = sub(a6, 0.3, 0.8);
        fitT(g, tx0, 522, "`h`：从自由液面到该处的竖直距离", { size: 20, fill: "key", weight: 600, opacity: o, halo: false }, tx1 - tx0);
        fitT(g, tx0, 554, "（不是到容器底的距离）", { size: 18, fill: "aux", opacity: o, halo: false }, tx1 - tx0);
      }
    }
  };
})());
