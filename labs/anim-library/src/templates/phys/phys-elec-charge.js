/* 两种电荷与摩擦起电：丝绸摩擦玻璃棒 / 毛皮摩擦橡胶棒 / 验电器（接触带负电或带正电的棒） */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, geo, seg } = JY;

  const SCENES = {
    glass:  { rub: true, rod: "玻璃棒", cloth: "丝绸", rodSign: 1 },
    rubber: { rub: true, rod: "橡胶棒", cloth: "毛皮", rodSign: -1 },
    "scope-neg": { rub: false, rod: "橡胶棒", cloth: "毛皮", rodSign: -1 },
    "scope-pos": { rub: false, rod: "玻璃棒", cloth: "丝绸", rodSign: 1 } };

  /* 电荷小圆：sign>0 正电荷（红），sign<0 电子（蓝） */
  function chg(g, p, sign, o = {}){
    const r = o.r || 10, c = sign > 0 ? "key" : "main", gg = S(g, "g", { opacity: o.opacity });
    S(gg, "circle", { cx: p[0], cy: p[1], r, fill: sign > 0 ? "keyS" : "mainS", stroke: c, "stroke-width": 1.8 });
    S(gg, "line", { x1: p[0] - r * 0.55, y1: p[1], x2: p[0] + r * 0.55, y2: p[1], stroke: c, "stroke-width": 2.2, "stroke-linecap": "round" });
    if (sign > 0) S(gg, "line", { x1: p[0], y1: p[1] - r * 0.55, x2: p[0], y2: p[1] + r * 0.55, stroke: c, "stroke-width": 2.2, "stroke-linecap": "round" });
    return gg;
  }
  /* 从 m 个位置里均匀挑 n 个 */
  const pick = (n, m) => Array.from({ length: n }, (_, j) => Math.round((j + 0.5) * m / n - 0.5));
  /* 沿折线走到 t（0~1） */
  function along(pts, t){
    const L = []; let tot = 0; for (let i = 1; i < pts.length; i++){ const d = geo.dist(pts[i - 1], pts[i]); L.push(d); tot += d; }
    let r = clamp(t, 0, 1) * tot; for (let i = 0; i < L.length; i++){ if (r <= L[i] || i === L.length - 1) return geo.lerp(pts[i], pts[i + 1], L[i] ? clamp(r / L[i], 0, 1) : 1); r -= L[i]; }
    return pts[pts.length - 1];
  }

  /* ---------- 摩擦起电 ---------- */
  const RX0 = 50, RX1 = 490, RH = 80, CX0 = 95, CX1 = 445, CY0 = 232, CH = 104, LIFT = 56;
  const rodX = i => 95 + i * 350 / 7, clothX = i => 127 + i * 286 / 7;
  function buildRub(P){
    const sc = SCENES[P.scene], n = P.n, rodGives = sc.rodSign > 0;
    const donorIdx = pick(n, 8), recvIdx = pick(n, 8);
    return { sc, n, rodGives, donorIdx, recvIdx };
  }
  function drawRub(g, P, s, k){
    const b = buildRub(P), { sc, n, rodGives } = b;
    T(g, 24, 38, "摩擦起电", { size: 27, fill: "main", weight: 600, halo: false });
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
    const ox = s === 1 ? 36 * Math.sin(4 * Math.PI * k) * Math.sin(Math.PI * k) : 0;   // 来回摩擦
    const lift = LIFT * ease(sub(a3, 0, 0.4));
    const RY0 = CY0 - RH - lift;
    // 布（丝绸 / 毛皮）
    const cg = S(g, "g", { opacity: a0 });
    S(cg, "rect", { x: CX0, y: CY0, width: CX1 - CX0, height: CH, rx: 10, fill: sc.cloth === "丝绸" ? "altS" : "soft", stroke: "ink", "stroke-width": 2.2 });
    if (sc.cloth === "毛皮") for (let x = CX0 + 10; x < CX1 - 6; x += 12) S(cg, "line", { x1: x, y1: CY0 + CH, x2: x - 4, y2: CY0 + CH + 9, stroke: "ink", "stroke-width": 1.6, "stroke-linecap": "round" });
    // 棒
    const rg = S(g, "g", { opacity: a0 });
    S(rg, "rect", { x: RX0 + ox, y: RY0, width: RX1 - RX0, height: RH, rx: 36, fill: sc.rod === "玻璃棒" ? "liquid" : "obj", stroke: "ink", "stroke-width": 2.4 });
    // 名字
    T(g, RX1 + ox + 14, RY0 + 36, sc.rod, { size: 20, opacity: a0 });
    T(g, CX1 + 14, CY0 + 44, sc.cloth, { size: 20, opacity: a0 });
    // 电荷：各 8 个正电荷、8 个电子
    const rodP = i => [rodX(i) + ox, RY0 + 18], rodE = i => [rodX(i) + ox, RY0 + 40], rodHalf = j => [rodX(j) + ox, RY0 + 62];
    const clE = i => [clothX(i), CY0 + 25], clP = i => [clothX(i), CY0 + 52], clRecv = i => [clothX(i), CY0 + 80];
    const op = a0;
    for (let i = 0; i < 8; i++){ chg(g, rodP(i), 1, { opacity: op }); chg(g, clP(i), 1, { opacity: op }); }
    const moving = new Set(b.donorIdx);
    for (let i = 0; i < 8; i++){
      if (!(moving.has(i) && a2 > 0)){ chg(g, rodE(i), -1, { opacity: op }); chg(g, clE(i), -1, { opacity: op }); continue; }
      // 不动的那一方照常画
      if (rodGives) chg(g, clE(i), -1, { opacity: op }); else chg(g, rodE(i), -1, { opacity: op });
    }
    // 第 3 步：电子转移
    if (a2 > 0){
      b.donorIdx.forEach((di, j) => {
        const t = ease(sub(a2, j * 0.45 / n, j * 0.45 / n + 0.55));
        const from = rodGives ? rodE(di) : clE(di), to = rodGives ? clRecv(b.recvIdx[j]) : rodHalf(b.recvIdx[j]);
        const mid = [(from[0] + to[0]) / 2 + 26, (from[1] + to[1]) / 2];
        const p = t < 0.5 ? geo.lerp(from, mid, t * 2) : geo.lerp(mid, to, t * 2 - 1);
        chg(g, p, -1, { opacity: op });
      });
      const ty = 374, gg = S(g, "g", { opacity: sub(a2, 0.5, 1) });
      T(gg, 60, ty, `${n} 个电子：${rodGives ? sc.rod : sc.cloth} → ${rodGives ? sc.cloth : sc.rod}`, { size: 21, fill: "main", weight: 600 });
    }
    // 第 1 步：摩擦的箭头
    if (s === 1){
      const gg = S(g, "g", { opacity: sub(k, 0, 0.2) });
      arrow(gg, 270, 134, 200, 134, "aux", 2.2, { head: 10 }); arrow(gg, 270, 134, 340, 134, "aux", 2.2, { head: 10 });
      T(gg, 354, 140, "来回摩擦", { size: 18, fill: "aux" });
    }
    // 第 4 步：带电情况
    if (a3 > 0){
      const q = sub(a3, 0.4, 1), rodPos = sc.rodSign > 0;
      T(g, RX1 + 14, RY0 + 62, rodPos ? "带正电" : "带负电", { size: 20, fill: rodPos ? "key" : "main", weight: 600, opacity: q });
      T(g, CX1 + 14, CY0 + 70, rodPos ? "带负电" : "带正电", { size: 20, fill: rodPos ? "main" : "key", weight: 600, opacity: q });
      const giver = rodGives ? sc.rod : sc.cloth, taker = rodGives ? sc.cloth : sc.rod;
      T(g, 60, 408, `${giver}失去 ${n} 个电子，正电荷多了 → 带正电`, { size: 20, fill: "key", opacity: q });
      T(g, 60, 438, `${taker}得到 ${n} 个电子，负电荷多了 → 带负电`, { size: 20, fill: "main", opacity: q });
    }
    // 右栏：原子模型（第 1 步出现，第 5 步淡出）
    const atomOp = a0 * (1 - sub(a4, 0, 0.3));
    if (atomOp > 0){
      const A = [765, 196], gg = S(g, "g", { opacity: atomOp }), tt = s + k;
      S(gg, "circle", { cx: A[0], cy: A[1], r: 58, fill: "none", stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 5" });
      S(gg, "circle", { cx: A[0], cy: A[1], r: 98, fill: "none", stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 5" });
      chg(gg, A, 1, { r: 20 });
      for (let i = 0; i < 2; i++){ const an = tt * 0.9 + i * Math.PI; chg(gg, [A[0] + 58 * Math.cos(an), A[1] + 58 * Math.sin(an)], -1); }
      for (let i = 0; i < 4; i++){ const an = -tt * 0.6 + i * Math.PI / 2 + 0.4; chg(gg, [A[0] + 98 * Math.cos(an), A[1] + 98 * Math.sin(an)], -1); }
      chg(gg, [640, 330], 1); T(gg, 658, 337, "原子核：带正电", { size: 19 });
      chg(gg, [640, 364], -1); T(gg, 658, 371, "电子：带负电", { size: 19 });
      T(gg, 632, 408, "正、负电荷一样多，不显电性", { size: 19, fill: "ok", weight: 600 });
    }
    // 第 5 步：同种相斥、异种相吸
    if (a4 > 0){
      const rs = sc.rodSign;
      const panel = (cy, signs, ang, label, t) => {
        if (t <= 0) return;
        const gg = S(g, "g", { opacity: clamp(t * 2, 0, 1) }), cx = 765, y0 = cy - 120, L = 100, a = geo.rad(ang) * ease(t);
        S(gg, "line", { x1: cx - 90, y1: y0, x2: cx + 90, y2: y0, stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" });
        [-1, 1].forEach((sd, i) => { const pv = [cx + sd * 45, y0], bp = [pv[0] + sd * L * Math.sin(a), y0 + L * Math.cos(a)];
          S(gg, "line", { x1: pv[0], y1: pv[1], x2: bp[0], y2: bp[1], stroke: "ink", "stroke-width": 1.4 });
          S(gg, "circle", { cx: bp[0], cy: bp[1], r: 17, fill: "soft", stroke: "ink", "stroke-width": 2 });
          chg(gg, bp, signs[i], { r: 9 }); });
        T(gg, cx, cy + 26, label, { size: 20, anchor: "middle", fill: "ok", weight: 600, opacity: sub(t, 0.5, 1) });
      };
      panel(210, [rs, rs], 8 + 2.5 * n, "同种电荷相互排斥", sub(a4, 0.25, 0.62));
      panel(374, [rs, -rs], -(3 + 0.8 * n), "异种电荷相互吸引", sub(a4, 0.62, 1));
    }
    // 第 6 步：结论
    if (a5 > 0){
      const gg = S(g, "g", { opacity: a5 });
      S(gg, "rect", { x: 40, y: 454, width: 880, height: 124, rx: 10, fill: "soft" });
      S(gg, "rect", { x: 40, y: 454, width: 6, height: 124, fill: "ok" });
      T(gg, 62, 482, "丝绸摩擦过的玻璃棒带正电，毛皮摩擦过的橡胶棒带负电。", { size: 20, halo: false });
      T(gg, 62, 510, "摩擦起电的实质是电子的转移，并没有创造电荷。", { size: 20, halo: false });
      T(gg, 62, 538, "失去电子的物体带正电，得到电子的物体带负电。", { size: 20, halo: false });
      T(gg, 62, 566, "同种电荷相互排斥，异种电荷相互吸引。", { size: 20, fill: "ok", weight: 600, halo: false });
    }
  }

  /* ---------- 验电器 ---------- */
  const B = [320, 175], BR = 28, PV = [320, 400], LEAF = 115, DIR = geo.unit([1, 0.3]), ROD_L = 200;
  const TIP = geo.sub(B, geo.mul(DIR, BR + 16));
  function buildScope(P){
    const n = P.n, leafEach = Math.max(1, Math.floor((n - 1) / 2)), onBall = n - 2 * leafEach;
    return { n, leafEach, onBall, theta: 10 + 6 * n, E: n + 2 };
  }
  const leafPt = (sd, phi, d, off = 0) => { const a = geo.rad(phi) * sd, u = [Math.sin(a), Math.cos(a)], v = [u[1] * sd, -u[0] * sd];
    return [PV[0] + u[0] * d + v[0] * off, PV[1] + u[1] * d + v[1] * off]; };
  function drawScope(g, P, s, k){
    const sc = SCENES[P.scene], b = buildScope(P), neg = sc.rodSign < 0, n = b.n;
    T(g, 24, 38, "验电器", { size: 27, fill: "main", weight: 600, halo: false });
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
    const phi = lerp(4, b.theta, ease(a4));
    // 外壳、绝缘塞、金属杆、金属球
    const sg = S(g, "g", { opacity: a0 });
    S(sg, "rect", { x: 200, y: 322, width: 240, height: 236, rx: 20, fill: "none", stroke: "ink", "stroke-width": 2.6 });
    S(sg, "line", { x1: 160, y1: 560, x2: 480, y2: 560, stroke: "ink", "stroke-width": 2 });
    S(sg, "line", { x1: B[0], y1: B[1] + BR, x2: PV[0], y2: PV[1], stroke: "ink", "stroke-width": 5, "stroke-linecap": "round" });
    S(sg, "rect", { x: 288, y: 304, width: 64, height: 34, rx: 4, fill: "aux", stroke: "ink", "stroke-width": 2 });
    S(sg, "line", { x1: B[0], y1: 304, x2: B[0], y2: 338, stroke: "ink", "stroke-width": 5 });
    S(sg, "circle", { cx: B[0], cy: B[1], r: BR, fill: "soft", stroke: "ink", "stroke-width": 2.6 });
    [-1, 1].forEach(sd => { const p1 = leafPt(sd, phi, 0, -2), p2 = leafPt(sd, phi, LEAF, -2), p3 = leafPt(sd, phi, LEAF, 8), p4 = leafPt(sd, phi, 4, 8);
      S(sg, "polygon", { points: [p1, p2, p3, p4].map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), fill: "obj", stroke: "ink", "stroke-width": 1.6, "stroke-linejoin": "round" }); });
    // 部件名称
    const lab = (txt, y, from) => { S(sg, "line", { x1: from[0], y1: from[1], x2: 472, y2: y - 6, stroke: "aux", "stroke-width": 1.4 }); T(sg, 478, y, txt, { size: 19 }); };
    lab("金属球", 178, [B[0] + BR + 2, B[1] - 3]);
    lab("金属杆", 262, [B[0] + 4, 256]);
    lab("绝缘塞", 324, [354, 318]);
    T(sg, PV[0], 546, "金属箔", { size: 19, anchor: "middle" });
    // 带电的棒：第 2 步靠过来，第 6 步移开
    const shift = -44 * (1 - ease(a1)) - 44 * ease(sub(a5, 0, 0.5));
    const tip = geo.add(TIP, geo.mul(DIR, shift)), base = geo.sub(tip, geo.mul(DIR, ROD_L));
    S(g, "line", { x1: base[0], y1: base[1], x2: tip[0], y2: tip[1], stroke: "ink", "stroke-width": 34, "stroke-linecap": "round", opacity: a0 });
    S(g, "line", { x1: base[0], y1: base[1], x2: tip[0], y2: tip[1], stroke: neg ? "obj" : "liquid", "stroke-width": 29, "stroke-linecap": "round", opacity: a0 });
    const rodMid = geo.lerp(base, tip, 0.5);
    T(g, base[0] + 10, base[1] + 90, (neg ? "带负电的" : "带正电的") + sc.rod, { size: 19, fill: neg ? "main" : "key", opacity: a0 });
    // 棒上多余的电荷：E 个，靠近棒尖的 n 个参与转移
    const rodSlot = i => geo.lerp(base, tip, 0.1 + 0.82 * i / (b.E - 1));
    // 验电器上的落点
    const slots = [];
    for (let i = 0; i < b.onBall; i++) slots.push({ p: [B[0] + (b.onBall === 1 ? 0 : i ? 12 : -12), B[1] + 2] });
    for (let j = 0; j < b.leafEach; j++) [-1, 1].forEach(sd => slots.push({ leaf: sd, d: 42 + 36 * j }));
    const slotPos = sl => sl.p || leafPt(sl.leaf, phi, sl.d, 19);
    const slotPath = (sl, from) => sl.p ? [from, B, sl.p] : [from, B, PV, slotPos(sl)];
    // 转移
    const tr = i => sub(a2, i * 0.4 / n, i * 0.4 / n + 0.6);
    for (let i = 0; i < b.E; i++){
      const mover = i >= b.E - n, mi = i - (b.E - n);   // 第 mi 个转移的电荷
      if (neg){
        if (!mover || a2 <= 0){ chg(g, rodSlot(i), -1, { opacity: a0, r: 9 }); continue; }
        const t = ease(tr(mi)), path = [rodSlot(i), tip, ...slotPath(slots[mi], tip).slice(1)];
        chg(g, along(path, t), -1);
      } else {
        // 正电荷留在棒上；接到电子的那几个与电子一起中和（淡出）
        const fade = mover && a2 > 0 ? 1 - sub(tr(mi), 0.85, 1) : 1;
        if (fade > 0) chg(g, rodSlot(i), 1, { opacity: a0 * fade, r: 9 });
        if (mover && a2 > 0){ const t = ease(tr(mi)); if (t < 1){ const path = [...slotPath(slots[mi], tip)].reverse().concat([rodSlot(i)]); chg(g, along(path, t), -1, { opacity: t < 0.08 ? t / 0.08 : 1 }); } }
      }
    }
    // 正棒情形：验电器上失去电子的地方露出正电荷
    if (!neg && a2 > 0) slots.forEach((sl, mi) => chg(g, slotPos(sl), 1, { opacity: sub(tr(mi), 0, 0.15) }));
    // 第 5 步：受力（排斥力）
    if (a4 > 0){
      const t = sub(a4, 0.55, 1);
      if (t > 0) [-1, 1].forEach(sd => { const p = leafPt(sd, phi, LEAF * 0.96, 8), a = geo.rad(phi) * sd, u = [Math.cos(a) * sd, -Math.sin(a) * sd];
        arrow(g, p[0], p[1], p[0] + u[0] * 30 * easeOut(t), p[1] + u[1] * 30 * easeOut(t), "key", 3, { head: 10 }); });
    }
    // 右栏文字
    const R = 600, cN = neg ? "main" : "key", sgn = neg ? "负" : "正";
    T(g, R, 100, `${sc.rod}已用${sc.cloth}摩擦过，带${sgn}电。`, { size: 20, opacity: a0 });
    T(g, R, 132, "验电器原来不带电，金属箔合拢。", { size: 20, opacity: a0 });
    if (a1 > 0) T(g, R, 180, `${sc.rod}接触金属球。`, { size: 20, opacity: sub(a1, 0.5, 1) });
    if (a2 > 0) T(g, R, 228, neg ? `${n} 个电子：${sc.rod} → 验电器` : `${n} 个电子：验电器 → ${sc.rod}`, { size: 21, fill: "main", weight: 600, opacity: sub(a2, 0.5, 1) });
    if (a3 > 0){ const gg = S(g, "g", { opacity: a3 });
      T(gg, R, 276, `验电器${neg ? "得到" : "失去"}电子，带上${sgn}电；`, { size: 20, fill: cN });
      T(gg, R, 306, `两片金属箔都带${sgn}电（同种电荷）。`, { size: 20, fill: cN });
      if (s === 3) slots.filter(sl => sl.leaf).forEach(sl => JY.pulse(g, slotPos(sl), k, cN, 8)); }
    if (a4 > 0){ const gg = S(g, "g", { opacity: sub(a4, 0.3, 1) });
      T(gg, R, 354, "同种电荷相互排斥，金属箔张开。", { size: 20, fill: "key", weight: 600 }); }
    if (a5 > 0){ const gg = S(g, "g", { opacity: sub(a5, 0.4, 1) });
      S(gg, "rect", { x: R - 14, y: 384, width: 340, height: 150, rx: 10, fill: "soft" });
      S(gg, "rect", { x: R - 14, y: 384, width: 6, height: 150, fill: "ok" });
      T(gg, R + 6, 416, `移开${sc.rod}，金属箔仍张开。`, { size: 20, halo: false });
      T(gg, R + 6, 452, "验电器原理：", { size: 20, fill: "ok", weight: 600, halo: false });
      T(gg, R + 6, 484, "同种电荷相互排斥。", { size: 20, fill: "ok", weight: 600, halo: false });
      T(gg, R + 6, 518, "张角越大，物体带的电荷越多。", { size: 20, halo: false }); }
  }

  return {
    id: "phys-elec-charge", subject: "物理", module: "电流和电路", title: "两种电荷与摩擦起电",
    desc: "演示摩擦起电的实质（电子转移）、两种电荷及相互作用规律，或演示带电棒接触验电器后金属箔张开。讲摩擦起电、电荷间相互作用、验电器原理时用。",
    kps: ["两种电荷", "摩擦起电的实质", "电荷间的相互作用规律", "验电器的原理", "原子结构"],
    params: [
      { key: "scene", label: "情景", values: ["glass", "rubber", "scope-neg", "scope-pos"], names: ["丝绸摩擦玻璃棒", "毛皮摩擦橡胶棒", "验电器（接触带负电的橡胶棒）", "验电器（接触带正电的玻璃棒）"] },
      { key: "n", label: "转移的电子数（示意）", min: 2, max: 6, step: 1, unit: "个" } ],
    presets: [
      { name: "丝绸摩擦玻璃棒", p: { scene: "glass", n: 3 } },
      { name: "毛皮摩擦橡胶棒", p: { scene: "rubber", n: 4 } },
      { name: "验电器（带负电的棒）", p: { scene: "scope-neg", n: 3 } },
      { name: "验电器（带正电的棒）", p: { scene: "scope-pos", n: 4 } },
      { name: "带电更多，张角更大", p: { scene: "scope-neg", n: 6 } } ],
    stepNames: ["认识物体", "摩擦或接触", "电子转移", "带电情况", "相互作用", "结论"],
    caption(P, s){
      const sc = SCENES[P.scene], n = P.n, pos = sc.rodSign > 0;
      if (sc.rub){
        const giver = pos ? sc.rod : sc.cloth, taker = pos ? sc.cloth : sc.rod;
        switch (s){
          case 0: return `原子由带正电的<b>原子核</b>和带负电的<b>电子</b>组成。平时正、负电荷一样多，${sc.rod}和${sc.cloth}都<b>不显电性</b>。`;
          case 1: return `用${sc.cloth}来回摩擦${sc.rod}。`;
          case 2: return `摩擦时，有 ${n} 个电子从${giver}转移到${taker}上。<b>摩擦起电的实质是电子的转移</b>。`;
          case 3: return `分开后，${giver}失去电子<b>带正电</b>，${taker}得到电子<b>带负电</b>，两者带等量的异种电荷。`;
          case 4: return `带电体之间有力的作用：<b>同种电荷相互排斥，异种电荷相互吸引</b>。`;
          default: return `结论：丝绸摩擦过的玻璃棒带<b>正电</b>，毛皮摩擦过的橡胶棒带<b>负电</b>；摩擦起电没有创造电荷。`;
        }
      }
      const sg = pos ? "正" : "负";
      switch (s){
        case 0: return `验电器的金属球、金属杆、金属箔连成一体，用绝缘塞固定。旁边是带${sg}电的${sc.rod}。`;
        case 1: return `让带${sg}电的${sc.rod}接触验电器的金属球。`;
        case 2: return pos ? `${sc.rod}缺少电子，验电器上有 ${n} 个电子转移到${sc.rod}上，金属箔上露出了正电荷。`
          : `${sc.rod}上多余的电子有 ${n} 个转移到验电器上，沿金属杆跑到金属箔上。`;
        case 3: return `验电器${pos ? "失去" : "得到"}电子，带上了${sg}电；两片金属箔带的都是${sg}电，是<b>同种电荷</b>。`;
        case 4: return `<b>同种电荷相互排斥</b>，两片金属箔张开一个角度。转移的电荷越多，张角越大。`;
        default: return `移开${sc.rod}，金属箔仍张开。验电器的原理：<b>同种电荷相互排斥</b>；张角越大，带电越多。`;
      }
    },
    draw(g, P, s, k){ if (SCENES[P.scene].rub) drawRub(g, P, s, k); else drawScope(g, P, s, k); }
  };
})());
