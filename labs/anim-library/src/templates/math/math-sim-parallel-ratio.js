/* 平行线分线段成比例：A 字型 / 8 字型，DE ∥ BC，用真实长度验证比例，得到相似三角形 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, rat, fracH, fracT, geo, seg, poly, dot, angleMark, parMark, labelPt, pulse, fitPoints, card } = JY;
  const TYPES = ["A", "X"], NAMES = ["A 字型", "8 字型"];

  const textW = (s, size) => { let w = 0; for (const ch of String(s).replace(/[`{}_^]/g, "")) w += ch.charCodeAt(0) >= 0x2e80 ? 1 : 0.56; return w * size; };
  /* 比值写成最简分数 [分子, 分母]（字符串）；化不成简单分数就写小数 */
  const fr = v => { const r = rat(v, 100); return r ? (r.d === 1 ? [num(r.n), "1"] : [num(r.n), num(r.d)]) : [num(v, 3), "1"]; };
  const frH = v => { const f = fr(v); return f[1] === "1" ? f[0] : fracH(f[0], f[1]); };
  const H = s => String(s).replace(/`([^`]*)`/g, "<i>$1</i>");

  function freeDir(p, nb){
    const angs = nb.filter(q => geo.dist(p, q) > 1).map(q => Math.atan2(q[1] - p[1], q[0] - p[0])).sort((a, b) => a - b);
    if (!angs.length) return { d: [0, -1], gap: 7 };
    let best = -1, at = 0;
    angs.forEach((a, i) => { const b = i + 1 < angs.length ? angs[i + 1] : angs[0] + 2 * Math.PI; if (b - a > best){ best = b - a; at = (a + b) / 2; } });
    return { d: [Math.cos(at), Math.sin(at)], gap: best };
  }
  function segLab(g, a, b, text, away, o = {}){
    const size = o.size || 18, w = textW(text, size);
    if (geo.dist(a, b) < w + 26) return;
    const m = geo.lerp(a, b, o.t == null ? 0.5 : o.t), u = geo.unit(geo.sub(b, a)); let n = [-u[1], u[0]];
    if (geo.dot(n, geo.sub(away, m)) > 0) n = [-n[0], -n[1]];
    const ext = Math.abs(n[0]) * w / 2 + Math.abs(n[1]) * size * 0.45, d = 10 + ext;
    T(g, m[0] + n[0] * d, m[1] + n[1] * d + size * 0.35, text, { size, anchor: "middle", fill: o.fill || "ink", opacity: o.opacity });
  }
  /* 一行式子：字符串照写，[分子, 分母] 写成竖式分数。y 是分数线的高度。宽度按实际排出来的文字量 */
  const tw = (el, txt, size) => { try { const w = el.getComputedTextLength(); if (w > 0) return w; } catch (e) {} return textW(txt, size); };
  function row(g, x, y, items, o = {}){
    const size = o.size || 19, st = { size, fill: o.fill || "ink", weight: o.weight, halo: false };
    const gg = S(g, "g", { opacity: o.opacity }); let cx = x;
    items.forEach(it => {
      if (typeof it === "string"){ const pre = /^\s/.test(it) ? 5 : 0, post = /\s$/.test(it) ? 5 : 0;      // 首尾空格在 SVG 里会被吞掉，自己补
        const el = T(gg, cx + pre, y + size * 0.35, it.trim(), st); cx += pre + tw(el, it.trim(), size) + post; return; }
      if (it[1] === "1"){ const el = T(gg, cx + 3, y + size * 0.35, it[0], st); cx += tw(el, it[0], size) + 6; return; }
      const fg = S(gg, "g", {}), a = T(fg, 0, -size * 0.32, it[0], { ...st, anchor: "middle" }), b = T(fg, 0, size * 0.95, it[1], { ...st, anchor: "middle" });
      const w = Math.max(tw(a, it[0], size), tw(b, it[1], size)) + 8;
      fg.setAttribute("transform", `translate(${(cx + 3 + w / 2).toFixed(1)} ${y})`);
      S(fg, "line", { x1: -w / 2, y1: 0, x2: w / 2, y2: 0, stroke: o.fill || "ink", "stroke-width": 1.5 });
      cx += w + 6;
    });
  }

  function build(P){
    const a = P.bc, b = P.ac, c = P.ab, k = P.k, X = P.type === "X";
    const x = (c * c + a * a - b * b) / (2 * a), y = Math.sqrt(Math.max(0, c * c - x * x));
    const m = { B: [0, 0], C: [a, 0], A: [x, y] };
    const s = X ? -k : k;
    m.D = geo.add(m.A, geo.mul(geo.sub(m.B, m.A), s)); m.E = geo.add(m.A, geo.mul(geo.sub(m.C, m.A), s));
    const f = fitPoints(X ? [m.A, m.B, m.C, m.D, m.E] : [m.A, m.B, m.C], [80, 95, 545, 525], { maxU: 95 });
    const Q = {}; for (const key in m) Q[key] = f.P(m[key]);
    const L = { AD: k * c, DB: (1 - k) * c, AE: k * b, EC: (1 - k) * b, DE: k * a, AB: c, AC: b, BC: a };
    return { X, k, Q, L, G: geo.centroid([Q.A, Q.B, Q.C]) };
  }

  return {
    id: "math-sim-parallel-ratio", subject: "数学", module: "相似", title: "平行线分线段成比例",
    desc: "给出三角形三边、类型（A 字型 / 8 字型）和 AD : AB 的值，作 DE ∥ BC，用真实长度验证 AD/DB = AE/EC、AD/AB = AE/AC = DE/BC，得到 △ADE ∽ △ABC。",
    kps: ["平行线分线段成比例定理", "平行于三角形一边的直线截其他两边", "A 字型与 8 字型相似", "相似三角形的判定（平行线法）"],
    params: [
      { key: "type", label: "类型", values: TYPES, names: NAMES },
      { key: "k", label: "AD : AB 的值", min: 0.2, max: 1.2, step: 0.1 },
      { key: "ab", label: "AB 的长", min: 4, max: 10, step: 1 },
      { key: "ac", label: "AC 的长", min: 4, max: 10, step: 1 },
      { key: "bc", label: "BC 的长", min: 4, max: 10, step: 1 } ],
    presets: [
      { name: "A 字型", p: { type: "A", k: 0.4, ab: 10, ac: 8, bc: 9 } },
      { name: "8 字型", p: { type: "X", k: 0.6, ab: 8, ac: 7, bc: 9 } },
      { name: "D 是中点（中位线）", p: { type: "A", k: 0.5, ab: 8, ac: 6, bc: 10 } },
      { name: "8 字型（两个三角形全等）", p: { type: "X", k: 1, ab: 6, ac: 5, bc: 7 } },
      { name: "A 字型（D 靠近 B）", p: { type: "A", k: 0.8, ab: 9, ac: 10, bc: 6 } },
      { name: "填错的例子（D 跑出 AB）", p: { type: "A", k: 1.2, ab: 10, ac: 8, bc: 9 }, bad: true } ],
    validate(P){
      const [a, b, c] = [P.bc, P.ac, P.ab];
      if (a + b <= c || a + c <= b || b + c <= a) return `三边 AB = ${num(c)}、AC = ${num(b)}、BC = ${num(a)} 围不成三角形。请让任意两边之和大于第三边。`;
      const ang = [Math.acos((b * b + c * c - a * a) / (2 * b * c)), Math.acos((a * a + c * c - b * b) / (2 * a * c)), Math.acos((a * a + b * b - c * c) / (2 * a * b))].map(geo.deg);
      if (Math.min(...ang) < 20) return `这个三角形太扁了（最小的角只有 ${num(Math.min(...ang), 0)}°），点和线会挤在一起。请让三边长更接近一些。`;
      const bd = build(P), de = geo.dist(bd.Q.D, bd.Q.E);
      if (de < 60) return `按这组数画出来，小三角形 ADE 太小（DE 在图上只有 ${Math.round(de)} 像素）。请把 k 调大一些，或让三边长更接近一些。`;
      if (P.type === "A" && P.k > 0.8 + 1e-9) return `A 字型的 D 在边 AB 上，AD : AB 要在 0.2 ~ 0.8 之间（现在是 ${num(P.k)}）。D 在 BA 的延长线上请用 8 字型。`;
      if (P.type === "X" && P.k < 0.3 - 1e-9) return `8 字型的 AD : AB 至少取 0.3（现在是 ${num(P.k)}），否则上面的小三角形太小看不清。`;
      return null;
    },
    stepNames: ["画图形", "作平行线", "分线段成比例", "三边成比例", "相似三角形"],
    dur: [1500, 1400, 1800, 1800, 1700],
    caption(P, s){
      const { X, k, L } = build(P), n = v => num(v, 2);
      switch (s){
        case 0: return X ? `△<i>ABC</i> 中，<i>AB</i> = ${n(L.AB)}，<i>AC</i> = ${n(L.AC)}，<i>BC</i> = ${n(L.BC)}。延长 <i>BA</i> 到点 <i>D</i>，使 <i>AD</i> = ${n(L.AD)}。`
          : `△<i>ABC</i> 中，<i>AB</i> = ${n(L.AB)}，<i>AC</i> = ${n(L.AC)}，<i>BC</i> = ${n(L.BC)}。点 <i>D</i> 在 <i>AB</i> 上，<i>AD</i> = ${n(L.AD)}。`;
        case 1: return X ? `过点 <i>D</i> 作 <i>DE</i> ∥ <i>BC</i>，交 <i>CA</i> 的延长线于点 <i>E</i>，图形像一个“8”字。` : `过点 <i>D</i> 作 <i>DE</i> ∥ <i>BC</i>，交 <i>AC</i> 于点 <i>E</i>，图形像一个“A”字。`;
        case 2: return X ? `<b>平行线分线段成比例</b>：<i>AD</i>/<i>AB</i> = ${frH(k)}，<i>AE</i>/<i>AC</i> = ${frH(k)}，对应线段的比相等。`
          : `<b>平行线分线段成比例</b>：<i>AD</i>/<i>DB</i> 和 <i>AE</i>/<i>EC</i> 都等于 ${frH(k / (1 - k))}。`;
        case 3: return X ? `第三组对应边也一样：<i>DE</i> = ${n(L.DE)}，<i>DE</i>/<i>BC</i> = ${frH(k)}。三组对应边的比都相等。`
          : `换成整条边也成立：<i>AD</i>/<i>AB</i> = <i>AE</i>/<i>AC</i> = <i>DE</i>/<i>BC</i> = ${frH(k)}。${Math.abs(k - 0.5) < 1e-9 ? "这时 <i>DE</i> 是中位线。" : ""}`;
        default: return X ? `<i>DE</i> ∥ <i>BC</i>，内错角相等：∠<i>D</i> = ∠<i>B</i>，∠<i>E</i> = ∠<i>C</i>，所以 <b>△<i>ADE</i> ∽ △<i>ABC</i></b>，相似比 ${frH(k)}。`
          : `<i>DE</i> ∥ <i>BC</i>，同位角相等：∠<i>ADE</i> = ∠<i>B</i>，∠<i>AED</i> = ∠<i>C</i>，所以 <b>△<i>ADE</i> ∽ △<i>ABC</i></b>，相似比 ${frH(k)}。`;
      }
    },
    draw(g, P, s, k){
      const { X, Q, L, G } = build(P), kk = P.k, n = v => num(v, 2);
      const { A, B, C, D, E } = Q;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, "平行线分线段成比例 · " + NAMES[TYPES.indexOf(P.type)], { size: 27, fill: "main", weight: 600, halo: false });

      // 相似三角形涂色（最后一步）
      if (a4 > 0){ poly(g, [A, B, C], { fill: "mainS", stroke: "none", opacity: sub(a4, 0, 0.4) }); poly(g, [A, D, E], { fill: "keyS", stroke: "none", opacity: sub(a4, 0.1, 0.5) }); }
      // 三角形
      seg(g, B, C, { progress: ease(sub(a0, 0, 0.3)) });
      seg(g, C, A, { progress: ease(sub(a0, 0.2, 0.5)) });
      seg(g, A, B, { progress: ease(sub(a0, 0.4, 0.7)) });
      if (X){ seg(g, A, D, { progress: ease(sub(a0, 0.65, 0.95)) }); if (a1 > 0) seg(g, A, E, { progress: ease(sub(a1, 0, 0.35)) }); }
      // 平行线
      if (a1 > 0){
        seg(g, D, E, { color: "key", width: 3, progress: ease(sub(a1, X ? 0.3 : 0, X ? 0.8 : 0.6)) });
        const o = sub(a1, 0.75, 1); parMark(g, D, E, 1, { color: "key", opacity: o }); parMark(g, B, C, 1, { color: "key", opacity: o });
      }
      // 最后一步：对应角
      if (a4 > 0){
        const r = 24;
        angleMark(g, A, D, E, { r, color: "main", fill: "mainS", progress: sub(a4, 0.3, 0.6) });
        angleMark(g, A, B, C, { r, color: "main", fill: "mainS", progress: sub(a4, 0.3, 0.6) });
        angleMark(g, A, E, D, { r: r + 4, color: "ok", fill: "okS", double: true, progress: sub(a4, 0.5, 0.8) });
        angleMark(g, A, C, B, { r: r + 4, color: "ok", fill: "okS", double: true, progress: sub(a4, 0.5, 0.8) });
      }
      // 线段长度
      if (a2 > 0){
        const o = sub(a2, 0, 0.5);
        if (X){ segLab(g, D, A, n(L.AD), E, { fill: "key", opacity: o }); segLab(g, A, B, n(L.AB), C, { fill: "main", opacity: o });
          segLab(g, E, A, n(L.AE), D, { fill: "key", opacity: o }); segLab(g, A, C, n(L.AC), B, { fill: "main", opacity: o }); }
        else { segLab(g, A, D, n(L.AD), C, { fill: "key", opacity: o }); segLab(g, D, B, n(L.DB), C, { fill: "main", opacity: o });
          segLab(g, A, E, n(L.AE), B, { fill: "key", opacity: o }); segLab(g, E, C, n(L.EC), B, { fill: "main", opacity: o }); }
      }
      if (a3 > 0){ const o = sub(a3, 0, 0.5); segLab(g, D, E, n(L.DE), A, { fill: "key", opacity: o, t: 0.3 }); segLab(g, B, C, n(L.BC), A, { fill: "main", opacity: o, t: 0.3 }); }

      // 点
      const nb = X ? { A: [B, C, D, E], B: [A, C], C: [A, B], D: [A, E], E: [A, D] } : { A: [B, C], B: [A, C], C: [A, B], D: [A, B, E], E: [A, C, D] };
      const op = { A: a0, B: a0, C: a0, D: X ? sub(a0, 0.8, 1) : sub(a0, 0.7, 1), E: sub(a1, 0.6, 1) };
      for (const key in op){ if (op[key] <= 0) continue; dot(g, Q[key], { r: 4, opacity: op[key] });
        const fd = freeDir(Q[key], nb[key]); labelPt(g, Q[key], "`" + key + "`", { dir: fd.d, dist: fd.gap < 1.7 ? 24 : 19, opacity: op[key] }); }
      if (s === 1) pulse(g, E, sub(a1, 0.6, 1), "key", 8);

      // 右侧板书
      const CX = 588, CY = 78, x0 = CX + 16;
      const rows = [];
      const F = (p, q) => ["`" + p + "`", "`" + q + "`"], NN = (p, q) => [n(L[p]), n(L[q])];
      rows.push({ st: 1, h: 34, it: ["`DE` ∥ `BC`"], fill: "key" });
      if (X){
        rows.push({ st: 2, h: 50, it: [F("AD", "AB"), " = ", NN("AD", "AB"), " = ", fr(kk)] });
        rows.push({ st: 2, h: 50, it: [F("AE", "AC"), " = ", NN("AE", "AC"), " = ", fr(kk)] });
        rows.push({ st: 2, h: 50, it: ["∴ ", F("AD", "AB"), " = ", F("AE", "AC")], fill: "key", weight: 600 });
        rows.push({ st: 3, h: 50, it: [F("DE", "BC"), " = ", NN("DE", "BC"), " = ", fr(kk)] });
        rows.push({ st: 3, h: 50, it: ["∴ ", F("AD", "AB"), " = ", F("AE", "AC"), " = ", F("DE", "BC")], fill: "key", weight: 600 });
        rows.push({ st: 4, h: 32, it: ["∵ `DE` ∥ `BC`"] }, { st: 4, h: 32, it: ["∴ ∠`D` = ∠`B`，∠`E` = ∠`C`（内错角）"] });
      } else {
        rows.push({ st: 2, h: 50, it: [F("AD", "DB"), " = ", NN("AD", "DB"), " = ", fr(kk / (1 - kk))] });
        rows.push({ st: 2, h: 50, it: [F("AE", "EC"), " = ", NN("AE", "EC"), " = ", fr(kk / (1 - kk))] });
        rows.push({ st: 2, h: 50, it: ["∴ ", F("AD", "DB"), " = ", F("AE", "EC")], fill: "key", weight: 600 });
        rows.push({ st: 3, h: 50, it: [F("AD", "AB"), " = ", NN("AD", "AB"), " = ", fr(kk)] });
        rows.push({ st: 3, h: 50, it: [F("AE", "AC"), " = ", NN("AE", "AC"), " = ", fr(kk)] });
        rows.push({ st: 3, h: 50, it: [F("DE", "BC"), " = ", NN("DE", "BC"), " = ", fr(kk)] });
        rows.push({ st: 4, h: 32, it: ["∵ `DE` ∥ `BC`"] }, { st: 4, h: 32, it: ["∴ ∠`ADE` = ∠`B`，∠`AED` = ∠`C`"] });
      }
      rows.push({ st: 4, h: 50, it: ["∴ △`ADE` ∽ △`ABC`，相似比 ", fr(kk)], fill: "key", weight: 600 });
      if (a1 > 0){
        const tot = rows.reduce((t, r) => t + r.h, 0);
        card(g, CX, CY, 352, tot + 20, { opacity: Math.min(1, a1 * 3) });
        let y = CY + 10;
        rows.forEach(r => { const av = vis(s, k, r.st), same = rows.filter(z => z.st === r.st), j = same.indexOf(r), m = same.length;
          if (av > 0) row(g, x0, y + r.h / 2, r.it, { fill: r.fill, weight: r.weight, opacity: sub(av, j / (m + 1), (j + 1.5) / (m + 1)) }); y += r.h; });
      }
    }
  };
})());
