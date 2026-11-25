/* 滑动变阻器：结构、接线方式、滑片移动对电阻、电流和灯泡亮度的影响 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, num, pulse } = JY;
  const RL = 10, IMAX = 0.6;                                   // 灯丝电阻（视为不变）、电流表量程
  const XL = 140, XR = 480, LP = XR - XL;                      // 电阻丝两端
  const YR = 170, YT0 = 235, YT1 = 275, YC = 255;              // 金属杆、瓷管上下沿、电阻丝中线
  const XA = 96, XB = 524, WL = 55, WR = 575, YW = 470;        // 接线柱 x、左右导线 x、下方导线 y
  const BX = 150, LX = 315, AX = 460;                          // 电源、灯泡、电流表的位置
  const TP = { A: [XA, YC], B: [XB, YC], C: [XA, YR], D: [XB, YR] };
  const WIRE = { AD: ["A", "D"], BC: ["C", "B"], CD: ["C", "D"], AB: ["A", "B"] };
  const CX = 777, CY = 240, CR = 118;                          // 表盘

  const Rof = (P, x) => P.wiring === "AD" ? x * P.Rmax : P.wiring === "BC" ? (1 - x) * P.Rmax : P.wiring === "CD" ? 0 : P.Rmax;
  function build(P){
    const x1 = P.pos / 100, x0 = Math.round((x1 >= 0.5 ? x1 - 0.4 : x1 + 0.4) * 100) / 100;
    const st = x => { const R = Rof(P, x), I = P.U / (RL + R); return { x, R, I, b: (I / IMAX) ** 2 }; };
    return { x0, x1, s0: st(x0), s1: st(x1), st, right: x1 > x0, oneUp: P.wiring === "AD" || P.wiring === "BC" };
  }
  const sxOf = x => XL + x * LP;
  // 电流的路径（从电源正极出发，沿电流方向）
  function path(P, x){
    const [a, b] = WIRE[P.wiring], pa = TP[a], pb = TP[b], s = sxOf(x);
    const inner = P.wiring === "AD" ? [pa, [XL, YC], [s, YC], [s, YR], pb] : P.wiring === "BC" ? [pa, [s, YR], [s, YC], [XR, YC], pb] : [pa, pb];
    return [[BX - 7, YW], [WL, YW], [WL, pa[1]], ...inner, [WR, pb[1]], [WR, YW], [BX + 7, YW]];
  }
  // 沿路径放电流方向的小箭头（避开元件和接线柱）
  function flowArrows(g, pts, prog){
    const L = []; let tot = 0; for (let i = 1; i < pts.length; i++){ const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(d); tot += d; }
    const avoid = [[BX, YW, 30], [LX, YW, 34], [AX, YW, 32], ...Object.values(TP).map(p => [p[0], p[1], 18])];
    for (let s = 34; s < tot - 20; s += 58){
      if (s / tot > prog) break;
      let acc = 0, i = 0; while (i < L.length && acc + L[i] < s){ acc += L[i]; i++; } if (i >= L.length) break;
      const a = pts[i], b = pts[i + 1], t = (s - acc) / L[i]; if (L[i] < 24 || t * L[i] < 10 || (1 - t) * L[i] < 10) continue;
      const p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
      if (avoid.some(([x, y, r]) => Math.hypot(p[0] - x, p[1] - y) < r)) continue;
      const u = [(b[0] - a[0]) / L[i], (b[1] - a[1]) / L[i]], v = [-u[1], u[0]], h = 8;
      S(g, "polygon", { points: `${p[0] + u[0] * h},${p[1] + u[1] * h} ${p[0] - u[0] * h + v[0] * h * 0.75},${p[1] - u[1] * h + v[1] * h * 0.75} ${p[0] - u[0] * h - v[0] * h * 0.75},${p[1] - u[1] * h - v[1] * h * 0.75}`, fill: "key" });
    }
  }
  function slider(g, x, o = {}){
    const s = sxOf(x), gg = S(g, "g", { opacity: o.opacity });
    S(gg, "polyline", { points: `${s - 9},162 ${s},${YT0 + 1} ${s + 9},162`, fill: "none", stroke: o.ghost ? "aux" : "ink", "stroke-width": 2.4, "stroke-linejoin": "round", "stroke-dasharray": o.ghost ? "5 4" : null });
    S(gg, "rect", { x: s - 16, y: YR - 13, width: 32, height: 26, rx: 4, fill: o.ghost ? "none" : "obj", stroke: o.ghost ? "aux" : "ink", "stroke-width": 2.4, "stroke-dasharray": o.ghost ? "5 4" : null });
    return s;
  }
  function dial(g, I){
    S(g, "rect", { x: 627, y: 66, width: 302, height: 224, rx: 12, fill: "soft" });
    T(g, 643, 96, "电流表", { size: 18, fill: "aux", halo: false });
    const ang = v => (210 + 120 * v / IMAX) * Math.PI / 180, P = (v, r) => [CX + r * Math.cos(ang(v)), CY + r * Math.sin(ang(v))];
    S(g, "path", { d: `M${P(0, CR)[0]} ${P(0, CR)[1]} A${CR} ${CR} 0 0 1 ${P(IMAX, CR)[0]} ${P(IMAX, CR)[1]}`, fill: "none", stroke: "ink", "stroke-width": 2 });
    for (let i = 0; i <= 30; i++){ const v = i * 0.02, big = i % 10 === 0, mid = i % 5 === 0, a = P(v, CR), b = P(v, CR - (big ? 16 : mid ? 11 : 7));
      S(g, "line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: "ink", "stroke-width": big ? 2.2 : 1.3 });
      if (big){ const q = P(v, CR + 18); T(g, q[0], q[1] + 6, num(v), { size: 17, anchor: "middle", halo: false }); } }
    T(g, CX, CY + 36, "A", { size: 22, anchor: "middle", weight: 600, halo: false });
    const e = P(clamp(I, 0, IMAX), CR - 8);
    S(g, "line", { x1: CX, y1: CY, x2: e[0], y2: e[1], stroke: "key", "stroke-width": 3, "stroke-linecap": "round" });
    S(g, "circle", { cx: CX, cy: CY, r: 6, fill: "ink" });
  }
  function lamp(g, b, on){
    if (on > 0 && b > 0.004){ const r = 20 + 34 * Math.sqrt(b), o = on * (0.18 + 0.5 * Math.sqrt(b));
      S(g, "circle", { cx: LX, cy: YW, r, fill: "keyS", opacity: o });
      for (let i = 0; i < 8; i++){ const a = i * Math.PI / 4 + Math.PI / 8, r0 = 22, r1 = 22 + 20 * Math.sqrt(b);
        S(g, "line", { x1: LX + r0 * Math.cos(a), y1: YW + r0 * Math.sin(a), x2: LX + r1 * Math.cos(a), y2: YW + r1 * Math.sin(a), stroke: "key", "stroke-width": 2.2, "stroke-linecap": "round", opacity: on * Math.min(1, 0.3 + Math.sqrt(b)) }); } }
    S(g, "circle", { cx: LX, cy: YW, r: 16, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
    const d = 11.3; S(g, "line", { x1: LX - d, y1: YW - d, x2: LX + d, y2: YW + d, stroke: "ink", "stroke-width": 2.2 }); S(g, "line", { x1: LX - d, y1: YW + d, x2: LX + d, y2: YW - d, stroke: "ink", "stroke-width": 2.2 });
  }
  const pct = x => Math.round(x * 100) + "%";
  const trend = (a, b, up, dn, eq) => Math.abs(a - b) < 1e-9 ? eq : b > a ? up : dn;

  return {
    id: "phys-elec-rheostat", subject: "物理", module: "欧姆定律", title: "滑动变阻器",
    desc: "画出滑动变阻器的结构和四种接线方式（左下+上、右下+上、两个上、两个下），高亮电流流过的电阻丝，移动滑片时按欧姆定律算出接入电阻、电流表示数和灯泡亮度的变化。",
    kps: ["滑动变阻器的构造和原理", "滑动变阻器的接法（一上一下）", "滑片移动引起的电阻、电流变化", "滑动变阻器在电路中的作用"],
    params: [
      { key: "wiring", label: "接线方式", values: ["AD", "BC", "CD", "AB"], names: ["左下 + 上（A、D）", "右下 + 上（B、C）", "两个上（C、D）", "两个下（A、B）"] },
      { key: "pos", label: "滑片位置（离左端）", min: 0, max: 100, step: 5, unit: "%" },
      { key: "Rmax", label: "最大阻值", min: 10, max: 50, step: 10, unit: "Ω" },
      { key: "U", label: "电源电压", min: 1.5, max: 6, step: 1.5, unit: "V" } ],
    presets: [
      { name: "一上一下（A、D），滑片右移", p: { wiring: "AD", pos: 80, Rmax: 20, U: 6 } },
      { name: "一上一下（B、C），滑片左移", p: { wiring: "BC", pos: 30, Rmax: 20, U: 4.5 } },
      { name: "接两个上：相当于导线", p: { wiring: "CD", pos: 60, Rmax: 20, U: 3 } },
      { name: "接两个下：相当于定值电阻", p: { wiring: "AB", pos: 50, Rmax: 20, U: 6 } },
      { name: "滑片移到阻值为零处", p: { wiring: "AD", pos: 0, Rmax: 50, U: 6 } } ],
    stepNames: ["认识结构", "接入电路", "电流路径", "移动滑片", "电流与亮度", "接法小结"],
    caption(P, s){
      const d = build(P), [a, b] = WIRE[P.wiring], R0 = num(d.s0.R), R1 = num(d.s1.R), I0 = num(d.s0.I), I1 = num(d.s1.I), dir = d.right ? "右" : "左";
      switch (s){
        case 0: return `滑动变阻器由绕在瓷管上的电阻丝、金属杆、滑片 <i>P</i> 和 <i>A</i>、<i>B</i>、<i>C</i>、<i>D</i> 四个接线柱组成。铭牌上的 ${num(P.Rmax)} Ω 是它的最大阻值。`;
        case 1: return `把接线柱 <i>${a}</i>、<i>${b}</i> 接入电路，与灯泡（${RL} Ω）、电流表串联在 ${num(P.U)} V 的电源上。`;
        case 2: return P.wiring === "AD" ? `电流从 <i>A</i> 流进，经过滑片<b>左边</b>的电阻丝，再经滑片、金属杆从 <i>D</i> 流出。接入的电阻 <i>R</i><sub>P</sub> = ${R0} Ω。`
          : P.wiring === "BC" ? `电流从 <i>C</i> 流进，经金属杆、滑片，再经过滑片<b>右边</b>的电阻丝从 <i>B</i> 流出。接入的电阻 <i>R</i><sub>P</sub> = ${R0} Ω。`
          : P.wiring === "CD" ? `电流从 <i>C</i> 流进，只经过金属杆就从 <i>D</i> 流出，<b>电阻丝没有接入电路</b>，接入的电阻为 0。`
          : `电流从 <i>A</i> 流进，经过<b>整根电阻丝</b>从 <i>B</i> 流出，接入的电阻是最大值 ${num(P.Rmax)} Ω。`;
        case 3: return d.oneUp ? `滑片从 ${pct(d.x0)} 处向${dir}移到 ${pct(d.x1)} 处，接入电路的电阻丝变${trend(d.s0.R, d.s1.R, "长", "短", "")}，电阻由 ${R0} Ω 变为 <b>${R1} Ω</b>。`
          : `滑片向${dir}移到 ${pct(d.x1)} 处，但接入电路的始终是${P.wiring === "CD" ? "金属杆" : "整根电阻丝"}，电阻<b>始终是 ${R1} Ω，不变</b>。`;
        case 4: return d.oneUp ? `总电阻变${trend(d.s0.R, d.s1.R, "大", "小", "")}，电流 <i>I</i> = <i>U</i>/(<i>R</i><sub>L</sub> + <i>R</i><sub>P</sub>) 由 ${I0} A 变为 <b>${I1} A</b>，灯泡变${trend(d.s0.I, d.s1.I, "亮", "暗", "")}。`
          : `电阻不变，电流始终是 <i>I</i> = <i>U</i>/(<i>R</i><sub>L</sub> + <i>R</i><sub>P</sub>) = <b>${I1} A</b>，灯泡亮度不变，滑片起不到调节作用。`;
        default: return d.oneUp ? `结论：滑动变阻器靠改变<b>接入电路的电阻丝的长度</b>来改变电阻；接线要“<b>一上一下</b>”。`
          : P.wiring === "CD" ? `结论：接两个上接线柱，相当于接入<b>一根导线</b>（电阻为 0）。要变阻，接线须“一上一下”。`
          : `结论：接两个下接线柱，相当于接入<b>定值电阻</b>（${num(P.Rmax)} Ω）。要变阻，接线须“一上一下”。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), [ta, tb] = WIRE[P.wiring];
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const x = lerp(d.x0, d.x1, ease(a3)), cur = d.st(x), sx = sxOf(x);
      T(g, 24, 38, "滑动变阻器", { size: 27, fill: "main", weight: 600, halo: false });

      // ---- 外电路（第 2 步） ----
      if (a1 > 0){
        const gw = S(g, "g", { opacity: easeOut(a1) }), pa = TP[ta], pb = TP[tb];
        S(gw, "polyline", { points: `${BX - 7},${YW} ${WL},${YW} ${WL},${pa[1]} ${pa[0]},${pa[1]}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
        S(gw, "polyline", { points: `${pb[0]},${pb[1]} ${WR},${pb[1]} ${WR},${YW} ${BX + 7},${YW}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
        S(gw, "rect", { x: BX - 6, y: YW - 20, width: 12, height: 40, fill: "bg" });
        S(gw, "line", { x1: BX - 7, y1: YW - 20, x2: BX - 7, y2: YW + 20, stroke: "ink", "stroke-width": 2.6 });
        S(gw, "line", { x1: BX + 7, y1: YW - 10, x2: BX + 7, y2: YW + 10, stroke: "ink", "stroke-width": 5 });
        T(gw, BX, YW + 46, num(P.U) + " V", { size: 18, anchor: "middle" });
        lamp(gw, cur.b, 1);
        T(gw, LX, YW + 46, "`R`_{L} = " + RL + " Ω", { size: 18, anchor: "middle" });
        S(gw, "circle", { cx: AX, cy: YW, r: 17, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
        T(gw, AX, YW + 7, "A", { size: 19, anchor: "middle", weight: 600, halo: false });
        dial(gw, cur.I);
        T(gw, 643, 330, "电流 `I` = " + num(cur.I) + " A", { size: 23, fill: "main", weight: 600 });
      }

      // ---- 变阻器本体（第 1 步） ----
      const gr = S(g, "g", { opacity: easeOut(a0) });
      S(gr, "rect", { x: 108, y: YT1 + 11, width: 404, height: 14, rx: 3, fill: "soft", stroke: "ink", "stroke-width": 2 });
      [[112, XL], [XR, 508]].forEach(([x0, x1]) => S(gr, "rect", { x: x0, y: YT0 - 14, width: x1 - x0, height: YT1 - YT0 + 25, rx: 3, fill: "soft", stroke: "ink", "stroke-width": 2 }));
      [118, 502].forEach(x0 => S(gr, "line", { x1: x0, y1: YR, x2: x0, y2: YT0 - 14, stroke: "ink", "stroke-width": 3 }));
      S(gr, "rect", { x: XL, y: YT0, width: LP, height: YT1 - YT0, rx: 6, fill: "soft", stroke: "ink", "stroke-width": 2 });
      // 电阻丝：接入的部分高亮
      const hi = a2 > 0 ? (P.wiring === "AD" ? [XL, sx] : P.wiring === "BC" ? [sx, XR] : P.wiring === "AB" ? [XL, XR] : null) : null;
      for (let xx = XL + 3; xx < XR - 3; xx += 6){ const on = hi && xx + 2 >= hi[0] && xx + 2 <= hi[1];
        S(gr, "line", { x1: xx, y1: YT0 + 2, x2: xx + 4, y2: YT1 - 2, stroke: on ? "key" : "aux", "stroke-width": on ? 2.4 : 1.6, opacity: on ? Math.min(1, a2 * 1.6) : 1 }); }
      if (hi && hi[1] - hi[0] > 1) S(gr, "rect", { x: hi[0], y: YT0, width: hi[1] - hi[0], height: YT1 - YT0, fill: "none", stroke: "key", "stroke-width": 3, opacity: a2 });
      S(gr, "line", { x1: XA, y1: YC, x2: XL, y2: YC, stroke: "ink", "stroke-width": 2.4 });
      S(gr, "line", { x1: XR, y1: YC, x2: XB, y2: YC, stroke: "ink", "stroke-width": 2.4 });
      S(gr, "line", { x1: XA, y1: YR, x2: XB, y2: YR, stroke: "ink", "stroke-width": 7, "stroke-linecap": "round" });
      // 金属杆上流过电流的部分
      const rodHi = a2 > 0 ? (P.wiring === "AD" ? [sx, XB] : P.wiring === "BC" ? [XA, sx] : P.wiring === "CD" ? [XA, XB] : null) : null;
      if (rodHi && rodHi[1] - rodHi[0] > 1) S(gr, "line", { x1: rodHi[0], y1: YR, x2: rodHi[1], y2: YR, stroke: "key", "stroke-width": 3, opacity: a2 });
      if (a3 > 0 && Math.abs(sxOf(d.x0) - sx) > 2) slider(gr, d.x0, { ghost: true, opacity: Math.min(1, a3 * 3) });
      slider(gr, x);
      T(gr, sx, YR - 24, s === 0 ? "滑片 `P`" : "`P`", { size: 19, anchor: "middle", weight: 600 });
      Object.entries(TP).forEach(([n, p]) => { const used = a1 > 0 && (n === ta || n === tb);
        S(gr, "circle", { cx: p[0], cy: p[1], r: 6.5, fill: used ? "ink" : "bg", stroke: "ink", "stroke-width": 2.4 });
        T(gr, p[0], p[1] - 14, "`" + n + "`", { size: 19, anchor: "middle", weight: 600, fill: used ? "key" : "ink" }); });
      // 结构名称（第 1、2 步）
      const lab = 1 - sub(a2, 0, 0.4);
      if (lab > 0){
        const rx = d.x0 < 0.5 ? XR - 70 : XL + 70;
        T(gr, rx, YR + 34, "金属杆", { size: 17, anchor: "middle", fill: "aux", opacity: lab });
        T(gr, (XL + XR) / 2, YT1 + 52, "电阻丝（绕在瓷管上）", { size: 17, anchor: "middle", fill: "aux", opacity: lab });
      }
      T(gr, (XL + XR) / 2, YT1 + 80, "铭牌：" + num(P.Rmax) + " Ω  2 A", { size: 17, anchor: "middle", fill: "aux" });

      // ---- 电流方向（第 3 步） ----
      if (a2 > 0){
        const gf = S(g, "g", {});
        flowArrows(gf, path(P, x), s === 2 ? ease(a2) : 1);
        T(g, 643, 366, "接入电阻 `R`_{P} = " + num(cur.R) + " Ω", { size: 21, fill: "key", weight: 600, opacity: sub(a2, 0.3, 1) });
      }
      if (s === 3) pulse(g, [sx, YR], sub(a3, 0.7, 1), "key", 16);

      // ---- 前后对比（第 5 步） ----
      if (a4 > 0){
        const gc = S(g, "g", { opacity: easeOut(a4) }), y0 = 392;
        S(gc, "rect", { x: 627, y: y0, width: 302, height: 150, rx: 10, fill: "soft" });
        S(gc, "rect", { x: 627, y: y0, width: 6, height: 150, fill: "key" });
        T(gc, 645, y0 + 32, "滑片向" + (d.right ? "右" : "左") + "移动后", { size: 20, fill: "aux", halo: false });
        T(gc, 645, y0 + 68, "`R`_{P}：" + num(d.s0.R) + " Ω → " + num(d.s1.R) + " Ω", { size: 21, halo: false });
        T(gc, 645, y0 + 102, "`I`：" + num(d.s0.I) + " A → " + num(d.s1.I) + " A", { size: 21, halo: false });
        T(gc, 645, y0 + 136, "灯泡：" + trend(d.s0.I, d.s1.I, "变亮", "变暗", "亮度不变"), { size: 21, fill: "key", weight: 600, halo: false });
      }
      // ---- 结论（第 6 步） ----
      if (a5 > 0){
        const txt = d.oneUp ? "接线“一上一下”，移动滑片就能改变电阻" : P.wiring === "CD" ? "接两个上接线柱：相当于一根导线" : "接两个下接线柱：相当于定值电阻";
        T(g, 315, 562, txt, { size: 23, anchor: "middle", fill: "ok", weight: 600, opacity: easeOut(a5) });
      }
    }
  };
})());
