/* 六种物态变化：三态粒子模型 + 所选变化的粒子动画 + 吸放热 + 生活实例 + 三态变化关系图 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, pulse, geo } = JY;
  const UW = 280, UH = 180, PR = 13;                   // 粒子盒的标准尺寸与粒子半径
  const BW = 150, BH = UH * BW / UW, SC = BW / UW;     // 三角形顶点处的小盒
  const C = { s: [150, 450], l: [350, 152], g: [550, 450] };
  const NAME = { s: "固态", l: "液态", g: "气态" };
  const BIG = { x: 656, y: 96 };                       // 右侧大动画盒左上角
  /* 三种排列（标准盒内坐标），各 12 个粒子 */
  const jit = (i, a) => ((i * 7919) % 13 / 12 - 0.5) * 2 * a;
  const ARR = {
    s: Array.from({ length: 12 }, (_, i) => [140 + (i % 4 - 1.5) * 27, 152 - Math.floor(i / 4) * 27]),
    l: Array.from({ length: 12 }, (_, i) => i < 7 ? [140 + (i - 3) * 30 + jit(i, 1.5), 153 + jit(i + 5, 1)] : [140 + (i - 9) * 31 + 12 + jit(i, 2), 126 + jit(i + 3, 1.5)]),
    g: Array.from({ length: 12 }, (_, i) => [38 + (i % 4) * 68 + jit(i, 10), 34 + Math.floor(i / 4) * 56 + jit(i + 2, 7)])
  };
  const AMP = { s: 1.6, l: 1.8, g: 9 }, FREQ = { s: 9, l: 2.4, g: 3.2 };
  const CH = {
    melt:    { name: "熔化", from: "s", to: "l", absorb: true,
      micro: "分子挣脱固定的位置，可以在液体内部移动", why: "冰块熔化时从饮料里吸热，能给饮料降温",
      ex: ["冰雪消融", "冰棒化成水", "铁块熔成铁水"], note: "" },
    freeze:  { name: "凝固", from: "l", to: "s", absorb: false,
      micro: "分子运动减慢，排列到固定的位置上", why: "冬天菜窖里放几桶水，水结冰放热，菜不易冻坏",
      ex: ["水结成冰", "铁水浇铸成铁件", "蜡烛油变成蜡"], note: "" },
    vaporize:{ name: "汽化", from: "l", to: "g", absorb: true,
      micro: "分子离开液体，彼此远离", why: "酒精擦在皮肤上，蒸发吸热，感觉凉快",
      ex: ["湿衣服晾干（蒸发）", "水烧开（沸腾）", "洒在地上的水变干"], note: "汽化有蒸发和沸腾两种方式。" },
    liquefy: { name: "液化", from: "g", to: "l", absorb: false,
      micro: "分子相互靠近，聚集成液体", why: "100 ℃ 的水蒸气烫伤比 100 ℃ 的水烫伤更严重",
      ex: ["露、雾的形成", "冰棒周围冒“白气”", "冬天口中呼出“白气”"], note: "“白气”是水蒸气液化成的小水滴，不是水蒸气。" },
    sublime: { name: "升华", from: "s", to: "g", absorb: true,
      micro: "分子直接离开固体，不经过液态", why: "干冰升华吸热，可用来冷藏食品、人工降雨",
      ex: ["樟脑丸变小", "冬天冰冻的衣服变干", "用久的灯丝变细"], note: "" },
    deposit: { name: "凝华", from: "g", to: "s", absorb: false,
      micro: "分子直接聚到一起排成固体，不经过液态", why: "霜、冰花形成时都要放热",
      ex: ["霜的形成", "窗玻璃上的冰花", "树枝上的雾凇"], note: "" }
  };
  /* 六个箭头：outer 在三角形外侧 */
  const ARROWS = [["melt", "s", "l", 1], ["freeze", "l", "s", -1], ["vaporize", "l", "g", 1], ["liquefy", "g", "l", -1], ["sublime", "s", "g", 1], ["deposit", "g", "s", -1]];
  const CEN = geo.centroid([C.s, C.l, C.g]);

  function wob(i, st, tau, amp){ const a = amp == null ? AMP[st] : amp, f = FREQ[st];
    return [a * Math.sin(f * tau + i * 1.7), a * Math.cos(f * 1.13 * tau + i * 2.3)]; }
  function particles(g, x0, y0, sc, pts, ampF, st, tau){
    pts.forEach((p, i) => { const w = wob(i, st, tau, ampF);
      const x = clamp(p[0] + w[0], PR + 2, UW - PR - 2), y = clamp(p[1] + w[1], PR + 2, UH - PR - 2);
      S(g, "circle", { cx: x0 + x * sc, cy: y0 + y * sc, r: PR * sc, fill: "mainS", stroke: "main", "stroke-width": sc < 0.8 ? 1.4 : 2 }); });
  }
  function box(g, x0, y0, w, h, o = {}){ S(g, "rect", { x: x0, y: y0, width: w, height: h, rx: 6, fill: "soft", stroke: o.stroke || "ink", "stroke-width": o.width || 2 }); }
  /* 箭头端点（两个盒心连线，离开盒子边界，再向一侧平移 off） */
  function ends(a, b, side){
    const u = geo.unit(geo.sub(C[b], C[a])), t = Math.min(BW / 2 / Math.abs(u[0] || 1e-9), BH / 2 / Math.abs(u[1] || 1e-9)) + 8;
    let n = [-u[1], u[0]]; const m = geo.mid(C[a], C[b]); if (geo.dot(n, geo.sub(CEN, m)) > 0) n = [-n[0], -n[1]];   // n 指向三角形外
    const off = side * 9;
    return { p: [C[a][0] + u[0] * t + n[0] * off, C[a][1] + u[1] * t + n[1] * off], q: [C[b][0] - u[0] * t + n[0] * off, C[b][1] - u[1] * t + n[1] * off], n, m };
  }

  return {
    id: "phys-state-changes", subject: "物理", module: "物态变化", title: "六种物态变化",
    desc: "选一种物态变化（熔化、凝固、汽化、液化、升华、凝华），用分子模型演示三态和这种变化的微观过程，说明吸热还是放热、生活中的例子，最后画出三态变化关系图。",
    kps: ["物质的三种状态及分子模型", "六种物态变化", "物态变化中的吸热和放热", "生活中的物态变化现象（霜、露、雾、“白气”等）"],
    params: [ { key: "change", label: "物态变化", values: ["melt", "freeze", "vaporize", "liquefy", "sublime", "deposit"], names: ["熔化", "凝固", "汽化", "液化", "升华", "凝华"] } ],
    presets: [
      { name: "熔化", p: { change: "melt" } },
      { name: "液化（露、雾、“白气”）", p: { change: "liquefy" } },
      { name: "凝华（霜、冰花）", p: { change: "deposit" } },
      { name: "升华（樟脑丸变小）", p: { change: "sublime" } },
      { name: "汽化", p: { change: "vaporize" } },
      { name: "凝固", p: { change: "freeze" } } ],
    stepNames: ["三态模型", "粒子怎样变", "吸热还是放热", "生活中的例子", "三态变化关系"],
    caption(P, s){
      const c = CH[P.change], h = c.absorb ? "吸热" : "放热";
      switch (s){
        case 0: return `物质有固、液、气三态。固体分子排列紧密规则，只在原位置振动；液体分子能移动；气体分子间距很大，运动剧烈。`;
        case 1: return `<b>${c.name}</b>：物质从${NAME[c.from]}${c.from === "l" || c.to === "l" ? "" : "<b>直接</b>"}变成${NAME[c.to]}，${c.micro}。`;
        case 2: return `${c.name}要<b>${h}</b>。例如：${c.why}。`;
        case 3: return `生活中的${c.name}：${c.ex.join("；")}。${c.note}`;
        default: return `固、液、气之间有六种物态变化：<b>熔化、汽化、升华吸热；凝固、液化、凝华放热</b>。`;
      }
    },
    draw(g, P, s, k){
      const c = CH[P.change], tau = s + k;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, "六种物态变化", { size: 27, fill: "main", weight: 600, halo: false });

      // ---------- 三个顶点盒（三态模型） ----------
      ["s", "l", "g"].forEach((st, j) => {
        const op = sub(a0, j * 0.25, j * 0.25 + 0.5); if (op <= 0) return;
        const hl = a1 > 0 && (st === c.from || st === c.to), bg = S(g, "g", { opacity: op });
        const x0 = C[st][0] - BW / 2, y0 = C[st][1] - BH / 2;
        box(bg, x0, y0, BW, BH, hl ? { stroke: "key", width: 3 } : {});
        particles(bg, x0, y0, SC, ARR[st], null, st, tau);
        T(bg, C[st][0], st === "l" ? y0 - 12 : y0 + BH + 28, NAME[st], { size: 22, anchor: "middle", weight: 600, fill: hl ? "key" : "ink" });
      });

      // ---------- 箭头：第 2 步只画所选的，第 5 步补全 ----------
      ARROWS.forEach(([id, a, b, side]) => {
        const me = id === P.change, pr = me ? sub(a1, 0, 0.5) : sub(a4, 0, 0.7); if (pr <= 0) return;
        const ch = CH[id], col = ch.absorb ? "key" : "main", e = ends(a, b, side);
        const q = geo.lerp(e.p, e.q, ease(pr));
        arrow(g, e.p[0], e.p[1], q[0], q[1], col, me ? 4.2 : 2.8, { head: me ? 15 : 12 });
        const L = side > 0 ? 44 : 40, lp = [e.m[0] + e.n[0] * side * L, e.m[1] + e.n[1] * side * L];
        const an = Math.abs(e.n[0]) < 0.3 ? "middle" : (e.n[0] * side > 0 ? "start" : "end");
        const la = sub(pr, 0.5, 1), lg = S(g, "g", { opacity: la });
        if (me && s >= 1){ const w = 48, x = an === "middle" ? lp[0] - w / 2 : an === "start" ? lp[0] - 6 : lp[0] - w + 6;
          S(lg, "rect", { x, y: lp[1] - 24, width: w, height: 50, rx: 6, fill: ch.absorb ? "keyS" : "mainS" }); }
        T(lg, an === "start" ? lp[0] : an === "end" ? lp[0] : lp[0], lp[1] - 2, ch.name, { size: 20, anchor: an, weight: 600, fill: col });
        T(lg, lp[0], lp[1] + 19, ch.absorb ? "吸热" : "放热", { size: 16, anchor: an, fill: col });
        if (me && s === 1) pulse(g, q, sub(k, 0.5, 1), col, 8);
      });

      // ---------- 右侧：所选变化的粒子动画 ----------
      if (a1 > 0){
        const rg = S(g, "g", { opacity: sub(a1, 0, 0.3) });
        T(rg, BIG.x, BIG.y - 16, `${c.name}：${NAME[c.from]} → ${NAME[c.to]}`, { size: 22, weight: 600, fill: c.absorb ? "key" : "main", halo: false });
        box(rg, BIG.x, BIG.y, UW, UH);
        const p = s === 1 ? ease(sub(k, 0.15, 0.85)) : 1;
        const pts = ARR[c.from].map((q, i) => geo.lerp(q, ARR[c.to][i], p));
        const amp = lerp(AMP[c.from], AMP[c.to], p), st = p < 0.5 ? c.from : c.to;
        particles(rg, BIG.x, BIG.y, 1, pts, amp, st, tau);
      }
      // 吸热 / 放热
      if (a2 > 0){
        const hg = S(g, "g", { opacity: sub(a2, 0, 0.5) }), col = c.absorb ? "key" : "main", yb = BIG.y + UH;
        [736, 796, 856].forEach((x, i) => { const t = sub(a2, 0.1 + i * 0.1, 0.6 + i * 0.1);
          if (c.absorb) arrow(hg, x, yb + 34, x, lerp(yb + 34, yb + 8, t), col, 3, { head: 10 });
          else arrow(hg, x, yb + 8, x, lerp(yb + 8, yb + 34, t), col, 3, { head: 10 }); });
        const cg = JY.card(hg, BIG.x, yb + 44, UW, 52);
        T(cg, BIG.x + UW / 2, yb + 79, `${c.name}要${c.absorb ? "吸热" : "放热"}`, { size: 25, anchor: "middle", weight: 600, fill: col, halo: false });
      }
      // 生活中的例子
      if (a3 > 0){
        const y0 = BIG.y + UH + 110, cg = JY.card(g, BIG.x, y0, UW, 146, { opacity: sub(a3, 0, 0.5) });
        T(cg, BIG.x + 16, y0 + 28, "生活中的例子", { size: 17, fill: "aux", halo: false });
        c.ex.forEach((e, i) => T(cg, BIG.x + 16, y0 + 62 + i * 32, "· " + e, { size: 20, halo: false, opacity: sub(a3, 0.2 + i * 0.2, 0.5 + i * 0.2) }));
      }
      // 总结
      if (a4 > 0) T(g, 350, 566, "熔化、汽化、升华吸热；凝固、液化、凝华放热", { size: 21, anchor: "middle", weight: 600, fill: "ok", opacity: sub(a4, 0.6, 1) });
    }
  };
})());
