/* 三角形的内角和与外角 —— 几何类模板的参考写法 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, poly, dot, angleMark, labelPt, pulse, fitPoints } = JY;

  /* 由两个角算出三角形，并摆进舞台。所有模板都应该像这样：先算（build），再画（draw），讲解文字和画面用同一份计算结果 */
  function build(P){
    const angA = 180 - P.angB - P.angC, r = geo.rad;
    const c = Math.sin(r(P.angC)) / Math.sin(r(angA));                   // AB 的长（取 BC = 1）
    const m = { B: [0, 0], C: [1, 0], A: [c * Math.cos(r(P.angB)), c * Math.sin(r(P.angB))] };
    const f = fitPoints([m.A, m.B, m.C], [210, 150, 750, 440], { maxU: 520 });
    const A = f.P(m.A), B = f.P(m.B), C = f.P(m.C);
    return { angA, A, B, C, G: geo.centroid([A, B, C]),
      D: [Math.max(70, A[0] - 210), A[1]], E: [Math.min(890, A[0] + 210), A[1]], F: [Math.min(900, C[0] + 140), C[1]] };
  }
  const arcR = d => d < 35 ? 50 : d < 60 ? 38 : 30;                      // 角越小，弧画得越远，度数才写得下

  return {
    id: "math-tri-angle-sum", subject: "数学", module: "三角形", title: "三角形的内角和与外角",
    desc: "给出三角形的两个内角，过顶点作平行线，把三个角拼成平角，说明内角和是 180°，并得到外角等于不相邻两内角之和。",
    kps: ["三角形内角和定理", "三角形的外角性质", "平行线的性质（内错角相等）"],
    params: [
      { key: "angB", label: "∠B", min: 20, max: 130, step: 5, unit: "°" },
      { key: "angC", label: "∠C", min: 20, max: 130, step: 5, unit: "°" } ],
    presets: [
      { name: "锐角三角形", p: { angB: 60, angC: 50 } },
      { name: "直角三角形", p: { angB: 90, angC: 35 } },
      { name: "钝角三角形", p: { angB: 115, angC: 35 } },
      { name: "等边三角形", p: { angB: 60, angC: 60 } },
      { name: "填错的例子（两角之和太大）", p: { angB: 100, angC: 90 }, bad: true } ],
    validate(P){ return P.angB + P.angC > 155 ? `∠B + ∠C = ${num(P.angB + P.angC)}°，剩给 ∠A 的不到 25°，三角形太扁或根本围不成。请让两角之和不超过 155°。` : null; },
    stepNames: ["画三角形", "三个内角", "作平行线", "内错角相等", "拼成平角", "外角"],
    caption(P, s){
      const a = num(180 - P.angB - P.angC), b = num(P.angB), c = num(P.angC);
      switch (s){
        case 0: return `画一个三角形 <i>ABC</i>。`;
        case 1: return `它的三个内角分别是 ∠<i>A</i> = ${a}°，∠<i>B</i> = ${b}°，∠<i>C</i> = ${c}°。它们加起来是多少？`;
        case 2: return `过顶点 <i>A</i> 作直线 <i>DE</i>，使 <i>DE</i> ∥ <i>BC</i>。`;
        case 3: return `两直线平行，<b>内错角相等</b>：∠<i>DAB</i> = ∠<i>B</i> = ${b}°，∠<i>EAC</i> = ∠<i>C</i> = ${c}°。`;
        case 4: return `三个角在点 <i>A</i> 处拼成了一个平角，所以 <b>∠<i>A</i> + ∠<i>B</i> + ∠<i>C</i> = 180°</b>。`;
        default: return `延长 <i>BC</i> 到 <i>F</i>。∠<i>ACF</i> 与 ∠<i>ACB</i> 互补，所以<b>外角 ∠<i>ACF</i> = ∠<i>A</i> + ∠<i>B</i> = ${num(180 - P.angC)}°</b>。`;
      }
    },
    draw(g, P, s, k){
      const { angA, A, B, C, G, D, E, F } = build(P);
      T(g, 24, 38, "三角形的内角和", { size: 27, fill: "main", weight: 600, halo: false });

      // 第 1 步：三角形三条边依次画出
      const a0 = vis(s, k, 0);
      seg(g, B, C, { progress: ease(sub(a0, 0, 0.4)) });
      seg(g, C, A, { progress: ease(sub(a0, 0.3, 0.7)) });
      seg(g, A, B, { progress: ease(sub(a0, 0.6, 1)) });
      labelPt(g, A, "`A`", { dir: [0, -1], dist: 20, opacity: sub(a0, 0.5, 1) });
      labelPt(g, B, "`B`", { dir: [-0.5, 1], dist: 20, opacity: sub(a0, 0.1, 0.5) });
      labelPt(g, C, "`C`", { dir: [0.15, 1], dist: 22, opacity: sub(a0, 0.1, 0.5) });

      // 第 3 步：过 A 的平行线（辅助线：灰色虚线）
      const a2 = vis(s, k, 2);
      if (a2 > 0){
        seg(g, A, D, { color: "aux", width: 2.2, dash: true, progress: ease(a2) });
        seg(g, A, E, { color: "aux", width: 2.2, dash: true, progress: ease(a2) });
        labelPt(g, D, "`D`", { dir: [0, -1], fill: "aux", opacity: sub(a2, 0.6, 1) });
        labelPt(g, E, "`E`", { dir: [0, -1], fill: "aux", opacity: sub(a2, 0.6, 1) });
      }

      // 第 2 步：三个内角。∠B 蓝、∠A 红、∠C 绿，后面搬到 A 处时颜色不变，学生靠颜色认角
      const a1 = vis(s, k, 1);
      if (a1 > 0){
        angleMark(g, C, B, A, { r: arcR(P.angB), color: "main", fill: "mainS", label: num(P.angB) + "°", progress: sub(a1, 0, 0.5) });
        angleMark(g, B, C, A, { r: arcR(P.angC), color: "ok", fill: "okS", label: num(P.angC) + "°", progress: sub(a1, 0.25, 0.75) });
        angleMark(g, B, A, C, { r: arcR(angA), color: "key", fill: "keyS", label: num(angA) + "°", progress: sub(a1, 0.5, 1) });
      }

      // 第 4 步：把 ∠B、∠C 搬到 A 处（绕所在边的中点转 180°）
      const a3 = vis(s, k, 3);
      if (a3 > 0){
        const move = (V, other, col, deg, t) => {       // 顶点 V 处的角，沿边 VA 搬到 A
          const M = geo.mid(V, A), ang = Math.PI * ease(t), q = p => geo.rot(p, M, ang);
          angleMark(g, q(other), q(V), q(A), { r: arcR(deg), color: col, fill: col + "S", label: t >= 1 ? num(deg) + "°" : null, opacity: t < 1 ? 0.85 : 1 });
        };
        move(B, C, "main", P.angB, sub(a3, 0, 0.6));
        move(C, B, "ok", P.angC, sub(a3, 0.4, 1));
      }

      // 第 5 步：平角
      const a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      if (a4 > 0){
        if (s === 4) pulse(g, A, a4, "key", 10);
        T(g, 480, 552, "∠`A` + ∠`B` + ∠`C` = 180°", { size: 28, anchor: "middle", fill: "key", weight: 600, opacity: a4 * (1 - a5) });
      }

      // 第 6 步：外角
      if (a5 > 0){
        seg(g, C, F, { progress: ease(sub(a5, 0, 0.5)) });
        labelPt(g, F, "`F`", { dir: [0, 1], dist: 20, opacity: sub(a5, 0.3, 0.6) });
        angleMark(g, F, C, A, { r: 24, color: "alt", fill: "altS", label: num(180 - P.angC) + "°", labelR: 46, progress: sub(a5, 0.4, 0.9) });
        T(g, 480, 552, `∠\`ACF\` = ∠\`A\` + ∠\`B\` = ${num(angA)}° + ${num(P.angB)}° = ${num(180 - P.angC)}°`, { size: 26, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a5, 0.6, 1) });
      }

      // 顶点最后画，压在线上面
      [A, B, C].forEach(p => dot(g, p, { r: 4, opacity: a0 }));
    }
  };
})());
