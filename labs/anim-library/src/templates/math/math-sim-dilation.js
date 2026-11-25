/* 位似：坐标系里，给定位似中心、位似比 k（可为负）和三角形，作出位似图形并讲性质和坐标变化 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, rat, geo, seg, poly, dot, parMark, labelPt, pulse, card } = JY;
  const BOX = [44, 64, 596, 572];
  const N0 = ["A", "B", "C"];

  const pt = p => `(${num(p[0])}, ${num(p[1])})`;
  const ratio = k => { const r = rat(Math.abs(k), 12); return r ? `${r.n} : ${r.d}` : num(Math.abs(k)) + " : 1"; };
  const coef = k => Math.abs(Math.abs(k) - 1) < 1e-9 ? (k < 0 ? "−" : "") : num(k);
  /* x′ = a + k(x − a) 的写法 */
  const aff = (a, k, v) => a === 0 ? coef(k) + v : num(a) + (k < 0 ? " − " : " + ") + coef(Math.abs(k)) + "(" + v + (a < 0 ? " + " + num(-a) : " − " + num(a)) + ")";
  const lenS = d => { const q = d * d, r = Math.round(q); if (Math.abs(q - r) < 1e-9 && Math.abs(Math.sqrt(r) - Math.round(Math.sqrt(r))) < 1e-9) return " = " + num(Math.round(Math.sqrt(r))); return " ≈ " + num(d, 2); };
  const H = s => String(s).replace(/`([^`]*)`/g, "<i>$1</i>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>");

  function freeDir(p, nb){
    const angs = nb.filter(q => geo.dist(p, q) > 1).map(q => Math.atan2(q[1] - p[1], q[0] - p[0])).sort((a, b) => a - b);
    if (!angs.length) return { d: [0.6, -0.8], gap: 7 };
    let best = -1, at = 0;
    angs.forEach((a, i) => { const b = i + 1 < angs.length ? angs[i + 1] : angs[0] + 2 * Math.PI; if (b - a > best){ best = b - a; at = (a + b) / 2; } });
    return { d: [Math.cos(at), Math.sin(at)], gap: best };
  }

  function build(P){
    const k = P.k, O = [P.cx, P.cy], tri = P.tri.map(p => [p[0], p[1]]);
    const img = tri.map(p => [O[0] + k * (p[0] - O[0]), O[1] + k * (p[1] - O[1])]);
    const all = [...tri, ...img, O, [0, 0]], xs = all.map(p => p[0]), ys = all.map(p => p[1]);
    const xr = Math.max(...xs) - Math.min(...xs), yr = Math.max(...ys) - Math.min(...ys), mg = Math.max(1, 0.08 * Math.max(xr, yr));
    const xmin = Math.min(...xs) - mg, xmax = Math.max(...xs) + mg, ymin = Math.min(...ys) - mg, ymax = Math.max(...ys) + mg;
    const u = Math.min((BOX[2] - BOX[0]) / (xmax - xmin), (BOX[3] - BOX[1]) / (ymax - ymin)), tk = Math.max(1, JY.niceStep(u, 30));   // 刻度至少是 1
    const pl = JY.plane({ xmin, xmax, ymin, ymax, box: BOX, tickX: tk, tickY: tk });
    const sT = tri.map(pl.P), sI = img.map(pl.P), sO = pl.P(O), atO = P.cx === 0 && P.cy === 0;
    // 每条连线：盖住中心、原来的点、对应点
    const lines = tri.map((p, i) => { const c = [O, p, img[i]], u = geo.sub(p, O), t = c.map(q => geo.dot(geo.sub(q, O), u));
      const lo = c[t.indexOf(Math.min(...t))], hi = c[t.indexOf(Math.max(...t))]; return [pl.P(lo), pl.P(hi)]; });
    // 某条边所在直线过位似中心时，对应边在同一直线上
    const col = [0, 1, 2].map(i => Math.abs(geo.cross(geo.sub(tri[(i + 1) % 3], tri[i]), geo.sub(O, tri[i]))) < 1e-9);
    return { k, O, tri, img, pl, sT, sI, sO, atO, lines, col, cn: atO ? "O" : "P" };
  }

  return {
    id: "math-sim-dilation", subject: "数学", module: "相似", title: "位似图形",
    desc: "在坐标系里给定位似中心、位似比 k（负数表示新图形在中心另一侧）和三角形，连线延长、按比例取对应点作出位似图形，讲对应边平行、相似比等于 |k|，以及对应点坐标的变化。",
    kps: ["位似图形的概念与画法", "位似图形的性质", "以原点为位似中心的坐标变化", "相似比"],
    params: [
      { key: "tri", label: "三角形顶点", type: "json", desc: "三角形 ABC 三个顶点的坐标，数组 [[x,y],[x,y],[x,y]]，每个坐标在 −8~8 之间，如 [[1,1],[3,1],[2,3]]" },
      { key: "cx", label: "位似中心横坐标", min: -6, max: 6, step: 1 },
      { key: "cy", label: "位似中心纵坐标", min: -6, max: 6, step: 1 },
      { key: "k", label: "位似比 k（负数：在中心两侧）", min: -3, max: 3, step: 0.5 } ],
    presets: [
      { name: "以原点为中心放大 2 倍", p: { tri: [[1, 2], [3, 1], [2, 3]], cx: 0, cy: 0, k: 2 } },
      { name: "k 为负（在中心两侧）", p: { tri: [[1, 2], [3, 1], [2, 3]], cx: 0, cy: 0, k: -2 } },
      { name: "缩小为原来的一半", p: { tri: [[4, 2], [8, 2], [6, 6]], cx: 0, cy: 0, k: 0.5 } },
      { name: "位似中心不在原点", p: { tri: [[1, 1], [3, 1], [1, 3]], cx: -1, cy: -1, k: 2 } },
      { name: "中心在三角形内部", p: { tri: [[-2, -1], [3, -1], [0, 3]], cx: 0, cy: 0, k: -1.5 } },
      { name: "填错的例子（k = 0）", p: { tri: [[1, 1], [3, 1], [2, 3]], cx: 0, cy: 0, k: 0 }, bad: true } ],
    validate(P){
      const t = P.tri;
      if (!Array.isArray(t) || t.length !== 3 || !t.every(p => Array.isArray(p) && p.length === 2 && p.every(v => typeof v === "number" && isFinite(v))))
        return "tri 必须是三个点的坐标，写成 [[x,y],[x,y],[x,y]]，如 [[1,1],[3,1],[2,3]]。";
      if (t.some(p => Math.abs(p[0]) > 8 || Math.abs(p[1]) > 8)) return "三角形顶点的坐标要在 −8 ~ 8 之间。";
      if (Math.abs(geo.cross(geo.sub(t[1], t[0]), geo.sub(t[2], t[0]))) < 1) return "这三个点在一条直线上（或几乎在一条直线上），围不成三角形。请换三个点。";
      if (P.k === 0) return "位似比 k 不能是 0。k > 0 时新图形与原图形在中心同侧，k < 0 时在两侧。";
      if (P.k === 1) return "k = 1 时新图形就是原图形本身。请取别的 k，例如 2、0.5 或 −2。";
      if (t.some(p => p[0] === P.cx && p[1] === P.cy)) return `位似中心 (${num(P.cx)}, ${num(P.cy)}) 和三角形的顶点重合了，本模板不画这种情形。请把位似中心移开。`;
      const b = build(P), ps = [...b.sT, ...b.sI, b.sO], nm = [...N0, ...N0.map(x => x + "′"), "位似中心"];
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++)
        if (geo.dist(ps[i], ps[j]) < 44) return `${nm[i]} 和 ${nm[j]} 在图上挤在一起，标注会重叠。请把三角形画大一些、让位似中心离三角形远一些，或让 |k| 离 1 远一些。`;
      return null;
    },
    stepNames: ["原图与中心", "连线并延长", "取对应点", "新图形", "对应边平行", "坐标变化"],
    dur: [1400, 1400, 1900, 1300, 1600, 1600],
    caption(P, s){
      const b = build(P), c = b.cn, k = P.k, kk = num(Math.abs(k)), ctr = b.atO ? "原点 <i>O</i>" : `点 <i>P</i>${pt(b.O)}`;
      switch (s){
        case 0: return `△<i>ABC</i> 和位似中心 ${ctr}，位似比 <i>k</i> = ${num(k)}。${k < 0 ? "<i>k</i> &lt; 0，新图形在中心的另一侧。" : ""}`;
        case 1: return k > 0 && k < 1 ? `从位似中心 <i>${c}</i> 出发，连接 <i>${c}A</i>、<i>${c}B</i>、<i>${c}C</i>。缩小时对应点就在这三条线段上。`
          : k > 0 ? `从位似中心 <i>${c}</i> 出发，连接 <i>${c}A</i>、<i>${c}B</i>、<i>${c}C</i> 并延长。` : `连接 <i>A${c}</i>、<i>B${c}</i>、<i>C${c}</i> 并延长，越过中心 <i>${c}</i> 到另一侧。`;
        case 2: return `在连线上取 <i>A</i>′、<i>B</i>′、<i>C</i>′，使 <b><i>${c}A</i>′ : <i>${c}A</i> = ${ratio(k)}</b>${k < 0 ? "，并且在 <i>" + c + "</i> 的另一侧" : ""}；<i>B</i>′、<i>C</i>′ 同理。`;
        case 3: return `顺次连接 <i>A</i>′、<i>B</i>′、<i>C</i>′，得到的 △<i>A</i>′<i>B</i>′<i>C</i>′ 与 △<i>ABC</i> <b>位似</b>，${kk === "1" ? "它们全等" : "它们相似"}。`;
        case 4: return `位似图形的对应边平行${b.col.some(x => x) ? "（或在同一直线上）" : ""}，对应边之比等于相似比 <b>${kk}</b>：量一量 <i>A</i>′<i>B</i>′ 和 <i>AB</i> 就知道。`;
        default: return b.atO ? `以原点为位似中心、位似比为 ${num(k)} 时，对应点的坐标是 <b>(${coef(k)}<i>x</i>, ${coef(k)}<i>y</i>)</b>：横、纵坐标都乘 ${num(k)}。`
          : `中心不在原点时，不能直接乘 <i>k</i>：先算到中心的坐标差，乘 ${num(k)}，再加回中心的坐标。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { pl, sT, sI, sO, lines, col, cn } = b, kk = P.k;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      pl.grid(g, { opacity: a0 });
      pl.axes(g, { opacity: a0, progress: a0, origin: b.atO ? false : undefined });     // 中心在原点时 O 由下面自己标，免得被三角形盖住
      T(g, 24, 38, "位似图形 · `k` = " + num(kk), { size: 27, fill: "main", weight: 600, halo: false });

      // 读坐标的垂线（最后一步）
      if (a5 > 0){ pl.drop(g, b.tri[0][0], b.tri[0][1], { opacity: sub(a5, 0, 0.4) }); pl.drop(g, b.img[0][0], b.img[0][1], { opacity: sub(a5, 0.2, 0.6) }); }
      // 连线并延长
      if (a1 > 0) lines.forEach(([p, q], i) => {
        const from = geo.dist(p, sO) < 1 ? p : geo.dist(q, sO) < 1 ? q : null, t = ease(sub(a1, i * 0.2, i * 0.2 + 0.6));
        if (from){ const to = from === p ? q : p; seg(g, from, to, { color: "aux", width: 2.2, dash: true, progress: t }); }
        else { const m = sO; seg(g, m, p, { color: "aux", width: 2.2, dash: true, progress: t }); seg(g, m, q, { color: "aux", width: 2.2, dash: true, progress: t }); }
      });
      // 新图形
      if (a3 > 0){
        poly(g, sI, { fill: "okS", stroke: "none", opacity: sub(a3, 0.6, 1) });
        [0, 1, 2].forEach(i => seg(g, sI[i], sI[(i + 1) % 3], { color: "ok", width: 3, progress: ease(sub(a3, i * 0.2, i * 0.2 + 0.5)) }));
      }
      // 原图
      poly(g, sT, { fill: "mainS", stroke: "none", opacity: sub(a0, 0.6, 1) });
      [0, 1, 2].forEach(i => seg(g, sT[i], sT[(i + 1) % 3], { color: "main", width: 3, progress: ease(sub(a0, 0.1 + i * 0.15, 0.4 + i * 0.15)) }));
      // 对应边平行
      if (a4 > 0) [0, 1, 2].forEach(i => { if (col[i]) return; const o = sub(a4, i * 0.25, i * 0.25 + 0.35);
        parMark(g, sT[i], sT[(i + 1) % 3], i + 1, { color: "key", opacity: o }); parMark(g, sI[i], sI[(i + 1) % 3], i + 1, { color: "key", opacity: o }); });

      // 标注方向：避开连到这个点的线和坐标轴
      const ax = [pl.sx(0), pl.sy(0)];
      const nbr = (p, own) => { const r = [...own];
        lines.forEach(([u, v]) => { const d = geo.dist(geo.foot(p, u, v), p); if (d < 2){ if (geo.dist(u, p) > 2) r.push(u); if (geo.dist(v, p) > 2) r.push(v); } });
        if (Math.abs(p[1] - ax[1]) < 22){ r.push([p[0] - 50, ax[1]], [p[0] + 50, ax[1]]); }
        if (Math.abs(p[0] - ax[0]) < 22){ r.push([ax[0], p[1] - 50], [ax[0], p[1] + 50]); }
        return r; };
      const lab = (p, name, own, op, fill) => { const fd = freeDir(p, nbr(p, own)); labelPt(g, p, name, { dir: fd.d, dist: fd.gap < 1.6 ? 25 : 19, opacity: op, fill }); };

      // 位似中心
      dot(g, sO, { r: 5.5, color: "key", opacity: a0 });
      lab(sO, b.atO ? "`O`" : "`P`", [], a0, "key");
      // 原图的点
      sT.forEach((p, i) => { dot(g, p, { r: 4.5, color: "main", opacity: a0 }); lab(p, "`" + N0[i] + "`", [sT[(i + 1) % 3], sT[(i + 2) % 3]], sub(a0, 0.5, 1), "main"); });
      // 取对应点：从中心沿连线走过去
      if (a2 > 0) sI.forEach((p, i) => { const t = easeOut(sub(a2, i * 0.22, i * 0.22 + 0.5)); if (t <= 0) return;
        const q = geo.lerp(sO, p, t); dot(g, q, { r: 5, color: "ok" });
        if (t >= 1) lab(p, "`" + N0[i] + "`′", [sI[(i + 1) % 3], sI[(i + 2) % 3]], sub(a2, i * 0.22 + 0.4, i * 0.22 + 0.6), "ok");
        if (s === 2 && t >= 1) pulse(g, p, sub(a2, i * 0.22 + 0.5, i * 0.22 + 0.9), "ok", 8); });

      // 右侧板书
      const X = 614, Y = 70, LH = 30, c = cn, L = [];
      L.push({ t: b.atO ? "位似中心：原点 `O`" : "位似中心：`P`" + pt(b.O), st: 0 }, { t: "位似比 `k` = " + num(kk), st: 0, c: "key" });
      L.push({ t: kk > 0 ? `连接 \`${c}A\`、\`${c}B\`、\`${c}C\`` + (kk < 1 ? "" : " 并延长") : `连接 \`A${c}\`、\`B${c}\`、\`C${c}\` 并延长`, st: 1 });
      L.push({ t: `\`${c}A\`′ : \`${c}A\` = \`${c}B\`′ : \`${c}B\``, st: 2 }, { t: `= \`${c}C\`′ : \`${c}C\` = ${ratio(kk)}`, st: 2, c: "ok" });
      L.push({ t: "△`A`′`B`′`C`′ 与 △`ABC` 位似", st: 3, c: "ok" });
      const pr = ["`A`′`B`′ ∥ `AB`", "`B`′`C`′ ∥ `BC`", "`C`′`A`′ ∥ `CA`"].map((x, i) => col[i] ? x.replace("∥", "与") + " 共线" : x);
      L.push({ t: pr[0] + "，" + pr[1] + "，", st: 4 }, { t: pr[2], st: 4 });
      const i0 = col[0] ? (col[1] ? 2 : 1) : 0, n1 = N0[i0], n2 = N0[(i0 + 1) % 3];
      L.push({ t: `\`${n1}\`′\`${n2}\`′${lenS(geo.dist(b.img[i0], b.img[(i0 + 1) % 3]))}，\`${n1}${n2}\`${lenS(geo.dist(b.tri[i0], b.tri[(i0 + 1) % 3]))}`, st: 4 },
        { t: `\`${n1}\`′\`${n2}\`′ : \`${n1}${n2}\` = ${ratio(kk)}`, st: 4, c: "key" });
      b.tri.forEach((p, i) => L.push({ t: "`" + N0[i] + "`" + pt(p) + " → `" + N0[i] + "`′" + pt(b.img[i]), st: 5 }));
      if (b.atO) L.push({ t: "(`x`, `y`) → (" + coef(kk) + "`x`, " + coef(kk) + "`y`)", st: 5, c: "key" });
      else L.push({ t: "`x`′ = " + aff(b.O[0], kk, "`x`"), st: 5, c: "key" }, { t: "`y`′ = " + aff(b.O[1], kk, "`y`"), st: 5, c: "key" });
      card(g, X, Y, 326, 20 + L.length * LH, { opacity: a0 });
      L.forEach((ln, i) => { const av = vis(s, k, ln.st); if (av <= 0) return; const same = L.filter(z => z.st === ln.st), j = same.indexOf(ln), m = same.length;
        T(g, X + 14, Y + 32 + i * LH, ln.t, { size: 19, fill: ln.c || "ink", weight: ln.c === "key" ? 600 : 400, halo: false, opacity: sub(av, j / (m + 1), (j + 1.5) / (m + 1)) }); });
    }
  };
})());
