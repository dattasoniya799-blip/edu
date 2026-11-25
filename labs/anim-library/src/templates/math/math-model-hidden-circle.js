/* 隐圆：定点定长 / 定弦对直角 / 定弦定角 → 动点的轨迹是圆（或弧）→ 定点到圆上点的最值在过圆心的直线上取得 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, geo, seg, dot, circle, arc, poly, angleMark, rightAngle, tick, pulse, fitPoints, lerp, sqrtH, fracH } = JY;
  const BOX = [100, 84, 860, 462], BND = [24, 56, 936, 486], END = "⁠";
  const TYPES = ["fixed", "right", "angle"], TNAME = ["定点定长", "定弦对直角", "定弦定角"];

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
      /* 圆弧（屏幕角，度）：拆成小段 */
      arc(c, r, a0, a1, wt = 300){ const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 8)); let prev = null;
        for (let i = 0; i <= n; i++){ const a = geo.rad(a0 + (a1 - a0) * i / n), p = [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]; if (prev) segs.push([prev, p, wt]); prev = p; } },
      place(p, text, size, pref, d0 = 7){
        const w = textW(text, size) + 2, h = size * 0.84, pu = geo.unit(pref || [0, -1]); let best = null;
        for (let i = 0; i < 24; i++){ const an = i * Math.PI / 12, u = [Math.cos(an), Math.sin(an)];
          const ext = Math.min(Math.abs(u[0]) > 1e-6 ? w / 2 / Math.abs(u[0]) : 1e9, Math.abs(u[1]) > 1e-6 ? h / 2 / Math.abs(u[1]) : 1e9);
          for (const extra of [0, 7, 15, 26]){ const d = d0 + extra + ext, c = [p[0] + u[0] * d, p[1] + u[1] * d], r = [c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2];
            const sc = pen(r) + (1 - geo.dot(u, pu)) * 22 + extra * 1.6; if (!best || sc < best.sc) best = { sc, c, r }; } }
        rects.push(best.r); return { x: best.c[0], y: best.c[1] + size * 0.35 }; } };
  }
  /* 带根号的舞台文字：写 "2√{5}"，根号上方自动画横线 */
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
  /* 把一个正数写成最简二次根式（可带分母）；写不成就返回 null。s：舞台写法，h：字幕写法，rat：是否有理数 */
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
  /* x op y 的值：能写准确值就写准确值，否则写近似值。返回 { s, h }（都以“= ”或“≈ ”开头） */
  function opVal(x, y, op){
    const v = op === "+" ? x + y : x - y, sx = surd(x), sy = surd(y), sv = surd(v), o = op === "+" ? " + " : " − ";
    if (sx && sy && sx.rat && sy.rat) return { s: "= " + (sv ? sv.s : num(v)), h: "= " + (sv ? sv.h : num(v)) };
    if (sx && sy) return { s: "= " + sx.s + o + sy.s + " ≈ " + num(v), h: "= " + sx.h + o + sy.h + " ≈ " + num(v) };
    return { s: "≈ " + num(v), h: "≈ " + num(v) };
  }
  const valS = v => { const q = surd(v); return q ? (q.rat ? "= " : "= ") + q.s : "≈ " + num(v); };
  const valH = v => { const q = surd(v); return q ? "= " + q.h : "≈ " + num(v); };
  const H = s => s.replace(/√\{([^}]*)\}/g, (m, x) => sqrtH(x)).replace(/`([^`]*)`/g, "<i>$1</i>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");

  /* ---------- 计算（数学坐标，y 向上） ---------- */
  function core(P){
    const t = P.type, a = P.a, th = P.ang == null ? 60 : P.ang, m = {};
    let arcR = null, R;
    if (t === "fixed"){ m.O = [0, 0]; R = a; }
    else {
      m.A = [0, 0]; m.B = [a, 0]; m.H = [a / 2, 0];
      if (t === "right"){ m.O = [a / 2, 0]; R = a / 2; }
      else { const tr = geo.rad(th); m.O = [a / 2, Math.abs(th - 90) < 1e-9 ? 0 : (a / 2) / Math.tan(tr)]; R = (a / 2) / Math.sin(tr);
        const bB = Math.atan2(-m.O[1], a / 2); arcR = [bB, Math.PI - bB]; }
    }
    m.C = [P.cx, P.cy];
    const d = geo.dist(m.O, m.C), u = geo.unit(geo.sub(m.C, m.O));
    m.N = geo.add(m.O, geo.mul(u, R)); m.F = geo.sub(m.O, geo.mul(u, R));
    const hasMax = !arcR || m.F[1] > 1e-6;
    return { t, a, th, m, R, d, u, arcR, hasMax, inside: d < R };
  }
  function check(P){
    const c = core(P), { m, R, d, t } = c;
    if (d < 0.5) return "点 C 离圆心 O 太近（几乎重合），这时 PC 处处相等，没有最值可求。请把 C 放得离圆心远一些。";
    if (Math.abs(d - R) < 0.5) return `点 C 到圆心的距离 ${num(d)} 与半径 ${num(R)} 几乎相等，C 差不多就在轨迹上，最小值接近 0，画不清楚。请把 C 移开一些。`;
    if (t === "angle" && m.N[1] < 0.25) return "直线 OC 与圆的近交点不在 AB 上方的弧上，PC 取不到最小值。请把 C 放到更靠近 AB 正上方、离 AB 更远的位置（加大 cy，让 cx 接近 a/2）。";
    if (t !== "fixed" && Math.min(geo.dist(m.N, m.A), geo.dist(m.N, m.B)) < 0.3) return "点 C 太靠近直线 AB，取最小值的点几乎就是 A（或 B），而 A、B 不在轨迹上。请加大 cy，让 C 离 AB 远一些。";
    return null;
  }
  function build(P){
    const c = core(P), { t, m, R, u, arcR } = c;
    let fitPts;
    if (!arcR) fitPts = [[m.O[0] - R, m.O[1] - R], [m.O[0] + R, m.O[1] + R], m.C];
    else { fitPts = [m.O, m.C, m.A, m.B]; for (let i = 0; i <= 20; i++){ const ph = arcR[0] + (arcR[1] - arcR[0]) * i / 20; fitPts.push([m.O[0] + R * Math.cos(ph), m.O[1] + R * Math.sin(ph)]); }
      if (c.th <= 90) fitPts.push([m.O[0], m.O[1] - R]); }
    const f = fitPoints(fitPts, BOX, { maxU: 95 }), s = {};
    for (const k in m) s[k] = f.P(m[k]);
    const Rp = R * f.u;
    // 轨迹上的点：x∈[0,1]。整圆从 phiS 起转一圈；弧从 B 端到 A 端
    const full = !arcR, phiU = Math.atan2(u[1], u[0]);
    const phiAt = x => full ? x * 2 * Math.PI : arcR[0] + x * (arcR[1] - arcR[0]);
    const ptAt = x => { const ph = phiAt(x); return [m.O[0] + R * Math.cos(ph), m.O[1] + R * Math.sin(ph)]; };
    // 选一个“任意位置”的 P：离 P1、P2、C、A、B 都远，且 △OPC 不扁
    let best = null;
    const cands = [];
    if (full && t === "fixed") for (let i = 0; i < 72; i++) cands.push(i / 72);
    else if (full) for (let i = 2; i <= 34; i++) cands.push(i / 72);              // 定弦对直角：取 AB 上方的半圆
    else for (let i = 12; i <= 88; i += 2) cands.push(i / 100);
    for (const x of cands){ const q = f.P(ptAt(x)); const ph = phiAt(x);
      const ds = [s.N, s.C].concat(c.hasMax ? [s.F] : []).concat(t !== "fixed" ? [s.A, s.B] : []).map(p => geo.dist(p, q));
      const sn = Math.abs(Math.sin(ph - phiU));
      const sc = Math.min(...ds) * (0.3 + sn) + (t === "fixed" ? 0 : -Math.abs(Math.cos(ph - Math.PI / 2)) * 20);
      if (!best || sc > best.sc) best = { sc, x }; }
    const xs = best.x; m.P = ptAt(xs); s.P = f.P(m.P);
    // 直线 OC 画到哪里
    const far = c.inside ? s.N : s.C;
    s.L0 = c.hasMax ? s.F : s.O; s.L1 = far;
    // 屏幕角
    const sdeg = ph => -geo.deg(ph);
    // ---- 标注位置 ----
    const pc = makePlacer(BND), lab = {};
    const reg = (p, q, wt) => pc.seg(p, q, wt);
    if (full) pc.arc(s.O, Rp, 0, 360, 400); else { pc.arc(s.O, Rp, 0, 360, 200); }
    reg(s.L0, s.L1, 300); reg(s.C, s.P, 300); reg(s.O, s.P, 250);
    if (t !== "fixed"){ reg(s.A, s.B, 400); reg(s.P, s.A, 300); reg(s.P, s.B, 300);
      if (t === "angle"){ reg(s.O, s.A, 200); reg(s.O, s.B, 200); reg(s.O, s.H, 200); } }
    ["O", "C", "N", "P"].concat(c.hasMax ? ["F"] : []).concat(t !== "fixed" ? ["A", "B"] : []).forEach(k => pc.pt(s[k]));
    // 角标记大致占的地方
    if (t !== "fixed"){ const bis = geo.unit(geo.add(geo.unit(geo.sub(s.A, s.P)), geo.unit(geo.sub(s.B, s.P)))); const cc = geo.add(s.P, geo.mul(bis, 40)); pc.rect([cc[0] - 22, cc[1] - 12, cc[0] + 22, cc[1] + 12]); }
    // 圆心角 ∠AOB 的标记与度数
    let angR = 0;
    if (t === "angle" && Math.abs(c.th - 90) > 1e-9){
      const oh = geo.dist(s.O, s.H); angR = Math.min(26, oh * 0.45); if (angR < 12) angR = 0;
      pc.pt(s.H); pc.rect([s.H[0] - 12, s.H[1] - 12, s.H[0] + 12, s.H[1] + 12]);
      if (angR){ const a0 = geo.deg(Math.atan2(s.A[1] - s.O[1], s.A[0] - s.O[0])), a1 = geo.deg(Math.atan2(s.B[1] - s.O[1], s.B[0] - s.O[0]));
        let d = a1 - a0; while (d > 180) d -= 360; while (d < -180) d += 360; pc.arc(s.O, angR, a0, a0 + d, 300); }
    }
    const out = p => geo.sub(p, s.O);
    lab.C = pc.place(s.C, "`C`", 21, c.inside ? geo.sub(s.C, s.N) : out(s.C));
    if (t !== "fixed"){ lab.A = pc.place(s.A, "`A`", 21, [-1, 0.4]); lab.B = pc.place(s.B, "`B`", 21, [1, 0.4]); }
    lab.N = pc.place(s.N, "`P`_{1}", 21, out(s.N));
    if (c.hasMax) lab.F = pc.place(s.F, "`P`_{2}", 21, out(s.F));
    lab.P = pc.place(s.P, "`P`", 21, out(s.P));
    if (t === "angle" && Math.abs(c.th - 90) > 1e-9) lab.H = pc.place(s.H, "`H`", 19, geo.sub(s.H, s.O), 5);
    if (angR){ const q = pc.place(s.O, num(c.th < 90 ? 2 * c.th : 360 - 2 * c.th) + "°", 16, geo.sub(s.H, s.O), angR + 2);
      if (geo.dot(geo.unit([q.x - s.O[0], q.y - 5.6 - s.O[1]]), geo.unit(geo.sub(s.H, s.O))) > 0.6) lab.ang = q; }   // 写不进角里就不写（下方式子里有）
    lab.O = pc.place(s.O, "`O`", 21, t === "angle" ? (m.O[1] > 0 ? [0, -1] : [0, 1]) : t === "right" ? [0, 1] : geo.mul(c.u, -1).map((v, i) => i ? -v : v));
    if (t === "fixed") lab.r = pc.place(geo.mid(s.O, s.P), num(R), 19, [-(s.P[1] - s.O[1]), s.P[0] - s.O[0]], 4);
    else lab.a = pc.place(geo.mid(s.A, s.B), num(c.a), 19, [0, 1], 4);
    return { ...c, f, s, Rp, xs, ptAt, phiAt, sdeg, lab, full, angR };
  }

  function texts(P, B){
    const { t, d, R, inside, hasMax } = B, th = num(B.th);
    const ask = "求 `PC` 的最小值" + (hasMax ? "和最大值" : "");
    const cond = t === "fixed" ? `定点 \`O\`，\`OP\` = ${num(R)}，${ask}` : t === "right" ? `∠\`APB\` = 90°，${ask}` : `\`P\` 在 \`AB\` 上方，∠\`APB\` = ${th}°，${ask}`;
    const Rs = valS(R), mn = inside ? opVal(R, d, "-") : opVal(d, R, "-"), mx = opVal(d, R, "+");
    let ctr;
    if (t === "fixed") ctr = [null, `圆心 \`O\`，半径 \`R\` = \`OP\` = ${num(R)}`];
    else if (t === "right") ctr = ["90° 的圆周角所对的弦是直径", `圆心 \`O\` 是 \`AB\` 的中点，半径 \`R\` ${Rs}`];
    else if (Math.abs(B.th - 90) < 1e-9) ctr = ["90° 的圆周角所对的弦是直径", `圆心 \`O\` 是 \`AB\` 的中点，半径 \`R\` ${Rs}`];
    else { const half = B.th < 90 ? B.th : 180 - B.th;
      ctr = [B.th < 90 ? `∠\`AOB\` = 2∠\`APB\` = ${num(2 * B.th)}°，圆心 \`O\` 在 \`AB\` 上方` : `∠\`APB\` 是钝角：∠\`AOB\` = 360° − 2∠\`APB\` = ${num(360 - 2 * B.th)}°，\`O\` 在 \`AB\` 下方`,
        `\`R\` = \`AH\` ÷ sin∠\`AOH\` = ${num(B.a / 2)} ÷ sin ${num(half)}° ${Rs}`]; }
    const lineTxt = hasMax ? "直线 `OC` 与圆交于 `P`_{1}、`P`_{2}" : "直线 `OC` 与弧交于 `P`_{1}";
    const geq = inside ? "`PC` ≥ `OP` − `OC` = `R` − `OC` = `P`_{1}`C`" : "`PC` ≥ `OC` − `OP` = `OC` − `R` = `P`_{1}`C`";
    const minS = (inside ? "`R` − `OC` " : "`OC` − `R` ") + mn.s;
    return [[null, cond], [null, null], ctr, [`\`OC\` ${valS(d)}`, lineTxt],
      [hasMax ? "`PC` ≤ `OC` + `OP` = `OC` + `R` = `P`_{2}`C`" : "在 △`OPC` 中，两边之差小于第三边", geq],
      [hasMax ? "`PC` 的最大值 = `P`_{2}`C` = `OC` + `R` " + mx.s : null, "`PC` 的最小值 = `P`_{1}`C` = " + minS]];
  }

  return {
    id: "math-model-hidden-circle", subject: "数学", module: "几何模型", title: "隐圆",
    desc: "隐圆模型三类：定点定长（OP 为定值）、定弦对直角（∠APB = 90°）、定弦定角（∠APB 为定值，P 在 AB 一侧）。先让动点 P 运动描出轨迹，说明轨迹是圆（或弧）并求圆心和半径，再连接圆心与定点 C，求 PC 的最小（大）值。",
    kps: ["隐圆模型（定点定长、定弦对定角）", "圆周角定理及推论（90° 的圆周角所对的弦是直径）", "点与圆上点的最短、最长距离", "三角形三边关系", "动点最值问题"],
    params: [
      { key: "type", label: "类型", values: TYPES, names: TNAME },
      { key: "a", label: "a：定长 OP（定点定长）或定弦 AB 的长", min: 2, max: 6, step: 0.5 },
      { key: "ang", label: "∠APB 的度数（定弦定角）", min: 30, max: 135, step: 15, unit: "°", optional: true },
      { key: "cx", label: "定点 C 的横坐标（以 O 或 A 为原点，AB 方向为 x 轴）", min: -3, max: 8, step: 0.5 },
      { key: "cy", label: "定点 C 的纵坐标（向上为正，P 在上方）", min: 0.5, max: 7, step: 0.5 } ],
    presets: [
      { name: "定点定长", p: { type: "fixed", a: 2, cx: 4, cy: 3 } },
      { name: "定弦对直角（正方形内）", p: { type: "right", a: 4, cx: 4, cy: 4 } },
      { name: "定弦定角（60°）", p: { type: "angle", a: 4, ang: 60, cx: 4, cy: 4 } },
      { name: "定弦定角（钝角 120°）", p: { type: "angle", a: 6, ang: 120, cx: 3, cy: 4 } },
      { name: "定点在圆内", p: { type: "fixed", a: 4, cx: 1, cy: 2 } },
      { name: "填错的例子（C 在轨迹上）", p: { type: "fixed", a: 5, cx: 3, cy: 4 }, bad: true } ],
    validate(P){
      if (P.type === "angle" && typeof P.ang !== "number") return "定弦定角要给出 ang（∠APB 的度数，30 ~ 135）。";
      return check(P);
    },
    stepNames: ["条件", "描出轨迹", "圆心与半径", "连接 OC", "比较大小", "结论"],
    dur: [1300, 3200, 1800, 1500, 1600, 1400],
    caption(P, s){
      const B = build(P), { t, R, d, inside, hasMax } = B, th = num(B.th), r = valH(R);
      const mn = inside ? opVal(R, d, "-") : opVal(d, R, "-"), mx = opVal(d, R, "+");
      const ask = "求 <i>PC</i> 的最小值" + (hasMax ? "和最大值" : "");
      switch (s){
        case 0: return t === "fixed" ? `定点 <i>O</i>，动点 <i>P</i> 满足 <i>OP</i> = ${num(R)}，<i>C</i> 也是定点。${ask}。`
          : t === "right" ? `线段 <i>AB</i> = ${num(B.a)}，动点 <i>P</i> 满足 ∠<i>APB</i> = 90°，<i>C</i> 是定点。${ask}。`
          : `线段 <i>AB</i> = ${num(B.a)}，<i>P</i> 在 <i>AB</i> 上方且 ∠<i>APB</i> = ${th}°，<i>C</i> 是定点。${ask}。`;
        case 1: return t === "fixed" ? `让 <i>P</i> 动起来：不管走到哪里，<i>OP</i> 始终等于 ${num(R)}。看它走过的路线。`
          : `让 <i>P</i> 动起来，始终保持 ∠<i>APB</i> = ${t === "right" ? 90 : th}°，看它走过的路线。`;
        case 2: return t === "fixed" ? `<b>到定点的距离等于定长的点都在圆上</b>：<i>P</i> 的轨迹是以 <i>O</i> 为圆心、${num(R)} 为半径的圆。`
          : t === "right" || Math.abs(B.th - 90) < 1e-9 ? `<b>90° 的圆周角所对的弦是直径</b>：<i>P</i> 在以 <i>AB</i> 为直径的${t === "right" ? "圆" : "半圆"}上（<i>A</i>、<i>B</i> 除外），半径 ${r}。`
          : `<b>同弧所对的圆周角等于圆心角的一半</b>：<i>P</i> 在以 <i>O</i> 为圆心的一段弧上（<i>A</i>、<i>B</i> 除外），半径 <i>R</i> ${r}。`;
        case 3: return `连接圆心 <i>O</i> 和定点 <i>C</i>，<i>OC</i> ${valH(d)}。直线 <i>OC</i> 与${hasMax ? "圆交于 <i>P</i><sub>1</sub>、<i>P</i><sub>2</sub>" : "弧交于 <i>P</i><sub>1</sub>"}。`;
        case 4: return inside ? `任取轨迹上一点 <i>P</i>，在 △<i>OPC</i> 中，<i>PC</i> ≥ <i>OP</i> − <i>OC</i> = <i>R</i> − <i>OC</i>，<i>P</i> 落在 <i>P</i><sub>1</sub> 时取等号。`
          : `任取轨迹上一点 <i>P</i>，在 △<i>OPC</i> 中，<i>PC</i> ≥ <i>OC</i> − <i>OP</i> = <i>OC</i> − <i>R</i>，<i>P</i> 落在 <i>P</i><sub>1</sub> 时取等号。`;
        default: return `<b><i>PC</i> 的最小值是 <i>P</i><sub>1</sub><i>C</i> ${mn.h}</b>` + (hasMax ? `，最大值是 <i>P</i><sub>2</sub><i>C</i> ${mx.h}。` : "。");
      }
    },
    draw(g, P, s, k){
      const B = build(P), { t, s: p, lab, Rp, full, hasMax } = B, TX = texts(P, B);
      const v = i => vis(s, k, i), a0 = v(0), a1 = v(1), a2 = v(2), a3 = v(3), a4 = v(4), a5 = v(5);
      T(g, 24, 38, "隐圆：" + TNAME[TYPES.indexOf(t)], { size: 27, fill: "main", weight: 600, halo: false });
      const lb = (key, txt, o = {}) => { if (lab[key] && (o.opacity == null || o.opacity > 0)) T(g, lab[key].x, lab[key].y, txt, { size: o.size || 21, anchor: "middle", fill: o.fill || "ink", opacity: o.opacity, weight: o.weight }); };
      const bottom = () => TX.forEach((x, i) => { const o = v(i) * (1 - v(i + 1)); if (o <= 0) return;
        if (x[0]) RT(g, 480, 512, x[0], { size: 20, anchor: "middle", fill: "aux", opacity: sub(o, 0.3, 0.8) });
        if (x[1]) RT(g, 480, 552, x[1], { size: x[1].length > 44 ? 23 : 25, anchor: "middle", fill: i === 0 ? "ink" : i >= 4 ? "ok" : "key", weight: 600, opacity: sub(o, 0.3, 0.8) }); });
      const scr = x => B.f.P(B.ptAt(x)), sd = x => B.sdeg(B.phiAt(x));

      // 当前 P 的位置：第 2 步在轨迹上走一遍，其余时候停在 xs
      let xNow = B.xs, lo = B.xs, hi = B.xs;
      if (s === 1){
        const e = sub(k, 0.04, 0.96);
        if (full){ xNow = B.xs + e; lo = B.xs; hi = B.xs + e; }
        else { const E = 0.035, L1 = 1 - E - B.xs, L2 = 1 - 2 * E, L3 = B.xs - E, Lt = L1 + L2 + L3, d0 = e * Lt;
          if (d0 <= L1){ xNow = B.xs + d0; lo = B.xs; hi = xNow; }
          else if (d0 <= L1 + L2){ xNow = 1 - E - (d0 - L1); lo = xNow; hi = 1 - E; }
          else { xNow = E + (d0 - L1 - L2); lo = E; hi = 1 - E; } }
      }
      const Pn = s === 1 ? scr(xNow) : p.P;
      const dimC = s >= 3 ? 0.4 : 1;

      // 第 3 步：圆（轨迹）
      if (a2 > 0){
        if (full) circle(g, p.O, Rp, { stroke: "main", width: 3.4, progress: ease(sub(a2, 0, 0.6)), start: sd(B.xs) });
        else { const id = JY.uid("hc"); S(S(S(g, "defs", {}), "clipPath", { id }), "rect", { x: 22, y: 60, width: 916, height: 428 });
          const ce = circle(g, p.O, Rp, { stroke: "aux", width: 2, dash: "6 7", progress: ease(sub(a2, 0, 0.6)), start: sd(0) }); if (ce) ce.setAttribute("clip-path", `url(#${id})`);
          arc(g, p.O, Rp, sd(0.0), sd(0.0) + (sd(1) - sd(0)) * ease(sub(a2, 0, 0.6)), { color: "main", width: 3.6 }); }
      }
      // 第 2 步：轨迹（描出来的点线）
      if (a1 > 0 && a2 < 1){
        const o = 1 - a2;
        if (s === 1 || s >= 2){ const l2 = s === 1 ? lo : (full ? B.xs : 0.035), h2 = s === 1 ? hi : (full ? B.xs + 1 : 0.965);
          if (h2 - l2 > 1e-4) arc(g, p.O, Rp, sd(l2), sd(h2), { color: "key", width: 3.4, dash: "1 8", opacity: o }); }
      }
      // 定弦：AB
      if (t !== "fixed"){
        seg(g, p.A, p.B, { width: 2.6, progress: ease(sub(a0, 0, 0.4)) });
        lb("a", num(B.a), { size: 19, opacity: sub(a0, 0.3, 0.6) });
      }
      // 第 3 步：圆心、半径
      if (a2 > 0){
        const o = sub(a2, 0.5, 1);
        if (t === "angle" && Math.abs(B.th - 90) > 1e-9){
          seg(g, p.O, p.A, { color: "aux", width: 2.2, dash: true, progress: ease(o) }); seg(g, p.O, p.B, { color: "aux", width: 2.2, dash: true, progress: ease(o) });
          seg(g, p.O, p.H, { color: "aux", width: 2, dash: "5 5", opacity: o });
          if (o > 0){ rightAngle(g, p.O, p.H, p.B, { color: "aux", opacity: o, size: 11 });
            if (B.angR){ angleMark(g, p.A, p.O, p.B, { r: B.angR, color: "key", width: 2, opacity: o }); lb("ang", num(B.th < 90 ? 2 * B.th : 360 - 2 * B.th) + "°", { size: 16, fill: "key", opacity: o }); }
            lb("H", "`H`", { size: 19, fill: "aux", opacity: o }); }
        } else if (t !== "fixed" && o > 0){ tick(g, p.A, p.O, 1, { color: "aux", opacity: o }); tick(g, p.O, p.B, 1, { color: "aux", opacity: o }); }
      }
      // 样本点 P 及其条件（第 1 步起；第 2 步跟着动）
      if (a0 > 0){
        const o0 = sub(a0, 0.4, 0.9);
        if (t === "fixed"){ seg(g, p.O, Pn, { color: "main", width: 3, opacity: o0 * (s >= 3 ? 0.55 : 1) });
          if (s !== 1) lb("r", num(B.R), { size: 19, fill: "main", opacity: o0 * (s >= 3 ? 0.55 : 1) }); }
        else {
          const nearEnd = Math.min(geo.dist(Pn, p.A), geo.dist(Pn, p.B)) < 34;
          seg(g, Pn, p.A, { color: "main", width: 2.6, opacity: o0 * dimC }); seg(g, Pn, p.B, { color: "main", width: 2.6, opacity: o0 * dimC });
          if (!nearEnd){
            if (t === "right" || Math.abs(B.th - 90) < 1e-9) rightAngle(g, p.A, Pn, p.B, { color: "key", opacity: o0 * dimC, size: 13 });
            else angleMark(g, p.A, Pn, p.B, { r: 22, color: "key", width: 2, opacity: o0 * dimC, label: dimC < 1 ? null : num(B.th) + "°", labelSize: 16 });
          }
        }
        dot(g, Pn, { r: 5.5, color: "main", opacity: o0 });
        if (s === 1){ const dd = geo.unit(geo.sub(Pn, p.O)); T(g, Pn[0] + dd[0] * 24, Pn[1] + dd[1] * 24 + 7, "`P`", { size: 21, anchor: "middle", fill: "main" }); }
        else lb("P", "`P`", { fill: "main", opacity: o0 });
      }
      // 第 2 步时，下方实时读数
      if (s === 1){
        let txt;
        if (t === "fixed") txt = "`OP` = " + num(geo.dist(Pn, p.O) / B.f.u);
        else { const ag = geo.angle(p.A, Pn, p.B); txt = "∠`APB` = " + num(Math.round(ag)) + "°"; }
        T(g, 480, 552, txt, { size: 26, anchor: "middle", fill: "main", weight: 600 });
      }
      // 第 4 步：直线 OC 与交点
      if (a3 > 0){
        seg(g, p.L1, p.L0, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a3, 0, 0.5)) });
      }
      // 第 5 步：比较（△OPC）
      if (a4 > 0 && a5 < 1){
        const o = a4 * (1 - a5);
        poly(g, [p.O, p.P, p.C], { stroke: "none", fill: "mainS", fillOpacity: 0.7 * o });
        seg(g, p.P, p.C, { color: "main", width: 3, progress: ease(sub(a4, 0, 0.5)), opacity: 1 - a5 });
        if (t !== "fixed") seg(g, p.O, p.P, { color: "main", width: 2.4, dash: "6 5", progress: ease(sub(a4, 0, 0.5)), opacity: 1 - a5 });
      }
      // 第 6 步：最值线段
      if (a5 > 0){
        const n0 = B.inside ? p.C : p.N, n1 = B.inside ? p.N : p.C;
        seg(g, n0, n1, { color: "ok", width: 4.4, progress: ease(sub(a5, 0, 0.5)) });
        if (hasMax) seg(g, p.F, p.C, { color: "ok", width: 2.6, dash: "10 6", progress: ease(sub(a5, 0.3, 0.8)) });
      }
      if (a3 > 0){
        const o = sub(a3, 0.4, 0.7);
        dot(g, p.N, { r: 6 * easeOut(o), color: "ok" }); lb("N", "`P`_{1}", { fill: "ok", weight: 600, opacity: o });
        if (hasMax){ dot(g, p.F, { r: 6 * easeOut(o), color: "ok" }); lb("F", "`P`_{2}", { fill: "ok", weight: 600, opacity: o }); }
        if (s === 3) pulse(g, p.N, sub(a3, 0.4, 1), "ok", 8);
        if (s === 5){ pulse(g, p.N, a5, "ok", 8); }
      }
      // 定点
      if (t !== "fixed"){
        [["A", "`A`"], ["B", "`B`"]].forEach(([kk, tx]) => { dot(g, p[kk], s >= 2 ? { r: 5, hollow: true, color: "ink", width: 2.4 } : { r: 5, opacity: sub(a0, 0.3, 0.6) }); lb(kk, tx, { opacity: sub(a0, 0.3, 0.6) }); });
        if (a2 > 0){ dot(g, p.O, { r: 5 * easeOut(sub(a2, 0.5, 0.8)), color: "key" }); lb("O", "`O`", { fill: "key", opacity: sub(a2, 0.6, 0.9) }); if (s === 2) pulse(g, p.O, sub(a2, 0.5, 1), "key", 7); }
      } else { dot(g, p.O, { r: 5, opacity: sub(a0, 0, 0.4) }); lb("O", "`O`", { opacity: sub(a0, 0, 0.4) }); }
      dot(g, p.C, { r: 5.5, color: "ink", opacity: sub(a0, 0.2, 0.5) }); lb("C", "`C`", { opacity: sub(a0, 0.2, 0.5) });
      if (s !== 1) bottom();
    }
  };
})());
