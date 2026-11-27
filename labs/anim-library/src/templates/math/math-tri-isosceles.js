/* 等腰三角形的性质：对折重合 → 等边对等角 → 三线合一 → 顶角 60° 时是等边三角形 */
JY.register((() => {
  const { S, T, vis, sub, ease, lerp, num, geo, seg, poly, dot, angleMark, rightAngle, tick, labelPt, pulse } = JY;
  const CX = 480, CY = 268, BW = 740, BH = 360;           // 三角形摆放区域：中心与宽高

  /* 腰长：参数三角形和顶角 60° 的三角形都要放得下（第 5 步要把顶角变到 60°，腰长不变） */
  const fitL = th => Math.min(BH / Math.cos(geo.rad(th / 2)), BW / (2 * Math.sin(geo.rad(th / 2))));
  /* 顶角为 th、腰长为 L 时的三角形（屏幕坐标，竖直居中） */
  function tri(th, L){
    const h = L * Math.cos(geo.rad(th / 2)), w = L * Math.sin(geo.rad(th / 2));
    const A = [CX, CY - h / 2], B = [CX - w, CY + h / 2], C = [CX + w, CY + h / 2];
    return { th, A, B, C, D: geo.mid(B, C), base: (180 - th) / 2 };
  }
  const build = P => { const L = Math.min(fitL(P.apex), fitL(60)); return { L, ...tri(P.apex, L) }; };
  /* 角越小，弧画得越大、度数写得越远 */
  const apexR = d => d < 30 ? [80, 98] : d < 50 ? [52, 72] : d < 90 ? [38, 58] : [30, 50];
  const baseR = d => d < 25 ? [42, 92] : d < 40 ? [36, 64] : d < 60 ? [32, 52] : [28, 46];

  return {
    id: "math-tri-isosceles", subject: "数学", module: "三角形", title: "等腰三角形的性质",
    desc: "给出等腰三角形的顶角，沿顶角平分线对折，得出等边对等角（算出底角）和三线合一，最后说明顶角为 60° 时是等边三角形。讲等腰三角形性质或求底角、顶角时用。",
    kps: ["等腰三角形的轴对称性", "等边对等角", "等腰三角形三线合一", "等腰三角形底角与顶角的关系", "等边三角形的判定与性质"],
    params: [ { key: "apex", label: "顶角 ∠A", min: 20, max: 140, step: 5, unit: "°" } ],
    presets: [
      { name: "顶角 40°", p: { apex: 40 } },
      { name: "顶角为直角", p: { apex: 90 } },
      { name: "顶角为钝角", p: { apex: 120 } },
      { name: "顶角 60°（等边三角形）", p: { apex: 60 } },
      { name: "顶角很小", p: { apex: 20 } } ],
    stepNames: ["等腰三角形", "对折重合", "等边对等角", "三线合一", "等边三角形"],
    dur: [1300, 2200, 1900, 1900, 2200],
    caption(P, s){
      const a = num(P.apex), b = num((180 - P.apex) / 2), eq = P.apex === 60;
      switch (s){
        case 0: return `△<i>ABC</i> 中，<i>AB</i> = <i>AC</i>，它是<b>等腰三角形</b>。顶角 ∠<i>A</i> = ${a}°，∠<i>B</i>、∠<i>C</i> 是底角。`;
        case 1: return `作顶角的平分线 <i>AD</i>，沿 <i>AD</i> 对折：<i>AB</i> 落在 <i>AC</i> 上，点 <i>B</i> 与点 <i>C</i> 重合，左右两半<b>完全重合</b>。`;
        case 2: return `∠<i>B</i> 与 ∠<i>C</i> 重合，所以<b>等边对等角</b>：∠<i>B</i> = ∠<i>C</i> = (180° − ${a}°) ÷ 2 = <b>${b}°</b>。`;
        case 3: return `<i>BD</i> 与 <i>CD</i> 重合，∠<i>ADB</i> = ∠<i>ADC</i> = 90°。顶角平分线、底边上的中线、底边上的高<b>三线合一</b>。`;
        default: return eq ? `顶角是 60°，底角 = (180° − 60°) ÷ 2 = 60°。三个角都是 60°，三边相等，它是<b>等边三角形</b>。`
          : `把顶角从 ${a}° 变成 60°：底角 = (180° − 60°) ÷ 2 = 60°，三个角相等，三边也相等，成为<b>等边三角形</b>。`;
      }
    },
    draw(g, P, s, k){
      const base = build(P), a4 = vis(s, k, 4), eq = P.apex === 60;
      const th = s >= 4 && !eq ? lerp(P.apex, 60, ease(sub(a4, 0, 0.7))) : P.apex;
      const { A, B, C, D } = tri(th, base.L), bAng = (180 - th) / 2;
      const shown = v => s >= 4 && a4 < 1 && !eq ? num(Math.round(v)) : num(v);   // 变形过程中度数取整
      T(g, 24, 38, "等腰三角形的性质", { size: 27, fill: "main", weight: 600, halo: false });

      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3);
      const fade3 = 1 - sub(a4, 0, 0.35);                     // 第 5 步：三线合一的标记淡出
      const [rA, lrA] = apexR(th), [rB, lrB] = baseR(bAng);

      // 第 1 步：三角形
      seg(g, B, C, { progress: ease(sub(a0, 0, 0.4)) });
      seg(g, A, B, { progress: ease(sub(a0, 0.25, 0.65)) });
      seg(g, A, C, { progress: ease(sub(a0, 0.25, 0.65)) });
      if (a0 > 0.6){ tick(g, A, B, 1, { opacity: sub(a0, 0.6, 1), color: "main" }); tick(g, A, C, 1, { opacity: sub(a0, 0.6, 1), color: "main" }); }

      // 第 2 步：顶角平分线 AD（在顶角度数处留出空隙），沿 AD 对折
      if (a1 > 0){
        const p = ease(sub(a1, 0, 0.3)), len = D[1] - A[1], gap0 = lrA - 13, gap1 = lrA + 11, end = len * p;
        const op = s >= 4 ? fade3 : 1;
        if (end > 0) seg(g, A, [A[0], A[1] + Math.min(end, gap0)], { color: "aux", width: 2.2, dash: true, opacity: op });
        if (end > gap1) seg(g, [A[0], A[1] + gap1], [A[0], A[1] + end], { color: "aux", width: 2.2, dash: true, opacity: op });
        dot(g, D, { r: 4, opacity: sub(a1, 0.2, 0.35) * op });
        labelPt(g, D, "`D`", { dir: [0, 1], dist: 22, opacity: sub(a1, 0.2, 0.35) * op });
        // 折过去的左半边：x 方向按 cos 收缩，模拟绕 AD 翻转
        let t = s === 1 ? ease(sub(a1, 0.35, 0.85)) : s === 2 ? 1 - ease(sub(a2, 0, 0.3)) : 0;
        if (t > 0 && (s === 1 || a2 < 0.3)){
          const Bf = [D[0] + (B[0] - D[0]) * Math.cos(Math.PI * t), B[1]];
          poly(g, [A, Bf, D], { stroke: "main", fill: "mainS", fillOpacity: 0.75, width: 2.6 });
          if (s === 1) pulse(g, C, sub(a1, 0.85, 1), "key", 10);
        }
      }

      // 顶角（画在折过来的半边之上，度数不被遮住）
      angleMark(g, B, A, C, { r: rA, labelR: lrA, color: "key", fill: "keyS", label: shown(th) + "°", progress: sub(a0, 0.6, 1) });

      // 第 3 步：两个底角
      if (a2 > 0){
        const pr = sub(a2, 0.3, 0.8);
        angleMark(g, C, B, A, { r: rB, labelR: lrB, color: "main", fill: "mainS", label: shown(bAng) + "°", progress: pr });
        angleMark(g, B, C, A, { r: rB, labelR: lrB, color: "main", fill: "mainS", label: shown(bAng) + "°", progress: pr });
        T(g, 480, 552, `∠\`B\` = ∠\`C\` = (180° − ${num(P.apex)}°) ÷ 2 = ${num((180 - P.apex) / 2)}°`, { size: 27, anchor: "middle", fill: "main", weight: 600, opacity: sub(a2, 0.6, 1) * (1 - a3) });
      }

      // 第 4 步：三线合一
      if (a3 > 0 && fade3 > 0){
        const op = fade3, rh = lrA + 24;
        rightAngle(g, A, D, C, { color: "ok", width: 2, opacity: sub(a3, 0, 0.3) * op });
        tick(g, B, D, 2, { color: "ok", opacity: sub(a3, 0.25, 0.55) * op });
        tick(g, D, C, 2, { color: "ok", opacity: sub(a3, 0.25, 0.55) * op });
        const pa = sub(a3, 0.5, 0.8);
        [[B, D], [D, C]].forEach(([X, Y]) => {
          const m = angleMark(g, X, A, Y, { r: rh, color: "ok", width: 2, progress: pa, opacity: op });
          if (pa >= 1){ const q0 = geo.add(A, geo.mul(m.mid, rh - 5)), q1 = geo.add(A, geo.mul(m.mid, rh + 5)); seg(g, q0, q1, { color: "ok", width: 2, opacity: op }); }
        });
        T(g, 480, 552, "`AD` 平分 ∠`BAC`，`AD` ⊥ `BC`，`BD` = `DC`", { size: 27, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a3, 0.75, 1) * fade3 });
      }

      // 第 5 步：顶角 60°，等边三角形
      if (a4 > 0){
        const ap = sub(a4, 0.7, 1);
        if (ap > 0) tick(g, B, C, 1, { color: "main", opacity: ap });
        if (s === 4 && ap > 0) [A, B, C].forEach(p => pulse(g, p, ap, "key", 9));
        T(g, 480, 552, "∠`A` = ∠`B` = ∠`C` = 60°，`AB` = `BC` = `CA`", { size: 27, anchor: "middle", fill: "key", weight: 600, opacity: ap });
      }

      labelPt(g, A, "`A`", { dir: [0, -1], dist: 20, opacity: sub(a0, 0.5, 1) });
      labelPt(g, B, "`B`", { dir: [-0.8, 0.6], dist: 22, opacity: sub(a0, 0.1, 0.5) });
      labelPt(g, C, "`C`", { dir: [0.8, 0.6], dist: 22, opacity: sub(a0, 0.1, 0.5) });
      [A, B, C].forEach(p => dot(g, p, { r: 4, opacity: a0 }));
    }
  };
})());
