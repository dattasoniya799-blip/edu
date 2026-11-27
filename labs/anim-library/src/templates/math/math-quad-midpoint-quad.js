/* 中点四边形：形状只由原四边形的对角线决定 */
JY.register((() => {
  const { S, T, fracT, vis, sub, ease, num, geo, seg, poly, dot, angleMark, rightAngle, tick, parMark, labelPt, pulse, fitPoints, card } = JY;

  const tw = (s, size) => { let w = 0; for (const ch of String(s).replace(/`|_\{|\^\{|\}/g, "")) w += /[⺀-￯]/.test(ch) ? size : ch === " " ? size * 0.3 : size * 0.56; return w; };
  /* 一行式子，可夹竖式分数（[分子, 分母]）。从 x 开始左对齐 */
  function mathLine(g, x0, y, parts, o = {}){
    const size = o.size || 19, gg = S(g, "g", { opacity: o.opacity }); let x = 0;
    parts.forEach(p => {
      if (typeof p === "string"){ const t = T(gg, x, y, p, { size, fill: o.fill, weight: o.weight, halo: false }); let w = 0; try { w = t.getComputedTextLength(); } catch (e) {} x += w || tw(p, size); }
      else { const fg = S(gg, "g", {}), w = fracT(fg, 0, y - size * 0.3, p[0], p[1], { size: size * 0.82, fill: o.fill, weight: o.weight, halo: false }), pad = size * 0.22;
        fg.setAttribute("transform", `translate(${x + pad + w / 2} 0)`); x += w + 2 * pad; }
    });
    gg.setAttribute("transform", `translate(${x0} 0)`); return gg;
  }
  const outN = (p, q, c) => { const u = geo.unit(geo.sub(q, p)); let n = [-u[1], u[0]]; if (geo.dot(n, geo.sub(geo.mid(p, q), c)) < 0) n = [-n[0], -n[1]]; return n; };

  const TYPES = {
    any:      { name: "任意四边形", long: "任意四边形", pts: () => [[0, 0], [7, 0], [6.2, 4.6], [1.6, 2.4]] },
    rect:     { name: "矩形", long: "矩形", pts: () => [[0, 0], [7, 0], [7, 4], [0, 4]] },
    rhombus:  { name: "菱形", long: "菱形", pts: () => [[0, 0], [5, 0], [8, 4], [3, 4]] },
    square:   { name: "正方形", long: "正方形", pts: () => [[0, 0], [5, 0], [5, 5], [0, 5]] },
    isoTrap:  { name: "等腰梯形", long: "等腰梯形", pts: () => [[0, 0], [8, 0], [6, 4], [2, 4]] },
    eqDiag:   { name: "对角线相等", long: "对角线相等的四边形", pts: () => [[0, 0], [7, 0], [6, 4], [7 - Math.sqrt(52 - 4.5 * 4.5), 4.5]] },     // |AC| = |BD| = √52
    perpDiag: { name: "对角线垂直", long: "对角线互相垂直的四边形", pts: () => [[0, 0], [7, 0], [6, 4.5], [3.4, 4.8]] } };                  // AC·BD = 0
  const KEYS = Object.keys(TYPES);

  function build(P){
    const m = TYPES[P.type].pts();                                                // 各类型都让 AB 水平放在下面
    const f = fitPoints(m, [90, 100, 540, 462], { maxU: 75 });
    const [A, B, C, D] = m.map(f.P), G0 = geo.centroid([A, B, C, D]);
    const E = geo.mid(A, B), F = geo.mid(B, C), G = geo.mid(C, D), H = geo.mid(D, A), O = geo.inter(A, C, B, D);
    const ac = geo.dist(A, C), bd = geo.dist(B, D), eq = Math.abs(ac - bd) < 1e-6 * ac;
    const th = geo.angle(C, O, D), perp = Math.abs(th - 90) < 1e-6;
    const kind = eq && perp ? "square" : eq ? "rhombus" : perp ? "rect" : "para";
    return { A, B, C, D, E, F, G, H, O, G0, eq, perp, kind, th: th > 90 ? 180 - th : th };
  }
  const KIND_NAME = { para: "平行四边形", rhombus: "菱形", rect: "矩形", square: "正方形" };
  const ROWS = [["para", "不相等也不垂直", "平行四边形"], ["rhombus", "相等", "菱形"], ["rect", "互相垂直", "矩形"], ["square", "相等且互相垂直", "正方形"]];

  return {
    id: "math-quad-midpoint-quad", subject: "数学", module: "四边形", title: "中点四边形",
    desc: "给出原四边形的类型（任意四边形、矩形、菱形、正方形、等腰梯形、对角线相等、对角线垂直），取四边中点顺次连接，用中位线说明中点四边形是平行四边形，再按原四边形对角线是否相等、垂直判断它是菱形、矩形还是正方形。",
    kps: ["中点四边形", "三角形中位线定理的应用", "平行四边形、矩形、菱形、正方形的判定"],
    params: [
      { key: "type", label: "原四边形", values: KEYS, names: KEYS.map(k => TYPES[k].long) } ],
    presets: [
      { name: "任意四边形", p: { type: "any" } },
      { name: "矩形（得菱形）", p: { type: "rect" } },
      { name: "菱形（得矩形）", p: { type: "rhombus" } },
      { name: "正方形（得正方形）", p: { type: "square" } },
      { name: "等腰梯形（得菱形）", p: { type: "isoTrap" } },
      { name: "对角线垂直的四边形", p: { type: "perpDiag" } } ],
    stepNames: ["原四边形", "四边中点", "顺次连接", "连对角线", "看对角线", "结论"],
    caption(P, s){
      const t = TYPES[P.type], b = build(P);
      switch (s){
        case 0: return `画一个${t.long} <i>ABCD</i>。`;
        case 1: return `取四条边的中点：<i>E</i>、<i>F</i>、<i>G</i>、<i>H</i> 分别是 <i>AB</i>、<i>BC</i>、<i>CD</i>、<i>DA</i> 的中点。`;
        case 2: return `顺次连接 <i>E</i>、<i>F</i>、<i>G</i>、<i>H</i>，得到的四边形 <i>EFGH</i> 叫做<b>中点四边形</b>。`;
        case 3: return `连接 <i>AC</i>、<i>BD</i>。由中位线定理，<i>EF</i>、<i>HG</i> 都平行于 <i>AC</i> 且等于 ${JY.fracH(1, 2)}<i>AC</i>，所以 <b><i>EFGH</i> 是平行四边形</b>。`;
        case 4: return b.kind === "square" ? `${t.long}的对角线相等且互相垂直，所以 <i>EFGH</i> 四边相等且有直角，<b>中点四边形是正方形</b>。`
          : b.kind === "rhombus" ? `${t.long}的对角线相等，<i>EF</i> = ${JY.fracH(1, 2)}<i>AC</i> = ${JY.fracH(1, 2)}<i>BD</i> = <i>FG</i>，<b>中点四边形是菱形</b>。`
          : b.kind === "rect" ? `${t.long}的对角线互相垂直，而 <i>EF</i> ∥ <i>AC</i>，<i>FG</i> ∥ <i>BD</i>，所以 <i>EF</i> ⊥ <i>FG</i>，<b>中点四边形是矩形</b>。`
          : `这个四边形的对角线既不相等，也不垂直（夹角 ${num(b.th, 0)}°），<b>中点四边形只是平行四边形</b>。`;
        default: return `中点四边形的形状<b>只由原四边形的对角线决定</b>：看对角线是否相等、是否垂直。`;
      }
    },
    draw(g, P, s, k){
      const t = TYPES[P.type], b = build(P), { A, B, C, D, E, F, G, H, O, G0 } = b;
      T(g, 24, 38, "中点四边形", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const Q = [E, F, G, H];

      // ---- 右侧文字 ----
      card(g, 600, 64, 336, 46, { opacity: sub(a0, 0.5, 1) });
      T(g, 618, 95, "原四边形：" + t.name, { size: 20, weight: 600, halo: false, opacity: sub(a0, 0.5, 1) });
      if (a3 > 0){
        card(g, 600, 124, 336, a4 > 0 ? 252 : 176, { opacity: sub(a3, 0.4, 0.7) });
        mathLine(g, 618, 162, ["`EF` ∥ `AC`，`EF` = ", ["1", "2"], "`AC`"], { opacity: sub(a3, 0.5, 0.7) });
        mathLine(g, 618, 206, ["`HG` ∥ `AC`，`HG` = ", ["1", "2"], "`AC`"], { opacity: sub(a3, 0.6, 0.8) });
        T(g, 618, 246, "∴ `EF` ∥ `HG`，`EF` = `HG`", { size: 19, halo: false, opacity: sub(a3, 0.7, 0.9) });
        T(g, 618, 280, "∴ 四边形 `EFGH` 是平行四边形", { size: 19, weight: 600, fill: "main", halo: false, opacity: sub(a3, 0.8, 1) });
      }
      if (a4 > 0){
        const L = b.kind === "square" ? ["∵ `AC` = `BD`，`AC` ⊥ `BD`", "∴ `EFGH` 是正方形"]
          : b.kind === "rhombus" ? ["∵ `AC` = `BD`，∴ `EF` = `FG`", "∴ 平行四边形 `EFGH` 是菱形"]
          : b.kind === "rect" ? ["∵ `AC` ⊥ `BD`，∴ `EF` ⊥ `FG`", "∴ 平行四边形 `EFGH` 是矩形"]
          : ["`AC` ≠ `BD`，`AC` 与 `BD` 不垂直", "∴ `EFGH` 只是平行四边形"];
        T(g, 618, 322, L[0], { size: 19, halo: false, opacity: sub(a4, 0.4, 0.7) });
        T(g, 618, 356, L[1], { size: 19, weight: 600, fill: "key", halo: false, opacity: sub(a4, 0.6, 0.9) });
      }
      if (a5 > 0){
        const op = sub(a5, 0, 0.4);
        card(g, 600, 390, 336, 160, { opacity: op });
        T(g, 618, 420, "原四边形的对角线 → 中点四边形", { size: 18, weight: 600, fill: "main", halo: false, opacity: op });
        ROWS.forEach(([kd, d, r], i) => { const y = 452 + i * 28, ro = sub(a5, 0.2 + i * 0.12, 0.4 + i * 0.12), cur = kd === b.kind;
          if (cur) S(g, "rect", { x: 610, y: y - 20, width: 316, height: 27, rx: 6, fill: "keyS", opacity: ro });
          T(g, 618, y, d, { size: 18, halo: false, fill: cur ? "key" : "ink", weight: cur ? 600 : 400, opacity: ro });
          T(g, 918, y, r, { size: 18, anchor: "end", halo: false, fill: cur ? "key" : "ink", weight: cur ? 600 : 400, opacity: ro }); });
      }

      // ---- 图形 ----
      // 中点四边形的填色在最底下
      if (a2 > 0) poly(g, Q, { stroke: "none", fill: "mainS", opacity: sub(a2, 0.7, 1) });
      // 对角线（辅助线）
      if (a3 > 0){
        seg(g, A, C, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a3, 0, 0.35)) });
        seg(g, B, D, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a3, 0.15, 0.5)) });
        const pm = sub(a3, 0.4, 0.7);
        parMark(g, geo.lerp(A, C, 0.12), geo.lerp(A, C, 0.2), 1, { color: "aux", opacity: pm });
        parMark(g, geo.lerp(B, D, 0.12), geo.lerp(B, D, 0.2), 2, { color: "aux", opacity: pm });
      }
      // 原四边形
      [[A, B], [B, C], [C, D], [D, A]].forEach(([p, q], i) => seg(g, p, q, { progress: ease(sub(a0, i * 0.15, i * 0.15 + 0.3)) }));
      const mo = sub(a0, 0.7, 1);
      if (P.type === "rect" || P.type === "square") [[B, A, D], [C, B, A], [D, C, B], [A, D, C]].forEach(([p, q, r]) => rightAngle(g, p, q, r, { opacity: mo }));
      if (P.type === "isoTrap"){ parMark(g, geo.lerp(A, B, 0.2), geo.lerp(A, B, 0.3), 1, { opacity: mo }); parMark(g, geo.lerp(D, C, 0.2), geo.lerp(D, C, 0.3), 1, { opacity: mo }); }
      // 中点四边形的边
      if (a2 > 0){
        Q.forEach((p, i) => seg(g, p, Q[(i + 1) % 4], { color: "main", width: 3.2, progress: ease(sub(a2, i * 0.18, i * 0.18 + 0.3)) }));
      }
      if (a3 > 0){ const pm = sub(a3, 0.6, 0.9);
        parMark(g, geo.lerp(E, F, 0.25), geo.lerp(E, F, 0.35), 1, { color: "main", opacity: pm }); parMark(g, geo.lerp(H, G, 0.25), geo.lerp(H, G, 0.35), 1, { color: "main", opacity: pm });
        parMark(g, geo.lerp(F, G, 0.25), geo.lerp(F, G, 0.35), 2, { color: "main", opacity: pm }); parMark(g, geo.lerp(E, H, 0.25), geo.lerp(E, H, 0.35), 2, { color: "main", opacity: pm }); }
      // 看对角线
      if (a4 > 0){
        const o1 = sub(a4, 0, 0.4), o2 = sub(a4, 0.3, 0.7);
        if (b.perp){ rightAngle(g, C, O, D, { color: "key", opacity: o1, width: 2 });
          [[H, E, F], [E, F, G], [F, G, H], [G, H, E]].forEach(([p, q, r]) => rightAngle(g, p, q, r, { color: "key", opacity: o2, width: 2 })); }
        else { const useCD = geo.angle(C, O, D) <= 90;
          angleMark(g, useCD ? C : D, O, useCD ? D : A, { r: 26, color: "key", fill: "keyS", label: num(b.th, 0) + "°", progress: o1 }); }
        if (b.eq){ [[A, C], [B, D]].forEach(([p, q]) => tick(g, geo.lerp(p, q, 0.7), geo.lerp(p, q, 0.8), 1, { color: "key", opacity: o1 }));
          Q.forEach((p, i) => tick(g, p, Q[(i + 1) % 4], 1, { color: "key", opacity: o2 })); }
        if (s === 4) pulse(g, O, sub(a4, 0.1, 0.6));
      }

      // 点与标注
      ["A", "B", "C", "D"].forEach((n, i) => labelPt(g, [A, B, C, D][i], "`" + n + "`", { away: G0, dist: 20, opacity: sub(a0, 0.15 + i * 0.15, 0.35 + i * 0.15) }));
      [A, B, C, D].forEach(p => dot(g, p, { r: 4, opacity: a0 }));
      if (a1 > 0){
        const sides = [[A, B], [B, C], [C, D], [D, A]];
        Q.forEach((p, i) => { const t1 = sub(a1, i * 0.2, i * 0.2 + 0.35);
          if (t1 <= 0) return;
          dot(g, p, { r: 5 * ease(t1), color: "key" });
          labelPt(g, p, "`" + "EFGH"[i] + "`", { dir: outN(sides[i][0], sides[i][1], G0), dist: 20, fill: "key", opacity: t1 });
          if (s === 1) pulse(g, p, t1); });
      }
      if (a3 > 0) dot(g, O, { r: 3.5, color: "aux", opacity: sub(a3, 0.4, 0.6) });

      // 下方结论
      if (a4 > 0) T(g, 315, 556, `中点四边形 \`EFGH\` 是${KIND_NAME[b.kind]}`, { size: 26, anchor: "middle", weight: 600, fill: "key", opacity: sub(a4, 0.6, 1) });
    }
  };
})());
