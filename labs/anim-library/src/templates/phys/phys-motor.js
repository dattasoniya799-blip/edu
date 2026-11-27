/* 电动机：通电导线在磁场中受力 → 受力方向与电流、磁场方向有关 → 线圈转动 → 平衡位置 → 换向器 → 能量转化
 * 画法：斜二测（z 轴朝观察者，画成向左下的斜线）。磁场竖直，导线沿 z 方向，受力水平。
 * 物理：F 的方向 = I × B。取 x 向右、y 向上、z 朝外：B = ∓y，I 沿 ±z，得 F_x = sB·I_z（sB=1 表示 N 极在上）。 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, seg, dot, poly, arc, geo } = JY;
  const DZ = [-0.55, 0.4];                                   // z 每 1 个单位在屏幕上的位移
  const P3 = (O, x, y, z) => [O[0] + x + z * DZ[0], O[1] - y + z * DZ[1]];
  const ZF = geo.unit(DZ), ZB = [-ZF[0], -ZF[1]];              // 屏幕上“朝前”“朝后”的方向
  const O1 = [270, 226], O2 = [720, 292], R = 75, HZ = 70;    // 左：导轨实验中心；右：线圈转轴中心、线圈半径、半长
  const CZ = 190, CR = 15;                                    // 换向器位置（z）与半径

  function derive(P){
    const sI = P.cur === "ab" ? 1 : -1, sB = P.mag === "N_up" ? 1 : -1;
    return { sI, sB, F: -sI * sB, D: sI * sB };              // F：导体棒受力方向（−1 向左）；D：线圈转向（+1 逆时针）
  }
  const dirW = v => v < 0 ? "向左" : "向右";

  /* 长方体（看得见前、上、右三个面） */
  function box(g, O, b, fill, op){
    const c = (x, y, z) => P3(O, x, y, z), { x0, x1, y0, y1, z0, z1 } = b, gg = S(g, "g", { opacity: op });
    poly(gg, [c(x1, y0, z1), c(x1, y0, z0), c(x1, y1, z0), c(x1, y1, z1)], { fill, width: 2.2 });
    poly(gg, [c(x1, y0, z1), c(x1, y0, z0), c(x1, y1, z0), c(x1, y1, z1)], { fill: "shade", stroke: "none", fillOpacity: 0.5 });
    poly(gg, [c(x0, y1, z1), c(x1, y1, z1), c(x1, y1, z0), c(x0, y1, z0)], { fill, width: 2.2 });
    poly(gg, [c(x0, y0, z1), c(x1, y0, z1), c(x1, y1, z1), c(x0, y1, z1)], { fill, width: 2.2 });
    return gg;
  }
  /* 上下两个磁极。top、bot 是两块的 y 范围 */
  function magnets(g, O, sB, xr, top, bot, zr, op, size, between){
    const up = sB > 0 ? "N" : "S", dn = sB > 0 ? "S" : "N", fc = n => n === "N" ? "keyS" : "mainS", tc = n => n === "N" ? "key" : "main";
    box(g, O, { x0: -xr, x1: xr, y0: bot[0], y1: bot[1], z0: -zr, z1: zr }, fc(dn), op);
    if (between) between();
    box(g, O, { x0: -xr, x1: xr, y0: top[0], y1: top[1], z0: -zr, z1: zr }, fc(up), op);
    const lu = P3(O, 0, (top[0] + top[1]) / 2, zr), ld = P3(O, 0, (bot[0] + bot[1]) / 2, zr);
    T(g, lu[0], lu[1] + size * 0.36, up, { size, anchor: "middle", fill: tc(up), weight: 700, halo: false, opacity: op });
    T(g, ld[0], ld[1] + size * 0.36, dn, { size, anchor: "middle", fill: tc(dn), weight: 700, halo: false, opacity: op });
  }
  /* 竖直磁感线（虚线，中间一个箭头），B 向下时 sB=1 */
  function fieldLine(g, O, x, z, yTop, yBot, yHead, sB, op){
    const a = P3(O, x, yTop, z), b = P3(O, x, yBot, z), h = P3(O, x, yHead, z);
    seg(g, a, b, { color: "aux", width: 2, dash: "7 6", opacity: op });
    headAt(g, h, [0, sB], "aux", 7, op);
  }
  function headAt(g, p, u, color, s = 8, op){
    const v = [-u[1], u[0]], tip = geo.add(p, geo.mul(u, s)), b = geo.sub(p, geo.mul(u, s * 0.7));
    S(g, "polygon", { points: [tip, geo.add(b, geo.mul(v, s * 0.7)), geo.add(b, geo.mul(v, -s * 0.7))].map(q => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" "), fill: color, opacity: op });
  }

  /* 线圈在角度 al（度）时的电流：ab 边沿 z 方向的电流 I1（+1 朝外/朝前），comm=是否有换向器 */
  function coilI(d, al, comm){
    if (!comm) return -d.sI;
    const sn = Math.sin(geo.rad(al));
    return Math.abs(sn) < 0.07 ? 0 : -d.sI * Math.sign(sn);
  }
  /* 第 4 步：从 115°（或 65°）处继续转到平衡位置，冲过头再摆回来停住 */
  const swing = (d, t) => 90 + d.D * (90 - 65 * Math.exp(-3.2 * t) * Math.cos(2.6 * Math.PI * t) * Math.sqrt(1 - t));

  function drawCoil(g, d, al, o){
    const c = Math.cos(geo.rad(al)), sn = Math.sin(geo.rad(al)), Q = (x, y, z) => P3(O2, x, y, z);
    const A = Q(R * c, R * sn, HZ), B = Q(R * c, R * sn, -HZ), C = Q(-R * c, -R * sn, -HZ), Dd = Q(-R * c, -R * sn, HZ);
    const op = o.op, I1 = o.I;
    // 转轴
    seg(g, Q(0, 0, -105), Q(0, 0, o.comm > 0 ? CZ + 8 : HZ + 30), { color: "aux", width: 2, dash: "6 6", opacity: op });
    poly(g, [A, B, C, Dd], { close: false, stroke: "ink", width: 3.4, opacity: op });
    seg(g, Dd, A, { color: "ink", width: 3.4, opacity: op * (1 - o.comm) });
    // 引线与换向器
    if (o.comm > 0){
      const Cc = Q(0, 0, CZ), ring = (ang, r) => [Cc[0] + r * Math.cos(geo.rad(ang)), Cc[1] - r * Math.sin(geo.rad(ang))];
      const gg = S(g, "g", { opacity: op * o.comm });
      seg(gg, A, ring(al, CR), { color: "ink", width: 2.6 });
      seg(gg, Dd, ring(al + 180, CR), { color: "ink", width: 2.6 });
      // 两个半环：分别以 ab 边、cd 边的方向为中心，缝在与线圈边垂直的方向上
      arc(gg, Cc, CR, -(al - 78), -(al + 78), { color: "alt", width: 6 });
      arc(gg, Cc, CR, -(al + 102), -(al + 258), { color: "alt", width: 6 });
      // 电刷（上下各一个，接电源）。线圈经过平衡位置时，缝正好转到电刷处
      const pol = d.sI > 0 ? ["+", "−"] : ["−", "+"];
      [-1, 1].forEach((sd, i) => {
        S(gg, "rect", { x: Cc[0] - 5, y: sd < 0 ? Cc[1] - CR - 19 : Cc[1] + CR - 1, width: 10, height: 20, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
        const e = [Cc[0], Cc[1] + sd * (CR + 19)], t = [Cc[0], Cc[1] + sd * (CR + 34)];
        seg(gg, e, t, { color: "ink", width: 2.2 });
        S(gg, "circle", { cx: t[0], cy: t[1], r: 4, fill: "bg", stroke: "ink", "stroke-width": 2 });
        T(gg, t[0] - 16, t[1] + 8, pol[i], { size: 22, anchor: "middle", weight: 600 });
      });
      T(gg, Cc[0] + 14, Cc[1] - CR - 26, "电刷", { size: 17, anchor: "start", fill: "aux" });
      T(gg, Cc[0] - CR - 12, Cc[1] + 6, "换向器", { size: 17, anchor: "end", fill: "alt" });
    }
    // 电流方向（小箭头）与受力
    if (I1 !== 0 && o.cur > 0){
      const u1 = I1 < 0 ? ZB : ZF, u2 = I1 < 0 ? ZF : ZB;
      headAt(g, geo.lerp(A, B, 0.3), u1, "key", 8, o.cur * op);
      headAt(g, geo.lerp(C, Dd, 0.3), u2, "key", 8, o.cur * op);
      const ubc = geo.unit(geo.sub(C, B));
      if (geo.dist(B, C) > 20) headAt(g, geo.mid(B, C), I1 < 0 ? ubc : [-ubc[0], -ubc[1]], "key", 8, o.cur * op);
    }
    if (I1 !== 0 && o.force > 0){
      const m1 = Q(R * c, R * sn, 0), m2 = Q(-R * c, -R * sn, 0), f1 = d.sB * I1, L = 48 * easeOut(o.force);
      [[m1, f1], [m2, -f1]].forEach(([m, f]) => {
        arrow(g, m[0], m[1], m[0] + f * L, m[1], "main", 3.6, { opacity: op });
        if (o.force > 0.6) T(g, m[0] + f * (L + 8), m[1] + 7, "`F`", { size: 20, anchor: f > 0 ? "start" : "end", fill: "main", weight: 600, opacity: op * sub(o.force, 0.6, 1) });
      });
    }
    dot(g, Q(0, 0, 0), { r: 3.5, color: "aux", opacity: op });
  }
  /* 表示转向的弧形箭头（画在线圈右侧） */
  function turnArrow(g, D, op){
    if (op <= 0) return;
    const a0 = D > 0 ? 18 : -18, a1 = -a0, r = 180;
    arc(g, O2, r, a0, a1 * 0.8, { color: "ok", width: 3, opacity: op });
    const e = [O2[0] + r * Math.cos(geo.rad(a1 * 0.8)), O2[1] + r * Math.sin(geo.rad(a1 * 0.8))];
    headAt(g, e, [0, D > 0 ? -1 : 1], "ok", 10, op);
  }

  return {
    id: "phys-motor", subject: "物理", module: "电与磁", title: "电动机",
    desc: "通电导体棒在磁场中受力运动，受力方向随电流方向、磁场方向改变；再把导线做成线圈，讲线圈转动、平衡位置、换向器和电动机的能量转化。讲电动机原理或判断通电导线受力方向时用。",
    kps: ["磁场对通电导线的作用", "通电导线受力方向与电流方向、磁场方向的关系", "电动机的原理", "换向器的作用", "电动机的能量转化"],
    params: [
      { key: "cur", label: "导体棒中的电流", values: ["ab", "ba"], names: ["从 a 流向 b（a 在前）", "从 b 流向 a"] },
      { key: "mag", label: "磁体", values: ["N_up", "S_up"], names: ["N 极在上", "S 极在上"] } ],
    presets: [
      { name: "电流 a→b，N 极在上", p: { cur: "ab", mag: "N_up" } },
      { name: "只改变电流方向", p: { cur: "ba", mag: "N_up" } },
      { name: "只改变磁场方向", p: { cur: "ab", mag: "S_up" } },
      { name: "电流和磁场都反向", p: { cur: "ba", mag: "S_up" } } ],
    stepNames: ["实验装置", "通电受力", "受力方向", "线圈转动", "平衡位置", "换向器", "能量转化"],
    dur: [1300, 1600, 1800, 2000, 2400, 3600, 1300],
    caption(P, s){
      const d = derive(P), ab = d.sI > 0 ? "<i>a</i> 流向 <i>b</i>" : "<i>b</i> 流向 <i>a</i>";
      switch (s){
        case 0: return `磁体两极之间（${d.sB > 0 ? "N" : "S"} 极在上）放一根导体棒 <i>ab</i>，搁在两根金属导轨上，导轨接电源。`;
        case 1: return `接通电源，电流从 ${ab}，导体棒${dirW(d.F)}运动：<b>通电导线在磁场中受到力的作用</b>。`;
        case 2: return `只改变电流方向，或只改变磁场方向，受力方向都<b>变得相反</b>；两个同时改变，受力方向<b>不变</b>。`;
        case 3: return `把导线做成线圈放进磁场。线圈两边电流方向相反，<b>受力方向也相反</b>，线圈就转动起来。`;
        case 4: return `转到线圈平面与磁感线垂直时，两边受力在同一直线上、大小相等、方向相反，线圈摆几下后停在这个<b>平衡位置</b>。`;
        case 5: return `装上<b>换向器</b>：线圈刚转过平衡位置，就自动改变线圈中的电流方向，受力随之反向，线圈就能<b>持续转动</b>。`;
        default: return `<b>电动机</b>的原理：通电线圈在磁场中受力而转动，把<b>电能转化为机械能</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = derive(P);
      T(g, 24, 38, "电动机", { size: 27, fill: "main", weight: 600, halo: false });

      /* ---------- 左：导轨实验 ---------- */
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2);
      const mo = sub(a0, 0, 0.4), ro = sub(a0, 0.3, 0.8), bo = sub(a0, 0.6, 1);
      const dx = d.F * 38 * ease(sub(a1, 0.4, 1));
      const Q = (x, y, z) => P3(O1, x, y, z);
      // 下面的磁极先画（导轨、导体棒在它上面）
      const up = d.sB > 0 ? "N" : "S", dn = d.sB > 0 ? "S" : "N";
      box(g, O1, { x0: -70, x1: 70, y0: -76, y1: -40, z0: -85, z1: 85 }, dn === "N" ? "keyS" : "mainS", mo);
      [-60, 60].forEach(x => fieldLine(g, O1, x, 0, 86, -38, 45, d.sB, mo));
      // 导轨
      const FL = Q(-170, -7, 70), FR = Q(115, -7, 70), BL = Q(-170, -7, -70), BR = Q(115, -7, -70);
      seg(g, FL, FR, { width: 3, progress: ease(ro), opacity: 1 });
      seg(g, BL, BR, { width: 3, progress: ease(ro) });
      // 电源（接在两根导轨左端之间）
      if (bo > 0){
        const u = geo.unit(geo.sub(BL, FL)), n = [u[1], -u[0]], M = geo.mid(FL, BL), gp = 8;     // n 指向左上
        const pP = geo.add(M, geo.mul(u, d.sI > 0 ? -gp : gp)), pN = geo.add(M, geo.mul(u, d.sI > 0 ? gp : -gp));
        const gg = S(g, "g", { opacity: bo });
        seg(gg, FL, geo.add(M, geo.mul(u, -gp)), { width: 2.6 });
        seg(gg, geo.add(M, geo.mul(u, gp)), BL, { width: 2.6 });
        seg(gg, geo.add(pP, geo.mul(n, 17)), geo.add(pP, geo.mul(n, -17)), { width: 2.6 });
        seg(gg, geo.add(pN, geo.mul(n, 9)), geo.add(pN, geo.mul(n, -9)), { width: 6 });
        const lp = geo.add(pP, geo.mul(n, 30)), ln = geo.add(pN, geo.mul(n, -28));
        T(gg, lp[0], lp[1] + 7, "+", { size: 21, anchor: "middle", weight: 600 });
        T(gg, ln[0], ln[1] + 7, "−", { size: 21, anchor: "middle", weight: 600 });
        T(gg, FL[0] + 2, FL[1] + 30, "电源", { size: 17, anchor: "middle", fill: "aux" });
      }
      // 导体棒
      const ra = Q(dx, 0, 85), rb = Q(dx, 0, -85), rm = Q(dx, 0, 0);
      if (ro > 0){
        seg(g, ra, rb, { color: "ink", width: 11, progress: ease(ro) });
        seg(g, ra, rb, { color: "obj", width: 6.5, progress: ease(ro) });
        T(g, ra[0] - 16, ra[1] + 26, "`a`", { size: 20, anchor: "middle", opacity: sub(ro, 0.6, 1) });
        T(g, rb[0] + 16, rb[1] - 6, "`b`", { size: 20, anchor: "middle", opacity: sub(ro, 0.6, 1) });
      }
      // 上面的磁极最后画
      box(g, O1, { x0: -70, x1: 70, y0: 88, y1: 124, z0: -85, z1: 85 }, up === "N" ? "keyS" : "mainS", mo);
      const lu = Q(0, 106, 85), ld = Q(0, -58, 85);
      T(g, lu[0], lu[1] + 8, up, { size: 23, anchor: "middle", fill: up === "N" ? "key" : "main", weight: 700, halo: false, opacity: mo });
      T(g, ld[0], ld[1] + 8, dn, { size: 23, anchor: "middle", fill: dn === "N" ? "key" : "main", weight: 700, halo: false, opacity: mo });
      // 通电：电流方向、受力
      if (a1 > 0){
        const ci = sub(a1, 0, 0.3), u = d.sI > 0 ? ZB : ZF;
        const nrm = geo.unit([-ZB[1], ZB[0]]);                                                    // 垂直于棒、指向右下
        const c0 = geo.add(rm, geo.mul(nrm, 15)), p1 = geo.sub(c0, geo.mul(u, 22)), p2 = geo.add(c0, geo.mul(u, 22));
        arrow(g, p1[0], p1[1], p2[0], p2[1], "key", 2.6, { opacity: ci, head: 10 });
        const li = geo.add(c0, geo.mul(nrm, 16));
        T(g, li[0] + (d.F > 0 ? -4 : 4), li[1] + 13, "`I`", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: ci });
        const fo = sub(a1, 0.2, 0.45), L = 72 * easeOut(fo);
        if (fo > 0){
          arrow(g, rm[0], rm[1], rm[0] + d.F * L, rm[1], "main", 4);
          T(g, rm[0] + d.F * (L + 10), rm[1] + 7, "`F`", { size: 21, anchor: d.F > 0 ? "start" : "end", fill: "main", weight: 600, opacity: sub(fo, 0.5, 1) });
        }
      }
      // 受力方向与什么有关（表）
      if (a2 > 0){
        const rows = [["图中情形", d.F, ""], ["只改变电流方向", -d.F, "（相反）"], ["只改变磁场方向", -d.F, "（相反）"], ["两个都改变", d.F, "（不变）"]];
        rows.forEach((r, i) => {
          const o = sub(a2, i * 0.22, i * 0.22 + 0.3), y = 396 + i * 38;
          if (o <= 0) return;
          T(g, 40, y, r[0], { size: 20, opacity: o, weight: i === 0 ? 600 : 400 });
          T(g, 222, y, "→ 受力" + dirW(r[1]), { size: 20, fill: i === 0 ? "main" : r[1] === d.F ? "ok" : "key", weight: 600, opacity: o });
          if (r[2]) T(g, 352, y, r[2], { size: 18, fill: "aux", opacity: o });
        });
        S(g, "line", { x1: 40, y1: 409, x2: 410, y2: 409, stroke: "grid", "stroke-width": 2, opacity: sub(a2, 0, 0.3) });
      }

      /* ---------- 右：线圈 ---------- */
      const a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
      if (a3 > 0){
        const op = sub(a3, 0, 0.3);
        magnets(g, O2, d.sB, 120, [145, 180], [-180, -145], 80, op, 24, () => [-114, 114].forEach(x => fieldLine(g, O2, x, -80, 143, -143, -100, d.sB, op)));
        let al, comm = 0;
        if (s === 3) al = 90 + d.D * 25 * ease(sub(a3, 0.55, 1));
        else if (s === 4) al = swing(d, a4);
        else { comm = sub(a5, 0, 0.3); al = 90 + d.D * (90 + 630 * (s === 5 ? ease(sub(a5, 0.25, 1)) : 1)); }
        const I = coilI(d, al, s >= 5);
        drawCoil(g, d, al, { op, I, comm: s >= 5 ? comm : 0, cur: sub(a3, 0.3, 0.45), force: sub(a3, 0.4, 0.6) });
        turnArrow(g, d.D, s === 3 ? sub(a3, 0.55, 0.75) : s === 4 ? 1 - sub(a4, 0, 0.3) : s >= 5 ? sub(a5, 0.25, 0.4) : 0);
        // 每步的说明（同一位置，后一条出现前一条淡出）
        const n4 = a4 * (1 - a5), n5 = a5 * (1 - a6);
        if (n4 > 0) T(g, 720, 545, "平衡位置：线圈平面与磁感线垂直", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.6, 1) * (1 - a5) });
        if (n5 > 0) T(g, 720, 545, "换向器：每转半圈改变一次电流方向", { size: 19, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a5, 0, 0.3) * (1 - a6) });
      }
      if (a6 > 0){
        T(g, 480, 556, "电动机：电能 → 机械能", { size: 28, anchor: "middle", fill: "ok", weight: 600, opacity: a6 });
      }
    }
  };
})());
