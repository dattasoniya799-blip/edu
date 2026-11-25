/* 铁的冶炼：实验室里一氧化碳还原氧化铁 / 工业上高炉炼铁。两种情形共用步骤名 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, pulse, uid } = JY;
  // 物质本身的颜色（允许写色值，都配 ink 描边）
  const RED = "#A3402A", BLACK = "#2B2B2B", MILK = "#EEF1F2", IRON = "#E8782E", SLAG = "#C9A35E", COKE = "#6E6E6E", LIME = "#D9D5CB";
  const ORE = { Fe2O3: { f: "Fe_{2}O_{3}", h: "Fe<sub>2</sub>O<sub>3</sub>", name: "赤铁矿", col: RED, eq: [["3CO", "Fe_{2}O_{3}"], ["2Fe", "3CO_{2}"]] },
    Fe3O4: { f: "Fe_{3}O_{4}", h: "Fe<sub>3</sub>O<sub>4</sub>", name: "磁铁矿", col: BLACK, eq: [["4CO", "Fe_{3}O_{4}"], ["3Fe", "4CO_{2}"]] } };

  /* 化学方程式：等号是两条线，条件写在上面；anchor: "middle" 以 x 为中心，"start" 从 x 开始 */
  function equation(g, x0, y, L, R, cond, o = {}){
    const size = o.size || 26, fill = o.fill || "ink", gg = S(g, "g", { opacity: o.opacity }); let x = 0;
    const put = (s, sz, w) => { const t = T(gg, x, y, s, { size: sz, weight: w, fill, halo: false }); x += t.getComputedTextLength(); };
    const side = arr => arr.forEach((m, i) => { if (i){ x += size * 0.3; put("+", size * 0.9, 400); x += size * 0.3; } put(m, size, 600); });
    side(L); x += size * 0.35;
    const ew = Math.max(size * 1.6, cond ? cond.length * size * 0.62 + 12 : 0);
    S(gg, "line", { x1: x, y1: y - size * 0.42, x2: x + ew, y2: y - size * 0.42, stroke: fill, "stroke-width": 2.2 });
    S(gg, "line", { x1: x, y1: y - size * 0.2, x2: x + ew, y2: y - size * 0.2, stroke: fill, "stroke-width": 2.2 });
    if (cond) T(gg, x + ew / 2, y - size * 0.6, cond, { size: Math.max(15, size * 0.6), anchor: "middle", fill, halo: false });
    x += ew + size * 0.35; side(R);
    gg.setAttribute("transform", `translate(${o.anchor === "start" ? x0 : x0 - x / 2},0)`);
    return x;
  }
  function flame(g, cx, by, w, h, o = {}){
    if (h < 1) return;
    const f = 1 + 0.06 * Math.sin((o.t || 0) * 40), H = h * f;
    S(g, "path", { d: `M${cx} ${by - H} C${cx + w * 0.55} ${by - H * 0.62} ${cx + w * 1.15} ${by - H * 0.32} ${cx + w * 0.8} ${by - 3} Q${cx} ${by + 4} ${cx - w * 0.8} ${by - 3} C${cx - w * 1.15} ${by - H * 0.32} ${cx - w * 0.55} ${by - H * 0.62} ${cx} ${by - H}Z`,
      fill: o.fillS || "keyS", stroke: o.col || "key", "stroke-width": 2, opacity: o.opacity });
    S(g, "path", { d: `M${cx} ${by - H * 0.5} C${cx + w * 0.4} ${by - H * 0.3} ${cx + w * 0.45} ${by - 7} ${cx} ${by - 4} C${cx - w * 0.45} ${by - 7} ${cx - w * 0.4} ${by - H * 0.3} ${cx} ${by - H * 0.5}Z`,
      fill: o.col || "key", opacity: (o.opacity == null ? 1 : o.opacity) * 0.75 });
  }
  /* 沿折线 pts 距起点 d 处的点；超出返回 null */
  function along(pts, d){
    for (let i = 0; i + 1 < pts.length; i++){ const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d <= l) return [lerp(a[0], b[0], d / l), lerp(a[1], b[1], d / l)]; d -= l; }
    return null;
  }
  const plen = pts => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
  /* 导管：两条细线画出的管子（用粗线 + 底色细线） */
  function pipe(g, pts, o = {}){
    const d = "M" + pts.map(p => p[0] + " " + p[1]).join(" L");
    S(g, "path", { d, fill: "none", stroke: "ink", "stroke-width": o.w || 9, "stroke-linejoin": "round", "stroke-linecap": "butt", opacity: o.opacity });
    S(g, "path", { d, fill: "none", stroke: "bg", "stroke-width": (o.w || 9) - 4, "stroke-linejoin": "round", "stroke-linecap": "butt", opacity: o.opacity });
  }
  const tubePath = (x, top, bot, w) => `M${x - w / 2} ${top} L${x - w / 2} ${bot - w / 2} A${w / 2} ${w / 2} 0 0 0 ${x + w / 2} ${bot - w / 2} L${x + w / 2} ${top}`;

  /* ================= 实验室 ================= */
  const GY = 190, GX0 = 150, GX1 = 470, GH = 40;               // 硬质玻璃管
  const LX = 310, LT = 258;                                     // 酒精喷灯
  const WX = 560, WT = 284, WB = 482, WW = 56, WL = 372;        // 石灰水试管
  const AX = 822;                                               // 尾部酒精灯
  function labPaths(P){
    const a = [[34, GY], [GX1 + 4, GY], [WX - 12, GY], [WX - 12, 452]];
    const b = P.tail === "balloon" ? [[WX + 14, WL - 4], [WX + 14, 240], [742, 240]] : [[WX + 14, WL - 4], [WX + 14, 240], [736, 240], [736, 330], [790, 330]];
    return { a, b };
  }
  function drawLab(g, P, s, k){
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
    T(g, 24, 38, "一氧化碳还原氧化铁", { size: 27, fill: "main", weight: 600, halo: false });
    const pth = labPaths(P);
    const app = S(g, "g", { opacity: easeOut(sub(a0, 0, 0.6)) });
    // 导管
    pipe(app, [[30, GY], [GX0 + 22, GY]]);
    pipe(app, [[GX1 - 22, GY], [WX - 12, GY], [WX - 12, 452]]);
    pipe(app, P.tail === "balloon" ? [[WX + 14, WT + 4], [WX + 14, 240], [744, 240]] : [[WX + 14, WT + 4], [WX + 14, 240], [736, 240], [736, 330], [792, 330]]);
    // 石灰水试管
    const cid = uid("lw"), cp = S(S(app, "defs", {}), "clipPath", { id: cid }); S(cp, "path", { d: tubePath(WX, WT, WB, WW) + "Z" });
    const liq = S(app, "g", { "clip-path": `url(#${cid})` });
    S(liq, "rect", { x: WX - WW, y: WL, width: WW * 2, height: WB - WL + 4, fill: "liquid", opacity: 0.6 });
    const turb = ease(sub(a3, 0, 0.8));
    if (turb > 0){ S(liq, "rect", { x: WX - WW, y: WL, width: WW * 2, height: WB - WL + 4, fill: MILK, opacity: 0.85 * turb });
      for (let i = 0; i < 26; i++){ const px = WX - WW / 2 + 5 + ((i * 37) % 46), py = WL + 8 + ((i * 53) % (WB - WL - 14));
        S(liq, "circle", { cx: px, cy: py, r: 1.8, fill: "aux", opacity: turb }); } }
    pipe(app, [[WX - 12, WT + 4], [WX - 12, 452]]);
    S(app, "path", { d: tubePath(WX, WT, WB, WW), fill: "none", stroke: "ink", "stroke-width": 2.6 });
    S(app, "rect", { x: WX - WW / 2 - 4, y: WT - 12, width: WW + 8, height: 22, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2 });
    pipe(app, [[WX - 12, WT - 20], [WX - 12, WT + 14]]); pipe(app, [[WX + 14, WT - 20], [WX + 14, WT + 14]]);
    T(app, WX, WB + 28, "澄清石灰水", { size: 18, anchor: "middle" });
    // 硬质玻璃管与粉末
    const pw = ease(sub(a2, 0.15, 0.9));
    S(app, "path", { d: `M${LX - 62} ${GY + GH / 2 - 2} Q${LX - 50} ${GY + 4} ${LX} ${GY + 3} Q${LX + 50} ${GY + 4} ${LX + 62} ${GY + GH / 2 - 2}Z`, fill: RED, stroke: "ink", "stroke-width": 1.4 });
    if (pw > 0) S(app, "path", { d: `M${LX - 62} ${GY + GH / 2 - 2} Q${LX - 50} ${GY + 4} ${LX} ${GY + 3} Q${LX + 50} ${GY + 4} ${LX + 62} ${GY + GH / 2 - 2}Z`, fill: BLACK, opacity: pw });
    S(app, "rect", { x: GX0, y: GY - GH / 2, width: GX1 - GX0, height: GH, rx: 6, fill: "none", stroke: "ink", "stroke-width": 2.6 });
    S(app, "rect", { x: GX0 - 10, y: GY - GH / 2 + 2, width: 24, height: GH - 4, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2 });
    S(app, "rect", { x: GX1 - 14, y: GY - GH / 2 + 2, width: 24, height: GH - 4, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2 });
    pipe(app, [[GX0 - 14, GY], [GX0 + 22, GY]]); pipe(app, [[GX1 - 22, GY], [GX1 + 16, GY]]);
    const swap = sub(a2, 0.4, 0.9);
    T(app, LX, GY - GH / 2 - 16, "Fe_{2}O_{3}（红棕色）", { size: 19, anchor: "middle", opacity: 1 - swap });
    T(app, 46, GY - 16, "CO", { size: 21, weight: 600, fill: "main" });
    // 酒精喷灯
    S(app, "rect", { x: LX - 9, y: LT, width: 18, height: 110, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
    S(app, "path", { d: `M${LX - 40} ${LT + 140} L${LX - 26} ${LT + 104} L${LX + 26} ${LT + 104} L${LX + 40} ${LT + 140}Z`, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
    T(app, LX - 52, LT + 132, "酒精喷灯", { size: 18, anchor: "end" });
    // 尾部
    if (P.tail === "balloon"){
      const r = 9 + 27 * clamp((s - 1 + k) / 5, 0, 1) * (s >= 1 ? 1 : 0);
      S(app, "ellipse", { cx: 746 + r * 1.05, cy: 240, rx: r * 1.1, ry: r, fill: "keyS", stroke: "key", "stroke-width": 2.2 });
      S(app, "rect", { x: 738, y: 233, width: 10, height: 14, fill: "key" });
      T(app, 790, 302, "气球", { size: 18, anchor: "middle" });
    } else {
      S(app, "path", { d: `M${AX - 32} 440 Q${AX - 40} 384 ${AX - 12} 374 L${AX + 12} 374 Q${AX + 40} 384 ${AX + 32} 440Z`, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
      S(app, "rect", { x: AX - 8, y: 362, width: 16, height: 13, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
      S(app, "line", { x1: AX, y1: 362, x2: AX, y2: 352, stroke: "ink", "stroke-width": 2 });
      flame(app, AX, 352, 13, 44, { t: k });
      T(app, AX, 466, "酒精灯", { size: 18, anchor: "middle" });
    }
    // 第 2 步起：一氧化碳流动
    if (a1 > 0){
      const la = plen(pth.a), lb = plen(pth.b), reach = s === 1 ? easeOut(k) * 1.15 : 2, ph = (s * 0.37 + k * 1.1) % 1;
      const gg = S(g, "g", {});
      for (let d = ph * 34; d < la; d += 34){ if (d > reach * la) break; const p = along(pth.a, d); if (p) S(gg, "circle", { cx: p[0], cy: p[1], r: 3.6, fill: "main" }); }
      if (reach > 1){ for (let i = 0; i < 4; i++){ const t = (ph + i / 4) % 1; S(gg, "circle", { cx: WX - 12 + Math.sin((t + i) * 9) * 4, cy: lerp(454, WL + 4, t), r: 4.2, fill: "none", stroke: "main", "stroke-width": 1.8 }); }
        for (let d = ph * 34; d < lb; d += 34){ if (d > (reach - 1) * 1.6 * lb) break; const p = along(pth.b, d); if (p) S(gg, "circle", { cx: p[0], cy: p[1], r: 3.6, fill: "main" }); } }
      // 尾气被点燃：管口蓝色火焰
      if (P.tail !== "balloon" && reach > 1.3){ const op = s === 1 ? sub(k, 0.75, 1) : 1;
        S(g, "path", { d: `M792 323 Q812 318 826 330 Q812 342 792 337Z`, fill: "mainS", stroke: "main", "stroke-width": 1.8, opacity: op }); }
    }
    // 第 3 步：喷灯加热（第 6 步熄灭）
    const heat = a2 > 0 ? (s < 5 ? 1 : 1 - ease(sub(a5, 0, 0.4))) : 0;
    if (heat > 0) flame(g, LX, LT, 17, (LT - (GY + GH / 2 + 4)) * easeOut(s === 2 ? sub(k, 0, 0.3) : 1) * heat, { t: k });
    if (a2 > 0) T(g, LX, GY - GH / 2 - 16, "Fe_{2}O_{3}：红棕色 → 黑色", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(a2, 0.4, 0.9) });
    // 第 4 步：石灰水变浑浊
    if (a3 > 0) T(g, WX + WW / 2 + 12, 430, "变浑浊", { size: 20, fill: "key", weight: 600, opacity: sub(a3, 0.4, 0.9) });
    // 第 5 步：尾气处理
    if (a4 > 0){ const tx = P.tail === "balloon" ? 790 : AX;
      T(g, tx, P.tail === "balloon" ? 182 : 498, P.tail === "balloon" ? "尾气处理：气球收集" : "尾气处理：点燃", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.3, 0.8) });
      if (s === 4) pulse(g, P.tail === "balloon" ? [790, 240] : [806, 330], sub(k, 0, 0.6), "key", 22); }
    // 第 6 步：停止加热
    if (a5 > 0) T(g, LX + 30, LT + 20, "已停止加热", { size: 18, fill: "aux", opacity: sub(a5, 0.3, 0.8) });
    // 下方说明：一步一条，下一步淡出
    const note = (i, fn) => { const o = vis(s, k, i) * (1 - vis(s, k, i + 1)); if (o > 0.001) fn(S(g, "g", { opacity: o })); };
    note(1, gg => { T(gg, 480, 540, "先通 CO，后加热", { size: 23, anchor: "middle", fill: "key", weight: 600, halo: false });
      T(gg, 480, 572, "排尽装置内的空气，防止 CO 与空气混合加热时发生爆炸", { size: 18, anchor: "middle", halo: false }); });
    note(2, gg => T(gg, 480, 556, "红棕色的氧化铁粉末逐渐变成黑色（铁粉）", { size: 22, anchor: "middle", fill: "key", weight: 600, halo: false }));
    note(3, gg => equation(gg, 480, 562, ["CO_{2}", "Ca(OH)_{2}"], ["CaCO_{3}↓", "H_{2}O"], null, { size: 25 }));
    note(4, gg => { if (P.tail === "balloon") T(gg, 480, 556, "CO 有毒，用气球把尾气收集起来，防止污染空气", { size: 21, anchor: "middle", weight: 600, halo: false });
      else equation(gg, 480, 562, ["2CO", "O_{2}"], ["2CO_{2}"], "点燃", { size: 25 }); });
    note(5, gg => { T(gg, 480, 540, "先停止加热，继续通 CO 至玻璃管冷却", { size: 23, anchor: "middle", fill: "key", weight: 600, halo: false });
      T(gg, 480, 572, "防止生成的铁在高温下重新被氧化，也防止石灰水倒吸", { size: 18, anchor: "middle", halo: false }); });
    if (a6 > 0) equation(g, 480, 566, ORE.Fe2O3.eq[0], ORE.Fe2O3.eq[1], "高温", { size: 29, fill: "ok", opacity: sub(a6, 0.2, 0.8) });
  }

  /* ================= 高炉 ================= */
  const FX = 320, PROF = [[92, 58], [150, 70], [290, 122], [352, 122], [440, 92], [522, 92]], WALL = 18;
  const halfAt = y => { for (let i = 0; i + 1 < PROF.length; i++){ const [y0, w0] = PROF[i], [y1, w1] = PROF[i + 1]; if (y <= y1) return lerp(w0, w1, clamp((y - y0) / (y1 - y0), 0, 1)); } return PROF[PROF.length - 1][1]; };
  /* 焦炭画成不规则的多边形块，和圆形的矿石区分开 */
  const lump = (g, x, y, r, col, op) => S(g, "polygon", { points: [0, 1, 2, 3, 4, 5].map(t => { const a = t * Math.PI / 3 + 0.3, rr = r * (t % 2 ? 0.8 : 1);
    return (x + rr * Math.cos(a)).toFixed(1) + "," + (y + rr * Math.sin(a)).toFixed(1); }).join(" "), fill: col, stroke: "ink", "stroke-width": 1, opacity: op });
  const IRON_T = 494, SLAG_T = 466, BOT = 522;
  function drawFurnace(g, P, s, k){
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6), ore = ORE[P.ore];
    T(g, 24, 38, "高炉炼铁", { size: 27, fill: "main", weight: 600, halo: false });
    const inner = [...PROF.map(([y, w]) => [FX - w, y]), ...PROF.slice().reverse().map(([y, w]) => [FX + w, y])];
    const outer = [...PROF.map(([y, w], i) => [FX - w - WALL, i === 0 ? y - 8 : i === PROF.length - 1 ? y + WALL : y]), ...PROF.slice().reverse().map(([y, w], i) => [FX + w + WALL, i === 0 ? y + WALL : i === PROF.length - 1 ? y - 8 : y])];
    const pts = p => p.map(q => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" ");
    const fur = S(g, "g", { opacity: easeOut(sub(a0, 0, 0.5)) });
    S(fur, "polygon", { points: pts(outer), fill: "shade", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
    S(fur, "polygon", { points: pts(inner), fill: "soft", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
    const cid = uid("fu"), cp = S(S(fur, "defs", {}), "clipPath", { id: cid }); S(cp, "polygon", { points: pts(inner) });
    const inside = S(fur, "g", { "clip-path": `url(#${cid})` });
    // 炉料：铁矿石、焦炭、石灰石小块，从上往下铺满炉身（下部燃烧区留空）
    const fillT = sub(a0, 0.3, 1);
    for (let r = 0; r < 12; r++) for (let c = -6; c <= 6; c++){
      const y = 104 + r * 25 + ((c + 7) % 2) * 9, x = FX + c * 20 + ((r * 7) % 3 - 1) * 4, hw = halfAt(y);
      if (Math.abs(x - FX) > hw - 8 || y > 392) continue;
      if (fillT <= 0) continue;
      const kind = (r * 5 + c * 3 + 20) % 4, col = kind === 1 ? COKE : kind === 3 ? LIME : ore.col, yy = y - (1 - easeOut(fillT)) * 40;
      if (kind === 1) lump(inside, x, yy, 7.5, col, fillT); else S(inside, "circle", { cx: x, cy: yy, r: 6.5, fill: col, stroke: "ink", "stroke-width": 1, opacity: fillT });
    }
    // 铁水、炉渣
    const ironT = lerp(BOT, IRON_T, ease(sub(a2, 0.3, 1))), slagT = lerp(IRON_T, SLAG_T, ease(sub(a3, 0, 0.8)));
    const tapI = a5 > 0 ? 6 * ease(sub(a5, 0, 1)) : 0, tapS = a5 > 0 ? 6 * ease(sub(a5, 0, 1)) : 0;
    if (a3 > 0) S(inside, "rect", { x: FX - 130, y: slagT + tapS, width: 260, height: Math.max(0, ironT - slagT), fill: SLAG, stroke: "ink", "stroke-width": 1.2 });
    if (a2 > 0) S(inside, "rect", { x: FX - 130, y: ironT + tapI, width: 260, height: BOT - ironT + 4, fill: IRON, stroke: "ink", "stroke-width": 1.2 });
    if (a2 > 0) T(inside, FX, (ironT + tapI + BOT) / 2 + 6, "铁水", { size: 17, anchor: "middle", weight: 600, fill: "#2B2B2B", halo: false, opacity: sub(a2, 0.7, 1) });
    if (a3 > 0) T(inside, FX, (slagT + tapS + ironT + tapI) / 2 + 6, "炉渣", { size: 16, anchor: "middle", weight: 600, fill: "#2B2B2B", halo: false, opacity: sub(a3, 0.6, 1) });
    // 风口（热空气）
    const TY = 430, tw = halfAt(TY) + WALL;
    [-1, 1].forEach(sg => { const x0 = FX + sg * (tw + 50), x1 = FX + sg * (tw - 4);
      S(fur, "rect", { x: Math.min(x0, x1), y: TY - 8, width: Math.abs(x1 - x0), height: 16, fill: "soft", stroke: "ink", "stroke-width": 2 });
      arrow(fur, FX + sg * (tw + 46), TY, FX + sg * (tw - 2), TY, "key", 3, { head: 10 }); });
    T(fur, FX - tw - 58, TY + 7, "热空气", { size: 19, anchor: "end", fill: "key", weight: 600 });
    // 原料
    arrow(fur, FX, 44, FX, 86, "ink", 3);
    T(fur, FX + 16, 66, "铁矿石、焦炭、石灰石", { size: 19 });
    // 图例
    const lg = S(g, "g", { opacity: sub(a0, 0.5, 1) });
    [[ore.col, ore.name], [COKE, "焦炭"], [LIME, "石灰石"]].forEach(([c, n], i) => {
      if (i === 1) lump(lg, 40, 196 + i * 34, 9, c, 1); else S(lg, "circle", { cx: 40, cy: 196 + i * 34, r: 8, fill: c, stroke: "ink", "stroke-width": 1.2 });
      T(lg, 58, 202 + i * 34, n, { size: 18 }); });
    // 右侧：反应式（引线连到发生反应的部位）
    const eqx = 548;
    const eqAt = (y, L, R, cond, note, zone, op, col) => { if (op <= 0) return; const gg = S(g, "g", { opacity: op });
      S(gg, "line", { x1: zone[0], y1: zone[1], x2: eqx - 10, y2: y - 8, stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 4" });
      S(gg, "circle", { cx: zone[0], cy: zone[1], r: 4, fill: "aux" });
      equation(gg, eqx, y, L, R, cond, { size: 22, anchor: "start", fill: col });
      T(gg, eqx, y + 26, note, { size: 17, fill: "aux", halo: false }); };
    // 第 2 步：焦炭燃烧，生成 CO
    if (a1 > 0){
      S(inside, "ellipse", { cx: FX, cy: 422, rx: 86 * easeOut(sub(a1, 0, 0.4)), ry: 22, fill: "keyS", opacity: 0.9 });
      [-46, 0, 46].forEach((dx, i) => flame(inside, FX + dx, 436, 10, 30 * easeOut(sub(a1, 0.1 * i, 0.4 + 0.1 * i)), { t: k + i }));
      const up = ease(sub(a1, 0.5, 1));
      [-60, 60].forEach(dx => { if (up > 0) arrow(g, FX + dx, 396, FX + dx, lerp(396, 190, up), "main", 4, { head: 12 }); });
      T(g, FX, 300, "CO", { size: 22, anchor: "middle", fill: "main", weight: 600, haloW: 7, opacity: sub(a1, 0.85, 1) });
      eqAt(394, ["C", "O_{2}"], ["CO_{2}"], "点燃", "焦炭燃烧，放出大量的热", [FX + 70, 424], sub(a1, 0, 0.4));
      eqAt(318, ["CO_{2}", "C"], ["2CO"], "高温", "生成还原剂 CO", [FX + 90, 366], sub(a1, 0.35, 0.75));
    }
    // 第 3 步：还原
    if (a2 > 0){
      eqAt(204, ore.eq[0], ore.eq[1], "高温", "铁矿石中的铁被还原出来", [FX + 64, 214], sub(a2, 0, 0.4), "key");
      if (s === 2) for (let i = 0; i < 6; i++){ const t = (k * 2.2 + i / 6) % 1, x = FX - 70 + i * 28; if (k > 0.9) break;
        S(g, "circle", { cx: x, cy: lerp(260, IRON_T, t), r: 4.5, fill: IRON, stroke: "ink", "stroke-width": 1 }); }
    }
    // 第 4 步：炉渣
    if (a3 > 0){ const gg = S(g, "g", { opacity: sub(a3, 0.3, 0.8) });
      T(gg, eqx, 470, "石灰石：把矿石中的二氧化硅等杂质", { size: 18, halo: false });
      T(gg, eqx, 496, "转变为炉渣", { size: 18, halo: false }); }
    // 第 5 步：高炉气体
    if (a4 > 0){ const gg = S(g, "g", { opacity: sub(a4, 0, 0.5) }), y = 116, xw = FX - halfAt(y) - WALL;
      pipe(gg, [[FX - halfAt(y) + 4, y], [150, y]], { w: 14 });
      arrow(gg, xw - 6, y, lerp(xw - 6, 120, ease(sub(a4, 0.1, 0.7))), y, "main", 3, { head: 11 });
      T(gg, 24, 96, "高炉气体（含 CO）", { size: 18, fill: "main", weight: 600 });
      T(gg, 24, 146, "回收利用，不能直接排放", { size: 16, fill: "aux" }); }
    // 第 6 步：出铁口、出渣口
    { const op = easeOut(sub(a0, 0, 0.5)), yi = 508, ys = 480, xl = FX - halfAt(yi) - WALL, xr = FX + halfAt(ys) + WALL;
      S(g, "rect", { x: xl - 40, y: yi - 6, width: 42, height: 12, fill: "shade", stroke: "ink", "stroke-width": 1.8, opacity: op });
      S(g, "rect", { x: xr - 2, y: ys - 6, width: 42, height: 12, fill: "shade", stroke: "ink", "stroke-width": 1.8, opacity: op });
      if (a5 > 0){ const f = easeOut(sub(a5, 0, 0.6)), lab = sub(a5, 0.4, 0.9);
        S(g, "path", { d: `M${xl - 38} ${yi} Q${xl - 58} ${yi + 4} ${xl - 62} ${lerp(yi, 566, f)}`, fill: "none", stroke: IRON, "stroke-width": 7, "stroke-linecap": "round" });
        S(g, "path", { d: `M${xr + 38} ${ys} Q${xr + 58} ${ys + 4} ${xr + 62} ${lerp(ys, 534, f)}`, fill: "none", stroke: SLAG, "stroke-width": 7, "stroke-linecap": "round" });
        T(g, xl - 76, yi + 7, "出铁口", { size: 18, anchor: "end", weight: 600, opacity: lab });
        T(g, xl - 62, 588, "生铁", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: lab });
        T(g, xr + 62, 558, "出渣口", { size: 18, anchor: "middle", weight: 600, opacity: lab }); }
    }
    // 第 7 步：结论
    if (a6 > 0){ const gg = S(g, "g", { opacity: sub(a6, 0.2, 0.8) });
      S(gg, "rect", { x: eqx - 14, y: 516, width: 960 - 20 - eqx + 14, height: 64, rx: 8, fill: "soft" });
      S(gg, "rect", { x: eqx - 14, y: 516, width: 6, height: 64, fill: "ok" });
      T(gg, eqx + 4, 543, "产品是生铁（含碳 2%~4.3%）", { size: 20, fill: "ok", weight: 600, halo: false });
      T(gg, eqx + 4, 570, "生铁是混合物，不是纯铁", { size: 18, halo: false }); }
  }

  return {
    id: "chem-iron-smelting", subject: "化学", module: "金属和金属材料", title: "铁的冶炼",
    desc: "铁的冶炼。lab：实验室用一氧化碳还原氧化铁（装置、先通 CO 后加热、红棕色变黑、石灰水变浑浊、尾气处理、结束时的操作顺序）；furnace：工业高炉炼铁（原料、焦炭的作用、还原、造渣、出铁出渣）。",
    kps: ["一氧化碳还原氧化铁", "实验操作顺序与尾气处理", "高炉炼铁的原料和原理", "焦炭、石灰石的作用", "生铁与纯铁"],
    params: [
      { key: "mode", label: "展示", values: ["lab", "furnace"], names: ["实验室：CO 还原氧化铁", "工业：高炉炼铁"] },
      { key: "ore", label: "铁矿石", values: ["Fe2O3", "Fe3O4"], names: ["赤铁矿（Fe₂O₃）", "磁铁矿（Fe₃O₄，只用于高炉）"] },
      { key: "tail", label: "尾气处理（实验室）", values: ["burn", "balloon"], names: ["用酒精灯点燃", "用气球收集"] } ],
    presets: [
      { name: "实验室：点燃尾气", p: { mode: "lab", ore: "Fe2O3", tail: "burn" } },
      { name: "实验室：气球收集尾气", p: { mode: "lab", ore: "Fe2O3", tail: "balloon" } },
      { name: "高炉炼铁（赤铁矿）", p: { mode: "furnace", ore: "Fe2O3", tail: "burn" } },
      { name: "高炉炼铁（磁铁矿）", p: { mode: "furnace", ore: "Fe3O4", tail: "burn" } },
      { name: "填错的例子（实验室用磁铁矿）", bad: true, p: { mode: "lab", ore: "Fe3O4", tail: "burn" } } ],
    validate(P){
      if (P.mode === "lab" && P.ore !== "Fe2O3") return "实验室演示的是一氧化碳还原氧化铁（红棕色粉末变黑）。mode 为 \"lab\" 时 ore 请填 \"Fe2O3\"；要讲磁铁矿炼铁，请把 mode 改为 \"furnace\"。";
      return null;
    },
    stepNames: ["装置与原料", "一氧化碳", "还原氧化铁", "另一种产物", "尾气处理", "取出产物", "结论"],
    caption(P, s){
      if (P.mode === "lab") switch (s){
        case 0: return `硬质玻璃管里放<b>红棕色</b>的氧化铁粉末，下面用酒精喷灯加热；后面接澄清石灰水，最后是尾气处理装置。`;
        case 1: return `<b>先通入一氧化碳，再加热</b>：排尽玻璃管里的空气，防止 CO 与空气混合，加热时发生爆炸。`;
        case 2: return `点燃酒精喷灯加热，<b>红棕色粉末逐渐变成黑色</b>。黑色粉末是还原出来的铁粉，能被磁铁吸引。`;
        case 3: return `澄清石灰水<b>变浑浊</b>，说明反应生成了二氧化碳。`;
        case 4: return P.tail === "balloon" ? `CO 有毒，尾气不能直接排放。末端<b>用气球收集尾气</b>，再集中处理。` : `CO 有毒，尾气不能直接排放。末端<b>用酒精灯点燃尾气</b>，CO 燃烧生成 CO<sub>2</sub>，火焰呈蓝色。`;
        case 5: return `实验结束时<b>先停止加热，继续通 CO 直到玻璃管冷却</b>，防止铁又被氧化，也防止石灰水倒吸。`;
        default: return `一氧化碳在高温下把氧化铁还原成铁，同时生成二氧化碳。操作顺序记住：<b>CO 早通晚停，喷灯迟点早熄</b>。`;
      }
      const o = ORE[P.ore];
      switch (s){
        case 0: return `高炉炼铁的原料是<b>铁矿石、焦炭、石灰石</b>，从炉顶加入；从下部的风口鼓入<b>热空气</b>。`;
        case 1: return `焦炭燃烧放出大量的热，生成的 CO<sub>2</sub> 又与焦炭反应生成 <b>CO</b>。焦炭的作用：<b>提供热量、生成还原剂 CO</b>。`;
        case 2: return `上升的 CO 在高温下把${o.name}（${o.h}）中的铁<b>还原</b>出来，铁熔化成铁水，流到炉底。`;
        case 3: return `石灰石的作用：把矿石中的<b>二氧化硅等杂质转变为炉渣</b>。炉渣密度比铁水小，浮在铁水上面。`;
        case 4: return `炉顶排出的<b>高炉气体</b>中含有有毒的 CO，要回收利用（如作燃料），不能直接排放。`;
        case 5: return `铁水从<b>出铁口</b>放出，炉渣从<b>出渣口</b>放出。炉渣浮在上面，所以出渣口比出铁口高。`;
        default: return `高炉炼出的是<b>生铁</b>（含碳 2%~4.3%），属于混合物，不是纯铁。`;
      }
    },
    draw(g, P, s, k){ if (P.mode === "lab") drawLab(g, P, s, k); else drawFurnace(g, P, s, k); }
  };
})());
