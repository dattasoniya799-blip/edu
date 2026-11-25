/* 流体压强与流速 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, geo } = JY;
  const LV = ["很慢", "较慢", "中等", "较快", "很快"];
  const vrOf = lv => 0.6 + 0.2 * (lv - 1);                     // 相对速度：3 档 = 1
  const SPEEDNAME = { paper: "吹气速度", wing: "飞行速度", platform: "列车速度" };

  /* ---- 流线工具 ---- */
  function along(pts){
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + geo.dist(pts[i - 1], pts[i]));
    const len = cum[cum.length - 1];
    const at = d => { d = clamp(d, 0, len); let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
      const t = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return { p: geo.lerp(pts[i - 1], pts[i], t), u: geo.unit(geo.sub(pts[i], pts[i - 1])) }; };
    return { len, at, cum };
  }
  // 画一条流线：prog 画出的比例，phase 箭头移动量（像素），gap 箭头间距
  function stream(g, pts, o){
    const A = along(pts), L = A.len * clamp(o.prog, 0, 1); if (L < 2) return;
    const part = [pts[0]]; for (let i = 1; i < pts.length && A.cum[i] <= L; i++) part.push(pts[i]);
    part.push(A.at(L).p);
    S(g, "polyline", { points: part.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), fill: "none", stroke: o.color, "stroke-width": o.width, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: o.opacity });
    const gap = o.gap, start = ((o.phase % gap) + gap) % gap + gap * 0.5;
    for (let d = start; d < L - 6; d += gap){
      const { p, u } = A.at(d), n = [-u[1], u[0]], s = o.head || 7;
      S(g, "polyline", { points: [[p[0] - u[0] * s + n[0] * s * 0.75, p[1] - u[1] * s + n[1] * s * 0.75], p, [p[0] - u[0] * s - n[0] * s * 0.75, p[1] - u[1] * s - n[1] * s * 0.75]]
        .map(q => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" "), fill: "none", stroke: o.color, "stroke-width": o.width + 0.4, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: o.opacity });
    }
  }
  // “流速大 → 压强小” 一行：先出现前半句，后出现后半句
  function pair(g, x, y, speed, press, aSpeed, aPress, o = {}){
    const size = o.size || 20, c1 = o.c1 || "main", c2 = o.c2 || "key";
    if (aSpeed <= 0) return;
    if (o.stack){
      T(g, x, y, speed, { size, anchor: "middle", fill: c1, weight: 600, opacity: aSpeed });
      if (aPress > 0) T(g, x, y + size + 12, press, { size, anchor: "middle", fill: c2, weight: 600, opacity: aPress });
      return;
    }
    T(g, x - 16, y, speed, { size, anchor: "end", fill: c1, weight: 600, opacity: aSpeed });
    if (aPress > 0){ T(g, x, y, "→", { size, anchor: "middle", fill: "aux", opacity: aPress }); T(g, x + 16, y, press, { size, anchor: "start", fill: c2, weight: 600, opacity: aPress }); }
  }

  /* ---- 机翼外形（NACA 2412 一类：上凸下平） ---- */
  const WA = 300, WC = 360, YC = 300;
  function foil(){
    const m = 0.04, p = 0.4, t = 0.13, up = [], lo = [];
    for (let i = 0; i <= 60; i++){
      const b = i / 60 * Math.PI, x = (1 - Math.cos(b)) / 2;
      const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
      const yc = x < p ? m / (p * p) * (2 * p * x - x * x) : m / ((1 - p) ** 2) * ((1 - 2 * p) + 2 * p * x - x * x);
      up.push([WA + x * WC, YC - (yc + yt) * WC]); lo.push([WA + x * WC, YC - (yc - yt) * WC]);
    }
    return { up, lo, poly: up.concat(lo.slice().reverse()) };
  }
  const FOIL = foil();
  const XM = WA + 0.3 * WC, SIG = 150;
  const bump = (x, h) => h * Math.exp(-(((x - XM) / SIG) ** 2));

  function build(P){
    const vr = vrOf(P.lv), dp = vr * vr;                         // 压强差 ∝ v²
    return { vr, dp, name: LV[P.lv - 1] };
  }

  /* ---------------- 三种情景 ---------------- */
  // 1. 向两张纸中间吹气
  function drawPaper(g, P, s, k, d, A){
    const LX = 410, RX = 550, Y0 = 150, Y1 = 450, HG = (RX - LX) / 2, CX = (LX + RX) / 2;
    const D = 24 * d.dp * ease(A[4]);                            // 纸下端向内偏移
    const off = y => D * Math.pow(clamp((y - Y0) / (Y1 - Y0), 0, 1), 2);
    // 吸管、夹子
    S(g, "rect", { x: CX - 8, y: 60, width: 16, height: 68, rx: 3, fill: "soft", stroke: "ink", "stroke-width": 2.2, opacity: A[0] });
    T(g, CX - 20, 100, "吹气", { size: 19, anchor: "end", opacity: A[0] });
    S(g, "line", { x1: LX - 40, y1: Y0 - 6, x2: RX + 40, y2: Y0 - 6, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round", opacity: A[0] });
    // 流线（中间）
    if (A[1] > 0){
      const n = P.lv + 2, phase = (A[1] + A[2] + A[3] + A[4]) * 70 * d.vr;
      for (let j = 0; j < n; j++){
        const o = (j - (n - 1) / 2) / ((n - 1) / 2), pts = [];
        for (let y = 130; y <= Y1; y += 6){
          const av = Math.max(4, HG - off(y) - 12), spread = clamp((y - 128) / 40, 0, 1);
          pts.push([CX + o * av * 0.85 * (0.12 + 0.88 * spread), y]);
        }
        const last = pts[pts.length - 1];
        for (let y = Y1 + 6; y <= 500; y += 6) pts.push([last[0] + o * (y - Y1) * 1.1, y]);
        stream(g, pts, { prog: ease(A[1]), color: "main", width: 2, gap: 46, phase, opacity: 0.9 });
      }
    }
    // 纸（侧面看是一条线）
    const sheet = side => { const pts = []; for (let y = Y0; y <= Y1; y += 10) pts.push([side < 0 ? LX + off(y) : RX - off(y), y]); return pts; };
    [-1, 1].forEach(sd => S(g, "polyline", { points: sheet(sd).map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), fill: "none", stroke: "ink", "stroke-width": 5, "stroke-linecap": "round", opacity: A[0] }));
    T(g, LX - 14, Y0 + 30, "纸", { size: 19, anchor: "end", opacity: A[0] });
    T(g, RX + 14, Y0 + 30, "纸", { size: 19, opacity: A[0] });
    // 流速、压强
    if (A[1] > 0){ S(g, "rect", { x: CX - 36, y: 240, width: 72, height: lerp(34, 66, A[2]), rx: 6, fill: "bg", opacity: 0.92 * sub(A[1], 0.5, 1) });}
    pair(g, CX, 262, "流速大", "压强小", A[1] * sub(A[1], 0.5, 1), A[2], { stack: true, size: 19 });
    [270, 690].forEach(x => pair(g, x, 262, "流速小", "压强大", sub(A[1], 0.5, 1), A[2], { stack: true, size: 19, c1: "aux", c2: "ok" }));
    if (A[1] > 0){ T(g, 270, 230, "空气几乎不动", { size: 17, anchor: "middle", fill: "aux", opacity: sub(A[1], 0.5, 1) }); T(g, 690, 230, "空气几乎不动", { size: 17, anchor: "middle", fill: "aux", opacity: sub(A[1], 0.5, 1) }); }
    // 压力差
    if (A[3] > 0){
      const y = 392, len = 50 * d.dp * easeOut(A[3]), xl = LX + off(y), xr = RX - off(y);
      arrow(g, xl - 6 - len, y, xl - 4, y, "main", 3.6);
      arrow(g, xr + 6 + len, y, xr + 4, y, "main", 3.6);
      T(g, xl - 16, y - 18, "压力差", { size: 18, anchor: "end", fill: "main", weight: 600, opacity: sub(A[3], 0.3, 1) });
      T(g, xr + 16, y - 18, "压力差", { size: 18, anchor: "start", fill: "main", weight: 600, opacity: sub(A[3], 0.3, 1) });
    }
    if (A[4] > 0) T(g, CX, 532, "两张纸向中间靠拢", { size: 23, anchor: "middle", fill: "key", weight: 600, opacity: sub(A[4], 0.4, 1) });
  }

  // 2. 机翼的升力
  function drawWing(g, P, s, k, d, A){
    const UP = [28, 54, 82, 112], UW = [1, 0.78, 0.55, 0.32], LO = [38, 84, 132];
    if (A[1] > 0){
      const phase = (A[1] + A[2] + A[3] + A[4]) * 90 * d.vr;
      UP.forEach((dd, i) => { const pts = []; for (let x = 50; x <= 910; x += 8) pts.push([x, YC - dd - UW[i] * bump(x, 37)]);
        stream(g, pts, { prog: ease(A[1]), color: "main", width: 2, gap: 64, phase: phase * 1.5, opacity: 0.9 }); });
      LO.forEach(dd => { const pts = []; for (let x = 50; x <= 910; x += 8) pts.push([x, YC + dd + 0.5 * bump(x, 10)]);
        stream(g, pts, { prog: ease(A[1]), color: "aux", width: 1.8, gap: 110, phase, opacity: 0.9 }); });
    }
    // 机翼
    S(g, "polygon", { points: FOIL.poly.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), fill: "obj", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round", opacity: A[0] });
    T(g, WA + WC * 0.55, YC + 2, "机翼", { size: 18, anchor: "middle", opacity: A[0], halo: false });
    if (A[0] > 0 && A[1] <= 0){ arrow(g, 70, YC, 190, YC, "aux", 3, { opacity: A[0] }); T(g, 130, YC - 16, "空气", { size: 19, anchor: "middle", fill: "aux", opacity: A[0] }); }
    // 流速、压强
    pair(g, 480, 110, "上方：流速大", "压强小", sub(A[1], 0.5, 1), A[2]);
    pair(g, 480, 486, "下方：流速小", "压强大", sub(A[1], 0.5, 1), A[2], { c1: "aux", c2: "ok" });
    // 升力
    const c = [XM, YC - 12], Lf = 70 * d.dp, Lg = 70;
    if (A[3] > 0){
      const l = Lf * easeOut(A[3]);
      arrow(g, c[0], c[1], c[0], c[1] - l, "main", 4);
      T(g, c[0] + 14, c[1] - Lf + 8, "升力 `F`", { size: 20, fill: "main", weight: 600, opacity: sub(A[3], 0.4, 1) });
    }
    if (A[4] > 0){
      arrow(g, c[0] - 0, c[1] + 4, c[0], c[1] + 4 + Lg * easeOut(sub(A[4], 0, 0.5)), "key", 4);
      T(g, c[0] + 14, c[1] + Lg + 4, "重力 `G`", { size: 20, fill: "key", weight: 600, opacity: sub(A[4], 0.3, 0.6) });
      S(g, "circle", { cx: c[0], cy: c[1], r: 4.5, fill: "ink" });
      const txt = P.lv > 3 ? "升力大于重力，飞机能向上升" : P.lv === 3 ? "升力等于重力，飞机能保持高度" : "升力小于重力，还飞不起来";
      T(g, 480, 532, txt, { size: 23, anchor: "middle", fill: "key", weight: 600, opacity: sub(A[4], 0.5, 1) });
    }
  }

  // 3. 站台安全线（俯视图）
  function drawPlatform(g, P, s, k, d, A){
    const EDGE = 380, SAFE = 320, TT = 418, TB = 508;
    // 站台
    S(g, "rect", { x: 20, y: 84, width: 920, height: EDGE - 84, fill: "soft", opacity: A[0] });
    S(g, "line", { x1: 20, y1: EDGE, x2: 940, y2: EDGE, stroke: "ink", "stroke-width": 3, opacity: A[0] });
    S(g, "line", { x1: 20, y1: SAFE, x2: 940, y2: SAFE, stroke: "key", "stroke-width": 3, "stroke-dasharray": "16 10", opacity: A[0] });
    T(g, 930, SAFE - 10, "安全线", { size: 18, anchor: "end", fill: "key", weight: 600, opacity: A[0] });
    T(g, 930, 112, "站台", { size: 19, anchor: "end", opacity: A[0] });
    // 列车：第 1 步驶入
    const dx = s === 0 ? -900 * (1 - ease(sub(k, 0, 0.7))) : 0;
    S(g, "rect", { x: 30 + dx, y: TT, width: 900, height: TB - TT, rx: 14, fill: "mainS", stroke: "ink", "stroke-width": 2.6 });
    for (let i = 0; i < 6; i++){ const x = 130 + i * 140 + dx; if (x > 920) continue; S(g, "line", { x1: x, y1: TT, x2: x, y2: TB, stroke: "ink", "stroke-width": 1.4, opacity: 0.5 }); }
    const aT = s === 0 ? sub(k, 0.7, 1) : 1;
    T(g, 66, 470, "列车", { size: 20, opacity: aT });
    arrow(g, 130, 463, 230, 463, "main", 3.4, { opacity: aT });
    // 流线：靠近列车处密而快
    if (A[1] > 0){
      const phase = (A[1] + A[2] + A[3] + A[4]) * 110 * d.vr, n = P.lv + 1;
      for (let j = 0; j < n; j++){ const y = 386 + (n === 1 ? 14 : j * 26 / (n - 1));
        stream(g, [[24, y], [936, y]], { prog: ease(A[1]), color: "main", width: 1.7, gap: 84, head: 5, phase: phase + j * 37, opacity: 0.9 }); }
      stream(g, [[24, 372], [936, 372]], { prog: ease(A[1]), color: "main", width: 1.6, gap: 120, phase: phase * 0.6, opacity: 0.7 });
    }
    // 人（俯视：肩膀 + 头）
    const shift = 16 * d.dp / 1.96 * ease(A[4]);
    const person = (x, y, col, op) => { const gg = S(g, "g", { opacity: op });
      S(gg, "ellipse", { cx: x, cy: y, rx: 22, ry: 11, fill: "obj", stroke: col, "stroke-width": 2.4 });
      S(gg, "circle", { cx: x, cy: y, r: 9, fill: "obj", stroke: col, "stroke-width": 2.4 }); };
    const ax = 360, ay = 350 + shift;
    person(ax, ay, A[4] > 0.5 ? "key" : "ink", A[0]);
    person(640, 230, A[4] > 0.5 ? "ok" : "ink", A[0]);
    T(g, 692, 236, "站在安全线外", { size: 18, opacity: A[0] * (1 - sub(A[4], 0.4, 0.8)) });
    T(g, ax - 32, ay + 6, "站在安全线内", { size: 18, anchor: "end", opacity: A[0] * (1 - sub(A[4], 0.4, 0.8)) });
    // 流速、压强
    pair(g, 540, 364, "流速大", "压强小", sub(A[1], 0.5, 1), A[2]);
    pair(g, 190, 290, "流速小", "压强大", sub(A[1], 0.5, 1), A[2], { c1: "aux", c2: "ok" });
    // 压力差
    if (A[3] > 0){
      const len = 50 * d.dp, l = len * easeOut(A[3]), top = ay - 11 - 6 - l;
      arrow(g, ax, top, ax, ay - 13, "main", 3.6);
      T(g, ax + 14, ay - 17 - len / 2 + 6, "压力差", { size: 18, fill: "main", weight: 600, opacity: sub(A[3], 0.3, 1) });
    }
    if (A[4] > 0){
      T(g, ax - 32, ay + 7, "危险", { size: 20, anchor: "end", fill: "key", weight: 600, opacity: sub(A[4], 0.5, 1) });
      T(g, 692, 236, "安全", { size: 20, fill: "ok", weight: 600, opacity: sub(A[4], 0.5, 1) });
    }
  }

  return {
    id: "phys-pressure-flow", subject: "物理", module: "压强", title: "流体压强与流速",
    desc: "三个情景（向两张纸中间吹气、机翼的升力、站台安全线）演示流体流速大处压强小：画出流线（密处流速大）、标出压强大小、画压力差并解释现象；流速档位决定压力差大小。",
    kps: ["流体压强与流速的关系", "飞机的升力", "站台安全线", "向两张纸中间吹气"],
    params: [
      { key: "scene", label: "情景", values: ["paper", "wing", "platform"], names: ["向两张纸中间吹气", "机翼的升力", "站台安全线"] },
      { key: "lv", label: "流速档位（1 最慢，5 最快）", min: 1, max: 5, step: 1 } ],
    presets: [
      { name: "向两张纸中间吹气", p: { scene: "paper", lv: 3 } },
      { name: "机翼的升力", p: { scene: "wing", lv: 3 } },
      { name: "站台安全线", p: { scene: "platform", lv: 4 } },
      { name: "机翼：速度不够，飞不起来", p: { scene: "wing", lv: 1 } },
      { name: "机翼：速度大，升力大于重力", p: { scene: "wing", lv: 5 } },
      { name: "使劲吹两张纸中间", p: { scene: "paper", lv: 5 } } ],
    stepNames: ["情景", "画出气流", "流速与压强", "压力差", "解释现象"],
    caption(P, s){
      const d = build(P), faster = d.vr > 1.01, slower = d.vr < 0.99;
      const sc = P.scene;
      if (sc === "paper") switch (s){
        case 0: return `两张纸自然下垂、平行地挂着。向两张纸的<b>中间</b>吹气，它们会被吹开吗？`;
        case 1: return `气流从两纸中间通过，这里流线密，<b>流速大</b>；两纸外侧的空气几乎不动，流速小。`;
        case 2: return `流体在<b>流速大的地方压强小</b>：两纸中间压强小，外侧压强大。`;
        case 3: return `每张纸外侧受到的压力大于内侧，产生指向中间的<b>压力差</b>。吹得越快，压力差越大。`;
        default: return `所以两张纸<b>向中间靠拢</b>，而不是被吹开。结论：流体在流速越大的位置，压强越小。`;
      }
      if (sc === "wing") switch (s){
        case 0: return `机翼的横截面上凸下平。飞机向前飞，相当于空气从前向后流过机翼。`;
        case 1: return `机翼上方的流线密，<b>流速大</b>；下方的流线疏，流速小。`;
        case 2: return `流速大的地方压强小：机翼<b>上方压强小，下方压强大</b>。`;
        case 3: return `下表面受到向上的压力大于上表面受到向下的压力，这个压力差就是<b>升力</b>。`;
        default: return `飞行速度${d.name}时，升力${faster ? "大于" : slower ? "小于" : "等于"}重力。速度越大，升力越大，飞机达到一定速度才能起飞。`;
      }
      switch (s){
        case 0: return `俯视图：列车高速驶过站台，一个人站在安全线以内，另一个人站在安全线以外。`;
        case 1: return `列车带动附近的空气高速流动：靠近列车处<b>流速大</b>，离列车远处空气几乎不动。`;
        case 2: return `流速大处压强小：人<b>靠列车一侧压强小</b>，背后一侧压强大。`;
        case 3: return `人前后受到的压力不相等，压力差把人<b>推向列车</b>。车速越大，压力差越大。`;
        default: return `站得太近会被“推”向列车，非常危险。所以候车时<b>必须站在安全线以外</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), A = [0, 1, 2, 3, 4].map(i => vis(s, k, i));
      T(g, 24, 38, "流体压强与流速", { size: 27, fill: "main", weight: 600, halo: false });
      if (P.scene === "platform") T(g, 232, 38, "（俯视图）", { size: 18, fill: "aux", halo: false });
      T(g, 936, 38, SPEEDNAME[P.scene] + "：" + d.name, { size: 19, anchor: "end", fill: "aux", halo: false });
      if (P.scene === "paper") drawPaper(g, P, s, k, d, A);
      else if (P.scene === "wing") drawWing(g, P, s, k, d, A);
      else drawPlatform(g, P, s, k, d, A);
      if (A[4] > 0) T(g, 480, 570, "结论：流速越大的位置，压强越小", { size: 24, anchor: "middle", fill: "ok", weight: 600, opacity: sub(A[4], 0.6, 1) });
    }
  };
})());
