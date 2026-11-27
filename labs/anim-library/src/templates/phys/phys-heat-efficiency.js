/* 热值与热机效率：燃料完全燃烧放热 Q = mq，能量流向图（宽度按比例），η = W有/Q放 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, sci, pulse, fracT, fracH } = JY;
  const FUEL = { gasoline: { name: "汽油", q: 4.6, gas: false }, diesel: { name: "柴油", q: 4.3, gas: false },
    coal: { name: "煤", q: 3.0, gas: false }, gas: { name: "天然气", q: 4.2, gas: true } };
  const XS = 180, TOP = 340, T0 = 150, YE = 214, RI = 28, XE = 838;   // 能流图：起点、上沿、总宽、支路终点、内弯半径、有用功箭头终点
  const CXB = [400, 548, 694];                                      // 三条损失支路竖直部分的中线
  const LOSS = [0.5, 0.37, 0.13];                                   // 损失中各项所占份额（示意）
  const NAMES = ["废气带走", "散热损失", "克服摩擦"], FIX = ["利用废气的能量", "减少散热损失", "保证良好润滑"];
  // 科学记数法（舞台用）
  function sciT(x){ const e = Math.floor(Math.log10(Math.abs(x)) + 1e-9), m = Math.round(x / 10 ** e * 1000) / 1000; return num(m, 3) + "×10^{" + e + "}"; }
  function sciHtml(x){ const e = Math.floor(Math.log10(Math.abs(x)) + 1e-9), m = Math.round(x / 10 ** e * 1000) / 1000; return num(m, 3) + "×10<sup>" + e + "</sup>"; }
  function build(P){
    const F = FUEL[P.fuel], q = (P.q != null ? P.q : F.q) * 1e7, Q = P.m * q, eta = P.eta / 100, W = eta * Q;
    const fr = [...LOSS.map(f => f * (1 - eta)), eta], w = fr.map(f => f * T0);
    const tops = []; let y = TOP; w.forEach(v => { tops.push(y); y += v; });
    const xb = CXB.map((c, j) => c - RI - w[j] / 2);
    return { F, q, Q, eta, W, fr, w, tops, xb, mu: F.gas ? "m^{3}" : "kg", qu: F.gas ? "J/m^{3}" : "J/kg", muH: F.gas ? "m<sup>3</sup>" : "kg", qy: F.gas ? "V" : "m" };
  }
  // 损失支路 j 的轮廓：水平 → 向上转弯 → 竖直向上
  function branch(d, j){
    const top = d.tops[j], w = d.w[j], x = d.xb[j], c = [x, top - RI], pts = [[XS, top], [x, top]];
    for (let i = 0; i <= 12; i++){ const a = Math.PI / 2 - Math.PI / 2 * i / 12; pts.push([c[0] + RI * Math.cos(a), c[1] + RI * Math.sin(a)]); }
    pts.push([x + RI, YE], [x + RI + w, YE]);
    for (let i = 0; i <= 12; i++){ const a = Math.PI / 2 * i / 12; pts.push([c[0] + (RI + w) * Math.cos(a), c[1] + (RI + w) * Math.sin(a)]); }
    pts.push([XS, top + w]);
    return pts;
  }
  function flame(g, x, y, k, s = 1, op = 1){
    const f = 1 + 0.08 * Math.sin(k * 30), h = 62 * s * f, w = 22 * s;
    S(g, "path", { d: `M${x} ${y - h} C${x + w * 0.6} ${y - h * 0.6} ${x + w * 1.3} ${y - h * 0.3} ${x + w} ${y - 6} Q${x} ${y + 6} ${x - w} ${y - 6} C${x - w * 1.3} ${y - h * 0.3} ${x - w * 0.6} ${y - h * 0.6} ${x} ${y - h}Z`, fill: "keyS", stroke: "key", "stroke-width": 2.4, opacity: op });
    S(g, "path", { d: `M${x} ${y - h * 0.55} C${x + w * 0.5} ${y - h * 0.3} ${x + w * 0.55} ${y - 10} ${x} ${y - 6} C${x - w * 0.55} ${y - 10} ${x - w * 0.5} ${y - h * 0.3} ${x} ${y - h * 0.55}Z`, fill: "key", opacity: op * 0.8 });
  }
  // 燃料与燃烧的火焰。返回火焰底部的位置
  function fuelPic(g, P, d, op, k){
    const gg = S(g, "g", { opacity: op }), cx = 104;
    let fx = cx, fy = 446, fs = 1;
    if (P.fuel === "coal"){
      S(gg, "path", { d: `M50 474 L158 474 L148 490 L60 490 Z`, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
      [[68, 462, 15], [96, 458, 18], [126, 462, 15], [82, 444, 13], [112, 442, 14]].forEach(([x, y, r], i) =>
        S(gg, "polygon", { points: [0, 1, 2, 3, 4, 5].map(t => { const a = t * Math.PI / 3 + i; const rr = r * (0.8 + 0.25 * ((t * 7 + i) % 3) / 2); return (x + rr * Math.cos(a)).toFixed(1) + "," + (y + rr * 0.8 * Math.sin(a)).toFixed(1); }).join(" "), fill: "aux", stroke: "ink", "stroke-width": 1.2 }));
      fy = 436;
    } else if (P.fuel === "gas"){
      S(gg, "rect", { x: 46, y: 420, width: 46, height: 70, rx: 14, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
      S(gg, "rect", { x: 61, y: 410, width: 16, height: 11, fill: "ink" });
      S(gg, "path", { d: "M69 410 L69 400 L140 400 L140 470 M120 470 L160 470", fill: "none", stroke: "ink", "stroke-width": 3 });
      S(gg, "rect", { x: 124, y: 458, width: 32, height: 8, fill: "ink" });
      fx = 140; fy = 456; fs = 0.75;
    } else {
      S(gg, "path", { d: `M52 450 L156 450 L146 488 L62 488 Z`, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
      S(gg, "path", { d: `M54 458 L154 458 L146 486 L62 486 Z`, fill: "liquid" });
    }
    flame(gg, fx, fy, k, fs, 1);
    T(gg, cx, 518, d.F.name + "　`" + d.qy + "` = " + num(P.m, 3) + " " + d.mu, { size: 19, anchor: "middle", halo: false });
  }

  return {
    id: "phys-heat-efficiency", subject: "物理", module: "内能的利用", title: "热值与热机效率",
    desc: "给出燃料种类、质量（天然气为体积）和热机效率，算出燃料完全燃烧放出的热量 Q = mq，画出宽度按比例的能量流向图（废气、散热、摩擦、有用功），再算有用功并讲提高效率的途径。做热值、热机效率的计算题时用。",
    kps: ["燃料的热值", "燃料完全燃烧放热 Q = mq（Q = Vq）", "热机的效率 η = W有/Q放", "热机的能量流向图", "提高热机效率的途径"],
    params: [
      { key: "fuel", label: "燃料", values: ["gasoline", "diesel", "coal", "gas"], names: ["汽油", "柴油", "煤", "天然气"] },
      { key: "m", label: "燃料质量（天然气为体积）", min: 0.1, max: 5, step: 0.1, unit: "kg 或 m³" },
      { key: "eta", label: "热机效率", min: 10, max: 50, step: 5, unit: "%" },
      { key: "q", label: "热值（不填按常用值）", min: 1, max: 9, step: 0.1, unit: "×10⁷ J/kg 或 J/m³", optional: true } ],
    presets: [
      { name: "汽油机（2 kg，30%）", p: { fuel: "gasoline", m: 2, eta: 30 } },
      { name: "柴油机（效率较高）", p: { fuel: "diesel", m: 1.5, eta: 40 } },
      { name: "蒸汽机烧煤（效率低）", p: { fuel: "coal", m: 5, eta: 10 } },
      { name: "天然气（0.5 m³）", p: { fuel: "gas", m: 0.5, eta: 25 } },
      { name: "题目给定热值（q = 4×10⁷）", p: { fuel: "gasoline", m: 0.5, eta: 20, q: 4 } } ],
    stepNames: ["燃料燃烧放热", "能量流向", "热机效率", "计算有用功", "提高效率"],
    dur: [1800, 2600, 1600, 1600, 1800],
    caption(P, s){
      const d = build(P), Qh = `<i>Q</i><sub>放</sub>`, Wh = `<i>W</i><sub>有</sub>`, unitQ = d.F.gas ? "J/m<sup>3</sup>" : "J/kg";
      switch (s){
        case 0: return `${d.F.name}的热值 <i>q</i> = ${sciHtml(d.q)} ${unitQ}。${num(P.m, 3)} ${d.muH}${d.F.name}完全燃烧放出的热量 ${Qh} = <i>${d.qy}q</i> = <b>${sciHtml(d.Q)} J</b>。`;
        case 1: return `放出的热量没有全部用来做有用功：很多被<b>废气带走</b>，一部分<b>散热</b>损失，还有一部分用来<b>克服摩擦</b>。箭头越宽，能量越多。`;
        case 2: return `用来做有用功的那部分能量与燃料完全燃烧放出的热量之比，叫做<b>热机的效率</b>：<i>η</i> = ${fracH(Wh, Qh)}。`;
        case 3: return `${Wh} = <i>η</i>${Qh} = ${num(P.eta)}% × ${sciHtml(d.Q)} J = <b>${sciHtml(d.W)} J</b>，其余 ${sciHtml(d.Q - d.W)} J 都损失掉了。`;
        default: return `提高效率的途径：使燃料充分燃烧，尽量减少各种热损失，保证良好的润滑、减小摩擦。热机的效率<b>总小于 100%</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P);
      T(g, 24, 38, "热值与热机效率", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      // 已知量
      T(g, 300, 84, "燃料：" + d.F.name + "　`q` = " + sciT(d.q) + " " + d.qu, { size: 21, halo: false, opacity: sub(a0, 0, 0.3) });
      T(g, 690, 84, "效率 `η` = " + num(P.eta) + "%", { size: 21, halo: false, opacity: sub(a2, 0, 0.4) });
      fuelPic(g, P, d, sub(a0, 0, 0.3), s === 0 ? k : 1);
      // 能量流向图：从左向右流出来
      if (a1 > 0){
        const cid = JY.uid("rv"), cp = S(S(g, "defs", {}), "clipPath", { id: cid });
        S(cp, "rect", { x: XS - 4, y: 100, width: (XE + 40 - XS) * ease(sub(a1, 0, 0.75)) + 4, height: 420 });
        const gg = S(g, "g", { "clip-path": `url(#${cid})` });
        const hiU = a2 > 0 && s === 2 ? 0.5 + 0.5 * Math.sin(k * Math.PI * 3) ** 2 : 0;
        for (let j = 0; j < 3; j++) JY.poly(gg, branch(d, j), { fill: "shade", stroke: "aux", width: 1.6 });
        const tu = d.tops[3], wu = d.w[3];
        JY.poly(gg, [[XS, tu], [XE, tu], [XE, tu - 10], [XE + 28, tu + wu / 2], [XE, tu + wu + 10], [XE, tu + wu], [XS, tu + wu]], { fill: "okS", stroke: "ok", width: 2 + hiU * 1.5 });
        for (let j = 0; j < 3; j++){ const xl = d.xb[j] + RI, w = d.w[j];
          S(gg, "polygon", { points: `${xl - 9},${YE} ${xl + w + 9},${YE} ${xl + w / 2},${YE - 20}`, fill: "shade", stroke: "aux", "stroke-width": 1.6 }); }
        S(gg, "line", { x1: XS, y1: TOP, x2: XS, y2: TOP + T0, stroke: "key", "stroke-width": 4 });
        // 文字
        const lo = sub(a1, 0.7, 1);
        T(g, XS + 6, TOP - 12, "`Q`_{放}（100%）", { size: 20, fill: "key", weight: 600, opacity: sub(a1, 0.05, 0.3) });
        for (let j = 0; j < 3; j++) T(g, CXB[j], YE - 30, NAMES[j], { size: 20, anchor: "middle", fill: "ink", opacity: lo });
        const yl = tu - 18;
        T(g, XE - 14, yl - 34, "有用功", { size: 20, anchor: "middle", fill: "ok", weight: 600, opacity: lo });
        T(g, XE - 14, yl - 4, "`W`_{有}（" + num(P.eta) + "%）", { size: 20, anchor: "middle", fill: "ok", weight: 600, opacity: lo });
        if (s === 2) pulse(g, [XE + 28, tu + wu / 2], k, "ok", 10);
      }
      // 第 1 步：放热公式
      T(g, 480, 562, "`Q`_{放} = `" + d.qy + "q` = " + num(P.m, 3) + " " + d.mu + " × " + sciT(d.q) + " " + d.qu + " = " + sciT(d.Q) + " J",
        { size: 25, anchor: "middle", fill: "key", weight: 600, opacity: sub(a0, 0.5, 1) * (1 - a2) });
      // 第 3 步：效率定义
      if (a2 > 0){
        const op = sub(a2, 0.2, 0.6) * (1 - a3), x = 420;
        const t1 = T(g, x, 566, "`η` = ", { size: 26, anchor: "end", weight: 600, fill: "ok", opacity: op });
        fracT(g, x + 34, 557, "`W`_{有}", "`Q`_{放}", { size: 24, fill: "ok", weight: 600, opacity: op });
        T(g, x + 66, 566, "= " + num(P.eta) + "%", { size: 26, weight: 600, fill: "ok", opacity: op });
      }
      if (a3 > 0) T(g, 480, 562, "`W`_{有} = `ηQ`_{放} = " + num(P.eta) + "% × " + sciT(d.Q) + " J = " + sciT(d.W) + " J", { size: 25, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a3, 0.2, 0.7) * (1 - a4) });
      if (a3 > 0) T(g, XE - 14, d.tops[3] + d.w[3] + 34, sciT(d.W) + " J", { size: 19, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a3, 0.5, 1) });
      // 第 5 步：提高效率
      if (a4 > 0){
        for (let j = 0; j < 3; j++) T(g, CXB[j], YE - 58, FIX[j], { size: 18, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0.1 + j * 0.15, 0.4 + j * 0.15) });
        T(g, 104, 312, "使燃料", { size: 18, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0, 0.3) });
        T(g, 104, 334, "充分燃烧", { size: 18, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0, 0.3) });
        T(g, 480, 562, "减少能量损失，才能提高效率；`η` 总小于 100%", { size: 25, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0.6, 1) });
      }
    }
  };
})());
