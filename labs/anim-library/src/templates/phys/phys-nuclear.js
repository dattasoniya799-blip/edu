/* 核能：裂变与聚变 —— 原子核的组成 → 核反应 → 放出能量 → 链式反应 / 热核反应 → 应用 → 不可再生能源
 * 裂变：n + 铀 235 → 钡 141 + 氪 92 + 3n，或 → 氙 140 + 锶 94 + 2n（质量数、电荷数都守恒）。
 * 聚变：氘（1p1n）+ 氚（1p2n）→ 氦 4（2p2n）+ n。
 * 原子核里画的小球只是示意，个数按质子、中子的比例缩小。 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, seg, dot, poly, pulse, geo } = JY;
  const RB = 9, CX = 250, CY = 175;                                    // 小球半径、反应中心
  const PROD = {
    BaKr3: { a: "钡", A: 141, ap: 56, b: "氪", B: 92, bp: 36, n: 3 },
    XeSr2: { a: "氙", A: 140, ap: 54, b: "锶", B: 94, bp: 38, n: 2 } };

  function derive(P){
    const fis = P.type === "fission", pr = PROD[P.prod || "BaKr3"];
    return { fis, pr, ctrl: !!P.ctrl, nOut: fis ? pr.n : 1 };
  }
  /* 一团核子（费马螺线排布），按比例给质子、中子上色。sx/sy 用来压扁、拉长 */
  function cluster(g, c, N, Np, o = {}){
    const rb = o.rb || RB, k = rb * 0.98, gg = S(g, "g", { opacity: o.opacity }), sx = o.sx || 1, sy = o.sy || 1;
    // 质子散开分布：按一个与螺线角度无关的伪随机数排序，取前 Np 个
    const h = i => { const v = Math.sin(i * 12.9898 + N * 7.233) * 43758.5453; return v - Math.floor(v); };
    const prot = new Set([...Array(N).keys()].sort((a, b) => h(a) - h(b)).slice(0, Np));
    for (let i = N - 1; i >= 0; i--){
      const r = k * Math.sqrt(i + 0.5), th = i * 2.39996 + (o.rot || 0), isP = prot.has(i);
      ball(gg, [c[0] + r * Math.cos(th) * sx, c[1] + r * Math.sin(th) * sy], isP, rb);
    }
    return k * Math.sqrt(N);
  }
  function ball(g, p, isP, rb = RB, op){
    S(g, "circle", { cx: p[0], cy: p[1], r: rb, fill: isP ? "key" : "shade", stroke: "ink", "stroke-width": rb > 9 ? 1.6 : 1.1, opacity: op });
  }
  /* 小核（几个核子，手排位置） */
  const SMALL = { D: [[-0.52, 0, 1], [0.52, 0, 0]], T: [[-0.55, 0.32, 1], [0.55, 0.32, 0], [0, -0.6, 0]], He: [[-0.52, -0.5, 1], [0.52, -0.5, 0], [-0.52, 0.5, 0], [0.52, 0.5, 1]] };
  function small(g, c, kind, rb, op){ const gg = S(g, "g", { opacity: op }); SMALL[kind].forEach(([x, y, p]) => ball(gg, [c[0] + x * rb * 1.9, c[1] + y * rb * 1.9], !!p, rb)); }
  function burst(g, c, r0, r1, op, n = 12){
    if (op <= 0) return; const gg = S(g, "g", { opacity: op });
    for (let i = 0; i < n; i++){ const a = i * 2 * Math.PI / n + 0.13, u = [Math.cos(a), Math.sin(a)], l = i % 2 ? r1 : r1 * 0.78;
      seg(gg, geo.add(c, geo.mul(u, r0)), geo.add(c, geo.mul(u, l)), { color: "key", width: 3 }); }
  }
  const pt = (a, b, t) => geo.lerp(a, b, t);

  /* 裂变：碎片与中子的终点 */
  const FA = [366, 108], FB = [362, 236];
  const NEND = n => n === 3 ? [[452, 176], [150, 244], [158, 98]] : [[452, 176], [150, 244]];

  return {
    id: "phys-nuclear", subject: "物理", module: "能源", title: "核能：裂变与聚变",
    desc: "讲原子核的组成，演示中子轰击铀核发生裂变（可选放出 3 个或 2 个中子）及链式反应（可控 = 核电站，不可控 = 原子弹），或氘核与氚核聚变成氦核（热核反应，太阳、氢弹、受控核聚变），最后说明核能是不可再生能源。",
    kps: ["原子核的组成", "核裂变与链式反应", "核聚变（热核反应）", "核电站与原子弹、氢弹", "核能是不可再生能源"],
    params: [
      { key: "type", label: "核反应", values: ["fission", "fusion"], names: ["裂变", "聚变"] },
      { key: "ctrl", label: "可控（裂变：核电站；聚变：受控核聚变）", type: "bool" },
      { key: "prod", label: "裂变产物（只对裂变有效）", values: ["BaKr3", "XeSr2"], names: ["钡 + 氪 + 3 个中子", "氙 + 锶 + 2 个中子"], optional: true } ],
    presets: [
      { name: "铀核裂变（核电站）", p: { type: "fission", ctrl: true, prod: "BaKr3" } },
      { name: "链式反应不加控制（原子弹）", p: { type: "fission", ctrl: false, prod: "BaKr3" } },
      { name: "裂变放出 2 个中子", p: { type: "fission", ctrl: false, prod: "XeSr2" } },
      { name: "氘氚聚变（太阳、氢弹）", p: { type: "fusion", ctrl: false } },
      { name: "受控核聚变（研究中）", p: { type: "fusion", ctrl: true } } ],
    stepNames: ["原子核", "核反应", "放出能量", "大量发生", "应用", "能源分类"],
    dur: [1300, 2200, 1500, 2600, 1300, 1300],
    caption(P, s){
      const d = derive(P), pr = d.pr;
      if (d.fis) switch (s){
        case 0: return `原子核由<b>质子</b>和<b>中子</b>组成。铀 235 原子核里有 92 个质子、143 个中子。`;
        case 1: return `用<b>中子</b>轰击铀 235 原子核，铀核<b>分裂</b>成${pr.a}核、${pr.b}核两个中等大小的核，并放出 ${pr.n} 个中子，这就是<b>核裂变</b>。`;
        case 2: return `裂变时放出<b>巨大的能量</b>：1 kg 铀全部裂变放出的能量，超过 2000 t 煤完全燃烧时放出的能量。`;
        case 3: return d.ctrl ? `放出的中子又去轰击别的铀核，形成<b>链式反应</b>。用控制棒吸收多余的中子，反应就能<b>平稳</b>进行。`
          : `放出的中子再去轰击别的铀核，1 → ${pr.n} → ${pr.n * pr.n} → …，<b>链式反应</b>越来越剧烈，瞬间放出巨大能量。`;
        case 4: return d.ctrl ? `<b>核电站</b>利用<b>可控</b>的链式反应发电：核能 → 内能 → 机械能 → 电能。`
          : `<b>原子弹</b>利用<b>不加控制</b>的链式反应，在极短时间内放出巨大能量。`;
        default: return `核燃料（铀矿）用掉后不能在短期内从自然界得到补充，所以核能属于<b>不可再生能源</b>。`;
      }
      switch (s){
        case 0: return `原子核由<b>质子</b>和<b>中子</b>组成。氘核有 1 个质子、1 个中子；氚核有 1 个质子、2 个中子。`;
        case 1: return `在超高温下，氘核和氚核<b>结合</b>成一个氦核，同时放出 1 个中子，这就是<b>核聚变</b>。`;
        case 2: return `聚变时也放出<b>巨大的能量</b>，而且同样质量的核燃料，聚变放出的能量比裂变还多。`;
        case 3: return d.ctrl ? `要让聚变<b>受控制</b>地平稳进行，需用强磁场约束上亿摄氏度的高温物质，目前还在研究中。`
          : `聚变要在几百万摄氏度以上的高温下进行，所以又叫<b>热核反应</b>。大量原子核同时聚变，放出惊人的能量。`;
        case 4: return d.ctrl ? `受控核聚变装置被称为“<b>人造太阳</b>”，我国正在研究，将来有望用来发电。`
          : `<b>太阳</b>内部时刻进行着大规模的核聚变；<b>氢弹</b>利用的是不加控制的聚变。`;
        default: return `核燃料用掉后不能在短期内从自然界得到补充，所以核能属于<b>不可再生能源</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = derive(P), pr = d.pr;
      T(g, 24, 38, "核能：裂变与聚变", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      // 图例
      const lo = sub(a0, 0, 0.4);
      ball(g, [302, 31], true, 8, lo); T(g, 316, 38, "质子", { size: 18, opacity: lo });
      ball(g, [378, 31], false, 8, lo); T(g, 392, 38, "中子", { size: 18, opacity: lo });

      /* ---------- 左：一次核反应 ---------- */
      if (d.fis){
        const t1 = sub(a1, 0, 0.35), t2 = sub(a1, 0.35, 0.55), t3 = ease(sub(a1, 0.55, 1));
        const ends = NEND(pr.n);
        if (s === 0 || (s === 1 && t3 <= 0)){
          const R = cluster(g, [CX, CY], 37, 14, { opacity: sub(a0, 0, 0.5), sx: 1 + 0.28 * t2, sy: 1 - 0.16 * t2 });
          if (s === 1){ const p = pt([40, CY], [CX - R - RB - 2, CY], ease(t1)); ball(g, p, false); if (t1 < 1) arrow(g, p[0] - 40, p[1], p[0] - 12, p[1], "main", 2.4, { head: 9 }); }
        } else {
          // 碎片与放出的中子
          cluster(g, pt([CX - 4, CY - 18], FA, t3), 22, 9);
          cluster(g, pt([CX + 4, CY + 18], FB, t3), 15, 6, { rot: 1 });
          ends.forEach(e => { const p = pt([CX, CY], e, t3), u = geo.unit(geo.sub(e, [CX, CY]));
            ball(g, p, false);
            const q = geo.add(p, geo.mul(u, 12)); arrow(g, q[0], q[1], q[0] + u[0] * 26, q[1] + u[1] * 26, "main", 2.4, { head: 9, opacity: sub(a1, 0.8, 1) }); });
        }
        T(g, CX, 302, "铀 235 原子核", { size: 19, anchor: "middle", weight: 600, opacity: sub(a0, 0.4, 0.9) });
        T(g, CX, 328, "92 个质子 + 143 个中子", { size: 19, anchor: "middle", opacity: sub(a0, 0.4, 0.9) });
      } else {
        const t1 = ease(sub(a1, 0, 0.5)), t3 = ease(sub(a1, 0.55, 1)), rb = 17;
        if (s === 0 || (s === 1 && t3 <= 0)){
          small(g, pt([120, CY], [CX - 40, CY], t1), "D", rb, sub(a0, 0, 0.5));
          small(g, pt([380, CY], [CX + 42, CY], t1), "T", rb, sub(a0, 0, 0.5));
          if (s === 0 || t1 < 1){ const o = s === 0 ? sub(a0, 0.4, 0.9) : 1 - sub(a1, 0.3, 0.5);
            T(g, 120, CY + 60, "氘核", { size: 19, anchor: "middle", weight: 600, opacity: o });
            T(g, 380, CY + 60, "氚核", { size: 19, anchor: "middle", weight: 600, opacity: o }); }
          if (s === 1) burst(g, [CX, CY], 30, 46, sub(a1, 0.45, 0.55) * (1 - t3));
        } else {
          small(g, pt([CX, CY], [172, CY], t3), "He", rb, 1);
          const e = [438, 112], p = pt([CX, CY], e, t3), u = geo.unit(geo.sub(e, [CX, CY]));
          ball(g, p, false, rb);
          const q = geo.add(p, geo.mul(u, 24)); arrow(g, q[0], q[1], q[0] + u[0] * 28, q[1] + u[1] * 28, "main", 2.4, { head: 9, opacity: sub(a1, 0.8, 1) });
        }
        T(g, CX, 302, "氘核：1 个质子 + 1 个中子", { size: 19, anchor: "middle", opacity: sub(a0, 0.4, 0.9) });
        T(g, CX, 328, "氚核：1 个质子 + 2 个中子", { size: 19, anchor: "middle", opacity: sub(a0, 0.4, 0.9) });
      }
      // 放出能量
      if (a2 > 0){
        const c = d.fis ? [CX, CY] : [CX + 20, CY];
        burst(g, c, 16, 16 + 30 * easeOut(sub(a2, 0, 0.5)), 1);
        if (s === 2) pulse(g, c, a2, "key", 14);
        T(g, c[0], CY + 64, "放出能量", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a2, 0.3, 0.7) });
        const lo2 = sub(a2, 0.2, 0.6);
        if (d.fis){
          T(g, FA[0] + 50, FA[1] + 7, pr.a + "核", { size: 18, opacity: lo2 });
          T(g, FB[0] + 43, FB[1] + 7, pr.b + "核", { size: 18, opacity: lo2 });
        } else {
          T(g, 172, CY - 50, "氦核", { size: 18, anchor: "middle", opacity: lo2 });
          T(g, 438, 112 - 30, "中子", { size: 18, anchor: "middle", opacity: lo2 });
        }
        const eq = d.fis ? `中子 + 铀核 → ${pr.a}核 + ${pr.b}核 + ${pr.n} 个中子 + 能量` : "氘核 + 氚核 → 氦核 + 中子 + 能量";
        T(g, CX, 366, eq, { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(a2, 0.5, 1) });
      }

      /* ---------- 右：大量发生 ---------- */
      if (a3 > 0){
        const ho = sub(a3, 0, 0.2);
        if (d.fis){
          T(g, 720, 68, d.ctrl ? "链式反应（控制棒吸收多余中子）" : "链式反应（不加控制）", { size: 20, anchor: "middle", fill: "main", weight: 600, opacity: ho });
          const nu = (c, op, done) => { if (op <= 0) return; const gg = S(g, "g", { opacity: op });
            if (!done) S(gg, "circle", { cx: c[0], cy: c[1], r: 13, fill: "keyS", stroke: "key", "stroke-width": 2 });
            else { S(gg, "circle", { cx: c[0] - 6, cy: c[1] - 5, r: 8, fill: "keyS", stroke: "key", "stroke-width": 1.6 }); S(gg, "circle", { cx: c[0] + 6, cy: c[1] + 6, r: 7, fill: "keyS", stroke: "key", "stroke-width": 1.6 });
              burst(gg, c, 15, 22, 1, 8); } };
          const path = (a, b, t, op) => { if (t <= 0) return; const u = geo.unit(geo.sub(b, a)), A = geo.add(a, geo.mul(u, 18)), B = geo.sub(b, geo.mul(u, 16)), E = pt(A, B, ease(t));
            seg(g, A, E, { color: "main", width: 1.8, opacity: op }); dot(g, E, { r: 4.5, color: "ink", opacity: op }); };
          const n = pr.n, X = [560, 690, 840], Y0 = 222;
          const gens = d.ctrl ? [[Y0], [Y0], [Y0]] : n === 3 ? [[Y0], [112, 222, 332], [90, 125, 160, 195, 230, 265, 300, 335, 370].map(y => y - 8)] : [[Y0], [147, 297], [100, 180, 264, 344]];
          // 第 0 代
          path([505, Y0], [X[0], Y0], sub(a3, 0, 0.15), 1);
          const f0 = sub(a3, 0.15, 0.22), f1 = sub(a3, 0.5, 0.57);
          nu([X[0], Y0], ho, f0 >= 1);
          const rods = d.ctrl ? [625, 765] : [];
          rods.forEach(x => { const o = sub(a3, 0, 0.2);
            [[118, 82], [246, 82]].forEach(([y, h]) => S(g, "rect", { x: x - 7, y, width: 14, height: h, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 1.6, opacity: o })); });
          if (rods.length) T(g, 695, 98, "控制棒", { size: 17, anchor: "middle", fill: "aux", opacity: sub(a3, 0, 0.2) });
          for (let gi = 0; gi < 2; gi++){
            const tg = sub(a3, gi ? 0.57 : 0.22, gi ? 0.85 : 0.5);
            gens[gi].forEach((y, j) => {
              if (d.ctrl){
                path([X[gi], y], [X[gi + 1], Y0], tg, 1);
                for (let e = 0; e < n - 1; e++){ const yy = Y0 + (e ? 58 : -58); path([X[gi], y], [rods[gi], yy], tg, 0.9); }
              } else {
                const kids = gens[gi + 1].slice(j * n, j * n + n);
                kids.forEach(ky => path([X[gi], y], [X[gi + 1], ky], tg, 1));
              }
            });
            gens[gi + 1].forEach(y => nu([X[gi + 1], y], sub(tg, 0.6, 1), gi === 0 && f1 >= 1));
          }
          if (!d.ctrl){ const o = sub(a3, 0.85, 1); T(g, 905, Y0 + 6, "…", { size: 26, anchor: "middle", weight: 600, opacity: o }); }
          const cnt = d.ctrl ? [1, 1, 1] : [1, n, n * n];
          X.forEach((x, i) => T(g, x, 400, `${cnt[i]} 个铀核`, { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, [0.1, 0.45, 0.8][i], [0.25, 0.6, 0.95][i]) }));
        } else {
          T(g, 715, 68, d.ctrl ? "受控核聚变：强磁场约束高温物质" : "热核反应：几百万摄氏度以上", { size: 20, anchor: "middle", fill: "main", weight: 600, opacity: ho });
          const C0 = [715, 238], so = sub(a3, 0, 0.3), gs = S(g, "g", { opacity: so }), pts = [];
          if (d.ctrl){
            S(gs, "ellipse", { cx: C0[0], cy: C0[1], rx: 200, ry: 120, fill: "keyS", stroke: "ink", "stroke-width": 2.6 });
            S(gs, "ellipse", { cx: C0[0], cy: C0[1], rx: 92, ry: 44, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
            for (let i = 0; i < 10; i++){ const a = i * Math.PI / 5 + 0.3, c = Math.cos(a), sn = Math.sin(a);
              seg(gs, [C0[0] + 80 * c, C0[1] + 36 * sn], [C0[0] + 214 * c, C0[1] + 132 * sn], { color: "alt", width: 5, opacity: 0.55 }); }
            for (let i = 0; i < 18; i++){ const a = i * 2 * Math.PI / 18 + (i % 2) * 0.17, r = i % 3 === 0 ? 0.62 : i % 3 === 1 ? 0.78 : 0.7;
              pts.push([C0[0] + 200 * r * Math.cos(a) * (0.85 + 0.15 * (r)), C0[1] + 120 * r * Math.sin(a) * 1.0]); }
            T(g, 715, 400, "磁场线圈", { size: 17, anchor: "middle", fill: "alt", opacity: so });
          } else {
            S(gs, "circle", { cx: C0[0], cy: C0[1], r: 128, fill: "keyS", stroke: "key", "stroke-width": 2.6 });
            for (let i = 0; i < 16; i++){ const a = i * Math.PI / 8, c = Math.cos(a), sn = Math.sin(a);
              seg(gs, [C0[0] + 138 * c, C0[1] + 138 * sn], [C0[0] + (i % 2 ? 152 : 160) * c, C0[1] + (i % 2 ? 152 : 160) * sn], { color: "key", width: 3 }); }
            for (let i = 0; i < 22; i++){ const r = 104 * Math.sqrt((i + 0.5) / 22), a = i * 2.39996; pts.push([C0[0] + r * Math.cos(a), C0[1] + r * Math.sin(a)]); }
          }
          pts.forEach((p, i) => { const o = sub(a3, 0.2 + (i % 7) * 0.05, 0.4 + (i % 7) * 0.05); if (o <= 0) return;
            if (i % 4 === 0){ burst(g, p, 6, 15, o, 8); }
            else { ball(g, p, true, 5.5, o); ball(g, [p[0] + 9, p[1] + 2], false, 5.5, o);      // 氘核：1 个质子 + 1 个中子
              if (i % 2) ball(g, [p[0] + 4, p[1] - 7], false, 5.5, o); }                         // 氚核再多 1 个中子
          });
        }
      }

      /* ---------- 应用 ---------- */
      if (a4 > 0){
        const y0 = 426, o = sub(a4, 0, 0.5), gc = S(g, "g", { opacity: o });
        S(gc, "rect", { x: 30, y: y0, width: 900, height: 84, rx: 10, fill: "soft" });
        S(gc, "rect", { x: 30, y: y0, width: 6, height: 84, fill: "ok" });
        const [h, l] = d.fis ? (d.ctrl ? ["核电站", "核反应堆里进行可控的链式反应：核能 → 内能 → 机械能 → 电能"] : ["原子弹", "链式反应不加控制，极短时间内放出巨大的能量"])
          : (d.ctrl ? ["受控核聚变（“人造太阳”）", "让聚变平稳、持续地进行，目前还在研究中"] : ["太阳、氢弹", "太阳内部时刻进行着大规模的核聚变；氢弹利用不加控制的聚变"]);
        T(gc, 56, y0 + 34, h, { size: 22, fill: "ok", weight: 600, halo: false });
        T(gc, 56, y0 + 68, l, { size: 19, halo: false });
      }
      if (a5 > 0) T(g, 480, 556, "核能属于不可再生能源", { size: 28, anchor: "middle", fill: "key", weight: 600, opacity: a5 });
    }
  };
})());
