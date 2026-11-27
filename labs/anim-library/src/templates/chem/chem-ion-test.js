/* 常见离子的检验：试管实验（取样 → 加试剂 → 现象 → 进一步确认 → 结论与方程式 → 注意事项） */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, pulse } = JY;
  const ZW = "​";                                // 隔开相邻的 “Na” 与 “N…”（避免文字里出现 NaN 字样）

  /* 物质本身的颜色（两种外观下都描 ink 边） */
  const C = { purple: "#8E63C4", red: "#E0475A", pink: "#E5487D", blueSol: "#57A0E2", blueP: "#2D6CC6", white: "#F4F4EF", turbid: "#E4E7E5", paperR: "#E46A6A", paperB: "#4F7FD6", flame: "#F2A33A" };

  const ION = {
    CO3: { lab: "CO_{3}^{2−}", html: "CO<sub>3</sub><sup>2−</sup>", ex: "Na_{2}CO_{3} 溶液",
      r1: "② 滴加稀盐酸", reag: ["稀盐酸", "liquid"], ph: "现象：产生大量气泡", phA: "产生气泡",
      r3: ["③ 把气体通入澄清石灰水", "现象：石灰水变浑浊"], end: "含有 CO_{3}^{2−}",
      eqs: ["Na_{2}CO_{3} + 2HCl == 2NaCl + H_{2}O + CO_{2}↑", "CO_{2} + Ca(OH)_{2} == CaCO_{3}↓ + H_{2}O"],
      note: ["为什么要用澄清石灰水？", "活泼金属与盐酸反应也会产生气体（H_{2}），", "气体使石灰水变浑浊，才说明是 CO_{2}。"],
      cap: ["检验 CO<sub>3</sub><sup>2−</sup>：先取少量待测液于试管中（以 Na<sub>2</sub>CO<sub>3</sub> 溶液为例）。",
        "向试管中滴加稀盐酸。胶头滴管要竖直悬空在试管口正上方，不能伸入试管。",
        "试管里产生大量气泡。但只凭有气泡，还不能下结论。",
        "把生成的气体通入澄清石灰水，石灰水变浑浊，说明气体是 CO<sub>2</sub>。",
        "<b>结论：待测液中含有 CO<sub>3</sub><sup>2−</sup></b>。两个反应的化学方程式如下。",
        "注意：活泼金属与盐酸也会产生气体，所以必须用澄清石灰水确认气体是 CO<sub>2</sub>。"] },
    Cl: { lab: "Cl^{−}", html: "Cl<sup>−</sup>", ex: "NaCl 溶液",
      r1: "② 滴加 AgNO_{3} 溶液", reag: ["AgNO_{3} 溶液", "liquid"], ph: "现象：产生白色沉淀", phA: "白色沉淀",
      r3: ["③ 再滴加稀硝酸", "现象：沉淀不溶解"], end: "含有 Cl^{−}",
      eqs: ["NaCl + AgNO_{3} == AgCl↓ + Na" + ZW + "NO_{3}"],
      note: ["为什么要加稀硝酸？", "Ag_{2}CO_{3} 也是白色沉淀，但能溶于稀硝酸；", "AgCl 不溶。加稀硝酸可排除 CO_{3}^{2−} 的干扰。"],
      cap: ["检验 Cl<sup>−</sup>：先取少量待测液于试管中（以 NaCl 溶液为例）。",
        "向试管中滴加硝酸银溶液。",
        "产生<b>白色沉淀</b>。",
        "再滴加稀硝酸，白色沉淀<b>不溶解</b>。",
        "<b>结论：待测液中含有 Cl<sup>−</sup></b>。白色沉淀是 AgCl。",
        "加稀硝酸是为了排除 CO<sub>3</sub><sup>2−</sup> 的干扰：Ag<sub>2</sub>CO<sub>3</sub> 也是白色沉淀，但溶于稀硝酸，AgCl 不溶。"] },
    SO4: { lab: "SO_{4}^{2−}", html: "SO<sub>4</sub><sup>2−</sup>", ex: "Na_{2}SO_{4} 溶液",
      r1: "② 滴加 Ba(NO_{3})_{2} 溶液", reag: ["Ba(NO_{3})_{2} 溶液", "liquid"], ph: "现象：产生白色沉淀", phA: "白色沉淀",
      r3: ["③ 再滴加稀硝酸", "现象：沉淀不溶解"], end: "含有 SO_{4}^{2−}",
      eqs: ["Na_{2}SO_{4} + Ba(NO_{3})_{2} == BaSO_{4}↓ + 2Na" + ZW + "NO_{3}"],
      note: ["为什么要加稀硝酸？", "BaCO_{3} 也是白色沉淀，但能溶于稀硝酸；", "BaSO_{4} 不溶。加稀硝酸可排除 CO_{3}^{2−} 的干扰。"],
      cap: ["检验 SO<sub>4</sub><sup>2−</sup>：先取少量待测液于试管中（以 Na<sub>2</sub>SO<sub>4</sub> 溶液为例）。",
        "向试管中滴加硝酸钡溶液。",
        "产生<b>白色沉淀</b>。",
        "再滴加稀硝酸，白色沉淀<b>不溶解</b>。",
        "<b>结论：待测液中含有 SO<sub>4</sub><sup>2−</sup></b>。白色沉淀是 BaSO<sub>4</sub>。",
        "加稀硝酸是为了排除 CO<sub>3</sub><sup>2−</sup> 的干扰：BaCO<sub>3</sub> 也是白色沉淀，但溶于稀硝酸，BaSO<sub>4</sub> 不溶。"] },
    NH4: { lab: "NH_{4}^{+}", html: "NH<sub>4</sub><sup>+</sup>", ex: "NH_{4}Cl 溶液",
      r1: "② 加入 NaOH 溶液", reag: ["NaOH 溶液", "liquid"], ph: ["③ 用试管夹夹持，微热", "现象：有刺激性气味的气体"], phA: "",
      r3: ["④ 湿润的红色石蕊试纸放在试管口", "现象：试纸变蓝"], end: "含有 NH_{4}^{+}",
      eqs: ["NH_{4}Cl + NaOH =△= NaCl + NH_{3}↑ + H_{2}O"],
      note: ["试纸为什么要湿润？", "NH_{3} 溶于水显碱性，才能使红色石蕊试纸变蓝。", "铵态氮肥不能与熟石灰等碱性物质混用。"],
      cap: ["检验 NH<sub>4</sub><sup>+</sup>：先取少量待测液于试管中（以 NH<sub>4</sub>Cl 溶液为例）。",
        "向试管中加入氢氧化钠溶液。",
        "用试管夹夹住试管，试管口斜向上，微热。产生有<b>刺激性气味</b>的气体（NH<sub>3</sub>）。",
        "把湿润的红色石蕊试纸放在试管口，试纸<b>变蓝</b>，说明生成了氨气。",
        "<b>结论：待测液中含有 NH<sub>4</sub><sup>+</sup></b>。",
        "试纸必须湿润：氨气溶于水显碱性，才能使红色石蕊试纸变蓝。铵态氮肥不能与碱性物质混用。"] },
    H: { lab: "H^{+}", html: "H<sup>+</sup>", ex: "稀盐酸",
      r1: "② 滴加紫色石蕊溶液", reag: ["紫色石蕊溶液", C.purple], ph: "现象：溶液变红", phA: "变红",
      r3: ["③ 另取样，加入锌粒", "现象：产生气泡"], end: "含有 H^{+}（显酸性）",
      eqs: ["Zn + 2HCl == ZnCl_{2} + H_{2}↑"],
      note: ["检验 H^{+} 的其他方法：", "用 pH 试纸测定，pH < 7；", "加入碳酸钠粉末，产生气泡。"],
      cap: ["检验 H<sup>+</sup>（溶液是否显酸性）：取少量待测液于试管中（以稀盐酸为例）。",
        "向试管中滴加紫色石蕊溶液。",
        "溶液<b>变红</b>，说明溶液显酸性。",
        "另取少量待测液，加入锌粒，产生<b>气泡</b>，也说明含有 H<sup>+</sup>。",
        "<b>结论：待测液中含有 H<sup>+</sup></b>。锌与盐酸反应放出氢气。",
        "检验 H<sup>+</sup> 还可以用 pH 试纸测得 pH 小于 7，或加入碳酸钠看是否产生气泡。"] },
    OH: { lab: "OH^{−}", html: "OH<sup>−</sup>", ex: "NaOH 溶液",
      r1: "② 滴加无色酚酞溶液", reag: ["无色酚酞溶液", "liquid"], ph: "现象：溶液变红", phA: "变红",
      r3: ["③ 另取样，滴加 CuSO_{4} 溶液", "现象：产生蓝色沉淀"], end: "含有 OH^{−}（显碱性）",
      eqs: ["2NaOH + CuSO_{4} == Cu(OH)_{2}↓ + Na_{2}SO_{4}"],
      note: ["注意：", "Na_{2}CO_{3} 溶液也显碱性，也能使酚酞变红。", "检验变质的 NaOH 时，先加过量 CaCl_{2} 溶液。"],
      cap: ["检验 OH<sup>−</sup>（溶液是否显碱性）：取少量待测液于试管中（以 NaOH 溶液为例）。",
        "向试管中滴加无色酚酞溶液。",
        "溶液<b>变红</b>，说明溶液显碱性。",
        "另取少量待测液，滴加硫酸铜溶液，产生<b>蓝色沉淀</b> Cu(OH)<sub>2</sub>。",
        "<b>结论：待测液中含有 OH<sup>−</sup></b>。",
        "注意：Na<sub>2</sub>CO<sub>3</sub> 溶液也显碱性，也能使酚酞变红。检验变质的 NaOH 时要先除去 CO<sub>3</sub><sup>2−</sup>。"] }
  };
  const KEYS = ["CO3", "Cl", "SO4", "NH4", "H", "OH"];

  /* ---------- 方程式 ---------- */
  function eqDraw(g, x, y, str, o = {}){
    const maxW = o.maxW || 880; let size = o.size || 22;
    for (;;){
      const gg = S(g, "g", { opacity: o.opacity }); let w = 0; const col = o.fill || "ink";
      const put = s => { if (!s) return; const t = T(gg, w, y, s, { size, fill: col, weight: o.weight || 400, halo: false }); w += t.getComputedTextLength(); };
      const m = str.match(/^(.*?)\s*=([^=]*)=\s*(.*)$/);
      if (!m) put(str);
      else {
        put(m[1]); w += 8;
        const cs = Math.max(15, size * 0.72), tu = m[2] ? T(gg, 0, y - size * 0.62, m[2], { size: cs, anchor: "middle", fill: col, halo: false }) : null;
        const ew = Math.max(34, (tu ? tu.getComputedTextLength() : 0) + 14); if (tu) tu.setAttribute("x", w + ew / 2);
        S(gg, "line", { x1: w, y1: y - size * 0.42, x2: w + ew, y2: y - size * 0.42, stroke: col, "stroke-width": 1.8 });
        S(gg, "line", { x1: w, y1: y - size * 0.18, x2: w + ew, y2: y - size * 0.18, stroke: col, "stroke-width": 1.8 });
        w += ew + 8; put(m[3]);
      }
      if (w <= maxW || size <= 16){ gg.setAttribute("transform", `translate(${o.anchor === "middle" ? x - w / 2 : x},0)`); return w; }
      g.removeChild(gg); size -= 1;
    }
  }

  /* ---------- 试管：M 管口中心，u 从管口指向管底的单位向量 ---------- */
  const TL = 230, TR = 24, V0 = 3000, DOSE = 600;
  function tubePoly(M, u){
    const n = [-u[1], u[0]], P = (t, s) => [M[0] + u[0] * t + n[0] * s, M[1] + u[1] * t + n[1] * s], pts = [P(0, TR)];
    for (let i = 0; i <= 14; i++){ const f = Math.PI * i / 14; pts.push(P(TL - TR + TR * Math.sin(f), TR * Math.cos(f))); }
    pts.push(P(0, -TR)); return pts;
  }
  const area = pts => { let a = 0; for (let i = 0; i < pts.length; i++){ const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };
  function clipBelow(pts, h){                          // 保留 y ≥ h 的部分
    const out = [];
    for (let i = 0; i < pts.length; i++){ const p = pts[i], q = pts[(i + 1) % pts.length], pin = p[1] >= h, qin = q[1] >= h;
      if (pin) out.push(p);
      if (pin !== qin){ const t = (h - p[1]) / (q[1] - p[1]); out.push([p[0] + (q[0] - p[0]) * t, h]); } }
    return out;
  }
  function liquid(M, u, vol){
    const poly = tubePoly(M, u); if (vol <= 1) return { poly, liq: null, level: Math.max(...poly.map(p => p[1])) };
    let lo = Math.min(...poly.map(p => p[1])), hi = Math.max(...poly.map(p => p[1]));
    for (let i = 0; i < 40; i++){ const m = (lo + hi) / 2; area(clipBelow(poly, m)) > vol ? lo = m : hi = m; }
    return { poly, liq: clipBelow(poly, (lo + hi) / 2), level: (lo + hi) / 2 };
  }
  const ptsStr = pts => pts.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
  /* 画一支试管。o: { vol, tints:[[颜色, 不透明度]], opacity } 返回液面信息 */
  function tube(g, M, u, o = {}){
    const L = liquid(M, u, o.vol || 0), gg = S(g, "g", { opacity: o.opacity });
    if (L.liq && L.liq.length > 2){ S(gg, "polygon", { points: ptsStr(L.liq), fill: "liquid" });
      (o.tints || []).forEach(([c, a]) => { if (a > 0) S(gg, "polygon", { points: ptsStr(L.liq), fill: c, opacity: a }); }); }
    L.g = gg; L.M = M; L.u = u; return L;
  }
  function tubeOutline(L, o = {}){
    const p = L.poly, n = [-L.u[1], L.u[0]];
    S(L.g, "polyline", { points: ptsStr(p), fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round", "stroke-linecap": "round" });
    [[p[0], 1], [p[p.length - 1], -1]].forEach(([q, sg]) => S(L.g, "line", { x1: q[0], y1: q[1], x2: q[0] + n[0] * 4 * sg - L.u[0] * 3, y2: q[1] + n[1] * 4 * sg - L.u[1] * 3, stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" }));
  }
  /* 沉淀颗粒（竖直的试管）：amt 0→1 生成并沉到管底 */
  function ppt(g, L, amt, col, n = 26){
    if (amt <= 0 || !L.liq) return;
    const bx = L.M[0], by = L.M[1] + TL - TR;
    for (let i = 0; i < n; i++){
      const a = (i * 137.5) % 360 * Math.PI / 180, rr = (TR - 7) * Math.sqrt(((i * 0.618) % 1)), x = bx + Math.cos(a) * rr * 0.95, y = by + Math.abs(Math.sin(a)) * rr * 0.75 + 4;
      const st = (i / n) * 0.5, t = sub(amt, st, st + 0.5); if (t <= 0) continue;
      const y0 = lerp(L.level + 8, by - 6, ((i * 0.37) % 1));
      S(g, "circle", { cx: x, cy: lerp(y0, y, easeOut(t)), r: 3.4, fill: col, stroke: "ink", "stroke-width": 0.9 });
    }
  }
  function bubbles(g, x0, yBot, yTop, ph, o = 1, n = 6, spread = 30){
    if (o <= 0 || yBot - yTop < 8) return;
    for (let i = 0; i < n; i++){ const f = (ph + i / n) % 1, x = x0 + ((i * 0.53) % 1 - 0.5) * spread, y = lerp(yBot, yTop + 4, f);
      S(g, "circle", { cx: x, cy: y, r: 2.8 + 2 * f, fill: "none", stroke: "ink", "stroke-width": 1.3, opacity: o * (1 - sub(f, 0.85, 1)) }); }
  }
  function dropper(g, x, mouthY, label, col, o, drip, levelY, side = 1){
    if (o <= 0) return; const gg = S(g, "g", { opacity: o }), tip = mouthY - 14;
    S(gg, "rect", { x: x - 6, y: tip - 50, width: 12, height: 50, rx: 3, fill: col === "liquid" ? "liquid" : col, stroke: "ink", "stroke-width": 2 });
    S(gg, "path", { d: `M${x - 9} ${tip - 48} L${x - 9} ${tip - 60} Q${x} ${tip - 76} ${x + 9} ${tip - 60} L${x + 9} ${tip - 48} Z`, fill: "aux", stroke: "ink", "stroke-width": 2 });
    T(gg, x + side * 18, tip - 30, label, { size: 18, anchor: side > 0 ? "start" : "end", fill: "key", weight: 600 });
    if (drip > 0 && drip < 1) for (let i = 0; i < 3; i++){ const f = (drip * 3 + i / 3) % 1; S(gg, "ellipse", { cx: x, cy: lerp(tip + 4, levelY - 4, f), rx: 3.2, ry: 4.4, fill: col === "liquid" ? "liquid" : col, stroke: "ink", "stroke-width": 1.2 }); }
  }
  function lamp(g, x, yTop, o, k){
    if (o <= 0) return; const gg = S(g, "g", { opacity: o });
    S(gg, "path", { d: `M${x - 40} ${yTop + 78} L${x - 34} ${yTop + 34} Q${x} ${yTop + 14} ${x + 34} ${yTop + 34} L${x + 40} ${yTop + 78} Z`, fill: "soft", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    S(gg, "rect", { x: x - 11, y: yTop + 8, width: 22, height: 14, fill: "aux", stroke: "ink", "stroke-width": 2 });
    S(gg, "line", { x1: x, y1: yTop + 8, x2: x, y2: yTop - 2, stroke: "ink", "stroke-width": 2.2 });
    const f = 1 + 0.06 * Math.sin(k * 40);
    S(gg, "path", { d: `M${x} ${yTop - 2 - 36 * f} Q${x + 14} ${yTop - 14} ${x + 9} ${yTop - 2} Q${x} ${yTop + 5} ${x - 9} ${yTop - 2} Q${x - 14} ${yTop - 14} ${x} ${yTop - 2 - 36 * f} Z`, fill: C.flame, stroke: "ink", "stroke-width": 1.4 });
  }

  /* 摆放 */
  const AX = 170, BX = 410, MY = 190, UP = [0, 1];
  const HEAT = { M: [360, 220], ang: 135 };
  const RIGHT = 540;

  return {
    id: "chem-ion-test", subject: "化学", module: "盐和化肥", title: "常见离子的检验",
    desc: "演示 CO₃²⁻、Cl⁻、SO₄²⁻、NH₄⁺、H⁺、OH⁻ 的检验：取样、加试剂（滴管竖直悬空）、现象、进一步确认、结论和化学方程式，最后说明为什么要加稀硝酸、为什么用石灰水等注意事项。",
    kps: ["碳酸根离子的检验", "氯离子、硫酸根离子的检验", "铵根离子的检验（铵态氮肥的检验）", "溶液酸碱性的检验", "物质的检验与鉴别"],
    params: [
      { key: "ion", label: "要检验的离子", values: KEYS, names: ["CO₃²⁻（碳酸根）", "Cl⁻（氯离子）", "SO₄²⁻（硫酸根）", "NH₄⁺（铵根）", "H⁺（氢离子）", "OH⁻（氢氧根）"] } ],
    presets: [
      { name: "碳酸根离子", p: { ion: "CO3" } },
      { name: "氯离子", p: { ion: "Cl" } },
      { name: "硫酸根离子", p: { ion: "SO4" } },
      { name: "铵根离子", p: { ion: "NH4" } },
      { name: "氢离子（酸性）", p: { ion: "H" } },
      { name: "氢氧根离子（碱性）", p: { ion: "OH" } } ],
    stepNames: ["取样", "加入试剂", "观察现象", "进一步确认", "结论与方程式", "注意事项"],
    caption(P, s){ return ION[P.ion].cap[s]; },
    draw(g, P, s, k){
      const I = ION[P.ion], id = P.ion, A = i => vis(s, k, i), a0 = A(0), a1 = A(1), a2 = A(2), a3 = A(3), a4 = A(4), a5 = A(5);
      T(g, 24, 38, "常见离子的检验：" + I.lab, { size: 27, fill: "main", weight: 600, halo: false });

      /* ---- 试管架 ---- */
      const rackO = id === "NH4" ? 1 - sub(a2, 0, 0.25) : 1;
      if (rackO > 0){
        const rg = S(g, "g", { opacity: rackO }), plank = (x1, x2, y, h) => S(rg, "rect", { x: x1, y, width: x2 - x1, height: h, fill: "obj", stroke: "ink", "stroke-width": 1.8 });
        plank(84, 96, 352, 92); plank(498, 510, 352, 92); plank(84, 510, 436, 10);
        plank(84, AX - 28, 352, 12); plank(AX + 28, BX - 28, 352, 12); plank(BX + 28, 510, 352, 12);
      }

      /* ---- 试管 A ---- */
      let MA = [AX, MY], uA = UP;
      if (id === "NH4" && a2 > 0){ const t = ease(sub(a2, 0, 0.4)), ang = lerp(90, HEAT.ang, t) * Math.PI / 180; MA = [lerp(AX, HEAT.M[0], t), lerp(MY, HEAT.M[1], t)]; uA = [Math.cos(ang), Math.sin(ang)]; }
      const extraA = DOSE * sub(a1, 0.2, 0.7) + ((id === "Cl" || id === "SO4") ? 400 * sub(a3, 0.25, 0.65) : 0);
      const volA = V0 * (s === 0 ? sub(k, 0.15, 0.7) : 1) + extraA;
      const tintsA = [];
      if (id === "H"){ tintsA.push([C.purple, 0.75 * sub(a1, 0.3, 0.7) * (1 - sub(a2, 0.1, 0.6))]); tintsA.push([C.red, 0.85 * sub(a2, 0.1, 0.6)]); }
      if (id === "OH") tintsA.push([C.pink, 0.85 * sub(a2, 0.1, 0.6)]);
      const LA = tube(g, MA, uA, { vol: volA, tints: tintsA, opacity: s === 0 ? sub(k, 0, 0.15) : 1 });
      if (id === "Cl" || id === "SO4") ppt(LA.g, LA, sub(a2, 0.05, 0.9), C.white);
      if (id === "CO3" && a2 > 0) bubbles(LA.g, AX, MY + TL - 14, LA.level, (k * 2.3) % 1, s === 2 ? sub(k, 0, 0.2) : 1, 7, 30);
      tubeOutline(LA);
      T(g, AX, 474, "待测液", { size: 18, anchor: "middle", opacity: (s === 0 ? sub(k, 0.4, 0.8) : 1) * rackO });

      // 第一种试剂
      if (s === 1) dropper(g, AX, MY, I.reag[0], I.reag[1], sub(k, 0, 0.15), sub(k, 0.2, 0.7), LA.level);
      // 现象标注（A）
      if (a2 > 0 && I.phA) T(g, AX + 34, 400, I.phA, { size: 18, fill: "key", weight: 600, opacity: sub(a2, 0.5, 0.8) });

      /* ---- NH4+：加热、气体、试纸 ---- */
      if (id === "NH4" && a2 > 0){
        const lo = sub(a2, 0.3, 0.5); lamp(g, 243, 412, lo, k);
        // 试管夹：夹在离管口约 1/3 处
        const cp = [MA[0] + uA[0] * TL / 3, MA[1] + uA[1] * TL / 3], nn = [-uA[1], uA[0]], dn = nn[1] > 0 ? nn : [-nn[0], -nn[1]], co = sub(a2, 0.05, 0.25);
        const j1 = [cp[0] + dn[0] * (TR + 3), cp[1] + dn[1] * (TR + 3)], j2 = [cp[0] - dn[0] * (TR + 3), cp[1] - dn[1] * (TR + 3)];
        S(g, "line", { x1: j2[0] - uA[0] * 7, y1: j2[1] - uA[1] * 7, x2: j2[0] + uA[0] * 7, y2: j2[1] + uA[1] * 7, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round", opacity: co });
        S(g, "path", { d: `M${j2[0]} ${j2[1]} Q${cp[0] - uA[0] * 26} ${cp[1] - uA[1] * 26} ${j1[0]} ${j1[1]} L${j1[0] + dn[0] * 100} ${j1[1] + dn[1] * 100}`, fill: "none", stroke: "ink", "stroke-width": 4, "stroke-linecap": "round", opacity: co });
        T(g, 290, 436, "微热", { size: 18, fill: "key", weight: 600, opacity: sub(a2, 0.5, 0.7) });
        // 氨气
        const wo = sub(a2, 0.6, 0.85);
        if (wo > 0) [0, 1].forEach(i => { const ph = (k * 1.3 + i * 0.5) % 1, b = [MA[0] - uA[0] * (10 + ph * 40), MA[1] - uA[1] * (10 + ph * 40)];
          S(g, "path", { d: `M${b[0] - 8} ${b[1] + 6} q 6 -10 0 -18 q -6 -8 2 -16`, fill: "none", stroke: "aux", "stroke-width": 2, "stroke-linecap": "round", opacity: wo * (1 - ph * 0.7) }); });
        T(g, 420, 150, "NH_{3}（刺激性气味）", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: wo });
        // 试纸
        if (a3 > 0){
          const c = [MA[0] - uA[0] * 16, MA[1] - uA[1] * 16], w = 26, h = 5, po = sub(a3, 0, 0.25);
          const q = [[c[0] + nn[0] * w - uA[0] * h, c[1] + nn[1] * w - uA[1] * h], [c[0] - nn[0] * w - uA[0] * h, c[1] - nn[1] * w - uA[1] * h], [c[0] - nn[0] * w + uA[0] * h, c[1] - nn[1] * w + uA[1] * h], [c[0] + nn[0] * w + uA[0] * h, c[1] + nn[1] * w + uA[1] * h]];
          const blue = sub(a3, 0.4, 0.8);
          S(g, "polygon", { points: ptsStr(q), fill: C.paperR, stroke: "ink", "stroke-width": 1.6, opacity: po });
          S(g, "polygon", { points: ptsStr(q), fill: C.paperB, stroke: "ink", "stroke-width": 1.6, opacity: po * blue });
          T(g, 250, 214, "湿润的红色石蕊试纸", { size: 17, anchor: "middle", opacity: po });
          T(g, 410, 266, "变蓝", { size: 18, fill: "key", weight: 600, opacity: sub(a3, 0.7, 0.95) });
        }
      }

      /* ---- 试管 B（CO3：澄清石灰水；H、OH：另取待测液） ---- */
      if ((id === "CO3" || id === "H" || id === "OH") && a3 > 0){
        const bo = sub(a3, 0, 0.2), tints = [];
        if (id === "CO3") tints.push([C.turbid, 0.95 * sub(a3, 0.55, 0.95)]);
        const LB = tube(g, [BX, MY], UP, { vol: V0 + (id === "OH" ? DOSE * sub(a3, 0.25, 0.6) : 0), tints, opacity: bo });
        if (id === "CO3"){ bubbles(LB.g, BX, MY + TL - 34, LB.level, (k * 2.1) % 1, sub(a3, 0.4, 0.55), 5, 10);
          // 浑浊：许多白色细小颗粒
          const tb = sub(a3, 0.55, 0.95), hs = v => { const t = Math.sin(v * 12.9898) * 43758.5453; return t - Math.floor(t); };
          for (let i = 0; i < 34 && tb > 0; i++){ const x = BX + (hs(i + 1) - 0.5) * 36, y = lerp(LB.level + 6, MY + TL - 10, hs(i + 51));
            S(LB.g, "circle", { cx: x, cy: y, r: 1.8, fill: C.white, stroke: "ink", "stroke-width": 0.6, opacity: tb }); } }
        if (id === "H"){ const zo = sub(a3, 0.25, 0.45);
          [[-10, 0], [8, -3], [0, -12]].forEach(([dx, dy], i) => { const y = lerp(LB.level - 30, MY + TL - 12 + dy, easeOut(sub(a3, 0.25 + i * 0.05, 0.45 + i * 0.05)));
            S(LB.g, "path", { d: `M${BX + dx - 7} ${y} l5 -6 l8 1 l2 7 l-6 5 l-8 -2 Z`, fill: "aux", stroke: "ink", "stroke-width": 1.4, opacity: zo }); });
          bubbles(LB.g, BX, MY + TL - 22, LB.level, (k * 2.3) % 1, sub(a3, 0.5, 0.65), 6, 24);
          T(g, BX + 34, 400, "锌粒", { size: 18, opacity: sub(a3, 0.4, 0.6) }); }
        if (id === "OH") ppt(LB.g, LB, sub(a3, 0.45, 1), C.blueP, 24);
        tubeOutline(LB);
        T(g, BX, 474, id === "CO3" ? "澄清石灰水" : "另取待测液", { size: 18, anchor: "middle", opacity: bo });
        if (id === "OH") dropper(g, BX, MY, "CuSO_{4} 溶液", C.blueSol, s === 3 ? sub(k, 0.1, 0.25) * (1 - sub(k, 0.85, 1)) : 0, sub(a3, 0.25, 0.6), LB.level, -1);
        const phB = { CO3: "变浑浊", H: "产生气泡", OH: "蓝色沉淀" }[id];
        T(g, BX - 34, 400, phB, { size: 18, anchor: "end", fill: "key", weight: 600, opacity: sub(a3, 0.75, 0.95) });
        if (id === "CO3"){
          // 胶塞和导管：导管伸到石灰水液面以下
          const po = sub(a3, 0.1, 0.4), path = `M${AX} ${MY + 4} L${AX} ${MY - 50} L${BX} ${MY - 50} L${BX} ${MY + TL - 32}`;
          S(g, "path", { d: `M${AX - 20} ${MY - 6} L${AX + 20} ${MY - 6} L${AX + 17} ${MY + 18} L${AX - 17} ${MY + 18} Z`, fill: "aux", stroke: "ink", "stroke-width": 2, opacity: po });
          S(g, "path", { d: path, fill: "none", stroke: "ink", "stroke-width": 7, "stroke-linejoin": "round", opacity: po });
          S(g, "path", { d: path, fill: "none", stroke: "bg", "stroke-width": 3, "stroke-linejoin": "round", opacity: po });
          T(g, (AX + BX) / 2, MY - 84, "CO_{2}", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.4, 0.6) });
          arrow(g, (AX + BX) / 2 - 30, MY - 66, (AX + BX) / 2 + 30, MY - 66, "key", 2.4, { head: 10, opacity: sub(a3, 0.4, 0.6) });
        }
      }
      // Cl、SO4：再加稀硝酸
      if ((id === "Cl" || id === "SO4") && a3 > 0){
        if (s === 3) dropper(g, AX, MY, "稀硝酸", "liquid", sub(k, 0, 0.15), sub(k, 0.2, 0.65), LA.level);
        T(g, AX + 34, 426, "沉淀不溶解", { size: 18, fill: "ok", weight: 600, opacity: sub(a3, 0.7, 0.95) });
      }

      /* ---- 右栏：操作与现象 ---- */
      const rows = [];
      rows.push([0, "① 取少量待测液于试管中", "ink"]);
      rows.push([1, I.r1, "ink"]);
      (Array.isArray(I.ph) ? I.ph : [I.ph]).forEach(r => rows.push([2, r, r.startsWith("现象") ? "ok" : "ink"]));
      I.r3.forEach(r => rows.push([3, r, r.startsWith("现象") ? "ok" : "ink"]));
      rows.push([4, "结论：" + I.end, "key"]);
      T(g, RIGHT, 100, "实验步骤", { size: 21, weight: 600, halo: false });
      S(g, "line", { x1: RIGHT, y1: 114, x2: 936, y2: 114, stroke: "grid", "stroke-width": 2 });
      let y = 148;
      rows.forEach(([st, txt, col]) => {
        const a = A(st); if (a > 0){
          const ph = txt.startsWith("现象"), o = s === st ? (st === 4 ? sub(k, 0, 0.3) : ph ? sub(k, 0.6, 0.85) : sub(k, 0.15, 0.4)) : 1;
          T(g, RIGHT + (txt.startsWith("现象") ? 22 : 0), y + (st === 4 ? 10 : 0), txt, { size: st === 4 ? 22 : 19, fill: col, weight: col === "ink" ? 400 : 600, opacity: clamp(o, 0, 1), halo: false });
        }
        y += st === 4 ? 44 : 34;
      });
      // 注意事项
      if (a5 > 0){
        const gg = S(g, "g", { opacity: sub(a5, 0, 0.5) });
        S(gg, "rect", { x: RIGHT - 10, y: 398, width: 936 - RIGHT + 14, height: 106, rx: 10, fill: "keyS" });
        S(gg, "rect", { x: RIGHT - 10, y: 398, width: 6, height: 106, fill: "key" });
        I.note.forEach((t, i) => eqDraw(gg, RIGHT + 8, 426 + i * 31, t, { size: i ? 17 : 19, fill: i ? "ink" : "key", weight: i ? 400 : 600, maxW: 936 - RIGHT - 14 }));
      }
      // 方程式
      if (a4 > 0){
        const gg = S(g, "g", { opacity: sub(a4, 0.2, 0.6) });
        S(gg, "rect", { x: 24, y: 514, width: 912, height: 74, rx: 10, fill: "soft" });
        T(gg, 40, 538, "以 " + I.ex + " 为例", { size: 17, fill: "aux", halo: false });
        const n = I.eqs.length;
        I.eqs.forEach((e, i) => eqDraw(gg, n === 1 ? 600 : 250, n === 1 ? 562 : 545 + i * 34, e, { size: n === 1 ? 24 : 21, anchor: n === 1 ? "middle" : "start", maxW: 660 }));
      }
    }
  };
})());
