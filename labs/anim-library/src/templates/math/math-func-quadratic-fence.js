/* 面积最大问题（围栏）：一面靠墙，篱笆总长 L，墙长 w。设垂直于墙的边为 x，S = x(L − 2x)。左边场地随 x 变化，右边 S–x 图象同步 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, num, dot, seg, pulse } = JY;
  const FX = 262, WY = 108, FW = 320, FH = 232;                          // 场地：墙的中点 x、墙的 y、可用宽、可用高
  const GX0 = 512, GX1 = 900, GY0 = 96, GY1 = 492;                       // 图象区

  function build(P){
    const { L, w } = P, hi = L / 2, lo = Math.max(0, (L - w) / 2);
    const Sx = x => x * (L - 2 * x), xv = L / 4, Sv = L * L / 8, inside = xv >= lo - 1e-9;
    const xo = inside ? xv : lo, So = Sx(xo);                             // 最大值点
    const xd = lo + 0.3 * (hi - lo);                                      // 开头示意用的 x
    const wmax = Math.min(L, w), u = Math.min(FW / wmax, FH / hi);
    const ux = (GX1 - GX0 - 70) / hi, uy = (GY1 - GY0 - 100) / Sv;
    const pl2 = JY.plane({ xmin: -40 / ux, xmax: hi + 30 / ux, ymin: -40 / uy, ymax: Sv + 60 / uy, box: [GX0, GY0, GX1, GY1], equal: false });
    return { hi, lo, Sx, xv, Sv, inside, xo, So, xd, u, pl: pl2 };
  }
  const N = v => num(v, 2);
  const range = b => b.lo > 1e-9 ? `${N(b.lo)} ≤ \`x\` < ${N(b.hi)}` : `0 < \`x\` < ${N(b.hi)}`;
  const rangeH = b => range(b).replace(/`([^`]*)`/g, "<i>$1</i>");
  /* 第 s 步、进度 k 时场地的 x */
  function curX(b, s, k){
    const ex = b.hi - 0.05 * (b.hi - b.lo), lx = b.lo > 1e-9 ? b.lo : 0.06 * b.hi;
    if (s < 3) return b.xd;
    if (s === 3){ if (k < 0.3) return lerp(b.xd, ex, ease(k / 0.3)); if (k < 0.75) return lerp(ex, lx, ease((k - 0.3) / 0.45)); return lerp(lx, b.xd, ease((k - 0.75) / 0.25)); }
    if (s === 4) return lerp(b.xd, b.xo, ease(sub(k, 0, 0.6)));
    return b.xo;
  }

  return {
    id: "math-func-quadratic-fence", subject: "数学", module: "函数", title: "面积最大问题（围栏）",
    desc: "一面靠墙、用总长 L 的篱笆围矩形场地，墙长 w。设垂直于墙的边为 x，得 S = x(L − 2x) 及 x 的范围，左边场地随 x 变化、右边 S–x 图象同步；墙够长时顶点处面积最大，墙不够长时最大值在范围端点取得。",
    kps: ["二次函数的应用（最大面积问题）", "二次函数的最值", "自变量的实际取值范围", "顶点不在取值范围内时的最值"],
    params: [
      { key: "L", label: "篱笆总长 L", min: 8, max: 100, step: 2, unit: "m" },
      { key: "w", label: "墙长 w", min: 2, max: 120, step: 1, unit: "m" } ],
    presets: [
      { name: "墙足够长", p: { L: 20, w: 15 } },
      { name: "墙长正好等于 L/2", p: { L: 40, w: 20 } },
      { name: "墙不够长（端点处最大）", p: { L: 20, w: 8 } },
      { name: "墙比篱笆还长", p: { L: 24, w: 30 } },
      { name: "墙很短", p: { L: 60, w: 18 } },
      { name: "填错的例子（墙太短）", p: { L: 40, w: 5 }, bad: true } ],
    validate(P){
      if (P.w < P.L / 5) return `墙长 ${num(P.w)} m 不到篱笆总长 ${num(P.L)} m 的五分之一，围出的场地又窄又长，没有讨论价值。请让墙长 w ≥ ${num(P.L / 5)}。`;
      return null;
    },
    stepNames: ["情景", "设边长为 x", "列式与范围", "画出图象", "求最大面积", "结论"],
    dur: [1300, 1300, 1500, 4200, 1800, 1300],
    caption(P, s){
      const b = build(P), L = N(P.L), w = N(P.w);
      switch (s){
        case 0: return `用总长 ${L} m 的篱笆围一块矩形场地，一面靠墙，墙长 ${w} m。怎样围，场地面积最大？`;
        case 1: return `设垂直于墙的边长为 <i>x</i> m，两条这样的边共 2<i>x</i> m，平行于墙的边就是 (${L} − 2<i>x</i>) m。`;
        case 2: return `<b><i>S</i> = <i>x</i>(${L} − 2<i>x</i>) = −2<i>x</i><sup>2</sup> + ${L}<i>x</i></b>。由 0 &lt; ${L} − 2<i>x</i> ≤ ${w}${b.lo > 1e-9 ? "" : " 及 <i>x</i> &gt; 0"}，得 ${rangeH(b)}。`;
        case 3: return `画出图象（两轴单位长度不同）。<i>x</i> 在范围内变化，场地形状和面积跟着变，对应的点在抛物线的实线部分上移动。`;
        case 4: return b.inside ? `顶点横坐标 <i>x</i> = ${N(b.xv)} 在范围内，所以 <b><i>x</i> = ${N(b.xv)} 时 <i>S</i> 最大 = ${N(b.Sv)}</b>。`
          : `顶点横坐标 ${N(b.xv)} 不在范围内。在范围内 <i>S</i> 随 <i>x</i> 增大而减小，<b><i>x</i> = ${N(b.lo)} 时 <i>S</i> 最大 = ${N(b.So)}</b>。`;
        default: return b.inside ? `垂直于墙的边 ${N(b.xo)} m、平行于墙的边 ${N(P.L - 2 * b.xo)} m 时，面积最大，为 <b>${N(b.So)} m²</b>。`
          : `墙不够长，最大值在范围的端点取得：平行于墙的边用满整面墙 ${w} m，垂直于墙的边 ${N(b.xo)} m，最大面积 <b>${N(b.So)} m²</b>。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { pl, u } = b, { sx, sy } = pl;
      T(g, 24, 38, "面积最大问题（围栏）", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const x = curX(b, s, k), par = P.L - 2 * x, Sxx = b.Sx(x);

      // ---- 场地 ----
      const wallPx = P.w * u, broken = wallPx > 420, wl = Math.min(wallPx, 420);
      const wg = S(g, "g", { opacity: sub(a0, 0, 0.3) });
      S(wg, "line", { x1: FX - wl / 2, y1: WY, x2: FX + wl / 2, y2: WY, stroke: "ink", "stroke-width": 5 });
      for (let xx = FX - wl / 2 + 4; xx <= FX + wl / 2; xx += 12) S(wg, "line", { x1: xx, y1: WY - 2, x2: xx + 8, y2: WY - 11, stroke: "aux", "stroke-width": 1.6 });
      if (broken) [-1, 1].forEach(sg => { const ex = FX + sg * wl / 2; S(wg, "path", { d: `M${ex} ${WY - 14} l${sg * 5} 5 l${-sg * 10} 4 l${sg * 5} 5`, fill: "none", stroke: "ink", "stroke-width": 2 }); });
      T(wg, FX, WY - 20, `墙（长 ${N(P.w)} m）${broken ? "，未画全" : ""}`, { size: 18, anchor: "middle", fill: "aux" });

      const hw = par * u / 2, hpx = x * u, xl = FX - hw, xr = FX + hw, yb = WY + hpx;
      const pr = ease(sub(a0, 0.25, 1));
      if (a0 > 0){
        if (a1 > 0) S(g, "rect", { x: xl, y: WY, width: Math.max(0, xr - xl), height: hpx, fill: "mainS", opacity: 0.7 * a1 });
        const pts = [[xl, WY], [xl, yb], [xr, yb], [xr, WY]];               // 三面篱笆按顺序画出
        const total = 2 * hpx + (xr - xl); let left = pr * total;
        for (let i = 0; i < 3; i++){ const a = pts[i], c = pts[i + 1], len = JY.geo.dist(a, c); if (left <= 0) break;
          seg(g, a, c, { color: "main", width: 3.6, progress: len < 1e-6 ? 1 : left / len }); left -= len; }
        [[xl, WY], [xr, WY]].forEach(p => dot(g, p, { r: 3.5, color: "main", opacity: pr }));
      }
      // 边长标注：先是字母，画图象之后是数
      if (a1 > 0){
        const sym = s < 3, op = sub(a1, 0, 0.6);
        const xs = sym ? "`x`" : N(x), ps = sym ? `${N(P.L)} − 2\`x\`` : N(par);
        T(g, xl - 10, WY + hpx / 2 + 7, xs, { size: 20, anchor: "end", fill: "key", weight: 600, opacity: op });
        T(g, xr + 10, WY + hpx / 2 + 7, xs, { size: 20, fill: "key", weight: 600, opacity: op });
        T(g, FX, yb + 27, ps, { size: 20, anchor: "middle", fill: "main", weight: 600, opacity: sub(a1, 0.3, 0.9) });
      }
      // 读数行
      const RY = 404;
      if (s === 0) T(g, FX, RY, `篱笆总长 ${N(P.L)} m（三面）`, { size: 20, anchor: "middle", fill: "main", opacity: sub(a0, 0.5, 1) });
      if (a3 > 0) T(g, FX, RY, `\`x\` = ${N(x)}，\`S\` = ${N(x)} × ${N(par)} = ${N(Sxx)}`, { size: 20, anchor: "middle", fill: "key", opacity: sub(a3, 0, 0.2) });

      // ---- 式子 ----
      const LX = 30;
      if (a2 > 0){
        T(g, LX, 452, `\`S\` = \`x\`(${N(P.L)} − 2\`x\`) = −2\`x\`^{2} + ${N(P.L)}\`x\``, { size: 22, weight: 600, opacity: sub(a2, 0, 0.5) });
        T(g, LX, 492, `0 < ${N(P.L)} − 2\`x\` ≤ ${N(P.w)} ⇒ ${range(b)}`, { size: 21, opacity: sub(a2, 0.5, 1) });
      }
      if (a4 > 0){
        const t = b.inside ? `顶点在范围内：\`x\` = ${N(b.xv)} 时 \`S\` 最大` : `顶点 \`x\` = ${N(b.xv)} 不在范围内，取端点 \`x\` = ${N(b.lo)}`;
        T(g, LX, 532, t, { size: 21, fill: "key", weight: 600, opacity: sub(a4, 0.3, 0.8) });
      }

      // ---- 图象 ----
      if (a3 > 0){
        const busyX = [], busyY = [];
        pl.grid(g, { opacity: a3 * 0.7 });
        pl.axes(g, { opacity: sub(a3, 0, 0.15), progress: sub(a3, 0, 0.15), xName: "`x`/m", yName: "`S`/m^{2}", busyX, busyY });
        const pg = sub(a3, 0.05, 0.3), f = b.Sx;
        if (b.lo > 1e-9) pl.plot(g, f, { from: 0, to: b.lo, color: "aux", width: 2.4, dash: "7 6", progress: pg });
        pl.plot(g, f, { from: b.lo, to: b.hi, progress: pg });
        if (pg >= 1){
          if (b.lo > 1e-9) dot(g, [sx(b.lo), sy(f(b.lo))], { r: 5.5, color: "main" });
          dot(g, [sx(b.hi), sy(0)], { r: 5.5, hollow: true, color: "main" });
        }
        // 当前点
        const cp = [sx(x), sy(Sxx)], op = sub(a3, 0.25, 0.32);
        if (op > 0){ seg(g, cp, [cp[0], sy(0)], { color: "key", width: 1.8, dash: "5 5", opacity: op }); dot(g, cp, { r: 6.5, color: "key", opacity: op }); }
      }
      if (a4 > 0){
        const op = sub(a4, 0.4, 1), V = [sx(b.xv), sy(b.Sv)];
        if (b.inside){
          pl.drop(g, b.xv, b.Sv, { opacity: op });
          T(g, V[0], V[1] - 16, `顶点(${N(b.xv)}, ${N(b.Sv)})`, { size: 19, fill: "key", weight: 600, anchor: "middle", opacity: op });
          if (s === 4) pulse(g, V, sub(a4, 0.5, 1));
        } else {
          dot(g, V, { r: 6, hollow: true, color: "aux", opacity: op });
          T(g, V[0] - 4, V[1] - 16, `顶点(${N(b.xv)}, ${N(b.Sv)})`, { size: 18, fill: "aux", anchor: "end", opacity: op });
          const E = [sx(b.lo), sy(b.So)];
          pl.drop(g, b.lo, b.So, { opacity: op });
          T(g, E[0] + 14, E[1] - 12, `(${N(b.lo)}, ${N(b.So)})`, { size: 19, fill: "key", weight: 600, opacity: op });
          if (s === 4) pulse(g, E, sub(a4, 0.5, 1));
        }
      }
      // ---- 结论 ----
      if (a5 > 0){
        const cg = S(g, "g", { opacity: a5 });
        S(cg, "rect", { x: 504, y: 520, width: 430, height: 62, rx: 8, fill: "okS" });
        T(cg, 719, 547, b.inside ? `垂直于墙 ${N(b.xo)} m，平行于墙 ${N(P.L - 2 * b.xo)} m` : `平行于墙的边用满墙长 ${N(P.w)} m`, { size: 19, fill: "ok", anchor: "middle", halo: false });
        T(cg, 719, 573, `最大面积 \`S\` = ${N(b.So)} m^{2}`, { size: 21, fill: "ok", weight: 600, anchor: "middle", halo: false });
      }
    }
  };
})());
