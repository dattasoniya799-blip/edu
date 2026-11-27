/* 饱和溶液与不饱和溶液：按课本溶解度数据，算出 100 g 水里溶了多少、剩多少；再看升温、加水后的变化 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, pulse } = JY;
  // 溶解度（g / 100 g 水），0、10、…、100 ℃。硝酸钾、氯化钠取人教版课本表 9-1；氢氧化钙取常用数据
  const DATA = {
    KNO3: { name: "硝酸钾", f: "KNO_{3}", S: [13.3, 20.9, 31.6, 45.8, 63.9, 85.5, 110, 138, 169, 202, 246], up: true },
    NaCl: { name: "氯化钠", f: "NaCl", S: [35.7, 35.8, 36.0, 36.3, 36.6, 37.0, 37.3, 37.8, 38.4, 39.0, 39.8], up: true },
    CaOH2: { name: "氢氧化钙", f: "Ca(OH)_{2}", S: [0.185, 0.176, 0.165, 0.153, 0.141, 0.128, 0.116, 0.106, 0.094, 0.085, 0.077], up: false }
  };
  const UP = 40;                                   // 升温幅度
  const f3 = v => num(v, 3);
  const fS = v => v < 1 ? num(v, 3) : v < 100 ? v.toFixed(1) : num(v, 1);     // 溶解度按课本表的写法（36.0 g）
  const sol = (d, t) => d.S[Math.round(t / 10)];
  const EPS = 1e-9;
  const state = (m, cap) => m < cap - EPS ? 0 : m <= cap + EPS ? 1 : 2;   // 0 不饱和，1 恰好饱和，2 饱和且有剩余
  const STN = ["不饱和溶液", "恰好饱和", "饱和溶液"], STC = ["main", "ok", "key"];
  function build(P){
    const d = DATA[P.sub], t = P.t, T2 = t + UP, m = P.m, S0 = sol(d, t), S2 = sol(d, T2);
    const mk = cap => ({ cap, dis: Math.min(m, cap), rem: Math.max(0, m - cap), st: state(m, cap) });
    const b0 = mk(S0), b1 = mk(S2), b2 = mk(2 * S0);
    b1.delta = b1.dis - b0.dis; b2.delta = b2.dis - b0.dis;
    return { d, t, T2, m, S0, S2, b0, b1, b2 };
  }
  const BX = [480, 170, 790], BW = 170, BT = 118, BB = 296;    // 三个烧杯：原来、升温、加水
  function beaker(g, cx, liqH, rem, m, op, prec){
    const gg = S(g, "g", { opacity: op }), x0 = cx - BW / 2, x1 = cx + BW / 2;
    S(gg, "rect", { x: x0 + 2, y: BB - liqH, width: BW - 4, height: liqH - 2, fill: "liquid" });
    S(gg, "line", { x1: x0 + 2, y1: BB - liqH, x2: x1 - 2, y2: BB - liqH, stroke: "main", "stroke-width": 2 });
    if (prec) for (let i = 0; i < 18; i++){ const x = x0 + 14 + ((i * 37) % (BW - 28)), y = BB - liqH + 10 + ((i * 23) % Math.max(10, liqH - 30));
      S(gg, "circle", { cx: x, cy: y, r: 2.2, fill: "aux", opacity: prec }); }
    const f = m > 0 ? rem / m : 0;
    if (f > EPS){ const w = Math.max(24, 104 * Math.sqrt(f)), h = Math.max(8, 30 * Math.sqrt(f)), y = BB - 2;
      S(gg, "path", { d: `M${cx - w / 2} ${y} Q${cx - w / 4} ${y - h * 1.2} ${cx} ${y - h} Q${cx + w / 4} ${y - h * 1.2} ${cx + w / 2} ${y} Z`, fill: "obj", stroke: "ink", "stroke-width": 1.8 }); }
    S(gg, "path", { d: `M${x0 - 10} ${BT - 6} L${x0} ${BT + 4} L${x0} ${BB} L${x1} ${BB} L${x1} ${BT}`, fill: "none", stroke: "ink", "stroke-width": 3.2, "stroke-linejoin": "round", "stroke-linecap": "round" });
    return gg;
  }
  function lines(g, cx, l1, l2, l3, c3, op){
    const gg = S(g, "g", { opacity: op });
    if (l1) T(gg, cx, 328, l1, { size: 18, anchor: "middle", fill: "aux", halo: false });
    if (l2) T(gg, cx, 356, l2, { size: 18, anchor: "middle", halo: false });
    if (l3) T(gg, cx, 386, l3, { size: 20, anchor: "middle", fill: c3, weight: 600, halo: false });
  }
  const disTxt = b => `溶解 ${b.rem > EPS ? fS(b.dis) : f3(b.dis)} g，剩余 ${f3(b.rem)} g`;
  const chg = b => b.delta > EPS ? `（又溶解 ${f3(b.delta)} g）` : b.delta < -EPS ? `（析出 ${f3(-b.delta)} g）` : "";
  return {
    id: "chem-solution-saturated", subject: "化学", module: "溶液", title: "饱和溶液与不饱和溶液",
    desc: "给出物质（硝酸钾、氯化钠、氢氧化钙）、温度和加入 100 g 水中的溶质质量，按溶解度数据算出溶了多少、剩多少，判断是否饱和，并演示升温、加水后的变化和两者的相互转化。",
    kps: ["饱和溶液与不饱和溶液", "饱和溶液与不饱和溶液的相互转化", "氢氧化钙的溶解度随温度升高而减小", "饱和溶液与浓溶液、稀溶液的关系"],
    params: [
      { key: "sub", label: "溶质", values: ["KNO3", "NaCl", "CaOH2"], names: ["硝酸钾", "氯化钠", "氢氧化钙"] },
      { key: "t", label: "温度", min: 0, max: 60, step: 10, unit: "℃" },
      { key: "m", label: "加入溶质的质量（100 g 水中）", min: 0.05, max: 120, step: 0.05, unit: "g" } ],
    presets: [
      { name: "硝酸钾有剩余（饱和）", p: { sub: "KNO3", t: 20, m: 40 } },
      { name: "硝酸钾全部溶解（不饱和）", p: { sub: "KNO3", t: 20, m: 20 } },
      { name: "硝酸钾恰好饱和", p: { sub: "KNO3", t: 20, m: 31.6 } },
      { name: "氯化钠：升温只多溶一点", p: { sub: "NaCl", t: 20, m: 40 } },
      { name: "氢氧化钙：升温反而析出", p: { sub: "CaOH2", t: 20, m: 0.15 } } ],
    stepNames: ["加入溶质", "判断饱和", "升高温度", "增加溶剂", "相互转化", "饱和与浓稀"],
    caption(P, s){
      const b = build(P), d = b.d, n = d.name;
      const same = (x, y) => (x.st === y.st ? "仍是" : "变成") + ["不饱和溶液。", "恰好饱和的溶液。", "饱和溶液。"][y.st];
      const after = (x, cap) => x.rem > EPS ? "仍有固体剩余，是饱和溶液。" : x.st === 1 ? "恰好饱和。" : "成为不饱和溶液。";
      switch (s){
        case 0: return `${b.t} ℃ 时，向 100 g 水中加入 ${f3(b.m)} g ${n}，充分搅拌。`;
        case 1: return `${b.t} ℃ 时${n}的溶解度是 ${fS(b.S0)} g，100 g 水最多溶解 ${fS(b.S0)} g。` +
          (b.b0.st === 0 ? `${n}全部溶解，还能继续溶解，是<b>不饱和溶液</b>。` : b.b0.st === 1 ? `恰好全部溶解、不能再溶，是<b>饱和溶液</b>。` : `剩下 ${f3(b.b0.rem)} g 溶不了，是<b>饱和溶液</b>。`);
        case 2: return (d.up ? `升温到 ${b.T2} ℃，溶解度增大到 ${fS(b.S2)} g。` : `氢氧化钙的溶解度随温度升高而<b>减小</b>，${b.T2} ℃ 时只有 ${fS(b.S2)} g。`) +
          (b.b1.delta > EPS ? `又溶解了 ${f3(b.b1.delta)} g，${after(b.b1)}` : b.b1.delta < -EPS ? `<b>析出 ${f3(-b.b1.delta)} g 固体</b>，溶液变浑浊。` : same(b.b0, b.b1));
        case 3: return `温度保持 ${b.t} ℃，再加 100 g 水，最多能溶 ${fS(2 * b.S0)} g。` +
          (b.b2.delta > EPS ? `又溶解了 ${f3(b.b2.delta)} g，${after(b.b2)}` : `溶液变稀，${same(b.b0, b.b2)}`);
        case 4: return d.up ? `两者可以相互转化。对${n}这类物质：加溶质、蒸发溶剂、<b>降温</b>变饱和；加溶剂、<b>升温</b>变不饱和。`
          : `两者可以相互转化。氢氧化钙的温度条件<b>相反</b>：<b>升温</b>变饱和，<b>降温</b>变不饱和。`;
        default: return `<b>饱和溶液不一定是浓溶液</b>，不饱和溶液也不一定是稀溶液。同一温度下，同种溶质的饱和溶液比不饱和溶液浓。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), d = b.d;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "饱和溶液与不饱和溶液", { size: 27, fill: "main", weight: 600, halo: false });
      T(g, 480, 76, `${b.t} ℃ 时，向 100 g 水中加入 ${f3(b.m)} g ${d.name}（${d.f}）`, { size: 21, anchor: "middle", halo: false });
      // 原来的烧杯
      T(g, BX[0], 106, `${b.t} ℃`, { size: 18, anchor: "middle", fill: "aux", halo: false });
      const fall = ease(sub(a0, 0, 0.6)), dis1 = ease(sub(a1, 0, 0.6));
      const rem0 = lerp(b.m, b.b0.rem, dis1);
      if (s === 0 && k < 0.6){ const y = lerp(92, BB - 4, fall), w = 50; S(g, "path", { d: `M${BX[0] - w / 2} ${y} Q${BX[0]} ${y - 22} ${BX[0] + w / 2} ${y} Z`, fill: "obj", stroke: "ink", "stroke-width": 1.8 }); beaker(g, BX[0], 72, 0, b.m, 1); }
      else beaker(g, BX[0], 72, rem0, b.m, 1);
      if (a1 > 0){
        if (s === 1) S(g, "line", { x1: BX[0] + 30 + 10 * Math.sin(a1 * 12), y1: 96, x2: BX[0] - 10 - 10 * Math.sin(a1 * 12), y2: BB - 8, stroke: "aux", "stroke-width": 4, "stroke-linecap": "round", opacity: 1 - sub(a1, 0.6, 1) });
        lines(g, BX[0], `溶解度 ${fS(b.S0)} g`, disTxt(b.b0), STN[b.b0.st], STC[b.b0.st], sub(a1, 0.5, 1));
      }
      // 升温
      if (a2 > 0){
        const op = sub(a2, 0, 0.3), t = ease(sub(a2, 0.3, 0.9)), gg = S(g, "g", { opacity: op });
        arrow(gg, BX[0] - 102, 215, BX[1] + 102, 215, "key", 3);
        T(gg, (BX[0] + BX[1]) / 2, 200, `升温到 ${b.T2} ℃`, { size: 18, anchor: "middle", fill: "key", halo: false });
        T(gg, BX[1], 106, `${b.T2} ℃`, { size: 18, anchor: "middle", fill: "aux", halo: false });
        const prec = b.b1.delta < -EPS ? t : 0;
        beaker(gg, BX[1], 72, lerp(b.b0.rem, b.b1.rem, t), b.m, 1, prec);
        lines(g, BX[1], `溶解度 ${fS(b.S2)} g`, disTxt(b.b1), STN[b.b1.st] + chg(b.b1), STC[b.b1.st], sub(a2, 0.7, 1));
      }
      // 加水
      if (a3 > 0){
        const op = sub(a3, 0, 0.3), t = ease(sub(a3, 0.3, 0.9)), gg = S(g, "g", { opacity: op });
        arrow(gg, BX[0] + 102, 215, BX[2] - 102, 215, "main", 3);
        T(gg, (BX[0] + BX[2]) / 2, 200, "加 100 g 水", { size: 18, anchor: "middle", fill: "main", halo: false });
        T(gg, BX[2], 106, `${b.t} ℃`, { size: 18, anchor: "middle", fill: "aux", halo: false });
        beaker(gg, BX[2], lerp(72, 144, t), lerp(b.b0.rem, b.b2.rem, t), b.m, 1);
        lines(g, BX[2], `水 200 g，最多溶 ${fS(2 * b.S0)} g`, disTxt(b.b2), STN[b.b2.st] + chg(b.b2), STC[b.b2.st], sub(a3, 0.7, 1));
      }
      // 相互转化
      if (a4 > 0){
        const gg = S(g, "g", { opacity: sub(a4, 0, 0.4) }), L = [30, 170], R = [420, 560], y0 = 450, y1 = 500;
        [[L, "不饱和溶液", "main"], [R, "饱和溶液", "key"]].forEach(([x, txt, c]) => {
          S(gg, "rect", { x: x[0], y: y0, width: x[1] - x[0], height: y1 - y0, rx: 10, fill: c + "S", stroke: c, "stroke-width": 2 });
          T(gg, (x[0] + x[1]) / 2, 482, txt, { size: 20, anchor: "middle", fill: c, weight: 600, halo: false }); });
        const p1 = ease(sub(a4, 0.2, 0.6)), p2 = ease(sub(a4, 0.5, 0.9));
        if (p1 > 0) arrow(gg, L[1] + 8, 462, lerp(L[1] + 8, R[0] - 8, p1), 462, "ink", 2.6);
        if (p2 > 0) arrow(gg, R[0] - 8, 488, lerp(R[0] - 8, L[1] + 8, p2), 488, "ink", 2.6);
        const up = d.up;
        T(gg, 295, 440, up ? "加溶质、蒸发溶剂、降低温度" : "加溶质、蒸发溶剂、升高温度", { size: 18, anchor: "middle", halo: false, opacity: sub(a4, 0.4, 0.7) });
        T(gg, 295, 524, up ? "加溶剂、升高温度" : "加溶剂、降低温度", { size: 18, anchor: "middle", halo: false, opacity: sub(a4, 0.7, 1) });
        T(gg, 295, 566, up ? "氢氧化钙的温度条件相反" : "氢氧化钙的溶解度随温度升高而减小", { size: 17, anchor: "middle", fill: up ? "aux" : "key", halo: false, opacity: sub(a4, 0.8, 1) });
      }
      // 饱和与浓稀
      if (a5 > 0){
        const gg = S(g, "g", { opacity: ease(a5) }), x = 600, y = 410;
        S(gg, "rect", { x, y, width: 336, height: 176, rx: 10, fill: "soft" });
        S(gg, "rect", { x, y, width: 6, height: 176, fill: "key" });
        T(gg, x + 20, y + 30, "饱和溶液不一定浓", { size: 19, fill: "key", weight: 600, halo: false });
        T(gg, x + 20, y + 57, "20 ℃ 氢氧化钙饱和溶液：约 0.16%", { size: 17, halo: false });
        T(gg, x + 20, y + 91, "不饱和溶液不一定稀", { size: 19, fill: "main", weight: 600, halo: false });
        T(gg, x + 20, y + 118, "60 ℃，100 g 水溶 50 g 硝酸钾：约 33%", { size: 17, halo: false });
        T(gg, x + 20, y + 154, "同温、同种溶质：饱和的更浓", { size: 19, fill: "ok", weight: 600, halo: false });
      }
      if (s === 1 && b.b0.rem > EPS) pulse(g, [BX[0], BB - 12], a1, "key", 14);
    }
  };
})());
