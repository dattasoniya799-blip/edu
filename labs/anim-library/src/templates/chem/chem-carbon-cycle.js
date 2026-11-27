/* 自然界中的碳循环和氧循环：大气、绿色植物、动植物、化石燃料、海洋之间 CO2、O2 的去向 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, pulse } = JY;

  /* 方程式 / 文字表达式：“=条件=” 画成双线等号，“-条件->” 画成箭头（条件可写“上/下”） */
  function eqDraw(g, x, y, str, o = {}){
    const maxW = o.maxW || 880; let size = o.size || 22;
    for (;;){
      const gg = S(g, "g", { opacity: o.opacity }); let w = 0; const col = o.fill || "ink";
      const put = s => { if (!s) return; const t = T(gg, w, y, s, { size, fill: col, weight: o.weight || 400, halo: false }); w += t.getComputedTextLength(); };
      const m = str.match(/^(.*?)\s*(=([^=]*)=|-([^>]*)->)\s*(.*)$/);
      if (!m) put(str);
      else {
        put(m[1]); w += 8;
        const isArrow = m[4] != null, cond = (isArrow ? m[4] : m[3]) || "", [up, dn] = cond.split("/"), cs = Math.max(15, size * 0.72);
        const tu = up ? T(gg, 0, y - size * 0.62, up, { size: cs, anchor: "middle", fill: col, halo: false }) : null;
        const td = dn ? T(gg, 0, y + size * 0.5, dn, { size: cs, anchor: "middle", fill: col, halo: false }) : null;
        const cw = Math.max(tu ? tu.getComputedTextLength() : 0, td ? td.getComputedTextLength() : 0), ew = Math.max(isArrow ? 44 : 34, cw + 14);
        if (tu) tu.setAttribute("x", w + ew / 2); if (td) td.setAttribute("x", w + ew / 2);
        if (isArrow) arrow(gg, w, y - size * 0.3, w + ew, y - size * 0.3, col, 1.8, { head: 9 });
        else { S(gg, "line", { x1: w, y1: y - size * 0.42, x2: w + ew, y2: y - size * 0.42, stroke: col, "stroke-width": 1.8 });
          S(gg, "line", { x1: w, y1: y - size * 0.18, x2: w + ew, y2: y - size * 0.18, stroke: col, "stroke-width": 1.8 }); }
        w += ew + 8; put(m[5]);
      }
      if (w <= maxW || size <= 16){ gg.setAttribute("transform", `translate(${o.anchor === "middle" ? x - w / 2 : x},0)`); return w; }
      g.removeChild(gg); size -= 1;
    }
  }

  /* 场景里的东西 */
  const ATM = { x: 30, y: 60, w: 900, h: 92 };
  const CO2_POS = [[150, 92], [255, 124], [220, 92], [290, 92], [185, 124], [325, 124]];
  const O2_POS = [[555, 92], [615, 92], [675, 92], [735, 92], [585, 124], [645, 124], [705, 124]];
  const GROUND = 400, CARD = { x: 24, y: 462, w: 912, h: 124 };
  /* 每个过程的箭头：[x, y 起, y 止, 气体]；y 起 > y 止 表示向上（放回大气） */
  const FLOWS = {
    plant: { step: 1, name: "光合作用", cx: 120, arrows: [[100, 160, 246, "CO2"], [140, 246, 160, "O2"]] },
    life:  { step: 2, name: "呼吸作用", cx: 342, arrows: [[322, 298, 160, "CO2"], [360, 160, 298, "O2"]] },
    fuel:  { step: 2, name: "化石燃料燃烧", cx: 565, arrows: [[545, 284, 160, "CO2"], [590, 160, 338, "O2"]] },
    sea:   { step: 3, name: "海水吸收", cx: 838, arrows: [[815, 160, 364, "CO2"], [862, 364, 160, "O2"]] }
  };
  const FOCUS = ["carbon", "oxygen", "greenhouse"];

  function co2(g, x, y, o = 1, hl){
    const gg = S(g, "g", { opacity: o });
    S(gg, "line", { x1: x - 15, y1: y, x2: x + 15, y2: y, stroke: "ink", "stroke-width": 2 });
    [[-15, "aO", 7.5], [15, "aO", 7.5], [0, "aC", 9]].forEach(([dx, f, r]) => S(gg, "circle", { cx: x + dx, cy: y, r, fill: f, stroke: hl ? "key" : "ink", "stroke-width": hl ? 2.2 : 1.4 }));
  }
  function o2(g, x, y, o = 1){
    const gg = S(g, "g", { opacity: o });
    [-7, 7].forEach(dx => S(gg, "circle", { cx: x + dx, cy: y, r: 8, fill: "aO", stroke: "ink", "stroke-width": 1.4 }));
  }
  function scene(g){
    // 地面和海洋
    S(g, "rect", { x: 24, y: GROUND, width: 720, height: 48, fill: "obj" });
    S(g, "line", { x1: 24, y1: GROUND, x2: 744, y2: GROUND, stroke: "ink", "stroke-width": 2.4 });
    let d = "M744 448 L744 374"; for (let x = 744; x < 936; x += 24) d += ` Q${x + 6} 366 ${x + 12} 374 T${x + 24} 374`; d += " L936 448 Z";
    S(g, "path", { d, fill: "liquid", stroke: "main", "stroke-width": 2 });
    // 树
    S(g, "rect", { x: 112, y: 320, width: 16, height: 80, fill: "obj", stroke: "ink", "stroke-width": 2 });
    [[120, 292, 42], [86, 318, 30], [154, 318, 30]].forEach(([x, y, r]) => S(g, "circle", { cx: x, cy: y, r, fill: "okS", stroke: "ok", "stroke-width": 2.2 }));
    S(g, "rect", { x: 70, y: 304, width: 100, height: 26, fill: "okS" });
    // 人和小动物
    const L = (x1, y1, x2, y2) => S(g, "line", { x1, y1, x2, y2, stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
    S(g, "circle", { cx: 332, cy: 320, r: 12, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
    L(332, 332, 332, 366); L(332, 342, 316, 358); L(332, 342, 348, 356); L(332, 366, 320, 398); L(332, 366, 344, 398);
    S(g, "ellipse", { cx: 378, cy: 384, rx: 20, ry: 11, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
    S(g, "circle", { cx: 398, cy: 372, r: 8, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
    L(396, 364, 392, 350); L(401, 364, 404, 350); L(366, 394, 366, 399); L(388, 394, 388, 399);
    // 工厂
    S(g, "path", { d: "M520 400 L520 352 L548 336 L548 352 L576 336 L576 352 L610 336 L610 400 Z", fill: "soft", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
    S(g, "rect", { x: 538, y: 292, width: 14, height: 56, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
    [[532, 366], [566, 366], [588, 376]].forEach(([x, y]) => S(g, "rect", { x, y, width: 14, height: 14, fill: "mainS", stroke: "ink", "stroke-width": 1.6 }));
    // 大气
    S(g, "rect", { x: ATM.x, y: ATM.y, width: ATM.w, height: ATM.h, rx: 16, fill: "mainS", stroke: "main", "stroke-width": 1.8 });
    T(g, 50, 116, "大气", { size: 22, fill: "main", weight: 600, halo: false });
  }

  return {
    id: "chem-carbon-cycle", subject: "化学", module: "碳和碳的氧化物", title: "自然界中的碳循环和氧循环",
    desc: "画大气、绿色植物、动物和人、化石燃料、海洋之间二氧化碳和氧气的去向，讲光合作用、呼吸、燃烧、海水吸收怎样使大气中 CO₂ 和 O₂ 保持相对稳定，以及 CO₂ 过多加剧温室效应、要低碳。可选侧重碳循环、氧循环或温室效应。",
    kps: ["自然界中的碳循环", "自然界中的氧循环", "光合作用与呼吸作用", "温室效应", "低碳生活"],
    params: [
      { key: "focus", label: "侧重", values: FOCUS, names: ["碳循环", "氧循环", "温室效应"] } ],
    presets: [
      { name: "碳循环", p: { focus: "carbon" } },
      { name: "氧循环", p: { focus: "oxygen" } },
      { name: "温室效应", p: { focus: "greenhouse" } } ],
    stepNames: ["大气中的气体", "光合作用", "呼吸和燃烧", "海水吸收", "保持稳定", "温室效应与低碳"],
    caption(P, s){
      const F = P.focus, ox = F === "oxygen", C = "CO<sub>2</sub>", O = "O<sub>2</sub>";
      switch (s){
        case 0: return `大气中有氧气和二氧化碳，按体积计 ${O} 约占 21%，${C} 约占 0.03%。` + (ox ? "看氧气怎样在自然界中循环。" : F === "greenhouse" ? `${C} 虽少，却影响着地球的气温。` : "看碳元素怎样在自然界中循环。");
        case 1: return ox ? `绿色植物的<b>光合作用</b>吸收 ${C}、放出 ${O}，是大气中氧气的主要来源。` : `绿色植物的<b>光合作用</b>吸收 ${C}、放出 ${O}，把碳固定在有机物里。`;
        case 2: return ox ? `动植物的<b>呼吸</b>和化石燃料的<b>燃烧</b>都要<b>消耗氧气</b>，同时放出 ${C}。` : `动植物的<b>呼吸</b>和化石燃料的<b>燃烧</b>消耗 ${O}，把碳以 ${C} 的形式放回大气。`;
        case 3: return ox ? `海水能溶解 ${C}；海洋里的藻类也进行光合作用，放出大量 ${O}。` : `海水也能吸收 ${C}，${C} 与水反应生成碳酸。`;
        case 4: return ox ? `氧气的消耗与产生大体平衡，大气中 ${O} 的含量保持<b>相对稳定</b>。` : `${C} 的吸收与放出大体平衡，大气中 ${C} 和 ${O} 的含量保持<b>相对稳定</b>。`;
        default: return F === "greenhouse" ? `${C} 能吸收地面放出的热量。排放过多使<b>温室效应增强</b>、全球变暖。对策：少用化石燃料、开发新能源、植树造林。`
          : `化石燃料大量燃烧、森林减少，使放出的 ${C} 多于吸收的，会<b>加剧温室效应</b>。要提倡“低碳”。`;
      }
    },
    draw(g, P, s, k){
      const F = P.focus, ox = F === "oxygen", A = i => vis(s, k, i);
      T(g, 24, 38, "自然界中的碳循环和氧循环", { size: 27, fill: "main", weight: 600, halo: false });
      scene(g);
      // 大气里的分子
      const a0 = A(0), a5 = A(5);
      const nCO2 = 2, extra = 4;
      CO2_POS.forEach((p, i) => { if (i < nCO2) co2(g, p[0], p[1], sub(a0, 0.1 + i * 0.1, 0.4 + i * 0.1));
        else { const t = sub(a5, 0.1 + (i - 2) * 0.1, 0.35 + (i - 2) * 0.1); if (t > 0) co2(g, p[0], p[1] - 10 * (1 - t), t, true); } });
      O2_POS.forEach((p, i) => o2(g, p[0], p[1], sub(a0, 0.2 + i * 0.06, 0.5 + i * 0.06)));
      T(g, 360, 114, a5 >= 1 || s > 5 ? "CO_{2} 增多" : "CO_{2} 约 0.03%", { size: 19, weight: 600, fill: a5 > 0.5 ? "key" : "ink", opacity: sub(a0, 0.3, 0.6), halo: false });
      T(g, 775, 114, "O_{2} 约 21%", { size: 19, weight: 600, opacity: sub(a0, 0.5, 0.8), halo: false });
      // 各过程的箭头
      const strong = gas => ox ? gas === "O2" : gas === "CO2";
      Object.values(FLOWS).forEach(f => {
        const a = A(f.step); if (a <= 0) return;
        const cur = s === f.step || (s === 5 && f.name === "化石燃料燃烧");
        f.arrows.forEach(([x, y0, y1, gas], j) => {
          if (f.name === "海水吸收" && gas === "O2" && !ox) return;
          const t = s === f.step ? ease(sub(a, j * 0.15, 0.5 + j * 0.15)) : 1; if (t <= 0) return;
          const st = strong(gas), col = gas === "CO2" ? "main" : "ok", big = s === 5 && gas === "CO2" && y0 > y1 && f.name !== "呼吸作用";
          const em = st || big;
          arrow(g, x, y0, x, lerp(y0, y1, t), big ? "key" : col, em ? (big ? 6 : 4.2) : 2.6, { head: em ? 15 : 12, opacity: em ? 1 : 0.6 });
          const right = j === 1, lx = right ? x + 11 : x - 11;
          T(g, lx, 216, gas === "CO2" ? "CO_{2}" : "O_{2}", { size: 19, anchor: right ? "start" : "end", fill: big ? "key" : col, weight: em ? 600 : 400, opacity: (em ? 1 : 0.7) * sub(t, 0.6, 1) });
        });
        T(g, f.cx, f.name === "海水吸收" ? 428 : 432, f.name, { size: 18, anchor: "middle", fill: cur ? "key" : "ink", weight: cur ? 600 : 400, opacity: s === f.step ? sub(a, 0.3, 0.6) : 1 });
      });
      // 烟
      if (A(2) > 0) [[548, 276, 7], [556, 262, 9], [566, 250, 11]].forEach(([x, y, r], i) => S(g, "circle", { cx: x + 14, cy: y, r, fill: "shade", opacity: 0.8 * sub(A(2), 0.2 + i * 0.1, 0.5 + i * 0.1) }));
      // 温度计（温室效应）
      if (F === "greenhouse" && a5 > 0){
        const gg = S(g, "g", { opacity: sub(a5, 0, 0.3) }), x = 690, lev = lerp(330, 236, ease(sub(a5, 0.3, 0.9)));
        S(gg, "rect", { x: x - 8, y: 220, width: 16, height: 150, rx: 8, fill: "bg", stroke: "ink", "stroke-width": 2.2 });
        S(gg, "rect", { x: x - 4, y: lev, width: 8, height: 372 - lev, fill: "key" });
        S(gg, "circle", { cx: x, cy: 378, r: 14, fill: "key", stroke: "ink", "stroke-width": 2.2 });
        for (let i = 0; i < 5; i++) S(gg, "line", { x1: x + 8, y1: 240 + i * 24, x2: x + 15, y2: 240 + i * 24, stroke: "ink", "stroke-width": 1.6 });
        T(gg, x, 204, "气温升高", { size: 18, anchor: "middle", fill: "key", weight: 600, halo: false });
      }

      /* 下方卡片：每一步的说明 */
      S(g, "rect", { x: CARD.x, y: CARD.y, width: CARD.w, height: CARD.h, rx: 12, fill: "soft" });
      const cardAt = (st, fn) => { const o = s === st ? sub(k, 0.2, 0.5) : s === st + 1 ? 1 - sub(k, 0, 0.2) : 0; if (o > 0) fn(S(g, "g", { opacity: o })); };
      cardAt(0, gg => {
        T(gg, 480, 512, "碳、氧两种元素在大气、生物、海洋之间不断循环", { size: 22, anchor: "middle", weight: 600, halo: false });
        arrow(gg, 250, 554, 296, 554, "main", 4, { head: 13 }); T(gg, 306, 561, "CO_{2} 的去向", { size: 19, halo: false });
        arrow(gg, 530, 554, 576, 554, "ok", 4, { head: 13 }); T(gg, 586, 561, "O_{2} 的去向", { size: 19, halo: false });
      });
      cardAt(1, gg => { T(gg, 56, 534, "光合作用", { size: 21, fill: "key", weight: 600, halo: false });
        eqDraw(gg, 540, 536, "二氧化碳 + 水 -光能/叶绿体-> 有机物 + 氧气", { size: 24, anchor: "middle", maxW: 700 }); });
      cardAt(2, gg => {
        T(gg, 56, 508, "呼吸作用", { size: 21, fill: "key", weight: 600, halo: false });
        eqDraw(gg, 236, 508, "有机物 + 氧气 --> 二氧化碳 + 水 + 能量", { size: 22, maxW: 680 });
        T(gg, 56, 562, "燃烧", { size: 21, fill: "key", weight: 600, halo: false });
        T(gg, 104, 562, "（以天然气为例）", { size: 17, fill: "aux", halo: false });
        eqDraw(gg, 236, 562, "CH_{4} + 2O_{2} =点燃= CO_{2} + 2H_{2}O", { size: 22, maxW: 680 }); });
      cardAt(3, gg => {
        T(gg, 56, ox ? 510 : 534, "海水吸收", { size: 21, fill: "key", weight: 600, halo: false });
        eqDraw(gg, 236, ox ? 510 : 534, "CO_{2} + H_{2}O == H_{2}CO_{3}", { size: 24, maxW: 680 });
        if (ox) T(gg, 56, 562, "海洋里的藻类进行光合作用，放出大量 O_{2}", { size: 20, halo: false }); });
      // 天平：吸收 vs 放出
      const a4 = A(4);
      if (a4 > 0){
        const bo = s === 4 ? sub(k, 0.2, 0.5) : ox && s === 5 ? 1 - sub(k, 0, 0.2) : 1;
        if (bo > 0){
          const gg = S(g, "g", { opacity: bo }), cx = 250, cy = 518, L = 150, tilt = ox ? 0 : rad(7) * ease(sub(a5, 0.2, 0.7));
          const l = [cx - L * Math.cos(tilt), cy - L * Math.sin(tilt)], r = [cx + L * Math.cos(tilt), cy + L * Math.sin(tilt)];
          S(gg, "path", { d: `M${cx} ${cy} L${cx - 22} 582 L${cx + 22} 582 Z`, fill: "shade", stroke: "ink", "stroke-width": 2 });
          S(gg, "line", { x1: l[0], y1: l[1], x2: r[0], y2: r[1], stroke: "ink", "stroke-width": 3.4, "stroke-linecap": "round" });
          [l, r].forEach(p => { S(gg, "line", { x1: p[0] - 24, y1: p[1] + 26, x2: p[0], y2: p[1], stroke: "ink", "stroke-width": 1.6 }); S(gg, "line", { x1: p[0] + 24, y1: p[1] + 26, x2: p[0], y2: p[1], stroke: "ink", "stroke-width": 1.6 });
            S(gg, "path", { d: `M${p[0] - 30} ${p[1] + 26} Q${p[0]} ${p[1] + 44} ${p[0] + 30} ${p[1] + 26} Z`, fill: "mainS", stroke: "ink", "stroke-width": 2 }); });
          const g1 = ox ? "消耗 O_{2}" : "吸收 CO_{2}", g2 = ox ? "产生 O_{2}" : "放出 CO_{2}";
          T(gg, l[0], l[1] - 10, ox ? g2 : g1, { size: 19, anchor: "middle", weight: 600, halo: false, fill: ox ? "ok" : "main" });
          T(gg, r[0], r[1] - 10, ox ? g1 : g2, { size: 19, anchor: "middle", weight: 600, halo: false, fill: s === 5 ? "key" : ox ? "ok" : "main" });
        }
      }
      cardAt(4, gg => {
        T(gg, 470, 512, ox ? "产生 O_{2} ≈ 消耗 O_{2}" : "吸收 CO_{2} ≈ 放出 CO_{2}", { size: 24, weight: 600, fill: "ok", halo: false });
        T(gg, 470, 556, ox ? "大气中氧气的含量保持相对稳定" : "大气中 CO_{2}、O_{2} 的含量保持相对稳定", { size: 20, halo: false });
      });
      if (a5 > 0){
        const gg = S(g, "g", { opacity: sub(a5, 0.3, 0.7) }), x0 = ox ? 56 : 470;
        T(gg, x0, 500, ox ? "CO_{2} 过多 → 温室效应增强" : "放出 CO_{2} > 吸收 CO_{2} → 温室效应增强", { size: ox ? 23 : 21, weight: 600, fill: "key", halo: false });
        T(gg, x0, 536, "低碳：少用化石燃料，开发太阳能、风能等新能源", { size: 19, halo: false });
        T(gg, x0, 568, "植树造林，节约用电，双面使用纸张", { size: 19, halo: false });
      }
    }
  };
  function rad(d){ return d * Math.PI / 180; }
})());
