/* 平面镜成像：反射光线的反向延长线交于像点；像与物等大、等距、连线垂直镜面；虚像；作图找对称点 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, lerp, num, geo, seg, poly, dot, labelPt, rightAngle, tick, pulse } = JY;
  const MX = 470, MY0 = 84, MY1 = 462, BY = 430;   // 镜面位置、物体底端高度

  function ray(g, a, b, o = {}){
    const t = o.progress == null ? 1 : clamp(o.progress, 0, 1); if (t <= 0) return;
    const e = geo.lerp(a, b, t), col = o.color || "key", gg = S(g, "g", { opacity: o.opacity });
    seg(gg, a, e, { color: col, width: o.width || 2.8, dash: o.dash });
    const at = o.at == null ? 0.5 : o.at;
    if (o.arrow !== false && t >= at + 0.04){
      const u = geo.unit(geo.sub(b, a)), v = [-u[1], u[0]], m = geo.lerp(a, b, at), h = 8.5;
      poly(gg, [[m[0] + u[0] * h, m[1] + u[1] * h], [m[0] - u[0] * h + v[0] * h * 0.7, m[1] - u[1] * h + v[1] * h * 0.7], [m[0] - u[0] * h - v[0] * h * 0.7, m[1] - u[1] * h - v[1] * h * 0.7]], { fill: col, stroke: col, width: 1.5 });
    }
  }
  /* 竖直的箭头（物体 / 像）：底端 b，顶端 a */
  function arrowObj(g, b, a, o = {}){
    const t = o.progress == null ? 1 : clamp(o.progress, 0, 1); if (t <= 0) return;
    const top = [a[0], lerp(b[1], a[1], t)], col = o.color || "main", gg = S(g, "g", { opacity: o.opacity });
    seg(gg, b, [top[0], top[1] + 8], { color: col, width: 3.4, dash: o.dash });
    poly(gg, [top, [top[0] - 8, top[1] + 15], [top[0] + 8, top[1] + 15]], { fill: o.dash ? "bg" : col, stroke: col, width: 2 });
  }
  /* 眼睛：朝向 dir */
  function eye(g, c, dir, o = {}){
    const ang = Math.atan2(dir[1], dir[0]) * 180 / Math.PI, gg = S(g, "g", { opacity: o.opacity, transform: `translate(${c[0]} ${c[1]}) rotate(${ang})` });
    S(gg, "path", { d: "M-22 0 Q0 -17 20 0 Q0 17 -22 0 Z", fill: "bg", stroke: "ink", "stroke-width": 2.2 });
    S(gg, "circle", { cx: 6, cy: 0, r: 6.5, fill: "ink" });
  }
  function build(P){
    const PX = Math.min(330 / P.d, 240 / P.h, 55);   // 每厘米像素：图尽量大，横竖同一比例
    const x = MX - P.d * PX, xi = MX + P.d * PX, yA = BY - P.h * PX;
    const A = [x, yA], B = [x, BY], A2 = [xi, yA], B2 = [xi, BY];
    // 从 A 射向镜面的两条光线：一条射向上方，一条射向下方（下面那条的反射光从 B 下面经过，不穿过物体）
    const P1 = [MX, yA - 60], P2 = [MX, Math.max(yA + 40, (BY + 26 + yA) / 2)];
    const refl = Pm => { const u = geo.unit(geo.sub(Pm, A)), r = [-u[0], u[1]];       // 竖直镜面：水平分量反向
      const tx = (Pm[0] - 70) / -r[0], ty = r[1] < 0 ? (Pm[1] - 64) / -r[1] : (505 - Pm[1]) / r[1]; const t = Math.min(tx, ty, 260); return [Pm[0] + r[0] * t, Pm[1] + r[1] * t]; };
    // 眼睛：在物体左上方；连接 A′ 与眼睛，交镜面于 O
    const E = [Math.max(70, x - 92), yA - 108];
    const O = geo.inter(A2, E, [MX, 0], [MX, 1]);
    return { A, B, A2, B2, P1, P2, R1: refl(P1), R2: refl(P2), E, O, M1: [MX, yA], M2: [MX, BY] };
  }

  return {
    id: "phys-light-mirror", subject: "物理", module: "光现象", title: "平面镜成像",
    desc: "给出物体到平面镜的距离和物体高度，画出物体上一点发出的光经镜面反射、反向延长线交于像点，说明像与物等大、等距、连线垂直镜面、成虚像，最后用对称法作像和光路。讲平面镜成像特点或作图题时用。",
    kps: ["平面镜成像的特点", "平面镜成虚像", "平面镜成像作图（对称法）", "利用平面镜成像作光路图"],
    params: [
      { key: "d", label: "物体到镜面的距离", min: 2, max: 10, step: 1, unit: "cm" },
      { key: "h", label: "物体高度", min: 2, max: 8, step: 1, unit: "cm" } ],
    presets: [
      { name: "物距 5 cm、高 4 cm", p: { d: 5, h: 4 } },
      { name: "物体离镜面较远", p: { d: 9, h: 5 } },
      { name: "物体靠近镜面", p: { d: 2, h: 6 } },
      { name: "高大的物体", p: { d: 6, h: 8 } },
      { name: "矮小的物体", p: { d: 4, h: 2 } } ],
    stepNames: ["物体与平面镜", "光的反射", "反向延长", "像的特点", "虚像", "作图方法"],
    dur: [1200, 1600, 1800, 1700, 1500, 2200],
    caption(P, s){
      const d = num(P.d), h = num(P.h);
      switch (s){
        case 0: return `物体 <i>AB</i> 竖直立在平面镜前，到镜面的距离是 ${d} cm，高 ${h} cm。镜子里的像在哪儿？`;
        case 1: return `从 <i>A</i> 点射向镜面的两条光线，在镜面上发生反射，每条都遵守<b>反射角等于入射角</b>。`;
        case 2: return `把两条反射光线<b>反向延长</b>（虚线），交于 <i>A</i>′，人眼觉得光是从 <i>A</i>′ 射来的。同理找到 <i>B</i>′，得到像 <i>A</i>′<i>B</i>′。`;
        case 3: return `像高 ${h} cm，与物<b>大小相等</b>；像和物到镜面的距离都是 ${d} cm，<b>距离相等</b>；对应点的连线与镜面<b>垂直</b>。`;
        case 4: return `在像的位置放一个光屏，屏上接收不到像。像是反射光线的反向延长线相交而成的，是<b>虚像</b>。`;
        default: return `作图找<b>对称点</b>：作 <i>A</i>、<i>B</i> 关于镜面的对称点，虚线连成像。连接 <i>A</i>′ 和眼睛交镜面于 <i>O</i>，<i>AO</i> 是入射光线，<i>O</i> 到眼睛是反射光线。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), { A, B, A2, B2, P1, P2, R1, R2, E, O, M1, M2 } = d;
      T(g, 24, 38, "平面镜成像", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const fadeRays = 1 - 0.65 * sub(a3, 0, 0.3) - 0.35 * sub(a5, 0, 0.3);   // 第 4 步起光线变淡，第 6 步去掉
      // 平面镜
      seg(g, [MX, MY0], [MX, MY1], { width: 3.4, progress: ease(sub(a0, 0, 0.5)) });
      for (let y = MY0 + 8; y <= MY1; y += 14) seg(g, [MX + 2, y], [MX + 13, y - 10], { width: 1.6, opacity: sub(a0, 0.3, 0.6) });
      T(g, MX + 20, MY0 + 8, "平面镜", { size: 18, fill: "aux", opacity: sub(a0, 0.4, 0.8) });
      // 物体
      arrowObj(g, B, A, { progress: ease(sub(a0, 0.3, 0.9)) });
      labelPt(g, A, "`A`", { dir: [-1, -0.25], dist: 19, opacity: sub(a0, 0.7, 1) });
      labelPt(g, B, "`B`", { dir: [-1, 0.2], dist: 19, opacity: sub(a0, 0.7, 1) });
      // 光的反射
      if (a1 > 0 && fadeRays > 0){
        const og = S(g, "g", { opacity: fadeRays < 1 ? fadeRays : null });
        [P1, P2].forEach((Pm, j) => seg(og, Pm, [Pm[0] - 46, Pm[1]], { color: "aux", width: 1.8, dash: "6 5", opacity: sub(a1, 0.3, 0.5) }));
        ray(og, A, P1, { progress: ease(sub(a1, 0, 0.35)) });
        ray(og, A, P2, { progress: ease(sub(a1, 0.1, 0.45)) });
        ray(og, P1, R1, { progress: ease(sub(a1, 0.5, 0.9)), at: 0.4 });
        ray(og, P2, R2, { progress: ease(sub(a1, 0.6, 1)), at: 0.4 });
        // 反向延长线
        if (a2 > 0){
          seg(og, P1, A2, { color: "key", width: 2, dash: "7 6", progress: ease(sub(a2, 0, 0.45)) });
          seg(og, P2, A2, { color: "key", width: 2, dash: "7 6", progress: ease(sub(a2, 0.1, 0.5)) });
        }
      }
      // 像
      if (a2 > 0){
        if (s === 2) pulse(g, A2, sub(a2, 0.45, 0.8), "key", 8);
        dot(g, A2, { r: 4.5, color: "key", opacity: sub(a2, 0.45, 0.55) });
        arrowObj(g, B2, A2, { dash: "8 6", progress: ease(sub(a2, 0.6, 1)), opacity: sub(a2, 0.55, 0.7) });
        labelPt(g, A2, "`A`′", { dir: [1, -0.25], dist: 25, opacity: sub(a2, 0.5, 0.7) });
        labelPt(g, B2, "`B`′", { dir: [1, 0.2], dist: 25, opacity: sub(a2, 0.8, 1) });
      }
      // 像的特点：对称、等距、等大
      if (a3 > 0){
        seg(g, A, A2, { color: "aux", width: 2, dash: true, progress: ease(sub(a3, 0, 0.35)) });
        seg(g, B, B2, { color: "aux", width: 2, dash: true, progress: ease(sub(a3, 0.05, 0.4)) });
        const ra = sub(a3, 0.3, 0.5);
        rightAngle(g, [MX, MY0], M1, A, { opacity: ra }); rightAngle(g, [MX, MY0], M2, B, { opacity: ra });
        tick(g, A, M1, 1, { opacity: ra, color: "ok" }); tick(g, M1, A2, 1, { opacity: ra, color: "ok" });
        tick(g, B, M2, 2, { opacity: ra, color: "ok" }); tick(g, M2, B2, 2, { opacity: ra, color: "ok" });
        // 尺寸（第 6 步淡出）
        const dm = sub(a3, 0.4, 0.75) * (1 - sub(a5, 0, 0.3));
        if (dm > 0){
          const yd = 474, gd = S(g, "g", { opacity: dm });
          [[B[0], MX], [MX, B2[0]]].forEach(([x0, x1]) => { seg(gd, [x0, yd - 6], [x0, yd + 6], { color: "ok", width: 1.6 }); seg(gd, [x1, yd - 6], [x1, yd + 6], { color: "ok", width: 1.6 }); seg(gd, [x0, yd], [x1, yd], { color: "ok", width: 1.6 }); });
          T(gd, (B[0] + MX) / 2, yd + 26, num(P.d) + " cm", { size: 18, anchor: "middle", fill: "ok" });
          T(gd, (MX + B2[0]) / 2, yd + 26, num(P.d) + " cm", { size: 18, anchor: "middle", fill: "ok" });
          T(gd, A[0] - 38, (A[1] + B[1]) / 2 + 6, num(P.h) + " cm", { size: 18, anchor: "end", fill: "ok" });
          T(gd, A2[0] + 38, (A2[1] + B2[1]) / 2 + 6, num(P.h) + " cm", { size: 18, fill: "ok" });
        }
        T(g, 480, 552, "等大　等距　连线垂直于镜面", { size: 26, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a3, 0.7, 1) * (1 - sub(a4, 0, 0.3)) });
      }
      // 虚像：光屏接不到
      if (a4 > 0){
        const sc = 1 - sub(a5, 0, 0.3);
        if (sc > 0){
          const gs = S(g, "g", { opacity: sc < 1 ? sc : null }), xs = A2[0], y0 = A2[1] - 34, y1 = BY + 14, mv = easeOut(sub(a4, 0, 0.5));
          S(gs, "rect", { x: xs - 6, y: lerp(y0 - 60, y0, mv), width: 12, height: y1 - y0, fill: "soft", "fill-opacity": 0.55, stroke: "ink", "stroke-width": 2, opacity: sub(a4, 0, 0.2) });
          T(gs, xs, y0 - 14, "光屏：接不到像", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.5, 0.8) });
        }
        T(g, 480, 552, "平面镜成的是虚像", { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.6, 1) * (1 - sub(a5, 0, 0.3)) });
      }
      // 作图：连接 A′ 与眼睛
      if (a5 > 0){
        eye(g, E, geo.sub(O, E), { opacity: sub(a5, 0.25, 0.45) });
        seg(g, A2, O, { color: "key", width: 2, dash: "7 6", progress: ease(sub(a5, 0.4, 0.6)) });
        ray(g, A, O, { progress: ease(sub(a5, 0.6, 0.8)) });
        ray(g, O, geo.lerp(O, E, 0.86), { progress: ease(sub(a5, 0.75, 0.95)) });
        dot(g, O, { r: 4, opacity: sub(a5, 0.6, 0.7) });
        labelPt(g, O, "`O`", { dir: [1, -0.9], dist: 22, opacity: sub(a5, 0.6, 0.8) });
        T(g, 480, 552, "像与物关于镜面对称", { size: 26, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a5, 0.8, 1) });
      }
      dot(g, A, { r: 4, opacity: a0 }); dot(g, B, { r: 4, opacity: a0 });
    }
  };
})());
