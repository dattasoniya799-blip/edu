/* 复分解反应发生的条件：两种溶液的离子 → 混合 → 交换成分 → 结合成沉淀 / 气体 / 水而离开溶液 → 留下的离子 → 方程式和现象 → 条件 */
JY.register((() => {
  const { S, T, ease, clamp, lerp, vis, sub, arrow } = JY;
  const ION = {
    Na: { t: "Na^{+}", h: "Na<sup>+</sup>", c: "aux", r: 20 }, K: { t: "K^{+}", h: "K<sup>+</sup>", c: "alt", r: 20 },
    H: { t: "H^{+}", h: "H<sup>+</sup>", c: "aH", r: 17, tc: "tH" }, Ba: { t: "Ba^{2+}", h: "Ba<sup>2+</sup>", c: "key", r: 22 },
    Cu: { t: "Cu^{2+}", h: "Cu<sup>2+</sup>", c: "main", r: 22 }, Ag: { t: "Ag^{+}", h: "Ag<sup>+</sup>", c: "alt", r: 20 },
    Cl: { t: "Cl^{−}", h: "Cl<sup>−</sup>", c: "aCl", r: 21 }, OH: { t: "OH^{−}", h: "OH<sup>−</sup>", c: "aO", r: 21 },
    CO3: { t: "CO_{3}^{2−}", h: "CO<sub>3</sub><sup>2−</sup>", c: "aC", r: 25 }, SO4: { t: "SO_{4}^{2−}", h: "SO<sub>4</sub><sup>2−</sup>", c: "alt", r: 25 },
    NO3: { t: "NO_{3}^{−}", h: "NO<sub>3</sub><sup>−</sup>", c: "main", r: 24 }
  };
  const CATS = ["Na", "K", "H", "Ba", "Cu", "Ag"];
  const PPT = { white: "#F2F3EE", blue: "#4A86D6" };
  /* 每个反应：两种溶液、混合后离子在 3×5 格子里的位置（“离子.组”表示会结合在一起的一组）、产物 */
  const RX = {
    NaOH_HCl: { A: ["氢氧化钠溶液", "NaOH", ["Na", "OH"]], B: ["稀盐酸", "HCl", ["H", "Cl"]], kind: "water",
      grid: [["Na", "H.a", "OH.a", "Cl", ""], ["Cl", "", "Na", "OH.b", "H.b"], ["H.c", "OH.c", "Cl", "", "Na"]],
      pairs: [["NaCl", "易溶于水，仍是离子", 0], ["H_{2}O", "是水", 1]], prod: "H_{2}O", prodH: "水（H<sub>2</sub>O）",
      eq: ["NaOH + HCl", "NaCl + H_{2}O"], phen: "无明显现象（可借助酚酞判断）", get: ["水"], getH: "水" },
    Na2CO3_HCl: { A: ["碳酸钠溶液", "Na_{2}CO_{3}", ["Na", "CO3"]], B: ["稀盐酸", "HCl", ["H", "Cl"]], kind: "gas",
      grid: [["Na", "H.a", "CO3.a", "H.a", "Cl"], ["Cl", "Na", "Cl", "Na", ""], ["H.b", "CO3.b", "H.b", "Na", "Cl"]],
      pairs: [["NaCl", "易溶于水，仍是离子", 0], ["H_{2}CO_{3}", "分解成 H_{2}O 和 CO_{2}", 1]], prod: "CO_{2}", prodH: "二氧化碳气体和水",
      eq: ["Na_{2}CO_{3} + 2HCl", "2NaCl + H_{2}O + CO_{2}↑"], phen: "产生大量气泡", get: ["气体", "水"], getH: "气体（CO<sub>2</sub>）和水" },
    BaCl2_Na2SO4: { A: ["氯化钡溶液", "BaCl_{2}", ["Ba", "Cl"]], B: ["硫酸钠溶液", "Na_{2}SO_{4}", ["Na", "SO4"]], kind: "ppt", ppt: "white",
      grid: [["Cl", "Ba.a", "SO4.a", "Na", ""], ["Na", "Cl", "", "Na", "Cl"], ["", "Na", "SO4.b", "Ba.b", "Cl"]],
      pairs: [["BaSO_{4}", "难溶于水，是沉淀", 1], ["NaCl", "易溶于水，仍是离子", 0]], prod: "BaSO_{4}↓", pptName: "白色沉淀", prodH: "硫酸钡沉淀",
      eq: ["BaCl_{2} + Na_{2}SO_{4}", "BaSO_{4}↓ + 2NaCl"], phen: "产生白色沉淀", get: ["沉淀"], getH: "沉淀（BaSO<sub>4</sub>）" },
    CuSO4_NaOH: { A: ["硫酸铜溶液", "CuSO_{4}", ["Cu", "SO4"]], B: ["氢氧化钠溶液", "NaOH", ["Na", "OH"]], kind: "ppt", ppt: "blue", blue: true,
      grid: [["OH.a", "Cu.a", "OH.a", "Na", "SO4"], ["Na", "SO4", "", "Na", ""], ["Na", "", "OH.b", "Cu.b", "OH.b"]],
      pairs: [["Cu(OH)_{2}", "难溶于水，是沉淀", 1], ["Na_{2}SO_{4}", "易溶于水，仍是离子", 0]], prod: "Cu(OH)_{2}↓", pptName: "蓝色沉淀", prodH: "氢氧化铜沉淀",
      eq: ["CuSO_{4} + 2NaOH", "Cu(OH)_{2}↓ + Na_{2}SO_{4}"], phen: "产生蓝色沉淀", get: ["沉淀"], getH: "沉淀（Cu(OH)<sub>2</sub>）" },
    AgNO3_NaCl: { A: ["硝酸银溶液", "AgNO_{3}", ["Ag", "NO3"]], B: ["氯化钠溶液", "NaCl", ["Na", "Cl"]], kind: "ppt", ppt: "white",
      grid: [["NO3", "Ag.a", "Cl.a", "Na", ""], ["Na", "", "NO3", "Cl.b", "Ag.b"], ["Ag.c", "Cl.c", "Na", "NO3", ""]],
      pairs: [["AgCl", "难溶于水，是沉淀", 1], ["Na\u200bNO_{3}", "易溶于水，仍是离子", 0]], prod: "AgCl↓", pptName: "白色沉淀", prodH: "氯化银沉淀",
      eq: ["AgNO_{3} + NaCl", "AgCl↓ + Na\u200bNO_{3}"], phen: "产生白色沉淀", get: ["沉淀"], getH: "沉淀（AgCl）" },
    NaCl_KNO3: { A: ["氯化钠溶液", "NaCl", ["Na", "Cl"]], B: ["硝酸钾溶液", "KNO_{3}", ["K", "NO3"]], kind: "none",
      grid: [["Na", "NO3", "K", "Cl", ""], ["Cl", "K", "", "Na", "NO3"], ["NO3", "Na", "Cl", "", "K"]],
      pairs: [["Na\u200bNO_{3}", "易溶于水，仍是离子", 0], ["KCl", "易溶于水，仍是离子", 0]], phen: "无明显变化", get: [], getH: "" }
  };
  const fH = s => s.replace(/_\{([^}]*)\}/g, "<sub>$1</sub>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>");
  const CB = { cx: 480, top: 100, w: 400, h: 330 };              // 混合后的大烧杯
  const SIDE = [{ cx: 170 }, { cx: 790 }], ST = 130, SW = 230, SH = 250;

  /* 由参数算出所有离子：从哪里来（左 / 右烧杯）、混合后在哪、属于哪一组 */
  function build(P){
    const R = RX[P.rxn], ions = [], groups = {};
    R.grid.forEach((row, ri) => row.forEach((tok, ci) => { if (!tok) return; const [e, gid] = tok.split(".");
      const it = { e, mx: CB.cx + (ci - 2) * 72, my: 190 + ri * 68, g: gid || null, src: R.A[2].includes(e) ? 0 : 1 };
      ions.push(it); if (gid) (groups[gid] = groups[gid] || []).push(it); }));
    // 左右烧杯里的位置：阳离子、阴离子按比例交错，3 列
    [0, 1].forEach(sd => {
      const [cat, an] = (sd === 0 ? R.A : R.B)[2], cs = ions.filter(i => i.src === sd && i.e === cat), as = ions.filter(i => i.src === sd && i.e === an), seq = [];
      for (let c = 0, a = 0; c + a < cs.length + as.length;){ if (c < cs.length && (c * as.length <= a * cs.length || a >= as.length)) seq.push(cs[c++]); else seq.push(as[a++]); }
      const n = seq.length, rows = Math.ceil(n / 3);
      seq.forEach((it, i) => { const r = Math.floor(i / 3), inRow = r === rows - 1 && n % 3 ? n % 3 : 3, c = i % 3;
        it.sx = SIDE[sd].cx + (c - (inRow - 1) / 2) * 68; it.sy = 210 + r * 64; });
    });
    // 每组：结合后的样子和去处
    const gl = Object.keys(groups).sort().map(k => groups[k]);
    gl.forEach((mem, gi) => {
      const mid = [mem.reduce((s, i) => s + i.mx, 0) / mem.length, mem.reduce((s, i) => s + i.my, 0) / mem.length];
      // 紧挨着排成一行
      const order = mem.slice().sort((p, q) => p.mx - q.mx), wsum = order.reduce((s, i) => s + 2 * ION[i.e].r, 0);
      let x = mid[0] - wsum / 2; order.forEach(i => { i.cx = x + ION[i.e].r; i.cy = mid[1]; x += 2 * ION[i.e].r; });
      mem.mid = mid; mem.w = wsum;
    });
    if (R.kind === "ppt"){ const tot = gl.reduce((s, m) => s + m.w, 0) + (gl.length - 1) * 16; let x = CB.cx - tot / 2;
      gl.forEach(m => { m.bx = x + m.w / 2; m.by = CB.top + CB.h - 34; x += m.w + 16; }); }
    if (R.kind === "gas") gl.forEach((m, gi) => { m.gx = CB.cx + (gi - (gl.length - 1) / 2) * 140; m.gy = 66; });
    const spect = ions.filter(i => !i.g);
    return { R, ions, gl, spect };
  }

  /* ---------- 画法 ---------- */
  function beaker(g, cx, top, w, h, o = {}){
    const x0 = cx - w / 2, x1 = cx + w / 2, b = top + h, gg = S(g, "g", { opacity: o.opacity });
    if (o.level != null){ S(gg, "rect", { x: x0 + 2, y: o.level, width: w - 4, height: b - o.level - 2, rx: 8, fill: "liquid" });
      if (o.tint > 0) S(gg, "rect", { x: x0 + 2, y: o.level, width: w - 4, height: b - o.level - 2, rx: 8, fill: o.tintCol, opacity: o.tint }); }
    S(gg, "path", { d: `M${x0 - 9} ${top - 7} Q${x0} ${top - 4} ${x0} ${top + 6} L${x0} ${b - 12} Q${x0} ${b} ${x0 + 12} ${b} L${x1 - 12} ${b} Q${x1} ${b} ${x1} ${b - 12} L${x1} ${top + 6} Q${x1} ${top - 4} ${x1 + 9} ${top - 7}`,
      fill: "none", stroke: "ink", "stroke-width": 2.8, "stroke-linejoin": "round", "stroke-linecap": "round" });
    return gg;
  }
  function ion(g, e, x, y, o = {}){
    const I = ION[e], gg = S(g, "g", { opacity: o.opacity });
    S(gg, "circle", { cx: x, cy: y, r: I.r, fill: I.c, stroke: "ink", "stroke-width": 1.8 });
    T(gg, x, y + 5, I.t, { size: 15, anchor: "middle", weight: 600, fill: I.tc || "tX", halo: false });
  }
  function atom(g, e, x, y, r, o){
    S(g, "circle", { cx: x, cy: y, r, fill: "a" + e, stroke: "ink", "stroke-width": 1.8, opacity: o });
    T(g, x, y + 5.5, e, { size: 15, anchor: "middle", weight: 600, fill: e === "H" ? "tH" : "tX", halo: false, opacity: o });
  }
  const water = (g, x, y, o) => { atom(g, "H", x - 22, y + 13, 13, o); atom(g, "H", x + 22, y + 13, 13, o); atom(g, "O", x, y - 3, 17, o); };
  const co2 = (g, x, y, o) => { atom(g, "O", x - 30, y, 16, o); atom(g, "O", x + 30, y, 16, o); atom(g, "C", x, y, 16, o); };
  function equation(g, cx, y, left, right, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), size = o.size || 28;
    const a = T(gg, 0, y, left, { size, weight: 600, halo: false }); let x = a.getComputedTextLength() + 12;
    if (right == null){   // 不反应：箭头上打叉
      arrow(gg, x, y - size * 0.32, x + 70, y - size * 0.32, "aux", 2.6);
      S(gg, "line", { x1: x + 26, y1: y - size * 0.32 - 12, x2: x + 44, y2: y - size * 0.32 + 12, stroke: "key", "stroke-width": 3.2, "stroke-linecap": "round" });
      S(gg, "line", { x1: x + 44, y1: y - size * 0.32 - 12, x2: x + 26, y2: y - size * 0.32 + 12, stroke: "key", "stroke-width": 3.2, "stroke-linecap": "round" });
      x += 84; const b = T(gg, x, y, "不反应", { size, weight: 600, fill: "key", halo: false }); x += b.getComputedTextLength();
    } else {
      S(gg, "line", { x1: x, y1: y - size * 0.42, x2: x + 46, y2: y - size * 0.42, stroke: "ink", "stroke-width": 2.4 });
      S(gg, "line", { x1: x, y1: y - size * 0.2, x2: x + 46, y2: y - size * 0.2, stroke: "ink", "stroke-width": 2.4 }); x += 58;
      const b = T(gg, x, y, right, { size, weight: 600, halo: false }); x += b.getComputedTextLength();
    }
    gg.setAttribute("transform", `translate(${cx - x / 2},0)`);
  }

  return {
    id: "chem-metathesis", subject: "化学", module: "盐和化肥", title: "复分解反应发生的条件",
    desc: "选一组溶液混合，用离子图演示复分解反应：两种化合物交换成分，离子结合成沉淀、气体或水而离开溶液，其余离子留下；氯化钠与硝酸钾混合时没有离子结合，不发生反应。",
    kps: ["复分解反应", "复分解反应发生的条件", "常见沉淀的颜色", "离子共存", "中和反应的实质"],
    params: [
      { key: "rxn", label: "混合的两种溶液", values: ["NaOH_HCl", "Na2CO3_HCl", "BaCl2_Na2SO4", "CuSO4_NaOH", "AgNO3_NaCl", "NaCl_KNO3"],
        names: ["氢氧化钠与盐酸", "碳酸钠与盐酸", "氯化钡与硫酸钠", "硫酸铜与氢氧化钠", "硝酸银与氯化钠", "氯化钠与硝酸钾"] } ],
    presets: [
      { name: "生成沉淀：BaCl₂ + Na₂SO₄", p: { rxn: "BaCl2_Na2SO4" } },
      { name: "生成气体：Na₂CO₃ + HCl", p: { rxn: "Na2CO3_HCl" } },
      { name: "生成水：NaOH + HCl", p: { rxn: "NaOH_HCl" } },
      { name: "蓝色沉淀：CuSO₄ + NaOH", p: { rxn: "CuSO4_NaOH" } },
      { name: "白色沉淀：AgNO₃ + NaCl", p: { rxn: "AgNO3_NaCl" } },
      { name: "不反应：NaCl + KNO₃", p: { rxn: "NaCl_KNO3" } } ],
    stepNames: ["两种溶液", "混合", "交换成分", "离开溶液", "留下的离子", "方程式和现象", "反应条件"],
    caption(P, s){
      const { R, gl, spect } = build(P), ih = e => ION[e].h, A = R.A, B = R.B;
      const spE = [...new Set(spect.map(i => i.e))], none = R.kind === "none";
      const comb = gl.length ? [...new Set(gl[0].map(i => i.e))].sort((p, q) => CATS.indexOf(q) - CATS.indexOf(p)) : [];
      switch (s){
        case 0: return `溶液里的溶质以离子形式存在：${A[0]}中有 ${ih(A[2][0])} 和 ${ih(A[2][1])}，${B[0]}中有 ${ih(B[2][0])} 和 ${ih(B[2][1])}。`;
        case 1: return `把两种溶液混合，四种离子在同一份溶液里自由运动。`;
        case 2: return `两种化合物<b>互相交换成分</b>，可能组成 ${fH(R.pairs[0][0])} 和 ${fH(R.pairs[1][0])}。` + (none ? `它们都<b>易溶于水</b>。` : `其中 ${fH(R.pairs.find(p => p[2])[0])} ${R.pairs.find(p => p[2])[1].replace(/_\{([^}]*)\}/g, "<sub>$1</sub>")}。`);
        case 3: return R.kind === "ppt" ? `${comb.map(ih).join(" 与 ")} 结合成<b>${R.prodH}</b>，沉到底部，离开了溶液。`
          : R.kind === "water" ? `H<sup>+</sup> 与 OH<sup>−</sup> 结合成<b>水分子</b>，离子变少了。这就是中和反应的实质。`
          : R.kind === "gas" ? `2 个 H<sup>+</sup> 与 1 个 CO<sub>3</sub><sup>2−</sup> 结合成碳酸，碳酸立即分解成水和<b>二氧化碳</b>，气体逸出。`
          : `交换后的物质都易溶于水，离子<b>没有结合</b>，没有任何粒子离开溶液。`;
        case 4: return none ? `四种离子都还在溶液里，和混合前一样，所以<b>没有发生反应</b>。` : `${spE.map(ih).join(" 和 ")} 没有参加反应，<b>仍留在溶液中</b>。`;
        case 5: return none ? `氯化钠与硝酸钾<b>不能发生复分解反应</b>，混合后无明显变化。` : `写成化学方程式。现象：<b>${R.phen}</b>。`;
        default: return none ? `复分解反应发生的条件：生成物中有<b>沉淀、气体或水</b>。这里一样也没有，所以不反应。` : `复分解反应发生的条件：生成物中有<b>沉淀、气体或水</b>。这里生成了${R.getH}，所以反应能发生。`;
      }
    },
    draw(g, P, s, k){
      const { R, ions, gl, spect } = build(P), none = R.kind === "none";
      T(g, 24, 38, "复分解反应发生的条件", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
      const mix = ease(sub(a1, 0.15, 0.85)), sideO = 1 - sub(a1, 0, 0.5), cbO = sub(a1, 0.1, 0.5);
      const cuBlue = R.blue ? "#5B9BE0" : null;
      // 两个原来的烧杯
      if (sideO > 0) [R.A, R.B].forEach((X, sd) => {
        const cx = SIDE[sd].cx, op = sub(a0, sd * 0.3, 0.4 + sd * 0.3) * sideO; if (op <= 0) return;
        beaker(g, cx, ST, SW, SH, { level: ST + 44, opacity: op, tint: X[1] === "CuSO_{4}" ? 0.6 : 0, tintCol: cuBlue });
        T(g, cx, ST + SH + 32, X[0], { size: 20, anchor: "middle", halo: false, opacity: op });
        T(g, cx, ST + SH + 60, X[1], { size: 20, anchor: "middle", weight: 600, halo: false, opacity: op });
      });
      if (sideO > 0 && a0 > 0) T(g, 480, 275, "+", { size: 44, anchor: "middle", fill: "aux", weight: 600, halo: false, opacity: sub(a0, 0.3, 0.6) * sideO });
      // 混合后的烧杯
      const tint = R.blue ? 0.38 * (1 - ease(sub(a3, 0.2, 1))) : 0;
      if (cbO > 0) beaker(g, CB.cx, CB.top, CB.w, CB.h, { level: CB.top + 42, opacity: cbO, tint, tintCol: cuBlue });
      // 沉淀堆
      const fall = R.kind === "ppt" ? ease(sub(a3, 0.5, 1)) : 0;
      if (fall > 0){
        const x0 = gl[0].bx - gl[0].w / 2 - 14, x1 = gl[gl.length - 1].bx + gl[gl.length - 1].w / 2 + 14, yb = CB.top + CB.h - 3;
        S(g, "path", { d: `M${x0} ${yb} Q${x0 + 6} ${yb - 50} ${(x0 + x1) / 2} ${yb - 54} Q${x1 - 6} ${yb - 50} ${x1} ${yb} Z`, fill: PPT[R.ppt], stroke: "ink", "stroke-width": 1.4, opacity: fall * 0.95 });
      }
      // 第 3 步：要结合的离子圈出来
      if (a2 > 0 && !none){ const fade = 1 - sub(a3, 0, 0.3);
        gl.forEach(m => S(g, "ellipse", { cx: m.mid[0], cy: m.mid[1], rx: m.length === 3 ? 112 : 70, ry: 34, fill: "none", stroke: "key", "stroke-width": 2.4, "stroke-dasharray": "7 5", opacity: sub(a2, 0.3, 0.8) * fade })); }
      // 离子
      const go = sub(a3, 0, 0.5), merge = sub(a3, 0.4, 0.65);
      ions.forEach((it, i) => {
        const appear = sub(a0, (it.src ? 0.3 : 0) + 0.1, (it.src ? 0.3 : 0) + 0.4 + (i % 5) * 0.04);
        if (appear <= 0) return;
        let x = lerp(it.sx, it.mx, mix), y = lerp(it.sy, it.my, mix) - Math.sin(Math.PI * mix) * 60 * (it.src ? 1 : 0.7), o = appear;
        if (it.g && a3 > 0){
          const m = gl.find(mm => mm.includes(it));
          x = lerp(it.mx, it.cx, ease(go)); y = lerp(it.my, it.cy, ease(go));
          if (R.kind === "ppt"){ x += (m.bx - m.mid[0]) * fall; y += (m.by - m.mid[1]) * fall; }
          else o = 1 - merge;
        }
        if (o > 0.01) ion(g, it.e, x, y, { opacity: o });
      });
      // 生成的分子
      if (merge > 0 && R.kind === "water") gl.forEach(m => water(g, m.mid[0], m.mid[1], merge));
      if (merge > 0 && R.kind === "gas"){
        const up = ease(sub(a3, 0.55, 1));
        gl.forEach(m => { water(g, m.mid[0], m.mid[1] + 6, merge); co2(g, lerp(m.mid[0], m.gx, up), lerp(m.mid[1] - 30, m.gy, up), merge); });
        if (up > 0.5){ const m = gl[gl.length - 1]; T(g, m.gx + 54, m.gy + 7, "CO_{2}↑", { size: 21, weight: 600, fill: "key", halo: false, opacity: sub(up, 0.5, 1) }); }
      }
      // 留下的离子
      if (a4 > 0) (none ? ions : spect).forEach(it => S(g, "circle", { cx: it.mx, cy: it.my, r: ION[it.e].r + 6, fill: "none", stroke: "ok", "stroke-width": 2.4, "stroke-dasharray": "5 4", opacity: a4 }));
      // 右栏：交换成分
      if (a2 > 0){
        const gg = S(g, "g", { opacity: sub(a2, 0, 0.5) }), x = 712;
        T(gg, x, 132, "交换成分后：", { size: 19, weight: 600, halo: false });
        R.pairs.forEach(([f, d, hit], i) => { const y = 172 + i * 64, op = sub(a2, 0.2 + i * 0.25, 0.5 + i * 0.25);
          T(gg, x, y, f, { size: 23, weight: 600, fill: hit ? "key" : "ink", halo: false, opacity: op });
          T(gg, x, y + 25, d, { size: 17, fill: hit ? "key" : "aux", halo: false, opacity: op }); });
      }
      if (a3 > 0){
        const op = sub(a3, 0.7, 1);
        if (R.kind === "ppt"){ const m = gl[gl.length - 1], xr = m.bx + m.w / 2 + 12, y = CB.top + CB.h - 28;
          S(g, "line", { x1: xr, y1: y, x2: 706, y2: y, stroke: "aux", "stroke-width": 1.4, opacity: op });
          T(g, 712, y - 4, R.prod, { size: 21, weight: 600, fill: "key", halo: false, opacity: op });
          T(g, 712, y + 22, R.pptName, { size: 18, fill: "key", halo: false, opacity: op }); }
        else if (R.kind === "water") T(g, 712, 330, "H^{+} + OH^{−} → H_{2}O", { size: 20, weight: 600, fill: "key", halo: false, opacity: op });
        else if (R.kind === "none") T(g, 712, 330, "没有离子结合", { size: 20, weight: 600, fill: "key", halo: false, opacity: op });
      }
      if (a4 > 0){
        const spE = [...new Set((none ? ions : spect).map(i => i.e))], y = R.kind === "ppt" ? 316 : R.kind === "gas" ? 330 : 372;
        T(g, 712, y, spE.map(e => ION[e].t).join("、"), { size: 20, weight: 600, fill: "ok", halo: false, opacity: a4 });
        T(g, 712, y + 25, none ? "都还在溶液中" : "仍留在溶液中", { size: 18, fill: "ok", halo: false, opacity: a4 });
      }
      // 方程式、现象
      if (a5 > 0){
        equation(g, 480, 494, none ? R.A[1] + " + " + R.B[1] : R.eq[0], none ? null : R.eq[1], { opacity: sub(a5, 0, 0.6) });
        T(g, 480, 534, "现象：" + R.phen, { size: 20, anchor: "middle", fill: "key", weight: 600, halo: false, opacity: sub(a5, 0.4, 1) });
      }
      // 条件
      if (a6 > 0){
        const gg = S(g, "g", { opacity: sub(a6, 0, 0.5) }), x0 = 24, y0 = 112;
        S(gg, "rect", { x: x0, y: y0, width: 236, height: 214, rx: 10, fill: "soft", stroke: "aux", "stroke-width": 1.4 });
        T(gg, x0 + 16, y0 + 34, "发生的条件", { size: 21, weight: 600, fill: "main", halo: false });
        T(gg, x0 + 16, y0 + 70, "生成物中有：", { size: 18, halo: false });
        ["沉淀", "气体", "水"].forEach((w, i) => { const hit = R.get.includes(w), bx = x0 + 16 + i * 70;
          S(gg, "rect", { x: bx, y: y0 + 86, width: 60, height: 38, rx: 8, fill: hit ? "keyS" : "bg", stroke: hit ? "key" : "aux", "stroke-width": hit ? 2.6 : 1.4 });
          T(gg, bx + 30, y0 + 112, w, { size: 19, anchor: "middle", weight: 600, fill: hit ? "key" : "ink", halo: false }); });
        T(gg, x0 + 16, y0 + 152, "（至少有一种）", { size: 16, fill: "aux", halo: false });
        T(gg, x0 + 16, y0 + 188, none ? "这里都没有 → 不反应" : "这里有 → 能反应", { size: 19, weight: 600, fill: none ? "key" : "ok", halo: false, opacity: sub(a6, 0.4, 1) });
        T(g, 480, 574, "复分解反应：两种化合物互相交换成分，生成另外两种化合物", { size: 19, anchor: "middle", fill: "ok", weight: 600, halo: false, opacity: sub(a6, 0.3, 1) });
      }
    }
  };
})());
