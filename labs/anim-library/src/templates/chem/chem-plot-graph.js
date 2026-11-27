/* 化学坐标图象题 —— 中考常见图象的库：按化学原理算出曲线，讲“起点、趋势、拐点、终点” */
JY.register((() => {
  const { S, T, ease, clamp, vis, sub, num, fracH, seg, poly, dot, pulse } = JY;

  const TYPES = ["dilute-acid", "dilute-base", "acid-into-base", "base-into-acid", "metal-acid-equal-metal", "metal-acid-equal-acid",
    "mixed-acid-salt-base", "mixed-base-carbonate-acid", "kmno4-solid", "kmno4-mno2", "catalyst", "saturated-add"];
  const TNAMES = ["酸溶液加水", "碱溶液加水", "向碱中滴加酸", "向酸中滴加碱", "等质量金属与足量酸", "足量金属与等量酸",
    "盐酸和氯化铜中加碱", "氢氧化钠和碳酸钠中加酸", "加热高锰酸钾·固体质量", "加热高锰酸钾·二氧化锰", "有无催化剂", "加溶质·质量分数"];
  const KEYS = ["type", "ph0", "x1", "x2", "m", "metals", "acid", "start", "S", "w0"];
  /* 金属：相对原子质量、化合价、活动性（越大越活泼）、颜色 */
  const MET = { Mg: { Ar: 24, n: 2, r: 4, col: "main" }, Al: { Ar: 27, n: 3, r: 3, col: "key" }, Zn: { Ar: 65, n: 2, r: 2, col: "ok" }, Fe: { Ar: 56, n: 2, r: 1, col: "alt" } };
  const ACT = ["Mg", "Al", "Zn", "Fe"];
  const EQM = {
    HCl: { Mg: ["Mg + 2HCl", "MgCl_{2} + H_{2}↑"], Al: ["2Al + 6HCl", "2AlCl_{3} + 3H_{2}↑"], Zn: ["Zn + 2HCl", "ZnCl_{2} + H_{2}↑"], Fe: ["Fe + 2HCl", "FeCl_{2} + H_{2}↑"] },
    H2SO4: { Mg: ["Mg + H_{2}SO_{4}", "MgSO_{4} + H_{2}↑"], Al: ["2Al + 3H_{2}SO_{4}", "Al_{2}(SO_{4})_{3} + 3H_{2}↑"], Zn: ["Zn + H_{2}SO_{4}", "ZnSO_{4} + H_{2}↑"], Fe: ["Fe + H_{2}SO_{4}", "FeSO_{4} + H_{2}↑"] } };
  /* 舞台布局：坐标图在左，“四要素”卡片在右 */
  const OX = 100, OY = 494, YT = 126, PX0 = 574, PY0 = 62, PWD = 362, PHT = 500;

  /* 3 位有效数字 */
  const F = v => { if (!isFinite(v)) return "?"; if (v === 0) return "0"; const d = clamp(2 - Math.floor(Math.log10(Math.abs(v))), 0, 4); return num(v, d); };
  const near = (v, s) => Math.abs(v - parseFloat(s.replace("−", "-"))) < 1e-9 ? "=" : "≈";
  const H = s => String(s).replace(/_\{([^}]*)\}/g, "<sub>$1</sub>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>").replace(/`([^`]*)`/g, "<i>$1</i>");
  const plainLen = s => String(s).replace(/[`{}_^]/g, "");

  function build(P){
    const t = P.type, G = k => P[k] != null;
    const M = { t, xmax: 1, ymax: 1, PW: 420, eqs: [], curves: [], ticksX: [], ticksY: [], hline: null, starts: [], turns: [], tags: [], extra: null, labels: [] };
    const curve = (f, o = {}) => { const c = { f, col: o.col || "main", c1: o.c1, c2: o.c2 == null ? o.c1 : o.c2, brk: o.brk || [] }; M.curves.push(c); return c; };
    if (t === "dilute-acid" || t === "dilute-base"){
      const acid = t === "dilute-acid", p = G("ph0") ? P.ph0 : acid ? 2 : 12, f = x => 7 - (7 - p) * Math.exp(-x / 0.36);
      Object.assign(M, { ymax: 14, heading: acid ? "向酸溶液中加水稀释" : "向碱溶液中加水稀释", xName: "加入水的质量/g", yName: "pH", hline: 7 });
      M.ticksY.push({ v: 7, text: "7", step: 0 });
      curve(f, { c1: 0.42, c2: 0.74 });
      M.starts.push({ x: 0, y: p, tick: G("ph0") ? num(p) : null });
      const xa = 0.6, ya = f(xa);
      M.tags.push({ step: 3, x: xa, y: ya, text: "越来越平", dx: 0, dy: acid ? 34 : -22, anchor: "middle" });
      M.tags.push({ step: 4, x: 0.99, y: 7, text: "无限接近 7", dx: 0, dy: acid ? -12 : 28, anchor: "end", col: "key" });
      const pp = G("ph0") ? `pH = ${num(p)}` : "pH", w = acid ? "酸" : "碱";
      M.rows = { start: [`${pp} ${acid ? "<" : ">"} 7`, `原溶液显${w}性`], trend: [`加水稀释，${w}性减弱`, `pH 逐渐${acid ? "增大" : "减小"}`],
        turn: ["没有拐点", "曲线越来越平缓"], end: ["无限接近 7", `不会等于或${acid ? "大" : "小"}于 7`] };
      M.cap = [
        `横轴是加入水的质量，纵轴是溶液的 pH。虚线 pH = 7 表示中性，下方为酸性，上方为碱性。`,
        `起点 ${pp} ${acid ? "&lt;" : "&gt;"} 7：还没加水时是${w}溶液，显${w}性。`,
        `加水稀释，${w}的浓度变小，${w}性减弱，所以 pH 逐渐<b>${acid ? "增大" : "减小"}</b>。`,
        `继续加水，pH ${acid ? "增大" : "减小"}得越来越慢，曲线越来越平，<b>没有拐点</b>。`,
        `加再多的水，溶液仍显${w}性，pH 只能<b>无限接近 7</b>，不会等于或${acid ? "大" : "小"}于 7。`,
        `看图象抓四点。本题：起点 pH ${acid ? "&lt;" : "&gt;"} 7，逐渐${acid ? "增大" : "减小"}，没有拐点，最后无限接近 7。` ];
    }
    else if (t === "acid-into-base" || t === "base-into-acid"){
      const intoBase = t === "acid-into-base", p0 = G("ph0") ? P.ph0 : intoBase ? 13 : 1, pe = intoBase ? clamp(14 - p0, 1, 6) : clamp(14 - p0, 8, 13);
      const x1 = G("x1") ? P.x1 : 40, al = 3.5, h = u => (1 - Math.exp(-al * u)) / (1 - Math.exp(-al));
      const f = x => x <= x1 ? 7 + (p0 - 7) * h((x1 - x) / x1) : 7 + (pe - 7) * (1 - Math.exp(-al * (x - x1) / x1));
      const add = intoBase ? "稀盐酸" : "氢氧化钠溶液";
      Object.assign(M, { xmax: 2 * x1, ymax: 14, heading: intoBase ? "向氢氧化钠溶液中滴加稀盐酸" : "向稀盐酸中滴加氢氧化钠溶液",
        xName: `加入${add}的质量/g`, yName: "pH", hline: 7 });
      M.eqs = [{ l: "NaOH + HCl", r: "NaCl + H_{2}O" }];
      M.ticksY.push({ v: 7, text: "7", step: 0 });
      curve(f, { c1: x1, brk: [x1] });
      M.starts.push({ x: 0, y: p0, tick: G("ph0") ? num(p0) : null });
      M.turns.push({ x: x1, y: 7, tickX: G("x1") ? num(x1) : null, dropX: true });
      M.tags.push({ step: 3, x: x1, y: 7, text: "恰好完全反应", dx: 12, dy: intoBase ? -12 : 28, anchor: "start", col: "key" });
      const pp = G("ph0") ? `pH = ${num(p0)}` : "pH", gt = intoBase ? ">" : "<", lt = intoBase ? "<" : ">", gH = intoBase ? "&gt;" : "&lt;", lH = intoBase ? "&lt;" : "&gt;";
      const s0 = intoBase ? "NaOH" : "HCl", s1 = intoBase ? "NaCl、HCl" : "NaCl、NaOH";
      M.rows = { start: [`${pp} ${gt} 7`, `溶质：${s0}`], trend: [`中和反应，pH ${intoBase ? "减小" : "增大"}`, `溶质：${s0}、NaCl`],
        turn: [G("x1") ? `${num(x1)} g 时 pH = 7` : "pH = 7 的点", "恰好完全反应"], end: [`${intoBase ? "盐酸" : "NaOH "}过量，pH ${lt} 7`, `溶质：${s1}`] };
      M.cap = [
        `横轴是加入${add}的质量，纵轴是溶液的 pH，虚线是 pH = 7。`,
        `起点 ${pp} ${gH} 7：还没滴加时是${intoBase ? "氢氧化钠溶液，显碱性" : "稀盐酸，显酸性"}，溶质是 ${s0}。`,
        `滴入的${intoBase ? "盐酸与 NaOH" : "NaOH 与盐酸"}发生中和反应，${intoBase ? "碱" : "酸"}性减弱，pH 逐渐${intoBase ? "减小" : "增大"}，接近 7 时变化最快。`,
        `${G("x1") ? `加入 ${num(x1)} g ${add}时` : "拐点处"} pH = 7，两者<b>恰好完全反应</b>，溶液中的溶质只有 NaCl。`,
        `继续滴加，${intoBase ? "盐酸过量，溶液显酸性" : "NaOH 过量，溶液显碱性"}，pH ${lH} 7，逐渐接近所加${add}的 pH。`,
        `看图象抓四点。本题：起点 pH ${gH} 7，逐渐${intoBase ? "减小" : "增大"}，pH = 7 处恰好中和，最后 pH ${lH} 7。` ];
    }
    else if (t === "metal-acid-equal-metal" || t === "metal-acid-equal-acid"){
      const eqM = t === "metal-acid-equal-metal", ms = ACT.filter(e => (P.metals || ["Mg", "Zn", "Fe"]).includes(e));
      const acid = P.acid || "HCl", an = acid === "HCl" ? "稀盐酸" : "稀硫酸";
      const Hs = ms.map(e => eqM ? (G("m") ? P.m : 1) * MET[e].n / MET[e].Ar : (G("m") ? P.m * 2 / (acid === "HCl" ? 73 : 98) : 1));
      const tm = ms.map((e, i) => Hs[i] / MET[e].r), tmax = Math.max(...tm), c = tmax / 0.7;
      Object.assign(M, { ymax: Math.max(...Hs) * 1.28, PW: eqM ? 352 : 420, xName: "反应时间/s", yName: "氢气的质量/g",
        heading: eqM ? `等质量的金属分别与足量的${an}反应` : `足量的金属分别与等质量、等浓度的${an}反应` });
      M.eqs = ms.map(e => ({ l: EQM[acid][e][0], r: EQM[acid][e][1] }));
      ms.forEach((e, i) => { const sl = MET[e].r * c, T1 = Hs[i] / sl;
        curve(x => Math.min(sl * x, Hs[i]), { c1: T1, brk: [T1], col: MET[e].col });
        M.turns.push({ x: T1, y: Hs[i], col: MET[e].col }); });
      M.starts.push({ x: 0, y: 0 });
      if (eqM) M.labels = ms.map((e, i) => ({ kind: "right", y: Hs[i], text: e, val: G("m") ? F(Hs[i]) + " g" : null, col: MET[e].col }));
      else { M.labels = ms.map((e, i) => ({ kind: "top", x: Hs[i] / (MET[e].r * c), y: Hs[i], text: e, col: MET[e].col }));
        if (G("m")) M.ticksY.push({ v: Hs[0], text: F(Hs[0]), step: 4 }); }
      const act = ms.join(" > "), byH = ms.slice().sort((a, b) => MET[b].n / MET[b].Ar - MET[a].n / MET[a].Ar).join(" > ");
      const cost = ms.slice().sort((a, b) => MET[b].Ar / MET[b].n - MET[a].Ar / MET[a].n).join(" > ");
      M.rows = { start: ["都从原点出发", "开始时没有氢气"], trend: ["越活泼，反应越快", `越陡：${act}`],
        turn: [eqM ? "拐点：金属反应完" : "拐点：酸反应完", "越活泼越先到拐点"],
        end: eqM ? ["之后氢气质量不变", `H_{2}：${byH}`] : ["生成氢气质量相等", `耗金属：${cost}`] };
      M.cap = [
        `横轴是反应时间，纵轴是生成氢气的质量。${eqM ? `等质量的 ${ms.join("、")} 分别与足量${an}反应` : `足量的 ${ms.join("、")} 分别与等质量、等浓度的${an}反应`}。`,
        `反应开始前没有氢气，所以每条线都从<b>原点</b>出发。`,
        `金属越活泼，反应越快，线越陡：<b>${act}</b>（按金属活动性顺序）。`,
        eqM ? `拐点表示金属已经反应完，氢气不再增加；越活泼的金属越先到达拐点。` : `拐点表示酸已经反应完，氢气不再增加；越活泼的金属越先到达拐点。`,
        eqM ? `酸足量，氢气质量 = ${fracH("化合价", "相对原子质量")} × 金属质量，所以生成氢气 <b>${byH}</b>。`
          : `酸一样多且都反应完，<b>生成的氢气一样多</b>，最后是同一条水平线。消耗金属的质量：${cost}。`,
        eqM ? `看图象抓四点：都从原点出发；越活泼线越陡；拐点处金属反应完；最后高低看生成氢气多少。`
          : `看图象抓四点：都从原点出发；越活泼线越陡；拐点处酸反应完；最后氢气一样多。` ];
    }
    else if (t === "mixed-acid-salt-base" || t === "mixed-base-carbonate-acid"){
      const cu = t === "mixed-acid-salt-base", x1 = G("x1") ? P.x1 : cu ? 40 : 50, x2 = G("x2") ? P.x2 : cu ? 120 : 150, my = G("m") ? P.m : cu ? 9.8 : 4.4;
      const f = x => x <= x1 ? 0 : x <= x2 ? my * (x - x1) / (x2 - x1) : my;
      Object.assign(M, { xmax: x2 * 1.3, ymax: my * 1.3, xName: cu ? "加入 NaOH 溶液的质量/g" : "加入稀盐酸的质量/g", yName: cu ? "沉淀的质量/g" : "二氧化碳的质量/g",
        heading: cu ? "向盐酸和氯化铜的混合溶液中滴加 NaOH 溶液" : "向 NaOH 和 Na_{2}CO_{3} 的混合溶液中滴加稀盐酸" });
      M.eqs = cu ? [{ l: "NaOH + HCl", r: "NaCl + H_{2}O" }, { l: "CuCl_{2} + 2NaOH", r: "Cu(OH)_{2}↓ + 2NaCl" }]
        : [{ l: "NaOH + HCl", r: "NaCl + H_{2}O" }, { l: "Na_{2}CO_{3} + 2HCl", r: "2NaCl + H_{2}O + CO_{2}↑" }];
      curve(f, { c1: x2, brk: [x1, x2] });
      M.starts.push({ x: 0, y: 0 });
      M.turns.push({ x: x1, y: 0, tickX: G("x1") ? num(x1) : null });
      M.turns.push({ x: x2, y: my, tickX: G("x2") ? num(x2) : null, tickY: G("m") ? num(my) : null, dropX: true, dropY: true });
      const r1 = G("x1") ? `0～${num(x1)} g` : "第一段", r2 = G("x1") && G("x2") ? `${num(x1)}～${num(x2)} g` : "第二段";
      const thing = cu ? "沉淀" : "气体";
      M.rows = { start: ["从原点开始", cu ? "还没有沉淀" : "还没有气体"],
        trend: [`${r1}：中和，无${thing}`, cu ? `${r2}：生成蓝色沉淀` : `${r2}：放出 CO_{2}`],
        turn: [`${G("x1") ? num(x1) + " g" : "拐点 1"}：${cu ? "盐酸" : "NaOH "}恰好反应完`, `${G("x2") ? num(x2) + " g" : "拐点 2"}：${cu ? "CuCl_{2}" : "Na_{2}CO_{3}"} 反应完`],
        end: [cu ? "NaOH 过量，沉淀不变" : "盐酸过量，气体不变", cu ? "溶质：NaCl、NaOH" : "溶质：NaCl、HCl"] };
      M.cap = cu ? [
        `横轴是加入 NaOH 溶液的质量，纵轴是生成沉淀的质量。原溶液里同时有 HCl 和 CuCl<sub>2</sub>。`,
        `起点在原点：还没加 NaOH 溶液，没有沉淀。`,
        `NaOH 先与盐酸中和，这段<b>没有沉淀</b>（Cu(OH)<sub>2</sub> 遇盐酸会溶解）；盐酸反应完，才生成蓝色 Cu(OH)<sub>2</sub> 沉淀。`,
        `${G("x1") ? num(x1) + " g " : "第一个拐点"}处盐酸恰好反应完，开始沉淀；${G("x2") ? num(x2) + " g " : "第二个拐点"}处 CuCl<sub>2</sub> 恰好反应完，沉淀最多${G("m") ? "（" + num(my) + " g）" : ""}。`,
        `再加 NaOH 溶液，沉淀质量<b>不再变化</b>；NaOH 过量，溶液中的溶质是 NaCl 和 NaOH。`,
        `看图象抓四点：起点为零；先平后升（先中和、后沉淀）；两个拐点是两个反应结束；最后不变。` ] : [
        `横轴是加入稀盐酸的质量，纵轴是生成二氧化碳的质量。原溶液里同时有 NaOH 和 Na<sub>2</sub>CO<sub>3</sub>。`,
        `起点在原点：还没加稀盐酸，没有气体。`,
        `盐酸先与 NaOH 中和，这段<b>没有气体</b>（CO<sub>2</sub> 会被 NaOH 吸收）；NaOH 反应完，Na<sub>2</sub>CO<sub>3</sub> 才与盐酸反应放出 CO<sub>2</sub>。`,
        `${G("x1") ? num(x1) + " g " : "第一个拐点"}处 NaOH 恰好反应完，开始产生气体；${G("x2") ? num(x2) + " g " : "第二个拐点"}处 Na<sub>2</sub>CO<sub>3</sub> 恰好反应完${G("m") ? "，共生成 CO<sub>2</sub> " + num(my) + " g" : ""}。`,
        `再加稀盐酸，气体质量<b>不再变化</b>；盐酸过量，溶液中的溶质是 NaCl 和 HCl。`,
        `看图象抓四点：起点为零；先平后升（先中和、后放气）；两个拐点是两个反应结束；最后不变。` ];
    }
    else if (t === "kmno4-solid" || t === "kmno4-mno2"){
      const solid = t === "kmno4-solid", m = G("m") ? P.m : 31.6, mf = m * 284 / 316, mo = m * 32 / 316, mM = m * 87 / 316, t1 = 0.18, t2 = 0.66;
      const q = x => x <= t1 ? 0 : x >= t2 ? 1 : 1 - Math.pow(1 - (x - t1) / (t2 - t1), 2);
      Object.assign(M, { ymax: solid ? m * 1.22 : mM * 1.3, xName: "加热时间/min", yName: solid ? "剩余固体的质量/g" : "二氧化锰的质量/g",
        heading: solid ? "加热高锰酸钾：剩余固体的质量" : "加热高锰酸钾：二氧化锰的质量" });
      M.eqs = [{ l: "2KMnO_{4}", c: "△", r: "K_{2}MnO_{4} + MnO_{2} + O_{2}↑" }];
      curve(solid ? x => m - mo * q(x) : x => mM * q(x), { c1: t2, brk: [t1, t2] });
      const gm = G("m");
      M.starts.push({ x: 0, y: solid ? m : 0, tick: solid && gm ? num(m) : null });
      M.turns.push({ x: t1, y: solid ? m : 0, tickX: "`t`_{1}" });
      M.turns.push({ x: t2, y: solid ? mf : mM, tickX: "`t`_{2}", tickY: gm ? F(solid ? mf : mM) : null, dropX: true, dropY: true });
      if (solid) M.extra = { kind: "drop", y0: m, y1: mf, x0: t1, text: gm ? `O_{2}：${F(mo)} g` : "O_{2} 的质量" };
      M.rows = solid ? { start: [gm ? `起点 = ${num(m)} g` : "起点不为零", "固体全是 KMnO_{4}"], trend: ["先不变：未达分解温度", "后减小：放出 O_{2}"],
          turn: ["`t`_{1}：开始分解", "`t`_{2}：完全分解"], end: [gm ? `保持 ${F(mf)} g，不为零` : "保持不变，不为零", "剩 K_{2}MnO_{4} 和 MnO_{2}"] }
        : { start: ["起点为零", "MnO_{2} 是生成物"], trend: ["先为零：还没分解", "后增大：生成 MnO_{2}"],
          turn: ["`t`_{1}：开始分解", "`t`_{2}：完全分解"], end: [gm ? `保持 ${F(mM)} g 不变` : "保持不变", "KMnO_{4} 已分解完"] };
      const T1 = "<i>t</i><sub>1</sub>", T2 = "<i>t</i><sub>2</sub>";
      M.cap = solid ? [
        `横轴是加热时间，纵轴是试管里剩余固体的质量。`,
        `起点<b>不在原点</b>：加热前试管里就有${gm ? " " + num(m) + " g " : ""}高锰酸钾固体。`,
        `刚开始温度没达到分解温度，质量不变；之后高锰酸钾分解放出氧气，固体质量减小。`,
        `${T1} 时开始分解；${T2} 时高锰酸钾完全分解，固体质量不再减小。`,
        `之后固体质量${gm ? "保持 " + F(mf) + " g " : ""}不变，<b>不为零</b>：剩下 K<sub>2</sub>MnO<sub>4</sub> 和 MnO<sub>2</sub>。减少的质量就是生成氧气的质量${gm ? "（" + F(mo) + " g）" : ""}。`,
        `看图象抓四点：起点不为零；先不变后减小；两个拐点是开始和结束分解；终点不为零。` ] : [
        `横轴是加热时间，纵轴是生成二氧化锰的质量。`,
        `起点为零：MnO<sub>2</sub> 是高锰酸钾分解的<b>生成物</b>，加热前没有。`,
        `温度达到分解温度前没有 MnO<sub>2</sub> 生成；之后高锰酸钾分解，MnO<sub>2</sub> 的质量逐渐增大。`,
        `${T1} 时开始分解；${T2} 时高锰酸钾完全分解，MnO<sub>2</sub> 达到最大${gm ? "（" + F(mM) + " g）" : ""}。`,
        `之后不再生成 MnO<sub>2</sub>，它的质量<b>保持不变</b>。`,
        `看图象抓四点：起点为零；先不变后增大；两个拐点是开始和结束分解；最后保持不变。` ];
    }
    else if (t === "catalyst"){
      const gm = G("m"), O = gm ? P.m * 32 / 68 : 1, ta = 0.22, tb = 0.84, e = (x, T0) => x >= T0 ? O : O * (1 - Math.pow(1 - x / T0, 2));
      Object.assign(M, { ymax: O * 1.3, xName: "反应时间/s", yName: "氧气的质量/g", heading: "等质量、等浓度的过氧化氢溶液：有无催化剂" });
      M.eqs = [{ l: "2H_{2}O_{2}", c: "MnO_{2}", r: "2H_{2}O + O_{2}↑" }];
      curve(x => e(x, ta), { c1: ta, brk: [ta], col: "key" });
      curve(x => e(x, tb), { c1: tb, brk: [tb], col: "main" });
      M.starts.push({ x: 0, y: 0 });
      M.turns.push({ x: ta, y: O, col: "key" }, { x: tb, y: O, col: "main" });
      if (gm) M.ticksY.push({ v: O, text: F(O), step: 4 });
      M.labels = [{ kind: "top", x: ta, y: O, text: "有催化剂", col: "key" }, { kind: "below", x: 0.42, y: e(0.42, tb), text: "无催化剂", col: "main" }];
      M.rows = { start: ["都从原点出发", "开始时没有氧气"], trend: ["有催化剂：快，线陡", "无催化剂：慢，线缓"],
        turn: ["拐点：H_{2}O_{2} 分解完", "有催化剂的先到"], end: ["最终氧气质量相等", "催化剂不改变生成物质量"] };
      M.cap = [
        `横轴是反应时间，纵轴是生成氧气的质量。两份过氧化氢溶液质量、浓度相同，一份加 MnO<sub>2</sub>，一份不加。`,
        `反应开始前没有氧气，两条线都从<b>原点</b>出发。`,
        `加了 MnO<sub>2</sub> 的分解得快，线陡；不加的分解得慢，线平缓。`,
        `拐点表示过氧化氢已经分解完；有催化剂的先到达拐点。`,
        `过氧化氢一样多，最终<b>生成的氧气一样多</b>${gm ? "（" + F(O) + " g）" : ""}：催化剂只改变反应速率，不改变生成物的质量。`,
        `看图象抓四点：都从原点出发；有催化剂线更陡、先到拐点；最后两条线重合。` ];
    }
    else { // saturated-add
      const st = P.start || "water", gS = G("S"), S0 = gS ? P.S : null, wsat = gS ? S0 / (100 + S0) : 0.3, gm = G("m"), Mw = gm ? P.m : 100;
      const w0 = st === "water" ? 0 : st === "sat" ? wsat : G("w0") ? P.w0 / 100 : 0.45 * wsat;
      const aSat = (wsat - w0) * Mw / (1 - wsat), xmax = st === "sat" ? 1 : aSat * 1.6;
      const f = a => 100 * (st === "sat" || a >= aSat ? wsat : (w0 * Mw + a) / (Mw + a));
      const wP = F(wsat * 100), wTxt = gS ? `${near(wsat * 100, wP)} ${wP}%` : "";
      const base = st === "water" ? `${gm ? num(Mw) + " g " : ""}水` : st === "unsat" ? `${gm ? num(Mw) + " g " : ""}不饱和溶液` : `${gm ? num(Mw) + " g " : ""}饱和溶液`;
      Object.assign(M, { xmax, ymax: wsat * 130, xName: "加入溶质的质量/g", yName: "溶质的质量分数/%", heading: `温度不变，向${gm ? " " : ""}${base}中不断加入该溶质` });
      if (st === "sat") curve(f, { c1: 0.42, c2: 0.72 });
      else curve(f, { c1: aSat, brk: [aSat] });
      M.starts.push({ x: 0, y: w0 * 100, tick: (st === "unsat" && G("w0")) ? num(P.w0) : (st === "sat" && gS) ? wP : null });
      if (st !== "sat"){
        M.turns.push({ x: aSat, y: wsat * 100, tickX: gS && gm && (st === "water" || G("w0")) ? F(aSat) : null, tickY: gS ? wP : null, dropX: true, dropY: true });
        M.tags.push({ step: 3, x: aSat, y: wsat * 100, text: "恰好饱和", dx: 10, dy: 30, anchor: "start", col: "key" });
      } else M.tags.push({ step: 3, x: 0.5, y: wsat * 100, text: "一开始就饱和，没有拐点", dx: 0, dy: 36, anchor: "middle", col: "key" });
      const startRow = st === "water" ? ["起点为零", "只有水，没有溶质"] : st === "unsat" ? [G("w0") ? `起点 = ${num(P.w0)}%` : "起点不为零", "原来就有溶质"] : [gS ? `起点 = ${wP}%` : "起点不为零", "已是饱和溶液"];
      M.rows = { start: startRow,
        trend: st === "sat" ? ["加入的溶质不溶解", "质量分数不变"] : ["溶质不断溶解", "质量分数逐渐增大"],
        turn: st === "sat" ? ["没有拐点", "一开始就饱和了"] : [gS && gm && (st === "water" || G("w0")) ? `加到 ${F(aSat)} g 时饱和` : "拐点：恰好饱和", "之后不能再溶解"],
        end: [gS ? `保持 ${wP}% 不变` : "保持不变", "饱和后不再增大"] };
      const satEq = gS ? `${fracH(num(S0) + " g", "100 g + " + num(S0) + " g")} × 100% ${wTxt}` : "";
      M.cap = [
        `横轴是加入溶质的质量，纵轴是溶液中溶质的质量分数，温度保持不变。`,
        st === "water" ? `起点为零：还没加溶质时只有水，溶质质量分数是 0。` : st === "unsat" ? `起点不为零：原来是不饱和溶液，已经有溶质${G("w0") ? "，质量分数为 " + num(P.w0) + "%" : ""}。`
          : `起点就是饱和溶液的溶质质量分数${gS ? "（" + wP + "%）" : ""}，在这个温度下已经最大。`,
        st === "sat" ? `温度不变，饱和溶液<b>不能再溶解</b>这种溶质，加进去的溶质不溶解，质量分数不变。`
          : `加入的溶质不断溶解，溶质质量分数逐渐增大，但增大得越来越慢。`,
        st === "sat" ? `这条线<b>没有拐点</b>：溶液一开始就是饱和的。` : `加到${gS && gm && (st === "water" || G("w0")) ? " " + F(aSat) + " g " : ""}时溶液<b>恰好饱和</b>，这就是拐点；之后加入的溶质不再溶解。`,
        gS ? `饱和后质量分数不再变化：${satEq}。` : `饱和后溶质质量分数不再变化，等于这个温度下饱和溶液的质量分数。`,
        st === "sat" ? `看图象抓四点：起点就是饱和时的质量分数；加入的溶质不溶解，是水平线；没有拐点；始终不变。`
          : `看图象抓四点：起点（有没有溶质）、趋势（溶解就增大）、拐点（恰好饱和）、终点（饱和后不变）。` ];
    }
    return M;
  }

  function problem(P){
    for (const k of Object.keys(P)) if (!KEYS.includes(k)) return `不认识的参数“${k}”。可用的参数：${KEYS.join("、")}。`;
    const t = P.type, G = k => P[k] != null;
    if ((t === "dilute-acid" || t === "base-into-acid") && G("ph0") && P.ph0 > 6.5) return `${t === "dilute-acid" ? "向酸溶液中加水" : "向酸中滴加碱"}：起始溶液是酸，ph0 应小于 7，现在是 ${num(P.ph0)}。起始是碱溶液请改用 ${t === "dilute-acid" ? "dilute-base" : "acid-into-base"}。`;
    if ((t === "dilute-base" || t === "acid-into-base") && G("ph0") && P.ph0 < 7.5) return `${t === "dilute-base" ? "向碱溶液中加水" : "向碱中滴加酸"}：起始溶液是碱，ph0 应大于 7，现在是 ${num(P.ph0)}。起始是酸溶液请改用 ${t === "dilute-base" ? "dilute-acid" : "base-into-acid"}。`;
    if (t.startsWith("metal-") && G("metals")){
      const a = P.metals;
      if (!Array.isArray(a) || a.length < 2 || a.length > 4) return `metals 必须是 2~4 种金属组成的数组，如 ["Mg","Zn","Fe"]。`;
      for (const e of a){ if (e === "Cu" || e === "Ag") return `${e} 排在氢后面，不能与稀盐酸、稀硫酸反应放出氢气，不能画在这张图里。metals 只能从 Mg、Al、Zn、Fe 中选。`;
        if (!MET[e]) return `metals 里的“${e}”不认识。只能从 Mg、Al、Zn、Fe 中选，如 ["Mg","Zn","Fe"]。`; }
      if (new Set(a).size !== a.length) return `metals 里有重复的金属，请每种只写一次。`;
    }
    if (t.startsWith("mixed-")){
      const cu = t === "mixed-acid-salt-base", x1 = G("x1") ? P.x1 : cu ? 40 : 50, x2 = G("x2") ? P.x2 : cu ? 120 : 150;
      if (x2 <= x1) return `x1（开始${cu ? "产生沉淀" : "产生气体"}时加入的质量）= ${num(x1)}，必须小于 x2（反应结束时）= ${num(x2)}。`;
      if (x1 < 0.08 * x2 || x2 - x1 < 0.08 * x2) return `x1 = ${num(x1)}、x2 = ${num(x2)} 相差太悬殊，图上分不出两段。请让 x1 在 x2 的 8%～92% 之间。`;
      if (G("m")){ const w = (cu ? P.m * 80 / 98 : P.m * 73 / 44) / (x2 - x1) * 100, lim = cu ? 50 : 37;
        if (w > lim) return `按这组数，所加${cu ? " NaOH 溶液" : "稀盐酸"}的溶质质量分数要达到 ${F(w)}%，不可能。请检查 m（${cu ? "沉淀" : "气体"}的最大质量）和 x1、x2。`; }
    }
    if (t === "saturated-add" && (P.start || "water") === "unsat" && G("w0") && G("S")){
      const ws = P.S / (100 + P.S) * 100;
      if (P.w0 >= ws - 0.05) return `溶解度 ${num(P.S)} g 时，饱和溶液的溶质质量分数只有 ${F(ws)}%，不饱和溶液的 w0 = ${num(P.w0)}% 必须比它小。若原溶液已饱和，请把 start 设为 "sat"。`;
    }
    return null;
  }

  /* 一维标签排布：pos 中心，size 宽（或高），在 [lo, hi] 内保持次序、互相间隔 gap */
  function spread(items, lo, hi, gap){
    const a = items.map((it, i) => ({ i, p: it.pos, s: it.size })).sort((u, v) => u.p - v.p);
    for (let j = 0; j < a.length; j++){ const min = j ? a[j - 1].p + (a[j - 1].s + a[j].s) / 2 + gap : lo + a[j].s / 2; if (a[j].p < min) a[j].p = min; }
    for (let j = a.length - 1; j >= 0; j--){ const max = j < a.length - 1 ? a[j + 1].p - (a[j + 1].s + a[j].s) / 2 - gap : hi - a[j].s / 2; if (a[j].p > max) a[j].p = max; }
    const out = []; a.forEach(o => out[o.i] = o.p); return out;
  }
  const estW = (s, size) => { let w = 0; for (const ch of plainLen(s)) w += /[一-鿿％：，（）～]/.test(ch) ? size : size * 0.56; return w; };
  const tlen = t => { try { return t.getComputedTextLength(); } catch (e){ return 0; } };
  /* 一行文字，超过 maxW 就缩小字号（不小于 15） */
  function fitT(g, x, y, s, maxW, o){
    let size = o.size || 18, t = T(g, x, y, s, { ...o, size }); const w = tlen(t);
    if (w > maxW){ t.remove(); size = Math.max(15, Math.floor(size * maxW / w * 10) / 10); t = T(g, x, y, s, { ...o, size }); }
    return t;
  }
  /* 化学方程式：左边 + 双线等号（上写条件）+ 右边；从 x 开始，宽度不超过 maxW */
  function eqn(g, x, y, e, size, maxW, op){
    const draw = sz => { const gg = S(g, "g", { opacity: op }); let cx = x;
      const l = T(gg, cx, y, e.l, { size: sz, halo: false }); cx += tlen(l) + 7;
      const cs = Math.max(15, sz * 0.78); let cw = 0;
      if (e.c){ const ct = T(gg, 0, 0, e.c, { size: cs, halo: false }); cw = tlen(ct); ct.remove(); }
      const ew = Math.max(sz * 1.6, cw + 10);
      S(gg, "line", { x1: cx, y1: y - sz * 0.42, x2: cx + ew, y2: y - sz * 0.42, stroke: "ink", "stroke-width": 1.7 });
      S(gg, "line", { x1: cx, y1: y - sz * 0.2, x2: cx + ew, y2: y - sz * 0.2, stroke: "ink", "stroke-width": 1.7 });
      if (e.c) T(gg, cx + ew / 2, y - sz * 0.6, e.c, { size: cs, anchor: "middle", halo: false });
      cx += ew + 7; const r = T(gg, cx, y, e.r, { size: sz, halo: false }); cx += tlen(r);
      return { gg, w: cx - x }; };
    let d = draw(size);
    if (d.w > maxW){ d.gg.remove(); d = draw(Math.max(15, Math.floor(size * maxW / d.w * 10) / 10)); }
    return d;
  }

  /* 曲线的一段 [a, b]（横坐标），progress 画出前一部分 */
  function piece(g, c, sx, sy, a, b, prog){
    if (prog <= 0 || b <= a + 1e-12) return;
    const e = a + (b - a) * clamp(prog, 0, 1), n = 140, xs = [];
    for (let i = 0; i <= n; i++) xs.push(a + (e - a) * i / n);
    c.brk.forEach(x => { if (x > a && x < e) xs.push(x); });
    xs.sort((u, v) => u - v);
    poly(g, xs.map(x => [sx(x), sy(c.f(x))]), { close: false, stroke: c.col, width: 3.6 });
  }

  return {
    id: "chem-plot-graph", subject: "化学", module: "通用画图", title: "化学坐标图象题",
    desc: "中考化学图象题的通用库：按 type 画出 pH 变化、金属与酸、混合溶液中先后反应、加热高锰酸钾、催化剂、加溶质等 12 种曲线，拐点由参数算出，逐步讲起点、趋势、拐点、终点。题目里有这类坐标图时选它。",
    kps: ["酸碱中和反应的 pH 变化图象", "金属与酸反应的氢气质量图象", "混合溶液中反应的先后顺序", "质量守恒与固体质量变化图象", "催化剂的作用", "饱和溶液与溶质质量分数"],
    params: [
      { key: "type", label: "图象类型", values: TYPES, names: TNAMES },
      { key: "ph0", label: "起始 pH（4 种 pH 图）", min: 0.5, max: 13.5, step: 0.5, optional: true },
      { key: "x1", label: "拐点 1 横坐标/g（滴加、混合溶液）", min: 5, max: 200, step: 5, optional: true },
      { key: "x2", label: "拐点 2 横坐标/g（混合溶液）", min: 10, max: 400, step: 5, optional: true },
      { key: "m", label: "质量 m/g（含义见说明）", min: 0.1, max: 100, step: 0.1, optional: true },
      { key: "metals", label: "金属", type: "json", optional: true, desc: "金属类图象用：2~4 种金属的数组，从 \"Mg\" \"Al\" \"Zn\" \"Fe\" 中选，如 [\"Mg\",\"Zn\",\"Fe\"]。不填默认 Mg、Zn、Fe" },
      { key: "acid", label: "酸（金属类）", values: ["HCl", "H2SO4"], names: ["稀盐酸", "稀硫酸"], optional: true },
      { key: "start", label: "起始物（加溶质）", values: ["water", "unsat", "sat"], names: ["水", "不饱和溶液", "饱和溶液"], optional: true },
      { key: "S", label: "溶解度 S/g（加溶质）", min: 1, max: 250, step: 0.5, optional: true },
      { key: "w0", label: "起始质量分数 %（不饱和溶液）", min: 0.5, max: 70, step: 0.5, optional: true } ],
    presets: [
      { name: "向碱中滴加酸", p: { type: "acid-into-base", ph0: 13, x1: 40 } },
      { name: "向酸中滴加碱", p: { type: "base-into-acid", ph0: 1, x1: 20 } },
      { name: "酸溶液加水", p: { type: "dilute-acid", ph0: 2 } },
      { name: "碱溶液加水", p: { type: "dilute-base", ph0: 12 } },
      { name: "等质量金属与足量酸", p: { type: "metal-acid-equal-metal", metals: ["Mg", "Al", "Zn", "Fe"], m: 2.4, acid: "H2SO4" } },
      { name: "足量金属与等量酸", p: { type: "metal-acid-equal-acid", metals: ["Mg", "Zn", "Fe"], m: 7.3, acid: "HCl" } },
      { name: "盐酸和氯化铜中加碱", p: { type: "mixed-acid-salt-base", x1: 40, x2: 120, m: 9.8 } },
      { name: "氢氧化钠和碳酸钠中加酸", p: { type: "mixed-base-carbonate-acid", x1: 50, x2: 150, m: 4.4 } },
      { name: "加热高锰酸钾的固体质量", p: { type: "kmno4-solid", m: 31.6 } },
      { name: "加热高锰酸钾的二氧化锰", p: { type: "kmno4-mno2", m: 31.6 } },
      { name: "有无催化剂", p: { type: "catalyst", m: 6.8 } },
      { name: "向水中加溶质", p: { type: "saturated-add", start: "water", S: 36, m: 100 } },
      { name: "填错的例子（酸溶液 pH 写成 9）", bad: true, p: { type: "dilute-acid", ph0: 9 } } ],
    validate(P){ return problem(P); },
    stepNames: ["坐标轴", "起点", "变化趋势", "拐点", "终点", "小结"],
    dur: [1300, 1400, 2400, 1700, 1700, 1500],
    caption(P, s){ const M = build(P); return M.cap[s]; },
    draw(g, P, s, k){
      const M = build(P), PW = M.PW, PH = OY - YT;
      const sx = x => OX + x / M.xmax * PW, sy = y => OY - y / M.ymax * PH;
      const A = [0, 1, 2, 3, 4, 5].map(i => vis(s, k, i));
      fitT(g, 24, 40, M.heading, 920, { size: 27, fill: "main", weight: 600, halo: false });

      /* ---- 坐标轴 ---- */
      const ax = ease(sub(A[0], 0, 0.6));
      JY.arrow(g, OX - 8, OY, OX + (PW + 26) * ax, OY, "ink", 2.4);
      JY.arrow(g, OX, OY + 8, OX, OY - (OY - 92) * ax, "ink", 2.4);
      const an = sub(A[0], 0.4, 1);
      T(g, OX - 9, OY + 22, "O", { size: 18, anchor: "end", opacity: an });
      T(g, OX + 12, 104, M.yName, { size: 19, opacity: an });
      T(g, OX + PW + 24, OY + 54, M.xName, { size: 19, anchor: "end", opacity: an });
      if (M.hline != null){
        seg(g, [OX, sy(M.hline)], [OX + PW, sy(M.hline)], { color: "aux", width: 2, dash: "8 6", progress: ease(sub(A[0], 0.5, 1)) });
      }

      /* ---- 刻度标注（位置一次排好，各步只控制显隐） ---- */
      const tx = [], ty = [];
      M.ticksX.forEach(o => tx.push(o)); M.ticksY.forEach(o => ty.push(o));
      M.starts.forEach(o => { if (o.tick) ty.push({ v: o.y, text: o.tick, step: 1 }); });
      M.turns.forEach(o => { if (o.tickX) tx.push({ v: o.x, text: o.tickX, step: 3 }); if (o.tickY) ty.push({ v: o.y, text: o.tickY, step: 3 }); });
      const ux = []; tx.forEach(o => { if (!ux.some(u => Math.abs(u.v - o.v) < 1e-9)) ux.push(o); });
      const uy = []; ty.forEach(o => { const d = uy.find(u => Math.abs(u.v - o.v) < 1e-9); if (!d) uy.push(o); else d.step = Math.min(d.step, o.step); });
      const px = spread(ux.map(o => ({ pos: sx(o.v), size: estW(o.text, 17) })), OX + 16, OX + PW + 20, 10);
      const py = spread(uy.map(o => ({ pos: sy(o.v), size: 18 })), YT - 20, OY - 18, 4);
      ux.forEach((o, i) => { const a = A[o.step]; if (a <= 0) return;
        S(g, "line", { x1: sx(o.v), y1: OY, x2: sx(o.v), y2: OY - 5, stroke: "ink", "stroke-width": 1.6, opacity: a });
        T(g, px[i], OY + 24, o.text, { size: 17, anchor: "middle", opacity: sub(a, 0.3, 1) }); });
      uy.forEach((o, i) => { const a = A[o.step]; if (a <= 0) return;
        S(g, "line", { x1: OX, y1: sy(o.v), x2: OX + 5, y2: sy(o.v), stroke: "ink", "stroke-width": 1.6, opacity: a });
        T(g, OX - 9, py[i] + 6, o.text, { size: 17, anchor: "end", opacity: sub(a, 0.3, 1) }); });

      /* ---- 拐点处的虚线（第 4 步） ---- */
      if (A[3] > 0) M.turns.forEach(o => {
        const p = ease(sub(A[3], 0, 0.6));
        if (o.dropX && o.y > 1e-9) seg(g, [sx(o.x), sy(o.y)], [sx(o.x), OY], { color: "aux", width: 2, dash: "6 6", progress: p });
        if (o.dropY && o.x > 1e-9) seg(g, [sx(o.x), sy(o.y)], [OX, sy(o.y)], { color: "aux", width: 2, dash: "6 6", progress: p }); });
      /* 加热高锰酸钾：固体减少的质量 = 氧气的质量（终点一步） */
      if (M.extra && A[4] > 0){
        const e = M.extra, o = sub(A[4], 0.3, 1), xr = sx(0.9), y0 = sy(e.y0), y1 = sy(e.y1);
        seg(g, [sx(e.x0), y0], [xr + 10, y0], { color: "aux", width: 2, dash: "6 6", opacity: o });
        JY.arrow(g, xr, (y0 + y1) / 2, xr, y0 + 1, "key", 2, { head: 8, opacity: o }); JY.arrow(g, xr, (y0 + y1) / 2, xr, y1 - 1, "key", 2, { head: 8, opacity: o });
        T(g, xr - 8, (y0 + y1) / 2 + 6, e.text, { size: 17, anchor: "end", fill: "key", weight: 600, opacity: o });
      }

      /* ---- 曲线：趋势一步画到拐点，拐点一步（少数类型）接着画，终点一步画完 ---- */
      M.curves.forEach((c, i) => {
        const lag = M.curves.length > 1 ? i * 0.12 : 0, p2 = ease(sub(A[2], lag, Math.min(1, 0.6 + lag + 0.28)));
        piece(g, c, sx, sy, 0, c.c1, p2);
        piece(g, c, sx, sy, c.c1, c.c2, ease(A[3]));
        piece(g, c, sx, sy, c.c2, M.xmax, ease(sub(A[4], 0, 0.7)));
      });

      /* ---- 曲线名称 ---- */
      if (M.labels.length && A[2] > 0){
        const op = sub(A[2], 0.6, 1);
        const right = M.labels.filter(l => l.kind === "right");
        if (right.length){
          const ys = spread(right.map(l => ({ pos: sy(l.y), size: 20 })), YT - 10, OY - 14, 3);
          right.forEach((l, i) => {
            if (Math.abs(ys[i] - sy(l.y)) > 2) seg(g, [OX + PW + 2, sy(l.y)], [OX + PW + 8, ys[i]], { color: l.col, width: 1.6, opacity: op });
            const nt = T(g, OX + PW + 10, ys[i] + 6, l.text, { size: 19, fill: l.col, weight: 600, opacity: op });
            if (l.val && A[4] > 0) T(g, OX + PW + 16 + tlen(nt), ys[i] + 6, l.val, { size: 16, fill: l.col, opacity: sub(A[4], 0.5, 1) }); });
        }
        const top = M.labels.filter(l => l.kind === "top");
        if (top.length){
          const xs = spread(top.map(l => ({ pos: sx(l.x), size: estW(l.text, 18) })), OX + 30, OX + PW, 8);
          top.forEach((l, i) => { const y = sy(l.y) - 14;
            if (Math.abs(xs[i] - sx(l.x)) > 3) seg(g, [sx(l.x), sy(l.y) - 3], [xs[i], y + 3], { color: l.col, width: 1.4, opacity: op });
            T(g, xs[i], y - 2, l.text, { size: 18, fill: l.col, weight: 600, anchor: "middle", opacity: op }); });
        }
        M.labels.filter(l => l.kind === "below").forEach(l => T(g, sx(l.x) + 10, sy(l.y) + 30, l.text, { size: 18, fill: l.col, weight: 600, opacity: op }));
      }

      /* ---- 起点、拐点 ---- */
      if (A[1] > 0) M.starts.forEach(o => { const p = [sx(o.x), sy(o.y)]; dot(g, p, { r: 6 * Math.min(1, A[1] * 2), color: "key" }); if (s === 1) pulse(g, p, A[1], "key", 8); });
      if (A[3] > 0) M.turns.forEach(o => { const p = [sx(o.x), sy(o.y)]; dot(g, p, { r: 5.5 * Math.min(1, A[3] * 2), color: o.col || "key" }); if (s === 3) pulse(g, p, A[3], o.col || "key", 8); });
      M.tags.forEach(o => { const a = A[o.step]; if (a <= 0) return;
        T(g, sx(o.x) + o.dx, sy(o.y) + o.dy, o.text, { size: 17, anchor: o.anchor, fill: o.col || "ink", weight: 600, opacity: sub(a, 0.3, 1) }); });

      /* ---- 右侧：反应 + 四要素 ---- */
      S(g, "rect", { x: PX0, y: PY0, width: PWD, height: PHT, rx: 12, fill: "soft" });
      let y = PY0 + 14;
      if (M.eqs.length){
        const es = M.eqs.length > 2 ? 17 : 19, lh = es + 15;
        M.eqs.forEach((e, i) => eqn(g, PX0 + 16, y + es + 4 + i * lh, e, es, PWD - 32, sub(A[0], 0.3, 1)));
        y += M.eqs.length * lh + 12;
        S(g, "line", { x1: PX0 + 14, y1: y, x2: PX0 + PWD - 14, y2: y, stroke: "grid", "stroke-width": 2 });
        y += 14;
      } else y += 6;
      const rowDef = [["起点", "start", 1], ["趋势", "trend", 2], ["拐点", "turn", 3], ["终点", "end", 4]];
      const gap = M.eqs.length > 2 ? 10 : 16;
      rowDef.forEach(([name, key, st]) => {
        const lines = M.rows[key], cur = s === st || (s === 5), on = A[st];
        const hl = s === 5 ? sub(A[5], 0, 0.5) : 0;
        S(g, "rect", { x: PX0 + 14, y, width: 56, height: 30, rx: 7, fill: on > 0 && (s === st || s === 5) ? "keyS" : "bg", stroke: on > 0 && cur ? "key" : "aux", "stroke-width": 1.6 });
        T(g, PX0 + 42, y + 21, name, { size: 18, anchor: "middle", weight: 600, fill: on > 0 && cur ? "key" : on > 0 ? "ink" : "aux", halo: false, opacity: s === 5 ? 1 : null });
        if (on > 0) lines.forEach((ln, j) => fitT(g, PX0 + 82, y + 21 + j * 26, ln, PWD - 94, { size: 18, halo: false, opacity: sub(on, j * 0.3, 0.5 + j * 0.3), fill: j === 0 ? "ink" : "ink" }));
        if (hl > 0 && hl < 1) pulse(g, [PX0 + 42, y + 15], hl, "key", 10);
        y += Math.max(30, lines.length * 26) + gap;
      });
      if (A[5] > 0){
        const by = Math.min(PY0 + PHT - 58, y + 4), o = A[5];
        S(g, "rect", { x: PX0 + 14, y: by, width: PWD - 28, height: 44, rx: 8, fill: "bg", stroke: "key", "stroke-width": 2, opacity: o });
        fitT(g, PX0 + PWD / 2, by + 29, "看图象：起点 → 趋势 → 拐点 → 终点", PWD - 48, { size: 20, anchor: "middle", fill: "key", weight: 600, halo: false, opacity: o });
      }
    }
  };
})());
