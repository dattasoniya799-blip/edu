/* 通用微观粒子图 —— 给“微观示意图”类题目配图。
 * 图例（2~5 种原子）+ 1~4 个容器，容器里是由小球拼成的分子（自动排成合理的形状）。
 * 反应模式：自动数原子（不守恒就拒绝）、认出单质/化合物、划去没参加反应的分子、算参加反应的个数比、判断基本反应类型、核对方程式。
 * 对比模式：数原子、认分子，判断每个容器是纯净物还是混合物。
 * 一切从 parse(P) 开始：validate、caption、draw 用同一份结果；排版不量 DOM（用估算的字宽），校验和画面一致。 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, vis, sub, pulse } = JY;

  const PALETTE = ["aH", "aO", "aC", "aN", "aCl", "main", "key", "ok", "alt", "aux", "obj"];
  // 两种外观下看起来几乎一样的颜色算同一组，同一张图里不能有两种原子同组
  const GROUP = { aH: "白色", obj: "米黄色", aO: "红色", key: "红色", aC: "深灰色", aux: "深灰色", aN: "蓝色", main: "蓝色", aCl: "绿色", ok: "绿色", alt: "紫色" };
  const LIGHT = new Set(["aH", "obj"]);
  const AUTO = ["main", "key", "ok", "alt", "obj", "aC", "aH"];
  const ELEM = { H: "氢", O: "氧", C: "碳", N: "氮", Cl: "氯", S: "硫", P: "磷", Na: "钠", Mg: "镁", Al: "铝", Fe: "铁", Cu: "铜", Zn: "锌", Ca: "钙", K: "钾",
    Ag: "银", Hg: "汞", He: "氦", Ne: "氖", Ar: "氩", Si: "硅", F: "氟", Ba: "钡", Mn: "锰", I: "碘" };
  const ECOL = { H: "aH", O: "aO", C: "aC", N: "aN", Cl: "aCl" };
  const NCOL = [["氢", "aH"], ["氧", "aO"], ["碳", "aC"], ["氮", "aN"], ["氯", "aCl"]];
  const KN = "甲乙丙丁戊己庚辛", CIRC = "①②③④", SHAPES = ["v", "line", "chain"];
  const MAXMOL = 8, D = 1.55;                                     // 一个容器最多 8 个分子；键长 = 1.55 个半径（小球略重叠）
  const Y_A = 528, Y_B = 576;                                      // 底部两行：参加反应的粒子 / 结论或方程式

  /* ---------- 文字 ---------- */
  function tw(s, size){                                            // 估算字宽（不量 DOM，宁宽勿窄）
    let w = 0; const t = String(s).replace(/`/g, "").replace(/[_^]\{([^}]*)\}/g, (m, a) => "\u0001".repeat(a.length));
    for (const ch of t){ const c = ch.charCodeAt(0);
      w += ch === "\u0001" ? 0.42 : c >= 0x2000 ? 1 : /[A-Z]/.test(ch) ? 0.72 : /[a-z0-9]/.test(ch) ? 0.55 : ch === " " ? 0.28 : 0.62; }
    return w * size;
  }
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  function chemT(s){                                               // H2O → H_{2}O，Cu2+ → Cu^{2+}；已写了 _{ } 的不动
    s = String(s); if (/[_^]\{/.test(s)) return s;
    return s.replace(/([A-Za-z)\]])(\d*)([+\-−])(?=$|[\s，。、；：）)\]])/g, (m, a, d, g) => a + "^{" + d + (g === "+" ? "+" : "−") + "}")
      .replace(/([A-Za-z)\]])(\d+)/g, "$1_{$2}");
  }
  const chemH = s => esc(chemT(s)).replace(/_\{([^}]*)\}/g, "<sub>$1</sub>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>");
  const str = v => typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
  const isObj = v => v && typeof v === "object" && !Array.isArray(v);
  const js = v => { try { return JSON.stringify(v); } catch (e){ return String(v); } };
  const gcd = (a, b) => b ? gcd(b, a % b) : a;

  /* ---------- 分子的形状（单位：原子半径）。中心原子放最后，画在最上面 ---------- */
  function geom(atoms, shape){
    const n = atoms.length, cnt = {}; atoms.forEach(a => cnt[a] = (cnt[a] || 0) + 1);
    const pol = (r, deg) => [r * Math.cos(deg * Math.PI / 180), r * Math.sin(deg * Math.PI / 180)];
    let pts, kind;
    if (n === 1){ pts = [[atoms[0], 0, 0]]; kind = "one"; }
    else if (n === 2){ pts = [[atoms[0], -D / 2, 0], [atoms[1], D / 2, 0]]; kind = "pair"; }
    else {
      let ci = -1;
      if (shape !== "chain"){
        if (n === 3) ci = Object.keys(cnt).length === 2 ? atoms.findIndex(a => cnt[a] === 1) : 1;
        else ci = atoms.findIndex(a => cnt[a] === 1);
      }
      if (ci >= 0 && !(shape === "line" && n > 3)){
        const c = atoms[ci], rest = atoms.filter((a, i) => i !== ci);
        if (n === 3){ kind = shape === "line" ? "line" : "v";
          pts = shape === "line" ? [[rest[0], -D, 0], [rest[1], D, 0], [c, 0, 0]] : [[rest[0], ...pol(D, 90 + 52)], [rest[1], ...pol(D, 90 - 52)], [c, 0, 0]]; }
        else { kind = "star"; const angs = n === 4 ? [90, 210, 330] : [45, 135, 225, 315]; pts = rest.map((a, i) => [a, ...pol(D, angs[i])]).concat([[c, 0, 0]]); }
      } else {
        let seq = atoms.slice();
        const ks = Object.keys(cnt);
        if (n === 4 && ks.length === 2 && cnt[ks[0]] === 2 && seq[0] === seq[1]){   // C2H2、H2O2 写成 [X,X,Y,Y] 时，改成 Y-X-X-Y（H 一定在两端）
          const out = ks.includes("H") ? "H" : seq[0], inn = ks.find(k => k !== out); seq = [out, inn, inn, out]; }
        kind = shape === "line" ? "line" : "chain";
        pts = seq.map((a, i) => kind === "line" ? [a, i * D, 0] : [a, i * D * Math.cos(Math.PI / 6), (i % 2) * D * 0.5]);
      }
    }
    return { pts, kind };
  }
  // 转一个角度后的点和外框（单位：半径）
  function placeMol(gm, deg){
    const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
    const pts = gm.pts.map(([a, x, y]) => [a, x * c - y * s, x * s + y * c]);
    const xs = pts.map(p => p[1]), ys = pts.map(p => p[2]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    return { pts: pts.map(([a, x, y]) => [a, x - cx, y - cy]), w: Math.max(...xs) - Math.min(...xs) + 2, h: Math.max(...ys) - Math.min(...ys) + 2 };
  }
  const ROTS = { one: [0], pair: [0, 32, -28, 62, -55, 90, 15, -12], v: [0, 22, -20, 38, -36, 180, 12, -10], line: [0, 10, -8, 18, -16, 0, 6, -5],
    star: [0, 18, -15, 30, -25, 8, -6, 12], chain: [0, 6, -6, 180, 0, 8, -8, 180] };
  const rnd = (b, i, s) => (((b * 73 + i * 37 + s * 19 + 11) * 2654435761) >>> 0) % 1000 / 1000;

  /* ---------- 方程式 ---------- */
  function countFormula(f){                                        // "Ca(OH)2" → {Ca:1,O:2,H:2}；认不出返回 null
    if (!/^(?:[A-Z][a-z]?\d*|\((?:[A-Z][a-z]?\d*)+\)\d*)+$/.test(f)) return null;
    const c = {}, re = /([A-Z][a-z]?)(\d*)|\(((?:[A-Z][a-z]?\d*)+)\)(\d*)/g; let m;
    while ((m = re.exec(f))){
      if (m[1]) c[m[1]] = (c[m[1]] || 0) + (m[2] ? +m[2] : 1);
      else { const k = m[4] ? +m[4] : 1, r2 = /([A-Z][a-z]?)(\d*)/g; let q; while ((q = r2.exec(m[3]))) c[q[1]] = (c[q[1]] || 0) + (q[2] ? +q[2] : 1) * k; }
    }
    return c;
  }
  function parseEq(s){
    s = String(s).replace(/[＝]/g, "=").replace(/＋/g, "+").replace(/\s+/g, " ").trim();
    let m = s.match(/^(.+?)={1,2}([^=]+?)={1,2}(.+)$/), left, right, cond = "";
    if (m && m[1].trim() && m[3].trim()){ left = m[1]; cond = m[2].trim(); right = m[3]; }
    else { m = s.match(/^(.+?)(?:={1,2}|→|⟶|—+>?|-+>)(.+)$/); if (!m) return { error: "方程式里要有“=”把反应物和生成物分开，如 \"2H2 + O2 = 2H2O\"；条件写在两个等号中间，如 \"2H2 + O2 =点燃= 2H2O\"。" };
      left = m[1]; right = m[2]; }
    const terms = side => side.split("+").map(t => t.trim()).filter(Boolean).map(t => { const q = t.match(/^(\d*)\s*(.*?)\s*([↑↓]?)$/); return { coef: q[1] ? +q[1] : 1, cs: q[1], f: q[2], mark: q[3] }; });
    const L = terms(left), R = terms(right);
    if (!L.length || !R.length || [...L, ...R].some(t => !t.f)) return { error: "方程式的两边都要有物质，如 \"2H2 + O2 = 2H2O\"。" };
    [...L, ...R].forEach(t => t.cnt = countFormula(t.f));
    return { L, R, cond };
  }

  /* ---------- 解析参数：全部的计算都在这里 ---------- */
  const cache = new WeakMap();
  function parse(P){
    if (P && typeof P === "object" && cache.has(P)) return cache.get(P);
    const M = parse0(P); if (P && typeof P === "object") cache.set(P, M); return M;
  }
  function parse0(P){
    const E = msg => ({ error: msg });
    // 图例
    const lg = P.legend;
    if (!Array.isArray(lg) || !lg.length) return E("“legend”（图例）必须是数组，每项形如 {\"sym\":\"A\",\"name\":\"氢原子\",\"color\":\"aH\"}。");
    if (lg.length > 5) return E(`图例里有 ${lg.length} 种原子，最多 5 种。`);
    const legend = [], bySym = {};
    for (const it of lg){
      if (!isObj(it)) return E(`图例的每一项都要写成 {"sym":"A","name":"氢原子"}，这一项写成了 ${js(it)}。`);
      const sym = str(it.sym != null ? it.sym : it.symbol != null ? it.symbol : it.id);
      if (!/^[A-Za-z]{1,2}$/.test(sym)) return E(`图例的 sym 要写 1~2 个英文字母（如 "A"、"H"、"Cl"），现在是 ${js(it.sym)}。`);
      if (bySym[sym]) return E(`图例里有两个 “${sym}”，每种原子的 sym 不能重复。`);
      const name = str(it.name != null ? it.name : it.label);
      if (name.length > 6) return E(`图例名称“${name}”太长，请不超过 6 个字（如“氢原子”）。`);
      const color = it.color == null || it.color === "" ? null : String(it.color);
      if (color && !PALETTE.includes(color)) return E(`图例颜色“${color}”不能用。可用的颜色：${PALETTE.join("、")}（也可以不写，自动配色）。`);
      const o = { sym, name, color }; legend.push(o); bySym[sym] = o;
    }
    const real = legend.every(o => ELEM[o.sym]);                     // 全是真实元素符号，才按元素自动命名、配色
    const used = new Set();
    for (const o of legend) if (o.color){ const gname = GROUP[o.color];
      if (used.has(gname)) return E(`图例里有两种原子都用了${gname}（${legend.filter(q => q.color && GROUP[q.color] === gname).map(q => q.sym + "：" + q.color).join("，")}），分不清。请换一种颜色或不写 color。`);
      used.add(gname); }
    for (const o of legend){
      if (!o.name) o.name = real ? ELEM[o.sym] + "原子" : o.sym + " 原子";
      if (!o.color){
        let c = real && ECOL[o.sym]; if (!c){ const hit = NCOL.find(([w]) => o.name.includes(w)); c = hit && hit[1]; }
        if (!c || used.has(GROUP[c])) c = AUTO.find(x => !used.has(GROUP[x]));
        o.color = c; used.add(GROUP[c]);
      }
      o.light = LIGHT.has(o.color);
    }
    const symsSorted = legend.map(o => o.sym).sort((a, b) => b.length - a.length);

    // 模式与容器
    const bx = P.boxes;
    if (!Array.isArray(bx) || !bx.length) return E("“boxes”（容器）必须是数组，每项形如 {\"title\":\"反应前\",\"molecules\":[{\"atoms\":[\"A\",\"A\"],\"n\":2}]}。");
    let mode = P.mode == null || P.mode === "" ? (bx.length === 1 ? "compare" : "reaction") : P.mode;
    if (mode !== "reaction" && mode !== "compare") return E(`mode 只能是 "reaction"（化学反应，前后对比）或 "compare"（几个容器并列比较），现在是 ${js(P.mode)}。`);
    if (mode === "reaction" && (bx.length < 2 || bx.length > 3)) return E(bx.length < 2 ? "反应模式至少要 2 个容器（反应前、反应后）。只画一个容器请写 \"mode\": \"compare\"。" : "反应模式最多 3 个容器（反应前、中间、反应后）。");
    if (mode === "compare" && bx.length > 4) return E("对比模式最多 4 个容器。");
    const nb = bx.length, boxes = [], kinds = [], byKey = {};
    const defTitle = i => mode === "compare" ? CIRC[i] : i === 0 ? "反应前" : i === nb - 1 ? "反应后" : "反应中";
    for (let bi = 0; bi < nb; bi++){
      const b = bx[bi]; if (!isObj(b)) return E(`第 ${bi + 1} 个容器要写成 {"title":"反应前","molecules":[…]}。`);
      const title = str(b.title) || defTitle(bi);
      if (title.length > 8) return E(`容器标题“${title}”太长，请不超过 8 个字。`);
      const ms = b.molecules || b.particles || b.mols;
      if (!Array.isArray(ms) || !ms.length) return E(`第 ${bi + 1} 个容器（${title}）的 molecules 必须是非空数组，每项形如 {"atoms":["A","B"],"n":2}。`);
      const inst = [], count = {};
      for (const m of ms){
        if (!isObj(m)) return E(`容器“${title}”里的每一项要写成 {"atoms":["A","B"],"n":1}，这一项写成了 ${js(m)}。`);
        let atoms = m.atoms != null ? m.atoms : m.atom;
        if (typeof atoms === "string"){                              // "H2O"、"AB2" 这样的写法：按图例里的符号拆开
          const s0 = atoms.replace(/\s+/g, ""), arr = []; let i = 0;
          while (i < s0.length){ const sy = symsSorted.find(x => s0.startsWith(x, i)); if (!sy) return E(`分子 “${atoms}” 里的 “${s0.slice(i)}” 不在图例里。图例里的原子：${legend.map(o => o.sym).join("、")}。`);
            i += sy.length; const d = s0.slice(i).match(/^\d+/); const k = d ? +d[0] : 1; if (d) i += d[0].length; if (k < 1 || k > 5) return E(`分子 “${atoms}” 写法不对。`); for (let j = 0; j < k; j++) arr.push(sy); }
          atoms = arr;
        }
        if (!Array.isArray(atoms) || !atoms.length) return E(`容器“${title}”里有一项没写 atoms（组成一个分子的原子列表，如 ["A","A","B"]）。`);
        atoms = atoms.map(a => str(a));
        const bad = atoms.find(a => !bySym[a]); if (bad != null) return E(`原子 “${bad}” 不在图例里。图例里的原子：${legend.map(o => o.sym).join("、")}。`);
        if (atoms.length > 5) return E(`一个分子最多画 5 个原子，[${atoms.join(",")}] 有 ${atoms.length} 个。`);
        const n = m.n == null ? 1 : m.n;
        if (!Number.isInteger(n) || n < 1) return E(`分子 [${atoms.join(",")}] 的个数 n 必须是正整数，现在是 ${js(m.n)}。`);
        const shape = m.shape == null || m.shape === "" ? null : String(m.shape);
        if (shape && !SHAPES.includes(shape)) return E(`shape 只能是 "v"（V 形，默认）、"line"（直线形，如二氧化碳）或 "chain"（链状，按 atoms 的顺序连），现在是 ${js(m.shape)}。`);
        const name = str(m.name); if (name.length > 6) return E(`分子名称“${name}”太长，请不超过 6 个字。`);
        const key = atoms.slice().sort((a, b) => legend.indexOf(bySym[a]) - legend.indexOf(bySym[b]) || (a < b ? -1 : 1)).join(",");
        let kd = byKey[key];
        if (!kd){ let sh = shape;
          if (!sh && real && atoms.length === 3 && (key === "C,O,O" || key === "C,S,S")) sh = "line";      // CO2、CS2 是直线形
          kd = byKey[key] = { key, atoms, shape: sh, gm: geom(atoms, sh), name: name || null, nAtoms: atoms.length,
            simple: new Set(atoms).size === 1, comp: atoms.reduce((c, a) => (c[a] = (c[a] || 0) + 1, c), {}), cnt: [], idx: -1 }; kinds.push(kd); }
        else if (name && !kd.name) kd.name = name;
        for (let j = 0; j < n; j++) inst.push({ kd });
        atoms.forEach(a => count[a] = (count[a] || 0) + n);
      }
      if (inst.length > MAXMOL) return E(`容器“${title}”里有 ${inst.length} 个分子，每个容器最多 ${MAXMOL} 个。请减少个数（可以按比例缩小）。`);
      if (b.dense != null && typeof b.dense !== "boolean") return E(`容器“${title}”的 dense 只能是 true 或 false。`);
      boxes.push({ title, inst, count, dense: b.dense === true });
    }
    kinds.forEach(kd => kd.cnt = boxes.map(b => b.inst.filter(x => x.kd === kd).length));

    // 守恒
    if (mode === "reaction"){
      for (let bi = 1; bi < nb; bi++){
        const a = boxes[0].count, b = boxes[bi].count;
        const bad = legend.filter(o => (a[o.sym] || 0) !== (b[o.sym] || 0));
        if (bad.length) return E(`原子不守恒：${bad.map(o => `${o.sym}（${o.name}）${boxes[0].title} ${a[o.sym] || 0} 个、${boxes[bi].title} ${b[o.sym] || 0} 个`).join("；")}。化学反应前后原子的种类和数目不变，请检查分子个数。`);
      }
    }
    // 要命名的分子：反应模式只看第一个和最后一个容器，对比模式看全部
    const named = kinds.filter(kd => mode === "compare" || kd.cnt[0] > 0 || kd.cnt[nb - 1] > 0);
    if (named.length > 8) return E(`一共有 ${named.length} 种分子，最多 8 种，画不下。`);
    let ki = 0; named.forEach(kd => { kd.idx = ki; if (!kd.name) kd.name = KN[ki]; ki++; });
    const names = named.map(kd => kd.name);
    if (new Set(names).size !== names.length) return E("不同的分子起了同一个名字，请检查 molecules 里的 name。");

    // 反应分析
    const A = { R: [], Pr: [], un: [], type: "" };
    if (mode === "reaction"){
      named.forEach(kd => { const a = kd.cnt[0], b = kd.cnt[nb - 1]; kd.used = Math.max(0, a - b); kd.made = Math.max(0, b - a); kd.un = Math.min(a, b);
        if (kd.used) A.R.push(kd); if (kd.made) A.Pr.push(kd); if (kd.un) A.un.push(kd); });
      A.chem = A.R.length > 0;
      if (A.chem){
        const nr = A.R.length, np = A.Pr.length, el = l => l.filter(k => k.simple).length;
        A.type = nr >= 2 && np === 1 ? "化合反应" : nr === 1 && np >= 2 ? "分解反应" : nr === 2 && np === 2 && el(A.R) === 1 && el(A.Pr) === 1 ? "置换反应" : "";
        const all = [...A.R.map(k => k.used), ...A.Pr.map(k => k.made)], g = all.reduce(gcd);
        A.ratio = all.map(x => x / g);
      }
    }

    // 箭头文字
    let arrows = P.arrows == null ? [] : typeof P.arrows === "string" ? [P.arrows] : P.arrows;
    if (!Array.isArray(arrows)) return E("“arrows” 要写成数组，每项是箭头上方的文字，如 [\"一定条件\"]。");
    arrows = arrows.map(a => str(isObj(a) ? (a.text != null ? a.text : a.label) : a));
    if (mode === "reaction" && arrows.length > nb - 1) return E(`${nb} 个容器之间只有 ${nb - 1} 个箭头，arrows 却写了 ${arrows.length} 项。`);
    const longA = arrows.find(a => a.length > 6); if (longA) return E(`箭头上的文字“${longA}”太长，请不超过 6 个字。`);

    // 方程式
    let eq = null;
    const eqs = str(P.equation);
    if (eqs && mode === "reaction"){
      if (!A.chem) return E("图中反应前后分子的种类没有变化（没有生成新分子），不是化学变化，不要填 equation。");
      if (eqs.length > 40) return E("方程式太长（超过 40 个字符），画不下。");
      eq = parseEq(eqs); if (eq.error) return E(eq.error);
      if (!eq.cond && nb === 2 && arrows[0]) eq.cond = arrows[0];
      if (eq.cond.length > 6) return E(`反应条件“${eq.cond}”太长，请不超过 6 个字。`);
      const all = [...eq.L, ...eq.R];
      if (all.length > 1 && all.map(t => t.coef).reduce(gcd) > 1) return E(`方程式的系数（${all.map(t => t.coef).join(" : ")}）没有化成最简整数比。`);
      if (all.every(t => t.cnt)){
        const tot = side => side.reduce((c, t) => { for (const e in t.cnt) c[e] = (c[e] || 0) + t.cnt[e] * t.coef; return c; }, {});
        const l = tot(eq.L), r = tot(eq.R), els = [...new Set([...Object.keys(l), ...Object.keys(r)])], bad = els.filter(e => (l[e] || 0) !== (r[e] || 0));
        if (bad.length) return E(`方程式没有配平：${bad.map(e => `${e} 原子左边 ${l[e] || 0} 个、右边 ${r[e] || 0} 个`).join("；")}。`);
        // 方程式里的化学式能和图中的分子一一对上时（图例用的就是这些元素符号），再核对系数
        const same = (c1, c2) => { const k1 = Object.keys(c1), k2 = Object.keys(c2); return k1.length === k2.length && k1.every(k => c1[k] === c2[k]); };
        const map = t => named.find(kd => same(kd.comp, t.cnt));
        if (all.every(map)){
          const wrong = eq.L.find(t => !A.R.includes(map(t))) || eq.R.find(t => !A.Pr.includes(map(t)));
          if (wrong){ const kd = map(wrong), onR = eq.R.includes(wrong);
            return E(`方程式里的 ${wrong.f} 是图中的${kd.name}，` + (A.R.includes(kd) ? (onR && kd.un ? `它是反应物；反应后剩下的 ${kd.un} 个${kd.name}没有参加反应，不能写在等号右边。` : "它是反应物，应写在等号左边。")
              : A.Pr.includes(kd) ? (!onR && kd.un ? `它是生成物；反应前就有的 ${kd.un} 个${kd.name}没有参加反应，不能写在等号左边。` : "它是生成物，应写在等号右边。") : "它反应前后个数相同，没有参加反应，不应写进方程式。")); }
          if (eq.L.length !== A.R.length || eq.R.length !== A.Pr.length) return E(`图中参加反应的是 ${A.R.map(k => k.name).join("、")}，生成 ${A.Pr.map(k => k.name).join("、")}，方程式里的物质和它对不上。`);
          const ord = [...A.R, ...A.Pr], cs = ord.map(kd => all.find(t => map(t) === kd).coef), g = cs.reduce(gcd), red = cs.map(c => c / g);
          if (red.join(":") !== A.ratio.join(":")) return E(`方程式的系数比（${red.join(" : ")}）和图中参加反应的粒子个数比（${A.ratio.join(" : ")}）不一致。`);
        }
      }
    }
    const title = str(P.title) || (mode === "reaction" ? "化学反应的微观示意图" : "物质的微观示意图");
    if (title.length > 16) return E(`标题“${title}”太长，请不超过 16 个字。`);

    const M = { mode, legend, bySym, boxes, kinds, named, A, arrows, eq, title, nb };
    if (mode === "compare"){
      const pure = [], mix = [];
      boxes.forEach(b => { const ks = [...new Set(b.inst.map(m => m.kd))]; if (ks.length === 1) pure.push(b.title + "（" + (ks[0].simple ? "单质" : "化合物") + "）"); else mix.push(b.title); });
      M.summary = [pure.length ? "纯净物：" + pure.join("、") : "", mix.length ? "混合物：" + mix.join("、") : ""].filter(Boolean).join("；");
      if (tw(M.summary, 22) > 900) return E("容器标题太长，结论写不下。请把容器标题写短。");
    }
    const err = layout(M); if (err) return E(err);
    return M;
  }

  /* ---------- 排版 ---------- */
  function layout(M){
    const { mode, legend, boxes, nb, named } = M;
    // 图例：放得下就放在标题右边，否则另起一行
    const lr = legend.some(o => o.sym.length > 1) ? 20 : 17;
    let lfs = 19;
    const itemW = fs => legend.map(o => 2 * lr + 8 + tw(o.name, fs));
    let iw = itemW(lfs), lw = iw.reduce((a, b) => a + b, 0) + 24 * (legend.length - 1);
    const titleEnd = 24 + tw(M.title, 27);
    let inRow = titleEnd + 36 + lw <= 936;
    if (!inRow && lw > 912){ lfs = 17; iw = itemW(lfs); lw = iw.reduce((a, b) => a + b, 0) + 20 * (legend.length - 1); }
    if (!inRow && lw > 912) return "图例太宽，画不下。请把原子名称写短一些（如“氢原子”）。";
    const ly = inRow ? 31 : 80; let lx = inRow ? 936 - lw : 24;
    M.leg = legend.map((o, i) => { const it = { o, x: lx + lr, y: ly, r: lr, tx: lx + 2 * lr + 8, fs: lfs }; lx += iw[i] + (lfs === 19 ? 24 : 20); return it; });
    const top0 = inRow ? 60 : 108, boxTop = top0 + 30;
    // 横向：容器与箭头
    let gap = 26;
    if (mode === "reaction") gap = Math.max(84, ...M.arrows.map(a => tw(a, 18) + 30));
    const bw = Math.min(mode === "reaction" ? 380 : 330, (912 - (nb - 1) * gap) / nb), tot = nb * bw + (nb - 1) * gap, x0 = 480 - tot / 2;
    for (const b of boxes){ const room = mode === "compare" ? bw - 90 : bw + gap - 16;
      if (tw(b.title, 20) > room) return `容器标题“${b.title}”太长，${nb} 个容器时写不下，请缩短到 ${Math.max(1, Math.floor(room / 20))} 个字以内。`; }
    // 认分子的一排（底部往上排）
    const RS = 11, stripTag = kd => kd.simple ? "单质" : "化合物";
    const sItems = named.map(kd => { const pm = placeMol(kd.gm, 0); return { kd, pm, w: Math.max(pm.w * RS, tw(chemT(kd.name), 17), tw(stripTag(kd), 16)) + 22, ih: pm.h * RS }; });
    const sw = sItems.reduce((a, b) => a + b.w, 0);
    if (sw > 912) return "分子种类太多或名字太长，最下面一排写不下。请把分子名字写短（或不写，自动用甲、乙、丙……）。";
    const iconH = Math.max(...sItems.map(s => s.ih)), stripBot = (mode === "reaction" ? Y_A - 28 : Y_B - 30), stripH = iconH + 8 + 20 + 20, stripTop = stripBot - stripH;
    let sx = 480 - sw / 2; sItems.forEach(s => { s.cx = sx + s.w / 2; s.iy = stripTop + iconH / 2; s.ny = stripTop + iconH + 8 + 15; s.ty = s.ny + 20; sx += s.w; });
    M.strip = sItems;
    // 数原子的一行（每个容器下面，放不下就折成两行）
    const tItemW = n => 24 + tw("× " + n, 18) + 14;
    let tRows = 1;
    const tal = boxes.map(b => { const syms = legend.filter(o => b.count[o.sym]); const rows = [[]]; let w = 0;
      syms.forEach(o => { const iw2 = tItemW(b.count[o.sym]); if (w + iw2 > bw - 8 && rows[rows.length - 1].length){ rows.push([]); w = 0; } rows[rows.length - 1].push(o); w += iw2; });
      tRows = Math.max(tRows, rows.length); return rows; });
    if (tRows > 2) return "容器太窄，原子个数写不下。请减少容器数或原子种类。";
    const talBot = stripTop - 10, talTop = talBot - tRows * 30, boxBot = talTop - 10, BH = boxBot - boxTop;
    if (BH < 150) return "内容太多，容器画不下。请减少原子种类或容器数。";
    M.tally = boxes.map((b, bi) => tal[bi].map((row, ri) => { const ws = row.map(o => tItemW(b.count[o.sym])), W = ws.reduce((a, c) => a + c, 0) - 14; let x = x0 + bi * (bw + gap) + bw / 2 - W / 2;
      return row.map((o, i) => { const it = { o, x: x + 10, y: talTop + 15 + ri * 30, n: b.count[o.sym] }; x += ws[i]; return it; }); }));
    M.talY = talTop + tRows * 15;
    // 容器里的分子：格子 + 少量错位，所有容器用同一个原子半径
    let r = 26;
    M.box = boxes.map((b, bi) => {
      const x = x0 + bi * (bw + gap), n = b.inst.length, w = bw - 16, h = BH - 16;
      let best = null; for (let c = 1; c <= n; c++){ const rows = Math.ceil(n / c), cell = Math.min(w / c, h / rows); if (!best || cell > best.cell + 0.5) best = { c, rows, cell }; }
      const cw = w / best.c, ch = h / best.rows;
      b.inst.forEach((m, i) => { const rs = ROTS[m.kd.gm.kind], rot = rs[(i * 3 + bi * 5) % rs.length]; m.pm = placeMol(m.kd.gm, rot);
        r = Math.min(r, (cw - 10) / m.pm.w, (ch - 10) / m.pm.h); });
      return { x, y: boxTop, w: bw, h: BH, c: best.c, rows: best.rows, cw, ch };
    });
    if (boxes.some(b => b.dense) && boxes.some(b => !b.dense)) r *= 0.74;      // 有疏有密时小球画小一点，才看得出间隔的差别
    if (r < 7) return "分子太多或太长，小球画不下。请减少每个容器里的分子数。";
    M.r = r;
    boxes.forEach((b, bi) => { const B = M.box[bi], n = b.inst.length;
      if (b.dense){                                                  // 液体、固体：分子挨得很近，堆在容器下部
        const cs = Math.max(...b.inst.map(m => Math.max(m.pm.w, m.pm.h))) * r + 3, c = Math.max(1, Math.min(n, Math.floor((B.w - 16) / cs))), rows = Math.ceil(n / c);
        b.inst.forEach((m, i) => { const row = Math.floor(i / c), col = i % c, inRow = row === rows - 1 ? n - row * c : c;
          m.x = B.x + B.w / 2 + (col - (inRow - 1) / 2) * cs + (row % 2 ? cs * 0.12 : 0); m.y = B.y + B.h - 8 - (rows - row - 0.5) * cs; m.ext = Math.hypot(m.pm.w, m.pm.h) / 2 * r; });
        return; }
      b.inst.forEach((m, i) => { const row = Math.floor(i / B.c), col = i % B.c, inRow = row === B.rows - 1 ? n - row * B.c : B.c, off = (B.c - inRow) * B.cw / 2;
        const sx2 = Math.max(0, B.cw - 10 - m.pm.w * r), sy2 = Math.max(0, B.ch - 10 - m.pm.h * r);
        m.x = B.x + 8 + off + (col + 0.5) * B.cw + (rnd(bi, i, 1) - 0.5) * sx2 * 0.9;
        m.y = B.y + 8 + (row + 0.5) * B.ch + (rnd(bi, i, 2) - 0.5) * sy2 * 0.9; m.ext = Math.hypot(m.pm.w, m.pm.h) / 2 * r; }); });
    // 没参加反应的：在第一个和最后一个容器里各标出 un 个（取排在后面的）
    if (mode === "reaction" && M.A.chem) named.forEach(kd => { if (!kd.un) return; [0, nb - 1].forEach(bi => { boxes[bi].inst.filter(m => m.kd === kd).slice(-kd.un).forEach(m => m.un = true); }); });
    // 底部文字的宽度
    if (mode === "reaction" && M.A.chem){
      M.lineA = "参加反应：" + M.A.R.map(k => k.used + " 个" + chemT(k.name)).join(" + ") + " → " + M.A.Pr.map(k => k.made + " 个" + chemT(k.name)).join(" + ");
      if (tw(M.lineA, 22) > 900) return "分子名字太长，底部写不下。请把分子名字写短。";
    }
    if (M.eq){ const e = M.eq, wTerm = t => tw((t.cs || "") + chemT(t.f) + t.mark, 26);
      const W = [...e.L, ...e.R].reduce((a, t) => a + wTerm(t), 0) + (e.L.length + e.R.length - 2) * 34 + Math.max(60, tw(e.cond, 16) + 24) + 24 + (M.A.type ? tw("（" + M.A.type + "）", 20) + 16 : 0);
      if (W > 900) return "方程式太长，画不下。"; }
    return null;
  }

  /* ---------- 画法 ---------- */
  function ball(g, o, x, y, r, op, letter = true){
    S(g, "circle", { cx: x, cy: y, r, fill: o.color, stroke: "ink", "stroke-width": r >= 14 ? 2 : 1.5, opacity: op });
    const fs = r * (o.sym.length > 1 ? 0.78 : 0.96);
    if (letter && fs >= 15) T(g, x, y + fs * 0.35, o.sym, { size: fs, anchor: "middle", weight: 600, fill: o.light ? "tH" : "tX", halo: false, opacity: op });
  }
  function mol(g, M, pm, x, y, r, sc, op, letter){
    if (sc <= 0.01 || op <= 0) return;
    const gg = S(g, "g", { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sc.toFixed(3)})`, opacity: op < 1 ? op : null });
    pm.pts.forEach(([a, px, py]) => ball(gg, M.bySym[a], px * r, py * r, r, 1, letter && sc > 0.95));
  }
  const unitOf = kd => /[分原]子$/.test(kd.name) ? "" : kd.nAtoms > 1 ? "分子" : "原子";
  const nmH = kd => chemH(kd.name) + unitOf(kd);

  return {
    id: "chem-plot-particles", subject: "化学", module: "通用画图", title: "通用微观粒子图",
    desc: "给“微观示意图”类题目配图：图例 + 1~4 个容器，容器里用小球画分子。反应模式自动数原子（不守恒就拒绝）、认单质化合物、划去没参加反应的分子、算个数比、判断反应类型、核对方程式；对比模式判断纯净物、混合物。",
    kps: ["化学变化的微观实质", "质量守恒定律的微观解释", "微观反应示意图类题目", "单质、化合物、纯净物、混合物的微观判断", "参加反应的粒子个数比"],
    params: [
      { key: "legend", label: "图例", type: "json", desc: "数组，1~5 种原子，每项 { sym: 1~2 个字母, name?: 名称, color?: 颜色名 }，如 [{\"sym\":\"A\",\"name\":\"氢原子\"},{\"sym\":\"B\",\"name\":\"氧原子\"}]。color 可选 aH aO aC aN aCl main key ok alt aux obj，不写就自动配色；sym 用真实元素符号（H、O、C…）时自动命名、配色" },
      { key: "boxes", label: "容器", type: "json", desc: "数组，每项 { title?: \"反应前\", dense?: true（液体、固体：分子挨紧，画在容器下部）, molecules: [{ atoms: [\"A\",\"A\"], n: 2 }, { atoms: \"AB2\", n: 1 }] }。atoms 是一个分子里的原子（1~5 个，数组或 \"H2O\" 这样的字符串），n 是个数；多原子分子的中心原子写在第一个（或让它只出现一次）；可选 shape: \"line\"（直线形，如 CO2）/\"chain\"（按顺序连成链，如 [\"H\",\"O\",\"O\",\"H\"]），name 给分子起名（默认甲、乙、丙…）。每个容器最多 8 个分子" },
      { key: "mode", label: "模式", values: ["reaction", "compare"], names: ["化学反应（前→后）", "并列比较（纯净物/混合物）"], optional: true, desc: "可选。\"reaction\"（默认）：化学反应，容器 2~3 个，按顺序是反应前→反应后，原子必须守恒；\"compare\"：1~4 个容器并列比较，判断纯净物、混合物。只有 1 个容器时自动按 compare" },
      { key: "arrows", label: "箭头文字", type: "json", optional: true, desc: "反应模式里容器之间箭头上方的文字（反应条件），数组，如 [\"一定条件\"]；不写就只画箭头" },
      { key: "equation", label: "化学方程式", type: "json", optional: true, desc: "字符串，如 \"2H2 + O2 =点燃= 2H2O\"（条件写在两个等号之间；数字自动变下标）。会检查是否配平、系数是否和图中参加反应的个数比一致" },
      { key: "title", label: "标题", type: "json", optional: true, desc: "字符串，16 字以内，默认“化学反应的微观示意图”" } ],
    presets: [
      { name: "氢气燃烧（氧气有剩余）", p: { legend: [{ sym: "H", name: "氢原子" }, { sym: "O", name: "氧原子" }],
        boxes: [{ title: "反应前", molecules: [{ atoms: ["H", "H"], n: 2 }, { atoms: ["O", "O"], n: 2 }] }, { title: "反应后", molecules: [{ atoms: ["O", "H", "H"], n: 2 }, { atoms: ["O", "O"], n: 1 }] }],
        arrows: ["点燃"], equation: "2H2 + O2 =点燃= 2H2O" } },
      { name: "汽车尾气处理（字母表示）", p: { title: "汽车尾气处理的微观示意图", legend: [{ sym: "A", name: "碳原子", color: "aC" }, { sym: "B", name: "氮原子", color: "aN" }, { sym: "C", name: "氧原子", color: "aO" }],
        boxes: [{ molecules: [{ atoms: ["A", "C"], n: 2 }, { atoms: ["B", "C"], n: 2 }] }, { molecules: [{ atoms: ["A", "C", "C"], shape: "line", n: 2 }, { atoms: ["B", "B"], n: 1 }] }], arrows: ["催化剂"] } },
      { name: "电解水（三个容器）", p: { legend: [{ sym: "H" }, { sym: "O" }],
        boxes: [{ title: "水分子", molecules: [{ atoms: "H2O", n: 2 }] }, { title: "分成原子", molecules: [{ atoms: ["H"], n: 4 }, { atoms: ["O"], n: 2 }] }, { title: "新分子", molecules: [{ atoms: "H2", n: 2 }, { atoms: "O2", n: 1 }] }],
        arrows: ["通电", "重新组合"], equation: "2H2O =通电= 2H2↑ + O2↑" } },
      { name: "物理变化（水蒸发）", p: { title: "水的蒸发", legend: [{ sym: "H" }, { sym: "O" }],
        boxes: [{ title: "液态水", dense: true, molecules: [{ atoms: "H2O", n: 6 }] }, { title: "水蒸气", molecules: [{ atoms: "H2O", n: 6 }] }], arrows: ["加热"] } },
      { name: "纯净物与混合物（对比）", p: { title: "下列哪些表示混合物", mode: "compare", legend: [{ sym: "A", name: "氧原子", color: "aO" }, { sym: "B", name: "碳原子", color: "aC" }],
        boxes: [{ molecules: [{ atoms: ["A", "A"], n: 4 }] }, { molecules: [{ atoms: ["A", "A"], n: 2 }, { atoms: ["B", "A", "A"], shape: "line", n: 2 }] },
          { molecules: [{ atoms: ["B", "A", "A"], shape: "line", n: 4 }] }, { molecules: [{ atoms: ["B"], n: 2 }, { atoms: ["A", "A"], n: 2 }] }] } },
      { name: "填错的例子（原子不守恒）", bad: true, p: { legend: [{ sym: "H" }, { sym: "O" }],
        boxes: [{ molecules: [{ atoms: "H2", n: 2 }, { atoms: "O2", n: 1 }] }, { molecules: [{ atoms: "H2O", n: 1 }] }] } } ],
    validate(P){ return parse(P).error || null; },
    stepNames: ["看图例", "画出粒子", "数原子", "认分子", "比一比", "得出结论"],
    dur: [1300, 1900, 1400, 1500, 1500, 1500],
    caption(P, s){
      const M = parse(P); if (M.error) return M.error;
      const { mode, boxes, named, A, nb } = M, b0 = boxes[0], bl = boxes[nb - 1];
      const tl = b => esc(b.title);
      const cntTxt = b => M.legend.filter(o => b.count[o.sym]).map(o => `${esc(o.sym)} 原子 ${b.count[o.sym]} 个`).join("、");
      const simp = named.filter(k => k.simple), comp = named.filter(k => !k.simple), list = l => l.map(k => chemH(k.name)).join("、");
      switch (s){
        case 0: return `先看图例：${M.legend.map(o => `${esc(o.sym)} 表示${esc(o.name.replace(/^表示/, ""))}`).join("，")}。一个小球代表一个原子。`;
        case 1: return mode === "reaction" ? `${tl(b0)}有 ${b0.inst.length} 个粒子，${tl(bl)}有 ${bl.inst.length} 个粒子。挨在一起的小球构成一个分子。`
          : `画出 ${nb} 个容器里的粒子。挨在一起的小球构成一个分子${named.some(k => k.nAtoms === 1) ? "，单独的小球是一个原子" : ""}。`;
        case 2: return mode === "reaction" ? `数一数：${nb === 2 ? "反应前后" : "每个容器里"}都是 ${cntTxt(b0)}。<b>原子的种类和数目都没有变</b>。`
          : nb === 1 ? `数一数：${cntTxt(b0)}。` : `数一数每个容器里各种原子的个数，写在容器下面。`;
        case 3: return `只含一种原子的是<b>单质</b>${simp.length ? `（${list(simp)}）` : "（这里没有）"}，含不同种原子的是<b>化合物</b>${comp.length ? `（${list(comp)}）` : "（这里没有）"}。`;
        case 4: {
          if (mode === "compare"){ const pure = boxes.filter(b => new Set(b.inst.map(m => m.kd)).size === 1);
            const orA = named.some(k => k.nAtoms === 1) ? "（或原子）" : "";
            return `只含一种分子${orA}的是<b>纯净物</b>${pure.length ? `（${pure.map(tl).join("、")}）` : ""}，含不同种分子的是<b>混合物</b>${pure.length < nb ? `（${boxes.filter(b => !pure.includes(b)).map(tl).join("、")}）` : ""}。`; }
          if (!A.chem) return `${tl(b0)}和${tl(bl)}的分子种类完全相同，<b>没有生成新分子</b>。`;
          const un = A.un.length ? `两边都有的 ${A.un.map(k => k.un + " 个" + nmH(k)).join("、")}<b>没有参加反应</b>（虚线圈出）。` : "所有的分子都参加了反应。";
          return un + `参加反应的${[...A.R, ...A.Pr].map(k => chemH(k.name)).join("、")}个数比为 <b>${A.ratio.join(" : ")}</b>。`;
        }
        default: {
          if (mode === "compare") return `结论：${esc(M.summary)}。判断依据：容器里有几种分子${named.some(k => k.nAtoms === 1) ? "（或原子）" : ""}。`;
          if (!A.chem) return `分子本身没有变，只是分子间的间隔和排列变了，这是<b>物理变化</b>。`;
          const ty = A.type ? `属于<b>${A.type}</b>。` : "";
          return M.eq ? `写成化学方程式（系数比等于参加反应的个数比）。${ty}` : `化学反应前后，<b>原子的种类和数目不变，分子的种类改变</b>。${ty}`;
        }
      }
    },
    draw(g, P, s, k){
      const M = parse(P); if (M.error) return;
      const { mode, boxes, nb, A, r } = M;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, M.title, { size: 27, fill: "main", weight: 600, halo: false });
      // 图例
      M.leg.forEach((it, i) => { const t = sub(a0, i * 0.15, i * 0.15 + 0.4); if (t <= 0) return;
        ball(g, it.o, it.x, it.y, it.r * (0.4 + 0.6 * easeOut(t)), t, t >= 1);
        T(g, it.tx, it.y + it.fs * 0.35, it.o.name, { size: it.fs, opacity: t, halo: false }); });
      // 容器、箭头、分子
      const seg = 1 / nb;
      M.box.forEach((B, bi) => {
        const t = sub(a1, bi * seg * 0.92, bi * seg * 0.92 + seg); if (t <= 0) return;
        const bt = sub(t, 0, 0.3);
        S(g, "rect", { x: B.x, y: B.y, width: B.w, height: B.h, rx: 12, fill: "soft", stroke: "ink", "stroke-width": 2, opacity: bt });
        const pure = new Set(boxes[bi].inst.map(m => m.kd)).size === 1;
        if (mode === "compare"){
          T(g, B.x + 6, B.y - 10, boxes[bi].title, { size: 20, weight: 600, opacity: bt, halo: false });
          if (a4 > 0){ const bw2 = 72, bx2 = B.x + B.w - bw2;
            S(g, "rect", { x: bx2, y: B.y - 30, width: bw2, height: 25, rx: 12, fill: pure ? "mainS" : "altS", stroke: pure ? "main" : "alt", "stroke-width": 1.6, opacity: easeOut(sub(a4, bi * 0.15, bi * 0.15 + 0.4)) });
            T(g, bx2 + bw2 / 2, B.y - 11.5, pure ? "纯净物" : "混合物", { size: 17, anchor: "middle", fill: pure ? "main" : "alt", weight: 600, halo: false, opacity: sub(a4, bi * 0.15, bi * 0.15 + 0.4) }); }
        } else T(g, B.x + B.w / 2, B.y - 10, boxes[bi].title, { size: 20, anchor: "middle", weight: 600, opacity: bt, halo: false });
        if (mode === "reaction" && bi > 0){ const P0 = M.box[bi - 1], ya = B.y + B.h / 2, x1 = P0.x + P0.w + 10, x2 = B.x - 10, at = sub(t, 0, 0.35);
          if (at > 0) arrow(g, x1, ya, x1 + (x2 - x1) * ease(at), ya, "ink", 3);
          if (M.arrows[bi - 1]) T(g, (x1 + x2) / 2, ya - 14, M.arrows[bi - 1], { size: 18, anchor: "middle", opacity: sub(t, 0.2, 0.45), halo: false }); }
        const n = boxes[bi].inst.length;
        boxes[bi].inst.forEach((m, i) => { const mt = sub(t, 0.25 + 0.5 * i / n, 0.25 + 0.5 * i / n + 0.3); if (mt <= 0) return;
          const fade = m.un ? 1 - 0.62 * ease(a4) : 1;
          mol(g, M, m.pm, m.x, m.y, r, easeOut(mt) * (mt < 1 ? 1.08 - 0.08 * mt : 1), fade, true);
          if (m.un && a4 > 0){ const w = m.pm.w * r + 8, h = m.pm.h * r + 8;
            S(g, "rect", { x: m.x - w / 2, y: m.y - h / 2, width: w, height: h, rx: Math.min(h, w) / 2, fill: "none", stroke: "key", "stroke-width": 2, "stroke-dasharray": "5 4", opacity: ease(a4) }); } });
      });
      // 数原子
      if (a2 > 0){
        M.tally.forEach((rows, bi) => { const t = sub(a2, bi / nb * 0.5, bi / nb * 0.5 + 0.5); if (t <= 0) return;
          rows.forEach(row => row.forEach(it => { ball(g, it.o, it.x, it.y, 10, t, false); T(g, it.x + 14, it.y + 6.5, "× " + it.n, { size: 18, weight: 600, opacity: t, halo: false }); })); });
        if (mode === "reaction") for (let bi = 1; bi < nb; bi++){ const B = M.box[bi], t = sub(a2, 0.6, 1);
          T(g, B.x - (B.x - M.box[bi - 1].x - M.box[bi - 1].w) / 2, M.talY + 10, "=", { size: 32, anchor: "middle", fill: "ok", weight: 600, opacity: t, halo: false }); }
      }
      // 认分子
      if (a3 > 0){
        const n = M.strip.length;
        M.strip.forEach((it, i) => { const t = sub(a3, i / n * 0.6, i / n * 0.6 + 0.4); if (t <= 0) return;
          mol(g, M, it.pm, it.cx, it.iy, 11, easeOut(t), 1, false);
          T(g, it.cx, it.ny, chemT(it.kd.name), { size: 17, anchor: "middle", weight: 600, opacity: t, halo: false });
          T(g, it.cx, it.ty, it.kd.simple ? "单质" : "化合物", { size: 16, anchor: "middle", fill: it.kd.simple ? "ok" : "alt", opacity: t, halo: false }); });
      }
      // 比一比（反应模式：参加反应的粒子）
      if (a4 > 0 && mode === "reaction"){
        T(g, 480, Y_A, A.chem ? M.lineA : "变化前后分子的种类没有改变", { size: 22, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.3, 1), halo: false });
      }
      // 结论
      if (a5 > 0){
        const op = ease(a5);
        if (mode === "compare") T(g, 480, Y_B, M.summary, { size: 22, anchor: "middle", fill: "ok", weight: 600, opacity: op, halo: false });
        else if (!A.chem) T(g, 480, Y_B, "没有生成新分子，属于物理变化", { size: 24, anchor: "middle", fill: "ok", weight: 600, opacity: op, halo: false });
        else if (!M.eq) T(g, 480, Y_B, "原子的种类、数目不变；分子的种类改变" + (A.type ? "（" + A.type + "）" : ""), { size: 22, anchor: "middle", fill: "ok", weight: 600, opacity: op, halo: false });
        else {
          const gg = S(g, "g", { opacity: op }), y = Y_B, e = M.eq; let x = 0;
          const term = t => T(gg, x, y, (t.cs || "") + chemT(t.f) + t.mark, { size: 26, weight: 600, halo: false });
          const plus = () => { x += 10; const t = T(gg, x, y, "+", { size: 26, halo: false }); x += t.getComputedTextLength() + 10; };
          e.L.forEach((t, i) => { if (i) plus(); x += term(t).getComputedTextLength(); });
          const eqW = Math.max(60, tw(e.cond, 16) + 24); x += 10;
          S(gg, "line", { x1: x, y1: y - 12, x2: x + eqW, y2: y - 12, stroke: "ink", "stroke-width": 2.2 }); S(gg, "line", { x1: x, y1: y - 6, x2: x + eqW, y2: y - 6, stroke: "ink", "stroke-width": 2.2 });
          if (e.cond) T(gg, x + eqW / 2, y - 19, e.cond, { size: 16, anchor: "middle", halo: false });
          x += eqW + 10;
          e.R.forEach((t, i) => { if (i) plus(); x += term(t).getComputedTextLength(); });
          if (A.type){ x += 16; const t = T(gg, x, y - 2, "（" + A.type + "）", { size: 20, fill: "ok", weight: 600, halo: false }); x += t.getComputedTextLength(); }
          gg.setAttribute("transform", `translate(${(480 - x / 2).toFixed(1)},0)`);
        }
      }
    }
  };
})());
