/* 电流的磁场与安培定则：奥斯特实验 → 通电螺线管 → 外部磁场 → 安培定则 → 改变 N 极 → 小磁针。N、S 极由绕向和电流方向算出 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, vis, sub, geo, pulse } = JY;
  const C = [560, 322], HL = 160, R = 58, TURNS = 7, OB = 0.1;           // 螺线管中心、半长、半径、匝数、斜投影系数
  const BOX = [320, 62, 790, 470], YB = 490;                               // 磁感线区域；电源所在高度

  /* 螺线管几何：s=+1 时正面导线左低右高，s=−1 时左高右低；entry 为电流流入的一端 */
  function solve(P){
    const s = P.winding === "a" ? 1 : -1, fromLeft = P.entry === "left";
    const dirT = fromLeft ? 1 : -1;                                        // 电流沿参数 t 增大的方向流（从左端流入）还是相反
    const frontUp = s * dirT > 0;                                          // 正面导线上电流向上？
    const nLeft = frontUp;                                                 // 右手螺旋：正面电流向上 → 磁场沿 −x → N 极在左端
    return { s, fromLeft, dirT, frontUp, nLeft };
  }
  /* 画一个螺线管（中心 c，半长 hl，半径 r，匝数 n）。返回导线两端点 */
  function coil(g, c, hl, r, n, s, dirT, o = {}){
    const t0 = -s * Math.PI / 2, t1 = t0 + 2 * Math.PI * n, N = n * 48;
    const P3 = t => [c[0] - hl + 2 * hl * (t - t0) / (t1 - t0), r * Math.sin(s * t), r * Math.cos(s * t)];
    const scr = q => [q[0] + OB * q[2], c[1] - q[1]];
    const back = [], front = []; let cur = null, curF = null;
    for (let i = 0; i <= N; i++){ const t = t0 + (t1 - t0) * i / N, q = P3(t), f = q[2] > 0, p = scr(q);
      if (curF !== f){ if (cur) (curF ? front : back).push(cur); cur = cur ? [cur[cur.length - 1]] : []; curF = f; }
      cur.push(p); }
    if (cur) (curF ? front : back).push(cur);
    const gg = S(g, "g", { opacity: o.opacity });
    back.forEach(pts => JY.poly(gg, pts, { close: false, stroke: "aux", width: o.thin ? 1.4 : 2, dash: o.thin ? "3 3" : "5 5" }));
    if (o.core) S(gg, "rect", { x: c[0] - hl - 2, y: c[1] - r * 0.55, width: 2 * hl + 4, height: r * 1.1, rx: 3, fill: "shade", stroke: "none", opacity: 0.6 });
    front.forEach(pts => JY.poly(gg, pts, { close: false, stroke: "ink", width: o.thin ? 2.2 : 3 }));
    // 正面每段导线中点画电流方向（红箭头）
    if (o.arrows > 0) for (let j = 0; j < n; j++){ const tm = 2 * Math.PI * (j + (s < 0 ? 1 : 0));          // s·t 为 2π 的整数倍处，导线在最前面
      const q = P3(tm), q2 = P3(tm + 0.05 * dirT), a = scr(q), b = scr(q2), u = geo.unit(geo.sub(b, a)), nn = [-u[1], u[0]], hs = o.thin ? 5 : 7.5;
      JY.poly(gg, [geo.add(a, geo.mul(u, hs)), geo.add(geo.sub(a, geo.mul(u, hs * 0.8)), geo.mul(nn, hs * 0.75)), geo.sub(geo.sub(a, geo.mul(u, hs * 0.8)), geo.mul(nn, hs * 0.75))], { fill: "key", stroke: "none", opacity: o.arrows }); }
    return { A: scr(P3(t0)), B: scr(P3(t1)) };
  }
  /* 外部磁场：两端面上的“磁荷”（平面模型），用来画磁感线和小磁针 */
  function charges(nLeft){ const q = []; [-0.8, -0.4, 0, 0.4, 0.8].forEach(f => { q.push([C[0] - HL, C[1] + f * R, nLeft ? 0.2 : -0.2]); q.push([C[0] + HL, C[1] + f * R, nLeft ? -0.2 : 0.2]); }); return q; }
  function field(Q, p){ let bx = 0, by = 0; for (const [x, y, q] of Q){ const dx = p[0] - x, dy = p[1] - y, r2 = dx * dx + dy * dy + 4; bx += q * dx / r2; by += q * dy / r2; } return [bx, by]; }
  const inCoil = p => Math.abs(p[0] - C[0]) <= HL && Math.abs(p[1] - C[1]) <= R;
  const inBox = (p, m = 0) => p[0] >= BOX[0] - m && p[0] <= BOX[2] + m && p[1] >= BOX[1] - m && p[1] <= BOX[3] + m;
  function trace(Q, p0, sgn){
    const pts = [p0], h = 3, ends = Q.filter(q => q[2] * sgn < 0);
    const dir = p => { const b = field(Q, p), l = Math.hypot(b[0], b[1]); return l < 1e-14 ? [0, 0] : [sgn * b[0] / l, sgn * b[1] / l]; };
    let p = p0;
    for (let i = 0; i < 1200; i++){ const k1 = dir(p), k2 = dir(geo.add(p, geo.mul(k1, h / 2))), k3 = dir(geo.add(p, geo.mul(k2, h / 2))), k4 = dir(geo.add(p, geo.mul(k3, h)));
      const d = [(k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]) / 6, (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]) / 6]; if (Math.hypot(d[0], d[1]) < 1e-6) break;
      p = geo.add(p, geo.mul(geo.unit(d), h)); pts.push(p);
      if (inCoil(p) || ends.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 5) || !inBox(p, 6)) break; }
    return pts;
  }
  const CACHE = {};
  function lines(nLeft){
    if (CACHE[nLeft]) return CACHE[nLeft];
    const Q = charges(nLeft), seeds = [];
    for (let i = 0; i < 4; i++){ const d = R + 14 + 20 * i + 7 * i * i; seeds.push([C[0], C[1] - d], [C[0], C[1] + d]); }
    seeds.push([C[0] - HL - 34, C[1]], [C[0] + HL + 34, C[1]], [C[0] - HL - 30, C[1] - 30], [C[0] - HL - 30, C[1] + 30], [C[0] + HL + 30, C[1] - 30], [C[0] + HL + 30, C[1] + 30]);
    const out = seeds.filter(p => inBox(p, -10)).map(p0 => { const pts = trace(Q, p0, -1).reverse().concat(trace(Q, p0, 1).slice(1));
      let best = null, cur = null; pts.forEach((p, i) => { const ok = inBox(p, -12) && !inCoil(p); if (ok){ if (!cur) cur = [i, i]; else cur[1] = i; } else if (cur){ if (!best || cur[1] - cur[0] > best[1] - best[0]) best = cur; cur = null; } });
      if (cur && (!best || cur[1] - cur[0] > best[1] - best[0])) best = cur;
      const m = best && best[1] - best[0] > 8 ? Math.floor((best[0] + best[1]) / 2) : -1;
      return { pts, arrow: m > 0 ? { p: pts[m], d: geo.unit(geo.sub(pts[m + 1], pts[m - 1])) } : null }; });
    return (CACHE[nLeft] = { Q, lines: out });
  }
  function needle(g, c, ang, o = {}){
    const L = o.len || 18, w = 5.2, u = [Math.cos(ang), Math.sin(ang)], n = [-u[1], u[0]];
    const tipN = geo.add(c, geo.mul(u, L)), tipS = geo.sub(c, geo.mul(u, L)), s1 = geo.add(c, geo.mul(n, w)), s2 = geo.sub(c, geo.mul(n, w));
    const gg = S(g, "g", { opacity: o.opacity });
    JY.poly(gg, [tipN, s1, s2], { fill: "key", stroke: "ink", width: 1.5 });
    JY.poly(gg, [tipS, s1, s2], { fill: "bg", stroke: "ink", width: 1.5 });
    S(gg, "circle", { cx: c[0], cy: c[1], r: 2.2, fill: "ink" });
  }
  const triHead = (g, p, d, col, sz, op) => { const n = [-d[1], d[0]], b = geo.sub(p, geo.mul(d, sz));
    JY.poly(g, [p, geo.add(b, geo.mul(n, sz * 0.6)), geo.sub(b, geo.mul(n, sz * 0.6))], { fill: col, stroke: "none", opacity: op }); };

  return {
    id: "phys-magnet-current", subject: "物理", module: "电与磁", title: "电流的磁场与安培定则",
    desc: "先演示奥斯特实验，再画通电螺线管：给出电流从哪端流入和线圈绕向，按安培定则算出 N、S 极，画出外部磁感线、两端小磁针的指向，并对比改变电流方向或绕向的结果。判断螺线管极性、小磁针指向、绕线方向的题都可以用。",
    kps: ["奥斯特实验（电流的磁效应）", "通电螺线管的磁场", "安培定则", "通电螺线管的极性与电流方向、绕向的关系"],
    params: [
      { key: "entry", label: "电流方向", values: ["left", "right"], names: ["从左端流入", "从右端流入"] },
      { key: "winding", label: "线圈绕向", values: ["a", "b"], names: ["正面导线左低右高", "正面导线左高右低"] } ],
    presets: [
      { name: "电流从左端流入（绕法一）", p: { entry: "left", winding: "a" } },
      { name: "电流从右端流入（绕法一）", p: { entry: "right", winding: "a" } },
      { name: "电流从左端流入（绕法二）", p: { entry: "left", winding: "b" } },
      { name: "电流从右端流入（绕法二）", p: { entry: "right", winding: "b" } } ],
    stepNames: ["奥斯特实验", "通电螺线管", "外部磁场", "安培定则", "改变 N 极", "小磁针指向"],
    caption(P, s){
      const z = solve(P), nE = z.nLeft ? "左" : "右", sE = z.nLeft ? "右" : "左";
      switch (s){
        case 0: return `<b>奥斯特实验</b>：导线放在小磁针正上方，通电后小磁针偏转。说明<b>通电导线周围存在磁场</b>，磁场方向与电流方向有关。`;
        case 1: return `把导线绕成螺线管，接上电源。电流从${z.fromLeft ? "左" : "右"}端流入，正面看得见的导线上，电流<b>向${z.frontUp ? "上" : "下"}</b>流（红色箭头）。`;
        case 2: return `通电螺线管外部的磁场<b>和条形磁体的磁场相似</b>，两端相当于两个磁极；内部的磁感线从 S 极指向 N 极。`;
        case 3: return `<b>安培定则</b>：用右手握住螺线管，让四指指向电流的方向，大拇指所指的那端就是 <b>N 极</b>。所以${nE}端是 N 极。`;
        case 4: return `只改变电流方向，或只改变绕线方向，N 极都会换到另一端；两者同时改变，N 极位置不变。`;
        default: return `小磁针 N 极指向该点的磁场方向：${nE}端（N 极）外的小磁针 N 极背离螺线管，${sE}端（S 极）外的小磁针 N 极指向螺线管。`;
      }
    },
    draw(g, P, s, k){
      const z = solve(P), a = i => vis(s, k, i), a0 = a(0), a1 = a(1), a2 = a(2), a3 = a(3), a4 = a(4), a5 = a(5);
      T(g, 24, 38, "电流的磁场与安培定则", { size: 27, fill: "main", weight: 600, halo: false });
      // ---- 第 1 步：奥斯特实验（俯视图，导线在小磁针正上方） ----
      { const op = 1 - 0.45 * a1, gg = S(g, "g", { opacity: op });
        S(gg, "rect", { x: 30, y: 58, width: 270, height: 184, rx: 10, fill: "soft" });
        T(gg, 44, 84, "奥斯特实验（俯视图）", { size: 17, fill: "aux", halo: false });
        const on = sub(a0, 0.25, 0.45), rot = ease(sub(a0, 0.4, 0.9)), cx = 165, cy = 150;
        const right = z.fromLeft, defl = geo.rad(62) * rot * (right ? -1 : 1);   // 电流向右时，导线下方磁场在屏幕上朝上
        needle(gg, [cx, cy], defl, { len: 40 });
        S(gg, "line", { x1: 48, y1: cy, x2: 282, y2: cy, stroke: "ink", "stroke-width": 4, opacity: 0.85, "stroke-linecap": "round" });
        if (on > 0){ const x1 = right ? 92 : 238, x2 = right ? 152 : 178; arrow(gg, x1, cy - 20, x2, cy - 20, "key", 3, { opacity: on }); T(gg, (x1 + x2) / 2, cy - 30, "`I`", { size: 19, anchor: "middle", fill: "key", opacity: on }); }
        T(gg, 44, 224, rot > 0.5 ? "通电：小磁针偏转" : "未通电：小磁针与导线平行", { size: 17, fill: rot > 0.5 ? "key" : "ink", halo: false });
        if (s === 0) pulse(gg, [cx, cy], sub(k, 0.4, 0.9), "key", 30); }
      // ---- 第 3 步：外部磁感线（画在螺线管下面） ----
      const { Q, lines: LS } = lines(z.nLeft);
      if (a2 > 0){ const cp = JY.uid("mc"); S(S(S(g, "defs", {}), "clipPath", { id: cp }), "rect", { x: BOX[0], y: BOX[1], width: BOX[2] - BOX[0], height: BOX[3] - BOX[1] });
        const gl = S(g, "g", { "clip-path": `url(#${cp})`, opacity: 1 - 0.35 * a5 }), t = ease(sub(a2, 0, 0.75));
        LS.forEach(L => { const m = Math.max(2, Math.round(L.pts.length * t)); JY.poly(gl, L.pts.slice(0, m), { close: false, stroke: "main", width: 2, opacity: 0.85 });
          if (L.arrow) triHead(gl, L.arrow.p, L.arrow.d, "main", 9, sub(a2, 0.6, 1)); });
        // 内部：从 S 极指向 N 极
        [-0.45, 0, 0.45].forEach(f => { const y = C[1] + f * R, xa = z.nLeft ? C[0] + HL - 6 : C[0] - HL + 6, xb = z.nLeft ? C[0] - HL + 6 : C[0] + HL - 6;
          S(gl, "line", { x1: xa, y1: y, x2: xa + (xb - xa) * t, y2: y, stroke: "main", "stroke-width": 2, opacity: 0.7 });
          if (t >= 1) triHead(gl, [(xa + xb) / 2 + (z.nLeft ? -6 : 6), y], [z.nLeft ? -1 : 1, 0], "main", 8, sub(a2, 0.6, 1)); }); }
      // ---- 第 2 步：螺线管与电源 ----
      if (a1 > 0){ const op = sub(a1, 0, 0.35), flow = sub(a1, 0.45, 0.8);
        const { A, B } = coil(g, C, HL, R, TURNS, z.s, z.dirT, { opacity: op, arrows: flow });
        const gg = S(g, "g", { opacity: op }), xP = 548, xM = 572;
        JY.poly(gg, [A, [A[0], YB], [xP - (z.fromLeft ? 0 : 0) - 0, YB]], { close: false, stroke: "ink", width: 2.6 });
        JY.poly(gg, [B, [B[0], YB], [xM, YB]], { close: false, stroke: "ink", width: 2.6 });
        // 电源：长线为正极，接在电流流入的一端
        const xl = z.fromLeft ? xP : xM, xs = z.fromLeft ? xM : xP;
        S(gg, "line", { x1: xl, y1: YB - 20, x2: xl, y2: YB + 20, stroke: "ink", "stroke-width": 2.6 });
        S(gg, "line", { x1: xs, y1: YB - 10, x2: xs, y2: YB + 10, stroke: "ink", "stroke-width": 5.5 });
        T(gg, xl + (z.fromLeft ? -14 : 14), YB - 22, "+", { size: 20, anchor: "middle", fill: "key", weight: 600 });
        T(gg, xs + (z.fromLeft ? 14 : -14), YB - 22, "−", { size: 20, anchor: "middle", fill: "main", weight: 600 });
        // 导线上的电流方向
        if (flow > 0){ const inX = z.fromLeft ? A[0] : B[0], outX = z.fromLeft ? B[0] : A[0], yy = (A[1] + YB) / 2 + 8;
          arrow(g, inX - 16, yy + 16, inX - 16, yy - 16, "key", 2.8, { opacity: flow, head: 10 });
          arrow(g, outX + 16, yy - 16, outX + 16, yy + 16, "key", 2.8, { opacity: flow, head: 10 });
          T(g, inX - 26, yy + 6, "`I`", { size: 19, anchor: "end", fill: "key", opacity: flow }); }
        if (s === 1) pulse(g, [C[0], C[1] - R], sub(k, 0.45, 0.9), "key", 16); }
      // ---- 第 4 步：安培定则 ----
      if (a3 > 0 && a4 < 1){ const op = 1 - a4, gg = S(g, "g", { opacity: op }), t1 = ease(sub(a3, 0, 0.45)), t2 = ease(sub(a3, 0.4, 0.8));
        // 四指：沿正面导线电流方向的弯箭头
        if (t1 > 0){ const cx = C[0] + 8, rx = 34, ry = R + 20, up = z.frontUp, N = 40, pts = [];
          for (let i = 0; i <= N * t1; i++){ const th = (up ? Math.PI / 2 - Math.PI * i / N : -Math.PI / 2 + Math.PI * i / N) + 0; pts.push([cx + rx * Math.cos(th), C[1] + ry * Math.sin(th)]); }
          if (pts.length > 2){ JY.poly(gg, pts, { close: false, stroke: "alt", width: 4 }); const e = pts[pts.length - 1], d = geo.unit(geo.sub(e, pts[pts.length - 3])); triHead(gg, geo.add(e, geo.mul(d, 6)), d, "alt", 14, 1); }
          T(gg, cx + rx + 12, up ? C[1] - ry + 6 : C[1] + ry + 6, "四指：电流方向", { size: 19, fill: "alt", weight: 600, opacity: sub(a3, 0.3, 0.5) }); }
        // 拇指：指向 N 极
        if (t2 > 0){ const xN = z.nLeft ? C[0] - HL - 48 : C[0] + HL + 48, x0 = C[0];
          arrow(gg, x0, C[1], x0 + (xN - x0) * t2, C[1], "ok", 6, { head: 20 });
          T(gg, xN, C[1] + 38, "拇指", { size: 19, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a3, 0.7, 1) }); } }
      // N、S 极（第 4 步出现，之后一直保留）
      if (a3 > 0){ const op = sub(a3, 0.7, 1), xl = C[0] - HL, xr = C[0] + HL, yy = C[1] - R - 34;
        T(g, xl, yy, z.nLeft ? "N" : "S", { size: 32, anchor: "middle", fill: z.nLeft ? "key" : "main", weight: 700, opacity: op });
        T(g, xr, yy, z.nLeft ? "S" : "N", { size: 32, anchor: "middle", fill: z.nLeft ? "main" : "key", weight: 700, opacity: op });
        if (s === 3) pulse(g, [z.nLeft ? xl : xr, yy - 10], sub(k, 0.7, 1), "key", 16); }
      // ---- 第 5 步：改变电流方向或绕向 ----
      if (a4 > 0){ const gg = S(g, "g", { opacity: sub(a4, 0, 0.4) });
        const mini = (cy, title, w, fromLeft, t) => {
          const sm = w === "a" ? 1 : -1, dT = fromLeft ? 1 : -1, nL = sm * dT > 0, c = [868, cy];
          T(gg, 868, cy - 44, title, { size: 17, anchor: "middle", fill: "ink", weight: 600 });
          const { A, B } = coil(gg, c, 46, 20, 4, sm, dT, { arrows: 1, thin: true });
          const st = fromLeft ? A : B; arrow(gg, st[0], st[1] + 26, st[0], st[1] + 3, "key", 2.4, { head: 8 });
          JY.poly(gg, [A, [A[0], A[1] + 26]], { close: false, stroke: "ink", width: 2 }); JY.poly(gg, [B, [B[0], B[1] + 26]], { close: false, stroke: "ink", width: 2 });
          T(gg, c[0] - 66, cy + 7, nL ? "N" : "S", { size: 21, anchor: "middle", fill: nL ? "key" : "main", weight: 700, opacity: t });
          T(gg, c[0] + 66, cy + 7, nL ? "S" : "N", { size: 21, anchor: "middle", fill: nL ? "main" : "key", weight: 700, opacity: t }); };
        mini(150, "只改电流方向", P.winding, !z.fromLeft, sub(a4, 0.3, 0.6));
        mini(300, "只改绕线方向", P.winding === "a" ? "b" : "a", z.fromLeft, sub(a4, 0.5, 0.8));
        T(gg, 868, 400, "两者都改：", { size: 17, anchor: "middle", fill: "aux", opacity: sub(a4, 0.7, 1) });
        T(gg, 868, 424, "N 极位置不变", { size: 17, anchor: "middle", fill: "aux", opacity: sub(a4, 0.7, 1) }); }
      // ---- 第 6 步：小磁针 ----
      if (a5 > 0){ const pts = [[C[0] - HL - 52, C[1]], [C[0] + HL + 52, C[1]], [C[0], C[1] - R - 92]];
        pts.forEach((p, i) => { const b = field(Q, p), ang = Math.atan2(b[1], b[0]), t = sub(a5, i * 0.15, 0.5 + i * 0.15);
          if (t <= 0) return; S(g, "circle", { cx: p[0], cy: p[1], r: 24, fill: "bg", stroke: "aux", "stroke-width": 1.6, opacity: t });
          needle(g, p, ang + (1 - easeOut(t)) * 2.4, { opacity: t }); }); }
      // ---- 底部结论 ----
      const msg = [[0, "通电导线周围存在磁场", "key"], [2, "通电螺线管外部的磁场与条形磁体的相似", "main"],
        [3, "右手握螺线管，四指指向电流方向，拇指所指的一端是 N 极", "ok"], [4, "改变电流方向或绕线方向，N 极换到另一端", "alt"], [5, "小磁针 N 极所指的方向就是该点的磁场方向", "key"]];
      msg.forEach(([i, t, c], j) => { const nxt = j + 1 < msg.length ? vis(s, k, msg[j + 1][0]) : 0, op = sub(vis(s, k, i), 0.3, 1) * (1 - nxt) * (i === 0 ? 1 - vis(s, k, 1) : 1);
        if (op > 0) T(g, 480, 560, t, { size: 24, anchor: "middle", fill: c, weight: 600, opacity: op }); });
    }
  };
})());
