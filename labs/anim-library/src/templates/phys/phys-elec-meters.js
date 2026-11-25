/* 电流表和电压表：表盘、量程与分度值、接法、读数、能否直接接在电源两极 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, num, geo, pulse } = JY;
  const PV = [300, 440], R = 245, A0 = -140, A1 = -40;        // 表盘：指针转轴、刻度半径、0 和满偏的角度（屏幕角）
  const ang = f => geo.rad(A0 + (A1 - A0) * f);
  const at = (r, f) => [PV[0] + r * Math.cos(ang(f)), PV[1] + r * Math.sin(ang(f))];
  const KX = [200, 300, 400], KY = 532;                         // 三个接线柱

  function build(P){
    const isA = P.meter === "A", small = P.range === "small";
    const unit = isA ? "A" : "V", lab = isA ? ["−", "0.6", "3"] : ["−", "3", "15"];
    const full = isA ? (small ? 0.6 : 3) : (small ? 3 : 15);
    const div = full / 30, big = full / 3;
    // 外圈（上排）数字 0~3；内圈（下排）是另一个量程
    const outerIs3 = true, innerFull = isA ? 0.6 : 15, useOuter = full === 3;
    const n = P.value / div, exact = Math.abs(n - Math.round(n)) < 1e-6, f = P.value / full;
    return { isA, small, unit, lab, full, div, big, innerFull, useOuter, n, exact, f, ki: small ? 1 : 2, name: isA ? "电流表" : "电压表" };
  }

  /* ---------- 电路图符号 ---------- */
  const HALF = { bat: 5, bulb: 14, A: 17, V: 17 };
  function dsym(g, t, c, o = {}){
    const col = o.color || "ink", gg = S(g, "g", { opacity: o.opacity, transform: `translate(${c[0]} ${c[1]})` });
    if (t === "bat"){
      S(gg, "rect", { x: -4, y: -3, width: 8, height: 6, fill: "bg" });
      S(gg, "line", { x1: 5, y1: -17, x2: 5, y2: 17, stroke: col, "stroke-width": 2.6 });
      S(gg, "line", { x1: -5, y1: -9, x2: -5, y2: 9, stroke: col, "stroke-width": 6 });
    } else if (t === "bulb"){
      S(gg, "circle", { cx: 0, cy: 0, r: 14, fill: "bg", stroke: col, "stroke-width": 2.6 });
      S(gg, "line", { x1: -9.9, y1: -9.9, x2: 9.9, y2: 9.9, stroke: col, "stroke-width": 2.2 });
      S(gg, "line", { x1: -9.9, y1: 9.9, x2: 9.9, y2: -9.9, stroke: col, "stroke-width": 2.2 });
    } else {
      S(gg, "circle", { cx: 0, cy: 0, r: 17, fill: "bg", stroke: col, "stroke-width": 2.6 });
      T(gg, 0, 7, t, { size: 21, anchor: "middle", fill: col, halo: false, weight: 600 });
    }
  }
  const pline = (g, pts, o = {}) => S(g, "polyline", { points: pts.map(p => p.join(",")).join(" "), fill: "none", stroke: o.color || "ink", "stroke-width": 2.6, "stroke-linejoin": "round", opacity: o.opacity });
  function head(g, p, u, color = "key", s = 8){
    const v = [-u[1], u[0]], tip = geo.add(p, geo.mul(u, s)), b = geo.sub(p, geo.mul(u, s * 0.6));
    S(g, "polygon", { points: [tip, geo.add(b, geo.mul(v, s * 0.75)), geo.add(b, geo.mul(v, -s * 0.75))].map(q => q.join(",")).join(" "), fill: color });
  }
  /* 被测电路：电流表与灯串联 / 电压表与灯并联 */
  function circuitUse(g, d, op){
    const gg = S(g, "g", { opacity: op });
    if (d.isA){
      pline(gg, [[775, 530], [900, 530], [900, 380], [847, 380]]); pline(gg, [[813, 380], [714, 380]]); pline(gg, [[686, 380], [640, 380], [640, 530], [765, 530]]);
      dsym(gg, "bat", [770, 530]); dsym(gg, "bulb", [700, 380]); dsym(gg, "A", [830, 380]);
      T(gg, 856, 368, "+", { size: 19, anchor: "middle", fill: "key", weight: 600 }); T(gg, 804, 368, "−", { size: 19, anchor: "middle", weight: 600 });
      head(gg, [900, 455], [0, -1]); head(gg, [757, 380], [-1, 0]); head(gg, [640, 455], [0, 1]); head(gg, [840, 530], [1, 0]);
      T(gg, 770, 463, "与灯串联", { size: 20, anchor: "middle", fill: "ok", weight: 600 });
    } else {
      pline(gg, [[775, 530], [900, 530], [900, 420], [784, 420]]); pline(gg, [[756, 420], [640, 420], [640, 530], [765, 530]]);
      pline(gg, [[820, 420], [820, 355], [787, 355]]); pline(gg, [[753, 355], [720, 355], [720, 420]]);
      dsym(gg, "bat", [770, 530]); dsym(gg, "bulb", [770, 420]); dsym(gg, "V", [770, 355]);
      S(gg, "circle", { cx: 820, cy: 420, r: 4.5, fill: "ink" }); S(gg, "circle", { cx: 720, cy: 420, r: 4.5, fill: "ink" });
      T(gg, 800, 344, "+", { size: 19, anchor: "middle", fill: "key", weight: 600 }); T(gg, 740, 344, "−", { size: 19, anchor: "middle", weight: 600 });
      head(gg, [900, 475], [0, -1]); head(gg, [680, 420], [-1, 0]); head(gg, [640, 475], [0, 1]); head(gg, [840, 530], [1, 0]);
      T(gg, 770, 484, "与灯并联", { size: 20, anchor: "middle", fill: "ok", weight: 600 });
    }
  }
  /* 直接接在电源两极 */
  function circuitDirect(g, d, op, t){
    const gg = S(g, "g", { opacity: op });
    pline(gg, [[775, 530], [890, 530], [890, 390], [787, 390]]); pline(gg, [[753, 390], [650, 390], [650, 530], [765, 530]]);
    dsym(gg, "bat", [770, 530]); dsym(gg, d.unit, [770, 390]);
    T(gg, 806, 377, "+", { size: 19, anchor: "middle", fill: "key", weight: 600 }); T(gg, 734, 377, "−", { size: 19, anchor: "middle", weight: 600 });
    if (d.isA){
      const x = sub(t, 0.3, 0.8);
      if (x > 0){ S(gg, "line", { x1: 751, y1: 371, x2: lerp(751, 789, x), y2: lerp(371, 409, x), stroke: "key", "stroke-width": 4.5, "stroke-linecap": "round" });
        S(gg, "line", { x1: 789, y1: 371, x2: lerp(789, 751, x), y2: lerp(371, 409, x), stroke: "key", "stroke-width": 4.5, "stroke-linecap": "round" }); }
      T(gg, 770, 458, "不允许！", { size: 24, anchor: "middle", fill: "key", weight: 600, opacity: sub(t, 0.5, 1) });
      T(gg, 770, 489, "电流太大，烧坏电表", { size: 18, anchor: "middle", fill: "key", opacity: sub(t, 0.6, 1) });
    } else {
      T(gg, 770, 458, "可以", { size: 24, anchor: "middle", fill: "ok", weight: 600, opacity: sub(t, 0.5, 1) });
      T(gg, 770, 489, "测的是电源电压", { size: 18, anchor: "middle", fill: "ok", opacity: sub(t, 0.6, 1) });
    }
  }

  return {
    id: "phys-elec-meters", subject: "物理", module: "电流和电路", title: "电流表和电压表",
    desc: "画电流表或电压表的表盘，讲量程、分度值、正确接法，按给定读数画出指针位置并读数，最后说明电流表不能直接接电源两极（电压表可以）。电表读数题、电表使用规则题用它。",
    kps: ["电流表的使用和读数", "电压表的使用和读数", "量程和分度值", "电流表串联、电压表并联，正进负出"],
    params: [
      { key: "meter", label: "电表", values: ["A", "V"], names: ["电流表", "电压表"] },
      { key: "range", label: "量程", values: ["small", "big"], names: ["小量程（0~0.6 A / 0~3 V）", "大量程（0~3 A / 0~15 V）"] },
      { key: "value", label: "读数（A 或 V）", min: 0, max: 15, step: 0.02 } ],
    presets: [
      { name: "电流表 0~0.6 A，读 0.46 A", p: { meter: "A", range: "small", value: 0.46 } },
      { name: "电流表 0~3 A，读 2.3 A", p: { meter: "A", range: "big", value: 2.3 } },
      { name: "电压表 0~3 V，读 2.6 V", p: { meter: "V", range: "small", value: 2.6 } },
      { name: "电压表 0~15 V，读 12.5 V", p: { meter: "V", range: "big", value: 12.5 } },
      { name: "填错的例子（读数超过量程）", p: { meter: "A", range: "small", value: 0.8 }, bad: true } ],
    validate(P){
      const d = build(P);
      if (P.value > d.full + 1e-9) return `${d.name}用 0~${num(d.full)} ${d.unit} 量程时，读数不能超过 ${num(d.full)} ${d.unit}（现在是 ${num(P.value)} ${d.unit}）。请减小读数${d.small ? "，或改用大量程" : ""}。`;
      return null;
    },
    stepNames: ["表盘", "量程与分度值", "正确接法", "读数", "接电源两极"],
    dur: [1400, 1800, 1800, 2000, 1600],
    caption(P, s){
      const d = build(P), u = d.unit, hi = d.lab[d.ki], row = d.useOuter ? "上排" : "下排";
      switch (s){
        case 0: return `${d.name}的表盘上标着字母 <b>${u}</b>，有三个接线柱“−”“${d.lab[1]}”“${d.lab[2]}”。不通电时指针指在零刻度。`;
        case 1: return `接“−”和“${hi}”，量程是 <b>0~${num(d.full)} ${u}</b>，看${row}刻度：每大格 ${num(d.big)} ${u}，分 10 小格，<b>分度值 ${num(d.div)} ${u}</b>。`;
        case 2: return d.isA ? `电流表要与被测用电器<b>串联</b>，电流从“${hi}”接线柱流入、从“−”流出（<b>正进负出</b>）。`
          : `电压表要与被测用电器<b>并联</b>，电流从“${hi}”接线柱流入、从“−”流出（<b>正进负出</b>）。`;
        case 3: {
          if (P.value === 0) return `指针没有偏转，读数为 <b>0 ${u}</b>。`;
          const m = Math.round(d.n);
          return d.exact ? `指针偏过 ${m} 小格，读数 = ${m} × ${num(d.div)} ${u} = <b>${num(P.value)} ${u}</b>。`
            : `指针停在 ${num(Math.floor(d.n) * d.div)} ${u} 和 ${num((Math.floor(d.n) + 1) * d.div)} ${u} 两条刻度线之间，读数约为 <b>${num(P.value)} ${u}</b>。`;
        }
        default: return d.isA ? `电流表电阻很小，<b>绝不允许</b>不经过用电器直接接在电源两极上，否则电流很大，会烧坏电流表和电源。`
          : `电压表电阻很大，<b>可以</b>直接接在电源两极上，这时测的是电源两端的电压。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), u = d.unit;
      T(g, 24, 38, d.name + "的使用和读数", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);

      // ---- 表盘 ----
      const dg = S(g, "g", { opacity: sub(a0, 0, 0.4) });
      S(dg, "rect", { x: 52, y: 112, width: 496, height: 400, rx: 16, fill: "soft", stroke: "ink", "stroke-width": 2.8 });
      const arcD = (r, f0, f1) => { const p = at(r, f0), q = at(r, f1); return `M${p[0].toFixed(1)} ${p[1].toFixed(1)} A${r} ${r} 0 0 1 ${q[0].toFixed(1)} ${q[1].toFixed(1)}`; };
      S(dg, "path", { d: arcD(R, 0, 1), fill: "none", stroke: "ink", "stroke-width": 2 });
      const tk = sub(a0, 0.2, 0.8);
      for (let i = 0; i <= 30; i++){ if (i / 30 > tk + 1e-9) break;
        const L = i % 10 === 0 ? 24 : i % 5 === 0 ? 17 : 10, p = at(R, i / 30), q = at(R - L, i / 30);
        S(dg, "line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: "ink", "stroke-width": i % 5 ? 1.6 : 2.4 }); }
      // ---- 读数：偏过的弧、指针 ----
      const fNow = s >= 3 ? d.f * (s === 3 ? ease(sub(k, 0, 0.6)) : 1) : 0;
      if (a3 > 0 && fNow > 0.002){
        const r = R + 7; S(g, "path", { d: arcD(r, 0, fNow), fill: "none", stroke: "key", "stroke-width": 6, opacity: 0.55 });
      }
      const tip = at(R - 6, fNow);
      S(g, "line", { x1: PV[0], y1: PV[1], x2: tip[0], y2: tip[1], stroke: "key", "stroke-width": 3.2, "stroke-linecap": "round", opacity: sub(a0, 0.6, 1) });

      // 两排数字：选中的一排在第 2 步变成重点色
      const hiRow = a1, outerSel = d.useOuter, lg = S(g, "g", { opacity: sub(a0, 0, 0.4) });
      for (let j = 0; j <= 3; j++){
        const f = j / 3, op = sub(a0, 0.5 + j * 0.1, 0.7 + j * 0.1);
        const po = at(R + 22, f), pi = at(R - 46, f);
        const so = outerSel && hiRow > 0.5, si = !outerSel && hiRow > 0.5;
        T(dg, po[0], po[1] + 7, num(3 * f), { size: 20, anchor: "middle", fill: so ? "key" : "ink", weight: so ? 600 : 400, opacity: op, halo: false });
        const ti = T(lg, pi[0], pi[1] + 6, num(d.innerFull * f), { size: 18, anchor: "middle", fill: si ? "key" : (hiRow > 0.5 ? "aux" : "ink"), weight: si ? 600 : 400, opacity: op, haloW: 5 });
        ti.style.stroke = "var(--s-soft)";   // 字压在指针上时，描边与表盘底色相同
      }
      if (a1 > 0){ // 选中的一排下面画一道弧
        const r = outerSel ? R + 6 : R - 30;
        S(g, "path", { d: arcD(r, 0, 1), fill: "none", stroke: "key", "stroke-width": 3, "stroke-dasharray": "4 5", opacity: sub(a1, 0, 0.5) });
      }
      T(dg, 118, 470, u, { size: 52, anchor: "middle", weight: 600, halo: false });
      // 接线柱
      d.lab.forEach((t, i) => {
        const chosen = a1 > 0.3 && (i === 0 || i === d.ki);
        T(dg, KX[i], KY - 34, t, { size: 21, anchor: "middle", fill: chosen ? "key" : "ink", weight: chosen ? 600 : 400, halo: false });
        S(dg, "circle", { cx: KX[i], cy: KY, r: 9, fill: i === 0 ? "ink" : "bg", stroke: chosen ? "key" : "ink", "stroke-width": chosen ? 3.4 : 2.4 });
      });
      if (s === 1) [0, d.ki].forEach(i => pulse(g, [KX[i], KY], sub(k, 0.2, 0.8), "key", 10));

      S(g, "circle", { cx: PV[0], cy: PV[1], r: 9, fill: "ink", opacity: sub(a0, 0.6, 1) });
      // ---- 接线：正进负出 ----
      if (a2 > 0){
        const t = ease(sub(a2, 0, 0.6)), xi = KX[d.ki], xo = KX[0];
        S(g, "line", { x1: xi, y1: 576, x2: xi, y2: lerp(576, KY + 9, t), stroke: "ink", "stroke-width": 2.6 });
        S(g, "line", { x1: xo, y1: KY + 9, x2: xo, y2: lerp(KY + 9, 576, t), stroke: "ink", "stroke-width": 2.6 });
        const op = sub(a2, 0.5, 1);
        const hg = S(g, "g", { opacity: op });
        head(hg, [xi, 556], [0, -1]); head(hg, [xo, 560], [0, 1]);
        T(g, xi + 14, 568, "流入", { size: 17, fill: "key", weight: 600, opacity: op });
        T(g, xo - 14, 568, "流出", { size: 17, anchor: "end", fill: "key", weight: 600, opacity: op });
      }

      // ---- 右侧：说明卡 ----
      if (a1 > 0){
        const cg = S(g, "g", { opacity: sub(a1, 0.2, 0.7) });
        S(cg, "rect", { x: 580, y: 96, width: 356, height: 206, rx: 10, fill: "soft" });
        T(cg, 600, 136, `量程：0 ~ ${num(d.full)} ${u}`, { size: 24, halo: false });
        T(cg, 600, 176, `分度值：${num(d.div)} ${u}`, { size: 24, fill: "key", weight: 600, halo: false });
        T(cg, 600, 206, `（1 大格 ${num(d.big)} ${u}，分成 10 小格）`, { size: 17, fill: "aux", halo: false });
      }
      if (a3 > 0){
        const op = sub(a3, 0.5, 1), m = Math.round(d.n);
        T(g, 600, 254, `读数：${d.exact || P.value === 0 ? "" : "约 "}${num(P.value)} ${u}`, { size: 28, fill: "key", weight: 600, halo: false, opacity: op });
        T(g, 600, 284, P.value === 0 ? "指针不偏转" : d.exact ? `${m} 小格 × ${num(d.div)} ${u}` : `在 ${num(Math.floor(d.n) * d.div)} ${u} 与 ${num((Math.floor(d.n) + 1) * d.div)} ${u} 之间`, { size: 18, fill: "aux", halo: false, opacity: op });
      }
      // ---- 右下：电路 ----
      if (a2 > 0) circuitUse(g, d, sub(a2, 0, 0.5) * (1 - sub(a4, 0, 0.4)));
      if (a4 > 0) circuitDirect(g, d, sub(a4, 0.3, 0.7), a4);
    }
  };
})());
