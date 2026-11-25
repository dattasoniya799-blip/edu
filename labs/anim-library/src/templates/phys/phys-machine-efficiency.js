/* 机械效率：滑轮组或斜面。由 G、h、F、s 算出 W有、W总、W额、η，并用条形图比较 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, seg, arc, dot, pulse } = JY;
  const YC = 66, R = 20, X0 = 160, LW = 56, LH = 56, GW = 24, GH = 30, SMAX = 190;
  const RX = 500, BX = RX + 56, BL = 260;                          // 右栏左边、条形图起点、总功条长度
  const eqN = x => (Math.abs(x * 10 - Math.round(x * 10)) > 1e-6 ? "≈ " : "= ") + num(x, 1);
  const fmtP = x => { const v = x * 100, r = Math.round(v * 10) / 10; return (Math.abs(v - r) > 1e-6 ? "≈ " : "= ") + num(r, 1) + "%"; };

  function derive(P){
    const pul = P.machine === "pulley", n = pul ? P.n : 1, s = pul ? P.n * P.h : P.L;
    const Wy = P.G * P.h, Wt = P.F * s, We = Wt - Wy, eta = Wy / Wt;
    const sc = 70 / Math.max(P.G, P.F);
    return { pul, n, s, Wy, Wt, We, eta, f: pul ? 0 : We / P.L, LG: P.G * sc, LF: P.F * sc, sc };
  }

  /* 滑轮组：n 为偶数时绳头系在定滑轮上、向下拉；n 为奇数时系在动滑轮上、向上拉。t 是上升进度 */
  function pulleyGeom(P, d, t){
    const n = P.n, tieFixed = n % 2 === 0, up = !tieFixed, c = i => X0 + 2 * R * i;
    const hpx = Math.min(SMAX / n, 110), yF = 120, yM = (up ? 360 : 320) - hpx * t, yH = up ? 320 - n * hpx * t : 216 + n * hpx * t;
    const nw = tieFixed ? n : n - 1, rope = [], fixed = [], mov = [];
    let atTop = tieFixed;
    for (let i = 0; i < nw; i++){
      const y0 = atTop ? yF : yM, y1 = atTop ? yM : yF;
      rope.push({ L: 1, a: [c(i), y0], b: [c(i), y1] });
      if (atTop){ mov.push([c(i) + R, yM]); rope.push({ A: 1, c: [c(i) + R, yM], r: R, a0: 180, a1: 0 }); }
      else { fixed.push([c(i) + R, yF]); rope.push({ A: 1, c: [c(i) + R, yF], r: R, a0: 180, a1: 360 }); }
      atTop = !atTop;
    }
    const hx = c(nw);
    rope.push({ L: 1, a: [hx, atTop ? yM : yF], b: [hx, up ? yH + GH / 2 : yH - GH / 2] });
    const tie = tieFixed ? [c(0), yF] : [c(0), yM];
    const fx = fixed.map(p => p[0]).concat(tieFixed ? [tie[0]] : []), mx = mov.map(p => p[0]).concat(tieFixed ? [] : [tie[0]]);
    const fbar = [Math.min(...fx), Math.max(...fx)], mbar = [Math.min(...mx), Math.max(...mx)], lx = (mbar[0] + mbar[1]) / 2;
    const ceil = [fbar[0] - 40, up ? Math.min(fbar[1] + 40, hx - 18) : fbar[1] + 40];
    return { rope, fixed, mov, tie, fbar, mbar, ceil, yF, yM, hpx, spx: n * hpx, up,
      load: { x: lx, top: yM + R + 30 }, hand: { x: hx, y: yH } };
  }
  /* 斜面：底端 A、顶端 B、直角顶点 C；u 是物体沿斜面走过的比例 */
  function inclineGeom(P, u){
    const sin = P.h / P.L, cos = Math.sqrt(1 - sin * sin), Lp = Math.min(280 / cos, 300 / sin, (300 - 90 * sin) / cos), b = 40;   // 外侧还要放 L 的标注
    const A = [330 - Lp * cos, 500], B = [A[0] + Lp * cos, A[1] - Lp * sin], C = [B[0], A[1]], e = [cos, -sin], nr = [-sin, -cos];
    const at = (p, k1, k2) => [p[0] + e[0] * k1 + nr[0] * k2, p[1] + e[1] * k1 + nr[1] * k2];
    const P0 = at(A, (Lp - b) * u, 0), box = [P0, at(P0, b, 0), at(P0, b, b), at(P0, 0, b)];
    return { sin, cos, Lp, b, A, B, C, e, nr, at, box, ctr: at(P0, b / 2, b / 2), foot: at(P0, b / 2, 0) };
  }
  function piece(g, p, color, w){
    if (p.L) seg(g, p.a, p.b, { color, width: w || 3 });
    else arc(g, p.c, p.r, p.a0, p.a1, { color, width: w || 3 });
  }
  function bracketV(g, x, y1, y2, col){
    if (Math.abs(y2 - y1) < 1) return;
    seg(g, [x, y1], [x, y2], { color: col, width: 2 });
    [y1, y2].forEach(y => seg(g, [x - 6, y], [x + 6, y], { color: col, width: 2 }));
  }

  return {
    id: "phys-machine-efficiency", subject: "物理", module: "简单机械", title: "机械效率",
    desc: "给出机械（滑轮组或斜面）、物重 G、提升高度 h、拉力 F 和绳子段数 n（或斜面长 L），算有用功、总功、额外功和机械效率 η，并用条形图比较。做机械效率计算题时用。",
    kps: ["有用功、额外功、总功", "机械效率 η = W有/W总", "滑轮组的机械效率", "斜面的机械效率", "提高机械效率的方法"],
    params: [
      { key: "machine", label: "机械", values: ["pulley", "incline"], names: ["滑轮组", "斜面"] },
      { key: "G", label: "物重 G", min: 200, max: 2000, step: 50, unit: "N" },
      { key: "h", label: "提升高度 h（斜面高）", min: 0.5, max: 3, step: 0.5, unit: "m" },
      { key: "F", label: "拉力 F", min: 100, max: 1000, step: 10, unit: "N" },
      { key: "n", label: "绳子段数 n（滑轮组用）", min: 2, max: 4, step: 1, optional: true },
      { key: "L", label: "斜面长 L（斜面用）", min: 2, max: 10, step: 0.5, unit: "m", optional: true } ],
    presets: [
      { name: "滑轮组（n = 3）", p: { machine: "pulley", G: 600, h: 2, F: 250, n: 3 } },
      { name: "斜面", p: { machine: "incline", G: 1000, h: 1, F: 300, L: 5 } },
      { name: "滑轮组（n = 2，效率较低）", p: { machine: "pulley", G: 200, h: 1, F: 160, n: 2 } },
      { name: "滑轮组（n = 4）", p: { machine: "pulley", G: 1800, h: 1.5, F: 500, n: 4 } },
      { name: "很陡的斜面", p: { machine: "incline", G: 500, h: 3, F: 400, L: 4 } },
      { name: "填错的例子（有用功大于总功）", p: { machine: "pulley", G: 600, h: 2, F: 150, n: 3 }, bad: true } ],
    validate(P){
      if (P.machine === "pulley"){
        if (P.n == null) return "滑轮组要给出承担物重的绳子段数 n（2~4）。";
        if (P.n % 1) return `绳子段数 n = ${num(P.n)} 必须是整数（2、3 或 4）。`;
      } else {
        if (P.L == null) return "斜面要给出斜面长 L（单位 m）。";
        if (P.L <= P.h) return `斜面长 L = ${num(P.L)} m 不大于斜面高 h = ${num(P.h)} m，这不是斜面。请让 L 大于 h。`;
        if (P.h / P.L > 0.8) return `斜面高 ${num(P.h)} m、长 ${num(P.L)} m，太陡了（h/L 超过 0.8）。请加长斜面或降低高度。`;
      }
      const d = derive(P);
      if (d.Wy >= d.Wt - 1e-9) return `有用功 Gh = ${num(d.Wy)} J ${d.Wy > d.Wt + 1e-9 ? "大于" : "等于"}总功 Fs = ${num(d.Wt)} J，机械效率会达到或超过 100%，这不可能。请增大拉力 F，或减小物重 G。`;
      if (d.eta < 0.2) return `算得机械效率只有 ${num(d.eta * 100, 1)}%，不合常理（拉力太大或物重太小）。请检查 G、F${P.machine === "pulley" ? "、n" : "、L"} 是否填对。`;
      return null;
    },
    stepNames: ["装置", "有用功", "总功", "额外功", "机械效率", "提高效率"],
    dur: [1300, 1900, 1500, 1500, 1300, 1200],
    caption(P, s){
      const d = derive(P), Wy = `<i>W</i><sub>有</sub>`, Wt = `<i>W</i><sub>总</sub>`, We = `<i>W</i><sub>额</sub>`;
      switch (s){
        case 0: return d.pul ? `用滑轮组（<i>n</i> = ${P.n}）把重 ${num(P.G)} N 的物体匀速提升 ${num(P.h)} m，绳端拉力 ${num(P.F)} N。它的机械效率是多少？`
          : `沿长 ${num(P.L)} m、高 ${num(P.h)} m 的斜面，用 ${num(P.F)} N 的拉力把重 ${num(P.G)} N 的物体匀速拉到顶端。效率是多少？`;
        case 1: return `目的是把物体提高 <i>h</i>，这部分是<b>有用功</b>：${Wy} = <i>Gh</i> = ${num(P.G)} N × ${num(P.h)} m = <b>${num(d.Wy)} J</b>。`;
        case 2: return d.pul ? `拉力做的是<b>总功</b>。绳端移动 <i>s</i> = <i>nh</i> = ${num(d.s)} m，${Wt} = <i>Fs</i> = ${num(P.F)} N × ${num(d.s)} m = <b>${num(d.Wt)} J</b>。`
          : `拉力沿斜面移动 <i>s</i> = <i>L</i> = ${num(P.L)} m，<b>总功</b> ${Wt} = <i>FL</i> = ${num(P.F)} N × ${num(P.L)} m = <b>${num(d.Wt)} J</b>。`;
        case 3: return d.pul ? `${We} = ${Wt} − ${Wy} = <b>${num(d.We)} J</b>，是提升动滑轮、克服绳重和摩擦多做的功，不想做却不得不做。`
          : `${We} = ${Wt} − ${Wy} = <b>${num(d.We)} J</b>，用来克服斜面的摩擦，摩擦力 <i>f</i> = ${We}/<i>L</i> ${eqN(d.f)} N。`;
        case 4: return `机械效率 <i>η</i> = ${Wy}/${Wt} = ${num(d.Wy)} J/${num(d.Wt)} J <b>${fmtP(d.eta)}</b>。有额外功，<i>η</i> 总小于 100%。`;
        default: return d.pul ? `提高滑轮组的效率：<b>增大物重</b>、<b>减轻动滑轮重</b>、<b>减小摩擦</b>，让有用功在总功里占得更多。`
          : `提高斜面的效率：<b>减小摩擦</b>（斜面更光滑），或在粗糙程度相同时<b>让斜面更陡</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = derive(P), a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const mt = ease(sub(a1, 0.25, 1));                                // 物体上升（沿斜面移动）的进度
      T(g, 24, 38, d.pul ? `滑轮组的机械效率（\`n\` = ${P.n}）` : "斜面的机械效率", { size: 27, fill: "main", weight: 600, halo: false });

      // ---- 右栏 ----
      const o0 = sub(a0, 0.4, 1);
      T(g, RX, 92, `物重 \`G\` = ${num(P.G)} N，${d.pul ? "提升高度" : "斜面高"} \`h\` = ${num(P.h)} m`, { size: 20, halo: false, opacity: o0 });
      T(g, RX, 122, d.pul ? `拉力 \`F\` = ${num(P.F)} N，绳端移动 \`s\` = ${P.n}\`h\` = ${num(d.s)} m` : `拉力 \`F\` = ${num(P.F)} N，斜面长 \`L\` = ${num(P.L)} m`, { size: 20, halo: false, opacity: o0 });
      if (a1 > 0) T(g, RX, 168, `\`W\`_{有} = \`Gh\` = ${num(P.G)} N × ${num(P.h)} m = ${num(d.Wy)} J`, { size: 22, fill: "ok", weight: 600, halo: false, opacity: sub(a1, 0.7, 1) });
      if (a2 > 0) T(g, RX, 204, d.pul ? `\`W\`_{总} = \`Fs\` = ${num(P.F)} N × ${num(d.s)} m = ${num(d.Wt)} J` : `\`W\`_{总} = \`FL\` = ${num(P.F)} N × ${num(P.L)} m = ${num(d.Wt)} J`,
        { size: 22, fill: "main", weight: 600, halo: false, opacity: sub(a2, 0.5, 1) });
      if (a3 > 0){
        T(g, RX, 240, `\`W\`_{额} = \`W\`_{总} − \`W\`_{有} = ${num(d.We)} J`, { size: 22, fill: "key", weight: 600, halo: false, opacity: sub(a3, 0.3, 1) });
        T(g, RX, 266, d.pul ? "（提升动滑轮、克服绳重和摩擦）" : `（克服摩擦：\`f\` = \`W\`_{额} / \`L\` ${eqN(d.f)} N）`, { size: 17, fill: "aux", halo: false, opacity: sub(a3, 0.5, 1) });
      }
      // 条形图：上面一条是总功，下面一条是有用功 + 额外功
      const ly = BL * d.eta, r1 = 286, r2 = 322, bh = 26;
      if (a2 > 0){
        const w = BL * ease(sub(a2, 0.3, 0.9)), gg = S(g, "g", {});
        T(gg, RX, r1 + 19, "`W`_{总}", { size: 20, fill: "main", halo: false, opacity: sub(a2, 0.3, 0.6) });
        S(gg, "rect", { x: BX, y: r1, width: w, height: bh, fill: "mainS", stroke: "main", "stroke-width": 2 });
        if (a2 > 0.9) T(gg, BX + (Math.abs(ly - BL / 2) < 45 ? (ly > BL / 2 ? ly / 2 : (ly + BL) / 2) : BL / 2), r1 + 19, `${num(d.Wt)} J`, { size: 17, anchor: "middle", fill: "main", halo: false, opacity: sub(a2, 0.9, 1) });
      }
      if (a1 > 0){
        const w = ly * ease(sub(a1, 0.6, 1));
        T(g, RX, r2 + 19, "`W`_{有}", { size: 20, fill: "ok", halo: false, opacity: sub(a1, 0.6, 0.8) });
        S(g, "rect", { x: BX, y: r2, width: w, height: bh, fill: "okS", stroke: "ok", "stroke-width": 2 });
        if (ly >= 74 && a1 > 0.95) T(g, BX + ly / 2, r2 + 19, `${num(d.Wy)} J`, { size: 17, anchor: "middle", fill: "ok", halo: false });
      }
      if (a3 > 0){
        const w = (BL - ly) * ease(sub(a3, 0, 0.6));
        S(g, "rect", { x: BX + ly, y: r2, width: w, height: bh, fill: "keyS", stroke: "key", "stroke-width": 2 });
        T(g, BX + BL + 10, r2 + 19, `\`W\`_{额} = ${num(d.We)} J`, { size: 18, fill: "key", halo: false, opacity: sub(a3, 0.5, 1) });
      }
      if (a4 > 0){
        T(g, RX, 390, `\`η\` = \`W\`_{有} / \`W\`_{总} = ${num(d.Wy)} J / ${num(d.Wt)} J`, { size: 22, halo: false, opacity: sub(a4, 0, 0.5) });
        T(g, RX + 24, 428, `${fmtP(d.eta)}`, { size: 30, fill: "key", weight: 600, halo: false, opacity: sub(a4, 0.4, 1) });
        // 条形图上标出有用功所占比例
        const gx = BX + ly, op = sub(a4, 0.3, 1);
        seg(g, [gx, r1 - 6], [gx, r2 + bh + 6], { color: "aux", width: 2, dash: "5 4", opacity: op });
      }
      if (a5 > 0){
        const gg = S(g, "g", { opacity: a5 }), y0 = 446;
        S(gg, "rect", { x: RX - 12, y: y0, width: 440, height: 130, rx: 8, fill: "soft" });
        S(gg, "rect", { x: RX - 12, y: y0, width: 6, height: 130, fill: "ok" });
        T(gg, RX + 8, y0 + 32, "提高机械效率的方法", { size: 22, fill: "ok", weight: 600, halo: false });
        const items = d.pul ? ["① 增大物重（多做有用功）", "② 减轻动滑轮重", "③ 减小摩擦（如加润滑油）"]
          : ["① 减小摩擦（使斜面更光滑）", "② 粗糙程度相同时，使斜面更陡", "（斜面越缓越省力，但效率越低）"];
        items.forEach((l, i) => T(gg, RX + 8, y0 + 63 + i * 28, l, { size: 19, fill: i === 2 && !d.pul ? "aux" : "ink", halo: false }));
      }

      // ---- 装置 ----
      if (d.pul) drawPulley(g, P, d, s, a0, a1, a2, a3, mt);
      else drawIncline(g, P, d, s, a0, a1, a2, a3, mt);
    }
  };

  function drawPulley(g, P, d, s, a0, a1, a2, a3, mt){
    const G0 = pulleyGeom(P, d, 0), Gt = pulleyGeom(P, d, mt), c0 = sub(a0, 0, 0.5), side = 1;
    const cg = S(g, "g", { opacity: c0 });
    S(cg, "line", { x1: Gt.ceil[0], y1: YC, x2: Gt.ceil[1], y2: YC, stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" });
    for (let x = Gt.ceil[0] + 4; x < Gt.ceil[1] - 6; x += 12) S(cg, "line", { x1: x, y1: YC, x2: x + 9, y2: YC - 10, stroke: "ink", "stroke-width": 1.6 });
    // 原来的位置
    if (a1 > 0){
      const gh = sub(a1, 0, 0.25);
      S(g, "rect", { x: G0.load.x - LW / 2, y: G0.load.top, width: LW, height: LH, rx: 3, fill: "none", stroke: "aux", "stroke-width": 2, "stroke-dasharray": "7 6", opacity: gh });
      S(g, "rect", { x: G0.hand.x - GW / 2, y: G0.hand.y - GH / 2, width: GW, height: GH, rx: 8, fill: "none", stroke: "aux", "stroke-width": 2, "stroke-dasharray": "6 5", opacity: gh });
    }
    // 支架
    const fc = (Gt.fbar[0] + Gt.fbar[1]) / 2;
    seg(cg, [fc, YC], [fc, Gt.yF], { width: 3.4 });
    seg(cg, [Gt.fbar[0], Gt.yF], [Gt.fbar[1], Gt.yF], { width: 5 });
    const mg = S(g, "g", { opacity: c0 });
    seg(mg, [Gt.mbar[0], Gt.yM], [Gt.mbar[1], Gt.yM], { width: 5 });
    seg(mg, [Gt.load.x, Gt.yM], [Gt.load.x, Gt.load.top], { width: 3.4 });
    const hl = a3 > 0 ? sub(a3, 0, 0.5) : 0;                            // 额外功：动滑轮变红
    [...Gt.fixed.map(p => [p, 0]), ...Gt.mov.map(p => [p, 1])].forEach(([p, m]) => {
      S(cg, "circle", { cx: p[0], cy: p[1], r: R, fill: "soft", stroke: "ink", "stroke-width": 2.6 });
      if (m && hl > 0) S(g, "circle", { cx: p[0], cy: p[1], r: R, fill: "keyS", stroke: "key", "stroke-width": 3, opacity: hl });
      dot(g, p, { r: 3.5, opacity: c0 });
      if (m && s === 3) pulse(g, p, a3, "key", R);
    });
    dot(g, Gt.tie, { r: 4.5, opacity: c0 });
    // 绳子
    const rg = S(g, "g", { opacity: sub(a0, 0.2, 0.8) });
    Gt.rope.forEach(p => piece(rg, p, "ink"));
    // 物体、手
    const ob = sub(a0, 0.5, 1);
    S(g, "rect", { x: Gt.load.x - LW / 2, y: Gt.load.top, width: LW, height: LH, rx: 3, fill: "obj", stroke: "ink", "stroke-width": 2.6, opacity: ob });
    const hg = S(g, "g", { opacity: ob });
    S(hg, "rect", { x: Gt.hand.x - GW / 2, y: Gt.hand.y - GH / 2, width: GW, height: GH, rx: 8, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
    T(hg, Gt.hand.x, Gt.hand.y + 6, "手", { size: 16, anchor: "middle", halo: false });
    // 重力、h
    if (a1 > 0){
      const e = easeOut(sub(a1, 0, 0.3)), lc = [Gt.load.x, Gt.load.top + LH / 2];
      dot(g, lc, { r: 4, color: "key" });
      arrow(g, lc[0], lc[1], lc[0], lc[1] + d.LG * e, "key", 3.6);
      T(g, lc[0], Math.max(lc[1] + d.LG, G0.load.top + LH) + 22, `\`G\` = ${num(P.G)} N`, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0.15, 0.35) });
      const bx = Gt.load.x - LW / 2 - 24;
      bracketV(g, bx, Gt.load.top, G0.load.top, "ok");
      T(g, bx - 10, (Gt.load.top + G0.load.top) / 2 + 6, `\`h\` = ${num(P.h)} m`, { size: 19, anchor: "end", fill: "ok", weight: 600, opacity: sub(a1, 0.85, 1) });
    }
    // 拉力、s
    if (a2 > 0){
      const dir = Gt.up ? -1 : 1, hy = Gt.hand.y + dir * GH / 2, hx = Gt.hand.x, e = easeOut(sub(a2, 0, 0.5));
      arrow(g, hx, hy, hx, hy + dir * d.LF * e, "main", 3.6);
      T(g, hx + 16, hy + dir * d.LF / 2 + 6, `\`F\` = ${num(P.F)} N`, { size: 19, fill: "main", weight: 600, opacity: sub(a2, 0.3, 0.6) });
      const sx = hx + side * (GW / 2 + 22), sp = sub(a2, 0.4, 1);
      if (sp > 0){ const gg = S(g, "g", { opacity: sp });
        bracketV(gg, sx, G0.hand.y, Gt.hand.y, "main");
        T(gg, sx + 10, (G0.hand.y + Gt.hand.y) / 2 + 6, `\`s\` = ${num(d.s)} m`, { size: 19, fill: "main", weight: 600 }); }
    }
  }

  function drawIncline(g, P, d, s, a0, a1, a2, a3, mt){
    const I = inclineGeom(P, mt), { A, B, C, e, nr, at, b } = I, c0 = sub(a0, 0, 0.5);
    seg(g, [20, A[1]], [Math.min(C[0] + 60, 470), A[1]], { width: 2.4, opacity: c0 });
    JY.poly(g, [A, B, C], { fill: "soft", opacity: c0 });
    // 原来的位置
    if (a1 > 0){ const I0 = inclineGeom(P, 0); JY.poly(g, I0.box, { stroke: "aux", width: 2, dash: "7 6", opacity: sub(a1, 0, 0.25) }); }
    JY.poly(g, I.box, { fill: "obj", opacity: sub(a0, 0.4, 1) });
    // h：竖直的直角边
    if (a1 > 0){
      const op = sub(a1, 0.8, 1), bx = C[0] + 24, gg = S(g, "g", { opacity: op });
      bracketV(gg, bx, B[1], C[1], "ok");
      T(gg, bx + 10, (B[1] + C[1]) / 2 + 6, `\`h\` = ${num(P.h)} m`, { size: 19, fill: "ok", weight: 600 });
      const ec = easeOut(sub(a1, 0, 0.3));
      dot(g, I.ctr, { r: 4, color: "key" });
      arrow(g, I.ctr[0], I.ctr[1], I.ctr[0], I.ctr[1] + d.LG * ec, "key", 3.6);
      T(g, I.ctr[0], Math.max(I.ctr[1] + d.LG + 22, A[1] + 24), `\`G\` = ${num(P.G)} N`, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0.15, 0.35) });
    }
    // L：沿斜面，画在斜面外侧
    if (a2 > 0){
      const off = b + 50, p1 = at(A, 0, off), p2 = at(B, 0, off), op = sub(a2, 0.4, 1), gg = S(g, "g", { opacity: op });
      seg(gg, p1, p2, { color: "main", width: 2 });
      [[A, p1], [B, p2]].forEach(([q, p]) => seg(gg, at(q, 0, off - 7), at(q, 0, off + 7), { color: "main", width: 2 }));
      const m = at([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], 0, off + 18);
      T(gg, m[0], m[1] + 6, `\`s\` = \`L\` = ${num(P.L)} m`, { size: 19, anchor: "middle", fill: "main", weight: 600, rotate: -Math.asin(I.sin) * 180 / Math.PI });
      const ee = easeOut(sub(a2, 0, 0.5)), LF0 = Math.max(14, d.LF), fr = at(I.box[0], b, b / 2), tip = [fr[0] + e[0] * LF0 * ee, fr[1] + e[1] * LF0 * ee];
      if (ee > 0) arrow(g, fr[0], fr[1], tip[0], tip[1], "main", 3.6);        // 拉力画在绳子拉着的前表面上
      const tl = at([fr[0] + e[0] * LF0, fr[1] + e[1] * LF0], 6, 14);
      T(g, tl[0], tl[1] + 6, `\`F\` = ${num(P.F)} N`, { size: 19, fill: "main", weight: 600, opacity: sub(a2, 0.3, 0.6) });
    }
    // 摩擦力：沿斜面向下，画在接触面上
    if (a3 > 0){
      const lf = Math.max(16, d.f * d.sc) * easeOut(sub(a3, 0, 0.5)), p = at(I.box[0], 0, -4), q = [p[0] - e[0] * lf, p[1] - e[1] * lf];
      arrow(g, p[0], p[1], q[0], q[1], "alt", 3.4);
      const lf1 = Math.max(16, d.f * d.sc), ql = at([p[0] - e[0] * lf1, p[1] - e[1] * lf1], -4, 16);
      T(g, ql[0], ql[1] + 6, `\`f\` ${eqN(d.f)} N`, { size: 18, anchor: "end", fill: "alt", weight: 600, opacity: sub(a3, 0.4, 0.8) });
    }
  }
})());
