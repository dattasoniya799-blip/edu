/* 反比例函数 y = k/x 的图象与性质 */
JY.register((() => {
  const { S, T, fracT, arrow, vis, sub, ease, easeOut, num, numFrac, numH, fracH, seg, dot, pulse, poly, geo } = JY;
  const X0 = 50, Y0 = 64, X1 = 580, Y1 = 572, PX = 628;
  const Q = ["一", "二", "三", "四"];

  /* 取点：从 x = 1/2、1、2、3、4、6 里挑“横纵坐标都不太大”的 4 个（优先 y 是整数的），画面范围 R 由它们决定 */
  function build(P){
    const K = P.k, a = Math.abs(K);
    const cand = [0.5, 1, 2, 3, 4, 6].map(x => ({ x, m: Math.max(x, a / x), int: Number.isInteger(a / x) ? 0 : 1 }))
      .sort((p, q) => p.m - q.m || p.int - q.int).slice(0, 4).map(p => p.x).sort((p, q) => p - q);
    const R = Math.max(3, Math.max(...cand.map(x => Math.max(x, a / x))) + 1);
    const xs = [...cand.map(x => -x).reverse(), ...cand];
    const pts = xs.map(x => [x, K / x]);
    // 讲对称时用的点：x > 0 里最靠近“顶点” √|k| 的那个
    const ax = cand.slice().sort((p, q) => Math.abs(p - Math.sqrt(a)) - Math.abs(q - Math.sqrt(a)))[0];
    const A = [ax, K / ax], quads = K > 0 ? [0, 2] : [1, 3];
    return { K, R, cand, xs, pts, A, quads };
  }
  const pt = p => `(${numFrac(p[0])}, ${numFrac(p[1])})`;
  const ptH = p => `(${numH(p[0])}, ${numH(p[1])})`;

  return {
    id: "math-func-inverse-graph", subject: "数学", module: "函数", title: "反比例函数的图象与性质",
    desc: "给定 k，画 y = k/x：列表描点、连成双曲线，再讲所在象限、增减性（在每个象限内）、关于原点对称、不与坐标轴相交。讲反比例函数图象和性质时用。",
    kps: ["反比例函数的图象", "反比例函数的性质", "k 的符号与图象所在象限", "反比例函数的增减性", "双曲线的对称性"],
    params: [ { key: "k", label: "k", min: -12, max: 12, step: 1 } ],
    presets: [
      { name: "y = 6/x（k > 0）", p: { k: 6 } },
      { name: "y = −6/x（k < 0）", p: { k: -6 } },
      { name: "y = 1/x", p: { k: 1 } },
      { name: "y = −2/x", p: { k: -2 } },
      { name: "y = 12/x（|k| 较大）", p: { k: 12 } },
      { name: "填错的例子（k = 0）", p: { k: 0 }, bad: true } ],
    validate(P){
      if (P.k === 0) return "k 不能等于 0：k = 0 时 y = 0，不是反比例函数。请取 −12 ~ 12 中不为 0 的整数。";
      if (!Number.isInteger(P.k)) return `k = ${num(P.k)} 不是整数。请取 −12 ~ 12 中不为 0 的整数。`;
      return null;
    },
    stepNames: ["建立坐标系", "列表描点", "连成双曲线", "所在象限", "增减性", "中心对称", "与坐标轴"],
    caption(P, s){
      const { K, cand, A } = build(P), pos = K > 0, kH = `<i>k</i> = ${num(K)}`;
      const ex = `<i>y</i> = ${K < 0 ? "−" : ""}${fracH(Math.abs(K), "<i>x</i>")}`;
      switch (s){
        case 0: return `画反比例函数 ${ex} 的图象，先建立平面直角坐标系。`;
        case 1: return `列表：取 <i>x</i> = ${cand.map(x => "±" + numH(x)).join("、")}，算出对应的 <i>y</i>，描出这 8 个点。<i>x</i> 不能取 0。`;
        case 2: return `用平滑的曲线顺次连接各点，在 <i>y</i> 轴两侧各得一支，合起来叫<b>双曲线</b>。`;
        case 3: return `${kH} ${pos ? "&gt;" : "&lt;"} 0，<i>x</i>、<i>y</i> ${pos ? "同号" : "异号"}，所以两支分别在<b>第${pos ? "一、三" : "二、四"}象限</b>。`;
        case 4: return `${kH} ${pos ? "&gt;" : "&lt;"} 0，<b>在每个象限内，<i>y</i> 随 <i>x</i> 的增大而${pos ? "减小" : "增大"}</b>。不能离开“每个象限内”去说。`;
        case 5: return `点 <i>A</i>${ptH(A)} 关于原点的对称点 <i>A</i>′${ptH([-A[0], -A[1]])} 也在图象上：双曲线<b>关于原点成中心对称</b>。`;
        default: return `<i>x</i> ≠ 0，<i>y</i> = ${num(K)}/<i>x</i> 也不会等于 0，所以双曲线越来越接近坐标轴，但<b>永远不与坐标轴相交</b>。`;
      }
    },
    draw(g, P, s, k){
      const { K, R, xs, pts, A, quads } = build(P), pos = K > 0, f = x => K / x;
      const pl = JY.plane({ xmin: -R, xmax: R, ymin: -R, ymax: R, box: [X0, Y0, X1, Y1], tickX: R > 8 ? 2 : 1, tickY: R > 8 ? 2 : 1 });
      const { sx, sy, xl, xr } = pl, P2 = pl.P;
      const a = [0, 1, 2, 3, 4, 5, 6].map(i => vis(s, k, i));
      T(g, 24, 38, "反比例函数的图象与性质", { size: 27, fill: "main", weight: 600, halo: false });

      // 第 4 步：所在象限的浅色底（画在最下面）
      if (a[3] > 0){
        const o = ease(sub(a[3], 0, 0.6)), sgn = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
        quads.forEach(q => { const [ux, uy] = sgn[q];
          S(g, "rect", { x: Math.min(sx(0), ux > 0 ? X1 : X0), y: Math.min(sy(0), uy > 0 ? Y0 : Y1), width: ux > 0 ? X1 - sx(0) : sx(0) - X0, height: uy > 0 ? sy(0) - Y0 : Y1 - sy(0),
            fill: "mainS", opacity: 0.55 * o }); });
      }
      // 沿曲线内侧的箭头路径（第 5 步用；先算出来，刻度数字要给它让位）
      const xa = Math.abs(K) / (0.72 * R), xb = 0.72 * R;
      const arrowPath = side => { const m = 40, path = [];
        for (let i = 0; i <= m; i++){ const x = side > 0 ? xa + (xb - xa) * i / m : -xb + (xb - xa) * i / m, p = P2([x, f(x)]);
          const tan = geo.unit([pl.ux, (K / (x * x)) * pl.uy]), nrm = [-tan[1], tan[0]], toO = geo.sub([sx(0), sy(0)], p);
          const d = geo.dot(nrm, toO) > 0 ? nrm : [-nrm[0], -nrm[1]];
          path.push([p[0] + d[0] * 15, p[1] + d[1] * 15]); }
        return path; };
      const paths = [arrowPath(1), arrowPath(-1)];
      // 刻度数字被点、曲线、箭头压住的就不写
      const obs = [];
      if (a[1] > 0) pts.forEach(p => obs.push(P2(p)));
      if (a[2] > 0) for (let i = 1; i <= 600; i++){ const v = R * 1.05 * i / 600; [v, -v].forEach(t => { obs.push(P2([t, f(t)])); obs.push(P2([K / t, t])); }); }
      if (a[4] > 0) paths.forEach(pp => pp.forEach(q => obs.push(q)));
      if (a[5] > 0){ obs.push(P2(A)); obs.push(P2([-A[0], -A[1]])); }
      const hit = (x0, y0, x1, y1) => obs.some(q => q[0] > x0 && q[0] < x1 && q[1] > y0 && q[1] < y1);
      const busyX = [], busyY = [], ax0 = sy(0), ay0 = sx(0);
      for (let i = Math.ceil(xl / pl.tickX); i * pl.tickX <= xr; i++){ const px = sx(i * pl.tickX); if (i && hit(px - 15, ax0 + 3, px + 15, ax0 + 30)) busyX.push([px, px]); }
      for (let j = Math.ceil(pl.yb / pl.tickY); j * pl.tickY <= pl.yt; j++){ const py = sy(j * pl.tickY); if (j && hit(ay0 - 36, py - 12, ay0 - 2, py + 12)) busyY.push(py); }
      pl.grid(g, { opacity: a[0] });
      pl.axes(g, { progress: a[0], opacity: a[0], busyX, busyY });

      // 第 7 步：两条坐标轴高亮
      if (a[6] > 0){
        const t = ease(sub(a[6], 0, 0.6));
        seg(g, [sx(0), sy(0)], [lerpX(sx(0), X1, t), sy(0)], { color: "keyS", width: 10 });
        seg(g, [sx(0), sy(0)], [lerpX(sx(0), X0, t), sy(0)], { color: "keyS", width: 10 });
        seg(g, [sx(0), sy(0)], [sx(0), lerpX(sy(0), Y0, t)], { color: "keyS", width: 10 });
        seg(g, [sx(0), sy(0)], [sx(0), lerpX(sy(0), Y1, t)], { color: "keyS", width: 10 });
      }
      function lerpX(p, q, t){ return p + (q - p) * t; }

      // 右侧：解析式（竖式分数）
      const ex = T(g, PX, 112, "`y` = " + (K < 0 ? "−" : ""), { size: 28, fill: "main", weight: 600, opacity: a[0] });
      let w = 64 + (K < 0 ? 18 : 0); try { w = ex.getComputedTextLength(); } catch (e) {}
      fracT(g, PX + w + (K < 0 ? 5 : 10) + (String(Math.abs(K)).length * 15 + 6) / 2, 103, String(Math.abs(K)), "`x`", { size: 28, fill: "main", weight: 600, opacity: a[0] });

      // 第 2 步：列表（第 4 步时淡出，位置让给性质）
      const n = xs.length, tabO = a[1] * (1 - sub(a[3], 0, 0.4));
      if (tabO > 0){
        const tg = S(g, "g", { opacity: tabO }), cx1 = PX + 60, cx2 = PX + 190, top = 150, rh = 28;
        T(tg, cx1, top + 20, "`x`", { size: 20, anchor: "middle" });
        T(tg, cx2, top + 20, "`y` = " + num(K) + "/`x`", { size: 19, anchor: "middle" });
        S(tg, "line", { x1: PX, y1: top + 30, x2: PX + 260, y2: top + 30, stroke: "ink", "stroke-width": 1.6 });
        S(tg, "line", { x1: PX + 120, y1: top, x2: PX + 120, y2: top + 34 + n * rh, stroke: "ink", "stroke-width": 1.6 });
        xs.forEach((x, i) => { const o = sub(a[1], i / n * 0.85, i / n * 0.85 + 0.2); if (o <= 0) return;
          const y = top + 30 + rh * (i + 1) - 4;
          T(tg, cx1, y, numFrac(x), { size: 19, anchor: "middle", opacity: o });
          T(tg, cx2, y, numFrac(K / x), { size: 19, anchor: "middle", fill: "main", opacity: o }); });
      }

      // 第 2 步：描点
      if (a[1] > 0){
        const dimmed = 1 - 0.4 * a[2];
        pts.forEach((p, i) => { const o = sub(a[1], i / n * 0.85, i / n * 0.85 + 0.2); if (o <= 0) return;
          dot(g, P2(p), { r: 5.5 * (0.4 + 0.6 * easeOut(o)), color: "main", opacity: o * dimmed }); });
      }

      // 第 3 步：两支曲线
      if (a[2] > 0){
        pl.plot(g, f, { from: xl, to: -1e-6, progress: a[2], n: 900 });
        pl.plot(g, f, { from: 1e-6, to: xr, progress: a[2], n: 900 });
      }

      // 第 4 步：象限名称
      if (a[3] > 0){
        const o = sub(a[3], 0.4, 0.8);
        quads.forEach(q => { const right = q === 0 || q === 3, up = q < 2;
          T(g, right ? X1 - 10 : X0 + 10, up ? Y0 + 28 : Y1 - 14, `第${Q[q]}象限`, { size: 19, anchor: right ? "end" : "start", fill: "main", weight: 600, opacity: o }); });
        const tg = S(g, "g", { opacity: sub(a[3], 0.4, 0.9) });
        T(tg, PX, 172, "`k` = " + num(K) + (pos ? " > 0，" : " < 0，"), { size: 21, fill: "key", weight: 600 });
        T(tg, PX, 204, `图象在第${pos ? "一、三" : "二、四"}象限`, { size: 21, fill: "key", weight: 600 });
      }

      // 第 5 步：沿曲线（内侧）的箭头，表示 x 增大时 y 的变化
      if (a[4] > 0){
        const t = ease(sub(a[4], 0, 0.8)), o = s > 4 ? 0.55 : 1, m = 40;
        paths.forEach(path => {
          const cut = Math.max(2, Math.round(m * t)), part = path.slice(0, cut + 1);
          poly(g, part.slice(0, -1), { close: false, stroke: "key", width: 3, opacity: o });
          const e = part[part.length - 1], b = part[part.length - 3];
          arrow(g, b[0], b[1], e[0], e[1], "key", 3, { opacity: o });
        });
        const tg = S(g, "g", { opacity: sub(a[4], 0.5, 0.9) });
        T(tg, PX, 258, "在每个象限内，", { size: 21, fill: "key", weight: 600 });
        T(tg, PX, 290, "`y` 随 `x` 的增大而" + (pos ? "减小" : "增大"), { size: 21, fill: "key", weight: 600 });
      }

      // 第 6 步：中心对称
      if (a[5] > 0){
        const A2 = [-A[0], -A[1]], pa = P2(A), pb = P2(A2), O = [sx(0), sy(0)];
        seg(g, pa, pb, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a[5], 0, 0.5)) });
        if (s === 5) pulse(g, O, sub(a[5], 0.4, 1), "ok", 6);
        dot(g, pa, { r: 6, color: "ok", opacity: sub(a[5], 0, 0.2) });
        dot(g, pb, { r: 6 * easeOut(sub(a[5], 0.4, 0.6)) + 0.01, color: "ok" });
        const lab = (p, mp, nm) => { const r = mp[0] > 0, u = mp[1] > 0;
          T(g, p[0] + (r ? 12 : -12), p[1] + (u ? -12 : 26), nm + pt(mp), { size: 19, anchor: r ? "start" : "end", fill: "ok", weight: 600, opacity: sub(a[5], 0.5, 0.9) }); };
        lab(pa, A, "`A`"); lab(pb, A2, "`A`′");
        const tg = S(g, "g", { opacity: sub(a[5], 0.5, 0.9) });
        T(tg, PX, 344, "关于原点 `O` 成中心对称", { size: 21, fill: "ok", weight: 600 });
        T(tg, PX, 376, "`A`" + pt(A) + " 与 `A`′" + pt(A2), { size: 19, fill: "ok" });
      }

      // 第 7 步：不与坐标轴相交
      if (a[6] > 0){
        const tg = S(g, "g", { opacity: sub(a[6], 0.4, 0.9) });
        T(tg, PX, 430, "`x` ≠ 0，`y` ≠ 0，", { size: 21, fill: "key", weight: 600 });
        T(tg, PX, 462, "图象与坐标轴没有交点", { size: 21, fill: "key", weight: 600 });
      }
    }
  };
})());
