/* 平移：在坐标系里把三角形按 (dx, dy) 平移，讲方向与距离、性质和坐标规律 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, geo, seg, poly, dot, tick, pulse, card, plane, clamp, lerp, arrow } = JY;
  const BOX = [44, 72, 584, 572];                 // 坐标区
  const PX0 = 612, PX1 = 940, PY0 = 72;           // 右侧说明区
  const NM = ["A", "B", "C"];

  /* ---------- 局部小工具：文字宽度估计、线段与矩形相交、标注避让 ---------- */
  function textW(s, size){ let w = 0;
    for (const ch of String(s).replace(/`|_\{|\^\{|\}/g, "")){ const c = ch.codePointAt(0);
      w += c > 0x2e80 ? size : (ch === "′" || ch === "″") ? size * 0.32 : /[A-Za-z]/.test(ch) ? size * 0.62 : size * 0.56; }
    return w; }
  function segRect(a, b, r){ let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
    const cl = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const t = q / p; if (p < 0){ if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } return true; };
    return cl(-dx, a[0] - r[0]) && cl(dx, r[2] - a[0]) && cl(-dy, a[1] - r[1]) && cl(dy, r[3] - a[1]); }
  function makePlacer(bounds){
    const rects = [], segs = [], pts = [];
    const pen = r => { let p = 0;
      if (r[0] < bounds[0] || r[1] < bounds[1] || r[2] > bounds[2] || r[3] > bounds[3]) p += 5000;
      for (const q of rects){ const w = Math.min(r[2], q[2]) - Math.max(r[0], q[0]), h = Math.min(r[3], q[3]) - Math.max(r[1], q[1]); if (w > -5 && h > -5) p += 900 + (w + 5) * (h + 5); }
      for (const [a, b, wt] of segs) if (segRect(a, b, [r[0] - 2, r[1] - 2, r[2] + 2, r[3] + 2])) p += wt;
      for (const q of pts) if (q[0] > r[0] - 7 && q[0] < r[2] + 7 && q[1] > r[1] - 7 && q[1] < r[3] + 7) p += 700;
      return p; };
    return {
      seg(a, b, wt = 300){ segs.push([a, b, wt]); }, pt(p){ pts.push(p); }, rect(r){ rects.push(r); },
      place(p, text, size, pref, d0 = 7){
        const w = textW(text, size) + 2, h = size * 0.84, pu = geo.unit(pref || [0, -1]); let best = null;
        for (let i = 0; i < 24; i++){ const an = i * Math.PI / 12, u = [Math.cos(an), Math.sin(an)];
          const ext = Math.min(Math.abs(u[0]) > 1e-6 ? w / 2 / Math.abs(u[0]) : 1e9, Math.abs(u[1]) > 1e-6 ? h / 2 / Math.abs(u[1]) : 1e9);
          for (const extra of [0, 7, 15, 26]){ const d = d0 + extra + ext, c = [p[0] + u[0] * d, p[1] + u[1] * d], r = [c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2];
            const sc = pen(r) + (1 - geo.dot(u, pu)) * 22 + extra * 1.6; if (!best || sc < best.sc) best = { sc, c, r }; } }
        rects.push(best.r); return { x: best.c[0], y: best.c[1] + size * 0.35 }; } };
  }

  /* ---------- 计算 ---------- */
  const pt = p => `(${num(p[0])}, ${num(p[1])})`;
  const dirX = d => (d > 0 ? "向右" : "向左") + "平移 " + num(Math.abs(d)) + " 个单位";
  const dirY = d => (d > 0 ? "向上" : "向下") + "平移 " + num(Math.abs(d)) + " 个单位";
  function moveText(P){ const p = []; if (P.dx) p.push(dirX(P.dx)); if (P.dy) p.push(dirY(P.dy)); return p.join("，再"); }
  // 平移距离 √(dx² + dy²)，化成最简二次根式
  function dist(P){ const q = P.dx * P.dx + P.dy * P.dy; let o = 1, r = q;
    for (let f = 2; f * f <= r; f++) while (r % (f * f) === 0){ r /= f * f; o *= f; }
    return r === 1 ? num(o) : (o === 1 ? "" : num(o)) + "√" + r; }
  function rule(P){ const f = (v, d) => d === 0 ? v : v + (d > 0 ? " + " : " − ") + num(Math.abs(d));
    return ["(`x`, `y`)", `(${f("`x`", P.dx)}, ${f("`y`", P.dy)})`]; }
  const ruleH = P => rule(P).join(" → ").replace(/`([^`]*)`/g, "<i>$1</i>");
  // 平移方向与某条边平行时，对应点连线会落在同一直线上
  const collinear = P => { const v = [P.dx, P.dy]; return [0, 1, 2].some(i => geo.cross(geo.sub(P.pts[(i + 1) % 3], P.pts[i]), v) === 0); };

  function build(P){
    const v = [P.dx, P.dy], A = P.pts.map(p => [p[0], p[1]]), B = A.map(p => geo.add(p, v));
    const xs = [...A, ...B].map(p => p[0]).concat([0]), ys = [...A, ...B].map(p => p[1]).concat([0]);
    let x0 = Math.min(...xs) - 1.3, x1 = Math.max(...xs) + 1.3, y0 = Math.min(...ys) - 1.3, y1 = Math.max(...ys) + 1.3;
    if (x1 - x0 < 8){ const m = (x0 + x1) / 2; x0 = m - 4; x1 = m + 4; } if (y1 - y0 < 8){ const m = (y0 + y1) / 2; y0 = m - 4; y1 = m + 4; }
    const p0 = plane({ xmin: x0, xmax: x1, ymin: y0, ymax: y1, box: BOX }), tk = Math.max(1, JY.niceStep(p0.ux, 30));
    const pl = plane({ xmin: x0, xmax: x1, ymin: y0, ymax: y1, box: BOX, tickX: tk, tickY: tk });
    const a = A.map(pl.P), b = B.map(pl.P), K = pl.P([A[0][0] + P.dx, A[0][1]]), legs = P.dx !== 0 && P.dy !== 0;
    const pc = makePlacer([BOX[0] + 4, BOX[1] + 4, BOX[2] - 4, BOX[3] - 4]);
    pc.seg([BOX[0], pl.sy(0)], [BOX[2], pl.sy(0)], 120); pc.seg([pl.sx(0), BOX[1]], [pl.sx(0), BOX[3]], 120);
    for (let i = 0; i < 3; i++){ const j = (i + 1) % 3; pc.seg(a[i], a[j]); pc.seg(b[i], b[j]); pc.seg(a[i], b[i], 400); pc.pt(a[i]); pc.pt(b[i]);
      [geo.mid(a[i], a[j]), geo.mid(b[i], b[j])].forEach(m => pc.rect([m[0] - 8, m[1] - 8, m[0] + 8, m[1] + 8])); }
    if (legs){ pc.seg(a[0], K, 300); pc.seg(K, b[0], 300); }
    // 先放“向右 3”这类标注（位置受限），再放顶点名字
    const legLab = [];
    if (legs){
      legLab.push(pc.place(geo.mid(a[0], K), (P.dx > 0 ? "向右 " : "向左 ") + num(Math.abs(P.dx)), 18, [0, P.dy > 0 ? 1 : -1], 5));
      legLab.push(pc.place(geo.mid(K, b[0]), (P.dy > 0 ? "向上 " : "向下 ") + num(Math.abs(P.dy)), 18, [P.dx > 0 ? 1 : -1, 0], 5));
    } else {
      const u = geo.unit(geo.sub(b[0], a[0]));
      legLab.push(pc.place(geo.mid(a[0], b[0]), P.dx ? (P.dx > 0 ? "向右 " : "向左 ") + num(Math.abs(P.dx)) : (P.dy > 0 ? "向上 " : "向下 ") + num(Math.abs(P.dy)), 18, [u[1], -u[0]], 5));
    }
    const ga = geo.centroid(a), gb = geo.centroid(b);
    const labA = a.map((p, i) => pc.place(p, "`" + NM[i] + "`", 20, geo.sub(p, ga)));
    const labB = b.map((p, i) => pc.place(p, "`" + NM[i] + "`′", 20, geo.sub(p, gb)));
    return { A, B, pl, a, b, K, legs, legLab, labA, labB };
  }

  const ok3 = v => Array.isArray(v) && v.length === 3 && v.every(p => Array.isArray(p) && p.length === 2 && p.every(x => typeof x === "number" && isFinite(x)));

  return {
    id: "math-trans-translation", subject: "数学", module: "图形变换", title: "平移",
    desc: "在平面直角坐标系中，把三角形按给定的左右、上下距离平移：画出平移方向和距离、各顶点的移动、平移后的图形，再讲平移的性质和坐标规律 (x + a, y + b)。作平移图形、求平移后点的坐标时选它。",
    kps: ["平移的概念（方向和距离）", "平移的性质", "画平移后的图形", "用坐标表示平移（点的坐标变化规律）"],
    params: [
      { key: "pts", label: "三角形顶点", type: "json", desc: "三角形 ABC 三个顶点的坐标，数组 [[x,y],[x,y],[x,y]]，依次是 A、B、C；坐标取整数，范围 −8 ~ 8，三点不共线。如 [[-4,-1],[-1,-2],[-2,1]]" },
      { key: "dx", label: "dx（向右为正、向左为负）", min: -8, max: 8, step: 1 },
      { key: "dy", label: "dy（向上为正、向下为负）", min: -8, max: 8, step: 1 } ],
    presets: [
      { name: "向右 5、向上 3", p: { pts: [[-4, -2], [-1, -3], [-2, 0]], dx: 5, dy: 3 } },
      { name: "只向右平移", p: { pts: [[-5, 1], [-2, 1], [-4, 4]], dx: 6, dy: 0 } },
      { name: "只向下平移", p: { pts: [[1, 2], [4, 3], [2, 5]], dx: 0, dy: -6 } },
      { name: "向左 4、向下 3", p: { pts: [[1, 1], [4, 2], [3, 4]], dx: -4, dy: -3 } },
      { name: "平移方向与一边平行", p: { pts: [[-4, -2], [-2, 0], [-1, -3]], dx: 3, dy: 3 } },
      { name: "填错的例子（没有平移）", p: { pts: [[1, 1], [4, 2], [3, 4]], dx: 0, dy: 0 }, bad: true } ],
    validate(P){
      if (!ok3(P.pts)) return "pts 必须是三个顶点的坐标，写成 [[x,y],[x,y],[x,y]]，如 [[-4,-1],[-1,-2],[-2,1]]。";
      if (P.pts.some(p => p.some(x => !Number.isInteger(x)))) return "顶点坐标请取整数，如 [[-4,-1],[-1,-2],[-2,1]]。";
      if (P.pts.some(p => p.some(x => Math.abs(x) > 8))) return "顶点坐标请在 −8 ~ 8 之间。";
      const [a, b, c] = P.pts;
      if (geo.cross(geo.sub(b, a), geo.sub(c, a)) === 0) return "三个顶点在同一条直线上（或有重合的点），围不成三角形。请换一组坐标。";
      if (P.dx === 0 && P.dy === 0) return "dx 和 dy 都是 0，图形没有移动。请至少让其中一个不为 0（向右为正，向上为正）。";
      const img = P.pts.map(p => [p[0] + P.dx, p[1] + P.dy]), far = img.find(p => p.some(x => Math.abs(x) > 10));
      if (far) return `平移后的点 ${pt(far)} 超出了 −10 ~ 10，画面放不下。请把平移距离改小，或把三角形放到另一侧。`;
      return null; },
    stepNames: ["原图形", "方向和距离", "顶点移动", "新图形", "性质", "坐标规律"],
    caption(P, s){
      const { A, B } = build(P), m = moveText(P);
      switch (s){
        case 0: return `△<i>ABC</i> 的顶点是 <i>A</i>${pt(A[0])}、<i>B</i>${pt(A[1])}、<i>C</i>${pt(A[2])}。把它${m}。`;
        case 1: return `平移由<b>方向</b>和<b>距离</b>决定。点 <i>A</i> ${m}，到达 <i>A</i>′${pt(B[0])}，箭头 <i>AA</i>′ 就表示这次平移。`;
        case 2: return `图形上每个点都沿同一方向移动同样的距离：<i>B</i>、<i>C</i> 也${m}，得到 <i>B</i>′、<i>C</i>′。`;
        case 3: return `顺次连接 <i>A</i>′、<i>B</i>′、<i>C</i>′，得到平移后的 △<i>A</i>′<i>B</i>′<i>C</i>′。平移不改变图形的形状和大小。`;
        case 4: return collinear(P) ? `<b>对应点所连的线段平行（或在同一直线上）且相等</b>，对应线段平行（或在同一直线上）且相等。`
          : `<b>对应点所连的线段平行且相等</b>：<i>AA</i>′ ∥ <i>BB</i>′ ∥ <i>CC</i>′；对应线段平行且相等，对应角相等。`;
        default: { const w = [];
          if (P.dx) w.push(`${P.dx > 0 ? "向右" : "向左"}平移 ${num(Math.abs(P.dx))}，横坐标${P.dx > 0 ? "加" : "减"} ${num(Math.abs(P.dx))}`);
          if (P.dy) w.push(`${P.dy > 0 ? "向上" : "向下"}平移 ${num(Math.abs(P.dy))}，纵坐标${P.dy > 0 ? "加" : "减"} ${num(Math.abs(P.dy))}`);
          if (!P.dx) w.push("横坐标不变"); if (!P.dy) w.push("纵坐标不变");
          return w.join("；") + `：<b>${ruleH(P)}</b>。`; }
      }
    },
    draw(g, P, s, k){
      const R = build(P), { pl, a, b, K } = R, v = geo.sub(b[0], a[0]);
      T(g, 24, 38, "平移：把 △`ABC` " + moveText(P).replace("，再", "、"), { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      pl.grid(g, { opacity: sub(a0, 0, 0.3) });
      pl.axes(g, { opacity: sub(a0, 0, 0.3), progress: sub(a0, 0, 0.4) });
      if (a3 > 0) poly(g, b, { stroke: "none", fill: "altS", fillOpacity: 0.55 * a3 });
      if (a0 > 0) poly(g, a, { stroke: "none", fill: "mainS", fillOpacity: 0.55 * sub(a0, 0.5, 0.8) });
      // 第 2 步：方向和距离——分解成水平、竖直两段（灰色虚线），再画箭头 AA′
      if (a1 > 0){
        if (R.legs){
          seg(g, a[0], K, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0, 0.35)) });
          seg(g, K, b[0], { color: "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0.3, 0.6)) });
          T(g, R.legLab[0].x, R.legLab[0].y, (P.dx > 0 ? "向右 " : "向左 ") + num(Math.abs(P.dx)), { size: 18, anchor: "middle", fill: "aux", opacity: sub(a1, 0.2, 0.4) });
          T(g, R.legLab[1].x, R.legLab[1].y, (P.dy > 0 ? "向上 " : "向下 ") + num(Math.abs(P.dy)), { size: 18, anchor: "middle", fill: "aux", opacity: sub(a1, 0.5, 0.7) });
        } else T(g, R.legLab[0].x, R.legLab[0].y, P.dx ? (P.dx > 0 ? "向右 " : "向左 ") + num(Math.abs(P.dx)) : (P.dy > 0 ? "向上 " : "向下 ") + num(Math.abs(P.dy)), { size: 18, anchor: "middle", fill: "key", opacity: sub(a1, 0.6, 0.9) });
        const t = ease(sub(a1, R.legs ? 0.6 : 0, 1));
        if (t > 0) arrow(g, a[0][0], a[0][1], a[0][0] + v[0] * t, a[0][1] + v[1] * t, "key", 3, { head: 13 });
      }
      // 第 3 步：每个顶点沿同一方向移动同样距离（虚线三角形跟着滑过去）
      if (a2 > 0){
        const t = ease(sub(a2, 0, 0.8));
        [1, 2].forEach(i => { if (t > 0) arrow(g, a[i][0], a[i][1], a[i][0] + v[0] * t, a[i][1] + v[1] * t, "key", 3, { head: 13 }); });
        if (s === 2 && a2 < 1) poly(g, a.map(p => geo.add(p, geo.mul(v, t))), { stroke: "alt", width: 2.2, dash: "7 6", opacity: 0.8 });
      }
      // 原三角形
      if (a0 > 0){
        seg(g, a[0], a[1], { color: "main", progress: ease(sub(a0, 0.15, 0.45)) });
        seg(g, a[1], a[2], { color: "main", progress: ease(sub(a0, 0.3, 0.6)) });
        seg(g, a[2], a[0], { color: "main", progress: ease(sub(a0, 0.45, 0.75)) });
      }
      // 第 4 步：新图形
      if (a3 > 0) [0, 1, 2].forEach(i => seg(g, b[i], b[(i + 1) % 3], { color: "alt", progress: ease(sub(a3, i * 0.25, i * 0.25 + 0.5)) }));
      // 第 5 步：对应线段相等的记号
      if (a4 > 0) [0, 1, 2].forEach(i => { const j = (i + 1) % 3, o = { color: "key", opacity: sub(a4, 0.2 + i * 0.15, 0.5 + i * 0.15) };
        tick(g, a[i], a[j], i + 1, o); tick(g, b[i], b[j], i + 1, o); });
      // 点和名字
      if (a0 > 0) a.forEach((p, i) => { dot(g, p, { r: 4.5, color: "main", opacity: sub(a0, 0.2, 0.5) });
        T(g, R.labA[i].x, R.labA[i].y, "`" + NM[i] + "`", { size: 20, anchor: "middle", fill: "main", opacity: sub(a0, 0.3, 0.6) }); });
      b.forEach((p, i) => { const t = i === 0 ? sub(a1, 0.85, 1) : sub(a2, 0.75, 1); if (t <= 0) return;
        dot(g, p, { r: 5 * easeOut(t), color: "alt" }); if ((i === 0 && s === 1) || (i > 0 && s === 2)) pulse(g, p, t, "alt", 6);
        T(g, R.labB[i].x, R.labB[i].y, "`" + NM[i] + "`′", { size: 20, anchor: "middle", fill: "alt", opacity: t }); });
      // 右侧：性质与坐标
      const col = collinear(P), ru = rule(P);
      const lines = [
        { t: "性质", step: 4, fill: "key", weight: 600, size: 20 },
        { t: col ? "对应点连线平行（或共线）且相等" : "对应点的连线平行且相等", step: 4, size: 18 } ];
      if (!col) lines.push({ t: "`AA`′ ∥ `BB`′ ∥ `CC`′", step: 4, size: 19, x: PX0 + 32 });
      lines.push({ t: "`AA`′ = `BB`′ = `CC`′ = " + dist(P), step: 4, size: 19, x: PX0 + 32 },
        { t: col ? "对应线段平行（或共线）且相等" : "对应线段平行且相等", step: 4, size: 18, gap: 4, delay: 0.15 },
        { t: "△`ABC` ≌ △`A`′`B`′`C`′", step: 4, size: 19, x: PX0 + 32, delay: 0.25 },
        { t: "坐标规律", step: 5, fill: "key", weight: 600, size: 20, gap: 12 });
      R.A.forEach((p, i) => lines.push({ t: "`" + NM[i] + "`" + pt(p), to: "`" + NM[i] + "`′" + pt(R.B[i]), ax: PX0 + 124, step: 5, size: 18, delay: i * 0.08 }));
      lines.push({ t: ru[0], to: ru[1], step: 5, size: 21, weight: 600, fill: "key", gap: 6, delay: 0.3 });
      panelPairs(g, lines, s, k);
    }
  };

  function panelPairs(g, lines, s, k){
    let y = PY0 + 6; const pos = lines.map(L => { y += (L.gap || 0) + (L.size || 19) * 1.6; return y; });
    let bottom = 0;
    lines.forEach((L, i) => { const a = vis(s, k, L.step); if (a > 0) bottom = Math.max(bottom, (pos[i] + (L.size || 19) * 0.6 + 14 - PY0) * easeOut(clamp(a * 2.5, 0, 1))); });
    if (bottom <= 0) return;
    card(g, PX0, PY0, PX1 - PX0, bottom);
    lines.forEach((L, i) => { const a = vis(s, k, L.step); if (a <= 0) return;
      const d = L.delay || 0, o = { size: L.size || 19, fill: L.fill || "ink", weight: L.weight || 400, halo: false, opacity: sub(a, 0.25 + d, 0.65 + d) }, x = L.x || PX0 + 16;
      T(g, x, pos[i], L.t, o);
      if (L.to){ const ax = L.ax || x + textW(L.t, o.size) + 10, y0 = pos[i] - o.size * 0.3;
        JY.arrow(g, ax, y0, ax + 30, y0, o.fill, 2, { head: 9, opacity: o.opacity });
        T(g, ax + 40, pos[i], L.to, o); } });
  }
})());
