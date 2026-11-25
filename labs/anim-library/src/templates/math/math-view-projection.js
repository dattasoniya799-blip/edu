/* 平行投影与中心投影：光源 → 物体 → 光线 → 影子 → 用相似算影长 → 两种投影的区别 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, lerp, num, geo, seg, poly, dot, labelPt, pulse, fracT } = JY;
  const GY = 440, LAMP = 6, K = 0.8;          // 地面、路灯高（m）、太阳光下 1 m 竿的影长（m）
  const lenTxt = v => (Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? "" : "≈ ") + num(v) + " m";
  const ap = v => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? "= " + num(v) : "≈ " + num(v);

  function build(P){
    const sun = P.type === "sun", H = P.H, d = P.d;
    const shadow = x => sun ? K * H : H * x / (LAMP - H);            // 物体在 x 处时的影长
    const s = shadow(d), d2 = d <= 4.5 ? d + 3 : d - 3, s2 = shadow(d2);
    const ext = Math.max(d + s, d2 + s2) + 0.5;
    const X0 = 150, u = sun ? Math.min(100, 810 / (ext + 1.4)) : Math.min(55, (905 - X0) / ext);
    const sx = x => X0 + (sun ? x + 1.4 : x) * u, sy = y => GY - y * u;
    return { sun, H, d, s, d2, s2, u, sx, sy,
      O: [sx(0), GY], Pt: [sx(0), sy(LAMP)], A: [sx(d), sy(H)], B: [sx(d), GY], C: [sx(d + s), GY],
      D: [sx(-1.4), sy(1)], E: [sx(-1.4), GY], F: [sx(K - 1.4), GY],
      A2: [sx(d2), sy(H)], B2: [sx(d2), GY], C2: [sx(d2 + s2), GY] };
  }
  const RAY = geo.unit([K, 1]);                                       // 太阳光的方向（屏幕上：向右下）

  function row(g, cx, y, items, o){
    const size = o.size, tmp = S(g, "g", { opacity: 0 });
    const ws = items.map(it => typeof it === "string" ? T(tmp, 0, 0, it, { ...o, halo: false }).getComputedTextLength() : fracT(tmp, 0, 0, it.f[0], it.f[1], o));
    tmp.remove();
    const gap = 7, tot = ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1); let x = cx - tot / 2;
    const gg = S(g, "g", { opacity: o.opacity });
    items.forEach((it, i) => { if (typeof it === "string") T(gg, x, y + size * 0.35, it, { ...o, opacity: null }); else fracT(gg, x + ws[i] / 2, y, it.f[0], it.f[1], { ...o, opacity: null }); x += ws[i] + gap; });
    return gg;
  }
  /* 地面下的尺寸线 */
  function dim(g, x1, x2, y, text, color, op){
    if (op <= 0) return; const gg = S(g, "g", { opacity: op });
    const tx = T(gg, 0, 0, text, { size: 17, anchor: "middle", fill: color, weight: 600 }), w = tx.getComputedTextLength(), m = (x1 + x2) / 2;
    const inside = x2 - x1 > w + 18;
    tx.setAttribute("x", m); tx.setAttribute("y", inside ? y + 6 : y + 21);
    seg(gg, [x1, y - 6], [x1, y + 6], { color, width: 1.8 }); seg(gg, [x2, y - 6], [x2, y + 6], { color, width: 1.8 });
    if (inside){ seg(gg, [x1, y], [m - w / 2 - 5, y], { color, width: 1.8 }); seg(gg, [m + w / 2 + 5, y], [x2, y], { color, width: 1.8 }); }
    else seg(gg, [x1, y], [x2, y], { color, width: 1.8 });
  }
  /* 一根竿（物体）：从地面长出来 */
  function stick(g, top, base, t, col, op = 1){
    if (t <= 0) return; const tp = geo.lerp(base, top, easeOut(t));
    S(g, "rect", { x: base[0] - 5, y: tp[1], width: 10, height: base[1] - tp[1], fill: col, stroke: "ink", "stroke-width": 1.6, opacity: op });
  }
  const sunStart = (p, top) => { const t = (p[1] - top) / RAY[1]; return [p[0] - RAY[0] * t, top]; };

  return {
    id: "math-view-projection", subject: "数学", module: "视图与投影", title: "平行投影与中心投影",
    desc: "太阳光（平行投影）或路灯（中心投影，灯高 6 m）照一根竿，画光线和影子，用相似三角形算影长，最后比较两种投影：太阳光下影长与物高成正比，路灯下离灯越远影子越长。参数 d 在路灯时是竿到灯杆的距离，太阳光时只决定竿摆在哪。",
    kps: ["平行投影与中心投影", "太阳光下的影子（同一时刻物高与影长成比例）", "路灯下的影子（离灯越远影子越长）", "利用相似三角形求影长、物高"],
    params: [
      { key: "type", label: "光源", values: ["sun", "lamp"], names: ["太阳光", "路灯"] },
      { key: "H", label: "竿高", min: 1, max: 3, step: 0.5, unit: "m" },
      { key: "d", label: "竿到路灯的距离（太阳光时只定位置）", min: 1, max: 8, step: 0.5, unit: "m" } ],
    presets: [
      { name: "路灯下的影子", p: { type: "lamp", H: 1.5, d: 4 } },
      { name: "太阳光下的影子", p: { type: "sun", H: 2, d: 3 } },
      { name: "路灯：离灯很近", p: { type: "lamp", H: 2, d: 1 } },
      { name: "路灯：离灯很远", p: { type: "lamp", H: 3, d: 8 } },
      { name: "太阳光：高竿", p: { type: "sun", H: 3, d: 6 } } ],
    stepNames: ["光源", "物体", "光线", "影子", "算影长", "两种投影"],
    dur: [1300, 1300, 1500, 1400, 1600, 2000],
    caption(P, s){
      const B = build(P), H = num(P.H), d = num(P.d);
      if (B.sun) switch (s){
        case 0: return `太阳离我们非常远，射到地面的太阳光可以看成<b>平行光线</b>。`;
        case 1: return `地上立着一根竹竿 <i>AB</i> = ${H} m。同一时刻，旁边一根 1 m 的参照竿 <i>DE</i> 的影长 <i>EF</i> = ${num(K)} m。`;
        case 2: return `太阳光沿相互平行的直线照下来，经过竿顶 <i>A</i> 的光线落在地面上的点 <i>C</i>。`;
        case 3: return `<i>BC</i> 就是竹竿的影子。由平行光线形成的投影叫做<b>平行投影</b>。`;
        case 4: return `<i>AC</i> ∥ <i>DF</i>，所以 △<i>ABC</i> ∽ △<i>DEF</i>，${JY.fracH("<i>BC</i>", "<i>AB</i>")} = ${JY.fracH("<i>EF</i>", "<i>DE</i>")}，得 <b><i>BC</i> ${ap(B.s)} m</b>。`;
        default: return `把竹竿挪到别处，影长仍是 ${lenTxt(B.s2)}：<b>同一时刻，太阳光下影长与物高成正比</b>，与位置无关。`;
      }
      switch (s){
        case 0: return `路灯是一个点光源，灯 <i>P</i> 离地面 <i>PO</i> = ${LAMP} m，光线从这一点向四周射出。`;
        case 1: return `离灯杆 <i>OB</i> = ${d} m 处立着一根竹竿 <i>AB</i> = ${H} m。`;
        case 2: return `从灯 <i>P</i> 经过竿顶 <i>A</i> 的光线，落在地面上的点 <i>C</i>。`;
        case 3: return `<i>BC</i> 就是竹竿的影子。由同一点发出的光线形成的投影叫做<b>中心投影</b>。`;
        case 4: return `<i>AB</i> ∥ <i>PO</i>，所以 △<i>CAB</i> ∽ △<i>CPO</i>，${JY.fracH("<i>BC</i>", "<i>OC</i>")} = ${JY.fracH("<i>AB</i>", "<i>PO</i>")}，得 <b><i>BC</i> ${ap(B.s)} m</b>。`;
        default: return `把竹竿移到离灯 ${num(B.d2)} m 处，影长变为 ${lenTxt(B.s2)}：<b>路灯下，离灯越远，影子越长</b>。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { sun, A, Bp = B.B, C, O, Pt, D, E, F, u } = { ...B, Bp: B.B };
      T(g, 24, 38, sun ? "平行投影（太阳光）" : "中心投影（路灯）", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      // 地面
      seg(g, [40, GY], [930, GY], { color: "ink", width: 2.4 });
      for (let x = 50; x < 930; x += 22) seg(g, [x, GY + 1], [x - 9, GY + 10], { color: "aux", width: 1.2 });

      // —— 光源 ——
      if (sun){
        const c = [100, 100], r = 26 * easeOut(a0);
        if (a0 > 0){ S(g, "circle", { cx: c[0], cy: c[1], r, fill: "keyS", stroke: "key", "stroke-width": 2.4 });
          for (let i = 0; i < 8; i++){ const an = i * Math.PI / 4, p1 = [c[0] + Math.cos(an) * (r + 6), c[1] + Math.sin(an) * (r + 6)], p2 = [c[0] + Math.cos(an) * (r + 16), c[1] + Math.sin(an) * (r + 16)]; seg(g, p1, p2, { color: "key", width: 2.2, opacity: a0 }); }
          T(g, c[0] + 48, c[1] + 7, "太阳", { size: 19, fill: "key", weight: 600, opacity: a0 });
          // 平行的光线（示意）
          if (s === 0) for (let i = 0; i < 4; i++){ const st = [230 + i * 120, 150], en = geo.add(st, geo.mul(RAY, 140 * ease(sub(a0, 0.3 + i * 0.1, 0.8 + i * 0.05)))); seg(g, st, en, { color: "key", width: 2, dash: "8 6" }); }
        }
      } else if (a0 > 0){
        seg(g, O, Pt, { color: "ink", width: 5, progress: ease(sub(a0, 0, 0.5)) });
        if (a0 > 0.5){ const t = sub(a0, 0.5, 1);
          S(g, "circle", { cx: Pt[0], cy: Pt[1], r: 9 + 8 * t, fill: "keyS", opacity: t * 0.8 });
          dot(g, Pt, { r: 7, color: "key", opacity: t });
          labelPt(g, Pt, "`P`", { dir: [-1, -0.4], dist: 22, opacity: t });
          labelPt(g, O, "`O`", { dir: [-1, -0.55], dist: 18, opacity: t });
          T(g, O[0] - 14, (O[1] + Pt[1]) / 2 + 6, LAMP + " m", { size: 18, anchor: "end", fill: "aux", opacity: t }); }
      }

      // —— 物体（竹竿）——
      if (a1 > 0){
        stick(g, A, Bp, sub(a1, 0, 0.6), "obj");
        const t = sub(a1, 0.5, 1), rd = sun ? RAY : geo.unit(geo.sub(A, Pt)), up = [rd[1], -rd[0]];
        labelPt(g, A, "`A`", { dir: up, dist: 18, opacity: t });
        labelPt(g, Bp, "`B`", { dir: [-1, -0.6], dist: 18, opacity: t });
        T(g, A[0] - 12, (A[1] + GY) / 2 + 6, num(P.H) + " m", { size: 18, anchor: "end", fill: "aux", opacity: t });
        if (sun){
          stick(g, D, E, sub(a1, 0, 0.6), "obj");
          labelPt(g, D, "`D`", { dir: up, dist: 18, opacity: t });
          labelPt(g, E, "`E`", { dir: [-1, -0.6], dist: 18, opacity: t });
          T(g, D[0] - 12, (D[1] + GY) / 2 + 6, "1 m", { size: 18, anchor: "end", fill: "aux", opacity: t });
          dim(g, E[0], F[0], 460, "0.8 m", "aux", t);
          seg(g, E, F, { color: "ink", width: 7, opacity: t * 0.45 });
          seg(g, D, F, { color: "key", width: 2, dash: "8 6", opacity: t * 0.7 });
          labelPt(g, F, "`F`", { dir: [0.7, -0.7], dist: 16, opacity: t });
        } else dim(g, O[0], Bp[0], 460, num(P.d) + " m", "aux", t);
      }

      // —— 光线 ——
      if (a2 > 0){
        const st = sun ? sunStart(A, 150) : Pt, t = ease(a2);
        seg(g, st, C, { color: "key", width: 2.4, progress: t });
        if (sun) [-170, -85, 85].forEach(dx => { const q = [C[0] + dx, GY]; if (q[0] > 60 && q[0] < 920) seg(g, sunStart(q, 150), q, { color: "key", width: 1.8, dash: "8 6", progress: t, opacity: 0.6 }); });
        if (a2 > 0.6){ dot(g, C, { r: 5, color: "key", opacity: sub(a2, 0.6, 1) }); labelPt(g, C, "`C`", { dir: [0.7, -0.7], dist: 17, opacity: sub(a2, 0.6, 1) }); }
      }

      // —— 影子 ——
      if (a3 > 0){
        seg(g, Bp, C, { color: "ink", width: 8, progress: ease(sub(a3, 0, 0.6)), opacity: 0.55 });
        dim(g, Bp[0], C[0], 492, "影长 " + lenTxt(B.s), "key", sub(a3, 0.5, 1));
        if (s === 3) T(g, 480, 556, sun ? "平行光线形成的投影：平行投影" : "从一点发出的光线形成的投影：中心投影", { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.5, 1) });
      }

      // —— 相似三角形算影长 ——
      if (a4 > 0){
        const t = sub(a4, 0, 0.5) * (1 - a5 * 0.7);
        if (sun){ poly(g, [D, E, F], { fill: "okS", stroke: "ok", width: 2, opacity: t * 0.85 }); poly(g, [A, Bp, C], { fill: "altS", stroke: "alt", width: 2, opacity: t * 0.85 }); }
        else { poly(g, [Pt, O, C], { fill: "okS", stroke: "ok", width: 2, opacity: t * 0.55 }); poly(g, [A, Bp, C], { fill: "altS", stroke: "alt", width: 2, opacity: t * 0.9 }); }
        const op = sub(a4, 0.4, 1) * (1 - a5);
        if (op > 0){
          const sv = ap(B.s) + " m";
          if (sun) row(g, 480, 548, [{ f: ["`BC`", "`AB`"] }, "=", { f: ["`EF`", "`DE`"] }, "，", { f: ["`BC`", num(P.H)] }, "=", { f: [num(K), "1"] }, "，`BC` " + sv], { size: 24, fill: "alt", weight: 600, opacity: op });
          else row(g, 480, 548, [{ f: ["`BC`", "`BC` + " + num(P.d)] }, "=", { f: [num(P.H), String(LAMP)] }, "，`BC` " + sv], { size: 24, fill: "alt", weight: 600, opacity: op });
        }
      }

      // —— 比较：竿换个位置 ——
      if (a5 > 0){
        const t = sub(a5, 0, 0.4), t2 = sub(a5, 0.3, 0.8), { A2, B2, C2 } = B;
        stick(g, A2, B2, t, "obj", 0.75);
        seg(g, sun ? sunStart(A2, 150) : Pt, C2, { color: "ok", width: 2.2, dash: "8 6", progress: ease(t2) });
        seg(g, B2, C2, { color: "ink", width: 8, opacity: 0.35 * t2 });
        dim(g, B2[0], C2[0], 522, "新影长 " + lenTxt(B.s2), "ok", t2);
        T(g, 480, 574, sun ? "太阳光下：同一时刻，影长与物高成正比" : "路灯下：离灯越远，影子越长", { size: 24, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a5, 0.6, 1) });
      }
      if (a1 > 0) dot(g, A, { r: 4, opacity: a1 });
    }
  };
})());
