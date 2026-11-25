/* 分子之间有间隔：四个情景（压缩注射器 / 水与酒精混合 / 热胀冷缩 / 水的三态），左边看现象，右边看微观示意 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, pulse } = JY;
  const R = { H: 15, O: 22, N: 21 };
  const MOL = { H2O: [["O", 0, -5], ["H", -25, 14], ["H", 25, 14]], N2: [["N", -18, 0], ["N", 18, 0]], O2: [["O", -19, 0], ["O", 19, 0]] };
  const SC = 0.6;                                          // 微观示意里分子的缩放
  function mol(g, f, x, y, rot = 0, o = 1, sc = SC){
    if (f === "H2O" && sc === SC) sc = 0.5;
    const gg = S(g, "g", { opacity: o });
    if (f === "W"){ S(gg, "circle", { cx: x, cy: y, r: 8, fill: "main", stroke: "ink", "stroke-width": 1.4 }); return gg; }
    if (f === "E"){ S(gg, "circle", { cx: x, cy: y, r: 20, fill: "alt", stroke: "ink", "stroke-width": 1.6 }); return gg; }
    const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180);
    MOL[f].forEach(([e, dx, dy]) => S(gg, "circle", { cx: x + (dx * c - dy * s) * sc, cy: y + (dx * s + dy * c) * sc, r: R[e] * sc, fill: "a" + e, stroke: "ink", "stroke-width": 1.4 }));
    return gg;
  }
  function legend(g, items, x, y, o){
    const gg = S(g, "g", { opacity: o }); let cx = x;
    items.forEach(([f, name]) => { const w = f === "E" ? 22 : f === "W" ? 10 : 26; mol(gg, f, cx + w, y - 6, 0, 1, f === "H2O" ? 0.55 : SC); const t = T(gg, cx + 2 * w + 8, y, name, { size: 17, halo: false }); cx += 2 * w + 8 + t.getComputedTextLength() + 22; });
    return gg;
  }
  const box = (g, x, y, w, h, o = 1, dash) => S(g, "rect", { x, y, width: w, height: h, rx: 8, fill: "soft", stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": dash, opacity: o });
  const SCENES = {
    syringe: { name: "压缩注射器里的空气和水", conc: "气体分子间隔大，容易压缩；液体分子间隔小，难压缩" },
    mix: { name: "50 mL 水与 50 mL 酒精混合", conc: "分子之间有间隔，混合后总体积小于两者之和" },
    thermal: { name: "热胀冷缩（压瘪的乒乓球）", conc: "温度升高，分子间隔变大；温度降低，间隔变小" },
    states: { name: "水的三态变化", conc: "物质状态改变，是分子间隔和排列方式发生了变化" } };

  /* ---------- 情景 1：注射器 ---------- */
  const AIR = [[0.16, 0.28, "N2", 20], [0.5, 0.3, "N2", -35], [0.84, 0.26, "O2", 25],
               [0.17, 0.72, "N2", -15], [0.5, 0.7, "N2", 30], [0.84, 0.74, "N2", -40]];
  const WAT = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 7; i++) WAT.push([(i + 0.5) / 7, (j + 0.5) / 3, "H2O", ((i * 7 + j * 3) % 5 - 2) * 14 + (j % 2 ? 180 : 0)]);
  function syringe(g, y, px, water, o){
    const x0 = 80, x1 = 330, h = 50, gg = S(g, "g", { opacity: o });
    if (water) S(gg, "rect", { x: x0, y: y - h / 2, width: px - x0, height: h, fill: "liquid" });
    S(gg, "rect", { x: 56, y: y - 6, width: 24, height: 12, fill: "bg", stroke: "ink", "stroke-width": 2 });
    S(gg, "rect", { x: 44, y: y - 10, width: 14, height: 20, rx: 4, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
    for (let i = 1; i < 10; i++) S(gg, "line", { x1: x0 + i * 25, y1: y - h / 2, x2: x0 + i * 25, y2: y - h / 2 + (i % 2 ? 7 : 12), stroke: "ink", "stroke-width": 1.2 });
    S(gg, "rect", { x: px, y: y - h / 2 + 2, width: 10, height: h - 4, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
    S(gg, "rect", { x: px + 10, y: y - 5, width: 112, height: 10, fill: "bg", stroke: "ink", "stroke-width": 1.8 });
    S(gg, "rect", { x: px + 122, y: y - 28, width: 8, height: 56, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
    S(gg, "path", { d: `M${x1 + 8} ${y - h / 2 - 6} L${x1} ${y - h / 2} L${x0} ${y - h / 2} L${x0} ${y + h / 2} L${x1} ${y + h / 2} L${x1 + 8} ${y + h / 2 + 6}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
  }
  function drawSyringe(g, s, k){
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3);
    const push = ease(sub(a0, 0.3, 0.85)), pA = lerp(320, 212, push), pW = lerp(320, 316, push);
    [[170, pA, false, "空气", "容易被压缩", "key"], [400, pW, true, "水", "很难被压缩", "ink"]].forEach(([y, px, w, nm, res, col]) => {
      syringe(g, y, px, w, sub(a0, 0, 0.25));
      T(g, 82, y - 40, nm, { size: 19, weight: 600, opacity: sub(a0, 0, 0.25) });
      T(g, 82, y + 56, "堵住注射器口，推活塞", { size: 17, fill: "aux", opacity: sub(a0, 0, 0.25) * (1 - sub(a0, 0.85, 1)) });
      T(g, 82, y + 56, res, { size: 19, weight: 600, fill: col, opacity: sub(a0, 0.85, 1) });
      if (s === 0 && k < 0.9) arrow(g, px + 190, y, px + 140, y, "key", 3);
    });
    // 微观：两个“管子”
    if (a1 > 0){
      legend(g, [["N2", "氮分子"], ["O2", "氧分子"], ["H2O", "水分子"]], 520, 72, sub(a1, 0, 0.3));
      const fA = lerp(1, 0.55, ease(a2)), fW = lerp(1, 0.985, ease(a2)), X = 520, W = 380, H = 110;
      [[115, AIR, fA, "空气中的分子（示意）"], [345, WAT, fW, "水中的分子（示意）"]].forEach(([y0, list, f, nm]) => {
        const gg = S(g, "g", { opacity: sub(a1, 0, 0.3) });
        if (a2 > 0) S(gg, "rect", { x: X, y: y0, width: W, height: H, rx: 8, fill: "none", stroke: "aux", "stroke-width": 1.4, "stroke-dasharray": "5 5" });
        box(gg, X, y0, W * f, H);
        T(gg, X, y0 - 10, nm, { size: 17, fill: "aux", halo: false });
        list.forEach((m, i) => mol(gg, m[2], X + m[0] * W * f, y0 + m[1] * H, m[3], sub(a1, 0.1 + 0.4 * i / list.length, 0.5 + 0.4 * i / list.length)));
      });
      if (a2 > 0){
        T(g, (X + W * fA + X + W) / 2, 115 + H / 2 + 6, "间隔变小", { size: 18, fill: "key", weight: 600, anchor: "middle", opacity: sub(a2, 0.6, 1) });
        T(g, X + W, 345 + H + 26, "几乎没有变化", { size: 18, anchor: "end", opacity: sub(a2, 0.6, 1) });
      }
      if (a3 > 0){
        T(g, 900, 105, "6 个 → 6 个", { size: 18, fill: "ok", weight: 600, anchor: "end", opacity: a3 });
        T(g, 900, 335, "21 个 → 21 个", { size: 18, fill: "ok", weight: 600, anchor: "end", opacity: a3 });
      }
    }
  }

  /* ---------- 情景 2：水与酒精混合 ---------- */
  const MIX_E = [[23, 23], [101, 23], [179, 23], [62, 67], [140, 67], [218, 67], [23, 111], [101, 111], [179, 111]];
  const MIX_W = [[51, 11], [69, 11], [147, 11], [207, 11], [225, 11], [60, 27], [216, 27], [233, 33], [75, 38], [153, 38], [125, 41], [203, 41], [11, 51], [88, 51], [31, 52], [109, 52], [187, 52], [20, 67], [175, 67], [112, 78], [190, 78], [34, 79], [88, 83], [166, 83], [47, 93], [125, 93], [233, 93], [73, 95], [151, 95], [218, 103], [137, 107], [233, 113], [208, 119], [72, 120], [51, 124], [129, 124]];
  const PX = 2.4, CB = 470;                                // 量筒：每毫升像素、底
  function cylinder(g, cx, w, cap, vol, o, ticks){
    const top = CB - cap * PX - 12, x0 = cx - w / 2, x1 = cx + w / 2, gg = S(g, "g", { opacity: o });
    if (vol > 0) S(gg, "rect", { x: x0, y: CB - vol * PX, width: w, height: vol * PX, fill: "liquid" });
    if (vol > 0) S(gg, "line", { x1: x0, y1: CB - vol * PX, x2: x1, y2: CB - vol * PX, stroke: "main", "stroke-width": 1.6 });
    for (let v = ticks; v <= cap; v += ticks) S(gg, "line", { x1: x0, y1: CB - v * PX, x2: x0 + (v % (ticks * 5) === 0 ? 16 : 9), y2: CB - v * PX, stroke: "ink", "stroke-width": 1.3 });
    S(gg, "path", { d: `M${x0 - 6} ${top - 4} L${x0} ${top + 2} L${x0} ${CB} L${x1} ${CB} L${x1} ${top}`, fill: "none", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
    S(gg, "path", { d: `M${x0 - 16} ${CB + 8} L${x1 + 16} ${CB + 8} L${x1 + 16} ${CB} L${x0 - 16} ${CB} Z`, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
    return gg;
  }
  function drawMix(g, s, k){
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), ap = sub(a0, 0, 0.2);
    const f1 = ease(sub(a0, 0.25, 0.55)), f2 = ease(sub(a0, 0.6, 0.9)), mixV = 50 * f1 + 47 * f2;  // 混合后约 97 mL（小于 100 mL）
    cylinder(g, 80, 40, 50, 50 * (1 - f1), ap, 5); cylinder(g, 180, 40, 50, 50 * (1 - f2), ap, 5); cylinder(g, 340, 56, 100, mixV, ap, 5);
    T(g, 80, 510, "50 mL 水", { size: 18, anchor: "middle", opacity: ap });
    T(g, 180, 510, "50 mL 酒精", { size: 18, anchor: "middle", opacity: ap });
    T(g, 340, 510, "混合", { size: 18, anchor: "middle", opacity: ap });
    if (s === 0 && k > 0.2 && k < 0.92) arrow(g, f2 > 0 ? 205 : 105, 300, 300, 216, "aux", 2.2, { dash: "6 5" });
    const y100 = CB - 100 * PX;
    S(g, "line", { x1: 300, y1: y100, x2: 380, y2: y100, stroke: "key", "stroke-width": 1.6, "stroke-dasharray": "5 4", opacity: ap });
    T(g, 386, y100 + 6, "100 mL", { size: 17, fill: "key", opacity: ap });
    const r = sub(a0, 0.88, 1);
    if (r > 0){ arrow(g, 420, y100 + 48, 372, CB - mixV * PX + 2, "key", 2.4, { opacity: r });
      T(g, 400, y100 + 72, "小于 100 mL", { size: 19, fill: "key", weight: 600, opacity: r }); }
    if (a1 <= 0) return;
    legend(g, [["W", "水分子"], ["E", "酒精分子（示意）"]], 520, 80, sub(a1, 0, 0.3));
    const WX = 515, EX = 695, BY = 128, B = 135, MX = 560, MY = 332;
    const src = sub(a1, 0, 0.3) * (1 - 0.65 * sub(a2, 0.6, 1));
    box(g, WX, BY, B, B, src); box(g, EX, BY, B, B, src);
    T(g, 672, BY + B / 2 + 10, "+", { size: 28, anchor: "middle", opacity: src, halo: false });
    T(g, WX, BY - 8, "50 mL 水", { size: 16, fill: "aux", opacity: src, halo: false });
    T(g, EX, BY - 8, "50 mL 酒精", { size: 16, fill: "aux", opacity: src, halo: false });
    if (a2 > 0){
      const gm = S(g, "g", { opacity: sub(a2, 0, 0.3) });
      S(gm, "rect", { x: MX, y: MY, width: 270, height: B, rx: 8, fill: "none", stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "6 5" });
      box(gm, MX, MY, 244, B);
      T(gm, MX, MY - 10, "混合后", { size: 17, fill: "aux", halo: false });
      T(gm, MX + 270, MY + B + 24, "虚线：混合前两者体积之和", { size: 16, fill: "aux", anchor: "end", halo: false });
      arrow(g, 680, BY + B + 10, 680, MY - 30, "aux", 2.2, { opacity: sub(a2, 0, 0.3) });
    }
    const items = []; MIX_W.forEach((p, i) => items.push(["W", WX + 18 + (i % 6) * 20, BY + 18 + Math.floor(i / 6) * 20, p]));
    MIX_E.forEach((p, i) => items.push(["E", EX + 23 + (i % 3) * 44.5, BY + 23 + Math.floor(i / 3) * 44.5, p]));
    items.forEach(([f, x, y, p], i) => { const d = (i * 0.37) % 0.4, t = ease(sub(a2, d, d + 0.6)), lift = -40 * Math.sin(Math.PI * t);
      mol(g, f, lerp(x, MX + p[0], t), lerp(y, MY + p[1], t) + lift, 0, sub(a1, 0.1 + 0.4 * (i % 9) / 9, 0.5 + 0.4 * (i % 9) / 9)); });
    if (a2 > 0) T(g, MX + 270, MY - 10, "分子进入彼此的间隔", { size: 17, fill: "key", weight: 600, anchor: "end", opacity: sub(a2, 0.7, 1) });
    if (a3 > 0) T(g, MX + 135, MY + B + 56, "水分子 36 个、酒精分子 9 个，混合前后不变", { size: 17, fill: "ok", weight: 600, anchor: "middle", opacity: a3 });
  }

  /* ---------- 情景 3：热胀冷缩 ---------- */
  const GAS = [[0.15, 0.2, "N2", 15], [0.45, 0.17, "N2", -25], [0.76, 0.22, "O2", 10], [0.28, 0.5, "N2", 30], [0.58, 0.48, "N2", -10], [0.88, 0.52, "N2", 40],
               [0.12, 0.8, "O2", -30], [0.40, 0.82, "N2", 5], [0.66, 0.8, "N2", -40], [0.9, 0.85, "N2", 20]];
  function drawThermal(g, s, k){
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), ap = sub(a0, 0, 0.2);
    const x0 = 90, x1 = 390, top = 230, lv = 330, gg = S(g, "g", { opacity: ap });
    S(gg, "rect", { x: x0, y: lv, width: x1 - x0, height: CB - lv, fill: "liquid" });
    // 乒乓球：凹陷逐渐鼓起
    const dent = 1 - ease(sub(a0, 0.3, 0.85)), C = [240, lv - 36], Rb = 52, pts = [];
    for (let i = 0; i < 120; i++){ const th = i / 120 * 2 * Math.PI, dth = Math.atan2(Math.sin(th + 2.1), Math.cos(th + 2.1)), r = Rb - 24 * dent * Math.exp(-(dth * dth) / 0.16); pts.push((C[0] + r * Math.cos(th)).toFixed(1) + "," + (C[1] + r * Math.sin(th)).toFixed(1)); }
    S(gg, "polygon", { points: pts.join(" "), fill: "obj", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
    S(gg, "line", { x1: x0, y1: lv, x2: x1, y2: lv, stroke: "main", "stroke-width": 1.6 });
    S(gg, "path", { d: `M${x0 - 8} ${top - 6} L${x0} ${top + 2} L${x0} ${CB - 8} Q${x0} ${CB} ${x0 + 8} ${CB} L${x1 - 8} ${CB} Q${x1} ${CB} ${x1} ${CB - 8} L${x1} ${top}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    [[130, 0], [150, 1], [338, 2], [358, 3]].forEach(([x, ph]) => { let d = `M${x} ${lv - 6}`; for (let i = 1; i <= 7; i++) d += ` L${x + 4 * Math.sin(i * 1.4 + ph)} ${lv - 6 - i * 7}`; S(gg, "path", { d, fill: "none", stroke: "aux", "stroke-width": 1.8, "stroke-linecap": "round" }); });
    T(gg, x0 + 14, CB - 16, "热水", { size: 18, fill: "main", halo: false });
    T(g, 240, 200, "压瘪的乒乓球", { size: 18, anchor: "middle", opacity: ap * (1 - sub(a0, 0.85, 1)) });
    T(g, 240, 200, "鼓起来，恢复原状", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a0, 0.85, 1) });
    if (a1 <= 0) return;
    legend(g, [["N2", "氮分子"], ["O2", "氧分子"]], 560, 80, sub(a1, 0, 0.3));
    const f = lerp(1, 1.3, ease(a2)), W = 230 * f, H = 160 * f, cx = 720, cy = 300, gm = S(g, "g", { opacity: sub(a1, 0, 0.3) });
    box(gm, cx - W / 2, cy - H / 2, W, H);
    if (a2 > 0) S(gm, "rect", { x: cx - 115, y: cy - 80, width: 230, height: 160, rx: 8, fill: "none", stroke: "aux", "stroke-width": 1.4, "stroke-dasharray": "5 5", opacity: sub(a2, 0.3, 0.7) });
    T(gm, cx, 168, "球内气体的分子（示意）", { size: 17, fill: "aux", anchor: "middle", halo: false, opacity: 1 - sub(a2, 0, 0.2) });
    GAS.forEach((m, i) => mol(g, m[2], cx - W / 2 + m[0] * W, cy - H / 2 + m[1] * H, m[3], sub(a1, 0.1 + 0.4 * i / GAS.length, 0.5 + 0.4 * i / GAS.length)));
    if (a2 > 0){
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => { const px = cx + sx * W / 2, py = cy + sy * H / 2; arrow(g, px - sx * 10, py - sy * 10, px + sx * 20, py + sy * 20, "key", 2.4, { opacity: sub(a2, 0.2, 0.6) * (1 - a3) }); });
      T(g, cx, 440, "受热：分子间隔变大，气体体积变大", { size: 18, fill: "key", weight: 600, anchor: "middle", opacity: sub(a2, 0.5, 1) });
    }
    if (a3 > 0) T(g, cx, 472, "分子个数（10 个）和大小都没有变", { size: 18, fill: "ok", weight: 600, anchor: "middle", opacity: a3 });
  }

  /* ---------- 情景 4：水的三态 ---------- */
  const ICE = [], LIQ = [], VAP = [[0.12, 0.2, -30], [0.42, 0.14, 50], [0.75, 0.2, 10], [0.25, 0.52, 120], [0.58, 0.47, -60], [0.9, 0.5, 200], [0.1, 0.84, 80], [0.47, 0.83, -15], [0.8, 0.82, 160]];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++){ ICE.push([(i - 1) * 54, (j - 1) * 42, (i + j) % 2 ? 180 : 0]); LIQ.push([(i - 1) * 46 + ((i * 5 + j * 3) % 5 - 2) * 1.5, (j - 1) * 36 + ((i * 3 + j) % 3 - 1) * 1.5, ((i * 7 + j * 11) % 9 - 4) * 12]); }
  function beakerS(g, cx, w, h, lv, o){
    const x0 = cx - w / 2, x1 = cx + w / 2, bot = 236, top = bot - h, gg = S(g, "g", { opacity: o });
    if (lv) S(gg, "rect", { x: x0, y: bot - lv, width: w, height: lv, fill: "liquid" });
    S(gg, "path", { d: `M${x0 - 6} ${top - 5} L${x0} ${top + 2} L${x0} ${bot - 6} Q${x0} ${bot} ${x0 + 6} ${bot} L${x1 - 6} ${bot} Q${x1} ${bot} ${x1} ${bot - 6} L${x1} ${top}`, fill: "none", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
    return gg;
  }
  function drawStates(g, s, k){
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3);
    const XS = [160, 420, 730], o1 = sub(a0, 0, 0.3), o2 = sub(a0, 0.3, 0.6), o3 = sub(a0, 0.6, 0.9);
    let gg = beakerS(g, XS[0], 100, 96, 0, o1);
    S(gg, "rect", { x: XS[0] - 26, y: 236 - 54, width: 52, height: 52, rx: 6, fill: "liquid", stroke: "main", "stroke-width": 2 });
    S(gg, "path", { d: `M${XS[0] - 16} ${236 - 42} L${XS[0] - 4} ${236 - 42}`, stroke: "bg", "stroke-width": 3, "stroke-linecap": "round" });
    beakerS(g, XS[1], 100, 96, 40, o2);
    gg = beakerS(g, XS[2], 100, 96, 46, o3);
    [[-26, 0], [0, 1.5], [26, 3]].forEach(([dx, ph]) => { let d = `M${XS[2] + dx} 178`; for (let i = 1; i <= 7; i++) d += ` L${XS[2] + dx + 5 * Math.sin(i * 1.3 + ph)} ${178 - i * 9}`; S(gg, "path", { d, fill: "none", stroke: "aux", "stroke-width": 2, "stroke-linecap": "round" }); });
    [[-30, 222], [-8, 212], [18, 226], [34, 214]].forEach(([dx, y]) => S(gg, "circle", { cx: XS[2] + dx, cy: y, r: 3.5, fill: "bg", stroke: "main", "stroke-width": 1.4 }));
    T(g, XS[0], 266, "冰（固态）", { size: 18, anchor: "middle", opacity: o1 });
    T(g, XS[1], 266, "水（液态）", { size: 18, anchor: "middle", opacity: o2 });
    T(g, XS[2], 266, "水蒸气（气态）", { size: 18, anchor: "middle", opacity: o3 });
    [[XS[0] + 70, XS[1] - 70, "熔化", o2], [XS[1] + 70, XS[2] - 75, "汽化", o3]].forEach(([xa, xb, nm, o]) => { if (o > 0){ arrow(g, xa, 190, lerp(xa, xb, easeOut(o)), 190, "ink", 2.6); T(g, (xa + xb) / 2, 178, nm, { size: 18, anchor: "middle", opacity: o }); } });
    if (a1 <= 0) return;
    const BY = 410, sizes = [[176, 140], [156, 120], [320, 196]], ob = sub(a1, 0, 0.3);
    legend(g, [["H2O", "水分子"]], 800, 40, ob);
    sizes.forEach(([w, h], i) => box(g, XS[i] - w / 2, BY - h / 2, w, h, ob));
    ICE.forEach((m, i) => mol(g, "H2O", XS[0] + m[0], BY + m[1], m[2], sub(a1, 0.1, 0.5)));
    LIQ.forEach((m, i) => mol(g, "H2O", XS[1] + m[0], BY + m[1], m[2], sub(a1, 0.3, 0.7)));
    const sp = ease(a2);                                    // 第 3 步：水蒸气里的分子从“挤在一起”散开
    if (a2 > 0) VAP.forEach((m, i) => { const fx = XS[2] - 160 + m[0] * 320, fy = BY - 98 + m[1] * 196, l = LIQ[i];
      mol(g, "H2O", lerp(XS[2] + l[0], fx, sp), lerp(BY + l[1], fy, sp), lerp(l[2], m[2], sp), sub(a2, 0, 0.15)); });
    if (a2 > 0){
      const go = sub(a2, 0.5, 1) * (1 - a3);
      T(g, XS[0], BY + 96, "排列整齐", { size: 17, fill: "key", anchor: "middle", weight: 600, opacity: go });
      T(g, XS[1], BY + 96, "间隔较小", { size: 17, fill: "key", anchor: "middle", weight: 600, opacity: go });
      T(g, XS[2], BY + 122, "间隔很大", { size: 17, fill: "key", anchor: "middle", weight: 600, opacity: go });
    }
    if (a3 > 0) XS.forEach((x, i) => T(g, x, BY + (i === 2 ? 122 : 96), "9 个水分子", { size: 17, fill: "ok", anchor: "middle", weight: 600, opacity: a3 }));
  }

  return {
    id: "chem-molecule-gap", subject: "化学", module: "物质构成的奥秘", title: "分子之间有间隔",
    desc: "四个情景（压缩注射器里的空气和水、水与酒精混合、压瘪的乒乓球放进热水、水的三态变化）：先看现象，再用分子示意图说明分子之间有间隔、间隔会变化而分子本身不变。讲“分子之间有间隔”时选它。",
    kps: ["分子之间有间隔", "气体分子间隔大、容易压缩", "热胀冷缩的微观解释", "物质三态变化的微观解释", "用分子的观点解释现象"],
    params: [
      { key: "scene", label: "情景", values: ["syringe", "mix", "thermal", "states"], names: ["压缩注射器里的空气和水", "50 mL 水与 50 mL 酒精混合", "热胀冷缩（压瘪的乒乓球）", "水的三态变化"] } ],
    presets: [
      { name: "压缩空气和水", p: { scene: "syringe" } },
      { name: "水与酒精混合", p: { scene: "mix" } },
      { name: "压瘪的乒乓球放进热水", p: { scene: "thermal" } },
      { name: "水的三态变化", p: { scene: "states" } } ],
    stepNames: ["看现象", "分子有间隔", "间隔怎样变", "什么没变", "结论"],
    caption(P, s){
      const c = {
        syringe: [`两支注射器分别吸入等体积的空气和水，堵住注射器口推活塞：<b>空气容易被压缩，水很难被压缩</b>。`,
          `放大看：空气中<b>分子之间的间隔很大</b>；水中分子挨得很近，间隔很小。`,
          `推活塞时，空气中分子间的<b>间隔变小</b>，体积就变小；水分子间隔本来就小，几乎压不动。`,
          `压缩前后，<b>分子的个数和大小都没有变</b>，变的只是分子之间的间隔。`,
          `结论：<b>分子之间有间隔</b>。气体分子间隔大，容易压缩；液体、固体分子间隔小，难压缩。`],
        mix: [`把 50 mL 水和 50 mL 酒精混合，总体积<b>小于 100 mL</b>。少掉的体积到哪里去了？`,
          `水和酒精都由分子构成，<b>分子之间都有间隔</b>。小球大小只是示意。`,
          `混合时，分子彼此进入对方分子的<b>间隔</b>中，所以总体积小于两者体积之和。`,
          `混合前后，<b>分子的个数和大小都没有变</b>，变的是分子之间的间隔。`,
          `结论：<b>分子之间有间隔</b>，不同的液体混合后，总体积小于混合前的体积之和。`],
        thermal: [`把压瘪（没有破裂）的乒乓球放进热水里，<b>乒乓球鼓起来，恢复原状</b>。`,
          `乒乓球里有空气。放大看：气体<b>分子之间有间隔</b>。`,
          `受热时，球内气体分子间的<b>间隔变大</b>，气体体积膨胀，把凹进去的地方顶了起来。`,
          `受热前后，<b>分子的个数和大小都没有变</b>，变的只是分子之间的间隔。`,
          `结论：温度升高，分子间隔变大；温度降低，分子间隔变小。这就是<b>热胀冷缩</b>。`],
        states: [`冰熔化成水，水再汽化成水蒸气。同样多的水，变成水蒸气后<b>体积变大很多</b>。`,
          `放大看：冰和水都由<b>水分子</b>构成，分子之间有间隔。`,
          `水汽化成水蒸气时，<b>分子间隔变得很大</b>。冰中分子排列整齐，液态水中分子间隔较小。`,
          `状态变化前后，<b>水分子本身没有变</b>，个数也没有变，所以是物理变化。`,
          `结论：<b>分子之间有间隔</b>。物质三态变化，是分子间隔和排列方式发生了变化。`] };
      return c[P.scene][s];
    },
    draw(g, P, s, k){
      T(g, 24, 38, "分子之间有间隔", { size: 27, fill: "main", weight: 600, halo: false });
      if (P.scene === "syringe") drawSyringe(g, s, k);
      else if (P.scene === "mix") drawMix(g, s, k);
      else if (P.scene === "thermal") drawThermal(g, s, k);
      else drawStates(g, s, k);
      const a4 = vis(s, k, 4);
      if (a4 > 0) T(g, 480, 570, SCENES[P.scene].conc, { size: 24, anchor: "middle", fill: "ok", weight: 600, opacity: a4 });
    }
  };
})());
