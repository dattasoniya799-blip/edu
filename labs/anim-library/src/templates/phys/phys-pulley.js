/* 滑轮与滑轮组：定滑轮 / 动滑轮 / 一定一动滑轮组（n = 2 向下拉，n = 3 向上拉）。不计绳重和摩擦 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, vis, sub, num, seg, arc, dot, pulse } = JY;
  const YC = 66, KPX = 100, LW = 56, LH = 56, GW = 24, GH = 30;   // 天花板 y、每米多少像素、物体宽高、手的宽高
  const NAME = { fixed: "定滑轮", movable: "动滑轮", n2: "滑轮组（`n` = 2）", n3: "滑轮组（`n` = 3）" };
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>");

  function derive(P){
    const n = P.type === "fixed" ? 1 : P.type === "n3" ? 3 : 2;
    const F = n === 1 ? P.G : (P.G + P.Gm) / n, hpx = P.h * KPX, spx = n * hpx;
    const sc = 80 / Math.max(P.G, F);                               // 力的箭头：最大的那个画 80 像素
    return { n, F, s: n * P.h, hpx, spx, LG: P.G * sc, LF: F * sc, up: P.type === "movable" || P.type === "n3" };
  }
  const fmtF = F => Math.abs(F * 100 - Math.round(F * 100)) > 1e-6 ? "≈ " + num(F, 1) : "= " + num(F);

  /* 装置在“物体已上升 t × h”时的样子。rope：依次的绳段（L 直线 / A 圆弧），cnt：与动滑轮相连（承担物重）的绳段序号 */
  function geom(P, d, t){
    const up = d.hpx * t, mv = d.spx * t, L = (a, b) => ({ L: 1, a, b }), A = (c, r, a0, a1) => ({ A: 1, c, r, a0, a1 });
    if (P.type === "fixed"){
      const xF = 330, yF = 116, rF = 32, load = { x: xF - rF, top: 414 - up }, hand = { x: xF + rF, y: 300 + mv };
      return { load, hand, dir: 1, side: 1, ceil: [xF - 70, xF + 70],
        pul: [{ c: [xF, yF], r: rF, name: "定滑轮", lab: [xF - rF - 12, yF + 6, "end"] }],
        frames: [[[xF, YC], [xF, yF]]], ties: [],
        rope: [L([load.x, load.top], [xF - rF, yF]), A([xF, yF], rF, 180, 360), L([xF + rF, yF], [hand.x, hand.y - GH / 2])], cnt: [0] };
    }
    if (P.type === "movable"){
      const xM = 330, rM = 32, yM = 370 - up, load = { x: xM, top: yM + rM + 28 }, hand = { x: xM + rM, y: 300 - mv };
      return { load, hand, dir: -1, side: 1, ceil: [xM - rM - 56, xM - rM + 26],
        pul: [{ c: [xM, yM], r: rM, name: "动滑轮", lab: [xM - rM - 12, yM + 6, "end"] }],
        frames: [[[xM, yM], [xM, load.top]]], ties: [[xM - rM, YC]],
        rope: [L([xM - rM, YC], [xM - rM, yM]), A([xM, yM], rM, 180, 0), L([xM + rM, yM], [hand.x, hand.y + GH / 2])], cnt: [0, 2] };
    }
    if (P.type === "n2"){
      const xF = 320, yF = 120, rF = 40, xM = 336, rM = 24, yM = 290 - up, load = { x: xM, top: yM + rM + 28 }, hand = { x: xF - rF, y: 320 + mv }, tie = [xF - 8, yF + rF + 8];
      return { load, hand, dir: 1, side: -1, ceil: [xF - 80, xF + 80],
        pul: [{ c: [xF, yF], r: rF, name: "定滑轮", lab: [xF - rF - 12, yF + 6, "end"] }, { c: [xM, yM], r: rM, name: "动滑轮", lab: [xM + rM + 12, yM + 6, "start"] }],
        frames: [[[xF, YC], [xF, yF]], [[xF, yF], tie], [[xM, yM], [xM, load.top]]], ties: [tie],
        rope: [L(tie, [xM - rM, yM]), A([xM, yM], rM, 180, 0), L([xM + rM, yM], [xF + rF, yF]), A([xF, yF], rF, 360, 180), L([xF - rF, yF], [hand.x, hand.y - GH / 2])], cnt: [0, 2] };
    }
    const xF = 318, yF = 112, rF = 22, xM = 330, rM = 34, yM = 360 - up, load = { x: xM, top: yM + rM + 28 }, hand = { x: xM + rM, y: 305 - mv }, tie = [xM + 10, yM - rM - 8];
    return { load, hand, dir: -1, side: 1, ceil: [xF - 70, xF + 30],
      pul: [{ c: [xF, yF], r: rF, name: "定滑轮", lab: [xF - rF - 12, yF + 6, "end"] }, { c: [xM, yM], r: rM, name: "动滑轮", lab: [xM - rM - 12, yM + 6, "end"] }],
      frames: [[[xF, YC], [xF, yF]], [[xM, yM], tie], [[xM, yM], [xM, load.top]]], ties: [tie],
      rope: [L(tie, [xF + rF, yF]), A([xF, yF], rF, 360, 180), L([xF - rF, yF], [xM - rM, yM]), A([xM, yM], rM, 180, 0), L([xM + rM, yM], [hand.x, hand.y + GH / 2])], cnt: [0, 2, 4] };
  }
  const plen = p => p.L ? Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) : p.r * Math.abs(p.a1 - p.a0) * Math.PI / 180;
  function piece(g, p, f, color, op){
    if (f <= 0) return;
    if (p.L) seg(g, p.a, p.b, { progress: f, color, width: 3, opacity: op });
    else arc(g, p.c, p.r, p.a0, p.a0 + (p.a1 - p.a0) * f, { color, width: 3, opacity: op });
  }
  /* 尺寸标注：竖直线段 + 两端短横 + 文字 */
  function bracket(g, x, y1, y2, text, side, col, op){
    if (Math.abs(y2 - y1) < 1) return;
    const gg = S(g, "g", { opacity: op });
    seg(gg, [x, y1], [x, y2], { color: col, width: 2 });
    [y1, y2].forEach(y => seg(gg, [x - 6, y], [x + 6, y], { color: col, width: 2 }));
    return gg;
  }

  return {
    id: "phys-pulley", subject: "物理", module: "简单机械", title: "滑轮与滑轮组",
    desc: "给出滑轮类型（定滑轮、动滑轮、一定一动滑轮组 n = 2 或 n = 3）、物重、动滑轮重和提升高度，数绳子段数，算拉力 F = (G + G动)/n，并按比例演示绳端移动 s = nh。",
    kps: ["定滑轮和动滑轮的特点", "滑轮组承担物重的绳子段数", "滑轮组拉力 F = (G + G动)/n", "绳端移动距离 s = nh"],
    params: [
      { key: "type", label: "类型", values: ["fixed", "movable", "n2", "n3"], names: ["定滑轮", "动滑轮", "滑轮组 n = 2", "滑轮组 n = 3"] },
      { key: "G", label: "物重 G", min: 40, max: 300, step: 10, unit: "N" },
      { key: "Gm", label: "动滑轮重 G动", min: 0, max: 30, step: 2, unit: "N" },
      { key: "h", label: "提升高度 h", min: 0.2, max: 0.5, step: 0.1, unit: "m" } ],
    presets: [
      { name: "定滑轮", p: { type: "fixed", G: 100, Gm: 0, h: 0.4 } },
      { name: "动滑轮", p: { type: "movable", G: 100, Gm: 10, h: 0.3 } },
      { name: "滑轮组（n = 2，向下拉）", p: { type: "n2", G: 200, Gm: 20, h: 0.5 } },
      { name: "滑轮组（n = 3，向上拉）", p: { type: "n3", G: 270, Gm: 30, h: 0.5 } },
      { name: "不计动滑轮重（n = 3）", p: { type: "n3", G: 60, Gm: 0, h: 0.2 } } ],
    stepNames: ["装置", "数绳子段数", "拉力", "拉动", "特点"],
    dur: [1600, 1500, 1300, 1800, 1200],
    caption(P, s){
      const d = derive(P), F = `<i>F</i>`, G = `<i>G</i>`, Gm = `<i>G</i><sub>动</sub>`;
      switch (s){
        case 0: return P.type === "fixed" ? `用定滑轮提升重 ${num(P.G)} N 的物体：滑轮的轴固定不动，绳子一端挂物体，手拉另一端。`
          : P.type === "movable" ? `用动滑轮提升重 ${num(P.G)} N 的物体：绳子一端固定，绕过滑轮由手向上拉，滑轮随物体一起上升。`
          : `一个定滑轮和一个动滑轮组成滑轮组，用它提升重 ${num(P.G)} N 的物体，${P.Gm === 0 ? "不计动滑轮重" : `动滑轮重 ${num(P.Gm)} N`}。`;
        case 1: return P.type === "fixed" ? `定滑轮不随物体移动，物体只由 <b>1 段</b>绳子吊着，<i>n</i> = 1。`
          : P.type === "movable" ? `把动滑轮和物体看成一个整体，与动滑轮相连的绳子有 <b>2 段</b>，所以 <i>n</i> = 2。`
          : P.type === "n2" ? `只数<b>与动滑轮相连</b>的绳子，共 <b>2 段</b>，<i>n</i> = 2。手拉的那段连在定滑轮上，不算。`
          : `只数<b>与动滑轮相连</b>的绳子：绳头系在动滑轮上，共 <b>3 段</b>，<i>n</i> = 3。`;
        case 2: return P.type === "fixed" ? `不计摩擦，定滑轮两边绳子的拉力相等，所以 ${F} = ${G} = <b>${num(d.F)} N</b>，定滑轮<b>不省力</b>。`
          : `${d.n} 段绳子共同承担物体和动滑轮的总重：${F} = (${G} + ${Gm})/<i>n</i> = (${num(P.G)} + ${num(P.Gm)})/${d.n} N <b>${fmtF(d.F)} N</b>。`;
        case 3: return P.type === "fixed" ? `物体上升 <i>h</i> = ${num(P.h)} m，手把绳端向下拉 <i>s</i> = <i>h</i> = <b>${num(P.h)} m</b>：不省距离，但改变了力的方向。`
          : `物体上升 <i>h</i> = ${num(P.h)} m，绳端要移动 <i>s</i> = <i>nh</i> = ${d.n} × ${num(P.h)} m = <b>${num(d.s)} m</b>：省了力，却费了距离。`;
        default: return P.type === "fixed" ? `<b>定滑轮</b>实质是等臂杠杆：不省力，也不费距离，但<b>能改变力的方向</b>。`
          : P.type === "movable" ? `<b>动滑轮</b>能省力（不计动滑轮重时省一半力），但费距离，<b>不能改变力的方向</b>。`
          : P.type === "n2" ? `这个滑轮组<b>既省力，又能改变力的方向</b>（向下拉），代价是 <i>s</i> = 2<i>h</i>，费距离。`
          : `这个滑轮组 <i>n</i> = 3，拉力只有总重的三分之一，但 <i>s</i> = 3<i>h</i>；向上拉，<b>没有改变力的方向</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = derive(P), a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const t = ease(a3), G0 = geom(P, d, 0), Gt = geom(P, d, t);
      T(g, 24, 38, NAME[P.type], { size: 27, fill: "main", weight: 600, halo: false });

      // ---- 右栏：已知量与计算 ----
      const px = 560; let py = 96;
      const known = [`物重 \`G\` = ${num(P.G)} N`].concat(P.type === "fixed" ? [] : [`动滑轮重 \`G\`_{动} = ${num(P.Gm)} N`], [`提升高度 \`h\` = ${num(P.h)} m`]);
      known.forEach(l => { T(g, px, py, l, { size: 22, halo: false, opacity: sub(a0, 0.5, 1) }); py += 34; });
      T(g, px, py - 6, "（不计绳重和摩擦）", { size: 16, fill: "aux", halo: false, opacity: sub(a0, 0.5, 1) });
      if (a1 > 0) T(g, px, 238, `绳子段数 \`n\` = ${d.n}`, { size: 25, fill: "key", weight: 600, halo: false, opacity: sub(a1, 0.6, 1) });
      if (a2 > 0){
        const gg = S(g, "g", { opacity: sub(a2, 0.3, 1) });
        if (P.type === "fixed"){ T(gg, px, 292, "`F` = `G`", { size: 23, halo: false }); T(gg, px, 328, `= ${num(d.F)} N`, { size: 23, fill: "main", weight: 600, halo: false }); }
        else { T(gg, px, 292, "`F` = (`G` + `G`_{动}) / `n`", { size: 23, halo: false });
          T(gg, px, 328, `= (${num(P.G)} N + ${num(P.Gm)} N) / ${d.n} ${fmtF(d.F)} N`, { size: 23, fill: "main", weight: 600, halo: false }); }
      }
      if (a3 > 0) T(g, px, 382, P.type === "fixed" ? `\`s\` = \`h\` = ${num(P.h)} m` : `\`s\` = \`nh\` = ${d.n} × ${num(P.h)} m = ${num(d.s)} m`,
        { size: 23, fill: "ok", weight: 600, halo: false, opacity: sub(a3, 0.7, 1) });
      if (a4 > 0){
        const gg = S(g, "g", { opacity: a4 }), y0 = 410;
        S(gg, "rect", { x: px - 12, y: y0, width: 376, height: 156, rx: 8, fill: "soft" });
        S(gg, "rect", { x: px - 12, y: y0, width: 6, height: 156, fill: "ok" });
        const lines = P.type === "fixed" ? ["不省力：`F` = `G`", "不省距离：`s` = `h`", "能改变力的方向"]
          : P.type === "movable" ? ["省力：`F` = (`G` + `G`_{动}) / 2", "费距离：`s` = 2`h`", "不能改变力的方向"]
          : P.type === "n2" ? ["省力：`F` = (`G` + `G`_{动}) / 2", "费距离：`s` = 2`h`", "能改变力的方向（向下拉）"]
          : ["省力：`F` = (`G` + `G`_{动}) / 3", "费距离：`s` = 3`h`", "不能改变力的方向（向上拉）"];
        T(gg, px + 8, y0 + 40, P.type === "fixed" || P.type === "movable" ? NAME[P.type] + "的特点" : "滑轮组的特点", { size: 26, fill: "ok", weight: 600, halo: false });
        lines.forEach((l, i) => T(gg, px + 8, y0 + 78 + i * 32, l, { size: 21, halo: false }));
      }

      // ---- 天花板 ----
      const c0 = sub(a0, 0, 0.3), cg = S(g, "g", { opacity: c0 });
      S(cg, "line", { x1: Gt.ceil[0], y1: YC, x2: Gt.ceil[1], y2: YC, stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" });
      for (let x = Gt.ceil[0] + 4; x < Gt.ceil[1] - 6; x += 12) S(cg, "line", { x1: x, y1: YC, x2: x + 9, y2: YC - 10, stroke: "ink", "stroke-width": 1.6 });

      // ---- 拉动后：原来的位置（虚线）----
      const ghost = sub(a3, 0, 0.25);
      if (ghost > 0){
        S(g, "rect", { x: G0.load.x - LW / 2, y: G0.load.top, width: LW, height: LH, rx: 3, fill: "none", stroke: "aux", "stroke-width": 2, "stroke-dasharray": "7 6", opacity: ghost });
        S(g, "rect", { x: G0.hand.x - GW / 2, y: G0.hand.y - GH / 2, width: GW, height: GH, rx: 8, fill: "none", stroke: "aux", "stroke-width": 2, "stroke-dasharray": "6 5", opacity: ghost });
      }

      // ---- 滑轮、支架 ----
      const pg = S(g, "g", { opacity: c0 });
      Gt.frames.forEach(([a, b]) => seg(pg, a, b, { color: "ink", width: 3.4 }));
      Gt.pul.forEach(p => { S(pg, "circle", { cx: p.c[0], cy: p.c[1], r: p.r, fill: "soft", stroke: "ink", "stroke-width": 2.6 });
        S(pg, "circle", { cx: p.c[0], cy: p.c[1], r: p.r - 7, fill: "none", stroke: "aux", "stroke-width": 1.4 });
        dot(pg, p.c, { r: 4 }); });
      Gt.frames.forEach(([a, b]) => seg(pg, a, b, { color: "ink", width: 3.4 }));
      Gt.ties.forEach(p => dot(pg, p, { r: 4.5 }));
      Gt.pul.forEach(p => T(g, p.lab[0], p.lab[1], p.name, { size: 17, anchor: p.lab[2], fill: "aux", opacity: sub(a0, 0.6, 1) }));

      // ---- 绳子：依次画出；数段数时，承担物重的几段变红 ----
      const lens = Gt.rope.map(plen), tot = lens.reduce((a, b) => a + b, 0);
      let rem = sub(a0, 0.15, 0.75) * tot;
      Gt.rope.forEach((p, i) => { const f = clamp(rem / lens[i], 0, 1); rem -= lens[i];
        piece(g, p, f, "ink");
        if (a1 > 0 && Gt.cnt.includes(i)) piece(g, p, 1, "key", sub(a1, Gt.cnt.indexOf(i) / (d.n + 1), (Gt.cnt.indexOf(i) + 1) / (d.n + 1))); });

      // ---- 物体与手 ----
      const ob = sub(a0, 0.55, 1);
      S(g, "rect", { x: Gt.load.x - LW / 2, y: Gt.load.top, width: LW, height: LH, rx: 3, fill: "obj", stroke: "ink", "stroke-width": 2.6, opacity: ob });
      const hg = S(g, "g", { opacity: ob });
      S(hg, "rect", { x: Gt.hand.x - GW / 2, y: Gt.hand.y - GH / 2, width: GW, height: GH, rx: 8, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
      T(hg, Gt.hand.x, Gt.hand.y + 6, "手", { size: 16, anchor: "middle", halo: false });

      // ---- 段数编号 ----
      if (a1 > 0) Gt.cnt.forEach((ci, j) => { const p = Gt.rope[ci], m = [(p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2], f = sub(a1, j / (d.n + 1), (j + 1) / (d.n + 1));
        if (f <= 0) return;
        const bg = S(g, "g", { opacity: easeOut(f) });
        S(bg, "circle", { cx: m[0], cy: m[1], r: 12, fill: "bg", stroke: "key", "stroke-width": 2 });
        T(bg, m[0], m[1] + 5.5, String(j + 1), { size: 16, anchor: "middle", fill: "key", weight: 600, halo: false });
        if (s === 1) pulse(g, m, f, "key", 12); });

      // ---- 力 ----
      if (a2 > 0){
        const e = easeOut(sub(a2, 0, 0.7)), lab = sub(a2, 0.5, 1), lc = [Gt.load.x, Gt.load.top + LH / 2];
        dot(g, lc, { r: 4, color: "key" });
        arrow(g, lc[0], lc[1], lc[0], lc[1] + d.LG * e, "key", 3.6);
        T(g, lc[0] + (P.type === "n2" ? -10 : 0), lc[1] + d.LG + 22, `\`G\` = ${num(P.G)} N`, { size: 19, anchor: P.type === "n2" ? "start" : "middle", fill: "key", weight: 600, opacity: lab });
        const hy = Gt.hand.y + Gt.dir * GH / 2, hx = Gt.hand.x;
        arrow(g, hx, hy, hx, hy + Gt.dir * d.LF * e, "main", 3.6);
        T(g, hx + Gt.side * 16, hy + Gt.dir * d.LF / 2 + 6, `\`F\` ${fmtF(d.F)} N`, { size: 19, anchor: Gt.side > 0 ? "start" : "end", fill: "main", weight: 600, opacity: lab });
      }

      // ---- 移动距离 ----
      if (a3 > 0){
        const lab = sub(a3, 0.75, 1), hs = P.type === "n2" ? 1 : -1;     // h 标在物体哪一侧（避开手）
        const hx = Gt.load.x + hs * (LW / 2 + 24);
        bracket(g, hx, Gt.load.top, G0.load.top, "", hs, "ok", 1);
        if (lab > 0) T(g, hx + hs * 10, (Gt.load.top + G0.load.top) / 2 + 6, `\`h\` = ${num(P.h)} m`, { size: 19, anchor: hs > 0 ? "start" : "end", fill: "ok", weight: 600, opacity: lab });
        const sx = Gt.hand.x + Gt.side * (GW / 2 + 22);
        bracket(g, sx, G0.hand.y, Gt.hand.y, "", Gt.side, "ok", 1);
        if (lab > 0) T(g, sx + Gt.side * 10, (Gt.hand.y + G0.hand.y) / 2 + 6, `\`s\` = ${num(d.s)} m`, { size: 19, anchor: Gt.side > 0 ? "start" : "end", fill: "ok", weight: 600, opacity: lab });
      }
    }
  };
})());
