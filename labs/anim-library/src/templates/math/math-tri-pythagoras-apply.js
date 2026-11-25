/* 勾股定理的应用：梯子下滑 / 长方体表面最短路径 / 圆柱侧面最短路径 / 折断的竹子 */
JY.register((() => {
  const { S, T, vis, sub, ease, lerp, clamp, num, geo, seg, poly, dot, rightAngle, labelPt, labelSeg, pulse, card } = JY;
  const NAMES = { ladder: "梯子下滑", box: "长方体表面最短路径", cyl: "圆柱表面最短路径", bamboo: "折断的竹子" };
  const UNIT = { ladder: "m", box: "cm", cyl: "cm", bamboo: "尺" };

  /* ---------- 数的写法 ---------- */
  const fm = v => num(v, 2);
  const sq = v => `${fm(v)}^{2}`;
  const near = (v, d = 2) => Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-6;
  /* √v 的结果：“= 10”“= 2√5 ≈ 4.47”“≈ 4.47” */
  function rootOf(v){
    const q = Math.sqrt(v); if (near(q)) return "= " + fm(q);
    const n = Math.round(v);
    if (Math.abs(v - n) < 1e-9){ let k = 1; for (let i = Math.floor(Math.sqrt(n)); i > 1; i--) if (n % (i * i) === 0){ k = i; break; }
      return `= ${k > 1 ? k : ""}√${n / (k * k)} ≈ ${fm(q)}`; }
    return "≈ " + fm(q);
  }
  const eqv = v => (near(v) ? "= " : "≈ ") + fm(v);          // 结果是否需要写“≈”
  const html = s => String(s).replace(/`([^`]*)`/g, "<i>$1</i>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");

  /* ---------- 各情景的计算 ---------- */
  function build(P){
    const { scene, a, b } = P, c = P.c == null ? 2 : P.c, m = { scene, a, b, c, unit: UNIT[scene] };
    if (scene === "ladder"){
      if (b >= a) return { err: `梯脚到墙的距离 b = ${fm(b)} 不小于梯长 a = ${fm(a)}，梯子靠不到墙上。请让 b < a。` };
      m.h1 = Math.sqrt(a * a - b * b); m.h2 = m.h1 - c;
      if (b < 0.15 * a) return { err: `梯脚离墙 ${fm(b)} 太近（梯子几乎竖直），请让 b 至少是梯长的 0.15 倍。` };
      if (m.h2 < 0.15 * a) return { err: `梯子顶端原来离地 ${fm(m.h1)}，下滑 c = ${fm(c)} 后太低或滑到地面以下。请把 c 改小（不超过 ${fm(Math.max(0.5, m.h1 - 0.15 * a))}）。` };
      if (c < 0.1 * m.h1) return { err: `下滑距离 c = ${fm(c)} 太小，图上看不出来。请让 c 至少是顶端高度 ${fm(m.h1)} 的 0.1 倍。` };
      m.b2 = Math.sqrt(a * a - m.h2 * m.h2); m.d = m.b2 - b;
    } else if (scene === "bamboo"){
      if (b >= a) return { err: `竹梢落地点离竹根 b = ${fm(b)} 不小于竹高 a = ${fm(a)}，折不成这样。请让 b < a。` };
      if (b < 0.2 * a || b > 0.8 * a) return { err: `竹梢落地点离竹根 ${fm(b)}，与竹高 ${fm(a)} 的比例不合适，图画不清。请让 b 在竹高的 0.2 ~ 0.8 倍之间。` };
      m.x = (a * a - b * b) / (2 * a);
    } else if (scene === "box"){
      const l = a, w = b, h = c, mx = Math.max(l, w, h), mn = Math.min(l, w, h);
      if (mx / mn > 5) return { err: `长、宽、高 ${fm(l)}、${fm(w)}、${fm(h)} 相差太悬殊（最长超过最短的 5 倍），画不清。请调整。` };
      m.l = l; m.w = w; m.h = h;
      m.ways = [
        { name: "前面和上面", legs: [l, h + w], legT: [fm(l), `${fm(h)} + ${fm(w)}`] },
        { name: "前面和右面", legs: [l + w, h], legT: [`${fm(l)} + ${fm(w)}`, fm(h)] },
        { name: "左面和上面", legs: [l + h, w], legT: [`${fm(l)} + ${fm(h)}`, fm(w)] } ];
      m.ways.forEach(o => { o.v2 = o.legs[0] ** 2 + o.legs[1] ** 2; o.len = Math.sqrt(o.v2); });
      m.best = m.ways.reduce((bi, o, i) => o.len < m.ways[bi].len - 1e-9 ? i : bi, 0);
    } else {
      const h = a, C = b, r = C / (2 * Math.PI);
      if (h / C > 3 || h / C < 0.2) return { err: `圆柱的高 ${fm(h)} 与底面周长 ${fm(C)} 比例不合适（高应在周长的 0.2 ~ 3 倍之间），画不清。请调整。` };
      m.h = h; m.C = C; m.r = r; m.side = Math.hypot(h, C / 2); m.top = h + C / 3.14;
    }
    return m;
  }

  /* ---------- 小工具 ---------- */
  const panelLine = (g, i, txt, op, o = {}) => { if (op > 0) T(g, 584, 128 + i * 48, txt, { size: 21, opacity: op, halo: false, ...o }); };
  function ground(g, x0, x1, y, op){
    seg(g, [x0, y], [x1, y], { color: "ink", width: 2.6, opacity: op });
    for (let x = x0 + 6; x < x1 - 4; x += 18) seg(g, [x, y + 2], [x - 9, y + 11], { color: "aux", width: 1.6, opacity: op });
  }
  /* 尺寸线：两端小竖线 + 中间文字 */
  function dimLine(g, p, q, txt, side, o = {}){
    const u = geo.unit(geo.sub(q, p)), n = [u[1] * side, -u[0] * side], off = o.off || 34, P1 = geo.add(p, geo.mul(n, off)), Q1 = geo.add(q, geo.mul(n, off));
    const op = o.opacity == null ? 1 : o.opacity; if (op <= 0) return;
    seg(g, P1, Q1, { color: o.color || "aux", width: 1.6, opacity: op });
    [P1, Q1].forEach(X => seg(g, geo.add(X, geo.mul(n, -6)), geo.add(X, geo.mul(n, 6)), { color: o.color || "aux", width: 1.6, opacity: op }));
    labelSeg(g, P1, Q1, txt, { side: -side, dist: o.dist || 14, size: 19, fill: o.color || "ink", weight: 600, opacity: op, t: o.t });
  }

  /* ========== 梯子下滑 ========== */
  function drawLadder(g, m, s, k){
    const { a, b, c, h1, h2, b2, d, unit } = m, A0 = vis(s, k, 0), A1 = vis(s, k, 1), A2 = vis(s, k, 2), A3 = vis(s, k, 3), A4 = vis(s, k, 4);
    const u = Math.min(360 / h1, 330 / b2), O = [150, 440];
    const A = [O[0], O[1] - h1 * u], B = [O[0] + b * u, O[1]], A2p = [O[0], O[1] - h2 * u], B2p = [O[0] + b2 * u, O[1]];
    ground(g, O[0] - 40, B2p[0] + 50, O[1], sub(A0, 0, 0.2));
    seg(g, O, [O[0], A[1] - 34], { color: "ink", width: 2.6, opacity: sub(A0, 0, 0.2) });
    for (let y = O[1] - 8; y > A[1] - 30; y -= 18) seg(g, [O[0] - 2, y], [O[0] - 11, y + 9], { color: "aux", width: 1.6, opacity: sub(A0, 0, 0.2) });
    // 直角三角形
    if (A1 > 0){
      poly(g, [A, O, B], { fill: "mainS", stroke: "none", opacity: sub(A1, 0, 0.5) * 0.8 });
      poly(g, [A2p, O, B2p], { fill: "altS", stroke: "none", opacity: sub(A1, 0.3, 0.8) * 0.6 });
      rightAngle(g, A, O, B, { color: "key", width: 2.2, size: 15, opacity: sub(A1, 0.4, 0.8) });
      if (s === 1) pulse(g, O, sub(A1, 0.5, 1), "key", 10);
    }
    // 梯子：原位置 + 下滑过程
    seg(g, A, B, { color: "main", width: 5, progress: ease(sub(A0, 0.15, 0.45)) });
    const t = ease(sub(A0, 0.6, 1));
    if (t > 0){
      const yy = h1 - c * t, xx = Math.sqrt(a * a - yy * yy);
      seg(g, [O[0], O[1] - yy * u], [O[0] + xx * u, O[1]], { color: "alt", width: 5 });
    }
    // 标已知边
    if (A2 > 0){
      labelSeg(g, A, B, `${fm(a)} ${unit}`, { t: 0.32, side: 1, dist: 18, size: 19, fill: "main", weight: 600, opacity: sub(A2, 0, 0.4) });
      labelSeg(g, A2p, B2p, `${fm(a)} ${unit}`, { t: 0.72, side: 1, dist: 18, size: 19, fill: "alt", weight: 600, opacity: sub(A2, 0.2, 0.6) });
      dimLine(g, O, B, `${fm(b)} ${unit}`, -1, { off: 42, opacity: sub(A2, 0.4, 0.8) });
      dimLine(g, A, A2p, `${fm(c)} ${unit}`, -1, { off: 46, dist: 12, opacity: sub(A2, 0.6, 1) });
    }
    if (A4 > 0) dimLine(g, B, B2p, `${fm(d)} ${unit}`, -1, { off: 78, color: "key", opacity: sub(A4, 0, 0.5) });
    if (s === 4) pulse(g, B2p, sub(A4, 0.2, 0.8), "key", 10);
    [A, B].forEach(p => dot(g, p, { r: 4.5, opacity: sub(A0, 0.3, 0.5) }));
    if (t > 0) [A2p, B2p].forEach(p => dot(g, p, { r: 4.5, color: "alt", opacity: sub(A0, 0.9, 1) }));
    labelPt(g, A, "`A`", { dir: [-1, -0.3], dist: 22, opacity: sub(A0, 0.3, 0.5) });
    labelPt(g, B, "`B`", { dir: [-0.6, 1], dist: 21, opacity: sub(A0, 0.3, 0.5) });
    labelPt(g, A2p, "`A`′", { dir: [-1, 0.3], dist: 22, fill: "alt", opacity: sub(A0, 0.9, 1) });
    labelPt(g, B2p, "`B`′", { dir: [0.6, 1], dist: 21, fill: "alt", opacity: sub(A0, 0.9, 1) });
    labelPt(g, O, "`O`", { dir: [-1, 1], dist: 20, opacity: sub(A0, 0, 0.3) });
    // 板书
    card(g, 562, 84, 376, 416, { opacity: sub(A2, 0, 0.4) });
    panelLine(g, 0, `\`AB\` = \`A\`′\`B\`′ = ${fm(a)}`, sub(A2, 0.2, 0.6));
    panelLine(g, 1, `\`OB\` = ${fm(b)}，\`AA\`′ = ${fm(c)}`, sub(A2, 0.5, 1));
    panelLine(g, 2, `\`OA\` = √(${sq(a)} − ${sq(b)}) ${rootOf(a * a - b * b)}`, sub(A3, 0, 0.35), { fill: "main" });
    panelLine(g, 3, `\`OA\`′ ${eqv(h1)} − ${fm(c)} ${eqv(h2)}`, sub(A3, 0.3, 0.65), { fill: "alt" });
    const h2r = near(h2) ? h2 : Math.round(h2 * 100) / 100;
    panelLine(g, 4, `\`OB\`′ ${near(h2) ? "=" : "≈"} √(${sq(a)} − ${sq(h2r)}) ${near(h2) ? rootOf(a * a - h2 * h2) : "≈ " + fm(b2)}`, sub(A3, 0.6, 1), { fill: "alt" });
    panelLine(g, 5.4, `\`BB\`′ = \`OB\`′ − \`OB\` ${eqv(d)}`, sub(A4, 0.2, 0.6), { fill: "key", weight: 600 });
    panelLine(g, 6.4, `梯脚向外滑动 ${near(d) ? "" : "约 "}${fm(d)} ${unit}`, sub(A4, 0.5, 1), { fill: "key", weight: 600, size: 24 });
  }

  /* ========== 折断的竹子 ========== */
  function drawBamboo(g, m, s, k){
    const { a, b, x, unit } = m, A0 = vis(s, k, 0), A1 = vis(s, k, 1), A2 = vis(s, k, 2), A3 = vis(s, k, 3), A4 = vis(s, k, 4);
    // 先按整根竹子定比例，倒下后（第 2 步）放大到只看三角形
    const u0 = Math.min(380 / a, 340 / b), u1 = Math.min(330 / x, 340 / b, 360 / (a - x)), zoom = s === 0 ? 0 : ease(sub(A1, 0, 0.4));
    const u = lerp(u0, u1, zoom), O = [170, 470], Cp = [O[0], O[1] - x * u], D = [O[0] + b * u, O[1]];
    ground(g, O[0] - 50, D[0] + 60, O[1], sub(A0, 0, 0.2));
    // 竹子：先整根长出来，再从 C 处折断倒下
    const grow = ease(sub(A0, 0.05, 0.4)), fall = ease(sub(A0, 0.5, 1)), top = (a - x) * u;
    if (A1 > 0){
      poly(g, [O, Cp, D], { fill: "okS", stroke: "none", opacity: sub(A1, 0, 0.5) });
      rightAngle(g, Cp, O, D, { color: "key", width: 2.2, size: 15, opacity: sub(A1, 0.3, 0.7) });
      if (s === 1) pulse(g, O, sub(A1, 0.4, 1), "key", 10);
    }
    if (fall > 0 && s <= 1) seg(g, Cp, [Cp[0], Math.max(60, O[1] - a * u)], { color: "aux", width: 2, dash: true, opacity: 1 - sub(A1, 0, 0.4) });
    const lowH = Math.min(grow * a * u, x * u);
    const knots = (p, q, n) => { for (let i = 1; i < n; i++){ const c = geo.lerp(p, q, i / n), v = geo.unit(geo.sub(q, p)), w = [-v[1] * 6, v[0] * 6]; seg(g, geo.add(c, w), geo.sub(c, w), { color: "ok", width: 2.2 }); } };
    if (grow > 0){
      const lowTop = [O[0], O[1] - lowH];
      seg(g, O, lowTop, { color: "ok", width: 6 });
      knots(O, lowTop, Math.max(1, Math.round(lowH / 45)));
      if (grow * a * u > x * u){
        const ang = -Math.PI / 2 + fall * (Math.atan2(D[1] - Cp[1], D[0] - Cp[0]) + Math.PI / 2);
        const len = grow * a * u - x * u, tip = [Cp[0] + Math.cos(ang) * len, Cp[1] + Math.sin(ang) * len];
        seg(g, Cp, tip, { color: "ok", width: 6 });
        knots(Cp, tip, Math.max(1, Math.round(len / 45)));
      }
    }
    if (A2 > 0){
      dimLine(g, O, D, `${fm(b)} ${unit}`, -1, { off: 40, opacity: sub(A2, 0, 0.4) });
      labelSeg(g, O, Cp, "`x`", { side: -1, dist: 22, size: 22, fill: "key", weight: 600, opacity: sub(A2, 0.3, 0.7) });
      labelSeg(g, Cp, D, `${fm(a)} − \`x\``, { side: 1, dist: 20, size: 21, fill: "key", weight: 600, opacity: sub(A2, 0.6, 1) });
    }
    if (A4 > 0){
      dimLine(g, [O[0] - 1, O[1]], Cp, `${fm(x)} ${unit}`, 1, { off: 56, color: "key", opacity: sub(A4, 0, 0.5) });
      if (s === 4) pulse(g, Cp, sub(A4, 0.2, 0.8), "key", 10);
    }
    dot(g, O, { r: 4.5, opacity: sub(A0, 0, 0.2) });
    if (fall > 0.95){ dot(g, Cp, { r: 4.5 }); dot(g, D, { r: 4.5 }); }
    labelPt(g, O, "`O`", { dir: [-0.4, 1], dist: 22, opacity: sub(A0, 0, 0.3) });
    labelPt(g, Cp, "`C`", { dir: [0.35, -1], dist: 20, opacity: sub(A0, 0.9, 1) });
    labelPt(g, D, "`D`", { dir: [0.4, 1], dist: 22, opacity: sub(A0, 0.9, 1) });
    card(g, 562, 84, 376, 416, { opacity: sub(A2, 0, 0.4) });
    panelLine(g, 0, `设 \`OC\` = \`x\`，则 \`CD\` = ${fm(a)} − \`x\``, sub(A2, 0.3, 0.8));
    panelLine(g, 1, `\`OD\` = ${fm(b)}`, sub(A2, 0.5, 1));
    panelLine(g, 2, "`OC`^{2} + `OD`^{2} = `CD`^{2}", sub(A3, 0, 0.3), { fill: "main" });
    panelLine(g, 3, `\`x\`^{2} + ${sq(b)} = (${fm(a)} − \`x\`)^{2}`, sub(A3, 0.25, 0.55), { fill: "main" });
    panelLine(g, 4, `${fm(2 * a)}\`x\` = ${fm(a * a - b * b)}，\`x\` ${eqv(x)}`, sub(A3, 0.55, 0.9), { fill: "main" });
    panelLine(g, 5.4, `折断处离地面 ${near(x) ? "" : "约 "}${fm(x)} ${unit}`, sub(A4, 0.3, 0.8), { fill: "key", weight: 600, size: 24 });
  }

  /* ========== 长方体表面最短路径 ========== */
  const KX = 0.42, KY = 0.3;                                  // 斜二测：深度方向
  function boxGeom(m){
    const { l, w, h } = m;
    const flap = [
      (p, f) => [p[0], h + p[2] * Math.sin(f), p[2] * Math.cos(f)],                       // 上面绕前上棱翻起
      (p, f) => [l + p[2] * Math.sin(f), p[1], p[2] * Math.cos(f)],                       // 右面绕前右棱翻开
      (p, f) => [-(h - p[1]) * Math.sin(f), h - (h - p[1]) * Math.cos(f), p[2]] ];         // 左面绕左上棱翻平
    const faces = [ [[0, h, 0], [l, h, 0], [l, h, w], [0, h, w]], [[l, 0, 0], [l, h, 0], [l, h, w], [l, 0, w]], [[0, 0, 0], [0, h, 0], [0, h, w], [0, 0, w]] ];
    const fixed = [ [[0, 0, 0], [l, 0, 0], [l, h, 0], [0, h, 0]], [[0, 0, 0], [l, 0, 0], [l, h, 0], [0, h, 0]], [[0, h, 0], [l, h, 0], [l, h, w], [0, h, w]] ];
    // 路径：起点、棱上的点、终点；mv 标出哪个点在翻动的面上
    const paths = [ { pts: [[0, 0, 0], [l * h / (h + w), h, 0], [l, h, w]], mv: [false, false, true] },
      { pts: [[0, 0, 0], [l, h * l / (l + w), 0], [l, h, w]], mv: [false, false, true] },
      { pts: [[0, 0, 0], [0, h, w * h / (l + h)], [l, h, w]], mv: [true, false, false] } ];
    // 展平后直角三角形的直角顶点
    const corner = [[l, 0, 0], [l + w, 0, 0], [l, h, 0]];
    return { flap, faces, fixed, paths, corner };
  }
  function drawBox(g, m, s, k){
    const { l, w, h, ways, best, unit } = m, A0 = vis(s, k, 0), A1 = vis(s, k, 1), A2 = vis(s, k, 2), A3 = vis(s, k, 3), A4 = vis(s, k, 4);
    const G3 = boxGeom(m), bw = best, F = Math.PI / 2;
    // 画面范围：长方体 + 展平的面
    const raw = p => [p[0] + p[2] * KX, -(p[1] + p[2] * KY)];
    const allPts = [];
    for (const x of [0, l]) for (const y of [0, h]) for (const z of [0, w]) allPts.push([x, y, z]);
    G3.faces[bw].forEach(p => allPts.push(G3.flap[bw](p, F)));
    const rx = allPts.map(p => raw(p)[0]), ry = allPts.map(p => raw(p)[1]);
    const x0 = Math.min(...rx), x1 = Math.max(...rx), y0 = Math.min(...ry), y1 = Math.max(...ry);
    const bx = [60, 96, 500, 470], u = Math.min((bx[2] - bx[0]) / (x1 - x0), (bx[3] - bx[1]) / (y1 - y0));
    const ox = (bx[0] + bx[2]) / 2 - (x0 + x1) / 2 * u, oy = (bx[1] + bx[3]) / 2 - (y0 + y1) / 2 * u;
    const pr = p => { const r = raw(p); return [ox + r[0] * u, oy + r[1] * u]; };
    // 翻折角：第 2 步展开，第 5 步折回
    const phi = s === 1 ? F * ease(sub(A1, 0, 0.5)) : s === 2 || s === 3 ? F : s === 4 ? F * (1 - ease(sub(A4, 0.25, 0.85))) : 0;
    // 长方体的棱
    const V = (x, y, z) => pr([x * l, y * h, z * w]);
    const edges = [[[0,0,0],[1,0,0]],[[1,0,0],[1,1,0]],[[1,1,0],[0,1,0]],[[0,1,0],[0,0,0]],[[1,0,0],[1,0,1]],[[1,1,0],[1,1,1]],[[0,1,0],[0,1,1]],[[1,0,1],[1,1,1]],[[1,1,1],[0,1,1]]];
    const hidden = [[[0,0,1],[1,0,1]],[[0,0,1],[0,1,1]],[[0,0,1],[0,0,0]]];
    const e0 = sub(A0, 0, 0.5);
    edges.forEach(([p, q], i) => seg(g, V(...p), V(...q), { progress: ease(clamp(e0 * 1.6 - i * 0.07, 0, 1)) }));
    hidden.forEach(([p, q]) => seg(g, V(...p), V(...q), { color: "aux", width: 1.8, dash: "6 6", opacity: e0 }));
    // 两个面（固定的 + 翻动的）
    const showFaces = phi > 0 || s >= 1;
    if (showFaces && s >= 1){
      const op = s === 1 ? sub(A1, 0, 0.15) : 1;
      poly(g, G3.fixed[bw].map(pr), { fill: "mainS", stroke: "main", width: 2.2, fillOpacity: 0.55, opacity: op });
      const vis2 = bw === 2 ? Math.sin(phi) : 1;                              // 左面在这个视角下是看不见的
      poly(g, G3.faces[bw].map(p => pr(G3.flap[bw](p, phi))), { fill: "mainS", stroke: vis2 > 0.5 ? "main" : "aux", width: 2.4, fillOpacity: 0.9 * vis2, opacity: op, dash: vis2 > 0.5 ? null : "6 6" });
    }
    // 路径
    const path = G3.paths[bw], P3 = path.pts.map((p, i) => path.mv[i] ? G3.flap[bw](p, phi) : p);
    let pathP = 0;
    if (s === 1) pathP = ease(sub(A1, 0.6, 0.95)); else if (s >= 2) pathP = 1;
    if (pathP > 0){
      const flat = phi > F - 1e-6, Ps = P3.map(pr);
      if (flat){
        const st = Ps[0], en = Ps[2];
        const Cn = pr(G3.corner[bw]);
        if (s >= 1 && s < 4){
          seg(g, st, Cn, { color: "aux", width: 2.2, dash: true, opacity: sub(A1, 0.85, 1) });
          seg(g, Cn, en, { color: "aux", width: 2.2, dash: true, opacity: sub(A1, 0.85, 1) });
          rightAngle(g, st, Cn, en, { color: "key", opacity: sub(A1, 0.85, 1) });
        }
        seg(g, st, en, { color: "key", width: 4, progress: pathP });
        if (A2 > 0 && s < 4){
          const lg = ways[bw].legT, inside = geo.centroid([st, Cn, en]);
          const inFlag = [[false, true], [false, false], [false, false]][bw];      // 写在三角形里面还是外面（避开长方体本身）
          [[st, Cn, 0], [Cn, en, 1]].forEach(([p, q, i]) => {
            const uu = geo.unit(geo.sub(q, p)), v = [uu[1], -uu[0]], tw = geo.dot(geo.sub(inside, geo.mid(p, q)), v) > 0, sd = tw === inFlag[i] ? 1 : -1;
            labelSeg(g, p, q, lg[i] + (lg[i].includes("+") ? " = " + fm(ways[bw].legs[i]) : ""), { side: sd, dist: 22, size: 19, fill: "key", weight: 600, opacity: sub(A2, i * 0.4, i * 0.4 + 0.5) });
          });
        }
      } else {
        const hid = bw === 2 && Math.sin(phi) < 0.5;
        seg(g, Ps[0], Ps[1], { color: "key", width: hid ? 2.6 : 4, dash: hid ? "7 6" : null }); seg(g, Ps[1], Ps[2], { color: "key", width: 4 });
        dot(g, Ps[1], { r: 4, color: "key" });
      }
    }
    // 棱长
    const dimOp = sub(A0, 0.4, 0.8);
    labelSeg(g, V(0, 0, 0), V(1, 0, 0), `${fm(l)}`, { side: -1, dist: 18, size: 19, opacity: s >= 2 && s <= 3 && bw !== 2 ? 0 : dimOp });
    labelSeg(g, V(0, 0, 0), V(0, 1, 0), `${fm(h)}`, { side: 1, dist: 18, size: 19, opacity: s >= 2 && s <= 3 && bw === 2 ? 0 : dimOp });
    labelSeg(g, V(1, 0, 0), V(1, 0, 1), `${fm(w)}`, { side: -1, dist: 16, size: 19, opacity: s >= 1 && s <= 3 && bw === 1 ? 0 : dimOp });
    // 端点
    const Aq = pr(P3[0]), Gq = pr(P3[2]);
    dot(g, Aq, { r: 5, color: "key", opacity: sub(A0, 0.5, 0.8) }); dot(g, Gq, { r: 5, color: "key", opacity: sub(A0, 0.5, 0.8) });
    const cen = pr([l / 2, h / 2, w / 2]);
    labelPt(g, Aq, "`A`", { away: cen, dist: 20, fill: "key", weight: 600, opacity: sub(A0, 0.6, 0.9) });
    labelPt(g, Gq, "`G`", { away: cen, dist: 20, fill: "key", weight: 600, opacity: sub(A0, 0.6, 0.9) });
    // 三种展开方式比较
    if (A3 > 0){
      card(g, 540, 76, 400, 448, { opacity: sub(A3, 0, 0.3) });
      const maxW = Math.max(...ways.map(o => o.legs[0])), maxH = Math.max(...ways.map(o => o.legs[1])), sc = Math.min(118 / maxW, 96 / maxH);
      ways.forEach((o, i) => {
        const op = sub(A3, 0.15 + i * 0.25, 0.4 + i * 0.25); if (op <= 0) return;
        const cy = 148 + i * 146, W = o.legs[0] * sc, Hh = o.legs[1] * sc, x0 = 620 - W / 2, y0 = cy + Hh / 2;
        const isBest = i === best;
        if (A4 > 0 && isBest) S(g, "rect", { x: 548, y: cy - 66, width: 384, height: 134, rx: 10, fill: "none", stroke: "ok", "stroke-width": 3, opacity: sub(A4, 0, 0.4) });
        poly(g, [[x0, y0], [x0 + W, y0], [x0 + W, y0 - Hh], [x0, y0 - Hh]], { fill: "mainS", stroke: "main", width: 2, opacity: op });
        const split = i === 0 ? [[x0, y0 - h * sc], [x0 + W, y0 - h * sc]] : i === 1 ? [[x0 + l * sc, y0], [x0 + l * sc, y0 - Hh]] : [[x0 + h * sc, y0], [x0 + h * sc, y0 - Hh]];
        seg(g, split[0], split[1], { color: "main", width: 1.6, opacity: op });
        seg(g, [x0, y0], [x0 + W, y0 - Hh], { color: isBest && A4 > 0 ? "ok" : "key", width: 3, opacity: op });
        T(g, 700, cy - 30, `${"①②③"[i]} ${o.name}`, { size: 17, fill: "aux", opacity: op, halo: false });
        T(g, 700, cy + 2, `√(${sq(o.legs[0])} + ${sq(o.legs[1])})`, { size: 20, fill: "ink", opacity: op, halo: false });
        T(g, 700, cy + 34, rootOf(o.v2), { size: 20, fill: isBest && A4 > 0 ? "ok" : "key", weight: 600, opacity: op, halo: false });
      });
    }
    if (A4 > 0){
      const v = ways[best].len;
      T(g, 280, 556, `最短路程 ${near(v) ? "" : "约 "}${fm(v)} ${unit}`, { size: 26, anchor: "middle", fill: "ok", weight: 600, opacity: sub(A4, 0.6, 1) });
    }
  }

  /* ========== 圆柱表面最短路径 ========== */
  function drawCyl(g, m, s, k){
    const { h, C, r, side, top, unit } = m, A0 = vis(s, k, 0), A1 = vis(s, k, 1), A2 = vis(s, k, 2), A3 = vis(s, k, 3), A4 = vis(s, k, 4);
    const KZ = 0.3, u = Math.min(460 / C, 320 / h), cx = 290, yb = 452 - r * KZ * u;
    // 展开程度 t：0 是圆柱，1 是长方形
    // 先转动圆柱让 A 转到正前方，再展开；第 5 步卷回去、转回原来的位置
    const t = s === 1 ? ease(sub(A1, 0.25, 0.65)) : s === 2 || s === 3 ? 1 : s === 4 ? 1 - ease(sub(A4, 0, 0.35)) : 0;
    const spin = s === 0 ? -Math.PI / 2 : s === 1 ? -Math.PI / 2 * (1 - ease(sub(A1, 0, 0.22))) : s === 4 ? -Math.PI / 2 * ease(sub(A4, 0.35, 0.55)) : 0;
    const kap = (1 - t) / r;
    const XZ = sv => t <= 0 ? [r * Math.sin(sv / r + spin), r * (1 - Math.cos(sv / r + spin))]
      : kap < 1e-6 ? [sv, sv * sv * kap / 2] : [Math.sin(kap * sv) / kap, (1 - Math.cos(kap * sv)) / kap];
    const P = (sv, y) => { const [X, Z] = XZ(sv); return [cx + X * u, yb + (r - Z) * KZ * u - y * u]; };
    const back = sv => XZ(sv)[1] > r + 1e-9 && t < 0.98;
    const N = 120, ss = Array.from({ length: N + 1 }, (_, i) => -C / 2 + C * i / N);
    const curve = (y, o, hideBack) => { for (let i = 0; i < N; i++){ const m0 = (ss[i] + ss[i + 1]) / 2, isB = hideBack && back(m0);
      seg(g, P(ss[i], y), P(ss[i + 1], y), { color: isB ? "aux" : o.color || "ink", width: isB ? 1.8 : 2.6, dash: isB ? "6 6" : null, opacity: o.opacity }); } };
    const op0 = sub(A0, 0, 0.4);
    // 侧面填色
    const outline = [...ss.map(v => P(v, 0)), ...ss.slice().reverse().map(v => P(v, h))];
    if (t > 0.02) poly(g, outline, { fill: "mainS", stroke: "none", fillOpacity: 0.6 * Math.min(1, t * 3) });
    curve(0, { opacity: op0 }, true);
    curve(h, { opacity: op0 }, false);
    // 轮廓线（最左、最右的母线）
    const xs = ss.map(v => P(v, 0)[0]); let iL = 0, iR = 0; xs.forEach((x, i) => { if (x < xs[iL] - 1e-9) iL = i; if (x > xs[iR] + 1e-9) iR = i; });
    [iL, iR].forEach(i => seg(g, P(ss[i], 0), P(ss[i], h), { opacity: op0 }));
    if (t > 0.98) { seg(g, P(-C / 2, 0), P(-C / 2, h), {}); seg(g, P(C / 2, 0), P(C / 2, h), {}); }
    // A、B 与路径（展开图上是 A(0,0) 到 B(C/2, h) 的线段）
    const Ap = P(0, 0), Bp = P(C / 2, h), Dp = P(C / 2, 0);
    const pp = s === 0 ? 0 : s === 1 ? ease(sub(A1, 0.7, 0.98)) : 1;
    if (t > 0.98 && s >= 1 && s <= 3){
      seg(g, Ap, Dp, { color: "aux", width: 2.2, dash: true, opacity: sub(A1, 0.7, 1) });
      rightAngle(g, Ap, Dp, Bp, { color: "key", opacity: sub(A1, 0.8, 1) });
      dot(g, Dp, { r: 4, opacity: sub(A1, 0.8, 1) });
      labelPt(g, Dp, "`D`", { dir: [1, 0.5], dist: 18, opacity: sub(A1, 0.8, 1) });
    }
    if (pp > 0){
      const n = 60, pts = []; for (let i = 0; i <= n * pp; i++){ const q = i / n; pts.push([q * C / 2, q * h]); }
      for (let i = 0; i + 1 < pts.length; i++){ const isB = back((pts[i][0] + pts[i + 1][0]) / 2);
        seg(g, P(...pts[i]), P(...pts[i + 1]), { color: "key", width: isB ? 2.4 : 4, dash: isB ? "6 6" : null }); }
    }
    // 经过上底面的路线（第 5 步折回圆柱后比较）
    if (s === 4 && A4 > 0.55){
      const op = sub(A4, 0.55, 0.8), A1p = P(0, h), Btop = P(C / 2, h);
      seg(g, Ap, A1p, { color: "alt", width: 3, dash: "10 6", opacity: op });
      seg(g, A1p, Btop, { color: "alt", width: 3, dash: "10 6", opacity: op });
    }
    if (A2 > 0 && s <= 3){
      dimLine(g, Ap, Dp, geo.dist(Ap, Dp) > 150 ? `${fm(C)} ÷ 2 = ${fm(C / 2)}` : fm(C / 2), -1, { off: 32, opacity: sub(A2, 0, 0.5) });
      dimLine(g, Dp, Bp, `${fm(h)}`, -1, { off: 30, opacity: sub(A2, 0.4, 0.9) });
    }
    if (s === 0 || s === 4){
      const op = s === 0 ? sub(A0, 0.5, 0.9) : sub(A4, 0.5, 0.9);
      T(g, cx + r * u + 16, yb - h * u / 2 + 6, `高 ${fm(h)}`, { size: 19, opacity: op });
      T(g, cx + 14, yb + r * KZ * u + 30, `底面周长 ${fm(C)}`, { size: 19, opacity: op });
    }
    dot(g, Ap, { r: 5, color: "key", opacity: sub(A0, 0.4, 0.7) });
    dot(g, Bp, { r: 5, color: "key", opacity: sub(A0, 0.4, 0.7) * (back(C / 2 - 1e-6) ? 0.6 : 1) });
    const flat = t > 0.5;
    labelPt(g, Ap, "`A`", { dir: flat ? [-1, 0.5] : [-1, 0.6], dist: 21, fill: "key", weight: 600, opacity: sub(A0, 0.5, 0.8) });
    labelPt(g, Bp, "`B`", { dir: flat ? [0.6, -1] : [1, -0.6], dist: 20, fill: "key", weight: 600, opacity: sub(A0, 0.5, 0.8) });
    card(g, 562, 84, 376, 416, { opacity: sub(A2, 0, 0.4) });
    panelLine(g, 0, `\`AD\` = ${fm(C)} ÷ 2 = ${fm(C / 2)}`, sub(A2, 0.2, 0.6));
    panelLine(g, 1, `\`DB\` = ${fm(h)}`, sub(A2, 0.5, 1));
    panelLine(g, 2, `\`AB\` = √(${sq(C / 2)} + ${sq(h)})`, sub(A3, 0, 0.4), { fill: "key" });
    panelLine(g, 3, `     ${rootOf(C * C / 4 + h * h)}`, sub(A3, 0.3, 0.8), { fill: "key", weight: 600 });
    panelLine(g, 4.3, `经过上底面：${fm(h)} + ${fm(C)} ÷ 3.14`, sub(A4, 0.5, 0.8), { fill: "alt", size: 20 });
    panelLine(g, 5.1, `     ≈ ${fm(top)}`, sub(A4, 0.5, 0.8), { fill: "alt", size: 20 });
    const best = Math.min(side, top);
    panelLine(g, 6.4, side <= top ? `最短路程 ${near(side) ? "" : "约 "}${fm(side)} ${unit}` : `走上底面更短，约 ${fm(top)} ${unit}`, sub(A4, 0.75, 1), { fill: "ok", weight: 600, size: 24 });
  }

  return {
    id: "math-tri-pythagoras-apply", subject: "数学", module: "三角形", title: "勾股定理的应用",
    desc: "勾股定理的实际应用题：梯子下滑、长方体表面最短路径（比较三种展开方式）、圆柱表面最短路径（侧面展开，并与经过上底面比较）、折断的竹子（列方程）。按情景找出或展开得到直角三角形，标出已知边，列式计算。",
    kps: ["勾股定理的应用", "梯子下滑问题", "立体图形表面最短路径（展开图）", "折竹问题（勾股定理与方程）", "两点之间线段最短"],
    params: [
      { key: "scene", label: "情景", values: ["ladder", "box", "cyl", "bamboo"], names: ["梯子下滑", "长方体表面最短路径", "圆柱表面最短路径", "折断的竹子"] },
      { key: "a", label: "a（梯长｜长方体的长｜圆柱的高｜竹高）", min: 4, max: 20, step: 0.5 },
      { key: "b", label: "b（梯脚离墙｜长方体的宽｜圆柱底面周长｜竹梢离竹根）", min: 3, max: 18, step: 0.5 },
      { key: "c", label: "c（梯顶下滑距离｜长方体的高；其余情景不用）", min: 1, max: 8, step: 0.5, optional: true } ],
    presets: [
      { name: "梯子下滑", p: { scene: "ladder", a: 10, b: 6, c: 2 } },
      { name: "长方体表面最短路径", p: { scene: "box", a: 8, b: 4, c: 2 } },
      { name: "圆柱表面最短路径", p: { scene: "cyl", a: 12, b: 18 } },
      { name: "折断的竹子（九章算术）", p: { scene: "bamboo", a: 10, b: 3 } },
      { name: "圆柱矮而粗（走上底面更短）", p: { scene: "cyl", a: 4, b: 18 } },
      { name: "梯子（结果是小数）", p: { scene: "ladder", a: 5, b: 3, c: 1.5 } },
      { name: "填错的例子（梯脚离墙比梯子还长）", p: { scene: "ladder", a: 5, b: 6, c: 1 }, bad: true } ],
    validate(P){ const m = build(P); return m.err || null; },
    stepNames: ["情景", "找直角三角形", "标已知边", "列式计算", "结论"],
    dur: [2200, 2400, 1700, 2400, 2400],
    caption(P, s){
      const m = build(P), U = m.unit, I = x => `<i>${x}</i>`;
      if (m.scene === "ladder"){
        const { a, b, c, h1, h2, b2, d } = m;
        switch (s){
          case 0: return `长 ${fm(a)} ${U} 的梯子斜靠在墙上，梯脚 ${I("B")} 离墙 ${fm(b)} ${U}。顶端下滑 ${fm(c)} ${U}，梯脚向外滑多远？`;
          case 1: return `墙与地面垂直，梯子、墙、地面围成两个<b>直角三角形</b>：Rt△${I("AOB")} 和 Rt△${I("A")}′${I("OB")}′。`;
          case 2: return `梯子长度不变：${I("AB")} = ${I("A")}′${I("B")}′ = ${fm(a)} ${U}；${I("OB")} = ${fm(b)} ${U}，${I("AA")}′ = ${fm(c)} ${U}。`;
          case 3: return `${I("OA")} = √(${fm(a)}² − ${fm(b)}²) ${eqv(h1)}，${I("OA")}′ ${eqv(h2)}，再由勾股定理得 ${I("OB")}′ ${eqv(b2)}。`;
          default: return `${I("BB")}′ = ${I("OB")}′ − ${I("OB")} ${eqv(d)}，梯脚向外滑动 <b>${near(d) ? "" : "约 "}${fm(d)} ${U}</b>${Math.abs(d - c) > 0.005 ? `，并不等于下滑的 ${fm(c)} ${U}` : ""}。`;
        }
      }
      if (m.scene === "bamboo"){
        const { a, b, x } = m;
        switch (s){
          case 0: return `一根竹子高 ${fm(a)} ${U}，折断后竹梢恰好抵地，离竹根 ${fm(b)} ${U}。折断处离地面多高？`;
          case 1: return `竹子与地面垂直，折断处 ${I("C")}、竹根 ${I("O")}、竹梢 ${I("D")} 围成 <b>Rt△${I("OCD")}</b>，直角在 ${I("O")}。`;
          case 2: return `设 ${I("OC")} = ${I("x")} ${U}，折下的一段 ${I("CD")} = (${fm(a)} − ${I("x")}) ${U}，${I("OD")} = ${fm(b)} ${U}。`;
          case 3: return `由勾股定理列方程：${I("x")}² + ${fm(b)}² = (${fm(a)} − ${I("x")})²，解得 ${I("x")} ${eqv(x)}。`;
          default: return `折断处离地面 <b>${near(x) ? "" : "约 "}${fm(x)} ${U}</b>。这是《九章算术》里的“折竹抵地”问题。`;
        }
      }
      if (m.scene === "box"){
        const { l, w, h, ways, best } = m, o = ways[best], v = o.len;
        switch (s){
          case 0: return `长方体长 ${fm(l)}、宽 ${fm(w)}、高 ${fm(h)} ${U}。蚂蚁从 ${I("A")} 沿表面爬到 ${I("G")}，最短路程是多少？`;
          case 1: return `把${o.name}展开到同一个平面，${I("A")}、${I("G")} 间<b>线段最短</b>，它是一个直角三角形的斜边。`;
          case 2: return `这个直角三角形的两条直角边分别是 ${fm(o.legs[0])} ${U} 和 ${fm(o.legs[1])} ${U}。`;
          case 3: return `展开方式有三种，分别算出 ${I("AG")}：${ways.map((q, i) => "①②③"[i] + " " + (near(q.len) ? "" : "≈ ") + fm(q.len)).join("，")}，比较大小。`;
          default: return `${"①②③"[best]} 最短，最短路程${near(v) ? "是" : "约"} <b>${fm(v)} ${U}</b>。折回长方体，就是蚂蚁的路线。`;
        }
      }
      const { h, C, side, top } = m, sideB = side <= top;
      switch (s){
        case 0: return `圆柱高 ${fm(h)} ${U}，底面周长 ${fm(C)} ${U}。蚂蚁从下底的 ${I("A")} 沿表面爬到上底相对的 ${I("B")}，最短路程是多少？`;
        case 1: return `沿 ${I("B")} 所在的母线剪开，侧面展开成长方形，${I("A")}、${I("B")} 间<b>线段最短</b>，是 Rt△${I("ADB")} 的斜边。`;
        case 2: return `${I("AD")} 是底面周长的一半：${fm(C)} ÷ 2 = ${fm(C / 2)} ${U}；${I("DB")} 是圆柱的高 ${fm(h)} ${U}。`;
        case 3: return `由勾股定理，${I("AB")} = √(${fm(C / 2)}² + ${fm(h)}²) ${eqv(side)} ${U}。`;
        default: return sideB ? `经过上底面要走 高 + 直径 ≈ ${fm(top)} ${U}，更远。最短路程${near(side) ? "是" : "约"} <b>${fm(side)} ${U}</b>。`
          : `圆柱矮而粗时，经过上底面（高 + 直径）只要约 ${fm(top)} ${U}，比沿侧面的 ${fm(side)} ${U} 还短，<b>走上底面更近</b>。`;
      }
    },
    draw(g, P, s, k){
      const m = build(P);
      T(g, 24, 38, "勾股定理的应用 · " + NAMES[P.scene], { size: 27, fill: "main", weight: 600, halo: false });
      if (m.scene === "ladder") drawLadder(g, m, s, k);
      else if (m.scene === "bamboo") drawBamboo(g, m, s, k);
      else if (m.scene === "box") drawBox(g, m, s, k);
      else drawCyl(g, m, s, k);
    }
  };
})());
