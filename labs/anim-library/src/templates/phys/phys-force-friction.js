/* 探究滑动摩擦力 —— 用弹簧测力计水平匀速拉木块：f = F（二力平衡）；改变压力、改变接触面各做一次，
 * 记进表格比较；最后讲控制变量法、与面积速度无关、增大和减小摩擦的方法。
 * 读数按 f = k·F压 算（木板 0.2、棉布 0.3、毛巾 0.4，只用来出数据，不出现在讲解里）。木块重 4 N，每个砝码 2 N。 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, num, arrow, pulse, card } = JY;
  const SURF = { board: { name: "木板", mu: 0.2 }, cotton: { name: "棉布", mu: 0.3 }, towel: { name: "毛巾", mu: 0.4 } };
  const ORDER = ["board", "cotton", "towel"];
  const G0 = 4, GW = 2;                                  // 木块重、每个砝码重（N）
  const ST = 252, SB = 22, BW = 150, BH = 74, LY = 222;  // 桌面上沿、桌面厚、木块宽高、拉线高度
  const FPX = 30, SPX = 36, R = 205;                      // 力的箭头每牛像素、测力计每牛像素、挂钩到指针的距离
  const rough = s => s === "board" ? "cotton" : s === "cotton" ? "towel" : "cotton";

  const fOf = (s, n) => Math.round(SURF[s].mu * (G0 + GW * n) * 10) / 10;
  function rows(P){
    const n2 = P.n < 3 ? P.n + 1 : P.n - 1, s3 = rough(P.surface);
    return [
      { surf: P.surface, n: P.n, Fp: G0 + GW * P.n, f: fOf(P.surface, P.n) },
      { surf: P.surface, n: n2, Fp: G0 + GW * n2, f: fOf(P.surface, n2), hl: "Fp" },
      { surf: s3, n: P.n, Fp: G0 + GW * P.n, f: fOf(s3, P.n), hl: "surf" } ];
  }

  function surface(g, type, x0, x1){
    const fill = type === "board" ? "soft" : type === "cotton" ? "mainS" : "okS";
    S(g, "rect", { x: x0, y: ST, width: x1 - x0, height: SB, fill, stroke: "ink", "stroke-width": 2 });
    if (type === "board"){ for (let i = 0; i < 2; i++){ const y = ST + 7 + i * 8; S(g, "path", { d: `M${x0 + 10} ${y} Q ${(x0 + x1) / 3} ${y - 3} ${(x0 + x1) / 2} ${y} T ${x1 - 10} ${y}`, fill: "none", stroke: "aux", "stroke-width": 1.2 }); } }
    else if (type === "cotton"){ for (let x = x0 + 6; x < x1 - 4; x += 9){ S(g, "line", { x1: x, y1: ST + 4, x2: x + 5, y2: ST + SB - 4, stroke: "aux", "stroke-width": 1 }); } }
    else { for (let x = x0 + 4; x < x1 - 10; x += 12) S(g, "path", { d: `M${x} ${ST + 9} a5 5 0 1 1 9 0`, fill: "none", stroke: "aux", "stroke-width": 1.4 });
      for (let x = x0 + 10; x < x1 - 10; x += 12) S(g, "path", { d: `M${x} ${ST + 18} a4 4 0 1 1 8 0`, fill: "none", stroke: "aux", "stroke-width": 1.2 }); }
  }

  return {
    id: "phys-force-friction", subject: "物理", module: "力", title: "探究滑动摩擦力",
    desc: "探究滑动摩擦力大小的影响因素：水平匀速拉动木块，测力计示数等于摩擦力；增加砝码、更换接触面（木板/棉布/毛巾）记表比较，得出结论并讲增大减小摩擦的方法。给出砝码个数和接触面。",
    kps: ["滑动摩擦力的测量（二力平衡）", "影响滑动摩擦力大小的因素", "控制变量法", "增大和减小摩擦的方法"],
    params: [
      { key: "n", label: "木块上的砝码个数（每个 2 N）", min: 0, max: 3, step: 1 },
      { key: "surface", label: "接触面", values: ["board", "cotton", "towel"], names: ["木板", "棉布", "毛巾"] } ],
    presets: [
      { name: "木板上加 1 个砝码", p: { n: 1, surface: "board" } },
      { name: "木板上不加砝码", p: { n: 0, surface: "board" } },
      { name: "棉布表面", p: { n: 1, surface: "cotton" } },
      { name: "毛巾表面、3 个砝码", p: { n: 3, surface: "towel" } } ],
    stepNames: ["匀速拉动", "二力平衡", "改变压力", "改变接触面", "结论", "与面积速度", "增减摩擦"],
    caption(P, s){
      const rs = rows(P), r = rs[0], nm = SURF[P.surface].name, F = num(r.f);
      switch (s){
        case 0: return `在${nm}上用弹簧测力计<b>水平匀速</b>拉动木块（木块重 ${G0} N，${P.n ? `上面放 ${P.n} 个 ${GW} N 的砝码` : "上面不放砝码"}），测力计示数为 ${F} N。`;
        case 1: return `木块做匀速直线运动，拉力 <i>F</i> 与滑动摩擦力 <i>f</i> 是一对<b>平衡力</b>，所以 <i>f</i> = <i>F</i> = ${F} N。`;
        case 2: { const q = rs[1], up = q.Fp > r.Fp;
          return `接触面不变，${up ? "再加" : "拿掉"}一个砝码，压力从 ${r.Fp} N ${up ? "增大" : "减小"}到 ${q.Fp} N，摩擦力从 ${F} N 变为 ${num(q.f)} N：<b>压力越大，摩擦力越大</b>。`; }
        case 3: { const q = rs[2];
          return `压力不变，把${nm}换成${SURF[q.surf].name}，摩擦力从 ${F} N 变为 ${num(q.f)} N：<b>接触面越粗糙，摩擦力越大</b>。`; }
        case 4: return `每次只改变一个因素、其他保持不变，这是<b>控制变量法</b>。结论：压力越大、接触面越粗糙，滑动摩擦力越大。`;
        case 5: return `把木块侧放（接触面积变小）或加快拉动，示数仍是 ${F} N：滑动摩擦力与<b>接触面积、运动速度无关</b>。`;
        default: return `增大摩擦：增大压力、使接触面更粗糙；减小摩擦：减小压力、使接触面更光滑、变滑动为滚动、使接触面分离。`;
      }
    },
    draw(g, P, s, k){
      const rs = rows(P), r0 = rs[0], f = r0.f;
      const a = i => vis(s, k, i), a0 = a(0), a1 = a(1), a2 = a(2), a3 = a(3), a4 = a(4), a5 = a(5), a6 = a(6);
      T(g, 24, 38, "探究滑动摩擦力", { size: 27, fill: "main", weight: 600, halo: false });
      T(g, 24, 74, `木块重 ${G0} N，每个砝码重 ${GW} N`, { size: 19, fill: "aux", halo: false });

      // ---------- 装置（第 1 步匀速向右移动 60） ----------
      const dx = s === 0 ? -60 * (1 - k) : 0, bx = 100 + dx;
      const ag = S(g, "g", {});
      surface(ag, P.surface, 30, 930);
      T(ag, 926, ST + SB + 24, SURF[P.surface].name + "表面", { size: 18, fill: "aux", anchor: "end" });
      S(ag, "rect", { x: bx, y: ST - BH, width: BW, height: BH, rx: 3, fill: "obj", stroke: "ink", "stroke-width": 2.6 });
      T(ag, bx + BW / 2, ST - BH / 2 + 7, "木块", { size: 19, anchor: "middle", fill: "ink", halo: false, opacity: 0.75 });
      const wn = P.n, ww = 30, gap = 10, wx0 = bx + BW / 2 - (wn * ww + (wn - 1) * gap) / 2;
      for (let i = 0; i < wn; i++){ const x = wx0 + i * (ww + gap);
        S(ag, "rect", { x, y: ST - BH - 26, width: ww, height: 26, rx: 3, fill: "soft", stroke: "ink", "stroke-width": 2 });
        S(ag, "rect", { x: x + ww / 2 - 4, y: ST - BH - 32, width: 8, height: 6, fill: "ink" }); }
      // 拉线、挂钩、测力计
      const hx = bx + BW + 170, px = hx + R, z0 = px + SPX * f, cx0 = z0 - SPX * 5 - 20, cx1 = z0 + 40;
      S(ag, "line", { x1: bx + BW, y1: LY, x2: hx - 8, y2: LY, stroke: "ink", "stroke-width": 1.8 });
      S(ag, "circle", { cx: hx - 4, cy: LY, r: 4.5, fill: "none", stroke: "ink", "stroke-width": 2.2 });
      S(ag, "rect", { x: cx0, y: LY - 28, width: cx1 - cx0, height: 44, rx: 8, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
      S(ag, "rect", { x: cx0 + 8, y: LY - 8, width: cx1 - cx0 - 16, height: 16, rx: 3, fill: "bg", stroke: "aux", "stroke-width": 1.2 });
      S(ag, "line", { x1: hx, y1: LY, x2: px, y2: LY, stroke: "ink", "stroke-width": 2.6 });
      const sp = [[px, LY]], nC = 10, L = cx1 - 8 - px;
      for (let i = 0; i < nC; i++) sp.push([px + L * (i + 0.5) / nC, LY + (i % 2 ? -5 : 5)]);
      sp.push([cx1 - 8, LY]);
      S(ag, "polyline", { points: sp.map(p => p.join(",")).join(" "), fill: "none", stroke: "ink", "stroke-width": 1.8 });
      for (let i = 0; i <= 25; i++){ const x = z0 - i * SPX / 5, big = i % 5 === 0;
        S(ag, "line", { x1: x, y1: LY - 27, x2: x, y2: LY - 27 + (big ? 13 : 7), stroke: "ink", "stroke-width": big ? 1.8 : 1.2 });
        if (big) T(ag, x, LY - 36, String(i / 5), { size: 16, anchor: "middle", halo: false }); }
      T(ag, z0 + 22, LY - 36, "N", { size: 16, fill: "aux", anchor: "middle", halo: false });
      S(ag, "line", { x1: px, y1: LY - 3, x2: px, y2: LY - 10, stroke: "key", "stroke-width": 2.4 });
      S(ag, "polygon", { points: `${px},${LY - 14} ${px - 5},${LY - 6} ${px + 5},${LY - 6}`, fill: "key" });
      S(ag, "circle", { cx: cx1 + 14, cy: LY, r: 12, fill: "none", stroke: "ink", "stroke-width": 2.6 });
      arrow(ag, cx1 + 26, LY, cx1 + 86, LY, "ink", 2.6);
      T(ag, cx1 + 58, LY - 16, "水平匀速拉动", { size: 18, anchor: "middle" });

      // ---------- 第 2 步：二力平衡 ----------
      if (a1 > 0){
        const t = easeOut(sub(a1, 0, 0.6)), Lf = FPX * f * t, xf = bx + BW / 2;
        arrow(g, bx + BW, LY, bx + BW + Lf, LY, "alt", 4, { head: Math.min(13, Lf * 0.6) });
        arrow(g, xf, ST, xf - Lf, ST, "main", 4, { head: Math.min(13, Lf * 0.6) });
        const la = sub(a1, 0.5, 1);
        T(g, bx + BW + 8, LY - 14, "`F` = " + num(f) + " N", { size: 20, fill: "alt", weight: 600, opacity: la });
        T(g, xf - FPX * f / 2, ST + SB + 26, "`f` = " + num(f) + " N", { size: 20, fill: "main", weight: 600, anchor: "middle", opacity: la });
        if (s === 1) pulse(g, [px, 196], sub(k, 0.4, 1), "key", 6);
      }

      // ---------- 记录表 ----------
      const TX = 30, TY = 318, cols = [56, 132, 262, 392, 470], rowH = 40;
      if (a1 > 0){
        const tg = S(g, "g", { opacity: sub(a1, 0.3, 0.8) });
        S(tg, "rect", { x: TX, y: TY, width: 560, height: 40 + 3 * rowH, rx: 6, fill: "none", stroke: "grid", "stroke-width": 2 });
        S(tg, "line", { x1: TX, y1: TY + 40, x2: TX + 560, y2: TY + 40, stroke: "grid", "stroke-width": 2 });
        T(tg, cols[0], TY + 27, "次数", { size: 18, fill: "aux", anchor: "middle", halo: false });
        T(tg, cols[1], TY + 27, "接触面", { size: 18, fill: "aux", anchor: "middle", halo: false });
        T(tg, cols[2], TY + 27, "压力 `F`_{压}/N", { size: 18, fill: "aux", anchor: "middle", halo: false });
        T(tg, cols[3], TY + 27, "摩擦力 `f`/N", { size: 18, fill: "aux", anchor: "middle", halo: false });
      }
      rs.forEach((r, i) => {
        const ai = [a1, a2, a3][i]; if (ai <= 0) return;
        const y = TY + 40 + rowH * i, op = sub(ai, i === 0 ? 0.4 : 0, i === 0 ? 0.9 : 0.5), rg = S(g, "g", { opacity: op });
        if (i > 0) S(rg, "line", { x1: TX + 10, y1: y, x2: TX + 550, y2: y, stroke: "grid", "stroke-width": 1.2 });
        const cy = y + 27;
        T(rg, cols[0], cy, String(i + 1), { size: 19, anchor: "middle", halo: false });
        T(rg, cols[1], cy, SURF[r.surf].name, { size: 19, anchor: "middle", fill: r.hl === "surf" ? "key" : "ink", weight: r.hl === "surf" ? 600 : 400, halo: false });
        T(rg, cols[2], cy, String(r.Fp), { size: 19, anchor: "middle", fill: r.hl === "Fp" ? "key" : "ink", weight: r.hl === "Fp" ? 600 : 400, halo: false });
        T(rg, cols[3], cy, num(r.f), { size: 19, anchor: "middle", fill: "main", weight: 600, halo: false });
        const bw = 28 * r.f * ease(sub(ai, i === 0 ? 0.5 : 0.3, 1));
        if (bw > 0) S(g, "rect", { x: cols[4], y: y + 11, width: bw, height: 18, fill: "mainS", stroke: "main", "stroke-width": 1.6, opacity: op });
      });

      // ---------- 第 5 步：结论 ----------
      if (a4 > 0){
        T(g, TX, 506, "控制变量法 → 结论：", { size: 20, fill: "aux", opacity: sub(a4, 0, 0.5), halo: false });
        T(g, TX, 540, "压力越大、接触面越粗糙，", { size: 23, fill: "ok", weight: 600, opacity: sub(a4, 0.3, 0.8), halo: false });
        T(g, TX, 572, "滑动摩擦力越大。", { size: 23, fill: "ok", weight: 600, opacity: sub(a4, 0.3, 0.8), halo: false });
      }
      // ---------- 第 6 步：与面积、速度无关 ----------
      if (a5 > 0){
        const x0 = 612, y0 = 318, cg = card(g, x0, y0, 324, 120, { opacity: a5 });
        T(cg, x0 + 18, y0 + 30, "与接触面积、速度无关", { size: 20, fill: "main", weight: 600, halo: false });
        // 侧放的小木块示意
        S(cg, "rect", { x: x0 + 20, y: y0 + 44, width: 18, height: 30, fill: "obj", stroke: "ink", "stroke-width": 1.6 });
        S(cg, "line", { x1: x0 + 14, y1: y0 + 74, x2: x0 + 44, y2: y0 + 74, stroke: "ink", "stroke-width": 1.6 });
        T(cg, x0 + 56, y0 + 66, "侧放：`f` = " + num(f) + " N（不变）", { size: 19, halo: false });
        arrow(cg, x0 + 16, y0 + 98, x0 + 46, y0 + 98, "ink", 2.2, { head: 9 });
        T(cg, x0 + 56, y0 + 104, "拉快：`f` = " + num(f) + " N（不变）", { size: 19, halo: false });
      }
      // ---------- 第 7 步：增大和减小摩擦 ----------
      if (a6 > 0){
        const x0 = 612, y0 = 446, cg = card(g, x0, y0, 324, 138, { opacity: a6 });
        S(cg, "rect", { x: x0, y: y0, width: 6, height: 138, fill: "key" });
        T(cg, x0 + 18, y0 + 28, "增大摩擦", { size: 19, fill: "key", weight: 600, halo: false });
        T(cg, x0 + 18, y0 + 53, "增大压力；使接触面更粗糙", { size: 18, halo: false });
        T(cg, x0 + 18, y0 + 82, "减小摩擦", { size: 19, fill: "ok", weight: 600, halo: false });
        T(cg, x0 + 18, y0 + 107, "减小压力；使接触面更光滑；", { size: 18, halo: false });
        T(cg, x0 + 18, y0 + 130, "变滑动为滚动；使接触面分离", { size: 18, halo: false });
      }
    }
  };
})());
