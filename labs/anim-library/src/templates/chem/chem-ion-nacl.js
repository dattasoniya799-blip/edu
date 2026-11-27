/* 离子的形成：氯化钠（氯化镁、氧化镁） */
JY.register((() => {
  const { S, T, arc, ease, clamp, lerp, vis, sub, pulse } = JY;
  const EL = {
    Na: { Z: 11, sh: [2, 8, 1], name: "钠", metal: true },
    Mg: { Z: 12, sh: [2, 8, 2], name: "镁", metal: true },
    Cl: { Z: 17, sh: [2, 8, 7], name: "氯" },
    O: { Z: 8, sh: [2, 6], name: "氧" } };
  const CMP = {
    NaCl: { m: "Na", n: "Cl", nn: 1, name: "氯化钠", f: "NaCl" },
    MgCl2: { m: "Mg", n: "Cl", nn: 2, name: "氯化镁", f: "MgCl_{2}" },
    MgO: { m: "Mg", n: "O", nn: 1, name: "氧化镁", f: "MgO" } };
  const CY = 196, SR = [36, 60, 84], NR = 21, GAP = 44, DY = 394;
  const rad = d => d * Math.PI / 180;
  const at = (c, r, a) => [c[0] + r * Math.cos(rad(a)), c[1] + r * Math.sin(rad(a))];
  const chg = (q, sign) => (q === 1 ? "" : q) + (sign > 0 ? "+" : "−");
  const ionSym = (e, q, sign) => e + "^{" + chg(q, sign) + "}";
  const ionH = (e, q, sign) => `${e}<sup>${chg(q, sign)}</sup>`;

  function build(P){
    const c = CMP[P.compound], M = EL[c.m], N = EL[c.n];
    const q = M.sh[M.sh.length - 1];                 // 金属失去的电子数 = 阳离子电荷数
    const qn = 8 - N.sh[N.sh.length - 1];             // 非金属得到的电子数
    const cols = [];
    const ionR = e => SR[EL[e].sh.length - (EL[e].metal ? 2 : 1)];
    if (c.nn === 1){
      cols.push({ e: c.m, x: 270, toward: 0 }, { e: c.n, x: 690, toward: 180 });
      const d = ionR(c.m) + GAP + ionR(c.n), x0 = 480 - (d + ionR(c.n) - ionR(c.m)) / 2;
      cols[0].cx = x0; cols[1].cx = x0 + d;
    } else {
      cols.push({ e: c.n, x: 170, toward: 0 }, { e: c.m, x: 480, toward: null }, { e: c.n, x: 790, toward: 180 });
      const d = ionR(c.m) + GAP + ionR(c.n);
      cols[0].cx = 480 - d; cols[1].cx = 480; cols[2].cx = 480 + d;
    }
    // 电子转移：金属最外层的每个电子 → 某个非金属原子最外层的空位
    const mi = cols.findIndex(o => o.e === c.m), tr = [];
    cols.forEach((o, i) => { if (i === mi) return;
      const v = qn, base = v === 1 ? o.toward : o.toward - 22.5;
      o.slots = []; for (let j = 0; j < 8; j++) o.slots.push(base + 45 * j);
      o.vac = o.slots.slice(0, v); o.fill = o.slots.slice(v); });
    if (c.nn === 1){
      const n = cols[1];
      if (q === 1) tr.push({ from: 0, fa: 0, to: 1, ta: n.vac[0] });
      else { tr.push({ from: 0, fa: -22.5, to: 1, ta: n.vac[1] > 180 ? n.vac[1] : n.vac[0] });
        tr.push({ from: 0, fa: 22.5, to: 1, ta: n.vac[1] > 180 ? n.vac[0] : n.vac[1] }); }
    } else { tr.push({ from: 1, fa: 180, to: 0, ta: cols[0].vac[0] }); tr.push({ from: 1, fa: 0, to: 2, ta: cols[2].vac[0] }); }
    return { c, M, N, q, qn, cols, mi, tr };
  }

  /* 课本式原子（离子）结构示意图：圆圈 + 核电荷数 + 弧线上的电子数 */
  function diagram(g, cx, cy, Z, shells, o = {}){
    const gg = S(g, "g", { opacity: o.opacity });
    S(gg, "circle", { cx, cy, r: 19, fill: "bg", stroke: "ink", "stroke-width": 2 });
    T(gg, cx, cy + 6, "+" + Z, { size: 17, anchor: "middle", weight: 600, halo: false });
    shells.forEach((n, i) => { const R = 38 + 22 * i;
      arc(gg, [cx, cy], R, -36, 36, { color: "ink", width: 2 });
      T(gg, cx + R, cy + 6.5, String(n), { size: 18, anchor: "middle", fill: o.hi === i ? "key" : "ink", weight: o.hi === i ? 600 : 400, haloW: 6 }); });
  }

  return {
    id: "chem-ion-nacl", subject: "化学", module: "物质构成的奥秘", title: "离子的形成：氯化钠",
    desc: "用原子结构示意图演示金属原子失去最外层电子、非金属原子得到电子，形成阴、阳离子并靠静电作用结合成离子化合物（氯化钠、氯化镁、氧化镁），讲清离子符号和个数比。",
    kps: ["离子的形成", "原子结构示意图与离子结构示意图", "最外层电子数与化学性质", "离子符号的意义", "由离子构成的物质"],
    params: [
      { key: "compound", label: "化合物", values: ["NaCl", "MgCl2", "MgO"], names: ["氯化钠 NaCl", "氯化镁 MgCl₂", "氧化镁 MgO"] } ],
    presets: [
      { name: "氯化钠", p: { compound: "NaCl" } },
      { name: "氯化镁（个数比 1 : 2）", p: { compound: "MgCl2" } },
      { name: "氧化镁（得失 2 个电子）", p: { compound: "MgO" } } ],
    stepNames: ["原子结构", "失去电子", "电子转移", "形成离子", "静电结合", "个数比"],
    caption(P, s){
      const { c, M, N, q, qn } = build(P);
      const mI = ionH(c.m, q, 1), nI = ionH(c.n, qn, -1), f = c.f.replace(/_\{(\d+)\}/g, "<sub>$1</sub>");
      switch (s){
        case 0: return `${M.name}原子（核电荷数 ${M.Z}）核外电子排布为 ${M.sh.join("、")}，${N.name}原子（${N.Z}）为 ${N.sh.join("、")}。关键看<b>最外层电子数</b>。`;
        case 1: return `${M.name}是金属元素，原子最外层只有 ${q} 个电子（少于 4 个），在化学反应中<b>容易失去</b>这 ${q} 个电子。`;
        case 2: return c.nn === 2 ? `${M.name}失去的 2 个电子分别转移给 2 个氯原子。氯原子最外层有 7 个电子，每个<b>得到 1 个</b>电子。`
          : `这 ${q} 个电子转移给${N.name}原子。${N.name}原子最外层有 ${8 - qn} 个电子（多于 4 个），<b>容易得到</b> ${qn} 个电子。`;
        case 3: return `${M.name}原子失去电子成为<b>阳离子 ${mI}</b>，${N.name}原子得到电子成为<b>阴离子 ${nI}</b>，最外层都是 8 个电子，达到相对稳定结构。`;
        case 4: return `带相反电荷的 ${mI} 和 ${nI} 由于<b>静电作用</b>结合在一起，形成${c.name}。正、负电荷总数相等，整体不显电性。`;
        default: return c.nn === 2 ? `每个 ${mI} 带 2 个单位正电荷，要与 2 个 ${nI} 结合，个数比 <b>1 : 2</b>，化学式为 <b>${f}</b>。`
          : `${c.name}由 ${mI} 和 ${nI} 按个数比 <b>1 : 1</b> 构成，化学式为 <b>${f}</b>。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { c, q, qn, cols, tr } = B;
      T(g, 24, 38, "离子的形成：" + c.name, { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const mv = ease(sub(a4, 0.25, 0.85)), fadeOld = 1 - sub(a4, 0, 0.3);
      const cxOf = o => lerp(o.x, o.cx, mv);

      // 每个原子（离子）
      cols.forEach((o, i) => {
        const E = EL[o.e], metal = !!E.metal, col = metal ? "main" : "ok", ctr = [cxOf(o), CY], ns = E.sh.length, ap = sub(a0, i * 0.15, 0.55 + i * 0.15);
        const gg = S(g, "g", { opacity: ap });
        // 电子层
        E.sh.forEach((n, j) => { const out = j === ns - 1;
          const op = metal && out ? 1 - sub(a3, 0, 0.6) : 1;
          if (op > 0) S(gg, "circle", { cx: ctr[0], cy: ctr[1], r: SR[j], fill: "none", stroke: "aux", "stroke-width": 1.6, opacity: op, "stroke-dasharray": metal && out && a3 > 0 ? "5 5" : null }); });
        S(gg, "circle", { cx: ctr[0], cy: ctr[1], r: NR, fill: metal ? "mainS" : "okS", stroke: col, "stroke-width": 2.2 });
        T(gg, ctr[0], ctr[1] + 6, "+" + E.Z, { size: 17, anchor: "middle", weight: 600, halo: false });
        // 内层电子 + 非金属最外层原有电子
        E.sh.forEach((n, j) => { const out = j === ns - 1; if (out && (metal || o.fill)) return;
          for (let t = 0; t < n; t++){ const a = j === 0 ? -90 + 180 * t : 22.5 + 45 * t; S(gg, "circle", { cx: at(ctr, SR[j], a)[0], cy: at(ctr, SR[j], a)[1], r: 5, fill: "ink" }); } });
        if (o.fill) o.fill.forEach(a => { const p = at(ctr, SR[ns - 1], a); S(gg, "circle", { cx: p[0], cy: p[1], r: 5, fill: "ink" }); });
        // 符号（原子 → 离子）
        const ys = CY - 84 - 24, yn = CY + 84 + 38;
        // （先写名称再写符号：两段符号文字不能紧挨着，否则 “Na”“Na⁺” 连起来含 “NaN”，检查工具会误报）
        const oOld = 1 - sub(a3, 0.4, 0.8), oNew = sub(a3, 0.4, 0.8);
        if (oOld > 0){ T(gg, ctr[0], ys, o.e, { size: 26, anchor: "middle", fill: col, weight: 600, opacity: oOld });
          T(gg, ctr[0], yn, E.name + "原子", { size: 20, anchor: "middle", opacity: oOld }); }
        if (oNew > 0){ T(gg, ctr[0], ys, metal ? ionSym(o.e, q, 1) : ionSym(o.e, qn, -1), { size: 26, anchor: "middle", fill: col, weight: 600, opacity: oNew });
          T(gg, ctr[0], yn, E.name + "离子", { size: 20, anchor: "middle", opacity: oNew }); }
        // 课本式结构示意图
        const dg = S(g, "g", { opacity: ap * fadeOld });
        if (fadeOld > 0){
          const dx = o.x - 38 - (ns === 2 ? -11 : 0);
          const ionSh = metal ? E.sh.slice(0, -1) : [...E.sh.slice(0, -1), 8];
          diagram(dg, dx, DY, E.Z, E.sh, { opacity: 1 - sub(a3, 0.4, 0.8) });
          if (a3 > 0) diagram(dg, metal ? dx + 11 : dx, DY, E.Z, ionSh, { opacity: sub(a3, 0.4, 0.8), hi: metal ? null : ionSh.length - 1 });
          // 说明文字
          const outN = E.sh[ns - 1], L1 = [], L2 = [];
          L1.push([`最外层 ${outN} 个电子`, "ink", 1 - sub(a3, 0.3, 0.7)]);
          if (metal) L2.push([`容易失去 ${q} 个电子`, "key", sub(a1, 0.2, 0.6) * (1 - sub(a3, 0.3, 0.7))]);
          else L2.push([`得到 ${o.e === "Cl" ? 1 : qn} 个电子`, "key", sub(a2, 0.5, 0.9) * (1 - sub(a3, 0.3, 0.7))]);
          const ne = metal ? E.Z - q : E.Z + (o.e === "Cl" ? 1 : qn), qq = metal ? q : (o.e === "Cl" ? 1 : qn);
          L1.push([`${E.Z} 个质子，${ne} 个电子`, "ink", sub(a3, 0.5, 0.9)]);
          L2.push([`带 ${qq} 个单位${metal ? "正" : "负"}电荷`, col, sub(a3, 0.5, 0.9)]);
          L1.forEach(([t, f, op]) => { if (op > 0) T(dg, o.x, 482, t, { size: 18, anchor: "middle", fill: f, opacity: op }); });
          L2.forEach(([t, f, op]) => { if (op > 0) T(dg, o.x, 512, t, { size: 18, anchor: "middle", fill: f, weight: 600, opacity: op }); });
        }
      });

      // 转移的电子
      tr.forEach((t, i) => {
        const F = cols[t.from], Tt = cols[t.to], fc = [cxOf(F), CY], tc = [cxOf(Tt), CY], ro = SR[EL[F.e].sh.length - 1], rn = SR[EL[Tt.e].sh.length - 1];
        const p0 = at(fc, ro, t.fa), p1 = at(fc, ro + 30, t.fa), p2 = at(tc, rn, t.ta);
        let p = p0;
        if (a1 > 0) p = [lerp(p0[0], p1[0], ease(sub(a1, 0.2, 0.7))), lerp(p0[1], p1[1], ease(sub(a1, 0.2, 0.7)))];
        if (a2 > 0){ const u = ease(sub(a2, i * 0.15, 0.7 + i * 0.15)), cx = (p1[0] + p2[0]) / 2, cy = Math.min(p1[1], p2[1]) - 70;
          p = [(1 - u) * (1 - u) * p1[0] + 2 * u * (1 - u) * cx + u * u * p2[0], (1 - u) * (1 - u) * p1[1] + 2 * u * (1 - u) * cy + u * u * p2[1]]; }
        if (a2 >= 1) p = p2;
        S(g, "circle", { cx: p[0], cy: p[1], r: 6, fill: a1 > 0 ? "key" : "ink", opacity: sub(a0, 0.3, 0.8) });
        if (s === 1) pulse(g, p0, sub(a1, 0, 0.5), "key", 6);
      });

      // 静电作用、整体不显电性
      if (a4 > 0){
        const op = sub(a4, 0.6, 1);
        T(g, 480, 392, `${c.name}：阴、阳离子靠静电作用结合在一起`, { size: 22, anchor: "middle", fill: "key", weight: 600, opacity: op });
        const sum = c.nn === 2 ? "(+2) + 2 × (−1) = 0" : q === 2 ? "(+2) + (−2) = 0" : "(+1) + (−1) = 0";
        T(g, 480, 434, "电荷：" + sum + "，整体不显电性", { size: 21, anchor: "middle", opacity: op });
      }
      if (a5 > 0){
        T(g, 480, 504, c.f, { size: 46, anchor: "middle", weight: 600, fill: "ink", opacity: sub(a5, 0, 0.5) });
        T(g, 480, 556, `${ionSym(c.m, q, 1)} : ${ionSym(c.n, qn, -1)} = 1 : ${c.nn}`, { size: 25, anchor: "middle", fill: "key", weight: 600, opacity: sub(a5, 0.4, 0.9) });
      }
    }
  };
})());
