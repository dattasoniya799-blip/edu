/* 阿基米德原理：称重法测浮力 + 溢水杯测排开液体的重力 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, pulse } = JY;
  const LIQ = { water: { name: "水", r: 1.0 }, alcohol: { name: "酒精", r: 0.8 }, brine: { name: "盐水", r: 1.1 } };
  const XA = 130, XB = 300, XC = 480, XD = 820;      // 甲乙丙丁四个测力计的位置
  const TOP = 84, CEIL = 64;                         // 测力计壳体上沿、天花板
  const PN = 24;                                     // 刻度：每牛顿多少像素（量程 0~5 N）
  const BODY = 148, ROD = 140, HANG = 18;            // 壳体高、指针到挂钩的距离、挂钩到物体上表面
  const YS = 452, CUPL = XC - 56, CUPR = XC + 56, CUPT = 424, CUPB = 536, TABLE = 538;   // 溢水杯
  const BX = 590, BW = 64, BH = 58, BWB = 52;        // 小桶（丙中放在桌上）
  const HW = 46 / 200;                               // 桶里液面高度：每立方厘米多少像素
  const FX = 680;                                    // 右下角计算区左边
  const G0D = 0.5;

  function build(P){
    const L = LIQ[P.liquid], G0 = P.G0 == null ? G0D : P.G0;
    const Fb = L.r * P.V / 100;                       // N：ρ液 g V，g 取 10 N/kg
    const F = P.G - Fb, Gt = G0 + Fb, rho = P.G / (P.V / 100);   // 物体密度 g/cm³
    const side = 11 * Math.cbrt(P.V);                 // 物体画成正方体，每厘米 11 px
    return { L, G0, Fb, F, Gt, rho, side };
  }

  // 弹簧测力计：x 中线，T 壳体上沿，r 示数。返回挂钩的 y
  function scale(g, x, Tp, r, o = {}){
    const gg = S(g, "g", { opacity: o.opacity });
    S(gg, "line", { x1: x, y1: CEIL, x2: x, y2: Tp - 14, stroke: "ink", "stroke-width": 1.6 });
    S(gg, "circle", { cx: x, cy: Tp - 8, r: 6, fill: "none", stroke: "ink", "stroke-width": 2.2 });
    S(gg, "rect", { x: x - 18, y: Tp, width: 36, height: BODY, rx: 6, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
    for (let i = 0; i <= 25; i++){ const y = Tp + 14 + i * PN / 5, major = i % 5 === 0;
      S(gg, "line", { x1: x + (major ? 2 : 7), y1: y, x2: x + 13, y2: y, stroke: "ink", "stroke-width": major ? 1.6 : 1 });
      if (major) T(gg, x - 4, y + 5, String(i / 5), { size: 15, anchor: "end", halo: false }); }
    const py = Tp + 14 + PN * r, hook = py + ROD;
    S(gg, "line", { x1: x, y1: py, x2: x, y2: hook - 5, stroke: "ink", "stroke-width": 2 });
    S(gg, "polygon", { points: `${x - 2},${py} ${x + 15},${py - 5} ${x + 15},${py + 5}`, fill: "key" });
    S(gg, "path", { d: `M${x} ${hook - 5} L${x} ${hook + 3} A4 4 0 1 1 ${x - 6} ${hook + 1}`, fill: "none", stroke: "ink", "stroke-width": 2 });
    return hook + HANG;            // 物体上表面的 y（挂小桶时桶口在它下方 8）
  }
  function ceiling(g, x, op){
    const gg = S(g, "g", { opacity: op });
    S(gg, "line", { x1: x - 30, y1: CEIL, x2: x + 30, y2: CEIL, stroke: "ink", "stroke-width": 2.4 });
    for (let i = 0; i < 6; i++) S(gg, "line", { x1: x - 26 + i * 10, y1: CEIL, x2: x - 18 + i * 10, y2: CEIL - 8, stroke: "ink", "stroke-width": 1.4 });
  }
  function block(g, x, top, side, o = {}){
    S(g, "line", { x1: x, y1: top - 14, x2: x, y2: top, stroke: "ink", "stroke-width": 1.6, opacity: o.opacity });
    return S(g, "rect", { x: x - side / 2, y: top, width: side, height: side, rx: 3, fill: "obj", stroke: "ink", "stroke-width": 2.4, opacity: o.opacity });
  }
  // 小桶：x 中线，top 桶口，water 液柱高 px。hang=true 时画提梁（顶点在 top − 22）
  function bucket(g, x, top, water, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), bot = top + BH;
    if (water > 0) S(gg, "polygon", { points: `${x - BWB / 2 + 2},${bot - 2} ${x + BWB / 2 - 2},${bot - 2} ${x + lerp(BWB, BW, water / BH) / 2 - 2},${bot - water} ${x - lerp(BWB, BW, water / BH) / 2 + 2},${bot - water}`, fill: "liquid" });
    S(gg, "path", { d: `M${x - BW / 2} ${top} L${x - BWB / 2} ${bot} L${x + BWB / 2} ${bot} L${x + BW / 2} ${top}`, fill: "none", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
    if (o.hang) S(gg, "path", { d: `M${x - BW / 2} ${top} Q${x} ${top - 44} ${x + BW / 2} ${top}`, fill: "none", stroke: "ink", "stroke-width": 1.8 });
    return gg;
  }
  const reading = (g, x, y, txt, left, op) => T(g, left ? x - 26 : x + 24, y + 6, txt, { size: 19, fill: "main", weight: 600, anchor: left ? "end" : "start", opacity: op });

  return {
    id: "phys-buoyancy-archimedes", subject: "物理", module: "浮力", title: "阿基米德原理",
    desc: "按课本实验的四步：测物重 G、测空桶重、把物体浸没在溢水杯中读示数 F、测桶和排开液体的总重，算出 F浮 = G − F 和 G排，得到 F浮 = G排。给出物体重力、体积和液体，四个读数都由参数算出。",
    kps: ["阿基米德原理", "探究浮力的大小跟排开液体所受重力的关系", "称重法求浮力 F浮 = G − F", "溢水杯的使用"],
    params: [
      { key: "G", label: "物体重力", min: 0.5, max: 5, step: 0.1, unit: "N" },
      { key: "V", label: "物体体积", min: 20, max: 200, step: 10, unit: "cm³" },
      { key: "liquid", label: "液体", values: ["water", "alcohol", "brine"], names: ["水", "酒精", "盐水"] },
      { key: "G0", label: "空小桶重", min: 0.2, max: 1, step: 0.1, unit: "N", optional: true } ],
    presets: [
      { name: "石块浸没在水中", p: { G: 2.4, V: 100, liquid: "water", G0: 0.5 } },
      { name: "铁块（体积小、重）", p: { G: 4.7, V: 60, liquid: "water", G0: 0.4 } },
      { name: "体积大的物体", p: { G: 3.6, V: 200, liquid: "water", G0: 0.6 } },
      { name: "浸没在酒精中", p: { G: 2.7, V: 100, liquid: "alcohol", G0: 0.5 } },
      { name: "浸没在盐水中", p: { G: 3, V: 150, liquid: "brine", G0: 0.5 } },
      { name: "填错的例子（物体比水轻）", p: { G: 0.8, V: 150, liquid: "water" }, bad: true } ],
    validate(P){
      const d = build(P);
      if (d.rho <= d.L.r) return `物体密度 ${num(d.rho, 2)} g/cm³ 不大于${d.L.name}的密度 ${num(d.L.r)} g/cm³，放进去会浮起来，测力计无法让它浸没。请增大重力 G 或减小体积 V，使 G > ${num(d.L.r * P.V / 100, 2)} N。`;
      if (d.F < 0.1) return `浸没时测力计示数只有 ${num(d.F, 2)} N，读不出来。请让物体重力 G 比 ${num(d.Fb, 2)} N 至少大 0.1 N。`;
      if (d.Gt > 5) return `小桶和液体总重 ${num(d.Gt, 2)} N，超过测力计量程 5 N。请减小体积或空桶重。`;
      return null;
    },
    stepNames: ["测物重", "测空桶重", "浸没读示数", "测桶和液重", "求浮力", "求排开液重", "比较"],
    caption(P, s){
      const d = build(P), ln = d.L.name, Fb = `<i>F</i><sub>浮</sub>`, Gp = `<i>G</i><sub>排</sub>`;
      switch (s){
        case 0: return `用弹簧测力计测出物体的重力 <i>G</i> = <b>${num(P.G)} N</b>。`;
        case 1: return `再测出空小桶的重力 <i>G</i><sub>桶</sub> = <b>${num(d.G0)} N</b>。`;
        case 2: return `把物体慢慢浸没在装满${ln}的溢水杯中，排开的${ln}流进小桶，测力计示数减小到 <i>F</i> = <b>${num(d.F, 2)} N</b>。`;
        case 3: return `测出小桶和排开的${ln}的总重 <i>G</i><sub>总</sub> = <b>${num(d.Gt, 2)} N</b>。`;
        case 4: return `示数减小是因为${ln}托住了物体。浮力 ${Fb} = <i>G</i> − <i>F</i> = ${num(P.G)} N − ${num(d.F, 2)} N = <b>${num(d.Fb, 2)} N</b>。`;
        case 5: return `排开的${ln}所受重力 ${Gp} = <i>G</i><sub>总</sub> − <i>G</i><sub>桶</sub> = ${num(d.Gt, 2)} N − ${num(d.G0)} N = <b>${num(d.Fb, 2)} N</b>。`;
        default: return `结论：浸在液体中的物体受到向上的浮力，<b>浮力的大小等于它排开的液体所受的重力</b>，即 ${Fb} = ${Gp}。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), sd = d.side;
      T(g, 24, 38, "阿基米德原理", { size: 27, fill: "main", weight: 600, halo: false });
      const letter = (x, t, op) => T(g, x - 44, 70, t, { size: 21, anchor: "middle", fill: "aux", weight: 600, opacity: op });

      // ---- 甲：测物重 ----
      const a0 = vis(s, k, 0);
      { const op = sub(a0, 0, 0.25), r = P.G * ease(sub(a0, 0.25, 0.8));
        ceiling(g, XA, op); letter(XA, "甲", op);
        const hook = scale(g, XA, TOP, r, { opacity: op });
        block(g, XA, hook, sd, { opacity: op });
        reading(g, XA, TOP + 14 + PN * r, "`G` = " + num(P.G) + " N", false, sub(a0, 0.75, 1)); }

      // ---- 乙：测空桶重 ----
      const a1 = vis(s, k, 1);
      if (a1 > 0){
        const op = sub(a1, 0, 0.25), r = d.G0 * ease(sub(a1, 0.25, 0.8));
        ceiling(g, XB, op); letter(XB, "乙", op);
        const hook = scale(g, XB, TOP, r, { opacity: op });
        bucket(g, XB, hook + 8, 0, { opacity: op, hang: true });
        reading(g, XB, TOP + 14 + PN * r, "`G`_{桶} = " + num(d.G0) + " N", false, sub(a1, 0.75, 1));
      }

      // ---- 丙：浸没在溢水杯中 ----
      const a2 = vis(s, k, 2);
      if (a2 > 0){
        const op = sub(a2, 0, 0.15);
        const f = ease(sub(a2, 0.3, 0.82));                       // 浸入的比例
        const extra = 8 * ease(sub(a2, 0.82, 1));
        const yb = sub(a2, 0, 0.3) < 1 ? lerp(YS - 14, YS, ease(sub(a2, 0.15, 0.3))) : YS + f * sd + extra;   // 物体下表面
        const r = P.G - f * d.Fb, objTop = yb - sd, Tp = objTop - 14 - ROD - HANG - PN * r;
        const gc = S(g, "g", { opacity: op });
        // 桌面、溢水杯、液体
        S(gc, "line", { x1: CUPL - 40, y1: TABLE + 1, x2: BX + 56, y2: TABLE + 1, stroke: "ink", "stroke-width": 2 });
        S(gc, "rect", { x: CUPL, y: YS, width: CUPR - CUPL, height: CUPB - YS, fill: "liquid" });
        ceiling(g, XC, op); letter(XC, "丙", op);
        const hook = scale(g, XC, Tp, r, { opacity: op });
        block(g, XC, hook, sd, { opacity: op });
        // 液面以下的部分罩一层液体色
        const subH = clamp(yb - YS, 0, sd);
        if (subH > 0) S(g, "rect", { x: XC - sd / 2, y: yb - subH, width: sd, height: subH, fill: "liquid", opacity: 0.5 });
        S(gc, "line", { x1: CUPL, y1: YS, x2: CUPR, y2: YS, stroke: "main", "stroke-width": 2 });
        // 溢水口：上沿、下沿
        S(gc, "path", { d: `M${CUPL} ${CUPT} L${CUPL} ${CUPB} L${CUPR} ${CUPB} L${CUPR} ${YS}`, fill: "none", stroke: "ink", "stroke-width": 3.4, "stroke-linejoin": "round" });
        S(gc, "line", { x1: CUPR, y1: YS - 9, x2: CUPR, y2: CUPT, stroke: "ink", "stroke-width": 3.4, "stroke-linecap": "round" });
        S(gc, "polygon", { points: `${CUPR},${YS - 9} ${CUPR + 36},${YS - 3} ${CUPR + 36},${YS + 5} ${CUPR},${YS}`, fill: "liquid", stroke: "none" });
        S(gc, "line", { x1: CUPR, y1: YS - 9, x2: CUPR + 36, y2: YS - 3, stroke: "ink", "stroke-width": 2.4 });
        S(gc, "line", { x1: CUPR, y1: YS, x2: CUPR + 36, y2: YS + 6, stroke: "ink", "stroke-width": 2.4 });
        // 小桶接水
        const bTop = TABLE - BH, hw = HW * P.V * f;
        bucket(gc, BX, bTop, hw);
        const flowing = s === 2 && a2 > 0.3 && a2 < 0.86;
        if (flowing) S(g, "line", { x1: CUPR + 33, y1: YS + 3, x2: CUPR + 33, y2: TABLE - 3 - hw, stroke: "liquid", "stroke-width": 6, "stroke-linecap": "round" });
        T(gc, XC, TABLE + 22, "溢水杯", { size: 16, anchor: "middle", fill: "aux" });
        T(gc, BX, TABLE + 22, "小桶", { size: 16, anchor: "middle", fill: "aux" });
        reading(g, XC, Tp + 14 + PN * r, "`F` = " + num(r, 2) + " N", false, sub(a2, 0.1, 0.3));
      }

      // ---- 丁：测桶和液体总重 ----
      const a3 = vis(s, k, 3);
      if (a3 > 0){
        const op = sub(a3, 0, 0.25), r = d.Gt * ease(sub(a3, 0.25, 0.8));
        ceiling(g, XD, op); letter(XD, "丁", op);
        const hook = scale(g, XD, TOP, r, { opacity: op });
        bucket(g, XD, hook + 8, HW * P.V, { opacity: op, hang: true });
        reading(g, XD, TOP + 14 + PN * r, "`G`_{总} = " + num(d.Gt, 2) + " N", true, sub(a3, 0.75, 1));
      }

      // ---- 计算（右下角） ----
      const a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
      if (a4 > 0){
        T(g, FX, 432, "`F`_{浮} = `G` − `F`", { size: 22, fill: "main", weight: 600, halo: false, opacity: sub(a4, 0, 0.5) });
        T(g, FX + 18, 464, "= " + num(P.G) + " N − " + num(d.F, 2) + " N = " + num(d.Fb, 2) + " N", { size: 21, fill: "main", weight: 600, halo: false, opacity: sub(a4, 0.4, 1) });
      }
      if (a5 > 0){
        T(g, FX, 504, "`G`_{排} = `G`_{总} − `G`_{桶}", { size: 22, fill: "alt", weight: 600, halo: false, opacity: sub(a5, 0, 0.5) });
        T(g, FX + 18, 536, "= " + num(d.Gt, 2) + " N − " + num(d.G0) + " N = " + num(d.Fb, 2) + " N", { size: 21, fill: "alt", weight: 600, halo: false, opacity: sub(a5, 0.4, 1) });
      }
      if (a6 > 0){
        const gg = S(g, "g", { opacity: easeOut(a6) });
        S(gg, "rect", { x: FX - 12, y: 548, width: 250, height: 40, rx: 8, fill: "okS" });
        T(gg, FX + 113, 578, "`F`_{浮} = `G`_{排}", { size: 28, fill: "ok", weight: 600, halo: false, anchor: "middle" });
        if (s === 6) pulse(g, [FX + 113, 568], a6, "ok", 30);
      }
    }
  };
})());
