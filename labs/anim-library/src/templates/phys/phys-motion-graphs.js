/* s–t 图象与 v–t 图象：上方两辆小车按速度运动，下方图象同步画出；交点即相遇，读图求速度 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, pulse, niceStep } = JY;
  const TT = 10, TR = 4;                                   // 总时长、读图的时刻（s）
  const XT0 = 96, XT1 = 860, RA = 104, RB = 156, RU = 184; // 跑道：起点、终点、甲乙两条轨道、刻度尺
  const BST = [84, 238, 440, 478], BVT = [560, 238, 900, 478];
  function build(P){
    const vA = P.vA, vB = P.vB, s0 = P.sB0, tS = vB > 0 && P.tStop < TT ? P.tStop : TT;
    const sA = t => vA * t, sB = t => s0 + vB * Math.min(t, tS), vAt = t => vA, vBt = t => t <= tS + 1e-9 ? vB : 0;
    const sEnd = Math.max(sA(TT), sB(TT), 10);
    const pxm = (XT1 - XT0) / sEnd, stepM = niceStep(pxm, 56), sTrack = Math.ceil(sEnd / stepM - 1e-9) * stepM;
    // 相遇：sA − sB 在 (0, TT] 上的第一个零点
    const knots = [0, tS, TT].filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
    let meet = null, together = false;
    const df = t => sA(t) - sB(t);
    for (let i = 0; i + 1 < knots.length && meet == null; i++){ const a = knots[i], b = knots[i + 1], da = df(a), db = df(b);
      if (Math.abs(da) < 1e-9 && Math.abs(db) < 1e-9){ together = true; continue; }
      if (Math.abs(da) < 1e-9 && a > 1e-9){ meet = a; break; }
      if (da * db < 0) meet = a + (b - a) * da / (da - db);
      else if (Math.abs(db) < 1e-9) meet = b; }
    const tB = vB > 0 ? Math.min(TR, tS) : TR;               // 乙读图用的时刻
    return { vA, vB, s0, tS, sA, sB, vAt, vBt, sEnd, sTrack, stepM, meet, together, tB, stops: vB > 0 && tS < TT };
  }
  const tNow = (d, s, k) => s === 0 || s === 1 || s === 2 ? TT * sub(k, 0.05, 0.95) : s === 3 ? (d.meet != null ? d.meet * ease(sub(k, 0, 0.7)) : TT) : lerp(d.meet != null ? d.meet : TT, TR, ease(sub(k, 0, 0.4)));

  function cart(g, x, rail, name, col){
    S(g, "rect", { x: x - 26, y: rail - 34, width: 52, height: 24, rx: 6, fill: "soft", stroke: col, "stroke-width": 2.4 });
    [-14, 14].forEach(dx => S(g, "circle", { cx: x + dx, cy: rail - 5, r: 5, fill: "bg", stroke: "ink", "stroke-width": 2 }));
    T(g, x, rail - 16, name, { size: 17, anchor: "middle", fill: col, weight: 600, halo: false });
  }
  // 两个文字标签上下错开，免得重叠
  function apart(ya, yb, gap = 22){ if (Math.abs(ya - yb) >= gap) return [ya, yb]; const m = (ya + yb) / 2, sg = ya <= yb ? -1 : 1; return [m + sg * gap / 2, m - sg * gap / 2]; }

  return {
    id: "phys-motion-graphs", subject: "物理", module: "机械运动", title: "s–t 图象与 v–t 图象",
    desc: "甲、乙两辆小车做匀速直线运动（乙可以静止、在甲前方出发或中途停下），上方小车按速度运动，下方同步画出 s–t 图象和 v–t 图象，比较快慢、找相遇点并读图求速度。讲运动图象、做“由图象比较速度、求相遇时间”的题时用。",
    kps: ["匀速直线运动", "s–t 图象", "v–t 图象", "由图象比较物体运动的快慢", "利用图象求速度、相遇时间"],
    params: [
      { key: "vA", label: "甲的速度", min: 1, max: 10, step: 1, unit: "m/s" },
      { key: "vB", label: "乙的速度（0 表示静止）", min: 0, max: 10, step: 1, unit: "m/s" },
      { key: "sB0", label: "乙出发时在甲前方", min: 0, max: 40, step: 5, unit: "m" },
      { key: "tStop", label: "乙停下的时刻（10 表示不停）", min: 2, max: 10, step: 1, unit: "s" } ],
    presets: [
      { name: "甲追上前方的乙", p: { vA: 5, vB: 3, sB0: 10, tStop: 10 } },
      { name: "同地出发，甲比乙快", p: { vA: 6, vB: 3, sB0: 0, tStop: 10 } },
      { name: "乙静止在前方", p: { vA: 4, vB: 0, sB0: 20, tStop: 10 } },
      { name: "乙中途停下被追上", p: { vA: 3, vB: 6, sB0: 0, tStop: 4 } },
      { name: "甲追不上乙", p: { vA: 4, vB: 4, sB0: 15, tStop: 10 } },
      { name: "填错的例子（两车完全重合）", p: { vA: 5, vB: 5, sB0: 0, tStop: 10 }, bad: true } ],
    validate(P){
      if (P.vA === P.vB && P.sB0 === 0 && P.tStop >= TT) return `甲、乙速度都是 ${num(P.vA)} m/s，又从同一地点同时出发，两车和两条图线完全重合，没法比较。请改变乙的速度，或让乙在甲前方出发、或中途停下。`;
      return null;
    },
    stepNames: ["匀速直线运动", "s–t 图象", "v–t 图象", "比较与相遇", "读图求速度"],
    dur: [3000, 3000, 3000, 2200, 1800],
    caption(P, s){
      const d = build(P), va = num(d.vA), vb = num(d.vB);
      const bInfo = d.vB === 0 ? `乙静止在甲前方 ${num(d.s0)} m 处` : `乙 ${vb} m/s${d.s0 ? `，在甲前方 ${num(d.s0)} m 处出发` : ""}${d.stops ? `，第 ${num(d.tS)} s 停下` : ""}`;
      switch (s){
        case 0: return `甲 ${va} m/s，${bInfo}。每隔 2 s 记一次位置：运动时<b>相等时间内通过的路程相等</b>，是匀速直线运动。`;
        case 1: return `以时间 <i>t</i> 为横轴、路程 <i>s</i> 为纵轴：匀速直线运动的 <i>s</i>–<i>t</i> 图象是<b>倾斜的直线</b>，越陡越快${d.vB === 0 ? "；静止的乙是水平线" : d.vA === d.vB ? "，两线平行说明一样快" : `，${d.vA > d.vB ? "甲" : "乙"}的线更陡`}${d.stops ? "；乙停下后图线变水平" : ""}。`;
        case 2: return `<i>v</i>–<i>t</i> 图象：速度不随时间变化，是一条<b>平行于时间轴的直线</b>${d.vB === 0 ? "；乙静止，图线在 <i>t</i> 轴上" : d.stops ? "；乙停下后速度为 0，图线落到 <i>t</i> 轴上" : ""}。`;
        case 3: return d.meet != null ? `两条 <i>s</i>–<i>t</i> 图线的<b>交点就是相遇点</b>：<i>t</i> = ${num(d.meet, 2)} s 时两车都在 <i>s</i> = ${num(d.sA(d.meet), 2)} m 处，甲追上乙。`
          : d.together ? `两车同时同地出发，前 ${num(d.tS)} s 一起运动（图线重合），乙停下后甲跑到前面。`
          : d.s0 === 0 ? `两车同时同地出发（图线都从原点开始），之后${d.vA > d.vB ? "甲" : "乙"}一直在前面，图线不再相交。`
          : `${TT} s 内两条 <i>s</i>–<i>t</i> 图线<b>不相交</b>，甲没有追上乙。`;
        default: return `读图：<i>t</i> = ${TR} s 时甲通过 ${num(d.sA(TR))} m，<i>v</i><sub>甲</sub> = <i>s</i>/<i>t</i> = <b>${va} m/s</b>；${d.vB === 0 ? "乙的图线水平，<i>v</i><sub>乙</sub> = 0" : `乙 ${num(d.tB)} s 内通过 ${num(d.vB * d.tB)} m，<i>v</i><sub>乙</sub> = <b>${vb} m/s</b>`}。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), t = tNow(d, s, k);
      T(g, 24, 38, "`s`–`t` 图象与 `v`–`t` 图象", { size: 27, fill: "main", weight: 600, halo: false });
      T(g, 936, 40, "`t` = " + num(t, 1).replace(/^(\d+)$/, "$1.0") + " s", { size: 22, anchor: "end", fill: "key", weight: 600, halo: false });
      const X = sv => XT0 + sv / d.sTrack * (XT1 - XT0);
      // ---- 跑道 ----
      [RA, RB].forEach(r => S(g, "line", { x1: XT0 - 40, y1: r, x2: XT1 + 30, y2: r, stroke: "aux", "stroke-width": 2 }));
      S(g, "line", { x1: XT0, y1: RU, x2: XT1, y2: RU, stroke: "ink", "stroke-width": 2 });
      for (let m = 0; m <= d.sTrack + 1e-9; m += d.stepM){ const x = X(m);
        S(g, "line", { x1: x, y1: RU - 6, x2: x, y2: RU, stroke: "ink", "stroke-width": 1.6 });
        T(g, x, RU + 20, num(m), { size: 16, anchor: "middle", fill: "aux", halo: false }); }
      T(g, XT1 + 26, RU + 20, "`s`/m", { size: 17, anchor: "start", fill: "aux", halo: false });
      // 频闪：每隔 2 s 的位置
      const strobeT = s === 0 ? t : TT;
      for (let ti = 0; ti <= strobeT + 1e-9; ti += 2){ dotS(X(d.sA(ti)), RA, "main"); dotS(X(d.sB(ti)), RB, "alt"); }
      function dotS(x, y, c){ S(g, "circle", { cx: x, cy: y, r: 4.5, fill: c }); }
      if (s === 0){ const op = sub(k, 0.6, 0.9); if (op > 0) T(g, XT0 - 40, RU + 52, "圆点：每隔 2 s 记下的位置", { size: 18, fill: "aux", opacity: op }); }
      // 相遇的位置
      if (s >= 3 && d.meet != null){ const xm = X(d.sA(d.meet)), op = s === 3 ? sub(k, 0.6, 1) : 1;
        S(g, "line", { x1: xm, y1: RA - 48, x2: xm, y2: RB + 4, stroke: "ok", "stroke-width": 2, "stroke-dasharray": "6 5", opacity: op });
        T(g, xm + 8, RA - 38, "相遇", { size: 18, fill: "ok", weight: 600, opacity: op }); }
      cart(g, X(d.sA(t)), RA, "甲", "main"); cart(g, X(d.sB(t)), RB, "乙", "alt");

      // ---- s–t 图象 ----
      const a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const ps = JY.plane({ xmin: 0, xmax: TT * 1.14, ymin: 0, ymax: d.sTrack * 1.08, box: BST, equal: false, tickX: 2 });
      const pv = JY.plane({ xmin: 0, xmax: TT * 1.14, ymin: 0, ymax: Math.max(d.vA, d.vB, 1) * 1.3, box: BVT, equal: false, tickX: 2, tickY: Math.max(d.vA, d.vB) > 6 ? 2 : 1 });
      const tLine = s === 1 ? t : s >= 2 ? TT : 0, tLineV = s === 2 ? t : s >= 3 ? TT : 0;
      const busyX = [], busyY = [], busyXv = [], busyYv = [];
      if (s === 3 && d.meet != null){ busyX.push([ps.sx(d.meet) - 14, ps.sx(d.meet) + 14]); busyY.push(ps.sy(d.sA(d.meet))); }
      if (s >= 4){ busyX.push([ps.sx(TR) - 12, ps.sx(TR) + 12], [ps.sx(d.tB) - 12, ps.sx(d.tB) + 12]); busyY.push(ps.sy(d.sA(TR)), ps.sy(d.sB(d.tB))); busyYv.push(pv.sy(d.vA), pv.sy(d.vB)); }
      ps.axes(g, { opacity: sub(a1, 0, 0.3), progress: sub(a1, 0, 0.3), xName: "`t`/s", yName: "`s`/m", busyX, busyY });
      if (tLine > 0){
        JY.poly(g, [[0, 0], [tLine, d.sA(tLine)]].map(ps.P), { close: false, stroke: "main", width: 3.6 });
        const pb = [[0, d.s0]]; if (d.tS < tLine) pb.push([d.tS, d.sB(d.tS)]); pb.push([tLine, d.sB(tLine)]);
        JY.poly(g, pb.map(ps.P), { close: false, stroke: "alt", width: 3.6 });
        if (s === 1 && k < 1){ JY.dot(g, ps.P([t, d.sA(t)]), { r: 5, color: "main" }); JY.dot(g, ps.P([t, d.sB(t)]), { r: 5, color: "alt" }); }
        if (tLine >= TT - 1e-9){ const [ya, yb] = apart(ps.sy(d.sA(TT)), ps.sy(d.sB(TT)));
          T(g, ps.sx(TT) + 10, ya + 7, "甲", { size: 19, fill: "main", weight: 600 }); T(g, ps.sx(TT) + 10, yb + 7, "乙", { size: 19, fill: "alt", weight: 600 }); }
      }
      // ---- v–t 图象 ----
      pv.axes(g, { opacity: sub(a2, 0, 0.3), progress: sub(a2, 0, 0.3), xName: "`t`/s", yName: "`v`/(m·s^{−1})", busyX: busyXv, busyY: busyYv });
      if (tLineV > 0){
        JY.poly(g, [[0, d.vA], [tLineV, d.vA]].map(pv.P), { close: false, stroke: "main", width: 3.6 });
        if (d.vB > 0) JY.poly(g, [[0, d.vB], [Math.min(tLineV, d.tS), d.vB]].map(pv.P), { close: false, stroke: "alt", width: 3.6 });
        if (d.vB === 0 || tLineV > d.tS){ const t0 = d.vB === 0 ? 0 : d.tS;
          if (d.vB > 0) S(g, "line", { x1: pv.sx(d.tS), y1: pv.sy(d.vB), x2: pv.sx(d.tS), y2: pv.sy(0), stroke: "alt", "stroke-width": 2, "stroke-dasharray": "5 5" });
          JY.poly(g, [[t0, 0], [tLineV, 0]].map(pv.P), { close: false, stroke: "alt", width: 4.4 }); }
        if (tLineV >= TT - 1e-9){ const [ya, yb] = apart(pv.sy(d.vA), pv.sy(d.vBt(TT)) - (d.vBt(TT) === 0 ? 10 : 0));
          T(g, pv.sx(TT) + 10, ya + 7, "甲", { size: 19, fill: "main", weight: 600 }); T(g, pv.sx(TT) + 10, yb + 7, "乙", { size: 19, fill: "alt", weight: 600 }); }
      }
      // ---- 相遇点 ----
      if (a3 > 0 && d.meet != null){ const pm = ps.P([d.meet, d.sA(d.meet)]), op = s === 3 ? sub(k, 0.6, 1) : 1, ol = op * (1 - sub(a4, 0, 0.3));
        if (s === 3) pulse(g, pm, sub(k, 0.6, 1), "ok", 10);
        if (ol > 0){ ps.drop(g, d.meet, d.sA(d.meet), { opacity: ol, color: "ok" });
          T(g, ps.sx(d.meet), ps.sy(0) + 22, num(d.meet, 2), { size: 16, anchor: "middle", fill: "ok", weight: 600, opacity: ol });
          T(g, ps.sx(0) - 8, ps.sy(d.sA(d.meet)) + 5, num(d.sA(d.meet), 2), { size: 16, anchor: "end", fill: "ok", weight: 600, opacity: ol }); }
        JY.dot(g, pm, { r: 6, color: "ok", opacity: op });
        if (s === 3) T(g, 480, 556, "交点：`t` = " + num(d.meet, 2) + " s 时相遇，`s` = " + num(d.sA(d.meet), 2) + " m", { size: 24, anchor: "middle", fill: "ok", weight: 600, opacity: op });
      } else if (s === 3) T(g, 480, 556, d.together ? "前 " + num(d.tS) + " s 图线重合：两车一起运动" : d.s0 === 0 ? "同时同地出发，之后图线不再相交" : TT + " s 内图线不相交：没有相遇", { size: 24, anchor: "middle", fill: "key", weight: 600, opacity: sub(k, 0.6, 1) });
      // ---- 读图 ----
      if (a4 > 0){
        const op = sub(a4, 0.3, 0.8);
        ps.drop(g, TR, d.sA(TR), { opacity: op, color: "main" });
        JY.dot(g, ps.P([TR, d.sA(TR)]), { r: 5.5, color: "main", opacity: op });
        T(g, ps.sx(TR), ps.sy(0) + 22, String(TR), { size: 16, anchor: "middle", fill: "main", weight: 600, opacity: op });
        const yA = ps.sy(d.sA(TR)), yB = ps.sy(d.sB(d.tB));
        T(g, ps.sx(0) - 8, yA + 5, num(d.sA(TR)), { size: 16, anchor: "end", fill: "main", weight: 600, opacity: op });
        if (d.vB > 0){
          ps.drop(g, d.tB, d.sB(d.tB), { opacity: op, color: "alt" });
          JY.dot(g, ps.P([d.tB, d.sB(d.tB)]), { r: 5.5, color: "alt", opacity: op });
          if (Math.abs(ps.sx(d.tB) - ps.sx(TR)) > 20) T(g, ps.sx(d.tB), ps.sy(0) + 22, num(d.tB), { size: 16, anchor: "middle", fill: "alt", weight: 600, opacity: op });
          if (Math.abs(yB - yA) > 17) T(g, ps.sx(0) - 8, yB + 5, num(d.sB(d.tB)), { size: 16, anchor: "end", fill: "alt", weight: 600, opacity: op });
        }
        // v–t 图上直接读速度
        [[d.vA, "main"], [d.vB, "alt"]].forEach(([v, c], i) => { if (v <= 0) return;
          if (i === 1 && Math.abs(pv.sy(d.vA) - pv.sy(v)) < 17) return;
          T(g, pv.sx(0) - 8, pv.sy(v) + 5, num(v), { size: 16, anchor: "end", fill: c, weight: 600, opacity: op }); });
        const ft = sub(a4, 0.5, 1);
        T(g, 480, 540, "`v`_{甲} = `s`/`t` = " + num(d.sA(TR)) + " m / " + TR + " s = " + num(d.vA) + " m/s", { size: 22, anchor: "middle", fill: "main", weight: 600, opacity: ft });
        T(g, 480, 574, d.vB === 0 ? "乙的 `s`–`t` 图线是水平线：`v`_{乙} = 0，乙静止" :
          "`v`_{乙} = " + (d.s0 ? "(" + num(d.sB(d.tB)) + " m − " + num(d.s0) + " m)" : num(d.sB(d.tB)) + " m") + " / " + num(d.tB) + " s = " + num(d.vB) + " m/s", { size: 22, anchor: "middle", fill: "alt", weight: 600, opacity: ft });
      }
    }
  };
})());
