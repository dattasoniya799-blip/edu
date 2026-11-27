/* 串、并联电路的电流和电压规律：各处电流、电压按 U、R₁、R₂ 真实计算，电表旁显示示数 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, num, geo, pulse } = JY;
  const XL = 175, XR = 465, YT = 180, YB = 470, YM = 320;

  const sig = v => Number(v.toPrecision(3));
  const f3 = v => num(sig(v), 5);
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  function build(P){
    const { U, R1, R2 } = P, ser = P.mode === "series";
    let I, I1, I2, U1, U2;
    if (ser){ I = I1 = I2 = U / (R1 + R2); U1 = I * R1; U2 = I * R2; }
    else { U1 = U2 = U; I1 = U / R1; I2 = U / R2; I = I1 + I2; }
    const gd = gcd(R1, R2), ra = [R1 / gd, R2 / gd];
    return { ser, I, I1, I2, U1, U2, ra };
  }
  const eqs = (a, b, c) => Math.abs(sig(a) - (sig(b) + sig(c))) < 1e-9 ? "=" : "≈";

  /* ---------- 电路图符号 ---------- */
  function sym(g, t, c, o = {}){
    const col = o.color || "ink", sc = o.scale == null ? 1 : o.scale; if (sc <= 0) return;
    const gg = S(g, "g", { opacity: o.opacity, transform: `translate(${c[0]} ${c[1]}) rotate(${o.rot || 0}) scale(${sc})` });
    if (o.hl > 0) S(gg, "rect", { x: -30, y: -22, width: 60, height: 44, rx: 9, fill: "keyS", opacity: o.hl });
    if (t === "bat"){
      S(gg, "rect", { x: -4, y: -3, width: 8, height: 6, fill: "bg" });
      S(gg, "line", { x1: 5, y1: -17, x2: 5, y2: 17, stroke: col, "stroke-width": 2.6 });
      S(gg, "line", { x1: -5, y1: -9, x2: -5, y2: 9, stroke: col, "stroke-width": 6 });
    } else if (t === "res"){
      S(gg, "rect", { x: -23, y: -8, width: 46, height: 16, fill: "bg", stroke: col, "stroke-width": 2.6 });
    } else if (t === "sw"){
      S(gg, "circle", { cx: -18, cy: 0, r: 3.4, fill: col }); S(gg, "circle", { cx: 18, cy: 0, r: 3.4, fill: col });
      S(gg, "line", { x1: -18, y1: 0, x2: 17, y2: -4, stroke: col, "stroke-width": 2.6, "stroke-linecap": "round" });
    } else {
      S(gg, "circle", { cx: 0, cy: 0, r: 17, fill: "bg", stroke: col, "stroke-width": 2.6 });
      T(gg, 0, 7, t, { size: 21, anchor: "middle", fill: col, halo: false, weight: 600 });
    }
  }
  const pl = (g, pts, o = {}) => S(g, "polyline", { points: pts.map(p => p.join(",")).join(" "), fill: "none", stroke: o.color || "ink", "stroke-width": 2.6, "stroke-linejoin": "round", opacity: o.opacity });
  function part(pts, t){
    const L = []; let tot = 0; for (let i = 1; i < pts.length; i++){ const l = geo.dist(pts[i - 1], pts[i]); L.push(l); tot += l; }
    let left = tot * clamp(t, 0, 1); const out = [pts[0]];
    for (let i = 1; i < pts.length && left > 0; i++){ if (left >= L[i - 1]){ out.push(pts[i]); left -= L[i - 1]; } else { out.push(geo.lerp(pts[i - 1], pts[i], left / L[i - 1])); left = 0; } }
    return out;
  }
  function head(g, p, u, color = "key", s = 8){
    const v = [-u[1], u[0]], tip = geo.add(p, geo.mul(u, s)), b = geo.sub(p, geo.mul(u, s * 0.6));
    S(g, "polygon", { points: [tip, geo.add(b, geo.mul(v, s * 0.75)), geo.add(b, geo.mul(v, -s * 0.75))].map(q => q.join(",")).join(" "), fill: color });
  }

  /* 两种电路的布局 */
  const LAY = {
    series: {
      wires: [[[XL, YT], [XR, YT], [XR, YB], [XL, YB], [XL, YT]]],
      R1: [390, YT], R2: [250, YT], Sw: [410, YB], B: [300, YB],
      amps: [{ at: [XR, 325], k: "I1", lab: [440, 331, "end"] }, { at: [XL, 260], k: "I2", lab: [200, 266, "start"] }, { at: [XL, 395], k: "I", lab: [200, 401, "start"] }],
      volts: [{ w: [[345, YT], [345, 110], [435, 110], [435, YT]], at: [390, 110], k: "U1", lab: [390, 82, "middle"] },
        { w: [[205, YT], [205, 110], [295, 110], [295, YT]], at: [250, 110], k: "U2", lab: [250, 82, "middle"] },
        { w: [[250, YB], [250, 535], [350, 535], [350, YB]], at: [300, 535], k: "U", lab: [238, 541, "end"] }],
      rlab: [[390, 214], [250, 214]], nodes: [],
      arrows: [[[372, YB], [1, 0]], [[XR, 250], [0, -1]], [[320, YT], [-1, 0]], [[XL, 327], [0, 1]], [[215, YB], [1, 0]]] },
    parallel: {
      wires: [[[XL, YT], [XR, YT], [XR, YB], [XL, YB], [XL, YT]], [[XL, YM], [XR, YM]]],
      R1: [390, YT], R2: [390, YM], Sw: [XR, 395], swRot: 90, B: [300, YB],
      amps: [{ at: [250, YT], k: "I1", lab: [250, 216, "middle"] }, { at: [250, YM], k: "I2", lab: [250, 356, "middle"] }, { at: [XL, 395], k: "I", lab: [200, 401, "start"] }],
      volts: [{ w: [[345, YT], [345, 110], [435, 110], [435, YT]], at: [390, 110], k: "U1", lab: [390, 82, "middle"] },
        { w: [[345, YM], [345, 390], [435, 390], [435, YM]], at: [390, 390], k: "U2", lab: [390, 434, "middle"] },
        { w: [[250, YB], [250, 535], [350, 535], [350, YB]], at: [300, 535], k: "U", lab: [238, 541, "end"] }],
      rlab: [[390, 214], [390, 302]], nodes: [[XR, YM], [XL, YM]],
      arrows: [[[400, YB], [1, 0]], [[XR, 440], [0, -1]], [[XR, 250], [0, -1]], [[305, YT], [-1, 0]], [[305, YM], [-1, 0]], [[XL, 250], [0, 1]], [[XL, 440], [0, 1]], [[215, YB], [1, 0]]] }
  };
  const NM = { I: "`I`", I1: "`I`_{1}", I2: "`I`_{2}", U: "`U`", U1: "`U`_{1}", U2: "`U`_{2}" };

  return {
    id: "phys-elec-series-parallel-law", subject: "物理", module: "电流和电路", title: "串、并联电路的电流和电压规律",
    desc: "两个电阻串联或并联，按电源电压和电阻算出各处电流、各部分电压，画在电流表、电压表旁，依次得出电流规律、电压规律和串联分压、并联分流。讲串并联电流电压关系或做相关计算时用。",
    kps: ["串联电路的电流规律", "并联电路的电流规律", "串联电路的电压规律", "并联电路的电压规律", "串联分压、并联分流"],
    params: [
      { key: "mode", label: "连接方式", values: ["series", "parallel"], names: ["串联", "并联"] },
      { key: "U", label: "电源电压 U", min: 1, max: 12, step: 0.5, unit: "V" },
      { key: "R1", label: "电阻 R₁", min: 2, max: 40, step: 1, unit: "Ω" },
      { key: "R2", label: "电阻 R₂", min: 2, max: 40, step: 1, unit: "Ω" } ],
    presets: [
      { name: "串联：6 V，10 Ω 和 20 Ω", p: { mode: "series", U: 6, R1: 10, R2: 20 } },
      { name: "并联：6 V，10 Ω 和 20 Ω", p: { mode: "parallel", U: 6, R1: 10, R2: 20 } },
      { name: "串联：两个电阻相等", p: { mode: "series", U: 3, R1: 5, R2: 5 } },
      { name: "并联：除不尽的情况", p: { mode: "parallel", U: 4.5, R1: 6, R2: 9 } },
      { name: "串联：12 V，R₁ 远大于 R₂", p: { mode: "series", U: 12, R1: 40, R2: 8 } } ],
    stepNames: ["电路", "各处的电流", "电流规律", "各部分电压", "电压规律", "分压与分流"],
    dur: [1500, 2000, 1500, 2000, 1500, 1600],
    caption(P, s){
      const d = build(P), w = d.ser ? "串联" : "并联", r1 = `<i>R</i><sub>1</sub>`, r2 = `<i>R</i><sub>2</sub>`, A = " A", V = " V";
      const I = `<i>I</i>`, I1 = `<i>I</i><sub>1</sub>`, I2 = `<i>I</i><sub>2</sub>`, U = `<i>U</i>`, U1 = `<i>U</i><sub>1</sub>`, U2 = `<i>U</i><sub>2</sub>`;
      switch (s){
        case 0: return `${r1} = ${P.R1} Ω 和 ${r2} = ${P.R2} Ω <b>${w}</b>，接在电压 ${num(P.U)} V 的电源上，闭合开关 <i>S</i>。`;
        case 1: return d.ser ? `在电路的不同位置串联电流表，三个电流表的示数都是 ${f3(d.I)} A。`
          : `干路电流表示数 ${f3(d.I)} A，两条支路的电流表示数分别是 ${f3(d.I1)} A 和 ${f3(d.I2)} A。`;
        case 2: return d.ser ? `<b>串联电路中电流处处相等</b>：${I} = ${I1} = ${I2} = ${f3(d.I)} A。`
          : `<b>并联电路中，干路电流等于各支路电流之和</b>：${I} = ${I1} + ${I2}，${f3(d.I)}${A} ${eqs(d.I, d.I1, d.I2)} ${f3(d.I1)}${A} + ${f3(d.I2)}${A}。`;
        case 3: return `用电压表分别测 ${r1}、${r2} 和电源两端的电压：${U1} = ${f3(d.U1)} V，${U2} = ${f3(d.U2)} V，${U} = ${num(P.U)} V。`;
        case 4: return d.ser ? `<b>串联电路两端的总电压等于各部分电路两端电压之和</b>：${U} = ${U1} + ${U2}。`
          : `<b>并联电路中，各支路两端的电压相等</b>，都等于电源电压：${U} = ${U1} = ${U2} = ${num(P.U)} V。`;
        default: return d.ser ? `电流相同，电阻大的分得电压多：<b>串联分压</b>，${U1} : ${U2} = ${r1} : ${r2} = ${d.ra[0]} : ${d.ra[1]}。`
          : `电压相同，电阻小的支路电流大：<b>并联分流</b>，${I1} : ${I2} = ${r2} : ${r1} = ${d.ra[1]} : ${d.ra[0]}。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), L = LAY[P.mode], val = { I: d.I, I1: d.I1, I2: d.I2, U: P.U, U1: d.U1, U2: d.U2 };
      T(g, 24, 38, d.ser ? "串联电路的电流和电压" : "并联电路的电流和电压", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);

      // ---- 电路 ----
      L.wires.forEach(w => pl(g, part(w, ease(sub(a0, 0, 0.6)))));
      const cop = sub(a0, 0.4, 0.9);
      const hl5 = s === 5 ? sub(k, 0, 0.3) : 0;
      sym(g, "bat", L.B, { opacity: cop });
      sym(g, "sw", L.Sw, { opacity: cop, rot: L.swRot });
      sym(g, "res", L.R1, { opacity: cop, hl: hl5 }); sym(g, "res", L.R2, { opacity: cop, hl: hl5 });
      T(g, L.B[0] + 11, L.B[1] - 24, "+", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: cop });
      T(g, L.B[0] - 11, L.B[1] - 24, "−", { size: 18, anchor: "middle", weight: 600, opacity: cop });
      const swl = L.swRot ? [L.Sw[0] + 22, L.Sw[1] + 7, "start"] : [L.Sw[0], L.Sw[1] + 30, "middle"];
      T(g, swl[0], swl[1], "`S`", { size: 20, anchor: swl[2], opacity: cop });
      T(g, L.rlab[0][0], L.rlab[0][1], "`R`_{1} = " + P.R1 + " Ω", { size: 19, anchor: "middle", opacity: cop, fill: s === 5 ? "key" : "ink" });
      T(g, L.rlab[1][0], L.rlab[1][1], "`R`_{2} = " + P.R2 + " Ω", { size: 19, anchor: "middle", opacity: cop, fill: s === 5 ? "key" : "ink" });
      L.nodes.forEach(n => S(g, "circle", { cx: n[0], cy: n[1], r: 5, fill: "ink", opacity: cop }));

      // ---- 电流：箭头、电流表 ----
      if (a1 > 0){
        const ag = S(g, "g", { opacity: sub(a1, 0, 0.3) });
        L.arrows.forEach(([p, u]) => head(ag, p, u, "key"));
        L.amps.forEach((m, i) => {
          const t = sub(a1, 0.15 + i * 0.25, 0.45 + i * 0.25);
          sym(g, "A", m.at, { scale: easeOut(t) });
          const hl = (s === 2 || s === 5 && !d.ser) && k < 1 ? 1 : 0;
          T(g, m.lab[0], m.lab[1], NM[m.k] + " = " + f3(val[m.k]) + " A", { size: 19, anchor: m.lab[2], fill: "main", weight: 600, opacity: sub(t, 0.4, 1) });
          if (hl) pulse(g, m.at, sub(k, 0, 0.7), "main", 12);
        });
      }
      // ---- 电压表 ----
      if (a3 > 0){
        L.volts.forEach((m, i) => {
          const t = sub(a3, i * 0.28, 0.4 + i * 0.28);
          if (t <= 0) return;
          pl(g, part(m.w, ease(sub(t, 0, 0.6))));
          if (t > 0.3){ S(g, "circle", { cx: m.w[0][0], cy: m.w[0][1], r: 4.5, fill: "ink" }); }
          if (t >= 0.6) S(g, "circle", { cx: m.w[3][0], cy: m.w[3][1], r: 4.5, fill: "ink" });
          sym(g, "V", m.at, { scale: easeOut(sub(t, 0.4, 0.8)) });
          T(g, m.lab[0], m.lab[1], NM[m.k] + " = " + f3(val[m.k]) + " V", { size: 19, anchor: m.lab[2], fill: "alt", weight: 600, opacity: sub(t, 0.6, 1) });
          if ((s === 4 || s === 5 && d.ser) && k < 1) pulse(g, m.at, sub(k, 0, 0.7), "alt", 12);
        });
      }

      // ---- 右侧：已知量和规律 ----
      const X = 620;
      S(g, "line", { x1: 596, y1: 70, x2: 596, y2: 560, stroke: "grid", "stroke-width": 2, opacity: cop });
      T(g, X, 100, "`U` = " + num(P.U) + " V，`R`_{1} = " + P.R1 + " Ω，`R`_{2} = " + P.R2 + " Ω", { size: 21, opacity: cop, halo: false });
      const block = (y, a, title, eq, numl, col) => {
        if (a <= 0) return;
        const gg = S(g, "g", { opacity: sub(a, 0, 0.6) });
        S(gg, "rect", { x: X - 12, y: y - 30, width: 336, height: 124, rx: 10, fill: "soft" });
        T(gg, X, y, title, { size: 18, fill: "aux", halo: false });
        T(gg, X, y + 42, eq, { size: 27, fill: col, weight: 600, halo: false });
        T(gg, X, y + 78, numl, { size: 19, halo: false });
      };
      const A = " A", Vv = " V";
      block(160, a2, "电流规律", d.ser ? "`I` = `I`_{1} = `I`_{2}" : "`I` = `I`_{1} + `I`_{2}",
        d.ser ? f3(d.I) + A + " = " + f3(d.I1) + A + " = " + f3(d.I2) + A : f3(d.I) + A + " " + eqs(d.I, d.I1, d.I2) + " " + f3(d.I1) + A + " + " + f3(d.I2) + A, "main");
      block(310, a4, "电压规律", d.ser ? "`U` = `U`_{1} + `U`_{2}" : "`U` = `U`_{1} = `U`_{2}",
        d.ser ? num(P.U) + Vv + " " + eqs(P.U, d.U1, d.U2) + " " + f3(d.U1) + Vv + " + " + f3(d.U2) + Vv : num(P.U) + Vv + " = " + f3(d.U1) + Vv + " = " + f3(d.U2) + Vv, "alt");
      block(460, a5, d.ser ? "串联分压（与电阻成正比）" : "并联分流（与电阻成反比）", d.ser ? "`U`_{1} : `U`_{2} = `R`_{1} : `R`_{2}" : "`I`_{1} : `I`_{2} = `R`_{2} : `R`_{1}",
        d.ser ? `= ${P.R1} Ω : ${P.R2} Ω` + (d.ra[0] !== P.R1 ? ` = ${d.ra[0]} : ${d.ra[1]}` : "") : `= ${P.R2} Ω : ${P.R1} Ω` + (d.ra[0] !== P.R1 ? ` = ${d.ra[1]} : ${d.ra[0]}` : ""), "key");
    }
  };
})());
