/* 三角形的三边关系：以最长边为底，两条短边绕两端旋转，看能不能接上 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, dot, arc, pulse, clamp, lerp } = JY;
  const NAMES = ["a", "b", "c"], BASEY = 372, ROWY = [112, 168, 224], NLY = 540;
  const COLS = { L: "ink", B: "main", C: "alt" };

  function build(P){
    const v = [P.a, P.b, P.c];
    const order = [0, 1, 2].sort((i, j) => v[j] - v[i] || i - j);
    const iL = order[0], iB = Math.min(order[1], order[2]), iC = Math.max(order[1], order[2]);
    const L = v[iL], sB = v[iB], sC = v[iC], sum = sB + sC;
    const kind = sum > L + 1e-9 ? "ok" : sum > L - 1e-9 ? "eq" : "no";
    const u = Math.min(500 / L, 268 / Math.max(sB, sC));
    const B = [480 - L * u / 2, BASEY], C = [480 + L * u / 2, BASEY];
    let thB = 0, thC = 0;
    if (kind === "ok"){
      thB = geo.deg(Math.acos(clamp((L * L + sB * sB - sC * sC) / (2 * L * sB), -1, 1)));
      thC = geo.deg(Math.acos(clamp((L * L + sC * sC - sB * sB) / (2 * L * sC), -1, 1)));
    }
    const A = kind === "ok" ? [B[0] + sB * u * Math.cos(geo.rad(thB)), BASEY - sB * u * Math.sin(geo.rad(thB))] : null;
    // 第三边范围：已知 a、b，求 c
    const hi = Math.max(P.a, P.b), lo = Math.min(P.a, P.b), rmin = hi - lo, rmax = P.a + P.b;
    const inRange = P.c > rmin + 1e-9 && P.c < rmax - 1e-9;
    return { v, iL, iB, iC, L, sB, sC, sum, kind, u, B, C, thB, thC, A, hi, lo, rmin, rmax, inRange, x0: 480 - L * u / 2 };
  }
  const lab = i => "`" + NAMES[i] + "`";
  const labH = i => "<i>" + NAMES[i] + "</i>";

  /* 一条线段：起点 p、方向角 phi（屏幕角，度）、长度 len（像素）；标注写在法向 nrm 一侧（+1 左手 / −1 右手） */
  function drawSeg(g, p, phi, len, color, text, side, o = {}){
    const d = [Math.cos(geo.rad(phi)), Math.sin(geo.rad(phi))], q = [p[0] + d[0] * len, p[1] + d[1] * len];
    seg(g, p, q, { color, width: color === "ink" ? 3.2 : 3.8, progress: o.progress, opacity: o.opacity });
    if (text && (o.labelOpacity == null || o.labelOpacity > 0)){
      const n = side > 0 ? [d[1], -d[0]] : [-d[1], d[0]], size = 19, w = text.replace(/`/g, "").length * size * 0.5, h = size;
      const dist = (o.dist || 10) + Math.abs(n[0]) * w / 2 + Math.abs(n[1]) * h / 2, m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      T(g, m[0] + n[0] * dist, m[1] + n[1] * dist + size * 0.35, text, { size, anchor: "middle", fill: color, weight: 600, opacity: (o.opacity == null ? 1 : o.opacity) * (o.labelOpacity == null ? 1 : o.labelOpacity) });
    }
    return q;
  }

  return {
    id: "math-tri-sides", subject: "数学", module: "三角形", title: "三角形的三边关系",
    desc: "给出三条线段的长，以最长的为底，另两条绕底边两端旋转，演示能不能围成三角形，得出两边之和大于第三边，并在数轴上画出第三边的取值范围。判断三条线段能否组成三角形、求第三边范围时用。",
    kps: ["三角形的三边关系", "两边之和大于第三边，两边之差小于第三边", "判断三条线段能否组成三角形", "已知两边求第三边的取值范围"],
    params: [
      { key: "a", label: "线段 a", min: 1, max: 12, step: 1 },
      { key: "b", label: "线段 b", min: 1, max: 12, step: 1 },
      { key: "c", label: "线段 c", min: 1, max: 12, step: 1 } ],
    presets: [
      { name: "能围成三角形（5、4、7）", p: { a: 5, b: 4, c: 7 } },
      { name: "两边之和小于第三边（围不成）", p: { a: 3, b: 4, c: 9 } },
      { name: "两边之和等于第三边（围不成）", p: { a: 3, b: 4, c: 7 } },
      { name: "等边三角形", p: { a: 6, b: 6, c: 6 } },
      { name: "很扁的三角形（10、3、12）", p: { a: 10, b: 3, c: 12 } } ],
    stepNames: ["三条线段", "最长边作底", "绕端点旋转", "能否围成", "两边之和", "第三边范围"],
    caption(P, s){
      const R = build(P), L = labH(R.iL), pB = labH(R.iB), pC = labH(R.iC);
      switch (s){
        case 0: return `有三条线段：<i>a</i> = ${num(P.a)}，<i>b</i> = ${num(P.b)}，<i>c</i> = ${num(P.c)}。用它们能围成一个三角形吗？`;
        case 1: return `先把最长的线段 ${L} = ${num(R.L)} 放平，作为底边。`;
        case 2: return `把 ${pB}、${pC} 分别放在底边两端，让它们绕端点旋转，另一端走出两段圆弧。`;
        case 3: return R.kind === "ok" ? `两段圆弧相交，两条线段的端点在交点处接上，<b>能围成三角形</b>。`
          : R.kind === "no" ? `就算把两条线段放平，${num(R.sB)} + ${num(R.sC)} = ${num(R.sum)} 也比 ${num(R.L)} 短 ${num(R.L - R.sum)}，端点够不着，<b>围不成三角形</b>。`
          : `放平时 ${num(R.sB)} + ${num(R.sC)} = ${num(R.L)}，刚好接上，但三条线段重合成一条，一转又分开，<b>围不成三角形</b>。`;
        case 4: return `${pB} + ${pC} = ${num(R.sum)} ${R.kind === "ok" ? "&gt;" : R.kind === "no" ? "&lt;" : "="} ${L} = ${num(R.L)}。<b>三角形两边之和大于第三边</b>；判断时只看较短两边之和是否大于最长边。`;
        default: return `已知 <i>a</i> = ${num(P.a)}，<i>b</i> = ${num(P.b)}，第三边满足 ${num(R.hi)} − ${num(R.lo)} &lt; <i>c</i> &lt; ${num(R.hi)} + ${num(R.lo)}，即 <b>${num(R.rmin)} &lt; <i>c</i> &lt; ${num(R.rmax)}</b>。<i>c</i> = ${num(P.c)} ${R.inRange ? "在" : "不在"}这个范围内。`;
      }
    },
    draw(g, P, s, k){
      const R = build(P), { u, B, C, x0 } = R;
      T(g, 24, 38, "三角形的三边关系", { size: 27, fill: "main", weight: 600, halo: false });

      // —— 最长边：第 1 步出现在第一行，第 2 步移到底边
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3);
      const rowOf = i => [x0, ROWY[i]];
      {
        const i = R.iL, t = ease(a1), st = rowOf(i), p = [lerp(st[0], B[0], t), lerp(st[1], B[1], t)];
        const side = t < 0.5 ? 1 : -1, lo = s === 1 && k < 1 ? Math.abs(1 - 2 * a1) : 1;
        drawSeg(g, p, 0, R.L * u, COLS.L, lab(i) + " = " + num(R.L), side, { progress: ease(sub(a0, i * 0.25, i * 0.25 + 0.5)), labelOpacity: a1 > 0 ? lo : sub(a0, i * 0.25 + 0.3, i * 0.25 + 0.55), dist: t < 0.5 ? 10 : 15 });
      }
      if (a1 > 0.6) [B, C].forEach(p => dot(g, p, { r: 4.5, opacity: sub(a1, 0.6, 1) }));

      // —— 两条短边：第 3 步先移到两端放平，再竖起来；第 4 步转到最终位置
      const mv = ease(sub(a2, 0, 0.4)), up = ease(sub(a2, 0.45, 1)), fin = ease(a3);
      const tgtB = R.kind === "ok" ? -R.thB : 0, tgtC = R.kind === "ok" ? 180 + R.thC : 180;
      const phiB = s < 3 ? -90 * up : lerp(-90, tgtB, fin), phiC = s < 3 ? 180 + 90 * up : lerp(270, tgtC, fin);
      // 圆弧轨迹（辅助线）
      if (a2 > 0.45){
        const tr = s === 2 ? up : 1;
        // 能围成时，第 4 步把轨迹收成交点附近的两小段弧（像尺规作图的痕迹），免得压住边上的标注
        const tt = R.kind === "ok" ? ease(a3) : 0;
        const bLo = lerp(-90 * tr, Math.max(-90, -R.thB - 14), tt), bHi = lerp(0, Math.min(0, -R.thB + 14), tt);
        const cLo = lerp(180, Math.max(180, 180 + R.thC - 14), tt), cHi = lerp(180 + 90 * tr, Math.min(270, 180 + R.thC + 14), tt);
        if (tr > 0.01){
          arc(g, B, R.sB * u, bLo, bHi, { color: "aux", width: 2, dash: "7 6" });
          arc(g, C, R.sC * u, cLo, cHi, { color: "aux", width: 2, dash: "7 6" });
        }
      }
      // 三角形围成：浅色填充
      if (R.kind === "ok" && a3 > 0.7){
        JY.poly(g, [B, C, R.A], { stroke: "none", fill: "okS", opacity: sub(a3, 0.7, 1) * 0.8 });
      }
      [[R.iB, B, phiB, R.sB, COLS.B, 1, 0], [R.iC, C, phiC, R.sC, COLS.C, -1, 180]].forEach(([i, end, phi, len, color, side, phi0]) => {
        const st = phi0 === 0 ? rowOf(i) : [x0 + len * u, ROWY[i]];
        const p = s < 2 ? st : [lerp(st[0], end[0], mv), lerp(st[1], end[1], mv)];
        const lo = s === 2 && k < 1 && mv < 1 ? Math.abs(1 - 2 * sub(a2, 0, 0.4)) : 1;
        drawSeg(g, p, s < 2 ? phi0 : phi, len * u, color, lab(i) + " = " + num(len), side,
          { progress: ease(sub(a0, i * 0.25, i * 0.25 + 0.5)), labelOpacity: s < 2 ? sub(a0, i * 0.25 + 0.3, i * 0.25 + 0.55) : lo });
      });

      // —— 第 4 步：能不能接上
      if (a3 > 0){
        const op = sub(a3, 0.75, 1), y = 455;
        if (R.kind === "ok"){
          if (s === 3) pulse(g, R.A, sub(a3, 0.75, 1), "ok", 8);
          dot(g, R.A, { r: 6, color: "ok", opacity: op });
        } else if (R.kind === "no"){
          const g1 = [B[0] + R.sB * u, BASEY], g2 = [C[0] - R.sC * u, BASEY], gm = geo.mid(g1, g2);
          seg(g, g1, g2, { color: "key", width: 6, opacity: op });
          [g1, g2].forEach(p => seg(g, [p[0], p[1] - 11], [p[0], p[1] + 11], { color: "key", width: 2.4, opacity: op }));
          T(g, gm[0], BASEY - 46, "差 " + num(R.L - R.sum), { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: op });
        } else {
          const m = [B[0] + R.sB * u, BASEY];
          if (s === 3) pulse(g, m, op, "key", 8);
          dot(g, m, { r: 6, color: "key", opacity: op });
        }
        const msg = R.kind === "ok" ? "两端接上了：能围成三角形" : R.kind === "no" ? "够不着：围不成三角形" : "重合成一条线段：围不成三角形";
        T(g, 480, y, msg, { size: 25, anchor: "middle", fill: R.kind === "ok" ? "ok" : "key", weight: 600, opacity: op * (1 - vis(s, k, 4)) });
      }

      // —— 第 5 步：两边之和与第三边
      const a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      if (a4 > 0){
        const rel = R.kind === "ok" ? ">" : R.kind === "no" ? "<" : "=";
        T(g, 480, 452, `${lab(R.iB)} + ${lab(R.iC)} ${rel} ${lab(R.iL)}（${num(R.sB)} + ${num(R.sC)} = ${num(R.sum)} ${rel === "=" ? "=" : rel} ${num(R.L)}）`,
          { size: 26, anchor: "middle", fill: R.kind === "ok" ? "ok" : "key", weight: 600, opacity: sub(a4, 0, 0.5) * (1 - a5) });
        T(g, 480, 494, R.kind === "ok" ? "三角形两边之和大于第三边" : "要围成三角形，两边之和必须大于第三边", { size: 24, anchor: "middle", fill: "main", weight: 600, opacity: sub(a4, 0.4, 0.9) * (1 - a5) });
      }

      // —— 第 6 步：第三边的取值范围（数轴）
      if (a5 > 0){
        T(g, 480, 464, `${num(R.hi)} − ${num(R.lo)} < \`c\` < ${num(R.hi)} + ${num(R.lo)}，即 ${num(R.rmin)} < \`c\` < ${num(R.rmax)}`,
          { size: 26, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a5, 0.5, 0.9) });
        const top = Math.max(R.rmax, P.c) + 1, NX0 = 150, NX1 = 810, pu = (NX1 - NX0) / top, X = v => NX0 + v * pu;
        const gl = S(g, "g", { opacity: sub(a5, 0, 0.3) });
        JY.arrow(gl, NX0 - 18, NLY, NX1 + 30, NLY, "ink", 2.4);
        const every = pu >= 34 ? 1 : 2, special = [R.rmin, R.rmax];
        for (let i = 0; i <= top; i++){
          S(gl, "line", { x1: X(i), y1: NLY - 5, x2: X(i), y2: NLY + 5, stroke: "ink", "stroke-width": 1.6 });
          if (i % every === 0 && !special.some(v => Math.abs(X(v) - X(i)) < 24)) T(gl, X(i), NLY + 24, String(i), { size: 16, anchor: "middle", fill: "aux" });
        }
        const sw = ease(sub(a5, 0.25, 0.65));
        if (sw > 0){
          seg(g, [X(R.rmin), NLY], [X(R.rmax), NLY], { color: "ok", width: 6, progress: sw });
          [R.rmin, R.rmax].forEach(v => { dot(g, [X(v), NLY], { r: 6.5, hollow: true, color: "ok" });
            T(g, X(v), NLY + 25, num(v), { size: 18, anchor: "middle", fill: "ok", weight: 600 }); });
        }
        const cm = sub(a5, 0.7, 1);
        if (cm > 0){
          const col = R.inRange ? "main" : "key";
          dot(g, [X(P.c), NLY], { r: 6 * cm + 0.01, color: col });
          T(g, X(P.c), NLY - 18, "`c` = " + num(P.c), { size: 19, anchor: "middle", fill: col, weight: 600, opacity: cm });
        }
      }
    }
  };
})());
