/* 动点问题的函数图象：P 沿图形边界匀速运动，y 是三角形面积。左边图形、右边图象同步，图象折点对应 P 到达顶点的时刻 */
JY.register((() => {
  const { S, T, fracT, ease, easeOut, clamp, lerp, vis, sub, num, fracH, geo, dot, seg, poly, labelPt, labelSeg, rightAngle, pulse, fitPoints } = JY;
  const GX0 = 492, GX1 = 916, GY0 = 96, GY1 = 432;                       // 图象区
  const LX = 34, LY = [436, 490, 544];                                    // 分段函数三行

  /* 半整数的写法：{ s(舞台, 行内), parts(舞台, 竖式分数), h(讲解) } */
  function half(v){ const n = Math.round(v * 2);
    if (n % 2 === 0) return { parts: [num(n / 2)], h: num(n / 2), int: true };
    return { parts: [n < 0 ? "−" : null, { fr: [String(Math.abs(n)), "2"] }], h: (n < 0 ? "−" : "") + fracH(Math.abs(n), 2), int: false }; }
  /* kx + m 的各段 */
  function lin(k, m){
    const out = []; if (Math.abs(k) > 1e-9){ if (Math.abs(Math.abs(k) - 1) < 1e-9) out.push(k < 0 ? "−`x`" : "`x`"); else { out.push(...half(k).parts, "`x`"); } }
    if (Math.abs(m) > 1e-9 || !out.length){ if (out.length){ out.push(m < 0 ? " − " : " + "); out.push(...half(Math.abs(m)).parts); } else out.push(...half(m).parts); }
    return out.map(p => typeof p === "string" ? p : p);
  }
  const linH = (k, m) => { let s = ""; if (Math.abs(k) > 1e-9) s += Math.abs(Math.abs(k) - 1) < 1e-9 ? (k < 0 ? "−" : "") + "<i>x</i>" : half(k).h + "<i>x</i>";
    if (Math.abs(m) > 1e-9 || !s) s += s ? (m < 0 ? " − " : " + ") + half(Math.abs(m)).h : half(m).h; return s; };
  function rich(g, x, y, parts, o = {}){
    const size = o.size || 22, gg = S(g, "g", { opacity: o.opacity }); let cx = x;
    for (const p of parts){ if (p == null || p === "") continue;
      if (typeof p === "string"){ const t = T(gg, cx, y, p.trim(), { size, fill: o.fill, weight: o.weight, halo: false }); cx += t.getComputedTextLength() + (/\s$/.test(p) ? size * 0.3 : 0) + (/^\s/.test(p) ? 0 : 0);
        if (/^\s/.test(p)) { t.setAttribute("x", +t.getAttribute("x") + size * 0.3); cx += size * 0.3; } }
      else { const w0 = S(gg, "g", {}); const w = fracT(w0, 0, y - size * 0.3, p.fr[0], p.fr[1], { size: size * 0.8, fill: o.fill, weight: o.weight, halo: false });
        w0.setAttribute("transform", `translate(${cx + w / 2 + 1} 0)`); cx += w + 3; } }
    return cx - x;
  }
  /* 最简二次根式 √n */
  function root(n){ const r = Math.sqrt(n); if (Math.abs(r - Math.round(r)) < 1e-9) return { s: num(Math.round(r)), h: num(Math.round(r)), int: true };
    let k = 1; for (let i = 2; i * i <= n; i++) if (n % (i * i) === 0) k = i; return { s: (k > 1 ? k : "") + "√" + n / (k * k), h: (k > 1 ? k : "") + JY.sqrtH(n / (k * k)), int: false }; }

  function build(P){
    const { shape, a, b } = P, rect = shape === "rect";
    let m, names, route, seg3, fixed;
    if (rect){ m = { A: [0, a], B: [0, 0], C: [b, 0], D: [b, a] }; names = ["A", "B", "C", "D"]; }
    else { m = { A: [0, a], C: [0, 0], B: [b, 0] }; names = ["A", "C", "B", "A"]; }
    const c2 = a * a + b * b, c = Math.sqrt(c2), cr = root(c2);
    const lens = rect ? [a, b, a] : [a, b, c], br = [0, lens[0], lens[0] + lens[1], lens[0] + lens[1] + lens[2]], end = br[3];
    const Y = a * b / 2;
    // 三段的解析式 y = k x + m0
    const pieces = rect ? [[b / 2, 0], [0, Y], [-b / 2, b * (2 * a + b) / 2]] : [[b / 2, 0], [-a / 2, a * (a + b) / 2], [0, 0]];
    const f = x => { const i = x <= br[1] ? 0 : x <= br[2] ? 1 : 2; return pieces[i][0] * x + pieces[i][1]; };
    const pts = rect ? [m.A, m.B, m.C, m.D] : [m.A, m.C, m.B, m.A];
    const fit = fitPoints(rect ? [m.A, m.B, m.C, m.D] : [m.A, m.B, m.C], [96, 104, 404, 352]);
    const S2 = {}; for (const k in m) S2[k] = fit.P(m[k]);
    const sp = pts.map(p => fit.P(p));
    const posAt = x => { x = clamp(x, 0, end); const i = x <= br[1] ? 0 : x <= br[2] ? 1 : 2; const t = lens[i] ? (x - br[i]) / lens[i] : 0; return geo.lerp(sp[i], sp[i + 1], t); };
    const ux = (GX1 - GX0 - 136) / end, uy = (GY1 - GY0 - 100) / Y;
    const pl = JY.plane({ xmin: -36 / ux, xmax: end + 100 / ux, ymin: -44 / uy, ymax: Y + 56 / uy, box: [GX0, GY0, GX1, GY1], equal: false });
    const endS = rect || cr.int ? num(end) : `${num(a + b)} + ${cr.s}`, endH = rect || cr.int ? num(end) : `${num(a + b)} + ${cr.h}`;
    return { rect, m: S2, names, sp, lens, br, end, endS, endH, Y, pieces, f, posAt, pl, cr, G: geo.centroid(Object.values(S2)) };
  }
  /* 第 s 步、进度 k 时 P 走过的路程 */
  function curX(b, s, k){
    if (s === 0) return 0;
    if (s <= 3) return lerp(b.br[s - 1], b.br[s], s === 3 ? ease(k) : easeOut(k) * 0 + ease(k));
    if (s === 4) return b.end * ease(k);
    return b.end;
  }
  const rangeT = (b, i) => { const L = ["0", num(b.br[1]), num(b.br[2]), b.endS]; return `（${L[i]} ${i ? "<" : "≤"} \`x\` ≤ ${L[i + 1]}）`; };
  const rangeH = (b, i) => rangeT(b, i).replace(b.endS, b.endH).replace(/`([^`]*)`/g, "<i>$1</i>");

  return {
    id: "math-func-moving-point", subject: "数学", module: "函数", title: "动点问题的函数图象",
    desc: "点 P 从 A 出发沿矩形（A→B→C→D，y = △APD 的面积）或直角三角形（A→C→B→A 一周，y = △ABP 的面积）的边界运动，路程为 x。左边图形、右边图象同步画出，三段分别求式，折点对应 P 到达顶点，最后写成分段函数。用于“动点问题的函数图象”选择题和分段函数题。",
    kps: ["动点问题的函数图象", "分段函数", "一次函数的图象", "三角形面积的计算"],
    params: [
      { key: "shape", label: "图形", values: ["rect", "rtri"], names: ["矩形 ABCD", "直角三角形 ABC（∠C = 90°）"] },
      { key: "a", label: "a（矩形：AB；三角形：AC）", min: 1, max: 12, step: 1, unit: "cm" },
      { key: "b", label: "b（矩形：BC；三角形：BC）", min: 1, max: 12, step: 1, unit: "cm" } ],
    presets: [
      { name: "矩形 4 × 5", p: { shape: "rect", a: 4, b: 5 } },
      { name: "直角三角形 3、4、5", p: { shape: "rtri", a: 3, b: 4 } },
      { name: "正方形", p: { shape: "rect", a: 4, b: 4 } },
      { name: "扁长的矩形", p: { shape: "rect", a: 2, b: 7 } },
      { name: "直角三角形 6、8、10", p: { shape: "rtri", a: 6, b: 8 } },
      { name: "填错的例子（边长不是整数）", p: { shape: "rect", a: 2.5, b: 6 }, bad: true } ],
    validate(P){
      if (!Number.isInteger(P.a) || !Number.isInteger(P.b)) return `边长 a = ${num(P.a)}、b = ${num(P.b)} 要取整数（单位 cm）。`;
      if (Math.max(P.a, P.b) > 4 * Math.min(P.a, P.b)) return `a = ${num(P.a)}、b = ${num(P.b)} 相差太大，图形太扁画不清。请让长边不超过短边的 4 倍。`;
      return null;
    },
    stepNames: ["图形与动点", "第一段", "第二段", "第三段", "完整图象", "分段表达式"],
    dur: [1300, 2000, 2000, 2000, 3600, 1500],
    caption(P, s){
      const b = build(P), A = num(P.a), B = num(P.b), e1 = num(b.br[1]), e2 = num(b.br[2]);
      if (b.rect) switch (s){
        case 0: return `矩形 <i>ABCD</i> 中，<i>AB</i> = ${A} cm，<i>BC</i> = ${B} cm。点 <i>P</i> 从 <i>A</i> 出发沿 <i>A</i>→<i>B</i>→<i>C</i>→<i>D</i> 运动，路程为 <i>x</i> cm，△<i>APD</i> 的面积为 <i>y</i> cm²。`;
        case 1: return `<i>P</i> 在 <i>AB</i> 上${rangeH(b, 0)}：<i>AP</i> = <i>x</i>，<i>y</i> = ½<i>AD</i>·<i>AP</i> = <b>${linH(...b.pieces[0])}</b>，图象是上升的线段。`;
        case 2: return `<i>P</i> 在 <i>BC</i> 上${rangeH(b, 1)}：△<i>APD</i> 的高始终等于 <i>AB</i>，<b><i>y</i> = ${half(b.Y).h}</b> 不变，图象是水平线段。`;
        case 3: return `<i>P</i> 在 <i>CD</i> 上${rangeH(b, 2)}：<i>PD</i> = ${b.endH} − <i>x</i>，<i>y</i> = ½<i>AD</i>·<i>PD</i> = <b>${linH(...b.pieces[2])}</b>，图象下降。`;
        case 4: return `完整图象由三段组成。折点 <i>x</i> = ${e1}、${e2} 正是 <i>P</i> 到达 <i>B</i>、<i>C</i> 的时刻：<b>图形的顶点对应图象的折点</b>。`;
        default: return `把三段合起来，就是 <i>y</i> 关于 <i>x</i> 的<b>分段函数</b>。各段 <i>x</i> 的范围首尾相接，合起来是 0 ≤ <i>x</i> ≤ ${b.endH}。`;
      }
      switch (s){
        case 0: return `Rt△<i>ABC</i> 中，∠<i>C</i> = 90°，<i>AC</i> = ${A} cm，<i>BC</i> = ${B} cm。<i>P</i> 从 <i>A</i> 出发沿 <i>A</i>→<i>C</i>→<i>B</i>→<i>A</i> 运动一周，路程为 <i>x</i> cm，△<i>ABP</i> 的面积为 <i>y</i> cm²。`;
        case 1: return `<i>P</i> 在 <i>AC</i> 上${rangeH(b, 0)}：<i>AP</i> = <i>x</i>，高是 <i>BC</i>，<i>y</i> = ½·<i>x</i>·${B} = <b>${linH(...b.pieces[0])}</b>，图象上升。`;
        case 2: return `<i>P</i> 在 <i>CB</i> 上${rangeH(b, 1)}：<i>PB</i> = ${e2} − <i>x</i>，高是 <i>AC</i>，<i>y</i> = <b>${linH(...b.pieces[1])}</b>，到 <i>B</i> 时 <i>y</i> = 0。`;
        case 3: return `<i>P</i> 在 <i>BA</i> 上${rangeH(b, 2)}：<i>A</i>、<i>B</i>、<i>P</i> 在同一直线上，构不成三角形，<b><i>y</i> = 0</b>，图象在 <i>x</i> 轴上。`;
        case 4: return `完整图象由三段组成。折点 <i>x</i> = ${e1}、${e2} 正是 <i>P</i> 到达 <i>C</i>、<i>B</i> 的时刻：<b>图形的顶点对应图象的折点</b>。`;
        default: return `把三段合起来，就是 <i>y</i> 关于 <i>x</i> 的<b>分段函数</b>。<i>AB</i> = ${b.cr.h} cm，所以 <i>x</i> 最大是 ${b.endH}。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { m, pl } = b, { sx, sy } = pl;
      T(g, 24, 38, "动点问题的函数图象", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const x = curX(b, s, k), Pp = b.posAt(x), y = b.f(x);

      // ---- 图形 ----
      const shapePts = b.rect ? [m.A, m.B, m.C, m.D] : [m.A, m.C, m.B];
      poly(g, shapePts, { stroke: "ink", fill: "none", opacity: a0 });
      if (!b.rect) rightAngle(g, m.A, m.C, m.B, { opacity: a0 });
      const fixed = b.rect ? [m.A, m.D] : [m.A, m.B];
      seg(g, fixed[0], fixed[1], { color: "key", width: 3.2, opacity: a0 });
      if (y > 1e-9) poly(g, [fixed[0], Pp, fixed[1]], { stroke: "key", width: 2.2, fill: "keyS", fillOpacity: 0.85, opacity: a0 });
      // 走过的路
      if (x > 0){ const tr = [b.sp[0]]; for (let i = 1; i <= 3; i++){ if (b.br[i] <= x) tr.push(b.sp[i]); } tr.push(Pp); poly(g, tr, { close: false, stroke: "main", width: 4, opacity: 0.55 }); }
      // 顶点名
      const away = b.G;
      for (const n in m) labelPt(g, m[n], "`" + n + "`", { away, dist: 20, opacity: a0 });
      // 边长
      const op0 = sub(a0, 0.4, 1);
      if (b.rect){
        T(g, m.A[0] - 14, (m.A[1] + m.B[1]) / 2 + 6, `${num(P.a)} cm`, { size: 18, anchor: "end", fill: "aux", opacity: op0 });
        T(g, (m.B[0] + m.C[0]) / 2, m.B[1] + 28, `${num(P.b)} cm`, { size: 18, anchor: "middle", fill: "aux", opacity: op0 });
      } else {
        T(g, m.A[0] - 14, (m.A[1] + m.C[1]) / 2 + 6, `${num(P.a)} cm`, { size: 18, anchor: "end", fill: "aux", opacity: op0 });
        T(g, (m.C[0] + m.B[0]) / 2, m.C[1] + 28, `${num(P.b)} cm`, { size: 18, anchor: "middle", fill: "aux", opacity: op0 });
        labelSeg(g, m.A, m.B, `${b.cr.s} cm`, { side: 1, dist: 30, size: 18, fill: "aux", opacity: op0 });
      }
      // 动点 P：标在图形内侧
      dot(g, Pp, { r: 7, color: "key", opacity: a0 });
      const dirIn = geo.unit(geo.sub(b.G, Pp));
      T(g, Pp[0] + dirIn[0] * 22, Pp[1] + dirIn[1] * 22 + 7, "`P`", { size: 21, anchor: "middle", fill: "key", weight: 600, opacity: a0 });
      if (s === 0) pulse(g, Pp, k);

      // ---- 图象 ----
      const busyX = [], busyY = [];
      const reached = b.br.map((v, i) => i > 0 && (s > i || (s === i && k >= 1) || s >= 4));
      [1, 2, 3].forEach(i => { if (reached[i]) busyX.push([sx(b.br[i]) - 26, sx(b.br[i]) + 26]); });
      if (s >= 1) busyY.push(sy(b.Y));
      pl.grid(g, { opacity: a0 * 0.7 });
      pl.axes(g, { opacity: a0, progress: a0, xName: "`x`/cm", yName: "`y`/cm^{2}", busyX, busyY });
      if (x > 0){ const gp = [[0, b.f(0)]]; for (let i = 1; i <= 3; i++) if (b.br[i] < x) gp.push([b.br[i], b.f(b.br[i])]); gp.push([x, y]);
        poly(g, gp.map(p => pl.P(p)), { close: false, stroke: "main", width: 3.6 }); }
      // 折点
      const names = b.rect ? ["B", "C", "D"] : ["C", "B", "A"];
      [1, 2, 3].forEach(i => { if (!reached[i]) return; const X = b.br[i], Yv = b.f(X), Q = [sx(X), sy(Yv)];
        if (Yv > 1e-9) seg(g, Q, [Q[0], sy(0)], { color: "aux", width: 2, dash: "6 6" });
        dot(g, Q, { r: 5.5, color: "main" });
        T(g, Q[0], sy(0) + 23, i === 3 ? b.endS : num(X), { size: 17, anchor: "middle", fill: "key", weight: 600 });
        const up = Yv > 1e-9, la = sub(a4, 0.15 + 0.25 * (i - 1), 0.45 + 0.25 * (i - 1));
        if (la > 0){ dot(g, Q, { r: 9, hollow: true, color: "ok", opacity: la });
          T(g, Q[0] + (i === 1 ? -8 : 10), Q[1] - 15, `\`P\` 到 \`${names[i - 1]}\``, { size: 17, anchor: i === 1 ? "end" : "start", fill: "ok", weight: 600, opacity: la }); }
      });
      if (s >= 1){ seg(g, [sx(0), sy(b.Y)], [sx(b.br[1]), sy(b.Y)], { color: "aux", width: 2, dash: "6 6", opacity: s >= 1 ? 1 : 0 });
        T(g, sx(0) - 9, sy(b.Y) + 6, b.Y % 1 ? num(b.Y) : num(b.Y), { size: 17, anchor: "end", fill: "key", weight: 600 }); }
      if (x > 0) dot(g, [sx(x), sy(y)], { r: 7, color: "key" });
      if (s === 4){ /* 折点闪一下 */ [1, 2].forEach(i => { if (Math.abs(x - b.br[i]) < b.end * 0.04) pulse(g, [sx(b.br[i]), sy(b.f(b.br[i]))], 0.5, "key"); }); }

      // ---- 分段式 ----
      const nums = ["①", "②", "③"];
      [0, 1, 2].forEach(i => { const op = sub(vis(s, k, i + 1), 0.55, 1); if (op <= 0) return;
        const xs = a5 > 0 ? LX + 92 : LX;
        if (a5 <= 0) T(g, LX, LY[i], nums[i], { size: 20, fill: "aux", opacity: op });
        const w = rich(g, (a5 > 0 ? xs : LX + 30), LY[i], a5 > 0 ? lin(...b.pieces[i]) : ["`y` = ", ...lin(...b.pieces[i])], { size: 22, fill: a5 > 0 ? "key" : "ink", opacity: op });
        T(g, 300, LY[i], rangeT(b, i).replace(/[（）]/g, ""), { size: 20, fill: "aux", opacity: op });
      });
      if (a5 > 0){
        const top = LY[0] - 30, bot = LY[2] + 14, xb = LX + 82, mid = (top + bot) / 2;
        const gg = S(g, "g", { opacity: a5 });
        T(gg, LX, mid + 8, "`y` =", { size: 24, weight: 600, fill: "key", halo: false });
        S(gg, "path", { d: `M${xb + 8} ${top} Q${xb} ${top} ${xb} ${top + 10} L${xb} ${mid - 8} Q${xb} ${mid} ${xb - 7} ${mid} Q${xb} ${mid} ${xb} ${mid + 8} L${xb} ${bot - 10} Q${xb} ${bot} ${xb + 8} ${bot}`, fill: "none", stroke: "key", "stroke-width": 2.2 });
      }
    }
  };
})());
