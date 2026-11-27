/* 物质之间的转化关系：节点 + 箭头（可以转化为）/ 短线（能相互反应），每条配一个化学方程式 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, pulse, geo } = JY;

  /* 每张图：nodes 节点（id、文字、位置），entries 方程式（e: 所在的边 [from, to, 类型]，eq: 方程式或文字），groups: 四步各讲哪几条 */
  const G = {
    carbon: {
      name: "碳及其氧化物（碳三角）", sum: "CO 与 CO_{2} 可以相互转化",
      nodes: { C: ["C", 270, 168], CO: ["CO", 112, 452], CO2: ["CO_{2}", 428, 452] },
      entries: [
        { e: ["C", "CO2", "to"], eq: "C + O_{2} =点燃= CO_{2}" },
        { e: ["C", "CO", "to"], eq: "2C + O_{2} =点燃= 2CO" },
        { e: ["CO", "CO2", "to"], eq: "2CO + O_{2} =点燃= 2CO_{2}" },
        { e: ["CO", "CO2", "to"], eq: "CO + CuO =△= Cu + CO_{2}" },
        { e: ["CO2", "CO", "to"], eq: "CO_{2} + C =高温= 2CO" } ],
      groups: [[0], [1], [2, 3], [4]],
      cap: ["碳三角：C、CO、CO<sub>2</sub> 三种物质。箭头“→”表示前一种物质可以转化为后一种。",
        "① 氧气充足时，碳<b>充分燃烧</b>，生成二氧化碳。",
        "② 氧气不足时，碳<b>不充分燃烧</b>，生成一氧化碳。",
        "③④ CO 能燃烧，也能还原氧化铜，都生成 CO<sub>2</sub>，体现了 CO 的<b>可燃性和还原性</b>。",
        "⑤ 高温下 CO<sub>2</sub> 与碳反应生成 CO，这个反应<b>吸收热量</b>。",
        "碳三角完整了：C 可以转化为 CO 和 CO<sub>2</sub>，CO 与 CO<sub>2</sub> 可以<b>相互转化</b>。"] },
    calcium: {
      name: "钙的化合物（钙三角）", sum: "三种物质首尾相连，循环转化",
      nodes: { CaCO3: ["CaCO_{3}", 270, 168], CaO: ["CaO", 112, 452], CaOH2: ["Ca(OH)_{2}", 428, 452] },
      entries: [
        { e: ["CaCO3", "CaO", "to"], eq: "CaCO_{3} =高温= CaO + CO_{2}↑" },
        { e: ["CaO", "CaOH2", "to"], eq: "CaO + H_{2}O == Ca(OH)_{2}" },
        { e: ["CaOH2", "CaCO3", "to"], eq: "Ca(OH)_{2} + CO_{2} == CaCO_{3}↓ + H_{2}O" },
        { e: ["CaOH2", "CaCO3", "to"], eq: "Ca(OH)_{2} + Na_{2}CO_{3} == CaCO_{3}↓ + 2NaOH" } ],
      groups: [[0], [1], [2], [3]],
      cap: ["钙三角：石灰石的主要成分 CaCO<sub>3</sub>、生石灰 CaO、熟石灰 Ca(OH)<sub>2</sub>。",
        "① 高温煅烧石灰石，CaCO<sub>3</sub> 分解成生石灰和 CO<sub>2</sub>，工业上用它制生石灰。",
        "② 生石灰与水反应生成熟石灰，<b>放出大量的热</b>。生石灰常用作干燥剂。",
        "③ 熟石灰与 CO<sub>2</sub> 反应生成 CaCO<sub>3</sub>：澄清石灰水变浑浊，石灰浆抹墙后变硬。",
        "④ 熟石灰与碳酸钠溶液反应，也生成 CaCO<sub>3</sub> 白色沉淀，同时得到 NaOH。",
        "三种物质首尾相连：CaCO<sub>3</sub> → CaO → Ca(OH)<sub>2</sub> → CaCO<sub>3</sub>，形成一个循环。"] },
    copper: {
      name: "铜及其化合物的转化", sum: "铜元素在四种物质之间转化",
      nodes: { CuO: ["CuO", 270, 150], Cu: ["Cu", 92, 330], CuOH2: ["Cu(OH)_{2}", 448, 330], CuSO4: ["CuSO_{4}", 270, 510] },
      entries: [
        { e: ["Cu", "CuO", "to"], eq: "2Cu + O_{2} =△= 2CuO" },
        { e: ["CuO", "Cu", "to"], eq: "H_{2} + CuO =△= Cu + H_{2}O" },
        { e: ["CuO", "CuSO4", "to"], eq: "CuO + H_{2}SO_{4} == CuSO_{4} + H_{2}O" },
        { e: ["CuSO4", "CuOH2", "to"], eq: "CuSO_{4} + 2NaOH == Cu(OH)_{2}↓ + Na_{2}SO_{4}" },
        { e: ["CuOH2", "CuSO4", "to"], eq: "Cu(OH)_{2} + H_{2}SO_{4} == CuSO_{4} + 2H_{2}O" },
        { e: ["CuSO4", "Cu", "to"], eq: "Fe + CuSO_{4} == FeSO_{4} + Cu" },
        { e: ["CuOH2", "CuO", "to"], eq: "Cu(OH)_{2} =△= CuO + H_{2}O" } ],
      groups: [[0, 1], [2], [3, 4], [5, 6]],
      cap: ["铜的转化：单质 Cu、氧化物 CuO、盐 CuSO<sub>4</sub>、碱 Cu(OH)<sub>2</sub>。箭头表示可以转化为。",
        "① 铜在空气中加热变成黑色的 CuO；② 用 H<sub>2</sub>（或 C、CO）还原 CuO，又得到红色的铜。",
        "③ CuO 与稀硫酸反应：黑色固体溶解，溶液变成<b>蓝色</b>（CuSO<sub>4</sub>）。",
        "④ CuSO<sub>4</sub> 溶液与 NaOH 溶液反应，生成<b>蓝色沉淀</b> Cu(OH)<sub>2</sub>；⑤ 它能溶于稀硫酸。",
        "⑥ 铁比铜活泼，能把铜从 CuSO<sub>4</sub> 溶液中置换出来；⑦ Cu(OH)<sub>2</sub> 受热分解成 CuO。",
        "四种物质连成网。推断题常从“蓝色溶液”“蓝色沉淀”“黑色固体”“红色固体”入手。"] },
    acid: {
      name: "酸的化学性质（以盐酸为例）", sum: "酸溶液中都含有 H^{+}",
      nodes: { A: ["酸", 270, 330], I: ["指示剂", 270, 146], M: ["活泼金属", 444, 272], O: ["金属氧化物", 378, 486], B: ["碱", 162, 486], Sa: ["盐", 96, 272] },
      entries: [
        { e: ["A", "I", "line"], text: "使紫色石蕊溶液变红，无色酚酞溶液不变色" },
        { e: ["A", "M", "line"], eq: "Fe + 2HCl == FeCl_{2} + H_{2}↑" },
        { e: ["A", "O", "line"], eq: "Fe_{2}O_{3} + 6HCl == 2FeCl_{3} + 3H_{2}O" },
        { e: ["A", "B", "line"], eq: "NaOH + HCl == NaCl + H_{2}O" },
        { e: ["A", "Sa", "line"], eq: "CaCO_{3} + 2HCl == CaCl_{2} + H_{2}O + CO_{2}↑" } ],
      groups: [[0], [1], [2], [3, 4]],
      cap: ["酸的五条化学性质：中间是酸，周围是能与酸作用的五类物质，短线表示能相互作用。",
        "① 酸溶液能使紫色石蕊溶液变红，不能使无色酚酞溶液变色。",
        "② 酸 + 活泼金属 → 盐 + 氢气。铁与盐酸反应有气泡，溶液变成浅绿色（FeCl<sub>2</sub>）。",
        "③ 酸 + 金属氧化物 → 盐 + 水。铁锈溶解、溶液变黄（FeCl<sub>3</sub>），可用来除铁锈。",
        "④ 酸 + 碱 → 盐 + 水（中和反应）；⑤ 酸 + 某些盐，如与碳酸钙反应放出 CO<sub>2</sub>。",
        "酸有相似的化学性质，是因为酸溶液中都含有 <b>H<sup>+</sup></b>。"] },
    base: {
      name: "碱的化学性质", sum: "碱溶液中都含有 OH^{−}",
      nodes: { B: ["碱", 270, 330], I: ["指示剂", 120, 170], N: ["非金属氧化物", 420, 170], A: ["酸", 120, 490], Sa: ["盐", 420, 490] },
      entries: [
        { e: ["B", "I", "line"], text: "使紫色石蕊溶液变蓝，无色酚酞溶液变红" },
        { e: ["B", "N", "line"], eq: "CO_{2} + 2NaOH == Na_{2}CO_{3} + H_{2}O" },
        { e: ["B", "N", "line"], eq: "CO_{2} + Ca(OH)_{2} == CaCO_{3}↓ + H_{2}O" },
        { e: ["B", "A", "line"], eq: "NaOH + HCl == NaCl + H_{2}O" },
        { e: ["B", "Sa", "line"], eq: "2NaOH + CuSO_{4} == Cu(OH)_{2}↓ + Na_{2}SO_{4}" } ],
      groups: [[0], [1, 2], [3], [4]],
      cap: ["碱的四条化学性质：中间是碱，周围是能与碱作用的四类物质，短线表示能相互作用。",
        "① 碱溶液能使紫色石蕊溶液变蓝，使无色酚酞溶液变红。",
        "② 碱 + 某些非金属氧化物 → 盐 + 水：NaOH 溶液吸收 CO<sub>2</sub>；③ 石灰水检验 CO<sub>2</sub>。",
        "④ 碱 + 酸 → 盐 + 水，这是<b>中和反应</b>。",
        "⑤ 碱 + 某些盐，如 NaOH 溶液与 CuSO<sub>4</sub> 溶液反应，生成蓝色的 Cu(OH)<sub>2</sub> 沉淀。",
        "碱有相似的化学性质，是因为碱溶液中都含有 <b>OH<sup>−</sup></b>。"] },
    classes: {
      name: "单质、氧化物、酸、碱、盐", sum: "每一条反应都能生成盐",
      nodes: { MO: ["金属氧化物", 112, 150], NO: ["非金属氧化物", 434, 150], A: ["酸", 152, 300], B: ["碱", 400, 300], M: ["金属", 70, 452], Sa: ["盐", 276, 452] },
      entries: [
        { e: ["M", "A", "line"], eq: "Zn + H_{2}SO_{4} == ZnSO_{4} + H_{2}↑" },
        { e: ["M", "Sa", "line"], eq: "Fe + CuSO_{4} == FeSO_{4} + Cu" },
        { e: ["MO", "A", "line"], eq: "Fe_{2}O_{3} + 6HCl == 2FeCl_{3} + 3H_{2}O" },
        { e: ["NO", "B", "line"], eq: "CO_{2} + Ca(OH)_{2} == CaCO_{3}↓ + H_{2}O" },
        { e: ["A", "B", "line"], eq: "NaOH + HCl == NaCl + H_{2}O" },
        { e: ["A", "Sa", "line"], eq: "CaCO_{3} + 2HCl == CaCl_{2} + H_{2}O + CO_{2}↑" },
        { e: ["B", "Sa", "line"], eq: "2NaOH + CuSO_{4} == Cu(OH)_{2}↓ + Na_{2}SO_{4}" },
        { e: ["Sa", "Sa", "line"], eq: "Na_{2}CO_{3} + CaCl_{2} == CaCO_{3}↓ + 2NaCl" } ],
      groups: [[0, 1], [2, 3], [4], [5, 6, 7]],
      cap: ["五类物质：金属、氧化物、酸、碱、盐。短线表示两类物质之间能发生反应。",
        "① 活泼金属 + 酸 → 盐 + 氢气；② 金属 + 盐 → 新金属 + 新盐（活泼的置换不活泼的）。",
        "③ 金属氧化物 + 酸 → 盐 + 水；④ 非金属氧化物 + 碱 → 盐 + 水。",
        "⑤ 酸 + 碱 → 盐 + 水，这是中和反应。",
        "⑥ 酸 + 盐、⑦ 碱 + 盐、⑧ 盐 + 盐，都是复分解反应，生成物中要有沉淀、气体或水。",
        "这些反应都能生成盐。要制取某种盐，可以从图中找路线。"] }
  };
  const KEYS = ["carbon", "calcium", "copper", "acid", "base", "classes"];
  const NUM = "①②③④⑤⑥⑦⑧⑨";
  const PX = 540;                                       // 右栏左边

  function eqDraw(g, x, y, str, o = {}){
    const maxW = o.maxW || 470; let size = o.size || 22;
    for (;;){
      const gg = S(g, "g", { opacity: o.opacity }); let w = 0;
      const m = str.match(/^(.*?)\s*=([^=]*)=\s*(.*)$/), col = o.fill || "ink";
      const put = s => { const t = T(gg, w, y, s, { size, fill: col, weight: o.weight || 400, halo: false }); w += t.getComputedTextLength(); };
      if (!m) put(str);
      else {
        put(m[1]); w += 8;
        const cs = Math.max(15, size * 0.72); let cw = 0, ct = null;
        if (m[2]){ ct = T(gg, 0, y - size * 0.62, m[2], { size: cs, anchor: "middle", fill: col, halo: false }); cw = ct.getComputedTextLength(); }
        const ew = Math.max(34, cw + 12); if (ct) ct.setAttribute("x", w + ew / 2);
        S(gg, "line", { x1: w, y1: y - size * 0.42, x2: w + ew, y2: y - size * 0.42, stroke: col, "stroke-width": 1.8 });
        S(gg, "line", { x1: w, y1: y - size * 0.18, x2: w + ew, y2: y - size * 0.18, stroke: col, "stroke-width": 1.8 });
        w += ew + 8; put(m[3]);
      }
      if (w <= maxW || size <= 16){ gg.setAttribute("transform", `translate(${o.anchor === "middle" ? x - w / 2 : x},0)`); if (o.measure) g.removeChild(gg); return size; }
      g.removeChild(gg); size -= 1;
    }
  }

  /* 节点的大小（先量字宽） */
  function nodeBox(g, n){
    const isF = /[A-Za-z]/.test(n[0]), size = isF ? 24 : 20;
    const t = T(g, -999, -999, n[0], { size, halo: false }), w = Math.max(60, t.getComputedTextLength() + 30); g.removeChild(t);
    return { x: n[1], y: n[2], w, h: 46, size, text: n[0] };
  }
  /* 从中心 c 朝 p 方向射出，与矩形边界（外扩 pad）的交点 */
  function rim(b, p, pad = 7){
    const dx = p[0] - b.x, dy = p[1] - b.y, hw = b.w / 2 + pad, hh = b.h / 2 + pad;
    const t = Math.min(Math.abs(dx) > 1e-9 ? hw / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-9 ? hh / Math.abs(dy) : Infinity);
    return [b.x + dx * t, b.y + dy * t];
  }

  function build(P, g){
    const D = G[P.graph], boxes = {};
    for (const id in D.nodes) boxes[id] = nodeBox(g, D.nodes[id]);
    // 把节点等比放大，铺满左边的作图区 [36, 128, 524, 548]（自环要多留 70 的空）
    const bs = Object.values(boxes), loop = D.entries.some(en => en.e[0] === en.e[1]);
    const X0 = 36, Y0 = 130, X1 = 514, Y1 = loop ? 476 : 548;
    const cx = (Math.min(...bs.map(b => b.x - b.w / 2)) + Math.max(...bs.map(b => b.x + b.w / 2))) / 2, cy = (Math.min(...bs.map(b => b.y)) + Math.max(...bs.map(b => b.y))) / 2;
    let f = 3; const tx = (X0 + X1) / 2, ty = (Y0 + Y1) / 2;
    bs.forEach(b => { const dx = b.x - cx, dy = b.y - cy;
      if (Math.abs(dx) > 1) f = Math.min(f, ((X1 - X0) / 2 - b.w / 2) / Math.abs(dx));
      if (Math.abs(dy) > 1) f = Math.min(f, ((Y1 - Y0) / 2 - b.h / 2) / Math.abs(dy)); });
    f = Math.max(1, Math.min(f, 1.35));
    bs.forEach(b => { b.x = tx + (b.x - cx) * f; b.y = ty + (b.y - cy) * f; });
    const cen = geo.centroid(Object.values(boxes).map(b => [b.x, b.y]));
    // 合并同一条边上的方程式
    const edges = [];
    D.entries.forEach((en, i) => {
      const [a, b, type] = en.e;
      let ed = edges.find(x => x.a === a && x.b === b);
      if (!ed){ ed = { a, b, type, items: [] }; edges.push(ed); }
      ed.items.push(i);
      en.edge = ed; en.group = D.groups.findIndex(gr => gr.includes(i));
    });
    edges.forEach(ed => {
      ed.group = Math.min(...ed.items.map(i => D.entries[i].group));
      const A = boxes[ed.a], B = boxes[ed.b];
      if (ed.a === ed.b){ ed.loop = true; ed.lab = [A.x + 62, A.y + 64]; return; }
      const pair = edges.some(x => x.a === ed.b && x.b === ed.a);
      const u = geo.unit([B.x - A.x, B.y - A.y]); let nrm = [-u[1], u[0]];
      let off = 0;
      if (pair){ off = 11; }
      else { const m = [(A.x + B.x) / 2, (A.y + B.y) / 2]; if (geo.dot(nrm, geo.sub(m, cen)) < 0) nrm = [-nrm[0], -nrm[1]]; }
      const shift = [nrm[0] * off, nrm[1] * off];
      const p0 = rim(A, [B.x + shift[0], B.y + shift[1]]), p1 = rim(B, [A.x + shift[0], A.y + shift[1]]);
      ed.p0 = [p0[0] + shift[0], p0[1] + shift[1]]; ed.p1 = [p1[0] + shift[0], p1[1] + shift[1]];
      const mid = geo.mid(ed.p0, ed.p1), ld = (pair ? 22 : 20);
      ed.lab = [mid[0] + nrm[0] * ld, mid[1] + nrm[1] * ld];
    });
    return { D, boxes, edges, cen };
  }

  function drawEdge(g, ed, t, color){
    if (t <= 0) return;
    if (ed.loop){ const b = ed.boxA;
      const x = b.x, y = b.y + b.h / 2 + 4, d = `M${x - 18} ${y} C${x - 70} ${y + 78} ${x + 70} ${y + 78} ${x + 18} ${y}`;
      const pth = S(g, "path", { d, fill: "none", stroke: color, "stroke-width": 2.6, "stroke-linecap": "round" });
      const L = 200; pth.setAttribute("stroke-dasharray", `${L * t} ${L}`); return; }
    const e = [lerp(ed.p0[0], ed.p1[0], ease(t)), lerp(ed.p0[1], ed.p1[1], ease(t))];
    if (ed.type === "to") arrow(g, ed.p0[0], ed.p0[1], e[0], e[1], color, 2.8, { head: 12 });
    else S(g, "line", { x1: ed.p0[0], y1: ed.p0[1], x2: e[0], y2: e[1], stroke: color, "stroke-width": 2.8, "stroke-linecap": "round" });
  }

  return {
    id: "chem-reaction-network", subject: "化学", module: "盐和化肥", title: "物质之间的转化关系",
    desc: "画常见物质的转化关系图：碳三角、钙三角、铜的转化、酸的五条通性、碱的四条通性、单质氧化物酸碱盐的相互关系。箭头表示可以转化为，短线表示能相互反应，每条都配一个配平的化学方程式。适合复习和推断题。",
    kps: ["碳和碳的氧化物的转化", "生石灰、熟石灰、石灰石的转化", "酸的化学性质", "碱的化学性质", "单质、氧化物、酸、碱、盐的相互关系", "物质推断题"],
    params: [
      { key: "graph", label: "关系图", values: KEYS, names: ["碳三角：C、CO、CO₂", "钙三角：CaO、Ca(OH)₂、CaCO₃", "铜的转化：Cu、CuO、CuSO₄、Cu(OH)₂", "酸的五条通性", "碱的四条通性", "单质、氧化物、酸、碱、盐"] } ],
    presets: [
      { name: "碳三角", p: { graph: "carbon" } },
      { name: "钙三角", p: { graph: "calcium" } },
      { name: "铜的转化", p: { graph: "copper" } },
      { name: "酸的五条通性", p: { graph: "acid" } },
      { name: "碱的四条通性", p: { graph: "base" } },
      { name: "五类物质的关系", p: { graph: "classes" } } ],
    stepNames: ["摆出物质", "关系（一）", "关系（二）", "关系（三）", "关系（四）", "完整关系图"],
    caption(P, s){ return G[P.graph].cap[s]; },
    draw(g, P, s, k){
      const { D, boxes, edges } = build(P, g), A = i => vis(s, k, i);
      edges.forEach(ed => { ed.boxA = boxes[ed.a]; });
      T(g, 24, 38, "物质之间的转化关系", { size: 27, fill: "main", weight: 600, halo: false });
      // 图例
      const types = new Set(edges.map(e => e.type));
      let lx = 26;
      if (types.has("to")){ arrow(g, lx, 76, lx + 40, 76, "ink", 2.4, { head: 10 }); const t = T(g, lx + 50, 82, "表示可以转化为", { size: 17, fill: "aux", halo: false }); lx += 60 + t.getComputedTextLength() + 26; }
      if (types.has("line")){ S(g, "line", { x1: lx, y1: 76, x2: lx + 40, y2: 76, stroke: "ink", "stroke-width": 2.4 }); T(g, lx + 50, 82, "表示能相互反应", { size: 17, fill: "aux", halo: false }); }

      const grpOf = s0 => s0 - 1;                         // 第 s 步讲第 s-1 组
      const cur = s >= 1 && s <= 4 ? grpOf(s) : -1;
      // 边
      edges.forEach(ed => {
        const st = ed.group + 1, a = A(st); if (a <= 0) return;
        const isCur = s >= 1 && s <= 4 && ed.items.some(i => D.entries[i].group === cur);
        drawEdge(g, ed, s === st ? sub(a, 0, 0.5) : 1, isCur ? "key" : "main");
      });
      // 节点
      const ids = Object.keys(boxes);
      ids.forEach((id, i) => {
        const b = boxes[id], t = s === 0 ? sub(k, i * 0.1, i * 0.1 + 0.3) : 1; if (t <= 0) return;
        const hot = s >= 1 && s <= 4 && edges.some(ed => (ed.a === id || ed.b === id) && ed.items.some(j => D.entries[j].group === cur));
        const center = (P.graph === "acid" && id === "A") || (P.graph === "base" && id === "B");
        const gg = S(g, "g", { opacity: t });
        S(gg, "rect", { x: b.x - b.w / 2, y: b.y - b.h / 2, width: b.w, height: b.h, rx: 10, fill: center ? "mainS" : hot ? "keyS" : "soft", stroke: hot ? "key" : center ? "main" : "ink", "stroke-width": hot || center ? 2.6 : 2 });
        T(gg, b.x, b.y + b.size * 0.36, b.text, { size: b.size, anchor: "middle", weight: 600, halo: false });
        if (s === 0) pulse(g, [b.x, b.y], sub(k, i * 0.1 + 0.1, i * 0.1 + 0.45), "main", 20);
      });
      // 边上的编号
      edges.forEach(ed => {
        const st = ed.group + 1; if (A(st) <= 0) return;
        const shown = ed.items.filter(i => { const gi = D.entries[i].group + 1; return s > gi || (s === gi && k >= 0.4); });
        if (!shown.length) return;
        const isCur = s >= 1 && s <= 4 && ed.items.some(i => D.entries[i].group === cur);
        T(g, ed.lab[0], ed.lab[1] + 7, shown.map(i => NUM[i]).join(""), { size: 19, anchor: "middle", fill: isCur ? "key" : "main", weight: 600, opacity: s === ed.group + 1 ? sub(k, 0.4, 0.6) : 1 });
      });

      /* 右栏：方程式 */
      T(g, PX, 104, D.name, { size: 21, weight: 600, halo: false });
      S(g, "line", { x1: PX, y1: 118, x2: 936, y2: 118, stroke: "grid", "stroke-width": 2 });
      const n = D.entries.length, rowH = Math.min(66, 400 / n), y0 = 130;
      const fs = Math.min(...D.entries.filter(en => en.eq).map(en => eqDraw(g, 0, 0, en.eq, { size: n <= 5 ? 23 : 21, maxW: 936 - PX - 34, measure: true })));
      D.entries.forEach((en, i) => {
        const st = en.group + 1, a = A(st); if (a <= 0) return;
        const order = D.groups[en.group].indexOf(i), o = s === st ? sub(a, 0.35 + order * 0.18, 0.6 + order * 0.18) : 1; if (o <= 0) return;
        const y = y0 + i * rowH, isCur = s === st, gg = S(g, "g", { opacity: o });
        if (isCur) S(gg, "rect", { x: PX - 8, y: y + 2, width: 936 - PX + 12, height: rowH - 6, rx: 8, fill: "keyS" });
        const yb = y + rowH / 2 + 12;
        T(gg, PX, yb, NUM[i], { size: 20, fill: isCur ? "key" : "main", weight: 600, halo: false });
        eqDraw(gg, PX + 30, yb, en.text || en.eq, { size: en.text ? 20 : fs, maxW: 936 - PX - 34 });
      });
      // 完整关系图：小结
      const a5 = A(5);
      if (a5 > 0){
        const gg = S(g, "g", { opacity: a5 });
        S(gg, "rect", { x: PX - 8, y: 532, width: 936 - PX + 12, height: 50, rx: 10, fill: "okS" });
        eqDraw(gg, PX + 10, 566, D.sum, { size: 22, fill: "ok", weight: 600, maxW: 936 - PX - 18 });
      }
    }
  };
})());
