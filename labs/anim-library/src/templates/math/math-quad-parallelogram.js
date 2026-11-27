/* 平行四边形的性质与判定 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, poly, dot, arc, arrow, angleMark, tick, parMark, labelPt, pulse, fitPoints, card } = JY;

  /* 估计文字宽度（汉字 1 个字号宽，其余约 0.56） */
  const tw = (s, size) => { let w = 0; for (const ch of String(s).replace(/`|_\{|\^\{|\}/g, "")) w += /[⺀-￯]/.test(ch) ? size : ch === " " ? size * 0.3 : size * 0.56; return w; };
  /* 在点 p 沿单位方向 n 外侧放文字，按文字框大小自动留出距离 */
  function place(g, p, n, text, o = {}){
    const size = o.size || 18, d = (o.gap == null ? 13 : o.gap) + Math.abs(n[0]) * tw(text, size) / 2 + Math.abs(n[1]) * size * 0.55;
    return T(g, p[0] + n[0] * d, p[1] + n[1] * d + size * 0.35, text, { size, anchor: "middle", fill: o.fill || "ink", opacity: o.opacity, weight: o.weight });
  }
  /* 线段 pq 的外法向（背离 c） */
  const outN = (p, q, c) => { const u = geo.unit(geo.sub(q, p)); let n = [-u[1], u[0]]; if (geo.dot(n, geo.sub(geo.mid(p, q), c)) < 0) n = [-n[0], -n[1]]; return n; };
  const arcR = d => d < 55 ? 36 : d < 80 ? 31 : 27;
  /* 长度写法：是一位小数就写“=”，否则写“≈” */
  const lenTxt = x => (Math.abs(x * 10 - Math.round(x * 10)) < 1e-6 ? "= " : "≈ ") + num(x, 1);

  function build(P){
    const r = geo.rad(P.ang);
    const m = { A: [0, 0], B: [P.a, 0], D: [P.b * Math.cos(r), P.b * Math.sin(r)] };
    m.C = geo.add(m.B, m.D);
    const f = fitPoints([m.A, m.B, m.C, m.D], [70, 110, 560, 460], { maxU: 70 });
    const A = f.P(m.A), B = f.P(m.B), C = f.P(m.C), D = f.P(m.D), O = geo.mid(A, C);
    const AC = Math.sqrt(P.a * P.a + P.b * P.b + 2 * P.a * P.b * Math.cos(r)), BD = Math.sqrt(P.a * P.a + P.b * P.b - 2 * P.a * P.b * Math.cos(r));
    return { A, B, C, D, O, AC, BD, angB: 180 - P.ang };
  }

  const PROPS = ["边：两组对边分别平行", "边：两组对边分别相等", "角：对角相等，邻角互补", "对角线：互相平分", "对称性：中心对称图形"];
  const JUDGE = ["两组对边分别平行（定义）", "两组对边分别相等", "一组对边平行且相等", "两组对角分别相等", "对角线互相平分"];

  return {
    id: "math-quad-parallelogram", subject: "数学", module: "四边形", title: "平行四边形的性质与判定",
    desc: "给出平行四边形两邻边长和夹角，依次演示对边相等、对角相等邻角互补、对角线互相平分、中心对称，最后小结判定方法。讲平行四边形性质、判定或需要一张标准平行四边形题图时用。",
    kps: ["平行四边形的定义", "平行四边形的性质", "平行四边形的判定", "中心对称图形"],
    params: [
      { key: "a", label: "AB 长", min: 4, max: 8, step: 0.5, unit: "cm" },
      { key: "b", label: "AD 长", min: 2.5, max: 6, step: 0.5, unit: "cm" },
      { key: "ang", label: "∠A（∠DAB）", min: 45, max: 135, step: 5, unit: "°" } ],
    presets: [
      { name: "一般的平行四边形", p: { a: 6, b: 4, ang: 60 } },
      { name: "∠A 是钝角", p: { a: 5, b: 3.5, ang: 120 } },
      { name: "细长的平行四边形", p: { a: 8, b: 2.5, ang: 45 } },
      { name: "邻边相等（菱形）", p: { a: 5, b: 5, ang: 65 } },
      { name: "∠A = 90°（矩形）", p: { a: 6, b: 3.5, ang: 90 } } ],
    stepNames: ["平行四边形", "对边相等", "对角相等", "对角线平分", "中心对称", "判定方法"],
    caption(P, s){
      const { AC, BD } = build(P), a = num(P.a), b = num(P.b), A = num(P.ang), B = num(180 - P.ang);
      switch (s){
        case 0: return `四边形 <i>ABCD</i> 中，<i>AB</i> ∥ <i>DC</i>，<i>AD</i> ∥ <i>BC</i>。两组对边分别平行的四边形叫做<b>平行四边形</b>。`;
        case 1: return `<i>AB</i> = <i>CD</i> = ${a} cm，<i>AD</i> = <i>BC</i> = ${b} cm：平行四边形的<b>对边相等</b>。`;
        case 2: return `∠<i>A</i> = ∠<i>C</i> = ${A}°，∠<i>B</i> = ∠<i>D</i> = ${B}°：平行四边形的<b>对角相等，邻角互补</b>。`;
        case 3: return `连接 <i>AC</i>、<i>BD</i> 交于点 <i>O</i>，<i>OA</i> = <i>OC</i> ${lenTxt(AC / 2)} cm，<i>OB</i> = <i>OD</i> ${lenTxt(BD / 2)} cm：<b>对角线互相平分</b>。`;
        case 4: return `绕点 <i>O</i> 旋转 180°，图形与原来重合：平行四边形是<b>中心对称图形</b>，对称中心是 <i>O</i>。`;
        default: return `反过来，满足右下任意一条的四边形就是平行四边形，这就是<b>平行四边形的判定</b>。`;
      }
    },
    draw(g, P, s, k){
      const { A, B, C, D, O, AC, BD, angB } = build(P), V = [A, B, C, D];
      T(g, 24, 38, "平行四边形的性质与判定", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);

      // 右侧：性质卡片（逐条出现）
      card(g, 600, 64, 336, 222, { opacity: sub(a0, 0.5, 1) });
      T(g, 620, 98, "平行四边形的性质", { size: 20, weight: 600, fill: "main", halo: false, opacity: sub(a0, 0.5, 1) });
      PROPS.forEach((t, i) => { const ai = vis(s, k, i); if (ai <= 0) return;
        T(g, 620, 134 + i * 31, t, { size: 18, fill: s === i ? "key" : "ink", halo: false, opacity: sub(ai, 0.55, 1) }); });
      if (a5 > 0){
        card(g, 600, 300, 336, 222, { opacity: sub(a5, 0, 0.4) });
        T(g, 620, 334, "平行四边形的判定", { size: 20, weight: 600, fill: "ok", halo: false, opacity: sub(a5, 0, 0.4) });
        JUDGE.forEach((t, i) => T(g, 620, 370 + i * 31, t, { size: 18, halo: false, opacity: sub(a5, 0.2 + i * 0.15, 0.4 + i * 0.15) }));
      }

      // 第 1 步：四条边依次画出，标平行
      const sides = [[A, B], [B, C], [C, D], [D, A]];
      sides.forEach(([p, q], i) => seg(g, p, q, { progress: ease(sub(a0, i * 0.15, i * 0.15 + 0.25)) }));
      const pm = sub(a0, 0.65, 1);
      if (pm > 0){
        parMark(g, A, B, 1, { opacity: pm, color: "main" }); parMark(g, D, C, 1, { opacity: pm, color: "main" });
        parMark(g, A, D, 2, { opacity: pm, color: "main" }); parMark(g, B, C, 2, { opacity: pm, color: "main" });
      }
      ["A", "B", "C", "D"].forEach((n, i) => labelPt(g, V[i], "`" + n + "`", { away: O, dist: 20, opacity: sub(a0, 0.1 + i * 0.15, 0.3 + i * 0.15) }));

      // 第 2 步：对边相等
      if (a1 > 0){
        // 两组对边依次描红，量出长度；下一步开始描红淡去，长度留着
        const hl = 1 - sub(a2, 0, 0.4);
        if (hl > 0){
          seg(g, A, B, { color: "key", width: 4, progress: ease(sub(a1, 0, 0.35)), opacity: hl }); seg(g, D, C, { color: "key", width: 4, progress: ease(sub(a1, 0, 0.35)), opacity: hl });
          seg(g, A, D, { color: "main", width: 4, progress: ease(sub(a1, 0.3, 0.65)), opacity: hl }); seg(g, B, C, { color: "main", width: 4, progress: ease(sub(a1, 0.3, 0.65)), opacity: hl });
        }
        const lo = sub(a1, 0.4, 1);
        place(g, geo.mid(A, B), outN(A, B, O), num(P.a) + " cm", { opacity: lo });
        place(g, geo.mid(D, C), outN(D, C, O), num(P.a) + " cm", { opacity: lo });
        place(g, geo.mid(A, D), outN(A, D, O), num(P.b) + " cm", { opacity: lo });
        place(g, geo.mid(B, C), outN(B, C, O), num(P.b) + " cm", { opacity: lo });
      }

      // 第 4 步：对角线
      if (a3 > 0){
        const p1 = ease(sub(a3, 0, 0.4)), p2 = ease(sub(a3, 0.3, 0.7)), to = sub(a3, 0.7, 1);
        seg(g, A, C, { color: "ok", width: 2.6, progress: p1 });
        seg(g, B, D, { color: "alt", width: 2.6, progress: p2 });
        tick(g, A, O, 1, { opacity: to, color: "ok" }); tick(g, O, C, 1, { opacity: to, color: "ok" });
        tick(g, B, O, 2, { opacity: to, color: "alt" }); tick(g, O, D, 2, { opacity: to, color: "alt" });
        dot(g, O, { r: 4, opacity: sub(a3, 0.6, 0.8) });
        labelPt(g, O, "`O`", { dir: geo.sub(geo.mid(A, B), O), dist: 22, opacity: sub(a3, 0.6, 0.9) });
      }

      // 第 3 步：对角
      if (a2 > 0){
        angleMark(g, B, A, D, { r: arcR(P.ang), color: "key", fill: "keyS", label: num(P.ang) + "°", progress: sub(a2, 0, 0.45) });
        angleMark(g, D, C, B, { r: arcR(P.ang), color: "key", fill: "keyS", label: num(P.ang) + "°", progress: sub(a2, 0.15, 0.6) });
        angleMark(g, C, B, A, { r: arcR(angB), color: "main", fill: "mainS", double: true, label: num(angB) + "°", progress: sub(a2, 0.45, 0.9) });
        angleMark(g, A, D, C, { r: arcR(angB), color: "main", fill: "mainS", double: true, label: num(angB) + "°", progress: sub(a2, 0.55, 1) });
      }

      // 第 5 步：绕 O 旋转 180°
      if (a4 > 0){
        const t = ease(sub(a4, 0.1, 0.9)), th = -Math.PI * t;
        const Q = V.map(p => geo.rot(p, O, th));
        poly(g, Q, { stroke: "key", width: 3, dash: "10 6", fill: "keyS", fillOpacity: 0.35, opacity: 1 - 0.75 * sub(a5, 0, 0.5) });
        const a1d = -180 * t;
        if (t > 0.02){
          arc(g, O, 30, 0, a1d, { color: "key", width: 2.4 });
          const e = [O[0] + 30 * Math.cos(geo.rad(a1d)), O[1] + 30 * Math.sin(geo.rad(a1d))], e0 = [O[0] + 30 * Math.cos(geo.rad(a1d + 12)), O[1] + 30 * Math.sin(geo.rad(a1d + 12))];
          arrow(g, e0[0], e0[1], e[0], e[1], "key", 2.4, { head: 10 });
        }
        if (s === 4) pulse(g, O, sub(a4, 0.85, 1), "key", 8);
      }

      // 下方的式子（同一位置后一步的淡出）
      const fx = 315, fy = 548, fs = 25;
      const F = [
        "`AB` ∥ `DC`，`AD` ∥ `BC`",
        `\`AB\` = \`CD\` = ${num(P.a)} cm，\`AD\` = \`BC\` = ${num(P.b)} cm`,
        `∠\`A\` = ∠\`C\` = ${num(P.ang)}°，∠\`A\` + ∠\`B\` = 180°`,
        `\`OA\` = \`OC\` ${lenTxt(AC / 2)}，\`OB\` = \`OD\` ${lenTxt(BD / 2)}`,
        "绕点 `O` 旋转 180° 后与自身重合" ];
      F.forEach((t, i) => { const ai = vis(s, k, i), an = i < 4 ? vis(s, k, i + 1) : 0, op = sub(ai, 0.5, 1) * (1 - sub(an, 0, 0.3));
        if (op > 0) T(g, fx, fy, t, { size: fs, anchor: "middle", fill: i === 4 ? "key" : "ink", weight: 600, opacity: op }); });

      V.forEach(p => dot(g, p, { r: 4, opacity: a0 }));
    }
  };
})());
