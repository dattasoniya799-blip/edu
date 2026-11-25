/* 二力平衡 —— 探究二力平衡的条件（小卡片 + 两个滑轮 + 钩码） */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, pulse } = JY;
  const PL = [214, 226], PR = [746, 226], PRAD = 16, SY = PL[1] - PRAD;   // 滑轮中心、半径、线的高度
  const CX = 480, CW = 80, HOLE = 34;                                    // 卡片中心 x、边长、孔到中心的距离
  const TT = 300, TX0 = 240, TX1 = 720;                                  // 桌面
  const HOOK0 = 336, MH = 22, MW = 34, PERN = 24, DMOVE = 70;            // 挂钩原来的位置、每个钩码高、宽；较大的拉力画 PERN×4.6 长，其余按比例；卡片被拉走的距离
  const TWIST = 40;

  function build(P){
    const m = P.m == null ? 50 : P.m, w = m / 1000 * 10;                 // 每个钩码的重力（N）
    const nL = P.nL, nR = P.nR, nE = Math.max(nL, nR), dir = Math.sign(nR - nL);
    return { m, w, nL, nR, nE, dir, F1: nL * w, F2: nR * w, FE: nE * w };
  }
  /* 当前画面的状态 */
  function state(B, s, k){
    const a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
    let nL = B.nL, nR = B.nR, dx = 0, rot = 0, cut = 0, drop = 1, extra = 0;
    if (s === 0){ nL = nR = 0; }
    else if (s === 1){ drop = easeOut(sub(k, 0, 0.35)); dx = B.dir * DMOVE * ease(sub(k, 0.42, 1)) ** 1.5; }
    else {
      nL = nR = B.nE;
      if (s === 2){ dx = B.dir * DMOVE * (1 - ease(sub(k, 0, 0.35))); extra = sub(k, 0.4, 0.8); }
      if (s === 3){ rot = k < 0.35 ? TWIST * ease(k / 0.35) : k < 0.45 ? TWIST : TWIST * Math.exp(-5 * (k - 0.45) / 0.55) * Math.cos(9 * (k - 0.45)) * (k >= 1 ? 0 : 1); }
      if (s === 4) cut = ease(sub(k, 0.3, 1));
    }
    return { a1, a2, a3, a4, a5, nL, nR, dx, rot, cut, drop, extra };
  }
  const R = (p, c, deg) => JY.geo.rot(p, c, deg * Math.PI / 180);

  /* 线 + 滑轮 + 一串钩码。hole 是线在卡片上的端点；side -1 左、+1 右 */
  function hang(g, hole, side, n, yHook, o = {}){
    const P = side < 0 ? PL : PR, top = [P[0], P[1] - PRAD], outX = P[0] + side * PRAD;
    S(g, "line", { x1: hole[0], y1: hole[1], x2: top[0], y2: top[1], stroke: "ink", "stroke-width": 1.8 });
    JY.arc(g, P, PRAD, side < 0 ? 180 : -90, side < 0 ? 270 : 0, { color: "ink", width: 1.8 });
    S(g, "line", { x1: outX, y1: P[1], x2: outX, y2: yHook, stroke: "ink", "stroke-width": 1.8 });
    // 挂钩
    S(g, "path", { d: `M${outX} ${yHook} q 7 2 4 8 l -4 2`, fill: "none", stroke: "ink", "stroke-width": 2 });
    const gm = S(g, "g", {});
    for (let i = 0; i < n; i++){
      const y = yHook + 10 + i * MH, isNew = i >= (o.base == null ? n : o.base);
      const t = (isNew ? o.extra : 1) * (o.fade == null ? 1 : o.fade), yy = y - (1 - t) * (isNew ? 60 : 24);
      if (t <= 0) continue;
      S(gm, "rect", { x: outX - MW / 2, y: yy, width: MW, height: MH - 3, rx: 3, fill: "shade", stroke: isNew ? "key" : "ink", "stroke-width": 2, opacity: t });
    }
    return yHook + 10 + n * MH;
  }
  function pulleys(g){
    [[PL, TX0], [PR, TX1]].forEach(([P, tx]) => {
      S(g, "line", { x1: tx, y1: TT, x2: P[0], y2: P[1], stroke: "ink", "stroke-width": 4, "stroke-linecap": "round" });
      S(g, "circle", { cx: P[0], cy: P[1], r: PRAD, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
      S(g, "circle", { cx: P[0], cy: P[1], r: 3, fill: "ink" });
    });
  }
  function cardShape(g, c, deg, o = {}){
    const half = CW / 2, pts = [[-half, -half], [half, -half], [half, half], [-half, half]].map(p => R([c[0] + p[0], c[1] + p[1]], c, deg));
    JY.poly(g, pts, { fill: o.dash ? "none" : "obj", stroke: o.color || "ink", width: o.dash ? 2 : 2.6, dash: o.dash ? "6 5" : null, opacity: o.opacity });
  }

  return {
    id: "phys-balance-two-forces", subject: "物理", module: "运动和力", title: "二力平衡",
    desc: "探究二力平衡条件的小卡片实验：按左右两侧钩码个数画出拉力和卡片的运动，再演示扭转卡片、剪开卡片，得出同体、等大、反向、共线四个条件。",
    kps: ["二力平衡", "二力平衡的条件", "探究二力平衡条件的实验", "平衡状态"],
    params: [
      { key: "nL", label: "左侧钩码个数", min: 1, max: 5, step: 1 },
      { key: "nR", label: "右侧钩码个数", min: 1, max: 5, step: 1 },
      { key: "m", label: "每个钩码的质量", min: 20, max: 200, step: 10, unit: "g", optional: true } ],
    presets: [
      { name: "左 2 个、右 4 个", p: { nL: 2, nR: 4, m: 50 } },
      { name: "两边一样多（各 3 个）", p: { nL: 3, nR: 3, m: 50 } },
      { name: "左边多（左 5 个、右 1 个）", p: { nL: 5, nR: 1, m: 50 } },
      { name: "100 g 钩码，左 1 个、右 2 个", p: { nL: 1, nR: 2, m: 100 } } ],
    stepNames: ["实验装置", "挂上钩码", "大小相等", "扭转卡片", "剪开卡片", "平衡条件"],
    dur: [1300, 2000, 1900, 2400, 1900, 1500],
    caption(P, s){
      const B = build(P), F1 = `<i>F</i><sub>1</sub>`, F2 = `<i>F</i><sub>2</sub>`;
      switch (s){
        case 0: return `很轻的小卡片两端系上细线，跨过左右两个滑轮挂钩码。卡片的重力可以忽略，钩码的重力就是卡片受到的拉力。`;
        case 1: return B.dir === 0 ? `两边都挂 ${B.nL} 个钩码：${F1} = ${F2} = ${num(B.F1)} N，卡片<b>静止不动</b>。`
          : `左边 ${B.nL} 个、右边 ${B.nR} 个：${F1} = ${num(B.F1)} N ${B.dir > 0 ? "&lt;" : "&gt;"} ${F2} = ${num(B.F2)} N，卡片被拉向${B.dir > 0 ? "右" : "左"}边，<b>不能静止</b>。`;
        case 2: return B.dir === 0 ? `两个拉力<b>大小相等</b>、方向相反，卡片保持静止。`
          : `在${B.dir > 0 ? "左" : "右"}边再加 ${Math.abs(B.nR - B.nL)} 个钩码，${F1} = ${F2} = ${num(B.FE)} N，卡片静止。二力平衡要<b>大小相等</b>。`;
        case 3: return `把卡片扭转一个角度再松手：两个拉力不在同一直线上，卡片转回原位。二力平衡要<b>作用在同一直线上</b>。`;
        case 4: return `把卡片从中间剪开：两个力分别作用在两个物体上，两半各自被拉走。二力平衡要<b>作用在同一物体上</b>。`;
        default: return `<b>二力平衡条件</b>：作用在同一物体上的两个力，大小相等、方向相反，并且作用在同一条直线上。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), st = state(B, s, k);
      T(g, 24, 38, "二力平衡的条件", { size: 27, fill: "main", weight: 600, halo: false });
      T(g, 936, 38, "每个钩码 " + num(B.m) + " g，重 " + num(B.w) + " N", { size: 19, anchor: "end", fill: "aux", halo: false });
      // 桌子
      S(g, "rect", { x: TX0, y: TT, width: TX1 - TX0, height: 14, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
      [TX0 + 26, TX1 - 26].forEach(x => S(g, "line", { x1: x, y1: TT + 14, x2: x, y2: 446, stroke: "ink", "stroke-width": 4 }));
      pulleys(g);

      const C = [CX + st.dx, SY];
      const restore = s === 5 ? sub(k, 0, 0.4) : 0;          // 最后一步回到平衡的完整卡片
      const cutNow = s === 4 ? st.cut : s === 5 ? 1 - restore : 0, gap = 62 * cutNow;
      const lHole = cutNow > 0 ? [C[0] - HOLE - gap, SY] : R([C[0] - HOLE, SY], C, st.rot);
      const rHole = cutNow > 0 ? [C[0] + HOLE + gap, SY] : R([C[0] + HOLE, SY], C, st.rot);
      // 钩码：卡片往右移 dx，右边挂钩下降 dx、左边上升 dx；剪开后两边都下降 gap
      const yL = HOOK0 - st.dx + gap, yR = HOOK0 + st.dx + gap;
      const baseL = s === 2 ? B.nL : B.nE, baseR = s === 2 ? B.nR : B.nE;
      const bottomL = hang(g, lHole, -1, st.nL, yL, { base: baseL, extra: st.extra, fade: s === 1 ? st.drop : 1 });
      const bottomR = hang(g, rHole, 1, st.nR, yR, { base: baseR, extra: st.extra, fade: s === 1 ? st.drop : 1 });
      if (st.nL > 0){
        const op = s === 1 ? st.drop : 1;
        T(g, PL[0] - PRAD - MW / 2 - 10, (yL + bottomL) / 2 + 7, st.nL + " 个", { size: 20, anchor: "end", opacity: op });
        T(g, PR[0] + PRAD + MW / 2 + 10, (yR + bottomR) / 2 + 7, st.nR + " 个", { size: 20, opacity: op });
      }

      // 卡片
      if (cutNow > 0){
        const h = CW / 2;
        if (s === 5) cardShape(g, [CX, SY], 0, { opacity: restore });
        const op = s === 5 ? 1 - restore : 1;
        [[-1, C[0] - gap - h / 2 - 1], [1, C[0] + gap + h / 2 + 1]].forEach(([sd, x]) =>
          JY.poly(g, [[x - h / 2 + 1, SY - h], [x + h / 2 - 1, SY - h], [x + h / 2 - 1, SY + h], [x - h / 2 + 1, SY + h]], { fill: "obj", stroke: "ink", width: 2.6, opacity: op }));
        if (s === 4) S(g, "line", { x1: C[0], y1: SY - h - 16, x2: C[0], y2: SY + h + 16, stroke: "key", "stroke-width": 2.2, "stroke-dasharray": "6 5", opacity: 1 - sub(k, 0.5, 1) });
      } else {
        if (s === 3 && k >= 0.45){            // 扭转时的位置（虚线）和那时两个力的作用线：互相平行，但不在同一直线上
          const op = sub(k, 0.45, 0.6);
          cardShape(g, C, TWIST, { dash: true, color: "aux", opacity: op });
          [-1, 1].forEach(sd => { const h = R([C[0] + sd * HOLE, SY], C, TWIST), top = sd < 0 ? [PL[0], SY] : [PR[0], SY], e = JY.extend(h, top, [CX - 120, 0, CX + 120, 600]);
            if (e) S(g, "line", { x1: e[0][0], y1: e[0][1], x2: e[1][0], y2: e[1][1], stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "5 5", opacity: op * 0.9 }); });
        }
        cardShape(g, C, st.rot);
        if (s === 4) S(g, "line", { x1: C[0], y1: SY - CW / 2 - 16 * sub(k, 0, 0.3), x2: C[0], y2: SY - CW / 2 + (CW + 32) * sub(k, 0, 0.3) - 16 * sub(k, 0, 0.3), stroke: "key", "stroke-width": 2.2, "stroke-dasharray": "6 5" });
      }
      [lHole, rHole].forEach(h => S(g, "circle", { cx: h[0], cy: h[1], r: 3.2, fill: "ink" }));

      // 拉力（从线在卡片上的端点画出，沿线的方向；长短与钩码个数成比例）
      if (st.a1 > 0 && st.nL > 0){
        const op = s === 1 ? sub(k, 0.15, 0.4) : 1;
        const nl = s === 2 ? lerp(B.nL, B.nE, st.extra) : st.nL, nr = s === 2 ? lerp(B.nR, B.nE, st.extra) : st.nR;
        const fA = (hole, P0, n, name, side) => {
          const top = [P0[0], P0[1] - PRAD], u = JY.geo.unit(JY.geo.sub(top, hole)), L = n / B.nE * PERN * 4.6, tip = [hole[0] + u[0] * L, hole[1] + u[1] * L];
          arrow(g, hole[0], hole[1], tip[0], tip[1], "main", 3.6, { opacity: op });
          if ((s === 2 && st.extra >= 1) || s === 5) JY.tick(g, hole, tip, 2, { color: "ok", opacity: s === 2 ? sub(k, 0.8, 1) : 1 });
          if (s <= 2 || s === 5) T(g, hole[0] + side * 14, hole[1] - 20, name + " = " + num(n * B.w) + " N", { size: 20, anchor: side < 0 ? "end" : "start", fill: "main", weight: 600, opacity: op });
          return tip;
        };
        const tl = fA(lHole, PL, nl, "`F`_{1}", -1), tr = fA(rHole, PR, nr, "`F`_{2}", 1);
        // 扭转时：两个力的作用线（虚线）不重合
        if (s === 3 && st.rot > 1){
          [[lHole, tl], [rHole, tr]].forEach(([a, b]) => { const e = JY.extend(a, b, [CX - 150, 0, CX + 150, 600]); if (e) S(g, "line", { x1: e[0][0], y1: e[0][1], x2: e[1][0], y2: e[1][1], stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "5 5", opacity: 0.9 }); });
        }
      }
      // 扭转后转回的弯箭头
      if (s >= 3 && s < 5){
        const op = s === 3 ? sub(k, 0.5, 0.8) : 1 - sub(k, 0, 0.3);
        if (op > 0){
          JY.arc(g, [CX, SY], 62, -90 + TWIST, -96, { color: "ok", width: 2.6, opacity: op });
          const e = [CX + 62 * Math.cos(-96 * Math.PI / 180), SY + 62 * Math.sin(-96 * Math.PI / 180)];
          arrow(g, e[0] + 12, e[1] - 1.2, e[0], e[1], "ok", 2.6, { head: 10, opacity: op });
        }
      }

      // 上方的说明（同一位置，后一步的让前一步的淡出）
      const msg = [
        null,
        B.dir === 0 ? ["`F`_{1} = `F`_{2}，卡片静止", "ok"] : ["`F`_{1} " + (B.dir > 0 ? "<" : ">") + " `F`_{2}，卡片被拉向" + (B.dir > 0 ? "右" : "左") + "边", "key"],
        ["`F`_{1} = `F`_{2}，卡片静止", "ok"],
        ["两个力不在同一直线上 → 卡片转回来", "key"],
        ["两个力不在同一物体上 → 各自被拉走", "key"] ];
      for (let i = 1; i <= 4; i++){
        const a = vis(s, k, i), next = vis(s, k, i + 1); if (a <= 0 || next >= 1) continue;
        const op = (i === 1 ? sub(a, 0.4, 0.8) : i === 2 ? sub(a, 0.5, 0.9) : i === 3 ? sub(a, 0.55, 0.85) : sub(a, 0.4, 0.8)) * (1 - next);
        T(g, CX, 124, msg[i][0], { size: 25, anchor: "middle", fill: msg[i][1], weight: 600, opacity: op });
      }
      if (s === 2){ pulse(g, [CX, SY], sub(k, 0.8, 1), "ok", 30);
        T(g, CX, SY + 74, "大小相等、方向相反", { size: 20, anchor: "middle", fill: "ok", weight: 600, opacity: sub(k, 0.8, 1) }); }

      // 结论：四个条件
      if (st.a5 > 0){
        const gg = S(g, "g", { opacity: sub(st.a5, 0.3, 1) }), x0 = 288, w = 384;
        S(gg, "rect", { x: x0, y: 462, width: w, height: 122, rx: 10, fill: "soft" });
        T(gg, CX, 492, "二力平衡的条件", { size: 21, anchor: "middle", fill: "key", weight: 600, halo: false });
        [["同体", "同一物体"], ["等大", "大小相等"], ["反向", "方向相反"], ["共线", "同一直线"]].forEach(([a, b], i) => {
          const x = x0 + w / 8 + i * w / 4;
          T(gg, x, 534, a, { size: 25, anchor: "middle", fill: "ok", weight: 600, halo: false });
          T(gg, x, 566, b, { size: 16, anchor: "middle", fill: "ink", halo: false });
        });
      }
    }
  };
})());
