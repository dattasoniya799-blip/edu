/* 一次函数 y = kx + b 的图象与性质：两点法画线，k 的作用（横走 1、竖走 k），b 的作用（与 y 轴交点、平移），经过的象限 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, numFrac, numH, seg, dot, arrow, pulse, card, clamp } = JY;
  const X0 = 40, Y0 = 64, X1 = 584, Y1 = 568;
  const QN = ["一", "二", "三", "四"];

  /* 式子：y = 2x + 3，系数 1、−1 省略，b = 0 不写 */
  function expr(k, b){
    let s = "`y` = " + (k === 1 ? "" : k === -1 ? "−" : num(k)) + "`x`";
    if (b !== 0) s += (b < 0 ? " − " : " + ") + num(Math.abs(b));
    return s;
  }
  const short = x => Math.abs(x * 100 - Math.round(x * 100)) < 1e-9;
  const fmt = x => short(x) ? num(x) : numFrac(x), fmtH = x => short(x) ? num(x) : numH(x);
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>");
  const quads = (k, b) => b === 0 ? (k > 0 ? [0, 2] : [1, 3]) : k > 0 ? (b > 0 ? [0, 1, 2] : [0, 2, 3]) : (b > 0 ? [0, 1, 3] : [1, 2, 3]);

  /* 估计标注宽度（像素） */
  const wpx = t => { let w = 0; for (const ch of String(t)) w += /[−]/.test(ch) ? 12 : /[ ,/]/.test(ch) ? 6 : /[()]/.test(ch) ? 7 : 10.5; return w; };
  function build(P){
    const k = P.k, b = P.b, xB = b === 0 ? 1 : -b / k, yB = b === 0 ? k : 0;
    return { k, b, xB, yB, Q: quads(k, b), labA: `(0, ${num(b)})`, labB: b !== 0 ? `(${fmt(xB)}, 0)` : `(1, ${num(k)})` };
  }
  /* 两个取点的标注区域（数学单位）。u 是每单位的像素数 */
  function labelBoxes(B, u){
    const { k, b, xB, yB } = B, wA = wpx(B.labA) / u, wB = wpx(B.labB) / u, m = 4 / u, out = [];
    if (b !== 0){
      out.push(k > 0 ? [-10 / u - wA - m, b + 6 / u - m, -10 / u + m, b + 25 / u + m] : [10 / u - m, b + 6 / u - m, 10 / u + wA + m, b + 25 / u + m]);
      out.push(k > 0 ? [xB + 10 / u - m, -29 / u - m, xB + 10 / u + wB + m, -9 / u + m] : [xB - 10 / u - wB - m, -29 / u - m, xB - 10 / u + m, -9 / u + m]);
    } else out.push([xB + 10 / u - m, yB - 29 / u - m, xB + 10 / u + wB + m, yB - 9 / u + m]);
    return out;
  }
  /* 斜率三角形：从直线上 x0 处横走 1、竖走 k。三角形和两个数字都不能压到取点、标注、坐标轴，挑离原点近的 */
  function chooseTri(B, u){
    const { k, b, xB, yB } = B, boxes = labelBoxes(B, u), hit = (r, o) => o[0] < r[2] && o[2] > r[0] && o[1] < r[3] && o[3] > r[1];
    const wk = wpx(num(k)) / u, m = 5 / u, pts = [[0, b], [xB, yB]];
    let x0 = null, best = Infinity;
    for (let c = -5; c <= 5; c += 0.5){
      const y0 = k * c + b, y1 = y0 + k, ym = (y0 + y1) / 2;
      if (Math.abs(y0) < 14 / u || Math.abs(y0) > 7.5 || Math.abs(y1) > 7.5) continue;
      const rs = [[c, Math.min(y0, y1), c + 1, Math.max(y0, y1)],
        k > 0 ? [c + 0.5 - 8 / u, y0 - 28 / u, c + 0.5 + 8 / u, y0 - 8 / u] : [c + 0.5 - 8 / u, y0 + 6 / u, c + 0.5 + 8 / u, y0 + 25 / u],
        [c + 1 + 9 / u, ym - 10 / u, c + 1 + (9 / u) + wk, ym + 8 / u]].map(r => [r[0] - m, r[1] - m, r[2] + m, r[3] + m]);
      if (c - m < 6 / u && rs[2][2] > -6 / u) continue;                         // 不跨 y 轴
      if (rs.slice(1).some(r => r[1] < 4 / u && r[3] > -4 / u)) continue;      // 数字不压 x 轴
      if (rs.some(r => boxes.some(o => hit(r, o)))) continue;
      if (rs.some(r => pts.some(p => p[0] > r[0] - 10 / u && p[0] < r[2] + 10 / u && p[1] > r[1] - 10 / u && p[1] < r[3] + 10 / u))) continue;
      const sc = Math.abs(c + 0.5) + 0.7 * Math.abs(ym);
      if (sc < best){ best = sc; x0 = c; }
    }
    return x0;
  }
  function fitWith(B, x0){
    const { k, b, xB, yB } = B, xs = [0, xB, -4, 4], ys = [0, b, yB, -3.5, 3.5];
    if (x0 != null) xs.push(x0 - 0.3, x0 + 2.2), ys.push(k * x0 + b, k * x0 + b + k);
    // 取点标注向外伸出的部分
    if (b !== 0) xs.push(k > 0 ? xB + 2.9 : xB - 2.9, k > 0 ? -2.6 : 2.6); else xs.push(xB + 3.2);
    const xmin = Math.min(...xs) - 1, xmax = Math.max(...xs) + 1, ymin = Math.min(...ys) - 1.2, ymax = Math.max(...ys) + 1.2;
    const u = clamp(Math.min((X1 - X0) / (xmax - xmin), (Y1 - Y0) / (ymax - ymin)), 18, 46);
    return { u, cx: (xmin + xmax) / 2, cy: (ymin + ymax) / 2 };
  }
  function fit(P){
    const B = build(P), v0 = fitWith(B, null), x0 = chooseTri(B, v0.u), v1 = fitWith(B, x0), x1 = chooseTri(B, v1.u);
    const x = x1 != null ? x1 : x0 != null ? x0 : 1, v = fitWith(B, x);
    return { ...v, x0: x };
  }

  return {
    id: "math-func-linear-kb", subject: "数学", module: "函数", title: "一次函数的图象与性质",
    desc: "给出 y = kx + b 的 k、b，用两点法画出直线，再讲 k 决定上升还是下降（横走 1、竖走 k）、b 决定与 y 轴的交点（由 y = kx 平移），以及直线经过哪几个象限。",
    kps: ["一次函数的图象", "两点法画一次函数图象", "一次函数的性质（k 的正负与增减性）", "b 的意义与图象的平移", "k、b 的符号与图象经过的象限", "正比例函数的图象"],
    params: [
      { key: "k", label: "k", min: -3, max: 3, step: 0.5 },
      { key: "b", label: "b", min: -5, max: 5, step: 1 } ],
    presets: [
      { name: "y = 2x + 3（上升）", p: { k: 2, b: 3 } },
      { name: "下降：k < 0", p: { k: -1, b: 2 } },
      { name: "k > 0，b < 0", p: { k: 0.5, b: -2 } },
      { name: "k < 0，b < 0", p: { k: -3, b: -4 } },
      { name: "正比例函数（b = 0）", p: { k: 1.5, b: 0 } },
      { name: "填错的例子（k = 0）", p: { k: 0, b: 2 }, bad: true } ],
    validate(P){ return P.k === 0 ? "k 不能等于 0：k = 0 时 y = b 是常数，不是一次函数。请给 k 取一个不为 0 的数。" : null; },
    stepNames: ["建系", "两点法取点", "连成直线", "k 的作用", "b 的作用", "经过的象限"],
    fit,
    caption(P, s){
      const { k, b, xB, Q } = build(P), e = html(expr(k, b)), K = num(k), Bn = num(b);
      switch (s){
        case 0: return `建立平面直角坐标系，准备画一次函数 ${e} 的图象。一次函数的图象是一条<b>直线</b>。`;
        case 1: return b !== 0 ? `两点法：令 <i>x</i> = 0，得 <i>y</i> = ${Bn}；令 <i>y</i> = 0，得 <i>x</i> = ${fmtH(xB)}。描出 (0, ${Bn}) 和 (${fmtH(xB)}, 0)。`
          : `<i>b</i> = 0，直线过原点 (0, 0)。再令 <i>x</i> = 1，得 <i>y</i> = ${K}，描出点 (1, ${K})。`;
        case 2: return `两点确定一条直线。过这两点画直线，就是 ${e} 的图象。`;
        case 3: return `<i>k</i> = ${K} ${k > 0 ? "&gt;" : "&lt;"} 0：向右走 1，就向${k > 0 ? "上" : "下"}走 ${num(Math.abs(k))}。直线${k > 0 ? "上升" : "下降"}，<b><i>y</i> 随 <i>x</i> 的增大而${k > 0 ? "增大" : "减小"}</b>。|<i>k</i>| 越大，直线越陡。`;
        case 4: return b !== 0 ? `<i>b</i> = ${Bn} 是直线与 <i>y</i> 轴交点的纵坐标。${e} 可由 ${html(expr(k, 0))} 向${b > 0 ? "上" : "下"}平移 ${num(Math.abs(b))} 个单位得到。`
          : `<i>b</i> = 0，直线与 <i>y</i> 轴交于原点，${e} 是<b>正比例函数</b>。`;
        default: return `<i>k</i> ${k > 0 ? "&gt;" : "&lt;"} 0，<i>b</i> ${b > 0 ? "&gt;" : b < 0 ? "&lt;" : "="} 0，直线经过<b>第${Q.map(i => QN[i]).join("、")}象限</b>${b === 0 ? "（还经过原点）" : ""}。`;
      }
    },
    draw(g, P, s, k_, view){
      const { k, b, xB, yB, Q, labA, labB } = build(P), { u, cx, cy, x0 } = view, y0 = k * x0 + b;
      const pl = JY.plane({ xmin: cx - (X1 - X0) / 2 / u, xmax: cx + (X1 - X0) / 2 / u, ymin: cy - (Y1 - Y0) / 2 / u, ymax: cy + (Y1 - Y0) / 2 / u, box: [X0, Y0, X1, Y1] });
      const { sx, sy } = pl, f = x => k * x + b;
      const a0 = vis(s, k_, 0), a1 = vis(s, k_, 1), a2 = vis(s, k_, 2), a3 = vis(s, k_, 3), a4 = vis(s, k_, 4), a5 = vis(s, k_, 5);
      const O = [sx(0), sy(0)], A = [sx(0), sy(b)], Bp = [sx(xB), sy(yB)];

      // 第 6 步：经过的象限铺浅色（压在最下面）
      if (a5 > 0){ const ox = clamp(O[0], X0, X1), oy = clamp(O[1], Y0, Y1);
        Q.forEach((q, i) => { const r = [q === 0 || q === 3 ? ox : X0, q < 2 ? Y0 : oy, q === 0 || q === 3 ? X1 : ox, q < 2 ? oy : Y1];
          if (r[2] - r[0] > 1 && r[3] - r[1] > 1) S(g, "rect", { x: r[0], y: r[1], width: r[2] - r[0], height: r[3] - r[1], fill: "mainS", opacity: 0.8 * sub(a5, i * 0.2, i * 0.2 + 0.5) }); }); }
      pl.grid(g, { opacity: a0 });
      const busyX = [], busyY = [];
      if (s >= 1 && b !== 0) busyX.push(k > 0 ? [Bp[0], Bp[0] + 90] : [Bp[0] - 90, Bp[0]]);
      pl.axes(g, { opacity: a0, progress: a0, busyX, busyY });
      T(g, 24, 38, expr(k, b), { size: 27, fill: "main", weight: 600, halo: false });

      // 第 5 步：y = kx 与平移
      if (a4 > 0 && b !== 0){
        pl.plot(g, x => k * x, { color: "aux", width: 2.2, dash: true, progress: sub(a4, 0, 0.5) });
        const t = ease(sub(a4, 0.4, 0.9));
        if (t > 0) arrow(g, O[0] + 0, O[1], O[0], O[1] + (A[1] - O[1]) * t, "ok", 3.6);
        // y = kx 的名字：写在靠画面边缘的一端，放在背离 y = kx + b 的一侧
        const right = (k > 0) === (b > 0), dir = right ? -1 : 1;
        let xa = right ? pl.xr - 3.2 : pl.xl + 3.2;
        for (let i = 0; i < 80 && !(k * xa > pl.yb + 1 && k * xa < pl.yt - 1); i++) xa += dir * 0.2;
        const up = b < 0;
        T(g, sx(xa) + (right ? 10 : -10), sy(k * xa) + (up ? -10 : 22), expr(k, 0), { size: 18, anchor: right ? "start" : "end", fill: "aux", opacity: sub(a4, 0.3, 0.6) });
      }
      // 第 3 步：直线
      if (a2 > 0) pl.plot(g, f, { progress: a2 });

      // 第 4 步：斜率三角形（横走 1、竖走 k）
      if (a3 > 0){
        const P0 = [sx(x0), sy(y0)], P1 = [sx(x0 + 1), sy(y0)], P2 = [sx(x0 + 1), sy(y0 + k)];
        const t1 = ease(sub(a3, 0, 0.4)), t2 = ease(sub(a3, 0.4, 0.8));
        if (t1 > 0) arrow(g, P0[0], P0[1], P0[0] + (P1[0] - P0[0]) * t1, P0[1], "key", 3, { head: 10 });
        if (t2 > 0) arrow(g, P1[0], P1[1], P1[0], P1[1] + (P2[1] - P1[1]) * t2, "key", 3, { head: 10 });
        T(g, (P0[0] + P1[0]) / 2, k > 0 ? P0[1] + 23 : P0[1] - 10, "1", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.25, 0.45) });
        T(g, P1[0] + 9, (P1[1] + P2[1]) / 2 + 6, num(k), { size: 18, fill: "key", weight: 600, opacity: sub(a3, 0.65, 0.85) });
      }

      // 第 2 步：两个点
      if (a1 > 0){
        const pA = sub(a1, 0, 0.45), pB = sub(a1, 0.45, 0.9);
        const lab = (p, txt, right, below, o) => T(g, p[0] + (right ? 10 : -10), p[1] + (below ? 24 : -10), txt, { size: 19, anchor: right ? "start" : "end", fill: "key", weight: 600, opacity: o });
        if (b !== 0){
          dot(g, A, { r: 6 * easeOut(pA), color: "key" }); if (s === 1) pulse(g, A, pA, "key", 8);
          lab(A, labA, k < 0, false, pA);
          dot(g, Bp, { r: 6 * easeOut(pB), color: "key" }); if (s === 1) pulse(g, Bp, pB, "key", 8);
          lab(Bp, labB, k > 0, true, pB);
        } else {
          dot(g, O, { r: 6 * easeOut(pA), color: "key" }); if (s === 1) pulse(g, O, pA, "key", 8);
          dot(g, Bp, { r: 6 * easeOut(pB), color: "key" }); if (s === 1) pulse(g, Bp, pB, "key", 8);
          lab(Bp, labB, true, true, pB);
        }
      }
      // 第 5 步：与 y 轴的交点
      if (a4 > 0){ const o = sub(a4, 0.6, 1);
        S(g, "circle", { cx: A[0], cy: A[1], r: 11, fill: "none", stroke: "ok", "stroke-width": 2.6, opacity: o });
        if (s === 4) pulse(g, A, sub(a4, 0.7, 1), "ok", 11); }

      // 右侧：列表与性质
      if (a1 > 0){
        const cg = card(g, 604, 70, 332, 470, { opacity: Math.min(1, a1 * 3) }), L = 622;
        const line = (yy, txt, o, fill = "ink", size = 19, w = 400) => T(cg, L, yy, txt, { size, fill, weight: w, opacity: o, halo: false });
        line(102, "两点法取点", 1, "ink", 19, 600);
        const xs = b !== 0 ? ["0", fmt(xB)] : ["0", "1"], ys = b !== 0 ? [num(b), "0"] : ["0", num(k)];
        const tx = [652, 742, 852], ty = [140, 176];
        S(cg, "line", { x1: 628, y1: 158, x2: 914, y2: 158, stroke: "ink", "stroke-width": 1.4 });
        S(cg, "line", { x1: 680, y1: 120, x2: 680, y2: 192, stroke: "ink", "stroke-width": 1.4 });
        T(cg, tx[0], ty[0] + 6, "`x`", { size: 19, anchor: "middle", halo: false }); T(cg, tx[0], ty[1] + 6, "`y`", { size: 19, anchor: "middle", halo: false });
        [0, 1].forEach(i => { const o = sub(a1, i * 0.45, i * 0.45 + 0.4);
          T(cg, tx[i + 1], ty[0] + 6, xs[i], { size: 19, anchor: "middle", fill: "key", opacity: o, halo: false });
          T(cg, tx[i + 1], ty[1] + 6, ys[i], { size: 19, anchor: "middle", fill: "key", opacity: o, halo: false }); });
        if (a3 > 0){ line(236, `\`k\` = ${num(k)} ${k > 0 ? ">" : "<"} 0`, sub(a3, 0, 0.3), "key", 22, 600);
          line(268, `直线从左到右${k > 0 ? "上升" : "下降"}`, sub(a3, 0.5, 0.8));
          line(298, `\`y\` 随 \`x\` 的增大而${k > 0 ? "增大" : "减小"}`, sub(a3, 0.7, 1)); }
        if (a4 > 0){ line(350, `\`b\` = ${num(b)}`, sub(a4, 0, 0.3), "ok", 22, 600);
          line(382, `与 \`y\` 轴交于 (0, ${num(b)})`, sub(a4, 0.5, 0.8));
          line(412, b !== 0 ? `由 ${expr(k, 0)} 向${b > 0 ? "上" : "下"}平移 ${num(Math.abs(b))}` : "直线过原点（正比例函数）", sub(a4, 0.7, 1)); }
        if (a5 > 0){ line(468, `经过第${Q.map(i => QN[i]).join("、")}象限`, sub(a5, 0.4, 0.8), "main", 21, 600);
          line(502, `不经过第${[0, 1, 2, 3].filter(i => !Q.includes(i)).map(i => QN[i]).join("、")}象限`, sub(a5, 0.6, 1), "ink", 18); }
      }
    }
  };
})());
