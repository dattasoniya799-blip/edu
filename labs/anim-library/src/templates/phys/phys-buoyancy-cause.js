/* 浮力产生的原因：浸没的正方体上下表面的压力差 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, vis, sub, num, pulse } = JY;
  const LIQ = { water: { name: "水", r: 1.0 }, alcohol: { name: "酒精", r: 0.8 }, brine: { name: "盐水", r: 1.1 } };
  const CL = 150, CR = 530, CB = 560, CT = 100, YS = 130, CX = 340;   // 容器左右壁、底、口，液面，正方体中线
  const LMAX = 90;                                                     // 下表面压力箭头的长度（px），其余按比例
  const PX = 610;                                                      // 右栏左边
  const rhoTxt = r => r.toFixed(1) + "×10^{3} kg/m^{3}";
  const rhoH = r => r.toFixed(1) + "×10<sup>3</sup> kg/m<sup>3</sup>";

  function build(P){
    const L = LIQ[P.liquid], a = P.a, h1 = P.h1, h2 = h1 + a;
    const Scm = a * a;                                     // cm²
    const F1 = L.r * h1 * Scm / 100, F2 = L.r * h2 * Scm / 100, Fb = F2 - F1;   // N（ρgh S，g = 10 N/kg）
    const p1 = 100 * L.r * h1, p2 = 100 * L.r * h2;        // Pa
    const u = Math.min(320 / h2, 190 / a);                 // 每厘米多少像素
    const side = a * u, yTop = YS + h1 * u, yBot = YS + h2 * u, xL = CX - side / 2, xR = CX + side / 2;
    const c = LMAX / h2;                                   // 压力箭头：每厘米深度多少像素
    return { L, a, h1, h2, Scm, F1, F2, Fb, p1, p2, u, side, yTop, yBot, xL, xR, c };
  }

  return {
    id: "phys-buoyancy-cause", subject: "物理", module: "浮力", title: "浮力产生的原因",
    desc: "给出正方体边长、上表面深度和液体，画出浸没的正方体各面受到的液体压力，算出上、下表面压力差就是浮力，并说明浮力与浸没深度无关。讲“浮力是怎样产生的”“压力差法求浮力”时用。",
    kps: ["浮力产生的原因", "压力差法求浮力", "液体压强 p = ρgh", "浮力与浸没深度无关"],
    params: [
      { key: "a", label: "正方体边长", min: 4, max: 15, step: 1, unit: "cm" },
      { key: "h1", label: "上表面深度", min: 2, max: 15, step: 1, unit: "cm" },
      { key: "liquid", label: "液体", values: ["water", "alcohol", "brine"], names: ["水", "酒精", "盐水"] } ],
    presets: [
      { name: "边长 10 cm 浸没在水中", p: { a: 10, h1: 10, liquid: "water" } },
      { name: "刚好浸没（上表面很浅）", p: { a: 12, h1: 2, liquid: "water" } },
      { name: "小正方体在深处", p: { a: 5, h1: 15, liquid: "water" } },
      { name: "浸没在酒精中", p: { a: 10, h1: 6, liquid: "alcohol" } },
      { name: "浸没在盐水中", p: { a: 8, h1: 12, liquid: "brine" } } ],
    stepNames: ["浸没的物体", "侧面压力抵消", "上表面压力", "下表面压力", "压力差", "与深度无关"],
    caption(P, s){
      const d = build(P), r = `<i>ρ</i><sub>液</sub>`, F1 = `<i>F</i><sub>1</sub>`, F2 = `<i>F</i><sub>2</sub>`, Fb = `<i>F</i><sub>浮</sub>`;
      switch (s){
        case 0: return `边长 ${d.a} cm 的正方体浸没在${d.L.name}中，上表面深 <i>h</i><sub>1</sub> = ${d.h1} cm，下表面深 <i>h</i><sub>2</sub> = ${d.h2} cm。液体对它的各个面都有压力。`;
        case 1: return `左右两个侧面（前后也一样）在同一深度处压强相等，面积也相等，所以<b>压力大小相等、方向相反，互相抵消</b>。`;
        case 2: return `上表面受到向下的压力 ${F1} = <i>p</i><sub>1</sub><i>S</i> = ${r}<i>gh</i><sub>1</sub><i>S</i> = <b>${num(d.F1, 3)} N</b>。`;
        case 3: return `下表面更深，压强更大，受到向上的压力 ${F2} = ${r}<i>gh</i><sub>2</sub><i>S</i> = <b>${num(d.F2, 3)} N</b>，${F2} &gt; ${F1}。`;
        case 4: return `向上的压力大于向下的压力，合起来就是竖直向上的浮力：<b>${Fb} = ${F2} − ${F1} = ${num(d.Fb, 3)} N</b>。`;
        default: return `${Fb} = ${r}<i>g</i>(<i>h</i><sub>2</sub> − <i>h</i><sub>1</sub>)<i>S</i> = ${r}<i>gV</i>，只与液体密度和排开的体积有关，<b>与浸没的深度无关</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P);
      T(g, 24, 38, "浮力产生的原因", { size: 27, fill: "main", weight: 600, halo: false });

      // ---- 第 1 步：容器、液体、正方体 ----
      const a0 = vis(s, k, 0);
      S(g, "rect", { x: CL, y: YS, width: CR - CL, height: CB - YS, fill: "liquid", opacity: easeOut(clamp(a0 * 2, 0, 1)) });
      S(g, "line", { x1: CL, y1: YS, x2: CR, y2: YS, stroke: "main", "stroke-width": 2, opacity: clamp(a0 * 2, 0, 1) });
      S(g, "path", { d: `M${CL} ${CT} L${CL} ${CB} L${CR} ${CB} L${CR} ${CT}`, fill: "none", stroke: "ink", "stroke-width": 4, "stroke-linejoin": "round", "stroke-linecap": "round" });
      T(g, CL + 12, CB - 14, d.L.name, { size: 18, fill: "main", halo: false });
      const drop = (1 - easeOut(sub(a0, 0.2, 0.9))) * 40;
      const og = S(g, "g", { opacity: sub(a0, 0.2, 0.5), transform: `translate(0 ${-drop})` });
      S(og, "rect", { x: d.xL, y: d.yTop, width: d.side, height: d.side, fill: "obj", stroke: "ink", "stroke-width": 2.6 });
      // 深度标注
      const ad = sub(a0, 0.6, 1);
      if (ad > 0){
        const gd = S(g, "g", { opacity: ad });
        const dim = (x, y1, y2, lab, right) => {
          S(gd, "line", { x1: x, y1, x2: x, y2, stroke: "aux", "stroke-width": 1.8 });
          [y1, y2].forEach(y => S(gd, "line", { x1: x - 6, y1: y, x2: x + 6, y2: y, stroke: "aux", "stroke-width": 1.8 }));
          T(gd, right ? x + 10 : x - 10, (y1 + y2) / 2 + 7, lab, { size: 20, anchor: right ? "start" : "end", fill: "ink" });
        };
        S(gd, "line", { x1: CL - 30, y1: YS, x2: CL, y2: YS, stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 5" });
        S(gd, "line", { x1: CR, y1: YS, x2: CR + 30, y2: YS, stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 5" });
        S(gd, "line", { x1: CL - 30, y1: d.yTop, x2: d.xL, y2: d.yTop, stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 5" });
        S(gd, "line", { x1: d.xR, y1: d.yBot, x2: CR + 30, y2: d.yBot, stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 5" });
        dim(CL - 22, YS, d.yTop, "`h`_{1}", false);
        dim(CR + 22, YS, d.yBot, "`h`_{2}", true);
      }
      // 右栏：已知量
      const px = PX;
      T(g, px, 96, "`ρ`_{液} = " + rhoTxt(d.L.r) + "（" + d.L.name + "）", { size: 20, halo: false, opacity: sub(a0, 0.3, 0.7) });
      T(g, px, 130, "`a` = " + d.a + " cm，`S` = `a`^{2} = " + d.Scm + " cm^{2}", { size: 20, halo: false, opacity: sub(a0, 0.45, 0.85) });
      T(g, px, 164, "`h`_{1} = " + d.h1 + " cm，`h`_{2} = " + d.h2 + " cm", { size: 20, halo: false, opacity: sub(a0, 0.6, 1) });

      // ---- 第 2 步：侧面压力（左右等大反向） ----
      const a1 = vis(s, k, 1);
      if (a1 > 0){
        const e = easeOut(a1), gs = S(g, "g", {});
        [0.2, 0.5, 0.8].forEach(f => {
          const y = d.yTop + f * d.side, len = d.c * (d.h1 + f * d.a) * e;
          if (len < 2) return;
          arrow(gs, d.xL - len - 2, y, d.xL - 2, y, "aux", 2.6, { head: 10 });
          arrow(gs, d.xR + len + 2, y, d.xR + 2, y, "aux", 2.6, { head: 10 });
        });
      }

      // ---- 第 3 步：上表面压力（向下） ----
      const n = d.side > 110 ? 5 : 3;
      const a2 = vis(s, k, 2);
      if (a2 > 0){
        const e = easeOut(sub(a2, 0, 0.7)), len = d.c * d.h1 * e;
        for (let i = 0; i < n; i++){ const x = d.xL + d.side * (i + 0.5) / n; if (len > 1) arrow(g, x, d.yTop - 2 - len, x, d.yTop - 2, "alt", 2.8, { head: 10 }); }
        T(g, d.xR + 10, d.yTop - 8, "`F`_{1}", { size: 21, fill: "alt", weight: 600, opacity: sub(a2, 0.4, 0.8) });
        T(g, px, 214, "`F`_{1} = `ρ`_{液}`gh`_{1}`S` = " + num(d.F1, 3) + " N", { size: 21, fill: "alt", weight: 600, halo: false, opacity: sub(a2, 0.5, 1) });
      }

      // ---- 第 4 步：下表面压力（向上） ----
      const a3 = vis(s, k, 3);
      if (a3 > 0){
        const e = easeOut(sub(a3, 0, 0.7)), len = d.c * d.h2 * e;
        for (let i = 0; i < n; i++){ const x = d.xL + d.side * (i + 0.5) / n; if (len > 1) arrow(g, x, d.yBot + 2 + len, x, d.yBot + 2, "main", 2.8, { head: 10 }); }
        T(g, d.xR + 10, d.yBot + LMAX / 2 + 10, "`F`_{2}", { size: 21, fill: "main", weight: 600, opacity: sub(a3, 0.4, 0.8) });
        T(g, px, 250, "`F`_{2} = `ρ`_{液}`gh`_{2}`S` = " + num(d.F2, 3) + " N", { size: 21, fill: "main", weight: 600, halo: false, opacity: sub(a3, 0.5, 1) });
      }

      // ---- 第 5 步：压力差 = 浮力（右栏受力图） ----
      const a4 = vis(s, k, 4);
      if (a4 > 0){
        const O = [700, 400], L2 = 100, L1 = 100 * d.h1 / d.h2, e = easeOut(sub(a4, 0, 0.5));
        const gf = S(g, "g", { opacity: clamp(a4 * 3, 0, 1) });
        S(gf, "line", { x1: PX, y1: 282, x2: 930, y2: 282, stroke: "grid", "stroke-width": 2 });
        arrow(gf, O[0], O[1], O[0], O[1] - L2 * e, "main", 4);
        arrow(gf, O[0], O[1], O[0], O[1] + L1 * e, "alt", 4);
        S(gf, "circle", { cx: O[0], cy: O[1], r: 5, fill: "ink" });
        T(gf, O[0] - 14, O[1] - L2 + 8, "`F`_{2}", { size: 21, fill: "main", weight: 600, anchor: "end" });
        T(gf, O[0] - 14, O[1] + Math.max(L1, 14) + 6, "`F`_{1}", { size: 21, fill: "alt", weight: 600, anchor: "end" });
        // 合起来：向上的浮力
        const e2 = easeOut(sub(a4, 0.45, 0.9)), Ln = L2 - L1;
        if (e2 > 0){
          T(g, 775, O[1] + 8, "⇒", { size: 30, anchor: "middle", fill: "aux", opacity: e2, halo: false });
          S(g, "circle", { cx: 850, cy: O[1], r: 5, fill: "ink", opacity: e2 });
          arrow(g, 850, O[1], 850, O[1] - Ln * e2, "ok", 4.5);
          T(g, 864, O[1] - Ln * e2 + 8, "`F`_{浮}", { size: 21, fill: "ok", weight: 600, opacity: e2 });
        }
        // 正方体上画出浮力
        if (e2 > 0){
          const cy = (d.yTop + d.yBot) / 2, Lb = Ln * e2;          // 与右边受力图同一比例
          S(g, "circle", { cx: CX, cy, r: 4.5, fill: "ink", opacity: e2 });
          arrow(g, CX, cy, CX, cy - Lb, "ok", 4);
        }
        T(g, PX, 534, "`F`_{浮} = `F`_{2} − `F`_{1} = " + num(d.Fb, 3) + " N", { size: 24, fill: "ok", weight: 600, halo: false, opacity: sub(a4, 0.7, 1) });
      }

      // ---- 第 6 步：化简为 ρgV，与深度无关 ----
      const a5 = vis(s, k, 5);
      if (a5 > 0){
        const xa = d.xL + 12;   // 在正方体左侧里边标出 a = h2 − h1
        const ga = S(g, "g", { opacity: sub(a5, 0, 0.4) });
        S(ga, "line", { x1: xa, y1: d.yTop + 3, x2: xa, y2: d.yBot - 3, stroke: "key", "stroke-width": 2.4 });
        [d.yTop + 3, d.yBot - 3].forEach(y => S(ga, "line", { x1: xa - 5, y1: y, x2: xa + 5, y2: y, stroke: "key", "stroke-width": 2.4 }));
        T(ga, xa + 8, d.yTop + d.side * 0.75 + 7, "`a`", { size: 20, fill: "key", weight: 600 });
        if (s === 5) pulse(g, [xa, (d.yTop + d.yBot) / 2], sub(a5, 0, 0.6), "key", 10);
        T(g, PX, 572, "= `ρ`_{液}`g`(`h`_{2} − `h`_{1})`S` = `ρ`_{液}`gV`", { size: 21, fill: "key", weight: 600, halo: false, opacity: sub(a5, 0.3, 0.8) });
      }
    }
  };
})());
