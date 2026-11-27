/* 浮力的应用：轮船、潜水艇、密度计、热气球 —— 都是利用物体的浮沉条件 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, pulse } = JY;
  const PX = 636;                                       // 右栏左边
  const NAMES = { ship: "轮船", sub: "潜水艇", hydro: "密度计", balloon: "热气球" };
  // 每一步对应浮沉条件里的哪一行：0 上浮（F浮 > G），1 漂浮/悬浮（F浮 = G），2 下沉（F浮 < G）
  const STATE = { ship: [2, 1, 1, 1, 1], sub: [1, 1, 2, 0, null], hydro: [1, 1, 1, 1, 1], balloon: [2, 2, 0, 2, null] };
  const sci = (x, d = 2) => { const e = Math.floor(Math.log10(Math.abs(x))); return num(x / 10 ** e, d) + "×10^{" + e + "}"; };
  const sciH = (x, d = 2) => { const e = Math.floor(Math.log10(Math.abs(x))); return num(x / 10 ** e, d) + "×10<sup>" + e + "</sup>"; };

  /* ---------- 轮船（用 0.79 kg 钢做的小船演示，每厘米 12 px） ---------- */
  const SH = { U: 12, m: 0.79, rhoS: 7.9, L: 20, B: 10, Hh: 8, cargo: 0.5, sea: 1.03, YS: 262, TL: 60, TR: 580, TT: 190, TB: 470, X: 320, FS: 9 };
  function shipCalc(){
    const V = SH.m * 1000 / SH.rhoS, edge = Math.cbrt(V);                     // 钢块体积 cm³、棱长
    const G1 = SH.m * 10, Fb0 = V / 100, G2 = (SH.m + SH.cargo) * 10;          // N
    const A = SH.L * SH.B, d1 = G1 * 100 / A, d2 = G2 * 100 / A, d3 = G2 * 100 / (A * SH.sea);   // 吃水 cm
    return { V, edge, G1, Fb0, G2, A, d1, d2, d3, Vp1: G1 * 100, Vp2: G2 * 100, Vp3: G2 * 100 / SH.sea, Vmax: A * SH.Hh };
  }
  /* ---------- 潜水艇 ---------- */
  const SB = { V: 2000, Vhull: 1900, rho: 1.03, G0: 1.75e7, tank: 500, YS: 190, X: 320, LEN: 360, D: 64, KF: 52 / 1e7 };
  function segFrac(t){ const a = Math.acos(1 - 2 * t); return (a - Math.sin(a) * Math.cos(a)) / Math.PI; }   // 圆截面浸入深度占直径 t 时，浸入面积的比例
  function subCalc(){
    const Fb = SB.rho * 1000 * 10 * SB.V, Gfull = SB.G0 + SB.rho * 1000 * 10 * SB.tank;
    const Vp0 = SB.G0 / (SB.rho * 1000 * 10), frac = Vp0 / SB.Vhull;            // 漂浮时露出指挥台，艇身浸入比例
    let lo = 0, hi = 1; for (let i = 0; i < 40; i++){ const m = (lo + hi) / 2; segFrac(m) < frac ? lo = m : hi = m; }
    const G3 = SB.G0 + 0.3 * SB.rho * 1000 * 10 * SB.tank;
    return { Fb, Gfull, Vp0, depth: lo, G3 };
  }
  /* ---------- 密度计（每厘米 11 px） ---------- */
  const HY = { U: 11, m: 16, V0: 11, A: 0.5, Ls: 20, hb: 3.5, rb: 1, rs: 0.4, YL: 262, JT: 222, JB: 560, JX: [150, 320, 490], JW: 110, rho: [0.8, 1.0, 1.2], liq: ["酒精", "水", "盐水"], KF: 70 / 0.16 };
  const hyX = r => (HY.m / r - HY.V0) / HY.A;               // 浸入液体中的细管长度 cm
  /* ---------- 热气球 ---------- */
  const BA = { V: 2000, rhoA: 1.29, ms: 450, rhoIn: [1.29, 1.29, 1.0, 1.1, 1.1], X: 300, R: 105, KF: 120 / 30300, GROUND: 558 };
  const baG = r => BA.ms * 10 + r * 10 * BA.V;
  const BA_Fb = BA.rhoA * 10 * BA.V;
  const DOTS = (() => { const out = []; let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    while (out.length < 46){ const x = (rnd() * 2 - 1) * 88, y = (rnd() * 2 - 1) * 88; if (x * x + y * y < 88 * 88) out.push([x, y]); } return out; })();

  /* ---------- 公共画法 ---------- */
  function forces(g, p, list, op){
    // list: [{ F, up, color, label, dx }]，长度 = F × 比例（各模块自己给好像素长度 len）
    list.forEach(f => { if (f.len < 0.5) return; const x = p[0] + (f.dx || 0), y2 = p[1] + (f.up ? -f.len : f.len);
      arrow(g, x, p[1], x, y2, f.color, 3.6, { opacity: op, head: Math.min(13, Math.max(6, f.len * 0.6)) });
      if (f.label) T(g, x + (f.lx || 12), f.mid ? (p[1] + y2) / 2 + 7 : f.up ? y2 + 8 : y2 + 4, f.label, { size: 19, fill: f.color, weight: 600, anchor: f.anchor || "start", opacity: op }); });
    S(g, "circle", { cx: p[0], cy: p[1], r: 4.5, fill: "ink", opacity: op });
  }
  function condPanel(g, row, op){
    const gg = S(g, "g", { opacity: op }), y0 = 66, rh = 36;
    S(gg, "rect", { x: PX - 8, y: y0, width: 312, height: rh * 3 + 14, rx: 10, fill: "soft" });
    if (row != null) S(gg, "rect", { x: PX - 2, y: y0 + 7 + row * rh, width: 300, height: rh, rx: 7, fill: "keyS" });
    const rows = [["`F`_{浮} > `G`", "上浮"], ["`F`_{浮} = `G`", "漂浮或悬浮"], ["`F`_{浮} < `G`", "下沉"]];
    rows.forEach((r, i) => { const y = y0 + 7 + i * rh + 25, on = row === i;
      T(gg, PX + 10, y, r[0], { size: 20, halo: false, fill: on ? "key" : "ink", weight: on ? 600 : 400 });
      T(gg, PX + 140, y, r[1], { size: 20, halo: false, fill: on ? "key" : "ink", weight: on ? 600 : 400 }); });
  }
  // 右栏说明：每步一组，后一步出现时前一步淡出
  function info(g, s, k, sets){
    sets.forEach((lines, i) => { if (!lines) return; const a = vis(s, k, i), out = i + 1 < sets.length ? vis(s, k, i + 1) : 0, op = sub(a, 0.3, 0.8) * (1 - clamp(out * 3, 0, 1));
      if (op <= 0) return; lines.forEach((t, j) => T(g, PX, 236 + j * 34, t, { size: 19, halo: false, opacity: op, fill: j === lines.length - 1 && lines.length > 1 ? "main" : "ink", weight: j === lines.length - 1 && lines.length > 1 ? 600 : 400 })); });
  }
  function conclusion(g, a, lines){
    if (a <= 0) return; const gg = S(g, "g", { opacity: easeOut(a) });
    S(gg, "rect", { x: PX - 8, y: 420, width: 312, height: 164, rx: 10, fill: "okS" });
    lines.forEach((t, i) => T(gg, PX + 6, 454 + i * 36, t, { size: 19, halo: false, fill: i === 0 ? "ok" : "ink", weight: i === 0 ? 600 : 400 }));
  }
  function tintBelow(g, yS, x0, x1, y1){ const id = JY.uid("clipW"), cp = S(S(g, "defs", {}), "clipPath", { id }); S(cp, "rect", { x: x0, y: yS, width: x1 - x0, height: y1 - yS }); return `url(#${id})`; }

  /* ================= 轮船 ================= */
  function drawShip(g, P, s, k){
    const c = shipCalc(), U = SH.U, X = SH.X, hw = SH.L * U, hh = SH.Hh * U, edge = c.edge * U;
    // 水槽
    const water = s >= 3 ? lerp(0, 1, sub(vis(s, k, 3), 0, 0.3)) : 0;
    S(g, "rect", { x: SH.TL, y: SH.YS, width: SH.TR - SH.TL, height: SH.TB - SH.YS, fill: "liquid" });
    T(g, SH.TR - 12, SH.TB - 14, water > 0.5 ? "海水 1.03×10^{3} kg/m^{3}" : "河水 1.0×10^{3} kg/m^{3}", { size: 18, fill: "main", halo: false, anchor: "end" });
    const clip = tintBelow(g, SH.YS, SH.TL, SH.TR, SH.TB);
    // 第 1 步：实心钢块下沉
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1);
    const blockOp = 1 - sub(a1, 0, 0.35);
    if (blockOp > 0){
      const yBot = lerp(SH.YS - 90, SH.TB - 2, ease(sub(a0, 0, 0.6))), sc = 1 - 0.4 * sub(a1, 0, 0.35);
      const gb = S(g, "g", { opacity: blockOp });
      const bx = X - edge * sc / 2, by = yBot - edge * sc;
      S(gb, "rect", { x: bx, y: by, width: edge * sc, height: edge * sc, rx: 2, fill: "obj", stroke: "ink", "stroke-width": 2.4 });
      S(gb, "rect", { x: bx, y: by, width: edge * sc, height: edge * sc, rx: 2, fill: "liquid", opacity: 0.45, "clip-path": clip });
      const af = sub(a0, 0.65, 1) * (1 - sub(a1, 0, 0.2));
      if (af > 0){ const p = [X, yBot - edge / 2];
        forces(g, p, [{ len: c.G1 * SH.FS, up: false, color: "key", label: "`G` = " + num(c.G1) + " N", lx: 14 },
          { len: c.Fb0 * SH.FS, up: true, color: "main", dx: -12, label: "`F`_{浮} = " + num(c.Fb0) + " N", lx: -8, anchor: "end" },
          { len: (c.G1 - c.Fb0) * SH.FS, up: true, color: "ok", dx: 12, label: "`F`_{支}", lx: 8 }], af); }
    }
    // 第 2 步起：空心小船
    if (a1 > 0){
      const a2 = vis(s, k, 2), a3 = vis(s, k, 3);
      let d = c.d1;
      const appear = sub(a1, 0.3, 0.85);
      if (s === 1) d = appear < 1 ? lerp(-3, c.d1, ease(appear)) + (appear > 0.6 ? 0 : 0) : c.d1;
      if (a2 > 0) d = lerp(c.d1, c.d2, ease(sub(a2, 0.35, 0.8)));
      if (a3 > 0) d = lerp(c.d2, c.d3, ease(sub(a3, 0.3, 0.8)));
      const bot = SH.YS + d * U, top = bot - hh, x0 = X - hw / 2, x1 = X + hw / 2, r = 14, w = 6;
      const gs = S(g, "g", { opacity: sub(a1, 0.3, 0.5) });
      const hull = (inset, close) => `M${x0 + inset} ${top} L${x0 + inset} ${bot - r - inset} Q${x0 + inset} ${bot - inset} ${x0 + r + inset} ${bot - inset} L${x1 - r - inset} ${bot - inset} Q${x1 - inset} ${bot - inset} ${x1 - inset} ${bot - r - inset} L${x1 - inset} ${top}` + (close ? " Z" : "");
      S(gs, "path", { d: hull(0, true), fill: "obj", stroke: "ink", "stroke-width": 2.4 });
      S(gs, "path", { d: hull(w, true), fill: "bg", stroke: "ink", "stroke-width": 1.6 });
      // 货物
      if (a2 > 0){ const drop = 1 - ease(sub(a2, 0, 0.35)), cw = 34, ch = 26;
        [-40, 6].forEach(o => S(gs, "rect", { x: X + o, y: bot - w - ch - drop * 120, width: cw, height: ch, rx: 2, fill: "altS", stroke: "alt", "stroke-width": 2, opacity: sub(a2, 0, 0.15) })); }
      S(gs, "path", { d: hull(0, true), fill: "liquid", opacity: 0.45, "clip-path": clip });
      S(gs, "line", { x1: x0 - 3, y1: top, x2: x1 + 3, y2: top, stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" });
      // 受力
      const af = s === 1 ? sub(a1, 0.85, 1) : 1;
      if (af > 0){ const G = s === 1 ? c.G1 : lerp(c.G1, c.G2, ease(sub(a2, 0.35, 0.8)));
        forces(g, [X, bot - hh / 2], [{ len: G * SH.FS, up: false, color: "key", label: "`G`", lx: 12 },
          { len: G * SH.FS, up: true, color: "main", label: "`F`_{浮}", lx: 12 }], af); }
      // 第 4 步：放大镜看吃水线
      if (a3 > 0){
        const op = sub(a3, 0, 0.3), C = [490, 116], R = 60, Z = 10, gi = S(g, "g", { opacity: op });
        const id = JY.uid("clipI"), cp = S(S(g, "defs", {}), "clipPath", { id }); S(cp, "circle", { cx: C[0], cy: C[1], r: R });
        S(gi, "line", { x1: x1, y1: SH.YS, x2: C[0] - R * 0.7, y2: C[1] + R * 0.7, stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 5" });
        S(gi, "circle", { cx: x1, cy: SH.YS, r: 9, fill: "none", stroke: "aux", "stroke-width": 1.6 });
        const inner = S(gi, "g", { "clip-path": `url(#${id})` });
        S(inner, "rect", { x: C[0] - R, y: C[1] - R, width: 2 * R, height: 2 * R, fill: "bg" });
        const hx = C[0] - 6, yR = C[1] - 10, yS = yR + (c.d2 - c.d3) * U * Z, yW = lerp(yR, yS, ease(sub(a3, 0.3, 0.8)));
        S(inner, "rect", { x: C[0] - R, y: C[1] - R, width: hx - C[0] + R, height: 2 * R, fill: "obj" });
        S(inner, "rect", { x: hx, y: yW, width: R * 2, height: R * 2, fill: "liquid" });
        S(inner, "rect", { x: C[0] - R, y: yW, width: hx - C[0] + R, height: R * 2, fill: "liquid", opacity: 0.45 });
        S(inner, "line", { x1: hx, y1: C[1] - R, x2: hx, y2: C[1] + R, stroke: "ink", "stroke-width": 3 });
        S(inner, "line", { x1: hx - 30, y1: yR, x2: hx, y2: yR, stroke: "key", "stroke-width": 2.4 });
        S(inner, "line", { x1: hx - 30, y1: yS, x2: hx, y2: yS, stroke: "ok", "stroke-width": 2.4 });
        S(inner, "line", { x1: hx, y1: yW, x2: C[0] + R, y2: yW, stroke: "main", "stroke-width": 2 });
        S(gi, "circle", { cx: C[0], cy: C[1], r: R, fill: "none", stroke: "ink", "stroke-width": 2.4 });
        T(gi, hx - 34, yR + 6, "河水中", { size: 16, anchor: "end", fill: "key", weight: 600 });
        T(gi, hx - 34, yS + 6, "海水中", { size: 16, anchor: "end", fill: "ok", weight: 600 });
        T(gi, C[0] + 12, C[1] + R + 22, "放大 " + Z + " 倍", { size: 16, fill: "aux", anchor: "middle" });
      }
    }
    S(g, "path", { d: `M${SH.TL} ${SH.TT} L${SH.TL} ${SH.TB} L${SH.TR} ${SH.TB} L${SH.TR} ${SH.TT}`, fill: "none", stroke: "ink", "stroke-width": 3.4, "stroke-linejoin": "round" });
    S(g, "line", { x1: SH.TL, y1: SH.YS, x2: SH.TR, y2: SH.YS, stroke: "main", "stroke-width": 2 });
    info(g, s, k, [
      ["钢的密度 7.9×10^{3} kg/m^{3}，比水大", "钢块 0.79 kg：`G` = " + num(c.G1) + " N", "`F`_{浮} = " + num(c.Fb0) + " N < `G`，下沉"],
      ["同样的钢做成空心的船", "最多可排开 " + num(c.Vmax) + " cm^{3}，`F`_{浮}可达 " + num(c.Vmax / 100) + " N", "漂浮：`F`_{浮} = `G` = " + num(c.G1) + " N"],
      ["装 " + num(SH.cargo) + " kg 货物：`G` = " + num(c.G2) + " N", "`V`_{排} = " + num(c.Vp2) + " cm^{3}，吃水加深", "排水量：满载时排开水的质量"],
      ["`F`_{浮} = `G` = " + num(c.G2) + " N，不变", "海水密度大，`V`_{排} = " + num(c.Vp3, 0) + " cm^{3}", "`V`_{排}变小，船身上浮，吃水变浅"] ]);
    conclusion(g, vis(s, k, 4), ["轮船：采用“空心”的办法", "增大可以利用的浮力", "漂浮：`F`_{浮} = `G`_{船} + `G`_{货}", "排水量 `m`_{排}：满载时排开水的质量"]);
  }

  /* ================= 潜水艇 ================= */
  function drawSub(g, P, s, k){
    const c = subCalc(), D = SB.D, L = SB.LEN, X = SB.X, tankW = 76;
    const a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3);
    // 水舱里水的比例、艇身中心位置
    let f = 0, yc;
    const yFloat = SB.YS + c.depth * D - D / 2, yDeep = 440, yUp = 330;
    if (s < 2) yc = yFloat;
    else if (s === 2){ f = ease(sub(k, 0, 0.45)); yc = lerp(yFloat, yDeep, ease(sub(k, 0.4, 0.9))); }
    else if (s === 3){ f = lerp(1, 0.3, ease(sub(k, 0, 0.45))); yc = lerp(yDeep, yUp, ease(sub(k, 0.4, 0.9))); }
    else { f = 0.3; yc = yUp; }
    const G = SB.G0 + f * SB.rho * 1000 * 10 * SB.tank;
    // 海水
    S(g, "rect", { x: 30, y: SB.YS, width: 580, height: 580 - SB.YS, fill: "liquid" });
    T(g, 44, 566, "海水 1.03×10^{3} kg/m^{3}", { size: 18, fill: "main", halo: false });
    const clip = tintBelow(g, SB.YS, 30, 610, 580);
    // 艇身
    const x0 = X - L / 2, top = yc - D / 2, tw = 60, tx = X - 90;
    const body = gg => { S(gg, "rect", { x: tx, y: top - 34, width: tw, height: 40, rx: 6, fill: "obj", stroke: "ink", "stroke-width": 2.4 });
      S(gg, "rect", { x: x0, y: top, width: L, height: D, rx: D / 2, fill: "obj", stroke: "ink", "stroke-width": 2.6 }); };
    body(g);
    // 水舱
    const tanks = [x0 + 30, x0 + L - 30 - tankW], th = D - 16, ty = top + 8, tankA = vis(s, k, 1);
    tanks.forEach(tx0 => {
      S(g, "rect", { x: tx0, y: ty, width: tankW, height: th, rx: 4, fill: "soft", stroke: tankA > 0 ? "main" : "ink", "stroke-width": tankA > 0 ? 2.4 : 1.4 });
      if (f > 0.005) S(g, "rect", { x: tx0 + 1.5, y: ty + th * (1 - f), width: tankW - 3, height: th * f - 1.5, fill: "main", opacity: 0.55 });
    });
    if (tankA > 0){ const op = sub(tankA, 0, 0.5);
      tanks.forEach(tx0 => T(g, tx0 + tankW / 2, top - 12, "水舱", { size: 18, anchor: "middle", fill: "main", weight: 600, opacity: op }));
      if (s === 1) tanks.forEach(tx0 => pulse(g, [tx0 + tankW / 2, ty + th / 2], tankA, "main", 20)); }
    S(g, "rect", { x: x0, y: top, width: L, height: D, rx: D / 2, fill: "liquid", opacity: 0.4, "clip-path": clip });
    S(g, "rect", { x: tx, y: top - 34, width: tw, height: 40, fill: "liquid", opacity: 0.4, "clip-path": clip });
    S(g, "line", { x1: 30, y1: SB.YS, x2: 610, y2: SB.YS, stroke: "main", "stroke-width": 2 });
    // 受力（每一步结束时的状态）
    let af = 0, Fb = c.Fb, Gs = G;
    if (s < 2){ af = s === 0 ? sub(k, 0.3, 0.8) : 1; Fb = SB.G0; Gs = SB.G0; }
    else af = sub(k, 0.9, 1) + (k >= 1 ? 1 : 0);
    if (s >= 4) af = 1;
    af = clamp(af, 0, 1);
    if (af > 0) forces(g, [X, yc], [{ len: Gs * SB.KF, up: false, color: "key", label: "`G` = " + sci(Gs) + " N", lx: 12 },
      { len: Fb * SB.KF, up: true, color: "main", label: "`F`_{浮} = " + sci(Fb) + " N", lx: 12 }], af);
    // 上浮/下潜方向
    if ((s === 2 || s === 3) && k > 0.4 && k < 0.95){ const up = s === 3; arrow(g, X + L / 2 + 30, yc + (up ? 24 : -24), X + L / 2 + 30, yc + (up ? -24 : 24), "aux", 3, { head: 11 }); }
    info(g, s, k, [
      ["水舱里没有水：`G` = " + sci(SB.G0) + " N", "漂浮在水面上：`F`_{浮} = `G`"],
      ["浸没后 `V`_{排} = `V` = " + SB.V + " m^{3}，不变", "`F`_{浮} = `ρ`_{海水}`gV` = " + sci(c.Fb) + " N", "浮力不变，只能改变自身重力"],
      ["向水舱充水：`G` = " + sci(c.Gfull) + " N", "`G` > `F`_{浮}，潜水艇下潜"],
      ["用压缩空气排出部分水", "`G` = " + sci(c.G3) + " N", "`G` < `F`_{浮}，潜水艇上浮"] ]);
    conclusion(g, vis(s, k, 4), ["潜水艇：改变自身的重力", "浸没时 `F`_{浮} 不变", "水舱充水：`G` 增大，下潜", "水舱排水：`G` 减小，上浮"]);
  }

  /* ================= 密度计 ================= */
  function hydrometer(g, cx, yL, r, op, showF){
    const U = HY.U, x = hyX(r), stemTop = yL - (HY.Ls - x) * U, stemBot = yL + x * U, bulbBot = stemBot + HY.hb * U;
    const sw = HY.rs * 2 * U, bw = HY.rb * 2 * U, gg = S(g, "g", { opacity: op });
    S(gg, "rect", { x: cx - sw / 2, y: stemTop, width: sw, height: stemBot - stemTop + 4, rx: 3, fill: "bg", stroke: "ink", "stroke-width": 1.8 });
    for (let i = 1; i < HY.Ls; i++) S(gg, "line", { x1: cx - sw / 2, y1: stemTop + i * U, x2: cx - sw / 2 + (i % 5 ? 3 : 6), y2: stemTop + i * U, stroke: "ink", "stroke-width": 1 });
    S(gg, "path", { d: `M${cx - sw / 2} ${stemBot} L${cx - bw / 2} ${stemBot + 8} L${cx - bw / 2} ${bulbBot - bw / 2} A${bw / 2} ${bw / 2} 0 0 0 ${cx + bw / 2} ${bulbBot - bw / 2} L${cx + bw / 2} ${stemBot + 8} L${cx + sw / 2} ${stemBot} Z`, fill: "bg", stroke: "ink", "stroke-width": 1.8 });
    for (let i = 0; i < 9; i++){ const px = cx + ((i % 3) - 1) * 6, py = bulbBot - 7 - Math.floor(i / 3) * 6; S(gg, "circle", { cx: px, cy: py, r: 2.8, fill: "aux" }); }
    return { stemTop, stemBot, bulbBot, bc: (stemBot + bulbBot) / 2 };
  }
  function drawHydro(g, P, s, k){
    const yL = HY.YL, items = [{ i: 1, step: 0 }, { i: 0, step: 2 }, { i: 2, step: 3 }];
    items.forEach(({ i, step }) => {
      const a = vis(s, k, step); if (a <= 0) return;
      const cx = HY.JX[i], r = HY.rho[i], op = sub(a, 0, 0.3), gj = S(g, "g", { opacity: op });
      S(gj, "rect", { x: cx - HY.JW / 2, y: yL, width: HY.JW, height: HY.JB - yL, fill: "liquid" });
      const clip = tintBelow(g, yL, cx - HY.JW / 2, cx + HY.JW / 2, HY.JB);
      // 放进去：从上方落下
      const dy = -(1 - easeOut(sub(a, 0.2, 0.75))) * 120;
      const gh = S(g, "g", { transform: `translate(0 ${dy})`, opacity: sub(a, 0.15, 0.3) });
      const h = hydrometer(gh, cx, yL, r, 1);
      const tint = S(gh, "g", { "clip-path": clip }); hydroTint(tint, cx, yL, r);
      S(gj, "line", { x1: cx - HY.JW / 2, y1: yL, x2: cx + HY.JW / 2, y2: yL, stroke: "main", "stroke-width": 2 });
      S(gj, "path", { d: `M${cx - HY.JW / 2} ${HY.JT} L${cx - HY.JW / 2} ${HY.JB} L${cx + HY.JW / 2} ${HY.JB} L${cx + HY.JW / 2} ${HY.JT}`, fill: "none", stroke: "ink", "stroke-width": 3, "stroke-linejoin": "round" });
      T(gj, cx, HY.JB + 24, HY.liq[i] + " " + r.toFixed(1), { size: 18, anchor: "middle", fill: "main", weight: 600 });
      // 浸入深度：液面处的刻度
      const af = sub(a, 0.75, 1);
      if (af > 0){
        S(g, "line", { x1: cx - 18, y1: yL, x2: cx + 18, y2: yL, stroke: "key", "stroke-width": 3, opacity: af });
        const L = 0.16 * HY.KF;
        forces(g, [cx, h.bc], [{ len: L, up: true, color: "main", dx: 18, label: "`F`_{浮}", lx: 6, mid: true }, { len: L, up: false, color: "key", dx: -18, label: "`G`", lx: -6, anchor: "end", mid: true }], af);
      }
    });
    // 第 2 步：构造说明
    const a1 = vis(s, k, 1), fade = 1 - sub(vis(s, k, 2), 0, 0.3);
    if (a1 > 0 && fade > 0){
      const h = { stemBot: yL + hyX(1) * HY.U }, bulb = h.stemBot + HY.hb * HY.U - 14, op = sub(a1, 0, 0.6) * fade;
      const gc = S(g, "g", { opacity: op });
      S(gc, "line", { x1: HY.JX[1] - 12, y1: bulb, x2: 196, y2: bulb, stroke: "aux", "stroke-width": 1.6 });
      T(gc, 190, bulb - 8, "玻璃泡里装铅粒", { size: 17, anchor: "end", fill: "ink" });
      T(gc, 190, bulb + 16, "重心低，能竖直漂浮", { size: 17, anchor: "end", fill: "ink" });
      const ys = yL - 70;
      S(gc, "line", { x1: HY.JX[1] - 6, y1: ys, x2: 196, y2: ys, stroke: "aux", "stroke-width": 1.6 });
      T(gc, 190, ys + 6, "细管上有刻度", { size: 17, anchor: "end", fill: "ink" });
    }
    // 结论：刻度放大图
    const a4 = vis(s, k, 4);
    if (a4 > 0){
      const gs = S(g, "g", { opacity: sub(a4, 0, 0.5) }), xs = PX + 30, U = 12, yTop = 222, x08 = hyX(0.8);
      S(gs, "rect", { x: xs - 8, y: yTop - 6, width: 16, height: (x08 - hyX(1.2)) * U + 12, rx: 4, fill: "bg", stroke: "ink", "stroke-width": 1.8 });
      [0.8, 0.9, 1.0, 1.1, 1.2].forEach(r => { const y = yTop + (x08 - hyX(r)) * U;
        S(gs, "line", { x1: xs - 8, y1: y, x2: xs + 10, y2: y, stroke: "key", "stroke-width": 2 });
        T(gs, xs + 18, y + 6, r.toFixed(1), { size: 17, fill: "key", weight: 600 }); });
      T(gs, xs + 70, yTop + 50, "上小下大", { size: 20, fill: "key", weight: 600, halo: false });
      T(gs, xs + 70, yTop + 90, "上疏下密", { size: 20, fill: "key", weight: 600, halo: false });
      T(gs, xs + 70, yTop + 124, "（单位 g/cm^{3}）", { size: 16, fill: "aux", halo: false });
    }
    info(g, s, k, [
      ["漂浮：`F`_{浮} = `G` = 0.16 N", "水中 `V`_{排} = " + num(HY.m / 1.0) + " cm^{3}"],
      ["`G` 不变，在哪种液体里都漂浮", "所以 `F`_{浮} = `G` 始终不变"],
      ["酒精：`ρ`_{液}小，`V`_{排} = " + num(HY.m / 0.8, 1) + " cm^{3}", "浸入得更深"],
      ["盐水：`ρ`_{液}大，`V`_{排} = " + num(HY.m / 1.2, 1) + " cm^{3}", "浸入得更浅"], null ]);
    conclusion(g, vis(s, k, 4), ["密度计：漂浮，`F`_{浮} = `G` 不变", "`ρ`_{液}越大，`V`_{排}越小，", "浸入越浅，读数越大", "液面对着的刻度就是 `ρ`_{液}"]);
  }
  function hydroTint(g, cx, yL, r){
    const U = HY.U, x = hyX(r), stemTop = yL - (HY.Ls - x) * U, stemBot = yL + x * U, bulbBot = stemBot + HY.hb * U, sw = HY.rs * 2 * U, bw = HY.rb * 2 * U;
    S(g, "rect", { x: cx - sw / 2, y: stemTop, width: sw, height: stemBot - stemTop + 4, fill: "liquid", opacity: 0.45 });
    S(g, "path", { d: `M${cx - sw / 2} ${stemBot} L${cx - bw / 2} ${stemBot + 8} L${cx - bw / 2} ${bulbBot - bw / 2} A${bw / 2} ${bw / 2} 0 0 0 ${cx + bw / 2} ${bulbBot - bw / 2} L${cx + bw / 2} ${stemBot + 8} L${cx + sw / 2} ${stemBot} Z`, fill: "liquid", opacity: 0.45 });
  }

  /* ================= 热气球 ================= */
  function drawBalloon(g, P, s, k){
    const X = BA.X, R = BA.R, cyG = BA.GROUND - 234, cyUp = cyG - 140, cyDown = cyUp + 60;
    const a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3);
    let cy = cyG, rho = 1.29, heat = 0;
    if (s === 1){ heat = sub(k, 0.2, 0.7) * 0.35; }
    if (s === 2){ heat = lerp(0.35, 1, sub(k, 0, 0.2)); rho = lerp(1.29, 1.0, ease(sub(k, 0.1, 0.5))); cy = lerp(cyG, cyUp, ease(sub(k, 0.45, 0.95))); }
    if (s === 3){ heat = 1 - sub(k, 0, 0.15); rho = lerp(1.0, 1.1, ease(sub(k, 0.1, 0.5))); cy = lerp(cyUp, cyDown, ease(sub(k, 0.45, 0.95))); }
    if (s >= 4){ rho = 1.1; cy = cyDown; }
    const G = baG(rho);
    // 地面
    S(g, "line", { x1: 40, y1: BA.GROUND, x2: 600, y2: BA.GROUND, stroke: "ink", "stroke-width": 2.4 });
    for (let i = 0; i < 28; i++) S(g, "line", { x1: 46 + i * 20, y1: BA.GROUND, x2: 38 + i * 20, y2: BA.GROUND + 9, stroke: "ink", "stroke-width": 1.2 });
    T(g, 44, 540, "空气 `ρ`_{空气} = 1.29 kg/m^{3}", { size: 18, fill: "aux", halo: false });
    // 球体
    const ox = 26, oy = cy + 150;
    const env = `M${X - ox} ${oy} C${X - 64} ${cy + 112} ${X - R} ${cy + 62} ${X - R} ${cy} A${R} ${R} 0 0 1 ${X + R} ${cy} C${X + R} ${cy + 62} ${X + 64} ${cy + 112} ${X + ox} ${oy}`;
    S(g, "path", { d: env, fill: "altS", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    S(g, "path", { d: `M${X} ${cy - R} C${X - 50} ${cy - 40} ${X - 40} ${cy + 90} ${X - 12} ${oy}`, fill: "none", stroke: "alt", "stroke-width": 1.4, opacity: 0.6 });
    S(g, "path", { d: `M${X} ${cy - R} C${X + 50} ${cy - 40} ${X + 40} ${cy + 90} ${X + 12} ${oy}`, fill: "none", stroke: "alt", "stroke-width": 1.4, opacity: 0.6 });
    // 球内空气的“粒子”：个数与密度成正比
    const n = Math.round(rho * 30), nCold = Math.round(1.29 * 30);
    DOTS.slice(0, nCold).forEach((p, i) => {
      let x = X + p[0], y = cy + p[1], op = 0.85;
      if (i >= n){                                   // 跑出去的
        const t = s === 2 ? ease(sub(k, 0.1, 0.5)) : s === 3 ? 1 - ease(sub(k, 0.1, 0.5)) : 1;
        if (s === 2 || s === 3){ x = lerp(x, X + (i % 2 ? 8 : -8), clamp(t * 1.6, 0, 1)); y = lerp(y, oy + 40 * t, clamp(t * 1.2, 0, 1)); op = 0.85 * (1 - t); }
        else op = 0;
      }
      if (op > 0.02) S(g, "circle", { cx: x, cy: y, r: 3.2, fill: "alt", opacity: op });
    });
    // 吊篮、绳、燃烧器
    const by = cy + 200;
    [[X - ox, X - 20], [X + ox, X + 20]].forEach(([a, b]) => S(g, "line", { x1: a, y1: oy, x2: b, y2: by, stroke: "ink", "stroke-width": 1.6 }));
    S(g, "rect", { x: X - 22, y: by, width: 44, height: 34, rx: 3, fill: "obj", stroke: "ink", "stroke-width": 2.2 });
    S(g, "rect", { x: X - 7, y: by - 22, width: 14, height: 12, fill: "ink" });
    if (heat > 0.01){ const fh = 16 + 34 * heat;
      S(g, "path", { d: `M${X - 8} ${by - 22} Q${X - 10} ${by - 22 - fh * 0.5} ${X} ${by - 22 - fh} Q${X + 10} ${by - 22 - fh * 0.5} ${X + 8} ${by - 22} Z`, fill: "key", opacity: 0.85 }); }
    if (a1 > 0){ const op = sub(a1, 0, 0.5);
      S(g, "line", { x1: X + 12, y1: by - 16, x2: X + 64, y2: by - 4, stroke: "aux", "stroke-width": 1.4, opacity: op });
      T(g, X + 68, by + 2, "燃烧器", { size: 17, fill: "ink", opacity: op });
      S(g, "line", { x1: X - ox, y1: oy, x2: X - 64, y2: oy + 10, stroke: "aux", "stroke-width": 1.4, opacity: op });
      T(g, X - 68, oy + 16, "开口", { size: 17, fill: "ink", anchor: "end", opacity: op });
    }
    // 受力
    let af = 1; if (s === 0) af = sub(k, 0.3, 0.8); else if (s === 2 || s === 3) af = k >= 1 ? 1 : sub(k, 0.9, 1);
    if (af > 0) forces(g, [X, cy], [{ len: BA_Fb * BA.KF, up: true, color: "main", label: "`F`_{浮} = " + sci(BA_Fb, 3) + " N", lx: 12 },
      { len: G * BA.KF, up: false, color: "key", dx: 0, label: "`G` = " + sci(G, 3) + " N", lx: 12 }], af);
    if ((s === 2 || s === 3) && k > 0.45 && k < 0.95){ const up = s === 2; arrow(g, X - R - 40, cy + (up ? 24 : -24), X - R - 40, cy + (up ? -24 : 24), "aux", 3, { head: 11 }); }
    info(g, s, k, [
      ["空气也有浮力：`F`_{浮} = `ρ`_{空气}`gV`", "`V` = " + BA.V + " m^{3}，`F`_{浮} = " + sci(BA_Fb, 3) + " N", "冷空气：`G` = " + sci(baG(1.29), 3) + " N"],
      ["燃烧器给球内空气加热", "空气受热膨胀，从开口跑出一部分"],
      ["球内热空气 `ρ` = 1.0 kg/m^{3}", "`G` = " + sci(baG(1.0), 3) + " N", "`F`_{浮} > `G`，热气球上升"],
      ["停止加热，空气冷却、密度变大", "`ρ` = 1.1 kg/m^{3}，`G` = " + sci(baG(1.1), 3) + " N", "`F`_{浮} < `G`，热气球下降"] ]);
    conclusion(g, vis(s, k, 4), ["热气球：改变球内空气的密度", "加热：`ρ` 变小，`G` 变小，上升", "冷却：`ρ` 变大，`G` 变大，下降", "`F`_{浮} = `ρ`_{空气}`gV` 基本不变"]);
  }

  const DRAW = { ship: drawShip, sub: drawSub, hydro: drawHydro, balloon: drawBalloon };
  const CAP = {
    ship: [
      () => `浮沉条件：钢的密度比水大，0.79 kg 的实心钢块浮力只有 1 N，小于重力 7.9 N，<b>下沉</b>。`,
      () => `把同样多的钢做成<b>空心</b>的船，能排开的水多得多，浮力增大，船<b>漂浮</b>：<i>F</i><sub>浮</sub> = <i>G</i> = 7.9 N。`,
      () => `装上 0.5 kg 货物，<i>G</i> 增大到 12.9 N，漂浮时浮力也增大，<i>V</i><sub>排</sub> 变大，<b>吃水加深</b>。满载时排开水的质量叫<b>排水量</b>。`,
      () => `从河里驶入海里，船仍漂浮，<b>浮力不变</b>；海水密度大，<i>V</i><sub>排</sub> 变小，船身上浮一些，<b>吃水变浅</b>。`,
      () => `轮船利用“空心”增大可以利用的浮力，漂浮时 <i>F</i><sub>浮</sub> = <i>G</i>；排水量 <i>m</i><sub>排</sub> 就是满载时船和货的总质量。` ],
    sub: [
      () => `潜水艇水舱里没有水时，<i>G</i> = 1.75×10<sup>7</sup> N，<b>漂浮</b>在水面上，<i>F</i><sub>浮</sub> = <i>G</i>。`,
      () => `艇身两端有<b>水舱</b>。潜水艇浸没后 <i>V</i><sub>排</sub> 不变，浮力 ${sciH(subCalc().Fb)} N 不变，只能靠改变<b>自身重力</b>来浮沉。`,
      () => `向水舱充水，<i>G</i> 增大到 ${sciH(subCalc().Gfull)} N，<i>G</i> &gt; <i>F</i><sub>浮</sub>，潜水艇<b>下潜</b>。`,
      () => `用压缩空气把水舱里的水排出一部分，<i>G</i> 减小到 ${sciH(subCalc().G3)} N，<i>G</i> &lt; <i>F</i><sub>浮</sub>，潜水艇<b>上浮</b>。`,
      () => `潜水艇是靠水舱充水、排水<b>改变自身的重力</b>来实现上浮和下潜的。` ],
    hydro: [
      () => `密度计放进水中，<b>漂浮</b>：<i>F</i><sub>浮</sub> = <i>G</i> = 0.16 N，<i>V</i><sub>排</sub> = 16 cm³。`,
      () => `下端玻璃泡里装着铅粒，重心低，能<b>竖直漂浮</b>；上面的细玻璃管上标着刻度。`,
      () => `放进酒精：仍漂浮，浮力不变。酒精密度小，<i>V</i><sub>排</sub> = 20 cm³ 更大，<b>浸入得更深</b>。`,
      () => `放进盐水：浮力还是 0.16 N。盐水密度大，<i>V</i><sub>排</sub> ≈ 13.3 cm³ 更小，<b>浸入得更浅</b>。`,
      () => `密度计漂浮，浮力不变，液体密度越大浸入越浅，所以刻度<b>上小下大</b>，而且<b>上疏下密</b>。` ],
    balloon: [
      () => `空气也有浮力：<i>F</i><sub>浮</sub> = <i>ρ</i><sub>空气</sub><i>gV</i> = 2.58×10<sup>4</sup> N。球内是冷空气时 <i>G</i> = 3.03×10<sup>4</sup> N，大于浮力，<b>升不起来</b>。`,
      () => `吊篮上方有<b>燃烧器</b>，可以加热球内的空气；球的下面有<b>开口</b>。`,
      () => `加热后空气膨胀，一部分从开口跑出，球内空气密度变小，<i>G</i> 减小到 2.45×10<sup>4</sup> N &lt; <i>F</i><sub>浮</sub>，<b>上升</b>。`,
      () => `停止加热，空气冷却，外面的空气进来，密度变大，<i>G</i> 增大到 2.65×10<sup>4</sup> N &gt; <i>F</i><sub>浮</sub>，<b>下降</b>。`,
      () => `热气球靠<b>改变球内空气的密度</b>（也就是改变自身重力）来升降，浮力基本不变。` ]
  };

  return {
    id: "phys-buoyancy-apply", subject: "物理", module: "浮力", title: "浮力的应用",
    desc: "选一种应用（轮船 / 潜水艇 / 密度计 / 热气球），按浮沉条件讲清它是怎样浮起来、怎样改变浮沉的，画出受力并给出真实数值。讲“浮力的应用”或做相关选择题、填空题时用。",
    kps: ["浮力的应用", "物体的浮沉条件", "轮船的排水量", "潜水艇的浮沉原理", "密度计的原理与刻度", "热气球的升降"],
    params: [
      { key: "app", label: "应用", values: ["ship", "sub", "hydro", "balloon"], names: ["轮船", "潜水艇", "密度计", "热气球"] } ],
    presets: [
      { name: "轮船（空心、排水量）", p: { app: "ship" } },
      { name: "潜水艇（改变自重）", p: { app: "sub" } },
      { name: "密度计（刻度上小下大）", p: { app: "hydro" } },
      { name: "热气球（加热升空）", p: { app: "balloon" } } ],
    stepNames: ["浮沉条件", "关键构造", "情形一", "情形二", "结论"],
    caption(P, s){ return CAP[P.app][s](); },
    draw(g, P, s, k){
      T(g, 24, 38, "浮力的应用 · " + NAMES[P.app], { size: 27, fill: "main", weight: 600, halo: false });
      const st = STATE[P.app], row = s > 0 && st[s] !== st[s - 1] && k < 0.5 ? st[s - 1] : st[s];
      condPanel(g, row, 1);
      DRAW[P.app](g, P, s, k);
    }
  };
})());
