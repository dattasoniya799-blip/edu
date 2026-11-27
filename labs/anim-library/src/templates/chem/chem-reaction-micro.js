JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, num, sci } = JY;
  const R = { H: 15, O: 22, C: 22, N: 21, Cl: 24 };
  const MOL = {
    H2: [["H", -13, 0], ["H", 13, 0]], O2: [["O", -19, 0], ["O", 19, 0]], N2: [["N", -18, 0], ["N", 18, 0]], Cl2: [["Cl", -21, 0], ["Cl", 21, 0]],
    H2O: [["O", 0, -5], ["H", -25, 14], ["H", 25, 14]], CO2: [["C", 0, 0], ["O", -38, 0], ["O", 38, 0]], CO: [["C", -19, 0], ["O", 19, 0]],
    CH4: [["C", 0, 0], ["H", -24, -21], ["H", 24, -21], ["H", -24, 21], ["H", 24, 21]], NH3: [["N", 0, -4], ["H", -27, 13], ["H", 0, 27], ["H", 27, 13]],
    HCl: [["H", -19, 0], ["Cl", 15, 0]], C: [["C", 0, 0]]
  };
  const NAME = { H: "氢", O: "氧", C: "碳", N: "氮", Cl: "氯" }, ORDER = ["C", "N", "O", "Cl", "H"];
  const ZL = { x: 50, w: 360 }, ZR = { x: 550, w: 360 }, ZY = 78, ZH = 356;
  const fml = f => f.replace(/(\d+)/g, "_{$1}");
  function layout(list, zone, K){
    const mols = []; list.forEach(m => { for (let i = 0; i < m.n; i++) mols.push(m.f); });
    const wide = Math.max(...mols.map(f => Math.max(...MOL[f].map(a => Math.abs(a[1]) + R[a[0]])) * 2 * K));
    const n = mols.length, cols = n === 1 || wide * 2 + 70 > zone.w ? 1 : 2, rows = Math.ceil(n / cols), cw = zone.w / cols, ch = Math.min(128, ZH / rows), y0 = ZY + ZH / 2 - (rows - 1) * ch / 2;
    return mols.map((f, i) => { const r = Math.floor(i / cols), inRow = (r === rows - 1 && n % cols) ? n % cols : cols, c = i % cols;
      return { f, x: zone.x + (inRow === 1 && cols === 2 ? zone.w / 2 : cw * (c + 0.5)), y: y0 + r * ch }; });
  }
  function build(P){
    const all = [...P.reactants, ...P.products];
    for (const m of all) if (!MOL[m.f]) return { error: `模板库里没有“${m.f}”这种分子。可用的有：${Object.keys(MOL).join("、")}。` };
    const count = list => { const c = {}; list.forEach(m => MOL[m.f].forEach(a => c[a[0]] = (c[a[0]] || 0) + m.n)); return c; };
    const cl = count(P.reactants), cr = count(P.products);
    const bad = [...new Set([...Object.keys(cl), ...Object.keys(cr)])].filter(e => (cl[e] || 0) !== (cr[e] || 0));
    if (bad.length) return { error: "原子不守恒：" + bad.map(e => `${NAME[e]}原子反应前 ${cl[e] || 0} 个、反应后 ${cr[e] || 0} 个`).join("；") + "。请检查分子个数。", cl, cr };
    const total = l => l.reduce((s, m) => s + m.n, 0);
    if (total(P.reactants) > 6 || total(P.products) > 6) return { error: "一侧的分子超过 6 个，画不下。请把系数化到最简。" };
    const most = Math.max(total(P.reactants), total(P.products)), K = most <= 2 ? 1.6 : most <= 4 ? 1.4 : 1.15;
    const L = layout(P.reactants, ZL, K), Rr = layout(P.products, ZR, K), atoms = [], slots = {};
    Rr.forEach(m => MOL[m.f].forEach(([e, dx, dy]) => (slots[e] = slots[e] || []).push({ x: m.x + dx, y: m.y + dy, mx: m.x, my: m.y })));
    L.forEach(m => MOL[m.f].forEach(([e, dx, dy]) => atoms.push({ e, mx: m.x, my: m.y, dx, dy })));
    ORDER.forEach(e => { const as = atoms.filter(a => a.e === e).sort((p, q) => (p.my + p.dy) - (q.my + q.dy) || (p.mx + p.dx) - (q.mx + q.dx));
      const ss = (slots[e] || []).slice().sort((p, q) => p.y - q.y || p.x - q.x); as.forEach((a, i) => { a.tx = ss[i].x; a.ty = ss[i].y; a.tmx = ss[i].mx; a.tmy = ss[i].my; }); });
    atoms.forEach(a => { a.tx = a.tmx + (a.tx - a.tmx) * K; a.ty = a.tmy + (a.ty - a.tmy) * K; a.dx *= K; a.dy *= K; });
    return { atoms, L, R: Rr, cl, cr, K };
  }
  function atom(g, e, x, y, o = 1, K = 1){
    const r = R[e] * K;
    S(g, "circle", { cx: x, cy: y, r, fill: "a" + e, stroke: "ink", "stroke-width": 2, opacity: o });
    const t = S(g, "text", { x, y: y + r * 0.34, "text-anchor": "middle", "font-size": r * (e.length > 1 ? 0.82 : 0.98), "font-weight": 600, fill: e === "H" ? "tH" : "tX", opacity: o });
    t.style.fontFamily = "var(--font-fig)"; t.textContent = e;
  }
  const side = l => l.map(m => (m.n > 1 ? m.n : "") + m.f).join(" + ");
  return {
    id: "chem-reaction-micro", subject: "化学", module: "化学方程式", title: "化学反应的微观过程",
    desc: "给出反应物、生成物的分子和个数，演示分子拆成原子、原子重新组合，并数原子、写出方程式。原子不守恒时拒绝绘制。",
    kps: ["化学变化的微观实质", "质量守恒定律的微观解释", "化学方程式的含义", "微观反应示意图类题目"],
    params: [
      { key: "reactants", label: "反应物", type: "json", desc: "数组，每项 { f: 分子式, n: 个数 }，如 [{\"f\":\"H2\",\"n\":2},{\"f\":\"O2\",\"n\":1}]。可用分子：H2 O2 N2 Cl2 H2O CO2 CO CH4 NH3 HCl C" },
      { key: "products", label: "生成物", type: "json", desc: "同 reactants" },
      { key: "condition", label: "反应条件", type: "json", optional: true, desc: "字符串，如 \"点燃\"、\"通电\"；没有就不填" },
      { key: "gas", label: "气体符号", type: "json", optional: true, desc: "需要标 ↑ 的生成物分子式数组，如 [\"H2\",\"O2\"]" } ],
    validate(P){
      for (const k of ["reactants", "products"]) if (!Array.isArray(P[k]) || !P[k].length || P[k].some(m => !m || typeof m.f !== "string" || !Number.isInteger(m.n) || m.n < 1)) return `“${k}”必须是数组，每项形如 { "f": "H2", "n": 2 }，n 是正整数。`;
      return build(P).error || null;
    },
    presets: [
      { name: "电解水", p: { reactants: [{ f: "H2O", n: 2 }], products: [{ f: "H2", n: 2 }, { f: "O2", n: 1 }], condition: "通电", gas: ["H2", "O2"] } },
      { name: "氢气燃烧", p: { reactants: [{ f: "H2", n: 2 }, { f: "O2", n: 1 }], products: [{ f: "H2O", n: 2 }], condition: "点燃" } },
      { name: "甲烷燃烧", p: { reactants: [{ f: "CH4", n: 1 }, { f: "O2", n: 2 }], products: [{ f: "CO2", n: 1 }, { f: "H2O", n: 2 }], condition: "点燃" } },
      { name: "一氧化碳燃烧", p: { reactants: [{ f: "CO", n: 2 }, { f: "O2", n: 1 }], products: [{ f: "CO2", n: 2 }], condition: "点燃" } },
      { name: "填错的例子（看校验）", bad: true, p: { reactants: [{ f: "H2", n: 2 }, { f: "O2", n: 1 }], products: [{ f: "H2O", n: 1 }], condition: "点燃" } } ],
    stepNames: ["反应前", "分子分成原子", "原子重新组合", "数一数", "写方程式"],
    caption(P, s){
      const b = build(P); if (b.error) return `<b>参数有问题，没有画图。</b>${b.error}`;
      const nm = l => l.map(m => `${m.n} 个 ${m.f.replace(/(\d+)/g, "<sub>$1</sub>")} 分子`).join("和");
      const els = ORDER.filter(e => b.cl[e]).map(e => `${NAME[e]}原子 ${b.cl[e]} 个`).join("、");
      switch (s){
        case 0: return `反应前有 ${nm(P.reactants)}。每个小球代表一个原子，挨在一起的小球是一个分子。`;
        case 1: return `在${P.condition || "一定"}的条件下，<b>分子分成原子</b>。原子本身没有变，只是彼此分开了。`;
        case 2: return `这些原子<b>重新组合</b>，结合成新的分子：${nm(P.products)}。分子的种类变了，所以生成了新物质。`;
        case 3: return `数一数：反应前后都是${els}。<b>原子的种类和数目都没有变</b>，这就是质量守恒的原因。`;
        default: return `把这个过程写成化学方程式。左边是反应物，右边是生成物，等号上面写反应条件，两边每种原子的个数相等。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P);
      if (b.error){
        S(g, "rect", { x: 150, y: 190, width: 660, height: 200, rx: 10, fill: "soft", stroke: "key", "stroke-width": 2.5, "stroke-dasharray": "10 7" });
        T(g, 480, 262, "参数没有通过校验", { size: 30, fill: "key", weight: 600, anchor: "middle", halo: false });
        T(g, 480, 310, side(P.reactants).replace(/(\D)(\d+)/g, "$1_{$2}") + "  →  " + side(P.products).replace(/(\D)(\d+)/g, "$1_{$2}"), { size: 26, anchor: "middle", halo: false });
        T(g, 480, 352, "模板拒绝画图，并把原因返回给调用方", { size: 19, fill: "aux", anchor: "middle", halo: false });
        return;
      }
      // 两个区域
      [[ZL, "反应前"], [ZR, "反应后"]].forEach(([z, name]) => {
        S(g, "rect", { x: z.x, y: ZY, width: z.w, height: ZH, rx: 12, fill: "soft", stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "7 6" });
        T(g, z.x + 14, ZY - 12, name, { size: 20, halo: false }); });
      arrow(g, 428, ZY + ZH / 2, 532, ZY + ZH / 2, "ink", 3);
      if (P.condition) T(g, 478, ZY + ZH / 2 - 14, P.condition, { size: 19, anchor: "middle", halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      // 反应前的影子（数一数时回看）
      if (a3 > 0) b.atoms.forEach(a => atom(g, a.e, a.mx + a.dx, a.my + a.dy, 0.2 * a3, b.K));
      // 原子
      const n = b.atoms.length;
      const order = b.atoms.map((a, i) => i).sort((i, j) => R[b.atoms[j].e] - R[b.atoms[i].e]);
      order.forEach(i => { const a = b.atoms[i];
        const spread = 1 + 0.8 * ease(a1), px = a.mx + a.dx * spread, py = a.my + a.dy * spread + (a.dx === 0 && a.dy === 0 ? 0 : 0);
        let x = px, y = py, o = 1;
        if (s === 0){ const t = clamp(a0 * 1.6 - (i / n) * 0.6, 0, 1); o = t; x = a.mx + a.dx; y = a.my + a.dy; }
        if (a2 > 0){ const t = ease(clamp((a2 * 1.35 - (i / n) * 0.35), 0, 1)), lift = -70 * Math.sin(Math.PI * t) * (i % 2 ? 1 : 0.55);
          x = lerp(px, a.tx, t); y = lerp(py, a.ty, t) + lift; }
        atom(g, a.e, x, y, o, b.K); });
      // 数一数
      if (a3 > 0){
        const gg = S(g, "g", { opacity: a3 });
        [[ZL, b.cl], [ZR, b.cr]].forEach(([z, c]) => { const els = ORDER.filter(e => c[e]); const w = 112, x0 = z.x + z.w / 2 - (els.length - 1) * w / 2;
          els.forEach((e, i) => { const x = x0 + i * w - 20; S(gg, "circle", { cx: x, cy: 476, r: 13, fill: "a" + e, stroke: "ink", "stroke-width": 1.8 });
            T(gg, x + 22, 484, "× " + c[e], { size: 23, weight: 600, halo: false }); }); });
        T(gg, 480, 487, "=", { size: 40, fill: "ok", weight: 600, anchor: "middle", halo: false });
      }
      // 方程式
      if (a4 > 0){
        const gg = S(g, "g", { opacity: a4 }), y = 562, parts = [];
        const term = (m, up) => (m.n > 1 ? m.n : "") + fml(m.f) + (up ? "↑" : "");
        P.reactants.forEach((m, i) => { if (i) parts.push(" + "); parts.push(term(m)); }); parts.push("EQ");
        P.products.forEach((m, i) => { if (i) parts.push(" + "); parts.push(term(m, (P.gas || []).includes(m.f))); });
        let x = 0; const eqW = Math.max(74, (P.condition || "").length * 22 + 26);
        parts.forEach(p => { if (p === "EQ"){ x += 10;
            S(gg, "line", { x1: x, y1: y - 13, x2: x + eqW, y2: y - 13, stroke: "ink", "stroke-width": 2.4 }); S(gg, "line", { x1: x, y1: y - 6, x2: x + eqW, y2: y - 6, stroke: "ink", "stroke-width": 2.4 });
            if (P.condition) T(gg, x + eqW / 2, y - 20, P.condition, { size: 17, anchor: "middle", halo: false }); x += eqW + 10; }
          else if (p === " + "){ x += 12; const t = T(gg, x, y, "+", { size: 30, halo: false }); x += t.getComputedTextLength() + 12; }
          else { const t = T(gg, x, y, p, { size: 32, weight: 600, halo: false }); x += t.getComputedTextLength(); } });
        gg.setAttribute("transform", `translate(${480 - x / 2},0)`);
      }
    }
  };
})());
