/* 由抛物线判断 a、b、c、b² − 4ac、a + b + c、a − b + c 的符号 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, card, pulse } = JY;
  const BOX = [56, 72, 590, 566], PX = 624, PW = 312, PY0 = 72, PY1 = 566;
  const fmt = v => num(v, 4);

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
  const rel = v => v > 1e-9 ? ">" : v < -1e-9 ? "<" : "=";
  const relH = v => v > 1e-9 ? "&gt;" : v < -1e-9 ? "&lt;" : "=";

  /* ---- 计算 ---- */
  function derive(P){
    const { a, b, c } = P, f = x => a * x * x + b * x + c, h = -b / (2 * a), k = f(h), D = b * b - 4 * a * c;
    const roots = D > 1e-9 ? [(-b - Math.sqrt(D)) / (2 * a), (-b + Math.sqrt(D)) / (2 * a)].sort((x, y) => x - y) : Math.abs(D) <= 1e-9 ? [h] : [];
    return { f, h, k, D, roots, p1: a + b + c, m1: a - b + c };
  }
  function mkPlane(v){
    if (v.equal){ const u = Math.min((BOX[2] - BOX[0]) / (v.xmax - v.xmin), (BOX[3] - BOX[1]) / (v.ymax - v.ymin)), t = Math.max(1, JY.niceStep(u, 30));
      return JY.plane({ ...v, box: BOX, tickX: t, tickY: t }); }
    const ux = (BOX[2] - BOX[0]) / (v.xmax - v.xmin), uy = (BOX[3] - BOX[1]) / (v.ymax - v.ymin);
    return JY.plane({ ...v, box: BOX, equal: false, tickX: Math.max(1, JY.niceStep(ux, 34)), tickY: Math.max(1, JY.niceStep(uy, 30)) });
  }
  function fit(P){
    const d = derive(P), a = P.a, yt = a > 0 ? Math.max(d.k + Math.min(5 * a, 6), 2) : Math.min(d.k - Math.min(-5 * a, 6), -2), dx = Math.sqrt((yt - d.k) / a);
    const xs = [-1.6, 1.6, d.h - dx, d.h + dx, ...d.roots], ys = [0, P.c, d.k, d.p1, d.m1, yt];
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const W = BOX[2] - BOX[0] - 80, H = BOX[3] - BOX[1] - 80, ux = W / (x1 - x0), uy = H / Math.max(y1 - y0, 1);
    if (uy >= 0.6 * ux){ const u = Math.min(ux, uy), mg = 40 / u; return { xmin: x0 - mg, xmax: x1 + mg, ymin: y0 - mg, ymax: y1 + mg, equal: true }; }
    return { xmin: x0 - 40 / ux, xmax: x1 + 40 / ux, ymin: y0 - 40 / uy, ymax: y1 + 40 / uy, equal: false };
  }

  function build(P, view){
    const d = derive(P), pl = mkPlane(view), { sx, sy, X0, X1, Y0, Y1 } = pl, up = P.a > 0;
    const ax0 = clamp(sy(0), Y0, Y1), ay0 = clamp(sx(0), X0, X1);
    const pc = placer([X0 + 2, Y0 + 2, X1 - 2, Y1 - 2]);
    const pts = []; for (let i = 0; i <= 300; i++){ const x = pl.xl + (pl.xr - pl.xl) * i / 300, py = sy(d.f(x)); pts.push(py > Y0 - 40 && py < Y1 + 40 ? [sx(x), py] : [NaN, NaN]); }
    pc.line(pts); pc.line([[X0, ax0], [X1, ax0]]); pc.line([[ay0, Y0], [ay0, Y1]]); pc.line([[sx(d.h), Y0], [sx(d.h), Y1]], 3);
    pc.block([X1 - 16, ax0 + 4, X1 + 22, ax0 + 30]); pc.block([ay0 - 28, Y0 - 30, ay0 - 4, Y0 + 4]);
    const V = [sx(d.h), sy(d.k)], C = [sx(0), sy(P.c)], Q1 = [sx(1), sy(d.p1)], Q2 = [sx(-1), sy(d.m1)];
    // 开口方向箭头、对称轴位置箭头
    const opA = [V[0], V[1] + (up ? -16 : 16)], opB = [V[0], V[1] + (up ? -66 : 66)];
    pc.line([[ay0, V[1]], V]);                       // 开口箭头只在第 2 步出现、随后淡出，不算障碍
    pc.line([Q1, [Q1[0], ax0]], 3); pc.line([Q2, [Q2[0], ax0]], 3);
    [V, C, Q1, Q2, ...d.roots.map(r => [sx(r), ax0])].forEach(p => pc.block([p[0] - 8, p[1] - 8, p[0] + 8, p[1] + 8]));
    // 标注
    const axTxt = "`x` = −" + "`b`/(2`a`)";
    const axC = []; for (const t of [0.05, 0.95, 0.2, 0.8, 0.35, 0.65]){ const y = lerp(Y0, Y1, up ? t : 1 - t) + 6; axC.push([V[0] + 9, y, "start"], [V[0] - 9, y, "end"]); }
    const axL = pc.put(axC, axTxt, 17);
    const cTxt = "(0, `c`)", cL = pc.put(around(C, 19, 13), cTxt, 19);
    const q1Txt = "`a` + `b` + `c`", q2Txt = "`a` − `b` + `c`";
    const q1L = pc.put(around(Q1, 18, 13), q1Txt, 18), q2L = pc.put(around(Q2, 18, 13), q2Txt, 18);
    return { ...d, pl, up, ax0, ay0, V, C, Q1, Q2, opA, opB, axTxt, axL, cTxt, cL, q1Txt, q1L, q2Txt, q2L };
  }

  /* 每一条判断：理由 + 结论 */
  function facts(P){
    const d = derive(P), { a, b, c } = P;
    const side = Math.abs(d.h) < 1e-9 ? 0 : d.h > 0 ? 1 : -1;
    const pos = v => v > 1e-9 ? "上方" : v < -1e-9 ? "下方" : "上";
    return [
      { why: a > 0 ? "开口向上" : "开口向下", res: `\`a\` ${rel(a)} 0` },
      { why: side === 0 ? "对称轴就是 `y` 轴" : `对称轴在 \`y\` 轴${side > 0 ? "右" : "左"}侧，${side > 0 ? "异号" : "同号"}`, res: `\`b\` ${rel(b)} 0` },
      { why: c > 0 ? "与 `y` 轴交于正半轴" : c < 0 ? "与 `y` 轴交于负半轴" : "图象经过原点", res: `\`c\` ${rel(c)} 0` },
      { why: d.D > 1e-9 ? "与 `x` 轴有两个交点" : d.D < -1e-9 ? "与 `x` 轴没有交点" : "与 `x` 轴只有一个交点", res: `\`b\`^{2} − 4\`ac\` ${rel(d.D)} 0` },
      { why: `\`x\` = 1 的点在 \`x\` 轴${pos(d.p1)}`, res: `\`a\` + \`b\` + \`c\` ${rel(d.p1)} 0`,
        why2: `\`x\` = −1 的点在 \`x\` 轴${pos(d.m1)}`, res2: `\`a\` − \`b\` + \`c\` ${rel(d.m1)} 0` } ];
  }

  return {
    id: "math-func-quadratic-abc", subject: "数学", module: "函数", title: "由图象判断 a、b、c 的符号",
    desc: "给出 y = ax² + bx + c 的系数画出抛物线，再只看图象依次判断 a、b、c、b² − 4ac、a + b + c、a − b + c 的符号（开口、左同右异、y 轴交点、x 轴交点个数、x = ±1 的点）。讲“二次函数图象与系数的关系”选择题时用。",
    kps: ["二次函数图象与系数 a、b、c 的关系", "对称轴位置判断 b 的符号（左同右异）", "根的判别式与抛物线和 x 轴交点个数", "由特殊点判断 a + b + c、a − b + c 的符号"],
    params: [
      { key: "a", label: "a", min: -2, max: 2, step: 0.5 },
      { key: "b", label: "b", min: -6, max: 6, step: 1 },
      { key: "c", label: "c", min: -6, max: 6, step: 1 } ],
    presets: [
      { name: "开口向上，对称轴在右", p: { a: 1, b: -2, c: -3 } },
      { name: "开口向下，对称轴在左", p: { a: -1, b: -2, c: 3 } },
      { name: "对称轴是 y 轴", p: { a: 0.5, b: 0, c: -2 } },
      { name: "与 x 轴没有交点", p: { a: 1, b: 2, c: 3 } },
      { name: "过原点，开口向下", p: { a: -0.5, b: 2, c: 0 } },
      { name: "填错的例子（a = 0）", p: { a: 0, b: 1, c: 2 }, bad: true } ],
    validate(P){ return P.a === 0 ? "a 不能等于 0：a = 0 时图象是直线，不是抛物线。请让 a 取不为 0 的数，如 1 或 −1。" : null; },
    stepNames: ["看图象", "开口定 a", "对称轴定 b", "与 y 轴定 c", "与 x 轴定 Δ", "看 x = ±1"],
    dur: [1400, 1300, 1600, 1300, 1400, 1800],
    fit,
    needsRefit(P, v){ const pl = mkPlane(v), d = derive(P); return [[d.h, d.k], [0, P.c], [1, d.p1], [-1, d.m1]].some(([x, y]) => !pl.inside(x, y, 24)); },
    caption(P, s){
      const d = derive(P), { a, b, c } = P;
      switch (s){
        case 0: return `这是二次函数 <i>y</i> = <i>ax</i><sup>2</sup> + <i>bx</i> + <i>c</i> 的图象。下面不用算，只看图判断各式的符号。`;
        case 1: return `开口向${a > 0 ? "上" : "下"}，所以 <b><i>a</i> ${relH(a)} 0</b>。`;
        case 2: return Math.abs(d.h) < 1e-9 ? `对称轴是 <i>y</i> 轴，即 −<i>b</i>/(2<i>a</i>) = 0，所以 <b><i>b</i> = 0</b>。`
          : `对称轴 <i>x</i> = −<i>b</i>/(2<i>a</i>) 在 <i>y</i> 轴${d.h > 0 ? "右" : "左"}侧，<b>左同右异</b>：<i>a</i>、<i>b</i> ${d.h > 0 ? "异" : "同"}号，所以 <b><i>b</i> ${relH(b)} 0</b>。`;
        case 3: return `令 <i>x</i> = 0 得 <i>y</i> = <i>c</i>。图象${c > 0 ? "与 <i>y</i> 轴交于正半轴" : c < 0 ? "与 <i>y</i> 轴交于负半轴" : "经过原点"}，所以 <b><i>c</i> ${relH(c)} 0</b>。`;
        case 4: return `图象与 <i>x</i> 轴${d.D > 1e-9 ? "有两个交点" : d.D < -1e-9 ? "没有交点" : "只有一个交点"}，所以 <b><i>b</i><sup>2</sup> − 4<i>ac</i> ${relH(d.D)} 0</b>。`;
        default: return `<i>x</i> = 1 时 <i>y</i> = <i>a</i> + <i>b</i> + <i>c</i>，<i>x</i> = −1 时 <i>y</i> = <i>a</i> − <i>b</i> + <i>c</i>，看点的位置：<b><i>a</i> + <i>b</i> + <i>c</i> ${relH(d.p1)} 0，<i>a</i> − <i>b</i> + <i>c</i> ${relH(d.m1)} 0</b>。`;
      }
    },
    draw(g, P, s, k, view){
      const B = build(P, view), { pl, f, h, up, ax0, ay0, V, C, Q1, Q2 } = B, { sx, sy, Y0, Y1 } = pl, F = facts(P);
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      pl.grid(g, { opacity: a0 });
      pl.axes(g, { opacity: a0, progress: sub(a0, 0, 0.4) });
      T(g, 24, 38, "`y` = `ax`^{2} + `bx` + `c`", { size: 27, fill: "main", weight: 600, halo: false });

      // 对称轴（虚线）与“在 y 轴哪一侧”的箭头
      if (a2 > 0){
        const t = ease(sub(a2, 0, 0.5)), y0 = up ? Y0 : Y1, y1 = up ? Y1 : Y0;
        S(g, "line", { x1: V[0], y1: y0, x2: V[0], y2: lerp(y0, y1, t), stroke: "aux", "stroke-width": 2.2, "stroke-dasharray": "9 7" });
        T(g, B.axL.x, B.axL.y, B.axTxt, { size: 17, anchor: B.axL.anchor, fill: "aux", opacity: sub(a2, 0.3, 0.6) });
      }
      // x = ±1 的竖直虚线（画在曲线下面）
      if (a5 > 0){
        [Q1, Q2].forEach((q, i) => { const t = ease(sub(a5, i * 0.3, i * 0.3 + 0.4));
          S(g, "line", { x1: q[0], y1: ax0, x2: q[0], y2: lerp(ax0, q[1], t), stroke: "aux", "stroke-width": 2, "stroke-dasharray": "6 6" }); });
      }
      pl.plot(g, f, { progress: sub(a0, 0.3, 1) });

      // 开口方向
      const opOp = s === 1 ? 1 : s === 2 ? 1 - sub(a2, 0, 0.5) : 0;
      if (a1 > 0 && opOp > 0){
        const t = ease(sub(a1, 0, 0.6));
        arrow(g, B.opA[0], B.opA[1], lerp(B.opA[0], B.opB[0], t), lerp(B.opA[1], B.opB[1], t), "key", 3, { head: 12, opacity: opOp });
      }
      if (a2 > 0 && Math.abs(V[0] - ay0) > 10){
        const t = ease(sub(a2, 0.4, 0.9));
        arrow(g, ay0, V[1], lerp(ay0, V[0], t), V[1], "key", 3, { head: 11, opacity: s === 2 ? 1 : 0.55 });
      }
      if (a1 > 0) S(g, "circle", { cx: V[0], cy: V[1], r: 5, fill: "main", opacity: sub(a1, 0, 0.3) });
      // 与 y 轴的交点
      if (a3 > 0){
        if (s === 3) pulse(g, C, sub(a3, 0.2, 1), "ok", 8);
        S(g, "circle", { cx: C[0], cy: C[1], r: 7 * easeOut(sub(a3, 0, 0.4)), fill: "bg", stroke: "ok", "stroke-width": 3.2 });
        leader(g, C, B.cL, "ok", sub(a3, 0.3, 0.7));
        T(g, B.cL.x, B.cL.y, B.cTxt, { size: 19, anchor: B.cL.anchor, fill: "ok", weight: 600, opacity: sub(a3, 0.3, 0.7) });
      }
      // 与 x 轴的交点
      if (a4 > 0){
        B.roots.forEach(r => { const p = [sx(r), ax0]; if (s === 4) pulse(g, p, sub(a4, 0.2, 1), "ok", 8);
          S(g, "circle", { cx: p[0], cy: p[1], r: 7 * easeOut(sub(a4, 0, 0.4)), fill: "bg", stroke: "ok", "stroke-width": 3.2 }); });
      }
      // x = 1、x = −1 的点
      if (a5 > 0){
        [[Q1, B.q1L, B.q1Txt], [Q2, B.q2L, B.q2Txt]].forEach(([q, L, txt], i) => { const t = sub(a5, i * 0.3 + 0.3, i * 0.3 + 0.7);
          S(g, "circle", { cx: q[0], cy: q[1], r: 6.5 * easeOut(t), fill: "alt" });
          leader(g, q, L, "alt", t);
          T(g, L.x, L.y, txt, { size: 18, anchor: L.anchor, fill: "alt", weight: 600, opacity: t }); });
      }

      // ---- 右侧面板：一条一条的判断 ----
      card(g, PX, PY0, PW, PY1 - PY0, { opacity: a0 });
      const L = PX + 16;
      line(g, L, 104, "看图判断：", { size: 19, fill: "aux", opacity: a0 });
      const steps = [a1, a2, a3, a4];
      steps.forEach((t, i) => { if (t <= 0) return; const y = 144 + i * 72;
        line(g, L, y, F[i].why, { size: 18, opacity: sub(t, 0, 0.4) });
        line(g, L + 16, y + 31, "⇒ " + F[i].res, { size: 22, fill: "key", weight: 600, opacity: sub(t, 0.5, 0.9) }); });
      if (a5 > 0){
        const y = 144 + 4 * 72, e = F[4];
        line(g, L, y, e.why, { size: 18, opacity: sub(a5, 0.2, 0.5) });
        line(g, L + 16, y + 31, "⇒ " + e.res, { size: 22, fill: "alt", weight: 600, opacity: sub(a5, 0.3, 0.6) });
        line(g, L, y + 70, e.why2, { size: 18, opacity: sub(a5, 0.5, 0.8) });
        line(g, L + 16, y + 101, "⇒ " + e.res2, { size: 22, fill: "alt", weight: 600, opacity: sub(a5, 0.6, 0.95) });
      }
    }
  };
})());
