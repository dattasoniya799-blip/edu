/* 伏安法测电阻：定值电阻（多次测量求平均）与小灯泡（电阻随温度变化，I–U 图象是曲线） */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, fracT, pulse } = JY;
  const RPM = 50, UR = 2.5;                                                   // 变阻器最大阻值、小灯泡额定电压
  const XL = 60, XR = 410, YT = 104, YB = 232, AMY = 168, RX = 170, VY = 300, RHX = 320;
  const BOX = [535, 240, 900, 498];
  const r2 = (x, d = 0.01) => Math.round(x / d + 1e-9) * d;

  function build(P){
    const lamp = P.target === "lamp", Rn = P.R, Us = P.U;
    const Rl = U => lamp ? Rn * (0.4 + 0.6 * U / UR) : Rn;                   // 灯丝电阻随电压（温度）升高而增大
    let us, rng;
    if (lamp){ us = [1, 1.5, 2, 2.5]; rng = 3; }
    else { const hi = Math.min(Us, 0.58 * Rn); rng = hi > 3 ? 15 : 3; const dv = rng === 3 ? 0.1 : 0.5; us = [0.5, 0.75, 1].map(f => r2(hi * f, dv)); }
    const eps = lamp ? [0, 0, 0, 0] : [0.04, -0.03, 0.02];
    const rows = us.map((U, i) => { const It = U / Rl(U), I = r2(It * (1 + eps[i])); return { U, I, R: U / I, Rp: Us / It - Rl(U), b: lamp ? Math.sqrt(U * It / (UR * UR / Rn)) : 0 }; });
    rows.forEach(r => r.f = clamp(r.Rp / RPM, 0, 1));
    // 变阻器接入 f×RPM 时电路的实际状态（灯丝电阻与电压有关，迭代求解）
    const live = f => { const Rp = f * RPM; let U = Us * Rn / (Rn + Rp); for (let i = 0; i < 40; i++) U = Us * Rl(U) / (Rl(U) + Rp);
      const I = U / Rl(U); return { U, I, f, b: lamp ? Math.sqrt(U * I / (UR * UR / Rn)) : 0 }; };
    const s0 = live(1);
    const avg = rows.reduce((a, r) => a + r2(r.R, 0.1), 0) / rows.length;
    const Umax = Math.max(...us), Imax = Math.max(...rows.map(r => r.I));
    const pl = JY.plane({ xmin: 0, xmax: Umax * 1.2, ymin: 0, ymax: Imax * 1.28, box: BOX, equal: false });
    return { lamp, Rn, Us, Rl, rows, s0, live, avg, rng, pl, Umax, Imax };
  }
  const R1 = x => num(x, 1);
  /* ---- 电路符号 ---- */
  const line = (g, x1, y1, x2, y2, o = {}) => S(g, "line", { x1, y1, x2, y2, stroke: o.c || "ink", "stroke-width": o.w || 2.6, "stroke-linecap": "round", opacity: o.op });
  function meter(g, x, y, ch){ S(g, "circle", { cx: x, cy: y, r: 16, fill: "bg", stroke: "ink", "stroke-width": 2.6 }); T(g, x, y + 7, ch, { size: 19, anchor: "middle", weight: 600, halo: false }); }
  function circuit(g, d, f, closed, b){
    [[XL, YT, 164, YT], [176, YT, 282, YT], [318, YT, XR, YT], [XR, YT, XR, YB], [XR, YB, RHX + 30, YB], [RHX - 30, YB, RX + 28, YB], [RX - 28, YB, XL, YB],
      [XL, YB, XL, AMY + 16], [XL, AMY - 16, XL, YT], [RX - 55, YB, RX - 55, VY], [RX - 55, VY, RX - 16, VY], [RX + 16, VY, RX + 55, VY], [RX + 55, VY, RX + 55, YB]].forEach(s => line(g, ...s));
    line(g, 164, YT - 18, 164, YT + 18); line(g, 176, YT - 9, 176, YT + 9, { w: 5 });
    T(g, 170, YT - 28, num(d.Us) + " V", { size: 18, anchor: "middle" });
    // 开关
    const ang = lerp(-32, -4, closed) * Math.PI / 180;
    S(g, "circle", { cx: 282, cy: YT, r: 3.5, fill: "ink" }); S(g, "circle", { cx: 318, cy: YT, r: 3.5, fill: "ink" });
    line(g, 282, YT, 282 + 36 * Math.cos(ang), YT + 36 * Math.sin(ang));
    T(g, 300, YT + 30, "`S`", { size: 18, anchor: "middle" });
    // 待测元件
    if (d.lamp){
      if (b > 0.02){ S(g, "circle", { cx: RX, cy: YB, r: 17 + 21 * Math.min(1, b), fill: "keyS", opacity: 0.25 + 0.5 * Math.min(1, b) });
        for (let i = 0; i < 8; i++){ const a = i * Math.PI / 4 + Math.PI / 8, q = 21 + 12 * Math.min(1, b); line(g, RX + 21 * Math.cos(a), YB + 21 * Math.sin(a), RX + q * Math.cos(a), YB + q * Math.sin(a), { c: "key", w: 2, op: Math.min(1, 0.3 + b) }); } }
      line(g, RX - 28, YB, RX - 15, YB); line(g, RX + 15, YB, RX + 28, YB);
      S(g, "circle", { cx: RX, cy: YB, r: 15, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
      const q = 10.6; line(g, RX - q, YB - q, RX + q, YB + q, { w: 2.2 }); line(g, RX - q, YB + q, RX + q, YB - q, { w: 2.2 });
      T(g, RX - 12, YB - 44, "`L`（2.5 V）", { size: 18 });
    } else {
      S(g, "rect", { x: RX - 28, y: YB - 10, width: 56, height: 20, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
      T(g, RX, YB - 20, "`R`_{x}", { size: 19, anchor: "middle" });
    }
    // 滑动变阻器：滑片在 f 处（0 左端，1 右端），接入的是左边一段
    const x0 = RHX - 30, xs = x0 + 60 * f;
    S(g, "rect", { x: x0, y: YB - 10, width: 60, height: 20, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
    if (f > 0.01) S(g, "rect", { x: x0 + 2, y: YB - 8, width: Math.max(0, 60 * f - 4), height: 16, fill: "mainS" });
    line(g, xs, YB - 36, RHX + 52, YB - 36); line(g, RHX + 52, YB - 36, RHX + 52, YB);
    arrow(g, xs, YB - 36, xs, YB - 11, "ink", 2.6, { head: 10 });
    S(g, "circle", { cx: RHX + 52, cy: YB, r: 3.5, fill: "ink" });
    T(g, RHX, YB + 34, "`R`′（" + RPM + " Ω）", { size: 18, anchor: "middle" });
    [RX - 55, RX + 55].forEach(x => S(g, "circle", { cx: x, cy: YB, r: 3.5, fill: "ink" }));
    meter(g, XL, AMY, "A"); meter(g, RX, VY, "V");
  }
  function table(g, d, a3, a4){
    const n = d.rows.length, TX = 30, TY = 352, TH = 36, C0 = 84, CW = n === 4 ? 74 : 90, W = C0 + CW * n, nr = a4 > 0 ? 4 : 3;
    const cell = (r, c) => [c < 0 ? TX + C0 / 2 : TX + C0 + CW * (c + 0.5), TY + TH * (r + 0.5) + 7];
    S(g, "rect", { x: TX, y: TY, width: W, height: TH, fill: "soft" });
    for (let r = 0; r <= nr; r++) line(g, TX, TY + TH * r, TX + W, TY + TH * r, { w: 1.6 });
    for (let c = -1; c <= n; c++) line(g, c < 0 ? TX : TX + C0 + CW * c, TY, c < 0 ? TX : TX + C0 + CW * c, TY + TH * nr, { w: 1.6 });
    ["次数", "`U`/V", "`I`/A"].forEach((s, r) => T(g, ...cell(r, -1), s, { size: 18, anchor: "middle", halo: false }));
    d.rows.forEach((row, c) => { T(g, ...cell(0, c), String(c + 1), { size: 18, anchor: "middle", halo: false });
      const o = sub(a3, (c + 0.55) / n, (c + 0.9) / n); if (o <= 0) return;
      T(g, ...cell(1, c), num(row.U), { size: 18, anchor: "middle", halo: false, opacity: o, fill: "key" });
      T(g, ...cell(2, c), num(row.I), { size: 18, anchor: "middle", halo: false, opacity: o, fill: "main" }); });
    if (a4 > 0){
      S(g, "rect", { x: TX + 1, y: TY + TH * 3 + 1, width: W - 2, height: TH - 2, fill: "okS", opacity: a4 });
      T(g, ...cell(3, -1), "`R`/Ω", { size: 18, anchor: "middle", halo: false, opacity: a4 });
      d.rows.forEach((row, c) => { const o = sub(a4, c / (n + 1), (c + 1) / (n + 1)); if (o > 0) T(g, ...cell(3, c), R1(row.R), { size: 18, anchor: "middle", fill: "ok", weight: 600, halo: false, opacity: o }); });
    }
    return { cx: TX + W / 2, bottom: TY + TH * 4 };
  }

  return {
    id: "phys-elec-measure-r", subject: "物理", module: "欧姆定律", title: "伏安法测电阻",
    desc: "伏安法测定值电阻或小灯泡的电阻：原理 R = U/I、电路图、闭合开关前滑片置于阻值最大处、测几组电压电流、算电阻并画 I–U 图象。定值电阻求平均值减小误差；小灯泡电阻随温度升高而增大，不能求平均。",
    kps: ["伏安法测电阻的原理和电路", "滑动变阻器的作用（保护电路、改变电压）", "多次测量求平均值减小误差", "小灯泡电阻随温度变化", "小灯泡的 I–U 图象"],
    params: [
      { key: "target", label: "待测对象", values: ["resistor", "lamp"], names: ["定值电阻", "小灯泡（额定电压 2.5 V）"] },
      { key: "R", label: "阻值（小灯泡指正常发光时）", min: 5, max: 20, step: 1, unit: "Ω" },
      { key: "U", label: "电源电压", min: 3, max: 6, step: 1.5, unit: "V" } ],
    presets: [
      { name: "测定值电阻（约 10 Ω）", p: { target: "resistor", R: 10, U: 3 } },
      { name: "测小灯泡的电阻", p: { target: "lamp", R: 10, U: 4.5 } },
      { name: "定值电阻，用 0~15 V 量程", p: { target: "resistor", R: 20, U: 6 } },
      { name: "小灯泡（正常发光约 8 Ω）", p: { target: "lamp", R: 8, U: 3 } },
      { name: "填错的例子（变阻器调不下来）", p: { target: "lamp", R: 20, U: 6 }, bad: true } ],
    validate(P){
      if (P.target === "lamp"){ const need = (P.U - 1) * P.R * 0.64;
        if (need > RPM) return `电源 ${num(P.U)} V、灯泡约 ${num(P.R)} Ω 时，要让灯两端只有 1 V，变阻器需接入约 ${Math.round(need)} Ω，超过了最大阻值 ${RPM} Ω。请降低电源电压或减小灯泡阻值。`; }
      return null;
    },
    stepNames: ["实验原理", "连接电路", "滑片置最大", "测量数据", "计算电阻", "I–U 图象", "结论"],
    caption(P, s){
      const d = build(P), Rx = d.lamp ? "小灯泡" : "<i>R</i><sub>x</sub>", list = d.rows.map(r => R1(r.R) + " Ω").join("、");
      switch (s){
        case 0: return `伏安法测电阻的原理是 <b><i>R</i> = <i>U</i>/<i>I</i></b>：用电压表测出${Rx}两端的电压，用电流表测出通过它的电流，就能算出电阻。`;
        case 1: return `电流表与${Rx}串联，电压表与${Rx}并联，再串联一个滑动变阻器。连接电路时，开关要<b>断开</b>。`;
        case 2: return `闭合开关前，滑片移到<b>阻值最大处</b>（${RPM} Ω），保护电路。闭合后电流只有 ${num(d.s0.I)} A，电压 ${num(d.s0.U, 1)} V。`;
        case 3: return d.lamp ? `移动滑片，使电压表示数依次为 1 V、1.5 V、2 V、2.5 V（额定电压），记下电流，灯越来越亮。`
          : `移动滑片，改变 <i>R</i><sub>x</sub> 两端的电压，测出 ${d.rows.length} 组电压和电流，记在表中（电压表用 0~${d.rng} V 量程）。`;
        case 4: return d.lamp ? `由 <i>R</i> = <i>U</i>/<i>I</i> 算出：${list}。电压越高，灯丝温度越高，<b>电阻越大</b>。`
          : `由 <i>R</i> = <i>U</i>/<i>I</i> 算出：${list}，略有差别，这是测量误差。取平均值 <b><i>R</i><sub>x</sub> ≈ ${R1(d.avg)} Ω</b>。`;
        case 5: return d.lamp ? `描点画出 <i>I</i>–<i>U</i> 图象：小灯泡的图象是一条<b>曲线</b>，越往右越平，说明 <i>U</i>/<i>I</i> 在变大。`
          : `描点画出 <i>I</i>–<i>U</i> 图象：各点都在一条<b>过原点的直线</b>附近，说明电阻基本不变。`;
        default: return d.lamp ? `结论：<b>灯丝电阻随温度升高而增大</b>。几次的差别不是误差，所以<b>不能求平均值</b>。`
          : `结论：定值电阻的阻值不变，<b>多次测量求平均值，可以减小误差</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), n = d.rows.length, { pl } = d;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
      T(g, 24, 38, d.lamp ? "伏安法测小灯泡的电阻" : "伏安法测电阻", { size: 27, fill: "main", weight: 600, halo: false });

      // 滑片位置与当前读数
      const fStart = 0.4;
      let f = fStart, closed = 0, cur = null;
      if (s >= 2){ f = lerp(fStart, 1, ease(s === 2 ? sub(a2, 0, 0.5) : 1)); closed = s === 2 ? ease(sub(a2, 0.55, 0.8)) : 1; if (closed >= 1) cur = d.s0; }
      if (a3 > 0){
        const t = a3 * n, i = Math.min(n - 1, Math.floor(t - 1e-9)), loc = s === 3 ? clamp((t - i) / 0.5, 0, 1) : 1, prev = i === 0 ? d.s0 : d.rows[i - 1];
        f = lerp(prev.f, d.rows[i].f, ease(loc)); cur = loc >= 1 ? d.rows[i] : d.live(f);
      }
      // 电路
      if (a1 > 0){
        const gc = S(g, "g", { opacity: easeOut(a1) });
        circuit(gc, d, f, closed, cur ? cur.b : 0);
        if (cur){
          T(g, XL + 24, AMY + 7, num(cur.I) + " A", { size: 18, fill: "main", weight: 600 });
          T(g, RX + 62, VY + 7, num(cur.U, 1) + " V", { size: 18, fill: "key", weight: 600 });
        }
        if (s === 2) pulse(g, [RHX + 30, YB], sub(a2, 0.35, 0.65), "key", 14);
      }
      // 表格
      let tb = null;
      if (a1 > 0) tb = table(S(g, "g", { opacity: easeOut(a1) }), d, a3, a4);
      if (a4 > 0 && tb){
        const o = sub(a4, 0.7, 1);
        if (d.lamp) T(g, tb.cx, 548, "电压越高，灯丝电阻越大", { size: 21, anchor: "middle", fill: "key", weight: 600, opacity: o });
        else T(g, tb.cx, 548, "平均值 `R`_{x} = (" + d.rows.map(r => R1(r.R)).join(" + ") + ") Ω ÷ " + n + " ≈ " + R1(d.avg) + " Ω", { size: 19, anchor: "middle", fill: "ok", weight: 600, opacity: o });
      }
      // 原理卡片 → 结论卡片（右上）
      const cx = 700, cy = 122;
      if (a0 > 0 && a6 < 1){
        const gg = S(g, "g", { opacity: easeOut(a0) * (1 - a6) });
        S(gg, "rect", { x: 480, y: 62, width: 440, height: 122, rx: 12, fill: "soft" });
        T(gg, 500, 96, "实验原理", { size: 20, fill: "aux", halo: false });
        T(gg, cx - 6, cy + 18, "`R` =", { size: 34, anchor: "end", fill: "key", weight: 600, halo: false });
        fracT(gg, cx + 26, cy + 6, "`U`", "`I`", { size: 32, fill: "key", weight: 600, halo: false });
        T(gg, cx + 60, cy - 6, "`U`：电压表测", { size: 18, fill: "aux", halo: false });
        T(gg, cx + 60, cy + 26, "`I`：电流表测", { size: 18, fill: "aux", halo: false });
      }
      if (a6 > 0){
        const gg = S(g, "g", { opacity: easeOut(a6) });
        S(gg, "rect", { x: 480, y: 62, width: 440, height: 122, rx: 12, fill: "okS", stroke: "ok", "stroke-width": 2.5 });
        const L = d.lamp ? ["灯丝电阻随温度升高而增大，", "差别不是误差，不能求平均值"] : ["定值电阻的阻值不变，", "多次测量求平均值，减小误差"];
        T(gg, 700, 108, L[0], { size: 23, anchor: "middle", fill: "ok", weight: 600, halo: false });
        T(gg, 700, 150, L[1], { size: 23, anchor: "middle", fill: "ok", weight: 600, halo: false });
      }
      // I–U 图象
      if (a5 > 0){
        const gp = S(g, "g", { opacity: easeOut(sub(a5, 0, 0.3)) });
        pl.grid(gp); pl.axes(gp, { xName: "`U`/V", yName: "`I`/A" });
        d.rows.forEach((r, i) => { const t = sub(a5, 0.2 + i * 0.1, 0.32 + i * 0.1); if (t > 0) pl.dot(g, r.U, r.I, { r: 6 * easeOut(t), color: "main" }); });
        const pr = sub(a5, 0.6, 1);
        if (pr > 0){
          const xe = d.Umax * 1.12;
          if (d.lamp) pl.plot(g, U => U / d.Rl(U), { from: 0, to: xe, progress: pr });
          else pl.plot(g, U => U / d.avg, { from: 0, to: xe, progress: pr });
          const ye = d.lamp ? xe / d.Rl(xe) : xe / d.avg;
          T(g, pl.sx(xe) - 4, pl.sy(ye) + (d.lamp ? -14 : -12), d.lamp ? "小灯泡" : "定值电阻", { size: 18, anchor: "end", fill: "main", weight: 600, opacity: sub(pr, 0.6, 1) });
        }
      }
    }
  };
})());
