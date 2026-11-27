/* 化学方程式的配平：解析化学式 → 数原子 → 找不相等 → 解出最小整数系数 → 再数一遍、改等号 → 标条件和 ↑↓ */
JY.register((() => {
  const { S, T, ease, easeOut, lerp, vis, sub, pulse } = JY;
  const ELEM = new Set(("H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr " +
    "Rb Sr Y Zr Nb Mo Ag Cd In Sn Sb Te I Xe Cs Ba La W Pt Au Hg Tl Pb Bi").split(" "));

  /* ---------- 解析化学式：支持括号和结晶水（CuSO4·5H2O） ---------- */
  function parse(f){
    if (typeof f !== "string" || !f.trim()) return { error: "化学式必须是非空字符串" };
    const s = f.replace(/\s+/g, ""), counts = {}, order = [];
    if (!/^[A-Za-z0-9()·.•]+$/.test(s)) return { error: `“${f}”里有不认识的符号（只能用元素符号、数字、括号和结晶水的“·”）` };
    const parts = s.split(/[·.•]/);
    for (let pi = 0; pi < parts.length; pi++){
      let p = parts[pi], mult = 1;
      if (pi > 0){ const m = p.match(/^(\d+)/); if (m){ mult = +m[1]; p = p.slice(m[1].length); } }
      if (!p) return { error: `“${f}”的结晶水部分是空的` };
      let i = 0;
      const group = depth => {
        const c = {};
        while (i < p.length){
          const ch = p[i];
          if (ch === "("){ i++; const inner = group(depth + 1); if (inner.error) return inner; if (p[i] !== ")") return { error: `“${f}”的括号没有配对` }; i++;
            const n = readNum(); if (n === 0) return { error: `“${f}”括号后面的数字不能是 0` };
            for (const e in inner) c[e] = (c[e] || 0) + inner[e] * n; continue; }
          if (ch === ")"){ if (depth === 0) return { error: `“${f}”的括号没有配对` }; return c; }
          if (/[A-Z]/.test(ch)){ let sym = ch; i++; if (i < p.length && /[a-z]/.test(p[i])){ sym += p[i]; i++; }
            if (!ELEM.has(sym)) return { error: `“${f}”里的“${sym}”不是元素符号（注意大小写，如 Cl、Mn、Cu）` };
            const n = readNum(); if (n === 0) return { error: `“${f}”里的下标不能是 0` };
            c[sym] = (c[sym] || 0) + n; if (!order.includes(sym)) order.push(sym); continue; }
          return { error: /[a-z]/.test(ch) ? `“${f}”里的“${ch}”应该大写（元素符号首字母大写）` : `“${f}”的写法不对` };
        }
        if (depth > 0) return { error: `“${f}”的括号没有配对` };
        return c;
      };
      const readNum = () => { let d = ""; while (i < p.length && /\d/.test(p[i])) d += p[i++]; return d ? +d : 1; };
      const c = group(0); if (c.error) return c;
      if (!Object.keys(c).length) return { error: `“${f}”里没有元素符号` };
      for (const e in c) counts[e] = (counts[e] || 0) + c[e] * mult;
    }
    return { counts, order };
  }

  /* ---------- 解线性方程组（分数运算），求最小正整数系数 ---------- */
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b){ [a, b] = [b, a % b]; } return a; };
  const fr = (n, d = 1) => { if (d < 0){ n = -n; d = -d; } const g = gcd(n, d) || 1; return [n / g, d / g]; };
  const fsub = (a, b) => fr(a[0] * b[1] - b[0] * a[1], a[1] * b[1]), fmul = (a, b) => fr(a[0] * b[0], a[1] * b[1]), fdiv = (a, b) => fr(a[0] * b[1], a[1] * b[0]);
  function nullspace(A, n){
    const M = A.map(r => r.map(v => fr(v))), piv = []; let row = 0;
    for (let c = 0; c < n && row < M.length; c++){
      let r = row; while (r < M.length && M[r][c][0] === 0) r++;
      if (r === M.length) continue;
      [M[row], M[r]] = [M[r], M[row]];
      const pv = M[row][c]; M[row] = M[row].map(v => fdiv(v, pv));
      for (let i = 0; i < M.length; i++) if (i !== row && M[i][c][0] !== 0){ const f = M[i][c]; M[i] = M[i].map((v, j) => fsub(v, fmul(f, M[row][j]))); }
      piv.push(c); row++;
    }
    const free = []; for (let c = 0; c < n; c++) if (!piv.includes(c)) free.push(c);
    if (free.length !== 1) return { nullity: free.length };
    const x = Array(n).fill(null).map(() => fr(0)); x[free[0]] = fr(1);
    piv.forEach((c, i) => { x[c] = fr(-M[i][free[0]][0], M[i][free[0]][1]); });
    const L = x.reduce((l, v) => l * v[1] / gcd(l, v[1]), 1);
    let v = x.map(q => q[0] * L / q[1]); const g = v.reduce((a, b) => gcd(a, b), 0) || 1; v = v.map(q => q / g);
    if (v[0] < 0) v = v.map(q => -q);
    return { nullity: 1, v };
  }

  const fml = f => String(f).replace(/\s+/g, "").replace(/[.•]/g, "·").replace(/([A-Za-z)])(\d+)/g, "$1_{$2}");
  const fH = f => String(f).replace(/\s+/g, "").replace(/[.•]/g, "·").replace(/([A-Za-z)])(\d+)/g, "$1<sub>$2</sub>");
  const condText = c => !c ? "" : /^(加热|△)$/.test(c) ? "△" : String(c);

  function build(P){
    const R = P.reactants, Q = P.products;
    for (const [k, L] of [["reactants", R], ["products", Q]])
      if (!Array.isArray(L) || !L.length || L.some(x => typeof x !== "string" || !x.trim())) return { error: `“${k}”必须是化学式字符串组成的数组，如 ["P", "O2"]。` };
    if (R.length > 4 || Q.length > 4) return { error: "每一边最多 4 种物质，再多画不下。" };
    const all = [...R, ...Q];
    if (all.some(f => f.replace(/\s+/g, "").length > 14)) return { error: "化学式太长（超过 14 个字符），画不下。" };
    if (new Set(all.map(f => f.replace(/\s+/g, ""))).size < all.length) return { error: "同一种物质写了两次。每种物质只写一次。" };
    const ps = [];
    for (const f of all){ const p = parse(f); if (p.error) return { error: `化学式解析失败：${p.error}。` }; ps.push(p); }
    const els = []; ps.forEach(p => p.order.forEach(e => { if (!els.includes(e)) els.push(e); }));
    const nR = R.length, inL = e => ps.slice(0, nR).some(p => p.counts[e]), inR = e => ps.slice(nR).some(p => p.counts[e]);
    for (const e of els){
      if (!inR(e)) return { error: `两边元素种类不同：${e} 只在反应物里有，生成物里没有。请检查是否漏写了生成物。` };
      if (!inL(e)) return { error: `两边元素种类不同：${e} 只在生成物里有，反应物里没有。请检查是否漏写了反应物。` };
    }
    if (els.length > 6) return { error: "涉及的元素超过 6 种，表格画不下。" };
    const n = all.length, A = els.map(e => ps.map((p, j) => (p.counts[e] || 0) * (j < nR ? 1 : -1)));
    const ns = nullspace(A, n);
    if (ns.nullity === 0) return { error: "这些化学式配不平：找不到让两边各原子个数都相等的系数。请检查化学式有没有写错、有没有漏写物质。" };
    if (ns.nullity > 1) return { error: "系数不唯一：这样写相当于几个反应混在一起，配平方法不止一种。请只写一个反应的反应物和生成物。" };
    const bad = ns.v.findIndex(x => x <= 0);
    if (bad >= 0) return { error: `配不平：要让原子守恒，“${all[bad]}”的系数只能是 0 或负数，说明它不该写在${bad < nR ? "反应物" : "生成物"}一边。` };
    if (Math.max(...ns.v) > 40) return { error: `配出的系数太大（${ns.v.join("、")}），不像初中的反应。请检查化学式。` };
    const mk = (arr, key) => { if (arr == null) return []; if (!Array.isArray(arr) || arr.some(x => typeof x !== "string")) return { error: `“${key}”必须是化学式字符串组成的数组，如 ["O2"]。` };
      const nn = Q.map(f => f.replace(/\s+/g, "")), miss = arr.find(x => !nn.includes(x.replace(/\s+/g, "")));
      return miss ? { error: `“${key}”里的“${miss}”不在生成物里。↑、↓ 只标在生成物上。` } : arr.map(x => x.replace(/\s+/g, "")); };
    const gas = mk(P.gas, "gas"); if (gas.error) return gas;
    const pre = mk(P.precipitate, "precipitate"); if (pre.error) return pre;
    if (gas.some(x => pre.includes(x))) return { error: "同一种生成物不能既标 ↑ 又标 ↓。" };
    if (P.condition != null && (typeof P.condition !== "string" || P.condition.length > 8)) return { error: "“condition”必须是不超过 8 个字的字符串，如 \"点燃\"、\"高温\"、\"MnO2\"。" };
    const sp = all.map((f, i) => ({ f: f.replace(/\s+/g, ""), c: ns.v[i], left: i < nR, counts: ps[i].counts,
      mark: i >= nR ? (gas.includes(f.replace(/\s+/g, "")) ? "↑" : pre.includes(f.replace(/\s+/g, "")) ? "↓" : "") : "" }));
    const order = sp.map((x, i) => i).filter(i => sp[i].c > 1);
    return { sp, els, nR, order, cond: condText(P.condition) };
  }
  // 某一时刻（各物质的系数已出现与否）两边的原子数
  function tally(b, shown){
    return b.els.map(e => { let L = 0, R = 0; const xl = [], xr = [];
      b.sp.forEach((x, i) => { const a = x.counts[e] || 0; if (!a) return; const c = shown[i] ? x.c : 1, term = c > 1 ? (a > 1 ? c + "×" + a : String(c)) : String(a);
        if (x.left){ L += a * c; xl.push(term); } else { R += a * c; xr.push(term); } });
      return [e, L, R, xl.join(" + "), xr.join(" + ")]; });
  }

  /* ---------- 方程式 ---------- */
  const EY = 158, ES = 38;
  function drawEq(g, b, st){
    const gg = S(g, "g", {}); let x = 0; const marks = [];
    const put = (s, o = {}) => { const t = T(gg, x, EY, s, { size: ES, weight: 600, halo: false, ...o }); const w = t.getComputedTextLength(); return { t, w }; };
    const plus = () => { x += 14; const r = put("+", { weight: 400 }); x += r.w + 14; };
    const eqW = Math.max(78, b.cond.length * 22 + 26);
    b.sp.forEach((sp, i) => {
      if (i === b.nR){ // 中间：短线 → 等号
        x += 16; const m = st.eq, yA = EY - ES * 0.31;
        S(gg, "line", { x1: x, y1: lerp(yA, EY - ES * 0.42, m), x2: x + eqW, y2: lerp(yA, EY - ES * 0.42, m), stroke: "ink", "stroke-width": 2.6 });
        if (m > 0) S(gg, "line", { x1: x, y1: lerp(yA, EY - ES * 0.2, m), x2: x + eqW, y2: lerp(yA, EY - ES * 0.2, m), stroke: "ink", "stroke-width": 2.6, opacity: Math.min(1, m * 3) });
        if (b.cond && st.cond > 0) T(gg, x + eqW / 2, EY - ES * 0.62, fml(b.cond), { size: 21, anchor: "middle", fill: "key", weight: 600, halo: false, opacity: st.cond });
        x += eqW + 16;
      } else if (i) plus();
      if (sp.c > 1){ const p = st.coef[i]; if (p > 0){ const r = put(String(sp.c), { fill: "key", opacity: p }); x += r.w * easeOut(p) + 3 * p; marks.push([i, x]); } }
      const r = put(fml(sp.f)); const cx = x + r.w / 2; x += r.w; sp._cx = cx;
      if (sp.mark && st.mark > 0){ const r2 = put(sp.mark, { fill: "key", opacity: st.mark }); x += r2.w * easeOut(st.mark); }
    });
    const sc = Math.min(1, 900 / x), x0 = 480 - x * sc / 2;
    gg.setAttribute("transform", `translate(${x0},${EY * (1 - sc)}) scale(${sc})`);
    return { x0, sc, w: x * sc, map: v => x0 + v * sc };
  }

  return {
    id: "chem-equation-balance", subject: "化学", module: "化学方程式", title: "化学方程式的配平",
    desc: "给出反应物、生成物的化学式（可带括号），模板自己数原子并解出最小整数系数，演示配平的全过程：写化学式、列表数原子、找不相等、配系数、改等号、标条件和 ↑↓。化学式写错或配不平时拒绝并说明。",
    kps: ["化学方程式的书写步骤", "化学方程式的配平（观察法、最小公倍数法）", "质量守恒定律：反应前后原子个数相等", "反应条件与 ↑、↓ 的标注"],
    params: [
      { key: "reactants", label: "反应物", type: "json", desc: "化学式字符串数组，1~4 种，如 [\"Fe2O3\", \"CO\"]。支持括号，如 \"Ca(OH)2\"；元素符号首字母大写" },
      { key: "products", label: "生成物", type: "json", desc: "化学式字符串数组，1~4 种，如 [\"Fe\", \"CO2\"]" },
      { key: "condition", label: "反应条件", type: "json", optional: true, desc: "字符串，如 \"点燃\"、\"高温\"、\"通电\"、\"加热\"（显示为 △）、\"MnO2\"；没有就不填" },
      { key: "gas", label: "标 ↑ 的生成物", type: "json", optional: true, desc: "要标气体符号 ↑ 的生成物化学式数组，如 [\"O2\"]。反应物里有气体时生成的气体不标" },
      { key: "precipitate", label: "标 ↓ 的生成物", type: "json", optional: true, desc: "要标沉淀符号 ↓ 的生成物化学式数组，如 [\"Cu(OH)2\"]。只用于溶液中的反应" } ],
    presets: [
      { name: "磷燃烧", p: { reactants: ["P", "O2"], products: ["P2O5"], condition: "点燃" } },
      { name: "铁丝燃烧", p: { reactants: ["Fe", "O2"], products: ["Fe3O4"], condition: "点燃" } },
      { name: "电解水", p: { reactants: ["H2O"], products: ["H2", "O2"], condition: "通电", gas: ["H2", "O2"] } },
      { name: "高锰酸钾分解", p: { reactants: ["KMnO4"], products: ["K2MnO4", "MnO2", "O2"], condition: "加热", gas: ["O2"] } },
      { name: "铝与氧气反应", p: { reactants: ["Al", "O2"], products: ["Al2O3"] } },
      { name: "一氧化碳还原氧化铁", p: { reactants: ["Fe2O3", "CO"], products: ["Fe", "CO2"], condition: "高温" } },
      { name: "乙醇燃烧", p: { reactants: ["C2H5OH", "O2"], products: ["CO2", "H2O"], condition: "点燃" } },
      { name: "生成沉淀（带括号）", p: { reactants: ["CuSO4", "NaOH"], products: ["Cu(OH)2", "Na2SO4"], precipitate: ["Cu(OH)2"] } },
      { name: "填错的例子（漏写了氧气）", bad: true, p: { reactants: ["H2O2"], products: ["H2O"], condition: "MnO2" } } ],
    validate(P){ return build(P).error || null; },
    stepNames: ["写化学式", "数原子", "找不相等", "配系数", "再数一遍", "标条件和↑↓"],
    dur: (s, P) => { if (s !== 3) return 1500; const b = build(P); return b.error ? 1500 : Math.max(1500, 1000 * b.order.length); },
    caption(P, s){
      const b = build(P); if (b.error) return `<b>参数有问题，没有画图。</b>${b.error}`;
      const L = b.sp.filter(x => x.left).map(x => fH(x.f)).join("、"), R = b.sp.filter(x => !x.left).map(x => fH(x.f)).join("、");
      const t0 = tally(b, b.sp.map(() => false)), bad = t0.filter(r => r[1] !== r[2]).map(r => r[0]), t1 = tally(b, b.sp.map(() => true));
      switch (s){
        case 0: return `左边写反应物 ${L}，右边写生成物 ${R}，中间先画一条短线。`;
        case 1: return `数一数两边各种原子的个数。还没配系数，每种物质先都按 1 个算。`;
        case 2: return bad.length ? `${bad.join("、")} 原子两边个数<b>不相等</b>，不符合质量守恒定律，需要配平。` : `各种原子两边个数已经相等，这个方程式不用再配系数。`;
        case 3: return b.order.length ? `在化学式前面配上化学计量数：${b.order.map(i => b.sp[i].c + fH(b.sp[i].f)).join("、")}。<b>只能改系数，不能改化学式里的小数字</b>。`
          : `各物质的化学计量数都是 1，1 省略不写。<b>只能改系数，不能改化学式</b>。`;
        case 4: return `再数一遍：${t1.length <= 4 ? t1.map(r => `${r[0]} 原子两边都是 ${r[1]} 个`).join("，") : "每种原子两边个数都相等"}。配平了，把短线改成<b>等号</b>。`;
        default: { const g = b.sp.filter(x => x.mark === "↑").map(x => fH(x.f)), p = b.sp.filter(x => x.mark === "↓").map(x => fH(x.f));
          return `${b.cond ? `等号上方注明条件“${fH(b.cond)}”${b.cond === "△" ? "（加热）" : ""}` : "这个反应不用注明条件"}；${g.length ? `生成的气体 ${g.join("、")} 标 ↑` : ""}${g.length && p.length ? "，" : ""}${p.length ? `沉淀 ${p.join("、")} 标 ↓` : ""}${!g.length && !p.length ? "生成物不标 ↑ ↓" : ""}。化学方程式写好了。`; }
      }
    },
    draw(g, P, s, k){
      const b = build(P);
      if (b.error){ JY.errorCard(g, b.error); return; }
      const a = i => vis(s, k, i), a0 = a(0), a1 = a(1), a2 = a(2), a3 = a(3), a4 = a(4), a5 = a(5);
      T(g, 24, 38, "化学方程式的配平", { size: 27, fill: "main", weight: 600, halo: false });

      // 系数逐个出现
      const n = b.order.length, coef = b.sp.map(() => 0);
      b.order.forEach((i, j) => { coef[i] = s > 3 ? 1 : s === 3 ? sub(k, j / n, (j + 0.7) / n) : 0; });
      const eqG = S(g, "g", { opacity: 1 });
      // 化学式依次写出
      const E = drawEq(eqG, b, { coef, eq: easeOut(a4), cond: sub(a5, 0, 0.5), mark: sub(a5, 0.3, 0.8) });
      if (a0 < 1){ const id = JY.uid("rev"), cp = S(S(g, "defs", {}), "clipPath", { id }); S(cp, "rect", { x: 0, y: 0, width: E.x0 - 4 + (E.w + 12) * ease(a0), height: 600 }); eqG.setAttribute("clip-path", `url(#${id})`); }
      if (s === 3) b.order.forEach((i, j) => { const p = sub(k, j / n, (j + 0.7) / n); if (p > 0 && p < 1) pulse(g, [E.map(b.sp[i]._cx), EY - 12], p, "key", 22); });

      // —— 数原子的表格 ——
      if (a1 > 0){
        const shown = coef.map(c => c >= 0.5), rows = tally(b, shown), m = rows.length;
        const rh = Math.min(48, 260 / m), y0 = 292, X = { e: 230, L: 440, sgn: 500, R: 560 };
        const gt = S(g, "g", { opacity: sub(a1, 0, 0.4) });
        T(gt, X.e, 250, "原子", { size: 20, anchor: "middle", fill: "aux", halo: false });
        T(gt, X.L, 250, "左边", { size: 20, anchor: "middle", fill: "aux", halo: false });
        T(gt, X.R, 250, "右边", { size: 20, anchor: "middle", fill: "aux", halo: false });
        S(gt, "line", { x1: 190, y1: 262, x2: 770, y2: 262, stroke: "grid", "stroke-width": 2 });
        rows.forEach(([e, L, R, xl, xr], j) => {
          const y = y0 + j * rh, eq = L === R, ro = sub(a1, 0.2 + 0.6 * j / m, 0.4 + 0.6 * j / m);
          if (ro <= 0) return;
          const hl = s >= 4 ? 1 : a2 > 0 ? (eq ? 0 : sub(a2, 0, 0.5)) : 0;
          if (hl > 0) S(g, "rect", { x: 190, y: y - rh * 0.5 - 4, width: 580, height: rh - 4, rx: 8, fill: s >= 4 ? "okS" : "keyS", opacity: hl * ro });
          const col = a2 > 0 || s >= 4 ? (eq ? "ok" : "key") : "ink";
          T(g, X.e, y + 7, e, { size: 24, anchor: "middle", weight: 600, halo: false, opacity: ro });
          T(g, X.L, y + 7, String(L), { size: 24, anchor: "middle", fill: col, weight: 600, halo: false, opacity: ro });
          T(g, X.R, y + 7, String(R), { size: 24, anchor: "middle", fill: col, weight: 600, halo: false, opacity: ro });
          if (xl !== String(L)) T(g, X.L - 30, y + 6, xl, { size: 18, anchor: "end", fill: "aux", halo: false, opacity: ro });
          if (xr !== String(R)) T(g, X.R + 30, y + 6, xr, { size: 18, fill: "aux", halo: false, opacity: ro });
          if (a2 > 0 || s >= 4) T(g, X.sgn, y + 8, eq ? "=" : "≠", { size: 26, anchor: "middle", fill: eq ? "ok" : "key", weight: 600, halo: false, opacity: ro * (s >= 4 ? 1 : sub(a2, 0.3, 0.8)) });
        });
      }

      // —— 底部提示：每一步一句 ——
      const t0 = tally(b, b.sp.map(() => false)), bad = t0.filter(r => r[1] !== r[2]).map(r => r[0]);
      const notes = [
        null,
        ["还没配系数，每种物质先按 1 个算", "aux"],
        [bad.length ? "个数不相等的原子：" + bad.join("、") : "各原子个数已经相等", bad.length ? "key" : "ok"],
        [n ? "只在化学式前面配系数，不改化学式里的小数字" : "化学计量数都是 1（1 省略不写）", "key"],
        ["两边各原子个数都相等，短线改成等号", "ok"],
        null ];
      for (let i = 1; i <= 4; i++){ const o = sub(vis(s, k, i), 0.3, 0.8) * (1 - sub(vis(s, k, i + 1), 0, 0.3)); if (o > 0) T(g, 480, 566, notes[i][0], { size: 22, anchor: "middle", fill: notes[i][1], weight: 600, halo: false, opacity: o }); }
      if (a5 > 0){
        const gs = b.sp.filter(x => x.mark === "↑").map(x => fml(x.f)).join("、") || "无", ps = b.sp.filter(x => x.mark === "↓").map(x => fml(x.f)).join("、") || "无";
        const o = sub(a5, 0.5, 1), items = ["条件：" + (b.cond ? fml(b.cond) + (b.cond === "△" ? "（加热）" : "") : "不用注明"), "气体 ↑：" + gs, "沉淀 ↓：" + ps];
        const gg = S(g, "g", { opacity: o }); let x = 0; const ts = items.map((it, i) => { const t = T(gg, x, 566, it, { size: 21, fill: i === 0 ? "key" : "ink", weight: 600, halo: false }); x += t.getComputedTextLength() + 46; return t; });
        gg.setAttribute("transform", `translate(${480 - (x - 46) / 2},0)`);
      }
    }
  };
})());
