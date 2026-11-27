/* 改变内能的两种方式：做功（压缩空气引火仪 / 瓶塞跳起）、热传递（热水放进冷水） */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, seg, dot, poly, pulse } = JY;

  function rng(seed){ let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const RND = (() => { const R = rng(17); return Array.from({ length: 40 }, () => [R(), R(), R() * 6.3, 30 + 25 * R()]); })();

  function build(P){
    const th = P.tHot == null ? 80 : P.tHot, tc = P.tCold == null ? 20 : P.tCold;
    return { th, tc, tf: (th + tc) / 2 };
  }
  // 热传递：t（0~1）时刻两杯水的温度，t = 1 时恰好相等
  const TAU = 0.22, E1 = Math.exp(-1 / TAU);
  const tempAt = (T0, Tf, t) => Tf + (T0 - Tf) * (Math.exp(-t / TAU) - E1) / (1 - E1);

  /* 温度计：x 中心，top 管顶，bulb 玻璃泡中心；0 ℃ 在 bulb-32，100 ℃ 在 top+14 */
  function thermo(g, x, top, bulb, t, o = {}){
    const z = bulb - 32, h = top + 14, ty = z - (z - h) * clamp(t, 0, 100) / 100, gg = S(g, "g", { opacity: o.opacity });
    S(gg, "rect", { x: x - 5, y: top, width: 10, height: bulb - top, rx: 5, fill: "bg", stroke: "ink", "stroke-width": 1.8 });
    S(gg, "circle", { cx: x, cy: bulb, r: 8, fill: "key", stroke: "ink", "stroke-width": 1.8 });
    S(gg, "rect", { x: x - 2, y: ty, width: 4, height: bulb - ty, fill: "key" });
    for (let v = 0; v <= 100; v += 10){ const y = z - (z - h) * v / 100; S(gg, "line", { x1: x + 5, y1: y, x2: x + (v % 50 ? 9 : 12), y2: y, stroke: "ink", "stroke-width": 1.2 }); }
    return ty;
  }
  function flame(g, cx, by, w, h, o = {}){
    if (h < 1) return;
    const pts = [];
    for (let i = 0; i <= 16; i++){ const a = Math.PI * i / 16, r = Math.sin(a); pts.push([cx - w * Math.cos(a) * (0.55 + 0.45 * r), by - h * Math.pow(r, 0.7) * (i < 8 ? 0.9 : 1)]); }
    pts.push([cx + w * 0.2, by - h * 1.05]);
    poly(g, pts, { fill: "key", stroke: "none", opacity: o.opacity });
    poly(g, pts.map(p => [cx + (p[0] - cx) * 0.5, by - (by - p[1]) * 0.55]), { fill: "obj", stroke: "none", opacity: o.opacity });
  }

  /* ---------- 压缩空气引火仪 ---------- */
  const PX = 230, YIN = 455, YP0 = 182, YP1 = 384;
  function drawCompress(g, s, k, a){
    const press = s < 1 ? 0 : s === 1 ? ease(sub(k, 0.15, 0.4)) : 1, yp = lerp(YP0, YP1, press);
    S(g, "rect", { x: 150, y: 470, width: 160, height: 14, rx: 3, fill: "soft", stroke: "ink", "stroke-width": 2 });
    S(g, "rect", { x: PX - 36, y: 168, width: 72, height: 302, fill: "soft", stroke: "ink", "stroke-width": 2.6 });
    S(g, "rect", { x: PX - 24, y: 168, width: 48, height: YIN - 168, fill: "bg", stroke: "ink", "stroke-width": 1.6 });
    // 空气分子
    const top = yp + 18, hot = press, burn = vis(s, k, 2);
    RND.slice(0, 18).forEach(([u, v, ph, w], i) => { const amp = 1 + 3.5 * hot, tt = (s + k) * 2;
      dot(g, [PX - 18 + 36 * u + amp * Math.sin(w * tt + ph), top + 6 + (YIN - 20 - top - 6) * v + amp * Math.cos(w * tt * 1.2 + ph)], { r: 3.6, color: "main", opacity: 0.8 }); });
    // 硝化棉
    [[-9, 0, 7], [0, -3, 8], [9, 0, 7], [-4, 3, 6], [5, 3, 6]].forEach(([dx, dy, r]) => S(g, "circle", { cx: PX + dx, cy: YIN - 9 + dy, r, fill: "bg", stroke: "aux", "stroke-width": 1.6, opacity: 1 - 0.7 * burn }));
    if (burn > 0){ const fh = (YIN - top - 6) * 0.95 * easeOut(sub(burn, 0, 0.5)) * (0.92 + 0.08 * Math.sin(k * 40)); flame(g, PX, YIN - 2, 20, fh);
      if (s === 2) pulse(g, [PX, YIN - 12], burn, "key", 12); }
    // 活塞与手柄
    S(g, "rect", { x: PX - 23, y: yp, width: 46, height: 18, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2 });
    S(g, "rect", { x: PX - 4, y: yp - 104, width: 8, height: 104, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
    S(g, "rect", { x: PX - 42, y: yp - 118, width: 84, height: 14, rx: 5, fill: "shade", stroke: "ink", "stroke-width": 2 });
    T(g, PX - 46, yp + 15, "活塞", { size: 18, anchor: "end", opacity: a });
    T(g, PX + 48, 230, "厚玻璃筒", { size: 18, opacity: a });
    seg(g, [PX + 14, YIN - 12], [PX + 60, YIN - 40], { color: "aux", width: 1.4, opacity: a });
    T(g, PX + 64, YIN - 38, "硝化棉", { size: 18, opacity: a });
    if (s === 1){ const ar = sub(k, 0, 0.25) * (1 - sub(k, 0.6, 0.9)); if (ar > 0){ arrow(g, PX + 76, 66, PX + 76, 150, "main", 4, { opacity: ar }); T(g, PX + 90, 112, "迅速下压", { size: 20, fill: "main", weight: 600, opacity: ar }); } }
    if (burn > 0) T(g, PX + 64, YIN - 74, "燃烧起来", { size: 20, fill: "key", weight: 600, opacity: sub(burn, 0.4, 0.8) });
  }
  /* ---------- 瓶塞跳起 ---------- */
  const BX = 222;
  const bottle = [[BX - 18, 190], [BX - 18, 232], [BX - 76, 270], [BX - 76, 470], [BX - 66, 480], [BX + 66, 480], [BX + 76, 470], [BX + 76, 270], [BX + 18, 232], [BX + 18, 190]];
  function drawCork(g, s, k, a){
    const pump = s < 1 ? 0 : s === 1 ? sub(k, 0.05, 0.85) : 1, pop = s < 2 ? 0 : s === 2 ? sub(k, 0.05, 1) : 1;
    // 水和瓶
    S(g, "rect", { x: BX - 76, y: 452, width: 152, height: 28, fill: "liquid" });
    poly(g, bottle, { close: false, width: 3 });
    seg(g, [BX - 76, 470], [BX - 66, 480], { width: 3 }); seg(g, [BX + 76, 470], [BX + 66, 480], { width: 3 });
    seg(g, [BX - 66, 480], [BX + 66, 480], { width: 3 });
    // 瓶内空气分子：打气时增多，瓶塞跳起后减少、运动变慢
    const n = Math.round(lerp(10, 30, pump) - 14 * easeOut(sub(pop, 0, 0.4))), amp = 1.5 + 2.5 * pump - 2.8 * sub(pop, 0, 0.5);
    RND.slice(0, n).forEach(([u, v, ph, w]) => { const tt = (s + k) * 2;
      dot(g, [BX - 62 + 124 * u + amp * Math.sin(w * tt + ph), 282 + 158 * v + amp * Math.cos(w * tt + ph)], { r: 3.4, color: "main", opacity: 0.75 }); });
    // 白雾
    const fog = ease(sub(pop, 0.2, 0.7));
    if (fog > 0){ const fg = S(g, "g", { opacity: fog });
      [[-30, 330, 40, 22], [24, 350, 44, 24], [-10, 395, 52, 26], [30, 420, 36, 18], [-40, 425, 30, 16], [0, 300, 30, 16]].forEach(([dx, y, rx, ry]) => S(fg, "ellipse", { cx: BX + dx, cy: y, rx, ry, fill: "aux", opacity: 0.28 }));
      const R = rng(3); for (let i = 0; i < 40; i++) dot(fg, [BX - 60 + 120 * R(), 290 + 150 * R()], { r: 1.8, color: "aux", opacity: 0.8 });
      seg(g, [BX - 46, 380], [BX - 104, 380], { color: "aux", width: 1.4, opacity: fog }); T(g, BX - 108, 386, "白雾", { size: 20, anchor: "end", fill: "key", weight: 600, opacity: sub(pop, 0.5, 0.9) }); }
    // 瓶塞（跳起时向上飞并转动）
    const fly = easeOut(sub(pop, 0, 0.45)), cy = 192 - 112 * fly, rot = 28 * fly, ctop = [BX + 3 * fly, cy - 14];
    const cork = S(g, "g", { transform: `rotate(${rot.toFixed(1)} ${BX} ${cy})` });
    poly(cork, [[BX - 22, cy - 14], [BX + 22, cy - 14], [BX + 17, cy + 14], [BX - 17, cy + 14]], { fill: "obj", width: 2.2 });
    seg(cork, [BX, cy - 14], [BX, cy + 26], { width: 2.4 });
    // 打气筒与软管
    const yp = 300 + 120 * Math.abs(Math.sin(Math.PI * 2 * pump));
    S(g, "rect", { x: 366, y: 470, width: 68, height: 10, rx: 2, fill: "soft", stroke: "ink", "stroke-width": 2 });
    S(g, "rect", { x: 380, y: 280, width: 40, height: 190, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
    S(g, "rect", { x: 382, y: yp, width: 36, height: 12, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
    seg(g, [400, yp], [400, yp - 76], { width: 4 }); seg(g, [376, yp - 76], [424, yp - 76], { width: 6 });
    S(g, "path", { d: `M420 458 L444 458 L444 130 Q444 118 432 118 L${BX + 30} 118 Q${ctop[0]} 118 ${ctop[0]} ${Math.min(ctop[1], 140)}`, fill: "none", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
    if (pump > 0 && pop === 0){ const pa = Math.min(1, pump * 3) * (s === 1 ? 1 : 1);
      [-10, 10].forEach(dx => arrow(g, BX + dx, 236 + 10 * pump + 10, BX + dx, 236 - 12 * pump + 0, "key", 2.6, { head: 9, opacity: pa * pump })); }
    T(g, BX - 30, 182, "瓶塞", { size: 18, anchor: "end", opacity: a * (1 - fly) });
    T(g, BX - 84, 474, "少量水", { size: 18, anchor: "end", opacity: a });
    T(g, 400, 508, "打气筒", { size: 18, anchor: "middle", opacity: a });
    if (pump > 0 && s === 1) T(g, 344, 250, "打气", { size: 20, anchor: "end", fill: "main", weight: 600, opacity: sub(k, 0, 0.2) });
    if (pop > 0) T(g, BX - 34, cy + 6, "瓶塞跳起", { size: 20, anchor: "end", fill: "key", weight: 600, opacity: sub(pop, 0.3, 0.6) });
  }
  /* ---------- 热传递 ---------- */
  const HB0 = 80, HB1 = 320, HBC = 200, HRIM = 300, HBOT = 480, LC = 370, LH = 332, TTOP = 200, TBULB = 450, TXC = 112;
  function drawHeat(g, s, k, a, P){
    const d = build(P), mv = s < 1 ? 0 : s === 1 ? sub(k, 0, 0.75) : 1, run = s < 2 ? 0 : s === 2 ? sub(k, 0.05, 0.95) : 1;
    const cx = lerp(405, HBC, ease(sub(mv, 0.25, 0.75))), lift = 190 * (ease(sub(mv, 0, 0.25)) - ease(sub(mv, 0.75, 1)));
    const Th = tempAt(d.th, d.tf, run), Tc = tempAt(d.tc, d.tf, run);
    const showLab = mv <= 0 || mv >= 1 ? 1 : 0;
    // 大烧杯
    S(g, "rect", { x: HB0, y: LC, width: HB1 - HB0, height: HBOT - LC, fill: "liquid" });
    S(g, "path", { d: `M${HB0 - 8} ${HRIM - 6} L${HB0} ${HRIM} L${HB0} ${HBOT} L${HB1} ${HBOT} L${HB1} ${HRIM} L${HB1 + 8} ${HRIM - 6}`, fill: "none", stroke: "ink", "stroke-width": 3, "stroke-linejoin": "round", "stroke-linecap": "round" });
    thermo(g, TXC, TTOP, TBULB, Tc);
    T(g, TXC, TTOP - 14, num(Tc, 1) + " ℃", { size: 18, anchor: "middle", fill: "main", weight: 600, opacity: showLab });
    T(g, HB0 - 12, HBOT - 30, "冷水", { size: 19, anchor: "end", fill: "main", weight: 600 });
    // 小烧杯（热水）
    const sg = S(g, "g", { transform: `translate(${(cx - HBC).toFixed(1)} ${(-lift).toFixed(1)})` }), L = HBC - 50, Rr = HBC + 50;
    S(sg, "rect", { x: L, y: LH, width: 100, height: HBOT - 2 - LH, fill: "liquid" });
    S(sg, "rect", { x: L, y: LH, width: 100, height: HBOT - 2 - LH, fill: "keyS", opacity: 0.85 * clamp((Th - Tc) / 60 + 0.25, 0, 1) });
    S(sg, "path", { d: `M${L - 7} 264 L${L} 270 L${L} ${HBOT - 2} L${Rr} ${HBOT - 2} L${Rr} 270 L${Rr + 7} 264`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round", "stroke-linecap": "round" });
    thermo(sg, HBC - 18, TTOP, TBULB, Th);
    T(sg, HBC + 24, HBOT - 16, "热水", { size: 18, anchor: "middle", fill: "key", weight: 600, halo: false });
    T(g, cx - 18, TTOP - 14, num(Th, 1) + " ℃", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: showLab });
    S(g, "line", { x1: 40, y1: HBOT + 2, x2: 465, y2: HBOT + 2, stroke: "ink", "stroke-width": 2 });
    // 第 4 步：能量从热水转移到冷水
    const e = vis(s, k, 3);
    if (e > 0 && s >= 3){ const L2 = 34 * easeOut(sub(e, 0, 0.6));
      [[385, -1], [420, -1], [385, 1], [420, 1]].forEach(([y, sd]) => arrow(g, HBC + sd * 42, y, HBC + sd * (42 + L2), y, "key", 3, { head: 10 }));
      if (s === 3) pulse(g, [HBC, 410], e, "key", 20); }
  }

  /* ---------- 右栏 ---------- */
  function graph(g, P, run, op){
    const d = build(P), X0 = 560, Y0 = 280, sx = t => X0 + 10 + 320 * t, sy = v => Y0 - v * 1.8, gg = S(g, "g", { opacity: op });
    arrow(gg, X0, Y0, 905, Y0, "ink", 2.4); arrow(gg, X0, Y0, X0, 72, "ink", 2.4);
    for (let v = 20; v <= 100; v += 20){ S(gg, "line", { x1: X0, y1: sy(v), x2: X0 + 5, y2: sy(v), stroke: "ink", "stroke-width": 1.6 }); T(gg, X0 - 8, sy(v) + 5, String(v), { size: 15, anchor: "end", fill: "aux" }); }
    T(gg, X0 - 8, Y0 + 5, "0", { size: 15, anchor: "end", fill: "aux" });
    T(gg, X0 + 12, 82, "温度/℃", { size: 17 });
    T(gg, 905, Y0 + 26, "时间", { size: 17, anchor: "end" });
    const curve = (T0, col) => { const n = Math.max(2, Math.round(60 * run)), pts = []; for (let i = 0; i <= n; i++){ const t = run * i / n; pts.push([sx(t), sy(tempAt(T0, d.tf, t))]); }
      poly(gg, pts, { close: false, stroke: col, width: 3.4 }); };
    if (run > 0){ curve(d.th, "key"); curve(d.tc, "main"); }
    dot(gg, [sx(0), sy(d.th)], { r: 4.5, color: "key" }); dot(gg, [sx(0), sy(d.tc)], { r: 4.5, color: "main" });
    T(gg, sx(0) + 10, sy(d.th) - 10, "热水 " + num(d.th) + " ℃", { size: 17, fill: "key", weight: 600 });
    T(gg, sx(0) + 10, sy(d.tc) + 22, "冷水 " + num(d.tc) + " ℃", { size: 17, fill: "main", weight: 600 });
    if (run >= 1){ seg(gg, [X0, sy(d.tf)], [sx(1), sy(d.tf)], { color: "aux", width: 1.8, dash: "6 5" });
      T(gg, sx(1) + 6, sy(d.tf) - 12, "都是 " + num(d.tf, 1) + " ℃", { size: 17, anchor: "end", fill: "ok", weight: 600 }); }
  }
  const CHAIN = {
    compress: ["压下活塞，活塞对筒内空气做功", "空气的内能增加，温度升高", "达到硝化棉的着火点，硝化棉燃烧"],
    cork: ["瓶内空气推动瓶塞，对瓶塞做功", "空气的内能减少，温度降低", "水蒸气液化成小水滴，出现白雾"] };
  function chain(g, mode, q){
    CHAIN[mode].forEach((txt, i) => { const o = sub(q, i * 0.3, i * 0.3 + 0.3); if (o <= 0) return; const y = 112 + i * 76;
      T(g, 712, y, txt, { size: 20, anchor: "middle", fill: i === 1 ? "key" : "ink", weight: i === 1 ? 600 : 400, opacity: o });
      if (i < 2) arrow(g, 712, y + 14, 712, y + 14 + 38 * sub(q, i * 0.3 + 0.2, i * 0.3 + 0.35), "aux", 2.4, { head: 10 }); });
  }
  function flow(g, mode, q, op){
    const gg = S(g, "g", { opacity: op * sub(q, 0, 0.3) });
    const L = mode === "compress" ? "机械能" : mode === "cork" ? "内能" : "热水（高温）", R = mode === "compress" ? "内能" : mode === "cork" ? "机械能" : "冷水（低温）";
    const lab = mode === "heat" ? "内能转移" : "做功", note = mode === "compress" ? "外界对物体做功，物体内能增加" : mode === "cork" ? "物体对外界做功，物体内能减少" : "热水内能减少，冷水内能增加";
    [[500, L], [784, R]].forEach(([x, t]) => { S(gg, "rect", { x, y: 344, width: 140, height: 50, rx: 10, fill: "soft", stroke: "ink", "stroke-width": 2 }); T(gg, x + 70, 376, t, { size: 20, anchor: "middle", weight: 600 }); });
    const pa = easeOut(sub(q, 0.25, 0.7));
    if (pa > 0) arrow(gg, 646, 369, lerp(646, 778, pa), 369, "key", 3.6);
    T(gg, 712, 358, lab, { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(q, 0.5, 0.8) });
    T(gg, 712, 432, note, { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(q, 0.65, 1) });
  }
  function table(g, mode, q){
    const gg = S(g, "g", { opacity: sub(q, 0, 0.3) }), x0 = 490, xs = [x0, 572, 751, 930], ys = [322, 368, 414, 460];
    S(gg, "rect", { x: x0, y: ys[0], width: 440, height: ys[3] - ys[0], rx: 8, fill: "soft" });
    const col = mode === "heat" ? 2 : 1;
    S(gg, "rect", { x: xs[col] + 2, y: ys[0] + 2, width: xs[col + 1] - xs[col] - 4, height: ys[3] - ys[0] - 4, rx: 6, fill: "none", stroke: "key", "stroke-width": 2.4 });
    [1, 2].forEach(i => S(gg, "line", { x1: x0, y1: ys[i], x2: 930, y2: ys[i], stroke: "aux", "stroke-width": 1.2 }));
    [1, 2].forEach(i => S(gg, "line", { x1: xs[i], y1: ys[0], x2: xs[i], y2: ys[3], stroke: "aux", "stroke-width": 1.2 }));
    const cell = (c, r, t, o = {}) => T(gg, (xs[c] + xs[c + 1]) / 2, ys[r] + 30, t, { size: o.size || 18, anchor: "middle", weight: o.w || 400, fill: o.fill || "ink", halo: false });
    cell(1, 0, "做功", { size: 21, w: 600, fill: "main" }); cell(2, 0, "热传递", { size: 21, w: 600, fill: "main" });
    cell(0, 1, "实质", { w: 600 }); cell(1, 1, "能量的转化"); cell(2, 1, "能量的转移");
    cell(0, 2, "例子", { w: 600 }); cell(1, 2, "压缩空气、摩擦生热", { size: 17 }); cell(2, 2, "烧水、晒太阳取暖", { size: 17 });
    T(g, 710, 512, "做功和热传递都能改变物体的内能", { size: 22, anchor: "middle", fill: "key", weight: 600, opacity: sub(q, 0.4, 0.8) });
    T(g, 710, 546, "两种方式在改变内能上是等效的", { size: 19, anchor: "middle", fill: "ink", opacity: sub(q, 0.6, 1) });
  }

  return {
    id: "phys-internal-energy", subject: "物理", module: "内能", title: "改变内能的两种方式",
    desc: "三个演示实验：压缩空气引火仪（外界做功，内能增加）、瓶塞跳起出现白雾（物体对外做功，内能减少）、热水放进冷水（热传递，温度按数值变化到相同）。最后对比做功与热传递。讲改变内能的方式时用。",
    kps: ["内能", "做功可以改变物体的内能", "热传递可以改变物体的内能", "做功的实质是能量的转化", "热传递的实质是能量的转移", "热传递的方向：从高温物体到低温物体"],
    params: [
      { key: "mode", label: "实验", values: ["compress", "cork", "heat"], names: ["做功：压缩空气引火仪", "做功：瓶塞跳起", "热传递：热水放进冷水"] },
      { key: "tHot", label: "热水初温（只用于热传递）", min: 40, max: 90, step: 5, unit: "℃", optional: true },
      { key: "tCold", label: "冷水初温（只用于热传递）", min: 0, max: 30, step: 5, unit: "℃", optional: true } ],
    presets: [
      { name: "压缩空气引火仪", p: { mode: "compress" } },
      { name: "瓶塞跳起，出现白雾", p: { mode: "cork" } },
      { name: "热传递：80 ℃ 热水放进 20 ℃ 冷水", p: { mode: "heat", tHot: 80, tCold: 20 } },
      { name: "热传递：温差较小", p: { mode: "heat", tHot: 45, tCold: 25 } } ],
    stepNames: ["实验装置", "操作", "现象", "内能的变化", "结论"],
    dur: [1500, 2600, 3000, 2800, 2400],
    caption(P, s){
      const d = build(P), m = P.mode;
      if (s === 4) return `<b>做功</b>和<b>热传递</b>都能改变物体的内能。做功是能量的<b>转化</b>，热传递是能量的<b>转移</b>。`;
      if (m === "compress") return [
        `在厚玻璃筒底部放一小团硝化棉，筒内封着一些空气，上面是活塞。`,
        `用力把活塞<b>迅速压下</b>，筒内的空气被压缩。`,
        `硝化棉<b>燃烧起来</b>了！没有点火，筒内空气的温度却升高到了硝化棉的着火点。`,
        `活塞对空气<b>做功</b>，空气的<b>内能增加</b>、温度升高：机械能转化为内能。`][s];
      if (m === "cork") return [
        `瓶内装少量水，用瓶塞塞紧瓶口，打气筒通过穿过瓶塞的管子与瓶相连。`,
        `用打气筒往瓶里<b>打气</b>，瓶内的空气越来越多，压强越来越大。`,
        `瓶塞<b>跳起来</b>，同时瓶内出现了<b>白雾</b>。`,
        `瓶内空气推动瓶塞<b>做功</b>，<b>内能减少</b>、温度降低，水蒸气液化成小水滴：内能转化为机械能。`][s];
      return [
        `大烧杯里是 ${num(d.tc)} ℃ 的冷水，小烧杯里是 ${num(d.th)} ℃ 的热水，两杯水的质量相等。`,
        `把小烧杯放进大烧杯里，用两支温度计分别测两杯水的温度。`,
        `热水温度下降，冷水温度上升，最后都是 <b>${num(d.tf, 1)} ℃</b>（不计热量损失），之后不再变化。`,
        `能量从高温的热水<b>转移</b>到低温的冷水：热水内能减少，冷水内能增加。这就是<b>热传递</b>。`][s];
    },
    draw(g, P, s, k){
      const m = P.mode, a0 = vis(s, k, 0), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, "改变内能的两种方式", { size: 27, fill: "main", weight: 600, halo: false });
      const ag = S(g, "g", { opacity: a0 });
      if (m === "compress") drawCompress(ag, s, k, a0); else if (m === "cork") drawCork(ag, s, k, a0); else drawHeat(ag, s, k, a0, P);
      // 右栏
      if (m === "heat") graph(g, P, s < 2 ? 0 : s === 2 ? sub(k, 0.05, 0.95) : 1, a0);
      else if (a3 > 0) chain(g, m, a3);
      if (a3 > 0) flow(g, m, a3, 1 - sub(a4, 0, 0.3));
      if (a4 > 0) table(g, m, sub(a4, 0.2, 1));
    }
  };
})());
