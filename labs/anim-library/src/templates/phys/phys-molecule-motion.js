/* 分子热运动：扩散实验（气体 / 液体 / 固体）→ 分子无规则运动 → 温度的影响 → 分子间有间隙 → 引力和斥力 → 分子动理论 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, seg, dot, poly, pulse } = JY;

  /* 可复现的伪随机数 */
  function rng(seed){ let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const MC = [715, 300], MR = 178;            // 放大圆
  const MED = {
    gas: { A: "二氧化氮分子", B: "空气分子", zoom: [272, 309] },
    liquid: { A: "硫酸铜粒子", B: "水分子", zoom: [430, 325] },
    solid: { A: "铅原子", B: "金原子", zoom: [340, 300] } };
  const memo = {};

  /* 气体：分子做匀速直线运动，相互碰撞（弹性）、碰壁反弹。A 类开始在下半，B 类在上半。结果按帧存好（只算一次） */
  function gasSim(hot){
    const key = "gas" + hot; if (memo[key]) return memo[key];
    const R = rng(97), N = 32, r = 8, Rin = MR - r - 3, F = 160, SUB = 5, v0 = hot ? 1500 : 650;
    const ps = []; let guard = 0;
    while (ps.length < N && guard++ < 20000){
      const type = ps.length < N / 2 ? 0 : 1, x = (R() * 2 - 1) * Rin, y = (type === 0 ? 1 : -1) * (r + 3 + R() * Rin);
      if (Math.hypot(x, y) > Rin - 2 || ps.some(p => Math.hypot(p.x - x, p.y - y) < 2 * r + 6)) continue;
      const a = R() * 2 * Math.PI, sp = v0 * (0.6 + 0.8 * R()); ps.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, type });
    }
    const dt = 1 / (F * SUB), frames = [];
    for (let f = 0; f <= F; f++){
      frames.push(ps.map(p => [p.x, p.y]));
      for (let st = 0; st < SUB; st++){
        ps.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; const d = Math.hypot(p.x, p.y);
          if (d > Rin){ const nx = p.x / d, ny = p.y / d, vn = p.vx * nx + p.vy * ny; if (vn > 0){ p.vx -= 2 * vn * nx; p.vy -= 2 * vn * ny; } p.x = nx * Rin; p.y = ny * Rin; } });
        for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++){ const a = ps[i], b = ps[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
          if (d < 2 * r && d > 1e-6){ const nx = dx / d, ny = dy / d, rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
            if (rel > 0){ a.vx -= rel * nx; a.vy -= rel * ny; b.vx += rel * nx; b.vy += rel * ny; } } }
      }
    }
    return (memo[key] = { frames, types: ps.map(p => p.type), r, F });
  }
  function gasAt(sim, tau){
    const f = clamp(tau, 0, 1) * sim.F, i = Math.min(sim.F - 1, Math.floor(f)), t = f - i;
    return sim.frames[i].map((p, j) => [lerp(p[0], sim.frames[i + 1][j][0], t), lerp(p[1], sim.frames[i + 1][j][1], t)]);
  }

  /* 液体、固体：粒子排在格点上振动，一轮一轮地和相邻格点交换位置（液体里交换频繁、有空位；固体里只有界面附近偶尔交换） */
  function swapSim(kind, hot){
    const key = kind + hot; if (memo[key]) return memo[key];
    const R = rng(kind === "liquid" ? 23 : 31), liquid = kind === "liquid";
    const d = liquid ? 25 : 31, r = liquid ? 10 : 13.5, Rin = MR - r - 4, slots = [];
    if (liquid){ for (let j = -10; j <= 10; j++) for (let i = -10; i <= 10; i++){ const x = i * d + (j & 1 ? d / 2 : 0), y = j * d * 0.866; if (Math.hypot(x, y) <= Rin) slots.push([x, y]); } }
    else { for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++){ const x = i * d, y = (j + 0.5) * d; if (Math.hypot(x, y) <= Rin) slots.push([x, y]); } }
    const occ = [], types = [];
    slots.forEach(([x, y]) => { if (liquid && R() < 0.12){ occ.push(-1); return; } occ.push(types.length); types.push(y > 0 || (y === 0 && R() < 0.5) ? 0 : 1); });
    const nb = slots.map((p, i) => slots.map((q, j) => j).filter(j => j !== i && Math.hypot(slots[j][0] - p[0], slots[j][1] - p[1]) < d * 1.1));
    const rounds = [], o = occ.slice();
    if (liquid){
      const nR = hot ? 150 : 70;
      for (let k = 0; k < nR; k++){
        const used = new Set(), pairs = [], order = slots.map((_, i) => i).sort(() => R() - 0.5);
        for (const i of order){ if (used.has(i) || R() > 0.16) continue; const c = nb[i].filter(j => !used.has(j)); if (!c.length) continue;
          const j = c[Math.floor(R() * c.length)]; if (o[i] < 0 && o[j] < 0) continue; used.add(i); used.add(j); pairs.push([i, j]); }
        pairs.forEach(([i, j]) => { const t = o[i]; o[i] = o[j]; o[j] = t; });
        rounds.push({ t0: 0.04 + 0.92 * k / nR, t1: 0.04 + 0.92 * (k + 1) / nR, pairs });
      }
    } else {
      const nS = hot ? 9 : 4;
      for (let k = 0; k < nS; k++){
        const cand = [];
        slots.forEach((p, i) => nb[i].forEach(j => { if (j > i && Math.abs(slots[j][0] - p[0]) < 1 && Math.abs(p[1] + slots[j][1]) < d * 2.2 && types[o[i]] !== types[o[j]]) cand.push([i, j]); }));
        if (!cand.length) break;
        const pr = cand[Math.floor(R() * cand.length)]; const t = o[pr[0]]; o[pr[0]] = o[pr[1]]; o[pr[1]] = t;
        const t0 = 0.12 + 0.84 * k / nS; rounds.push({ t0, t1: t0 + 0.84 / nS * 0.75, pairs: [pr] });
      }
    }
    const ph = types.map(() => [R() * 6.3, R() * 6.3, 45 + 30 * R(), 45 + 30 * R()]);
    return (memo[key] = { slots, occ, types, rounds, r, ph, amp: liquid ? (hot ? 3.6 : 1.8) : (hot ? 3.2 : 1.5) });
  }
  function swapAt(sim, tau){
    const o = sim.occ.slice(), pos = new Array(sim.types.length).fill(null);
    for (const rd of sim.rounds){
      if (tau >= rd.t1){ rd.pairs.forEach(([i, j]) => { const t = o[i]; o[i] = o[j]; o[j] = t; }); continue; }
      if (tau > rd.t0){ const p = ease((tau - rd.t0) / (rd.t1 - rd.t0));
        rd.pairs.forEach(([i, j]) => { const a = sim.slots[i], b = sim.slots[j], nx = -(b[1] - a[1]) * 0.35, ny = (b[0] - a[0]) * 0.35, w = Math.sin(Math.PI * p);
          if (o[i] >= 0) pos[o[i]] = [lerp(a[0], b[0], p) + nx * w, lerp(a[1], b[1], p) + ny * w];
          if (o[j] >= 0) pos[o[j]] = [lerp(b[0], a[0], p) - nx * w, lerp(b[1], a[1], p) - ny * w]; }); }
      break;
    }
    o.forEach((id, i) => { if (id >= 0 && !pos[id]) pos[id] = sim.slots[i].slice(); });
    return pos.map((p, id) => { const q = sim.ph[id]; return [p[0] + sim.amp * Math.sin(q[2] * tau + q[0]), p[1] + sim.amp * Math.sin(q[3] * tau + q[1])]; });
  }

  /* 粒子的画法 */
  function particle(g, kind, type, p, r, o = {}){
    if (kind === "gas") return type === 0 ? dot(g, p, { r, color: "key", opacity: o.opacity }) : S(g, "circle", { cx: p[0], cy: p[1], r, fill: "mainS", stroke: "main", "stroke-width": 2, opacity: o.opacity });
    if (kind === "liquid") return type === 0 ? dot(g, p, { r, color: "main", opacity: o.opacity }) : S(g, "circle", { cx: p[0], cy: p[1], r, fill: "bg", stroke: "main", "stroke-width": 2, opacity: o.opacity });
    return type === 0 ? S(g, "circle", { cx: p[0], cy: p[1], r, fill: "shade", stroke: "ink", "stroke-width": 1.6, opacity: o.opacity })
      : S(g, "circle", { cx: p[0], cy: p[1], r, fill: "key", stroke: "ink", "stroke-width": 1.6, opacity: o.opacity });
  }

  /* 竖直方向的渐变填充：stops = [[位置0~1, 浓度0~1]]，颜色用库里的名字。返回 fill 值 */
  function vgrad(g, y0, y1, stops, color, maxOp){
    const id = JY.uid("vg"), lg = S(S(g, "defs", {}), "linearGradient", { id, gradientUnits: "userSpaceOnUse", x1: 0, y1: y0, x2: 0, y2: y1 });
    stops.forEach(([o, c]) => { const st = S(lg, "stop", { offset: o, "stop-opacity": (maxOp * clamp(c, 0, 1)).toFixed(3) }); st.style.stopColor = `var(--s-${color})`; });
    return `url(#${id})`;
  }

  /* ---------- 宏观装置 ---------- */
  const GX = 230, GJ = 309;
  const bottlePts = up => { const s = up ? -1 : 1, y = v => GJ + s * v;
    return [[GX - 34, y(3)], [GX - 34, y(20)], [GX - 74, y(46)], [GX - 74, y(194)], [GX + 74, y(194)], [GX + 74, y(46)], [GX + 34, y(20)], [GX + 34, y(3)]]; };
  function drawGas(g, s, k, a0, a1){
    const m = ease(sub(a1, 0.3, 1)), id = JY.uid("gb");
    const cp = S(S(g, "defs", {}), "clipPath", { id });
    poly(cp, bottlePts(true), { stroke: "none", fill: "ink" }); poly(cp, bottlePts(false), { stroke: "none", fill: "ink" });
    S(cp, "rect", { x: GX - 34, y: GJ - 4, width: 68, height: 8 });
    const stops = [];
    for (let i = 0; i <= 48; i++){ const y = GJ - 196 + 392 * i / 48, z = y - GJ, w = 2 + 150 * m, c0 = 0.5 * (1 + Math.tanh(z / w));
      stops.push([i / 48, a1 > 0 ? 0.5 + (c0 - 0.5) * (1 - m) : (z > 0 ? 1 : 0)]); }
    if (a1 <= 0) stops.splice(0, stops.length, [0, 0], [0.5, 0], [0.5, 1], [1, 1]);
    S(g, "rect", { x: GX - 80, y: GJ - 196, width: 160, height: 392, fill: vgrad(g, GJ - 196, GJ + 196, stops, "key", 0.55), "clip-path": `url(#${id})` });
    [true, false].forEach(up => poly(g, bottlePts(up), { close: false, width: 3 }));
    [-1, 1].forEach(sd => [-1, 1].forEach(sx => seg(g, [GX + sx * 34, GJ + sd * 3], [GX + sx * 44, GJ + sd * 3], { width: 3 })));
    // 玻璃板：第 2 步抽走
    const out = ease(sub(a1, 0, 0.3));
    if (out < 1){ S(g, "rect", { x: GX - 62 + 230 * out, y: GJ - 3, width: 124, height: 6, rx: 2, fill: "soft", stroke: "aux", "stroke-width": 1.6, opacity: 1 - out });
      T(g, GX + 74, GJ - 12, "玻璃板", { size: 17, fill: "aux", opacity: (1 - out) * a0 }); }
    T(g, GX - 86, GJ - 110, "空气", { size: 19, anchor: "end", opacity: a0 });
    T(g, GX - 86, GJ + 110, "二氧化氮", { size: 19, anchor: "end", fill: "key", opacity: a0 });
    if (a1 > 0) T(g, GX, 548, "过一段时间后：两瓶颜色变得均匀", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0.8, 1) });
  }
  const CYL = [130, 230, 330, 430], DAYS = [0, 10, 20, 30], CT = 150, CB = 480, CI = 325;
  function drawLiquid(g, s, k, a0, a1){
    CYL.forEach((cx, i) => {
      const op = i === 0 ? a0 : sub(a1, (i - 1) * 0.3, (i - 1) * 0.3 + 0.3); if (op <= 0) return;
      const gg = S(g, "g", { opacity: op }), w = 0.6 + 20 * Math.sqrt(DAYS[i] / 10);
      S(gg, "rect", { x: cx - 25, y: CT + 20, width: 50, height: CB - CT - 20, fill: "liquid" });
      const stops = []; for (let j = 0; j <= 60; j++){ const y = CT + 20 + (CB - CT - 20) * j / 60; stops.push([j / 60, 0.5 * (1 + Math.tanh((y - CI) / w))]); }
      if (DAYS[i] === 0) stops.splice(0, stops.length, [0, 0], [(CI - CT - 20) / (CB - CT - 20), 0], [(CI - CT - 20) / (CB - CT - 20), 1], [1, 1]);
      S(gg, "rect", { x: cx - 25, y: CT + 20, width: 50, height: CB - CT - 20, fill: vgrad(gg, CT + 20, CB, stops, "main", 0.6) });
      S(gg, "path", { d: `M${cx - 31} ${CT - 4} L${cx - 25} ${CT} L${cx - 25} ${CB} L${cx + 25} ${CB} L${cx + 25} ${CT} L${cx + 31} ${CT - 4}`, fill: "none", stroke: "ink", "stroke-width": 2.8, "stroke-linejoin": "round", "stroke-linecap": "round" });
      S(gg, "rect", { x: cx - 38, y: CB, width: 76, height: 9, rx: 2, fill: "soft", stroke: "ink", "stroke-width": 2 });
      T(gg, cx, 520, i === 0 ? "开始时" : DAYS[i] + " 天后", { size: 18, anchor: "middle", fill: i === 0 ? "ink" : "key", weight: i ? 600 : 400 });
    });
    T(g, 94, 248, "清水", { size: 18, anchor: "end", opacity: a0 });
    T(g, 94, 392, "硫酸", { size: 18, anchor: "end", fill: "main", opacity: a0 });
    T(g, 94, 416, "铜溶液", { size: 18, anchor: "end", fill: "main", opacity: a0 });
  }
  const SX0 = 130, SX1 = 370, SI = 300;
  function drawSolid(g, s, k, a0, a1){
    const gap = 34 * (1 - ease(sub(a0, 0.15, 0.75)));
    S(g, "rect", { x: SX0, y: SI - 110 - gap, width: SX1 - SX0, height: 110, rx: 4, fill: "keyS", stroke: "ink", "stroke-width": 2.6 });
    S(g, "rect", { x: SX0, y: SI + gap, width: SX1 - SX0, height: 110, rx: 4, fill: "shade", stroke: "ink", "stroke-width": 2.6 });
    T(g, (SX0 + SX1) / 2, SI - 55 - gap + 8, "金片", { size: 22, anchor: "middle", weight: 600 });
    T(g, (SX0 + SX1) / 2, SI + 55 + gap + 8, "铅片", { size: 22, anchor: "middle", weight: 600 });
    const pa = sub(a0, 0.1, 0.8);
    if (pa > 0){ arrow(g, 250, SI - 168 - gap, 250, SI - 120 - gap, "main", 3.2, { opacity: pa }); arrow(g, 250, SI + 168 + gap, 250, SI + 120 + gap, "main", 3.2, { opacity: pa });
      T(g, 266, SI - 140 - gap, "紧压", { size: 18, fill: "main", opacity: pa }); }
    if (a1 > 0){
      const R = rng(5), q = ease(sub(a1, 0.2, 0.8)), gg = S(g, "g", { opacity: q });
      for (let i = 0; i < 70; i++){ const x = SX0 + 6 + R() * (SX1 - SX0 - 12), dy = 3 + R() * 10, up = R() < 0.5;
        S(gg, "circle", { cx: x, cy: up ? SI - dy : SI + dy, r: 2.6, fill: up ? "ink" : "key", opacity: 0.75 }); }
      seg(g, [SX1 + 14, SI - 14], [SX1 + 14, SI + 14], { color: "key", width: 2.4, opacity: q });
      seg(g, [SX1 + 8, SI - 14], [SX1 + 20, SI - 14], { color: "key", width: 2.4, opacity: q });
      seg(g, [SX1 + 8, SI + 14], [SX1 + 20, SI + 14], { color: "key", width: 2.4, opacity: q });
      T(g, 250, 506, "室温下放置 5 年后切开", { size: 19, anchor: "middle", opacity: sub(a1, 0, 0.3) });
      T(g, 250, 538, "互相渗入约 1 mm", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0.6, 1) });
    }
  }

  /* ---------- 其他几页 ---------- */
  function pageTemp(g, q){
    [[250, false], [710, true]].forEach(([cx, hot], pi) => {
      const op = sub(q, pi * 0.1, pi * 0.1 + 0.25); if (op <= 0) return;
      const gg = S(g, "g", { opacity: op }), id = JY.uid("bk"), col = hot ? "key" : "main";
      T(gg, cx, 92, hot ? "热水" : "冷水", { size: 24, anchor: "middle", fill: col, weight: 600 });
      S(gg, "rect", { x: cx - 95, y: 136, width: 190, height: 164, fill: "liquid" });
      const cp = S(S(gg, "defs", {}), "clipPath", { id }); S(cp, "rect", { x: cx - 95, y: 136, width: 190, height: 164 });
      const drop = sub(q, 0.3, 0.42), t = sub(q, 0.42, 1);
      if (drop > 0 && drop < 1) dot(gg, [cx, lerp(104, 140, ease(drop))], { r: 6, color: "key" });
      if (t > 0){ const rmax = hot ? 82 : 34, rr = 7 + (rmax - 7) * Math.sqrt(t), yc = 146 + (hot ? 60 : 20) * t, cg = S(gg, "g", { "clip-path": `url(#${id})` });
        for (let i = 4; i >= 1; i--) S(cg, "circle", { cx, cy: yc, r: rr * i / 4, fill: "key", opacity: 0.16 * Math.pow(7 / rr, 0.45) + 0.04 }); }
      S(gg, "path", { d: `M${cx - 103} 108 L${cx - 95} 114 L${cx - 95} 300 L${cx + 95} 300 L${cx + 95} 114 L${cx + 103} 108`, fill: "none", stroke: "ink", "stroke-width": 3, "stroke-linejoin": "round", "stroke-linecap": "round" });
      // 分子运动示意
      const mb = sub(q, 0.4, 0.8);
      if (mb > 0){
        const bg2 = S(gg, "g", { opacity: mb });
        S(bg2, "rect", { x: cx - 170, y: 322, width: 340, height: 196, rx: 10, fill: "soft", stroke: "aux", "stroke-width": 1.6 });
        const R = rng(hot ? 41 : 43), L0 = hot ? 42 : 18;
        [-104, -52, 0, 52, 104].forEach((dx, i) => [380, 460].forEach((y0, j) => {
          const a = R() * 2 * Math.PI, L = L0 + R() * 6, amp = hot ? 4 : 1.5, w = 30 + 20 * R(), ph = R() * 6;
          const p = [cx + dx + amp * Math.sin(w * q + ph), y0 + amp * Math.cos(w * q * 1.3 + ph)];
          dot(bg2, p, { r: 9, color: "main" });
          arrow(bg2, p[0], p[1], p[0] + Math.cos(a) * L * easeOut(mb), p[1] + Math.sin(a) * L * easeOut(mb), col, 2.6, { head: 10 });
        }));
        T(gg, cx, 552, hot ? "分子运动更剧烈，扩散快" : "分子运动较慢，扩散慢", { size: 20, anchor: "middle", fill: col, weight: 600, opacity: sub(q, 0.7, 1) });
      }
    });
  }
  const VS = 3, YB = 480;                       // 量筒：每 mL 3 像素，底在 480
  function cylinderML(g, cx, vol, label, o = {}){
    const top = YB - 100 * VS - 18;
    S(g, "rect", { x: cx - 28, y: YB - vol * VS, width: 56, height: vol * VS, fill: "liquid" });
    for (let v = 10; v <= 100; v += 10) S(g, "line", { x1: cx - 28, y1: YB - v * VS, x2: cx - (v % 50 ? 18 : 12), y2: YB - v * VS, stroke: "ink", "stroke-width": 1.4 });
    if (o.nums !== false) [50, 100].forEach(v => T(g, cx + 34, YB - v * VS + 5, String(v), { size: 15, fill: "aux" }));
    S(g, "path", { d: `M${cx - 34} ${top - 4} L${cx - 28} ${top} L${cx - 28} ${YB} L${cx + 28} ${YB} L${cx + 28} ${top} L${cx + 34} ${top - 4}`, fill: "none", stroke: "ink", "stroke-width": 2.8, "stroke-linejoin": "round", "stroke-linecap": "round" });
    S(g, "rect", { x: cx - 40, y: YB, width: 80, height: 9, rx: 2, fill: "soft", stroke: "ink", "stroke-width": 2 });
    T(g, cx, YB + 40, label, { size: 18, anchor: "middle" });
  }
  function pageGap(g, q){
    const a = sub(q, 0, 0.25), pour = ease(sub(q, 0.3, 0.65)), mix = 100 * pour * lerp(1, 0.965, sub(q, 0.4, 0.75));
    const gg = S(g, "g", { opacity: a });
    cylinderML(gg, 100, 50 * (1 - pour), "水 50 mL");
    cylinderML(gg, 226, 50 * (1 - pour), "酒精 50 mL");
    cylinderML(gg, 390, mix, "混合后", { nums: false });
    arrow(gg, 284, 330, 336, 330, "aux", 2.6);
    const lab = sub(q, 0.7, 1);
    if (lab > 0){
      const y100 = YB - 100 * VS, yl = YB - 96.5 * VS;
      seg(g, [362, y100], [470, y100], { color: "aux", width: 2, dash: "6 5", opacity: lab });
      T(g, 476, y100 + 5, "100 mL", { size: 17, fill: "aux", opacity: lab });
      seg(g, [418, yl], [440, yl + 26], { color: "key", width: 1.8, opacity: lab });
      T(g, 444, yl + 36, "小于 100 mL", { size: 19, fill: "key", weight: 600, opacity: lab });
    }
    // 右：分子示意
    const mb = sub(q, 0.45, 1);
    if (mb > 0){
      const bx = 600, by = 130, bw = 300, bh = 250, gm = S(g, "g", { opacity: sub(mb, 0, 0.3) });
      S(gm, "rect", { x: bx, y: by, width: bw, height: bh, rx: 10, fill: "soft", stroke: "aux", "stroke-width": 1.6 });
      T(g, bx + bw / 2, by - 16, "分子之间有间隙（示意）", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(mb, 0, 0.3) });
      const big = [], d = 52;
      for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++){ const x = bx + 36 + i * d + (j & 1 ? d / 2 : 0), y = by + 36 + j * d * 0.866; if (x < bx + bw - 30) big.push([x, y]); }
      big.forEach(p => S(gm, "circle", { cx: p[0], cy: p[1], r: 24, fill: "bg", stroke: "main", "stroke-width": 2 }));
      const holes = [];
      for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++){ const x = bx + 36 + i * d + (j & 1 ? 0 : d / 2), y = by + 36 + (j + 0.5) * d * 0.866 + (j & 1 ? 0 : 0); if (x < bx + bw - 40 && (i + j) % 2 === 0) holes.push([x, y - d * 0.866 / 6]); }
      holes.forEach((p, i) => { const t = ease(sub(mb, 0.3 + i * 0.03, 0.6 + i * 0.03)); if (t > 0) dot(g, [p[0], lerp(by - 30, p[1], t)], { r: 8, color: "main", opacity: t }); });
      const ly = by + bh + 34, lo = sub(mb, 0.5, 1);
      S(g, "circle", { cx: bx + 20, cy: ly - 6, r: 12, fill: "bg", stroke: "main", "stroke-width": 2, opacity: lo });
      T(g, bx + 40, ly, "酒精分子", { size: 18, opacity: lo });
      dot(g, [bx + 170, ly - 6], { r: 7, color: "main", opacity: lo });
      T(g, bx + 186, ly, "水分子", { size: 18, opacity: lo });
      T(g, bx + bw / 2, ly + 52, "彼此进入对方的间隙，总体积变小", { size: 19, anchor: "middle", opacity: lo });
    }
  }
  function pageForce(g, q){
    const a = sub(q, 0, 0.2), gg = S(g, "g", { opacity: a });
    // 铁架台
    S(gg, "rect", { x: 60, y: 530, width: 170, height: 12, rx: 3, fill: "soft", stroke: "ink", "stroke-width": 2 });
    seg(gg, [90, 530], [90, 92], { width: 5 }); seg(gg, [90, 102], [270, 102], { width: 5 });
    const press = ease(sub(q, 0.08, 0.4)), off = 70 * (1 - press), cx = 245, yI = 214;
    seg(gg, [cx, 102], [cx, 124], { width: 2.4 });
    S(gg, "rect", { x: cx - 36, y: 124, width: 72, height: yI - 124, rx: 8, fill: "shade", stroke: "ink", "stroke-width": 2.6 });
    S(gg, "rect", { x: cx - 36, y: yI + off, width: 72, height: 90, rx: 8, fill: "shade", stroke: "ink", "stroke-width": 2.6 });
    T(gg, cx + 48, 175, "铅柱", { size: 19 });
    const hang = ease(sub(q, 0.42, 0.62)), yb = yI + 90 + off;
    if (hang > 0){
      const hk = S(g, "g", { opacity: hang });
      seg(hk, [cx, yb], [cx, yb + 26]);
      const y0 = yb + 26 + 30 * (1 - hang);
      for (let i = 0; i < 3; i++) S(hk, "rect", { x: cx - 26, y: y0 + i * 24, width: 52, height: 22, rx: 4, fill: "obj", stroke: "ink", "stroke-width": 2 });
      T(hk, cx + 40, y0 + 42, "钩码", { size: 19 });
      const ga = sub(q, 0.55, 0.72);
      if (ga > 0){ arrow(g, cx, y0 + 36, cx, y0 + 36 + 92 * easeOut(ga), "key", 4); T(g, cx - 14, y0 + 36 + 92 * easeOut(ga) - 6, "`G`", { size: 21, anchor: "end", fill: "key", weight: 600, opacity: ga }); }
      T(g, cx + 48, yI + 6, "拉不开", { size: 19, fill: "key", weight: 600, opacity: sub(q, 0.6, 0.75) });
    }
    if (q > 0.08 && q < 0.45){ const pa = 1 - sub(q, 0.36, 0.45);
      arrow(g, cx, yI + off + 150, cx, yI + off + 100, "main", 3.2, { opacity: pa }); T(g, cx + 16, yI + off + 140, "压紧", { size: 18, fill: "main", opacity: pa }); }
    // 右：引力、斥力
    const panel = (y0, title, dd, attract, t) => {
      if (t <= 0) return; const pg = S(g, "g", { opacity: sub(t, 0, 0.4) }), c = 720, col = attract ? "main" : "ok", L = 34 * easeOut(sub(t, 0.3, 1));
      S(pg, "rect", { x: 520, y: y0, width: 400, height: 170, rx: 10, fill: "soft" });
      T(pg, 540, y0 + 36, title, { size: 21, weight: 600, fill: col });
      const A = [c - dd / 2, y0 + 106], B = [c + dd / 2, y0 + 106];
      [A, B].forEach(p => S(pg, "circle", { cx: p[0], cy: p[1], r: 22, fill: "mainS", stroke: "main", "stroke-width": 2 }));
      if (L > 1){ if (attract){ arrow(g, A[0] + 24, A[1], A[0] + 24 + L, A[1], col, 3.2, { head: 11 }); arrow(g, B[0] - 24, B[1], B[0] - 24 - L, B[1], col, 3.2, { head: 11 }); }
        else { arrow(g, A[0] - 24, A[1], A[0] - 24 - L, A[1], col, 3.2, { head: 11 }); arrow(g, B[0] + 24, B[1], B[0] + 24 + L, B[1], col, 3.2, { head: 11 }); } }
    };
    panel(92, "被拉伸时，表现为引力", 170, true, sub(q, 0.62, 0.85));
    panel(290, "被压缩时，表现为斥力", 50, false, sub(q, 0.75, 1));
    T(g, 720, 512, "分子间同时存在引力和斥力", { size: 22, anchor: "middle", fill: "key", weight: 600, opacity: sub(q, 0.85, 1) });
  }
  const SUM = [
    ["物质是由大量分子、原子构成的，分子间有间隙", "水和酒精混合后，总体积变小"],
    ["分子在不停地做无规则运动，温度越高越剧烈", "扩散现象；这种运动叫做分子的热运动"],
    ["分子之间同时存在引力和斥力", "铅柱压紧后拉不开；固体、液体很难被压缩"] ];
  function pageSum(g, q){
    S(g, "rect", { x: 100, y: 84, width: 760, height: 440, rx: 14, fill: "soft", opacity: sub(q, 0, 0.2) });
    T(g, 480, 140, "分子动理论", { size: 30, anchor: "middle", fill: "key", weight: 600, opacity: sub(q, 0, 0.2) });
    SUM.forEach((r, i) => { const o = sub(q, 0.15 + i * 0.25, 0.4 + i * 0.25); if (o <= 0) return; const y = 222 + i * 112;
      dot(g, [160, y - 8], { r: 19, color: "main", opacity: o });
      T(g, 160, y, String(i + 1), { size: 22, anchor: "middle", fill: "bg", weight: 600, halo: false, opacity: o });
      T(g, 200, y, r[0], { size: 23, weight: 600, opacity: o });
      T(g, 200, y + 36, r[1], { size: 18, fill: "aux", opacity: o }); });
  }

  const TN = P => P.temp === "high" ? "较高" : "较低";
  return {
    id: "phys-molecule-motion", subject: "物理", module: "内能", title: "分子热运动",
    desc: "演示扩散实验（二氧化氮与空气 / 硫酸铜溶液与清水 / 铅片与金片），放大看分子的无规则运动，再讲温度越高运动越剧烈、分子间有间隙、分子间的引力和斥力，最后归纳分子动理论。讲扩散现象、分子热运动时用。",
    kps: ["扩散现象", "分子的热运动", "温度越高，分子运动越剧烈", "分子间有间隙", "分子间的引力和斥力", "分子动理论的基本内容"],
    params: [
      { key: "medium", label: "扩散实验", values: ["gas", "liquid", "solid"], names: ["气体：二氧化氮和空气", "液体：硫酸铜溶液和清水", "固体：铅片和金片"] },
      { key: "temp", label: "放大时的温度", values: ["low", "high"], names: ["温度较低", "温度较高"] } ],
    presets: [
      { name: "气体扩散（二氧化氮）", p: { medium: "gas", temp: "low" } },
      { name: "气体扩散，温度较高", p: { medium: "gas", temp: "high" } },
      { name: "液体扩散（硫酸铜溶液）", p: { medium: "liquid", temp: "low" } },
      { name: "固体扩散（铅和金）", p: { medium: "solid", temp: "low" } },
      { name: "固体扩散，温度较高", p: { medium: "solid", temp: "high" } } ],
    stepNames: ["扩散实验", "观察现象", "无规则运动", "温度的影响", "分子间有间隙", "引力和斥力", "分子动理论"],
    dur: [1600, 3400, 4200, 3600, 3600, 4200, 2600],
    caption(P, s){
      const md = P.medium, tn = TN(P);
      switch (s){
        case 0: return md === "gas" ? `两个瓶口相对，用玻璃板隔开：上瓶是空气，下瓶是<b>密度比空气大</b>的红棕色二氧化氮气体。`
          : md === "liquid" ? `量筒里下面是蓝色的硫酸铜溶液，上面是清水，开始时两者之间有<b>明显的界面</b>。` : `把磨得很光的铅片和金片<b>紧压</b>在一起。`;
        case 1: return md === "gas" ? `抽去玻璃板，过一段时间两瓶颜色变得均匀。二氧化氮比空气重，却进入了上瓶——这是<b>扩散</b>。`
          : md === "liquid" ? `静放 10 天、20 天、30 天，界面越来越模糊：两种液体彼此进入对方，发生了<b>扩散</b>。` : `室温下放置 5 年后切开，铅和金<b>互相渗入约 1 mm</b>。固体之间也能扩散，只是很慢。`;
        case 2: return `放大看：分子在<b>不停地做无规则运动</b>，彼此进入对方，这种运动叫<b>热运动</b>。现在温度${tn}${P.temp === "high" ? "，运动很剧烈" : "，运动较慢"}。`;
        case 3: return `冷水和热水里各滴一滴墨水，热水里的墨水扩散得快：<b>温度越高，分子运动越剧烈，扩散越快</b>。`;
        case 4: return `50 mL 水和 50 mL 酒精混合，总体积<b>小于 100 mL</b>：分子之间有<b>间隙</b>，彼此进入了对方的间隙。`;
        case 5: return `两个铅柱压紧后，下面吊钩码也拉不开，说明分子间有<b>引力</b>；固体、液体很难被压缩，说明分子间还有<b>斥力</b>。`;
        default: return `<b>分子动理论</b>：物质由大量分子、原子构成；分子在不停地做无规则运动；分子之间存在引力和斥力。`;
      }
    },
    draw(g, P, s, k){
      const md = P.medium, hot = P.temp === "high";
      T(g, 24, 38, "分子热运动", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
      // 第一页：扩散实验 + 放大
      const opA = s <= 2 ? 1 : s === 3 ? 1 - sub(k, 0, 0.2) : 0;
      if (opA > 0){
        const ga = S(g, "g", { opacity: opA });
        const Z = MED[md].zoom;
        if (a2 > 0){
          const z = ease(sub(a2, 0, 0.2)), zg = S(ga, "g", { opacity: z });
          seg(zg, [Z[0], Z[1] - 16], [MC[0], MC[1] - MR], { color: "aux", width: 1.8, dash: "6 5" });
          seg(zg, [Z[0], Z[1] + 16], [MC[0], MC[1] + MR], { color: "aux", width: 1.8, dash: "6 5" });
        }
        if (md === "gas") drawGas(ga, s, k, a0, a1); else if (md === "liquid") drawLiquid(ga, s, k, a0, a1); else drawSolid(ga, s, k, a0, a1);
        if (a2 > 0){
          const z = ease(sub(a2, 0, 0.2)), tau = sub(a2, 0.2, 1);
          S(ga, "circle", { cx: Z[0], cy: Z[1], r: 16, fill: "none", stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "5 4", opacity: z });
          const zg = S(ga, "g", { opacity: z }), id = JY.uid("mc");
          S(zg, "circle", { cx: MC[0], cy: MC[1], r: MR * lerp(0.3, 1, z), fill: "bg", stroke: "ink", "stroke-width": 2.6 });
          const cp = S(S(zg, "defs", {}), "clipPath", { id }); S(cp, "circle", { cx: MC[0], cy: MC[1], r: MR - 1 });
          const pg = S(zg, "g", { "clip-path": `url(#${id})` });
          let pts, types, r;
          if (md === "gas"){ const sim = gasSim(hot); pts = gasAt(sim, tau); types = sim.types; r = sim.r; }
          else { const sim = swapSim(md, hot); pts = swapAt(sim, tau); types = sim.types; r = sim.r; }
          pts.forEach((p, i) => particle(pg, md, types[i], [MC[0] + p[0], MC[1] + p[1]], r));
          T(ga, MC[0], MC[1] - MR - 18, `放大后的${md === "solid" ? "原子" : "分子"}（温度${TN(P)}）`, { size: 20, anchor: "middle", fill: hot ? "key" : "main", weight: 600, opacity: z });
          const ly = MC[1] + MR + 36, lo = sub(a2, 0.15, 0.35), nm = MED[md];
          particle(ga, md, 0, [MC[0] - 150, ly - 6], 8, { opacity: lo }); T(ga, MC[0] - 134, ly, nm.A, { size: 18, opacity: lo });
          particle(ga, md, 1, [MC[0] + 30, ly - 6], 8, { opacity: lo }); T(ga, MC[0] + 46, ly, nm.B, { size: 18, opacity: lo });
        }
      }
      // 第二页：温度
      const page = (i, a) => s < i ? 0 : s === i ? sub(k, 0.15, 0.35) : s === i + 1 && i < 6 ? 1 - sub(k, 0, 0.2) : 0;
      if (a3 > 0 && page(3) > 0) pageTemp(S(g, "g", { opacity: page(3) }), s === 3 ? sub(k, 0.15, 1) : 1);
      if (a4 > 0 && page(4) > 0) pageGap(S(g, "g", { opacity: page(4) }), s === 4 ? sub(k, 0.15, 1) : 1);
      if (a5 > 0 && page(5) > 0) pageForce(S(g, "g", { opacity: page(5) }), s === 5 ? sub(k, 0.15, 1) : 1);
      if (a6 > 0) pageSum(S(g, "g", { opacity: sub(k, 0.15, 0.35) + (s > 6 ? 1 : 0) }), s === 6 ? sub(k, 0.15, 1) : 1);
    }
  };
})());
