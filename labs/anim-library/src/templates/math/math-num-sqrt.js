/* 在数轴上表示无理数 √(p² + q²) */
JY.register((() => {
  const { S, T, arc, vis, sub, ease, easeOut, num, seg, dot, pulse, lerp, geo, rightAngle, labelPt, labelSeg } = JY;
  const Y = 430, END = "⁠";

  /* 带根号的文字：写成 "√{10}"，根号上方自动画出横线（被开方数可以含 ^{2}） */
  function RT(g, x, y, s, o = {}){
    let out = "", i = 0; s = String(s);
    while (i < s.length){
      if (s[i] === "√" && s[i + 1] === "{"){ let d = 1, j = i + 2; while (j < s.length && d > 0){ if (s[j] === "{") d++; else if (s[j] === "}") d--; j++; }
        out += "√" + s.slice(i + 2, j - 1) + END; i = j; }
      else { out += s[i]; i++; } }
    const gg = S(g, "g", { opacity: o.opacity }), t = T(gg, x, y, out, { ...o, opacity: null });
    try {
      const txt = t.textContent, size = o.size || 20;
      for (let a = txt.indexOf("√"); a >= 0; a = txt.indexOf("√", a + 1)){
        const b = txt.indexOf(END, a); if (b < 0) break;
        const ea = t.getExtentOfChar(a), eb = t.getExtentOfChar(b - 1), yy = ea.y + size * 0.1;
        S(gg, "line", { x1: ea.x + ea.width * 0.92, y1: yy, x2: eb.x + eb.width + 1, y2: yy, stroke: o.fill || "ink", "stroke-width": Math.max(1.3, size / 16) }); }
    } catch (e) {}
    return t;
  }
  const rH = n => /^\d+$/.test(String(n)) ? `√${n}` : `√(${n})`;      // 字幕里的根号（不画横线，多项用括号）

  function build(P){
    const { p, q } = P, n = p * p + q * q, r = Math.sqrt(n);
    const R = Math.max(Math.ceil(r + 1e-9) + 0.7, p + 1.6), L = -1.2;
    const u = Math.min(210, 318 / q, 820 / (R - L)), xO = 480 - (R + L) / 2 * u;
    const X = v => xO + v * u;
    const O = [xO, Y], A = [X(p), Y], B = [X(p), Y - q * u], C = [X(r), Y];
    const lo = Math.floor(r + 1e-9), hi = Math.ceil(r - 1e-9), whole = lo === hi;
    return { p, q, n, r, R, L, u, X, O, A, B, C, lo, hi, whole };
  }

  return {
    id: "math-num-sqrt", subject: "数学", module: "数与式", title: "在数轴上表示无理数",
    desc: "给出两条直角边 p、q（1~3 的整数），在数轴上作直角三角形，用勾股定理求出斜边 √(p²+q²)，再以原点为圆心、斜边为半径画弧交数轴，得到表示这个无理数的点并估计它在哪两个整数之间。",
    kps: ["实数与数轴上的点一一对应", "在数轴上表示无理数（如 √2、√5）", "勾股定理", "无理数的估算"],
    params: [
      { key: "p", label: "p（数轴上的直角边）", min: 1, max: 3, step: 1 },
      { key: "q", label: "q（竖直的直角边）", min: 1, max: 3, step: 1 } ],
    presets: [
      { name: "√2（1 和 1）", p: { p: 1, q: 1 } },
      { name: "√5（2 和 1）", p: { p: 2, q: 1 } },
      { name: "√10（3 和 1）", p: { p: 3, q: 1 } },
      { name: "√13（2 和 3）", p: { p: 2, q: 3 } },
      { name: "√8（2 和 2）", p: { p: 2, q: 2 } },
      { name: "填错的例子（边长不是整数）", p: { p: 1.5, q: 2 }, bad: true } ],
    validate(P){ return !Number.isInteger(P.p) || !Number.isInteger(P.q) ? `p、q 必须是 1~3 的整数（现在 p = ${num(P.p)}，q = ${num(P.q)}），这样直角边才能在数轴上按单位长度量出来。` : null; },
    stepNames: ["画数轴", "取 OA", "作 AB⊥OA", "勾股定理", "画弧", "读出结果"],
    caption(P, s){
      const { p, q, n, r, lo, hi, whole } = build(P), N = rH(n);
      switch (s){
        case 0: return `要在数轴上找到表示 ${N} 的点。因为 ${n} = ${p}<sup>2</sup> + ${q}<sup>2</sup>，可以借助直角边为 ${p} 和 ${q} 的直角三角形。`;
        case 1: return `从原点 <i>O</i> 向右量 ${p} 个单位长度，得到点 <i>A</i>，<i>OA</i> = ${p}。`;
        case 2: return `过点 <i>A</i> 作数轴的垂线，在垂线上截取 <i>AB</i> = ${q}，连接 <i>OB</i>，得到 Rt△<i>OAB</i>。`;
        case 3: return `由勾股定理，<i>OB</i> = ${rH(`<i>OA</i><sup>2</sup> + <i>AB</i><sup>2</sup>`)} = ${rH(`${p}<sup>2</sup> + ${q}<sup>2</sup>`)} = <b>${N}</b>。`;
        case 4: return `以 <i>O</i> 为圆心、<i>OB</i> 为半径画弧，交数轴的正半轴于点 <i>C</i>，则 <i>OC</i> = <i>OB</i> = ${N}。`;
        default: return whole ? `点 <i>C</i> 表示的数是 <b>${N} = ${lo}</b>。`
          : `点 <i>C</i> 就表示 <b>${N}</b> ≈ ${num(r)}。因为 ${lo * lo} &lt; ${n} &lt; ${hi * hi}，所以 <b>${lo} &lt; ${N} &lt; ${hi}</b>。`;
      }
    },
    draw(g, P, s, k){
      const { p, q, n, r, R, L, u, X, O, A, B, C, lo, hi, whole } = build(P), N = `√{${n}}`;
      T(g, 24, 38, "在数轴上表示无理数", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);

      // 第 6 步：两个整数之间（画在数轴下层）
      if (a5 > 0 && !whole){ const t = ease(sub(a5, 0, 0.5));
        seg(g, [X(lo), Y], [X(lerp(lo, hi, t)), Y], { color: "ok", width: 11, opacity: 0.28 }); }

      // 第 1 步：数轴
      const pa = ease(sub(a0, 0, 0.5));
      JY.arrow(g, X(L) - 8, Y, lerp(X(L), X(R) + 22, pa), Y, "ink", 2.6);
      for (let i = -1; i <= Math.floor(R); i++){ const t = sub(a0, 0.4 + (i + 1) * 0.07, 0.6 + (i + 1) * 0.07); if (t <= 0) continue;
        const hl = a5 > 0 && !whole && (i === lo || i === hi);
        seg(g, [X(i), Y - 7], [X(i), Y], { width: 1.8, opacity: t });
        T(g, X(i), Y + 26, num(i), { size: hl ? 19 : 16, anchor: "middle", fill: hl ? "ok" : i === 0 ? "ink" : "aux", weight: hl || i === 0 ? 600 : 400, opacity: t }); }

      // 第 5 步：画弧（圆规从 B 转到数轴上）
      const thB = Math.atan2(B[1] - O[1], B[0] - O[0]) * 180 / Math.PI, rr = r * u, over = 16 / rr * 180 / Math.PI;
      if (a4 > 0){ const t = ease(sub(a4, 0, 0.8)), end = lerp(thB, over, t);
        arc(g, O, rr, thB, end, { color: "key", width: 2.4 });
        if (t < 1){ const e = [O[0] + rr * Math.cos(geo.rad(end)), O[1] + rr * Math.sin(geo.rad(end))];
          seg(g, O, e, { color: "aux", width: 2, dash: "7 6" }); } }

      // 第 2 步：OA
      if (a1 > 0){ const t = ease(sub(a1, 0, 0.7));
        seg(g, O, [lerp(O[0], A[0], t), Y], { color: "main", width: 4 });
        T(g, (O[0] + A[0]) / 2, Y - 13, String(p), { size: 20, anchor: "middle", fill: "main", weight: 600, opacity: sub(a1, 0.6, 1) }); }

      // 第 3 步：AB ⊥ OA
      if (a2 > 0){ const t = ease(sub(a2, 0, 0.6));
        seg(g, A, B, { color: "main", width: 3.2, progress: t });
        rightAngle(g, O, A, B, { size: 14, opacity: sub(a2, 0.5, 1) });
        T(g, A[0] - 13, (A[1] + B[1]) / 2 + 7, String(q), { size: 20, anchor: "end", fill: "main", weight: 600, opacity: sub(a2, 0.5, 1) });
        seg(g, O, B, { color: "ink", width: 2.6, progress: ease(sub(a2, 0.5, 1)) }); }

      // 第 4 步：斜边 OB = √n
      if (a3 > 0){ const t = ease(sub(a3, 0, 0.5));
        seg(g, O, B, { color: "key", width: 3.6, progress: t });
        const m = geo.mid(O, B), v = geo.unit([B[1] - O[1], O[0] - B[0]]);   // 指向斜边左上方
        RT(g, m[0] + v[0] * 26 - 4, m[1] + v[1] * 26 + 7, N, { size: 21, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.4, 0.8) });
        RT(g, 480, 562, `\`OB\` = √{\`OA\`^{2} + \`AB\`^{2}} = √{${p}^{2} + ${q}^{2}} = ${N}`, { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.5, 1) * (1 - a4) }); }

      if (a4 > 0){ const t = sub(a4, 0.75, 1);
        if (t > 0){ dot(g, C, { r: 6.5 * easeOut(t), color: "key" }); if (s === 4) pulse(g, C, t, "key", 7);
          T(g, C[0] + 14, Y - 14, "`C`", { size: 21, fill: "key", weight: 600, opacity: t }); }
        RT(g, 480, 562, `\`OC\` = \`OB\` = ${N}`, { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.6, 1) * (1 - a5) }); }

      // 第 6 步：读出结果
      if (a5 > 0){ const t = sub(a5, 0.3, 0.8);
        seg(g, [C[0], Y + 9], [C[0], Y + 64], { color: "ok", width: 1.6, opacity: t });
        const lab = whole ? `${N} = ${lo}` : `${N} ≈ ${num(r)}`;
        RT(g, Math.max(110, Math.min(850, C[0])), Y + 87, lab, { size: 21, anchor: "middle", fill: "ok", weight: 600, opacity: t });
        RT(g, 480, 562, whole ? `${N} = ${lo}` : `${lo} < ${N} < ${hi}`, { size: 28, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a5, 0.6, 1) }); }

      // 点和字母最后画
      if (a1 > 0){ const t = sub(a1, 0, 0.4);
        dot(g, O, { r: 4.5, opacity: t }); T(g, O[0] - 13, Y - 12, "`O`", { size: 20, anchor: "middle", opacity: t });
        const t2 = sub(a1, 0.6, 1); dot(g, A, { r: 4.5, opacity: t2 }); T(g, A[0], Y + 52, "`A`", { size: 20, anchor: "middle", opacity: t2 }); }
      if (a2 > 0){ const t = sub(a2, 0.4, 0.7); dot(g, B, { r: 4.5, opacity: t }); T(g, B[0], B[1] - 15, "`B`", { size: 20, anchor: "middle", opacity: t }); }
    }
  };
})());
