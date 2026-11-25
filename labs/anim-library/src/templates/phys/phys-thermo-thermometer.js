/* 温度计的使用与读数：液柱高度按温度画，右侧放大图数格子读数 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, pulse } = JY;
  const ROOM = 20;                                   // 放进液体前温度计显示的室温
  const TX = 405, U = 2.55, Y110 = 92, LIFT = -36;   // 主温度计：管中心 x，每 ℃ 像素，110 ℃ 刻度的 y，放入前抬高的量
  const BULB = 520, BR = 14, TOP = 70;               // 玻璃泡中心 y、半径、玻璃管顶 y
  const BK = { x0: 335, x1: 475, top: 395, bot: 566, lv: 448 };            // 烧杯
  const Z = { x0: 28, x1: 300, y0: 66, y1: 556, top: 106, bot: 548, tx: 180 }; // 放大图
  const RX = 672, RW = 264;                          // 右侧说明卡片
  const yOf = (t, off) => Y110 + (110 - t) * U + off;

  /* 第 s 步、进度 k 时液柱对应的温度 */
  function cur(P, s, k){
    if (s === 0) return ROOM + 14 * Math.sin(Math.PI * k);
    if (s < 3) return ROOM;
    if (s === 3) return lerp(ROOM, P.temp, ease(sub(k, 0, 0.5)));
    return P.temp;
  }
  function build(P){
    const div = P.div, zu = 14 / div, half = (Z.bot - Z.top) / 2 / zu;
    const R = P.temp >= 0 ? Math.floor(P.temp / 10 + 1e-9) * 10 : Math.ceil(P.temp / 10 - 1e-9) * 10;   // 从这条标了数的刻度线开始数
    const n = Math.round(Math.abs(P.temp - R) / div);
    return { div, zu, half, R, n };
  }
  const readAs = t => t < 0 ? `零下 ${num(-t)} 摄氏度` : `${num(t)} 摄氏度`;
  function eye(g, x, y, color, op){
    const gg = S(g, "g", { opacity: op });
    S(gg, "path", { d: `M${x - 15} ${y} Q${x} ${y - 12} ${x + 15} ${y} Q${x} ${y + 12} ${x - 15} ${y} Z`, fill: "bg", stroke: color, "stroke-width": 2.2 });
    S(gg, "circle", { cx: x - 5, cy: y, r: 4.5, fill: color });
  }
  /* 小图：烧杯 + 温度计，mode: ok / bottom / wall / out */
  function thumb(g, x0, mode){
    const w = 50, y0 = 284, y1 = 334, lv = 298, cx = x0 + w / 2;
    S(g, "rect", { x: x0, y: lv, width: w, height: y1 - lv, fill: "liquid" });
    S(g, "path", { d: `M${x0 - 4} ${y0} L${x0} ${y0 + 3} L${x0} ${y1} L${x0 + w} ${y1} L${x0 + w} ${y0 + 3} L${x0 + w + 4} ${y0}`, fill: "none", stroke: "ink", "stroke-width": 2, "stroke-linejoin": "round" });
    const bx = mode === "wall" ? x0 + 6 : cx, by = mode === "bottom" ? y1 - 6 : mode === "out" ? lv - 10 : 320;
    S(g, "line", { x1: bx, y1: 262, x2: bx, y2: by, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round" });
    S(g, "line", { x1: bx, y1: by - 18, x2: bx, y2: by, stroke: "key", "stroke-width": 1.8 });
    S(g, "circle", { cx: bx, cy: by, r: 5, fill: "key", stroke: "ink", "stroke-width": 1.4 });
  }

  return {
    id: "phys-thermo-thermometer", subject: "物理", module: "物态变化", title: "温度计的使用与读数",
    desc: "给出被测温度和分度值，画实验室温度计（量程 −20~110 ℃）：原理、量程与分度值、玻璃泡的放法、平视读数，并在放大图上数格子读出零上或零下的示数。",
    kps: ["温度计的原理（液体热胀冷缩）", "温度计的正确使用", "温度计的读数", "零下温度的读法"],
    params: [
      { key: "temp", label: "被测温度", min: -20, max: 110, step: 1, unit: "℃" },
      { key: "div", label: "分度值", values: [1, 2], names: ["1 ℃", "2 ℃"] } ],
    presets: [
      { name: "零上温度 26 ℃", p: { temp: 26, div: 1 } },
      { name: "零下温度 −7 ℃", p: { temp: -7, div: 1 } },
      { name: "分度值 2 ℃（84 ℃）", p: { temp: 84, div: 2 } },
      { name: "零下 14 ℃（分度值 2 ℃）", p: { temp: -14, div: 2 } },
      { name: "接近量程上限 110 ℃", p: { temp: 110, div: 1 } },
      { name: "填错的例子（25 ℃ 不在 2 ℃ 的刻度上）", p: { temp: 25, div: 2 }, bad: true } ],
    validate(P){
      if (Math.abs(P.temp / P.div - Math.round(P.temp / P.div)) > 1e-9) return `分度值是 ${P.div} ℃ 时，示数应落在刻度线上，即 ${P.div} 的整数倍；${num(P.temp)} ℃ 不是。请把温度改成如 ${num(Math.round(P.temp / P.div) * P.div)} ℃，或把分度值改成 1。`;
      return null;
    },
    stepNames: ["原理", "量程和分度值", "玻璃泡浸入", "平视读数", "零上还是零下"],
    caption(P, s){
      const { R, n, div } = build(P), t = num(P.temp);
      switch (s){
        case 0: return `温度计是根据<b>液体热胀冷缩</b>的规律制成的：玻璃泡里的液体受热膨胀，液柱变长；遇冷收缩，液柱变短。`;
        case 1: return `使用前先看清<b>量程</b>（−20 ℃ ~ 110 ℃）和<b>分度值</b>（每小格 ${div} ℃）。被测温度不能超出量程。`;
        case 2: return `把温度计的玻璃泡<b>全部浸入</b>被测液体中，不要碰到容器底和容器壁。`;
        case 3: return `等示数稳定后再读，读数时玻璃泡不能离开液体，视线要与液柱上表面<b>相平</b>。俯视读数偏大，仰视偏小。`;
        default:
          if (n === 0) return `液柱上表面正对 ${num(R)} ℃ 刻度线，示数就是 <b>${t} ℃</b>${P.temp < 0 ? "，读作零下 " + num(-P.temp) + " 摄氏度" : ""}。`;
          return P.temp >= 0 ? `液柱上表面在 0 ℃ 以上，从 ${num(R)} ℃ 往上数 ${n} 小格（每格 ${div} ℃），示数是 <b>${t} ℃</b>。`
            : `液柱上表面在 0 ℃ 以下，数字越往下越大。从 ${num(R)} ℃ 往下数 ${n} 小格，示数是 <b>${t} ℃</b>，读作零下 ${num(-P.temp)} 摄氏度。`;
      }
    },
    draw(g, P, s, k){
      const { div, zu, half, R, n } = build(P);
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const off = lerp(LIFT, 0, ease(sub(a2, 0.35, 1))), tc = cur(P, s, k), yTop = yOf(tc, off);
      T(g, 24, 38, "温度计的使用与读数", { size: 27, fill: "main", weight: 600, halo: false });

      // ---------- 放大图（第 2 步起） ----------
      const c = clamp(tc, -25 + half, 114 - half), z = t => (Z.top + Z.bot) / 2 - (t - c) * zu;
      if (a1 > 0){
        const zg = S(g, "g", { opacity: sub(a1, 0, 0.5) });
        S(zg, "rect", { x: Z.x0, y: Z.y0, width: Z.x1 - Z.x0, height: Z.y1 - Z.y0, rx: 10, fill: "soft", stroke: "aux", "stroke-width": 2 });
        T(zg, Z.x0 + 16, Z.y0 + 28, "放大图（单位：℃）", { size: 17, fill: "aux", halo: false });
        const id = JY.uid("zc"), cp = S(S(zg, "defs", {}), "clipPath", { id });
        S(cp, "rect", { x: Z.x0 + 2, y: Z.top - 6, width: Z.x1 - Z.x0 - 4, height: Z.y1 - Z.top + 4 });
        const in_ = S(zg, "g", { "clip-path": `url(#${id})` }), tx = Z.tx, zTopEnd = z(114);
        S(in_, "rect", { x: tx - 13, y: Math.max(zTopEnd, Z.top - 40), width: 26, height: Z.y1 + 40 - Math.max(zTopEnd, Z.top - 40), rx: 13, fill: "bg", stroke: "ink", "stroke-width": 2.4 });
        S(in_, "rect", { x: tx - 5, y: Math.max(zTopEnd + 6, Z.top - 30), width: 10, height: Z.y1 + 40, fill: "soft" });
        S(in_, "rect", { x: tx - 5, y: z(tc), width: 10, height: Math.max(0, Z.y1 + 40 - z(tc)), fill: "key" });
        for (let t = Math.ceil((c - half - 1) / div) * div; t <= c + half + 1; t += div){
          if (t < -20 || t > 110) continue;
          const y = z(t), major = t % 10 === 0, mid = !major && t % 5 === 0, len = major ? 26 : mid ? 18 : 11;
          S(in_, "line", { x1: tx - 13 - len, y1: y, x2: tx - 13, y2: y, stroke: "ink", "stroke-width": major ? 2 : 1.4 });
          if (major && y > Z.top + 12 && y < Z.bot - 6) T(in_, tx - 13 - len - 8, y + 6, num(t), { size: 18, anchor: "end", halo: false });
        }
        // 分度值：选上半部分的一格标出来（读数时淡出）
        const hiA = sub(a1, 0.4, 1) * (1 - a3);
        if (hiA > 0){
          let M = Math.round((c + half * 0.45) / 10) * 10; M = clamp(M, -20, 110 - div);
          if (z(M + div) < Z.top + 14) M -= 10;
          const ya = z(M), yb = z(M + div), hg = S(in_, "g", { opacity: hiA });
          [ya, yb].forEach(y => S(hg, "line", { x1: tx - 26, y1: y, x2: tx + 13, y2: y, stroke: "key", "stroke-width": 2.4 }));
          S(hg, "line", { x1: tx + 22, y1: ya, x2: tx + 22, y2: yb, stroke: "key", "stroke-width": 2 });
          [ya, yb].forEach(y => S(hg, "line", { x1: tx + 17, y1: y, x2: tx + 27, y2: y, stroke: "key", "stroke-width": 2 }));
          T(hg, tx + 32, (ya + yb) / 2 + 6, `1 格 = ${div} ℃`, { size: 17, fill: "key", weight: 600 });
        }
        // 数格子
        if (a4 > 0 && n > 0){
          const ya = z(R), yb = z(P.temp), cg = S(in_, "g", { opacity: sub(a4, 0, 0.3) });
          S(cg, "line", { x1: tx - 30, y1: ya, x2: tx + 13, y2: ya, stroke: "ok", "stroke-width": 2.4 });
          arrow(cg, tx + 24, ya, tx + 24, lerp(ya, yb, ease(sub(a4, 0.1, 0.7))), "ok", 2.4, { head: 9 });
          T(cg, tx + 34, (ya + yb) / 2 + 6, `${n} 格`, { size: 18, fill: "ok", weight: 600, opacity: sub(a4, 0.6, 0.9) });
        }
        // 主温度计上的取景框与引线
        const ry0 = yOf(c + half, off), ry1 = yOf(c - half, off), lg = S(g, "g", { opacity: 0.9 * sub(a1, 0, 0.5) });
        S(lg, "rect", { x: 342, y: ry0, width: 84, height: ry1 - ry0, fill: "none", stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "6 5" });
        S(lg, "line", { x1: 342, y1: ry0, x2: Z.x1, y2: Z.y0 + 10, stroke: "aux", "stroke-width": 1.4, "stroke-dasharray": "6 5" });
        S(lg, "line", { x1: 342, y1: ry1, x2: Z.x1, y2: Z.y1 - 10, stroke: "aux", "stroke-width": 1.4, "stroke-dasharray": "6 5" });
      }

      // ---------- 烧杯里的液体（第 3 步起） ----------
      const bA = sub(a2, 0, 0.4);
      if (bA > 0) S(g, "rect", { x: BK.x0, y: BK.lv, width: BK.x1 - BK.x0, height: BK.bot - BK.lv, fill: "liquid", opacity: bA });

      // ---------- 主温度计 ----------
      const tg = S(g, "g", { opacity: sub(a0, 0, 0.3) });
      S(tg, "rect", { x: TX - 8, y: TOP + off, width: 16, height: BULB - BR + 6 - TOP, rx: 8, fill: "bg", stroke: "ink", "stroke-width": 2.2 });
      S(tg, "circle", { cx: TX, cy: BULB + off, r: BR, fill: "key", stroke: "ink", "stroke-width": 2.2 });
      S(tg, "rect", { x: TX - 2.5, y: yTop, width: 5, height: BULB + off - BR + 8 - yTop, fill: "key" });
      for (let t = -20; t <= 110; t += div){
        const y = yOf(t, off), major = t % 10 === 0, mid = !major && t % 5 === 0;
        S(tg, "line", { x1: TX - 8 - (major ? 12 : mid ? 8 : 5), y1: y, x2: TX - 8, y2: y, stroke: major || mid ? "ink" : "aux", "stroke-width": major ? 1.6 : mid ? 1.3 : 0.9 });
        if (major) T(tg, TX - 25, y + 5.5, num(t), { size: 16, anchor: "end", halo: false });
      }
      T(tg, TX - 25, yOf(110, off) - 16, "℃", { size: 16, anchor: "end", halo: false });

      // 液体盖住玻璃泡的部分、烧杯壁
      if (bA > 0){
        S(g, "rect", { x: BK.x0, y: BK.lv, width: BK.x1 - BK.x0, height: BK.bot - BK.lv, fill: "liquid", opacity: 0.4 * bA });
        S(g, "line", { x1: BK.x0, y1: BK.lv, x2: BK.x1, y2: BK.lv, stroke: "main", "stroke-width": 2, opacity: bA });
        S(g, "path", { d: `M${BK.x0 - 12} ${BK.top} L${BK.x0} ${BK.top + 7} L${BK.x0} ${BK.bot} L${BK.x1} ${BK.bot} L${BK.x1} ${BK.top + 7} L${BK.x1 + 12} ${BK.top}`,
          fill: "none", stroke: "ink", "stroke-width": 3.5, "stroke-linejoin": "round", "stroke-linecap": "round", opacity: bA });
        T(g, BK.x1 - 10, BK.bot - 12, "被测液体", { size: 16, anchor: "end", fill: "main", halo: false, opacity: bA });
      }

      // 第 1 步：部件名称（放进液体时淡出）
      const pA = sub(a0, 0.3, 0.8) * (1 - sub(a2, 0, 0.4));
      if (pA > 0){
        const pg = S(g, "g", { opacity: pA }), lx = 452;
        [[yOf(80, off), "玻璃管", TX + 9], [yOf(-10, off), "液柱", TX + 3], [BULB + off, "玻璃泡", TX + BR + 2]].forEach(([y, txt, x0]) => {
          S(pg, "line", { x1: x0, y1: y, x2: lx - 6, y2: y, stroke: "aux", "stroke-width": 1.6 });
          T(pg, lx, y + 7, txt, { size: 19 }); });
      }

      // 第 4 步：三种视线
      const eA = sub(a3, 0.55, 1);
      if (eA > 0){
        const ex = 530, col = [TX + 4, yTop];
        const eyes = [[clamp(yTop - 80, 56, 560), "俯视：偏大", "aux"], [yTop, "平视：正确", "ok"], [clamp(yTop + 80, 56, 560), "仰视：偏小", "aux"]];
        eyes.forEach(([ey, txt, cl], i) => {
          const ok = i === 1;
          S(g, "line", { x1: ex - 16, y1: ey, x2: lerp(ex - 16, col[0], eA), y2: lerp(ey, col[1], eA), stroke: cl, "stroke-width": ok ? 2.4 : 2, "stroke-dasharray": ok ? null : "7 6" });
          eye(g, ex, ey, ok ? "ok" : "ink", eA);
          T(g, ex + 22, ey + 6, txt, { size: 17, fill: cl, weight: ok ? 600 : 400, opacity: eA });
        });
        if (s === 3) pulse(g, col, sub(k, 0.6, 1), "ok", 6);
      }

      // ---------- 右侧说明卡片 ----------
      if (a0 > 0){ const cg = JY.card(g, RX, 62, RW, 52, { opacity: sub(a0, 0.4, 1) }); T(cg, RX + 16, 96, "原理：液体的热胀冷缩", { size: 21, weight: 600, halo: false }); }
      if (a1 > 0){
        const cg = JY.card(g, RX, 124, RW, 90, { opacity: sub(a1, 0.2, 0.7) });
        T(cg, RX + 16, 158, "量程：−20 ℃ ~ 110 ℃", { size: 20, halo: false });
        T(cg, RX + 16, 196, `分度值：${div} ℃`, { size: 20, fill: "key", weight: 600, halo: false });
      }
      if (a2 > 0){
        const cg = JY.card(g, RX, 226, RW, 150, { opacity: sub(a2, 0.3, 0.8) });
        T(cg, RX + 16, 254, "玻璃泡全部浸入液体", { size: 19, weight: 600, halo: false });
        [["ok", "√正确"], ["bottom", "×碰底"], ["wall", "×碰壁"], ["out", "×未浸没"]].forEach(([m, txt], i) => {
          const x0 = RX + 13 + i * 62; thumb(cg, x0, m);
          T(cg, x0 + 25, 360, txt, { size: 16, anchor: "middle", fill: i ? "key" : "ok", weight: 600, halo: false }); });
      }
      if (a3 > 0){
        const cg = JY.card(g, RX, 388, RW, 80, { opacity: sub(a3, 0.6, 1) });
        T(cg, RX + 16, 418, "示数稳定后再读数，", { size: 19, halo: false });
        T(cg, RX + 16, 452, "视线与液柱上表面相平", { size: 19, fill: "ok", weight: 600, halo: false });
      }
      if (a4 > 0){
        const cg = JY.card(g, RX, 480, RW, 86, { opacity: sub(a4, 0.6, 1) });
        T(cg, RX + 16, 516, `示数：${num(P.temp)} ℃`, { size: 26, fill: "key", weight: 600, halo: false });
        T(cg, RX + 16, 552, "读作：" + readAs(P.temp), { size: 18, halo: false });
      }
    }
  };
})());
