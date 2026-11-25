/* 溶解度曲线：两条曲线（课本数据或题目里的甲、乙、丙），读点、交点、比较、点的位置、结晶方法、饱和溶液的质量分数 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, dot, seg, pulse } = JY;
  // 0、10、…、100 ℃ 的溶解度（g）。硝酸钾、氯化钠、氯化铵取人教版课本表 9-1；甲、乙、丙是题目里常见的示意曲线
  const SUB = {
    KNO3: { name: "硝酸钾", f: "KNO_{3}", S: [13.3, 20.9, 31.6, 45.8, 63.9, 85.5, 110, 138, 169, 202, 246], cry: "降温", real: true },
    NaCl: { name: "氯化钠", f: "NaCl", S: [35.7, 35.8, 36.0, 36.3, 36.6, 37.0, 37.3, 37.8, 38.4, 39.0, 39.8], cry: "蒸发", real: true },
    NH4Cl: { name: "氯化铵", f: "NH_{4}Cl", S: [29.4, 33.3, 37.2, 41.4, 45.8, 50.4, 55.2, 60.2, 65.6, 71.3, 77.3], cry: "降温", real: true },
    A: { name: "甲", f: "甲", S: [10, 15, 22, 30, 40, 51, 64, 78, 94, 111, 130], cry: "降温" },
    B: { name: "乙", f: "乙", S: [32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52], cry: "蒸发" },
    C: { name: "丙", f: "丙", S: [30, 26, 22, 19, 16, 14, 12, 10, 8, 7, 6], cry: "升温" }
  };
  const PAIRS = { KNO3_NaCl: ["KNO3", "NaCl"], NH4Cl_NaCl: ["NH4Cl", "NaCl"], KNO3_NH4Cl: ["KNO3", "NH4Cl"], A_B: ["A", "B"], A_C: ["A", "C"] };
  /* 单调三次插值（Fritsch–Carlson），曲线光滑且不会在两个数据点之间“鼓包” */
  function interp(ys){
    const n = ys.length, h = 10, d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / h);
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++){ if (d[i] === 0){ m[i] = m[i + 1] = 0; continue; }
      const a = m[i] / d[i], b = m[i + 1] / d[i], r = a * a + b * b; if (r > 9){ const t = 3 / Math.sqrt(r); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; } }
    return x => { const i = clamp(Math.floor(x / h), 0, n - 2), t = (x - i * h) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1]; };
  }
  const fS = (d, v) => d.real ? (v < 100 ? v.toFixed(1) : num(v, 1)) : num(v, 1);
  function build(P){
    const [ka, kb] = PAIRS[P.pair], a = SUB[ka], b = SUB[kb], fa = interp(a.S), fb = interp(b.S), t = P.t, i = Math.round(t / 10);
    const Sa = a.S[i], Sb = b.S[i];
    // 交点：先在表里找符号改变的区间，再在插值曲线上二分
    let cross = null;
    for (let j = 0; j < 10 && !cross; j++){ const u = a.S[j] - b.S[j], v = a.S[j + 1] - b.S[j + 1];
      if (Math.abs(u) < 1e-9) cross = { t: j * 10, S: a.S[j], exact: true };
      else if (u * v < 0){ let lo = j * 10, hi = lo + 10; for (let q = 0; q < 50; q++){ const mid = (lo + hi) / 2; ((fa(mid) - fb(mid)) * u > 0) ? lo = mid : hi = mid; }
        cross = { t: (lo + hi) / 2, S: fa((lo + hi) / 2), lo: j * 10, hi: j * 10 + 10, exact: false }; } }
    if (!cross && Math.abs(a.S[10] - b.S[10]) < 1e-9) cross = { t: 100, S: a.S[10], exact: true };
    const maxS = Math.max(...a.S, ...b.S), step = maxS > 150 ? 50 : 20, ymax = Math.ceil(maxS / step) * step;
    const cmp = Math.abs(Sa - Sb) < 1e-9 ? 0 : Sa > Sb ? 1 : -1;
    const pl = JY.plane({ xmin: 0, xmax: 100, ymin: 0, ymax, box: [90, 92, 540, 530], equal: false, tickX: 10, tickY: step });
    // A 在曲线 a 上方、B 在下方；都要离另一条曲线远一些，免得落在它上面
    const pick = (sign, list) => { for (const f of list){ const y = Sa + sign * f * ymax; if (y > ymax * 0.03 && y < ymax * 0.97 && Math.abs(y - Sb) > ymax * 0.06) return y; }
      return sign > 0 ? Sa + ymax * 0.12 : Sa * 0.5; };
    const yA = pick(1, [0.12, 0.18, 0.08, 0.24]), yB = pick(-1, [0.12, 0.08, 0.18, 0.05]);
    return { a, b, fa, fb, t, Sa, Sb, cross, ymax, step, cmp, pl, pA: [t, yA], pB: [t, yB], wa: Sa / (100 + Sa), wb: Sb / (100 + Sb) };
  }
  const pct = w => (w * 100).toFixed(1) + "%";
  return {
    id: "chem-solubility-curve", subject: "化学", module: "溶液", title: "溶解度曲线",
    desc: "画两种物质的溶解度曲线（硝酸钾、氯化钠、氯化铵用课本数据，或题目里的甲、乙、丙示意曲线），在给定温度下读溶解度、看交点、比大小、判断点表示的溶液是否饱和、选结晶方法、算饱和溶液的溶质质量分数。",
    kps: ["溶解度曲线的意义", "曲线交点的含义", "比较不同物质的溶解度", "饱和溶液与不饱和溶液的判断", "降温结晶与蒸发结晶", "饱和溶液的溶质质量分数"],
    params: [
      { key: "pair", label: "两种物质", values: ["KNO3_NaCl", "NH4Cl_NaCl", "KNO3_NH4Cl", "A_B", "A_C"],
        names: ["硝酸钾与氯化钠", "氯化铵与氯化钠", "硝酸钾与氯化铵", "甲与乙（示意）", "甲与丙（示意，丙像氢氧化钙）"] },
      { key: "t", label: "温度 t", min: 10, max: 90, step: 10, unit: "℃" } ],
    presets: [
      { name: "硝酸钾与氯化钠", p: { pair: "KNO3_NaCl", t: 60 } },
      { name: "低温时氯化钠更大", p: { pair: "KNO3_NaCl", t: 10 } },
      { name: "氯化铵与氯化钠", p: { pair: "NH4Cl_NaCl", t: 40 } },
      { name: "甲、乙在交点温度", p: { pair: "A_B", t: 40 } },
      { name: "甲与丙（丙随温度升高而减小）", p: { pair: "A_C", t: 50 } } ],
    stepNames: ["坐标轴", "读溶解度", "交点", "比较大小", "点的位置", "结晶方法", "质量分数"],
    caption(P, s){
      const B = build(P), a = B.a, b = B.b, t = B.t, c = B.cross;
      switch (s){
        case 0: return `溶解度曲线的横轴是温度（℃），纵轴是溶解度（g）。曲线表示溶解度随温度变化的情况。`;
        case 1: return `曲线上的点表示某温度下的溶解度：${t} ℃ 时，${a.name}的溶解度是 ${fS(a, B.Sa)} g，${b.name}是 ${fS(b, B.Sb)} g。`;
        case 2: return !c ? `这两条曲线没有交点。` : c.exact ? `两条曲线交于点 <i>P</i>：<b>${c.t} ℃ 时${a.name}、${b.name}的溶解度相等</b>，都是 ${fS(a, c.S)} g。`
          : `两条曲线交于点 <i>P</i>（在 ${c.lo} ℃～${c.hi} ℃ 之间）：<b>这一温度下两种物质的溶解度相等</b>，约 ${num(c.S, 0)} g。`;
        case 3: return B.cmp === 0 ? `${t} ℃ 时两者的溶解度<b>相等</b>。比较溶解度大小，一定要指明温度。`
          : `${t} ℃ 时，<b>${(B.cmp > 0 ? a : b).name}的溶解度大于${(B.cmp > 0 ? b : a).name}</b>。比较溶解度大小，一定要指明温度。`;
        case 4: return `<i>A</i> 点在${a.name}曲线上方，表示<b>饱和溶液且有固体剩余</b>；<i>B</i> 点在曲线下方，表示<b>不饱和溶液</b>。`;
        case 5: { const w = d => d.cry === "降温" ? `${d.name}的溶解度受温度影响大，用<b>降温结晶</b>` : d.cry === "蒸发" ? `${d.name}受温度影响小，用<b>蒸发结晶</b>` : `${d.name}的溶解度随温度升高而减小，用<b>升温结晶</b>`;
          return `${w(a)}；${w(b)}。`; }
        default: return `饱和溶液的溶质质量分数 = <i>S</i> ÷ (100 g + <i>S</i>) × 100%：${t} ℃ 时${a.name}约 ${pct(B.wa)}，${b.name}约 ${pct(B.wb)}。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), pl = B.pl, a = B.a, b = B.b, t = B.t;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
      T(g, 24, 38, "溶解度曲线", { size: 27, fill: "main", weight: 600, halo: false });
      // 坐标系
      pl.grid(g, { stepX: 10, stepY: B.step / 2, opacity: sub(a0, 0, 0.3) });
      const busyY = [], busyX = [];
      if (a1 > 0) [pl.sy(B.Sa), pl.sy(B.Sb)].forEach(y => busyY.push(y - 7, y, y + 7));
      if (a2 > 0 && B.cross){ busyX.push([pl.sx(B.cross.t) - 12, pl.sx(B.cross.t) + 12]); }
      pl.axes(g, { progress: sub(a0, 0, 0.4), xName: "", yName: "", origin: false, busyY, busyX });
      T(g, pl.sx(0) - 8, pl.sy(0) + 21, "0", { size: 16, anchor: "end", fill: "aux" });
      T(g, pl.sx(0) + 12, pl.Y0 - 14, "溶解度/g", { size: 19, opacity: sub(a0, 0.2, 0.5) });
      T(g, pl.X1 + 30, pl.sy(0) + 7, "温度/℃", { size: 19, opacity: sub(a0, 0.2, 0.5) });
      // 两条曲线
      const ca = "main", cb = "ok";
      pl.plot(g, B.fa, { color: ca, progress: sub(a0, 0.3, 0.8), from: 0, to: 100 });
      pl.plot(g, B.fb, { color: cb, progress: sub(a0, 0.45, 0.95), from: 0, to: 100 });
      { let ya = pl.sy(a.S[10]), yb = pl.sy(b.S[10]); const lim = pl.sy(0) - 34;
        ya = Math.min(ya, lim); yb = Math.min(yb, lim);
        if (Math.abs(ya - yb) < 26){ const m = (ya + yb) / 2, up = ya < yb || (ya === yb) ? -1 : 1; ya = m + up * 13; yb = m - up * 13; if (Math.max(ya, yb) > lim){ const d = Math.max(ya, yb) - lim; ya -= d; yb -= d; } }
        const op = sub(a0, 0.8, 1);
        T(g, pl.X1 + 8, ya + 7, a.name, { size: 20, fill: ca, weight: 600, opacity: op });
        T(g, pl.X1 + 8, yb + 7, b.name, { size: 20, fill: cb, weight: 600, opacity: op }); }
      // 第 2 步：温度 t 处读数
      const X = pl.sx(t), Ya = pl.sy(B.Sa), Yb = pl.sy(B.Sb);
      if (a1 > 0){
        seg(g, [X, pl.sy(0)], [X, Math.min(Ya, Yb)], { color: "aux", width: 2, dash: "6 6", progress: ease(sub(a1, 0, 0.4)) });
        const p2 = sub(a1, 0.3, 0.8);
        if (p2 > 0){
          seg(g, [X, Ya], [pl.sx(0), Ya], { color: ca, width: 1.6, dash: "5 6", opacity: 0.8, progress: ease(p2) });
          if (B.cmp !== 0) seg(g, [X, Yb], [pl.sx(0), Yb], { color: cb, width: 1.6, dash: "5 6", opacity: 0.8, progress: ease(p2) });
        }
        const op = sub(a1, 0.6, 1);
        if (B.cmp === 0) T(g, pl.sx(0) - 8, Ya + 6, fS(a, B.Sa), { size: 16, anchor: "end", fill: "ink", weight: 600, opacity: op });
        else { let la = Ya + 6, lb = Yb + 6; if (Math.abs(la - lb) < 18){ const m = (la + lb) / 2, up = la < lb ? -1 : 1; la = m + up * 9; lb = m - up * 9; }
          T(g, pl.sx(0) - 8, la, fS(a, B.Sa), { size: 16, anchor: "end", fill: ca, weight: 600, opacity: op });
          T(g, pl.sx(0) - 8, lb, fS(b, B.Sb), { size: 16, anchor: "end", fill: cb, weight: 600, opacity: op }); }
        T(g, X, pl.sy(0) + 22, String(t), { size: 16, anchor: "middle", fill: "ink", weight: 600, opacity: op });
      }
      // 第 3 步：交点
      if (a2 > 0 && B.cross){
        const C = pl.P([B.cross.t, B.cross.S]);
        seg(g, C, [C[0], pl.sy(0)], { color: "key", width: 1.6, dash: "4 5", progress: ease(sub(a2, 0.3, 0.8)) });
        dot(g, C, { r: 6, color: "key", opacity: sub(a2, 0, 0.3) });
        if (s === 2) pulse(g, C, a2, "key", 8);
        // 名字放在离 A、B 和读数点最远的一角
        const obs = [pl.P(B.pA), pl.P(B.pB), [X, Ya], [X, Yb]], cand = [[-14, -14, "end"], [14, -14, "start"], [14, 24, "start"], [-14, 24, "end"]];
        let best = cand[0], bs = -1;
        cand.forEach((c, i) => { const cx = C[0] + c[0] + (c[2] === "end" ? -6 : 6), cy = C[1] + c[1] - 7, sc = Math.min(...obs.map(o => Math.hypot(o[0] - cx, o[1] - cy))) - i * 4;
          if (sc > bs){ bs = sc; best = c; } });
        T(g, C[0] + best[0], C[1] + best[1], "`P`", { size: 21, anchor: best[2], fill: "key", weight: 600, opacity: sub(a2, 0.3, 0.7) });
      }
      // 第 4 步：比较
      if (a3 > 0 && B.cmp !== 0){
        const hi = Math.min(Ya, Yb), lo = Math.max(Ya, Yb);
        S(g, "line", { x1: X, y1: lo, x2: X, y2: lerp(lo, hi, ease(sub(a3, 0, 0.6))), stroke: "key", "stroke-width": 4, "stroke-linecap": "round", opacity: 0.75 });
      }
      // 读数的点画在最上面
      if (a1 > 0){ const op = sub(a1, 0.3, 0.6); dot(g, [X, Ya], { r: 5.5, color: ca, opacity: op }); dot(g, [X, Yb], { r: 5.5, color: cb, opacity: op });
        if (s === 3 && B.cmp !== 0) pulse(g, B.cmp > 0 ? [X, Ya] : [X, Yb], a3, "key", 8); }
      // 第 5 步：曲线上方、下方的点
      if (a4 > 0){
        const A = pl.P(B.pA), Bp = pl.P(B.pB), oa = sub(a4, 0, 0.4), ob = sub(a4, 0.4, 0.8);
        dot(g, A, { r: 6, hollow: true, color: "alt", opacity: oa }); dot(g, Bp, { r: 6, hollow: true, color: "alt", opacity: ob });
        T(g, A[0] + 12, A[1] + 7, "`A`", { size: 20, fill: "alt", weight: 600, opacity: oa });
        T(g, Bp[0] + 12, Bp[1] + 7, "`B`", { size: 20, fill: "alt", weight: 600, opacity: ob });
      }
      // 右侧板书：逐步累积
      const PX0 = 652; let y = 118;
      const line = (txt, o, op, size = 18) => { if (op > 0) T(g, PX0 + (o.ind || 0), y, txt, { size, fill: o.c || "ink", weight: o.w || 400, halo: false, opacity: op }); y += o.h || 29; };
      const gap = () => { y += 9; };
      const fa = a.f, fb = b.f;
      { const op = sub(a0, 0.7, 1);
        [[ca, a], [cb, b]].forEach(([c, d]) => { if (op > 0) S(g, "line", { x1: PX0, y1: y - 6, x2: PX0 + 30, y2: y - 6, stroke: c, "stroke-width": 3.6, opacity: op });
          line(d.real ? `${d.name}（${d.f}）` : d.name, { ind: 40, c, w: 600 }, op); }); gap(); }
      line(`${t} ℃ 时的溶解度`, { c: "aux" }, sub(a1, 0.5, 1), 17);
      line(B.cmp === 0 ? `${fa}、${fb} 都是 ${fS(a, B.Sa)} g` : `${fa}：${fS(a, B.Sa)} g　${fb}：${fS(b, B.Sb)} g`, {}, sub(a1, 0.6, 1)); gap();
      const c = B.cross;
      line("交点 `P`：溶解度相等", { c: "key", w: 600 }, sub(a2, 0.4, 1));
      line(!c ? "（没有交点）" : c.exact ? `${c.t} ℃ 时都是 ${fS(a, c.S)} g` : `${c.lo}～${c.hi} ℃ 之间，约 ${num(c.S, 0)} g`, {}, sub(a2, 0.5, 1)); gap();
      line(B.cmp === 0 ? `${t} ℃：${fa} = ${fb}` : `${t} ℃：${fa} ${B.cmp > 0 ? ">" : "<"} ${fb}`, { w: 600 }, sub(a3, 0.4, 1)); gap();
      line("`A`（上方）：饱和，有固体剩余", { c: "alt" }, sub(a4, 0.2, 0.6));
      line("`B`（下方）：不饱和溶液", { c: "alt" }, sub(a4, 0.6, 1)); gap();
      const cr = d => d.cry === "降温" ? "降温结晶" : d.cry === "蒸发" ? "蒸发结晶" : "升温结晶";
      line(`${fa}：${cr(a)}`, { c: ca, w: 600 }, sub(a5, 0, 0.5));
      line(`${fb}：${cr(b)}`, { c: cb, w: 600 }, sub(a5, 0.4, 0.9)); gap();
      line("饱和溶液 `w` = `S` ÷ (100 + `S`)", { c: "aux" }, sub(a6, 0, 0.5), 17);
      line(`${fa} ≈ ${pct(B.wa)}　${fb} ≈ ${pct(B.wb)}`, { w: 600 }, sub(a6, 0.4, 1));
    }
  };
})());
