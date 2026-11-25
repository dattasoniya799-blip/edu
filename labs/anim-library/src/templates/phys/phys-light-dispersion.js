/* 光的色散与物体的颜色：三棱镜色散 / 色光的三原色 / 物体的颜色 三种情景 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, lerp, geo, seg, dot, poly, circle, pulse } = JY;
  /* 色带颜色（规范允许色散模板在这里直接写色值） */
  const SPEC = [["红", "#E53935"], ["橙", "#FB8C00"], ["黄", "#F2C40C"], ["绿", "#43A047"], ["蓝", "#1E88E5"], ["靛", "#4652C8"], ["紫", "#9C3FD0"]];
  const RGB = { red: "#F2392E", green: "#2EBD3A", blue: "#2F5CF5", yellow: "#F7E328", cyan: "#3CDDEB", magenta: "#E83FE0", white: "#FFFFFF", black: "#262626" };
  const CN = { white: "白", red: "红", green: "绿", blue: "蓝", black: "黑" };
  const LIGHT = { white: "白光", red: "红光", green: "绿光", blue: "蓝光" };

  /* ---------- 三棱镜：按折射定律逐色计算（折射率差别放大了，便于看清） ---------- */
  const unit = geo.unit;
  function refract(d, n, n1, n2){ const c = -geo.dot(d, n), r = n1 / n2, q = 1 - r * r * (1 - c * c); if (q < 0) return null;
    return unit([r * d[0] + (r * c - Math.sqrt(q)) * n[0], r * d[1] + (r * c - Math.sqrt(q)) * n[1]]); }
  const PR = (() => {
    const side = 230, cx = 380, cy = 260, h = side * Math.sqrt(3) / 2;
    const A = [cx, cy - h * 2 / 3], BL = [cx - side / 2, cy + h / 3], BR = [cx + side / 2, cy + h / 3];
    const H = geo.lerp(BL, A, 0.5), i0 = Math.asin(1.56 * 0.5), ang = Math.PI / 6 - i0, d = [Math.cos(ang), Math.sin(ang)];
    const src = [H[0] - d[0] * 250, H[1] - d[1] * 250], XS = 800;
    const nL = [-Math.sqrt(3) / 2, -0.5], nR = [Math.sqrt(3) / 2, -0.5];
    const rays = SPEC.map((c, i) => { const n = 1.46 + i * 0.035, d1 = refract(d, nL, 1, n), Q = geo.inter(H, geo.add(H, d1), A, BR);
      const d2 = refract(d1, [-nR[0], -nR[1]], n, 1), E = geo.inter(Q, geo.add(Q, d2), [XS, 0], [XS, 600]);
      return { name: c[0], col: c[1], Q, E }; });
    return { A, BL, BR, H, d, src, XS, rays };
  })();

  /* ---------- 小器材 ---------- */
  function lamp(g, p, deg, o = {}){
    const gg = S(g, "g", { transform: `rotate(${deg} ${p[0]} ${p[1]})`, opacity: o.opacity });
    S(gg, "rect", { x: p[0] - 36, y: p[1] - 16, width: 40, height: 32, rx: 5, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
    S(gg, "polygon", { points: `${p[0] + 4},${p[1] - 12} ${p[0] + 16},${p[1] - 19} ${p[0] + 16},${p[1] + 19} ${p[0] + 4},${p[1] + 12}`, fill: o.lens || "obj", stroke: "ink", "stroke-width": 2.2, "stroke-linejoin": "round" });
    const r = geo.rad(deg); return [p[0] + Math.cos(r) * 17, p[1] + Math.sin(r) * 17];
  }
  function eye(g, c, deg, o = {}){
    const gg = S(g, "g", { transform: `rotate(${deg} ${c[0]} ${c[1]})`, opacity: o.opacity });
    S(gg, "path", { d: `M${c[0] - 24} ${c[1]} Q${c[0]} ${c[1] - 19} ${c[0] + 24} ${c[1]} Q${c[0]} ${c[1] + 19} ${c[0] - 24} ${c[1]} Z`, fill: "bg", stroke: "ink", "stroke-width": 2.4 });
    S(gg, "circle", { cx: c[0] - 8, cy: c[1], r: 7, fill: "ink" });
  }
  const line = (g, a, b, col, w, t = 1, o = {}) => t > 0 && S(g, "line", { x1: a[0], y1: a[1], x2: lerp(a[0], b[0], t), y2: lerp(a[1], b[1], t), stroke: col, "stroke-width": w, "stroke-linecap": "round", opacity: o.opacity, "stroke-dasharray": o.dash });
  /* 光线中部的小箭头 */
  function mid(g, a, b, col, o = {}){ const m = geo.lerp(a, b, o.t || 0.5), u = unit(geo.sub(b, a)), s = 9;
    S(g, "polygon", { points: `${m[0] + u[0] * s},${m[1] + u[1] * s} ${m[0] - u[0] * s - u[1] * s * 0.7},${m[1] - u[1] * s + u[0] * s * 0.7} ${m[0] - u[0] * s + u[1] * s * 0.7},${m[1] - u[1] * s - u[0] * s * 0.7}`, fill: col, opacity: o.opacity }); }

  /* ---------- 情景一：三棱镜色散 ---------- */
  function drawPrism(g, s, k){
    const { A, BL, BR, H, d, src, XS, rays } = PR;
    T(g, 24, 38, "光的色散", { size: 27, fill: "main", weight: 600, halo: false });
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
    // 器材
    poly(g, [A, BL, BR], { fill: "mainS", fillOpacity: 0.55, opacity: a0 });
    T(g, (BL[0] + BR[0]) / 2, BL[1] + 30, "三棱镜", { size: 19, anchor: "middle", opacity: a0 });
    const sDeg = geo.deg(Math.atan2(d[1], d[0]));
    const beamStart = lamp(g, src, sDeg, { opacity: a0 });
    T(g, src[0] - 10, src[1] + 46, "光源", { size: 18, anchor: "middle", opacity: a0 });
    const yTop = 150, yBot = 532;
    S(g, "rect", { x: XS, y: yTop, width: 12, height: yBot - yTop, fill: "bg", stroke: "ink", "stroke-width": 2.4, opacity: a0 });
    T(g, XS + 6, yTop - 12, "白屏", { size: 19, anchor: "middle", opacity: a0 });
    // 白光射入
    if (a1 > 0){
      line(g, beamStart, H, "ink", 4, ease(sub(a1, 0, 0.8)));
      if (a1 > 0.5) mid(g, beamStart, H, "ink", { opacity: sub(a1, 0.5, 0.8) });
      const m = geo.lerp(beamStart, H, 0.45);
      T(g, m[0] - 6, m[1] - 18, "白光", { size: 19, anchor: "middle", weight: 600, opacity: sub(a1, 0.5, 1) });
      if (s === 1) pulse(g, H, sub(a1, 0.75, 1), "key", 6);
    }
    // 分解成色带
    if (a2 > 0){
      const t1 = ease(sub(a2, 0, 0.35)), t2 = ease(sub(a2, 0.3, 0.85));
      rays.forEach(r => { line(g, H, r.Q, r.col, 2.6, t1); if (t2 > 0) line(g, r.Q, r.E, r.col, 2.6, t2); });
      const ys = rays.map(r => r.E[1]), band = S(g, "g", { opacity: sub(a2, 0.75, 1) });
      rays.forEach((r, i) => { const y0 = i ? (ys[i - 1] + ys[i]) / 2 : ys[0] - (ys[1] - ys[0]) / 2, y1 = i < 6 ? (ys[i] + ys[i + 1]) / 2 : ys[6] + (ys[6] - ys[5]) / 2;
        S(band, "rect", { x: XS, y: y0, width: 12, height: y1 - y0, fill: r.col });
        T(band, XS + 26, r.E[1] + 6, r.name, { size: 18, fill: r.col, weight: 600 }); });
    }
    // 偏折程度不同
    if (a3 > 0){
      const far = geo.add(H, geo.mul(d, 330));
      seg(g, H, far, { color: "aux", width: 2, dash: true, progress: ease(sub(a3, 0, 0.5)) });
      T(g, far[0] + 6, far[1] - 8, "原来的方向", { size: 17, fill: "aux", opacity: sub(a3, 0.3, 0.6) });
      const R = rays[0], V = rays[6], mr = geo.lerp(R.Q, R.E, 0.55), mv = geo.lerp(V.Q, V.E, 0.45);
      T(g, mr[0] + 8, mr[1] - 16, "红光偏折最小", { size: 19, fill: R.col, weight: 600, anchor: "middle", opacity: sub(a3, 0.4, 0.8) * (1 - a4) });
      T(g, mv[0] - 50, mv[1] + 40, "紫光偏折最大", { size: 19, fill: "alt", weight: 600, anchor: "middle", opacity: sub(a3, 0.6, 1) * (1 - a4) });
    }
    // 看不见的光
    if (a4 > 0){
      const R = rays[0], V = rays[6], gap = rays[1].E[1] - R.E[1];
      const yIR = R.E[1] - gap * 1.6, yUV = V.E[1] + (V.E[1] - rays[5].E[1]) * 1.4, Q0 = R.Q, Q6 = V.Q;
      const t = ease(sub(a4, 0, 0.6));
      seg(g, Q0, [XS, yIR], { color: "aux", width: 2, dash: "6 6", progress: t });
      seg(g, Q6, [XS, yUV], { color: "aux", width: 2, dash: "6 6", progress: t });
      const gg = S(g, "g", { opacity: sub(a4, 0.5, 1) });
      S(gg, "rect", { x: XS, y: yIR - 13, width: 12, height: 26, fill: "none", stroke: "key", "stroke-width": 2, "stroke-dasharray": "4 3" });
      S(gg, "rect", { x: XS, y: yUV - 13, width: 12, height: 26, fill: "none", stroke: "alt", "stroke-width": 2, "stroke-dasharray": "4 3" });
      T(gg, XS + 26, yIR + 6, "红外线", { size: 18, fill: "key", weight: 600 });
      T(gg, XS + 26, yUV + 6, "紫外线", { size: 18, fill: "alt", weight: 600 });
    }
    if (a5 > 0) T(g, 480, 556, "白光是由各种色光混合而成的", { size: 27, anchor: "middle", fill: "ok", weight: 600, opacity: a5 });
  }

  /* ---------- 情景二：色光的三原色 ---------- */
  const C0 = [695, 300], RC = 78;
  const DIRS = { red: -90, green: 150, blue: 30 };
  const cen = (c, r) => [C0[0] + Math.cos(geo.rad(DIRS[c])) * r, C0[1] + Math.sin(geo.rad(DIRS[c])) * r];
  function drawMix(g, s, k){
    T(g, 24, 38, "色光的三原色", { size: 27, fill: "main", weight: 600, halo: false });
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
    S(g, "rect", { x: 482, y: 88, width: 426, height: 424, rx: 4, fill: "bg", stroke: "ink", "stroke-width": 2.4, opacity: a0 });
    T(g, 695, 76, "白屏", { size: 19, anchor: "middle", opacity: a0 });
    const off = lerp(112, 47, ease(a2));
    const cs = { red: cen("red", off), green: cen("green", off), blue: cen("blue", off) };
    const lamps = { red: [120, 140], green: [120, 245], blue: [120, 350] };
    ["red", "green", "blue"].forEach(c => {
      const L = lamps[c], deg = geo.deg(Math.atan2(cs[c][1] - L[1], cs[c][0] - L[0]));
      const st = lamp(g, L, deg, { opacity: a0, lens: a1 > 0 ? RGB[c] : "obj" });
      T(g, L[0] - 14, L[1] + 44, CN[c] + "光灯", { size: 18, anchor: "middle", opacity: a0 });
      if (a1 > 0){ const e = geo.sub(cs[c], geo.mul(unit(geo.sub(cs[c], st)), RC));
        line(g, st, e, RGB[c], 2.4, ease(sub(a1, 0, 0.6)), { dash: "8 6", opacity: 0.85 }); }
    });
    if (a1 > 0){
      const op = sub(a1, 0.5, 1), defs = S(g, "defs", {}), id = JY.uid("mix"), cl = {};
      ["red", "green", "blue"].forEach(c => { const cp = S(defs, "clipPath", { id: id + c }); S(cp, "circle", { cx: cs[c][0], cy: cs[c][1], r: RC }); cl[c] = `url(#${id + c})`; });
      const gg = S(g, "g", { opacity: op });
      ["red", "green", "blue"].forEach(c => S(gg, "circle", { cx: cs[c][0], cy: cs[c][1], r: RC, fill: RGB[c] }));
      // 两两重叠：在一个圆的裁剪里画另一个圆
      [["red", "green", "yellow"], ["green", "blue", "cyan"], ["red", "blue", "magenta"]].forEach(([a, b, m]) => {
        const gc = S(gg, "g", { "clip-path": cl[a] }); S(gc, "circle", { cx: cs[b][0], cy: cs[b][1], r: RC, fill: RGB[m] }); });
      const g3 = S(S(gg, "g", { "clip-path": cl.red }), "g", { "clip-path": cl.green }); S(g3, "circle", { cx: cs.blue[0], cy: cs.blue[1], r: RC, fill: RGB.white });
      ["red", "green", "blue"].forEach(c => S(gg, "circle", { cx: cs[c][0], cy: cs[c][1], r: RC, fill: "none", stroke: "ink", "stroke-width": 1.4 }));
    }
    if (a3 > 0){
      const gg = S(g, "g", { opacity: a3 }), lab = (p, t) => T(gg, p[0], p[1] + 7, t, { size: 20, anchor: "middle", fill: "ink", weight: 600 });
      const at = (deg, r) => [C0[0] + Math.cos(geo.rad(deg)) * r, C0[1] + Math.sin(geo.rad(deg)) * r];
      lab(at(-90, 92), "红"); lab(at(150, 92), "绿"); lab(at(30, 92), "蓝");
      lab(at(210, 54), "黄"); lab(at(90, 54), "青"); lab(at(-30, 54), "品红"); lab(C0, "白");
      if (s === 3) pulse(g, C0, sub(a3, 0.4, 1), "key", 12);
    }
    if (a4 > 0){
      const gg = S(g, "g", { opacity: a4 });
      S(gg, "rect", { x: 40, y: 410, width: 380, height: 96, rx: 8, fill: "soft" });
      T(gg, 54, 436, "彩色电视机屏幕（放大）", { size: 17, halo: false });
      const cols = ["red", "green", "blue"], n = Math.round(lerp(1, 8, easeOut(a4)));
      for (let r = 0; r < 2; r++) for (let i = 0; i < n * 3; i++)
        S(gg, "rect", { x: 56 + i * 14.5 + (r ? 7 : 0), y: 448 + r * 26, width: 11, height: 22, rx: 2, fill: RGB[cols[i % 3]] });
    }
    if (a5 > 0) T(g, 480, 556, "色光的三原色：红、绿、蓝", { size: 28, anchor: "middle", fill: "ok", weight: 600, opacity: a5 });
  }

  /* ---------- 情景三：物体的颜色 ---------- */
  function seen(obj, light){ // 不透明物体在某种光下看起来的颜色
    if (obj === "black") return "black";
    if (obj === "white") return light;
    return light === "white" || light === obj ? obj : "black";
  }
  const passes = (L, X) => L === "white" || L === X;           // 色玻璃能否透过
  function drawObject(g, P, s, k){
    const L = P.light || "white", X = P.color || "red", ok = passes(L, X), app = seen(X, L);
    const lcol = L === "white" ? "ink" : RGB[L];
    T(g, 24, 38, "物体的颜色", { size: 27, fill: "main", weight: 600, halo: false });
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
    // 透明物体：光源 → 色玻璃 → 白屏
    const L1 = [96, 190], GX = 330, SX = 588, yb = 190;
    const st1 = lamp(g, L1, 0, { opacity: a0, lens: a1 > 0 ? (L === "white" ? "bg" : RGB[L]) : "obj" });
    T(g, L1[0] - 16, L1[1] + 44, "光源", { size: 18, anchor: "middle", opacity: a0 });
    S(g, "rect", { x: GX - 8, y: 128, width: 16, height: 124, rx: 2, fill: RGB[X], "fill-opacity": 0.55, stroke: "ink", "stroke-width": 2.2, opacity: a0 });
    T(g, GX, 114, CN[X] + "玻璃", { size: 19, anchor: "middle", opacity: a0 });
    S(g, "rect", { x: SX, y: 112, width: 12, height: 156, fill: "bg", stroke: "ink", "stroke-width": 2.4, opacity: a0 });
    T(g, SX + 6, 100, "白屏", { size: 19, anchor: "middle", opacity: a0 });
    // 不透明物体：光源 → 色纸 → 眼睛
    const L2 = [120, 352], Pp = [372, 470], E = [618, 350];
    const dg = geo.deg(Math.atan2(Pp[1] - L2[1], Pp[0] - L2[0]));
    const st2 = lamp(g, L2, dg, { opacity: a0, lens: a1 > 0 ? (L === "white" ? "bg" : RGB[L]) : "obj" });
    T(g, L2[0] - 22, L2[1] - 36, "光源", { size: 18, anchor: "middle", opacity: a0 });
    const paperFill = a2 > 0 && app !== X ? null : RGB[X];
    S(g, "rect", { x: 292, y: 470, width: 160, height: 12, rx: 2, fill: RGB[X], stroke: "ink", "stroke-width": 2.2, opacity: a0 });
    if (!paperFill) S(g, "rect", { x: 292, y: 470, width: 160, height: 12, rx: 2, fill: RGB.black, stroke: "ink", "stroke-width": 2.2, opacity: a0 * ease(a2) });
    T(g, 372, 510, CN[X] + "纸（不透明）", { size: 19, anchor: "middle", opacity: a0 });
    eye(g, E, geo.deg(Math.atan2(Pp[1] - E[1], Pp[0] - E[0])) + 180, { opacity: a0 });
    // 打开光源
    const showWhite = 1 - (L === "white" ? a3 : 0);           // 第 4 步把白光拆成红绿蓝
    if (a1 > 0){
      const t = ease(sub(a1, 0, 0.7));
      line(g, st1, [GX - 8, yb], lcol, 4, t, { opacity: showWhite });
      line(g, st2, Pp, lcol, 4, t, { opacity: showWhite });
      if (a1 > 0.5){ mid(g, st1, [GX - 8, yb], lcol, { opacity: sub(a1, 0.5, 0.8) * showWhite }); mid(g, st2, Pp, lcol, { opacity: sub(a1, 0.5, 0.8) * showWhite }); }
      T(g, (st1[0] + GX) / 2, yb - 16, LIGHT[L], { size: 19, anchor: "middle", weight: 600, fill: L === "white" ? "ink" : "ink", opacity: sub(a1, 0.5, 1) });
      const m2 = geo.lerp(st2, Pp, 0.5);
      T(g, m2[0] + 22, m2[1] - 6, LIGHT[L], { size: 19, weight: 600, opacity: sub(a1, 0.5, 1) });
    }
    // 现象：白屏上的光斑、纸看起来的颜色
    if (a2 > 0){
      const t = ease(sub(a2, 0, 0.6));
      if (ok){ line(g, [GX + 8, yb], [SX, yb], RGB[X], 4, t); if (t > 0.6) mid(g, [GX + 8, yb], [SX, yb], RGB[X]);
        S(g, "ellipse", { cx: SX + 1, cy: yb, rx: 5, ry: 22, fill: RGB[X], opacity: sub(a2, 0.5, 1) }); }
      if (app !== "black"){ line(g, Pp, E, RGB[app], 4, t, {}); if (t > 0.6) mid(g, Pp, E, RGB[app], { t: 0.45 }); }
      const op = sub(a2, 0.5, 1);
      T(g, SX + 24, yb + 7, ok ? CN[X] + "色光斑" : "没有光", { size: 19, weight: 600, fill: "key", opacity: op });
      T(g, 466, 492, "看起来是" + CN[app] + "色", { size: 19, weight: 600, fill: "key", opacity: op });
    }
    // 原因：拆成红、绿、蓝三种色光
    if (a3 > 0){
      const comps = L === "white" ? ["red", "green", "blue"] : [L], t = ease(sub(a3, 0, 0.7));
      const offs = comps.length === 3 ? [-6, 0, 6] : [0];
      comps.forEach((c, i) => {
        const o = offs[i];
        line(g, [st1[0], yb + o], [GX - 8, yb + o], RGB[c], 2.6, t);
        const u = unit(geo.sub(Pp, st2)), nrm = [-u[1] * o, u[0] * o];
        line(g, geo.add(st2, nrm), geo.add(Pp, nrm), RGB[c], 2.6, t);
      });
      const absorbed = comps.filter(c => c !== X), op = sub(a3, 0.6, 1);
      if (absorbed.length){
        T(g, GX - 14, yb + 84, absorbed.map(c => CN[c]).join("、") + "光被吸收", { size: 17, anchor: "end", fill: "aux", opacity: op });
        T(g, 280, 452, absorbed.map(c => CN[c]).join("、") + "光被吸收", { size: 17, anchor: "end", fill: "aux", opacity: op });
      }
    }
    // 拓展：各种纸在这种光下的颜色
    if (a4 > 0){
      const gg = S(g, "g", { opacity: a4 }), x0 = 722;
      T(gg, x0, 128, "在" + LIGHT[L] + "照射下", { size: 20, weight: 600, fill: "main" });
      T(gg, x0 + 96, 162, "本来", { size: 17, anchor: "middle", fill: "aux" });
      T(gg, x0 + 172, 162, "看起来", { size: 17, anchor: "middle", fill: "aux" });
      ["white", "red", "green", "blue", "black"].forEach((c, i) => {
        const y = 180 + i * 46, ap = seen(c, L), hit = c === X;
        T(gg, x0, y + 25, CN[c] + "纸", { size: 19, weight: hit ? 600 : 400, fill: hit ? "key" : "ink" });
        S(gg, "rect", { x: x0 + 72, y: y + 4, width: 48, height: 30, rx: 4, fill: RGB[c], stroke: "ink", "stroke-width": 1.6 });
        S(gg, "rect", { x: x0 + 148, y: y + 4, width: 48, height: 30, rx: 4, fill: RGB[ap], stroke: "ink", "stroke-width": 1.6 });
      });
    }
    if (a5 > 0){
      T(g, 480, 548, "透明物体的颜色由透过的色光决定", { size: 24, anchor: "end", fill: "ok", weight: 600, opacity: a5 });
      T(g, 480, 548, "，不透明物体的颜色由反射的色光决定", { size: 24, anchor: "start", fill: "ok", weight: 600, opacity: a5 });
    }
  }

  return {
    id: "phys-light-dispersion", subject: "物理", module: "光现象", title: "光的色散与物体的颜色",
    desc: "三种情景：白光经三棱镜分解成七色光带；红绿蓝三种色光混合；透明物体、不透明物体在某种色光照射下呈现的颜色。讲光的色散、色光三原色、物体颜色的成因时选它。",
    kps: ["光的色散", "白光是由各种色光混合而成的", "色光的三原色", "透明物体与不透明物体的颜色", "红外线和紫外线"],
    params: [
      { key: "scene", label: "情景", values: ["prism", "mix", "object"], names: ["三棱镜色散", "色光的三原色", "物体的颜色"] },
      { key: "light", label: "照射的光（物体的颜色）", values: ["white", "red", "green", "blue"], names: ["白光", "红光", "绿光", "蓝光"], optional: true },
      { key: "color", label: "玻璃和纸的颜色", values: ["red", "green", "blue"], names: ["红", "绿", "蓝"], optional: true } ],
    presets: [
      { name: "三棱镜色散", p: { scene: "prism" } },
      { name: "色光的三原色", p: { scene: "mix" } },
      { name: "白光照红色物体", p: { scene: "object", light: "white", color: "red" } },
      { name: "红光照绿色物体", p: { scene: "object", light: "red", color: "green" } },
      { name: "蓝光照蓝色物体", p: { scene: "object", light: "blue", color: "blue" } } ],
    stepNames: ["实验器材", "光照过去", "观察现象", "分析原因", "拓展", "结论"],
    caption(P, s){
      if (P.scene === "prism") return [
        "暗室里，光源发出一束白光（如太阳光），前面放一块三棱镜，后面放一块白屏。",
        "让白光斜射到三棱镜的一个侧面上，光从空气进入玻璃要发生<b>折射</b>。",
        "白屏上出现一条彩色光带，从上到下依次是<b>红、橙、黄、绿、蓝、靛、紫</b>。",
        "各色光经三棱镜后偏折程度不同：<b>红光偏折最小，紫光偏折最大</b>，所以被分开了。",
        "红光之外有<b>红外线</b>，紫光之外有<b>紫外线</b>，它们都是人眼看不见的光。",
        "白光是由各种色光混合而成的复色光。白光分解成多种色光的现象叫<b>光的色散</b>。"][s];
      if (P.scene === "mix") return [
        "暗室里有三盏灯，分别发出红光、绿光和蓝光，对面是一块白屏。",
        "打开三盏灯，白屏上出现红、绿、蓝三个光斑。",
        "把三个光斑移到一起，重叠的部分出现了新的颜色。",
        "红光与绿光混合成黄光，绿光与蓝光混合成青光，红光与蓝光混合成品红光，三种色光混合成<b>白光</b>。",
        "彩色电视机屏幕上的彩色画面，就是由红、绿、蓝三种色光按不同比例混合而成的。",
        "<b>红、绿、蓝</b>三种色光按不同比例混合，能产生各种颜色的光，所以叫做<b>色光的三原色</b>。"][s];
      const L = P.light || "white", X = P.color || "red", ok = passes(L, X), app = seen(X, L), cx = CN[X], ln = LIGHT[L];
      return [
        `上面：光源、${cx}色玻璃和白屏；下面：光源、${cx}色的纸和观察的眼睛。准备用<b>${ln}</b>照射。`,
        `打开光源，${ln}分别照到${cx}玻璃和${cx}纸上。`,
        `白屏上${ok ? `出现<b>${cx}色</b>光斑` : "<b>没有光</b>，是暗的"}；${cx}纸看起来是<b>${CN[app]}色</b>。`,
        `${cx}玻璃只让${cx}光透过，${cx}纸只反射${cx}光，其他色光都被吸收。${L === "white" ? "白光里含有" + cx + "光，所以能透过、能反射。" : ok ? "" : ln + "全部被吸收了。"}`,
        `白纸反射所有色光，黑纸吸收所有色光。右表是各种纸在${ln}照射下看起来的颜色。`,
        "透明物体的颜色由<b>它透过的色光</b>决定，不透明物体的颜色由<b>它反射的色光</b>决定。"][s];
    },
    draw(g, P, s, k){
      if (P.scene === "prism") drawPrism(g, s, k);
      else if (P.scene === "mix") drawMix(g, s, k);
      else drawObject(g, P, s, k);
    }
  };
})());
