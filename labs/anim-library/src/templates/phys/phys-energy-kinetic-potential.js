/* 动能和势能的影响因素：钢球撞木块 / 重物砸木桩，两组对比，控制变量法与转换法 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, seg, poly, pulse } = JY;
  const EMAX = 300 * 30;                         // m×h 的最大值（g·cm），用来定比例：木块滑行距离、木桩下陷深度都与 m·h 成正比
  /* 动能：两行，每行一个斜面 + 水平面 */
  const KB = [250, 425], RX0 = 60, RX1 = 280, RH = 145, KPX = 4.5, BX0 = 330, BW = 44, BH = 30, SMAX = 500;
  /* 势能：两列，沙箱 + 木桩 */
  const PC = [250, 690], SAND0 = 345, SAND1 = 482, STK0 = 300, STW = 24, STL = 80, PPX = 6, DMAX = 80;
  const EXP = {
    ke_m: { kind: "ke", vary: "m", name: "动能与质量", concl: ["速度相同时，质量越大，动能越大"], keep: "速度（下滑高度）" },
    ke_v: { kind: "ke", vary: "h", name: "动能与速度", concl: ["质量相同时，速度越大，动能越大"], keep: "质量" },
    pe_m: { kind: "pe", vary: "m", name: "重力势能与质量", concl: ["高度相同时，质量越大，重力势能越大"], keep: "高度" },
    pe_h: { kind: "pe", vary: "h", name: "重力势能与高度", concl: ["质量相同时，高度越高，重力势能越大"], keep: "质量" } };

  function derive(P){
    const e = EXP[P.exp], ke = e.kind === "ke";
    const m = e.vary === "m" ? [P.m1, P.m2] : [P.m1, P.m1], h = e.vary === "h" ? [P.h1, P.h2] : [P.h1, P.h1];
    const E = [m[0] * h[0], m[1] * h[1]], big = E[1] > E[0] ? 1 : 0;
    return { ...e, ke, m, h, E, big, dist: E.map(x => x / EMAX * (ke ? SMAX : DMAX)) };
  }
  const rb = m => 8 + m / 25;                    // 钢球半径随质量
  const ws = m => 26 + m / 10;                   // 重物边长随质量
  const sym = (d, i) => d.ke ? `\`s\`_{${i + 1}}` : `\`d\`_{${i + 1}}`;

  /* 斜面上的钢球：u 从 0（释放点）到 1（到达斜面底），之后 u 从 1 到 2 在水平面上滚到木块边 */
  function ballPos(d, r, u){
    const Br = KB[r], R = rb(d.m[r]), Hpx = d.h[r] * KPX, A = [RX0, Br - RH], B = [RX1, Br];
    const dir = JY.geo.unit(JY.geo.sub(B, A)), n = [dir[1], -dir[0]];
    const t0 = 1 - Hpx / RH, rel = JY.geo.lerp(A, B, t0);
    if (u <= 1){ const p = JY.geo.lerp(rel, B, u); return { c: [p[0] + n[0] * R, p[1] + n[1] * R], rel, R }; }
    const xe = BX0 - R, x0 = B[0] + n[0] * R; return { c: [lerp(x0, xe, u - 1), Br - R], rel, R };
  }
  /* 第 r 组在进度 t（0→1）时的状态 */
  function stateKE(d, r, t){
    const tb = sub(t, 0, 0.42), tf = sub(t, 0.42, 0.52), ts = sub(t, 0.52, 1);
    const u = t < 0.42 ? tb * tb : 1 + tf;
    return { ball: ballPos(d, r, u), block: BX0 + d.dist[r] * easeOut(ts), moving: t > 0 && t < 1 };
  }
  function statePE(d, r, t){
    const tf = sub(t, 0, 0.6), ts = sub(t, 0.6, 1), Hpx = d.h[r] * PPX, sink = d.dist[r] * easeOut(ts);
    const top = STK0 + sink, wb = tf < 1 ? STK0 - Hpx + Hpx * tf * tf : top;
    return { top, wb };
  }

  return {
    id: "phys-energy-kinetic-potential", subject: "物理", module: "功和机械能", title: "动能和势能的影响因素",
    desc: "探究动能（钢球从斜面滚下撞木块）或重力势能（重物落下砸木桩）与质量、速度、高度的关系。给出探究哪一项和两组的质量、高度，两组对比，木块被推出的距离、木桩陷入的深度按 m·h 真实计算；最后给出结论和控制变量法、转换法。",
    kps: ["探究动能的大小与哪些因素有关", "探究重力势能的大小与哪些因素有关", "控制变量法", "转换法"],
    params: [
      { key: "exp", label: "探究", values: ["ke_m", "ke_v", "pe_m", "pe_h"], names: ["动能与质量", "动能与速度", "重力势能与质量", "重力势能与高度"] },
      { key: "m1", label: "第一组质量 m₁", min: 100, max: 300, step: 50, unit: "g" },
      { key: "m2", label: "第二组质量 m₂（只在探究质量时用）", min: 100, max: 300, step: 50, unit: "g" },
      { key: "h1", label: "第一组高度 h₁", min: 10, max: 30, step: 5, unit: "cm" },
      { key: "h2", label: "第二组高度 h₂（只在探究速度、高度时用）", min: 10, max: 30, step: 5, unit: "cm" } ],
    presets: [
      { name: "动能与质量", p: { exp: "ke_m", m1: 100, m2: 200, h1: 20, h2: 20 } },
      { name: "动能与速度", p: { exp: "ke_v", m1: 150, m2: 150, h1: 10, h2: 25 } },
      { name: "重力势能与质量", p: { exp: "pe_m", m1: 300, m2: 150, h1: 25, h2: 25 } },
      { name: "重力势能与高度", p: { exp: "pe_h", m1: 200, m2: 200, h1: 10, h2: 30 } },
      { name: "填错的例子（探究质量，两次质量却相同）", p: { exp: "ke_m", m1: 200, m2: 200, h1: 20, h2: 20 }, bad: true } ],
    validate(P){
      const e = EXP[P.exp];
      if (e.vary === "m" && P.m1 === P.m2) return `探究${e.name}的关系，两组的质量必须不同，现在 m₁ = m₂ = ${num(P.m1)} g。请改 m₂。`;
      if (e.vary === "h" && P.h1 === P.h2) return `探究${e.name}的关系，两组的${e.kind === "ke" ? "下滑" : "下落"}高度必须不同，现在 h₁ = h₂ = ${num(P.h1)} cm。请改 h₂。`;
      return null;
    },
    stepNames: ["实验装置", "第一组", "第二组", "比较", "结论", "用到的方法"],
    dur: [1300, 2000, 2000, 1300, 1300, 1300],
    caption(P, s){
      const d = derive(P), m = d.m.map(x => num(x)), h = d.h.map(x => num(x)), mm = d.big ? "第二组" : "第一组";
      const thing = d.ke ? "钢球" : "重物", sv = d.ke ? "<i>s</i>" : "<i>d</i>";
      switch (s){
        case 0: return d.ke ? `让钢球从斜面上由静止滚下，撞击水平面上的木块。<b>木块被推得越远，钢球的动能越大</b>。`
          : `让重物从高处由静止落下砸在木桩上。<b>木桩陷入沙中越深，重物的重力势能越大</b>。`;
        case 1: return `第一组：质量 ${m[0]} g 的${thing}从 ${h[0]} cm 高处${d.ke ? "滚下，把木块推出" : "落下，把木桩砸进沙中"} ${sv}<sub>1</sub>。`;
        case 2: return d.vary === "m" ? `第二组：换成质量 ${m[1]} g 的${thing}，仍从 ${h[1]} cm 高处${d.ke ? "滚下，到达水平面时速度相同" : "落下"}。`
          : d.ke ? `第二组：同一个钢球改从 ${h[1]} cm 高处滚下，到达水平面时速度${d.h[1] > d.h[0] ? "更大" : "更小"}。`
          : `第二组：同一个重物改从 ${h[1]} cm 高处落下。`;
        case 3: return `${sv}<sub>${d.big + 1}</sub> &gt; ${sv}<sub>${2 - d.big}</sub>：<b>${mm}${thing}的${d.ke ? "动能" : "重力势能"}更大</b>。` +
          (d.vary === "m" ? `${mm}的质量大。` : d.ke ? `${mm}到达水平面时速度大。` : `${mm}的高度高。`);
        case 4: return `结论：<b>${d.concl[0]}</b>。`;
        default: return `控制变量法：只改变${d.vary === "m" ? "质量" : d.ke ? "速度（下滑高度）" : "高度"}，保持${d.keep}不变。转换法：用${d.ke ? "木块被推出的距离" : "木桩陷入的深度"}反映${d.ke ? "动能" : "重力势能"}的大小。`;
      }
    },
    draw(g, P, s, k){
      const d = derive(P), a = [0, 1, 2, 3, 4, 5].map(i => vis(s, k, i));
      T(g, 24, 38, d.ke ? "动能的大小与哪些因素有关" : "重力势能的大小与哪些因素有关", { size: 27, fill: "main", weight: 600, halo: false });
      const prog = r => s > r + 1 ? 1 : s === r + 1 ? k : 0;           // 第 r 组的实验进度
      const lab = r => `第${r ? "二" : "一"}组：\`m\`_{${r + 1}} = ${num(d.m[r])} g，\`h\`_{${r + 1}} = ${num(d.h[r])} cm`;

      if (d.ke){
        for (let r = 0; r < 2; r++){
          const Br = KB[r], t = prog(r), st = stateKE(d, r, t), R = rb(d.m[r]);
          // 斜面与水平面
          poly(g, [[RX0, Br - RH], [RX1, Br], [RX0, Br]], { fill: "soft", stroke: "none" });
          poly(g, [[RX0, Br], [RX0, Br - RH], [RX1, Br], [920, Br]], { close: false, width: 2.6 });
          seg(g, [RX0 - 10, Br], [RX1, Br], { width: 2.6 });
          // 高度
          const rel = st.ball.rel;
          seg(g, rel, [rel[0], Br], { color: "aux", width: 2, dash: "6 5" });
          T(g, rel[0] + 5, Br - d.h[r] * KPX / 2 + 7, `\`h\`_{${r + 1}}`, { size: 19, fill: "ink" });
          T(g, 920, Br - 84, lab(r), { size: 19, anchor: "end", fill: r === 0 ? "main" : "alt", weight: 600 });
          // 释放点虚影
          if (t > 0){ const c0 = ballPos(d, r, 0).c; S(g, "circle", { cx: c0[0], cy: c0[1], r: R, fill: "none", stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "5 4" }); }
          // 木块
          if (t > 0 && st.block > BX0 + 1) S(g, "rect", { x: BX0, y: Br - BH, width: BW, height: BH, fill: "none", stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "5 4" });
          S(g, "rect", { x: st.block, y: Br - BH, width: BW, height: BH, rx: 2, fill: "obj", stroke: "ink", "stroke-width": 2.4 });
          T(g, st.block + BW / 2, Br - BH - 9, "木块", { size: 16, anchor: "middle", fill: "aux", opacity: s === 0 ? 1 : 0 });
          // 钢球
          S(g, "circle", { cx: st.ball.c[0], cy: st.ball.c[1], r: R, fill: r === 0 ? "main" : "alt", stroke: "ink", "stroke-width": 2 });
          if (s === r + 1 && t < 0.15) pulse(g, st.ball.c, t / 0.15, "key", R);
          // 推出的距离
          if (a[3] > 0){
            const o = sub(a[3], 0, 0.6), y = Br + 22, x1 = BX0 + d.dist[r];
            seg(g, [BX0, y - 8], [BX0, y + 8], { color: "key", width: 2, opacity: o });
            seg(g, [x1, y - 8], [x1, y + 8], { color: "key", width: 2, opacity: o });
            seg(g, [BX0, y], [lerp(BX0, x1, ease(o)), y], { color: "key", width: 2.6 });
            T(g, (BX0 + x1) / 2, y + 26, sym(d, r), { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(a[3], 0.4, 1) });
          }
        }
      } else {
        for (let r = 0; r < 2; r++){
          const cx = PC[r], t = prog(r), st = statePE(d, r, t), Hpx = d.h[r] * PPX, w = ws(d.m[r]), col = r === 0 ? "main" : "alt";
          // 沙箱
          S(g, "rect", { x: cx - 110, y: SAND0, width: 220, height: SAND1 - SAND0, fill: "shade" });
          for (let i = 0; i < 30; i++){ const fx = (Math.sin(i * 12.9898) * 43758.5453) % 1, fy = (Math.sin(i * 78.233) * 12345.678) % 1, x = cx - 100 + Math.abs(fx) * 200, y = SAND0 + 10 + Math.abs(fy) * (SAND1 - SAND0 - 18); if (Math.abs(x - cx) < 22) continue; S(g, "circle", { cx: x, cy: y, r: 1.8, fill: "aux" }); }
          poly(g, [[cx - 110, SAND0 - 14], [cx - 110, SAND1], [cx + 110, SAND1], [cx + 110, SAND0 - 14]], { close: false, width: 2.6 });
          // 原来木桩顶的位置
          if (st.top > STK0 + 0.5) seg(g, [cx - 30, STK0], [cx + 30, STK0], { color: "aux", width: 1.8, dash: "5 4" });
          // 木桩
          S(g, "rect", { x: cx - STW / 2, y: st.top, width: STW, height: STL, fill: "obj", stroke: "ink", "stroke-width": 2.2 });
          poly(g, [[cx - STW / 2, st.top + STL], [cx, st.top + STL + 14], [cx + STW / 2, st.top + STL]], { fill: "obj", stroke: "ink", width: 2.2 });
          S(g, "rect", { x: cx - 110 + 1.5, y: SAND0, width: 220 - 3, height: 2.5, fill: "ink" });
          // 高度
          const yRel = STK0 - Hpx;
          seg(g, [cx + w / 2 + 6, yRel], [cx + 52, yRel], { color: "aux", width: 1.6, dash: "4 4" });
          seg(g, [cx + 46, yRel], [cx + 46, STK0], { color: "aux", width: 2, dash: "6 5" });
          T(g, cx + 54, (yRel + STK0) / 2 + 7, `\`h\`_{${r + 1}}`, { size: 19 });
          if (t > 0) S(g, "rect", { x: cx - w / 2, y: yRel - w, width: w, height: w, fill: "none", stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "5 4" });
          // 重物
          S(g, "rect", { x: cx - w / 2, y: st.wb - w, width: w, height: w, rx: 3, fill: col, stroke: "ink", "stroke-width": 2 });
          if (t === 0) seg(g, [cx, st.wb - w], [cx, 54], { width: 1.6 });
          T(g, cx - 200, 140, `第${r ? "二" : "一"}组`, { size: 20, fill: col, weight: 600 });
          T(g, cx - 200, 172, `\`m\`_{${r + 1}} = ${num(d.m[r])} g`, { size: 19, fill: col });
          T(g, cx - 200, 202, `\`h\`_{${r + 1}} = ${num(d.h[r])} cm`, { size: 19, fill: col });
          if (s === 0 && r === 0) T(g, cx + 24, SAND0 - 30, "木桩", { size: 16, fill: "aux" });
          // 陷入深度
          if (a[3] > 0){
            const o = sub(a[3], 0, 0.6), x = cx - Math.max(w, STW) / 2 - 14, y1 = STK0 + d.dist[r];
            seg(g, [x - 6, STK0], [x + 6, STK0], { color: "key", width: 2, opacity: o });
            seg(g, [x - 6, y1], [x + 6, y1], { color: "key", width: 2, opacity: o });
            seg(g, [x, STK0], [x, lerp(STK0, y1, ease(o))], { color: "key", width: 2.6 });
            T(g, x - 10, (STK0 + y1) / 2 + 7, sym(d, r), { size: 20, anchor: "end", fill: "key", weight: 600, opacity: sub(a[3], 0.4, 1) });
          }
        }
      }

      // 下方：比较 → 结论 → 方法
      if (a[3] > 0){
        const b = d.big, txt = `${sym(d, b)} > ${sym(d, 1 - b)}，第${b ? "二" : "一"}组${d.ke ? "钢球的动能" : "重物的重力势能"}更大`;
        T(g, 480, 510, txt, { size: 23, anchor: "middle", fill: "key", weight: 600, opacity: sub(a[3], 0.4, 1) });
      }
      if (a[4] > 0) T(g, 480, 546, "结论：" + d.concl[0], { size: 26, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a[4], 0, 0.7) });
      if (a[5] > 0) T(g, 480, 576, `控制变量法：只改变${d.vary === "m" ? "质量" : d.ke ? "速度" : "高度"}　·　转换法：用${d.ke ? "木块被推出的距离" : "木桩陷入的深度"}表示${d.ke ? "动能" : "重力势能"}`,
        { size: 19, anchor: "middle", fill: "alt", opacity: sub(a[5], 0, 0.7) });
    }
  };
})());
