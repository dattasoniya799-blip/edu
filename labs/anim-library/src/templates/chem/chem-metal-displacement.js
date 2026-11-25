/* 金属与盐溶液的反应 —— 现象、微观粒子交换、方程式、金属活动性顺序 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, geo, seg, pulse } = JY;
  // 物质本身的颜色（规范允许）：溶液、金属、析出物，都配 ink 描边
  const SOL = { blue: "#58A6E3", green: "#BFE3A0", none: "soft" };
  const SOLN = { blue: "蓝色", green: "浅绿色", none: "无色" };
  const WIRE = { Fe: "#6C7379", Cu: "#C77B3B", Al: "#CDD2D7" };
  const COAT = { Cu: "#B4472B", Ag: "#EEF0F2" };
  const EL = {
    Fe: { cn: "铁", col: "alt", colS: "altS", q: "2+", ion: "亚铁离子" },
    Cu: { cn: "铜", col: "key", colS: "keyS", q: "2+", ion: "铜离子" },
    Ag: { cn: "银", col: "main", colS: "mainS", q: "+", ion: "银离子" },
    Al: { cn: "铝", col: "ok", colS: "okS", q: "3+", ion: "铝离子" } };
  const AN = { SO4: { f: "SO_{4}^{2−}", cn: "硫酸根离子" }, NO3: { f: "NO_{3}^{−}", cn: "硝酸根离子" } };
  const RX = {
    "Fe-CuSO4": { A: "Fe", B: "Cu", an: "SO4", salt: "硫酸铜溶液", sol0: "blue", sol1: "green", nOut: 1, nIn: 1, nB0: 2, nAn: 2,
      eq: [["Fe", "+", "CuSO_{4}", "=", "FeSO_{4}", "+", "Cu"]], eqH: "Fe + CuSO<sub>4</sub> = FeSO<sub>4</sub> + Cu" },
    "Cu-AgNO3": { A: "Cu", B: "Ag", an: "NO3", salt: "硝酸银溶液", sol0: "none", sol1: "blue", nOut: 1, nIn: 2, nB0: 3, nAn: 3,
      eq: [["Cu", "+", "2AgNO_{3}", "=", "Cu(NO_{3})_{2}", "+", "2Ag"]], eqH: "Cu + 2AgNO<sub>3</sub> = Cu(NO<sub>3</sub>)<sub>2</sub> + 2Ag" },
    "Al-CuSO4": { A: "Al", B: "Cu", an: "SO4", salt: "硫酸铜溶液", sol0: "blue", sol1: "none", nOut: 2, nIn: 3, nB0: 4, nAn: 4,
      eq: [["2Al", "+", "3CuSO_{4}", "=", "Al_{2}(SO_{4})_{3}", "+", "3Cu"]], eqH: "2Al + 3CuSO<sub>4</sub> = Al<sub>2</sub>(SO<sub>4</sub>)<sub>3</sub> + 3Cu" },
    "Cu-FeSO4": { A: "Cu", B: "Fe", an: "SO4", salt: "硫酸亚铁溶液", sol0: "green", sol1: "green", nOut: 0, nIn: 0, nB0: 2, nAn: 2, none: true,
      eq: [["Cu", "+", "FeSO_{4}"]], eqH: "" } };
  const SERIES = ["K", "Ca", "Na", "Mg", "Al", "Zn", "Fe", "Sn", "Pb", "(H)", "Cu", "Hg", "Ag", "Pt", "Au"];

  // 试管、放大镜
  const TX = 300, TR = 38, TT = 100, TBm = 382, LQ = 168, WX = 300, WT = 56, WB = 348;
  const MC = [575, 235], MR = 165;
  const COLS = [430, 466, 502], ROW = r => 112 + 36 * r, DEPX = 540;
  const BSL = [[630, 130], [630, 270], [690, 222], [685, 330]], NSL = [[630, 200], [690, 160], [690, 282], [630, 340]];
  const ASL = [[586, 160], [586, 300]];
  const OUT_ROWS = { 1: [3], 2: [2, 5] }, DEP_ROWS = { 1: [4], 2: [1, 5], 3: [1, 4, 6] };

  function particle(g, el, x, y, ion, o = 1){
    const E = EL[el], r = 19;
    if (ion){ S(g, "circle", { cx: x, cy: y, r, fill: E.colS, stroke: E.col, "stroke-width": 2.4, opacity: o });
      T(g, x - 1, y + 5, el + "^{" + E.q + "}", { size: 15, anchor: "middle", fill: E.col, weight: 600, halo: false, opacity: o }); }
    else { S(g, "circle", { cx: x, cy: y, r, fill: E.col, stroke: "ink", "stroke-width": 1.6, opacity: o });
      T(g, x, y + 6, el, { size: 17, anchor: "middle", fill: "tX", weight: 600, halo: false, opacity: o }); }
  }
  function anion(g, an, x, y, o = 1){
    S(g, "ellipse", { cx: x, cy: y, rx: 30, ry: 15, fill: "soft", stroke: "aux", "stroke-width": 2, opacity: o });
    T(g, x - 1, y + 5, AN[an].f, { size: 15, anchor: "middle", fill: "aux", weight: 600, halo: false, opacity: o });
  }
  function eqLine(g, x0, y, parts, size){
    let x = x0;
    parts.forEach(p => {
      if (p === "="){ x += 10; S(g, "line", { x1: x, y1: y - size * 0.42, x2: x + 44, y2: y - size * 0.42, stroke: "ink", "stroke-width": 2.2 });
        S(g, "line", { x1: x, y1: y - size * 0.2, x2: x + 44, y2: y - size * 0.2, stroke: "ink", "stroke-width": 2.2 }); x += 54; }
      else if (p === "+"){ x += 11; const t = T(g, x, y, "+", { size, halo: false }); x += t.getComputedTextLength() + 11; }
      else { const t = T(g, x, y, p, { size, weight: 600, halo: false }); x += t.getComputedTextLength(); }
    });
    return x - x0;
  }
  function solShape(top){ const r = TR - 2;
    return `M${TX - r} ${top} L${TX - r} ${TBm - r} A${r} ${r} 0 0 0 ${TX + r} ${TBm - r} L${TX + r} ${top} Z`; }

  return {
    id: "chem-metal-displacement", subject: "化学", module: "金属和金属材料", title: "金属与盐溶液的反应",
    desc: "把金属丝浸入盐溶液：画出现象（析出固体、溶液变色）、粒子交换的微观过程、化学方程式，并用金属活动性顺序解释能否反应。铜与硫酸亚铁溶液是“不反应”的正常情形。",
    kps: ["金属与盐溶液的反应", "金属活动性顺序的应用", "置换反应", "置换反应的微观实质", "铁与盐溶液反应生成亚铁盐"],
    params: [ { key: "reaction", label: "反应", values: ["Fe-CuSO4", "Cu-AgNO3", "Al-CuSO4", "Cu-FeSO4"],
      names: ["铁与硫酸铜溶液", "铜与硝酸银溶液", "铝与硫酸铜溶液", "铜与硫酸亚铁溶液（不反应）"] } ],
    presets: [
      { name: "铁与硫酸铜溶液", p: { reaction: "Fe-CuSO4" } },
      { name: "铜与硝酸银溶液", p: { reaction: "Cu-AgNO3" } },
      { name: "铝与硫酸铜溶液", p: { reaction: "Al-CuSO4" } },
      { name: "铜与硫酸亚铁溶液（不反应）", p: { reaction: "Cu-FeSO4" } } ],
    stepNames: ["放入溶液", "观察现象", "微观过程", "化学方程式", "活动性顺序", "结论"],
    dur: [1300, 1900, 2600, 1300, 1600, 1300],
    caption(P, s){
      const R = RX[P.reaction], A = EL[R.A], B = EL[R.B];
      const ionH = e => `${e}<sup>${EL[e].q}</sup>`, anH = R.an === "SO4" ? "SO<sub>4</sub><sup>2−</sup>" : "NO<sub>3</sub><sup>−</sup>";
      switch (s){
        case 0: return R.A === "Al" ? `把用砂纸打磨过（除去氧化膜）的铝丝浸入${SOLN[R.sol0]}的${R.salt}中。`
          : `把${R.A === "Fe" ? "打磨过的铁丝" : "铜丝"}浸入${SOLN[R.sol0]}的${R.salt}中。`;
        case 1: return R.none ? `过了很久，铜丝表面和溶液都<b>没有变化</b>：无明显现象。`
          : `${A.cn}丝表面覆盖一层<b>${R.B === "Ag" ? "银白色" : "红色"}固体</b>，溶液由<b>${SOLN[R.sol0]}逐渐变成${SOLN[R.sol1]}</b>。`;
        case 2: return R.none ? `${ionH("Fe")} 碰到铜丝表面，铜原子不能把它变成铁原子，<b>粒子没有交换</b>，所以不反应。`
          : R.A === "Fe" ? `铁原子变成<b>亚铁离子 ${ionH("Fe")}</b> 进入溶液，${ionH("Cu")} 变成<b>铜原子</b>附着在铁丝表面；${anH} 没有变。`
          : R.A === "Cu" ? `每个铜原子变成 ${ionH("Cu")} 进入溶液，同时有<b>两个 ${ionH("Ag")} 变成银原子</b>析出；${anH} 没有变。`
          : `每 2 个铝原子变成 ${ionH("Al")} 进入溶液，同时有 <b>3 个 ${ionH("Cu")} 变成铜原子</b>析出；${anH} 没有变。`;
        case 3: return R.none ? `铜与硫酸亚铁溶液<b>不反应</b>，写不出化学方程式。`
          : `化学方程式：<b>${R.eqH}</b>。` + (R.A === "Fe" ? `铁在这里生成的是<b>亚铁盐</b> FeSO<sub>4</sub>。` : R.A === "Al" ? `注意 Al<sub>2</sub>(SO<sub>4</sub>)<sub>3</sub> 的写法。` : "");
        case 4: return R.none ? `金属活动性顺序里，<b>铜排在铁后面</b>，不能把铁从它的盐溶液里置换出来。`
          : `金属活动性顺序里，<b>${A.cn}排在${B.cn}前面</b>，所以${A.cn}能把${B.cn}从它的盐溶液里置换出来。`;
        default: return R.none ? `<b>铜排在铁后面，所以不反应。</b>这个实验也能说明金属活动性：Fe &gt; Cu。`
          : `规律：<b>前面的金属能把后面的金属从它们化合物的溶液里置换出来</b>。由此可知 ${R.A} &gt; ${R.B}。`;
      }
    },
    draw(g, P, s, k){
      const R = RX[P.reaction], A = EL[R.A], B = EL[R.B];
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "金属与盐溶液的反应", { size: 27, fill: "main", weight: 600, halo: false });

      // ---- 试管、溶液、金属丝 ----
      const ch = R.none ? 0 : ease(sub(a1, 0.1, 0.9));
      const o0 = clamp(a0 * 2.5, 0, 1);
      const lt = lerp(TBm, LQ, ease(sub(a0, 0, 0.45)));
      if (lt < TBm){
        S(g, "path", { d: solShape(lt), fill: SOL[R.sol0], opacity: o0 * (1 - ch) });
        if (ch > 0) S(g, "path", { d: solShape(lt), fill: SOL[R.sol1], opacity: ch });
        S(g, "line", { x1: TX - TR + 2, y1: lt, x2: TX + TR - 2, y2: lt, stroke: "ink", "stroke-width": 1.4, opacity: o0 });
      }
      const wd = lerp(-90, 0, ease(sub(a0, 0.45, 0.85)));
      if (a0 > 0.45){
        S(g, "rect", { x: WX - 5, y: WT + wd, width: 10, height: WB - WT, rx: 4, fill: WIRE[R.A], stroke: "ink", "stroke-width": 1.8 });
        // 析出的固体
        if (ch > 0){
          const cg = S(g, "g", { opacity: ch });
          if (R.B === "Ag"){
            for (let y = LQ + 14; y < WB - 4; y += 15){ const sd = (y / 15) % 2 ? 1 : -1, L = 9 + (y % 4);
              const p0 = [WX + sd * 5, y], p1 = [WX + sd * (5 + L), y - 5], p2 = [WX + sd * (5 + L * 0.6), y - 10];
              S(cg, "path", { d: `M${p0[0]} ${p0[1]} L${p1[0]} ${p1[1]} M${lerp(p0[0], p1[0], 0.5)} ${lerp(p0[1], p1[1], 0.5)} L${p2[0]} ${p2[1]}`, stroke: "ink", "stroke-width": 4.2, "stroke-linecap": "round" });
              S(cg, "path", { d: `M${p0[0]} ${p0[1]} L${p1[0]} ${p1[1]} M${lerp(p0[0], p1[0], 0.5)} ${lerp(p0[1], p1[1], 0.5)} L${p2[0]} ${p2[1]}`, stroke: COAT.Ag, "stroke-width": 2.4, "stroke-linecap": "round" }); }
          } else {
            let d = `M${WX - 7} ${LQ + 6}`;
            for (let y = LQ + 6; y <= WB; y += 8) d += ` L${WX - 7 - ((y / 8) % 2) * 2.5} ${y}`;
            d += ` L${WX + 7} ${WB}`;
            for (let y = WB; y >= LQ + 6; y -= 8) d += ` L${WX + 7 + ((y / 8) % 2) * 2.5} ${y}`;
            S(cg, "path", { d: d + "Z", fill: COAT.Cu, stroke: "ink", "stroke-width": 1.4, "stroke-linejoin": "round" });
          }
        }
      }
      const tg = S(g, "g", { opacity: o0 });
      S(tg, "path", { d: `M${TX - TR} ${TT} L${TX - TR} ${TBm - TR} A${TR} ${TR} 0 0 0 ${TX + TR} ${TBm - TR} L${TX + TR} ${TT}`, fill: "none", stroke: "ink", "stroke-width": 3, "stroke-linejoin": "round" });
      S(tg, "path", { d: `M${TX - TR - 6} ${TT - 4} L${TX - TR} ${TT} M${TX + TR + 6} ${TT - 4} L${TX + TR} ${TT}`, stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" });
      // 文字
      const la = sub(a0, 0.6, 1);
      if (la > 0){
        T(g, WX + 14, 72, A.cn + "丝", { size: 19, weight: 600, opacity: la });
        T(g, 246, 300, R.salt, { size: 19, anchor: "end", opacity: la });
        const c0 = SOLN[R.sol0], c1 = SOLN[R.sol1];
        T(g, 246, 328, R.none || a1 <= 0 ? c0 : c0 + " → " + c1, { size: 19, anchor: "end", fill: a1 > 0 && !R.none ? "key" : "aux", weight: a1 > 0 ? 600 : 400, opacity: la });
      }
      if (a1 > 0) T(g, 246, 222, R.none ? "无明显现象" : "表面析出" + (R.B === "Ag" ? "银白色" : "红色") + "固体", { size: 19, anchor: "end", fill: "key", weight: 600, opacity: sub(a1, 0.5, 1) });

      // ---- 微观放大 ----
      if (a2 > 0){
        const gr = easeOut(sub(a2, 0, 0.2)), spot = [WX, 262];
        S(g, "circle", { cx: spot[0], cy: spot[1], r: 20, fill: "none", stroke: "aux", "stroke-width": 2, "stroke-dasharray": "5 4", opacity: gr });
        [-1, 1].forEach(sg => { const ang = Math.PI + sg * 0.62, q = [MC[0] + MR * Math.cos(ang), MC[1] + MR * Math.sin(ang)];
          seg(g, [spot[0] + 14, spot[1] + sg * 14], q, { color: "aux", width: 1.8, dash: "5 5", opacity: gr }); });
        const mg = S(g, "g", { opacity: gr, transform: `translate(${MC[0] * (1 - gr)} ${MC[1] * (1 - gr)}) scale(${Math.max(gr, 0.001)})` });
        const cid = JY.uid("mic"), cp = S(S(mg, "defs", {}), "clipPath", { id: cid }); S(cp, "circle", { cx: MC[0], cy: MC[1], r: MR });
        S(mg, "circle", { cx: MC[0], cy: MC[1], r: MR, fill: SOL[R.sol0], "fill-opacity": 0.35 });
        const inner = S(mg, "g", { "clip-path": `url(#${cid})` });
        const outRows = OUT_ROWS[R.nOut] || [], depRows = DEP_ROWS[R.nIn] || [];
        const pOut = ease(sub(a2, 0.25, 0.65)), pIn = ease(sub(a2, 0.5, 0.95));
        // 金属晶体（A 原子）
        for (let r = 0; r < 8; r++) COLS.forEach((x, c) => { if (c === 2 && outRows.includes(r)) return;
          if (geo.dist([x, ROW(r)], MC) > MR - 5) return;           // 圆心快出圆的不画，免得露出半个字
          particle(inner, R.A, x, ROW(r), false); });
        // 阴离子：不变
        for (let i = 0; i < R.nAn; i++) anion(inner, R.an, NSL[i][0], NSL[i][1]);
        // B 离子：前 nIn 个按 y 排序后去表面变成原子
        const bIdx = [...Array(R.nB0).keys()];
        const goers = bIdx.slice(0, R.nIn).sort((i, j) => BSL[i][1] - BSL[j][1]);
        bIdx.forEach(i => {
          const gi = goers.indexOf(i);
          if (gi < 0){
            if (R.none && i === 1){                       // 不反应：碰一下又回去
              const u = sub(a2, 0.3, 0.9), tgt = [DEPX + 4, ROW(4)], bump = Math.sin(Math.PI * u);
              const p = geo.lerp(BSL[i], tgt, bump * 0.92);
              particle(inner, R.B, p[0], p[1], true);
              if (u > 0.5){ const oo = sub(u, 0.5, 0.8);
                arrow(inner, BSL[i][0] - 24, BSL[i][1] - 8, DEPX + 26, ROW(4) - 10, "aux", 2, { dash: "5 4", opacity: oo });
                arrow(inner, DEPX + 30, ROW(4) + 12, BSL[i][0] - 26, BSL[i][1] + 14, "aux", 2, { dash: "5 4", opacity: oo });
                T(inner, 556, ROW(6) + 6, "不交换", { size: 17, fill: "key", weight: 600, opacity: oo }); }
            } else particle(inner, R.B, BSL[i][0], BSL[i][1], true);
            return;
          }
          const tgt = [DEPX, ROW(depRows[gi])], p = geo.lerp(BSL[i], tgt, pIn);
          particle(inner, R.B, p[0], p[1], pIn < 0.85);
        });
        // A 原子离开表面，变成离子
        outRows.forEach((r, i) => { const p = geo.lerp([COLS[2], ROW(r)], ASL[i], pOut); particle(inner, R.A, p[0], p[1], pOut > 0.35); });
        S(mg, "circle", { cx: MC[0], cy: MC[1], r: MR, fill: "none", stroke: "ink", "stroke-width": 3 });
        if (!R.none && pIn > 0.95) outRows.length && depRows.forEach(r => pulse(inner, [DEPX, ROW(r)], sub(a2, 0.95, 1), "key", 16));

        // 图例
        const items = R.none ? [[R.A, false], [R.B, true], ["an"]] : [[R.A, false], [R.A, true], [R.B, true], [R.B, false], ["an"]];
        items.forEach((it, i) => { const y = 92 + i * 46, o = sub(a2, 0.1 + i * 0.04, 0.3 + i * 0.04);
          if (it[0] === "an"){ anion(g, R.an, 790, y, o); T(g, 828, y + 6, AN[R.an].cn, { size: 17, opacity: o }); }
          else { particle(g, it[0], 790, y, it[1], o); T(g, 828, y + 6, it[1] ? EL[it[0]].ion : EL[it[0]].cn + "原子", { size: 17, opacity: o }); } });
        if (!R.none){
          const ta = sub(a2, 0.9, 1);
          T(g, MC[0] - 14, 426, `${R.A} 原子 → ${R.A}^{${A.q}}（进入溶液）`, { size: 18, anchor: "end", fill: A.col, weight: 600, opacity: ta });
          T(g, MC[0] + 14, 426, `${R.B}^{${B.q}} → ${R.B} 原子（析出）`, { size: 18, fill: B.col, weight: 600, opacity: ta });
        }
      }

      // ---- 方程式 ----
      if (a3 > 0){
        const eg = S(g, "g", { opacity: a3 }), y = 468, size = 26;
        const w = eqLine(eg, 0, y, R.eq[0], size);
        let tw = w;
        if (R.none){ T(eg, w + 26, y, "→ 不反应", { size: 24, weight: 600, fill: "key", halo: false }); tw = w + 26 + 104; }
        eg.setAttribute("transform", `translate(${480 - tw / 2} 0)`);
      }

      // ---- 金属活动性顺序 ----
      if (a4 > 0){
        const sg = S(g, "g", { opacity: sub(a4, 0, 0.3) }), x0 = 72, dx = 58.3, y = 522;
        const xs = SERIES.map((_, i) => x0 + i * dx), ia = SERIES.indexOf(R.A), ib = SERIES.indexOf(R.B);
        S(sg, "rect", { x: 40, y: y - 26, width: 880, height: 38, rx: 8, fill: "soft" });
        [[ia, A.col], [ib, B.col]].forEach(([i, c]) => { const hl = sub(a4, 0.3, 0.6);
          S(g, "rect", { x: xs[i] - 26, y: y - 26, width: 52, height: 38, rx: 7, fill: c + "S", stroke: c, "stroke-width": 2.4, opacity: hl }); });
        SERIES.forEach((e, i) => T(g, xs[i], y, e, { size: 21, anchor: "middle", weight: i === ia || i === ib ? 600 : 400, fill: i === ia ? A.col : i === ib ? B.col : "ink", halo: false, opacity: sub(a4, 0, 0.3) }));
        T(g, 40, y - 36, "金属活动性顺序（由强到弱）", { size: 16, fill: "aux", opacity: sub(a4, 0, 0.3) });
        // 从 A 指向 B 的弧形箭头
        const ar = sub(a4, 0.5, 1);
        if (ar > 0){
          const xa = xs[ia], xb = xs[ib], yb = y + 18, mid = (xa + xb) / 2, dep = 18;
          const ag = S(g, "g", { opacity: ar });
          S(ag, "path", { d: `M${xa} ${yb} Q${mid} ${yb + dep * 2} ${xb} ${yb}`, fill: "none", stroke: R.none ? "aux" : "ok", "stroke-width": 2.6, "stroke-dasharray": R.none ? "6 5" : null });
          const ang = Math.atan2(yb - (yb + dep * 2), xb - mid), h = 11;
          S(ag, "polygon", { points: `${xb},${yb} ${xb - h * Math.cos(ang - 0.45)},${yb - h * Math.sin(ang - 0.45)} ${xb - h * Math.cos(ang + 0.45)},${yb - h * Math.sin(ang + 0.45)}`, fill: R.none ? "aux" : "ok" });
          T(ag, mid, yb + dep + 6, R.none ? "×" : "", { size: 22, anchor: "middle", fill: "key", weight: 600 });
        }
      }

      // ---- 结论 ----
      if (a5 > 0){
        T(g, 480, 588, R.none ? "铜排在铁后面，不能置换出铁 —— 不反应" : "前面的金属能把后面的金属从它们化合物的溶液里置换出来",
          { size: 21, anchor: "middle", weight: 600, fill: R.none ? "key" : "ok", opacity: a5 });
      }
    }
  };
})());
