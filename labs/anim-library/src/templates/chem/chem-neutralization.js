/* 中和反应：左边烧杯（酚酞变色）、中间微观示意、右边 pH 曲线，同步演示 */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, lerp, num, pulse, uid } = JY;
  const V0 = 10, C0 = 0.1, VX = 20;                       // 烧杯里 10 mL、两种溶液浓度相同（示意），横轴 0~20 mL
  const VEND = { less: 5, equal: 10, excess: 15 };
  const RED = "#E0407A";                                   // 酚酞在碱性溶液中的红色（物质本身的颜色）
  const BK = { x0: 60, x1: 250, top: 250, bot: 470 }, BCX = 155, MLPX = 7;
  const IC = [400, 300], IR = 120;                         // 微观放大圈
  const PLOT = [600, 84, 905, 420];
  /* 溶液的 pH（考虑水的电离，曲线连续） */
  function pHof(mode, V){
    const tot = V0 + V, ex = (C0 * V0 - C0 * V) / tot;         // 烧杯里原来那种离子的剩余浓度
    const d = mode === "acid2base" ? -ex : ex;                  // [H⁺] − [OH⁻]
    const h = (d + Math.sqrt(d * d + 4e-14)) / 2;
    return -Math.log10(h);
  }
  const M = {
    acid2base: { first: "氢氧化钠溶液", add: "稀盐酸", addS: "盐酸", init: ["Na", "OH"], inc: ["H", "Cl"],
      sol: ["NaOH", "NaOH、NaCl", "NaCl", "NaCl、HCl"], xl: "滴入稀盐酸的体积" },
    base2acid: { first: "稀盐酸", add: "氢氧化钠溶液", addS: "氢氧化钠溶液", init: ["H", "Cl"], inc: ["Na", "OH"],
      sol: ["HCl", "HCl、NaCl", "NaCl", "NaCl、NaOH"], xl: "滴入氢氧化钠溶液的体积" } };
  const ION = { H: { r: 14, fill: "aH", tc: "tH", lab: "H^{+}" }, OH: { r: 17, fill: "aO", tc: "tX", lab: "OH^{−}" },
    Na: { r: 17, fill: "alt", tc: "tX", lab: "Na^{+}" }, Cl: { r: 17, fill: "aCl", tc: "tX", lab: "Cl^{−}" } };
  /* 放大圈里的格位（5×5 去掉四角），按打散的顺序使用 */
  const SLOTS = (() => { const a = []; for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++){ const dx = (c - 2) * 42, dy = (r - 2) * 40; if (Math.hypot(dx, dy) <= 100) a.push([IC[0] + dx + (r % 2 ? 9 : -9), IC[1] + dy]); }
    const ord = [0, 12, 19, 6, 9, 15, 2, 17, 4, 10, 7, 13, 20, 1, 16, 5, 11, 18, 3, 14, 8]; return ord.map(i => a[i]); })();
  function state(P){
    const m = M[P.mode], V = VEND[P.amount], nAdd = { less: 2, equal: 4, excess: 6 }[P.amount], react = Math.min(nAdd, 4);
    const pt = ["less", "equal", "excess"].indexOf(P.amount) + 1;    // 现在处于曲线上的哪个点：1=B 2=C 3=D
    return { m, V, nAdd, react, pt, pH: pHof(P.mode, V) };
  }
  /* 微观粒子：初始的 4 对离子 + 滴入的 nAdd 对离子，H⁺ 与 OH⁻ 结合成水 */
  function micro(P, st){
    const ps = [], [ic, ia] = st.m.init, [jc, ja] = st.m.inc;       // 烧杯里的阳/阴离子，滴入的阳/阴离子
    let si = 0; const slot = () => SLOTS[si++];
    const base = st.m.init.includes("OH") ? "OH" : "H";              // 烧杯里原有的、会参加反应的离子
    const initA = [], initB = [];
    for (let i = 0; i < 4; i++){ initA.push({ sp: ic, p: slot(), init: true }); initB.push({ sp: ia, p: slot(), init: true }); }
    const spect = [...initA, ...initB].filter(o => o.sp !== base), reactive = [...initA, ...initB].filter(o => o.sp === base);
    spect.forEach(o => ps.push(o));
    const incoming = [];
    for (let i = 0; i < st.nAdd; i++){ incoming.push({ sp: jc, i }); incoming.push({ sp: ja, i }); }
    const incR = incoming.filter(o => o.sp === "H" || o.sp === "OH"), incS = incoming.filter(o => !(o.sp === "H" || o.sp === "OH"));
    incS.forEach((o, j) => ps.push({ sp: o.sp, p: slot(), from: j }));
    reactive.forEach((o, j) => { if (j < st.react) ps.push({ sp: o.sp, p: o.p, init: true, water: true, partner: true }); else ps.push(o); });
    incR.forEach((o, j) => { if (j < st.react) ps.push({ sp: o.sp, p: reactive[j].p, from: incS.length + j, water: true }); else ps.push({ sp: o.sp, p: slot(), from: incS.length + j }); });
    return ps;
  }
  function ion(g, sp, x, y, o = 1){
    const d = ION[sp]; S(g, "circle", { cx: x, cy: y, r: d.r, fill: d.fill, stroke: "ink", "stroke-width": 1.6, opacity: o });
    T(g, x, y + 5, d.lab, { size: 15, anchor: "middle", fill: d.tc, weight: 600, halo: false, opacity: o });
  }
  function water(g, x, y, o = 1){
    [[-15, 9], [15, 9]].forEach(([dx, dy]) => S(g, "circle", { cx: x + dx, cy: y + dy, r: 9, fill: "aH", stroke: "ink", "stroke-width": 1.4, opacity: o }));
    S(g, "circle", { cx: x, cy: y - 2, r: 14, fill: "aO", stroke: "ink", "stroke-width": 1.6, opacity: o });
  }
  return {
    id: "chem-neutralization", subject: "化学", module: "酸和碱", title: "中和反应",
    desc: "氢氧化钠溶液与稀盐酸的中和反应：选滴加顺序和滴入的量（不足 / 恰好 / 过量），同步演示烧杯里酚酞的颜色、H⁺ 与 OH⁻ 结合成水的微观过程、pH 变化曲线和曲线上各点的溶质。",
    kps: ["中和反应", "中和反应的微观实质", "酸碱中和过程中 pH 的变化曲线", "中和反应后溶液中溶质的判断", "用酚酞判断反应是否恰好完全"],
    params: [
      { key: "mode", label: "滴加顺序", values: ["acid2base", "base2acid"], names: ["向氢氧化钠溶液中滴加稀盐酸", "向稀盐酸中滴加氢氧化钠溶液"] },
      { key: "amount", label: "滴入的量", values: ["less", "equal", "excess"], names: ["不足", "恰好完全反应", "过量"] } ],
    presets: [
      { name: "碱中滴酸，恰好完全反应", p: { mode: "acid2base", amount: "equal" } },
      { name: "碱中滴酸，盐酸不足", p: { mode: "acid2base", amount: "less" } },
      { name: "碱中滴酸，盐酸过量", p: { mode: "acid2base", amount: "excess" } },
      { name: "酸中滴碱，恰好完全反应", p: { mode: "base2acid", amount: "equal" } },
      { name: "酸中滴碱，碱不足", p: { mode: "base2acid", amount: "less" } },
      { name: "酸中滴碱，碱过量", p: { mode: "base2acid", amount: "excess" } } ],
    stepNames: ["滴入酚酞", "逐滴加入", "看颜色", "微观实质", "化学方程式", "pH 曲线", "各点溶质"],
    dur: [1500, 3000, 1300, 2800, 1400, 1700, 1700],
    caption(P, s){
      const st = state(P), a2b = P.mode === "acid2base", am = P.amount;
      switch (s){
        case 0: return a2b ? `在氢氧化钠溶液中滴入几滴无色酚酞溶液，溶液变成<b>红色</b>（碱性）。` : `在稀盐酸中滴入几滴无色酚酞溶液，溶液<b>不变色</b>（酸性）。`;
        case 1: return `用胶头滴管逐滴加入${st.m.add}，并用玻璃棒不断搅拌。溶液的 pH 逐渐${a2b ? "减小" : "增大"}。`;
        case 2: return a2b ? (am === "less" ? `溶液仍为红色：氢氧化钠还有剩余，溶液呈碱性，pH &gt; 7。`
            : am === "equal" ? `红色<b>恰好褪去</b>：氢氧化钠和盐酸恰好完全反应，溶液呈中性，pH = 7。`
            : `溶液无色，但盐酸已过量，溶液呈酸性，pH &lt; 7。酚酞遇酸性、中性溶液都不变色。`)
          : (am === "less" ? `溶液仍为无色：盐酸还有剩余，溶液呈酸性，pH &lt; 7。`
            : am === "equal" ? `恰好完全反应时溶液呈中性，酚酞<b>仍为无色</b>，只看颜色判断不出“恰好”，要测 pH。`
            : `溶液变成<b>红色</b>：氢氧化钠已过量，溶液呈碱性，pH &gt; 7。`);
        case 3: return `微观实质：<b>H<sup>+</sup> 和 OH<sup>−</sup> 结合成水分子</b>；Na<sup>+</sup> 和 Cl<sup>−</sup> 没有变化，仍留在溶液里。`;
        case 4: return `NaOH + HCl = NaCl + H<sub>2</sub>O。<b>酸与碱作用生成盐和水的反应，叫做中和反应。</b>`;
        case 5: return a2b ? `pH 曲线：开始 pH &gt; 7，随着盐酸加入逐渐减小，恰好完全反应时 pH = 7，盐酸过量后 pH &lt; 7。`
          : `pH 曲线：开始 pH &lt; 7，随着氢氧化钠溶液加入逐渐增大，恰好完全反应时 pH = 7，之后 pH &gt; 7。`;
        default: { const L = ["<i>A</i>", "<i>B</i>", "<i>C</i>", "<i>D</i>"], sol = st.m.sol.map(x => x.replace(/(\d)/g, "<sub>$1</sub>"));
          return `各点的溶质（不计酚酞）：${L.map((l, i) => l + " 点 " + sol[i]).join("；")}。这次滴加后处在 ${L[st.pt]} 点。`; }
      }
    },
    draw(g, P, s, k){
      const st = state(P), a2b = P.mode === "acid2base";
      const a = [0, 1, 2, 3, 4, 5, 6].map(i => vis(s, k, i));
      T(g, 24, 38, "中和反应", { size: 27, fill: "main", weight: 600, halo: false });

      // ---- 当前加入的体积 ----
      const vNow = s < 1 ? 0 : st.V * (s === 1 ? ease(sub(k, 0.05, 0.95)) : 1);
      const pHnow = pHof(P.mode, vNow);
      const phen = a[0] > 0 ? sub(a[0], 0.45, 0.8) : 0;            // 酚酞已经滴进去了多少
      const redA = phen * clamp((pHnow - 8.2) / 1.8, 0, 1);

      // ---- 烧杯 ----
      const lvl = BK.bot - (V0 + vNow) * MLPX;
      S(g, "rect", { x: BK.x0, y: lvl, width: BK.x1 - BK.x0, height: BK.bot - lvl, fill: "liquid" });
      if (redA > 0) S(g, "rect", { x: BK.x0, y: lvl, width: BK.x1 - BK.x0, height: BK.bot - lvl, fill: RED, opacity: 0.85 * redA });
      S(g, "line", { x1: BK.x0, y1: lvl, x2: BK.x1, y2: lvl, stroke: "main", "stroke-width": 1.6 });
      // 玻璃棒（第 2 步搅拌）
      const sw = s === 1 ? Math.sin(k * Math.PI * 10) * 0.06 : 0, rt = [216, 222], rb = [lerp(138, 160, 0.5 + sw * 6), 456];
      S(g, "line", { x1: rt[0], y1: rt[1], x2: rb[0], y2: rb[1], stroke: "ink", "stroke-width": 5, "stroke-linecap": "round" });
      S(g, "line", { x1: rt[0], y1: rt[1], x2: rb[0], y2: rb[1], stroke: "bg", "stroke-width": 2, "stroke-linecap": "round" });
      S(g, "path", { d: `M${BK.x0 - 12} ${BK.top} L${BK.x0} ${BK.top + 8} L${BK.x0} ${BK.bot} L${BK.x1} ${BK.bot} L${BK.x1} ${BK.top + 8} L${BK.x1 + 12} ${BK.top}`, fill: "none", stroke: "ink", "stroke-width": 3.2, "stroke-linejoin": "round", "stroke-linecap": "round" });
      T(g, BCX, 500, st.m.first + " + 酚酞", { size: 18, anchor: "middle", opacity: sub(a[0], 0.5, 1) });
      // 胶头滴管：第 1 步装酚酞，之后装另一种溶液
      const dg = S(g, "g", {});
      S(dg, "path", { d: `M${BCX - 6} 150 L${BCX - 6} 214 L${BCX - 2} 232 L${BCX + 2} 232 L${BCX + 6} 214 L${BCX + 6} 150`, fill: "soft", stroke: "ink", "stroke-width": 2, "stroke-linejoin": "round" });
      S(dg, "ellipse", { cx: BCX, cy: 132, rx: 13, ry: 20, fill: "shade", stroke: "ink", "stroke-width": 2 });
      const labPh = s === 0 ? 1 : 0;
      T(g, BCX - 22, 150, "酚酞溶液", { size: 18, anchor: "end", opacity: labPh });
      T(g, BCX - 22, 150, st.m.add, { size: 18, anchor: "end", fill: "key", weight: 600, opacity: 1 - labPh });
      // 液滴
      const dropAt = (t, fill) => { if (t <= 0 || t >= 1) return; S(g, "circle", { cx: BCX, cy: lerp(236, lvl - 4, t), r: 4.5, fill, stroke: "ink", "stroke-width": 1 }); };
      if (s === 0) [0, 1, 2].forEach(i => dropAt(sub(k, 0.1 + i * 0.15, 0.3 + i * 0.15), "bg"));
      if (s === 1){ const n = 7, t = k * n; dropAt(t < n - 0.5 ? (t % 1) : 0, "liquid"); }
      // 第 3 步：颜色说明
      if (a[2] > 0){
        const txt = a2b ? ["溶液仍为红色", "红色恰好褪去", "红色褪去，呈无色"][st.pt - 1] : ["溶液仍为无色", "溶液仍为无色", "溶液变为红色"][st.pt - 1];
        T(g, BCX, 530, txt, { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: a[2] });
        if (s === 2) pulse(g, [BCX, (lvl + BK.bot) / 2], k, "key", 30);
      }

      // ---- 微观放大 ----
      if (a[3] > 0){
        const o = sub(a[3], 0, 0.15), gg = S(g, "g", { opacity: o });
        const zc = [205, (lvl + BK.bot) / 2 + 10];
        S(gg, "circle", { cx: zc[0], cy: zc[1], r: 14, fill: "none", stroke: "aux", "stroke-width": 2 });
        const t1 = Math.asin(IR / Math.hypot(IC[0] - zc[0], IC[1] - zc[1])), base = Math.atan2(IC[1] - zc[1], IC[0] - zc[0]);
        [1, -1].forEach(sg => { const an = base + sg * t1 * 0.9, d = Math.hypot(IC[0] - zc[0], IC[1] - zc[1]) * Math.cos(t1 * 0.9) - 4;
          S(gg, "line", { x1: zc[0], y1: zc[1], x2: zc[0] + Math.cos(an) * d, y2: zc[1] + Math.sin(an) * d, stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 5" }); });
        S(gg, "circle", { cx: IC[0], cy: IC[1], r: IR, fill: "bg", stroke: "none" });
        S(gg, "circle", { cx: IC[0], cy: IC[1], r: IR, fill: "liquid", "fill-opacity": 0.55, stroke: "none" });
        const cid = uid("mic"), cp = S(S(gg, "defs", {}), "clipPath", { id: cid }); S(cp, "circle", { cx: IC[0], cy: IC[1], r: IR - 2 });
        const pg = S(gg, "g", { "clip-path": `url(#${cid})` });
        const fly = sub(a[3], 0.15, 0.55), merge = sub(a[3], 0.6, 0.85), ps = micro(P, st);
        const nIn = st.nAdd * 2;
        ps.forEach(p => {
          let x = p.p[0], y = p.p[1], op = 1;
          if (p.from != null){ // 滴进来的离子：从上方依次进入
            const t = ease(clamp(fly * 1.6 - p.from / nIn * 0.6, 0, 1)), sx = IC[0] - 60 + (p.from % 4) * 40, sy = IC[1] - IR - 30;
            const tx = p.water ? p.p[0] + 16 : p.p[0], ty = p.water ? p.p[1] - 14 : p.p[1];
            x = lerp(sx, tx, t); y = lerp(sy, ty, t); op = t > 0 ? 1 : 0;
            if (p.water){ x = lerp(x, p.p[0], merge); y = lerp(y, p.p[1], merge); }
          }
          if (p.water) op *= 1 - merge;
          if (op > 0) ion(pg, p.sp, x, y, op);
          if (p.partner && merge > 0) water(pg, x, y, merge);
        });
        S(gg, "circle", { cx: IC[0], cy: IC[1], r: IR, fill: "none", stroke: "ink", "stroke-width": 2.4 });
        // 图例：水分子
        const lo = sub(a[3], 0.7, 1);
        water(g, IC[0] - 34, IC[1] + IR + 26, lo);
        T(g, IC[0] - 4, IC[1] + IR + 32, "水分子 H_{2}O", { size: 17, opacity: lo });
      }

      // ---- 化学方程式 ----
      if (a[4] > 0){
        const gg = S(g, "g", { opacity: a[4] }), y = 562; let x = 0;
        const put = (t, sz = 30, w = 600) => { const e = T(gg, x, y, t, { size: sz, weight: w, halo: false }); x += e.getComputedTextLength(); };
        put("NaOH"); x += 12; put("+", 30, 400); x += 12; put("HCl"); x += 12;
        S(gg, "line", { x1: x, y1: y - 13, x2: x + 60, y2: y - 13, stroke: "ink", "stroke-width": 2.4 }); S(gg, "line", { x1: x, y1: y - 6, x2: x + 60, y2: y - 6, stroke: "ink", "stroke-width": 2.4 });
        x += 72; put("NaCl"); x += 12; put("+", 30, 400); x += 12; put("H_{2}O");
        gg.setAttribute("transform", `translate(${(600 - x / 2).toFixed(1)},0)`);
        T(g, 600, 516, "中和反应：酸和碱作用生成盐和水", { size: 20, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a[4], 0.4, 1) });
      }

      // ---- pH 曲线 ----
      if (a[1] > 0){
        const pl = JY.plane({ xmin: 0, xmax: VX, ymin: 0, ymax: 14, equal: false, box: PLOT });
        const ao = sub(a[1], 0, 0.2);
        pl.axes(g, { opacity: ao, ticks: false, origin: false, xName: "", yName: "pH" });
        const tg = S(g, "g", { opacity: ao });
        for (let i = 1; i <= 14; i++) S(tg, "line", { x1: pl.sx(0), y1: pl.sy(i), x2: pl.sx(0) + 5, y2: pl.sy(i), stroke: "ink", "stroke-width": 1.4 });
        T(tg, pl.sx(0) - 9, pl.sy(7) + 6, "7", { size: 17, anchor: "end" });
        T(tg, pl.sx(0) - 9, pl.sy(0) + 6, "0", { size: 17, anchor: "end" });
        T(tg, PLOT[2], PLOT[3] + 30, st.m.xl, { size: 18, anchor: "end" });
        const f = x => pHof(P.mode, x);
        // 第 6 步：完整曲线（虚线部分是没有滴加到的）+ pH = 7
        if (a[5] > 0){
          const o5 = sub(a[5], 0, 0.6);
          S(g, "line", { x1: pl.sx(0), y1: pl.sy(7), x2: pl.sx(10), y2: pl.sy(7), stroke: "aux", "stroke-width": 2, "stroke-dasharray": "6 6", opacity: o5 });
          S(g, "line", { x1: pl.sx(10), y1: pl.sy(7), x2: pl.sx(10), y2: pl.sy(0), stroke: "aux", "stroke-width": 2, "stroke-dasharray": "6 6", opacity: o5 });
          if (st.V < VX) pl.plot(g, f, { from: st.V, to: VX, color: "aux", width: 2.6, dash: "7 6", n: 500, opacity: o5, progress: sub(a[5], 0, 0.7) });
          T(g, pl.sx(10) - 12, pl.sy(7) - 12, "恰好完全反应", { size: 17, anchor: "end", fill: "ok", weight: 600, opacity: sub(a[5], 0.5, 1) });
          JY.dot(g, [pl.sx(10), pl.sy(7)], { r: 5.5, color: "ok", opacity: sub(a[5], 0.4, 0.8) });
        }
        if (vNow > 0) pl.plot(g, f, { from: 0, to: vNow, n: 500, noClip: false });
        const cur = [pl.sx(vNow), pl.sy(pHnow)];
        if (a[1] > 0 && vNow >= 0) JY.dot(g, cur, { r: 6, color: "key", opacity: ao });
        if (s === 1 || s === 2) T(g, clamp(cur[0] + 14, PLOT[0] + 10, PLOT[2] - 90), clamp(cur[1] + (a2b ? -14 : 26), PLOT[1] + 20, PLOT[3] - 10), `pH ≈ ${num(pHnow, 1)}`, { size: 17, fill: "key", opacity: s === 2 ? 1 - k : 1 });
        // 第 7 步：各点溶质
        if (a[6] > 0){
          const xs = [0, 5, 10, 15], names = ["A", "B", "C", "D"];
          xs.forEach((xv, i) => {
            const o = sub(a[6], i * 0.18, i * 0.18 + 0.4); if (o <= 0) return;
            const p = [pl.sx(xv), pl.sy(f(xv))], on = i === st.pt, c = on ? "key" : "ink";
            if (i !== st.pt) JY.dot(g, p, { r: 4.5, color: "ink", opacity: o });
            let lx, ly, an = "start";
            if (i === 2){ lx = p[0] + 14; ly = p[1] + 6; }
            else if (i === 0){ lx = p[0] + 14; ly = p[1] - 16; }
            else if (i === 1){ lx = p[0]; an = "middle"; ly = a2b ? p[1] + 38 : p[1] - 30; }
            else { lx = p[0]; an = "middle"; ly = a2b ? p[1] - 22 : p[1] + 38; }
            T(g, lx, ly, "`" + names[i] + "` " + st.m.sol[i].replace(/(\d)/g, "_{$1}"), { size: 18, anchor: an, fill: c, weight: on ? 600 : 400, opacity: o });
          });
        }
      }
    }
  };
})());
