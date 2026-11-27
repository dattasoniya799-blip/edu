/* 读函数图象（行程问题）：上方一条路、一个移动的点，下方 s–t 图象，两者同步；逐段读出走、停、返回，速度，总时间、最远距离、停留时间 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, seg, dot, poly, pulse, card, clamp, lerp, geo } = JY;
  const BOX = [96, 188, 562, 530], RX0 = 116, RX1 = 850, RY = 112;
  const CIRC = ["①", "②", "③", "④", "⑤"];

  function build(P){
    const pts = P.points.map(p => [+p[0], +p[1]]), n = pts.length - 1, tu = P.tUnit || "min", su = P.sUnit || "m";
    const Tt = pts[n][0], smax = Math.max(...pts.map(p => p[1]));
    const segs = [];
    for (let i = 0; i < n; i++){ const [t0, s0] = pts[i], [t1, s1] = pts[i + 1], dt = t1 - t0, ds = s1 - s0;
      segs.push({ i, t0, t1, s0, s1, dt, ds, v: Math.abs(ds) / dt, kind: Math.abs(ds) < 1e-9 ? 0 : ds > 0 ? 1 : -1 }); }
    const vmax = Math.max(...segs.map(q => q.v));
    segs.forEach(q => q.fast = q.v > 0 && Math.abs(q.v - vmax) < 1e-9);
    const stays = segs.filter(q => q.kind === 0), stayT = stays.reduce((a, q) => a + q.dt, 0);
    const iMax = pts.findIndex(p => p[1] === smax), jMax = pts.length - 1 - [...pts].reverse().findIndex(p => p[1] === smax);
    const pl = JY.plane({ xmin: -0.07 * Tt, xmax: 1.1 * Tt, ymin: -0.1 * smax, ymax: 1.15 * smax, box: BOX, equal: false });
    const sp = pts.map(p => pl.P(p));
    /* 段号 ①② 的位置：在段的两侧各试几处，挑离折线和别的段号最远的地方 */
    const labs = [];
    segs.forEach(q => {
      const A = sp[q.i], B = sp[q.i + 1], u = geo.unit(geo.sub(B, A)), nv = [u[1], -u[0]];
      let best = null, bs = -Infinity;
      for (const t of [0.5, 0.35, 0.65]) for (const d of [17, 24]) for (const sd of [1, -1]){
        const m = geo.lerp(A, B, t), c = [m[0] + nv[0] * d * sd, m[1] + nv[1] * d * sd];
        let sc = Infinity;
        for (let j = 0; j < sp.length - 1; j++){ const f = geo.foot(c, sp[j], sp[j + 1]), w = geo.dot(geo.sub(f, sp[j]), geo.sub(sp[j + 1], sp[j])) / (geo.dist(sp[j], sp[j + 1]) ** 2 || 1);
          const pp = w < 0 ? sp[j] : w > 1 ? sp[j + 1] : f; sc = Math.min(sc, geo.dist(c, pp)); }
        labs.forEach(l => sc = Math.min(sc, geo.dist(c, l) - 8));
        sc = Math.min(sc, c[0] - pl.sx(0) - 4, pl.sy(0) - c[1] - 4, BOX[2] - c[0], c[1] - BOX[1]);
        sc -= Math.abs(t - 0.5) * 6 + (d - 17) * 0.3;
        if (sc > bs){ bs = sc; best = c; } }
      labs.push(best); q.lab = best; });
    const speedU = su + "/" + tu;
    return { pts, segs, n, Tt, smax, stays, stayT, iMax, jMax, pl, sp, tu, su, speedU, road: s => RX0 + s / smax * (RX1 - RX0) };
  }
  /* 时刻 t 的离家距离 */
  const sAt = (pts, t) => { for (let i = 0; i < pts.length - 1; i++) if (t <= pts[i + 1][0]) return lerp(pts[i][1], pts[i + 1][1], (t - pts[i][0]) / (pts[i + 1][0] - pts[i][0])); return pts[pts.length - 1][1]; };
  const kindTxt = (q, su) => q.kind === 0 ? "停留不动" : q.kind > 0 ? `前进 ${num(q.ds)} ${su}` : (q.s1 === 0 ? `往回走 ${num(-q.ds)} ${su} 到家` : `往回走 ${num(-q.ds)} ${su}`);
  const playT = (k, Tt) => Tt * clamp((k - 0.04) / 0.9, 0, 1);

  return {
    id: "math-func-read-graph", subject: "数学", module: "函数", title: "读函数图象（行程）",
    desc: "给出离家距离 s 随时间 t 变化的折线（各转折点），上方小圆点沿路移动、下方同步画出 s–t 图象，逐段读出前进、停留、返回，每段速度，以及总时间、最远距离、停留时间。行程类读图题用它。",
    kps: ["函数的图象", "从函数图象中读取信息", "行程问题的图象", "速度 = 路程 ÷ 时间（图象越陡越快）"],
    params: [
      { key: "points", label: "转折点", type: "json", desc: "数组，每项 [时间 t, 离家距离 s]，3~6 个点，第一个点时间为 0，时间依次增大，距离不小于 0，如 [[0,0],[10,800],[15,800],[25,1800]]" },
      { key: "tUnit", label: "时间单位", values: ["min", "h", "s"], names: ["分钟 min", "小时 h", "秒 s"], optional: true },
      { key: "sUnit", label: "距离单位", values: ["m", "km"], names: ["米 m", "千米 km"], optional: true } ],
    presets: [
      { name: "途中停留", p: { points: [[0, 0], [10, 800], [15, 800], [25, 1800]], tUnit: "min", sUnit: "m" } },
      { name: "去了又回", p: { points: [[0, 0], [20, 1200], [30, 1200], [45, 0]], tUnit: "min", sUnit: "m" } },
      { name: "先慢后快", p: { points: [[0, 0], [10, 400], [15, 1000]], tUnit: "min", sUnit: "m" } },
      { name: "骑车出游（千米、小时）", p: { points: [[0, 0], [1, 12], [1.5, 12], [2.5, 30], [3, 30], [5, 0]], tUnit: "h", sUnit: "km" } },
      { name: "中途折回取东西", p: { points: [[0, 0], [6, 480], [9, 120], [11, 120], [20, 1200]], tUnit: "min", sUnit: "m" } },
      { name: "填错的例子（时间倒退）", p: { points: [[0, 0], [10, 500], [8, 700]] }, bad: true } ],
    validate(P){
      const a = P.points;
      if (!Array.isArray(a)) return "points 必须是数组，每项 [时间, 距离]，如 [[0,0],[10,800],[25,1800]]。";
      if (a.length < 3 || a.length > 6) return `points 有 ${a.length} 个点，需要 3~6 个点（2~5 段）。`;
      for (let i = 0; i < a.length; i++){ const p = a[i];
        if (!Array.isArray(p) || p.length !== 2 || !p.every(v => typeof v === "number" && isFinite(v))) return `第 ${i + 1} 个点写错了，每个点必须是 [时间, 距离] 两个数，如 [10, 800]。`;
        if (p[1] < 0) return `第 ${i + 1} 个点的距离是 ${num(p[1])}，离家距离不能是负数。`; }
      if (a[0][0] !== 0) return `第一个点的时间是 ${num(a[0][0])}，必须是 0（出发时刻）。`;
      for (let i = 1; i < a.length; i++) if (a[i][0] <= a[i - 1][0]) return `第 ${i + 1} 个点的时间 ${num(a[i][0])} 没有比前一个点的 ${num(a[i - 1][0])} 大。时间必须依次增大。`;
      const Tt = a[a.length - 1][0], smax = Math.max(...a.map(p => p[1]));
      if (smax <= 0) return "所有点的距离都是 0，图象只是一条横线。请至少让一个点离家距离大于 0。";
      if (Tt > 1e5 || smax > 1e6) return "数值太大了，请换用更大的单位（如 km、h）。";
      for (let i = 1; i < a.length; i++) if (a[i][0] - a[i - 1][0] < Tt / 15 - 1e-9) return `第 ${i} 段只用了 ${num(a[i][0] - a[i - 1][0])}，不到总时间 ${num(Tt)} 的 1/15，图上看不清。请让每段时间长一些。`;
      return null;
    },
    stepNames: ["两轴的含义", "逐段播放", "每段的速度", "总时间", "最远距离", "停留多久"],
    dur: (s, P) => s === 1 ? 1300 + 1100 * (Array.isArray(P.points) ? P.points.length - 1 : 3) : 1300,
    caption(P, s){
      const B = build(P), { segs, Tt, smax, stays, stayT, tu, su, speedU, pts, iMax, jMax } = B;
      switch (s){
        case 0: return `横轴表示<b>时间 <i>t</i></b>（${tu}），纵轴表示<b>离家的距离 <i>s</i></b>（${su}）。图象上一个点就是“某个时刻离家多远”。`;
        case 1: { const up = segs.some(q => q.kind > 0), st = stays.length > 0, bk = segs.some(q => q.kind < 0);
          const parts = [up && "图象<b>上升</b>是离家而去", st && "<b>水平</b>是停在原地", bk && "<b>下降</b>是往回走"].filter(Boolean);
          return `逐段看：${parts.join("，")}。路上的小圆点和图象上的点同步移动。`; }
        case 2: { const f = segs.filter(q => q.fast), z = stays.length ? "水平的段速度为 0。" : "";
          return `速度 = 路程 ÷ 时间。图象<b>越陡，速度越快</b>：第 ${f.map(q => CIRC[q.i]).join("、")} 段最陡，速度 ${num(f[0].v)} ${speedU}。${z}`; }
        case 3: { const e = pts[pts.length - 1][1];
          return `最后一个点的横坐标就是<b>总时间：${num(Tt)} ${tu}</b>。${e === 0 ? "这时离家距离为 0，已经回到家。" : `这时离家 ${num(e)} ${su}。`}`; }
        case 4: return `图象的最高点表示离家最远：<b>最远 ${num(smax)} ${su}</b>，${iMax === jMax ? `这时 <i>t</i> = ${num(pts[iMax][0])} ${tu}。` : `在 ${num(pts[iMax][0])}~${num(pts[jMax][0])} ${tu} 之间一直在这里。`}`;
        default: return stays.length ? `水平的段表示停留，停留时间看横轴上的长度：<b>共停留 ${num(stayT)} ${tu}</b>（${stays.map(q => `${num(q.t0)}~${num(q.t1)}`).join("，")}）。`
          : `图象中没有水平的段，说明<b>全程没有停留</b>。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { pts, segs, Tt, smax, stays, stayT, iMax, pl, sp, tu, su, speedU, road } = B, { sx, sy } = pl;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "读行程图象", { size: 27, fill: "main", weight: 600, halo: false });

      // 上方：路与家
      const r0 = ease(sub(a0, 0, 0.5));
      S(g, "line", { x1: RX0, y1: RY, x2: lerp(RX0, RX1 + 40, r0), y2: RY, stroke: "soft", "stroke-width": 14, "stroke-linecap": "round" });
      seg(g, [RX0, RY], [RX1 + 40, RY], { color: "aux", width: 2, progress: r0 });
      poly(g, [[RX0 - 30, RY], [RX0 - 30, RY - 18], [RX0 - 17, RY - 31], [RX0 - 4, RY - 18], [RX0 - 4, RY]], { stroke: "ink", width: 2.2, fill: "soft", opacity: a0 });
      T(g, RX0 - 17, RY + 32, "家", { size: 19, anchor: "middle", opacity: a0 });

      // 坐标轴
      const busyX = [], busyY = [];
      if (s >= 3) busyX.push([sx(Tt) - 22, sx(Tt) + 22]);
      if (s >= 4) busyY.push(sy(smax));
      pl.grid(g, { opacity: a0 * 0.8, stepX: pl.tickX, stepY: pl.tickY });
      pl.axes(g, { opacity: a0, progress: a0, xName: "`t`/" + tu, yName: "`s`/" + su, busyX, busyY });
      if (a0 > 0){ const o = sub(a0, 0.5, 1) * (s === 0 ? 1 : 0.75);
        T(g, sx(0) + 12, BOX[1] - 8, "离家的距离", { size: 17, fill: "key", opacity: o });
        T(g, BOX[2] + 20, sy(0) + 46, "时间", { size: 17, anchor: "end", fill: "key", opacity: o }); }

      // 第 5 步：停留段在横轴上的长度（先画，压在图象下面）
      if (a5 > 0) stays.forEach(q => { const o = ease(a5);
        seg(g, sp[q.i], [sp[q.i][0], sy(0)], { color: "aux", width: 2, dash: "6 6", opacity: o });
        seg(g, sp[q.i + 1], [sp[q.i + 1][0], sy(0)], { color: "aux", width: 2, dash: "6 6", opacity: o });
        seg(g, [sx(q.t0), sy(0)], [sx(q.t1), sy(0)], { color: "ok", width: 7, progress: o }); });
      // 第 4 步：总时间
      if (a3 > 0){ const e = sp[sp.length - 1], o = ease(sub(a3, 0, 0.6));
        if (pts[pts.length - 1][1] > 0) seg(g, e, [e[0], sy(0)], { color: "aux", width: 2, dash: "6 6", progress: o });
        dot(g, [e[0], sy(0)], { r: 5, color: "key", opacity: o });
        T(g, e[0], sy(0) + 23, num(Tt), { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.4, 0.9) }); }
      // 第 5 步：最远距离
      if (a4 > 0){ const m = sp[iMax], o = ease(sub(a4, 0, 0.6));
        seg(g, m, [sx(0), m[1]], { color: "aux", width: 2, dash: "6 6", progress: o });
        T(g, sx(0) - 9, m[1] + 6, num(smax), { size: 17, anchor: "end", fill: "key", weight: 600, opacity: sub(a4, 0.4, 0.9) });
        const fx = road(smax);
        seg(g, [fx, RY], [fx, RY - 34], { color: "key", width: 2.4, progress: o });
        poly(g, [[fx, RY - 34], [fx + 18, RY - 28], [fx, RY - 22]], { stroke: "key", fill: "key", width: 1.5, opacity: o });
        T(g, fx, RY + 32, `最远 ${num(smax)} ${su}`, { size: 18, anchor: fx > 760 ? "end" : "middle", fill: "key", weight: 600, opacity: sub(a4, 0.4, 0.9) }); }

      // 图象：第 2 步逐段画出，第 3 步最陡的段加粗变色，第 6 步停留段变绿
      const tNow = s === 1 ? playT(k, Tt) : s > 1 ? Tt : 0;
      if (a1 > 0) segs.forEach(q => {
        if (tNow <= q.t0) return;
        const t = clamp((tNow - q.t0) / q.dt, 0, 1), fast = q.fast && a2 > 0, stay = q.kind === 0 && a5 > 0;
        seg(g, sp[q.i], sp[q.i + 1], { color: stay ? "ok" : fast ? "key" : "main", width: fast || stay ? 4.6 : 3.6, progress: t });
        T(g, q.lab[0], q.lab[1] + 6, CIRC[q.i], { size: 17, anchor: "middle", fill: fast ? "key" : "aux", weight: fast ? 600 : 400, opacity: sub(t, 0.3, 0.8) });
      });
      if (a1 > 0) sp.forEach((p, i) => { if (pts[i][0] <= tNow + 1e-9) dot(g, p, { r: 4, color: "main" }); });

      // 第 2 步：同步移动的点
      if (a1 > 0 && a2 < 1){
        const sNow = sAt(pts, tNow), o = 1 - a2, gp = pl.P([tNow, sNow]), rp = [road(sNow), RY];
        seg(g, gp, [gp[0], sy(0)], { color: "key", width: 1.6, dash: "4 5", opacity: 0.6 * o });
        dot(g, gp, { r: 7, color: "key", opacity: o });
        dot(g, rp, { r: 10, color: "key", opacity: o });
        T(g, 936, 40, `\`t\` = ${num(tNow, 1)} ${tu}，\`s\` = ${num(sNow, 1)} ${su}`, { size: 19, anchor: "end", fill: "key", opacity: o, halo: false });
      }

      // 右侧：分段读图
      if (a1 > 0){
        const n = segs.length, rowH = 46, y0 = 218, top = 186, hgt = y0 - top + n * rowH + 8 + (a3 > 0 ? 112 : 0);
        const cg = card(g, 596, top, 340, Math.min(hgt, 396), { opacity: Math.min(1, a1 * 3) });
        segs.forEach(q => {
          const o = s === 1 ? sub(playT(k, Tt), q.t0, q.t0 + q.dt * 0.4) : 1; if (o <= 0) return;
          const yy = y0 + q.i * rowH, col = q.fast && a2 > 0 ? "key" : q.kind === 0 && a5 > 0 ? "ok" : "ink";
          T(cg, 614, yy, `${CIRC[q.i]} ${num(q.t0)} ~ ${num(q.t1)} ${tu}`, { size: 18, fill: col, opacity: o, halo: false, weight: col === "ink" ? 400 : 600 });
          T(cg, 920, yy, kindTxt(q, su), { size: 18, anchor: "end", fill: col, opacity: o, halo: false, weight: col === "ink" ? 400 : 600 });
          if (a2 > 0) T(cg, 636, yy + 23, q.kind === 0 ? "速度 0" : `速度 ${num(Math.abs(q.ds))} ÷ ${num(q.dt)} = ${num(q.v)} ${speedU}`,
            { size: 16, fill: q.fast ? "key" : "aux", opacity: sub(a2, 0.1 + 0.5 * q.i / n, 0.4 + 0.5 * q.i / n), halo: false });
        });
        const ys = y0 + n * rowH + 6;
        if (a3 > 0) T(cg, 614, ys, `总时间：${num(Tt)} ${tu}`, { size: 19, fill: "key", weight: 600, opacity: sub(a3, 0.4, 0.9), halo: false });
        if (a4 > 0) T(cg, 614, ys + 34, `最远距离：${num(smax)} ${su}`, { size: 19, fill: "key", weight: 600, opacity: sub(a4, 0.4, 0.9), halo: false });
        if (a5 > 0) T(cg, 614, ys + 68, stays.length ? `停留：共 ${num(stayT)} ${tu}` : "全程没有停留", { size: 19, fill: "ok", weight: 600, opacity: sub(a5, 0.4, 0.9), halo: false });
      }
      if (s === 5 && stays.length) stays.forEach(q => pulse(g, geo.mid(sp[q.i], sp[q.i + 1]), a5, "ok", 10));
    }
  };
})());
