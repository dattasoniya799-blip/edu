/* 金属活动性顺序：顺序表 → 三条规律 → 按“两金夹一盐 / 两盐夹一金”设计实验验证三种金属的顺序 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, pulse, uid } = JY;
  const SER = [["K", "钾"], ["Ca", "钙"], ["Na", "钠"], ["Mg", "镁"], ["Al", "铝"], ["Zn", "锌"], ["Fe", "铁"], ["Sn", "锡"], ["Pb", "铅"], ["(H)", "(氢)"],
    ["Cu", "铜"], ["Hg", "汞"], ["Ag", "银"], ["Pt", "铂"], ["Au", "金"]];
  const IDX = {}; SER.forEach((e, i) => IDX[e[0]] = i);
  const CW = 56, CX = i => 480 - SER.length * CW / 2 + CW / 2 + i * CW;
  const USE = ["Mg", "Al", "Zn", "Fe", "Cu", "Ag"];
  const ZH = { Mg: "镁", Al: "铝", Zn: "锌", Fe: "铁", Cu: "铜", Ag: "银" };
  const PIECE = { Mg: "镁条", Al: "铝丝", Zn: "锌片", Fe: "铁丝", Cu: "铜丝", Ag: "银丝" };
  const VAL = { Mg: 2, Al: 3, Zn: 2, Fe: 2, Cu: 2, Ag: 1 };              // 置换反应里铁显 +2 价
  const ANION = { Mg: "SO4", Al: "SO4", Zn: "SO4", Fe: "SO4", Cu: "SO4", Ag: "NO3" };
  const SALTZH = { Mg: "硫酸镁", Al: "硫酸铝", Zn: "硫酸锌", Fe: "硫酸亚铁", Cu: "硫酸铜", Ag: "硝酸银" };
  const CHG = { SO4: 2, NO3: 1 };
  // 物质本身的颜色（允许写色值）：溶液、金属、析出物
  const SOLC = { Fe: "#9ED39A", Cu: "#3B8FE0" };                          // 其余盐溶液无色
  const SOLN = { Fe: "浅绿色", Cu: "蓝色" };
  const STRIP = { Mg: "#C9CED2", Al: "#D5D9DC", Zn: "#B7BEC4", Fe: "#878E95", Cu: "#C2693A", Ag: "#E2E5E8" };
  const DEP = { Cu: "#B4532A", Ag: "#EEF0F2", Fe: "#2F2F2F", Zn: "#8C959B", Al: "#8C959B" };
  const DEPN = { Cu: "红色", Ag: "银白色", Fe: "黑色" };
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  /* 盐的化学式（纯文本，如 "Al2(SO4)3"）及其中金属原子数 a、酸根数 b */
  function salt(X, A){ const c = CHG[A], v = VAL[X], d = gcd(c, v), a = c / d, b = v / d;
    return { f: X + (a > 1 ? a : "") + (b > 1 ? "(" + A + ")" + b : A), a, b }; }
  const fT = f => f.replace(/(\d+)/g, "_{$1}");
  const fH = f => f.replace(/(\d+)/g, "<sub>$1</sub>");
  /* 金属 X 放进金属 Y 的盐溶液：X 比 Y 活泼才反应 */
  function tubeOf(X, Y){
    const A = ANION[Y], sy = salt(Y, A), sx = salt(X, A), react = IDX[X] < IDX[Y];
    let eq = null;
    if (react){ let best = null;                                         // 配平：x X + y 盐Y = z 盐X + w Y
      for (let z = 1; z <= 6; z++) for (let y = 1; y <= 6; y++){ if (y * sy.b !== z * sx.b) continue; const x = z * sx.a, w = y * sy.a;
        if (!best || x + y + z + w < best.s) best = { x, y, z, w, s: x + y + z + w }; }
      eq = { L: [[best.x, X], [best.y, sy.f]], R: [[best.z, sx.f], [best.w, Y]] }; }
    const from = SOLC[Y] || null, to = react ? (SOLC[X] || null) : from;
    let p1 = "无明显现象", p2 = "";
    if (react){ p1 = `表面有${DEPN[Y] || ""}固体析出`;
      const fn = SOLN[Y] || "无色", tn = SOLN[X] || "无色";
      p2 = fn === tn ? `溶液仍为${fn}` : `溶液由${fn}变为${tn}`; }
    return { X, Y, saltF: sy.f, react, eq, from, to, p1, p2 };
  }
  function build(P){
    const ms = P.metals.slice().sort((a, b) => IDX[a] - IDX[b]), [Sm, Mm, Wm] = ms;
    const tubes = P.scheme === "mid-salt" ? [tubeOf(Sm, Mm), tubeOf(Wm, Mm)] : [tubeOf(Mm, Sm), tubeOf(Mm, Wm)];
    return { ms, S: Sm, M: Mm, W: Wm, tubes };
  }
  /* 化学方程式：等号是两条线，条件写在上面。返回组（已居中到 cx） */
  function equation(g, cx, y, eq, o = {}){
    const size = o.size || 26, gg = S(g, "g", { opacity: o.opacity }); let x = 0;
    const term = ([n, f]) => (n > 1 ? n : "") + fT(f);
    const put = (s, sz, w) => { const t = T(gg, x, y, s, { size: sz, weight: w, halo: false, fill: o.fill }); x += t.getComputedTextLength(); };
    eq.L.forEach((m, i) => { if (i){ x += 10; put("+", size * 0.9, 400); x += 10; } put(term(m), size, 600); });
    x += 10; const ew = 44; S(gg, "line", { x1: x, y1: y - size * 0.42, x2: x + ew, y2: y - size * 0.42, stroke: o.fill || "ink", "stroke-width": 2.2 });
    S(gg, "line", { x1: x, y1: y - size * 0.2, x2: x + ew, y2: y - size * 0.2, stroke: o.fill || "ink", "stroke-width": 2.2 }); x += ew + 10;
    eq.R.forEach((m, i) => { if (i){ x += 10; put("+", size * 0.9, 400); x += 10; } put(term(m), size, 600); });
    gg.setAttribute("transform", `translate(${cx - x / 2},0)`);
    return gg;
  }
  /* 试管轮廓路径 */
  const tubePath = (x, top, bot, w) => `M${x - w / 2} ${top} L${x - w / 2} ${bot - w / 2} A${w / 2} ${w / 2} 0 0 0 ${x + w / 2} ${bot - w / 2} L${x + w / 2} ${top}`;
  const TW = 50, TT = 352, TB = 520, LV = 422, ST0 = 334, ST1 = 492, SW = 12;   // 试管宽、管口、管底、液面、金属条上下端
  const TX = [96, 404];
  return {
    id: "chem-metal-activity", subject: "化学", module: "金属和金属材料", title: "金属活动性顺序",
    desc: "列出金属活动性顺序表并讲两条规律（与酸反应、与盐溶液的置换），再对给定的三种金属按“两金夹一盐”或“两盐夹一金”设计实验，画出每支试管的现象和结论。",
    kps: ["金属活动性顺序", "金属与酸的反应", "金属与盐溶液的反应（置换反应）", "设计实验比较金属的活动性", "两金夹一盐、两盐夹一金"],
    params: [
      { key: "metals", label: "三种金属", type: "json", desc: "数组，3 种不同的金属，从 Mg、Al、Zn、Fe、Cu、Ag 中选，顺序随意，如 [\"Zn\",\"Fe\",\"Cu\"]" },
      { key: "scheme", label: "验证方案", values: ["mid-salt", "mid-metal"], names: ["两金夹一盐", "两盐夹一金"] } ],
    presets: [
      { name: "锌、铁、铜（两金夹一盐）", p: { metals: ["Zn", "Fe", "Cu"], scheme: "mid-salt" } },
      { name: "锌、铁、铜（两盐夹一金）", p: { metals: ["Zn", "Fe", "Cu"], scheme: "mid-metal" } },
      { name: "铝、铜、银（两盐夹一金）", p: { metals: ["Al", "Cu", "Ag"], scheme: "mid-metal" } },
      { name: "铁、铜、银（两金夹一盐）", p: { metals: ["Fe", "Cu", "Ag"], scheme: "mid-salt" } },
      { name: "镁、锌、铁（两金夹一盐）", p: { metals: ["Mg", "Zn", "Fe"], scheme: "mid-salt" } },
      { name: "填错的例子（金属重复）", bad: true, p: { metals: ["Fe", "Fe", "Cu"], scheme: "mid-salt" } } ],
    validate(P){
      const m = P.metals;
      if (!Array.isArray(m) || m.length !== 3) return "“metals”必须是含 3 种金属的数组，如 [\"Zn\",\"Fe\",\"Cu\"]。";
      const badOne = m.find(x => !USE.includes(x)); if (badOne !== undefined) return `“${badOne}”不在可选范围内。只能从 Mg、Al、Zn、Fe、Cu、Ag 中选（注意大小写）。`;
      if (new Set(m).size !== 3) return `三种金属必须互不相同，现在是 ${m.join("、")}。请换掉重复的那一种。`;
      return null;
    },
    stepNames: ["顺序表", "越前越活泼", "与酸反应", "与盐溶液反应", "设计实验", "观察现象", "得出结论"],
    caption(P, s){
      const b = build(P), [t1, t2] = b.tubes, ms = b.ms.join("、");
      const before = b.ms.filter(x => IDX[x] < IDX["(H)"]), after = b.ms.filter(x => IDX[x] > IDX["(H)"]);
      const salts = b.tubes.map(t => fH(t.saltF) + " 溶液");
      switch (s){
        case 0: return `这是常见金属的<b>活动性顺序</b>：K Ca Na Mg Al Zn Fe Sn Pb (H) Cu Hg Ag Pt Au。`;
        case 1: return `在这个顺序里，金属的位置<b>越靠前，活动性越强</b>。`;
        case 2: return `排在<b>氢前面</b>的金属能与稀盐酸、稀硫酸反应放出氢气，氢后面的不能。这里${before.length ? before.join("、") + " 在氢前" : ""}${before.length && after.length ? "，" : ""}${after.length ? after.join("、") + " 在氢后" : ""}。`;
        case 3: return `位于前面的金属能把位于后面的金属从它们的<b>盐溶液</b>里置换出来（K、Ca、Na 除外）。`;
        case 4: return P.scheme === "mid-salt"
          ? `验证 ${ms} 的顺序用<b>两金夹一盐</b>：两头的 ${b.S}、${b.W}（先用砂纸打磨）分别放进中间金属的 ${salts[0]}。`
          : `验证 ${ms} 的顺序用<b>两盐夹一金</b>：中间的 ${b.M}（先用砂纸打磨）分别放进 ${salts[0]}、${salts[1]}。`;
        case 5: return b.tubes.map((t, i) => `${"①②"[i]} ${t.react ? PIECE[t.X] + t.p1 + "，" + t.p2 : "无明显现象"}`).join("；") + "。";
        default: { const inf = t => t.react ? `${t.X} 比 ${t.Y} 活泼` : `${t.X} 不如 ${t.Y} 活泼`;
          return `① 说明 ${inf(t1)}，② 说明 ${inf(t2)}，所以活动性 <b>${b.S} &gt; ${b.M} &gt; ${b.W}</b>。`; }
      }
    },
    draw(g, P, s, k){
      const b = build(P);
      T(g, 24, 38, "金属活动性顺序", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
      const RY = 104;
      // 第 4 步：选中的三种金属在表里框出来
      if (a4 > 0) b.ms.forEach((m, j) => { const x = CX(IDX[m]), t = easeOut(sub(a4, j * 0.12, 0.4 + j * 0.12));
        S(g, "rect", { x: x - 25, y: RY - 30, width: 50, height: 66, rx: 9, fill: "keyS", stroke: "key", "stroke-width": 2, opacity: t }); });
      // 第 1 步：顺序表逐个出现
      SER.forEach(([e, zh], i) => { const t = sub(a0, i / SER.length * 0.75, i / SER.length * 0.75 + 0.25); if (t <= 0) return;
        const isH = e === "(H)", hi = isH && a2 > 0;
        T(g, CX(i), RY - (1 - easeOut(t)) * 14, e, { size: isH ? 22 : 26, weight: 600, anchor: "middle", fill: hi ? "key" : "ink", opacity: t, halo: false });
        T(g, CX(i), RY + 26, zh, { size: 17, anchor: "middle", fill: hi ? "key" : "aux", opacity: t, halo: false }); });
      // 第 2 步：越靠前越活泼
      if (a1 > 0){
        const x0 = CX(0) - 22, x1 = CX(SER.length - 1) + 22;
        arrow(g, x0, 160, lerp(x0, x1, ease(sub(a1, 0, 0.7))), 160, "main", 3);
        T(g, 480, 188, "金属活动性由强逐渐减弱", { size: 19, anchor: "middle", fill: "main", weight: 600, opacity: sub(a1, 0.5, 1), halo: false });
      }
      // 第 3 步：氢前、氢后
      if (a2 > 0){
        const xh = CX(IDX["(H)"]);
        S(g, "line", { x1: xh - 28, y1: RY - 34, x2: xh - 28, y2: RY + 40, stroke: "key", "stroke-width": 2, "stroke-dasharray": "6 5", opacity: sub(a2, 0, 0.3) });
        S(g, "line", { x1: xh + 28, y1: RY - 34, x2: xh + 28, y2: RY + 40, stroke: "key", "stroke-width": 2, "stroke-dasharray": "6 5", opacity: sub(a2, 0, 0.3) });
        const br = (xa, xb, col, txt, t) => { if (t <= 0) return; const gg = S(g, "g", { opacity: t });
          S(gg, "path", { d: `M${xa} 206 L${xa} 214 L${xb} 214 L${xb} 206`, fill: "none", stroke: col, "stroke-width": 2 });
          T(gg, (xa + xb) / 2, 240, txt, { size: 18, anchor: "middle", fill: col, halo: false }); };
        br(CX(0) - 22, CX(8) + 22, "ok", "能与稀盐酸、稀硫酸反应，放出氢气", sub(a2, 0.25, 0.65));
        br(CX(10) - 22, CX(14) + 22, "aux", "不能置换出酸中的氢", sub(a2, 0.55, 1));
      }
      // 第 4 步：与盐溶液
      if (a3 > 0){
        const gg = S(g, "g", { opacity: sub(a3, 0, 0.6) });
        const ta = T(gg, 0, 284, "前面的金属能把后面的金属从它们的盐溶液里置换出来", { size: 19, weight: 600, fill: "main", halo: false });
        const tb = T(gg, 0, 284, "（K、Ca、Na 除外）", { size: 16, fill: "aux", halo: false });
        const wa = ta.getComputedTextLength(), wb = tb.getComputedTextLength(), x0 = 480 - (wa + wb + 6) / 2;
        ta.setAttribute("x", x0); tb.setAttribute("x", x0 + wa + 6);
      }
      // 第 5~7 步：两支试管
      if (a4 > 0){
        b.tubes.forEach((t, i) => {
          const x = TX[i], tin = sub(a4, 0.15 + i * 0.25, 0.6 + i * 0.25); if (tin <= 0) return;
          const gg = S(g, "g", { opacity: clamp(tin * 3, 0, 1) });
          const cid = uid("tb"), cp = S(S(gg, "defs", {}), "clipPath", { id: cid }); S(cp, "path", { d: tubePath(x, TT, TB, TW) + "Z" });
          // 溶液：先铺一层无色液体，再叠上溶液本身的颜色
          const r = a5, lvTop = lerp(TB, LV, easeOut(clamp(tin * 1.6, 0, 1)));
          const liq = S(gg, "g", { "clip-path": `url(#${cid})` });
          S(liq, "rect", { x: x - TW, y: lvTop, width: TW * 2, height: TB - lvTop + 4, fill: "liquid", opacity: 0.55 });
          const cA = t.from, cB = t.to, mix = t.react ? ease(sub(r, 0.2, 1)) : 0;
          if (cA) S(liq, "rect", { x: x - TW, y: lvTop, width: TW * 2, height: TB - lvTop + 4, fill: cA, opacity: cA === cB ? 0.85 : 0.85 * (1 - mix) });
          if (cB && cB !== cA) S(liq, "rect", { x: x - TW, y: lvTop, width: TW * 2, height: TB - lvTop + 4, fill: cB, opacity: 0.85 * mix });
          // 金属条：从上方放进溶液
          const drop = (1 - ease(sub(tin, 0.45, 1))) * 70, sy0 = ST0 - drop, sy1 = ST1 - drop;
          S(gg, "rect", { x: x - SW / 2, y: sy0, width: SW, height: sy1 - sy0, rx: 2, fill: STRIP[t.X], stroke: "ink", "stroke-width": 1.6 });
          // 析出的金属：浸在液面下的部分长出一层
          if (t.react && r > 0){ const dep = easeOut(sub(r, 0, 0.8)), n = 9;
            for (let j = 0; j < n; j++){ const yy = LV + 8 + (ST1 - LV - 12) * j / (n - 1), side = j % 2 ? 1 : -1;
              const rr = (3 + 2.2 * ((j * 7) % 3) / 2) * dep; if (rr < 0.3) continue;
              S(gg, "circle", { cx: x + side * (SW / 2 + rr * 0.35), cy: yy, r: rr, fill: DEP[t.Y], stroke: "ink", "stroke-width": 0.9 });
              S(gg, "circle", { cx: x - side * (SW / 2 + rr * 0.25), cy: yy + 6, r: rr * 0.8, fill: DEP[t.Y], stroke: "ink", "stroke-width": 0.9 }); } }
          S(gg, "path", { d: tubePath(x, TT, TB, TW), fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
          S(gg, "path", { d: `M${x - TW / 2 - 5} ${TT - 3} L${x - TW / 2} ${TT + 2} M${x + TW / 2 + 5} ${TT - 3} L${x + TW / 2} ${TT + 2}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
          T(gg, x, TT - 30, "①②"[i], { size: 22, anchor: "middle", weight: 600, halo: false });
          // 试剂
          const lx = x + TW / 2 + 22;
          T(gg, lx, 384, PIECE[t.X] + "（" + t.X + "）", { size: 19, weight: 600, halo: false });
          T(gg, lx, 412, "放入 " + fT(t.saltF) + " 溶液", { size: 18, halo: false });
          // 现象
          if (a5 > 0){ const p = S(g, "g", { opacity: sub(a5, 0.3, 0.8) });
            T(p, lx, 448, t.react ? t.p1 : "无明显现象", { size: 18, fill: t.react ? "key" : "aux", weight: 600, halo: false });
            if (t.react) T(p, lx, 474, t.p2, { size: 18, fill: "key", weight: 600, halo: false }); }
          // 推断
          if (a6 > 0){ const p = S(g, "g", { opacity: sub(a6, i * 0.2, 0.4 + i * 0.2) });
            const hi = t.react ? t.X : t.Y, lo = t.react ? t.Y : t.X;
            T(p, lx, 510, "活动性 " + hi + " > " + lo, { size: 19, fill: "ok", weight: 600, halo: false }); }
        });
      }
      if (s === 5) b.tubes.forEach((t, i) => { if (t.react) pulse(g, [TX[i], (LV + ST1) / 2], sub(k, 0, 0.6), "key", 30); });
      // 第 7 步：结论卡片和方程式
      if (a6 > 0){
        const gg = S(g, "g", { opacity: sub(a6, 0.4, 0.9) }), x0 = 690, y0 = 338, w = 246, h = 180;
        S(gg, "rect", { x: x0, y: y0, width: w, height: h, rx: 10, fill: "soft" });
        S(gg, "rect", { x: x0, y: y0, width: 6, height: h, fill: "ok" });
        T(gg, x0 + 22, y0 + 38, "结论：金属活动性", { size: 20, weight: 600, halo: false });
        T(gg, x0 + w / 2 + 3, y0 + 98, b.S + " > " + b.M + " > " + b.W, { size: 34, weight: 600, fill: "ok", anchor: "middle", halo: false });
        T(gg, x0 + w / 2 + 3, y0 + 144, ZH[b.S] + " > " + ZH[b.M] + " > " + ZH[b.W], { size: 22, anchor: "middle", halo: false });
        const rt = b.tubes.find(t => t.react);
        if (rt) equation(g, 480, 574, rt.eq, { size: 25, opacity: sub(a6, 0.6, 1) });
      }
    }
  };
})());
