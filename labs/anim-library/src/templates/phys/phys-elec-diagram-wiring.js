/* 电路图与实物图：左边实物连接图，右边按电流方向一步步画出对应的电路图 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, geo, pulse } = JY;

  /* ---------- 电路图符号（国标） ---------- */
  const HALF = { bat: 5, bulb: 14, A: 17, V: 17, sw: 20 };
  // c: { t, at, rot }。rot=0 横放（电源正极在右），90 竖放（电源正极在下）
  function dsym(g, c, o = {}){
    const col = o.color || "ink", sc = o.scale == null ? 1 : o.scale;
    if (sc <= 0) return;
    const gg = S(g, "g", { opacity: o.opacity, transform: `translate(${c.at[0]} ${c.at[1]}) rotate(${c.rot || 0}) scale(${sc})` });
    if (o.hl > 0) S(gg, "rect", { x: -27, y: -27, width: 54, height: 54, rx: 10, fill: "keyS", stroke: "key", "stroke-width": 1.6, opacity: o.hl });
    if (c.t === "bat"){
      S(gg, "rect", { x: -4, y: -3, width: 8, height: 6, fill: "bg" });
      S(gg, "line", { x1: 5, y1: -17, x2: 5, y2: 17, stroke: col, "stroke-width": 2.6 });
      S(gg, "line", { x1: -5, y1: -9, x2: -5, y2: 9, stroke: col, "stroke-width": 6 });
    } else if (c.t === "bulb"){
      S(gg, "circle", { cx: 0, cy: 0, r: 14, fill: "bg", stroke: col, "stroke-width": 2.6 });
      S(gg, "line", { x1: -9.9, y1: -9.9, x2: 9.9, y2: 9.9, stroke: col, "stroke-width": 2.2 });
      S(gg, "line", { x1: -9.9, y1: 9.9, x2: 9.9, y2: -9.9, stroke: col, "stroke-width": 2.2 });
    } else if (c.t === "sw"){
      S(gg, "line", { x1: -20, y1: 0, x2: 15.5, y2: -19, stroke: col, "stroke-width": 2.6, "stroke-linecap": "round" });
      S(gg, "circle", { cx: -20, cy: 0, r: 3.4, fill: col });
      S(gg, "circle", { cx: 20, cy: 0, r: 3.4, fill: col });
    } else {
      S(gg, "circle", { cx: 0, cy: 0, r: 17, fill: "bg", stroke: col, "stroke-width": 2.6 });
    }
    if (c.t === "A" || c.t === "V") T(g, c.at[0], c.at[1] + 7, c.t, { size: 21 * sc, anchor: "middle", fill: col, opacity: o.opacity, halo: false, weight: 600 });
  }
  /* 折线：去掉两端被元件占住的部分，progress 画出一部分 */
  function trim(pts, a, b){
    const p = pts.map(q => q.slice()), n = p.length;
    if (a){ const u = geo.unit(geo.sub(p[1], p[0])); p[0] = geo.add(p[0], geo.mul(u, a)); }
    if (b){ const u = geo.unit(geo.sub(p[n - 2], p[n - 1])); p[n - 1] = geo.add(p[n - 1], geo.mul(u, b)); }
    return p;
  }
  function part(pts, t){
    const L = []; let tot = 0; for (let i = 1; i < pts.length; i++){ const l = geo.dist(pts[i - 1], pts[i]); L.push(l); tot += l; }
    let left = tot * clamp(t, 0, 1); const out = [pts[0]];
    for (let i = 1; i < pts.length && left > 0; i++){ if (left >= L[i - 1]){ out.push(pts[i]); left -= L[i - 1]; } else { out.push(geo.lerp(pts[i - 1], pts[i], left / L[i - 1])); left = 0; } }
    return out;
  }
  const pline = (g, pts, o) => S(g, "polyline", { points: pts.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), fill: "none", stroke: o.color || "ink",
    "stroke-width": o.width || 2.6, "stroke-linejoin": "round", "stroke-linecap": "round", opacity: o.opacity });
  function head(g, p, u, color, s = 9){
    const v = [-u[1], u[0]], tip = geo.add(p, geo.mul(u, s));
    S(g, "polygon", { points: [tip, geo.add(geo.sub(p, geo.mul(u, s * 0.6)), geo.mul(v, s * 0.75)), geo.add(geo.sub(p, geo.mul(u, s * 0.6)), geo.mul(v, -s * 0.75))].map(q => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" "), fill: color });
  }

  /* ---------- 实物 ---------- */
  const METER = { A: ["−", "0.6", "3"], V: ["−", "3", "15"] };
  function terms(c){
    const [x, y] = c.c;
    if (c.t === "bat") return { "-": [[x - 85, y], [-1, 0]], "+": [[x + 85, y], [1, 0]] };
    if (c.t === "bulb") return { l: [[x - 38, y], [-1, 0.5]], r: [[x + 38, y], [1, 0.5]] };
    if (c.t === "sw") return { l: [[x - 46, y], [-1, 0]], r: [[x + 46, y], [1, 0]] };
    return { "-": [[x - 30, y + 44], [0, 1]], lo: [[x, y + 44], [0, 1]], hi: [[x + 30, y + 44], [0, 1]] };
  }
  const BOX = { bat: [-92, -26, 184, 52], bulb: [-46, -50, 92, 82], sw: [-52, -42, 104, 74], A: [-52, -41, 104, 98], V: [-52, -41, 104, 98] };
  function phys(g, c, o = {}){
    const [x, y] = c.c, hl = o.hl || 0;
    if (hl > 0){ const b = BOX[c.t]; S(g, "rect", { x: x + b[0], y: y + b[1], width: b[2], height: b[3], rx: 12, fill: "keyS", stroke: "key", "stroke-width": 2, opacity: hl }); }
    const gg = S(g, "g", { opacity: o.opacity });
    const knob = (p, f = "ink") => S(gg, "circle", { cx: p[0], cy: p[1], r: 5.5, fill: f, stroke: "ink", "stroke-width": 1.6 });
    if (c.t === "bat"){
      S(gg, "rect", { x: x - 76, y: y - 22, width: 152, height: 44, rx: 6, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
      [-1, 1].forEach(s => { S(gg, "rect", { x: x + s * 36 - 31, y: y - 13, width: 62, height: 26, rx: 5, fill: "obj", stroke: "ink", "stroke-width": 1.8 });
        S(gg, "rect", { x: x + s * 36 + 31, y: y - 5, width: 4, height: 10, fill: "ink" }); });
      knob([x - 85, y]); knob([x + 85, y], "key");
      T(gg, x - 85, y - 15, "−", { size: 20, anchor: "middle", weight: 600 });
      T(gg, x + 85, y - 15, "+", { size: 20, anchor: "middle", weight: 600, fill: "key" });
    } else if (c.t === "bulb"){
      S(gg, "rect", { x: x - 34, y: y - 9, width: 68, height: 18, rx: 4, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
      S(gg, "rect", { x: x - 8, y: y - 17, width: 16, height: 9, fill: "aux" });
      S(gg, "circle", { cx: x, cy: y - 33, r: 16, fill: "bg", stroke: "ink", "stroke-width": 2.2 });
      S(gg, "polyline", { points: `${x - 5},${y - 18} ${x - 5},${y - 32} ${x - 2.5},${y - 36} ${x},${y - 32} ${x + 2.5},${y - 36} ${x + 5},${y - 32} ${x + 5},${y - 18}`, fill: "none", stroke: "ink", "stroke-width": 1.4 });
      knob([x - 38, y]); knob([x + 38, y]);
      T(gg, x, y + 33, c.n, { size: 20, anchor: "middle" });
    } else if (c.t === "sw"){
      S(gg, "rect", { x: x - 40, y: y - 7, width: 80, height: 14, rx: 4, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
      S(gg, "rect", { x: x + 18, y: y - 19, width: 9, height: 12, fill: "none", stroke: "ink", "stroke-width": 2 });
      S(gg, "line", { x1: x - 24, y1: y - 9, x2: x + 10, y2: y - 36, stroke: "ink", "stroke-width": 3.4, "stroke-linecap": "round" });
      S(gg, "circle", { cx: x - 24, cy: y - 9, r: 3.5, fill: "ink" });
      S(gg, "circle", { cx: x + 12, cy: y - 37, r: 4.5, fill: "aux" });
      knob([x - 46, y]); knob([x + 46, y]);
      T(gg, x, y + 30, c.n, { size: 20, anchor: "middle" });
    } else {
      S(gg, "rect", { x: x - 46, y: y - 35, width: 92, height: 70, rx: 8, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
      S(gg, "path", { d: `M${x - 26} ${y - 3} A30 30 0 0 1 ${x + 26} ${y - 3}`, fill: "none", stroke: "ink", "stroke-width": 1.6 });
      for (let i = 0; i <= 6; i++){ const a = geo.rad(-150 + 20 * i), p = [x + 30 * Math.cos(a), y + 12 + 30 * Math.sin(a)], q = [x + 25 * Math.cos(a), y + 12 + 25 * Math.sin(a)];
        S(gg, "line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: "ink", "stroke-width": 1.2 }); }
      S(gg, "line", { x1: x, y1: y + 12, x2: x - 24, y2: y - 2, stroke: "key", "stroke-width": 1.8 });
      T(gg, x, y + 8, c.t, { size: 17, anchor: "middle", weight: 600, halo: false });
      const lab = METER[c.t]; [-30, 0, 30].forEach((dx, i) => { T(gg, x + dx, y + 30, lab[i], { size: 15, anchor: "middle", halo: false }); knob([x + dx, y + 44], i === 0 ? "ink" : "bg"); });
    }
  }
  /* 实物导线：两个接线柱之间的三次曲线 */
  function wireCurve(cir, w){
    const tp = id => { const [c, t] = id.split("."); const tt = terms(cir.ph[c])[t === "+" || t === "-" ? t : t]; return tt; };
    const [p, dp] = tp(w[0]), [q, dq] = tp(w[1]), d = geo.dist(p, q), L = w[2] || clamp(d * 0.45, 34, 110), L2 = w[3] || L;
    if (Array.isArray(w[2])) return [p, w[2], w[3], q];                     // 直接给出两个控制点
    return [p, geo.add(p, geo.mul(geo.unit(dp), L)), geo.add(q, geo.mul(geo.unit(dq), L2)), q];
  }
  const bez = (b, t) => { const m = 1 - t; return [0, 1].map(i => m * m * m * b[0][i] + 3 * m * m * t * b[1][i] + 3 * m * t * t * b[2][i] + t * t * t * b[3][i]); };
  const bezD = b => `M${b[0][0]} ${b[0][1]} C${b[1][0]} ${b[1][1]} ${b[2][0]} ${b[2][1]} ${b[3][0]} ${b[3][1]}`;
  const termPt = (cir, id) => { const [c, t] = id.split("."); return terms(cir.ph[c])[t][0]; };

  /* ---------- 四个电路 ---------- */
  // ph：实物；pw：实物导线 [接线柱, 接线柱, 控制长度?]；dc：电路图符号；items：从正极出发依次画出的导线和元件；ret：回到负极；nodes：分支点、汇合点
  const CIR = {
    series: { name: "两灯串联", order: "开关 S → 灯 L<sub>1</sub> → 灯 L<sub>2</sub>",
      ph: { B: { t: "bat", c: [240, 505] }, S: { t: "sw", c: [385, 345], n: "S" }, L1: { t: "bulb", c: [330, 200], n: "`L`_{1}" }, L2: { t: "bulb", c: [140, 200], n: "`L`_{2}" } },
      pw: [["B.+", "S.r", 70, 60], ["S.l", "L1.r", 50, 70], ["L1.l", "L2.r", 40, 40], ["L2.l", "B.-", 60, 70]],
      dc: { B: { t: "bat", at: [730, 470], rot: 0 }, S: { t: "sw", at: [900, 325], rot: 90, n: "`S`", lab: [930, 332] },
        L1: { t: "bulb", at: [815, 180], n: "`L`_{1}", lab: [815, 152] }, L2: { t: "bulb", at: [645, 180], n: "`L`_{2}", lab: [645, 152] } },
      items: [{ w: [[730, 470], [900, 470], [900, 325]], a: "B", b: "S", ph: [0] }, { c: "S" }, { w: [[900, 325], [900, 180], [815, 180]], a: "S", b: "L1", ph: [1] }, { c: "L1" },
        { w: [[815, 180], [645, 180]], a: "L1", b: "L2", ph: [2] }, { c: "L2" }],
      ret: { w: [[645, 180], [560, 180], [560, 470], [730, 470]], a: "L2", b: "B", ph: [3] }, nodes: [] },
    parallelS: { name: "两灯并联（支路开关）", order: "干路开关 S → 分成两路：S<sub>1</sub> → L<sub>1</sub>；L<sub>2</sub>",
      ph: { B: { t: "bat", c: [240, 505] }, S: { t: "sw", c: [385, 405], n: "S" }, S1: { t: "sw", c: [360, 165], n: "`S`_{1}" }, L1: { t: "bulb", c: [150, 165], n: "`L`_{1}" }, L2: { t: "bulb", c: [250, 300], n: "`L`_{2}" } },
      pw: [["B.+", "S.r", 60, 50], ["S.l", "S1.r", 60, 120], ["S.l", "L2.r", 50, 50], ["S1.l", "L1.r", 40, 40], ["L1.l", "L2.l", 50, 60], ["L2.l", "B.-", 60, 80]],
      dc: { B: { t: "bat", at: [730, 480], rot: 0 }, S: { t: "sw", at: [900, 400], rot: 90, n: "`S`", lab: [930, 407] }, S1: { t: "sw", at: [820, 180], rot: 0, n: "`S`_{1}", lab: [820, 145] },
        L1: { t: "bulb", at: [660, 180], n: "`L`_{1}", lab: [660, 152] }, L2: { t: "bulb", at: [730, 320], n: "`L`_{2}", lab: [730, 292] } },
      items: [{ w: [[730, 480], [900, 480], [900, 400]], a: "B", b: "S", ph: [0] }, { c: "S" }, { w: [[900, 400], [900, 320]], a: "S", ph: [1, 2] },
        { w: [[900, 320], [900, 180], [820, 180]], b: "S1", ph: [1] }, { c: "S1" }, { w: [[820, 180], [660, 180]], a: "S1", b: "L1", ph: [3] }, { c: "L1" },
        { w: [[660, 180], [560, 180], [560, 320]], a: "L1", ph: [4] }, { w: [[900, 320], [730, 320]], b: "L2", ph: [2] }, { c: "L2" }, { w: [[730, 320], [560, 320]], a: "L2", ph: [] }],
      ret: { w: [[560, 320], [560, 480], [730, 480]], b: "B", ph: [5] },
      nodes: [{ d: [900, 320], p: "S.l", n: "分支点", dl: [890, 309, "end"], pl: [339, 440] }, { d: [560, 320], p: "L2.l", n: "汇合点", dl: [570, 309, "start"], pl: [196, 272] }] },
    parallelA: { name: "两灯并联（电流表测 L₁）", order: "开关 S → 分成两路：电流表 → L<sub>1</sub>；L<sub>2</sub>",
      ph: { B: { t: "bat", c: [240, 505] }, S: { t: "sw", c: [385, 405], n: "S" }, A: { t: "A", c: [370, 130] }, L1: { t: "bulb", c: [150, 165], n: "`L`_{1}" }, L2: { t: "bulb", c: [250, 300], n: "`L`_{2}" } },
      pw: [["B.+", "S.r", 60, 50], ["S.l", "A.lo", 60, 90], ["S.l", "L2.r", 50, 50], ["A.-", "L1.r", 40, 50], ["L1.l", "L2.l", 50, 60], ["L2.l", "B.-", 60, 80]],
      dc: { B: { t: "bat", at: [730, 480], rot: 0 }, S: { t: "sw", at: [900, 400], rot: 90, n: "`S`", lab: [930, 407] }, A: { t: "A", at: [820, 180] },
        L1: { t: "bulb", at: [660, 180], n: "`L`_{1}", lab: [660, 152] }, L2: { t: "bulb", at: [730, 320], n: "`L`_{2}", lab: [730, 292] } },
      items: [{ w: [[730, 480], [900, 480], [900, 400]], a: "B", b: "S", ph: [0] }, { c: "S" }, { w: [[900, 400], [900, 320]], a: "S", ph: [1, 2] },
        { w: [[900, 320], [900, 180], [820, 180]], b: "A", ph: [1] }, { c: "A" }, { w: [[820, 180], [660, 180]], a: "A", b: "L1", ph: [3] }, { c: "L1" },
        { w: [[660, 180], [560, 180], [560, 320]], a: "L1", ph: [4] }, { w: [[900, 320], [730, 320]], b: "L2", ph: [2] }, { c: "L2" }, { w: [[730, 320], [560, 320]], a: "L2", ph: [] }],
      ret: { w: [[560, 320], [560, 480], [730, 480]], b: "B", ph: [5] },
      nodes: [{ d: [900, 320], p: "S.l", n: "分支点", dl: [890, 309, "end"], pl: [339, 440] }, { d: [560, 320], p: "L2.l", n: "汇合点", dl: [570, 309, "start"], pl: [196, 272] }] },
    seriesV: { name: "两灯串联（电压表测 L₁）", order: "开关 S → L<sub>1</sub>（电压表并在 L<sub>1</sub> 两端）→ L<sub>2</sub>",
      ph: { B: { t: "bat", c: [240, 505] }, S: { t: "sw", c: [395, 400], n: "S" }, V: { t: "V", c: [300, 118] }, L1: { t: "bulb", c: [300, 285], n: "`L`_{1}" }, L2: { t: "bulb", c: [120, 285], n: "`L`_{2}" } },
      pw: [["B.+", "S.r", 60, 50], ["S.l", "L1.r", 40, 50], ["L1.l", "L2.r", 40, 40], ["L2.l", "B.-", 60, 70], ["V.lo", "L1.r", [365, 170], [395, 290]], ["V.-", "L1.l", 40, 40]],
      dc: { B: { t: "bat", at: [730, 480], rot: 0 }, S: { t: "sw", at: [900, 345], rot: 90, n: "`S`", lab: [930, 352] }, V: { t: "V", at: [815, 120] },
        L1: { t: "bulb", at: [815, 210], n: "`L`_{1}", lab: [815, 184] }, L2: { t: "bulb", at: [645, 210], n: "`L`_{2}", lab: [645, 182] } },
      items: [{ w: [[730, 480], [900, 480], [900, 345]], a: "B", b: "S", ph: [0] }, { c: "S" }, { w: [[900, 345], [900, 210], [865, 210]], a: "S", ph: [1] },
        { w: [[865, 210], [815, 210]], b: "L1", ph: [1] }, { c: "L1" }, { w: [[815, 210], [765, 210]], a: "L1", ph: [] },
        { w: [[865, 210], [865, 120], [815, 120]], b: "V", ph: [4], noArrow: true }, { c: "V" }, { w: [[815, 120], [765, 120], [765, 210]], a: "V", ph: [5], noArrow: true },
        { w: [[765, 210], [645, 210]], b: "L2", ph: [2] }, { c: "L2" }],
      ret: { w: [[645, 210], [560, 210], [560, 480], [730, 480]], a: "L2", b: "B", ph: [3] },
      nodes: [{ d: [865, 210], p: "L1.r", n: "分支点", dl: [865, 240, "middle"] }, { d: [765, 210], p: "L1.l", n: "汇合点", dl: [765, 240, "middle"] }] }
  };
  const KEYS = ["series", "parallelS", "parallelA", "seriesV"];

  function build(P){
    const cir = CIR[P.circuit];
    const its = cir.items.map(it => it.w ? { ...it, pts: trim(it.w, it.a ? HALF[cir.dc[it.a].t] : 0, it.b ? HALF[cir.dc[it.b].t] : 0) } : it);
    const ret = { ...cir.ret, pts: trim(cir.ret.w, cir.ret.a ? HALF[cir.dc[cir.ret.a].t] : 0, HALF.bat) };
    const curves = cir.pw.map(w => wireCurve(cir, w));
    return { cir, its, ret, curves };
  }
  const NAMES = { series: "两灯串联", parallelS: "两灯并联，支路有开关", parallelA: "两灯并联，电流表测 L₁", seriesV: "两灯串联，电压表测 L₁" };

  return {
    id: "phys-elec-diagram-wiring", subject: "物理", module: "电流和电路", title: "电路图与实物图",
    desc: "左边画实物连接图，右边从电源正极出发顺着电流方向逐个画出元件符号，得到对应的电路图（四种常见电路可选）。讲“根据实物图画电路图”“电路图与实物图对应”时用。",
    kps: ["电路图", "根据实物图画电路图", "串联电路和并联电路的识别", "电流表、电压表的连接"],
    params: [{ key: "circuit", label: "电路", values: KEYS, names: ["两灯串联", "两灯并联（支路开关）", "两灯并联（带电流表）", "两灯串联（带电压表）"] }],
    presets: [
      { name: "两灯串联", p: { circuit: "series" } },
      { name: "两灯并联，支路有开关", p: { circuit: "parallelS" } },
      { name: "并联，电流表测一条支路", p: { circuit: "parallelA" } },
      { name: "串联，电压表测一个灯", p: { circuit: "seriesV" } } ],
    stepNames: ["实物图", "从正极出发", "依次画元件", "分支与汇合", "回到负极", "完整电路图"],
    dur: [1500, 1400, 4200, 1600, 1400, 1600],
    caption(P, s){
      const c = CIR[P.circuit], par = P.circuit.startsWith("parallel");
      switch (s){
        case 0: return `左边是实物连接图（${NAMES[P.circuit]}），开关是断开的。要在右边画出与它对应的电路图。`;
        case 1: return `从电源<b>正极</b>出发。电路图里电源用长、短两条线表示，<b>长线是正极</b>，短线是负极。`;
        case 2: return `顺着导线走，遇到一个元件就画一个符号：${c.order}。左右对应的元件同时高亮。`;
        case 3: return par ? `电流在 <i>S</i> 的接线柱处分成两路（<b>分支点</b>），在 <i>L</i><sub>2</sub> 的接线柱处汇合（<b>汇合点</b>）。电路图里画实心点。`
          : P.circuit === "seriesV" ? `电压表的两根线接在 <i>L</i><sub>1</sub> 两端的接线柱上，这两处是分支点和汇合点。电压表与 <i>L</i><sub>1</sub> <b>并联</b>。`
          : `这个电路<b>没有分支点</b>，电流只有一条路径，元件首尾依次相连，是<b>串联</b>电路。`;
        case 4: return `从最后一个元件出发，导线回到电源<b>负极</b>，电路图就闭合了。`;
        default: return P.circuit === "parallelA" ? `完成。电流表与 <i>L</i><sub>1</sub> 串联，测通过 <i>L</i><sub>1</sub> 的电流；电流从“0.6”接线柱流入、“−”流出。箭头是电流方向。`
          : P.circuit === "seriesV" ? `完成。电压表与 <i>L</i><sub>1</sub> 并联，测 <i>L</i><sub>1</sub> 两端的电压。箭头是电流方向，<b>元件顺序与实物图一致</b>。`
          : `完成。电路图与实物图<b>元件一一对应、连接顺序一致</b>，箭头是电流方向。电路图要横平竖直。`;
      }
    },
    draw(g, P, s, k){
      const { cir, its, ret, curves } = build(P), N = its.length;
      T(g, 24, 38, "电路图与实物图", { size: 27, fill: "main", weight: 600, halo: false });
      S(g, "line", { x1: 480, y1: 70, x2: 480, y2: 545, stroke: "grid", "stroke-width": 2 });
      T(g, 240, 576, "实物图", { size: 20, anchor: "middle", fill: "aux", halo: false });
      T(g, 730, 576, "电路图", { size: 20, anchor: "middle", fill: "aux", halo: false });

      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const live = s === 2 && k < 1;
      const win = i => [i / N, (i + 1) / N];
      const hlOf = i => { if (!live) return 0; const [u, v] = win(i), d = 1 / N; return sub(a2, u, u + 0.25 * d) * (1 - sub(a2, v + 0.15 * d, v + 0.5 * d)); };
      // 实物导线高亮：被哪一条电路图导线引用
      const wHl = curves.map(() => 0), cHl = {};
      its.forEach((it, i) => { const h = hlOf(i); if (it.w) it.ph.forEach(j => wHl[j] = Math.max(wHl[j], h)); else cHl[it.c] = h; });
      if (s === 4 && k < 1) cir.ret.ph.forEach(j => wHl[j] = Math.max(wHl[j], sub(k, 0, 0.2) * (1 - sub(k, 0.8, 1))));

      // ---- 实物图 ----
      const comps = Object.keys(cir.ph);
      comps.forEach((id, i) => phys(g, cir.ph[id], { opacity: sub(a0, i * 0.08, i * 0.08 + 0.3), hl: cHl[id] || 0 }));
      curves.forEach((b, i) => {
        const t = sub(a0, 0.35 + i * 0.08, 0.6 + i * 0.08); if (t <= 0) return;
        const path = S(g, "path", { d: bezD(b), fill: "none", stroke: "ink", "stroke-width": 2.8, "stroke-linecap": "round" });
        if (t < 1){ const L = 600; path.setAttribute("stroke-dasharray", `${L * ease(t)} ${L}`); }
        if (wHl[i] > 0) S(g, "path", { d: bezD(b), fill: "none", stroke: "key", "stroke-width": 5, "stroke-linecap": "round", opacity: wHl[i] });
      });
      // 接线柱上的导线端头
      curves.forEach((b, i) => { if (sub(a0, 0.35 + i * 0.08, 0.6 + i * 0.08) >= 1) [b[0], b[3]].forEach(p => S(g, "circle", { cx: p[0], cy: p[1], r: 3, fill: "ink" })); });

      // ---- 电路图 ----
      const B = cir.dc.B;
      if (a1 > 0){
        dsym(g, B, { scale: easeOut(sub(a1, 0, 0.5)), hl: s === 1 && k < 1 ? sub(a1, 0, 0.2) : 0 });
        T(g, B.at[0] + 11, B.at[1] - 25, "+", { size: 19, anchor: "middle", weight: 600, fill: "key", opacity: sub(a1, 0.4, 0.7) });
        T(g, B.at[0] - 11, B.at[1] - 25, "−", { size: 19, anchor: "middle", weight: 600, opacity: sub(a1, 0.4, 0.7) });
        const pp = termPt(cir, "B.+");
        if (s === 1) { pulse(g, pp, sub(k, 0.3, 0.9), "key", 9); pulse(g, [B.at[0] + 5, B.at[1]], sub(k, 0.3, 0.9), "key", 9); }
        S(g, "circle", { cx: pp[0], cy: pp[1], r: 10, fill: "none", stroke: "key", "stroke-width": 2.4, opacity: a1 * (1 - a2) });
      }
      // 导线先画，元件后画（压在导线上）
      const wires = [], syms = [];
      its.forEach((it, i) => {
        const [u, v] = win(i), t = s > 2 ? 1 : s === 2 ? sub(k, u, v) : 0;
        if (t <= 0) return;
        if (it.w) wires.push({ pts: part(it.pts, ease(t)), hl: hlOf(i), full: it.pts, noArrow: it.noArrow });
        else syms.push({ c: cir.dc[it.c], t, hl: hlOf(i) });
      });
      if (a4 > 0) wires.push({ pts: part(ret.pts, ease(sub(a4, 0, 0.7))), hl: s === 4 && k < 1 ? 1 - sub(k, 0.8, 1) : 0, full: ret.pts });
      wires.forEach(w => { pline(g, w.pts, {}); if (w.hl > 0) pline(g, w.pts, { color: "key", width: 4.6, opacity: w.hl }); });
      syms.forEach(o => {
        dsym(g, o.c, { scale: easeOut(sub(o.t, 0, 0.6)), hl: o.hl, color: o.hl > 0.5 ? "key" : "ink" });
        if (o.c.n) T(g, o.c.lab[0], o.c.lab[1], o.c.n, { size: 20, anchor: "middle", opacity: sub(o.t, 0.4, 1) });
      });
      if (s === 4){ const pm = termPt(cir, "B.-"); pulse(g, pm, sub(k, 0.6, 1), "key", 9); pulse(g, [B.at[0] - 5, B.at[1]], sub(k, 0.6, 1), "key", 9); }

      // ---- 分支点与汇合点 ----
      if (a3 > 0){
        if (!cir.nodes.length){
          T(g, 730, 330, "没有分支点", { size: 22, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a3, 0.2, 0.7) });
          T(g, 730, 362, "电流只有一条路径", { size: 19, anchor: "middle", fill: "ok", opacity: sub(a3, 0.4, 0.9) });
        }
        cir.nodes.forEach((nd, i) => {
          const t = sub(a3, i * 0.35, i * 0.35 + 0.5), pp = termPt(cir, nd.p);
          if (t <= 0) return;
          S(g, "circle", { cx: nd.d[0], cy: nd.d[1], r: 5.5 * easeOut(t), fill: "ok" });
          S(g, "circle", { cx: pp[0], cy: pp[1], r: 11, fill: "none", stroke: "ok", "stroke-width": 2.6, opacity: t });
          if (s === 3){ pulse(g, nd.d, t, "ok", 7); pulse(g, pp, t, "ok", 9); }
          T(g, nd.dl[0], nd.dl[1], nd.n, { size: 17, anchor: nd.dl[2], fill: "ok", weight: 600, opacity: t });
          if (nd.pl) T(g, nd.pl[0], nd.pl[1], nd.n, { size: 17, anchor: "middle", fill: "ok", weight: 600, opacity: t });
        });
      }
      // ---- 电流方向 ----
      if (a5 > 0){
        const op = sub(a5, 0, 0.6);
        const ag = S(g, "g", { opacity: op });
        [...its.filter(it => it.w && !it.noArrow).map(it => it.pts), ret.pts].forEach(pts => {
          let best = 0, bi = 1; for (let i = 1; i < pts.length; i++){ const l = geo.dist(pts[i - 1], pts[i]); if (l > best){ best = l; bi = i; } }
          if (best < 40) return;
          const m = geo.mid(pts[bi - 1], pts[bi]); head(ag, m, geo.unit(geo.sub(pts[bi], pts[bi - 1])), "key");
        });
        curves.forEach((b, i) => { if (cir.pw[i][0][0] === "V") return; const m = bez(b, 0.5), u = geo.unit(geo.sub(bez(b, 0.52), bez(b, 0.48))); head(ag, m, u, "key"); });
      }
    }
  };
})());
