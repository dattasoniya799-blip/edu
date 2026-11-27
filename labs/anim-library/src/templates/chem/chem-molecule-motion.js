/* 分子在不断运动：浓氨水使酚酞溶液变红（大烧杯罩住 A、B 两个小烧杯） */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, pulse } = JY;
  const RED = "#E2457A";                                   // 酚酞遇碱变成的红色（物质本身的颜色）
  const YB = 480, BW = 100, BH = 116, LV = 414;             // 小烧杯底、宽、高、液面
  const XA = 190, XB = 380, XC = 582;                      // A、B、C 的中心
  const BX0 = 108, BX1 = 462, BTOP = 172;                  // 大烧杯（倒扣）
  // 氨分子最后停的位置：大烧杯里的空气中 / A 的溶液里；还有一些留在 B 里（浓氨水里本来就有大量氨分子）
  const AIR = [[150, 218], [205, 200], [262, 228], [318, 206], [378, 224], [430, 202], [172, 282], [236, 310], [300, 276], [356, 316], [420, 290], [286, 396]];
  const INA = [[164, 436], [202, 452], [222, 430], [176, 464]];
  const INB = [[352, 438], [400, 454], [372, 466], [410, 432]];

  function nh3(g, x, y, sc = 1, o = 1){
    const gg = S(g, "g", { opacity: o });
    [[-9, 6], [9, 6], [0, -10]].forEach(([dx, dy]) => S(gg, "circle", { cx: x + dx * sc, cy: y + dy * sc, r: 5.6 * sc, fill: "aH", stroke: "ink", "stroke-width": 1.4 }));
    S(gg, "circle", { cx: x, cy: y + 1 * sc, r: 8.4 * sc, fill: "aN", stroke: "ink", "stroke-width": 1.6 });
    return gg;
  }
  function beaker(g, cx, w, h, level, fillC, redH, o = 1){
    const x0 = cx - w / 2, x1 = cx + w / 2, top = YB - h, gg = S(g, "g", { opacity: o });
    S(gg, "rect", { x: x0, y: top, width: w, height: h, fill: "bg" });
    S(gg, "path", { d: `M${x0} ${level} L${x1} ${level} L${x1} ${YB - 6} Q${x1} ${YB} ${x1 - 6} ${YB} L${x0 + 6} ${YB} Q${x0} ${YB} ${x0} ${YB - 6} Z`, fill: fillC });
    if (redH > 0) S(gg, "path", { d: `M${x0} ${level} L${x1} ${level} L${x1} ${Math.min(YB - 6, level + redH)} ${level + redH >= YB - 6 ? `Q${x1} ${YB} ${x1 - 6} ${YB} L${x0 + 6} ${YB} Q${x0} ${YB} ${x0} ${YB - 6}` : `L${x0} ${level + redH}`} Z`, fill: RED, opacity: 0.85 });
    S(gg, "line", { x1: x0, y1: level, x2: x1, y2: level, stroke: "main", "stroke-width": 1.6 });
    S(gg, "path", { d: `M${x0 - 7} ${top - 5} L${x0} ${top + 3} L${x0} ${YB - 6} Q${x0} ${YB} ${x0 + 6} ${YB} L${x1 - 6} ${YB} Q${x1} ${YB} ${x1} ${YB - 6} L${x1} ${top}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round", "stroke-linecap": "round" });
    return gg;
  }
  // 第 i 个氨分子在进度 t 时的位置：从 B 的液面出发，弯弯曲曲地走到终点
  function path(i, end, t, hot){
    const st = [350 + (i * 37) % 62, LV - 4], toA = i >= AIR.length;
    const c = toA ? [285, 250 + (i % 3) * 20] : [(st[0] + end[0]) / 2 + ((i % 2) ? 40 : -40), Math.min(st[1], end[1]) - 70 - (i % 4) * 15];
    const u = 1 - t, p = [u * u * st[0] + 2 * u * t * c[0] + t * t * end[0], u * u * st[1] + 2 * u * t * c[1] + t * t * end[1]];
    const amp = (hot ? 16 : 9) * Math.sin(Math.PI * t), f = hot ? 26 : 15, ph = i * 1.7;
    return [p[0] + amp * Math.sin(f * t + ph), p[1] + amp * Math.cos(f * 0.8 * t + ph)];
  }

  return {
    id: "chem-molecule-motion", subject: "化学", module: "物质构成的奥秘", title: "分子在不断运动",
    desc: "浓氨水与酚酞溶液的实验：大烧杯罩住 A（酚酞溶液）和 B（浓氨水），A 变红；用氨分子的运动动画解释，并比较常温与热水中变红的快慢。讲“分子在不断运动、温度越高运动越快”时选它。",
    kps: ["分子在不断运动", "温度越高，分子运动越快", "浓氨水的挥发性与酚酞遇碱变红", "对照实验的设计"],
    params: [
      { key: "temp", label: "温度", values: ["normal", "hot"], names: ["常温", "放在热水中"] },
      { key: "control", label: "大烧杯外放对照烧杯 C", type: "bool" } ],
    presets: [
      { name: "常温下的实验", p: { temp: "normal", control: false } },
      { name: "放在热水中（变红更快）", p: { temp: "hot", control: false } },
      { name: "加对照烧杯 C", p: { temp: "normal", control: true } },
      { name: "热水中 + 对照烧杯 C", p: { temp: "hot", control: true } } ],
    stepNames: ["酚酞遇氨水", "罩上大烧杯", "A 变红", "微观解释", "温度的影响", "结论"],
    caption(P, s){
      const hot = P.temp === "hot";
      switch (s){
        case 0: return `A 中是滴有酚酞的蒸馏水（无色），B 中是浓氨水。先取少量 A 中溶液，滴入浓氨水，<b>溶液变红</b>：酚酞遇氨水变红。`;
        case 1: return `用一个大烧杯把 A、B 罩在一起${hot ? "，整套装置放在热水中" : ""}。A、B 并没有接触${P.control ? "；C 放在大烧杯外面作对照" : ""}。`;
        case 2: return `${hot ? "很快" : "几分钟后"}，<b>A 中溶液由无色变成红色</b>，B 无明显变化${P.control ? "；大烧杯外的 C 不变色，说明空气不能使酚酞变红" : ""}。`;
        case 3: return `浓氨水易挥发。<b>氨分子不断运动</b>，从 B 中逸出，运动到 A 中，溶于水形成氨水，使酚酞变红。`;
        case 4: return hot ? `这次装置在热水中，A 变红比常温下快：<b>温度越高，分子运动越快</b>。` : `把同样的装置放在热水中，A 变红会更快：<b>温度越高，分子运动越快</b>。`;
        default: return `结论：<b>分子在不断运动</b>；温度越高，分子运动的速率越快。`;
      }
    },
    draw(g, P, s, k){
      const hot = P.temp === "hot", ctl = !!P.control;
      T(g, 24, 38, "分子在不断运动", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const appear = sub(a0, 0, 0.3);

      // 桌面与热水槽
      S(g, "line", { x1: 30, y1: YB + 4, x2: 640, y2: YB + 4, stroke: "ink", "stroke-width": 2, opacity: appear });
      if (hot){
        const gg = S(g, "g", { opacity: appear });
        S(gg, "rect", { x: 50, y: 442, width: 490, height: YB - 442, fill: "liquid" });
        S(gg, "path", { d: `M50 414 L50 ${YB} L540 ${YB} L540 414`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
        [[72, 0], [90, 0.5], [482, 0.25], [508, 0.75]].forEach(([x, ph]) => {
          let d = `M${x} 434`; for (let i = 1; i <= 8; i++){ const y = 434 - i * 6; d += ` L${x + 4 * Math.sin(i * 1.4 + ph * 6)} ${y}`; }
          S(gg, "path", { d, fill: "none", stroke: "aux", "stroke-width": 1.8, "stroke-linecap": "round" }); });
        T(gg, 58, 470, "热水", { size: 18, fill: "main", halo: false });
      }

      // 第 3 步：A 逐渐变红（热水中更快）
      const redT = s > 2 ? 1 : s === 2 ? (hot ? sub(k, 0.1, 0.55) : sub(k, 0.15, 1)) : 0;
      const redH = (YB - LV) * easeOut(redT);
      beaker(g, XA, BW, BH, LV, "liquid", redH, appear);
      beaker(g, XB, BW, BH, LV, "liquid", 0, appear);
      if (ctl) beaker(g, XC, 84, 104, 420, "liquid", 0, appear);
      T(g, XA, 510, "A：酚酞溶液", { size: 18, anchor: "middle", opacity: appear });
      T(g, XB, 510, "B：浓氨水", { size: 18, anchor: "middle", opacity: appear });
      if (ctl){ T(g, XC, 510, "C：酚酞溶液", { size: 18, anchor: "middle", opacity: appear }); T(g, XC, YB - 104 - 16, "对照", { size: 17, anchor: "middle", fill: "aux", opacity: appear }); }

      // 第 4 步：氨分子（B 里本来就有；运动的分子从 B 出发）
      if (a3 > 0){
        INB.forEach(p => nh3(g, p[0], p[1], 0.85, a3 >= 1 ? 1 : sub(a3, 0, 0.2)));
        [...AIR, ...INA].forEach((end, i) => {
          const d0 = (i * 0.29) % 0.45 * (hot ? 0.6 : 1), span = hot ? 0.45 : 0.55;
          const t = s > 3 ? 1 : ease(sub(a3, d0, d0 + span));
          if (t <= 0) return;
          const p = path(i, end, t, hot);
          nh3(g, p[0], p[1], 0.85, clamp(t * 6, 0, 1));
        });
        const lg = S(g, "g", { opacity: sub(a3, 0, 0.3) });
        nh3(lg, 46, 102, 1);
        T(lg, 68, 109, "氨分子（NH_{3}）", { size: 18, halo: false });
        if (s === 3) pulse(g, [XA, 446], sub(a3, 0.7, 1), "key", 30);
      }

      // 第 2 步：大烧杯罩下来（倒扣）
      if (a1 > 0){
        const dy = -110 * (1 - ease(a1)), t = BTOP + dy, b = YB + dy, r = 14, gg = S(g, "g", { opacity: sub(a1, 0, 0.4) });
        S(gg, "path", { d: `M${BX0} ${b} L${BX0} ${t + r} Q${BX0} ${t} ${BX0 + r} ${t} L${BX1 - r} ${t} Q${BX1} ${t} ${BX1} ${t + r} L${BX1} ${b} M${BX0 - 8} ${b} L${BX0} ${b - 4} M${BX1} ${b - 4} L${BX1 + 8} ${b}`,
          fill: "none", stroke: "ink", "stroke-width": 2.8, "stroke-linejoin": "round", "stroke-linecap": "round" });
        T(gg, BX1 + 12, BTOP + 20 + dy, "大烧杯", { size: 18, halo: false });
      }
      if (a2 > 0){
        T(g, BX1 + 12, BTOP + 54, hot ? "很快" : "几分钟后", { size: 18, fill: "key", weight: 600, opacity: sub(a2, 0, 0.3) });
        if (s === 2) pulse(g, [XA, 446], sub(a2, 0.6, 1), "key", 30);
      }

      // 第 1 步：预备实验（右上卡片）
      {
        const gg = S(g, "g", { opacity: sub(a0, 0.15, 0.4) }), X = 648, Y = 64;
        S(gg, "rect", { x: X, y: Y, width: 290, height: 236, rx: 10, fill: "soft" });
        T(gg, X + 16, Y + 32, "预备实验", { size: 19, weight: 600, halo: false });
        T(gg, X + 16, Y + 74, "取少量 A 中溶液", { size: 17, halo: false });
        T(gg, X + 16, Y + 100, "放进试管：无色", { size: 17, halo: false });
        const drop = sub(a0, 0.4, 0.75), turn = sub(a0, 0.65, 0.95);
        T(gg, X + 16, Y + 140, "滴入浓氨水", { size: 17, fill: "main", halo: false, opacity: sub(a0, 0.4, 0.5) });
        T(gg, X + 16, Y + 180, "溶液变红", { size: 19, fill: "key", weight: 600, halo: false, opacity: turn });
        // 试管
        const tx0 = 862, tx1 = 898, tt = 150, tb = 262, tl = 222, rr = 18, tube = (y0) => `M${tx0} ${y0} L${tx0} ${tb} A${rr} ${rr} 0 0 0 ${tx1} ${tb} L${tx1} ${y0}`;
        S(gg, "path", { d: tube(tl) + " Z", fill: "liquid" });
        if (turn > 0) S(gg, "path", { d: tube(tl) + " Z", fill: RED, opacity: 0.85 * turn });
        S(gg, "path", { d: tube(tt), fill: "none", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
        // 胶头滴管：竖直悬空在试管口正上方
        const dg = S(gg, "g", { opacity: 1 - sub(a0, 0.9, 1) * 0.6 });
        S(dg, "rect", { x: 874, y: 92, width: 12, height: 18, rx: 6, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
        S(dg, "path", { d: "M876 110 L876 132 L880 140 L884 132 L884 110", fill: "bg", stroke: "ink", "stroke-width": 1.6, "stroke-linejoin": "round" });
        if (drop > 0 && drop < 1) [0, 0.45].forEach(o => { const t = sub(drop, o, o + 0.55); if (t > 0 && t < 1) S(gg, "circle", { cx: 880, cy: lerp(144, tl - 4, t * t), r: 3.4, fill: "liquid", stroke: "ink", "stroke-width": 1 }); });
      }

      // 第 5 步：温度的影响（右下卡片）
      if (a4 > 0){
        const gg = S(g, "g", { opacity: sub(a4, 0, 0.3) }), X = 648, Y = 318;
        S(gg, "rect", { x: X, y: Y, width: 290, height: 200, rx: 10, fill: "soft" });
        T(gg, X + 16, Y + 32, "温度的影响", { size: 19, weight: 600, halo: false });
        [["常温", 30, "变红较慢", 0], ["热水", 72, "变红较快", 1]].forEach(([nm, len, res, i]) => {
          const y = Y + 82 + i * 70, me = (i === 1) === hot, ra = sub(a4, 0.25 + i * 0.3, 0.55 + i * 0.3);
          if (me) S(gg, "rect", { x: X + 8, y: y - 30, width: 274, height: 52, rx: 8, fill: "keyS", opacity: ra });
          T(gg, X + 16, y + 6, nm, { size: 19, weight: me ? 600 : 400, fill: me ? "key" : "ink", halo: false, opacity: ra });
          nh3(gg, X + 84, y - 4, 0.85, ra);
          if (ra > 0) arrow(gg, X + 102, y - 4, X + 102 + len * easeOut(ra), y - 4, "key", 2.6, { head: 10 });
          T(gg, X + 200, y + 6, res, { size: 18, fill: me ? "key" : "ink", halo: false, opacity: ra });
        });
      }

      // 第 6 步：结论
      if (a5 > 0) T(g, 480, 568, "分子在不断运动；温度越高，分子运动越快", { size: 26, anchor: "middle", fill: "ok", weight: 600, opacity: a5 });
    }
  };
})());
