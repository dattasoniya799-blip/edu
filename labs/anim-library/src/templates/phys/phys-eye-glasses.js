/* 眼睛与眼镜：正常眼、近视眼、远视眼的成像与矫正（薄透镜光线追迹） */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, lerp, geo, seg, dot, pulse, arc } = JY;
  const AX = 290, EC = [650, AX], R = 140, XE = EC[0] - R + 32, D = EC[0] + R - XE;   // 晶状体位置、晶状体到视网膜
  const XG = XE - 92, HS = [-42, 0, 42];                                               // 眼镜位置、光线在晶状体处的高度
  const NEAR = 380, NEAR_M = 440;                                                      // 近处物体到晶状体的距离；近视眼能看清的最近处
  const lensF = (u, v) => 1 / (1 / u + 1 / v);
  const F = {
    relaxed: D,                                  // 正常眼看远处
    nearN: lensF(NEAR, D),                       // 正常眼看近处（变厚）
    myo: lensF(NEAR_M, D),                       // 近视眼：远处的光会聚在视网膜前
    hyp: lensF(NEAR, D * 1.35)                   // 远视眼看近处：像在视网膜后
  };
  const thick = f => 16 + (1 / f - 1 / D) * 7000;
  /* 各情形：物体（far/near）、晶状体焦距、眼镜焦距（无则 null） */
  function sceneOf(P, phase){
    const e = P.eye;
    if (phase === 0){ // 第 2、3 步：出问题的情形
      if (e === "normal") return { obj: "far", f: F.relaxed, fn: F.relaxed };
      if (e === "myopia") return { obj: "far", f: F.myo, fn: F.relaxed };
      return { obj: "near", f: F.hyp, fn: F.nearN };
    }
    // 第 5 步：怎样看清
    if (e === "normal") return { obj: "near", f: F.nearN };
    if (e === "myopia") return P.glasses ? { obj: "far", f: F.myo, g: -(NEAR_M - (XE - XG)) } : { obj: "nearM", f: F.myo };
    if (P.glasses){ const dx = 1 / (1 / F.hyp - 1 / D), u = NEAR - (XE - XG); return { obj: "near", f: F.hyp, g: 1 / (1 / u - 1 / (dx - (XE - XG))) }; }
    return { obj: "far", f: F.relaxed };
  }
  /* 光线追迹：返回每条光线的折线（到视网膜为止）和会聚点 */
  function trace(sc){
    const src = sc.obj === "far" ? null : [XE - (sc.obj === "near" ? NEAR : NEAR_M), AX];
    const rays = HS.map(h => {
      let x, y, m;
      if (!src){ x = 40; y = AX + h; m = 0; }
      else { x = src[0]; y = AX; m = h / (XE - src[0]); }
      const pts = [[x, y]];
      if (sc.g){ // 先过眼镜（光线高度按到晶状体的直线估算，再在眼镜处折射）
        if (src) m = h / (XE - src[0]);
        y = y + m * (XG - x); x = XG; pts.push([x, y]); m = m - (y - AX) / sc.g;
      }
      y = y + m * (XE - x); x = XE; pts.push([x, y]); m = m - (y - AX) / sc.f;
      const far = [x + 400, y + m * 400], hit = geo.lineCircle([x, y], far, EC, R).filter(p => p[0] > EC[0]).sort((a, b) => b[0] - a[0])[0] || far;
      pts.push(hit);
      return { pts, m, at: [x, y] };
    });
    const r0 = rays[0], focus = [r0.at[0] - (r0.at[1] - AX) / r0.m, AX];
    return { rays, focus, src };
  }
  const where = fx => Math.abs(fx - (XE + D)) < 4 ? "on" : fx < XE + D ? "front" : "behind";

  function eyeball(g, op){
    const gg = S(g, "g", { opacity: op });
    const nA = geo.rad(16), np = [EC[0] + R * Math.cos(nA), EC[1] + R * Math.sin(nA)];
    S(gg, "path", { d: `M${np[0] - 4} ${np[1] - 12} L${np[0] + 46} ${np[1] + 6} L${np[0] + 40} ${np[1] + 26} L${np[0] - 6} ${np[1] + 12} Z`, fill: "soft", stroke: "ink", "stroke-width": 2.2, "stroke-linejoin": "round" });
    S(gg, "circle", { cx: EC[0], cy: EC[1], r: R, fill: "soft", stroke: "ink", "stroke-width": 2.6 });
    const a = geo.rad(35), c1 = [EC[0] - R * Math.cos(a), EC[1] - R * Math.sin(a)], c2 = [c1[0], EC[1] + R * Math.sin(a)];
    S(gg, "path", { d: `M${c1[0]} ${c1[1]} Q${EC[0] - R - 50} ${AX} ${c2[0]} ${c2[1]}`, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
    [-1, 1].forEach(sgn => S(gg, "line", { x1: XE - 7, y1: AX + sgn * 57, x2: XE - 7, y2: AX + sgn * 77, stroke: "ink", "stroke-width": 5, "stroke-linecap": "round" }));
    arc(gg, EC, R - 2, -52, 52, { color: "alt", width: 5 });
  }
  function eyeLens(g, f, o = {}){
    const t = thick(f);
    S(g, "ellipse", { cx: XE, cy: AX, rx: t / 2, ry: 54, fill: o.ghost ? "none" : "mainS", stroke: o.ghost ? "aux" : "ink", "stroke-width": o.ghost ? 2 : 2.4, "stroke-dasharray": o.ghost ? "5 4" : null, opacity: o.opacity });
  }
  function glassLens(g, conv, op){
    const top = AX - 80, bot = AX + 80, x = XG;
    const d = conv ? `M${x} ${top} Q${x + 26} ${AX} ${x} ${bot} Q${x - 26} ${AX} ${x} ${top} Z`
      : `M${x - 13} ${top} L${x + 13} ${top} Q${x + 2} ${AX} ${x + 13} ${bot} L${x - 13} ${bot} Q${x - 2} ${AX} ${x - 13} ${top} Z`;
    S(g, "path", { d, fill: "okS", stroke: "ok", "stroke-width": 2.4, opacity: op, "stroke-linejoin": "round" });
  }
  /* 画光线：t1 控制进入眼睛前的部分，t2 控制晶状体之后的部分 */
  function drawRays(g, tr, col, t1, t2, op){
    tr.rays.forEach(r => {
      const n = r.pts.length, inEnd = n - 2;     // pts[n-2] 是晶状体处
      let tot = 0; for (let i = 1; i <= inEnd; i++) tot += geo.dist(r.pts[i - 1], r.pts[i]);
      let left = tot * t1;
      for (let i = 1; i <= inEnd && left > 0; i++){ const a = r.pts[i - 1], b = r.pts[i], l = geo.dist(a, b), u = Math.min(1, left / l); left -= l;
        seg(g, a, geo.lerp(a, b, u), { color: col, width: 2.6, opacity: op }); }
      if (t2 > 0) seg(g, r.pts[n - 2], r.pts[n - 1], { color: col, width: 2.6, progress: t2, opacity: op });
    });
    if (t1 > 0.5){ const r = tr.rays[0], a = r.pts[0], b = r.pts[1], m = geo.lerp(a, b, 0.5), u = geo.unit(geo.sub(b, a)), s = 8;
      S(g, "polygon", { points: `${m[0] + u[0] * s},${m[1] + u[1] * s} ${m[0] - u[0] * s - u[1] * s * 0.75},${m[1] - u[1] * s + u[0] * s * 0.75} ${m[0] - u[0] * s + u[1] * s * 0.75},${m[1] - u[1] * s - u[0] * s * 0.75}`, fill: col, opacity: op }); }
  }
  /* 像的位置：会聚点、视网膜上的光斑、说明文字 */
  function drawImage(g, tr, op, label){
    const fx = tr.focus[0], w = where(fx), gg = S(g, "g", { opacity: op });
    if (w === "behind") tr.rays.forEach(r => { const h = r.pts[r.pts.length - 1]; if (Math.abs(h[1] - AX) > 1) seg(gg, h, tr.focus, { color: "aux", width: 2, dash: "5 5" }); });
    if (w !== "on"){ const hs = tr.rays.map(r => r.pts[r.pts.length - 1]), ys = hs.map(p => p[1]);
      const y0 = Math.min(...ys), y1 = Math.max(...ys), a0 = geo.deg(Math.asin((y0 - AX) / R)), a1 = geo.deg(Math.asin((y1 - AX) / R));
      arc(gg, EC, R - 2, a0 - 2, a1 + 2, { color: "key", width: 9 }); }
    dot(gg, tr.focus, { r: 6, color: "key" });
    const lp = [w === "behind" ? 860 : 790, 140];
    seg(gg, [lp[0], lp[1] + 8], tr.focus, { color: "key", width: 1.4 });
    T(gg, lp[0], lp[1], label || (w === "on" ? "像成在视网膜上" : w === "front" ? "像成在视网膜前" : "像成在视网膜后"), { size: 19, anchor: "middle", fill: "key", weight: 600 });
  }

  const TITLE = { normal: "正常的眼睛", myopia: "近视眼及其矫正", hyperopia: "远视眼及其矫正" };
  return {
    id: "phys-eye-glasses", subject: "物理", module: "透镜", title: "眼睛与眼镜",
    desc: "画眼球结构（晶状体相当于凸透镜、视网膜相当于光屏），演示正常眼、近视眼、远视眼的像成在视网膜上、前、后，以及戴凹透镜、凸透镜后像移到视网膜上。讲眼睛成像和视力矫正时选它。",
    kps: ["眼睛的构造与成像原理", "近视眼的成因及矫正（凹透镜）", "远视眼的成因及矫正（凸透镜）", "晶状体的调节作用"],
    params: [
      { key: "eye", label: "眼睛", values: ["normal", "myopia", "hyperopia"], names: ["正常", "近视", "远视"] },
      { key: "glasses", label: "戴眼镜", type: "bool" } ],
    presets: [
      { name: "近视眼戴凹透镜", p: { eye: "myopia", glasses: true } },
      { name: "远视眼戴凸透镜", p: { eye: "hyperopia", glasses: true } },
      { name: "正常的眼睛", p: { eye: "normal", glasses: false } },
      { name: "近视眼不戴眼镜", p: { eye: "myopia", glasses: false } },
      { name: "远视眼不戴眼镜", p: { eye: "hyperopia", glasses: false } },
      { name: "填错的例子（正常眼睛戴眼镜）", p: { eye: "normal", glasses: true }, bad: true } ],
    validate(P){ return P.eye === "normal" && P.glasses ? "正常的眼睛不需要戴眼镜。请把 glasses 设为 false，或把 eye 改成 myopia（近视）或 hyperopia（远视）。" : null; },
    stepNames: ["眼球结构", "光线进入", "像的位置", "原因", "怎样看清", "结论"],
    caption(P, s){
      const e = P.eye;
      if (s === 0) return "眼球好像一架照相机：<b>晶状体</b>相当于凸透镜，<b>视网膜</b>相当于光屏，物体在视网膜上成倒立、缩小的实像。";
      if (e === "normal") return ["",
        "看远处的物体：从远处一点射来的光几乎是平行光，经角膜、晶状体进入眼睛。",
        "正常眼睛的晶状体厚薄合适，光正好会聚在<b>视网膜上</b>，看得清楚。",
        "晶状体的厚薄能调节：看远处时变薄，看近处时变厚（虚线是看近处时的样子）。",
        "看近处时晶状体自动变厚，折光能力变强，近处物体的像仍落在视网膜上。",
        "正常眼睛靠晶状体<b>自动调节厚薄</b>，远处和近处的物体都能看清。"][s];
      if (e === "myopia") return ["",
        "近视眼看远处的物体：从远处射来的平行光进入眼睛。",
        "光会聚在<b>视网膜前</b>，到视网膜上已散开成一片光斑，所以<b>看不清远处</b>的物体。",
        "原因：晶状体<b>太厚</b>，折光能力太强（或眼球前后方向太长）。虚线是正常时的晶状体。",
        P.glasses ? "戴上<b>凹透镜</b>：光先发散一些再进入眼睛，像向后移，正好落在视网膜上。"
          : "不戴眼镜时，近视眼看<b>近处</b>的物体，像能成在视网膜上，所以看近处清楚。",
        "近视眼：像成在视网膜前，配戴<b>凹透镜</b>矫正。"][s];
      return ["",
        "远视眼看近处的物体：从近处一点射来的光是发散的。",
        "光还没会聚就到了视网膜，像成在<b>视网膜后</b>，视网膜上是模糊的光斑，<b>看不清近处</b>。",
        "原因：晶状体<b>太薄</b>，折光能力太弱（或眼球前后方向太短）。虚线是正常时的晶状体。",
        P.glasses ? "戴上<b>凸透镜</b>：光先会聚一些再进入眼睛，像向前移，正好落在视网膜上。"
          : "不戴眼镜时，远视眼看<b>远处</b>的物体，像能成在视网膜上，所以看远处清楚。",
        "远视眼：像成在视网膜后，配戴<b>凸透镜</b>矫正。"][s];
    },
    draw(g, P, s, k){
      const e = P.eye, a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, TITLE[e], { size: 27, fill: "main", weight: 600, halo: false });
      const s0 = sceneOf(P, 0), s1 = sceneOf(P, 1), tr0 = trace(s0), tr1 = trace(s1);
      eyeball(g, a0);
      // 晶状体：第 5 步可能变厚 / 变薄
      // 不戴眼镜时，最后一步回到出问题的情形，作为题图
      const back = !P.glasses && e !== "normal" ? a5 : 0;
      const fNow = a4 > 0 && s1.f !== s0.f ? 1 / lerp(1 / s0.f, 1 / s1.f, ease(sub(a4, 0, 0.4)) * (1 - back)) : s0.f;
      eyeLens(g, fNow, { opacity: a0 });
      // 名称
      const nm = S(g, "g", { opacity: a0 * (1 - a1 * 0.0) });
      seg(nm, [XE, 128], [XE, AX - 56], { color: "aux", width: 1.4 });
      T(nm, XE, 96, "晶状体", { size: 19, anchor: "middle" });
      T(nm, XE, 120, "（相当于凸透镜）", { size: 16, anchor: "middle", fill: "aux" });
      const rp = [EC[0] + R * Math.cos(geo.rad(50)), EC[1] + R * Math.sin(geo.rad(50))];
      seg(nm, rp, [836, 432], { color: "aux", width: 1.4 });
      T(nm, 856, 454, "视网膜", { size: 19, anchor: "middle", fill: "alt" });
      T(nm, 856, 478, "（相当于光屏）", { size: 16, anchor: "middle", fill: "aux" });
      // 第 2、3 步：出问题（或正常）的情形
      const fade0 = 1 - a4 + back;
      if (a1 > 0 && fade0 > 0){
        drawRays(g, tr0, "main", ease(a1), ease(sub(a2, 0, 0.6)), fade0);
        if (tr0.src) dot(g, tr0.src, { r: 5, color: "ink", opacity: fade0 });
        const lab = s0.obj === "far" ? "来自远处的光" : "近处的物体";
        if (s0.obj === "far") T(g, 44, AX - 62, lab, { size: 18, fill: "ink", opacity: sub(a1, 0.3, 0.8) * fade0 });
        else T(g, tr0.src[0], AX - 22, lab, { size: 18, anchor: "middle", opacity: sub(a1, 0.3, 0.8) * fade0 });
        if (a2 > 0){ drawImage(g, tr0, sub(a2, 0.6, 1) * fade0); if (s === 2) pulse(g, tr0.focus, sub(a2, 0.6, 1), "key", 8); }
      }
      // 原因：和正常的晶状体比
      if (a3 > 0){
        const ghostF = s0.fn !== s0.f ? s0.fn : F.nearN;
        eyeLens(g, ghostF, { ghost: true, opacity: a3 * (1 - a4) });
        const txt = e === "normal" ? "看远处变薄，看近处变厚" : e === "myopia" ? "晶状体太厚，折光能力太强" : "晶状体太薄，折光能力太弱";
        T(g, 260, 486, txt, { size: 22, anchor: "middle", fill: "key", weight: 600, opacity: a3 * (1 - a4) });
      }
      // 怎样看清
      if (a4 > 0 && back < 1){
        const gg = S(g, "g", { opacity: 1 - back }), g0 = g; g = gg;
        if (s1.g) glassLens(g, s1.g > 0, sub(a4, 0, 0.4));
        if (s1.g) T(g, XG, AX - 94, s1.g > 0 ? "凸透镜" : "凹透镜", { size: 19, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0.2, 0.5) });
        const t = sub(a4, 0.3, 1);
        drawRays(g, tr1, "ok", ease(sub(t, 0, 0.6)), ease(sub(t, 0.55, 0.9)), 1);
        if (tr1.src) dot(g, tr1.src, { r: 5, color: "ink", opacity: sub(t, 0, 0.3) });
        const lab = s1.obj === "far" ? "来自远处的光" : "近处的物体";
        if (s1.obj === "far") T(g, 44, AX - 62, lab, { size: 18, opacity: sub(t, 0, 0.4) });
        else T(g, tr1.src[0], AX - 22, lab, { size: 18, anchor: "middle", opacity: sub(t, 0, 0.4) });
        drawImage(g, tr1, sub(t, 0.85, 1));
        if (s === 4) pulse(g, tr1.focus, sub(t, 0.85, 1), "ok", 8);
        g = g0;
      }
      if (a5 > 0){
        const txt = e === "normal" ? "正常眼睛：晶状体自动调节，远近都能看清" : e === "myopia" ? "近视眼：像成在视网膜前，用凹透镜矫正" : "远视眼：像成在视网膜后，用凸透镜矫正";
        T(g, 480, 552, txt, { size: 26, anchor: "middle", fill: "ok", weight: 600, opacity: a5 });
      }
    }
  };
})());
