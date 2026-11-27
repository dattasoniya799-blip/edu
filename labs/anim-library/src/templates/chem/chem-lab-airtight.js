/* 检查装置的气密性：手握法（试管 + 导管）与液封法（长颈漏斗 + 锥形瓶 + 止水夹），可切换“装置漏气”看反面现象 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, pulse } = JY;

  /* ---------- 小工具 ---------- */
  const pathD = pts => "M" + pts.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L");
  /* 玻璃导管：外圈墨线、内圈底色，看起来是空心的管子 */
  function glass(g, pts, o = {}){
    const d = pathD(pts), w = o.w || 9;
    S(g, "path", { d, fill: "none", stroke: "ink", "stroke-width": w, "stroke-linejoin": "round", opacity: o.opacity });
    S(g, "path", { d, fill: "none", stroke: "bg", "stroke-width": w - 4.4, "stroke-linejoin": "round", opacity: o.opacity });
  }
  /* 管内的一段水（竖直段） */
  function waterIn(g, x, y0, y1, o = {}){ if (Math.abs(y1 - y0) < 0.5) return; S(g, "line", { x1: x, y1: y0, x2: x, y2: y1, stroke: "main", "stroke-width": o.w || 4.6, opacity: o.opacity }); }
  /* 气泡：从 (x, yb) 升到 yt。t 是时间，n 个，强度 a */
  function bubbles(g, x, yb, yt, t, a, n = 6){
    if (a <= 0) return;
    for (let i = 0; i < n; i++){ const ph = (t * 1.7 + i / n) % 1, y = lerp(yb - 8, yt + 6, ph), r = 4.5 + 2.5 * ph;
      S(g, "circle", { cx: x + 6 * Math.sin(ph * 8 + i * 1.7), cy: y, r, fill: "bg", stroke: "main", "stroke-width": 2, opacity: a * (ph < 0.1 ? ph / 0.1 : 1) }); }
  }
  /* 漏气的示意：从点 p 向两侧冒出的小箭头 */
  function leakArrows(g, p, a){
    if (a <= 0) return;
    const gg = S(g, "g", { opacity: a });
    [[-1, -0.55], [-1, 0.25], [1, -0.55], [1, 0.25]].forEach(([sx, sy], i) => { const L = 16 + 10 * easeOut(a);
      const x0 = p[0] + sx * (p[2] + 4), y0 = p[1] + sy * 14;
      arrow(gg, x0, y0, x0 + sx * L, y0 + sy * L * 0.6, "key", 2.4, { head: 8 }); });
  }

  /* ---------- 卡片（右侧：操作与现象） ---------- */
  const CX0 = 604, CW = 334;
  function rows(P){
    const good = !P.leak;
    if (P.method === "hand") return [
      "导管一端浸入水中",
      "用手紧握试管外壁",
      good ? "导管口有气泡冒出" : "导管口没有气泡冒出",
      good ? "松手后导管内形成水柱" : "松手后导管内没有水柱" ];
    return [
      "夹紧止水夹，注水至液封",
      "继续向长颈漏斗中注水",
      good ? "漏斗颈内液面不再下降" : "漏斗颈内液面持续下降",
      good ? "静置，液面差保持不变" : "静置，两液面最后相平" ];
  }
  function drawCard(g, P, s, k){
    const a0 = vis(s, k, 0);
    const cg = S(g, "g", { opacity: a0 });
    S(cg, "rect", { x: CX0, y: 66, width: CW, height: 458, rx: 12, fill: "soft" });
    T(cg, CX0 + 18, 100, P.method === "hand" ? "手握法：操作与现象" : "液封法：操作与现象", { size: 21, weight: 600, fill: "main", halo: false });
    const rs = rows(P);
    rs.forEach((txt, i) => {
      const a = vis(s, k, i + 1); if (a <= 0) return;
      const y = 146 + i * 56, cur = s === i + 1, bad = P.leak && i >= 2;
      const gg = S(g, "g", { opacity: easeOut(sub(a, 0, 0.5)) });
      S(gg, "circle", { cx: CX0 + 32, cy: y, r: 14, fill: cur ? (bad ? "key" : "main") : "bg", stroke: bad ? "key" : "main", "stroke-width": 2 });
      T(gg, CX0 + 32, y + 6, String(i + 1), { size: 17, anchor: "middle", weight: 600, fill: cur ? "bg" : (bad ? "key" : "main"), halo: false });
      T(gg, CX0 + 56, y + 7, txt, { size: 20, fill: bad ? "key" : "ink", weight: cur ? 600 : 400, halo: false });
    });
    const a5 = vis(s, k, 5);
    if (a5 > 0){
      const gg = S(g, "g", { opacity: easeOut(a5) }), y0 = 384, col = P.leak ? "key" : "ok";
      S(gg, "rect", { x: CX0 + 14, y: y0, width: CW - 28, height: 124, rx: 10, fill: P.leak ? "keyS" : "okS", stroke: col, "stroke-width": 2 });
      T(gg, CX0 + CW / 2, y0 + 46, P.leak ? "装置漏气" : "气密性良好", { size: 30, anchor: "middle", weight: 600, fill: col, halo: false });
      const why = P.method === "hand"
        ? (P.leak ? ["无气泡、无水柱", "检查橡皮塞是否塞紧"] : ["有气泡冒出", "松手后形成水柱"])
        : (P.leak ? ["形不成稳定的液面差", "检查橡皮塞和连接处"] : ["液面差稳定", "静置后保持不变"]);
      why.forEach((w, i) => T(gg, CX0 + CW / 2, y0 + 80 + i * 28, w, { size: 19, anchor: "middle", halo: false }));
    }
  }

  /* ---------- 手握法 ---------- */
  const TX = 200, TT = 196, TB = 452, TR = 26;           // 试管：中心线 x、管口 y、管底 y、半径
  const BXL = 384, BXR = 560, BYT = 286, BYB = 512, WS = 356; // 烧杯与水面
  const EX = 472, EY = 462;                                // 导管末端
  const COLUMN = 300;                                      // 松手后管内水柱的顶
  function hand(g, a){
    if (a <= 0) return;
    const gg = S(g, "g", { opacity: a, transform: `translate(${-60 * (1 - easeOut(a))},0)` });
    S(gg, "path", { d: `M${TX - 34} 292 Q${TX - 78} 300 ${TX - 84} 360 L${TX - 104} 520 L${TX - 30} 520 L${TX - 18} 420 Q${TX - 6} 404 ${TX - 22} 380 Z`, fill: "obj", stroke: "ink", "stroke-width": 2 });
    [0, 1, 2, 3].forEach(i => S(gg, "rect", { x: TX - 36, y: 290 + i * 26, width: 78 - i * 4, height: 24, rx: 12, fill: "obj", stroke: "ink", "stroke-width": 2 }));
  }
  function drawHand(g, P, s, k){
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), good = !P.leak;
    const release = sub(a4, 0, 0.35);                       // 松手
    const grip = a2 > 0 ? easeOut(sub(a2, 0, 0.6)) * (1 - release) : 0;
    // 烧杯和水（第 2 步出现）
    if (a1 > 0){
      const dy = 70 * (1 - ease(a1)), gg = S(g, "g", { opacity: clamp(a1 * 1.6, 0, 1), transform: `translate(0,${dy})` });
      S(gg, "rect", { x: BXL, y: WS, width: BXR - BXL, height: BYB - WS, fill: "liquid" });
      S(gg, "path", { d: `M${BXL - 8} ${BYT - 6} L${BXL} ${BYT} L${BXL} ${BYB} L${BXR} ${BYB} L${BXR} ${BYT} L${BXR + 8} ${BYT - 6}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round", "stroke-linecap": "round" });
      T(gg, BXR - 14, BYB - 14, "水", { size: 18, anchor: "end", fill: "main", halo: false });
    }
    // 试管
    const tg = S(g, "g", { opacity: a0 });
    const tube = `M${TX - TR} ${TT} L${TX - TR} ${TB - TR} A${TR} ${TR} 0 0 0 ${TX + TR} ${TB - TR} L${TX + TR} ${TT}`;
    S(tg, "path", { d: tube + " Z", fill: "bg", stroke: "none" });
    const heat = grip * (a3 > 0 && s >= 3 ? 1 : sub(a2, 0.3, 1));
    if (heat > 0) S(tg, "path", { d: tube + " Z", fill: "keyS", stroke: "none", opacity: heat });
    S(tg, "path", { d: tube, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    S(tg, "path", { d: `M${TX - TR - 6} ${TT - 4} L${TX - TR} ${TT + 2} M${TX + TR + 6} ${TT - 4} L${TX + TR} ${TT + 2}`, stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
    // 导管
    const pipe = [[TX, 240], [TX, 124], [EX, 124], [EX, EY]];
    glass(tg, pipe);
    // 橡皮塞
    S(tg, "path", { d: `M${TX - 34} 172 L${TX + 34} 172 L${TX + 28} 218 L${TX - 28} 218 Z`, fill: "shade", stroke: "ink", "stroke-width": 2, "stroke-linejoin": "round" });
    S(tg, "rect", { x: TX - 2.3, y: 172, width: 4.6, height: 46, fill: "bg" });
    if (a0 > 0){
      const lg = S(g, "g", { opacity: sub(a0, 0.5, 1) });
      const leakOn = P.leak && a3 > 0 ? (s === 3 ? sub(a3, 0.1, 0.4) : 1 - release) : 0;
      T(lg, TX - 44, 192, "橡皮塞", { size: 17, anchor: "end", fill: "aux", halo: false, opacity: 1 - leakOn });
      T(lg, TX - 36, 470, "试管", { size: 17, anchor: "end", fill: "aux", halo: false });
      T(lg, (TX + EX) / 2, 108, "导管", { size: 17, anchor: "middle", fill: "aux", halo: false });
    }
    // 管内的水：浸入水中后，管内液面与水面相平；松手后升高形成水柱
    if (a1 > 0){
      let top = lerp(EY, WS, ease(sub(a1, 0.5, 1)));
      if (a2 > 0 && good) top = lerp(WS, EY - 4, grip);     // 手握时管内气体把水压出（漏气时压强增大不了）
      if (a4 > 0 && good) top = lerp(EY - 4, COLUMN, ease(sub(a4, 0.25, 0.9)));
      waterIn(g, EX, EY, top);
    }
    // 手
    hand(g, grip);
    if (grip > 0){
      const lg = S(g, "g", { opacity: grip });
      arrow(lg, TX, 400, TX, 330, "key", 3, { head: 10 });
      T(lg, TX + 50, 256, "气体受热", { size: 18, fill: "key", weight: 600 });
      T(lg, TX + 50, 280, "膨胀", { size: 18, fill: "key", weight: 600 });
    }
    // 现象：气泡 / 漏气
    if (a3 > 0){
      const on = s === 3 ? sub(a3, 0.1, 0.4) : 1 - release;
      if (good) bubbles(g, EX, EY, WS, s === 3 ? a3 : 1, on);
      else {
        leakArrows(g, [TX, 190, 34], on * (s === 3 ? 1 : 0.9));
        T(g, TX - 78, 156, "气体从缝隙漏出", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: on });
      }
    }
    if (a4 > 0){
      const o = sub(a4, 0.6, 1);
      if (good){
        const x = EX + 14;
        S(g, "path", { d: `M${x} ${COLUMN} L${x + 8} ${COLUMN} L${x + 8} ${WS} L${x} ${WS}`, fill: "none", stroke: "key", "stroke-width": 2, opacity: o });
        T(g, x + 16, (COLUMN + WS) / 2 + 7, "水柱", { size: 19, fill: "key", weight: 600, opacity: o });
      } else T(g, EX - 14, WS - 14, "没有水柱", { size: 19, anchor: "end", fill: "key", weight: 600, opacity: o });
    }
    if (a5 > 0){
      if (P.leak) S(g, "ellipse", { cx: TX, cy: 195, rx: 54, ry: 36, fill: "none", stroke: "key", "stroke-width": 2.4, "stroke-dasharray": "7 6", opacity: easeOut(a5) });
      if (s === 5) pulse(g, P.leak ? [TX, 195] : [EX, (COLUMN + WS) / 2], a5, P.leak ? "key" : "ok", 20);
    }
  }

  /* ---------- 液封法 ---------- */
  const FX = 300, FB = 500, SX = FX - 13, SE = 478;           // 锥形瓶中心、瓶底；漏斗颈 x、下端
  const DX = FX + 14, DY = 190, RX0 = 420, RX1 = 512, CLX = 466, GX1 = 556;
  const hw = y => y < 330 ? 30 : 30 + (y - 330) / (492 - 330) * 74;
  const flaskD = `M${FX - 36} 246 L${FX - 30} 252 L${FX - 30} 330 L${FX - 104} 492 Q${FX - 108} ${FB} ${FX - 98} ${FB} L${FX + 98} ${FB} Q${FX + 108} ${FB} ${FX + 104} 492 L${FX + 30} 330 L${FX + 30} 252 L${FX + 36} 246`;
  function sealState(P, s, k){
    // 返回瓶内液面 yF、漏斗颈内液面 yS、是否夹紧、注水流强度
    const a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), good = !P.leak;
    const L1 = 462, HIGH = good ? 176 : 290;
    let yF = FB, yS = SE, clampT = easeOut(sub(a1, 0, 0.3)), pour = 0;
    if (a1 > 0){ yF = lerp(FB, L1, ease(sub(a1, 0.3, 1))); yS = Math.min(yF, SE); pour = s === 1 ? sub(a1, 0.25, 0.35) * (1 - sub(a1, 0.95, 1)) : 0; }
    if (a2 > 0){ yS = lerp(L1, HIGH, ease(sub(a2, 0.1, 1))); yF = lerp(L1, good ? 455 : 452, ease(sub(a2, 0.1, 1))); pour = s === 2 ? sub(a2, 0, 0.1) * (1 - sub(a2, 0.95, 1)) : 0; }
    if (!good){
      if (a3 > 0){ yS = lerp(HIGH, 380, ease(a3)); yF = lerp(452, 446, ease(a3)); }
      if (a4 > 0){ yS = lerp(380, 443, ease(a4)); yF = lerp(446, 443, ease(a4)); }
    }
    return { yF, yS, clampT, pour };
  }
  function drawSeal(g, P, s, k){
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), good = !P.leak;
    const st = sealState(P, s, k);
    const fg = S(g, "g", { opacity: a0 });
    // 瓶内液体
    if (st.yF < FB - 0.5){
      const id = JY.uid("flask"), cp = S(S(g, "defs", {}), "clipPath", { id }); S(cp, "path", { d: flaskD + " Z" });
      S(fg, "rect", { x: FX - 110, y: st.yF, width: 220, height: FB - st.yF, fill: "liquid", "clip-path": `url(#${id})` });
    }
    S(fg, "path", { d: flaskD, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    // 长颈漏斗
    const funnel = `M${SX - 50} 74 L${SX - 5} 132 L${SX + 5} 132 L${SX + 50} 74`;
    glass(fg, [[SX, 132], [SX, SE]]);
    S(fg, "path", { d: funnel, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    // 导管、胶皮管、玻璃管
    glass(fg, [[DX, 274], [DX, DY], [RX0 + 6, DY]]);
    glass(fg, [[RX1 - 6, DY], [GX1, DY]]);
    const pinch = st.clampT;
    S(fg, "line", { x1: RX0, y1: DY, x2: RX1, y2: DY, stroke: "ink", "stroke-width": 13 });
    S(fg, "line", { x1: RX0, y1: DY, x2: RX1, y2: DY, stroke: "shade", "stroke-width": 8.6 });
    if (pinch > 0) S(fg, "rect", { x: CLX - 10, y: DY - 6.5, width: 20, height: 13, fill: "ink", opacity: pinch });
    // 止水夹
    const gap = lerp(15, 7.5, pinch);
    S(fg, "rect", { x: CLX - 14, y: DY - gap - 6, width: 28, height: 6, rx: 2, fill: "aux", stroke: "ink", "stroke-width": 1.6 });
    S(fg, "rect", { x: CLX - 14, y: DY + gap, width: 28, height: 6, rx: 2, fill: "aux", stroke: "ink", "stroke-width": 1.6 });
    S(fg, "path", { d: `M${CLX + 14} ${DY - gap - 3} L${CLX + 34} ${DY - 5} L${CLX + 34} ${DY + 5} L${CLX + 14} ${DY + gap + 3}`, fill: "none", stroke: "ink", "stroke-width": 2, "stroke-linejoin": "round" });
    // 双孔橡皮塞
    S(fg, "path", { d: `M${FX - 38} 224 L${FX + 38} 224 L${FX + 31} 266 L${FX - 31} 266 Z`, fill: "shade", stroke: "ink", "stroke-width": 2, "stroke-linejoin": "round" });
    S(fg, "rect", { x: SX - 2.3, y: 224, width: 4.6, height: 42, fill: "bg" });
    S(fg, "rect", { x: DX - 2.3, y: 224, width: 4.6, height: 42, fill: "bg" });
    // 漏斗颈里的水
    if (st.yS < SE - 0.5) waterIn(g, SX, SE, st.yS);
    // 标注
    if (a0 > 0){
      const lg = S(g, "g", { opacity: sub(a0, 0.5, 1) });
      T(lg, SX - 58, 92, "长颈漏斗", { size: 17, anchor: "end", fill: "aux", halo: false });
      T(lg, FX + 112, 496, "锥形瓶", { size: 17, fill: "aux", halo: false });
      if (a1 <= 0) T(lg, CLX, DY + 46, "止水夹", { size: 17, anchor: "middle", fill: "aux", halo: false });
      T(lg, (RX0 + RX1) / 2 - 6, DY - 28, "胶皮管", { size: 17, anchor: "middle", fill: "aux", halo: false });
    }
    // 注水
    if (st.pour > 0){
      const gg = S(g, "g", { opacity: st.pour });
      S(gg, "line", { x1: SX + 22, y1: 50, x2: SX + 6, y2: 128, stroke: "main", "stroke-width": 5, "stroke-linecap": "round" });
      T(gg, SX + 34, 62, "注水", { size: 18, fill: "main", weight: 600 });
    }
    if (a1 > 0){
      const o = sub(a1, 0.75, 1) * (1 - 0.5 * sub(a2, 0, 0.5));
      T(g, FX + 52, 490, "液封", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: o });
      T(g, CLX, DY + 46, "止水夹已夹紧", { size: 17, anchor: "middle", fill: s === 1 ? "key" : "aux", weight: s === 1 ? 600 : 400 });
    }
    if (a2 > 0){
      const o = sub(a2, 0.3, 0.8) * (s === 2 || good ? 1 : 1 - sub(a3, 0, 0.3));
      T(g, FX + 36, 402, "压强", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: o });
      T(g, FX + 36, 424, "增大", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: o });
    }
    // 液面差 / 液面下降
    const lv = (y, x0, x1, o, col = "aux") => S(g, "line", { x1: x0, y1: y, x2: x1, y2: y, stroke: col, "stroke-width": 2, "stroke-dasharray": "6 5", opacity: o });
    if (a3 > 0){
      if (good){
        const o = sub(a3, 0.3, 0.9), xa = 150;
        lv(st.yS, xa - 10, SX - 6, o); lv(st.yF, xa - 10, FX - hw(st.yF), o);
        const gg = S(g, "g", { opacity: o });
        arrow(gg, xa, (st.yS + st.yF) / 2, xa, st.yS + 3, "key", 2.4, { head: 9 });
        arrow(gg, xa, (st.yS + st.yF) / 2, xa, st.yF - 3, "key", 2.4, { head: 9 });
        T(gg, xa - 12, (st.yS + st.yF) / 2 + 7, "液面差", { size: 19, anchor: "end", fill: "key", weight: 600 });
      } else {
        const o = sub(a3, 0, 0.3) * (1 - sub(a4, 0.6, 1));
        arrow(g, SX + 18, st.yS - 34, SX + 18, st.yS - 2, "key", 2.6, { head: 9, opacity: o });
        lv(st.yS, FX - hw(st.yS) - 40, SX - 6, o, "key");
        T(g, FX - hw(st.yS) - 48, st.yS + 7, "液面下降", { size: 18, anchor: "end", fill: "key", weight: 600, opacity: o });
        leakArrows(g, [FX, 244, 38], (s === 3 ? sub(a3, 0.2, 0.5) : 1) * (1 - sub(a4, 0.7, 1)));
      }
    }
    if (a4 > 0){
      if (good){
        // 静置：小钟表，液面差保持
        const cx = 104, cy = 128, gg = S(g, "g", { opacity: sub(a4, 0, 0.3) }), ang = -Math.PI / 2 + 2 * Math.PI * ease(a4);
        S(gg, "circle", { cx, cy, r: 20, fill: "bg", stroke: "ink", "stroke-width": 2.2 });
        S(gg, "line", { x1: cx, y1: cy, x2: cx, y2: cy - 13, stroke: "ink", "stroke-width": 2, "stroke-linecap": "round" });
        S(gg, "line", { x1: cx, y1: cy, x2: cx + 15 * Math.cos(ang), y2: cy + 15 * Math.sin(ang), stroke: "key", "stroke-width": 2, "stroke-linecap": "round" });
        T(gg, cx - 30, cy + 7, "静置", { size: 18, anchor: "end", fill: "ink", weight: 600 });
        T(g, SX - 12, st.yS - 10, "不下降", { size: 18, anchor: "end", fill: "ok", weight: 600, opacity: sub(a4, 0.5, 1) });
      } else {
        const o = sub(a4, 0.6, 1);
        lv(st.yS, FX - hw(st.yS) - 40, FX + hw(st.yS) + 40, o, "key");
        T(g, FX - hw(st.yS) - 48, st.yS + 7, "相平", { size: 19, anchor: "end", fill: "key", weight: 600, opacity: o });
      }
    }
    if (a5 > 0){
      if (P.leak) S(g, "ellipse", { cx: FX, cy: 245, rx: 62, ry: 34, fill: "none", stroke: "key", "stroke-width": 2.4, "stroke-dasharray": "7 6", opacity: easeOut(a5) });
      if (s === 5) pulse(g, P.leak ? [FX, 245] : [SX, st.yS], a5, P.leak ? "key" : "ok", 20);
    }
  }

  return {
    id: "chem-lab-airtight", subject: "化学", module: "气体的制取", title: "检查装置的气密性",
    desc: "演示检查装置气密性的两种方法：试管带导管用手握法（看气泡和水柱），带长颈漏斗的锥形瓶用液封法（看稳定的液面差）；可切换“装置漏气”演示漏气时的现象。讲气密性检查的操作、原理和现象时用。",
    kps: ["检查装置的气密性", "手握法（微热法）", "液封法（注水法）", "气体压强与现象的关系", "实验室制取气体的一般步骤"],
    params: [
      { key: "method", label: "装置与方法", values: ["hand", "seal"], names: ["试管带导管（手握法）", "长颈漏斗锥形瓶（液封法）"] },
      { key: "leak", label: "装置漏气", type: "bool" } ],
    presets: [
      { name: "手握法·气密性良好", p: { method: "hand", leak: false } },
      { name: "液封法·气密性良好", p: { method: "seal", leak: false } },
      { name: "手握法·装置漏气", p: { method: "hand", leak: true } },
      { name: "液封法·装置漏气", p: { method: "seal", leak: true } } ],
    stepNames: ["连接装置", "形成密闭体系", "增大内部气压", "观察现象", "稳定后再观察", "得出结论"],
    dur: [1300, 1600, 1600, 1800, 1800, 1300],
    caption(P, s){
      const good = !P.leak;
      if (P.method === "hand") switch (s){
        case 0: return `检查气密性要在<b>装药品之前</b>。试管口塞紧带导管的单孔橡皮塞。`;
        case 1: return `把导管的一端浸入水中，试管里的气体就只能从导管口进出了。`;
        case 2: return good ? `用手紧握试管外壁，试管内的气体<b>受热膨胀，压强增大</b>，把导管里的水压出。` : `用手紧握试管外壁，试管内的气体<b>受热膨胀</b>。`;
        case 3: return good ? `导管口<b>有气泡冒出</b>：膨胀的气体只能从导管口排出。` : `导管口<b>没有气泡冒出</b>：膨胀的气体从橡皮塞的缝隙等漏气处跑掉了。`;
        case 4: return good ? `松开手，气体冷却收缩，压强减小，外面的水被压进导管，<b>形成一段水柱</b>。` : `松开手，导管内<b>也没有形成水柱</b>：外界空气从漏气处进入，内外压强总是相等。`;
        default: return good ? `<b>导管口有气泡冒出，松手后导管内形成一段水柱，说明装置气密性良好。</b>` : `<b>没有气泡、没有水柱，说明装置漏气。</b>塞紧橡皮塞或更换仪器后，要重新检查。`;
      }
      switch (s){
        case 0: return `带长颈漏斗的锥形瓶，导管接胶皮管和止水夹。检查气密性要在<b>装药品之前</b>。`;
        case 1: return `夹紧止水夹，从长颈漏斗注水，直到<b>漏斗下端浸没在水中</b>（液封），否则气体会从漏斗跑掉。`;
        case 2: return `继续注水。瓶内气体被压缩，<b>压强增大</b>，漏斗颈里的液面随之升高。`;
        case 3: return good ? `停止注水，漏斗颈内<b>液面不再下降</b>，比瓶内液面高，形成稳定的液面差。` : `停止注水，漏斗颈内<b>液面不断下降</b>：瓶内气体从漏气处逸出，压强保持不住。`;
        case 4: return good ? `静置一段时间，<b>液面差保持不变</b>，说明瓶内的气体没有漏出去。` : `静置一段时间，漏斗颈内液面降到<b>与瓶内液面相平</b>，液面差消失了。`;
        default: return good ? `<b>形成稳定的液面差，说明装置气密性良好。</b>` : `<b>不能形成稳定的液面差，说明装置漏气</b>，要检查橡皮塞和各连接处。`;
      }
    },
    draw(g, P, s, k){
      T(g, 24, 38, "检查装置的气密性", { size: 27, fill: "main", weight: 600, halo: false });
      if (P.method === "hand") drawHand(g, P, s, k); else drawSeal(g, P, s, k);
      drawCard(g, P, s, k);
    }
  };
})());
