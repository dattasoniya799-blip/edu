/* 平面直角坐标系与点的坐标：描点（先横后纵）、象限与符号、到坐标轴的距离、三种对称点 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, seg, dot, arrow, tick, rightAngle, pulse, card, lerp } = JY;
  const BOX = [40, 62, 580, 578], R = 7.5;
  const QN = ["第一象限", "第二象限", "第三象限", "第四象限"];
  const LW = 20;                                   // 点的标注字号

  const quad = (x, y) => x > 0 && y > 0 ? 0 : x < 0 && y > 0 ? 1 : x < 0 && y < 0 ? 2 : x > 0 && y < 0 ? 3 : -1;
  const sgn = v => v > 0 ? "+" : "−";
  const coord = (x, y) => `(${num(x)}, ${num(y)})`;
  const ital = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");

  /* 估计点标注的宽度（单位：像素） */
  const labW = txt => { const t = txt.replace(/`|_\{|\}/g, ""); let w = 0; for (const ch of t) w += /[、]/.test(ch) ? 20 : /[−]/.test(ch) ? 12 : /[ ,]/.test(ch) ? 5 : /[()]/.test(ch) ? 7 : 11; return w; };

  function build(P){
    const x = P.x, y = P.y;
    const pl = JY.plane({ xmin: -R, xmax: R, ymin: -R, ymax: R, box: BOX });
    const pts = [
      { n: "`P`", c: [x, y], col: "main", st: 1 },
      { n: "`P`_{1}", c: [x, -y], col: "ok", st: 4 },
      { n: "`P`_{2}", c: [-x, y], col: "alt", st: 5 },
      { n: "`P`_{3}", c: [-x, -y], col: "key", st: 6 } ];
    pts.forEach((p, i) => { p.first = pts.findIndex(q => q.c[0] === p.c[0] && q.c[1] === p.c[1]); p.i = i; });
    const q = quad(x, y);
    /* 象限名字的位置：在“第一象限视角”（a=|x|, b=|y|）里找一块不压线、不压标注的空地，四个象限对称摆放 */
    const u = pl.u, a = Math.abs(x), b = Math.abs(y);
    const W = (labW("`P`_{2}、`P`_{3}" + coord(-6, -6)) + 6) / u;
    const obs = [];                               // 障碍矩形 [x0, y0, x1, y1]（单位长度）
    if (a === 0) obs.push([0.3, b - 0.4, 0.4 + W, b + 0.4]);
    else if (a >= 5) obs.push([a - W / 2 - 0.1, b + 0.15, a + W / 2 + 0.1, b + 1]);
    else obs.push([a + 0.15, b + 0.05, a + 0.3 + W, b + 0.9]);
    obs.push([a + 0.3, b / 2 - 0.4, a + 1, b / 2 + 0.4], [a / 2 - 0.4, b + 0.15, a / 2 + 0.4, b + 0.95]);
    const segs = [[[a, 0], [a, b]], [[0, b], [a, b]], [[0, 0], [a, b]]];
    const nameW = 74 / u, nameH = 0.62;
    const free = (cx, cy) => { const r = [cx - nameW / 2 - 0.15, cy - nameH / 2 - 0.15, cx + nameW / 2 + 0.15, cy + nameH / 2 + 0.15];
      if (r[0] < 0.7 || r[1] < 0.75 || r[2] > R - 0.25 || r[3] > R - 0.3) return false;
      if (obs.some(o => o[0] < r[2] && o[2] > r[0] && o[1] < r[3] && o[3] > r[1])) return false;
      for (const [p0, p1] of segs) for (let t = 0; t <= 1; t += 0.02){ const px = lerp(p0[0], p1[0], t), py = lerp(p0[1], p1[1], t);
        if (px > r[0] && px < r[2] && py > r[1] && py < r[3]) return false; }
      return Math.hypot(cx - a, cy - b) > 0.8; };
    const cands = [];
    for (let cx = 1.5; cx <= 6.5; cx += 0.25) for (let cy = 1; cy <= 7; cy += 0.25) cands.push([cx, cy]);
    cands.sort((p, r) => Math.hypot(p[0] - 3.6, p[1] - 3.6) - Math.hypot(r[0] - 3.6, r[1] - 3.6));
    const qpos = cands.find(c => free(c[0], c[1])) || null;
    return { x, y, pl, pts, q, qpos };
  }

  /* 点的标注：在点的外侧（背离两条坐标轴） */
  function labelPos(pl, x, y){
    const px = pl.sx(x), py = pl.sy(y), gx = x > 0 ? 1 : -1, gy = y < 0 ? -1 : 1;
    if (x === 0) return y === 0 ? [px + 10, py - 10, "start"] : [px + 13, py + 7, "start"];
    if (Math.abs(x) >= 5) return [px, gy > 0 ? py - 14 : py + 27, "middle"];
    return [px + gx * 9, gy > 0 ? py - 9 : py + 24, gx > 0 ? "start" : "end"];
  }

  return {
    id: "math-func-coord-plane", subject: "数学", module: "函数", title: "平面直角坐标系与点的坐标",
    desc: "给出点 P 的横、纵坐标（整数），分步建系、按“先横后纵”描点，讲所在象限与符号、到两条坐标轴的距离，以及关于 x 轴、y 轴、原点的对称点坐标。",
    kps: ["平面直角坐标系", "点的坐标（先横后纵）", "各象限内点的坐标符号", "点到坐标轴的距离", "关于坐标轴、原点对称的点的坐标"],
    params: [
      { key: "x", label: "点 P 的横坐标 x", min: -6, max: 6, step: 1 },
      { key: "y", label: "点 P 的纵坐标 y", min: -6, max: 6, step: 1 } ],
    presets: [
      { name: "第一象限的点", p: { x: 3, y: 2 } },
      { name: "第二象限的点", p: { x: -6, y: 5 } },
      { name: "第三象限的点", p: { x: -2, y: -5 } },
      { name: "第四象限的点", p: { x: 4, y: -1 } },
      { name: "点在 x 轴上", p: { x: 5, y: 0 } },
      { name: "点在 y 轴上", p: { x: 0, y: -3 } } ],
    stepNames: ["建系", "描点", "象限与符号", "到轴的距离", "关于x轴对称", "关于y轴对称", "关于原点对称"],
    caption(P, s){
      const { x, y, q } = build(P), X = num(x), Y = num(y), Pn = `<i>P</i>${coord(x, y)}`;
      switch (s){
        case 0: return `两条互相垂直、原点重合的数轴组成<b>平面直角坐标系</b>。水平的是 <i>x</i> 轴，竖直的是 <i>y</i> 轴，交点 <i>O</i> 是原点。`;
        case 1: {
          const h = x === 0 ? "横坐标是 0，不用横走" : `先沿 <i>x</i> 轴向${x > 0 ? "右" : "左"}走到 ${X}`;
          const v = y === 0 ? "纵坐标是 0，不用竖走" : `再竖直向${y > 0 ? "上" : "下"}走 ${num(Math.abs(y))} 个单位`;
          return `描点 ${Pn}，<b>先横后纵</b>：${h}，${v}。`; }
        case 2:
          if (x === 0 && y === 0) return `${Pn} 就是原点，它在两条坐标轴上，<b>不属于任何象限</b>。`;
          if (q < 0) return `${Pn} 的${y === 0 ? "纵" : "横"}坐标是 0，它在 <i>${y === 0 ? "x" : "y"}</i> 轴上，<b>不属于任何象限</b>。`;
          return `坐标轴把平面分成四个象限。${Pn} 在<b>${QN[q]}</b>，坐标符号是 (${sgn(x)}, ${sgn(y)})。`;
        case 3: return `${Pn} 到 <i>x</i> 轴的距离是 |<i>y</i>| = <b>${num(Math.abs(y))}</b>，到 <i>y</i> 轴的距离是 |<i>x</i>| = <b>${num(Math.abs(x))}</b>。到 <i>x</i> 轴的距离看纵坐标。`;
        case 4: return `关于 <i>x</i> 轴对称的点 <i>P</i><sub>1</sub>${coord(x, -y)}：<b>横坐标不变，纵坐标互为相反数</b>。${y === 0 ? "<i>P</i> 在 <i>x</i> 轴上，对称点就是它自己。" : ""}`;
        case 5: return `关于 <i>y</i> 轴对称的点 <i>P</i><sub>2</sub>${coord(-x, y)}：<b>纵坐标不变，横坐标互为相反数</b>。${x === 0 ? "<i>P</i> 在 <i>y</i> 轴上，对称点就是它自己。" : ""}`;
        default: return `关于原点对称的点 <i>P</i><sub>3</sub>${coord(-x, -y)}：<b>横、纵坐标都互为相反数</b>。${x === 0 && y === 0 ? "原点的对称点是它自己。" : ""}`;
      }
    },
    draw(g, P, s, k){
      const { x, y, pl, pts, q, qpos } = build(P), { sx, sy } = pl;
      const O = [sx(0), sy(0)], Pp = [sx(x), sy(y)], Fx = [sx(x), sy(0)], Fy = [sx(0), sy(y)];
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
      T(g, 24, 38, "平面直角坐标系", { size: 27, fill: "main", weight: 600, halo: false });

      // 第 3 步：P 所在象限铺浅色
      if (a2 > 0 && q >= 0){
        const xa = x > 0 ? O[0] : pl.X0, xb = x > 0 ? pl.X1 : O[0], ya = y > 0 ? pl.Y0 : O[1], yb = y > 0 ? O[1] : pl.Y1;
        S(g, "rect", { x: xa, y: ya, width: xb - xa, height: yb - ya, fill: "mainS", opacity: 0.75 * ease(a2) });
      }
      pl.grid(g, { opacity: a0 });
      // 被对称连线穿过的刻度数字让位
      const busyX = s >= 4 && y !== 0 ? [[sx(x) - 6, sx(x) + 6]] : [], busyY = s >= 5 && x !== 0 ? [sy(y)] : [];
      pl.axes(g, { opacity: a0, progress: a0, busyX, busyY });

      // 象限名字
      if (a2 > 0 && qpos){
        [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([gx, gy], i) => {
          const me = i === q;
          T(g, sx(gx * qpos[0]), sy(gy * qpos[1]) + 6, QN[i], { size: 18, anchor: "middle", fill: me ? "main" : "aux", weight: me ? 600 : 400, opacity: sub(a2, i * 0.15, i * 0.15 + 0.4) });
        });
      }

      // 第 2 步：先横后纵（箭头走一遍，下一步淡出）
      if (a1 > 0 && a2 < 1){
        const op = 1 - a2, t1 = ease(sub(a1, 0, 0.4)), t2 = ease(sub(a1, 0.4, 0.75));
        if (x !== 0 && t1 > 0) arrow(g, O[0], O[1], lerp(O[0], Fx[0], t1), O[1], "key", 3.4, { opacity: op });
        if (y !== 0 && t2 > 0) arrow(g, Fx[0], Fx[1], Fx[0], lerp(Fx[1], Pp[1], t2), "key", 3.4, { opacity: op });
      }

      // 第 4 步：到两轴的距离
      if (a3 > 0){
        const gx = x < 0 ? -1 : 1, gy = y < 0 ? -1 : 1, t1 = ease(sub(a3, 0, 0.45)), t2 = ease(sub(a3, 0.45, 0.9));
        if (y !== 0){ seg(g, Pp, Fx, { color: "key", width: 3.2, progress: t1 });
          if (x !== 0) rightAngle(g, Pp, Fx, O, { color: "key", opacity: t1 });
          T(g, Pp[0] + gx * 14, sy(y / 2) + 6, num(Math.abs(y)), { size: 18, anchor: gx > 0 ? "start" : "end", fill: "key", weight: 600, opacity: sub(a3, 0.3, 0.5) }); }
        if (x !== 0){ seg(g, Pp, Fy, { color: "key", width: 3.2, progress: t2 });
          if (y !== 0) rightAngle(g, Pp, Fy, O, { color: "key", opacity: t2 });
          T(g, sx(x / 2), gy > 0 ? Pp[1] - 10 : Pp[1] + 24, num(Math.abs(x)), { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.75, 0.95) }); }
      }

      // 第 5~7 步：对称点的连线（辅助线：灰色虚线 + 等长标记）
      const link = (A, M, B, n, t, onAxis) => {
        if (Math.hypot(A[0] - B[0], A[1] - B[1]) < 1) return;
        if (!onAxis) seg(g, A, B, { color: "aux", width: 2.2, dash: true, progress: ease(sub(t, 0, 0.55)) });
        if (t > 0.5){ const o = sub(t, 0.5, 0.8); tick(g, A, M, n, { color: "aux", opacity: o }); tick(g, M, B, n, { color: "aux", opacity: o }); }
      };
      // 连线落在坐标轴上时不再画虚线；P₃ 与已画出的点重合时，连线已经有了，不再重复
      if (a4 > 0) link(Pp, Fx, pl.P([x, -y]), 1, a4, x === 0);
      if (a5 > 0) link(Pp, Fy, pl.P([-x, y]), 2, a5, y === 0);
      if (a6 > 0 && x !== 0 && y !== 0) link(Pp, O, pl.P([-x, -y]), 3, a6, false);

      // 点与标注（重合的点只画一次，名字并在一起）
      const av = [0, a1, 0, 0, a4, a5, a6];
      pts.forEach(p => {
        const ap = av[p.st]; if (ap <= 0 || p.first !== p.i) return;
        const same = pts.filter(r => r.first === p.i && av[r.st] > 0);
        const xy = pl.P(p.c), appear = p.st === 1 ? sub(ap, 0.72, 1) : sub(ap, 0.45, 0.8);
        if (appear <= 0) return;
        dot(g, xy, { r: 6 * easeOut(appear), color: p.col });
        same.slice(1).forEach(r => { if (r.st === s) pulse(g, xy, sub(av[r.st], 0.4, 1), r.col, 8); });
        if (p.st === s) pulse(g, xy, sub(ap, 0.75, 1), p.col, 8);
        const [lx, ly, an] = labelPos(pl, p.c[0], p.c[1]);
        T(g, lx, ly, same.map(r => r.n).join("、") + coord(p.c[0], p.c[1]), { size: LW, anchor: an, fill: p.col, weight: 600, opacity: appear });
      });

      // 右侧小结
      if (a1 > 0){
        const cg = card(g, 604, 78, 332, 432, { opacity: Math.min(1, a1 * 2) }), L = 626;
        const line = (yy, txt, o, fill = "ink", size = 19, w = 400) => T(cg, L, yy, txt, { size, fill, weight: w, opacity: o, halo: false });
        line(122, "`P`" + coord(x, y), sub(a1, 0.7, 1), "main", 26, 600);
        if (a2 > 0) line(166, q >= 0 ? `在${QN[q]}，符号 (${sgn(x)}, ${sgn(y)})` : x === 0 && y === 0 ? "是原点，不属于任何象限" : `在 \`${y === 0 ? "x" : "y"}\` 轴上，不属于任何象限`, sub(a2, 0.3, 0.8), q >= 0 ? "main" : "ink");
        if (a3 > 0){ line(210, `到 \`x\` 轴的距离：|\`y\`| = ${num(Math.abs(y))}`, sub(a3, 0.2, 0.5), "key");
          line(242, `到 \`y\` 轴的距离：|\`x\`| = ${num(Math.abs(x))}`, sub(a3, 0.65, 0.95), "key"); }
        const sym = (y0, a, name, c, what, rule, col) => { if (a <= 0) return;
          line(y0, `${name}${coord(c[0], c[1])}`, sub(a, 0.45, 0.8), col, 21, 600);
          T(cg, 910, y0, what, { size: 17, anchor: "end", fill: col, opacity: sub(a, 0.45, 0.8), halo: false });
          line(y0 + 30, rule, sub(a, 0.6, 1), "ink", 17); };
        sym(298, a4, "`P`_{1}", [x, -y], "关于 `x` 轴对称", "横坐标不变，纵坐标互为相反数", "ok");
        sym(374, a5, "`P`_{2}", [-x, y], "关于 `y` 轴对称", "纵坐标不变，横坐标互为相反数", "alt");
        sym(450, a6, "`P`_{3}", [-x, -y], "关于原点对称", "横、纵坐标都互为相反数", "key");
      }
    }
  };
})());
