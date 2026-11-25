/* 气体发生和收集装置的选择：按反应物状态和条件选发生装置，按密度和溶解性选收集装置，再演示收集、验满与检验 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, pulse } = JY;

  /* ---------- 化学数据 ---------- */
  const GAS = {
    O2:  { name: "氧气", f: "O_{2}", M: 32, big: true, dens: "比空气略大", sol: "不易溶于水", ok: ["water", "up"] },
    CO2: { name: "二氧化碳", f: "CO_{2}", M: 44, big: true, dens: "比空气大", sol: "能溶于水", ok: ["up"] },
    H2:  { name: "氢气", f: "H_{2}", M: 2, big: false, dens: "比空气小", sol: "难溶于水", ok: ["water", "down"] } };
  const METHOD = {
    KMnO4: { gas: "O2", heat: true, name: "加热高锰酸钾", rows: ["固体：高锰酸钾", "条件：加热"],
      L: [["2KMnO_{4}", "固体"]], cond: "△", R: ["K_{2}MnO_{4}", "MnO_{2}", "O_{2}↑"], under: "加热" },
    H2O2: { gas: "O2", heat: false, name: "过氧化氢与二氧化锰", solid: "二氧化锰", liquid: "过氧化氢溶液", rows: ["固体：二氧化锰", "液体：过氧化氢溶液", "条件：常温"],
      L: [["2H_{2}O_{2}", "液体"]], cond: "MnO_{2}", R: ["2H_{2}O", "O_{2}↑"], under: "常温" },
    CaCO3: { gas: "CO2", heat: false, name: "大理石与稀盐酸", solid: "大理石", liquid: "稀盐酸", rows: ["固体：大理石", "液体：稀盐酸", "条件：常温"],
      L: [["CaCO_{3}", "固体"], ["2HCl", "液体"]], cond: "", R: ["CaCl_{2}", "H_{2}O", "CO_{2}↑"], under: "常温" },
    Zn: { gas: "H2", heat: false, name: "锌与稀硫酸", solid: "锌粒", liquid: "稀硫酸", rows: ["固体：锌粒", "液体：稀硫酸", "条件：常温"],
      L: [["Zn", "固体"], ["H_{2}SO_{4}", "液体"]], cond: "", R: ["ZnSO_{4}", "H_{2}↑"], under: "常温" } };
  const CNAME = { water: "排水法", up: "向上排空气法", down: "向下排空气法" };

  /* ---------- 画法小工具 ---------- */
  const pathD = pts => "M" + pts.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L");
  function glass(g, pts, o = {}){
    const d = pathD(pts), w = o.w || 9;
    S(g, "path", { d, fill: "none", stroke: "ink", "stroke-width": w, "stroke-linejoin": "round", opacity: o.opacity });
    S(g, "path", { d, fill: "none", stroke: "bg", "stroke-width": w - 4.4, "stroke-linejoin": "round", opacity: o.opacity });
  }
  /* 折线的前一部分（t: 0→1） */
  function partial(pts, t){
    if (t >= 1) return pts; if (t <= 0) return [pts[0], pts[0]];
    const L = []; let tot = 0; for (let i = 1; i < pts.length; i++){ const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(d); tot += d; }
    let rem = tot * t; const out = [pts[0]];
    for (let i = 1; i < pts.length; i++){ if (rem >= L[i - 1]){ out.push(pts[i]); rem -= L[i - 1]; } else { const f = rem / L[i - 1]; out.push([lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)]); break; } }
    return out;
  }
  function clipOf(g, d){ const id = JY.uid("cg"), cp = S(S(g, "defs", {}), "clipPath", { id }); S(cp, "path", { d }); return `url(#${id})`; }
  function flame(g, x, y, h, o = {}){
    if (h <= 1) return;
    const pts = [], w = o.w || 11;
    for (let j = 0; j <= 14; j++){ const a = Math.PI * j / 14, r = Math.sin(a); pts.push([x - w * Math.cos(a) * (0.5 + 0.5 * r), y - h * Math.pow(r, 0.8)]); }
    JY.poly(g, pts, { fill: "key", stroke: "none", opacity: o.opacity == null ? 0.92 : o.opacity });
    JY.poly(g, pts.map(p => [x + (p[0] - x) * 0.45, y - (y - p[1]) * 0.5]), { fill: "obj", stroke: "none", opacity: o.opacity });
  }
  function bubbleSet(g, x, yb, yt, t, a, n = 5, spread = 5, r0 = 4){
    if (a <= 0 || yb - yt < 4) return;
    for (let i = 0; i < n; i++){ const ph = (t * 2.2 + i / n) % 1, y = lerp(yb - 4, yt + 4, ph);
      S(g, "circle", { cx: x + spread * Math.sin(ph * 7 + i * 2.1), cy: y, r: r0 + 2 * ph, fill: "bg", stroke: "ink", "stroke-width": 1.5, opacity: a * Math.min(1, ph / 0.12) }); }
  }
  /* 集气瓶：瓶口在 yM，瓶底在 yC（可在上也可在下） */
  function bottleD(cx, yM, yC){
    const sg = Math.sign(yC - yM), hn = 36, hb = 44, nk = 20;
    const a = yM + sg * nk, b = yM + sg * (nk + 12), c = yC - sg * 10;
    return `M${cx - hn} ${yM} L${cx - hn} ${a} Q${cx - hb} ${a} ${cx - hb} ${b} L${cx - hb} ${c} Q${cx - hb} ${yC} ${cx - hb + 10} ${yC} L${cx + hb - 10} ${yC} Q${cx + hb} ${yC} ${cx + hb} ${c} L${cx + hb} ${b} Q${cx + hb} ${a} ${cx + hn} ${a} L${cx + hn} ${yM}`;
  }
  function gasDots(g, x0, x1, y0, y1, a, seed = 0){
    if (a <= 0 || y1 - y0 < 6) return;
    const n = Math.round((x1 - x0) * (y1 - y0) / 900);
    for (let j = 0; j < n; j++){ const u = (0.37 + (j + seed) * 0.7548777) % 1, v = (0.61 + (j + seed) * 0.5698403) % 1;
      S(g, "circle", { cx: x0 + 5 + (x1 - x0 - 10) * u, cy: y0 + 4 + (y1 - y0 - 8) * v, r: 2.2, fill: "ok", opacity: a * 0.8 }); }
  }

  /* ---------- 发生装置 ---------- */
  // 固体加热型：试管
  const TM = [300, 370], TL = 206, TRr = 17, TA = 6.2 * Math.PI / 180;
  const tu = [-Math.cos(TA), -Math.sin(TA)], tv = [tu[1], -tu[0]];          // tu：从管口指向管底；tv：垂直于管、朝下
  const TW = (lx, ly) => [TM[0] + tu[0] * lx + tv[0] * ly, TM[1] + tu[1] * lx + tv[1] * ly];
  const LAMP = 140;
  function genHeat(g, a, k, s, st){
    const gg = S(g, "g", { opacity: a });
    // 铁架台
    S(gg, "rect", { x: 26, y: 505, width: 178, height: 10, rx: 2, fill: "aux", stroke: "ink", "stroke-width": 1.6 });
    S(gg, "line", { x1: 44, y1: 160, x2: 44, y2: 505, stroke: "ink", "stroke-width": 4.5, "stroke-linecap": "round" });
    const cl = TW(TL / 3, -TRr - 4);
    S(gg, "line", { x1: 44, y1: cl[1] - 2, x2: cl[0], y2: cl[1] - 2, stroke: "ink", "stroke-width": 4 });
    S(gg, "rect", { x: 38, y: cl[1] - 9, width: 14, height: 14, fill: "aux", stroke: "ink", "stroke-width": 1.6 });
    // 试管
    const out = [], R = TRr;
    out.push(TW(0, -R)); out.push(TW(TL - R, -R));
    for (let j = 1; j < 18; j++){ const f = -Math.PI / 2 + Math.PI * j / 18; out.push(TW(TL - R + R * Math.cos(f), R * Math.sin(f))); }
    out.push(TW(TL - R, R)); out.push(TW(0, R));
    JY.poly(gg, out, { fill: "bg", stroke: "none" });
    // 高锰酸钾
    const pw = [TW(TL - 82, R - 1.5), TW(TL - 62, R * 0.3)], Rr = R - 1.6, f0 = Math.asin(0.3 * R / Rr);
    for (let j = 0; j <= 10; j++){ const f = f0 + (Math.PI / 2 - f0) * j / 10; pw.push(TW(TL - R + Rr * Math.cos(f), Rr * Math.sin(f))); }
    JY.poly(gg, pw, { fill: "alt", stroke: "none" });
    JY.poly(gg, out, { close: false, stroke: "ink", width: 2.6 });
    // 棉花
    [[34, -5], [41, 4], [30, 6], [46, -3]].forEach(([lx, ly]) => { const p = TW(lx, ly); S(gg, "circle", { cx: p[0], cy: p[1], r: 7.5, fill: "bg", stroke: "aux", "stroke-width": 1.4 }); });
    // 夹子
    [-1, 1].forEach(sg => { const p = TW(TL / 3, sg * (R + 4)); S(gg, "rect", { x: p[0] - 8, y: p[1] - 3.5, width: 16, height: 7, rx: 2, fill: "aux", stroke: "ink", "stroke-width": 1.4 }); });
    // 橡皮塞与导管
    JY.poly(gg, [TW(-12, -R - 4), TW(22, -R + 1), TW(22, R - 1), TW(-12, R + 4)], { fill: "shade", stroke: "ink", width: 2 });
    // 酒精灯
    const lx = LAMP;
    S(gg, "path", { d: `M${lx - 40} 505 L${lx - 34} 448 Q${lx} 432 ${lx + 34} 448 L${lx + 40} 505 Z`, fill: "mainS", stroke: "ink", "stroke-width": 2.2, "stroke-linejoin": "round" });
    S(gg, "rect", { x: lx - 8, y: 426, width: 16, height: 12, fill: "soft", stroke: "ink", "stroke-width": 1.6 });
    S(gg, "line", { x1: lx, y1: 426, x2: lx, y2: 418, stroke: "ink", "stroke-width": 2.4 });
    if (st.burn > 0) flame(g, lx, 420, 64 * st.burn * (0.93 + 0.07 * Math.sin(k * 60)), { w: 12 });
    // 标注
    const lo = sub(a, 0.5, 1);
    if (lo > 0){
      const p1 = TW(TL - 60, -R - 16), p2 = TW(36, -R - 18);
      T(g, p1[0], p1[1], "高锰酸钾", { size: 17, anchor: "middle", fill: "alt", weight: 600, opacity: lo });
      T(g, p2[0] + 4, p2[1] - 4, "棉花", { size: 17, anchor: "middle", fill: "aux", opacity: lo });
      T(g, lx + 48, 488, "酒精灯", { size: 17, fill: "aux", opacity: lo });
      if (s === 1) T(g, TM[0] - 6, TM[1] + 48, "试管口略向下倾斜", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: lo });
    }
    return { E: [338, TW(-30, 0)[1]], pre: [TW(26, 0), TW(-30, 0)] };
  }
  // 固液不加热型：锥形瓶 + 长颈漏斗
  const FX = 210, FB = 505, SX = FX - 13, SE = 486, LQ = 440;
  const fhw = y => y < 330 ? 28 : 28 + (y - 330) / (497 - 330) * 68;
  const flaskD = `M${FX - 34} 256 L${FX - 28} 262 L${FX - 28} 330 L${FX - 96} 497 Q${FX - 100} ${FB} ${FX - 90} ${FB} L${FX + 90} ${FB} Q${FX + 100} ${FB} ${FX + 96} 497 L${FX + 28} 330 L${FX + 28} 262 L${FX + 34} 256`;
  function genLiquid(g, a, k, s, st, P){
    const m = METHOD[P.method], gg = S(g, "g", { opacity: a });
    const cp = clipOf(g, flaskD + " Z");
    S(gg, "rect", { x: FX - 100, y: LQ, width: 200, height: FB - LQ, fill: "liquid", "clip-path": cp });
    // 固体
    if (P.method === "H2O2"){ for (let j = 0; j < 46; j++){ const u = (0.21 + j * 0.7548777) % 1, v = (0.53 + j * 0.5698403) % 1; S(gg, "circle", { cx: FX - 78 + 156 * u, cy: FB - 3 - 7 * v, r: 2.4, fill: "aC" }); } }
    else {
      const big = P.method === "CaCO3", n = big ? 6 : 9, w = big ? 15 : 9;
      for (let j = 0; j < n; j++){ const x = FX - 70 + 140 * (j + 0.5) / n, y = FB - w * 0.6 - (j % 2) * 3, pts = [];
        for (let q = 0; q < 7; q++){ const an = q / 7 * 2 * Math.PI, rr = w * (0.75 + 0.25 * Math.sin(q * 2.3 + j)); pts.push([x + rr * Math.cos(an), y + rr * 0.62 * Math.sin(an)]); }
        JY.poly(gg, pts, { fill: big ? "soft" : "aux", stroke: "ink", width: 1.4 }); }
    }
    // 反应时冒气泡
    if (st.react > 0) for (let j = 0; j < 7; j++){ const x = FX - 60 + 120 * ((j * 0.618) % 1); bubbleSet(gg, x, FB - 10, LQ + 4, k + j * 0.13, st.react, 2, 3, 2.5); }
    S(gg, "path", { d: flaskD, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    glass(gg, [[SX, 140], [SX, SE]]);
    S(gg, "path", { d: `M${SX - 44} 84 L${SX - 5} 140 L${SX + 5} 140 L${SX + 44} 84`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    S(gg, "line", { x1: SX, y1: SE, x2: SX, y2: LQ, stroke: "liquid", "stroke-width": 4.6 });
    S(gg, "path", { d: `M${FX - 36} 236 L${FX + 36} 236 L${FX + 29} 276 L${FX - 29} 276 Z`, fill: "shade", stroke: "ink", "stroke-width": 2, "stroke-linejoin": "round" });
    const lo = sub(a, 0.5, 1);
    if (lo > 0){
      T(g, SX - 52, 104, "长颈漏斗", { size: 17, anchor: "end", fill: "aux", opacity: lo });
      T(g, FX - fhw(455) - 10, 458, m.liquid, { size: 17, anchor: "end", fill: "main", weight: 600, opacity: lo });
      T(g, FX - 104, 500, m.solid, { size: 17, anchor: "end", fill: "ink", weight: 600, opacity: lo });
      if (s === 1) T(g, SX + 34, 478, "液封", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: lo });
    }
    return { E: [256, 214], pre: [[FX + 13, 290], [FX + 13, 214]] };
  }

  /* ---------- 收集装置 ---------- */
  const BX = 598, XM = 392;
  const COL = {
    water: { need: y => y < 380, yh: 300, tail: [[462, 0], [462, 488], [584, 488], [584, 446]], yM: 452, yC: 192 },
    up:    { need: y => y <= 230, yh: 214, tail: [[584, 0], [584, 488]], yM: 262, yC: 505 },
    down:  { need: y => y >= 440, yh: 456, tail: [[584, 0], [584, 182]], yM: 402, yC: 160 } };
  function route(gen, c){
    const pts = [...gen.pre], ey = gen.E[1]; pts.push(gen.E);
    let y = ey;
    if (!c.need(ey)){ y = c.yh; pts.push([XM, ey], [XM, y]); }
    const t = c.tail.map((p, i) => i === 0 ? [p[0], y] : p);
    return pts.concat(t);
  }

  /* ---------- 方程式 ---------- */
  function equation(g, m, cx, cy, sc, ann, op){
    if (op <= 0) return;
    const gg = S(g, "g", { opacity: op }), size = 30; let x = 0; const marks = [];
    const word = (txt, w = 600) => { const t = T(gg, x, 0, txt, { size, weight: w, halo: false }); const L = t.getComputedTextLength(); const c = x + L / 2; x += L; return c; };
    const plus = () => { x += 12; const t = T(gg, x, 0, "+", { size, halo: false }); x += t.getComputedTextLength() + 12; };
    m.L.forEach(([f, st], i) => { if (i) plus(); marks.push([word(f), st]); });
    x += 10; const eqW = m.cond === "MnO_{2}" ? 82 : 62, ex = x + eqW / 2;
    S(gg, "line", { x1: x, y1: -13, x2: x + eqW, y2: -13, stroke: "ink", "stroke-width": 2.4 });
    S(gg, "line", { x1: x, y1: -6, x2: x + eqW, y2: -6, stroke: "ink", "stroke-width": 2.4 });
    if (m.cond) T(gg, ex, -22, m.cond, { size: 19, anchor: "middle", halo: false });
    x += eqW + 10;
    m.R.forEach((f, i) => { if (i) plus(); word(f); });
    if (ann > 0){
      const ag = S(gg, "g", { opacity: ann });
      marks.forEach(([c, st]) => T(ag, c, 40, st, { size: 19, anchor: "middle", fill: "key", weight: 600, halo: false }));
      T(ag, ex, 40, m.under, { size: 19, anchor: "middle", fill: "key", weight: 600, halo: false });
    }
    gg.setAttribute("transform", `translate(${(cx - x * sc / 2).toFixed(1)},${cy}) scale(${sc})`);
  }

  /* ---------- 右侧卡片 ---------- */
  const KX = 712, KW = 228;
  function cardRows(g, P, s, k){
    const m = METHOD[P.method], G = GAS[P.gas];
    const a0 = vis(s, k, 0);
    S(g, "rect", { x: KX, y: 64, width: KW, height: 456, rx: 12, fill: "soft", opacity: a0 });
    const sec = (y, title, lines, res, aL, aR) => {
      if (aL <= 0) return;
      const gg = S(g, "g", { opacity: easeOut(aL) });
      T(gg, KX + 14, y, title, { size: 19, weight: 600, fill: "main", halo: false });
      lines.forEach((l, i) => T(gg, KX + 14, y + 30 + i * 26, l, { size: 18, halo: false }));
      if (aR > 0) T(g, KX + 14, y + 34 + lines.length * 26, res, { size: 20, weight: 600, fill: "key", halo: false, opacity: easeOut(aR) });
    };
    sec(96, "① 反应物和条件", m.rows, "→ " + (m.heat ? "固体加热型" : "固液不加热型"), a0, vis(s, k, 1));
    sec(258, "② 气体的性质", ["密度：" + G.dens, G.M + (G.big ? " > " : " < ") + "29（空气）", "溶解性：" + G.sol], "→ " + CNAME[P.collect], vis(s, k, 2), vis(s, k, 3));
    const c = P.gas === "O2" ? (P.collect === "water" ? ["验满：瓶口冒出大气泡", "检验：带火星木条复燃"] : ["验满：带火星的木条放", "在瓶口，复燃即满", "检验：伸入瓶中复燃"])
      : P.gas === "CO2" ? ["验满：燃着的木条放在", "瓶口，熄灭即满", "检验：澄清石灰水变浑浊"]
      : (P.collect === "water" ? ["验满：瓶口冒出大气泡", "取出后瓶口向下放", "点燃前必须验纯"] : ["收满后瓶口向下放", "点燃前必须验纯"]);
    sec(414, "③ 验满与检验", c, "", vis(s, k, 5), 0);
  }

  /* ---------- 校验 ---------- */
  function check(P){
    const m = METHOD[P.method], G = GAS[P.gas];
    if (m.gas !== P.gas){
      const alt = Object.keys(METHOD).filter(x => METHOD[x].gas === P.gas).map(x => `${METHOD[x].name}（"${x}"）`).join("或");
      return `${m.name}制得的是${GAS[m.gas].name}，不是${G.name}。请把 gas 改成 "${m.gas}"，或把制法换成${alt}。`;
    }
    if (!G.ok.includes(P.collect)){
      if (P.gas === "CO2" && P.collect === "water") return `二氧化碳能溶于水，一般不用排水法收集。它的密度比空气大，请改用向上排空气法（collect: "up"）。`;
      if (P.gas === "CO2") return `二氧化碳密度比空气大，不能用向下排空气法。请改用向上排空气法（collect: "up"）。`;
      if (P.gas === "H2") return `氢气密度比空气小，不能用向上排空气法。请改用排水法（"water"）或向下排空气法（"down"）。`;
      return `氧气密度比空气略大，不能用向下排空气法。请改用排水法（"water"）或向上排空气法（"up"）。`;
    }
    return null;
  }

  return {
    id: "chem-gas-apparatus", subject: "化学", module: "气体的制取", title: "气体发生和收集装置的选择",
    desc: "实验室制氧气、二氧化碳、氢气：按反应物状态和反应条件选发生装置（固体加热型 / 固液不加热型），按气体密度和溶解性选收集方法，再演示收集、验满与检验。气体、制法、收集方法不匹配时拒绝并说明原因。",
    kps: ["发生装置的选择依据", "收集装置的选择依据", "排水法与排空气法", "氧气、二氧化碳、氢气的实验室制法", "验满与检验"],
    params: [
      { key: "gas", label: "气体", values: ["O2", "CO2", "H2"], names: ["氧气", "二氧化碳", "氢气"] },
      { key: "method", label: "制法", values: ["KMnO4", "H2O2", "CaCO3", "Zn"], names: ["加热高锰酸钾", "过氧化氢与二氧化锰", "大理石与稀盐酸", "锌与稀硫酸"] },
      { key: "collect", label: "收集方法", values: ["water", "up", "down"], names: ["排水法", "向上排空气法", "向下排空气法"] } ],
    presets: [
      { name: "高锰酸钾制氧气·排水法", p: { gas: "O2", method: "KMnO4", collect: "water" } },
      { name: "过氧化氢制氧气·向上排空气法", p: { gas: "O2", method: "H2O2", collect: "up" } },
      { name: "制二氧化碳", p: { gas: "CO2", method: "CaCO3", collect: "up" } },
      { name: "制氢气·排水法", p: { gas: "H2", method: "Zn", collect: "water" } },
      { name: "制氢气·向下排空气法", p: { gas: "H2", method: "Zn", collect: "down" } },
      { name: "高锰酸钾制氧气·向上排空气法", p: { gas: "O2", method: "KMnO4", collect: "up" } },
      { name: "填错的例子（二氧化碳用排水法）", bad: true, p: { gas: "CO2", method: "CaCO3", collect: "water" } } ],
    validate: check,
    stepNames: ["反应物与条件", "选发生装置", "气体的性质", "选收集装置", "收集气体", "验满与检验"],
    dur: [1300, 1600, 1500, 1600, 2600, 1800],
    caption(P, s){
      const m = METHOD[P.method], G = GAS[P.gas], gn = G.name;
      switch (s){
        case 0: return P.method === "KMnO4" ? `用加热高锰酸钾的方法制氧气：反应物是<b>固体</b>，反应条件是<b>加热</b>。`
          : P.method === "H2O2" ? `用过氧化氢溶液和二氧化锰制氧气：过氧化氢溶液是<b>液体</b>，二氧化锰是固体催化剂，<b>常温</b>下就能反应。`
          : `用${m.solid}和${m.liquid}制${gn}：<b>固体和液体</b>反应，<b>常温</b>下就能进行。`;
        case 1: return m.heat ? `固体加热，选<b>固体加热型</b>装置。试管口略向下倾斜，防止冷凝水回流使试管炸裂；管口放棉花，防止粉末进入导管。`
          : `固液常温反应，选<b>固液不加热型</b>装置。长颈漏斗下端要伸到液面以下（液封），防止气体从漏斗逸出。`;
        case 2: return `${gn}的相对分子质量是 ${G.M}，空气约为 29，所以${gn}<b>密度${G.dens}</b>；${gn}<b>${G.sol}</b>。`;
        case 3: return P.collect === "water" ? `${gn}${G.sol}，可以用<b>排水法</b>：集气瓶装满水倒立在水槽中，导管口放在瓶口。`
          : `${gn}密度${G.dens}，用<b>${CNAME[P.collect]}</b>：瓶口${P.collect === "up" ? "向上" : "向下"}，导管伸到<b>集气瓶底部</b>，才能把空气排尽。`;
        case 4: return P.collect === "water" ? `导管口气泡<b>连续均匀</b>冒出时才开始收集（先出来的是装置里的空气）。${gn}把瓶里的水排出。`
          : P.collect === "up" ? `${gn}从瓶底进入，密度比空气大，沉在下面，把空气从瓶口<b>向上</b>赶出去。`
          : `氢气从瓶底进入，密度比空气小，聚在上部，把空气从瓶口<b>向下</b>赶出去。`;
        default:
          if (P.gas === "O2") return P.collect === "water" ? `瓶口有<b>大气泡向外冒出</b>，说明已集满。在水下盖好玻璃片，取出后<b>正放</b>在桌上。`
            : `验满：把带火星的木条放在<b>集气瓶口</b>，木条复燃，说明已集满。检验氧气要把木条伸入瓶中。`;
          if (P.gas === "CO2") return `验满：把燃着的木条放在<b>集气瓶口</b>，木条熄灭，说明已集满。检验二氧化碳用<b>澄清石灰水</b>，变浑浊。`;
          return P.collect === "water" ? `瓶口有<b>大气泡向外冒出</b>，说明已集满。盖好玻璃片取出，<b>倒放</b>在桌上。氢气点燃前必须验纯。`
            : `收满后集气瓶要<b>倒放</b>。氢气具有可燃性，点燃前必须<b>验纯</b>：听到很小的声音才说明较纯。`;
      }
    },
    draw(g, P, s, k){
      T(g, 24, 38, "气体发生和收集装置的选择", { size: 27, fill: "main", weight: 600, halo: false });
      const m = METHOD[P.method], G = GAS[P.gas], c = COL[P.collect];
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const st = { burn: a4 > 0 ? (s === 4 ? sub(a4, 0, 0.15) : 1) : 0, react: a4 > 0 ? (s === 4 ? sub(a4, 0, 0.2) : 1) : 0 };
      const fill = a4 > 0 ? (s === 4 ? ease(sub(a4, 0.15, 0.95)) : 1) : 0;   // 收集了多少
      const tt = s === 4 ? k * 3 : s === 5 ? 3 + k * 1.5 : k;                  // 动画用的时间
      cardRows(g, P, s, k);
      // 发生装置
      let gen = null;
      if (a1 > 0) gen = m.heat ? genHeat(g, easeOut(a1), tt, s, st) : genLiquid(g, easeOut(a1), tt, s, st, P);
      else gen = m.heat ? { E: [338, TW(-30, 0)[1]], pre: [TW(26, 0), TW(-30, 0)] } : { E: [256, 214], pre: [[FX + 13, 290], [FX + 13, 214]] };
      // 第 3 步：相对分子质量数轴（选收集装置时淡出）
      if (a2 > 0){
        const o = easeOut(a2) * (1 - sub(a3, 0, 0.4)), gg = S(g, "g", { opacity: o }), x0 = 430, ux = 5.2, y = 300, px = v => x0 + v * ux;
        T(gg, 560, 214, "相对分子质量", { size: 19, anchor: "middle", fill: "ink", weight: 600 });
        S(gg, "line", { x1: x0, y1: y, x2: px(50), y2: y, stroke: "ink", "stroke-width": 2 });
        for (let v = 0; v <= 50; v += 10){ S(gg, "line", { x1: px(v), y1: y, x2: px(v), y2: y + 6, stroke: "ink", "stroke-width": 1.6 }); if (Math.abs(v - G.M) > 4) T(gg, px(v), y + 25, String(v), { size: 16, anchor: "middle", fill: "aux" }); }
        S(gg, "path", { d: `M${px(29)} ${y - 4} l-7 -12 l14 0 Z`, fill: "aux" });
        T(gg, px(29), y - 24, "空气 29", { size: 18, anchor: "middle", fill: "aux", weight: 600 });
        const gx = px(G.M), gy = y + 48;
        S(gg, "circle", { cx: gx, cy: y, r: 6, fill: "ok" });
        S(gg, "line", { x1: gx, y1: y + 8, x2: gx, y2: gy - 16, stroke: "ok", "stroke-width": 1.6 });
        T(gg, gx, gy, G.f + " " + G.M, { size: 19, anchor: "middle", fill: "ok", weight: 600 });
        T(gg, 560, 410, "密度" + G.dens, { size: 22, anchor: "middle", fill: "key", weight: 600 });
        T(gg, 560, 446, G.sol, { size: 22, anchor: "middle", fill: "main", weight: 600 });
      }
      // 收集装置
      const pipe = route(gen, c), bd = bottleD(BX, c.yM, c.yC);
      if (a3 > 0){
        const o = easeOut(sub(a3, 0, 0.5)), cg = S(g, "g", { opacity: o });
        const bcp = clipOf(g, bd + " Z");
        if (P.collect === "water"){
          S(cg, "rect", { x: 412, y: 410, width: 276, height: 95, fill: "liquid" });
          const wl = lerp(c.yC, c.yM - 4, fill);                            // 瓶内水面（气体在上）
          S(cg, "rect", { x: BX - 50, y: c.yC - 2, width: 100, height: c.yM - c.yC + 4, fill: "bg", "clip-path": bcp });
          S(cg, "rect", { x: BX - 50, y: wl, width: 100, height: c.yM - wl + 4, fill: "liquid", "clip-path": bcp });
          if (fill > 0){ S(cg, "rect", { x: BX - 50, y: c.yC - 2, width: 100, height: wl - c.yC + 2, fill: "okS", "clip-path": bcp }); gasDots(cg, BX - 44, BX + 44, c.yC, wl, 1); }
          S(cg, "path", { d: "M402 384 L410 392 L410 505 L690 505 L690 392 L698 384", fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round", "stroke-linecap": "round" });
          T(cg, 674, 496, "水槽", { size: 17, anchor: "end", fill: "aux", halo: false });
        } else {
          const up = P.collect === "up", lvl = up ? lerp(c.yC, c.yM + 4, fill) : lerp(c.yC, c.yM - 4, fill);
          if (fill > 0){ const y0 = up ? lvl : c.yC - 2, y1 = up ? c.yC + 2 : lvl;
            S(cg, "rect", { x: BX - 50, y: y0, width: 100, height: y1 - y0, fill: "okS", "clip-path": bcp }); gasDots(cg, BX - 44, BX + 44, y0, y1, 1, 3); }
          if (!up){   // 倒放的瓶子用铁架台夹住
            S(cg, "line", { x1: 684, y1: 140, x2: 684, y2: 505, stroke: "ink", "stroke-width": 4.5, "stroke-linecap": "round" });
            S(cg, "rect", { x: 650, y: 505, width: 56, height: 10, rx: 2, fill: "aux", stroke: "ink", "stroke-width": 1.6 });
            S(cg, "line", { x1: 684, y1: 270, x2: BX + 46, y2: 270, stroke: "ink", "stroke-width": 4 });
          }
        }
        S(cg, "path", { d: bd, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
        // 瓶里写的字
        const lab = fill > 0.4 ? G.f : P.collect === "water" ? "水" : "空气", lc = fill > 0.4 ? "ok" : P.collect === "water" ? "main" : "aux";
        const ly = P.collect === "up" ? 400 : P.collect === "down" ? 230 : 280;
        T(g, BX + 20, ly, lab, { size: 20, anchor: "middle", fill: lc, weight: 600, opacity: o });
        T(g, BX, c.yM < c.yC ? c.yC + 0 : c.yC - 14, "集气瓶", { size: 17, anchor: "middle", fill: "aux", opacity: o * (P.collect === "up" ? 0 : 1) });
        if (P.collect === "up") T(g, BX + 54, c.yC - 12, "集气瓶", { size: 17, fill: "aux", opacity: o });
      }
      // 导管：发生装置画出时画到管口；选收集装置时接到集气瓶
      if (a1 > 0){
        const n0 = gen.pre.length + 1, first = pipe.slice(0, n0);
        if (a3 > 0) glass(g, partial(pipe, (pathLen(first) + (pathLen(pipe) - pathLen(first)) * ease(sub(a3, 0.2, 1))) / pathLen(pipe)), { opacity: 1 });
        else glass(g, first, { opacity: easeOut(a1) });
        if (m.heat){ const gg = S(g, "g", { opacity: easeOut(a1) }); JY.poly(gg, [TW(-12, -TRr - 4), TW(22, -TRr + 1), TW(22, TRr - 1), TW(-12, TRr + 4)], { fill: "shade", stroke: "ink", width: 2 }); S(gg, "line", { x1: TW(-12, 0)[0], y1: TW(-12, 0)[1], x2: TW(22, 0)[0], y2: TW(22, 0)[1], stroke: "bg", "stroke-width": 4.6 }); }
        else { const gg = S(g, "g", { opacity: easeOut(a1) }); S(gg, "rect", { x: SX - 2.3, y: 236, width: 4.6, height: 40, fill: "bg" }); S(gg, "rect", { x: FX + 13 - 2.3, y: 236, width: 4.6, height: 40, fill: "bg" }); }
      }
      if (a3 > 0 && s === 3 && P.collect !== "water"){
        const o = sub(a3, 0.7, 1), tip = c.tail[c.tail.length - 1];
        T(g, tip[0] - 52, tip[1] + (P.collect === "up" ? -40 : 46), "导管伸到瓶底", { size: 18, anchor: "end", fill: "key", weight: 600, opacity: o });
        S(g, "line", { x1: tip[0] - 50, y1: tip[1] + (P.collect === "up" ? -46 : 40), x2: tip[0] - 8, y2: tip[1], stroke: "key", "stroke-width": 1.6, opacity: o });
      }
      // 收集：气流、气泡、赶出的空气
      if (a4 > 0){
        const on = s === 4 ? sub(a4, 0, 0.1) : (P.collect === "water" ? 1 : 0.6);
        const fl = S(g, "path", { d: pathD(pipe), fill: "none", stroke: "ok", "stroke-width": 3, "stroke-dasharray": "6 12", "stroke-dashoffset": (-tt * 90).toFixed(1), opacity: on * (s === 4 ? 1 : 0.7) });
        fl.setAttribute("stroke-linecap", "round");
        if (P.collect === "water"){
          const wl = lerp(c.yC, c.yM - 4, fill);
          if (s === 4) bubbleSet(g, 584, 444, wl, tt, on, 5, 4, 4);
        } else if (s === 4){
          const up = P.collect === "up", y0 = up ? c.yM - 14 : c.yM + 14, o2 = sub(a4, 0.15, 0.4) * (1 - sub(a4, 0.9, 1));
          [-18, 22].forEach((dx, i) => { const ph = (tt * 0.8 + i * 0.5) % 1, yy = y0 + (up ? -1 : 1) * 30 * ph;
            arrow(g, BX + dx, yy, BX + dx, yy + (up ? -22 : 22), "aux", 2.4, { head: 8, opacity: o2 * (1 - ph * 0.6) }); });
          T(g, BX - 34, up ? c.yM - 34 : c.yM + 52, "空气", { size: 18, anchor: "end", fill: "aux", weight: 600, opacity: o2 });
        }
      }
      // 验满与检验
      if (a5 > 0){
        const t5 = ease(sub(a5, 0, 0.45)), t6 = sub(a5, 0.5, 1);
        if (P.collect === "water"){
          for (let j = 0; j < 3; j++){ const ph = (k * 1.3 + j / 3) % 1, x = BX + 44 + 10 + 4 * Math.sin(ph * 6), y = lerp(c.yM - 2, 416, ph);
            S(g, "circle", { cx: x, cy: y, r: 7 + 3 * ph, fill: "bg", stroke: "ink", "stroke-width": 1.6, opacity: sub(a5, 0, 0.3) * Math.min(1, ph / 0.1) }); }
          T(g, BX, 534, "瓶口有大气泡冒出", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(a5, 0.2, 0.6) });
        } else if (P.gas === "H2"){
          // 验纯：小试管收集一管氢气，管口向下移近火焰
          const tx = 470, ty = lerp(250, 300, t5), gg = S(g, "g", { opacity: sub(a5, 0, 0.3) });
          S(gg, "path", { d: `M${tx - 11} ${ty - 56} L${tx - 11} ${ty} M${tx + 11} ${ty - 56} L${tx + 11} ${ty}`, stroke: "ink", "stroke-width": 2.2 });
          S(gg, "path", { d: `M${tx - 11} ${ty - 56} A11 11 0 0 1 ${tx + 11} ${ty - 56}`, fill: "none", stroke: "ink", "stroke-width": 2.2 });
          flame(gg, tx, 372, 34, { w: 9 });
          S(gg, "rect", { x: tx - 6, y: 372, width: 12, height: 26, fill: "soft", stroke: "ink", "stroke-width": 1.4 });
          T(g, tx + 26, 336, "噗", { size: 22, fill: "key", weight: 600, opacity: t6 });
          T(g, tx, 432, "验纯", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a5, 0.2, 0.6) });
        } else {
          // 木条放在瓶口
          const x0 = lerp(712, BX + 14, t5), y0 = c.yM - 8, x1 = x0 + 82, y1 = y0 - 40, gg = S(g, "g", {});
          S(gg, "line", { x1: x0, y1: y0, x2: x1, y2: y1, stroke: "obj", "stroke-width": 7, "stroke-linecap": "round", opacity: Math.min(1, a5 * 4) });
          S(gg, "line", { x1: x0, y1: y0, x2: x1, y2: y1, stroke: "ink", "stroke-width": 1.2, opacity: Math.min(1, a5 * 4) });
          if (P.gas === "O2"){
            S(gg, "circle", { cx: x0, cy: y0, r: 4.5, fill: "key", opacity: Math.min(1, a5 * 4) });
            flame(gg, x0 - 2, y0 + 2, 30 * t6, { w: 10 });
            T(g, BX + 52, c.yM + 30, "复燃", { size: 19, fill: "key", weight: 600, opacity: t6 });
          } else {
            flame(gg, x0 - 2, y0 + 2, 30 * (1 - t6), { w: 10, opacity: Math.min(1, a5 * 4) * 0.92 });
            if (t6 > 0.6) S(gg, "path", { d: `M${x0} ${y0 - 6} q-8 -12 0 -22 q8 -10 0 -22`, fill: "none", stroke: "aux", "stroke-width": 2, opacity: sub(t6, 0.6, 1) });
            T(g, BX + 52, c.yM + 30, "熄灭", { size: 19, fill: "key", weight: 600, opacity: t6 });
          }
        }
        if (s === 5) pulse(g, [BX, c.yM], sub(a5, 0.5, 1), "key", 22);
      }
      // 方程式：第 1 步在中间（标出状态和条件），以后移到下方
      const mv = ease(sub(a1, 0, 0.5));
      equation(g, m, lerp(350, 400, mv), lerp(300, 568, mv), lerp(1, 0.82, mv), a0 * (1 - sub(a1, 0, 0.3)), a0);
    }
  };
  function pathLen(p){ let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L || 1; }
})());
