/* 勾股定理的证明：赵爽弦图 / 两种摆法的拼图 / 梯形面积法。全等的直角三角形要有移动、旋转的过程，面积式子同步写出 */
JY.register((() => {
  const { S, T, vis, sub, ease, lerp, num, geo, seg, poly, dot, rightAngle, labelSeg, pulse, card } = JY;
  const NAMES = { zhao: "赵爽弦图", two: "两种摆法的拼图", trap: "梯形面积法" };

  /* 三角形用 [直角顶点, a 边的另一端, b 边的另一端] 表示（屏幕坐标） */
  const rotTri = (tri, Z, rad) => tri.map(p => geo.rot(p, Z, rad));
  const shift = (tri, d) => tri.map(p => geo.add(p, d));
  /* 从 t0 位置移动到 t1：重心走直线，同时绕重心转过 rad */
  function moveTri(t0, rad, t1, t){
    const g0 = geo.centroid(t0), g1 = geo.centroid(t1), gc = geo.lerp(g0, g1, t);
    return t0.map(p => geo.add(geo.rot(p, g0, rad * t), geo.sub(gc, g0)));
  }
  /* c = √(a² + b²) 化成最简二次根式：5、2√5、√13 */
  const cStr = (a, b) => { const c2 = a * a + b * b; let k = 1;
    for (let i = Math.floor(Math.sqrt(c2)); i > 1; i--) if (c2 % (i * i) === 0){ k = i; break; }
    const r = c2 / (k * k); return r === 1 ? String(k) : (k > 1 ? k : "") + "√" + r; };

  function build(P){
    const { a, b, method } = P, c = Math.hypot(a, b), m = { a, b, c, method };
    if (method === "zhao"){
      const L = 360, u = L / c, O = [290, 322], h = L / 2;
      const K = [[O[0] - h, O[1] - h], [O[0] + h, O[1] - h], [O[0] + h, O[1] + h], [O[0] - h, O[1] + h]];
      const Q = geo.add(K[0], [b * b / c * u, a * b / c * u]);           // 第一个三角形的直角顶点
      const t0 = [Q, K[1], K[0]];                                       // QK1 = a，QK0 = b
      m.tris = [0, 1, 2, 3].map(i => rotTri(t0, O, i * Math.PI / 2));
      m.from = i => t => rotTri(t0, O, i * Math.PI / 2 * t);           // 绕大正方形中心旋转
      m.O = O; m.K = K; m.inner = m.tris.map(t => t[0]); m.u = u;
    } else if (method === "two"){
      const L = 300, u = L / (a + b), X0 = 80, X1 = 580, Y = 112;
      const O = [X0 + L / 2, Y + L / 2];
      const t0 = [[X0, Y], [X0 + a * u, Y], [X0, Y + b * u]];
      m.tris = [0, 1, 2, 3].map(i => rotTri(t0, O, i * Math.PI / 2));
      m.from = i => t => rotTri(t0, O, i * Math.PI / 2 * t);
      const off = [[0, a], [0, 0], [-b, 0], [a, -b]];                  // 第二种摆法里各三角形的平移（单位长）
      m.tris2 = m.tris.map((tr, i) => shift(tr, [X1 - X0 + off[i][0] * u, off[i][1] * u]));
      m.L = L; m.u = u; m.X0 = X0; m.X1 = X1; m.Y = Y; m.O = O;
      m.inner = [[X0 + a * u, Y], [X0 + L, Y + a * u], [X0 + b * u, Y + L], [X0, Y + b * u]];
    } else {
      const u = Math.min(430 / (a + b), 330 / Math.max(a, b)), W = (a + b) * u, x0 = 300 - W / 2, y0 = 470;
      const P1 = [x0, y0], E = [x0 + b * u, y0], P2 = [x0 + W, y0], Q1 = [x0, y0 - a * u], Q2 = [x0 + W, y0 - b * u];
      m.tris = [[P1, Q1, E], [P2, E, Q2]];
      m.P1 = P1; m.P2 = P2; m.E = E; m.Q1 = Q1; m.Q2 = Q2; m.u = u;
    }
    return m;
  }
  /* 给三角形的边写字：inside=true 写在三角形里面一侧 */
  function sideLab(g, p, q, ref, text, inside, o = {}){
    const u = geo.unit(geo.sub(q, p)), v = [u[1], -u[0]], toward = geo.dot(geo.sub(ref, geo.mid(p, q)), v) > 0;
    labelSeg(g, p, q, text, { side: toward === inside ? 1 : -1, size: 20, dist: 15, ...o });
  }
  const triDraw = (g, tr, o = {}) => poly(g, tr, { fill: "mainS", stroke: "main", width: 2.4, ...o });

  return {
    id: "math-tri-pythagoras-proof", subject: "数学", module: "三角形", title: "勾股定理的证明",
    desc: "给出直角边 a、b 和证法（赵爽弦图、两种摆法的拼图、梯形面积法），用全等直角三角形移动、旋转拼图，同一图形的面积用两种方法表示，推出 a² + b² = c²。",
    kps: ["勾股定理", "勾股定理的证明（赵爽弦图）", "拼图法证明勾股定理", "梯形面积法证明勾股定理", "面积法（等积法）"],
    params: [
      { key: "method", label: "证法", values: ["zhao", "two", "trap"], names: ["赵爽弦图", "两种摆法的拼图", "梯形面积法"] },
      { key: "a", label: "直角边 a", min: 1, max: 8, step: 1 },
      { key: "b", label: "直角边 b", min: 1, max: 8, step: 1 } ],
    presets: [
      { name: "赵爽弦图（3、4、5）", p: { method: "zhao", a: 3, b: 4 } },
      { name: "两种摆法的拼图", p: { method: "two", a: 3, b: 4 } },
      { name: "梯形面积法", p: { method: "trap", a: 3, b: 4 } },
      { name: "赵爽弦图（小正方形较大）", p: { method: "zhao", a: 2, b: 5 } },
      { name: "两直角边相等", p: { method: "two", a: 3, b: 3 } },
      { name: "填错的例子（两边相差太悬殊）", p: { method: "zhao", a: 1, b: 8 }, bad: true } ],
    validate(P){
      const r = Math.max(P.a, P.b) / Math.min(P.a, P.b);
      return r > 3 ? `两条直角边 ${num(P.a)} 和 ${num(P.b)} 相差太悬殊（长边超过短边的 3 倍），三角形太扁，拼图看不清。请让长边不超过短边的 3 倍。` : null;
    },
    stepNames: ["直角三角形", "拼图", "面积算法一", "面积算法二", "得出结论"],
    dur: [1300, 3000, 1600, 2600, 1800],
    caption(P, s){
      const { a, b, method } = P, I = x => `<i>${x}</i>`, sq = x => `${x}²`, c = cStr(a, b);
      const hd = `${I("a")}² + ${I("b")}² = ${I("c")}²`, nums = `${num(a)}² + ${num(b)}² = ${num(a * a + b * b)}，${I("c")} = ${c}。`;
      const lo = a <= b ? `${I("b")} − ${I("a")}` : `${I("a")} − ${I("b")}`;
      if (s === 0) return `${NAMES[method]}：直角三角形的两条直角边 ${I("a")} = ${num(a)}，${I("b")} = ${num(b)}，斜边为 ${I("c")}。`;
      if (method === "zhao") switch (s){
        case 1: return `复制成四个全等的直角三角形，绕中心依次旋转 90°，拼成边长为 ${I("c")} 的大正方形，中间空出一个小正方形。`;
        case 2: return `大正方形的边长是 ${I("c")}，面积是 <b>${sq(I("c"))}</b>。`;
        case 3: return a === b ? `两直角边相等，中间的小正方形缩成一个点，大正方形就是四个三角形：4 × ½${I("ab")}。`
          : `大正方形也等于四个直角三角形加中间边长 ${lo} 的小正方形：4 × ½${I("ab")} + (${lo})²。`;
        default: return `所以 ${I("c")}² = 2${I("ab")}${a === b ? "" : ` + (${lo})²`} = ${I("a")}² + ${I("b")}²，<b>${hd}</b>。${nums}`;
      }
      if (method === "two") switch (s){
        case 1: return `复制成四个全等的直角三角形，旋转到边长为 ${I("a")} + ${I("b")} 的正方形四角，中间空出边长为 ${I("c")} 的正方形。`;
        case 2: return `第一种摆法：大正方形面积 (${I("a")} + ${I("b")})² = 4 × ½${I("ab")} + <b>${I("c")}²</b>。`;
        case 3: return `把四个三角形平移成第二种摆法，空出两个正方形：(${I("a")} + ${I("b")})² = 4 × ½${I("ab")} + <b>${I("a")}² + ${I("b")}²</b>。`;
        default: return `两个大正方形一样大，去掉同样的四个三角形，剩下的面积相等：<b>${hd}</b>。${nums}`;
      }
      switch (s){
        case 1: return `把它旋转 90° 得到一个全等的三角形，两条直角边接成一条线段，连接两个锐角顶点，拼成一个直角梯形。`;
        case 2: return `梯形的上底 ${I("a")}、下底 ${I("b")}、高 ${I("a")} + ${I("b")}，面积 = ½(${I("a")} + ${I("b")})(${I("a")} + ${I("b")})。`;
        case 3: return `中间是腰为 ${I("c")} 的等腰直角三角形，所以梯形面积也等于 2 × ½${I("ab")} + ½${I("c")}²。`;
        default: return `两种算法相等：½(${I("a")} + ${I("b")})² = ${I("ab")} + ½${I("c")}²，化简得 <b>${hd}</b>。${nums}`;
      }
    },
    draw(g, P, s, k){
      const m = build(P), { a, b, method } = m;
      T(g, 24, 38, "勾股定理的证明 · " + NAMES[method], { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const lo = a <= b ? "`b` − `a`" : "`a` − `b`", fin = `∴ \`a\`^{2} + \`b\`^{2} = \`c\`^{2}`;
      const numLine = `${num(a)}^{2} + ${num(b)}^{2} = ${num(a * a + b * b)}，\`c\` = ${cStr(a, b)}`;
      const t0 = m.tris[0], G0 = geo.centroid(t0);
      /* 第 1 步：一个直角三角形（画边、标直角、标 a b c） */
      const firstTri = (tr, op = 1, legOp = 1, cIn = true) => {
        const G = geo.centroid(tr);
        poly(g, tr, { fill: "mainS", stroke: "none", opacity: sub(a0, 0.3, 0.7) * op });
        seg(g, tr[0], tr[1], { color: "main", width: 2.6, progress: ease(sub(a0, 0, 0.35)), opacity: op });
        seg(g, tr[0], tr[2], { color: "main", width: 2.6, progress: ease(sub(a0, 0.15, 0.5)), opacity: op });
        seg(g, tr[1], tr[2], { color: "main", width: 2.6, progress: ease(sub(a0, 0.35, 0.7)), opacity: op });
        rightAngle(g, tr[1], tr[0], tr[2], { opacity: sub(a0, 0.5, 0.8) * op });
        const lo2 = sub(a0, 0.6, 1) * op;
        sideLab(g, tr[0], tr[1], G, "`a`", true, { opacity: lo2 * legOp, fill: "ink" });
        sideLab(g, tr[0], tr[2], G, "`b`", true, { opacity: lo2 * legOp, fill: "ink" });
        sideLab(g, tr[1], tr[2], G, "`c`", cIn, { opacity: lo2, fill: "key", weight: 600 });
      };
      const lineAt = (x, y, txt, op, o = {}) => { if (op > 0) T(g, x, y, txt, { size: 23, opacity: op, ...o }); };

      if (method === "zhao"){
        const { K, O, inner, tris } = m;
        card(g, 548, 112, 392, 350, { opacity: sub(a2, 0, 0.4) });
        // 第 4 步：中间的小正方形
        if (a3 > 0 && a !== b){
          poly(g, inner, { fill: "keyS", stroke: "key", width: 2.4, opacity: sub(a3, 0.3, 0.7) });
          const side = geo.dist(inner[0], inner[1]);
          if (side >= 80) T(g, O[0], O[1] + 7, `(${lo})^{2}`, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.5, 0.9) });
        }
        // 四个三角形：第 1 个就是第 1 步的三角形，其余三个绕中心旋转过来
        for (let i = 1; i < 4; i++){
          if (a1 <= 0) break;
          const t = ease(sub(a1, (i - 1) * 0.25, (i - 1) * 0.25 + 0.4)); if (t <= 0) continue;
          const tr = s === 1 ? m.from(i)(t) : tris[i];
          triDraw(g, tr, { opacity: s === 1 && t < 1 ? 0.85 : 1 });
          if (s === 3) pulse(g, geo.centroid(tris[i]), sub(a3, 0, 0.4), "main", 6);
        }
        firstTri(t0, 1, 1, false);
        if (s === 3) pulse(g, G0, sub(a3, 0, 0.4), "main", 6);
        // 第 3 步：大正方形（压在三角形上面）
        if (a2 > 0){
          poly(g, K, { stroke: "key", width: 4, opacity: sub(a2, 0, 0.5) });
          labelSeg(g, K[3], K[0], "`c`", { side: 1, dist: 18, size: 21, fill: "key", weight: 600, opacity: sub(a2, 0.2, 0.6) });
          if (s === 2) pulse(g, O, sub(a2, 0.2, 0.8), "key", 14);
        }
        lineAt(570, 160, "`S`_{大正方形} = `c`^{2}", sub(a2, 0.4, 1), { fill: "key", weight: 600, halo: false });
        lineAt(570, 215, a === b ? "`S`_{大正方形} = 4 × ½`ab`" : `\`S\`_{大正方形} = 4 × ½\`ab\` + (${lo})^{2}`, sub(a3, 0.5, 1), { fill: "main", weight: 600, halo: false });
        lineAt(570, 275, a === b ? "`c`^{2} = 2`ab` = `a`^{2} + `b`^{2}" : `\`c\`^{2} = 2\`ab\` + (${lo})^{2} = \`a\`^{2} + \`b\`^{2}`, sub(a4, 0, 0.4), { halo: false });
        lineAt(570, 345, fin, sub(a4, 0.35, 0.75), { size: 28, fill: "ok", weight: 600, halo: false });
        lineAt(570, 405, numLine, sub(a4, 0.6, 1), { size: 21, fill: "ink", halo: false });
      }

      else if (method === "two"){
        const { L, X0, X1, Y, u, inner, tris, tris2 } = m;
        const sqL = [[X0, Y], [X0 + L, Y], [X0 + L, Y + L], [X0, Y + L]], sqR = sqL.map(p => [p[0] + X1 - X0, p[1]]);
        // 第 2 步：左边的大正方形与四个三角形
        if (a1 > 0){
          const op = sub(a1, 0, 0.25);
          poly(g, sqL, { stroke: "ink", width: 2.6, opacity: op });
          labelSeg(g, sqL[0], [X0 + a * u, Y], "`a`", { side: 1, dist: 15, size: 20, opacity: sub(a1, 0.8, 1) });
          labelSeg(g, [X0 + a * u, Y], sqL[1], "`b`", { side: 1, dist: 15, size: 20, opacity: sub(a1, 0.8, 1) });
          labelSeg(g, [X0, Y + b * u], sqL[0], "`b`", { side: 1, dist: 15, size: 20, opacity: sub(a1, 0.8, 1) });
          labelSeg(g, sqL[3], [X0, Y + b * u], "`a`", { side: 1, dist: 15, size: 20, opacity: sub(a1, 0.8, 1) });
        }
        if (a2 > 0){
          poly(g, inner, { fill: "keyS", stroke: "key", width: 2.6, opacity: sub(a2, 0, 0.5) });
          T(g, X0 + L / 2, Y + L / 2 + 9, "`c`^{2}", { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: sub(a2, 0.3, 0.7) });
          lineAt(X0 + L / 2, 470, "(`a` + `b`)^{2} = 4 × ½`ab` + `c`^{2}", sub(a2, 0.5, 1), { size: 22, anchor: "middle", fill: "key", weight: 600 });
        }
        for (let i = 1; i < 4; i++){
          if (a1 <= 0) break;
          const t = ease(sub(a1, 0.1 + (i - 1) * 0.22, 0.1 + (i - 1) * 0.22 + 0.4)); if (t <= 0) continue;
          triDraw(g, s === 1 ? m.from(i)(t) : tris[i], { opacity: s === 1 && t < 1 ? 0.85 : 1 });
        }
        firstTri(t0, 1, 1 - sub(a1, 0.7, 0.9));
        // 第 4 步：右边的大正方形，三角形平移成第二种摆法
        if (a3 > 0){
          poly(g, sqR, { stroke: "ink", width: 2.6, opacity: sub(a3, 0, 0.15) });
          const done = sub(a3, 0.7, 1), R0 = sqR[0];
          if (done > 0){
            poly(g, [R0, [R0[0] + a * u, R0[1]], [R0[0] + a * u, R0[1] + a * u], [R0[0], R0[1] + a * u]], { fill: "okS", stroke: "ok", width: 2.4, opacity: done });
            poly(g, [[R0[0] + a * u, R0[1] + a * u], [R0[0] + L, R0[1] + a * u], [R0[0] + L, R0[1] + L], [R0[0] + a * u, R0[1] + L]], { fill: "altS", stroke: "alt", width: 2.4, opacity: done });
            T(g, R0[0] + a * u / 2, R0[1] + a * u / 2 + 8, "`a`^{2}", { size: a * u > 60 ? 24 : 19, anchor: "middle", fill: "ok", weight: 600, opacity: done });
            T(g, R0[0] + a * u + b * u / 2, R0[1] + a * u + b * u / 2 + 8, "`b`^{2}", { size: b * u > 60 ? 24 : 19, anchor: "middle", fill: "alt", weight: 600, opacity: done });
          }
          tris.forEach((tr, i) => { const t = ease(sub(a3, 0.1 + i * 0.12, 0.45 + i * 0.12)); if (t <= 0) return;
            triDraw(g, s === 3 ? tr.map((p, j) => geo.lerp(p, tris2[i][j], t)) : tris2[i]); });
          const lop = sub(a3, 0.6, 0.9);
          labelSeg(g, R0, [R0[0] + a * u, R0[1]], "`a`", { side: 1, dist: 15, size: 20, opacity: lop });
          labelSeg(g, [R0[0] + a * u, R0[1]], sqR[1], "`b`", { side: 1, dist: 15, size: 20, opacity: lop });
          labelSeg(g, [R0[0], R0[1] + a * u], R0, "`a`", { side: 1, dist: 15, size: 20, opacity: lop });
          labelSeg(g, sqR[3], [R0[0], R0[1] + a * u], "`b`", { side: 1, dist: 15, size: 20, opacity: lop });
          lineAt(X1 + L / 2, 470, "(`a` + `b`)^{2} = 4 × ½`ab` + `a`^{2} + `b`^{2}", sub(a3, 0.75, 1), { size: 22, anchor: "middle", fill: "alt", weight: 600 });
        }
        lineAt(480, 528, fin, sub(a4, 0, 0.5), { size: 28, anchor: "middle", fill: "ok", weight: 600 });
        lineAt(480, 570, numLine, sub(a4, 0.4, 1), { size: 21, anchor: "middle" });
      }

      else {
        const { P1, P2, E, Q1, Q2, tris } = m, trap = [P1, P2, Q2, Q1];
        card(g, 572, 112, 368, 350, { opacity: sub(a2, 0, 0.4) });
        if (a3 > 0){
          poly(g, [Q1, E, Q2], { fill: "keyS", stroke: "none", opacity: sub(a3, 0.2, 0.6) });
          rightAngle(g, Q1, E, Q2, { color: "key", opacity: sub(a3, 0.3, 0.6) });
          T(g, geo.centroid([Q1, E, Q2])[0], geo.centroid([Q1, E, Q2])[1] - 2, "½`c`^{2}", { size: 21, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.5, 0.9) });
        }
        // 第 2 步：第二个三角形转过来，再连 Q1Q2
        if (a1 > 0){
          const t = ease(sub(a1, 0, 0.6));
          const tr = s === 1 ? moveTri(tris[0], -Math.PI / 2, tris[1], t) : tris[1];
          triDraw(g, tr, { opacity: s === 1 && t < 1 ? 0.85 : 1 });
          if (t >= 1){
            const G1 = geo.centroid(tris[1]);
            sideLab(g, tris[1][0], tris[1][1], G1, "`a`", true, { opacity: sub(a1, 0.6, 0.8) });
            sideLab(g, tris[1][0], tris[1][2], G1, "`b`", true, { opacity: sub(a1, 0.6, 0.8) });
            sideLab(g, tris[1][1], tris[1][2], G1, "`c`", true, { fill: "key", weight: 600, opacity: sub(a1, 0.6, 0.8) });
            rightAngle(g, tris[1][1], tris[1][0], tris[1][2], { opacity: sub(a1, 0.6, 0.8) });
          }
          seg(g, Q1, Q2, { color: "ink", progress: ease(sub(a1, 0.75, 1)) });
        }
        firstTri(t0);
        if (a2 > 0){
          poly(g, trap, { stroke: "key", width: 4, opacity: sub(a2, 0, 0.5) });
          labelSeg(g, P1, P2, "`a` + `b`", { side: -1, dist: 40, size: 20, fill: "key", opacity: sub(a2, 0.3, 0.7) });
        }
        dot(g, E, { r: 4, opacity: a0 });
        lineAt(592, 160, "`S`_{梯形} = ½(`a` + `b`)(`a` + `b`)", sub(a2, 0.4, 1), { fill: "key", weight: 600, halo: false });
        lineAt(592, 215, "`S`_{梯形} = 2 × ½`ab` + ½`c`^{2}", sub(a3, 0.5, 1), { fill: "main", weight: 600, halo: false });
        lineAt(592, 275, "½(`a` + `b`)^{2} = `ab` + ½`c`^{2}", sub(a4, 0, 0.4), { halo: false });
        lineAt(592, 345, fin, sub(a4, 0.35, 0.75), { size: 28, fill: "ok", weight: 600, halo: false });
        lineAt(592, 405, numLine, sub(a4, 0.6, 1), { size: 21, halo: false });
      }
    }
  };
})());
