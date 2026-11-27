/* 机械能的转化与守恒：单摆 / 滚摆 / 过山车 / 人造卫星，旁边的柱状图随运动同步变化 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, seg, poly, dot, circle, arc, pulse, labelPt } = JY;
  const RD = 0.76;                                     // 有阻力时，每经过一次“半程”，机械能剩下的比例
  const NH = 4;                                        // 最后一步再演示的半程数
  const PX0 = 648, PX1 = 936, PY0 = 66, PY1 = 500, BASE = 446, HMAX = 300, BW = 40;
  /* 单摆 */
  const PO = [320, 72], PL = 340, TH0 = 48 * Math.PI / 180;
  /* 滚摆 */
  const MX = 320, MTOP = 150, MBOT = 396, MR = 52;
  /* 过山车 */
  const CX = 320, CW = 250, CY = 420, CH = 250, CG = 472;
  /* 卫星 */
  const SC = [320, 300], SA = 230, SE = 0.5, SB = SA * Math.sqrt(1 - SE * SE), EARTH = [SC[0] + SA * SE, SC[1]];

  const NAME = { pendulum: "单摆", maxwell: "滚摆", coaster: "过山车", satellite: "人造卫星" };
  /* 势能（以最低点为零，按开始时的机械能归一）与“位置坐标” u 的关系，u∈[−1,1]，|u| = 1 是开始的高度 */
  const EP = {
    pendulum: u => (1 - Math.cos(TH0 * u)) / (1 - Math.cos(TH0)),
    maxwell: u => Math.abs(u),
    coaster: u => u * u };
  function ampOf(scene, E){ let lo = 0, hi = 1; for (let i = 0; i < 40; i++){ const m = (lo + hi) / 2; EP[scene](m) < E ? lo = m : hi = m; } return (lo + hi) / 2; }

  /* 卫星：平近点角 M → 偏近点角 → 位置、动能、势能（总机械能 = 1，近地点势能取 0） */
  function satAt(M){
    let E = M; for (let i = 0; i < 30; i++) E -= (E - SE * Math.sin(E) - M) / (1 - SE * Math.cos(E));
    const r = 1 - SE * Math.cos(E), rp = 1 - SE, ep = (1 / rp - 1 / r) * 2 * (1 - SE) / (1 + SE);
    return { p: [SC[0] + SA * Math.cos(E), SC[1] - SB * Math.sin(E)], ep, ek: 1 - ep, E: 1, Q: 0 };
  }

  /* 第 s 步、进度 k 时的运动状态 */
  function state(P, s, k){
    const sc = P.scene, r = P.drag ? RD : 1;
    if (sc === "satellite"){
      const M = s === 0 ? Math.PI : s === 1 ? Math.PI * (1 + k) : s === 2 ? 2 * Math.PI : s === 3 ? Math.PI * (2 + k) : Math.PI * (3 + 4 * k);
      return satAt(M);
    }
    const ph = s === 0 ? 0 : s === 1 ? 0.5 * k : s === 2 ? 0.5 : s === 3 ? 0.5 + 0.5 * k : 1 + NH * k;
    const n = Math.min(Math.floor(ph), NH), phi = ph - n;
    const En = r ** n, En1 = r ** (n + 1), An = ampOf(sc, En), An1 = ampOf(sc, En1), sg = n % 2 === 0 ? -1 : 1;
    const A = lerp(An, An1, phi), u = sg * A * Math.cos(Math.PI * phi), E = lerp(En, En1, phi), ep = EP[sc](u);
    let trav = 0; for (let j = 0; j < n; j++) trav += ampOf(sc, r ** j) + ampOf(sc, r ** (j + 1));
    trav += phi < 0.5 ? An - Math.abs(u) : An + Math.abs(u);
    const peaks = []; for (let j = 0; j + 1 <= ph + 1e-9; j++) peaks.push((j % 2 === 0 ? 1 : -1) * ampOf(sc, r ** (j + 1)));
    return { u, E, ep, ek: Math.max(0, E - ep), Q: 1 - E, trav, peaks };
  }
  function posOf(sc, u){
    if (sc === "pendulum"){ const t = TH0 * u; return [PO[0] + PL * Math.sin(t), PO[1] + PL * Math.cos(t)]; }
    if (sc === "maxwell") return [MX, MBOT - Math.abs(u) * (MBOT - MTOP)];
    return [CX + CW * u, CY - CH * u * u];
  }

  function drawScene(g, P, st, s, k){
    const sc = P.scene, a0 = vis(s, k, 0), a2 = vis(s, k, 2), a3 = vis(s, k, 3);
    if (sc === "pendulum"){
      seg(g, [PO[0] - 80, PO[1]], [PO[0] + 80, PO[1]], { width: 2.6 });
      for (let x = PO[0] - 74; x <= PO[0] + 80; x += 16) seg(g, [x, PO[1]], [x - 9, PO[1] - 10], { color: "aux", width: 1.4 });
      arc(g, PO, PL, 90 - 48, 90 + 48, { color: "aux", width: 1.8, dash: "4 6" });
      const yA = posOf(sc, -1)[1];
      seg(g, [40, yA], [600, yA], { color: "aux", width: 1.6, dash: "8 6" });
      seg(g, [PO[0] - 90, PO[1] + PL], [PO[0] + 90, PO[1] + PL], { color: "aux", width: 1.6, dash: "8 6" });
      const p = posOf(sc, st.u);
      seg(g, PO, p, { width: 2 }); dot(g, PO, { r: 4 });
      S(g, "circle", { cx: p[0], cy: p[1], r: 16, fill: "main", stroke: "ink", "stroke-width": 2 });
    } else if (sc === "maxwell"){
      seg(g, [MX - 130, 70], [MX + 130, 70], { width: 2.6 });
      for (let x = MX - 124; x <= MX + 130; x += 16) seg(g, [x, 70], [x - 9, 60], { color: "aux", width: 1.4 });
      seg(g, [MX - 140, MTOP], [MX + 150, MTOP], { color: "aux", width: 1.6, dash: "8 6" });
      seg(g, [MX - 140, MBOT], [MX + 150, MBOT], { color: "aux", width: 1.6, dash: "8 6" });
      const p = posOf(sc, st.u), ang = st.trav * (MBOT - MTOP) / 7;
      seg(g, [MX - 5, 70], [p[0] - 5, p[1]], { width: 1.6 }); seg(g, [MX + 5, 70], [p[0] + 5, p[1]], { width: 1.6 });
      S(g, "circle", { cx: p[0], cy: p[1], r: MR, fill: "obj", stroke: "ink", "stroke-width": 2.6 });
      S(g, "circle", { cx: p[0], cy: p[1], r: MR - 10, fill: "none", stroke: "ink", "stroke-width": 1.4 });
      for (let i = 0; i < 3; i++){ const t = ang + i * 2 * Math.PI / 3; seg(g, [p[0] + Math.cos(t) * 7, p[1] + Math.sin(t) * 7], [p[0] + Math.cos(t) * (MR - 10), p[1] + Math.sin(t) * (MR - 10)], { width: 2 }); }
      S(g, "circle", { cx: p[0], cy: p[1], r: 7, fill: "ink" });
    } else if (sc === "coaster"){
      seg(g, [30, CG], [620, CG], { width: 2.6 });
      for (const u of [-1, -0.65, -0.35, 0, 0.35, 0.65, 1]){ const q = posOf(sc, u); seg(g, [q[0], q[1] + 4], [q[0], CG], { color: "aux", width: 2 }); }
      const pts = []; for (let i = 0; i <= 80; i++){ const u = -1.1 + 2.2 * i / 80; pts.push(posOf(sc, u)); }
      poly(g, pts, { close: false, width: 4 });
      const yA = posOf(sc, -1)[1];
      seg(g, [36, yA], [604, yA], { color: "aux", width: 1.6, dash: "8 6" });
      const p = posOf(sc, st.u), an = Math.atan2(-2 * CH * st.u, CW), n = [Math.sin(an), -Math.cos(an)], c = [p[0] + n[0] * 15, p[1] + n[1] * 15];
      const gg = S(g, "g", { transform: `rotate(${(an * 180 / Math.PI).toFixed(2)} ${c[0].toFixed(1)} ${c[1].toFixed(1)})` });
      S(gg, "rect", { x: c[0] - 24, y: c[1] - 12, width: 48, height: 20, rx: 5, fill: "main", stroke: "ink", "stroke-width": 2 });
      S(gg, "circle", { cx: c[0] - 13, cy: c[1] + 9, r: 5, fill: "bg", stroke: "ink", "stroke-width": 2 });
      S(gg, "circle", { cx: c[0] + 13, cy: c[1] + 9, r: 5, fill: "bg", stroke: "ink", "stroke-width": 2 });
    } else {
      S(g, "ellipse", { cx: SC[0], cy: SC[1], rx: SA, ry: SB, fill: "none", stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "6 6" });
      S(g, "circle", { cx: EARTH[0], cy: EARTH[1], r: 42, fill: "liquid", stroke: "ink", "stroke-width": 2.2 });
      T(g, EARTH[0], EARTH[1] + 7, "地球", { size: 18, anchor: "middle", halo: false });
      arrow(g, SC[0] - 24, SC[1] + SB, SC[0] + 20, SC[1] + SB, "aux", 2, { head: 11 });
      const p = st.p, gg = S(g, "g", {});
      seg(gg, [p[0] - 22, p[1]], [p[0] + 22, p[1]], { width: 2 });
      S(gg, "rect", { x: p[0] - 24, y: p[1] - 6, width: 12, height: 12, fill: "mainS", stroke: "main", "stroke-width": 1.6 });
      S(gg, "rect", { x: p[0] + 12, y: p[1] - 6, width: 12, height: 12, fill: "mainS", stroke: "main", "stroke-width": 1.6 });
      S(gg, "rect", { x: p[0] - 8, y: p[1] - 8, width: 16, height: 16, rx: 2, fill: "main", stroke: "ink", "stroke-width": 1.8 });
    }

    // 有阻力：每次到达的最高点
    if (sc !== "satellite" && a3 > 0 && P.drag){
      st.peaks.forEach((u, i) => { const q = posOf(sc, u);
        if (sc === "maxwell") seg(g, [MX + MR + 8, q[1]], [MX + MR + 48, q[1]], { color: "key", width: 2.4 });
        else seg(g, [q[0] - 22, q[1]], [q[0] + 22, q[1]], { color: "key", width: 2.4 }); });
    }

    // 标注：最高点、最低点、回到的最高点
    const lab = (txt, p, dir, a, col = "ink") => { if (a > 0) labelPt(g, p, txt, { dir, dist: 30, size: 20, fill: col, opacity: a, weight: 600 }); };
    if (sc === "pendulum" || sc === "coaster"){
      const A = posOf(sc, -1), B = posOf(sc, 0), C = posOf(sc, P.drag ? ampOf(sc, RD) : 1);
      lab("`A`", A, sc === "pendulum" ? [-1, -0.3] : [-1, 0.25], a0);
      lab("`B`", B, [0, 1], a2);
      lab("`C`", C, sc === "pendulum" ? [1, -0.3] : [1, 0.25], s >= 3 ? sub(a3, 0.8, 1) : 0);
    } else if (sc === "maxwell"){
      if (a0 > 0) T(g, MX + 150, MTOP - 10, "最高点", { size: 19, anchor: "end", fill: "ink", opacity: a0, weight: 600 });
      if (a2 > 0) T(g, MX + 150, MBOT - 10, "最低点", { size: 19, anchor: "end", fill: "ink", opacity: a2, weight: 600 });
    } else {
      if (a0 > 0) T(g, SC[0] - SA, SC[1] - 30, "远地点", { size: 19, anchor: "middle", weight: 600, opacity: a0 });
      if (a2 > 0) T(g, SC[0] + SA, SC[1] - 30, "近地点", { size: 19, anchor: "middle", weight: 600, opacity: a2 });
    }
  }

  function drawBars(g, P, st, s, k){
    const a0 = vis(s, k, 0), sat = P.scene === "satellite";
    S(g, "rect", { x: PX0, y: PY0, width: PX1 - PX0, height: PY1 - PY0, rx: 10, fill: "soft" });
    T(g, PX0 + 16, PY0 + 30, "能量的变化", { size: 20, weight: 600, halo: false });
    const bars = [["动能", st.ek, "main"], [sat ? "势能" : "重力势能", st.ep, "key"], ["机械能", st.ek + st.ep, "ok"]];
    if (P.drag) bars.push(["内能", st.Q, "alt"]);
    const cx0 = (PX0 + PX1) / 2, gap = 68, grow = s === 0 ? easeOut(a0) : 1;
    seg(g, [PX0 + 14, BASE], [PX1 - 14, BASE], { width: 2 });
    seg(g, [PX0 + 14, BASE - HMAX], [PX1 - 14, BASE - HMAX], { color: "aux", width: 1.4, dash: "5 5" });
    T(g, cx0, BASE - HMAX - 8, "开始时的机械能", { size: 15, anchor: "middle", fill: "aux", halo: false });
    bars.forEach((b, i) => { const x = cx0 + (i - (bars.length - 1) / 2) * gap, h = Math.max(0, b[1]) * HMAX * grow;
      if (h > 0.3) S(g, "rect", { x: x - BW / 2, y: BASE - h, width: BW, height: h, fill: b[2] });
      T(g, x, BASE + 26, b[0], { size: 17, anchor: "middle", fill: b[2], weight: 600, halo: false }); });
  }

  return {
    id: "phys-energy-mech-conservation", subject: "物理", module: "功和机械能", title: "机械能的转化与守恒",
    desc: "单摆、滚摆、过山车或人造卫星的运动，旁边的柱状图（动能、势能、机械能、内能）随位置同步变化：最高点势能最大，下降时势能转化为动能，最低点动能最大，上升时动能转化为势能；可选有无阻力，比较机械能守恒与每次上升高度变低。",
    kps: ["动能和势能的相互转化", "机械能守恒", "有阻力时机械能转化为内能", "人造卫星的能量转化"],
    params: [
      { key: "scene", label: "情景", values: ["pendulum", "maxwell", "coaster", "satellite"], names: ["单摆", "滚摆", "过山车", "人造卫星"] },
      { key: "drag", label: "有阻力（空气阻力、摩擦）", type: "bool" } ],
    presets: [
      { name: "单摆（不计阻力）", p: { scene: "pendulum", drag: false } },
      { name: "单摆（有空气阻力）", p: { scene: "pendulum", drag: true } },
      { name: "滚摆（有阻力）", p: { scene: "maxwell", drag: true } },
      { name: "过山车（不计摩擦）", p: { scene: "coaster", drag: false } },
      { name: "人造卫星", p: { scene: "satellite", drag: false } },
      { name: "填错的例子（卫星有阻力）", p: { scene: "satellite", drag: true }, bad: true } ],
    validate(P){ return P.scene === "satellite" && P.drag ? "人造卫星在大气层外运行，不受空气阻力，机械能守恒。请把 drag 设为 false。" : null; },
    stepNames: ["最高点", "下降", "最低点", "上升", "守恒与阻力"],
    dur: [1300, 1700, 1300, 1700, 5200],
    caption(P, s){
      const sat = P.scene === "satellite", mw = P.scene === "maxwell", ep = sat ? "势能" : "重力势能";
      switch (s){
        case 0: return sat ? `卫星在<b>远地点</b>离地球最远，<b>势能最大</b>；这时速度最小，动能最小。`
          : mw ? `把滚摆卷到<b>最高点</b>后由静止释放。最高点<b>重力势能最大</b>，速度为零，动能为零。`
          : P.scene === "pendulum" ? `把摆球拉到 <i>A</i> 点由静止释放。<i>A</i> 点最高，<b>重力势能最大</b>；速度为零，动能为零。`
          : `过山车从最高点 <i>A</i> 由静止出发。<i>A</i> 点<b>重力势能最大</b>，速度为零，动能为零。`;
        case 1: return sat ? `从远地点向近地点运动：离地球越来越近，速度越来越大，<b>势能转化为动能</b>。`
          : `下降：高度减小，速度增大，<b>重力势能转化为动能</b>。`;
        case 2: return sat ? `到达<b>近地点</b>：离地球最近，势能最小；速度最大，<b>动能最大</b>。`
          : mw ? `到达<b>最低点</b>：细线全部放开，滚摆转得最快，<b>动能最大</b>，重力势能最小。`
          : `到达最低点 <i>B</i>：高度最小，重力势能最小；速度最大，<b>动能最大</b>。`;
        case 3: return sat ? `从近地点向远地点运动：速度减小，离地球越来越远，<b>动能转化为势能</b>。`
          : `上升：速度减小，高度增加，<b>动能转化为${ep}</b>。` + (P.drag ? `有阻力，到达的最高点比开始时低。` : `不计阻力，能回到开始时的高度。`);
        default: return P.drag ? `有阻力时，一部分机械能转化为<b>内能</b>，机械能逐渐减小，<b>每次上升的高度都变低</b>。`
          : sat ? `卫星在大气层外运行，只有动能和势能相互转化，<b>机械能守恒</b>，一圈圈运转不停。`
          : `<b>只有动能和势能相互转化时，机械能守恒</b>：来回运动，每次都回到原来的高度。`;
      }
    },
    draw(g, P, s, k){
      const st = state(P, s, k), a4 = vis(s, k, 4);
      T(g, 24, 38, "机械能的转化与守恒 · " + NAME[P.scene], { size: 27, fill: "main", weight: 600, halo: false });
      drawScene(g, P, st, s, k);
      drawBars(g, P, st, s, k);
      if (s === 2 && k < 1){ const p = P.scene === "satellite" ? st.p : posOf(P.scene, st.u); pulse(g, p, k, "key", P.scene === "maxwell" ? MR : 18); }
      if (a4 > 0){
        const txt = P.drag ? "有阻力：机械能减小，转化为内能" : "动能 + 势能 = 机械能，保持不变（机械能守恒）";
        T(g, 480, 560, txt, { size: 25, anchor: "middle", fill: P.drag ? "alt" : "ok", weight: 600, opacity: sub(a4, 0, 0.15) });
      }
    }
  };
})());
