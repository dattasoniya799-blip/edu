/* 轴对称：在坐标系里作三角形关于 y 轴 / x 轴 / 直线 x = m / 直线 y = m 的对称图形 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, geo, seg, poly, dot, rightAngle, tick, pulse, card, plane, clamp, lerp } = JY;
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
  const isVert = P => P.axis === "y" || P.axis === "x=m";
  const axC = P => (P.axis === "x=m" || P.axis === "y=m") ? (P.m || 0) : 0;
  const refl = (P, p) => { const c = axC(P); return isVert(P) ? [2 * c - p[0], p[1]] : [p[0], 2 * c - p[1]]; };
  const onAxis = (P, p) => Math.abs((isVert(P) ? p[0] : p[1]) - axC(P)) < 1e-9;
  const pt = p => `(${num(p[0])}, ${num(p[1])})`;
  const ital = s => s.replace(/`([^`]*)`/g, "<i>$1</i>");
  function axisName(P){ const c = axC(P);
    if (P.axis === "y" || (P.axis === "x=m" && c === 0)) return { t: " `y` 轴", h: " <i>y</i> 轴" };
    if (P.axis === "x" || (P.axis === "y=m" && c === 0)) return { t: " `x` 轴", h: " <i>x</i> 轴" };
    return isVert(P) ? { t: "直线 `x` = " + num(c) + " ", h: "直线 <i>x</i> = " + num(c) + " " } : { t: "直线 `y` = " + num(c) + " ", h: "直线 <i>y</i> = " + num(c) + " " }; }
  function rule(P){ const c = axC(P), v = isVert(P);
    const e = c === 0 ? (v ? "−`x`" : "−`y`") : num(2 * c) + " − " + (v ? "`x`" : "`y`");
    return ["(`x`, `y`)", v ? `(${e}, \`y\`)` : `(\`x\`, ${e})`]; }
  const ruleH = P => rule(P).join(" → ").replace(/`([^`]*)`/g, "<i>$1</i>");

  function build(P){
    const A = P.pts.map(p => [p[0], p[1]]), B = A.map(p => refl(P, p)), on = A.map(p => onAxis(P, p)), c = axC(P);
    const xs = [...A, ...B].map(p => p[0]).concat([0]), ys = [...A, ...B].map(p => p[1]).concat([0]);
    if (isVert(P)) xs.push(c); else ys.push(c);
    let x0 = Math.min(...xs) - 1.3, x1 = Math.max(...xs) + 1.3, y0 = Math.min(...ys) - 1.3, y1 = Math.max(...ys) + 1.3;
    if (x1 - x0 < 8){ const m = (x0 + x1) / 2; x0 = m - 4; x1 = m + 4; } if (y1 - y0 < 8){ const m = (y0 + y1) / 2; y0 = m - 4; y1 = m + 4; }
    const p0 = plane({ xmin: x0, xmax: x1, ymin: y0, ymax: y1, box: BOX }), tk = Math.max(1, JY.niceStep(p0.ux, 30));
    const pl = plane({ xmin: x0, xmax: x1, ymin: y0, ymax: y1, box: BOX, tickX: tk, tickY: tk });
    const a = A.map(pl.P), b = B.map(pl.P), f = A.map((p, i) => pl.P(geo.mid(p, B[i])));
    const L1 = isVert(P) ? [pl.sx(c), BOX[1]] : [BOX[0], pl.sy(c)], L2 = isVert(P) ? [pl.sx(c), BOX[3]] : [BOX[2], pl.sy(c)];
    // 标注位置：先登记所有线和点，再依次放字
    const pc = makePlacer([BOX[0] + 4, BOX[1] + 4, BOX[2] - 4, BOX[3] - 4]);
    pc.seg([BOX[0], pl.sy(0)], [BOX[2], pl.sy(0)], 120); pc.seg([pl.sx(0), BOX[1]], [pl.sx(0), BOX[3]], 120);
    pc.seg(L1, L2, 400);
    for (let i = 0; i < 3; i++){ const j = (i + 1) % 3; pc.seg(a[i], a[j]); pc.seg(b[i], b[j]); if (!on[i]){ pc.seg(a[i], b[i], 300); [geo.mid(a[i], f[i]), geo.mid(f[i], b[i])].forEach(m => pc.rect([m[0] - 9, m[1] - 9, m[0] + 9, m[1] + 9])); } pc.pt(a[i]); pc.pt(b[i]); }
    const an = axisName(P), axT = ("对称轴 " + an.t).replace(/\s+/g, " ").trim();
    const axLab = isVert(P) ? pc.place([pl.sx(c), BOX[1] + 22], axT, 19, [1, 0.2], 6) : pc.place([BOX[2] - textW(axT, 19) / 2 - 14, pl.sy(c)], axT, 19, [0, -1], 6);
    const ga = geo.centroid(a), gb = geo.centroid(b);
    const labA = a.map((p, i) => pc.place(p, on[i] ? `\`${NM[i]}\`(\`${NM[i]}\`′)` : "`" + NM[i] + "`", 20, geo.sub(p, ga)));
    const labB = b.map((p, i) => on[i] ? null : pc.place(p, "`" + NM[i] + "`′", 20, geo.sub(p, gb)));
    return { A, B, on, c, pl, a, b, f, L1, L2, axT, axLab, labA, labB, an };
  }

  const ok3 = v => Array.isArray(v) && v.length === 3 && v.every(p => Array.isArray(p) && p.length === 2 && p.every(x => typeof x === "number" && isFinite(x)));

  return {
    id: "math-trans-reflection", subject: "数学", module: "图形变换", title: "轴对称",
    desc: "在平面直角坐标系中，作三角形关于 y 轴、x 轴或直线 x = m、y = m 的对称图形：过顶点作垂线截取相等得对应点，再讲性质和坐标规律。作轴对称图形、求对称点坐标时选它。",
    kps: ["轴对称的性质（对称轴垂直平分对应点连线）", "画轴对称图形", "关于 x 轴、y 轴对称的点的坐标", "关于直线 x = m 对称的点的坐标"],
    params: [
      { key: "pts", label: "三角形顶点", type: "json", desc: "三角形 ABC 三个顶点的坐标，数组 [[x,y],[x,y],[x,y]]，依次是 A、B、C；坐标取整数，范围 −8 ~ 8；三点不共线，且都在对称轴同一侧（可以在轴上）。如 [[1,1],[4,2],[2,4]]" },
      { key: "axis", label: "对称轴", values: ["y", "x", "x=m", "y=m"], names: ["y 轴", "x 轴", "直线 x = m", "直线 y = m"] },
      { key: "m", label: "m（对称轴为直线 x = m 或 y = m 时）", min: -5, max: 5, step: 1, optional: true } ],
    presets: [
      { name: "关于 y 轴对称", p: { pts: [[1, 1], [4, 2], [2, 4]], axis: "y", m: 0 } },
      { name: "关于 x 轴对称", p: { pts: [[-4, 1], [-1, 2], [-3, 4]], axis: "x", m: 0 } },
      { name: "关于直线 x = 1 对称", p: { pts: [[-4, -1], [-1, 1], [-2, 3]], axis: "x=m", m: 1 } },
      { name: "关于直线 y = −1 对称", p: { pts: [[0, 1], [3, 0], [2, 3]], axis: "y=m", m: -1 } },
      { name: "一个顶点在对称轴上", p: { pts: [[0, 3], [3, 1], [4, 4]], axis: "y", m: 0 } },
      { name: "填错的例子（三角形跨过对称轴）", p: { pts: [[-2, 1], [3, 1], [1, 4]], axis: "y", m: 0 }, bad: true } ],
    validate(P){
      if (!ok3(P.pts)) return "pts 必须是三个顶点的坐标，写成 [[x,y],[x,y],[x,y]]，如 [[1,1],[4,2],[2,4]]。";
      if (P.pts.some(p => p.some(x => !Number.isInteger(x)))) return "顶点坐标请取整数，如 [[1,1],[4,2],[2,4]]。";
      if (P.pts.some(p => p.some(x => Math.abs(x) > 8))) return "顶点坐标请在 −8 ~ 8 之间。";
      const [a, b, c] = P.pts;
      if (geo.cross(geo.sub(b, a), geo.sub(c, a)) === 0) return "三个顶点在同一条直线上（或有重合的点），围不成三角形。请换一组坐标。";
      const m = (P.axis === "x=m" || P.axis === "y=m") ? (P.m || 0) : 0, v = isVert(P);
      const d = P.pts.map(p => (v ? p[0] : p[1]) - m);
      if (d.some(x => x > 0) && d.some(x => x < 0)) return `三角形被对称轴 ${v ? "x" : "y"} = ${num(m)} 穿过了（有的顶点在轴两侧），对称图形会和原图叠在一起。请让三个顶点都在对称轴同一侧（可以在轴上）。`;
      const img = P.pts.map(p => refl(P, p));
      if (img.some(p => p.some(x => Math.abs(x) > 10))) return `对称点的坐标超出了 −10 ~ 10（如 ${pt(img.find(p => p.some(x => Math.abs(x) > 10)))}），画面放不下。请让三角形离对称轴近一些。`;
      return null; },
    stepNames: ["图形与对称轴", "作垂线截取", "找对应点", "连成图形", "性质", "坐标规律"],
    caption(P, s){
      const { A, on } = build(P), an = axisName(P).h;
      const offs = NM.filter((_, i) => !on[i]), onN = NM.filter((_, i) => on[i]);
      const it = n => n.map(x => `<i>${x}</i>`).join("、"), itp = n => n.map(x => `<i>${x}</i>′`).join("、");
      switch (s){
        case 0: return `△<i>ABC</i> 的顶点是 <i>A</i>${pt(A[0])}、<i>B</i>${pt(A[1])}、<i>C</i>${pt(A[2])}。作它关于${an}的对称图形。`;
        case 1: return `过 ${it(offs)} 分别作对称轴的垂线，并在对称轴另一侧截取相等的长度。` + (onN.length ? `点 ${it(onN)} 在对称轴上，不用作。` : "");
        case 2: return `截得的点 ${itp(offs)} 就是 ${it(offs)} 的<b>对称点</b>。` + (onN.length ? `对称轴上的点 ${it(onN)}，对称点就是它自己。` : "");
        case 3: return `顺次连接 <i>A</i>′、<i>B</i>′、<i>C</i>′，得到 △<i>A</i>′<i>B</i>′<i>C</i>′，它与 △<i>ABC</i> 关于${an}对称。`;
        case 4: return `<b>对称轴垂直平分对应点的连线</b>；对应线段相等，对应角相等，△<i>A</i>′<i>B</i>′<i>C</i>′ ≌ △<i>ABC</i>。`;
        default: { const v = isVert(P), c = axC(P);
          const w = c === 0 ? (v ? "横坐标互为相反数，纵坐标不变" : "纵坐标互为相反数，横坐标不变") : (v ? `纵坐标不变，横坐标之和是 2 × ${num(c)} = ${num(2 * c)}` : `横坐标不变，纵坐标之和是 2 × ${num(c)} = ${num(2 * c)}`);
          return `关于${an}对称的两点，${w}：<b>${ruleH(P)}</b>。`; }
      }
    },
    draw(g, P, s, k){
      const R = build(P), { pl, a, b, f, on, L1, L2 } = R;
      T(g, 24, 38, "轴对称：作 △`ABC` 关于" + R.an.t + "的对称图形", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      pl.grid(g, { opacity: sub(a0, 0, 0.3) });
      pl.axes(g, { opacity: sub(a0, 0, 0.3), progress: sub(a0, 0, 0.4) });
      // 对称图形的填充（在线下面）
      if (a3 > 0) poly(g, b, { stroke: "none", fill: "altS", fillOpacity: 0.55 * a3 });
      if (a0 > 0) poly(g, a, { stroke: "none", fill: "mainS", fillOpacity: 0.55 * sub(a0, 0.5, 0.8) });
      // 对称轴（点划线）
      if (a0 > 0){
        seg(g, L1, L2, { color: "key", width: 2.8, dash: "16 6 3 6", progress: ease(sub(a0, 0.6, 1)) });
        T(g, R.axLab.x, R.axLab.y, R.axT, { size: 19, anchor: "middle", fill: "key", opacity: sub(a0, 0.8, 1) });
      }
      // 第 2 步：垂线并截取相等
      if (a1 > 0){
        const offs = [0, 1, 2].filter(i => !on[i]), n = offs.length;
        offs.forEach((i, j) => { const t = sub(a1, j / n, (j + 1) / n); if (t <= 0) return;
          const em = s === 4 ? lerp(0, 1, sub(a4, 0, 0.5)) : s > 4 ? 1 : 0;
          seg(g, a[i], f[i], { color: em > 0.5 ? "key" : "aux", width: 2.2, dash: true, progress: ease(sub(t, 0, 0.5)) });
          seg(g, f[i], b[i], { color: em > 0.5 ? "key" : "aux", width: 2.2, dash: true, progress: ease(sub(t, 0.45, 0.9)) });
          if (t > 0.9){ tick(g, a[i], f[i], j + 1, { color: "aux", opacity: sub(t, 0.9, 1) }); tick(g, f[i], b[i], j + 1, { color: "aux", opacity: sub(t, 0.9, 1) }); }
          if (t > 0.85 && s < 2) dot(g, b[i], { r: 3.5, color: "aux" }); });
      }
      // 原三角形
      if (a0 > 0){
        seg(g, a[0], a[1], { color: "main", progress: ease(sub(a0, 0.15, 0.45)) });
        seg(g, a[1], a[2], { color: "main", progress: ease(sub(a0, 0.3, 0.6)) });
        seg(g, a[2], a[0], { color: "main", progress: ease(sub(a0, 0.45, 0.75)) });
      }
      // 第 4 步：连成对称图形
      if (a3 > 0){ [0, 1, 2].forEach(i => seg(g, b[i], b[(i + 1) % 3], { color: "alt", progress: ease(sub(a3, i * 0.25, i * 0.25 + 0.5)) })); }
      // 第 5 步：性质——垂足处的直角
      if (a4 > 0){
        const dir = R.L2[0] === R.L1[0] ? [0, 1] : [1, 0];
        [0, 1, 2].forEach(i => { if (on[i]) return; rightAngle(g, a[i], f[i], geo.add(f[i], dir), { color: "key", opacity: sub(a4, 0.3, 0.8) }); });
        if (s === 4) [0, 1, 2].forEach(i => { if (!on[i]) pulse(g, f[i], sub(a4, 0.2, 1), "key", 6); });
      }
      // 点和名字
      if (a0 > 0) a.forEach((p, i) => { dot(g, p, { r: 4.5, color: "main", opacity: sub(a0, 0.2, 0.5) });
        T(g, R.labA[i].x, R.labA[i].y, on[i] ? `\`${NM[i]}\`(\`${NM[i]}\`′)` : "`" + NM[i] + "`", { size: 20, anchor: "middle", fill: "main", opacity: sub(a0, 0.3, 0.6) }); });
      if (a2 > 0) b.forEach((p, i) => { if (on[i]) return; const t = sub(a2, i * 0.25, i * 0.25 + 0.5);
        dot(g, p, { r: 5 * easeOut(t), color: "alt" }); if (s === 2) pulse(g, p, t, "alt", 6);
        T(g, R.labB[i].x, R.labB[i].y, "`" + NM[i] + "`′", { size: 20, anchor: "middle", fill: "alt", opacity: sub(t, 0.4, 1) }); });
      // 右侧：性质与坐标
      const offs = NM.filter((_, i) => !on[i]);
      const lines = [
        { t: "性质", step: 4, fill: "key", weight: 600, size: 20 },
        { t: "对称轴垂直平分对应点的连线", step: 4, size: 18 },
        { t: offs.map(x => `\`${x}${x}\`′`).join("、"), step: 4, size: 19, x: PX0 + 32 },
        { t: "`AB` = `A`′`B`′，`BC` = `B`′`C`′，", step: 4, size: 19, gap: 2, delay: 0.1 },
        { t: "`CA` = `C`′`A`′", step: 4, size: 19, delay: 0.1 },
        { t: "△`ABC` ≌ △`A`′`B`′`C`′", step: 4, size: 19, delay: 0.2 },
        { t: "坐标规律", step: 5, fill: "key", weight: 600, size: 20, gap: 12 } ];
      R.A.forEach((p, i) => lines.push({ t: "`" + NM[i] + "`" + pt(p), to: "`" + NM[i] + "`′" + pt(R.B[i]), ax: PX0 + 124, step: 5, size: 18, delay: i * 0.08 }));
      const ru = rule(P);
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
