/* 反比例函数与一次函数综合：交点、比较大小、△AOB 的面积 */
JY.register((() => {
  const { S, T, fracT, vis, sub, ease, easeOut, num, rat, numFrac, fracH, seg, dot, poly, pulse, geo } = JY;
  const X0 = 50, Y0 = 64, X1 = 580, Y1 = 572, PX = 624, LIM = 12;

  /* 数：简单分数写分数，否则保留两位小数并标“≈” */
  const exact = v => !!rat(v, 12);
  const fv = v => exact(v) ? numFrac(v) : num(v, 2);
  const fH = v => { const r = rat(v, 12); return r ? (r.d === 1 ? num(r.n) : (r.n < 0 ? "−" : "") + fracH(Math.abs(r.n), r.d)) : num(v, 2); };
  const eqs = v => exact(v) ? " = " : " ≈ ";
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>");

  /* 多项式 c[0]·x^n + … 的写法 */
  function polyT(cs){
    let s = "";
    cs.forEach(([c, v]) => { if (c === 0) return; const m = Math.abs(c), first = !s;
      s += (c < 0 ? (first ? "−" : " − ") : (first ? "" : " + ")) + (v && m === 1 ? "" : num(m)) + v; });
    return s || "0";
  }
  function build(P){
    const { k, a, b } = P, D = b * b + 4 * a * k, sq = Math.sqrt(Math.max(D, 0));
    const r1 = (-b + sq) / (2 * a), r2 = (-b - sq) / (2 * a);
    const xA = Math.max(r1, r2), xB = Math.min(r1, r2), A = [xA, k / xA], B = [xB, k / xB];
    // 方程 a x² + b x − k = 0，系数化成整数、首项为正
    const sc = (Number.isInteger(a) ? 1 : 2) * (a < 0 ? -1 : 1);
    const eq = polyT([[a * sc, "`x`^{2}"], [b * sc, "`x`"], [-k * sc, ""]]) + " = 0";
    // 比较大小：分界点 xB、0、xA，四段符号交替
    const c = [xB, 0, xA].sort((p, q) => p - q), g = x => k / x - (a * x + b);
    const segs = [[-Infinity, c[0]], [c[0], c[1]], [c[1], c[2]], [c[2], Infinity]].map(([l, r]) => {
      const t = !isFinite(l) ? r - 1 : !isFinite(r) ? l + 1 : (l + r) / 2; return { l, r, up: g(t) > 0 }; });  // up：双曲线在上（y1 > y2）
    const area = Math.abs(b) * Math.abs(xA - xB) / 2;
    return { D, xA, xB, A, B, eq, segs, area, f: x => k / x, h: x => a * x + b };
  }
  const ivT = (s) => !isFinite(s.l) ? "`x` < " + fv(s.r) : !isFinite(s.r) ? "`x` > " + fv(s.l) : fv(s.l) + " < `x` < " + fv(s.r);
  const ivH = (s) => !isFinite(s.l) ? "<i>x</i> &lt; " + fH(s.r) : !isFinite(s.r) ? "<i>x</i> &gt; " + fH(s.l) : fH(s.l) + " &lt; <i>x</i> &lt; " + fH(s.r);
  /* 估计文字宽度 */
  const textW = (s, size) => { let w = 0; for (const ch of String(s).replace(/`|_\{|\^\{|\}/g, "")) w += /[　-鿿＀-￯]/.test(ch) ? size : /[()（）,，.′]/.test(ch) ? size * 0.4 : size * 0.6; return w; };

  return {
    id: "math-func-inverse-linear", subject: "数学", module: "函数", title: "反比例与一次函数综合",
    desc: "y = k/x 与 y = ax + b 同一坐标系：求两个交点，按交点和 y 轴分段比较两个函数值大小，用直线与 y 轴的交点分割求 △AOB 面积。反比例与一次函数综合题用它。",
    kps: ["反比例函数与一次函数的交点", "利用图象比较函数值的大小", "求三角形 AOB 的面积", "反比例函数与一元二次方程"],
    params: [
      { key: "k", label: "反比例函数的 k", min: -12, max: 12, step: 1 },
      { key: "a", label: "一次函数的 a（斜率）", min: -3, max: 3, step: 0.5 },
      { key: "b", label: "一次函数的 b（截距）", min: -6, max: 6, step: 1 } ],
    presets: [
      { name: "y = 6/x 与 y = x + 1", p: { k: 6, a: 1, b: 1 } },
      { name: "k < 0：y = −4/x 与 y = −x + 3", p: { k: -4, a: -1, b: 3 } },
      { name: "两交点在同一支上", p: { k: -2, a: 1, b: 3 } },
      { name: "y = 8/x 与 y = 2x − 6", p: { k: 8, a: 2, b: -6 } },
      { name: "直线过原点（b = 0）", p: { k: 4, a: 1, b: 0 } },
      { name: "填错的例子（没有交点）", p: { k: 6, a: -1, b: 1 }, bad: true } ],
    validate(P){
      const { k, a, b } = P;
      if (k === 0) return "k 不能等于 0（k = 0 时不是反比例函数）。";
      if (!Number.isInteger(k)) return `k = ${num(k)} 不是整数。请取 −12 ~ 12 中不为 0 的整数。`;
      if (a === 0) return "a 不能等于 0，否则 y = b 不是一次函数。";
      const D = b * b + 4 * a * k;
      const plain = polyT([[a, "x²"], [b, "x"], [-k, ""]]);
      if (D <= 1e-9) return `联立得 ${plain} = 0，Δ = b² + 4ak = ${num(D)} ${D < -1e-9 ? "< 0，没有交点" : "= 0，只有一个交点"}。请改 a、b 使它与双曲线有两个交点（如让 a 与 k 同号）。`;
      const { A, B, xA, xB } = build(P);
      const far = [A, B].find(p => Math.max(Math.abs(p[0]), Math.abs(p[1])) > LIM);
      if (far) return `交点 (${num(far[0])}, ${num(far[1])}) 离原点太远，画面放不下。请调整 a、b，让交点横纵坐标的绝对值都不超过 ${LIM}。`;
      if (Math.abs(xA - xB) < 0.5) return "两个交点靠得太近，图上分不清。请调整 a、b。";
      return null;
    },
    stepNames: ["画双曲线", "画直线", "求交点", "比较大小", "求△AOB面积"],
    caption(P, s){
      const { k, a, b } = P, { xA, xB, A, B, eq, segs, area } = build(P);
      const lineH = html("`y`_{2} = " + polyT([[a, "`x`"], [b, ""]]));
      const ex = `<i>y</i><sub>1</sub> = ${k < 0 ? "−" : ""}${fracH(Math.abs(k), "<i>x</i>")}`;
      const approx = !exact(xA) || !exact(xB) ? "（近似值）" : "";
      switch (s){
        case 0: return `先画反比例函数 ${ex} 的图象：${k > 0 ? "第一、三" : "第二、四"}象限的双曲线。`;
        case 1: return `再画一次函数 ${lineH} 的图象。直线与双曲线有两个交点。`;
        case 2: return `联立两式消去 <i>y</i>，得 ${html(eq)}，解得 <i>x</i> = ${fH(xA)} 或 ${fH(xB)}，所以 <i>A</i>(${fH(A[0])}, ${fH(A[1])})，<i>B</i>(${fH(B[0])}, ${fH(B[1])})${approx}。`;
        case 3: { const up = segs.filter(t => t.up).map(ivH).join(" 或 ");
          return `${fH(xB)}、0、${fH(xA)} 把 <i>x</i> 轴分成四段。双曲线在直线上方时 <b><i>y</i><sub>1</sub> &gt; <i>y</i><sub>2</sub>：${up}</b>。`; }
        default: return b === 0 ? `<i>b</i> = 0，直线过原点，<i>A</i>、<i>B</i> 关于原点对称，<i>O</i> 在 <i>AB</i> 上，构不成 △<i>AOB</i>。`
          : `直线交 <i>y</i> 轴于 <i>C</i>(0, ${num(b)})，<i>S</i><sub>△<i>AOB</i></sub> = ${xA * xB < 0 ? "<i>S</i><sub>△<i>AOC</i></sub> + <i>S</i><sub>△<i>BOC</i></sub>" : "<i>S</i><sub>△<i>BOC</i></sub> − <i>S</i><sub>△<i>AOC</i></sub>"} <b>= ${fracH(1, 2)}<i>OC</i>·|<i>x</i><sub>A</sub> − <i>x</i><sub>B</sub>|${eqs(area)}${fH(area)}</b>。`;
      }
    },
    draw(g, P, s, k){
      const { k: K, a, b } = P, { xA, xB, A, B, eq, segs, area, f, h } = build(P);
      // 画面：包住 A、B、O、C，留边
      const xs = [A[0], B[0], 0], ys = [A[1], B[1], 0, b];
      let xmin = Math.min(...xs) - 1.6, xmax = Math.max(...xs) + 1.6, ymin = Math.min(...ys) - 1.6, ymax = Math.max(...ys) + 1.6;
      const half = Math.max(3.5, (xmax - xmin) / 2, (ymax - ymin) / 2) , cx = (xmin + xmax) / 2, cy = (ymin + ymax) / 2;
      const tk = half > 9 ? 2 : 1;
      const pl = JY.plane({ xmin: cx - half, xmax: cx + half, ymin: cy - half, ymax: cy + half, box: [X0, Y0, X1, Y1], tickX: tk, tickY: tk });
      const { sx, sy, xl, xr } = pl, P2 = pl.P, O = P2([0, 0]);
      const av = [0, 1, 2, 3, 4].map(i => vis(s, k, i));
      const Ap = P2(A), Bp = P2(B), Cp = P2([0, b]);
      T(g, 24, 38, "反比例函数与一次函数", { size: 27, fill: "main", weight: 600, halo: false });

      // ---- 障碍点（曲线、直线、坐标轴……），用于刻度让位和标注定位 ----
      const curve = [], line = [], obs = [];
      for (let i = 1; i <= 500; i++){ const v = half * 2.2 * i / 500; [v, -v].forEach(t => {
        if (Math.abs(t) > 1e-9){ curve.push(P2([cx + t, f(cx + t)])); curve.push(P2([K / (cy + t), cy + t])); }
        line.push(P2([cx + t, h(cx + t)])); }); }
      const inBox = q => q[0] > X0 - 5 && q[0] < X1 + 5 && q[1] > Y0 - 5 && q[1] < Y1 + 5;
      const curveIn = curve.filter(inBox), lineIn = line.filter(inBox);
      if (av[0] > 0) obs.push(...curveIn);
      if (av[1] > 0) obs.push(...lineIn);
      const addSeg = (p, q) => { const n = Math.ceil(geo.dist(p, q) / 5); for (let i = 0; i <= n; i++) obs.push(geo.lerp(p, q, i / n)); };
      const hit = (x0, y0, x1, y1) => obs.some(q => q[0] > x0 && q[0] < x1 && q[1] > y0 && q[1] < y1);
      const busyX = [], busyY = [];
      if (av[2] > 0){ obs.push(Ap, Bp); }
      if (av[4] > 0 && b !== 0) obs.push(Cp);
      for (let i = Math.ceil(xl / tk); i * tk <= xr; i++){ const px = sx(i * tk); if (i && hit(px - 15, O[1] + 3, px + 15, O[1] + 30)) busyX.push([px, px]); }
      for (let j = Math.ceil(pl.yb / tk); j * tk <= pl.yt; j++){ const py = sy(j * tk); if (j && hit(O[0] - 36, py - 12, O[0] - 2, py + 12)) busyY.push(py); }
      if (av[3] > 0){ busyX.push([sx(xA) - 6, sx(xA) + 6], [sx(xB) - 6, sx(xB) + 6]); }

      // ---- 第 5 步：三角形的面（最下面） ----
      if (av[4] > 0 && b !== 0) poly(g, [Ap, O, Bp], { stroke: "none", fill: "okS", opacity: ease(sub(av[4], 0.2, 0.7)) });
      pl.grid(g, { opacity: av[0] });
      pl.axes(g, { progress: Math.min(1, av[0] * 2), opacity: Math.min(1, av[0] * 2), busyX, busyY, origin: false });

      // ---- 第 4 步：分段着色（在线的下面） ----
      if (av[3] > 0){
        const t = ease(sub(av[3], 0.2, 0.9));
        segs.forEach(sg => { const l = Math.max(sg.l, xl), r = Math.min(sg.r, xr); if (r <= l) return;
          const rr = l + (r - l) * t;
          if (sg.up) pl.plot(g, f, { from: l + 1e-6, to: rr - 1e-6, color: "mainS", width: 11, n: 300 });
          else pl.plot(g, h, { from: l, to: rr, color: "altS", width: 11, n: 20 });
          seg(g, [sx(l), O[1]], [sx(rr), O[1]], { color: sg.up ? "main" : "alt", width: 7 }); });
        [xA, xB].forEach(x => seg(g, [sx(x), Y0], [sx(x), Y1], { color: "aux", width: 2, dash: "6 6", progress: ease(sub(av[3], 0, 0.3)) }));
      }

      // ---- 第 1、2 步：曲线和直线 ----
      pl.plot(g, f, { from: xl, to: -1e-6, progress: sub(av[0], 0.3, 1), n: 900 });
      pl.plot(g, f, { from: 1e-6, to: xr, progress: sub(av[0], 0.3, 1), n: 900 });
      if (av[1] > 0) pl.plot(g, h, { color: "alt", progress: av[1], n: 40 });

      // ---- 第 5 步：三角形的边 ----
      if (av[4] > 0 && b !== 0){
        const t = ease(sub(av[4], 0, 0.5));
        seg(g, O, Ap, { color: "ok", width: 3, progress: t });
        seg(g, O, Bp, { color: "ok", width: 3, progress: t });
        seg(g, O, Cp, { color: "key", width: 4, progress: ease(sub(av[4], 0.4, 0.8)) });
        dot(g, Cp, { r: 5, color: "key", opacity: sub(av[4], 0.5, 0.7) });
        addSeg(O, Ap); addSeg(O, Bp);
      }
      // ---- 第 3 步：交点 ----
      if (av[2] > 0){
        const t = easeOut(sub(av[2], 0, 0.4));
        if (s === 2) { pulse(g, Ap, sub(av[2], 0, 0.6), "key", 7); pulse(g, Bp, sub(av[2], 0, 0.6), "key", 7); }
        dot(g, Ap, { r: 6.5 * t + 0.01, color: "key" }); dot(g, Bp, { r: 6.5 * t + 0.01, color: "key" });
      }
      addSeg([X0, O[1]], [X1, O[1]]); addSeg([O[0], Y0], [O[0], Y1]);

      // ---- 标注：挑不压线、不出界、不重叠的位置 ----
      const boxes = [];
      const place = (p, text, size, out) => {
        const wv = textW(text, size) + 6, hh = size, o = geo.unit(out), base = Math.atan2(o[1], o[0]);
        for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, Math.PI]) for (const r of [16, 24, 34, 46]){
          const dx = Math.cos(base + da), dy = Math.sin(base + da);
          const cx_ = p[0] + dx * (r + wv / 2 * Math.abs(dx) * 0.8), cy_ = p[1] + dy * (r + hh / 2 * Math.abs(dy) * 0.6);
          const bx = [cx_ - wv / 2, cy_ - hh * 0.55, cx_ + wv / 2, cy_ + hh * 0.5];
          if (bx[0] < X0 + 2 || bx[2] > X1 + 24 || bx[1] < Y0 + 2 || bx[3] > Y1 - 2) continue;
          if (obs.some(q => q[0] > bx[0] - 2 && q[0] < bx[2] + 2 && q[1] > bx[1] - 2 && q[1] < bx[3] + 2)) continue;
          if (boxes.some(c => c[0] < bx[2] && c[2] > bx[0] && c[1] < bx[3] && c[3] > bx[1])) continue;
          boxes.push(bx); return [cx_, cy_];
        }
        const c = [p[0] + o[0] * 24, p[1] + o[1] * 24]; boxes.push([c[0] - wv / 2, c[1] - hh / 2, c[0] + wv / 2, c[1] + hh / 2]); return c;
      };
      if (av[3] > 0) [xA, xB].forEach(x => { const t = fv(x), q = place(P2([x, 0]), t, 17, [0.15, 1]);
        T(g, q[0], q[1] + 6, t, { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: sub(av[3], 0.2, 0.5) }); });
      if (av[3] > 0){ addSeg([sx(xA), Y0], [sx(xA), Y1]); addSeg([sx(xB), Y0], [sx(xB), Y1]); }
      const qO = place(O, "`O`", 18, [-1, 1]);
      T(g, qO[0], qO[1] + 6, "`O`", { size: 18, anchor: "middle", opacity: Math.min(1, av[0] * 2) });
      if (av[2] > 0){
        const away = p => { const d = geo.sub(p, O); return geo.len(d) < 1 ? [0, -1] : d; };
        const qa = place(Ap, "`A`", 21, away(Ap)), qb = place(Bp, "`B`", 21, away(Bp));
        T(g, qa[0], qa[1] + 7, "`A`", { size: 21, anchor: "middle", fill: "key", weight: 600, opacity: sub(av[2], 0.3, 0.6) });
        T(g, qb[0], qb[1] + 7, "`B`", { size: 21, anchor: "middle", fill: "key", weight: 600, opacity: sub(av[2], 0.3, 0.6) });
      }
      if (av[4] > 0 && b !== 0){
        const qc = place(Cp, "`C`", 20, [O[0] < (Ap[0] + Bp[0]) / 2 ? -1 : 1, 0]);
        T(g, qc[0], qc[1] + 7, "`C`", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(av[4], 0.5, 0.8) });
      }

      // ---- 右侧文字 ----
      const e1 = T(g, PX, 104, "`y`_{1} = " + (K < 0 ? "−" : ""), { size: 25, fill: "main", weight: 600, opacity: av[0] });
      let w = 70; try { w = e1.getComputedTextLength(); } catch (e) {}
      fracT(g, PX + w + (K < 0 ? 4 : 9) + (String(Math.abs(K)).length * 13 + 6) / 2, 96, String(Math.abs(K)), "`x`", { size: 25, fill: "main", weight: 600, opacity: av[0] });
      if (av[1] > 0) T(g, PX, 162, "`y`_{2} = " + polyT([[a, "`x`"], [b, ""]]), { size: 25, fill: "alt", weight: 600, opacity: sub(av[1], 0.3, 0.8) });
      if (av[2] > 0){
        const tg = S(g, "g", { opacity: sub(av[2], 0.3, 0.8) }), sm = !exact(xA) || !exact(xB) ? 18 : 19;
        T(tg, PX, 206, "联立得 " + eq, { size: 19 });
        T(tg, PX, 236, "`x`_{A}" + eqs(xA) + fv(xA) + "，`x`_{B}" + eqs(xB) + fv(xB), { size: 19 });
        T(tg, PX, 266, "`A`(" + fv(A[0]) + ", " + fv(A[1]) + ")，`B`(" + fv(B[0]) + ", " + fv(B[1]) + ")", { size: sm, fill: "key", weight: 600 });
      }
      if (av[3] > 0){
        const up = segs.filter(t => t.up).map(ivT).join(" 或 "), dn = segs.filter(t => !t.up).map(ivT).join(" 或 ");
        const tg = S(g, "g", { opacity: sub(av[3], 0.5, 0.9) }), sz = textW(up, 19) > 290 || textW(dn, 19) > 290 ? 17 : 19;
        T(tg, PX, 312, "`y`_{1} > `y`_{2}（双曲线在上）：", { size: 19, fill: "main", weight: 600 });
        T(tg, PX + 12, 340, up, { size: sz, fill: "main", weight: 600 });
        T(tg, PX, 374, "`y`_{1} < `y`_{2}（直线在上）：", { size: 19, fill: "alt", weight: 600 });
        T(tg, PX + 12, 402, dn, { size: sz, fill: "alt", weight: 600 });
      }
      if (av[4] > 0){
        const tg = S(g, "g", { opacity: sub(av[4], 0.5, 0.9) });
        if (b === 0){
          T(tg, PX, 448, "`b` = 0，直线过原点 `O`，", { size: 19, fill: "ok", weight: 600 });
          T(tg, PX, 476, "构不成 △`AOB`", { size: 19, fill: "ok", weight: 600 });
        } else {
          T(tg, PX, 448, "`S`_{△AOB} = ½·`OC`·|`x`_{A} − `x`_{B}|", { size: 20, fill: "ok", weight: 600 });
          T(tg, PX + 12, 480, "= ½ × " + num(Math.abs(b)) + " × " + fv(Math.abs(xA - xB)) + eqs(area) + fv(area), { size: 20, fill: "ok", weight: 600 });
        }
      }
    }
  };
})());
