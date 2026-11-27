/* 粗盐中可溶性杂质的去除：按所选的试剂顺序，逐步模拟溶液中离子的变化 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, pulse } = JY;

  /* ---------- 离子 ---------- */
  const ION = {
    Na:  { sym: "Na\u200B", lab: "Na^{+}", html: "Na<sup>+</sup>", fill: "mainS", stroke: "main", text: "ink", r: 17 },
    Cl:  { sym: "Cl", lab: "Cl^{−}", html: "Cl<sup>−</sup>", fill: "okS", stroke: "ok", text: "ink", r: 17 },
    Ca:  { sym: "Ca", lab: "Ca^{2+}", html: "Ca<sup>2+</sup>", fill: "key", text: "tX", r: 18 },
    Mg:  { sym: "Mg", lab: "Mg^{2+}", html: "Mg<sup>2+</sup>", fill: "alt", text: "tX", r: 18 },
    SO4: { sym: "SO_{4}", lab: "SO_{4}^{2−}", html: "SO<sub>4</sub><sup>2−</sup>", fill: "main", text: "tX", r: 21 },
    Ba:  { sym: "Ba", lab: "Ba^{2+}", html: "Ba<sup>2+</sup>", fill: "ok", text: "tX", r: 18 },
    OH:  { sym: "OH", lab: "OH^{−}", html: "OH<sup>−</sup>", fill: "aux", text: "tX", r: 19 },
    CO3: { sym: "CO_{3}", lab: "CO_{3}^{2−}", html: "CO<sub>3</sub><sup>2−</sup>", fill: "aC", text: "tX", r: 21 },
    H:   { sym: "H", lab: "H^{+}", html: "H<sup>+</sup>", fill: "aH", text: "tH", r: 15 }
  };
  const WHITE = "#F4F4EF";                       // 白色沉淀、晶体本身的颜色（两种外观下都加 ink 描边）
  const REAG = {
    BaCl2:  { ion: "Ba", chip: "过量 BaCl_{2}", name: "BaCl_{2}", html: "BaCl<sub>2</sub>", excess: true },
    NaOH:   { ion: "OH", chip: "过量 NaOH", name: "NaOH", html: "NaOH", excess: true },
    Na2CO3: { ion: "CO3", chip: "过量 Na_{2}CO_{3}", name: "Na_{2}CO_{3}", html: "Na<sub>2</sub>CO<sub>3</sub>", excess: true },
    HCl:    { ion: "H", chip: "适量稀盐酸", name: "稀盐酸", html: "稀盐酸", excess: false }
  };
  /* 加入的离子能和溶液里的哪种离子结合：[对方, 每个对方要几个加入的离子, 生成物, 去向, 方程式] */
  const RX = {
    Ba:  [["SO4", 1, "BaSO_{4}", "ppt", "BaCl_{2} + Na_{2}SO_{4} == BaSO_{4}↓ + 2NaCl"],
          ["CO3", 1, "BaCO_{3}", "ppt", "BaCl_{2} + Na_{2}CO_{3} == BaCO_{3}↓ + 2NaCl"]],
    OH:  [["Mg", 2, "Mg(OH)_{2}", "ppt", "MgCl_{2} + 2NaOH == Mg(OH)_{2}↓ + 2NaCl"]],
    CO3: [["Ca", 1, "CaCO_{3}", "ppt", "CaCl_{2} + Na_{2}CO_{3} == CaCO_{3}↓ + 2NaCl"],
          ["Ba", 1, "BaCO_{3}", "ppt", "BaCl_{2} + Na_{2}CO_{3} == BaCO_{3}↓ + 2NaCl"]],
    H:   [["OH", 1, "H_{2}O", "water", "NaOH + HCl == NaCl + H_{2}O"],
          ["CO3", 2, "CO_{2}", "gas", "Na_{2}CO_{3} + 2HCl == 2NaCl + H_{2}O + CO_{2}↑"]]
  };
  const PPT_HTML = { "BaSO_{4}": "BaSO<sub>4</sub>", "BaCO_{3}": "BaCO<sub>3</sub>", "Mg(OH)_{2}": "Mg(OH)<sub>2</sub>", "CaCO_{3}": "CaCO<sub>3</sub>" };
  const ORDERS = ["BaCl2-NaOH-Na2CO3", "NaOH-BaCl2-Na2CO3", "BaCl2-Na2CO3-NaOH", "NaOH-Na2CO3-BaCl2", "Na2CO3-BaCl2-NaOH"];
  const ORDER_NAMES = ["BaCl₂ → NaOH → Na₂CO₃", "NaOH → BaCl₂ → Na₂CO₃", "BaCl₂ → Na₂CO₃ → NaOH", "NaOH → Na₂CO₃ → BaCl₂（错误）", "Na₂CO₃ → BaCl₂ → NaOH（错误）"];

  /* ---------- 舞台布局 ---------- */
  const BX0 = 50, BX1 = 410, BTOP = 128, BBOT = 492, LY = 168;  // 烧杯
  const SLOTS = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) SLOTS.push([80 + c * 48 + (r === 1 ? 12 : 0), 212 + r * 68 + ((c * 7 + r * 3) % 5 - 2) * 3]);
  const TIP = [362, 160];                         // 滴管口
  const heapPos = i => [97 + 82 * i, BBOT - 3];   // 烧杯底的沉淀
  const residuePos = i => [138 + 80 * i, 578];    // 过滤后的滤渣
  const PX = 462;                                 // 右栏左边

  /* ---------- 方程式：等号写成双线，条件写在上面 ---------- */
  function eqDraw(g, x, y, str, o = {}){
    const maxW = o.maxW || 470; let size = o.size || 22;
    for (;;){
      const gg = S(g, "g", { opacity: o.opacity }); let w = 0;
      const m = str.match(/^(.*?)\s*=([^=]*)=\s*(.*)$/);
      const put = s => { const t = T(gg, w, y, s, { size, fill: o.fill || "ink", weight: o.weight || 400, halo: false }); w += t.getComputedTextLength(); };
      if (!m) put(str);
      else {
        put(m[1]); w += 8;
        const cs = Math.max(15, size * 0.72); let cw = 0;
        if (m[2]){ const ct = T(gg, 0, y - size * 0.62, m[2], { size: cs, anchor: "middle", fill: o.fill || "ink", halo: false }); cw = ct.getComputedTextLength(); ct.setAttribute("x", w + Math.max(34, cw + 12) / 2); }
        const ew = Math.max(34, cw + 12);
        S(gg, "line", { x1: w, y1: y - size * 0.42, x2: w + ew, y2: y - size * 0.42, stroke: o.fill || "ink", "stroke-width": 1.8 });
        S(gg, "line", { x1: w, y1: y - size * 0.18, x2: w + ew, y2: y - size * 0.18, stroke: o.fill || "ink", "stroke-width": 1.8 });
        w += ew + 8; put(m[3]);
      }
      if (w <= maxW || size <= 16){ gg.setAttribute("transform", `translate(${o.anchor === "middle" ? x - w / 2 : x},0)`); return w; }
      g.removeChild(gg); size -= 1;
    }
  }

  /* ---------- 模拟：按顺序加试剂，记下每个离子何时出现、何时离开溶液 ---------- */
  const cache = {};
  function build(P){
    if (cache[P.order]) return cache[P.order];
    const seq = P.order.split("-"), steps = [...seq, "filter", "HCl", "evap", "sum"];
    const parts = [], free = [6, 14, 2, 18, 9, 0, 20, 11, 4, 16, 7, 13];
    const add = (t, slot, born) => { const p = { id: parts.length, t, slot, born, die: Infinity }; parts.push(p); return p; };
    [["Na", 1], ["Na", 8], ["Na", 19], ["Cl", 5], ["Cl", 10], ["Cl", 15], ["Ca", 3], ["Mg", 12], ["SO4", 17]].forEach(([t, sl]) => add(t, sl, 0));
    const groups = [], info = [];               // info[s]: 这一步的方程式、现象等
    let heapN = 0;
    const alive = s => parts.filter(p => p.born <= s && p.die > s);
    // 第 0 步之后的离子清单（保持先后顺序）
    const order0 = ["Na", "Cl", "Ca", "Mg", "SO4"], lists = [order0.slice()];
    const unions = [order0.slice()];
    steps.forEach((st, i) => {
      const s = i + 1, R = REAG[st === "HCl" ? "HCl" : st];
      const prevList = lists[s - 1];
      if (!R){ lists[s] = prevList.slice(); unions[s] = prevList.slice(); info[s] = { kind: st }; return; }
      const here = alive(s - 1), rx = RX[R.ion].map(r => ({ r, partners: here.filter(p => p.t === r[0]) }));
      const need = rx.reduce((n, x) => n + x.partners.length * x.r[1], 0) + (R.excess ? 1 : 0);
      const added = [];
      for (let j = 0; j < need; j++){ const sl = free.shift(); added.push(add(R.ion, sl, s)); }
      let ai = 0; const eqs = [], prods = [];
      rx.forEach(({ r, partners }) => {
        if (!partners.length) return;
        eqs.push(r[4]); prods.push(r[2]);
        partners.forEach(p => { const mem = [p]; for (let j = 0; j < r[1]; j++) mem.push(added[ai++]);
          mem.forEach(m => { m.die = s; });
          const mid = [mem.reduce((a, m) => a + SLOTS[m.slot][0], 0) / mem.length, mem.reduce((a, m) => a + SLOTS[m.slot][1], 0) / mem.length];
          const gr = { step: s, mem, mid, prod: r[2], kind: r[3] };
          if (r[3] === "ppt") gr.heap = heapN++;
          groups.push(gr); });
      });
      // 离开溶液的离子腾出位置
      parts.filter(p => p.die === s).forEach(p => free.push(p.slot));
      const left = alive(s).map(p => p.t);
      const union = prevList.concat(prevList.includes(R.ion) ? [] : [R.ion]);
      unions[s] = union; lists[s] = union.filter(t => left.includes(t));
      const removed = union.filter(t => !left.includes(t));
      info[s] = { kind: "reag", R: st, ion: R.ion, eqs, prods, removed, excess: R.excess && left.includes(R.ion) };
    });
    const heaps = groups.filter(gr => gr.kind === "ppt");
    const final = lists[steps.length];
    const res = { seq, steps, parts, groups, heaps, lists, unions, info, bad: final.includes("Ba"), final };
    cache[P.order] = res; return res;
  }

  /* ---------- 画法小件 ---------- */
  function ionBall(g, t, x, y, o = 1, sc = 1){
    const I = ION[t], r = I.r * sc; if (o <= 0 || r <= 0.5) return;
    const gg = S(g, "g", { opacity: o });
    S(gg, "circle", { cx: x, cy: y, r, fill: I.fill, stroke: I.stroke || "ink", "stroke-width": 1.6 });
    if (sc > 0.7) T(gg, x, y + 5.3, I.sym, { size: t === "H" ? 16 : 15, anchor: "middle", fill: I.text, weight: 600, halo: false });
  }
  function heap(g, x, y, sc, o = 1, hl){
    if (sc <= 0) return; const w = 60 * sc, h = 18 * sc;
    S(g, "path", { d: `M${x - w / 2} ${y} Q${x - w / 4} ${y - h * 1.15} ${x} ${y - h} Q${x + w / 4} ${y - h * 1.15} ${x + w / 2} ${y} Z`, fill: WHITE, stroke: hl ? "key" : "ink", "stroke-width": 1.6, opacity: o });
  }
  function dropper(g, x, label, o){
    if (o <= 0) return; const gg = S(g, "g", { opacity: o });
    S(gg, "rect", { x: x - 6, y: 114, width: 12, height: 44, rx: 3, fill: "liquid", stroke: "ink", "stroke-width": 2 });
    S(gg, "path", { d: `M${x - 9} 116 L${x - 9} 106 Q${x} 92 ${x + 9} 106 L${x + 9} 116 Z`, fill: "aux", stroke: "ink", "stroke-width": 2 });
    T(gg, x - 16, 132, label, { size: 18, anchor: "end", fill: "key", weight: 600 });
  }
  function beaker(g, o){
    if (o <= 0) return; const gg = S(g, "g", { opacity: o });
    S(gg, "path", { d: `M${BX0 - 12} ${BTOP} L${BX0} ${BTOP + 8} L${BX0} ${BBOT} L${BX1} ${BBOT} L${BX1} ${BTOP + 8} L${BX1 + 12} ${BTOP}`, fill: "none", stroke: "ink", "stroke-width": 3.4, "stroke-linejoin": "round", "stroke-linecap": "round" });
  }

  /* 离子在第 s 步、进度 a 时的位置与样子 */
  function partState(b, p, s, a){
    const home = SLOTS[p.slot];
    if (s < p.born || s > p.die) return null;
    let x = home[0], y = home[1], o = 1, sc = 1;
    if (p.born === 0 && s === 0){ const t = sub(a, (p.id % 9) * 0.06, 0.45 + (p.id % 9) * 0.06); o = t; sc = 0.4 + 0.6 * easeOut(t); }
    else if (s === p.born){                                   // 从滴管口出来，游到自己的位置
      const peers = b.parts.filter(q => q.born === s), i = peers.indexOf(p), t = ease(sub(a, 0.04 + i * 0.035, 0.26 + i * 0.035));
      x = lerp(TIP[0], home[0], t); y = lerp(TIP[1] + 14, home[1], t); o = sub(a, 0.04 + i * 0.035, 0.08 + i * 0.035);
    }
    if (s === p.die){                                         // 与对方相遇，离开溶液
      const gr = b.groups.find(q => q.mem.includes(p)), j = gr.mem.indexOf(p), n = gr.mem.length;
      const meet = [gr.mid[0] + (j - (n - 1) / 2) * 26, gr.mid[1]], t = ease(sub(a, 0.4, 0.56));
      if (t > 0){ x = lerp(x, meet[0], t); y = lerp(y, meet[1], t); }
      const f = sub(a, 0.56, 0.64); sc *= 1 - 0.6 * f; o *= 1 - f;
    }
    return { x, y, o, sc };
  }

  return {
    id: "chem-salt-impurity", subject: "化学", module: "盐和化肥", title: "粗盐中可溶性杂质的去除",
    desc: "粗盐水中含 Ca²⁺、Mg²⁺、SO₄²⁻，按所选顺序依次加过量 BaCl₂、NaOH、Na₂CO₃ 溶液，过滤后加适量盐酸、蒸发，用离子图演示每一步溶液里还剩哪些离子。可选错误顺序（Na₂CO₃ 在 BaCl₂ 之前），会演示最后多余的 Ba²⁺ 除不掉。",
    kps: ["粗盐中可溶性杂质的去除", "除杂试剂的加入顺序", "复分解反应生成沉淀", "过量试剂的处理", "粗盐提纯流程题"],
    params: [
      { key: "order", label: "三种试剂的加入顺序", values: ORDERS, names: ORDER_NAMES } ],
    presets: [
      { name: "BaCl₂→NaOH→Na₂CO₃", p: { order: "BaCl2-NaOH-Na2CO3" } },
      { name: "NaOH→BaCl₂→Na₂CO₃", p: { order: "NaOH-BaCl2-Na2CO3" } },
      { name: "BaCl₂→Na₂CO₃→NaOH", p: { order: "BaCl2-Na2CO3-NaOH" } },
      { name: "错误：Na₂CO₃ 加在 BaCl₂ 前", p: { order: "NaOH-Na2CO3-BaCl2" } },
      { name: "错误：先加 Na₂CO₃", p: { order: "Na2CO3-BaCl2-NaOH" } } ],
    stepNames: ["杂质离子", "加第一种试剂", "加第二种试剂", "加第三种试剂", "过滤", "加适量盐酸", "蒸发结晶", "顺序要点"],
    caption(P, s){
      const b = build(P), H = t => ION[t].html, inf = b.info[s];
      if (s === 0) return `粗盐水里除了 ${H("Na")}、${H("Cl")}，还有杂质离子 ${H("Ca")}、${H("Mg")}、${H("SO4")}（来自 CaCl<sub>2</sub>、MgCl<sub>2</sub>、Na<sub>2</sub>SO<sub>4</sub>），要把它们变成沉淀除去。`;
      if (s <= 3){
        const R = REAG[inf.R], partners = RX[inf.ion].filter(r => inf.prods.includes(r[2]));
        const what = partners.map(r => H(r[0])).join("、"), pp = inf.prods.map(x => PPT_HTML[x]).join("、");
        let tail = "";
        if (inf.ion === "Ba") tail = b.bad && !b.seq.slice(s).includes("Na2CO3") ? `过量的 ${H("Ba")} 留在溶液里，<b>后面再没有试剂能除去它</b>。` : `过量的 ${H("Ba")} 留在溶液里，后面用 Na<sub>2</sub>CO<sub>3</sub> 除去。`;
        else if (inf.ion === "OH") tail = `过量的 ${H("OH")} 留在溶液里，最后用盐酸除去。`;
        else tail = b.seq.slice(s).includes("BaCl2") ? `过量的 ${H("CO3")} 留在溶液里。` : `过量的 ${H("CO3")} 最后用盐酸除去。`;
        return `加入过量 ${R.html} 溶液：${H(inf.ion)} 与 ${what} 结合成 <b>${pp} 白色沉淀</b>。${tail}`;
      }
      if (s === 4){ const pp = b.heaps.map(h => PPT_HTML[h.prod]).join("、"), rest = b.lists[4].filter(t => t !== "Na" && t !== "Cl").map(H).join("、");
        return `<b>过滤</b>，除去 ${pp} 沉淀。滤液里除了 ${H("Na")}、${H("Cl")}，还有 ${rest}。`; }
      if (s === 5) return b.info[5].removed.includes("CO3") ? `加适量稀盐酸：${H("H")} 与 ${H("OH")} 生成水，与 ${H("CO3")} 生成水和 CO<sub>2</sub>。<b>盐酸要在过滤后加</b>，否则沉淀会溶解。`
        : `加适量稀盐酸：${H("H")} 与 ${H("OH")} 生成水。但盐酸<b>除不掉 ${H("Ba")}</b>，它还留在滤液里。`;
      if (s === 6) return b.bad ? `蒸发滤液。多余的 ${H("Ba")} 也留了下来：得到的 NaCl 中<b>混有 BaCl<sub>2</sub></b>，杂质没有除净。`
        : `蒸发滤液，用玻璃棒不断搅拌，出现较多固体时停止加热，得到<b>较纯净的 NaCl 晶体</b>。`;
      return b.bad ? `这个顺序不对：Na<sub>2</sub>CO<sub>3</sub> 加在了 BaCl<sub>2</sub> 之前，过量的 ${H("Ba")} 无法除去。<b>Na<sub>2</sub>CO<sub>3</sub> 必须在 BaCl<sub>2</sub> 之后加</b>。`
        : `要点：<b>Na<sub>2</sub>CO<sub>3</sub> 必须在 BaCl<sub>2</sub> 之后加</b>（顺便除去过量的 ${H("Ba")}），<b>盐酸必须在过滤之后加</b>，NaOH 的先后不限。`;
    },
    draw(g, P, s, k){
      const b = build(P), A = i => vis(s, k, i), H = t => ION[t];
      T(g, 24, 38, "粗盐中可溶性杂质的去除", { size: 27, fill: "main", weight: 600, halo: false });

      /* 流程条 */
      const chips = [...b.seq.map(r => REAG[r].chip), "过滤", "适量稀盐酸", "蒸发"], CW = 136, GAP = 20, CX0 = 22;
      chips.forEach((c, i) => {
        const x = CX0 + i * (CW + GAP), j = i + 1, cur = s === j, done = s > j;
        const wrong = s === 7 && b.bad && (b.seq[i] === "Na2CO3" || b.seq[i] === "BaCl2");
        const good = s === 7 && !b.bad && (b.seq[i] === "Na2CO3" || b.seq[i] === "BaCl2");
        S(g, "rect", { x, y: 60, width: CW, height: 34, rx: 8, fill: cur ? "keyS" : wrong ? "keyS" : good ? "okS" : done ? "soft" : "none",
          stroke: cur || wrong ? "key" : good ? "ok" : done ? "ink" : "aux", "stroke-width": cur || wrong || good ? 2.4 : 1.6, "stroke-dasharray": done || cur || wrong || good ? null : "6 5" });
        T(g, x + CW / 2, 83, c, { size: 17, anchor: "middle", fill: cur || wrong ? "key" : done || good ? "ink" : "aux", weight: cur ? 600 : 400, halo: false });
        if (i < chips.length - 1) arrow(g, x + CW + 3, 77, x + CW + GAP - 3, 77, "aux", 1.8, { head: 8 });
      });

      /* ---- 左：烧杯（前 6 步）---- */
      const a6 = A(6), bo = 1 - sub(a6, 0, 0.3);
      if (bo > 0){
        const gl = S(g, "g", { opacity: bo });
        S(gl, "rect", { x: BX0, y: LY, width: BX1 - BX0, height: BBOT - LY, fill: "liquid" });
        // 当前步的滴管
        if (s >= 1 && s <= 5 && s !== 4){ const R = REAG[b.steps[s - 1]]; dropper(gl, TIP[0], (R.excess ? "过量 " : "适量") + R.name + "溶液", sub(k, 0, 0.08)); }
        // 沉淀堆（过滤前在杯底，过滤时移到下面的滤渣区）
        const a4 = A(4);
        b.heaps.forEach(h => {
          const ah = vis(s, k, h.step); if (ah <= 0) return;
          const grow = h.step === s ? easeOut(sub(ah, 0.74, 0.86)) : 1;
          const mv = ease(sub(a4, 0.1 + h.heap * 0.08, 0.6 + h.heap * 0.08));
          const p0 = heapPos(h.heap), p1 = residuePos(h.heap), p = [lerp(p0[0], p1[0], mv), lerp(p0[1], p1[1], mv)];
          if (grow > 0){ heap(g, p[0], p[1], grow);
            const lo = h.step === s ? sub(ah, 0.8, 0.95) : 1;
            T(g, p[0], p[1] - 27, h.prod, { size: 16, anchor: "middle", fill: "ink", opacity: lo }); }
          // 正在下沉的小颗粒
          if (h.step === s && ah < 1){ const t = sub(ah, 0.56, 0.78); if (t > 0 && t < 1){ const y = lerp(h.mid[1], p0[1] - 8, ease(t));
            S(gl, "circle", { cx: lerp(h.mid[0], p0[0], ease(t)), cy: y, r: 3 + 4 * sub(ah, 0.56, 0.62), fill: WHITE, stroke: "ink", "stroke-width": 1.4 }); } }
        });
        if (a4 > 0) T(g, 40, 566, "滤渣：", { size: 18, fill: "ink", opacity: sub(a4, 0.5, 1) });
        // 生成水、二氧化碳
        b.groups.filter(gr => gr.step === s && gr.kind !== "ppt").forEach(gr => {
          const t = sub(k, 0.56, 0.9); if (t <= 0 || t >= 1) return;
          if (gr.kind === "water"){ const o = Math.min(1, sub(k, 0.56, 0.62) * 1) * (1 - sub(k, 0.75, 0.9)), [x, y] = gr.mid;
            ionBall(gl, "H", x - 16, y + 9, o, 0.6); ionBall(gl, "H", x + 16, y + 9, o, 0.6);
            S(gl, "circle", { cx: x, cy: y - 2, r: 13, fill: "aO", stroke: "ink", "stroke-width": 1.4, opacity: o }); }
          else { const y = lerp(gr.mid[1], LY + 4, ease(t)), o = 1 - sub(t, 0.8, 1);
            S(gl, "circle", { cx: gr.mid[0], cy: y, r: 9 + 5 * t, fill: "none", stroke: "ink", "stroke-width": 1.8, opacity: o }); }
        });
        // 离子
        b.parts.forEach(p => { const st = partState(b, p, s, s === 0 ? k : k); if (!st) return; ionBall(gl, p.t, st.x, st.y, st.o, st.sc); });
        if (s >= 4) T(gl, BX0 + 12, BBOT - 12, "滤液", { size: 18, fill: "main", opacity: A(4) >= 1 ? 1 : sub(A(4), 0.7, 1), halo: false });
        else if (s === 0) T(gl, BX0 + 12, BBOT - 12, "粗盐水", { size: 18, fill: "main", opacity: sub(k, 0.5, 1), halo: false });
        beaker(gl, 1);
      } else {
        b.heaps.forEach(h => { const p = residuePos(h.heap); heap(g, p[0], p[1], 1); T(g, p[0], p[1] - 27, h.prod, { size: 16, anchor: "middle" }); });
        T(g, 40, 566, "滤渣：", { size: 18 });
      }

      /* ---- 左：蒸发（第 7、8 步）---- */
      if (a6 > 0){
        const o = sub(a6, 0.25, 0.55), gd = S(g, "g", { opacity: o });
        // 铁架台、铁圈
        S(gd, "line", { x1: 82, y1: 236, x2: 82, y2: 494, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round" });
        S(gd, "line", { x1: 48, y1: 497, x2: 200, y2: 497, stroke: "ink", "stroke-width": 6, "stroke-linecap": "round" });
        S(gd, "line", { x1: 82, y1: 336, x2: 150, y2: 336, stroke: "ink", "stroke-width": 3 });
        S(gd, "ellipse", { cx: 245, cy: 336, rx: 95, ry: 9, fill: "none", stroke: "ink", "stroke-width": 3 });
        // 酒精灯与火焰（外焰对着蒸发皿底部）
        S(gd, "path", { d: "M205 497 L211 452 Q245 430 279 452 L285 497 Z", fill: "soft", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
        S(gd, "rect", { x: 233, y: 424, width: 24, height: 16, fill: "aux", stroke: "ink", "stroke-width": 2 });
        S(gd, "line", { x1: 245, y1: 424, x2: 245, y2: 412, stroke: "ink", "stroke-width": 2.4 });
        const fl = 1 + 0.06 * Math.sin(k * 40);
        S(gd, "path", { d: `M245 ${412 - 50 * fl} Q262 ${400 - 20 * fl} 256 412 Q245 420 234 412 Q228 ${400 - 20 * fl} 245 ${412 - 50 * fl} Z`, fill: "#F2A33A", stroke: "ink", "stroke-width": 1.4 });
        // 蒸发皿
        S(gd, "path", { d: "M128 314 Q245 396 362 314 Z", fill: "soft", stroke: "ink", "stroke-width": 2.8, "stroke-linejoin": "round" });
        // 剩下的一点溶液 + 晶体
        const c = sub(a6, 0.5, 0.95), liq = 1 - c * 0.8;
        S(gd, "path", { d: `M${245 - 95 * Math.sqrt(liq * 0.75)} ${355 - 33 * liq * 0.75} Q245 ${355 + 8} ${245 + 95 * Math.sqrt(liq * 0.75)} ${355 - 33 * liq * 0.75} Z`, fill: "liquid", stroke: "none" });
        const cubes = [[-62, -8], [-40, -1], [-18, 3], [4, 4], [26, 2], [48, -2], [68, -9], [-50, -16], [-28, -10], [-6, -7], [16, -8], [38, -11], [58, -17], [-12, -18], [24, -20]];
        cubes.forEach(([dx, dy], i) => { const t = sub(c, i / cubes.length * 0.7, i / cubes.length * 0.7 + 0.3); if (t <= 0) return;
          const z = 9 * easeOut(t), isBa = b.bad && (i === 4 || i === 9 || i === 13);
          S(gd, "rect", { x: 245 + dx - z / 2, y: 346 + dy - z / 2, width: z, height: z, fill: WHITE, stroke: isBa ? "key" : "ink", "stroke-width": isBa ? 2.2 : 1.3, transform: `rotate(${(i * 23) % 40 - 20} ${245 + dx} ${346 + dy})` }); });
        // 玻璃棒
        const sw = s === 6 ? Math.sin(k * 18) * 10 : 0;
        S(gd, "line", { x1: 352 + sw, y1: 232, x2: 282 + sw * 0.3, y2: 344, stroke: "ink", "stroke-width": 3.2, "stroke-linecap": "round" });
        // 水蒸气
        if (s === 6) [224, 262].forEach((x0, i) => { const ph = (k * 1.5 + i * 0.4) % 1, y0 = 300 - ph * 50;
          S(gd, "path", { d: `M${x0} ${y0} q-8 -12 0 -24 q8 -12 0 -24`, fill: "none", stroke: "aux", "stroke-width": 2, "stroke-linecap": "round", opacity: (1 - ph) * sub(a6, 0.3, 0.5) }); });
        T(gd, 96, 296, "NaCl 晶体", { size: 18, fill: "ink", opacity: sub(a6, 0.7, 1) });
        if (b.bad) T(gd, 96, 268, "混有 BaCl_{2}", { size: 18, fill: "key", weight: 600, opacity: sub(a6, 0.8, 1) });
      }

      /* ---- 右：溶液里的离子 ---- */
      const hdr = s >= 4 ? "滤液中的离子" : "溶液中的离子";
      T(g, PX, 140, hdr, { size: 19, weight: 600, halo: false });
      const pos = i => [PX + 4 + (i % 4) * 118, 180 + Math.floor(i / 4) * 38];
      const inf = b.info[s];
      const listNow = s === 0 ? b.lists[0] : b.unions[s], after = b.lists[s];
      const slide = s >= 1 && s <= 5 ? ease(sub(k, 0.8, 1)) : 1;
      listNow.forEach((t, i) => {
        const kept = after.includes(t), isNew = s >= 1 && !b.lists[s - 1].includes(t);
        let o = 1;
        if (s === 0) o = sub(k, 0.1 + i * 0.1, 0.4 + i * 0.1);
        else if (isNew) o = sub(k, 0.12, 0.3);
        if (!kept) o *= 1 - sub(k, 0.8, 0.95);
        if (o <= 0) return;
        const p0 = pos(i), p1 = kept ? pos(after.indexOf(t)) : p0, x = lerp(p0[0], p1[0], kept ? slide : 0), y = lerp(p0[1], p1[1], kept ? slide : 0);
        const imp = t !== "Na" && t !== "Cl", gg = S(g, "g", { opacity: o });
        ionBall(gg, t, x + 12, y - 7, 1, 0.62);
        const tx = T(gg, x + 30, y, H(t).lab, { size: 20, fill: imp ? "key" : "ink", weight: imp ? 600 : 400, halo: false });
        if (!kept && s >= 1){ const st = sub(k, 0.6, 0.75); if (st > 0){ const w = tx.getComputedTextLength();
          S(gg, "line", { x1: x - 2, y1: y - 7, x2: x - 2 + (w + 34) * st, y2: y - 7, stroke: "key", "stroke-width": 2.4 }); } }
      });
      S(g, "line", { x1: PX, y1: 238, x2: 936, y2: 238, stroke: "grid", "stroke-width": 2 });

      /* ---- 右：这一步发生了什么 ---- */
      const cy = 280;
      if (s === 0){
        const o = sub(k, 0.4, 1), gg = S(g, "g", { opacity: o });
        T(gg, PX, cy, "要除去的杂质", { size: 21, fill: "key", weight: 600, halo: false });
        [["CaCl_{2}", "Ca"], ["MgCl_{2}", "Mg"], ["Na_{2}SO_{4}", "SO4"]].forEach(([f, t], i) => {
          const y = cy + 46 + i * 40; T(gg, PX + 10, y, f, { size: 21, halo: false });
          T(gg, PX + 130, y, "→ 杂质离子 " + ION[t].lab, { size: 20, halo: false }); });
        T(gg, PX, cy + 196, "办法：让它们变成沉淀，再过滤", { size: 19, fill: "main", halo: false });
      } else if (inf.kind === "reag"){
        const R = REAG[inf.R], gg = S(g, "g", {});
        T(gg, PX, cy, (R.excess ? "加入过量 " : "加入适量") + R.name + (R.excess ? " 溶液" : ""), { size: 21, fill: "key", weight: 600, halo: false, opacity: sub(k, 0, 0.2) });
        inf.eqs.forEach((e, i) => eqDraw(gg, PX, cy + 54 + i * 50, e, { size: 21, maxW: 474, opacity: sub(k, 0.5 + i * 0.12, 0.7 + i * 0.12) }));
        const yph = cy + 54 + inf.eqs.length * 50 + 4;
        const ph = inf.ion === "H" ? (inf.removed.includes("CO3") ? "现象：产生气泡" : "现象：无明显现象") : "现象：产生白色沉淀";
        T(gg, PX, yph, ph, { size: 19, fill: "ok", weight: 600, halo: false, opacity: sub(k, 0.7, 0.9) });
        let note = "";
        if (inf.ion === "H") note = inf.removed.includes("CO3") ? "多余的 OH^{−}、CO_{3}^{2−} 都除去了" : "Ba^{2+} 仍留在溶液里，除不掉";
        else if (inf.excess) note = `过量的 ${ION[inf.ion].lab} 留在溶液中` + (inf.ion === "Ba" && !b.seq.slice(s).includes("Na2CO3") ? "，已无法除去" : "，后面要除去");
        if (note) T(gg, PX, yph + 36, note, { size: 19, fill: inf.ion === "H" && !inf.removed.includes("CO3") || note.includes("无法") ? "key" : "ink", halo: false, opacity: sub(k, 0.8, 1) });
      } else if (s === 4){
        const gg = S(g, "g", {});
        T(gg, PX, cy, "过滤：把沉淀和溶液分开", { size: 21, fill: "key", weight: 600, halo: false, opacity: sub(k, 0, 0.2) });
        T(gg, PX, cy + 48, "滤渣：" + b.heaps.map(h => h.prod).join("、"), { size: 19, halo: false, opacity: sub(k, 0.4, 0.7), });
        const sol = ["NaCl", ...b.lists[4].filter(t => t === "OH" || t === "CO3" || t === "Ba").map(t => ({ OH: "NaOH", CO3: "Na_{2}CO_{3}", Ba: "BaCl_{2}" })[t])];
        T(gg, PX, cy + 88, "滤液中的溶质：" + sol.join("、"), { size: 19, halo: false, opacity: sub(k, 0.6, 0.9) });
        T(gg, PX, cy + 128, "盐酸要等过滤后才能加", { size: 19, fill: "main", halo: false, opacity: sub(k, 0.8, 1) });
      } else if (s === 6){
        const gg = S(g, "g", {});
        T(gg, PX, cy, "蒸发结晶", { size: 21, fill: "key", weight: 600, halo: false, opacity: sub(k, 0, 0.2) });
        T(gg, PX, cy + 48, "滤液倒入蒸发皿，用玻璃棒不断搅拌", { size: 19, halo: false, opacity: sub(k, 0.2, 0.5) });
        T(gg, PX, cy + 86, "出现较多固体时停止加热，用余热蒸干", { size: 19, halo: false, opacity: sub(k, 0.4, 0.7) });
        T(gg, PX, cy + 136, b.bad ? "得到的 NaCl 中混有 BaCl_{2}" : "得到较纯净的 NaCl", { size: 22, fill: b.bad ? "key" : "ok", weight: 600, halo: false, opacity: sub(k, 0.75, 1) });
      } else if (s === 7){
        const gg = S(g, "g", { opacity: sub(k, 0, 0.4) });
        T(gg, PX, cy, "加试剂的顺序要点", { size: 21, fill: "key", weight: 600, halo: false });
        const rules = [["① Na_{2}CO_{3} 在 BaCl_{2} 之后：除去过量的 Ba^{2+}", b.bad ? "key" : "ink"], ["② 稀盐酸在过滤之后：否则沉淀会溶解", "ink"], ["③ NaOH 在过滤前加，先后不限", "ink"], ["④ 盐酸适量：除去 OH^{−} 和 CO_{3}^{2−}", "ink"]];
        rules.forEach(([r, c], i) => T(gg, PX, cy + 44 + i * 38, r, { size: 19, fill: c, weight: c === "key" ? 600 : 400, halo: false }));
        const card = S(g, "g", { opacity: sub(k, 0.4, 0.9) });
        S(card, "rect", { x: PX, y: 512, width: 474, height: 64, rx: 10, fill: b.bad ? "keyS" : "okS" });
        S(card, "rect", { x: PX, y: 512, width: 6, height: 64, fill: b.bad ? "key" : "ok" });
        T(card, PX + 22, 552, b.bad ? "顺序错误：最后 NaCl 中混有 BaCl_{2}" : "顺序正确：得到较纯净的 NaCl", { size: 22, fill: b.bad ? "key" : "ok", weight: 600, halo: false });
      }
    }
  };
})());
