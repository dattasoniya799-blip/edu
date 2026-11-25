/* 物质在氧气中燃烧：木炭、硫、铁丝、红磷、镁条在空气中与在氧气中的现象对比 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, pulse, uid } = JY;
  const LX = 165, MX = 450, SY = 292, HT = 112;                                 // 两个场景的中心 x、物质所在高度、夹持器材上端
  const BX0 = 368, BX1 = 532, NX0 = 418, NX1 = 482, YM = 168, YN = 190, YS = 222, YB = 424;   // 集气瓶
  const PX = 636;                                                                 // 右栏
  const C_EMB = "#E8590C", GOLD = "#F5C542", CORE = "#FFFBEA", SMOKE = "#E4E9E7";
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const SUB = {
    C:  { name: "木炭", hold: "tongs", air: ["持续红热，放出热量"], o2: ["剧烈燃烧，发出白光", "放出热量"],
          prod: "生成物：二氧化碳（CO_{2}）", prodL: ["无色无味的气体", "检验：倒入澄清石灰水，振荡，", "石灰水变浑浊"],
          eq: [["C", "O_{2}"], ["CO_{2}"]], notes: ["木炭先在酒精灯上烧至红热，", "再由瓶口向下缓慢伸入：", "使木炭与瓶中氧气充分反应"] },
    S:  { name: "硫", hold: "spoon", air: ["发出微弱的淡蓝色火焰", "放出热量", "生成有刺激性气味的气体"], o2: ["发出明亮的蓝紫色火焰", "放出热量", "生成有刺激性气味的气体"],
          prod: "生成物：二氧化硫（SO_{2}）", prodL: ["无色、有刺激性气味的气体", "有毒，会污染空气"],
          eq: [["S", "O_{2}"], ["SO_{2}"]], notes: ["硫先在空气中点燃，再伸入瓶中", "瓶底预先放少量水：", "吸收二氧化硫，防止污染空气"], water: "少量水" },
    Fe: { name: "铁丝", hold: "wire", air: ["只能烧至红热", "不能燃烧"], o2: ["剧烈燃烧，火星四射", "放出大量的热", "生成黑色固体"],
          prod: "生成物：四氧化三铁（Fe_{3}O_{4}）", prodL: ["黑色固体"],
          eq: [["3Fe", "2O_{2}"], ["Fe_{3}O_{4}"]], notes: ["铁丝绕成螺旋状：增大受热面积", "下端系一根火柴：引燃铁丝", "火柴快燃尽时再伸入瓶中", "瓶底留少量水或铺一层细沙：", "防止高温熔融物溅落炸裂瓶底"], water: "少量水或细沙" },
    P:  { name: "红磷", hold: "spoon", air: ["燃烧，产生大量白烟", "放出热量"], o2: ["燃烧更剧烈", "产生大量白烟，放出热量"],
          prod: "生成物：五氧化二磷（P_{2}O_{5}）", prodL: ["白色固体", "白烟就是五氧化二磷的固体小颗粒"],
          eq: [["4P", "5O_{2}"], ["2P_{2}O_{5}"]], notes: ["产生的是“白烟”，不是“白雾”：", "烟是固体小颗粒，雾是小液滴"] },
    Mg: { name: "镁条", hold: "tongs", air: ["剧烈燃烧，发出耀眼白光", "放出热量，生成白色固体"], o2: ["燃烧更剧烈，发出耀眼白光", "放出热量，生成白色固体"],
          prod: "生成物：氧化镁（MgO）", prodL: ["白色固体"],
          eq: [["2Mg", "O_{2}"], ["2MgO"]], notes: ["镁条先用砂纸打磨，除去氧化膜", "用坩埚钳夹持，下方垫陶土网", "发出耀眼白光，不要直视"] }
  };
  const bottleD = `M${NX0 - 6} ${YM} L${NX0} ${YM + 5} L${NX0} ${YN} Q${BX0} ${YN} ${BX0} ${YS} L${BX0} ${YB - 14} Q${BX0} ${YB} ${BX0 + 14} ${YB} L${BX1 - 14} ${YB} Q${BX1} ${YB} ${BX1} ${YB - 14} L${BX1} ${YS} Q${BX1} ${YN} ${NX1} ${YN} L${NX1} ${YM + 5} L${NX1 + 6} ${YM}`;
  const innerD = `M${NX0} ${YM} L${NX0} ${YN} Q${BX0} ${YN} ${BX0} ${YS} L${BX0} ${YB - 14} Q${BX0} ${YB} ${BX0 + 14} ${YB} L${BX1 - 14} ${YB} Q${BX1} ${YB} ${BX1} ${YB - 14} L${BX1} ${YS} Q${BX1} ${YN} ${NX1} ${YN} L${NX1} ${YM} Z`;

  function equation(g, cx, y, L, cond, R, o = {}){
    const size = o.size || 26, gg = S(g, "g", { opacity: o.opacity }); let x = 0;
    const put = s => { const t = T(gg, x, y, s, { size, weight: 600, halo: false }); x += t.getComputedTextLength(); };
    const side = arr => arr.forEach((m, i) => { if (i){ x += size * 0.3; put("+"); x += size * 0.3; } put(m); });
    side(L); x += 10;
    const ct = T(gg, 0, y - size * 0.62, cond, { size: Math.round(size * 0.66), anchor: "middle", halo: false });
    const w = Math.max(size * 2.3, ct.getComputedTextLength() + 16);
    ct.setAttribute("x", x + w / 2);
    S(gg, "line", { x1: x, y1: y - size * 0.47, x2: x + w, y2: y - size * 0.47, stroke: "ink", "stroke-width": 2.2 });
    S(gg, "line", { x1: x, y1: y - size * 0.22, x2: x + w, y2: y - size * 0.22, stroke: "ink", "stroke-width": 2.2 });
    x += w + 10; side(R);
    gg.setAttribute("transform", `translate(${(cx - x / 2).toFixed(1)},0)`);
  }
  /* 火焰：底部在 (x, y)，高 h；c = [外焰填充, 描边, 内焰] */
  function flame(g, x, y, h, c, o = 1){
    if (h <= 1 || o <= 0) return;
    const w = h * 0.42, d = (hh, ww) => `M${x} ${y - hh} C${x + ww * 0.9} ${y - hh * 0.55} ${x + ww} ${y - hh * 0.05} ${x} ${y} C${x - ww} ${y - hh * 0.05} ${x - ww * 0.9} ${y - hh * 0.55} ${x} ${y - hh} Z`;
    S(g, "path", { d: d(h, w), fill: c[0], stroke: c[1], "stroke-width": 1.6, opacity: o });
    S(g, "path", { d: d(h * 0.55, w * 0.5), fill: c[2], opacity: o });
  }
  function rays(g, x, y, r0, r1, n, o){
    for (let i = 0; i < n; i++){ const a = i / n * Math.PI * 2 + 0.2, rr = r1 * (i % 2 ? 0.78 : 1);
      S(g, "line", { x1: x + Math.cos(a) * r0, y1: y + Math.sin(a) * r0, x2: x + Math.cos(a) * rr, y2: y + Math.sin(a) * rr, stroke: GOLD, "stroke-width": 3, "stroke-linecap": "round", opacity: o }); }
  }
  function smoke(g, x, y, n, spread, rise, t, seed){
    for (let i = 0; i < n; i++){ const tt = clamp(t * 1.4 - rnd(i + seed) * 0.4, 0, 1); if (tt <= 0) continue;
      S(g, "circle", { cx: x + (rnd(i + seed + 7) - 0.5) * spread, cy: y - rnd(i + seed + 3) * rise, r: 10 + 8 * rnd(i + seed + 5), fill: SMOKE, stroke: "aux", "stroke-width": 1, "stroke-opacity": 0.35, opacity: 0.85 * tt }); }
  }
  /* 画一个场景里的物质：x 中心，y 物质位置，o2 是否在氧气中，t 燃烧程度 0→1，op 不透明度 */
  function scene(g, key, x, y, o2, t, op, clipId){
    const d = SUB[key], gg = S(g, "g", { opacity: op });
    const H = HT + (y - SY);
    if (d.hold === "spoon"){
      S(gg, "line", { x1: x, y1: H, x2: x, y2: y - 2, stroke: "ink", "stroke-width": 3 });
      S(gg, "line", { x1: x - 9, y1: H, x2: x + 9, y2: H, stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" });
      const amt = key === "S" ? 7 : 8, col = key === "S" ? ["#E9C62F", "#8A6D00"] : ["#B23A2E", "#5E1A14"];
      S(gg, "ellipse", { cx: x, cy: y - 3, rx: amt * 1.3, ry: amt * 0.8, fill: col[0], stroke: col[1], "stroke-width": 1.4 });
      S(gg, "path", { d: `M${x - 16} ${y - 3} Q${x} ${y + 18} ${x + 16} ${y - 3}`, fill: "soft", "fill-opacity": 0.4, stroke: "ink", "stroke-width": 2.6 });
      if (key === "S"){
        if (o2) flame(gg, x, y - 6, 84 * t, ["#7B68EE", "#3E2BA8", "#B9AEFF"], clamp(t * 3, 0, 1));
        else flame(gg, x, y - 6, 30 * t, ["#A8D4F5", "#4F8FCB", "#D9EEFC"], 0.85 * clamp(t * 3, 0, 1));
      } else {
        if (o2){ const sg = S(gg, "g", { "clip-path": `url(#${clipId})` }); smoke(sg, x, YB - 30, 24, 150, 190, t, 40); }
        else smoke(gg, x, y - 40, 9, 90, 90, t, 10);
        flame(gg, x, y - 6, (o2 ? 64 : 40) * t, ["#FFB52E", C_EMB, "#FFE680"], clamp(t * 3, 0, 1));
      }
    } else if (d.hold === "tongs"){
      const ty = key === "Mg" ? y - 28 : y - 10;
      S(gg, "path", { d: `M${x - 8} ${H} L${x - 3} ${ty} M${x + 8} ${H} L${x + 3} ${ty}`, fill: "none", stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" });
      S(gg, "path", { d: `M${x - 8} ${H} Q${x} ${H - 16} ${x + 8} ${H}`, fill: "none", stroke: "ink", "stroke-width": 3 });
      if (key === "C"){
        const pts = [[-16, -10], [4, -14], [16, -6], [14, 10], [-2, 14], [-15, 8]].map(p => (x + p[0]) + "," + (y + 2 + p[1])).join(" ");
        if (o2){ rays(gg, x, y + 2, 34, 34 + 38 * t, 12, t); S(gg, "circle", { cx: x, cy: y + 2, r: 30, fill: CORE, stroke: GOLD, "stroke-width": 2, opacity: t }); }
        else S(gg, "circle", { cx: x, cy: y + 2, r: 24, fill: "#FF8A3D", opacity: 0.3 * t });
        S(gg, "polygon", { points: pts, fill: o2 && t > 0.5 ? "#FFF0B8" : "#2B2B2B", stroke: o2 && t > 0.5 ? "#D49A00" : t > 0.4 ? C_EMB : "aux", "stroke-width": t > 0.4 ? 3 : 1.5, "stroke-linejoin": "round" });
      } else {
        S(gg, "rect", { x: x - 3.5, y: y - 34, width: 7, height: 56, rx: 1.5, fill: "#B8BEC2", stroke: "ink", "stroke-width": 1.4 });
        const ey = y + 22, r = o2 ? 28 : 18;
        rays(gg, x, ey, r + 4, r + 4 + (o2 ? 46 : 28) * t, 14, t);
        S(gg, "circle", { cx: x, cy: ey, r: r * (0.4 + 0.6 * t), fill: "#FFFFFF", stroke: GOLD, "stroke-width": 2.4, opacity: clamp(t * 2, 0, 1) });
      }
    } else {   // 铁丝
      const c0 = y - 66, c1 = y + 22, hot = o2 ? "#FF8A3D" : C_EMB;
      let dd = `M${x} ${c0}`;
      for (let i = 0; i <= 72; i++){ const yy = lerp(c0, c1, i / 72), xx = x + 14 * Math.sin(i / 72 * Math.PI * 2 * 6); dd += ` L${xx.toFixed(1)} ${yy.toFixed(1)}`; }
      dd += ` L${x} ${c1 + 6}`;
      S(gg, "line", { x1: x, y1: H, x2: x, y2: c0, stroke: "ink", "stroke-width": 2.4 });
      S(gg, "path", { d: dd, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
      if (t > 0) S(gg, "path", { d: dd, fill: "none", stroke: hot, "stroke-width": 2.6, "stroke-linejoin": "round", opacity: t });
      S(gg, "line", { x1: x, y1: c1 + 6, x2: x, y2: c1 + 34, stroke: "obj", "stroke-width": 4.5, "stroke-linecap": "round" });
      S(gg, "ellipse", { cx: x, cy: c1 + 37, rx: 4, ry: 5, fill: "#B23A2E", stroke: "ink", "stroke-width": 1 });
      if (o2 && t > 0){
        for (let i = 0; i < 30; i++){ const py = lerp(c0, c1 + 30, rnd(i + 70)), a = rnd(i + 80) * Math.PI * 2, l0 = 12 + 6 * rnd(i), l = (14 + 26 * rnd(i + 90)) * t;
          S(gg, "line", { x1: x + Math.cos(a) * l0, y1: py + Math.sin(a) * l0, x2: x + Math.cos(a) * (l0 + l), y2: py + Math.sin(a) * (l0 + l), stroke: "#FFB52E", "stroke-width": 2.2, "stroke-linecap": "round", opacity: t }); }
        for (let i = 0; i < 3; i++){ const f = clamp(t * 1.6 - i * 0.25, 0, 1); if (f <= 0) continue;
          S(gg, "circle", { cx: x - 22 + i * 20, cy: lerp(c1 + 40, YB - 22, f), r: 4.2, fill: "#1E1E1E", stroke: C_EMB, "stroke-width": 1.4 }); }
      }
    }
  }

  return {
    id: "chem-o2-burning", subject: "化学", module: "空气和氧气", title: "物质在氧气中燃烧",
    desc: "选一种物质（木炭、硫、铁丝、红磷、镁条），对比它在空气中和在氧气中燃烧的现象，再讲生成物及检验、化学方程式、注意事项，得出“氧气浓度越大，燃烧越剧烈”。",
    kps: ["氧气的化学性质", "木炭、硫、铁丝、红磷、镁条燃烧的现象", "铁丝在氧气中燃烧的注意事项", "化学方程式的书写", "烟与雾、光与火焰的区别"],
    params: [
      { key: "sub", label: "物质", values: ["C", "S", "Fe", "P", "Mg"], names: ["木炭", "硫", "铁丝", "红磷", "镁条"] } ],
    presets: [
      { name: "铁丝", p: { sub: "Fe" } },
      { name: "硫", p: { sub: "S" } },
      { name: "木炭", p: { sub: "C" } },
      { name: "红磷", p: { sub: "P" } },
      { name: "镁条", p: { sub: "Mg" } } ],
    stepNames: ["在空气中", "在氧气中", "生成物", "化学方程式", "注意事项", "结论"],
    dur: [1600, 2000, 1300, 1300, 1300, 1300],
    caption(P, s){
      const d = SUB[P.sub], j = l => l.join("，");
      switch (s){
        case 0: return P.sub === "Fe" ? `铁丝在空气中加热，<b>${j(d.air)}</b>。` : `${d.name}在空气中点燃：<b>${j(d.air)}</b>。`;
        case 1: return P.sub === "Fe" ? `把系着火柴的螺旋状铁丝点燃火柴后伸入氧气瓶：<b>${j(d.o2)}</b>。` : `把燃着的${d.name}伸入盛满氧气的集气瓶：<b>${j(d.o2)}</b>。`;
        case 2: return { C: `生成的二氧化碳能使<b>澄清石灰水变浑浊</b>，可以用它来检验。`, S: `生成的二氧化硫是<b>有刺激性气味</b>的有毒气体，会污染空气。`,
          Fe: `生成的四氧化三铁是<b>黑色固体</b>。`, P: `生成的五氧化二磷是白色固体，大量白烟就是它的<b>固体小颗粒</b>。`, Mg: `生成的氧化镁是<b>白色固体</b>。` }[P.sub];
        case 3: return `${d.name}与氧气在点燃的条件下反应，写出化学方程式，注意配平。${P.sub === "Fe" ? "生成物是 Fe<sub>3</sub>O<sub>4</sub>，不是 Fe<sub>2</sub>O<sub>3</sub>。" : ""}`;
        case 4: return { C: `木炭要<b>由上而下缓慢伸入</b>，让瓶中的氧气与木炭充分反应。`, S: `瓶底留少量水，用来<b>吸收二氧化硫</b>，防止污染空气。`,
          Fe: `瓶底留少量水或铺一层细沙，<b>防止高温熔融物溅落炸裂瓶底</b>。`, P: `“白烟”是固体小颗粒，“白雾”是小液滴，<b>不能把白烟说成白雾</b>。`, Mg: `镁条燃烧发出<b>耀眼的白光</b>，不要直视；用坩埚钳夹持，下方垫陶土网。` }[P.sub];
        default: return `空气中氧气约占 1/5，氧气瓶里几乎全是氧气。同一种物质在氧气中燃烧得更剧烈：<b>氧气浓度越大，燃烧越剧烈</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = SUB[P.sub];
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "物质在氧气中燃烧", { size: 27, fill: "main", weight: 600, halo: false });
      const defs = S(g, "defs", {}), cid = uid("bot"), cp = S(defs, "clipPath", { id: cid }); S(cp, "path", { d: innerD });

      // ---- 左：在空气中 ----
      scene(g, P.sub, LX, SY, false, ease(sub(a0, 0.3, 1)), sub(a0, 0, 0.3), cid);
      T(g, LX, 452, "在空气中", { size: 20, weight: 600, anchor: "middle", opacity: a0 });
      d.air.forEach((l, i) => T(g, LX, 480 + i * 24, l, { size: 17, anchor: "middle", opacity: sub(a0, 0.6, 1) }));

      // ---- 中：在氧气中 ----
      if (a1 > 0){
        const bo = sub(a1, 0, 0.25);
        if (d.water){ S(g, "rect", { x: BX0 + 2, y: YB - 22, width: BX1 - BX0 - 4, height: 20, rx: 8, fill: "liquid", opacity: bo, "clip-path": `url(#${cid})` });
          T(g, BX0 - 8, YB - 6, d.water, { size: 16, fill: "main", anchor: "end", opacity: bo }); }
        const y = lerp(240, SY, ease(sub(a1, 0.25, 0.6)));
        scene(g, P.sub, MX, y, true, ease(sub(a1, 0.5, 1)), sub(a1, 0.2, 0.35), cid);
        S(g, "path", { d: bottleD, fill: "none", stroke: "ink", "stroke-width": 3, "stroke-linejoin": "round", "stroke-linecap": "round", opacity: bo });
        T(g, BX1 + 8, YS - 4, "氧气", { size: 17, fill: "aux", opacity: bo });
        T(g, MX, 452, "在氧气中", { size: 20, weight: 600, anchor: "middle", fill: "key", opacity: bo });
        d.o2.forEach((l, i) => T(g, MX, 480 + i * 24, l, { size: 17, anchor: "middle", fill: i === 0 ? "key" : "ink", weight: i === 0 ? 600 : 400, opacity: sub(a1, 0.7, 1) }));
      }

      // ---- 右栏：生成物 ----
      if (a2 > 0){
        const gg = S(g, "g", { opacity: a2 });
        T(gg, PX, 96, d.prod, { size: 20, weight: 600, fill: "main", halo: false });
        d.prodL.forEach((l, i) => T(gg, PX + (i === 2 ? 50 : 0), 130 + i * 28, l, { size: 17, halo: false }));
      }
      // ---- 化学方程式 ----
      if (a3 > 0){
        equation(g, (LX + MX) / 2, 574, d.eq[0], "点燃", d.eq[1], { size: 26, opacity: ease(a3) });
        if (s === 3) pulse(g, [(LX + MX) / 2, 566], sub(k, 0.4, 1), "key", 30);
      }
      // ---- 注意事项 ----
      if (a4 > 0){
        const gg = S(g, "g", { opacity: a4 }), y0 = 226;
        T(gg, PX, y0 + 18, "注意", { size: 20, weight: 600, fill: "key", halo: false });
        d.notes.forEach((l, i) => T(gg, PX, y0 + 50 + i * 27, l, { size: 17, halo: false }));
        if (d.water && s === 4) pulse(g, [MX, YB - 12], sub(k, 0.3, 1), "key", 40);
      }
      // ---- 结论 ----
      if (a5 > 0){
        const gg = S(g, "g", { opacity: a5 });
        arrow(gg, 262, 220, 360, 220, "ok", 3);
        T(gg, 311, 206, "O_{2} 浓度变大", { size: 16, anchor: "middle", fill: "ok", weight: 600 });
        S(gg, "rect", { x: PX - 10, y: 420, width: 310, height: 98, rx: 10, fill: "soft" });
        S(gg, "rect", { x: PX - 10, y: 420, width: 6, height: 98, fill: "ok" });
        T(gg, PX + 8, 458, "氧气浓度越大，燃烧越剧烈", { size: 21, weight: 600, fill: "ok", halo: false });
        T(gg, PX + 8, 494, "氧气能支持燃烧，化学性质比较活泼", { size: 16, halo: false });
      }
    }
  };
})());
