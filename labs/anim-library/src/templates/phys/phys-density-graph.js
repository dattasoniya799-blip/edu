/* m–V 图象与密度：同种物质 m ∝ V，图线过原点；越陡密度越大；同体积比质量、同质量比体积；读图求密度 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, num } = JY;
  const BOX = [80, 72, 530, 512], VMAX = 50, V0 = 40, PX = 586;
  const niceUp = x => { const e = Math.pow(10, Math.floor(Math.log10(x))), m = x / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * e; };
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  function build(P){
    const ra = P.rhoA, rb = P.rhoB, rmax = Math.max(ra, rb), rmin = Math.min(ra, rb);
    const top = rmax * VMAX * 1.02, q = niceUp(top / 7), mMax = Math.ceil(top / q - 1e-9) * q;
    const mA = ra * V0, mB = rb * V0;
    // 同质量比体积：取一个整齐的质量，使两个体积都在图内
    // 不与 V0 处的两个读数重合，两个体积也别落在 V0 上
    const lim = rmin * VMAX * 0.9, st = lim >= 40 ? 10 : lim >= 10 ? 5 : 1, cands = [];
    for (let m = Math.floor(lim / st) * st; m >= st; m -= st) cands.push(m);
    const ok = m => [mA, mB].every(x => Math.abs(m - x) > mMax * 0.06) && [m / ra, m / rb].every(v => Math.abs(v - V0) > 2.5);
    const m0 = cands.find(ok) || cands[0] || st;
    const VA = m0 / ra, VB = m0 / rb;
    const ia = Math.round(ra * 10), ib = Math.round(rb * 10), d = gcd(ia, ib);
    return { ra, rb, mMax, mA, mB, m0, VA, VB, ratio: [ia / d, ib / d] };
  }
  const fv = v => { const r = Math.round(v * 10) / 10; return { t: num(r), eq: Math.abs(v - r) < 1e-9 ? "=" : "≈" }; };
  const fm = v => num(Math.round(v * 100) / 100);

  return {
    id: "phys-density-graph", subject: "物理", module: "质量与密度", title: "m–V 图象与密度",
    desc: "给出甲、乙两种物质的密度，画 m–V 图象：描点连成过原点的直线，说明同种物质质量与体积成正比、图线越陡密度越大，再分别取相同体积比质量、相同质量比体积，读图求密度和密度之比。",
    kps: ["同种物质质量与体积成正比", "m–V 图象", "密度的比较（图线越陡密度越大）", "读图求密度、密度之比"],
    params: [
      { key: "rhoA", label: "甲的密度", min: 0.5, max: 5, step: 0.1, unit: "g/cm³" },
      { key: "rhoB", label: "乙的密度", min: 0.5, max: 5, step: 0.1, unit: "g/cm³" } ],
    presets: [
      { name: "甲 2.7，乙 1（水）", p: { rhoA: 2.7, rhoB: 1 } },
      { name: "甲比乙小", p: { rhoA: 0.8, rhoB: 2 } },
      { name: "密度相差很大", p: { rhoA: 5, rhoB: 0.5 } },
      { name: "密度比为 2 : 1", p: { rhoA: 2, rhoB: 1 } },
      { name: "填错的例子（两种密度太接近）", p: { rhoA: 2.6, rhoB: 2.5 }, bad: true } ],
    validate(P){
      const a = P.rhoA, b = P.rhoB;
      if (Math.abs(a - b) < 1e-9) return `甲、乙的密度都是 ${num(a)} g/cm³，两条图线重合，没法比较。请给两种不同的密度。`;
      if (Math.abs(a - b) < 0.15 * Math.max(a, b)) return `甲 ${num(a)} g/cm³、乙 ${num(b)} g/cm³ 相差太小，两条直线几乎重合，看不清。请让两者相差至少大的那个的 15%。`;
      if (Math.abs(a * 10 - Math.round(a * 10)) > 1e-6 || Math.abs(b * 10 - Math.round(b * 10)) > 1e-6) return "密度请取到 0.1 g/cm³（如 2.7、0.8）。";
      return null;
    },
    stepNames: ["描点", "连成直线", "越陡密度越大", "同体积比质量", "同质量比体积", "读图求密度"],
    dur: [1800, 1400, 1500, 1500, 1500, 1500],
    caption(P, s){
      const b = build(P), ro = x => `<i>ρ</i><sub>${x}</sub>`, gt = b.ra > b.rb, VA = fv(b.VA), VB = fv(b.VB);
      switch (s){
        case 0: return `测出甲在几个不同体积时的质量，在 <i>m</i>–<i>V</i> 坐标系中描点。每组的 <i>m</i>/<i>V</i> 都等于 ${num(b.ra)} g/cm³。`;
        case 1: return `这些点在一条<b>过原点的直线</b>上：同种物质，质量与体积成<b>正比</b>，<i>m</i>/<i>V</i>（密度）是定值。`;
        case 2: return `再画出乙的图线。<i>m</i>–<i>V</i> 图线越陡，相同体积的质量越大，<b>密度越大</b>：${ro("甲")} ${gt ? "&gt;" : "&lt;"} ${ro("乙")}。`;
        case 3: return `体积相同比质量：<i>V</i> = ${V0} cm³ 时，<i>m</i><sub>甲</sub> = ${fm(b.mA)} g，<i>m</i><sub>乙</sub> = ${fm(b.mB)} g，质量大的密度大。`;
        case 4: return `质量相同比体积：<i>m</i> = ${b.m0} g 时，<i>V</i><sub>甲</sub> ${VA.eq} ${VA.t} cm³，<i>V</i><sub>乙</sub> ${VB.eq} ${VB.t} cm³，体积小的密度大。`;
        default: return `读图：${ro("甲")} = ${fm(b.mA)} g ÷ ${V0} cm³ = ${num(b.ra)} g/cm³，${ro("乙")} = ${num(b.rb)} g/cm³，${ro("甲")} : ${ro("乙")} = <b>${b.ratio[0]} : ${b.ratio[1]}</b>。${Math.abs(b.rb - 1) < 1e-9 ? "乙可能是水。" : Math.abs(b.ra - 1) < 1e-9 ? "甲可能是水。" : ""}`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const pl = JY.plane({ xmin: -0.07 * VMAX, xmax: VMAX * 1.04, ymin: -0.07 * b.mMax, ymax: b.mMax * 1.04, box: BOX, equal: false, tickX: 10 });
      const { sx, sy } = pl, gt = b.ra > b.rb;
      T(g, 24, 38, "`m`–`V` 图象与密度", { size: 27, fill: "main", weight: 600, halo: false });

      // —— 读数标注的位置（先算好，刻度数字给它们让位）——
      const show3 = s === 3 ? 1 : 0, show4 = s >= 4 ? 1 : 0;
      let yA = sy(b.mA), yB = sy(b.mB); if (Math.abs(yA - yB) < 22){ const m = (yA + yB) / 2, up = yA < yB ? -1 : 1; yA = m + up * 11; yB = m - up * 11; }
      let xA = sx(b.VA), xB = sx(b.VB); if (Math.abs(xA - xB) < 40){ const m = (xA + xB) / 2, l = xA < xB ? -1 : 1; xA = m + l * 20; xB = m - l * 20; }
      const busyY = [], busyX = [];
      if (show3){ busyY.push(yA, yB, yA - 7, yA + 7, yB - 7, yB + 7); busyX.push([sx(V0) - 16, sx(V0) + 16]); }
      if (show4){ busyY.push(sy(b.m0), sy(b.m0) - 7, sy(b.m0) + 7); busyX.push([xA - 18, xA + 18], [xB - 18, xB + 18]); }
      pl.grid(g, { opacity: sub(a0, 0, 0.3) });
      pl.axes(g, { opacity: sub(a0, 0, 0.3), progress: sub(a0, 0, 0.3), xName: "`V`/cm^{3}", yName: "`m`/g", busyX, busyY });

      // —— 甲：描点、连线 ——
      const pts = [10, 20, 30, 40];
      if (a0 > 0) pts.forEach((v, i) => { const o = sub(a0, 0.3 + i * 0.12, 0.42 + i * 0.12); if (o > 0) JY.dot(g, [sx(v), sy(b.ra * v)], { r: 5.5 * (0.4 + 0.6 * easeOut(o)), color: "main", opacity: o }); });
      if (a1 > 0) pl.plot(g, v => b.ra * v, { from: 0, to: Math.min(VMAX, b.mMax / b.ra), color: "main", progress: a1 });
      if (a2 > 0) pl.plot(g, v => b.rb * v, { from: 0, to: Math.min(VMAX, b.mMax / b.rb), color: "alt", progress: a2 });
      const endLab = (r, txt, c, o) => { const ve = Math.min(VMAX, b.mMax / r), x = sx(ve), y = sy(r * ve);
        const top = y < BOX[1] + 14; T(g, top ? x - 10 : x + 10, top ? y + 4 : y + 7, txt, { size: 21, fill: c, weight: 600, anchor: top ? "end" : "start", opacity: o }); };
      if (a1 > 0) endLab(b.ra, "甲", "main", sub(a1, 0.7, 1));
      if (a2 > 0) endLab(b.rb, "乙", "alt", sub(a2, 0.7, 1));

      // —— 同体积比质量（第 4 步；之后淡成背景）——
      if (a3 > 0){
        const o = s === 3 ? 1 : 0.25, gg = S(g, "g", { opacity: o }), t = ease(sub(a3, 0, 0.4)), top = Math.max(b.mA, b.mB);
        S(gg, "line", { x1: sx(V0), y1: sy(0), x2: sx(V0), y2: lerp(sy(0), sy(top), t), stroke: "key", "stroke-width": 2.2, "stroke-dasharray": "7 5" });
        const q = sub(a3, 0.4, 0.8);
        [[b.mA, "main", yA], [b.mB, "alt", yB]].forEach(([m, c]) => { if (q > 0){ S(gg, "line", { x1: sx(V0), y1: sy(m), x2: sx(0), y2: sy(m), stroke: c, "stroke-width": 1.8, "stroke-dasharray": "5 5", opacity: q });
          JY.dot(gg, [sx(V0), sy(m)], { r: 6, color: c, opacity: q }); } });
        if (s === 3){ const lo = sub(a3, 0.6, 1);
          T(g, sx(0) - 9, yA + 6, fm(b.mA), { size: 17, anchor: "end", fill: "main", weight: 600, opacity: lo });
          T(g, sx(0) - 9, yB + 6, fm(b.mB), { size: 17, anchor: "end", fill: "alt", weight: 600, opacity: lo });
          T(g, sx(V0), sy(0) + 22, String(V0), { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: lo }); }
      }
      // —— 同质量比体积（第 5 步）——
      if (a4 > 0){
        const gg = S(g, "g", {}), t = ease(sub(a4, 0, 0.4)), right = Math.max(b.VA, b.VB);
        S(gg, "line", { x1: sx(0), y1: sy(b.m0), x2: lerp(sx(0), sx(right), t), y2: sy(b.m0), stroke: "key", "stroke-width": 2.2, "stroke-dasharray": "7 5" });
        const q = sub(a4, 0.4, 0.8);
        [[b.VA, "main"], [b.VB, "alt"]].forEach(([v, c]) => { if (q > 0){ S(gg, "line", { x1: sx(v), y1: sy(b.m0), x2: sx(v), y2: sy(0), stroke: c, "stroke-width": 1.8, "stroke-dasharray": "5 5", opacity: q });
          JY.dot(gg, [sx(v), sy(b.m0)], { r: 6, color: c, opacity: q }); } });
        const lo = sub(a4, 0.6, 1);
        T(g, sx(0) - 9, sy(b.m0) + 6, String(b.m0), { size: 17, anchor: "end", fill: "key", weight: 600, opacity: lo });
        T(g, xA, sy(0) + 22, fv(b.VA).t, { size: 17, anchor: "middle", fill: "main", weight: 600, opacity: lo });
        T(g, xB, sy(0) + 22, fv(b.VB).t, { size: 17, anchor: "middle", fill: "alt", weight: 600, opacity: lo });
      }
      // 甲的数据点压在线上
      if (a1 > 0) pts.forEach(v => JY.dot(g, [sx(v), sy(b.ra * v)], { r: 4.5, color: "main" }));

      // —— 右栏 ——
      const X = PX, ln = (y, txt, o, c = "ink", w = 400, size = 19) => { if (o > 0) T(g, X, y, txt, { size, fill: c, weight: w, opacity: o, halo: false }); };
      // 甲的数据表
      const ot = sub(a0, 0.2, 0.6);
      if (ot > 0){
        const gg = S(g, "g", { opacity: ot }), cw = 62, x0 = X + 82, rows = ["`V`/cm^{3}", "`m`/g", "`m`/`V`"];
        S(gg, "rect", { x: X - 8, y: 70, width: 948 - X, height: 96, rx: 8, fill: "soft" });
        T(gg, X, 64, "甲的数据", { size: 17, fill: "main", halo: false });
        rows.forEach((r, i) => T(gg, X, 96 + i * 30, r, { size: 18, halo: false }));
        pts.forEach((v, j) => { const x = x0 + cw * j + cw / 2;
          T(gg, x, 96, String(v), { size: 18, anchor: "middle", halo: false });
          T(gg, x, 126, fm(b.ra * v), { size: 18, anchor: "middle", fill: "main", halo: false, opacity: sub(a0, 0.3 + j * 0.12, 0.42 + j * 0.12) });
          T(gg, x, 156, num(b.ra), { size: 18, anchor: "middle", fill: "key", halo: false, opacity: sub(a0, 0.8, 1) }); });
      }
      const cur = i => s === i ? "key" : "ink", wt = i => s === i ? 600 : 400;
      ln(206, "`m`/`V` = " + num(b.ra) + " g/cm^{3}，是定值", sub(a1, 0.4, 1), cur(1), wt(1));
      ln(236, "同种物质，`m` 与 `V` 成正比", sub(a1, 0.6, 1), cur(1), wt(1));
      ln(276, "直线越陡，密度越大：`ρ`_{甲} " + (gt ? ">" : "<") + " `ρ`_{乙}", sub(a2, 0.6, 1), cur(2), wt(2));
      ln(316, "取 `V` = " + V0 + " cm^{3}：", sub(a3, 0.4, 1), cur(3), wt(3));
      ln(346, "`m`_{甲} = " + fm(b.mA) + " g " + (gt ? ">" : "<") + " `m`_{乙} = " + fm(b.mB) + " g", sub(a3, 0.6, 1), cur(3), wt(3));
      const VA = fv(b.VA), VB = fv(b.VB);
      ln(386, "取 `m` = " + b.m0 + " g：", sub(a4, 0.4, 1), cur(4), wt(4));
      ln(416, "`V`_{甲} " + VA.eq + " " + VA.t + " cm^{3} " + (gt ? "<" : ">") + " `V`_{乙} " + VB.eq + " " + VB.t + " cm^{3}", sub(a4, 0.6, 1), cur(4), wt(4));
      if (a5 > 0){
        const o = sub(a5, 0, 0.6), gg = S(g, "g", { opacity: o });
        S(gg, "rect", { x: X - 8, y: 436, width: 948 - X, height: 124, rx: 8, fill: "soft" });
        S(gg, "rect", { x: X - 8, y: 436, width: 6, height: 124, fill: "ok" });
        T(gg, X + 8, 468, "`ρ`_{甲} = " + fm(b.mA) + " g ÷ " + V0 + " cm^{3} = " + num(b.ra) + " g/cm^{3}", { size: 18, halo: false });
        T(gg, X + 8, 500, "`ρ`_{乙} = " + fm(b.mB) + " g ÷ " + V0 + " cm^{3} = " + num(b.rb) + " g/cm^{3}", { size: 18, halo: false });
        T(gg, X + 8, 540, "`ρ`_{甲} : `ρ`_{乙} = " + b.ratio[0] + " : " + b.ratio[1], { size: 23, fill: "ok", weight: 600, halo: false });
      }
    }
  };
})());
