/* 切线的判定与性质：半径 r、切点 A 的方位 → 过 A 作 l ⊥ OA，说明 l 是切线；再讲性质定理和两种辅助线 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, poly, dot, circle, arc, rightAngle, labelPt, pulse, card } = JY;
  const O = [290, 310], RP = 140, L = 1.15 * RP, PX = 580;

  function build(P){
    const a = -geo.rad(P.ang), u = [Math.cos(a), Math.sin(a)], t = [-u[1], u[0]];      // 方位角按数学习惯：逆时针为正，屏幕上 y 向下
    const W = (x, y, c = O, s = 1) => [c[0] + (u[0] * x + t[0] * y) * s, c[1] + (u[1] * x + t[1] * y) * s];
    return { u, t, W, A: W(RP, 0), Pp: W(RP, 0.75 * RP), l1: W(RP, -L), l2: W(RP, L), ap: 0.75 * P.r, op: 1.25 * P.r };
  }
  /* 横排文字到一条线段的距离：按文字宽高估一个够用的偏移 */
  const off = (n, w, h = 20) => 10 + Math.abs(n[0]) * w / 2 + Math.abs(n[1]) * h / 2;
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>");

  /* 第 6 步的小图：一个圆和它的切线。kind=1 连半径；kind=2 作垂直 */
  function mini(g, b, c, kind, op){
    const R = 48, A = b.W(R, 0, c, 1), e1 = b.W(R, -66, c, 1), e2 = b.W(R, 66, c, 1);
    circle(g, c, R, { opacity: op, width: 2.2 });
    seg(g, e1, e2, { color: "key", width: 2.6, opacity: op });
    seg(g, c, A, { color: "aux", width: 2.2, dash: "7 5", opacity: op });
    rightAngle(g, c, A, e2, { color: "key", size: 10, opacity: op });
    dot(g, c, { r: 3.5, opacity: op }); dot(g, A, { r: 3.5, opacity: op });
    labelPt(g, c, "`O`", { dir: geo.mul(b.u, -1), dist: 15, size: 17, opacity: op });
    labelPt(g, A, kind === 1 ? "`A`" : "`D`", { dir: geo.sub(geo.mul(b.u, 0.87), geo.mul(b.t, 0.5)), dist: 17, size: 17, opacity: op });
  }

  return {
    id: "math-circle-tangent", subject: "数学", module: "圆", title: "切线的判定与性质",
    desc: "给出圆的半径和切点 A 的方位，过 A 作垂直于半径 OA 的直线 l，说明 l 上其他点都在圆外、l 是切线；再讲切线的性质定理，以及证切线时“连半径，证垂直”“作垂直，证半径”两种辅助线。",
    kps: ["切线的判定定理", "切线的性质定理", "证明切线的两种辅助线", "直线与圆相切（d = r）"],
    params: [
      { key: "r", label: "半径 r", min: 1, max: 10, step: 0.5 },
      { key: "ang", label: "切点 A 的方位（0 是正右方，90 是正上方）", min: 0, max: 345, step: 15, unit: "°" } ],
    presets: [
      { name: "切点在右上方", p: { r: 4, ang: 30 } },
      { name: "切点在正下方（水平切线）", p: { r: 4, ang: 270 } },
      { name: "切点在左侧（竖直切线）", p: { r: 2, ang: 180 } },
      { name: "切点在左上方", p: { r: 6, ang: 135 } } ],
    stepNames: ["圆与半径OA", "作 l⊥OA", "只有一个公共点", "判定定理", "性质定理", "常用辅助线"],
    caption(P, s){
      const b = build(P), r = num(P.r);
      switch (s){
        case 0: return `⊙<i>O</i> 的半径 <i>r</i> = ${r}，<i>OA</i> 是一条半径，点 <i>A</i> 是半径的外端。`;
        case 1: return `过点 <i>A</i> 作直线 <i>l</i> ⊥ <i>OA</i>。<i>l</i> 和⊙<i>O</i> 有几个公共点？`;
        case 2: return `<i>l</i> 上另取一点 <i>P</i>，Rt△<i>OAP</i> 中斜边 <i>OP</i> = ${num(b.op)} &gt; <i>r</i> = ${r}，<i>P</i> 在圆外。所以 <i>l</i> 与⊙<i>O</i> 只有一个公共点 <i>A</i>。`;
        case 3: return `<b>切线的判定定理</b>：经过半径的外端并且垂直于这条半径的直线是圆的切线。`;
        case 4: return `<b>切线的性质定理</b>：圆的切线垂直于过切点的半径。若 <i>l</i> 与 <i>OA</i> 不垂直，<i>l</i> 会与圆再交于点 <i>B</i>。`;
        default: return `证切线：知道公共点，就<b>连半径，证垂直</b>；不知道公共点，就<b>作垂直，证半径</b>（证 <i>d</i> = <i>r</i>）。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { u, t, W, A, Pp, l1, l2 } = b;
      T(g, 24, 38, "切线的判定与性质", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const panel = 1 - a5;                                                   // 第 6 步右侧换成两张卡片

      // 第 1 步：圆与半径 OA
      circle(g, O, RP, { progress: ease(sub(a0, 0, 0.55)), start: geo.deg(Math.atan2(u[1], u[0])) });
      seg(g, O, A, { color: "main", width: 3.2, progress: ease(sub(a0, 0.5, 0.85)) });
      labelPt(g, O, "`O`", { dir: geo.mul(u, -1), dist: 19, opacity: sub(a0, 0.2, 0.5) });
      const mOA = geo.mid(O, A), nr = geo.mul(t, -1);
      T(g, mOA[0] + nr[0] * off(nr, 56), mOA[1] + nr[1] * off(nr, 56) + 7, "`r` = " + num(P.r), { size: 20, anchor: "middle", fill: "main", opacity: sub(a0, 0.7, 1) });
      labelPt(g, A, "`A`", { dir: geo.sub(geo.mul(u, 0.87), geo.mul(t, 0.5)), dist: 22, opacity: sub(a0, 0.6, 0.9) });

      // 第 5 步：不垂直的直线会再交于一点 B（压在 l 下面）
      if (a4 > 0){
        const dl = geo.rad(30 * ease(sub(a4, 0.1, 0.7))), op = 1 - a5;
        const dir = geo.add(geo.mul(t, -Math.cos(dl)), geo.mul(u, -Math.sin(dl)));        // 从 A 伸进圆里的方向
        const B = geo.add(A, geo.mul(dir, 2 * RP * Math.sin(dl)));
        seg(g, geo.add(A, geo.mul(dir, -0.6 * RP)), geo.add(B, geo.mul(dir, 0.35 * RP)), { color: "aux", width: 2.2, dash: true, opacity: op });
        if (dl > geo.rad(8)){
          dot(g, B, { r: 5, hollow: true, color: "aux", opacity: op * sub(a4, 0.3, 0.6) });
          labelPt(g, B, "`B`", { away: O, dist: 19, fill: "aux", opacity: op * sub(a4, 0.5, 0.8) });
        }
      }

      // 第 3 步：l 上另一点 P（第 4 步起淡出）
      if (a2 > 0){
        const op = 1 - a3, q = ease(sub(a2, 0, 0.4)), Pq = geo.lerp(A, Pp, q);
        if (op > 0){
          poly(g, [O, A, Pq], { stroke: "none", fill: "mainS", opacity: op * sub(a2, 0.4, 0.8) });
          seg(g, O, Pq, { color: "aux", width: 2.2, dash: true, opacity: op * sub(a2, 0.1, 0.4) });
          dot(g, Pq, { r: 5, color: "alt", opacity: op });
          labelPt(g, Pq, "`P`", { dir: u, dist: 19, fill: "alt", opacity: op * sub(a2, 0.2, 0.5) });
          const mOP = geo.mid(O, Pp), n = geo.unit(geo.add(geo.mul(u, -0.6), geo.mul(t, 0.8)));
          T(g, mOP[0] + n[0] * off(n, 76), mOP[1] + n[1] * off(n, 76) + 7, "`OP` = " + num(b.op), { size: 20, anchor: "middle", fill: "alt", opacity: op * sub(a2, 0.5, 0.8) });
        }
        T(g, PX, 132, `Rt△\`OAP\` 中，\`OP\` > \`OA\``, { size: 22, opacity: panel * sub(a2, 0.5, 0.8) });
        T(g, PX, 170, `\`OP\` = ${num(b.op)} > \`r\` = ${num(P.r)}，\`P\` 在圆外`, { size: 22, opacity: panel * sub(a2, 0.6, 0.9) });
        T(g, PX, 210, "`l` 与⊙`O` 只有一个公共点 `A`", { size: 22, fill: "ok", weight: 600, opacity: panel * sub(a2, 0.8, 1) });
      }

      // 第 2 步：l ⊥ OA
      if (a1 > 0){
        const q = ease(sub(a1, 0, 0.6)), w = a3 > 0 ? 3 + 1.4 * a3 * (1 - a5) : 3;
        seg(g, A, l1, { color: "key", width: w, progress: q }); seg(g, A, l2, { color: "key", width: w, progress: q });
        rightAngle(g, O, A, l2, { color: "key", size: 15, width: 2.2, opacity: sub(a1, 0.6, 0.9) });
        const lp = geo.add(W(RP, -L + 12), geo.mul(u, 18));
        T(g, lp[0], lp[1] + 7, "`l`", { size: 22, anchor: "middle", fill: "key", opacity: sub(a1, 0.5, 0.9) });
      }

      // 第 4 步：判定定理
      if (a3 > 0){
        if (s === 3) pulse(g, A, sub(a3, 0, 0.6), "key", 9);
        T(g, PX, 286, "切线的判定定理", { size: 24, fill: "key", weight: 600, opacity: panel * sub(a3, 0.2, 0.6) });
        T(g, PX, 326, "∵ `OA` 是半径，`l` ⊥ `OA` 于 `A`", { size: 21, opacity: panel * sub(a3, 0.4, 0.8) });
        T(g, PX, 362, "∴ `l` 是⊙`O` 的切线", { size: 21, fill: "key", weight: 600, opacity: panel * sub(a3, 0.6, 1) });
      }
      // 第 5 步：性质定理
      if (a4 > 0){
        T(g, PX, 432, "切线的性质定理", { size: 24, fill: "ok", weight: 600, opacity: panel * sub(a4, 0.5, 0.8) });
        T(g, PX, 472, "∵ `l` 切⊙`O` 于点 `A`", { size: 21, opacity: panel * sub(a4, 0.6, 0.9) });
        T(g, PX, 508, "∴ `OA` ⊥ `l`", { size: 21, fill: "ok", weight: 600, opacity: panel * sub(a4, 0.75, 1) });
      }

      // 第 6 步：两种辅助线
      if (a5 > 0){
        const c1 = sub(a5, 0.2, 0.6), c2 = sub(a5, 0.55, 0.95);
        [[78, "有公共点：连半径，证垂直", ["连接 `OA`", "证 `OA` ⊥ `l`"], 1, c1], [326, "无公共点：作垂直，证半径", ["作 `OD` ⊥ `l` 于 `D`", "证 `OD` = `r`"], 2, c2]].forEach(([y, title, lines, kind, op]) => {
          if (op <= 0) return;
          const gg = card(g, PX - 6, y, 362, 222, { opacity: op });
          T(gg, PX + 10, y + 36, title, { size: 21, fill: kind === 1 ? "key" : "ok", weight: 600, halo: false });
          mini(gg, b, [PX + 82, y + 136], kind, 1);
          lines.forEach((ln, j) => T(gg, PX + 178, y + 122 + j * 36, ln, { size: 20, halo: false }));
        });
      }

      dot(g, O, { r: 4, opacity: sub(a0, 0.2, 0.5) });
      dot(g, A, { r: 4.5, opacity: sub(a0, 0.6, 0.9) });
    }
  };
})());
