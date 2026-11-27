/* 正多边形与圆：等分圆周 → 正 n 边形 → 中心角、半径、边心距 → 边数越多越接近圆 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, poly, dot, circle, angleMark, rightAngle, labelPt, labelSeg, pulse, card } = JY;

  const CN = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];
  const cn = n => n <= 12 ? CN[n] : n < 20 ? "十" + CN[n - 10] : n % 10 === 0 ? CN[n / 10] + "十" : CN[Math.floor(n / 10)] + "十" + CN[n % 10];
  const pname = m => m === 3 ? "正三角形" : m === 4 ? "正方形" : `正${cn(m)}边形`;
  const eqv = v => Math.abs(v * 100 - Math.round(v * 100)) < 1e-7 ? "= " + num(v) : "≈ " + num(v);   // 能写准就写“=”，否则“≈”
  const OX = 300, OY = 318, RP = 205;

  function build(P){
    const n = P.n, R = P.R, half = 180 / n;
    const vAng = i => 90 + half - i * 360 / n;           // 屏幕角：第 0 个顶点在左下，逆时针（屏幕上看）编号
    const V = [...Array(n)].map((_, i) => { const a = geo.rad(vAng(i)); return [OX + RP * Math.cos(a), OY + RP * Math.sin(a)]; });
    const O = [OX, OY], A = V[0], B = V[1], C = V[2 % n], M = geo.mid(A, B);
    const ring = m => [...Array(m)].map((_, i) => { const a = geo.rad(90 + 180 / m - i * 360 / m); return [OX + RP * Math.cos(a), OY + RP * Math.sin(a)]; });
    const per = m => 2 * m * R * Math.sin(Math.PI / m);
    return { n, R, half, V, O, A, B, C, M, ring, per, cen: 360 / n, r: R * Math.cos(Math.PI / n), a: 2 * R * Math.sin(Math.PI / n), rp: RP * Math.cos(Math.PI / n) };
  }

  return {
    id: "math-circle-regular-polygon", subject: "数学", module: "圆", title: "正多边形与圆",
    desc: "给出边数 n 和外接圆半径 R，等分圆周作出正 n 边形，标出中心角 360°/n，用半径、边心距、半边长组成的直角三角形算边长和边心距，最后看边数增多时周长趋近 2πR。讲正多边形和圆或求正多边形的边长、边心距、面积时用。",
    kps: ["正多边形和圆", "正多边形的中心、半径、中心角、边心距", "等分圆周作正多边形", "正多边形的有关计算", "割圆术：边数越多越接近圆"],
    params: [
      { key: "n", label: "边数 n", min: 3, max: 12, step: 1 },
      { key: "R", label: "半径 R", min: 1, max: 10, step: 0.5 } ],
    presets: [
      { name: "正六边形", p: { n: 6, R: 4 } },
      { name: "正三角形", p: { n: 3, R: 2 } },
      { name: "正方形", p: { n: 4, R: 3 } },
      { name: "正八边形", p: { n: 8, R: 5 } },
      { name: "正十二边形", p: { n: 12, R: 10 } } ],
    stepNames: ["画圆", "等分圆周", "连成正多边形", "中心角", "直角三角形", "越来越接近圆"],
    caption(P, s){
      const b = build(P), n = P.n, R = num(P.R), nm = pname(n);
      switch (s){
        case 0: return `画⊙<i>O</i>，半径 <i>R</i> = ${R}。正多边形的顶点都在一个圆上，这个圆叫它的<b>外接圆</b>。`;
        case 1: return `把圆周分成 ${n} 等份，每份弧所对的圆心角都是 360° ÷ ${n} = ${num(b.cen)}°。`;
        case 2: return `依次连接各分点，得到<b>${nm}</b>：等弧所对的弦相等，所以各边相等，各角也相等。`;
        case 3: return `<i>O</i> 是正多边形的<b>中心</b>，<i>R</i> 是<b>半径</b>。每条边所对的圆心角叫<b>中心角</b>，等于 360° ÷ ${n} = ${num(b.cen)}°。`;
        case 4: return `作 <i>OM</i> ⊥ <i>AB</i> 于 <i>M</i>，<i>OM</i> 叫<b>边心距</b>。Rt△<i>OAM</i> 中 <i>OA</i> = <i>R</i>，<i>AM</i> = ½<i>a</i>，∠<i>AOM</i> = ${num(b.half)}°。`;
        default: return `边数越多，正多边形越接近圆：周长 ${num(b.per(n))} → ${num(b.per(2 * n))} → ${num(b.per(4 * n))}，逼近圆周长 2π<i>R</i> ≈ ${num(2 * Math.PI * P.R)}。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { n, V, O, A, B, C, M } = b, nm = pname(n);
      T(g, 24, 38, "正多边形与圆", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);

      // 右侧板书
      const cx = 640, row = i => 121 + i * 31;
      card(g, cx, 86, 296, 400, { opacity: a0 });
      const line = (i, txt, op, o = {}) => { if (op > 0.01) T(g, cx + 16, row(i), txt, { size: 19, halo: false, opacity: op, ...o }); };

      // 第 6 步：边数加倍的正多边形（放在下层）
      if (a5 > 0){
        const r2 = b.ring(2 * n), r4 = b.ring(4 * n);
        const t2 = sub(a5, 0, 0.4), t4 = sub(a5, 0.35, 0.75);
        if (t2 > 0) poly(g, r2, { stroke: "ok", width: 1.8, opacity: 0.9 * t2 });
        if (t4 > 0) poly(g, r4, { stroke: "alt", width: 1.6, opacity: 0.9 * t4 });
      }

      // 第 1 步：圆
      circle(g, O, RP, { progress: ease(sub(a0, 0, 0.7)), start: -90, stroke: "ink", width: 2.2 });
      line(0, `⊙\`O\` 的半径 \`R\` = ${num(P.R)}`, sub(a0, 0.5, 1));

      // 第 2 步：等分圆周（虚线半径 + 分点）
      if (a1 > 0){
        const fade = 1 - 0.75 * a2;
        V.forEach((p, i) => { const t = sub(a1, i / n * 0.7, i / n * 0.7 + 0.3); seg(g, O, p, { color: "aux", width: 1.8, dash: "6 6", progress: ease(t), opacity: fade }); });
        line(1, `把圆周 ${n} 等分`, sub(a1, 0.6, 1));
      }
      // 第 3 步：顺次连接
      if (a2 > 0){
        const t = ease(a2), tot = n * t;
        for (let i = 0; i < n; i++){ const f = Math.max(0, Math.min(1, tot - i)); if (f > 0) seg(g, V[i], V[(i + 1) % n], { color: "main", width: 3.2, progress: f }); }
        line(2, `顺次连接得${nm}`, sub(a2, 0.6, 1), { fill: "main" });
      }
      // 第 4 步：中心角 ∠BOC
      if (a3 > 0){
        const pr = sub(a3, 0, 0.6);
        seg(g, O, B, { color: "key", width: 2.6, progress: ease(pr) }); seg(g, O, C, { color: "key", width: 2.6, progress: ease(pr) });
        angleMark(g, B, O, C, { r: 30, color: "key", fill: "keyS", label: num(b.cen) + "°", labelR: n >= 9 ? 84 : n >= 6 ? 62 : 52, labelSize: 17, progress: sub(a3, 0.4, 1) });
        line(3, `中心角 = 360° ÷ ${n} = ${num(b.cen)}°`, sub(a3, 0.6, 1), { fill: "key", weight: 600 });
      }
      // 第 5 步：Rt△OAM
      if (a4 > 0){
        const t1 = sub(a4, 0, 0.35), t2 = sub(a4, 0.3, 0.7), t3 = sub(a4, 0.6, 1);
        poly(g, [O, A, M], { stroke: "none", fill: "okS", opacity: t2 * 0.9 });
        seg(g, O, A, { color: "key", width: 3, progress: ease(t1) });
        seg(g, O, M, { color: "ok", width: 3, progress: ease(t2) });
        seg(g, A, M, { color: "alt", width: 3.6, progress: ease(t2) });
        if (t2 > 0.5) rightAngle(g, O, M, A, { opacity: sub(t2, 0.5, 1) });
        angleMark(g, A, O, M, { r: n >= 9 ? 46 : 26, color: "ok", progress: t3 });
        labelSeg(g, O, A, "`R`", { side: -1, dist: 15, size: 20, fill: "key", weight: 600, opacity: t1 });
        labelSeg(g, O, M, "`r`", { t: 0.5, side: 1, dist: 14, size: 20, fill: "ok", weight: 600, opacity: t2 });
        if (t2 > 0) { dot(g, M, { r: 3.5, opacity: t2 }); labelPt(g, M, "`M`", { dir: [0.75, -0.66], dist: 19, opacity: t2 }); }
        line(4, `Rt△\`OAM\` 中，∠\`AOM\` = ${num(b.half)}°`, sub(a4, 0.3, 0.7));
        line(5, `边心距 \`r\` = \`R\` cos ${num(b.half)}° ${eqv(b.r)}`, sub(a4, 0.5, 0.85), { fill: "ok", weight: 600 });
        line(6, `边长 \`a\` = 2\`R\` sin ${num(b.half)}° ${eqv(b.a)}`, sub(a4, 0.65, 1), { fill: "alt", weight: 600 });
      }
      // 第 6 步：周长表
      if (a5 > 0){
        const rows = [[n, "main"], [2 * n, "ok"], [4 * n, "alt"]];
        line(7, "周长：", sub(a5, 0, 0.2));
        rows.forEach(([m, c], i) => line(8 + i, `${pname(m)} ${eqv(b.per(m))}`, sub(a5, 0.1 + i * 0.25, 0.3 + i * 0.25), { fill: c }));
        line(11, `圆 2π\`R\` ≈ ${num(2 * Math.PI * P.R)}`, sub(a5, 0.75, 1), { fill: "ink", weight: 600 });
      }

      // 点和名字
      if (a1 > 0) V.forEach((p, i) => dot(g, p, { r: 4, opacity: sub(a1, i / n * 0.7 + 0.15, i / n * 0.7 + 0.3) }));
      if (a3 > 0){
        labelPt(g, A, "`A`", { away: O, dist: 19, opacity: sub(a3, 0.5, 1) });
        labelPt(g, B, "`B`", { away: O, dist: 19, opacity: sub(a3, 0.5, 1) });
        if (n > 2) labelPt(g, C, "`C`", { away: O, dist: 19, opacity: sub(a3, 0.5, 1) });
      }
      dot(g, O, { r: 4.5, opacity: sub(a0, 0, 0.3) });
      // O 的名字写在靠近左上方的两条半径正中间
      let best = 0, bd = 1e9; for (let i = 0; i < n; i++){ const d = ((90 - i * 360 / n - 210) % 360 + 540) % 360 - 180; if (Math.abs(d) < bd){ bd = Math.abs(d); best = 90 - i * 360 / n; } }
      labelPt(g, O, "`O`", { dir: [Math.cos(geo.rad(best)), Math.sin(geo.rad(best))], dist: 20, opacity: sub(a0, 0, 0.3) });
      if (s === 3) pulse(g, O, sub(a3, 0, 0.6), "key", 8);
    }
  };
})());
