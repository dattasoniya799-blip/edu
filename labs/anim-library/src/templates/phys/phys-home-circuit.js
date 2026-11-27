/* 家庭电路与安全用电：四种展示内容（组成 / 灯开关插座的接法 / 试电笔 / 触电），共用一套家庭电路画法 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, geo, pulse } = JY;
  const YL = 110, YN = 150, YE = 190, XS = 84, XE = 900;            // 火线、零线、地线的高度；进户线起止
  const TITLE = { parts: "家庭电路的组成", wiring: "灯、开关和插座的接法", tester: "用试电笔辨别火线和零线", shock: "触电的两种类型" };

  /* ---------- 小工具 ---------- */
  const plen = pts => { let s = 0; for (let i = 1; i < pts.length; i++) s += geo.dist(pts[i - 1], pts[i]); return s; };
  function partial(pts, t){ const tot = plen(pts) * clamp(t, 0, 1), out = [pts[0]]; let acc = 0;
    for (let i = 1; i < pts.length; i++){ const L = geo.dist(pts[i - 1], pts[i]); if (acc + L >= tot){ out.push(geo.lerp(pts[i - 1], pts[i], L ? (tot - acc) / L : 0)); break; } out.push(pts[i]); acc += L; }
    return out; }
  const wire = (g, pts, o = {}) => { const t = o.progress == null ? 1 : o.progress; if (t <= 0) return;
    JY.poly(g, t >= 1 ? pts : partial(pts, t), { close: false, stroke: o.color || "ink", width: o.width || 2.6, opacity: o.opacity, dash: o.dash }); };
  const glow = (g, pts, color, op, w = 10) => { if (op > 0) JY.poly(g, pts, { close: false, stroke: color, width: w, opacity: op }); };
  const jdot = (g, p, op = 1) => { if (op > 0) S(g, "circle", { cx: p[0], cy: p[1], r: 4.2, fill: "ink", opacity: op }); };
  function earth(g, x, y, op = 1){                                     // 接地符号：短竖线 + 三道横线
    const gg = S(g, "g", { opacity: op });
    S(gg, "line", { x1: x, y1: y, x2: x, y2: y + 22, stroke: "ink", "stroke-width": 2.4 });
    [[14, 22], [9, 28], [4, 34]].forEach(([w, yy]) => S(gg, "line", { x1: x - w, y1: y + yy, x2: x + w, y2: y + yy, stroke: "ink", "stroke-width": 2.4 }));
  }
  function lamp(g, c, lit, op = 1){
    const gg = S(g, "g", { opacity: op }), r = 15;
    if (lit > 0) for (let i = 0; i < 8; i++){ const a = i * Math.PI / 4, cs = Math.cos(a), sn = Math.sin(a); if (Math.abs(cs) < 0.1) continue;
      S(gg, "line", { x1: c[0] + cs * (r + 5), y1: c[1] + sn * (r + 5), x2: c[0] + cs * (r + 14), y2: c[1] + sn * (r + 14), stroke: "key", "stroke-width": 2.4, "stroke-linecap": "round", opacity: lit }); }
    S(gg, "circle", { cx: c[0], cy: c[1], r, fill: lit > 0.5 ? "keyS" : "bg", stroke: "ink", "stroke-width": 2.4 });
    const q = r * 0.7;
    S(gg, "line", { x1: c[0] - q, y1: c[1] - q, x2: c[0] + q, y2: c[1] + q, stroke: "ink", "stroke-width": 2 });
    S(gg, "line", { x1: c[0] - q, y1: c[1] + q, x2: c[0] + q, y2: c[1] - q, stroke: "ink", "stroke-width": 2 });
  }
  /* 竖放的单刀开关：转轴在下 (x, yh)，静触点在上；open 0 闭合 → 1 断开 */
  function vSwitch(g, x, yh, len, open, op = 1){
    const gg = S(g, "g", { opacity: op }), a = geo.rad(32 * open);
    S(gg, "line", { x1: x, y1: yh, x2: x - len * Math.sin(a), y2: yh - len * Math.cos(a), stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
    [[x, yh], [x, yh - len]].forEach(p => S(gg, "circle", { cx: p[0], cy: p[1], r: 3.6, fill: "bg", stroke: "ink", "stroke-width": 2 }));
  }
  /* 三孔插座的面板：中心 c，边长 w；返回三个孔的位置 */
  function socketFace(g, c, w, op = 1){
    const gg = S(g, "g", { opacity: op }), h = w / 2, sc = w / 76;
    S(gg, "rect", { x: c[0] - h, y: c[1] - h, width: w, height: w, rx: 10 * sc, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
    const E = [c[0], c[1] - 19 * sc], N = [c[0] - 16 * sc, c[1] + 14 * sc], L = [c[0] + 16 * sc, c[1] + 14 * sc];
    const slot = (p, rot, len) => S(gg, "rect", { x: p[0] - 2.6 * sc, y: p[1] - len / 2, width: 5.2 * sc, height: len, rx: 2, fill: "ink", transform: `rotate(${rot} ${p[0]} ${p[1]})` });
    slot(E, 0, 16 * sc); slot(N, 30, 13 * sc); slot(L, -30, 13 * sc);
    return { E, N, L };
  }
  /* 小试电笔：笔尖在 tip，沿 dir（单位向量）伸出 len。返回笔尾端点 */
  function pen(g, tip, dir, len, glowK, op = 1){
    const gg = S(g, "g", { opacity: op }), P = t => geo.add(tip, geo.mul(dir, len * t)), n = [-dir[1], dir[0]], w = 6;
    const q = (t, s) => geo.add(P(t), geo.mul(n, s));
    JY.poly(gg, [P(0), q(0.13, w * 0.6), q(0.13, -w * 0.6)], { fill: "aux", stroke: "ink", width: 1.6 });
    JY.poly(gg, [q(0.12, w), q(0.9, w), q(0.9, -w), q(0.12, -w)], { fill: "soft", stroke: "ink", width: 2 });
    JY.poly(gg, [q(0.45, w * 0.55), q(0.66, w * 0.55), q(0.66, -w * 0.55), q(0.45, -w * 0.55)], { fill: glowK > 0 ? "key" : "bg", stroke: "ink", width: 1.4, fillOpacity: glowK > 0 ? 0.35 + 0.65 * glowK : 1 });
    JY.poly(gg, [q(0.9, w), q(1, w * 0.8), q(1, -w * 0.8), q(0.9, -w)], { fill: "shade", stroke: "ink", width: 2 });
    if (glowK > 0) for (let i = 0; i < 3; i++){ const c = P(0.555), d = geo.rot(n, [0, 0], (i - 1) * 0.6);
      S(gg, "line", { x1: c[0] + d[0] * 11, y1: c[1] + d[1] * 11, x2: c[0] + d[0] * 20, y2: c[1] + d[1] * 20, stroke: "key", "stroke-width": 2.2, "stroke-linecap": "round", opacity: glowK }); }
    return P(1);
  }
  const hand = (g, c, rot, op = 1) => S(g, "ellipse", { cx: c[0], cy: c[1], rx: 15, ry: 10, fill: "obj", stroke: "ink", "stroke-width": 2, opacity: op, transform: `rotate(${rot} ${c[0]} ${c[1]})` });
  /* 手臂（上臂、前臂各 50）：肩 sh 伸向 t，肘向 side 一侧弯 */
  function ik(sh, t, side){
    const L = 50, u = geo.unit(geo.sub(t, sh)), d = clamp(geo.dist(sh, t), 12, 2 * L - 0.5);
    const hnd = geo.add(sh, geo.mul(u, d)), a = d / 2, hh = Math.sqrt(L * L - a * a), m = geo.add(sh, geo.mul(u, a));
    let n = [-u[1], u[0]]; if (n[0] * side < 0) n = [-n[0], -n[1]];
    return { el: geo.add(m, geo.mul(n, hh)), hnd };
  }
  /* 人：脚底中点 (x, yF)。armL / armR 是手的位置（null 表示自然下垂）。返回各关节，供画电流路径 */
  function person(g, x, yF, armL, armR, op = 1){
    const gg = S(g, "g", { opacity: op }), hip = [x, yF - 75], neck = [x, yF - 150], sh = [x, yF - 143], head = [x, yF - 170];
    const st = { stroke: "ink", "stroke-width": 4, "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" };
    const arm = (target, side) => { const { el, hnd } = ik(sh, target || [x + side * 26, yF - 62], side);
      S(gg, "polyline", { points: `${sh[0]},${sh[1]} ${el[0]},${el[1]} ${hnd[0]},${hnd[1]}`, ...st });
      S(gg, "circle", { cx: hnd[0], cy: hnd[1], r: 5, fill: "ink" });
      return { el, hnd }; };
    S(gg, "polyline", { points: `${x - 15},${yF} ${hip[0]},${hip[1]} ${x + 15},${yF}`, ...st });
    S(gg, "line", { x1: hip[0], y1: hip[1], x2: neck[0], y2: neck[1], ...st });
    const L = arm(armL, -1), R = arm(armR, 1);
    S(gg, "circle", { cx: head[0], cy: head[1], r: 17, fill: "bg", stroke: "ink", "stroke-width": 3 });
    return { hip, sh, L, R, footL: [x - 15, yF], footR: [x + 15, yF] };
  }
  function stool(g, x, yTop, op = 1){
    const gg = S(g, "g", { opacity: op });
    S(gg, "rect", { x: x - 34, y: yTop, width: 68, height: 9, rx: 3, fill: "obj", stroke: "ink", "stroke-width": 2 });
    [[-26, -30], [26, 30]].forEach(([a, b]) => S(gg, "line", { x1: x + a, y1: yTop + 9, x2: x + b, y2: yTop + 48, stroke: "ink", "stroke-width": 3 }));
  }
  function groundLine(g, x0, x1, y, op = 1){
    const gg = S(g, "g", { opacity: op });
    S(gg, "line", { x1: x0, y1: y, x2: x1, y2: y, stroke: "ink", "stroke-width": 2.4 });
    for (let x = x0 + 6; x < x1; x += 16) S(gg, "line", { x1: x, y1: y + 2, x2: x - 10, y2: y + 12, stroke: "aux", "stroke-width": 1.6 });
  }
  function card(g, x, y, w, h, color, op){
    const gg = S(g, "g", { opacity: op });
    S(gg, "rect", { x, y, width: w, height: h, rx: 10, fill: "soft" });
    S(gg, "rect", { x, y, width: 6, height: h, fill: color });
    return gg;
  }

  /* ---------- 家庭电路（组成、接法两种展示共用） ---------- */
  const LAMP = [490, 300], SOCK = [660, 285], FR = [778, 236, 104, 86];
  const W = {
    lampA: [[490, YL], [490, 228]], lampB: [[490, 268], [490, 285]], lampC: [[490, 315], [490, 336], [540, 336], [540, YN]],
    sN: [[604, YN], [604, 299], [634, 299]], sL: [[716, YL], [716, 299], [686, 299]], sE: [[660, YE], [660, 258]],
    fL: [[800, YL], [800, FR[1]]], fN: [[836, YN], [836, FR[1]]], fE: [[866, YE], [866, FR[1]]], E: [[430, YE], [XE, YE]] };
  const LOOP_LAMP = [[XS, YL], [490, YL], [490, 336], [540, 336], [540, YN], [XS, YN]];
  const LOOP_FR = [[XS, YL], [800, YL], [800, 280], [836, 280], [836, YN], [XS, YN]];
  /* o: lines, dev, br, sw(开关断开程度), lit, fuse(熔断程度), fr(电冰箱工作), hlLamp, hlFr, leak, hlLeak, hlSw */
  function circuit(g, o){
    glow(g, LOOP_LAMP, "okS", o.hlLamp || 0); glow(g, LOOP_FR, "okS", o.hlFr || 0);
    glow(g, [[490, YL], [490, 285]], "keyS", o.hlSw || 0);
    glow(g, [[866, 280], [866, YE], [430, YE], [430, 214]], "okS", o.hlLeak || 0);
    const t = ease(o.lines);
    wire(g, [[XS, YL], [XE, YL]], { color: "key", progress: t });
    wire(g, [[XS, YN], [XE, YN]], { color: "main", progress: t });
    T(g, 34, YL + 7, "火线", { size: 19, fill: "key", weight: 600, opacity: sub(o.lines, 0, 0.4) });
    T(g, 34, YN + 7, "零线", { size: 19, fill: "main", weight: 600, opacity: sub(o.lines, 0, 0.4) });
    // 电能表、总开关、保险丝依次出现
    const d1 = sub(o.dev, 0, 0.33), d2 = sub(o.dev, 0.33, 0.66), d3 = sub(o.dev, 0.66, 1);
    if (d1 > 0){ const gg = S(g, "g", { opacity: d1 });
      S(gg, "rect", { x: 110, y: 94, width: 86, height: 72, rx: 6, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
      S(gg, "rect", { x: 124, y: 116, width: 58, height: 22, rx: 3, fill: "bg", stroke: "ink", "stroke-width": 1.6 });
      T(gg, 153, 133, "kW·h", { size: 16, anchor: "middle", halo: false });
      T(gg, 153, 84, "电能表", { size: 18, anchor: "middle" }); }
    if (d2 > 0){ const gg = S(g, "g", { opacity: d2 });
      [YL, YN].forEach(y => { S(gg, "rect", { x: 236, y: y - 6, width: 46, height: 12, fill: "bg" });
        S(gg, "line", { x1: 240, y1: y, x2: 277, y2: y - 4, stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
        [[240, y], [278, y]].forEach(p => S(gg, "circle", { cx: p[0], cy: p[1], r: 3.4, fill: "bg", stroke: "ink", "stroke-width": 2 })); });
      S(gg, "line", { x1: 259, y1: YL - 2, x2: 259, y2: YN - 2, stroke: "aux", "stroke-width": 2, "stroke-dasharray": "4 4" });
      T(gg, 259, 84, "总开关", { size: 18, anchor: "middle" }); }
    if (d3 > 0){ const gg = S(g, "g", { opacity: d3 }), f = o.fuse || 0;
      S(gg, "rect", { x: 320, y: YL - 8, width: 54, height: 16, rx: 3, fill: f > 0 ? "keyS" : "bg", stroke: "ink", "stroke-width": 2.2 });
      if (f < 0.5) S(gg, "line", { x1: 322, y1: YL, x2: 372, y2: YL, stroke: "ink", "stroke-width": 1.6 });
      else { S(gg, "line", { x1: 322, y1: YL, x2: 340, y2: YL + 3, stroke: "key", "stroke-width": 1.6 }); S(gg, "line", { x1: 356, y1: YL - 3, x2: 372, y2: YL, stroke: "key", "stroke-width": 1.6 }); }
      T(gg, 347, 84, "保险丝", { size: 18, anchor: "middle" });
      if (f > 0) T(g, 347, YL + 28, "熔断", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: f }); }
    // 用电器支路
    const br = o.br; if (br <= 0) return;
    const b1 = ease(sub(br, 0, 0.4)), b2 = ease(sub(br, 0.3, 0.7)), b3 = ease(sub(br, 0.6, 1));
    wire(g, W.lampA, { progress: b1 * 2 }); wire(g, W.lampB, { progress: b1 * 2 - 1 }); wire(g, W.lampC, { progress: b1 });
    if (b1 > 0){ vSwitch(g, 490, 268, 40, o.sw || 0, sub(b1, 0, 0.3)); lamp(g, LAMP, o.lit || 0, sub(b1, 0.3, 0.6));
      T(g, 476, 254, "开关", { size: 18, anchor: "end", opacity: sub(b1, 0.3, 0.8) });
      T(g, 466, 306, "灯", { size: 18, anchor: "end", opacity: sub(b1, 0.5, 1) });
      jdot(g, [490, YL], sub(b1, 0, 0.2)); jdot(g, [540, YN], sub(b1, 0.8, 1)); }
    wire(g, W.E, { color: "ok", progress: b2 });
    if (b2 > 0){ earth(g, 430, YE, sub(b2, 0, 0.3)); T(g, 418, YE + 7, "地线", { size: 19, fill: "ok", weight: 600, anchor: "end", opacity: sub(b2, 0, 0.4) });
      const op = sub(b2, 0.2, 0.6); socketFace(g, SOCK, 76, op);
      wire(g, W.sN, { color: "main", progress: sub(b2, 0.3, 1) }); wire(g, W.sL, { color: "key", progress: sub(b2, 0.3, 1) }); wire(g, W.sE, { color: "ok", progress: sub(b2, 0.3, 1) });
      jdot(g, [604, YN], sub(b2, 0.3, 0.5)); jdot(g, [716, YL], sub(b2, 0.3, 0.5)); jdot(g, [660, YE], sub(b2, 0.3, 0.5));
      T(g, 660, 350, "三孔插座", { size: 18, anchor: "middle", opacity: op }); }
    if (b3 > 0){ const op = sub(b3, 0, 0.5);
      wire(g, W.fL, { color: "key", progress: b3 }); wire(g, W.fN, { color: "main", progress: b3 }); wire(g, W.fE, { color: "ok", progress: b3 });
      S(g, "rect", { x: FR[0], y: FR[1], width: FR[2], height: FR[3], rx: 6, fill: o.fr > 0.5 ? "okS" : "soft", stroke: "ink", "stroke-width": 2.6, opacity: op });
      T(g, FR[0] + FR[2] / 2, FR[1] + 50, "电冰箱", { size: 18, anchor: "middle", opacity: op, halo: false });
      if (o.leak > 0){ const lg = S(g, "g", { opacity: o.leak });
        JY.poly(lg, [[800, 246], [812, 256], [804, 264], [818, 274]], { close: false, stroke: "key", width: 2.6 });
        T(g, FR[0] + FR[2] / 2, 350, "金属外壳漏电", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: o.leak }); }
      jdot(g, [800, YL], op); jdot(g, [836, YN], op); jdot(g, [866, YE], op); }
  }

  /* ---------- 四种展示 ---------- */
  function drawParts(g, s, k){
    const a = i => vis(s, k, i), a3 = a(3), a4 = a(4), a5 = a(5);
    const sw = s === 3 ? ease(sub(k, 0.55, 0.85)) : s > 3 ? 1 : 0, fuse = ease(sub(a4, 0.2, 0.5));
    circuit(g, { lines: a(0), dev: a(1), br: a(2), sw, lit: s >= 3 ? clamp(sub(a3, 0, 0.2) - sw, 0, 1) : 0, fuse,
      fr: a3 > 0 && fuse < 0.5 ? 1 : 0, hlLamp: sub(a3, 0, 0.25) * (1 - sw) * 0.9, hlFr: sub(a3, 0, 0.25) * (1 - fuse) * 0.9 });
    if (s === 4) pulse(g, [347, YL], sub(k, 0.2, 0.7), "key", 12);
    if (a3 > 0){ T(g, FR[0] + FR[2] / 2, 350, fuse >= 0.5 ? "停止工作" : "照常工作", { size: 17, anchor: "middle", fill: fuse >= 0.5 ? "key" : "ok", weight: 600, opacity: sub(a3, 0.6, 1) });
      T(g, 466, 336, "熄灭", { size: 17, anchor: "end", fill: "key", weight: 600, opacity: sw }); }
    const lines = ["进户线：火线和零线，两线之间的电压是 220 V",
      "电能表测消耗的电能；总开关控制整个电路；保险丝串联在火线上",
      "灯、插座、电冰箱并联在火线和零线之间；开关与灯串联，接在火线上",
      "各用电器分别与火线、零线构成通路，各自工作，互不影响",
      "电流过大（短路或总功率过大）时，保险丝熔断，切断电路"];
    lines.forEach((t, i) => { const op = sub(a(i), 0.3, 1); if (op > 0) T(g, 60, 394 + i * 34, t, { size: 19, opacity: op, fill: i === s ? "ink" : "aux" }); });
    if (a5 > 0) T(g, 480, 568, "进户线 → 电能表 → 总开关 → 保险装置 → 用电器、插座", { size: 24, anchor: "middle", fill: "ok", weight: 600, opacity: a5 });
  }
  function drawWiring(g, s, k){
    const a = i => vis(s, k, i), a0 = a(0), a1 = a(1), a2 = a(2), a3 = a(3), a4 = a(4), a5 = a(5);
    const sw = ease(sub(a2, 0.45, 0.85));
    circuit(g, { lines: sub(a0, 0, 0.35), dev: sub(a0, 0.25, 0.55), br: sub(a0, 0.45, 1), sw, lit: a0 >= 1 ? 1 - sw : 0, fr: 0,
      hlSw: sub(a2, 0, 0.3) * 0.9, leak: sub(a3, 0, 0.3), hlLeak: sub(a3, 0.3, 0.7) * 0.9 });
    // 第 2 步：放大的三孔插座
    if (a1 > 0){ const gg = S(g, "g", { opacity: sub(a1, 0, 0.5) }), c = [175, 465], h = socketFace(gg, c, 120);
      const t = sub(a1, 0.4, 1);
      T(g, h.E[0], 397, "地线", { size: 19, anchor: "middle", fill: "ok", weight: 600, opacity: t });
      T(g, 106, h.N[1] + 7, "零线", { size: 19, anchor: "end", fill: "main", weight: 600, opacity: t });
      T(g, 244, h.L[1] + 7, "火线", { size: 19, fill: "key", weight: 600, opacity: t });
      T(g, 175, 566, "左零右火上接地", { size: 21, anchor: "middle", fill: "key", weight: 600, opacity: t });
      if (s === 1) pulse(g, SOCK, sub(k, 0, 0.6), "key", 30); }
    // 中栏：每步一句
    const notes = [[2, "开关接在火线和灯之间", "断开开关，灯与火线断开"], [3, "金属外壳接地线", "漏电时电流经地线流入大地"], [4, "开关接在零线上是错的", "断开开关，灯仍然带电"]];
    const fade = 1 - a5;
    notes.forEach(([i, l1, l2], j) => { const op = sub(a(i), 0.2, 0.8) * fade; if (op <= 0) return;
      T(g, 330, 400 + j * 62, l1, { size: 20, weight: 600, fill: i === 4 ? "key" : i === 3 ? "ok" : "ink", opacity: op });
      T(g, 330, 428 + j * 62, l2, { size: 18, fill: "aux", opacity: op }); });
    // 第 5 步：错误接法的小电路图
    if (a4 > 0){ const gg = S(g, "g", { opacity: sub(a4, 0, 0.5) }), x = 790, sw2 = ease(sub(a4, 0.4, 0.7));
      glow(gg, [[x, 402], [x, 460]], "keyS", sub(a4, 0.6, 1) * 0.9);
      wire(gg, [[704, 402], [880, 402]], { color: "key" }); wire(gg, [[704, 548], [880, 548]], { color: "main" });
      T(gg, 696, 408, "火线", { size: 17, anchor: "end", fill: "key" }); T(gg, 696, 554, "零线", { size: 17, anchor: "end", fill: "main" });
      wire(gg, [[x, 402], [x, 430]]); lamp(gg, [x, 445], 1 - sw2); wire(gg, [[x, 460], [x, 482]]); vSwitch(gg, x, 522, 40, sw2); wire(gg, [[x, 522], [x, 548]]);
      jdot(gg, [x, 402]); jdot(gg, [x, 548]);
      T(gg, x - 16, 510, "开关", { size: 17, anchor: "end" });
      T(g, x, 382, "错误：开关接零线", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0, 0.5) });
      T(g, x + 26, 450, "仍带电", { size: 17, fill: "key", weight: 600, opacity: sub(a4, 0.6, 1) }); }
    if (a5 > 0){ const gg = card(g, 318, 376, 350, 196, "ok", a5);
      ["开关接在火线上", "三孔插座左零右火上接地", "金属外壳的用电器要接地"].forEach((t, i) => T(gg, 340, 420 + i * 56, t, { size: 21, weight: 600, fill: i ? "ink" : "ink", halo: false })); }
  }
  function drawTester(g, s, k){
    const a = i => vis(s, k, i), a0 = a(0), a1 = a(1), a2 = a(2), a3 = a(3), a4 = a(4), a5 = a(5);
    // 进户线与三孔插座
    const t0 = ease(sub(a0, 0, 0.5)), XR = 440;
    wire(g, [[XS, YL], [XR, YL]], { color: "key", progress: t0 }); wire(g, [[XS, YN], [XR, YN]], { color: "main", progress: t0 }); wire(g, [[XS, YE], [XR, YE]], { color: "ok", progress: t0 });
    [["火线", YL, "key"], ["零线", YN, "main"], ["地线", YE, "ok"]].forEach(([n, y, c]) => T(g, 34, y + 7, n, { size: 19, fill: c, weight: 600, opacity: sub(a0, 0, 0.4) }));
    const C = [230, 320], so = sub(a0, 0.3, 0.7), h = socketFace(g, C, 160, so);
    const t1 = sub(a0, 0.5, 1);
    wire(g, [[h.N[0], YN], [h.N[0], h.N[1] - 8]], { color: "main", progress: t1 }); wire(g, [[h.L[0], YL], [h.L[0], h.L[1] - 8]], { color: "key", progress: t1 });
    wire(g, [[h.E[0], YE], [h.E[0], h.E[1] - 10]], { color: "ok", progress: t1 });
    jdot(g, [h.N[0], YN], t1); jdot(g, [h.L[0], YL], t1); jdot(g, [h.E[0], YE], t1);
    T(g, C[0], 428, "左零右火上接地", { size: 18, anchor: "middle", opacity: t1 });
    // 第 2 步：试电笔的构造（放大）
    if (a1 > 0){ const gg = S(g, "g", { opacity: sub(a1, 0, 0.3) }), y = 232, glowK = s >= 3 ? 0 : 0;
      T(gg, 705, 140, "试电笔的构造", { size: 19, anchor: "middle", fill: "aux" });
      JY.poly(gg, [[506, y], [556, y - 7], [556, y + 7]], { fill: "aux", stroke: "ink", width: 2 });
      S(gg, "rect", { x: 552, y: y - 19, width: 290, height: 38, rx: 8, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
      S(gg, "line", { x1: 556, y1: y, x2: 840, y2: y, stroke: "ink", "stroke-width": 1.6 });
      S(gg, "rect", { x: 580, y: y - 8, width: 66, height: 16, fill: "bg", stroke: "ink", "stroke-width": 2 });
      S(gg, "rect", { x: 668, y: y - 11, width: 80, height: 22, rx: 11, fill: "bg", stroke: "ink", "stroke-width": 2, "fill-opacity": 1 + glowK });
      S(gg, "line", { x1: 672, y1: y, x2: 700, y2: y, stroke: "ink", "stroke-width": 3 }); S(gg, "line", { x1: 716, y1: y, x2: 744, y2: y, stroke: "ink", "stroke-width": 3 });
      let d = `M766 ${y}`; for (let i = 0; i < 8; i++) d += ` l4 ${i % 2 ? 9 : -9} l4 ${i % 2 ? -9 : 9}`;
      S(gg, "path", { d, fill: "none", stroke: "ink", "stroke-width": 2 });
      S(gg, "rect", { x: 842, y: y - 17, width: 54, height: 34, rx: 5, fill: "shade", stroke: "ink", "stroke-width": 2.4 });
      const labs = [["笔尖金属体", 528, -1], ["电阻", 613, 1], ["氖管", 708, -1], ["弹簧", 798, 1], ["笔尾金属体", 869, -1]];
      labs.forEach(([n, x, side], i) => { const op = sub(a1, 0.15 + i * 0.15, 0.35 + i * 0.15); if (op <= 0) return;
        S(g, "line", { x1: x, y1: y + side * (side < 0 ? 12 : 12), x2: x, y2: y + side * 36, stroke: "aux", "stroke-width": 1.6, opacity: op });
        T(g, x, side < 0 ? y - 44 : y + 58, n, { size: 17, anchor: "middle", opacity: op }); }); }
    // 第 3 步：手接触笔尾金属体
    if (a2 > 0){ hand(g, [906, 232], 90, sub(a2, 0, 0.4));
      T(g, 700, 334, "√ 手接触笔尾金属体，不能碰笔尖", { size: 19, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a2, 0.3, 0.8) });
      if (s === 2) pulse(g, [906, 232], sub(k, 0, 0.6), "ok", 14); }
    // 第 4 步：测零线、测火线
    if (a3 > 0){
      const p1 = sub(a3, 0, 0.35), p2 = sub(a3, 0.4, 0.75), gl = sub(a3, 0.7, 0.85);
      const dN = geo.unit([-Math.cos(geo.rad(20)), Math.sin(geo.rad(20))]), dL = geo.unit([Math.cos(geo.rad(20)), Math.sin(geo.rad(20))]);
      if (p1 > 0){ const tail = pen(g, h.N, dN, 110, 0, p1); hand(g, geo.add(tail, geo.mul(dN, 8)), -20, p1);
        T(g, 60, 470, "笔尖接零线：氖管不发光", { size: 19, opacity: sub(a3, 0.2, 0.4) }); }
      groundLine(g, 360, 530, 548, p2);
      const tailL = geo.add(h.L, geo.mul(dL, 110)), hp = geo.add(tailL, geo.mul(dL, 6)), sh = [450, 548 - 143], el = ik(sh, hp, -1).el;
      glow(g, [h.L, tailL, el, sh, [450, 473], [465, 548]], "keyS", gl * 0.9, 10);
      if (p2 > 0) pen(g, h.L, dL, 110, gl, p2);
      person(g, 450, 548, p2 > 0 ? hp : null, null, p2);
      T(g, 60, 500, "笔尖接火线：氖管发光", { size: 19, fill: "key", weight: 600, opacity: gl });
      T(g, 498, 446, "人体", { size: 17, fill: "key", opacity: gl });
      T(g, 470, 578, "大地", { size: 17, fill: "aux", opacity: gl });
    }
    // 第 5 步：两种错误用法
    const fade = 1 - a5;
    if (a4 > 0 && fade > 0){ const gg = S(g, "g", { opacity: sub(a4, 0, 0.4) * fade });
      T(gg, 735, 384, "错误用法", { size: 19, anchor: "middle", fill: "key", weight: 600 });
      [[575, true], [765, false]].forEach(([x0, touchTip]) => {
        wire(gg, [[x0, 410], [x0, 470]], { color: "key", width: 3 }); T(gg, x0, 490, "火线", { size: 16, anchor: "middle", fill: "key" });
        pen(gg, [x0 + 2, 440], [1, 0], 140, 0);
        if (touchTip) hand(gg, [x0 + 16, 424], 30); else hand(gg, [x0 + 70, 424], 0);
        const c = [x0 + 70, 440], r = 26, tt = sub(a4, 0.4, 0.8);
        if (tt > 0) S(gg, "path", { d: `M${c[0] + 60} ${c[1] - 22} l14 14 m0 -14 l-14 14`, stroke: "key", "stroke-width": 3.4, fill: "none", "stroke-linecap": "round", opacity: tt });
        void r; });
      T(gg, 650, 524, "手碰笔尖金属体", { size: 18, anchor: "middle" }); T(gg, 650, 552, "会触电！", { size: 18, anchor: "middle", fill: "key", weight: 600 });
      T(gg, 840, 524, "手没碰笔尾金属体", { size: 18, anchor: "middle" }); T(gg, 840, 552, "接火线也不亮", { size: 18, anchor: "middle", fill: "key", weight: 600 }); }
    if (a5 > 0){ const gg = card(g, 548, 380, 372, 186, "ok", a5);
      ["手接触笔尾金属体，", "笔尖接触被测导线：", "氖管发光的是火线，", "不发光的是零线。"].forEach((t, i) => T(gg, 572, 418 + i * 42, t, { size: 21, weight: i >= 2 ? 600 : 400, fill: i === 2 ? "key" : "ink", halo: false })); }
  }
  function drawShock(g, s, k){
    const a = i => vis(s, k, i), a0 = a(0), a1 = a(1), a2 = a(2), a3 = a(3), a4 = a(4), a5 = a(5);
    const GY = 540, t0 = ease(sub(a0, 0, 0.5));
    // 第 1 步：火线、零线、大地，零线在供电处接地
    wire(g, [[84, YL], [880, YL]], { color: "key", progress: t0 }); wire(g, [[60, YN], [880, YN]], { color: "main", progress: t0 });
    T(g, 888, YL + 7, "火线", { size: 19, fill: "key", weight: 600, opacity: sub(a0, 0.3, 0.6) });
    T(g, 888, YN + 7, "零线", { size: 19, fill: "main", weight: 600, opacity: sub(a0, 0.3, 0.6) });
    const tg = sub(a0, 0.4, 0.8);
    groundLine(g, 40, 920, GY, tg); wire(g, [[60, YN], [60, GY]], { color: "main", progress: tg });
    T(g, 70, 528, "零线在供电处接地", { size: 16, fill: "aux", opacity: tg });
    T(g, 900, 572, "大地", { size: 18, anchor: "end", fill: "aux", opacity: tg });
    const tv = sub(a0, 0.6, 1);
    [["火线—零线：220 V", "ink"], ["火线—大地：220 V", "key"], ["零线—大地：约 0 V", "main"]].forEach(([t, c], i) => T(g, 92, 212 + i * 32, t, { size: 19, fill: c, weight: i === 1 ? 600 : 400, opacity: tv }));
    // 第 2 步：三个人（人体是导体）
    const pA = 430, pB = 620, pC = 810, top = GY - 48;
    const rA = ease(sub(a2, 0, 0.4)), rB = ease(sub(a3, 0, 0.4)), rC = ease(sub(a4, 0, 0.4));
    const op1 = sub(a1, 0, 0.5);
    // 垂下来的导线（破损处露出金属）
    const drop = (x, y0, y1, color, op) => { if (op <= 0) return; wire(g, [[x, y0], [x, y1 - 12]], { color, opacity: op }); S(g, "line", { x1: x, y1: y1 - 12, x2: x, y2: y1, stroke: "aux", "stroke-width": 4, "stroke-linecap": "round", opacity: op }); jdot(g, [x, y0], op); };
    const hA = [pA + 26, top - 224], hB = [pB + 26, GY - 224], hCL = [pC - 26, top - 224], hCR = [pC + 26, top - 224];
    drop(hA[0], YL, hA[1] - 4, "key", op1); drop(hB[0], YL, hB[1] - 4, "key", op1); drop(hCL[0], YL, hCL[1] - 4, "key", op1); drop(hCR[0], YN, hCR[1] - 4, "main", op1);
    if (op1 > 0){ stool(g, pA, top, op1); stool(g, pC, top, op1); }
    const lerpP = (rest, tgt, t) => t > 0 ? geo.lerp(rest, tgt, t) : null;
    // 电流路径（先画在人下面）
    const shB = [pB, GY - 143], shC = [pC, top - 143];
    glow(g, [[hB[0], YL], hB, ik(shB, hB, 1).el, shB, [pB, GY - 75], [pB + 15, GY], [60, GY], [60, YN]], "keyS", sub(a3, 0.4, 0.8) * 0.75);
    glow(g, [[hCL[0], YL], hCL, ik(shC, hCL, -1).el, shC, ik(shC, hCR, 1).el, hCR, [hCR[0], YN]], "keyS", sub(a4, 0.4, 0.8) * 0.75);
    if (op1 > 0){
      person(g, pA, top, null, lerpP([pA + 26, top - 62], hA, rA), op1);
      person(g, pB, GY, null, lerpP([pB + 26, GY - 62], hB, rB), op1);
      person(g, pC, top, lerpP([pC - 26, top - 62], hCL, rC), lerpP([pC + 26, top - 62], hCR, rC), op1);
      const cg = card(g, 84, 300, 250, 84, "key", op1);
      T(cg, 104, 334, "人体是导体", { size: 19, halo: false });
      T(cg, 104, 366, "安全电压：不高于 36 V", { size: 19, fill: "key", weight: 600, halo: false }); }
    // 结果
    const res = (x, t1, t2, c, op) => { if (op <= 0) return; T(g, x, 572, t1, { size: 19, anchor: "middle", fill: c, weight: 600, opacity: op }); };
    res(pA, "无通路，没有电流", "", "ok", sub(a2, 0.5, 1));
    res(pB, "单线触电", "", "key", sub(a3, 0.6, 1));
    res(pC, "双线触电", "", "key", sub(a4, 0.6, 1));
    if (a3 > 0){ T(g, pB - 32, 300, "电流经人体", { size: 17, anchor: "end", fill: "key", opacity: sub(a3, 0.6, 1) });
      T(g, pB - 32, 322, "流入大地", { size: 17, anchor: "end", fill: "key", opacity: sub(a3, 0.6, 1) }); }
    if (s === 3) pulse(g, hB, sub(k, 0.3, 0.8), "key", 10);
    if (s === 4){ pulse(g, hCL, sub(k, 0.3, 0.8), "key", 10); pulse(g, hCR, sub(k, 0.3, 0.8), "key", 10); }
    if (a5 > 0){ const gg = card(g, 84, 404, 250, 106, "ok", a5);
      T(gg, 104, 438, "不接触低压带电体", { size: 19, weight: 600, halo: false });
      T(gg, 104, 468, "不靠近高压带电体", { size: 19, weight: 600, halo: false });
      T(gg, 104, 498, "有人触电先断电源", { size: 19, fill: "key", weight: 600, halo: false }); }
  }

  const CAP = {
    parts: [
      `家庭电路从<b>进户线</b>开始：一根火线、一根零线，火线与零线之间的电压是 <b>220 V</b>。`,
      `进户线先接<b>电能表</b>（测消耗的电能），再接<b>总开关</b>，然后是串联在火线上的<b>保险丝</b>。`,
      `灯、插座、电冰箱等用电器都<b>并联</b>在火线和零线之间；控制灯的开关与灯串联，接在火线上。`,
      `每个用电器各自与火线、零线构成通路。断开灯的开关，灯灭了，电冰箱照常工作：<b>互不影响</b>。`,
      `发生短路或用电器总功率过大时，电路中电流过大，<b>保险丝熔断</b>，自动切断电路。`,
      `家庭电路的组成顺序：<b>进户线 → 电能表 → 总开关 → 保险装置 → 用电器、插座</b>。` ],
    wiring: [
      `家庭电路里除了火线、零线，还有一根与大地相连的<b>地线</b>。下面看灯、开关和插座怎样接。`,
      `三孔插座：<b>左零右火上接地</b>——左孔接零线，右孔接火线，上孔接地线。`,
      `控制灯的开关要<b>接在火线和灯之间</b>。断开开关，灯就与火线断开了，换灯泡比较安全。`,
      `有<b>金属外壳</b>的用电器，外壳要接地。万一漏电，电流经地线流入大地，人碰外壳不易触电。`,
      `若把开关接在零线上，断开开关后<b>灯仍与火线相连</b>，换灯泡时可能触电。这样接是错的。`,
      `记住：<b>开关接火线；三孔插座左零右火上接地；金属外壳的用电器要接地</b>。` ],
    tester: [
      `三孔插座左孔接零线、右孔接火线、上孔接地线。火线和零线外表看不出区别，要用<b>试电笔</b>辨别。`,
      `试电笔里依次是<b>笔尖金属体、电阻、氖管、弹簧、笔尾金属体</b>，外面是绝缘外壳。`,
      `使用时，手要<b>接触笔尾金属体</b>，笔尖接触被测导线；手千万不能碰笔尖金属体。`,
      `笔尖接零线，氖管不发光；接火线，<b>氖管发光</b>。电流经电阻、氖管、人体流入大地，电阻很大，电流很小。`,
      `两种错误：手碰笔尖金属体会<b>触电</b>；手不碰笔尾金属体，接火线氖管也不亮，会<b>误判</b>。`,
      `结论：手接触笔尾金属体，笔尖接触导线，<b>氖管发光的是火线</b>，不发光的是零线。` ],
    shock: [
      `火线与零线之间电压 220 V。零线在供电处接地，所以<b>火线与大地之间也有 220 V</b>。`,
      `人体是导体。对人体安全的电压<b>不高于 36 V</b>，家庭电路的 220 V 远远超过它。`,
      `站在干燥木凳上只碰火线，人体没有与大地或零线构成通路，没有电流。但这非常危险，千万别试！`,
      `<b>单线触电</b>：站在地上的人接触火线，电流经人体流入大地，再回到零线，构成通路。`,
      `<b>双线触电</b>：一只手碰火线、另一只手碰零线，电流从火线经人体流到零线，站在木凳上也会触电。`,
      `安全用电原则：<b>不接触低压带电体，不靠近高压带电体</b>。发现有人触电，先<b>切断电源</b>。` ] };

  return {
    id: "phys-home-circuit", subject: "物理", module: "生活用电", title: "家庭电路与安全用电",
    desc: "家庭电路示意图，四种展示：电路的组成（进户线、电能表、总开关、保险丝、并联的用电器）、灯与开关和三孔插座的接法、试电笔的构造和用法、单线触电与双线触电。讲生活用电、安全用电时按要讲的内容选一种。",
    kps: ["家庭电路的组成", "开关接火线、三孔插座左零右火上接地", "试电笔的使用", "保险丝的作用", "触电的类型与安全用电原则"],
    params: [
      { key: "show", label: "展示内容", values: ["parts", "wiring", "tester", "shock"], names: ["家庭电路的组成", "灯和开关、插座的接法", "试电笔", "触电的两种类型"] } ],
    presets: [
      { name: "家庭电路的组成", p: { show: "parts" } },
      { name: "灯和开关、插座的接法", p: { show: "wiring" } },
      { name: "试电笔的使用", p: { show: "tester" } },
      { name: "单线触电与双线触电", p: { show: "shock" } } ],
    stepNames: ["家庭电路", "认识对象", "要点", "电流路径", "危险情形", "安全用电"],
    caption(P, s){ return CAP[P.show][s]; },
    draw(g, P, s, k){
      T(g, 24, 38, TITLE[P.show], { size: 27, fill: "main", weight: 600, halo: false });
      ({ parts: drawParts, wiring: drawWiring, tester: drawTester, shock: drawShock })[P.show](g, s, k);
    }
  };
})());
