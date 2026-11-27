/* 探究杠杆的平衡条件：两侧挂钩码，比较 F₁l₁ 与 F₂l₂，乘积大的一侧下沉 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, geo, seg, dot, pulse, card } = JY;
  const PX = 300, PY = 236, GS = 40, LH = 6 * GS + 16, BW = 14;   // 支点、每格像素、半杆长、杆粗
  const WN = 0.5, CM = 5;                                         // 每个钩码 0.5 N，每格 5 cm
  const TILT = 12;                                                // 不平衡时松手后倾斜的角度（演示用）
  function derive(P){
    const F1 = P.nL * WN, F2 = P.nR * WN, l1 = P.dL * CM, l2 = P.dR * CM, M1 = F1 * l1, M2 = F2 * l2;
    const cmp = Math.abs(M1 - M2) < 1e-9 ? 0 : M1 > M2 ? 1 : -1;
    return { F1, F2, l1, l2, M1, M2, cmp };
  }
  // 不平衡时给一个调平的办法（整数格、整数个钩码，最多 6）
  function fix(P){
    const pL = P.nL * P.dL, pR = P.nR * P.dR, ok = v => Number.isInteger(v) && v >= 1 && v <= 6;
    if (ok(pL / P.nR)) return `把右侧钩码移到第 ${pL / P.nR} 格`;
    if (ok(pL / P.dR)) return `右侧改挂 ${pL / P.dR} 个钩码`;
    if (ok(pR / P.nL)) return `把左侧钩码移到第 ${pR / P.nL} 格`;
    if (ok(pR / P.dL)) return `左侧改挂 ${pR / P.dL} 个钩码`;
    return "改变钩码的个数或位置，使两边乘积相等";
  }
  const kind = P => P.dL > P.dR ? 0 : P.dL === P.dR ? 1 : 2;
  const KINDS = [["省力杠杆", "`l`_{1} > `l`_{2}", "撬棒、羊角锤"], ["等臂杠杆", "`l`_{1} = `l`_{2}", "天平"], ["费力杠杆", "`l`_{1} < `l`_{2}", "镊子、钓鱼竿"]];

  return {
    id: "phys-lever-balance", subject: "物理", module: "简单机械", title: "杠杆的平衡条件",
    desc: "探究杠杆平衡条件的实验：先调平衡螺母使杠杆水平平衡，再在两侧指定格数处挂指定个数的钩码（每个 0.5 N，每格 5 cm），算出 F₁l₁ 与 F₂l₂，相等则平衡、不等则乘积大的一侧下沉，最后给出平衡条件和杠杆分类。",
    kps: ["杠杆的平衡条件 F₁l₁ = F₂l₂", "探究杠杆平衡条件的实验", "平衡螺母的调节", "省力杠杆、费力杠杆、等臂杠杆"],
    params: [
      { key: "nL", label: "左侧钩码个数", min: 1, max: 6, step: 1, unit: "个" },
      { key: "dL", label: "左侧悬挂位置（第几格）", min: 1, max: 6, step: 1, unit: "格" },
      { key: "nR", label: "右侧钩码个数", min: 1, max: 6, step: 1, unit: "个" },
      { key: "dR", label: "右侧悬挂位置（第几格）", min: 1, max: 6, step: 1, unit: "格" } ],
    presets: [
      { name: "平衡：2 个×3 格 = 3 个×2 格", p: { nL: 2, dL: 3, nR: 3, dR: 2 } },
      { name: "不平衡：左侧下沉", p: { nL: 3, dL: 4, nR: 2, dR: 3 } },
      { name: "不平衡：右侧下沉", p: { nL: 2, dL: 2, nR: 2, dR: 5 } },
      { name: "等臂：两边一样", p: { nL: 4, dL: 3, nR: 4, dR: 3 } },
      { name: "费力：1 个×6 格 = 6 个×1 格", p: { nL: 6, dL: 1, nR: 1, dR: 6 } } ],
    stepNames: ["调节平衡", "挂钩码", "算乘积", "松手看结果", "平衡条件", "杠杆分类"],
    caption(P, s){
      const d = derive(P), F1 = "<i>F</i><sub>1</sub>", F2 = "<i>F</i><sub>2</sub>", l1 = "<i>l</i><sub>1</sub>", l2 = "<i>l</i><sub>2</sub>";
      switch (s){
        case 0: return `实验前先调平衡螺母：杠杆左高右低，螺母就<b>向左（高的一端）调</b>，直到杠杆在<b>水平位置平衡</b>，这样力臂可以直接在杠杆上读出。`;
        case 1: return `左侧第 ${P.dL} 格挂 ${P.nL} 个钩码，右侧第 ${P.dR} 格挂 ${P.nR} 个钩码。每个钩码重 0.5 N，每格长 5 cm。先用手扶住杠杆。`;
        case 2: return `算乘积：${F1}${l1} = ${num(d.F1)} N × ${num(d.l1)} cm = <b>${num(d.M1)} N·cm</b>，${F2}${l2} = ${num(d.F2)} N × ${num(d.l2)} cm = <b>${num(d.M2)} N·cm</b>。`;
        case 3: return d.cmp === 0 ? `松手。两边乘积相等，杠杆<b>保持水平平衡</b>。`
          : `松手。${F1}${l1} ${d.cmp > 0 ? "&gt;" : "&lt;"} ${F2}${l2}，杠杆<b>向${d.cmp > 0 ? "左" : "右"}侧下沉</b>——乘积大的一侧下沉。`;
        case 4: return `杠杆的平衡条件：<b>动力×动力臂 = 阻力×阻力臂</b>，即 <b>${F1}${l1} = ${F2}${l2}</b>。` + (d.cmp === 0 ? "本例正好满足。" : `本例要平衡，可以${fix(P)}。`);
        default: { const kd = kind(P), nm = KINDS[kd][0];
          return `按力臂分：${l1} &gt; ${l2} 省力但费距离，${l1} &lt; ${l2} 费力但省距离，${l1} = ${l2} 不省力也不费力。本例 ${l1} ${["&gt;", "=", "&lt;"][kd]} ${l2}，是<b>${nm}</b>。`; }
      }
    },
    draw(g, P, s, k){
      const d = derive(P);
      T(g, 24, 38, "杠杆的平衡条件", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      // 杠杆转角（度，屏幕上顺时针为正 = 右端下沉）
      // 第 1 步：从“左高右低”调到水平；第 4 步：乘积大的一侧下沉（左侧大 → 左端下沉，phi < 0）
      const phi = s === 0 ? lerp(8, 0, ease(sub(k, 0.4, 1))) : -d.cmp * TILT * ease(a3);
      const R = p => geo.rot(p, [PX, PY], geo.rad(phi)), at = x => R([PX + x, PY + BW / 2]);
      // 支架
      S(g, "rect", { x: PX - 5, y: PY, width: 10, height: 500 - PY, fill: "soft", stroke: "ink", "stroke-width": 2.2 });
      S(g, "rect", { x: PX - 105, y: 500, width: 210, height: 12, rx: 3, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
      // 平衡螺母（两端螺杆上）
      const nutT = s === 0 ? ease(sub(k, 0, 0.5)) : 1, shift = -8 * nutT;
      const lg = S(g, "g", {});
      [[-LH - 22, -LH], [LH, LH + 22]].forEach(([x0, x1]) => seg(lg, R([PX + x0, PY]), R([PX + x1, PY]), { width: 3 }));
      [-LH - 13, LH + 13].forEach(x0 => { const c = [PX + x0 + shift + 4, PY], q = [[-5, -9], [5, -9], [5, 9], [-5, 9]].map(o => R([c[0] + o[0], c[1] + o[1]]));
        S(lg, "polygon", { points: q.map(p => p.join(",")).join(" "), fill: "aux", stroke: "ink", "stroke-width": 1.8 }); });
      if (s === 0 && k > 0.02 && k < 0.6){ [-LH - 13, LH + 13].forEach(x0 => { const c = R([PX + x0, PY - 22]); arrow(g, c[0] + 10, c[1], c[0] - 12, c[1], "key", 2.6, { head: 9 }); }); }
      // 杠杆本体
      const corners = [[-LH, -BW / 2], [LH, -BW / 2], [LH, BW / 2], [-LH, BW / 2]].map(o => R([PX + o[0], PY + o[1]]));
      S(lg, "polygon", { points: corners.map(p => p.map(v => v.toFixed(1)).join(",")).join(" "), fill: "obj", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
      for (let i = -6; i <= 6; i++){ if (!i) continue; const c = R([PX + i * GS, PY]); S(lg, "circle", { cx: c[0], cy: c[1], r: 2.6, fill: "bg", stroke: "ink", "stroke-width": 1.2 });
        const nb = R([PX + i * GS, PY - BW / 2 - 13]); T(lg, nb[0], nb[1] + 5, String(Math.abs(i)), { size: 15, anchor: "middle", fill: "aux", halo: false }); }
      S(g, "circle", { cx: PX, cy: PY, r: 6, fill: "bg", stroke: "ink", "stroke-width": 2.4 });
      T(g, PX, PY - BW / 2 - 7, "`O`", { size: 19, anchor: "middle" });
      // 状态提示（第 1 步）
      if (s === 0){ const tg = S(g, "g", { opacity: 1 });
        T(tg, 600, 110, k < 0.55 ? "左高右低" : "杠杆水平平衡", { size: 24, fill: k < 0.55 ? "key" : "ok", weight: 600, halo: false });
        T(tg, 600, 150, "平衡螺母向左调（向高的一端调）", { size: 19, halo: false }); }

      // 钩码
      const hang = (side, n, dd, col, colS, t) => {
        if (t <= 0) return null;
        const p = at(side * dd * GS), drop = (1 - easeOut(t)) * -30, gg = S(g, "g", { opacity: clamp(t * 2, 0, 1) });
        S(gg, "line", { x1: p[0], y1: p[1], x2: p[0], y2: p[1] + 18 + drop, stroke: "ink", "stroke-width": 1.6 });
        for (let i = 0; i < n; i++) S(gg, "rect", { x: p[0] - 13, y: p[1] + 18 + drop + i * 18, width: 26, height: 16, rx: 4, fill: colS, stroke: col, "stroke-width": 2 });
        return [p[0], p[1] + 16 + n * 18 + drop];
      };
      const bL = hang(-1, P.nL, P.dL, "main", "mainS", a1), bR = hang(1, P.nR, P.dR, "key", "keyS", sub(a1, 0.2, 1));
      // 钩码下的标注：挂在靠近支点的 1、2 格时往外侧偏，免得压到支架和对面的标注
      if (bL) T(g, P.dL <= 2 ? bL[0] + 13 : bL[0], bL[1] + 24, "`F`_{1} = " + num(d.F1) + " N", { size: 19, anchor: P.dL <= 2 ? "end" : "middle", fill: "main", weight: 600, opacity: sub(a1, 0.5, 1) });
      if (bR) T(g, P.dR <= 2 ? bR[0] - 13 : bR[0], bR[1] + 24, "`F`_{2} = " + num(d.F2) + " N", { size: 19, anchor: P.dR <= 2 ? "start" : "middle", fill: "key", weight: 600, opacity: sub(a1, 0.7, 1) });
      // 力臂（杠杆水平时从杠杆上直接读），松手倾斜时淡出
      const armOp = sub(a1, 0.5, 1) * (1 - a3);
      if (armOp > 0){
        const yy = PY - BW / 2 - 34, gg = S(g, "g", { opacity: armOp });
        const dim = (x0, x1, col, txt, left) => { seg(gg, [x0, yy], [x1, yy], { color: col, width: 2.2 });
          [x0, x1].forEach(x => seg(gg, [x, yy - 7], [x, yy + 7], { color: col, width: 2 }));
          const t = T(gg, (x0 + x1) / 2, yy - 12, txt, { size: 19, anchor: "middle", fill: col, weight: 600 });
          let w = 100; try { w = t.getComputedTextLength(); } catch (e) {}
          const c = left ? Math.min((x0 + x1) / 2, PX - 8 - w / 2) : Math.max((x0 + x1) / 2, PX + 8 + w / 2); t.setAttribute("x", c); };
        dim(PX - P.dL * GS, PX, "main", "`l`_{1} = " + num(d.l1) + " cm", true);
        dim(PX, PX + P.dR * GS, "key", "`l`_{2} = " + num(d.l2) + " cm", false);
      }

      // 右栏：计算
      const X = 604;
      if (a1 > 0 && s >= 1) T(g, X, 96, "每个钩码重 0.5 N，每格长 5 cm", { size: 18, fill: "aux", halo: false, opacity: a1 });
      if (a2 > 0){
        T(g, X, 140, "`F`_{1}`l`_{1} = " + num(d.F1) + " N × " + num(d.l1) + " cm = " + num(d.M1) + " N·cm", { size: 20, fill: "main", halo: false, opacity: sub(a2, 0, 0.5) });
        T(g, X, 178, "`F`_{2}`l`_{2} = " + num(d.F2) + " N × " + num(d.l2) + " cm = " + num(d.M2) + " N·cm", { size: 20, fill: "key", halo: false, opacity: sub(a2, 0.4, 0.9) });
      }
      if (a3 > 0){
        const gg = S(g, "g", { opacity: sub(a3, 0.3, 0.8) });
        T(gg, X, 232, "`F`_{1}`l`_{1} " + ["<", "=", ">"][d.cmp + 1] + " `F`_{2}`l`_{2}", { size: 26, weight: 600, halo: false });
        T(gg, X, 268, d.cmp === 0 ? "杠杆保持水平平衡" : `杠杆向${d.cmp > 0 ? "左" : "右"}侧下沉`, { size: 22, fill: d.cmp === 0 ? "ok" : "key", weight: 600, halo: false });
      }
      if (a4 > 0){
        const cg = card(g, X - 12, 296, 352, 84, { opacity: a4 });
        S(cg, "rect", { x: X - 12, y: 296, width: 6, height: 84, fill: "ok" });
        T(cg, X + 8, 326, "杠杆的平衡条件", { size: 19, fill: "ok", weight: 600, halo: false });
        T(cg, X + 8, 364, "`F`_{1}`l`_{1} = `F`_{2}`l`_{2}", { size: 28, fill: "ok", weight: 600, halo: false });
        if (s === 4) pulse(g, [X + 300, 350], sub(a4, 0.3, 1), "ok", 10);
      }
      if (a5 > 0){
        const kd = kind(P);
        KINDS.forEach((row, i) => { const y = 432 + i * 44, op = sub(a5, i * 0.2, i * 0.2 + 0.5); if (op <= 0) return;
          const rg = S(g, "g", { opacity: op });
          if (i === kd) S(rg, "rect", { x: X - 12, y: y - 28, width: 340, height: 40, rx: 6, fill: "keyS" });
          T(rg, X, y, row[0], { size: 19, weight: i === kd ? 600 : 400, fill: i === kd ? "key" : "ink", halo: false });
          T(rg, X + 96, y, row[1], { size: 19, halo: false });
          T(rg, X + 186, y, row[2], { size: 18, fill: "aux", halo: false }); });
      }
    }
  };
})());
