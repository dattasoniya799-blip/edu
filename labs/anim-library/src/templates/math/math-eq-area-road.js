/* 面积问题与一元二次方程：矩形地里修两条互相垂直的路 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, poly, pulse } = JY;
  const BX0 = 100, BY0 = 104, BW = 385, BH = 420;    // 图形区
  const PX = 578, PW = 362;                          // 右侧算式区

  function textW(s, size){
    let w = 0, m; const re = /`([^`]*)`|_\{([^}]*)\}|\^\{([^}]*)\}|([^`_^]+|[_^])/g;
    while ((m = re.exec(String(s)))){ const t = m[1] != null ? m[1] : m[2] != null ? m[2] : m[3] != null ? m[3] : m[4], f = m[2] != null || m[3] != null ? 0.68 : 1;
      for (const ch of t) w += f * (/[　-鿿＀-￯]/.test(ch) ? 1 : ch === " " ? 0.27 : 0.58); }
    return w * size;
  }
  const fitSize = (txt, size, w) => Math.max(15, Math.min(size, Math.floor(w / (textW(txt, 1) || 1))));

  function build(P){
    const { L, W, x } = P, Sg = (L - x) * (W - x), p0 = Math.round((L - x) * 0.42 * 2) / 2, q0 = Math.round((W - x) * 0.5 * 2) / 2;
    const u = Math.min(BW / L, BH / W), ox = BX0 + (BW - L * u) / 2, oy = BY0 + (BH - W * u) / 2;
    const R = (X, Y) => [ox + X * u, oy + Y * u], rect = (X, Y, w, h) => [R(X, Y), R(X + w, Y), R(X + w, Y + h), R(X, Y + h)];
    const x2 = L + W - x, cst = L * W - Sg;                // 另一个根、整理后的常数项
    return { L, W, x, Sg, p0, q0, u, R, rect, x2, cst };
  }

  function dim(g, p1, p2, side, txt, op, o = {}){
    if (op <= 0) return;
    const n = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[side], q1 = geo.add(p1, geo.mul(n, 14)), q2 = geo.add(p2, geo.mul(n, 14)), gg = S(g, "g", { opacity: op });
    seg(gg, q1, q2, { color: o.color || "aux", width: 1.6 });
    [q1, q2].forEach(q => seg(gg, geo.add(q, geo.mul(n, -6)), geo.add(q, geo.mul(n, 6)), { color: o.color || "aux", width: 1.6 }));
    const mm = geo.mid(q1, q2), z = o.size || 20, f = o.fill || "ink";
    if (side === "top") T(gg, mm[0], mm[1] - 9, txt, { size: z, anchor: "middle", fill: f });
    else if (side === "bottom") T(gg, mm[0], mm[1] + 9 + z * 0.75, txt, { size: z, anchor: "middle", fill: f });
    else if (side === "left") T(gg, mm[0] - 9, mm[1] + z * 0.35, txt, { size: z, anchor: "end", fill: f });
    else T(gg, mm[0] + 9, mm[1] + z * 0.35, txt, { size: z, anchor: "start", fill: f });
  }

  function panelSpec(B){
    const { L, W, x, Sg, x2, cst } = B, n = num;
    const Lb = (txt, o = {}) => ({ txt, size: 18, fill: "aux", gap: 28, ...o }), E = (txt, o = {}) => ({ txt, size: 25, fill: "main", gap: 38, ...o });
    return [
      [Lb(`矩形地：长 ${n(L)} m，宽 ${n(W)} m`, { fill: "ink" })],
      [Lb("修两条互相垂直、宽都是 `x` m 的路"), Lb(`剩下的草坪面积是 ${n(Sg)} m^{2}`, { fill: "ok" })],
      [Lb("把路平移到边上，草坪面积不变")],
      [Lb("草坪拼成一个矩形"), E(`长 (${n(L)} − \`x\`) m，宽 (${n(W)} − \`x\`) m`, { size: 22 })],
      [Lb("列方程"), E(`(${n(L)} − \`x\`)(${n(W)} − \`x\`) = ${n(Sg)}`, { fill: "key", weight: 600 })],
      [Lb("整理、因式分解"), E(`\`x\`^{2} − ${n(L + W)}\`x\` + ${n(cst)} = 0`, { size: 23, gap: 34 }), E(`(\`x\` − ${n(x)})(\`x\` − ${n(x2)}) = 0`, { size: 23, gap: 34 }),
        E(`\`x\`_{1} = ${n(x)}，\`x\`_{2} = ${n(x2)}`, { size: 23, gap: 34 }), E(`${n(x2)} > ${n(Math.min(L, W))}，不合题意，舍去`, { size: 20, fill: "aux", gap: 34 }),
        E(`答：路宽 ${n(x)} m`, { fill: "ok", weight: 600, size: 25 })] ];
  }

  return {
    id: "math-eq-area-road", subject: "数学", module: "方程与不等式", title: "面积问题与一元二次方程",
    desc: "长 L、宽 W 的矩形地里修两条互相垂直、宽为 x 的路，把路平移到边上，剩余草坪拼成 (L − x)(W − x) 的矩形，列一元二次方程求路宽并舍去不合题意的根。讲“修路/小路”类面积应用题时用。",
    kps: ["一元二次方程的应用（面积问题）", "图形的平移", "因式分解法解一元二次方程", "检验根是否符合实际意义"],
    params: [
      { key: "L", label: "长 L", min: 12, max: 40, step: 1, unit: "m" },
      { key: "W", label: "宽 W", min: 8, max: 30, step: 1, unit: "m" },
      { key: "x", label: "路宽 x（方程的解）", min: 1, max: 5, step: 1, unit: "m" } ],
    presets: [
      { name: "32 m × 20 m，草坪 540 m²", p: { L: 32, W: 20, x: 2 } },
      { name: "20 m × 15 m，路宽 1 m", p: { L: 20, W: 15, x: 1 } },
      { name: "路比较宽", p: { L: 24, W: 16, x: 4 } },
      { name: "接近正方形的地", p: { L: 18, W: 17, x: 3 } },
      { name: "又长又窄的地", p: { L: 40, W: 8, x: 2 } },
      { name: "填错的例子（路太宽）", p: { L: 20, W: 8, x: 4 }, bad: true } ],
    validate(P){
      if (P.x >= P.W / 2 || P.x >= P.L / 2) return `路宽 x = ${num(P.x)} m 太宽了，要比宽 W = ${num(P.W)} m 的一半小，地里才放得下路和草坪。请减小 x 或增大 W。`;
      return null;
    },
    stepNames: ["矩形地", "修两条路", "平移路", "拼成矩形", "列方程", "解方程"],
    caption(P, s){
      const B = build(P), { L, W, x, Sg, x2 } = B, n = num, I = t => `<i>${t}</i>`;
      return [
        `一块矩形空地，长 ${n(L)} m，宽 ${n(W)} m。`,
        `在地里修两条互相垂直、宽都是 ${I("x")} m 的路，剩下的种草，草坪面积是 ${n(Sg)} m<sup>2</sup>。求路宽。`,
        `把竖着的路平移到右边、横着的路平移到下边，草坪面积不变。`,
        `草坪拼成了一个矩形，长 (${n(L)} − ${I("x")}) m，宽 (${n(W)} − ${I("x")}) m。`,
        `用草坪面积列方程：<b>(${n(L)} − ${I("x")})(${n(W)} − ${I("x")}) = ${n(Sg)}</b>。`,
        `解得 ${I("x")}<sub>1</sub> = ${n(x)}，${I("x")}<sub>2</sub> = ${n(x2)}。路宽不能超过地宽 ${n(Math.min(L, W))} m，舍去 ${n(x2)}，<b>路宽 ${n(x)} m</b>。` ][s];
    },
    draw(g, P, s, k){
      const B = build(P), { L, W, x, Sg, p0, q0, u, R, rect } = B;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3);
      T(g, 24, 38, "面积问题：修路", { size: 27, fill: "main", weight: 600, halo: false });
      const eV = ease(sub(a2, 0, 0.45)), eH = ease(sub(a2, 0.55, 1));
      const p = p0 + (L - x - p0) * eV, q = q0 + (W - x - q0) * eH;           // 两条路现在的位置
      const sxR = -x * eV, syB = -x * eH;                                     // 右边、下边几块草坪的平移量

      // 地
      if (a1 <= 0) poly(g, rect(0, 0, L, W), { fill: "okS", stroke: "none", opacity: a0 });
      else {
        // 路（在下层）
        poly(g, rect(0, 0, L, W), { fill: "okS", stroke: "none", opacity: 1 - sub(a1, 0, 0.3) });
        poly(g, rect(p, 0, x, W), { fill: "soft", stroke: "aux", width: 1.6, opacity: sub(a1, 0, 0.5) });
        poly(g, rect(0, q, L, x), { fill: "soft", stroke: "aux", width: 1.6, opacity: sub(a1, 0.3, 0.8) });
        // 四块草坪（在上层，平移时盖住路）
        const seam = 1 - sub(a3, 0, 0.5), gop = sub(a1, 0.3, 0.8);
        [[0, 0, p0, q0, 0, 0], [p0 + x, 0, L - x - p0, q0, sxR, 0], [0, q0 + x, p0, W - x - q0, 0, syB], [p0 + x, q0 + x, L - x - p0, W - x - q0, sxR, syB]].forEach(([X, Y, w, h, dx, dy]) => {
          poly(g, rect(X + dx, Y + dy, w, h), { fill: "okS", stroke: "none", opacity: gop });
          poly(g, rect(X + dx, Y + dy, w, h), { stroke: "ok", width: 1.6, opacity: seam * gop });
        });
      }
      poly(g, rect(0, 0, L, W), { stroke: "ink", width: 2.6, opacity: a0 });
      if (a1 > 0 && a3 <= 0 && x * u >= 22)   // 路够宽时写个“路”字
        T(g, ...geo.add(R(p + x / 2, q0 / 2), [0, 7]), "路", { size: 18, anchor: "middle", fill: "aux", halo: false, opacity: sub(a1, 0.4, 0.8) });
      if (a3 > 0){ poly(g, rect(0, 0, L - x, W - x), { stroke: "key", width: 3.6, opacity: sub(a3, 0.3, 0.8) });
        T(g, ...geo.add(R((L - x) / 2, (W - x) / 2), [0, 9]), `${num(Sg)} m^{2}`, { size: 24, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.5, 1) });
        if (s === 3) pulse(g, R((L - x) / 2, (W - x) / 2), sub(a3, 0.3, 0.9), "key", 16); }

      // 尺寸
      const op0 = sub(a0, 0.4, 1);
      dim(g, R(0, W), R(L, W), "bottom", `${num(L)} m`, op0);
      dim(g, R(0, 0), R(0, W), "left", `${num(W)} m`, op0);
      dim(g, R(p, 0), R(p + x, 0), "top", "`x`", sub(a1, 0.4, 0.8), { color: "key", fill: "key" });
      dim(g, R(L, q), R(L, q + x), "right", "`x`", sub(a1, 0.6, 1), { color: "key", fill: "key" });
      dim(g, R(0, 0), R(L - x, 0), "top", `${num(L)} − \`x\``, sub(a3, 0.5, 1));
      dim(g, R(L, 0), R(L, W - x), "right", `${num(W)} − \`x\``, sub(a3, 0.5, 1));

      // 右侧算式
      let y = 92;
      panelSpec(B).forEach((ls, i) => { const op = vis(s, k, i);
        ls.forEach((l, j) => { const z = fitSize(l.txt, l.size, PW);
          if (op > 0) T(g, PX, y, l.txt, { size: z, fill: l.fill, weight: l.weight || 400, opacity: sub(op, j * 0.14, j * 0.14 + 0.35) });
          y += l.gap; });
        y += 8; });
    }
  };
})());
