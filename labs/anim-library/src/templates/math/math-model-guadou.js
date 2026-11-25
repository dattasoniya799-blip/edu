/* 瓜豆原理（主从联动）：Q 由 P 绕定点 A 旋转 α、再按 AQ = k·AP 缩放得到；P 在直线（圆）上 → Q 也在直线（圆）上 → 确定从动轨迹 → 求最值 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, geo, seg, dot, circle, arc, poly, angleMark, rightAngle, pulse, fitPoints, lerp, clamp, sqrtH, fracH } = JY;
  const BOX = [90, 84, 870, 462], LBOX = [170, 120, 790, 420], DB = [44, 66, 916, 482], BND = [24, 56, 936, 486], END = "⁠";
  const TRK = ["line", "circle"], TNAME = ["主动点在直线上", "主动点在圆上"];

  /* ---------- 局部小工具 ---------- */
  function textW(s, size){ let w = 0;
    for (const ch of String(s).replace(/√\{/g, "√").replace(/`|_\{|\^\{|\}/g, "")){ const c = ch.codePointAt(0);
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
      circ(c, r, wt = 300){ let prev = null; for (let i = 0; i <= 48; i++){ const a = i / 48 * 2 * Math.PI, p = [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; if (prev) segs.push([prev, p, wt]); prev = p; } },
      place(p, text, size, pref, d0 = 7){
        const w = textW(text, size) + 2, h = size * 0.84, pu = geo.unit(pref || [0, -1]); let best = null;
        for (let i = 0; i < 24; i++){ const an = i * Math.PI / 12, u = [Math.cos(an), Math.sin(an)];
          const ext = Math.min(Math.abs(u[0]) > 1e-6 ? w / 2 / Math.abs(u[0]) : 1e9, Math.abs(u[1]) > 1e-6 ? h / 2 / Math.abs(u[1]) : 1e9);
          for (const extra of [0, 7, 15, 26]){ const d = d0 + extra + ext, c = [p[0] + u[0] * d, p[1] + u[1] * d], r = [c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2];
            const sc = pen(r) + (1 - geo.dot(u, pu)) * 22 + extra * 1.6; if (!best || sc < best.sc) best = { sc, c, r }; } }
        rects.push(best.r); return { x: best.c[0], y: best.c[1] + size * 0.35 }; } };
  }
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
  const gcd = (a, b) => { while (b){ [a, b] = [b, a % b]; } return a; };
  function surd(v){
    if (Math.abs(v) < 1e-9) return { s: "0", h: "0", rat: true };
    for (const d of [1, 2, 3, 4, 6]){
      const N = (v * d) * (v * d), n = Math.round(N);
      if (n > 0 && n <= 5000 && Math.abs(N - n) < 1e-6){
        let k = 1, m = n; for (let q = 2; q * q <= m; q++) while (m % (q * q) === 0){ m /= q * q; k *= q; }
        const g0 = gcd(k, d), K = k / g0, D = d / g0;
        if (m === 1) return D === 1 || D === 2 || D === 4 ? { s: num(v), h: num(v), rat: true } : { s: K + "/" + D, h: fracH(K, D), rat: true };
        const cs = (K === 1 ? "" : K) + "√{" + m + "}", ch = (K === 1 ? "" : K) + sqrtH(m);
        return D === 1 ? { s: cs, h: ch } : { s: cs + "/" + D, h: fracH(ch, D) };
      }
    }
    return null;
  }
  function opVal(x, y, op){
    const v = op === "+" ? x + y : x - y, sx = surd(x), sy = surd(y), sv = surd(v), o = op === "+" ? " + " : " − ";
    if (sx && sy && sx.rat && sy.rat) return { s: "= " + (sv ? sv.s : num(v)), h: "= " + (sv ? sv.h : num(v)) };
    if (sv) return { s: "= " + sv.s, h: "= " + sv.h };
    if (sx && sy) return { s: "= " + sx.s + o + sy.s + " ≈ " + num(v), h: "= " + sx.h + o + sy.h + " ≈ " + num(v) };
    return { s: "≈ " + num(v), h: "≈ " + num(v) };
  }
  const valS = v => { const q = surd(v); return q ? "= " + q.s : "≈ " + num(v); };
  const valH = v => { const q = surd(v); return q ? "= " + q.h : "≈ " + num(v); };
  const kS = k => num(k);

  /* ---------- 计算（数学坐标，y 向上；旋转为逆时针） ---------- */
  function core(P){
    const tr = P.track, al = P.alpha, k = P.k, d = P.d, ar = geo.rad(al), m = {};
    const Rt = p => geo.add(m.A, geo.mul(geo.rot(geo.sub(p, m.A), [0, 0], ar), k));          // P → Q
    const Ri = q => geo.add(m.A, geo.mul(geo.rot(geo.sub(q, m.A), [0, 0], -ar), 1 / k));      // Q → P
    const c = { tr, al, k, d, m, Rt, Ri };
    if (tr === "line"){
      const b = P.b == null ? 0 : P.b;
      m.A = [0, d]; m.H = [0, 0]; m.B = [b, 0]; m.Hp = Rt(m.H);
      c.dir = [Math.cos(ar), Math.sin(ar)];
      m.Q0 = geo.foot(m.B, m.Hp, geo.add(m.Hp, c.dir)); m.P0 = Ri(m.Q0);
      c.min = geo.dist(m.B, m.Q0); c.b = b;
      c.tP0 = m.P0[0];
    } else {
      const r = P.r == null ? 1.5 : P.r; c.r = r;
      m.O = [0, 0]; m.A = [-d, 0]; m.Op = Rt(m.O); c.rq = k * r;
      const oo = geo.dist(m.O, m.Op); c.oo = oo;
      const u = oo > 1e-9 ? geo.unit(geo.sub(m.O, m.Op)) : [1, 0];
      m.Q0 = geo.add(m.Op, geo.mul(u, c.rq)); m.Q1 = geo.sub(m.Op, geo.mul(u, c.rq));
      m.P0 = Ri(m.Q0); m.P1 = Ri(m.Q1);
      c.min = Math.abs(oo - c.rq); c.max = oo + c.rq; c.inside = oo < c.rq;
    }
    return c;
  }
  function check(P){
    if (P.alpha === 0 && Math.abs(P.k - 1) < 1e-9) return "α = 0 且 k = 1 时 Q 与 P 重合，没有主从之分。请改变旋转角 α 或比 k。";
    if (P.track === "line"){
      if (typeof P.b !== "number") return "主动点在直线上时要给出 b（定点 B 在直线 l 上的位置：B 到垂足 H 的有向距离，−4 ~ 4）。";
      if (Math.abs(P.b) < 0.4) return "b = 0 时点 B 与垂足 H 重合，请让 B 离开 H（b 取 −4 ~ 4 中不为 0 的数）。";
      const c = core(P); if (c.min < 0.3) return `点 B 恰好（几乎）在 Q 的轨迹上，BQ 的最小值是 0，画不出“垂线段”。请换一个 b。`;
    } else {
      if (typeof P.r !== "number") return "主动点在圆上时要给出 r（⊙O 的半径，1 ~ 2.5）。";
      if (P.d < P.r + 0.5) return `A 到圆心的距离 d = ${num(P.d)} 应比半径 r = ${num(P.r)} 至少大 0.5，让定点 A 在 ⊙O 外。请加大 d 或减小 r。`;
      const c = core(P); if (c.oo < 0.3) return "从动圆的圆心 O′ 和 O 几乎重合，OQ 处处相等，没有最值可求。请改变 α 或 k。";
      if (c.min < 0.3) return "点 O 恰好（几乎）在 Q 的轨迹上，OQ 的最小值是 0，画不清楚。请改变 α、k 或 d。";
    }
    return null;
  }

  function build(P){
    const c = core(P), { tr, m, Rt, k } = c;
    let fitPts = [m.A, m.P0, m.Q0], tA = 0, tB = 0;
    const ptAt = tr === "line" ? (t => [t, 0]) : (ph => [c.r * Math.cos(ph), c.r * Math.sin(ph)]);
    if (tr === "line") fitPts.push(m.H, m.B, m.Hp, [-1.5, 0], [1.5, 0]);
    else fitPts.push([-c.r, -c.r], [c.r, c.r], geo.add(m.Op, [-c.rq, -c.rq]), geo.add(m.Op, [c.rq, c.rq]), m.Q1);
    const f = fitPoints(fitPts, tr === "line" ? LBOX : BOX, { maxU: tr === "line" ? 70 : 80 }), s = {};
    for (const key in m) s[key] = f.P(m[key]);
    if (tr === "line"){   // P、Q 都留在画面里的那一段 t
      const inb = q => q[0] > DB[0] + 30 && q[0] < DB[2] - 30 && q[1] > DB[1] + 30 && q[1] < DB[3] - 30;
      const ok = t => inb(f.P([t, 0])) && inb(f.P(Rt([t, 0])));
      tA = tB = c.tP0; while (ok(tA - 0.05) && tA > -60) tA -= 0.05; while (ok(tB + 0.05) && tB < 60) tB += 0.05;
    }
    const T0 = (tB - tA) / 2, TM = (tA + tB) / 2;
    // 选一个“任意位置”的 P
    let best = null;
    const avoid = tr === "line" ? [m.H, m.B, m.P0, m.Q0, m.Hp, m.A] : [m.P0, m.Q0, m.P1, m.Q1, m.A, m.Op, m.O];
    if (tr === "line"){ const X = geo.inter(m.H, [1, 0], m.Hp, geo.add(m.Hp, c.dir)); if (X) avoid.push(X); }
    const cands = []; if (tr === "line") for (let t = tA + 0.15 * T0; t <= tB - 0.15 * T0; t += 0.05) cands.push(t); else for (let i = 0; i < 72; i++) cands.push(i / 72 * 2 * Math.PI);
    for (const x of cands){ const p = ptAt(x), q = Rt(p); let sc = Math.min(...avoid.map(z => Math.min(geo.dist(z, p), geo.dist(z, q)))) * f.u;
      sc = Math.min(sc, geo.dist(p, q) * f.u * 0.8, geo.dist(m.A, p) * f.u * 0.7);
      if (!best || sc > best.sc) best = { sc, x }; }
    const xs = best.x; m.P = ptAt(xs); m.Q = Rt(m.P); s.P = f.P(m.P); s.Q = f.P(m.Q);
    const x0 = tr === "line" ? c.tP0 : Math.atan2(m.P0[1], m.P0[0]);
    // 两个“影子”三角形（第 3 步）
    const sg = xs > TM ? -1 : 1, ghosts = tr === "line" ? [xs + sg * T0 * 0.45, xs + sg * T0 * 0.9] : [xs + 2.1, xs + 4.2];
    // 直线：画到画面边上
    if (tr === "line"){ const e1 = JY.extend(s.H, geo.add(s.H, [1, 0]), DB), e2 = JY.extend(s.Hp, f.P(geo.add(m.Hp, c.dir)), DB);
      [s.L0, s.L1] = e1[0][0] < e1[1][0] ? e1 : [e1[1], e1[0]]; [s.M0, s.M1] = e2; }
    const Rp = (c.r || 0) * f.u, Rq = (c.rq || 0) * f.u;
    // ---- 标注位置 ----
    const pc = makePlacer(BND), lab = {};
    if (tr === "line"){ pc.seg(s.L0, s.L1, 400); pc.seg(s.M0, s.M1, 400); pc.seg(s.A, s.H, 250); pc.seg(s.A, s.Hp, 250); pc.seg(s.B, s.Q0, 300);
      ["A", "H", "B", "Hp", "Q0", "P0"].forEach(key => pc.pt(s[key])); }
    else { pc.circ(s.O, Rp, 400); pc.circ(s.Op, Rq, 400); pc.seg(s.A, s.O, 250); pc.seg(s.A, s.Op, 250); pc.seg(s.Q1, s.O, 300); pc.seg(s.Q1, s.Q0, 300);
      ["A", "O", "Op", "Q0", "P0"].forEach(key => pc.pt(s[key])); }
    pc.seg(s.A, s.P, 300); pc.seg(s.A, s.Q, 300); pc.seg(s.P, s.Q, 200); pc.seg(s.A, s.P0, 300); pc.seg(s.A, s.Q0, 300); pc.seg(s.P0, s.Q0, 200);
    pc.pt(s.P); pc.pt(s.Q);
    const bis = (p, q) => geo.unit(geo.add(geo.unit(geo.sub(p, s.A)), geo.unit(geo.sub(q, s.A))));
    if (c.al > 0 && c.al < 180){ const z = geo.add(s.A, geo.mul(bis(s.P, s.Q), 36)); pc.rect([z[0] - 20, z[1] - 11, z[0] + 20, z[1] + 11]); }
    const G = geo.centroid([s.A, s.P, s.Q]);
    lab.A = pc.place(s.A, "`A`", 21, tr === "line" ? [0, -1] : [-1, 0]);
    if (tr === "line"){
      lab.H = pc.place(s.H, "`H`", 20, [0, 1]); lab.B = pc.place(s.B, "`B`", 21, [0, 1]); lab.Hp = pc.place(s.Hp, "`H`′", 20, geo.sub(s.Hp, s.A));
      const e0 = s.L1[0] > s.L0[0] ? s.L1 : s.L0; lab.l = pc.place([e0[0] - 6, e0[1]], "`l`", 21, [0, -1], 4);
      const ends = [s.M0, s.M1].sort((p, q) => (p[1] - q[1]) || (q[0] - p[0])); lab.lp = pc.place(geo.lerp(ends[0], ends[1], 0.06), "`l`′", 21, [1, 0], 6);
    } else {
      lab.O = pc.place(s.O, "`O`", 20, [0, 1]); lab.Op = pc.place(s.Op, "`O`′", 20, geo.sub(s.Op, s.A));
    }
    lab.Q0 = pc.place(s.Q0, "`Q`_{0}", 21, tr === "line" ? geo.sub(s.Q0, s.B) : geo.sub(s.Q0, s.Op));
    lab.P0 = pc.place(s.P0, "`P`_{0}", 21, tr === "line" ? [0, 1] : geo.sub(s.P0, s.O));
    lab.P = pc.place(s.P, "`P`", 21, tr === "line" ? [0, 1] : geo.sub(s.P, s.O));
    lab.Q = pc.place(s.Q, "`Q`", 21, tr === "line" ? geo.sub(s.Q, G) : geo.sub(s.Q, s.Op));
    return { ...c, f, s, xs, x0, ptAt, ghosts, tA, tB, Rp, Rq, lab };
  }

  function texts(P, B){
    const { tr, al, k, min } = B, kk = kS(k);
    const rel = al === 0 ? (k === 0.5 ? "`Q` 是 `AP` 的中点" : `\`Q\` 在射线 \`AP\` 上，\`AQ\` = ${kk}\`AP\``)
      : `∠\`PAQ\` = ${num(al)}°，\`AQ\` = ${k === 1 ? "" : kk}\`AP\``;
    const ms = valS(min);
    if (tr === "line") return [[null, rel], [null, null], ["所有的 △`APQ` 都相似（形状相同）", "`P` 在直线上，`Q` 也在直线上"],
      [`\`P\` 在 \`H\` 时 \`Q\` 在 \`H\`′：\`AH\`′ = ${k === 1 ? "" : kk}\`AH\` = ${num(k * B.d)}，\`AH\`′ ⊥ \`l\`′`, "过 `H`′ 作 `AH`′ 的垂线，就是 `Q` 的轨迹 `l`′"],
      ["垂线段最短：过 `B` 作 `BQ`_{0} ⊥ `l`′", "`BQ` 的最小值 = `BQ`_{0} " + ms],
      ["此时 `P` 在 `P`_{0} 处（`P`_{0} 旋转缩放后正好到 `Q`_{0}）", "`BQ` 的最小值 = `BQ`_{0} " + ms]];
    const mn = B.inside ? opVal(B.rq, B.oo, "-") : opVal(B.oo, B.rq, "-"), mx = opVal(B.oo, B.rq, "+");
    return [[null, rel], [null, null], ["所有的 △`APQ` 都相似（形状相同）", "`P` 在圆上，`Q` 也在圆上"],
      [al === 0 && k === 0.5 ? "圆心同样变换：`O`′ 是 `AO` 的中点" : `圆心同样变换：${al === 0 ? "" : `∠\`OAO\`′ = ${num(al)}°，`}\`AO\`′ = ${k === 1 ? "" : kk}\`AO\``, `半径 \`r\`′ = ${k === 1 ? "`r`" : kk + " × " + num(B.r)} = ${num(B.rq)}，\`OO\`′ ${valS(B.oo)}`],
      ["`O`、`O`′ 连线与 ⊙`O`′ 交于 `Q`_{0}", "`OQ` 的最小值 = `OQ`_{0} = " + (B.inside ? "`r`′ − `OO`′ " : "`OO`′ − `r`′ ") + mn.s],
      ["`OQ` 的最大值 = `OO`′ + `r`′ " + mx.s, "`OQ` 的最小值 = `OQ`_{0} " + mn.s]];
  }

  return {
    id: "math-model-guadou", subject: "数学", module: "几何模型", title: "瓜豆原理（主从联动）",
    desc: "瓜豆原理（主从联动、旋转相似）：定点 A，主动点 P 在直线或圆上运动，从动点 Q 由 P 绕 A 旋转 α 并使 AQ = k·AP 得到（如以 AP 为边作等边三角形、等腰直角三角形，或取 AP 的中点）。演示 Q 的轨迹与 P 的轨迹形状相同、怎样确定从动轨迹，并求 BQ（直线）或 OQ（圆）的最值。",
    kps: ["瓜豆原理（主从联动）", "旋转相似（手拉手模型）", "动点轨迹问题", "垂线段最短", "点到圆上点的最值"],
    params: [
      { key: "track", label: "主动点 P 的轨迹", values: TRK, names: ["直线", "圆"] },
      { key: "alpha", label: "α：∠PAQ（逆时针旋转角）", min: 0, max: 180, step: 15, unit: "°" },
      { key: "k", label: "k：AQ ÷ AP", min: 0.5, max: 2, step: 0.25 },
      { key: "d", label: "d：A 到直线 l 的距离（直线）/ A 到圆心 O 的距离（圆）", min: 2, max: 5, step: 0.5 },
      { key: "r", label: "r：⊙O 的半径（圆）", min: 1, max: 2.5, step: 0.5, optional: true },
      { key: "b", label: "b：定点 B 在 l 上到垂足 H 的有向距离（直线，向右为正）", min: -4, max: 4, step: 0.5, optional: true } ],
    presets: [
      { name: "直线 · 等边三角形（60°）", p: { track: "line", alpha: 60, k: 1, d: 3, b: -2, r: 1.5 } },
      { name: "圆 · 等腰直角三角形（90°）", p: { track: "circle", alpha: 90, k: 1, d: 4, r: 1.5, b: 0 } },
      { name: "圆 · 取 AP 中点（k = 0.5）", p: { track: "circle", alpha: 0, k: 0.5, d: 4, r: 2, b: 0 } },
      { name: "直线 · 旋转 90° 并放大 2 倍", p: { track: "line", alpha: 90, k: 2, d: 2, b: -3, r: 1.5 } },
      { name: "直线 · 钝角 120°", p: { track: "line", alpha: 120, k: 1, d: 2.5, b: 3, r: 1.5 } },
      { name: "填错的例子（A 在圆内）", p: { track: "circle", alpha: 60, k: 1, d: 2, r: 2.5 }, bad: true } ],
    validate: check,
    stepNames: ["三点关系", "主从联动", "轨迹形状相同", "确定从动轨迹", "求最值", "结论"],
    dur: [1300, 3400, 1700, 1900, 1600, 1600],
    caption(P, s){
      const B = build(P), { tr, al, k } = B, kk = kS(k), ln = tr === "line";
      const rel = al === 0 ? (k === 0.5 ? "<i>Q</i> 是 <i>AP</i> 的中点" : `<i>Q</i> 在射线 <i>AP</i> 上且 <i>AQ</i> = ${kk}<i>AP</i>`) : `∠<i>PAQ</i> = ${num(al)}°，<i>AQ</i> = ${k === 1 ? "" : kk}<i>AP</i>`;
      const mn = B.inside ? opVal(B.rq, B.oo, "-") : opVal(B.oo, B.rq, "-");
      switch (s){
        case 0: return `定点 <i>A</i>，<i>P</i> 在${ln ? "直线 <i>l</i>" : " ⊙<i>O</i> "}上运动，${rel}。<i>P</i> 是主动点，<i>Q</i> 是从动点。`;
        case 1: return `让 <i>P</i> 在${ln ? "直线上来回" : "圆上转一圈"}，<i>Q</i> 跟着动。△<i>APQ</i> 的形状始终不变，看 <i>Q</i> 走出的路线。`;
        case 2: return `△<i>APQ</i> 都相似，<i>Q</i> 就是 <i>P</i> ${al === 0 ? "以 <i>A</i> 为中心" : `绕 <i>A</i> 转 ${num(al)}°`}${k === 1 ? "（长度不变）" : `、到 <i>A</i> 的距离变为 ${kk} 倍`}。<b>主动点在${ln ? "直线" : "圆"}上，从动点也在${ln ? "直线" : "圆"}上</b>。`;
        case 3: return ln ? `取特殊位置：<i>P</i> 在垂足 <i>H</i> 时，<i>Q</i> 在 <i>H</i>′，且 ∠<i>AH</i>′<i>Q</i> = ∠<i>AHP</i> = 90°。过 <i>H</i>′ 作 <i>AH</i>′ 的垂线就是 <i>l</i>′。`
          : `圆心同样变换：${al === 0 ? "" : `把 <i>O</i> 绕 <i>A</i> 转 ${num(al)}°，`}<i>AO</i>′ = ${k === 1 ? "" : kk}<i>AO</i>，得圆心 <i>O</i>′；半径 <i>r</i>′ = ${k === 1 ? "<i>r</i>" : kk + " × " + num(B.r)} = ${num(B.rq)}。`;
        case 4: return ln ? `<b>垂线段最短</b>：过 <i>B</i> 作 <i>BQ</i><sub>0</sub> ⊥ <i>l</i>′，<i>BQ</i> 的最小值是 <i>BQ</i><sub>0</sub> ${valH(B.min)}。`
          : `连接 <i>OO</i>′（<i>OO</i>′ ${valH(B.oo)}），与 ⊙<i>O</i>′ 交于 <i>Q</i><sub>0</sub>，<i>OQ</i> 的最小值是 <i>OQ</i><sub>0</sub> ${mn.h}。`;
        default: return ln ? `<i>P</i> 运动到 <i>P</i><sub>0</sub> 时，<i>Q</i> 正好到 <i>Q</i><sub>0</sub>。<b><i>BQ</i> 的最小值 ${valH(B.min)}</b>。`
          : `<i>P</i> 运动到 <i>P</i><sub>0</sub> 时，<i>Q</i> 到 <i>Q</i><sub>0</sub>。<b><i>OQ</i> 的最小值 ${mn.h}</b>，最大值 ${opVal(B.oo, B.rq, "+").h}。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { tr, s: p, lab, f, Rt } = B, TX = texts(P, B), ln = tr === "line", ar = geo.rad(B.al);
      const v = i => vis(s, k, i), a0 = v(0), a1 = v(1), a2 = v(2), a3 = v(3), a4 = v(4), a5 = v(5);
      T(g, 24, 38, "瓜豆原理：" + TNAME[TRK.indexOf(tr)], { size: 27, fill: "main", weight: 600, halo: false });
      const lb = (key, txt, o = {}) => { if (lab[key] && (o.opacity == null || o.opacity > 0)) T(g, lab[key].x, lab[key].y, txt, { size: o.size || 21, anchor: "middle", fill: o.fill || "ink", opacity: o.opacity, weight: o.weight }); };
      const bottom = () => TX.forEach((x, i) => { const o = v(i) * (1 - v(i + 1)); if (o <= 0) return;
        if (x[0]) RT(g, 480, 512, x[0], { size: 20, anchor: "middle", fill: "aux", opacity: sub(o, 0.3, 0.8) });
        if (x[1]) RT(g, 480, 552, x[1], { size: x[1].length > 44 ? 23 : 25, anchor: "middle", fill: i === 0 ? "ink" : i >= 4 ? "ok" : "key", weight: 600, opacity: sub(o, 0.3, 0.8) }); });
      const SP = x => f.P(B.ptAt(x)), SQ = x => f.P(Rt(B.ptAt(x)));
      const sdeg = ph => -geo.deg(ph);

      // 当前 P 的参数：第 2 步走一遍，第 6 步走到 P0，其余停在 xs
      let x = B.xs, lo = B.xs, hi = B.xs;
      if (s === 1){ const e = sub(k, 0.03, 0.97);
        if (ln){ const E1 = B.tA, E2 = B.tB, L1 = E2 - B.xs, L2 = E2 - E1, L3 = B.xs - E1, Lt = L1 + L2 + L3, d0 = e * Lt;
          if (d0 <= L1){ x = B.xs + d0; lo = B.xs; hi = x; } else if (d0 <= L1 + L2){ x = E2 - (d0 - L1); lo = x; hi = E2; } else { x = E1 + (d0 - L1 - L2); lo = E1; hi = E2; } }
        else { x = B.xs + e * 2 * Math.PI; lo = B.xs; hi = x; } }
      else if (s >= 5){ let tgt = B.x0; if (!ln){ while (tgt - B.xs > Math.PI) tgt -= 2 * Math.PI; while (tgt - B.xs < -Math.PI) tgt += 2 * Math.PI; }
        x = lerp(B.xs, tgt, ease(sub(a5, 0, 0.8))); }
      const Pn = SP(x), Qn = SQ(x);

      // 主动轨迹
      if (ln){ seg(g, p.L0, p.L1, { width: 2.6, progress: ease(sub(a0, 0, 0.4)) }); lb("l", "`l`", { opacity: sub(a0, 0.3, 0.6) }); }
      else { circle(g, p.O, B.Rp, { stroke: "ink", width: 2.6, progress: ease(sub(a0, 0, 0.4)) }); dot(g, p.O, { r: 4.5, opacity: sub(a0, 0.2, 0.5) }); lb("O", "`O`", { size: 20, opacity: sub(a0, 0.2, 0.5) }); }
      // 第 2、3 步：Q 的足迹（点线）
      if (a1 > 0 && a3 < 1){
        const o = 1 - a3;
        if (ln){ const l2 = s === 1 ? lo : B.tA, h2 = s === 1 ? hi : B.tB;
          if (s >= 2){ const e = ease(a2); seg(g, SQ(l2), p.M0, { color: "key", width: 3.4, dash: "1 8", opacity: o * e }); seg(g, SQ(l2), p.M1, { color: "key", width: 3.4, dash: "1 8", opacity: o * e }); }
          if (h2 - l2 > 1e-4) seg(g, SQ(l2), SQ(h2), { color: "key", width: 3.4, dash: "1 8", opacity: o }); }
        else { const l2 = s === 1 ? lo : B.xs, h2 = s === 1 ? hi : B.xs + 2 * Math.PI;
          if (h2 - l2 > 1e-4) arc(g, p.Op, B.Rq, sdeg(l2 + ar), sdeg(h2 + ar), { color: "key", width: 3.4, dash: "1 8", opacity: o }); }
      }
      // 第 3 步：影子三角形
      if (a2 > 0 && a3 < 1){
        const o = sub(a2, 0, 0.6) * (1 - a3);
        B.ghosts.forEach(t => { const gp = SP(t), gq = SQ(t); poly(g, [p.A, gp, gq], { stroke: "aux", width: 1.6, dash: "5 5", fill: "mainS", fillOpacity: 0.3, opacity: o });
          dot(g, gp, { r: 4, color: "main", opacity: o }); dot(g, gq, { r: 4, color: "key", opacity: o }); });
      }
      // 第 4 步：确定从动轨迹
      if (a3 > 0){
        if (ln){
          const o1 = sub(a3, 0, 0.35), o2 = sub(a3, 0.25, 0.6);
          seg(g, p.A, p.H, { color: "aux", width: 2.2, dash: true, progress: ease(o1) });
          if (o1 >= 1) rightAngle(g, p.A, p.H, p.L1, { color: "aux" });
          seg(g, p.A, p.Hp, { color: "aux", width: 2.2, dash: true, progress: ease(o2) });
          dot(g, p.Hp, { r: 5 * easeOut(o2), color: "key" }); lb("Hp", "`H`′", { size: 20, fill: "key", opacity: o2 });
          dot(g, p.H, { r: 4.5, opacity: o1 }); lb("H", "`H`", { size: 20, opacity: o1 });
          const e = ease(sub(a3, 0.55, 1));
          if (e > 0){ seg(g, p.Hp, p.M0, { color: "key", width: 3.4, progress: e }); seg(g, p.Hp, p.M1, { color: "key", width: 3.4, progress: e }); }
          if (sub(a3, 0.6, 1) >= 1) rightAngle(g, p.A, p.Hp, p.M1, { color: "key" });
          lb("lp", "`l`′", { fill: "key", opacity: sub(a3, 0.8, 1) });
        } else {
          const o1 = sub(a3, 0, 0.45);
          seg(g, p.A, p.O, { color: "aux", width: 2.2, dash: true, progress: ease(o1) });
          seg(g, p.A, p.Op, { color: "aux", width: 2.2, dash: true, progress: ease(o1) });
          if (B.al > 0 && o1 > 0.3){ if (B.al === 90) rightAngle(g, p.O, p.A, p.Op, { color: "aux", opacity: sub(o1, 0.3, 1) }); else if (B.al < 180) angleMark(g, p.O, p.A, p.Op, { r: 40, color: "aux", width: 1.8, opacity: sub(o1, 0.3, 1) }); }
          dot(g, p.Op, { r: 5 * easeOut(sub(a3, 0.35, 0.55)), color: "key" }); lb("Op", "`O`′", { size: 20, fill: "key", opacity: sub(a3, 0.4, 0.6) });
          circle(g, p.Op, B.Rq, { stroke: "key", width: 3.4, progress: ease(sub(a3, 0.5, 1)), start: sdeg(B.xs + ar) });
        }
      }
      // △APQ（当前位置）
      if (a0 > 0){
        const o = sub(a0, 0.4, 0.9), dimT = s >= 4 && s < 5 ? 0.45 : 1;
        if (s >= 5) poly(g, [p.A, Pn, Qn], { stroke: "none", fill: "okS", fillOpacity: 0.6 * sub(a5, 0.8, 1) });
        seg(g, p.A, Pn, { color: "main", width: 2.8, opacity: o * dimT }); seg(g, p.A, Qn, { color: "key", width: 2.8, opacity: o * dimT });
        seg(g, Pn, Qn, { color: "aux", width: 2, dash: "6 5", opacity: o * dimT });
        if (B.al > 0 && geo.dist(p.A, Pn) > 30 && geo.dist(p.A, Qn) > 30){
          if (B.al === 90) rightAngle(g, Pn, p.A, Qn, { color: "key", opacity: o * dimT });
          else if (B.al < 180) angleMark(g, Pn, p.A, Qn, { r: 24, color: "key", width: 2, opacity: o * dimT, label: s === 0 || s === 1 ? num(B.al) + "°" : null, labelSize: 16 });
        }
        dot(g, Pn, { r: 5.5, color: "main", opacity: o }); dot(g, Qn, { r: 5.5, color: "key", opacity: o });
        if (s === 1 || (s >= 5 && a5 < 1)){
          // 运动中的标注：P 的方向背离轨迹的“内侧”，Q 的方向是它转过 α
          const dP = ln ? [0, 1] : geo.unit(geo.sub(Pn, p.O)), dQ = geo.rot(dP, [0, 0], -ar), fo = s >= 5 ? 1 - sub(a5, 0.75, 0.95) : 1;
          if (fo > 0){ T(g, Pn[0] + dP[0] * 24, Pn[1] + dP[1] * 24 + 7, "`P`", { size: 21, anchor: "middle", fill: "main", opacity: fo });
            T(g, Qn[0] + dQ[0] * 24, Qn[1] + dQ[1] * 24 + 7, "`Q`", { size: 21, anchor: "middle", fill: "key", opacity: fo * (s >= 5 ? 1 : 1) }); }
        } else if (s < 5){ lb("P", "`P`", { fill: "main", opacity: o }); lb("Q", "`Q`", { fill: "key", opacity: o }); }
        if (s >= 5){ lb("P0", "`P`_{0}", { fill: "main", weight: 600, opacity: sub(a5, 0.85, 1) }); }
      }
      // 第 5 步：最值
      if (a4 > 0){
        if (ln){ seg(g, p.B, p.Q0, { color: "ok", width: 3.6, progress: ease(sub(a4, 0, 0.5)) });
          if (sub(a4, 0.5, 1) > 0) rightAngle(g, p.B, p.Q0, p.M1, { color: "ok", opacity: sub(a4, 0.5, 1) }); }
        else { seg(g, p.O, p.Q1, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a4, 0, 0.45)) });
          seg(g, p.O, p.Q0, { color: "ok", width: 4, progress: ease(sub(a4, 0.45, 0.85)) }); }
        dot(g, p.Q0, { r: 6 * easeOut(sub(a4, 0.4, 0.6)), color: "ok" }); lb("Q0", "`Q`_{0}", { fill: "ok", weight: 600, opacity: sub(a4, 0.5, 0.8) });
        if (s === 4) pulse(g, p.Q0, sub(a4, 0.5, 1), "ok", 8);
      }
      if (s === 1){ const q = geo.dist(p.A, Qn) / Math.max(1e-9, geo.dist(p.A, Pn));
        T(g, 480, 552, (B.al > 0 ? `∠\`PAQ\` = ${num(B.al)}°，` : "") + `\`AQ\` ÷ \`AP\` = ${num(q)}`, { size: 26, anchor: "middle", fill: "main", weight: 600 }); }
      if (ln){ dot(g, p.B, { r: 5, opacity: sub(a0, 0.3, 0.6) }); lb("B", "`B`", { opacity: sub(a0, 0.3, 0.6) }); }
      dot(g, p.A, { r: 5.5, opacity: sub(a0, 0, 0.4) }); lb("A", "`A`", { opacity: sub(a0, 0, 0.4) });
      if (s !== 1) bottom();
    }
  };
})());
