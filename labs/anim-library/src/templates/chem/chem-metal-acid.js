/* 金属与酸的反应 —— 镁、锌、铁、铜与稀盐酸；氢气质量–时间图象 */
JY.register((() => {
  const { S, T, ease, clamp, lerp, vis, sub, num, seg, dot, pulse } = JY;
  // 物质本身的颜色（规范允许），都配 ink 描边
  const FE_SOL = "#BFE3A0";
  const MET = [
    { e: "Mg", cn: "镁", A: 24, rate: 6, bub: 11, sp: 2.4, col: "main", fill: "#DCE0E3" },
    { e: "Zn", cn: "锌", A: 65, rate: 2, bub: 6, sp: 1.4, col: "ok", fill: "#A9B2B9" },
    { e: "Fe", cn: "铁", A: 56, rate: 1, bub: 3, sp: 0.8, col: "alt", fill: "#6C7379" },
    { e: "Cu", cn: "铜", A: 64, rate: 0, bub: 0, sp: 0, col: "aux", fill: "#C77B3B" } ];
  const TX = [90, 190, 290, 390], TT = 76, TBm = 290, TW = 22, LQ = 170;   // 试管中心、管口、管底、半径、液面
  const GBOX = [560, 318, 880, 548];
  const fmt = x => num(x, x < 0.1 ? 3 : 2);

  function build(P){
    const mode = P.mode, m = P.mass == null ? 6.5 : P.mass, a = P.hcl == null ? 7.3 : P.hcl;
    const act = MET.slice(0, 3);
    let F, tEnd, yTop;
    if (mode === "rate"){ F = act.map(() => Infinity); yTop = 1.1; tEnd = 0.9 / act[0].rate; }
    else {
      F = mode === "equalMass" ? act.map(M => m * 2 / M.A) : act.map(() => a * 2 / 73);
      const tf = act.map((M, i) => F[i] / M.rate); tEnd = Math.max(...tf) * 1.45; yTop = Math.max(...F) * 1.28;
    }
    return { mode, m, a, act, F, tEnd, yTop, h2acid: a * 2 / 73 };
  }

  function tube(g, x, liqFill, liqOp){
    const r = TW;
    const body = `M${x - r} ${TT} L${x - r} ${TBm - r} A${r} ${r} 0 0 0 ${x + r} ${TBm - r} L${x + r} ${TT}`;
    if (liqOp > 0) S(g, "path", { d: `M${x - r + 2} ${LQ} L${x - r + 2} ${TBm - r} A${r - 2} ${r - 2} 0 0 0 ${x + r - 2} ${TBm - r} L${x + r - 2} ${LQ} Z`, fill: liqFill, opacity: liqOp });
    S(g, "path", { d: body, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    S(g, "path", { d: `M${x - r - 5} ${TT - 3} L${x - r} ${TT} M${x + r + 5} ${TT - 3} L${x + r} ${TT}`, stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
  }
  function metal(g, i, x, y, o){
    const M = MET[i], gg = S(g, "g", { opacity: o, transform: `translate(${x} ${y})` }), st = { stroke: "ink", "stroke-width": 1.6, fill: M.fill };
    if (M.e === "Mg") S(gg, "path", { d: "M-13 -2 L11 -12 L14 -6 L-10 4 Z", ...st });                     // 镁条
    else if (M.e === "Zn") [[-8, 0, 6], [6, -1, 6.5], [-1, -9, 5.5]].forEach(([dx, dy, r]) => S(gg, "circle", { cx: dx, cy: dy, r, ...st }));   // 锌粒
    else if (M.e === "Fe") S(gg, "path", { d: "M-12 2 L-6 -8 L4 -10 L12 -2 L8 5 L-4 6 Z", ...st });       // 铁片
    else S(gg, "path", { d: "M-12 4 L-9 -8 L11 -6 L12 5 Z", ...st });                                        // 铜片
  }
  /* 方程式一行：parts 里 "=" 画成等号，"+" 两边留空。返回各物质的中心 x 和总宽 */
  function eqLine(g, x0, y, parts, o = {}){
    const size = o.size || 21, gg = S(g, "g", { opacity: o.opacity }), cs = []; let x = x0;
    parts.forEach(p => {
      if (p === "="){ x += 8; S(gg, "line", { x1: x, y1: y - size * 0.42, x2: x + 36, y2: y - size * 0.42, stroke: "ink", "stroke-width": 2 });
        S(gg, "line", { x1: x, y1: y - size * 0.2, x2: x + 36, y2: y - size * 0.2, stroke: "ink", "stroke-width": 2 }); x += 44; }
      else if (p === "+"){ x += 9; const t = T(gg, x, y, "+", { size, halo: false }); x += t.getComputedTextLength() + 9; }
      else { const t = T(gg, x, y, p, { size, weight: 600, halo: false, fill: o.fill }); const w = t.getComputedTextLength(); cs.push(x + w / 2); x += w; }
    });
    return { w: x - x0, cs };
  }
  // 曲线末端的名字：按 y 排开，至少隔 19 像素
  function spread(items, minGap, top){
    items.sort((p, q) => q.y - p.y);                         // 从下往上
    for (let i = 0; i < items.length; i++){ if (i && items[i].y > items[i - 1].y - minGap) items[i].y = items[i - 1].y - minGap; }
    const over = top - items[items.length - 1].y; if (over > 0) items.forEach(it => it.y += over);   // 顶上出界就整体往下挪
    return items;
  }

  return {
    id: "chem-metal-acid", subject: "化学", module: "金属和金属材料", title: "金属与酸的反应",
    desc: "镁、锌、铁、铜分别放入稀盐酸，比较产生气泡的快慢，写出方程式（铁生成 FeCl₂，溶液浅绿色），认识置换反应，再按数值画氢气质量–时间图象：比较快慢 / 等质量金属与足量酸 / 足量金属与等量酸。",
    kps: ["金属与酸的反应", "金属活动性顺序", "置换反应", "氢气质量–时间图象题", "等质量金属与足量酸产生氢气的比较"],
    params: [
      { key: "mode", label: "展示", values: ["rate", "equalMass", "equalAcid"], names: ["比较四种金属反应的快慢", "等质量的金属与足量的酸", "足量的金属与等量的酸"] },
      { key: "mass", label: "金属质量（等质量时）", min: 1, max: 13, step: 0.5, unit: "g", optional: true },
      { key: "hcl", label: "盐酸中 HCl 的质量（等量酸时）", min: 1, max: 14.6, step: 0.1, unit: "g", optional: true } ],
    presets: [
      { name: "比较反应快慢", p: { mode: "rate" } },
      { name: "等质量金属、足量酸", p: { mode: "equalMass", mass: 6.5 } },
      { name: "足量金属、等量酸", p: { mode: "equalAcid", hcl: 7.3 } },
      { name: "等质量金属各 2.4 g", p: { mode: "equalMass", mass: 2.4 } } ],
    stepNames: ["放入稀盐酸", "比较快慢", "化学方程式", "置换反应", "氢气质量图象", "结论"],
    dur: [1400, 2000, 1600, 1400, 1800, 1300],
    caption(P, s){
      const b = build(P);
      switch (s){
        case 0: return `取大小相同的镁、锌、铁、铜，分别放入四支盛有<b>等体积、同浓度稀盐酸</b>的试管中。`;
        case 1: return `镁产生气泡最快最剧烈，锌较快，铁很慢，铜<b>没有气泡</b>。活动性：<b>镁 &gt; 锌 &gt; 铁 &gt; 铜</b>。`;
        case 2: return `生成的气体是氢气。铁与盐酸反应生成的是<b>氯化亚铁 FeCl<sub>2</sub></b>，溶液由无色变成<b>浅绿色</b>。`;
        case 3: return `一种单质与一种化合物反应，生成另一种单质和另一种化合物，这类反应叫<b>置换反应</b>。`;
        case 4: return b.mode === "rate" ? `画出氢气质量随时间变化的图象：金属越活泼，反应越快，<b>曲线越陡</b>。铜不反应，图象就是横轴。`
          : b.mode === "equalMass" ? `各取 ${num(b.m)} g 金属，盐酸足量。镁的曲线最陡、最先变平；最终氢气 <b>Mg &gt; Fe &gt; Zn</b>。`
          : `金属足量，盐酸里都含 ${num(b.a)} g HCl。曲线陡的先变平，但<b>最终氢气一样多</b>，都是 ${fmt(b.h2acid)} g。`;
        default: return b.mode === "rate" ? `结论：排在氢前面的金属能置换出盐酸中的氢，<b>越靠前反应越剧烈</b>；铜排在氢后面，不反应。`
          : b.mode === "equalMass" ? `结论：等质量的 +2 价金属与足量酸反应，<b>相对原子质量越小，生成的氢气越多</b>。`
          : `结论：金属足量时，氢气中的氢全部来自酸，<b>酸的量相同，生成的氢气就一样多</b>。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "金属与酸的反应", { size: 27, fill: "main", weight: 600, halo: false });

      // ---- 左：四支试管 ----
      MET.forEach((M, i) => {
        const x = TX[i], o = clamp(a0 * 3, 0, 1);
        const green = M.e === "Fe" ? sub(a2, 0, 0.6) : 0;
        const gt = S(g, "g", { opacity: o });
        tube(gt, x, "liquid", 1);
        if (green > 0) S(gt, "path", { d: `M${x - TW + 2} ${LQ} L${x - TW + 2} ${TBm - TW} A${TW - 2} ${TW - 2} 0 0 0 ${x + TW - 2} ${TBm - TW} L${x + TW - 2} ${LQ} Z`, fill: FE_SOL, opacity: green });
        // 金属落进试管
        const fall = ease(sub(a0, 0.25 + i * 0.12, 0.6 + i * 0.12));
        if (fall > 0) metal(g, i, x, lerp(TT - 30, TBm - 14, fall), clamp(fall * 3, 0, 1));
        T(g, x, 322, M.cn + " " + M.e, { size: 19, anchor: "middle", weight: 600, fill: M.col, opacity: o });
        // 气泡
        if (a1 > 0 && M.bub){
          const amt = clamp(a1 * 2.5, 0, 1);
          for (let j = 0; j < M.bub; j++){
            const u = (j / M.bub + a1 * M.sp * 0.5 + (s > 1 ? k * 0.3 : 0)) % 1, y = lerp(TBm - 20, LQ + 8, u);
            const bx = x + Math.sin(j * 2.3 + u * 6) * (TW - 9);
            S(g, "circle", { cx: bx, cy: y, r: 2.6 + (j % 3) * 0.9, fill: "none", stroke: "ink", "stroke-width": 1.3, opacity: amt * (u > 0.92 ? (1 - u) / 0.08 : 1) });
          }
        }
      });
      if (a1 > 0) T(g, 240, 362, "反应快慢：镁 > 锌 > 铁，铜不反应", { size: 20, anchor: "middle", weight: 600, fill: "key", opacity: sub(a1, 0.5, 1) });
      if (s === 1) pulse(g, [TX[0], LQ + 30], sub(a1, 0.2, 0.7), "key", 18);

      // ---- 右上：方程式 ----
      const EX = 490, EY = [118, 156, 194, 232];
      let mgEq = null;
      if (a2 > 0){
        const rows = [
          ["Mg", "+", "2HCl", "=", "MgCl_{2}", "+", "H_{2}↑"],
          ["Zn", "+", "2HCl", "=", "ZnCl_{2}", "+", "H_{2}↑"],
          ["Fe", "+", "2HCl", "=", "FeCl_{2}", "+", "H_{2}↑"] ];
        rows.forEach((r, i) => { const op = sub(a2, i * 0.2, 0.3 + i * 0.2); if (op <= 0) return;
          const e = eqLine(g, EX, EY[i], r, { opacity: op }); if (i === 0) mgEq = e;
          if (i === 2) T(g, EX + e.w + 12, EY[i], "溶液呈浅绿色", { size: 16, fill: "ok", weight: 600, opacity: sub(a2, 0.6, 1) }); });
        T(g, EX, EY[3], "Cu 与稀盐酸不反应", { size: 20, fill: "aux", weight: 600, opacity: sub(a2, 0.7, 1) });
      }
      if (a3 > 0 && mgEq){
        const lab = ["单质", "化合物", "化合物", "单质"];
        mgEq.cs.forEach((cx, i) => T(g, cx, EY[0] - 26, lab[i], { size: 15, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a3, 0.1 * i, 0.4 + 0.1 * i) }));
        const gg = S(g, "g", { opacity: sub(a3, 0.4, 1) });
        T(gg, EX, 272, "置换反应：", { size: 20, weight: 600, fill: "alt", halo: false });
        eqLine(gg, EX + 102, 272, ["A", "+", "BC", "=", "AC", "+", "B"], { size: 20, fill: "alt" });
      }

      // ---- 右下：氢气质量–时间图象 ----
      if (a4 > 0){
        const pl = JY.plane({ xmin: 0, xmax: b.tEnd, ymin: 0, ymax: b.yTop, box: GBOX, equal: false });
        pl.axes(g, { ticks: false, progress: sub(a4, 0, 0.3), xName: "时间 `t`", yName: b.mode === "rate" ? "`m`(H_{2})" : "`m`(H_{2})/g" });
        const pr = sub(a4, 0.25, 1), ends = [];
        b.act.forEach((M, i) => {
          const F = b.F[i], f = t => Math.min(M.rate * t, F);
          pl.plot(g, f, { color: M.col, width: 3.4, progress: pr, from: 0 });
          ends.push({ e: M.e, col: M.col, y: pl.sy(f(b.tEnd)) - 2 });
        });
        pl.plot(g, () => 0, { color: "aux", width: 3.4, progress: pr, from: 0 });
        ends.push({ e: "Cu", col: "aux", y: pl.sy(0) - 17 });
        if (b.mode !== "rate") b.act.forEach((M, i) => {        // 平台高度的虚线
          seg(g, [pl.sx(0), pl.sy(b.F[i])], [pl.sx(b.F[i] / M.rate), pl.sy(b.F[i])], { color: "aux", width: 1.6, dash: "5 5", opacity: sub(a4, 0.8, 1) }); });
        if (b.mode === "rate"){                                    // 同一时刻比较高度
          const t1 = b.tEnd * 0.62, o = sub(a4, 0.75, 1);
          seg(g, [pl.sx(t1), pl.sy(0)], [pl.sx(t1), pl.sy(b.act[0].rate * t1) - 10], { color: "aux", width: 1.8, dash: "5 5", opacity: o });
          b.act.forEach(M => dot(g, [pl.sx(t1), pl.sy(M.rate * t1)], { r: 4.5, color: M.col, opacity: o }));
          T(g, pl.sx(t1), pl.sy(0) + 22, "同一时刻", { size: 16, anchor: "middle", fill: "aux", opacity: o });
        }
        if (b.mode === "equalAcid"){                               // 平台一样高：名字写在各自的拐点上方
          b.act.forEach((M, i) => T(g, pl.sx(b.F[i] / M.rate), pl.sy(b.F[i]) - 12, M.e, { size: 18, weight: 600, anchor: "middle", fill: M.col, opacity: sub(a4, 0.7, 1) }));
          ends.splice(0, 3);
        }
        spread(ends, 19, GBOX[1] + 10).forEach(it => T(g, GBOX[2] + 8, it.y + 6, it.e, { size: 18, weight: 600, fill: it.col, opacity: sub(a4, 0.7, 1) }));
      }

      // ---- 左下：结论 ----
      if (a5 > 0){
        const cg = S(g, "g", { opacity: a5 }), X = 30, Y = 392, W = 430, H = 166;
        S(cg, "rect", { x: X, y: Y, width: W, height: H, rx: 10, fill: "okS" });
        S(cg, "rect", { x: X, y: Y, width: 6, height: H, fill: "ok" });
        const L = [];
        if (b.mode === "rate"){
          L.push(["结论：越活泼，反应越快，曲线越陡", "ok", 21]);
          L.push(["快慢：Mg > Zn > Fe", "ink", 20]);
          L.push(["Cu 排在 H 后面，不与稀盐酸反应", "ink", 20]);
        } else if (b.mode === "equalMass"){
          L.push([`各 ${num(b.m)} g 金属与足量盐酸`, "ok", 21]);
          L.push([`\`m\`(H_{2})：Mg ${fmt(b.F[0])} g > Fe ${fmt(b.F[2])} g > Zn ${fmt(b.F[1])} g`, "ink", 19]);
          L.push(["算法：`m`(H_{2}) = 2 × `m`(金属) ÷ 相对原子质量", "ink", 18]);
          L.push(["Mg 24  Fe 56  Zn 65：越小，H_{2} 越多", "aux", 18]);
        } else {
          L.push([`足量金属与含 ${num(b.a)} g HCl 的盐酸`, "ok", 21]);
          L.push([`2HCl ~ H_{2}：73∶2，H_{2} 都是 ${fmt(b.h2acid)} g`, "ink", 19]);
          L.push(["曲线越陡先变平：Mg 最快，Fe 最慢", "ink", 19]);
          L.push(["酸的量相同 → 氢气一样多", "aux", 19]);
        }
        const gap = L.length === 3 ? 44 : 36;
        L.forEach(([t, c, sz], i) => T(cg, X + 22, Y + 40 + i * gap, t, { size: sz, fill: c, weight: i === 0 ? 600 : 400, halo: false, opacity: sub(a5, i * 0.15, 0.4 + i * 0.15) }));
      }
    }
  };
})());
