/* 质量守恒定律：四个称量实验（红磷在密闭容器中燃烧 / 铁钉与硫酸铜溶液 / 盐酸与碳酸钠粉末（敞口） / 镁条在空气中燃烧） */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, lerp, vis, sub } = JY;
  // 天平
  const CX = 300, BL = 125, BR = 475, BY = 356, PIVY = 364, PLEN = 96, BASEY = 468, TABLE = 492;
  const PL = 190, PR = 410, PANW = 176, PANY = 308, LIFT = 28;
  const RX = 560;                                                   // 右栏文字的左端
  // 物质本身的颜色（化学模板允许的例外，都配 ink 描边）
  const C_RED_P = "#C8432F", C_CU = "#B5562F", C_FE = "#8C9399", C_MG = "#C9CED3", C_WHITE = "#FFFFFF", C_SMOKE = "#F1F1F1";
  const C_BLUE = [64, 140, 214], C_GREEN = [178, 214, 160], C_FLAME = "#FFB020", C_FLAME2 = "#E0631A", C_LIGHT = "#FFF3B0", C_RAY = "#E5A400";
  const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(",")})`;

  const EXP = {
    P: { name: "红磷在密闭容器中燃烧", result: 0,
      eqL: ["4P", "5O_{2}"], cond: "点燃", eqR: ["2P_{2}O_{5}"], atoms: [["P", 4, 4], ["O", 10, 10]],
      phen: ["红磷燃烧，产生大量白烟，放出热量；", "气球先胀大，冷却后变瘪。"],
      why: ["锥形瓶塞紧，气球缓冲瓶内气压，", "没有物质进出装置，参加反应的和", "生成的物质都称到了，总质量不变。"] },
    Fe: { name: "铁钉与硫酸铜溶液反应", result: 0,
      eqL: ["Fe", "CuSO_{4}"], cond: "", eqR: ["FeSO_{4}", "Cu"], atoms: [["Fe", 1, 1], ["Cu", 1, 1], ["S", 1, 1], ["O", 4, 4]],
      phen: ["铁钉表面覆盖一层红色物质，", "溶液由蓝色逐渐变为浅绿色。"],
      why: ["没有气体参加反应，也没有气体生成，", "反应物和生成物都留在锥形瓶里，", "所以称得的总质量不变。"] },
    Na2CO3: { name: "盐酸与碳酸钠粉末（敞口）", result: -1,
      eqL: ["Na_{2}CO_{3}", "2HCl"], cond: "", eqR: ["2NaCl", "H_{2}O", "CO_{2}↑"], atoms: [["Na", 2, 2], ["C", 1, 1], ["O", 3, 3], ["H", 2, 2], ["Cl", 2, 2]],
      phen: ["产生大量气泡，", "碳酸钠粉末逐渐减少。"],
      why: ["生成的 CO_{2} 从敞口的烧杯逸散到", "空气中，反应后没有称到，所以变轻。", "仍遵守质量守恒定律，应在密闭容器中做。"] },
    Mg: { name: "镁条在空气中燃烧", result: 1,
      eqL: ["2Mg", "O_{2}"], cond: "点燃", eqR: ["2MgO"], atoms: [["Mg", 2, 2], ["O", 2, 2]],
      phen: ["剧烈燃烧，发出耀眼的白光，放出热量，", "生成白色固体。"],
      why: ["空气中的 O_{2} 参加了反应，反应前", "没有称到它，所以生成物比镁条重。", "仍遵守质量守恒定律。"] }
  };

  /* ---------- 化学方程式（等号上写条件），居中或左对齐，超宽自动缩小 ---------- */
  function equation(g, x, y, L, cond, R, o = {}){
    const size = o.size || 22, gg = S(g, "g", { opacity: o.opacity }); let w = 0;
    const put = s => { const t = T(gg, w, y, s, { size, halo: false, weight: o.weight || 600, fill: o.fill || "ink" }); w += t.getComputedTextLength(); };
    const plus = () => { w += size * 0.3; put("+"); w += size * 0.3; };
    L.forEach((m, i) => { if (i) plus(); put(m); });
    w += size * 0.35; const eqW = Math.max(size * 1.9, cond.length * size * 0.72 + 14);
    S(gg, "line", { x1: w, y1: y - size * 0.42, x2: w + eqW, y2: y - size * 0.42, stroke: o.fill || "ink", "stroke-width": 2 });
    S(gg, "line", { x1: w, y1: y - size * 0.2, x2: w + eqW, y2: y - size * 0.2, stroke: o.fill || "ink", "stroke-width": 2 });
    if (cond) T(gg, w + eqW / 2, y - size * 0.62, cond, { size: Math.max(15, size * 0.68), anchor: "middle", halo: false });
    w += eqW + size * 0.35;
    R.forEach((m, i) => { if (i) plus(); put(m); });
    const sc = Math.min(1, (o.maxW || 400) / w), x0 = o.anchor === "start" ? x : x - w * sc / 2;
    gg.setAttribute("transform", `translate(${x0},${y * (1 - sc)}) scale(${sc})`);
    return w * sc;
  }

  /* ---------- 天平 ---------- */
  function balance(g, theta){
    S(g, "line", { x1: 70, y1: TABLE, x2: 530, y2: TABLE, stroke: "ink", "stroke-width": 2.4 });
    for (let x = 80; x < 530; x += 22) S(g, "line", { x1: x, y1: TABLE + 2, x2: x - 10, y2: TABLE + 12, stroke: "aux", "stroke-width": 1.4 });
    S(g, "rect", { x: 115, y: BASEY, width: 370, height: TABLE - BASEY - 4, rx: 5, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
    S(g, "rect", { x: CX - 8, y: PIVY + 8, width: 16, height: BASEY - PIVY - 8, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
    const at = (d, r) => [CX - Math.sin(d * Math.PI / 180) * r, PIVY + Math.cos(d * Math.PI / 180) * r], r0 = PLEN - 20, r1 = PLEN + 2, pts = [];
    for (let d = -19; d <= 19; d += 2) pts.push(at(d, r1)); for (let d = 19; d >= -19; d -= 2) pts.push(at(d, r0));
    JY.poly(g, pts, { fill: "bg", stroke: "ink", width: 1.8 });
    for (let d = -15; d <= 15; d += 3){ const big = d === 0, p1 = at(d, r1 - 2), p2 = at(d, big ? r0 + 1 : r1 - 9);
      S(g, "line", { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: big ? "key" : "ink", "stroke-width": big ? 2.4 : 1.3 }); }
    [PL, PR].forEach(x => {
      S(g, "line", { x1: x, y1: BY, x2: x, y2: PANY + 8, stroke: "ink", "stroke-width": 5 });
      S(g, "path", { d: `M${x - PANW / 2} ${PANY} L${x + PANW / 2} ${PANY} L${x + PANW / 2 - 14} ${PANY + 9} L${x - PANW / 2 + 14} ${PANY + 9} Z`, fill: "soft", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" }); });
    S(g, "rect", { x: BL, y: BY, width: BR - BL, height: 14, rx: 4, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
    S(g, "polygon", { points: `${CX},${PIVY - 6} ${CX - 9},${PIVY + 9} ${CX + 9},${PIVY + 9}`, fill: "ink" });
    const tip = at(theta, PLEN);
    S(g, "line", { x1: CX, y1: PIVY, x2: tip[0], y2: tip[1], stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
    S(g, "circle", { cx: CX, cy: PIVY, r: 3.5, fill: "bg", stroke: "ink", "stroke-width": 1.6 });
    // 右盘砝码
    [[PR - 52, 34, 42], [PR - 10, 28, 34], [PR + 26, 22, 27]].forEach(([x, w, h]) => {
      const y = PANY - h;
      S(g, "rect", { x: x + w * 0.32, y: y - 6, width: w * 0.36, height: 7, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
      S(g, "rect", { x, y, width: w, height: h, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2 }); });
  }

  /* ---------- 四套装置。cx, by：装置底面中点。ph：0 反应前，1 反应中（t 为进度），2 反应后 ---------- */
  const clipOf = (g, pts) => { const id = JY.uid("cm"), cp = S(S(g, "defs", {}), "clipPath", { id }); S(cp, "polygon", { points: pts.map(p => p.join(",")).join(" ") }); return `url(#${id})`; };
  const flaskPts = (cx, by) => [[cx - 52, by], [cx + 52, by], [cx + 14, by - 92], [cx + 14, by - 122], [cx - 14, by - 122], [cx - 14, by - 92]];
  function flask(g, cx, by){ JY.poly(g, flaskPts(cx, by), { stroke: "ink", width: 2.6 }); }
  function stopper(g, cx, y){ S(g, "polygon", { points: `${cx - 18},${y - 18} ${cx + 18},${y - 18} ${cx + 15},${y} ${cx - 15},${y}`, fill: "shade", stroke: "ink", "stroke-width": 1.8 }); }
  function smoke(g, pts, op){ pts.forEach(([x, y, r]) => S(g, "circle", { cx: x, cy: y, r, fill: C_SMOKE, stroke: "aux", "stroke-width": 1.1, opacity: op })); }
  function flame(g, x, y, h, op = 1){
    if (h <= 0) return; const w = h * 0.45;
    S(g, "path", { d: `M${x} ${y - h} C${x + w} ${y - h * 0.45} ${x + w} ${y} ${x} ${y} C${x - w} ${y} ${x - w} ${y - h * 0.45} ${x} ${y - h} Z`, fill: C_FLAME, stroke: C_FLAME2, "stroke-width": 1.6, opacity: op });
  }
  function nail(g, a, b, coat){
    S(g, "line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: "ink", "stroke-width": 6.4, "stroke-linecap": "round" });
    S(g, "line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: coat > 0.5 ? C_CU : C_FE, "stroke-width": 3.6, "stroke-linecap": "round" });
    const u = JY.geo.unit(JY.geo.sub(b, a)), v = [-u[1], u[0]];
    S(g, "line", { x1: a[0] + v[0] * 6, y1: a[1] + v[1] * 6, x2: a[0] - v[0] * 6, y2: a[1] - v[1] * 6, stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" });
  }

  function appP(g, cx, by, ph, t){
    const out = { labels: [["气球", by - 178, cx - 14, by - 178], ["红磷", by - 46, cx - 9, by - 14], ["细沙", by - 16, cx - 40, by - 6]], box: [cx - 66, by - 220, cx + 66, by + 4] };
    const clip = clipOf(g, flaskPts(cx, by));
    // 细沙
    S(g, "rect", { x: cx - 50, y: by - 10, width: 100, height: 10, fill: "obj", "clip-path": clip });
    for (let i = 0; i < 14; i++) S(g, "circle", { cx: cx - 44 + i * 6.8, cy: by - 5 + (i % 2 ? 2 : -2), r: 1.2, fill: "ink", opacity: 0.6 });
    // 红磷（燃烧时变少）
    const burn = ph === 2 ? 1 : ph === 1 ? sub(t, 0.25, 0.7) : 0, ph2 = 1 - 0.55 * burn;
    S(g, "path", { d: `M${cx - 11 * ph2} ${by - 10} Q${cx} ${by - 10 - 16 * ph2} ${cx + 11 * ph2} ${by - 10} Z`, fill: C_RED_P, stroke: "ink", "stroke-width": 1.3 });
    // 白烟
    const sm = ph === 1 ? sub(t, 0.25, 0.5) * (1 - 0.6 * sub(t, 0.75, 1)) : ph === 2 ? 0.4 : 0;
    if (sm > 0){ const sg = S(g, "g", { "clip-path": clip }), pts = [];
      for (let i = 0; i < 22; i++){ const fx = ((i * 37) % 19) / 19, fy = ((i * 53) % 23) / 23; pts.push([cx - 44 + fx * 88 * (1 - fy * 0.55) + fy * 22, by - 14 - fy * 96, 5 + (i % 3) * 2]); }
      smoke(sg, pts, sm); }
    // 火焰
    if (ph === 1){ const f = sub(t, 0.22, 0.3) * (1 - sub(t, 0.62, 0.72)); flame(g, cx, by - 20, 26 * f * (1 + 0.12 * Math.sin(t * 60)), f); }
    flask(g, cx, by);
    // 玻璃管（下端碰到红磷）、瓶塞、气球
    const hot = ph === 1 ? sub(t, 0.02, 0.12) * (1 - sub(t, 0.25, 0.4)) : 0;
    S(g, "rect", { x: cx - 3, y: by - 160, width: 6, height: 143, fill: "bg", stroke: "ink", "stroke-width": 1.5 });
    if (hot > 0) S(g, "rect", { x: cx - 3, y: by - 40, width: 6, height: 23, fill: "key", opacity: hot });
    stopper(g, cx, by - 116);
    S(g, "rect", { x: cx - 3, y: by - 136, width: 6, height: 22, fill: "bg", stroke: "ink", "stroke-width": 1.5 });
    const rr = ph === 0 ? 11 : ph === 2 ? 7 : t < 0.72 ? lerp(11, 24, easeOut(sub(t, 0.25, 0.5))) : lerp(24, 7, ease(sub(t, 0.72, 1)));
    S(g, "ellipse", { cx, cy: by - 162 - rr, rx: rr * 0.86, ry: rr, fill: "keyS", stroke: "key", "stroke-width": 2 });
    S(g, "line", { x1: cx - 5, y1: by - 160, x2: cx + 5, y2: by - 160, stroke: "key", "stroke-width": 3 });
    out.labels[0][1] = by - 162 - rr; out.labels[0][3] = by - 162 - rr; out.labels[0][2] = cx - rr * 0.86;
    return out;
  }
  function appFe(g, cx, by, ph, t){
    const fx = cx - 26, out = { labels: [["硫酸铜", by - 64, fx - 30, by - 30], ["溶液", by - 42, null, null], ["铁钉", by - 32, null, null, cx + 64]], box: [fx - 64, by - 150, fx + 64, by + 4] };
    const clip = clipOf(g, flaskPts(fx, by)), col = ph === 2 ? 1 : ph === 1 ? ease(sub(t, 0.45, 1)) : 0, coat = ph === 2 ? 1 : ph === 1 ? sub(t, 0.4, 0.9) : 0;
    S(g, "rect", { x: fx - 60, y: by - 46, width: 120, height: 46, fill: mix(C_BLUE, C_GREEN, col), "clip-path": clip });
    S(g, "line", { x1: fx - 40, y1: by - 46, x2: fx + 40, y2: by - 46, stroke: "ink", "stroke-width": 1.4, opacity: 0.6 });
    // 铁钉：先放在锥形瓶旁边，反应时放进溶液
    const inside = [[[fx - 34, by - 8], [fx + 2, by - 26]], [[fx - 10, by - 6], [fx + 28, by - 18]], [[fx + 30, by - 6], [fx - 4, by - 30]]];
    const beside = [[[cx + 46, by - 5], [cx + 84, by - 5]], [[cx + 46, by - 12], [cx + 84, by - 12]], [[cx + 46, by - 19], [cx + 84, by - 19]]];
    const mv = ph === 2 ? 1 : ph === 1 ? ease(sub(t, 0.05, 0.4)) : 0;
    const cork = ph === 1 ? Math.sin(Math.PI * sub(t, 0.03, 0.45)) * 40 : 0;
    beside.forEach((b, i) => { const c = inside[i];
      const hop = Math.sin(Math.PI * mv) * 120, A = [lerp(b[0][0], c[0][0], mv), lerp(b[0][1], c[0][1], mv) - hop], B = [lerp(b[1][0], c[1][0], mv), lerp(b[1][1], c[1][1], mv) - hop];
      nail(g, A, B, coat); });
    flask(g, fx, by);
    stopper(g, fx, by - 116 - cork);
    if (ph !== 0) out.labels = [];
    out.fx = fx;
    return out;
  }
  function appNa(g, cx, by, ph, t){
    const out = { labels: [["稀盐酸", by - 74, cx - 2, by - 48], ["碳酸钠", by - 34, cx - 30, by - 8], ["粉末", by - 14, null, null]], box: [cx - 60, by - 96, cx + 60, by + 4], top: by - 90 };
    const pour = ph === 2 ? 1 : ph === 1 ? ease(sub(t, 0.05, 0.4)) : 0, rx = ph === 2 ? 1 : ph === 1 ? sub(t, 0.3, 1) : 0;
    const inner = [[cx - 52, by - 84], [cx - 52, by - 2], [cx + 52, by - 2], [cx + 52, by - 84]], bclip = clipOf(g, inner);
    // 烧杯里的液体（盐酸倒出来以后）
    const lv = by - 2 - 20 * pour;
    if (pour > 0) S(g, "rect", { x: cx - 54, y: lv, width: 108, height: by - lv, fill: "liquid", "clip-path": bclip });
    // 碳酸钠粉末（逐渐减少）
    const h = 1 - 0.8 * ease(rx);
    S(g, "path", { d: `M${cx - 48} ${by - 2} Q${cx - 30} ${by - 2 - 20 * h} ${cx - 8} ${by - 2 - 11 * h} Q${cx + 4} ${by - 2 - 6 * h} ${cx + 8} ${by - 2} Z`, fill: C_WHITE, stroke: "ink", "stroke-width": 1.3 });
    // 小试管：从靠着烧杯壁，倾倒到几乎躺下
    const ang = lerp(16, 58, pour) * Math.PI / 180, B0 = [cx + 26, by - 12], L = 72, u = [-Math.sin(ang), -Math.cos(ang)], v = [-u[1], u[0]];
    const tp = d => [B0[0] + u[0] * L + v[0] * d, B0[1] + u[1] * L + v[1] * d];
    const tube = [tp(9)];
    for (let i = 0; i <= 12; i++){ const f = Math.PI * i / 12; tube.push([B0[0] + 9 * Math.cos(f) * v[0] - 9 * Math.sin(f) * u[0], B0[1] + 9 * Math.cos(f) * v[1] - 9 * Math.sin(f) * u[1]]); }
    tube.push(tp(-9));
    const tclip = clipOf(g, tube), tl = lerp(by - 42, by + 2, sub(pour, 0, 0.85));
    S(g, "rect", { x: cx - 60, y: tl, width: 120, height: by + 10 - tl, fill: "liquid", "clip-path": tclip });
    JY.poly(g, tube, { close: false, stroke: "ink", width: 2 });
    // 气泡
    if (ph === 1 && rx > 0 && rx < 1){ for (let i = 0; i < 9; i++){ const q = (rx * 3 + i / 9) % 1, x = cx - 44 + (i * 29) % 80, y = lerp(by - 8, lv + 3, q);
      S(g, "circle", { cx: x, cy: y, r: 2.5 + (i % 3), fill: "bg", stroke: "ink", "stroke-width": 1.2, opacity: (1 - q) * Math.min(1, rx * 8) * (1 - sub(rx, 0.85, 1)) }); }
      const ga = sub(rx, 0.05, 0.25) * (1 - sub(rx, 0.85, 1));
      [-22, 10].forEach((dx, i) => { const y0 = by - 92 - ((rx * 2 + i * 0.5) % 1) * 30; arrow(g, cx + dx, y0, cx + dx, y0 - 26, "aux", 2.2, { head: 9, opacity: ga }); }); }
    // 烧杯（左上角有杯嘴）
    S(g, "path", { d: `M${cx - 62} ${by - 90} Q${cx - 54} ${by - 88} ${cx - 54} ${by - 80} L${cx - 54} ${by} L${cx + 54} ${by} L${cx + 54} ${by - 86}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round", "stroke-linecap": "round" });
    for (let i = 1; i <= 3; i++) S(g, "line", { x1: cx + 54, y1: by - 18 * i, x2: cx + 44, y2: by - 18 * i, stroke: "ink", "stroke-width": 1.2 });
    if (ph !== 0) out.labels = [];
    return out;
  }
  function appMg(g, cx, by, ph, t){
    const out = { labels: [["镁条", by - 46, cx - 22, by - 11], ["陶土网", by - 22, cx - 44, by - 5]], box: [cx - 70, by - 120, cx + 70, by + 4] };
    // 陶土网
    S(g, "rect", { x: cx - 64, y: by - 8, width: 128, height: 8, fill: "soft", stroke: "ink", "stroke-width": 1.8 });
    for (let x = cx - 58; x < cx + 62; x += 9) S(g, "line", { x1: x, y1: by - 8, x2: x, y2: by, stroke: "aux", "stroke-width": 1 });
    S(g, "ellipse", { cx, cy: by - 4, rx: 30, ry: 4, fill: "shade", stroke: "ink", "stroke-width": 1.2 });
    // 白色产物（落在网上）
    const burn = ph === 2 ? 1 : ph === 1 ? sub(t, 0.3, 0.85) : 0;
    if (burn > 0){ const h = 13 * Math.sqrt(burn);
      S(g, "path", { d: `M${cx - 34} ${by - 8} Q${cx - 14} ${by - 8 - h * 1.4} ${cx + 4} ${by - 8 - h} Q${cx + 20} ${by - 8 - h * 1.2} ${cx + 32} ${by - 8} Z`, fill: C_WHITE, stroke: "ink", "stroke-width": 1.3 }); }
    if (ph === 0){ S(g, "rect", { x: cx - 38, y: by - 13, width: 76, height: 5, rx: 1, fill: C_MG, stroke: "ink", "stroke-width": 1.4 }); return out; }
    if (ph === 2){ out.labels = []; return out; }
    out.labels = [];
    // 反应中：坩埚钳夹住镁条，在网上方燃烧
    const up = ease(sub(t, 0.02, 0.28)), held = (1 - sub(t, 0.88, 1));
    const E1 = [lerp(cx + 38, cx + 46, up), lerp(by - 10, by - 92, up)], E0 = [lerp(cx - 38, cx - 18, up), lerp(by - 10, by - 48, up)];
    const bp = JY.geo.lerp(E0, E1, burn * 0.92);
    if (burn < 1) S(g, "line", { x1: bp[0], y1: bp[1], x2: E1[0], y2: E1[1], stroke: "ink", "stroke-width": 6.4, "stroke-linecap": "round", opacity: held });
    if (burn < 1) S(g, "line", { x1: bp[0], y1: bp[1], x2: E1[0], y2: E1[1], stroke: C_MG, "stroke-width": 3.6, "stroke-linecap": "round", opacity: held });
    const tg = S(g, "g", { opacity: up * held });
    S(tg, "line", { x1: E1[0] - 4, y1: E1[1] + 2, x2: E1[0] + 62, y2: E1[1] - 38, stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" });
    S(tg, "line", { x1: E1[0] + 4, y1: E1[1] + 4, x2: E1[0] + 66, y2: E1[1] - 30, stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" });
    const fl = sub(t, 0.28, 0.34) * (1 - sub(t, 0.84, 0.88));
    if (fl > 0){ const R = 22 + 3 * Math.sin(t * 70);
      for (let i = 0; i < 10; i++){ const a = i * Math.PI / 5 + t * 3; S(g, "line", { x1: bp[0] + Math.cos(a) * (R - 4), y1: bp[1] + Math.sin(a) * (R - 4), x2: bp[0] + Math.cos(a) * (R + 12), y2: bp[1] + Math.sin(a) * (R + 12), stroke: C_RAY, "stroke-width": 2.4, opacity: fl, "stroke-linecap": "round" }); }
      S(g, "circle", { cx: bp[0], cy: bp[1], r: R, fill: C_LIGHT, stroke: C_RAY, "stroke-width": 1.6, opacity: fl * 0.95 });
      const pts = []; for (let i = 0; i < 4; i++){ const q = (t * 2.2 + i / 4) % 1; pts.push([bp[0] - 6 + (i % 2) * 14 + q * 10, bp[1] - 20 - q * 50, 5 + q * 4]); }
      smoke(g, pts, fl * 0.85); }
    return out;
  }
  const APP = { P: appP, Fe: appFe, Na2CO3: appNa, Mg: appMg }, SCALE = { P: 1, Fe: 1, Na2CO3: 1.25, Mg: 1.3 };

  return {
    id: "chem-mass-conservation", subject: "化学", module: "化学方程式", title: "质量守恒定律",
    desc: "用托盘天平做反应前后的称量实验：红磷在密闭锥形瓶中燃烧、铁钉与硫酸铜溶液（天平平衡），盐酸与碳酸钠粉末在敞口烧杯中、镁条在空气中燃烧（天平不平衡），分析原因，再用原子的种类、数目、质量不变作微观解释，得出质量守恒定律。",
    kps: ["质量守恒定律的内容", "验证质量守恒定律的实验（装置是否密闭）", "有气体参加或生成的反应称量不平衡的原因", "质量守恒定律的微观解释"],
    params: [
      { key: "exp", label: "实验", values: ["P", "Fe", "Na2CO3", "Mg"], names: ["红磷在密闭容器中燃烧", "铁钉与硫酸铜溶液", "盐酸与碳酸钠粉末（敞口）", "镁条在空气中燃烧"] } ],
    presets: [
      { name: "红磷在密闭容器中燃烧", p: { exp: "P" } },
      { name: "铁钉与硫酸铜溶液", p: { exp: "Fe" } },
      { name: "盐酸与碳酸钠（变轻）", p: { exp: "Na2CO3" } },
      { name: "镁条燃烧（变重）", p: { exp: "Mg" } } ],
    stepNames: ["反应前称量", "发生反应", "反应后称量", "分析原因", "微观解释", "得出定律"],
    dur: [1300, 3600, 1800, 1500, 1500, 1500],
    caption(P, s){
      const e = P.exp, m1 = "<i>m</i><sub>1</sub>", m2 = "<i>m</i><sub>2</sub>";
      switch (s){
        case 0: return {
          P: `锥形瓶底铺细沙，放一小块红磷，瓶塞上的玻璃管上端系一个小气球。整套装置放在左盘，用砝码使天平平衡，记为 ${m1}。`,
          Fe: `锥形瓶里装硫酸铜溶液，塞好瓶塞；几根用砂纸打磨干净的铁钉放在旁边，一起称量，天平平衡，记为 ${m1}。`,
          Na2CO3: `小烧杯里放碳酸钠粉末，再放进一支盛有稀盐酸的小试管，一起放在左盘上，用砝码使天平平衡，记为 ${m1}。`,
          Mg: `把用砂纸打磨干净的镁条和陶土网一起放在左盘上，用砝码使天平平衡，记为 ${m1}。` }[e];
        case 1: return {
          P: `取下锥形瓶，玻璃管下端灼烧至红热后迅速塞紧瓶塞，引燃红磷：产生大量白烟，气球先胀大，冷却后变瘪。细沙防止瓶底炸裂。`,
          Fe: `取下锥形瓶，把铁钉放进硫酸铜溶液再塞好：铁钉表面覆盖一层<b>红色物质</b>，溶液由<b>蓝色</b>逐渐变为<b>浅绿色</b>。`,
          Na2CO3: `取下小烧杯并倾斜，让试管里的盐酸流进烧杯与碳酸钠接触：立刻<b>产生大量气泡</b>，粉末逐渐减少。`,
          Mg: `用坩埚钳夹住镁条，在陶土网上方点燃：镁条剧烈燃烧，<b>发出耀眼的白光</b>，生成<b>白色固体</b>落在陶土网上。` }[e];
        case 2: return {
          P: `锥形瓶冷却后放回左盘，天平<b>仍然平衡</b>：${m2} = ${m1}。`,
          Fe: `把锥形瓶放回左盘，天平<b>仍然平衡</b>：${m2} = ${m1}。`,
          Na2CO3: `把烧杯放回左盘，<b>指针偏右</b>：左盘变轻了，${m2} &lt; ${m1}。`,
          Mg: `把陶土网和生成物放回左盘，<b>指针偏左</b>：左盘变重了，${m2} &gt; ${m1}。` }[e];
        case 3: return {
          P: `装置<b>密闭</b>，没有物质进出，参加反应的氧气和生成的五氧化二磷都在称量范围内。气球能缓冲气压，防止瓶塞被冲开。`,
          Fe: `这个反应<b>没有气体参加，也没有气体生成</b>，物质都留在锥形瓶里，所以总质量不变。`,
          Na2CO3: `生成的二氧化碳<b>逸散到空气中</b>，没有称到，所以变轻。反应仍遵守质量守恒定律；要验证它，有气体生成的反应应在<b>密闭容器</b>中进行。`,
          Mg: `空气中的<b>氧气参加了反应</b>，反应前没有称到，所以生成物比镁条重（实验中白烟逸散多时也可能偏轻）。` }[e];
        case 4: return `从微观看，化学反应是原子的重新组合：反应前后原子的<b>种类、数目、质量都不变</b>，所以反应前后物质的总质量相等。`;
        default: return `<b>质量守恒定律</b>：参加化学反应的各物质的质量总和，等于反应后生成的各物质的质量总和。一切化学反应都遵守它。`;
      }
    },
    draw(g, P, s, k){
      const E = EXP[P.exp], a = i => vis(s, k, i), a0 = a(0), a1 = a(1), a2 = a(2), a3 = a(3), a4 = a(4), a5 = a(5);
      T(g, 24, 38, "质量守恒定律", { size: 27, fill: "main", weight: 600, halo: false });

      // —— 天平状态：取下装置时左盘空了、指针偏右；放回后看结果 ——
      const thR = 12, thE = E.result * 9;
      let lift = 0, ph = 0, t = 0, theta = 0;
      if (s === 1){ lift = LIFT * ease(sub(k, 0, 0.1)); ph = 1; t = sub(k, 0.12, 1); theta = -thR * ease(sub(k, 0, 0.1)); }
      else if (s >= 2){ ph = 2; if (s === 2){ lift = LIFT * (1 - ease(sub(k, 0, 0.3))); theta = lerp(-thR, thE, ease(sub(k, 0.25, 0.7))); } else theta = thE; }
      const gb = S(g, "g", { opacity: sub(a0, 0, 0.3) }); balance(gb, theta);
      const by = PANY - lift, sc = SCALE[P.exp], M = (x, y) => [PL + (x - PL) * sc, by + (y - by) * sc];
      const ga = S(g, "g", { opacity: sub(a0, 0.15, 0.5), transform: `translate(${PL},${by}) scale(${sc}) translate(${-PL},${-by})` });
      const info = APP[P.exp](ga, PL, by, ph, t);
      info.labels = info.labels.map(([txt, y, px, py, fx]) => [txt, M(0, y)[1], px == null ? null : M(px, py)[0], px == null ? null : M(px, py)[1], fx == null ? null : M(fx, 0)[0]]);
      info.box = [...M(info.box[0], info.box[1]), ...M(info.box[2], info.box[3])];

      // 装置各部分的名字（只在第 1 步）
      const nl = sub(a0, 0.5, 0.9) * (1 - sub(a1, 0, 0.12));
      if (nl > 0) info.labels.forEach(([txt, y, px, py, fx]) => {
        T(g, fx == null ? 116 : fx, y + 6, txt, { size: 17, anchor: fx == null ? "end" : "middle", fill: "aux", opacity: nl });
        if (px != null) S(g, "line", { x1: 120, y1: y, x2: px, y2: py, stroke: "aux", "stroke-width": 1.3, opacity: nl }); });

      // 指针状态
      const lean = Math.abs(theta) < 1 ? ["指在中线", "ok"] : s === 1 ? ["左盘已取下", "aux"] : theta > 0 ? ["指针偏左", "key"] : ["指针偏右", "key"];
      if (s !== 2 || k > 0.7) T(g, CX + 50, PIVY + PLEN - 2, lean[0], { size: 17, fill: lean[1], opacity: sub(a0, 0.3, 0.7) });

      // —— 右栏 ——
      T(g, RX, 80, "实验：" + E.name, { size: 21, fill: "main", weight: 600, halo: false, opacity: sub(a0, 0, 0.4) });
      T(g, RX, 122, "① 反应前：天平平衡，总质量 `m`_{1}", { size: 19, halo: false, opacity: sub(a0, 0.4, 0.9) });
      const fade = 1 - a4;
      if (a1 > 0 && fade > 0){
        const o = sub(a1, 0.3, 0.6) * fade;
        T(g, RX, 166, "② 现象：", { size: 19, halo: false, opacity: o });
        E.phen.forEach((l, i) => T(g, RX + 18, 194 + i * 26, l, { size: 18, fill: "main", halo: false, opacity: sub(a1, 0.4 + i * 0.25, 0.65 + i * 0.25) * fade }));
      }
      if (a2 > 0 && fade > 0){
        const o = sub(a2, 0.6, 1) * fade, r = E.result;
        T(g, RX, 266, "③ 反应后再称量：", { size: 19, halo: false, opacity: o });
        T(g, RX + 18, 294, r === 0 ? "`m`_{2} = `m`_{1}，天平仍然平衡" : r < 0 ? "`m`_{2} < `m`_{1}，指针偏右（变轻）" : "`m`_{2} > `m`_{1}，指针偏左（变重）", { size: 19, fill: r === 0 ? "ok" : "key", weight: 600, halo: false, opacity: o });
      }
      if (a3 > 0 && fade > 0){
        T(g, RX, 340, "④ 原因：", { size: 19, halo: false, opacity: sub(a3, 0, 0.3) * fade });
        E.why.forEach((l, i) => T(g, RX + 18, 368 + i * 26, l, { size: 18, fill: i === 2 && E.result !== 0 ? "ok" : "ink", halo: false, opacity: sub(a3, 0.2 + i * 0.2, 0.5 + i * 0.2) * fade }));
      }
      // 第 4 步在装置上标出原因
      const o3 = sub(a3, 0, 0.5) * (1 - 0.5 * a4);
      if (o3 > 0){
        const bx = info.box;
        if (E.result === 0){
          S(g, "rect", { x: bx[0], y: bx[1], width: bx[2] - bx[0], height: bx[3] - bx[1], rx: 12, fill: "none", stroke: "ok", "stroke-width": 2.2, "stroke-dasharray": "8 6", opacity: o3 });
          T(g, (bx[0] + bx[2]) / 2, bx[1] - 10, P.exp === "P" ? "密闭：没有物质进出" : "没有气体参加或生成", { size: 18, anchor: "middle", fill: "ok", weight: 600, opacity: o3 });
        } else if (E.result < 0){
          const x0 = PL, y0 = PANY - 90 * sc - 10, u = easeOut(sub(a3, 0, 0.6));
          [-26, 0, 26].forEach(dx => arrow(g, x0 + dx, y0, x0 + dx * 1.5, y0 - 46 * u, "key", 3, { head: 11, opacity: o3 }));
          T(g, x0, y0 - 62, "CO_{2} 逸散到空气中", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: o3 });
        } else {
          const y1 = PANY - 30, u = easeOut(sub(a3, 0, 0.6));
          [-40, 0, 40].forEach(dx => arrow(g, PL + dx * 1.4, y1 - 80, PL + dx * 1.4 + (0 - dx * 0.4) * u, y1 - 80 + 54 * u, "main", 3, { head: 11, opacity: o3 }));
          T(g, PL, y1 - 96, "空气中的 O_{2} 参加反应", { size: 18, anchor: "middle", fill: "main", weight: 600, opacity: o3 });
        }
      }

      // —— 第 5 步：微观解释（右栏换成方程式与原子计数） ——
      if (a4 > 0){
        const o = sub(a4, 0.1, 0.5);
        T(g, RX, 166, "微观解释：数一数原子", { size: 19, halo: false, opacity: o });
        equation(g, RX, 220, E.eqL, E.cond, E.eqR, { size: 23, anchor: "start", maxW: 375, opacity: o });
        const n = E.atoms.length, x0 = RX + 92, sp = Math.min(62, 270 / Math.max(1, n - 1)), ot = sub(a4, 0.35, 0.8);
        const rows = [["原子", 264], ["反应前", 298], ["反应后", 332]];
        rows.forEach(([lab, y]) => T(g, RX, y, lab, { size: 18, fill: "aux", halo: false, opacity: ot }));
        S(g, "line", { x1: RX, y1: 274, x2: x0 + sp * (n - 1) + 24, y2: 274, stroke: "grid", "stroke-width": 2, opacity: ot });
        E.atoms.forEach(([el, b, c], i) => { const x = x0 + sp * i;
          T(g, x, 264, el, { size: 19, anchor: "middle", weight: 600, halo: false, opacity: ot });
          T(g, x, 298, String(b), { size: 19, anchor: "middle", halo: false, opacity: ot });
          T(g, x, 332, String(c), { size: 19, anchor: "middle", fill: "ok", weight: 600, halo: false, opacity: ot }); });
        T(g, RX, 380, "原子的种类、数目、质量都不变", { size: 20, fill: "ok", weight: 600, halo: false, opacity: sub(a4, 0.7, 1) });
        T(g, RX, 410, "→ 反应前后物质的总质量相等", { size: 18, halo: false, opacity: sub(a4, 0.8, 1) });
      }

      // —— 第 6 步：定律 ——
      if (a5 > 0){
        const gg = S(g, "g", { opacity: sub(a5, 0, 0.5) });
        S(gg, "rect", { x: 40, y: 514, width: 880, height: 74, rx: 10, fill: "soft" });
        S(gg, "rect", { x: 40, y: 514, width: 6, height: 74, fill: "key" });
        T(gg, 480, 543, "质量守恒定律：参加化学反应的各物质的质量总和，", { size: 21, anchor: "middle", weight: 600, halo: false });
        T(gg, 480, 575, "等于反应后生成的各物质的质量总和。", { size: 21, anchor: "middle", weight: 600, fill: "key", halo: false });
      }
    }
  };
})());
