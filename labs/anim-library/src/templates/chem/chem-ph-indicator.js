/* 溶液的酸碱性与 pH：pH 色带、酸碱性分区、指示剂变色、常见物质的 pH、pH 试纸的用法 */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, lerp, pulse, uid } = JY;
  const BX0 = 60, BU = 60, BY0 = 150, BY1 = 190;       // 色带：x = BX0 + pH × BU
  const px = v => BX0 + v * BU;
  /* pH 试纸标准比色卡的颜色（0~14，示意）。属于“物质本身的颜色”，按规范可写色值，并加 ink 描边 */
  const PHC = ["#C8102E", "#E0302B", "#EE5A24", "#F7862A", "#F9B233", "#F2CF2F", "#C9D433", "#86C440", "#3FAE49", "#1E9C8E", "#2A7FBF", "#2D5DA8", "#3C3F99", "#4B2E83", "#5A2370"];
  const IND = {
    litmus: { name: "紫色石蕊溶液", short: "石蕊", c: ["#D8344A", "#8A5CC2", "#2E63D1"], cn: ["红色", "紫色", "蓝色"] },
    phenol: { name: "无色酚酞溶液", short: "酚酞", c: [null, null, "#E0407A"], cn: ["无色", "无色", "红色"] } };
  const COMMON = [["柠檬汁", 2.2, 0], ["食醋", 3, 1], ["正常雨水", 5.6, 0], ["纯水", 7, 1], ["肥皂水", 10, 0], ["炉具清洁剂", 12.5, 1]];
  const kind = pH => pH < 7 ? 0 : pH === 7 ? 1 : 2;
  const KN = ["酸性", "中性", "碱性"];
  /* 试管（圆底），液面在 yl */
  function tube(g, x, top, bot, yl, fill, o = {}){
    const w = 18, path = y0 => `M${x - w} ${y0} L${x - w} ${bot - w} A${w} ${w} 0 0 0 ${x + w} ${bot - w} L${x + w} ${y0}`;
    if (fill) S(g, "path", { d: path(yl) + "Z", fill, opacity: o.opacity, "fill-opacity": o.fillOpacity });
    S(g, "path", { d: path(top), fill: "none", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
    S(g, "line", { x1: x - w - 4, y1: top, x2: x + w + 4, y2: top, stroke: "ink", "stroke-width": 2.4, "stroke-linecap": "round" });
  }
  return {
    id: "chem-ph-indicator", subject: "化学", module: "酸和碱", title: "溶液的酸碱性与 pH",
    desc: "给出溶液的 pH（0~14 的整数）和所用指示剂（紫色石蕊或无色酚酞），在 pH 色带上标出它的酸碱性，演示指示剂的颜色、常见物质的 pH 和 pH 试纸的使用方法。",
    kps: ["溶液的酸碱度 pH", "pH 与溶液酸碱性的关系", "酸碱指示剂的变色", "用 pH 试纸测定溶液的 pH", "生活中常见物质的 pH"],
    params: [
      { key: "pH", label: "溶液的 pH", min: 0, max: 14, step: 1 },
      { key: "ind", label: "指示剂", values: ["litmus", "phenol"], names: ["紫色石蕊溶液", "无色酚酞溶液"] } ],
    presets: [
      { name: "酸性溶液，滴石蕊", p: { pH: 3, ind: "litmus" } },
      { name: "碱性溶液，滴酚酞", p: { pH: 11, ind: "phenol" } },
      { name: "中性溶液，滴石蕊", p: { pH: 7, ind: "litmus" } },
      { name: "酸性溶液，滴酚酞（不变色）", p: { pH: 4, ind: "phenol" } },
      { name: "强碱性溶液，滴石蕊", p: { pH: 13, ind: "litmus" } } ],
    stepNames: ["pH 标尺", "酸碱性分区", "这种溶液", "指示剂变色", "常见物质", "pH 试纸用法"],
    dur: [1500, 1500, 1400, 1700, 1700, 2200],
    caption(P, s){
      const pH = P.pH, kd = kind(pH), ind = IND[P.ind], cn = ind.cn[kd];
      switch (s){
        case 0: return `溶液的酸碱度常用 <b>pH</b> 表示，pH 的范围通常在 0 ~ 14 之间。`;
        case 1: return `pH &lt; 7 呈酸性，<b>pH 越小，酸性越强</b>；pH = 7 呈中性；pH &gt; 7 呈碱性，<b>pH 越大，碱性越强</b>。`;
        case 2: return `这种溶液 pH = ${pH}，${kd === 0 ? `小于 7，溶液呈<b>酸性</b>` : kd === 1 ? `溶液呈<b>中性</b>` : `大于 7，溶液呈<b>碱性</b>`}。`;
        case 3: return P.ind === "litmus" ? `紫色石蕊溶液遇酸变红、遇碱变蓝，中性时仍为紫色。这种溶液呈${KN[kd]}，石蕊显<b>${cn}</b>。`
          : `无色酚酞溶液遇碱变红，遇酸性、中性溶液不变色。这种溶液呈${KN[kd]}，酚酞${kd === 2 ? "变<b>红色</b>" : "<b>不变色</b>"}。`;
        case 4: return `柠檬汁、食醋呈酸性；正常雨水 pH 约为 5.6；纯水为 7；肥皂水、炉具清洁剂呈碱性。`;
        default: return `用玻璃棒蘸取待测液滴在 pH 试纸上，与标准比色卡对照，读出 pH = ${pH}。试纸不能先用水润湿，读数是整数。`;
      }
    },
    draw(g, P, s, k){
      const pH = P.pH, kd = kind(pH), ind = IND[P.ind];
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "溶液的酸碱性与 pH", { size: 27, fill: "main", weight: 600, halo: false });
      // ---- 色带 ----
      const defs = S(g, "defs", {}), gid = uid("ph"), lg = S(defs, "linearGradient", { id: gid, x1: 0, y1: 0, x2: 1, y2: 0 });
      PHC.forEach((c, i) => { const st = S(lg, "stop", { offset: (i / 14).toFixed(4) }); st.setAttribute("stop-color", c); });
      const cid = uid("phc"), cp = S(defs, "clipPath", { id: cid }), bw = 14 * BU * ease(sub(a0, 0, 0.7));
      S(cp, "rect", { x: BX0 - 2, y: BY0 - 2, width: bw + 4, height: BY1 - BY0 + 4 });
      S(g, "rect", { x: BX0, y: BY0, width: 14 * BU, height: BY1 - BY0, rx: 4, fill: `url(#${gid})`, stroke: "ink", "stroke-width": 2, "clip-path": `url(#${cid})` });
      for (let i = 0; i <= 14; i++){ const o = sub(a0, 0.1 + i * 0.04, 0.3 + i * 0.04); if (o <= 0) continue;
        S(g, "line", { x1: px(i), y1: BY1, x2: px(i), y2: BY1 + 6, stroke: "ink", "stroke-width": 1.6, opacity: o });
        T(g, px(i), BY1 + 25, String(i), { size: 17, anchor: "middle", opacity: o, fill: i === pH && a2 > 0.5 ? "key" : "ink", weight: i === pH && a2 > 0.5 ? 600 : 400 }); }
      T(g, BX0 - 15, BY1 - 13, "pH", { size: 18, anchor: "end", opacity: sub(a0, 0, 0.3), weight: 600 });

      // ---- 酸碱性分区 ----
      if (a1 > 0){
        const gg = S(g, "g", { opacity: sub(a1, 0, 0.5) }), y = 232;
        const span = (x0, x1, c) => { S(gg, "path", { d: `M${x0} ${y - 6} L${x0} ${y} L${x1} ${y} L${x1} ${y - 6}`, fill: "none", stroke: c, "stroke-width": 2.2 }); };
        span(px(0) + 2, px(7) - 14, "key"); span(px(7) + 14, px(14) - 2, "main");
        S(gg, "line", { x1: px(7), y1: y - 8, x2: px(7), y2: y + 4, stroke: "ok", "stroke-width": 2.6 });
        T(gg, px(3.5), y + 25, "酸性 pH < 7", { size: 19, anchor: "middle", fill: "key", weight: 600 });
        T(gg, px(7), y + 25, "中性", { size: 19, anchor: "middle", fill: "ok", weight: 600 });
        T(gg, px(10.5), y + 25, "碱性 pH > 7", { size: 19, anchor: "middle", fill: "main", weight: 600 });
        const ar = sub(a1, 0.4, 1), ya = 292;
        if (ar > 0){
          JY.arrow(g, px(6.4), ya, lerp(px(6.4), px(0.4), ease(ar)), ya, "key", 2.6, { opacity: ar });
          JY.arrow(g, px(7.6), ya, lerp(px(7.6), px(13.6), ease(ar)), ya, "main", 2.6, { opacity: ar });
          T(g, px(3.4), ya - 9, "酸性增强", { size: 17, anchor: "middle", fill: "key", opacity: ar });
          T(g, px(10.6), ya - 9, "碱性增强", { size: 17, anchor: "middle", fill: "main", opacity: ar });
        }
      }
      // ---- 这种溶液：色带上的游标 ----
      if (a2 > 0){
        const xv = lerp(px(7), px(pH), ease(sub(a2, 0, 0.6))), o = sub(a2, 0, 0.2);
        S(g, "rect", { x: xv - 7, y: BY0 - 9, width: 14, height: BY1 - BY0 + 18, rx: 4, fill: "none", stroke: "bg", "stroke-width": 7, opacity: o });
        S(g, "rect", { x: xv - 7, y: BY0 - 9, width: 14, height: BY1 - BY0 + 18, rx: 4, fill: "none", stroke: "ink", "stroke-width": 3.4, opacity: o });
        if (a2 > 0.6) S(g, "circle", { cx: px(pH), cy: BY1 + 19, r: 15, fill: "none", stroke: "key", "stroke-width": 2.2, opacity: sub(a2, 0.6, 1) });
        if (s === 2) pulse(g, [px(pH), (BY0 + BY1) / 2], sub(a2, 0.6, 1), "key", 14);
        // 右上：结果卡片
        const cg = S(g, "g", { opacity: sub(a2, 0.5, 1) });
        S(cg, "rect", { x: 480, y: 322, width: 450, height: 68, rx: 10, fill: "soft" });
        S(cg, "rect", { x: 480, y: 322, width: 6, height: 68, fill: ["key", "ok", "main"][kd] });
        S(cg, "rect", { x: 502, y: 338, width: 36, height: 36, rx: 5, fill: PHC[pH], stroke: "ink", "stroke-width": 1.8 });
        T(cg, 552, 367, `pH = ${pH}`, { size: 28, weight: 600, halo: false });
        T(cg, 690, 366, `溶液呈${KN[kd]}`, { size: 26, fill: ["key", "ok", "main"][kd], weight: 600, halo: false });
      }
      // ---- 指示剂 ----
      if (a3 > 0){
        const gg = S(g, "g", { opacity: sub(a3, 0, 0.25) }), xs = [110, 240, 370], top = 368, bot = 492, yl = 420, drop = sub(a3, 0.2, 0.55), col = sub(a3, 0.5, 0.85);
        T(gg, 240, 346, "滴入" + ind.name, { size: 20, anchor: "middle", weight: 600 });
        xs.forEach((x, i) => {
          tube(gg, x, top, bot, yl, "liquid", { fillOpacity: 0.45 });
          if (ind.c[i] && col > 0) tube(gg, x, top, bot, yl, ind.c[i], { opacity: col });
          if (drop > 0 && drop < 1) S(gg, "circle", { cx: x, cy: lerp(top - 10, yl - 4, drop), r: 4.5, fill: ind.c[i] || (P.ind === "litmus" ? ind.c[1] : "liquid"), stroke: "ink", "stroke-width": 1 });
          T(gg, x, 520, KN[i], { size: 18, anchor: "middle" });
          T(gg, x, 546, ind.cn[i], { size: 19, anchor: "middle", weight: 600, opacity: col, fill: ind.c[i] ? "ink" : "aux" });
        });
        const hx = xs[kd], ho = sub(a3, 0.8, 1);
        S(g, "rect", { x: hx - 54, y: 356, width: 108, height: 202, rx: 10, fill: "none", stroke: "key", "stroke-width": 3, opacity: ho });
      }
      // ---- 常见物质 ----
      if (a4 > 0){
        COMMON.forEach(([name, v, row], i) => {
          const o = sub(a4, i * 0.12, i * 0.12 + 0.35); if (o <= 0) return;
          const x = px(v), ty = row ? 128 : 98;
          S(g, "line", { x1: x, y1: ty + 6, x2: x, y2: BY0 - 2, stroke: "ink", "stroke-width": 1.6, opacity: o });
          S(g, "circle", { cx: x, cy: BY0 - 2, r: 3.5, fill: "ink", opacity: o });
          T(g, x, ty, name, { size: 17, anchor: "middle", opacity: o });
        });
      }
      // ---- pH 试纸 ----
      if (a5 > 0){
        const gg = S(g, "g", { opacity: sub(a5, 0, 0.2) });
        // 白瓷板与试纸
        S(gg, "rect", { x: 496, y: 528, width: 150, height: 14, rx: 3, fill: "soft", stroke: "ink", "stroke-width": 2 });
        T(gg, 571, 566, "白瓷板", { size: 16, anchor: "middle", fill: "aux" });
        const wet = sub(a5, 0.35, 0.6);
        S(gg, "rect", { x: 546, y: 518, width: 50, height: 10, fill: "#EBD98A", stroke: "ink", "stroke-width": 1.4 });
        if (wet > 0) S(g, "rect", { x: 546, y: 518, width: 50, height: 10, fill: PHC[pH], stroke: "ink", "stroke-width": 1.4, opacity: wet });
        T(gg, 512, 510, "pH 试纸", { size: 16, anchor: "end", fill: "aux" });
        // 玻璃棒：蘸取后移到试纸上方，滴一滴
        const mv = ease(sub(a5, 0, 0.3)), tip = [lerp(620, 571, mv), lerp(470, 500, mv)];
        S(gg, "line", { x1: tip[0] + 40, y1: tip[1] - 76, x2: tip[0], y2: tip[1], stroke: "ink", "stroke-width": 5, "stroke-linecap": "round" });
        S(gg, "line", { x1: tip[0] + 40, y1: tip[1] - 76, x2: tip[0], y2: tip[1], stroke: "bg", "stroke-width": 2, "stroke-linecap": "round" });
        T(gg, 588, 452, "玻璃棒", { size: 16, anchor: "end", fill: "aux", opacity: sub(a5, 0.3, 0.45) });
        const dp = sub(a5, 0.3, 0.45);
        if (dp > 0 && dp < 1) S(g, "circle", { cx: 571, cy: lerp(504, 516, dp), r: 4, fill: PHC[pH], stroke: "ink", "stroke-width": 1 });
        // 要点
        const tips = ["① 玻璃棒蘸取待测液，滴在试纸上", "② 与标准比色卡对照，读出整数", "③ 试纸不能先用水润湿"];
        tips.forEach((t, i) => T(g, 680, 422 + i * 25, t, { size: 16, opacity: sub(a5, 0.15 + i * 0.1, 0.35 + i * 0.1), halo: false }));
        // 标准比色卡
        const cx0 = 680, cw = 16, cy0 = 516, co = sub(a5, 0.5, 0.7);
        if (co > 0){
          const cg = S(g, "g", { opacity: co });
          T(cg, cx0, cy0 - 7, "标准比色卡", { size: 16, fill: "aux", halo: false });
          PHC.forEach((c, i) => S(cg, "rect", { x: cx0 + i * cw, y: cy0, width: cw, height: 22, fill: c, stroke: "ink", "stroke-width": 1 }));
          const m = sub(a5, 0.7, 1), xm = cx0 + pH * cw + cw / 2;
          if (m > 0){
            S(g, "rect", { x: cx0 + pH * cw - 1.5, y: cy0 - 3, width: cw + 3, height: 28, fill: "none", stroke: "key", "stroke-width": 2.6, opacity: m });
            S(g, "path", { d: `M596 523 Q${(596 + xm) / 2} 556 ${xm} ${cy0 + 26}`, fill: "none", stroke: "key", "stroke-width": 1.8, "stroke-dasharray": "5 4", opacity: m });
            T(g, clamp(xm, 712, 900), 564, `pH = ${pH}`, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: m });
          }
        }
      }
    }
  };
})());
