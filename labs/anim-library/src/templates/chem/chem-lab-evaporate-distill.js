/* 蒸发与蒸馏：两种操作共用步骤名。蒸发：倒液 → 铁圈上直接加热 → 搅拌 → 较多固体时停火、余热蒸干 → 坩埚钳取下；
 * 蒸馏：沸石 → 温度计位置 → 冷凝水下进上出 → 收集蒸馏水 → 先停火再停水 */
JY.register((() => {
  const { S, T, ease, clamp, lerp, vis, sub, geo, seg, poly, pulse, arrow } = JY;
  const FLAME = [["#F3A43B", 1, 1], ["#F9D86A", 0.62, 0.62], ["#A8D2F0", 0.3, 0.38]];
  const NAME = { saltwater: "食盐水", seawater: "海水", tapwater: "自来水" };

  /* ---------- 公共小件 ---------- */
  function clipHalf(pts, f){ const out = [];
    for (let i = 0; i < pts.length; i++){ const p = pts[i], q = pts[(i + 1) % pts.length], fp = f(p), fq = f(q);
      if (fp >= 0) out.push(p); if ((fp >= 0) !== (fq >= 0)){ const t = fp / (fp - fq); out.push(geo.lerp(p, q, t)); } }
    return out; }
  const areaOf = pts => pts.length < 3 ? 0 : geo.area(pts);
  function levelOf(pts, frac){ const ys = pts.map(p => p[1]), tot = areaOf(pts); let lo = Math.min(...ys), hi = Math.max(...ys);
    for (let i = 0; i < 36; i++){ const m = (lo + hi) / 2; areaOf(clipHalf(pts, p => p[1] - m)) > frac * tot ? lo = m : hi = m; } return (lo + hi) / 2; }
  const hw = (t, w) => t < 0 || t > 1 ? 0 : w / 2 * Math.sin(Math.PI * (0.12 + 0.88 * Math.pow(t, 0.6)));
  function drawFlame(g, cx, base, H, W, sc){
    if (sc <= 0.02) return;
    FLAME.forEach(([c, kh, kw]) => { const h = H * kh * sc, w = W * kw * Math.sqrt(sc), L = [], R = [];
      for (let i = 0; i <= 20; i++){ const t = i / 20, x = hw(t, w); L.push([cx - x, base - h * t]); R.unshift([cx + x, base - h * t]); }
      poly(g, [...L, ...R], { fill: c, stroke: "ink", width: 1.2 }); });
  }
  function drawLamp(g, L, TB){   // 酒精灯：L 中心，TB 灯底；灯芯顶端在 TB - 119
    const body = `M${L - 80} ${TB} L${L + 80} ${TB} C${L + 94} ${TB - 42} ${L + 62} ${TB - 80} ${L + 24} ${TB - 84} L${L + 24} ${TB - 98} L${L - 24} ${TB - 98} L${L - 24} ${TB - 84} C${L - 62} ${TB - 80} ${L - 94} ${TB - 42} ${L - 80} ${TB} Z`;
    S(g, "path", { d: body, fill: "soft" });
    const id = JY.uid("lamp"), cp = S(S(g, "defs", {}), "clipPath", { id }); S(cp, "path", { d: body });
    S(g, "rect", { x: L - 100, y: TB - 58, width: 200, height: 60, fill: "liquid", "clip-path": `url(#${id})` });
    S(g, "line", { x1: L, y1: TB - 107, x2: L + 3, y2: TB - 8, stroke: "aux", "stroke-width": 3 });
    S(g, "path", { d: body, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    S(g, "rect", { x: L - 9, y: TB - 110, width: 18, height: 12, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
    S(g, "rect", { x: L - 4, y: TB - 119, width: 8, height: 10, fill: "aux", stroke: "ink", "stroke-width": 1.2 });
  }
  function drawCap(g, x, yb){ S(g, "path", { d: `M${x - 30} ${yb} L${x - 27} ${yb - 30} Q${x - 24} ${yb - 50} ${x} ${yb - 50} Q${x + 24} ${yb - 50} ${x + 27} ${yb - 30} L${x + 30} ${yb} Z`, fill: "shade", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" }); }
  function wrapT(g, x, y, str, maxW, o){
    const toks = String(str).match(/[A-Za-z0-9./°℃]+|./g) || [], lines = []; let cur = "";
    const meas = s => { const t = T(g, -999, -999, s, { size: o.size, halo: false }); let w = 0; try { w = t.getComputedTextLength(); } catch (e){} t.remove(); return w || s.length * o.size; };
    toks.forEach(tk => { const nx = cur + tk; if (cur && meas(nx) > maxW && !/^[，。；、：）]$/.test(tk)){ lines.push(cur); cur = tk; } else cur = nx; });
    if (cur) lines.push(cur);
    lines.forEach((l, i) => T(g, x, y + i * o.lh, l, { size: o.size, fill: o.fill, weight: o.weight, halo: false }));
    return lines.length; }
  function notesBox(g, B, items, s, a){   // items[i] 在第 i+1 步出现；最后一条是结论
    S(g, "rect", { x: B.x, y: B.y, width: B.w, height: B.h, rx: 10, fill: "soft" });
    T(g, B.x + 18, B.y + 34, "操作要点", { size: 21, weight: 600, halo: false });
    let cy = B.y + 68;
    items.forEach((t, i) => { const st = i + 1, op = a[st]; if (op <= 0) return;
      const last = i === items.length - 1, cur = st === s, gg = S(g, "g", { opacity: op });
      if (!last){ S(gg, "circle", { cx: B.x + 27, cy: cy - 6, r: 10.5, fill: cur ? "key" : "aux" });
        T(gg, B.x + 27, cy, String(st), { size: 15, anchor: "middle", fill: "bg", weight: 600, halo: false }); }
      const n = wrapT(gg, last ? B.x + 18 : B.x + 45, cy, t, B.w - (last ? 34 : 60), { size: 17, lh: 23, fill: last ? "main" : cur ? "key" : "ink", weight: last || cur ? 600 : 400 });
      cy += n * 23 + 10; });
  }
  function capPath(g, off, on, t){   // 灯帽：先竖直提起到灯芯高度，再平移盖上
    const yUp = on[1] - 32, p = t < 0.45 ? [off[0], lerp(off[1], yUp, t / 0.45)] : t < 0.85 ? [lerp(off[0], on[0], (t - 0.45) / 0.4), yUp] : [on[0], lerp(yUp, on[1], (t - 0.85) / 0.15)];
    drawCap(g, p[0], p[1]); }
  function rnd(j){ const v = Math.sin(j * 12.9898) * 43758.5453; return v - Math.floor(v); }

  /* ---------- 蒸发 ---------- */
  const E = { LX: 300, TB: 548, DX: 300, RIMY: 300, DW: 95, DD: 60, ROD: 80, GAUZE: [445, 595] };
  function dishPts(c){ const pts = []; for (let i = 0; i <= 30; i++){ const t = -1 + 2 * i / 30; pts.push([c[0] + E.DW * t, c[1] + E.DD * Math.pow(1 - t * t, 0.5)]); } return pts; }
  function drawEvap(g, P, s, k, a){
    const sol = P.liquid;
    S(g, "line", { x1: 40, y1: 560, x2: 612, y2: 560, stroke: "ink", "stroke-width": 2 });
    S(g, "rect", { x: 56, y: 548, width: 350, height: 12, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2 });
    S(g, "line", { x1: E.ROD, y1: 548, x2: E.ROD, y2: 110, stroke: "ink", "stroke-width": 5, "stroke-linecap": "round" });
    const ringY = 314, ringR = 93;
    S(g, "line", { x1: E.ROD, y1: ringY, x2: E.DX - ringR, y2: ringY, stroke: "ink", "stroke-width": 4 });
    S(g, "rect", { x: E.ROD - 8, y: ringY - 8, width: 16, height: 16, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
    // 陶土网（最后一步用）
    const gz = a[5];
    if (gz > 0) S(g, "rect", { x: E.GAUZE[0], y: 552, width: E.GAUZE[1] - E.GAUZE[0], height: 6, fill: "shade", stroke: "ink", "stroke-width": 1.6, opacity: sub(gz, 0, 0.2) });
    // 酒精灯与火焰：第 3 步点燃，第 5 步盖灭
    drawLamp(g, E.LX, E.TB);
    const lit = s < 2 ? 0 : s === 2 ? ease(sub(k, 0, 0.35)) : s === 4 ? 1 - sub(k, 0.32, 0.45) : s > 4 ? 0 : 1;
    drawFlame(g, E.LX, E.TB - 119, 92, 64, lit);
    const capT = s < 4 ? 0 : s === 4 ? ease(sub(k, 0.15, 0.42)) : 1, capOff = [E.LX + 135, 548], capOn = [E.LX, E.TB - 76];
    // 蒸发皿：第 6 步被坩埚钳夹走
    const mvT = s < 5 ? 0 : s === 5 ? ease(sub(k, 0.2, 0.85)) : 1;
    const c0 = [E.DX, E.RIMY], c1 = [(E.GAUZE[0] + E.GAUZE[1]) / 2, 552 - E.DD];
    const C = [lerp(c0[0], c1[0], mvT), lerp(c0[1], c1[1], mvT) - 110 * Math.sin(Math.PI * mvT)];
    // 铁圈后半
    S(g, "path", { d: `M${E.DX - ringR} ${ringY} A${ringR} 7 0 0 1 ${E.DX + ringR} ${ringY}`, fill: "none", stroke: "ink", "stroke-width": 3 });
    const dp = dishPts(C), inner = dishPts([C[0], C[1] + 2]).map(p => [C[0] + (p[0] - C[0]) * 0.97, p[1]]);
    const frac = s < 1 ? 0 : s === 1 ? 0.5 * ease(sub(k, 0.1, 0.7)) : s === 2 ? 0.5 : s === 3 ? lerp(0.5, 0.36, ease(k)) : s === 4 ? (k < 0.4 ? lerp(0.36, 0.1, ease(k / 0.4)) : lerp(0.1, 0, ease(sub(k, 0.45, 1)))) : 0;
    poly(g, dp, { fill: "bg", stroke: "none" });
    if (frac > 0.002){ const lv = levelOf(inner, frac); poly(g, clipHalf(inner, p => p[1] - lv), { fill: "liquid", stroke: "none" }); }
    // 晶体
    const cr = s < 4 ? 0 : s === 4 ? sub(k, 0.05, 0.7) : 1;
    if (cr > 0){ const n = Math.round(22 * cr);
      for (let i = 0; i < n; i++){ const t = -0.78 + 1.56 * rnd(i + 3), y = C[1] + E.DD * Math.pow(1 - t * t, 0.5) - 5 - 9 * rnd(i + 40);
        S(g, "rect", { x: C[0] + E.DW * t - 3.5, y: y - 3.5, width: 7, height: 7, fill: "aH", stroke: "ink", "stroke-width": 1.1, transform: `rotate(${30 * rnd(i + 9)} ${C[0] + E.DW * t} ${y})` }); } }
    poly(g, dp, { fill: "none", stroke: "ink", width: 2.6, close: false });
    S(g, "line", { x1: dp[0][0] - 6, y1: dp[0][1] - 3, x2: dp[0][0], y2: dp[0][1], stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
    // 铁圈前半
    S(g, "path", { d: `M${E.DX - ringR} ${ringY} A${ringR} 7 0 0 0 ${E.DX + ringR} ${ringY}`, fill: "none", stroke: "ink", "stroke-width": 3 });
    capPath(g, capOff, capOn, capT);
    // 水蒸气
    const steam = s === 3 ? 1 : s === 4 ? 1 - sub(k, 0.75, 1) : s === 2 ? sub(k, 0.5, 1) : 0;
    if (steam > 0) for (let i = 0; i < 4; i++){ const x = C[0] - 54 + i * 36, ph = ((s === 3 || s === 4 ? k : 0) * 2 + i * 0.27) % 1, y0 = C[1] - 8 - ph * 26;
      S(g, "path", { d: `M${x} ${y0} q-7 -10 0 -20 q7 -10 0 -20`, fill: "none", stroke: "aux", "stroke-width": 2, opacity: steam * (1 - ph * 0.6) }); }
    // 玻璃棒：第 4、5 步搅拌
    const rodOp = s === 3 ? sub(k, 0, 0.15) : s === 4 ? 1 : s === 5 ? 1 - sub(k, 0, 0.15) : 0;
    if (rodOp > 0){ const sw = s === 3 || s === 4 ? 26 * Math.sin(k * Math.PI * 6) : 0, tip = [C[0] + 10 + sw, C[1] + 40], top = [C[0] + 70 + sw * 0.3, C[1] - 140];
      const gg = S(g, "g", { opacity: rodOp });
      S(gg, "line", { x1: top[0], y1: top[1], x2: tip[0], y2: tip[1], stroke: "ink", "stroke-width": 7, "stroke-linecap": "round" });
      S(gg, "line", { x1: top[0], y1: top[1], x2: tip[0], y2: tip[1], stroke: "bg", "stroke-width": 3.4, "stroke-linecap": "round" });
      if (s === 3) T(g, top[0] + 14, top[1] + 10, "不断搅拌", { size: 18, fill: "key", weight: 600, opacity: sub(k, 0.3, 0.6) }); }
    // 坩埚钳
    const tg = s < 5 ? 0 : s === 5 ? sub(k, 0, 0.2) : 1;
    if (tg > 0){ const grip = [C[0] + E.DW - 2, C[1] + 4], hd = [grip[0] - 34, grip[1] - 170], gg = S(g, "g", { opacity: tg });
      [-1, 1].forEach(d => S(gg, "path", { d: `M${grip[0] + 5 * d} ${grip[1] + 10} Q${grip[0] + 9 * d} ${grip[1] - 18} ${grip[0] + 2 * d} ${grip[1] - 40} L${hd[0] + 10 * d} ${hd[1]}`, fill: "none", stroke: "ink", "stroke-width": 3.2, "stroke-linecap": "round" }));
      T(g, hd[0] - 14, hd[1] + 30, "坩埚钳", { size: 18, anchor: "end", fill: s === 5 ? "key" : "ink", weight: 600, opacity: tg }); }
    // 标注
    const n0 = a[0] * (1 - mvT);
    T(g, E.ROD + 12, 140, "铁架台", { size: 18, fill: "aux", opacity: a[0] });
    T(g, E.DX - E.DW - 12, E.RIMY - 12, "蒸发皿", { size: 18, anchor: "end", fill: "aux", opacity: n0 });
    T(g, E.LX - 92, 520, "酒精灯", { size: 18, anchor: "end", fill: "aux", opacity: a[0] * (1 - a[5]) });
    if (a[1] > 0){ const ic = dishPts([E.DX, E.RIMY + 2]), lv = levelOf(ic, 2 / 3), op = sub(a[1], 0.6, 1) * (1 - mvT);
      seg(g, [E.DX - E.DW + 10, lv], [E.DX + E.DW + 24, lv], { color: "key", width: 1.8, dash: "6 5", opacity: op });
      T(g, E.DX + E.DW + 30, lv + 6, "容积的 2/3", { size: 17, anchor: "start", fill: s === 1 ? "key" : "ink", weight: 600, opacity: op }); }
    if (a[2] > 0) T(g, E.LX + 40, 396, "直接加热", { size: 18, fill: s === 2 ? "key" : "ink", weight: 600, opacity: sub(a[2], 0.4, 0.8) * (1 - a[5]) });
    if (a[4] > 0){ const op = sub(a[4], 0.2, 0.5) * (1 - mvT);
      T(g, E.DX - E.DW - 30, 234, "较多固体时", { size: 18, anchor: "middle", fill: s === 4 ? "key" : "ink", weight: 600, opacity: op });
      T(g, E.DX - E.DW - 30, 258, "停止加热", { size: 18, anchor: "middle", fill: s === 4 ? "key" : "ink", weight: 600, opacity: op }); }
    if (a[5] > 0) T(g, c1[0], c1[1] - 26, "放在陶土网上", { size: 18, anchor: "middle", fill: s === 5 ? "key" : "ink", weight: 600, opacity: sub(a[5], 0.85, 1) });
    if (a[6] > 0) T(g, c1[0], c1[1] - 52, sol === "seawater" ? "粗盐" : "氯化钠晶体", { size: 20, anchor: "middle", fill: "ok", weight: 600, opacity: a[6] });
    notesBox(g, { x: 630, y: 64, w: 306, h: 496 }, ["液体不超过蒸发皿容积的 2/3", "蒸发皿放在铁圈上直接加热", "用玻璃棒不断搅拌，防止局部过热使液滴飞溅", "出现较多固体时停止加热，用余热蒸干", "用坩埚钳取下，放在陶土网上",
      sol === "seawater" ? "结论：蒸发海水得到粗盐" : "结论：蒸发食盐水得到氯化钠晶体"], s, a);
  }

  /* ---------- 蒸馏 ---------- */
  const D = { LX: 190, TB: 548, FC: [190, 336], FR: 54, ROD: 40, GZ: 392 };
  const U = geo.unit([0.907, 0.42]), V = [-U[1], U[0]], A0 = [202, 190], CA = geo.add(A0, geo.mul(U, 108));
  const at = (s0, o = 0) => [CA[0] + U[0] * s0 + V[0] * o, CA[1] + U[1] * s0 + V[1] * o];
  const CEND = at(370), JK = [20, 320], JW = 17, NIP_IN = [at(300, JW + 14), at(300, JW)], NIP_OUT = [at(40, -JW - 14), at(40, -JW)];
  const CF = { x: 672, neck: 448, sh: 482, bot: 556, nw: 12, bw: 62 };
  function flaskPts(){ const pts = [], a0 = Math.asin(12 / D.FR); for (let i = 0; i <= 40; i++){ const t = -Math.PI / 2 + a0 + (2 * Math.PI - 2 * a0) * i / 40; pts.push([D.FC[0] + D.FR * Math.cos(t), D.FC[1] + D.FR * Math.sin(t)]); } return pts; }
  function cfInner(){ return [[CF.x - CF.nw + 2, CF.neck], [CF.x + CF.nw - 2, CF.neck], [CF.x + CF.nw - 2, CF.sh], [CF.x + CF.bw - 3, CF.bot - 2], [CF.x - CF.bw + 3, CF.bot - 2], [CF.x - CF.nw + 2, CF.sh]]; }
  function drawDist(g, P, s, k, a){
    const sol = P.liquid;
    S(g, "line", { x1: 20, y1: 560, x2: 800, y2: 560, stroke: "ink", "stroke-width": 2 });
    S(g, "rect", { x: 24, y: 548, width: 300, height: 12, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2 });
    S(g, "line", { x1: D.ROD, y1: 548, x2: D.ROD, y2: 90, stroke: "ink", "stroke-width": 5, "stroke-linecap": "round" });
    S(g, "line", { x1: D.ROD, y1: D.GZ + 6, x2: D.LX - 70, y2: D.GZ + 6, stroke: "ink", "stroke-width": 4 });
    S(g, "line", { x1: D.ROD, y1: 160, x2: D.FC[0] - 14, y2: 160, stroke: "ink", "stroke-width": 4 });
    // 酒精灯：第 4 步点燃（先通水后加热），第 6 步盖灭
    drawLamp(g, D.LX, D.TB);
    const lit = s < 3 ? 0 : s === 3 ? ease(sub(k, 0.6, 0.85)) : s === 5 ? 1 - sub(k, 0.28, 0.4) : s > 5 ? 0 : 1;
    drawFlame(g, D.LX, D.TB - 119, 46, 50, lit);
    S(g, "rect", { x: D.LX - 72, y: D.GZ, width: 144, height: 6, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
    const capT = s < 5 ? 0 : s === 5 ? ease(sub(k, 0.05, 0.35)) : 1, capOff = [D.LX + 125, 548], capOn = [D.LX, D.TB - 76];
    // 冷凝管外套里的水（第 4 步从下往上充满）
    const wf = s < 3 ? 0 : s === 3 ? ease(sub(k, 0.05, 0.55)) : 1;
    if (wf > 0){ const sTop = lerp(JK[1], JK[0], wf); poly(g, [at(sTop, -JW), at(JK[1], -JW), at(JK[1], JW), at(sTop, JW)], { fill: "liquid", stroke: "none", opacity: 0.8 }); }
    // 冷凝管：外套、内管
    poly(g, [at(JK[0], -JW), at(JK[1], -JW), at(JK[1], JW), at(JK[0], JW)], { fill: "none", stroke: "ink", width: 2.4 });
    seg(g, A0, CEND, { color: "ink", width: 13 }); seg(g, A0, CEND, { color: "bg", width: 8 });
    // 接口
    [NIP_IN, NIP_OUT].forEach(([p, q]) => { seg(g, p, q, { color: "ink", width: 10 }); seg(g, p, q, { color: "bg", width: 5 }); });
    // 水管
    const inEnd = [NIP_IN[0][0], 470], outEnd = [NIP_OUT[0][0], 132];
    seg(g, NIP_IN[0], inEnd, { color: "aux", width: 6 }); seg(g, NIP_OUT[0], outEnd, { color: "aux", width: 6 });
    // 牛角管、锥形瓶
    const ad = [CEND, [CEND[0] + 20, CEND[1] + 12], [CF.x - 2, CF.neck + 26]];
    poly(g, ad, { close: false, stroke: "ink", width: 12 }); poly(g, ad, { close: false, stroke: "bg", width: 7 });
    const dist = s < 4 ? 0 : s === 4 ? ease(sub(k, 0.35, 1)) : 1;
    if (dist > 0){ const ci = cfInner(), lv = levelOf(ci, 0.16 * dist); poly(g, clipHalf(ci, p => p[1] - lv), { fill: "liquid", stroke: "none" }); }
    S(g, "path", { d: `M${CF.x - CF.nw - 3} ${CF.neck - 3} L${CF.x - CF.nw} ${CF.neck} L${CF.x - CF.nw} ${CF.sh} L${CF.x - CF.bw} ${CF.bot} L${CF.x + CF.bw} ${CF.bot} L${CF.x + CF.nw} ${CF.sh} L${CF.x + CF.nw} ${CF.neck} L${CF.x + CF.nw + 3} ${CF.neck - 3}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    // 蒸馏烧瓶
    const fp = flaskPts(), fin = fp.map(p => geo.lerp(D.FC, p, 0.95));
    const lf = s < 1 ? 0.42 : s === 4 ? lerp(0.42, 0.34, ease(k)) : s > 4 ? 0.34 : 0.42;
    const flv = levelOf(fin, lf); poly(g, clipHalf(fin, p => p[1] - flv), { fill: "liquid", stroke: "none" });
    // 沸石
    const chips = s < 1 ? 0 : s === 1 ? ease(sub(k, 0.1, 0.6)) : 1;
    if (chips > 0) for (let i = 0; i < 4; i++){ const x = D.FC[0] - 18 + i * 12, yEnd = D.FC[1] + D.FR - 8 - (i % 2) * 3, y = lerp(150, yEnd, chips);
      S(g, "polygon", { points: `${x - 5},${y + 3} ${x - 1},${y - 4} ${x + 5},${y - 2} ${x + 3},${y + 4}`, fill: "aH", stroke: "ink", "stroke-width": 1.3 }); }
    // 沸腾的气泡、水蒸气
    const boil = s === 4 ? 1 : s === 3 ? sub(k, 0.85, 1) : s === 5 ? 1 - sub(k, 0.3, 0.45) : 0;
    if (boil > 0){ for (let i = 0; i < 7; i++){ const ph = (k * 1.5 + i / 7) % 1, x = D.FC[0] - 28 + i * 9, y = lerp(D.FC[1] + D.FR - 10, flv + 5, ph);
        S(g, "circle", { cx: x + 3 * Math.sin(ph * 9 + i), cy: y, r: 2 + 2 * ph, fill: "bg", stroke: "main", "stroke-width": 1.3, opacity: boil }); }
      for (let i = 0; i < 6; i++){ const ph = (k * 2 + i / 6) % 1, d = ph * 470, p = d < 120 ? [D.FC[0] + 4 * Math.sin(d / 9), flv - 6 - d * ((flv - 196) / 120)] : at(d - 230 + 0);
        if (d >= 120 && d - 230 < -100) continue;
        const cond = d - 230 > 60;
        S(g, cond ? "circle" : "ellipse", cond ? { cx: p[0], cy: p[1], r: 2.6, fill: "main", opacity: boil } : { cx: p[0], cy: p[1], rx: 5, ry: 3, fill: "none", stroke: "aux", "stroke-width": 1.6, opacity: boil }); }
      if (s === 4) for (let i = 0; i < 2; i++){ const ph = (k * 3 + i / 2) % 1, y = lerp(CF.neck + 30, CF.bot - 8 - 30 * dist, ph);
        S(g, "ellipse", { cx: CF.x - 2, cy: y, rx: 2.6, ry: 3.6, fill: "liquid", stroke: "main", "stroke-width": 1.2 }); } }
    poly(g, fp, { close: false, stroke: "ink", width: 2.6 });
    const nl = [D.FC[0] - 12, D.FC[1] - Math.sqrt(D.FR * D.FR - 144)], nr = [D.FC[0] + 12, nl[1]];
    S(g, "path", { d: `M${nl[0]} ${nl[1]} L${nl[0]} 150 M${nr[0]} ${nr[1]} L${nr[0]} ${A0[1] + 8} M${nr[0]} ${A0[1] - 6} L${nr[0]} 150`, stroke: "ink", "stroke-width": 2.6, fill: "none" });
    S(g, "rect", { x: D.FC[0] - 15, y: 138, width: 30, height: 16, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
    // 温度计
    const tx = D.FC[0], bulbY = A0[1];
    S(g, "rect", { x: tx - 4, y: 62, width: 8, height: bulbY - 66, rx: 4, fill: "bg", stroke: "ink", "stroke-width": 1.8 });
    const temp = s < 4 ? 20 : s === 4 ? lerp(20, 100, ease(sub(k, 0, 0.4))) : s === 5 ? lerp(100, 60, sub(k, 0.4, 1)) : 50;
    S(g, "line", { x1: tx, y1: bulbY - 4, x2: tx, y2: lerp(bulbY - 12, 74, temp / 110), stroke: "key", "stroke-width": 2.6 });
    S(g, "ellipse", { cx: tx, cy: bulbY, rx: 5.5, ry: 8, fill: "key", stroke: "ink", "stroke-width": 1.6 });
    if (a[4] > 0) T(g, tx - 14, 100, Math.round(temp) + " ℃", { size: 18, anchor: "end", fill: "key", weight: 600, opacity: s === 4 ? sub(k, 0.3, 0.5) : s === 5 ? 1 - sub(k, 0.3, 0.5) : 0 });
    capPath(g, capOff, capOn, capT);
    // 水流箭头
    const flow = s < 3 ? 0 : s === 5 ? 1 - sub(k, 0.6, 0.8) : s > 5 ? 0 : sub(s === 3 ? k : 1, 0, 0.2);
    if (flow > 0){ arrow(g, inEnd[0] + 16, 462, inEnd[0] + 16, 420, "key", 2.6, { head: 10, opacity: flow }); arrow(g, outEnd[0] + 16, 190, outEnd[0] + 16, 148, "key", 2.6, { head: 10, opacity: flow }); }
    const wc = s === 3 ? "key" : "ink", wop = a[3];
    T(g, inEnd[0], 494, "进水", { size: 18, anchor: "middle", fill: s >= 3 ? wc : "aux", weight: s >= 3 ? 600 : 400 });
    T(g, outEnd[0], 120, "出水", { size: 18, anchor: "middle", fill: s >= 3 ? wc : "aux", weight: s >= 3 ? 600 : 400 });
    if (wop > 0) T(g, at(180)[0] + 22, at(180)[1] - 40, "下进上出", { size: 18, anchor: "middle", fill: wc, weight: 600, opacity: sub(wop, 0.3, 0.6) });
    // 标注
    T(g, tx - 14, 76, "温度计", { size: 18, anchor: "end", fill: "aux" });
    T(g, 254, 314, "蒸馏烧瓶", { size: 18, fill: "aux" });
    T(g, D.LX + 80, D.GZ + 12, "陶土网", { size: 17, fill: "aux" });
    T(g, at(170)[0], at(170, JW + 30)[1] + 6, "冷凝管", { size: 18, anchor: "middle", fill: "aux" });
    T(g, CEND[0] + 32, CEND[1] + 6, "牛角管", { size: 17, fill: "aux" });
    T(g, CF.x + CF.bw + 10, 534, "锥形瓶", { size: 18, fill: "aux" });
    if (a[1] > 0) T(g, D.FC[0], D.FC[1] + D.FR - 22, "沸石", { size: 17, anchor: "middle", fill: s === 1 ? "key" : "ink", weight: 600, opacity: sub(a[1], 0.6, 1) });
    if (a[2] > 0){ const op = sub(a[2], 0.2, 0.6), c = s === 2 ? "key" : "ink";
      seg(g, [tx - 20, bulbY], [D.FC[0] + 34, bulbY], { color: "aux", width: 1.6, dash: "5 4", opacity: op });
      T(g, tx - 26, bulbY - 6, "水银球位于", { size: 17, anchor: "end", fill: c, weight: 600, opacity: op });
      T(g, tx - 26, bulbY + 16, "支管口处", { size: 17, anchor: "end", fill: c, weight: 600, opacity: op });
      if (s === 2) pulse(g, [tx, bulbY], sub(k, 0, 0.6), "key", 8); }
    if (a[4] > 0) T(g, CF.x - CF.bw - 8, CF.bot - 8, "蒸馏水", { size: 18, anchor: "end", fill: "main", weight: 600, opacity: sub(a[4], 0.7, 1) });
    if (a[5] > 0){ const c = s === 5 ? "key" : "ink";
      T(g, D.LX + 98, 466, "① 熄灭酒精灯", { size: 17, fill: c, weight: 600, opacity: sub(a[5], 0.3, 0.5) });
      T(g, inEnd[0] - 30, 524, "② 停止通水", { size: 17, anchor: "end", fill: c, weight: 600, opacity: sub(a[5], 0.7, 0.9) }); }
    notesBox(g, { x: 640, y: 64, w: 296, h: 300 }, ["加几粒沸石，防止暴沸", "温度计水银球位于支管口处", "冷凝水下口进、上口出", "锥形瓶中收集到蒸馏水", "先停止加热，再停止通冷凝水",
      "结论：蒸馏水是纯净物，蒸馏的净化程度最高"], s, a);
  }

  return {
    id: "chem-lab-evaporate-distill", subject: "化学", module: "实验基本操作", title: "蒸发与蒸馏",
    desc: "蒸发：蒸发皿放铁圈上直接加热、玻璃棒搅拌、较多固体时停火余热蒸干、坩埚钳取下；蒸馏：加沸石、温度计水银球在支管口、冷凝水下进上出、收集蒸馏水、先停火后停水。讲蒸发结晶或制取蒸馏水时选它。",
    kps: ["蒸发的操作要点", "玻璃棒在蒸发中的作用", "实验室制取蒸馏水（蒸馏）", "沸石的作用、温度计的位置、冷凝水的流向", "粗盐提纯中的蒸发", "净化水的方法：蒸馏"],
    params: [
      { key: "op", label: "操作", values: ["evaporate", "distill"], names: ["蒸发", "蒸馏"] },
      { key: "liquid", label: "原来的液体", values: ["saltwater", "seawater", "tapwater"], names: ["食盐水", "海水", "自来水"] } ],
    presets: [
      { name: "蒸发食盐水", p: { op: "evaporate", liquid: "saltwater" } },
      { name: "蒸馏自来水（制蒸馏水）", p: { op: "distill", liquid: "tapwater" } },
      { name: "蒸发海水得到粗盐", p: { op: "evaporate", liquid: "seawater" } },
      { name: "蒸馏海水（海水淡化）", p: { op: "distill", liquid: "seawater" } },
      { name: "填错的例子（蒸发自来水）", p: { op: "evaporate", liquid: "tapwater" }, bad: true } ],
    validate(P){
      if (P.op === "evaporate" && P.liquid === "tapwater") return "自来水里溶解的物质很少，蒸发得不到明显的固体；蒸发是从溶液中得到溶质。请把 liquid 改成 \"saltwater\" 或 \"seawater\"，或把 op 改成 \"distill\"（蒸馏制蒸馏水）。";
      return null;
    },
    stepNames: ["认识装置", "加热前准备", "安装要点", "加热过程", "得到产物", "实验结束", "结论"],
    caption(P, s){
      const nm = NAME[P.liquid];
      if (P.op === "evaporate") switch (s){
        case 0: return `蒸发装置：铁架台（带铁圈）、蒸发皿、酒精灯，还要用玻璃棒和坩埚钳。蒸发能从溶液中得到溶质。`;
        case 1: return `把${nm}倒入蒸发皿，液体<b>不超过蒸发皿容积的 2/3</b>，防止加热时液体溅出。`;
        case 2: return `蒸发皿放在铁圈上，用酒精灯外焰<b>直接加热</b>，不需要垫陶土网。`;
        case 3: return `加热时用玻璃棒<b>不断搅拌</b>，防止局部温度过高，造成液滴飞溅。`;
        case 4: return `蒸发皿中<b>出现较多固体时停止加热</b>，利用余热把剩余的液体蒸干。`;
        case 5: return `用<b>坩埚钳</b>夹取蒸发皿，放在陶土网上，不能直接放在实验台上，以免烫坏实验台。`;
        default: return P.liquid === "seawater" ? `结论：蒸发海水得到<b>粗盐</b>（主要成分是氯化钠，还含有其他物质）。` : `结论：蒸发食盐水得到<b>氯化钠晶体</b>。蒸发能把溶解在水里的固体分离出来。`;
      }
      switch (s){
        case 0: return `实验室制取蒸馏水的装置：蒸馏烧瓶、温度计、冷凝管、牛角管、锥形瓶。烧瓶要垫陶土网加热。`;
        case 1: return `在蒸馏烧瓶里加入${nm}和几粒<b>沸石</b>（或碎瓷片），防止加热时<b>暴沸</b>。`;
        case 2: return `温度计的<b>水银球位于蒸馏烧瓶的支管口处</b>，测量的是蒸气的温度。`;
        case 3: return `先通冷凝水再加热。冷凝水<b>下口进、上口出</b>，与蒸气方向相反，冷凝管里充满水，冷凝效果好。`;
        case 4: return `水沸腾，水蒸气在冷凝管里冷凝成水，流入锥形瓶，得到<b>蒸馏水</b>。温度计示数约 100 ℃。`;
        case 5: return `实验结束：先<b>熄灭酒精灯</b>，再<b>停止通冷凝水</b>，使烧瓶里剩余的蒸气充分冷凝。`;
        default: return P.liquid === "tapwater" ? `结论：得到的蒸馏水是<b>纯净物</b>。蒸馏是净化程度最高的净水方法。`
          : `结论：${nm}中的盐留在烧瓶里，得到的蒸馏水是<b>纯净物</b>${P.liquid === "seawater" ? "，这就是海水淡化的原理" : ""}。`;
      }
    },
    draw(g, P, s, k){
      const a = [0, 1, 2, 3, 4, 5, 6].map(i => vis(s, k, i));
      T(g, 24, 38, P.op === "evaporate" ? "蒸发" : "蒸馏", { size: 27, fill: "main", weight: 600, halo: false });
      if (P.op === "evaporate") drawEvap(g, P, s, k, a); else drawDist(g, P, s, k, a);
    }
  };
})());
