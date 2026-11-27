/* 动态电路分析：滑动变阻器滑片移动时，各电表示数怎样变化 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, pulse } = JY;
  const IMAXP = 2;                                                   // 变阻器允许通过的最大电流
  const XL = 70, XR = 500;
  // 串联电路
  const SY = { T: 130, B: 350, BX: 200, SW: 380, AY: 240, R1: 170, RH: 370, VY: 460 };
  // 并联电路
  const PY = { T: 130, B1: 290, B2: 440, BX: 165, A: 300, SW: 420, R1: 200, A1: 405, RH: 285, VY: 205 };
  const PX = 560;                                                    // 右侧分析栏

  function build(P){
    const par = P.type === "par", f0 = P.from / 100, f1 = P.to / 100;
    const st = f => { const R2 = f * P.Rmax;
      if (par){ const I1 = P.U / P.R1, I2 = P.U / R2; return { f, R2, I1, I2, I: I1 + I2, V: P.U }; }
      const Rt = P.R1 + R2, I = P.U / Rt, U1 = I * P.R1, U2 = I * R2; return { f, R2, Rt, I, U1, U2, V: P.type === "sR" ? U1 : U2 }; };
    return { par, s0: st(f0), s1: st(f1), st, right: f1 > f0 };
  }
  const tr = (a, b) => Math.abs(a - b) < 1e-9 ? "不变" : b > a ? "变大" : "变小";
  const trC = (a, b) => Math.abs(a - b) < 1e-9 ? "ok" : "key";
  /* ---- 电路符号 ---- */
  const line = (g, x1, y1, x2, y2, o = {}) => S(g, "line", { x1, y1, x2, y2, stroke: o.c || "ink", "stroke-width": o.w || 2.6, "stroke-linecap": "round", "stroke-dasharray": o.dash, opacity: o.op });
  const node = (g, x, y) => S(g, "circle", { cx: x, cy: y, r: 4, fill: "ink" });
  function meter(g, x, y, ch, sub1){ S(g, "circle", { cx: x, cy: y, r: 17, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
    T(g, x - (sub1 ? 3 : 0), y + 7, ch + (sub1 ? "_{" + sub1 + "}" : ""), { size: 19, anchor: "middle", weight: 600, halo: false }); }
  function battery(g, x, y, U){ line(g, x - 6, y - 18, x - 6, y + 18); line(g, x + 6, y - 9, x + 6, y + 9, { w: 5 }); T(g, x, y - 28, "`U` = " + num(U) + " V", { size: 18, anchor: "middle" }); }
  function sw(g, x, y){ node(g, x - 18, y); node(g, x + 18, y); line(g, x - 18, y, x + 16, y - 5); T(g, x, y + 28, "`S`", { size: 18, anchor: "middle" }); }
  function resistor(g, cx, y, hl){ S(g, "rect", { x: cx - 35, y: y - 11, width: 70, height: 22, fill: hl ? "keyS" : "bg", stroke: hl ? "key" : "ink", "stroke-width": 2.6 }); }
  // 滑动变阻器：接入的是左端到滑片的一段；tail 是滑片引出线连到右侧的位置
  function rheo(g, cx, y, f, hl){
    const x0 = cx - 40, xs = x0 + 80 * f, tx = cx + 60;
    S(g, "rect", { x: x0, y: y - 11, width: 80, height: 22, fill: hl ? "keyS" : "bg", stroke: hl ? "key" : "ink", "stroke-width": 2.6 });
    if (f > 0.01) S(g, "rect", { x: x0 + 2, y: y - 9, width: Math.max(0, 80 * f - 4), height: 18, fill: "mainS" });
    line(g, xs, y - 42, tx, y - 42); line(g, tx, y - 42, tx, y);
    arrow(g, xs, y - 42, xs, y - 12, "ink", 2.6, { head: 10 });
    node(g, tx, y);
    T(g, xs, y - 50, "`P`", { size: 18, anchor: "middle", weight: 600 });
    return { x0, x1: cx + 40, tx };
  }
  function series(g, P, c, s1hl){
    const Y = SY, vR = P.type === "sR";
    const vn = vR ? [SY.R1 - 62, SY.R1 + 62] : [SY.RH - 68, SY.RH + 82], vx = (vn[0] + vn[1]) / 2;
    [[XL, Y.T, Y.BX - 6, Y.T], [Y.BX + 6, Y.T, Y.SW - 18, Y.T], [Y.SW + 18, Y.T, XR, Y.T], [XR, Y.T, XR, Y.B], [XR, Y.B, SY.RH + 40, Y.B],
      [SY.RH - 40, Y.B, SY.R1 + 35, Y.B], [SY.R1 - 35, Y.B, XL, Y.B], [XL, Y.B, XL, Y.AY + 17], [XL, Y.AY - 17, XL, Y.T]].forEach(q => line(g, ...q));
    battery(g, Y.BX, Y.T, P.U); sw(g, Y.SW, Y.T);
    resistor(g, SY.R1, Y.B, s1hl && vR);
    rheo(g, SY.RH, Y.B, c.f, s1hl && !vR);
    // 电压表支路（第 2 步画成虚线：电压表相当于断路）
    const o = s1hl ? { c: "aux", dash: "7 6" } : {};
    [[vn[0], Y.B, vn[0], Y.VY], [vn[0], Y.VY, vx - 17, Y.VY], [vx + 17, Y.VY, vn[1], Y.VY], [vn[1], Y.VY, vn[1], Y.B]].forEach(q => line(g, ...q, o));
    vn.forEach(x => node(g, x, Y.B));
    meter(g, XL, Y.AY, "A"); meter(g, vx, Y.VY, "V");
    T(g, SY.R1, Y.B + 36, "`R`_{1} = " + num(P.R1) + " Ω", { size: 18, anchor: "middle" });
    T(g, SY.RH, Y.B + 36, "`R`_{2} = " + num(c.R2, 1) + " Ω", { size: 18, anchor: "middle", fill: "main" });
    // 读数
    T(g, XL + 26, Y.AY + 7, num(c.I) + " A", { size: 19, fill: "main", weight: 600 });
    T(g, vx, Y.VY + 44, num(c.V) + " V", { size: 19, anchor: "middle", fill: "key", weight: 600 });
  }
  function parallel(g, P, c, s1hl){
    const Y = PY;
    [[XL, Y.T, Y.BX - 6, Y.T], [Y.BX + 6, Y.T, Y.A - 17, Y.T], [Y.A + 17, Y.T, Y.SW - 18, Y.T], [Y.SW + 18, Y.T, XR, Y.T],
      [XL, Y.T, XL, Y.B2], [XR, Y.T, XR, Y.B2],
      [XL, Y.B1, Y.R1 - 35, Y.B1], [Y.R1 + 35, Y.B1, Y.A1 - 17, Y.B1], [Y.A1 + 17, Y.B1, XR, Y.B1],
      [XL, Y.B2, Y.RH - 40, Y.B2], [Y.RH + 40, Y.B2, XR, Y.B2]].forEach(q => line(g, ...q));
    node(g, XL, Y.B1); node(g, XR, Y.B1);
    battery(g, Y.BX, Y.T, P.U); sw(g, Y.SW, Y.T);
    resistor(g, Y.R1, Y.B1, s1hl);
    rheo(g, Y.RH, Y.B2, c.f, false);
    const vn = [Y.R1 - 70, Y.R1 + 70], o = s1hl ? { c: "aux", dash: "7 6" } : {};
    [[vn[0], Y.B1, vn[0], Y.VY], [vn[0], Y.VY, Y.R1 - 17, Y.VY], [Y.R1 + 17, Y.VY, vn[1], Y.VY], [vn[1], Y.VY, vn[1], Y.B1]].forEach(q => line(g, ...q, o));
    vn.forEach(x => node(g, x, Y.B1));
    meter(g, Y.A, Y.T, "A"); meter(g, Y.A1, Y.B1, "A", "1"); meter(g, Y.R1, Y.VY, "V");
    T(g, Y.R1, Y.B1 + 36, "`R`_{1} = " + num(P.R1) + " Ω", { size: 18, anchor: "middle" });
    T(g, Y.RH, Y.B2 + 38, "`R`_{2} = " + num(c.R2, 1) + " Ω", { size: 18, anchor: "middle", fill: "main" });
    T(g, Y.A, Y.T - 28, num(c.I) + " A", { size: 19, anchor: "middle", fill: "main", weight: 600 });
    T(g, Y.A1, Y.B1 + 44, num(c.I1) + " A", { size: 19, anchor: "middle", fill: "main", weight: 600 });
    T(g, Y.R1, Y.VY - 26, num(c.V) + " V", { size: 19, anchor: "middle", fill: "key", weight: 600 });
  }
  // 右侧分析栏的各行：[出现的步, 文字, 颜色]
  function lines(P, d){
    const a = d.s0, b = d.s1, L = [], R1 = num(P.R1), A = v => num(v) + " A", V = v => num(v) + " V", O = v => num(v, 1) + " Ω";
    if (!d.par){
      L.push([1, "A 测电路中的电流", "aux"], [1, "V 测 `R`_{" + (P.type === "sR" ? "1" : "2") + "} 两端的电压", "aux"]);
      L.push([2, "`R`_{2}：" + O(a.R2) + " → " + O(b.R2) + "（" + tr(a.R2, b.R2) + "）", "main"]);
      L.push([3, "`R`_{总}：" + O(a.Rt) + " → " + O(b.Rt) + "（" + tr(a.Rt, b.Rt) + "）", "ink"], [3, "`I` = `U`/`R`_{总}：" + A(a.I) + " → " + A(b.I), "ink"]);
      L.push([4, "A 示数" + tr(a.I, b.I), trC(a.I, b.I)]);
      if (P.type === "sR") L.push([4, "`U`_{1} = `IR`_{1}：" + V(a.U1) + " → " + V(b.U1), "ink"], [4, "V 示数" + tr(a.V, b.V), trC(a.V, b.V)]);
      else L.push([4, "`U`_{2} = `U` − `U`_{1}：" + V(a.U2) + " → " + V(b.U2), "ink"], [4, "V 示数" + tr(a.V, b.V), trC(a.V, b.V)]);
    } else {
      L.push([1, "A 测干路电流，A_{1} 测 `R`_{1} 的电流", "aux"], [1, "V 测 `R`_{1}（也是电源）两端电压", "aux"]);
      L.push([2, "`R`_{2}：" + O(a.R2) + " → " + O(b.R2) + "（" + tr(a.R2, b.R2) + "）", "main"]);
      L.push([3, "`I`_{1} = `U`/`R`_{1} = " + A(b.I1) + "，不变", "ink"], [3, "`I`_{2} = `U`/`R`_{2}：" + A(a.I2) + " → " + A(b.I2), "ink"]);
      L.push([4, "V 示数不变，A_{1} 示数不变", "ok"], [4, "`I` = `I`_{1} + `I`_{2}：" + A(a.I) + " → " + A(b.I), "ink"], [4, "A 示数" + tr(a.I, b.I), trC(a.I, b.I)]);
    }
    return L;
  }

  return {
    id: "phys-elec-dynamic", subject: "物理", module: "欧姆定律", title: "动态电路分析",
    desc: "滑动变阻器滑片从 from 移到 to（百分比，从左端算，接入的是左段），按欧姆定律算出各电表示数并分析变大、变小还是不变。三种电路：串联电压表测定值电阻、串联电压表测变阻器、并联变阻器在一条支路。",
    kps: ["动态电路分析", "欧姆定律的应用", "串联电路的分压", "并联电路的电流规律", "电压表与电流表示数之比"],
    params: [
      { key: "type", label: "电路类型", values: ["sR", "sP", "par"], names: ["串联：电压表测定值电阻", "串联：电压表测滑动变阻器", "并联：变阻器在一条支路"] },
      { key: "U", label: "电源电压", min: 3, max: 9, step: 1.5, unit: "V" },
      { key: "R1", label: "定值电阻 R₁", min: 5, max: 20, step: 5, unit: "Ω" },
      { key: "Rmax", label: "变阻器最大阻值", min: 10, max: 50, step: 10, unit: "Ω" },
      { key: "from", label: "滑片起点（离左端）", min: 0, max: 100, step: 5, unit: "%" },
      { key: "to", label: "滑片终点（离左端）", min: 0, max: 100, step: 5, unit: "%" } ],
    presets: [
      { name: "串联，测定值电阻，滑片右移", p: { type: "sR", U: 6, R1: 10, Rmax: 20, from: 25, to: 75 } },
      { name: "串联，测变阻器，滑片右移", p: { type: "sP", U: 6, R1: 10, Rmax: 20, from: 25, to: 75 } },
      { name: "并联，滑片右移", p: { type: "par", U: 6, R1: 10, Rmax: 20, from: 50, to: 100 } },
      { name: "串联，测定值电阻，滑片左移到底", p: { type: "sR", U: 4.5, R1: 5, Rmax: 50, from: 60, to: 0 } },
      { name: "并联，滑片左移", p: { type: "par", U: 3, R1: 5, Rmax: 30, from: 90, to: 30 } },
      { name: "填错的例子（并联时滑片移到最左端）", p: { type: "par", U: 6, R1: 10, Rmax: 20, from: 50, to: 0 }, bad: true } ],
    validate(P){
      if (P.from === P.to) return `滑片起点和终点都是 ${num(P.to)}%，没有移动。请让 from 和 to 不同。`;
      if (P.type === "par"){ const r = Math.min(P.from, P.to) / 100 * P.Rmax;
        if (r < 1e-9) return "并联时滑片移到最左端，变阻器接入电阻为 0，会把电源短路。请让 from、to 都大于 0。";
        if (P.U / r > IMAXP) return `并联时变阻器只接入 ${num(r, 1)} Ω，它的支路电流 ${num(P.U / r)} A 超过 ${IMAXP} A。请把 from、to 调大，或降低电源电压。`; }
      return null;
    },
    stepNames: ["认识电路", "看清电表", "滑片移动", "电阻与电流", "电表示数", "结论"],
    caption(P, s){
      const d = build(P), a = d.s0, b = d.s1, dir = d.right ? "右" : "左", R2t = tr(a.R2, b.R2);
      const kind = d.par ? `<i>R</i><sub>1</sub> 与变阻器 <i>R</i><sub>2</sub> <b>并联</b>` : `<i>R</i><sub>1</sub> 与变阻器 <i>R</i><sub>2</sub> <b>串联</b>`;
      switch (s){
        case 0: return `电源电压 ${num(P.U)} V，${kind}。变阻器接入的是滑片左边的一段，滑片向右移，接入电阻变大。`;
        case 1: return d.par ? `电流表看成导线、电压表看成断路：A 在干路，A<sub>1</sub> 与 <i>R</i><sub>1</sub> 串联，V 并联在 <i>R</i><sub>1</sub> 两端（也等于电源电压）。`
          : `电流表看成导线、电压表看成断路：这是串联电路，A 测电路中的电流，V 并联在 <i>R</i><sub>${P.type === "sR" ? 1 : 2}</sub> 两端。`;
        case 2: return `滑片从 ${num(P.from)}% 处向${dir}移到 ${num(P.to)}% 处，变阻器接入的电阻 <i>R</i><sub>2</sub> 由 ${num(a.R2, 1)} Ω ${R2t}为 <b>${num(b.R2, 1)} Ω</b>。`;
        case 3: return d.par ? `并联各支路互不影响：<i>R</i><sub>1</sub> 支路电流不变；<i>R</i><sub>2</sub> ${R2t}，它的支路电流 <i>I</i><sub>2</sub> = <i>U</i>/<i>R</i><sub>2</sub> <b>${tr(a.I2, b.I2)}</b>。`
          : `总电阻 <i>R</i><sub>总</sub> = <i>R</i><sub>1</sub> + <i>R</i><sub>2</sub> ${tr(a.Rt, b.Rt)}，电源电压不变，电流 <i>I</i> = <i>U</i>/<i>R</i><sub>总</sub> <b>${tr(a.I, b.I)}</b>。`;
        case 4: return d.par ? `V 示数等于电源电压，不变；A<sub>1</sub> 不变；干路电流 <i>I</i> = <i>I</i><sub>1</sub> + <i>I</i><sub>2</sub>，所以 A 示数<b>${tr(a.I, b.I)}</b>。`
          : P.type === "sR" ? `<i>R</i><sub>1</sub> 不变，<i>U</i><sub>1</sub> = <i>IR</i><sub>1</sub> 随电流${tr(a.I, b.I)}，所以 V 示数<b>${tr(a.V, b.V)}</b>。`
          : `<i>U</i><sub>2</sub> = <i>U</i> − <i>IR</i><sub>1</sub>，电流${tr(a.I, b.I)}，<i>U</i><sub>1</sub> ${tr(a.U1, b.U1)}，所以 V 示数<b>${tr(a.V, b.V)}</b>（串联分压，电阻大的分得多）。`;
        default: return d.par ? `结论：A 示数${tr(a.I, b.I)}，A<sub>1</sub>、V 示数不变；V 与 A<sub>1</sub> 示数之比等于 <i>R</i><sub>1</sub>，<b>不变</b>。`
          : P.type === "sR" ? `结论：A 示数${tr(a.I, b.I)}，V 示数${tr(a.V, b.V)}；V 与 A 示数之比等于 <i>R</i><sub>1</sub> = ${num(P.R1)} Ω，<b>不变</b>。`
          : `结论：A 示数${tr(a.I, b.I)}，V 示数${tr(a.V, b.V)}；V 与 A 示数之比等于 <i>R</i><sub>2</sub>，<b>${tr(a.R2, b.R2)}</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P);
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a5 = vis(s, k, 5);
      const c = s < 2 ? d.s0 : d.st(lerp(d.s0.f, d.s1.f, ease(a2)));
      T(g, 24, 38, "动态电路分析", { size: 27, fill: "main", weight: 600, halo: false });
      const gc = S(g, "g", { opacity: easeOut(a0) });
      if (d.par) parallel(gc, P, c, s === 1); else series(gc, P, c, s === 1);
      if (s === 2){ const y = d.par ? PY.B2 : SY.B, cx = d.par ? PY.RH : SY.RH; pulse(g, [cx - 40 + 80 * c.f, y - 42], sub(a2, 0.75, 1), "key", 10); }

      // 右侧分析栏
      S(g, "rect", { x: PX - 14, y: 62, width: 950 - PX, height: d.par ? 380 : 380, rx: 12, fill: "soft", opacity: easeOut(a1) });
      T(g, PX, 96, "分析", { size: 20, fill: "aux", weight: 600, halo: false, opacity: easeOut(a1) });
      let y = 134, last = 0;
      lines(P, d).forEach(([st, txt, col]) => { const o = vis(s, k, st); if (st !== last && last) y += 10; last = st;
        if (o > 0) T(g, PX, y, txt, { size: 19, fill: col, weight: col === "key" || col === "ok" ? 600 : 400, halo: false, opacity: easeOut(o) });
        y += 33; });

      // 结论
      if (a5 > 0){
        const a = d.s0, b = d.s1, gg = S(g, "g", { opacity: easeOut(a5) });
        const t1 = d.par ? "A 示数" + tr(a.I, b.I) + "，A_{1}、V 示数不变" : "A 示数" + tr(a.I, b.I) + "，V 示数" + tr(a.V, b.V);
        const t2 = d.par ? "V 与 A_{1} 示数之比 = `R`_{1}，不变" : P.type === "sR" ? "V 与 A 示数之比 = `R`_{1}，不变" : "V 与 A 示数之比 = `R`_{2}，" + tr(a.R2, b.R2);
        S(gg, "rect", { x: PX - 14, y: 458, width: 950 - PX, height: 112, rx: 12, fill: "okS", stroke: "ok", "stroke-width": 2.5 });
        T(gg, PX + 4, 500, t1, { size: 22, fill: "ok", weight: 600, halo: false });
        T(gg, PX + 4, 542, t2, { size: 22, fill: "ok", weight: 600, halo: false });
      }
    }
  };
})());
