/* 旋转与中心对称：在坐标系里把三角形绕原点 / 自身顶点 / 另一点旋转给定角度 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, geo, seg, poly, dot, arc, tick, angleMark, pulse, card, plane, clamp, lerp, arrow } = JY;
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
  const cName = P => P.center === "A" ? "A" : P.center === "P" ? "P" : "O";
  const cPt = P => P.center === "A" ? P.pts[0] : P.center === "P" ? [P.px, P.py] : [0, 0];
  const dirW = P => P.dir === "cw" ? "顺时针" : "逆时针";
  const rad = P => (P.dir === "cw" ? -1 : 1) * P.angle * Math.PI / 180;      // 数学坐标里逆时针为正
  const rotP = (P, p, t = 1) => { const q = geo.rot(p, cPt(P), rad(P) * t); return [Math.round(q[0] * 1e9) / 1e9, Math.round(q[1] * 1e9) / 1e9]; };
  const same = (p, q) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9;
  // 带常数的一次式：c + s·v（s = ±1），如 “3 − y”“x + 1”“−y”
  function lin(c, s, v){ if (Math.abs(c) < 1e-9) return (s < 0 ? "−" : "") + v; return s > 0 ? `${v} ${c > 0 ? "+" : "−"} ${num(Math.abs(c))}` : `${num(c)} − ${v}`; }
  function rule(P){ const [a, b] = cPt(P), X = "`x`", Y = "`y`";
    if (P.angle === 180) return ["(`x`, `y`)", `(${lin(2 * a, -1, X)}, ${lin(2 * b, -1, Y)})`];
    if (P.angle === 90) return P.dir === "ccw" ? ["(`x`, `y`)", `(${lin(a + b, -1, Y)}, ${lin(b - a, 1, X)})`] : ["(`x`, `y`)", `(${lin(a - b, 1, Y)}, ${lin(a + b, -1, X)})`];
    return null; }
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>");

  function build(P){
    const C = cPt(P), A = P.pts.map(p => [p[0], p[1]]), B = A.map(p => rotP(P, p)), mv = [0, 1, 2].filter(i => !same(A[i], C));
    const sw = []; mv.forEach(i => { for (let j = 1; j < 12; j++) sw.push(rotP(P, A[i], j / 12)); });
    const all = [...A, ...B, C, ...sw], xs = all.map(p => p[0]).concat([0]), ys = all.map(p => p[1]).concat([0]);
    let x0 = Math.min(...xs) - 1.2, x1 = Math.max(...xs) + 1.2, y0 = Math.min(...ys) - 1.2, y1 = Math.max(...ys) + 1.2;
    if (x1 - x0 < 8){ const m = (x0 + x1) / 2; x0 = m - 4; x1 = m + 4; } if (y1 - y0 < 8){ const m = (y0 + y1) / 2; y0 = m - 4; y1 = m + 4; }
    const p0 = plane({ xmin: x0, xmax: x1, ymin: y0, ymax: y1, box: BOX }), tk = Math.max(1, JY.niceStep(p0.ux, 30));
    const pl = plane({ xmin: x0, xmax: x1, ymin: y0, ymax: y1, box: BOX, tickX: tk, tickY: tk });
    const a = A.map(pl.P), b = B.map(pl.P), c = pl.P(C);
    const pc = makePlacer([BOX[0] + 4, BOX[1] + 4, BOX[2] - 4, BOX[3] - 4]);
    pc.seg([BOX[0], pl.sy(0)], [BOX[2], pl.sy(0)], 120); pc.seg([pl.sx(0), BOX[1]], [pl.sx(0), BOX[3]], 120);
    for (let i = 0; i < 3; i++){ const j = (i + 1) % 3; pc.seg(a[i], a[j]); pc.seg(b[i], b[j]); pc.pt(a[i]); pc.pt(b[i]); }
    pc.pt(c);
    mv.forEach((i, n) => { pc.seg(c, a[i], 300); pc.seg(c, b[i], 300);
      let q = a[i]; for (let j = 1; j <= 12; j++){ const r = pl.P(rotP(P, A[i], j / 12)); pc.seg(q, r, 250); q = r; }
      [geo.mid(c, a[i]), geo.mid(c, b[i])].forEach(m => pc.rect([m[0] - 9, m[1] - 9, m[0] + 9, m[1] + 9])); });
    // 旋转角的标记：每对对应点一个弧，半径错开；只在最外面那个弧旁写度数
    const marks = mv.slice().sort((i, j) => geo.dist(c, a[i]) - geo.dist(c, a[j])).map((i, n) => ({ i, r: Math.min(26 + n * 14, 0.6 * geo.dist(c, a[i])) }));
    let angLab = null;
    if (P.angle < 180 && marks.length){
      const M = marks.reduce((u, v) => v.r > u.r ? v : u), i = M.i, u1 = geo.unit(geo.sub(a[i], c)), u2 = geo.unit(geo.sub(b[i], c)), bis = geo.unit(geo.add(u1, u2));
      const tx = num(P.angle) + "°", w = textW(tx, 17) + 2, d = M.r + 15, q = geo.add(c, geo.mul(bis, d));
      pc.rect([q[0] - w / 2, q[1] - 8, q[0] + w / 2, q[1] + 8]); angLab = { x: q[0], y: q[1] + 17 * 0.35, t: tx };
    }
    const g0 = geo.centroid(a), g1 = geo.centroid(b), cn = cName(P);
    const cLab = P.center === "A" ? null : pc.place(c, "`" + cn + "`", 20, geo.sub(c, geo.centroid([...a, ...b])));
    const labA = a.map((p, i) => pc.place(p, same(A[i], C) ? "`A`(`A`′)" : "`" + NM[i] + "`", 20, geo.sub(p, g0)));
    const labB = b.map((p, i) => same(A[i], C) ? null : pc.place(p, "`" + NM[i] + "`′", 20, geo.sub(p, g1)));
    return { C, A, B, mv, pl, a, b, c, marks, angLab, cLab, labA, labB, cn };
  }

  const ok3 = v => Array.isArray(v) && v.length === 3 && v.every(p => Array.isArray(p) && p.length === 2 && p.every(x => typeof x === "number" && isFinite(x)));

  return {
    id: "math-trans-rotation", subject: "数学", module: "图形变换", title: "旋转与中心对称",
    desc: "在平面直角坐标系中，把三角形绕原点、自身的顶点 A 或另给的点 P 按顺/逆时针旋转一个角（15° ~ 180°）：各顶点沿圆弧转到对应点，讲旋转的性质；90° 给出坐标规律，180° 时讲中心对称和坐标 (−x, −y)。",
    kps: ["旋转的概念（旋转中心、旋转方向、旋转角）", "旋转的性质", "画旋转后的图形", "中心对称", "关于原点对称的点的坐标"],
    params: [
      { key: "pts", label: "三角形顶点", type: "json", desc: "三角形 ABC 三个顶点的坐标，数组 [[x,y],[x,y],[x,y]]，依次是 A、B、C；坐标取整数，范围 −8 ~ 8，三点不共线。绕顶点旋转时，把那个顶点写在第一个（A）。如 [[1,1],[4,1],[2,3]]" },
      { key: "angle", label: "旋转角", min: 15, max: 180, step: 15, unit: "°" },
      { key: "dir", label: "旋转方向", values: ["ccw", "cw"], names: ["逆时针", "顺时针"] },
      { key: "center", label: "旋转中心", values: ["O", "A", "P"], names: ["原点 O", "顶点 A", "另给的点 P"] },
      { key: "px", label: "P 的横坐标（中心为 P 时）", min: -6, max: 6, step: 1, optional: true },
      { key: "py", label: "P 的纵坐标（中心为 P 时）", min: -6, max: 6, step: 1, optional: true } ],
    presets: [
      { name: "绕原点逆时针转 90°", p: { pts: [[1, 1], [4, 1], [2, 3]], angle: 90, dir: "ccw", center: "O", px: 0, py: 0 } },
      { name: "绕原点转 180°（中心对称）", p: { pts: [[1, 1], [4, 2], [2, 4]], angle: 180, dir: "ccw", center: "O", px: 0, py: 0 } },
      { name: "绕顶点 A 顺时针转 90°", p: { pts: [[0, 0], [3, 0], [1, 2]], angle: 90, dir: "cw", center: "A", px: 0, py: 0 } },
      { name: "绕图形外一点 P 转 60°", p: { pts: [[1, 1], [4, 1], [3, 3]], angle: 60, dir: "ccw", center: "P", px: -1, py: -2 } },
      { name: "关于点 P 中心对称", p: { pts: [[-4, 1], [-1, 1], [-2, 4]], angle: 180, dir: "ccw", center: "P", px: 1, py: 0 } },
      { name: "填错的例子（顶点在旋转中心上）", p: { pts: [[0, 0], [3, 0], [1, 2]], angle: 90, dir: "ccw", center: "O", px: 0, py: 0 }, bad: true } ],
    validate(P){
      if (!ok3(P.pts)) return "pts 必须是三个顶点的坐标，写成 [[x,y],[x,y],[x,y]]，如 [[1,1],[4,1],[2,3]]。";
      if (P.pts.some(p => p.some(x => !Number.isInteger(x)))) return "顶点坐标请取整数，如 [[1,1],[4,1],[2,3]]。";
      if (P.pts.some(p => p.some(x => Math.abs(x) > 8))) return "顶点坐标请在 −8 ~ 8 之间。";
      const [a, b, c] = P.pts;
      if (geo.cross(geo.sub(b, a), geo.sub(c, a)) === 0) return "三个顶点在同一条直线上（或有重合的点），围不成三角形。请换一组坐标。";
      if (P.center === "P" && (typeof P.px !== "number" || typeof P.py !== "number")) return "旋转中心选了 P，还要给出 px、py（P 的坐标）。";
      if (P.center !== "A"){ const C = cPt(P), k = P.pts.findIndex(p => same(p, C));
        if (k >= 0) return `顶点 ${NM[k]} 就是旋转中心 ${cName(P)}${pt(C)}。绕三角形的顶点旋转，请用 center: "A"，并把这个顶点写在 pts 的第一个。`; }
      const C = cPt(P), far = [];
      P.pts.forEach(p => { for (let j = 1; j <= 12; j++){ const q = rotP(P, p, j / 12); if (Math.abs(q[0]) > 10.5 || Math.abs(q[1]) > 10.5) far.push(q); } });
      if (far.length) return `旋转后有的点跑到了 −10 ~ 10 的范围外（如 ${pt(far[0].map(x => Math.round(x * 10) / 10))}），画面放不下。请让三角形离旋转中心 ${cName(P)}${pt(C)} 近一些。`;
      return null; },
    stepNames: ["图形与中心", "绕中心旋转", "找对应点", "连成图形", "性质", "坐标与结论"],
    caption(P, s){
      const { A, C, mv } = build(P), cn = cName(P), d = dirW(P), ang = num(P.angle) + "°";
      const ce = P.center === "O" ? "原点 <i>O</i> " : P.center === "A" ? "顶点 <i>A</i> " : `点 <i>P</i>${pt(C)}`;
      const it = mv.map(i => `<i>${NM[i]}</i>`).join("、"), itp = mv.map(i => `<i>${NM[i]}</i>′`).join("、");
      switch (s){
        case 0: return `△<i>ABC</i> 的顶点是 <i>A</i>${pt(A[0])}、<i>B</i>${pt(A[1])}、<i>C</i>${pt(A[2])}。把它绕${ce}${d}旋转 ${ang}。`;
        case 1: return `每个点都绕点 <i>${cn}</i> ${d}转过 ${ang}，到 <i>${cn}</i> 的距离不变，所以 ${it} 都沿着以 <i>${cn}</i> 为圆心的圆弧运动。`;
        case 2: return `转到的点 ${itp} 就是 ${it} 的<b>对应点</b>。` + (P.center === "A" ? "旋转中心 <i>A</i> 不动，它的对应点就是它自己。" : "");
        case 3: return `顺次连接 <i>A</i>′、<i>B</i>′、<i>C</i>′，得到 △<i>A</i>′<i>B</i>′<i>C</i>′。旋转不改变图形的形状和大小。`;
        case 4: return `<b>对应点到旋转中心的距离相等</b>；对应点与旋转中心所连线段的夹角都等于<b>旋转角 ${ang}</b>。`;
        default: {
          const r = rule(P);
          if (P.angle === 180) return `转 180° 后，对应点的连线都经过 <i>${cn}</i>，且被 <i>${cn}</i> 平分：两个三角形<b>关于点 <i>${cn}</i> 中心对称</b>，<b style="white-space:nowrap">${html(r.join(" → "))}</b>。`;
          if (P.angle === 90) return `绕${ce}${d}旋转 90°，对应点的坐标满足 <b style="white-space:nowrap">${html(r.join(" → "))}</b>。`;
          return `旋转由三个要素决定：<b>旋转中心</b> <i>${cn}</i>、<b>旋转方向</b>（${d}）、<b>旋转角</b> ${ang}。`; }
      }
    },
    draw(g, P, s, k){
      const R = build(P), { pl, a, b, c, mv, cn } = R;
      const ce = P.center === "O" ? "原点 `O` " : P.center === "A" ? "顶点 `A` " : "点 `P` ";
      T(g, 24, 38, `旋转：把 △\`ABC\` 绕${ce}${dirW(P)}旋转 ${num(P.angle)}°`, { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      pl.grid(g, { opacity: sub(a0, 0, 0.3) });
      pl.axes(g, { opacity: sub(a0, 0, 0.3), progress: sub(a0, 0, 0.4), origin: P.center === "O" ? false : "O" });
      if (a3 > 0) poly(g, b, { stroke: "none", fill: "altS", fillOpacity: 0.55 * a3 });
      if (a0 > 0) poly(g, a, { stroke: "none", fill: "mainS", fillOpacity: 0.55 * sub(a0, 0.5, 0.8) });
      // 第 2 步：中心到各顶点连线 → 沿圆弧转过去 → 中心到对应点连线
      if (a1 > 0){
        const t = ease(sub(a1, 0.2, 0.85)), sg = P.dir === "cw" ? 1 : -1;
        const em = s === 5 && P.angle === 180 ? sub(a5, 0, 0.5) : s > 5 ? 1 : 0;
        mv.forEach(i => {
          seg(g, c, a[i], { color: em > 0.5 ? "key" : "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0, 0.2)) });
          const r = geo.dist(c, a[i]), d0 = Math.atan2(a[i][1] - c[1], a[i][0] - c[0]) * 180 / Math.PI;
          if (t > 0){ arc(g, c, r, d0, d0 + sg * P.angle * t, { color: "aux", width: 2, dash: "4 6" });
            if (t > 0.98){ const e = (d0 + sg * P.angle) * Math.PI / 180, q = [c[0] + r * Math.cos(e), c[1] + r * Math.sin(e)], tg = [-Math.sin(e) * sg, Math.cos(e) * sg];
              arrow(g, q[0] - tg[0] * 12, q[1] - tg[1] * 12, q[0] - tg[0] * 2, q[1] - tg[1] * 2, "aux", 2, { head: 9 }); } }
          seg(g, c, b[i], { color: em > 0.5 ? "key" : "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0.85, 1)) }); });
        if (s === 1 && a1 < 1 && t > 0) poly(g, R.A.map(p => pl.P(rotP(P, p, t))), { stroke: "alt", width: 2.2, dash: "7 6", opacity: 0.8 });
      }
      // 原三角形
      if (a0 > 0){
        seg(g, a[0], a[1], { color: "main", progress: ease(sub(a0, 0.15, 0.45)) });
        seg(g, a[1], a[2], { color: "main", progress: ease(sub(a0, 0.3, 0.6)) });
        seg(g, a[2], a[0], { color: "main", progress: ease(sub(a0, 0.45, 0.75)) });
      }
      if (a3 > 0) [0, 1, 2].forEach(i => seg(g, b[i], b[(i + 1) % 3], { color: "alt", progress: ease(sub(a3, i * 0.25, i * 0.25 + 0.5)) }));
      // 第 5 步：性质——等距记号与旋转角
      if (a4 > 0){
        mv.forEach((i, n) => { const o = { color: "key", opacity: sub(a4, 0.1, 0.4) }; tick(g, c, a[i], n + 1, o); tick(g, c, b[i], n + 1, o); });
        if (P.angle < 180){
          R.marks.forEach(M => angleMark(g, a[M.i], c, b[M.i], { r: M.r, color: "key", width: 2, progress: sub(a4, 0.4, 0.9) }));
          if (R.angLab) T(g, R.angLab.x, R.angLab.y, R.angLab.t, { size: 17, anchor: "middle", fill: "key", opacity: sub(a4, 0.8, 1) });
        }
      }
      // 旋转中心
      if (a0 > 0){
        dot(g, c, { r: 6, color: "key", opacity: sub(a0, 0.6, 0.9) });
        if (s === 0) pulse(g, c, sub(a0, 0.6, 1), "key", 7);
        if (s === 5) pulse(g, c, a5, "key", 7);
        if (R.cLab) T(g, R.cLab.x, R.cLab.y, "`" + cn + "`", { size: 20, anchor: "middle", fill: "key", opacity: sub(a0, 0.7, 1) });
      }
      // 点和名字
      if (a0 > 0) a.forEach((p, i) => { if (P.center !== "A" || i > 0) dot(g, p, { r: 4.5, color: "main", opacity: sub(a0, 0.2, 0.5) });
        const t = P.center === "A" && i === 0 ? "`A`(`A`′)" : "`" + NM[i] + "`";
        T(g, R.labA[i].x, R.labA[i].y, t, { size: 20, anchor: "middle", fill: P.center === "A" && i === 0 ? "key" : "main", opacity: sub(a0, 0.3, 0.6) }); });
      if (a2 > 0) mv.forEach((i, n) => { const t = sub(a2, n * 0.25, n * 0.25 + 0.5), p = b[i];
        dot(g, p, { r: 5 * easeOut(t), color: "alt" }); if (s === 2) pulse(g, p, t, "alt", 6);
        T(g, R.labB[i].x, R.labB[i].y, "`" + NM[i] + "`′", { size: 20, anchor: "middle", fill: "alt", opacity: sub(t, 0.4, 1) }); });
      // 右侧说明
      const pr = mv.map(i => [`\`${cn}${NM[i]}\` = \`${cn}${NM[i]}\`′`, `∠\`${NM[i]}${cn}${NM[i]}\`′`]);
      const lines = [
        { t: "性质", step: 4, fill: "key", weight: 600, size: 20 },
        { t: "对应点到旋转中心的距离相等", step: 4, size: 18 },
        { t: pr.slice(0, 2).map(x => x[0]).join("，") + (pr.length > 2 ? "，" : ""), step: 4, size: 19, x: PX0 + 26 } ];
      if (pr.length > 2) lines.push({ t: pr[2][0], step: 4, size: 19, x: PX0 + 26 });
      lines.push({ t: "对应点与中心连线的夹角相等", step: 4, size: 18, gap: 4, delay: 0.2 },
        { t: pr.map(x => x[1]).join(" = ") + " = " + num(P.angle) + "°", step: 4, size: 19, x: PX0 + 26, delay: 0.2 },
        { t: "△`ABC` ≌ △`A`′`B`′`C`′", step: 4, size: 19, gap: 4, delay: 0.3 });
      const ru = rule(P);
      if (P.angle === 180) lines.push({ t: "中心对称", step: 5, fill: "key", weight: 600, size: 20, gap: 12 },
        { t: `\`${cn}\` 是 ` + mv.map(i => `\`${NM[i]}${NM[i]}\`′`).join("、") + " 的中点", step: 5, size: 19 });
      else if (P.angle === 90) lines.push({ t: "坐标规律", step: 5, fill: "key", weight: 600, size: 20, gap: 12 });
      else lines.push({ t: "旋转三要素", step: 5, fill: "key", weight: 600, size: 20, gap: 12 },
        { t: `旋转中心：点 \`${cn}\`` + (P.center === "P" ? pt(R.C) : ""), step: 5, size: 19 },
        { t: "旋转方向：" + dirW(P), step: 5, size: 19, delay: 0.1 },
        { t: "旋转角：" + num(P.angle) + "°", step: 5, size: 19, delay: 0.2 });
      if (ru){
        mv.forEach((i, n) => lines.push({ t: "`" + NM[i] + "`" + pt(R.A[i]), to: "`" + NM[i] + "`′" + pt(R.B[i]), ax: PX0 + 124, step: 5, size: 18, delay: n * 0.08 }));
        lines.push({ t: ru[0], to: ru[1], step: 5, size: 21, weight: 600, fill: "key", gap: 6, delay: 0.3 });
      }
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
