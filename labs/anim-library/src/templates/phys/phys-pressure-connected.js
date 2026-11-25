/* 连通器：两种情景。基本原理——几根粗细、形状不同的管子底部连通，水量守恒算出液面（倾斜时也按面积守恒重算）；船闸——按水位差画出完整的过闸过程 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, seg, poly, pulse } = JY;

  /* ---------- 通用：多边形裁剪、面积、液面 ---------- */
  function clipHalf(pg, f){ const out = [];
    for (let i = 0; i < pg.length; i++){ const a = pg[i], b = pg[(i + 1) % pg.length], fa = f(a), fb = f(b);
      if (fa >= 0) out.push(a);
      if ((fa >= 0) !== (fb >= 0)){ const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
    return out; }
  const areaP = p => { let s = 0; for (let i = 0; i < p.length; i++){ const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };
  const below = (pg, y) => areaP(clipHalf(pg, p => p[1] - y));             // 屏幕坐标：y 大的一侧是下方
  function levelFor(pg, A){ let lo = Math.min(...pg.map(p => p[1])), hi = Math.max(...pg.map(p => p[1]));
    for (let i = 0; i < 50; i++){ const m = (lo + hi) / 2; below(pg, m) > A ? lo = m : hi = m; } return (lo + hi) / 2; }
  /* 水平线 y 与多边形相交的各段（多边形内部的部分） */
  function surfSegs(pg, y){ const xs = [];
    for (let i = 0; i < pg.length; i++){ const a = pg[i], b = pg[(i + 1) % pg.length], da = a[1] - y + 1e-7, db = b[1] - y + 1e-7;
      if (da * db < 0) xs.push(a[0] + (b[0] - a[0]) * da / (da - db)); }
    xs.sort((u, v) => u - v); const segs = []; for (let i = 0; i + 1 < xs.length; i += 2) segs.push([xs[i], xs[i + 1]]); return segs; }
  const ptsAttr = p => p.map(q => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" ");
  function water(g, pg, y, o = {}){ const w = clipHalf(pg, p => p[1] - y); if (w.length < 3) return;
    S(g, "polygon", { points: ptsAttr(w), fill: "liquid", opacity: o.opacity });
    surfSegs(pg, y).forEach(([x0, x1]) => S(g, "line", { x1: x0, y1: y, x2: x1, y2: y, stroke: "main", "stroke-width": 2, opacity: o.opacity })); }
  /* 文字太宽就缩小字号 */
  function fitT(g, x, y, s, o, maxW){
    const t = T(g, x, y, s, o), w = t.getComputedTextLength();
    if (w > maxW){ g.removeChild(t); return T(g, x, y, s, { ...o, size: Math.max(15, (o.size || 20) * maxW / w) }); }
    return t; }
  /* 蝶阀：开度 v（0 关 1 开），阀板在管中转动 */
  function valve(g, c, v, len, o = {}){ const a = (1 - v) * Math.PI / 2, dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2;
    S(g, "line", { x1: c[0] - dx, y1: c[1] - dy, x2: c[0] + dx, y2: c[1] + dy, stroke: v > 0.5 ? "ok" : "key", "stroke-width": 4.5, "stroke-linecap": "round", opacity: o.opacity });
    S(g, "circle", { cx: c[0], cy: c[1], r: 3, fill: "ink", opacity: o.opacity }); }
  function sciT(x){ let e = Math.floor(Math.log10(x) + 1e-9), m = Math.round(x / 10 ** e * 100) / 100; if (m >= 10){ m /= 10; e++; } return num(m) + "×10^{" + e + "}"; }
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");

  /* ---------- 基本原理：连通器的形状（局部坐标，y 向下；底部横管 y∈[0,30]） ---------- */
  const Q = [[-260, 30], [-260, -240], [-215, -240], [-215, 0], [-150, 0], [-150, -220], [-132, -220], [-132, 0], [-50, 0], [20, -210], [50, -210], [-20, 0],
    [120, 0], [120, -70], [80, -190], [200, -190], [150, -70], [150, 30]];
  const OPEN = new Set([1, 5, 9, 14]);                                       // 这些边是管口（不画）
  const VX = -182, PIV = [-55, -105], CS = [300, 340];                      // 阀门位置；旋转中心及其在舞台上的位置
  const QL = clipHalf(Q, p => VX - p[0]), QR = clipHalf(Q, p => p[0] - VX);
  const YL0 = -190, YR0 = -25, A0 = below(QL, YL0) + below(QR, YR0), YF = levelFor(Q, A0), ALF = below(QL, YF);
  const toS = p => [p[0] - PIV[0] + CS[0], p[1] - PIV[1] + CS[1]];

  function basicState(P, s, k){
    let open = s === 0 ? 0 : s === 1 ? sub(k, 0, 0.2) : 1, flow = s === 0 ? 0 : s === 1 ? ease(sub(k, 0.2, 1)) : 1;
    const tilt = s < 4 ? 0 : s === 4 ? P.tilt * ease(sub(k, 0, 0.85)) : P.tilt;
    return { open, flow, tilt };
  }
  function drawBasic(g, P, s, k){
    const st = basicState(P, s, k), r = -st.tilt * Math.PI / 180, R = p => toS(JY.geo.rot(p, PIV, r));
    const Qs = Q.map(R), a0 = vis(s, k, 0), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
    // 液体
    let level = null;
    if (st.flow < 1){
      const AL = lerp(below(QL, YL0), ALF, st.flow), yl = levelFor(QL, AL), yr = levelFor(QR, A0 - AL);
      water(g, QL.map(toS), toS([0, yl])[1], { opacity: a0 }); water(g, QR.map(toS), toS([0, yr])[1], { opacity: a0 });
      if (s === 1 && st.flow > 0 && st.flow < 0.97){ const c = toS([VX, 15]); arrow(g, c[0] - 26, c[1], c[0] + 34, c[1], "main", 3, { head: 10 }); }
    } else { level = levelFor(Qs, A0); water(g, Qs, level); }
    // 容器壁（管口不画）
    let d = ""; for (let i = 0; i < Qs.length; i++){ if (OPEN.has(i)) continue; const a = Qs[i], b = Qs[(i + 1) % Qs.length]; d += `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`; }
    S(g, "path", { d, fill: "none", stroke: "ink", "stroke-width": 3.4, "stroke-linecap": "round", opacity: a0 });
    // 阀门
    const vc = R([VX, 15]), vt = R([VX, -26]), fv = a0 * (1 - 0.75 * a3 * (1 - a4));
    S(g, "line", { x1: vc[0], y1: vc[1], x2: vt[0], y2: vt[1], stroke: "ink", "stroke-width": 2.4, opacity: fv });
    const hd = JY.geo.unit(JY.geo.sub(R([VX + 10, -26]), vt));
    S(g, "line", { x1: vt[0] - hd[0] * 10, y1: vt[1] - hd[1] * 10, x2: vt[0] + hd[0] * 10, y2: vt[1] + hd[1] * 10, stroke: "ink", "stroke-width": 3.4, "stroke-linecap": "round", opacity: fv });
    const vg = S(g, "g", { transform: `rotate(${(-st.tilt).toFixed(2)} ${vc[0].toFixed(1)} ${vc[1].toFixed(1)})` }); valve(vg, vc, st.open, 24, { opacity: fv });
    const lab = R([VX, -46]); T(g, lab[0], lab[1], "阀门", { size: 17, anchor: "middle", fill: "aux", opacity: a0 * (1 - a3) });
    // 液面相平：一条水平虚线 + 在两管之间的空隙里写字
    if (a2 > 0 && level != null){
      const xs = Qs.map(p => p[0]), x0 = Math.min(...xs) - 14, x1 = Math.max(...xs) + 14, o = sub(a2, 0, 0.6);
      seg(g, [x0, level], [lerp(x0, x1, ease(o)), level], { color: "ok", width: 2, dash: "8 6" });
      const sg = surfSegs(Qs, level); let best = null;
      for (let i = 0; i + 1 < sg.length; i++){ const w = sg[i + 1][0] - sg[i][1]; if (!best || w > best.w) best = { w, x: (sg[i][1] + sg[i + 1][0]) / 2 }; }
      if (best && best.w > 80) T(g, best.x, level - 10, "液面相平", { size: 18, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a2, 0.5, 1) });
      if (s === 2) sg.forEach(([u, v]) => pulse(g, [(u + v) / 2, level], sub(a2, 0.4, 1), "ok", 6));
    }
    // 液片分析（只在没倾斜时画）
    const oa = a3 * (1 - a4);
    if (oa > 0 && level != null){
      const sl = toS([VX, 15]), o = sub(a3, 0, 0.5) * (1 - a4), o2 = sub(a3, 0.4, 0.9) * (1 - a4);
      S(g, "rect", { x: sl[0] - 3.5, y: sl[1] - 13, width: 7, height: 26, fill: "keyS", stroke: "key", "stroke-width": 2, opacity: o });
      arrow(g, sl[0] - 46, sl[1], sl[0] - 6, sl[1], "main", 3, { head: 10, opacity: o });
      arrow(g, sl[0] + 46, sl[1], sl[0] + 6, sl[1], "main", 3, { head: 10, opacity: o });
      T(g, sl[0] - 26, sl[1] + 42, "`p`_{左}", { size: 19, anchor: "middle", fill: "main", opacity: o });
      T(g, sl[0] + 26, sl[1] + 42, "`p`_{右}", { size: 19, anchor: "middle", fill: "main", opacity: o });
      const dim = (x, lx, anchor, txt) => { const b = toS([x, 15]);
        seg(g, [b[0], b[1]], [b[0], level], { color: "key", width: 1.8, dash: "4 4", opacity: o2 });
        arrow(g, b[0], (b[1] + level) / 2, b[0], level, "key", 2, { head: 9, opacity: o2 }); arrow(g, b[0], (b[1] + level) / 2, b[0], b[1], "key", 2, { head: 9, opacity: o2 });
        T(g, toS([lx, 0])[0], (b[1] + level) / 2 + 7, txt, { size: 19, anchor, fill: "key", weight: 600, opacity: o2 }); };
      dim(-237, -270, "end", "`h`_{左}"); dim(-141, -122, "start", "`h`_{右}");
    }
    // 右栏
    const X0 = 600, X1 = 936, W = X1 - X0;
    const dg = S(g, "g", { opacity: a0 }); S(dg, "rect", { x: X0 - 6, y: 62, width: W + 12, height: 48, rx: 8, fill: "soft" });
    fitT(dg, X0 + 8, 94, "上端开口、下端连通的容器叫连通器", { size: 20, halo: false }, W - 16);
    if (a3 > 0){
      const L = ["开阀门前 `h`_{左} > `h`_{右}，液体向右流", "液片受力：`p`_{左} = `ρgh`_{左}，`p`_{右} = `ρgh`_{右}", "液片静止：`p`_{左} = `p`_{右}，故 `h`_{左} = `h`_{右}"];
      L.forEach((l, i) => fitT(g, X0, 150 + i * 34, l, { size: 19, fill: i === 2 ? "key" : "ink", weight: i === 2 ? 600 : 400, opacity: sub(a3, 0.2 + i * 0.25, 0.45 + i * 0.25), halo: false }, W));
    }
    if (a4 > 0) fitT(g, X0, 256, "倾斜 " + num(P.tilt) + "°：液面仍然相平", { size: 18, fill: "ok", weight: 600, opacity: sub(a4, 0.7, 1), halo: false }, W);
    if (a5 > 0) drawApps(g, sub(a5, 0, 0.7));
    if (a6 > 0){
      const cg = S(g, "g", { opacity: a6 }); S(cg, "rect", { x: X0 - 6, y: 474, width: W + 12, height: 108, rx: 10, fill: "soft" }); S(cg, "rect", { x: X0 - 6, y: 474, width: 6, height: 108, fill: "ok" });
      ["连通器里装同种液体，液体不流动时，", "各容器中的液面总保持相平。"].forEach((l, i) => fitT(cg, X0 + 14, 516 + i * 36, l, { size: 21, fill: i ? "ok" : "ink", weight: 600, halo: false }, W - 20));
    }
  }
  function drawApps(g, o){
    const gg = S(g, "g", { opacity: o });
    // 茶壶：壶身和壶嘴构成连通器，壶嘴口与壶口差不多高
    const cx = 688, cy = 390, rx = 46, ry = 40, E = t => { const r = t * Math.PI / 180; return [cx + rx * Math.cos(r), Math.min(cy + ry * Math.sin(r), cy + ry * 0.94)]; };
    const arcPts = (t0, t1) => { const p = []; for (let t = t0; t <= t1 + 1e-9; t += (t1 - t0) / 24) p.push(E(t)); return p; };
    const body = arcPts(-60, 240), tip1 = [cx + rx + 30, cy - ry * 0.9], tip2 = [cx + rx + 38, cy - ry * 0.9 + 6], spout = [E(4), tip1, tip2, E(28)], L1 = 374;
    water(gg, body, L1); water(gg, spout, L1);
    poly(gg, arcPts(-60, 4), { close: false, width: 2.6 }); poly(gg, arcPts(28, 240), { close: false, width: 2.6 });
    poly(gg, [E(4), tip1], { close: false, width: 2.6 }); poly(gg, [E(28), tip2], { close: false, width: 2.6 });
    const l0 = E(240), l1 = E(-60);
    S(gg, "path", { d: `M${l0[0].toFixed(1)} ${l0[1].toFixed(1)} Q${cx} ${(l0[1] - 26).toFixed(1)} ${l1[0].toFixed(1)} ${l1[1].toFixed(1)}`, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
    S(gg, "circle", { cx, cy: l0[1] - 15, r: 4, fill: "ink" });
    const h0 = E(160), h1 = E(205);
    S(gg, "path", { d: `M${h0[0].toFixed(1)} ${h0[1].toFixed(1)} C${h0[0] - 28} ${h0[1] - 4} ${h1[0] - 28} ${h1[1] + 4} ${h1[0].toFixed(1)} ${h1[1].toFixed(1)}`, fill: "none", stroke: "ink", "stroke-width": 3 });
    seg(gg, [cx - rx - 8, L1], [tip2[0] + 6, L1], { color: "ok", width: 1.6, dash: "5 4" });
    T(gg, cx + 6, 458, "茶壶", { size: 17, anchor: "middle", halo: false });
    // 锅炉水位计：玻璃管上下两端都与锅炉相通
    const L2 = 384, BX0 = 856, BX1 = 926;
    S(gg, "rect", { x: BX0, y: L2, width: BX1 - BX0, height: 430 - L2, fill: "liquid" });
    S(gg, "rect", { x: 822, y: L2, width: 12, height: 418 - L2, fill: "liquid" }); S(gg, "rect", { x: 834, y: 408, width: 22, height: 10, fill: "liquid" });
    [[BX0, BX1], [822, 834]].forEach(([x0, x1]) => S(gg, "line", { x1: x0, y1: L2, x2: x1, y2: L2, stroke: "main", "stroke-width": 2 }));
    S(gg, "rect", { x: BX0, y: 330, width: BX1 - BX0, height: 100, rx: 10, fill: "none", stroke: "ink", "stroke-width": 2.6 });
    S(gg, "rect", { x: 820, y: 336, width: 16, height: 84, rx: 6, fill: "none", stroke: "ink", "stroke-width": 2 });
    [[340, 350], [408, 418]].forEach(([y0, y1]) => { S(gg, "line", { x1: 836, y1: y0, x2: BX0, y2: y0, stroke: "ink", "stroke-width": 2 }); S(gg, "line", { x1: 836, y1: y1, x2: BX0, y2: y1, stroke: "ink", "stroke-width": 2 }); });
    seg(gg, [812, L2], [BX1 + 8, L2], { color: "ok", width: 1.6, dash: "5 4" });
    T(gg, 874, 458, "锅炉水位计", { size: 17, anchor: "middle", halo: false });
  }

  /* ---------- 船闸 ---------- */
  const BED = 520, YDN = 450, GT = 180, GA = 300, GB = 616, GW = 36, CUL = 494, CH = 11, SHIPX = [160, 476, 796];
  function lockState(P, s, k){
    const yUp = YDN - P.dH * 10;
    const st = { yUp, vA: 0, gA: 0, vB: 0, gB: 0, yCh: YDN, sx: SHIPX[0], sy: yUp, flowA: false, flowB: false };
    if (s === 1){ st.vA = sub(k, 0, 0.2); st.yCh = lerp(YDN, yUp, ease(sub(k, 0.2, 1))); st.flowA = k > 0.2 && k < 0.97; }
    if (s === 2){ st.yCh = yUp; st.gA = sub(k, 0, 0.18) - sub(k, 0.76, 0.88); st.vA = 1 - sub(k, 0.86, 0.98); st.sx = lerp(SHIPX[0], SHIPX[1], ease(sub(k, 0.18, 0.74))); }
    if (s === 3){ st.yCh = yUp; st.sx = SHIPX[1]; }
    if (s === 4){ st.vB = sub(k, 0, 0.15); st.yCh = lerp(yUp, YDN, ease(sub(k, 0.15, 1))); st.sx = SHIPX[1]; st.sy = st.yCh; st.flowB = k > 0.15 && k < 0.97; }
    if (s >= 5){ st.vB = 1; st.gB = s === 5 ? sub(k, 0, 0.3) : 1; st.sx = s === 5 ? lerp(SHIPX[1], SHIPX[2], ease(sub(k, 0.35, 1))) : SHIPX[2]; st.sy = YDN; }
    return st;
  }
  function ship(g, x, y){
    poly(g, [[x - 60, y - 14], [x + 60, y - 14], [x + 48, y + 16], [x - 48, y + 16]], { fill: "obj", width: 2.4 });
    poly(g, [[x - 34, y - 14], [x - 34, y - 38], [x + 12, y - 38], [x + 12, y - 14]], { fill: "soft", width: 2.2 });
    poly(g, [[x - 26, y - 38], [x - 26, y - 50], [x - 16, y - 50], [x - 16, y - 38]], { fill: "aux", width: 2 });
  }
  /* 闸门（底部有输水孔和阀门）。open：闸门打开的程度，v：阀门开度 */
  function gate(g, x, open, v, yL, yR){
    const lv = Math.max(yL, yR);
    if (open > 0) S(g, "rect", { x, y: lv, width: GW, height: BED - lv, fill: "liquid", opacity: open });
    const c = S(g, "g", { opacity: 1 - open });
    S(c, "rect", { x, y: GT, width: GW, height: CUL - CH - GT, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
    S(c, "rect", { x, y: CUL + CH, width: GW, height: BED - CUL - CH, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
    S(c, "rect", { x: x + 1.2, y: CUL - CH + 1.2, width: GW - 2.4, height: 2 * CH - 2.4, fill: "liquid" });
    valve(c, [x + GW / 2, CUL], v, 2 * CH - 2);
    if (open > 0) S(g, "rect", { x, y: GT, width: GW, height: BED - GT, fill: "none", stroke: "aux", "stroke-width": 2, "stroke-dasharray": "6 5", opacity: open });
  }
  function drawLock(g, P, s, k){
    const st = lockState(P, s, k), a0 = vis(s, k, 0), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a6 = vis(s, k, 6);
    // 水
    S(g, "rect", { x: 20, y: st.yUp, width: GA - 20, height: BED - st.yUp, fill: "liquid" });
    S(g, "rect", { x: GA + GW, y: st.yCh, width: GB - GA - GW, height: BED - st.yCh, fill: "liquid" });
    S(g, "rect", { x: GB + GW, y: YDN, width: 940 - GB - GW, height: BED - YDN, fill: "liquid" });
    [[20, GA, st.yUp], [GA + GW, GB, st.yCh], [GB + GW, 940, YDN]].forEach(([x0, x1, y]) => S(g, "line", { x1: x0, y1: y, x2: x1, y2: y, stroke: "main", "stroke-width": 2 }));
    if (st.flowA) arrow(g, GA - 24, CUL, GA + GW + 30, CUL, "main", 3, { head: 10 });
    if (st.flowB) arrow(g, GB - 24, CUL, GB + GW + 30, CUL, "main", 3, { head: 10 });
    gate(g, GA, st.gA, st.vA, st.yUp, st.yCh);
    gate(g, GB, st.gB, st.vB, st.yCh, YDN);
    // 河床
    S(g, "rect", { x: 20, y: BED, width: 920, height: 64, fill: "soft" });
    S(g, "line", { x1: 20, y1: BED, x2: 940, y2: BED, stroke: "ink", "stroke-width": 2.6 });
    // 上下游水位差
    seg(g, [GB + GW + 6, st.yUp], [918, st.yUp], { color: "aux", width: 1.6, dash: "6 5", opacity: a0 });
    arrow(g, 908, (st.yUp + YDN) / 2, 908, st.yUp, "aux", 2, { head: 9, opacity: a0 }); arrow(g, 908, (st.yUp + YDN) / 2, 908, YDN, "aux", 2, { head: 9, opacity: a0 });
    T(g, 898, (st.yUp + YDN) / 2 + 7, num(P.dH) + " m", { size: 18, anchor: "end", fill: "aux", opacity: a0 });
    ship(g, st.sx, st.sy);
    // 标签（河床上）
    const lab = (x, y, t, col) => T(g, x, y, t, { size: 17, anchor: "middle", fill: col || "ink", halo: false, opacity: a0 });
    lab(160, 546, "上游"); lab(476, 546, "闸室"); lab(796, 546, "下游");
    const sc = v => v > 0.5 ? ["开", "ok"] : ["关", "key"];
    [[GA, "A", st.gA, st.vA], [GB, "B", st.gB, st.vB]].forEach(([x, n, gO, vO]) => {
      const a = sc(gO), b = sc(vO); lab(x + GW / 2, 546, "闸门" + n + "：" + a[0], a[1]); lab(x + GW / 2, 573, "阀门" + n + "：" + b[0], b[1]); });
    // 第 3 步：上游与闸室液面相平
    const eq = s === 2 ? sub(k, 0, 0.15) : s === 4 ? sub(k, 0.85, 1) : 0;
    if (eq > 0){
      const y = s === 2 ? st.yUp : YDN, x0 = s === 2 ? 20 : GA + GW, x1 = s === 2 ? GB : 940;
      seg(g, [x0, y], [x1, y], { color: "ok", width: 2.2, dash: "8 6", opacity: eq });
      T(g, s === 2 ? 236 : 576, y - 10, "液面相平", { size: 18, anchor: "middle", fill: "ok", weight: 600, opacity: s === 2 ? sub(k, 0.6, 0.8) : eq });
    }
    // 第 4 步：阀门 B 处的液片，两侧压强按水深画
    const oa = a3 * (1 - a4);
    if (oa > 0){
      const o = sub(a3, 0, 0.5) * (1 - a4), o2 = sub(a3, 0.4, 0.9) * (1 - a4), c = [GB + GW / 2, CUL];
      const hl = CUL - st.yCh, hr = CUL - YDN, Lm = 64, ll = Lm, lr = Lm * hr / hl;
      S(g, "rect", { x: c[0] - 3, y: c[1] - CH + 2, width: 6, height: 2 * CH - 4, fill: "keyS", stroke: "key", "stroke-width": 2, opacity: o });
      arrow(g, c[0] - 6 - ll, c[1], c[0] - 5, c[1], "key", 3.4, { head: 11, opacity: o }); arrow(g, c[0] + 6 + lr, c[1], c[0] + 5, c[1], "key", 3.4, { head: 11, opacity: o });
      T(g, c[0] - 6 - ll / 2, c[1] - 20, "`p`_{左}", { size: 18, anchor: "middle", fill: "key", opacity: o }); T(g, c[0] + 6 + Math.max(lr, 30) / 2 + 8, c[1] - 20, "`p`_{右}", { size: 18, anchor: "middle", fill: "key", opacity: o });
      [[GB - 70, "end", -10, st.yCh, "`h`_{左}"], [GB + GW + 92, "start", 10, YDN, "`h`_{右}"]].forEach(([x, an, dx, y, t]) => {
        arrow(g, x, (CUL + y) / 2, x, y, "key", 2, { head: 9, opacity: o2 }); arrow(g, x, (CUL + y) / 2, x, CUL, "key", 2, { head: 9, opacity: o2 });
        seg(g, [x - 8, CUL], [c[0], CUL], { color: "key", width: 1.4, dash: "3 4", opacity: o2 * 0 });
        T(g, x + dx, (CUL + y) / 2 + 7, t, { size: 19, anchor: an, fill: "key", weight: 600, opacity: o2 }); });
    }
    // 上方信息条：第 4 步分析，第 7 步结论
    if (a3 > 0){
      const ob = a6 > 0 ? a6 : a3 * (1 - a4) + a4, gg = S(g, "g", { opacity: ob });
      S(gg, "rect", { x: 24, y: 56, width: 912, height: 86, rx: 10, fill: "soft" });
      S(gg, "rect", { x: 24, y: 56, width: 6, height: 86, fill: a6 > 0 ? "ok" : "key" });
    }
    if (a3 > 0 && a6 < 1){
      const o = 1 - a6;
      fitT(g, 44, 90, "阀门B两侧：`h`_{左} > `h`_{右}，`p`_{左} − `p`_{右} = `ρg`Δ`h` = 1.0×10^{3} kg/m^{3} × 10 N/kg × " + num(P.dH) + " m = " + sciT(P.dH * 1e4) + " Pa", { size: 19, opacity: sub(a3, 0.2, 0.6) * o, halo: false }, 876);
      fitT(g, 44, 126, "打开阀门B，闸室的水就被压向下游，直到两侧液面相平、压强相等", { size: 19, fill: "key", weight: 600, opacity: sub(a3, 0.6, 1) * o, halo: false }, 876);
    }
    if (a6 > 0){
      fitT(g, 44, 90, "顺序：开阀门A → 开闸门A，船进闸室 → 关闸门A、阀门A → 开阀门B → 开闸门B，船出闸室", { size: 19, opacity: sub(a6, 0.3, 0.7), halo: false }, 876);
      fitT(g, 44, 126, "船闸利用了连通器原理：闸室每次只与一侧水道连通，水面相平后才打开闸门", { size: 19, fill: "ok", weight: 600, opacity: sub(a6, 0.6, 1), halo: false }, 876);
    }
  }

  return {
    id: "phys-pressure-connected", subject: "物理", module: "压强", title: "连通器",
    desc: "连通器原理与船闸。基本原理：几根粗细形状不同、底部连通的管子，打开阀门后液体流动到液面相平，用底部液片说明原因，倾斜后仍相平，并举茶壶、锅炉水位计；船闸：按上下游水位差演示阀门、闸门的开闭顺序和水位变化。",
    kps: ["连通器的特点（装同种液体、液体不流动时液面相平）", "用液片受力分析连通器原理", "连通器的应用：茶壶、锅炉水位计", "船闸的工作过程"],
    params: [
      { key: "scene", label: "情景", values: ["basic", "lock"], names: ["基本原理", "船闸"] },
      { key: "tilt", label: "倾斜角度（基本原理用）", min: 10, max: 30, step: 5, unit: "°", optional: true },
      { key: "dH", label: "上下游水位差（船闸用）", min: 4, max: 24, step: 2, unit: "m", optional: true } ],
    presets: [
      { name: "连通器原理", p: { scene: "basic", tilt: 20 } },
      { name: "倾斜得多一些", p: { scene: "basic", tilt: 30 } },
      { name: "船闸（水位差 12 m）", p: { scene: "lock", dH: 12 } },
      { name: "船闸（水位差大）", p: { scene: "lock", dH: 24 } },
      { name: "船闸（水位差小）", p: { scene: "lock", dH: 4 } } ],
    stepNames: ["认识装置", "打开阀门", "液面相平", "液片分析", "改变情形", "实际应用", "结论"],
    caption(P0, s){
      const P = { tilt: 20, dH: 12, ...P0 };
      if (P.scene === "lock"){
        const dp = html(sciT(P.dH * 1e4));
        switch (s){
          case 0: return `船闸：上游、闸室、下游之间有闸门和阀门。上游水位比下游高 ${num(P.dH)} m，船要从上游驶向下游。`;
          case 1: return `其他闸门、阀门都关着，打开<b>阀门 A</b>：上游和闸室构成连通器，水流进闸室，闸室水面上升。`;
          case 2: return `闸室水面与上游<b>相平</b>后，打开闸门 A，船驶入闸室，再关闭闸门 A 和阀门 A。`;
          case 3: return `阀门 B 两侧：闸室水深、下游水浅，压强差 <i>ρg</i>Δ<i>h</i> = ${dp} Pa。打开阀门 B，水就会流向下游。`;
          case 4: return `打开<b>阀门 B</b>：闸室和下游构成连通器，闸室的水流向下游，直到与下游水面<b>相平</b>，船随水面下降。`;
          case 5: return `打开<b>闸门 B</b>，船驶出闸室进入下游。船闸就是连通器的实际应用。`;
          default: return `<b>船闸利用了连通器原理</b>。顺序：阀门 A → 闸门 A → 关闭 A → 阀门 B → 闸门 B。`;
        }
      }
      switch (s){
        case 0: return `上端开口、下端连通的容器叫<b>连通器</b>。底部阀门关着，左管液面高，其余各管液面低。`;
        case 1: return `打开阀门，左管的液体经底部流向右边：左管液面下降，其余各管液面上升。`;
        case 2: return `液体不再流动时，各管液面<b>相平</b>，与管子的粗细、形状无关。`;
        case 3: return `在阀门处取一个液片：<i>p</i><sub>左</sub> = <i>ρgh</i><sub>左</sub>，<i>p</i><sub>右</sub> = <i>ρgh</i><sub>右</sub>。液片静止，压强相等，所以 <i>h</i><sub>左</sub> = <i>h</i><sub>右</sub>。`;
        case 4: return `把连通器倾斜 ${num(P.tilt)}°，液体流动后再次静止，各管液面<b>仍然相平</b>。`;
        case 5: return `茶壶的壶嘴和壶身、锅炉和外面的水位计都构成连通器，里面的水面总是相平的。`;
        default: return `结论：<b>连通器里装同种液体，液体不流动时，各容器中的液面总保持相平</b>。`;
      }
    },
    draw(g, P0, s, k){
      const P = { tilt: 20, dH: 12, ...P0 };
      if (P.scene === "lock") drawLock(g, P, s, k); else drawBasic(g, P, s, k);
      T(g, 24, 38, P.scene === "lock" ? "连通器的应用：船闸" : "连通器", { size: 27, fill: "main", weight: 600, halo: false });
    }
  };
})());
