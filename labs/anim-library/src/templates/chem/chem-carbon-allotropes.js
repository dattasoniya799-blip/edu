/* 金刚石、石墨与 C60：碳单质的结构、性质与用途 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, pulse } = JY;

  /* ---------- 三种结构的立体模型（数学坐标，y 向上） ---------- */
  function diamond(){
    const B = [[0, 0, 0], [0, .5, .5], [.5, 0, .5], [.5, .5, 0]], pts = [], c = [.125, .125, .125], L = Math.sqrt(3) / 4;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) for (const b of B) for (const o of [[0, 0, 0], [.25, .25, .25]])
      pts.push([i + b[0] + o[0] - c[0], j + b[1] + o[1] - c[1], k + b[2] + o[2] - c[2]]);
    const isB = (a, b) => Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - L) < 1e-6;
    let sel = pts.filter(p => Math.hypot(...p) <= 1.05);
    for (let it = 0; it < 3; it++) sel = sel.filter(p => sel.filter(q => isB(p, q)).length >= 2);
    const bonds = []; for (let i = 0; i < sel.length; i++) for (let j = i + 1; j < sel.length; j++) if (isB(sel[i], sel[j])) bonds.push([i, j]);
    return { atoms: sel, bonds, rA: 0.085, bw: 0.05 };
  }
  function graphite(){
    const atoms = [], bonds = [], idx = {}, h3 = Math.sqrt(3), gap = 2.8, hexes = [];
    const add = p => { const kk = p.map(v => v.toFixed(3)).join(","); if (idx[kk] == null){ idx[kk] = atoms.length; atoms.push(p); } return idx[kk]; };
    for (let layer = 0; layer < 3; layer++){
      const y = (1 - layer) * gap, dz = layer === 1 ? 1 : 0;           // ABA 堆积：中间一层错开一个键长
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++){ if (Math.abs(i + j) > 1) continue;
        const cx = i * h3 + j * h3 / 2, cz = j * 1.5 + dz, ids = [];
        for (let v = 0; v < 6; v++){ const a = (60 * v + 30) * Math.PI / 180; ids.push(add([cx + Math.cos(a), y, cz + Math.sin(a)])); }
        hexes.push({ layer, ids, c: [cx, y, cz] });
        for (let v = 0; v < 6; v++){ const a = ids[v], b = ids[(v + 1) % 6]; if (!bonds.some(q => (q[0] === a && q[1] === b) || (q[0] === b && q[1] === a))) bonds.push([a, b]); } }
    }
    // 层间的弱作用（上下正对的原子之间画虚线）
    const weak = [];
    atoms.forEach((p, i) => atoms.forEach((q, j) => { if (i < j && Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[2] - q[2]) < 1e-6 && Math.abs(Math.abs(p[1] - q[1]) - gap) < 1e-6) weak.push([i, j]); }));
    return { atoms, bonds, weak, hexes, rA: 0.2, bw: 0.1, gap };
  }
  function c60(){
    const f = (1 + Math.sqrt(5)) / 2, base = [[0, 1, 3 * f], [1, 2 + f, 2 * f], [f, 2, 2 * f + 1]], atoms = [], seen = new Set();
    for (const b of base) for (let r = 0; r < 3; r++){ const q = [b[r % 3], b[(r + 1) % 3], b[(r + 2) % 3]];
      for (let s = 0; s < 8; s++){ const p = q.map((v, i) => v * ((s >> i) & 1 ? -1 : 1)), kk = p.map(v => v.toFixed(4)).join(","); if (!seen.has(kk)){ seen.add(kk); atoms.push(p); } } }
    const bonds = []; for (let i = 0; i < 60; i++) for (let j = i + 1; j < 60; j++) if (Math.abs(Math.hypot(atoms[i][0] - atoms[j][0], atoms[i][1] - atoms[j][1], atoms[i][2] - atoms[j][2]) - 2) < 1e-6) bonds.push([i, j]);
    const faces = (dirs, n) => dirs.map(d => { const u = Math.hypot(...d); return atoms.map((p, i) => [i, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / u]).sort((a, b) => b[1] - a[1]).slice(0, n).map(a => a[0]); });
    const cyc = v => [v, [v[1], v[2], v[0]], [v[2], v[0], v[1]]], sg = v => { const o = []; for (let s = 0; s < 8; s++) o.push(v.map((x, i) => x * ((s >> i) & 1 ? -1 : 1))); return o; };
    const uniq = arr => { const m = new Map(); arr.forEach(v => m.set(v.map(x => x.toFixed(4)).join(","), v)); return [...m.values()]; };
    const pent = faces(uniq(cyc([0, 1, f]).flatMap(sg)), 5);
    const hex = faces(uniq([...sg([1, 1, 1]), ...cyc([0, f, 1 / f]).flatMap(sg)]), 6);
    return { atoms, bonds, pent, hex, rA: 0.36, bw: 0.2 };
  }
  const geoRad = d => d * Math.PI / 180;
  const MODELS = { diamond: diamond(), graphite: graphite(), c60: c60() };
  MODELS.diamond.R = Math.max(...MODELS.diamond.atoms.map(p => Math.hypot(...p)));
  { const hr = Math.max(...MODELS.graphite.atoms.map(p => Math.hypot(p[0], p[2]))), t = geoRad(28);
    MODELS.graphite.R = Math.max(hr * 1.08, (MODELS.graphite.gap * Math.cos(t) + hr * Math.sin(t)) * 0.94); }
  MODELS.c60.R = Math.max(...MODELS.c60.atoms.map(p => Math.hypot(...p)));

  /* ---------- 文字资料（人教版九年级上册第六单元） ---------- */
  const INFO = {
    diamond: { name: "金刚石", one: "立体网状结构",
      propHead: "物理性质",
      props: [["无色透明、正八面体形状的固体"], ["天然存在的最硬的物质"], ["不导电"]],
      reason: ["每个碳原子与 4 个碳原子相连成正四面体，", "向空间伸展成网状结构，所以很硬"],
      uses: [["硬度大", "玻璃刀、钻探机钻头"], ["琢磨后璀璨夺目", "钻石（装饰品）"]] },
    graphite: { name: "石墨", one: "层状结构",
      propHead: "物理性质",
      props: [["深灰色、有金属光泽、不透明的", "细鳞片状固体"], ["很软，有滑腻感"], ["有良好的导电性"]],
      reason: ["碳原子排成层，层内是正六边形；", "层与层之间作用力弱，容易滑动，所以很软"],
      uses: [["很软、深灰色", "铅笔芯"], ["导电性好", "电极"], ["有滑腻感", "润滑剂"]] },
    c60: { name: "C_{60}", one: "C_{60} 分子：形似足球",
      propHead: "构成与特点",
      props: [["由 C_{60} 分子构成", "（金刚石、石墨由碳原子直接构成）"], ["每个分子含 60 个碳原子，形似足球，", "结构很稳定"]],
      reason: ["60 个碳原子围成一个空心的球：", "12 个五边形、20 个六边形"],
      uses: [["结构独特", "超导、催化、材料、医学等"], ["", "领域，有广阔的应用前景"]] }
  };
  const VIEW = { diamond: { tilt: 18, base: 20 }, graphite: { tilt: 28, base: 8 }, c60: { tilt: 14, base: 12 } };
  const MCX = 292, MCY = 282, MR = 186;

  /* 投影：绕竖直轴转 th 度，再俯视 tilt 度，带一点透视。返回屏幕坐标、深度（越大越近）、缩放 */
  function projector(type, th){
    const m = MODELS[type], v = VIEW[type], a = th * Math.PI / 180, b = v.tilt * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    const u = MR / m.R, D = m.R * 4.2;
    return p => { const x1 = p[0] * ca + p[2] * sa, z1 = -p[0] * sa + p[2] * ca, y2 = p[1] * cb - z1 * sb, z2 = p[1] * sb + z1 * cb, s = D / (D - z2);
      return { x: MCX + x1 * u * s, y: MCY - y2 * u * s, z: z2, s: s * u }; };
  }

  function drawModel(g, type, th, o){
    const m = MODELS[type], pr = projector(type, th), P = m.atoms.map(pr), zs = P.map(p => p.z), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const fade = z => 0.32 + 0.68 * (z - z0) / (z1 - z0 || 1);
    const items = [], hiA = new Set(), hiB = new Set();
    const h = o.hi || 0;
    // 重点：金刚石取最靠前、连着 4 个原子的那个碳原子
    if (type === "diamond" && h > 0){
      let best = -1, bz = -1e9;
      m.atoms.forEach((_, i) => { const nb = m.bonds.filter(b => b[0] === i || b[1] === i); if (nb.length === 4 && P[i].z > bz){ bz = P[i].z; best = i; } });
      hiA.add(best); m.bonds.forEach((b, j) => { if (b[0] === best || b[1] === best){ hiB.add(j); hiA.add(b[0]); hiA.add(b[1]); } });
      const nbs = [...hiA].filter(i => i !== best);
      for (let i = 0; i < nbs.length; i++) for (let j = i + 1; j < nbs.length; j++) items.push({ z: Math.min(P[nbs[i]].z, P[nbs[j]].z) + 0.001, f: () => {
        S(g, "line", { x1: P[nbs[i]].x, y1: P[nbs[i]].y, x2: P[nbs[j]].x, y2: P[nbs[j]].y, stroke: "key", "stroke-width": 2, "stroke-dasharray": "6 5", opacity: h }); } });
    }
    const facePoly = (ids, col, z) => items.push({ z, f: () => {
      const pts = ids.map(i => P[i]), cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
      pts.sort((p, q) => Math.atan2(p.y - cy, p.x - cx) - Math.atan2(q.y - cy, q.x - cx));
      S(g, "polygon", { points: pts.map(p => p.x.toFixed(1) + "," + p.y.toFixed(1)).join(" "), fill: col + "S", stroke: col, "stroke-width": 3, opacity: h }); } });
    if (type === "graphite" && h > 0){
      const top = m.hexes.filter(q => q.layer === 0).map(q => ({ q, z: pr(q.c).z })).sort((a, b) => b.z - a.z)[0];
      facePoly(top.q.ids, "key", top.z - 0.02);
    }
    if (type === "c60" && h > 0){
      const zc = ids => ids.reduce((s, i) => s + P[i].z, 0) / ids.length;
      const p5 = m.pent.slice().sort((a, b) => zc(b) - zc(a))[0];
      const h6 = m.hex.filter(f => f.filter(i => p5.includes(i)).length === 2).sort((a, b) => zc(b) - zc(a))[0];
      facePoly(p5, "key", zc(p5) - 0.05); facePoly(h6, "ok", zc(h6) - 0.05);
    }
    if (type === "graphite" && o.weak > 0) m.weak.forEach(([i, j]) => items.push({ z: Math.min(P[i].z, P[j].z) - 0.01, f: () =>
      S(g, "line", { x1: P[i].x, y1: P[i].y, x2: P[j].x, y2: P[j].y, stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "4 5", opacity: o.weak * fade((P[i].z + P[j].z) / 2) }) }));
    m.bonds.forEach(([i, j], bi) => { const a = P[i], b = P[j], zz = (a.z + b.z) / 2, hi = hiB.has(bi);
      items.push({ z: Math.min(a.z, b.z) - 0.002, f: () => {
        const w = Math.max(1.6, m.bw * (a.s + b.s) / 2), op = fade(zz);
        S(g, "line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: "bg", "stroke-width": w + 2.4, "stroke-linecap": "round" });
        S(g, "line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: hi ? "key" : "ink", "stroke-width": hi ? w + 1 : w, "stroke-linecap": "round", opacity: hi ? 0.35 + 0.65 * h : op * 0.85 });
        if (hi && h < 1) S(g, "line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: "ink", "stroke-width": w, "stroke-linecap": "round", opacity: (1 - h) * op * 0.85 }); } }); });
    P.forEach((p, i) => items.push({ z: p.z, f: () => { const r = Math.max(3, m.rA * p.s), hi = hiA.has(i);
      S(g, "circle", { cx: p.x, cy: p.y, r, fill: "bg" });
      S(g, "circle", { cx: p.x, cy: p.y, r, fill: "aC", opacity: fade(p.z) });
      if (hi) S(g, "circle", { cx: p.x, cy: p.y, r, fill: "key", opacity: h });
      S(g, "circle", { cx: p.x, cy: p.y, r, fill: "none", stroke: "ink", "stroke-width": 1.4, opacity: 0.4 + 0.6 * fade(p.z) });
      if (r > 9) S(g, "circle", { cx: p.x - r * 0.35, cy: p.y - r * 0.35, r: r * 0.28, fill: "bg", opacity: 0.35 * fade(p.z) }); } }));
    items.sort((a, b) => a.z - b.z).forEach(it => it.f());
    return { P, pr };
  }

  /* 多行文字卡片：rows 是 [{t, size, fill, weight, indent}]；返回高度 */
  function cardRows(g, x, y, w, head, rows, o = {}){
    const lh = r => (r.size || 18) * 1.45, h = 46 + rows.reduce((s, r) => s + lh(r), 0) + 6;
    const gg = S(g, "g", { opacity: o.opacity });
    S(gg, "rect", { x, y, width: w, height: h, rx: 10, fill: "soft" });
    S(gg, "rect", { x, y, width: 6, height: h, rx: 3, fill: o.color || "main" });
    T(gg, x + 20, y + 31, head, { size: 21, weight: 600, fill: o.color || "main", halo: false });
    let yy = y + 46;
    rows.forEach(r => { yy += lh(r); T(gg, x + 20 + (r.indent || 0), yy - (r.size || 18) * 0.42, r.t, { size: r.size || 18, fill: r.fill || "ink", weight: r.weight || 400, halo: false }); });
    return h;
  }
  function cardHeight(rows){ return 46 + rows.reduce((s, r) => s + (r.size || 18) * 1.45, 0) + 6; }
  /* 方程式：左边、条件、右边；等号画成两条线，条件写在上面。cx 为中心 */
  function eqn(g, cx, y, L, R, cond, o = {}){
    const size = o.size || 24, gg = S(g, "g", { opacity: o.opacity });
    const t1 = T(gg, 0, y, L, { size, weight: 600, halo: false, fill: o.fill }); let x = t1.getComputedTextLength() + 10;
    const cs = Math.max(16, Math.round(size * 0.68)), w = Math.max(50, (cond || "").length * cs + 18);
    S(gg, "line", { x1: x, y1: y - size * 0.42, x2: x + w, y2: y - size * 0.42, stroke: o.fill || "ink", "stroke-width": 2.2 });
    S(gg, "line", { x1: x, y1: y - size * 0.18, x2: x + w, y2: y - size * 0.18, stroke: o.fill || "ink", "stroke-width": 2.2 });
    if (cond) T(gg, x + w / 2, y - size * 0.42 - 7, cond, { size: cs, anchor: "middle", halo: false, fill: o.fill });
    x += w + 10; const t2 = T(gg, x, y, R, { size, weight: 600, halo: false, fill: o.fill }); x += t2.getComputedTextLength();
    gg.setAttribute("transform", `translate(${cx - x / 2},0)`);
    return x;
  }

  function rowsProps(I){ const r = []; I.props.forEach(p => p.forEach((t, i) => r.push({ t: (i ? "" : "· ") + t, indent: i ? 14 : 0 }))); return r; }
  function rowsUses(I){ return I.uses.map(u => ({ t: u[0] ? u[0] + " → " + u[1] : u[1], indent: u[0] ? 0 : 0, fill: "ink" })); }
  const CHEM_ROWS = [{ t: "都由碳元素组成，是不同的单质" }, { t: "", size: 32 }, { t: "充分燃烧都生成二氧化碳" }];

  return {
    id: "chem-carbon-allotropes", subject: "化学", module: "碳和碳的氧化物", title: "金刚石、石墨与 C₆₀",
    desc: "选一种碳单质（金刚石、石墨或 C60），画出它的立体结构模型，依次讲物理性质、性质差异的原因（碳原子排列方式不同）、用途和相似的化学性质。",
    kps: ["碳单质的结构", "金刚石、石墨的物理性质和用途", "物质的结构决定性质、性质决定用途", "C60 分子的构成", "碳单质的化学性质相似"],
    params: [
      { key: "sub", label: "物质", values: ["diamond", "graphite", "c60"], names: ["金刚石", "石墨", "C₆₀"] },
      { key: "view", label: "模型转动角度", min: -40, max: 40, step: 5, unit: "°", optional: true } ],
    presets: [
      { name: "金刚石", p: { sub: "diamond", view: 0 } },
      { name: "石墨", p: { sub: "graphite", view: 0 } },
      { name: "C₆₀", p: { sub: "c60", view: 0 } },
      { name: "石墨（换个角度看）", p: { sub: "graphite", view: 30 } } ],
    stepNames: ["结构模型", "性质特点", "排列不同", "用途", "化学性质"],
    dur: [2400, 1400, 1800, 1400, 1500],
    caption(P, s){
      const t = P.sub;
      switch (s){
        case 0: return t === "diamond" ? "金刚石里，每个碳原子都和周围 4 个碳原子相连，构成<b>立体网状结构</b>。"
          : t === "graphite" ? "石墨里，碳原子排成一层一层的平面，每层由<b>正六边形</b>连成，是<b>层状结构</b>。"
          : "C<sub>60</sub> 是由 <b>60 个碳原子构成的分子</b>，形似足球。";
        case 1: return t === "diamond" ? "纯净的金刚石无色透明，是<b>天然存在的最硬的物质</b>，不导电。"
          : t === "graphite" ? "石墨是深灰色的细鳞片状固体，<b>很软、有滑腻感</b>，有<b>良好的导电性</b>。"
          : "C<sub>60</sub> 由 <b>C<sub>60</sub> 分子</b>构成；金刚石和石墨则由碳原子直接构成。足球状的 C<sub>60</sub> 分子很稳定。";
        case 2: return t === "diamond" ? "每个碳原子与 4 个碳原子形成正四面体，结合牢固。三种碳单质物理性质差异很大，是因为<b>碳原子的排列方式不同</b>。"
          : t === "graphite" ? "层内碳原子结合牢固，层与层之间作用力弱、容易滑动。物理性质差异大的原因：<b>碳原子的排列方式不同</b>。"
          : "C<sub>60</sub> 分子的表面由 12 个五边形和 20 个六边形组成。碳原子的<b>排列方式不同</b>，物理性质就不同。";
        case 3: return t === "diamond" ? "性质决定用途：金刚石硬度大，用来裁玻璃、作钻探机的钻头；琢磨后成为璀璨的钻石。"
          : t === "graphite" ? "性质决定用途：软而深灰色——铅笔芯；能导电——电极；有滑腻感——润滑剂。"
          : "C<sub>60</sub> 结构独特，在超导、催化、材料、医学等领域有广阔的应用前景。";
        default: return "三者都由<b>碳元素</b>组成，<b>化学性质相似</b>：充分燃烧都生成二氧化碳。石墨在一定条件下变成金刚石是<b>化学变化</b>。";
      }
    },
    draw(g, P, s, k){
      const type = P.sub, I = INFO[type], view = P.view == null ? 0 : P.view;
      T(g, 24, 38, "碳的单质 · " + I.name, { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      // 结构模型：转进来
      const th = VIEW[type].base + view - 70 * (1 - ease(a0));
      const mg = S(g, "g", { opacity: clamp(a0 * 2.5, 0, 1) });
      const { pr } = drawModel(mg, type, th, { hi: a2, weak: type === "graphite" ? sub(a0, 0.5, 1) : 0 });
      T(g, MCX, 518, I.one, { size: 21, anchor: "middle", weight: 600, fill: "ink", opacity: sub(a0, 0.6, 1) * (1 - a2) });
      // 石墨：层间容易滑动
      if (type === "graphite" && a2 > 0){
        const m = MODELS.graphite, topPts = m.atoms.filter(p => p[1] > 1).map(pr), yTop = Math.min(...topPts.map(p => p.y)) - 26;
        const xs = topPts.map(p => p.x), x0 = Math.min(...xs) + 20, x1 = Math.max(...xs) - 20, sh = 18 * Math.sin(Math.PI * 2 * sub(a2, 0.3, 1));
        arrow(g, (x0 + x1) / 2 + sh, yTop, x1 + sh, yTop, "key", 3, { opacity: sub(a2, 0.2, 0.5) });
        arrow(g, (x0 + x1) / 2 + sh, yTop, x0 + sh, yTop, "key", 3, { opacity: sub(a2, 0.2, 0.5) });
        T(g, x1 + 16, yTop + 6, "易滑动", { size: 17, fill: "key", weight: 600, opacity: sub(a2, 0.3, 0.6) });
      }
      if (a2 > 0){
        I.reason.forEach((l, i) => T(g, MCX, 512 + i * 30, l, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a2, 0.3 + i * 0.2, 0.7 + i * 0.2) }));
        if (type === "c60"){
          const lx = 40, ly = 92;
          S(g, "rect", { x: lx, y: ly - 14, width: 18, height: 16, fill: "keyS", stroke: "key", "stroke-width": 2, opacity: sub(a2, 0.5, 1) });
          T(g, lx + 26, ly, "五边形", { size: 17, fill: "key", opacity: sub(a2, 0.5, 1), halo: false });
          S(g, "rect", { x: lx, y: ly + 12, width: 18, height: 16, fill: "okS", stroke: "ok", "stroke-width": 2, opacity: sub(a2, 0.5, 1) });
          T(g, lx + 26, ly + 26, "六边形", { size: 17, fill: "ok", opacity: sub(a2, 0.5, 1), halo: false });
        }
      }
      // 右栏：性质、用途、化学性质
      const X = 572, W = 364; let y = 62;
      const rp = rowsProps(I), ru = rowsUses(I);
      if (a1 > 0) cardRows(g, X, y, W, I.propHead, rp, { color: "main", opacity: a1 });
      y += cardHeight(rp) + 12;
      if (a3 > 0) cardRows(g, X, y, W, "用途（性质决定用途）", ru, { color: "ok", opacity: a3 });
      y += cardHeight(ru) + 12;
      if (a4 > 0){
        cardRows(g, X, y, W, "化学性质相似", CHEM_ROWS, { color: "alt", opacity: a4 });
        eqn(g, X + W / 2 + 3, y + 46 + 18 * 1.45 + 32 * 1.45 - 10, "C + O_{2}", "CO_{2}", "点燃", { size: 24, opacity: sub(a4, 0.3, 1) });
      }
    }
  };
})());
