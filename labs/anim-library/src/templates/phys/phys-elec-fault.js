/* 电路故障分析：两灯串联，电流表测电流，电压表并联在 L₁ 两端 */
JY.register((() => {
  const { S, T, ease, clamp, lerp, vis, sub, num } = JY;
  // 电路骨架（屏幕坐标）
  const XL = 90, XR = 560, YT = 200, YB = 440;
  const L1 = [230, YT], L2 = [420, YT], LR = 18;               // 两灯
  const VM = [230, 112], VT = [160, 300];                        // 电压表及其两个接点的 x
  const AM = [560, 320], BAT = [250, YB], SW = [420, YB];
  const SHORT_Y = 254;                                           // 短路导线走在灯的下方
  const FAULTS = ["none", "L1open", "L1short", "L2open", "L2short"];
  const FNAME = { none: "无故障", L1open: "L₁ 断路", L1short: "L₁ 短路", L2open: "L₂ 断路", L2short: "L₂ 短路" };
  const FNAME_T = { none: "无故障", L1open: "L_{1} 断路", L1short: "L_{1} 短路", L2open: "L_{2} 断路", L2short: "L_{2} 短路" };

  /* 由参数算出正常时和故障后的读数、两灯功率 */
  function solve(U, R1, R2, f){
    let I, U1;
    if (f === "L1open"){ I = 0; U1 = U; }            // 电压表经 L₂、电流表接到电源两极，理想电压表示数等于电源电压
    else if (f === "L2open"){ I = 0; U1 = 0; }
    else if (f === "L1short"){ I = U / R2; U1 = 0; }
    else if (f === "L2short"){ I = U / R1; U1 = U; }
    else { I = U / (R1 + R2); U1 = I * R1; }
    const P1 = f === "L1short" || f === "L1open" ? 0 : I * I * R1;
    const P2 = f === "L2short" || f === "L2open" ? 0 : I * I * R2;
    return { I, U1, P1, P2 };
  }
  function build(P){
    const { U, R1, R2, fault } = P;
    return { n: solve(U, R1, R2, "none"), f: solve(U, R1, R2, fault), Pref: U * U / Math.min(R1, R2) };
  }
  // 电流方向上的路径（从电源正极出发）
  function loopPath(f){
    const p = [[BAT[0] - 8, YB], [XL, YB], [XL, YT]];
    if (f === "L1short") p.push([190, YT], [190, SHORT_Y], [270, SHORT_Y], [270, YT]);
    if (f === "L2short") p.push([380, YT], [380, SHORT_Y], [460, SHORT_Y], [460, YT]);
    p.push([XR, YT], [XR, YB], [BAT[0] + 8, YB]);
    return p;
  }
  // 折线的前 t 部分
  function part(pts, t){
    if (t >= 1) return pts; if (t <= 0) return [pts[0]];
    let L = 0; const ls = []; for (let i = 1; i < pts.length; i++){ const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); ls.push(l); L += l; }
    let need = L * t; const out = [pts[0]];
    for (let i = 1; i < pts.length; i++){ if (need >= ls[i - 1]){ out.push(pts[i]); need -= ls[i - 1]; } else { const r = need / ls[i - 1]; out.push([lerp(pts[i - 1][0], pts[i][0], r), lerp(pts[i - 1][1], pts[i][1], r)]); break; } }
    return out;
  }
  const line = (g, pts, o = {}) => JY.poly(g, pts, { close: false, stroke: o.color || "ink", width: o.width || 2.6, opacity: o.opacity, dash: o.dash });
  // 沿路径画表示电流方向的小箭头
  function flow(g, pts, phase, opacity){
    if (opacity <= 0) return;
    const gg = S(g, "g", { opacity }), avoid = [L1, L2, AM, BAT, SW];
    let acc = 0;
    for (let i = 1; i < pts.length; i++){
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1) continue;
      const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      let d = ((54 - ((acc + phase) % 54)) % 54);
      for (; d < l; d += 54){
        const c = [a[0] + u[0] * d, a[1] + u[1] * d];
        if (avoid.some(q => Math.hypot(q[0] - c[0], q[1] - c[1]) < 34)) continue;
        if (Math.hypot(c[0] - a[0], c[1] - a[1]) < 8 || Math.hypot(c[0] - b[0], c[1] - b[1]) < 8) continue;
        const v = [-u[1], u[0]], s = 7;
        JY.poly(gg, [[c[0] + u[0] * s, c[1] + u[1] * s], [c[0] - u[0] * s + v[0] * s * 0.8, c[1] - u[1] * s + v[1] * s * 0.8], [c[0] - u[0] * s - v[0] * s * 0.8, c[1] - u[1] * s - v[1] * s * 0.8]], { fill: "main", stroke: "none" });
      }
      acc += l;
    }
  }
  function glow(g, c, b, opacity){
    if (b <= 0 || opacity <= 0) return;
    const gg = S(g, "g", { opacity });
    S(gg, "circle", { cx: c[0], cy: c[1], r: LR + 4 + 10 * b, fill: "keyS" });
    for (let i = 0; i < 8; i++){ const a = i * Math.PI / 4 + Math.PI / 8, r0 = LR + 7, r1 = r0 + 6 + 14 * b;
      S(gg, "line", { x1: c[0] + Math.cos(a) * r0, y1: c[1] + Math.sin(a) * r0, x2: c[0] + Math.cos(a) * r1, y2: c[1] + Math.sin(a) * r1, stroke: "key", "stroke-width": 2.6, "stroke-linecap": "round" }); }
  }
  function lamp(g, c, lit, opacity){
    const gg = S(g, "g", { opacity });
    S(gg, "circle", { cx: c[0], cy: c[1], r: LR, fill: lit > 0 ? "keyS" : "bg", stroke: "ink", "stroke-width": 2.6 });
    const d = LR * 0.707;
    S(gg, "line", { x1: c[0] - d, y1: c[1] - d, x2: c[0] + d, y2: c[1] + d, stroke: "ink", "stroke-width": 2.2 });
    S(gg, "line", { x1: c[0] - d, y1: c[1] + d, x2: c[0] + d, y2: c[1] - d, stroke: "ink", "stroke-width": 2.2 });
  }
  function meter(g, c, letter, opacity){
    const gg = S(g, "g", { opacity });
    S(gg, "circle", { cx: c[0], cy: c[1], r: 20, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
    T(gg, c[0], c[1] + 7.5, letter, { size: 21, anchor: "middle", weight: 600, halo: false });
  }
  function battery(g, c, opacity){
    const gg = S(g, "g", { opacity });
    S(gg, "rect", { x: c[0] - 7, y: c[1] - 26, width: 14, height: 52, fill: "bg" });
    S(gg, "line", { x1: c[0] - 8, y1: c[1] - 24, x2: c[0] - 8, y2: c[1] + 24, stroke: "ink", "stroke-width": 2.6 });   // 长线：正极
    S(gg, "line", { x1: c[0] + 8, y1: c[1] - 12, x2: c[0] + 8, y2: c[1] + 12, stroke: "ink", "stroke-width": 6 });     // 短粗线：负极
  }
  function switchClosed(g, c, opacity){
    const gg = S(g, "g", { opacity });
    S(gg, "rect", { x: c[0] - 20, y: c[1] - 4, width: 40, height: 8, fill: "bg" });
    S(gg, "line", { x1: c[0] - 20, y1: c[1], x2: c[0] + 20, y2: c[1] - 5, stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
    S(gg, "circle", { cx: c[0] - 20, cy: c[1], r: 3.5, fill: "ink" });
    S(gg, "circle", { cx: c[0] + 20, cy: c[1], r: 3.5, fill: "bg", stroke: "ink", "stroke-width": 2 });
  }
  const bright = (P, Pref) => P <= 1e-12 ? 0 : clamp(Math.sqrt(P / Pref), 0.22, 1);
  const Atxt = I => I <= 1e-12 ? "无示数" : num(I) + " A";
  const Vtxt = U => U <= 1e-12 ? "无示数" : num(U) + " V";
  const lampTxt = (Pn, Pf) => Pf <= 1e-12 ? "不亮" : Pf > Pn * 1.02 ? "更亮" : "亮";

  return {
    id: "phys-elec-fault", subject: "物理", module: "欧姆定律", title: "电路故障分析",
    desc: "两灯串联、电流表测电流、电压表并在 L₁ 两端，按所选故障（某灯断路或短路）算出两灯亮灭和两表示数，并总结用电表判断故障的方法。讲串联电路故障题时用。",
    kps: ["电路故障的判断（断路、短路）", "用电流表、电压表判断故障位置", "串联电路的电流和电压规律", "欧姆定律的应用"],
    params: [
      { key: "fault", label: "故障", values: FAULTS, names: ["无故障", "L₁ 断路", "L₁ 短路", "L₂ 断路", "L₂ 短路"] },
      { key: "U", label: "电源电压", min: 1.5, max: 6, step: 0.5, unit: "V" },
      { key: "R1", label: "L₁ 的电阻", min: 2, max: 20, step: 1, unit: "Ω" },
      { key: "R2", label: "L₂ 的电阻", min: 2, max: 20, step: 1, unit: "Ω" } ],
    presets: [
      { name: "L₁ 断路", p: { fault: "L1open", U: 3, R1: 5, R2: 10 } },
      { name: "L₁ 短路", p: { fault: "L1short", U: 3, R1: 5, R2: 10 } },
      { name: "L₂ 断路", p: { fault: "L2open", U: 3, R1: 5, R2: 10 } },
      { name: "L₂ 短路", p: { fault: "L2short", U: 3, R1: 5, R2: 10 } },
      { name: "无故障（对照）", p: { fault: "none", U: 4.5, R1: 10, R2: 5 } } ],
    stepNames: ["正常电路", "发生故障", "看灯的亮灭", "看电流表", "看电压表", "判断小结"],
    caption(P, s){
      const { n, f } = build(P), F = P.fault, L1h = "L<sub>1</sub>", L2h = "L<sub>2</sub>", I = "<i>I</i>", U1 = "<i>U</i><sub>1</sub>";
      switch (s){
        case 0: return `两灯串联，电流表测电路中的电流，电压表测 ${L1h} 两端的电压。正常时两灯都亮，${I} = ${num(n.I)} A，${U1} = ${num(n.U1)} V。`;
        case 1: return { none: `这次电路<b>没有故障</b>。按同样的顺序检查一遍，和有故障的情形对照。`,
          L1open: `现在 ${L1h} 的灯丝断了，即 <b>${L1h} 断路</b>。闭合开关，会看到什么？`,
          L2open: `现在 ${L2h} 的灯丝断了，即 <b>${L2h} 断路</b>。闭合开关，会看到什么？`,
          L1short: `现在一根导线把 ${L1h} 两端直接连通，即 <b>${L1h} 短路</b>。闭合开关，会看到什么？`,
          L2short: `现在一根导线把 ${L2h} 两端直接连通，即 <b>${L2h} 短路</b>。闭合开关，会看到什么？` }[F];
        case 2: return { none: `电路是通路，两灯都亮。`,
          L1open: `串联电路只有一条路径，${L1h} 断开后整个电路没有电流，<b>两灯都不亮</b>。`,
          L2open: `串联电路只有一条路径，${L2h} 断开后整个电路没有电流，<b>两灯都不亮</b>。`,
          L1short: `电流从导线绕过 ${L1h}，<b>${L1h} 不亮</b>；总电阻变小、电流变大，<b>${L2h} 更亮</b>。`,
          L2short: `电流从导线绕过 ${L2h}，<b>${L2h} 不亮</b>；总电阻变小、电流变大，<b>${L1h} 更亮</b>。` }[F];
        case 3: return f.I <= 1e-12 ? `电流表<b>无示数</b>，说明电路中某处<b>断路</b>。只看电流表，还不知道断在哪里。`
          : F === "none" ? `电流表示数 ${I} = <i>U</i>/(<i>R</i><sub>1</sub> + <i>R</i><sub>2</sub>) = ${num(f.I)} A，与正常时相同。`
          : `电流表有示数 ${I} = <i>U</i>/<i>R</i><sub>${F === "L1short" ? 2 : 1}</sub> = ${num(f.I)} A，比正常时大：电路是通的，故障是<b>短路</b>。`;
        case 4: return { none: `电压表示数 ${U1} = ${I}<i>R</i><sub>1</sub> = ${num(f.U1)} V。两表示数正常，<b>电路无故障</b>。`,
          L1open: `电压表经 ${L2h}、电流表接到电源两极，示数接近电源电压 ${num(P.U)} V：<b>与电压表并联的 ${L1h} 断路</b>。`,
          L2open: `${L2h} 断开，电压表接不到电源负极，<b>无示数</b>。断点在电压表并联部分以外：<b>${L2h} 断路</b>。`,
          L1short: `电压表被导线短接，<b>无示数</b>。电流表有示数、电压表无示数：<b>${L1h} 短路</b>。`,
          L2short: `电源电压全加在 ${L1h} 两端，电压表示数 = ${num(f.U1)} V，等于电源电压：<b>${L2h} 短路</b>。` }[F];
        default: return `先看电流表：<b>无示数是断路，有示数是短路</b>。再看电压表：断路时它有示数，断在它并联的部分；短路时它无示数，短在它并联的部分。`;
      }
    },
    draw(g, P, s, k){
      const { n, f, Pref } = build(P), F = P.fault;
      T(g, 24, 38, "电路故障分析", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const comp = sub(a0, 0.35, 0.8);
      // 灯的亮度：第 1 步熄掉，第 2 步按故障后的功率亮起
      const fadeN = 1 - a1, inF = a2;
      glow(g, L1, bright(n.P1, Pref), comp * fadeN);
      glow(g, L2, bright(n.P2, Pref), comp * fadeN);
      glow(g, L1, bright(f.P1, Pref), inF);
      glow(g, L2, bright(f.P2, Pref), inF);
      // 导线
      const loop = [[BAT[0], YB], [XL, YB], [XL, YT], [XR, YT], [XR, YB], [BAT[0], YB]];
      line(g, part(loop, ease(sub(a0, 0, 0.6))));
      const vb = ease(sub(a0, 0.5, 0.9));
      if (vb > 0){ line(g, part([[VT[0], YT], [VT[0], VM[1]], [VT[1], VM[1]], [VT[1], YT]], vb));
        [VT[0], VT[1]].forEach(x => S(g, "circle", { cx: x, cy: YT, r: 4, fill: "ink", opacity: vb })); }
      // 短路导线
      if (a1 > 0 && (F === "L1short" || F === "L2short")){
        const x0 = F === "L1short" ? 190 : 380, x1 = x0 + 80;
        line(g, part([[x0, YT], [x0, SHORT_Y], [x1, SHORT_Y], [x1, YT]], ease(sub(a1, 0, 0.6))), { color: "key", width: 3.2 });
        [x0, x1].forEach(x => S(g, "circle", { cx: x, cy: YT, r: 4.5, fill: "key", opacity: sub(a1, 0, 0.3) }));
      }
      // 元件
      const litN1 = n.P1 > 0 && fadeN > 0.5 && s < 2, litN2 = n.P2 > 0 && fadeN > 0.5 && s < 2;
      lamp(g, L1, s >= 2 ? (inF > 0.5 ? f.P1 : 0) : litN1 ? 1 : 0, comp);
      lamp(g, L2, s >= 2 ? (inF > 0.5 ? f.P2 : 0) : litN2 ? 1 : 0, comp);
      meter(g, VM, "V", comp); meter(g, AM, "A", comp);
      battery(g, BAT, comp); switchClosed(g, SW, comp);
      // 断路：灯丝断开的裂纹
      if (a1 > 0 && (F === "L1open" || F === "L2open")){
        const c = F === "L1open" ? L1 : L2, t = ease(sub(a1, 0, 0.6));
        S(g, "circle", { cx: c[0], cy: c[1], r: 7 * t, fill: "bg" });
        JY.poly(g, part([[c[0] - 4, c[1] - 30], [c[0] + 7, c[1] - 12], [c[0] - 6, c[1] + 2], [c[0] + 6, c[1] + 14], [c[0] - 3, c[1] + 30]], t), { close: false, stroke: "key", width: 3.4 });
      }
      // 元件名称
      const tagL1 = a1 > 0 && (F === "L1open" || F === "L1short"), tagL2 = a1 > 0 && (F === "L2open" || F === "L2short");
      T(g, L1[0], 288, tagL1 ? FNAME_T[F] : "L_{1}", { size: 20, anchor: "middle", fill: tagL1 ? "key" : "ink", weight: tagL1 ? 600 : 400, opacity: comp });
      T(g, L2[0], 288, tagL2 ? FNAME_T[F] : "L_{2}", { size: 20, anchor: "middle", fill: tagL2 ? "key" : "ink", weight: tagL2 ? 600 : 400, opacity: comp });
      T(g, BAT[0], 492, "`U` = " + num(P.U) + " V", { size: 19, anchor: "middle", opacity: comp });
      T(g, SW[0], 478, "S", { size: 19, anchor: "middle", opacity: comp });
      // 电流方向
      const ph = 40 * k;
      if (n.I > 0) flow(g, loopPath("none"), ph, comp * fadeN);
      if (f.I > 0) flow(g, loopPath(F), ph, inF);
      // 表的示数：正常值 → 发生故障后先写“?” → 依次揭晓
      const showA = s === 0 ? "n" : s < 3 ? "?" : "f", showV = s === 0 ? "n" : s < 4 ? "?" : "f";
      const rd = (mode, nv, fv, unit, sym) => mode === "n" ? sym + " = " + num(nv) + " " + unit : mode === "?" ? sym + " = ?" : (fv <= 1e-12 ? sym + " = 0" : sym + " = " + num(fv) + " " + unit);
      T(g, AM[0] - 32, AM[1] + 7, rd(showA, n.I, f.I, "A", "`I`"), { size: 20, anchor: "end", fill: s === 3 ? "key" : "ink", weight: s === 3 ? 600 : 400, opacity: s === 0 ? sub(a0, 0.7, 1) : 1 });
      T(g, VM[0], VM[1] - 34, rd(showV, n.U1, f.U1, "V", "`U`_{1}"), { size: 20, anchor: "middle", fill: s === 4 ? "key" : "ink", weight: s === 4 ? 600 : 400, opacity: s === 0 ? sub(a0, 0.7, 1) : 1 });

      // 右侧：现象对照表
      const cx0 = 608, cy0 = 72, cw = 328;
      const cg = S(g, "g", { opacity: sub(a0, 0.6, 1) });
      S(cg, "rect", { x: cx0, y: cy0, width: cw, height: 196, rx: 10, fill: "soft" });
      const C1 = cx0 + 16, C2 = cx0 + 112, C3 = cx0 + 212;
      T(cg, C1, cy0 + 32, "现象", { size: 19, weight: 600, halo: false });
      T(cg, C2, cy0 + 32, "正常时", { size: 19, weight: 600, fill: "aux", halo: false });
      T(cg, C3, cy0 + 32, F === "none" ? "现在" : "故障后", { size: 19, weight: 600, fill: "key", halo: false, opacity: a1 });
      S(cg, "line", { x1: cx0 + 10, y1: cy0 + 46, x2: cx0 + cw - 10, y2: cy0 + 46, stroke: "grid", "stroke-width": 2 });
      const rows = [["L_{1}", "亮", lampTxt(n.P1, f.P1), a2, 2], ["L_{2}", "亮", lampTxt(n.P2, f.P2), a2, 2], ["电流表", Atxt(n.I), Atxt(f.I), a3, 3], ["电压表", Vtxt(n.U1), Vtxt(f.U1), a4, 4]];
      rows.forEach((r, i) => { const y = cy0 + 80 + i * 36;
        T(cg, C1, y, r[0], { size: 19, halo: false });
        T(cg, C2, y, r[1], { size: 19, fill: "aux", halo: false });
        if (r[3] > 0) T(cg, C3, y, r[2], { size: 19, fill: s === r[4] ? "key" : "ink", weight: s === r[4] ? 600 : 400, halo: false, opacity: r[3] }); });

      // 右下：判断方法小结表
      if (a5 > 0){
        const ty0 = 292, tg = S(g, "g", { opacity: a5 }), D1 = cx0 + 12, D2 = cx0 + 92, D3 = cx0 + 166, D4 = cx0 + 236;
        S(tg, "rect", { x: cx0, y: ty0, width: cw, height: 186, rx: 10, fill: "soft" });
        const rowsT = [["L1open", "L_{1} 断路", "都不亮", "无", "有（≈`U`）"], ["L1short", "L_{1} 短路", "L_{2} 亮", "有", "无"],
          ["L2open", "L_{2} 断路", "都不亮", "无", "无"], ["L2short", "L_{2} 短路", "L_{1} 亮", "有", "有（=`U`）"]];
        [["故障", D1], ["灯", D2], ["电流表", D3], ["电压表", D4]].forEach(([t, x]) => T(tg, x, ty0 + 30, t, { size: 18, weight: 600, halo: false }));
        S(tg, "line", { x1: cx0 + 10, y1: ty0 + 42, x2: cx0 + cw - 10, y2: ty0 + 42, stroke: "grid", "stroke-width": 2 });
        rowsT.forEach((r, i) => { const y = ty0 + 74 + i * 34, on = r[0] === F;
          if (on) S(tg, "rect", { x: cx0 + 6, y: y - 24, width: cw - 12, height: 33, rx: 6, fill: "keyS" });
          [r[1], r[2], r[3], r[4]].forEach((t, j) => T(tg, [D1, D2, D3, D4][j], y, t, { size: 18, fill: on ? "key" : "ink", weight: on ? 600 : 400, halo: false })); });
      }

      // 下方：每一步得出的结论（后一句出现时前一句淡出）
      const bottom = [
        [1, F === "none" ? "设电路无故障" : "设 " + FNAME_T[F] + (F.endsWith("open") ? "（灯丝断了）" : "（被导线短接）"), "key"],
        [2, F === "none" ? "两灯都亮" : f.P1 + f.P2 <= 0 ? "两灯都不亮" : f.P1 > 0 ? "L_{1} 更亮、L_{2} 不亮" : "L_{1} 不亮、L_{2} 更亮", "key"],
        [3, f.I <= 1e-12 ? "电流表无示数 → 电路断路" : F === "none" ? "电流表有示数 → 电路是通路" : "电流表有示数且变大 → 电路短路", "key"],
        [4, { none: "两表示数正常 → 电路无故障", L1open: "电压表有示数 → 与它并联的 L_{1} 断路", L2open: "电压表也无示数 → 断在电压表外：L_{2} 断路",
          L1short: "电压表无示数 → 与它并联的 L_{1} 短路", L2short: "电压表示数等于电源电压 → L_{2} 短路" }[F], "key"],
        [5, F === "none" ? "结论：电路无故障" : "结论：" + FNAME_T[F], "ok"] ];
      bottom.forEach(([i, txt, c], j) => { const a = vis(s, k, i), nx = j + 1 < bottom.length ? vis(s, k, bottom[j + 1][0]) : 0;
        if (a > 0 && nx < 1) T(g, 480, 556, txt, { size: 26, anchor: "middle", fill: c, weight: 600, opacity: sub(a, 0.3, 1) * (1 - nx) }); });
    }
  };
})());
