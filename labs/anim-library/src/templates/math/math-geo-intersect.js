/* 相交线：邻补角、对顶角、垂直、垂线段最短 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, clamp, lerp, geo, seg, dot, angleMark, rightAngle, labelPt, pulse, arc } = JY;
  const O = [480, 290], RA = 380, RC = 200;                 // 交点，AB 半长，CD 半长
  const at = (deg, r) => [O[0] + r * Math.cos(geo.rad(deg)), O[1] - r * Math.sin(geo.rad(deg))];
  /* 写在角 [t1,t2]（数学角，逆时针）正中间的文字，离顶点多远才不压两边 */
  const fitR = (t1, t2, hw, hh) => { const half = geo.rad((t2 - t1) / 2);
    const need = Math.max(...[t1, t2].map(t => hw * Math.abs(Math.sin(geo.rad(t))) + hh * Math.abs(Math.cos(geo.rad(t))) + 4));
    return need / Math.sin(half); };
  // 第 6 步：P 在 OC 上，Q1、Q2、Q3 在直线 AB 上（像素，1 cm = 50 像素）
  const PX = 50, PD = 150, QS = [110, -170, 290];

  /* 四个角：∠1 = ∠BOC，∠2 = ∠COA，∠3 = ∠AOD，∠4 = ∠DOB（逆时针编号） */
  function sectors(t){ return [[0, t], [t, 180], [180, 180 + t], [180 + t, 360]]; }
  function curTheta(P, s, k){ return s < 4 ? P.theta : lerp(P.theta, 90, ease(sub(vis(s, k, 4), 0, 0.7))); }
  function perp(){
    const Pp = at(90, PD), Qs = QS.map(x => [O[0] + x, O[1]]), L = Qs.map(q => geo.dist(Pp, q) / PX);
    return { Pp, Qs, L, PO: PD / PX };
  }

  return {
    id: "math-geo-intersect", subject: "数学", module: "图形初步", title: "相交线与垂线",
    desc: "给出两条相交直线的夹角 ∠1，标出四个角，讲邻补角互补、对顶角相等；再把夹角转成 90° 得到垂直，最后比较点到直线上各点的连线，说明垂线段最短。",
    kps: ["邻补角", "对顶角相等", "垂直的定义（垂线、垂足）", "垂线段最短", "点到直线的距离"],
    params: [ { key: "theta", label: "∠1 的度数（两直线的夹角）", min: 15, max: 165, step: 1, unit: "°" } ],
    presets: [
      { name: "夹角 50°", p: { theta: 50 } },
      { name: "夹角 30°", p: { theta: 30 } },
      { name: "∠1 是钝角（120°）", p: { theta: 120 } },
      { name: "接近垂直（80°）", p: { theta: 80 } },
      { name: "已经垂直（90°）", p: { theta: 90 } } ],
    stepNames: ["两线相交", "四个角", "邻补角", "对顶角", "垂直", "垂线段最短"],
    caption(P, s){
      const a = num(P.theta), b = num(180 - P.theta), L = perp().L;
      switch (s){
        case 0: return `直线 <i>AB</i> 与直线 <i>CD</i> 相交于点 <i>O</i>。`;
        case 1: return `两条直线相交，在交点处形成四个角 ∠1、∠2、∠3、∠4，其中 ∠1 = ${a}°。`;
        case 2: return `∠1 与 ∠2 有公共边 <i>OC</i>，另一边互为反向延长线，叫<b>邻补角</b>，合起来是平角：∠2 = 180° − ${a}° = ${b}°。`;
        case 3: return `∠1 与 ∠3 是<b>对顶角</b>。∠1、∠3 都与 ∠2 互补，所以 <b>∠1 = ∠3 = ${a}°</b>；同理 ∠2 = ∠4 = ${b}°。`;
        case 4: return P.theta === 90 ? `∠1 = 90°，四个角都是直角，这时 <b><i>AB</i> ⊥ <i>CD</i></b>，垂足是 <i>O</i>。`
          : `绕点 <i>O</i> 转动 <i>CD</i>，让 ∠1 变成 90°，四个角都成了直角：<b><i>AB</i> ⊥ <i>CD</i></b>，垂足是 <i>O</i>。`;
        default: return `点 <i>P</i> 与直线 <i>AB</i> 上各点的连线中，<b>垂线段 <i>PO</i> 最短</b>（${num(PD / PX)} cm），它的长度叫点 <i>P</i> 到直线 <i>AB</i> 的距离。`;
      }
    },
    draw(g, P, s, k){
      const th = curTheta(P, s, k), secs = sectors(th);
      const A = at(180, RA), B = at(0, RA), C = at(th, RC), D = at(180 + th, RC);
      T(g, 24, 38, "相交线与垂线", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const fade5 = 1 - sub(a5, 0, 0.4);                        // 最后一步把四个角的标注淡出，腾出地方
      const cols = ["main", "alt", "main", "alt"];

      // 第 3、4 步的临时强调：平角、对顶角
      if (s === 2 && a2 > 0){ arc(g, O, 62, 0, -180, { color: "none", fill: "keyS", sector: true, opacity: 0.8 * sub(a2, 0, 0.4) });
        arc(g, O, 62, 0, -180 * ease(sub(a2, 0, 0.6)), { color: "key", width: 2.6 }); }
      if (s === 3 && a3 > 0) [secs[0], secs[2]].forEach(([t1, t2]) => { arc(g, O, 62, -t1, -t1 - (t2 - t1) * ease(sub(a3, 0, 0.5)), { color: "key", width: 2.6, fill: "keyS", sector: true, fillOpacity: 0.8 }); });

      // 两条直线
      seg(g, A, B, { progress: ease(sub(a0, 0, 0.45)) });
      seg(g, D, C, { progress: ease(sub(a0, 0.35, 0.8)) });
      if (s === 2) seg(g, A, B, { color: "key", width: 4, opacity: sub(a2, 0.2, 0.5) });
      labelPt(g, A, "`A`", { dir: [-1, 0], dist: 18, opacity: sub(a0, 0.1, 0.4) });
      labelPt(g, B, "`B`", { dir: [1, 0], dist: 18, opacity: sub(a0, 0.3, 0.5) });
      labelPt(g, C, "`C`", { away: O, dist: 18, opacity: sub(a0, 0.6, 0.9) });
      labelPt(g, D, "`D`", { away: O, dist: 18, opacity: sub(a0, 0.6, 0.9) });

      // 四个角：弧、编号、度数
      const arcOp = fade5 * (1 - (s >= 4 && th === 90 ? sub(a4, 0.7, 1) : 0));
      secs.forEach(([t1, t2], i) => {
        if (a1 <= 0) return;
        const p = sub(a1, i * 0.18, i * 0.18 + 0.4), q1 = at(t1, 10), q2 = at(t2, 10);
        if (arcOp > 0) angleMark(g, q1, O, q2, { r: 30, color: cols[i], width: 2, progress: p, opacity: arcOp });
        const mid = (t1 + t2) / 2, rd = clamp(fitR(t1, t2, 6, 8), 46, 200), rv = clamp(Math.max(rd + 30, fitR(t1, t2, 19, 8)), 70, 235);
        const cd = at(mid, rd);
        T(g, cd[0], cd[1] + 7, String(i + 1), { size: 20, anchor: "middle", fill: cols[i], weight: 600, opacity: sub(p, 0.5, 1) * fade5 });
        const shown = i === 0 ? a1 : i === 1 ? a2 : a3;           // ∠1 的度数已知；∠2 第 3 步算出；∠3、∠4 第 4 步得到
        if (shown > 0){ const cv = at(mid, rv), v = i % 2 === 0 ? th : 180 - th;
          T(g, cv[0], cv[1] + 6, num(v, 0) + "°", { size: 18, anchor: "middle", fill: cols[i], opacity: sub(i === 0 ? p : shown, 0.5, 1) * fade5 }); }
      });
      if (a4 > 0 && th === 90) rightAngle(g, B, O, C, { size: 16, color: "key", width: 2.2, opacity: sub(a4, 0.7, 1) });

      // 第 6 步：垂线段最短
      if (a5 > 0){
        const { Pp, Qs, L } = perp(), order = [0, 1, 2];
        order.forEach(i => { const t = ease(sub(a5, 0.3 + i * 0.15, 0.5 + i * 0.15)); if (t <= 0) return;
          seg(g, Pp, Qs[i], { color: "alt", width: 2.4, progress: t });
          dot(g, Qs[i], { r: 4.5, color: "alt", opacity: t });
          labelPt(g, Qs[i], "`Q`_{" + (i + 1) + "}", { dir: [0, 1], dist: 22, fill: "alt", opacity: t }); });
        seg(g, Pp, O, { color: "key", width: 4.2, progress: ease(sub(a5, 0.1, 0.35)) });
        dot(g, Pp, { r: 5.5 * easeOut(sub(a5, 0, 0.15)), color: "key" });
        labelPt(g, Pp, "`P`", { dir: [-1, 0], dist: 18, fill: "key", weight: 600, opacity: sub(a5, 0, 0.2) });
      }

      // 交点 O：写在较宽的下方角里
      const od = P.theta >= 90 ? 180 + th / 2 : 270 + th / 2;
      labelPt(g, O, "`O`", { dir: geo.sub(at(od, 1), O), dist: 16, opacity: sub(a0, 0.7, 1) });
      dot(g, O, { r: 4.5, opacity: sub(a0, 0.7, 1) });
      if (s === 0) pulse(g, O, sub(a0, 0.75, 1), "key", 8);

      // 底部的式子
      const { L } = perp(), b = num(180 - P.theta, 0), a = num(P.theta, 0);
      const lines = [null, null, `∠1 + ∠2 = 180°，∠2 = 180° − ${a}° = ${b}°`, `∠1 = ∠3 = ${a}°，∠2 = ∠4 = ${b}°（对顶角相等）`,
        `∠1 = 90°，\`AB\` ⊥ \`CD\`，垂足为 \`O\``, `\`PO\` = ${num(PD / PX)} < \`PQ\`_{1} ≈ ${num(L[0], 1)} < \`PQ\`_{2} ≈ ${num(L[1], 1)} < \`PQ\`_{3} ≈ ${num(L[2], 1)}（cm）`];
      const lc = [null, null, "key", "main", "key", "key"];
      for (let i = 2; i <= 5; i++){ const op = sub(vis(s, k, i), i === 4 ? 0.7 : 0.5, 1) * (1 - sub(vis(s, k, i + 1), 0, 0.3));
        if (op > 0) T(g, 480, 552, lines[i], { size: 26, anchor: "middle", fill: lc[i], weight: 600, opacity: op }); }
    }
  };
})());
