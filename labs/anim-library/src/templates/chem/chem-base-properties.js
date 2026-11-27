/* 碱的化学性质：四条通性总图 → 所选性质的实验 → 现象 → 规律与方程式 → 应用（或变质的进一步检验）→ 原因分析 */
JY.register((() => {
  const { S, T, ease, clamp, lerp, vis, sub, pulse, arrow, uid } = JY;
  // 物质本身的颜色（溶液、沉淀），都画在有 ink 轮廓的容器里或带 ink 描边
  const C = { litmus: "#8B5CB8", blue: "#3D6FD0", phph: "#E2457A", turbid: "#E4E7E1", cuso4: "#5B9BE0", cuoh: "#2F6CC4", white: "#F2F3EE" };
  const BASE = {
    NaOH: { name: "氢氧化钠", sol: "氢氧化钠溶液", f: "NaOH", cat: "Na^{+}", catH: "Na<sup>+</sup>", cCol: "aux", nC: 3, nO: 3 },
    CaOH2: { name: "氢氧化钙", sol: "澄清石灰水", f: "Ca(OH)_{2}", cat: "Ca^{2+}", catH: "Ca<sup>2+</sup>", cCol: "alt", nC: 2, nO: 4 }
  };
  const NODES = [
    { key: "indicator", title: "酸碱指示剂", sub: "石蕊变蓝，酚酞变红" },
    { key: "oxide", title: "非金属氧化物", sub: "→ 盐 + 水" },
    { key: "acid", title: "酸", sub: "→ 盐 + 水" },
    { key: "salt", title: "某些盐", sub: "→ 新碱 + 新盐" } ];
  const NODE_OF = { indicator: 0, oxide: 1, acid: 2, salt: 3, spoil: 1 };

  function info(P){
    const B = BASE[P.base], na = P.base === "NaOH", node = NODE_OF[P.show];
    switch (P.show){
      case "indicator": return { node, B,
        op: `向紫色石蕊溶液和无色酚酞溶液中分别滴入几滴${B.sol}，振荡。`,
        ph: `紫色石蕊溶液<b>变成蓝色</b>，无色酚酞溶液<b>变成红色</b>。`,
        ruleCap: `规律：<b>碱溶液能使紫色石蕊溶液变蓝，使无色酚酞溶液变红。</b>`,
        eqText: "碱溶液使紫色石蕊溶液变蓝，使无色酚酞溶液变红",
        app: "用无色酚酞溶液检验溶液是否显碱性",
        appCap: `无色酚酞溶液遇碱溶液变红，所以常用它<b>检验溶液是否显碱性</b>。` };
      case "oxide": return na ? { node, B,
        op: `向两个充满 CO<sub>2</sub> 的软塑料瓶中分别注入等体积的氢氧化钠溶液和水，拧紧瓶盖，振荡。`,
        ph: `两个瓶子都变瘪，加氢氧化钠溶液的<b>瘪得更厉害</b>：CO<sub>2</sub> 与氢氧化钠反应了。直接通 CO<sub>2</sub> 看不到明显现象，要用对比实验证明。`,
        ruleCap: `碱 + 非金属氧化物 → 盐 + 水。氢氧化钠与二氧化碳反应生成碳酸钠和水。`,
        rule: "碱 + 某些非金属氧化物 → 盐 + 水", eqs: [["2NaOH + CO_{2}", "Na_{2}CO_{3} + H_{2}O"]],
        app: "氢氧化钠要密封保存；用氢氧化钠溶液吸收二氧化碳",
        appCap: `氢氧化钠在空气中会吸水潮解，还会与 CO<sub>2</sub> 反应而变质，所以要<b>密封保存</b>；也常用它的溶液<b>吸收 CO<sub>2</sub></b>。` }
        : { node, B,
        op: `把二氧化碳通入澄清石灰水中。`,
        ph: `澄清石灰水<b>变浑浊</b>：生成了难溶于水的碳酸钙。`,
        ruleCap: `碱 + 非金属氧化物 → 盐 + 水。生成的碳酸钙是白色沉淀，所以石灰水变浑浊。`,
        rule: "碱 + 某些非金属氧化物 → 盐 + 水", eqs: [["Ca(OH)_{2} + CO_{2}", "CaCO_{3}↓ + H_{2}O"]],
        app: "用澄清石灰水检验二氧化碳；石灰浆抹墙会变硬",
        appCap: `实验室用<b>澄清石灰水检验二氧化碳</b>；用石灰浆抹墙，墙面会慢慢变白变硬，也是这个反应。` };
      case "acid": return { node, B,
        op: `在${B.sol}中滴入几滴酚酞溶液，溶液变红；再用滴管慢慢滴入稀盐酸，边滴边振荡。`,
        ph: `溶液的红色逐渐变浅，最后<b>变成无色</b>：碱被酸反应掉了。这个反应本身没有明显现象，要借助酚酞。`,
        ruleCap: `碱 + 酸 → 盐 + 水，这样的反应叫做<b>中和反应</b>。`,
        rule: "碱 + 酸 → 盐 + 水（中和反应）", eqs: [na ? ["NaOH + HCl", "NaCl + H_{2}O"] : ["Ca(OH)_{2} + 2HCl", "CaCl_{2} + 2H_{2}O"]],
        app: na ? "利用中和反应处理工厂的酸性废水" : "用熟石灰改良酸性土壤",
        appCap: na ? `应用：工厂的酸性废水可以用碱<b>中和</b>后再排放。` : `应用：农业上用<b>熟石灰</b>（氢氧化钙）<b>改良酸性土壤</b>。` };
      case "salt": return na ? { node, B,
        op: `向硫酸铜溶液中滴入氢氧化钠溶液。`,
        ph: `产生<b>蓝色沉淀</b>（氢氧化铜），溶液的蓝色变浅。`,
        ruleCap: `碱 + 盐 → 新碱 + 新盐。生成的氢氧化铜难溶于水，是蓝色沉淀。`,
        rule: "碱 + 某些盐 → 新碱 + 新盐", eqs: [["2NaOH + CuSO_{4}", "Cu(OH)_{2}↓ + Na_{2}SO_{4}"]],
        app: "看到蓝色沉淀，可以判断溶液中含有铜离子",
        appCap: `应用：氢氧化铜是<b>蓝色沉淀</b>，常用这个现象<b>鉴别含铜离子的溶液</b>。` }
        : { node, B,
        op: `向碳酸钠溶液中滴入澄清石灰水。`,
        ph: `产生<b>白色沉淀</b>（碳酸钙）。`,
        ruleCap: `碱 + 盐 → 新碱 + 新盐。氢氧化钙与碳酸钠交换成分，生成碳酸钙沉淀和氢氧化钠。`,
        rule: "碱 + 某些盐 → 新碱 + 新盐", eqs: [["Ca(OH)_{2} + Na_{2}CO_{3}", "CaCO_{3}↓ + 2NaOH"]],
        app: "工业上用纯碱和熟石灰制取烧碱",
        appCap: `应用：工业上用<b>纯碱（碳酸钠）和熟石灰</b>反应制取<b>烧碱（氢氧化钠）</b>。` };
      default: return na ? { node, B, spoil: true,
        op: `氢氧化钠会与空气中的 CO<sub>2</sub> 反应而变质。取少量样品溶于水，滴入<b>足量</b>稀盐酸（盐酸先与氢氧化钠反应）。`,
        ph: `<b>有气泡产生</b>，说明样品中有碳酸钠，<b>已经变质</b>；若没有气泡，说明没有变质。`,
        ruleCap: `第一个方程式是变质的原因，第二个是检验：碳酸钠遇盐酸放出二氧化碳。`,
        eqs: [["2NaOH + CO_{2}", "Na_{2}CO_{3} + H_{2}O"], ["Na_{2}CO_{3} + 2HCl", "2NaCl + H_{2}O + CO_{2}↑"]], tags: ["变质", "检验"],
        appCap: `是否<b>完全</b>变质？取样溶于水，加<b>过量氯化钙溶液</b>除尽碳酸钠（白色沉淀），静置后取上层清液滴酚酞：变红是部分变质，不变红是全部变质。`,
        eq4: ["Na_{2}CO_{3} + CaCl_{2}", "CaCO_{3}↓ + 2NaCl"],
        why: [["为什么不直接滴酚酞？", "key"], ["碳酸钠溶液也显碱性，也会使酚酞变红", "ink"], ["为什么不用氢氧化钙溶液？", "key"], ["它和碳酸钠反应会生成氢氧化钠", "ink"]],
        whyCap: `碳酸钠溶液也显碱性，所以要先用过量氯化钙除尽碳酸钠再滴酚酞；不能用氢氧化钙，因为它会生成氢氧化钠，干扰检验。` }
        : { node, B, spoil: true,
        op: `氢氧化钙会与空气中的 CO<sub>2</sub> 反应生成碳酸钙而变质。取少量样品，滴入<b>足量</b>稀盐酸。`,
        ph: `<b>有气泡产生</b>，说明样品中有碳酸钙，<b>已经变质</b>；若没有气泡，说明没有变质。`,
        ruleCap: `第一个方程式是变质的原因，第二个是检验：碳酸钙遇盐酸放出二氧化碳。`,
        eqs: [["Ca(OH)_{2} + CO_{2}", "CaCO_{3}↓ + H_{2}O"], ["CaCO_{3} + 2HCl", "CaCl_{2} + H_{2}O + CO_{2}↑"]], tags: ["变质", "检验"],
        appCap: `是否<b>完全</b>变质？取样加水充分振荡，静置后取上层清液滴酚酞：变红说明还有氢氧化钙，是部分变质；不变红是全部变质。`,
        note4: "碳酸钙难溶于水，清液变红只能是氢氧化钙",
        why: [["为什么取上层清液滴酚酞？", "key"], ["碳酸钙难溶于水，不会使酚酞变红", "ink"], ["清液变红，说明还有氢氧化钙", "ink"], ["所以是部分变质", "ok"]],
        whyCap: `碳酸钙难溶于水，不影响酚酞；氢氧化钙微溶于水，溶液显碱性。所以清液变红就说明还有氢氧化钙。` };
    }
  }

  /* ---------- 仪器 ---------- */
  const tubeD = (cx, top, w, h) => { const r = w / 2, yb = top + h - r; return `M${cx - r} ${top} L${cx - r} ${yb} A${r} ${r} 0 0 0 ${cx + r} ${yb} L${cx + r} ${top}`; };
  function liquid(g, cx, top, w, h, level, fill, o = {}){
    const r = w / 2 - 2.4, yb = top + h - w / 2; if (level > yb) level = yb;
    return S(g, "path", { d: `M${cx - r} ${level} L${cx - r} ${yb} A${r} ${r} 0 0 0 ${cx + r} ${yb} L${cx + r} ${level} Z`, fill, opacity: o.opacity });
  }
  function tube(g, cx, top, w, h, o = {}){
    S(g, "path", { d: tubeD(cx, top, w, h), fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round", opacity: o.opacity });
    S(g, "path", { d: `M${cx - w / 2 - 5} ${top - 3} Q${cx - w / 2} ${top - 1} ${cx - w / 2} ${top + 5} M${cx + w / 2 + 5} ${top - 3} Q${cx + w / 2} ${top - 1} ${cx + w / 2} ${top + 5}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round", opacity: o.opacity });
  }
  function dropper(g, x, tip, o = {}){
    const gg = S(g, "g", { opacity: o.opacity });
    S(gg, "path", { d: `M${x - 4} ${tip - 62} L${x - 4} ${tip - 8} L${x} ${tip} L${x + 4} ${tip - 8} L${x + 4} ${tip - 62}`, fill: "bg", stroke: "ink", "stroke-width": 2, "stroke-linejoin": "round" });
    S(gg, "ellipse", { cx: x, cy: tip - 76, rx: 10, ry: 16, fill: "shade", stroke: "ink", "stroke-width": 2 });
    return gg;
  }
  function drop(g, x, y0, y1, t, fill){ if (t <= 0 || t >= 1) return; S(g, "ellipse", { cx: x, cy: lerp(y0, y1, t * t), rx: 4, ry: 5.5, fill, stroke: "ink", "stroke-width": 1.2 }); }
  function bubbles(g, x0, x1, yb, yt, n, phase, o = {}){
    const gg = S(g, "g", { opacity: o.opacity });
    for (let i = 0; i < n; i++){
      const f = ((i * 0.618 + phase) % 1 + 1) % 1, x = x0 + (x1 - x0) * ((i * 0.37 + 0.13) % 1) + Math.sin(f * 9 + i) * 2;
      S(gg, "circle", { cx: x, cy: lerp(yb, yt, f), r: 2.6 + (i % 3) * 1.1, fill: "bg", "fill-opacity": 0.6, stroke: "ink", "stroke-width": 1.3 });
    }
    return gg;
  }
  /* 沉淀：在管底一片区域里出现的小颗粒 */
  const rnd = i => { const v = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return v - Math.floor(v); };
  function floc(g, cx, ybot, w, h, n, fill, t){
    if (t <= 0) return; const gg = S(g, "g", { opacity: clamp(t * 2, 0, 1) }), settle = ease(t), yc = ybot - w / 2;
    for (let i = 0; i < n; i++){
      const fx = rnd(i * 2 + 1), fy = Math.sqrt(rnd(i * 2 + 2)), r = 3 + (i % 3), Ri = w / 2 - 3 - r;
      const dx = (fx * 2 - 1) * Ri, x = cx + dx, floor = yc + Math.sqrt(Math.max(0, Ri * Ri - dx * dx));
      const y = Math.min(floor - fy * h * 0.8, lerp(ybot - h * 3 - fy * 40, floor - fy * h, settle));
      S(gg, "circle", { cx: x, cy: y, r, fill, stroke: "ink", "stroke-width": 0.9 });
    }
  }
  function leader(g, p, q, o = {}){ S(g, "line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: o.color || "aux", "stroke-width": 1.4, opacity: o.opacity }); }
  /* 软塑料瓶：pinch 是瓶身向里瘪进去的深度 */
  function bottle(g, x, top, pinch, liq, o = {}){
    const W = 104, b0 = top + 46, b1 = top + 226, l = x - W / 2, r = x + W / 2, m = (b0 + b1) / 2;
    const d = `M${x - 15} ${top + 10} C${x - 15} ${top + 30} ${l} ${top + 28} ${l} ${b0} Q${l + pinch * 2} ${m} ${l} ${b1 - 10} Q${l} ${b1} ${l + 10} ${b1} L${r - 10} ${b1} Q${r} ${b1} ${r} ${b1 - 10} Q${r - pinch * 2} ${m} ${r} ${b0} C${r} ${top + 28} ${x + 15} ${top + 30} ${x + 15} ${top + 10}`;
    const gg = S(g, "g", { opacity: o.opacity });
    if (liq > 0){ const id = uid("btl"); const cp = S(S(gg, "defs", {}), "clipPath", { id }); S(cp, "path", { d: d + "Z" });
      S(gg, "rect", { x: l, y: b1 - 34 * liq, width: W, height: 34 * liq, fill: "liquid", "clip-path": `url(#${id})` }); }
    S(gg, "path", { d, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    S(gg, "rect", { x: x - 18, y: top - 6, width: 36, height: 18, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2 });
    return gg;
  }

  /* ---------- 四条通性总图：t=0 在舞台中间（大），t=1 缩到左上角（小） ---------- */
  function overview(g, D, a0, t, ohm){
    const cx = lerp(480, 192, t), cy = lerp(312, 215, t), R = lerp(210, 110, t), bw = lerp(220, 118, t), bh = lerp(72, 38, t), ts = lerp(25, 17, t), cr = lerp(62, 40, t);
    const subO = clamp(1 - t * 3, 0, 1), grow = ease(sub(a0, 0, 0.25));
    NODES.forEach((n, i) => {
      const ap = sub(a0, 0.2 + i * 0.14, 0.45 + i * 0.14); if (ap <= 0) return;
      const ang = (-135 + 90 * i) * Math.PI / 180, x = cx + R * Math.cos(ang), y = cy + R * Math.sin(ang), hl = i === D.node ? sub(a0, 0.85, 1) > 0.5 : false;
      const ex = x - Math.cos(ang) * bh * 0.6, ey = y - Math.sin(ang) * bh * 0.6;
      S(g, "line", { x1: cx + cr * Math.cos(ang), y1: cy + cr * Math.sin(ang), x2: lerp(cx + cr * Math.cos(ang), ex, ease(ap)), y2: lerp(cy + cr * Math.sin(ang), ey, ease(ap)), stroke: hl ? "key" : "aux", "stroke-width": hl ? 2.6 : 2 });
      const gg = S(g, "g", { opacity: ap });
      S(gg, "rect", { x: x - bw / 2, y: y - bh / 2, width: bw, height: bh, rx: 9, fill: hl ? "keyS" : "soft", stroke: hl ? "key" : "aux", "stroke-width": hl ? 2.6 : 1.6 });
      if (subO > 0){
        T(gg, x, y - 6, n.title, { size: ts, anchor: "middle", weight: 600, fill: hl ? "key" : "ink", halo: false });
        T(gg, x, y + 22, n.sub, { size: 17, anchor: "middle", opacity: subO, halo: false });
      } else T(gg, x, y + ts * 0.35, n.title, { size: ts, anchor: "middle", weight: 600, fill: hl ? "key" : "ink", halo: false });
    });
    if (grow > 0){
      S(g, "circle", { cx, cy, r: cr * grow, fill: "mainS", stroke: "main", "stroke-width": 2.6 });
      const fs = lerp(34, 24, t);
      if (ohm > 0){
        T(g, cx, cy - cr * 0.12, "碱", { size: fs, anchor: "middle", weight: 600, fill: "main", halo: false });
        T(g, cx, cy + cr * 0.58, "OH^{−}", { size: 18, anchor: "middle", weight: 600, fill: "key", halo: false, opacity: ohm });
      } else T(g, cx, cy + fs * 0.35, "碱", { size: fs, anchor: "middle", weight: 600, fill: "main", halo: false, opacity: grow });
    }
    return { cx, cy };
  }

  /* ---------- 实验画面。op：操作进度，ph：现象进度，lab：现象标注透明度 ---------- */
  function experiment(g, P, D, op, ph, lab){
    const B = D.B, na = P.base === "NaOH";
    if (P.show === "indicator"){
      const xs = [560, 760], top = 176, w = 48, h = 214, lev = top + 96;
      const dl = sub(op, 0.25, 0.55) * (1 - sub(ph, 0.6, 1));
      xs.forEach((x, i) => {
        const gg = S(g, "g", { opacity: clamp(op * 3, 0, 1) });
        liquid(gg, x, top, w, h, lev, i === 0 ? C.litmus : "liquid");
        if (ph > 0) liquid(gg, x, top, w, h, lev, i === 0 ? C.blue : C.phph, { opacity: ease(ph) });
        tube(gg, x, top, w, h);
        T(gg, x, top + h + 32, i === 0 ? "紫色石蕊溶液" : "无色酚酞溶液", { size: 18, anchor: "middle", halo: false });
        if (dl > 0){ dropper(g, x, top - 22, { opacity: dl }); for (let j = 0; j < 2; j++) drop(g, x, top - 18, lev, sub(op, 0.55 + j * 0.2, 0.75 + j * 0.2), "liquid"); }
      });
      if (dl > 0) T(g, 660, 120, "滴入" + B.sol, { size: 19, anchor: "middle", fill: "main", halo: false, opacity: dl });
      if (lab > 0){ T(g, 598, lev + 50, "变蓝", { size: 21, weight: 600, fill: "key", halo: false, opacity: lab }); T(g, 798, lev + 50, "变红", { size: 21, weight: 600, fill: "key", halo: false, opacity: lab }); }
      return;
    }
    if (P.show === "oxide" && na){
      const xs = [560, 780], top = 150, pin = [26, 9];
      xs.forEach((x, i) => {
        const gg = S(g, "g", { opacity: clamp(op * 3, 0, 1) });
        bottle(gg, x, top, pin[i] * ease(ph), sub(op, 0.4, 0.9));
        T(gg, x, top + 120, "CO_{2}", { size: 20, anchor: "middle", fill: "aux", halo: false });
        T(gg, x, top + 262, i === 0 ? "注入氢氧化钠溶液" : "注入等体积的水", { size: 18, anchor: "middle", halo: false, opacity: sub(op, 0.4, 0.8) });
        if (lab > 0) T(gg, x, top - 22, i === 0 ? "瘪得更厉害" : "稍微变瘪", { size: 20, anchor: "middle", weight: 600, fill: i === 0 ? "key" : "aux", halo: false, opacity: lab });
      });
      return;
    }
    if (P.show === "oxide"){
      const x = 640, top = 186, w = 56, h = 214, lev = top + 84, yb = top + h;
      const gg = S(g, "g", { opacity: clamp(op * 3, 0, 1) });
      liquid(gg, x, top, w, h, lev, "liquid");
      if (ph > 0){ liquid(gg, x, top, w, h, lev, C.turbid, { opacity: 0.85 * ease(ph) });
        for (let i = 0; i < 16; i++) S(gg, "circle", { cx: x - 18 + ((i * 0.37) % 1) * 36, cy: lev + 10 + ((i * 0.61) % 1) * (h - 84 - 36), r: 1.7, fill: "aux", opacity: ease(ph) }); }
      tube(gg, x, top, w, h);
      const conn = sub(op, 0.35, 0.8);
      if (conn > 0){
        const d = `M${470} ${top - 60} L${x - 12} ${top - 60} Q${x} ${top - 60} ${x} ${top - 48} L${x} ${yb - 40}`;
        S(gg, "path", { d, fill: "none", stroke: "ink", "stroke-width": 7, opacity: ease(conn) });
        S(gg, "path", { d, fill: "none", stroke: "bg", "stroke-width": 3, opacity: ease(conn) });
        arrow(gg, 420, top - 60, 462, top - 60, "main", 2.6, { opacity: ease(conn) });
        T(gg, 410, top - 53, "CO_{2}", { size: 20, anchor: "end", fill: "main", weight: 600, halo: false, opacity: ease(conn) });
      }
      if (ph > 0) bubbles(gg, x - 6, x + 6, yb - 38, lev + 4, 5, ph * 3, { opacity: clamp(ph * 4, 0, 1) });
      T(gg, x, yb + 32, "澄清石灰水", { size: 18, anchor: "middle", halo: false });
      if (lab > 0){ leader(gg, [x + 26, lev + 50], [x + 70, lev + 50], { opacity: lab }); T(gg, x + 76, lev + 57, "变浑浊", { size: 21, weight: 600, fill: "key", halo: false, opacity: lab }); }
      return;
    }
    if (P.show === "acid"){
      const x = 610, top = 176, w = 56, h = 220, lev = top + 100 - 18 * ease(ph);
      const gg = S(g, "g", { opacity: clamp(op * 3, 0, 1) });
      liquid(gg, x, top, w, h, lev, "liquid");
      const red = sub(op, 0.2, 0.45) * (1 - ease(ph));
      if (red > 0) liquid(gg, x, top, w, h, lev, C.phph, { opacity: red });
      tube(gg, x, top, w, h);
      const dOp = sub(op, 0.5, 0.75);
      if (dOp > 0){
        dropper(g, x, top - 22, { opacity: dOp });
        for (let j = 0; j < 3; j++) drop(g, x, top - 18, lev, ph > 0 && ph < 1 ? (ph * 5 + j / 3) % 1 : 0, "liquid");
        T(g, x + 24, top - 84, "稀盐酸", { size: 19, fill: "main", halo: false, opacity: dOp });
      }
      T(gg, x, top + h + 32, "滴有酚酞的" + B.sol, { size: 18, anchor: "middle", halo: false, opacity: sub(op, 0.2, 0.5) });
      if (lab > 0){
        leader(gg, [x + 26, lev + 40], [x + 76, lev + 40], { opacity: lab });
        T(gg, x + 82, lev + 36, "红色逐渐褪去", { size: 20, weight: 600, fill: "key", halo: false, opacity: lab });
        T(gg, x + 82, lev + 64, "最后变成无色", { size: 20, weight: 600, fill: "key", halo: false, opacity: lab });
      }
      return;
    }
    if (P.show === "salt"){
      const x = 610, top = 176, w = 58, h = 220, lev = top + 104 - 14 * ease(ph), yb = top + h;
      const gg = S(g, "g", { opacity: clamp(op * 3, 0, 1) });
      liquid(gg, x, top, w, h, lev, na ? C.cuso4 : "liquid", { opacity: na ? 1 - 0.45 * ease(ph) : 1 });
      floc(gg, x, yb, w, 34, 40, na ? C.cuoh : C.white, ph);
      tube(gg, x, top, w, h);
      const dOp = sub(op, 0.5, 0.75);
      if (dOp > 0){
        dropper(g, x, top - 22, { opacity: dOp });
        for (let j = 0; j < 3; j++) drop(g, x, top - 18, lev, ph > 0 && ph < 1 ? (ph * 5 + j / 3) % 1 : 0, "liquid");
        T(g, x + 24, top - 84, na ? "氢氧化钠溶液" : "澄清石灰水", { size: 19, fill: "main", halo: false, opacity: dOp });
      }
      T(gg, x, yb + 32, na ? "硫酸铜溶液" : "碳酸钠溶液", { size: 18, anchor: "middle", halo: false });
      if (lab > 0){ leader(gg, [x + 22, yb - 30], [x + 76, yb - 50], { opacity: lab }); T(gg, x + 82, yb - 44, na ? "产生蓝色沉淀" : "产生白色沉淀", { size: 20, weight: 600, fill: "key", halo: false, opacity: lab }); }
      return;
    }
  }
  /* 变质检验：第一部分（加足量稀盐酸）；fade 是被下一个实验替换时的淡出 */
  function spoilTest(g, P, op, ph, lab, fade){
    const na = P.base === "NaOH", x = 610, top = 176, w = 58, h = 220, lev = top + 110 - 16 * ease(ph), yb = top + h;
    const gg = S(g, "g", { opacity: clamp(op * 3, 0, 1) * (1 - fade) });
    liquid(gg, x, top, w, h, lev, "liquid");
    if (!na) floc(gg, x, yb, w, 16, 18, C.white, 1 - ease(ph) * 0.85);
    if (ph > 0) bubbles(gg, x - 20, x + 20, yb - 12, lev + 4, 12, ph * 2.4, { opacity: clamp(ph * 4, 0, 1) * (1 - 0.6 * sub(ph, 0.9, 1)) });
    tube(gg, x, top, w, h);
    const dOp = sub(op, 0.5, 0.75);
    if (dOp > 0){
      dropper(gg, x, top - 22, { opacity: dOp });
      for (let j = 0; j < 3; j++) drop(gg, x, top - 18, lev, ph > 0 && ph < 1 ? (ph * 5 + j / 3) % 1 : 0, "liquid");
      T(gg, x + 24, top - 84, "足量稀盐酸", { size: 19, fill: "main", halo: false, opacity: dOp });
    }
    T(gg, x, yb + 32, na ? "样品溶液" : "样品加水", { size: 18, anchor: "middle", halo: false });
    if (lab > 0){
      leader(gg, [x + 26, lev + 40], [x + 76, lev + 40], { opacity: lab });
      T(gg, x + 82, lev + 47, "有气泡：已变质", { size: 20, weight: 600, fill: "key", halo: false, opacity: lab });
      T(gg, x + 82, lev + 77, "无气泡：没变质", { size: 18, fill: "aux", halo: false, opacity: lab });
    }
  }
  /* 变质检验：第二部分（是否完全变质） */
  function spoilFull(g, P, t){
    if (t <= 0) return;
    const na = P.base === "NaOH", xa = 520, xb = 740, top = 176, w = 54, h = 214, yb = top + h, lev = top + 80;
    const ga = S(g, "g", { opacity: sub(t, 0, 0.3) });
    liquid(ga, xa, top, w, h, lev, "liquid");
    floc(ga, xa, yb, w, 20, 24, C.white, sub(t, 0.1, 0.5));
    tube(ga, xa, top, w, h);
    T(ga, xa, yb + 32, na ? "加过量 CaCl_{2} 溶液" : "样品加水，静置", { size: 18, anchor: "middle", halo: false });
    leader(ga, [xa + 20, yb - 18], [xa + 56, yb - 44], {});
    T(ga, xa + 62, yb - 38, na ? "白色沉淀" : "难溶物", { size: 18, halo: false });
    const tb = sub(t, 0.35, 0.7);
    if (tb > 0){
      arrow(g, xa + 40, top + 40, xb - 40, top + 40, "aux", 2.4, { opacity: tb });
      T(g, (xa + xb) / 2, top + 26, "取上层清液", { size: 17, anchor: "middle", fill: "aux", halo: false, opacity: tb });
      const gb = S(g, "g", { opacity: tb });
      liquid(gb, xb, top, w, h, lev + 30, "liquid");
      liquid(gb, xb, top, w, h, lev + 30, C.phph, { opacity: sub(t, 0.6, 0.9) });
      tube(gb, xb, top, w, h);
      T(gb, xb, yb + 32, "滴入酚酞", { size: 18, anchor: "middle", halo: false });
    }
    const tc = sub(t, 0.75, 1);
    if (tc > 0){
      T(g, xb + 46, lev + 52, "变红：部分变质", { size: 20, weight: 600, fill: "key", halo: false, opacity: tc });
      T(g, xb + 46, lev + 84, "不变红：全部变质", { size: 18, fill: "aux", halo: false, opacity: tc });
    }
  }

  function equation(g, cx, y, left, right, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), size = o.size || 30;
    const a = T(gg, 0, y, left, { size, weight: 600, halo: false }); let x = a.getComputedTextLength() + 12;
    const eqW = size * 1.5;
    S(gg, "line", { x1: x, y1: y - size * 0.42, x2: x + eqW, y2: y - size * 0.42, stroke: "ink", "stroke-width": 2.4 });
    S(gg, "line", { x1: x, y1: y - size * 0.2, x2: x + eqW, y2: y - size * 0.2, stroke: "ink", "stroke-width": 2.4 }); x += eqW + 12;
    const b = T(gg, x, y, right, { size, weight: 600, halo: false }); x += b.getComputedTextLength();
    gg.setAttribute("transform", `translate(${cx - x / 2},0)`);
    return { x0: cx - x / 2, x1: cx + x / 2 };
  }

  return {
    id: "chem-base-properties", subject: "化学", module: "酸和碱", title: "碱的化学性质",
    desc: "碱的四条化学性质（与指示剂、非金属氧化物、酸、某些盐作用）以及氢氧化钠（或氢氧化钙）变质的检验。选一条性质和一种碱，演示实验、现象、方程式和应用，最后说明原因（碱溶液中都有 OH⁻，或变质检验的道理）。",
    kps: ["碱的化学性质（通性）", "二氧化碳与氢氧化钠反应的对比实验", "用澄清石灰水检验二氧化碳", "中和反应", "氢氧化钠变质的检验", "碱具有通性的原因"],
    params: [
      { key: "show", label: "展示", values: ["indicator", "oxide", "acid", "salt", "spoil"], names: ["与指示剂作用", "与非金属氧化物（CO₂）", "与酸（中和反应）", "与某些盐", "变质的检验"] },
      { key: "base", label: "碱", values: ["NaOH", "CaOH2"], names: ["氢氧化钠", "氢氧化钙"] } ],
    presets: [
      { name: "CO₂ 通入石灰水", p: { show: "oxide", base: "CaOH2" } },
      { name: "CO₂ 与 NaOH（软塑料瓶）", p: { show: "oxide", base: "NaOH" } },
      { name: "与指示剂作用", p: { show: "indicator", base: "NaOH" } },
      { name: "NaOH 与硫酸铜", p: { show: "salt", base: "NaOH" } },
      { name: "熟石灰改良酸性土壤", p: { show: "acid", base: "CaOH2" } },
      { name: "氢氧化钠变质的检验", p: { show: "spoil", base: "NaOH" } } ],
    stepNames: ["四条通性", "实验操作", "实验现象", "规律与方程式", "应用与拓展", "原因分析"],
    caption(P, s){
      const D = info(P), B = D.B;
      switch (s){
        case 0: return D.spoil ? `碱有四条相似的化学性质。${B.name}露置在空气中会与二氧化碳反应而<b>变质</b>，用到的是碱与<b>非金属氧化物</b>的反应。`
          : `碱有四条相似的化学性质：能与指示剂、某些非金属氧化物、酸和某些盐作用。这里看${B.name}<b>与${NODES[D.node].title}</b>的反应。`;
        case 1: return D.op;
        case 2: return D.ph;
        case 3: return D.ruleCap;
        case 4: return D.appCap;
        default: return D.spoil ? D.whyCap : `不同的碱为什么有相似的化学性质？因为碱溶液中都含有<b>氢氧根离子 OH<sup>−</sup></b>。${B.sol}中有 ${B.catH} 和 OH<sup>−</sup>。`;
      }
    },
    draw(g, P, s, k){
      const D = info(P), B = D.B;
      T(g, 24, 38, D.spoil ? B.name + "变质的检验" : "碱的化学性质", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const o = overview(g, D, a0, ease(sub(a1, 0, 0.4)), D.spoil ? 0 : sub(a5, 0.3, 0.7));
      if (s === 0 && k < 1) pulse(g, [o.cx, o.cy], sub(a0, 0.85, 1), "key", 60);
      const op = sub(a1, 0.35, 1);
      if (D.spoil){
        if (op > 0) spoilTest(g, P, op, a2, sub(a2, 0.55, 1), sub(a4, 0, 0.3));
        spoilFull(g, P, sub(a4, 0.25, 1));
      } else if (op > 0) experiment(g, P, D, op, a2, sub(a2, 0.55, 1));
      // 规律与方程式
      if (a3 > 0){
        if (D.eqs && D.eqs.length === 2){
          D.eqs.forEach((e, i) => { const y = 480 + i * 44, al = sub(a3, i * 0.4, 0.6 + i * 0.4); if (al <= 0) return;
            const r = equation(g, 500, y, e[0], e[1], { size: 26, opacity: al });
            T(g, r.x0 - 16, y, D.tags[i] + "：", { size: 19, anchor: "end", fill: "main", weight: 600, halo: false, opacity: al }); });
        } else if (D.eqs){
          T(g, 480, 468, D.rule, { size: 21, anchor: "middle", fill: "main", weight: 600, halo: false, opacity: sub(a3, 0, 0.4) });
          equation(g, 480, 516, D.eqs[0][0], D.eqs[0][1], { opacity: sub(a3, 0.3, 1) });
        } else T(g, 480, 506, D.eqText, { size: 26, anchor: "middle", weight: 600, halo: false, opacity: sub(a3, 0, 0.6) });
      }
      if (a4 > 0){
        if (!D.spoil) T(g, 480, 566, "应用：" + D.app, { size: 20, anchor: "middle", fill: "ok", weight: 600, halo: false, opacity: a4 });
        else if (D.eq4){ const r = equation(g, 520, 572, D.eq4[0], D.eq4[1], { size: 22, opacity: sub(a4, 0.5, 1) });
          T(g, r.x0 - 14, 572, "除尽碳酸钠：", { size: 19, anchor: "end", fill: "ok", weight: 600, halo: false, opacity: sub(a4, 0.5, 1) }); }
        else T(g, 480, 572, D.note4, { size: 20, anchor: "middle", fill: "ok", weight: 600, halo: false, opacity: sub(a4, 0.5, 1) });
      }
      // 原因分析
      if (a5 > 0){
        const gg = S(g, "g", { opacity: sub(a5, 0, 0.4) }), y0 = 334;
        S(gg, "rect", { x: 22, y: y0, width: 334, height: 104, rx: 10, fill: "soft", stroke: "aux", "stroke-width": 1.4 });
        if (D.spoil){
          D.why.forEach(([t, c], i) => T(gg, 36, y0 + 27 + i * 24, t, { size: 16, fill: c, weight: c === "ink" ? 400 : 600, halo: false, opacity: sub(a5, 0.1 + i * 0.2, 0.3 + i * 0.2) }));
        } else {
          T(gg, 36, y0 + 26, B.sol + "中：", { size: 17, halo: false });
          T(gg, 36 + (B.sol.length + 2) * 17, y0 + 26, "（水分子没有画出）", { size: 15, fill: "aux", halo: false });
          const ions = []; const nC = B.nC, nO = B.nO;
          for (let i = 0, c = 0, h = 0; i < nC + nO; i++){ if ((h * nC <= c * nO) && h < nO){ ions.push("O"); h++; } else { ions.push("C"); c++; } }
          const rad = e => e === "O" ? 21 : 20, wsum = ions.reduce((t, e) => t + 2 * rad(e) + 8, -8);
          let x = 189 - wsum / 2;
          ions.forEach((e, i) => {
            const r = rad(e), cx = x + r, cy = y0 + 66 + (i % 2 ? 3 : -3), t = sub(a5, 0.1 + i * 0.05, 0.4 + i * 0.05), hot = e === "O" && a5 >= 0.7;
            if (t > 0){
              S(gg, "circle", { cx, cy, r: r * ease(t), fill: e === "O" ? "aO" : B.cCol, stroke: hot ? "key" : "ink", "stroke-width": hot ? 3 : 1.8 });
              if (t >= 1) T(gg, cx, cy + 5, e === "O" ? "OH^{−}" : B.cat, { size: 15, anchor: "middle", weight: 600, fill: "tX", halo: false });
            }
            x += 2 * r + 8;
          });
        }
      }
    }
  };
})());
