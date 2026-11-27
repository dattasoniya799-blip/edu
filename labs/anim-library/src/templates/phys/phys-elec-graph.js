/* 电学图象题：定值电阻 R 与小灯泡 L 的 I–U 图象，串联作横线、并联作竖线读数，再求功率 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, num } = JY;
  const BOX = [80, 76, 556, 500];
  /* 灯丝电阻随电压升高而变大：R_L(U) = R冷 + (R额 − R冷)·U/U额，取 R冷 = R额/3（常温下约为正常发光时的三分之一） */
  function lampModel(Ue, Pe){
    const Ie = Pe / Ue, Re = Ue / Ie, Rc = Re / 3, kk = (Re - Rc) / Ue;
    return { Ue, Ie, Re, I: U => U / (Rc + kk * U), U: I => I * Rc / (1 - I * kk), Imax: 1 / kk };
  }
  function build(P){
    const L = lampModel(P.Ue, P.Pe), R = P.R;
    let I, IR, IL, UR, UL;
    if (P.conn === "parallel"){ UR = UL = P.U; IR = P.U / R; IL = L.I(P.U); I = IR + IL; }
    else {   // 串联：找电流 I，使 U_R + U_L = U（单调，二分）
      let lo = 0, hi = Math.min(L.Imax * 0.999999, P.U / R);
      for (let i = 0; i < 80; i++){ const m = (lo + hi) / 2; m * R + L.U(m) < P.U ? lo = m : hi = m; }
      I = IR = IL = (lo + hi) / 2; UR = I * R; UL = L.U(I);
    }
    const Umax = Math.max(P.Ue, UR, UL) * 1.14, Imax = Math.max(L.Ie, IR, IL) * 1.16;
    return { L, R, I, IR, IL, UR, UL, Umax, Imax, PR: UR * IR, PL: UL * IL };
  }
  function eqn(g, x, y, parts, o = {}){
    const size = o.size || 21, fill = o.fill || "ink", gg = S(g, "g", { opacity: o.opacity }); let cx = x;
    for (const p of parts){
      if (typeof p === "string"){ const t = T(gg, cx, y, p, { size, fill, halo: false, weight: o.weight }); cx += t.getComputedTextLength() + 7; }
      else { const fg = S(gg, "g", {}); const w = JY.fracT(fg, 0, y - size * 0.32, p[0], p[1], { size: size * 0.86, fill, halo: false }); fg.setAttribute("transform", `translate(${cx + w / 2} 0)`); cx += w + 7; }
    }
    return cx - x;
  }
  const f2 = x => Math.abs(x) < 1 ? num(x, 3) : num(x, 2);
  const sR = "`U`_{R}", sL = "`U`_{L}", iR = "`I`_{R}", iL = "`I`_{L}";

  return {
    id: "phys-elec-graph", subject: "物理", module: "电功率", title: "电学图象题",
    desc: "画定值电阻 R 和小灯泡 L 的 I–U 图象（直线和曲线），由直线求 R；并联时作竖线读两个电流，串联时找出两电压之和等于电源电压的横线读两个电压，再算总量和各自的功率。",
    kps: ["定值电阻与小灯泡的 I–U 图象", "从图象求电阻", "串联电流相同、并联电压相同在图象上的应用", "电功率的计算 P = UI"],
    params: [
      { key: "conn", label: "连接方式", values: ["parallel", "series"], names: ["并联", "串联"] },
      { key: "R", label: "定值电阻", min: 2, max: 30, step: 1, unit: "Ω" },
      { key: "Ue", label: "灯的额定电压", min: 2.5, max: 12, step: 0.5, unit: "V" },
      { key: "Pe", label: "灯的额定功率", min: 0.5, max: 6, step: 0.25, unit: "W" },
      { key: "U", label: "电源电压", min: 1, max: 12, step: 0.5, unit: "V" } ],
    presets: [
      { name: "并联（电源 4 V）", p: { conn: "parallel", R: 10, Ue: 6, Pe: 3, U: 4 } },
      { name: "串联（电源 6 V）", p: { conn: "series", R: 10, Ue: 6, Pe: 3, U: 6 } },
      { name: "并联，灯正常发光", p: { conn: "parallel", R: 20, Ue: 2.5, Pe: 0.75, U: 2.5 } },
      { name: "串联，电阻较小", p: { conn: "series", R: 5, Ue: 6, Pe: 3, U: 8 } },
      { name: "填错的例子（并联电压超过额定电压）", p: { conn: "parallel", R: 10, Ue: 6, Pe: 3, U: 9 }, bad: true } ],
    validate(P){
      if (P.conn === "parallel" && P.U > P.Ue + 1e-9) return `并联时灯两端电压等于电源电压 ${num(P.U)} V，超过灯的额定电压 ${num(P.Ue)} V，图象只画到额定电压。请让电源电压 U 不超过 ${num(P.Ue)} V。`;
      if (P.conn === "series"){ const b = build(P); if (b.UL > P.Ue * 1.0001) return `串联时灯分到的电压约 ${num(b.UL, 1)} V，超过额定电压 ${num(P.Ue)} V。请把电源电压 U 调低，或把定值电阻 R 调大。`; }
      return null;
    },
    stepNames: ["认识图线", "由直线求R", "作线读数", "求总量", "算电功率"],
    caption(P, s){
      const b = build(P), par = P.conn === "parallel", sub_ = (a, x) => `<i>${a}</i><sub>${x}</sub>`;
      switch (s){
        case 0: return `直线是定值电阻 <i>R</i> 的 <i>I</i>–<i>U</i> 图象，<i>I</i> 与 <i>U</i> 成正比；曲线是小灯泡 L 的，电压越高灯丝温度越高、电阻越大，曲线越来越平。`;
        case 1: return `在直线上取一点读出电压和电流，<i>R</i> = <i>U</i>/<i>I</i> = <b>${num(P.R)} Ω</b>。直线上任何一点算出的都一样。`;
        case 2: return par ? `并联时两者电压相同，都等于 ${num(P.U)} V。在 <i>U</i> = ${num(P.U)} V 处作竖线，读出 ${sub_("I", "R")} = ${f2(b.IR)} A，${sub_("I", "L")} = ${f2(b.IL)} A。`
          : `串联时电流相同，要找一条横线，使它与两图线交点的电压之和等于 ${num(P.U)} V。找到 <i>I</i> = ${f2(b.I)} A。`;
        case 3: return par ? `干路电流等于各支路电流之和：<i>I</i> = ${sub_("I", "R")} + ${sub_("I", "L")} = <b>${f2(b.I)} A</b>。`
          : `读出 ${sub_("U", "R")} = ${f2(b.UR)} V，${sub_("U", "L")} = ${f2(b.UL)} V，和为 ${num(P.U)} V，正好等于电源电压，所以电路中电流 <b><i>I</i> = ${f2(b.I)} A</b>。`;
        default: return `由 <i>P</i> = <i>UI</i>：${sub_("P", "R")} = ${f2(b.PR)} W，${sub_("P", "L")} = ${f2(b.PL)} W，电路总功率 <i>P</i> = ${f2(b.PR + b.PL)} W。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { L, R } = b, par = P.conn === "parallel";
      const pl = JY.plane({ xmin: -0.05 * b.Umax, xmax: b.Umax, ymin: -0.05 * b.Imax, ymax: b.Imax, box: BOX, equal: false });
      const { sx, sy } = pl;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, "电学图象题", { size: 27, fill: "main", weight: 600, halo: false });

      // 在直线上取的读数点：尽量取刻度上的电压
      const tx = pl.tickX, uLim = Math.min(b.Umax * 0.8, b.Imax * 0.8 * R);
      const cands = [], nice = v => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
      for (let n = Math.floor(uLim / tx + 1e-9); n >= 1; n--) cands.push(n * tx);
      for (let n = Math.floor(uLim / R / pl.tickY + 1e-9); n >= 1; n--) cands.push(n * pl.tickY * R);
      const U0 = cands.filter(u => u >= uLim * 0.3).find(u => nice(u) && nice(u / R)) || cands[0] || uLim, I0 = U0 / R;
      // 哪些刻度数字让位
      const busyX = [], busyY = [];
      if (!par && s >= 2) busyY.push(sy(b.I));
      pl.grid(g, { opacity: sub(a0, 0, 0.4) });
      pl.axes(g, { opacity: sub(a0, 0, 0.4), xName: "`U`/V", yName: "`I`/A", busyX, busyY });
      // 两条图线
      const pr = sub(a0, 0.3, 0.75), pq = sub(a0, 0.5, 1);
      pl.plot(g, u => u / R, { from: 0, progress: pr, color: "main" });
      pl.plot(g, u => L.I(u), { from: 0, to: L.Ue, progress: pq, color: "alt" });
      // 灯的额定工作点（曲线画到这里为止）
      dotHollow(g, [sx(L.Ue), sy(L.Ie)], "alt", sub(a0, 0.8, 1));

      // 第 2 步：直线上取点求 R
      if (a1 > 0){
        const showIt = s === 1 ? 1 : 1 - a2, p0 = [sx(U0), sy(I0)];
        if (showIt > 0){
          const gg = S(g, "g", { opacity: showIt });
          pl.drop(gg, U0, I0, { opacity: sub(a1, 0, 0.5) });
          JY.dot(gg, p0, { r: 6 * easeOut(sub(a1, 0, 0.4)), color: "key" });
          const rt = p0[0] + 140 < BOX[2] + 20;
          T(gg, rt ? p0[0] + 12 : p0[0] - 12, p0[1] + 22, `(${f2(U0)} V, ${f2(I0)} A)`, { size: 18, fill: "key", weight: 600, anchor: rt ? "start" : "end", opacity: sub(a1, 0.3, 0.7) });
        }
      }
      // 第 3 步：作线读数
      const X0 = BOX[0], Y1 = BOX[3];
      if (a2 > 0){
        const gg = S(g, "g", {});
        if (par){
          const t = ease(sub(a2, 0, 0.45)), x = sx(P.U), ytop = BOX[1] + 6;
          S(gg, "line", { x1: x, y1: sy(0), x2: x, y2: lerp(sy(0), ytop, t), stroke: "key", "stroke-width": 2.4 });
          const pts = [[P.U, b.IR, "main", iR], [P.U, b.IL, "alt", iL]], o = sub(a2, 0.45, 0.8);
          pts.forEach(([u, i, c]) => { S(gg, "line", { x1: sx(u), y1: sy(i), x2: sx(0), y2: sy(i), stroke: c, "stroke-width": 1.8, "stroke-dasharray": "6 5", opacity: o });
            JY.dot(gg, [sx(u), sy(i)], { r: 6, color: c, opacity: o }); });
          // 标注：写在交点右侧，上下分开
          let yA = sy(b.IR), yB = sy(b.IL); const gap = 26;
          if (Math.abs(yA - yB) < gap){ const m = (yA + yB) / 2, up = yA <= yB ? -1 : 1; yA = m + up * gap / 2; yB = m - up * gap / 2; }
          const right = x + 140 < BOX[2] + 24, lx = right ? x + 12 : x - 12, an = right ? "start" : "end", dy = right ? 7 : -8;
          T(gg, lx, yA + dy, iR + " = " + f2(b.IR) + " A", { size: 19, fill: "main", weight: 600, anchor: an, opacity: sub(a2, 0.6, 1) });
          T(gg, lx, yB + dy, iL + " = " + f2(b.IL) + " A", { size: 19, fill: "alt", weight: 600, anchor: an, opacity: sub(a2, 0.6, 1) });
          T(gg, x, sy(0) + 44, "`U` = " + num(P.U) + " V", { size: 19, fill: "key", anchor: "middle", weight: 600, opacity: sub(a2, 0.2, 0.5) });
        } else {
          // 横线从下往上扫，直到两电压之和等于电源电压
          const t = s > 2 ? 1 : ease(sub(k, 0, 0.7)), Ic = b.I * t, y = sy(Ic);
          const uR = Ic * R, uL = L.U(Ic), xr = Math.max(sx(uR), sx(uL)) + 30;
          S(gg, "line", { x1: sx(0), y1: y, x2: Math.min(BOX[2], xr), y2: y, stroke: "key", "stroke-width": 2.4 });
          [[uR, "main"], [uL, "alt"]].forEach(([u, c]) => { JY.dot(gg, [sx(u), y], { r: 6, color: c }); });
          if (t < 1) T(gg, BOX[2] - 4, y - 10, sR + " + " + sL + " = " + f2(uR + uL) + " V", { size: 18, fill: "key", anchor: "end" });
          else {
            const o = sub(a2, 0.75, 1);
            [[b.UR, "main", sR], [b.UL, "alt", sL]].forEach(([u, c]) => S(gg, "line", { x1: sx(u), y1: y, x2: sx(u), y2: sy(0), stroke: c, "stroke-width": 1.8, "stroke-dasharray": "6 5", opacity: o }));
            // 电压标注写在交点上方，两点太近时一上一下
            const xa = sx(b.UR), xb = sx(b.UL), close = Math.abs(xa - xb) < 120;
            const yb = !close ? y - 14 : y - 42 > BOX[1] ? y - 42 : y + 28;
            const lab = (xx, yy, txt, c) => T(gg, clamp(xx, 150, BOX[2] - 40), yy, txt, { size: 19, fill: c, weight: 600, anchor: "middle", opacity: o });
            lab(xa, y - 14, sR + " = " + f2(b.UR) + " V", "main");
            lab(xb, yb, sL + " = " + f2(b.UL) + " V", "alt");
            T(gg, sx(0) - 9, y + 6, f2(b.I), { size: 17, fill: "key", weight: 600, anchor: "end", opacity: o });
          }
        }
      }
      // 右侧：推导
      const X = 604;
      const g0 = S(g, "g", { opacity: sub(a0, 0.3, 0.8) });
      S(g0, "rect", { x: X - 12, y: 62, width: 348, height: 116, rx: 10, fill: "soft" });
      T(g0, X, 94, (par ? "并联" : "串联") + "，电源电压 `U` = " + num(P.U) + " V", { size: 20, halo: false });
      S(g0, "line", { x1: X, y1: 120, x2: X + 26, y2: 120, stroke: "main", "stroke-width": 3.6 });
      T(g0, X + 36, 127, "直线：定值电阻 `R`", { size: 20, fill: "main", halo: false });
      S(g0, "line", { x1: X, y1: 152, x2: X + 26, y2: 152, stroke: "alt", "stroke-width": 3.6 });
      T(g0, X + 36, 159, "曲线：灯 L（" + num(P.Ue) + " V " + num(P.Pe) + " W）", { size: 20, fill: "alt", halo: false });
      if (a1 > 0) eqn(g, X, 228, ["`R` =", ["`U`", "`I`"], "=", [f2(U0) + " V", f2(I0) + " A"], "= " + num(R) + " Ω"], { opacity: a1, fill: s === 1 ? "key" : "ink" });
      if (a2 > 0){
        const c = s === 2 ? "key" : "ink", o = sub(a2, 0.5, 1);
        if (par){
          T(g, X, 280, "并联：" + sR + " = " + sL + " = " + num(P.U) + " V", { size: 20, fill: c, halo: false, opacity: o });
          T(g, X, 310, iR + " = " + f2(b.IR) + " A，" + iL + " = " + f2(b.IL) + " A", { size: 20, fill: c, halo: false, opacity: o });
        } else {
          T(g, X, 280, "串联：" + iR + " = " + iL + " = `I`", { size: 20, fill: c, halo: false, opacity: o });
          T(g, X, 310, "找 " + sR + " + " + sL + " = " + num(P.U) + " V 的横线", { size: 20, fill: c, halo: false, opacity: o });
        }
      }
      if (a3 > 0){
        const c = s === 3 ? "key" : "ink";
        if (par){
          T(g, X, 356, "`I` = " + iR + " + " + iL, { size: 21, fill: c, weight: 600, halo: false, opacity: a3 });
          T(g, X + 18, 386, "= " + f2(b.IR) + " A + " + f2(b.IL) + " A = " + f2(b.I) + " A", { size: 20, fill: c, halo: false, opacity: sub(a3, 0.3, 1) });
        } else {
          T(g, X, 356, f2(b.UR) + " V + " + f2(b.UL) + " V = " + num(P.U) + " V", { size: 21, fill: c, weight: 600, halo: false, opacity: a3 });
          T(g, X, 386, "所以 `I` = " + f2(b.I) + " A", { size: 20, fill: c, halo: false, opacity: sub(a3, 0.3, 1) });
        }
      }
      if (a4 > 0){
        const c = s === 4 ? "key" : "ink";
        T(g, X, 432, "`P`_{R} = " + sR + iR + " = " + f2(b.PR) + " W", { size: 20, fill: c, halo: false, opacity: sub(a4, 0, 0.4) });
        T(g, X, 462, "`P`_{L} = " + sL + iL + " = " + f2(b.PL) + " W", { size: 20, fill: c, halo: false, opacity: sub(a4, 0.3, 0.7) });
        T(g, X, 492, "`P` = `UI` = " + f2(b.PR + b.PL) + " W", { size: 20, fill: c, weight: 600, halo: false, opacity: sub(a4, 0.6, 1) });
      }
      // 下方结论
      const lines = [[2, par ? "并联电压相同：作竖线，读两个电流" : "串联电流相同：作横线，读两个电压", "key"], [4, "电功率 `P` = `UI`，读出的 `U`、`I` 直接代入", "ok"]];
      lines.forEach(([i, txt, c], j) => { const a = vis(s, k, i), nx = j + 1 < lines.length ? vis(s, k, lines[j + 1][0]) : 0;
        if (a > 0 && nx < 1) T(g, 480, 566, txt, { size: 24, anchor: "middle", fill: c, weight: 600, opacity: sub(a, 0.3, 1) * (1 - nx) }); });
    }
  };
  function dotHollow(g, p, c, o){ if (o > 0) JY.dot(g, p, { r: 5, hollow: true, color: c, opacity: o }); }
})());
