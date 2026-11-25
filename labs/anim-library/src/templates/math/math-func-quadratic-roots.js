/* 二次函数与一元二次方程、一元二次不等式 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, num, card, pulse, fracH } = JY;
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
  function line(g, x, y, s, o, maxW = PW - 28){ const t = T(g, x, y, s, { halo: false, ...o });
    try { const L = t.getBBox().width; if (L > maxW) t.setAttribute("transform", `translate(${x} ${y}) scale(${maxW / L}) translate(${-x} ${-y})`); } catch (e) {} return t; }

  /* ---- 式子与求根 ---- */
  function polyStr(cs){ let s = ""; for (const [v, x] of cs){ if (Math.abs(v) < 1e-12) continue; const m = Math.abs(v), body = (Math.abs(m - 1) < 1e-12 && x) ? x : fmt(m) + x;
      s += s ? (v < 0 ? " − " : " + ") + body : (v < 0 ? "−" : "") + body; } return s || "0"; }
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");
  const gcd = (x, y) => { x = Math.abs(Math.round(x)); y = Math.abs(Math.round(y)); while (y){ [x, y] = [y, x % y]; } return x; };
  /* 根的精确写法：有理数写分数，否则写 (p ± m√n)/d。返回 { t: 舞台写法, h: 字幕写法 } */
  function exactRoots(P, D){
    const { a, b } = P;
    if (D < -1e-9) return [];
    if (Math.abs(D) <= 1e-9){ const x = -b / (2 * a); return [{ v: x, t: JY.numFrac(x), h: JY.numH(x) }]; }
    const Di = Math.round(D); let m = 1; for (let i = Math.floor(Math.sqrt(Di)); i >= 1; i--) if (Di % (i * i) === 0){ m = i; break; }
    const n = Di / (m * m), vs = [(-b - Math.sqrt(D)) / (2 * a), (-b + Math.sqrt(D)) / (2 * a)].sort((x, y) => x - y);
    if (n === 1) return vs.map(x => ({ v: x, t: JY.numFrac(x), h: JY.numH(x) }));
    let d = Math.round(2 * a), p = -b; if (d < 0){ d = -d; p = -p; }
    const g = gcd(gcd(p, m) || m, d) || 1; p /= g; m /= g; d /= g;
    const mk = sg => { const rad = (m === 1 ? "" : m) + "√" + n, core = p !== 0 ? fmt(p) + (sg < 0 ? " − " : " + ") + rad : (sg < 0 ? "−" : "") + rad;
      if (d === 1) return { t: core, h: core };
      if (p !== 0) return { t: "(" + core + ")/" + d, h: fracH(core, d) };
      return { t: core + "/" + d, h: (sg < 0 ? "−" : "") + fracH(rad, d) }; };
    return [{ v: vs[0], ...mk(-1) }, { v: vs[1], ...mk(1) }];
  }
  function derive(P){
    const { a, b, c } = P, h = -b / (2 * a), k = c - b * b / (4 * a), D = b * b - 4 * a * c, R = exactRoots(P, D);
    const f = x => a * x * x + b * x + c;
    // 按根把数轴分段，逐段看正负
    const br = R.map(r => r.v), ivs = [];
    const edges = [-Infinity, ...br, Infinity];
    for (let i = 0; i < edges.length - 1; i++){ const lo = edges[i], hi = edges[i + 1], t = isFinite(lo) && isFinite(hi) ? (lo + hi) / 2 : isFinite(lo) ? lo + 1 : isFinite(hi) ? hi - 1 : 0;
      ivs.push({ lo, hi, i, sign: Math.sign(f(t)) }); }
    const pos = ivs.filter(v => v.sign > 0), neg = ivs.filter(v => v.sign < 0);
    return { h, k, D, R, f, pos, neg, ivs };
  }
  /* 解集的写法 */
  function setStr(set, R, D, H){
    const X = H ? "<i>x</i>" : "`x`", nm = i => H ? R[i].h : R[i].t;
    if (!set.length) return "无解";
    if (set.length === 1 && !isFinite(set[0].lo) && !isFinite(set[0].hi)) return "全体实数";
    if (Math.abs(D) <= 1e-9 && set.length === 2) return `${X} ≠ ${nm(0)} 的一切实数`;
    return set.map(v => !isFinite(v.lo) ? `${X} &lt; ${nm(v.i)}` : !isFinite(v.hi) ? `${X} &gt; ${nm(v.i - 1)}` : `${nm(v.i - 1)} &lt; ${X} &lt; ${nm(v.i)}`)
      .join(" 或 ").replace(/&lt;/g, H ? "&lt;" : "<").replace(/&gt;/g, H ? "&gt;" : ">");
  }

  function mkPlane(v){ const u = Math.min((BOX[2] - BOX[0]) / (v.xmax - v.xmin), (BOX[3] - BOX[1]) / (v.ymax - v.ymin)), t = Math.max(1, JY.niceStep(u, 30));
    return JY.plane({ ...v, box: BOX, tickX: t, tickY: t }); }
  function fit(P){
    const { h, k, R } = derive(P);
    // 曲线要伸到 x 轴另一侧一段，开口方向上的部分才看得清
    const a = P.a, yt = a > 0 ? Math.max(k + Math.min(5 * a, 6), 2.5) : Math.min(k - Math.min(-5 * a, 6), -2.5), dx = Math.sqrt((yt - k) / a);
    const xs = [0, h - dx, h + dx, ...R.map(r => r.v)], ys = [0, k, yt];
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const u = Math.min((BOX[2] - BOX[0]) / (x1 - x0), (BOX[3] - BOX[1]) / (y1 - y0)), m = 40 / u;
    return { xmin: x0 - m, xmax: x1 + m, ymin: y0 - m, ymax: y1 + m };
  }

  function build(P, view){
    const d = derive(P), pl = mkPlane(view), { sx, sy, X0, X1, Y0, Y1 } = pl;
    const ax0 = clamp(sy(0), Y0, Y1), ay0 = clamp(sx(0), X0, X1);
    const pc = placer([X0 + 2, Y0 + 2, X1 - 2, Y1 - 2]);
    const pts = []; for (let i = 0; i <= 240; i++){ const x = pl.xl + (pl.xr - pl.xl) * i / 240, py = sy(d.f(x)); pts.push(py > Y0 - 40 && py < Y1 + 40 ? [sx(x), py] : [NaN, NaN]); }
    pc.line(pts); pc.line([[X0, ax0], [X1, ax0]]); pc.line([[ay0, Y0], [ay0, Y1]]);
    pc.block([X1 - 16, ax0 + 4, X1 + 22, ax0 + 30]); pc.block([ay0 - 28, Y0 - 30, ay0 - 4, Y0 + 4]);
    d.R.forEach(r => pc.block([sx(r.v) - 8, ax0 - 8, sx(r.v) + 8, ax0 + 8]));
    const names = d.R.length === 2 ? ["`x`_{1}", "`x`_{2}"] : ["`x`_{1} = `x`_{2}"];
    const labs = d.R.map((r, i) => { const p = [sx(r.v), ax0], left = d.R.length === 2 && i === 0, sz = 20, nm = names[i], h = sz * 0.35;
      const c = left ? [[p[0] - 12, p[1] + 26, "end"], [p[0] - 12, p[1] - 12, "end"], [p[0], p[1] + 30, "middle"], [p[0], p[1] - 16, "middle"], [p[0] + 12, p[1] + 26, "start"], [p[0] + 12, p[1] - 12, "start"]]
        : [[p[0] + 12, p[1] + 26, "start"], [p[0] + 12, p[1] - 12, "start"], [p[0], p[1] + 30, "middle"], [p[0], p[1] - 16, "middle"], [p[0] - 12, p[1] + 26, "end"], [p[0] - 12, p[1] - 12, "end"]];
      c.push([p[0] + 14, p[1] + 44, "start"], [p[0] - 14, p[1] + 44, "end"], [p[0] + 14, p[1] - 30, "start"], [p[0] - 14, p[1] - 30, "end"], [p[0], p[1] + h + 50, "middle"], [p[0], p[1] - 46, "middle"]);
      return { nm, ...pc.put(c, nm, sz) }; });
    return { ...d, pl, ax0, labs };
  }

  return {
    id: "math-func-quadratic-roots", subject: "数学", module: "函数", title: "二次函数与方程、不等式",
    desc: "给出 y = ax² + bx + c 的系数，画出抛物线，说明它与 x 轴的交点就是方程 ax² + bx + c = 0 的根，Δ 的符号决定交点个数，再从图象读出 ax² + bx + c > 0 和 < 0 的解集。讲二次函数与一元二次方程、不等式的关系时用。",
    kps: ["二次函数与一元二次方程的关系", "根的判别式 Δ 与抛物线和 x 轴交点个数", "利用二次函数图象解一元二次不等式", "数形结合"],
    params: [
      { key: "a", label: "a", min: -2, max: 2, step: 0.5 },
      { key: "b", label: "b", min: -6, max: 6, step: 1 },
      { key: "c", label: "c", min: -6, max: 6, step: 1 } ],
    presets: [
      { name: "两个交点：y = x² − 2x − 3", p: { a: 1, b: -2, c: -3 } },
      { name: "开口向下", p: { a: -1, b: -1, c: 6 } },
      { name: "一个交点（Δ = 0）", p: { a: 1, b: -4, c: 4 } },
      { name: "没有交点（Δ < 0）", p: { a: 0.5, b: -2, c: 3 } },
      { name: "根是无理数", p: { a: 1, b: 2, c: -4 } },
      { name: "填错的例子（a = 0）", p: { a: 0, b: 2, c: -4 }, bad: true } ],
    validate(P){ return P.a === 0 ? "a 不能等于 0：a = 0 时 y = bx + c 是一次函数，不是二次函数。请让 a 取不为 0 的数，如 1 或 −1。" : null; },
    stepNames: ["画抛物线", "交点与根", "Δ 与交点个数", "y>0 的范围", "y<0 的范围"],
    dur: [1500, 1400, 1400, 1600, 1600],
    fit,
    needsRefit(P, v){ const pl = mkPlane(v), d = derive(P); return [[d.h, d.k], ...d.R.map(r => [r.v, 0])].some(([x, y]) => !pl.inside(x, y, 30)); },
    caption(P, s){
      const { D, R, pos, neg } = derive(P), e = html(polyStr([[P.a, "`x`^{2}"], [P.b, "`x`"], [P.c, ""]]));
      switch (s){
        case 0: return `画出二次函数 <i>y</i> = ${e} 的图象。<i>a</i> ${P.a > 0 ? "&gt; 0，开口向上" : "&lt; 0，开口向下"}。`;
        case 1: return R.length === 2 ? `抛物线与 <i>x</i> 轴交点的横坐标就是方程 ${e} = 0 的根：<b><i>x</i><sub>1</sub> = ${R[0].h}，<i>x</i><sub>2</sub> = ${R[1].h}</b>。`
          : R.length === 1 ? `抛物线与 <i>x</i> 轴只有一个公共点，方程 ${e} = 0 有<b>两个相等的实数根 <i>x</i><sub>1</sub> = <i>x</i><sub>2</sub> = ${R[0].h}</b>。`
          : `抛物线与 <i>x</i> 轴没有公共点，所以方程 ${e} = 0 <b>没有实数根</b>。`;
        case 2: return `Δ = <i>b</i><sup>2</sup> − 4<i>ac</i> = ${fmt(D)}${D > 0 ? " &gt; 0" : D < 0 ? " &lt; 0" : ""}，所以抛物线与 <i>x</i> 轴有<b>${D > 0 ? "两个" : D < 0 ? "没有" : "一个"}交点</b>。`;
        case 3: return pos.length ? `<i>y</i> &gt; 0 就是图象在 <i>x</i> 轴上方的部分（红色）。${e} &gt; 0 的解集：<b>${setStr(pos, R, D, true)}</b>。`
          : `图象没有在 <i>x</i> 轴上方的部分，所以不等式 ${e} &gt; 0 <b>无解</b>。`;
        default: return neg.length ? `<i>y</i> &lt; 0 就是图象在 <i>x</i> 轴下方的部分（紫色）。${e} &lt; 0 的解集：<b>${setStr(neg, R, D, true)}</b>。`
          : `图象没有在 <i>x</i> 轴下方的部分，所以不等式 ${e} &lt; 0 <b>无解</b>。`;
      }
    },
    draw(g, P, s, k, view){
      const B = build(P, view), { pl, f, R, D, pos, neg, ax0 } = B, { sx, sy } = pl;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const poly = polyStr([[P.a, "`x`^{2}"], [P.b, "`x`"], [P.c, ""]]);
      pl.grid(g, { opacity: a0 });
      pl.axes(g, { opacity: a0, progress: sub(a0, 0, 0.4) });
      T(g, 24, 38, "`y` = " + poly, { size: 27, fill: "main", weight: 600, halo: false });

      // x 轴上的区间（画在曲线下面）
      const band = (set, col, t) => set.forEach(v => { const lo = Math.max(v.lo, pl.xl), hi = Math.min(v.hi, pl.xr); if (hi <= lo) return;
        const x0 = sx(lo), x1 = lerp(x0, sx(hi), ease(t)); if (x1 - x0 < 1) return;
        S(g, "line", { x1: x0, y1: ax0, x2: x1, y2: ax0, stroke: col, "stroke-width": 8, opacity: 0.55 }); });
      if (a3 > 0) band(pos, "key", sub(a3, 0.4, 0.9));
      if (a4 > 0) band(neg, "alt", sub(a4, 0.4, 0.9));

      pl.plot(g, f, { progress: sub(a0, 0.3, 1) });
      // 上方 / 下方的曲线加粗
      const thick = (set, col, t) => set.forEach(v => pl.plot(g, f, { from: v.lo, to: v.hi, color: col, width: 6.5, progress: t }));
      if (a3 > 0) thick(pos, "key", sub(a3, 0, 0.5));
      if (a4 > 0) thick(neg, "alt", sub(a4, 0, 0.5));

      // 与 x 轴的交点
      if (a1 > 0){
        R.forEach((r, i) => { const p = [sx(r.v), ax0];
          if (s === 1) pulse(g, p, sub(a1, 0.3, 1), "ok", 8);
          S(g, "circle", { cx: p[0], cy: p[1], r: 7 * easeOut(sub(a1, 0, 0.4)), fill: "bg", stroke: "ok", "stroke-width": 3.2 });
          const L = B.labs[i]; T(g, L.x, L.y, L.nm, { size: 20, anchor: L.anchor, fill: "ok", weight: 600, opacity: sub(a1, 0.3, 0.7) }); });
      }

      // ---- 右侧面板 ----
      card(g, PX, PY0, PW, PY1 - PY0, { opacity: a0 });
      const L = PX + 16;
      S(g, "line", { x1: L, y1: 99, x2: L + 30, y2: 99, stroke: "main", "stroke-width": 3.6, opacity: a0 });
      line(g, L + 42, 106, "`y` = " + poly, { size: 22, fill: "main", weight: 600, opacity: a0 }, PW - 60);
      if (a1 > 0){
        line(g, L, 148, "令 `y` = 0，方程", { size: 18, fill: "aux", opacity: sub(a1, 0, 0.3) });
        line(g, L, 182, poly + " = 0", { size: 21, opacity: sub(a1, 0, 0.4) });
        line(g, L, 218, R.length === 2 ? `\`x\`_{1} = ${R[0].t}，\`x\`_{2} = ${R[1].t}` : R.length === 1 ? `\`x\`_{1} = \`x\`_{2} = ${R[0].t}` : "没有实数根",
          { size: 21, fill: "ok", weight: 600, opacity: sub(a1, 0.4, 0.9) });
      }
      if (a2 > 0){
        const sg = D > 1e-9 ? 0 : D < -1e-9 ? 2 : 1;
        line(g, L, 264, `Δ = \`b\`^{2} − 4\`ac\` = ${fmt(D)}`, { size: 21, weight: 600, opacity: sub(a2, 0, 0.4) });
        ["Δ > 0：两个交点", "Δ = 0：一个交点", "Δ < 0：没有交点"].forEach((t, i) => {
          const y = 298 + i * 30, on = i === sg, op = sub(a2, 0.2 + i * 0.1, 0.5 + i * 0.1);
          if (on) S(g, "rect", { x: L - 6, y: y - 20, width: PW - 20, height: 28, rx: 6, fill: "okS", opacity: sub(a2, 0.6, 1) });
          line(g, L + 6, y, t, { size: 18, fill: on ? "ok" : "aux", weight: on ? 600 : 400, opacity: op }); });
      }
      if (a3 > 0){
        line(g, L, 412, poly + " > 0", { size: 20, fill: "key", opacity: sub(a3, 0, 0.4) });
        line(g, L, 444, "解集：" + setStr(pos, R, D, false), { size: 20, fill: "key", weight: 600, opacity: sub(a3, 0.5, 1) });
      }
      if (a4 > 0){
        line(g, L, 496, poly + " < 0", { size: 20, fill: "alt", opacity: sub(a4, 0, 0.4) });
        line(g, L, 528, "解集：" + setStr(neg, R, D, false), { size: 20, fill: "alt", weight: 600, opacity: sub(a4, 0.5, 1) });
      }
    }
  };
})());
