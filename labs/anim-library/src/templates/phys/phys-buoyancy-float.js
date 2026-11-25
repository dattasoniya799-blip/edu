JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, num, sci } = JY;
  const CL = 430, CR = 730, CB = 548, CT = 196, PX = 15, S_AREA = 400, H0 = 14; // 器壁位置、每厘米像素、底面积 cm²、初始液深 cm
  const liquidName = r => Math.abs(r - 1) < 0.01 ? "水" : Math.abs(r - 0.8) < 0.01 ? "酒精" : r > 1 ? "盐水" : "液体";
  function derive(P){
    const { rho, rhoL, V, shape } = P, G = rho * V / 100;                // N，g 取 10 N/kg
    const state = Math.abs(rho - rhoL) < 0.005 ? "悬浮" : rho < rhoL ? "漂浮" : "沉底";
    const Vd = state === "漂浮" ? V * rho / rhoL : V, Fb = rhoL * Vd / 100, N = state === "沉底" ? G - Fb : 0;
    const size = shape === "ball" ? 2 * Math.cbrt(3 * V / (4 * Math.PI)) : Math.cbrt(V); // 高度（cm）
    return { G, state, Vd, Fb, N, size };
  }
  // 浸入深度 d（cm）时排开的体积
  function subVol(P, size, d){ d = clamp(d, 0, size); if (P.shape === "ball"){ const r = size / 2; return Math.PI * d * d * (3 * r - d) / 3; } return size * size * d; }
  function depthFor(P, size, Vd){ let lo = 0, hi = size; for (let i = 0; i < 40; i++){ const m = (lo + hi) / 2; subVol(P, size, m) < Vd ? lo = m : hi = m; } return (lo + hi) / 2; }
  return {
    id: "phys-buoyancy-float", subject: "物理", module: "浮力", title: "物体的浮沉",
    desc: "给出物体密度、液体密度、体积和形状，演示松手后漂浮、悬浮还是沉底，并画出受力和排开的液体。",
    kps: ["物体的浮沉条件", "阿基米德原理", "浮力的计算"],
    params: [
      { key: "shape", label: "形状", values: ["cube", "ball"], names: ["正方体", "球"] },
      { key: "rho", label: "物体密度", min: 0.2, max: 8, step: 0.1, unit: "g/cm³" },
      { key: "rhoL", label: "液体密度", min: 0.8, max: 1.3, step: 0.05, unit: "g/cm³" },
      { key: "V", label: "物体体积", min: 50, max: 800, step: 50, unit: "cm³" } ],
    presets: [
      { name: "木块放进水里", p: { shape: "cube", rho: 0.6, rhoL: 1, V: 500 } },
      { name: "铁块放进水里", p: { shape: "cube", rho: 7.9, rhoL: 1, V: 200 } },
      { name: "鸡蛋放进盐水", p: { shape: "ball", rho: 1.1, rhoL: 1.1, V: 60 } },
      { name: "冰块放进水里", p: { shape: "cube", rho: 0.9, rhoL: 1, V: 400 } } ],
    stepNames: ["放入前", "比较密度", "松手", "受力分析", "排开的液体", "结论"],
    caption(P, s){
      const d = derive(P), ln = liquidName(P.rhoL), cmp = d.state === "漂浮" ? "&lt;" : d.state === "悬浮" ? "=" : "&gt;";
      const rp = `<i>ρ</i><sub>物</sub>`, rl = `<i>ρ</i><sub>液</sub>`, Fb = `<i>F</i><sub>浮</sub>`;
      switch (s){
        case 0: return `用细线吊着一个物体，密度 ${num(P.rho)} g/cm³，体积 ${num(P.V)} cm³，下面是${ln}，密度 ${num(P.rhoL)} g/cm³。松手后它会怎样？`;
        case 1: return `先比密度：${rp} = ${num(P.rho)} ${cmp} ${rl} = ${num(P.rhoL)}。${d.state === "漂浮" ? "物体比液体“轻”，会<b>上浮</b>，最后漂在液面。" : d.state === "悬浮" ? "两者一样，物体可以<b>停在液体里任何深度</b>。" : "物体比液体“重”，会<b>下沉</b>到底。"}`;
        case 2: return d.state === "漂浮" ? `松手。物体落进液体，上下晃几下后停住，<b>一部分露在液面外</b>；液面也升高了一些。` : d.state === "悬浮" ? `松手。物体全部浸入液体后<b>停在中间</b>，不上浮也不下沉。` : `松手。物体一直<b>沉到容器底</b>，全部浸没在液体里。`;
        case 3: return d.state === "沉底" ? `静止时受三个力：重力 <i>G</i> = ${num(d.G)} N 向下，浮力 ${Fb} = ${num(d.Fb)} N 和容器底的支持力 <i>F</i><sub>支</sub> = ${num(d.N)} N 向上。${Fb} &lt; <i>G</i>。`
          : `静止时受两个力：重力 <i>G</i> = <i>ρ</i><sub>物</sub><i>gV</i> = ${num(d.G)} N 向下，浮力 ${Fb} 向上。二力平衡，所以 ${Fb} = <i>G</i> = <b>${num(d.Fb)} N</b>。`;
        case 4: return `带斜线的部分是物体排开液体的体积 <i>V</i><sub>排</sub> = ${num(d.Vd)} cm³。按阿基米德原理 ${Fb} = ${rl}<i>gV</i><sub>排</sub> = ${sci(P.rhoL * 1000)} kg/m³ × 10 N/kg × ${sci(d.Vd * 1e-6)} m³ = <b>${num(d.Fb)} N</b>。`;
        default: return d.state === "漂浮" ? `结论：${rp} &lt; ${rl} 时物体<b>漂浮</b>，${Fb} = <i>G</i>，<i>V</i><sub>排</sub> &lt; <i>V</i><sub>物</sub>。`
          : d.state === "悬浮" ? `结论：${rp} = ${rl} 时物体<b>悬浮</b>，${Fb} = <i>G</i>，<i>V</i><sub>排</sub> = <i>V</i><sub>物</sub>。`
          : `结论：${rp} &gt; ${rl} 时物体<b>沉底</b>，${Fb} &lt; <i>G</i>，<i>V</i><sub>排</sub> = <i>V</i><sub>物</sub>。`;
      }
    },
    draw(g, P, s, k){
      const d = derive(P), sizePx = d.size * PX, cxm = (CL + CR) / 2, ln = liquidName(P.rhoL);
      // 物体底面离容器底的高度（cm）：最终位置与起始位置
      const levelEnd = H0 + d.Vd / S_AREA;
      const dEnd = d.state === "漂浮" ? depthFor(P, d.size, d.Vd) : d.size;
      const altEnd = d.state === "漂浮" ? levelEnd - dEnd : d.state === "悬浮" ? (levelEnd - d.size) / 2 : 0;
      const altStart = (CB - 170) / PX;                                    // 吊在液面上方
      let alt = altStart;
      if (s > 2) alt = altEnd;
      else if (s === 2){
        if (d.state === "漂浮"){ const t = clamp(k / 0.5, 0, 1); alt = lerp(altStart, altEnd, ease(t)) + (k > 0.42 ? -0.7 * Math.exp(-7 * (k - 0.42)) * Math.sin(20 * (k - 0.42)) : 0); }
        else alt = lerp(altStart, altEnd, ease(k));
      }
      // 当前液面（随浸入体积升高）
      let level = H0; for (let i = 0; i < 4; i++) level = H0 + subVol(P, d.size, level - alt) / S_AREA;
      const yLevel = CB - level * PX, yBot = CB - alt * PX, yTop = yBot - sizePx, yc = (yBot + yTop) / 2;
      // 左栏：已知量
      const lx = 36; let ly = 84;
      T(g, lx, ly, "`ρ`_{物} = " + num(P.rho) + " g/cm^{3}", { size: 23, halo: false }); ly += 38;
      T(g, lx, ly, "`ρ`_{液} = " + num(P.rhoL) + " g/cm^{3}（" + ln + "）", { size: 23, halo: false }); ly += 38;
      T(g, lx, ly, "`V`_{物} = " + num(P.V) + " cm^{3}", { size: 23, halo: false }); ly += 30;
      const a1 = vis(s, k, 1);
      if (a1 > 0){
        const gg = S(g, "g", { opacity: a1 }); ly += 34;
        S(gg, "line", { x1: lx, y1: ly - 40, x2: lx + 300, y2: ly - 40, stroke: "grid", "stroke-width": 2 });
        const sign = d.state === "漂浮" ? "<" : d.state === "悬浮" ? "=" : ">";
        const t1 = T(gg, lx, ly, "`ρ`_{物}", { size: 30, halo: false }); let x = lx + t1.getComputedTextLength() + 14;
        const t2 = T(gg, x, ly, sign, { size: 34, fill: "key", weight: 600, halo: false }); x += t2.getComputedTextLength() + 14;
        T(gg, x, ly, "`ρ`_{液}", { size: 30, halo: false });
        T(gg, lx, ly + 40, d.state === "漂浮" ? "上浮，最后漂浮" : d.state === "悬浮" ? "可以停在任意深度" : "下沉，最后沉底", { size: 22, fill: "key", weight: 600, halo: false });
      }
      const a5 = vis(s, k, 5);
      if (a5 > 0){
        const gg = S(g, "g", { opacity: a5 }), y0 = 400;
        S(gg, "rect", { x: lx - 12, y: y0, width: 330, height: 132, rx: 8, fill: "soft" });
        S(gg, "rect", { x: lx - 12, y: y0, width: 6, height: 132, fill: "key" });
        T(gg, lx + 8, y0 + 44, d.state, { size: 32, fill: "key", weight: 600, halo: false });
        T(gg, lx + 8, y0 + 82, "`F`_{浮} " + (d.state === "沉底" ? "<" : "=") + " `G`", { size: 25, halo: false });
        T(gg, lx + 8, y0 + 116, "`V`_{排} " + (d.state === "漂浮" ? "<" : "=") + " `V`_{物}", { size: 25, halo: false });
      }
      // 液体
      S(g, "rect", { x: CL, y: yLevel, width: CR - CL, height: CB - yLevel, fill: "liquid" });
      // 物体
      const og = S(g, "g", {});
      const body = P.shape === "ball" ? { tag: "ellipse", a: { cx: cxm, cy: yc, rx: sizePx / 2, ry: sizePx / 2 } } : { tag: "rect", a: { x: cxm - sizePx / 2, y: yTop, width: sizePx, height: sizePx, rx: 3 } };
      S(og, body.tag, { ...body.a, fill: "obj", stroke: "ink", "stroke-width": 2.6 });
      // 浸在液体里的部分罩一层液体色，看起来在液面下
      const sub = clamp(yBot - yLevel, 0, sizePx);
      const defs = S(g, "defs", {});
      const cp = S(defs, "clipPath", { id: "clip-b" }); S(cp, "rect", { x: CL, y: yLevel, width: CR - CL, height: Math.max(0, CB - yLevel) });
      if (sub > 0) S(g, body.tag, { ...body.a, fill: "liquid", opacity: 0.45, "clip-path": "url(#clip-b)" });
      // 排开的液体：斜线
      const a4 = vis(s, k, 4);
      if (a4 > 0 && sub > 0){
        const pat = S(defs, "pattern", { id: "hatch", width: 10, height: 10, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
        S(pat, "line", { x1: 0, y1: 0, x2: 0, y2: 10, stroke: "main", "stroke-width": 3.2 });
        S(g, body.tag, { ...body.a, fill: "url(#hatch)", opacity: a4, "clip-path": "url(#clip-b)" });
        S(g, body.tag, { ...body.a, fill: "none", stroke: "ink", "stroke-width": 2.6 });
        const y0l = CB - H0 * PX, gg = S(g, "g", { opacity: a4 });
        S(gg, "line", { x1: CL, y1: y0l, x2: CR + 44, y2: y0l, stroke: "aux", "stroke-width": 2, "stroke-dasharray": "8 6" });
        T(gg, CR + 50, y0l + 20, "原来的液面", { size: 17, fill: "aux" });
        S(gg, "line", { x1: CR, y1: yLevel, x2: CR + 44, y2: yLevel, stroke: "main", "stroke-width": 2 });
        T(gg, CR + 50, yLevel - 7, "现在的液面", { size: 17, fill: "main" });
        const ymid = yLevel + sub / 2;
        S(gg, "line", { x1: cxm + sizePx / 2 - 6, y1: ymid, x2: CR + 44, y2: Math.max(ymid, y0l + 58), stroke: "main", "stroke-width": 1.6 });
        T(gg, CR + 50, Math.max(ymid, y0l + 58) + 6, "`V`_{排} = " + num(d.Vd) + " cm^{3}", { size: 20, fill: "main", weight: 600 });
      }
      // 液面线、器壁
      S(g, "line", { x1: CL, y1: yLevel, x2: CR, y2: yLevel, stroke: "main", "stroke-width": 2 });
      S(g, "path", { d: `M${CL - 14} ${CT} L${CL} ${CT + 8} L${CL} ${CB} L${CR} ${CB} L${CR} ${CT + 8} L${CR + 14} ${CT}`, fill: "none", stroke: "ink", "stroke-width": 4, "stroke-linejoin": "round", "stroke-linecap": "round" });
      S(g, "line", { x1: CL - 40, y1: CB + 3, x2: CR + 40, y2: CB + 3, stroke: "ink", "stroke-width": 2 });
      T(g, CL + 12, CB - 12, ln, { size: 18, fill: "main", halo: false });
      // 细线（松手前）
      const held = s < 2 ? 1 : s === 2 ? clamp(1 - k * 6, 0, 1) : 0;
      if (held > 0){ S(g, "line", { x1: cxm, y1: 8, x2: cxm, y2: yTop, stroke: "ink", "stroke-width": 1.8, opacity: held }); }
      // 受力
      const a3 = vis(s, k, 3);
      if (a3 > 0){
        const room = Math.max(40, (d.state === "沉底" ? 588 : CB - 12) - yc), Fmax = Math.max(d.G, d.Fb, 0.01), L = Math.min(120, room), sc = L / Fmax, e = easeOut(a3);
        const lg = Math.max(18, d.G * sc) * e, lb = Math.max(18, d.Fb * sc) * e, lnn = Math.max(18, d.N * sc) * e, gg = S(g, "g", { opacity: clamp(a3 * 3, 0, 1) });
        const sink = d.state === "沉底", xb = sink ? cxm - 16 : cxm, xn = cxm + 16;
        S(gg, "circle", { cx: cxm, cy: yc, r: 4.5, fill: "ink" });
        arrow(gg, cxm, yc, cxm, yc + lg, "key", 4);
        arrow(gg, xb, yc, xb, yc - lb, "main", 4);
        T(gg, cxm + 14, yc + lg + 2, "`G` = " + num(d.G) + " N", { size: 20, fill: "key", weight: 600 });
        if (sink){ arrow(gg, xn, yc, xn, yc - lnn, "ok", 4);
          const half = sizePx / 2 + 12;
          T(gg, cxm - Math.max(28, lb < sizePx / 2 ? half : 28), yc - lb + 6, "`F`_{浮} = " + num(d.Fb) + " N", { size: 20, fill: "main", weight: 600, anchor: "end" });
          T(gg, cxm + Math.max(28, lnn < sizePx / 2 ? half : 28), yc - lnn + 6, "`F`_{支} = " + num(d.N) + " N", { size: 20, fill: "ok", weight: 600 }); }
        else T(gg, cxm + 14, yc - lb + 8, "`F`_{浮} = " + num(d.Fb) + " N", { size: 20, fill: "main", weight: 600 });
      }
    }
  };
})());
