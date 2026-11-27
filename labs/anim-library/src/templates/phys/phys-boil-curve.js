/* 水的沸腾：左边加热装置（气泡随阶段变化），右边温度–时间图象同步 */
JY.register((() => {
  const { S, T, clamp, lerp, vis, sub, num, pulse } = JY;
  const GX0 = 562, GX1 = 900, GY0 = 80, GY1 = 318;                        // 图象区
  const BX0 = 150, BX1 = 330, BT = 232, BB = 396, WL = 276;               // 烧杯、水面
  const THX = 240, THT = 56, THB = 362;                                    // 温度计
  const CX = 500, CW = 430;                                                // 右下卡片
  function build(P){
    const { T0, Tb } = P, tb = (Tb - T0) / 2, flat = Math.max(3, 0.35 * tb), tt = tb + flat;   // 平均每分钟升温约 2 ℃
    const temp = t => t >= tb ? Tb : (x => T0 + (Tb - T0) * x * (1.3 - 0.3 * x))(t / tb);
    const xs = tt <= 12 ? 1 : tt <= 24 ? 2 : tt <= 60 ? 5 : 10, xmax = Math.ceil(tt / xs - 1e-9) * xs;
    const range = Tb + 4 - T0, ys = range <= 20 ? 2 : range <= 44 ? 5 : 10;
    const lo = Math.floor((T0 - ys * 0.6) / ys) * ys, hi = Math.ceil((Tb + Math.max(1.5, range * 0.08)) / ys) * ys;
    const gx = t => GX0 + t / xmax * (GX1 - GX0), gy = v => GY1 - (v - lo) / (hi - lo) * (GY1 - GY0);
    return { tb, flat, tt, temp, xs, xmax, ys, lo, hi, gx, gy };
  }
  const tNow = (b, s, k) => s === 0 ? 0 : s === 1 ? lerp(0, 0.6 * b.tb, k) : s === 2 ? lerp(0.6 * b.tb, b.tb, k) : s === 3 ? lerp(b.tb, b.tb + 0.4 * b.flat, k) : s === 4 ? lerp(b.tb + 0.4 * b.flat, b.tt, k) : b.tt;
  const frac = x => x - Math.floor(x);
  /* 气泡。mode: pre 沸腾前（上升变小）/ boil 沸腾时（上升变大）。box 是水的范围，ph 是动画相位 */
  function bubbles(g, mode, x0, x1, yT, yB, ph, sc = 1, avoid = null){
    const N = mode === "pre" ? 8 : 11, H = yB - yT;
    for (let i = 0; i < N; i++){
      let x = x0 + (x1 - x0) * ((i * 0.618 + 0.13) % 1);
      if (avoid && Math.abs(x - avoid) < 14 * sc) x += (x < avoid ? -16 : 16) * sc;
      const u = frac(ph + i / N);
      if (mode === "pre"){ const r = 6.5 * sc * (1 - u / 0.62); if (r < 0.8) continue;
        S(g, "circle", { cx: x, cy: yB - 6 * sc - u * H * 0.8, r, fill: "bg", stroke: "main", "stroke-width": 1.4, opacity: 0.9 }); }
      else { const r = (2.5 + 9 * u) * sc, y = yB - 5 * sc - u * (H - 2 * sc), op = u > 0.9 ? (1 - u) / 0.1 : 1;
        S(g, "circle", { cx: x, cy: Math.max(y, yT + r * 0.4), r, fill: "bg", stroke: "main", "stroke-width": 1.4, opacity: 0.9 * op }); }
    }
  }
  return {
    id: "phys-boil-curve", subject: "物理", module: "物态变化", title: "水的沸腾",
    desc: "给出水的初温和沸点（90~100 ℃，沸点低于 100 ℃ 表示气压低于 1 标准大气压），左边画加热装置和沸腾前后的气泡，右边同步画温度–时间图象，讲沸腾的特点。",
    kps: ["探究水沸腾时温度变化的特点", "沸腾前后气泡的变化", "沸点与气压的关系", "沸腾图象"],
    params: [
      { key: "T0", label: "水的初温", min: 20, max: 94, step: 1, unit: "℃" },
      { key: "Tb", label: "沸点", min: 90, max: 100, step: 1, unit: "℃" } ],
    presets: [
      { name: "从 90 ℃ 开始记录，沸点 98 ℃", p: { T0: 90, Tb: 98 } },
      { name: "1 标准大气压（沸点 100 ℃）", p: { T0: 80, Tb: 100 } },
      { name: "高山上（沸点 92 ℃）", p: { T0: 70, Tb: 92 } },
      { name: "从常温 20 ℃ 开始加热", p: { T0: 20, Tb: 100 } },
      { name: "填错的例子（初温高于沸点）", p: { T0: 94, Tb: 92 }, bad: true } ],
    validate(P){ return P.Tb - P.T0 < 4 ? `初温 ${num(P.T0)} ℃ 离沸点 ${num(P.Tb)} ℃ 太近（或更高），看不出加热升温的过程。请让初温比沸点至少低 4 ℃。` : null; },
    stepNames: ["实验装置", "加热升温", "沸腾前", "沸腾时", "温度不变", "沸腾的特点"],
    caption(P, s){
      const b = build(P), Tb = num(P.Tb), mid = num(b.temp(0.6 * b.tb), 0);
      switch (s){
        case 0: return `烧杯里是 ${num(P.T0)} ℃ 的水，用酒精灯加热，盖上<b>纸板</b>减少热量散失。观察气泡，每隔一段时间记一次温度。`;
        case 1: return `水吸收热量，温度不断升高：从 ${num(P.T0)} ℃ 升到 ${mid} ℃。图象是一条上升的线。`;
        case 2: return `沸腾前，杯底产生的<b>气泡在上升中逐渐变小</b>（上层水温较低，气泡里的水蒸气液化），水温接近 ${Tb} ℃。`;
        case 3: return `到 ${Tb} ℃ 水沸腾了：大量<b>气泡上升、变大</b>，到水面破裂开来，里面的水蒸气散发到空气中。`;
        case 4: return `沸腾时继续加热，温度却<b>保持 ${Tb} ℃ 不变</b>。液体沸腾时的温度叫做<b>沸点</b>，这里水的沸点是 ${Tb} ℃。`;
        default: return `沸腾的特点：<b>继续吸热，温度不变</b>（撤去酒精灯，沸腾很快停止）。` + (P.Tb < 100 ? `沸点低于 100 ℃，说明气压低于 1 标准大气压。` : `1 标准大气压下水的沸点是 100 ℃。`);
      }
    },
    draw(g, P, s, k){
      const b = build(P), { gx, gy } = b, tn = tNow(b, s, k), Tn = b.temp(tn);
      const a0 = vis(s, k, 0), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "水的沸腾", { size: 27, fill: "main", weight: 600, halo: false });

      // ================= 左：装置 =================
      const ag = S(g, "g", { opacity: sub(a0, 0, 0.5) }), TB = 556;
      S(ag, "line", { x1: 40, y1: TB, x2: 470, y2: TB, stroke: "ink", "stroke-width": 2 });
      S(ag, "rect", { x: 48, y: TB - 10, width: 84, height: 10, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
      S(ag, "line", { x1: 80, y1: TB - 10, x2: 80, y2: 66, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round" });
      S(ag, "line", { x1: 80, y1: 112, x2: THX - 6, y2: 112, stroke: "ink", "stroke-width": 3 });
      S(ag, "line", { x1: 150, y1: 402, x2: 128, y2: TB, stroke: "ink", "stroke-width": 3 });
      S(ag, "line", { x1: 330, y1: 402, x2: 352, y2: TB, stroke: "ink", "stroke-width": 3 });
      S(ag, "line", { x1: 128, y1: 400, x2: 352, y2: 400, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round" });
      S(ag, "path", { d: "M202 556 L210 500 Q240 488 270 500 L278 556 Z", fill: "soft", stroke: "ink", "stroke-width": 2.2 });
      S(ag, "rect", { x: 232, y: 478, width: 16, height: 14, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
      const fl = 1 + 0.06 * Math.sin(k * 40 + s);
      S(ag, "path", { d: `M240 ${478 - 58 * fl} Q262 452 248 478 L232 478 Q218 452 240 ${478 - 58 * fl} Z`, fill: "keyS", stroke: "key", "stroke-width": 2 });
      // 水和气泡
      S(ag, "rect", { x: BX0, y: WL, width: BX1 - BX0, height: BB - WL, fill: "liquid" });
      const bg = S(ag, "g", {});
      if (s === 2) bubbles(bg, "pre", BX0 + 16, BX1 - 16, WL, BB, k * 1.6, 1, THX);
      if (s >= 3){ const boilA = s === 3 ? sub(k, 0, 0.25) : 1; const b2 = S(bg, "g", { opacity: boilA }); bubbles(b2, "boil", BX0 + 14, BX1 - 14, WL, BB, k * 1.8 + s * 0.37, 1, THX); }
      S(ag, "line", { x1: BX0, y1: WL, x2: BX1, y2: WL, stroke: "main", "stroke-width": 2 });
      S(ag, "path", { d: `M${BX0 - 12} ${BT} L${BX0} ${BT + 7} L${BX0} ${BB} L${BX1} ${BB} L${BX1} ${BT + 7} L${BX1 + 12} ${BT}`, fill: "none", stroke: "ink", "stroke-width": 3.5, "stroke-linejoin": "round", "stroke-linecap": "round" });
      // 纸板
      S(ag, "rect", { x: BX0 - 8, y: BT - 9, width: THX - 6 - (BX0 - 8), height: 9, fill: "obj", stroke: "ink", "stroke-width": 1.6 });
      S(ag, "rect", { x: THX + 6, y: BT - 9, width: BX1 + 8 - THX - 6, height: 9, fill: "obj", stroke: "ink", "stroke-width": 1.6 });
      // 温度计
      const stT = THT + 12, stB = THB - 6, col = stB - (Tn - 10) / (110 - 10) * (stB - stT);
      S(ag, "rect", { x: THX - 4, y: THT, width: 8, height: THB - THT, rx: 4, fill: "bg", stroke: "ink", "stroke-width": 1.8 });
      S(ag, "rect", { x: THX - 1.5, y: col, width: 3, height: THB - col, fill: "key" });
      S(ag, "circle", { cx: THX, cy: THB, r: 6.5, fill: "key", stroke: "ink", "stroke-width": 1.6 });
      S(ag, "rect", { x: THX - 8, y: 106, width: 16, height: 12, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.4 });
      T(ag, THX + 16, THT + 18, num(Tn, 0) + " ℃", { size: 21, fill: "key", weight: 600 });
      const lab = (x0, y0, y, txt) => { S(ag, "line", { x1: x0, y1: y0, x2: 356, y2: y, stroke: "aux", "stroke-width": 1.4 }); T(ag, 362, y + 6, txt, { size: 18 }); };
      lab(THX + 5, 170, 170, "温度计"); lab(BX1 + 8, BT - 5, BT - 5, "纸板"); lab(BX1 - 4, 338, 338, "水"); lab(276, 530, 530, "酒精灯");
      if (s >= 3) T(g, 362, 280, "沸腾", { size: 20, fill: "key", weight: 600, opacity: s === 3 ? sub(k, 0.1, 0.4) : 1 });

      // ================= 右：图象 =================
      const gg = S(g, "g", { opacity: sub(a0, 0.3, 0.9) });
      for (let t = 0; t <= b.xmax + 1e-9; t += b.xs) S(gg, "line", { x1: gx(t), y1: GY0, x2: gx(t), y2: GY1, stroke: "grid", "stroke-width": 1 });
      for (let v = b.lo; v <= b.hi + 1e-9; v += b.ys) S(gg, "line", { x1: GX0, y1: gy(v), x2: GX1, y2: gy(v), stroke: "grid", "stroke-width": 1 });
      JY.arrow(gg, GX0, GY1, GX1 + 26, GY1, "ink", 2.4);
      JY.arrow(gg, GX0, GY1, GX0, GY0 - 22, "ink", 2.4);
      for (let t = 0; t <= b.xmax + 1e-9; t += b.xs){ S(gg, "line", { x1: gx(t), y1: GY1, x2: gx(t), y2: GY1 - 5, stroke: "ink", "stroke-width": 1.6 });
        T(gg, gx(t), GY1 + 22, num(t), { size: 16, anchor: "middle", fill: "aux" }); }
      const tbY = gy(P.Tb), showTb = a4 > 0;
      for (let v = b.lo; v <= b.hi + 1e-9; v += b.ys){ if (b.lo > 0 && v === b.lo) continue;
        S(gg, "line", { x1: GX0, y1: gy(v), x2: GX0 + 5, y2: gy(v), stroke: "ink", "stroke-width": 1.6 });
        if (showTb && Math.abs(gy(v) - tbY) < 19 && v !== P.Tb) continue;
        T(gg, GX0 - 9, gy(v) + 5.5, num(v), { size: 16, anchor: "end", fill: v === P.Tb && showTb ? "key" : "aux" }); }
      if (showTb && Math.abs(P.Tb / b.ys - Math.round(P.Tb / b.ys)) > 1e-9) T(gg, GX0 - 9, tbY + 5.5, num(P.Tb), { size: 16, anchor: "end", fill: "key", opacity: sub(a4, 0.2, 0.7) });
      if (b.lo > 0){
        S(gg, "rect", { x: GX0 - 3, y: GY1 - 15, width: 6, height: 6, fill: "bg" });
        S(gg, "path", { d: `M${GX0 - 7} ${GY1 - 6} L${GX0 + 7} ${GY1 - 12} M${GX0 - 7} ${GY1 - 12} L${GX0 + 7} ${GY1 - 18}`, stroke: "ink", "stroke-width": 1.8, fill: "none" });
      }
      T(gg, GX0 + 10, GY0 - 20, "温度/℃", { size: 18 });
      T(gg, GX1 + 30, GY1 + 44, "时间/min", { size: 18, anchor: "end" });
      // 曲线
      [[0, b.tb, "main"], [b.tb, b.tt, "key"]].forEach(([u0, u1, cl]) => { if (tn <= u0) return; const e = Math.min(tn, u1), n = 50; let d = "";
        for (let i = 0; i <= n; i++){ const t = lerp(u0, e, i / n); d += (i ? "L" : "M") + gx(t).toFixed(1) + " " + gy(b.temp(t)).toFixed(1); }
        S(g, "path", { d, fill: "none", stroke: cl, "stroke-width": 3.6, "stroke-linecap": "round", "stroke-linejoin": "round" }); });
      if (s <= 4) S(g, "circle", { cx: gx(tn), cy: gy(Tn), r: 6, fill: "key", stroke: "bg", "stroke-width": 2, opacity: sub(a0, 0.5, 1) });
      if (a3 > 0){ S(g, "circle", { cx: gx(b.tb), cy: tbY, r: 4.5, fill: "ink", opacity: sub(a3, 0, 0.3) });
        T(g, gx(b.tb) + 8, tbY + 26, "开始沸腾", { size: 17, anchor: "start", fill: "ink", opacity: sub(a3, 0.2, 0.6) }); }
      if (showTb){
        const la = sub(a4, 0.2, 0.7);
        S(g, "line", { x1: GX0, y1: tbY, x2: gx(b.tb), y2: tbY, stroke: "aux", "stroke-width": 2, "stroke-dasharray": "6 6", opacity: la });
        T(g, (gx(b.tb) + gx(b.tt)) / 2, tbY - 14, `沸点 ${num(P.Tb)} ℃`, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: la });
        if (s === 4) pulse(g, [(gx(b.tb) + gx(b.tt)) / 2, tbY], k, "key", 10);
      }

      // ================= 右下：气泡对比、结论 =================
      if (a2 > 0){
        const cg = JY.card(g, CX, 376, CW, 90, { opacity: sub(a2, 0, 0.5) });
        const mini = (x0, mode, t1, t2, a) => { const mg = S(cg, "g", { opacity: a });
          S(mg, "rect", { x: x0, y: 398, width: 54, height: 56, fill: "liquid" });
          bubbles(mg, mode, x0 + 8, x0 + 46, 398, 454, 0.05, 0.55);
          S(mg, "path", { d: `M${x0} 388 L${x0} 454 L${x0 + 54} 454 L${x0 + 54} 388`, fill: "none", stroke: "ink", "stroke-width": 2 });
          T(mg, x0 + 68, 414, t1, { size: 18, weight: 600, halo: false });
          T(mg, x0 + 68, 444, t2, { size: 17, fill: "main", halo: false }); };
        mini(CX + 16, "pre", "沸腾前", "气泡上升变小", 1);
        if (a3 > 0) mini(CX + 226, "boil", "沸腾时", "气泡上升变大", sub(a3, 0.2, 0.7));
      }
      if (a5 > 0){
        const cg = JY.card(g, CX, 476, CW, 90, { opacity: sub(a5, 0, 0.6) });
        S(cg, "rect", { x: CX, y: 476, width: 6, height: 90, fill: "key" });
        T(cg, CX + 22, 510, "水沸腾时：继续吸热，温度保持不变", { size: 20, weight: 600, halo: false });
        T(cg, CX + 22, 548, P.Tb < 100 ? `沸点 ${num(P.Tb)} ℃ < 100 ℃：气压低于 1 标准大气压` : "沸点 100 ℃：气压为 1 标准大气压", { size: 18, fill: "key", halo: false });
      }
    }
  };
})());
