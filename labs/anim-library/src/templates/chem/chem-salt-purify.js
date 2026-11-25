/* 粗盐中难溶性杂质的去除：溶解 → 过滤 → 蒸发 → 称量算产率 → 玻璃棒的作用 → 误差分析 */
JY.register((() => {
  const { S, T, fracT, ease, clamp, lerp, vis, sub, arrow, uid, num } = JY;
  // 物质本身的颜色：泥水、泥沙、火焰（都带 ink 描边或画在 ink 轮廓的容器里）
  const C = { mud: "#B08A55", sand: "#8A6A44", flame: "#F5A623", flameIn: "#FFE08A" };
  const f1 = x => x.toFixed(1);
  const rnd = i => { const v = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return v - Math.floor(v); };
  function build(P){ const y = P.pure / P.crude * 100; return { y, ys: num(y, 1) + "%" }; }

  /* ---------- 仪器 ---------- */
  function beaker(g, x0, top, w, h, o = {}){
    const x1 = x0 + w, b = top + h, gg = S(g, "g", { opacity: o.opacity });
    if (o.level != null){ S(gg, "rect", { x: x0 + 2, y: o.level, width: w - 4, height: b - o.level - 2, rx: 6, fill: "liquid" });
      if (o.mud > 0) S(gg, "rect", { x: x0 + 2, y: o.level, width: w - 4, height: b - o.level - 2, rx: 6, fill: C.mud, opacity: o.mud }); }
    if (o.sand > 0) for (let i = 0; i < 16; i++) S(gg, "circle", { cx: x0 + 8 + rnd(i) * (w - 16), cy: b - 5 - rnd(i + 40) * 6, r: 2.4, fill: C.sand, stroke: "ink", "stroke-width": 0.6, opacity: o.sand });
    S(gg, "path", { d: `M${x0 - 7} ${top - 5} Q${x0} ${top - 3} ${x0} ${top + 5} L${x0} ${b - 9} Q${x0} ${b} ${x0 + 9} ${b} L${x1 - 9} ${b} Q${x1} ${b} ${x1} ${b - 9} L${x1} ${top + 5}`,
      fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round", "stroke-linecap": "round" });
    return gg;
  }
  function rod(g, p, q, hot, o = {}){
    S(g, "line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: hot ? "key" : "ink", "stroke-width": hot ? 5 : 3.6, "stroke-linecap": "round", opacity: o.opacity });
    if (!hot) S(g, "line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: "bg", "stroke-width": 1.2, "stroke-linecap": "round", opacity: o.opacity });
  }
  function stand(g, x0, x1, rodX, top, o = {}){
    const gg = S(g, "g", { opacity: o.opacity });
    S(gg, "rect", { x: x0, y: 386, width: x1 - x0, height: 10, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 2 });
    S(gg, "rect", { x: rodX - 3, y: top, width: 6, height: 386 - top, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
    return gg;
  }
  function flame(g, x, yb, h, o = 1){
    if (h <= 1 || o <= 0) return; const w = h * 0.32;
    S(g, "path", { d: `M${x} ${yb - h} C${x + w * 0.5} ${yb - h * 0.6} ${x + w * 1.1} ${yb - h * 0.35} ${x + w * 0.8} ${yb - h * 0.1} Q${x} ${yb + h * 0.08} ${x - w * 0.8} ${yb - h * 0.1} C${x - w * 1.1} ${yb - h * 0.35} ${x - w * 0.5} ${yb - h * 0.6} ${x} ${yb - h}Z`, fill: C.flame, stroke: "key", "stroke-width": 1.4, opacity: o });
    const h2 = h * 0.5, w2 = w * 0.5;
    S(g, "path", { d: `M${x} ${yb - h2} C${x + w2} ${yb - h2 * 0.5} ${x + w2} ${yb - h2 * 0.1} ${x} ${yb - h2 * 0.02} C${x - w2} ${yb - h2 * 0.1} ${x - w2} ${yb - h2 * 0.5} ${x} ${yb - h2}Z`, fill: C.flameIn, opacity: o });
  }

  /* ① 溶解（中心 x=165） */
  function dissolve(g, P, t, hot){
    const x0 = 105, top = 232, w = 120, h = 140, salt = sub(t, 0.15, 0.55), stir = sub(t, 0.45, 1);
    const go = clamp(t * 4, 0, 1), gg = S(g, "g", { opacity: go });
    const hs = 12 + P.crude * 2.2;                                     // 粗盐堆的大小随质量变
    if (salt < 1) S(gg, "path", { d: `M${165 - hs} 172 Q165 ${172 - hs * 1.3} ${165 + hs} 172 Z`, fill: "obj", stroke: "ink", "stroke-width": 1.4, opacity: 1 - salt });
    S(gg, "line", { x1: 165 - hs - 10, y1: 173, x2: 165 + hs + 10, y2: 173, stroke: "aux", "stroke-width": 2, opacity: 1 - salt });
    if (salt > 0 && salt < 1) for (let i = 0; i < 10; i++){ const f = clamp(salt * 1.6 - rnd(i) * 0.6, 0, 1); if (f > 0 && f < 1) S(gg, "rect", { x: 150 + rnd(i + 9) * 30, y: lerp(176, 286, f), width: 5, height: 5, fill: "obj", stroke: "ink", "stroke-width": 0.8 }); }
    T(gg, 165, 140, "粗盐 " + f1(P.crude) + " g", { size: 19, anchor: "middle", weight: 600, halo: false });
    beaker(gg, x0, top, w, h, { level: 282, mud: 0.5 * ease(salt), sand: ease(sub(t, 0.5, 1)) });
    if (stir > 0 || t >= 1){ const ph = Math.sin(stir * Math.PI * 4) * 22;
      rod(gg, [180 + ph * 0.3, 196], [165 + ph, 362], hot); }
  }
  /* ② 过滤（漏斗中心 x=480） */
  function filter(g, P, t, hot){
    const go = clamp(t * 3, 0, 1), gg = S(g, "g", { opacity: go }), pour = sub(t, 0.35, 1);
    stand(gg, 372, 600, 392, 118);
    S(gg, "line", { x1: 392, y1: 214, x2: 436, y2: 214, stroke: "ink", "stroke-width": 3 });
    S(gg, "ellipse", { cx: 480, cy: 214, rx: 44, ry: 6, fill: "none", stroke: "ink", "stroke-width": 2.4 });
    // 接滤液的烧杯：漏斗下端紧靠烧杯内壁
    beaker(gg, 474, 300, 104, 86, { level: lerp(382, 352, ease(pour)) });
    // 漏斗、滤纸
    const L = y => 428 + (y - 196) * (46 / 72), R = y => 532 - (y - 196) * (46 / 72);
    S(gg, "path", { d: `M${L(204) + 3} 204 L${L(262) + 2} 262 L${R(262) - 2} 262 L${R(204) - 3} 204 Z`, fill: "soft", stroke: "aux", "stroke-width": 1.4 });
    if (pour > 0){ const lv = 226; S(gg, "path", { d: `M${L(lv) + 4} ${lv} L${L(258) + 4} 258 L${R(258) - 4} 258 L${R(lv) - 4} ${lv} Z`, fill: C.mud, opacity: 0.55 * ease(sub(pour, 0, 0.3)) });
      for (let i = 0; i < 9; i++) S(gg, "circle", { cx: 470 + rnd(i) * 20, cy: 256 - rnd(i + 5) * 6, r: 2.4, fill: C.sand, stroke: "ink", "stroke-width": 0.6, opacity: sub(pour, 0.3, 0.8) }); }
    S(gg, "path", { d: `M428 196 L474 268 L476 268 L476 338 L484 346 L484 268 L486 268 L532 196`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    if (pour > 0) S(gg, "line", { x1: 480, y1: 346, x2: 480, y2: lerp(346, 352, 1), stroke: "liquid", "stroke-width": 3, opacity: sub(pour, 0.2, 0.4) });
    // 倾倒的烧杯与玻璃棒（玻璃棒下端靠在三层滤纸一边）
    const rodTop = [535, 110], rodBot = [453, 232];
    if (pour > 0){
      const pg = S(gg, "g", { opacity: ease(sub(pour, 0, 0.25)), transform: `translate(507 156) rotate(-110)` });
      S(pg, "path", { d: "M0 0 L43 0 L20 64 L0 64 Z", fill: C.mud, opacity: 0.6 });
      S(pg, "path", { d: "M-5 -4 Q0 -2 0 4 L0 58 Q0 64 6 64 L44 64 Q50 64 50 58 L50 0", fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
      const st = sub(pour, 0.2, 0.5);
      if (st > 0) S(gg, "line", { x1: 503, y1: 160, x2: lerp(503, 459, st), y2: lerp(160, 226, st), stroke: C.mud, "stroke-width": 3.4, "stroke-linecap": "round", opacity: 0.85 });
    }
    rod(gg, rodTop, rodBot, hot, { opacity: sub(t, 0.25, 0.45) });
    T(gg, 600, 296, "滤液", { size: 17, halo: false, opacity: sub(pour, 0.5, 1) });
  }
  /* ③ 蒸发（蒸发皿中心 x=795） */
  function evaporate(g, P, t, hot, stop){
    const go = clamp(t * 3, 0, 1), boil = sub(t, 0.3, 1);
    const gg = S(g, "g", { opacity: go, transform: "translate(795 396) scale(1.3) translate(-795 -396)" });
    stand(gg, 715, 875, 860, 200);
    S(gg, "line", { x1: 860, y1: 288, x2: 846, y2: 288, stroke: "ink", "stroke-width": 3 });
    // 酒精灯
    S(gg, "path", { d: `M770 386 L770 366 Q770 350 795 350 Q820 350 820 366 L820 386 Z`, fill: "none", stroke: "ink", "stroke-width": 2.4 });
    S(gg, "path", { d: `M772 386 L772 372 L818 372 L818 386 Z`, fill: "liquid" });
    S(gg, "rect", { x: 788, y: 340, width: 14, height: 10, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
    S(gg, "line", { x1: 795, y1: 340, x2: 795, y2: 333, stroke: "ink", "stroke-width": 2 });
    flame(gg, 795, 336, 34 * ease(sub(t, 0.2, 0.4)), 1 - stop);
    // 蒸发皿里的液体和晶体
    const id = uid("dish"), cp = S(S(gg, "defs", {}), "clipPath", { id }); S(cp, "path", { d: `M742 284 Q795 336 848 284 Z` });
    const lev = lerp(288, 304, ease(boil));
    if (boil < 1) S(gg, "rect", { x: 740, y: lev, width: 110, height: 40, fill: "liquid", "clip-path": `url(#${id})`, opacity: 1 - sub(boil, 0.85, 1) });
    const nc = Math.round(8 + P.pure * 3);
    for (let i = 0; i < nc; i++){ const a = sub(boil, 0.3 + rnd(i) * 0.4, 0.5 + rnd(i) * 0.4); if (a <= 0) continue;
      const x = 762 + rnd(i + 3) * 66, u = (x - 742) / 106, yb = 284 + 104 * u * (1 - u), y = yb - 5 - rnd(i + 7) * 5;
      S(gg, "rect", { x: x - 2.5, y: y - 2.5, width: 5, height: 5, fill: "bg", stroke: "ink", "stroke-width": 0.9, opacity: a }); }
    S(gg, "path", { d: `M738 282 L852 282 M742 284 Q795 336 848 284`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
    S(gg, "ellipse", { cx: 795, cy: 290, rx: 52, ry: 6, fill: "none", stroke: "ink", "stroke-width": 2.2 });
    if (boil > 0 && boil < 0.9) for (let i = 0; i < 4; i++){ const f = (boil * 3 + i / 4) % 1; S(gg, "path", { d: `M${770 + i * 16} ${270 - f * 40} q4 -6 0 -12`, fill: "none", stroke: "aux", "stroke-width": 1.6, opacity: 0.8 * (1 - f) }); }
    const ph = Math.sin(boil * Math.PI * 4) * 12;
    rod(gg, [812 + ph * 0.3, 240], [796 + ph, 300], hot, { opacity: sub(t, 0.25, 0.45) });
  }

  return {
    id: "chem-salt-purify", subject: "化学", module: "盐和化肥", title: "粗盐中难溶性杂质的去除",
    desc: "粗盐提纯实验：溶解、过滤、蒸发三步，再称量精盐计算产率，归纳玻璃棒的三种作用和产率偏高偏低的原因。参数是溶解的粗盐质量和得到的精盐质量。",
    kps: ["粗盐提纯的步骤", "过滤与蒸发的操作要点", "玻璃棒的作用", "产率的计算", "产率误差分析"],
    params: [
      { key: "crude", label: "溶解的粗盐质量", min: 4, max: 10, step: 0.5, unit: "g" },
      { key: "pure", label: "得到的精盐质量", min: 1, max: 6, step: 0.1, unit: "g" } ],
    presets: [
      { name: "5.0 g 粗盐得 4.0 g 精盐", p: { crude: 5, pure: 4 } },
      { name: "5.0 g 粗盐得 3.2 g 精盐", p: { crude: 5, pure: 3.2 } },
      { name: "10 g 粗盐得 6.0 g 精盐", p: { crude: 10, pure: 6 } },
      { name: "4.0 g 粗盐得 3.6 g 精盐", p: { crude: 4, pure: 3.6 } },
      { name: "填错的例子（精盐比粗盐多）", bad: true, p: { crude: 4, pure: 5 } } ],
    validate(P){
      if (P.pure >= P.crude) return `得到的精盐（${f1(P.pure)} g）不能大于或等于溶解的粗盐（${f1(P.crude)} g）：除去泥沙后质量只会变少。请让精盐质量小于粗盐质量。`;
      return null;
    },
    stepNames: ["称量溶解", "过滤", "蒸发", "称量计算", "玻璃棒作用", "误差分析"],
    caption(P, s){
      const b = build(P);
      switch (s){
        case 0: return `称取 ${f1(P.crude)} g 粗盐加入水中，用<b>玻璃棒搅拌</b>，加速溶解。泥沙不溶于水，液体浑浊。`;
        case 1: return `过滤，做到“一贴、二低、三靠”，用<b>玻璃棒引流</b>。泥沙留在滤纸上，得到澄清的滤液。`;
        case 2: return `滤液倒入蒸发皿加热，用玻璃棒<b>不断搅拌</b>，防止局部温度过高造成液滴飞溅；出现<b>较多固体</b>时停止加热，用余热蒸干。`;
        case 3: return `用玻璃棒把固体转移到纸上，称得精盐 ${f1(P.pure)} g。产率 = ${f1(P.pure)} g ÷ ${f1(P.crude)} g × 100% = <b>${b.ys}</b>。`;
        case 4: return `玻璃棒三次的作用各不相同：溶解时<b>搅拌，加速溶解</b>；过滤时<b>引流</b>；蒸发时<b>搅拌，防止液滴飞溅</b>。`;
        default: return `产率偏低：没溶解完、蒸发时液滴飞溅、转移时有残留；偏高：滤纸破损或液面高于滤纸边缘使泥沙进入，或精盐没有蒸干。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P);
      T(g, 24, 38, "粗盐中难溶性杂质的去除", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const hot = a4 > 0.3;
      // 三个步骤的小标题
      [["① 溶解", 165, a0], ["② 过滤", 480, a1], ["③ 蒸发", 795, a2]].forEach(([t, x, a]) => { if (a > 0) T(g, x, 84, t, { size: 21, anchor: "middle", weight: 600, halo: false, opacity: sub(a, 0, 0.3) }); });
      if (a1 > 0) arrow(g, 240, 76, 300, 76, "aux", 2.4, { opacity: sub(a1, 0, 0.3) });
      if (a2 > 0) arrow(g, 562, 76, 622, 76, "aux", 2.4, { opacity: sub(a2, 0, 0.3) });
      if (a0 > 0) dissolve(g, P, a0, hot);
      if (a1 > 0) filter(g, P, a1, hot);
      if (a2 > 0) evaporate(g, P, a2, hot, sub(a2, 0.82, 1));
      // 称量：精盐
      if (a3 > 0){
        T(g, 795, 140, "精盐 " + f1(P.pure) + " g", { size: 19, anchor: "middle", weight: 600, fill: "ok", halo: false, opacity: sub(a3, 0, 0.3) });
        const gg = S(g, "g", { opacity: sub(a3, 0.2, 0.6) }), y0 = 456;
        S(gg, "rect", { x: 20, y: y0, width: 424, height: 132, rx: 10, fill: "soft", stroke: "aux", "stroke-width": 1.4 });
        let x = 36; const t1 = T(gg, x, y0 + 42, "产率 =", { size: 20, weight: 600, halo: false }); x += t1.getComputedTextLength() + 10;
        const w1 = 140; fracT(gg, x + w1 / 2, y0 + 36, "精盐的质量", "溶解的粗盐质量", { size: 17, halo: false }); x += w1 + 10;
        T(gg, x, y0 + 42, "× 100%", { size: 20, halo: false });
        const g2 = S(gg, "g", { opacity: sub(a3, 0.5, 0.9) }); x = 76;
        const t2 = T(g2, x, y0 + 104, "=", { size: 20, halo: false }); x += t2.getComputedTextLength() + 12;
        const w2 = 64; fracT(g2, x + w2 / 2, y0 + 98, f1(P.pure) + " g", f1(P.crude) + " g", { size: 18, halo: false }); x += w2 + 12;
        const t3 = T(g2, x, y0 + 104, "× 100% =", { size: 20, halo: false }); x += t3.getComputedTextLength() + 10;
        T(g2, x, y0 + 105, b.ys, { size: 26, weight: 600, fill: "key", halo: false });
      }
      // 玻璃棒的作用
      if (a4 > 0){
        const op = sub(a4, 0.2, 0.8);
        T(g, 165, 420, "搅拌，加速溶解", { size: 18, anchor: "middle", weight: 600, fill: "key", halo: false, opacity: op });
        T(g, 480, 420, "引流", { size: 18, anchor: "middle", weight: 600, fill: "key", halo: false, opacity: op });
        T(g, 795, 420, "搅拌，防止局部温度过高", { size: 18, anchor: "middle", weight: 600, fill: "key", halo: false, opacity: op });
        T(g, 795, 443, "造成液滴飞溅", { size: 18, anchor: "middle", weight: 600, fill: "key", halo: false, opacity: op });
      }
      // 误差分析
      if (a5 > 0){
        const gg = S(g, "g", { opacity: sub(a5, 0, 0.4) }), x0 = 462, y0 = 456;
        S(gg, "rect", { x: x0, y: y0, width: 476, height: 132, rx: 10, fill: "soft", stroke: "aux", "stroke-width": 1.4 });
        T(gg, x0 + 14, y0 + 30, "偏低", { size: 18, weight: 600, fill: "key", halo: false });
        T(gg, x0 + 62, y0 + 30, "粗盐没有充分溶解；蒸发时液滴飞溅；", { size: 17, halo: false });
        T(gg, x0 + 62, y0 + 56, "转移精盐时有残留", { size: 17, halo: false });
        const g2 = S(gg, "g", { opacity: sub(a5, 0.4, 0.8) });
        T(g2, x0 + 14, y0 + 92, "偏高", { size: 18, weight: 600, fill: "main", halo: false });
        T(g2, x0 + 62, y0 + 92, "滤纸破损或液面高于滤纸边缘（泥沙", { size: 17, halo: false });
        T(g2, x0 + 62, y0 + 118, "进入滤液）；精盐没有蒸干", { size: 17, halo: false });
      }
    }
  };
})());
