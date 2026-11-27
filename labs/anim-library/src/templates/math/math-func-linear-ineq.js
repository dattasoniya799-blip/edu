/* 一次函数与方程、不等式：两条直线的交点 ↔ 方程（组）的解；谁在上方 ↔ 不等式 y₁ > y₂ 的解集；单看一条线 ↔ kx + b > 0 的解集 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, numFrac, numH, seg, dot, arrow, pulse, card, clamp } = JY;
  const X0 = 40, Y0 = 64, X1 = 584, Y1 = 568;
  const short = x => Math.abs(x * 100 - Math.round(x * 100)) < 1e-9;
  const fmt = x => short(x) ? num(x) : numFrac(x), fmtH = x => short(x) ? num(x) : numH(x);
  /* “2`x` − 1”：系数 1、−1 省略 */
  const rhs = (k, b) => { let s = (k === 1 ? "" : k === -1 ? "−" : num(k)) + "`x`"; if (b !== 0) s += (b < 0 ? " − " : " + ") + num(Math.abs(b)); return s; };
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");
  const wpx = t => { let w = 0; for (const ch of String(t).replace(/`|_\{|\}/g, "")) w += /[−]/.test(ch) ? 12 : /[ ,/]/.test(ch) ? 6 : /[()]/.test(ch) ? 7 : 10.5; return w; };

  function build(P){
    const { k1, b1, k2, b2 } = P, x0 = (b2 - b1) / (k1 - k2), y0 = k1 * x0 + b1, xr = -b1 / k1;
    return { k1, b1, k2, b2, x0, y0, xr, up: k1 > k2 ? 1 : 2,     // up：交点右侧在上方的是哪条线
      f1: x => k1 * x + b1, f2: x => k2 * x + b2 };
  }
  function fit(P){
    const B = build(P), xs = [0, B.x0 - 2.6, B.x0 + 2.6, B.xr, B.xr + (B.k1 > 0 ? 3 : -3), B.x0 + (B.k1 > B.k2 ? 3 : -3), -4, 4], ys = [0, B.y0, B.b1, B.b2, -3.5, 3.5];
    const xmin = Math.min(...xs) - 1, xmax = Math.max(...xs) + 1, ymin = Math.min(...ys) - 1.4, ymax = Math.max(...ys) + 1.4;
    const u = clamp(Math.min((X1 - X0) / (xmax - xmin), (Y1 - Y0) / (ymax - ymin)), 16, 46);
    return { u, cx: (xmin + xmax) / 2, cy: (ymin + ymax) / 2 };
  }
  /* 解集写法 */
  const solTxt = (gt, v) => "`x` " + (gt ? ">" : "<") + " " + fmt(v);
  const solH = (gt, v) => `<i>x</i> ${gt ? "&gt;" : "&lt;"} ${fmtH(v)}`;

  return {
    id: "math-func-linear-ineq", subject: "数学", module: "函数", title: "一次函数与方程、不等式",
    desc: "给出两条相交直线 y₁ = k₁x + b₁、y₂ = k₂x + b₂，讲交点与方程（组）的解，交点两侧谁在上方，y₁ > y₂ 的解集（在 x 轴上标出），以及单看 y₁ 时 k₁x + b₁ > 0 的解集。用图象解方程、不等式的题用它。",
    kps: ["一次函数与一元一次方程", "一次函数与二元一次方程组（交点坐标）", "一次函数与一元一次不等式", "利用图象比较函数值大小", "用图象法求不等式的解集"],
    params: [
      { key: "k1", label: "k₁", min: -3, max: 3, step: 0.5 },
      { key: "b1", label: "b₁", min: -5, max: 5, step: 1 },
      { key: "k2", label: "k₂", min: -3, max: 3, step: 0.5 },
      { key: "b2", label: "b₂", min: -5, max: 5, step: 1 } ],
    presets: [
      { name: "一升一降", p: { k1: 2, b1: -1, k2: -1, b2: 5 } },
      { name: "都上升", p: { k1: 0.5, b1: 2, k2: 2, b2: -1 } },
      { name: "都下降", p: { k1: -1, b1: -2, k2: -3, b2: 2 } },
      { name: "交点坐标是分数", p: { k1: 1, b1: 1, k2: -2, b2: 3 } },
      { name: "交点在 x 轴上", p: { k1: 1, b1: -2, k2: -0.5, b2: 1 } },
      { name: "填错的例子（两线平行）", p: { k1: 2, b1: 1, k2: 2, b2: -3 }, bad: true } ],
    validate(P){
      if (P.k1 === 0 || P.k2 === 0) return `k${P.k1 === 0 ? "₁" : "₂"} 不能等于 0，否则不是一次函数。请给它取一个不为 0 的数。`;
      if (P.k1 === P.k2) return P.b1 === P.b2 ? "两条直线完全重合，没有唯一的交点。请让 k₁ ≠ k₂。" : `k₁ = k₂ = ${num(P.k1)}，两条直线平行，没有交点。请让 k₁ ≠ k₂。`;
      const x0 = (P.b2 - P.b1) / (P.k1 - P.k2), y0 = P.k1 * x0 + P.b1;
      if (Math.abs(x0) > 6 || Math.abs(y0) > 8) return `交点 (${fmt(x0)}, ${fmt(y0)}) 离原点太远，画不清楚。请调整 k、b，让交点横坐标在 −6~6、纵坐标在 −8~8 之间。`;
      return null;
    },
    stepNames: ["画两条直线", "交点与方程", "谁在上方", "y₁>y₂的解集", "单看y₁>0"],
    fit,
    caption(P, s){
      const { k1, b1, k2, b2, x0, y0, xr, up } = build(P), X = fmtH(x0), e1 = html(rhs(k1, b1)), e2 = html(rhs(k2, b2));
      switch (s){
        case 0: return `画出 <i>y</i><sub>1</sub> = ${e1} 和 <i>y</i><sub>2</sub> = ${e2} 的图象，<i>k</i><sub>1</sub> ≠ <i>k</i><sub>2</sub>，两条直线相交。`;
        case 1: return `交点 (${X}, ${fmtH(y0)}) 同时在两条直线上，所以方程 ${e1} = ${e2} 的解是 <b><i>x</i> = ${X}</b>，它的坐标也是两个解析式组成的方程组的解。`;
        case 2: return `交点右侧，<i>y</i><sub>${up}</sub> 的图象在上方；交点左侧，<i>y</i><sub>${3 - up}</sub> 在上方。<b>图象在上方，函数值就大</b>。`;
        case 3: return `<i>y</i><sub>1</sub> &gt; <i>y</i><sub>2</sub>，就是 <i>y</i><sub>1</sub> 的图象在 <i>y</i><sub>2</sub> 上方的部分，对应的解集是 <b>${solH(k1 > k2, x0)}</b>。`;
        default: return `单看 <i>y</i><sub>1</sub>：${e1} &gt; 0 就是图象在 <i>x</i> 轴上方的部分。它与 <i>x</i> 轴交于 (${fmtH(xr)}, 0)，解集是 <b>${solH(k1 > 0, xr)}</b>。`;
      }
    },
    draw(g, P, s, k, view){
      const { k1, b1, k2, b2, x0, y0, xr, up, f1, f2 } = build(P), { u, cx, cy } = view;
      const pl = JY.plane({ xmin: cx - (X1 - X0) / 2 / u, xmax: cx + (X1 - X0) / 2 / u, ymin: cy - (Y1 - Y0) / 2 / u, ymax: cy + (Y1 - Y0) / 2 / u, box: [X0, Y0, X1, Y1] });
      const { sx, sy, xl, xr: XR, yb, yt } = pl;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const X = [sx(x0), sy(y0)], gt3 = k1 > k2, gt4 = k1 > 0;
      T(g, 24, 38, "一次函数与方程、不等式", { size: 27, fill: "main", weight: 600, halo: false });

      // 第 3 步：两侧夹角区域，按“谁在上方”着色（压在最下面）
      const clip = pl.clip(g);
      if (a2 > 0){
        const wedge = (side, colS, t) => { const xe = side > 0 ? XR + 1 : xl - 1;
          const pg = S(g, "polygon", { points: [X, [sx(xe), sy(f1(xe))], [sx(xe), sy(f2(xe))]].map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), fill: colS, opacity: 0.65 * t, "clip-path": clip }); };
        wedge(1, up === 1 ? "mainS" : "altS", ease(sub(a2, 0, 0.5)));
        wedge(-1, up === 1 ? "altS" : "mainS", ease(sub(a2, 0.4, 0.9)));
      }
      pl.grid(g, { opacity: a0 });
      const busyX = [];
      if (s === 3) busyX.push([sx(x0) - 50, sx(x0) + 50]);
      if (s >= 4) busyX.push([sx(xr) - 50, sx(xr) + 50]);
      pl.axes(g, { opacity: a0, progress: a0, busyX });

      // 第 2 步：交点到两轴的垂线
      if (a1 > 0) pl.drop(g, x0, y0, { opacity: ease(sub(a1, 0.3, 0.8)) });

      // 两条直线
      pl.plot(g, f1, { color: "main", progress: sub(a0, 0.2, 0.7) });
      pl.plot(g, f2, { color: "alt", progress: sub(a0, 0.45, 0.95) });
      // 第 4 步：y₁ 在上方的那段加粗；第 5 步：y₁ 在 x 轴上方的那段加粗
      if (a3 > 0) pl.plot(g, f1, { color: "key", width: 6, from: gt3 ? x0 : xl, to: gt3 ? XR : x0, progress: sub(a3, 0, 0.5), opacity: 1 - 0.6 * a4 });
      if (a4 > 0) pl.plot(g, f1, { color: "main", width: 6.5, from: gt4 ? xr : xl, to: gt4 ? XR : xr, progress: sub(a4, 0, 0.5) });

      // 直线的名字：写在离交点远的一端，在上方的线写在上面，在下方的写在下面
      const right = XR - x0 >= x0 - xl, upper = right ? up : 3 - up, obs = [];
      const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
      [[f1, 1, "main"], [f2, 2, "alt"]].forEach(([f, i, col]) => {
        let x = right ? XR - 0.9 : xl + 0.9;
        for (let n = 0; n < 200 && !(f(x) > yb + 1 && f(x) < yt - 1 && Math.abs(f(x)) * u > 34); n++) x += right ? -0.1 : 0.1;
        const px = sx(x), py = sy(f(x)) + (i === upper ? -14 : 30);
        obs.push([px - 16, py - 20, px + 16, py + 6]);
        T(g, px, py, "`y`_{" + i + "}", { size: 21, anchor: "middle", fill: col, weight: 600, opacity: sub(a0, 0.6, 1) });
      });

      // x 轴上的解集：空心点 + 粗线 + 箭头
      const ray = (v, gt, col, t, op, label) => {
        if (t <= 0 || op <= 0) return;
        const pv = sx(v), end = gt ? X1 - 4 : X0 + 4, ax = sy(0), e = pv + (end - pv) * ease(t);
        const gg = S(g, "g", { opacity: op });
        if (Math.abs(e - pv) > 14) arrow(gg, pv, ax, e, ax, col, 5.5, { head: 15 });
        dot(gg, [pv, ax], { r: 6.5, hollow: true, color: col, width: 3.2 });
        T(gg, pv + (gt ? 12 : -12), ax + 28, label, { size: 19, anchor: gt ? "start" : "end", fill: col, weight: 600, opacity: sub(t, 0.5, 1) });
      };
      ray(x0, gt3, "key", a3, 1 - a4, solTxt(gt3, x0));
      ray(xr, gt4, "main", a4, 1, solTxt(gt4, xr));

      // 交点
      if (a1 > 0){
        const t = sub(a1, 0, 0.4), lab = `(${fmt(x0)}, ${fmt(y0)})`, w = wpx(lab) + 6;
        dot(g, X, { r: 6.5 * easeOut(t), color: "ok" }); if (s === 1) pulse(g, X, t, "ok", 9);
        // 四个斜角方向里挑一个不压两条线的
        const clear = (bx) => [f1, f2].every(f => { const c = [[bx[0], bx[1]], [bx[2], bx[1]], [bx[0], bx[3]], [bx[2], bx[3]]].map(p => Math.sign(sy(f((p[0] - sx(0)) / u)) - p[1]));
          return c.every(v => v === c[0]); });
        let pos = null;
        const cand = [];
        for (const d of [10, 18, 28]) for (const [dx, dy] of [[1, -1], [-1, -1], [1, 1], [-1, 1]]) cand.push([dx > 0 ? X[0] + d : X[0] - d - w, dy < 0 ? X[1] - d - 20 : X[1] + d]);
        for (const d of [16, 28, 42, 60]) for (let a = 0; a < 360; a += 15){ const c = [X[0] + Math.cos(a * Math.PI / 180) * (d + w / 2), X[1] + Math.sin(a * Math.PI / 180) * (d + 10)]; cand.push([c[0] - w / 2, c[1] - 10]); }
        for (const [bx0, by0] of cand){
          const bx = [bx0, by0, bx0 + w, by0 + 20];
          if (bx[0] < X0 + 4 || bx[2] > X1 - 4 || bx[1] < Y0 + 4 || bx[3] > Y1 - 4) continue;
          if (bx[0] < sx(0) + 4 && bx[2] > sx(0) - 4) continue;
          if (bx[1] < sy(0) + 40 && bx[3] > sy(0) - 4) continue;              // 让开 x 轴和轴下方的解集标注
          if (obs.some(o => hit(o, [bx[0] - 4, bx[1] - 4, bx[2] + 4, bx[3] + 4]))) continue;
          if (clear(bx)){ pos = bx; break; } }
        if (pos) obs.push(pos);
        if (pos) T(g, pos[0] + 3, pos[3] - 4, lab, { size: 19, fill: "ok", weight: 600, opacity: sub(a1, 0.3, 0.7) });
      }

      // 夹角区域里的“谁大”
      if (a2 > 0){
        [1, -1].forEach((side, j) => {
          const edge = side > 0 ? XR : xl, top = side > 0 ? up : 3 - up;
          let xm = null, ym = 0;
          for (const r of [0.62, 0.45, 0.8, 0.3]){ const D = (edge - x0) * r, x = x0 + D, y = (f1(x) + f2(x)) / 2;
            if (Math.abs((k1 - k2) * D) * u < 46 || Math.abs(D) * u < 70) continue;
            if (sy(y) < Y0 + 20 || sy(y) > Y1 - 20 || Math.abs(sy(y) - sy(0)) < 44 || Math.abs(sx(x) - sx(0)) < 50) continue;
            const w = 80, bx = [sx(x) - w / 2 - 6, sy(y) - 16, sx(x) + w / 2 + 6, sy(y) + 14];
            if (obs.some(o => hit(o, bx))) continue;
            xm = x; ym = y; break; }
          if (xm == null) return;
          T(g, sx(xm), sy(ym) + 7, `\`y\`_{${top}} > \`y\`_{${3 - top}}`, { size: 19, anchor: "middle", fill: top === 1 ? "main" : "alt", weight: 600, opacity: sub(a2, 0.3 + j * 0.4, 0.6 + j * 0.4) });
        });
      }

      // 右侧小结
      const cg = card(g, 604, 70, 332, 438, { opacity: a0 }), L = 622;
      const line = (yy, txt, o, fill = "ink", size = 18, w = 400) => T(cg, L, yy, txt, { size, fill, weight: w, opacity: o, halo: false });
      line(104, "`y`_{1} = " + rhs(k1, b1), sub(a0, 0.3, 0.7), "main", 22, 600);
      line(136, "`y`_{2} = " + rhs(k2, b2), sub(a0, 0.55, 0.95), "alt", 22, 600);
      if (a1 > 0){ line(186, `交点 (${fmt(x0)}, ${fmt(y0)})`, sub(a1, 0.3, 0.6), "ok", 20, 600);
        line(216, `方程 ${rhs(k1, b1)} = ${rhs(k2, b2)}`, sub(a1, 0.5, 0.8));
        line(242, `的解是 \`x\` = ${fmt(x0)}`, sub(a1, 0.6, 0.9)); }
      if (a2 > 0){ const R = fmt(x0);
        line(292, `\`x\` > ${R} 时，\`y\`_{${up}} > \`y\`_{${3 - up}}`, sub(a2, 0.3, 0.6), up === 1 ? "main" : "alt", 18, 600);
        line(320, `\`x\` < ${R} 时，\`y\`_{${3 - up}} > \`y\`_{${up}}`, sub(a2, 0.7, 1), up === 1 ? "alt" : "main", 18, 600); }
      if (a3 > 0){ line(370, "`y`_{1} > `y`_{2} 的解集：", sub(a3, 0.3, 0.6), "key");
        line(398, solTxt(gt3, x0), sub(a3, 0.5, 0.9), "key", 22, 600); }
      if (a4 > 0){ line(446, `${rhs(k1, b1)} > 0 的解集：`, sub(a4, 0.3, 0.6), "main");
        line(474, solTxt(gt4, xr), sub(a4, 0.5, 0.9), "main", 22, 600); }
    }
  };
})());
