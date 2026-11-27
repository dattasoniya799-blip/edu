/* 光的折射：入射光线、法线、折射光线；空气中的角较大；垂直入射方向不变；应用：看水中的鱼变浅 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, lerp, num, geo, seg, poly, dot, angleMark, pulse } = JY;
  const O = [380, 300], L = 200, NL = 235, X0 = 50, X1 = 690, YB = 540, CX = 716;
  const rad = geo.rad, deg = geo.deg;
  const N = { air: 1, water: 1.33, glass: 1.5 }, NAME = { air: "空气", water: "水", glass: "玻璃" };
  const DIRS = { "air-water": ["air", "water"], "water-air": ["water", "air"], "air-glass": ["air", "glass"] };

  function ray(g, a, b, o = {}){
    const t = o.progress == null ? 1 : clamp(o.progress, 0, 1); if (t <= 0) return;
    const e = geo.lerp(a, b, t), col = o.color || "key", gg = S(g, "g", { opacity: o.opacity });
    seg(gg, a, e, { color: col, width: o.width || 3, dash: o.dash });
    const at = o.at == null ? 0.5 : o.at;
    if (o.arrow !== false && t >= at + 0.04){
      const u = geo.unit(geo.sub(b, a)), v = [-u[1], u[0]], m = geo.lerp(a, b, at), h = 9;
      poly(gg, [[m[0] + u[0] * h, m[1] + u[1] * h], [m[0] - u[0] * h + v[0] * h * 0.7, m[1] - u[1] * h + v[1] * h * 0.7], [m[0] - u[0] * h - v[0] * h * 0.7, m[1] - u[1] * h - v[1] * h * 0.7]], { fill: col, stroke: col, width: 1.5 });
    }
  }
  function eye(g, c, dir, o = {}){
    const ang = deg(Math.atan2(dir[1], dir[0])), gg = S(g, "g", { opacity: o.opacity, transform: `translate(${c[0]} ${c[1]}) rotate(${ang})` });
    S(gg, "path", { d: "M-22 0 Q0 -17 20 0 Q0 17 -22 0 Z", fill: "bg", stroke: "ink", "stroke-width": 2.2 });
    S(gg, "circle", { cx: 6, cy: 0, r: 6.5, fill: "ink" });
  }
  function fish(g, c, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), dash = o.dash ? "6 4" : null;
    S(gg, "path", { d: `M${c[0] - 26} ${c[1]} L${c[0] - 44} ${c[1] - 12} L${c[0] - 44} ${c[1] + 12} Z`, fill: o.dash ? "none" : "obj", stroke: o.color || "ink", "stroke-width": 2, "stroke-dasharray": dash, "stroke-linejoin": "round" });
    S(gg, "ellipse", { cx: c[0], cy: c[1], rx: 28, ry: 12, fill: o.dash ? "none" : "obj", stroke: o.color || "ink", "stroke-width": 2.2, "stroke-dasharray": dash });
    S(gg, "circle", { cx: c[0] + 15, cy: c[1] - 3, r: 2.6, fill: o.color || "ink" });
  }
  /* 折射角（度）；全反射时返回 NaN */
  const refr = (i, n1, n2) => { const s = n1 * Math.sin(rad(i)) / n2; return s > 1 ? NaN : deg(Math.asin(s)); };
  const angTxt = a => Math.abs(a - Math.round(a)) < 0.05 ? "= " + num(a, 0) + "°" : "≈ " + num(a, 0) + "°";
  function build(P){
    const [m1, m2] = DIRS[P.dir], i = P.i, r = refr(i, N[m1], N[m2]), up = m1 === "water";   // up：光从下往上走
    const sy = up ? 1 : -1;                         // 入射光线所在一侧（屏幕 y 方向）
    const A = [O[0] - L * Math.sin(rad(i)), O[1] + sy * L * Math.cos(rad(i))];
    const B = [O[0] + L * Math.sin(rad(r)), O[1] - sy * L * Math.cos(rad(r))];
    const airAng = m1 === "air" ? i : r;
    return { m1, m2, i, r, up, sy, A, B, airAng, lower: m1 === "air" ? m2 : m1 };
  }
  /* 应用：看水中的鱼。两条从鱼射出、进入空气后夹角 6° 的光线（一小束光）都进入眼睛，反向延长线交于像点 */
  function fishScene(airAng){
    const YS = 240, D = 200, n = N.water, ac = clamp(airAng, 25, 55);   // 斜着看：空气中的角取 25°~55°
    const as = [ac - 3, ac + 3], ws = as.map(a => deg(Math.asin(Math.sin(rad(a)) / n)));
    const wc = deg(Math.asin(Math.sin(rad(ac)) / n)), span = D * Math.tan(rad(wc)) + 175 * Math.sin(rad(ac));
    const Sf = [480 - span / 2, YS + D];
    const H = ws.map(w => [Sf[0] + D * Math.tan(rad(w)), YS]);
    const back = H.map((h, j) => [h[0] - Math.sin(rad(as[j])), YS + Math.cos(rad(as[j]))]);
    const Si = geo.inter(H[0], back[0], H[1], back[1]);
    const Hc = geo.mid(H[0], H[1]), E = [Hc[0] + 165 * Math.sin(rad(ac)), YS - 165 * Math.cos(rad(ac))];
    const ends = H.map((h, j) => { const u = [Math.sin(rad(as[j])), -Math.cos(rad(as[j]))], t = geo.dot(geo.sub(E, h), u) - 20; return geo.add(h, geo.mul(u, t)); });
    return { YS, Sf, H, ends, Si, E, ac };
  }

  return {
    id: "phys-light-refraction", subject: "物理", module: "光现象", title: "光的折射",
    desc: "给出入射角和传播方向（空气→水 / 水→空气 / 空气→玻璃），画出入射光线、法线、折射光线（折射角按真实折射率算），说明空气中的角较大、垂直入射方向不变，最后画看水中的鱼变浅的光路。讲折射规律或作折射光路图时用。",
    kps: ["光的折射规律", "折射角与入射角的大小关系", "垂直入射时传播方向不变", "看水中的物体变浅（虚像）"],
    params: [
      { key: "i", label: "入射角", min: 0, max: 80, step: 5, unit: "°" },
      { key: "dir", label: "传播方向", values: ["air-water", "water-air", "air-glass"], names: ["空气→水", "水→空气", "空气→玻璃"] } ],
    presets: [
      { name: "空气斜射入水", p: { i: 45, dir: "air-water" } },
      { name: "水斜射入空气", p: { i: 30, dir: "water-air" } },
      { name: "空气斜射入玻璃", p: { i: 60, dir: "air-glass" } },
      { name: "垂直入射", p: { i: 0, dir: "air-water" } },
      { name: "入射角很大（80°）", p: { i: 80, dir: "air-glass" } },
      { name: "填错的例子（水→空气，入射角 60°）", p: { i: 60, dir: "water-air" }, bad: true } ],
    validate(P){
      if (P.dir === "water-air" && P.i > 48) return `光从水射向空气时，入射角 ${num(P.i)}° 超过了约 48.8°，折射光线会消失（全反射，初中不讲）。请让入射角不大于 45°。`;
      return null;
    },
    stepNames: ["入射光线", "法线", "折射光线", "空气中角较大", "垂直入射", "应用：鱼变浅"],
    dur: [1300, 1100, 1400, 1500, 1500, 2400],
    caption(P, s){
      const d = build(P), n1 = NAME[d.m1], n2 = NAME[d.m2], z = P.i < 0.5, r = num(d.r, 0), into = d.m1 === "air";
      switch (s){
        case 0: return `光从${n1}${z ? "垂直" : "斜"}射入${n2}，射到两种介质分界面上的 <i>O</i> 点。这条光线叫<b>入射光线</b>。`;
        case 1: return `过 <i>O</i> 点作垂直于分界面的<b>法线</b>（虚线）。入射光线与法线的夹角叫入射角，<i>i</i> = ${num(P.i)}°。`;
        case 2: return z ? `光垂直射入${n2}，传播方向不变，折射光线沿着法线。折射光线与法线的夹角叫折射角。`
          : `光进入${n2}后传播方向发生<b>偏折</b>，这就是<b>折射光线</b>。折射光线与法线的夹角叫折射角。`;
        case 3: return z ? `入射角、折射角都是 0°。只要是斜射，空气中的那个角总是<b>较大</b>。`
          : into ? `<i>i</i> = ${num(P.i)}°，<i>r</i> 约 ${r}°，<i>r</i> &lt; <i>i</i>：光从空气斜射入${n2}，折射光线<b>偏向法线</b>，<b>空气中的角较大</b>。`
          : `<i>i</i> = ${num(P.i)}°，<i>r</i> 约 ${r}°，<i>r</i> &gt; <i>i</i>：光从水斜射入空气，折射光线<b>偏离法线</b>，<b>空气中的角较大</b>。`;
        case 4: return `光<b>垂直</b>射到分界面上时，传播方向<b>不变</b>，入射角和折射角都是 0°。`;
        default: return `鱼反射的光从水中斜射入空气，折射光线偏离法线。人眼逆着折射光线看去，看到的是鱼的<b>虚像</b>，位置比实际的<b>浅</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), { A, B, sy, i, r, up } = d, z = i < 0.5;
      T(g, 24, 38, "光的折射", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const oldOp = 1 - sub(a5, 0, 0.3);
      if (oldOp > 0){
        const og = S(g, "g", { opacity: oldOp < 1 ? oldOp : null });
        // 介质
        S(og, "rect", { x: X0, y: O[1], width: X1 - X0, height: YB - O[1], fill: d.lower === "water" ? "liquid" : "mainS" });
        seg(og, [X0, O[1]], [X1, O[1]], { width: 2.4 });
        if (d.lower === "glass") S(og, "rect", { x: X0, y: O[1], width: X1 - X0, height: YB - O[1], fill: "none", stroke: "ink", "stroke-width": 2.4 });
        T(og, X1 - 12, O[1] - 14, "空气", { size: 20, anchor: "end", fill: "aux" });
        T(og, X1 - 12, O[1] + 30, NAME[d.lower], { size: 20, anchor: "end", fill: "main", halo: false });
        // 法线
        if (a1 > 0){
          seg(og, [O[0], O[1] - NL], [O[0], O[1] + NL], { color: "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0, 0.6)) });
          T(og, O[0] + 12, O[1] - NL + 14, "法线", { size: 18, fill: "aux", opacity: sub(a1, 0.5, 1) });
        }
        // 垂直入射（第 5 步）
        if (a4 > 0){
          const F = [O[0], O[1] + sy * L], G = [O[0], O[1] - sy * L];
          ray(og, F, O, { color: "alt", progress: ease(sub(a4, 0, 0.45)), at: 0.35 });
          ray(og, O, G, { color: "alt", progress: ease(sub(a4, 0.4, 0.85)), at: 0.65 });
        }
        // 入射光线、折射光线
        ray(og, A, O, { progress: ease(a0) });
        if (a2 > 0) ray(og, O, B, { progress: ease(a2) });
        const lab = (far, txt, side, op) => {
          const u = geo.unit(geo.sub(far, O));
          if (Math.abs(u[0]) < 0.4) T(og, far[0] + side * 12, far[1] + 6, txt, { size: 18, anchor: side < 0 ? "end" : "start", fill: "key", opacity: op });
          else T(og, far[0] + u[0] * 10, far[1] + u[1] * 10 + 6, txt, { size: 18, anchor: u[0] < 0 ? "end" : "start", fill: "key", opacity: op });
        };
        lab(A, "入射光线", -1, sub(a0, 0.6, 1));
        if (a2 > 0) lab(B, "折射光线", 1, sub(a2, 0.6, 1));
        T(og, O[0] - 10, O[1] + (up ? -12 : 24), "`O`", { size: 20, anchor: "end", opacity: a0 });
        // 角
        if (a3 > 0 && !z){
          const Ni = [O[0], O[1] + sy * 100], Nr = [O[0], O[1] - sy * 100], r0 = 54;
          const lr = a => clamp(14 / (2 * Math.sin(rad(a) / 2)), 76, 150);
          angleMark(og, A, O, Ni, { r: r0, color: "main", fill: "mainS", progress: sub(a3, 0, 0.4) });
          angleMark(og, Nr, O, B, { r: r0, color: "ok", fill: "okS", progress: sub(a3, 0.25, 0.65) });
          T(og, O[0] - lr(i) * Math.sin(rad(i / 2)), O[1] + sy * lr(i) * Math.cos(rad(i / 2)) + 7, "`i`", { size: 21, anchor: "middle", fill: "main", weight: 600, opacity: sub(a3, 0.3, 0.5) });
          T(og, O[0] + lr(r) * Math.sin(rad(r / 2)), O[1] - sy * lr(r) * Math.cos(rad(r / 2)) + 7, "`r`", { size: 21, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a3, 0.55, 0.75) });
        }
        // 右侧读数与结论
        T(og, CX, 110, NAME[d.m1] + " → " + NAME[d.m2], { size: 24, weight: 600, halo: false, opacity: sub(a0, 0.3, 0.8) });
        if (a1 > 0) T(og, CX, 162, "入射角 `i` = " + num(i) + "°", { size: 21, fill: "main", halo: false, opacity: sub(a1, 0.6, 1) });
        if (a2 > 0) T(og, CX, 200, "折射角 `r` " + angTxt(r), { size: 21, fill: "ok", halo: false, opacity: sub(a2, 0.6, 1) });
        if (a3 > 0){
          if (!z){
            T(og, CX, 256, up ? "`r` > `i`" : "`r` < `i`", { size: 26, fill: "key", weight: 600, halo: false, opacity: sub(a3, 0.6, 0.85) });
            T(og, CX, 292, up ? "折射光线偏离法线" : "折射光线偏向法线", { size: 20, halo: false, opacity: sub(a3, 0.65, 0.9) });
          }
          T(og, CX, z ? 256 : 328, z ? "斜射时空气中的角较大" : "空气中的角较大", { size: 21, fill: "key", weight: 600, halo: false, opacity: sub(a3, 0.75, 1) });
        }
        if (a4 > 0){
          T(og, CX, 390, "垂直射入时", { size: 21, fill: "alt", weight: 600, halo: false, opacity: sub(a4, 0.6, 0.85) });
          T(og, CX, 424, "传播方向不变", { size: 21, fill: "alt", weight: 600, halo: false, opacity: sub(a4, 0.7, 1) });
        }
        dot(og, O, { r: 4.5, opacity: a0 });
        if (s === 2) pulse(og, O, a2, "key", 9);
      }
      // 应用：看水中的鱼
      if (a5 > 0){
        const f = fishScene(d.airAng), ng = S(g, "g", { opacity: sub(a5, 0.2, 0.4) }), { YS, Sf, H, ends, Si, E } = f;
        S(ng, "rect", { x: 40, y: YS, width: 880, height: 520 - YS, fill: "liquid" });
        seg(ng, [40, YS], [920, YS], { width: 2.4 });
        T(ng, 56, YS - 14, "空气", { size: 20, fill: "aux" });
        T(ng, 56, YS + 30, "水", { size: 20, fill: "main", halo: false });
        fish(ng, Sf);
        T(ng, Sf[0] - 8, Sf[1] + 42, "鱼的实际位置", { size: 18, anchor: "middle", halo: false });
        const p1 = ease(sub(a5, 0.35, 0.6)), p2 = ease(sub(a5, 0.55, 0.8)), p3 = sub(a5, 0.8, 1);
        H.forEach((h, j) => {
          seg(ng, [h[0], YS - 46], [h[0], YS + 46], { color: "aux", width: 1.6, dash: "5 5", opacity: sub(a5, 0.5, 0.6) });
          ray(ng, Sf, h, { progress: p1, width: 2.6, at: 0.45 });
          ray(ng, h, ends[j], { progress: p2, width: 2.6, at: 0.5 });
          seg(ng, h, Si, { color: "key", width: 1.8, dash: "6 5", progress: ease(p3) });
        });
        eye(ng, E, geo.sub(geo.mid(H[0], H[1]), E), { opacity: sub(a5, 0.5, 0.7) });
        fish(ng, Si, { dash: true, color: "key", opacity: p3 });
        T(ng, Si[0] - 52, Si[1] + 6, "看到的鱼（虚像）", { size: 18, anchor: "end", fill: "key", weight: 600, opacity: p3 });
        T(ng, 480, 560, "看到的鱼比实际位置浅", { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: p3 });
      }
    }
  };
})());
