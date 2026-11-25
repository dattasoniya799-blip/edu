/* 配方法的面积解释：x² + bx = c */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, num, geo, seg, poly, pulse } = JY;
  const BX0 = 96, BY0 = 112, BW = 430, BH = 410;      // 图形区（上、左留尺寸标注）
  const PX = 566, PW = 374;                           // 右侧算式区

  function textW(s, size){
    let w = 0, m; const re = /`([^`]*)`|_\{([^}]*)\}|\^\{([^}]*)\}|([^`_^]+|[_^])/g;
    while ((m = re.exec(String(s)))){ const t = m[1] != null ? m[1] : m[2] != null ? m[2] : m[3] != null ? m[3] : m[4], f = m[2] != null || m[3] != null ? 0.68 : 1;
      for (const ch of t) w += f * (/[　-鿿＀-￯]/.test(ch) ? 1 : ch === " " ? 0.27 : /[()]/.test(ch) ? 0.36 : 0.58); }
    return w * size;
  }
  function fitLabel(w, h, txt, max = 22){
    for (let z = max; z >= 15; z--) if (textW(txt, z) + 12 <= w && z * 1.1 + 6 <= h) return { size: z, rot: 0 };
    for (let z = max; z >= 15; z--) if (textW(txt, z) + 12 <= h && z * 1.1 + 6 <= w) return { size: z, rot: -90 };
    return null;
  }
  const fitSize = (txt, size, w) => Math.max(15, Math.min(size, Math.floor(w / (textW(txt, 1) || 1))));

  function build(P){
    const b = P.b, c = P.c, h = b / 2, N = c + h * h, r = Math.sqrt(N), x = r - h;
    const sq = Math.abs(Math.round(r) - r) < 1e-9, R0 = Math.round(r);
    const u = Math.min(BW / (x + b), BH / (x + h)), ox = BX0, oy = BY0 + (BH - (x + h) * u) / 2;
    const Rp = (X, Y) => [ox + X * u, oy + Y * u];
    const rect = (X, Y, w, hh) => [Rp(X, Y), Rp(X + w, Y), Rp(X + w, Y + hh), Rp(X, Y + hh)];
    const coef = k => (k === 1 ? "" : k) + "`x`";
    const lab = { sq: "`x`^{2}", rect: coef(b), strip: coef(h), corner: `${h}^{2}` };
    const fit = { sq: fitLabel(x * u, x * u, lab.sq), rect: fitLabel(b * u, x * u, lab.rect), strip: fitLabel(h * u, x * u, lab.strip), strip2: fitLabel(x * u, h * u, lab.strip), corner: fitLabel(h * u, h * u, lab.corner) };
    return { b, c, h, N, r, x, sq, R0, u, ox, oy, Rp, rect, lab, fit };
  }
  const rootTxt = B => B.sq ? [`\`x\`_{1} = ${B.R0 - B.h}，\`x\`_{2} = ${num(-B.R0 - B.h)}`]
    : [`\`x\`_{1} = ${num(-B.h)} + √${B.N} ≈ ${num(B.x)}`, `\`x\`_{2} = ${num(-B.h)} − √${B.N} ≈ ${num(-B.r - B.h)}`];

  function dim(g, p1, p2, side, txt, op, o = {}){
    if (op <= 0) return;
    const n = { top: [0, -1], bottom: [0, 1], left: [-1, 0] }[side], q1 = geo.add(p1, geo.mul(n, 14)), q2 = geo.add(p2, geo.mul(n, 14)), gg = S(g, "g", { opacity: op });
    seg(gg, q1, q2, { color: "aux", width: 1.6 });
    [q1, q2].forEach(q => seg(gg, geo.add(q, geo.mul(n, -6)), geo.add(q, geo.mul(n, 6)), { color: "aux", width: 1.6 }));
    const mm = geo.mid(q1, q2), z = 20, f = o.fill || "ink", w = o.weight;
    if (side === "top") T(gg, mm[0], mm[1] - 9, txt, { size: z, anchor: "middle", fill: f, weight: w });
    else if (side === "bottom") T(gg, mm[0], mm[1] + 9 + z * 0.75, txt, { size: z, anchor: "middle", fill: f, weight: w });
    else T(gg, mm[0] - 9, mm[1] + z * 0.35, txt, { size: z, anchor: "end", fill: f, weight: w });
  }
  function label(g, cen, txt, fit, op, fill = "ink"){
    if (op <= 0 || !fit) return; const { size, rot } = fit;
    if (rot) T(g, cen[0] + size * 0.35, cen[1], txt, { size, anchor: "middle", rotate: -90, opacity: op, fill, halo: false });
    else T(g, cen[0], cen[1] + size * 0.35, txt, { size, anchor: "middle", opacity: op, fill, halo: false });
  }
  function outline(g, pts, t, o = {}){ const n = pts.length; for (let i = 0; i < n; i++) seg(g, pts[i], pts[(i + 1) % n], { ...o, progress: clamp(t * n - i, 0, 1) }); }

  function panelSpec(P, B){
    const { b, c, h, N } = B, hh = h * h;
    const L = (txt, o = {}) => ({ txt, size: 18, fill: "aux", gap: 28, ...o }), E = (txt, o = {}) => ({ txt, size: 26, fill: "main", gap: 40, ...o });
    const co = k => (k === 1 ? "" : k) + "`x`";
    return [
      [L("正方形与长方形的面积和是 " + num(c)), E(`\`x\`^{2} + ${co(b)} = ${num(c)}`)],
      [L("长方形对半分，一半移到下面"), E(`\`x\`^{2} + ${co(h)} + ${co(h)} = ${num(c)}`)],
      [L("右下角缺一个小正方形"), E(`缺的面积：${h}^{2} = ${hh}`, { fill: "key" })],
      [L(`两边同时加上 ${hh}，补成大正方形`), E(`\`x\`^{2} + ${co(b)} + ${hh} = ${num(c)} + ${hh}`), E(`(\`x\` + ${h})^{2} = ${num(N)}`, { fill: "key", weight: 600 })],
      [L("开平方"), E(`\`x\` + ${h} = ±${B.sq ? B.R0 : "√" + num(N)}`), ...rootTxt(B).map(t => E(t, { fill: "ok", weight: 600, size: 24, gap: 36 }))] ];
  }

  return {
    id: "math-eq-complete-square", subject: "数学", module: "方程与不等式", title: "配方法的面积解释",
    desc: "解方程 x² + bx = c（b 为正偶数）：用正方形加长方形的面积，把长方形对半分贴到两边，补上缺的角成为完全平方 (x + b/2)²，再开方求出两个根。讲配方法、配方的几何意义时用。",
    kps: ["配方法解一元二次方程", "完全平方式", "配方的几何意义", "直接开平方法"],
    params: [
      { key: "b", label: "b（一次项系数，正偶数）", min: 2, max: 10, step: 2 },
      { key: "c", label: "c（右边的数）", min: 1, max: 60, step: 1 } ],
    presets: [
      { name: "x² + 6x = 16", p: { b: 6, c: 16 } },
      { name: "x² + 4x = 12", p: { b: 4, c: 12 } },
      { name: "花拉子米的例子 x² + 10x = 39", p: { b: 10, c: 39 } },
      { name: "根是无理数 x² + 2x = 4", p: { b: 2, c: 4 } },
      { name: "x² + 8x = 48", p: { b: 8, c: 48 } },
      { name: "填错的例子（b 是奇数）", p: { b: 3, c: 10 }, bad: true } ],
    validate(P){
      if (!Number.isInteger(P.b) || P.b % 2) return `b = ${P.b} 不是偶数。这个模板要把 b 对半分，请让 b 取 2、4、6、8、10 中的一个。`;
      const B = build(P);
      if (!B.fit.sq || !B.fit.strip || !B.fit.strip2 || B.x * B.u < 34 || B.h * B.u < 24){
        const xm = 40 * P.b / (BW - 40);
        return `正根 x ≈ ${num(B.x)}，相对 b/2 = ${B.h} 太小，图里边长为 x 的正方形小得画不清。请让 c 至少是 ${Math.ceil(xm * xm + P.b * xm)}，或减小 b。`; }
      return null;
    },
    stepNames: ["拼出图形", "对半分开", "缺一个角", "补成正方形", "开方求解"],
    caption(P, s){
      const B = build(P), { b, c, h, N } = B, I = t => `<i>${t}</i>`, co = k => (k === 1 ? "" : k) + I("x"), sq2 = t => `${t}<sup>2</sup>`;
      switch (s){
        case 0: return `边长为 ${I("x")} 的正方形，加上长 ${b}、宽 ${I("x")} 的长方形，面积共 ${num(c)}：${sq2(I("x"))} + ${co(b)} = ${num(c)}。`;
        case 1: return `把长方形沿虚线对半分成两个 ${co(h)}，一半贴在右边，一半转过来贴在下面。`;
        case 2: return `拼出的图形右下角缺一个边长为 ${h} 的小正方形，面积是 ${sq2(h)} = ${h * h}。`;
        case 3: return `两边同时加上 ${h * h}，补成边长 ${I("x")} + ${h} 的大正方形：<b>${sq2(`(${I("x")} + ${h})`)} = ${num(N)}</b>。`;
        default: { const rt = B.sq ? `${I("x")}<sub>1</sub> = ${B.R0 - h}，${I("x")}<sub>2</sub> = ${num(-B.R0 - h)}` : `${I("x")} = ${num(-h)} ± ${JY.sqrtH(num(N))}`;
          return `开平方得 ${I("x")} + ${h} = ±${B.sq ? B.R0 : JY.sqrtH(num(N))}，所以 <b>${rt}</b>。图中边长只对应正根${B.sq ? "" : " " + num(B.x)}。`; }
      }
    },
    draw(g, P, s, k){
      const B = build(P), { b, h, x, u, Rp, rect, lab, fit } = B;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, `配方法：解 \`x\`^{2} + ${(b === 1 ? "" : b)}\`x\` = ${num(P.c)}`, { size: 27, fill: "main", weight: 600, halo: false });

      // 右下角缺的小正方形：先是虚线框，补上后填色
      if (a2 > 0){
        const cp = rect(x, x, h, h);
        if (a3 > 0) poly(g, cp, { fill: "okS", stroke: "none", opacity: sub(a3, 0, 0.5) });
        outline(g, cp, ease(sub(a2, 0, 0.6)), { color: a3 > 0 ? "ink" : "key", width: a3 > 0 ? 2.2 : 2.4, dash: a3 >= 0.5 ? null : "7 6" });
      }
      // 正方形 x²
      poly(g, rect(0, 0, x, x), { fill: "mainS", stroke: "none", opacity: sub(a0, 0, 0.4) });
      outline(g, rect(0, 0, x, x), ease(sub(a0, 0, 0.45)), { width: 2.6 });
      // 长方形 bx：左半不动，右半转 90° 移到下面
      const ra = sub(a0, 0.4, 0.85);
      if (ra > 0){
        if (a1 <= 0) poly(g, rect(x, 0, b, x), { fill: "keyS", stroke: "ink", width: 2.6, opacity: ra });
        else {
        poly(g, rect(x, 0, h, x), { fill: "keyS", stroke: "ink", width: 2.6 });
        const e = ease(sub(a1, 0.3, 0.9)), C0 = [x + 1.5 * h, x / 2], C1 = [x / 2, x + h / 2], th = Math.PI / 2 * e;
        const Ct = geo.lerp(C0, C1, e), cs = [[-h / 2, -x / 2], [h / 2, -x / 2], [h / 2, x / 2], [-h / 2, x / 2]].map(v => { const q = geo.rot(v, [0, 0], th); return Rp(Ct[0] + q[0], Ct[1] + q[1]); });
        poly(g, cs, { fill: "keyS", stroke: "ink", width: 2.6 });
        }
      }
      if (a1 > 0 && a1 < 1) seg(g, Rp(x + h, 0), Rp(x + h, x), { color: "key", width: 2.4, dash: "7 6", progress: ease(sub(a1, 0, 0.25)), opacity: 1 - sub(a1, 0.3, 0.4) });
      // 补成的大正方形
      if (a3 > 0){ poly(g, rect(0, 0, x + h, x + h), { stroke: "key", width: 3.6, opacity: sub(a3, 0.4, 0.8) }); if (s === 3) pulse(g, Rp(x + h / 2, x + h / 2), sub(a3, 0, 0.6), "ok", 12); }
      if (a4 > 0){ seg(g, Rp(0, 0), Rp(x, 0), { color: "key", width: 4.4, progress: ease(sub(a4, 0, 0.5)) }); }

      // 面积标注
      label(g, Rp(x / 2, x / 2), lab.sq, fit.sq, sub(a0, 0.3, 0.5));
      label(g, Rp(x + b / 2, x / 2), lab.rect, fit.rect, sub(a0, 0.7, 0.9) * (1 - sub(a1, 0, 0.2)));
      label(g, Rp(x + h / 2, x / 2), lab.strip, fit.strip, sub(a1, 0.15, 0.3));
      label(g, Rp(x / 2, x + h / 2), lab.strip, fit.strip2, sub(a1, 0.9, 1));
      if (a2 > 0){
        const op = sub(a2, 0.5, 0.9), col = a3 > 0 ? "ok" : "key";
        if (fit.corner) label(g, Rp(x + h / 2, x + h / 2), lab.corner, fit.corner, op, col);
        else { const p = Rp(x + h, x + h / 2); T(g, p[0] + 10, p[1] + 7, lab.corner, { size: 19, fill: col, opacity: op }); }
      }

      // 尺寸
      const xTop = a4 > 0 && textW("`x` = " + num(x), 20) + 10 <= x * u ? "`x` = " + num(x) : "`x`", opTop = sub(a0, 0.2, 0.5);
      dim(g, Rp(0, 0), Rp(x, 0), "top", a4 > 0.5 ? xTop : "`x`", opTop, a4 > 0.5 ? { fill: "key", weight: 600 } : {});
      dim(g, Rp(x, 0), Rp(x + b, 0), "top", String(b), sub(a0, 0.7, 0.9) * (1 - sub(a1, 0, 0.25)));
      dim(g, Rp(x, 0), Rp(x + h, 0), "top", String(h), sub(a1, 0.15, 0.35));
      dim(g, Rp(0, 0), Rp(0, x), "left", "`x`", opTop);
      dim(g, Rp(0, x), Rp(0, x + h), "left", String(h), sub(a1, 0.85, 1));
      dim(g, Rp(0, x + h), Rp(x + h, x + h), "bottom", `\`x\` + ${h}`, sub(a3, 0.6, 1), { fill: "key" });

      // 右侧算式
      let y = 96;
      panelSpec(P, B).forEach((ls, i) => { const op = vis(s, k, i);
        ls.forEach((l, j) => { const z = fitSize(l.txt, l.size, PW);
          if (op > 0) T(g, PX, y, l.txt, { size: z, fill: l.fill, weight: l.weight || 400, opacity: sub(op, j * 0.18, j * 0.18 + 0.4) });
          y += l.gap; });
        y += 8; });
    }
  };
})());
