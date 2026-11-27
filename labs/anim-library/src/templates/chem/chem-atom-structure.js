/* 原子的构成：原子核（质子、中子）与核外电子；核电荷数 = 质子数 = 核外电子数；相对原子质量 ≈ 质子数 + 中子数 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, num, geo, pulse } = JY;
  // [符号, 名称, 课本相对原子质量, 真实存在的原子的中子数（第一个是最常见的）]
  const EL = [null, ["H", "氢", 1, [0, 1, 2]], ["He", "氦", 4, [2, 1]], ["Li", "锂", 7, [4, 3]], ["Be", "铍", 9, [5]], ["B", "硼", 11, [6, 5]], ["C", "碳", 12, [6, 7, 8]],
    ["N", "氮", 14, [7, 8]], ["O", "氧", 16, [8, 9, 10]], ["F", "氟", 19, [10]], ["Ne", "氖", 20, [10, 11, 12]], ["Na", "钠", 23, [12]], ["Mg", "镁", 24, [12, 13, 14]],
    ["Al", "铝", 27, [14]], ["Si", "硅", 28, [14, 15, 16]], ["P", "磷", 31, [16]], ["S", "硫", 32, [16, 17, 18, 20]], ["Cl", "氯", 35.5, [18, 20]], ["Ar", "氩", 40, [22, 20, 18]]];
  const C0 = [200, 318], SHS = [null, [80], [62, 116], [50, 90, 130]], ZC = [458, 230], ZR = 104;   // 原子中心、电子层半径、放大镜
  function build(P){
    const Z = P.Z, e = EL[Z], N = P.N == null ? e[3][0] : P.N, A = Z + N;
    const shells = [Math.min(Z, 2), clamp(Z - 2, 0, 8), clamp(Z - 10, 0, 8)].filter(n => n > 0), SH = SHS[shells.length];
    const common = N === e[3][0];
    const atomName = Z === 1 && N > 0 ? (N === 1 ? "氘（一种氢原子）" : "氚（一种氢原子）") : common ? e[1] + "原子" : `${e[1]}-${A} 原子`;
    // 原子核里的粒子：六边形密排，从中心往外取
    const n = Z + N, r = clamp(52 / Math.sqrt(n), 11.5, 24), d = 2 * r + 1.5, pts = [];
    for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++){ const x = (i + j / 2) * d, y = j * d * 0.866; pts.push([x, y, Math.hypot(x, y) + (i * 7 + j * 3) % 5 * 0.01]); }
    pts.sort((a, b) => a[2] - b[2]);
    const perm = pts.slice(0, n).map((p, i) => i).sort((i, j) => (i * 0.618034) % 1 - (j * 0.618034) % 1), isPro = new Set(perm.slice(0, Z));
    const nuc = pts.slice(0, n).map((p, i) => ({ x: ZC[0] + p[0], y: ZC[1] + p[1], pro: isPro.has(i) }));
    const cy = nuc.reduce((s, p) => s + p.y, 0) / n, cx = nuc.reduce((s, p) => s + p.x, 0) / n;
    nuc.forEach(p => { p.x += ZC[0] - cx; p.y += ZC[1] - cy; });
    return { Z, N, A, e, shells, SH, common, atomName, nuc, r };
  }
  function electrons(b, phase){
    const out = [];
    b.shells.forEach((m, i) => { for (let j = 0; j < m; j++){ const a = (j / m) * 2 * Math.PI - Math.PI / 2 + phase * (i % 2 ? -1 : 1) + i * 0.35;
      out.push([C0[0] + b.SH[i] * Math.cos(a), C0[1] + b.SH[i] * Math.sin(a)]); } });
    return out;
  }
  const pBall = (g, x, y, r, o, sign) => { S(g, "circle", { cx: x, cy: y, r, fill: "key", stroke: "ink", "stroke-width": 1.5, opacity: o });
    if (sign) T(g, x, y + Math.max(16, r * 1.1) * 0.34, "+", { size: Math.max(16, r * 1.1), anchor: "middle", fill: "bg", weight: 700, halo: false, opacity: o }); };
  const nBall = (g, x, y, r, o) => S(g, "circle", { cx: x, cy: y, r, fill: "aux", stroke: "ink", "stroke-width": 1.5, opacity: o });
  const eDot = (g, x, y, o) => S(g, "circle", { cx: x, cy: y, r: 6.5, fill: "main", stroke: "ink", "stroke-width": 1.2, opacity: o });

  return {
    id: "chem-atom-structure", subject: "化学", module: "物质构成的奥秘", title: "原子的构成",
    desc: "给出质子数（1~18，可再给中子数），画出原子由原子核和核外电子构成、原子核由质子和中子构成，说明各粒子的电性、原子不显电性的原因和相对原子质量 ≈ 质子数 + 中子数，右侧同步填数据表。",
    kps: ["原子的构成", "质子、中子、电子的电性", "核电荷数 = 质子数 = 核外电子数", "原子不显电性的原因", "相对原子质量 ≈ 质子数 + 中子数"],
    params: [
      { key: "Z", label: "质子数", min: 1, max: 18, step: 1 },
      { key: "N", label: "中子数", type: "json", optional: true, desc: "整数，可不填（默认取这种元素最常见的原子，氢默认 0）。只能填真实存在的原子的中子数，如氢 0、1、2，碳 6、7、8，氯 18、20" } ],
    presets: [
      { name: "碳原子", p: { Z: 6 } },
      { name: "氢原子（没有中子）", p: { Z: 1 } },
      { name: "钠原子", p: { Z: 11 } },
      { name: "氯原子（相对原子质量 35.5）", p: { Z: 17 } },
      { name: "碳-14 原子（中子数不同）", p: { Z: 6, N: 8 } },
      { name: "填错的例子（中子数不存在）", p: { Z: 6, N: 20 }, bad: true } ],
    validate(P){
      if (!Number.isInteger(P.Z)) return "质子数 Z 必须是 1~18 的整数。";
      if (P.N == null) return null;
      const e = EL[P.Z];
      if (!Number.isInteger(P.N) || !e[3].includes(P.N)) return `${e[1]}原子的中子数只能取 ${e[3].slice().sort((a, b) => a - b).join("、")}（真实存在的${e[1]}原子），现在是 ${P.N}。也可以不填，默认取 ${e[3][0]}。`;
      return null;
    },
    stepNames: ["原子", "核与电子", "核的构成", "粒子的电性", "不显电性", "相对原子质量"],
    caption(P, s){
      const b = build(P), nm = b.e[1], Z = b.Z;
      switch (s){
        case 0: return `这是一个${b.atomName}（${b.e[0]}）。原子是化学变化中的最小粒子，但原子本身还有结构。`;
        case 1: return `原子由居于中心的<b>原子核</b>和核外 <b>${Z} 个电子</b>构成。原子核很小，原子里有很大的空间。`;
        case 2: return b.N === 0 ? `把原子核放大：氢原子核里只有 <b>1 个质子，没有中子</b>。` : `把原子核放大：原子核由 <b>${Z} 个质子</b>和 <b>${b.N} 个中子</b>构成。`;
        case 3: return `每个质子带 1 个单位<b>正电荷</b>，中子<b>不带电</b>，每个电子带 1 个单位<b>负电荷</b>。`;
        case 4: return `核电荷数 = 质子数 = 核外电子数 = ${Z}。原子核与核外电子所带电量相等、电性相反，所以<b>原子不显电性</b>。`;
        default: {
          const extra = b.A !== b.e[2] ? `课本中${nm}取 ${num(b.e[2])}，是几种${nm}原子的平均值。` : "";
          return `电子质量很小，原子的质量主要集中在原子核上：<b>相对原子质量 ≈ 质子数 + 中子数 = ${b.A}</b>。${extra}`;
        }
      }
    },
    draw(g, P, s, k){
      const b = build(P), Z = b.Z;
      T(g, 24, 38, "原子的构成", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const Rout = b.SH[b.shells.length - 1] + 22;

      // 第 1 步：一个“实心”的原子；第 2 步起变淡，露出结构
      const cloud = sub(a0, 0, 0.5) * (1 - 0.7 * sub(a1, 0, 0.5));
      [1, 0.8, 0.6].forEach((f, i) => S(g, "circle", { cx: C0[0], cy: C0[1], r: Rout * f, fill: "mainS", opacity: cloud * (0.45 + i * 0.25) }));
      T(g, C0[0], C0[1] + 9, b.e[1] + "原子", { size: 26, anchor: "middle", weight: 600, opacity: sub(a0, 0.3, 0.7) * (1 - sub(a1, 0, 0.3)) });

      // 第 2 步：电子层（虚线圆）、电子、原子核
      if (a1 > 0){
        const phase = s === 1 ? -1.2 * (1 - easeOut(k)) : 0;
        b.shells.forEach((m, i) => S(g, "circle", { cx: C0[0], cy: C0[1], r: b.SH[i], fill: "none", stroke: "aux", "stroke-width": 1.4, "stroke-dasharray": "4 5", opacity: sub(a1, 0.1 * i, 0.4 + 0.1 * i) }));
        electrons(b, phase).forEach((p, i) => eDot(g, p[0], p[1], sub(a1, 0.3, 0.7)));
        S(g, "circle", { cx: C0[0], cy: C0[1], r: 7, fill: "key", stroke: "ink", "stroke-width": 1.4, opacity: sub(a1, 0, 0.3) });
        if (s === 1) pulse(g, C0, sub(a1, 0.5, 1), "key", 8);
        const lg = S(g, "g", { opacity: sub(a1, 0.5, 1) });
        S(lg, "circle", { cx: 48, cy: 514, r: 7, fill: "key", stroke: "ink", "stroke-width": 1.4 }); T(lg, 62, 520, "原子核", { size: 17, halo: false });
        eDot(lg, 152, 514, 1); T(lg, 166, 520, "核外电子", { size: 17, halo: false });
      }

      // 第 3 步：放大原子核
      if (a2 > 0){
        const zo = sub(a2, 0, 0.3), d = geo.unit(geo.sub(ZC, C0)), pp = [-d[1], d[0]];
        [1, -1].forEach(sg => S(g, "line", { x1: C0[0] + pp[0] * 8 * sg, y1: C0[1] + pp[1] * 8 * sg, x2: ZC[0] + pp[0] * ZR * sg, y2: ZC[1] + pp[1] * ZR * sg, stroke: "aux", "stroke-width": 1.4, "stroke-dasharray": "5 5", opacity: zo }));
        S(g, "circle", { cx: ZC[0], cy: ZC[1], r: ZR, fill: "bg", stroke: "aux", "stroke-width": 2, opacity: zo });
        T(g, ZC[0], ZC[1] - ZR - 12, "原子核（放大）", { size: 17, anchor: "middle", fill: "aux", opacity: zo });
        b.nuc.forEach((p, i) => { const o = sub(a2, 0.2 + 0.5 * i / b.nuc.length, 0.4 + 0.5 * i / b.nuc.length);
          if (p.pro) pBall(g, p.x, p.y, b.r, o, a3 > 0.3); else nBall(g, p.x, p.y, b.r, o); });
        if (b.N === 0) T(g, ZC[0], ZC[1] + ZR + 26, "氢原子核里没有中子", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: sub(a2, 0.7, 1) });
      }

      // 第 4 步：三种粒子的电性
      if (a3 > 0){
        const x = 372, y0 = 398;
        [["p", "质子：带 1 个单位正电荷", "key"], ["n", "中子：不带电", "ink"], ["e", "电子：带 1 个单位负电荷", "main"]].forEach(([t, txt, col], i) => {
          const o = sub(a3, i * 0.25, i * 0.25 + 0.4), y = y0 + i * 40;
          if (t === "p") pBall(g, x, y, 12, o, true); else if (t === "n") nBall(g, x, y, 12, o); else eDot(g, x, y, o);
          T(g, x + 22, y + 6, txt, { size: 17, fill: col, weight: 600, opacity: o });
        });
      }

      // 右侧数据表
      {
        const X = 612, Y = 64, W = 324, rows = [["质子数", Z, 2], ["中子数", b.N, 2], ["核外电子数", Z, 1], ["核电荷数", Z, 4], ["相对原子质量", "≈ " + b.A, 5]];
        const gg = S(g, "g", { opacity: sub(a0, 0.2, 0.6) });
        S(gg, "rect", { x: X, y: Y, width: W, height: 330, rx: 10, fill: "soft" });
        T(gg, X + 16, Y + 36, `${b.atomName.replace("（一种氢原子）", "")}（${b.e[0]}）`, { size: 22, weight: 600, halo: false });
        rows.forEach(([nm, v, at], i) => {
          const y = Y + 92 + i * 52, cur = s === at, av = vis(s, k, at);
          S(gg, "line", { x1: X + 12, y1: y - 34, x2: X + W - 12, y2: y - 34, stroke: "grid", "stroke-width": 1.5 });
          if (cur) S(gg, "rect", { x: X + 8, y: y - 30, width: W - 16, height: 44, rx: 6, fill: "keyS", opacity: sub(av, 0, 0.4) });
          T(gg, X + 18, y, nm, { size: 19, halo: false });
          if (av > 0) T(gg, X + W - 20, y, String(v), { size: 22, anchor: "end", weight: 600, fill: cur ? "key" : "ink", halo: false, opacity: sub(av, 0.3, 0.8) });
        });
        if (a5 > 0 && b.A !== b.e[2]) {
          const t = [`课本中${b.e[1]}的相对原子质量取 ${num(b.e[2])}，`, `是几种${b.e[1]}原子的平均值`];
          t.forEach((l, i) => T(g, X + 8, Y + 362 + i * 24, l, { size: 16, fill: "aux", opacity: sub(a5, 0.5, 1) }));
        }
      }

      // 底部结论
      if (a4 > 0) T(g, 480, 562, `核电荷数 = 质子数 = 核外电子数 = ${Z}`, { size: 26, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0.3, 1) * (1 - a5) });
      if (a5 > 0) T(g, 480, 562, `相对原子质量 ≈ 质子数 + 中子数 = ${Z} + ${b.N} = ${b.A}`, { size: 26, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a5, 0.3, 1) });
    }
  };
})());
