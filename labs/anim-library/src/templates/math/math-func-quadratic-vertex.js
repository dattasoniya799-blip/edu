/* 二次函数的平移与顶点式：y = ax² → 左右平移 → 上下平移 → 顶点、对称轴 → 一般式 */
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
  /* 点 p 周围的候选位置 */
  const around = (p, size, d = 14) => { const h = size * 0.35; return [[p[0] + d, p[1] - d * 0.6 + h * 0.4, "start"], [p[0] - d, p[1] - d * 0.6 + h * 0.4, "end"], [p[0] + d, p[1] + d + size * 0.62, "start"], [p[0] - d, p[1] + d + size * 0.62, "end"],
    [p[0], p[1] - d - 2, "middle"], [p[0], p[1] + d + size * 0.8, "middle"], [p[0] + d + 2, p[1] + h, "start"], [p[0] - d - 2, p[1] + h, "end"],
    [p[0] + d * 2.2, p[1] - d * 1.6, "start"], [p[0] - d * 2.2, p[1] - d * 1.6, "end"], [p[0] + d * 2.2, p[1] + d * 2 + h, "start"], [p[0] - d * 2.2, p[1] + d * 2 + h, "end"],
    [p[0] + d * 5, p[1] + h, "start"], [p[0] - d * 5, p[1] + h, "end"], [p[0], p[1] - d * 3.2, "middle"], [p[0], p[1] + d * 3.2 + size * 0.8, "middle"]]; };
  /* 标注离点较远时，画一条细引线连到点上 */
  function leader(g, p, L, col, op){ const r = L.r, q = [clamp(p[0], r[0] + 3, r[2] - 3), clamp(p[1], r[1] + 3, r[3] - 3)], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < 24 || !(op > 0)) return; const u = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
    S(g, "line", { x1: p[0] + u[0] * 9, y1: p[1] + u[1] * 9, x2: q[0] - u[0] * 3, y2: q[1] - u[1] * 3, stroke: col, "stroke-width": 1.3, opacity: op }); }
  /* 面板里的一行字：太长就整体缩小 */
  function line(g, x, y, s, o, maxW = PW - 28){ const t = T(g, x, y, s, { halo: false, ...o });
    try { const L = t.getBBox().width; if (L > maxW) t.setAttribute("transform", `translate(${x} ${y}) scale(${maxW / L}) translate(${-x} ${-y})`); } catch (e) {} return t; }

  /* ---- 式子 ---- */
  const coefA = a => a === 1 ? "" : a === -1 ? "−" : fmt(a);
  function polyStr(cs){ let s = ""; for (const [v, x] of cs){ if (Math.abs(v) < 1e-12) continue; const m = Math.abs(v), body = (Math.abs(m - 1) < 1e-12 && x) ? x : fmt(m) + x;
      s += s ? (v < 0 ? " − " : " + ") + body : (v < 0 ? "−" : "") + body; } return s || "0"; }
  const sq = h => h === 0 ? "`x`^{2}" : `(\`x\` ${h > 0 ? "−" : "+"} ${fmt(Math.abs(h))})^{2}`;
  const plusK = k => k === 0 ? "" : (k > 0 ? " + " : " − ") + fmt(Math.abs(k));
  const vform = (a, h, k) => "`y` = " + coefA(a) + sq(h) + plusK(k);
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>");
  const pt = (x, y) => `(${fmt(x)}, ${fmt(y)})`;

  /* 坐标系：刻度至少隔 1，避免 0.5 一格时刻度数字挤在原点 */
  function mkPlane(v){ const u = Math.min((BOX[2] - BOX[0]) / (v.xmax - v.xmin), (BOX[3] - BOX[1]) / (v.ymax - v.ymin)), t = Math.max(1, JY.niceStep(u, 30));
    return JY.plane({ ...v, box: BOX, tickX: t, tickY: t }); }
  function fit(P){
    const { a, h, k } = P, w = clamp(Math.sqrt(4 / Math.abs(a)), 1.4, 2.8), e = a * w * w;
    const xs = [0, h, -w, w, h - w, h + w], ys = [0, k, e, k + e];
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const c = a * h * h + k; if (c > y0 - 3 && c < y1 + 3){ y0 = Math.min(y0, c); y1 = Math.max(y1, c); }
    const u = Math.min((BOX[2] - BOX[0]) / (x1 - x0), (BOX[3] - BOX[1]) / (y1 - y0)), m = 42 / u;
    return { xmin: x0 - m, xmax: x1 + m, ymin: y0 - m, ymax: y1 + m };
  }

  function build(P, view){
    const { a, h, k } = P, c = a * h * h + k, b = -2 * a * h, up = a > 0;
    const pl = mkPlane(view), { sx, sy, X0, X1, Y0, Y1 } = pl;
    const f0 = x => a * x * x, f2 = x => a * (x - h) * (x - h) + k;
    const curve = f => { const pts = []; for (let i = 0; i <= 200; i++){ const x = pl.xl + (pl.xr - pl.xl) * i / 200, py = sy(f(x)); if (py > Y0 - 40 && py < Y1 + 40) pts.push([sx(x), clamp(py, Y0 - 40, Y1 + 40)]); else pts.push([NaN, NaN]); } return pts; };
    const ax0 = clamp(sy(0), Y0, Y1), ay0 = clamp(sx(0), X0, X1);
    const pc = placer([X0 + 2, Y0 + 2, X1 - 2, Y1 - 2]);
    pc.line(curve(f0), 5); pc.line(curve(f2)); pc.line([[X0, ax0], [X1, ax0]]); pc.line([[ay0, Y0], [ay0, Y1]]); pc.line([[sx(h), Y0], [sx(h), Y1]], 3);
    pc.block([X1 - 16, ax0 + 4, X1 + 22, ax0 + 30]); pc.block([ay0 - 28, Y0 - 30, ay0 - 4, Y0 + 4]);
    const V = [sx(h), sy(k)];
    pc.block([V[0] - 8, V[1] - 8, V[0] + 8, V[1] + 8]);
    const showC = h !== 0 && pl.inside(0, c, 10), C = [sx(0), sy(c)];
    if (showC) pc.block([C[0] - 8, C[1] - 8, C[0] + 8, C[1] + 8]);
    // 标注：顶点、对称轴、与 y 轴交点
    const vText = "顶点 " + pt(h, k), vLab = pc.put(around(V, 19, 14), vText, 19);
    const axText = "`x` = " + fmt(h);
    const axC = []; for (const t of [0.06, 0.94, 0.2, 0.8, 0.35, 0.65]){ const y = lerp(Y0, Y1, up ? t : 1 - t) + 6; axC.push([sx(h) + 9, y, "start"], [sx(h) - 9, y, "end"]); }
    const axLab = pc.put(axC, axText, 18);
    const cText = pt(0, c), cLab = showC ? pc.put(around(C, 18, 13), cText, 18) : null;
    return { a, h, k, b, c, up, pl, f0, f2, V, C, showC, vText, vLab, axText, axLab, cText, cLab };
  }

  return {
    id: "math-func-quadratic-vertex", subject: "数学", module: "函数", title: "二次函数的平移与顶点式",
    desc: "给出顶点式 y = a(x − h)² + k 的 a、h、k，从 y = ax² 出发，演示先左右平移、再上下平移得到它，标出顶点 (h, k) 和对称轴 x = h，最后展开成一般式。讲抛物线平移规律、顶点式时用。",
    kps: ["二次函数图象的平移（左加右减、上加下减）", "二次函数的顶点式 y = a(x − h)² + k", "顶点坐标与对称轴", "顶点式化为一般式"],
    params: [
      { key: "a", label: "a（开口与大小）", min: -2, max: 2, step: 0.5 },
      { key: "h", label: "h（顶点横坐标）", min: -4, max: 4, step: 1 },
      { key: "k", label: "k（顶点纵坐标）", min: -5, max: 5, step: 1 } ],
    presets: [
      { name: "y = (x − 2)² − 3", p: { a: 1, h: 2, k: -3 } },
      { name: "开口向下：左移、上移", p: { a: -1, h: -1, k: 3 } },
      { name: "只上下平移（h = 0）", p: { a: 2, h: 0, k: -2 } },
      { name: "只左右平移（k = 0）", p: { a: 0.5, h: -3, k: 0 } },
      { name: "填错的例子（a = 0）", p: { a: 0, h: 1, k: 2 }, bad: true } ],
    validate(P){ return P.a === 0 ? "a 不能等于 0：a = 0 时 y = k 是常数函数，不是二次函数。请让 a 取不为 0 的数，如 1 或 −0.5。" : null; },
    stepNames: ["画 y=ax²", "左右平移", "上下平移", "顶点与对称轴", "化成一般式"],
    dur: [1300, 1800, 1800, 1500, 1500],
    fit,
    needsRefit(P, v){ const pl = mkPlane(v); return [[0, 0], [P.h, P.k], [P.h, 0]].some(([x, y]) => !pl.inside(x, y, 30)); },
    caption(P, s){
      const { a, h, k } = P, c = a * h * h + k, b = -2 * a * h, up = a > 0, A = coefA(a);
      switch (s){
        case 0: return `先画 ${html("`y` = " + A + "`x`^{2}")}：顶点在原点，对称轴是 <i>y</i> 轴，开口向${up ? "上" : "下"}。`;
        case 1: return h === 0 ? `<i>h</i> = 0，不用左右平移，顶点还在原点。`
          : `向${h > 0 ? "右" : "左"}平移 ${fmt(Math.abs(h))} 个单位：把 <i>x</i> 换成 <i>x</i> ${h > 0 ? "−" : "+"} ${fmt(Math.abs(h))}（<b>左加右减</b>），得 ${html(vform(a, h, 0))}。`;
        case 2: return k === 0 ? `<i>k</i> = 0，不用上下平移，顶点留在 <i>x</i> 轴上。`
          : `再向${k > 0 ? "上" : "下"}平移 ${fmt(Math.abs(k))} 个单位：整个式子${k > 0 ? "加" : "减"} ${fmt(Math.abs(k))}（<b>上加下减</b>），得 ${html(vform(a, h, k))}。`;
        case 3: return `顶点式 <i>y</i> = <i>a</i>(<i>x</i> − <i>h</i>)<sup>2</sup> + <i>k</i> 中，<b>顶点是 ${pt(h, k)}，对称轴是直线 <i>x</i> = ${fmt(h)}</b>，<i>y</i> 的最${up ? "小" : "大"}值是 ${fmt(k)}。`;
        default: return `展开化成一般式：<b>${html("`y` = " + polyStr([[a, "`x`^{2}"], [b, "`x`"], [c, ""]]))}</b>，图象与 <i>y</i> 轴交于 ${pt(0, c)}。`;
      }
    },
    draw(g, P, s, k, view){
      const B = build(P, view), { a, h, up, pl, f0, V, C } = B, { sx, sy } = pl, kk = P.k;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      pl.grid(g, { opacity: a0 });
      pl.axes(g, { opacity: a0, progress: a0 });
      T(g, 24, 38, s >= 2 ? vform(a, h, kk) : s === 1 ? vform(a, h, 0) : "`y` = " + coefA(a) + "`x`^{2}", { size: 27, fill: "main", weight: 600, halo: false });

      // 对称轴（第 4 步）
      if (a3 > 0){
        const t = ease(sub(a3, 0, 0.6)), y0 = up ? pl.Y0 : pl.Y1, y1 = up ? pl.Y1 : pl.Y0;
        S(g, "line", { x1: sx(h), y1: y0, x2: sx(h), y2: lerp(y0, y1, t), stroke: "aux", "stroke-width": 2.2, "stroke-dasharray": "9 7" });
        T(g, B.axLab.x, B.axLab.y, B.axText, { size: 18, anchor: B.axLab.anchor, fill: "aux", opacity: sub(a3, 0.3, 0.7) });
      }
      // 原来的 y = ax²：第 1 步画出来，之后留一条淡的虚线
      if (s === 0) pl.plot(g, f0, { progress: a0 });
      else pl.plot(g, f0, { color: "aux", width: 2.4, dash: "8 7", opacity: 0.7 });
      // 平移中的抛物线
      if (s >= 1){
        const hh = h * ease(sub(a1, 0.1, 0.9)), dk = kk * ease(sub(a2, 0.1, 0.9));
        pl.plot(g, x => a * (x - hh) * (x - hh) + dk, {});
        // 平移箭头：先水平、后竖直
        if (Math.abs(sx(hh) - sx(0)) > 4) arrow(g, sx(0), sy(0), sx(hh), sy(0), "key", 3, { head: 12 });
        if (s >= 2 && Math.abs(sy(dk) - sy(0)) > 4) arrow(g, sx(h), sy(0), sx(h), sy(dk), "key", 3, { head: 12 });
        const pv = [sx(hh), sy(dk)];
        if (s === 1 || s === 2) S(g, "circle", { cx: pv[0], cy: pv[1], r: 6, fill: "main" });
        else S(g, "circle", { cx: pv[0], cy: pv[1], r: 7.5 * easeOut(Math.min(1, a3 * 2)) || 6, fill: "key" });
      } else S(g, "circle", { cx: sx(0), cy: sy(0), r: 6 * easeOut(sub(a0, 0.6, 1)), fill: "main" });
      // 顶点标注
      if (a3 > 0){
        if (s === 3) pulse(g, V, sub(a3, 0.4, 1), "key", 9);
        leader(g, V, B.vLab, "key", sub(a3, 0.5, 0.9));
        T(g, B.vLab.x, B.vLab.y, B.vText, { size: 19, anchor: B.vLab.anchor, fill: "key", weight: 600, opacity: sub(a3, 0.5, 0.9) });
      }
      // 与 y 轴的交点
      if (a4 > 0 && B.showC){
        S(g, "circle", { cx: C[0], cy: C[1], r: 7 * easeOut(sub(a4, 0.3, 0.7)), fill: "bg", stroke: "ok", "stroke-width": 3.2 });
        leader(g, C, B.cLab, "ok", sub(a4, 0.5, 0.9));
        T(g, B.cLab.x, B.cLab.y, B.cText, { size: 18, anchor: B.cLab.anchor, fill: "ok", weight: 600, opacity: sub(a4, 0.5, 0.9) });
      }

      // ---- 右侧面板：式子的变化 ----
      card(g, PX, PY0, PW, PY1 - PY0, { opacity: a0 });
      const L = PX + 16, x2 = PX + 70;
      const pa = sub(a0, 0.5, 1);
      S(g, "line", { x1: L, y1: 103, x2: L + 30, y2: 103, stroke: "aux", "stroke-width": 2.4, "stroke-dasharray": "8 7", opacity: pa });
      line(g, x2 - 12, 110, "`y` = " + coefA(a) + "`x`^{2}", { size: 23, opacity: pa }, PW - 60);
      if (a1 > 0){
        line(g, L, 152, h === 0 ? "↓ 不左右平移（`h` = 0）" : `↓ 向${h > 0 ? "右" : "左"}平移 ${fmt(Math.abs(h))} 个单位`, { size: 19, fill: "key", opacity: sub(a1, 0, 0.4) });
        line(g, x2 - 12, 192, vform(a, h, 0), { size: 23, opacity: sub(a1, 0.6, 1) }, PW - 60);
      }
      if (a2 > 0){
        line(g, L, 234, kk === 0 ? "↓ 不上下平移（`k` = 0）" : `↓ 向${kk > 0 ? "上" : "下"}平移 ${fmt(Math.abs(kk))} 个单位`, { size: 19, fill: "key", opacity: sub(a2, 0, 0.4) });
        S(g, "line", { x1: L, y1: 267, x2: L + 30, y2: 267, stroke: "main", "stroke-width": 3.6, opacity: sub(a2, 0.6, 1) });
        line(g, x2 - 12, 274, vform(a, h, kk), { size: 23, fill: "main", weight: 600, opacity: sub(a2, 0.6, 1) }, PW - 60);
      }
      if (a3 > 0){
        line(g, L, 326, "顶点 " + pt(h, kk), { size: 21, fill: "key", weight: 600, opacity: sub(a3, 0.4, 0.8) });
        line(g, L, 360, "对称轴：直线 `x` = " + fmt(h), { size: 20, opacity: sub(a3, 0.2, 0.6) });
      }
      if (a4 > 0){
        line(g, L, 412, "展开：", { size: 19, fill: "aux", opacity: sub(a4, 0, 0.3) });
        const mid = h === 0 ? null : (a === 1 ? "" : a === -1 ? "−" : fmt(a)) + (Math.abs(a) === 1 && a === 1 ? "" : "(") + polyStr([[1, "`x`^{2}"], [-2 * h, "`x`"], [h * h, ""]]) + (a === 1 ? "" : ")") + plusK(kk);
        if (mid) line(g, L, 448, "`y` = " + mid, { size: 21, opacity: sub(a4, 0.1, 0.5) });
        line(g, L, mid ? 492 : 448, "`y` = " + polyStr([[a, "`x`^{2}"], [B.b, "`x`"], [B.c, ""]]), { size: 23, fill: "ok", weight: 600, opacity: sub(a4, 0.5, 0.9) });
        line(g, L, mid ? 530 : 486, "与 `y` 轴交于 " + pt(0, B.c), { size: 18, fill: "ok", opacity: sub(a4, 0.6, 1) });
      }
    }
  };
})());
