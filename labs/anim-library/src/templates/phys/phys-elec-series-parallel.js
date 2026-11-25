/* 串联与并联：电流路径、开关的作用、取下一个灯、识别方法。用流动的小点表示电流 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, geo, pulse } = JY;
  const XL = 80, XR = 540, YT = 110, YM = 265, YB = 420, XB = 310;
  const SW_MAIN = [150, YT];                         // 干路开关（电源旁，上边导线）左接线柱
  const LAMPS = { series: { L1: [220, YB], L2: [420, YB] }, parallel: { L1: [XB, YM], L2: [XB, YB] } };
  const SW_BR = { series: [290, YB], parallel: [150, YM] };   // “支路”开关左接线柱（串联时在两灯之间）
  const SWL = 60, LR = 20;

  function plen(pts){ let s = 0; for (let i = 1; i < pts.length; i++) s += geo.dist(pts[i - 1], pts[i]); return s; }
  function along(pts, d){ for (let i = 1; i < pts.length; i++){ const L = geo.dist(pts[i - 1], pts[i]); if (d <= L) return geo.lerp(pts[i - 1], pts[i], d / L); d -= L; } return pts[pts.length - 1]; }
  const tangent = (pts, d) => geo.unit(geo.sub(along(pts, Math.min(d + 1, plen(pts))), along(pts, Math.max(d - 1, 0))));

  /* 第 s 步、进度 k 时：开关闭合程度、取下灯的进度 */
  function stateAt(s, k){
    const closed = s === 0 ? 0 : s === 1 ? ease(sub(k, 0, 0.3)) : s === 2 ? 1 - ease(sub(k, 0, 0.3)) : s === 3 ? ease(sub(k, 0, 0.25)) : 1;
    const rem = s < 3 ? 0 : s === 3 ? ease(sub(k, 0.3, 0.75)) : 1;
    return { closed, on: closed > 0.97, rem, gone: rem > 0.5, powered: s >= 1 };
  }
  /* 各段电流（相对大小）：串联一段；并联四段（干路左、支路 1、支路 2、干路右） */
  function currents(P, st){
    const series = P.mode === "series", main = P.sw === "main";
    if (!st.powered) return { I1: 0, I2: 0 };                      // 第 1 步只看电路图，还不通电
    const rm1 = st.gone && P.take === "L1", rm2 = st.gone && P.take === "L2";
    if (series){ const I = st.on && !rm1 && !rm2 ? 1 : 0; return { I1: I, I2: I }; }
    const mainOK = main ? st.on : true;
    const I1 = mainOK && (main ? true : st.on) && !rm1 ? 1 : 0, I2 = mainOK && !rm2 ? 1 : 0;
    return { I1, I2 };
  }
  function segs(P, I){
    if (P.mode === "series") return [{ pts: [[XB - 7, YT], [XL, YT], [XL, YB], [XR, YB], [XR, YT], [XB + 7, YT]], I: I.I1, arr: [0.1, 0.389, 0.8] }];
    return [
      { pts: [[XB - 7, YT], [XL, YT], [XL, YM]], I: I.I1 + I.I2, arr: [0.75] },
      { pts: [[XL, YM], [XR, YM]], I: I.I1, arr: [0.78] },
      { pts: [[XL, YM], [XL, YB], [XR, YB], [XR, YM]], I: I.I2, arr: [0.3] },
      { pts: [[XR, YM], [XR, YT], [XB + 7, YT]], I: I.I1 + I.I2, arr: [0.55] } ];
  }

  function lamp(g, c, lit, o = {}){
    const gg = S(g, "g", { opacity: o.opacity, transform: o.dy ? `translate(0 ${o.dy})` : null });
    if (lit > 0) for (let i = 0; i < 8; i++){ const a = i * Math.PI / 4 + Math.PI / 8, cs = Math.cos(a), sn = Math.sin(a); if (sn > 0.8) continue;
      S(gg, "line", { x1: c[0] + cs * (LR + 5), y1: c[1] + sn * (LR + 5), x2: c[0] + cs * (LR + 14), y2: c[1] + sn * (LR + 14), stroke: "key", "stroke-width": 2.4, "stroke-linecap": "round", opacity: lit }); }
    S(gg, "circle", { cx: c[0], cy: c[1], r: LR, fill: lit > 0.5 ? "keyS" : "bg", stroke: "ink", "stroke-width": 2.4 });
    const q = LR * 0.7;
    S(gg, "line", { x1: c[0] - q, y1: c[1] - q, x2: c[0] + q, y2: c[1] + q, stroke: "ink", "stroke-width": 2 });
    S(gg, "line", { x1: c[0] - q, y1: c[1] + q, x2: c[0] + q, y2: c[1] - q, stroke: "ink", "stroke-width": 2 });
  }
  function swDraw(g, p, horizontalClosed){
    const a = geo.rad(lerp(-32, 0, horizontalClosed));
    S(g, "line", { x1: p[0], y1: p[1], x2: p[0] + SWL * Math.cos(a), y2: p[1] + SWL * Math.sin(a), stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
    [p, [p[0] + SWL, p[1]]].forEach(q => S(g, "circle", { cx: q[0], cy: q[1], r: 3.8, fill: "bg", stroke: "ink", "stroke-width": 2 }));
  }

  function panel(P){
    const ser = P.mode === "series", t = P.take, o = t === "L1" ? "L2" : "L1", Lt = x => "`L`_{" + x.slice(1) + "}";
    const sw = P.sw === "main";
    return {
      s0: ser ? ["两灯逐个顺次连接：", "串联"] : ["两灯并列接在 `A`、`B` 之间：", "并联"],
      s1: ser ? ["电流只有一条路径。"] : ["电流在 `A` 点分开、`B` 点汇合：", "有干路和支路。"],
      s2: ser ? ["断开开关：两灯都熄灭。", "开关控制所有用电器。"]
        : sw ? ["断开干路开关：两灯都熄灭。", "干路开关控制整个电路。"] : ["断开支路开关：只有 " + Lt("L1") + " 熄灭。", "支路开关只控制本支路。"],
      s3: ser ? ["取下 " + Lt(t) + "：" + Lt(o) + " 也熄灭。", "各用电器相互影响。"] : ["取下 " + Lt(t) + "：" + Lt(o) + " 仍然发光。", "各支路互不影响。"]
    };
  }

  return {
    id: "phys-elec-series-parallel", subject: "物理", module: "电流和电路", title: "串联与并联",
    desc: "两个灯泡串联或并联，用流动的小点演示电流路径，演示开关在干路/支路上的作用、取下一个灯后另一个灯的情况，最后给出识别方法。讲串并联电路的特点和识别时用。",
    kps: ["串联电路", "并联电路", "干路和支路", "开关的控制作用", "串并联电路的识别"],
    params: [
      { key: "mode", label: "连接方式", values: ["series", "parallel"], names: ["串联", "并联"] },
      { key: "sw", label: "开关位置", values: ["main", "branch"], names: ["干路（电源旁）", "支路（紧挨 L1；串联时在两灯之间）"] },
      { key: "take", label: "取下的灯", values: ["L1", "L2"], names: ["L1", "L2"] } ],
    presets: [
      { name: "串联", p: { mode: "series", sw: "main", take: "L1" } },
      { name: "并联，开关在干路", p: { mode: "parallel", sw: "main", take: "L1" } },
      { name: "并联，开关在支路", p: { mode: "parallel", sw: "branch", take: "L2" } },
      { name: "串联，开关换到两灯之间", p: { mode: "series", sw: "branch", take: "L2" } },
      { name: "并联，开关在支路，取下 L1", p: { mode: "parallel", sw: "branch", take: "L1" } } ],
    stepNames: ["连接方式", "电流的路径", "开关的作用", "取下一个灯", "识别方法"],
    dur: [1300, 2400, 1800, 2400, 1300],
    caption(P, s){
      const ser = P.mode === "series", t = P.take, o = t === "L1" ? "L2" : "L1", L = x => `<i>L</i><sub>${x.slice(1)}</sub>`;
      switch (s){
        case 0: return ser ? `两个灯泡<b>逐个顺次</b>连接在电路中，这种连接方式叫<b>串联</b>。` : `两个灯泡<b>并列</b>连接在 <i>A</i>、<i>B</i> 两点之间，这种连接方式叫<b>并联</b>。`;
        case 1: return ser ? `闭合开关。电流从正极出发，依次通过 ${L("L1")}、${L("L2")} 回到负极，<b>只有一条路径</b>。`
          : `闭合开关。电流在 <i>A</i> 点分成两支，分别通过 ${L("L1")}、${L("L2")}，在 <i>B</i> 点汇合。公共部分叫<b>干路</b>，两支叫<b>支路</b>。`;
        case 2: return ser ? `断开开关，两灯都熄灭。串联电路中开关控制<b>所有</b>用电器，开关换个位置也一样。`
          : P.sw === "main" ? `断开干路上的开关，两灯都熄灭：<b>干路开关控制整个电路</b>。`
          : `断开 ${L("L1")} 支路上的开关，只有 ${L("L1")} 熄灭，${L("L2")} 照常发光：<b>支路开关只控制本支路</b>。`;
        case 3: return ser ? `闭合开关，再取下 ${L(t)}，${L(o)} 也熄灭了：串联电路中各用电器<b>相互影响</b>。`
          : `闭合开关，再取下 ${L(t)}，${L(o)} 仍然发光：并联电路中各支路<b>互不影响</b>。`;
        default: return ser ? `识别：电流只有一条路径，或取下一个用电器其他都不工作，就是<b>串联</b>。`
          : `识别：电流有分支（在一点分开、另一点汇合），或取下一个用电器其他照常工作，就是<b>并联</b>。`;
      }
    },
    draw(g, P, s, k){
      const ser = P.mode === "series", st = stateAt(s, k), I = currents(P, st), lp = LAMPS[P.mode], pn = panel(P);
      T(g, 24, 38, ser ? "串联电路" : "并联电路", { size: 27, fill: "main", weight: 600, halo: false });
      const a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const swP = P.sw === "main" ? SW_MAIN : SW_BR[P.mode];
      // ---- 导线 ----
      const W = pts => JY.poly(g, pts, { close: false, stroke: "ink", width: 2.6 });
      // 断开：开关处、灯泡处
      const cutsTop = [[XB - 7, XB + 7]], cutsLamp = c => [c[0] - LR, c[0] + LR];
      const hseg = (y, x0, x1, cuts) => { let x = x0; cuts.sort((a, b) => a[0] - b[0]).forEach(([c0, c1]) => { if (c0 > x) W([[x, y], [c0, y]]); x = Math.max(x, c1); }); if (x < x1) W([[x, y], [x1, y]]); };
      const swCut = p => [p[0], p[0] + SWL];
      hseg(YT, XL, XR, [...cutsTop, ...(P.sw === "main" ? [swCut(SW_MAIN)] : [])]);
      if (ser){
        W([[XL, YT], [XL, YB]]); W([[XR, YT], [XR, YB]]);
        hseg(YB, XL, XR, [cutsLamp(lp.L1), cutsLamp(lp.L2), ...(P.sw === "branch" ? [swCut(SW_BR.series)] : [])]);
      } else {
        W([[XL, YT], [XL, YB]]); W([[XR, YT], [XR, YB]]);
        hseg(YM, XL, XR, [cutsLamp(lp.L1), ...(P.sw === "branch" ? [swCut(SW_BR.parallel)] : [])]);
        hseg(YB, XL, XR, [cutsLamp(lp.L2)]);
        [[XL, YM], [XR, YM]].forEach(p => S(g, "circle", { cx: p[0], cy: p[1], r: 5, fill: "ink" }));
        T(g, XL - 14, YM + 7, "`A`", { size: 21, anchor: "end" });
        T(g, XR + 14, YM + 7, "`B`", { size: 21 });
      }
      // 电源
      S(g, "line", { x1: XB - 7, y1: YT - 20, x2: XB - 7, y2: YT + 20, stroke: "ink", "stroke-width": 2.4 });
      S(g, "line", { x1: XB + 7, y1: YT - 10, x2: XB + 7, y2: YT + 10, stroke: "ink", "stroke-width": 5.5 });
      T(g, XB - 22, YT - 14, "+", { size: 22, anchor: "middle", fill: "key", weight: 600 });
      T(g, XB + 22, YT - 14, "−", { size: 22, anchor: "middle", fill: "main", weight: 600 });
      // 开关
      swDraw(g, swP, st.closed);
      T(g, swP[0] + SWL / 2, swP[1] + 28, "`S`", { size: 20, anchor: "middle" });
      if (s === 2 || (s === 3 && k < 0.3)) pulse(g, [swP[0] + SWL / 2, swP[1]], s === 2 ? k : k / 0.3, "key", 10);
      // ---- 电流（小点）----
      const flowOp = s === 1 ? sub(k, 0, 0.15) : s >= 2 ? 1 : 0, tf = s + k;
      if (flowOp > 0) segs(P, I).forEach(sg => {
        if (sg.I <= 0) return;
        const len = plen(sg.pts), sp = 34 / sg.I, off = (tf * 60) % sp, arrD = sg.arr.map(f => f * len);
        for (let d = off; d < len; d += sp){ const p = along(sg.pts, d);
          if (Object.values(lp).some(c => geo.dist(p, c) < LR + 5)) continue;
          if (Math.abs(p[1] - YT) < 3 && Math.abs(p[0] - XB) < 14) continue;
          if (arrD.some(a => Math.abs(a - d) < 16)) continue;
          S(g, "circle", { cx: p[0], cy: p[1], r: 4.4, fill: "main", opacity: flowOp }); }
        arrD.forEach(d => { const p = along(sg.pts, d), u = tangent(sg.pts, d);
          arrow(g, p[0] - u[0] * 12, p[1] - u[1] * 12, p[0] + u[0] * 12, p[1] + u[1] * 12, "main", 2.8, { head: 11, opacity: flowOp }); });
      });
      // ---- 灯 ----
      ["L1", "L2"].forEach(nm => {
        const c = lp[nm], on = nm === "L1" ? I.I1 : I.I2, taken = P.take === nm ? st.rem : 0;
        if (taken > 0){ [[c[0] - LR, c[1]], [c[0] + LR, c[1]]].forEach(q => S(g, "circle", { cx: q[0], cy: q[1], r: 3.8, fill: "bg", stroke: "ink", "stroke-width": 2 })); }
        if (taken < 1) lamp(g, c, on ? (s === 1 ? sub(k, 0, 0.15) : 1) : 0, { dy: -40 * taken, opacity: 1 - taken });
        T(g, c[0], c[1] + 46, "`L`_{" + nm.slice(1) + "}", { size: 20, anchor: "middle" });
        if (s >= 2){ const txt = st.gone && P.take === nm ? "已取下" : on ? "亮" : "灭";
          T(g, c[0], c[1] - 44, txt, { size: 19, anchor: "middle", weight: 600, fill: txt === "亮" ? "key" : "aux", opacity: s === 2 ? sub(k, 0.3, 0.5) : 1 }); }
      });
      // 干路 / 支路 名称
      if (!ser && a1 > 0){ const op = sub(a1, 0.5, 1);
        T(g, XL + 12, 196, "干路", { size: 19, fill: "main", weight: 600, opacity: op });
        T(g, XR - 12, 196, "干路", { size: 19, anchor: "end", fill: "main", weight: 600, opacity: op });
        T(g, 470, YM - 14, "支路 1", { size: 18, anchor: "middle", fill: "aux", opacity: op });
        T(g, 470, YB - 14, "支路 2", { size: 18, anchor: "middle", fill: "aux", opacity: op }); }
      // ---- 右栏 ----
      const R = 624, lines = (arr, y0, fill, op, bigLast) => arr.forEach((t, i) => T(g, R, y0 + i * 32, t, { size: bigLast && i === arr.length - 1 ? 26 : 20, fill: bigLast && i === arr.length - 1 ? "key" : fill, weight: 600, opacity: op }));
      lines(pn.s0, 100, "ink", 1, true);
      if (a1 > 0) lines(pn.s1, 196, "main", sub(a1, 0.5, 1));
      if (a2 > 0) lines(pn.s2, 276, "ink", sub(a2, 0.4, 1));
      if (a3 > 0) lines(pn.s3, 356, "ink", sub(a3, 0.7, 1));
      // ---- 结论 ----
      if (a4 > 0){
        const gg = S(g, "g", { opacity: a4 });
        S(gg, "rect", { x: 40, y: 486, width: 880, height: 92, rx: 10, fill: "soft" });
        S(gg, "rect", { x: 40, y: 486, width: 6, height: 92, fill: "ok" });
        const L = ser ? ["串联：电流只有一条路径；开关控制所有用电器；各用电器相互影响。", "识别：从正极到负极只有一条路径，或“一个不工作，全都不工作”→ 串联。"]
          : ["并联：电流有干路和支路；干路开关控制全部，支路开关只控制本支路。", "识别：电流有分支（分开又汇合），或各用电器能独立工作 → 并联。"];
        T(gg, 62, 522, L[0], { size: 20, halo: false });
        T(gg, 62, 556, L[1], { size: 20, fill: "ok", weight: 600, halo: false });
      }
    }
  };
})());
