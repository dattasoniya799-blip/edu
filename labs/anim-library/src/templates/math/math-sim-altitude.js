/* 直角三角形斜边上的高（母子型相似） */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, num, geo, seg, dot, poly, fracT, angleMark, rightAngle, labelPt, labelSeg, pulse } = JY;
  const fm = v => num(v, 2);
  const exact = v => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
  const eqs = v => exact(v) ? "=" : "≈";
  const BASE = 296;                                         // 原图斜边 AB 所在的 y
  /* 计算：a = BC，b = AC */
  function build(P){
    const a = P.a, b = P.b, c = Math.hypot(a, b), AD = b * b / c, BD = a * a / c, CD = a * b / c;
    // 原图：AB 水平，C 在上方
    const s1 = 330 / c, x0 = 250 - 165;
    const A = [x0, BASE], B = [x0 + c * s1, BASE], D = [x0 + AD * s1, BASE], C = [x0 + AD * s1, BASE - CD * s1];
    // 抽出来的三个三角形：斜边水平，直角顶点朝上；左端对应 ∠A（α），右端对应 ∠B（β）
    const gap = 46, s2 = Math.min((450 - 2 * gap) / (a + b + c), 200 / c), tw = (a + b + c) * s2 + 2 * gap;
    let x = 485 + (450 - tw) / 2;
    const mk = (hyp, names, from) => { const k = hyp / c, L = [x, BASE], R = [x + hyp * s2, BASE], Tp = [x + AD * k * s2, BASE - CD * k * s2]; x += hyp * s2 + gap; return { L, T: Tp, R, names, from }; };
    const tris = [mk(b, ["A", "D", "C"], ["A", "D", "C"]), mk(a, ["C", "D", "B"], ["C", "D", "B"]), mk(c, ["A", "C", "B"], ["A", "C", "B"])];
    return { a, b, c, AD, BD, CD, A, B, C, D, tris, alpha: geo.deg(Math.atan2(a, b)) };
  }
  const arcR = d => d < 30 ? 40 : d < 50 ? 30 : 24;

  /* 一行算式：parts 是字符串或 [分子, 分母]，在 cx 居中，y 是分数线的位置 */
  function eqn(g, cx, y, parts, o = {}){
    const size = o.size || 22, gg = S(g, "g", { opacity: o.opacity }), inner = S(gg, "g", {}); let x = 0;
    parts.forEach((p, i) => {
      if (i) x += 8;
      if (Array.isArray(p)){ const fg = S(inner, "g", {}); const w = fracT(fg, 0, y, p[0], p[1], { size, fill: o.fill, weight: o.weight, halo: false }); fg.setAttribute("transform", `translate(${(x + w / 2).toFixed(1)},0)`); x += w; }
      else { const t = T(inner, x, y + size * 0.35, p, { size, fill: o.fill, weight: o.weight, halo: false }); let w = size * 0.55 * p.length; try { w = t.getComputedTextLength(); } catch (e) {} x += w; }
    });
    inner.setAttribute("transform", `translate(${(cx - x / 2).toFixed(1)},0)`);
  }
  /* 数值检验的两行 */
  function checkRows(d){
    const sq = (n, v) => exact(v) ? `\`${n}\`^{2} = ${fm(v)}^{2} = ${fm(v * v)}` : `\`${n}\`^{2} ${eqs(v * v)} ${fm(v * v)}`;
    const pr = (n1, v1, n2, v2) => exact(v1) && exact(v2) ? `\`${n1}\`·\`${n2}\` = ${fm(v1)} × ${fm(v2)} = ${fm(v1 * v2)}` : `\`${n1}\`·\`${n2}\` ${eqs(v1 * v2)} ${fm(v1 * v2)}`;
    return [[sq("CD", d.CD), pr("AD", d.AD, "BD", d.BD)], [sq("AC", d.b), pr("AD", d.AD, "AB", d.c)], [sq("BC", d.a), pr("BD", d.BD, "AB", d.c)]];
  }

  return {
    id: "math-sim-altitude", subject: "数学", module: "相似", title: "直角三角形斜边上的高",
    desc: "给出直角三角形的两条直角边，作斜边上的高，标出相等的角，把分成的三个直角三角形抽出来摆成同一方向，得到两两相似和 CD² = AD·BD、AC² = AD·AB、BC² = BD·AB，并用数值验证。母子型相似题用它。",
    kps: ["相似三角形的判定（两角分别相等）", "母子型相似（直角三角形斜边上的高）", "同角的余角相等", "CD² = AD·BD、AC² = AD·AB 的推导与应用"],
    params: [
      { key: "a", label: "直角边 BC", min: 1, max: 12, step: 0.5 },
      { key: "b", label: "直角边 AC", min: 1, max: 12, step: 0.5 } ],
    presets: [
      { name: "AC = 4，BC = 3", p: { a: 3, b: 4 } },
      { name: "等腰直角三角形", p: { a: 3, b: 3 } },
      { name: "AC = 12，BC = 5", p: { a: 5, b: 12 } },
      { name: "斜边不是整数", p: { a: 2, b: 3 } },
      { name: "AC = 6，BC = 8", p: { a: 8, b: 6 } },
      { name: "填错的例子（两直角边相差太大）", p: { a: 1, b: 6 }, bad: true } ],
    validate(P){
      const r = Math.max(P.a, P.b) / Math.min(P.a, P.b);
      return r > 3 ? `两条直角边 ${num(P.a)} 和 ${num(P.b)} 相差 ${num(r)} 倍，垂足 D 离顶点太近，小三角形画不清楚。请让较长的直角边不超过较短的 3 倍。` : null;
    },
    stepNames: ["直角三角形", "斜边上的高", "相等的角", "三个三角形相似", "比例式", "乘积式与验证"],
    caption(P, s){
      const d = build(P), i = x => `<i>${x}</i>`, F = JY.fracH;
      switch (s){
        case 0: return `Rt△${i("ABC")} 中，∠${i("ACB")} = 90°，直角边 ${i("AC")} = ${fm(d.b)}，${i("BC")} = ${fm(d.a)}，斜边 ${i("AB")} ${eqs(d.c)} ${fm(d.c)}。`;
        case 1: return `作斜边上的高 ${i("CD")}，${i("CD")} ${eqs(d.CD)} ${fm(d.CD)}，垂足 ${i("D")} 把斜边分成 ${i("AD")} ${eqs(d.AD)} ${fm(d.AD)} 和 ${i("BD")} ${eqs(d.BD)} ${fm(d.BD)}。`;
        case 2: return `∠${i("A")} 和 ∠${i("BCD")} 都是 ∠${i("ACD")} 的余角，<b>同角的余角相等</b>，所以 ∠${i("A")} = ∠${i("BCD")}；同理 ∠${i("B")} = ∠${i("ACD")}。`;
        case 3: return `三个直角三角形各有一个锐角对应相等，所以<b>两两相似</b>。把它们摆成同一方向，对应顶点一目了然。`;
        case 4: return `相似三角形对应边成比例：${F(i("AD"), i("CD"))} = ${F(i("CD"), i("BD"))}，${F(i("AD"), i("AC"))} = ${F(i("AC"), i("AB"))}，${F(i("BD"), i("BC"))} = ${F(i("BC"), i("AB"))}。`;
        default: return `化成乘积式：<b>${i("CD")}<sup>2</sup> = ${i("AD")}·${i("BD")}，${i("AC")}<sup>2</sup> = ${i("AD")}·${i("AB")}，${i("BC")}<sup>2</sup> = ${i("BD")}·${i("AB")}</b>。代入数值，两边相等。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), { A, B, C, D } = d, pt = { A, B, C, D }, nm = n => "`" + n + "`";
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "直角三角形斜边上的高", { size: 27, fill: "main", weight: 600, halo: false });
      const al = d.alpha, be = 90 - al;

      // 第 3 步：相等的角（先画，压在边下面）
      if (a2 > 0){
        const p1 = sub(a2, 0, 0.5), p2 = sub(a2, 0.4, 0.9);
        angleMark(g, B, A, C, { r: arcR(al), color: "main", fill: "mainS", progress: p1 });
        angleMark(g, D, C, B, { r: arcR(al) + 4, color: "main", fill: "mainS", progress: p1 });
        angleMark(g, C, B, A, { r: arcR(be), color: "ok", fill: "okS", progress: p2, double: true });
        angleMark(g, A, C, D, { r: arcR(be) + 4, color: "ok", fill: "okS", progress: p2, double: true });
      }
      // 第 1 步：Rt△ABC
      seg(g, A, B, { progress: ease(sub(a0, 0, 0.35)) });
      seg(g, B, C, { progress: ease(sub(a0, 0.3, 0.6)) });
      seg(g, C, A, { progress: ease(sub(a0, 0.55, 0.85)) });
      const op0 = sub(a0, 0.6, 1), G = geo.centroid([A, B, C]);
      rightAngle(g, A, C, B, { opacity: op0 });
      labelPt(g, A, nm("A"), { dir: [-1, 0.5], dist: 18, opacity: op0 });
      labelPt(g, B, nm("B"), { dir: [1, 0.5], dist: 18, opacity: op0 });
      labelPt(g, C, nm("C"), { dir: [0, -1], dist: 18, opacity: op0 });
      labelSeg(g, A, C, fm(d.b), { side: 1, dist: 16, opacity: op0, fill: "ink" });
      labelSeg(g, C, B, fm(d.a), { side: 1, dist: 16, opacity: op0, fill: "ink" });
      // 斜边长：第 2 步后换成 AD、BD
      const rowY = BASE + 48;
      T(g, (A[0] + B[0]) / 2, rowY, fm(d.c), { size: 18, anchor: "middle", opacity: op0 * (1 - sub(a1, 0.5, 0.9)) });
      // 第 2 步：高 CD
      if (a1 > 0){
        seg(g, C, D, { color: "key", width: 2.8, progress: ease(sub(a1, 0, 0.5)) });
        const o1 = sub(a1, 0.5, 0.9);
        rightAngle(g, B, D, C, { opacity: o1, color: "key" });
        labelPt(g, D, nm("D"), { dir: [0, 1], dist: 20, opacity: o1 });
        // CD 的长写在离 B 远的一侧还是近的一侧：哪边地方大写哪边
        const right = d.BD >= d.AD, cdy = (C[1] + D[1]) / 2 + 6;
        T(g, D[0] + (right ? 8 : -8), cdy, fm(d.CD), { size: 18, anchor: right ? "start" : "end", fill: "key", opacity: o1 });
        // AD、BD 的长
        const wAD = D[0] - A[0], wBD = B[0] - D[0], tw = 44;
        T(g, wAD > tw + 16 ? (A[0] + D[0]) / 2 : D[0] - 12, rowY, fm(d.AD), { size: 18, anchor: wAD > tw + 16 ? "middle" : "end", opacity: o1 });
        T(g, wBD > tw + 16 ? (D[0] + B[0]) / 2 : D[0] + 12, rowY, fm(d.BD), { size: 18, anchor: wBD > tw + 16 ? "middle" : "start", opacity: o1 });
        S(g, "line", { x1: D[0], y1: rowY - 18, x2: D[0], y2: rowY + 4, stroke: "aux", "stroke-width": 1.6, opacity: o1 });
      }
      [A, B, C].forEach(p => dot(g, p, { r: 4, opacity: a0 }));
      if (a1 > 0) dot(g, D, { r: 4, opacity: sub(a1, 0.4, 0.7) });
      void G;

      // 第 3 步文字：角相等
      if (a2 > 0) T(g, 705, 104, "∠`A` = ∠`BCD`，∠`B` = ∠`ACD`", { size: 21, anchor: "middle", opacity: sub(a2, 0.6, 1) });

      // 第 4 步：三个三角形抽出来
      if (a3 > 0){
        const t = ease(sub(a3, 0, 0.7)), lo = sub(a3, 0.65, 1);
        d.tris.forEach((tr, j) => {
          const tt = clamp(t * 1.25 - j * 0.12, 0, 1), from = tr.from.map(n => pt[n]), to = [tr.L, tr.T, tr.R], cur = from.map((f, i) => geo.lerp(f, to[i], ease(tt)));
          poly(g, cur, { fill: "soft", stroke: "ink", width: 2.4 });
          if (lo > 0){
            angleMark(g, tr.R, tr.L, tr.T, { r: Math.min(arcR(al), 0.45 * geo.dist(tr.L, tr.T)), color: "main", fill: "mainS", opacity: lo });
            angleMark(g, tr.L, tr.R, tr.T, { r: Math.min(arcR(be), 0.45 * geo.dist(tr.R, tr.T)), color: "ok", fill: "okS", double: true, opacity: lo });
            rightAngle(g, tr.L, tr.T, tr.R, { size: Math.min(11, 0.3 * geo.dist(tr.L, tr.T), 0.3 * geo.dist(tr.R, tr.T)), opacity: lo });
            labelPt(g, tr.L, nm(tr.names[0]), { dir: [-0.6, 1], dist: 18, opacity: lo });
            labelPt(g, tr.T, nm(tr.names[1]), { dir: [0, -1], dist: 16, opacity: lo });
            labelPt(g, tr.R, nm(tr.names[2]), { dir: [0.6, 1], dist: 18, opacity: lo });
          }
        });
        T(g, 705, 142, "Rt△`ACB` ∽ Rt△`ADC` ∽ Rt△`CDB`", { size: 22, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a3, 0.7, 1) });
      }

      // 第 5、6 步：三组比例式与乘积式
      const cols = [
        { x: 165, h: "△`ADC` ∽ △`CDB`", f: [["`AD`", "`CD`"], "=", ["`CD`", "`BD`"]], r: "`CD`^{2} = `AD`·`BD`" },
        { x: 480, h: "△`ADC` ∽ △`ACB`", f: [["`AD`", "`AC`"], "=", ["`AC`", "`AB`"]], r: "`AC`^{2} = `AD`·`AB`" },
        { x: 795, h: "△`CDB` ∽ △`ACB`", f: [["`BD`", "`BC`"], "=", ["`BC`", "`AB`"]], r: "`BC`^{2} = `BD`·`AB`" } ];
      const rows = checkRows(d);
      cols.forEach((c, j) => {
        const o = sub(a4, j * 0.25, j * 0.25 + 0.5);
        if (o > 0){
          T(g, c.x, 398, c.h, { size: 17, anchor: "middle", fill: "aux", opacity: o });
          eqn(g, c.x, 438, c.f, { size: 22, fill: "main", opacity: o });
        }
        const o2 = sub(a5, j * 0.2, j * 0.2 + 0.45), o3 = sub(a5, 0.6, 1);
        if (o2 > 0) T(g, c.x, 500, c.r, { size: 23, anchor: "middle", fill: "key", weight: 600, opacity: o2 });
        if (o3 > 0){ T(g, c.x, 530, rows[j][0], { size: 17, anchor: "middle", fill: "ok", opacity: o3 }); T(g, c.x, 556, rows[j][1], { size: 17, anchor: "middle", fill: "ok", opacity: o3 }); }
      });
      if (s === 5) pulse(g, D, sub(a5, 0, 0.6), "key", 8);
    }
  };
})());
