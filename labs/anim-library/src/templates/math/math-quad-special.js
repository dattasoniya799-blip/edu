/* 矩形、菱形与正方形：由同一个平行四边形连续变形得到 */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, lerp, num, geo, seg, poly, dot, angleMark, rightAngle, tick, labelPt, card } = JY;

  const tw = (s, size) => { let w = 0; for (const ch of String(s).replace(/`|_\{|\^\{|\}/g, "")) w += /[⺀-￯]/.test(ch) ? size : ch === " " ? size * 0.3 : size * 0.56; return w; };
  function place(g, p, n, text, o = {}){
    const size = o.size || 18, d = (o.gap == null ? 13 : o.gap) + Math.abs(n[0]) * tw(text, size) / 2 + Math.abs(n[1]) * size * 0.55;
    return T(g, p[0] + n[0] * d, p[1] + n[1] * d + size * 0.35, text, { size, anchor: "middle", fill: o.fill || "ink", opacity: o.opacity, weight: o.weight });
  }
  const outN = (p, q, c) => { const u = geo.unit(geo.sub(q, p)); let n = [-u[1], u[0]]; if (geo.dot(n, geo.sub(geo.mid(p, q), c)) < 0) n = [-n[0], -n[1]]; return n; };
  const lenTxt = x => (Math.abs(x * 10 - Math.round(x * 10)) < 1e-6 ? "= " : "≈ ") + num(x, 1);
  const arcR = d => d < 55 ? 36 : d < 80 ? 31 : 27;
  const CX = 300, CY = 285;

  /* 第 s 步、进度 k 时图形的状态：AD 的长 b 和 ∠A。变形是连续的 */
  function state(P, s, k){
    if (s === 0) return { b: P.b, ang: P.ang };
    if (s === 1){ const t = ease(sub(k, 0, 0.6)); return { b: P.b, ang: lerp(P.ang, 90, t) }; }
    if (s === 2) return { b: lerp(P.b, P.a, ease(sub(k, 0.25, 0.6))), ang: lerp(90, P.ang, ease(sub(k, 0, 0.25))) };
    if (s === 3) return { b: P.a, ang: lerp(P.ang, 90, ease(sub(k, 0, 0.5))) };
    return { b: P.a, ang: 90 };
  }
  /* 所有状态共用一个比例尺，中心固定，变形时不跳 */
  function scale(P){ const c = Math.abs(Math.cos(geo.rad(P.ang))), m = Math.max(P.a, P.b); return Math.min(480 / (P.a + m * c), 340 / m, 72); }
  function shape(P, b, ang, u){
    const r = geo.rad(ang), dx = b * Math.cos(r), dy = b * Math.sin(r), ox = (P.a + dx) / 2, oy = dy / 2;
    const f = (x, y) => [CX + (x - ox) * u, CY - (y - oy) * u];
    return { A: f(0, 0), B: f(P.a, 0), C: f(P.a + dx, dy), D: f(dx, dy), O: [CX, CY] };
  }
  /* 小图标：把数学坐标的多边形缩放进 w×h，中心放在 (cx, cy) */
  function icon(g, pts, cx, cy, w, h, o){
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const u = Math.min(w / (x1 - x0), h / (y1 - y0)), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    poly(g, pts.map(p => [cx + (p[0] - mx) * u, cy - (p[1] - my) * u]), o);
  }
  const quad = (a, b, ang) => { const r = geo.rad(ang), d = [b * Math.cos(r), b * Math.sin(r)]; return [[0, 0], [a, 0], [a + d[0], d[1]], d]; };
  /* 画一段椭圆，progress 0→1 */
  function ell(g, c, rx, ry, t, o){
    if (t <= 0) return; const n = Math.max(2, Math.round(90 * t)), pts = [];
    for (let i = 0; i <= n; i++){ const a = -Math.PI / 2 + 2 * Math.PI * t * i / n; pts.push([c[0] + rx * Math.cos(a), c[1] + ry * Math.sin(a)]); }
    poly(g, pts, { ...o, close: t >= 1 });
  }

  const BLOCKS = [
    { name: "平行四边形", col: "ink", lines: ["对边平行且相等；对角相等", "对角线互相平分"] },
    { name: "矩形", col: "main", lines: ["有一个角是直角的平行四边形", "四个角都是直角；对角线相等"] },
    { name: "菱形", col: "ok", lines: ["有一组邻边相等的平行四边形", "四条边都相等；对角线互相垂直，", "每条对角线平分一组对角"] },
    { name: "正方形", col: "key", lines: ["既是矩形又是菱形", "四条边相等，四个角都是直角；", "对角线相等且互相垂直平分"] } ];

  return {
    id: "math-quad-special", subject: "数学", module: "四边形", title: "矩形、菱形与正方形",
    desc: "给出平行四边形两邻边长和夹角，把夹角连续拉成 90° 得矩形、把邻边调成相等得菱形、两者兼有得正方形，逐一显示各自的对角线性质，最后画出四种图形的包含关系图。",
    kps: ["矩形的定义与性质", "菱形的定义与性质", "正方形的定义与性质", "特殊平行四边形之间的关系"],
    params: [
      { key: "a", label: "AB 长", min: 4, max: 7, step: 0.5, unit: "cm" },
      { key: "b", label: "AD 长", min: 2.5, max: 6, step: 0.5, unit: "cm" },
      { key: "ang", label: "∠A（∠DAB）", min: 45, max: 135, step: 5, unit: "°" } ],
    presets: [
      { name: "一般的平行四边形", p: { a: 6, b: 4, ang: 60 } },
      { name: "∠A 是钝角", p: { a: 5, b: 3, ang: 120 } },
      { name: "扁的平行四边形", p: { a: 7, b: 3, ang: 45 } },
      { name: "AD 比 AB 长", p: { a: 4, b: 5.5, ang: 70 } },
      { name: "填错的例子（一开始就是菱形）", p: { a: 5, b: 5, ang: 60 }, bad: true } ],
    validate(P){
      if (P.ang === 90) return "∠A = 90° 时一开始就是矩形，演示不出“拉成矩形”。请让 ang 取不是 90° 的角，如 60。";
      if (P.a === P.b) return `AB = AD = ${num(P.a)} cm 时一开始就是菱形，演示不出“调成菱形”。请让两边不相等，如 a = 6、b = 4。`;
      return null;
    },
    stepNames: ["平行四边形", "拉成矩形", "调成菱形", "正方形", "包含关系"],
    caption(P, s){
      const a = num(P.a), b = num(P.b), A = num(P.ang), dr = Math.hypot(P.a, P.b), ds = P.a * Math.SQRT2;
      switch (s){
        case 0: return `平行四边形 <i>ABCD</i>：<i>AB</i> = ${a} cm，<i>AD</i> = ${b} cm，∠<i>A</i> = ${A}°。下面只改它的角或边，看它变成什么。`;
        case 1: return `把 ∠<i>A</i> 拉成 90°，得到<b>矩形</b>：四个角都是直角，<b>对角线相等</b>，<i>AC</i> = <i>BD</i> ${lenTxt(dr)} cm。`;
        case 2: return `角回到 ${A}°，把 <i>AD</i> 调成 ${a} cm，与 <i>AB</i> 相等，得到<b>菱形</b>：四边相等，<b>对角线互相垂直</b>，且平分一组对角。`;
        case 3: return `再把菱形的角拉成 90°，就是<b>正方形</b>：四边相等，四个角都是直角，对角线相等（${lenTxt(ds)} cm）且互相垂直平分。`;
        default: return `正方形既是矩形，又是菱形；矩形、菱形都是平行四边形。<b>特殊的图形具有一般图形的全部性质</b>。`;
      }
    },
    draw(g, P, s, k){
      const u = scale(P), st = state(P, s, k), F = shape(P, st.b, st.ang, u), { A, B, C, D, O } = F, V = [A, B, C, D];
      T(g, 24, 38, "矩形、菱形与正方形", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a4 = vis(s, k, 4);
      const right = 1 - clamp(Math.abs(st.ang - 90) / 6, 0, 1), rhom = 1 - clamp(Math.abs(st.b - P.a) / 0.2, 0, 1);

      // 右侧性质卡片：每步多一块
      let y = 92; card(g, 600, 64, 336, 412, { opacity: sub(a0, 0.5, 1) });
      BLOCKS.forEach((bk, i) => { const ai = vis(s, k, i), op = i === 0 ? sub(ai, 0.5, 1) : sub(ai, 0.6, 1);
        if (op > 0){ T(g, 618, y, bk.name, { size: 19, weight: 600, fill: bk.col, halo: false, opacity: op });
          bk.lines.forEach((l, j) => T(g, 618, y + 27 + j * 25, l, { size: 17, halo: false, opacity: op })); }
        y += 27 + bk.lines.length * 25 + 14; });

      // 变形中的图形（最后一步淡出，让位给包含关系图）
      const fo = 1 - sub(a4, 0, 0.3);
      if (fo > 0){
        const gf = S(g, "g", { opacity: fo });
        // 对角线：第 2 步画出，之后随图形一起变
        const dg = sub(a1, 0.6, 0.85);
        if (dg > 0){ seg(gf, A, C, { color: "main", width: 2.4, progress: ease(dg) }); seg(gf, B, D, { color: "main", width: 2.4, progress: ease(dg) }); }
        // 菱形：对角线垂直、平分对角
        if (rhom > 0 && dg >= 1){
          rightAngle(gf, C, O, D, { color: "ok", opacity: rhom, width: 2 });
          if (right < 0.5){ const op = rhom * (1 - 2 * right);
            angleMark(gf, B, A, C, { r: 40, color: "ok", opacity: op }); angleMark(gf, C, A, D, { r: 40, color: "ok", opacity: op });
            angleMark(gf, D, C, A, { r: 40, color: "ok", opacity: op }); angleMark(gf, A, C, B, { r: 40, color: "ok", opacity: op }); }
        }
        // ∠A：不是直角时画弧和度数；是直角时四个角都画直角符号
        const ao = (1 - right) * a0 * (1 - rhom * (dg >= 1 ? 1 : 0));
        if (ao > 0) angleMark(gf, B, A, D, { r: arcR(st.ang), color: "key", fill: "keyS", label: num(st.ang, 0) + "°", opacity: ao });
        if (right > 0) [[B, A, D], [C, B, A], [D, C, B], [A, D, C]].forEach(([p, q, r]) => rightAngle(gf, p, q, r, { color: "key", opacity: right, width: 2 }));
        // 菱形、正方形：四边相等
        if (rhom > 0) [[A, B], [B, C], [C, D], [D, A]].forEach(([p, q]) => tick(gf, p, q, 1, { color: "ok", opacity: rhom }));
        // 四条边（第 2、3 步正在变的东西加粗描色）
        const hot = s === 1 && k < 0.6 ? "ang" : s === 2 && k > 0.25 && k < 0.6 ? "b" : s === 3 && k < 0.5 ? "ang" : "";
        [[A, B], [B, C], [C, D], [D, A]].forEach(([p, q], i) => seg(gf, p, q, { progress: ease(sub(a0, i * 0.15, i * 0.15 + 0.25)),
          color: hot === "b" && (i === 1 || i === 3) ? "key" : "ink", width: hot === "b" && (i === 1 || i === 3) ? 3.4 : 2.6 }));
        // 边长标注：AB 不变；AD 随变形实时显示
        const lo = sub(a0, 0.6, 1);
        place(gf, geo.mid(A, B), outN(A, B, O), num(P.a) + " cm", { opacity: lo });
        place(gf, geo.mid(A, D), outN(A, D, O), num(st.b, 1) + " cm", { opacity: lo, fill: hot === "b" ? "key" : "ink" });
        ["A", "B", "C", "D"].forEach((n, i) => labelPt(gf, V[i], "`" + n + "`", { away: O, dist: 20, opacity: sub(a0, 0.1 + i * 0.15, 0.3 + i * 0.15) }));
        if (dg > 0.5) { dot(gf, O, { r: 3.5, opacity: sub(dg, 0.5, 1) }); labelPt(gf, O, "`O`", { dir: geo.sub(geo.mid(A, B), O), dist: 22, opacity: sub(dg, 0.5, 1) }); }
        V.forEach(p => dot(gf, p, { r: 4, opacity: a0 }));
      }

      // 下方式子
      const dr = Math.hypot(P.a, P.b), ds = P.a * Math.SQRT2;
      const FX = [
        `\`AB\` = ${num(P.a)} cm，\`AD\` = ${num(P.b)} cm，∠\`A\` = ${num(P.ang)}°`,
        `∠\`A\` = 90°，\`AC\` = \`BD\` ${lenTxt(dr)} cm`,
        "`AB` = `AD`，`AC` ⊥ `BD`，∠`BAC` = ∠`DAC`",
        `\`AC\` = \`BD\` ${lenTxt(ds)} cm，\`AC\` ⊥ \`BD\``,
        "正方形既是矩形，又是菱形" ];
      const col = ["ink", "main", "ok", "key", "key"];
      FX.forEach((t, i) => { const ai = vis(s, k, i), an = i < 4 ? vis(s, k, i + 1) : 0, st0 = i === 0 ? 0.6 : i === 4 ? 0.85 : 0.75;
        const op = sub(ai, st0, 1) * (1 - sub(an, 0, 0.2)); if (op > 0) T(g, CX, 550, t, { size: 24, anchor: "middle", fill: col[i], weight: 600, opacity: op }); });

      // 第 5 步：包含关系图
      if (a4 > 0){
        const e0 = sub(a4, 0.2, 0.45), e1 = sub(a4, 0.4, 0.65), e2 = sub(a4, 0.55, 0.8), e3 = sub(a4, 0.75, 1);
        if (e1 >= 1) ell(g, [220, 345], 150, 115, 1, { stroke: "none", fill: "mainS", fillOpacity: 0.55 });
        if (e2 >= 1) ell(g, [380, 345], 150, 115, 1, { stroke: "none", fill: "okS", fillOpacity: 0.55 });
        ell(g, [300, 300], 255, 205, ease(e0), { stroke: "ink", width: 2.4 });
        ell(g, [220, 345], 150, 115, ease(e1), { stroke: "main", width: 2.6 });
        ell(g, [380, 345], 150, 115, ease(e2), { stroke: "ok", width: 2.6 });
        const o0 = sub(e0, 0.5, 1), o1 = sub(e1, 0.5, 1), o2 = sub(e2, 0.5, 1);
        if (o0 > 0){ T(g, 300, 136, "平行四边形", { size: 21, anchor: "middle", weight: 600, opacity: o0 });
          icon(g, quad(P.a, P.b, P.ang), 300, 182, 96, 40, { stroke: "ink", width: 2.2, fill: "soft", opacity: o0 }); }
        if (o1 > 0){ T(g, 146, 322, "矩形", { size: 21, anchor: "middle", weight: 600, fill: "main", opacity: o1 });
          icon(g, quad(P.a, P.b, 90), 146, 378, 86, 56, { stroke: "main", width: 2.2, fill: "bg", opacity: o1 }); }
        if (o2 > 0){ T(g, 454, 322, "菱形", { size: 21, anchor: "middle", weight: 600, fill: "ok", opacity: o2 });
          icon(g, quad(P.a, P.a, P.ang), 454, 378, 86, 56, { stroke: "ok", width: 2.2, fill: "bg", opacity: o2 }); }
        if (e3 > 0){ T(g, 300, 322, "正方形", { size: 21, anchor: "middle", weight: 600, fill: "key", opacity: sub(e3, 0, 0.5) });
          icon(g, quad(1, 1, 90), 300, 382, 44, 44, { stroke: "key", width: 2.4, fill: "bg", opacity: sub(e3, 0.3, 0.8) }); }
      }
    }
  };
})());
