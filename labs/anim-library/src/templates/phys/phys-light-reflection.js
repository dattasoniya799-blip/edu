/* 光的反射定律：入射光线、法线、反射光线；反射角等于入射角；三线共面；光路可逆；镜面反射与漫反射 */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, lerp, num, geo, seg, poly, dot, angleMark, pulse } = JY;
  const O = [390, 440], L = 270, BX0 = 110, BX1 = 670, BY0 = 96, MX0 = 90, MX1 = 690, CX = 712;
  const rad = geo.rad;

  /* 光线：从 a 射向 b，中间画一个箭头表示传播方向 */
  function ray(g, a, b, o = {}){
    const t = o.progress == null ? 1 : clamp(o.progress, 0, 1); if (t <= 0) return;
    const e = geo.lerp(a, b, t), col = o.color || "key", gg = S(g, "g", { opacity: o.opacity });
    seg(gg, a, e, { color: col, width: o.width || 3, dash: o.dash });
    const at = o.at == null ? 0.5 : o.at;
    if (t >= at + 0.04){
      const u = geo.unit(geo.sub(b, a)), v = [-u[1], u[0]], m = geo.lerp(a, b, at), h = 9;
      poly(gg, [[m[0] + u[0] * h, m[1] + u[1] * h], [m[0] - u[0] * h + v[0] * h * 0.7, m[1] - u[1] * h + v[1] * h * 0.7], [m[0] - u[0] * h - v[0] * h * 0.7, m[1] - u[1] * h - v[1] * h * 0.7]], { fill: col, stroke: col, width: 1.5 });
    }
  }
  /* 平面镜：一条线，背面画短斜线 */
  function mirror(g, x0, x1, y, o = {}){
    const gg = S(g, "g", { opacity: o.opacity });
    seg(gg, [x0, y], [x1, y], { width: 3.2 });
    for (let x = x0 + 8; x <= x1; x += 14) seg(gg, [x, y + 2], [x - 10, y + 13], { width: 1.6 });
  }
  function build(P){
    const i = P.i, s = Math.sin(rad(i)), c = Math.cos(rad(i)), zero = i < 0.5;
    const A = [O[0] - L * s, O[1] - L * c], B = [O[0] + L * s, O[1] - L * c];
    // 垂直入射时入射、反射光线和法线重合：左右各错开一点画，免得叠在一起
    const off = zero ? 6 : 0;
    return { i, zero, A: [A[0] - off, A[1]], OA: [O[0] - off, O[1]], B: [B[0] + off, B[1]], OB: [O[0] + off, O[1]], N: [O[0], BY0 + 30] };
  }
  /* 线段 p1p2 与 q1q2 是否相交 */
  function cross(p1, p2, q1, q2){
    const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    return d(p1, p2, q1) * d(p1, p2, q2) < 0 && d(q1, q2, p1) * d(q1, q2, p2) < 0;
  }
  /* 粗糙表面：5 个倾斜的小镜面（倾角正值向右倾），保证每条反射光都朝上射出，且入射光、反射光都不被别处的凸起挡住 */
  const Y6 = 430, XS = [300, 390, 480, 570, 660], LR = 228, HW = 36;
  function rough(i){
    const lo0 = (-74 - i) / 2, hi0 = (74 - i) / 2, fr = [0.15, 0.9, 0.4, 1, 0.05, 0.65], si = Math.sin(rad(i)), ci = Math.cos(rad(i));
    let A = 34;
    for (let it = 0; it < 14; it++){
      const lo = Math.max(-A, lo0), hi = Math.min(A, hi0), ph = XS.map((x, j) => lo + (hi - lo) * fr[j]);
      const pts = [[140, Y6]];
      ph.forEach((f, j) => { const c = Math.cos(rad(f)), s = Math.sin(rad(f)); pts.push([XS[j] - HW * c, Y6 - HW * s], [XS[j] + HW * c, Y6 + HW * s]); });
      pts.push([820, Y6]);
      const rays = ph.map((f, j) => { const n = [Math.sin(rad(f)), -Math.cos(rad(f))], din = [si, ci], dout = geo.sub(din, geo.mul(n, 2 * geo.dot(din, n))), H = [XS[j], Y6];
        return { H, n, S0: [H[0] - LR * si, H[1] - LR * ci], E: [H[0] + dout[0] * LR, H[1] + dout[1] * LR], dout }; });
      const blocked = rays.some(r => { const a = geo.lerp(r.S0, r.H, 0.985), b = geo.lerp(r.H, r.E, 0.015);
        for (let q = 0; q + 1 < pts.length; q++) if (cross(r.S0, a, pts[q], pts[q + 1]) || cross(b, r.E, pts[q], pts[q + 1])) return true; return false; });
      if (!blocked || it === 13) return { pts, rays };
      A *= 0.8;
    }
  }

  return {
    id: "phys-light-reflection", subject: "物理", module: "光现象", title: "光的反射定律",
    desc: "给出入射角和反射面（镜面 / 粗糙面），在纸板上依次画出入射光线、法线、反射光线，说明反射角等于入射角、三线共面、光路可逆，最后对比镜面反射与漫反射。讲光的反射规律或作反射光路图时用。",
    kps: ["光的反射定律", "入射角与反射角", "光路可逆", "镜面反射和漫反射"],
    params: [
      { key: "i", label: "入射角", min: 0, max: 80, step: 5, unit: "°" },
      { key: "surface", label: "反射面", values: ["mirror", "rough"], names: ["镜面（光滑）", "粗糙面"] } ],
    presets: [
      { name: "入射角 40°", p: { i: 40, surface: "mirror" } },
      { name: "粗糙面：漫反射", p: { i: 50, surface: "rough" } },
      { name: "垂直入射", p: { i: 0, surface: "mirror" } },
      { name: "入射角较小（15°）", p: { i: 15, surface: "mirror" } },
      { name: "入射角很大（80°）", p: { i: 80, surface: "rough" } } ],
    stepNames: ["入射光线", "法线", "反射光线", "反射角与入射角", "三线共面", "光路可逆", "镜面与漫反射"],
    dur: [1300, 1100, 1300, 1400, 1800, 1500, 1800],
    caption(P, s){
      const i = num(P.i), z = P.i < 0.5, rough = P.surface === "rough";
      switch (s){
        case 0: return `一束光射到平面镜上的 <i>O</i> 点，这束光叫<b>入射光线</b>，<i>O</i> 叫入射点。${rough ? "先用平面镜找出反射的规律。" : ""}`;
        case 1: return `过入射点 <i>O</i> 作垂直于镜面的直线 <i>ON</i>，叫<b>法线</b>（画成虚线）。入射光线与法线的夹角叫入射角。`;
        case 2: return z ? `光垂直射到镜面上，反射光线<b>沿原路返回</b>。反射光线与法线的夹角叫反射角。` : `光被镜面反射，射向法线的另一侧，这就是<b>反射光线</b>。反射光线与法线的夹角叫反射角。`;
        case 3: return z ? `垂直入射时入射角 <i>i</i> = 0°，反射角 <i>r</i> = 0°，<b>反射角等于入射角</b>。` : `量一量：入射角 <i>i</i> = ${i}°，反射角 <i>r</i> = ${i}°，<b>反射角等于入射角</b>。入射角增大，反射角也随之增大。`;
        case 4: return z ? `垂直入射时三条线重合在法线上。一般情况下，反射光线、入射光线和法线<b>在同一平面内</b>，两线分居法线两侧。`
          : `把纸板 <i>F</i> 向后折，上面就看不到反射光线了：反射光线、入射光线和法线<b>在同一平面内</b>，两线分居法线两侧。`;
        case 5: return `让光逆着原来的反射光线射到 <i>O</i> 点，它就逆着原来的入射光线射出：在反射现象中，<b>光路是可逆的</b>。`;
        default: return rough ? `粗糙表面上各处的法线方向不同，每条光线都遵守反射定律，反射光却射向各个方向，这是<b>漫反射</b>。`
          : `平行光射到光滑的镜面上，反射后仍然平行，这是<b>镜面反射</b>。镜面反射和漫反射都遵守反射定律。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), { A, B, N, zero } = d;
      T(g, 24, 38, "光的反射定律", { size: 27, fill: "main", weight: 600, halo: false });
      const a6 = vis(s, k, 6), oldOp = 1 - sub(a6, 0, 0.35);
      if (oldOp > 0){
        const og = S(g, "g", { opacity: oldOp < 1 ? oldOp : null });
        const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
        // 纸板 E、F：第 5 步折过去，第 6 步折回来
        const fold = s === 4 ? ease(sub(a4, 0.05, 0.45)) : s === 5 ? 1 - ease(sub(a5, 0, 0.3)) : 0, th = rad(68) * fold;
        const w = (BX1 - O[0]) * Math.cos(th), dt = 26 * Math.sin(th), db = 8 * Math.sin(th);
        S(og, "rect", { x: BX0, y: BY0, width: O[0] - BX0, height: O[1] - BY0, fill: "soft", stroke: "aux", "stroke-width": 1.4 });
        poly(og, [[O[0], BY0], [O[0] + w, BY0 + dt], [O[0] + w, O[1] - db], [O[0], O[1]]], { fill: fold > 0 ? "grid" : "soft", stroke: "aux", width: 1.4 });
        T(og, BX0 + 16, BY0 + 30, "`E`", { size: 20, fill: "aux", halo: false });
        if (w > 40) T(og, O[0] + w - 16, BY0 + dt + 30, "`F`", { size: 20, fill: "aux", anchor: "end", halo: false });
        mirror(og, MX0, MX1, O[1]);
        T(og, MX0 + 2, O[1] + 40, "平面镜", { size: 18, fill: "aux" });
        // 法线
        if (a1 > 0){
          seg(og, O, N, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0, 0.6)) });
          const lo = sub(a1, 0.5, 1);
          T(og, N[0], N[1] - 10, "`N`", { size: 20, anchor: "middle", fill: "aux", opacity: lo });
          T(og, N[0] + 14, N[1] + 36, "法线", { size: 18, fill: "aux", opacity: lo });
          if (!zero){ const q = 14; poly(og, [[O[0], O[1] - q], [O[0] + q, O[1] - q], [O[0] + q, O[1]]], { close: false, stroke: "aux", width: 1.6, opacity: lo }); }
        }
        // 入射光线
        ray(og, A, d.OA, { progress: ease(a0) });
        // 反射光线：纸板折过去时看不见
        const seeB = zero ? 1 : 1 - fold;
        if (a2 > 0 && seeB > 0.02) ray(og, d.OB, B, { progress: ease(a2), opacity: seeB < 1 ? seeB : null });
        // 光线名称
        const lab = (P1, P2, txt, side, op) => {   // 写在光线旁边：side=1 靠法线一侧
          const u = geo.unit(geo.sub(P2, P1)), m = geo.lerp(P1, P2, 0.2);
          let v = [-u[1], u[0]]; if ((v[0] * (O[0] - m[0]) > 0) !== (side > 0)) v = [-v[0], -v[1]];
          const p = [m[0] + v[0] * 22, m[1] + v[1] * 22 + 6];
          T(og, p[0], p[1], txt, { size: 18, anchor: Math.abs(v[0]) < 0.3 ? "middle" : v[0] > 0 ? "start" : "end", fill: "key", opacity: op });
        };
        const inSide = P.i >= 45 ? 1 : -1;
        if (zero){
          T(og, A[0] - 12, A[1] + 26, "入射光线", { size: 18, anchor: "end", fill: "key", opacity: sub(a0, 0.6, 1) });
          if (a2 > 0) T(og, B[0] + 12, B[1] + 56, "反射光线", { size: 18, fill: "key", opacity: sub(a2, 0.6, 1) * seeB });
        } else {
          lab(A, O, "入射光线", inSide, sub(a0, 0.6, 1));
          if (a2 > 0) lab(B, O, "反射光线", inSide, sub(a2, 0.6, 1) * seeB);
        }
        T(og, O[0], O[1] + 34, "`O`", { size: 20, anchor: "middle", opacity: a0 });
        // 角
        if (a3 > 0 && !zero){
          const r0 = 62, lr = clamp(14 / (2 * Math.sin(rad(P.i) / 2)), 84, 170);
          angleMark(og, A, O, N, { r: r0, color: "main", fill: "mainS", progress: sub(a3, 0, 0.45) });
          if (seeB > 0.02) angleMark(og, N, O, B, { r: r0, color: "ok", fill: "okS", progress: sub(a3, 0.3, 0.75), opacity: seeB < 1 ? seeB : null });
          const mi = [-Math.sin(rad(P.i / 2)), -Math.cos(rad(P.i / 2))];
          T(og, O[0] + mi[0] * lr, O[1] + mi[1] * lr + 7, "`i`", { size: 21, anchor: "middle", fill: "main", weight: 600, opacity: sub(a3, 0.3, 0.6) });
          T(og, O[0] - mi[0] * lr, O[1] + mi[1] * lr + 7, "`r`", { size: 21, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a3, 0.6, 0.9) * seeB });
        }
        // 右侧读数与结论
        let cy = 140; const line = (txt, o) => { T(og, CX, cy, txt, { size: 21, halo: false, ...o }); cy += 38; };
        if (a3 > 0){
          line("入射角 `i` = " + num(P.i) + "°", { fill: "main", opacity: sub(a3, 0.2, 0.5) });
          line("反射角 `r` = " + num(P.i) + "°", { fill: "ok", opacity: sub(a3, 0.5, 0.8) });
          T(og, O[0], 552, "反射角 = 入射角", { size: 27, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.7, 1) });
        }
        cy += 14;
        if (a4 > 0){
          if (!zero){ line("纸板 `F` 向后折，", { size: 19, opacity: sub(a4, 0.3, 0.55) }); line("看不到反射光线", { size: 19, opacity: sub(a4, 0.35, 0.6) }); }
          line("三线在同一平面内", { fill: "key", weight: 600, opacity: sub(a4, 0.55, 0.8) });
          line("两线分居法线两侧", { fill: "key", weight: 600, opacity: sub(a4, 0.75, 1) });
        }
        if (a5 > 0){
          cy += 10;
          line("光路可逆", { fill: "alt", weight: 600, size: 24, opacity: sub(a5, 0.75, 1) });
          // 逆着反射光线射入，沿入射光线射出：绕 O 向外偏一点画，免得和原来的光线叠在一起
          const j = rad(P.i + 3.5), Bq = [O[0] + L * Math.sin(j), O[1] - L * Math.cos(j)], Aq = [O[0] - L * Math.sin(j), O[1] - L * Math.cos(j)];
          let r1 = [Bq, O], r2 = [O, Aq];
          if (zero){ r1 = [[O[0] + 20, B[1]], [O[0] + 20, O[1]]]; r2 = [[O[0] - 20, O[1]], [O[0] - 20, A[1]]]; }
          ray(og, r1[0], r1[1], { color: "alt", width: 2.6, dash: "10 6", at: 0.35, progress: ease(sub(a5, 0.2, 0.5)) });
          ray(og, r2[0], r2[1], { color: "alt", width: 2.6, dash: "10 6", at: 0.65, progress: ease(sub(a5, 0.5, 0.8)) });
        }
        dot(og, O, { r: 4.5, opacity: a0 });
        if (s === 3) pulse(og, O, a3, "key", 10);
      }
      // 第 7 步：镜面反射 / 漫反射
      if (a6 > 0){
        const ng = S(g, "g", { opacity: sub(a6, 0.25, 0.5) }), isRough = P.surface === "rough", y0 = Y6, Lr = LR, xs = XS;
        const si = Math.sin(rad(P.i)), ci = Math.cos(rad(P.i)), pr = ease(sub(a6, 0.4, 0.75)), pr2 = ease(sub(a6, 0.6, 1));
        T(ng, 480, 104, isRough ? "漫反射" : "镜面反射", { size: 27, anchor: "middle", fill: "key", weight: 600, halo: false });
        if (!isRough){
          mirror(ng, 140, 820, y0);
          xs.forEach((x, j) => {
            const off = P.i < 0.5 ? 6 : 0;
            ray(ng, [x - Lr * si - off, y0 - Lr * ci], [x - off, y0], { progress: pr, width: 2.6 });
            ray(ng, [x + off, y0], [x + Lr * si + off, y0 - Lr * ci], { progress: pr2, width: 2.6 });
          });
          T(ng, 480, 500, "平行光射到镜面上，反射光仍然平行", { size: 22, anchor: "middle", halo: false, opacity: sub(a6, 0.8, 1) });
        } else {
          const { pts, rays } = rough(P.i);
          poly(ng, [...pts, [820, Y6 + 26], [140, Y6 + 26]], { fill: "soft", stroke: "none" });
          poly(ng, pts, { close: false, width: 3 });
          rays.forEach(r => {
            seg(ng, r.H, geo.add(r.H, geo.mul(r.n, 64)), { color: "aux", width: 1.8, dash: "6 5", opacity: sub(a6, 0.5, 0.7) });
            ray(ng, r.S0, r.H, { progress: pr, width: 2.6 });
            ray(ng, r.H, r.E, { progress: pr2, width: 2.6 });
          });
          T(ng, 480, 500, "每条光线都遵守反射定律，但各处法线方向不同", { size: 22, anchor: "middle", halo: false, opacity: sub(a6, 0.8, 1) });
          T(ng, 480, 534, "反射光射向各个方向", { size: 22, anchor: "middle", halo: false, fill: "key", weight: 600, opacity: sub(a6, 0.85, 1) });
        }
      }
    }
  };
})());
