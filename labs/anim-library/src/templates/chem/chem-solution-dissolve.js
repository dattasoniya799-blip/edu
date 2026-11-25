/* 溶解的过程：宏观（烧杯 + 温度计）与微观（放大圈里的粒子）对照 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, pulse } = JY;
  const SOL = {
    NaCl:   { name: "氯化钠", ions: true, cat: "Na^{+}", an: "Cl^{−}", catN: "钠离子", anN: "氯离子", heat: 0 },
    sugar:  { name: "蔗糖", ions: false, molN: "蔗糖分子", heat: 0 },
    NH4NO3: { name: "硝酸铵", ions: true, cat: "NH_{4}^{+}", an: "NO_{3}^{−}", catN: "铵根离子", anN: "硝酸根离子", heat: -1 },
    NaOH:   { name: "氢氧化钠", ions: true, cat: "Na^{+}", an: "OH^{−}", catN: "钠离子", anN: "氢氧根离子", heat: 1 }
  };
  const CX = 610, CY = 296, CR = 200;                    // 放大圈
  const BL = 70, BR = 300, BT = 160, BB = 470, LIQ = 250; // 烧杯
  const PX = 190, TX = 108;                               // 固体堆、温度计的位置
  const hash = (i, j) => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); };

  /* 微观粒子：初始（晶体在下，水分子在上）、中间（表面粒子刚离开）、最终（均匀分散） */
  const MICRO = {};
  function micro(ions){
    const key = ions ? "i" : "m"; if (MICRO[key]) return MICRO[key];
    const sol = [];
    if (ions){ const sp = 34; for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) sol.push({ x: CX + (c - 2) * sp, y: 456 - r * sp, row: r, kind: (r + c) % 2 ? "an" : "cat" }); }
    else { for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) sol.push({ x: CX + (c - 1.5) * 42, y: 456 - r * 30, row: r + 1, kind: "mol" }); }
    const top = Math.max(...sol.map(p => p.row));
    // 网格
    const cells = [], sp = 47;
    for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++){
      const x = CX + i * sp + (j % 2 ? sp / 2 : 0) + (hash(i, j) - 0.5) * 12, y = CY + j * sp * 0.88 + (hash(j, i) - 0.5) * 10;
      if (Math.hypot(x - CX, y - CY) < CR - 26) cells.push({ x, y, i, j }); }
    // 最终：溶质粒子尽量均匀地占一部分格子
    const n = sol.length, order = cells.map((c, idx) => ({ idx, v: ((c.i * 2 + c.j * 3) % 5 + 5) % 5 * 10 + hash(c.i + 9, c.j) })).sort((a, b) => a.v - b.v);
    const solCells = order.slice(0, n).map(o => cells[o.idx]), rest = order.slice(n).map(o => cells[o.idx]);
    // 初始水分子：不与晶体重叠的格子
    const box = { x0: Math.min(...sol.map(p => p.x)) - 34, x1: Math.max(...sol.map(p => p.x)) + 34, y0: Math.min(...sol.map(p => p.y)) - 30 };
    const freeInit = cells.filter(c => !(c.x > box.x0 && c.x < box.x1 && c.y > box.y0));
    const nw = Math.min(rest.length, freeInit.length);
    const wInit = freeInit.slice().sort((a, b) => hash(a.i + 3, a.j) - hash(b.i + 3, b.j)).slice(0, nw).sort((a, b) => a.y - b.y || a.x - b.x);
    const wFin = rest.slice(0, nw).sort((a, b) => a.y - b.y || a.x - b.x);
    const water = wInit.map((c, i) => ({ x0: c.x, y0: c.y, x2: wFin[i].x, y2: wFin[i].y, rot: hash(c.i, c.j + 7) * 360 }));
    // 溶质：上面的粒子去上面的格子
    const sSorted = sol.map((p, i) => i).sort((a, b) => sol[a].y - sol[b].y || sol[a].x - sol[b].x);
    const cSorted = solCells.slice().sort((a, b) => a.y - b.y || a.x - b.x);
    sSorted.forEach((si, k) => { const p = sol[si]; p.x2 = cSorted[k].x; p.y2 = cSorted[k].y; });
    sol.forEach(p => { const leave = p.row === top || (p.row === top - 1 && Math.abs(p.x - CX) > 60);
      p.x1 = leave ? lerp(p.x, p.x2, 0.5) : p.x; p.y1 = leave ? lerp(p.y, p.y2, 0.5) : p.y; p.leave = leave; });
    water.forEach(w => { w.x1 = lerp(w.x0, w.x2, 0.35); w.y1 = lerp(w.y0, w.y2, 0.35); });
    // 中间状态：把水分子从溶质粒子旁边推开，免得静止画面里叠在一起
    for (let it = 0; it < 6; it++) water.forEach((w, i) => {
      sol.forEach(p => { const dx = w.x1 - p.x1, dy = w.y1 - p.y1, d = Math.hypot(dx, dy) || 1, m = ions ? 33 : 36; if (d < m){ w.x1 = p.x1 + dx / d * m; w.y1 = p.y1 + dy / d * m; } });
      water.forEach((v, j) => { if (j === i) return; const dx = w.x1 - v.x1, dy = w.y1 - v.y1, d = Math.hypot(dx, dy) || 1; if (d < 26){ w.x1 += dx / d * (26 - d) / 2; w.y1 += dy / d * (26 - d) / 2; } });
      const r = Math.hypot(w.x1 - CX, w.y1 - CY); if (r > CR - 16){ w.x1 = CX + (w.x1 - CX) * (CR - 16) / r; w.y1 = CY + (w.y1 - CY) * (CR - 16) / r; } });
    return (MICRO[key] = { sol, water });
  }
  function ball(g, x, y, kind, op = 1){
    if (kind === "mol"){ S(g, "ellipse", { cx: x, cy: y, rx: 18, ry: 13, fill: "alt", stroke: "ink", "stroke-width": 1.8, opacity: op }); return; }
    S(g, "circle", { cx: x, cy: y, r: 15, fill: kind === "cat" ? "main" : "ok", stroke: "ink", "stroke-width": 1.8, opacity: op });
    T(g, x, y + 6, kind === "cat" ? "+" : "−", { size: 19, anchor: "middle", fill: "bg", weight: 600, halo: false, opacity: op });
  }
  function water(g, x, y, rot, op = 1){
    const r = rot * Math.PI / 180, h = [r + 0.92, r - 0.92].map(a => [x + Math.cos(a) * 10, y + Math.sin(a) * 10]);
    h.forEach(p => S(g, "circle", { cx: p[0], cy: p[1], r: 5.2, fill: "aH", stroke: "ink", "stroke-width": 1.2, opacity: op }));
    S(g, "circle", { cx: x, cy: y, r: 8, fill: "aO", stroke: "ink", "stroke-width": 1.2, opacity: op });
  }
  function beaker(g){
    S(g, "rect", { x: BL + 2, y: LIQ, width: BR - BL - 4, height: BB - LIQ - 2, fill: "liquid" });
    S(g, "line", { x1: BL + 2, y1: LIQ, x2: BR - 2, y2: LIQ, stroke: "main", "stroke-width": 2 });
    S(g, "path", { d: `M${BL - 12} ${BT - 6} L${BL} ${BT + 6} L${BL} ${BB} L${BR} ${BB} L${BR} ${BT}`, fill: "none", stroke: "ink", "stroke-width": 3.4, "stroke-linejoin": "round", "stroke-linecap": "round" });
    for (let i = 1; i <= 3; i++) S(g, "line", { x1: BR - 34, y1: BB - i * 60, x2: BR - 8, y2: BB - i * 60, stroke: "ink", "stroke-width": 1.4 });
  }
  function thermo(g, level, color){
    const top = 118, bot = 440;
    S(g, "rect", { x: TX - 7, y: top, width: 14, height: bot - top, rx: 7, fill: "bg", stroke: "ink", "stroke-width": 2 });
    S(g, "rect", { x: TX - 3, y: level, width: 6, height: bot - level, fill: color });
    S(g, "circle", { cx: TX, cy: bot + 4, r: 11, fill: color, stroke: "ink", "stroke-width": 2 });
    for (let i = 0; i < 8; i++) S(g, "line", { x1: TX + 7, y1: 170 + i * 30, x2: TX + (i % 2 ? 12 : 16), y2: 170 + i * 30, stroke: "ink", "stroke-width": 1.3 });
  }
  return {
    id: "chem-solution-dissolve", subject: "化学", module: "溶液", title: "溶解的过程",
    desc: "选一种溶质（氯化钠、蔗糖、硝酸铵、氢氧化钠），宏观烧杯与微观粒子对照，演示固体粒子在水分子作用下扩散、均匀分散形成溶液，讲溶液的特征和溶解时的吸热、放热。",
    kps: ["溶解的微观过程", "溶液的特征（均一、稳定的混合物）", "溶质和溶剂", "溶解时的吸热和放热现象"],
    params: [ { key: "solute", label: "溶质", values: ["NaCl", "sugar", "NH4NO3", "NaOH"], names: ["氯化钠", "蔗糖", "硝酸铵", "氢氧化钠"] } ],
    presets: [
      { name: "氯化钠溶于水", p: { solute: "NaCl" } },
      { name: "蔗糖溶于水（分子）", p: { solute: "sugar" } },
      { name: "硝酸铵溶于水（吸热）", p: { solute: "NH4NO3" } },
      { name: "氢氧化钠溶于水（放热）", p: { solute: "NaOH" } } ],
    stepNames: ["放入固体", "粒子离开表面", "均匀分散", "溶液的特征", "吸热与放热"],
    caption(P, s){
      const d = SOL[P.solute], parts = d.ions ? `${d.catN}和${d.anN}` : d.molN;
      switch (s){
        case 0: return `把${d.name}固体放入水中。放大来看，固体由${parts}紧密排列构成，周围是不断运动的水分子。`;
        case 1: return `在水分子的作用下，固体表面的${parts}<b>离开固体表面</b>，向水里扩散。`;
        case 2: return `粒子不断扩散，最后<b>均匀地分散到水分子中间</b>，固体不见了，形成${d.name}溶液。`;
        case 3: return `溶液是<b>均一、稳定的混合物</b>。被溶解的${d.name}是溶质，能溶解其他物质的水是溶剂。`;
        default: return d.heat < 0 ? `硝酸铵溶解时<b>吸收热量</b>，温度计示数明显降低。溶解时既有吸热也有放热，这里吸热多于放热。`
          : d.heat > 0 ? `氢氧化钠溶解时<b>放出热量</b>，温度计示数明显升高。溶解时既有吸热也有放热，这里放热多于吸热。`
          : `${d.name}溶解时温度计示数<b>基本不变</b>：吸收和放出的热量差不多。`;
      }
    },
    draw(g, P, s, k){
      const d = SOL[P.solute], M = micro(d.ions);
      T(g, 24, 38, "溶解的过程", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      // 宏观：烧杯、固体、温度计
      beaker(g);
      const fall = ease(sub(a0, 0, 0.45)), left = 1 - 0.45 * ease(a1) - 0.55 * ease(a2);
      if (left > 0.01){
        const w = 96 * Math.sqrt(left), h = 30 * Math.sqrt(left), by = lerp(200, BB - 2, fall);
        S(g, "path", { d: `M${PX - w / 2} ${by} Q${PX - w / 4} ${by - h * 1.2} ${PX} ${by - h} Q${PX + w / 4} ${by - h * 1.2} ${PX + w / 2} ${by} Z`, fill: "obj", stroke: "ink", "stroke-width": 1.8 });
      }
      const target = d.heat < 0 ? 382 : d.heat > 0 ? 218 : 302, lv = lerp(302, target, ease(sub(a4, 0, 0.8)));
      thermo(g, lv, "key");
      T(g, 185, 505, d.name + " + 水", { size: 20, anchor: "middle", halo: false });
      if (a4 > 0){
        const c = d.heat < 0 ? "main" : d.heat > 0 ? "key" : "aux", gg = S(g, "g", { opacity: sub(a4, 0.3, 0.8) });
        if (d.heat) arrow(gg, TX + 32, d.heat < 0 ? 112 : 146, TX + 32, d.heat < 0 ? 146 : 112, c, 3.2);
        T(gg, TX + (d.heat ? 48 : 24), 136, d.heat < 0 ? "温度降低（吸热）" : d.heat > 0 ? "温度升高（放热）" : "温度基本不变", { size: 20, fill: c, weight: 600 });
        if (s === 4) pulse(g, [TX, 444], a4, c, 12);
      }
      // 放大圈
      const zo = sub(a0, 0.35, 0.9);
      if (zo > 0){
        const zg = S(g, "g", { opacity: zo });
        S(zg, "circle", { cx: PX, cy: 450, r: 28, fill: "none", stroke: "aux", "stroke-width": 2, "stroke-dasharray": "6 5" });
        S(zg, "line", { x1: PX + 20, y1: 430, x2: CX + CR * Math.cos(3.93), y2: CY + CR * Math.sin(3.93), stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "6 6" });
        S(zg, "line", { x1: PX + 20, y1: 470, x2: CX + CR * Math.cos(2.36), y2: CY + CR * Math.sin(2.36), stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "6 6" });
        S(zg, "circle", { cx: CX, cy: CY, r: CR, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
        const id = JY.uid("mc"), cp = S(S(zg, "defs", {}), "clipPath", { id }); S(cp, "circle", { cx: CX, cy: CY, r: CR - 2 });
        const inner = S(zg, "g", { "clip-path": `url(#${id})` });
        S(inner, "circle", { cx: CX, cy: CY, r: CR, fill: "liquid", opacity: 0.35 });
        const t1 = ease(a1), t2 = ease(a2), wob = (s < 3 ? 1 : 0) * Math.sin(k * Math.PI * 2);
        M.water.forEach((w, i) => {
          const x = lerp(lerp(w.x0, w.x1, t1), w.x2, t2), y = lerp(lerp(w.y0, w.y1, t1), w.y2, t2);
          water(inner, x, y, w.rot + 12 * wob * (i % 2 ? 1 : -1), 0.9); });
        M.sol.forEach(p => {
          const x = lerp(lerp(p.x, p.x1, t1), p.x2, t2), y = lerp(lerp(p.y, p.y1, t1), p.y2, t2);
          ball(inner, x, y, p.kind); });
        T(zg, CX, CY - CR - 12, "放大", { size: 17, anchor: "middle", fill: "aux", halo: false });
        // 图例
        const items = d.ions ? [["cat", d.cat], ["an", d.an], ["w", "H_{2}O"]] : [["mol", d.molN], ["w", "水分子"]];
        items.forEach(([kd, txt], i) => { const y = 150 + i * 46;
          if (kd === "w") water(zg, 834, y, -90); else ball(zg, 834, y, kd);
          T(zg, 860, y + 7, txt, { size: 19, halo: false }); });
      }
      // 溶液的特征
      if (a3 > 0){
        const gg = S(g, "g", { opacity: ease(a3) });
        S(gg, "rect", { x: 340, y: 516, width: 590, height: 64, rx: 10, fill: "soft" });
        S(gg, "rect", { x: 340, y: 516, width: 6, height: 64, fill: "ok" });
        T(gg, 362, 557, `溶质：${d.name}　溶剂：水`, { size: 21, halo: false });
        T(gg, 916, 557, "均一、稳定的混合物", { size: 22, anchor: "end", fill: "ok", weight: 600, halo: false });
      }
    }
  };
})());
