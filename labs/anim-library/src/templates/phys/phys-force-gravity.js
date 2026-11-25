/* 重力 —— 斜面（倾角可为 0，即水平面）上的木块：重力竖直向下、重垂线、重心、G = mg、G–m 图象。
 * g 取 10 N/kg。重力箭头随 G 变长（同一套比例），G–m 图象按参数描点。 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, seg, dot, poly, arrow, angleMark, rightAngle, pulse, geo } = JY;
  const GY = 450, BX = 90, CX = 500, BW = 120, BH = 80, PLX = 584;     // 地面、斜面直角顶点 x、斜面底角顶点 x、木块宽高、重垂线 x
  const rad = d => d * Math.PI / 180;
  const arrowLen = G => 70 + 1.6 * G;                                 // 重力箭头长度（像素），随 G 增大；最短也能伸出木块和斜面
  const cw = c => /[⺀-￿]/.test(c) ? 1 : /[A-Z]/.test(c) ? 0.7 : /[a-z]/.test(c) ? 0.53 : /[0-9]/.test(c) ? 0.56 : c === " " ? 0.28 : /[.,:;°]/.test(c) ? 0.32 : 0.62;
  const estW = (str, size) => [...String(str).replace(/[`]/g, "")].reduce((w, c) => w + size * cw(c), 0) * 1.05;
  const segHit = (r, p, q, pad) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4) + 1;
    for (let i = 0; i <= n; i++){ const x = p[0] + (q[0] - p[0]) * i / n, y = p[1] + (q[1] - p[1]) * i / n;
      if (x > r[0] - pad && x < r[2] + pad && y > r[1] - pad && y < r[3] + pad) return true; } return false; };

  function build(P){
    const th = P.theta, t = Math.tan(rad(th)), c = Math.cos(rad(th)), s = Math.sin(rad(th));
    const B = [BX, GY], C = [CX, GY], A = [BX, GY - (CX - BX) * t];
    const u = [-c, -s], n = [s, -c];                                   // 沿斜面向上、垂直斜面向外（屏幕坐标）
    const Sm = th > 0 ? geo.mid(A, C) : [(BX + CX) / 2, GY];
    const at = (a, b) => [Sm[0] + u[0] * a + n[0] * b, Sm[1] + u[1] * a + n[1] * b];
    const corners = [at(-BW / 2, 0), at(BW / 2, 0), at(BW / 2, BH), at(-BW / 2, BH)];
    const O = at(0, BH / 2), G = P.m * 10, L = arrowLen(G), tip = [O[0], O[1] + L];
    // 重力标注找空位：不压斜面、地面、木块的边和“垂直于斜面”的虚线
    const segs = [[[40, GY], [630, GY]], ...corners.map((p, i) => [p, corners[(i + 1) % 4]])];
    const rects = [[40, GY - 2, 630, GY + 16], [20, 10, 330, 84]];
    if (th > 0){ segs.push([A, C]); const pe = [O[0] + n[0] * 120, O[1] + n[1] * 120]; segs.push([O, pe]); rects.push([pe[0] + 4, pe[1] - 22, pe[0] + 104, pe[1] + 4], th >= 20 ? [C[0] - 110, C[1] - 46, C[0] - 40, C[1]] : [C[0] - 120, GY - 96 * Math.tan(rad(th)) - 28, C[0] - 72, GY - 96 * Math.tan(rad(th)) - 2]); }
    const text = "`G` = " + num(G) + " N", w = estW(text, 22), cands = [];
    for (let y = tip[1] - 8; y > O[1] + 16; y -= 12){ cands.push({ x: O[0] + 12, y, anchor: "start" }, { x: O[0] - 12, y, anchor: "end" }); }
    cands.push({ x: O[0], y: tip[1] + 26, anchor: "middle" });
    const rectOf = c => { const x0 = c.anchor === "start" ? c.x : c.anchor === "end" ? c.x - w : c.x - w / 2; return [x0, c.y - 17, x0 + w, c.y + 5]; };
    const okR = r => r[0] >= 24 && r[2] <= 640 && r[1] >= 56 && r[3] <= 584 && !rects.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]) && !segs.some(([p, q]) => segHit(r, p, q, 3));
    const lab = cands.find(c => okR(rectOf(c))) || cands.find(c => { const r = rectOf(c); return r[3] <= 584 && r[0] >= 24; }) || cands[0];
    return { th, A, B, C, u, n, corners, O, G, L, tip, lab };
  }

  return {
    id: "phys-force-gravity", subject: "物理", module: "力", title: "重力",
    desc: "斜面（倾角可取 0，即水平面）上放一个木块，依次讲重力方向竖直向下（不是垂直斜面）、重垂线、重心、G = mg 的计算和 G–m 图象。给出质量和斜面倾角。",
    kps: ["重力的方向：竖直向下", "重垂线的应用", "重心", "重力的大小 G = mg", "G–m 图象"],
    params: [
      { key: "m", label: "质量", min: 0.2, max: 5, step: 0.1, unit: "kg" },
      { key: "theta", label: "支持面的倾角", min: 0, max: 40, step: 5, unit: "°" } ],
    presets: [
      { name: "斜面上的木块", p: { m: 2.5, theta: 30 } },
      { name: "水平面上的木块", p: { m: 2, theta: 0 } },
      { name: "很陡的斜面", p: { m: 4, theta: 40 } },
      { name: "质量很小（0.2 kg）", p: { m: 0.2, theta: 15 } },
      { name: "质量 5 kg", p: { m: 5, theta: 20 } } ],
    stepNames: ["物体与斜面", "竖直向下", "重垂线", "重心", "G = mg", "G–m 图象"],
    caption(P, s){
      const m = num(P.m), G = num(P.m * 10), flat = P.theta === 0;
      switch (s){
        case 0: return `质量 <i>m</i> = ${m} kg 的木块静止在${flat ? "水平面" : `倾角 ${num(P.theta)}° 的斜面`}上。它受到的重力朝哪个方向？`;
        case 1: return flat ? `重力的方向总是<b>竖直向下</b>。在水平面上，竖直向下恰好与支持面垂直。`
          : `重力的方向总是<b>竖直向下</b>，放在斜面上也一样，并不是“垂直于斜面向下”。`;
        case 2: return `用细线挂一个重锤，静止时细线沿竖直方向，这就是<b>重垂线</b>。用它可以检查墙是否竖直、画是否挂正。`;
        case 3: return `重力的作用点叫<b>重心</b>。质地均匀、外形规则的物体，重心在它的几何中心（对角线的交点）。`;
        case 4: return `物体所受重力与质量成正比：<b><i>G</i> = <i>mg</i></b> = ${m} kg × 10 N/kg = <b>${G} N</b>。`;
        default: return `<b><i>G</i>–<i>m</i> 图象是一条过原点的直线</b>：重力与质量成正比，比值 <i>g</i> = 10 N/kg。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { th, A, B, C, n, corners, O, G, L, tip } = b;
      T(g, 24, 38, "重力", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 76, "`m` = " + num(P.m) + " kg" + (th > 0 ? "，斜面倾角 " + num(th) + "°" : "，水平面"), { size: 20, opacity: sub(a0, 0, 0.4), halo: false });

      // 第 1 步：地面、斜面、木块
      const fg = S(g, "g", { opacity: sub(a0, 0, 0.5) });
      S(fg, "line", { x1: 40, y1: GY, x2: 630, y2: GY, stroke: "ink", "stroke-width": 2.6 });
      for (let x = 50; x <= 626; x += 18) S(fg, "line", { x1: x, y1: GY + 2, x2: x - 10, y2: GY + 13, stroke: "aux", "stroke-width": 1.6 });
      if (th > 0){
        poly(fg, [A, B, C], { fill: "soft", stroke: "ink" });
        if (th >= 20) angleMark(fg, A, C, [C[0] - 60, C[1]], { r: 42, color: "aux", label: num(th) + "°", labelR: 66 });
        else { angleMark(fg, A, C, [C[0] - 60, C[1]], { r: 64, color: "aux" });
          const lx = C[0] - 96; T(fg, lx, GY - (C[0] - lx) * Math.tan(rad(th)) - 9, num(th) + "°", { size: 17, anchor: "middle", fill: "aux" }); }
      }
      const bo = easeOut(sub(a0, 0.3, 1));
      if (bo > 0) poly(g, corners, { fill: "obj", stroke: "ink", opacity: bo });

      // 第 2 步：重力竖直向下（与“垂直斜面”对比）
      if (a1 > 0){
        if (th > 0){
          const pe = [O[0] + n[0] * 120, O[1] + n[1] * 120], pa = sub(a1, 0.55, 1);
          seg(g, O, pe, { color: "aux", width: 2.2, dash: true, progress: ease(pa) });
          // 另一侧也延长一段，表明是“垂直于斜面”的方向
          T(g, pe[0] + 8, pe[1] - 4, "垂直于斜面", { size: 18, fill: "aux", opacity: sub(a1, 0.8, 1) });
        }
        const t = ease(sub(a1, 0, 0.55)), e = [O[0], O[1] + L * t];
        if (t > 0.05) arrow(g, O[0], O[1], e[0], e[1], "key", 4, { head: Math.min(14, L * t * 0.5) });
        if (s === 1) pulse(g, tip, sub(k, 0.5, 1), "key", 6);
      }
      // 重力的标注：第 2 步只写 G，第 5 步写上数值
      if (a1 > 0){
        const txt = a4 > 0 ? "`G` = " + num(G) + " N" : "`G`", lb = b.lab;
        T(g, lb.x, lb.y, txt, { size: 22, fill: "key", weight: 600, anchor: lb.anchor, opacity: sub(a1, 0.4, 0.8) });
      }

      // 第 3 步：重垂线
      if (a2 > 0){
        const gg = S(g, "g", { opacity: sub(a2, 0, 0.3) }), top = 120, bob = 372;
        S(gg, "line", { x1: PLX - 28, y1: top, x2: PLX + 28, y2: top, stroke: "ink", "stroke-width": 2.6 });
        for (let x = PLX - 22; x <= PLX + 28; x += 12) S(gg, "line", { x1: x, y1: top - 2, x2: x - 8, y2: top - 10, stroke: "aux", "stroke-width": 1.6 });
        const sl = ease(sub(a2, 0, 0.6)), yb = top + (bob - top) * sl;
        S(g, "line", { x1: PLX, y1: top, x2: PLX, y2: yb, stroke: "ink", "stroke-width": 1.8 });
        S(g, "polygon", { points: `${PLX - 11},${yb} ${PLX + 11},${yb} ${PLX},${yb + 30}`, fill: "obj", stroke: "ink", "stroke-width": 2, "stroke-linejoin": "round", opacity: sub(a2, 0, 0.3) });
        const ga = sub(a2, 0.6, 1);
        if (ga > 0){
          seg(g, [PLX, bob + 34], [PLX, GY], { color: "aux", width: 2, dash: "5 5", opacity: ga });
          rightAngle(g, [PLX + 40, GY], [PLX, GY], [PLX, GY - 40], { size: 14, opacity: ga });
          T(g, PLX - 12, 214, "重垂线", { size: 19, anchor: "end", opacity: ga });
        }
      }

      // 第 4 步：重心
      if (a3 > 0){
        seg(g, corners[0], corners[2], { color: "aux", width: 1.8, dash: "6 5", progress: ease(sub(a3, 0, 0.5)) });
        seg(g, corners[1], corners[3], { color: "aux", width: 1.8, dash: "6 5", progress: ease(sub(a3, 0.2, 0.7)) });
        const Q = [O[0] + b.u[0] * (BW / 2 + 36) + n[0] * 26, O[1] + b.u[1] * (BW / 2 + 36) + n[1] * 26], la = sub(a3, 0.6, 1), dq = geo.unit(geo.sub(Q, O));
        seg(g, [O[0] + dq[0] * 8, O[1] + dq[1] * 8], [Q[0] - dq[0] * 24, Q[1] - dq[1] * 14], { color: "key", width: 1.6, opacity: la });
        T(g, Q[0], Q[1] + 6, "重心", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: la });
      }
      if (a0 > 0.5 && (a1 > 0 || a3 > 0)) dot(g, O, { r: a3 > 0 ? 5.5 : 4.5, color: "key" });
      if (s === 3) pulse(g, O, sub(k, 0.5, 1), "key", 7);

      // 第 5 步：G = mg
      if (a4 > 0){
        const x0 = 652;
        T(g, x0, 128, "`G` = `mg`", { size: 26, fill: "key", weight: 600, opacity: sub(a4, 0, 0.4), halo: false });
        T(g, x0 + 12, 166, "= " + num(P.m) + " kg × 10 N/kg", { size: 22, opacity: sub(a4, 0.3, 0.7), halo: false });
        T(g, x0 + 12, 202, "= " + num(G) + " N", { size: 22, fill: "key", weight: 600, opacity: sub(a4, 0.6, 1), halo: false });
      }
      // 第 6 步：G–m 图象
      if (a5 > 0){
        const gg = S(g, "g", { opacity: sub(a5, 0, 0.3) });
        const pl = JY.plane({ xmin: -0.6, xmax: 5.6, ymin: -6, ymax: 58, box: [692, 262, 910, 512], equal: false, tickX: 1, tickY: 10 });
        pl.axes(gg, { xName: "`m`/kg", yName: "`G`/N" });
        pl.plot(g, x => 10 * x, { from: 0, to: 5.2, color: "main", width: 3, progress: sub(a5, 0.2, 0.7) });
        const pa = sub(a5, 0.6, 1);
        if (pa > 0){
          pl.drop(g, P.m, G, { opacity: pa });
          pl.dot(g, P.m, G, { r: 6.5 * easeOut(pa), color: "key" });
          const px = pl.sx(P.m), py = pl.sy(G), lp = P.m < 0.8 ? [px + 24, py + 2, "start"] : P.m <= 3.5 ? [px + 12, py + 22, "start"] : [px - 10, py - 10, "end"];
          T(g, lp[0], lp[1], "(" + num(P.m) + ", " + num(G) + ")", { size: 17, anchor: lp[2], fill: "key", opacity: pa });
        }
        T(g, 700, 566, "`G`/`m` = 10 N/kg", { size: 21, fill: "main", weight: 600, opacity: pa, halo: false });
      }
    }
  };
})());
