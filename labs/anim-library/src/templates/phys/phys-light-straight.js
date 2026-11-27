/* 光的直线传播：影子、小孔成像、日食、月食。影长、像高按相似三角形真实计算 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, lerp, num, geo, seg, poly, dot, pulse } = JY;
  const Y0 = 290, HALF = 165, H0 = 5;            // 光轴高度、光屏/板的半高（像素）、物体高度 cm
  const SHADE = "tH";                             // 影子：两种外观下都比底色深的颜色

  function ray(g, a, b, o = {}){
    const t = o.progress == null ? 1 : clamp(o.progress, 0, 1); if (t <= 0) return;
    const e = geo.lerp(a, b, t), col = o.color || "key", gg = S(g, "g", { opacity: o.opacity });
    seg(gg, a, e, { color: col, width: o.width || 2.4, dash: o.dash });
    const at = o.at == null ? 0.5 : o.at;
    if (o.arrow !== false && t >= at + 0.04){
      const u = geo.unit(geo.sub(b, a)), v = [-u[1], u[0]], m = geo.lerp(a, b, at), h = o.head || 7.5;
      poly(gg, [[m[0] + u[0] * h, m[1] + u[1] * h], [m[0] - u[0] * h + v[0] * h * 0.7, m[1] - u[1] * h + v[1] * h * 0.7], [m[0] - u[0] * h - v[0] * h * 0.7, m[1] - u[1] * h - v[1] * h * 0.7]], { fill: col, stroke: col, width: 1.2 });
    }
  }
  /* 尺寸线：水平 */
  function dimH(g, x0, x1, y, txt, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), col = o.color || "ok";
    seg(gg, [x0, y], [x1, y], { color: col, width: 1.6 }); seg(gg, [x0, y - 6], [x0, y + 6], { color: col, width: 1.6 }); seg(gg, [x1, y - 6], [x1, y + 6], { color: col, width: 1.6 });
    T(gg, (x0 + x1) / 2, y + (o.above ? -8 : 22), txt, { size: 18, anchor: "middle", fill: col });
  }
  /* 尺寸线：竖直，文字在 side 一侧 */
  function dimV(g, x, y0, y1, txt, side, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), col = o.color || "ok";
    seg(gg, [x, y0], [x, y1], { color: col, width: 1.6 }); seg(gg, [x - 6, y0], [x + 6, y0], { color: col, width: 1.6 }); seg(gg, [x - 6, y1], [x + 6, y1], { color: col, width: 1.6 });
    T(gg, x + side * 8, (y0 + y1) / 2 + 6, txt, { size: 18, anchor: side < 0 ? "end" : "start", fill: col });
  }
  /* 蜡烛：tip 是火焰尖（y），base 是底（y）；倒立时 tip 在下 */
  function candle(g, x, tip, base, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), Hh = base - tip, fl = Hh * 0.36, w = clamp(o.w || 14, 6, 40), dash = o.dash ? "6 4" : null;
    const yB = tip + fl;                                   // 火焰底 = 烛身顶
    S(gg, "rect", { x: x - w / 2, y: Math.min(yB, base), width: w, height: Math.abs(base - yB), fill: o.dash ? "none" : "obj", stroke: "ink", "stroke-width": 2, "stroke-dasharray": dash });
    const fw = w * 0.55, c1 = tip + fl * 0.55, c2 = yB;
    S(gg, "path", { d: `M${x} ${tip} Q${x + fw} ${c1} ${x} ${c2} Q${x - fw} ${c1} ${x} ${tip} Z`, fill: o.dash ? "none" : "keyS", stroke: "key", "stroke-width": 2, "stroke-dasharray": dash });
  }
  function screenRect(g, x, o = {}){
    S(g, "rect", { x: x - 5, y: Y0 - HALF, width: 10, height: 2 * HALF, fill: o.dash ? "none" : "soft", stroke: o.dash ? "aux" : "ink", "stroke-width": 2, "stroke-dasharray": o.dash ? "6 5" : null, opacity: o.opacity });
  }

  /* ---------- 影子与小孔成像：按 cm 算，再换成像素（横竖比例可以不同，直线和比例关系不变） ---------- */
  function buildLine(P){
    const u = P.u, v = P.v, m = v / u, pin = P.scene === "pinhole";
    const span = pin ? u + v : v, PX = Math.min(12, 720 / span), PY = Math.min(22, 290 / (H0 * Math.max(1, m)));
    const x0 = 480 - span * PX / 2;                     // 光源（或蜡烛）
    const xo = pin ? x0 : x0 + u * PX;                  // 物体（影子：木板；小孔：蜡烛）
    const xh = pin ? x0 + u * PX : null;                // 小孔
    const xs = x0 + span * PX;                          // 光屏（墙）
    const hh = H0 * PY / 2, Hi = H0 * m;                // 物体半高（像素）、影 / 像高（cm）
    return { u, v, m, pin, PX, PY, x0, xo, xh, xs, hh, Hi, hi: hh * m };
  }

  /* ---------- 日食、月食：太阳、挡光的天体、接收影子的天体 ---------- */
  function buildSky(P){
    const solar = P.scene === "solar", Y = 270;
    const Sc = solar ? [150, Y] : [130, Y], R = solar ? 100 : 80;
    const B = solar ? { c: [520, Y], r: 22 } : { c: [500, Y], r: 50 };   // 挡光的：日食是月球，月食是地球
    const D = B.c[0] - Sc[0], apex = [B.c[0] + D * B.r / (R - B.r), Y], cross = [B.c[0] - D * B.r / (R + B.r), Y];
    const Rc = solar ? { r: 75 } : { r: 19 };
    Rc.c = solar ? [apex[0] - 30 + 75, Y] : [720, Y];
    const xEnd = solar ? Rc.c[0] : 905;
    const a = Math.asin(R / (apex[0] - Sc[0])), b = Math.asin(B.r / (B.c[0] - cross[0]));
    const at = (p, ang, x) => [x, p[1] + (x - p[0]) * Math.tan(ang)];     // 过 p、倾角 ang 的直线在横坐标 x 处的点
    const ext = [-1, 1].map(sg => ({ sun: geo.foot(Sc, apex, at(apex, sg * a, apex[0] - 100)), blk: geo.foot(B.c, apex, at(apex, sg * a, apex[0] - 100)), ang: sg * a }));
    const int = [-1, 1].map(sg => ({ sun: geo.foot(Sc, cross, at(cross, sg * b, cross[0] + 100)), blk: geo.foot(B.c, cross, at(cross, sg * b, cross[0] + 100)), ang: sg * b }));
    // 本影：外公切线之间；半影：内公切线之外到外公切线
    const umbra = apex[0] <= xEnd ? [ext[0].blk, apex, ext[1].blk] : [ext[0].blk, at(apex, ext[0].ang, xEnd), at(apex, ext[1].ang, xEnd), ext[1].blk];
    const pen = [int[0].blk, at(cross, int[0].ang, xEnd), at(cross, int[1].ang, xEnd), int[1].blk];
    return { solar, Y, Sc, R, B, Rc, apex, cross, ext, int, umbra, pen, xEnd, at };
  }

  const SCN = { shadow: "影子", pinhole: "小孔成像", solar: "日食", lunar: "月食" };
  return {
    id: "phys-light-straight", subject: "物理", module: "光现象", title: "光的直线传播",
    desc: "四种情景：影子、小孔成像、日食、月食。影子和小孔成像给出物体（或蜡烛）到光源（或小孔）的距离 u、光屏（墙）到光源（或小孔）的距离 v，按相似三角形算出影长、像高；日食月食画出本影和半影。讲光沿直线传播及其现象时用。",
    kps: ["光在同种均匀介质中沿直线传播", "影子的形成", "小孔成像（倒立的实像）", "日食和月食的成因"],
    params: [
      { key: "scene", label: "情景", values: ["shadow", "pinhole", "solar", "lunar"], names: ["影子", "小孔成像", "日食", "月食"] },
      { key: "u", label: "u：物体到光源 / 小孔的距离", min: 10, max: 40, step: 5, unit: "cm", optional: true },
      { key: "v", label: "v：墙 / 光屏到光源 / 小孔的距离", min: 10, max: 60, step: 5, unit: "cm", optional: true } ],
    presets: [
      { name: "小孔成像（像比物大）", p: { scene: "pinhole", u: 20, v: 30 } },
      { name: "小孔成像（像比物小）", p: { scene: "pinhole", u: 30, v: 15 } },
      { name: "影子", p: { scene: "shadow", u: 15, v: 45 } },
      { name: "日食", p: { scene: "solar" } },
      { name: "月食", p: { scene: "lunar" } },
      { name: "填错的例子（影子：木板在墙后面）", p: { scene: "shadow", u: 40, v: 30 }, bad: true } ],
    validate(P){
      if (P.scene === "shadow" || P.scene === "pinhole"){
        if (P.u == null || P.v == null) return `“${SCN[P.scene]}”需要给出 u 和 v（单位 cm），例如 {"u": 20, "v": 40}。`;
        if (P.scene === "shadow" && P.u >= P.v) return `影子情景里木板要放在灯和墙之间：u（${num(P.u)} cm）必须小于 v（${num(P.v)} cm）。请减小 u 或增大 v。`;
      }
      return null;
    },
    stepNames: ["光源", "沿直线传播", "被挡住之后", "影和像的特点", "结论"],
    dur: [1300, 1600, 1800, 1700, 1300],
    caption(P, s){
      const sc = P.scene;
      if (sc === "shadow"){
        const L = buildLine(P), H = num(L.Hi, 1);
        return [`点亮一盏小灯（光源），在灯和墙之间立一块不透明的木板：木板到灯 ${num(P.u)} cm，墙到灯 ${num(P.v)} cm。`,
          `灯发出的光在空气中<b>沿直线传播</b>，射向四面八方，射到木板上的光被挡住。`,
          `擦着木板上、下边缘的两条光线之间，光照不到，墙上就出现了<b>影子</b>。`,
          `板高 5 cm，影高 5 × ${num(P.v)} ÷ ${num(P.u)} = ${H} cm。虚线是木板离灯远些时的影子：木板<b>离灯越近，影子越大</b>。`,
          `结论：光在<b>同种均匀介质中沿直线传播</b>；光被不透明的物体挡住，后面就形成影子。`][s];
      }
      if (sc === "pinhole"){
        const L = buildLine(P), H = num(L.Hi, 1), cmp = L.m > 1.001 ? "比烛焰大" : L.m < 0.999 ? "比烛焰小" : "与烛焰一样大";
        return [`在蜡烛和光屏之间放一块开有小孔的板：蜡烛到小孔 ${num(P.u)} cm，光屏到小孔 ${num(P.v)} cm。`,
          `烛焰上每一点都向四面八方发光，光<b>沿直线传播</b>，大部分被板挡住。`,
          `只有穿过小孔的光能射到光屏上：烛焰上方的光落到屏的下方，下方的光落到上方，成<b>倒立的实像</b>。`,
          `像高 5 × ${num(P.v)} ÷ ${num(P.u)} = ${H} cm，${cmp}。虚线是光屏移近小孔时的像：光屏<b>离小孔越远，像越大</b>。`,
          `结论：小孔成像是光沿直线传播形成的<b>倒立的实像</b>，像的形状与小孔的形状无关。`][s];
      }
      if (sc === "solar") return [`太阳是光源。月球运动到太阳和地球之间，三者几乎在<b>同一直线</b>上。`,
        `太阳光<b>沿直线传播</b>。从太阳边缘擦过月球的四条光线，围出了月球后面的影子区域。`,
        `不透明的月球挡住了太阳光，它的影子落在地球上。`,
        `在<b>本影</b>里完全看不到太阳，是<b>日全食</b>；在<b>半影</b>里只能看到一部分太阳，是<b>日偏食</b>。`,
        `结论：日食是<b>光沿直线传播</b>形成的——月球挡住了射向地球的太阳光。`][s];
      return [`太阳是光源。地球运动到太阳和月球之间，三者几乎在<b>同一直线</b>上。`,
        `太阳光<b>沿直线传播</b>。从太阳边缘擦过地球的四条光线，围出了地球后面的影子区域。`,
        `不透明的地球挡住了太阳光，月球进入地球的影子；月球自己不发光，就暗了下去。`,
        `月球全部进入地球的<b>本影</b>，是<b>月全食</b>；只有一部分进入本影，是<b>月偏食</b>。`,
        `结论：月食是<b>光沿直线传播</b>形成的——地球挡住了射向月球的太阳光。`][s];
    },
    draw(g, P, s, k){
      T(g, 24, 38, "光的直线传播 · " + SCN[P.scene], { size: 27, fill: "main", weight: 600, halo: false });
      const a = [0, 1, 2, 3, 4].map(i => vis(s, k, i));
      if (P.scene === "shadow") drawShadow(g, P, a, s);
      else if (P.scene === "pinhole") drawPinhole(g, P, a, s);
      else drawSky(g, P, a, s);
      const concl = P.scene === "shadow" ? ["木板离灯越近，影子越大", "光在同种均匀介质中沿直线传播"]
        : P.scene === "pinhole" ? ["光屏离小孔越远，像越大", "小孔成倒立的实像"]
        : ["", "光在同种均匀介质中沿直线传播"];
      if (a[3] > 0 && concl[0]) T(g, 480, 556, concl[0], { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: sub(a[3], 0.6, 1) * (1 - sub(a[4], 0, 0.4)) });
      if (a[4] > 0) T(g, 480, 556, concl[1], { size: 27, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a[4], 0.4, 1) });
    }
  };

  /* ---------- 影子 ---------- */
  function drawShadow(g, P, a, s){
    const L = buildLine(P), { x0, xo, xs, hh, hi } = L, Lp = [x0, Y0];
    // 墙
    S(g, "rect", { x: xs - 5, y: Y0 - HALF, width: 14, height: 2 * HALF, fill: "soft", stroke: "ink", "stroke-width": 2, opacity: a[0] });
    T(g, xs + 2, Y0 - HALF - 12, "墙", { size: 19, anchor: "middle", opacity: sub(a[0], 0.4, 0.8) });
    // 光线：从灯射向四面八方，碰到木板或墙就停
    if (a[1] > 0){
      const rg = S(g, "g", { opacity: a[2] > 0 ? 1 - 0.55 * sub(a[2], 0, 0.4) : null });
      const n = 11;
      for (let j = 0; j < n; j++){
        const th = geo.rad(-52 + 104 * j / (n - 1)), d = [Math.cos(th), Math.sin(th)];
        const yo = Y0 + (xo - x0) * d[1] / d[0];
        let end;
        if (Math.abs(yo - Y0) <= hh) end = [xo - 3, yo];
        else { const yw = Y0 + (xs - x0) * d[1] / d[0];
          if (Math.abs(yw - Y0) <= HALF) end = [xs - 5, yw];
          else { const yl = yw < Y0 ? 78 : 470, t = (yl - Y0) / d[1]; end = [x0 + d[0] * t, yl]; } }
        ray(rg, Lp, end, { progress: ease(sub(a[1], 0.05 * (j % 3), 0.7 + 0.1 * (j % 3))), at: 0.45 });
      }
    }
    // 影子：擦过木板上下边缘的两条光线
    if (a[2] > 0){
      const t1 = [xs - 5, Y0 - hi], b1 = [xs - 5, Y0 + hi];
      shade(g, [[xo, Y0 - hh], t1, b1, [xo, Y0 + hh]], false, sub(a[2], 0.4, 0.8));
      ray(g, Lp, t1, { width: 2.6, progress: ease(sub(a[2], 0, 0.45)), at: 0.25 });
      ray(g, Lp, b1, { width: 2.6, progress: ease(sub(a[2], 0, 0.45)), at: 0.25 });
      S(g, "rect", { x: xs - 5, y: Y0 - hi, width: 14, height: 2 * hi, fill: SHADE, opacity: 0.75 * sub(a[2], 0.45, 0.8) });
      T(g, xs + 18, Y0 + 7, "影子", { size: 20, fill: "key", weight: 600, opacity: sub(a[2], 0.6, 1) * (1 - sub(a[3], 0, 0.3)) });
    }
    // 影和像的特点：尺寸、木板远一些时的影子（虚线）
    if (a[3] > 0){
      const u2 = P.u + (P.v - P.u) * 0.5, xo2 = x0 + u2 * L.PX, hi2 = hh * P.v / u2, gq = sub(a[3], 0.35, 0.7);
      seg(g, [xo2, Y0 - hh], [xo2, Y0 + hh], { color: "aux", width: 2, dash: "5 4", opacity: gq });
      [[-1, -hh, -hi2], [1, hh, hi2]].forEach(([sg, h1, h2]) => seg(g, [xo2, Y0 + h1], [xs - 5, Y0 + h2], { color: "aux", width: 1.6, dash: "5 5", opacity: gq }));
      seg(g, [xs + 13, Y0 - hi2], [xs + 13, Y0 + hi2], { color: "aux", width: 3, dash: "6 4", opacity: gq });
      dimV(g, xo - 16, Y0 - hh, Y0 + hh, "5 cm", -1, { opacity: sub(a[3], 0, 0.3) });
      dimV(g, xs + 30, Y0 - hi, Y0 + hi, num(L.Hi, 1) + " cm", 1, { opacity: sub(a[3], 0.1, 0.4) });
    }
    // 木板、灯（压在光线上面）
    S(g, "rect", { x: xo - 4, y: Y0 - hh, width: 8, height: 2 * hh, fill: "obj", stroke: "ink", "stroke-width": 2, opacity: sub(a[0], 0.2, 0.6) });
    T(g, xo, Y0 - hh - 12, "木板", { size: 19, anchor: "middle", opacity: sub(a[0], 0.4, 0.8) });
    lamp(g, Lp, sub(a[0], 0, 0.4));
    T(g, x0, Y0 - 30, "光源", { size: 19, anchor: "middle", opacity: sub(a[0], 0.3, 0.7) });
    // 距离
    dimH(g, x0, xo, 474, num(P.u) + " cm", { above: true, opacity: sub(a[0], 0.5, 1) });
    dimH(g, x0, xs, 500, num(P.v) + " cm", { opacity: sub(a[0], 0.6, 1) });
  }
  function lamp(g, p, op){
    if (op <= 0) return;
    const gg = S(g, "g", { opacity: op < 1 ? op : null });
    for (let j = 0; j < 8; j++){ const t = j * Math.PI / 4; seg(gg, [p[0] + 13 * Math.cos(t), p[1] + 13 * Math.sin(t)], [p[0] + 19 * Math.cos(t), p[1] + 19 * Math.sin(t)], { color: "key", width: 2 }); }
    S(gg, "circle", { cx: p[0], cy: p[1], r: 9, fill: "keyS", stroke: "key", "stroke-width": 2.2 });
  }

  /* ---------- 小孔成像 ---------- */
  function drawPinhole(g, P, a, s){
    const L = buildLine(P), { x0, xh, xs, hh, hi, m } = L, tip = [x0, Y0 - hh], base = [x0, Y0 + hh], H = [xh, Y0];
    // 板（中间有小孔）、光屏
    const bo = a[0];
    S(g, "rect", { x: xh - 4, y: Y0 - HALF, width: 8, height: HALF - 4, fill: "ink", opacity: bo });
    S(g, "rect", { x: xh - 4, y: Y0 + 4, width: 8, height: HALF - 4, fill: "ink", opacity: bo });
    T(g, xh, Y0 - HALF - 12, "小孔", { size: 19, anchor: "middle", opacity: sub(a[0], 0.4, 0.8) });
    screenRect(g, xs, { opacity: bo });
    T(g, xs, Y0 - HALF - 12, "光屏", { size: 19, anchor: "middle", opacity: sub(a[0], 0.4, 0.8) });
    // 光线：烛焰尖向四面八方发光，大多被板挡住
    if (a[1] > 0){
      const rg = S(g, "g", { opacity: a[2] > 0 ? 1 - 0.6 * sub(a[2], 0, 0.4) : null });
      const ys = [-150, -105, -62, -26, 34, 74, 118, 158];
      ys.forEach((dy, j) => { const yb = Y0 + dy * (HALF - 8) / 158; ray(rg, tip, [xh - 4, yb], { progress: ease(sub(a[1], 0.04 * (j % 4), 0.75 + 0.06 * (j % 4))), at: 0.5 }); });
    }
    // 穿过小孔的光线，倒立的像
    if (a[2] > 0){
      const iTip = [xs - 5, Y0 + hi], iBase = [xs - 5, Y0 - hi];
      ray(g, tip, iTip, { width: 2.6, progress: ease(sub(a[2], 0, 0.5)), at: 0.25 });
      ray(g, base, iBase, { width: 2.6, color: "main", progress: ease(sub(a[2], 0.1, 0.6)), at: 0.25 });
      candle(g, xs, Y0 + hi, Y0 - hi, { w: 14 * m, opacity: sub(a[2], 0.55, 0.9) });
      if (s === 2) pulse(g, H, sub(a[2], 0.1, 0.5), "key", 6);
      T(g, xs + 16, Y0 + 7, "倒立的像", { size: 20, fill: "key", weight: 600, opacity: sub(a[2], 0.7, 1) * (1 - sub(a[3], 0, 0.3)) });
    }
    // 影和像的特点：光屏移近小孔时（虚线）像变小
    if (a[3] > 0){
      const v2 = P.v / 2, xs2 = xh + v2 * L.PX, hi2 = hh * v2 / P.u, gq = sub(a[3], 0.35, 0.7);
      screenRect(g, xs2, { dash: true, opacity: gq });
      candle(g, xs2, Y0 + hi2, Y0 - hi2, { w: 14 * v2 / P.u, dash: true, opacity: gq });
      dimV(g, x0 - 22, Y0 - hh, Y0 + hh, "5 cm", -1, { opacity: sub(a[3], 0, 0.3) });
      dimV(g, xs + 26, Y0 - hi, Y0 + hi, num(L.Hi, 1) + " cm", 1, { opacity: sub(a[3], 0.1, 0.4) });
    }
    candle(g, x0, tip[1], base[1], { opacity: sub(a[0], 0, 0.5) });
    T(g, x0, Y0 - Math.max(hh, 0) - 14, "蜡烛", { size: 19, anchor: "middle", opacity: sub(a[0], 0.3, 0.7) });
    dimH(g, x0, xh, 482, num(P.u) + " cm", { opacity: sub(a[0], 0.5, 1) });
    dimH(g, xh, xs, 482, num(P.v) + " cm", { opacity: sub(a[0], 0.6, 1) });
  }

  /* ---------- 日食、月食 ---------- */
  /* 斜线填充（两种外观下都看得见）：gap 越小越密 */
  function hatch(g, gap){
    const id = JY.uid("hatch"), pat = S(S(g, "defs", {}), "pattern", { id, width: gap, height: gap, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
    S(pat, "line", { x1: 0, y1: 0, x2: 0, y2: gap, stroke: "aux", "stroke-width": 1.5 });
    return `url(#${id})`;
  }
  function shade(g, pts, dense, op){
    poly(g, pts, { fill: SHADE, stroke: "none", fillOpacity: dense ? 0.5 : 0.14, opacity: op });
    poly(g, pts, { fill: hatch(g, dense ? 6 : 13), stroke: "none", opacity: op });
  }
  function drawSky(g, P, a, s){
    const K = buildSky(P), { solar, Y, Sc, R, B, Rc, ext, int, umbra, pen, xEnd, at } = K;
    const moon = solar ? B : Rc, earth = solar ? Rc : B;
    const cid = JY.uid("sky"), cp = S(S(g, "defs", {}), "clipPath", { id: cid }); S(cp, "rect", { x: 0, y: 64, width: xEnd, height: 410 });
    const cl = S(g, "g", { "clip-path": `url(#${cid})` });
    // 影子区域（先画，天体压在上面）
    if (a[2] > 0){
      shade(cl, pen, false, sub(a[2], 0.2, 0.6));
      shade(cl, umbra, true, sub(a[2], 0.4, 0.8));
    }
    // 天体
    S(g, "circle", { cx: Sc[0], cy: Sc[1], r: R * easeOut(sub(a[0], 0, 0.5)), fill: "keyS", stroke: "key", "stroke-width": 2.4 });
    T(g, Sc[0], Y + R + 30, "太阳（光源）", { size: 19, anchor: "middle", fill: "key", opacity: sub(a[0], 0.3, 0.7) });
    const bodies = sub(a[0], 0.4, 0.9);
    S(g, "circle", { cx: earth.c[0], cy: earth.c[1], r: earth.r, fill: "mainS", stroke: "main", "stroke-width": 2.4, opacity: bodies });
    S(g, "circle", { cx: moon.c[0], cy: moon.c[1], r: moon.r, fill: "soft", stroke: "ink", "stroke-width": 2.2, opacity: bodies });
    seg(g, [Sc[0] + R + 6, Y], [solar ? earth.c[0] - earth.r - 6 : moon.c[0] - moon.r - 6, Y], { color: "aux", width: 1.4, dash: "4 6", opacity: bodies * (1 - sub(a[1], 0, 0.3)) });
    if (a[2] > 0){
      if (solar){
        // 落在地球表面上的影子：半影一段、本影一小段
        const hit = (p, ang) => { const r = geo.lineCircle(p, at(p, ang, p[0] + 100), earth.c, earth.r)[0]; let t = Math.atan2(r[1] - earth.c[1], r[0] - earth.c[0]) * 180 / Math.PI; return t < 0 ? t + 360 : t; };
        const pa = int.map(e => hit(K.cross, e.ang)), ua = ext.map(e => hit(K.apex, e.ang));
        JY.arc(g, earth.c, earth.r, Math.min(...pa), Math.max(...pa), { color: SHADE, width: 8, opacity: 0.5 * sub(a[2], 0.5, 0.9) });
        JY.arc(g, earth.c, earth.r, Math.min(...ua) - 1, Math.max(...ua) + 1, { color: SHADE, width: 9, opacity: sub(a[2], 0.6, 1) });
      } else {
        // 月球进入本影，变暗
        S(g, "circle", { cx: moon.c[0], cy: moon.c[1], r: moon.r, fill: SHADE, opacity: 0.7 * sub(a[2], 0.5, 1) });
        S(g, "circle", { cx: moon.c[0], cy: moon.c[1], r: moon.r, fill: "none", stroke: "ink", "stroke-width": 2.2 });
      }
    }
    // 光线：太阳边缘擦过挡光天体的四条
    if (a[1] > 0){
      const go = s >= 2 ? 0.8 : 1, rg = S(cl, "g", { opacity: go < 1 ? go : null });
      ext.forEach((e, j) => { const end = solar ? at(K.apex, e.ang, Math.min(K.apex[0], xEnd)) : umbra[j ? 2 : 1]; ray(rg, e.sun, end, { progress: ease(sub(a[1], 0.05 * j, 0.6 + 0.05 * j)), width: 2, at: 0.3 }); });
      int.forEach((e, j) => ray(rg, e.sun, at(K.cross, e.ang, xEnd), { progress: ease(sub(a[1], 0.3 + 0.05 * j, 0.95 + 0.05 * j)), width: 2, color: "key", dash: "8 5", at: 0.3 }));
    }
    T(g, moon.c[0], moon.c[1] - moon.r - 14, "月球", { size: 19, anchor: "middle", opacity: sub(a[0], 0.6, 1) });
    T(g, earth.c[0], earth.c[1] + earth.r + 28, "地球", { size: 19, anchor: "middle", fill: "main", opacity: sub(a[0], 0.6, 1) });
    // 本影、半影与看到的现象
    if (a[3] > 0){
      const xu = solar ? lerp(B.c[0], K.apex[0], 0.45) : moon.c[0] - moon.r - 30;
      const xp = solar ? lerp(B.c[0], earth.c[0] - earth.r, 0.75) : moon.c[0] + 70;
      const ylo = at(K.cross, int[1].ang, xp)[1], yhi = at(K.apex, ext[0].ang, xp)[1], pyp = lerp(Math.min(ylo, yhi), Math.max(ylo, yhi), 0.5);
      const lo = sub(a[3], 0, 0.4);
      seg(g, [xu, Y - 4], [xu - 24, Y - 128], { color: "ink", width: 1.4, opacity: lo });
      T(g, xu - 24, Y - 136, "本影", { size: 20, anchor: "middle", weight: 600, opacity: lo });
      seg(g, [xp, pyp], [xp + 6, Y + 152], { color: "ink", width: 1.4, opacity: lo });
      T(g, xp + 6, Y + 174, "半影", { size: 20, anchor: "middle", weight: 600, opacity: lo });
      // 看到的样子
      const io = sub(a[3], 0.45, 0.9), ig = S(g, "g", { opacity: io }), iy = 504;
      if (solar){
        S(ig, "circle", { cx: 150, cy: iy, r: 18, fill: SHADE, stroke: "key", "stroke-width": 3 });
        T(ig, 178, iy + 7, "本影里：日全食", { size: 19 });
        S(ig, "circle", { cx: 600, cy: iy, r: 18, fill: "keyS", stroke: "key", "stroke-width": 2 });
        S(ig, "circle", { cx: 613, cy: iy - 6, r: 17, fill: SHADE });
        T(ig, 642, iy + 7, "半影里：日偏食", { size: 19 });
      } else {
        S(ig, "circle", { cx: 150, cy: iy, r: 18, fill: SHADE, stroke: "aux", "stroke-width": 2 });
        T(ig, 178, iy + 7, "全部进入本影：月全食", { size: 19 });
        S(ig, "circle", { cx: 580, cy: iy, r: 18, fill: "soft", stroke: "aux", "stroke-width": 2 });
        S(ig, "path", { d: `M${580 - 18} ${iy} A18 18 0 0 1 ${580 + 18} ${iy} Q580 ${iy - 6} ${580 - 18} ${iy} Z`, fill: SHADE });
        T(ig, 608, iy + 7, "部分进入本影：月偏食", { size: 19 });
      }
    }
  }
})());
