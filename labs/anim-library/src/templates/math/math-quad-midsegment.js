/* 三角形的中位线：倍长中位线，构造平行四边形证明 DE ∥ BC 且 DE = ½BC */
JY.register((() => {
  const { S, T, fracT, vis, sub, ease, num, geo, seg, poly, dot, angleMark, tick, labelPt, pulse, fitPoints } = JY;

  const tw = (s, size) => { let w = 0; for (const ch of String(s).replace(/`|_\{|\^\{|\}/g, "")) w += /[⺀-￯]/.test(ch) ? size : ch === " " ? size * 0.3 : size * 0.56; return w; };
  /* 一行式子，可夹竖式分数：parts 里字符串照写，[分子, 分母] 画成分数。整行以 cx 居中 */
  function mathLine(g, cx, y, parts, o = {}){
    const size = o.size || 26, gg = S(g, "g", { opacity: o.opacity }); let x = 0;
    parts.forEach(p => {
      if (typeof p === "string"){ const t = T(gg, x, y, p, { size, fill: o.fill, weight: o.weight }); let w = 0; try { w = t.getComputedTextLength(); } catch (e) {} x += w || tw(p, size); }
      else { const fg = S(gg, "g", {}), w = fracT(fg, 0, y - size * 0.3, p[0], p[1], { size: size * 0.8, fill: o.fill, weight: o.weight }); const pad = size * 0.22; fg.setAttribute("transform", `translate(${x + pad + w / 2} 0)`); x += w + 2 * pad; }
    });
    gg.setAttribute("transform", `translate(${cx - x / 2} 0)`); return gg;
  }
  /* 点的标注方向：背离与它相连的各点 */
  const away = (p, nb) => { let d = [0, 0]; nb.forEach(q => { const u = geo.unit(geo.sub(q, p)); d = [d[0] - u[0], d[1] - u[1]]; }); return geo.len(d) < 1e-3 ? [0, -1] : d; };

  function build(P){
    const r = geo.rad, angA = 180 - P.angB - P.angC, c = Math.sin(r(P.angC)) / Math.sin(r(angA));
    const m = { B: [0, 0], C: [1, 0], A: [c * Math.cos(r(P.angB)), c * Math.sin(r(P.angB))] };
    m.F = geo.add(m.C, geo.mul(geo.sub(m.A, m.B), 0.5));
    const f = fitPoints([m.A, m.B, m.C, m.F], [120, 95, 840, 465], { maxU: 560 });
    const A = f.P(m.A), B = f.P(m.B), C = f.P(m.C), F = f.P(m.F), D = geo.mid(A, B), E = geo.mid(A, C);
    return { A, B, C, D, E, F, angA };
  }

  return {
    id: "math-quad-midsegment", subject: "数学", module: "四边形", title: "三角形的中位线",
    desc: "给出三角形的两个底角和底边 BC 的长，取两边中点连成中位线，倍长中位线构造全等三角形和平行四边形，证明中位线平行于第三边且等于第三边的一半。",
    kps: ["三角形中位线定理", "倍长中线（倍长中位线）构造全等", "平行四边形的判定（一组对边平行且相等）"],
    params: [
      { key: "angB", label: "∠B", min: 30, max: 110, step: 5, unit: "°" },
      { key: "angC", label: "∠C", min: 30, max: 110, step: 5, unit: "°" },
      { key: "bc", label: "BC 长", min: 2, max: 12, step: 1 } ],
    presets: [
      { name: "锐角三角形", p: { angB: 65, angC: 50, bc: 6 } },
      { name: "直角三角形", p: { angB: 90, angC: 40, bc: 8 } },
      { name: "钝角三角形（∠B 钝角）", p: { angB: 105, angC: 35, bc: 10 } },
      { name: "∠C 是钝角", p: { angB: 35, angC: 100, bc: 4 } },
      { name: "填错的例子（两角之和太大）", p: { angB: 100, angC: 80, bc: 6 }, bad: true } ],
    validate(P){ return P.angB + P.angC > 150 ? `∠B + ∠C = ${num(P.angB + P.angC)}°，留给 ∠A 的不到 30°，三角形太扁。请让两角之和不超过 150°。` : null; },
    stepNames: ["画三角形", "取中点", "连中位线", "倍长作 F", "证全等", "平行四边形", "中位线定理"],
    caption(P, s){
      const bc = num(P.bc), h = num(P.bc / 2);
      switch (s){
        case 0: return `画 △<i>ABC</i>，∠<i>B</i> = ${num(P.angB)}°，∠<i>C</i> = ${num(P.angC)}°，<i>BC</i> = ${bc}。`;
        case 1: return `取 <i>AB</i> 的中点 <i>D</i>、<i>AC</i> 的中点 <i>E</i>：<i>AD</i> = <i>DB</i>，<i>AE</i> = <i>EC</i>。`;
        case 2: return `连接 <i>DE</i>。连接三角形两边中点的线段叫做<b>三角形的中位线</b>。<i>DE</i> 与 <i>BC</i> 有什么关系？`;
        case 3: return `延长 <i>DE</i> 到点 <i>F</i>，使 <i>EF</i> = <i>DE</i>，连接 <i>CF</i>。`;
        case 4: return `<i>AE</i> = <i>CE</i>，∠<i>AED</i> = ∠<i>CEF</i>（对顶角），<i>DE</i> = <i>FE</i>，所以 <b>△<i>ADE</i> ≌ △<i>CFE</i>（SAS）</b>。`;
        case 5: return `于是 <i>CF</i> = <i>AD</i> = <i>DB</i>，∠<i>ECF</i> = ∠<i>A</i>，<i>CF</i> ∥ <i>DB</i>。一组对边平行且相等，<b>四边形 <i>DBCF</i> 是平行四边形</b>。`;
        default: return `所以 <i>DF</i> ∥ <i>BC</i>，<i>DF</i> = <i>BC</i>，<b>中位线 <i>DE</i> ∥ <i>BC</i>，<i>DE</i> = ${JY.fracH(1, 2)}<i>BC</i></b> = ${h}。`;
      }
    },
    draw(g, P, s, k){
      const { A, B, C, D, E, F } = build(P);
      T(g, 24, 38, "三角形的中位线", { size: 27, fill: "main", weight: 600, halo: false });
      const a = i => vis(s, k, i), a0 = a(0), a1 = a(1), a2 = a(2), a3 = a(3), a4 = a(4), a5 = a(5), a6 = a(6);

      // 全等的两个三角形、平行四边形（填色放最底下）
      if (a4 > 0){ const o = sub(a4, 0, 0.4) * (1 - 0.6 * sub(a5, 0, 0.4));
        poly(g, [A, D, E], { stroke: "none", fill: "mainS", opacity: o }); poly(g, [C, F, E], { stroke: "none", fill: "okS", opacity: o }); }
      if (a5 > 0) poly(g, [D, B, C, F], { stroke: "none", fill: "altS", opacity: 0.8 * sub(a5, 0.55, 0.9) * (1 - 0.5 * sub(a6, 0, 0.4)) });

      // 第 7 步：DF 与 BC 同色加粗
      if (a6 > 0){ seg(g, D, F, { color: "ok", width: 5, progress: ease(sub(a6, 0, 0.35)), opacity: 0.55 }); seg(g, B, C, { color: "ok", width: 5, progress: ease(sub(a6, 0, 0.35)), opacity: 0.55 }); }

      // 三角形
      seg(g, B, C, { progress: ease(sub(a0, 0, 0.4)) });
      seg(g, C, A, { progress: ease(sub(a0, 0.3, 0.7)) });
      seg(g, A, B, { progress: ease(sub(a0, 0.6, 1)) });

      // 第 4 步：倍长，连 CF（辅助线）
      if (a3 > 0){
        seg(g, E, F, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a3, 0, 0.45)) });
        seg(g, C, F, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a3, 0.5, 0.85)) });
        tick(g, E, F, 3, { opacity: sub(a3, 0.35, 0.55), color: "main" });
      }
      // 第 3 步：中位线
      if (a2 > 0){ seg(g, D, E, { color: "main", width: 3.4, progress: ease(sub(a2, 0, 0.6)) }); tick(g, D, E, 3, { opacity: a3 > 0 ? sub(a3, 0.35, 0.55) : 0, color: "main" }); }

      // 第 2 步：中点
      if (a1 > 0){
        const t1 = sub(a1, 0, 0.5), t2 = sub(a1, 0.4, 0.9);
        tick(g, A, D, 1, { opacity: t1 }); tick(g, D, B, 1, { opacity: t1 });
        tick(g, A, E, 2, { opacity: t2 }); tick(g, E, C, 2, { opacity: t2 });
      }
      // 第 5 步：对顶角
      if (a4 > 0){
        angleMark(g, A, E, D, { r: 22, color: "alt", fill: "altS", progress: sub(a4, 0.35, 0.65) });
        angleMark(g, C, E, F, { r: 22, color: "alt", fill: "altS", progress: sub(a4, 0.5, 0.8) });
      }
      // 第 6 步：∠ECF = ∠A，CF = DB
      if (a5 > 0){
        angleMark(g, D, A, E, { r: 30, color: "key", fill: "keyS", progress: sub(a5, 0, 0.35) });
        angleMark(g, E, C, F, { r: 30, color: "key", fill: "keyS", progress: sub(a5, 0.15, 0.5) });
        tick(g, C, F, 1, { opacity: sub(a5, 0.35, 0.6), color: "key" });
      }

      // 标注
      const lab = (p, n, d, op, fill) => labelPt(g, p, "`" + n + "`", { dir: d, dist: 21, opacity: op, fill });
      lab(A, "A", away(A, [B, C]), sub(a0, 0.5, 1));
      lab(B, "B", away(B, [A, C]), sub(a0, 0.1, 0.5));
      lab(C, "C", away(C, a3 > 0.5 ? [A, B, F] : [A, B]), sub(a0, 0.1, 0.5));
      if (a1 > 0){ lab(D, "D", away(D, [A, B, E]), sub(a1, 0, 0.5)); lab(E, "E", geo.add(geo.unit(geo.sub(A, E)), geo.unit(geo.sub(F, E))), sub(a1, 0.4, 0.9)); }
      if (a3 > 0) lab(F, "F", away(F, [E, C]), sub(a3, 0.35, 0.6), "aux");
      // 长度：BC 一开始就标；DE 在最后一步标
      const nBC = geo.unit([-(C[1] - B[1]), C[0] - B[0]]);       // BC 的法向，朝 A 的反侧
      const sideBC = geo.dot(nBC, geo.sub(A, B)) > 0 ? -1 : 1;
      T(g, (B[0] + C[0]) / 2 + nBC[0] * 26 * sideBC, (B[1] + C[1]) / 2 + nBC[1] * 26 * sideBC + 7, num(P.bc), { size: 20, anchor: "middle", fill: a6 > 0 ? "ok" : "ink", opacity: sub(a0, 0.3, 0.6) });
      if (a6 > 0){ const m = geo.mid(D, E); T(g, m[0] + nBC[0] * 26 * sideBC, m[1] + nBC[1] * 26 * sideBC + 7, num(P.bc / 2), { size: 20, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a6, 0.4, 0.8) }); }

      if (P.angB === 90) JY.rightAngle(g, A, B, C, { opacity: sub(a0, 0.7, 1) });
      if (P.angC === 90) JY.rightAngle(g, A, C, B, { opacity: sub(a0, 0.7, 1) });
      // 点
      [A, B, C].forEach(p => dot(g, p, { r: 4, opacity: a0 }));
      if (a1 > 0){ dot(g, D, { r: 4.5 * ease(sub(a1, 0, 0.4)), color: "key" }); dot(g, E, { r: 4.5 * ease(sub(a1, 0.4, 0.8)), color: "key" }); if (s === 1){ pulse(g, D, sub(a1, 0.1, 0.5)); pulse(g, E, sub(a1, 0.5, 0.9)); } }
      if (a3 > 0) dot(g, F, { r: 4, color: "aux", opacity: sub(a3, 0.3, 0.5) });

      // 下方的式子
      const X = 480, Y = 550, o = (i, last) => sub(a(i), 0.5, 1) * (last ? 1 : 1 - sub(a(i + 1), 0, 0.3));
      const L = [
        [1, "`AD` = `DB`，`AE` = `EC`", "ink"], [2, "`DE` 是 △`ABC` 的中位线", "main"], [3, "`EF` = `DE`", "ink"],
        [4, "△`ADE` ≌ △`CFE`（SAS）", "key"], [5, "`CF` ∥ `DB`，`CF` = `DB` ⇒ 四边形 `DBCF` 是平行四边形", "alt"] ];
      L.forEach(([i, t, c]) => { const op = o(i, false); if (op > 0) T(g, X, Y, t, { size: i === 5 ? 24 : 26, anchor: "middle", fill: c, weight: 600, opacity: op }); });
      if (a6 > 0) mathLine(g, X, Y, ["`DE` ∥ `BC`，`DE` = ", ["1", "2"], "`BC` = " + num(P.bc / 2)], { size: 27, fill: "ok", weight: 600, opacity: sub(a6, 0.5, 1) });
    }
  };
})());
