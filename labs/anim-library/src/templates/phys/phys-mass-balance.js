/* 天平的使用：放平归零 → 调平衡螺母 → 左物右码 → 从大到小试加砝码 → 移游码 → 读数 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num } = JY;
  const CX = 360, BY = 262, BL = 130, BR = 590, PIVY = 270, PLEN = 146;   // 横梁、支点、指针长
  const PANY = 214, PL = 165, PR = 555, PANW = 172;                       // 托盘
  const SC0 = 245, SC1 = 475;                                             // 横梁上的标尺（0~5 g）
  const IN0 = 160, IN1 = 640, INY = 520;                                  // 标尺放大图
  const BASEY = 440, TABLE = 466, RX = 690;                               // 底座、水平台、右栏
  const SET = [100, 50, 20, 20, 10, 5];                                   // 一盒砝码（称量 200 g）
  const SIZE = { 100: [32, 40], 50: [27, 33], 20: [22, 27], 10: [18, 23], 5: [15, 19] };
  const R_START = 1.4;                                                    // 归零前游码所在位置（g）

  const fm = x => num(Math.round(x * 10) / 10, 1);
  function build(P){
    const m = Math.round(P.m * 10) / 10, trials = []; let W = 0, first20 = null;
    SET.forEach((w, i) => {
      if (i === 3 && !first20) return;                                    // 第一个 20 g 已经嫌重，第二个不必再试
      const keep = W + w <= m + 1e-9; trials.push({ w, keep, before: W }); if (keep) W += w;
      if (i === 2) first20 = keep;
    });
    const kept = trials.filter(t => t.keep).map(t => t.w), r = Math.round((m - W) * 10) / 10;
    return { m, trials, kept, W, r };
  }
  // 质量差 Δ = 左 − 右（g）→ 指针偏角（度，正值偏左）。按惯例：指针偏向哪侧，哪侧重
  const ang = d => 15 * Math.tanh(d / 1.5);
  const scX = g => SC0 + (SC1 - SC0) * g / 5, inX = g => IN0 + (IN1 - IN0) * g / 5;

  function weight(g, x, w, yOff = 0, op = 1){
    const [ww, hh] = SIZE[w], y = PANY - hh + yOff, gg = S(g, "g", { opacity: op });
    S(gg, "rect", { x: x + ww * 0.32, y: y - 6, width: ww * 0.36, height: 7, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
    S(gg, "rect", { x, y, width: ww, height: hh, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2 });
    return gg;
  }
  function slots(list){ let x = PR - PANW / 2 + 8; return list.map(w => { const p = x; x += SIZE[w][0] + 4; return p; }); }
  function pan(g, x){
    S(g, "line", { x1: x, y1: BY, x2: x, y2: PANY + 8, stroke: "ink", "stroke-width": 5 });
    S(g, "path", { d: `M${x - PANW / 2} ${PANY} L${x + PANW / 2} ${PANY} L${x + PANW / 2 - 14} ${PANY + 9} L${x - PANW / 2 + 14} ${PANY + 9} Z`, fill: "soft", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
  }

  return {
    id: "phys-mass-balance", subject: "物理", module: "质量与密度", title: "天平的使用",
    desc: "托盘天平测质量的完整步骤：放水平台、游码归零、调平衡螺母、左物右码、从大到小试加砝码、移游码、读数。砝码组合和游码位置由物体质量算出。讲天平使用方法、读数或操作纠错时用。",
    kps: ["托盘天平的使用方法", "调节平衡螺母（左偏右调）", "左物右码、从大到小加砝码", "天平的读数：砝码 + 游码"],
    params: [
      { key: "m", label: "物体质量", min: 1, max: 200, step: 0.2, unit: "g" },
      { key: "tilt", label: "调节前指针", values: ["left", "right"], names: ["偏左", "偏右"] } ],
    presets: [
      { name: "测 62.4 g 的物体", p: { m: 62.4, tilt: "left" } },
      { name: "调节前指针偏右", p: { m: 27.6, tilt: "right" } },
      { name: "用到两个 20 g 砝码", p: { m: 147.2, tilt: "left" } },
      { name: "不用移动游码", p: { m: 85, tilt: "right" } },
      { name: "只用游码（很轻的物体）", p: { m: 3.6, tilt: "left" } },
      { name: "填错的例子（不是 0.2 g 的整数倍）", p: { m: 62.5, tilt: "left" }, bad: true } ],
    validate(P){
      if (Math.abs(P.m * 5 - Math.round(P.m * 5)) > 1e-6) return `物体质量 ${num(P.m, 3)} g 读不出来：标尺的分度值是 0.2 g，质量要是 0.2 g 的整数倍。请改成 ${num(Math.round(P.m * 5) / 5, 1)} g 这样的数。`;
      return null;
    },
    stepNames: ["放平归零", "调平衡螺母", "左物右码", "试加砝码", "移动游码", "读数"],
    dur: (s, P) => [1600, 2200, 1500, 900 * build(P).trials.length, 1800, 1500][s] || 1500,
    caption(P, s){
      const b = build(P), L = P.tilt === "left", Ws = b.kept.length ? b.kept.map(w => w + " g").join("、") : "";
      switch (s){
        case 0: return `把天平放在<b>水平台</b>上，用镊子把游码拨到标尺左端的<b>零刻度线</b>处。`;
        case 1: return `指针偏向分度盘中线${L ? "左" : "右"}侧，说明${L ? "左" : "右"}边重，把平衡螺母<b>向${L ? "右" : "左"}调</b>，直到指针指在中线处，横梁平衡。`;
        case 2: return `物体放<b>左盘</b>，砝码放<b>右盘</b>（左物右码），砝码要用镊子夹取。指针偏左：左盘重。`;
        case 3: return b.kept.length ? `按<b>从大到小</b>试加砝码：加上后指针偏右说明砝码重了，取下换小的。右盘最后留下 ${Ws}，共 ${b.W} g。`
          : `按<b>从大到小</b>试加砝码，可连最小的 5 g 砝码都嫌重，全部取下，只能靠游码。`;
        case 4: return b.r > 0 ? `${b.kept.length ? "砝码还差一点，又没有更小的砝码" : "物体很轻"}，就向右<b>移动游码</b>，直到横梁平衡。游码<b>左边缘</b>对准 ${fm(b.r)} g。`
          : `砝码正好使横梁平衡，游码留在零刻度线处，不用移动。`;
        default: return `物体质量 = 砝码总质量 + 游码示数：<i>m</i> = ${b.W} g + ${fm(b.r)} g = <b>${fm(b.m)} g</b>。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), L = P.tilt === "left", a = i => vis(s, k, i), a0 = a(0), a1 = a(1), a2 = a(2), a3 = a(3), a4 = a(4), a5 = a(5);
      T(g, 24, 38, "天平的使用", { size: 27, fill: "main", weight: 600, halo: false });

      // —— 每一时刻的状态：游码位置、右盘砝码、指针偏角、平衡螺母位移 ——
      let rider = s === 0 ? lerp(R_START, 0, ease(sub(k, 0.2, 0.8))) : s === 4 ? b.r * ease(sub(k, 0.15, 0.75)) : s > 4 ? b.r : 0;
      const tilt0 = L ? 2.2 : -2.2;                                    // 调节前的不平衡（g 当量，正值左重）
      let theta, nut = 0, onPan = [], trialW = null;                    // nut：平衡螺母移动的像素（正值向右）
      if (s === 0) theta = ang(tilt0);
      else if (s === 1){ const u = sub(k, 0.25, 1); nut = (L ? 8 : -8) * ease(sub(k, 0.1, 0.5)); theta = ang(tilt0) * (1 - u) * Math.cos(2.5 * Math.PI * u); }
      else { nut = L ? 8 : -8; theta = 0; }
      const objIn = s === 2 ? ease(sub(k, 0, 0.45)) : s > 2 ? 1 : 0;
      if (s === 2) theta = ang(b.m * sub(k, 0.35, 0.7));
      if (s === 3){
        const n = b.trials.length, i = Math.min(n - 1, Math.floor(k * n)), u = clamp(k * n - i, 0, 1), t = b.trials[i];
        onPan = b.trials.slice(0, i).filter(q => q.keep).map(q => q.w);
        const drop = ease(sub(u, 0, 0.3)), lift = t.keep ? 0 : ease(sub(u, 0.7, 1));
        trialW = { w: t.w, keep: t.keep, yOff: -70 * (1 - drop) - 60 * lift, op: Math.min(sub(u, 0, 0.15) * 3, 1) * (1 - lift) };
        const dBefore = b.m - t.before, dWith = b.m - t.before - t.w, sw = sub(u, 0.3, 0.55);
        theta = ang(lerp(dBefore, dWith, sw) + (t.keep ? 0 : (dBefore - dWith) * ease(sub(u, 0.7, 1))));
        if (k >= 1){ onPan = b.kept.slice(); trialW = null; theta = ang(b.m - b.W); }
      }
      if (s >= 4){ onPan = b.kept.slice(); theta = ang(b.m - b.W - rider); }

      // —— 水平台、底座、立柱 ——
      const oA = sub(a0, 0, 0.3);
      const ga = S(g, "g", { opacity: oA });
      S(ga, "line", { x1: 60, y1: TABLE, x2: 660, y2: TABLE, stroke: "ink", "stroke-width": 2.4 });
      for (let x = 70; x < 660; x += 22) S(ga, "line", { x1: x, y1: TABLE + 2, x2: x - 10, y2: TABLE + 12, stroke: "aux", "stroke-width": 1.4 });
      S(ga, "rect", { x: 110, y: BASEY, width: 500, height: TABLE - BASEY - 4, rx: 5, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
      [130, 590].forEach(x => S(ga, "rect", { x: x - 14, y: TABLE - 6, width: 28, height: 6, fill: "ink" }));
      S(ga, "rect", { x: CX - 8, y: PIVY + 8, width: 16, height: BASEY - PIVY - 8, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
      // 分度盘
      const dial = S(ga, "g", {}), rr0 = PLEN - 22, rr1 = PLEN + 2, P0 = [CX, PIVY];
      const at = (deg, r) => [P0[0] - Math.sin(deg * Math.PI / 180) * r, P0[1] + Math.cos(deg * Math.PI / 180) * r];
      const pts = []; for (let d = -19; d <= 19; d += 2) pts.push(at(d, rr1)); for (let d = 19; d >= -19; d -= 2) pts.push(at(d, rr0));
      JY.poly(dial, pts, { fill: "bg", stroke: "ink", width: 1.8 });
      for (let d = -15; d <= 15; d += 3){ const big = d === 0; const p1 = at(d, rr1 - 2), p2 = at(d, big ? rr0 + 1 : rr1 - 10);
        S(dial, "line", { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: big ? "key" : "ink", "stroke-width": big ? 2.4 : 1.3 }); }

      // —— 托盘、横梁、标尺、游码、平衡螺母、指针 ——
      const oB = sub(a0, 0.1, 0.4), gb = S(g, "g", { opacity: oB });
      pan(gb, PL); pan(gb, PR);
      S(gb, "rect", { x: BL, y: BY, width: BR - BL, height: 16, rx: 4, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
      for (let i = 0; i <= 25; i++){ const x = scX(i * 0.2), big = i % 5 === 0; S(gb, "line", { x1: x, y1: BY + 1, x2: x, y2: BY + (big ? 9 : 5), stroke: "ink", "stroke-width": big ? 1.6 : 1 }); }
      [BL, BR].forEach(x => { const e = x === BL ? -1 : 1, nx = x + e * 14 + nut;          // 横梁两端的螺杆，平衡螺母在上面左右旋动
        S(gb, "line", { x1: x, y1: BY + 8, x2: x + e * 28, y2: BY + 8, stroke: "ink", "stroke-width": 3 });
        S(gb, "rect", { x: nx - 6, y: BY + 1, width: 12, height: 14, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.8 }); });
      S(gb, "polygon", { points: `${CX},${PIVY - 6} ${CX - 9},${PIVY + 9} ${CX + 9},${PIVY + 9}`, fill: "ink" });
      // 指针（在横梁后面），游码压在标尺前面
      const tip = at(theta, PLEN);
      S(gb, "line", { x1: CX, y1: PIVY, x2: tip[0], y2: tip[1], stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
      S(gb, "circle", { cx: CX, cy: PIVY, r: 3.5, fill: "bg", stroke: "ink", "stroke-width": 1.6 });
      S(gb, "rect", { x: scX(rider), y: BY - 5, width: 9, height: 25, rx: 1.5, fill: "key", stroke: "ink", "stroke-width": 1.2 });

      // —— 左盘的物体 ——
      if (objIn > 0){
        const side = 30 + 38 * Math.cbrt(b.m / 200), y = PANY - side - 90 * (1 - objIn);
        S(g, "rect", { x: PL - side / 2, y, width: side, height: side, rx: 4, fill: "obj", stroke: "ink", "stroke-width": 2.4, opacity: Math.min(1, objIn * 3) });
        T(g, PL, y - 12, "物体", { size: 18, anchor: "middle", opacity: Math.min(1, objIn * 3) });
      }
      // —— 右盘的砝码 ——
      const list = trialW ? onPan.concat([trialW.w]) : onPan, xs = slots(list);
      list.forEach((w, i) => { const isT = trialW && i === list.length - 1;
        weight(g, xs[i], w, isT ? trialW.yOff : 0, isT ? trialW.op : 1);
        if (isT) T(g, xs[i] + SIZE[w][0] / 2, PANY - SIZE[w][1] - 18 + trialW.yOff, w + " g", { size: 17, anchor: "middle", fill: trialW.keep ? "ok" : "key", weight: 600, opacity: trialW.op }); });
      if (s === 5){ const top = Math.min(...list.map(w => PANY - SIZE[w][1] - 6), PANY - 6);
        T(g, PR, top - 14, list.length ? "砝码共 " + b.W + " g" : "没有砝码", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: a5 }); }

      // —— 指针状态的提示（分度盘下方的小字不放，写在指针旁）——
      const lean = Math.abs(theta) > 1.2 ? (theta > 0 ? "指针偏左" : "指针偏右") : "指在中线";
      if (s >= 1 || k > 0.5) T(g, CX + 46, PIVY + PLEN - 4, lean, { size: 17, fill: Math.abs(theta) > 1.2 ? "key" : "ok", opacity: oB });

      // —— 器材名：只在讲到它的那一步出现 ——
      const n0 = sub(a0, 0.5, 0.9) * (1 - a1);
      if (n0 > 0){ T(g, scX(rider) + 4, BY - 14, "游码", { size: 18, anchor: "middle", fill: "key", opacity: n0 });
        T(g, 470, BY + 40, "标尺", { size: 18, anchor: "middle", fill: "aux", opacity: n0 });
        T(g, 60, TABLE + 32, "水平台", { size: 18, fill: "aux", opacity: n0 }); }
      const n1 = sub(a1, 0, 0.3) * (1 - a2);
      if (n1 > 0){
        T(g, BL - 4, BY + 44, "平衡螺母", { size: 18, anchor: "middle", fill: "main", opacity: n1 });
        T(g, CX - 14, PIVY + 70, "指针", { size: 18, anchor: "end", fill: "aux", opacity: n1 });
        T(g, CX - 50, PIVY + PLEN - 4, "分度盘", { size: 18, anchor: "end", fill: "aux", opacity: n1 });
        const dir = L ? 1 : -1, ao = sub(a1, 0.05, 0.4);
        [BL, BR].forEach(x => { const x0 = x + (x === BL ? -14 : 14) - dir * 18; arrow(g, x0, BY - 14, x0 + dir * 36, BY - 14, "main", 3, { opacity: ao, head: 11 }); });
      }

      // —— 标尺放大图 ——
      const gi = S(g, "g", { opacity: sub(a0, 0.3, 0.6) });
      T(gi, 24, INY + 20, "标尺放大", { size: 17, fill: "aux", halo: false });
      S(gi, "rect", { x: IN0 - 10, y: INY, width: IN1 - IN0 + 20, height: 26, rx: 4, fill: "soft", stroke: "ink", "stroke-width": 2 });
      for (let i = 0; i <= 25; i++){ const x = inX(i * 0.2), big = i % 5 === 0; S(gi, "line", { x1: x, y1: INY + 26, x2: x, y2: INY + 26 - (big ? 15 : 8), stroke: "ink", "stroke-width": big ? 2 : 1.2 });
        if (big) T(gi, x, INY + 46, String(i / 5), { size: 17, anchor: "middle", halo: false }); }
      T(gi, IN1 + 18, INY + 46, "g", { size: 17, halo: false });
      const rx = inX(rider);
      S(gi, "rect", { x: rx, y: INY - 8, width: 18, height: 36, rx: 2, fill: "key", stroke: "ink", "stroke-width": 1.6, opacity: 0.9 });
      if (s >= 4){ const o = s === 4 ? sub(k, 0.75, 1) : 1;
        S(g, "line", { x1: rx, y1: INY - 12, x2: rx, y2: INY + 28, stroke: "ok", "stroke-width": 2.6, opacity: o });
        T(g, rx, INY - 18, "游码示数 " + fm(b.r) + " g", { size: 18, anchor: rx < IN0 + 60 ? "start" : rx > IN1 - 60 ? "end" : "middle", fill: "ok", weight: 600, opacity: o }); }

      // —— 右栏：操作清单 ——
      const line = (i, y, txt, o, cur) => { if (o > 0) T(g, RX, y, txt, { size: 19, fill: cur ? "key" : "ink", weight: cur ? 600 : 400, opacity: o, halo: false }); };
      line(0, 86, "1  放水平台，游码归零", sub(a0, 0.3, 0.7), s === 0);
      line(1, 120, `2  指针偏${L ? "左" : "右"}，螺母${L ? "右" : "左"}调`, sub(a1, 0, 0.4), s === 1);
      line(2, 154, "3  左盘放物，右盘放码", sub(a2, 0, 0.4), s === 2);
      line(3, 188, "4  从大到小试加砝码", sub(a3, 0, 0.1), s === 3);
      if (a3 > 0){ const n = b.trials.length;
        b.trials.forEach((t, i) => { const o = s > 3 ? 1 : sub(k * n - i, 0.5, 0.75); if (o <= 0) return; const y = 220 + i * 29;
          T(g, RX + 24, y, t.w + " g", { size: 18, fill: "ink", opacity: o, halo: false });
          const bal = t.keep && Math.abs(b.m - t.before - t.w) < 1e-9;
          T(g, RX + 86, y, bal ? "平衡，留下" : t.keep ? "偏左，留下" : "偏右，取下", { size: 18, fill: t.keep ? "ok" : "key", opacity: o, halo: false }); }); }
      line(4, 412, b.r > 0 ? `5  移游码到 ${fm(b.r)} g` : "5  游码不动", sub(a4, 0, 0.4), s === 4);
      if (a5 > 0){
        const o = sub(a5, 0.2, 1);
        T(g, RX, 500, "`m` = " + b.W + " g + " + fm(b.r) + " g", { size: 23, fill: "key", weight: 600, opacity: o, halo: false });
        T(g, RX + 26, 536, "= " + fm(b.m) + " g", { size: 26, fill: "key", weight: 600, opacity: o, halo: false });
      }
    }
  };
})());
