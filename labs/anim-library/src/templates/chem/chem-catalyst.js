/* 催化剂：二氧化锰催化过氧化氢分解，“一变两不变”，有无催化剂的氧气质量–时间图象 */
JY.register((() => {
  const { S, T, ease, clamp, lerp, vis, sub, num, pulse, plane, uid } = JY;
  const TX0 = 170, TX1 = 230, TCX = 200, TTOP = 150, TBOT = 540, ML = 18, ADD = 3;   // 试管、每毫升液柱高度、第二次加入的毫升数
  const SP0 = [250, 40], SPT = [200, 205];                                             // 木条：外端、带火星的一端
  const EMB = "#E8590C", FL1 = "#FFB52E", FL2 = "#E8590C", MNO2 = "#262626";
  const tubeD = `M${TX0 - 6} ${TTOP} L${TX0} ${TTOP + 5} L${TX0} ${TBOT - 30} A30 30 0 0 0 ${TX1} ${TBOT - 30} L${TX1} ${TTOP + 5} L${TX1 + 6} ${TTOP}`;
  const innerD = `M${TX0} ${TTOP} L${TX0} ${TBOT - 30} A30 30 0 0 0 ${TX1} ${TBOT - 30} L${TX1} ${TTOP} Z`;
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const o2 = vol => vol * 1 * 0.05 * 32 / 68;              // 5% 过氧化氢溶液（密度约 1 g/mL）完全分解生成氧气的质量，g
  const YMAX = 0.3;
  const f1 = (t, M) => t >= 2 ? M : M * (1 - (1 - t / 2) ** 2);   // 加 MnO2
  const f2 = (t, M) => t >= 8 ? M : M * (1 - (1 - t / 8) ** 2);   // 不加

  function equation(g, cx, y, L, cond, R, o = {}){
    const size = o.size || 26, gg = S(g, "g", { opacity: o.opacity }); let x = 0;
    const put = s => { const t = T(gg, x, y, s, { size, weight: 600, halo: false }); x += t.getComputedTextLength(); };
    const side = arr => arr.forEach((m, i) => { if (i){ x += size * 0.3; put("+"); x += size * 0.3; } put(m); });
    side(L); x += 10;
    const ct = T(gg, 0, y - size * 0.62, cond, { size: Math.round(size * 0.66), anchor: "middle", halo: false });
    const w = Math.max(size * 2.3, ct.getComputedTextLength() + 16);
    ct.setAttribute("x", x + w / 2);
    S(gg, "line", { x1: x, y1: y - size * 0.47, x2: x + w, y2: y - size * 0.47, stroke: "ink", "stroke-width": 2.2 });
    S(gg, "line", { x1: x, y1: y - size * 0.22, x2: x + w, y2: y - size * 0.22, stroke: "ink", "stroke-width": 2.2 });
    x += w + 10; side(R);
    gg.setAttribute("transform", `translate(${(cx - x / 2).toFixed(1)},0)`);
  }
  function flame(g, x, y, h, o = 1){
    if (h <= 1 || o <= 0) return;
    const w = h * 0.42, d = (hh, ww) => `M${x} ${y - hh} C${x + ww * 0.9} ${y - hh * 0.55} ${x + ww} ${y - hh * 0.05} ${x} ${y} C${x - ww} ${y - hh * 0.05} ${x - ww * 0.9} ${y - hh * 0.55} ${x} ${y - hh} Z`;
    S(g, "path", { d: d(h, w), fill: FL1, stroke: FL2, "stroke-width": 1.6, opacity: o });
    S(g, "path", { d: d(h * 0.55, w * 0.5), fill: "#FFE680", opacity: o });
  }
  function balance(g, cx, by, mass, title, note, o){
    const gg = S(g, "g", { opacity: o });
    S(gg, "rect", { x: cx - 52, y: by, width: 104, height: 40, rx: 6, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
    S(gg, "rect", { x: cx - 36, y: by + 10, width: 72, height: 22, rx: 3, fill: "bg", stroke: "ink", "stroke-width": 1.6 });
    T(gg, cx, by + 27, mass.toFixed(1) + " g", { size: 17, anchor: "middle", weight: 600, halo: false });
    S(gg, "rect", { x: cx - 4, y: by - 7, width: 8, height: 7, fill: "aux" });
    S(gg, "rect", { x: cx - 44, y: by - 12, width: 88, height: 6, rx: 2, fill: "aux", stroke: "ink", "stroke-width": 1.4 });
    S(gg, "path", { d: `M${cx - 20} ${by - 12} Q${cx} ${by - 30} ${cx + 20} ${by - 12} Z`, fill: MNO2, stroke: "aux", "stroke-width": 1 });
    T(gg, cx, by - 62, title, { size: 19, anchor: "middle", weight: 600, halo: false });
    if (note) T(gg, cx, by - 40, note, { size: 16, anchor: "middle", fill: "aux", halo: false });
  }

  return {
    id: "chem-catalyst", subject: "化学", module: "空气和氧气", title: "催化剂",
    desc: "过氧化氢溶液中加入二氧化锰：带火星木条由不复燃到复燃、再加过氧化氢又产生气泡、称量二氧化锰质量不变，归纳“一变两不变”，并画有无催化剂时氧气质量随时间变化的图象。参数是过氧化氢溶液的体积和二氧化锰的质量。",
    kps: ["催化剂和催化作用（一变两不变）", "过氧化氢分解制取氧气", "带火星的木条检验氧气", "有无催化剂的生成物质量–时间图象"],
    params: [
      { key: "vol", label: "5% 过氧化氢溶液", min: 3, max: 10, step: 1, unit: "mL" },
      { key: "mno2", label: "二氧化锰的质量", min: 0.5, max: 2, step: 0.5, unit: "g" } ],
    presets: [
      { name: "课本实验（5 mL）", p: { vol: 5, mno2: 1 } },
      { name: "溶液多一些（10 mL）", p: { vol: 10, mno2: 1 } },
      { name: "溶液少（3 mL）", p: { vol: 3, mno2: 0.5 } },
      { name: "二氧化锰多一些", p: { vol: 8, mno2: 2 } } ],
    stepNames: ["只有过氧化氢", "加入二氧化锰", "再加过氧化氢", "称量二氧化锰", "一变两不变", "氧气质量图象"],
    dur: [1500, 2200, 2600, 1500, 1400, 2000],
    caption(P, s){
      const M = num(o2(P.vol), 2), m = P.mno2.toFixed(1);
      switch (s){
        case 0: return `试管里加入 ${num(P.vol)} mL 5% 的过氧化氢溶液，伸入带火星的木条。常温下过氧化氢分解<b>很慢</b>，木条<b>不复燃</b>。`;
        case 1: return `加入 ${m} g 二氧化锰，立刻产生<b>大量气泡</b>，木条<b>复燃</b>：二氧化锰使过氧化氢分解<b>加快</b>了。`;
        case 2: return `等不再产生气泡，重新加入过氧化氢溶液，<b>又产生大量气泡</b>，木条又复燃：二氧化锰还能继续起作用。`;
        case 3: return `反应后把二氧化锰过滤、洗涤、干燥再称量，仍是 ${m} g：二氧化锰的<b>质量没有变</b>。`;
        case 4: return `二氧化锰是这个反应的<b>催化剂</b>：改变了反应速率，而本身的<b>质量和化学性质</b>在反应前后都没有变。`;
        default: return `同样 ${num(P.vol)} mL 溶液，加 MnO<sub>2</sub> 的快得多，但最终都生成约 ${M} g 氧气：<b>催化剂不能增加生成物的质量</b>。`;
      }
    },
    draw(g, P, s, k){
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const M = o2(P.vol), mStr = P.mno2.toFixed(1);
      T(g, 24, 38, "催化剂", { size: 27, fill: "main", weight: 600, halo: false });
      const defs = S(g, "defs", {}), cid = uid("tube"), cp = S(defs, "clipPath", { id: cid }); S(cp, "path", { d: innerD });

      // ---- 时间线 ----
      const addT = s === 2 ? ease(sub(k, 0.28, 0.5)) : s > 2 ? 1 : 0;
      const liqTop = TBOT - ML * (P.vol + ADD * addT);
      const mnIn = s === 1 ? ease(sub(k, 0, 0.3)) : s > 1 ? 1 : 0;              // 二氧化锰落到试管底
      // 气泡强度：0 没有，0.15 很少，1 大量
      let bub = 0.15;
      if (s === 1) bub = lerp(0.15, 1, sub(k, 0.22, 0.4));
      else if (s === 2) bub = k < 0.25 ? 1 - sub(k, 0, 0.18) : sub(k, 0.45, 0.6);
      else if (s > 2) bub = 1;
      // 木条：火焰（1）或只有火星（0）
      let lit = 0;
      if (s === 1) lit = sub(k, 0.45, 0.62);
      else if (s === 2) lit = k < 0.3 ? 1 - sub(k, 0.05, 0.22) : sub(k, 0.62, 0.8);
      else if (s > 2) lit = 1;

      // ---- 试管里的液体、二氧化锰、气泡 ----
      const cg = S(g, "g", { "clip-path": `url(#${cid})`, opacity: a0 });
      S(cg, "rect", { x: TX0 - 4, y: liqTop, width: TX1 - TX0 + 8, height: TBOT - liqTop + 4, fill: "liquid" });
      S(cg, "line", { x1: TX0, y1: liqTop, x2: TX1, y2: liqTop, stroke: "main", "stroke-width": 2 });
      if (mnIn > 0){
        for (let i = 0; i < 16; i++){
          const t = clamp(mnIn * 1.5 - rnd(i + 30) * 0.5, 0, 1), x = TCX + (rnd(i) - 0.5) * 34, yEnd = TBOT - 5 - rnd(i + 7) * 8 + Math.abs(x - TCX) * 0.25;
          if (t > 0 && t < 1) S(cg, "circle", { cx: x, cy: lerp(TTOP - 10, yEnd, t), r: 2.6, fill: MNO2 });
        }
        const hh = 11 * clamp(mnIn * 1.4 - 0.4, 0, 1);
        if (hh > 0) S(cg, "path", { d: `M${TCX - 24} ${TBOT + 2} Q${TCX - 20} ${TBOT - 8 - hh} ${TCX} ${TBOT - 6 - hh} Q${TCX + 20} ${TBOT - 8 - hh} ${TCX + 24} ${TBOT + 2} Z`, fill: MNO2, stroke: "aux", "stroke-width": 1 });
      }
      if (bub > 0.01){
        const n = Math.round(4 + 22 * clamp(bub, 0, 1)), sp = 0.4 + 1.6 * bub, tt = s + k;
        for (let i = 0; i < n; i++){
          const ph = (tt * sp + rnd(i + 3)) % 1, y = lerp(TBOT - 14, liqTop + 6, ph);
          if (y < liqTop + 4) continue;
          const r = (bub < 0.3 ? 2.2 : 3 + 2.4 * rnd(i + 11)) * (0.7 + 0.5 * ph);
          S(cg, "circle", { cx: TCX + (rnd(i + 17) - 0.5) * 40 + Math.sin(ph * 9 + i) * 2.5, cy: y, r, fill: "none", stroke: "ink", "stroke-width": 1.4, opacity: Math.min(1, bub * 2.5) });
        }
      }
      // 试管
      S(g, "path", { d: tubeD, fill: "none", stroke: "ink", "stroke-width": 3, "stroke-linejoin": "round", "stroke-linecap": "round", opacity: a0 });

      // ---- 胶头滴管（第 3 步：垂直悬空在试管口上方）----
      if (s === 2){
        const o = sub(k, 0.2, 0.28) * (1 - sub(k, 0.52, 0.6));
        if (o > 0){ const dg = S(g, "g", { opacity: o });
          S(dg, "path", { d: `M${TCX - 5} 92 L${TCX - 5} 128 L${TCX - 2} 138 L${TCX + 2} 138 L${TCX + 5} 128 L${TCX + 5} 92`, fill: "bg", stroke: "ink", "stroke-width": 2 });
          S(dg, "path", { d: `M${TCX - 9} 92 L${TCX - 9} 76 Q${TCX} 56 ${TCX + 9} 76 L${TCX + 9} 92 Z`, fill: "aux", stroke: "ink", "stroke-width": 2 });
          for (let i = 0; i < 3; i++){ const ph = (k * 9 + i / 3) % 1; if (k > 0.28 && k < 0.5) S(dg, "circle", { cx: TCX, cy: lerp(144, liqTop, ph), r: 3, fill: "main" }); } }
      }

      // ---- 木条 ----
      if (a0 > 0){
        const wg = S(g, "g", { opacity: a0 });
        S(wg, "line", { x1: SP0[0], y1: SP0[1], x2: SPT[0], y2: SPT[1], stroke: "ink", "stroke-width": 9, "stroke-linecap": "round" });
        S(wg, "line", { x1: SP0[0], y1: SP0[1], x2: SPT[0], y2: SPT[1], stroke: "obj", "stroke-width": 5.4, "stroke-linecap": "round" });
        S(wg, "circle", { cx: SPT[0], cy: SPT[1], r: 9, fill: EMB, opacity: 0.25 * (1 - lit) });
        S(wg, "circle", { cx: SPT[0], cy: SPT[1], r: 4.6, fill: EMB, stroke: "#7A2A05", "stroke-width": 1 });
        flame(wg, SPT[0] + 2, SPT[1] + 2, 34 * ease(lit), clamp(lit * 2, 0, 1));
        T(wg, SP0[0] + 12, SP0[1] + 14, "带火星的木条", { size: 18 });
      }
      if (s === 1) pulse(g, SPT, sub(k, 0.6, 1), "ok", 14);
      if (s === 2) pulse(g, SPT, sub(k, 0.8, 1), "ok", 14);

      // ---- 标注 ----
      if (a0 > 0){
        const ly = clamp((liqTop + TBOT) / 2, 330, 500);
        T(g, TX0 - 14, ly - 4, "过氧化氢溶液", { size: 18, anchor: "end", opacity: a0 });
        T(g, TX0 - 14, ly + 20, "5%，" + num(P.vol) + " mL", { size: 17, anchor: "end", fill: "aux", opacity: a0 });
        const splint = lit > 0.5 ? (s === 2 ? "木条：又复燃" : "木条：复燃") : s === 2 && k < 0.3 ? "木条：只有火星" : "木条：不复燃";
        const bubT = s === 0 ? "气泡：很少" : s === 1 ? (k < 0.3 ? "气泡：很少" : "气泡：大量") : s === 2 ? (k < 0.25 ? "气泡：不再产生" : k < 0.5 ? "加入过氧化氢溶液" : "气泡：又大量产生") : "气泡：大量";
        T(g, TX1 + 18, 232, splint, { size: 19, weight: 600, fill: lit > 0.5 ? "ok" : "key" });
        T(g, TX1 + 18, 264, bubT, { size: 19, fill: bub > 0.5 ? "ok" : "ink" });
      }
      if (a1 > 0) T(g, TX1 + 18, TBOT + 2, "MnO_{2}", { size: 18, opacity: sub(a1, 0.2, 0.4) });

      // ---- 方程式 ----
      if (a1 > 0) equation(g, 662, 96, ["2H_{2}O_{2}"], "MnO_{2}", ["2H_{2}O", "O_{2}↑"], { size: 26, opacity: sub(a1, 0.4, 0.8) });

      // ---- 第 4 步：称量 ----
      if (a3 > 0){
        balance(g, 444, 240, P.mno2, "反应前", null, sub(a3, 0, 0.45));
        balance(g, 586, 240, P.mno2, "反应后", "洗涤、干燥后", sub(a3, 0.4, 0.85));
        T(g, 515, 268, "=", { size: 34, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a3, 0.75, 1), halo: false });
      }
      // ---- 第 5 步：一变两不变 ----
      if (a4 > 0){
        const gg = S(g, "g", { opacity: a4 }), x0 = 664, y0 = 136;
        S(gg, "rect", { x: x0, y: y0, width: 272, height: 176, rx: 10, fill: "soft" });
        S(gg, "rect", { x: x0, y: y0, width: 6, height: 176, fill: "key" });
        T(gg, x0 + 20, y0 + 38, "催化剂：一变两不变", { size: 22, weight: 600, fill: "key", halo: false });
        T(gg, x0 + 20, y0 + 78, "一变：改变化学反应速率", { size: 19, halo: false });
        T(gg, x0 + 20, y0 + 112, "两不变：本身的质量和", { size: 19, halo: false });
        T(gg, x0 + 96, y0 + 140, "化学性质不变", { size: 19, halo: false });
        T(gg, x0 + 20, y0 + 166, "（“改变”可以是加快，也可以是减慢）", { size: 15, fill: "aux", halo: false });
      }
      // ---- 第 6 步：图象 ----
      if (a5 > 0){
        const pl = plane({ xmin: 0, xmax: 10, ymin: 0, ymax: YMAX, box: [440, 352, 900, 545], equal: false });
        const gg = S(g, "g", { opacity: sub(a5, 0, 0.3) });
        pl.axes(gg, { ticks: false, xName: "`t`", yName: "`m`(O_{2})/g", progress: sub(a5, 0, 0.3) });
        const yM = pl.sy(M), t1 = sub(a5, 0.25, 0.85);
        S(gg, "line", { x1: pl.sx(0), y1: yM, x2: pl.sx(10), y2: yM, stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "6 6", opacity: sub(a5, 0.7, 1) });
        T(gg, pl.sx(0) - 8, yM + 6, num(M, 2), { size: 17, anchor: "end", fill: "aux", opacity: sub(a5, 0.7, 1) });
        pl.plot(gg, t => f2(t, M), { color: "key", progress: t1 });
        pl.plot(gg, t => f1(t, M), { color: "main", progress: t1 });
        T(gg, pl.sx(2.3), yM - 12, "加 MnO_{2}", { size: 19, fill: "main", weight: 600, opacity: sub(a5, 0.6, 0.9) });
        T(gg, pl.sx(5.6) + 10, pl.sy(f2(5.6, M)) + 30, "不加 MnO_{2}", { size: 19, fill: "key", weight: 600, opacity: sub(a5, 0.75, 1) });
        T(gg, pl.sx(10), yM - 12, "最终生成 O_{2} 一样多", { size: 19, fill: "ok", weight: 600, anchor: "end", opacity: sub(a5, 0.85, 1) });
      }
    }
  };
})());
