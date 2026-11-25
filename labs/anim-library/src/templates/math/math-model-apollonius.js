/* 阿氏圆：P 在 ⊙O（半径 r）上，求 PA + k·PB 的最小值（k = r/OB）。在 OB 上取 C 使 OC = r²/OB → △OPC ∽ △OBP → PC = k·PB → PA + PC ≥ AC */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, geo, seg, dot, circle, poly, angleMark, rightAngle, pulse, fitPoints, lerp, clamp, sqrtH, fracH } = JY;
  const BOX = [100, 86, 860, 462], BND = [24, 56, 936, 486], END = "⁠";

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
  /* 有理数的写法：整数或有限小数（两位以内）写小数，否则写分数 */
  function fr(x){ const r = JY.rat(x, 400); if (!r) return { s: num(x), h: num(x) };
    if (r.d === 1 || Math.abs(x * 100 - Math.round(x * 100)) < 1e-9) return { s: num(x), h: num(x) };
    const sg = r.n < 0 ? "−" : ""; return { s: sg + Math.abs(r.n) + "/" + r.d, h: sg + fracH(Math.abs(r.n), r.d) }; }
  /* k 一律写成分数 */
  function fk(x){ const r = JY.rat(x, 400); if (!r || r.d === 1) return { s: num(x), h: num(x) }; return { s: r.n + "/" + r.d, h: fracH(r.n, r.d) }; }
  /* √(有理数 v2) 化成最简形式 */
  function rootOf(v2){
    const r = JY.rat(v2, 400); if (!r || r.n <= 0) return null;
    let N = r.n * r.d, k = 1, m = N; for (let q = 2; q * q <= m; q++) while (m % (q * q) === 0){ m /= q * q; k *= q; }
    const g0 = (a, b) => { while (b){ [a, b] = [b, a % b]; } return a; }, gg = g0(k, r.d), K = k / gg, D = r.d / gg;
    if (m === 1) return { ...fr(K / D), rat: true };
    if (m * K * K > 400 || D > 12) return null;            // 太繁的根式就只写近似值
    const cs = (K === 1 ? "" : K) + "√{" + m + "}", ch = (K === 1 ? "" : K) + sqrtH(m);
    return D === 1 ? { s: cs, h: ch } : { s: cs + "/" + D, h: fracH(ch, D) };
  }
  const sq = x => { const f = fr(x); return f.s.includes("/") ? "(" + f.s + ")^{2}" : (x < 0 ? "(" + f.s + ")" : f.s) + "^{2}"; };

  /* ---------- 计算（数学坐标：O 为原点，OB 沿 x 轴正方向） ---------- */
  function core(P){
    const r = P.r, b = P.ob, m = {};
    m.O = [0, 0]; m.B = [b, 0]; m.A = [P.ax, P.ay]; m.C = [r * r / b, 0]; m.Hf = [P.ax, 0];
    const kk = r / b, AC = geo.dist(m.A, m.C);
    const ts = geo.lineCircle(m.A, m.C, m.O, r);           // 线段 AC 与圆的交点（A 在圆外、C 在圆内，取靠 A 的那个之后的……）
    // 从 A 走向 C，先碰到圆的那个点
    m.P0 = ts.length ? ts.reduce((p, q) => geo.dist(q, m.A) < geo.dist(p, m.A) ? q : p) : m.C;
    return { r, b, kk, m, AC, oc: r * r / b };
  }
  function check(P){
    if (P.ob < P.r + 0.5) return `OB = ${num(P.ob)} 应比半径 r = ${num(P.r)} 至少大 0.5（B 在圆外，k = r/OB < 1）。请加大 ob 或减小 r。`;
    const oa = Math.hypot(P.ax, P.ay);
    if (oa < P.r + 0.5) return `A 到圆心的距离约 ${num(oa)}，应比半径 ${num(P.r)} 至少大 0.5（A 在圆外）。请把 A 移远一些。`;
    if (Math.hypot(P.ax - P.ob, P.ay) < 0.8) return "A 与 B 几乎重合，请把 A 移开一些。";
    return null;
  }
  function build(P){
    const c = core(P), { m, r } = c;
    const f = fitPoints([[-r, -r], [r, r], m.A, m.B], BOX, { maxU: 90 }), s = {};
    for (const key in m) s[key] = f.P(m[key]);
    const Rp = r * f.u;
    // 选一个“任意位置”的 P：离 P0、A、B 方向都远，△OPC、△OBP 不扁
    const ph0 = Math.atan2(m.P0[1], m.P0[0]);
    let best = null;
    for (let i = 0; i < 72; i++){ const ph = i / 72 * 2 * Math.PI, q = [r * Math.cos(ph), r * Math.sin(ph)], qs = f.P(q);
      const dAng = Math.abs(Math.atan2(Math.sin(ph - ph0), Math.cos(ph - ph0)));
      const sc = Math.min(dAng * 1.2, Math.abs(Math.sin(ph)) * 2.2, Math.abs(Math.sin(ph - Math.atan2(m.A[1], m.A[0]))) * 2.5, geo.dist(qs, s.A) / 60, geo.dist(qs, s.B) / 60) + (Math.sin(ph) * (m.A[1] >= 0 ? 1 : -1) > 0 ? 0.15 : 0);
      if (!best || sc > best.sc) best = { sc, ph }; }
    const phS = best.ph; m.P = [r * Math.cos(phS), r * Math.sin(phS)]; s.P = f.P(m.P);
    let d = ph0 - phS; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const phAlt = phS - Math.sign(d || 1) * Math.min(0.9, Math.PI - Math.abs(d));   // 第 5 步来回滑动的另一端（背离 P0 的一侧）
    // ---- 标注 ----
    const pc = makePlacer(BND), lab = {};
    pc.circ(s.O, Rp, 400); pc.seg(s.O, s.B, 400); pc.seg(s.A, s.P, 300); pc.seg(s.B, s.P, 300); pc.seg(s.C, s.P, 300); pc.seg(s.O, s.P, 300); pc.seg(s.A, s.C, 300);
    if (Math.abs(m.A[1]) > 1e-9) pc.seg(s.A, s.Hf, 250);
    ["O", "A", "B", "C", "P", "P0", "Hf"].forEach(k => pc.pt(s[k]));
    const zO = geo.add(s.O, geo.mul(geo.unit(geo.add(geo.unit(geo.sub(s.P, s.O)), [1, 0])), 34)); pc.rect([zO[0] - 12, zO[1] - 12, zO[0] + 12, zO[1] + 12]);
    const down = m.A[1] >= 0 ? [0, 1] : [0, -1];   // OB 上远离 A 的一侧（屏幕）
    lab.O = pc.place(s.O, "`O`", 21, [-1, down[1] * 0.6]);
    lab.B = pc.place(s.B, "`B`", 21, [1, down[1] * 0.3]);
    lab.C = pc.place(s.C, "`C`", 21, down);
    lab.A = pc.place(s.A, "`A`", 21, geo.sub(s.A, s.O));
    lab.P0 = pc.place(s.P0, "`P`_{0}", 21, geo.sub(s.P0, s.O));
    lab.P = pc.place(s.P, "`P`", 21, geo.sub(s.P, s.O));
    lab.r = pc.place(geo.mid(s.O, s.P), num(r), 18, [-(s.P[1] - s.O[1]), s.P[0] - s.O[0]], 3);
    lab.ob = pc.place(geo.lerp(s.C, s.B, 0.5), "`OB` = " + num(c.b), 18, down, 3);
    lab.oc = pc.place(geo.mid(s.O, s.C), fr(c.oc).s, 18, down, 3);
    const hN = Math.abs(P.ax) < 1e-9 ? "O" : Math.abs(P.ax - c.b) < 1e-9 ? "B" : "H";   // 垂足与 O 或 B 重合时直接用它的名字
    if (Math.abs(m.A[1]) > 1e-9 && hN === "H") lab.H = pc.place(s.Hf, "`H`", 20, down);
    return { ...c, f, s, Rp, phS, ph0, phAlt, lab, hN };
  }

  function texts(P, B){
    const k = fk(B.kk).s, kS = "(" + k + ")", oc = fr(B.oc).s, acR = rootOf(B.AC * B.AC);
    const ay = P.ay, ch = P.ax - B.oc;
    const acS = acR ? "= " + (acR.rat ? acR.s : acR.s + " ≈ " + num(B.AC)) : "≈ " + num(B.AC);
    const hN = B.hN, how = Math.abs(ay) < 1e-9 ? `\`A\`、\`C\` 都在直线 \`OB\` 上` : `\`AC\` = √{\`A${hN}\`^{2} + \`C${hN}\`^{2}} = √{${sq(Math.abs(ay))} + ${sq(Math.abs(ch))}}`;
    return [[`\`k\` = \`r\` ÷ \`OB\` = ${num(B.r)} ÷ ${num(B.b)} = ${k}`, `\`P\` 在 ⊙\`O\` 上，求 \`PA\` + ${kS}\`PB\` 的最小值`],
      [`\`OC\` = \`r\`^{2} ÷ \`OB\` = ${sq(B.r).replace("^{2}", "^{2}")} ÷ ${num(B.b)} = ${oc}`, `在 \`OB\` 上取点 \`C\`，使 \`OC\` = ${oc}`],
      [`\`OC\` ÷ \`OP\` = \`OP\` ÷ \`OB\` = ${k}，∠\`COP\` = ∠\`POB\``, "△`OPC` ∽ △`OBP`"],
      ["相似三角形对应边成比例", `\`PC\` ÷ \`PB\` = \`OP\` ÷ \`OB\` = ${k}，\`PC\` = ${kS}\`PB\``],
      [null, null],
      [how, `最小值 = \`AC\` ${acS}`]];
  }

  return {
    id: "math-model-apollonius", subject: "数学", module: "几何模型", title: "阿氏圆",
    desc: "阿氏圆模型：P 在 ⊙O（半径 r）上，B 在圆外，求 PA + k·PB 的最小值，其中 k = r/OB。在 OB 上取 C 使 OC = r²/OB，由 △OPC ∽ △OBP 得 PC = k·PB，把问题化为 PA + PC ≥ AC，A、P、C 共线时最小。",
    kps: ["阿氏圆模型（阿波罗尼斯圆）", "PA + k·PB 型最值", "相似三角形的判定（两边成比例且夹角相等）", "两点之间线段最短", "勾股定理"],
    params: [
      { key: "r", label: "r：⊙O 的半径", min: 1, max: 3, step: 0.5 },
      { key: "ob", label: "OB：B 到圆心的距离（k = r ÷ OB）", min: 3, max: 8, step: 0.5 },
      { key: "ax", label: "A 的横坐标（以 O 为原点，OB 方向为 x 轴）", min: -4, max: 8, step: 0.5 },
      { key: "ay", label: "A 的纵坐标", min: 0, max: 6, step: 0.5 } ],
    presets: [
      { name: "k = 1/2（正方形中）", p: { r: 2, ob: 4, ax: 4, ay: 4 } },
      { name: "k = 1/3", p: { r: 2, ob: 6, ax: 0, ay: 4 } },
      { name: "k = 2/3，A 在左上方", p: { r: 2, ob: 3, ax: -2, ay: 3 } },
      { name: "k = 1/2，A 在直线 OB 上", p: { r: 2, ob: 4, ax: -4, ay: 0 } },
      { name: "填错的例子（B 在圆内）", p: { r: 3, ob: 2, ax: 4, ay: 4 }, bad: true } ],
    validate: check,
    stepNames: ["提出问题", "取点 C", "两三角形相似", "对应边成比例", "线段最短", "求最小值"],
    dur: [1300, 1600, 1800, 1600, 2600, 1900],
    caption(P, s){
      const B = build(P), k = fk(B.kk).h, oc = fr(B.oc).h, acR = rootOf(B.AC * B.AC);
      const acH = acR ? (acR.rat ? acR.h : acR.h + " ≈ " + num(B.AC)) : "≈ " + num(B.AC);
      switch (s){
        case 0: return `⊙<i>O</i> 的半径为 ${num(B.r)}，<i>OB</i> = ${num(B.b)}，<i>P</i> 在圆上运动。求 <i>PA</i> + ${k}<i>PB</i> 的最小值（${k} = <i>r</i> ÷ <i>OB</i>）。`;
        case 1: return `在 <i>OB</i> 上取点 <i>C</i>，使 <i>OC</i> = <i>r</i><sup>2</sup> ÷ <i>OB</i> = ${oc}。这样 <i>OC</i> : <i>OP</i> = <i>OP</i> : <i>OB</i> = ${k}。`;
        case 2: return `△<i>OPC</i> 与 △<i>OBP</i> 有公共角 ∠<i>O</i>，夹这个角的两边成比例，所以 <b>△<i>OPC</i> ∽ △<i>OBP</i></b>。`;
        case 3: return `相似三角形对应边成比例：<i>PC</i> : <i>PB</i> = <i>OP</i> : <i>OB</i> = ${k}，即 <b><i>PC</i> = ${k}<i>PB</i></b>。`;
        case 4: return `于是 <i>PA</i> + ${k}<i>PB</i> = <b><i>PA</i> + <i>PC</i></b>。<i>A</i>、<i>C</i> 是定点，两点之间线段最短：<i>PA</i> + <i>PC</i> ≥ <i>AC</i>。`;
        default: return `连接 <i>AC</i> 交 ⊙<i>O</i> 于 <i>P</i><sub>0</sub>，<i>P</i> 在 <i>P</i><sub>0</sub> 时取等号。<b><i>PA</i> + ${k}<i>PB</i> 的最小值是 <i>AC</i> ${acH.startsWith("≈") ? acH : "= " + acH}</b>。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { s: p, lab, f, r } = B, TX = texts(P, B), kT = "(" + fk(B.kk).s + ")";
      const v = i => vis(s, k, i), a0 = v(0), a1 = v(1), a2 = v(2), a3 = v(3), a4 = v(4), a5 = v(5);
      RT(g, 24, 38, `阿氏圆：求 \`PA\` + ${kT}\`PB\` 的最小值`, { size: 27, fill: "main", weight: 600, halo: false });
      const lb = (key, txt, o = {}) => { if (lab[key] && (o.opacity == null || o.opacity > 0)) T(g, lab[key].x, lab[key].y, txt, { size: o.size || 21, anchor: "middle", fill: o.fill || "ink", opacity: o.opacity, weight: o.weight }); };
      const bottom = () => TX.forEach((x, i) => { const o = v(i) * (1 - v(i + 1)); if (o <= 0) return;
        if (x[0]) RT(g, 480, 512, x[0], { size: 20, anchor: "middle", fill: "aux", opacity: sub(o, 0.3, 0.8) });
        if (x[1]) RT(g, 480, 552, x[1], { size: x[1].length > 44 ? 23 : 25, anchor: "middle", fill: i === 0 ? "ink" : i >= 4 ? "ok" : "key", weight: 600, opacity: sub(o, 0.3, 0.8) }); });

      // 当前 P：第 5 步来回滑，第 6 步滑到 P0
      let ph = B.phS;
      if (s === 4){ const e = sub(k, 0.05, 0.95); ph = e < 0.5 ? lerp(B.phS, B.phAlt, ease(e * 2)) : lerp(B.phAlt, B.phS, ease(e * 2 - 1)); }
      else if (s >= 5){ let tg = B.ph0; while (tg - B.phS > Math.PI) tg -= 2 * Math.PI; while (tg - B.phS < -Math.PI) tg += 2 * Math.PI; ph = lerp(B.phS, tg, ease(sub(a5, 0.3, 0.8))); }
      const Pm = [r * Math.cos(ph), r * Math.sin(ph)], Pn = f.P(Pm);
      const fin = s >= 5, moving = s === 4 || (fin && a5 < 1), fo = fin ? 1 - sub(a5, 0.75, 0.9) : 1;

      // 圆、OB
      circle(g, p.O, B.Rp, { stroke: "ink", width: 2.6, progress: ease(sub(a0, 0, 0.4)) });
      seg(g, p.O, p.B, { width: 2.4, progress: ease(sub(a0, 0.1, 0.4)) });
      lb("ob", "`OB` = " + num(B.b), { size: 18, opacity: sub(a0, 0.3, 0.6) * (1 - 0.5 * a1) });
      // 第 3 步：两个三角形
      if (a2 > 0 && a4 < 1){
        const o = sub(a2, 0, 0.6) * (1 - a4);
        poly(g, [p.O, p.B, p.P], { stroke: "key", width: 2, fill: "keyS", fillOpacity: 0.55, opacity: o });
        poly(g, [p.O, p.P, p.C], { stroke: "main", width: 2.4, fill: "mainS", fillOpacity: 0.8, opacity: sub(a2, 0.3, 0.9) * (1 - a4) });
        angleMark(g, p.P, p.O, p.B, { r: 26, color: "alt", width: 2.2, opacity: sub(a2, 0.5, 1) * (1 - a4) });
      }
      // 第 6 步：AH、AC
      if (a5 > 0){
        if (Math.abs(P.ay) > 1e-9){ const o = sub(a5, 0.75, 1); seg(g, p.A, p.Hf, { color: "aux", width: 2, dash: "6 6", opacity: o });
          if (o > 0 && geo.dist(p.Hf, p.C) > 14){ rightAngle(g, p.A, p.Hf, p.C, { color: "aux", opacity: o }); }
          if (o > 0 && geo.dist(p.Hf, p.C) > 4) seg(g, p.Hf, p.C, { color: "aux", width: 2, dash: "6 6", opacity: o });
          lb("H", "`H`", { size: 20, fill: "aux", opacity: o }); }
      }
      if (a4 > 0) seg(g, p.A, p.C, { color: fin ? "ok" : "aux", width: fin ? 3.6 : 2.2, dash: fin && a5 > 0.3 ? null : "8 6", progress: s === 4 ? ease(sub(a4, 0.75, 1)) : 1, opacity: 1 });
      // P 与 PA、PB、PC、OP
      if (a0 > 0){
        const o = sub(a0, 0.4, 0.9);
        seg(g, p.O, Pn, { color: "aux", width: 2, opacity: o * (s >= 4 ? 0.5 : 1) * fo });
        if (s < 4 || !moving) lb("r", num(r), { size: 18, fill: "aux", opacity: o * (s >= 4 ? 0.5 : 1) * (fin ? 0 : 1) });
        seg(g, p.A, Pn, { color: "main", width: 3, opacity: o * fo });
        seg(g, p.B, Pn, { color: "key", width: 3, opacity: o * (1 - (a3 > 0 ? 0.55 * sub(a3, 0.5, 1) : 0)) * (1 - a5) });
        if (a1 > 0){ seg(g, Pn, p.C, { color: s >= 3 ? "key" : "aux", width: s >= 3 ? 3.4 : 2.2, dash: s >= 3 ? null : "6 5", progress: s === 1 ? ease(sub(a1, 0.5, 1)) : 1, opacity: fo }); }
        dot(g, Pn, { r: 5.5, color: "main", opacity: o * fo });
        if (moving){ const dP = geo.unit(geo.sub(Pn, p.O)); T(g, Pn[0] + dP[0] * 22, Pn[1] + dP[1] * 22 + 7, "`P`", { size: 21, anchor: "middle", fill: "main", opacity: s === 4 ? 1 : 1 - sub(a5, 0.3, 0.5) }); }
        else if (!fin) lb("P", "`P`", { fill: "main", opacity: o });
      }
      if (s === 4){ const pa = geo.dist(B.m.A, Pm), pcv = geo.dist(Pm, B.m.C);
        RT(g, 480, 512, `\`PA\` + \`PC\` ≈ ${num(pa)} + ${num(pcv)} = ${num(pa + pcv)}，\`AC\` ≈ ${num(B.AC)}`, { size: 21, anchor: "middle", fill: "aux" });
        RT(g, 480, 552, `\`PA\` + ${kT}\`PB\` = \`PA\` + \`PC\` ≥ \`AC\``, { size: 25, anchor: "middle", fill: "main", weight: 600 }); }
      // 第 6 步：P0
      if (a5 > 0){ const o = sub(a5, 0.7, 0.9); dot(g, p.P0, { r: 6 * easeOut(o), color: "ok" }); lb("P0", "`P`_{0}", { fill: "ok", weight: 600, opacity: o }); if (s === 5) pulse(g, p.P0, sub(a5, 0.8, 1), "ok", 8); }
      // 第 2 步：C
      if (a1 > 0){ const o = sub(a1, 0, 0.5); dot(g, p.C, { r: 5 * easeOut(o), color: "key" }); lb("C", "`C`", { fill: "key", opacity: o });
        lb("oc", fr(B.oc).s, { size: 18, fill: "key", opacity: o }); if (s === 1) pulse(g, p.C, o, "key", 7); }
      // 定点
      dot(g, p.O, { r: 4.5, opacity: sub(a0, 0, 0.3) }); lb("O", "`O`", { opacity: sub(a0, 0, 0.3) });
      dot(g, p.B, { r: 5, opacity: sub(a0, 0.2, 0.5) }); lb("B", "`B`", { opacity: sub(a0, 0.2, 0.5) });
      dot(g, p.A, { r: 5.5, opacity: sub(a0, 0.2, 0.5) }); lb("A", "`A`", { opacity: sub(a0, 0.2, 0.5) });
      if (s !== 4) bottom();
    }
  };
})());
