/* 有关化学式的计算：原子个数 → 相对分子质量 → 元素质量比 → 元素质量分数 → 一定质量物质中某元素的质量 */
JY.register((() => {
  const { S, T, fracT, ease, easeOut, clamp, lerp, vis, sub, num, pulse } = JY;
  const AR = { H: 1, C: 12, N: 14, O: 16, S: 32, K: 39, Ca: 40, Mn: 55, Fe: 56 };
  const EN = { H: "氢", C: "碳", N: "氮", O: "氧", S: "硫", K: "钾", Ca: "钙", Mn: "锰", Fe: "铁" };
  /* 化学式：tok 用于在舞台上分色书写，els 是 [元素, 原子个数]（按化学式中出现的顺序），key 是默认要算质量分数的元素 */
  const SUB = {
    "H2O":      { name: "水",       tok: [["H_{2}", "H"], ["O", "O"]], els: [["H", 2], ["O", 1]], key: "H" },
    "CO2":      { name: "二氧化碳", tok: [["C", "C"], ["O_{2}", "O"]], els: [["C", 1], ["O", 2]], key: "C" },
    "CaCO3":    { name: "碳酸钙",   tok: [["Ca", "Ca"], ["C", "C"], ["O_{3}", "O"]], els: [["Ca", 1], ["C", 1], ["O", 3]], key: "Ca" },
    "NH4NO3":   { name: "硝酸铵",   tok: [["N", "N"], ["H_{4}", "H"], ["N", "N"], ["O_{3}", "O"]], els: [["N", 2], ["H", 4], ["O", 3]], key: "N",
                  note: "N 在化学式里出现了两次，个数要合起来：1 + 1 = 2。" },
    "CO(NH2)2": { name: "尿素",     tok: [["C", "C"], ["O", "O"], ["(", null], ["N", "N"], ["H_{2}", "H"], [")_{2}", null]], els: [["C", 1], ["O", 1], ["N", 2], ["H", 4]], key: "N",
                  note: "括号外的 2 表示有 2 个 NH<sub>2</sub>，括号里的 N、H 个数都要乘 2。" },
    "Fe2O3":    { name: "氧化铁",   tok: [["Fe_{2}", "Fe"], ["O_{3}", "O"]], els: [["Fe", 2], ["O", 3]], key: "Fe" },
    "C6H12O6":  { name: "葡萄糖",   tok: [["C_{6}", "C"], ["H_{12}", "H"], ["O_{6}", "O"]], els: [["C", 6], ["H", 12], ["O", 6]], key: "C" },
    "H2SO4":    { name: "硫酸",     tok: [["H_{2}", "H"], ["S", "S"], ["O_{4}", "O"]], els: [["H", 2], ["S", 1], ["O", 4]], key: "S" },
    "KMnO4":    { name: "高锰酸钾", tok: [["K", "K"], ["Mn", "Mn"], ["O_{4}", "O"]], els: [["K", 1], ["Mn", 1], ["O", 4]], key: "O" } };
  const KEYS = Object.keys(SUB);
  const COL = ["main", "key", "ok", "alt"];
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  const fmtH = f => f.replace(/([A-Za-z)])(\d+)/g, "$1<sub>$2</sub>");
  const fmtT = f => f.replace(/([A-Za-z)])(\d+)/g, "$1_{$2}");
  /* 数：最多两位小数；isExact 判断有没有四舍五入 */
  const exact = (x, d) => Math.abs(x * 10 ** d - Math.round(x * 10 ** d)) < 1e-9;
  const pctStr = p => exact(p, 0) ? String(Math.round(p)) : p.toFixed(1);       // 百分数：整数照写，否则保留一位小数（2.04 → 2.0）

  function build(P){
    const d = SUB[P.sub], el = P.el || d.key;
    const rows = d.els.map(([e, n], i) => ({ e, n, ar: AR[e], part: AR[e] * n, col: COL[i] }));
    const Mr = rows.reduce((s, r) => s + r.part, 0);
    const g = rows.reduce((s, r) => gcd(s, r.part), 0);
    const tr = rows.find(r => r.e === el);
    const pct = tr.part / Mr * 100, mass = P.m * tr.part / Mr;
    return { d, el, rows, Mr, g, tr, pct, mass, pctS: pctStr(pct), pctEq: exact(pct, 1) ? "=" : "≈",
      massS: num(mass, 2), massEq: exact(mass, 2) ? "=" : "≈" };
  }
  /* 一行标注沿 x 方向排开，互不重叠。items: {c, w}，返回各自的中心 x */
  function spread(items, x0, x1, gap = 8){
    const idx = items.map((_, i) => i).sort((i, j) => items[i].c - items[j].c), x = [];
    idx.forEach((i, j) => { const p = j ? idx[j - 1] : -1; x[i] = Math.max(items[i].c, items[i].w / 2 + x0, p >= 0 ? x[p] + (items[p].w + items[i].w) / 2 + gap : -1e9); });
    for (let j = idx.length - 1; j >= 0; j--){ const i = idx[j], n = j < idx.length - 1 ? idx[j + 1] : -1;
      x[i] = Math.min(x[i], x1 - items[i].w / 2, n >= 0 ? x[n] - (items[n].w + items[i].w) / 2 - gap : 1e9); }
    return x;
  }

  return {
    id: "chem-formula-calc", subject: "化学", module: "自然界的水", title: "有关化学式的计算",
    desc: "给出一种物质和它的质量，依次算原子个数、相对分子质量、各元素质量比（化成最简整数比）、某元素的质量分数，以及这些物质中含该元素多少克；色条长度与各元素质量成比例。",
    kps: ["相对分子质量的计算", "化合物中各元素的质量比", "化合物中某元素的质量分数", "一定质量化合物中某元素的质量", "化学式的意义"],
    params: [
      { key: "sub", label: "物质", values: KEYS, names: KEYS.map(k => SUB[k].name + " " + k) },
      { key: "m", label: "物质的质量", min: 1, max: 1000, step: 1, unit: "g" },
      { key: "el", label: "求质量分数的元素", type: "json", optional: true, desc: "元素符号字符串，如 \"N\"，必须是该物质含有的元素；不填就用这种物质最常考的元素（如硝酸铵取 N、碳酸钙取 Ca、高锰酸钾取 O）" } ],
    presets: [
      { name: "硝酸铵中的氮元素", p: { sub: "NH4NO3", m: 80 } },
      { name: "水中的氢元素", p: { sub: "H2O", m: 36 } },
      { name: "尿素（化学式带括号）", p: { sub: "CO(NH2)2", m: 60 } },
      { name: "葡萄糖（三种元素、数较大）", p: { sub: "C6H12O6", m: 90 } },
      { name: "硫酸中的氧元素", p: { sub: "H2SO4", m: 49, el: "O" } },
      { name: "填错的例子（水中没有碳元素）", p: { sub: "H2O", m: 18, el: "C" }, bad: true } ],
    validate(P){
      if (P.el == null) return null;
      const d = SUB[P.sub];
      if (typeof P.el !== "string") return `参数“el”必须是元素符号字符串，如 "N"。`;
      if (!d.els.some(([e]) => e === P.el)) return `${d.name}（${P.sub}）中没有“${P.el}”元素。它含有的元素是：${d.els.map(([e]) => e).join("、")}。请从中选一个，或不填 el。`;
      return null;
    },
    stepNames: ["数原子个数", "相对分子质量", "元素质量比", "元素质量分数", "求元素质量"],
    dur: [2000, 1800, 1800, 1800, 1600],
    caption(P, s){
      const b = build(P), f = fmtH(P.sub), nm = b.d.name;
      switch (s){
        case 0: return `${nm}的化学式是 ${f}，其中 ${b.rows.map(r => `${r.e} 原子 ${r.n} 个`).join("、")}。${b.d.note || ""}`;
        case 1: return `相对分子质量等于各原子的相对原子质量之和：${b.rows.map(r => `${r.ar}×${r.n}`).join(" + ")} = <b>${b.Mr}</b>。`;
        case 2: return `各元素的质量比 = 相对原子质量 × 原子个数之比：${b.rows.map(r => r.part).join(" : ")}${b.g > 1 ? ` = <b>${b.rows.map(r => r.part / b.g).join(" : ")}</b>` : "，已是<b>最简整数比</b>"}。`;
        case 3: return `${EN[b.el]}元素的质量分数 = ${JY.fracH(`${b.tr.ar}×${b.tr.n}`, b.Mr)} × 100% ${b.pctEq} <b>${b.pctS}%</b>，就是色条里 ${b.el} 所占的份额。`;
        default: return `${P.m} g ${nm}中含${EN[b.el]}元素：${P.m} g × ${JY.fracH(b.tr.part, b.Mr)} ${b.massEq} <b>${b.massS} g</b>。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), n = b.rows.length;
      T(g, 24, 38, "有关化学式的计算", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const rowOn = i => sub(a0, 0.15 + i * 0.8 / n, 0.15 + (i + 0.7) * 0.8 / n);

      /* ---- 化学式（分色） ---- */
      const fg = S(g, "g", { opacity: sub(a0, 0, 0.15) }); let x = 0;
      const toks = b.d.tok.map(([t, e]) => { const i = b.rows.findIndex(r => r.e === e), on = i >= 0 ? rowOn(i) : 1;
        const el = T(fg, x, 104, t, { size: 46, weight: 600, fill: i >= 0 && on > 0.5 ? b.rows[i].col : "ink", halo: false });
        const w = el.getComputedTextLength(), r = { x0: x, w, i }; x += w + 1; return r; });
      fg.setAttribute("transform", `translate(${480 - x / 2},0)`);
      toks.forEach(t => { if (t.i < 0) return; const on = rowOn(t.i);
        if (s === 0 && on > 0 && on < 1) S(fg, "line", { x1: t.x0, y1: 114, x2: t.x0 + t.w * ease(on), y2: 114, stroke: b.rows[t.i].col, "stroke-width": 3, "stroke-linecap": "round" }); });
      T(g, 480 + x / 2 + 14, 104, b.d.name, { size: 21, fill: "aux", opacity: sub(a0, 0, 0.15) });

      /* ---- 左：表格 ---- */
      const C = { e: 70, n: 160, ar: 270, p: 350 }, RY = i => 206 + i * 40;
      const hd = sub(a0, 0, 0.15);
      T(g, C.e, 166, "元素", { size: 17, anchor: "middle", fill: "aux", opacity: hd });
      T(g, C.n, 166, "原子个数", { size: 17, anchor: "middle", fill: "aux", opacity: hd });
      if (a1 > 0){ T(g, C.ar, 166, "相对原子质量", { size: 17, anchor: "middle", fill: "aux", opacity: sub(a1, 0, 0.3) });
        T(g, C.p, 166, "相对原子质量×个数", { size: 17, fill: "aux", opacity: sub(a1, 0, 0.3) }); }
      S(g, "line", { x1: 40, y1: 178, x2: 40 + 450 * ease(hd), y2: 178, stroke: "grid", "stroke-width": 2 });
      b.rows.forEach((r, i) => { const on = rowOn(i), y = RY(i);
        if (on <= 0) return;
        T(g, C.e, y, r.e, { size: 25, anchor: "middle", weight: 600, fill: r.col, opacity: on });
        T(g, C.n, y, String(r.n), { size: 25, anchor: "middle", opacity: on });
        if (s === 0 && on < 1) pulse(g, [C.n, y - 8], on, r.col, 10);
        const o1 = sub(a1, 0.1 + i * 0.5 / n, 0.1 + (i + 1) * 0.5 / n);
        if (o1 > 0){ T(g, C.ar, y, String(r.ar), { size: 25, anchor: "middle", opacity: o1 });
          T(g, C.p, y, `${r.ar} × ${r.n} = ${r.part}`, { size: 23, fill: r.col, weight: 600, opacity: o1 }); }
      });

      /* ---- 右：相对分子质量、质量比、质量分数 ---- */
      const RX = 532;
      if (a1 > 0) S(g, "line", { x1: 508, y1: 148, x2: 508, y2: 148 + 270 * ease(sub(a1, 0, 0.4)), stroke: "grid", "stroke-width": 2 });
      if (a1 > 0){ const o = sub(a1, 0.6, 1);
        T(g, RX, 166, "相对分子质量", { size: 18, fill: "aux", opacity: o });
        const t = T(g, RX, 204, b.rows.map(r => `${r.ar}×${r.n}`).join(" + ") + " =", { size: 24, opacity: o });
        T(g, RX + t.getComputedTextLength() + 7, 204, String(b.Mr), { size: 26, fill: "key", weight: 600, opacity: o }); }
      if (a2 > 0){ const o = sub(a2, 0.5, 0.9);
        T(g, RX, 256, b.rows.map(r => EN[r.e]).join("、") + "元素的质量比", { size: 18, fill: "aux", opacity: o });
        const left = b.rows.map(r => r.part).join(" : ");
        if (b.g > 1){ const t = T(g, RX, 294, left + " =", { size: 24, opacity: o });
          T(g, RX + t.getComputedTextLength() + 7, 294, b.rows.map(r => r.part / b.g).join(" : "), { size: 26, fill: "key", weight: 600, opacity: o }); }
        else { const t = T(g, RX, 294, left, { size: 26, fill: "key", weight: 600, opacity: o });
          T(g, RX + t.getComputedTextLength() + 12, 294, "（已是最简比）", { size: 17, fill: "aux", opacity: o }); } }
      if (a3 > 0){ const o = sub(a3, 0.4, 0.8), gg = S(g, "g", { opacity: o });
        T(gg, RX, 346, EN[b.el] + "元素的质量分数", { size: 18, fill: "aux" });
        const fy = 388; let xx = RX;
        const w = fracT(gg, 0, fy, `${b.tr.ar}×${b.tr.n}`, String(b.Mr), { size: 23 });
        gg.lastChild.setAttribute("transform", `translate(${xx + w / 2},0)`); xx += w + 8;
        const t = T(gg, xx, fy + 8, `× 100% ${b.pctEq}`, { size: 24 }); xx += t.getComputedTextLength() + 7;
        T(gg, xx, fy + 8, b.pctS + "%", { size: 26, fill: "key", weight: 600 }); }

      /* ---- 左下：一定质量物质中元素的质量 ---- */
      if (a4 > 0){ const o = sub(a4, 0.2, 0.7), gg = S(g, "g", { opacity: o });
        T(gg, 40, 366, `${P.m} g ${b.d.name}中${EN[b.el]}元素的质量`, { size: 18, fill: "aux" });
        let xx = 40; const t1 = T(gg, xx, 404, `${P.m} g ×`, { size: 24 }); xx += t1.getComputedTextLength() + 8;
        const w = fracT(gg, 0, 396, String(b.tr.part), String(b.Mr), { size: 23 });
        gg.lastChild.setAttribute("transform", `translate(${xx + w / 2},0)`); xx += w + 8;
        const t2 = T(gg, xx, 404, b.massEq, { size: 24 }); xx += t2.getComputedTextLength() + 7;
        T(gg, xx, 404, b.massS + " g", { size: 26, fill: "key", weight: 600 }); }

      /* ---- 色条：长度与各元素质量成比例 ---- */
      if (a2 > 0){
        const X0 = 70, X1 = 890, BY = 468, BH = 32, grow = ease(sub(a2, 0, 0.5));
        let xx = X0; const segs = b.rows.map(r => { const w = (X1 - X0) * r.part / b.Mr, sg = { r, x0: xx, w }; xx += w; return sg; });
        segs.forEach(({ r, x0, w }) => { const ww = w * grow, xs = X0 + (x0 - X0) * grow, hl = r.e === b.el && a3 > 0;
          S(g, "rect", { x: xs, y: BY, width: Math.max(0, ww), height: BH, fill: r.col + "S", stroke: hl ? "key" : "ink", "stroke-width": hl ? 3.2 : 1.6 }); });
        // 上方：元素与份数
        const oT = sub(a2, 0.45, 0.8);
        if (oT > 0){
          const labs = segs.map(({ r, x0, w }) => { const t = T(g, 0, BY - 12, `${r.e}：${r.part}`, { size: 18, anchor: "middle", fill: r.col, weight: 600, opacity: oT }); return { t, c: x0 + w / 2, w: t.getComputedTextLength() }; });
          const xs = spread(labs, 40, 920);
          labs.forEach((l, i) => { l.t.setAttribute("x", xs[i]); if (Math.abs(xs[i] - l.c) > segs[i].w / 2) S(g, "line", { x1: l.c, y1: BY, x2: xs[i], y2: BY - 9, stroke: segs[i].r.col, "stroke-width": 1.4, opacity: oT }); });
        }
        // 下方：质量分数
        if (a3 > 0){ const oP = sub(a3, 0, 0.4);
          const labs = segs.map(({ r, x0, w }) => { const p = r.part / b.Mr * 100, t = T(g, 0, BY + BH + 25, pctStr(p) + "%", { size: 18, anchor: "middle", fill: r.col, weight: r.e === b.el ? 600 : 400, opacity: oP }); return { t, c: x0 + w / 2, w: t.getComputedTextLength() }; });
          const xs = spread(labs, 40, 920);
          labs.forEach((l, i) => { l.t.setAttribute("x", xs[i]); if (Math.abs(xs[i] - l.c) > segs[i].w / 2) S(g, "line", { x1: l.c, y1: BY + BH, x2: xs[i], y2: BY + BH + 8, stroke: segs[i].r.col, "stroke-width": 1.4, opacity: oP }); });
          const ts = segs.find(sg => sg.r.e === b.el); if (s === 3) pulse(g, [ts.x0 + ts.w / 2, BY + BH / 2], sub(a3, 0.3, 0.9), "key", 14);
        }
        if (a4 > 0){ const ts = segs.find(sg => sg.r.e === b.el), o = sub(a4, 0.5, 1);
          S(g, "path", { d: `M${X0} ${BY + BH + 34} L${X0} ${BY + BH + 40} L${X1} ${BY + BH + 40} L${X1} ${BY + BH + 34}`, fill: "none", stroke: "aux", "stroke-width": 1.6, opacity: o });
          T(g, (X0 + X1) / 2, BY + BH + 63, `整条代表 ${P.m} g ${b.d.name}，其中${EN[b.el]}元素 ${b.massS} g`, { size: 18, anchor: "middle", fill: "aux", opacity: o });
          if (s === 4) pulse(g, [ts.x0 + ts.w / 2, BY + BH / 2], sub(a4, 0.4, 1), "key", 14); }
      }
    }
  };
})());
