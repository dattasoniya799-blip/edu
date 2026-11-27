/* 抛物线形实际问题：投球 / 喷泉 / 拱桥。已知起点与最高点（顶点），设顶点式求 a，再求落地点（或水面宽） */
JY.register((() => {
  const { S, T, fracT, ease, easeOut, clamp, lerp, vis, sub, num, fracH, dot, seg, poly, pulse } = JY;
  const X0 = 64, X1 = 590, Y0 = 78, Y1 = 548, GY = Y1 - 44, TOPY = Y0 + 52;   // 坐标区；y = 0 在 GY，最高点在 TOPY
  const CX = 624, CW = 316, CY = 84;                                          // 右侧解题卡片

  /* 有理数识别：分母不超过 maxD 的分数 */
  function ratio(x, maxD){ for (let d = 1; d <= maxD; d++){ const n = Math.round(x * d); if (Math.abs(x - n / d) < 1e-9 * Math.max(1, Math.abs(x))) return { n, d }; } return null; }
  const finite = x => Math.abs(x * 1000 - Math.round(x * 1000)) < 1e-6;      // 至多三位小数
  /* 已知数据的写法：有限小数照写，否则写成简单分数（舞台用 a/b） */
  function D(x){ if (finite(x)) return num(x, 3); const r = ratio(x, 12); return r ? (r.n < 0 ? "−" : "") + Math.abs(r.n) + "/" + r.d : num(x, 2); }
  function DH(x){ if (finite(x)) return num(x, 3); const r = ratio(x, 12); return r ? (r.n < 0 ? "−" : "") + fracH(Math.abs(r.n), r.d) : num(x, 2); }
  /* 计算结果的写法：{ exact, parts(舞台), h(讲解) } */
  function V(x, maxD = 400){
    if (finite(x)) return { exact: true, parts: [num(x, 3)], h: num(x, 3) };
    const r = ratio(x, maxD);
    if (r) return { exact: true, parts: [r.n < 0 ? "−" : null, { fr: [String(Math.abs(r.n)), String(r.d)] }], h: (r.n < 0 ? "−" : "") + fracH(Math.abs(r.n), r.d) };
    const s = Number(x.toPrecision(3)); const t = Math.abs(s) >= 1 ? num(x, 2) : String(s).replace("-", "−");
    return { exact: false, parts: [t], h: t };
  }
  const R2 = x => ({ exact: Math.abs(x * 100 - Math.round(x * 100)) < 1e-6, s: num(x, 2) });   // 根：两位小数
  const eqs = e => e ? "=" : "≈";

  function build(P){
    const { scene, h0, m, n } = P;
    const a = (h0 - n) / (m * m), r = n / (n - h0), w = m * Math.sqrt(r);
    const x1 = m + w, x2 = m - w;                                    // y = 0 的两个根
    const f = x => a * (x - m) * (x - m) + n;
    let lo, hi, padL, padR;
    if (scene === "ball"){ lo = 0; hi = x1; padL = 70; padR = 118; }
    else if (scene === "fountain"){ lo = -x1; hi = x1; padL = 118; padR = 118; }
    else { lo = x2; hi = x1; padL = 118; padR = 118; }
    const ux = (X1 - X0 - padL - padR) / (hi - lo), uy = (GY - TOPY) / n;
    const pl = JY.plane({ xmin: lo - padL / ux, xmax: hi + padR / ux, ymin: -(Y1 - GY) / uy, ymax: n + (TOPY - Y0) / uy, box: [X0, Y0, X1, Y1], equal: false });
    return { a, r, x1, x2, f, pl, unequal: Math.abs(ux / uy - 1) > 0.04 };
  }
  /* 舞台上的一行“文字 + 竖式分数” */
  function rich(g, x, y, parts, o = {}){
    const size = o.size || 20, gg = S(g, "g", { opacity: o.opacity }); let cx = x;
    for (const p of parts){
      if (p == null || p === "") continue;
      if (typeof p === "string"){ const t = T(gg, cx, y, p, { size, fill: o.fill, weight: o.weight, halo: false }); cx += t.getComputedTextLength(); }
      else if (p.gap) cx += p.gap;
      else { const w0 = S(gg, "g", {}); const w = fracT(w0, 0, y - size * 0.3, p.fr[0], p.fr[1], { size: size * 0.82, fill: o.fill, weight: o.weight, halo: false });
        w0.setAttribute("transform", `translate(${cx + w / 2 + 1} 0)`); cx += w + 3; }
    }
    return cx - x;
  }
  const hasFr = parts => parts.some(p => p && p.fr);
  /* y = a(x − m)² + n 的各段 */
  function exprParts(P, a, lead = "`y`"){
    const A = V(a), coef = Math.abs(a) === 1 ? [a < 0 ? "−" : null] : A.parts;
    return [lead + (A.exact ? " =" : " ≈"), { gap: 6 }, ...coef, `(\`x\` − ${D(P.m)})^{2} + ${D(P.n)}`];
  }
  const exprH = (P, a) => { const A = V(a); return `<i>y</i> ${A.exact ? "=" : "≈"} ${Math.abs(a) === 1 ? (a < 0 ? "−" : "") : A.h}(<i>x</i> − ${DH(P.m)})<sup>2</sup> + ${DH(P.n)}`; };

  return {
    id: "math-func-quadratic-projectile", subject: "数学", module: "函数", title: "抛物线形实际问题",
    desc: "投球、喷泉、拱桥三种情景：已知起点 A(0, h0) 和最高点（顶点）(m, n)，建立坐标系，设顶点式求解析式，再求落地点或水面宽。适合“球能投多远”“水池半径至少多大”“水面下降后宽多少”这类题。",
    kps: ["二次函数的应用（抛物线形问题）", "用顶点式求二次函数的解析式", "二次函数与一元二次方程", "建立平面直角坐标系解决实际问题"],
    params: [
      { key: "scene", label: "情景", values: ["ball", "fountain", "bridge"], names: ["投球", "喷泉", "拱桥"] },
      { key: "h0", label: "起点高度 h0（投球：出手高度；喷泉：喷头高度；拱桥：水面下降的高度）", min: 0, max: 5, step: 0.25, unit: "m" },
      { key: "m", label: "最高点的水平距离 m（拱桥：原水面宽的一半）", min: 0.5, max: 10, step: 0.5, unit: "m" },
      { key: "n", label: "最高点高度 n（拱桥：拱顶离现在水面的高度）", min: 0.5, max: 12, step: 0.25, unit: "m" } ],
    presets: [
      { name: "推铅球（落地点）", p: { scene: "ball", h0: 5 / 3, m: 4, n: 3 } },
      { name: "喷泉（水池半径）", p: { scene: "fountain", h0: 1.25, m: 1, n: 2.25 } },
      { name: "拱桥（水面下降后的宽度）", p: { scene: "bridge", h0: 1, m: 2, n: 3 } },
      { name: "从地面踢出的球", p: { scene: "ball", h0: 0, m: 5, n: 4 } },
      { name: "从高台投出", p: { scene: "ball", h0: 4, m: 2, n: 5 } },
      { name: "填错的例子（起点比最高点还高）", p: { scene: "ball", h0: 3, m: 4, n: 2 }, bad: true } ],
    validate(P){
      if (P.n <= P.h0) return `最高点高度 n = ${num(P.n)} 不大于起点高度 h0 = ${num(P.h0)}，最高点必须比起点高。请让 n > h0。`;
      if (P.scene === "bridge" && P.h0 < 0.1 * P.n) return `拱桥情景里 h0 是水面下降的高度，现在 h0 = ${num(P.h0)}，不到拱顶高度 n 的十分之一，两条水面挤在一起。请让 h0 ≥ ${num(P.n / 10)}。`;
      return null;
    },
    stepNames: ["情景示意", "建立坐标系", "标出已知点", "设顶点式求 a", "画出抛物线", "回答问题"],
    dur: [1300, 1300, 1300, 1500, 2200, 1500],
    caption(P, s){
      const { a, x1, x2 } = build(P), sc = P.scene, h0 = DH(P.h0), m = DH(P.m), n = DH(P.n);
      const r1 = R2(x1), r2 = R2(x2);
      switch (s){
        case 0: return sc === "ball" ? (P.h0 === 0 ? `把球从地面上的 <i>A</i> 处踢出，` : `把球从 <i>A</i> 处投出，出手高度 ${h0} m，`) + `水平距离 ${m} m 时球最高，高 ${n} m。球落地时离出手处多远？`
          : sc === "fountain" ? `水管竖直立在地面上，喷头 <i>A</i> 高 ${h0} m，水流在离水管 ${m} m 处最高，高 ${n} m。水池半径至少多大，水才不落到池外？`
          : `抛物线形拱桥，原来水面宽 ${DH(2 * P.m)} m，拱顶比原水面高 ${DH(P.n - P.h0)} m。水面下降 ${h0} m 后，水面宽多少？`;
        case 1: return (sc === "ball" ? "以地面为 <i>x</i> 轴，过出手点 <i>A</i> 的竖直线为 <i>y</i> 轴" : sc === "fountain" ? "以地面为 <i>x</i> 轴，水管所在直线为 <i>y</i> 轴" : "以现在的水面为 <i>x</i> 轴，过原水面端点 <i>A</i> 的竖直线为 <i>y</i> 轴")
          + "建立坐标系，单位 m。" + (build(P).unequal ? "两轴单位长度不同。" : "");
        case 2: return `<i>A</i>(0, ${h0}) 在抛物线上；${sc === "bridge" ? "拱顶" : "最高点"}就是抛物线的<b>顶点 <i>B</i>(${m}, ${n})</b>。`;
        case 3: return `已知顶点，设<b>顶点式</b> <i>y</i> = <i>a</i>(<i>x</i> − ${m})<sup>2</sup> + ${n}。把 <i>A</i> 的坐标代入，解得 <i>a</i> ${V(a).exact ? "=" : "≈"} ${V(a).h}。`;
        case 4: return `所以 ${exprH(P, a)}。` + (sc === "ball" ? "球沿着这条抛物线飞出、落地。" : sc === "fountain" ? "左右两股水流关于 <i>y</i> 轴对称。" : "这就是桥拱的形状。");
        default: return sc === "ball" ? `令 <i>y</i> = 0，得 <i>x</i><sub>1</sub> ${eqs(r1.exact)} ${r1.s}，<i>x</i><sub>2</sub> ${eqs(r2.exact)} ${r2.s}（${Math.abs(x2) < 1e-9 ? "是出发点，" : ""}舍去）。<b>球落在离出手处${r1.exact ? " " : "约 "}${r1.s} m 处</b>。`
          : sc === "fountain" ? `令 <i>y</i> = 0，得 <i>x</i><sub>1</sub> ${eqs(r1.exact)} ${r1.s}（${Math.abs(x2) < 1e-9 ? "另一根 0 是喷头处" : "负根舍去"}）。由对称性，<b>水池半径至少 ${r1.s} m</b>。`
          : `令 <i>y</i> = 0，得 <i>x</i><sub>1</sub> ${eqs(r1.exact)} ${r1.s}，<i>x</i><sub>2</sub> ${eqs(r2.exact)} ${r2.s}。<b>水面宽 ${eqs(R2(x1 - x2).exact)} ${num(x1 - x2, 2)} m</b>，比原来宽 ${num(x1 - x2 - 2 * P.m, 2)} m。`;
      }
    },
    draw(g, P, s, k){
      const { a, r, x1, x2, f, pl, unequal } = build(P), { sx, sy } = pl, sc = P.scene;
      const A = [sx(0), sy(P.h0)], B = [sx(P.m), sy(P.n)], gy = sy(0);
      T(g, 24, 38, "抛物线形实际问题", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const curve = (xa, xb, t, o) => { if (t <= 0) return; const N = 120, xe = lerp(xa, xb, t), pts = []; for (let i = 0; i <= N; i++){ const x = lerp(xa, xe, i / N); pts.push([sx(x), sy(sc === "fountain" ? f(Math.abs(x)) : f(x))]); } poly(g, pts, { close: false, ...o }); };

      // ---- 第 1 步：情景（之后变淡，退到背景里） ----
      const sceneOp = a0 * lerp(1, 0.42, a1);
      const sg = S(g, "g", { opacity: sceneOp });
      if (sc === "bridge"){
        const deck = B[1] - 26, Lx = sx(x2) - 62, Rx = sx(x1) + 62, arch = []; for (let i = 0; i <= 80; i++){ const x = lerp(x1, x2, i / 80); arch.push([sx(x), sy(f(x))]); }
        S(sg, "rect", { x: X0, y: gy, width: X1 - X0, height: Y1 + 14 - gy, fill: "liquid" });
        poly(sg, [[Lx, deck], [Rx, deck], [Rx, gy], ...arch, [Lx, gy]], { fill: "soft", stroke: "ink", width: 2.4 });
        S(sg, "line", { x1: X0, y1: gy, x2: X1, y2: gy, stroke: "main", "stroke-width": 2 });
        seg(sg, A, [sx(2 * P.m), A[1]], { color: "main", width: 2, dash: "7 6" });
      } else {
        S(sg, "line", { x1: X0, y1: gy, x2: X1, y2: gy, stroke: "ink", "stroke-width": 2.4 });
        for (let x = X0 + 6; x < X1; x += 16) S(sg, "line", { x1: x, y1: gy + 2, x2: x - 9, y2: gy + 11, stroke: "aux", "stroke-width": 1.4 });
        if (sc === "fountain"){
          if (P.h0 > 0) S(sg, "rect", { x: A[0] - 6, y: A[1], width: 12, height: gy - A[1], fill: "soft", stroke: "ink", "stroke-width": 2 });
          if (s < 4){ curve(0, x1, 1, { stroke: "main", width: 2, dash: "4 7" }); curve(0, -x1, 1, { stroke: "main", width: 2, dash: "4 7" }); }
        } else {
          if (P.h0 >= 1){                                                 // 投掷的人：手举到 2 m 左右，更高时站在台子上
            const handM = Math.min(P.h0, 2), fy = sy(P.h0 - handM), ph = fy - A[1], hs = Math.min(ph, 110), bx = A[0] - 0.3 * hs;
            if (P.h0 > handM) S(sg, "rect", { x: A[0] - 0.62 * hs, y: fy, width: 0.62 * hs - 4, height: gy - fy, fill: "soft", stroke: "ink", "stroke-width": 2 });
            const hip = [bx, fy - 0.47 * ph], sh = [bx, fy - 0.78 * ph];
            const lw = { stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" };
            S(sg, "line", { x1: hip[0], y1: hip[1], x2: bx - 0.13 * hs, y2: fy, ...lw });
            S(sg, "line", { x1: hip[0], y1: hip[1], x2: bx + 0.11 * hs, y2: fy, ...lw });
            S(sg, "line", { x1: hip[0], y1: hip[1], x2: sh[0], y2: sh[1], ...lw });
            S(sg, "line", { x1: sh[0], y1: sh[1], x2: A[0], y2: A[1], ...lw });
            S(sg, "line", { x1: sh[0], y1: sh[1], x2: bx - 0.15 * hs, y2: fy - 0.55 * ph, ...lw });
            S(sg, "ellipse", { cx: bx, cy: fy - 0.88 * ph, rx: 0.085 * hs, ry: 0.085 * Math.min(ph, 1.4 * hs), fill: "bg", stroke: "ink", "stroke-width": 2.6 });
          }
          if (s < 4) curve(0, x1, 1, { stroke: "main", width: 2, dash: "4 7" });
        }
      }
      if (sc === "ball" && s < 4) dot(g, A, { r: 7, color: "key", opacity: a0 });

      // ---- 第 2 步：坐标系 ----
      if (a1 > 0){
        const busyX = [], busyY = [];
        if (s >= 5) [x1, sc === "fountain" ? -x1 : sc === "bridge" ? x2 : null].forEach(x => { if (x != null) busyX.push([sx(x) - 14, sx(x) + 14]); });
        pl.grid(g, { opacity: a1 * 0.7 });
        pl.axes(g, { opacity: a1, progress: a1, xName: "`x`/m", yName: "`y`/m", busyX, busyY });
        if (unequal) T(g, X0, 590, "注：横轴、纵轴的单位长度不同", { size: 16, fill: "aux", opacity: a1 });
      }

      // ---- 第 3 步：已知点 ----
      if (a2 > 0){
        pl.drop(g, P.m, P.n, { opacity: sub(a2, 0.3, 1) });
        dot(g, A, { r: 6 * easeOut(sub(a2, 0, 0.5)), color: "key" });
        dot(g, B, { r: 6 * easeOut(sub(a2, 0.3, 0.8)), color: "key" });
        if (s === 2) pulse(g, B, sub(a2, 0.3, 1));
        const aL = `\`A\`(0, ${D(P.h0)})`, bL = `\`B\`(${D(P.m)}, ${D(P.n)})`;
        if (sc === "bridge"){
          T(g, A[0] - 10, A[1] - 10, aL, { size: 19, fill: "key", weight: 600, anchor: "end", opacity: sub(a2, 0.2, 0.6) });
          T(g, B[0], B[1] - 38, "拱顶 " + bL, { size: 19, fill: "key", weight: 600, anchor: "middle", opacity: sub(a2, 0.5, 1) });
          T(g, sx(P.m), A[1] - 9, `原水面宽 ${D(2 * P.m)} m`, { size: 17, fill: "main", anchor: "middle", opacity: sub(a2, 0.5, 1) });
        } else {
          if (sc === "ball") T(g, A[0] - 10, A[1] - 10, aL, { size: 19, fill: "key", weight: 600, anchor: "end", opacity: sub(a2, 0.2, 0.6) });
          else T(g, A[0] - 12, A[1] + 25, aL, { size: 19, fill: "key", weight: 600, anchor: "end", opacity: sub(a2, 0.2, 0.6) });
          const bt = T(g, B[0], B[1] - 15, (sc === "ball" ? "最高点 " : "") + bL, { size: 19, fill: "key", weight: 600, anchor: "middle", opacity: sub(a2, 0.5, 1) });
          const bw = bt.getComputedTextLength();                          // 不要伸到 y 轴左边去
          if (B[0] - bw / 2 < A[0] + 8) bt.setAttribute("x", A[0] + 8 + bw / 2);
        }
      }

      // ---- 第 5 步：抛物线 ----
      if (a4 > 0){
        if (sc === "bridge") curve(x2, x1, a4, { stroke: "main", width: 3.6 });
        else if (sc === "fountain"){ curve(0, x1, a4, { stroke: "main", width: 3.6 }); curve(0, -x1, a4, { stroke: "main", width: 3.6 }); }
        else curve(0, x1, a4, { stroke: "main", width: 3.6 });
        if (sc === "ball"){ const xb = x1 * a4; dot(g, [sx(xb), sy(f(xb))], { r: 7, color: "key" }); }
        if (sc === "fountain" && a4 < 1){ const xb = x1 * a4; [xb, -xb].forEach(x => dot(g, [sx(x), sy(f(Math.abs(x)) )], { r: 5, color: "main" })); }
        if (sc !== "ball" || a4 < 1) dot(g, A, { r: 6, color: "key" });
        if (a2 > 0) dot(g, B, { r: 6, color: "key" });
      }

      // ---- 第 6 步：落地点 / 水面宽 ----
      if (a5 > 0){
        const C = [sx(x1), gy], e = easeOut(sub(a5, 0, 0.5)), op = sub(a5, 0.3, 0.8), r1 = R2(x1);
        const cl = `\`C\`(${r1.exact ? "" : "≈"}${r1.s}, 0)`;
        dot(g, C, { r: 7 * e, hollow: true, color: "ok" });
        T(g, C[0] + 9, gy - 13, cl, { size: 19, fill: "ok", weight: 600, opacity: op });
        if (sc === "fountain"){ const Dp = [sx(-x1), gy]; dot(g, Dp, { r: 7 * e, hollow: true, color: "ok" });
          T(g, Dp[0] - 9, gy - 13, `\`D\`(${r1.exact ? "" : "≈"}−${r1.s}, 0)`, { size: 19, fill: "ok", weight: 600, anchor: "end", opacity: op }); }
        if (sc === "bridge"){
          const Dp = [sx(x2), gy], r2 = R2(x2), yy = gy + 34, wv = R2(x1 - x2);
          dot(g, Dp, { r: 7 * e, hollow: true, color: "ok" });
          T(g, Dp[0] - 9, gy - 13, `\`D\`(${r2.exact ? "" : "≈"}${r2.s}, 0)`, { size: 19, fill: "ok", weight: 600, anchor: "end", opacity: op });
          const ag = S(g, "g", { opacity: sub(a5, 0.5, 1) });
          JY.arrow(ag, C[0] - 2, yy, Dp[0] + 2, yy, "ok", 2.2, { head: 10 }); JY.arrow(ag, Dp[0] + 2, yy, C[0] - 2, yy, "ok", 2.2, { head: 10 });
          T(ag, (C[0] + Dp[0]) / 2, yy + 24, `现在水面宽 ${wv.exact ? "" : "约 "}${wv.s} m`, { size: 18, fill: "ok", weight: 600, anchor: "middle" });
        }
        if (s === 5) pulse(g, C, sub(a5, 0, 0.8), "ok");
      }

      // ---- 右侧：解题过程 ----
      if (a2 > 0){
        const card = S(g, "g", {});
        const lines = [], r1 = R2(x1), r2 = R2(x2), Av = V(a), Rv = V(r * P.m * P.m);
        lines.push({ st: 2, parts: [`\`A\`(0, ${D(P.h0)})，\`B\`(${D(P.m)}, ${D(P.n)})`] });
        lines.push({ st: 3, parts: [`设 \`y\` = \`a\`(\`x\` − ${D(P.m)})^{2} + ${D(P.n)}`] });
        lines.push({ st: 3, parts: [`代入 \`A\`：${P.m === 1 ? "" : D(P.m * P.m)}\`a\` + ${D(P.n)} = ${D(P.h0)}`] });
        lines.push({ st: 3, parts: ["`a` " + (Av.exact ? "=" : "≈"), { gap: 6 }, ...Av.parts], fill: "key" });
        lines.push({ st: 4, parts: exprParts(P, a, "∴ `y`"), fill: "main" });
        lines.push({ st: 5, parts: [`令 \`y\` = 0，(\`x\` − ${D(P.m)})^{2} ` + (Rv.exact ? "=" : "≈"), { gap: 6 }, ...Rv.parts] });
        if (sc === "bridge"){
          lines.push({ st: 5, parts: [`\`x\`_{1} ${eqs(r1.exact)} ${r1.s}，\`x\`_{2} ${eqs(r2.exact)} ${r2.s}`] });
          const wv = R2(x1 - x2), inc = R2(x1 - x2 - 2 * P.m);
          lines.push({ st: 5, parts: [`水面宽 \`x\`_{1} − \`x\`_{2} ${eqs(wv.exact)} ${wv.s} m`], fill: "key", weight: 600 });
          lines.push({ st: 5, parts: [`比原来宽 ${eqs(inc.exact)} ${inc.s} m`], fill: "key", weight: 600 });
        } else {
          lines.push({ st: 5, parts: [`\`x\`_{1} ${eqs(r1.exact)} ${r1.s}，\`x\`_{2} ${eqs(r2.exact)} ${r2.s}（${Math.abs(x2) < 1e-9 ? "起点，" : ""}舍去）`] });
          lines.push({ st: 5, parts: [sc === "ball" ? `答：球落在${r1.exact ? " " : "约 "}${r1.s} m 处` : `答：水池半径至少 ${r1.s} m`], fill: "key", weight: 600 });
        }
        const hs = lines.map(l => hasFr(l.parts) ? 50 : 37), total = hs.reduce((u, v, i) => u + (lines[i].st <= s ? v : 0), 0) + 22;
        S(card, "rect", { x: CX, y: CY, width: CW, height: total, rx: 10, fill: "soft", opacity: sub(a2, 0, 0.4) });
        let y = CY + 30;
        lines.forEach((l, i) => { const op = vis(s, k, l.st), fr = hasFr(l.parts);
          if (fr) y += 8;
          if (op > 0){ const per = l.st === 3 ? sub(op, [0, 0.3, 0.6][i - 1] || 0, ([0, 0.3, 0.6][i - 1] || 0) + 0.4) : l.st === 5 ? sub(op, (i - 5) * 0.18, (i - 5) * 0.18 + 0.45) : op;
            rich(card, CX + 16, y, l.parts, { size: 19, fill: l.fill, weight: l.weight, opacity: per }); }
          y += hs[i] - (fr ? 8 : 0);
        });
      }
    }
  };
})());
