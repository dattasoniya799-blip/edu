/* 比热容：相同酒精灯加热质量相同的两种物质，温度–时间图象按 Q = cmΔt 计算 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, seg, dot, poly, pulse } = JY;
  const MAT = {
    water: { n: "水", c: 4.2e3, fill: "liquid" },
    oil: { n: "食用油", c: 2.1e3, fill: "obj" },
    sand: { n: "沙子", c: 0.92e3, fill: "shade" },
    kerosene: { n: "煤油", c: 2.1e3, fill: "altS" } };
  const Q0 = 2100, T0 = 20;                       // 每分钟每杯吸收的热量（J），初温（℃）
  const COL = ["main", "key"];

  function build(P){
    const A = MAT[P.a], B = MAT[P.b], m = P.m / 1000, Q = Q0 * P.t;
    const dA = Q / (A.c * m), dB = Q / (B.c * m), fastI = dA > dB ? 0 : 1, slowI = 1 - fastI;
    const mats = [A, B], d = [dA, dB], tf = [T0 + dA, T0 + dB];
    const ratio = mats[fastI].c / mats[slowI].c;       // 快的升到慢的末温所用时间 / t
    const ymax = clamp(Math.ceil((Math.max(...tf) + 4) / 20) * 20, 40, 100);
    return { A, B, m, Q, d, tf, mats, fastI, slowI, ratio, tq: P.t * ratio, ymax };
  }
  const sciT = v => { const e = Math.floor(Math.log10(Math.abs(v)) + 1e-9), mm = v / 10 ** e; return `${num(mm, 2)}×10^{${e}}`; };
  const sciH = v => { const e = Math.floor(Math.log10(Math.abs(v)) + 1e-9), mm = v / 10 ** e; return `${num(mm, 2)}×10<sup>${e}</sup>`; };
  const eq = v => Math.abs(v - Math.round(v * 100) / 100) < 1e-9 ? "=" : "≈";

  /* ---------- 装置 ---------- */
  const XS = [125, 345], GZ = 384, BT = 254, TT = 112;
  function thermo(g, x, top, bulb, t){
    const z = bulb - 30, h = top + 14, ty = z - (z - h) * clamp(t, 0, 100) / 100;
    S(g, "rect", { x: x - 5, y: top, width: 10, height: bulb - top, rx: 5, fill: "bg", stroke: "ink", "stroke-width": 1.8 });
    S(g, "circle", { cx: x, cy: bulb, r: 7.5, fill: "key", stroke: "ink", "stroke-width": 1.8 });
    S(g, "rect", { x: x - 2, y: ty, width: 4, height: bulb - ty, fill: "key" });
    for (let v = 0; v <= 100; v += 10){ const y = z - (z - h) * v / 100; S(g, "line", { x1: x + 5, y1: y, x2: x + (v % 50 ? 9 : 12), y2: y, stroke: "ink", "stroke-width": 1.2 }); }
  }
  function setup(g, X, mat, temp, i, P, heat, k){
    const depth = 40 + 60 * (P.m - 100) / 400, surf = GZ - depth;
    // 三脚架、石棉网
    seg(g, [X - 60, GZ + 6], [X - 74, 520], { width: 3 }); seg(g, [X + 60, GZ + 6], [X + 74, 520], { width: 3 });
    S(g, "rect", { x: X - 78, y: GZ, width: 156, height: 7, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
    // 酒精灯
    S(g, "path", { d: `M${X - 34} 520 L${X - 30} 482 Q${X} 468 ${X + 30} 482 L${X + 34} 520 Z`, fill: "mainS", stroke: "ink", "stroke-width": 2.2, "stroke-linejoin": "round" });
    S(g, "rect", { x: X - 7, y: 462, width: 14, height: 12, fill: "soft", stroke: "ink", "stroke-width": 1.6 });
    seg(g, [X, 462], [X, 454], { width: 2.4 });
    if (heat > 0){ const h = 50 * heat * (0.92 + 0.08 * Math.sin(k * 50 + i)), pts = [];
      for (let j = 0; j <= 14; j++){ const a = Math.PI * j / 14, r = Math.sin(a); pts.push([X - 11 * Math.cos(a) * (0.5 + 0.5 * r), 456 - h * Math.pow(r, 0.8)]); }
      poly(g, pts, { fill: "key", stroke: "none", opacity: 0.9 }); poly(g, pts.map(p => [X + (p[0] - X) * 0.45, 456 - (456 - p[1]) * 0.5]), { fill: "obj", stroke: "none" }); }
    // 烧杯和物质
    S(g, "rect", { x: X - 55, y: surf, width: 110, height: depth, fill: mat.fill });
    if (mat === MAT.sand){ for (let j = 0; j < 46; j++){ const u = (0.31 + j * 0.7548777) % 1, v = (0.47 + j * 0.5698403) % 1; dot(g, [X - 50 + 100 * u, surf + 4 + (depth - 8) * v], { r: 1.8, color: "aux" }); } }
    S(g, "path", { d: `M${X - 62} ${BT - 6} L${X - 55} ${BT} L${X - 55} ${GZ} L${X + 55} ${GZ} L${X + 55} ${BT} L${X + 62} ${BT - 6}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round", "stroke-linecap": "round" });
    // 温度计（玻璃泡浸没，不碰杯底）
    seg(g, [X + 18, 84], [X + 18, TT], { width: 1.6 });
    thermo(g, X + 18, TT, GZ - 16, temp);
    T(g, X - 8, TT + 14, num(temp, 1) + " ℃", { size: 18, anchor: "end", fill: COL[i], weight: 600 });
    T(g, X, 552, mat.n + " " + num(P.m) + " g", { size: 20, anchor: "middle", fill: COL[i], weight: 600 });
  }

  /* ---------- 右下角卡片 ---------- */
  function cardBox(g, op, title){
    const gg = S(g, "g", { opacity: op });
    S(gg, "rect", { x: 500, y: 392, width: 430, height: 186, rx: 10, fill: "soft" });
    T(gg, 518, 424, title, { size: 21, fill: "main", weight: 600, halo: false });
    return gg;
  }

  return {
    id: "phys-specific-heat", subject: "物理", module: "内能", title: "比热容",
    desc: "用相同的酒精灯给质量相同的两种物质（水、食用油、沙子、煤油中选两种）加热，按 Q = cmΔt 算出温度变化，画温度–时间图象，比较吸热本领，引出比热容和 Q = cmΔt 计算。讲比较不同物质吸热情况的实验、比热容时用。",
    kps: ["比较不同物质吸热的情况（实验）", "比热容的概念", "热量的计算 Q = cmΔt", "水的比热容大的应用", "温度–时间图象"],
    params: [
      { key: "a", label: "物质甲", values: ["water", "oil", "sand", "kerosene"], names: ["水", "食用油", "沙子", "煤油"] },
      { key: "b", label: "物质乙", values: ["water", "oil", "sand", "kerosene"], names: ["水", "食用油", "沙子", "煤油"] },
      { key: "m", label: "每种物质的质量", min: 100, max: 500, step: 50, unit: "g" },
      { key: "t", label: "加热时间", min: 2, max: 10, step: 1, unit: "min" } ],
    presets: [
      { name: "水和食用油", p: { a: "water", b: "oil", m: 200, t: 5 } },
      { name: "水和沙子", p: { a: "water", b: "sand", m: 300, t: 4 } },
      { name: "水和煤油，加热时间长", p: { a: "water", b: "kerosene", m: 250, t: 8 } },
      { name: "沙子和食用油", p: { a: "sand", b: "oil", m: 500, t: 6 } },
      { name: "填错的例子（加热太久，超过 100 ℃）", p: { a: "water", b: "sand", m: 100, t: 10 }, bad: true } ],
    validate(P){
      if (P.a === P.b) return `物质甲和物质乙都是“${MAT[P.a].n}”，比较不出差别。请选两种不同的物质。`;
      if (MAT[P.a].c === MAT[P.b].c) return `${MAT[P.a].n}和${MAT[P.b].n}的比热容都约是 2.1×10³ J/(kg·℃)，升温一样快，比较不出差别。请把其中一种换成水或沙子。`;
      const d = build(P);
      for (let i = 0; i < 2; i++) if (d.tf[i] > 100){ const nm = d.mats[i].n, c = Math.min(d.mats[0].c, d.mats[1].c), tmax = Math.floor(80 * c * d.m / Q0 + 1e-9);
        const mmin = Math.ceil(Q0 * P.t / (80 * c) * 1000 / 50 - 1e-9) * 50, fix = tmax >= 2 ? `请把加热时间减到 ${tmax} min 以内，或把质量加大。` : `请把质量加大到 ${mmin} g 以上，或缩短加热时间。`;
        return `加热 ${P.t} min 后${nm}会升到 ${num(d.tf[i], 0)} ℃，超过 100 ℃${nm === "水" ? "（水会沸腾，温度不再升高）" : "（图象只画到 100 ℃）"}。${fix}`; }
      return null;
    },
    stepNames: ["实验装置", "加热相同时间", "升高相同温度", "比热容", "Q = cmΔt", "应用"],
    dur: [1500, 3200, 2600, 2200, 2400, 2200],
    caption(P, s){
      const d = build(P), nA = d.A.n, nB = d.B.n, F = d.mats[d.fastI].n, Sl = d.mats[d.slowI].n;
      switch (s){
        case 0: return `用相同的酒精灯给质量都是 ${num(P.m)} g 的${nA}和${nB}加热，开始时都是 20 ℃。相同时间内它们吸收的热量相同。`;
        case 1: return `加热 ${num(P.t)} min，两者<b>吸收的热量相同</b>，${nA}升高 ${num(d.d[0], 1)} ℃，${nB}升高 ${num(d.d[1], 1)} ℃：<b>${F}升温快</b>。`;
        case 2: return `都升高 ${num(d.d[d.slowI], 1)} ℃：${F}只需加热 ${num(d.tq, 2)} min，${Sl}要 ${num(P.t)} min，<b>${Sl}吸收的热量多</b>。`;
        case 3: return `质量相同的不同物质，升高相同温度吸热不同。用<b>比热容</b> <i>c</i> 表示物质的吸热本领：${Sl}的比热容比${F}大。`;
        case 4: return `吸收的热量 <b><i>Q</i><sub>吸</sub> = <i>cm</i>Δ<i>t</i></b>。代入数值，两者都吸收了 ${sciH(d.Q)} J 的热量，正好相同。`;
        default: return `水的比热容大：吸收（或放出）同样多的热量，水的温度变化小。所以用水作冷却剂、取暖，沿海地区昼夜温差小。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "比热容", { size: 27, fill: "main", weight: 600, halo: false });
      const run = s < 1 ? 0 : s === 1 ? sub(k, 0.1, 0.9) : 1, heat = s === 1 ? 1 : 0;
      const tNow = P.t * run, temps = [T0 + d.d[0] * run, T0 + d.d[1] * run];
      const ag = S(g, "g", { opacity: a0 });
      d.mats.forEach((mat, i) => setup(ag, XS[i], mat, temps[i], i, P, heat * clamp(k * 8, 0, 1), k));
      if (a1 > 0) T(g, 235, 70, "已加热 " + num(tNow, 1) + " min", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0, 0.1) });

      // 温度–时间图象
      const pl = JY.plane({ xmin: 0, xmax: P.t * 1.04, ymin: 0, ymax: d.ymax * 1.06, box: [560, 92, 810, 342], equal: false });
      const busyX = [], busyY = [];
      if (a2 > 0){ busyX.push([pl.sx(d.tq) - 34, pl.sx(d.tq) + 34], [pl.sx(P.t) - 30, pl.sx(P.t) + 30]); }
      busyY.push(pl.sy(T0));
      pl.axes(g, { opacity: a0, progress: a0, xName: "", yName: "温度/℃", busyX, busyY });
      T(g, 842, pl.sy(0) + 7, "`t`/min", { size: 20, opacity: a0 });
      T(g, pl.sx(0) - 9, pl.sy(T0) + 5, "20", { size: 16, anchor: "end", fill: "aux", opacity: a0 });
      if (run > 0){
        [0, 1].forEach(i => seg(g, [pl.sx(0), pl.sy(T0)], [pl.sx(tNow), pl.sy(temps[i])], { color: COL[i], width: 3.6 }));
        // 末端标注，太近就上下错开
        let ys = [pl.sy(temps[0]) + 6, pl.sy(temps[1]) + 6];
        if (Math.abs(ys[0] - ys[1]) < 22){ const mid = (ys[0] + ys[1]) / 2, up = ys[0] < ys[1] ? 0 : 1; ys[up] = mid - 11; ys[1 - up] = mid + 11; }
        [0, 1].forEach(i => { dot(g, [pl.sx(tNow), pl.sy(temps[i])], { r: 4.5, color: COL[i] });
          T(g, pl.sx(tNow) + 10, ys[i], d.mats[i].n + " " + num(temps[i], 1) + " ℃", { size: 17, fill: COL[i], weight: 600, opacity: s === 1 ? sub(k, 0.85, 1) : 1 }); });
      }
      dot(g, [pl.sx(0), pl.sy(T0)], { r: 4.5, color: "ink", opacity: a0 });
      // 升高相同温度
      if (a2 > 0){
        const ts = d.tf[d.slowI], fx = pl.sx(d.tq), sx2 = pl.sx(P.t), y = pl.sy(ts), ax = pl.sy(0), p1 = ease(sub(a2, 0, 0.4)), p2 = sub(a2, 0.35, 0.8);
        seg(g, [pl.sx(0), y], [lerp(pl.sx(0), sx2, p1), y], { color: "aux", width: 2, dash: "6 5" });
        if (p2 > 0){
          seg(g, [fx, y], [fx, lerp(y, ax, p2)], { color: COL[d.fastI], width: 2, dash: "6 5" });
          seg(g, [sx2, y], [sx2, lerp(y, ax, p2)], { color: COL[d.slowI], width: 2, dash: "6 5" });
          dot(g, [fx, y], { r: 5, color: COL[d.fastI] });
          T(g, fx, ax + 24, num(d.tq, 2), { size: 17, anchor: "middle", fill: COL[d.fastI], weight: 600, opacity: sub(a2, 0.6, 1) });
          T(g, sx2, ax + 24, num(P.t), { size: 17, anchor: "middle", fill: COL[d.slowI], weight: 600, opacity: sub(a2, 0.6, 1) });
        }
      }
      // 卡片：比热容 → 计算 → 应用（同一位置，后一张替换前一张）
      if (a3 > 0){
        const gg = cardBox(g, sub(a3, 0, 0.3) * (1 - sub(a4, 0, 0.25)), "比热容：`c` = `Q` / (`m`Δ`t`)");
        const o = sub(a3, 0.3, 0.8);
        T(gg, 518, 462, "单位：J/(kg·℃)，读作焦每千克摄氏度", { size: 18, opacity: o, halo: false });
        [d.slowI, d.fastI].forEach((i, r) => T(gg, 518, 500 + r * 34, `${d.mats[i].n}：${num(d.mats[i].c / 1000, 2)}×10^{3} J/(kg·℃)`, { size: 19, fill: COL[i], weight: 600, opacity: sub(a3, 0.5 + r * 0.2, 0.8 + r * 0.2), halo: false }));
      }
      if (a4 > 0){
        const gg = cardBox(g, sub(a4, 0, 0.3) * (1 - sub(a5, 0, 0.25)), "吸收的热量：`Q`_{吸} = `cm`Δ`t`");
        [0, 1].forEach(i => { const mt = d.mats[i], dt = d.d[i], o = sub(a4, 0.2 + i * 0.25, 0.45 + i * 0.25);
          const t1 = T(gg, 518, 456 + i * 52, `${mt.n}：${num(mt.c / 1000, 2)}×10^{3} J/(kg·℃) × ${num(d.m, 3)} kg × ${num(dt, 2)} ℃`, { size: 17, fill: COL[i], weight: 600, opacity: o, halo: false });
          try { const w = t1.getComputedTextLength(); if (w > 394) t1.setAttribute("font-size", Math.max(15, 17 * 394 / w).toFixed(1)); } catch (e) {}
          T(gg, 600, 480 + i * 52, `${eq(dt)} ${sciT(d.Q)} J`, { size: 17, fill: COL[i], weight: 600, opacity: o, halo: false }); });
        T(gg, 518, 562, "加热时间相同，吸收的热量相同", { size: 19, fill: "key", weight: 600, opacity: sub(a4, 0.8, 1), halo: false });
      }
      if (a5 > 0){
        const gg = cardBox(g, sub(a5, 0, 0.3), "比热容大，温度变化小");
        const r = 1 / d.ratio;
        T(gg, 518, 464, `质量、吸热都相同时，${d.mats[d.fastI].n}升高的温度`, { size: 18, opacity: sub(a5, 0.25, 0.5), halo: false });
        T(gg, 518, 490, `是${d.mats[d.slowI].n}的 ${num(r, 2)} 倍`, { size: 18, opacity: sub(a5, 0.25, 0.5), halo: false });
        T(gg, 518, 526, "· 水的比热容很大：用水作冷却剂、暖气用水供热", { size: 18, opacity: sub(a5, 0.45, 0.75), halo: false });
        T(gg, 518, 558, "· 沿海地区（水多）昼夜温差比内陆（砂石多）小", { size: 18, opacity: sub(a5, 0.65, 0.95), halo: false });
      }
    }
  };
})());
