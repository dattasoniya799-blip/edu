/* 电阻及其影响因素：M、N 间换接不同导体，电流表示数、灯的亮度按电阻算出；控制变量依次比较长度、粗细、材料 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, num, geo, pulse } = JY;
  const U0 = 3, RL = 10;                                           // 两节干电池 3 V，小灯泡电阻按 10 Ω 计
  const MAT = { nicr: { n: "镍铬合金", rho: 1.1, c: "alt" }, mncu: { n: "锰铜合金", rho: 0.44, c: "ok" }, cu: { n: "铜", rho: 0.017, c: "key" } }; // 长 1 m、横截面积 1 mm² 的电阻（Ω，20 ℃）
  const XL = 70, XR = 540, YT = 210, YB = 470, XC = 305, PXM = 80; // 电路框；导体中心；每米多少像素
  const DP = [390, 176], DR = 68;                                  // 电流表表盘
  const IMAX = 0.6;

  const sig = v => Number(v.toPrecision(2));
  function wire(m, L, Sx){ const R = MAT[m].rho * L / Sx; return { m, L, S: Sx, R, I: U0 / (RL + R) }; }
  function build(P){
    const a = wire(P.material, P.L, P.S);
    const b = wire(P.material, P.L <= 1 ? P.L * 2 : P.L / 2, P.S);
    const c = wire(P.material, P.L, P.S <= 1 ? P.S * 2 : P.S / 2);
    const d = wire(P.material === "nicr" ? "mncu" : "nicr", P.L, P.S);
    return { W: [a, b, c, d] };
  }
  const iTxt = w => w.I.toFixed(2) + " A";
  const same = (x, y) => x.I.toFixed(2) === y.I.toFixed(2);       // 电流表上读不出差别
  const nm = v => num(v, 3);

  /* ---------- 电路图符号 ---------- */
  function sym(g, t, c, o = {}){
    const gg = S(g, "g", { opacity: o.opacity, transform: `translate(${c[0]} ${c[1]}) rotate(${o.rot || 0})` });
    if (t === "bat"){
      S(gg, "rect", { x: -4, y: -3, width: 8, height: 6, fill: "bg" });
      S(gg, "line", { x1: 5, y1: -17, x2: 5, y2: 17, stroke: "ink", "stroke-width": 2.6 });
      S(gg, "line", { x1: -5, y1: -9, x2: -5, y2: 9, stroke: "ink", "stroke-width": 6 });
    } else if (t === "bulb"){
      S(gg, "circle", { cx: 0, cy: 0, r: 14, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
      S(gg, "line", { x1: -9.9, y1: -9.9, x2: 9.9, y2: 9.9, stroke: "ink", "stroke-width": 2.2 });
      S(gg, "line", { x1: -9.9, y1: 9.9, x2: 9.9, y2: -9.9, stroke: "ink", "stroke-width": 2.2 });
    } else if (t === "sw"){
      S(gg, "circle", { cx: -18, cy: 0, r: 3.4, fill: "ink" }); S(gg, "circle", { cx: 18, cy: 0, r: 3.4, fill: "ink" });
      S(gg, "line", { x1: -18, y1: 0, x2: 17, y2: -4, stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
    } else {
      S(gg, "circle", { cx: 0, cy: 0, r: 17, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
      T(gg, 0, 7, "A", { size: 21, anchor: "middle", halo: false, weight: 600 });
    }
  }
  const line = (g, a, b, o = {}) => S(g, "line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: o.color || "ink", "stroke-width": o.width || 2.6, "stroke-linecap": "round", opacity: o.opacity });

  /* 第 s 步电路里接的是哪根导体，以及换接的进度 */
  function stateAt(s, k){
    if (s === 0) return { cur: 0, prev: null, t: 1 };
    if (s <= 3) return { cur: s, prev: s - 1, t: k };
    return { cur: 3, prev: null, t: 1 };
  }
  const NAMES = ["a", "b", "c", "d"];

  return {
    id: "phys-elec-resistance", subject: "物理", module: "欧姆定律", title: "电阻及其影响因素",
    desc: "在 M、N 间依次换接导体（给定材料、长度、横截面积，再分别改变长度、粗细、材料），电流表示数和灯的亮度按电阻算出，用控制变量法得出电阻与长度、横截面积、材料的关系。讲“影响电阻大小的因素”实验时用。",
    kps: ["电阻", "影响电阻大小的因素", "控制变量法", "转换法（用电流表示数或灯泡亮度反映电阻大小）"],
    params: [
      { key: "material", label: "导体材料", values: ["nicr", "mncu", "cu"], names: ["镍铬合金", "锰铜合金", "铜"] },
      { key: "L", label: "长度", min: 0.5, max: 2, step: 0.25, unit: "m" },
      { key: "S", label: "横截面积", min: 0.25, max: 2, step: 0.25, unit: "mm²" } ],
    presets: [
      { name: "镍铬合金丝 1 m、0.5 mm²", p: { material: "nicr", L: 1, S: 0.5 } },
      { name: "较长的镍铬合金丝", p: { material: "nicr", L: 2, S: 1 } },
      { name: "锰铜合金丝", p: { material: "mncu", L: 1, S: 0.5 } },
      { name: "铜丝（电阻太小，看不出差别）", p: { material: "cu", L: 1, S: 0.5 } } ],
    stepNames: ["实验电路", "改变长度", "改变粗细", "改变材料", "得出结论"],
    dur: [1800, 2400, 2400, 2400, 1600],
    caption(P, s){
      const { W } = build(P), [a, b, c, d] = W;
      const cmp = (x, y, more, less) => same(x, y) ? `电流表示数几乎不变（${iTxt(x)}）——${MAT[x.m].n}丝电阻太小，看不出差别，实验要选镍铬合金丝` : `电流由 ${iTxt(x)} 变为 ${iTxt(y)}，<b>${y.R > x.R ? more : less}</b>`;
      switch (s){
        case 0: return `把导体 <i>a</i>（${MAT[a.m].n}，${nm(a.L)} m，${nm(a.S)} mm²）接在 <i>M</i>、<i>N</i> 间。电阻越大，电流越小、灯越暗，用<b>电流表示数</b>反映电阻大小。`;
        case 1: return `换成 <i>b</i>：材料、横截面积不变，长度变为 ${nm(b.L)} m。${cmp(a, b, "导体越长，电阻越大", "导体越短，电阻越小")}。`;
        case 2: return `换成 <i>c</i>：材料、长度不变，横截面积变为 ${nm(c.S)} mm²。${cmp(a, c, "导体越细，电阻越大", "导体越粗，电阻越小")}。`;
        case 3: return `换成 <i>d</i>：长度、横截面积不变，材料换成${MAT[d.m].n}。电流由 ${iTxt(a)} 变为 ${iTxt(d)}，<b>电阻与材料有关</b>。`;
        default: return `<b>电阻是导体本身的一种性质</b>，由材料、长度、横截面积决定（还与温度有关），与它两端的电压、通过的电流无关。`;
      }
    },
    draw(g, P, s, k){
      const { W } = build(P), st = stateAt(s, k);
      T(g, 24, 38, "电阻及其影响因素", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a4 = vis(s, k, 4);
      const cop = sub(a0, 0, 0.5);

      // 换接：旧导体淡出 → 接线夹移动 → 新导体出现 → 电流变化
      const cw = W[st.cur], pw = st.prev == null ? cw : W[st.prev], t = st.t;
      const tOut = st.prev == null ? 1 : sub(t, 0, 0.3), tMove = st.prev == null ? 1 : ease(sub(t, 0.2, 0.5)), tIn = st.prev == null ? sub(a0, 0.3, 0.7) : sub(t, 0.45, 0.75);
      const tI = st.prev == null ? ease(sub(a0, 0.5, 0.9)) : ease(sub(t, 0.6, 0.9));
      const half = lerp(pw.L, cw.L, tMove) * PXM / 2, M = [XC - half, YB], N = [XC + half, YB];
      const Inow = st.prev == null ? cw.I * tI : lerp(pw.I, cw.I, tI);

      // ---- 电路 ----
      const cg = S(g, "g", { opacity: cop });
      line(cg, [XL, YT], [XR, YT]); line(cg, [XL, YT], [XL, YB]); line(cg, [XR, YT], [XR, YB]);
      line(cg, [XL, YB], M); line(cg, N, [XR, YB]);
      sym(cg, "bat", [XL, 340], { rot: -90 });
      T(cg, XL - 22, 332, "+", { size: 18, anchor: "middle", fill: "key", weight: 600 });
      T(cg, XL - 22, 360, "−", { size: 18, anchor: "middle", weight: 600 });
      sym(cg, "sw", [130, YT]); T(cg, 130, YT + 30, "`S`", { size: 20, anchor: "middle" });
      // 灯：亮度按功率 I²R 画
      const P0 = (U0 / RL) ** 2 * RL, br = clamp(Inow * Inow * RL / P0, 0, 1), BL = [230, YT];
      if (br > 0.01){
        S(cg, "circle", { cx: BL[0], cy: BL[1], r: 16 + 16 * br, fill: "keyS", opacity: 0.25 + 0.6 * br });
        for (let i = 0; i < 8; i++){ const an = i * Math.PI / 4 + Math.PI / 8, r0 = 20, r1 = 22 + 16 * br;
          if (Math.abs(Math.sin(an)) < 0.4) continue;               // 不画在导线方向上
          line(cg, [BL[0] + r0 * Math.cos(an), BL[1] + r0 * Math.sin(an)], [BL[0] + r1 * Math.cos(an), BL[1] + r1 * Math.sin(an)], { color: "key", width: 2.2, opacity: br }); }
      }
      sym(cg, "bulb", BL);
      sym(cg, "A", [DP[0], YT]);
      // 电流表表盘
      const dg = S(g, "g", { opacity: cop });
      S(dg, "rect", { x: DP[0] - 86, y: 62, width: 172, height: 126, rx: 10, fill: "soft", stroke: "ink", "stroke-width": 2 });
      const pt = (r, f) => { const an = geo.rad(-140 + 100 * f); return [DP[0] + r * Math.cos(an), DP[1] + r * Math.sin(an)]; };
      for (let i = 0; i <= 30; i++){ const L = i % 10 === 0 ? 11 : i % 5 === 0 ? 8 : 5; line(dg, pt(DR, i / 30), pt(DR - L, i / 30), { width: i % 5 ? 1 : 1.8 }); }
      [0, 0.2, 0.4, 0.6].forEach(v => { const p = pt(DR + 14, v / IMAX); T(dg, p[0], p[1] + 5, num(v), { size: 16, anchor: "middle", halo: false }); });
      T(dg, DP[0] - 60, DP[1] + 4, "A", { size: 17, anchor: "middle", weight: 600, halo: false });
      const tip = pt(DR - 4, clamp(Inow / IMAX, 0, 1));
      line(g, DP, tip, { color: "key", width: 2.6, opacity: cop }); S(g, "circle", { cx: DP[0], cy: DP[1], r: 5, fill: "ink", opacity: cop });
      T(g, DP[0] + 98, 140, Inow.toFixed(2) + " A", { size: 24, fill: "key", weight: 600, opacity: sub(a0, 0.6, 1) });
      T(g, DP[0] + 98, 166, "电流表示数", { size: 16, fill: "aux", opacity: sub(a0, 0.6, 1) });

      // 被测导体
      const wcol = (w, op, show) => { if (op <= 0) return;
        line(g, M, N, { color: MAT[w.m].c, width: 7 * Math.sqrt(w.S), opacity: op * show }); };
      if (st.prev != null) wcol(pw, 1 - tOut, 1);
      wcol(cw, tIn, 1);
      [M, N].forEach((p, i) => { S(g, "circle", { cx: p[0], cy: p[1], r: 6.5, fill: "bg", stroke: "ink", "stroke-width": 2.4, opacity: cop });
        T(g, p[0] + (i ? 4 : -4), p[1] - 14, i ? "`N`" : "`M`", { size: 19, anchor: i ? "start" : "end", opacity: cop }); });
      const lw = st.prev == null || tIn > 0.5 ? cw : pw, li = W.indexOf(lw), lop = st.prev == null ? tIn : (tIn > 0.5 ? sub(tIn, 0.5, 1) : 1 - sub(tOut, 0, 1));
      T(g, XC, 512, "导体 `" + NAMES[li] + "`", { size: 20, anchor: "middle", fill: MAT[lw.m].c, weight: 600, opacity: lop });
      T(g, XC, 540, `${MAT[lw.m].n}，${nm(lw.L)} m，${nm(lw.S)} mm^{2}`, { size: 18, anchor: "middle", opacity: lop });
      if (s >= 1 && s <= 3 && st.t < 1) pulse(g, [XC, YB], sub(t, 0.45, 0.9), MAT[cw.m].c, 14);

      // ---- 右侧：记录表 ----
      const X0 = 588, cx = [612, 682, 758, 836, 906], rowY = [146, 180, 214, 248];
      const tg = S(g, "g", { opacity: sub(a0, 0.4, 0.8) });
      S(tg, "rect", { x: X0, y: 86, width: 352, height: 180, rx: 8, fill: "soft" });
      ["导体", "材料", "长度", "横截面积", "电流"].forEach((h, i) => T(tg, cx[i], 112, h, { size: 16, anchor: "middle", fill: "aux", halo: false }));
      S(tg, "line", { x1: X0 + 8, y1: 124, x2: X0 + 344, y2: 124, stroke: "aux", "stroke-width": 1.2 });
      const chg = [null, 2, 3, 1];                                   // 每行与 a 不同的那一列
      W.forEach((w, r) => {
        const op = r === 0 ? sub(a0, 0.6, 1) : sub(vis(s, k, r), 0.7, 1);
        if (op <= 0) return;
        const cells = ["`" + NAMES[r] + "`", MAT[w.m].n, nm(w.L) + " m", nm(w.S) + " mm^{2}", iTxt(w)];
        cells.forEach((c, i) => { const hot = chg[r] === i, cur = i === 4;
          T(g, cx[i], rowY[r], c, { size: 17, anchor: "middle", fill: hot ? "key" : cur ? "main" : "ink", weight: hot || cur ? 600 : 400, opacity: op, halo: false }); });
      });

      // ---- 右下：每一步的比较 / 结论 ----
      const [a] = W, fmtR = w => num(sig(w.R), 4) + " Ω";
      const note = (r, op) => {
        if (op <= 0) return;
        const w = W[r], kept = ["", "材料、横截面积相同", "材料、长度相同", "长度、横截面积相同"][r];
        const what = r === 1 ? (w.L > a.L ? "更长" : "更短") : r === 2 ? (w.S > a.S ? "更粗" : "更细") : "材料不同";
        const ng = S(g, "g", { opacity: op });
        T(ng, X0, 316, "比较 `a`、`" + NAMES[r] + "`：" + kept, { size: 19, halo: false });
        if (same(a, w)){
          T(ng, X0, 352, "`" + NAMES[r] + "` " + what + "，电流几乎不变", { size: 21, fill: "key", weight: 600, halo: false });
          T(ng, X0, 384, MAT[a.m].n + "丝电阻太小，看不出差别", { size: 19, halo: false });
        } else {
          T(ng, X0, 352, "`" + NAMES[r] + "` " + what + "：电流" + (w.I < a.I ? "变小" : "变大"), { size: 21, halo: false });
          T(ng, X0, 386, "→ 电阻" + (w.R > a.R ? "更大" : "更小"), { size: 23, fill: "key", weight: 600, halo: false });
        }
        T(ng, X0, 420, "（电阻约 `R`_{a} = " + fmtR(a) + "，`R`_{" + NAMES[r] + "} = " + fmtR(w) + "）", { size: 17, fill: "aux", halo: false });
      };
      for (let r = 1; r <= 3; r++) note(r, s === r ? sub(k, 0.7, 1) : s === r + 1 && r < 3 ? 1 - sub(k, 0, 0.3) : s === 4 && r === 3 ? 1 - sub(k, 0, 0.3) : 0);
      if (a4 > 0){
        const og = S(g, "g", { opacity: sub(a4, 0.3, 0.8) });
        S(og, "rect", { x: X0, y: 290, width: 352, height: 250, rx: 10, fill: "soft" });
        S(og, "rect", { x: X0, y: 290, width: 6, height: 250, fill: "key" });
        T(og, X0 + 20, 326, "电阻是导体本身的性质", { size: 22, fill: "key", weight: 600, halo: false });
        T(og, X0 + 20, 366, "· 与材料有关", { size: 19, halo: false });
        T(og, X0 + 20, 400, "· 长度越长，电阻越大", { size: 19, halo: false });
        T(og, X0 + 20, 434, "· 横截面积越大，电阻越小", { size: 19, halo: false });
        T(og, X0 + 20, 468, "· 还与温度有关", { size: 19, halo: false });
        T(og, X0 + 20, 512, "与电压、电流无关", { size: 21, fill: "ok", weight: 600, halo: false });
      }
    }
  };
})());
