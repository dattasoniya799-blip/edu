/* 弹簧测力计 —— 竖直悬挂的弹簧测力计（量程 5 N，分度值 0.2 N）。指针位置按拉力真实计算：每牛 30 像素；
 * 左下画伸长量–拉力图象，右边放大读数，最后给出使用注意。 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, num, seg, dot, pulse, card } = JY;
  const CX = 480, TOPP = 98, Y0 = 146, PX = 30, CB = 312, R = CB - Y0 + 16;   // 弹簧中心线、顶板、零刻度、每牛像素、外壳底、指针到挂钩的距离
  const XL = 404, XR = 556, TK = 510;                                            // 外壳左右、刻度线起点
  const ZOOM = [624, 76, 920, 300], ZM = 92;                                    // 放大框、放大后每牛像素
  const yOf = F => Y0 + F * PX;

  function info(F){
    const n = Math.round(F / 0.2), major = Math.floor(n / 5 + 1e-9), minor = n - major * 5;
    return { n, major, minor };
  }
  function spring(g, y1, o = {}){
    const pts = [[CX, TOPP], [CX, TOPP + 6]], n = 11, h = (y1 - 8 - (TOPP + 6)) / n;
    for (let i = 0; i < n; i++) pts.push([CX + (i % 2 ? 12 : -12), TOPP + 6 + h * (i + 0.5)]);
    pts.push([CX, y1 - 8], [CX, y1]);
    S(g, "polyline", { points: pts.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), fill: "none", stroke: o.color || "ink", "stroke-width": 2.2, "stroke-linejoin": "round" });
  }
  function bracket(g, x, ya, yb, color, op){
    const gg = S(g, "g", { opacity: op });
    S(gg, "path", { d: `M${x + 7} ${ya} L${x} ${ya} L${x} ${yb} L${x + 7} ${yb}`, fill: "none", stroke: color, "stroke-width": 2 });
    return gg;
  }

  return {
    id: "phys-force-spring", subject: "物理", module: "力", title: "弹簧测力计",
    desc: "竖直挂一个物体，弹簧测力计（量程 5 N、分度值 0.2 N）的弹簧伸长、指针移到对应刻度；讲伸长量与拉力成正比、刻度均匀、如何读数和使用注意。给出拉力（示数）即可。",
    kps: ["弹簧测力计的原理", "弹簧测力计的读数（量程、分度值）", "弹簧测力计的使用方法", "弹力"],
    params: [
      { key: "F", label: "拉力（示数）", min: 0.2, max: 5, step: 0.2, unit: "N" } ],
    presets: [
      { name: "示数 2.6 N", p: { F: 2.6 } },
      { name: "整牛读数 3 N", p: { F: 3 } },
      { name: "很小的力 0.4 N", p: { F: 0.4 } },
      { name: "满量程 5 N", p: { F: 5 } },
      { name: "填错的例子（不在刻度线上）", p: { F: 2.5 }, bad: true } ],
    validate(P){
      const n = P.F / 0.2; if (Math.abs(n - Math.round(n)) > 1e-6) return `拉力 ${num(P.F)} N 不在刻度线上：这个测力计的分度值是 0.2 N，请填 0.2 的整数倍，如 ${num(Math.floor(n) * 0.2)} 或 ${num(Math.ceil(n) * 0.2)}。`;
      return null;
    },
    stepNames: ["弹簧原长", "挂物伸长", "标上刻度", "读数", "使用注意"],
    caption(P, s){
      const F = num(P.F), { major, minor } = info(P.F);
      switch (s){
        case 0: return `弹簧测力计的核心是一根<b>弹簧</b>。不挂物体时弹簧的长度叫<b>原长</b>，这时指针所在的位置就是零刻度。`;
        case 1: return `挂上物体，弹簧被拉长了 ${F} cm。在弹性限度内，<b>弹簧的伸长量跟它受到的拉力成正比</b>。`;
        case 2: return `伸长量与拉力成正比，所以刻度是<b>均匀</b>的：每 1 N 一大格，每大格分成 5 小格。`;
        case 3: return `量程 0~5 N，分度值 0.2 N。` + (minor === 0 ? `指针正对 ${major} N 刻度线，读数为 <b>${F} N</b>。` : `指针在 ${major} N 下面第 ${minor} 小格，读数为 ${major} + ${minor}×0.2 = <b>${F} N</b>。`);
        default: return `使用前先<b>调零</b>；所测的力不能超过<b>量程</b>；拉力方向要沿弹簧的<b>轴线</b>；读数时视线与刻度板垂直。`;
      }
    },
    draw(g, P, s, k){
      const F = P.F, { major, minor } = info(F);
      T(g, 24, 38, "弹簧测力计", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      // 当前伸长（牛）：第 2 步里先挂上物体，再拉长（带一点回弹），k = 1 时正好等于 F
      const kk = sub(a1, 0.25, 1), ext = a1 <= 0 ? 0 : F * (1 - (1 - kk) * Math.exp(-4 * kk) * Math.cos(11 * kk)) * (kk > 0 ? 1 : 0);
      const yp = yOf(ext);

      // 天花板、拉环、外壳
      const fg = S(g, "g", { opacity: sub(a0, 0, 0.4) });
      S(fg, "line", { x1: CX - 60, y1: 50, x2: CX + 60, y2: 50, stroke: "ink", "stroke-width": 2.6 });
      for (let x = CX - 54; x <= CX + 60; x += 14) S(fg, "line", { x1: x, y1: 48, x2: x - 9, y2: 39, stroke: "aux", "stroke-width": 1.6 });
      S(fg, "line", { x1: CX, y1: 50, x2: CX, y2: 62, stroke: "ink", "stroke-width": 2.4 });
      S(fg, "circle", { cx: CX, cy: 74, r: 11, fill: "none", stroke: "ink", "stroke-width": 2.6 });
      S(fg, "line", { x1: CX, y1: 85, x2: CX, y2: 88, stroke: "ink", "stroke-width": 2.6 });
      const cg = S(g, "g", { opacity: sub(a0, 0.1, 0.6) });
      S(cg, "rect", { x: XL, y: 88, width: XR - XL, height: CB - 88, rx: 10, fill: "soft", stroke: "ink", "stroke-width": 2.6 });
      S(cg, "rect", { x: CX - 22, y: TOPP - 4, width: 44, height: CB - TOPP - 6, rx: 4, fill: "bg", stroke: "aux", "stroke-width": 1.4 });
      S(cg, "line", { x1: CX - 16, y1: TOPP, x2: CX + 16, y2: TOPP, stroke: "ink", "stroke-width": 3 });
      // 弹簧、指针、挂钩杆、挂钩
      const sg = S(g, "g", { opacity: sub(a0, 0.3, 0.8) });
      spring(sg, yp, { color: s === 1 ? "main" : "ink" });
      S(sg, "line", { x1: CX, y1: yp, x2: CX, y2: yp + R, stroke: "ink", "stroke-width": 2.6 });
      S(sg, "line", { x1: CX - 8, y1: yp, x2: TK - 8, y2: yp, stroke: "key", "stroke-width": 2.6 });
      S(sg, "polygon", { points: `${TK - 1},${yp} ${TK - 11},${yp - 5} ${TK - 11},${yp + 5}`, fill: "key" });
      const hy = yp + R;
      S(sg, "path", { d: `M${CX} ${hy} L${CX} ${hy + 10} A7 7 0 1 1 ${CX - 12} ${hy + 8}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });

      // 第 1 步：原长
      if (a0 > 0){
        const op = sub(a0, 0.6, 1);
        bracket(g, XL - 16, TOPP, Y0, "aux", op);
        T(g, XL - 24, (TOPP + Y0) / 2 + 7, "原长 `L`_{0}", { size: 19, fill: "aux", anchor: "end", opacity: op });
      }

      // 第 2 步：挂物体、伸长量、图象
      if (a1 > 0){
        const ob = sub(a1, 0, 0.25), w = 36 + 10 * F, h = 28 + 4 * F, top = hy + 20;
        const og = S(g, "g", { opacity: ob });
        S(og, "circle", { cx: CX, cy: hy + 14, r: 4, fill: "none", stroke: "ink", "stroke-width": 2 });
        S(og, "line", { x1: CX, y1: hy + 18, x2: CX, y2: top, stroke: "ink", "stroke-width": 2 });
        S(og, "rect", { x: CX - w / 2, y: top, width: w, height: h, rx: 5, fill: "obj", stroke: "ink", "stroke-width": 2.6 });
        if (ext > 0.02){
          const op = s === 1 ? 1 : 1;
          bracket(g, XL - 16, Y0, yp, "main", op);
          T(g, XL - 24, Math.max((Y0 + yp) / 2 + 7, Y0 + 26), "伸长量 Δ`L`", { size: 19, fill: "main", anchor: "end", opacity: sub(a1, 0.3, 0.7) });
        }
        // 伸长量–拉力图象（1 N 伸长 1 cm）
        const ga = sub(a1, 0.5, 1);
        if (ga > 0){
          const gg = S(g, "g", { opacity: ga });
          const pl = JY.plane({ xmin: -0.7, xmax: 5.8, ymin: -0.7, ymax: 5.8, box: [96, 376, 330, 560], equal: false, tickX: 1, tickY: 1 });
          pl.axes(gg, { xName: "`F`/N", yName: "Δ`L`/cm" });
          pl.plot(gg, x => x, { from: 0, to: 5, color: "main", width: 3 });
          for (let i = 1; i <= 5; i++) pl.dot(gg, i, i, { r: 4, color: "main" });
          pl.drop(gg, F, F);
          pl.dot(gg, F, F, { r: 6.5, color: "key" });
          T(gg, 40, 336, "伸长量与拉力成正比", { size: 19, fill: "main", weight: 600, halo: false });
        }
      }

      // 第 3 步：刻度
      if (a2 > 0){
        const tg = S(g, "g", {});
        for (let i = 0; i <= 25; i++){
          const t = clamp((a2 * 28 - i) / 3, 0, 1); if (t <= 0) continue;
          const y = Y0 + i * PX / 5, big = i % 5 === 0;
          S(tg, "line", { x1: TK, y1: y, x2: TK + (big ? 20 : 11) * t, y2: y, stroke: "ink", "stroke-width": big ? 2 : 1.4 });
          if (big) T(tg, TK + 28, y + 6, String(i / 5), { size: 17, opacity: t, halo: false });
        }
        T(g, TK + 30, Y0 - 16, "N", { size: 17, fill: "aux", opacity: sub(a2, 0, 0.3), halo: false });
      }

      // 第 4 步：放大读数
      if (a3 > 0){
        const [x0, y0, x1, y1] = ZOOM, mid = (y0 + y1) / 2, Fc = clamp(F, 1, 4), zy = v => mid + (v - Fc) * ZM;
        const w0 = Fc - (mid - y0) / ZM, w1 = Fc + (y1 - mid) / ZM, sy0 = yOf(Math.max(0, w0)) - 6, sy1 = yOf(Math.min(5, w1)) + 6;
        const lg = S(g, "g", { opacity: sub(a3, 0, 0.4) });
        S(lg, "rect", { x: XL + 92, y: sy0, width: XR - XL - 86, height: sy1 - sy0, fill: "none", stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "5 4" });
        S(lg, "line", { x1: XR + 6, y1: sy0, x2: x0, y2: y0, stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 5" });
        S(lg, "line", { x1: XR + 6, y1: sy1, x2: x0, y2: y1, stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 5" });
        const zg = S(g, "g", { opacity: sub(a3, 0.2, 0.6) });
        S(zg, "rect", { x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 12, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
        const id = JY.uid("zc"), cp = S(S(zg, "defs", {}), "clipPath", { id }); S(cp, "rect", { x: x0 + 2, y: y0 + 2, width: x1 - x0 - 4, height: y1 - y0 - 4, rx: 10 });
        const inner = S(zg, "g", { "clip-path": `url(#${id})` }), tx = x0 + 150;
        for (let i = 0; i <= 25; i++){ const v = i / 5, y = zy(v); if (y < y0 - 10 || y > y1 + 10) continue; const big = i % 5 === 0;
          S(inner, "line", { x1: tx, y1: y, x2: tx + (big ? 44 : 24), y2: y, stroke: "ink", "stroke-width": big ? 2.6 : 1.8 });
          if (big && y > y0 + 16 && y < y1 - 8) T(inner, tx + 58, y + 8, String(v), { size: 24, halo: false }); }
        const py = zy(F), pa = sub(a3, 0.4, 0.8);
        S(inner, "line", { x1: x0 + 30, y1: py, x2: tx - 16, y2: py, stroke: "key", "stroke-width": 3.4, opacity: pa });
        S(inner, "polygon", { points: `${tx - 2},${py} ${tx - 20},${py - 9} ${tx - 20},${py + 9}`, fill: "key", opacity: pa });
        const ra = sub(a3, 0.6, 1);
        T(g, x0, 340, "量程 0 ~ 5 N，分度值 0.2 N", { size: 20, opacity: ra, halo: false });
        T(g, x0, 388, "示数 `F` = " + num(F) + " N", { size: 30, fill: "key", weight: 600, opacity: ra, halo: false });
      }
      // 第 5 步：使用注意
      if (a4 > 0){
        const x0 = 616, y0 = 420, cg2 = card(g, x0, y0, 320, 162, { opacity: a4 });
        S(cg2, "rect", { x: x0, y: y0, width: 6, height: 162, fill: "ok" });
        T(cg2, x0 + 20, y0 + 32, "使用注意", { size: 21, fill: "ok", weight: 600, halo: false });
        ["① 使用前先调零", "② 所测的力不超过量程", "③ 拉力方向沿弹簧轴线", "④ 读数时视线与刻度板垂直"].forEach((t, i) => T(cg2, x0 + 20, y0 + 64 + i * 29, t, { size: 19, halo: false }));
      }
      if (s === 3) pulse(g, [TK - 4, yp], sub(k, 0.5, 1), "key", 6);
    }
  };
})());
