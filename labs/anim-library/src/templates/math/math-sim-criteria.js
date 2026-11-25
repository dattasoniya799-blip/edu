/* 相似三角形的判定与性质：标出判定条件 → 把小三角形放大到与大的重合 → 相似 → 对应高、周长之比等于 k，面积之比等于 k² */
JY.register((() => {
  const { S, T, vis, sub, ease, num, rat, fracH, geo, seg, poly, dot, angleMark, rightAngle, labelPt, pulse } = JY;
  const METHODS = ["AA", "SAS", "SSS"], MNAMES = ["两角分别相等", "两边成比例且夹角相等", "三边成比例"];
  const SHAPES = ["acute", "right", "obtuse", "iso"], SNAMES = ["锐角三角形（4，6，5）", "直角三角形（3，5，4）", "钝角三角形（3，7，5）", "等腰三角形（5，6，5）"];
  const SIDES = { acute: [4, 6, 5], right: [3, 5, 4], obtuse: [3, 7, 5], iso: [5, 6, 5] };   // AB、BC、CA
  const BASE = 440, GAP = 90;

  const textW = (s, size) => { let w = 0; for (const ch of String(s).replace(/[`{}_^]/g, "")) w += ch.charCodeAt(0) >= 0x2e80 ? 1 : 0.56; return w * size; };
  const tw = (el, txt, size) => { try { const w = el.getComputedTextLength(); if (w > 0) return w; } catch (e) {} return textW(txt, size); };
  /* 一行式子，居中写在 (cx, y)：字符串照写，[分子, 分母] 写成竖式分数，y 是分数线的高度 */
  function rowC(g, cx, y, items, o = {}){
    const size = o.size || 22, st = { size, fill: o.fill || "ink", weight: o.weight, halo: false };
    const gg = S(g, "g", { opacity: o.opacity }); let x = 0;
    items.forEach(it => {
      if (typeof it === "string"){ const pre = /^\s/.test(it) ? 6 : 0, post = /\s$/.test(it) ? 6 : 0;
        const el = T(gg, x + pre, y + size * 0.35, it.trim(), st); x += pre + tw(el, it.trim(), size) + post; return; }
      const fg = S(gg, "g", {}), a = T(fg, 0, -size * 0.3, it[0], { ...st, anchor: "middle" }), b = T(fg, 0, size * 0.95, it[1], { ...st, anchor: "middle" });
      const w = Math.max(tw(a, it[0], size), tw(b, it[1], size)) + 8;
      fg.setAttribute("transform", `translate(${(x + 3 + w / 2).toFixed(1)} ${y})`);
      S(fg, "line", { x1: -w / 2, y1: 0, x2: w / 2, y2: 0, stroke: o.fill || "ink", "stroke-width": 1.6 });
      x += w + 6;
    });
    gg.setAttribute("transform", `translate(${(cx - x / 2).toFixed(1)} 0)`);
  }
  const V = v => { const r = rat(v, 100); if (r){ let d = r.d; while (d % 2 === 0) d /= 2; while (d % 5 === 0) d /= 5; if (d === 1) return { s: num(v, 4), ex: true }; }
    return { s: num(v, 2), ex: false }; };   // 有限小数写准确值，其余写近似值
  const eqs = v => (v.ex ? " = " : " ≈ ") + v.s;

  function build(P){
    const [c, a, b] = SIDES[P.shape], k = P.k;
    const x = (c * c + a * a - b * b) / (2 * a), y = Math.sqrt(c * c - x * x);
    const m = { B: [0, 0], C: [a, 0], A: [x, y] };
    const x0 = Math.min(0, x), x1 = Math.max(a, x), wS = x1 - x0;
    const u = Math.min((840 - GAP) / ((1 + k) * wS), 320 / (k * y), 70);
    const start = 480 - ((1 + k) * wS * u + GAP) / 2;
    const sm = p => [start + (p[0] - x0) * u, BASE - p[1] * u];
    const bOff = start + wS * u + GAP;
    const bg = p => [bOff + (p[0] - x0) * k * u, BASE - p[1] * k * u];
    const s1 = { A: sm(m.A), B: sm(m.B), C: sm(m.C) }, s2 = { A: bg(m.A), B: bg(m.B), C: bg(m.C) };
    s1.D = geo.foot(s1.A, s1.B, s1.C); s2.D = geo.foot(s2.A, s2.B, s2.C);
    const area = a * y / 2, per = a + b + c;
    const ang = { A: geo.angle(m.B, m.A, m.C), B: geo.angle(m.A, m.B, m.C), C: geo.angle(m.A, m.C, m.B) };
    return { a, b, c, k, h: y, area, per, s1, s2, ang, u };
  }

  return {
    id: "math-sim-criteria", subject: "数学", module: "相似", title: "相似三角形的判定与性质",
    desc: "给出判定方法（两角分别相等 / 两边成比例且夹角相等 / 三边成比例）、三角形形状和相似比 k，标出判定条件，把小三角形放大到与大三角形重合，再讲对应高、周长之比等于 k，面积之比等于 k²。",
    kps: ["相似三角形的判定（两角、两边夹角、三边）", "相似比", "相似三角形对应高的比等于相似比", "相似三角形周长比等于相似比、面积比等于相似比的平方"],
    params: [
      { key: "method", label: "判定方法", values: METHODS, names: MNAMES },
      { key: "shape", label: "三角形形状（AB，BC，CA）", values: SHAPES, names: SNAMES },
      { key: "k", label: "相似比 k（大 : 小）", min: 1.5, max: 3, step: 0.5 } ],
    presets: [
      { name: "两角分别相等", p: { method: "AA", shape: "acute", k: 2 } },
      { name: "两边成比例且夹角相等", p: { method: "SAS", shape: "obtuse", k: 1.5 } },
      { name: "三边成比例", p: { method: "SSS", shape: "right", k: 2 } },
      { name: "等腰三角形，k = 3", p: { method: "AA", shape: "iso", k: 3 } },
      { name: "直角三角形，两边夹角", p: { method: "SAS", shape: "right", k: 2.5 } } ],
    stepNames: ["两个三角形", "标出对应条件", "放大后重合", "得到相似", "对应高之比", "周长与面积比"],
    dur: [1400, 1700, 2200, 1400, 1600, 1800],
    caption(P, s){
      const b = build(P), k = num(P.k), kk = num(P.k * P.k), A2 = "<i>A</i>′<i>B</i>′<i>C</i>′";
      const hS = V(b.h), hB = V(b.h * P.k), aS = V(b.area), aB = V(b.area * P.k * P.k);
      switch (s){
        case 0: return `左边是 △<i>ABC</i>，右边是 △${A2}。用“${MNAMES[METHODS.indexOf(P.method)]}”来判断它们是否相似。`;
        case 1: return P.method === "AA" ? `∠<i>B</i> = ∠<i>B</i>′，∠<i>C</i> = ∠<i>C</i>′，<b>两角分别相等</b>。`
          : P.method === "SAS" ? `<i>A</i>′<i>B</i>′/<i>AB</i> = <i>B</i>′<i>C</i>′/<i>BC</i> = ${k}，且夹角 ∠<i>B</i> = ∠<i>B</i>′：<b>两边成比例且夹角相等</b>。`
          : `<i>A</i>′<i>B</i>′/<i>AB</i> = <i>B</i>′<i>C</i>′/<i>BC</i> = <i>C</i>′<i>A</i>′/<i>CA</i> = ${k}：<b>三边成比例</b>。`;
        case 2: return `把 △<i>ABC</i> 放大到原来的 ${k} 倍，再平移过去，它正好和 △${A2} 重合。`;
        case 3: return `所以 <b>△<i>ABC</i> ∽ △${A2}</b>，依据是“${MNAMES[METHODS.indexOf(P.method)]}”。△${A2} 与 △<i>ABC</i> 的相似比 <i>k</i> = ${k}。`;
        case 4: return `作对应边上的高 <i>AD</i>、<i>A</i>′<i>D</i>′：<i>AD</i>${eqs(hS)}，<i>A</i>′<i>D</i>′${eqs(hB)}，<b>对应高之比等于相似比 ${k}</b>。`;
        default: return `周长是 ${num(b.per)} 和 ${num(b.per * P.k)}，<b>周长比等于相似比 ${k}</b>；面积比是 <b>${kk} = ${k}<sup>2</sup></b>，等于相似比的平方。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { s1, s2 } = b, K = P.k, ks = num(K), M = P.method;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "相似三角形 · " + MNAMES[METHODS.indexOf(M)], { size: 27, fill: "main", weight: 600, halo: false });
      const tri = t => [t.A, t.B, t.C];

      // 面积涂色（最后一步）
      if (a5 > 0){ poly(g, tri(s1), { fill: "mainS", stroke: "none", opacity: sub(a5, 0, 0.4) }); poly(g, tri(s2), { fill: "okS", stroke: "none", opacity: sub(a5, 0.1, 0.5) }); }
      // 两个三角形
      [[s1, "main", 0], [s2, "ok", 0.35]].forEach(([t, col, d]) => {
        seg(g, t.B, t.C, { color: col, width: 3, progress: ease(sub(a0, d, d + 0.25)) });
        seg(g, t.C, t.A, { color: col, width: 3, progress: ease(sub(a0, d + 0.1, d + 0.35)) });
        seg(g, t.A, t.B, { color: col, width: 3, progress: ease(sub(a0, d + 0.2, d + 0.45)) });
      });
      // 对应条件
      if (a1 > 0){
        const o = sub(a1, 0, 0.6);
        const arcR = (deg, big) => (deg < 40 ? 34 : deg < 70 ? 28 : 22) + (big ? 6 : 0);
        const mark = (t, big) => {
          if (M !== "SSS") angleMark(g, t.C, t.B, t.A, { r: arcR(b.ang.B, big), color: "key", fill: "keyS", progress: o });
          if (M === "AA") angleMark(g, t.A, t.C, t.B, { r: arcR(b.ang.C, big), color: "alt", fill: "altS", double: true, progress: o });
        };
        mark(s1, false); mark(s2, true);
        // 边长
        const lo = sub(a1, 0.4, 1) * (1 - a4);
        if (M !== "AA" && lo > 0){
          const sides = M === "SAS" ? [["A", "B", b.c], ["B", "C", b.a]] : [["A", "B", b.c], ["B", "C", b.a], ["C", "A", b.b]];
          [[s1, 1], [s2, K]].forEach(([t, f]) => { const G = geo.centroid(tri(t));
            sides.forEach(([p, q, L]) => { const m = geo.mid(t[p], t[q]), u = geo.unit(geo.sub(t[q], t[p])); let n = [-u[1], u[0]]; if (geo.dot(n, geo.sub(G, m)) > 0) n = [-n[0], -n[1]];
              const txt = num(L * f), w = textW(txt, 18), d = 9 + Math.abs(n[0]) * w / 2 + Math.abs(n[1]) * 9;
              T(g, m[0] + n[0] * d, m[1] + n[1] * d + 6, txt, { size: 18, anchor: "middle", fill: "key", opacity: lo }); }); });
        }
      }
      // 放大、平移过去
      if (a2 > 0 && s === 2){
        const t = ease(sub(a2, 0.1, 0.85)), f = 1 + (K - 1) * t, B0 = geo.lerp(s1.B, s2.B, t);
        const q = p => geo.add(B0, geo.mul(geo.sub(p, s1.B), f));
        poly(g, [q(s1.A), q(s1.B), q(s1.C)], { fill: "mainS", fillOpacity: 0.55, stroke: "main", width: 2.6, dash: "8 6" });
        if (a2 > 0.85) pulse(g, s2.A, sub(a2, 0.85, 1), "ok", 10);
      }
      // 相似号
      if (a3 > 0){ const mx = (Math.max(s1.B[0], s1.C[0], s1.A[0]) + Math.min(s2.B[0], s2.C[0], s2.A[0])) / 2;
        T(g, mx, BASE - 40, "∽", { size: 44, anchor: "middle", fill: "key", weight: 600, opacity: a3 }); }
      // 对应高
      if (a4 > 0) [s1, s2].forEach((t, i) => { const o = sub(a4, i * 0.3, i * 0.3 + 0.5);
        seg(g, t.A, t.D, { color: "aux", width: 2.2, dash: true, progress: ease(o) });
        if (o >= 1) rightAngle(g, t.A, t.D, t.C, { size: i ? 12 : 10 }); });

      // 顶点和标注
      [[s1, ""], [s2, "′"]].forEach(([t, pr]) => { const G = geo.centroid(tri(t));
        ["A", "B", "C"].forEach(n => { dot(g, t[n], { r: 4, opacity: a0 }); labelPt(g, t[n], "`" + n + "`" + pr, { away: G, dist: 20, opacity: a0 }); });
        if (a4 > 0) { dot(g, t.D, { r: 3.5, opacity: a4 }); labelPt(g, t.D, "`D`" + pr, { dir: [0, 1], dist: 18, opacity: a4 }); } });

      // 下方的式子：每一步换一行新的，前一步的淡出
      const y1 = 508, y2 = 556, F = (p, q) => [p, q];
      const bot = (st, fn) => { const av = vis(s, k, st), nx = vis(s, k, st + 1); const o = sub(av, 0.3, 0.8) * (1 - nx); if (o > 0) fn(o); };
      bot(1, o => {
        if (M === "AA") rowC(g, 480, y1, ["∠`B` = ∠`B`′，∠`C` = ∠`C`′"], { opacity: o });
        else if (M === "SAS") rowC(g, 480, y1, [F("`A`′`B`′", "`AB`"), " = ", F(num(b.c * K), num(b.c)), " = ", F("`B`′`C`′", "`BC`"), " = ", F(num(b.a * K), num(b.a)), " = " + ks + "，∠`B` = ∠`B`′"], { opacity: o });
        else rowC(g, 480, y1, [F("`A`′`B`′", "`AB`"), " = ", F(num(b.c * K), num(b.c)), "， ", F("`B`′`C`′", "`BC`"), " = ", F(num(b.a * K), num(b.a)), "， ", F("`C`′`A`′", "`CA`"), " = ", F(num(b.b * K), num(b.b)), " = " + ks], { opacity: o });
        rowC(g, 480, y2, [MNAMES[METHODS.indexOf(M)]], { opacity: o, fill: "key", weight: 600 });
      });
      bot(2, o => rowC(g, 480, y2, ["△`ABC` 放大到 " + ks + " 倍 → 与 △`A`′`B`′`C`′ 重合"], { opacity: o, fill: "main", weight: 600 }));
      bot(3, o => { rowC(g, 480, y1, ["∴ △`ABC` ∽ △`A`′`B`′`C`′（" + MNAMES[METHODS.indexOf(M)] + "）"], { opacity: o, fill: "key", weight: 600 });
        rowC(g, 480, y2, ["相似比 `k` = " + ks], { opacity: o, fill: "key" }); });
      bot(4, o => { const hS = V(b.h), hB = V(b.h * K);
        rowC(g, 480, y1, ["`AD`" + eqs(hS) + "，`A`′`D`′" + eqs(hB)], { opacity: o });
        rowC(g, 480, y2, ["对应高之比 ", F("`A`′`D`′", "`AD`"), " = " + ks + " = `k`"], { opacity: o, fill: "key", weight: 600 }); });
      if (a5 > 0){ const o = sub(a5, 0.3, 0.8), aS = V(b.area), aB = V(b.area * K * K);
        rowC(g, 480, y1, ["周长比 = " + num(b.per * K) + " : " + num(b.per) + " = " + ks + " = `k`"], { opacity: o, fill: "key", weight: 600 });
        rowC(g, 480, y2, ["面积比 = " + num(K * K) + " = " + ks + "^{2} = `k`^{2}（`S`" + eqs(aS) + "，`S`′" + eqs(aB) + "）"], { opacity: sub(a5, 0.5, 1), fill: "key", weight: 600 }); }
    }
  };
})());
