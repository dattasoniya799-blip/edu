/* 测量物质的密度：小石块（天平 + 排水法）/ 液体（剩余法），ρ = m/V，实验顺序与误差 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num } = JY;
  // 天平（缩小版）
  const CX = 200, BL = 60, BR = 340, BY = 252, PIVY = 258, PLEN = 92, PANY = 200, PL = 92, PR = 308, PANW = 128, SC0 = 150, SC1 = 250, BASEY = 362, TABLE = 384;
  // 量筒：0 mL 在 Y0，每 mL 3.2 像素，容量 100 mL
  const QX = 500, QW = 26, Y0 = 452, PXML = 3.2, QBOT = 456, QTOP = 112;
  const PX = 664;                                                   // 右栏
  const SET = [100, 50, 20, 20, 10, 5], SIZE = { 100: [26, 32], 50: [22, 27], 20: [18, 22], 10: [15, 18], 5: [12, 15] };
  const BEAKER = 32.4, BK_IN = 90, BK_PX = PXML * Math.pow(2 * QW / BK_IN, 2); // 空烧杯质量；烧杯内径；烧杯每 mL 的高度（与量筒同一比例）

  const r1 = x => Math.round(x * 10) / 10;
  const r02 = x => Math.round(x * 5) / 5;
  function weigh(m){ let W = 0; const kept = [];
    SET.forEach(w => { if (W + w <= m + 1e-9){ kept.push(w); W += w; } });
    return { kept, W, r: r1(m - W) }; }
  function build(P){
    const stone = P.obj === "stone", m = r1(P.m), V = P.V, rho = m / V;
    const b = { stone, m, V, rho };
    if (stone){ b.V1 = Math.max(20, Math.ceil((V * 0.6 + 4) / 10) * 10); b.V2 = b.V1 + V; b.w = weigh(m);
      b.name = rho <= 4 ? "小石块" : "金属块"; b.h = 16 + 1.8 * V; }
    else { b.mRest = r02(0.5 * m); b.m2 = r1(BEAKER + b.mRest); b.m1 = r1(m + b.m2); b.Vrest = b.mRest / rho;
      b.w1 = weigh(b.m1); b.w2 = weigh(b.m2); b.name = rho > 1.005 && rho <= 1.3 ? "盐水" : Math.abs(rho - 1) < 0.005 ? "水" : "液体"; }
    const d = Math.round(rho * 100) / 100; b.rhoS = num(d); b.eq = Math.abs(rho - d) < 1e-9 ? "=" : "≈";
    return b;
  }
  const ang = d => 15 * Math.tanh(d / 1.5);                         // 质量差（左 − 右）→ 指针偏角，正值偏左（指针偏向重的一侧）
  const yOf = v => Y0 - v * PXML;
  const stonePts = [[0.08, 0.6], [0.22, 0.18], [0.55, 0.04], [0.86, 0.22], [0.97, 0.62], [0.74, 0.96], [0.3, 0.94]];
  function stone(g, cx, bottom, w, h, o = {}){
    JY.poly(g, stonePts.map(p => [cx - w / 2 + p[0] * w, bottom - h + p[1] * h]), { fill: "obj", stroke: "ink", width: 2.2, opacity: o.opacity });
  }
  function eqn(g, cx, y, parts, o = {}){
    const size = o.size || 24, fill = o.fill || "ink", gg = S(g, "g", { opacity: o.opacity }), inner = S(gg, "g", {}); let x = 0;
    for (const p of parts){
      if (typeof p === "string"){ const t = T(inner, x, y, p, { size, fill, weight: o.weight, halo: false }); x += t.getComputedTextLength() + 8; }
      else { const fg = S(inner, "g", {}); const w = JY.fracT(fg, 0, y - size * 0.32, p[0], p[1], { size: size * 0.82, fill, weight: o.weight, halo: false }); fg.setAttribute("transform", `translate(${x + w / 2} 0)`); x += w + 8; }
    }
    inner.setAttribute("transform", `translate(${cx - (x - 8) / 2} 0)`);
  }
  const sci3 = (x, stage) => { const v = x / 1000; return num(Math.round(v * 100) / 100) + (stage ? "×10^{3}" : "×10<sup>3</sup>"); };

  /* 天平：left 画左盘上的东西；ws 右盘砝码 [{w, op}]；rider 游码（g）；theta 指针偏角 */
  function balance(g, o){
    const gg = S(g, "g", { opacity: o.op });
    S(gg, "line", { x1: 30, y1: TABLE, x2: 400, y2: TABLE, stroke: "ink", "stroke-width": 2.4 });
    S(gg, "rect", { x: 62, y: BASEY, width: 276, height: TABLE - BASEY - 3, rx: 4, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
    S(gg, "rect", { x: CX - 7, y: PIVY + 6, width: 14, height: BASEY - PIVY - 6, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
    const at = (deg, r) => [CX - Math.sin(deg * Math.PI / 180) * r, PIVY + Math.cos(deg * Math.PI / 180) * r];
    const pts = []; for (let d = -19; d <= 19; d += 2) pts.push(at(d, PLEN + 2)); for (let d = 19; d >= -19; d -= 2) pts.push(at(d, PLEN - 16));
    JY.poly(gg, pts, { fill: "bg", stroke: "ink", width: 1.6 });
    for (let d = -15; d <= 15; d += 5){ const p1 = at(d, PLEN), p2 = at(d, d === 0 ? PLEN - 14 : PLEN - 7); S(gg, "line", { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: d === 0 ? "key" : "ink", "stroke-width": d === 0 ? 2.2 : 1.2 }); }
    [PL, PR].forEach(x => { S(gg, "line", { x1: x, y1: BY, x2: x, y2: PANY + 7, stroke: "ink", "stroke-width": 4 });
      S(gg, "path", { d: `M${x - PANW / 2} ${PANY} L${x + PANW / 2} ${PANY} L${x + PANW / 2 - 11} ${PANY + 7} L${x - PANW / 2 + 11} ${PANY + 7} Z`, fill: "soft", stroke: "ink", "stroke-width": 2.2, "stroke-linejoin": "round" }); });
    S(gg, "rect", { x: BL, y: BY, width: BR - BL, height: 12, rx: 3, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
    for (let i = 0; i <= 25; i++){ const x = SC0 + (SC1 - SC0) * i / 25, big = i % 5 === 0; S(gg, "line", { x1: x, y1: BY + 1, x2: x, y2: BY + (big ? 7 : 4), stroke: "ink", "stroke-width": big ? 1.4 : 0.9 }); }
    const tip = at(o.theta, PLEN);
    S(gg, "line", { x1: CX, y1: PIVY, x2: tip[0], y2: tip[1], stroke: "ink", "stroke-width": 2.4, "stroke-linecap": "round" });
    S(gg, "polygon", { points: `${CX},${PIVY - 5} ${CX - 7},${PIVY + 7} ${CX + 7},${PIVY + 7}`, fill: "ink" });
    S(gg, "rect", { x: SC0 + (SC1 - SC0) * o.rider / 5, y: BY - 4, width: 7, height: 20, rx: 1.5, fill: "key", stroke: "ink", "stroke-width": 1 });
    // 砝码
    let x = PR - PANW / 2 + 6;
    o.ws.forEach(q => { const [ww, hh] = SIZE[q.w], y = PANY - hh, wg = S(gg, "g", { opacity: q.op });
      S(wg, "rect", { x: x + ww * 0.32, y: y - 5, width: ww * 0.36, height: 6, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.4 });
      S(wg, "rect", { x, y, width: ww, height: hh, rx: 2.5, fill: "shade", stroke: "ink", "stroke-width": 1.8 }); x += ww + 3; });
    if (o.left) o.left(gg);
  }
  function beaker(g, cx, bottom, vol, label, op = 1){
    const w = BK_IN + 6, h = 84, gg = S(g, "g", { opacity: op }), lv = bottom - 3 - vol * BK_PX;
    if (vol > 0) S(gg, "rect", { x: cx - w / 2 + 3, y: lv, width: w - 6, height: bottom - 3 - lv, fill: "liquid" });
    S(gg, "path", { d: `M${cx - w / 2 - 6} ${bottom - h - 5} L${cx - w / 2} ${bottom - h} L${cx - w / 2} ${bottom} L${cx + w / 2} ${bottom} L${cx + w / 2} ${bottom - h}`, fill: "none", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
    if (label) T(gg, cx, bottom - h - 14, label, { size: 18, anchor: "middle" });
  }
  function cylinder(g, vol, op = 1){
    const gg = S(g, "g", { opacity: op });
    S(gg, "rect", { x: QX - 52, y: QBOT, width: 104, height: 10, rx: 3, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
    if (vol > 0){ const y = yOf(vol);
      S(gg, "path", { d: `M${QX - QW} ${y - 4} Q${QX} ${y + 4} ${QX + QW} ${y - 4} L${QX + QW} ${QBOT} L${QX - QW} ${QBOT} Z`, fill: "liquid" });
      S(gg, "path", { d: `M${QX - QW} ${y - 4} Q${QX} ${y + 4} ${QX + QW} ${y - 4}`, fill: "none", stroke: "main", "stroke-width": 1.8 }); }
    for (let v = 1; v <= 100; v++){ const y = yOf(v), L = v % 10 === 0 ? 12 : v % 5 === 0 ? 8 : 4;
      S(gg, "line", { x1: QX - QW, y1: y, x2: QX - QW + L, y2: y, stroke: "ink", "stroke-width": v % 10 === 0 ? 1.5 : 0.9 });
      if (v % 10 === 0) T(gg, QX - QW - 10, y + 5, String(v), { size: 15, anchor: "end", halo: false }); }
    T(gg, QX - QW - 10, QTOP + 4, "mL", { size: 15, anchor: "end", fill: "aux", halo: false });
    S(gg, "path", { d: `M${QX - QW - 8} ${QTOP - 6} L${QX - QW} ${QTOP} L${QX - QW} ${QBOT} L${QX + QW} ${QBOT} L${QX + QW} ${QTOP}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    T(gg, QX + 60, QBOT + 10, "量筒", { size: 18, fill: "aux" });
  }
  // 量筒液面旁的读数：虚线 + 文字
  function readout(g, vol, txt, color, op){
    if (op <= 0) return; const y = yOf(vol), gg = S(g, "g", { opacity: op });
    S(gg, "line", { x1: QX, y1: y, x2: QX + 40, y2: y, stroke: color, "stroke-width": 1.8, "stroke-dasharray": "4 4" });
    T(gg, QX + 44, y + 6, txt, { size: 18, fill: color, weight: 600 });
  }

  return {
    id: "phys-density-measure", subject: "物理", module: "质量与密度", title: "测量物质的密度",
    desc: "测密度实验：小石块用天平测质量、量筒排水法测体积；液体（盐水）用剩余法（测总质量 → 倒一部分入量筒读体积 → 测剩余质量）。再用 ρ = m/V 计算，并讲实验顺序与误差。",
    kps: ["测量固体的密度（排水法）", "测量液体的密度（剩余法）", "量筒的读数", "密度公式 ρ = m/V", "实验顺序与误差分析"],
    params: [
      { key: "obj", label: "测量对象", values: ["stone", "brine"], names: ["小石块（排水法）", "盐水等液体（剩余法）"] },
      { key: "m", label: "质量 m", min: 10, max: 80, step: 0.2, unit: "g" },
      { key: "V", label: "体积 V", min: 10, max: 40, step: 1, unit: "cm³" } ],
    presets: [
      { name: "测小石块的密度", p: { obj: "stone", m: 48.6, V: 18 } },
      { name: "测盐水的密度（剩余法）", p: { obj: "brine", m: 44, V: 40 } },
      { name: "金属块（密度大）", p: { obj: "stone", m: 79, V: 10 } },
      { name: "密度比水小的液体", p: { obj: "brine", m: 24, V: 30 } },
      { name: "填错的例子（石块比水还轻）", p: { obj: "stone", m: 12, V: 30 }, bad: true } ],
    validate(P){
      const rho = P.m / P.V;
      if (P.obj === "stone" && (rho < 1.5 || rho > 8)) return `m/V = ${num(rho)} g/cm³，不像石块或金属块（约 1.5~8 g/cm³）${rho < 1.5 ? "，密度太小的物体放进水里会浮起来，不能直接用排水法" : ""}。请检查质量 m 和体积 V。`;
      if (P.obj === "brine" && (rho < 0.7 || rho > 1.9)) return `m/V = ${num(rho)} g/cm³，常见液体的密度在 0.7~1.9 g/cm³ 之间（盐水约 1.1）。请检查倒出液体的质量 m 和体积 V。`;
      if (Math.abs(P.m * 5 - Math.round(P.m * 5)) > 1e-6) return `质量 ${num(P.m, 3)} g 不是 0.2 g 的整数倍，天平读不出来。请改成 0.2 g 的整数倍。`;
      if (!Number.isInteger(P.V)) return `体积 ${num(P.V, 3)} cm³ 不是整数。量筒分度值 1 mL，请填整数。`;
      return null;
    },
    stepNames: ["天平测质量", "量筒测体积", "得出 m 与 V", "计算密度", "顺序与误差"],
    dur: [2600, 3200, 2200, 1600, 1600],
    caption(P, s){
      const b = build(P), nm = b.name, sb = (a, x) => `<i>${a}</i><sub>${x}</sub>`, ro = `<i>ρ</i>`;
      if (s === 3) return `${ro} = ${JY.fracH("<i>m</i>", "<i>V</i>")} = ${JY.fracH(num(b.m) + " g", b.V + " cm³")} ${b.eq} <b>${b.rhoS} g/cm³</b> ${b.eq} ${sci3(b.rho * 1000)} kg/m³。`;
      if (b.stone) switch (s){
        case 0: return `用天平测${nm}的质量：砝码 ${b.w.W} g，游码 ${num(b.w.r)} g，<i>m</i> = <b>${num(b.m)} g</b>。`;
        case 1: return `量筒中倒入适量水，${sb("V", 1)} = ${b.V1} mL；用细线拴住${nm}浸没在水中，${sb("V", 2)} = ${b.V2} mL。视线与凹液面底部相平。`;
        case 2: return `排水法：${nm}的体积等于液面升高的那部分，<i>V</i> = ${sb("V", 2)} − ${sb("V", 1)} = ${b.V} mL = <b>${b.V} cm³</b>。`;
        default: return `要<b>先测质量、再测体积</b>。若先测体积，${nm}沾了水，测得的质量偏大，算出的密度<b>偏大</b>。`;
      }
      switch (s){
        case 0: return `用天平测烧杯和${nm}的总质量：${sb("m", 1)} = <b>${num(b.m1)} g</b>。`;
        case 1: return `把烧杯中的<b>一部分</b>${nm}倒入量筒，读出体积 <i>V</i> = ${b.V} mL = ${b.V} cm³。视线与凹液面底部相平。`;
        case 2: return `再测烧杯和剩余${nm}的质量 ${sb("m", 2)} = ${num(b.m2)} g，倒出的质量 <i>m</i> = ${sb("m", 1)} − ${sb("m", 2)} = <b>${num(b.m)} g</b>。`;
        default: return `剩余法中倒出部分的 <i>m</i> 与 <i>V</i> 对应。若把液体全部倒入量筒，烧杯壁上沾有液体，<i>V</i> 偏小，密度<b>偏大</b>。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, "测量" + b.name + "的密度", { size: 27, fill: "main", weight: 600, halo: false });
      const ap = sub(a0, 0, 0.25);                                    // 器材出现

      // ———— 天平状态 ————
      let ws = [], rider = 0, leftMass = 0, rightMass = 0, left = null;
      const placeWs = (w, from, to, rFrom, rTo) => {                   // 第 0 步里依次放砝码、移游码
        const n = w.kept.length; let mass = 0;
        w.kept.forEach((q, i) => { const o = sub(k, from + (to - from) * i / Math.max(n, 1), from + (to - from) * (i + 1) / Math.max(n, 1)); if (o > 0){ ws.push({ w: q, op: o }); if (o > 0.5) mass += q; } });
        rider = lerp(rFrom, rTo, ease(sub(k, to, to + 0.15))); return mass + rider; };
      if (b.stone){
        const sh = b.h, sw = 44;
        // 石块：第 0 步落到左盘，第 1 步提起放进量筒
        let sx = PL, sb_ = PANY, inPan = true;
        if (s === 0){ const d = ease(sub(k, 0.15, 0.35)); sb_ = PANY - 80 * (1 - d); leftMass = d > 0.5 ? b.m : 0; rightMass = placeWs(b.w, 0.38, 0.72, 0, b.w.r); }
        else { ws = b.w.kept.map(w => ({ w, op: 1 })); rider = b.w.r; rightMass = b.w.W + b.w.r; leftMass = b.m; }
        if (s >= 1 && (s > 1 || k >= 0.4)) { inPan = false; leftMass = 0; }
        if (s === 0 && k < 0.15) inPan = false;
        left = gg => { if (inPan) stone(gg, sx, sb_, sw, sh, { opacity: s === 0 ? sub(k, 0.1, 0.2) : 1 }); };
      } else {
        const tot = b.V + b.Vrest;
        let vol = tot;
        if (s === 0){ leftMass = sub(k, 0.15, 0.35) > 0.5 ? b.m1 : 0; rightMass = placeWs(b.w1, 0.38, 0.72, 0, b.w1.r); }
        else if (s === 1){ ws = b.w1.kept.map(w => ({ w, op: 1 })); rider = b.w1.r; rightMass = b.m1; const pour = ease(sub(k, 0.15, 0.75)); vol = tot - b.V * pour; leftMass = b.m1 - b.m * pour; }
        else if (s === 2){ vol = b.Vrest; leftMass = b.m2;
          const o1 = 1 - sub(k, 0.05, 0.3); b.w1.kept.forEach(w => { if (o1 > 0) ws.push({ w, op: o1 }); });
          const n = b.w2.kept.length; let mass = 0;
          b.w2.kept.forEach((w, i) => { const o = sub(k, 0.3 + 0.35 * i / Math.max(n, 1), 0.3 + 0.35 * (i + 1) / Math.max(n, 1)); if (o > 0 && o1 <= 0){ ws.push({ w, op: o }); if (o > 0.5) mass += w; } });
          rider = k < 0.3 ? lerp(b.w1.r, 0, sub(k, 0.05, 0.3)) : b.w2.r * ease(sub(k, 0.65, 0.8));
          rightMass = (o1 > 0.5 ? b.w1.W : mass) + rider; if (k >= 1) rightMass = b.m2; }
        else { vol = b.Vrest; ws = b.w2.kept.map(w => ({ w, op: 1 })); rider = b.w2.r; leftMass = rightMass = b.m2; }
        const bop = s === 0 ? sub(k, 0.1, 0.25) : 1, bb = PANY - 80 * (1 - (s === 0 ? ease(sub(k, 0.15, 0.35)) : 1));
        left = gg => { beaker(gg, PL, bb, vol, b.name, bop); };
      }
      const theta = ang(leftMass - rightMass);
      balance(g, { op: ap, ws, rider, theta, left });

      // ———— 量筒 ————
      const ac = sub(a0, 0.1, 0.35);
      if (b.stone){
        let vol = 0, st = null;                                        // st：石块在量筒附近的位置
        if (s === 1){
          vol = b.V1 * ease(sub(k, 0, 0.25));
          // 先斜着提到量筒口上方（不碰右盘砝码、不压标题），再竖直放下
          const u = sub(k, 0.4, 0.88), u1 = ease(sub(u, 0, 0.5)), u2 = ease(sub(u, 0.5, 1)), yHigh = QTOP - 10;
          const x = lerp(PL, QX, u1), y = u < 0.5 ? PANY - (PANY - yHigh) * Math.sin(u1 * Math.PI / 2) : lerp(yHigh, QBOT - 1, u2);
          if (k >= 0.4) st = { x, bottom: y };
          if (st){ const top = yOf(b.V1), f = clamp((st.bottom - top) / b.h, 0, 1); vol = b.V1 + b.V * f; }
        } else if (s > 1){ vol = b.V2; st = { x: QX, bottom: QBOT - 1 }; }
        cylinder(g, vol, ac);
        if (st){
          // 排开的那部分水（第 3 步起涂色）
          if (s >= 2){ const o = sub(a2, 0, 0.5) * 0.55; S(g, "rect", { x: QX - QW, y: yOf(b.V2), width: 2 * QW, height: yOf(b.V1) - yOf(b.V2), fill: "keyS", opacity: o }); }
          S(g, "line", { x1: st.x, y1: st.bottom - b.h + 4, x2: st.x, y2: Math.max(6, Math.min(64, st.bottom - b.h - 30)), stroke: "ink", "stroke-width": 1.4 });
          stone(g, st.x, st.bottom, 44, b.h);
          if (st.bottom > yOf(b.V2) - b.h) S(g, "rect", { x: QX - QW, y: yOf(Math.max(vol, 0)), width: 2 * QW, height: Math.max(0, QBOT - yOf(vol)), fill: "liquid", opacity: 0.35 });
        }
        readout(g, b.V1, "`V`_{1} = " + b.V1 + " mL", "main", s === 1 ? sub(k, 0.25, 0.38) : a1);
        readout(g, b.V2, "`V`_{2} = " + b.V2 + " mL", "key", s === 1 ? sub(k, 0.88, 1) : a1);
      } else {
        const vol = s === 1 ? b.V * ease(sub(k, 0.15, 0.75)) : s > 1 ? b.V : 0;
        cylinder(g, vol, ac);
        readout(g, b.V, "`V` = " + b.V + " mL", "key", s === 1 ? sub(k, 0.8, 1) : a1);
        // 倒入的箭头
        const ao = s === 1 ? sub(k, 0, 0.2) * (1 - sub(k, 0.85, 1)) : 0;
        if (ao > 0){ S(g, "path", { d: `M${PL + 42} ${PANY - 92} Q${(PL + QX) / 2} 30 ${QX - 6} ${QTOP - 16}`, fill: "none", stroke: "main", "stroke-width": 2.6, "stroke-dasharray": "8 6", opacity: ao });
          arrow(g, QX - 18, QTOP - 34, QX - 4, QTOP - 12, "main", 2.6, { opacity: ao, head: 12 });
          T(g, (PL + QX) / 2, 80, "倒入一部分", { size: 18, anchor: "middle", fill: "main", opacity: ao }); }
      }

      // ———— 右栏：数据 ————
      const line = (y, txt, o, cur, size = 21) => { if (o > 0) T(g, PX, y, txt, { size, fill: cur ? "key" : "ink", weight: cur ? 600 : 400, opacity: o, halo: false }); };
      const subl = (y, w, o) => { if (o > 0) T(g, PX + 14, y, w.kept.length ? `砝码 ${w.W} g，游码 ${num(w.r)} g` : `只用游码 ${num(w.r)} g`, { size: 16, fill: "aux", opacity: o, halo: false }); };
      if (b.stone){
        const o0 = s === 0 ? sub(k, 0.88, 1) : 1;
        line(92, "`m` = " + num(b.m) + " g", o0, s === 0); subl(118, b.w, o0);
        line(166, "`V`_{1} = " + b.V1 + " mL", s === 1 ? sub(k, 0.25, 0.38) : a1, s === 1);
        line(200, "`V`_{2} = " + b.V2 + " mL", s === 1 ? sub(k, 0.88, 1) : a1, s === 1);
        line(250, "`V` = `V`_{2} − `V`_{1} = " + b.V + " cm^{3}", sub(a2, 0.4, 0.9), s === 2);
      } else {
        const o0 = s === 0 ? sub(k, 0.88, 1) : 1;
        line(92, "`m`_{1} = " + num(b.m1) + " g", o0, s === 0); subl(118, b.w1, o0);
        line(166, "`V` = " + b.V + " mL = " + b.V + " cm^{3}", s === 1 ? sub(k, 0.8, 1) : a1, s === 1);
        const o2 = s === 2 ? sub(k, 0.85, 1) : a2;
        line(214, "`m`_{2} = " + num(b.m2) + " g", o2, s === 2); subl(240, b.w2, o2);
        line(284, "`m` = `m`_{1} − `m`_{2} = " + num(b.m) + " g", s === 2 ? sub(k, 0.92, 1) : a2, s === 2, 20);
      }

      // ———— 下方：密度公式 ————
      if (a3 > 0) eqn(g, 480, 548, ["`ρ` =", ["`m`", "`V`"], "=", [num(b.m) + " g", b.V + " cm^{3}"], b.eq + " " + b.rhoS + " g/cm^{3}", b.eq + " " + sci3(b.rho * 1000, true) + " kg/m^{3}"],
        { size: 25, fill: s === 3 ? "key" : "ok", weight: 600, opacity: sub(a3, 0.1, 0.7) });

      // ———— 顺序与误差 ————
      if (a4 > 0){
        const gg = S(g, "g", { opacity: sub(a4, 0, 0.5) }), y0 = 316;
        S(gg, "rect", { x: PX - 12, y: y0, width: 940 - PX + 12, height: 150, rx: 10, fill: "soft" });
        S(gg, "rect", { x: PX - 12, y: y0, width: 6, height: 150, fill: "key" });
        const L = b.stone ? ["先测质量，再测体积", "若顺序反了：", b.name + "沾水，`m` 偏大", "所以 `ρ` 偏大"]
          : ["剩余法：倒出部分的", "`m` 与 `V` 正好对应", "若全部倒入量筒：", "杯壁沾液，`V` 偏小，`ρ` 偏大"];
        L.forEach((t, i) => T(gg, PX + 6, y0 + 32 + i * 34, t, { size: i === 0 ? 20 : 19, fill: i === 0 || i === 3 ? "key" : "ink", weight: i === 0 ? 600 : 400, halo: false }));
        if (b.stone){ // 沾在石块上的水珠
          [[0.2, 0.3], [0.75, 0.25], [0.55, 0.7], [0.15, 0.75]].forEach(([fx, fy]) => S(g, "circle", { cx: QX - 22 + fx * 44, cy: QBOT - 1 - b.h + fy * b.h, r: 3.2, fill: "main", opacity: sub(a4, 0.3, 0.8) })); }
        else { const o = sub(a4, 0.3, 0.8);       // 烧杯壁上的液滴
          [[-0.38, 0.35], [0.36, 0.5], [-0.3, 0.62], [0.4, 0.25]].forEach(([fx, fy]) => S(g, "ellipse", { cx: PL + fx * (BK_IN + 6), cy: PANY - 84 * (1 - fy), rx: 2.6, ry: 4.4, fill: "main", opacity: o })); }
      }
    }
  };
})());
