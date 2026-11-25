/* 最短路径问题：将军饮马（两点同侧 / 异侧）、造桥选址、角内一点到两边 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, geo, seg, poly, dot, tick, rightAngle, angleMark, pulse, fitPoints, clamp, lerp, arrow } = JY;
  const BOX = [70, 86, 890, 468];
  const TYPES = ["same", "opposite", "bridge", "angle"], TNAME = ["两点在直线同侧", "两点在直线异侧", "造桥选址", "角内一点到两边"];

  /* ---------- 局部小工具：文字宽度估计、线段与矩形相交、标注避让 ---------- */
  function textW(s, size){ let w = 0;
    for (const ch of String(s).replace(/`|_\{|\^\{|\}/g, "")){ const c = ch.codePointAt(0);
      w += c > 0x2e80 ? size : (ch === "′" || ch === "″") ? size * 0.32 : /[A-Za-z]/.test(ch) ? size * 0.62 : size * 0.56; }
    return w; }
  function segRect(a, b, r){ let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
    const cl = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const t = q / p; if (p < 0){ if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } return true; };
    return cl(-dx, a[0] - r[0]) && cl(dx, r[2] - a[0]) && cl(-dy, a[1] - r[1]) && cl(dy, r[3] - a[1]); }
  function makePlacer(bounds){
    const rects = [], segs = [], pts = [];
    const pen = r => { let p = 0;
      if (r[0] < bounds[0] || r[1] < bounds[1] || r[2] > bounds[2] || r[3] > bounds[3]) p += 5000;
      for (const q of rects){ const w = Math.min(r[2], q[2]) - Math.max(r[0], q[0]), h = Math.min(r[3], q[3]) - Math.max(r[1], q[1]); if (w > -5 && h > -5) p += 900 + (w + 5) * (h + 5); }
      for (const [a, b, wt] of segs) if (segRect(a, b, [r[0] - 2, r[1] - 2, r[2] + 2, r[3] + 2])) p += wt;
      for (const q of pts) if (q[0] > r[0] - 7 && q[0] < r[2] + 7 && q[1] > r[1] - 7 && q[1] < r[3] + 7) p += 700;
      return p; };
    return {
      seg(a, b, wt = 300){ segs.push([a, b, wt]); }, pt(p){ pts.push(p); }, rect(r){ rects.push(r); },
      place(p, text, size, pref, d0 = 7){
        const w = textW(text, size) + 2, h = size * 0.84, pu = geo.unit(pref || [0, -1]); let best = null;
        for (let i = 0; i < 24; i++){ const an = i * Math.PI / 12, u = [Math.cos(an), Math.sin(an)];
          const ext = Math.min(Math.abs(u[0]) > 1e-6 ? w / 2 / Math.abs(u[0]) : 1e9, Math.abs(u[1]) > 1e-6 ? h / 2 / Math.abs(u[1]) : 1e9);
          for (const extra of [0, 7, 15, 26]){ const d = d0 + extra + ext, c = [p[0] + u[0] * d, p[1] + u[1] * d], r = [c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2];
            const sc = pen(r) + (1 - geo.dot(u, pu)) * 22 + extra * 1.6; if (!best || sc < best.sc) best = { sc, c, r }; } }
        rects.push(best.r); return { x: best.c[0], y: best.c[1] + size * 0.35 }; } };
  }

  /* ---------- 计算（数学坐标，y 向上） ---------- */
  const r1 = v => Math.round(v * 10) / 10;
  const L = v => (Math.abs(v - r1(v)) < 1e-9 ? "= " : "≈ ") + num(r1(v), 1);
  const D = geo.dist;
  function build(P){
    const t = P.type, a = P.a, b = P.b, d = P.d == null ? 6 : P.d, w = P.w == null ? 1.5 : P.w, R = {};
    let m = {}, fitPts = [];
    if (t === "same" || t === "opposite"){
      m.A = [0, a]; m.B = [d, t === "same" ? b : -b]; m.Ap = [0, -a];
      m.P = [d * a / (a + b), 0];
      const sg = m.P[0] <= d / 2 ? 1 : -1; m.Q = [m.P[0] + sg * Math.max(1.4, 0.35 * d), 0];
      const x0 = Math.min(-1.5, m.Q[0] - 1), x1 = Math.max(d + 1.5, m.Q[0] + 1);
      m.l0 = [x0, 0]; m.l1 = [x1, 0]; m.Qs = [sg > 0 ? x0 + 0.4 : x1 - 0.4, 0];
      fitPts = [m.A, m.B, m.l0, m.l1].concat(t === "same" ? [m.Ap] : []);
      R.trial = q => D(q, m.A) + D(q, m.B);
      R.best = D(m.P, m.A) + D(m.P, m.B);
    } else if (t === "bridge"){
      m.A = [0, a]; m.B = [d, -w - b]; m.Ap = [0, a - w];
      m.N = [d * a / (a + b), -w]; m.M = [m.N[0], 0];
      const sg = m.N[0] <= d / 2 ? 1 : -1, x = m.N[0] + sg * Math.max(1.4, 0.35 * d);
      m.N1 = [x, -w]; m.M1 = [x, 0];
      const x0 = Math.min(-1.5, x - 1), x1 = Math.max(d + 1.5, x + 1);
      m.u0 = [x0, 0]; m.u1 = [x1, 0]; m.d0 = [x0, -w]; m.d1 = [x1, -w]; m.Xs = sg > 0 ? x0 + 0.4 : x1 - 0.4;
      fitPts = [m.A, m.B, m.u0, m.u1, m.d0, m.d1];
      R.trial = x => D(m.A, [x, 0]) + w + D([x, -w], m.B);
      R.best = D(m.Ap, m.B) + w;
    } else {
      const th = geo.rad(P.ang), U = [Math.cos(th), Math.sin(th)];
      m.O = [0, 0]; m.P = [(a + b * Math.cos(th)) / Math.sin(th), b];
      const pr = geo.dot(m.P, U); m.P1 = [2 * pr * U[0] - m.P[0], 2 * pr * U[1] - m.P[1]]; m.P2 = [m.P[0], -m.P[1]];
      m.M = geo.inter(m.P1, m.P2, m.O, U); m.N = geo.inter(m.P1, m.P2, m.O, [1, 0]);
      m.F1 = geo.foot(m.P, m.O, U); m.F2 = [m.P[0], 0];
      // 试的点：在几种取法里挑一种，让 △PM₁N₁ 不太扁、M₁ N₁ 也不挤在 O 旁边
      let fM = 1.4, fN = 0.7, bestSc = -1e9;
      [[1.4, 0.7], [0.7, 1.4], [1.4, 1.4], [0.7, 0.7]].forEach(([u, v]) => { const M1 = geo.mul(m.M, u), N1 = geo.mul(m.N, v);
        const h = D(m.P, geo.foot(m.P, M1, N1)) / geo.len(m.P), nr = Math.min(geo.len(M1), geo.len(N1)) / geo.len(m.P), sc = Math.min(h, 0.35) + Math.min(nr, 0.5);
        if (sc > bestSc + 1e-9){ bestSc = sc; fM = u; fN = v; } });
      m.M1 = geo.mul(m.M, fM); m.N1 = geo.mul(m.N, fN);
      const Rr = Math.max(geo.len(m.P1), geo.len(m.P2), geo.len(m.M1), geo.len(m.N1), geo.len(m.P)) * 1.12 + 0.5;
      m.Ae = geo.mul(U, Rr); m.Be = [Rr, 0]; m.U = U; m.fM = fM; m.fN = fN;
      fitPts = [m.O, m.P, m.P1, m.P2, m.Ae, m.Be];
      R.trial = (M1, N1) => D(m.P, M1) + D(M1, N1) + D(N1, m.P);
      R.best = D(m.P1, m.P2);
    }
    const f = fitPoints(fitPts, BOX, { maxU: 130 }); const s = {}; for (const k in m) if (Array.isArray(m[k]) && m[k].length === 2) s[k] = f.P(m[k]);
    R.m = m; R.s = s; R.f = f; R.t = t; R.w = w; R.d = d;
    // 标注位置
    const pc = makePlacer([24, 58, 936, 486]), lab = {};
    const reg = (p, q, wt) => pc.seg(s[p] || p, s[q] || q, wt);
    if (t === "same" || t === "opposite"){
      reg("l0", "l1", 400); reg("A", "Q"); reg("B", "Q"); reg("A", "P"); reg("B", "P");
      if (t === "same"){ reg("A", "Ap"); reg("Ap", "B"); reg("Ap", "Q"); } else reg("A", "B");
      ["A", "B", "P", "Q"].concat(t === "same" ? ["Ap"] : []).forEach(k => pc.pt(s[k]));
      const g0 = geo.centroid([s.A, s.B, s.P]);
      lab.l = pc.place([s.l1[0] - 8, s.l1[1]], "`l`", 21, [0, -1], 4);
      lab.A = pc.place(s.A, "`A`", 21, geo.sub(s.A, g0)); lab.B = pc.place(s.B, "`B`", 21, geo.sub(s.B, g0));
      lab.P = pc.place(s.P, "`P`", 21, [0, t === "same" ? 1 : 1]); lab.Q = pc.place(s.Q, "`Q`", 21, [0, 1]);
      if (t === "same") lab.Ap = pc.place(s.Ap, "`A`′", 21, [-1, 0.6]);
    } else if (t === "bridge"){
      reg("u0", "u1", 400); reg("d0", "d1", 400); reg("A", "M"); reg("M", "N"); reg("N", "B"); reg("A", "M1"); reg("M1", "N1"); reg("N1", "B"); reg("A", "Ap"); reg("Ap", "B"); reg("Ap", "N1");
      ["A", "B", "M", "N", "M1", "N1", "Ap"].forEach(k => pc.pt(s[k]));
      lab.A = pc.place(s.A, "`A`", 21, [0, -1]); lab.B = pc.place(s.B, "`B`", 21, [0, 1]);
      lab.M = pc.place(s.M, "`M`", 21, [0, -1]); lab.N = pc.place(s.N, "`N`", 21, [0, 1]);
      lab.M1 = pc.place(s.M1, "`M`_{1}", 21, [0, -1]); lab.N1 = pc.place(s.N1, "`N`_{1}", 21, [0, 1]);
      lab.Ap = pc.place(s.Ap, "`A`′", 21, [-1, 0]);
      const ym = (s.u0[1] + s.d0[1]) / 2; lab.river = pc.place([s.u0[0] + 34, ym], "河", 19, [1, 0], -8);
    } else {
      reg("O", "Ae", 400); reg("O", "Be", 400); reg("P", "M1"); reg("M1", "N1"); reg("N1", "P"); reg("P", "P1"); reg("P", "P2"); reg("P1", "P2"); reg("P", "M"); reg("P", "N");
      reg("P1", "M1"); reg("P2", "N1");
      ["O", "P", "P1", "P2", "M", "N", "M1", "N1"].forEach(k => pc.pt(s[k]));
      const uS = geo.unit(geo.sub(s.Ae, s.O)), nA = [uS[1], -uS[0]];   // OA 的“上方”法向（屏幕）
      lab.O = pc.place(s.O, "`O`", 21, [-1, 0.3]);
      lab.Ae = pc.place(s.Ae, "`A`", 21, uS, 5); lab.Be = pc.place(s.Be, "`B`", 21, [1, 0], 5);
      lab.P = pc.place(s.P, "`P`", 21, [1, 0]);
      lab.P1 = pc.place(s.P1, "`P`′", 21, geo.sub(s.P1, s.O)); lab.P2 = pc.place(s.P2, "`P`″", 21, [0, 1]);
      lab.M = pc.place(s.M, "`M`", 21, nA); lab.N = pc.place(s.N, "`N`", 21, [0, 1]);
      lab.M1 = pc.place(s.M1, "`M`_{1}", 21, nA); lab.N1 = pc.place(s.N1, "`N`_{1}", 21, [0, 1]);
    }
    R.lab = lab; return R;
  }

  /* 每步舞台下方的式子：[小字说明, 主式子] */
  function texts(P, R){
    const t = P.type, bv = L(R.best);
    if (t === "same" || t === "opposite"){ const q = L(R.trial(R.m.Q));
      return [[null, "在 `l` 上找一点 `P`，使 `PA` + `PB` 最小"],
        [null, null],
        t === "same" ? ["点 `A` 关于 `l` 的对称点是 `A`′", "`QA` = `QA`′，所以 `QA` + `QB` = `QA`′ + `QB`"] : ["`A`、`B` 已在 `l` 的两侧", "两点之间，线段最短：连接 `AB`"],
        t === "same" ? ["连接 `A`′`B`，交 `l` 于点 `P`", "`PA` + `PB` = `PA`′ + `PB` = `A`′`B` " + bv] : ["`AB` 交 `l` 于点 `P`", "`PA` + `PB` = `AB` " + bv],
        t === "same" ? [`在 △\`QA\`′\`B\` 中，两边之和大于第三边：${q.slice(2)} > ${bv.slice(2)}`, "`QA` + `QB` = `QA`′ + `QB` > `A`′`B` = `PA` + `PB`"]
          : [`在 △\`QAB\` 中，两边之和大于第三边：${q.slice(2)} > ${bv.slice(2)}`, "`QA` + `QB` > `AB` = `PA` + `PB`"],
        t === "same" ? ["∠1 = ∠2：`PA`、`PB` 与 `l` 的夹角相等", "`PA` + `PB` 的最小值 = `A`′`B` " + bv] : ["点 `P` 就是 `AB` 与 `l` 的交点", "`PA` + `PB` 的最小值 = `AB` " + bv]];
    }
    if (t === "bridge"){ const q = L(R.trial(R.m.M1[0]));
      return [[null, "造桥 `MN`（与河岸垂直），使 `AM` + `MN` + `NB` 最短"],
        [null, null],
        ["把 `A` 沿垂直于河岸的方向平移河宽，得 `A`′", "`AA`′ ∥ `M`_{1}`N`_{1} 且相等，所以 `AM`_{1} = `A`′`N`_{1}"],
        ["连接 `A`′`B` 交河岸于 `N`，过 `N` 造桥 `MN`", "`AM` + `MN` + `NB` = `A`′`B` + `MN` " + bv],
        [`两点之间线段最短：${q.slice(2)} > ${bv.slice(2)}`, "`AM`_{1} + `M`_{1}`N`_{1} + `N`_{1}`B` = `A`′`N`_{1} + `N`_{1}`B` + `MN` > `A`′`B` + `MN`"],
        ["四边形 `AMNA`′ 是平行四边形，`AM` ∥ `A`′`N`", "最短路径长 = `A`′`B` + `MN` " + bv]];
    }
    const q = L(R.trial(R.m.M1, R.m.N1));
    return [[null, "在 `OA`、`OB` 上各找一点 `M`、`N`，使 △`PMN` 的周长最小"],
      [null, null],
      ["作点 `P` 关于 `OA`、`OB` 的对称点 `P`′、`P`″", "`PM`_{1} = `P`′`M`_{1}，`PN`_{1} = `P`″`N`_{1}"],
      ["连接 `P`′`P`″，分别交 `OA`、`OB` 于 `M`、`N`", "△`PMN` 的周长 = `P`′`M` + `MN` + `NP`″ = `P`′`P`″ " + bv],
      [`两点之间线段最短：${q.slice(2)} > ${bv.slice(2)}`, "`PM`_{1} + `M`_{1}`N`_{1} + `N`_{1}`P` = `P`′`M`_{1} + `M`_{1}`N`_{1} + `N`_{1}`P`″ > `P`′`P`″"],
      [null, "△`PMN` 周长的最小值 = `P`′`P`″ " + bv]];
  }
  const H = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");

  return {
    id: "math-trans-shortest-path", subject: "数学", module: "图形变换", title: "最短路径问题",
    desc: "最短路径（将军饮马）四类：两点在直线同侧（作对称点）、两点在直线异侧（直接连线）、造桥选址（平移）、角内一点到角两边（作两次对称，△PMN 周长最小）。先任取一点试算，再转化成“两点之间线段最短”，并与别的点比较。",
    kps: ["最短路径问题（将军饮马）", "轴对称的应用", "两点之间线段最短", "三角形三边关系", "造桥选址（平移的应用）"],
    params: [
      { key: "type", label: "类型", values: TYPES, names: TNAME },
      { key: "a", label: "a：A 到直线的距离（角内一点时为 P 到 OA 的距离）", min: 1, max: 5, step: 0.5 },
      { key: "b", label: "b：B 到直线的距离（角内一点时为 P 到 OB 的距离）", min: 1, max: 5, step: 0.5 },
      { key: "d", label: "d：A、B 沿直线方向的距离", min: 2, max: 10, step: 0.5, optional: true },
      { key: "w", label: "w：河宽（造桥选址）", min: 1, max: 3, step: 0.5, optional: true },
      { key: "ang", label: "∠AOB（角内一点到两边）", min: 30, max: 75, step: 5, unit: "°", optional: true } ],
    presets: [
      { name: "两点在直线同侧", p: { type: "same", a: 2, b: 3, d: 6, w: 1.5, ang: 50 } },
      { name: "两点在直线异侧", p: { type: "opposite", a: 2, b: 3, d: 6, w: 1.5, ang: 50 } },
      { name: "造桥选址", p: { type: "bridge", a: 2, b: 2, d: 6, w: 1.5, ang: 50 } },
      { name: "角内一点到两边", p: { type: "angle", a: 1.5, b: 2, d: 6, w: 1.5, ang: 45 } },
      { name: "同侧：两点离直线很近", p: { type: "same", a: 1, b: 1.5, d: 9, w: 1.5, ang: 50 } },
      { name: "填错的例子（造桥没给河宽）", p: { type: "bridge", a: 2, b: 2, d: 6 }, bad: true } ],
    validate(P){
      if (P.type !== "angle" && typeof P.d !== "number") return "这个类型要给出 d（A、B 沿直线方向的距离，2 ~ 10）。";
      if (P.type === "bridge" && typeof P.w !== "number") return "造桥选址要给出 w（河宽，1 ~ 3）。";
      if (P.type === "angle" && typeof P.ang !== "number") return "角内一点到两边要给出 ang（∠AOB 的度数，30 ~ 75）。";
      return null; },
    stepNames: ["提出问题", "任取一点试", "转化", "找出最短", "与别处比较", "结论"],
    dur: [1300, 2400, 1700, 1600, 1500, 1300],
    caption(P, s){
      const R = build(P), t = P.type, bv = L(R.best);
      if (t === "same" || t === "opposite"){ const q = L(R.trial(R.m.Q));
        switch (s){
          case 0: return `${t === "same" ? "<i>A</i>、<i>B</i> 在直线 <i>l</i> 同侧" : "<i>A</i>、<i>B</i> 在直线 <i>l</i> 两侧"}，在 <i>l</i> 上找一点 <i>P</i>，使 <i>PA</i> + <i>PB</i> 最小。`;
          case 1: return `先在 <i>l</i> 上任取一点 <i>Q</i> 试试：<i>QA</i> + <i>QB</i> ${q}。<i>Q</i> 的位置变了，和也跟着变。`;
          case 2: return t === "same" ? `作 <i>A</i> 关于 <i>l</i> 的对称点 <i>A</i>′，<i>l</i> 垂直平分 <i>AA</i>′，所以 <i>QA</i> = <i>QA</i>′，问题变成 <i>QA</i>′ + <i>QB</i> 最小。`
            : `<i>A</i>、<i>B</i> 已经在 <i>l</i> 两侧，不用作对称点。<b>两点之间，线段最短</b>，连接 <i>AB</i>。`;
          case 3: return t === "same" ? `连接 <i>A</i>′<i>B</i>，与 <i>l</i> 的交点就是 <i>P</i>：<i>PA</i> + <i>PB</i> = <i>A</i>′<i>B</i> ${bv}。`
            : `<i>AB</i> 与 <i>l</i> 的交点就是 <i>P</i>：<i>PA</i> + <i>PB</i> = <i>AB</i> ${bv}。`;
          case 4: return t === "same" ? `对 <i>l</i> 上别的点 <i>Q</i>：<i>QA</i> + <i>QB</i> = <i>QA</i>′ + <i>QB</i> &gt; <i>A</i>′<i>B</i>（三角形两边之和大于第三边）。`
            : `对 <i>l</i> 上别的点 <i>Q</i>：<i>QA</i> + <i>QB</i> &gt; <i>AB</i>（三角形两边之和大于第三边）。`;
          default: return t === "same" ? `所以 <b>点 <i>P</i> 使 <i>PA</i> + <i>PB</i> 最小，最小值是 <i>A</i>′<i>B</i> ${bv}</b>。此时 ∠1 = ∠2。`
            : `所以 <b>点 <i>P</i> 使 <i>PA</i> + <i>PB</i> 最小，最小值是 <i>AB</i> ${bv}</b>。`;
        }
      }
      if (t === "bridge"){ const q = L(R.trial(R.m.M1[0]));
        switch (s){
          case 0: return `<i>A</i>、<i>B</i> 在河两岸，河宽 ${num(R.w)}。在河上造桥 <i>MN</i>（桥与河岸垂直），使 <i>A</i> 到 <i>B</i> 的路径 <i>AMNB</i> 最短。`;
          case 1: return `先任取一个位置 <i>M</i><sub>1</sub><i>N</i><sub>1</sub> 造桥试试：路径长 ${q}。桥长总是 ${num(R.w)}，只能在 <i>AM</i> + <i>NB</i> 上想办法。`;
          case 2: return `把 <i>A</i> 向河的方向平移河宽 ${num(R.w)} 到 <i>A</i>′。<i>AA</i>′ 与 <i>M</i><sub>1</sub><i>N</i><sub>1</sub> 平行且相等，所以 <i>AM</i><sub>1</sub> = <i>A</i>′<i>N</i><sub>1</sub>。`;
          case 3: return `连接 <i>A</i>′<i>B</i> 交河岸于 <i>N</i>，在 <i>N</i> 处造桥 <i>MN</i>。路径长 = <i>A</i>′<i>B</i> + <i>MN</i> ${bv}。`;
          case 4: return `别的位置：<i>AM</i><sub>1</sub> + <i>N</i><sub>1</sub><i>B</i> = <i>A</i>′<i>N</i><sub>1</sub> + <i>N</i><sub>1</sub><i>B</i> &gt; <i>A</i>′<i>B</i>，路径更长。`;
          default: return `所以<b>桥建在 <i>MN</i> 处路径最短，最短路径长 = <i>A</i>′<i>B</i> + <i>MN</i> ${bv}</b>。`;
        }
      }
      const q = L(R.trial(R.m.M1, R.m.N1));
      switch (s){
        case 0: return `点 <i>P</i> 在 ∠<i>AOB</i>（${num(P.ang)}°）内部。在 <i>OA</i>、<i>OB</i> 上各找一点 <i>M</i>、<i>N</i>，使 △<i>PMN</i> 的周长最小。`;
        case 1: return `先任取 <i>M</i><sub>1</sub>、<i>N</i><sub>1</sub> 试试：△<i>PM</i><sub>1</sub><i>N</i><sub>1</sub> 的周长 ${q}。`;
        case 2: return `作 <i>P</i> 关于 <i>OA</i>、<i>OB</i> 的对称点 <i>P</i>′、<i>P</i>″，则 <i>PM</i><sub>1</sub> = <i>P</i>′<i>M</i><sub>1</sub>，<i>PN</i><sub>1</sub> = <i>P</i>″<i>N</i><sub>1</sub>，周长变成折线 <i>P</i>′<i>M</i><sub>1</sub><i>N</i><sub>1</sub><i>P</i>″ 的长。`;
        case 3: return `连接 <i>P</i>′<i>P</i>″，交 <i>OA</i> 于 <i>M</i>、交 <i>OB</i> 于 <i>N</i>：△<i>PMN</i> 的周长 = <i>P</i>′<i>P</i>″ ${bv}。`;
        case 4: return `别的位置，周长等于折线 <i>P</i>′<i>M</i><sub>1</sub><i>N</i><sub>1</sub><i>P</i>″ 的长，<b>两点之间线段最短</b>，它大于 <i>P</i>′<i>P</i>″。`;
        default: return `所以 <b>△<i>PMN</i> 的周长最小，最小值是 <i>P</i>′<i>P</i>″ ${bv}</b>。`;
      }
    },
    draw(g, P, s, k){
      const R = build(P), { s: p, lab, m } = R, t = P.type, TX = texts(P, R);
      const v = i => vis(s, k, i), a0 = v(0), a1 = v(1), a2 = v(2), a3 = v(3), a4 = v(4), a5 = v(5);
      T(g, 24, 38, "最短路径问题：" + TNAME[TYPES.indexOf(t)], { size: 27, fill: "main", weight: 600, halo: false });
      // 淡化用 stroke-opacity / fill-opacity（整体 opacity 在黑板外观下会留下浅色方块）
      const dimS = (el, o) => { if (el && o < 1){ el.setAttribute("stroke-opacity", o); el.setAttribute("fill-opacity", o); } return el; };
      const lb = (key, txt, o = {}) => { if (lab[key]) T(g, lab[key].x, lab[key].y, txt, { size: o.size || 21, anchor: "middle", fill: o.fill || "ink", opacity: o.opacity, weight: o.weight }); };
      // 试的那一组：第 3、5 步淡一些，第 4 步（比较）重新突出
      const qo = s === 3 ? lerp(1, 0.35, a3) : s === 4 ? lerp(0.35, 1, a4) : s >= 5 ? lerp(1, 0.35, a5) : 1;
      // 下方的式子：每一步一组，后一步出现时前一步淡出
      const bottom = () => TX.forEach((x, i) => { const o = v(i) * (1 - v(i + 1)); if (o <= 0) return;
        if (x[0]) T(g, 480, 510, x[0], { size: 20, anchor: "middle", fill: "aux", opacity: sub(o, 0.3, 0.8) });
        if (x[1]) T(g, 480, 550, x[1], { size: x[1].length > 60 ? 22 : 25, anchor: "middle", fill: i === 0 ? "ink" : i >= 3 ? "ok" : "key", weight: 600, opacity: sub(o, 0.3, 0.8) }); });

      if (t === "same" || t === "opposite"){
        seg(g, p.l0, p.l1, { width: 2.6, progress: ease(sub(a0, 0, 0.4)) });
        lb("l", "`l`", { opacity: sub(a0, 0.3, 0.5) });
        // 第 2 步：试一点 Q（滑过去）
        if (a1 > 0){
          const x = lerp(m.Qs[0], m.Q[0], ease(sub(a1, 0.1, 0.9))), q = R.f.P([x, 0]);
          dimS(seg(g, p.A, q, { color: "main", width: 3 }), qo); dimS(seg(g, p.B, q, { color: "main", width: 3 }), qo);
          dimS(dot(g, q, { r: 5.5, color: "main" }), qo);
          if (s === 1){ T(g, 480, 550, "`QA` + `QB` " + L(R.trial([x, 0])), { size: 26, anchor: "middle", fill: "main", weight: 600 }); }
          if (a1 >= 1 || s > 1) lb("Q", "`Q`", { fill: "main", opacity: qo });
        }
        // 第 3 步：同侧作对称点 / 异侧连 AB
        if (a2 > 0){
          if (t === "same"){
            seg(g, p.A, p.Ap, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a2, 0, 0.4)) });
            const ft = R.f.P([0, 0]);
            if (a2 > 0.4){ rightAngle(g, p.A, ft, p.l1, { color: "aux", opacity: sub(a2, 0.4, 0.6) }); tick(g, p.A, ft, 1, { color: "aux", opacity: sub(a2, 0.4, 0.6) }); tick(g, ft, p.Ap, 1, { color: "aux", opacity: sub(a2, 0.4, 0.6) }); }
            dot(g, p.Ap, { r: 5 * easeOut(sub(a2, 0.35, 0.55)), color: "ink" }); lb("Ap", "`A`′", { opacity: sub(a2, 0.4, 0.6) });
            dimS(seg(g, R.f.P(m.Q), p.Ap, { color: "main", width: 2.4, dash: "7 6", progress: ease(sub(a2, 0.6, 1)) }), qo);
          } else seg(g, p.A, p.B, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a2, 0.1, 0.8)) });
        }
        // 第 4 步：找到 P
        if (a3 > 0){
          if (t === "same") seg(g, p.Ap, p.B, { color: "key", width: 2.4, progress: ease(sub(a3, 0, 0.5)) });
          seg(g, p.P, p.A, { color: "ok", width: 3.6, progress: ease(sub(a3, 0.5, 0.85)) });
          seg(g, p.P, p.B, { color: "ok", width: 3.6, progress: ease(sub(a3, 0.5, 0.85)) });
        }
        // 第 5 步：比较——三角形 QA′B（或 QAB）
        if (a4 > 0 && a5 < 1){ const tri = t === "same" ? [R.f.P(m.Q), p.Ap, p.B] : [R.f.P(m.Q), p.A, p.B];
          poly(g, tri, { stroke: "none", fill: "mainS", fillOpacity: 0.6 * a4 * (1 - a5) }); }
        // 第 6 步：∠1 = ∠2
        if (a5 > 0 && t === "same"){
          const ag = geo.angle(p.l0, p.P, p.A), ar = ag < 20 ? 62 : ag < 35 ? 44 : 30;   // 角越小，弧画得越远，“1”“2”才放得下
          angleMark(g, p.l0, p.P, p.A, { r: ar, color: "key", label: "1", labelSize: 17, progress: sub(a5, 0, 0.6) });
          angleMark(g, p.B, p.P, p.l1, { r: ar, color: "key", label: "2", labelSize: 17, progress: sub(a5, 0.3, 0.9) });
        }
        if (a3 > 0){ dot(g, p.P, { r: 6 * easeOut(sub(a3, 0.4, 0.6)), color: "ok" }); if (s === 3) pulse(g, p.P, sub(a3, 0.4, 1), "ok", 7); if (s === 5) pulse(g, p.P, a5, "ok", 7);
          lb("P", "`P`", { fill: "ok", weight: 600, opacity: sub(a3, 0.5, 0.7) }); }
        [["A", "`A`"], ["B", "`B`"]].forEach(([kk, tx]) => { dot(g, p[kk], { r: 5, opacity: sub(a0, 0.3, 0.6) }); lb(kk, tx, { opacity: sub(a0, 0.4, 0.7) }); });
      } else if (t === "bridge"){
        // 河
        poly(g, [p.u0, p.u1, p.d1, p.d0], { stroke: "none", fill: "liquid", fillOpacity: 0.55 * sub(a0, 0, 0.4) });
        seg(g, p.u0, p.u1, { width: 2.6, progress: ease(sub(a0, 0, 0.4)) }); seg(g, p.d0, p.d1, { width: 2.6, progress: ease(sub(a0, 0, 0.4)) });
        lb("river", "河", { size: 19, fill: "aux", opacity: sub(a0, 0.3, 0.6) });
        if (a1 > 0){
          const x = lerp(m.Xs, m.M1[0], ease(sub(a1, 0.1, 0.9))), M1 = R.f.P([x, 0]), N1 = R.f.P([x, -R.w]);
          dimS(seg(g, p.A, M1, { color: "main", width: 3 }), qo); dimS(seg(g, M1, N1, { color: "main", width: 4.5 }), qo); dimS(seg(g, N1, p.B, { color: "main", width: 3 }), qo);
          dimS(dot(g, M1, { r: 4.5, color: "main" }), qo); dimS(dot(g, N1, { r: 4.5, color: "main" }), qo);
          if (s === 1) T(g, 480, 550, "`AM`_{1} + `M`_{1}`N`_{1} + `N`_{1}`B` " + L(R.trial(x)), { size: 26, anchor: "middle", fill: "main", weight: 600 });
          if (a1 >= 1 || s > 1){ lb("M1", "`M`_{1}", { fill: "main", opacity: qo }); lb("N1", "`N`_{1}", { fill: "main", opacity: qo }); }
        }
        if (a2 > 0){
          const e = ease(sub(a2, 0, 0.45)); if (e > 0) arrow(g, p.A[0], p.A[1], lerp(p.A[0], p.Ap[0], e), lerp(p.A[1], p.Ap[1], e), "key", 2.6, { head: 11 });
          dot(g, p.Ap, { r: 5 * easeOut(sub(a2, 0.4, 0.6)) }); lb("Ap", "`A`′", { opacity: sub(a2, 0.4, 0.6) });
          dimS(seg(g, p.Ap, R.f.P(m.N1), { color: "main", width: 2.4, dash: "7 6", progress: ease(sub(a2, 0.55, 1)) }), qo);
          if (a2 > 0.9){ tick(g, p.A, p.Ap, 1, { color: "key", opacity: sub(a2, 0.9, 1) }); tick(g, R.f.P(m.M1), R.f.P(m.N1), 1, { color: "key", opacity: sub(a2, 0.9, 1) * qo }); }
        }
        if (a3 > 0){
          seg(g, p.Ap, p.B, { color: "key", width: 2.4, progress: ease(sub(a3, 0, 0.45)) });
          seg(g, p.A, p.M, { color: "ok", width: 3.6, progress: ease(sub(a3, 0.45, 0.75)) });
          seg(g, p.M, p.N, { color: "ok", width: 5, progress: ease(sub(a3, 0.45, 0.75)) });
          seg(g, p.N, p.B, { color: "ok", width: 3.6, progress: ease(sub(a3, 0.45, 0.75)) });
        }
        if (a4 > 0 && a5 < 1) poly(g, [R.f.P(m.N1), p.Ap, p.B], { stroke: "none", fill: "mainS", fillOpacity: 0.6 * a4 * (1 - a5) });
        if (a5 > 0) poly(g, [p.A, p.M, p.N, p.Ap], { stroke: "none", fill: "okS", fillOpacity: 0.75 * a5 });
        if (a3 > 0){ [p.M, p.N].forEach(q => dot(g, q, { r: 5.5 * easeOut(sub(a3, 0.4, 0.6)), color: "ok" })); if (s === 3) pulse(g, p.N, sub(a3, 0.3, 1), "ok", 7);
          lb("M", "`M`", { fill: "ok", weight: 600, opacity: sub(a3, 0.5, 0.7) }); lb("N", "`N`", { fill: "ok", weight: 600, opacity: sub(a3, 0.5, 0.7) }); }
        [["A", "`A`"], ["B", "`B`"]].forEach(([kk, tx]) => { dot(g, p[kk], { r: 5, opacity: sub(a0, 0.3, 0.6) }); lb(kk, tx, { opacity: sub(a0, 0.4, 0.7) }); });
      } else {
        seg(g, p.O, p.Ae, { width: 2.6, progress: ease(sub(a0, 0, 0.4)) }); seg(g, p.O, p.Be, { width: 2.6, progress: ease(sub(a0, 0, 0.4)) });
        lb("O", "`O`", { opacity: sub(a0, 0.3, 0.5) }); lb("Ae", "`A`", { opacity: sub(a0, 0.3, 0.5) }); lb("Be", "`B`", { opacity: sub(a0, 0.3, 0.5) });
        if (a0 > 0) angleMark(g, p.Be, p.O, p.Ae, { r: 30, color: "aux", fill: "soft", label: num(P.ang) + "°", labelSize: 16, progress: sub(a0, 0.3, 0.7) });
        if (a1 > 0){
          const e = ease(sub(a1, 0.1, 0.9)), M1 = R.f.P(geo.mul(m.M, lerp(m.fM > 1 ? 0.35 : 1.2, m.fM, e))), N1 = R.f.P(geo.mul(m.N, lerp(m.fN > 1 ? 0.35 : 1.2, m.fN, e)));
          dimS(poly(g, [p.P, M1, N1], { stroke: "main", width: 3 }), qo);
          dimS(dot(g, M1, { r: 4.5, color: "main" }), qo); dimS(dot(g, N1, { r: 4.5, color: "main" }), qo);
          if (s === 1) T(g, 480, 550, "△`PM`_{1}`N`_{1} 的周长 " + L(R.trial(geo.mul(m.M, lerp(m.fM > 1 ? 0.35 : 1.2, m.fM, e)), geo.mul(m.N, lerp(m.fN > 1 ? 0.35 : 1.2, m.fN, e)))), { size: 26, anchor: "middle", fill: "main", weight: 600 });
          if (a1 >= 1 || s > 1){ lb("M1", "`M`_{1}", { fill: "main", opacity: qo }); lb("N1", "`N`_{1}", { fill: "main", opacity: qo }); }
        }
        if (a2 > 0){
          const F1 = R.f.P(m.F1), F2 = R.f.P(m.F2), o1 = sub(a2, 0, 0.35), o2 = sub(a2, 0.2, 0.55);
          seg(g, p.P, p.P1, { color: "aux", width: 2.2, dash: true, progress: ease(o1) }); seg(g, p.P, p.P2, { color: "aux", width: 2.2, dash: true, progress: ease(o2) });
          if (o1 >= 1) rightAngle(g, p.P, F1, p.O, { color: "aux" }); if (o2 >= 1) rightAngle(g, p.P, F2, p.Be, { color: "aux" });
          dot(g, p.P1, { r: 5 * easeOut(sub(a2, 0.3, 0.45)) }); dot(g, p.P2, { r: 5 * easeOut(sub(a2, 0.5, 0.65)) });
          lb("P1", "`P`′", { opacity: sub(a2, 0.35, 0.5) }); lb("P2", "`P`″", { opacity: sub(a2, 0.55, 0.7) });
          dimS(seg(g, p.M1, p.P1, { color: "main", width: 2.4, dash: "7 6", progress: ease(sub(a2, 0.65, 1)) }), qo);
          dimS(seg(g, p.N1, p.P2, { color: "main", width: 2.4, dash: "7 6", progress: ease(sub(a2, 0.65, 1)) }), qo);
        }
        if (a3 > 0){
          seg(g, p.P1, p.P2, { color: "key", width: 2.4, progress: ease(sub(a3, 0, 0.45)) });
          const e = ease(sub(a3, 0.45, 0.8));
          if (a5 > 0) poly(g, [p.P, p.M, p.N], { stroke: "none", fill: "okS", fillOpacity: 0.8 * a5 });
          seg(g, p.P, p.M, { color: "ok", width: 3.6, progress: e }); seg(g, p.M, p.N, { color: "ok", width: 3.6, progress: e }); seg(g, p.P, p.N, { color: "ok", width: 3.6, progress: e });
        }
        if (a4 > 0 && a5 < 1) poly(g, [p.P1, p.M1, p.N1, p.P2], { close: false, stroke: "main", width: 3.4, opacity: a4 * (1 - a5) });
        if (a3 > 0){ [p.M, p.N].forEach(q => dot(g, q, { r: 5.5 * easeOut(sub(a3, 0.4, 0.6)), color: "ok" }));
          lb("M", "`M`", { fill: "ok", weight: 600, opacity: sub(a3, 0.5, 0.7) }); lb("N", "`N`", { fill: "ok", weight: 600, opacity: sub(a3, 0.5, 0.7) }); }
        if (s === 5) pulse(g, p.P, a5, "ok", 7);
        dot(g, p.P, { r: 5, opacity: sub(a0, 0.4, 0.7) }); lb("P", "`P`", { opacity: sub(a0, 0.5, 0.8) });
      }
      bottom();
    }
  };
})());
