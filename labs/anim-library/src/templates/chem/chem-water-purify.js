/* 水的净化：自来水厂净水过程 / 硬水和软水（两种展示共用步骤名） */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, uid, pulse } = JY;
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const MUD = "#8A6A3B", TINT = "#C29A3A", CARBON = "#2E2E2E", FLAME = "#FFA62B";

  /* ---------------- 公用小画法 ---------------- */
  function glassPath(g, d, o = {}){ return S(g, "path", { d, fill: o.fill || "none", stroke: "ink", "stroke-width": o.w || 2.6, "stroke-linejoin": "round", "stroke-linecap": "round", opacity: o.opacity }); }
  function clipBy(g, tag, a){ const id = uid("pc"), cp = S(S(g, "defs", {}), "clipPath", { id }); S(cp, tag, a); return `url(#${id})`; }
  function microbe(g, x, y, ang, sc = 1, op = 1){
    const gg = S(g, "g", { transform: `translate(${x} ${y}) rotate(${ang}) scale(${sc})`, opacity: op });
    S(gg, "rect", { x: -7, y: -3.2, width: 14, height: 6.4, rx: 3.2, fill: "okS", stroke: "ok", "stroke-width": 1.6 });
    S(gg, "path", { d: "M7 0 q4 -3 8 0", fill: "none", stroke: "ok", "stroke-width": 1.3 });
  }
  function odor(g, x, y, op){ if (op <= 0) return; S(g, "path", { d: `M${x} ${y} q-5 -5 0 -10 q5 -5 0 -10`, fill: "none", stroke: "alt", "stroke-width": 2, "stroke-linecap": "round", opacity: op }); }
  function mud(g, x, y, r, op = 1){ S(g, "circle", { cx: x, cy: y, r, fill: MUD, stroke: "ink", "stroke-width": 0.9, opacity: op }); }
  function flame(g, x, y, h, w, op = 1){ if (h < 1) return; S(g, "path", { d: `M${x} ${y} C${x + w * 0.75} ${y} ${x + w * 0.5} ${y - h * 0.5} ${x} ${y - h} C${x - w * 0.5} ${y - h * 0.5} ${x - w * 0.75} ${y} ${x} ${y} Z`, fill: FLAME, stroke: "ink", "stroke-width": 1.3, opacity: op }); }
  function lamp(g, cx, base, op = 1, on = 1){   // 酒精灯：灯身底在 base，火焰顶约在 base-86
    const gg = S(g, "g", { opacity: op });
    S(gg, "path", { d: `M${cx - 30} ${base} L${cx - 34} ${base - 22} Q${cx - 30} ${base - 42} ${cx - 10} ${base - 44} L${cx + 10} ${base - 44} Q${cx + 30} ${base - 42} ${cx + 34} ${base - 22} L${cx + 30} ${base} Z`, fill: "soft", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
    S(gg, "rect", { x: cx - 8, y: base - 54, width: 16, height: 10, fill: "aux", stroke: "ink", "stroke-width": 1.6 });
    S(gg, "line", { x1: cx, y1: base - 54, x2: cx, y2: base - 60, stroke: "ink", "stroke-width": 2.4 });
    if (on > 0) flame(gg, cx, base - 58, 28 * on, 13 * on);
  }
  function tripod(g, x0, x1, y, foot, op = 1){
    const gg = S(g, "g", { opacity: op });
    S(gg, "line", { x1: x0 - 14, y1: y, x2: x1 + 14, y2: y, stroke: "ink", "stroke-width": 3.2, "stroke-linecap": "round" });
    S(gg, "line", { x1: x0 - 2, y1: y, x2: x0 - 14, y2: foot, stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
    S(gg, "line", { x1: x1 + 2, y1: y, x2: x1 + 14, y2: foot, stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
  }
  function dropper(g, x, tipY, op){
    if (op <= 0) return; const gg = S(g, "g", { opacity: op });
    S(gg, "path", { d: `M${x - 3} ${tipY - 34} L${x - 3} ${tipY - 4} L${x} ${tipY} L${x + 3} ${tipY - 4} L${x + 3} ${tipY - 34}`, fill: "bg", stroke: "ink", "stroke-width": 1.8, "stroke-linejoin": "round" });
    S(gg, "rect", { x: x - 8, y: tipY - 58, width: 16, height: 26, rx: 7, fill: "key", stroke: "ink", "stroke-width": 1.8 });
  }

  /* ---------------- 自来水厂 ---------------- */
  const XC = [96, 262, 428, 594, 760], HW = 64, TT = 168, TB = 320, WL = 200, HOUSE = 890;
  const TNAME = ["天然水", "沉淀池", "过滤池", "活性炭吸附池", "清水池"], TDESC = ["含多种杂质", "絮凝、沉降", "除去不溶性杂质", "除去色素和异味", "投药消毒"];
  function tank(g, cx, op){ glassPath(g, `M${cx - HW} ${TT} L${cx - HW} ${TB} L${cx + HW} ${TB} L${cx + HW} ${TT}`, { w: 3, opacity: op }); }
  function pipe(g, x0, x1, y, t, op = 1){
    if (t <= 0) return; const xe = lerp(x0, x1, t);
    S(g, "rect", { x: x0, y: y - 6, width: x1 - x0, height: 12, fill: "bg", stroke: "ink", "stroke-width": 2, opacity: op });
    S(g, "rect", { x: x0 + 1, y: y - 4.5, width: Math.max(0, xe - x0 - 1), height: 9, fill: "liquid", opacity: op });
  }
  /* 第 i 号池里的水（层次：液体、浑浊、颗粒、微生物、异味） */
  function water(g, i, fill, o){
    const cx = XC[i], top = lerp(TB, o.top == null ? WL : o.top, fill); if (fill <= 0) return;
    S(g, "rect", { x: cx - HW + 1.5, y: top, width: 2 * HW - 3, height: TB - top - 1.5, fill: "liquid" });
    if (o.tint > 0) S(g, "rect", { x: cx - HW + 1.5, y: top, width: 2 * HW - 3, height: TB - top - 1.5, fill: TINT, opacity: 0.32 * o.tint });
    S(g, "line", { x1: cx - HW + 2, y1: top, x2: cx + HW - 2, y2: top, stroke: "main", "stroke-width": 1.8 });
  }
  function microbes(g, i, op, sc = 1, ymax = TB - 14){
    if (op <= 0) return; const cx = XC[i];
    for (let j = 0; j < 3; j++) microbe(g, cx - 40 + j * 38 + rnd(i * 7 + j) * 10, WL + 18 + rnd(i * 5 + j + 2) * (ymax - WL - 30), rnd(j + i) * 160 - 80, sc, op);
  }
  function odors(g, i, op){ const cx = XC[i]; odor(g, cx - 38, 196, op); odor(g, cx + 36, 194, op); }
  /* 天然水里的泥沙颗粒：位置、所属的絮团 */
  const PART = Array.from({ length: 22 }, (_, j) => ({ dx: rnd(j + 1) * 112 - 56, y: WL + 10 + rnd(j + 40) * 100, r: 2.4 + rnd(j + 80) * 1.8, c: j % 4, free: j % 7 === 0 }));
  const FLOC = [[-36, 236], [8, 262], [40, 228], [-10, 292]];

  function drawPurify(g0, P, s, k){
    T(g0, 24, 38, "自来水厂净水过程", { size: 27, fill: "main", weight: 600, halo: false });
    const g = S(g0, "g", { transform: "translate(0 30)" });           // 流程图整体下移，给下方比较卡片留位置
    const a = [0, 1, 2, 3, 4, 5, 6].map(i => vis(s, k, i));
    const fillT = i => ease(sub(a[i], 0, 0.35));
    // 池子与名称
    const show = [a[0], a[1], a[3], a[4], a[5]];
    XC.forEach((cx, i) => { if (show[i] <= 0) return; const op = sub(show[i], 0, 0.25);
      if (i === 2){ // 过滤池：砂层、砾石层
        S(g, "rect", { x: cx - HW + 1.5, y: 244, width: 2 * HW - 3, height: 40, fill: "obj", opacity: op });
        for (let j = 0; j < 26; j++) S(g, "circle", { cx: cx - HW + 7 + rnd(j + 200) * (2 * HW - 14), cy: 249 + rnd(j + 300) * 31, r: 1.3, fill: "ink", opacity: op * 0.6 });
        for (let j = 0; j < 11; j++) S(g, "circle", { cx: cx - HW + 9 + j * 11.2, cy: 302 + (j % 2) * 6, r: 6.5, fill: "shade", stroke: "ink", "stroke-width": 1, opacity: op });
      }
      if (i === 3){ // 活性炭层
        for (let j = 0; j < 30; j++) S(g, "rect", { x: cx - HW + 6 + (j % 10) * 11.6, y: 240 + Math.floor(j / 10) * 26 + rnd(j + 500) * 8, width: 9, height: 8, rx: 2, fill: CARBON, stroke: "ink", "stroke-width": 0.8, opacity: op, transform: `rotate(${rnd(j) * 50} ${cx - HW + 10 + (j % 10) * 11.6} ${244 + Math.floor(j / 10) * 26})` });
      }
      tank(g, cx, op);
      T(g, cx, 352, TNAME[i], { size: 19, anchor: "middle", weight: 600, opacity: op });
    });
    const descOp = [sub(a[0], 0.4, 1), sub(a[2], 0.6, 1), sub(a[3], 0.6, 1), sub(a[4], 0.6, 1), sub(a[5], 0.6, 1)];
    XC.forEach((cx, i) => { if (descOp[i] > 0) T(g, cx, 378, TDESC[i], { size: 16, anchor: "middle", fill: i === 4 ? "key" : "aux", opacity: descOp[i] }); });

    // 管道
    pipe(g, XC[0] + HW, XC[1] - HW, 214, ease(sub(a[1], 0, 0.2)));
    pipe(g, XC[1] + HW, XC[2] - HW, 214, ease(sub(a[3], 0, 0.2)));
    pipe(g, XC[2] + HW, XC[3] - HW, 308, ease(sub(a[4], 0, 0.2)));
    pipe(g, XC[3] + HW, XC[4] - HW, 214, ease(sub(a[5], 0, 0.2)));
    pipe(g, XC[4] + HW, HOUSE - 28, 300, ease(sub(a[5], 0.7, 0.85)));

    // 0 天然水
    if (a[0] > 0){ const op = sub(a[0], 0, 0.4);
      const gg = S(g, "g", { opacity: op });
      water(gg, 0, 1, { tint: 1 });
      PART.forEach(p => mud(gg, XC[0] + p.dx, p.y, p.r));
      microbes(gg, 0, 1); odors(gg, 0, 1);
    }
    // 1、2 沉淀池：加明矾 → 絮团 → 沉降
    if (a[1] > 0){
      const f = fillT(1), cx = XC[1];
      water(g, 1, f, { tint: 1 });
      const gather = ease(sub(a[1], 0.6, 1)), settle = ease(a[2]);
      PART.forEach((p, j) => {
        if (f < 1 && p.y < lerp(TB, WL, f)) return;
        if (p.free){ mud(g, cx + p.dx * 0.9, p.y, p.r * 0.8); return; }
        const fl = FLOC[p.c], tx = cx + fl[0] + (rnd(j + 9) - 0.5) * 14, ty = fl[1] + (rnd(j + 19) - 0.5) * 12;
        const by = TB - 8 - (rnd(j + 29)) * 7, bx = cx + fl[0] * 1.3 + (rnd(j + 39) - 0.5) * 22;
        let x = lerp(cx + p.dx, tx, gather), y = lerp(p.y, ty, gather);
        x = lerp(x, bx, settle); y = lerp(y, by, settle);
        mud(g, x, y, p.r);
      });
      if (f >= 1){ microbes(g, 1, 1); odors(g, 1, 1); }
      // 明矾
      const hop = sub(a[1], 0.25, 0.45);
      if (hop > 0){
        const gg = S(g, "g", { opacity: hop });
        S(gg, "path", { d: `M${cx - 26} 118 L${cx + 26} 118 L${cx + 6} 146 L${cx + 6} 156 L${cx - 6} 156 L${cx - 6} 146 Z`, fill: "soft", stroke: "ink", "stroke-width": 2, "stroke-linejoin": "round" });
        T(gg, cx, 106, "明矾（絮凝剂）", { size: 17, anchor: "middle", fill: "main", weight: 600 });
        const fall = sub(a[1], 0.4, 0.8);
        if (s === 1 && fall > 0 && fall < 1) for (let j = 0; j < 6; j++){ const t = (fall * 1.6 + j / 6) % 1; S(g, "rect", { x: cx - 4 + (j % 3 - 1) * 5, y: 158 + t * 44, width: 4, height: 4, fill: "bg", stroke: "ink", "stroke-width": 1 }); }
      }
      if (s === 2) T(g, cx + 12, 276, "沉降", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: sub(a[2], 0.3, 0.6) * (1 - sub(a[2], 0.85, 1)) });
    }
    // 3 过滤池
    if (a[3] > 0){
      const f = fillT(3), cx = XC[2];
      const top = lerp(244, WL, f);
      if (f > 0){ S(g, "rect", { x: cx - HW + 1.5, y: top, width: 2 * HW - 3, height: 244 - top, fill: "liquid" });
        S(g, "rect", { x: cx - HW + 1.5, y: top, width: 2 * HW - 3, height: 244 - top, fill: TINT, opacity: 0.32 });
        S(g, "line", { x1: cx - HW + 2, y1: top, x2: cx + HW - 2, y2: top, stroke: "main", "stroke-width": 1.8 }); }
      const trap = ease(sub(a[3], 0.35, 0.8));
      PART.filter(p => p.free).forEach((p, j) => mud(g, lerp(cx + p.dx * 0.8, cx - 40 + j * 26, trap), lerp(WL + 12 + j * 7, 241, trap), p.r * 0.8, f));
      for (let j = 0; j < 5; j++) mud(g, cx - 52 + j * 25 + 9, 241, 2, trap);
      if (f >= 1){ odors(g, 2, 1); microbes(g, 2, 1, 1, 236); }
      const dn = sub(a[3], 0.4, 0.9);
      if (s === 3 && dn > 0 && dn < 1) [cx - 30, cx, cx + 30].forEach((x, j) => { const t = (dn * 2 + j / 3) % 1; arrow(g, x, 214 + t * 70, x, 230 + t * 70, "main", 2.4, { head: 8, opacity: 0.8 }); });
    }
    // 4 活性炭吸附池
    if (a[4] > 0){
      const f = fillT(4), cx = XC[3];
      water(g, 3, f, { tint: 0 });
      // 活性炭颗粒（画在水上面，表示炭层浸在水里）
      for (let j = 0; j < 30; j++){ const x = cx - HW + 6 + (j % 10) * 11.6, y = 240 + Math.floor(j / 10) * 26 + rnd(j + 500) * 8;
        if (y > lerp(TB, WL, f)) S(g, "rect", { x, y, width: 9, height: 8, rx: 2, fill: CARBON, stroke: "ink", "stroke-width": 0.8, transform: `rotate(${rnd(j) * 50} ${x + 4} ${y + 4})` }); }
      if (f >= 1) microbes(g, 3, 1, 1, 230);
      // 色素、异味被吸走
      const ab = sub(a[4], 0.4, 0.9);
      if (ab > 0 && ab < 1 && s === 4){ S(g, "rect", { x: cx - HW + 1.5, y: WL, width: 2 * HW - 3, height: 40, fill: TINT, opacity: 0.32 * (1 - ab) }); odors(g, 3, 1 - ab); }
      if (s === 4 && ab > 0) pulse(g, [cx, 270], ab, "key", 20);
    }
    // 5 清水池：投药消毒 → 用户
    if (a[5] > 0){
      const f = fillT(5), cx = XC[4];
      water(g, 4, f, { tint: 0 });
      const kill = ease(sub(a[5], 0.45, 0.75));
      if (f >= 1 && kill < 1) microbes(g, 4, 1 - kill, 1 - 0.4 * kill);
      if (f >= 1 && kill > 0 && kill < 1) for (let j = 0; j < 3; j++){ const x = cx - 40 + j * 38 + rnd(28 + j) * 10, y = WL + 18 + rnd(20 + j + 2) * 76;
        S(g, "path", { d: `M${x - 7} ${y - 7} L${x + 7} ${y + 7} M${x + 7} ${y - 7} L${x - 7} ${y + 7}`, stroke: "key", "stroke-width": 2.4, opacity: Math.sin(Math.PI * kill) }); }
      const bo = sub(a[5], 0.25, 0.4);
      if (bo > 0){ const gg = S(g, "g", { opacity: bo });
        S(gg, "path", { d: `M${cx - 14} 152 L${cx - 14} 128 Q${cx - 14} 120 ${cx - 6} 118 L${cx - 6} 110 L${cx + 6} 110 L${cx + 6} 118 Q${cx + 14} 120 ${cx + 14} 128 L${cx + 14} 152 Z`, fill: "keyS", stroke: "ink", "stroke-width": 2, "stroke-linejoin": "round" });
        T(gg, cx, 98, "消毒剂", { size: 17, anchor: "middle", fill: "key", weight: 600 });
        const dr = sub(a[5], 0.35, 0.65); if (s === 5 && dr > 0 && dr < 1) for (let j = 0; j < 3; j++){ const t = (dr * 2 + j / 3) % 1; S(g, "circle", { cx: cx, cy: 158 + t * 40, r: 3, fill: "key" }); } }
      // 用户
      const ho = sub(a[5], 0.75, 1);
      if (ho > 0){ const gg = S(g, "g", { opacity: ho });
        S(gg, "path", { d: `M${HOUSE - 30} 320 L${HOUSE - 30} 266 L${HOUSE} 238 L${HOUSE + 30} 266 L${HOUSE + 30} 320 Z`, fill: "soft", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
        S(gg, "rect", { x: HOUSE - 9, y: 290, width: 18, height: 30, fill: "bg", stroke: "ink", "stroke-width": 2 });
        T(gg, HOUSE, 352, "用户", { size: 19, anchor: "middle", weight: 600 });
        T(gg, HOUSE, 378, "自来水", { size: 16, anchor: "middle", fill: "main" }); }
    }
    // 图例
    const lo = sub(a[0], 0.5, 1);
    if (lo > 0){ const gg = S(g, "g", { opacity: lo }), y = 420; let x = 170;
      mud(gg, x, y - 5, 4); x += 12; x += T(gg, x, y, "泥沙等不溶性杂质", { size: 16, fill: "aux", halo: false }).getComputedTextLength() + 30;
      S(gg, "rect", { x, y: y - 13, width: 16, height: 14, fill: TINT, opacity: 0.55, stroke: "ink", "stroke-width": 1 }); x += 22; x += T(gg, x, y, "色素", { size: 16, fill: "aux", halo: false }).getComputedTextLength() + 30;
      odor(gg, x + 4, y + 3, 1); x += 14; x += T(gg, x, y, "异味", { size: 16, fill: "aux", halo: false }).getComputedTextLength() + 30;
      microbe(gg, x + 6, y - 5, 0); x += 26; T(gg, x, y, "细菌等微生物", { size: 16, fill: "aux", halo: false });
    }
    // 6 比较
    if (a[6] > 0){
      const gg = S(g0, "g", { opacity: sub(a[6], 0, 0.3), transform: "translate(0 26)" });
      S(gg, "rect", { x: 40, y: 440, width: 880, height: 114, rx: 10, fill: "soft" });
      T(gg, 64, 476, "净化程度：", { size: 21, weight: 600, halo: false });
      const names = ["沉淀", "过滤", "吸附", "蒸馏"]; let x = 188;
      names.forEach((n, j) => { const o = sub(a[6], 0.1 + j * 0.12, 0.25 + j * 0.12), w = 70;
        S(gg, "rect", { x, y: 452, width: w, height: 34, rx: 6, fill: j === 3 ? "keyS" : "mainS", stroke: j === 3 ? "key" : "main", "stroke-width": 1.8, opacity: o });
        T(gg, x + w / 2, 476, n, { size: 21, anchor: "middle", weight: 600, fill: j === 3 ? "key" : "main", halo: false, opacity: o });
        if (j < 3) T(gg, x + w + 17, 477, "<", { size: 24, anchor: "middle", weight: 600, halo: false, opacity: o }); x += w + 34; });
      T(gg, x + 4, 476, "（由低到高）", { size: 18, fill: "aux", halo: false, opacity: sub(a[6], 0.55, 0.7) });
      T(gg, 64, 512, "投药消毒杀死细菌等微生物，发生的是化学变化。", { size: 20, halo: false, opacity: sub(a[6], 0.6, 0.8) });
      T(gg, 64, 543, "自来水中仍含有可溶性杂质，属于混合物。", { size: 20, fill: "key", weight: 600, halo: false, opacity: sub(a[6], 0.8, 1) });
    }
  }

  /* ---------------- 硬水和软水 ---------------- */
  const TX = [80, 186, 292], TTOP = 140, TBOT = 330, TR = 19, LV0 = 248, LV1 = 230;
  const tubeD = x => `M${x - TR} ${TTOP} L${x - TR} ${TBOT - TR} A${TR} ${TR} 0 0 0 ${x + TR} ${TBOT - TR} L${x + TR} ${TTOP}`;
  function tubeWith(g, x, lv, o){
    const gg = S(g, "g", { opacity: o.op, transform: o.rot ? `rotate(${o.rot} ${x} ${TBOT})` : null });
    const cp = clipBy(gg, "path", { d: tubeD(x) + " Z" });
    const inner = S(gg, "g", { "clip-path": cp });
    S(inner, "rect", { x: x - TR, y: lv, width: 2 * TR, height: TBOT - lv + 2, fill: "liquid" });
    if (o.soap > 0) S(inner, "rect", { x: x - TR, y: lv, width: 2 * TR, height: TBOT - lv + 2, fill: "bg", opacity: 0.35 * o.soap });
    if (o.foam > 0){ const n = o.many ? 26 : 5, h = o.many ? 72 : 12;
      for (let j = 0; j < n; j++){ const t = j / n, bx = x - TR + 5 + rnd(j + (o.many ? 60 : 90)) * (2 * TR - 10), by = lv - 4 - rnd(j + 33) * h * o.foam;
        S(inner, "circle", { cx: bx, cy: by, r: 3.5 + rnd(j + 7) * 3.5, fill: "bg", stroke: "ink", "stroke-width": 1.1, opacity: Math.min(1, o.foam * 2) }); } }
    if (o.scum > 0) for (let j = 0; j < 9; j++){ const bx = x - TR + 6 + rnd(j + 120) * (2 * TR - 12), by = lv + 3 + (j < 5 ? rnd(j + 140) * 5 : 10 + rnd(j + 150) * 60);
      S(inner, "path", { d: `M${bx - 4} ${by} l3 -3 l4 1 l2 3 l-3 3 l-5 -1 Z`, fill: "shade", stroke: "ink", "stroke-width": 1, opacity: o.scum }); }
    S(gg, "line", { x1: x - TR, y1: lv, x2: x + TR, y2: lv, stroke: "main", "stroke-width": 1.6 });
    glassPath(gg, tubeD(x)); S(gg, "line", { x1: x - TR - 4, y1: TTOP, x2: x + TR + 4, y2: TTOP, stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
  }
  function drawHard(g, P, s, k){
    T(g, 24, 38, "硬水和软水", { size: 27, fill: "main", weight: 600, halo: false });
    const a = [0, 1, 2, 3, 4, 5, 6].map(i => vis(s, k, i));
    // 两支试管
    const o0 = sub(a[0], 0, 0.4), soapF = ease(sub(a[1], 0.3, 0.9)), shake = s === 2 ? Math.sin(sub(k, 0, 0.45) * Math.PI * 6) * 9 * (1 - sub(k, 0, 0.45)) : 0;
    const foam = ease(sub(a[2], 0.4, 0.9)), lv = lerp(LV0, LV1, soapF);
    tubeWith(g, TX[0], lv, { op: o0, soap: soapF, foam, many: false, scum: foam, rot: shake });
    tubeWith(g, TX[1], lv, { op: o0, soap: soapF, foam, many: true, scum: 0, rot: -shake });
    T(g, TX[0], 362, "硬水", { size: 20, anchor: "middle", weight: 600, fill: "key", opacity: o0 });
    T(g, TX[1], 362, "软水", { size: 20, anchor: "middle", weight: 600, fill: "ok", opacity: o0 });
    if (a[1] > 0){ const op = sub(a[1], 0, 0.3) * (1 - sub(a[2], 0, 0.15)), dr = sub(a[1], 0.3, 0.9);
      [TX[0], TX[1]].forEach(x => { dropper(g, x, 126, op);
        if (s === 1 && dr > 0 && dr < 1) for (let j = 0; j < 2; j++){ const t = (dr * 3 + j / 2) % 1; S(g, "circle", { cx: x, cy: 130 + t * (lv - 132), r: 3, fill: "bg", stroke: "ink", "stroke-width": 1.2 }); } });
      T(g, (TX[0] + TX[1]) / 2, 96, "肥皂水", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: op }); }
    if (a[2] > 0){ const o = sub(a[2], 0.6, 1);
      T(g, TX[0], 392, "泡沫少", { size: 17, anchor: "middle", opacity: o }); T(g, TX[0], 416, "浮渣多", { size: 17, anchor: "middle", opacity: o });
      T(g, TX[1], 392, "泡沫多", { size: 17, anchor: "middle", opacity: o }); T(g, TX[1], 416, "浮渣少", { size: 17, anchor: "middle", opacity: o });
      if (s === 2) T(g, (TX[0] + TX[1]) / 2, 96, "振荡", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(k, 0, 0.1) * (1 - sub(k, 0.5, 0.65)) }); }

    // 煮沸
    const BX0 = 392, BX1 = 512, BCX = 452, BT = 196, BB = 300;
    if (a[3] > 0){
      const op = sub(a[3], 0, 0.25), heat = sub(a[3], 0.2, 0.4), boil = sub(a[3], 0.3, 1), sc = ease(sub(a[3], 0.45, 0.95));
      const gg = S(g, "g", { opacity: op });
      tripod(gg, BX0, BX1, BB + 4, 400); lamp(gg, BCX, 400, 1, heat);
      const cp = clipBy(gg, "rect", { x: BX0, y: BT, width: BX1 - BX0, height: BB - BT });
      const inner = S(gg, "g", { "clip-path": cp });
      S(inner, "rect", { x: BX0, y: 222, width: BX1 - BX0, height: BB - 222, fill: "liquid" });
      if (boil > 0 && s === 3 || s > 3) for (let j = 0; j < 12; j++){ const t = ((s === 3 ? k : 1) * 2.2 + rnd(j + 70)) % 1;
        S(inner, "circle", { cx: BX0 + 12 + rnd(j + 80) * (BX1 - BX0 - 24), cy: BB - 18 - t * 66, r: 2.5 + rnd(j) * 2, fill: "bg", stroke: "ink", "stroke-width": 1, opacity: Math.min(1, boil * 3) }); }
      for (let j = 0; j < 16; j++){ const x = BX0 + 6 + j * 7, h = (3 + rnd(j + 400) * 5) * sc;
        if (h > 0.3) S(inner, "path", { d: `M${x - 4} ${BB} L${x - 2} ${BB - h} L${x + 3} ${BB - h - 1} L${x + 5} ${BB} Z`, fill: "bg", stroke: "ink", "stroke-width": 1 }); }
      S(gg, "line", { x1: BX0, y1: 222, x2: BX1, y2: 222, stroke: "main", "stroke-width": 1.6 });
      glassPath(gg, `M${BX0 - 6} ${BT - 4} L${BX0} ${BT + 4} L${BX0} ${BB} L${BX1} ${BB} L${BX1} ${BT + 4} L${BX1 + 6} ${BT - 4}`);
      if (boil > 0) [BCX - 32, BCX, BCX + 32].forEach((x, j) => odor(gg, x, 186 - j % 2 * 4, Math.min(1, boil * 2) * 0.9));
      T(gg, BX0 - 10, 264, "硬水", { size: 17, anchor: "end", fill: "main" });
      if (sc > 0.3){ S(gg, "line", { x1: BX1 - 14, y1: BB - 5, x2: BX1 + 22, y2: 274, stroke: "ink", "stroke-width": 1.4, opacity: sub(a[3], 0.7, 1) });
        T(gg, BX1 + 24, 272, "水垢", { size: 17, fill: "key", weight: 600, opacity: sub(a[3], 0.7, 1) }); }
      T(gg, BCX, 430, "生活中：煮沸", { size: 19, anchor: "middle", weight: 600 });
    }
    // 蒸馏
    const FX = 660, FY = 252, FR = 44, CX2 = 842;
    if (a[4] > 0){
      const op = sub(a[4], 0, 0.25), heat = sub(a[4], 0.2, 0.35), dist = ease(sub(a[4], 0.35, 1));
      const gg = S(g, "g", { opacity: op });
      tripod(gg, FX - 42, FX + 42, FY + FR + 4, 400); lamp(gg, FX, 400, 1, heat);
      // 烧瓶
      const fd = `M${FX - 9} 166 L${FX - 9} ${FY - FR + 4} A${FR} ${FR} 0 1 0 ${FX + 9} ${FY - FR + 4} L${FX + 9} 166`;
      const cp = clipBy(gg, "circle", { cx: FX, cy: FY, r: FR });
      S(S(gg, "g", { "clip-path": cp }), "rect", { x: FX - FR, y: FY + 6 + 10 * dist, width: 2 * FR, height: FR, fill: "liquid" });
      for (let j = 0; j < 4; j++) S(gg, "path", { d: `M${FX - 18 + j * 11} ${FY + FR - 4} l3 -6 l5 1 l1 5 Z`, fill: "bg", stroke: "ink", "stroke-width": 1.1 });
      glassPath(gg, fd);
      S(gg, "rect", { x: FX - 12, y: 152, width: 24, height: 18, rx: 2, fill: "aux", stroke: "ink", "stroke-width": 1.8 });
      // 冷水烧杯与试管
      S(gg, "rect", { x: 780, y: 318, width: 128, height: 82, fill: "liquid" });
      glassPath(gg, `M774 296 L780 302 L780 400 L908 400 L908 302 L914 296`);
      T(gg, 880, 388, "冷水", { size: 16, anchor: "middle", fill: "main" });
      const tcp = clipBy(gg, "path", { d: `M${CX2 - 14} 236 L${CX2 - 14} 374 A14 14 0 0 0 ${CX2 + 14} 374 L${CX2 + 14} 236 Z` });
      const dl = lerp(388, 350, dist);
      const tin = S(gg, "g", { "clip-path": tcp });
      S(tin, "rect", { x: CX2 - 14, y: 236, width: 28, height: 164, fill: "bg" });
      S(tin, "rect", { x: CX2 - 14, y: dl, width: 28, height: 400 - dl, fill: "liquid" });
      if (dist > 0.05) S(gg, "line", { x1: CX2 - 14, y1: dl, x2: CX2 + 14, y2: dl, stroke: "main", "stroke-width": 1.6 });
      glassPath(gg, `M${CX2 - 14} 236 L${CX2 - 14} 374 A14 14 0 0 0 ${CX2 + 14} 374 L${CX2 + 14} 236`);
      // 导管（中空）
      const pd = `M${FX} 152 L${FX} 128 L${CX2 - 4} 168 L${CX2 - 4} 300`;
      S(gg, "path", { d: pd, fill: "none", stroke: "ink", "stroke-width": 7.5, "stroke-linejoin": "round" });
      S(gg, "path", { d: pd, fill: "none", stroke: "bg", "stroke-width": 3.5, "stroke-linejoin": "round" });
      if (s === 4 && dist > 0 && dist < 1){ const L1 = 24, L2 = Math.hypot(CX2 - 4 - FX, 40), L3 = 132, Ls = L1 + L2 + L3;
        for (let j = 0; j < 5; j++){ let d = ((k * 2 + j / 5) % 1) * Ls, p;
          if (d < L1) p = [FX, 152 - d]; else if (d < L1 + L2){ const t = (d - L1) / L2; p = [lerp(FX, CX2 - 4, t), lerp(128, 168, t)]; } else p = [CX2 - 4, 168 + (d - L1 - L2)];
          S(gg, "circle", { cx: p[0], cy: p[1], r: 1.8, fill: "main" }); } }
      S(gg, "line", { x1: FX + 14, y1: FY + FR - 6, x2: 722, y2: 326, stroke: "ink", "stroke-width": 1.4 });
      T(gg, 722, 342, "碎瓷片", { size: 16, fill: "aux" });
      T(gg, 750, 430, "实验室：蒸馏", { size: 19, anchor: "middle", weight: 600 });
    }
    // 检验蒸馏水
    if (a[5] > 0){
      const o = sub(a[5], 0, 0.3), dr = sub(a[5], 0.25, 0.6), fo = ease(sub(a[5], 0.55, 0.95));
      tubeWith(g, TX[2], lerp(LV0, LV1, dr), { op: o, soap: dr, foam: fo, many: true, scum: 0 });
      dropper(g, TX[2], 126, o * (1 - sub(a[5], 0.6, 0.75)));
      if (s === 5 && dr > 0 && dr < 1) for (let j = 0; j < 2; j++){ const t = (dr * 3 + j / 2) % 1; S(g, "circle", { cx: TX[2], cy: 130 + t * 100, r: 3, fill: "bg", stroke: "ink", "stroke-width": 1.2 }); }
      T(g, TX[2], 362, "蒸馏水", { size: 20, anchor: "middle", weight: 600, fill: "main", opacity: o });
      T(g, TX[2], 392, "泡沫多", { size: 17, anchor: "middle", opacity: sub(a[5], 0.75, 1) });
      T(g, TX[2], 416, "是软水", { size: 17, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a[5], 0.8, 1) });
    }
    // 归纳
    if (a[6] > 0){
      const gg = S(g, "g", { opacity: sub(a[6], 0, 0.3) });
      S(gg, "rect", { x: 40, y: 452, width: 880, height: 130, rx: 10, fill: "soft" });
      T(gg, 64, 488, "硬水：含有较多可溶性钙、镁化合物的水；软水：不含或含较少。", { size: 20, halo: false, opacity: sub(a[6], 0.1, 0.4) });
      T(gg, 64, 526, "区分：加肥皂水，泡沫多、浮渣少的是软水，反之是硬水。", { size: 20, halo: false, opacity: sub(a[6], 0.35, 0.65) });
      T(gg, 64, 564, "降低水的硬度：生活中煮沸，实验室蒸馏。", { size: 20, fill: "key", weight: 600, halo: false, opacity: sub(a[6], 0.6, 0.9) });
    }
  }

  return {
    id: "chem-water-purify", subject: "化学", module: "自然界的水", title: "水的净化",
    desc: "两种展示：自来水厂净水过程（絮凝沉降→过滤→活性炭吸附→投药消毒，比较净化程度）；硬水和软水（肥皂水区分，煮沸和蒸馏降低硬度）。参数 show 选择展示内容。",
    kps: ["自来水厂净水过程", "沉淀、过滤、吸附、蒸馏", "明矾的作用、活性炭的吸附性", "硬水和软水的区分", "降低水的硬度的方法"],
    params: [ { key: "show", label: "展示", values: ["purify", "hard"], names: ["自来水厂净水过程", "硬水和软水"] } ],
    presets: [
      { name: "自来水厂净水过程", p: { show: "purify" } },
      { name: "硬水和软水", p: { show: "hard" } },
      { name: "净化方法的比较", p: { show: "purify" } },
      { name: "用肥皂水区分硬水和软水", p: { show: "hard" } } ],
    stepNames: ["认识水样", "加入试剂", "观察现象", "除去杂质", "深度净化", "得到净水", "归纳比较"],
    dur: [1500, 2000, 1800, 2000, 2000, 2200, 1800],
    caption(P, s){
      if (P.show === "hard") return [
        `左边是硬水，右边是软水，看上去都澄清透明。<b>硬水含有较多可溶性钙、镁化合物</b>，软水不含或含较少。`,
        `取等量的两种水，分别滴入等量的<b>肥皂水</b>。`,
        `振荡后：软水中<b>泡沫多、浮渣少</b>；硬水中<b>泡沫少、浮渣多</b>。用肥皂水可以区分硬水和软水。`,
        `生活中常用<b>煮沸</b>降低水的硬度：加热时部分可溶性钙、镁化合物变成沉淀，就是壶底的<b>水垢</b>。`,
        `实验室用<b>蒸馏</b>：水受热变成水蒸气，经导管进入冷水中的试管，冷凝成蒸馏水。碎瓷片可防止暴沸。`,
        `向蒸馏水中滴入肥皂水，振荡后<b>泡沫多</b>，说明蒸馏水是<b>软水</b>。`,
        `用<b>肥皂水</b>区分硬水和软水；生活中用<b>煮沸</b>、实验室用<b>蒸馏</b>降低水的硬度。` ][s];
      return [
        `天然水中含有泥沙等不溶性杂质，还有色素、异味、细菌等微生物和可溶性杂质。`,
        `水进入沉淀池，加入絮凝剂<b>明矾</b>。明矾溶于水后生成胶状物，把悬浮的细小杂质吸附在一起。`,
        `杂质聚集变大后<b>沉降</b>到池底，上层的水变清了一些，但还有色素、异味和细菌。`,
        `过滤池里的砂层、砾石层把剩下的固体颗粒挡住，<b>过滤</b>除去不溶性杂质。`,
        `活性炭疏松多孔，能<b>吸附</b>水中的<b>色素和异味</b>，水变得无色无味。`,
        `清水池中<b>投药消毒</b>，杀死细菌等微生物，这一步发生的是<b>化学变化</b>。自来水再送到用户。`,
        `净化程度：沉淀 &lt; 过滤 &lt; 吸附 &lt; 蒸馏。自来水中仍含有可溶性杂质，属于<b>混合物</b>。` ][s];
    },
    draw(g, P, s, k){ if (P.show === "hard") drawHard(g, P, s, k); else drawPurify(g, P, s, k); }
  };
})());
