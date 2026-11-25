/* 欧姆定律：探究电流与电压、电流与电阻的关系，描点画 I–U / I–R 图象 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, fracT, pulse } = JY;
  const US = [0.6, 1.2, 1.8, 2.4, 3.0], RS = [5, 10, 15, 20, 30];
  const XL = 60, XR = 390, YT = 100, YB = 222;                            // 电路图外框
  const AMX = XL, AMY = 160, RX = 178, VY = 290, RHX = 312;                  // 电流表、定值电阻、电压表、变阻器
  const TX = 30, TW0 = 96, TC = 56, TY = 334, TH = 38;                       // 表格
  const BOX = [470, 84, 900, 516];

  function build(P){
    const iu = P.mode === "IU", R = P.R == null ? 10 : P.R, Uc = P.Uc == null ? 2.4 : P.Uc;
    const rows = iu ? US.map(u => ({ x: u, U: u, R, I: u / R })) : RS.map(r => ({ x: r, U: Uc, R: r, I: Uc / r }));
    const Imax = Math.max(...rows.map(r => r.I));
    const pl = iu ? JY.plane({ xmin: 0, xmax: 3.5, ymin: 0, ymax: Imax * 1.25, box: BOX, equal: false, tickX: 0.6, tickY: Imax / 5 })
      : (() => { const ymax = Imax * 1.2, uy = (BOX[3] - BOX[1]) / ymax; return JY.plane({ xmin: 0, xmax: 35, ymin: 0, ymax, box: BOX, equal: false, tickX: 5, tickY: JY.niceStep(uy, 44) }); })();
    return { iu, R, Uc, rows, Imax, pl };
  }
  /* ---- 电路符号 ---- */
  const line = (g, x1, y1, x2, y2, o = {}) => S(g, "line", { x1, y1, x2, y2, stroke: o.c || "ink", "stroke-width": o.w || 2.6, "stroke-linecap": "round", opacity: o.op });
  function meter(g, x, y, ch, hl){ S(g, "circle", { cx: x, cy: y, r: 16, fill: "bg", stroke: hl ? "key" : "ink", "stroke-width": 2.6 }); T(g, x, y + 7, ch, { size: 19, anchor: "middle", weight: 600, halo: false }); }
  function circuit(g, d, hlR){
    // 导线（留出元件的位置）
    const segs = [[XL, YT, 160, YT], [180, YT, 268, YT], [306, YT, XR, YT], [XR, YT, XR, YB], [XR, YB, RHX + 28, YB], [RHX - 28, YB, RX + 28, YB], [RX - 28, YB, XL, YB],
      [XL, YB, XL, AMY + 16], [XL, AMY - 16, XL, YT], [RX - 52, YB, RX - 52, VY], [RX - 52, VY, RX - 16, VY], [RX + 16, VY, RX + 52, VY], [RX + 52, VY, RX + 52, YB]];
    segs.forEach(s => line(g, ...s));
    // 电源（长线正极）
    line(g, 164, YT - 18, 164, YT + 18); line(g, 176, YT - 9, 176, YT + 9, { w: 5 });
    // 开关（闭合）
    S(g, "circle", { cx: 270, cy: YT, r: 3.5, fill: "ink" }); S(g, "circle", { cx: 306, cy: YT, r: 3.5, fill: "ink" }); line(g, 270, YT, 304, YT - 4);
    T(g, 288, YT - 16, "`S`", { size: 18, anchor: "middle" });
    // 定值电阻
    S(g, "rect", { x: RX - 28, y: YB - 10, width: 56, height: 20, fill: hlR ? "keyS" : "bg", stroke: hlR ? "key" : "ink", "stroke-width": 2.6 });
    // 滑动变阻器
    S(g, "rect", { x: RHX - 28, y: YB - 10, width: 56, height: 20, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
    line(g, RHX + 10, YB - 34, RHX + 48, YB - 34); line(g, RHX + 48, YB - 34, RHX + 48, YB);
    arrow(g, RHX + 10, YB - 34, RHX + 10, YB - 11, "ink", 2.6, { head: 10 });
    S(g, "circle", { cx: RHX + 48, cy: YB, r: 3.5, fill: "ink" });
    T(g, RHX, YB + 34, "`R`′", { size: 19, anchor: "middle" });
    [RX - 52, RX + 52].forEach(x => S(g, "circle", { cx: x, cy: YB, r: 3.5, fill: "ink" }));
    meter(g, AMX, AMY, "A"); meter(g, RX, VY, "V");
  }
  function table(g, d, a1, a4){
    const n = d.rows.length, W = TW0 + TC * n, nr = a4 > 0 ? 4 : 3;
    const cell = (r, c) => [c < 0 ? TX + TW0 / 2 : TX + TW0 + TC * (c + 0.5), TY + TH * (r + 0.5) + 7];
    S(g, "rect", { x: TX, y: TY, width: W, height: TH, fill: "soft" });
    for (let r = 0; r <= nr; r++) line(g, TX, TY + TH * r, TX + W, TY + TH * r, { w: 1.6 });
    for (let c = 0; c <= n; c++) line(g, TX + TW0 + TC * c, TY, TX + TW0 + TC * c, TY + TH * nr, { w: 1.6 });
    line(g, TX, TY, TX, TY + TH * nr, { w: 1.6 });
    const lab = d.iu ? ["次数", "`U`/V", "`I`/A"] : ["次数", "`R`/Ω", "`I`/A"];
    lab.forEach((s, r) => T(g, ...cell(r, -1), s, { size: 18, anchor: "middle", halo: false }));
    d.rows.forEach((row, c) => {
      T(g, ...cell(0, c), String(c + 1), { size: 18, anchor: "middle", halo: false });
      const o = sub(a1, c / n, (c + 0.6) / n); if (o <= 0) return;
      T(g, ...cell(1, c), num(d.iu ? row.U : row.R), { size: 18, anchor: "middle", halo: false, opacity: o });
      T(g, ...cell(2, c), num(row.I), { size: 18, anchor: "middle", halo: false, opacity: o, fill: "main" });
    });
    if (a4 > 0){
      const gg = S(g, "g", { opacity: easeOut(a4) });
      S(gg, "rect", { x: TX + 1, y: TY + TH * 3 + 1, width: W - 2, height: TH - 2, fill: "okS" });
      T(gg, ...cell(3, -1), d.iu ? "`U`/`I`（Ω）" : "`IR`/V", { size: 17, anchor: "middle", halo: false });
      d.rows.forEach((row, c) => T(gg, ...cell(3, c), num(d.iu ? row.U / row.I : row.I * row.R), { size: 18, anchor: "middle", fill: "ok", weight: 600, halo: false }));
    }
  }
  const listH = (arr, u) => arr.slice(0, 2).map(v => num(v) + " " + u).join("、") + "…" + num(arr[arr.length - 1]) + " " + u;

  return {
    id: "phys-elec-ohm-law", subject: "物理", module: "欧姆定律", title: "欧姆定律与 I–U 图象",
    desc: "探究电流与电压的关系（电阻一定）或电流与电阻的关系（电压一定）：画实验电路、记录五组数据、描点连线得到 I–U 直线或 I–R 曲线，最后得出欧姆定律 I = U/R。",
    kps: ["探究电流与电压的关系", "探究电流与电阻的关系", "欧姆定律", "I–U 图象", "控制变量法", "滑动变阻器在探究实验中的作用"],
    params: [
      { key: "mode", label: "探究", values: ["IU", "IR"], names: ["电流与电压的关系", "电流与电阻的关系"] },
      { key: "R", label: "定值电阻（探究 I 与 U 时用）", min: 5, max: 20, step: 5, unit: "Ω", optional: true },
      { key: "Uc", label: "控制的电压（探究 I 与 R 时用）", min: 1.2, max: 3, step: 0.6, unit: "V", optional: true } ],
    presets: [
      { name: "电流与电压的关系（R = 10 Ω）", p: { mode: "IU", R: 10, Uc: 2.4 } },
      { name: "电流与电阻的关系（U = 2.4 V）", p: { mode: "IR", R: 10, Uc: 2.4 } },
      { name: "电流与电压的关系（R = 5 Ω）", p: { mode: "IU", R: 5, Uc: 2.4 } },
      { name: "电流与电阻的关系（U = 3 V）", p: { mode: "IR", R: 10, Uc: 3 } },
      { name: "电流与电压的关系（R = 20 Ω）", p: { mode: "IU", R: 20, Uc: 1.2 } } ],
    stepNames: ["实验电路", "记录数据", "描点", "连线", "得出规律", "欧姆定律"],
    caption(P, s){
      const d = build(P);
      if (d.iu) switch (s){
        case 0: return `探究电流与电压的关系：定值电阻 <i>R</i> = ${num(d.R)} Ω，电流表测通过它的电流，电压表测它两端的电压。`;
        case 1: return `保持 <i>R</i> 不变，移动滑动变阻器的滑片，使电压表示数依次为 ${listH(US, "V")}，读出对应的电流，记在表中。`;
        case 2: return `以电压 <i>U</i> 为横坐标、电流 <i>I</i> 为纵坐标，把五组数据描成点。`;
        case 3: return `把各点连起来：<b><i>I</i>–<i>U</i> 图象是一条过原点的直线</b>。`;
        case 4: return `每组 <i>U</i>/<i>I</i> 都等于 ${num(d.R)} Ω。结论：<b>电阻一定时，通过导体的电流与导体两端的电压成正比</b>。`;
        default: return `<b>欧姆定律</b>：导体中的电流，跟导体两端的电压成正比，跟导体的电阻成反比，即 <i>I</i> = ${JY.fracH("<i>U</i>", "<i>R</i>")}。`;
      }
      switch (s){
        case 0: return `探究电流与电阻的关系：依次换用 ${listH(RS, "Ω")} 的定值电阻，电流表测电流，电压表测电阻两端的电压。`;
        case 1: return `每换一次电阻，都要移动滑片，使电压表示数<b>保持 ${num(d.Uc)} V 不变</b>，再读出电流，记在表中。`;
        case 2: return `以电阻 <i>R</i> 为横坐标、电流 <i>I</i> 为纵坐标，把五组数据描成点。`;
        case 3: return `用平滑的曲线把各点连起来：<b><i>I</i>–<i>R</i> 图象是一条曲线</b>，电阻越大，电流越小。`;
        case 4: return `每组 <i>IR</i> 都等于 ${num(d.Uc)} V。结论：<b>电压一定时，通过导体的电流与导体的电阻成反比</b>。`;
        default: return `<b>欧姆定律</b>：导体中的电流，跟导体两端的电压成正比，跟导体的电阻成反比，即 <i>I</i> = ${JY.fracH("<i>U</i>", "<i>R</i>")}。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), { pl, rows, iu } = d, n = rows.length;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, iu ? "探究电流与电压的关系" : "探究电流与电阻的关系", { size: 27, fill: "main", weight: 600, halo: false });

      // 电路图
      const gc = S(g, "g", { opacity: easeOut(a0) });
      circuit(gc, d, !iu && s === 1);
      // 当前一组数据：电表读数
      const ci = a1 > 0 ? clamp(Math.floor(a1 * n - 1e-9), 0, n - 1) : -1, row = ci >= 0 ? rows[ci] : null;
      T(g, RX, YB - 20, iu ? "`R` = " + num(d.R) + " Ω" : row ? "`R` = " + num(row.R) + " Ω" : "`R`", { size: 18, anchor: "middle", fill: !iu && row ? "key" : "ink", opacity: a0 });
      if (row){
        T(g, AMX + 24, AMY + 7, num(row.I) + " A", { size: 18, fill: "main", weight: 600 });
        T(g, RX + 62, VY + 7, num(row.U) + " V", { size: 18, fill: iu ? "key" : "ok", weight: 600 });
      }

      // 表格
      if (a0 > 0) table(S(g, "g", { opacity: easeOut(a0) }), d, a1, a4);

      // 坐标系
      if (a2 > 0){
        const gp = S(g, "g", { opacity: easeOut(sub(a2, 0, 0.3)) });
        pl.grid(gp);
        pl.axes(gp, { xName: iu ? "`U`/V" : "`R`/Ω", yName: "`I`/A" });
        rows.forEach((r, i) => { const t = sub(a2, 0.25 + i * 0.13, 0.25 + i * 0.13 + 0.15); if (t <= 0) return;
          pl.dot(g, r.x, r.I, { r: 6.5 * easeOut(t), color: "main" }); });
      }
      if (a3 > 0){
        if (iu) pl.plot(g, x => x / d.R, { from: 0, to: 3.35, progress: a3, color: "main" });
        else pl.plot(g, x => d.Uc / x, { from: d.Uc / pl.yt, to: 34, progress: a3, color: "main" });
        T(g, pl.sx(iu ? 3.3 : 33) + (iu ? -8 : 0), iu ? pl.sy(3.3 / d.R) - 16 : pl.sy(d.Uc / 33) - 18, iu ? "`I`–`U` 图象" : "`I`–`R` 图象", { size: 19, anchor: "end", fill: "main", weight: 600, opacity: sub(a3, 0.6, 1) });
      }
      // 结论
      if (a4 > 0) T(g, TX + (TW0 + TC * n) / 2, 545, iu ? "电阻一定时，电流与电压成正比" : "电压一定时，电流与电阻成反比", { size: 23, anchor: "middle", fill: "ok", weight: 600, opacity: easeOut(a4) });
      // 欧姆定律
      if (a5 > 0){
        const cx = iu ? 605 : 790, cy = 165, gg = S(g, "g", { opacity: easeOut(a5) });
        S(gg, "rect", { x: cx - 105, y: cy - 66, width: 210, height: 128, rx: 12, fill: "soft", stroke: "key", "stroke-width": 2.5 });
        T(gg, cx, cy - 34, "欧姆定律", { size: 20, anchor: "middle", fill: "key", weight: 600, halo: false });
        T(gg, cx - 12, cy + 20, "`I` =", { size: 34, anchor: "end", fill: "key", weight: 600, halo: false });
        fracT(gg, cx + 22, cy + 8, "`U`", "`R`", { size: 32, fill: "key", weight: 600, halo: false });
        if (s === 5) pulse(g, [cx, cy], sub(a5, 0.5, 1), "key", 60);
      }
    }
  };
})());
