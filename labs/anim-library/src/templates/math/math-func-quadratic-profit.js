/* 利润最大问题：涨价 x 元，单件利润 × 销量 = 利润，化成二次函数，用顶点求最大值（含顶点在范围外、顶点不是整数的情形） */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, num, dot, pulse } = JY;
  const GX0 = 548, GX1 = 900, GY0 = 106, GY1 = 516;                       // 图象区
  const TX = 468, TY = 104;                                               // 表格左上角

  function build(P){
    const { c, p0, q0, d } = P, m = p0 - c;                                // m：原来的单件利润
    const A = -d, B = q0 - d * m, C = m * q0, L = q0 / d;                  // y = Ax² + Bx + C，0 ≤ x ≤ L
    const f = x => (m + x) * (q0 - d * x);
    const xv = -B / (2 * A), yv = f(xv);
    let kind, best = [];
    if (xv <= 1e-9){ kind = "edge"; best = [0]; }
    else if (Math.abs(xv - Math.round(xv)) < 1e-9){ kind = "int"; best = [Math.round(xv)]; }
    else { kind = "frac"; const lo = Math.floor(xv), hi = Math.ceil(xv), ylo = f(lo), yhi = f(hi);
      best = Math.abs(ylo - yhi) < 1e-9 ? [lo, hi] : ylo > yhi ? [lo] : [hi]; }
    const showV = kind !== "edge" || xv >= -0.5 * L;                      // 顶点在范围外太远时不画顶点
    const xa = showV ? Math.min(0, xv) : 0, xb = L, ytop = showV ? Math.max(yv, C) : C;
    const ux = (GX1 - GX0 - 60) / (xb - xa), uy = (GY1 - GY0 - 90) / ytop;
    const pl = JY.plane({ xmin: xa - 34 / ux, xmax: xb + 26 / ux, ymin: -40 / uy, ymax: ytop + 50 / uy, box: [GX0, GY0, GX1, GY1], equal: false });
    return { m, A, B, C, L, f, xv, yv, kind, best, showV, pl };
  }
  const N = v => num(v, 2);
  const term = (k, s, first) => { if (Math.abs(k) < 1e-12) return ""; const a = Math.abs(k), sg = k < 0 ? (first ? "−" : " − ") : (first ? "" : " + ");
    return sg + (a === 1 && s ? "" : N(a)) + s; };
  const polyT = b => term(b.A, "`x`^{2}", true) + term(b.B, "`x`", false) + term(b.C, "", false);
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>");
  const unitT = P => `(${N(P.p0 - P.c)} + \`x\`)`, salesT = P => `(${N(P.q0)} − ${P.d === 1 ? "" : N(P.d)}\`x\`)`;

  return {
    id: "math-func-quadratic-profit", subject: "数学", module: "函数", title: "利润最大问题",
    desc: "商品涨价 x 元后单件利润增加、销量减少，列出利润 y 关于 x 的二次函数，画图象，用顶点求最大利润；顶点不在取值范围内或不是整数时也能正确处理。用于“每涨 1 元少卖几件，定价多少利润最大”这类题。",
    kps: ["二次函数的应用（最大利润问题）", "二次函数的最值", "自变量的实际取值范围", "二次函数的图象与性质"],
    params: [
      { key: "c", label: "进价", min: 5, max: 200, step: 1, unit: "元" },
      { key: "p0", label: "原售价", min: 6, max: 300, step: 1, unit: "元" },
      { key: "q0", label: "原销量", min: 20, max: 1000, step: 10, unit: "件" },
      { key: "d", label: "每涨 1 元少卖的件数", min: 1, max: 50, step: 1, unit: "件" } ],
    presets: [
      { name: "教材例题：售价 60 元", p: { c: 40, p0: 60, q0: 300, d: 10 } },
      { name: "顶点在 x = 20", p: { c: 40, p0: 50, q0: 500, d: 10 } },
      { name: "顶点不是整数", p: { c: 30, p0: 40, q0: 210, d: 10 } },
      { name: "顶点不是整数（取较近的整数）", p: { c: 40, p0: 50, q0: 500, d: 12 } },
      { name: "顶点在范围外（不涨价最好）", p: { c: 40, p0: 80, q0: 300, d: 10 } },
      { name: "填错的例子（售价低于进价）", p: { c: 50, p0: 45, q0: 300, d: 10 }, bad: true } ],
    validate(P){
      if (P.p0 <= P.c) return `原售价 ${num(P.p0)} 元不高于进价 ${num(P.c)} 元，原来就不赚钱。请让原售价大于进价。`;
      if (P.q0 / P.d < 2) return `原销量 ${num(P.q0)} 件，每涨 1 元少卖 ${num(P.d)} 件，涨不到 2 元就卖不出去了。请加大原销量或减小每次少卖的件数。`;
      return null;
    },
    stepNames: ["利润与销量", "列出利润式", "化为二次函数", "画出图象", "顶点处最大", "结论"],
    caption(P, s){
      const b = build(P), xs = N(b.xv), L = N(b.L);
      switch (s){
        case 0: return `设每件涨价 <i>x</i> 元。每件的利润是 ${N(P.p0)} + <i>x</i> − ${N(P.c)} = ${html(unitT(P))} 元，每涨 1 元少卖 ${N(P.d)} 件，销量是 ${html(salesT(P))} 件。`;
        case 1: return `总利润 = 单件利润 × 销量，所以 <i>y</i> = ${html(unitT(P) + salesT(P))}。`;
        case 2: return `展开得 <b><i>y</i> = ${html(polyT(b))}</b>。涨价不为负、销量不为负，所以 0 ≤ <i>x</i> ≤ ${L}。`;
        case 3: return `两轴单位长度不同。<i>a</i> = ${N(b.A)} &lt; 0，图象开口向下；实线是 0 ≤ <i>x</i> ≤ ${L} 的部分，虚线不合实际。`;
        case 4: return b.kind === "edge" ? (b.xv < -1e-9 ? `顶点横坐标 ${xs} &lt; 0，不在范围内。` : `顶点横坐标是 0，正好是范围的端点。`) + `在 0 ≤ <i>x</i> ≤ ${L} 内 <i>y</i> 随 <i>x</i> 增大而减小，<b><i>x</i> = 0 时 <i>y</i> 最大，为 ${N(b.C)}</b>。`
          : `顶点横坐标 <i>x</i> = −<i>b</i>/(2<i>a</i>) = ${xs}，在范围内。<b><i>x</i> = ${xs} 时 <i>y</i> 最大，为 ${N(b.yv)}</b>。`;
        default:
          if (b.kind === "edge") return `所以不要涨价，按原价 ${N(P.p0)} 元卖，利润最大，为 <b>${N(b.C)} 元</b>。`;
          if (b.kind === "int") return `所以售价定为 ${N(P.p0)} + ${xs} = <b>${N(P.p0 + b.xv)} 元</b>时，利润最大，为 <b>${N(b.yv)} 元</b>。`;
          return `涨价取整数元，${xs} 不是整数。比较 <i>x</i> = ${Math.floor(b.xv)} 和 ${Math.ceil(b.xv)}：` + (b.best.length > 1 ? `利润相等，售价 ${N(P.p0 + b.best[0])} 元或 ${N(P.p0 + b.best[1])} 元都行，最大利润 <b>${N(b.f(b.best[0]))} 元</b>。`
            : `取 <i>x</i> = ${b.best[0]}，售价 <b>${N(P.p0 + b.best[0])} 元</b>，最大利润 <b>${N(b.f(b.best[0]))} 元</b>。`);
      }
    },
    draw(g, P, s, k){
      const b = build(P), { pl } = b, { sx, sy } = pl;
      T(g, 24, 38, "利润最大问题", { size: 27, fill: "main", weight: 600, halo: false });
      T(g, 24, 72, `进价 ${N(P.c)} 元，原售价 ${N(P.p0)} 元，原销量 ${N(P.q0)} 件，每涨 1 元少卖 ${N(P.d)} 件`, { size: 17, fill: "aux", halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);

      // ---- 左栏：式子 ----
      const LX = 30; let y = 128;
      const line = (txt, op, o = {}) => { if (op > 0) T(g, LX, y, txt, { size: o.size || 22, fill: o.fill, weight: o.weight, opacity: op, halo: false }); y += o.gap || 42; };
      line("设每件涨价 `x` 元，则", sub(a0, 0, 0.3));
      line(`单件利润：${unitT(P)} 元`, sub(a0, 0.25, 0.6), { fill: "main" });
      line(`销量：${salesT(P)} 件`, sub(a0, 0.55, 0.9), { fill: "ok", gap: 54 });
      line(`利润 \`y\` = ${unitT(P)}${salesT(P)}`, sub(a1, 0, 0.6), { size: 23 });
      line(`= ${polyT(b)}`, sub(a2, 0, 0.5), { size: 23, fill: "key", weight: 600 });
      line(`其中 0 ≤ \`x\` ≤ ${N(b.L)}`, sub(a2, 0.5, 1), { gap: 54 });
      if (b.kind === "edge"){
        line(b.xv < -1e-9 ? `顶点横坐标 ${N(b.xv)} < 0，不在范围内` : "顶点横坐标是 0，在范围的端点", sub(a4, 0, 0.5));
        line(`\`x\` = 0 时，\`y\` 最大 = ${N(b.C)}`, sub(a4, 0.5, 1), { fill: "key", weight: 600 });
        line(`答：不涨价，按 ${N(P.p0)} 元卖，利润最大`, sub(a5, 0, 0.6), { fill: "key", weight: 600 });
      } else {
        line(`\`x\` = −\`b\`/(2\`a\`) = ${N(b.xv)} 时，\`y\` 最大 = ${N(b.yv)}`, sub(a4, 0, 0.6), { fill: "key", weight: 600 });
        if (b.kind === "int") line(`答：售价 ${N(P.p0 + b.xv)} 元时，最大利润 ${N(b.yv)} 元`, sub(a5, 0, 0.6), { fill: "key", weight: 600 });
        else {
          const lo = Math.floor(b.xv), hi = Math.ceil(b.xv);
          line("涨价取整数元，比较两侧的整数：", sub(a5, 0, 0.3), { size: 20, gap: 34 });
          line(`\`x\` = ${lo} 时 \`y\` = ${N(b.f(lo))}；\`x\` = ${hi} 时 \`y\` = ${N(b.f(hi))}`, sub(a5, 0.2, 0.5), { size: 20 });
          line(b.best.length > 1 ? `答：售价 ${N(P.p0 + lo)} 元或 ${N(P.p0 + hi)} 元，最大利润 ${N(b.f(lo))} 元` : `答：售价 ${N(P.p0 + b.best[0])} 元时，最大利润 ${N(b.f(b.best[0]))} 元`,
            sub(a5, 0.5, 1), { fill: "key", weight: 600, size: b.best.length > 1 ? 20 : 22 });
        }
      }

      // ---- 右侧：列表（第 1~3 步），画图时淡出 ----
      const tOp = a0 * (1 - sub(a3, 0, 0.4));
      if (tOp > 0){
        const tg = S(g, "g", { opacity: tOp }), cw = [70, 112, 118, 162], heads = ["涨价 `x`", "单件利润", "销量", "利润 `y`"], rh = 44;
        const cx = i => TX + cw.slice(0, i).reduce((u, v) => u + v, 0) + cw[i] / 2, W = cw.reduce((u, v) => u + v, 0);
        S(tg, "rect", { x: TX, y: TY, width: W, height: rh * 5, rx: 8, fill: "soft" });
        S(tg, "line", { x1: TX, y1: TY + rh, x2: TX + W, y2: TY + rh, stroke: "aux", "stroke-width": 1.4 });
        heads.forEach((h, i) => T(tg, cx(i), TY + 29, h, { size: 18, anchor: "middle", weight: 600, halo: false }));
        [0, 1, 2].forEach((x, r) => { const op = sub(a0, 0.1 + r * 0.15, 0.4 + r * 0.15), yy = TY + rh * (r + 1) + 29;
          T(tg, cx(0), yy, String(x), { size: 19, anchor: "middle", opacity: op, halo: false });
          T(tg, cx(1), yy, N(b.m + x), { size: 19, anchor: "middle", fill: "main", opacity: op, halo: false });
          T(tg, cx(2), yy, N(P.q0 - P.d * x), { size: 19, anchor: "middle", fill: "ok", opacity: op, halo: false });
          if (a1 > 0) T(tg, cx(3), yy, N(b.f(x)), { size: 19, anchor: "middle", opacity: sub(a1, r * 0.15, 0.4 + r * 0.15), halo: false }); });
        const yy = TY + rh * 4 + 29, op = sub(a0, 0.6, 1);
        T(tg, cx(0), yy, "`x`", { size: 19, anchor: "middle", opacity: op, halo: false });
        T(tg, cx(1), yy, `${N(b.m)} + \`x\``, { size: 19, anchor: "middle", fill: "main", opacity: op, halo: false });
        T(tg, cx(2), yy, `${N(P.q0)} − ${P.d === 1 ? "" : N(P.d)}\`x\``, { size: 19, anchor: "middle", fill: "ok", opacity: op, halo: false });
        if (a1 > 0) T(tg, cx(3), yy, "?", { size: 21, anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0.5, 1), halo: false });
        T(tg, TX, TY + rh * 5 + 30, "单件利润 × 销量 = 利润", { size: 19, fill: "aux", opacity: a1, halo: false });
      }

      // ---- 图象 ----
      if (a3 > 0){
        const busyX = [], busyY = [];
        if (s >= 4 && b.showV){ busyY.push(sy(b.kind === "edge" ? b.C : b.yv)); }
        pl.grid(g, { opacity: a3 * 0.7 });
        pl.axes(g, { opacity: a3, progress: a3, xName: "`x`/元", yName: "`y`/元", busyX, busyY });
        const pg = sub(a3, 0.3, 1);
        pl.plot(g, b.f, { to: 0, color: "aux", width: 2.4, dash: "7 6", progress: pg });
        pl.plot(g, b.f, { from: b.L, color: "aux", width: 2.4, dash: "7 6", progress: pg });
        pl.plot(g, b.f, { from: 0, to: b.L, progress: pg });
        if (pg >= 1){ dot(g, [sx(0), sy(b.C)], { r: 5, color: "main" }); dot(g, [sx(b.L), sy(0)], { r: 5, color: "main" }); }
      }
      if (a4 > 0){
        const op = sub(a4, 0.2, 0.8);
        if (b.kind === "edge"){
          if (b.showV && b.xv < -1e-9){ dot(g, [sx(b.xv), sy(b.yv)], { r: 6, hollow: true, color: "aux", opacity: op });
            if (sx(0) - sx(b.xv) >= 24) T(g, sx(b.xv), sy(b.yv) - 14, "顶点", { size: 17, fill: "aux", anchor: "middle", opacity: op }); }
          pl.drop(g, 0, b.C, { toX: false, opacity: op });
          dot(g, [sx(0), sy(b.C)], { r: 7 * easeOut(a4), color: "key" });
          T(g, sx(0) + 14, sy(b.C) - 14, `最大 (0, ${N(b.C)})`, { size: 19, fill: "key", weight: 600, opacity: op });
          if (s === 4) pulse(g, [sx(0), sy(b.C)], a4);
        } else {
          pl.drop(g, b.xv, b.yv, { opacity: op });
          dot(g, [sx(b.xv), sy(b.yv)], { r: 7 * easeOut(a4), color: "key" });
          const vt = T(g, sx(b.xv), sy(b.yv) - 16, `顶点(${N(b.xv)}, ${N(b.yv)})`, { size: 19, fill: "key", weight: 600, anchor: "middle", opacity: op });
          const w = vt.getComputedTextLength(); let x = sx(b.xv); x = clamp(x, GX0 + 6 + w / 2, 950 - w / 2); vt.setAttribute("x", x);
          if (s === 4) pulse(g, [sx(b.xv), sy(b.yv)], a4);
        }
      }
      if (a5 > 0){
        if (b.kind === "frac" && pl.ux >= 14) b.best.forEach(x => dot(g, [sx(x), sy(b.f(x))], { r: 6 * easeOut(a5), hollow: true, color: "ok" }));
        const cg = S(g, "g", { opacity: sub(a5, 0.3, 1) });
        const bx = b.best[0], price = b.best.length > 1 ? `${N(P.p0 + b.best[0])} 或 ${N(P.p0 + b.best[1])}` : N(P.p0 + bx);
        const yb = b.kind === "frac" ? b.f(bx) : b.kind === "int" ? b.yv : b.C;
        S(cg, "rect", { x: 560, y: 532, width: 380, height: 50, rx: 8, fill: "okS" });
        T(cg, 750, 565, `售价 ${price} 元，最大利润 ${N(yb)} 元`, { size: 22, fill: "ok", weight: 600, anchor: "middle", halo: false });
      }
    }
  };
})());
