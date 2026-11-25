/* 电流的形成与方向：导线里的自由电子 → 定向移动 → 规定电流方向 → 电源外部的流向 → 电流表读数 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, geo } = JY;
  const X0 = 90, X1 = 430, Y0 = 84, Y1 = 272, XB = 260;            // 电路框、电源位置
  const LAMP = [90, 178], AM = [430, 178], SW0 = 140, SW1 = 200;     // 灯、电流表、开关两个接线柱
  const TX0 = 60, TX1 = 900, TY0 = 392, TY1 = 520;                   // 放大的导线
  const DC = [765, 232], DR = 112;                                   // 电流表表盘

  function derive(P){
    const small = P.I <= 0.6 + 1e-9, full = small ? 0.6 : 3, div = small ? 0.02 : 0.1;
    const dirE = P.pos === "left" ? -1 : 1;     // 放大段（下边导线）里电子移动方向：+1 向右
    return { small, full, div, dirE, frac: P.I / 3 * (small ? 5 : 1) };
  }
  /* 电路回路：从电源出发向左绕一圈（正极在左时这就是电流方向） */
  const LOOP = [[XB, Y0], [X0, Y0], [X0, Y1], [X1, Y1], [X1, Y0], [XB, Y0]];
  function onLoop(d){
    for (let i = 1; i < LOOP.length; i++){ const L = geo.dist(LOOP[i - 1], LOOP[i]); if (d <= L) return { p: geo.lerp(LOOP[i - 1], LOOP[i], d / L), u: geo.unit(geo.sub(LOOP[i], LOOP[i - 1])) }; d -= L; }
    return { p: LOOP[0], u: [-1, 0] };
  }
  /* 电子的伪随机参数（固定种子，保证每帧一致） */
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const NE = 16, ELS = Array.from({ length: NE }, (_, i) => ({
    bx: TX0 + 30 + (i + rnd(i) * 0.8) * (TX1 - TX0 - 60) / NE, by: TY0 + 22 + rnd(i + 40) * (TY1 - TY0 - 44),
    p1: rnd(i + 80) * 6.28, p2: rnd(i + 120) * 6.28, p3: rnd(i + 160) * 6.28, w: 0.8 + rnd(i + 200) * 0.6 }));

  function chg(g, p, sign, o = {}){
    const r = o.r || 9, c = sign > 0 ? "key" : "main", gg = S(g, "g", { opacity: o.opacity });
    S(gg, "circle", { cx: p[0], cy: p[1], r, fill: sign > 0 ? "keyS" : "mainS", stroke: c, "stroke-width": 1.8 });
    S(gg, "line", { x1: p[0] - r * 0.55, y1: p[1], x2: p[0] + r * 0.55, y2: p[1], stroke: c, "stroke-width": 2.2, "stroke-linecap": "round" });
    if (sign > 0) S(gg, "line", { x1: p[0], y1: p[1] - r * 0.55, x2: p[0], y2: p[1] + r * 0.55, stroke: c, "stroke-width": 2.2, "stroke-linecap": "round" });
    return gg;
  }

  return {
    id: "phys-elec-current", subject: "物理", module: "电流和电路", title: "电流的形成与方向",
    desc: "放大导线内部，演示自由电子从无规则运动到定向移动形成电流；说明电流方向的规定、电源外部电流从正极到负极，最后读电流表。讲电流的形成、电流方向时用。",
    kps: ["电流的形成", "电流的方向", "自由电子", "电流表的读数"],
    params: [
      { key: "I", label: "电流大小", min: 0.1, max: 3, step: 0.1, unit: "A" },
      { key: "pos", label: "电源正极在", values: ["left", "right"], names: ["左边", "右边"] } ],
    presets: [
      { name: "0.3 A，正极在左", p: { I: 0.3, pos: "left" } },
      { name: "正极在右", p: { I: 0.5, pos: "right" } },
      { name: "电流很小，移动很慢", p: { I: 0.1, pos: "left" } },
      { name: "电流较大，用 3 A 量程", p: { I: 2.4, pos: "right" } },
      { name: "填错的例子（1.25 A 不在刻度线上）", p: { I: 1.25, pos: "left" }, bad: true } ],
    validate(P){
      const on = (v, d) => Math.abs(v / d - Math.round(v / d)) < 1e-6;
      if (P.I <= 0.6 + 1e-9 && !on(P.I, 0.02)) return `电流 ${num(P.I, 4)} A 要用 0~0.6 A 量程，分度值 0.02 A，${num(P.I, 4)} A 不在刻度线上。请取 0.02 A 的整数倍，如 0.24、0.3。`;
      if (P.I > 0.6 + 1e-9 && !on(P.I, 0.1)) return `电流 ${num(P.I, 4)} A 超过 0.6 A，要用 0~3 A 量程，分度值 0.1 A，${num(P.I, 4)} A 不在刻度线上。请取 0.1 A 的整数倍，如 1.2、1.3。`;
      return null;
    },
    stepNames: ["自由电子", "接通电源", "电流方向", "电源外部", "电流表读数"],
    dur: [2600, 2600, 2000, 2000, 1600],
    caption(P, s){
      const d = derive(P), I = num(P.I);
      switch (s){
        case 0: return `金属导线里有大量<b>自由电子</b>。开关断开时，它们向各个方向做无规则运动，不形成电流。`;
        case 1: return `闭合开关，接通电源。自由电子<b>定向移动</b>，形成电流，灯泡发光。电流越大，定向移动越快（这里 <i>I</i> = ${I} A）。`;
        case 2: return `规定：<b>正电荷定向移动的方向为电流方向</b>。电子带负电，所以电流方向与电子定向移动的方向<b>相反</b>。`;
        case 3: return `在电源外部，电流从电源<b>正极</b>出发，经过开关、电流表、灯泡等，流回电源<b>负极</b>。`;
        default: return d.small ? `电流表串联在电路中。电流不超过 0.6 A，用 0~0.6 A 量程，分度值 0.02 A，读数 <b><i>I</i> = ${I} A</b>。`
          : `电流超过 0.6 A，电流表要用 0~3 A 量程，分度值 0.1 A，读数 <b><i>I</i> = ${I} A</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = derive(P), left = P.pos === "left";
      T(g, 24, 38, "电流的形成与方向", { size: 27, fill: "main", weight: 600, halo: false });
      const a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const closed = s >= 1 ? ease(sub(a1, 0, 0.3)) : 0, on = s > 1 || (s === 1 && k >= 0.3);
      const tDrift = s < 1 ? 0 : s === 1 ? sub(k, 0.3, 1) : (s - 1) + k, tAll = (s + k) * 3.2;

      // ---- 电路图 ----
      const W = (x1, y1, x2, y2) => S(g, "line", { x1, y1, x2, y2, stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
      const bL = XB - 7, bR = XB + 7;
      W(X0, Y0, bL, Y0); W(bR, Y0, X1, Y0);
      W(X0, Y0, X0, LAMP[1] - 17); W(X0, LAMP[1] + 17, X0, Y1);
      W(X1, Y0, X1, AM[1] - 18); W(X1, AM[1] + 18, X1, Y1);
      W(X0, Y1, SW0, Y1); W(SW1, Y1, X1, Y1);
      // 电源：长线正极、短线负极
      const xl = left ? bL : bR, xs = left ? bR : bL;
      S(g, "line", { x1: xl, y1: Y0 - 18, x2: xl, y2: Y0 + 18, stroke: "ink", "stroke-width": 2.4 });
      S(g, "line", { x1: xs, y1: Y0 - 9, x2: xs, y2: Y0 + 9, stroke: "ink", "stroke-width": 5 });
      T(g, xl + (left ? -12 : 12), Y0 + 38, "+", { size: 22, anchor: "middle", fill: "key", weight: 600 });
      T(g, xs + (left ? 12 : -12), Y0 + 38, "−", { size: 22, anchor: "middle", fill: "main", weight: 600 });
      // 开关
      const ang = lerp(-32, 0, closed) * Math.PI / 180, bl = SW1 - SW0;
      S(g, "line", { x1: SW0, y1: Y1, x2: SW0 + bl * Math.cos(ang), y2: Y1 + bl * Math.sin(ang), stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
      [SW0, SW1].forEach(x => S(g, "circle", { cx: x, cy: Y1, r: 3.6, fill: "bg", stroke: "ink", "stroke-width": 2 }));
      T(g, (SW0 + SW1) / 2, Y1 + 30, "`S`", { size: 19, anchor: "middle" });
      // 灯泡
      if (on){ const L = 7 + 4 * Math.min(P.I, 1.5), op = s === 1 ? sub(k, 0.3, 0.5) : 1;
        for (let i = 0; i < 8; i++){ const a = i * Math.PI / 4 + Math.PI / 8, c = Math.cos(a), sn = Math.sin(a);
          if (Math.abs(c) > 0.8) continue;
          S(g, "line", { x1: LAMP[0] + c * 21, y1: LAMP[1] + sn * 21, x2: LAMP[0] + c * (21 + L), y2: LAMP[1] + sn * (21 + L), stroke: "key", "stroke-width": 2.2, "stroke-linecap": "round", opacity: op }); } }
      S(g, "circle", { cx: LAMP[0], cy: LAMP[1], r: 17, fill: on ? "keyS" : "bg", stroke: "ink", "stroke-width": 2.4 });
      const q = 17 * 0.7;
      S(g, "line", { x1: LAMP[0] - q, y1: LAMP[1] - q, x2: LAMP[0] + q, y2: LAMP[1] + q, stroke: "ink", "stroke-width": 2 });
      S(g, "line", { x1: LAMP[0] - q, y1: LAMP[1] + q, x2: LAMP[0] + q, y2: LAMP[1] - q, stroke: "ink", "stroke-width": 2 });
      T(g, LAMP[0] - 38, LAMP[1] + 7, "`L`", { size: 19, anchor: "end" });
      // 电流表
      S(g, "circle", { cx: AM[0], cy: AM[1], r: 18, fill: "bg", stroke: "ink", "stroke-width": 2.4 });
      T(g, AM[0], AM[1] + 7, "A", { size: 20, anchor: "middle", weight: 600 });
      if (s === 4) JY.pulse(g, AM, k, "key", 18);
      // 放大处
      S(g, "rect", { x: 296, y: Y1 - 11, width: 98, height: 22, fill: "none", stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 4" });
      S(g, "line", { x1: 296, y1: Y1 + 11, x2: TX0, y2: TY0, stroke: "aux", "stroke-width": 1.4, "stroke-dasharray": "5 5" });
      S(g, "line", { x1: 394, y1: Y1 + 11, x2: TX1, y2: TY0, stroke: "aux", "stroke-width": 1.4, "stroke-dasharray": "5 5" });

      // ---- 放大的导线 ----
      S(g, "rect", { x: TX0, y: TY0, width: TX1 - TX0, height: TY1 - TY0, rx: 14, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
      for (let r = 0; r < 3; r++) for (let i = 0; i < 14 - (r % 2); i++) chg(g, [TX0 + 40 + i * 60 + (r % 2) * 30, TY0 + 28 + r * 36], 1, { r: 8, opacity: 0.55 });
      const v = 110 * P.I / 3 * 3, span = TX1 - TX0 - 40, streak = 13 * P.I;
      ELS.forEach(e => {
        let x = e.bx + 14 * Math.sin(1.7 * e.w * tAll + e.p1) + 7 * Math.sin(3.3 * tAll + e.p2) + d.dirE * v * tDrift;
        x = TX0 + 20 + ((x - TX0 - 20) % span + span) % span;
        const y = clamp(e.by + 10 * Math.sin(2.3 * e.w * tAll + e.p3), TY0 + 14, TY1 - 14);
        if (tDrift > 0 && streak > 2){ const x2 = clamp(x - d.dirE * streak, TX0 + 12, TX1 - 12);
          S(g, "line", { x1: x, y1: y, x2, y2: y, stroke: "main", "stroke-width": 3, opacity: 0.4, "stroke-linecap": "round" }); }
        chg(g, [x, y], -1, { r: 9 });
      });
      // 图例
      chg(g, [650, 548], 1, { r: 8, opacity: 0.7 }); T(g, 666, 554, "金属正离子", { size: 18 });
      chg(g, [790, 548], -1, { r: 8 }); T(g, 806, 554, "自由电子", { size: 18 });

      // ---- 第 3 步：电子方向与电流方向 ----
      if (a2 > 0){
        const ax0 = 210, ax1 = 450, e1 = ease(sub(a2, 0, 0.5)), e2 = ease(sub(a2, 0.5, 1));
        const ea = d.dirE > 0 ? [ax0, ax1] : [ax1, ax0];
        if (e1 > 0) arrow(g, ea[0], 370, lerp(ea[0], ea[1], e1), 370, "main", 4);
        T(g, 470, 377, "自由电子定向移动的方向", { size: 19, fill: "main", weight: 600, opacity: sub(a2, 0.3, 0.5) });
        if (e2 > 0) arrow(g, ea[1], 548, lerp(ea[1], ea[0], e2), 548, "key", 4);
        T(g, 470, 555, "电流方向", { size: 19, fill: "key", weight: 600, opacity: sub(a2, 0.8, 1) });
      }
      // ---- 第 4 步：电源外部的电流方向 ----
      if (a3 > 0){
        const total = 1056;
        [85, 210, 320, 515, 735, 860, 965].forEach((dd, i) => {
          const t = sub(a3, i * 0.1, i * 0.1 + 0.3); if (t <= 0) return;
          const { p, u } = onLoop(left ? dd : total - dd), w = left ? u : [-u[0], -u[1]];
          arrow(g, p[0] - w[0] * 12, p[1] - w[1] * 12, p[0] + w[0] * 12, p[1] + w[1] * 12, "key", 3, { head: 12, opacity: t });
        });
        T(g, (X0 + X1) / 2, 186, "正极 → 用电器 → 负极", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.7, 1) });
      }
      // ---- 第 5 步：电流表读数 ----
      if (a4 > 0){
        const gg = S(g, "g", { opacity: sub(a4, 0, 0.3) });
        S(gg, "rect", { x: 600, y: 56, width: 330, height: 244, rx: 12, fill: "bg", stroke: "ink", "stroke-width": 2.4 });
        const A = deg => [DC[0] + DR * Math.cos(geo.rad(deg)), DC[1] + DR * Math.sin(geo.rad(deg))];
        JY.arc(gg, DC, DR, -140, -40, { color: "ink", width: 1.8 });
        for (let i = 0; i <= 30; i++){ const a = geo.rad(-140 + 100 * i / 30), L = i % 10 === 0 ? 14 : i % 5 === 0 ? 10 : 6;
          S(gg, "line", { x1: DC[0] + DR * Math.cos(a), y1: DC[1] + DR * Math.sin(a), x2: DC[0] + (DR - L) * Math.cos(a), y2: DC[1] + (DR - L) * Math.sin(a), stroke: "ink", "stroke-width": i % 10 ? 1.3 : 2 }); }
        for (let j = 0; j <= 3; j++){ const a = geo.rad(-140 + 100 * j / 3);
          T(gg, DC[0] + (DR + 15) * Math.cos(a), DC[1] + (DR + 15) * Math.sin(a) + 6, String(j), { size: 17, anchor: "middle", fill: d.small ? "aux" : "ink", weight: d.small ? 400 : 600 });
          T(gg, DC[0] + (DR - 30) * Math.cos(a), DC[1] + (DR - 30) * Math.sin(a) + 6, num(0.2 * j), { size: 16, anchor: "middle", fill: d.small ? "ink" : "aux", weight: d.small ? 600 : 400 }); }
        T(gg, DC[0] + 78, DC[1] + 4, "A", { size: 22, anchor: "middle", weight: 600 });
        T(gg, 614, 82, d.small ? "量程 0~0.6 A" : "量程 0~3 A", { size: 16, fill: "aux" });
        // 接线柱
        [["−", 705], ["0.6", 765], ["3", 825]].forEach(([t, x]) => { const used = t === "−" || (t === "0.6") === d.small;
          S(gg, "circle", { cx: x, cy: 262, r: 7, fill: used ? "key" : "bg", stroke: "ink", "stroke-width": 1.8 });
          T(gg, x, 291, t, { size: 17, anchor: "middle", fill: used ? "key" : "aux", weight: used ? 600 : 400 }); });
        // 指针
        const pa = geo.rad(-140 + 100 * d.frac * ease(sub(a4, 0.25, 0.85)));
        S(g, "line", { x1: DC[0], y1: DC[1], x2: DC[0] + (DR - 4) * Math.cos(pa), y2: DC[1] + (DR - 4) * Math.sin(pa), stroke: "key", "stroke-width": 2.6, "stroke-linecap": "round", opacity: sub(a4, 0, 0.3) });
        S(g, "circle", { cx: DC[0], cy: DC[1], r: 5, fill: "ink", opacity: sub(a4, 0, 0.3) });
        T(g, DC[0], 334, `\`I\` = ${num(P.I)} A`, { size: 24, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.8, 1) });
      }
    }
  };
})());
