/* 圆锥的侧面展开图：圆锥 → 母线、高、底面半径 → 沿母线剪开铺平成扇形 → 半径与弧长 → 圆心角 → 侧面积、全面积 */
JY.register((() => {
  const { S, T, vis, sub, ease, lerp, clamp, num, geo, seg, poly, dot, arc, labelPt, labelSeg, pulse, fracT, rightAngle } = JY;
  const EL = geo.rad(20), cE = Math.cos(EL), sE = Math.sin(EL);   // 立体图的俯视角
  const CUT = 130;                                                 // 剪开的那条母线在底面圆上的方位角（度）
  const MIDY = 280;

  /* √D 的写法：D 是整数就化成最简二次根式，否则写近似值 */
  function radical(D){
    const N = Math.round(D);
    if (Math.abs(D - N) < 1e-9 && N > 0){
      let k = 1, m = N; for (let q = 2; q * q <= m; q++) while (m % (q * q) === 0){ m /= q * q; k *= q; }
      if (m === 1) return { s: String(k), exact: true };
      return { s: (k === 1 ? "" : k) + "√" + m, exact: false, ap: num(Math.sqrt(D)) };
    }
    return { s: "√" + num(D, 4), exact: false, ap: num(Math.sqrt(D)) };
  }
  const nTxt = n => Math.abs(n - Math.round(n)) < 1e-9 ? "= " + num(n) + "°" : "≈ " + num(n, 1) + "°";
  const piTxt = v => (Math.abs(v - 1) < 1e-9 ? "" : num(v)) + "π";

  /* 展开过程中侧面上的点（相对顶点的三维坐标，x 向右、y 朝向观察者、z 向上）。
   * Phi：此刻这块曲面所在圆锥的“展开整圆角”（从 n 增到 360 就铺平了），phi0：缺口对面的方位，beta：绕过顶点的水平轴翻起的角 */
  function surfPt(l, n, Phi, phi0, beta, psi){
    const rho = l * Phi / 360, hh = Math.sqrt(Math.max(0, l * l - rho * rho)), range = n * 360 / Phi;
    const ph = geo.rad(phi0 - range / 2 + psi * 360 / Phi);
    const x = rho * Math.cos(ph), y = rho * Math.sin(ph), z = -hh, cb = Math.cos(beta), sb = Math.sin(beta);
    return [x, y * cb - z * sb, y * sb + z * cb];
  }
  const proj = (p, A, u) => [A[0] + p[0] * u, A[1] - (p[2] * cE - p[1] * sE) * u];
  const depth = p => p[1] * cE + p[2] * sE;
  function state(B, tau){
    const t = ease(tau);
    return { Phi: lerp(B.n, 360, t), phi0: lerp(CUT + 180, 270, t), beta: t * geo.rad(90 + 20), A: geo.lerp(B.coneApex, B.secApex, t) };
  }

  function layout(P, u){
    const { r, l } = P, h = Math.sqrt(l * l - r * r), n = 360 * r / l;
    const O = [Math.max(80 + r * u, 170), MIDY + (h * cE - r * sE) * u / 2], coneApex = [O[0], O[1] - h * cE * u];
    // 扇形（顶点在上，开口向下）相对顶点的包围盒
    let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
    for (let i = 0; i <= 72; i++){ const t = geo.rad(90 - n / 2 + n * i / 72), x = l * Math.cos(t), y = l * Math.sin(t); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const sl = O[0] + r * u + 90, secApex = [(sl + 920) / 2 - (x0 + x1) / 2 * u, MIDY - (y0 + y1) / 2 * u];
    return { sl, r, l, h, n, u, O, coneApex, secApex, a: r * u, b: r * sE * u, Hs: h * cE * u, L: l * u, sbox: [x0, x1, y0, y1] };
  }
  function fits(B){
    const { u, O, a, b, coneApex, secApex, sbox } = B;
    if (O[0] + a > 430 || coneApex[1] < 84 || O[1] + b > 476) return false;
    if (secApex[0] + sbox[0] * u < B.sl || secApex[0] + sbox[1] * u > 920 || secApex[1] + sbox[2] * u < 84 || secApex[1] + sbox[3] * u > 476) return false;
    for (let i = 1; i < 20; i++){ const st = state(B, i / 20);
      for (let j = 0; j <= 24; j++){ const q = proj(surfPt(B.l, B.n, st.Phi, st.phi0, st.beta, B.n * j / 24), st.A, u);
        if (q[0] < 30 || q[0] > 930 || q[1] < 70 || q[1] > 492) return false; } }
    return true;
  }
  const cache = {};
  function build(P){
    const key = P.r + "," + P.l; if (cache[key]) return cache[key];
    let u = 110, B = layout(P, u);
    while (u > 5 && !fits(B)){ u *= 0.97; B = layout(P, u); }
    const al = Math.asin(clamp(B.b / B.Hs, 0, 0.99));               // 切点对应的参数角
    const E = t => [B.O[0] + B.a * Math.cos(t), B.O[1] + B.b * Math.sin(t)];
    B.E = E; B.al = al; B.TR = E(-al); B.TL = E(Math.PI + al); B.cutPt = E(geo.rad(CUT));
    const sp = (t0, t1, m = 48) => Array.from({ length: m + 1 }, (_, i) => E(t0 + (t1 - t0) * i / m));
    B.front = sp(-al, Math.PI + al); B.back = sp(Math.PI + al, 2 * Math.PI - al);
    B.th1 = 90 - B.n / 2; B.th2 = 90 + B.n / 2;                       // 扇形两条半径的屏幕方向（度）
    B.S1 = geo.add(B.secApex, [B.L * Math.cos(geo.rad(B.th1)), B.L * Math.sin(geo.rad(B.th1))]);
    B.S2 = geo.add(B.secApex, [B.L * Math.cos(geo.rad(B.th2)), B.L * Math.sin(geo.rad(B.th2))]);
    B.hR = radical(P.l * P.l - P.r * P.r);
    return (cache[key] = B);
  }

  /* 一行横排的式子：字符串或 {f:[分子,分母]}，以 cx 为中心，y 是分数线（文字基线在 y + 0.35·字号） */
  function row(g, cx, y, items, o){
    const size = o.size, tmp = S(g, "g", { opacity: 0 });
    const ws = items.map(it => typeof it === "string" ? T(tmp, 0, 0, it, { ...o, halo: false }).getComputedTextLength() : fracT(tmp, 0, 0, it.f[0], it.f[1], o));
    tmp.remove();
    const gap = 6, tot = ws.reduce((s, w) => s + w, 0) + gap * (ws.length - 1); let x = cx - tot / 2;
    const gg = S(g, "g", { opacity: o.opacity });
    items.forEach((it, i) => { if (typeof it === "string") T(gg, x, y + size * 0.35, it, { ...o, opacity: null }); else fracT(gg, x + ws[i] / 2, y, it.f[0], it.f[1], { ...o, opacity: null }); x += ws[i] + gap; });
    return gg;
  }

  /* 展开中的侧面：按远近排好的小三角形 */
  function drawSurface(g, B, tau){
    const st = state(B, tau), m = Math.max(30, Math.ceil(B.n / 5)), A3 = [0, 0, 0];
    const pts = Array.from({ length: m + 1 }, (_, i) => surfPt(B.l, B.n, st.Phi, st.phi0, st.beta, B.n * i / m));
    const dvec = [0, cE, sE], tris = [];
    for (let i = 0; i < m; i++){
      const p = pts[i], q = pts[i + 1], nrm = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
      tris.push({ i, p, q, d: (depth(p) + depth(q) + depth(A3)) / 3, out: nrm[0] * dvec[0] + nrm[1] * dvec[1] + nrm[2] * dvec[2] >= 0 });
    }
    tris.sort((x, y) => x.d - y.d);
    const A = st.A, P2 = p => proj(p, A, B.u), io = 0.45 + 0.55 * sub(tau, 0.85, 1);
    for (const t of tris){
      const a = P2(t.p), b = P2(t.q);
      poly(g, [A, a, b], { fill: "mainS", stroke: "mainS", width: 0.8, opacity: t.out ? 1 : io });
      seg(g, a, b, { color: "main", width: 2.6 });
      if (t.i === 0) seg(g, A, a, { color: "key", width: 2.6 });
      if (t.i === m - 1) seg(g, A, b, { color: "key", width: 2.6 });
    }
  }

  return {
    id: "math-circle-cone", subject: "数学", module: "圆", title: "圆锥的侧面展开图",
    desc: "给出圆锥的底面半径 r 和母线 l，画圆锥并标出 h、r、l，演示沿母线剪开展成扇形，算圆心角 n = 360r/l、侧面积 πrl 和全面积。圆锥侧面积、展开图圆心角的题用它。",
    kps: ["圆锥的母线、高与底面半径（h² + r² = l²）", "圆锥的侧面展开图是扇形", "扇形圆心角 n = 360r/l", "圆锥的侧面积 πrl 与全面积"],
    params: [
      { key: "r", label: "r（底面半径）", min: 1, max: 5, step: 0.5 },
      { key: "l", label: "l（母线长）", min: 2, max: 10, step: 0.5 } ],
    presets: [
      { name: "r = 2，l = 6（圆心角 120°）", p: { r: 2, l: 6 } },
      { name: "r = 3，l = 5（圆心角大于 180°）", p: { r: 3, l: 5 } },
      { name: "展开图是半圆", p: { r: 2, l: 4 } },
      { name: "瘦高的圆锥", p: { r: 1, l: 8 } },
      { name: "矮胖的圆锥", p: { r: 4, l: 5 } },
      { name: "填错的例子（母线比半径短）", p: { r: 4, l: 3 }, bad: true } ],
    validate(P){
      if (P.l <= P.r) return `母线 l = ${num(P.l)} 不大于底面半径 r = ${num(P.r)}，围不成圆锥（母线是直角三角形的斜边，必须比 r 长）。请让 l > r。`;
      if (P.l < 1.1 * P.r - 1e-9) return `母线 l = ${num(P.l)} 只比底面半径 r = ${num(P.r)} 大一点，圆锥太扁，画不清楚。请让 l 不小于 r 的 1.1 倍。`;
      return null;
    },
    stepNames: ["圆锥", "母线与高", "剪开展开", "半径与弧长", "圆心角", "侧面积"],
    dur: [1400, 1700, 3600, 1600, 1600, 1600],
    caption(P, s){
      const B = build(P), r = num(P.r), l = num(P.l), hr = B.hR;
      switch (s){
        case 0: return `圆锥由一个圆形底面和一个曲面（侧面）围成。这个圆锥的底面半径 <i>r</i> = ${r}，母线 <i>l</i> = ${l}。`;
        case 1: return `高 <i>h</i>、底面半径 <i>r</i>、母线 <i>l</i> 围成直角三角形，所以 <i>h</i><sup>2</sup> + <i>r</i><sup>2</sup> = <i>l</i><sup>2</sup>，<i>h</i> = ${hr.s}${hr.exact ? "" : " ≈ " + hr.ap}。`;
        case 2: return `沿一条母线把侧面剪开，再铺平，圆锥的<b>侧面展开图是一个扇形</b>。`;
        case 3: return `扇形的<b>半径等于母线</b> <i>l</i> = ${l}；扇形的<b>弧长等于底面圆的周长</b> 2π<i>r</i> = ${piTxt(2 * P.r)}。`;
        case 4: return `由弧长公式 ${JY.fracH("<i>n</i>π<i>l</i>", 180)} = 2π<i>r</i>，得圆心角 <b><i>n</i> = ${JY.fracH("360<i>r</i>", "<i>l</i>")} ${nTxt(B.n)}</b>。`;
        default: return `侧面积就是扇形面积：<i>S</i><sub>侧</sub> = π<i>rl</i> = ${piTxt(P.r * P.l)}；再加底面积 π<i>r</i><sup>2</sup> = ${piTxt(P.r * P.r)}，<b>全面积 ${piTxt(P.r * P.l + P.r * P.r)}</b>。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { O, coneApex: V, TR, TL, secApex: A, L, S1, S2 } = B;
      T(g, 24, 38, "圆锥的侧面展开图", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);

      // —— 展开中的副本（画在圆锥下层）——
      const tau = s === 2 ? sub(a2, 0.22, 1) : 0, unrolling = s === 2 && tau > 0 && tau < 1;
      if (unrolling) drawSurface(g, B, tau);

      // —— 圆锥 ——
      const fillPts = [V, ...B.front];
      poly(g, fillPts, { fill: "mainS", stroke: "none", opacity: sub(a0, 0.6, 1) });
      const nb = Math.round(B.back.length * ease(sub(a0, 0, 0.5)));
      if (nb > 1) poly(g, B.back.slice(0, nb), { close: false, stroke: "ink", width: 2, dash: "7 6" });
      const nf = Math.round(B.front.length * ease(sub(a0, 0, 0.5)));
      if (nf > 1) poly(g, B.front.slice(0, nf), { close: false, stroke: a3 > 0 ? "key" : "ink", width: a3 > 0 ? 3.2 : 2.6 });
      if (a3 > 0 && nb > 1) poly(g, B.back, { close: false, stroke: "key", width: 2, dash: "7 6" });
      seg(g, V, TL, { progress: ease(sub(a0, 0.45, 0.85)) });
      seg(g, V, TR, { progress: ease(sub(a0, 0.45, 0.85)) });
      dot(g, V, { r: 4, opacity: sub(a0, 0.4, 0.7) });

      // 高、半径、母线
      if (a1 > 0){
        seg(g, V, O, { color: "main", width: 2.4, dash: "7 6", progress: ease(sub(a1, 0, 0.35)) });
        seg(g, O, TR, { color: "main", width: 2.4, dash: "7 6", progress: ease(sub(a1, 0.3, 0.6)) });
        seg(g, V, TR, { color: "main", width: 3.4, progress: ease(sub(a1, 0.55, 0.9)) });
        if (a1 > 0.6) rightAngle(g, V, O, TR, { size: Math.min(12, B.a * 0.22), color: "main", opacity: sub(a1, 0.6, 0.8) });
        dot(g, O, { r: 4, opacity: sub(a1, 0.3, 0.5) });
        if (B.b >= 28) labelPt(g, O, "`O`", { dir: [-0.6, 0.8], dist: 18, size: 19, opacity: sub(a1, 0.3, 0.5) });
        const lo = B.b + 16, hi = B.Hs - 18, yh = hi >= lo ? clamp(0.3 * B.Hs, lo, hi) : Math.max(B.b / 2 + 2, 20);
        T(g, O[0] + 9, O[1] - yh + 7, "`h`", { size: 21, fill: "main", weight: 600, opacity: sub(a1, 0.2, 0.4) });
        if (B.a >= 70) labelPt(g, geo.lerp(O, TR, 0.6), "`r`", { dir: [0, -1], dist: 14, size: 21, fill: "main", weight: 600, opacity: sub(a1, 0.45, 0.65) });
        else T(g, TR[0] + 10, TR[1] + 7, "`r`", { size: 21, fill: "main", weight: 600, opacity: sub(a1, 0.45, 0.65) });
        labelSeg(g, V, TR, "`l`", { side: 1, dist: 16, size: 21, fill: "main", weight: 600, opacity: sub(a1, 0.75, 1) });
        if (s === 1) pulse(g, O, sub(a1, 0.6, 1), "main");
        const hr = B.hR;
        T(g, 480, 556, `\`h\`^{2} + \`r\`^{2} = \`l\`^{2}，\`h\` = √(${num(P.l)}^{2} − ${num(P.r)}^{2}) = ${hr.s}` + (hr.exact ? "" : ` ≈ ${hr.ap}`),
          { size: 26, anchor: "middle", fill: "main", weight: 600, opacity: sub(a1, 0.7, 1) * (1 - a2) });
      }

      // 剪开的母线
      if (a2 > 0){
        seg(g, V, B.cutPt, { color: "key", width: 3, progress: ease(sub(a2, 0, 0.2)) });
        if (s === 2) T(g, 480, 556, "圆锥的侧面展开图是扇形", { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: sub(a2, 0.85, 1) });
        else if (a3 > 0) T(g, 480, 556, "扇形的半径 = 母线 `l`，扇形的弧长 = 底面周长 2π`r`", { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.5, 1) * (1 - a4) });
      }

      // —— 铺平后的扇形 ——
      if (s > 2 || (s === 2 && tau >= 1)){
        const fillC = a5 > 0 ? "okS" : "mainS";
        arc(g, A, L, B.th1, B.th2, { color: "none", fill: fillC, sector: true });
        if (a5 > 0) arc(g, A, L, B.th1, B.th2, { color: "none", fill: "mainS", sector: true, opacity: 1 - a5 });
        seg(g, A, S1, { color: "key", width: 2.6 }); seg(g, A, S2, { color: "key", width: 2.6 });
        arc(g, A, L, B.th1, B.th2, { color: a3 > 0 ? "key" : "main", width: a3 > 0 ? 3.4 : 2.6 });
        dot(g, A, { r: 4 });
      }
      if (a3 > 0){
        // 两条半径 = l，弧 = 底面周长
        const inward = B.n > 200;
        [[S1, B.th1, -1], [S2, B.th2, 1]].forEach(([Sx, th, sg]) => {
          const nrm = inward ? [-sg * Math.sin(geo.rad(th)) * -1, sg * Math.cos(geo.rad(th)) * -1] : [sg * -Math.sin(geo.rad(th)), sg * Math.cos(geo.rad(th))];
          labelPt(g, geo.mid(A, Sx), "`l` = " + num(P.l), { dir: nrm, dist: 30, size: 19, fill: "main", weight: 600, opacity: sub(a3, 0, 0.4) });
        });
        T(g, A[0], A[1] + L + 28, "弧长 = 2π`r` = " + piTxt(2 * P.r), { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.3, 0.7) });
        T(g, O[0], O[1] + B.b + 28, "底面周长 2π`r` = " + piTxt(2 * P.r), { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.3, 0.7) });
      }
      // 圆心角
      if (a4 > 0){
        const n = B.n, ra = clamp(n < 150 ? 26 / Math.sin(geo.rad(n / 2)) : 30, 30, 0.42 * L);
        const t = ease(sub(a4, 0, 0.6));
        arc(g, A, ra, B.th1, B.th1 + n * t, { color: "alt", fill: "altS", sector: true, width: 2.2 });
        arc(g, A, ra, B.th1, B.th1 + n * t, { color: "alt", width: 2.2 });
        T(g, A[0], A[1] + ra + 24, "`n`", { size: 20, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a4, 0.5, 0.8) });
        row(g, 480, 548, ["`n` = ", { f: ["360`r`", "`l`"] }, " = ", { f: ["360 × " + num(P.r), num(P.l)] }, " " + nTxt(n)],
          { size: 25, fill: "alt", weight: 600, opacity: sub(a4, 0.5, 1) * (1 - a5) });
      }
      // 面积
      if (a5 > 0){
        T(g, 480, 556, `\`S\`_{侧} = π\`rl\` = ${piTxt(P.r * P.l)}，\`S\`_{全} = π\`rl\` + π\`r\`^{2} = ${piTxt(P.r * P.l)} + ${piTxt(P.r * P.r)} = ${piTxt(P.r * P.l + P.r * P.r)}`,
          { size: 25, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a5, 0.4, 1) });
        if (s === 5) pulse(g, geo.add(A, [0, L * 0.6]), sub(a5, 0, 0.6), "ok", 14);
      }
    }
  };
})());
