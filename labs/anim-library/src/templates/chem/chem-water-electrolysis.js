/* 电解水：水电解器（霍夫曼式）+ 气体检验 + 微观过程 + 结论 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, uid, pulse } = JY;
  const LX = 150, RX = 370, MX = 260, TW = 17;          // 负极管、正极管、中间储液管的中心 x；玻璃管半宽
  const TOP = 138, ZERO = 144, PXML = 12, TBOT = 490;    // 管顶、0 刻度、每毫升像素、管底
  const EL0 = 404, EL1 = 472;                            // 电极上下端
  const PX = 500, CX = 720;                              // 右栏左边、右栏中线
  const ADD = { NaOH: "氢氧化钠", Na2SO4: "硫酸钠" };
  const R = { H: 16, O: 21 };

  /* 产气进度：第 1 步产生少量，第 2 步到通电结束 */
  function gasF(s, k){ return s === 0 ? 0 : s === 1 ? 0.15 * ease(k) : s === 2 ? 0.15 + 0.85 * ease(k) : 1; }
  function levels(P, f){
    const vH = 2 * P.t * f, vO = P.t * f, D = vH + vO;             // 负极（H₂）与正极（O₂）的气体体积 mL
    const yL = vH < 0.01 ? TOP : ZERO + vH * PXML, yR = vO < 0.01 ? TOP : ZERO + vO * PXML;
    const narrow = (190 - 176) / 6;                                  // 细管段能容纳的体积
    const yC = D <= narrow ? 190 - D * 6 : 176 - (D - narrow) * 2;   // 储液管液面随之上升
    return { vH, vO, yL, yR, yC };
  }
  function flame(g, x, y, h, w, color, op = 1){
    if (h < 1) return;
    S(g, "path", { d: `M${x} ${y} C${x + w * 0.75} ${y} ${x + w * 0.5} ${y - h * 0.5} ${x} ${y - h} C${x - w * 0.5} ${y - h * 0.5} ${x - w * 0.75} ${y} ${x} ${y} Z`,
      fill: color, stroke: "ink", "stroke-width": 1.3, opacity: op });
  }
  function stick(g, F, Tp, op){
    S(g, "line", { x1: F[0], y1: F[1], x2: Tp[0], y2: Tp[1], stroke: "ink", "stroke-width": 8, "stroke-linecap": "round", opacity: op });
    S(g, "line", { x1: F[0], y1: F[1], x2: Tp[0], y2: Tp[1], stroke: "obj", "stroke-width": 5, "stroke-linecap": "round", opacity: op });
  }
  function atom(g, e, x, y, o = 1){
    const r = R[e];
    S(g, "circle", { cx: x, cy: y, r, fill: "a" + e, stroke: "ink", "stroke-width": 2, opacity: o });
    const t = S(g, "text", { x, y: y + r * 0.34, "text-anchor": "middle", "font-size": r * 0.98, "font-weight": 600, fill: e === "H" ? "tH" : "tX", opacity: o });
    t.style.fontFamily = "var(--font-fig)"; t.textContent = e;
  }
  /* 方程式：parts 里 "EQ" 是带条件的等号，"+" 是加号，其余是化学式 */
  function equation(g, cx, y, parts, cond, size = 30){
    const gg = S(g, "g", {}); let x = 0; const eqW = Math.max(70, cond.length * 20 + 26);
    parts.forEach(p => {
      if (p === "EQ"){ x += 10;
        S(gg, "line", { x1: x, y1: y - 13, x2: x + eqW, y2: y - 13, stroke: "ink", "stroke-width": 2.4 });
        S(gg, "line", { x1: x, y1: y - 6, x2: x + eqW, y2: y - 6, stroke: "ink", "stroke-width": 2.4 });
        T(gg, x + eqW / 2, y - 20, cond, { size: 17, anchor: "middle", halo: false }); x += eqW + 10; }
      else if (p === "+"){ x += 12; const t = T(gg, x, y, "+", { size: size - 2, halo: false }); x += t.getComputedTextLength() + 12; }
      else { const t = T(gg, x, y, p, { size, weight: 600, halo: false }); x += t.getComputedTextLength(); }
    });
    gg.setAttribute("transform", `translate(${cx - x / 2},0)`);
    return gg;
  }

  return {
    id: "chem-water-electrolysis", subject: "化学", module: "自然界的水", title: "电解水",
    desc: "水电解器通电后两极产生气体，负极与正极气体体积比约 2 : 1；用木条检验出正极是氧气、负极是氢气；再画水分子分解的微观过程，得出水由氢、氧两种元素组成。参数是通电时间（决定气体多少）。",
    kps: ["电解水实验", "水的组成", "氧气和氢气的检验", "化学变化的微观实质", "分解反应"],
    params: [
      { key: "t", label: "通电时间", min: 2, max: 10, step: 1, unit: "min" },
      { key: "additive", label: "增强导电性的物质", values: ["NaOH", "Na2SO4"], names: ["氢氧化钠", "硫酸钠"] } ],
    presets: [
      { name: "通电 6 分钟", p: { t: 6, additive: "NaOH" } },
      { name: "刚通电不久（2 分钟）", p: { t: 2, additive: "NaOH" } },
      { name: "通电 10 分钟（气体最多）", p: { t: 10, additive: "NaOH" } },
      { name: "加硫酸钠增强导电性", p: { t: 8, additive: "Na2SO4" } } ],
    stepNames: ["水电解器", "通电产生气泡", "比较气体体积", "检验正极气体", "检验负极气体", "微观过程", "得出结论"],
    dur: [1300, 1600, 2000, 2000, 2000, 2400, 1500],
    caption(P, s){
      const ad = ADD[P.additive];
      switch (s){
        case 0: return `水电解器里装满水，并加入少量${ad}，以<b>增强水的导电性</b>。两个电极分别接直流电源的负极和正极。`;
        case 1: return `接通电源，<b>两个电极上都产生气泡</b>，气体聚集在玻璃管上部，管内液面下降。`;
        case 2: return `通电 ${P.t} 分钟后，负极一端约有 ${2 * P.t} mL 气体，正极一端约有 ${P.t} mL。<b>负极与正极气体的体积比约为 2 : 1</b>。`;
        case 3: return `打开正极一端的活塞，把<b>带火星的木条</b>放在管口，木条<b>复燃</b>，说明正极产生的是<b>氧气</b>。`;
        case 4: return `打开负极一端的活塞，用<b>燃着的木条</b>靠近管口，气体能燃烧，产生<b>淡蓝色火焰</b>，说明负极产生的是<b>氢气</b>。`;
        case 5: return `微观上，水分子分成氢原子和氧原子，每 2 个氢原子结合成 1 个氢分子，每 2 个氧原子结合成 1 个氧分子。`;
        default: return `水通电分解生成氢气和氧气。反应前后元素种类不变，所以<b>水是由氢元素和氧元素组成的</b>。`;
      }
    },
    draw(g, P, s, k){
      T(g, 24, 38, "电解水", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
      const L = levels(P, gasF(s, k));
      const app = S(g, "g", { opacity: easeOut(sub(a0, 0, 0.5)) });

      /* ---- 玻璃仪器：先画外轮廓（粗描边），再盖内部，得到连通的外形 ---- */
      const shapes = [
        ["rect", { x: LX - TW, y: TOP, width: 2 * TW, height: TBOT - TOP, rx: 6 }],
        ["rect", { x: RX - TW, y: TOP, width: 2 * TW, height: TBOT - TOP, rx: 6 }],
        ["rect", { x: LX, y: 450, width: RX - LX, height: 22 }],
        ["rect", { x: MX - 9, y: 150, width: 18, height: 310 }],
        ["circle", { cx: MX, cy: 140, r: 34 }],
        ["rect", { x: MX - 10, y: 90, width: 20, height: 30 }],
        ["rect", { x: LX - 4, y: 108, width: 8, height: 34 }],
        ["rect", { x: RX - 4, y: 108, width: 8, height: 34 }] ];
      shapes.forEach(([tag, a]) => S(app, tag, { ...a, fill: "ink", stroke: "ink", "stroke-width": 5.2 }));
      shapes.forEach(([tag, a]) => S(app, tag, { ...a, fill: "bg" }));
      [[MX - 10, 85, 20], [LX - 4, 103, 8], [RX - 4, 103, 8]].forEach(([x, y, w]) => S(app, "rect", { x, y, width: w, height: 6, fill: "bg" }));   // 管口敞开
      // 液体（裁剪在玻璃内部）
      const id = uid("wclip"), cp = S(S(app, "defs", {}), "clipPath", { id });
      shapes.slice(0, 5).forEach(([tag, a]) => S(cp, tag, a));
      const lq = S(app, "g", { "clip-path": `url(#${id})` });
      S(lq, "rect", { x: LX - TW - 3, y: L.yL, width: 2 * TW + 6, height: TBOT - L.yL + 4, fill: "liquid" });
      S(lq, "rect", { x: RX - TW - 3, y: L.yR, width: 2 * TW + 6, height: TBOT - L.yR + 4, fill: "liquid" });
      S(lq, "rect", { x: LX, y: 448, width: RX - LX, height: 30, fill: "liquid" });
      S(lq, "rect", { x: MX - 36, y: L.yC, width: 72, height: 480 - L.yC, fill: "liquid" });
      [[LX, L.yL], [RX, L.yR]].forEach(([x, y]) => { if (y > TOP + 2) S(app, "line", { x1: x - TW, y1: y, x2: x + TW, y2: y, stroke: "main", "stroke-width": 2 }); });
      const hw = L.yC > 176 ? 9 : Math.sqrt(Math.max(0, 34 * 34 - (L.yC - 140) ** 2));
      S(app, "line", { x1: MX - hw, y1: L.yC, x2: MX + hw, y2: L.yC, stroke: "main", "stroke-width": 2 });
      // 刻度（每 1 mL 一小格，每 5 mL 一长格）
      for (let v = 0; v <= 20; v++){ const y = ZERO + v * PXML, l = v % 5 ? 5 : 10;
        S(app, "line", { x1: LX - TW, y1: y, x2: LX - TW + l, y2: y, stroke: "ink", "stroke-width": 1.2 });
        S(app, "line", { x1: RX + TW, y1: y, x2: RX + TW - l, y2: y, stroke: "ink", "stroke-width": 1.2 }); }
      // 电极与导线、电源
      [LX, RX].forEach(x => {
        S(app, "rect", { x: x - 4, y: EL0, width: 8, height: EL1 - EL0, fill: "aux", stroke: "ink", "stroke-width": 1.5 });
        S(app, "polyline", { points: `${x},${EL1} ${x},545 ${x < MX ? 200 : 320},545`, fill: "none", stroke: "ink", "stroke-width": 2.2, "stroke-linejoin": "round" }); });
      S(app, "rect", { x: 200, y: 522, width: 120, height: 48, rx: 6, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
      T(app, 214, 553, "−", { size: 24, anchor: "middle", weight: 600, halo: false });
      T(app, 306, 553, "+", { size: 24, anchor: "middle", weight: 600, halo: false });
      T(app, 260, 552, "电源", { size: 17, anchor: "middle", halo: false });
      T(app, LX - 12, 515, "负极", { size: 19, anchor: "end", fill: "main", weight: 600 });
      T(app, RX + 12, 515, "正极", { size: 19, fill: "key", weight: 600 });
      // 活塞（关：横；开：竖）
      const openR = s === 3 ? sub(k, 0.15, 0.3) : s === 4 ? 1 - sub(k, 0, 0.15) : 0;
      const openL = s === 4 ? sub(k, 0.15, 0.3) : s === 5 ? 1 - sub(k, 0, 0.15) : 0;
      [[LX, openL], [RX, openR]].forEach(([x, o]) => { const an = o * Math.PI / 2, dx = Math.cos(an) * 13, dy = Math.sin(an) * 13;
        S(app, "circle", { cx: x, cy: 124, r: 7, fill: "bg", stroke: "ink", "stroke-width": 2 });
        S(app, "line", { x1: x - dx, y1: 124 - dy, x2: x + dx, y2: 124 + dy, stroke: "ink", "stroke-width": 3.2, "stroke-linecap": "round" }); });

      /* ---- 气泡（通电时） ---- */
      if (s === 1 || s === 2){
        const time = s + k;
        [[LX, L.yL, 12], [RX, L.yR, 6]].forEach(([x, lv, n]) => {
          for (let i = 0; i < n; i++){ const ph = (i / n + time * 0.9 + (i * 0.37) % 0.2) % 1, y = EL1 - 6 - ph * (EL1 - 6 - lv);
            const bx = x + ((i * 7) % 5 - 2) * 4.5 + Math.sin(time * 9 + i) * 1.5;
            if (y > lv + 5 && ph > 0.02) S(g, "circle", { cx: bx, cy: y, r: 2.6 + (i % 3) * 0.5, fill: "bg", stroke: "ink", "stroke-width": 1.1, opacity: clamp(a1 * 3, 0, 1) }); } });
      }
      /* ---- 读数 ---- */
      if (a2 > 0){
        const o = sub(a2, 0.3, 1);
        T(g, LX - TW - 8, L.yL + 6, Math.round(L.vH) + " mL", { size: 18, anchor: "end", fill: "main", weight: 600, opacity: o });
        T(g, RX + TW + 8, L.yR + 6, Math.round(L.vO) + " mL", { size: 18, fill: "key", weight: 600, opacity: o });
      }

      /* ---- 右栏文字 ---- */
      T(g, PX, 86, `加少量${ADD[P.additive]}：增强导电性`, { size: 19, fill: "aux", opacity: sub(a0, 0.5, 1) });
      if (a1 > 0) T(g, PX, 126, "现象：两极都产生气泡", { size: 20, opacity: sub(a1, 0.2, 0.7) });
      if (a2 > 0) T(g, PX, 168, `负极 ${2 * P.t} mL : 正极 ${P.t} mL ≈ 2 : 1`, { size: 22, fill: "key", weight: 600, opacity: sub(a2, 0.6, 1) });
      if (a3 > 0) T(g, PX, 212, "正极：带火星的木条复燃 → 氧气", { size: 20, opacity: sub(a3, 0.7, 1) });
      if (a4 > 0) T(g, PX, 250, "负极：气体燃烧，淡蓝色火焰 → 氢气", { size: 20, opacity: sub(a4, 0.7, 1) });

      /* ---- 检验：正极（氧气） ---- */
      if (a3 > 0){
        const op = 1 - sub(a4, 0, 0.15), mv = easeOut(sub(a3, 0, 0.35)), Tp = [RX + 9, 100], F0 = [RX + 105, 62];
        const sh = [lerp(60, 0, mv), lerp(-30, 0, mv)], F = [F0[0] + sh[0], F0[1] + sh[1]], tip = [Tp[0] + sh[0], Tp[1] + sh[1]];
        if (op > 0){
          stick(g, F, tip, op * clamp(a3 * 4, 0, 1));
          const fl = sub(a3, 0.45, 0.75);
          if (fl < 1) S(g, "circle", { cx: tip[0], cy: tip[1], r: 4.5, fill: "#FF5A1F", stroke: "ink", "stroke-width": 1, opacity: op * clamp(a3 * 4, 0, 1) });
          flame(g, tip[0] + 2, tip[1] + 2, 36 * easeOut(fl), 19 * easeOut(fl), "#FFA62B", op);
          if (s === 3) pulse(g, [tip[0] + 2, tip[1] - 14], sub(a3, 0.5, 0.9), "key", 12);
        }
        T(g, RX - 32, 104, "O_{2}", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.75, 1) });
      }
      /* ---- 检验：负极（氢气） ---- */
      if (a4 > 0){
        const op = 1 - sub(a5, 0, 0.15), mv = easeOut(sub(a4, 0, 0.35)), Tp = [LX - 17, 99], F0 = [LX - 108, 62];
        const sh = [lerp(-60, 0, mv), lerp(-30, 0, mv)], F = [F0[0] + sh[0], F0[1] + sh[1]], tip = [Tp[0] + sh[0], Tp[1] + sh[1]];
        if (op > 0){
          const fl = easeOut(sub(a4, 0.45, 0.8));
          flame(g, LX, 106, 42 * fl, 17 * fl, "#A8D8FF", op);
          stick(g, F, tip, op * clamp(a4 * 4, 0, 1));
          flame(g, tip[0], tip[1] + 3, 22, 12, "#FFA62B", op * clamp(a4 * 4, 0, 1));
        }
        T(g, LX + 32, 104, "H_{2}", { size: 20, anchor: "middle", fill: "main", weight: 600, opacity: sub(a4, 0.75, 1) });
      }

      /* ---- 微观过程 ---- */
      if (a5 > 0){
        const W = [[560, 308], [560, 376]], H2 = [[762, 308], [762, 376]], O2 = [880, 342];
        const atoms = [];
        W.forEach((w, i) => {
          atoms.push({ e: "O", m: w, d: [0, -6], t: [O2[0] + (i ? 19 : -19), O2[1]] });
          atoms.push({ e: "H", m: w, d: [-26, 13], t: [H2[i][0] - 14, H2[i][1]] });
          atoms.push({ e: "H", m: w, d: [26, 13], t: [H2[i][0] + 14, H2[i][1]] }); });
        const fin = sub(a5, 0, 0.2), spread = 1 + 0.6 * ease(sub(a5, 0.22, 0.45)), mv = sub(a5, 0.45, 1);
        if (mv > 0) W.forEach(w => { atom(g, "O", w[0], w[1] - 6, 0.22 * mv); atom(g, "H", w[0] - 26, w[1] + 13, 0.22 * mv); atom(g, "H", w[0] + 26, w[1] + 13, 0.22 * mv); });
        arrow(g, 620, 342, 700, 342, "ink", 3, { opacity: fin });
        T(g, 660, 330, "通电", { size: 16, anchor: "middle", opacity: fin });
        [...atoms].sort((p, q) => R[q.e] - R[p.e]).forEach((a, j) => {
          const px = a.m[0] + a.d[0] * spread, py = a.m[1] + a.d[1] * spread, t = ease(clamp(mv * 1.3 - (j % 3) * 0.15, 0, 1));
          atom(g, a.e, lerp(px, a.t[0], t), lerp(py, a.t[1], t) - 50 * Math.sin(Math.PI * t) * (a.e === "O" ? 0.4 : 1), fin);
        });
        T(g, 560, 430, "水分子", { size: 16, anchor: "middle", fill: "aux", opacity: fin });
        T(g, 762, 430, "氢分子", { size: 16, anchor: "middle", fill: "aux", opacity: sub(a5, 0.85, 1) });
        T(g, 880, 430, "氧分子", { size: 16, anchor: "middle", fill: "aux", opacity: sub(a5, 0.85, 1) });
      }

      /* ---- 结论 ---- */
      if (a6 > 0){
        const e = equation(g, CX, 490, ["2H_{2}O", "EQ", "2H_{2}↑", "+", "O_{2}↑"], "通电", 30);
        e.setAttribute("opacity", sub(a6, 0, 0.4));
        T(g, CX, 532, "水由氢元素和氧元素组成", { size: 25, anchor: "middle", fill: "key", weight: 600, opacity: sub(a6, 0.35, 0.75) });
        T(g, CX, 568, "正氧负氢，氢二氧一", { size: 20, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a6, 0.65, 1) });
      }
    }
  };
})());
