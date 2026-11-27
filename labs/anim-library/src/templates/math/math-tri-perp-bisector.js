/* 线段垂直平分线的性质与判定 */
JY.register((() => {
  const { T, vis, sub, ease, easeOut, num, geo, seg, poly, dot, arc, rightAngle, tick, labelPt, pulse, fitPoints } = JY;

  /* 第 6 步里 P 沿 l 移到 hT 再回到原处（P 低就往上走，P 高就往下走） */
  const hT = P => P.h < 2.5 ? P.h + 1.5 : P.h - 1.5;
  const hAt = (P, s, k) => s === 5 ? P.h + (hT(P) - P.h) * Math.sin(Math.PI * ease(k)) : P.h;
  function build(P){
    const a = P.ab / 2;
    const m = { A: [-a, 0], B: [a, 0], M: [0, 0], T: [0, Math.max(P.h, hT(P)) + 1.1], D: [0, -P.h - 0.7] };
    const f = fitPoints([m.A, m.B, m.T, m.D, [-a - 0.6, 0], [a + 0.6, 0]], [110, 78, 850, 488], { maxU: 110 });
    return { f, a, A: f.P(m.A), B: f.P(m.B), M: f.P(m.M), Top: f.P(m.T), Bot: f.P(m.D), Pat: h => f.P([0, h]), len: h => Math.hypot(a, h) };
  }
  const len = v => { const r = Math.round(v * 100) / 100; return (Math.abs(v - r) < 1e-9 ? "= " : "≈ ") + num(r) + " cm"; };

  return {
    id: "math-tri-perp-bisector", subject: "数学", module: "三角形", title: "线段垂直平分线的性质",
    desc: "给出线段 AB 的长和点 P 到 AB 的距离，在 AB 的垂直平分线上取点 P，连 PA、PB，用 SAS 证全等得 PA = PB，再让 P 移动验证，最后讲逆定理（到线段两端距离相等的点在垂直平分线上）及作图依据。",
    kps: ["线段垂直平分线的性质", "线段垂直平分线的判定", "全等三角形的判定（SAS）", "尺规作线段垂直平分线的依据"],
    params: [
      { key: "ab", label: "AB 的长", min: 3, max: 8, step: 0.5, unit: "cm" },
      { key: "h", label: "P 到 AB 的距离", min: 1, max: 4, step: 0.5, unit: "cm" } ],
    presets: [
      { name: "AB = 6，P 在上方 4 处", p: { ab: 6, h: 4 } },
      { name: "P 离 AB 很近", p: { ab: 6, h: 1 } },
      { name: "短线段、P 较远", p: { ab: 3, h: 4 } },
      { name: "长线段", p: { ab: 8, h: 3 } } ],
    stepNames: ["垂直平分线", "取点 P", "连 PA、PB", "证明全等", "PA = PB", "移动点 P", "逆定理"],
    dur: [1600, 1000, 1300, 1800, 1300, 2600, 2400],
    caption(P, s){
      const pa = Math.hypot(P.ab / 2, P.h);
      switch (s){
        case 0: return `线段 <i>AB</i> = ${num(P.ab)} cm，<i>M</i> 是中点。直线 <i>l</i> 过 <i>M</i> 且 <i>l</i> ⊥ <i>AB</i>，<i>l</i> 就是 <i>AB</i> 的<b>垂直平分线</b>。`;
        case 1: return `在 <i>l</i> 上任取一点 <i>P</i>，<i>PM</i> = ${num(P.h)} cm。`;
        case 2: return `连接 <i>PA</i>、<i>PB</i>。它们相等吗？`;
        case 3: return `在 △<i>PMA</i> 和 △<i>PMB</i> 中，<i>AM</i> = <i>BM</i>，∠<i>PMA</i> = ∠<i>PMB</i> = 90°，<i>PM</i> = <i>PM</i>，所以 <b>△<i>PMA</i> ≌ △<i>PMB</i>（SAS）</b>。`;
        case 4: return `所以 <b><i>PA</i> = <i>PB</i></b>（${len(pa)}）：<b>线段垂直平分线上的点与这条线段两个端点的距离相等</b>。`;
        case 5: return `让点 <i>P</i> 在 <i>l</i> 上移动，<i>PA</i>、<i>PB</i> 的长跟着变，但两者<b>始终相等</b>。`;
        default: return `反过来，<b>与线段两个端点距离相等的点在这条线段的垂直平分线上</b>。以 <i>A</i>、<i>B</i> 为圆心、同样长为半径画弧，交点都在 <i>l</i> 上。`;
      }
    },
    draw(g, P, s, k){
      const D0 = build(P), { A, B, M, Top, Bot } = D0, h = hAt(P, s, k), Pp = D0.Pat(h);
      T(g, 24, 38, "线段垂直平分线的性质", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);

      // 第 4 步：两个三角形的底色
      if (a3 > 0){
        const fo = s === 3 ? 1 : 0.6;
        poly(g, [Pp, M, A], { stroke: "none", fill: "okS", opacity: sub(a3, 0, 0.45) * fo });
        poly(g, [Pp, M, B], { stroke: "none", fill: "altS", opacity: sub(a3, 0.3, 0.75) * fo });
      }
      // 第 1 步：AB、中点 M、垂直平分线 l
      seg(g, A, B, { progress: ease(sub(a0, 0, 0.3)) });
      tick(g, A, M, 1, { opacity: sub(a0, 0.3, 0.5) }); tick(g, M, B, 1, { opacity: sub(a0, 0.3, 0.5) });
      const lt = ease(sub(a0, 0.45, 0.85));
      if (lt > 0) seg(g, geo.lerp(M, Top, lt), geo.lerp(M, Bot, lt), { color: "main", width: 3 });
      rightAngle(g, B, M, Top, { opacity: sub(a0, 0.8, 1) });
      labelPt(g, A, "`A`", { dir: [-1, 0], dist: 18, opacity: sub(a0, 0.1, 0.3) });
      labelPt(g, B, "`B`", { dir: [1, 0], dist: 18, opacity: sub(a0, 0.1, 0.3) });
      labelPt(g, M, "`M`", { dir: [-0.62, -0.78], dist: 21, opacity: sub(a0, 0.3, 0.5) });
      labelPt(g, Top, "`l`", { dir: [-1, 0.3], dist: 16, fill: "main", opacity: sub(a0, 0.8, 1) });

      // 第 6 步：P 走过的位置留下痕迹
      if (a5 > 0){
        const ek = s === 5 ? ease(k) : 1;
        [0.5, 1].forEach(fr => { const o = Math.min(1, Math.max(0, (ek - Math.asin(fr) / Math.PI) * 12)) * (s > 5 ? 0.7 : 1); if (o <= 0) return;
          const q = D0.Pat(P.h + (hT(P) - P.h) * fr);
          seg(g, q, A, { color: "aux", width: 2.2, dash: "6 5", opacity: o }); seg(g, q, B, { color: "aux", width: 2.2, dash: "6 5", opacity: o });
          tick(g, q, A, 2, { color: "aux", opacity: o }); tick(g, q, B, 2, { color: "aux", opacity: o });
          dot(g, q, { r: 4.5, hollow: true, color: "aux", opacity: o }); });
      }
      // 第 3 步：PA、PB
      if (a2 > 0){
        seg(g, Pp, A, { color: "key", width: 3, progress: ease(sub(a2, 0, 0.55)) });
        seg(g, Pp, B, { color: "key", width: 3, progress: ease(sub(a2, 0.4, 1)) });
      }
      if (a4 > 0){ tick(g, Pp, A, 2, { color: "key", opacity: a4, width: 2.2 }); tick(g, Pp, B, 2, { color: "key", opacity: a4, width: 2.2 }); }

      // 第 7 步：以 A、B 为圆心、PA 为半径画弧，交点 P、P′ 都在 l 上
      if (a6 > 0){
        const r = geo.dist(A, Pp), P2 = D0.Pat(-P.h), ang = (o, q) => Math.atan2(q[1] - o[1], q[0] - o[0]) * 180 / Math.PI;
        const sw = (o, q, t) => { if (t <= 0) return; const c = ang(o, q), w = 17 / r * 180 / Math.PI; arc(g, o, r, c - w, c - w + 2 * w * t, { color: "aux", width: 2 }); };
        sw(A, Pp, ease(sub(a6, 0, 0.25))); sw(A, P2, ease(sub(a6, 0, 0.25)));
        sw(B, Pp, ease(sub(a6, 0.25, 0.5))); sw(B, P2, ease(sub(a6, 0.25, 0.5)));
        const o2 = sub(a6, 0.5, 0.7);
        seg(g, P2, A, { color: "ok", width: 2.4, dash: "7 5", opacity: o2 }); seg(g, P2, B, { color: "ok", width: 2.4, dash: "7 5", opacity: o2 });
        if (o2 > 0){ dot(g, P2, { r: 5, color: "ok", opacity: o2 }); labelPt(g, P2, "`P`′", { dir: geo.add([0, 1], geo.unit(geo.sub(B, P2))), dist: 27, fill: "ok", weight: 600, opacity: o2 }); }
        if (s === 6) pulse(g, P2, sub(a6, 0.55, 0.9), "ok", 7);
      }
      // 第 2 步：点 P
      if (a1 > 0){
        if (s === 1) pulse(g, Pp, a1, "main", 8);
        dot(g, Pp, { r: 5.5 * easeOut(a1), color: "main" });
        labelPt(g, Pp, "`P`", { dir: a2 > 0 ? geo.add([0, -1], geo.unit(geo.sub(B, Pp))) : [1, 0], dist: 26, fill: "main", weight: 600, opacity: a1 });
      }
      [A, B, M].forEach(q => dot(g, q, { r: 4, opacity: a0 }));

      // 舞台下方的式子
      const lines = [
        [a3 * (1 - a4), "△`PMA` ≌ △`PMB`（SAS）", "ok"],
        [a4 * (1 - a6), `\`PA\` = \`PB\` ${len(D0.len(h))}`, "key"],
        [a6, "`PA` = `PB`  ⇒  点 `P` 在线段 `AB` 的垂直平分线上", "ok"] ];
      lines.forEach(([o, t, c]) => { if (o > 0.01) T(g, 480, 556, t, { size: 27, anchor: "middle", fill: c, weight: 600, opacity: o }); });
    }
  };
})());
