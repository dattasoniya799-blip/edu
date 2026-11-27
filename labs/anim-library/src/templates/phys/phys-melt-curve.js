/* 熔化和凝固的图象：左边水浴装置（试管里物质的状态、温度计示数），右边温度–时间图象，同步变化 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, pulse } = JY;
  const GX0 = 562, GX1 = 900, GY0 = 82, GY1 = 390, TMAX = 12;          // 图象区
  const CARD = { x: 500, y: 448, w: 430, h: 118 };
  /* 各物质的数据：熔化 / 凝固的温度–时间关系（每隔 1 min 记录，单位 ℃） */
  const DATA = {
    ice: { cryst: true, lo: -10, hi: 10, tick: 2, Tm: 0,
      melt: { name: "冰", pts: [[0, -8], [2, 0], [8, 0], [12, 8]] },        // 冰的比热容是水的一半，AB 段升温比 CD 段快一倍
      freeze: { name: "水", pts: [[0, 8], [4, 0], [10, 0], [12, -8]] } },
    hypo: { cryst: true, lo: 28, hi: 64, tick: 4, Tm: 48,
      melt: { name: "海波", pts: [[0, 36], [4, 48], [8, 48], [12, 60]] },
      freeze: { name: "海波", pts: [[0, 60], [4, 48], [8, 48], [12, 36]] } },
    wax: { cryst: false, lo: 28, hi: 64, tick: 4,
      melt: { name: "石蜡", f: t => 36 + 26 * t / 12 + 2.5 * Math.sin(Math.PI * t / 12), t1: 4, t2: 8 },
      freeze: { name: "石蜡", f: t => 62 - 26 * t / 12 - 2.5 * Math.sin(Math.PI * t / 12), t1: 4, t2: 8 } }
  };
  function build(P){
    const D = DATA[P.sub], m = P.proc === "melt", c = D[P.proc];
    const temp = c.f ? c.f : t => { const p = c.pts; for (let i = 1; i < p.length; i++) if (t <= p[i][0] + 1e-9) return lerp(p[i - 1][1], p[i][1], (t - p[i - 1][0]) / (p[i][0] - p[i - 1][0])); return p[p.length - 1][1]; };
    const t1 = c.f ? c.t1 : c.pts[1][0], t2 = c.f ? c.t2 : c.pts[2][0];
    /* 液体所占的比例 */
    const liq = t => { let f = D.cryst ? clamp((t - t1) / (t2 - t1), 0, 1) : clamp(t / TMAX, 0, 1); return m ? f : 1 - f; };
    const gx = t => GX0 + t / TMAX * (GX1 - GX0), gy = v => GY1 - (v - D.lo) / (D.hi - D.lo) * (GY1 - GY0);
    const bath = m ? "hot" : P.sub === "ice" ? "cold" : "off";            // 加热 / 冰盐混合物 / 撤去酒精灯
    return { D, m, c, name: c.name, temp, t1, t2, liq, gx, gy, bath, T0: temp(0), T1: temp(TMAX) };
  }
  function tNow(b, s, k){ return s === 0 ? 0 : s === 1 ? lerp(0, b.t1, k) : s === 2 ? lerp(b.t1, b.t2, k) : s === 3 ? lerp(b.t2, TMAX, k) : TMAX; }
  const wd = b => b.m ? "熔" : "凝固";                                     // 熔点 / 凝固点

  /* 试管里的物质。region: 试管内 x0..x1，从 yT 到 yB；f 液体比例 */
  function contents(g, b, P, x0, x1, yT, yB, f){
    const w = x1 - x0, liqCol = "mainS";
    if (P.sub === "wax"){
      S(g, "rect", { x: x0, y: yT, width: w, height: yB - yT, fill: liqCol, opacity: f });
      S(g, "rect", { x: x0, y: yT, width: w, height: yB - yT, fill: "obj", opacity: 1 - f });
      return;
    }
    S(g, "rect", { x: x0, y: yT, width: w, height: yB - yT, fill: liqCol, opacity: Math.min(1, f * 1.6) });
    const cols = 4, rows = 5, cw = w / cols, ch = (yB - yT) / rows, n = cols * rows, keep = (1 - f) * n;
    for (let i = 0; i < n; i++){
      const r = Math.floor(i / cols), cc = i % cols, sc = clamp(keep - (n - 1 - i), 0, 1);   // 上面的先化
      if (sc <= 0) continue;
      const jx = ((i * 37) % 7 - 3) * 0.6, jy = ((i * 53) % 5 - 2) * 0.6, cx = x0 + cw * (cc + 0.5) + jx, cy = yT + ch * (r + 0.5) + jy, hw = cw * 0.46 * sc, hh = ch * 0.46 * sc;
      S(g, "rect", { x: cx - hw, y: cy - hh, width: 2 * hw, height: 2 * hh, rx: 2, fill: P.sub === "ice" ? "bg" : "obj", stroke: P.sub === "ice" ? "main" : "ink", "stroke-width": 1 });
    }
  }

  return {
    id: "phys-melt-curve", subject: "物理", module: "物态变化", title: "熔化和凝固的图象",
    desc: "选物质（冰、海波、石蜡）和过程（熔化或凝固），左边画水浴加热（或冷却）装置，右边同步画温度–时间图象，讲晶体有熔点（凝固点）、非晶体没有，以及各段的状态。",
    kps: ["晶体的熔化和凝固", "非晶体的熔化和凝固", "熔点和凝固点", "熔化、凝固图象", "水浴法加热"],
    params: [
      { key: "sub", label: "物质", values: ["hypo", "ice", "wax"], names: ["海波", "冰（水）", "石蜡"] },
      { key: "proc", label: "过程", values: ["melt", "freeze"], names: ["熔化", "凝固"] } ],
    presets: [
      { name: "海波熔化", p: { sub: "hypo", proc: "melt" } },
      { name: "冰熔化", p: { sub: "ice", proc: "melt" } },
      { name: "石蜡熔化（非晶体）", p: { sub: "wax", proc: "melt" } },
      { name: "海波凝固", p: { sub: "hypo", proc: "freeze" } },
      { name: "水凝固成冰", p: { sub: "ice", proc: "freeze" } },
      { name: "石蜡凝固", p: { sub: "wax", proc: "freeze" } } ],
    stepNames: ["实验装置", "温度先变化", "温度不变吗", "温度再变化", "晶体与非晶体", "各段的状态"],
    caption(P, s){
      const b = build(P), n = b.name, cr = b.D.cryst, Tm = cr ? num(b.D.Tm) : "", T0 = num(b.T0), T1 = num(b.T1);
      if (b.m) switch (s){
        case 0: return `用<b>水浴法</b>加热试管里的${n}：受热均匀、升温较慢，便于观察。每隔 1 min 记一次温度，画出温度–时间图象。`;
        case 1: return `开始加热，${n}吸热，温度从 ${T0} ℃ 不断升高，仍是<b>固态</b>${cr ? "（<i>AB</i> 段）" : ""}。`;
        case 2: return cr ? `到 ${Tm} ℃ 开始熔化。继续吸热，温度却<b>保持 ${Tm} ℃ 不变</b>，处于固液共存状态（<i>BC</i> 段）。`
          : `石蜡吸热，温度一直升高，同时逐渐变软、变稀，<b>没有一个固定的熔化温度</b>。`;
        case 3: return cr ? `全部熔化成液体后，继续吸热，温度又开始升高，到 ${T1} ℃（<i>CD</i> 段）。` : `最后全部变成液体，温度仍在升高，到 ${T1} ℃。整个过程温度不断上升。`;
        case 4: return cr ? `${n}熔化时有固定的温度——<b>熔点</b>（${Tm} ℃），是<b>晶体</b>；石蜡等<b>非晶体</b>没有熔点，图象没有水平段。`
          : `石蜡熔化时没有固定的温度，是<b>非晶体</b>，没有熔点；海波、冰等<b>晶体</b>有熔点，图象有一段水平线。`;
        default: return cr ? `<i>AB</i> 段固态，<i>BC</i> 段固液共存，<i>CD</i> 段液态。晶体熔化的特点：<b>吸收热量，温度不变</b>。`
          : `石蜡由固态逐渐变软、变稀，最后成为液态。非晶体熔化：<b>吸收热量，温度不断升高</b>。`;
      }
      switch (s){
        case 0: return b.bath === "cold" ? `把装水的试管放进<b>冰盐混合物</b>里让它降温，每隔 1 min 记一次温度，画出温度–时间图象。`
          : `把已熔化的${n}继续放在水浴中，<b>撤去酒精灯</b>让它慢慢冷却，每隔 1 min 记一次温度。`;
        case 1: return `${n}放热，温度从 ${T0} ℃ 不断降低，仍是<b>液态</b>${cr ? "（<i>AB</i> 段）" : ""}。`;
        case 2: return cr ? `到 ${Tm} ℃ 开始凝固。继续放热，温度却<b>保持 ${Tm} ℃ 不变</b>，处于固液共存状态（<i>BC</i> 段）。`
          : `石蜡放热，温度一直降低，同时逐渐变稠、变硬，<b>没有一个固定的凝固温度</b>。`;
        case 3: return cr ? `全部凝固成固体后，继续放热，温度又开始降低，到 ${T1} ℃（<i>CD</i> 段）。` : `最后全部变成固体，温度仍在降低，到 ${T1} ℃。整个过程温度不断下降。`;
        case 4: return cr ? `${n}凝固时有固定的温度——<b>凝固点</b>（${Tm} ℃），同种晶体的凝固点和熔点相同；<b>非晶体</b>没有凝固点。`
          : `石蜡凝固时没有固定的温度，是<b>非晶体</b>，没有凝固点；<b>晶体</b>有凝固点，图象有一段水平线。`;
        default: return cr ? `<i>AB</i> 段液态，<i>BC</i> 段固液共存，<i>CD</i> 段固态。晶体凝固的特点：<b>放出热量，温度不变</b>。`
          : `石蜡由液态逐渐变稠、变硬，最后成为固态。非晶体凝固：<b>放出热量，温度不断降低</b>。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { D, m, gx, gy } = b, cr = D.cryst;
      const a0 = vis(s, k, 0), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const tn = tNow(b, s, k), Tn = b.temp(tn), f = b.liq(tn);
      T(g, 24, 38, `${b.name}的${m ? "熔化" : "凝固"}`, { size: 27, fill: "main", weight: 600, halo: false });

      // ================= 左：装置 =================
      const dy = b.bath === "cold" ? 160 : 0, ag = S(g, "g", { opacity: sub(a0, 0, 0.5) });
      const TB = 556, BX0 = 160, BX1 = 320, BT = 236 + dy, BB = 396 + dy, WL = 266 + dy;   // 桌面、烧杯
      const TX0 = 216, TX1 = 264, TT = 150 + dy, TBot = 370 + dy, CT = 290 + dy;         // 试管、物质上表面
      const THX = 248, THT = 70 + dy, THB = 340 + dy;                                    // 温度计
      S(ag, "line", { x1: 40, y1: TB, x2: 470, y2: TB, stroke: "ink", "stroke-width": 2 });
      // 铁架台
      S(ag, "rect", { x: 48, y: TB - 10, width: 84, height: 10, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
      S(ag, "line", { x1: 80, y1: TB - 10, x2: 80, y2: 60 + dy * 0.6, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round" });
      S(ag, "line", { x1: 80, y1: 190 + dy, x2: TX0 - 4, y2: 190 + dy, stroke: "ink", "stroke-width": 3 });
      S(ag, "rect", { x: TX0 - 6, y: 182 + dy, width: TX1 - TX0 + 12, height: 16, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
      if (b.bath !== "cold"){
        // 三脚架和陶土网
        S(ag, "line", { x1: 150, y1: 402, x2: 128, y2: TB, stroke: "ink", "stroke-width": 3 });
        S(ag, "line", { x1: 330, y1: 402, x2: 352, y2: TB, stroke: "ink", "stroke-width": 3 });
        S(ag, "line", { x1: 136, y1: 400, x2: 344, y2: 400, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round" });
        // 酒精灯
        const lg = S(ag, "g", { opacity: b.bath === "hot" ? 1 : 0.55 }), dash = b.bath === "hot" ? null : "6 5", st = b.bath === "hot" ? "ink" : "aux";
        S(lg, "path", { d: "M202 556 L210 500 Q240 488 270 500 L278 556 Z", fill: b.bath === "hot" ? "soft" : "none", stroke: st, "stroke-width": 2.2, "stroke-dasharray": dash });
        S(lg, "rect", { x: 232, y: 478, width: 16, height: 14, fill: b.bath === "hot" ? "shade" : "none", stroke: st, "stroke-width": 1.8, "stroke-dasharray": dash });
        if (b.bath === "hot"){
          const fl = 1 + 0.06 * Math.sin(k * 40 + s);
          S(lg, "path", { d: `M240 ${478 - 58 * fl} Q262 ${452} 248 478 L232 478 Q218 452 240 ${478 - 58 * fl} Z`, fill: "keyS", stroke: "key", "stroke-width": 2 });
        }
      }
      // 烧杯与水（或冰盐混合物）
      S(ag, "rect", { x: BX0, y: WL, width: BX1 - BX0, height: BB - WL, fill: "liquid" });
      if (b.bath === "cold") [[176, 16], [200, 30], [292, 14], [306, 32], [174, 116], [204, 112], [278, 118], [306, 108]].forEach(([x, yy], i) => { const y = WL + yy;
        S(ag, "rect", { x: x - 9, y: y - 7, width: 18, height: 14, rx: 3, fill: "bg", stroke: "main", "stroke-width": 1.2, transform: `rotate(${(i * 23) % 40 - 20} ${x} ${y})` }); });
      S(ag, "line", { x1: BX0, y1: WL, x2: BX1, y2: WL, stroke: "main", "stroke-width": 2 });
      // 试管及其中的物质
      const r = (TX1 - TX0) / 2, tubeD = `M${TX0} ${TT} L${TX0} ${TBot - r} A${r} ${r} 0 0 0 ${TX1} ${TBot - r} L${TX1} ${TT}`;
      const id = JY.uid("tube"), cp = S(S(ag, "defs", {}), "clipPath", { id }); S(cp, "path", { d: tubeD + " Z" });
      S(ag, "path", { d: tubeD + " Z", fill: "bg", stroke: "none" });
      contents(S(ag, "g", { "clip-path": `url(#${id})` }), b, P, TX0, TX1, CT, TBot, f);
      S(ag, "path", { d: tubeD, fill: "none", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
      S(ag, "path", { d: `M${BX0 - 12} ${BT} L${BX0} ${BT + 7} L${BX0} ${BB} L${BX1} ${BB} L${BX1} ${BT + 7} L${BX1 + 12} ${BT}`, fill: "none", stroke: "ink", "stroke-width": 3.5, "stroke-linejoin": "round", "stroke-linecap": "round" });
      // 温度计（液柱按当前温度）
      const stT = THT + 12, stB = THB - 6, col = stB - (Tn - (D.lo - 4)) / (D.hi + 4 - (D.lo - 4)) * (stB - stT);
      S(ag, "rect", { x: THX - 4, y: THT, width: 8, height: THB - THT, rx: 4, fill: "bg", stroke: "ink", "stroke-width": 1.8 });
      S(ag, "rect", { x: THX - 1.5, y: col, width: 3, height: THB - col, fill: "key" });
      S(ag, "circle", { cx: THX, cy: THB, r: 6, fill: "key", stroke: "ink", "stroke-width": 1.6 });
      T(ag, THX + 14, THT + 16, num(Tn, 0) + " ℃", { size: 20, fill: "key", weight: 600 });
      // 名称
      const lab = (x0, y0, y, txt, cl) => { S(ag, "line", { x1: x0, y1: y0, x2: 356, y2: y, stroke: "aux", "stroke-width": 1.4 }); T(ag, 362, y + 6, txt, { size: 18, fill: cl || "ink" }); };
      lab(THX + 5, THT + 60, THT + 60, "温度计");
      lab(TX1, TT + 26, TT + 26, "试管");
      lab(TX1 - 6, TBot - 18, TBot - 18, b.name, "ink");
      lab(BX1 - 6, WL + 26, WL + 26, b.bath === "cold" ? "冰盐混合物" : "水");
      if (b.bath === "hot") lab(276, 530, 530, "酒精灯");
      if (b.bath === "off") T(ag, 362, 536, "撤去酒精灯", { size: 18, fill: "aux" });
      // 吸热 / 放热（温度变化的三步里）
      const heatA = s >= 1 && s <= 3 ? 1 : 0;
      if (heatA){
        const yA = TBot - 34, ph = (k * 3) % 1, hg = S(g, "g", { opacity: 0.6 + 0.4 * Math.sin(Math.PI * ph) });
        if (m){ arrow(hg, 166, yA, 210, yA, "key", 2.6, { head: 10 }); arrow(hg, 314, yA, 270, yA, "key", 2.6, { head: 10 }); }
        else { arrow(hg, 210, yA, 166, yA, "main", 2.6, { head: 10 }); arrow(hg, 270, yA, 314, yA, "main", 2.6, { head: 10 }); }
        T(hg, 188, yA - 14, m ? "吸热" : "放热", { size: 16, anchor: "middle", fill: m ? "key" : "main", weight: 600, halo: false });
      }

      // ================= 右：图象 =================
      const gg = S(g, "g", { opacity: sub(a0, 0.3, 0.9) });
      for (let t = 0; t <= TMAX; t++) S(gg, "line", { x1: gx(t), y1: GY0, x2: gx(t), y2: GY1, stroke: "grid", "stroke-width": 1 });
      for (let v = D.lo; v <= D.hi + 1e-9; v += D.tick) S(gg, "line", { x1: GX0, y1: gy(v), x2: GX1, y2: gy(v), stroke: "grid", "stroke-width": 1 });
      arrow(gg, GX0, GY1, GX1 + 26, GY1, "ink", 2.4);
      arrow(gg, GX0, GY1, GX0, GY0 - 22, "ink", 2.4);
      for (let t = 0; t <= TMAX; t++){ S(gg, "line", { x1: gx(t), y1: GY1, x2: gx(t), y2: GY1 - 5, stroke: "ink", "stroke-width": 1.6 });
        T(gg, gx(t), GY1 + 22, String(t), { size: 16, anchor: "middle", fill: "aux" }); }
      for (let v = D.lo; v <= D.hi + 1e-9; v += D.tick){ if (D.lo > 0 && v === D.lo) continue;
        S(gg, "line", { x1: GX0, y1: gy(v), x2: GX0 + 5, y2: gy(v), stroke: "ink", "stroke-width": 1.6 });
        T(gg, GX0 - 9, gy(v) + 5.5, num(v), { size: 16, anchor: "end", fill: v === D.Tm && cr && s >= 2 ? "key" : "aux" }); }
      if (D.lo > 0){   // 纵轴不从 0 开始：画折断号
        S(gg, "rect", { x: GX0 - 3, y: GY1 - 21, width: 6, height: 6, fill: "bg" });
        S(gg, "path", { d: `M${GX0 - 7} ${GY1 - 12} L${GX0 + 7} ${GY1 - 18} M${GX0 - 7} ${GY1 - 18} L${GX0 + 7} ${GY1 - 24}`, stroke: "ink", "stroke-width": 1.8, fill: "none" });
      }
      T(gg, GX0 + 10, GY0 - 20, "温度/℃", { size: 18 });
      T(gg, GX1 + 30, GY1 + 46, "时间/min", { size: 18, anchor: "end" });

      // 曲线：按时间画到当前
      const seg3 = [[0, b.t1, "main"], [b.t1, b.t2, cr ? "key" : "main"], [b.t2, TMAX, "main"]];
      seg3.forEach(([u0, u1, cl]) => { if (tn <= u0) return; const e = Math.min(tn, u1), n = 40; let d = "";
        for (let i = 0; i <= n; i++){ const t = lerp(u0, e, i / n); d += (i ? "L" : "M") + gx(t).toFixed(1) + " " + gy(b.temp(t)).toFixed(1); }
        S(g, "path", { d, fill: "none", stroke: cl, "stroke-width": 3.6, "stroke-linecap": "round", "stroke-linejoin": "round" }); });
      if (s <= 3) S(g, "circle", { cx: gx(tn), cy: gy(Tn), r: 6, fill: "key", stroke: "bg", "stroke-width": 2, opacity: sub(a0, 0.5, 1) });

      // 熔点 / 凝固点标注（第 3 步起）
      const a2 = vis(s, k, 2);
      if (cr && a2 > 0){
        const ym = gy(D.Tm), xm = (gx(b.t1) + gx(b.t2)) / 2, la = sub(a2, 0.3, 0.8);
        T(g, xm, m ? ym - 14 : ym + 30, `${wd(b)}点 ${num(D.Tm)} ℃`, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: la });
        if (s === 4) pulse(g, [xm, ym], k, "key", 10);
      }

      // 第 6 步：各段状态与字母
      if (a5 > 0){
        const la = S(g, "g", { opacity: sub(a5, 0, 0.6) }), up = !m;      // 熔化：标在曲线下方；凝固：标在上方
        const place = (t, txt, cl) => {
          const e = 0.25, pA = [gx(t - e), gy(b.temp(Math.max(0, t - e)))], pB = [gx(t + e), gy(b.temp(Math.min(TMAX, t + e)))];
          let nv = JY.geo.unit([pB[1] - pA[1], -(pB[0] - pA[0])]); if ((nv[1] < 0) !== up) nv = [-nv[0], -nv[1]];
          const p = [gx(t) + nv[0] * 26, gy(b.temp(t)) + nv[1] * 26 + 6], an = Math.abs(nv[0]) < 0.3 ? "middle" : nv[0] > 0 ? "start" : "end";
          T(la, p[0], p[1], txt, { size: 18, anchor: an, fill: cl, weight: 600 });
        };
        const first = m ? "固态" : "液态", last = m ? "液态" : "固态";
        if (cr){
          place(b.t1 * 0.5, first, "main"); place((b.t1 + b.t2) / 2, "固液共存", "key"); place((b.t2 + TMAX) / 2, last, "main");
          const pts = [[0, "A"], [b.t1, "B"], [b.t2, "C"], [TMAX, "D"]];
          pts.forEach(([t, L], i) => { const x = gx(t), y = gy(b.temp(t));
            S(la, "circle", { cx: x, cy: y, r: 4.5, fill: "ink" });
            if (i === 3) T(la, x + 12, y + 6, "`D`", { size: 19 });
            else if (i === 1) T(la, x - 10, m ? y - 10 : y + 22, "`B`", { size: 19, anchor: "end" });
            else T(la, x + 10, m ? y + 22 : y - 10, "`" + L + "`", { size: 19 }); });
        } else {
          place(1.6, first, "main"); place(6, m ? "变软、变稀" : "变稠、变硬", "key"); place(10.4, last, "main");
        }
      }

      // 卡片：第 5 步对比晶体与非晶体，第 6 步换成结论
      const cA = sub(a4, 0, 0.5) * (1 - sub(a5, 0, 0.5));
      if (cA > 0){
        const cg = JY.card(g, CARD.x, CARD.y, CARD.w, CARD.h, { opacity: cA });
        const mini = (x0, isCr) => { const w = 150, y0 = 462, h = 56, me = isCr === cr, cl = me ? "key" : "aux";
          S(cg, "path", { d: `M${x0} ${y0} L${x0} ${y0 + h} L${x0 + w} ${y0 + h}`, fill: "none", stroke: "ink", "stroke-width": 1.6 });
          let d = ""; for (let i = 0; i <= 30; i++){ const u = i / 30; let v;
            if (isCr) v = u < 0.33 ? u / 0.33 * 0.5 : u < 0.66 ? 0.5 : 0.5 + (u - 0.66) / 0.34 * 0.4; else v = 0.06 + 0.84 * u + 0.08 * Math.sin(Math.PI * u);
            if (!m) v = 1 - v; d += (i ? "L" : "M") + (x0 + 6 + u * (w - 12)).toFixed(1) + " " + (y0 + h - 4 - v * (h - 10)).toFixed(1); }
          S(cg, "path", { d, fill: "none", stroke: cl, "stroke-width": 3, "stroke-linejoin": "round" });
          T(cg, x0 + w / 2, 550, (isCr ? "晶体：有" : "非晶体：没有") + wd(b) + "点", { size: 18, anchor: "middle", fill: cl, weight: me ? 600 : 400, halo: false }); };
        mini(540, true); mini(740, false);
      }
      if (a5 > 0){
        const cg = JY.card(g, CARD.x, CARD.y, CARD.w, CARD.h, { opacity: sub(a5, 0.3, 1) });
        S(cg, "rect", { x: CARD.x, y: CARD.y, width: 6, height: CARD.h, fill: "key" });
        const what = (cr ? "晶体" : "非晶体") + (m ? "熔化" : "凝固") + "：";
        const l1 = what + (m ? "吸收" : "放出") + "热量，温度" + (cr ? "保持不变" : m ? "不断升高" : "不断降低");
        const l2 = cr ? `${wd(b)}点 ${num(D.Tm)} ℃，${m ? "熔化" : "凝固"}过程中固液共存` : `没有${wd(b)}点，${m ? "逐渐变软、变稀" : "逐渐变稠、变硬"}`;
        T(cg, CARD.x + 22, CARD.y + 46, l1, { size: 21, weight: 600, halo: false });
        T(cg, CARD.x + 22, CARD.y + 88, l2, { size: 19, halo: false });
      }
    }
  };
})());
