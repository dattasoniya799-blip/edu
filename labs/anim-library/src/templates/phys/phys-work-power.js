/* 功率：甲、乙两人爬楼，W = Gh，比较做功快慢，P = W/t，P = Fv */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, seg, poly, fracT, pulse } = JY;
  const GY = 460, TOP = 160, CW = 160, COLS = [34, 226], DX = 412, X0 = 500, X1 = 936; // 地面、楼顶、每列楼梯宽、两列起点、高度标注、右栏
  const NSTEP = 10;
  const eq = (x, d = 1) => (Math.abs(x * 10 ** d - Math.round(x * 10 ** d)) > 1e-6 ? "≈ " : "= ") + num(x, d);
  const NAMES = ["甲", "乙"], COLS_C = ["main", "alt"];

  function derive(P){
    const G = [P.G1, P.G2], t = [P.t1, P.t2], W = G.map(g => g * P.h), Pw = W.map((w, i) => w / t[i]), v = t.map(x => P.h / x);
    const sameT = P.t1 === P.t2, sameW = Math.abs(W[0] - W[1]) < 1e-9;
    const faster = Math.abs(Pw[0] - Pw[1]) < 1e-9 ? -1 : Pw[0] > Pw[1] ? 0 : 1;
    return { G, t, W, Pw, v, sameT, sameW, faster };
  }
  /* 楼梯表面：第 c 列，横坐标 x 处脚踩的高度 */
  function stairY(c, x){
    const x0 = COLS[c], w = CW / NSTEP; if (x <= x0) return GY; if (x >= x0 + CW) return TOP;
    const i = Math.floor((x - x0) / w); return GY - (GY - TOP) * (i + 1) / NSTEP;
  }
  function person(g, x, yf, ps, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), w = o.walk || 0;
    const head = [x + 3 * ps, yf - 92 * ps], sh = [x + 2 * ps, yf - 76 * ps], hip = [x, yf - 42 * ps], st = { color: "ink", width: 3.2 };
    seg(gg, hip, [x - (10 - w * 8) * ps, yf], st); seg(gg, hip, [x + (10 - w * 8) * ps, yf], st); seg(gg, sh, hip, st);
    poly(gg, [sh, [x + 12 * ps, yf - 60 * ps], [x + 16 * ps, yf - 48 * ps]], { close: false, stroke: "ink", width: 3.2 });
    poly(gg, [sh, [x - 8 * ps, yf - 58 * ps], [x - 4 * ps, yf - 46 * ps]], { close: false, stroke: "ink", width: 3.2 });
    S(gg, "circle", { cx: head[0], cy: head[1], r: 12 * ps, fill: "bg", stroke: "ink", "stroke-width": 3 });
    return { center: [x, yf - 56 * ps] };
  }
  const sub2 = (n, c) => `\`${n}\`_{${c}}`;

  return {
    id: "phys-work-power", subject: "物理", module: "功和机械能", title: "功率",
    desc: "给出甲、乙两人的体重、楼高和各自爬楼用的时间，演示两人上楼、算各自做的功 W = Gh，比较做功快慢（时间相同比做功、做功相同比时间），用 P = W/t 算功率，再推出 P = Fv 并说明汽车上坡换低挡。爬楼功率、比较做功快慢的题用它。",
    kps: ["功率的物理意义（表示做功的快慢）", "比较做功快慢的方法", "功率的计算 P = W/t", "P = Fv 及其应用", "估测爬楼的功率"],
    params: [
      { key: "G1", label: "甲的体重 G甲", min: 300, max: 800, step: 10, unit: "N" },
      { key: "G2", label: "乙的体重 G乙", min: 300, max: 800, step: 10, unit: "N" },
      { key: "h", label: "楼高 h", min: 3, max: 18, step: 1, unit: "m" },
      { key: "t1", label: "甲用的时间 t甲", min: 5, max: 60, step: 1, unit: "s" },
      { key: "t2", label: "乙用的时间 t乙", min: 5, max: 60, step: 1, unit: "s" } ],
    presets: [
      { name: "做功、时间都不同", p: { G1: 600, G2: 400, h: 10, t1: 30, t2: 16 } },
      { name: "时间相同比做功", p: { G1: 600, G2: 450, h: 9, t1: 20, t2: 20 } },
      { name: "做功相同比时间", p: { G1: 500, G2: 500, h: 12, t1: 15, t2: 25 } },
      { name: "体重大的反而功率小", p: { G1: 700, G2: 500, h: 15, t1: 42, t2: 20 } },
      { name: "两人一样快", p: { G1: 600, G2: 400, h: 6, t1: 18, t2: 12 } } ],
    stepNames: ["两人上楼", "各自做功", "比较快慢", "算功率", "P = Fv"],
    dur: [2600, 1500, 1400, 1600, 1500],
    caption(P, s){
      const d = derive(P), h = num(P.h), W = d.W.map(x => num(x)), Pw = d.Pw.map(x => eq(x));
      switch (s){
        case 0: return `甲重 ${num(P.G1)} N，乙重 ${num(P.G2)} N，都从一楼爬到 ${h} m 高的楼上。甲用了 ${num(P.t1)} s，乙用了 ${num(P.t2)} s。`;
        case 1: return `上楼要克服自身重力做功 <i>W</i> = <i>Gh</i>：甲做功 ${W[0]} J，乙做功 ${W[1]} J。`;
        case 2: return d.sameT && d.sameW ? `两人做的功相同，用的时间也相同，<b>做功一样快</b>。`
          : d.sameT ? `时间相同，比做功多少：<b>${NAMES[d.W[0] > d.W[1] ? 0 : 1]}做的功多，做功快</b>。`
          : d.sameW ? `做功相同，比所用时间：<b>${NAMES[d.t[0] < d.t[1] ? 0 : 1]}用的时间少，做功快</b>。`
          : `做的功不同，用的时间也不同，就比<b>单位时间内做的功</b>——这就是<b>功率</b>。`;
        case 3: return `<i>P</i> = <i>W</i>/<i>t</i>：<i>P</i><sub>甲</sub> ${Pw[0]} W，<i>P</i><sub>乙</sub> ${Pw[1]} W。` +
          (d.faster < 0 ? `功率相等，<b>两人做功一样快</b>。` : `<b>${NAMES[d.faster]}的功率大，做功快</b>。`);
        default: return `<i>P</i> = <i>W</i>/<i>t</i> = <i>Fs</i>/<i>t</i> = <b><i>Fv</i></b>。功率一定时，速度越小牵引力越大，所以汽车上坡要<b>换低挡减速</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = derive(P), a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, "功率", { size: 27, fill: "main", weight: 600, halo: false });
      const tmax = Math.max(P.t1, P.t2), clock = s === 0 ? k * tmax : tmax;

      // 两列楼梯
      seg(g, [24, GY], [DX - 10, GY], { width: 2.6 });
      for (let x = 34; x < DX - 10; x += 22) seg(g, [x, GY], [x - 10, GY + 10], { color: "aux", width: 1.4 });
      for (let c = 0; c < 2; c++){
        const x0 = COLS[c], w = CW / NSTEP, pts = [[x0, GY]];
        for (let i = 0; i < NSTEP; i++){ const x = x0 + w * i, y1 = GY - (GY - TOP) * (i + 1) / NSTEP; pts.push([x, y1], [x + w, y1]); }
        pts.push([x0 + CW + 14, TOP]);
        poly(g, pts.concat([[x0 + CW + 14, GY]]), { fill: "soft", stroke: "none" });
        poly(g, pts, { close: false, stroke: "ink", width: 2.4 });
      }

      // 人
      const ctr = [];
      for (let c = 0; c < 2; c++){
        const p = clamp(clock / d.t[c], 0, 1), x = lerp(COLS[c] - 6, COLS[c] + CW - 4, s === 0 ? p : 1), y = stairY(c, x), ps = 0.72 + d.G[c] / 2500;
        const r = person(g, x, y, ps, { walk: s === 0 && p < 1 ? Math.sin(p * 30) : 0 }); ctr.push([x, y, ps, r.center]);
        const cx = COLS[c] + CW / 2, col = COLS_C[c];
        T(g, cx, GY + 34, `${NAMES[c]}  \`G\` = ${num(d.G[c])} N`, { size: 19, anchor: "middle", fill: col, weight: 600 });
        const tt = Math.min(clock, d.t[c]);
        T(g, cx, GY + 64, `\`t\` = ${s === 0 && p < 1 ? num(tt, 0) : num(d.t[c])} s`, { size: 19, anchor: "middle", fill: p >= 1 ? col : "aux" });
        if (s === 0 && p >= 1 && clock - d.t[c] < tmax * 0.12) pulse(g, [x, y - 50], (clock - d.t[c]) / (tmax * 0.12), col, 14);
      }

      // 第 2 步：重力箭头和楼高
      if (a1 > 0){
        const e = easeOut(sub(a1, 0, 0.6));
        for (let c = 0; c < 2; c++){
          const [x, , , cc] = ctr[c], L = d.G[c] * 0.13;
          arrow(g, cc[0] + 22, cc[1] - 10, cc[0] + 22, cc[1] - 10 + L * e, "key", 3.4);
          T(g, cc[0] + 30, cc[1] - 10 + L * 0.6 + 6, sub2("G", NAMES[c]), { size: 19, fill: "key", opacity: sub(a1, 0.4, 0.8) });
        }
        const o = sub(a1, 0, 0.5);
        seg(g, [COLS[1] + CW + 14, TOP], [DX + 8, TOP], { color: "aux", width: 1.6, dash: "5 4", opacity: o });
        seg(g, [DX - 7, GY], [DX + 7, GY], { color: "ok", width: 2.2, opacity: o });
        seg(g, [DX - 7, TOP], [DX + 7, TOP], { color: "ok", width: 2.2, opacity: o });
        seg(g, [DX, GY], [DX, lerp(GY, TOP, ease(o))], { color: "ok", width: 2.4 });
        T(g, DX + 10, (GY + TOP) / 2 + 7, `\`h\` = ${num(P.h)} m`, { size: 20, fill: "ok", weight: 600, opacity: sub(a1, 0.3, 0.8) });
      }

      // 右栏
      const block = (y, h, a, title) => { const gg = S(g, "g", { opacity: a });
        S(gg, "rect", { x: X0, y, width: X1 - X0, height: h, rx: 8, fill: "soft" });
        T(gg, X0 + 14, y + 28, title, { size: 20, weight: 600, halo: false }); return gg; };
      if (a1 > 0){
        const gg = block(62, 100, sub(a1, 0, 0.4), "① 克服重力做功 `W` = `Gh`");
        for (let c = 0; c < 2; c++) T(gg, X0 + 24, 62 + 60 + c * 28, `${sub2("W", NAMES[c])} = ${num(d.G[c])} N × ${num(P.h)} m = ${num(d.W[c])} J`,
          { size: 19, fill: COLS_C[c], opacity: sub(a1, 0.3 + c * 0.25, 0.65 + c * 0.25), halo: false });
      }
      if (a2 > 0){
        const gg = block(172, 96, sub(a2, 0, 0.4), "② 谁做功快？"), o1 = sub(a2, 0.3, 0.6), o2 = sub(a2, 0.6, 1);
        let l1, l2, col = "key";
        if (d.sameT && d.sameW){ l1 = `做功相同，时间也相同（都是 ${num(P.t1)} s）`; l2 = "两人做功一样快"; col = "ok"; }
        else if (d.sameT){ const f = d.W[0] > d.W[1] ? 0 : 1; l1 = `时间相同（都是 ${num(P.t1)} s），比做功`; l2 = `${sub2("W", NAMES[f])} > ${sub2("W", NAMES[1 - f])}，${NAMES[f]}做功快`; }
        else if (d.sameW){ const f = d.t[0] < d.t[1] ? 0 : 1; l1 = `做功相同（都是 ${num(d.W[0])} J），比时间`; l2 = `${sub2("t", NAMES[f])} < ${sub2("t", NAMES[1 - f])}，${NAMES[f]}做功快`; }
        else { l1 = "做功不同，时间也不同"; l2 = "比单位时间内做的功 → 功率"; }
        T(gg, X0 + 24, 172 + 58, l1, { size: 19, opacity: o1, halo: false });
        T(gg, X0 + 24, 172 + 86, l2, { size: 19, fill: col, weight: 600, opacity: o2, halo: false });
      }
      if (a3 > 0){
        const y0 = 278, gg = block(y0, 160, sub(a3, 0, 0.3), "③ 功率 `P` = `W`/`t`");
        const rows = [y0 + 76, y0 + 132], widths = [];
        const pm = Math.max(d.Pw[0], d.Pw[1]);
        for (let c = 0; c < 2; c++){
          const o = sub(a3, 0.2 + c * 0.25, 0.5 + c * 0.25), rg = S(gg, "g", { opacity: o }), y = rows[c];
          const t1 = T(rg, X0 + 24, y + 7, sub2("P", NAMES[c]) + " =", { size: 20, fill: COLS_C[c], halo: false });
          let x = X0 + 24 + t1.getComputedTextLength() + 8;
          const top = `${num(d.W[c])} J`, bot = `${num(d.t[c])} s`, fw = Math.max(top.length, bot.length) * 10.5 + 8;
          fracT(rg, x + fw / 2, y, top, bot, { size: 19, fill: COLS_C[c], halo: false }); x += fw + 8;
          const t3 = T(rg, x, y + 7, `${eq(d.Pw[c])} W`, { size: 20, fill: COLS_C[c], weight: 600, halo: false });
          widths.push(x + t3.getComputedTextLength());
        }
        // 功率条：长短与功率成正比
        const bx = Math.max(...widths) + 18, room = X1 - 14 - bx, e = ease(sub(a3, 0.6, 1));
        for (let c = 0; c < 2; c++){
          const w = room * d.Pw[c] / pm * e;
          if (w > 0.5) S(gg, "rect", { x: bx, y: rows[c] - 11, width: w, height: 22, rx: 3, fill: COLS_C[c] });
        }
        T(gg, X1 - 14, y0 + 28, d.faster < 0 ? "一样快" : `${NAMES[d.faster]}做功快`, { size: 20, anchor: "end", fill: "key", weight: 600, opacity: sub(a3, 0.8, 1), halo: false });
      }
      if (a4 > 0){
        const y0 = 448, gg = block(y0, 132, sub(a4, 0, 0.3), "④ `P` = `W`/`t` = `Fs`/`t` = `Fv`");
        for (let c = 0; c < 2; c++) T(gg, X0 + 24, y0 + 58 + c * 28, `${NAMES[c]}：\`v\` = \`h\`/\`t\` ${eq(d.v[c], 2)} m/s，\`Gv\` ${eq(d.Pw[c])} W`,
          { size: 18, fill: COLS_C[c], opacity: sub(a4, 0.25 + c * 0.2, 0.55 + c * 0.2), halo: false });
        T(gg, X0 + 24, y0 + 118, "汽车上坡换低挡：`P` 一定，`v` 减小，`F` 增大", { size: 18, fill: "key", weight: 600, opacity: sub(a4, 0.7, 1), halo: false });
      }
    }
  };
})());
