/* 线段的中点与和差；两点之间线段最短 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, geo, seg, dot, labelPt, pulse, tick, poly } = JY;
  const XA = 180, XB = 780, Y0 = 210;                     // 线段 AB 在舞台上的位置（长度按参数换算比例尺）

  function build(P){
    P = { ...P, AB: P.AC + P.CB };                          // AB = AC + CB
    const L = XB - XA, u = L / P.AB;                        // u：每厘米多少像素
    const A = [XA, Y0], B = [XB, Y0], C = [XA + P.AC * u, Y0], M = [(XA + XB) / 2, Y0];
    const CB = P.CB, AM = P.AB / 2, dCM = P.AC - AM, CM = Math.abs(dCM);
    // 第 5 步的两条别的路：折线 A→P→B、一段曲线，长度按画出来的样子量
    const Pp = [XA + 0.3 * L, Y0 + 105];
    const curve = []; for (let i = 0; i <= 120; i++){ const t = i / 120; curve.push([XA + L * t, Y0 + 190 * Math.sin(Math.PI * t)]); }
    let cl = 0; for (let i = 1; i < curve.length; i++) cl += geo.dist(curve[i - 1], curve[i]);
    const polyLen = (geo.dist(A, Pp) + geo.dist(Pp, B)) / u, curveLen = cl / u;
    return { AB: P.AB, u, A, B, C, M, CB, AM, dCM, CM, Pp, curve, polyLen, curveLen, same: CM < 1e-9 };
  }
  /* 尺寸线：两端有短竖线，数写在上方 */
  function dim(g, x1, x2, y, label, color, a){
    if (a <= 0) return;
    const gg = S(g, "g", { opacity: a }), w = (x2 - x1) * ease(a);
    S(gg, "line", { x1, y1: y, x2: x1 + w, y2: y, stroke: color, "stroke-width": 1.8 });
    S(gg, "line", { x1, y1: y - 6, x2: x1, y2: y + 6, stroke: color, "stroke-width": 1.8 });
    if (a >= 1 || w > 0) S(gg, "line", { x1: x1 + w, y1: y - 6, x2: x1 + w, y2: y + 6, stroke: color, "stroke-width": 1.8 });
    T(gg, (x1 + x2) / 2, y - 10, label, { size: 19, anchor: "middle", fill: color, opacity: sub(a, 0.5, 1) });
  }
  const cm = v => num(v) + " cm";
  function cmLine(P, b){
    const am = num(b.AM), ac = num(P.AC);
    if (b.same) return "`AM` = `MB` = ½`AB` = " + am + " cm，点 `C` 与 `M` 重合";
    return "`AM` = `MB` = ½`AB` = " + am + " cm，" + (b.dCM > 0 ? `\`CM\` = \`AC\` − \`AM\` = ${ac} − ${am}` : `\`CM\` = \`AM\` − \`AC\` = ${am} − ${ac}`) + " = " + cm(b.CM);
  }

  return {
    id: "math-geo-segment", subject: "数学", module: "图形初步", title: "线段的中点与和差",
    desc: "给出线段 AB 上一点 C 分成的两段 AC、CB 的长（只知 AB 和 AC 时先算 CB = AB − AC），画出 AB = AC + CB、中点 M 及 CM 的长，最后比较折线、曲线与线段，说明两点之间线段最短。线段和差、中点计算题用它。",
    kps: ["线段的和与差", "线段的中点", "两点之间，线段最短", "两点间的距离"],
    params: [
      { key: "AC", label: "AC 的长", min: 0.5, max: 10, step: 0.5, unit: "cm" },
      { key: "CB", label: "CB 的长（= AB − AC）", min: 0.5, max: 10, step: 0.5, unit: "cm" } ],
    presets: [
      { name: "AB = 10，AC = 6", p: { AC: 6, CB: 4 } },
      { name: "C 在中点左侧", p: { AC: 4, CB: 8 } },
      { name: "C 恰好是中点", p: { AC: 4, CB: 4 } },
      { name: "C 靠近端点", p: { AC: 10, CB: 0.5 } } ],
    stepNames: ["线段 AB", "点 C", "线段的和差", "中点 M", "线段最短"],
    caption(P, s){
      const b = build(P), ab = num(b.AB), ac = num(P.AC), cb = num(b.CB), am = num(b.AM);
      switch (s){
        case 0: return `画一条线段 <i>AB</i>，长 ${ab} cm。`;
        case 1: return `在线段 <i>AB</i> 上取一点 <i>C</i>，<i>AC</i> = ${ac} cm，它把 <i>AB</i> 分成 <i>AC</i>、<i>CB</i> 两段。`;
        case 2: return `<b><i>AB</i> = <i>AC</i> + <i>CB</i></b>，反过来 <i>CB</i> = <i>AB</i> − <i>AC</i> = ${ab} − ${ac} = ${cb} cm。`;
        case 3: return b.same ? `中点 <i>M</i> 把 <i>AB</i> 分成相等的两段，<i>AM</i> = <i>MB</i> = ${am} cm，这里 <i>C</i> 恰好就是中点。`
          : `中点 <i>M</i> 把 <i>AB</i> 分成相等的两段，<i>AM</i> = <i>MB</i> = ${am} cm，所以 <b><i>CM</i> = ${num(b.CM)} cm</b>。`;
        default: return `从 <i>A</i> 到 <i>B</i>，折线长约 ${num(b.polyLen, 1)} cm，曲线长约 ${num(b.curveLen, 1)} cm，都比 ${ab} cm 长：<b>两点之间，线段最短</b>。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { A, B, C, M, Pp } = b;
      T(g, 24, 38, "线段的和差与中点", { size: 27, fill: "main", weight: 600, halo: false });

      // 第 5 步：两条别的路（画在线段下方，先画，压在线段下面）
      const a4 = vis(s, k, 4);
      if (a4 > 0){
        const t1 = ease(sub(a4, 0, 0.4)), t2 = ease(sub(a4, 0.3, 0.75));
        if (t1 > 0){
          const l1 = geo.dist(A, Pp), l2 = geo.dist(Pp, B), d = (l1 + l2) * t1;
          seg(g, A, Pp, { color: "alt", width: 3, progress: d / l1 });
          if (d > l1) seg(g, Pp, B, { color: "alt", width: 3, progress: (d - l1) / l2 });
          dot(g, Pp, { r: 4.5, color: "alt", opacity: sub(a4, 0.05, 0.2) });
          labelPt(g, Pp, "`P`", { dir: [0, -1], dist: 20, fill: "alt", opacity: sub(a4, 0.1, 0.3) });
        }
        if (t2 > 0){ const n = Math.max(2, Math.round(b.curve.length * t2)); poly(g, b.curve.slice(0, n), { close: false, stroke: "ink", width: 2.8 }); }
        const la = sub(a4, 0.7, 1), Y = 556;
        const item = (cx, color, text, w) => { if (la <= 0) return;
          S(g, "line", { x1: cx - 118, y1: Y - 7, x2: cx - 86, y2: Y - 7, stroke: color, "stroke-width": w, opacity: la, "stroke-linecap": "round" });
          T(g, cx - 78, Y, text, { size: 20, fill: color, weight: 600, opacity: la }); };
        item(190, "main", `线段 \`AB\` = ${cm(b.AB)}（最短）`, 4);
        item(490, "alt", `折线 \`APB\` ≈ ${num(b.polyLen, 1)} cm`, 3);
        item(790, "ink", `曲线 ≈ ${num(b.curveLen, 1)} cm`, 2.8);
      }

      // 第 1 步：线段 AB
      const a0 = vis(s, k, 0);
      seg(g, A, B, { color: "main", width: s >= 4 ? 3.6 + 1.4 * a4 : 3.6, progress: ease(sub(a0, 0, 0.6)) });
      labelPt(g, A, "`A`", { dir: [-1, 0.15], dist: 18, opacity: sub(a0, 0, 0.3) });
      labelPt(g, B, "`B`", { dir: [1, 0.15], dist: 18, opacity: sub(a0, 0.4, 0.7) });
      dim(g, A[0], B[0], Y0 - 92, "`AB` = " + cm(b.AB), "main", sub(a0, 0.55, 1));

      // 第 2 步：点 C，AC、CB 两段
      const a1 = vis(s, k, 1);
      if (a1 > 0){
        labelPt(g, C, "`C`", { dir: [0, -1], dist: 18, opacity: sub(a1, 0.1, 0.4) });
        dim(g, A[0], C[0], Y0 - 46, "`AC` = " + cm(P.AC), "ink", sub(a1, 0.3, 0.8));
        dim(g, C[0], B[0], Y0 - 46, "`CB` = " + cm(b.CB), "ink", sub(a1, 0.5, 1));
      }

      // 第 3 步：和差
      const a2 = vis(s, k, 2);
      if (a2 > 0){
        if (s === 2) pulse(g, C, a2, "key", 8);
        T(g, 480, 448, `\`AB\` = \`AC\` + \`CB\` = ${num(P.AC)} + ${num(b.CB)} = ${cm(b.AB)}`, { size: 24, anchor: "middle", fill: "key", weight: 600, opacity: sub(a2, 0.2, 0.8) });
      }

      // 第 4 步：中点 M
      const a3 = vis(s, k, 3);
      if (a3 > 0){
        if (!b.same) seg(g, C, M, { color: "key", width: 6, progress: ease(sub(a3, 0.4, 0.8)) });
        // 等长记号放在离点 C 远一点的位置，免得压在 C 上
        const f = [0.5, 0.35, 0.65, 0.22, 0.78].find(t => [geo.lerp(A, M, t), geo.lerp(M, B, t)].every(q => Math.abs(q[0] - C[0]) > 16)) || 0.5;
        const ta = geo.lerp(A, M, f), tb = geo.lerp(M, B, f), dx = [3, 0];
        tick(g, geo.sub(ta, dx), geo.add(ta, dx), 2, { color: "main", opacity: sub(a3, 0.2, 0.5) });
        tick(g, geo.sub(tb, dx), geo.add(tb, dx), 2, { color: "main", opacity: sub(a3, 0.2, 0.5) });
        dot(g, M, { r: 5.5 * easeOut(sub(a3, 0, 0.3)), color: "key" });
        labelPt(g, M, "`M`", { dir: [0, 1], dist: 22, fill: "key", weight: 600, opacity: sub(a3, 0.1, 0.4) });
        T(g, 480, 496, cmLine(P, b), { size: 24, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a3, 0.5, 1) });
      }

      // 点最后画
      [A, B].forEach(p => dot(g, p, { r: 4.5, opacity: sub(a0, 0, 0.3) }));
      if (a1 > 0) dot(g, C, { r: 5 * easeOut(sub(a1, 0, 0.3)), color: "ink" });
      if (s === 4) pulse(g, geo.mid(A, B), sub(a4, 0.7, 1), "main", 10);
    }
  };
})());
