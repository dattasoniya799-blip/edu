/* 焦耳定律：密闭容器里的电阻丝加热空气，U 形管液面高度差反映产热多少 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, num } = JY;
  const CX = [172, 444];                    // 甲、乙两个容器的中心 x
  const BOX_T = 320, BOX_B = 400, TUBE_TOP = 110, BEND = 280, LV0 = 198, DH_MAX = 150;
  const LINK_Y = 425, R3_Y = 450, RET_Y = 482, BAT_X = 300;

  function build(P){
    const R = P.explore === "R" ? [5, 10] : [5, 5];
    const I = P.explore === "R" ? [P.I, P.I] : [P.I, P.I / 2];        // 电流的关系：R₃ = 5 Ω 与 R₂ 并联，各分一半
    const Q = [0, 1].map(i => I[i] * I[i] * R[i] * P.t);
    const Qm = Math.max(...Q), dh = Q.map(q => DH_MAX * q / Qm);         // 高度差与热量成正比，较大的画 150
    return { R, I, Q, dh, Qm, U: [0, 1].map(i => I[i] * R[i]) };
  }
  const resistor = (g, c, w, h, fill, o) => S(g, "rect", { x: c[0] - w / 2, y: c[1] - h / 2, width: w, height: h, fill, stroke: "ink", "stroke-width": 2.4, opacity: o });
  const wire = (g, pts, o) => JY.poly(g, pts, { close: false, stroke: "ink", width: 2.4, opacity: o });
  const fmt = x => num(x, 2);
  const eq2 = (a, b) => Math.abs(a - b) < 1e-9;

  return {
    id: "phys-elec-joule", subject: "物理", module: "电功率", title: "焦耳定律",
    desc: "演示探究电热影响因素的实验：两个密闭容器里的电阻丝通电加热，U 形管液面高度差按热量 Q = I²Rt 画出。可选探究电热与电阻的关系（串联）或与电流的关系（并联分流），最后给出焦耳定律和纯电阻电路中 Q = W。",
    kps: ["电流的热效应", "探究电热与电阻、电流的关系（控制变量法、转换法）", "焦耳定律 Q = I²Rt", "纯电阻电路中电热等于电功"],
    params: [
      { key: "explore", label: "探究", values: ["R", "I"], names: ["电热与电阻的关系", "电热与电流的关系"] },
      { key: "I", label: "通过 R₁ 的电流", min: 0.5, max: 2, step: 0.1, unit: "A" },
      { key: "t", label: "通电时间", min: 10, max: 300, step: 10, unit: "s" } ],
    presets: [
      { name: "电热与电阻的关系", p: { explore: "R", I: 1, t: 60 } },
      { name: "电热与电流的关系", p: { explore: "I", I: 1, t: 60 } },
      { name: "电流大、时间短", p: { explore: "R", I: 2, t: 30 } },
      { name: "电流小、时间长", p: { explore: "I", I: 0.5, t: 300 } } ],
    stepNames: ["实验装置", "控制变量", "通电加热", "比较液面", "焦耳定律", "电热与电功"],
    caption(P, s){
      const { R, I, Q, U } = build(P), byR = P.explore === "R";
      const Ii = i => `<i>I</i><sub>${i}</sub>`, Qi = i => `<i>Q</i><sub>${i}</sub>`;
      switch (s){
        case 0: return `两个密闭容器里各有一段电阻丝，容器里的空气受热膨胀，推动 U 形管里的液面。<b>液面高度差越大，电阻丝放出的热量越多</b>。`;
        case 1: return byR ? `5 Ω 和 10 Ω 的电阻丝<b>串联</b>，电流相同（都是 ${fmt(I[0])} A），通电时间也相同，只有<b>电阻不同</b>。`
          : `两个容器里都是 5 Ω，乙容器外再并联一个 5 Ω 的电阻分流：${Ii(1)} = ${fmt(I[0])} A，${Ii(2)} = ${fmt(I[1])} A，只有<b>电流不同</b>。`;
        case 2: return `闭合开关，通电 ${num(P.t)} s。两侧的液面高度差都随时间逐渐变大。`;
        case 3: return byR ? `乙的高度差是甲的 2 倍。<b>在电流、通电时间相同时，电阻越大，产生的热量越多</b>。`
          : `甲的高度差是乙的 4 倍（电流是 2 倍）。<b>在电阻、通电时间相同时，电流越大，产生的热量越多</b>。`;
        case 4: return `<b>焦耳定律</b>：电流通过导体产生的热量 <i>Q</i> = <i>I</i>²<i>Rt</i>。${Qi(1)} = ${fmt(Q[0])} J，${Qi(2)} = ${fmt(Q[1])} J，与高度差之比一致。`;
        default: return `电阻丝把电能全部转化为内能（纯电阻电路），所以 <i>Q</i> = <i>W</i> = <i>UIt</i>。甲：<i>W</i> = ${fmt(U[0])} V × ${fmt(I[0])} A × ${num(P.t)} s = ${fmt(Q[0])} J。`;
      }
    },
    draw(g, P, s, k){
      const { R, I, Q, dh, U } = build(P), byR = P.explore === "R";
      T(g, 24, 38, "焦耳定律", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const heat = s > 2 ? 1 : s === 2 ? k : 0;                  // 已通电时间占 t 的比例
      const comp = sub(a0, 0, 0.6);

      // 电路
      const wg = S(g, "g", { opacity: comp });
      const [A, B] = CX;
      wire(wg, [[A - 46, BOX_B], [A - 46, RET_Y], [BAT_X - 8, RET_Y]]);
      wire(wg, [[A + 46, BOX_B], [A + 46, LINK_Y], [B - 46, LINK_Y], [B - 46, BOX_B]]);
      wire(wg, [[B + 46, BOX_B], [B + 46, RET_Y], [BAT_X + 8, RET_Y]]);
      // 电源（长线正极、短粗线负极）和开关
      S(wg, "line", { x1: BAT_X - 8, y1: RET_Y - 22, x2: BAT_X - 8, y2: RET_Y + 22, stroke: "ink", "stroke-width": 2.6 });
      S(wg, "line", { x1: BAT_X + 8, y1: RET_Y - 11, x2: BAT_X + 8, y2: RET_Y + 11, stroke: "ink", "stroke-width": 6 });
      const swx = 200, swOpen = s < 2 ? 1 : s === 2 ? 1 - sub(k, 0, 0.12) : 0;
      S(wg, "rect", { x: swx - 18, y: RET_Y - 3, width: 36, height: 6, fill: "bg" });
      S(wg, "circle", { cx: swx - 18, cy: RET_Y, r: 3.5, fill: "ink" });
      S(wg, "circle", { cx: swx + 18, cy: RET_Y, r: 3.5, fill: "bg", stroke: "ink", "stroke-width": 2 });
      const ang = -0.5 * swOpen;
      S(wg, "line", { x1: swx - 18, y1: RET_Y, x2: swx - 18 + 38 * Math.cos(ang), y2: RET_Y + 38 * Math.sin(ang) - 4 * (1 - swOpen), stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
      T(wg, swx, RET_Y + 32, "S", { size: 18, anchor: "middle" });
      // 并联分流电阻 R₃（只在“电流的关系”里出现）
      if (!byR && a1 > 0){
        const o = sub(a1, 0, 0.6), x0 = B - 46, x1 = B + 46;
        wire(g, [[x0, LINK_Y], [x0, R3_Y], [B - 20, R3_Y]], o); wire(g, [[B + 20, R3_Y], [x1, R3_Y]], o);
        resistor(g, [B, R3_Y], 40, 14, "bg", o);
        [[x0, LINK_Y], [x1, R3_Y]].forEach(p => S(g, "circle", { cx: p[0], cy: p[1], r: 4, fill: "ink", opacity: o }));
        T(g, x1 + 10, R3_Y + 6, "`R`_{3} = 5 Ω", { size: 18, opacity: o });
      }

      // 两套容器 + U 形管
      CX.forEach((cx, i) => {
        const xl = cx - 24, xr = cx + 24, xc = cx - 70;
        const d = dh[i] * heat, yL = LV0 + d / 2, yR = LV0 - d / 2;
        const tube = `M${xc} ${BOX_T} V${TUBE_TOP - 12} H${xl} V${BEND} A24 24 0 0 0 ${xr} ${BEND} V${TUBE_TOP}`;
        const tg = S(g, "g", { opacity: comp });
        S(tg, "path", { d: tube, fill: "none", stroke: "ink", "stroke-width": 17, "stroke-linejoin": "round" });
        S(tg, "path", { d: tube, fill: "none", stroke: "bg", "stroke-width": 12, "stroke-linejoin": "round" });
        S(tg, "path", { d: `M${xl} ${yL} V${BEND} A24 24 0 0 0 ${xr} ${BEND} V${yR}`, fill: "none", stroke: "liquid", "stroke-width": 12 });
        [[xl, yL], [xr, yR]].forEach(([x, y]) => S(tg, "line", { x1: x - 6, y1: y, x2: x + 6, y2: y, stroke: "main", "stroke-width": 2.4 }));
        // 容器
        S(tg, "rect", { x: cx - 90, y: BOX_T, width: 180, height: BOX_B - BOX_T, rx: 8, fill: "soft", stroke: "ink", "stroke-width": 2.6 });
        S(tg, "rect", { x: xc - 5, y: BOX_T - 2, width: 10, height: 5, fill: "bg" });
        if (heat > 0) S(tg, "rect", { x: cx - 88, y: BOX_T + 2, width: 176, height: BOX_B - BOX_T - 4, rx: 7, fill: "keyS", opacity: 0.85 * heat * Q[i] / Math.max(...Q) });
        // 电阻丝
        const ry = 352;
        wire(tg, [[cx - 46, BOX_B], [cx - 46, ry], [cx - 26, ry]]); wire(tg, [[cx + 26, ry], [cx + 46, ry], [cx + 46, BOX_B]]);
        resistor(tg, [cx, ry], 52, 16, heat > 0 ? "keyS" : "bg");
        T(tg, cx + 72, BOX_T - 10, i ? "乙" : "甲", { size: 20, anchor: "middle", weight: 600 });
        const lab = a1 > 0 ? `\`R\`_{${i + 1}} = ${R[i]} Ω` : `\`R\`_{${i + 1}}`;
        T(tg, cx, ry + 36, lab, { size: 18, anchor: "middle", halo: false, fill: s === 1 ? "key" : "ink" });
        // 高度差标注
        if (a3 > 0 && d > 0.5){
          const hg = S(g, "g", { opacity: a3 }), bx = xr + 26;
          S(hg, "line", { x1: xl - 10, y1: yL, x2: bx + 6, y2: yL, stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "5 4" });
          S(hg, "line", { x1: xr + 8, y1: yR, x2: bx + 6, y2: yR, stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "5 4" });
          JY.arrow(hg, bx, (yL + yR) / 2, bx, yR, "key", 2.2, { head: Math.min(9, d / 3) });
          JY.arrow(hg, bx, (yL + yR) / 2, bx, yL, "key", 2.2, { head: Math.min(9, d / 3) });
          T(hg, bx + 10, (yL + yR) / 2 + 7, `Δ\`h\`_{${i + 1}}`, { size: 20, fill: "key", weight: 600 });
        }
      });
      // 电流方向的标注（第 2 步）
      if (a1 > 0){
        const o = sub(a1, 0.3, 1), y = LINK_Y - 10;
        T(g, (A + B) / 2, y, "`I`_{1} = " + fmt(I[0]) + " A", { size: 18, anchor: "middle", fill: "main", opacity: o });
      }

      // 右侧：推导与数据
      const X = 592;
      const g0 = S(g, "g", { opacity: sub(a0, 0.4, 1) });
      S(g0, "rect", { x: X - 12, y: 66, width: 360, height: 84, rx: 10, fill: "soft" });
      T(g0, X, 99, "液面高度差 Δ`h` 越大，", { size: 20, halo: false });
      T(g0, X, 131, "电阻丝产生的热量越多（转换法）", { size: 20, halo: false });
      if (a1 > 0){
        const o = a1, c = s === 1 ? "key" : "ink";
        if (byR){
          T(g, X, 186, "`R`_{1} = 5 Ω，`R`_{2} = 10 Ω，串联", { size: 20, fill: c, halo: false, opacity: o });
          T(g, X, 218, "`I`_{1} = `I`_{2} = " + fmt(I[0]) + " A，`t` 相同", { size: 20, fill: c, halo: false, opacity: o });
        } else {
          T(g, X, 186, "`R`_{1} = `R`_{2} = 5 Ω，`t` 相同", { size: 20, fill: c, halo: false, opacity: o });
          T(g, X, 218, "`I`_{1} = " + fmt(I[0]) + " A，`I`_{2} = " + fmt(I[1]) + " A", { size: 20, fill: c, halo: false, opacity: o });
        }
      }
      if (a2 > 0) T(g, X, 262, "通电时间 `t` = " + Math.round(P.t * heat) + " s", { size: 22, weight: 600, fill: s === 2 ? "key" : "ink", halo: false, opacity: sub(a2, 0, 0.15) });
      if (a3 > 0){
        const r = Q[0] / Q[1], rel = eq2(Q[0], Q[1]) ? "=" : r < 1 ? "<" : ">";
        T(g, X, 304, `Δ\`h\`_{1} ${rel} Δ\`h\`_{2}，所以 \`Q\`_{1} ${rel} \`Q\`_{2}`, { size: 21, fill: s === 3 ? "key" : "ink", weight: 600, halo: false, opacity: a3 });
      }
      if (a4 > 0){
        const c = s === 4 ? "key" : "ink";
        T(g, X, 350, "`Q` = `I`^{2}`Rt`", { size: 26, weight: 600, fill: c, halo: false, opacity: sub(a4, 0, 0.4) });
        [0, 1].forEach(i => T(g, X, 388 + i * 32, `\`Q\`_{${i + 1}} = (${fmt(I[i])} A)^{2}×${R[i]} Ω×${num(P.t)} s = ${fmt(Q[i])} J`, { size: 19, fill: c, halo: false, opacity: sub(a4, 0.3 + i * 0.3, 0.7 + i * 0.3) }));
      }
      if (a5 > 0){
        const c = s === 5 ? "key" : "ink";
        T(g, X, 468, "纯电阻电路：`W` = `UIt` = `Q`", { size: 21, weight: 600, fill: c, halo: false, opacity: sub(a5, 0, 0.5) });
        T(g, X, 500, `\`W\`_{1} = ${fmt(U[0])} V×${fmt(I[0])} A×${num(P.t)} s = ${fmt(Q[0])} J`, { size: 19, fill: c, halo: false, opacity: sub(a5, 0.4, 1) });
      }

      // 下方结论
      const lines = [
        [1, byR ? "控制电流、通电时间相同，改变电阻" : "控制电阻、通电时间相同，改变电流", "key"],
        [3, byR ? "电流和时间相同时，电阻越大，产生的热量越多" : "电阻和时间相同时，电流越大，产生的热量越多", "ok"],
        [4, "焦耳定律：`Q` = `I`^{2}`Rt`", "ok"],
        [5, "纯电阻电路中，电热 `Q` = 电功 `W`", "ok"] ];
      lines.forEach(([i, txt, c], j) => { const a = vis(s, k, i), nx = j + 1 < lines.length ? vis(s, k, lines[j + 1][0]) : 0;
        if (a > 0 && nx < 1) T(g, 480, 562, txt, { size: 25, anchor: "middle", fill: c, weight: 600, opacity: sub(a, 0.3, 1) * (1 - nx) }); });
    }
  };
})());
