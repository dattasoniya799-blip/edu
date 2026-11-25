/* 电磁铁与电磁继电器：吸起大头针的枚数由电流 × 匝数算出；继电器的衔铁能否被吸下也由它决定 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, geo, pulse } = JY;
  const PIN_K = 21.4, PIN_MAX = 14, PULL = 50;                             // 每 21.4 A·匝 吸起 1 枚（取整数部分）；最多 14 枚；吸下衔铁至少要 50 A·匝
  const pins = (I, n) => clamp(Math.floor(n * I / PIN_K + 1e-9), 0, PIN_MAX);
  const pinsNoCore = (I, n) => clamp(Math.floor(n * I / 150 + 1e-9), 0, 2);
  const got = p => p > 0 ? `吸起 ${p} 枚` : "一枚也吸不起";
  function derive(P){ const nI = P.I * P.n; return { nI, p: pins(P.I, P.n), p0: pinsNoCore(P.I, P.n), pI: pins(P.I / 2, P.n), pN: pins(P.I, P.n / 2), strong: nI >= PULL }; }

  /* ---------- 电磁铁（竖放，下端吸大头针） ---------- */
  const CY0 = 160, CY1 = 268, TRAY = 432;                                   // 线圈上下沿、托盘高度
  function pinPos(cx, i){ const row = Math.floor(i / 5), m = Math.min(5, PIN_MAX - row * 5), j = i % 5;
    return { x: cx + (j - 2) * 11 + (row % 2 ? 5 : 0), y: CY1 + 14 + row * 28, tilt: ((i * 37) % 9 - 4) * 2.5, m }; }
  const trayPos = (cx, i) => ({ x: cx - 56 + (i % 6) * 6 + Math.floor(i / 6) * 8, y: TRAY - 3 - (i % 6) * 3.2 + (i % 2) * 1.5, tilt: 90 });
  function pin(g, p, op = 1){ const a = geo.rad(p.tilt), L = 27, dx = Math.sin(a) * L, dy = Math.cos(a) * L;
    S(g, "line", { x1: p.x, y1: p.y, x2: p.x + dx, y2: p.y + dy, stroke: "ink", "stroke-width": 2, "stroke-linecap": "round", opacity: op });
    S(g, "circle", { cx: p.x, cy: p.y, r: 2.4, fill: "ink", opacity: op }); }
  /* 一个电磁铁：cx 中心；turns 画出的匝数；core 0→1 铁芯插入；pNow 吸起几枚，pFrom 从几枚开始，t 新吸起的那几枚飞上来的进度 */
  function magnet(g, cx, o){
    const gg = S(g, "g", { opacity: o.opacity == null ? 1 : o.opacity }), w = 52;
    S(gg, "rect", { x: cx - 70, y: TRAY, width: 140, height: 12, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
    const total = PIN_MAX + 4, pFrom = o.pFrom == null ? o.pNow : o.pFrom, t = o.t == null ? 1 : o.t;
    for (let i = 0; i < total; i++){
      const hangEnd = i < o.pNow, hangStart = i < pFrom, tp = trayPos(cx, i - (hangEnd ? 0 : 0)), hp = pinPos(cx, i);
      if (hangEnd && hangStart) pin(gg, hp); else if (!hangEnd && !hangStart) pin(gg, { x: tp.x, y: tp.y, tilt: 90 });
      else { const e = ease(hangEnd ? t : 1 - t); pin(gg, { x: lerp(tp.x, hp.x, e), y: lerp(tp.y, hp.y, e), tilt: lerp(90, hp.tilt, e) }); } }
    // 铁芯（从上方插入）
    const cy = -170 * (1 - ease(o.core));
    if (o.core > 0) S(gg, "rect", { x: cx - 11, y: CY0 - 10 + cy, width: 22, height: CY1 - CY0 + 20, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 2 });
    else S(gg, "rect", { x: cx - 11, y: CY0 - 10, width: 22, height: CY1 - CY0 + 20, rx: 2, fill: "none", stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "4 4" });
    // 线圈：前面的导线画成斜线
    const n = o.turns, h = (CY1 - CY0) / n;
    S(gg, "rect", { x: cx - w / 2, y: CY0, width: w, height: CY1 - CY0, fill: "none", stroke: "aux", "stroke-width": 1, opacity: 0.6 });
    for (let i = 0; i < n; i++){ const y = CY0 + h * (i + 0.5); S(gg, "line", { x1: cx - w / 2, y1: y + h * 0.35, x2: cx + w / 2, y2: y - h * 0.35, stroke: "main", "stroke-width": Math.min(3, h * 0.55), "stroke-linecap": "round" }); }
    S(gg, "polyline", { points: `${cx - w / 2},${CY0 + h * 0.2} ${cx - w / 2 - 10},${CY0 - 6} ${cx - w / 2 - 10},${CY0 - 30}`, fill: "none", stroke: "main", "stroke-width": 2 });
    S(gg, "polyline", { points: `${cx + w / 2},${CY1 - h * 0.2} ${cx + w / 2 + 12},${CY1 - 10} ${cx + w / 2 + 12},${CY0 - 30}`, fill: "none", stroke: "main", "stroke-width": 2 });
    return gg;
  }

  /* ---------- 电磁继电器 ---------- */
  const PV = [520, 239], CX = 640, CT = 258, END = 790, DROP = 31;          // 衔铁转轴、电磁铁位置与上端面、衔铁末端、末端下移量
  const UP_Y = 229, LOW_Y = 239 + DROP + 8;                                 // 上、下静触点
  function lamp(g, c, lit){
    if (lit > 0) for (let i = 0; i < 8; i++){ const a = i * Math.PI / 4, cs = Math.cos(a), sn = Math.sin(a); if (Math.abs(cs) < 0.1) continue;
      S(g, "line", { x1: c[0] + cs * 21, y1: c[1] + sn * 21, x2: c[0] + cs * 31, y2: c[1] + sn * 31, stroke: "key", "stroke-width": 2.4, "stroke-linecap": "round", opacity: lit }); }
    S(g, "circle", { cx: c[0], cy: c[1], r: 16, fill: lit > 0.5 ? "keyS" : "bg", stroke: "ink", "stroke-width": 2.4 });
    const q = 11; S(g, "line", { x1: c[0] - q, y1: c[1] - q, x2: c[0] + q, y2: c[1] + q, stroke: "ink", "stroke-width": 2 }); S(g, "line", { x1: c[0] - q, y1: c[1] + q, x2: c[0] + q, y2: c[1] - q, stroke: "ink", "stroke-width": 2 });
  }
  const pl = (g, pts, o = {}) => JY.poly(g, pts, { close: false, stroke: o.color || "ink", width: o.width || 2.6, opacity: o.opacity });
  const CTRL = [[618, 352], [618, 400], [540, 400], [540, 470], [568, 470]], CTRL2 = [[582, 470], [664, 470]], CTRL3 = [[700, 470], [740, 470], [740, 400], [662, 400], [662, 352]];
  const WORK = [[PV[0], PV[1]], [PV[0], 150], [900, 150], [900, 244]], WORK2 = [[900, 276], [900, 440], [868, 440]], WORK3 = [[832, 440], [800, 440], [800, LOW_Y + 3]];
  /* close：控制开关闭合程度；down：衔铁被吸下的程度；mag：电磁铁有磁性；work：工作电路通电 */
  function relay(g, st, op, lab){
    const gg = S(g, "g", { opacity: op });
    // 电流（亮色宽线垫在导线下面）
    if (st.mag > 0) [CTRL, CTRL2, CTRL3].forEach(p => pl(gg, p, { color: "mainS", width: 10, opacity: st.mag }));
    if (st.work > 0) [WORK, WORK2, WORK3, [[PV[0], PV[1]], [END, PV[1] + DROP]]].forEach(p => pl(gg, p, { color: "keyS", width: 10, opacity: st.work }));
    // 控制电路
    [CTRL, CTRL2, CTRL3].forEach(p => pl(gg, p));
    S(gg, "line", { x1: 568, y1: 456, x2: 568, y2: 484, stroke: "ink", "stroke-width": 2.6 }); S(gg, "line", { x1: 582, y1: 463, x2: 582, y2: 477, stroke: "ink", "stroke-width": 5.5 });
    const sa = geo.rad(lerp(30, 0, st.close));
    S(gg, "line", { x1: 664, y1: 470, x2: 664 + 36 * Math.cos(sa), y2: 470 - 36 * Math.sin(sa), stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
    [[664, 470], [700, 470]].forEach(p => S(gg, "circle", { cx: p[0], cy: p[1], r: 3.6, fill: "bg", stroke: "ink", "stroke-width": 2 }));
    // 工作电路
    [WORK, WORK2, WORK3].forEach(p => pl(gg, p));
    S(gg, "circle", { cx: 850, cy: 440, r: 18, fill: "bg", stroke: "ink", "stroke-width": 2.4 });
    S(gg, "path", { d: "M838 440 q6 -10 12 0 q6 10 12 0", fill: "none", stroke: "ink", "stroke-width": 2 });
    lamp(gg, [900, 260], st.work);
    // 电磁铁
    S(gg, "rect", { x: CX - 10, y: CT, width: 20, height: 100, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 2 });
    for (let i = 0; i < 8; i++){ const y = CT + 10 + i * 11; S(gg, "line", { x1: CX - 22, y1: y + 4, x2: CX + 22, y2: y - 4, stroke: "main", "stroke-width": 3, "stroke-linecap": "round" }); }
    if (st.mag > 0.5) [-1, 1].forEach(sg => S(gg, "path", { d: `M${CX + sg * 30} ${CT + 2} q${sg * 8} -6 ${sg * 14} 0`, fill: "none", stroke: "key", "stroke-width": 2, opacity: st.mag }));
    // 弹簧：上端固定，下端挂在衔铁上
    const a = geo.rad(geo.deg(Math.atan(DROP / (END - PV[0]))) * st.down), along = x => [PV[0] + (x - PV[0]) * Math.cos(a), PV[1] + (x - PV[0]) * Math.sin(a)];
    const sp = along(712), top = 178; let d = `M${sp[0]} ${top}`; const nZ = 9, hz = (sp[1] - 6 - top) / nZ;
    for (let i = 0; i < nZ; i++) d += ` L${sp[0] + (i % 2 ? -8 : 8)} ${top + hz * (i + 0.5)}`;
    d += ` L${sp[0]} ${sp[1] - 6} L${sp[0]} ${sp[1] - 5}`;
    S(gg, "path", { d, fill: "none", stroke: "ink", "stroke-width": 2, "stroke-linejoin": "round" });
    S(gg, "line", { x1: sp[0] - 16, y1: top, x2: sp[0] + 16, y2: top, stroke: "ink", "stroke-width": 3 });
    for (let x = sp[0] - 14; x <= sp[0] + 14; x += 7) S(gg, "line", { x1: x, y1: top, x2: x + 5, y2: top - 6, stroke: "aux", "stroke-width": 1.4 });
    // 静触点
    S(gg, "line", { x1: END - 10, y1: UP_Y, x2: END + 22, y2: UP_Y, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round" });
    S(gg, "line", { x1: END + 22, y1: UP_Y, x2: END + 22, y2: UP_Y - 26, stroke: "ink", "stroke-width": 2 });
    S(gg, "line", { x1: END - 10, y1: LOW_Y, x2: END + 14, y2: LOW_Y, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round" });
    // 衔铁（可绕转轴转动的铁片）与动触点
    const e0 = along(PV[0] + 4), e1 = along(END), n = [-Math.sin(a), Math.cos(a)], hw = 6;
    JY.poly(gg, [geo.add(e0, geo.mul(n, -hw)), geo.add(e1, geo.mul(n, -hw)), geo.add(e1, geo.mul(n, hw)), geo.add(e0, geo.mul(n, hw))], { fill: "obj", stroke: "ink", width: 2 });
    S(gg, "circle", { cx: e1[0], cy: e1[1], r: 6, fill: "ok", stroke: "ink", "stroke-width": 1.6 });
    S(gg, "circle", { cx: PV[0], cy: PV[1], r: 6, fill: "bg", stroke: "ink", "stroke-width": 2.2 });
    // 名称
    const lo = lab;
    if (lo > 0){ const L = (x, y, t, an, c) => T(gg, x, y, t, { size: 18, anchor: an || "middle", fill: c || "ink", opacity: lo });
      L(CX - 30, 340, "电磁铁", "end"); L(600, 222, "衔铁"); L(sp[0] + 16, 205, "弹簧", "start"); L(END + 32, 262, "触点", "start");
      L(568, 506, "低压电源"); L(682, 452, "`S`"); L(850, 484, "高压电源");
      L(705, 534, "控制电路", "middle", "main"); L(860, 134, "工作电路", "middle", "key"); }
  }

  return {
    id: "phys-electromagnet", subject: "物理", module: "电与磁", title: "电磁铁与电磁继电器",
    desc: "给出电流、线圈匝数和控制电路开关的通断：先用吸起大头针的枚数说明电磁铁磁性与铁芯、电流、匝数的关系，再演示电磁继电器的结构和工作过程（磁性太弱时吸不下衔铁）。",
    kps: ["电磁铁的磁性强弱与电流、匝数、铁芯的关系", "转换法（吸起大头针的数目）", "电磁继电器的结构与工作原理", "用低压控制电路控制高压工作电路"],
    params: [
      { key: "I", label: "电流", min: 0.5, max: 2, step: 0.25, unit: "A" },
      { key: "n", label: "线圈匝数", min: 50, max: 150, step: 10, unit: "匝" },
      { key: "sw", label: "控制电路开关闭合", type: "bool" } ],
    presets: [
      { name: "电磁铁与继电器（开关闭合）", p: { I: 1, n: 100, sw: true } },
      { name: "电流大、匝数多", p: { I: 2, n: 150, sw: true } },
      { name: "控制电路开关断开", p: { I: 1.5, n: 100, sw: false } },
      { name: "磁性太弱，吸不下衔铁", p: { I: 0.5, n: 60, sw: true } } ],
    stepNames: ["插入铁芯", "电流越大", "匝数越多", "继电器结构", "控制电路接通", "控制电路断开", "低压控制高压"],
    caption(P, s){
      const d = derive(P), I = num(P.I) + " A", n = num(P.n) + " 匝";
      switch (s){
        case 0: return `螺线管通 ${I} 电流，没有铁芯时${d.p0 ? `只吸起 ${d.p0} 枚大头针` : "一枚大头针也吸不起"}；插入铁芯成为<b>电磁铁</b>，吸起 ${d.p} 枚。铁芯使磁性大大增强。`;
        case 1: return `匝数都是 ${n}，电流减为 ${num(P.I / 2, 3)} A 时${d.pI ? `只吸起 ${d.pI} 枚` : "一枚也吸不起"}（原来 ${d.p} 枚）：<b>匝数一定时，电流越大，磁性越强</b>。`;
        case 2: return `电流都是 ${I}，匝数减为 ${num(P.n / 2)} 匝时${d.pN ? `只吸起 ${d.pN} 枚` : "一枚也吸不起"}：<b>电流一定时，匝数越多，磁性越强</b>。`;
        case 3: return `<b>电磁继电器</b>由电磁铁、衔铁、弹簧、触点组成。下面是低压的控制电路，右边是高压的工作电路（电灯）。`;
        case 4: return d.strong ? `闭合开关 <i>S</i>，电磁铁有了磁性，<b>把衔铁吸下来</b>，动触点与下面的静触点接触，<b>工作电路接通</b>，灯亮。`
          : `闭合开关 <i>S</i>，但电流 × 匝数只有 ${num(d.nI)} A·匝，磁性太弱，<b>吸不下衔铁</b>，灯不亮。应增大电流或匝数。`;
        case 5: return d.strong ? `断开开关 <i>S</i>，电磁铁失去磁性，<b>弹簧把衔铁拉回</b>，触点分开，工作电路断开，灯灭。`
          : `断开开关 <i>S</i>，电磁铁失去磁性，衔铁一直被弹簧拉在上面，工作电路始终断开。`;
        default: return `继电器的作用：<b>用低电压、弱电流的控制电路，控制高电压、强电流的工作电路</b>。现在开关 <i>S</i> ${P.sw ? "闭合" : "断开"}，灯${P.sw && d.strong ? "亮" : "不亮"}。`;
      }
    },
    draw(g, P, s, k){
      const d = derive(P), a = i => vis(s, k, i), a0 = a(0), a1 = a(1), a2 = a(2), a3 = a(3), a4 = a(4), a5 = a(5), a6 = a(6);
      T(g, 24, 38, "电磁铁与电磁继电器", { size: 27, fill: "main", weight: 600, halo: false });
      const turnsA = clamp(Math.round(P.n / 10), 5, 15), turnsB = clamp(Math.round(P.n / 20), 3, 8);
      // ---- 左：电磁铁 ----
      const dim = 1 - 0.55 * a3, A = 140, B = 345;
      { const core = sub(a0, 0.1, 0.45), t = sub(a0, 0.45, 0.85);
        magnet(g, A, { turns: turnsA, core, pNow: a0 > 0.45 ? d.p : d.p0, pFrom: d.p0, t, opacity: dim });
        T(g, A, 84, "`I` = " + num(P.I) + " A", { size: 19, anchor: "middle", fill: "key", opacity: dim });
        T(g, A, 108, "`n` = " + num(P.n) + " 匝", { size: 19, anchor: "middle", fill: "main", opacity: dim });
        T(g, A, 470, a0 > 0.5 ? got(d.p) : got(d.p0), { size: 19, anchor: "middle", weight: 600, fill: a0 > 0.5 ? "key" : "ink", opacity: dim });
        T(g, A - 36, 222, "铁芯", { size: 17, anchor: "end", fill: "aux", opacity: sub(a0, 0.4, 0.7) * (1 - a1) * dim }); }
      // 对照：电流减半 → 匝数减半
      const sw1 = a1 * (1 - a2), sw2 = a2;
      if (sw1 > 0){ const op = sub(a1, 0, 0.4) * (1 - a2) * dim;
        magnet(g, B, { turns: turnsA, core: 1, pNow: d.pI, pFrom: 0, t: sub(a1, 0.3, 0.8), opacity: op });
        T(g, B, 84, "`I` = " + num(P.I / 2, 3) + " A", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: op });
        T(g, B, 108, "`n` = " + num(P.n) + " 匝", { size: 19, anchor: "middle", fill: "main", opacity: op });
        T(g, B, 470, got(d.pI), { size: 19, anchor: "middle", weight: 600, opacity: op }); }
      if (sw2 > 0){ const op = sub(a2, 0.3, 0.7) * dim;
        magnet(g, B, { turns: turnsB, core: 1, pNow: d.pN, opacity: op });
        T(g, B, 84, "`I` = " + num(P.I) + " A", { size: 19, anchor: "middle", fill: "key", opacity: op });
        T(g, B, 108, "`n` = " + num(P.n / 2) + " 匝", { size: 19, anchor: "middle", fill: "main", weight: 600, opacity: op });
        T(g, B, 470, got(d.pN), { size: 19, anchor: "middle", weight: 600, opacity: op }); }
      // ---- 右：电磁继电器 ----
      if (a3 > 0){
        // 各步开关状态：第 5 步闭合，第 6 步断开，第 7 步按参数
        let close = 0;
        if (s === 4) close = ease(sub(k, 0, 0.25)); else if (s === 5) close = 1 - ease(sub(k, 0, 0.25)); else if (s === 6) close = P.sw ? ease(sub(k, 0, 0.25)) : 0;
        const mag = close >= 1 ? 1 : 0, magT = s >= 4 ? clamp(close * 1.2 - 0.2, 0, 1) : 0;
        let down = 0; if (d.strong){ if (s === 4) down = ease(sub(k, 0.3, 0.55)); else if (s === 5) down = 1 - ease(sub(k, 0.3, 0.55)); else if (s === 6 && P.sw) down = ease(sub(k, 0.3, 0.55)); }
        const work = down >= 1 ? 1 : 0;
        relay(g, { close, mag: Math.max(mag, magT * 0), down, work }, sub(a3, 0, 0.4), sub(a3, 0.4, 1));
        if (s === 4 || (s === 6 && P.sw)) pulse(g, [CX, CT], sub(k, 0.25, 0.6), "key", 14);
        if (s === 4 && !d.strong) T(g, 760, 360, "吸不下衔铁", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(k, 0.5, 0.8) });
        if (s === 6 && P.sw && !d.strong) T(g, 760, 360, "吸不下衔铁", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(k, 0.5, 0.8) });
      }
      // ---- 底部结论 ----
      const msg = [[0, "插入铁芯，磁性大大增强", "key"], [1, "匝数一定时，电流越大，磁性越强", "key"], [2, "电流一定时，匝数越多，磁性越强", "main"],
        [3, "继电器：电磁铁、衔铁、弹簧、触点", "ink"], [4, d.strong ? "通电 → 吸下衔铁 → 工作电路接通" : "磁性太弱 → 吸不下衔铁", d.strong ? "ok" : "key"],
        [5, d.strong ? "断电 → 弹簧拉回衔铁 → 工作电路断开" : "断电 → 衔铁仍在上面", "main"], [6, "用低压、弱电流控制高压、强电流", "ok"]];
      msg.forEach(([i, t, c], j) => { const op = sub(vis(s, k, i), 0.3, 1) * (j + 1 < msg.length ? 1 - vis(s, k, i + 1) : 1);
        if (op > 0) T(g, 480, 570, t, { size: 24, anchor: "middle", fill: c, weight: 600, opacity: op }); });
    }
  };
})());
