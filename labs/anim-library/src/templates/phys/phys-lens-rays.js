/* 透镜的三条特殊光线（凸透镜 / 凹透镜） */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, lerp, geo, seg, dot, pulse, num } = JY;
  const XL = 480, AX = 262, PX = 30, H1 = 95, H3 = 72, LH = 132;   // 透镜位置、主光轴、每厘米像素、光线①③的高度、透镜半高
  const BOX = [30, 70, 930, 446];
  /* 从 p 沿 d 方向走到出框 */
  function exit(p, d){ let t = Infinity;
    if (d[0] > 1e-9) t = Math.min(t, (BOX[2] - p[0]) / d[0]); if (d[0] < -1e-9) t = Math.min(t, (BOX[0] - p[0]) / d[0]);
    if (d[1] > 1e-9) t = Math.min(t, (BOX[3] - p[1]) / d[1]); if (d[1] < -1e-9) t = Math.min(t, (BOX[1] - p[1]) / d[1]);
    return [p[0] + d[0] * t, p[1] + d[1] * t]; }
  const dir = (a, b) => geo.unit(geo.sub(b, a));
  function build(P){
    const fp = P.f * PX, cv = P.lens === "convex", O = [XL, AX], F1 = [XL - fp, AX], F2 = [XL + fp, AX];
    const A1 = [XL, AX - H1], A3 = [XL, AX + H3], d2 = geo.unit([1, 0.33]);
    const r2 = { pts: [exit(O, [-d2[0], -d2[1]]), O, exit(O, d2)] };
    let r1, r3;
    if (cv){
      r1 = { pts: [[BOX[0], AX - H1], A1, exit(A1, dir(A1, F2))] };
      r3 = { pts: [exit(F1, dir(A3, F1)), A3, [BOX[2], AX + H3]] };
    } else {
      r1 = { pts: [[BOX[0], AX - H1], A1, exit(A1, dir(F1, A1))], ext: [F1, A1] };
      r3 = { pts: [exit(A3, dir(F2, A3)), A3, [BOX[2], AX + H3]], ext: [A3, F2] };
    }
    return { fp, cv, O, F1, F2, r1, r2, r3 };
  }
  /* 画一条折线光线：progress 控制画出多少，每段中部一个小箭头 */
  function ray(g, pts, col, t, o = {}){
    if (t <= 0) return;
    const L = []; let tot = 0; for (let i = 1; i < pts.length; i++){ const l = geo.dist(pts[i - 1], pts[i]); L.push(l); tot += l; }
    let left = tot * clamp(t, 0, 1); const gg = S(g, "g", { opacity: o.opacity });
    for (let i = 1; i < pts.length && left > 0; i++){
      const a = pts[i - 1], b = pts[i], u = Math.min(1, left / (L[i - 1] || 1)); left -= L[i - 1];
      seg(gg, a, geo.lerp(a, b, u), { color: col, width: o.width || 3 });
      if (u > 0.55 && L[i - 1] > 40){ const m = geo.lerp(a, b, 0.5), d = dir(a, b), s = 8;
        S(gg, "polygon", { points: `${m[0] + d[0] * s},${m[1] + d[1] * s} ${m[0] - d[0] * s - d[1] * s * 0.75},${m[1] - d[1] * s + d[0] * s * 0.75} ${m[0] - d[0] * s + d[1] * s * 0.75},${m[1] - d[1] * s - d[0] * s * 0.75}`, fill: col }); }
    }
  }
  function badge(g, p, n, col, op){ const gg = S(g, "g", { opacity: op });
    S(gg, "circle", { cx: p[0], cy: p[1], r: 12, fill: "bg", stroke: col, "stroke-width": 2.2 });
    T(gg, p[0], p[1] + 6, String(n), { size: 17, anchor: "middle", fill: col, weight: 600, halo: false }); }
  function lensShape(g, cv, op){
    const top = AX - LH, bot = AX + LH;
    const d = cv ? `M${XL} ${top} Q${XL + 34} ${AX} ${XL} ${bot} Q${XL - 34} ${AX} ${XL} ${top} Z`
      : `M${XL - 15} ${top} L${XL + 15} ${top} Q${XL + 2} ${AX} ${XL + 15} ${bot} L${XL - 15} ${bot} Q${XL - 2} ${AX} ${XL - 15} ${top} Z`;
    S(g, "path", { d, fill: "mainS", stroke: "ink", "stroke-width": 2.4, opacity: op, "stroke-linejoin": "round" });
  }
  const COL = ["main", "ok", "alt"];
  const RULES = {
    convex: ["平行于主光轴的光线，折射后通过焦点", "通过光心的光线，传播方向不变", "通过焦点的光线，折射后平行于主光轴"],
    concave: ["平行于主光轴的光线，折射后反向延长线过焦点", "通过光心的光线，传播方向不变", "射向另一侧焦点的光线，折射后平行于主光轴"] };

  return {
    id: "phys-lens-rays", subject: "物理", module: "透镜", title: "透镜的三条特殊光线",
    desc: "给出透镜种类（凸 / 凹）和焦距，画主光轴、光心、焦点和三条特殊光线，最后演示会聚或发散作用。讲透镜作图、透镜对光的作用时选它。",
    kps: ["凸透镜和凹透镜", "主光轴、光心、焦点和焦距", "透镜的三条特殊光线（作图）", "凸透镜的会聚作用和凹透镜的发散作用"],
    params: [
      { key: "lens", label: "透镜", values: ["convex", "concave"], names: ["凸透镜", "凹透镜"] },
      { key: "f", label: "焦距 f", min: 4, max: 10, step: 0.5, unit: "cm" } ],
    presets: [
      { name: "凸透镜", p: { lens: "convex", f: 6 } },
      { name: "凹透镜", p: { lens: "concave", f: 6 } },
      { name: "焦距短的凸透镜", p: { lens: "convex", f: 4 } },
      { name: "焦距长的凹透镜", p: { lens: "concave", f: 10 } } ],
    stepNames: ["透镜与焦点", "平行光线", "过光心", "过焦点", "对光的作用", "小结"],
    caption(P, s){
      const cv = P.lens === "convex", nm = cv ? "凸透镜" : "凹透镜", f = num(P.f);
      switch (s){
        case 0: return cv ? `凸透镜中间厚、边缘薄。过光心 <i>O</i> 的直线叫主光轴，两侧各有一个焦点 <i>F</i>，焦距 <i>f</i> = ${f} cm。`
          : `凹透镜中间薄、边缘厚。过光心 <i>O</i> 的直线叫主光轴，两侧各有一个（虚）焦点 <i>F</i>，焦距 <i>f</i> = ${f} cm。`;
        case 1: return cv ? `① 平行于主光轴的光线，经凸透镜折射后<b>通过焦点</b>。`
          : `① 平行于主光轴的光线，经凹透镜折射后发散，它的<b>反向延长线通过焦点</b>（画成虚线）。`;
        case 2: return `② 通过光心 <i>O</i> 的光线，经${nm}后<b>传播方向不变</b>。`;
        case 3: return cv ? `③ 通过焦点的光线，经凸透镜折射后<b>平行于主光轴</b>射出。`
          : `③ 射向另一侧焦点的光线，经凹透镜折射后<b>平行于主光轴</b>射出。`;
        case 4: return cv ? `一束平行光经凸透镜后会聚于焦点：凸透镜对光有<b>会聚作用</b>。`
          : `一束平行光经凹透镜后发散开，反向延长线交于焦点：凹透镜对光有<b>发散作用</b>。`;
        default: return `三条特殊光线是画透镜光路图的依据。反向延长线不是真实的光线，要画成虚线。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { cv, O, F1, F2 } = b, rs = [b.r1, b.r2, b.r3];
      const a0 = vis(s, k, 0), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, cv ? "凸透镜的三条特殊光线" : "凹透镜的三条特殊光线", { size: 27, fill: "main", weight: 600, halo: false });
      // 主光轴、透镜、焦点
      seg(g, [BOX[0], AX], [BOX[2], AX], { color: "ink", width: 1.8, progress: ease(sub(a0, 0, 0.4)) });
      T(g, BOX[2] - 2, AX - 12, "主光轴", { size: 17, anchor: "end", fill: "aux", opacity: sub(a0, 0.3, 0.6) });
      lensShape(g, cv, sub(a0, 0.2, 0.5));
      T(g, XL, AX - LH - 14, cv ? "凸透镜" : "凹透镜", { size: 19, anchor: "middle", opacity: sub(a0, 0.2, 0.5) });
      const fo = sub(a0, 0.5, 0.8);
      if (fo > 0){
        dot(g, O, { r: 4, opacity: fo }); T(g, XL - 30, AX + 27, "`O`", { size: 20, anchor: "middle", opacity: fo });
        dot(g, F1, { r: 5, color: "key", opacity: fo }); T(g, F1[0] - 14, AX + 27, "`F`", { size: 20, anchor: "middle", fill: "key", opacity: fo });
        dot(g, F2, { r: 5, color: "key", opacity: fo }); T(g, F2[0] + 14, AX - 13, "`F`", { size: 20, anchor: "middle", fill: "key", opacity: fo });
      }
      const fd = sub(a0, 0.7, 1);
      if (fd > 0){ const y = AX + H3 + 40, gg = S(g, "g", { opacity: fd });
        seg(gg, [XL, y], [F2[0], y], { color: "aux", width: 1.8 });
        [XL, F2[0]].forEach(x => seg(gg, [x, y - 7], [x, y + 7], { color: "aux", width: 1.8 }));
        T(gg, (XL + F2[0]) / 2, y + 24, "`f` = " + num(P.f) + " cm", { size: 18, anchor: "middle", fill: "aux" }); }
      // 三条特殊光线（第 5 步变淡，第 6 步恢复）
      const dim = lerp(1, 0.2, a4) + 0.8 * a5;
      // 编号牌：沿各自入射段找一个不和别的编号、焦点相撞的位置
      const placed = [], avoid = [O, F1, F2, [XL, AX - LH - 20]];
      const spots = rs.map(r => { const a = r.pts[0], c = r.pts[1], d = dir(a, c), n = [d[1], -d[0]];
        for (const t of [0.08, 0.22, 0.36, 0.5, 0.64]){ const m = geo.lerp(a, c, t), q = [m[0] + n[0] * 20, m[1] + n[1] * 20];
          if (q[0] > 44 && q[1] > 86 && placed.concat(avoid).every(o => geo.dist(o, q) > 36)){ placed.push(q); return q; } }
        const q = geo.lerp(a, c, 0.3); placed.push(q); return q; });
      rs.forEach((r, i) => {
        const ai = vis(s, k, i + 1); if (ai <= 0) return;
        ray(g, r.pts, COL[i], ease(sub(ai, 0, 0.75)), { opacity: dim });
        if (r.ext) seg(g, r.ext[0], r.ext[1], { color: "aux", width: 2.2, dash: "7 6", progress: ease(sub(ai, 0.7, 1)), opacity: dim });
        badge(g, spots[i], i + 1, COL[i], sub(ai, 0, 0.3) * dim);
        if (s === i + 1) pulse(g, i === 1 ? O : r.pts[1], sub(ai, 0.4, 1), COL[i], 6);
      });
      // 对光的作用：一束平行光
      if (a4 > 0){
        const op = 1 - a5, t = ease(sub(a4, 0, 0.8));
        [-108, -54, 54, 108].forEach(h => {
          const A = [XL, AX + h], pts = cv ? [[BOX[0], AX + h], A, exit(A, dir(A, F2))] : [[BOX[0], AX + h], A, exit(A, dir(F1, A))];
          ray(g, pts, "key", t, { opacity: op, width: 2.4 });
          if (!cv) seg(g, F1, A, { color: "aux", width: 1.8, dash: "6 6", progress: ease(sub(a4, 0.6, 1)), opacity: op });
        });
        if (s === 4) pulse(g, cv ? F2 : F1, sub(a4, 0.6, 1), "key", 8);
        T(g, 936, 38, cv ? "凸透镜对光有会聚作用" : "凹透镜对光有发散作用", { size: 24, anchor: "end", fill: "ok", weight: 600, opacity: sub(a4, 0.6, 1) });
      }
      // 小结
      if (a5 > 0){
        const rules = RULES[P.lens];
        rules.forEach((r, i) => { const y = 470 + i * 38, op = sub(a5, i * 0.2, i * 0.2 + 0.5);
          badge(g, [206, y], i + 1, COL[i], op);
          T(g, 228, y + 7, r, { size: 20, fill: COL[i], weight: 600, opacity: op }); });
      }
    }
  };
})());
