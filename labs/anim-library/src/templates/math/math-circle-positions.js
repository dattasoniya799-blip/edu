/* 与圆有关的位置关系：点与圆、直线与圆、圆与圆，按 d 与 r 的大小关系判断 */
JY.register((() => {
  const { S, T, arrow, vis, sub, ease, num, geo, seg, dot, circle, rightAngle, labelPt, pulse } = JY;
  const AX = { y: 548, x0: 140, x1: 860 }, ROW1 = 440, ROW2 = 484;
  const EPS = 1e-9;

  function info(P){
    const mode = P.obj, R = P.r, r = P.r2 == null ? 2 : P.r2;
    let crit, zones, cn, cv;
    if (mode === "point"){ crit = [R]; zones = ["点在圆内", "点在圆外"]; cn = ["点在圆上"]; cv = ["`r` = " + num(R)]; }
    else if (mode === "line"){ crit = [R]; zones = ["相交", "相离"]; cn = ["相切"]; cv = ["`r` = " + num(R)]; }
    else if (Math.abs(R - r) < EPS){ crit = [R + r]; zones = ["相交", "外离"]; cn = ["外切"]; cv = ["`R` + `r` = " + num(R + r)]; }
    else { crit = [Math.abs(R - r), R + r]; zones = ["内含", "相交", "外离"]; cn = ["内切", "外切"];
      cv = [(R > r ? "`R` − `r`" : "`r` − `R`") + " = " + num(Math.abs(R - r)), "`R` + `r` = " + num(R + r)]; }
    const dSpan = Math.max(P.d * 1.2, crit[crit.length - 1] * (mode === "circle" ? 1.3 : 1.5));
    const xmin = mode === "circle" ? Math.min(-R, -r) : -R, xmax = mode === "circle" ? Math.max(R, dSpan + r) : Math.max(R, dSpan);
    const ymax = mode === "circle" ? Math.max(R, r) : R;
    const u = Math.min(780 / (xmax - xmin), 290 / (2 * ymax));
    const O = [480 - (xmin + xmax) / 2 * u, 235];
    const xs = crit.length === 1 ? [480] : [360, 600];
    return { mode, R, r, crit, zones, cn, cv, dSpan, u, O, xs, same: mode === "circle" && Math.abs(R - r) < EPS };
  }
  /* d 处在第几种关系：0,1,2… 依次是 区间0、临界0、区间1、临界1、区间2 */
  function rel(b, d){ for (let i = 0; i < b.crit.length; i++){ if (Math.abs(d - b.crit[i]) < 1e-6) return 2 * i + 1; if (d < b.crit[i]) return 2 * i; } return 2 * b.crit.length; }
  const relName = (b, i) => i % 2 ? b.cn[(i - 1) / 2] : b.zones[i / 2];
  /* 数轴上 d 的位置：临界值放在固定位置（示意），区间内按比例 */
  function axX(b, d){
    const pts = [[0, AX.x0], ...b.crit.map((c, i) => [c, b.xs[i]]), [b.dSpan, AX.x1]];
    for (let i = 1; i < pts.length; i++) if (d <= pts[i][0] + EPS) return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * (d - pts[i - 1][0]) / ((pts[i][0] - pts[i - 1][0]) || 1);
    return AX.x1;
  }
  function compare(b, d){
    const dd = "`d` = " + num(d, 2);
    if (b.mode !== "circle"){ const i = rel(b, d); return `${dd}，\`r\` = ${num(b.R)}，所以 \`d\` ${i === 0 ? "<" : i === 1 ? "=" : ">"} \`r\``; }
    const i = rel(b, d), sum = "`R` + `r`", dif = b.R > b.r ? "`R` − `r`" : "`r` − `R`";
    const head = `${dd}，${sum} = ${num(b.R + b.r)}` + (b.same ? "" : `，${dif} = ${num(Math.abs(b.R - b.r))}`);
    let tail;
    if (b.same) tail = i === 0 ? `0 < \`d\` < ${sum}` : i === 1 ? `\`d\` = ${sum}` : `\`d\` > ${sum}`;
    else tail = [`\`d\` < ${dif}`, `\`d\` = ${dif}`, `${dif} < \`d\` < ${sum}`, `\`d\` = ${sum}`, `\`d\` > ${sum}`][i];
    return `${head}，所以 ${tail}`;
  }
  function conclude(b, d){
    const i = rel(b, d), n = b.mode === "point" ? null : b.mode === "line" ? [2, 1, 0][i] : (b.same ? [2, 1, 0] : [0, 1, 2, 1, 0])[i];
    const cnt = n === 2 ? "有 2 个公共点" : n === 1 ? "有 1 个公共点" : "没有公共点";
    if (b.mode === "point") return `点 \`P\` 在⊙\`O\` ${["内", "上", "外"][i]}`;
    if (b.mode === "line") return `直线 \`l\` 与⊙\`O\` ${relName(b, i)}，${cnt}`;
    return `⊙\`O\`_{1} 与⊙\`O\`_{2} ${relName(b, i)}${i === 0 && d < EPS && !b.same ? "（同心圆）" : ""}，${cnt}`;
  }
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");

  return {
    id: "math-circle-positions", subject: "数学", module: "圆", title: "与圆有关的位置关系",
    desc: "给出研究对象（点 / 直线 / 另一个圆）、半径和距离 d，画出图形，比较 d 与 r（或 R + r、R − r）得出位置关系和公共点个数，最后让 d 连续变化，在数轴上看关系如何改变。",
    kps: ["点与圆的位置关系", "直线与圆的位置关系", "圆与圆的位置关系", "用 d 与 r 的数量关系判断位置关系", "公共点的个数"],
    params: [
      { key: "obj", label: "研究对象", values: ["point", "line", "circle"], names: ["点", "直线", "另一个圆"] },
      { key: "r", label: "⊙O 的半径（两圆时是 ⊙O₁ 的半径 R）", min: 1, max: 5, step: 0.5 },
      { key: "d", label: "距离 d（点到圆心 / 圆心到直线 / 圆心距）", min: 0, max: 8, step: 0.5 },
      { key: "r2", label: "⊙O₂ 的半径 r（只在两圆时用）", min: 0.5, max: 5, step: 0.5, optional: true } ],
    presets: [
      { name: "直线与圆相交", p: { obj: "line", r: 3, d: 2 } },
      { name: "直线与圆相切", p: { obj: "line", r: 3, d: 3 } },
      { name: "点在圆外", p: { obj: "point", r: 3, d: 4.5 } },
      { name: "两圆外切", p: { obj: "circle", r: 3, d: 5, r2: 2 } },
      { name: "两圆内含", p: { obj: "circle", r: 4, d: 1, r2: 2 } },
      { name: "填错的例子（两圆重合）", p: { obj: "circle", r: 3, d: 0, r2: 3 }, bad: true } ],
    validate(P){
      if (P.obj === "circle" && P.d === 0 && Math.abs(P.r - (P.r2 == null ? 2 : P.r2)) < EPS) return `两个圆半径都是 ${num(P.r)}、圆心距 d = 0，两圆重合，谈不上位置关系。请把 d 调大一些，或让两个半径不相等。`;
      return null;
    },
    stepNames: ["画圆", "研究对象", "量出 d", "比较大小", "得出结论", "d 连续变化"],
    caption(P, s){
      const b = info(P), d = num(P.d), R = num(b.R), r = num(b.r), m = b.mode;
      switch (s){
        case 0: return m === "circle" ? `先画⊙<i>O</i><sub>1</sub>，半径 <i>R</i> = ${R}。` : `先画⊙<i>O</i>，半径 <i>r</i> = ${R}。`;
        case 1: return m === "point" ? `平面上有一点 <i>P</i>，它和⊙<i>O</i> 有怎样的位置关系？` : m === "line" ? `平面上有一条直线 <i>l</i>，它和⊙<i>O</i> 有几个公共点？`
          : `再画⊙<i>O</i><sub>2</sub>，半径 <i>r</i> = ${r}。两个圆有怎样的位置关系？`;
        case 2: return m === "point" ? `量出点 <i>P</i> 到圆心的距离 <i>d</i> = <i>OP</i> = ${d}。` : m === "line" ? `作 <i>OH</i> ⊥ <i>l</i>，垂足为 <i>H</i>，圆心到直线的距离 <i>d</i> = <i>OH</i> = ${d}。`
          : `连接两个圆心，圆心距 <i>d</i> = <i>O</i><sub>1</sub><i>O</i><sub>2</sub> = ${d}。`;
        case 3: return (m === "circle" ? "比较 <i>d</i> 与 <i>R</i> + <i>r</i>、<i>R</i> − <i>r</i>：" : "比较 <i>d</i> 与 <i>r</i>：") + html(compare(b, P.d)) + "。";
        case 4: { const i = rel(b, P.d); return `<b>${html(conclude(b, P.d))}</b>。` + (m === "point" ? `（<i>d</i> ${["&lt;", "=", "&gt;"][i]} <i>r</i> ⇔ 点在圆${["内", "上", "外"][i]}）` : ""); }
        default: return m === "point" ? `让 <i>d</i> 从 0 逐渐变大：点 <i>P</i> 从圆内走到圆上，再到圆外。` : m === "line" ? `让 <i>d</i> 从 0 逐渐变大：直线与圆由<b>相交</b>变成<b>相切</b>，再变成<b>相离</b>。`
          : `让 <i>d</i> 从 0 逐渐变大：两圆依次${b.same ? "" : "<b>内含</b>、<b>内切</b>、"}<b>相交</b>、<b>外切</b>、<b>外离</b>。`;
      }
    },
    draw(g, P, s, k){
      const b = info(P), { O, u, mode } = b, Rp = b.R * u, rp = b.r * u;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, ["点与圆的位置关系", "直线与圆的位置关系", "圆与圆的位置关系"][["point", "line", "circle"].indexOf(mode)], { size: 27, fill: "main", weight: 600, halo: false });

      // 第 6 步时 d 先从 0 增大到最大，再回到给定的 d
      let d = P.d;
      if (s === 5 && k < 1){
        const t = ease(sub(k, 0.15, 0.9)), d0 = b.same ? b.dSpan * 0.05 : 0, L = (b.dSpan - d0) + (b.dSpan - P.d), w = d0 + t * L;
        d = w <= b.dSpan ? w : b.dSpan - (w - b.dSpan);
      }
      const X = [O[0] + d * u, O[1]], dp = d * u, i = rel(b, d);

      // 第 1 步：⊙O（或 ⊙O1）和它的半径
      const big = mode === "circle" ? "`O`_{1}" : "`O`";
      if (a4 > 0 && mode === "point" && i === 0) circle(g, O, Rp, { stroke: "none", fill: "okS", opacity: sub(a4, 0, 0.6) });
      circle(g, O, Rp, { progress: ease(sub(a0, 0, 0.6)), start: -90, stroke: a4 > 0 && mode === "point" && i === 1 ? "ok" : "ink", width: a4 > 0 && mode === "point" && i === 1 ? 4 : 2.6 });
      const ru = [-Math.SQRT1_2, -Math.SQRT1_2];
      seg(g, O, geo.add(O, geo.mul(ru, Rp)), { color: "main", width: 2.4, progress: ease(sub(a0, 0.5, 0.85)) });
      labelPt(g, geo.add(O, geo.mul(ru, Rp)), (mode === "circle" ? "`R`" : "`r`") + " = " + num(b.R), { dir: ru, dist: 30, fill: "main", opacity: sub(a0, 0.7, 1) });
      labelPt(g, O, big, { dir: [-1, 1], dist: 18, opacity: sub(a0, 0.2, 0.5) });

      // 第 2 步：研究对象
      if (a1 > 0){
        if (mode === "point"){
          dot(g, X, { r: 5.5, color: "key", opacity: sub(a1, 0, 0.5) });
          labelPt(g, X, "`P`", { dir: [1, 1], dist: 18, opacity: sub(a1, 0.3, 0.7) });
          if (s === 1) pulse(g, X, sub(a1, 0, 0.7), "key", 8);
        } else if (mode === "line"){
          const H = Math.min(165, Math.max(Rp + 45, 120)), top = [X[0], O[1] - H], bot = [X[0], O[1] + H];
          seg(g, top, bot, { color: "key", width: 3, progress: ease(sub(a1, 0, 0.7)) });
          T(g, X[0] + 10, top[1] + 18, "`l`", { size: 21, fill: "key", opacity: sub(a1, 0.5, 0.9) });
        } else {
          circle(g, X, rp, { progress: ease(sub(a1, 0, 0.6)), start: -90, stroke: "key" });
          const ru2 = [Math.SQRT1_2, -Math.SQRT1_2];
          seg(g, X, geo.add(X, geo.mul(ru2, rp)), { color: "key", width: 2.4, progress: ease(sub(a1, 0.5, 0.85)) });
          labelPt(g, geo.add(X, geo.mul(ru2, rp)), "`r` = " + num(b.r), { dir: ru2, dist: 30, fill: "key", opacity: sub(a1, 0.7, 1) });
          dot(g, X, { r: 4, color: "key", opacity: sub(a1, 0.2, 0.5) });
          labelPt(g, X, "`O`_{2}", { dir: [1, 1], dist: 19, fill: "key", opacity: sub(a1, 0.2, 0.5) });
        }
      }

      // 第 3 步：量出 d
      if (a2 > 0){
        seg(g, O, X, { color: "alt", width: 3.4, progress: ease(sub(a2, 0, 0.6)) });
        if (dp >= 26) T(g, O[0] + dp / 2, O[1] - 12, dp >= 84 ? "`d` = " + num(d, 2) : "`d`", { size: 21, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a2, 0.5, 0.9) });
        if (mode === "line" && dp >= 26){
          rightAngle(g, O, X, [X[0], X[1] - 10], { opacity: sub(a2, 0.5, 0.9) });
          labelPt(g, X, "`H`", { dir: [1, 1], dist: 18, opacity: sub(a2, 0.5, 0.9) });
        }
      }

      // 第 4 步：比较
      if (a3 > 0) T(g, 480, ROW1, compare(b, d), { size: 23, anchor: "middle", fill: "alt", opacity: s === 3 ? sub(a3, 0.2, 0.8) : 1 });

      // 第 5 步：结论与公共点
      if (a4 > 0){
        T(g, 480, ROW2, conclude(b, d), { size: 26, anchor: "middle", fill: "ok", weight: 600, opacity: s === 4 ? sub(a4, 0.3, 0.8) : 1 });
        let pts = [];
        if (mode === "line") pts = geo.lineCircle([X[0], X[1] - 10], [X[0], X[1] + 10], O, Rp);
        else if (mode === "circle") pts = geo.circleCircle(O, Rp, X, rp);
        if (mode === "line" && Math.abs(d - b.R) < 1e-6) pts = [X];
        if (mode === "circle" && (i === 1 || i === 3) && !b.same || mode === "circle" && b.same && i === 1){
          const dir = d < EPS ? [1, 0] : geo.unit(geo.sub(X, O)), sgn = (b.r > b.R && i === 1) ? -1 : 1;
          pts = [geo.add(O, geo.mul(dir, Rp * sgn))];
        }
        pts.forEach(p => { dot(g, p, { r: 6.5, color: "ok", opacity: sub(a4, 0, 0.5) }); if (s === 4) pulse(g, p, sub(a4, 0, 0.8), "ok", 8); });
        if (mode === "point" && s === 4) pulse(g, X, sub(a4, 0, 0.8), "ok", 8);
      }

      // 第 6 步：d 的数轴
      if (a5 > 0){
        const op = sub(a5, 0, 0.15), gg = S(g, "g", { opacity: op });
        arrow(gg, AX.x0 - 10, AX.y, AX.x1 + 14, AX.y, "ink", 2.4);
        T(gg, AX.x1 + 20, AX.y + 7, "`d`", { size: 21 });
        const ticks = [[AX.x0, "0"], ...b.xs.map((x, j) => [x, b.cv[j]])];
        ticks.forEach(([x, lab]) => { S(gg, "line", { x1: x, y1: AX.y - 6, x2: x, y2: AX.y + 6, stroke: "ink", "stroke-width": 2 });
          T(gg, x, AX.y + 27, lab, { size: 17, anchor: "middle", fill: "aux" }); });
        const ends = [AX.x0, ...b.xs, AX.x1];
        b.zones.forEach((z, j) => { const cur = i === 2 * j;
          T(gg, (ends[j] + ends[j + 1]) / 2, AX.y - 16, z, { size: 18, anchor: "middle", fill: cur ? "key" : "aux", weight: cur ? 600 : 400 }); });
        b.cn.forEach((z, j) => { const cur = i === 2 * j + 1;
          T(gg, b.xs[j], AX.y - 16, z, { size: 18, anchor: "middle", fill: cur ? "key" : "aux", weight: cur ? 600 : 400 }); });
        dot(g, [axX(b, d), AX.y], { r: 7, color: "key", opacity: op });
      }

      dot(g, O, { r: 4, opacity: sub(a0, 0.2, 0.5) });
      if (a1 > 0 && mode === "point") dot(g, X, { r: 5.5, color: "key", opacity: sub(a1, 0, 0.5) });
    }
  };
})());
