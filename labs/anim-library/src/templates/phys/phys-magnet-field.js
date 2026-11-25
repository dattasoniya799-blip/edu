/* 磁场与磁感线：用“磁荷”模型数值积分画磁感线（磁体外部），小磁针按该点磁场方向转动 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, vis, sub, geo, pulse } = JY;
  const BOX = [30, 56, 930, 508];                                          // 磁感线、小磁针所在区域
  const NAME = { bar: "条形磁体的磁场", horseshoe: "蹄形磁体的磁场", unlike: "异名磁极之间的磁场", like: "同名磁极之间的磁场", earth: "地磁场" };

  const rectPoly = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const inPoly = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++){ const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  /* 一根条形磁体：从 x0 到 x1，中心高 y，半高 h；nLeft 为 true 表示左端是 N 极。返回画法、磁荷、N 极的出发点 */
  function barMag(x0, x1, y, h, nLeft){
    const q = [], inset = 10, ys = [-0.55, 0, 0.55];
    ys.forEach(f => { q.push([nLeft ? x0 + inset : x1 - inset, y + f * h, 1 / 3]); q.push([nLeft ? x1 - inset : x0 + inset, y + f * h, -1 / 3]); });
    return { kind: "bar", x0, x1, y, h, nLeft, poly: rectPoly(x0, y - h, x1, y + h), q,
      starts: [{ c: [nLeft ? x0 + inset : x1 - inset, y], dir: [nLeft ? -1 : 1, 0], spread: 160 }] };
  }
  function build(type){
    if (type === "bar") return { mags: [barMag(330, 630, 282, 30, true)] };
    if (type === "unlike") return { mags: [barMag(110, 380, 282, 28, false), barMag(560, 830, 282, 28, false)] };
    if (type === "like") return { mags: [barMag(110, 380, 282, 28, false), barMag(560, 830, 282, 28, true)] };
    if (type === "horseshoe"){
      const cx = 480, yt = 212, yb = 330, Ro = 100, Ri = 48, poly = [];
      poly.push([cx - Ro, yt]); poly.push([cx - Ri, yt]);
      for (let i = 0; i <= 24; i++){ const a = Math.PI - Math.PI * i / 24; poly.push([cx + Ri * Math.cos(a), yb + Ri * Math.sin(a)]); }
      poly.push([cx + Ri, yt]); poly.push([cx + Ro, yt]);
      for (let i = 0; i <= 24; i++){ const a = Math.PI * i / 24; poly.push([cx + Ro * Math.cos(a), yb + Ro * Math.sin(a)]); }
      const xa = cx - (Ro + Ri) / 2, xb = cx + (Ro + Ri) / 2, q = [];
      [-0.6, 0, 0.6].forEach(f => { q.push([xa + f * (Ro - Ri) / 2, yt + 10, 1 / 3]); q.push([xb + f * (Ro - Ri) / 2, yt + 10, -1 / 3]); });
      return { mags: [{ kind: "u", poly, q, cx, yt, yb, Ro, Ri, xa, xb, starts: [{ c: [xa, yt + 10], dir: [0, -1], spread: 165 }] }] };
    }
    // 地磁场：地球内部一根倾斜约 11° 的“条形磁体”，S 极在地理北极附近
    const C = [480, 280], R = 112, tilt = geo.rad(11), u = [Math.sin(tilt), -Math.cos(tilt)];  // u：指向地磁南极（地理北极附近）
    const sP = geo.add(C, geo.mul(u, R * 0.42)), nP = geo.sub(C, geo.mul(u, R * 0.42)), poly = [];
    for (let i = 0; i < 64; i++){ const a = i / 64 * 2 * Math.PI; poly.push([C[0] + R * Math.cos(a), C[1] + R * Math.sin(a)]); }
    return { earth: { C, R, u, sP, nP }, mags: [{ kind: "earth", poly, q: [[sP[0], sP[1], -1], [nP[0], nP[1], 1]], starts: [{ c: nP, dir: [-u[0], -u[1]], spread: 170 }] }] };
  }
  /* 平面（二维）模型：场强与距离成反比，画出的磁感线与课本插图一致 */
  function field(B, p){
    let bx = 0, by = 0;
    for (const m of B.mags) for (const [x, y, q] of m.q){ const dx = p[0] - x, dy = p[1] - y, r2 = dx * dx + dy * dy + 4, f = q / r2; bx += f * dx; by += f * dy; }
    return [bx, by];
  }
  const inMag = (B, p) => B.mags.some(m => inPoly(p, m.poly));
  const inBox = (p, m = 0) => p[0] >= BOX[0] - m && p[0] <= BOX[2] + m && p[1] >= BOX[1] - m && p[1] <= BOX[3] + m;
  /* 从 p0 沿磁场方向（sgn=1）或逆着磁场方向（sgn=−1）积分（RK4，步长 3 px），到达磁极附近或出了区域就停 */
  function trace(B, p0, sgn){
    const pts = [p0], h = 3, ends = B.mags.flatMap(m => m.q.filter(q => q[2] * sgn < 0));
    const dir = p => { const b = field(B, p), l = Math.hypot(b[0], b[1]); return l < 1e-14 ? [0, 0] : [sgn * b[0] / l, sgn * b[1] / l]; };
    let p = p0;
    for (let i = 0; i < 1400; i++){
      const k1 = dir(p), k2 = dir(geo.add(p, geo.mul(k1, h / 2))), k3 = dir(geo.add(p, geo.mul(k2, h / 2))), k4 = dir(geo.add(p, geo.mul(k3, h)));
      const d = [(k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6, (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6];
      if (Math.hypot(d[0], d[1]) < 1e-6) break;
      p = geo.add(p, geo.mul(geo.unit(d), h)); pts.push(p);
      if (ends.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 5)) break;
      if (!inBox(p, 6)) break;
    }
    return pts;
  }
  /* 过 p0 的一整条磁感线：先逆着磁场找到它的起点（N 极一侧），再顺着磁场走到终点。点的顺序就是磁场方向 */
  const fullLine = (B, p0) => trace(B, p0, -1).reverse().concat(trace(B, p0, 1).slice(1));
  /* 折线里看得见（在磁体外、区域内）的最长一段的中点，用来放箭头 */
  function arrowAt(B, pts){
    let best = null, cur = null;
    for (let i = 0; i < pts.length; i++){ const ok = !inMag(B, pts[i]) && inBox(pts[i], -10);
      if (ok){ if (!cur) cur = { a: i, b: i }; else cur.b = i; } else if (cur){ if (!best || cur.b - cur.a > best.b - best.a) best = cur; cur = null; } }
    if (cur && (!best || cur.b - cur.a > best.b - best.a)) best = cur;
    if (!best || best.b - best.a < 8) return null;
    const m = Math.floor((best.a + best.b) / 2); return { p: pts[m], d: geo.unit(geo.sub(pts[m + 1], pts[m - 1])), idx: m };
  }
  /* 第 5 步圈出的“密”“疏”两处，以及标注的位置 */
  const REG = {
    bar: { d: [292, 282], dl: [292, 346, "middle"], s: [480, 462], sl: [480, 412, "middle"] },
    horseshoe: { d: [480, 218], dl: [480, 166, "middle"], s: [800, 440], sl: [800, 390, "middle"] },
    unlike: { d: [470, 282], dl: [470, 346, "middle"], s: [470, 462], sl: [470, 412, "middle"] },
    like: { d: [400, 236], dl: [400, 184, "middle"], s: [470, 282], sl: [470, 346, "middle"] },
    earth: { d: [572, 158], dl: [618, 164, "start"], s: [800, 280], sl: [800, 342, "middle"] } };
  /* 每种磁体选一组“种子点”，过每个种子点画一条完整的磁感线。离磁体越远，种子点间隔越大，所以远处的线自然变疏 */
  const gap = (i, a0, a1, a2) => a0 + a1 * i + a2 * i * i;
  function seeds(type, n, B){
    const m = n / 2, out = [], push = (x, y) => { if (inBox([x, y], -12) && !inMag(B, [x, y])) out.push([x, y]); };
    if (type === "bar"){ for (let i = 0; i < m; i++){ const d = gap(i, 40, 15, 4.5); push(480, 282 - d); push(480, 282 + d); }
      [[300, 282], [660, 282], [306, 252], [306, 312], [654, 252], [654, 312]].forEach(p => push(...p)); }
    else if (type === "horseshoe"){ const B0 = B.mags[0];
      [226, 256, 290].slice(0, m > 4 ? 3 : 2).forEach(y => push(480, y));
      for (let i = 0; i < m; i++) push(480, B0.yt - 18 - gap(i, 0, 18, 6));
      for (let i = 0; i < Math.max(1, m - 3); i++) push(480, B0.yb + B0.Ro + 16 + 28 * i);
      [[B0.xa, B0.yt - 40], [B0.xb, B0.yt - 40]].forEach(p => push(...p)); }
    else if (type === "unlike"){ for (let i = 0; i < 3; i++){ push(470, 282 - 12 * i); if (i) push(470, 282 + 12 * i); }
      for (let i = 0; i < m - 1; i++){ const d = gap(i, 50, 22, 6); push(470, 282 - d); push(470, 282 + d); }
      [245, 695].forEach(x => { for (let i = 0; i < 2; i++){ const d = gap(i, 40, 22, 0); push(x, 282 - d); push(x, 282 + d); } });
      [[90, 282], [850, 282]].forEach(p => push(...p)); }
    else if (type === "like"){ [430, 510].forEach(x => [0, 10, 22, 36].slice(0, m > 4 ? 4 : 3).forEach(d => { push(x, 282 - d); if (d) push(x, 282 + d); }));
      [245, 695].forEach(x => { for (let i = 0; i < m - 1; i++){ const d = gap(i, 40, 16, 5); push(x, 282 - d); push(x, 282 + d); } });
      [[90, 282], [850, 282]].forEach(p => push(...p)); }
    else { const { C, R, u } = B.earth, nn = [-u[1], u[0]];
      for (let i = 0; i < m; i++){ const d = R + gap(i, 10, 20, 7); push(...geo.add(C, geo.mul(nn, d))); push(...geo.sub(C, geo.mul(nn, d))); }
      push(...geo.add(C, geo.mul(u, R + 30))); push(...geo.sub(C, geo.mul(u, R + 30))); }
    return out;
  }
  const CACHE = {};
  function lines(type, n){
    const key = type + n; if (CACHE[key]) return CACHE[key];
    const B = build(type), out = seeds(type, n, B).map(p0 => { const pts = fullLine(B, p0); return { pts, arrow: arrowAt(B, pts) }; });
    return (CACHE[key] = { B, lines: out });
  }
  /* 小磁针的位置：网格点，避开磁体 */
  function needles(type, B){
    const out = [];
    if (type === "earth"){ const { C, R } = B.earth;
      for (let i = 0; i < 12; i++){ const a = i / 12 * 2 * Math.PI + Math.PI / 12; out.push([C[0] + (R + 34) * Math.cos(a), C[1] + (R + 34) * Math.sin(a)]); }
    } else for (let y = 100; y <= 470; y += 74) for (let x = 78; x <= 890; x += 82){ const p = [x, y];
      const near = B.mags.some(m => inPoly(p, m.poly) || m.poly.some((q, i) => { const r = m.poly[(i + 1) % m.poly.length]; return geo.dist(p, geo.foot(p, q, r)) < 26 && geo.dot(geo.sub(p, q), geo.sub(r, q)) > 0 && geo.dot(geo.sub(p, r), geo.sub(q, r)) > 0 || geo.dist(p, q) < 26; }));
      if (!near) out.push(p); }
    return out.map((p, i) => { const b = field(B, p); return { p, ang: Math.atan2(b[1], b[0]), a0: ((i * 137) % 360) * Math.PI / 180 }; });
  }
  function needle(g, c, ang, o = {}){
    const L = o.len || 15, w = o.w || 4.5, u = [Math.cos(ang), Math.sin(ang)], n = [-u[1], u[0]];
    const tipN = geo.add(c, geo.mul(u, L)), tipS = geo.sub(c, geo.mul(u, L)), s1 = geo.add(c, geo.mul(n, w)), s2 = geo.sub(c, geo.mul(n, w));
    const gg = S(g, "g", { opacity: o.opacity });
    JY.poly(gg, [tipN, s1, s2], { fill: "key", stroke: "ink", width: 1.4 });
    JY.poly(gg, [tipS, s1, s2], { fill: "bg", stroke: "ink", width: 1.4 });
    S(gg, "circle", { cx: c[0], cy: c[1], r: 1.8, fill: "ink" });
  }
  function drawMag(g, B, m, op){
    const gg = S(g, "g", { opacity: op });
    if (m.kind === "bar"){ const xm = (m.x0 + m.x1) / 2, left = m.nLeft ? "N" : "S", right = m.nLeft ? "S" : "N";
      S(gg, "rect", { x: m.x0, y: m.y - m.h, width: xm - m.x0, height: 2 * m.h, fill: left === "N" ? "key" : "main" });
      S(gg, "rect", { x: xm, y: m.y - m.h, width: m.x1 - xm, height: 2 * m.h, fill: right === "N" ? "key" : "main" });
      S(gg, "rect", { x: m.x0, y: m.y - m.h, width: m.x1 - m.x0, height: 2 * m.h, fill: "none", stroke: "ink", "stroke-width": 2.6 });
      T(gg, m.x0 + 26, m.y + 9, left, { size: 26, anchor: "middle", fill: "bg", weight: 700, halo: false });
      T(gg, m.x1 - 26, m.y + 9, right, { size: 26, anchor: "middle", fill: "bg", weight: 700, halo: false });
    } else if (m.kind === "u"){
      JY.poly(gg, m.poly, { fill: "shade", stroke: "none" });
      const tip = 52;
      S(gg, "rect", { x: m.cx - m.Ro, y: m.yt, width: m.Ro - m.Ri, height: tip, fill: "key" });
      S(gg, "rect", { x: m.cx + m.Ri, y: m.yt, width: m.Ro - m.Ri, height: tip, fill: "main" });
      JY.poly(gg, m.poly, { fill: "none", stroke: "ink", width: 2.6 });
      T(gg, m.xa, m.yt + 36, "N", { size: 26, anchor: "middle", fill: "bg", weight: 700, halo: false });
      T(gg, m.xb, m.yt + 36, "S", { size: 26, anchor: "middle", fill: "bg", weight: 700, halo: false });
    } else {
      const { C, R, u, sP, nP } = B.earth;
      S(gg, "circle", { cx: C[0], cy: C[1], r: R, fill: "mainS", stroke: "ink", "stroke-width": 2.6 });
      // 地理两极的连线（地轴）与内部的“磁体”
      S(gg, "line", { x1: C[0], y1: C[1] - R - 64, x2: C[0], y2: C[1] + R + 64, stroke: "aux", "stroke-width": 2, "stroke-dasharray": "7 6" });
      const n = [-u[1], u[0]], w = 13, a = geo.add(C, geo.mul(u, R * 0.55)), b = geo.sub(C, geo.mul(u, R * 0.55));
      const quad = (p, q, fill) => JY.poly(gg, [geo.add(p, geo.mul(n, w)), geo.add(q, geo.mul(n, w)), geo.sub(q, geo.mul(n, w)), geo.sub(p, geo.mul(n, w))], { fill, stroke: "ink", width: 2, dash: "6 4", fillOpacity: 0.55 });
      quad(a, C, "main"); quad(C, b, "key");
      T(gg, sP[0], sP[1] + 7, "S", { size: 20, anchor: "middle", weight: 700, halo: false });
      T(gg, nP[0], nP[1] + 7, "N", { size: 20, anchor: "middle", weight: 700, halo: false });
    }
  }

  return {
    id: "phys-magnet-field", subject: "物理", module: "电与磁", title: "磁场与磁感线",
    desc: "画条形磁体、蹄形磁体、两个异名磁极相对、两个同名磁极相对或地磁场周围的磁场：先放小磁针看各点磁场方向，再按数值计算画出磁感线，说明磁感线的方向和疏密。讲磁场、磁感线、地磁场时用。",
    kps: ["磁场的方向（小磁针静止时 N 极的指向）", "磁感线的方向与疏密", "常见磁体的磁感线分布", "地磁场"],
    params: [
      { key: "magnet", label: "磁体", values: ["bar", "horseshoe", "unlike", "like", "earth"], names: ["条形磁体", "蹄形磁体", "两个异名磁极相对", "两个同名磁极相对", "地磁场"] },
      { key: "n", label: "每个 N 极画出的磁感线条数", min: 6, max: 14, step: 2, optional: true } ],
    presets: [
      { name: "条形磁体", p: { magnet: "bar", n: 12 } },
      { name: "蹄形磁体", p: { magnet: "horseshoe", n: 12 } },
      { name: "两个异名磁极相对", p: { magnet: "unlike", n: 10 } },
      { name: "两个同名磁极相对", p: { magnet: "like", n: 10 } },
      { name: "地磁场", p: { magnet: "earth", n: 12 } } ],
    stepNames: ["磁体", "放小磁针", "磁场的方向", "画磁感线", "疏密与强弱", "假想的曲线"],
    caption(P, s){
      const t = P.magnet, e = t === "earth";
      switch (s){
        case 0: return e ? `地球本身是一个巨大的磁体，周围存在<b>地磁场</b>。地磁的南极在地理北极附近，地磁的北极在地理南极附近。`
          : `${{ bar: "一根条形磁体", horseshoe: "一个蹄形磁体", unlike: "两根条形磁体，<b>异名磁极</b>（N 极与 S 极）相对", like: "两根条形磁体，<b>同名磁极</b>（N 极与 N 极）相对" }[t]}，红色一端是 N 极，蓝色一端是 S 极。`;
        case 1: return `在${e ? "地球" : "磁体"}周围放上许多小磁针。它们静止时，<b>不同位置的 N 极指向不同</b>，说明周围存在磁场。`;
        case 2: return `物理学规定：<b>小磁针静止时 N 极所指的方向，就是该点磁场的方向</b>。${e ? "地面上小磁针的 N 极大致指向地理北极。" : ""}`;
        case 3: return e ? `顺着各点的磁场方向画出带箭头的曲线，就是<b>磁感线</b>。地球外部，磁感线从地理南极附近出来，回到地理北极附近。`
          : t === "like" ? `顺着各点的磁场方向画出带箭头的曲线，就是<b>磁感线</b>。两个 N 极之间磁感线互相排斥、向外弯开，中间几乎没有。`
          : `顺着各点的磁场方向画出带箭头的曲线，就是<b>磁感线</b>。磁体外部，磁感线<b>从 N 极出发，回到 S 极</b>。`;
        case 4: return `磁感线的疏密表示磁场的强弱：<b>磁感线越密，磁场越强</b>。${e ? "两极附近最密。" : t === "unlike" ? "两极之间的磁感线又密又直。" : t === "like" ? "两个 N 极正中间几乎没有磁场。" : "磁极附近最密，磁场最强。"}`;
        default: return `磁场是真实存在的，但<b>磁感线是为了描述磁场而假想的曲线</b>，并不存在。${e ? "宋代沈括最早记述了地理两极与地磁两极并不重合。" : "任意两条磁感线都不相交。"}`;
      }
    },
    draw(g, P, s, k){
      const type = P.magnet, n = P.n || 10, { B, lines: LS } = lines(type, n);
      T(g, 24, 38, NAME[type], { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const cp = JY.uid("mf"); S(S(S(g, "defs", {}), "clipPath", { id: cp }), "rect", { x: BOX[0], y: BOX[1], width: BOX[2] - BOX[0], height: BOX[3] - BOX[1] });
      // 磁感线
      if (a3 > 0){ const gl = S(g, "g", { "clip-path": `url(#${cp})` }), t = ease(sub(a3, 0, 0.75)), dash = a5 > 0 ? "8 6" : null;
        LS.forEach(L => { const m = Math.max(2, Math.round(L.pts.length * t));
          JY.poly(gl, L.pts.slice(0, m), { close: false, stroke: "main", width: 2.2, dash, opacity: 1 - 0.25 * a5 });
          if (L.arrow && m > L.arrow.idx){ const { p, d } = L.arrow, nn = [-d[1], d[0]], tip = geo.add(p, geo.mul(d, 7)), b = geo.sub(p, geo.mul(d, 6));
            JY.poly(gl, [tip, geo.add(b, geo.mul(nn, 6)), geo.sub(b, geo.mul(nn, 6))], { fill: "main", stroke: "none", opacity: sub(a3, 0.6, 1) }); } }); }
      // 磁体
      B.mags.forEach(m => drawMag(g, B, m, ease(sub(a0, 0, 0.6))));
      if (type === "earth"){ const { C, R, sP, nP } = B.earth, op = sub(a0, 0.4, 1);
        T(g, C[0] - 12, C[1] - R - 60, "地理北极", { size: 18, anchor: "end", fill: "aux", opacity: op });
        T(g, C[0] - 12, C[1] + R + 72, "地理南极", { size: 18, anchor: "end", fill: "aux", opacity: op });
        T(g, sP[0] + 20, sP[1] + 6, "地磁南极", { size: 17, fill: "main", weight: 600, opacity: op });
        T(g, nP[0] + 20, nP[1] + 12, "地磁北极", { size: 17, fill: "key", weight: 600, opacity: op }); }
      // 小磁针
      const NS = needles(type, B), hi = (() => { const probe = { bar: [480, 174], horseshoe: [480, 140], unlike: [470, 190], like: [470, 140], earth: [660, 262] }[type];
        let bi = 0; NS.forEach((q, i) => { if (geo.dist(q.p, probe) < geo.dist(NS[bi].p, probe)) bi = i; }); return bi; })();
      if (a1 > 0) NS.forEach((q, i) => {
        const t = sub(a1, 0, 0.9); let d = q.a0 - q.ang; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        const ang = q.ang + d * (1 - easeOut(t)) * Math.cos(3 * Math.PI * t);
        const op = sub(a1, 0, 0.2) * (i === hi ? 1 : 1 - 0.45 * a3) * (i === hi ? 1 : 1 - 0.3 * a2 * (1 - a3));
        needle(g, q.p, ang, { opacity: op, len: i === hi && a2 > 0 ? 15 + 5 * a2 : 15 }); });
      // 第 3 步：该点的磁场方向
      if (a2 > 0){ const q = NS[hi], u = [Math.cos(q.ang), Math.sin(q.ang)], a = geo.add(q.p, geo.mul(u, 26)), b = geo.add(q.p, geo.mul(u, 26 + 46 * ease(sub(a2, 0, 0.6))));
        JY.arrow(g, a[0], a[1], b[0], b[1], "key", 3.4, { opacity: 1 - a3 * 0.6 });
        if (s === 2) pulse(g, q.p, sub(k, 0, 0.6), "key", 22);
        const lab = type === "earth" ? [q.p[0] + 74, q.p[1] + 6] : [q.p[0], q.p[1] - 36];
        T(g, lab[0], lab[1], "N 极所指：该点磁场方向", { size: 18, anchor: type === "earth" ? "start" : "middle", fill: "key", weight: 600, opacity: sub(a2, 0.4, 1) * (1 - a3) }); }
      // 第 5 步：疏密
      if (a4 > 0){ const R = REG[type], t1 = sub(a4, 0, 0.5), t2 = sub(a4, 0.4, 0.9);
        JY.circle(g, R.d, 38, { stroke: "key", width: 2.6, dash: "6 5", progress: t1 });
        JY.circle(g, R.s, 38, { stroke: "ok", width: 2.6, dash: "6 5", progress: t2 });
        T(g, R.dl[0], R.dl[1], "密：磁场强", { size: 19, anchor: R.dl[2], fill: "key", weight: 600, opacity: t1 });
        T(g, R.sl[0], R.sl[1], "疏：磁场弱", { size: 19, anchor: R.sl[2], fill: "ok", weight: 600, opacity: t2 }); }
      // 底部结论
      const e = type === "earth";
      const msg = [[3, e ? "地球外部：磁感线从地理南极附近出来，回到地理北极附近" : "磁体外部：磁感线从 N 极出发，回到 S 极", "main"],
        [4, "磁感线越密的地方，磁场越强", "key"], [5, "磁感线是假想的曲线，实际并不存在", "ok"]];
      msg.forEach(([i, t, c], j) => { const op = vis(s, k, i) * (j < 2 ? 1 - vis(s, k, i + 1) : 1); if (op > 0) T(g, 480, 556, t, { size: 25, anchor: "middle", fill: c, weight: 600, opacity: op }); });
    }
  };
})());
