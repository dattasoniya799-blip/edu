/* 溶液的稀释：用色条表示溶质、溶剂、加入的水，按“稀释前后溶质质量不变”列式求解 */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, num } = JY;
  const X0 = 140, LMAX = 560, IX = 716;               // 色条左端、稀溶液色条长度、右侧数据栏
  const B1 = [104, 150], B2 = [236, 282];              // 两根色条的上下沿
  const pc = w => num(w, 2) + "%";
  /* 保留 1 位小数；不是精确值就加“≈” */
  const r1 = x => Math.round(x * 10) / 10;
  const exact = x => Math.abs(x - r1(x)) < 1e-6;
  function build(P){
    const m1 = P.m1, w1 = P.w1, w2 = P.w2;
    const solute = m1 * w1 / 100, m2 = m1 * w1 / w2, m2r = r1(m2), water = m2r - m1;
    const L2 = LMAX, L1 = L2 * w2 / w1, Ls = L2 * w2 / 100;      // 同一比例尺：色条长度 ∝ 质量
    return { m1, w1, w2, solute, m2, m2r, ex: exact(m2), water: r1(water), L1, L2, Ls };
  }
  /* 横向花括号（开口向上），在 y 处从 xa 到 xb */
  function brace(g, xa, xb, y, o = {}){
    const h = 9, xm = (xa + xb) / 2, c = o.color || "ink";
    if (xb - xa < 4) return;
    S(g, "path", { d: `M${xa} ${y} Q${xa} ${y + h} ${xa + Math.min(10, (xb - xa) / 4)} ${y + h} L${xm - 6} ${y + h} Q${xm} ${y + h} ${xm} ${y + h * 2} Q${xm} ${y + h} ${xm + 6} ${y + h} L${xb - Math.min(10, (xb - xa) / 4)} ${y + h} Q${xb} ${y + h} ${xb} ${y}`,
      fill: "none", stroke: c, "stroke-width": 2, opacity: o.opacity });
  }
  /* 一根色条：溶质 ws、原溶剂 wv、加入的水 ww（像素） */
  function bar(g, y0, y1, ws, wv, ww, o = {}){
    const h = y1 - y0, gg = S(g, "g", { opacity: o.opacity });
    if (ws > 0) S(gg, "rect", { x: X0, y: y0, width: ws, height: h, fill: "keyS" });
    if (wv > 0) S(gg, "rect", { x: X0 + ws, y: y0, width: wv, height: h, fill: "liquid" });
    if (ww > 0) S(gg, "rect", { x: X0 + ws + wv, y: y0, width: ww, height: h, fill: "url(#jy-dil-water)" });
    if (ws > 0) S(gg, "line", { x1: X0 + ws, y1: y0, x2: X0 + ws, y2: y1, stroke: "key", "stroke-width": 2.4 });
    if (ww > 0) S(gg, "line", { x1: X0 + ws + wv, y1: y0, x2: X0 + ws + wv, y2: y1, stroke: "ink", "stroke-width": 1.6, "stroke-dasharray": "5 4" });
    S(gg, "rect", { x: X0, y: y0, width: ws + wv + ww, height: h, fill: "none", stroke: "ink", "stroke-width": 2.2 });
    // 段内文字放得下才写
    const lab = (x, w, s, c) => { if (w >= s.length * 19 + 12) T(gg, x + w / 2, y0 + h / 2 + 7, s, { size: 18, anchor: "middle", fill: c, halo: false }); };
    lab(X0, ws, "溶质", "key"); lab(X0 + ws, wv, "溶剂", "ink"); lab(X0 + ws + wv, ww, "加入的水", "main");
    return gg;
  }
  return {
    id: "chem-solution-dilute", subject: "化学", module: "溶液", title: "溶液的稀释",
    desc: "给出浓溶液的质量、溶质的质量分数和稀释后的质量分数，用色条演示加水稀释时溶质质量不变，列式求稀溶液的质量和需要加水的质量。",
    kps: ["溶液的稀释", "溶质的质量分数的计算", "稀释前后溶质的质量不变", "稀释问题中加水质量的计算"],
    params: [
      { key: "m1", label: "浓溶液的质量", min: 10, max: 500, step: 10, unit: "g" },
      { key: "w1", label: "浓溶液的溶质质量分数", min: 5, max: 98, step: 1, unit: "%" },
      { key: "w2", label: "稀释后的溶质质量分数", min: 1, max: 50, step: 0.5, unit: "%" } ],
    presets: [
      { name: "课本例题（98% 稀释成 20%）", p: { m1: 50, w1: 98, w2: 20 } },
      { name: "稀释成一半浓度", p: { m1: 100, w1: 20, w2: 10 } },
      { name: "37% 稀释成 10%", p: { m1: 200, w1: 37, w2: 10 } },
      { name: "30% 稀释成 3%（加水最多）", p: { m1: 30, w1: 30, w2: 3 } },
      { name: "结果不是整数", p: { m1: 50, w1: 98, w2: 15 } },
      { name: "填错的例子（稀释后反而更浓）", p: { m1: 100, w1: 10, w2: 20 }, bad: true } ],
    validate(P){
      if (P.w2 >= P.w1) return `稀释后的质量分数（${pc(P.w2)}）必须小于原来的（${pc(P.w1)}）：加水后溶质不变、溶液变多，质量分数只会变小。请把 w2 改得比 w1 小。`;
      if (P.w1 / P.w2 > 10) return `从 ${pc(P.w1)} 稀释到 ${pc(P.w2)} 要稀释 ${num(P.w1 / P.w2, 1)} 倍，色条画不下。本模板只演示稀释到原来的 1/10 以内，请把 w2 取到 ${pc(Math.ceil(P.w1 / 10 * 2) / 2)} 以上。`;
      return null;
    },
    stepNames: ["浓溶液", "加水稀释", "溶质不变", "列等式", "求稀溶液", "求加水量"],
    dur: [1500, 1800, 1500, 1400, 1300, 1400],
    caption(P, s){
      const b = build(P), eq = b.ex ? "=" : "≈";
      switch (s){
        case 0: return `浓溶液 ${num(b.m1)} g，溶质的质量分数为 ${pc(b.w1)}。色条长度表示质量：其中溶质 ${num(b.m1)} g × ${pc(b.w1)} = ${num(b.solute)} g。`;
        case 1: return `向浓溶液里加水，溶液变多、变稀，溶质的质量分数降到 ${pc(b.w2)}。`;
        case 2: return `加水只增加溶剂，<b>稀释前后溶质的质量不变</b>，都是 ${num(b.solute)} g；溶液的质量变大了。`;
        case 3: return `设稀释后溶液的质量为 <i>x</i>。按溶质质量相等列式：${num(b.m1)} g × ${pc(b.w1)} = <i>x</i> × ${pc(b.w2)}。`;
        case 4: return `解得 <i>x</i> ${eq} <b>${num(b.m2r, 1)} g</b>，稀溶液的质量是浓溶液的 ${num(b.w1 / b.w2, 2)} 倍。`;
        default: return `需要加水的质量 = 稀溶液的质量 − 浓溶液的质量 ${eq} ${num(b.m2r, 1)} g − ${num(b.m1)} g = <b>${num(b.water, 1)} g</b>。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), eq = b.ex ? "=" : "≈";
      // 加入的水：斜线图案
      const pat = S(S(g, "defs", {}), "pattern", { id: "jy-dil-water", width: 10, height: 10, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
      S(pat, "rect", { x: 0, y: 0, width: 10, height: 10, fill: "mainS" });
      S(pat, "line", { x1: 0, y1: 0, x2: 0, y2: 10, stroke: "main", "stroke-width": 2, opacity: 0.55 });
      T(g, 24, 38, "溶液的稀释", { size: 27, fill: "main", weight: 600, halo: false });
      // 图例
      const lg = [["keyS", "key", "溶质"], ["liquid", "ink", "溶剂"], ["url(#jy-dil-water)", "main", "加入的水"]];
      let lx = 560; lg.forEach(([f, c, t]) => { S(g, "rect", { x: lx, y: 22, width: 26, height: 20, fill: f, stroke: c, "stroke-width": 1.6 }); T(g, lx + 34, 39, t, { size: 18, halo: false }); lx += 34 + t.length * 18 + 30; });

      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const Lsol1 = b.L1 * b.w1 / 100;               // 浓溶液色条里溶质的长度（= b.Ls）
      // ---- 第 1 行：浓溶液 ----
      T(g, 30, (B1[0] + B1[1]) / 2 + 8, "浓溶液", { size: 22, weight: 600, opacity: sub(a0, 0, 0.3), halo: false });
      const t0 = ease(sub(a0, 0, 0.7)), w0 = b.L1 * t0;
      if (w0 > 0) bar(g, B1[0], B1[1], Math.min(w0, Lsol1), Math.max(0, w0 - Lsol1), 0);
      const i0 = sub(a0, 0.6, 1);
      T(g, IX, B1[0] + 18, `溶液 ${num(b.m1)} g`, { size: 20, opacity: i0, halo: false });
      T(g, IX, B1[0] + 44, `溶质的质量分数 ${pc(b.w1)}`, { size: 18, fill: "aux", opacity: i0, halo: false });
      // 浓溶液色条下面：溶质的质量
      if (i0 > 0) T(g, X0, B1[1] + 26, `溶质 ${num(b.m1)} g × ${pc(b.w1)} = ${num(b.solute)} g`, { size: 18, fill: "key", opacity: i0 * (1 - a2) });

      // ---- 第 2 行：稀溶液 ----
      if (a1 > 0){
        const tc = ease(sub(a1, 0, 0.35)), tw = ease(sub(a1, 0.35, 1));
        const yOff = (1 - tc) * (B1[0] - B2[0]);       // 先把原溶液“搬”下来，再加水
        const gg = S(g, "g", { transform: `translate(0,${yOff.toFixed(1)})`, opacity: tc });
        bar(gg, B2[0], B2[1], b.Ls, b.L1 - b.Ls, (b.L2 - b.L1) * tw);
        T(g, 30, (B2[0] + B2[1]) / 2 + 8, "稀溶液", { size: 22, weight: 600, opacity: tw, halo: false });
        // 加水的箭头
        if (s === 1 && tw > 0 && tw < 1){ const xw = X0 + b.L1 + (b.L2 - b.L1) * tw; JY.arrow(g, xw, B2[0] - 44, xw, B2[0] - 6, "main", 3); }
        T(g, IX, B2[0] + 18, "溶液 " + (a4 >= 1 || (a4 > 0.5) ? `${num(b.m2r, 1)} g` : "`x`"), { size: 20, opacity: tw, fill: a4 > 0.5 ? "ok" : "ink", weight: a4 > 0.5 ? 600 : 400, halo: false });
        T(g, IX, B2[0] + 44, `溶质的质量分数 ${pc(b.w2)}`, { size: 18, fill: "aux", opacity: tw, halo: false });
        // 加入的水：下面的花括号
        const wo = sub(a1, 0.7, 1);
        if (wo > 0){
          const xa = X0 + b.L1, xb = X0 + b.L2, xm = clamp((xa + xb) / 2, X0 + 90, X0 + b.L2 - 70);
          brace(g, xa, xb, B2[1] + 6, { color: "main", opacity: wo });
          const wt = a5 > 0.5 ? `加水 ${num(b.water, 1)} g` : "加水 ?";
          T(g, xm, B2[1] + 50, wt, { size: 20, anchor: "middle", fill: "main", weight: a5 > 0.5 ? 600 : 400, opacity: wo });
        }
      }
      // ---- 溶质不变：两根色条的溶质部分对齐 ----
      if (a2 > 0){
        const xs = X0 + b.Ls, gg = S(g, "g", { opacity: sub(a2, 0, 0.5) }), p = ease(sub(a2, 0, 0.7));
        [X0, xs].forEach(x => S(gg, "line", { x1: x, y1: B1[1], x2: x, y2: B1[1] + (B2[0] - B1[1]) * p, stroke: "key", "stroke-width": 2, "stroke-dasharray": "6 5" }));
        S(g, "rect", { x: X0, y: B1[0], width: b.Ls, height: B1[1] - B1[0], fill: "none", stroke: "key", "stroke-width": 3.4, opacity: sub(a2, 0.3, 0.8) });
        S(g, "rect", { x: X0, y: B2[0], width: b.Ls, height: B2[1] - B2[0], fill: "none", stroke: "key", "stroke-width": 3.4, opacity: sub(a2, 0.3, 0.8) });
        T(g, xs + 14, (B1[1] + B2[0]) / 2 + 7, `溶质都是 ${num(b.solute)} g，质量不变`, { size: 19, fill: "key", weight: 600, opacity: sub(a2, 0.4, 1) });
      }
      // ---- 解题过程 ----
      const lines = [
        [a3, 406, "解：设稀释后溶液的质量为 `x`。", 22, "ink", 400],
        [a3, 450, `${num(b.m1)} g × ${pc(b.w1)} = \`x\` × ${pc(b.w2)}`, 26, "key", 600],
        [a4, 500, `\`x\` ${eq} ${num(b.m2r, 1)} g`, 26, "ok", 600],
        [a5, 550, `需要水的质量 ${eq} ${num(b.m2r, 1)} g − ${num(b.m1)} g = ${num(b.water, 1)} g`, 26, "main", 600] ];
      if (a3 > 0) S(g, "line", { x1: 60, y1: 368, x2: 900, y2: 368, stroke: "grid", "stroke-width": 2, opacity: a3 });
      lines.forEach(([a, y, t, size, fill, weight], i) => { if (a <= 0) return;
        const o = i === 0 ? sub(a, 0, 0.5) : i === 1 ? sub(a, 0.4, 1) : a;
        T(g, 480, y, t, { size, anchor: "middle", fill, weight, opacity: o, halo: false }); });
    }
  };
})());
