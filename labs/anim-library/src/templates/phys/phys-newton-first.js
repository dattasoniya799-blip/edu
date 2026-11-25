/* 牛顿第一定律 —— 阻力对物体运动的影响（斜面小车实验）+ 理想推理 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, pulse } = JY;
  /* 四种表面：阻力约为小车重力的 mu 倍（示意取值），滑行距离 s = h / mu（能量全部被阻力消耗） */
  const LANES = [
    { key: "towel", name: "毛巾", mu: 0.5 },
    { key: "cotton", name: "棉布", mu: 0.25 },
    { key: "wood", name: "木板", mu: 0.1 },
    { key: "smooth", name: "光滑", mu: 0 } ];
  const YB = [146, 250, 354, 458];                 // 每条跑道水平面的位置
  const XL = 92, XS = 200, SH = 66, HMAX = 18;     // 斜面：竖直边 x、底端 x、高度（像素，代表 18 cm）
  const CLEN = 36, KX = 4.5;                       // 小车长；水平方向每厘米像素
  const X0 = XS + CLEN / 2 + 2, XEND = 868;        // 小车（中心）在水平面上的起点；光滑面上画到的位置
  const SLA = Math.atan2(SH, XS - XL) * 180 / Math.PI;

  function build(P){
    const h = P.h, hp = h / HMAX * SH;
    const lanes = LANES.map((L, i) => {
      const yb = YB[i], R = [XS - (XS - XL) * hp / SH, yb - hp];
      const s = L.mu > 0 ? h / L.mu : Infinity;               // cm
      return { ...L, i, yb, R, s, sPx: L.mu > 0 ? s * KX : XEND - X0, T: L.mu > 0 ? 1 / L.mu : Infinity };
    });
    const focus = Math.max(0, LANES.findIndex(L => L.key === (P.surface || "wood")));
    return { h, hp, lanes, focus };
  }
  /* 沿“斜面 → 水平面”这条路走过比例 u 时，小车着地点和倾角 */
  function slidePos(L, u){
    const B = [XS, L.yb], l1 = Math.hypot(B[0] - L.R[0], B[1] - L.R[1]), l2 = X0 - XS, d = u * (l1 + l2);
    if (d <= l1){ const t = l1 > 0 ? d / l1 : 1; return { p: [lerp(L.R[0], B[0], t), lerp(L.R[1], B[1], t)], ang: SLA }; }
    return { p: [XS + (d - l1), L.yb], ang: 0 };
  }
  function car(g, p, ang, o = {}){
    const gg = S(g, "g", { transform: `translate(${p[0].toFixed(1)} ${p[1].toFixed(1)}) rotate(${ang.toFixed(2)})`, opacity: o.opacity });
    S(gg, "rect", { x: -CLEN / 2, y: -19, width: CLEN, height: 12, rx: 3, fill: "obj", stroke: o.color || "ink", "stroke-width": 2.2 });
    [-10, 10].forEach(x => S(gg, "circle", { cx: x, cy: -5, r: 5, fill: "bg", stroke: o.color || "ink", "stroke-width": 2.2 }));
    return gg;
  }
  function strip(g, L, op){
    const gg = S(g, "g", { opacity: op }), y = L.yb, x1 = 936;
    if (L.key === "smooth"){ S(gg, "rect", { x: XS, y, width: x1 - XS, height: 8, fill: "mainS" }); }
    else {
      S(gg, "rect", { x: XS, y, width: x1 - XS, height: 8, fill: L.key === "towel" ? "shade" : "soft" });
      if (L.key === "towel") for (let x = XS + 4; x < x1; x += 7) S(gg, "line", { x1: x, y1: y + 1, x2: x + 3, y2: y + 7, stroke: "aux", "stroke-width": 1.4 });
      if (L.key === "cotton") for (let x = XS + 6; x < x1; x += 12) S(gg, "line", { x1: x, y1: y + 2, x2: x, y2: y + 7, stroke: "aux", "stroke-width": 1.2 });
      if (L.key === "wood") [y + 3, y + 6].forEach((yy, j) => S(gg, "line", { x1: XS + 10 + j * 30, y1: yy, x2: x1 - 20 + j * 10, y2: yy, stroke: "aux", "stroke-width": 1 }));
    }
    S(gg, "line", { x1: XS, y1: y, x2: x1, y2: y, stroke: "ink", "stroke-width": 2.4 });
    // 斜面
    S(gg, "polygon", { points: `${XL},${y - SH} ${XS},${y} ${XL},${y}`, fill: "soft", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
    return gg;
  }
  // 小车在水平面上第 t（0→1，到停下）时刻的中心位置：匀减速
  const posAt = (L, t) => X0 + L.sPx * (1 - (1 - t) * (1 - t));

  return {
    id: "phys-newton-first", subject: "物理", module: "运动和力", title: "牛顿第一定律",
    desc: "斜面小车实验：小车从同一高度滑下，在毛巾、棉布、木板表面上滑行的距离按阻力真实计算，再推理到光滑表面，得出牛顿第一定律。讲阻力对运动的影响、牛顿第一定律时用。",
    kps: ["阻力对物体运动的影响", "牛顿第一定律", "控制变量法（同一高度滑下）", "科学推理法（实验 + 推理）"],
    params: [
      { key: "h", label: "释放高度 h", min: 5, max: 15, step: 1, unit: "cm" },
      { key: "surface", label: "重点看的表面", values: ["towel", "cotton", "wood", "smooth"], names: ["毛巾", "棉布", "木板", "光滑（推理）"], optional: true } ],
    presets: [
      { name: "标准实验（h = 10 cm）", p: { h: 10, surface: "wood" } },
      { name: "重点看毛巾表面", p: { h: 10, surface: "towel" } },
      { name: "重点看棉布表面", p: { h: 8, surface: "cotton" } },
      { name: "推理：绝对光滑", p: { h: 12, surface: "smooth" } },
      { name: "释放高度最低", p: { h: 5, surface: "wood" } },
      { name: "释放高度最高", p: { h: 15, surface: "wood" } } ],
    stepNames: ["同一高度滑下", "毛巾表面", "棉布表面", "木板表面", "比较速度变化", "推理：没有阻力", "牛顿第一定律"],
    dur: [1700, 1500, 1700, 2300, 2200, 2400, 1400],
    caption(P, s){
      const { h, lanes, focus } = build(P), F = lanes[focus];
      switch (s){
        case 0: return `让小车从斜面上<b>同一高度</b> <i>h</i> = ${num(h)} cm 处由静止滑下，这样小车到达水平面时的<b>速度相同</b>。`;
        case 1: return `水平面铺上毛巾：表面最粗糙，小车受到的阻力最大，只滑行了 <b>${num(lanes[0].s)} cm</b> 就停下。`;
        case 2: return `换成棉布：阻力小一些，小车滑行了 <b>${num(lanes[1].s)} cm</b>，比在毛巾上远。`;
        case 3: return `换成木板：阻力最小，小车滑行了 <b>${num(lanes[2].s)} cm</b>，最远。`;
        case 4: return `每隔相同时间记下小车位置：阻力越小，速度减小得越慢，滑行得越远。` + (F.mu > 0 ? `${F.name}上共滑行 ${num(F.s)} cm。` : "");
        case 5: return `推理：如果表面绝对光滑，小车不受阻力，速度就不会减小，它将以到达水平面时的速度<b>永远做匀速直线运动</b>。`;
        default: return `<b>牛顿第一定律</b>：一切物体在没有受到力的作用时，总保持静止状态或匀速直线运动状态。它是在实验基础上推理得出的。`;
      }
    },
    draw(g, P, s, k){
      const { h, hp, lanes, focus } = build(P);
      T(g, 24, 38, "牛顿第一定律", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
      T(g, 936, 38, "小车从 `h` = " + num(h) + " cm 处由静止滑下", { size: 19, anchor: "end", fill: "aux", halo: false, opacity: sub(a0, 0, 0.3) });

      lanes.forEach(L => {
        const smooth = L.mu === 0, show = smooth ? sub(a5, 0, 0.2) : sub(a0, 0, 0.25);
        if (show <= 0) return;
        strip(g, L, show);
        const isF = L.i === focus;
        T(g, XS + 6, L.yb + 29, L.name + "表面" + (smooth ? "（设想）" : ""), { size: 18, fill: isF ? "key" : "ink", weight: isF ? 600 : 400, opacity: show });
        // 同一高度：高度标记
        const gh = S(g, "g", { opacity: show });
        S(gh, "line", { x1: L.R[0], y1: L.R[1], x2: XL, y2: L.R[1], stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "5 4" });
        S(gh, "line", { x1: XL - 12, y1: L.R[1], x2: XL - 12, y2: L.yb, stroke: "aux", "stroke-width": 1.6 });
        S(gh, "line", { x1: XL - 17, y1: L.R[1], x2: XL - 7, y2: L.R[1], stroke: "aux", "stroke-width": 1.6 });
        T(gh, XL - 20, (L.R[1] + L.yb) / 2 + 6, "`h`", { size: 18, anchor: "end", fill: "aux" });

        // 小车的位置
        let pos, tH = 0, slideU = 0, moving = false;
        if (!smooth){
          slideU = s === 0 ? Math.pow(sub(k, 0.25, 1), 2) : 1;
          tH = vis(s, k, L.i + 1);
          moving = s === L.i + 1 && k < 1;
        } else {
          slideU = Math.pow(sub(a5, 0.12, 0.34), 2);
          tH = sub(a5, 0.34, 0.92);
          moving = s === 5 && k < 0.92;
        }
        if (tH <= 0) pos = slidePos(L, slideU);
        else pos = { p: [smooth ? lerp(X0, XEND, tH) : posAt(L, tH), L.yb], ang: 0 };

        // 第 5 步：每隔相同时间小车的位置（频闪点）
        const dotK = smooth ? (s >= 5 ? tH : 0) : sub(a4, 0, 0.85);
        if (dotK > 0){
          const col = isF ? "key" : "main";
          if (!smooth){
            const n = Math.round(L.T / lanes[0].T * 4), tNow = dotK * lanes[2].T / L.T; // 三条跑道用同一个时钟，毛巾上 4 个间隔
            for (let j = 0; j <= n; j++){ const tj = j / n; if (tj > tNow + 1e-9) break;
              S(g, "circle", { cx: posAt(L, tj), cy: L.yb + 4, r: 3.4, fill: col }); }
          } else {
            const step = h * KX;                  // 光滑面上每个间隔走 v0·Δt = 毛巾上总距离（2h）的一半 = h
            for (let x = X0; x <= lerp(X0, XEND, dotK) + 0.5; x += step) S(g, "circle", { cx: x, cy: L.yb + 4, r: 3.4, fill: col });
          }
        }
        car(g, pos.p, pos.ang, { color: isF && s >= 4 ? "key" : "ink" });
        if (moving && tH > 0 && !smooth){ const v = 1 - tH; if (v > 0.05) arrow(g, pos.p[0] + 22, L.yb - 12, pos.p[0] + 22 + 34 * v, L.yb - 12, "main", 2.6, { head: 9 }); }

        // 停下后写滑行距离
        if (!smooth && tH > 0){
          const op = sub(tH, 0.85, 1), xF = posAt(L, 1) + CLEN / 2, txt = num(L.s) + " cm";
          const w = txt.length * 9.5 + 6;
          if (xF + 8 + w < 934) T(g, xF + 8, L.yb - 8, txt, { size: 18, fill: isF ? "key" : "main", weight: 600, opacity: op });
          else T(g, xF, L.yb - 32, txt, { size: 18, anchor: "end", fill: isF ? "key" : "main", weight: 600, opacity: op });
        }
        if (smooth && tH > 0){
          const op = sub(tH, 0.7, 1);
          arrow(g, XEND + CLEN / 2 + 6, L.yb - 12, 936, L.yb - 12, "main", 2.4, { head: 10, dash: "6 5", opacity: op });
          T(g, 936, L.yb - 46, "不受阻力：速度不变，一直运动下去", { size: 19, anchor: "end", fill: isF ? "key" : "main", weight: 600, opacity: op });
        }
      });

      // 结论
      if (a4 > 0){
        const gl = S(g, "g", { opacity: sub(a4, 0, 0.2) });
        S(gl, "circle", { cx: 700, cy: YB[0] + 23, r: 3.4, fill: "main" });
        T(gl, 710, YB[0] + 29, "每隔相同时间小车的位置", { size: 17, fill: "aux" });
      }
      if (a4 > 0) T(g, 480, 552, "阻力越小，速度减小得越慢，滑行得越远", { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.6, 1) * (1 - a6) });
      if (a6 > 0){
        const gg = S(g, "g", { opacity: a6 });
        S(gg, "rect", { x: 110, y: 504, width: 740, height: 84, rx: 10, fill: "soft" });
        S(gg, "rect", { x: 110, y: 504, width: 6, height: 84, fill: "key" });
        T(gg, 480, 536, "牛顿第一定律", { size: 23, anchor: "middle", fill: "key", weight: 600, halo: false });
        T(gg, 480, 572, "一切物体在没有受到力的作用时，总保持静止状态或匀速直线运动状态。", { size: 21, anchor: "middle", halo: false });
      }
    }
  };
})());
