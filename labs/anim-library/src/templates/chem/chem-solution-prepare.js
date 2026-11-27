/* 配制一定溶质质量分数的氯化钠溶液：计算 → 称量 → 量取 → 溶解 → 装瓶贴标签 → 误差分析 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, pulse } = JY;
  function build(P){
    const M = P.mass, w = P.w, m = Math.round(M * w) / 100, V = Math.round((M - m) * 100) / 100;
    const q = Math.floor(m / 5 + 1e-9) * 5, rider = Math.round((m - q) * 100) / 100, weights = [];
    let r = q; [50, 20, 20, 10, 5].forEach(x => { if (r >= x - 1e-9){ weights.push(x); r -= x; } });
    const C = [10, 50, 100, 250].find(c => c >= V - 1e-9);
    return { M, w, m, V, weights, rider, C };
  }
  const SC = 645;                                         // 右侧场景的中线
  // 场景淡入淡出：第 i 步的场景在第 i 步出现，到第 i+1 步淡出（场景 5 一直保留）
  const sceneOp = (s, k, i, last) => s === i ? sub(k, 0, 0.35) : s === i + 1 && !last ? 1 - sub(k, 0, 0.3) : 0;
  function eye(g, x, y, op){
    const gg = S(g, "g", { opacity: op });
    S(gg, "path", { d: `M${x - 18} ${y} Q${x} ${y - 13} ${x + 18} ${y} Q${x} ${y + 13} ${x - 18} ${y} Z`, fill: "bg", stroke: "ink", "stroke-width": 2 });
    S(gg, "circle", { cx: x - 5, cy: y, r: 5.5, fill: "ink" });
  }
  function balance(g, b, t){                           // t：0 → 1 加药品直到平衡
    const L = 545, R = 745, PY = 388;
    S(g, "rect", { x: 470, y: 440, width: 350, height: 32, rx: 6, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
    [L, R].forEach(x => S(g, "line", { x1: x, y1: 440, x2: x, y2: PY + 4, stroke: "ink", "stroke-width": 5 }));
    S(g, "rect", { x: 637, y: 352, width: 16, height: 88, rx: 3, fill: "soft", stroke: "ink", "stroke-width": 2 });
    // 分度盘与指针
    for (let i = -3; i <= 3; i++){ const a = (90 + i * 9) * Math.PI / 180; S(g, "line", { x1: SC + Math.cos(a) * 70, y1: 360 + Math.sin(a) * 70, x2: SC + Math.cos(a) * (i ? 64 : 60), y2: 360 + Math.sin(a) * (i ? 64 : 60), stroke: "ink", "stroke-width": 1.5 }); }
    const sw = (1 - ease(t)) * 16 * Math.PI / 180, tip = [SC + Math.sin(sw) * 72, 360 + Math.cos(sw) * 72];
    S(g, "line", { x1: SC, y1: 360, x2: tip[0], y2: tip[1], stroke: "key", "stroke-width": 2.4, "stroke-linecap": "round" });
    // 托盘、纸
    [L, R].forEach(x => { S(g, "ellipse", { cx: x, cy: PY, rx: 72, ry: 9, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
      S(g, "path", { d: `M${x - 44} ${PY - 6} L${x + 40} ${PY - 8} L${x + 46} ${PY - 4} L${x - 38} ${PY - 2} Z`, fill: "bg", stroke: "ink", "stroke-width": 1.2 }); });
    // 砝码（右盘）
    let wx = R - (b.weights.length - 1) * 18;
    b.weights.forEach(v => { const h = v >= 20 ? 26 : v >= 10 ? 22 : 17, wd = v >= 20 ? 30 : v >= 10 ? 26 : 22;
      S(g, "rect", { x: wx - wd / 2, y: PY - 6 - h, width: wd, height: h, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
      S(g, "rect", { x: wx - 5, y: PY - 6 - h - 6, width: 10, height: 7, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.5 }); wx += 36; });
    // 氯化钠（左盘）
    const pw = (30 + 60 * Math.sqrt(b.m / 20)) * Math.sqrt(Math.max(0.02, ease(t))), ph = (8 + 18 * Math.sqrt(b.m / 20)) * Math.sqrt(Math.max(0.02, ease(t)));
    if (t > 0) S(g, "path", { d: `M${L - pw / 2} ${PY - 6} Q${L - pw / 4} ${PY - 6 - ph * 1.25} ${L} ${PY - 6 - ph} Q${L + pw / 4} ${PY - 6 - ph * 1.25} ${L + pw / 2} ${PY - 6} Z`, fill: "obj", stroke: "ink", "stroke-width": 1.6 });
    // 游码标尺
    const x0 = 560, x1 = 730, u = (x1 - x0) / 5;
    S(g, "rect", { x: x0, y: 449, width: x1 - x0, height: 14, fill: "bg", stroke: "ink", "stroke-width": 1.4 });
    for (let i = 0; i <= 25; i++) S(g, "line", { x1: x0 + i * u / 5, y1: 449, x2: x0 + i * u / 5, y2: 449 + (i % 5 ? 4 : 8), stroke: "ink", "stroke-width": 1 });
    for (let i = 0; i <= 5; i++) T(g, x0 + i * u, 490, String(i), { size: 15, anchor: "middle", fill: "aux", halo: false });
    const rx = x0 + b.rider * u;
    S(g, "rect", { x: rx - 3, y: 445, width: 6, height: 22, rx: 1.5, fill: "key", stroke: "ink", "stroke-width": 1 });
  }
  return {
    id: "chem-solution-prepare", subject: "化学", module: "溶液", title: "配制一定溶质质量分数的溶液",
    desc: "给出溶液质量和溶质质量分数，配制氯化钠溶液：计算溶质和水的质量、用托盘天平称量（左物右码、砝码与游码）、选量筒量水、溶解、装瓶贴标签，最后做误差分析。",
    kps: ["一定溶质质量分数溶液的配制", "溶质质量分数的计算", "托盘天平的使用", "量筒的选择与读数", "配制溶液的误差分析"],
    params: [
      { key: "mass", label: "溶液质量", min: 50, max: 100, step: 50, unit: "g" },
      { key: "w", label: "溶质质量分数", min: 1, max: 20, step: 1, unit: "%" } ],
    presets: [
      { name: "50 g 6%（课本实验）", p: { mass: 50, w: 6 } },
      { name: "100 g 16%（农业选种）", p: { mass: 100, w: 16 } },
      { name: "50 g 10%（只用砝码）", p: { mass: 50, w: 10 } },
      { name: "100 g 3%（只用游码）", p: { mass: 100, w: 3 } } ],
    stepNames: ["计算", "称量", "量取", "溶解", "装瓶贴标签", "误差分析"],
    caption(P, s){
      const b = build(P), wd = b.weights.length ? `用 ${b.weights.map(x => x + " g").join("、")} 砝码` + (b.rider ? `，游码拨到 ${num(b.rider)} g` : "") : `只用游码，拨到 ${num(b.rider)} g`;
      switch (s){
        case 0: return `计算：溶质质量 = ${b.M} g × ${b.w}% = <b>${num(b.m)} g</b>；水 ${b.M} g − ${num(b.m)} g = ${num(b.V)} g，即 <b>${num(b.V)} mL</b>。`;
        case 1: return `称量：托盘天平<b>左物右码</b>，两盘各放一张相同的纸。${wd}，再加氯化钠到天平平衡。`;
        case 2: return `量取：选 ${b.C} mL 量筒量 ${num(b.V)} mL 水，接近刻度时改用胶头滴管；读数时<b>视线与凹液面最低处保持水平</b>。`;
        case 3: return `溶解：把氯化钠和水倒入烧杯，用<b>玻璃棒搅拌</b>，加速溶解。`;
        case 4: return `装瓶贴标签：把溶液装入细口瓶，盖好瓶塞，标签上写明<b>名称和溶质质量分数</b>。`;
        default: return `误差分析：溶质偏少或水偏多，质量分数<b>偏小</b>；溶质偏多或水偏少，<b>偏大</b>。溶液是均一的，装瓶时洒出不影响。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), a = [0, 1, 2, 3, 4, 5].map(i => vis(s, k, i));
      T(g, 24, 38, "配制一定溶质质量分数的溶液", { size: 27, fill: "main", weight: 600, halo: false });
      // 左栏：随步骤累积的板书
      S(g, "rect", { x: 20, y: 58, width: 314, height: 528, rx: 10, fill: "soft" });
      T(g, 36, 92, `配制 ${b.M} g ${b.w}% 的氯化钠溶液`, { size: 20, weight: 600, halo: false });
      const head = (i, txt, y) => T(g, 36, y, txt, { size: 20, weight: 600, fill: s === i ? "key" : "ink", halo: false, opacity: sub(a[i], 0, 0.4) });
      const row = (i, txt, y, t0 = 0.3, c = "ink") => T(g, 52, y, txt, { size: 18, fill: c, halo: false, opacity: sub(a[i], t0, Math.min(1, t0 + 0.4)) });
      head(0, "① 计算", 140);
      row(0, `溶质：${b.M} g × ${b.w}% = ${num(b.m)} g`, 170, 0.2);
      row(0, `水：${b.M} g − ${num(b.m)} g = ${num(b.V)} g`, 198, 0.4);
      row(0, `水的体积：${num(b.V)} mL（1 g/mL）`, 226, 0.6);
      head(1, "② 称量", 274); row(1, `托盘天平称 ${num(b.m)} g 氯化钠`, 302);
      head(2, "③ 量取", 350); row(2, `${b.C} mL 量筒量 ${num(b.V)} mL 水`, 378);
      head(3, "④ 溶解", 426); row(3, "玻璃棒搅拌，加速溶解", 454);
      head(4, "⑤ 装瓶贴标签", 502); row(4, `写明：氯化钠溶液 ${b.w}%`, 530);
      // 场景 0：质量组成条
      let op = sceneOp(s, k, 0);
      if (op > 0){
        const gg = S(g, "g", { opacity: op }), X0 = 380, X1 = 920, xs = X0 + (X1 - X0) * b.w / 100, grow = ease(sub(a[0], 0, 0.6));
        T(gg, SC, 150, `溶液 ${b.M} g = 溶质 ${num(b.m)} g + 水 ${num(b.V)} g`, { size: 22, anchor: "middle", weight: 600, halo: false });
        S(gg, "rect", { x: X0, y: 240, width: (X1 - X0) * grow, height: 60, fill: "liquid", stroke: "ink", "stroke-width": 2 });
        if (grow > 0.2){ S(gg, "rect", { x: X0, y: 240, width: xs - X0, height: 60, fill: "key", stroke: "ink", "stroke-width": 2, opacity: sub(a[0], 0.3, 0.6) }); }
        const o2 = sub(a[0], 0.5, 0.9);
        S(gg, "line", { x1: X0 + (xs - X0) / 2, y1: 236, x2: X0 + (xs - X0) / 2, y2: 214, stroke: "key", "stroke-width": 1.6, opacity: o2 });
        T(gg, X0, 204, `氯化钠 ${num(b.m)} g（${b.w}%）`, { size: 19, fill: "key", weight: 600, halo: false, opacity: o2 });
        T(gg, (xs + X1) / 2, 278, `水 ${num(b.V)} g`, { size: 20, anchor: "middle", fill: "ink", weight: 600, opacity: o2 });
        S(gg, "path", { d: `M${X0} 314 L${X0} 324 L${X1} 324 L${X1} 314`, fill: "none", stroke: "ink", "stroke-width": 1.6, opacity: o2 });
        T(gg, (X0 + X1) / 2, 350, `溶液 ${b.M} g`, { size: 19, anchor: "middle", halo: false, opacity: o2 });
        T(gg, SC, 420, "溶质质量 = 溶液质量 × 溶质质量分数", { size: 20, anchor: "middle", fill: "main", halo: false, opacity: sub(a[0], 0.7, 1) });
        T(gg, SC, 456, "溶剂质量 = 溶液质量 − 溶质质量", { size: 20, anchor: "middle", fill: "main", halo: false, opacity: sub(a[0], 0.8, 1) });
      }
      // 场景 1：托盘天平
      op = sceneOp(s, k, 1);
      if (op > 0){
        const gg = S(g, "g", { opacity: op }), t = s === 1 ? sub(k, 0.35, 0.85) : 1;
        T(gg, SC, 110, "左物右码", { size: 24, anchor: "middle", fill: "key", weight: 600, halo: false });
        balance(S(gg, "g", { transform: "translate(645 400) scale(1.25) translate(-645 -400)" }), b, t);
        T(gg, 545, 302, `氯化钠 ${num(b.m)} g`, { size: 19, anchor: "middle", halo: false });
        T(gg, 745, 302, b.weights.length ? "砝码 " + b.weights.map(x => x + " g").join(" + ") : "不用砝码", { size: 19, anchor: "middle", halo: false });
        T(gg, 545, 276, "左盘：药品", { size: 17, anchor: "middle", fill: "aux", halo: false });
        T(gg, 745, 276, "右盘：砝码", { size: 17, anchor: "middle", fill: "aux", halo: false });
        T(gg, 934, 510, `游码 ${num(b.rider)} g`, { size: 18, anchor: "end", fill: "key", weight: 600, halo: false });
        T(gg, SC, 540, "先放砝码、拨游码，再加药品至天平平衡", { size: 18, anchor: "middle", fill: "aux", halo: false });
        T(gg, SC, 568, "两盘各放一张大小相同的纸", { size: 18, anchor: "middle", fill: "aux", halo: false });
        T(gg, SC, 150, "指针指在分度盘中央：平衡", { size: 18, anchor: "middle", fill: "ok", halo: false, opacity: s === 1 ? sub(k, 0.85, 1) : 1 });
      }
      // 场景 2：量筒
      op = sceneOp(s, k, 2);
      if (op > 0){
        const gg = S(g, "g", { opacity: op }), cx = 560, hw = 32, top = 130, y0 = 505, yC = 165, ppm = (y0 - yC) / b.C;
        const yv = y0 - b.V * ppm, kk = s === 2 ? k : 1;
        const pour = ease(sub(kk, 0.3, 0.6)), drop = sub(kk, 0.6, 0.8), level = pour < 1 ? lerp(y0, yv + 3 * ppm, pour) : lerp(yv + 3 * ppm, yv, drop);
        // 液体与凹液面
        if (level < y0 - 1) S(gg, "path", { d: `M${cx - hw + 2} ${level - 5} Q${cx} ${level + 5} ${cx + hw - 2} ${level - 5} L${cx + hw - 2} ${y0 + 13} L${cx - hw + 2} ${y0 + 13} Z`, fill: "liquid" });
        // 筒身、底座、刻度
        S(gg, "path", { d: `M${cx - hw - 6} ${top - 4} L${cx - hw} ${top + 4} L${cx - hw} ${y0 + 15} M${cx + hw} ${top} L${cx + hw} ${y0 + 15}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
        S(gg, "path", { d: `M${cx - 56} ${y0 + 26} L${cx - hw} ${y0 + 15} L${cx + hw} ${y0 + 15} L${cx + 56} ${y0 + 26} Z`, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
        const minor = ppm >= 5 ? 1 : 2;
        for (let v = 0; v <= b.C + 1e-9; v += minor){ const y = y0 - v * ppm, major = Math.abs(v % 10) < 1e-9, mid = Math.abs(v % 5) < 1e-9;
          S(gg, "line", { x1: cx - hw, y1: y, x2: cx - hw + (major ? 18 : mid ? 12 : 7), y2: y, stroke: "ink", "stroke-width": major ? 1.6 : 1 });
          if (major && v > 0) T(gg, cx - hw - 8, y + 5, String(v), { size: 15, anchor: "end", fill: "aux", halo: false }); }
        T(gg, cx, y0 + 52, `${b.C} mL 量筒`, { size: 19, anchor: "middle", weight: 600, halo: false });
        // 胶头滴管（竖直悬空在量筒口上方）
        const dOp = s === 2 ? sub(k, 0.55, 0.65) * (1 - sub(k, 0.85, 0.95)) : 0;
        if (dOp > 0){ const dg = S(gg, "g", { opacity: dOp });
          S(dg, "rect", { x: cx - 4, y: 66, width: 8, height: 50, fill: "bg", stroke: "ink", "stroke-width": 1.8 });
          S(dg, "path", { d: `M${cx - 9} 68 Q${cx - 11} 40 ${cx} 38 Q${cx + 11} 40 ${cx + 9} 68 Z`, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
          const dy = 118 + ((k * 900) % 60); S(dg, "circle", { cx, cy: Math.min(dy, level - 6), r: 3.5, fill: "liquid", stroke: "main", "stroke-width": 1 });
          T(dg, cx + 22, 92, "胶头滴管", { size: 17, fill: "aux", halo: false }); }
        // 视线
        const eo = s === 2 ? sub(k, 0.8, 1) : 1;
        if (eo > 0){
          S(gg, "line", { x1: cx, y1: yv, x2: 682, y2: yv, stroke: "ok", "stroke-width": 2, "stroke-dasharray": "6 5", opacity: eo });
          eye(gg, 700, yv, eo);
          T(gg, 728, yv - 4, "视线与凹液面", { size: 18, fill: "ok", weight: 600, halo: false, opacity: eo });
          T(gg, 728, yv + 20, "最低处保持水平", { size: 18, fill: "ok", weight: 600, halo: false, opacity: eo });
          T(gg, cx + hw + 8, yv + 30, `${num(b.V)} mL`, { size: 20, fill: "key", weight: 600, opacity: eo });
        }
        T(gg, 700, 360, `选 ${b.C} mL 量筒：`, { size: 19, fill: "main", weight: 600, halo: false });
        T(gg, 700, 388, `量程略大于 ${num(b.V)} mL，`, { size: 18, fill: "aux", halo: false });
        T(gg, 700, 414, "一次量完，误差小", { size: 18, fill: "aux", halo: false });
        T(gg, 700, 462, "接近刻度时", { size: 18, fill: "aux", halo: false });
        T(gg, 700, 488, "改用胶头滴管滴加", { size: 18, fill: "aux", halo: false });
      }
      // 场景 3：溶解
      op = sceneOp(s, k, 3);
      if (op > 0){
        const gg = S(g, "g", { opacity: op }), kk = s === 3 ? k : 1, L = 550, R = 740, TOP = 250, BOT = 480, lv = 330;
        const fill = ease(sub(kk, 0.1, 0.45)), dis = ease(sub(kk, 0.45, 1));
        S(gg, "rect", { x: L + 2, y: lerp(BOT, lv, fill), width: R - L - 4, height: (BOT - lv) * fill, fill: "liquid" });
        if (dis < 1){ const w = 80 * Math.sqrt(1 - dis) + 4, h = 20 * Math.sqrt(1 - dis) + 2;
          S(gg, "path", { d: `M${SC - w / 2} ${BOT - 2} Q${SC} ${BOT - 2 - h * 1.6} ${SC + w / 2} ${BOT - 2} Z`, fill: "obj", stroke: "ink", "stroke-width": 1.6, opacity: 1 - sub(dis, 0.85, 1) }); }
        const ang = (s === 3 ? Math.sin(kk * Math.PI * 6) : 0) * 0.25, rt = [SC + 50 + Math.sin(ang) * 40, 196], rb = [SC - 10 + Math.sin(-ang) * 40, BOT - 14];
        S(gg, "line", { x1: rt[0], y1: rt[1], x2: rb[0], y2: rb[1], stroke: "ink", "stroke-width": 5, "stroke-linecap": "round", opacity: sub(kk, 0.4, 0.5) });
        S(gg, "path", { d: `M${L - 12} ${TOP - 8} L${L} ${TOP + 4} L${L} ${BOT} L${R} ${BOT} L${R} ${TOP}`, fill: "none", stroke: "ink", "stroke-width": 3.2, "stroke-linejoin": "round", "stroke-linecap": "round" });
        const ao = sub(kk, 0, 0.3);
        arrow(gg, 470, 160, 548, 232, "key", 3, { opacity: ao }); T(gg, 466, 148, `${num(b.m)} g 氯化钠`, { size: 19, anchor: "middle", fill: "key", weight: 600, halo: false, opacity: ao });
        arrow(gg, 820, 160, 742, 232, "main", 3, { opacity: ao }); T(gg, 824, 148, `${num(b.V)} mL 水`, { size: 19, anchor: "middle", fill: "main", weight: 600, halo: false, opacity: ao });
        T(gg, SC, 534, "用玻璃棒搅拌，加速溶解", { size: 20, anchor: "middle", fill: "ok", weight: 600, halo: false, opacity: sub(kk, 0.5, 0.8) });
      }
      // 场景 4：装瓶贴标签
      op = sceneOp(s, k, 4);
      if (op > 0){
        const gg = S(g, "g", { opacity: op }), kk = s === 4 ? k : 1;
        S(gg, "path", { d: `M622 196 L622 236 Q560 250 560 300 L560 470 Q560 482 572 482 L718 482 Q730 482 730 470 L730 300 Q730 250 668 236 L668 196`, fill: "none", stroke: "ink", "stroke-width": 3 });
        S(gg, "path", { d: `M562 318 L728 318 L728 470 Q728 480 718 480 L572 480 Q562 480 562 470 Z`, fill: "liquid" });
        S(gg, "rect", { x: 614, y: 168, width: 62, height: 30, rx: 5, fill: "shade", stroke: "ink", "stroke-width": 2 });
        const lo = ease(sub(kk, 0.3, 0.8)), gl = S(gg, "g", { opacity: lo, transform: `translate(0 ${(1 - lo) * 24})` });
        S(gl, "rect", { x: 580, y: 352, width: 130, height: 86, rx: 4, fill: "bg", stroke: "ink", "stroke-width": 2 });
        T(gl, SC, 386, "氯化钠溶液", { size: 19, anchor: "middle", weight: 600, halo: false });
        T(gl, SC, 422, `${b.w}%`, { size: 24, anchor: "middle", fill: "key", weight: 600, halo: false });
        T(gg, SC, 534, "标签写明：药品名称和溶质质量分数", { size: 20, anchor: "middle", fill: "ok", weight: 600, halo: false, opacity: sub(kk, 0.7, 1) });
        T(gg, 760, 210, "细口瓶", { size: 18, fill: "aux", halo: false });
      }
      // 场景 5：误差分析表
      if (a[5] > 0){
        const gg = S(g, "g", { opacity: sub(a[5], 0, 0.35) }), X = [364, 640, 812], Y0 = 78, RH = 64;
        S(gg, "rect", { x: 352, y: Y0, width: 586, height: 48, rx: 8, fill: "soft" });
        ["错误操作", "导致", "质量分数"].forEach((h, i) => T(gg, X[i], Y0 + 32, h, { size: 20, weight: 600, halo: false }));
        const rows = [["量水时仰视读数", "水偏多", "偏小", "main"], ["药品和砝码放反（用了游码）", "溶质偏少", "偏小", "main"],
          ["量好的水倒入烧杯时洒出", "水偏少", "偏大", "key"], ["配好的溶液装瓶时洒出", "溶液均一", "不变", "ok"]];
        rows.forEach((r, i) => { const y = Y0 + 48 + RH * i + 40, o = sub(a[5], 0.2 + i * 0.15, 0.4 + i * 0.15);
          T(gg, X[0], y, r[0], { size: 19, halo: false, opacity: o }); T(gg, X[1], y, r[1], { size: 19, halo: false, opacity: o });
          T(gg, X[2], y, r[2], { size: 22, fill: r[3], weight: 600, halo: false, opacity: o });
          S(gg, "line", { x1: 352, y1: Y0 + 48 + RH * (i + 1), x2: 938, y2: Y0 + 48 + RH * (i + 1), stroke: "grid", "stroke-width": 1.5, opacity: o }); });
        const q = b.weights.reduce((x, y) => x + y, 0), o5 = sub(a[5], 0.8, 1);
        if (q > 0 && b.rider > 0) T(gg, X[0], 446, `本题放反：实际只称得 ${q} g − ${num(b.rider)} g = ${num(q - b.rider)} g`, { size: 18, fill: "aux", halo: false, opacity: o5 });
        else T(gg, X[0], 446, b.rider > 0 ? "本题只用游码：放反就无法称量" : "本题没用游码：放反不影响称量结果", { size: 18, fill: "aux", halo: false, opacity: o5 });
        T(gg, 645, 506, "溶质少、水多 → 偏小；溶质多、水少 → 偏大", { size: 21, anchor: "middle", fill: "key", weight: 600, halo: false, opacity: o5 });
      }
    }
  };
})());
