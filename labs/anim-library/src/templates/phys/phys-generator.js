/* 电磁感应与发电机：导体棒在竖直磁场中沿不同方向运动，看灵敏电流计；再到发电机（线圈转动产生交流电）
 * 画法：斜二测（z 轴朝观察者，画成向左下的斜线）。N 极在上，磁场竖直向下（B = −y）。
 * 物理：导体中感应电流方向沿 v × B。向右运动：x × (−y) = −z，电流从 a（前端）流向 b（后端）。
 * 约定：电流从电流计右接线柱流入，指针向右偏。 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, seg, dot, poly, arc, geo } = JY;
  const DZ = [-0.55, 0.4];
  const O = [250, 250];
  const P3 = (x, y, z) => [O[0] + x + z * DZ[0], O[1] - y + z * DZ[1]];
  const ZF = geo.unit(DZ), ZB = [-ZF[0], -ZF[1]];
  const GC = [470, 438], GR = 58, TL = [430, 462], TR = [510, 462];       // 电流计：指针转轴、刻度半径、左右接线柱
  const MOVES = { right: [1, 0, "向右"], left: [-1, 0, "向左"], up: [0, 1, "向上"], down: [0, -1, "向下"] };
  const RC = 50, HC = 65;                                                  // 发电机线圈半径、半长

  function derive(P){
    const m = MOVES[P.move], horiz = m[0] !== 0;
    // 三次实验：① 参数给的方向 ② 换一种（水平↔竖直）③ 把会切割的那次反过来
    const m2 = horiz ? "up" : "right", m3 = horiz ? (P.move === "right" ? "left" : "right") : "left";
    const runs = [P.move, m2, m3].map(key => { const v = MOVES[key], cut = v[0] !== 0;
      return { key, v, cut, name: v[2], defl: cut && P.closed ? v[0] : 0 }; });
    return { runs, closed: P.closed };
  }
  const result = r => r.defl > 0 ? "向右偏" : r.defl < 0 ? "向左偏" : "不偏转";

  function box(g, b, fill, op){
    const c = P3, { x0, x1, y0, y1, z0, z1 } = b, gg = S(g, "g", { opacity: op });
    poly(gg, [c(x1, y0, z1), c(x1, y0, z0), c(x1, y1, z0), c(x1, y1, z1)], { fill, width: 2.2 });
    poly(gg, [c(x1, y0, z1), c(x1, y0, z0), c(x1, y1, z0), c(x1, y1, z1)], { fill: "shade", stroke: "none", fillOpacity: 0.5 });
    poly(gg, [c(x0, y1, z1), c(x1, y1, z1), c(x1, y1, z0), c(x0, y1, z0)], { fill, width: 2.2 });
    poly(gg, [c(x0, y0, z1), c(x1, y0, z1), c(x1, y1, z1), c(x0, y1, z1)], { fill, width: 2.2 });
  }
  function headAt(g, p, u, color, s = 8, op){
    const v = [-u[1], u[0]], tip = geo.add(p, geo.mul(u, s)), b = geo.sub(p, geo.mul(u, s * 0.7));
    S(g, "polygon", { points: [tip, geo.add(b, geo.mul(v, s * 0.7)), geo.add(b, geo.mul(v, -s * 0.7))].map(q => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" "), fill: color, opacity: op });
  }
  const pathD = pts => pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("");
  function wire(g, d, op){ return S(g, "path", { d, fill: "none", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round", "stroke-linecap": "round", opacity: op }); }
  /* 沿折线 pts 的第 i 段中点画一个电流箭头，dir=+1 顺着折线方向 */
  function flow(g, pts, i, dir, op){
    const a = pts[i], b = pts[i + 1], u = geo.unit(geo.sub(b, a));
    headAt(g, geo.mid(a, b), dir > 0 ? u : [-u[0], -u[1]], "key", 8, op);
  }

  /* 灵敏电流计 */
  function galvo(g, defl){
    S(g, "rect", { x: 390, y: 350, width: 160, height: 112, rx: 10, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
    arc(g, GC, GR, -140, -40, { color: "ink", width: 2 });
    for (let a = -140; a <= -40.1 + 1e-6; a += 10){
      const r0 = a === -90 ? GR - 12 : GR - 7, c = Math.cos(geo.rad(a)), s = Math.sin(geo.rad(a));
      S(g, "line", { x1: GC[0] + r0 * c, y1: GC[1] + r0 * s, x2: GC[0] + GR * c, y2: GC[1] + GR * s, stroke: "ink", "stroke-width": a === -90 ? 2.2 : 1.4 });
    }
    T(g, GC[0], GC[1] - GR - 8, "0", { size: 16, anchor: "middle", halo: false });
    T(g, 404, 380, "G", { size: 21, anchor: "middle", weight: 700, halo: false });
    const ang = geo.rad(-90 + 40 * defl);
    S(g, "line", { x1: GC[0], y1: GC[1], x2: GC[0] + (GR - 4) * Math.cos(ang), y2: GC[1] + (GR - 4) * Math.sin(ang), stroke: "key", "stroke-width": 2.6, "stroke-linecap": "round" });
    dot(g, GC, { r: 4.5 });
    [TL, TR].forEach(p => S(g, "circle", { cx: p[0], cy: p[1], r: 4.5, fill: "bg", stroke: "ink", "stroke-width": 2 }));
  }

  return {
    id: "phys-generator", subject: "物理", module: "电与磁", title: "电磁感应与发电机",
    desc: "蹄形磁体（N 极在上）中的导体棒向左、右、上、下运动，看灵敏电流计指针是否偏转、往哪偏，归纳产生感应电流的条件；最后讲发电机线圈转动产生交流电。讲电磁感应、判断能否产生感应电流时用。",
    kps: ["电磁感应现象", "产生感应电流的条件", "感应电流方向与导体运动方向的关系", "发电机的原理", "交流电", "发电机的能量转化"],
    params: [
      { key: "move", label: "导体运动方向", values: ["right", "left", "up", "down"], names: ["向右", "向左", "向上", "向下"] },
      { key: "closed", label: "开关闭合", type: "bool" } ],
    presets: [
      { name: "向右运动，开关闭合", p: { move: "right", closed: true } },
      { name: "向左运动", p: { move: "left", closed: true } },
      { name: "上下运动（不切割）", p: { move: "up", closed: true } },
      { name: "向下运动", p: { move: "down", closed: true } },
      { name: "开关断开", p: { move: "right", closed: false } } ],
    stepNames: ["实验装置", "导体运动", "换一种运动", "反向运动", "产生条件", "发电机", "能量转化"],
    dur: [1300, 1700, 1700, 1700, 1800, 4200, 1300],
    caption(P, s){
      const d = derive(P), r = d.runs;
      const say = x => !x.cut ? `导体${x.name}运动，顺着磁感线、<b>不切割磁感线</b>，指针不偏转。`
        : !d.closed ? `导体${x.name}运动，切割磁感线，但开关断开、电路不闭合，<b>没有感应电流</b>，指针不偏转。`
        : `导体${x.name}运动，<b>切割磁感线</b>，指针${result(x)}：电路中产生了<b>感应电流</b>。`;
      switch (s){
        case 0: return `磁体 N 极在上，两极间磁感线竖直向下。导体 <i>ab</i> 两端接灵敏电流计 G，开关${d.closed ? "闭合" : "断开"}。`;
        case 1: return say(r[0]);
        case 2: return say(r[1]);
        case 3: return d.closed ? `导体${r[2].name}运动，指针${result(r[2])}，与${r[2].name === "向左" ? "向右" : "向左"}运动时相反：<b>运动方向相反，感应电流方向也相反</b>。`
          : `导体${r[2].name}运动，也切割磁感线，可电路断开，仍<b>没有感应电流</b>。`;
        case 4: return `<b>闭合电路</b>的<b>一部分导体</b>在磁场中做<b>切割磁感线运动</b>时，导体中就产生感应电流，这叫电磁感应。`;
        case 5: return `发电机：线圈在磁场中转动，两边轮流切割磁感线，电流的大小和方向<b>周期性变化</b>，是<b>交流电</b>。`;
        default: return `发电机靠外力带动线圈转动，把<b>机械能转化为电能</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = derive(P);
      T(g, 24, 38, "电磁感应与发电机", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
      const ex = 1 - sub(a5, 0, 0.35), gen = sub(a5, 0.2, 0.5);                 // 实验装置淡出，发电机淡入
      const mo = sub(a0, 0, 0.4);

      // 当前这一步导体棒的位置（实验第 1~3 步）与指针
      let dx = 0, dy = 0, defl = 0, run = null, rk = 0;
      if (s >= 1 && s <= 3){ run = d.runs[s - 1]; rk = k; }
      else if (s >= 4){ run = d.runs[2]; rk = 1; }
      if (run){ const t = ease(sub(rk, 0, 0.75)) * 0.75 + sub(rk, 0.75, 1) * 0.25; dx = run.v[0] * 40 * t; dy = run.v[1] * 40 * t; defl = run.defl * easeOut(sub(rk, 0.05, 0.4)); }

      // 发电机线圈角度（第 6 步转两圈多）与电流
      const alpha = s >= 5 ? 810 * (s === 5 ? sub(a5, 0.3, 1) : 1) : 0, iG = Math.sin(geo.rad(alpha));
      if (s >= 5) defl = lerp(defl, 0, sub(a5, 0, 0.3)) + iG * gen;

      // 磁体与磁感线
      box(g, { x0: -75, x1: 75, y0: -155, y1: -120, z0: -90, z1: 90 }, "mainS", mo);
      [-60, -30, 0, 30, 60].forEach(x => {
        const p1 = P3(x, 118, 0), p2 = P3(x, -118, 0), h = P3(x, -96, 0);
        seg(g, p1, p2, { color: "aux", width: 2, dash: "7 6", opacity: mo });
        headAt(g, h, [0, 1], "aux", 7, mo);
      });

      // ---------- 实验：导体棒、导线、开关 ----------
      const A = P3(dx, dy, 80), B = P3(dx, dy, -80);
      const wa = [A, [130, A[1] + 30], [130, 500], [230, 500]], wa2 = [[292, 500], [430, 500], TL];
      const wb = [B, [575, B[1] + 6], [575, 490], [510, 490], TR];
      const exo = ex * sub(a0, 0.3, 0.8);
      if (exo > 0){
        const gw = S(g, "g", { opacity: exo });
        wire(gw, `M${A[0].toFixed(1)} ${A[1].toFixed(1)}Q130 ${A[1].toFixed(1)} 130 ${(A[1] + 40).toFixed(1)}L130 500L230 500`);
        wire(gw, pathD(wa2));
        wire(gw, `M${B[0].toFixed(1)} ${B[1].toFixed(1)}Q575 ${B[1].toFixed(1)} 575 ${(B[1] + 40).toFixed(1)}L575 490L510 490L${TR[0]} ${TR[1]}`);
        // 开关
        const ang = d.closed ? 0 : -30, e = [230 + 62 * Math.cos(geo.rad(ang)), 500 + 62 * Math.sin(geo.rad(ang))];
        seg(gw, [230, 500], e, { width: 3 });
        [[230, 500], [292, 500]].forEach(p => S(gw, "circle", { cx: p[0], cy: p[1], r: 4.5, fill: "bg", stroke: "ink", "stroke-width": 2 }));
        T(gw, 261, 530, d.closed ? "开关（闭合）" : "开关（断开）", { size: 17, anchor: "middle", fill: d.closed ? "ink" : "key" });
        // 导体棒
        seg(gw, A, B, { color: "ink", width: 11 });
        seg(gw, A, B, { color: "obj", width: 6.5 });
        T(gw, A[0] - 16, A[1] - 10, "`a`", { size: 20, anchor: "middle" });
        T(gw, B[0] + 2, B[1] - 14, "`b`", { size: 20, anchor: "middle" });
        // 感应电流方向：向右运动时 a→b，经 b 流向电流计右接线柱
        if (run && run.defl !== 0 && s <= 4){
          const co = s <= 3 ? sub(rk, 0.2, 0.45) : 1, sg = run.defl;
          headAt(gw, geo.lerp(A, B, 0.62), sg > 0 ? ZB : ZF, "key", 9, co);
          flow(gw, wb, 2, sg, co); flow(gw, wa2, 0, -sg, co);
          flow(gw, [[130, A[1] + 40], [130, 500]], 0, -sg, co);
        }
      }

      // ---------- 发电机：线圈、滑环、电刷 ----------
      if (gen > 0){
        const gg = S(g, "g", { opacity: gen }), c = Math.cos(geo.rad(alpha)), sn = Math.sin(geo.rad(alpha));
        const Ca = P3(RC * c, RC * sn, HC), Cb = P3(RC * c, RC * sn, -HC), Cc = P3(-RC * c, -RC * sn, -HC), Cd = P3(-RC * c, -RC * sn, HC);
        const R1 = P3(0, 0, 92), R2 = P3(0, 0, 125), rr = 15;
        seg(gg, P3(0, 0, -95), P3(0, 0, 140), { color: "aux", width: 2, dash: "6 6" });
        poly(gg, [Ca, Cb, Cc, Cd], { close: false, stroke: "ink", width: 3.4 });
        // ab 边的前端接外面的滑环（R2），cd 边的前端接里面的滑环（R1）
        seg(gg, Ca, [R2[0] + rr * c, R2[1] - rr * sn], { color: "ink", width: 2.4 });
        seg(gg, Cd, [R1[0] - rr * c, R1[1] + rr * sn], { color: "ink", width: 2.4 });
        S(gg, "circle", { cx: R1[0], cy: R1[1], r: rr, fill: "none", stroke: "alt", "stroke-width": 5 });
        S(gg, "circle", { cx: R2[0], cy: R2[1], r: rr, fill: "none", stroke: "alt", "stroke-width": 5 });
        // 电刷与导线：R1 → 左接线柱，R2 → 右接线柱
        const b1 = [R1[0], R1[1] + rr + 2], b2 = [R2[0], R2[1] + rr + 2];
        [b1, b2].forEach(b => S(gg, "rect", { x: b[0] - 4, y: b[1], width: 8, height: 16, fill: "shade", stroke: "ink", "stroke-width": 1.6 }));
        const w1 = [[b1[0], b1[1] + 16], [b1[0], 365], [110, 365], [110, 480], [430, 480], TL];
        const w2 = [[b2[0], b2[1] + 16], [b2[0], 345], [92, 345], [92, 505], [510, 505], TR];
        wire(gg, pathD(w1)); wire(gg, pathD(w2));
        T(gg, 76, 330, "滑环", { size: 17, anchor: "middle", fill: "alt" });
        S(gg, "line", { x1: 96, y1: 324, x2: R2[0] - rr - 3, y2: R2[1] - 4, stroke: "alt", "stroke-width": 1.4 });
        // 感应电流：ab 边中电流朝前（+z）∝ sinα
        if (Math.abs(iG) > 0.12){
          const u1 = iG > 0 ? ZF : ZB, u2 = iG > 0 ? ZB : ZF, op = clamp((Math.abs(iG) - 0.12) * 4, 0, 1);
          headAt(gg, geo.lerp(Ca, Cb, 0.5), u1, "key", 10, op);
          headAt(gg, geo.lerp(Cc, Cd, 0.5), u2, "key", 10, op);
          flow(gg, w2, 4, Math.sign(iG), op); flow(gg, w1, 4, -Math.sign(iG), op);
        }
        // 转动方向
        arc(gg, O, 118, 16, -16, { color: "ok", width: 3 });
        headAt(gg, [O[0] + 118 * Math.cos(geo.rad(-16)), O[1] + 118 * Math.sin(geo.rad(-16))], [0, -1], "ok", 10);
      }
      box(g, { x0: -75, x1: 75, y0: 120, y1: 155, z0: -90, z1: 90 }, "keyS", mo);
      const ln = P3(-40, 137.5, 90), ls = P3(-40, -137.5, 90);
      T(g, ln[0], ln[1] + 8, "N", { size: 23, anchor: "middle", fill: "key", weight: 700, halo: false, opacity: mo });
      T(g, ls[0], ls[1] + 8, "S", { size: 23, anchor: "middle", fill: "main", weight: 700, halo: false, opacity: mo });

      // 运动方向（速度箭头），画在磁极上面免得被挡住
      if (run && s <= 4 && exo > 0){
        const vo = (s <= 3 ? sub(rk, 0, 0.2) : 1) * exo, M = P3(dx, dy, 0), hz = run.v[0] !== 0, vx = run.v[1] > 0 ? -85 : 72;
        const st = hz ? [M[0] + run.v[0] * 18, M[1] - 26] : [M[0] + vx, M[1] + run.v[1] * 14];
        const en = hz ? [M[0] + run.v[0] * 62, M[1] - 26] : [M[0] + vx, M[1] - run.v[1] * 30];
        arrow(g, st[0], st[1], en[0], en[1], "ok", 3.4, { opacity: vo });
        T(g, hz ? en[0] + run.v[0] * 12 : en[0] + (vx < 0 ? -10 : 10), hz ? en[1] + 7 : en[1] + (run.v[1] > 0 ? 8 : 6), "`v`", { size: 20, anchor: (hz ? run.v[0] > 0 : vx > 0) ? "start" : "end", fill: "ok", weight: 600, opacity: vo });
      }
      // 电流计
      const go = sub(a0, 0.5, 1);
      if (go > 0){ const gg = S(g, "g", { opacity: go }); galvo(gg, defl); }

      // ---------- 右栏：实验记录 ----------
      const tbo = 1 - sub(a5, 0, 0.3);
      if (s >= 1 && tbo > 0){
        const gt = S(g, "g", { opacity: tbo });
        T(gt, 626, 92, "导体的运动", { size: 18, fill: "aux" });
        T(gt, 806, 92, "电流计指针", { size: 18, fill: "aux" });
        S(gt, "line", { x1: 622, y1: 106, x2: 936, y2: 106, stroke: "grid", "stroke-width": 2 });
        d.runs.forEach((r, i) => {
          const o = i + 1 < s ? 1 : i + 1 === s ? sub(k, 0.4, 0.8) : s >= 4 ? 1 : 0;
          if (o <= 0) return;
          const y = 142 + i * 40;
          T(gt, 626, y, `${i + 1}. ${r.name}${r.cut ? "（切割）" : "（不切割）"}`, { size: 20, opacity: o });
          T(gt, 806, y, result(r), { size: 20, fill: r.defl ? "key" : "aux", weight: 600, opacity: o });
        });
      }
      // 第 6 步：i–t 图象，换下记录表
      if (gen > 0){
        const ox = 640, oy = 165, W = 280, A0 = 62, gp = S(g, "g", { opacity: gen });
        arrow(gp, ox - 8, oy, ox + W + 16, oy, "ink", 2.2);
        arrow(gp, ox, oy + A0 + 16, ox, oy - A0 - 22, "ink", 2.2);
        T(gp, ox + W + 14, oy + 24, "`t`", { size: 20, anchor: "middle" });
        T(gp, ox - 12, oy - A0 - 14, "`i`", { size: 20, anchor: "end" });
        T(gp, ox - 8, oy + 22, "`O`", { size: 18, anchor: "end" });
        const n = Math.max(2, Math.round(alpha / 4)), pts = [];
        for (let i = 0; i <= n; i++){ const a = alpha * i / n; pts.push([ox + W * a / 810, oy - A0 * Math.sin(geo.rad(a))]); }
        if (alpha > 0){ S(gp, "polyline", { points: pts.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), fill: "none", stroke: "main", "stroke-width": 3.4, "stroke-linejoin": "round" });
          dot(gp, pts[pts.length - 1], { r: 5.5, color: "key" }); }
        T(gp, ox + W / 2, oy + A0 + 46, "电流方向周期性改变：交流电", { size: 19, anchor: "middle", fill: "main", weight: 600, opacity: sub(a5, 0.6, 1) });
      }

      // ---------- 右栏：产生感应电流的条件 ----------
      if (a4 > 0){
        const gc = S(g, "g", { opacity: a4 }), r = d.runs[0], y0 = 292;
        S(gc, "rect", { x: 612, y: y0, width: 326, height: 196, rx: 10, fill: "soft" });
        S(gc, "rect", { x: 612, y: y0, width: 6, height: 196, fill: "ok" });
        T(gc, 632, y0 + 36, "产生感应电流的条件", { size: 21, fill: "ok", weight: 600, halo: false });
        const conds = [["① 闭合电路", d.closed], ["② 一部分导体在磁场中", true], ["③ 做切割磁感线运动", r.cut]];
        conds.forEach((c, i) => {
          const o = sub(a4, 0.15 + i * 0.2, 0.4 + i * 0.2), y = y0 + 76 + i * 36;
          T(gc, 632, y, c[0], { size: 19, halo: false, opacity: o });
          T(gc, 916, y, c[1] ? "✓" : "✗", { size: 21, anchor: "middle", fill: c[1] ? "ok" : "key", weight: 700, halo: false, opacity: o * ex });
        });
        T(gc, 632, y0 + 178, `第 1 次（${r.name}）：${r.defl ? "有" : "没有"}感应电流`, { size: 18, fill: r.defl ? "key" : "aux", halo: false, opacity: sub(a4, 0.8, 1) * ex });
      }
      if (a6 > 0) T(g, 480, 560, "发电机：机械能 → 电能", { size: 28, anchor: "middle", fill: "ok", weight: 600, opacity: a6 });
    }
  };
})());
