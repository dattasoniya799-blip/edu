/* 根据化学方程式的计算：设 → 写方程式 → 相关量 → 已知量、未知量 → 比例式 → 求解 → 答（按课本例题格式） */
JY.register((() => {
  const { S, T, fracT, ease, easeOut, vis, sub, num, pulse } = JY;
  const AR = { H: 1, C: 12, O: 16, S: 32, Cl: 35.5, K: 39, Ca: 40, Mn: 55, Zn: 65 };   // 课本相对原子质量
  const NAME = { KMnO4: "高锰酸钾", K2MnO4: "锰酸钾", MnO2: "二氧化锰", O2: "氧气", H2O2: "过氧化氢", H2O: "水", CaCO3: "碳酸钙", HCl: "氯化氢",
    CaCl2: "氯化钙", CO2: "二氧化碳", Zn: "锌", H2SO4: "硫酸", ZnSO4: "硫酸锌", H2: "氢气", CaO: "氧化钙" };
  // sp：[化学式, 化学计量数, 是否反应物, 标记]；dk/dt：默认的已知物、所求物
  const RX = {
    KMnO4: { ctx: "实验室加热高锰酸钾制取氧气", sp: [["KMnO4", 2, 1], ["K2MnO4", 1, 0], ["MnO2", 1, 0], ["O2", 1, 0, "↑"]], cond: "△", dk: "KMnO4", dt: "O2" },
    H2O2: { ctx: "实验室用过氧化氢溶液和二氧化锰制取氧气", sp: [["H2O2", 2, 1], ["H2O", 2, 0], ["O2", 1, 0, "↑"]], cond: "MnO2", dk: "H2O2", dt: "O2" },
    CaCO3_HCl: { ctx: "实验室用石灰石（主要成分碳酸钙）和稀盐酸制取二氧化碳", sp: [["CaCO3", 1, 1], ["HCl", 2, 1], ["CaCl2", 1, 0], ["H2O", 1, 0], ["CO2", 1, 0, "↑"]], cond: "", dk: "CaCO3", dt: "CO2" },
    Zn_H2SO4: { ctx: "实验室用锌和稀硫酸制取氢气", sp: [["Zn", 1, 1], ["H2SO4", 1, 1], ["ZnSO4", 1, 0], ["H2", 1, 0, "↑"]], cond: "", dk: "Zn", dt: "H2" },
    H2: { ctx: "氢气在氧气中燃烧生成水", sp: [["H2", 2, 1], ["O2", 1, 1], ["H2O", 2, 0]], cond: "点燃", dk: "H2", dt: "H2O" },
    CaCO3: { ctx: "工业上高温煅烧石灰石（主要成分碳酸钙）制取生石灰（氧化钙）", sp: [["CaCO3", 1, 1], ["CaO", 1, 0], ["CO2", 1, 0, "↑"]], cond: "高温", dk: "CaO", dt: "CaCO3" }
  };
  const fml = f => f.replace(/([A-Za-z)])(\d+)/g, "$1_{$2}");
  const fH = f => f.replace(/([A-Za-z)])(\d+)/g, "$1<sub>$2</sub>");
  const atoms = f => { const out = []; f.replace(/([A-Z][a-z]?)(\d*)/g, (m, e, n) => { out.push([e, n ? +n : 1]); return m; }); return out; };
  const mr = f => atoms(f).reduce((s, [e, n]) => s + AR[e] * n, 0);
  const mrExpr = f => { const a = atoms(f); if (a.length === 1 && a[0][1] === 1) return `${fml(f)}：${num(mr(f), 1)}`;
    return `${fml(f)}：${a.map(([e, n]) => n > 1 ? `${num(AR[e], 1)}×${n}` : num(AR[e], 1)).join(" + ")} = ${num(mr(f), 1)}`; };
  const norm = f => typeof f === "string" ? f.replace(/\s+/g, "") : f;
  function fmtX(x){
    if (Math.abs(x * 100 - Math.round(x * 100)) < 1e-7) return { s: num(x, 2), exact: true };
    return { s: x >= 0.1 ? num(x, 1) : String(Number(x.toPrecision(2))), exact: false };
  }

  function build(P){
    const R = RX[P.rx], list = R.sp.map(s => s[0]);
    const kf = P.known == null ? R.dk : norm(P.known), tf = P.target == null ? R.dt : norm(P.target);
    if (typeof kf !== "string" || typeof tf !== "string") return { error: "“known”和“target”必须是化学式字符串，如 \"KMnO4\"、\"O2\"。" };
    const ki = list.indexOf(kf), ti = list.indexOf(tf);
    if (ki < 0) return { error: `已知物“${kf}”不在这个反应里。这个反应里的物质有：${list.join("、")}，请从中选一个。` };
    if (ti < 0) return { error: `所求物“${tf}”不在这个反应里。这个反应里的物质有：${list.join("、")}，请从中选一个。` };
    if (ki === ti) return { error: "已知物和所求物是同一种物质，不用计算。请换一种所求的物质。" };
    const sp = R.sp.map(([f, c, r, mark]) => ({ f, c, r: !!r, mark: mark || "", mr: mr(f), name: NAME[f] }));
    const rel = s => s.c > 1 ? `${s.c}×${num(s.mr, 1)}` : num(s.mr, 1);
    const K = sp[ki], Tg = sp[ti], m = P.mass, u = P.unit;
    const x = m * Tg.c * Tg.mr / (K.c * K.mr), X = fmtX(x);
    return { R, sp, ki, ti, K, Tg, m, u, x, X, rel, relK: rel(K), relT: rel(Tg), first: Math.min(ki, ti) };
  }
  function problem(b){
    const { K, Tg, m, u } = b, q = `${num(m, 2)} ${u}`;
    let s2;
    if (K.r) s2 = `${q} ${K.name}完全反应，${Tg.r ? "需要" : "可以生成"}${Tg.name}的质量是多少？`;
    else s2 = Tg.r ? `要制得 ${q} ${K.name}，需要${Tg.name}的质量是多少？` : `生成 ${q} ${K.name}的同时，生成${Tg.name}的质量是多少？`;
    return [b.R.ctx + "，", s2];
  }
  const verb = b => b.Tg.r ? "需要" : "可以生成";

  /* 方程式：左对齐，返回各物质中心的横坐标 */
  function equation(g, x0, y, sp, cond, size, maxW, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }); let x = 0; const cx = [];
    const put = (s, fill) => { const t = T(gg, x, y, s, { size, weight: 600, halo: false, fill: fill || "ink" }); const w = t.getComputedTextLength(); x += w; return w; };
    const nR = sp.filter(s => s.r).length, eqW = Math.max(size * 2, cond.length * size * 0.6 + 24);
    sp.forEach((s, i) => {
      if (i === nR){ x += size * 0.35;
        S(gg, "line", { x1: x, y1: y - size * 0.42, x2: x + eqW, y2: y - size * 0.42, stroke: "ink", "stroke-width": 2.4 });
        S(gg, "line", { x1: x, y1: y - size * 0.2, x2: x + eqW, y2: y - size * 0.2, stroke: "ink", "stroke-width": 2.4 });
        if (cond) T(gg, x + eqW / 2, y - size * 0.62, fml(cond), { size: Math.max(16, size * 0.62), anchor: "middle", halo: false });
        x += eqW + size * 0.35; }
      else if (i){ x += size * 0.32; put("+"); x += size * 0.32; }
      if (s.c > 1) put(String(s.c));
      const x1 = x, w = put(fml(s.f), o.hl && o.hl.includes(i) ? "main" : null); cx[i] = x1 + w / 2;
      if (s.mark) put(s.mark);
    });
    const sc = Math.min(1, maxW / x);
    gg.setAttribute("transform", `translate(${x0},${y * (1 - sc)}) scale(${sc})`);
    return { cx: cx.map(v => v == null ? v : x0 + v * sc), w: x * sc };
  }
  const EX = 112, Y = { set: 170, eq: 236, rel: 282, qty: 322, prop: 386, solve: 466, ans: 548 };

  return {
    id: "chem-equation-calc", subject: "化学", module: "化学方程式", title: "根据化学方程式的计算",
    desc: "按课本例题格式演示根据化学方程式的计算：设未知量、写方程式、写相关物质的相对分子质量×化学计量数、写已知量和未知量、列比例式、求解、作答。给出反应、已知物及其质量和所求物，数值真实计算。",
    kps: ["根据化学方程式计算的步骤和格式", "利用化学方程式求反应物或生成物的质量", "相对分子质量的计算", "质量比 = 相对分子质量×化学计量数之比"],
    params: [
      { key: "rx", label: "反应", values: ["KMnO4", "H2O2", "CaCO3_HCl", "Zn_H2SO4", "H2", "CaCO3"],
        names: ["加热高锰酸钾制氧气", "过氧化氢制氧气", "碳酸钙与盐酸", "锌与稀硫酸", "氢气燃烧", "煅烧石灰石"] },
      { key: "mass", label: "已知物的质量", min: 0.1, max: 1000, step: 0.1 },
      { key: "unit", label: "质量单位", values: ["g", "kg", "t"], names: ["g", "kg", "t"] },
      { key: "known", label: "已知物", type: "json", optional: true, desc: "已知质量的物质的化学式，必须是该反应里的物质，如 \"KMnO4\"。不填时用各反应的默认值（高锰酸钾、过氧化氢、碳酸钙、锌、氢气；煅烧石灰石默认已知 CaO）" },
      { key: "target", label: "所求物", type: "json", optional: true, desc: "要求质量的物质的化学式，如 \"O2\"。不填时用默认值（O2、O2、CO2、H2、H2O；煅烧石灰石默认求 CaCO3）" } ],
    presets: [
      { name: "加热高锰酸钾制氧气", p: { rx: "KMnO4", mass: 6.3, unit: "g" } },
      { name: "煅烧石灰石（已知生成物）", p: { rx: "CaCO3", mass: 5.6, unit: "t" } },
      { name: "过氧化氢制氧气", p: { rx: "H2O2", mass: 6.8, unit: "g" } },
      { name: "石灰石与盐酸制二氧化碳", p: { rx: "CaCO3_HCl", mass: 10, unit: "g" } },
      { name: "制氢气需要多少锌", p: { rx: "Zn_H2SO4", mass: 0.4, unit: "g", known: "H2", target: "Zn" } },
      { name: "氢气燃烧", p: { rx: "H2", mass: 4, unit: "kg" } },
      { name: "填错的例子（已知物不在反应里）", bad: true, p: { rx: "KMnO4", mass: 24.5, unit: "g", known: "KClO3", target: "O2" } } ],
    validate(P){ return build(P).error || null; },
    stepNames: ["设未知量", "写方程式", "写相关量", "写已知未知", "列比例式", "求解", "写答案"],
    caption(P, s){
      const b = build(P); if (b.error) return `<b>参数有问题，没有画图。</b>${b.error}`;
      const q = `${num(b.m, 2)} ${b.u}`, kf = fH(b.K.f), tf = fH(b.Tg.f), xs = `${b.X.exact ? "=" : "≈"} ${b.X.s} ${b.u}`;
      switch (s){
        case 0: return `先审题，再<b>设未知量</b>：设${verb(b)}${b.Tg.name}的质量为 <i>x</i>。注意 <i>x</i> 本身不带单位。`;
        case 1: return `<b>写出反应的化学方程式</b>：化学式要正确，要配平，注明条件和 ↑。`;
        case 2: return `在相关物质下面写<b>相对分子质量与化学计量数的乘积</b>：${kf} 是 ${b.relK}，${tf} 是 ${b.relT}。其他物质不用写。`;
        case 3: return `下一行写<b>已知量和未知量</b>：${kf} 下面写 ${q}（带单位），${tf} 下面写 <i>x</i>，上下对齐。`;
        case 4: return `<b>列比例式</b>：上下两行对应成比例（实际质量之比等于相对质量之比）。`;
        case 5: return `<b>求解</b>：<i>x</i> ${xs}。${b.X.exact ? "" : "结果按题目要求保留小数。"}`;
        default: return `<b>简明地写出答案</b>：${verb(b)}${b.Tg.name} ${b.X.s} ${b.u}。计算过程中单位要统一，代入的是纯净物的质量。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P);
      if (b.error){ JY.errorCard(g, b.error); return; }
      const a = i => vis(s, k, i), a0 = a(0), a1 = a(1), a2 = a(2), a3 = a(3), a4 = a(4), a5 = a(5), a6 = a(6);
      T(g, 24, 38, "根据化学方程式的计算", { size: 27, fill: "main", weight: 600, halo: false });
      // 题目
      const pr = problem(b), gp = S(g, "g", { opacity: sub(a0, 0, 0.3) });
      S(gp, "rect", { x: 24, y: 58, width: 912, height: 72, rx: 10, fill: "soft" });
      S(gp, "rect", { x: 24, y: 58, width: 6, height: 72, fill: "main" });
      T(gp, 44, 87, "题目：" + pr[0], { size: 20, halo: false });
      T(gp, 104, 117, pr[1], { size: 20, halo: false });
      // 解：设
      T(g, 50, Y.set, `解：设${verb(b)}${b.Tg.name}的质量为 \`x\`。`, { size: 24, halo: false, opacity: sub(a0, 0.3, 0.8) });
      // 方程式（从左往右写出）
      let E = null;
      if (a1 > 0){
        const eg = S(g, "g", {});
        E = equation(eg, EX, Y.eq, b.sp, b.R.cond, 30, 960 - EX - 40, { hl: a2 > 0 ? [b.ki, b.ti] : [] });
        if (a1 < 1){ const id = JY.uid("rev"), cp = S(S(g, "defs", {}), "clipPath", { id }); S(cp, "rect", { x: 0, y: 0, width: EX - 4 + (E.w + 20) * ease(a1), height: 600 }); eg.setAttribute("clip-path", `url(#${id})`); }
      }
      // 相关量与已知、未知量（与化学式中心对齐；挤的时候左右错开一点）
      if (E){
        const cK = E.cx[b.ki], cT = E.cx[b.ti], left = b.ki < b.ti;
        const qK = `${num(b.m, 2)} ${b.u}`, gap = Math.abs(cT - cK), need = (qK.length * 12 + 16) / 2 + 12;
        const push = Math.max(0, need - gap) / 2, xK = cK + (left ? -push : push), xT = cT + (left ? push : -push);
        if (a2 > 0){ const o = sub(a2, 0, 0.6);
          T(g, cK, Y.rel, b.relK, { size: 24, anchor: "middle", fill: "main", halo: false, opacity: o });
          T(g, cT, Y.rel, b.relT, { size: 24, anchor: "middle", fill: "main", halo: false, opacity: sub(a2, 0.3, 0.9) }); }
        if (a3 > 0){
          T(g, xK, Y.qty, qK, { size: 24, anchor: "middle", fill: "key", halo: false, opacity: sub(a3, 0, 0.6) });
          T(g, xT, Y.qty, "`x`", { size: 24, anchor: "middle", fill: "key", halo: false, opacity: sub(a3, 0.3, 0.9) }); }
        // 相对分子质量（右侧小卡片）
        if (a2 > 0){ const gc = S(g, "g", { opacity: sub(a2, 0.4, 1) }), x0 = 600, y0 = 350;
          S(gc, "rect", { x: x0, y: y0, width: 336, height: 118, rx: 10, fill: "soft" });
          const elem = [b.K, b.Tg].some(q => atoms(q.f).length === 1 && atoms(q.f)[0][1] === 1);
          T(gc, x0 + 16, y0 + 30, elem ? "相对分子（原子）质量" : "相对分子质量", { size: 18, fill: "aux", halo: false });
          [b.K, b.Tg].sort((p, q) => b.sp.indexOf(p) - b.sp.indexOf(q)).forEach((q, i) => T(gc, x0 + 16, y0 + 66 + i * 34, mrExpr(q.f), { size: 19, halo: false }));
        }
      }
      // 比例式：按方程式里的先后，上下对应
      const F = b.first === b.ki ? [b.K, b.Tg] : [b.Tg, b.K], rv = q => b.rel(q), qv = q => q === b.K ? `${num(b.m, 2)} ${b.u}` : "`x`";
      const fw = (t1, t2) => Math.max(t1.replace(/[`_^{}]/g, "").length, t2.replace(/[`_^{}]/g, "").length) * 13 + 14;
      if (a4 > 0){ const gg = S(g, "g", { opacity: sub(a4, 0, 0.6) });
        const w1 = fw(rv(F[0]), rv(F[1])), w2 = fw(qv(F[0]), qv(F[1])); let x = EX;
        fracT(gg, x + w1 / 2, Y.prop, rv(F[0]), rv(F[1]), { size: 24, halo: false }); x += w1 + 14;
        T(gg, x, Y.prop + 8, "=", { size: 26, halo: false }); x += 30;
        fracT(gg, x + w2 / 2, Y.prop, qv(F[0]), qv(F[1]), { size: 24, halo: false, fill: "key" });
      }
      // 求解
      if (a5 > 0){ const gg = S(g, "g", { opacity: sub(a5, 0, 0.6) });
        let x = EX; const t1 = T(gg, x, Y.solve + 8, "`x` =", { size: 26, halo: false }); x += t1.getComputedTextLength() + 12;
        const top = `${b.relT}×${num(b.m, 2)} ${b.u}`, w = fw(top, b.relK);
        fracT(gg, x + w / 2, Y.solve, top, b.relK, { size: 24, halo: false }); x += w + 12;
        T(gg, x, Y.solve + 8, `${b.X.exact ? "=" : "≈"} ${b.X.s} ${b.u}`, { size: 26, fill: "key", weight: 600, halo: false, opacity: sub(a5, 0.4, 1) });
      }
      // 答
      if (a6 > 0){
        T(g, 50, Y.ans, `答：${verb(b)}${b.Tg.name} ${b.X.s} ${b.u}。`, { size: 25, weight: 600, fill: "ok", halo: false, opacity: sub(a6, 0, 0.6) });
        if (s === 6) pulse(g, [62, Y.ans - 9], sub(a6, 0.2, 1), "ok", 14);
      }
    }
  };
})());
