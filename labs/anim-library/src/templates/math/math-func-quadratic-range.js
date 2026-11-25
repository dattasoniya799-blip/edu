/* 二次函数在给定范围内的最值：m ≤ x ≤ n，看对称轴在范围的左侧、内部还是右侧 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, num, card, pulse } = JY;
  const BOX = [56, 72, 590, 566], PX = 624, PW = 312, PY0 = 72, PY1 = 566;
  const fmt = v => num(v, 4), fr = v => JY.numFrac(v, 24), frH = v => JY.numH(v, 24);

  /* ---- 文字宽度估计与摆放（避免标注互相重叠、压线） ---- */
  const cw = ch => /[　-鿿＀-￯]/.test(ch) ? 1 : /[A-Z]/.test(ch) ? 0.68 : /[a-z0-9]/.test(ch) ? 0.53 : /\s/.test(ch) ? 0.26 : /[−+=<>≤≥]/.test(ch) ? 0.6 : 0.36;
  function tw(s, size){ let w = 0, m; const re = /_\{([^}]*)\}|\^\{([^}]*)\}|([^_^]+|[_^])/g; s = String(s).replace(/`/g, "");
    while ((m = re.exec(s))){ const t = m[1] != null ? m[1] : m[2] != null ? m[2] : m[3], f = m[3] != null ? 1 : 0.68; for (const ch of t) w += size * f * cw(ch); } return w; }
  function dense(pts, step = 4){ const out = []; for (let i = 0; i < pts.length; i++){ const p = pts[i]; if (!isFinite(p[0]) || !isFinite(p[1])) continue;
    if (out.length){ const q = out[out.length - 1], d = Math.hypot(p[0] - q[0], p[1] - q[1]), n = Math.min(400, Math.ceil(d / step)); for (let j = 1; j < n; j++) out.push([lerp(q[0], p[0], j / n), lerp(q[1], p[1], j / n)]); }
    out.push(p); } return out; }
  function placer(box){ const rs = [], lines = [];
    const ov = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    return { block(r){ rs.push(r); }, line(pts, wt = 10){ const d = dense(pts); d.wt = wt; lines.push(d); },
      put(cands, text, size){ let best = null, bs = Infinity; const w = tw(text, size);
        cands.forEach((c, i) => { const x0 = c[2] === "middle" ? c[0] - w / 2 : c[2] === "end" ? c[0] - w : c[0], r = [x0 - 3, c[1] - size * 0.8 - 2, x0 + w + 3, c[1] + size * 0.3 + 2];
          let pen = i * 0.01; if (r[0] < box[0] || r[1] < box[1] || r[2] > box[2] || r[3] > box[3]) pen += 1000;
          for (const q of rs) if (ov(r, q)) pen += 100;
          for (const L of lines) { let hit = 0; for (const p of L) if (p[0] > r[0] && p[0] < r[2] && p[1] > r[1] && p[1] < r[3]) hit++; if (hit) pen += L.wt + hit * 0.05; }
          if (pen < bs){ bs = pen; best = { x: c[0], y: c[1], anchor: c[2], r }; } });
        rs.push(best.r); return best; } }; }
  const around = (p, size, d = 14) => { const h = size * 0.35; return [[p[0] + d, p[1] - d * 0.6 + h * 0.4, "start"], [p[0] - d, p[1] - d * 0.6 + h * 0.4, "end"], [p[0] + d, p[1] + d + size * 0.62, "start"], [p[0] - d, p[1] + d + size * 0.62, "end"],
    [p[0], p[1] - d - 2, "middle"], [p[0], p[1] + d + size * 0.8, "middle"], [p[0] + d + 2, p[1] + h, "start"], [p[0] - d - 2, p[1] + h, "end"],
    [p[0] + d * 2.2, p[1] - d * 1.6, "start"], [p[0] - d * 2.2, p[1] - d * 1.6, "end"], [p[0] + d * 2.2, p[1] + d * 2 + h, "start"], [p[0] - d * 2.2, p[1] + d * 2 + h, "end"],
    [p[0] + d * 3.5, p[1] - d * 2.6, "start"], [p[0] - d * 3.5, p[1] - d * 2.6, "end"], [p[0] + d * 3.5, p[1] + d * 3 + h, "start"], [p[0] - d * 3.5, p[1] + d * 3 + h, "end"],
    [p[0] + d * 5, p[1] + h, "start"], [p[0] - d * 5, p[1] + h, "end"], [p[0], p[1] - d * 3.2, "middle"], [p[0], p[1] + d * 3.2 + size * 0.8, "middle"]]; };
  /* 标注离点较远时，画一条细引线连到点上 */
  function leader(g, p, L, col, op){ const r = L.r, q = [clamp(p[0], r[0] + 3, r[2] - 3), clamp(p[1], r[1] + 3, r[3] - 3)], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < 24 || !(op > 0)) return; const u = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
    S(g, "line", { x1: p[0] + u[0] * 9, y1: p[1] + u[1] * 9, x2: q[0] - u[0] * 3, y2: q[1] - u[1] * 3, stroke: col, "stroke-width": 1.3, opacity: op }); }
  function line(g, x, y, s, o, maxW = PW - 28){ const t = T(g, x, y, s, { halo: false, ...o });
    try { const L = t.getBBox().width; if (L > maxW) t.setAttribute("transform", `translate(${x} ${y}) scale(${maxW / L}) translate(${-x} ${-y})`); } catch (e) {} return t; }
  function polyStr(cs){ let s = ""; for (const [v, x] of cs){ if (Math.abs(v) < 1e-12) continue; const m = Math.abs(v), body = (Math.abs(m - 1) < 1e-12 && x) ? x : fmt(m) + x;
      s += s ? (v < 0 ? " − " : " + ") + body : (v < 0 ? "−" : "") + body; } return s || "0"; }
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>");

  /* ---- 计算：对称轴位置、最大值点、最小值点 ---- */
  function derive(P){
    const { a, b, c, m, n } = P, f = x => a * x * x + b * x + c, h = -b / (2 * a), k = f(h), up = a > 0, eps = 1e-9;
    const where = h < m - eps ? "left" : h > n + eps ? "right" : "in";
    let maxX, minX;
    if (where === "in"){
      const dm = h - m, dn = n - h, far = Math.abs(dm - dn) < eps ? [m, n] : dm > dn ? [m] : [n];
      if (up){ minX = [h]; maxX = far; } else { maxX = [h]; minX = far; }
    } else {
      const inc = (where === "left") === up;          // 这一段上 y 随 x 增大而增大？
      maxX = [inc ? n : m]; minX = [inc ? m : n];
    }
    // 端点与顶点重合时只留一个
    const uniq = xs => xs.filter((x, i) => xs.findIndex(y => Math.abs(y - x) < eps) === i);
    maxX = uniq(maxX); minX = uniq(minX);
    return { f, h, k, up, where, maxX, minX, ymax: f(maxX[0]), ymin: f(minX[0]), inc: where === "in" ? null : (where === "left") === up };
  }

  function mkPlane(v){
    if (v.equal){ const u = Math.min((BOX[2] - BOX[0]) / (v.xmax - v.xmin), (BOX[3] - BOX[1]) / (v.ymax - v.ymin)), t = Math.max(1, JY.niceStep(u, 30));
      return JY.plane({ ...v, box: BOX, tickX: t, tickY: t }); }
    const ux = (BOX[2] - BOX[0]) / (v.xmax - v.xmin), uy = (BOX[3] - BOX[1]) / (v.ymax - v.ymin);
    return JY.plane({ ...v, box: BOX, equal: false, tickX: Math.max(1, JY.niceStep(ux, 34)), tickY: Math.max(1, JY.niceStep(uy, 30)) });
  }
  function fit(P){
    const d = derive(P), xs = [0, P.m - 1, P.n + 1, d.h], ys = [0, d.k, d.f(P.m), d.f(P.n)];
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const W = BOX[2] - BOX[0] - 80, H = BOX[3] - BOX[1] - 80, ux = W / (x1 - x0), uy = H / Math.max(y1 - y0, 1);
    if (uy >= 0.6 * ux){ const u = Math.min(ux, uy), mg = 40 / u; return { xmin: x0 - mg, xmax: x1 + mg, ymin: y0 - mg, ymax: y1 + mg, equal: true }; }
    return { xmin: x0 - 40 / ux, xmax: x1 + 40 / ux, ymin: y0 - 40 / uy, ymax: y1 + 40 / uy, equal: false };
  }

  function build(P, view){
    const d = derive(P), pl = mkPlane(view), { sx, sy, X0, X1, Y0, Y1 } = pl, { m, n } = P;
    const ax0 = clamp(sy(0), Y0, Y1), ay0 = clamp(sx(0), X0, X1);
    const pc = placer([X0 + 2, Y0 + 2, X1 - 2, Y1 - 2]);
    const pts = []; for (let i = 0; i <= 300; i++){ const x = pl.xl + (pl.xr - pl.xl) * i / 300, py = sy(d.f(x)); pts.push(py > Y0 - 40 && py < Y1 + 40 ? [sx(x), py] : [NaN, NaN]); }
    pc.line(pts); pc.line([[X0, ax0], [X1, ax0]]); pc.line([[ay0, Y0], [ay0, Y1]]);
    [m, n, d.h].forEach(x => pc.line([[sx(x), Y0], [sx(x), Y1]], 3));
    pc.block([X1 - 16, ax0 + 4, X1 + 22, ax0 + 30]); pc.block([ay0 - 28, Y0 - 30, ay0 - 4, Y0 + 4]);
    const MX = d.maxX.map(x => [sx(x), sy(d.f(x))]), MN = d.minX.map(x => [sx(x), sy(d.f(x))]);
    [...MX, ...MN].forEach(p => { pc.block([p[0] - 9, p[1] - 9, p[0] + 9, p[1] + 9]); pc.line([p, [ay0, p[1]]], 3); });
    // 标注：先最值点，再范围线、对称轴
    const ptxt = x => `(${fr(x)}, ${fr(d.f(x))})`;
    const maxL = d.maxX.map((x, i) => ({ t: ptxt(x), ...pc.put(around(MX[i], 18, 13), ptxt(x), 18) }));
    const minL = d.minX.map((x, i) => ({ t: ptxt(x), ...pc.put(around(MN[i], 18, 13), ptxt(x), 18) }));
    const vline = (x, txt, sz) => { const c = []; for (const t of [0.05, 0.95, 0.2, 0.8, 0.5, 0.35, 0.65]){ const y = lerp(Y0, Y1, t) + 6; c.push([sx(x) + 8, y, "start"], [sx(x) - 8, y, "end"]); } return { t: txt, ...pc.put(c, txt, sz) }; };
    const mL = vline(m, "`x` = " + fmt(m), 17), nL = vline(n, "`x` = " + fmt(n), 17), hL = vline(d.h, "`x` = " + fr(d.h), 17);
    return { ...d, pl, ax0, ay0, MX, MN, maxL, minL, mL, nL, hL };
  }

  const rng = P => `${fmt(P.m)} ≤ \`x\` ≤ ${fmt(P.n)}`;
  const xs = (arr, H) => arr.map(x => H ? frH(x) : fr(x)).join(" 或 ");

  return {
    id: "math-func-quadratic-range", subject: "数学", module: "函数", title: "二次函数在给定范围内的最值",
    desc: "给出 y = ax² + bx + c 和自变量范围 m ≤ x ≤ n，只看这一段图象，按对称轴在范围左侧、内部、右侧分情况找出最大值和最小值。讲闭区间上二次函数最值、取值范围时用。",
    kps: ["二次函数的最大值和最小值", "自变量在给定范围内的最值", "二次函数的增减性", "对称轴与范围的位置关系（分类讨论）"],
    params: [
      { key: "a", label: "a", min: -2, max: 2, step: 0.5 },
      { key: "b", label: "b", min: -6, max: 6, step: 1 },
      { key: "c", label: "c", min: -6, max: 6, step: 1 },
      { key: "m", label: "m（x 的最小值）", min: -5, max: 3, step: 0.5 },
      { key: "n", label: "n（x 的最大值）", min: -3, max: 5, step: 0.5 } ],
    presets: [
      { name: "对称轴在范围内", p: { a: 1, b: -2, c: -3, m: -1, n: 4 } },
      { name: "对称轴在范围左侧", p: { a: 1, b: -2, c: -3, m: 2, n: 4 } },
      { name: "对称轴在范围右侧", p: { a: 1, b: -2, c: -3, m: -2, n: 0 } },
      { name: "开口向下，对称轴在范围内", p: { a: -1, b: 2, c: 3, m: -1, n: 2 } },
      { name: "两端点离对称轴一样远", p: { a: 0.5, b: -1, c: -4, m: -2, n: 4 } },
      { name: "填错的例子（m 不小于 n）", p: { a: 1, b: -2, c: -3, m: 3, n: 1 }, bad: true } ],
    validate(P){
      if (P.a === 0) return "a 不能等于 0，否则不是二次函数。请让 a 取不为 0 的数，如 1 或 −1。";
      if (!(P.m < P.n)) return `范围的左端 m = ${fmt(P.m)} 必须小于右端 n = ${fmt(P.n)}。请把较小的数填给 m，较大的填给 n。`;
      return null;
    },
    stepNames: ["整条抛物线", "只看这一段", "对称轴在哪", "最大最小点", "结论"],
    dur: [1400, 1600, 1500, 1500, 1500],
    fit,
    needsRefit(P, v){ const pl = mkPlane(v), d = derive(P); return [[d.h, d.k], [P.m, d.f(P.m)], [P.n, d.f(P.n)]].some(([x, y]) => !pl.inside(x, y, 24)); },
    caption(P, s){
      const d = derive(P), e = html("`y` = " + polyStr([[P.a, "`x`^{2}"], [P.b, "`x`"], [P.c, ""]])), r = `${fmt(P.m)} ≤ <i>x</i> ≤ ${fmt(P.n)}`;
      switch (s){
        case 0: return `先画出整条抛物线 ${e}，开口向${d.up ? "上" : "下"}，顶点 (${frH(d.h)}, ${frH(d.k)})。`;
        case 1: return `只看 ${r} 这一段（加粗的部分），两个端点都取得到，其余部分不用管。`;
        case 2: return d.where === "in" ? `对称轴 <i>x</i> = ${frH(d.h)} 在范围<b>内</b>，顶点在这一段上，是最${d.up ? "低" : "高"}点。`
          : `对称轴 <i>x</i> = ${frH(d.h)} 在范围<b>${d.where === "left" ? "左侧" : "右侧"}</b>，这一段上 <i>y</i> 随 <i>x</i> 的增大而<b>${d.inc ? "增大" : "减小"}</b>。`;
        case 3: return d.where === "in" ? `顶点处取最${d.up ? "小" : "大"}值；离对称轴${d.maxX.length + d.minX.length > 2 ? "一样远的两个端点" : "更远的端点"}处取最${d.up ? "大" : "小"}值。`
          : `${d.inc ? "左" : "右"}端点最低，${d.inc ? "右" : "左"}端点最高：<i>x</i> = ${xs(d.maxX, true)} 时最大，<i>x</i> = ${xs(d.minX, true)} 时最小。`;
        default: return `当 ${r} 时，<b><i>y</i> 的最大值是 ${frH(d.ymax)}，最小值是 ${frH(d.ymin)}</b>。`;
      }
    },
    draw(g, P, s, k, view){
      const B = build(P, view), { pl, f, h, up, ax0, ay0 } = B, { sx, sy, Y0, Y1 } = pl, { m, n } = P;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const poly = "`y` = " + polyStr([[P.a, "`x`^{2}"], [P.b, "`x`"], [P.c, ""]]);
      pl.grid(g, { opacity: a0 });
      // 范围底色
      if (a1 > 0) S(g, "rect", { x: sx(m), y: Y0, width: Math.max(0, sx(n) - sx(m)), height: Y1 - Y0, fill: "mainS", opacity: 0.55 * sub(a1, 0, 0.5) });
      pl.axes(g, { opacity: a0, progress: sub(a0, 0, 0.4) });
      T(g, 24, 38, poly, { size: 27, fill: "main", weight: 600, halo: false });

      // 范围线 x = m、x = n
      if (a1 > 0){
        const t = ease(sub(a1, 0, 0.5));
        [[m, B.mL], [n, B.nL]].forEach(([x, L]) => { S(g, "line", { x1: sx(x), y1: Y1, x2: sx(x), y2: lerp(Y1, Y0, t), stroke: "aux", "stroke-width": 2.2, "stroke-dasharray": "9 7" });
          T(g, L.x, L.y, L.t, { size: 17, anchor: L.anchor, fill: "aux", opacity: sub(a1, 0.3, 0.6) }); });
      }
      // 对称轴
      if (a2 > 0){
        const t = ease(sub(a2, 0, 0.5)), y0 = up ? Y0 : Y1, y1 = up ? Y1 : Y0;
        S(g, "line", { x1: sx(h), y1: y0, x2: sx(h), y2: lerp(y0, y1, t), stroke: "aux", "stroke-width": 2.2, "stroke-dasharray": "9 7" });
        T(g, B.hL.x, B.hL.y, B.hL.t, { size: 17, anchor: B.hL.anchor, fill: "key", opacity: sub(a2, 0.3, 0.6) });
      }
      // 抛物线：第 2 步起范围外变淡，范围内加粗
      pl.plot(g, f, { progress: sub(a0, 0.3, 1), opacity: lerp(1, 0.3, sub(a1, 0.3, 0.8)) });
      if (a1 > 0) pl.plot(g, f, { from: m, to: n, width: 5.5, progress: sub(a1, 0.3, 0.9) });
      if (a1 > 0) [m, n].forEach(x => S(g, "circle", { cx: sx(x), cy: sy(f(x)), r: 6 * easeOut(sub(a1, 0.7, 1)), fill: "main" }));
      if (a2 > 0 && pl.inside(h, B.k, 2)) S(g, "circle", { cx: sx(h), cy: sy(B.k), r: 6 * easeOut(sub(a2, 0.5, 0.9)), fill: "bg", stroke: "key", "stroke-width": 2.6 });

      // 第 5 步：两条水平虚线与 y 的取值范围（画在点下面）
      if (a4 > 0){
        const t = ease(sub(a4, 0, 0.5));
        [...B.MX, ...B.MN].forEach(p => S(g, "line", { x1: p[0], y1: p[1], x2: lerp(p[0], ay0, t), y2: p[1], stroke: "aux", "stroke-width": 2, "stroke-dasharray": "6 6" }));
        const y1 = sy(B.ymax), y2 = sy(B.ymin);
        if (Math.abs(y2 - y1) > 1) S(g, "line", { x1: ay0, y1: y2, x2: ay0, y2: lerp(y2, y1, ease(sub(a4, 0.4, 0.9))), stroke: "alt", "stroke-width": 8, opacity: 0.6 });
      }
      // 最值点
      if (a3 > 0){
        const pk = (p, col, L, t) => { if (s === 3) pulse(g, p, sub(t, 0.3, 1), col, 9);
          S(g, "circle", { cx: p[0], cy: p[1], r: 7.5 * easeOut(sub(t, 0, 0.4)), fill: col });
          leader(g, p, L, col, sub(t, 0.3, 0.7));
          T(g, L.x, L.y, L.t, { size: 18, anchor: L.anchor, fill: col, weight: 600, opacity: sub(t, 0.3, 0.7) }); };
        B.MX.forEach((p, i) => pk(p, "key", B.maxL[i], sub(a3, 0, 0.6)));
        B.MN.forEach((p, i) => pk(p, "ok", B.minL[i], sub(a3, 0.4, 1)));
      }

      // ---- 右侧面板 ----
      card(g, PX, PY0, PW, PY1 - PY0, { opacity: a0 });
      const L = PX + 16;
      S(g, "line", { x1: L, y1: 99, x2: L + 30, y2: 99, stroke: "main", "stroke-width": 3.6, opacity: a0 });
      line(g, L + 42, 106, poly, { size: 22, fill: "main", weight: 600, opacity: a0 }, PW - 60);
      if (a1 > 0) line(g, L, 150, "范围：" + rng(P), { size: 21, weight: 600, opacity: sub(a1, 0.2, 0.6) });
      if (a2 > 0){
        line(g, L, 198, "对称轴：直线 `x` = " + fr(h), { size: 20, fill: "key", opacity: sub(a2, 0, 0.4) });
        line(g, L, 230, B.where === "in" ? "在范围内，顶点在这一段上" : `在范围${B.where === "left" ? "左" : "右"}侧`, { size: 19, fill: "key", weight: 600, opacity: sub(a2, 0.3, 0.7) });
        if (B.where !== "in") line(g, L, 262, `这一段上 \`y\` 随 \`x\` 增大而${B.inc ? "增大" : "减小"}`, { size: 18, opacity: sub(a2, 0.5, 0.9) });
      }
      if (a3 > 0){
        line(g, L, 314, `\`x\` = ${xs(B.maxX)} 时，\`y\` 最大`, { size: 20, fill: "key", opacity: sub(a3, 0.1, 0.5) });
        line(g, L, 348, `\`x\` = ${xs(B.minX)} 时，\`y\` 最小`, { size: 20, fill: "ok", opacity: sub(a3, 0.5, 0.9) });
      }
      if (a4 > 0){
        line(g, L, 402, "当 " + rng(P) + " 时，", { size: 19, opacity: sub(a4, 0, 0.3) });
        line(g, L, 438, `最大值 ${fr(B.ymax)}`, { size: 22, fill: "key", weight: 600, opacity: sub(a4, 0.1, 0.4) });
        line(g, L, 472, `最小值 ${fr(B.ymin)}`, { size: 22, fill: "ok", weight: 600, opacity: sub(a4, 0.3, 0.6) });
        line(g, L, 516, `${fr(B.ymin)} ≤ \`y\` ≤ ${fr(B.ymax)}`, { size: 20, fill: "alt", weight: 600, opacity: sub(a4, 0.6, 1) });
      }
    }
  };
})());
