/* 反比例函数中 k 的几何意义：矩形面积 = |k|，三角形面积 = |k|/2 */
JY.register((() => {
  const { S, T, fracT, vis, sub, ease, easeOut, num, numFrac, numH, fracH, seg, dot, poly, pulse, rightAngle, geo } = JY;
  const X0 = 50, Y0 = 64, X1 = 580, Y1 = 572, PX = 628;

  function build(P){
    const K = P.k, x0 = P.x0, y0 = K / x0, asp = Math.abs(x0 / y0);
    // 移动后的点 P′：让矩形明显变形，又尽量不把画面撑大
    const m = x => Math.max(Math.abs(x), Math.abs(K / x));
    // 候选：横坐标是 0.5 的倍数、纵坐标尽量简单、矩形长宽比变化至少 3 倍、画面别太大
    let x1 = null, best = Infinity;
    for (let i = 1; i <= 16; i++){ const c = Math.sign(x0) * i / 2, y = K / c, ay = Math.abs(y);
      if (ay < 0.5 || ay > 8 || Math.abs(Math.log(Math.abs(c / y) / asp)) < Math.log(3) - 1e-9) continue;
      const d = Number.isInteger(y) ? 0 : Number.isInteger(2 * y) ? 0.5 : 2.5, cost = Math.max(m(c), m(x0)) + d;
      if (cost < best - 1e-9){ best = cost; x1 = c; } }
    if (x1 == null){ const c1 = 2 * x0, c2 = x0 / 2; x1 = asp <= 0.5 ? c1 : asp >= 2 ? c2 : (m(c1) <= m(c2) ? c1 : c2); }
    const y1 = K / x1;
    const R = Math.max(3, Math.ceil(Math.max(m(x0), m(x1)) + 1.4));
    // P 所在的象限给足地方，另一边只露出一部分（能看见另一支）
    const sxn = Math.sign(x0), syn = Math.sign(y0), r2 = 0.5 * R;
    const view = { xmin: sxn > 0 ? -r2 : -R, xmax: sxn > 0 ? R : r2, ymin: syn > 0 ? -r2 : -R, ymax: syn > 0 ? R : r2 };
    return { K, x0, y0, x1, y1, R, view };
  }
  const par = v => v < 0 ? "(" + numFrac(v) + ")" : numFrac(v);
  const pt = (x, y) => `(${numFrac(x)}, ${numFrac(y)})`;
  const ptH = (x, y) => `(${numH(x)}, ${numH(y)})`;
  /* 估计文字宽度（汉字按 1 个字号，其余按 0.55） */
  const textW = (s, size) => { let w = 0; for (const ch of String(s).replace(/`|_\{|\^\{|\}/g, "")) w += /[　-鿿＀-￯]/.test(ch) ? size : /[()（）,，.′]/.test(ch) ? size * 0.4 : size * 0.6; return w; };

  return {
    id: "math-func-inverse-k-area", subject: "数学", module: "函数", title: "反比例函数 k 的几何意义",
    desc: "在 y = k/x 上取点 P，向两轴作垂线围成矩形，面积等于 |k|；P 沿曲线移动时面积不变；连 OP 得三角形面积 |k|/2。讲 k 的几何意义、求面积或由面积求 k 时用。",
    kps: ["反比例函数中 k 的几何意义", "反比例函数图象上点的坐标特征", "由图形面积求 k", "反比例函数与三角形、矩形面积"],
    params: [
      { key: "k", label: "k", min: -12, max: 12, step: 1 },
      { key: "x0", label: "点 P 的横坐标", min: -6, max: 6, step: 0.5 } ],
    presets: [
      { name: "k = 6，P(2, 3)", p: { k: 6, x0: 2 } },
      { name: "k < 0，P 在第二象限", p: { k: -6, x0: -3 } },
      { name: "P 在第三象限", p: { k: 4, x0: -1 } },
      { name: "P 在第四象限，坐标是分数", p: { k: -5, x0: 2 } },
      { name: "k = 12，P(4, 3)", p: { k: 12, x0: 4 } },
      { name: "填错的例子（x₀ = 0）", p: { k: 6, x0: 0 }, bad: true } ],
    validate(P){
      if (P.k === 0) return "k 不能等于 0（k = 0 时不是反比例函数）。请取 −12 ~ 12 中不为 0 的整数。";
      if (!Number.isInteger(P.k)) return `k = ${num(P.k)} 不是整数。请取 −12 ~ 12 中不为 0 的整数。`;
      if (P.x0 === 0) return "点 P 的横坐标不能是 0：反比例函数中 x ≠ 0。请取 −6 ~ 6 中不为 0 的数。";
      const y0 = Math.abs(P.k / P.x0);
      if (y0 > 8) return `P 的纵坐标 |${num(P.k)}/${num(P.x0)}| = ${num(y0)} 太大，矩形太细画不清。请把 |x0| 取大一些（至少 ${num(Math.ceil(Math.abs(P.k) / 8 * 2) / 2)}）。`;
      if (y0 < 0.5) return `P 的纵坐标 |${num(P.k)}/${num(P.x0)}| = ${num(y0)} 太小，矩形太扁画不清。请把 |x0| 取小一些（不超过 ${num(Math.floor(Math.abs(P.k) * 2 * 2) / 2)}）。`;
      return null;
    },
    stepNames: ["画双曲线", "取点 P", "作垂线", "矩形面积", "移动点 P", "三角形面积"],
    caption(P, s){
      const { K, x0, y0, x1, y1 } = build(P), ak = Math.abs(K);
      switch (s){
        case 0: return `画出反比例函数 <i>y</i> = ${K < 0 ? "−" : ""}${fracH(ak, "<i>x</i>")} 的图象。下面来看 <i>k</i> = ${num(K)} 在图上表示什么。`;
        case 1: return `在图象上取一点 <i>P</i>${ptH(x0, y0)}。图象上的点都满足 <i>xy</i> = <i>k</i>：${par(x0)} × ${par(y0)} = ${num(K)}。`;
        case 2: return `过 <i>P</i> 作 <i>PA</i> ⊥ <i>x</i> 轴于 <i>A</i>，<i>PB</i> ⊥ <i>y</i> 轴于 <i>B</i>，得到矩形 <i>OAPB</i>。`;
        case 3: return `<i>OA</i> = |<i>x</i><sub>0</sub>| = ${numH(Math.abs(x0))}，<i>AP</i> = |<i>y</i><sub>0</sub>| = ${numH(Math.abs(y0))}，<b>矩形面积 = |<i>x</i><sub>0</sub><i>y</i><sub>0</sub>| = |<i>k</i>| = ${ak}</b>。`;
        case 4: return `让 <i>P</i> 沿曲线移到 <i>P</i>′${ptH(x1, y1)}，矩形变得${Math.abs(x1) > Math.abs(x0) ? "又宽又矮" : "又窄又高"}，面积还是 |<i>k</i>| = ${ak}，<b>不变</b>。`;
        default: return `连接 <i>OP</i>，△<i>OAP</i> 是矩形的一半，<b>面积 = ${fracH(1, 2)}|<i>k</i>| = ${numH(ak / 2)}</b>，与 <i>P</i> 的位置无关。`;
      }
    },
    draw(g, P, s, k){
      const { K, x0, y0, x1, y1, R, view } = build(P), ak = Math.abs(K), f = x => K / x;
      const pl = JY.plane({ ...view, box: [X0, Y0, X1, Y1], tickX: R > 10 ? 2 : 1, tickY: R > 10 ? 2 : 1 });
      const { sx, sy, xl, xr } = pl, P2 = pl.P, O = P2([0, 0]);
      const a = [0, 1, 2, 3, 4, 5].map(i => vis(s, k, i));
      T(g, 24, 38, "反比例函数中 `k` 的几何意义", { size: 27, fill: "main", weight: 600, halo: false });

      const Pp = P2([x0, y0]), Ap = P2([x0, 0]), Bp = P2([0, y0]);
      // 第 5 步：P 沿曲线移动（按对数插值，速度均匀些）
      const tm = ease(sub(a[4], 0.1, 0.85)), xm = x0 * Math.pow(x1 / x0, tm), ym = K / xm;
      const Mp = P2([xm, ym]), MA = P2([xm, 0]), MB = P2([0, ym]);

      // ---- 刻度数字让位：A、B 的标注处 ----
      const busyX = [], busyY = [];
      if (a[2] > 0){ busyX.push([Ap[0] - 12, Ap[0] + 12]); busyY.push(Bp[1]); }
      if (a[4] > 0){ busyX.push([MA[0] - 4, MA[0] + 4]); busyY.push(MB[1]); }
      // 曲线压住的刻度数字也不写
      const curvePts = [];
      for (let i = 1; i <= 500; i++){ const v = R * 1.05 * i / 500; [v, -v].forEach(t => { curvePts.push(P2([t, f(t)])); curvePts.push(P2([K / t, t])); }); }
      const hitC = (x0_, y0_, x1_, y1_) => curvePts.some(q => q[0] > x0_ && q[0] < x1_ && q[1] > y0_ && q[1] < y1_);
      for (let i = Math.ceil(xl / pl.tickX); i * pl.tickX <= xr; i++){ const px = sx(i * pl.tickX); if (i && hitC(px - 15, O[1] + 3, px + 15, O[1] + 30)) busyX.push([px, px]); }
      for (let j = Math.ceil(pl.yb / pl.tickY); j * pl.tickY <= pl.yt; j++){ const py = sy(j * pl.tickY); if (j && hitC(O[0] - 36, py - 12, O[0] - 2, py + 12)) busyY.push(py); }

      // ---- 面（画在最下面）----
      if (a[3] > 0) poly(g, [O, Ap, Pp, Bp], { stroke: "none", fill: "mainS", opacity: 0.85 * ease(sub(a[3], 0, 0.6)) });
      if (a[4] > 0) poly(g, [O, MA, Mp, MB], { stroke: "none", fill: "altS", opacity: 0.7 * sub(a[4], 0, 0.15) });
      if (a[5] > 0) poly(g, [O, Ap, Pp], { stroke: "none", fill: "okS", opacity: ease(sub(a[5], 0.3, 0.8)) });

      pl.grid(g, { opacity: a[0] });
      pl.axes(g, { progress: Math.min(1, a[0] * 2), opacity: Math.min(1, a[0] * 2), busyX, busyY, origin: false });
      // 原点 O 写在与 P 相对的象限里（那里没有矩形和三角形）
      const posO = [O[0] - Math.sign(x0) * 13, O[1] + Math.sign(y0) * 15 + 6];
      T(g, posO[0], posO[1], "`O`", { size: 18, anchor: "middle", opacity: Math.min(1, a[0] * 2) });

      // 右侧解析式
      const ex = T(g, PX, 112, "`y` = " + (K < 0 ? "−" : ""), { size: 28, fill: "main", weight: 600, opacity: a[0] });
      let w = 64 + (K < 0 ? 18 : 0); try { w = ex.getComputedTextLength(); } catch (e) {}
      fracT(g, PX + w + (K < 0 ? 5 : 10) + (String(ak).length * 15 + 6) / 2, 103, String(ak), "`x`", { size: 28, fill: "main", weight: 600, opacity: a[0] });

      // 第 1 步：双曲线
      pl.plot(g, f, { from: xl, to: -1e-6, progress: sub(a[0], 0.3, 1), n: 900 });
      pl.plot(g, f, { from: 1e-6, to: xr, progress: sub(a[0], 0.3, 1), n: 900 });

      // 第 3 步：两条垂线、直角
      if (a[2] > 0){
        const t1 = ease(sub(a[2], 0, 0.5)), t2 = ease(sub(a[2], 0.4, 0.9));
        seg(g, Pp, Ap, { color: a[3] > 0 ? "main" : "aux", width: 2.4, dash: a[3] > 0 ? null : true, progress: t1 });
        seg(g, Pp, Bp, { color: a[3] > 0 ? "main" : "aux", width: 2.4, dash: a[3] > 0 ? null : true, progress: t2 });
        if (t1 >= 1) rightAngle(g, Pp, Ap, O, { opacity: sub(a[2], 0.5, 0.7) });
        if (t2 >= 1) rightAngle(g, Pp, Bp, O, { opacity: sub(a[2], 0.9, 1) });
      }
      // 矩形的另外两边（在坐标轴上）加粗
      if (a[3] > 0){
        const t = ease(sub(a[3], 0, 0.6));
        seg(g, O, Ap, { color: "main", width: 4, progress: t });
        seg(g, O, Bp, { color: "main", width: 4, progress: t });
      }

      // 第 5 步：移动中的矩形
      if (a[4] > 0){
        poly(g, [O, MA, Mp, MB], { stroke: "alt", width: 2.4, opacity: sub(a[4], 0, 0.15) });
        dot(g, Mp, { r: 6, color: "alt" });
        if (s === 4) pulse(g, Mp, sub(a[4], 0.85, 1), "alt", 7);
      }

      // 第 6 步：三角形 OAP
      if (a[5] > 0){
        seg(g, O, Pp, { color: "ok", width: 3, progress: ease(sub(a[5], 0, 0.4)) });
        poly(g, [O, Ap, Pp], { stroke: "ok", width: 2.6, fill: "none", opacity: sub(a[5], 0.3, 0.8) });
      }

      // 点 P
      if (a[1] > 0){
        if (s === 1) pulse(g, Pp, a[1], "key", 7);
        dot(g, Pp, { r: 6.5 * easeOut(sub(a[1], 0, 0.5)) + 0.01, color: "key" });
      }

      // ---- 点的标注：在候选位置里挑不压曲线、不压线、不出界、不互相重叠的 ----
      const obs = curvePts.slice(), boxes = [];
      const addSeg = (p, q) => { const n = Math.ceil(geo.dist(p, q) / 5); for (let i = 0; i <= n; i++) obs.push(geo.lerp(p, q, i / n)); };
      [[X0, O[1]], [X1, O[1]]].reduce((p, q) => (addSeg(p, q), q)); addSeg([O[0], Y0], [O[0], Y1]);
      if (a[2] > 0){ addSeg(Pp, Ap); addSeg(Pp, Bp); }
      if (a[4] > 0){ addSeg(Mp, MA); addSeg(Mp, MB); }
      if (a[5] > 0) addSeg(O, Pp);
      const place = (p, text, size, out) => {
        const wv = textW(text, size) + 6, h = size, dirs = [];
        const o = geo.unit(out), base = Math.atan2(o[1], o[0]);
        [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, Math.PI].forEach(da => [20, 28, 38, 50].forEach(r => dirs.push([Math.cos(base + da), Math.sin(base + da), r])));
        let best = null;
        for (const [dx, dy, r] of dirs){
          // 文字框中心：沿方向推出去，并让框的边而不是中心离点 r
          const cx = p[0] + dx * (r + wv / 2 * Math.abs(dx) * 0.8), cy = p[1] + dy * (r + h / 2 * Math.abs(dy) * 0.6);
          const bx = [cx - wv / 2, cy - h * 0.55, cx + wv / 2, cy + h * 0.5];
          if (bx[0] < X0 + 2 || bx[2] > X1 + 28 || bx[1] < Y0 + 2 || bx[3] > Y1 - 2) continue;
          if (obs.some(q => q[0] > bx[0] - 2 && q[0] < bx[2] + 2 && q[1] > bx[1] - 2 && q[1] < bx[3] + 2)) continue;
          if (boxes.some(b => b[0] < bx[2] && b[2] > bx[0] && b[1] < bx[3] && b[3] > bx[1])) continue;
          best = [cx, cy, bx]; break;
        }
        if (!best){ const cx = p[0] + o[0] * 30, cy = p[1] + o[1] * 30; best = [cx, cy, [cx - wv / 2, cy - h * 0.55, cx + wv / 2, cy + h * 0.5]]; }
        boxes.push(best[2]); return best;
      };
      // A、B、O 的标注位置是固定的（在坐标轴另一侧），先占位
      const sxn = Math.sign(x0), syn = Math.sign(y0);
      const posA = [Ap[0], Ap[1] + (syn > 0 ? 24 : -12)], posB = [Bp[0] + (sxn > 0 ? -16 : 16), Bp[1] + 7];
      if (a[2] > 0){ boxes.push([posA[0] - 9, posA[1] - 18, posA[0] + 9, posA[1] + 2]); boxes.push([posB[0] - 9, posB[1] - 18, posB[0] + 9, posB[1] + 2]); }
      boxes.push([posO[0] - 9, posO[1] - 16, posO[0] + 9, posO[1] + 3]);
      if (a[1] > 0){
        const q = place(Pp, "`P`", 21, geo.sub(Pp, O));
        T(g, q[0], q[1] + 7, "`P`", { size: 21, anchor: "middle", fill: "key", weight: 600, opacity: sub(a[1], 0.4, 0.9) });
      }
      if (a[2] > 0){
        T(g, posA[0], posA[1], "`A`", { size: 20, anchor: "middle", opacity: sub(a[2], 0.4, 0.6) });
        T(g, posB[0], posB[1], "`B`", { size: 20, anchor: "middle", opacity: sub(a[2], 0.8, 1) });
      }
      if (a[4] > 0 && tm > 0.98){
        const q = place(Mp, "`P`′", 21, geo.sub(Mp, O));
        T(g, q[0], q[1] + 7, "`P`′", { size: 21, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a[4], 0.85, 1) });
      }

      // ---- 右侧文字 ----
      if (a[1] > 0){
        T(g, PX, 168, "`P`" + pt(x0, y0), { size: 20, fill: "key", weight: 600, opacity: sub(a[1], 0.4, 0.8) });
        T(g, PX, 198, "`x`_{0}`y`_{0} = " + par(x0) + " × " + par(y0) + " = " + num(K), { size: 19, fill: "key", opacity: sub(a[1], 0.6, 1) });
      }
      if (a[2] > 0) T(g, PX, 238, "`PA` ⊥ `x` 轴，`PB` ⊥ `y` 轴", { size: 20, opacity: sub(a[2], 0.6, 1) });
      if (a[3] > 0){
        const tg = S(g, "g", { opacity: sub(a[3], 0.4, 0.9) });
        T(tg, PX, 284, "`S`_{矩形OAPB} = |`x`_{0}|·|`y`_{0}|", { size: 21, fill: "main", weight: 600 });
        T(tg, PX + 24, 316, "= " + numFrac(Math.abs(x0)) + " × " + numFrac(Math.abs(y0)) + " = |`k`| = " + ak, { size: 21, fill: "main", weight: 600 });
      }
      if (a[4] > 0){
        const done = tm > 0.98, xs = done ? numFrac(Math.abs(x1)) : num(Math.abs(xm)), ys = done ? numFrac(Math.abs(y1)) : num(Math.abs(ym));
        T(g, PX, 366, done ? "移到 `P`′" + pt(x1, y1) + "：" : "`P` 沿曲线移动……", { size: 20, fill: "alt" });
        T(g, PX, 398, "`S` = " + xs + " × " + ys + " = " + ak + "，不变", { size: 21, fill: "alt", weight: 600 });
      }
      if (a[5] > 0){
        T(g, PX, 452, "`S`_{△OAP} = ½|`k`| = " + numFrac(ak / 2), { size: 22, fill: "ok", weight: 600, opacity: sub(a[5], 0.5, 1) });
      }
    }
  };
})());
