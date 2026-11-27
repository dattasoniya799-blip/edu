/* 浮力的图象题：圆柱体挂在测力计下缓慢浸入液体，情景与 F–h 图象同步 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, pulse, fracH } = JY;
  const LIQ = { water: { name: "水", r: 1.0 }, alcohol: { name: "酒精", r: 0.8 }, brine: { name: "盐水", r: 1.1 } };
  const X = 250, CEIL = 64, U = 9, H0 = 3, EXTRA = 2;          // 测力计中线、天花板、每厘米像素、起始时下表面离液面、浸没后再降
  const YS = 434, BL = 80, BR = 420, BT = 404, BB = 556;     // 液面、烧杯
  const TICK = 90, ROD = 110, HANG = 18;                       // 刻度总长、指针到挂钩、挂钩到物体上表面
  const GB = [600, 96, 910, 396];                              // 图象区

  function build(P){
    const L = LIQ[P.liquid], V = P.S * P.H, Fb = L.r * V / 100, F2 = P.G - Fb;   // g = 10 N/kg
    const rho = P.G * 100 / V;                                 // g/cm³
    const R = P.G <= 5 ? 5 : P.G <= 10 ? 10 : 15;              // 测力计量程
    const diam = 2 * Math.sqrt(P.S / Math.PI) * U, hFull = H0 + P.H, hEnd = hFull + EXTRA;
    return { L, V, Fb, F2, rho, R, diam, hFull, hEnd };
  }
  const Fof = (P, d, h) => h <= H0 ? P.G : h >= d.hFull ? d.F2 : P.G - d.Fb * (h - H0) / P.H;

  function scale(g, x, Tp, r, R){
    const pn = TICK / R;
    S(g, "line", { x1: x, y1: CEIL, x2: x, y2: Tp - 14, stroke: "ink", "stroke-width": 1.6 });
    S(g, "circle", { cx: x, cy: Tp - 8, r: 6, fill: "none", stroke: "ink", "stroke-width": 2.2 });
    S(g, "rect", { x: x - 18, y: Tp, width: 36, height: TICK + 28, rx: 6, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
    for (let i = 0; i <= 25; i++){ const y = Tp + 14 + i * TICK / 25, major = i % 5 === 0;
      S(g, "line", { x1: x + (major ? 2 : 7), y1: y, x2: x + 13, y2: y, stroke: "ink", "stroke-width": major ? 1.6 : 1 });
      if (major) T(g, x - 4, y + 5, String(i / 5 * R / 5), { size: 15, anchor: "end", halo: false }); }
    const py = Tp + 14 + pn * r, hook = py + ROD;
    S(g, "line", { x1: x, y1: py, x2: x, y2: hook - 5, stroke: "ink", "stroke-width": 2 });
    S(g, "polygon", { points: `${x - 2},${py} ${x + 15},${py - 5} ${x + 15},${py + 5}`, fill: "key" });
    S(g, "path", { d: `M${x} ${hook - 5} L${x} ${hook + 3} A4 4 0 1 1 ${x - 6} ${hook + 1}`, fill: "none", stroke: "ink", "stroke-width": 2 });
    return py;
  }
  function cylinder(g, x, top, w, h, o = {}){
    const ry = Math.max(4, w * 0.14);
    S(g, "path", { d: `M${x - w / 2} ${top} L${x - w / 2} ${top + h} A${w / 2} ${ry} 0 0 0 ${x + w / 2} ${top + h} L${x + w / 2} ${top} Z`, fill: o.fill || "obj", stroke: o.stroke === undefined ? "ink" : o.stroke, "stroke-width": 2.4, opacity: o.opacity, "clip-path": o.clip });
    S(g, "ellipse", { cx: x, cy: top, rx: w / 2, ry, fill: o.fill || "obj", stroke: o.stroke === undefined ? "ink" : o.stroke, "stroke-width": 2.4, opacity: o.opacity, "clip-path": o.clip });
  }

  return {
    id: "phys-buoyancy-graph", subject: "物理", module: "浮力", title: "浮力的图象题",
    desc: "圆柱体挂在弹簧测力计下缓慢浸入液体，左边情景、右边测力计示数 F 随下降高度 h 变化的图象同步画出，最后由图象求重力、浮力、体积和密度。给出圆柱体重力、高、底面积和液体；做“F–h 图象”类浮力题时用。",
    kps: ["浮力的图象题", "称重法求浮力", "浮力与排开液体体积的关系", "利用浮力求物体的体积和密度"],
    params: [
      { key: "G", label: "圆柱体重力", min: 2, max: 12, step: 0.5, unit: "N" },
      { key: "H", label: "圆柱体高", min: 4, max: 10, step: 1, unit: "cm" },
      { key: "S", label: "底面积", min: 10, max: 40, step: 5, unit: "cm²" },
      { key: "liquid", label: "液体", values: ["water", "alcohol", "brine"], names: ["水", "酒精", "盐水"] } ],
    presets: [
      { name: "浸入水中（G = 9 N）", p: { G: 9, H: 10, S: 40, liquid: "water" } },
      { name: "矮而粗的圆柱体", p: { G: 6, H: 4, S: 40, liquid: "water" } },
      { name: "细长的金属圆柱", p: { G: 4, H: 10, S: 10, liquid: "water" } },
      { name: "浸入酒精中", p: { G: 5, H: 8, S: 25, liquid: "alcohol" } },
      { name: "重的圆柱体浸入盐水", p: { G: 12, H: 10, S: 30, liquid: "brine" } },
      { name: "填错的例子（物体比水轻）", p: { G: 2, H: 10, S: 40, liquid: "water" }, bad: true } ],
    validate(P){
      const d = build(P);
      if (d.rho <= d.L.r) return `圆柱体密度只有 ${num(d.rho, 2)} g/cm³，不大于${d.L.name}的 ${num(d.L.r)} g/cm³，会漂浮，浸不没，画不出这种图象。请增大重力，或减小高、底面积。`;
      if (d.rho > 10 * d.L.r) return `圆柱体密度 ${num(d.rho, 2)} g/cm³，是${d.L.name}的 10 倍以上，浮力不到重力的十分之一，图象上几乎看不出变化（也没有这么重的常见物质）。请减小重力，或增大高、底面积。`;
      if (d.F2 < 0.5) return `浸没后测力计示数只有 ${num(d.F2, 2)} N，太小。请让重力 G 至少比浮力 ${num(d.Fb, 2)} N 大 0.5 N。`;
      return null;
    },
    stepNames: ["未接触液面", "逐渐浸入", "刚好浸没", "浸没后不变", "读出浮力", "求体积密度"],
    caption(P, s){
      const d = build(P), ln = d.L.name, Fb = `<i>F</i><sub>浮</sub>`, Vp = `<i>V</i><sub>排</sub>`;
      const rr = num(d.rho, 2), approx = Math.abs(d.rho - Math.round(d.rho * 100) / 100) > 1e-9 ? "≈" : "=";
      switch (s){
        case 0: return `圆柱体挂在测力计下，下表面离${ln}面 ${H0} cm。缓慢下降，接触液面前不受浮力，示数 <i>F</i> = <i>G</i> = ${num(P.G)} N 不变。`;
        case 1: return `开始浸入后，${Vp} 随 <i>h</i> 均匀增大，浮力均匀增大，示数<b>均匀减小</b>（容器很大，液面升高不计）。`;
        case 2: return `<i>h</i> = ${d.hFull} cm 时上表面与液面相平，<b>刚好浸没</b>。从 ${H0} cm 到 ${d.hFull} cm 下降了 ${P.H} cm，就是圆柱体的高。`;
        case 3: return `浸没后再下降，${Vp} = <i>V</i><sub>物</sub> 不变，浮力不变，示数保持 ${num(d.F2, 2)} N，图象又是<b>水平线</b>。`;
        case 4: return `由图象：<i>G</i> = ${num(P.G)} N，浸没时 <i>F</i> = ${num(d.F2, 2)} N，所以 ${Fb} = <i>G</i> − <i>F</i> = <b>${num(d.Fb, 2)} N</b>。`;
        default: return `<i>V</i> = ${Vp} = ${fracH(Fb, `<i>ρ</i><sub>液</sub><i>g</i>`)} = ${num(d.V)} cm³，<i>ρ</i><sub>物</sub> = ${fracH("<i>G</i>", "<i>gV</i>")} ${approx} <b>${rr}×10<sup>3</sup> kg/m<sup>3</sup></b>。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), w = d.diam, hp = P.H * U;
      T(g, 24, 38, "浮力的图象题", { size: 27, fill: "main", weight: 600, halo: false });

      // 当前下降高度 h（cm）
      const a0 = vis(s, k, 0);
      let h = 0;
      if (s === 0) h = H0 * ease(sub(k, 0.35, 1));
      else if (s === 1) h = lerp(H0, d.hFull, ease(k));
      else if (s === 2) h = d.hFull;
      else if (s === 3) h = lerp(d.hFull, d.hEnd, ease(k));
      else h = d.hEnd;
      const F = Fof(P, d, h);

      // ---- 左：情景 ----
      const op = sub(a0, 0, 0.3), gs = S(g, "g", { opacity: op });
      S(gs, "line", { x1: X - 30, y1: CEIL, x2: X + 30, y2: CEIL, stroke: "ink", "stroke-width": 2.4 });
      for (let i = 0; i < 6; i++) S(gs, "line", { x1: X - 26 + i * 10, y1: CEIL, x2: X - 18 + i * 10, y2: CEIL - 8, stroke: "ink", "stroke-width": 1.4 });
      S(gs, "rect", { x: BL, y: YS, width: BR - BL, height: BB - YS, fill: "liquid" });
      const yb0 = YS - H0 * U, yb = yb0 + h * U, top = yb - hp;           // 下表面、上表面
      const Tp = top - HANG - ROD - 14 - TICK / d.R * F;
      const py = scale(gs, X, Tp, F, d.R);
      S(gs, "line", { x1: X, y1: top - HANG + 4, x2: X, y2: top, stroke: "ink", "stroke-width": 1.6 });
      cylinder(gs, X, top, w, hp);
      // 液面下的部分罩一层液体色
      const cid = JY.uid("clipL"), cp = S(S(g, "defs", {}), "clipPath", { id: cid });
      S(cp, "rect", { x: BL, y: YS, width: BR - BL, height: BB - YS });
      if (yb > YS) cylinder(gs, X, top, w, hp, { fill: "liquid", stroke: "none", opacity: 0.5, clip: `url(#${cid})` });
      S(gs, "line", { x1: BL, y1: YS, x2: BR, y2: YS, stroke: "main", "stroke-width": 2 });
      S(gs, "path", { d: `M${BL - 10} ${BT} L${BL} ${BT + 8} L${BL} ${BB} L${BR} ${BB} L${BR} ${BT + 8} L${BR + 10} ${BT}`, fill: "none", stroke: "ink", "stroke-width": 3.4, "stroke-linejoin": "round", "stroke-linecap": "round" });
      S(gs, "line", { x1: BL - 40, y1: BB + 2, x2: BR + 40, y2: BB + 2, stroke: "ink", "stroke-width": 2 });
      T(gs, BL + 10, BB - 12, d.L.name, { size: 18, fill: "main", halo: false });
      // 下降高度 h 的标注
      const xd = X + w / 2 + 34;
      S(gs, "line", { x1: X - w / 2 - 16, y1: yb0, x2: xd + 8, y2: yb0, stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 5" });
      if (h > 0.6){
        S(gs, "line", { x1: X + w / 2 + 4, y1: yb, x2: xd + 8, y2: yb, stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 5" });
        arrow(gs, xd, yb0, xd, yb, "aux", 2, { head: 9 });
        T(gs, xd + 10, (yb0 + yb) / 2 + 7, "`h` = " + num(h, 1) + " cm", { size: 18, fill: "ink" });
      }
      T(g, X + 26, py + 6, "`F` = " + num(F, 2) + " N", { size: 19, fill: "main", weight: 600, opacity: op });

      // ---- 右：F–h 图象 ----
      const pl = JY.plane({ xmin: 0, xmax: d.hEnd * 1.08, ymin: 0, ymax: P.G * 1.22, box: GB, equal: false });
      const busyX = [], busyY = [];
      if (s >= 2) busyX.push([pl.sx(H0) - 10, pl.sx(H0) + 10], [pl.sx(d.hFull) - 12, pl.sx(d.hFull) + 12]);
      if (s >= 4) busyY.push(pl.sy(P.G), pl.sy(d.F2));
      pl.axes(g, { opacity: op, progress: op, xName: "`h`/cm", yName: "`F`/N", busyX, busyY });
      // 图线：画到当前 h
      const pts = [[0, P.G], [H0, P.G], [d.hFull, d.F2], [d.hEnd, d.F2]].filter(p => p[0] <= h + 1e-9);
      pts.push([h, F]);
      if (pts.length > 1 && op > 0) JY.poly(g, pts.map(pl.P), { close: false, stroke: "main", width: 3.6, opacity: op });
      // 刚好浸没的拐点
      const a2 = vis(s, k, 2);
      if (a2 > 0){
        const Pk = pl.P([d.hFull, d.F2]);
        if (s === 2) pulse(g, Pk, a2, "key", 9);
        pl.drop(g, d.hFull, d.F2, { toY: false, opacity: a2 });
        pl.drop(g, H0, P.G, { toY: false, opacity: a2 });
        [H0, d.hFull].forEach(v => T(g, pl.sx(v), pl.sy(0) + 22, String(v), { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: a2 }));
        JY.dot(g, pl.P([H0, P.G]), { r: 5, color: "key", opacity: a2 });
        JY.dot(g, Pk, { r: 5, color: "key", opacity: a2 });
      }
      // 读出 G、F 和浮力
      const a4 = vis(s, k, 4);
      if (a4 > 0){
        const e = sub(a4, 0, 0.5);
        S(g, "line", { x1: pl.sx(0), y1: pl.sy(d.F2), x2: pl.sx(d.hFull), y2: pl.sy(d.F2), stroke: "aux", "stroke-width": 2, "stroke-dasharray": "6 6", opacity: e });
        T(g, pl.sx(0) - 9, pl.sy(P.G) + 6, num(P.G), { size: 17, anchor: "end", fill: "key", weight: 600, opacity: e });
        T(g, pl.sx(0) - 9, pl.sy(d.F2) + 6, num(d.F2, 2), { size: 17, anchor: "end", fill: "key", weight: 600, opacity: e });
        const e2 = sub(a4, 0.4, 0.9), xa = pl.sx(H0 / 2), ya = pl.sy(P.G), yb2 = pl.sy(d.F2);
        if (e2 > 0){
          arrow(g, xa, (ya + yb2) / 2, xa, lerp((ya + yb2) / 2, ya + 2, e2), "ok", 2.4, { head: 9 });
          arrow(g, xa, (ya + yb2) / 2, xa, lerp((ya + yb2) / 2, yb2 - 2, e2), "ok", 2.4, { head: 9 });
          T(g, xa + 9, (ya + yb2) / 2 + 7, "`F`_{浮}", { size: 19, fill: "ok", weight: 600, opacity: e2 });
        }
      }
      // 结果卡片
      if (a4 > 0){
        const a5 = vis(s, k, 5);
        const gc = S(g, "g", {});
        S(gc, "rect", { x: 586, y: 446, width: 344, height: 144, rx: 10, fill: "soft", opacity: sub(a4, 0, 0.3) });
        T(gc, 602, 478, "`G` = " + num(P.G) + " N，浸没时 `F` = " + num(d.F2, 2) + " N", { size: 20, halo: false, opacity: sub(a4, 0.2, 0.6) });
        T(gc, 602, 512, "`F`_{浮} = `G` − `F` = " + num(d.Fb, 2) + " N", { size: 20, fill: "ok", weight: 600, halo: false, opacity: sub(a4, 0.6, 1) });
        if (a5 > 0){
          T(gc, 602, 546, "`V` = `V`_{排} = " + num(d.V) + " cm^{3}", { size: 20, fill: "main", weight: 600, halo: false, opacity: sub(a5, 0, 0.5) });
          const ap = Math.abs(d.rho - Math.round(d.rho * 100) / 100) > 1e-9 ? " ≈ " : " = ";
          T(gc, 602, 578, "`ρ`_{物}" + ap + num(d.rho, 2) + "×10^{3} kg/m^{3}", { size: 20, fill: "key", weight: 600, halo: false, opacity: sub(a5, 0.5, 1) });
        }
      }
    }
  };
})());
