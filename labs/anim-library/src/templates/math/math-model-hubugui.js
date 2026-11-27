/* 胡不归：P 在直线 l 上，求 PA + k·PB 的最小值（0 < k < 1）。构造 sin α = k 的角 → PH = k·PB → PA + PH → 垂线段最短 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, geo, seg, dot, poly, angleMark, rightAngle, pulse, fitPoints, lerp, clamp, sqrtH, fracH } = JY;
  const BOX = [100, 92, 860, 462], BND = [24, 56, 936, 486], END = "⁠";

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
  /* a + b√m（a、b 是有理数）的写法。s：舞台，h：字幕 */
  function rq(x){ const r = JY.rat(x, 60); return r || { n: x, d: 1, bad: true }; }
  function fmtAB(a, b, m){
    const parts = [], partsH = [];
    const ra = rq(a), rb = rq(b);
    if (Math.abs(a) > 1e-9){ const t = ra.bad ? num(a) : ra.d === 1 ? String(Math.abs(ra.n)) : Math.abs(ra.n) + "/" + ra.d;
      const th = ra.bad ? num(Math.abs(a)) : ra.d === 1 ? String(Math.abs(ra.n)) : fracH(Math.abs(ra.n), ra.d);
      parts.push([a < 0, t]); partsH.push([a < 0, th]); }
    if (Math.abs(b) > 1e-9){
      if (m === 1){ const v = Math.abs(b); const t = rb.bad ? num(v) : rb.d === 1 ? String(Math.abs(rb.n)) : Math.abs(rb.n) + "/" + rb.d; parts.push([b < 0, t]); partsH.push([b < 0, rb.d === 1 ? t : fracH(Math.abs(rb.n), rb.d)]); }
      else { const n = Math.abs(rb.n), d = rb.d; const core = (n === 1 ? "" : n) + "√{" + m + "}", coreH = (n === 1 ? "" : n) + sqrtH(m);
        parts.push([b < 0, d === 1 ? core : core + "/" + d]); partsH.push([b < 0, d === 1 ? coreH : fracH(coreH, d)]); }
    }
    if (!parts.length) return { s: "0", h: "0" };
    if (Math.abs(b) < 1e-9 && Math.abs(a * 100 - Math.round(a * 100)) < 1e-9) return { s: num(a), h: num(a) };
    const join = ps => ps.map(([neg, t], i) => (i === 0 ? (neg ? "−" : "") : (neg ? " − " : " + ")) + t).join("");
    return { s: join(parts), h: join(partsH) };
  }
  // a + b√m 的数值
  const val = (a, b, m) => a + b * Math.sqrt(m);

  /* k 的几种取法：sin α = k；cos α、tan α 都写成 a + b√m 中的一项 */
  const KS = {
    "1/2":  { k: 1 / 2, deg: 30, sin: [0.5, 0, 1], cos: [0, 0.5, 3], tan: [0, 1 / 3, 3], s: "1/2", h: fracH(1, 2) },
    "√2/2": { k: Math.SQRT2 / 2, deg: 45, sin: [0, 0.5, 2], cos: [0, 0.5, 2], tan: [1, 0, 1], s: "√{2}/2", h: fracH(sqrtH(2), 2) },
    "√3/2": { k: Math.sqrt(3) / 2, deg: 60, sin: [0, 0.5, 3], cos: [0.5, 0, 1], tan: [0, 1, 3], s: "√{3}/2", h: fracH(sqrtH(3), 2) },
    "3/5":  { k: 0.6, deg: null, sin: [0.6, 0, 1], cos: [0.8, 0, 1], tan: [0.75, 0, 1], s: "3/5", h: fracH(3, 5) },
    "4/5":  { k: 0.8, deg: null, sin: [0.8, 0, 1], cos: [0.6, 0, 1], tan: [4 / 3, 0, 1], s: "4/5", h: fracH(4, 5) } };
  const KV = Object.keys(KS);
  const tv = t => t[0] + t[1] * Math.sqrt(t[2]);

  /* ---------- 计算（数学坐标：l 为 x 轴，B 为原点，A 在上方，BM 在下方） ---------- */
  function core(P){
    const K = KS[P.k], al = Math.asin(K.k), ax = P.bd, ay = P.ad, m = {};
    m.B = [0, 0]; m.A = [ax, ay]; m.D = [ax, 0];
    const dir = [Math.cos(al), -Math.sin(al)];
    const fp = p => geo.mul(dir, geo.dot(p, dir));   // 到直线 BM 的垂足
    m.H0 = fp(m.A); m.P0 = [ax - ay * Math.tan(al), 0];
    const mm = K.tan[2];
    // AP0 = AD / cos α，BP0 = BD − AD·tan α，最小值 = BD·sin α + AD·cos α（都写成 a + b√m）
    const cosI = K.cos[2] === 1 ? [1 / K.cos[0], 0, 1] : [0, 1 / (K.cos[1] * K.cos[2]), K.cos[2]];   // 1/cos α
    const AP0 = [ay * cosI[0], ay * cosI[1], cosI[2]], BP0 = [ax - ay * K.tan[0], -ay * K.tan[1], mm];
    const MIN = [ax * K.sin[0] + ay * K.cos[0], ax * K.sin[1] + ay * K.cos[1], Math.max(K.sin[2], K.cos[2])];
    return { K, al, ax, ay, m, dir, fp, AP0, BP0, MIN, min: val(...MIN) };
  }
  function check(P){
    const c = core(P);
    if (c.m.P0[0] < 0.8) return `A 离 B 太近：BD = ${num(P.bd)} 不大于 AD·tan α ≈ ${num(P.ad * Math.tan(c.al))}，这时最小值在 P 与 B 重合时取得，不用胡不归。请加大 bd 或减小 ad。`;
    return null;
  }
  function build(P){
    const c = core(P), { m, dir, fp } = c;
    // 取一个“任意位置”的 P：离 P0、D、B 都远
    const L = Math.max(c.ax, m.P0[0]) + 2.2;
    let best = null;
    const tMax = Math.max(c.ax, m.P0[0]) + 0.8;
    for (let t = 0.6; t <= tMax; t += 0.05){ const sc = Math.min(Math.abs(t - m.P0[0]), Math.abs(t - c.ax) * 0.8 + 0.3, t * 0.8, (L - t) * 0.6); if (!best || sc > best.sc) best = { sc, t }; }
    const ts = best.t; m.P = [ts, 0]; m.H = fp(m.P);
    // 第 4 步来回滑动的另一端
    const tAlt = ts > m.P0[0] ? Math.max(0.4, m.P0[0] - 0.6 * (ts - m.P0[0])) : Math.min(L - 0.3, m.P0[0] + 0.6 * (m.P0[0] - ts));
    const Lm = Math.max(geo.len(m.H0), geo.len(m.H)) + 1.2;
    m.L0 = [-1.2, 0]; m.L1 = [L, 0]; m.M = geo.mul(dir, Lm);
    const f = fitPoints([m.A, m.B, m.L0, m.L1, m.M, m.H0, m.H], BOX, { maxU: 85 }), s = {};
    for (const key in m) s[key] = f.P(m[key]);
    // 标注
    const pc = makePlacer(BND), lab = {};
    pc.seg(s.L0, s.L1, 400); pc.seg(s.B, s.M, 400); pc.seg(s.A, s.P, 300); pc.seg(s.P, s.H, 300); pc.seg(s.A, s.H0, 300); pc.seg(s.A, s.D, 250);
    ["A", "B", "P", "H", "H0", "P0", "D"].forEach(key => pc.pt(s[key]));
    // α 角标记占位
    const rB = clamp(geo.dist(s.B, s.P0) * 0.6, 20, 34), bisB = geo.unit(geo.add(geo.unit(geo.sub(s.L1, s.B)), geo.unit(geo.sub(s.M, s.B))));
    { const a0 = geo.deg(Math.atan2(s.L1[1] - s.B[1], s.L1[0] - s.B[0])), a1 = geo.deg(Math.atan2(s.M[1] - s.B[1], s.M[0] - s.B[0]));
      for (let i = 0; i < 6; i++){ const u = geo.rad(a0 + (a1 - a0) * i / 5), w = geo.rad(a0 + (a1 - a0) * (i + 1) / 5); if (i < 5) pc.seg([s.B[0] + rB * Math.cos(u), s.B[1] + rB * Math.sin(u)], [s.B[0] + rB * Math.cos(w), s.B[1] + rB * Math.sin(w)], 300); } }
    const aS0 = c.K.deg ? c.K.deg + "°" : "α";
    lab.alpha = pc.place(geo.add(s.B, geo.mul(bisB, rB)), aS0, 17, bisB, 3);
    lab.A = pc.place(s.A, "`A`", 21, [0, -1]);
    lab.B = pc.place(s.B, "`B`", 21, [-1, -0.3]);
    lab.l = pc.place([s.L1[0] - 6, s.L1[1]], "`l`", 21, [0, -1], 4);
    lab.M = pc.place(s.M, "`M`", 21, geo.sub(s.M, s.B), 4);
    lab.P0 = pc.place(s.P0, "`P`_{0}", 21, [-0.3, -1]);
    lab.H0 = pc.place(s.H0, "`H`_{0}", 21, [-dir[1], dir[0]].map((v, i) => i ? -v : v));
    lab.P = pc.place(s.P, "`P`", 21, [0.3, -1]);
    lab.H = pc.place(s.H, "`H`", 21, geo.sub(s.H, s.P));
    lab.D = pc.place(s.D, "`D`", 20, [0.4, 1]);
    return { ...c, f, s, lab, ts, tAlt, rB };
  }

  function texts(P, B){
    const K = B.K, kS = "(" + K.s + ")", aS = K.deg ? K.deg + "°" : "α";
    const minS = fmtAB(...B.MIN), exact = Math.abs(B.MIN[1]) > 1e-9 || !Number.isInteger(Math.round(B.min * 1e6) / 1e6);
    const minT = minS.s + (Math.abs(B.MIN[1]) > 1e-9 ? " ≈ " + num(B.min) : "");
    void exact;
    return [[null, `\`P\` 在直线 \`l\` 上，求 \`PA\` + ${kS}\`PB\` 的最小值`],
      [K.deg ? `sin ${aS} = ${K.s}` : `sin α = ${K.s}（tan α = ${fmtAB(...K.tan).s}）`, `作 ∠\`PBM\` = ${aS}，使 sin∠\`PBM\` = ${K.s}`],
      ["`PH` ⊥ `BM`，在 Rt△`PBH` 中", `\`PH\` = \`PB\` · sin∠\`PBM\` = ${kS}\`PB\``],
      [null, null],
      ["垂线段最短", "`PA` + `PH` ≥ `AH`_{0}"],
      [`\`AP\`_{0} = \`AD\` ÷ cos α = ${fmtAB(...B.AP0).s}，\`BP\`_{0} = \`BD\` − \`AD\` · tan α = ${fmtAB(...B.BP0).s}`,
        `最小值 = \`AP\`_{0} + ${kS}\`BP\`_{0} = ${minT}`]];
  }

  return {
    id: "math-model-hubugui", subject: "数学", module: "几何模型", title: "胡不归",
    desc: "胡不归模型：B 在直线 l 上，A 在 l 外，动点 P 在 l 上，求 PA + k·PB（0 < k < 1）的最小值。以 B 为顶点在 l 另一侧作 sin α = k 的角，作 PH ⊥ BM 把 k·PB 转化成 PH，再由垂线段最短求出最小值。k 可取 1/2、√2/2、√3/2、3/5、4/5。",
    kps: ["胡不归模型", "PA + k·PB 型最值", "锐角三角函数（sin α = k 构造线段）", "垂线段最短", "将军饮马类最值问题"],
    params: [
      { key: "k", label: "k（PB 前的系数，等于 sin α）", values: KV, names: ["1/2（α = 30°）", "√2/2（α = 45°）", "√3/2（α = 60°）", "3/5", "4/5"] },
      { key: "bd", label: "BD：A 在 l 上的垂足 D 到 B 的距离", min: 2, max: 10, step: 0.5 },
      { key: "ad", label: "AD：A 到直线 l 的距离", min: 1, max: 5, step: 0.5 } ],
    presets: [
      { name: "k = 1/2（30°）", p: { k: "1/2", bd: 6, ad: 2 } },
      { name: "k = √2/2（45°）", p: { k: "√2/2", bd: 6, ad: 3 } },
      { name: "k = √3/2（60°）", p: { k: "√3/2", bd: 6, ad: 2 } },
      { name: "k = 3/5", p: { k: "3/5", bd: 5, ad: 4 } },
      { name: "k = 4/5，A 离 l 较近", p: { k: "4/5", bd: 7, ad: 1.5 } },
      { name: "填错的例子（A 几乎在 B 正上方）", p: { k: "√3/2", bd: 2, ad: 4 }, bad: true } ],
    validate: check,
    stepNames: ["提出问题", "构造角 α", "作垂线 PH", "转化", "垂线段最短", "求最小值"],
    dur: [1300, 1600, 1600, 2600, 1600, 1900],
    caption(P, s){
      const B = build(P), K = B.K, aS = K.deg ? K.deg + "°" : "α", kh = K.h;
      const minS = fmtAB(...B.MIN), minH = minS.h + (Math.abs(B.MIN[1]) > 1e-9 ? " ≈ " + num(B.min) : "");
      switch (s){
        case 0: return `<i>B</i> 在直线 <i>l</i> 上，<i>A</i> 到 <i>l</i> 的距离为 ${num(B.ay)}，<i>BD</i> = ${num(B.ax)}。<i>P</i> 在 <i>l</i> 上运动，求 <i>PA</i> + ${kh}<i>PB</i> 的最小值。`;
        case 1: return `${kh}<i>PB</i> 不好直接处理。以 <i>B</i> 为顶点，在 <i>l</i> 的另一侧作射线 <i>BM</i>，使 ${K.deg ? `∠<i>PBM</i> = ${aS}，sin ${aS} = ${kh}` : `sin∠<i>PBM</i> = ${kh}`}。`;
        case 2: return `作 <i>PH</i> ⊥ <i>BM</i> 于 <i>H</i>。在 Rt△<i>PBH</i> 中，<b><i>PH</i> = <i>PB</i> · sin∠<i>PBM</i> = ${kh}<i>PB</i></b>。`;
        case 3: return `于是 <i>PA</i> + ${kh}<i>PB</i> = <b><i>PA</i> + <i>PH</i></b>，就是折线 <i>APH</i> 的长。<i>P</i> 动，折线长也跟着变。`;
        case 4: return `<i>A</i> 是定点，<i>H</i> 在 <i>BM</i> 上。<b>垂线段最短</b>：过 <i>A</i> 作 <i>AH</i><sub>0</sub> ⊥ <i>BM</i>，交 <i>l</i> 于 <i>P</i><sub>0</sub>，<i>PA</i> + <i>PH</i> ≥ <i>AH</i><sub>0</sub>。`;
        default: return `∠<i>DAP</i><sub>0</sub> = ∠<i>PBM</i>，算出 <i>AP</i><sub>0</sub>、<i>BP</i><sub>0</sub>。<b><i>PA</i> + ${kh}<i>PB</i> 的最小值是 <i>AH</i><sub>0</sub> = ${minH}</b>。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { s: p, lab, f, fp, K } = B, TX = texts(P, B), aS = K.deg ? K.deg + "°" : "α";
      const v = i => vis(s, k, i), a0 = v(0), a1 = v(1), a2 = v(2), a3 = v(3), a4 = v(4), a5 = v(5);
      RT(g, 24, 38, `胡不归：求 \`PA\` + (${K.s})\`PB\` 的最小值`, { size: 27, fill: "main", weight: 600, halo: false });
      const lb = (key, txt, o = {}) => { if (lab[key] && (o.opacity == null || o.opacity > 0)) T(g, lab[key].x, lab[key].y, txt, { size: o.size || 21, anchor: "middle", fill: o.fill || "ink", opacity: o.opacity, weight: o.weight }); };
      const bottom = () => TX.forEach((x, i) => { const o = v(i) * (1 - v(i + 1)); if (o <= 0) return;
        if (x[0]) RT(g, 480, 512, x[0], { size: 20, anchor: "middle", fill: "aux", opacity: sub(o, 0.3, 0.8) });
        if (x[1]) RT(g, 480, 552, x[1], { size: x[1].length > 44 ? 23 : 25, anchor: "middle", fill: i === 0 ? "ink" : i >= 4 ? "ok" : "key", weight: 600, opacity: sub(o, 0.3, 0.8) }); });

      // 当前 P：第 4 步来回滑，第 6 步滑到 P0
      let t = B.ts;
      if (s === 3){ const e = sub(k, 0.05, 0.95); t = e < 0.5 ? lerp(B.ts, B.tAlt, ease(e * 2)) : lerp(B.tAlt, B.ts, ease(e * 2 - 1)); }
      else if (s >= 5) t = lerp(B.ts, B.m.P0[0], ease(sub(a5, 0, 0.45)));
      const Pm = [t, 0], Pn = f.P(Pm), Hn = f.P(fp(Pm));

      // 直线 l
      seg(g, p.L0, p.L1, { width: 2.6, progress: ease(sub(a0, 0, 0.4)) }); lb("l", "`l`", { opacity: sub(a0, 0.3, 0.6) });
      // 第 2 步：射线 BM 与角 α
      if (a1 > 0){
        seg(g, p.B, p.M, { color: "aux", width: 2.4, dash: true, progress: ease(sub(a1, 0, 0.5)) });
        lb("M", "`M`", { fill: "aux", opacity: sub(a1, 0.4, 0.7) });
        angleMark(g, p.L1, p.B, p.M, { r: B.rB, color: "key", width: 2.2, fill: "keyS", progress: sub(a1, 0.4, 0.9) });
        if (a1 > 0.7) T(g, lab.alpha.x, lab.alpha.y, aS, { size: 17, anchor: "middle", fill: "key", opacity: sub(a1, 0.7, 1) });
      }
      // 第 6 步：AD 与 ∠DAP0
      if (a5 > 0){
        const o = sub(a5, 0.5, 0.8);
        seg(g, p.A, p.D, { color: "aux", width: 2, dash: "6 6", opacity: o });
        if (o > 0){ rightAngle(g, p.A, p.D, p.L1, { color: "aux", opacity: o }); dot(g, p.D, { r: 4, color: "ink", opacity: o }); lb("D", "`D`", { size: 20, opacity: o });
          angleMark(g, p.D, p.A, p.P0, { r: 30, color: "key", width: 2, opacity: o, label: aS, labelSize: 16, labelR: 50 }); }
      }
      // 第 5 步：AH0
      if (a4 > 0){
        seg(g, p.A, p.H0, { color: "ok", width: 3.6, progress: ease(sub(a4, 0, 0.55)) });
        if (sub(a4, 0.5, 1) > 0) rightAngle(g, p.A, p.H0, p.M, { color: "ok", opacity: sub(a4, 0.5, 1) });
        dot(g, p.H0, { r: 5.5 * easeOut(sub(a4, 0.45, 0.65)), color: "ok" }); lb("H0", "`H`_{0}", { fill: "ok", weight: 600, opacity: sub(a4, 0.5, 0.8) });
        dot(g, p.P0, { r: 6 * easeOut(sub(a4, 0.55, 0.75)), color: "ok" }); lb("P0", "`P`_{0}", { fill: "ok", weight: 600, opacity: sub(a4, 0.6, 0.9) });
        if (s === 4) pulse(g, p.P0, sub(a4, 0.6, 1), "ok", 8);
      }
      // P、PA、PB、PH
      if (a0 > 0){
        const fin = s >= 5, moving = s === 3 || (fin && a5 < 1), o = sub(a0, 0.4, 0.9) * (fin ? 1 - sub(a5, 0.45, 0.6) : 1), dim = s === 4 ? 0.5 : 1;
        seg(g, p.A, Pn, { color: "main", width: s >= 3 ? 3.4 : 2.8, opacity: o * dim });
        seg(g, p.B, Pn, { color: "key", width: 5, opacity: (s < 3 ? 0.55 : 0) * o });
        if (a2 > 0){
          const oh = fin ? o : 1;
          seg(g, Pn, Hn, { color: s >= 3 ? "main" : "key", width: s >= 3 ? 3.4 : 3, progress: s === 2 ? ease(sub(a2, 0, 0.5)) : 1, opacity: dim * oh });
          if (s > 2 || sub(a2, 0.5, 1) > 0) rightAngle(g, Pn, Hn, p.M, { color: "aux", opacity: (s === 2 ? sub(a2, 0.5, 1) : dim) * oh });
          dot(g, Hn, { r: 4.5, color: "ink", opacity: (s === 2 ? sub(a2, 0.4, 0.6) : 1) * dim * oh });
          if (!moving && !fin) lb("H", "`H`", { opacity: (s === 2 ? sub(a2, 0.4, 0.7) : 1) * dim });
        }
        dot(g, Pn, { r: 5.5, color: "main", opacity: o });
        if (moving){ const fo = s >= 5 ? 1 - sub(a5, 0.3, 0.45) : 1;
          T(g, Pn[0], Pn[1] - 16, "`P`", { size: 21, anchor: "middle", fill: "main", opacity: fo });
          if (a2 > 0){ const dH = geo.unit(geo.sub(Hn, Pn)); T(g, Hn[0] + dH[0] * 20, Hn[1] + dH[1] * 20 + 7, "`H`", { size: 21, anchor: "middle", opacity: fo }); } }
        else if (!fin) lb("P", "`P`", { fill: "main", opacity: o * dim });
      }
      // 第 4 步：实时读数
      if (s === 3){ const pa = geo.dist(B.m.A, Pm), ph = geo.dist(Pm, fp(Pm));
        RT(g, 480, 512, `\`PA\` + \`PH\` ≈ ${num(pa, 2)} + ${num(ph, 2)} = ${num(pa + ph, 2)}`, { size: 22, anchor: "middle", fill: "aux" });
        RT(g, 480, 552, `\`PA\` + (${K.s})\`PB\` = \`PA\` + \`PH\``, { size: 25, anchor: "middle", fill: "main", weight: 600 }); }
      // 定点
      dot(g, p.B, { r: 5, opacity: sub(a0, 0.2, 0.5) }); lb("B", "`B`", { opacity: sub(a0, 0.2, 0.5) });
      dot(g, p.A, { r: 5.5, opacity: sub(a0, 0, 0.4) }); lb("A", "`A`", { opacity: sub(a0, 0, 0.4) });
      if (s !== 3) bottom();
    }
  };
})());
