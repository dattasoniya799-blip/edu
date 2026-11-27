/* 额定功率与实际功率：由铭牌求电阻，再求实际功率，亮度按实际功率画；也可比较两灯串联、并联时谁更亮 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, num } = JY;
  const LR = 24, BURN = 1.5;                                     // 灯的符号半径；实际电压超过额定电压 1.5 倍按烧坏处理
  // 有效数字适中的写法
  const fm = x => { const a = Math.abs(x); return a >= 100 ? num(x, 1) : a >= 1 ? num(x, 2) : a >= 0.01 ? num(x, 3) : num(x, 4); };
  const plate = (u, p) => `${num(u)} V ${num(p)} W`;

  function build(P){
    const two = P.mode !== "single";
    const L = [{ Ue: P.Ue, Pe: P.Pe }];
    if (two) L.push({ Ue: P.Ue2 == null ? P.Ue : P.Ue2, Pe: P.Pe2 == null ? P.Pe : P.Pe2 });
    L.forEach(l => { l.R = l.Ue * l.Ue / l.Pe; });
    let I = null;
    if (P.mode === "series"){ I = P.U / (L[0].R + L[1].R); L.forEach(l => { l.U = I * l.R; l.P = I * I * l.R; }); }
    else L.forEach(l => { l.U = P.U; l.P = P.U * P.U / l.R; });
    L.forEach(l => { l.ratio = l.U / l.Ue; });
    const burnt = !two && L[0].ratio > BURN;
    const Pmax = Math.max(...L.map(l => l.P));
    return { two, L, I, burnt, Pmax };
  }
  // 灯的位置、导线、两个接线柱
  function layout(mode){
    if (mode === "single") return { lamps: [[230, 175]], wires: [[[206, 175], [100, 175], [100, 330], [192, 330]], [[254, 175], [360, 175], [360, 330], [268, 330]]],
      terms: [[200, 330], [260, 330]], labels: [[230, 262]], uy: 368 };
    if (mode === "series") return { lamps: [[170, 175], [330, 175]], wires: [[[146, 175], [90, 175], [90, 330], [212, 330]], [[194, 175], [306, 175]], [[354, 175], [410, 175], [410, 330], [288, 330]]],
      terms: [[220, 330], [280, 330]], labels: [[170, 262], [330, 262]], uy: 368 };
    return { lamps: [[250, 118], [250, 236]], wires: [[[226, 118], [90, 118], [90, 330], [212, 330]], [[274, 118], [410, 118], [410, 330], [288, 330]], [[226, 236], [90, 236]], [[274, 236], [410, 236]]],
      terms: [[220, 330], [280, 330]], labels: [[164, 124], [164, 242]], dots: [[90, 236], [410, 236]], uy: 368 };
  }
  function part(pts, t){
    if (t >= 1) return pts; if (t <= 0) return [pts[0]];
    let L = 0; const ls = []; for (let i = 1; i < pts.length; i++){ const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); ls.push(l); L += l; }
    let need = L * t; const out = [pts[0]];
    for (let i = 1; i < pts.length; i++){ if (need >= ls[i - 1]){ out.push(pts[i]); need -= ls[i - 1]; } else { const r = need / ls[i - 1]; out.push([lerp(pts[i - 1][0], pts[i][0], r), lerp(pts[i - 1][1], pts[i][1], r)]); break; } }
    return out;
  }
  const glowR = b => LR + 6 + 26 * b;
  function glow(g, c, b, opacity){
    if (b <= 0 || opacity <= 0) return;
    const gg = S(g, "g", { opacity });
    S(gg, "circle", { cx: c[0], cy: c[1], r: LR + 4 + 12 * b, fill: "keyS" });
    for (let i = 0; i < 12; i++){ const a = i * Math.PI / 6 + Math.PI / 12, r0 = LR + 7, r1 = glowR(b);
      S(gg, "line", { x1: c[0] + Math.cos(a) * r0, y1: c[1] + Math.sin(a) * r0, x2: c[0] + Math.cos(a) * r1, y2: c[1] + Math.sin(a) * r1, stroke: "key", "stroke-width": 2.6, "stroke-linecap": "round" }); }
  }
  function lamp(g, c, lit, opacity, broken){
    const gg = S(g, "g", { opacity }), d = LR * 0.707;
    S(gg, "circle", { cx: c[0], cy: c[1], r: LR, fill: lit ? "keyS" : "bg", stroke: "ink", "stroke-width": 2.6 });
    if (!broken){
      S(gg, "line", { x1: c[0] - d, y1: c[1] - d, x2: c[0] + d, y2: c[1] + d, stroke: "ink", "stroke-width": 2.2 });
      S(gg, "line", { x1: c[0] - d, y1: c[1] + d, x2: c[0] + d, y2: c[1] - d, stroke: "ink", "stroke-width": 2.2 });
    } else {      // 烧断：叉在中间断开
      const q = 0.3;
      [[-1, -1], [1, 1], [-1, 1], [1, -1]].forEach(([sx, sy]) => S(gg, "line", { x1: c[0] + sx * d, y1: c[1] + sy * d, x2: c[0] + sx * d * q, y2: c[1] + sy * d * q, stroke: "ink", "stroke-width": 2.2 }));
    }
  }
  /* 一行式子：parts 里字符串直接写，[分子, 分母] 写成竖式分数。返回宽度 */
  function eqn(g, x, y, parts, o = {}){
    const size = o.size || 22, fill = o.fill || "ink", gg = S(g, "g", { opacity: o.opacity }); let cx = x;
    for (const p of parts){
      if (typeof p === "string"){ const t = T(gg, cx, y, p, { size, fill, halo: false, weight: o.weight }); cx += t.getComputedTextLength() + 7; }
      else { const fg = S(gg, "g", {}); const w = JY.fracT(fg, 0, y - size * 0.32, p[0], p[1], { size: size * 0.86, fill, halo: false, weight: o.weight }); fg.setAttribute("transform", `translate(${cx + w / 2} 0)`); cx += w + 7; }
    }
    return cx - x;
  }
  const nm = (i, two) => two ? "L_{" + (i + 1) + "}" : "L";
  const nmH = (i, two) => two ? `L<sub>${i + 1}</sub>` : "L";

  return {
    id: "phys-elec-power", subject: "物理", module: "电功率", title: "额定功率与实际功率",
    desc: "给出灯泡铭牌（额定电压、额定功率）和实际电压，求电阻和实际功率，灯的亮度按实际功率画，电压过高会烧坏；也可把两个不同的灯串联或并联，比较谁更亮。",
    kps: ["额定电压与额定功率", "实际功率的计算 P实 = U实²/R", "灯泡亮度由实际功率决定", "串联、并联电路中两灯亮度的比较"],
    params: [
      { key: "mode", label: "情形", values: ["single", "series", "parallel"], names: ["一个灯", "两灯串联", "两灯并联"] },
      { key: "Ue", label: "L₁ 额定电压", min: 1.5, max: 220, step: 0.5, unit: "V" },
      { key: "Pe", label: "L₁ 额定功率", min: 0.1, max: 100, step: 0.1, unit: "W" },
      { key: "U", label: "实际电压（两灯时为电源电压）", min: 0.5, max: 240, step: 0.5, unit: "V" },
      { key: "Ue2", label: "L₂ 额定电压（两灯时填）", min: 1.5, max: 220, step: 0.5, unit: "V", optional: true },
      { key: "Pe2", label: "L₂ 额定功率（两灯时填）", min: 0.1, max: 100, step: 0.1, unit: "W", optional: true } ],
    presets: [
      { name: "6 V 3 W 的灯接在 3 V 下", p: { mode: "single", Ue: 6, Pe: 3, U: 3 } },
      { name: "220 V 40 W 正常发光", p: { mode: "single", Ue: 220, Pe: 40, U: 220 } },
      { name: "电压过高，灯被烧坏", p: { mode: "single", Ue: 2.5, Pe: 0.75, U: 6 } },
      { name: "两灯串联谁更亮", p: { mode: "series", Ue: 6, Pe: 3, Ue2: 6, Pe2: 6, U: 6 } },
      { name: "两灯并联谁更亮", p: { mode: "parallel", Ue: 6, Pe: 3, Ue2: 6, Pe2: 6, U: 6 } },
      { name: "填错的例子（串联电压太高）", p: { mode: "series", Ue: 2.5, Pe: 0.75, Ue2: 6, Pe2: 3, U: 20 }, bad: true } ],
    validate(P){
      if (P.mode === "single") return null;
      if (P.Ue2 == null || P.Pe2 == null) return "两灯串联或并联时，还要给出 L₂ 的额定电压 Ue2 和额定功率 Pe2。";
      const { L } = build(P);
      for (let i = 0; i < 2; i++) if (L[i].ratio > BURN) return `L${i === 0 ? "₁" : "₂"} 两端的实际电压是 ${fm(L[i].U)} V，超过它额定电压 ${num(L[i].Ue)} V 的 1.5 倍，灯会烧坏，没法比较亮度。请把电源电压 U 调低。`;
      return null;
    },
    stepNames: ["看铭牌", "求电阻", "求实际功率", "比较亮度", "得出结论"],
    caption(P, s){
      const { two, L, I, burnt } = build(P), Ui = "<i>U</i>", Pi = "<i>P</i>", Ri = "<i>R</i>";
      const Pe = `${Pi}<sub>额</sub>`, Ue = `${Ui}<sub>额</sub>`, Ps = `${Pi}<sub>实</sub>`, Us = `${Ui}<sub>实</sub>`;
      if (!two){
        const l = L[0], eq = Math.abs(l.U - l.Ue) < 1e-9, lo = l.U < l.Ue;
        switch (s){
          case 0: return `铭牌“${plate(l.Ue, l.Pe)}”：灯正常发光时的电压是<b>额定电压</b> ${num(l.Ue)} V，功率是<b>额定功率</b> ${num(l.Pe)} W。现在把它接在 ${num(P.U)} V 的电路中。`;
          case 1: return `灯丝电阻看作不变。由 ${Pi} = ${Ui}²/${Ri} 得 ${Ri} = ${Ue}²/${Pe} = <b>${fm(l.R)} Ω</b>。`;
          case 2: return `实际功率 ${Ps} = ${Us}²/${Ri} = <b>${fm(l.P)} W</b>。电阻不变时，功率与电压的平方成正比。`;
          case 3: return `灯的亮度由<b>实际功率</b>决定。${Ps} = ${fm(l.P)} W ${eq ? "= " + Pe + "，灯<b>正常发光</b>" : lo ? "&lt; " + Pe + "，灯比正常发光时<b>暗</b>" : "&gt; " + Pe + "，灯比正常发光时<b>亮</b>"}。`;
          default: return burnt ? `${Us} 是 ${Ue} 的 ${num(l.ratio, 1)} 倍，实际功率远超额定功率，<b>灯丝烧断</b>，灯不再发光。所以 ${Us} 不能比 ${Ue} 高太多。`
            : `${Us} &lt; ${Ue} 时 ${Ps} &lt; ${Pe}，灯较暗；${Us} = ${Ue} 时正常发光；${Us} &gt; ${Ue} 时 ${Ps} &gt; ${Pe}，灯较亮，<b>容易烧坏</b>。`;
        }
      }
      const ser = P.mode === "series", big = L[0].P > L[1].P * 1.0001 ? 0 : L[1].P > L[0].P * 1.0001 ? 1 : -1;
      switch (s){
        case 0: return `L<sub>1</sub>“${plate(L[0].Ue, L[0].Pe)}”和 L<sub>2</sub>“${plate(L[1].Ue, L[1].Pe)}”<b>${ser ? "串联" : "并联"}</b>后接在 ${num(P.U)} V 的电路中。哪个灯更亮？`;
        case 1: return `先由 ${Ri} = ${Ue}²/${Pe} 求两灯电阻：${Ri}<sub>1</sub> = ${fm(L[0].R)} Ω，${Ri}<sub>2</sub> = ${fm(L[1].R)} Ω。`;
        case 2: return ser ? `串联电流相同：<i>I</i> = ${fm(I)} A。${Pi}<sub>1</sub> = <i>I</i>²${Ri}<sub>1</sub> = ${fm(L[0].P)} W，${Pi}<sub>2</sub> = <i>I</i>²${Ri}<sub>2</sub> = ${fm(L[1].P)} W。`
          : `并联电压相同，都是 ${num(P.U)} V：${Pi}<sub>1</sub> = ${Ui}²/${Ri}<sub>1</sub> = ${fm(L[0].P)} W，${Pi}<sub>2</sub> = ${Ui}²/${Ri}<sub>2</sub> = ${fm(L[1].P)} W。`;
        case 3: { if (big < 0) return `亮度由实际功率决定。两灯实际功率相等，<b>一样亮</b>。`;
          const lowRated = L[big].Pe < L[1 - big].Pe;
          return `亮度由<b>实际功率</b>决定：${Pi}<sub>${big + 1}</sub> &gt; ${Pi}<sub>${2 - big}</sub>，<b>L<sub>${big + 1}</sub> 更亮</b>。${lowRated ? "额定功率小的灯反而更亮。" : ""}`; }
        default: if (big < 0) return `两灯${ser ? "电流" : "电压"}相同、电阻相等，实际功率相等，<b>一样亮</b>。一般地，${ser ? "串联时电阻大的灯更亮" : "并联时电阻小的灯更亮"}。`;
          return ser ? `串联时电流相同，由 ${Pi} = <i>I</i>²${Ri}，<b>电阻大的灯实际功率大，更亮</b>。` : `并联时电压相同，由 ${Pi} = ${Ui}²/${Ri}，<b>电阻小的灯实际功率大，更亮</b>。`;
      }
    },
    draw(g, P, s, k){
      const { two, L, I, burnt, Pmax } = build(P), lay = layout(P.mode), ser = P.mode === "series";
      T(g, 24, 38, "额定功率与实际功率", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const comp = sub(a0, 0.3, 0.8);
      // 亮度：单灯相对额定功率（正常发光 b = 1），两灯相对较亮的那个
      const bOf = l => { const b = !two ? l.P / l.Pe : l.P / Pmax; return b < 0.03 ? 0 : clamp(b, 0.12, 1.3); };   // 亮度与实际功率成正比；功率太小看不出发光
      const off = burnt ? sub(a4, 0, 0.4) : 0;
      lay.lamps.forEach((c, i) => glow(g, c, bOf(L[i]), easeOut(a3) * (1 - off)));
      if (!two && a3 > 0){   // 正常发光时的亮度范围（虚线圈），作对照
        S(g, "circle", { cx: lay.lamps[0][0], cy: lay.lamps[0][1], r: glowR(1), fill: "none", stroke: "aux", "stroke-width": 2, "stroke-dasharray": "6 6", opacity: a3 });
      }
      // 导线与接线柱
      const wp = ease(sub(a0, 0, 0.6));
      lay.wires.forEach(w => JY.poly(g, part(w, wp), { close: false, stroke: "ink", width: 2.6 }));
      (lay.dots || []).forEach(d => S(g, "circle", { cx: d[0], cy: d[1], r: 4, fill: "ink", opacity: comp }));
      lay.terms.forEach(t => S(g, "circle", { cx: t[0], cy: t[1], r: 6, fill: "bg", stroke: "ink", "stroke-width": 2.4, opacity: comp }));
      lay.lamps.forEach((c, i) => lamp(g, c, a3 > 0.5 && bOf(L[i]) > 0 && !(burnt && a4 > 0.4), comp, burnt && a4 > 0.4));
      lay.lamps.forEach((c, i) => { const lb = lay.labels[i];
        const t = two ? nm(i, true) : burnt && a4 > 0.4 ? "L（灯丝烧断）" : "L";
        T(g, lb[0], lb[1] + 7, t, { size: 21, anchor: "middle", fill: burnt && a4 > 0.4 ? "key" : "ink", weight: burnt && a4 > 0.4 ? 600 : 400, opacity: comp }); });
      T(g, 240, lay.uy, (two ? "`U` = " : "`U`_{实} = ") + num(P.U) + " V", { size: 21, anchor: "middle", opacity: comp });
      if (!two && a3 > 0) T(g, 230, 100, "虚线圈：正常发光时的亮度", { size: 16, fill: "aux", anchor: "middle", opacity: a3 });

      // 右侧推导
      const X = 492;
      if (!two){
        const l = L[0];
        const g0 = S(g, "g", { opacity: sub(a0, 0.4, 1) });
        S(g0, "rect", { x: X - 12, y: 66, width: 448, height: 126, rx: 10, fill: "soft" });
        T(g0, X, 100, "铭牌：" + plate(l.Ue, l.Pe), { size: 23, weight: 600, fill: "main", halo: false });
        T(g0, X, 138, "`U`_{额} = " + num(l.Ue) + " V（正常发光时的电压）", { size: 20, halo: false });
        T(g0, X, 172, "`P`_{额} = " + num(l.Pe) + " W（正常发光时的功率）", { size: 20, halo: false });
        if (a1 > 0) eqn(g, X, 248, ["`R` =", ["`U`_{额}^{2}", "`P`_{额}"], "=", ["(" + num(l.Ue) + " V)^{2}", num(l.Pe) + " W"], "= " + fm(l.R) + " Ω"], { opacity: a1, fill: s === 1 ? "key" : "ink" });
        if (a2 > 0) eqn(g, X, 322, ["`P`_{实} =", ["`U`_{实}^{2}", "`R`"], "=", ["(" + num(P.U) + " V)^{2}", fm(l.R) + " Ω"], "= " + fm(l.P) + " W"], { opacity: a2, fill: s === 2 ? "key" : "ink" });
        if (a4 > 0){   // 三种情况
          const tg = S(g, "g", { opacity: a4 }), y0 = 372, row = l.U < l.Ue - 1e-9 ? 0 : l.U > l.Ue + 1e-9 ? 2 : 1;
          S(tg, "rect", { x: X - 12, y: y0, width: 448, height: 122, rx: 10, fill: "soft" });
          const rows = [["`U`_{实} < `U`_{额}", "`P`_{实} < `P`_{额}", "较暗"], ["`U`_{实} = `U`_{额}", "`P`_{实} = `P`_{额}", "正常发光"], ["`U`_{实} > `U`_{额}", "`P`_{实} > `P`_{额}", "较亮，易烧坏"]];
          rows.forEach((r, i) => { const y = y0 + 32 + i * 37, on = i === row;
            if (on) S(tg, "rect", { x: X - 6, y: y - 25, width: 436, height: 34, rx: 6, fill: "keyS" });
            r.forEach((t, j) => T(tg, X + [0, 140, 282][j], y, t, { size: 20, fill: on ? "key" : "ink", weight: on ? 600 : 400, halo: false })); });
        }
      } else {
        const g0 = S(g, "g", { opacity: sub(a0, 0.4, 1) });
        S(g0, "rect", { x: X - 12, y: 66, width: 448, height: 126, rx: 10, fill: "soft" });
        T(g0, X, 100, "L_{1}：" + plate(L[0].Ue, L[0].Pe), { size: 22, weight: 600, fill: "main", halo: false });
        T(g0, X, 136, "L_{2}：" + plate(L[1].Ue, L[1].Pe), { size: 22, weight: 600, fill: "main", halo: false });
        T(g0, X, 172, (ser ? "串联" : "并联") + "，电源电压 `U` = " + num(P.U) + " V", { size: 20, halo: false });
        if (a1 > 0) [0, 1].forEach(i => eqn(g, X, 238 + i * 58, ["`R`_{" + (i + 1) + "} =", ["(" + num(L[i].Ue) + " V)^{2}", num(L[i].Pe) + " W"], "= " + fm(L[i].R) + " Ω"], { opacity: sub(a1, i * 0.3, 0.7 + i * 0.3), fill: s === 1 ? "key" : "ink" }));
        if (a2 > 0){
          const c = s === 2 ? "key" : "ink";
          if (ser){
            eqn(g, X, 368, ["`I` =", ["`U`", "`R`_{1} + `R`_{2}"], "=", [num(P.U) + " V", fm(L[0].R + L[1].R) + " Ω"], "= " + fm(I) + " A"], { opacity: sub(a2, 0, 0.4), fill: c, size: 21 });
            [0, 1].forEach(i => T(g, X, 418 + i * 34, "`P`_{" + (i + 1) + "} = `I`^{2}`R`_{" + (i + 1) + "} = " + fm(L[i].P) + " W", { size: 21, fill: c, halo: false, opacity: sub(a2, 0.35 + i * 0.3, 0.65 + i * 0.3) }));
          } else [0, 1].forEach(i => eqn(g, X, 368 + i * 58, ["`P`_{" + (i + 1) + "} =", ["`U`^{2}", "`R`_{" + (i + 1) + "}"], "=", ["(" + num(P.U) + " V)^{2}", fm(L[i].R) + " Ω"], "= " + fm(L[i].P) + " W"], { opacity: sub(a2, i * 0.4, 0.6 + i * 0.4), fill: c, size: 21 }));
        }
      }

      // 左下：功率条（长度按功率）
      if (a3 > 0){
        const bars = two ? [["`P`_{1}", L[0].P, "main"], ["`P`_{2}", L[1].P, "alt"]] : [["`P`_{额}", L[0].Pe, "aux"], ["`P`_{实}", L[0].P, "key"]];
        const M = Math.max(bars[0][1], bars[1][1]), bx = 96, BW = 240, bg = S(g, "g", { opacity: clamp(a3 * 2, 0, 1) });
        bars.forEach(([name, v, c], i) => { const y = 410 + i * 46, w = Math.max(3, BW * v / M) * easeOut(a3);
          T(bg, bx - 12, y + 7, name, { size: 21, anchor: "end", halo: false });
          S(bg, "rect", { x: bx, y: y - 13, width: w, height: 26, rx: 4, fill: c });
          T(bg, bx + w + 10, y + 7, fm(v) + " W", { size: 19, fill: c === "aux" ? "ink" : c, weight: 600, halo: false }); });
      }

      // 下方结论（后一句出现时前一句淡出）
      const lines = [];
      if (!two){
        const l = L[0], eq = Math.abs(l.U - l.Ue) < 1e-9, lo = l.U < l.Ue;
        lines.push([3, eq ? "`P`_{实} = `P`_{额}，灯正常发光" : lo ? "`P`_{实} < `P`_{额}，灯比正常发光暗" : "`P`_{实} > `P`_{额}，灯比正常发光亮", "key"]);
        lines.push([4, burnt ? "`U`_{实} 远高于 `U`_{额}，灯丝烧断" : "灯的亮度由实际功率决定", burnt ? "key" : "ok"]);
      } else {
        const big = L[0].P > L[1].P * 1.0001 ? 0 : L[1].P > L[0].P * 1.0001 ? 1 : -1;
        lines.push([3, big < 0 ? "`P`_{1} = `P`_{2}，两灯一样亮" : `\`P\`_{${big + 1}} > \`P\`_{${2 - big}}，L_{${big + 1}} 更亮`, "key"]);
        lines.push([4, big < 0 ? "两灯电阻相等，一样亮" : ser ? "串联：电阻大的灯更亮" : "并联：电阻小的灯更亮", "ok"]);
      }
      lines.forEach(([i, txt, c], j) => { const a = vis(s, k, i), nx = j + 1 < lines.length ? vis(s, k, lines[j + 1][0]) : 0;
        if (a > 0 && nx < 1) T(g, 480, 560, txt, { size: 26, anchor: "middle", fill: c, weight: 600, opacity: sub(a, 0.3, 1) * (1 - nx) }); });
    }
  };
})());
