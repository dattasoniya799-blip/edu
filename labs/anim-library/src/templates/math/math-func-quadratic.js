JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, num, sci } = JY;
  const X0 = 70, X1 = 910, Y0 = 64, Y1 = 572;
  const derive = P => { const { a, b, c } = P; const h = -b / (2 * a), k = c - b * b / (4 * a), D = b * b - 4 * a * c;
    const roots = D > 1e-9 ? [(-b - Math.sqrt(D)) / (2 * a), (-b + Math.sqrt(D)) / (2 * a)].sort((u, v) => u - v) : Math.abs(D) <= 1e-9 ? [h] : [];
    return { h, k, D, roots }; };
  const f = (P, x) => P.a * x * x + P.b * x + P.c;
  function fit(P){
    const { h, k, roots } = derive(P);
    const w = clamp(Math.sqrt(6.5 / Math.abs(P.a)) + 0.6, 1.8, 3.3);
    const xs = [0, h - w, h + w, ...roots], ys = [0, k, P.c, k + Math.sign(P.a) * Math.min(6.5 * Math.abs(P.a), 8)];
    let xmin = Math.min(...xs) - 0.7, xmax = Math.max(...xs) + 0.7, ymin = Math.min(...ys) - 1, ymax = Math.max(...ys) + 1;
    const u = clamp(Math.min((X1 - X0) / (xmax - xmin), (Y1 - Y0) / (ymax - ymin)), 12, 56);
    return { u, cx: (xmin + xmax) / 2, cy: (ymin + ymax) / 2 };
  }
  function expr(P){
    const { a, b, c } = P; const co = (v, first) => { const m = Math.abs(v); const sign = v < 0 ? (first ? "−" : " − ") : (first ? "" : " + "); return sign + (m === 1 ? "" : num(m)); };
    let s = "`y` = " + co(a, true) + "`x`^{2}";
    if (b !== 0) s += co(b, false) + "`x`";
    if (c !== 0) s += (c < 0 ? " − " : " + ") + num(Math.abs(c));
    return s;
  }
  const exprHtml = P => expr(P).replace(/`([^`]*)`/g, "<i>$1</i>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>");
  const pt = (x, y) => `(${num(x)}, ${num(y)})`;
  return {
    id: "math-func-quadratic", subject: "数学", module: "函数", title: "二次函数的图象",
    desc: "给出 y = ax² + bx + c 的系数，分步画出抛物线并标出对称轴、顶点、与坐标轴的交点。讲图象性质或题目需要一张标准抛物线图时用。",
    kps: ["二次函数的图象与性质", "二次函数与一元二次方程的关系", "图象与系数 a、b、c 的关系"],
    params: [
      { key: "a", label: "a", min: -2, max: 2, step: 0.5 },
      { key: "b", label: "b", min: -6, max: 6, step: 1 },
      { key: "c", label: "c", min: -6, max: 6, step: 1 } ],
    presets: [
      { name: "y = x² − 2x − 3", p: { a: 1, b: -2, c: -3 } },
      { name: "开口向下", p: { a: -1, b: 4, c: 0 } },
      { name: "与 x 轴只有一个交点", p: { a: 1, b: -2, c: 1 } },
      { name: "与 x 轴没有交点", p: { a: 0.5, b: 2, c: 4 } },
      { name: "填错的例子（a = 0）", p: { a: 0, b: 2, c: 1 }, bad: true } ],
    validate(P){ return P.a === 0 ? "a 不能等于 0，否则不是二次函数。" : null; },
    stepNames: ["建系", "描点", "连线", "对称轴", "顶点", "与 x 轴交点", "与 y 轴交点"],
    fit,
    needsRefit(P, view){ const { h, k, roots } = derive(P); const sx = x => (X0 + X1) / 2 + (x - view.cx) * view.u, sy = y => (Y0 + Y1) / 2 - (y - view.cy) * view.u;
      const pts = [[h, k], [0, P.c], ...roots.map(r => [r, 0])];
      return pts.some(([x, y]) => sx(x) < X0 + 30 || sx(x) > X1 - 30 || sy(y) < Y0 + 30 || sy(y) > Y1 - 30); },
    caption(P, s){
      const { h, k, D, roots } = derive(P), e = exprHtml(P), up = P.a > 0;
      switch (s){
        case 0: return `先建立平面直角坐标系。要画的是 ${e} 的图象。`;
        case 1: return `列表、描点：在 <i>x</i> = ${num(h)} 两侧各取几个 <i>x</i> 的值，算出对应的 <i>y</i>，把这些点描出来。`;
        case 2: return `用平滑的曲线把这些点顺次连起来，得到一条<b>抛物线</b>。<i>a</i> = ${num(P.a)} ${up ? "&gt; 0，开口向上" : "&lt; 0，开口向下"}。`;
        case 3: return `抛物线是轴对称图形。对称轴是直线 <i>x</i> = −<i>b</i>/(2<i>a</i>) = <b>${num(h)}</b>，两侧到对称轴距离相等的点一样高。`;
        case 4: return `对称轴与抛物线的交点是<b>顶点 ${pt(h, k)}</b>。开口向${up ? "上，顶点是最低点" : "下，顶点是最高点"}，<i>y</i> 的最${up ? "小" : "大"}值是 ${num(k)}。`;
        case 5: return D > 1e-9 ? `令 <i>y</i> = 0，Δ = <i>b</i>² − 4<i>ac</i> = ${num(D)} &gt; 0，抛物线与 <i>x</i> 轴有<b>两个交点</b>：${pt(roots[0], 0)} 和 ${pt(roots[1], 0)}。`
          : Math.abs(D) <= 1e-9 ? `令 <i>y</i> = 0，Δ = <i>b</i>² − 4<i>ac</i> = 0，抛物线与 <i>x</i> 轴<b>只有一个交点</b>，就是顶点 ${pt(h, 0)}。`
          : `令 <i>y</i> = 0，Δ = <i>b</i>² − 4<i>ac</i> = ${num(D)} &lt; 0，抛物线与 <i>x</i> 轴<b>没有交点</b>，整条曲线都在 <i>x</i> 轴${up ? "上" : "下"}方。`;
        default: return `令 <i>x</i> = 0，得 <i>y</i> = <i>c</i> = ${num(P.c)}，抛物线与 <i>y</i> 轴交于 <b>${pt(0, P.c)}</b>。${P.c === 0 ? "图象经过原点。" : ""}`;
      }
    },
    draw(g, P, s, k, view){
      const { u, cx, cy } = view, { h, k: vk, D, roots } = derive(P), up = P.a > 0;
      const pl = JY.plane({ xmin: cx - (X1 - X0) / 2 / u, xmax: cx + (X1 - X0) / 2 / u, ymin: cy - (Y1 - Y0) / 2 / u, ymax: cy + (Y1 - Y0) / 2 / u, box: [X0, Y0, X1, Y1] });
      const { sx, sy, xl, xr } = pl;
      const a0 = vis(s, k, 0);
      pl.grid(g, { opacity: a0 });
      // 哪些刻度数字要让位给标注
      const busyX = [], busyY = [];
      if (s >= 5 && D > 1e-9) roots.forEach((r, i) => busyX.push(up ? (i ? [sx(r) - 8, sx(r) + 84] : [sx(r) - 84, sx(r) + 8]) : [sx(r) - 10, sx(r) + 10]));
      if (s >= 4 && up && sy(vk) + 30 > sy(0) && sy(vk) < sy(0) + 6) busyX.push([sx(h) - 70, sx(h) + 70]);
      if (s >= 6) busyY.push(sy(P.c));
      pl.axes(g, { opacity: a0, progress: a0, busyX, busyY });
      T(g, 24, 38, expr(P), { size: 27, fill: "main", weight: 600, halo: false });
      // 描点
      const a1 = vis(s, k, 1);
      if (a1 > 0){
        const pg = S(g, "g", { opacity: s >= 2 ? lerp(1, 0.5, vis(s, k, 2)) : 1 });
        for (let i = -3; i <= 3; i++){ const x = h + i, y = f(P, x); if (sy(y) < Y0 + 4 || sy(y) > Y1 - 4 || sx(x) < X0 || sx(x) > X1) continue;
          const t = clamp((a1 * 8 - (i + 3)) / 1.2, 0, 1); if (t <= 0) continue;
          S(pg, "circle", { cx: sx(x), cy: sy(y), r: 5.5 * (0.4 + 0.6 * easeOut(t)), fill: "main", opacity: t }); }
      }
      // 抛物线
      const a2 = vis(s, k, 2);
      if (a2 > 0){
        pl.plot(g, x => f(P, x), { progress: a2 });
      }
      // 对称轴
      const a3 = vis(s, k, 3);
      if (a3 > 0){
        const p1 = clamp(a3 / 0.55, 0, 1), p2 = clamp((a3 - 0.5) / 0.5, 0, 1);
        S(g, "line", { x1: sx(h), y1: Y0, x2: sx(h), y2: lerp(Y0, Y1, ease(p1)), stroke: "aux", "stroke-width": 2.2, "stroke-dasharray": "9 7" });
        const onY = Math.abs(sx(h) - sx(0)) < 6;
        T(g, sx(h) + 10, up ? Y0 + 24 : Y1 - 12, "`x` = " + num(h) + (onY ? "（`y` 轴）" : ""), { size: 19, fill: "aux", opacity: p1 });
        const dd = [2, 1.5, 2.5, 1].find(q => { const yq = sy(f(P, h + q)); return yq > Y0 + 40 && yq < Y1 - 30 && Math.abs(yq - sy(0)) > 26; });
        const py = dd ? sy(f(P, h + dd)) : 0;
        if (p2 > 0 && dd && s === 3){
          const gs = S(g, "g", { opacity: p2 });
          S(gs, "line", { x1: sx(h - dd), y1: py, x2: sx(h + dd), y2: py, stroke: "aux", "stroke-width": 2, "stroke-dasharray": "5 5" });
          [h - dd, h + dd].forEach(x => S(gs, "circle", { cx: sx(x), cy: py, r: 6, fill: "bg", stroke: "main", "stroke-width": 3 }));
          [h - dd / 2, h + dd / 2].forEach(x => { S(gs, "line", { x1: sx(x) - 4, y1: py - 7, x2: sx(x) + 4, y2: py + 7, stroke: "aux", "stroke-width": 2 }); });
        }
      }
      // 顶点
      const a4 = vis(s, k, 4);
      if (a4 > 0){
        const px = sx(h), py = sy(vk);
        if (s === 4) S(g, "circle", { cx: px, cy: py, r: 8 + 16 * a4, fill: "none", stroke: "key", "stroke-width": 2, opacity: 1 - a4 });
        S(g, "circle", { cx: px, cy: py, r: 7.5 * easeOut(a4), fill: "key" });
        T(g, px, up ? py + 30 : py - 16, "顶点 " + pt(h, vk), { size: 19, fill: "key", anchor: "middle", weight: 600, opacity: a4 });
      }
      // 与 x 轴交点
      const a5 = vis(s, k, 5);
      if (a5 > 0 && D > 1e-9){
        roots.forEach((r, i) => { const px = sx(r), py = sy(0);
          S(g, "circle", { cx: px, cy: py, r: 7 * easeOut(a5), fill: "bg", stroke: "ok", "stroke-width": 3.4 });
          if (up) T(g, px + (i ? 10 : -10), py + 25, pt(r, 0), { size: 18, fill: "ok", anchor: i ? "start" : "end", weight: 600, opacity: a5 });
          else T(g, px + (i ? 12 : -12), py - 14, pt(r, 0), { size: 18, fill: "ok", anchor: i ? "start" : "end", weight: 600, opacity: a5 }); });
      }
      // 与 y 轴交点
      const a6 = vis(s, k, 6);
      if (a6 > 0 && Math.abs(h) > 1e-9){
        const px = sx(0), py = sy(P.c);
        S(g, "circle", { cx: px, cy: py, r: 7 * easeOut(a6), fill: "bg", stroke: "ok", "stroke-width": 3.4 });
        if (P.c !== 0) T(g, px + 13, P.b < 0 ? py - 11 : py + 25, pt(0, P.c), { size: 18, fill: "ok", weight: 600, opacity: a6 });
      }
    }
  };
})());
