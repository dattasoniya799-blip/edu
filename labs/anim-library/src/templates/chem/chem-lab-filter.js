/* 过滤：仪器 → 折滤纸 → 一贴 → 二低 → 三靠 → 倾倒过滤 → 检查滤液（规范操作或三种滤液浑浊的原因） */
JY.register((() => {
  const { S, T, ease, clamp, lerp, vis, sub, geo, seg, poly, dot, pulse, arrow } = JY;
  const FX = 430, RIM = 150, APX = 288, TN = Math.tan(Math.PI / 6), PT = 165, SB = 402; // 漏斗中心、口、锥顶、半顶角 30°、滤纸上沿、漏斗下端
  const BK = { x: 423, y: 380, w: 160, h: 168 }, BASE = 548, ROD = 230;               // 承接滤液的烧杯、铁架台底座、铁架台立杆
  const MUD = "#CDB37E", DIRT = "#8B6B3E";                                            // 浑浊液体、泥沙（表现物质本身的颜色）
  const GR = { tip: [456, 238], top: [490, 50] };                                     // 玻璃棒（三靠时的位置）
  const SPOUT = [483.7, 85], PB = { w: 84, h: 100 };                                  // 倾倒用的烧杯：嘴靠在玻璃棒上
  const LEVEL = { normal: 190, torn: 196, high: 158, dirty: 190 };
  const wallX = (y, sd) => FX + sd * (APX - y) * TN;
  const paperX = (y, sd) => FX + sd * Math.max(0, (APX - y) * TN - 2.6);
  const PAPEX = APX - 2.6 / TN;

  function clipHalf(pts, f){ const out = [];
    for (let i = 0; i < pts.length; i++){ const p = pts[i], q = pts[(i + 1) % pts.length], fp = f(p), fq = f(q);
      if (fp >= 0) out.push(p); if ((fp >= 0) !== (fq >= 0)){ const t = fp / (fp - fq); out.push(geo.lerp(p, q, t)); } }
    return out; }
  const areaOf = pts => pts.length < 3 ? 0 : geo.area(pts);
  function levelClip(poly0, frac){ const ys = poly0.map(p => p[1]), total = areaOf(poly0); let lo = Math.min(...ys), hi = Math.max(...ys);
    for (let i = 0; i < 36; i++){ const m = (lo + hi) / 2; areaOf(clipHalf(poly0, p => p[1] - m)) > frac * total ? lo = m : hi = m; }
    return clipHalf(poly0, p => p[1] - (lo + hi) / 2); }
  // 倾倒用的烧杯：嘴在 o，转 th 度（负数向左倾）
  function pbPts(o, th){ const r = geo.rad(th), c = Math.cos(r), s = Math.sin(r), W = (x, y) => [o[0] + x * c - y * s, o[1] + x * s + y * c];
    return { W, body: [W(0, 0), W(PB.w, 0), W(PB.w, PB.h), W(0, PB.h)] }; }
  function specks(g, pts, n, seed, r = 2.2, op = 1){
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const rnd = j => { const v = Math.sin(j * 12.9898 + seed * 78.233) * 43758.5453; return v - Math.floor(v); };
    let c = 0; for (let i = 0; i < n * 4 && c < n; i++){ const p = [lerp(x0, x1, rnd(2 * i + 1)), lerp(y0, y1, rnd(2 * i + 2))];
      if (inside(p, pts)){ S(g, "circle", { cx: p[0], cy: p[1], r, fill: DIRT, opacity: op }); c++; } } }
  function inside(p, pts){ let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++){ const a = pts[i], b = pts[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  function badge(g, x, y, n, op){ S(g, "circle", { cx: x, cy: y, r: 11, fill: "key", opacity: op }); T(g, x, y + 5.5, String(n), { size: 16, anchor: "middle", fill: "bg", weight: 600, halo: false, opacity: op }); }

  const CAUSE = { torn: "滤纸破损", high: "液面高于滤纸边缘", dirty: "仪器不干净" };
  return {
    id: "chem-lab-filter", subject: "化学", module: "实验基本操作", title: "过滤",
    desc: "过滤操作：认识仪器、折叠滤纸、一贴二低三靠、沿玻璃棒倾倒过滤；也可演示滤液仍浑浊的三种原因（滤纸破损、液面高于滤纸边缘、仪器不干净）。讲过滤操作或分析过滤失败原因时选它。",
    kps: ["过滤的操作（一贴、二低、三靠）", "玻璃棒的作用：引流", "滤纸的折叠方法", "过滤后滤液仍浑浊的原因", "混合物的分离（不溶性固体与液体）"],
    params: [
      { key: "show", label: "展示", values: ["normal", "torn", "high", "dirty"], names: ["规范操作", "滤液浑浊：滤纸破损", "滤液浑浊：液面高于滤纸边缘", "滤液浑浊：仪器不干净"] } ],
    presets: [
      { name: "规范操作", p: { show: "normal" } },
      { name: "滤液浑浊：滤纸破损", p: { show: "torn" } },
      { name: "滤液浑浊：液面高于滤纸边缘", p: { show: "high" } },
      { name: "滤液浑浊：仪器不干净", p: { show: "dirty" } } ],
    stepNames: ["认识仪器", "折叠滤纸", "一贴", "二低", "三靠", "倾倒过滤", "检查滤液"],
    caption(P, s){
      const m = P.show;
      switch (s){
        case 0: return `过滤用到：铁架台（带铁圈）、漏斗、滤纸、烧杯、玻璃棒。过滤能把<b>不溶性固体与液体</b>分开。`;
        case 1: return `取一张圆形滤纸，<b>对折两次</b>，再打开成圆锥形：一边是三层，另一边是一层。`;
        case 2: return `<b>一贴</b>：滤纸放进漏斗，用少量水润湿，使它<b>紧贴漏斗内壁</b>，中间不留气泡（否则过滤很慢）。`;
        case 3: return `<b>二低</b>：滤纸边缘<b>低于漏斗口</b>；液面<b>低于滤纸边缘</b>，防止液体从滤纸和漏斗壁之间流下。`;
        case 4: return `<b>三靠</b>：烧杯口紧靠玻璃棒；玻璃棒下端轻靠三层滤纸处（防戳破）；漏斗下端紧靠烧杯内壁（防溅出）。`;
        case 5: return m === "normal" ? `沿玻璃棒慢慢倾倒，<b>玻璃棒起引流作用</b>。不溶物留在滤纸上，滤液沿烧杯内壁流下。`
          : m === "torn" ? `滤纸<b>破了</b>：浑浊的液体从破口直接流进漏斗颈，没有经过滤纸过滤。`
          : m === "high" ? `倒得太快太多，<b>液面高于滤纸边缘</b>：浑浊液体从滤纸和漏斗壁之间流了下去。`
          : `过滤操作正确，但<b>承接滤液的烧杯不干净</b>，滤液流进去又变浑浊了。`;
        default: return m === "normal" ? `滤液<b>澄清</b>，不溶物留在滤纸上。过滤的操作要点：<b>一贴、二低、三靠</b>。`
          : `滤液仍浑浊，这里是因为${CAUSE[m]}。应<b>查明原因，再过滤一次</b>。`;
      }
    },
    draw(g, P, s, k){
      const m = P.show, bad = m !== "normal", a = [0, 1, 2, 3, 4, 5, 6].map(i => vis(s, k, i));
      T(g, 24, 38, "过滤", { size: 27, fill: "main", weight: 600, halo: false });

      // ---- 铁架台、铁圈 ----
      S(g, "rect", { x: 196, y: BASE, width: 410, height: 12, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2 });
      S(g, "line", { x1: ROD, y1: BASE, x2: ROD, y2: 64, stroke: "ink", "stroke-width": 5, "stroke-linecap": "round" });
      const ringY = 193, ringR = wallX(ringY, 1) - FX;
      S(g, "line", { x1: ROD, y1: ringY, x2: FX - ringR, y2: ringY, stroke: "ink", "stroke-width": 4 });
      S(g, "rect", { x: ROD - 8, y: ringY - 8, width: 16, height: 16, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.8 });

      // ---- 承接滤液的烧杯 ----
      const bkIn = [[BK.x + 2, BK.y + 6], [BK.x + BK.w - 2, BK.y + 6], [BK.x + BK.w - 2, BASE - 2], [BK.x + 2, BASE - 2]];
      const a5 = a[5], filt = s < 5 ? 0 : s === 5 ? ease(sub(k, 0.3, 1)) : 1;
      if (filt > 0){ const top = BASE - 2 - 44 * filt, pts = [[BK.x + 2, top], [BK.x + BK.w - 2, top], [BK.x + BK.w - 2, BASE - 2], [BK.x + 2, BASE - 2]];
        poly(g, pts, { fill: bad ? MUD : "liquid", stroke: "none", opacity: bad ? 0.8 : 1 });
        if (bad) specks(g, pts, 14, 0.13, 1.8); }
      if (m === "dirty" && a5 > 0) specks(g, [[BK.x + 6, BASE - 16], [BK.x + BK.w - 6, BASE - 16], [BK.x + BK.w - 6, BASE - 3], [BK.x + 6, BASE - 3]], 12, 0.41, 2.4, sub(a5, 0, 0.2));
      S(g, "path", { d: `M${BK.x - 6} ${BK.y - 4} Q${BK.x} ${BK.y - 2} ${BK.x} ${BK.y + 6} L${BK.x} ${BASE} L${BK.x + BK.w} ${BASE} L${BK.x + BK.w} ${BK.y}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
      void bkIn;

      // ---- 漏斗里的液体 ----
      const lev = LEVEL[m], fl = s < 5 ? 0 : s === 5 ? ease(sub(k, 0.12, 0.55)) : 1, yL = lerp(PAPEX, lev, fl);
      if (fl > 0){
        if (m === "high" && yL < PT + 4){
          const cone = [[wallX(yL, -1), yL], [wallX(yL, 1), yL], [FX + 5, APX - 5 / TN], [FX - 5, APX - 5 / TN]];
          poly(g, cone, { fill: MUD, stroke: "none" }); specks(g, cone, 18, 0.27);
        } else { const tri = [[paperX(yL, -1), yL], [paperX(yL, 1), yL], [FX, PAPEX]]; poly(g, tri, { fill: MUD, stroke: "none" }); specks(g, tri, 14, 0.27); }
        // 漏斗颈里的液体
        S(g, "rect", { x: FX - 3, y: APX - 6, width: 6, height: SB - APX + 2, fill: bad && m !== "dirty" ? MUD : "liquid", opacity: fl });
      }
      // 滤纸上的不溶物
      if (fl > 0 && m !== "torn"){ const tri = [[paperX(268, -1), 268], [paperX(268, 1), 268], [FX, PAPEX]]; specks(g, tri, 10, 0.6, 2.3, fl); }

      // ---- 漏斗 ----
      const neck = APX - 5 / TN;
      S(g, "path", { d: `M${wallX(RIM, -1) - 6} ${RIM - 5} L${wallX(RIM, -1)} ${RIM} L${FX - 5} ${neck} L${FX - 5} ${SB + 4}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
      S(g, "path", { d: `M${wallX(RIM, 1) + 6} ${RIM - 5} L${wallX(RIM, 1)} ${RIM} L${FX + 5} ${neck} L${FX + 5} ${SB - 8}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
      S(g, "line", { x1: FX - 5, y1: SB + 4, x2: FX + 5, y2: SB - 8, stroke: "ink", "stroke-width": 2 });
      S(g, "ellipse", { cx: FX, cy: ringY, rx: ringR + 3, ry: 5, fill: "none", stroke: "ink", "stroke-width": 3 });

      // ---- 滤纸：第 2 步折叠，第 3 步放进漏斗 ----
      const DC = [120, 175], DR = 70;                         // 折叠演示的位置、滤纸半径
      const inF = s < 2 ? 0 : s === 2 ? ease(sub(k, 0, 0.5)) : 1;
      if (inF < 1){
        const f = a[1], op = 1 - inF;
        const gg = S(g, "g", { opacity: op });
        if (f < 0.66){
          const t1 = ease(sub(f, 0.1, 0.33)), t2 = ease(sub(f, 0.4, 0.62));
          // 上半圆（第二次对折时右半边翻到左边）
          const half = (sx, sy, clipRight) => { const pts = []; for (let i = 0; i <= 24; i++){ const t = Math.PI + Math.PI * i / 24; pts.push([DC[0] + DR * Math.cos(t) * sx, DC[1] + DR * Math.sin(t) * sy]); }
            return clipRight ? clipHalf([...pts], p => DC[0] - p[0] + 0.01) : pts; };
          if (t1 <= 0) poly(gg, [...half(1, 1), ...half(1, -1).reverse()], { fill: "bg", stroke: "ink", width: 1.8 });
          else if (t2 <= 0){ poly(gg, half(1, 1), { fill: "bg", stroke: "ink", width: 1.8 }); poly(gg, half(1, -(1 - 2 * t1)), { fill: t1 > 0.5 ? "soft" : "bg", stroke: "ink", width: 1.8 }); }
          else { const L = clipHalf(half(1, 1), p => DC[0] - p[0] + 0.01), R = clipHalf(half(1, 1), p => p[0] - DC[0] + 0.01);
            poly(gg, L, { fill: "soft", stroke: "ink", width: 1.8 }); poly(gg, R.map(p => [DC[0] + (p[0] - DC[0]) * (1 - 2 * t2), p[1]]), { fill: t2 > 0.5 ? "soft" : "bg", stroke: "ink", width: 1.8 }); }
          const lab = f < 0.36 ? "对折" : "再对折";
          T(g, DC[0], DC[1] + DR + 30, f < 0.08 ? (s === 0 ? "滤纸" : "圆形滤纸") : lab, { size: 18, anchor: "middle", fill: s === 0 ? "aux" : "ink", opacity: op * (f > 0 ? 1 : a[0]) });
        } else {
          // 打开成圆锥（正面看是倒三角形），随后移入漏斗
          const t = ease(sub(f, 0.66, 0.86)), w = DR / 2 * t + 4, h = DR * 0.866;
          const C0 = [DC[0], DC[1] - 10], sc = lerp(1, (PAPEX - PT) / h, inF), C = geo.lerp(C0, [FX, PT], inF);
          const cg = S(gg, "g", { transform: `translate(${C[0]} ${C[1]}) scale(${sc})` });
          poly(cg, [[-w, 0], [w, 0], [0, h]], { fill: "bg", stroke: "ink", width: 1.8 / sc });
          [1, 2].forEach(i => S(cg, "line", { x1: w - i * 3, y1: 0, x2: 0, y2: h - i * 2, stroke: "ink", "stroke-width": 1.2 / sc }));
          T(g, DC[0], DC[1] + DR + 30, "打开成圆锥形", { size: 18, anchor: "middle", opacity: op * sub(f, 0.7, 0.9) });
        }
      }
      if (inF > 0.98){
        const torn = m === "torn" && a5 > 0;
        poly(g, [[paperX(PT, -1), PT], [paperX(PT, 1), PT], [FX, PAPEX]], { fill: "none", stroke: "ink", width: 1.6 });
        [1, 2].forEach(i => seg(g, [paperX(PT, 1) - i * 2.6, PT + 1], [FX + 0.5, PAPEX - i * 1.5], { color: "ink", width: 1.1 }));
        if (torn){ const y0 = 246, x0 = paperX(y0, -1), op = sub(a5, 0, 0.2);
          poly(g, [[x0 - 1, y0 - 9], [x0 + 6, y0 - 3], [x0 + 1, y0 + 1], [x0 + 7, y0 + 6], [x0 - 1, y0 + 12]], { fill: "bg", stroke: "key", width: 2, opacity: op });
          if (a5 > 0.3){ for (let i = 0; i < 3; i++){ const ph = (k * 2 + i / 3) % 1; S(g, "circle", { cx: lerp(x0 + 1, FX - 1, ph), cy: lerp(y0 + 4, APX + 30, ph), r: 2.3, fill: DIRT, opacity: s === 5 ? 1 : 0 }); } }
          T(g, x0 - 14, y0 + 8, "滤纸破损", { size: 18, anchor: "end", fill: "key", weight: 600, opacity: op }); }
      }
      // 一层 / 三层
      const lo = a[1] > 0.9 ? (s === 1 ? sub(k, 0.9, 1) : 1) : 0;
      if (inF > 0.98 && lo > 0){ T(g, wallX(274, -1) - 12, 280, "一层", { size: 17, anchor: "end", fill: "aux", opacity: lo }); T(g, wallX(274, 1) + 12, 280, "三层", { size: 17, fill: "aux", opacity: lo }); }
      else if (s === 1 && lo > 0){ T(g, DC[0] - DR / 2 - 14, DC[1] + 8, "一层", { size: 17, anchor: "end", fill: "aux", opacity: lo }); T(g, DC[0] + DR / 2 + 14, DC[1] + 8, "三层", { size: 17, fill: "aux", opacity: lo }); }

      // ---- 一贴 ----
      if (a[2] > 0){
        const bub = s === 2 ? 1 - sub(k, 0.6, 0.9) : 0;
        if (s === 2 && bub > 0 && k > 0.5) S(g, "ellipse", { cx: wallX(232, -1) + 6, cy: 232, rx: 5 * bub, ry: 9 * bub, fill: "bg", stroke: "main", "stroke-width": 1.6 });
        const op = sub(a[2], 0.55, 0.9);
        T(g, wallX(225, -1) - 16, 230, "一贴：紧贴内壁", { size: 18, anchor: "end", fill: s === 2 ? "key" : "ink", weight: 600, opacity: op * (m === "torn" && a5 > 0 ? 0 : 1) });
      }
      // ---- 二低 ----
      if (a[3] > 0){
        const op1 = sub(a[3], 0, 0.45), op2 = sub(a[3], 0.45, 0.9), xr = 530, c = s === 3 ? "key" : "ink";
        seg(g, [wallX(RIM, 1) + 4, RIM], [xr + 8, RIM], { color: "aux", width: 1.6, dash: "4 4", opacity: op1 });
        seg(g, [paperX(PT, 1), PT], [xr + 8, PT], { color: "aux", width: 1.6, dash: "4 4", opacity: op1 });
        T(g, xr + 16, PT + 2, "二低：滤纸边缘低于漏斗口", { size: 17, fill: c, weight: 600, opacity: op1 });
        seg(g, [paperX(185, 1), 185], [xr + 8, 185], { color: "main", width: 1.8, dash: "6 4", opacity: op2 });
        const hi = m === "high" && a5 > 0.3;
        T(g, xr + 16, 192, "液面低于滤纸边缘" + (hi ? " ✗" : ""), { size: 17, fill: hi ? "key" : c, weight: 600, opacity: op2 });
        seg(g, [paperX(185, -1), 185], [paperX(185, 1), 185], { color: "main", width: 1.8, dash: "6 4", opacity: op2 * (1 - fl) });
      }

      // ---- 玻璃棒与倾倒用的烧杯 ----
      const mv = s < 4 ? 0 : s === 4 ? ease(sub(k, 0, 0.45)) : 1;
      const rodA = geo.lerp([660, 300], GR.top, mv), rodB = geo.lerp([660 + geo.dist(GR.tip, GR.top), 300], GR.tip, mv);
      const sp = geo.lerp([700, 330], SPOUT, mv), th = lerp(0, -60, mv);
      const pb = pbPts(sp, th);
      const vol = s < 5 ? 0.3 : s === 5 ? lerp(0.3, 0.08, ease(sub(k, 0.05, 0.9))) : 0.08;
      const lq = levelClip(pb.body, vol);
      poly(g, lq, { fill: MUD, stroke: "none" }); specks(g, lq, 10, 0.77);
      poly(g, [pb.body[0], pb.body[3], pb.body[2], pb.body[1]], { fill: "none", stroke: "ink", width: 2.6, close: false });
      S(g, "path", { d: `M${pb.W(0, 0)[0]} ${pb.W(0, 0)[1]} L${pb.W(-7, -4)[0]} ${pb.W(-7, -4)[1]}`, stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
      // 液流：沿玻璃棒流下
      if (s === 5 && k > 0.04 && k < 0.92){ seg(g, SPOUT, [GR.tip[0] - 3, GR.tip[1]], { color: MUD, width: 4 }); }
      // 滤液沿烧杯内壁流下
      if (s === 5 && k > 0.2 && k < 0.95){ const c = bad && m !== "dirty" ? MUD : "main"; seg(g, [BK.x + 3, SB + 2], [BK.x + 3, BASE - 2 - 44 * filt], { color: c, width: 3 }); }
      S(g, "line", { x1: rodA[0], y1: rodA[1], x2: rodB[0], y2: rodB[1], stroke: "ink", "stroke-width": 7, "stroke-linecap": "round" });
      S(g, "line", { x1: rodA[0], y1: rodA[1], x2: rodB[0], y2: rodB[1], stroke: "bg", "stroke-width": 3.4, "stroke-linecap": "round" });

      // ---- 仪器名称 ----
      const n0 = a[0];
      T(g, ROD - 12, 470, "铁架台", { size: 18, anchor: "end", fill: "aux", opacity: n0 });
      T(g, wallX(RIM, -1) - 14, RIM + 4, "漏斗", { size: 18, anchor: "end", fill: "aux", opacity: n0 });
      T(g, BK.x + BK.w + 12, 470, "烧杯", { size: 18, fill: "aux", opacity: n0 });
      const n1 = 1 - mv;
      if (n1 > 0){ T(g, 660 + geo.dist(GR.tip, GR.top) / 2, 286, "玻璃棒", { size: 18, anchor: "middle", fill: "aux", opacity: n0 * n1 });
        T(g, 742, 452, "待过滤的浑浊液体", { size: 18, anchor: "middle", fill: "aux", opacity: n0 * n1 });
      }

      // ---- 三靠 ----
      if (a[4] > 0){
        const c = s === 4 ? "key" : "ink";
        const pts = [[SPOUT, [SPOUT[0] - 22, SPOUT[1]], "烧杯口紧靠玻璃棒", "end", -36], [GR.tip, [GR.tip[0] + 30, GR.tip[1] + 6], "玻璃棒轻靠三层滤纸处", "start", 18], [[FX - 5, SB + 2], [FX - 24, SB + 6], "漏斗下端紧靠|烧杯内壁", "end", -18]];
        pts.forEach(([p, b, t, an, dx], i) => { const op = sub(a[4], 0.45 + i * 0.15, 0.6 + i * 0.15); if (op <= 0) return;
          if (s === 4) pulse(g, p, sub(a[4], 0.45 + i * 0.15, 0.75 + i * 0.15), "key", 6);
          badge(g, b[0] + (an === "end" ? 0 : 0), b[1] - 6, i + 1, op);
          t.split("|").forEach((tt, j) => T(g, b[0] + dx, b[1] + j * 22, tt, { size: 17, anchor: an, fill: c, weight: 600, opacity: op })); });
      }

      // ---- 检查滤液 ----
      if (a[6] > 0){
        const op = sub(a[6], 0, 0.5), y0 = 344, x0 = 640, w = 296;
        if (bad) pulse(g, [BK.x + BK.w / 2, BASE - 22], sub(a[6], 0, 0.6), "key", 14);
        const gg = S(g, "g", { opacity: op });
        S(gg, "rect", { x: x0, y: y0, width: w, height: 214, rx: 10, fill: "soft" });
        if (!bad){
          T(gg, x0 + 18, y0 + 40, "滤液澄清", { size: 24, fill: "ok", weight: 600, halo: false });
          ["一贴：滤纸紧贴漏斗内壁", "二低：滤纸边缘低于漏斗口，", "　　　液面低于滤纸边缘", "三靠：烧杯口、玻璃棒、", "　　　漏斗下端三处紧靠"].forEach((t, i) => T(gg, x0 + 18, y0 + 80 + i * 28, t, { size: 18, halo: false }));
        } else {
          T(gg, x0 + 18, y0 + 40, "滤液仍浑浊", { size: 24, fill: "key", weight: 600, halo: false });
          T(gg, x0 + 18, y0 + 74, "可能的原因：", { size: 18, halo: false });
          ["torn", "high", "dirty"].forEach((c, i) => { const cur = c === m;
            T(gg, x0 + 30, y0 + 104 + i * 28, "· " + CAUSE[c] + (cur ? "（本次）" : ""), { size: 18, fill: cur ? "key" : "ink", weight: cur ? 600 : 400, halo: false }); });
          T(gg, x0 + 18, y0 + 196, "处理：查明原因，再过滤一次", { size: 18, fill: "main", weight: 600, halo: false });
        }
      }
    }
  };
})());
