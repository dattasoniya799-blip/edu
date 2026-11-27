/* 测量平均速度：斜面、小车、金属片、刻度尺、停表；全程、上半程实测，下半程由差值算出 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, geo, pulse } = JY;
  // 斜面（屏幕坐标）：B0 顶端，B1 底端；n 是垂直于斜面向上的单位向量
  const B0 = [60, 190], B1 = [700, 336], GROUND = 364, FACE = 28;
  const U = geo.unit(geo.sub(B1, B0)), N = [U[1], -U[0]], L = geo.dist(B0, B1), ANG = Math.atan2(U[1], U[0]) * 180 / Math.PI;
  const CAR = 64, D0 = 24 + CAR, END = 50;                 // 小车长；路程起点（车头）离顶端；金属片到底端留的长度
  const SW = [836, 150], SR = 58;                          // 停表
  const TB = { x: [60, 190, 380, 570, 900], y: 384, h: 36 }; // 表格

  const fT = t => t.toFixed(1);
  const fS = s => num(s, 3);
  function fV(v){ const d = v < 0.1 ? 3 : 2, r = Math.round(v * 10 ** d) / 10 ** d; return { v: num(r, d), eq: Math.abs(v - r) < 1e-9 ? "=" : "≈" }; }
  function build(P){
    const s1 = P.s1 / 100, s2 = s1 / 2, s3 = s1 - s2, t1 = P.t1, t2 = P.t2, t3 = Math.round((t1 - t2) * 1000) / 1000;
    const v1 = s1 / t1, v2 = s2 / t2, v3 = s3 / t3;
    const ppc = (L - D0 - END) / P.s1;                     // 每厘米像素
    const p = Math.log(2) / Math.log(t1 / t2);             // 路程 x = s1·(t/t1)^p：过 (t2, s1/2)、(t1, s1)，单调加速
    return { s1, s2, s3, t1, t2, t3, v1, v2, v3, ppc, p };
  }
  const pos = (b, cm, off = 0) => [B0[0] + U[0] * (D0 + cm * b.ppc) + N[0] * off, B0[1] + U[1] * (D0 + cm * b.ppc) + N[1] * off];
  const xAt = (b, t) => b.s1 * 100 * Math.pow(clamp(t / b.t1, 0, 1), b.p);   // t 时刻车头的位置（cm）

  /* 一行式子，parts 是字符串或 [分子, 分母]（竖式分数）。以 cx 居中 */
  function eqn(g, cx, y, parts, o = {}){
    const size = o.size || 24, fill = o.fill || "ink", gg = S(g, "g", { opacity: o.opacity }), inner = S(gg, "g", {}); let x = 0;
    for (const p of parts){
      if (typeof p === "string"){ const t = T(inner, x, y, p, { size, fill, weight: o.weight, halo: false }); x += t.getComputedTextLength() + 8; }
      else { const fg = S(inner, "g", {}); const w = JY.fracT(fg, 0, y - size * 0.32, p[0], p[1], { size: size * 0.82, fill, weight: o.weight, halo: false }); fg.setAttribute("transform", `translate(${x + w / 2} 0)`); x += w + 8; }
    }
    inner.setAttribute("transform", `translate(${cx - (x - 8) / 2} 0)`);
    return gg;
  }
  function car(g, b, cm, o = {}){
    const f = pos(b, cm), r = [f[0] - U[0] * CAR, f[1] - U[1] * CAR], gg = S(g, "g", { opacity: o.opacity });
    const q = (p, a) => [p[0] + N[0] * a, p[1] + N[1] * a];
    JY.poly(gg, [q(r, 9), q(f, 9), q(f, 30), q(r, 30)], { fill: "obj", stroke: "ink", width: 2.4 });
    [12, CAR - 12].forEach(d => { const c = q([f[0] - U[0] * d, f[1] - U[1] * d], 7); S(gg, "circle", { cx: c[0], cy: c[1], r: 7, fill: "ink" }); });
    return gg;
  }
  function plate(g, b, cm, o = {}){
    const p = pos(b, cm), q = (d, a) => [p[0] + U[0] * d + N[0] * a, p[1] + U[1] * d + N[1] * a];
    JY.poly(g, [q(0, 0), q(7, 0), q(7, 42), q(0, 42)], { fill: "shade", stroke: "ink", width: 2, opacity: o.opacity });
  }
  /* 标注路程的尺寸线：从 a 到 b（cm），离斜面 off 像素 */
  function dim(g, b, a, c, off, label, color, op, lt = 0.5){
    if (op <= 0) return;
    const gg = S(g, "g", { opacity: op }), pa = pos(b, a, off), pc = pos(b, c, off);
    [a, c].forEach(x => JY.seg(gg, pos(b, x, 46), pos(b, x, off + 7), { color: "aux", width: 1.6, dash: "4 4" }));
    arrow(gg, (pa[0] + pc[0]) / 2, (pa[1] + pc[1]) / 2, pa[0], pa[1], color, 2.2, { head: 10 });
    arrow(gg, (pa[0] + pc[0]) / 2, (pa[1] + pc[1]) / 2, pc[0], pc[1], color, 2.2, { head: 10 });
    const m = pos(b, lerp(a, c, lt), off + 14);
    T(gg, m[0], m[1], label, { size: 19, anchor: "middle", fill: color, weight: 600, rotate: ANG });
  }
  function stopwatch(g, t, op){
    const gg = S(g, "g", { opacity: op });
    S(gg, "rect", { x: SW[0] - 9, y: SW[1] - SR - 14, width: 18, height: 12, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2 });
    S(gg, "circle", { cx: SW[0], cy: SW[1], r: SR, fill: "bg", stroke: "ink", "stroke-width": 3 });
    for (let i = 0; i < 30; i++){ const a = (i / 30) * 2 * Math.PI - Math.PI / 2, big = i % 5 === 0, r0 = big ? SR - 11 : SR - 6;
      S(gg, "line", { x1: SW[0] + Math.cos(a) * r0, y1: SW[1] + Math.sin(a) * r0, x2: SW[0] + Math.cos(a) * (SR - 2), y2: SW[1] + Math.sin(a) * (SR - 2), stroke: "ink", "stroke-width": big ? 2 : 1.2 });
      if (big) T(gg, SW[0] + Math.cos(a) * (SR - 24), SW[1] + Math.sin(a) * (SR - 24) + 5.5, String(i), { size: 15, anchor: "middle", fill: "aux", halo: false }); }
    const a = (t / 30) * 2 * Math.PI - Math.PI / 2;
    S(gg, "line", { x1: SW[0], y1: SW[1], x2: SW[0] + Math.cos(a) * (SR - 8), y2: SW[1] + Math.sin(a) * (SR - 8), stroke: "key", "stroke-width": 2.6, "stroke-linecap": "round" });
    S(gg, "circle", { cx: SW[0], cy: SW[1], r: 4, fill: "key" });
    T(gg, SW[0], SW[1] + SR + 34, "`t` = " + fT(t) + " s", { size: 22, anchor: "middle", fill: "key", weight: 600 });
    T(gg, SW[0] - SR - 14, SW[1] + 6, "停表", { size: 18, anchor: "end", fill: "aux" });
  }

  return {
    id: "phys-motion-average-speed", subject: "物理", module: "机械运动", title: "测量平均速度",
    desc: "斜面上测小车的平均速度：给出斜面全长 s₁、全程时间 t₁、上半程时间 t₂，演示测全程、测上半程，用 v = s/t 算出全程、上半程、下半程的平均速度并比较，得出小车越来越快。",
    kps: ["测量平均速度（实验）", "平均速度 v = s/t 的计算", "下半程平均速度的求法", "变速直线运动"],
    params: [
      { key: "s1", label: "斜面全长 s₁", min: 40, max: 160, step: 10, unit: "cm" },
      { key: "t1", label: "全程时间 t₁", min: 3, max: 6, step: 0.1, unit: "s" },
      { key: "t2", label: "上半程时间 t₂", min: 2, max: 5, step: 0.1, unit: "s" } ],
    presets: [
      { name: "全长 80 cm", p: { s1: 80, t1: 5, t2: 3.6 } },
      { name: "斜面较长", p: { s1: 160, t1: 4, t2: 2.9 } },
      { name: "斜面较短", p: { s1: 40, t1: 3, t2: 2.2 } },
      { name: "坡度很缓（用时长）", p: { s1: 120, t1: 6, t2: 4.4 } },
      { name: "填错的例子（上半程用时不到一半）", p: { s1: 80, t1: 5, t2: 2.3 }, bad: true } ],
    validate(P){
      if (P.t2 >= P.t1 - 0.05) return `上半程时间 t₂ = ${fT(P.t2)} s 不小于全程时间 t₁ = ${fT(P.t1)} s，不可能。请让 t₂ 小于 t₁。`;
      if (P.t2 <= P.t1 / 2 + 1e-9) return `上半程时间 t₂ = ${fT(P.t2)} s 不超过全程时间的一半（${num(P.t1 / 2)} s）。小车由静止下滑越来越快，上半程用时应多于一半。请让 t₂ 在 ${num(P.t1 / 2)} s 与 ${fT(P.t1)} s 之间。`;
      return null;
    },
    stepNames: ["实验装置", "测全程", "测上半程", "算平均速度", "算下半程", "得出结论"],
    dur: [1700, 3000, 3400, 1500, 1700, 1500],
    caption(P, s){
      const b = build(P), V1 = fV(b.v1), V2 = fV(b.v2), V3 = fV(b.v3), sb = (a, x) => `<i>${a}</i><sub>${x}</sub>`;
      switch (s){
        case 0: return `实验原理 <i>v</i> = <i>s</i>/<i>t</i>。斜面一端垫高（坡度要小，便于计时），小车从顶端由静止滑下，撞到金属片停住；刻度尺量路程，停表测时间。`;
        case 1: return `测全程：金属片放在底端，路程 ${sb("s", 1)} = ${fS(b.s1)} m。松手同时开始计时，听到小车撞击金属片停表，${sb("t", 1)} = ${fT(b.t1)} s。`;
        case 2: return `测上半程：金属片移到中点，${sb("s", 2)} = ${fS(b.s2)} m。小车从<b>同一位置</b>由静止滑下，测得 ${sb("t", 2)} = ${fT(b.t2)} s。`;
        case 3: return `由 <i>v</i> = <i>s</i>/<i>t</i>：全程 ${sb("v", 1)} ${V1.eq} ${V1.v} m/s，上半程 ${sb("v", 2)} ${V2.eq} ${V2.v} m/s。`;
        case 4: return `下半程不能从中点由静止释放来测。用 ${sb("s", 3)} = ${sb("s", 1)} − ${sb("s", 2)}，${sb("t", 3)} = ${sb("t", 1)} − ${sb("t", 2)} = ${fT(b.t3)} s，得 ${sb("v", 3)} ${V3.eq} <b>${V3.v} m/s</b>。`;
        default: return `${sb("v", 2)} &lt; ${sb("v", 1)} &lt; ${sb("v", 3)}：<b>小车沿斜面下滑越来越快</b>，做变速运动。说平均速度必须指明是哪段路程（时间）内的。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "测量平均速度", { size: 27, fill: "main", weight: 600, halo: false });

      // —— 装置：地面、木块、斜面（面上印着刻度） ——
      const oB = sub(a0, 0, 0.3);
      if (oB > 0){
        const gg = S(g, "g", { opacity: oB });
        S(gg, "line", { x1: 30, y1: GROUND, x2: 760, y2: GROUND, stroke: "ink", "stroke-width": 2.4 });
        const yb = x => B0[1] - N[1] * FACE + (x - (B0[0] - N[0] * FACE)) * U[1] / U[0];
        JY.poly(gg, [[58, yb(58)], [122, yb(122)], [122, GROUND], [58, GROUND]], { fill: "soft", stroke: "ink", width: 2.2 });
        JY.poly(gg, [B0, B1, [B1[0] - N[0] * FACE, B1[1] - N[1] * FACE], [B0[0] - N[0] * FACE, B0[1] - N[1] * FACE]], { fill: "soft", stroke: "ink", width: 2.6 });
      }
      // 刻度：从车头起点量起
      const oR = sub(a0, 0.2, 0.5);
      if (oR > 0){
        const gg = S(g, "g", { opacity: oR }), st = JY.niceStep(b.ppc, 52), mi = st / 5 * b.ppc >= 8 ? st / 5 : st / 2;
        for (let i = 0; i * mi <= P.s1 + 1e-9; i++){ const x = i * mi, big = Math.abs(x / st - Math.round(x / st)) < 1e-6;
          JY.seg(gg, pos(b, x), pos(b, x, big ? -10 : -6), { color: "ink", width: big ? 1.8 : 1.1 });
          if (big){ const p = pos(b, x, -21); T(gg, p[0], p[1] + 5, num(x), { size: 15, anchor: "middle", fill: "ink", halo: false, rotate: ANG }); } }
        const pc = pos(b, P.s1 + 32 / b.ppc, -21); T(gg, pc[0], pc[1] + 5, "cm", { size: 15, anchor: "middle", fill: "aux", halo: false, rotate: ANG });
      }

      // —— 金属片：先在底端，第 3 步移到中点 ——
      const plateCm = lerp(P.s1, P.s1 / 2, ease(sub(a2, 0, 0.25)));
      plate(g, b, plateCm, { opacity: sub(a0, 0.45, 0.65) });

      // —— 小车位置与停表读数 ——
      let cm = 0, t = 0, carOp = sub(a0, 0.35, 0.55);
      if (s === 1){ t = b.t1 * sub(k, 0.1, 0.9); cm = xAt(b, t); }
      else if (s === 2){ t = b.t2 * sub(k, 0.3, 0.9); cm = xAt(b, t); carOp = sub(k, 0, 0.15); }
      else if (s > 2){ t = b.t2; cm = P.s1 / 2; }
      car(g, b, cm, { opacity: carOp });
      if (s === 1) pulse(g, pos(b, P.s1, 20), sub(k, 0.9, 1), "key", 10);
      if (s === 2) pulse(g, pos(b, P.s1 / 2, 20), sub(k, 0.9, 1), "key", 10);
      stopwatch(g, t, sub(a0, 0.55, 0.85));
      // 只在第 1 步写器材名
      const oL = sub(a0, 0.6, 0.9) * (1 - a1);
      if (oL > 0){
        const pc = pos(b, -CAR / 2 / b.ppc, 50); T(g, pc[0], pc[1], "小车", { size: 19, anchor: "middle", opacity: oL });
        const pp = pos(b, P.s1, 46); T(g, pp[0] + 14, pp[1] + 2, "金属片", { size: 19, opacity: oL });
        const pr = pos(b, P.s1 * 0.5, -48); T(g, pr[0], pr[1] + 6, "刻度尺", { size: 18, anchor: "middle", fill: "aux", opacity: oL, rotate: ANG });
      }

      // —— 路程标注 ——
      dim(g, b, 0, P.s1, 62, "`s`_{1} = " + fS(b.s1) + " m", "main", s === 1 ? sub(k, 0.88, 1) : a1, 0.25);
      dim(g, b, 0, P.s1 / 2, 100, "`s`_{2} = " + fS(b.s2) + " m", "alt", s === 2 ? sub(k, 0.88, 1) : a2);
      if (a4 > 0){
        const op = sub(a4, 0, 0.5);
        JY.seg(g, pos(b, P.s1 / 2, 1.5), pos(b, P.s1, 1.5), { color: "key", width: 5, progress: ease(op), opacity: 0.85 });
        dim(g, b, P.s1 / 2, P.s1, 100, "`s`_{3} = `s`_{1} − `s`_{2} = " + fS(b.s3) + " m", "key", sub(a4, 0.3, 0.8));
      }

      // —— 数据表 ——
      const [x0, x1, x2, x3, x4] = TB.x, y0 = TB.y, h = TB.h, oT = sub(a0, 0.5, 0.9);
      if (oT > 0){
        const gg = S(g, "g", { opacity: oT });
        S(gg, "rect", { x: x0, y: y0, width: x4 - x0, height: h, fill: "soft" });
        S(gg, "rect", { x: x0, y: y0, width: x4 - x0, height: h * 4, fill: "none", stroke: "ink", "stroke-width": 2 });
        for (let i = 1; i < 4; i++) S(gg, "line", { x1: x0, y1: y0 + h * i, x2: x4, y2: y0 + h * i, stroke: "aux", "stroke-width": 1.2 });
        [x1, x2, x3].forEach(x => S(gg, "line", { x1: x, y1: y0, x2: x, y2: y0 + h * 4, stroke: "aux", "stroke-width": 1.2 }));
        const hy = y0 + h / 2 + 7;
        T(gg, (x1 + x2) / 2, hy, "路程 `s`/m", { size: 19, anchor: "middle", halo: false });
        T(gg, (x2 + x3) / 2, hy, "时间 `t`/s", { size: 19, anchor: "middle", halo: false });
        T(gg, (x3 + x4) / 2, hy, "平均速度 `v`/(m·s^{−1})", { size: 19, anchor: "middle", halo: false });
        ["全程", "上半程", "下半程"].forEach((nm, i) => T(gg, (x0 + x1) / 2, y0 + h * (i + 1) + h / 2 + 7, nm, { size: 19, anchor: "middle", halo: false }));
      }
      const cell = (row, col, txt, a, cur) => { if (a <= 0) return; const xs = [x1, x2, x3][col];
        T(g, xs + 16, y0 + h * row + h / 2 + 7, txt, { size: 19, fill: cur ? "key" : "ink", weight: cur ? 600 : 400, opacity: a, halo: false }); };
      const V1 = fV(b.v1), V2 = fV(b.v2), V3 = fV(b.v3);
      const r1 = s === 1 ? sub(k, 0.85, 1) : a1, r2 = s === 2 ? sub(k, 0.85, 1) : a2;
      cell(1, 0, "`s`_{1} = " + fS(b.s1), r1, s === 1); cell(1, 1, "`t`_{1} = " + fT(b.t1), r1, s === 1);
      cell(2, 0, "`s`_{2} = " + fS(b.s2), r2, s === 2); cell(2, 1, "`t`_{2} = " + fT(b.t2), r2, s === 2);
      cell(1, 2, "`v`_{1} " + V1.eq + " " + V1.v, sub(a3, 0.2, 0.6), s === 3); cell(2, 2, "`v`_{2} " + V2.eq + " " + V2.v, sub(a3, 0.5, 0.9), s === 3);
      cell(3, 0, "`s`_{3} = " + fS(b.s3), sub(a4, 0.3, 0.6), s === 4); cell(3, 1, "`t`_{3} = " + fT(b.t3), sub(a4, 0.4, 0.7), s === 4);
      cell(3, 2, "`v`_{3} " + V3.eq + " " + V3.v, sub(a4, 0.6, 1), s === 4);
      // 第 6 步：速度条，长短与速度成正比
      if (a5 > 0){
        const vm = Math.max(b.v1, b.v2, b.v3), bx = 716, bw = 168;
        [[1, b.v1, "main"], [2, b.v2, "main"], [3, b.v3, "key"]].forEach(([row, v, c], i) => {
          const w = bw * v / vm * ease(sub(a5, i * 0.15, 0.5 + i * 0.15));
          if (w > 0) S(g, "rect", { x: bx, y: y0 + h * row + 10, width: w, height: h - 20, rx: 3, fill: c, opacity: 0.85 }); });
      }

      // —— 下方的式子 ——
      const o0 = sub(a0, 0.7, 1) * (1 - a3);
      if (o0 > 0) eqn(g, 480, 560, ["实验原理：", "`v` =", ["`s`", "`t`"]], { size: 24, opacity: o0 });
      const o3 = a3 * (1 - a4);
      if (o3 > 0){
        const gg = S(g, "g", { opacity: o3 });
        eqn(gg, 270, 560, ["`v`_{1} =", ["`s`_{1}", "`t`_{1}"], "=", [fS(b.s1) + " m", fT(b.t1) + " s"], V1.eq + " " + V1.v + " m/s"], { size: 22, fill: "key", opacity: sub(a3, 0.2, 0.6) });
        eqn(gg, 700, 560, ["`v`_{2} =", ["`s`_{2}", "`t`_{2}"], "=", [fS(b.s2) + " m", fT(b.t2) + " s"], V2.eq + " " + V2.v + " m/s"], { size: 22, fill: "key", opacity: sub(a3, 0.5, 0.9) });
      }
      const o4 = a4 * (1 - a5);
      if (o4 > 0) eqn(g, 480, 560, ["`v`_{3} =", ["`s`_{1} − `s`_{2}", "`t`_{1} − `t`_{2}"], "=", [fS(b.s3) + " m", fT(b.t3) + " s"], V3.eq + " " + V3.v + " m/s"], { size: 23, fill: "key", weight: 600, opacity: sub(a4, 0.5, 1) * (1 - a5) });
      if (a5 > 0) T(g, 480, 566, "`v`_{2} < `v`_{1} < `v`_{3}：小车沿斜面下滑越来越快", { size: 26, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a5, 0.4, 1) });
    }
  };
})());
