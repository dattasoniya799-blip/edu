/* 柱体的切割与叠放 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, numFrac, pulse } = JY;
  const GY = 456, PX = 566;                                // 地面、右栏左边
  const pxc = P => P.op === "stack" ? 6.5 : 9;             // 每厘米像素（叠放要画两层，缩小一些）
  const OPN = { horiz: "水平切", vert: "竖直切", stack: "叠放" };

  function build(P){
    const PXC = pxc(P), a = Math.sqrt(P.S), w = a * PXC, dep = 0.28 * w;   // 正方形底面边长 cm、正面宽 px、斜二测深度偏移 px
    const rho = P.rho * 1000, h = P.h / 100, Sm = P.S / 1e4, f = P.f;
    const G = rho * 10 * Sm * h, p = rho * 10 * h, dh = f * P.h;
    const r = { PXC, a, w, dep, rho, h, Sm, f, G, p, dh, fr: numFrac(f, 10), fr1: numFrac(1 - f, 10) };
    if (P.op === "horiz"){ r.p1 = p * (1 - f); r.h1 = P.h - dh; r.pmax = p; }
    else if (P.op === "vert"){ r.p1 = p; r.S1 = P.S * (1 - f); r.pmax = p; }
    else { r.pA = p * (1 - f); r.dG = f * G; r.pB = (G + r.dG) / Sm; r.h1 = P.h - dh; r.pmax = r.pB; }
    // 正面左下角 x
    if (P.op === "stack"){ r.xA = 220 - w / 2; r.xB = 430 - w / 2; } else r.xA = 230 - w / 2;
    return r;
  }
  const sciK = v => { const m = v / 1000; return num(m) + "×10^{3}"; };

  /* 斜二测的长方体：x0 正面左下角，yb 底面，fw 正面宽，hp 高（px），dp 深度偏移 */
  function prism(g, x0, yb, fw, hp, dp, o = {}){
    if (fw <= 0.5 || hp <= 0.5) return;
    const yt = yb - hp, gg = S(g, "g", { opacity: o.opacity });
    const st = o.ghost ? { fill: "none", stroke: "aux", "stroke-width": 2, "stroke-dasharray": "7 6", "stroke-linejoin": "round" } : { stroke: o.stroke || "ink", "stroke-width": 2.4, "stroke-linejoin": "round" };
    const pts = a => a.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
    S(gg, "polygon", { points: pts([[x0, yt], [x0 + fw, yt], [x0 + fw + dp, yt - dp], [x0 + dp, yt - dp]]), ...st, fill: o.ghost ? "none" : "obj", "fill-opacity": o.ghost ? null : 0.6 });
    S(gg, "polygon", { points: pts([[x0 + fw, yb], [x0 + fw + dp, yb - dp], [x0 + fw + dp, yt - dp], [x0 + fw, yt]]), ...st, fill: o.ghost ? "none" : "obj", "fill-opacity": o.ghost ? null : 0.8 });
    S(gg, "rect", { x: x0, y: yt, width: fw, height: hp, ...st, fill: o.ghost ? "none" : "obj" });
  }
  // 压强箭头：在底面下方一排向下的箭头
  function pArrows(g, x0, fw, len, color, op){
    if (len < 1 || op <= 0) return;
    const n = Math.max(2, Math.round(fw / 22)), gg = S(g, "g", { opacity: op });
    for (let i = 0; i < n; i++){ const x = n === 1 ? x0 + fw / 2 : x0 + 6 + (fw - 12) * i / (n - 1); arrow(gg, x, GY + 14, x, GY + 14 + len, color, 2.6, { head: Math.min(10, len * 0.6) }); }
  }
  function dimV(g, x, y0, y1, color, op){ if (op <= 0) return; const m = (y0 + y1) / 2; arrow(g, x, m, x, y0, color, 2, { head: 9, opacity: op }); arrow(g, x, m, x, y1, color, 2, { head: 9, opacity: op }); }

  return {
    id: "phys-pressure-cut-stack", subject: "物理", module: "压强", title: "柱体的切割与叠放",
    desc: "给出均匀柱体的密度、高、底面积和操作（水平切 / 竖直切 / 切下部分叠到相同柱体 B 上）及切去比例，推出 p = ρgh，算出操作前后的压强并比较。柱体压强变化的选择、计算题用。",
    kps: ["固体压强 p = F/S", "均匀柱体对水平面的压强 p = ρgh", "柱体的切割问题", "叠放后压强的变化", "压强单位换算"],
    params: [
      { key: "op", label: "操作", values: ["horiz", "vert", "stack"], names: ["水平切去一部分", "竖直切去一部分", "切下的部分叠到相同的柱体 B 上"] },
      { key: "rho", label: "密度 ρ（×10³ kg/m³）", min: 0.5, max: 8, step: 0.5 },
      { key: "h", label: "高 h", min: 10, max: 30, step: 2, unit: "cm" },
      { key: "S", label: "底面积 S", min: 100, max: 400, step: 50, unit: "cm²" },
      { key: "f", label: "切去的比例", min: 0.2, max: 0.8, step: 0.1 } ],
    presets: [
      { name: "水平切去一部分", p: { op: "horiz", rho: 2, h: 20, S: 200, f: 0.3 } },
      { name: "竖直切去一部分", p: { op: "vert", rho: 2, h: 20, S: 200, f: 0.5 } },
      { name: "切下的部分叠到 B 上", p: { op: "stack", rho: 2, h: 20, S: 200, f: 0.3 } },
      { name: "铁块水平切去一半", p: { op: "horiz", rho: 8, h: 10, S: 400, f: 0.5 } },
      { name: "细高柱体竖直切", p: { op: "vert", rho: 3, h: 30, S: 100, f: 0.2 } } ],
    stepNames: ["柱体与已知量", "p = ρgh", "切割或叠放", "分析变化", "计算比较", "结论"],
    caption(P, s){
      const d = build(P), pv = num(d.p, 1);
      const pp = `<i>p</i>′`;
      switch (s){
        case 0: return P.op === "stack" ? `A、B 是两个完全相同的均匀柱体，立在水平地面上，密度、高、底面积见右边。`
          : `一个质地均匀的柱体立在水平地面上，密度、高、底面积见右边。`;
        case 1: return `压力 <i>F</i> = <i>G</i> = <i>ρgSh</i>，所以 <i>p</i> = <i>F</i>/<i>S</i> = <b><i>ρgh</i> = ${pv} Pa</b>：柱体的压强只与密度和高度有关。`;
        case 2: return P.op === "horiz" ? `沿水平方向切去上面的 ${d.fr}，也就是 ${num(d.dh)} cm。`
          : P.op === "vert" ? `沿竖直方向切去 ${d.fr}，拿走切下的部分。` : `把 A 上面 ${num(d.dh)} cm 水平切下（占 ${d.fr}），叠放到 B 上。`;
        case 3: return P.op === "horiz" ? `剩下部分的压力变小，受力面积不变，高度变为 ${num(d.h1)} cm。`
          : P.op === "vert" ? `剩下部分的压力和受力面积都变为原来的 ${d.fr1}，高度不变。`
          : `A 的压力变小、面积不变；B 受到的压力增加了 Δ<i>G</i> = ${num(d.dG, 1)} N，受力面积不变。`;
        case 4: return P.op === "horiz" ? `${pp} = <i>ρgh</i>′ = ${num(d.p1, 1)} Pa，比原来的 ${pv} Pa <b>小</b>。`
          : P.op === "vert" ? `${pp} = <i>ρgh</i> = ${num(d.p1, 1)} Pa，与原来<b>相等</b>。`
          : `<i>p</i><sub>A</sub>′ = ${num(d.pA, 1)} Pa，<i>p</i><sub>B</sub>′ = ${num(d.pB, 1)} Pa，所以 <b><i>p</i><sub>B</sub>′ &gt; <i>p</i> &gt; <i>p</i><sub>A</sub>′</b>。`;
        default: return P.op === "horiz" ? `结论：均匀柱体<b>水平切</b>，高度变小，对地面的<b>压强变小</b>。`
          : P.op === "vert" ? `结论：均匀柱体<b>竖直切</b>，高度不变，对地面的<b>压强不变</b>。`
          : `结论：<b>叠放</b>后受力面积不变、压力增大，<b>压强增大</b>；被切的 A 压强减小。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), { w, dep, PXC } = d, hp = P.h * PXC, A = [0, 1, 2, 3, 4, 5].map(i => vis(s, k, i));
      T(g, 24, 38, "柱体的切割与叠放", { size: 27, fill: "main", weight: 600, halo: false });
      // 地面
      S(g, "line", { x1: 40, y1: GY, x2: 540, y2: GY, stroke: "ink", "stroke-width": 2.6 });
      for (let x = 48; x < 540; x += 16) S(g, "line", { x1: x, y1: GY, x2: x - 8, y2: GY + 9, stroke: "aux", "stroke-width": 1.4 });
      if (A[2] > 0) T(g, 24, 76, (P.op === "horiz" ? "水平切去上面 " + num(d.dh) + " cm" : P.op === "vert" ? "竖直切去 " + d.fr : "切下 A 上面 " + num(d.dh) + " cm 叠到 B 上"), { size: 20, fill: "key", weight: 600, opacity: sub(A[2], 0, 0.3), halo: false });

      const cut = ease(sub(A[2], 0, 0.3)), mv = ease(sub(A[2], 0.35, 1));
      const xA = d.xA;
      // ---- 柱体
      if (P.op === "horiz" || P.op === "stack"){
        const h1p = (P.h - d.dh) * PXC, yc = GY - h1p;
        if (P.op === "stack") prism(g, d.xB, GY, w, hp, dep);
        // 下面剩下的部分
        if (A[2] <= 0) prism(g, xA, GY, w, hp, dep);           // 切之前是一整块
        else prism(g, xA, GY, w, h1p, dep);
        // 被切的部分
        if (A[2] <= 0){}
        else if (P.op === "horiz"){
          if (mv > 0) prism(g, xA, yc, w, hp - h1p, dep, { ghost: true, opacity: mv });
          prism(g, xA + 50 * mv, yc - 60 * mv, w, hp - h1p, dep, { opacity: 1 - mv });
        } else {
          const tx = lerp(xA, d.xB, mv), lift = 70 * Math.sin(Math.PI * mv), ty = lerp(yc, GY - hp, mv) - lift;
          prism(g, tx, ty, w, hp - h1p, dep, { stroke: A[3] > 0 ? "key" : "ink" });
        }
        if (cut > 0 && mv < 1){            // 切割线
          const gg = S(g, "g", { opacity: 1 - mv });
          S(gg, "polyline", { points: `${xA - 10},${yc} ${xA + (w + 10) * cut},${yc}`, fill: "none", stroke: "key", "stroke-width": 2.6, "stroke-dasharray": "8 5" });
          if (cut >= 1) S(gg, "polyline", { points: `${xA + w},${yc} ${xA + w + dep},${yc - dep} ${xA + dep},${yc - dep}`, fill: "none", stroke: "key", "stroke-width": 2.2, "stroke-dasharray": "8 5" });
        }
      } else {
        const w1 = w * (1 - d.f), xc = xA + w1;
        if (A[2] <= 0) prism(g, xA, GY, w, hp, dep);
        else {
          prism(g, xA, GY, w1, hp, dep);
          if (mv > 0) prism(g, xc, GY, w - w1, hp, dep, { ghost: true, opacity: mv });
          prism(g, xc + 60 * mv, GY, w - w1, hp, dep, { opacity: 1 - mv });
        }
        if (cut > 0 && mv < 1){
          const gg = S(g, "g", { opacity: 1 - mv }), yt = GY - hp;
          S(gg, "polyline", { points: `${xc},${GY + 10} ${xc},${lerp(GY + 10, yt, cut)}`, fill: "none", stroke: "key", "stroke-width": 2.6, "stroke-dasharray": "8 5" });
          if (cut >= 1) S(gg, "polyline", { points: `${xc},${yt} ${xc + dep},${yt - dep}`, fill: "none", stroke: "key", "stroke-width": 2.2, "stroke-dasharray": "8 5" });
        }
      }
      if (P.op === "stack"){
        T(g, xA + w / 2, GY - 16, "A", { size: 21, anchor: "middle", weight: 600, halo: false });
        T(g, d.xB + w / 2, GY - 16, "B", { size: 21, anchor: "middle", weight: 600, halo: false });
      }

      // ---- 高度
      {
        const h1 = P.op === "vert" ? P.h : P.op === "horiz" || P.op === "stack" ? P.h - d.dh : P.h;
        const t3 = P.op === "vert" ? 0 : ease(sub(A[3], 0, 0.6)), hh = lerp(P.h, h1, t3), x = xA - 18;
        dimV(g, x, GY, GY - hh * PXC, t3 > 0 ? "key" : "ink", A[0]);
        const lab = t3 > 0.5 ? "`h`′ = " + num(h1) + " cm" : "`h` = " + num(P.h) + " cm";
        T(g, x - 8, GY - hh * PXC / 2 + 7, lab, { size: 19, anchor: "end", fill: t3 > 0.5 ? "key" : "ink", opacity: A[0] });
        if (P.op === "vert" && A[3] > 0){
          T(g, xA + w + dep + 14, GY - hp / 2 - 4, "`S`′ = " + num(d.S1) + " cm^{2}", { size: 19, fill: "key", weight: 600, opacity: sub(A[3], 0, 0.6) });
          T(g, xA + w + dep + 14, GY - hp / 2 + 24, "高度不变", { size: 18, fill: "aux", opacity: sub(A[3], 0.3, 0.9) });
        }
        if (P.op === "stack" && A[3] > 0){
          T(g, d.xB + w / 2 + dep / 2, GY - hp - d.dh * PXC - dep - 12, "Δ`G` = " + num(d.dG, 1) + " N", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(A[3], 0, 0.6) });
        }
      }

      // ---- 压强箭头与数值
      const L = p => 50 * p / d.pmax, t4 = ease(sub(A[4], 0, 0.6)), lp = GY + 14 + 50 + 28;
      if (A[1] > 0){
        const op = sub(A[1], 0.4, 1);
        if (P.op === "stack"){
          pArrows(g, xA, w, L(lerp(d.p, d.pA, t4)), t4 > 0 ? "key" : "main", op);
          pArrows(g, d.xB, w, L(lerp(d.p, d.pB, t4)), t4 > 0 ? "key" : "main", op);
          [[xA, t4 > 0.5 ? "`p`_{A}′ = " + num(d.pA, 1) + " Pa" : "`p` = " + num(d.p, 1) + " Pa"], [d.xB, t4 > 0.5 ? "`p`_{B}′ = " + num(d.pB, 1) + " Pa" : "`p` = " + num(d.p, 1) + " Pa"]]
            .forEach(([x, t]) => T(g, x + w / 2, lp, t, { size: 19, anchor: "middle", fill: t4 > 0.5 ? "key" : "main", weight: 600, opacity: op }));
        } else {
          const fw = P.op === "vert" && A[2] > 0 ? w * (1 - d.f * ease(sub(A[2], 0.35, 1))) : w;
          pArrows(g, xA, fw, L(lerp(d.p, d.p1, t4)), t4 > 0 ? "key" : "main", op);
          T(g, xA + w / 2, lp, t4 > 0.5 ? "`p`′ = " + num(d.p1, 1) + " Pa" : "`p` = " + num(d.p, 1) + " Pa", { size: 19, anchor: "middle", fill: t4 > 0.5 ? "key" : "main", weight: 600, opacity: op });
        }
      }

      // ---- 右栏
      const o0 = A[0];
      T(g, PX, 92, "`ρ` = " + sciK(d.rho) + " kg/m^{3}", { size: 20, opacity: o0, halo: false });
      T(g, PX, 126, "`h` = " + num(P.h) + " cm = " + num(d.h, 3) + " m", { size: 20, opacity: o0, halo: false });
      T(g, PX, 160, "`S` = " + num(P.S) + " cm^{2} = " + num(d.Sm, 4) + " m^{2}", { size: 20, opacity: o0, halo: false });
      if (A[1] > 0){
        const gg = S(g, "g", { opacity: A[1] });
        S(gg, "line", { x1: PX, y1: 182, x2: 936, y2: 182, stroke: "grid", "stroke-width": 2 });
        T(gg, PX, 214, "`p` = `F`/`S` = `ρgSh`/`S` = `ρgh`", { size: 21, fill: "main", weight: 600, halo: false, opacity: sub(A[1], 0, 0.4) });
        T(gg, PX, 248, "= " + sciK(d.rho) + " kg/m^{3} × 10 N/kg × " + num(d.h, 3) + " m", { size: 19, halo: false, opacity: sub(A[1], 0.3, 0.7) });
        T(gg, PX, 282, "= " + num(d.p, 1) + " Pa", { size: 20, fill: "main", weight: 600, halo: false, opacity: sub(A[1], 0.6, 1) });
      }
      if (A[3] > 0){
        const t = P.op === "horiz" ? "`F` 变小，`S` 不变，`h` 变小" : P.op === "vert" ? "`F`、`S` 都变为原来的 " + d.fr1 + "，`h` 不变" : "B：`F` 增大 Δ`G`，`S` 不变";
        T(g, PX, 330, t, { size: 20, halo: false, opacity: A[3] });
      }
      if (A[4] > 0){
        const gg = S(g, "g", { opacity: A[4] });
        if (P.op === "horiz"){
          T(gg, PX, 376, "`p`′ = `ρgh`′ = " + num(d.p1, 1) + " Pa", { size: 20, halo: false });
          T(gg, PX, 410, "`p`′ < `p`", { size: 22, fill: "key", weight: 600, halo: false });
        } else if (P.op === "vert"){
          T(gg, PX, 376, "`p`′ = `ρgh` = " + num(d.p1, 1) + " Pa", { size: 20, halo: false });
          T(gg, PX, 410, "`p`′ = `p`", { size: 22, fill: "key", weight: 600, halo: false });
        } else {
          T(gg, PX, 372, "`p`_{A}′ = `ρg`(`h` − Δ`h`) = " + num(d.pA, 1) + " Pa", { size: 19, halo: false });
          T(gg, PX, 404, "`p`_{B}′ = (" + num(d.G, 1) + " N + " + num(d.dG, 1) + " N) ÷ " + num(d.Sm, 4) + " m^{2}", { size: 19, halo: false });
          T(gg, PX + 30, 434, "= " + num(d.pB, 1) + " Pa", { size: 19, halo: false });
        }
      }
      if (A[5] > 0){
        const gg = S(g, "g", { opacity: A[5] }), y0 = 462;
        S(gg, "rect", { x: PX - 12, y: y0, width: 384, height: 104, rx: 8, fill: "soft" });
        S(gg, "rect", { x: PX - 12, y: y0, width: 6, height: 104, fill: "ok" });
        const [l1, l2] = P.op === "horiz" ? ["水平切：`h` 变小，`p` 变小", "（`p` = `ρgh`，只看密度和高度）"]
          : P.op === "vert" ? ["竖直切：`h` 不变，`p` 不变", "（`F`、`S` 按同一比例减小）"]
          : ["叠放：`F` 增大、`S` 不变，`p` 增大", "被切的 A：`h` 变小，`p` 变小"];
        T(gg, PX + 8, y0 + 40, l1, { size: 21, fill: "ok", weight: 600, halo: false });
        T(gg, PX + 8, y0 + 78, l2, { size: 19, halo: false });
        if (s === 5) pulse(g, [xA + w / 2, GY], A[5], "ok", 8);
      }
    }
  };
})());
