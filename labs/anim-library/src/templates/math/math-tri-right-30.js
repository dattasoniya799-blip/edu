/* 含 30° 角的直角三角形：翻折成等边三角形 → 30° 角所对直角边是斜边一半 → 1 : √3 : 2 → 斜边中线（补成矩形） */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, poly, dot, angleMark, rightAngle, tick, labelPt, labelSeg, pulse, card } = JY;
  const H = 400, CX0 = 200, CY0 = 300;                    // BB′ 画成 400 像素；C 的位置
  const R3 = Math.sqrt(3);

  function build(P){
    const c = P.c, u = H / c, C = [CX0, CY0], B = [CX0, CY0 - c / 2 * u], B2 = [CX0, CY0 + c / 2 * u], A = [CX0 + c / 2 * R3 * u, CY0];
    const E = [A[0], B[1]], M = geo.mid(A, B);
    return { c, half: c / 2, A, B, C, B2, E, M };
  }
  /* (c/2)·√3 的写法：4√3、2.5√3、√3 */
  const r3 = h => (h === 1 ? "" : num(h)) + "√3";

  return {
    id: "math-tri-right-30", subject: "数学", module: "三角形", title: "含 30° 角的直角三角形",
    desc: "给出斜边长，把含 30° 角的直角三角形沿长直角边翻折拼成等边三角形，得出 30° 角所对的直角边等于斜边的一半、三边之比 1 : √3 : 2，再补成矩形说明斜边上的中线等于斜边的一半。",
    kps: ["含 30° 角的直角三角形的性质", "直角三角形三边之比 1 : √3 : 2", "直角三角形斜边上的中线等于斜边的一半", "等边三角形的判定", "勾股定理"],
    params: [ { key: "c", label: "斜边 AB 的长", min: 2, max: 20, step: 1 } ],
    presets: [
      { name: "斜边 8", p: { c: 8 } },
      { name: "斜边 2（三边 1、√3、2）", p: { c: 2 } },
      { name: "斜边 5（直角边是小数）", p: { c: 5 } },
      { name: "斜边 12", p: { c: 12 } },
      { name: "斜边 20", p: { c: 20 } } ],
    stepNames: ["直角三角形", "翻折成等边△", "斜边的一半", "三边之比", "斜边上的中线"],
    dur: [1500, 2400, 1700, 1700, 2200],
    caption(P, s){
      const { c, half } = build(P), h = num(half);
      switch (s){
        case 0: return `Rt△<i>ABC</i> 中，∠<i>C</i> = 90°，∠<i>A</i> = 30°，斜边 <i>AB</i> = ${num(c)}。<i>BC</i> 是 30° 角所对的直角边。`;
        case 1: return `沿长直角边 <i>AC</i> 翻折，点 <i>B</i> 落到 <i>B</i>′。∠<i>B</i> = ∠<i>B</i>′ = ∠<i>BAB</i>′ = 60°，<b>△<i>ABB</i>′ 是等边三角形</b>。`;
        case 2: return `<i>BC</i> = ½<i>BB</i>′ = ½<i>AB</i> = ${h}。<b>30° 角所对的直角边等于斜边的一半</b>。`;
        case 3: return `由勾股定理，<i>AC</i> = √(<i>AB</i>² − <i>BC</i>²) = ${r3(half)}。三边之比 <b><i>BC</i> : <i>AC</i> : <i>AB</i> = 1 : √3 : 2</b>。`;
        default: return `补成矩形 <i>ACBE</i>，对角线相等且互相平分，<i>CM</i> = ½<i>AB</i> = ${h}：<b>斜边上的中线等于斜边的一半</b>。`;
      }
    },
    draw(g, P, s, k){
      const { c, half, A, B, C, B2, E, M } = build(P), h = num(half);
      T(g, 24, 38, "含 30° 角的直角三角形", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);

      // 右侧板书
      const cg = card(g, 604, 78, 334, 402, { opacity: sub(a0, 0.3, 0.8) });
      const lines = [
        [0, "Rt△`ABC` 中，∠`C` = 90°", "ink", a0],
        [0, `∠\`A\` = 30°，\`AB\` = ${num(c)}`, "ink", a0],
        [1, "△`ABB`′ 是等边三角形", "ok", sub(a1, 0.75, 1)],
        [2, `\`BC\` = ½\`AB\` = ${h}`, "key", sub(a2, 0.5, 1)],
        [3, `\`AC\` = √(\`AB\`^{2} − \`BC\`^{2}) = ${r3(half)}`, "ink", sub(a3, 0.3, 0.7)],
        [3, "`BC` : `AC` : `AB` = 1 : √3 : 2", "key", sub(a3, 0.6, 1)],
        [4, `\`CM\` = ½\`AB\` = ${h}`, "alt", sub(a4, 0.7, 1)] ];
      lines.forEach(([st, txt, col, op], i) => { if (op > 0) T(cg, 626, 124 + i * 50, txt, { size: 22, fill: col, weight: st > 0 ? 600 : 400, opacity: op, halo: false }); });

      // 第 5 步：补成矩形（画在最底层）
      if (a4 > 0){
        const p1 = ease(sub(a4, 0, 0.35)), p2 = ease(sub(a4, 0.3, 0.6));
        seg(g, B, E, { color: "aux", width: 2.2, dash: true, progress: p1 });
        seg(g, A, E, { color: "aux", width: 2.2, dash: true, progress: p1 });
        seg(g, C, E, { color: "aux", width: 2.2, dash: true, progress: p2 });
        labelPt(g, E, "`E`", { dir: [1, -1], dist: 20, fill: "aux", opacity: sub(a4, 0.2, 0.4) });
      }

      // 第 2 步：翻折
      if (a1 > 0){
        const t = s === 1 ? ease(sub(a1, 0, 0.5)) : 1, fl = s === 1 ? 1 - sub(a1, 0.5, 0.7) : 0;
        const show = sub(a1, 0.45, 0.65);
        seg(g, A, B2, { color: "aux", width: 2.2, dash: true, opacity: show });
        seg(g, C, B2, { color: "aux", width: 2.2, dash: true, opacity: show });
        if (fl > 0){
          const Bf = [B[0], C[1] + (B[1] - C[1]) * Math.cos(Math.PI * t)];
          poly(g, [A, C, Bf], { stroke: "main", fill: "mainS", fillOpacity: 0.7, opacity: fl });
        }
        const pa = sub(a1, 0.6, 0.9);
        angleMark(g, C, A, B2, { r: 50, labelR: 70, color: "key", fill: "keyS", label: "30°", progress: pa });
        angleMark(g, A, B2, C, { r: 30, labelR: 48, color: "main", fill: "mainS", label: "60°", progress: pa });
        tick(g, geo.lerp(A, B, 0.3), B, 1, { color: "ok", opacity: sub(a1, 0.8, 1) });     // 等长标记放在离 A 0.65 处，让出中点 M
        tick(g, geo.lerp(A, B2, 0.3), B2, 1, { color: "ok", opacity: sub(a1, 0.8, 1) });
        dot(g, B2, { r: 4, opacity: show });
        labelPt(g, B2, "`B`′", { dir: [0, 1], dist: 20, opacity: show });
        if (s === 1) pulse(g, B2, sub(a1, 0.45, 0.75), "key", 9);
      }

      // 第 1 步：三角形
      seg(g, C, A, { progress: ease(sub(a0, 0, 0.35)) });
      seg(g, C, B, { progress: ease(sub(a0, 0.2, 0.5)) });
      seg(g, B, A, { progress: ease(sub(a0, 0.4, 0.75)) });
      if (a0 > 0.5) rightAngle(g, A, C, B, { opacity: sub(a0, 0.5, 0.8) });
      angleMark(g, C, A, B, { r: 50, labelR: 70, color: "key", fill: "keyS", label: "30°", progress: sub(a0, 0.6, 1) });
      angleMark(g, C, B, A, { r: 30, labelR: 48, color: "main", fill: "mainS", label: "60°", progress: sub(a0, 0.6, 1) });
      labelSeg(g, B, A, num(c), { t: 0.2, side: 1, dist: 16, size: 20, fill: "main", weight: 600, opacity: sub(a0, 0.7, 1) });

      // 第 3 步：BC = CB′ = 斜边一半
      if (a2 > 0){
        seg(g, C, B, { color: "key", width: 4, progress: ease(sub(a2, 0, 0.4)) });
        tick(g, B, C, 2, { color: "key", opacity: sub(a2, 0.3, 0.6) });
        tick(g, C, B2, 2, { color: "key", opacity: sub(a2, 0.3, 0.6) });
        labelSeg(g, B, C, h, { t: 0.3, side: -1, dist: 22, size: 20, fill: "key", weight: 600, opacity: sub(a2, 0.4, 0.7) });
        labelSeg(g, C, B2, h, { t: 0.7, side: -1, dist: 22, size: 20, fill: "aux", weight: 600, opacity: sub(a2, 0.4, 0.7) });
      }

      // 第 4 步：AC
      if (a3 > 0){
        seg(g, C, A, { color: "main", width: 4, progress: ease(sub(a3, 0, 0.4)) });
        labelSeg(g, C, A, r3(half), { t: 0.42, side: -1, dist: 18, size: 20, fill: "main", weight: 600, opacity: sub(a3, 0.3, 0.6) });
      }

      // 第 5 步：斜边中线 CM
      if (a4 > 0){
        const p3 = ease(sub(a4, 0.55, 0.85));
        seg(g, C, M, { color: "alt", width: 4, progress: p3 });
        dot(g, M, { r: 4.5, color: "alt", opacity: sub(a4, 0.5, 0.6) });
        labelPt(g, M, "`M`", { dir: [0, -1], dist: 20, fill: "alt", opacity: sub(a4, 0.5, 0.7) });
        labelSeg(g, C, M, h, { t: 0.6, side: -1, dist: 16, size: 20, fill: "alt", weight: 600, opacity: sub(a4, 0.8, 1) });
        if (s === 4) pulse(g, M, sub(a4, 0.5, 0.8), "alt", 9);
      }

      labelPt(g, A, "`A`", { dir: [1, 0.25], dist: 20, opacity: sub(a0, 0.2, 0.5) });
      labelPt(g, B, "`B`", { dir: [-0.7, -0.7], dist: 20, opacity: sub(a0, 0.3, 0.6) });
      labelPt(g, C, "`C`", { dir: [-1, 0.5], dist: 20, opacity: sub(a0, 0.1, 0.4) });
      [A, B, C].forEach(p => dot(g, p, { r: 4, opacity: a0 }));
    }
  };
})());
