/* 平行四边形的存在性：坐标系里已知三点 A、B、C，按哪条线段是对角线分三类，用“对角线中点重合”求第四个顶点 D */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, geo, seg, dot, poly, pulse, tick, freeDir, card } = JY;
  const BOX = [44, 74, 584, 568], BW = BOX[2] - BOX[0], BH = BOX[3] - BOX[1];
  const CX = 612, CW = 324, CY = 66;
  const NAMES = ["A", "B", "C"];
  /* 三类：对角线 (p, q)，剩下的点 r，D = p + q − r，平行四边形顶点依次 p, r, q, D */
  const CATS = [
    { p: 0, q: 1, r: 2, color: "main", fill: "mainS" },
    { p: 0, q: 2, r: 1, color: "ok", fill: "okS" },
    { p: 1, q: 2, r: 0, color: "alt", fill: "altS" } ];
  const par = v => v < 0 ? `(${num(v)})` : num(v);

  function build(P){
    const M = [[P.ax, P.ay], [P.bx, P.by], [P.cx, P.cy]];
    const D = CATS.map(c => [M[c.p][0] + M[c.q][0] - M[c.r][0], M[c.p][1] + M[c.q][1] - M[c.r][1]]);
    const pts = [[0, 0], ...M, ...D], xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    let x0 = Math.min(...xs) - 0.5, x1 = Math.max(...xs) + 0.5, y0 = Math.min(...ys) - 0.5, y1 = Math.max(...ys) + 0.5;
    let u = Math.min(BW / (x1 - x0), BH / (y1 - y0));
    x0 -= 34 / u; x1 += 34 / u; y0 -= 34 / u; y1 += 34 / u;
    u = Math.min(BW / (x1 - x0), BH / (y1 - y0), 56);
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const pl = JY.plane({ xmin: mx - BW / 2 / u, xmax: mx + BW / 2 / u, ymin: my - BH / 2 / u, ymax: my + BH / 2 / u, box: BOX });
    const s = M.map(pl.P), sD = D.map(pl.P), G = geo.centroid(s);
    return { M, D, pl, s, sD, G };
  }
  const ptT = p => `(${num(p[0])}, ${num(p[1])})`;
  const ptH = p => `(${num(p[0])}, ${num(p[1])})`;

  return {
    id: "math-exist-parallelogram", subject: "数学", module: "几何模型", title: "平行四边形的存在性",
    desc: "坐标系里已知三点 A、B、C，求点 D 使以 A、B、C、D 为顶点的四边形是平行四边形：按 AB、AC、BC 分别为对角线分三类，用对角线中点重合（中点坐标公式）求出三个 D，并说明原三角形是三个 D 连成的大三角形的中点三角形。",
    kps: ["平行四边形的存在性问题", "平行四边形的对角线互相平分", "中点坐标公式", "三角形的中位线（中点三角形）", "分类讨论"],
    params: [
      { key: "ax", label: "点 A 的横坐标", min: -4, max: 4, step: 1 },
      { key: "ay", label: "点 A 的纵坐标", min: -4, max: 4, step: 1 },
      { key: "bx", label: "点 B 的横坐标", min: -4, max: 4, step: 1 },
      { key: "by", label: "点 B 的纵坐标", min: -4, max: 4, step: 1 },
      { key: "cx", label: "点 C 的横坐标", min: -4, max: 4, step: 1 },
      { key: "cy", label: "点 C 的纵坐标", min: -4, max: 4, step: 1 } ],
    presets: [
      { name: "一般位置的三点", p: { ax: 0, ay: 0, bx: 4, by: 1, cx: 1, cy: 3 } },
      { name: "三点在坐标轴上", p: { ax: -1, ay: 0, bx: 3, by: 0, cx: 0, cy: 3 } },
      { name: "直角三角形（有一个是矩形）", p: { ax: 0, ay: 0, bx: 3, by: 0, cx: 0, cy: 2 } },
      { name: "钝角三角形", p: { ax: -3, ay: -1, bx: 2, by: -2, cx: -2, cy: 1 } },
      { name: "填错的例子（三点共线）", p: { ax: 0, ay: 0, bx: 1, by: 1, cx: 3, cy: 3 }, bad: true } ],
    validate(P){
      const A = [P.ax, P.ay], B = [P.bx, P.by], C = [P.cx, P.cy];
      if (geo.dist(A, B) < 1e-9 || geo.dist(A, C) < 1e-9 || geo.dist(B, C) < 1e-9) return "A、B、C 中有两点重合，构不成平行四边形。请给三个不同的点。";
      if (Math.abs(geo.cross(geo.sub(B, A), geo.sub(C, A))) < 1e-9) return `A、B、C 三点在同一条直线上，以它们为顶点构不成平行四边形。请换一个点，让三点不共线。`;
      return null;
    },
    stepNames: ["三个定点", "AB 为对角线", "AC 为对角线", "BC 为对角线", "中点三角形", "方法小结"],
    caption(P, s){
      const { M, D } = build(P), n = i => `<i>${NAMES[i]}</i>`;
      if (s === 0) return `已知 ${n(0)}${ptH(M[0])}、${n(1)}${ptH(M[1])}、${n(2)}${ptH(M[2])}，求点 <i>D</i>，使以 ${n(0)}、${n(1)}、${n(2)}、<i>D</i> 为顶点的四边形是平行四边形。按哪条线段是对角线分三类。`;
      if (s <= 3){ const i = s - 1, c = CATS[i], p = M[c.p], q = M[c.q], r = M[c.r];
        return `${"①②③"[i]} <i>${NAMES[c.p]}${NAMES[c.q]}</i> 为对角线：它与 ${n(c.r)}<i>D</i><sub>${i + 1}</sub> 的中点重合，<i>x</i> = ${num(p[0])} + ${par(q[0])} − ${par(r[0])} = ${num(D[i][0])}，<i>y</i> = ${num(p[1])} + ${par(q[1])} − ${par(r[1])} = ${num(D[i][1])}，得 <b><i>D</i><sub>${i + 1}</sub>${ptH(D[i])}</b>。`; }
      if (s === 4) return `把三个点连成 △<i>D</i><sub>1</sub><i>D</i><sub>2</sub><i>D</i><sub>3</sub>，${n(0)}、${n(1)}、${n(2)} 恰好是它三边的<b>中点</b>，△<i>ABC</i> 是它的中点三角形。`;
      return `<b>符合条件的点 <i>D</i> 共有 3 个</b>。方法：按对角线分三类，对角线中点重合，即两条对角线端点的横坐标之和相等、纵坐标之和相等。`;
    },
    draw(g, P, s, k){
      const { M, D, pl, s: V, sD, G } = build(P);
      const a0 = vis(s, k, 0), a = [1, 2, 3].map(i => vis(s, k, i)), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "平行四边形的存在性", { size: 27, fill: "main", weight: 600, halo: false });
      pl.grid(g, { opacity: a0 });
      pl.axes(g, { opacity: a0, progress: a0 });

      // 填充（垫在最下面）
      if (a4 > 0) poly(g, sD, { fill: "keyS", stroke: "none", fillOpacity: 0.45 * sub(a4, 0, 0.4) });
      CATS.forEach((c, i) => { const ai = a[i]; if (ai <= 0) return;
        const own = s === i + 1 ? sub(ai, 0.5, 0.9) : Math.max(0, 1 - vis(s, k, i + 2) * 1.5);
        if (own > 0) poly(g, [V[c.p], V[c.r], V[c.q], sD[i]], { fill: c.fill, stroke: "none", fillOpacity: 0.55 * own }); });

      // 原三角形
      const t0 = sub(a0, 0.3, 0.9);
      seg(g, V[0], V[1], { progress: ease(sub(t0, 0, 0.4)) });
      seg(g, V[1], V[2], { progress: ease(sub(t0, 0.3, 0.7)) });
      seg(g, V[2], V[0], { progress: ease(sub(t0, 0.6, 1)) });

      // 三类
      CATS.forEach((c, i) => {
        const ai = a[i]; if (ai <= 0) return;
        const p = V[c.p], q = V[c.q], r = V[c.r], d = sD[i], m = geo.mid(p, q);
        const fade = s === i + 1 ? 1 : Math.max(0, 1 - vis(s, k, i + 2) * 1.5);   // 对角线、等长记号只在这一步显示
        if (fade > 0){
          dot(g, m, { r: 4, color: c.color, opacity: sub(ai, 0, 0.2) * fade });
          seg(g, r, d, { color: c.color, width: 2.2, dash: "8 6", progress: ease(sub(ai, 0.1, 0.5)), opacity: fade });
          const to = sub(ai, 0.4, 0.6) * fade;
          if (to > 0 && geo.dist(p, q) > 40){ tick(g, p, m, 1, { color: c.color, opacity: to }); tick(g, m, q, 1, { color: c.color, opacity: to }); }
          if (to > 0 && geo.dist(r, d) > 40){ tick(g, r, m, 2, { color: c.color, opacity: to }); tick(g, m, d, 2, { color: c.color, opacity: to }); }
        }
        seg(g, q, d, { color: c.color, width: 2.8, progress: ease(sub(ai, 0.5, 0.8)) });
        seg(g, d, p, { color: c.color, width: 2.8, progress: ease(sub(ai, 0.6, 0.9)) });
      });

      // 中点三角形：六段半边的等长记号
      if (a4 > 0){
        const o = sub(a4, 0.3, 0.7);
        [[0, 1], [0, 2], [1, 2]].forEach(([i, j], n) => {     // A 是 D1D2 的中点，B 是 D1D3 的中点，C 是 D2D3 的中点
          tick(g, sD[i], V[n], n + 1, { color: "key", opacity: o }); tick(g, V[n], sD[j], n + 1, { color: "key", opacity: o }); });
        if (s === 4) V.forEach((p, i) => pulse(g, p, sub(a4, 0.5 + i * 0.12, 0.86 + i * 0.05), "key", 6));
      }

      // 点和名字
      const adj = [[1, 2, sD[0], sD[1]], [0, 2, sD[0], sD[2]], [0, 1, sD[1], sD[2]]];
      const onAxis = p => { const e = []; if (Math.abs(p[1] - pl.sy(0)) < 3) e.push([p[0] + 60, p[1]], [p[0] - 60, p[1]]); if (Math.abs(p[0] - pl.sx(0)) < 3) e.push([p[0], p[1] + 60], [p[0], p[1] - 60]); return e; };
      V.forEach((p, i) => {
        const dir = freeDir(p, [V[adj[i][0]], V[adj[i][1]], adj[i][2], adj[i][3], ...onAxis(p)]);
        T(g, p[0] + dir[0] * 21, p[1] + dir[1] * 21 + 7, "`" + NAMES[i] + "`", { size: 21, anchor: "middle", opacity: sub(a0, 0.1, 0.5) });
        dot(g, p, { r: 5, opacity: sub(a0, 0, 0.3) });
      });
      sD.forEach((d, i) => { const ai = a[i]; if (ai <= 0) return; const c = CATS[i], t = sub(ai, 0.75, 1);
        const dir = freeDir(d, [V[c.p], V[c.q], V[c.r], ...onAxis(d)]);
        dot(g, d, { r: 6 * easeOut(t), color: c.color });
        T(g, d[0] + dir[0] * 23, d[1] + dir[1] * 23 + 7, "`D`_{" + (i + 1) + "}", { size: 21, anchor: "middle", fill: c.color, weight: 600, opacity: t });
        if (s === i + 1) pulse(g, d, sub(ai, 0.8, 1), c.color, 7); });

      // 右侧卡片
      const rows = [];
      rows.push({ h: 30, op: a0, f: (y, op) => T(g, CX + 16, y, `\`A\`${ptT(M[0])}，\`B\`${ptT(M[1])}`, { size: 19, opacity: op }) });
      rows.push({ h: 34, op: a0, f: (y, op) => T(g, CX + 16, y, `\`C\`${ptT(M[2])}，求第四个顶点 \`D\``, { size: 19, opacity: op }) });
      CATS.forEach((c, i) => {
        rows.push({ h: 30, gap: 6, op: sub(a[i], 0, 0.4), f: (y, op) => T(g, CX + 16, y, `${"①②③"[i]} 以 \`${NAMES[c.p]}${NAMES[c.q]}\` 为对角线`, { size: 18, fill: c.color, weight: 600, opacity: op }) });
        rows.push({ h: 30, op: sub(a[i], 0.7, 1), f: (y, op) => T(g, CX + 40, y, `\`D\`_{${i + 1}}${ptT(D[i])}`, { size: 19, fill: c.color, weight: 600, opacity: op }) });
      });
      rows.push({ h: 32, gap: 8, op: a4, f: (y, op) => T(g, CX + 16, y, "`A`、`B`、`C` 是 △`D`_{1}`D`_{2}`D`_{3} 三边中点", { size: 18, fill: "key", opacity: op }) });
      rows.push({ h: 30, gap: 6, op: a5, f: (y, op) => T(g, CX + 16, y, "对角线中点重合，如 `AB` 为对角线：", { size: 18, opacity: op }) });
      rows.push({ h: 30, op: a5, f: (y, op) => T(g, CX + 40, y, "`x`_{A} + `x`_{B} = `x`_{C} + `x`_{D}", { size: 20, fill: "key", weight: 600, opacity: op }) });
      rows.push({ h: 30, op: a5, f: (y, op) => T(g, CX + 40, y, "`y`_{A} + `y`_{B} = `y`_{C} + `y`_{D}", { size: 20, fill: "key", weight: 600, opacity: op }) });
      const H = rows.reduce((t, r) => t + r.h + (r.gap || 0), 0) + 16;
      card(g, CX, CY, CW, H, { opacity: a0 });
      let y = CY + 8;
      rows.forEach(r => { y += r.gap || 0; if (r.op > 0) r.f(y + 22, r.op); y += r.h; });
    }
  };
})());
