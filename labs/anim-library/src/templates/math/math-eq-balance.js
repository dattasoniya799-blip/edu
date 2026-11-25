/* 等式的性质与解方程：用天平解 ax + b = c */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, lerp, geo, seg, poly, pulse } = JY;
  const PIV = [344, 456], HALF = 172, PANW = 296, PITCH = 26, BOX = 23, BAGP = 50, SC = 1.05;   // 天平支点、半臂长、托盘宽、砝码间距/边长、袋子间距
  const PX = 680, PW = 260;                                                         // 右侧算式区

  function textW(s, size){
    let w = 0, m; const re = /`([^`]*)`|_\{([^}]*)\}|\^\{([^}]*)\}|([^`_^]+|[_^])/g;
    while ((m = re.exec(String(s)))){ const t = m[1] != null ? m[1] : m[2] != null ? m[2] : m[3] != null ? m[3] : m[4], f = m[2] != null || m[3] != null ? 0.68 : 1;
      for (const ch of t) w += f * (/[　-鿿＀-￯]/.test(ch) ? 1 : ch === " " ? 0.27 : 0.58); }
    return w * size;
  }
  const fitSize = (txt, size, w) => Math.max(15, Math.min(size, Math.floor(w / (textW(txt, 1) || 1))));

  function build(P){
    const { a, b, x } = P, c = a * x + b, ax = a * x;
    const row = (n, per, base) => Array.from({ length: n }, (_, j) => { const r = Math.floor(j / per), inRow = Math.min(per, n - r * per), col = j % per;
      return [(col - (inRow - 1) / 2) * PITCH, base - (r * PITCH + BOX / 2)]; });
    // 左盘：左边是砝码（每列最多 3 个），右边是一排袋子
    const wcols = Math.ceil(b / 3), wbw = b ? wcols * PITCH + 12 : 0, start = -(wbw + a * BAGP) / 2;
    const bags0 = Array.from({ length: a }, (_, i) => [start + wbw + (i + 0.5) * BAGP, 0]);
    const gapB = a > 1 ? 12 : 0, bags2 = Array.from({ length: a }, (_, i) => [(i - (a - 1) / 2) * (BAGP + gapB), 0]);
    const lw0 = Array.from({ length: b }, (_, j) => [start + (Math.floor(j / 3) + 0.5) * PITCH, -((j % 3) * PITCH + BOX / 2)]);
    // 右盘：c 个砝码，每行 10 个；分组时 a 组、每组 x 个，每组 1~2 列
    const rw0 = row(c, 9, 0);
    const gc = x <= 5 ? 1 : 2, gw = gc * PITCH, GG = 12, tot = a * gw + (a - 1) * GG;
    const rw2 = Array.from({ length: ax }, (_, j) => { const q = Math.floor(j / x), i = j % x, left = -tot / 2 + q * (gw + GG);
      return [left + (i % gc + 0.5) * PITCH, -(Math.floor(i / gc) * PITCH + BOX / 2)]; });
    const seps = Array.from({ length: a - 1 }, (_, q) => -tot / 2 + (q + 1) * (gw + GG) - GG / 2);
    const bsep = Array.from({ length: a - 1 }, (_, i) => (bags2[i][0] + bags2[i + 1][0]) / 2);
    const rh2 = Math.ceil(x / gc) * PITCH;
    const rw3 = row(x, Math.min(x, 5), 0);
    return { a, b, x, c, ax, bags0, bags2, lw0, rw0, rw2, rw3, seps, bsep, rh2 };
  }
  const eqStr = P => { const c = P.a * P.x + P.b; return (P.a === 1 ? "" : P.a) + "`x`" + (P.b ? " + " + P.b : "") + " = " + c; };
  const eqHtml = P => eqStr(P).replace(/`([^`]*)`/g, "<i>$1</i>");

  function bag(g, cx, by, label, o = {}){
    if (o.opacity != null && o.opacity <= 0) return;
    const gg = S(g, "g", { opacity: o.opacity, transform: `translate(${cx} ${by}) scale(${o.sc || SC}) translate(${-cx} ${-by})` });
    S(gg, "path", { d: `M${cx - 19} ${by - 7}Q${cx - 22} ${by - 33} ${cx - 8} ${by - 39}L${cx + 8} ${by - 39}Q${cx + 22} ${by - 33} ${cx + 19} ${by - 7}Q${cx + 19} ${by} ${cx + 12} ${by}L${cx - 12} ${by}Q${cx - 19} ${by} ${cx - 19} ${by - 7}Z`,
      fill: "mainS", stroke: "main", "stroke-width": 2.2, "stroke-linejoin": "round" });
    S(gg, "path", { d: `M${cx - 8} ${by - 39}L${cx - 12} ${by - 47}L${cx + 12} ${by - 47}L${cx + 8} ${by - 39}`, fill: "mainS", stroke: "main", "stroke-width": 2.2, "stroke-linejoin": "round" });
    T(gg, cx, by - 13, label, { size: 21, anchor: "middle", fill: o.labelFill || "main", weight: 600, halo: false });
  }
  function weight(g, cx, cy, o = {}){
    if (o.opacity != null && o.opacity <= 0) return;
    S(g, "rect", { x: cx - BOX / 2, y: cy - BOX / 2, width: BOX, height: BOX, rx: 3, fill: o.fill || "okS", stroke: o.stroke || "ok", "stroke-width": 1.8, opacity: o.opacity });
  }

  /* 右侧算式 */
  function panelSpec(P){
    const { a, b, x } = P, c = a * x + b;
    const L = (txt, o = {}) => ({ txt, size: 18, fill: "aux", gap: 30, ...o }), E = (txt, o = {}) => ({ txt, size: 27, fill: "main", gap: 46, ...o });
    const lhs = (a === 1 ? `${x}` : `${a} × ${x}`) + (b ? ` + ${b}` : "");
    return [
      [L("天平平衡：左边 = 右边"), E(eqStr(P))],
      b ? [L(`等式性质 1：两边同时减去 ${b}`), E(`${a === 1 ? "" : a}\`x\` = ${c - b}`)] : [L("左边没有单独的砝码，不用拿", { gap: 46 })],
      a > 1 ? [L(`等式性质 2：两边同时除以 ${a}`), E(`${a}\`x\` ÷ ${a} = ${a * x} ÷ ${a}`)] : [L("`x` 的系数已经是 1，不用再分", { gap: 46 })],
      [E("`x` = " + x, { fill: "key", size: 32, weight: 600, gap: 50 })],
      [L(`检验：把 \`x\` = ${x} 代入原方程`), E(`左边 = ${lhs} = ${c}`, { size: 22, gap: 36 }), E(`右边 = ${c}，左边 = 右边`, { size: 22, fill: "ok", gap: 36 })] ];
  }

  return {
    id: "math-eq-balance", subject: "数学", module: "方程与不等式", title: "等式的性质与解方程",
    desc: "用天平演示解方程 ax + b = c：两边同时拿走 b 个砝码、再平均分成 a 份，得到 x，旁边同步写出每一步的式子并代回检验。讲等式的性质、解一元一次方程入门时用。",
    kps: ["等式的性质 1（两边加减同一个数）", "等式的性质 2（两边乘除同一个不为 0 的数）", "解一元一次方程", "方程的解与检验"],
    params: [
      { key: "a", label: "a（x 的系数）", min: 1, max: 4, step: 1 },
      { key: "b", label: "b（常数项）", min: 0, max: 9, step: 1 },
      { key: "x", label: "方程的解 x", min: 1, max: 9, step: 1 } ],
    presets: [
      { name: "3x + 5 = 20", p: { a: 3, b: 5, x: 5 } },
      { name: "2x + 1 = 7", p: { a: 2, b: 1, x: 3 } },
      { name: "没有常数项 4x = 12", p: { a: 4, b: 0, x: 3 } },
      { name: "系数为 1：x + 6 = 9", p: { a: 1, b: 6, x: 3 } },
      { name: "数最大：4x + 9 = 45", p: { a: 4, b: 9, x: 9 } },
      { name: "填错的例子（解不是整数）", p: { a: 2, b: 3, x: 2.5 }, bad: true } ],
    validate(P){
      for (const k of ["a", "b", "x"]) if (!Number.isInteger(P[k])) return `${k} = ${P[k]} 不是整数。天平上的砝码要一个一个摆，请让 a、b、x 都取整数（c 会自动算成 ax + b）。`;
      if (P.a === 1 && P.b === 0) return "a = 1、b = 0 时方程就是 x = c，已经解好了，没有可演示的步骤。请让 a > 1 或 b > 0。";
      return null;
    },
    stepNames: ["天平平衡", "两边减去 b", "两边除以 a", "得到 x", "代回检验"],
    caption(P, s){
      const { a, b, x } = P, c = a * x + b, I = t => `<i>${t}</i>`;
      switch (s){
        case 0: return `左盘放 ${a} 袋（每袋重 ${I("x")}）${b ? `和 ${b} 个砝码` : ""}，右盘放 ${c} 个砝码，天平平衡：<b>${eqHtml(P)}</b>。`;
        case 1: return b ? `两边同时拿走 ${b} 个砝码，天平仍平衡。<b>等式性质 1</b>：等式两边同时减去同一个数，结果仍相等。`
          : `左盘没有单独的砝码，这一步不用做：${a === 1 ? "" : a}${I("x")} = ${c}。`;
        case 2: return a > 1 ? `两边都平均分成 ${a} 份，各留一份，天平仍平衡。<b>等式性质 2</b>：两边同时除以同一个不为 0 的数，结果仍相等。`
          : `左盘只剩 1 袋，${I("x")} 的系数已经是 1，不用再分。`;
        case 3: return `一袋和 ${x} 个砝码一样重，所以 <b>${I("x")} = ${x}</b>。`;
        default: return `检验：把 ${I("x")} = ${x} 代入原方程，左边 = ${(a === 1 ? `${x}` : `${a} × ${x}`) + (b ? ` + ${b}` : "")} = ${c}，等于右边，所以 ${I("x")} = ${x} 是方程的解。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { a, b, x, c, ax } = B;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, "用天平解方程 " + eqStr(P), { size: 27, fill: "main", weight: 600, halo: false });

      // ---- 各物体现在的位置、透明度、质量 ----
      const rL = b ? sub(a1, 0.08, 0.42) : 0, rR = b ? sub(a1, 0.55, 0.9) : 0;           // 拿走砝码的进度（先左后右）
      const re = a > 1 ? ease(sub(a2, 0, 0.4)) : 0, sepA = a > 1 ? sub(a2, 0.4, 0.55) * (1 - sub(a3, 0, 0.3)) : 0, fo = a > 1 ? sub(a2, 0.6, 1) : 0;
      const mv = ease(sub(a3, 0.15, 0.6)), oldOut = sub(a4, 0, 0.3), newIn = sub(a4, 0.3, 0.7);
      const items = { L: [], R: [] };   // {kind, dx, dy, op, mass, fly}
      for (let i = 0; i < a; i++){
        let p = geo.lerp(B.bags0[i], B.bags2[i], re), op = i === 0 ? 1 : (1 - 0.75 * fo) * (1 - sub(a3, 0, 0.4));
        if (i === 0) p = geo.lerp(p, [0, 0], mv);
        items.L.push({ kind: "bag", dx: p[0], dy: p[1], op: op * (1 - oldOut), mass: x });
      }
      B.lw0.forEach(p => items.L.push({ kind: "w", dx: p[0], dy: p[1], op: 1 - rL, mass: 1, fly: rL, hot: a1 > 0 && rL < 1 }));
      B.rw0.forEach((p, j) => {
        if (j >= ax){ items.R.push({ kind: "w", dx: p[0], dy: p[1], op: 1 - rR, mass: 1, fly: rR, hot: a1 > 0 && rR < 1 }); return; }
        let q = geo.lerp(p, B.rw2[j], re); const grp = Math.floor(j / x), op = grp === 0 ? 1 : (1 - 0.75 * fo) * (1 - sub(a3, 0, 0.4));
        if (grp === 0) q = geo.lerp(q, B.rw3[j], mv);
        items.R.push({ kind: "w", dx: q[0], dy: q[1], op: op * (1 - oldOut), mass: 1 });
      });
      if (a4 > 0){   // 检验：原样摆回，每袋写上 x 的值
        B.bags0.forEach(p => items.L.push({ kind: "bag", dx: p[0], dy: p[1], op: newIn, mass: x, label: String(x) }));
        B.lw0.forEach(p => items.L.push({ kind: "w", dx: p[0], dy: p[1], op: newIn, mass: 1 }));
        B.rw0.forEach(p => items.R.push({ kind: "w", dx: p[0], dy: p[1], op: newIn, mass: 1 }));
      }
      const mass = side => items[side].reduce((t, it) => t + it.mass * it.op, 0), mL = mass("L"), mR = mass("R");
      const th = clamp((mR - mL) / Math.max(1, mL + mR) * 1.4, -0.12, 0.12);
      const endL = geo.rot([PIV[0] - HALF, PIV[1]], PIV, th), endR = geo.rot([PIV[0] + HALF, PIV[1]], PIV, th);

      // ---- 天平 ----
      const ga = S(g, "g", { opacity: a0 });
      poly(ga, [[PIV[0] - 100, 546], [PIV[0] + 100, 546], [PIV[0] + 70, 528], [PIV[0] - 70, 528]], { fill: "soft", stroke: "ink", width: 2.4 });
      S(ga, "rect", { x: PIV[0] - 7, y: PIV[1], width: 14, height: 528 - PIV[1], fill: "soft", stroke: "ink", "stroke-width": 2.2 });
      seg(ga, [PIV[0], 500], [PIV[0], 516], { color: "aux", width: 2 });
      seg(ga, [PIV[0] - 26, 516], [PIV[0] + 26, 516], { color: "aux", width: 2 });
      seg(ga, PIV, geo.rot([PIV[0], PIV[1] + 56], PIV, th), { color: "key", width: 2.6 });
      seg(ga, endL, endR, { color: "ink", width: 7 });
      S(ga, "circle", { cx: PIV[0], cy: PIV[1], r: 6, fill: "bg", stroke: "ink", "stroke-width": 2.4 });
      const pans = {};
      [["L", endL], ["R", endR]].forEach(([side, e]) => {
        const top = e[1] - 44, cx = e[0];
        seg(ga, e, [cx, top + 10], { color: "ink", width: 5 });
        poly(ga, [[cx - PANW / 2, top], [cx + PANW / 2, top], [cx + PANW / 2 - 18, top + 10], [cx - PANW / 2 + 18, top + 10]], { fill: "soft", stroke: "ink", width: 2.4 });
        S(ga, "circle", { cx: e[0], cy: e[1], r: 4, fill: "ink" });
        pans[side] = [cx, top];
      });

      // ---- 盘里的东西 ----
      ["L", "R"].forEach(side => {
        const [cx, top] = pans[side];
        items[side].forEach(it => {
          const op = it.op * a0; if (op <= 0.001) return;
          const fly = it.fly ? -80 * easeOut(it.fly) : 0;
          if (it.kind === "bag") bag(g, cx + it.dx, top + it.dy, it.label || "`x`", { opacity: op, labelFill: it.label ? "ok" : "main" });
          else weight(g, cx + it.dx, top + it.dy + fly, { opacity: op, fill: it.hot ? "keyS" : "okS", stroke: it.hot ? "key" : "ok" });
        });
      });
      // 分组的虚线
      if (sepA > 0){
        B.seps.forEach(xx => seg(g, [pans.R[0] + xx, pans.R[1] - 2], [pans.R[0] + xx, pans.R[1] - B.rh2 - 10], { color: "aux", width: 2, dash: "6 5", opacity: sepA }));
        B.bsep.forEach(xx => seg(g, [pans.L[0] + xx, pans.L[1] - 2], [pans.L[0] + xx, pans.L[1] - 66], { color: "aux", width: 2, dash: "6 5", opacity: sepA }));
      }
      // 盘上方的操作说明
      const yOp = 214;
      if (a1 > 0 && b){ const op = sub(a1, 0.1, 0.4) * (1 - sub(a2, 0, 0.25));
        T(g, pans.L[0], yOp, "− " + b, { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: op });
        T(g, pans.R[0], yOp, "− " + b, { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: op * sub(a1, 0.5, 0.7) }); }
      if (a2 > 0 && a > 1){ const op = sub(a2, 0.3, 0.55) * (1 - sub(a3, 0, 0.25));
        T(g, pans.L[0], yOp, "÷ " + a, { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: op });
        T(g, pans.R[0], yOp, "÷ " + a, { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: op }); }
      if (a3 > 0){ const op = sub(a3, 0.5, 0.9) * (1 - sub(a4, 0, 0.3));
        T(g, PIV[0], yOp, "`x` = " + x, { size: 32, anchor: "middle", fill: "key", weight: 600, opacity: op });
        if (s === 3) pulse(g, [pans.L[0], pans.L[1] - 24], sub(a3, 0.5, 1), "key", 26); }
      if (a4 > 0) T(g, PIV[0], yOp, "左边 = 右边，天平平衡", { size: 24, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0.7, 1) });

      // ---- 图例 ----
      const lg = S(g, "g", { opacity: a0 });
      weight(lg, 48, 574); T(lg, 66, 580, "重 1", { size: 18 });
      bag(lg, 140, 590, "`x`", { sc: 1 }); T(lg, 166, 580, "重 `x`", { size: 18 });

      // ---- 右侧算式 ----
      let y = 96;
      panelSpec(P).forEach((ls, i) => { const op = vis(s, k, i);
        ls.forEach((l, j) => { const z = fitSize(l.txt, l.size, PW);
          if (op > 0) T(g, PX, y, l.txt, { size: z, fill: l.fill, weight: l.weight || 400, opacity: sub(op, j * 0.2, j * 0.2 + 0.45) });
          y += l.gap; });
        y += 10; });
    }
  };
})());
