/* 频数分布直方图：原始数据 → 最值与组数 → 分组计数（频数分布表）→ 直方图 → 读图 */
JY.register((() => {
  const { S, T, arrow, vis, sub, ease, easeOut, clamp, lerp, num, seg, poly, pulse } = JY;
  const exact = (x, d) => Math.abs(x * 10 ** d - Math.round(x * 10 ** d)) < 1e-7;
  const eqs = (x, d) => exact(x, d) ? "=" : "≈";
  const wu = s => [...String(s)].reduce((a, c) => a + (/[⺀-￿]/.test(c) ? 1 : 0.58), 0);
  // 数字串的大致宽度（em）：数字 0.5，小数点 0.25，负号 0.6
  const numW = s => [...String(s)].reduce((a, c) => a + (/\d/.test(c) ? 0.5 : c === "." ? 0.25 : 0.6), 0);
  const ten = v => Math.round(v * 10);                     // 全部换成“十分之一”的整数来算，避免小数误差

  // 版面
  const GX = 26, GY = 56, GW = 52, GH = 28, COLS = 8;       // 原始数据格子
  const TX = 26, TY = 266, TW = [196, 84], TB = 586;        // 频数分布表
  const AX = 520, AY = 520, BX0 = 548, BX1 = 900, PTOP = 172;   // 直方图

  function niceAxis(max){
    const raw = Math.max(1, max) / 5, e = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / e;
    let step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; if (step < 1) step = 1;
    return { step, top: Math.ceil(max / step - 1e-9) * step || step };
  }

  function build(P){
    const d = P.data, n = d.length, w = P.width;
    const min = Math.min(...d), max = Math.max(...d), start = P.start == null ? min : P.start;
    const S0 = ten(start), W = ten(w), k = Math.floor((ten(max) - S0) / W) + 1;
    const bnd = []; for (let j = 0; j <= k; j++) bnd.push((S0 + j * W) / 10);
    const grp = d.map(v => Math.floor((ten(v) - S0) / W)), freq = new Array(Math.max(k, 0)).fill(0);
    grp.forEach(j => { if (j >= 0 && j < k) freq[j]++; });
    const span = (ten(max) - S0) / 10, q = span / w, divisible = Math.abs(q - Math.round(q)) < 1e-9;
    const maxF = k > 0 ? Math.max(...freq) : 0, tops = freq.map((f, j) => f === maxF ? j : -1).filter(j => j >= 0);
    let fromJ = Math.ceil(k / 2);
    if (P.from != null){ const j = bnd.findIndex(b => Math.abs(b - P.from) < 1e-9); fromJ = j; }
    const cnt = freq.slice(Math.max(0, fromJ)).reduce((s, f) => s + f, 0);
    // 有没有正好落在分界点上的数（讲“含左不含右”用）
    const onB = d.find(v => bnd.slice(1, k).some(b => Math.abs(b - v) < 1e-9));
    return { d, n, w, min, max, start, k, bnd, grp, freq, span, q, divisible, maxF, tops, fromJ, from: bnd[fromJ], cnt, onB,
      ax: niceAxis(maxF), unit: P.unit || "", title: P.title || "" };
  }
  const rangeT = (b, j) => `${num(b.bnd[j])} ≤ \`x\` < ${num(b.bnd[j + 1])}`;
  const rangeH = (b, j) => `${num(b.bnd[j])} ≤ <i>x</i> &lt; ${num(b.bnd[j + 1])}`;
  const pct = (c, n) => { const p = c / n * 100; return `${eqs(p, 1)} ${num(p, 1)}%`; };

  return {
    id: "math-stat-histogram", subject: "数学", module: "统计与概率", title: "频数分布直方图",
    desc: "给出 20~40 个原始数据和组距，演示求最大值、最小值和组数，按“含左不含右”分组数出频数、列频数分布表，画出频数分布直方图并读图（哪组最多、某值及以上的占比）。",
    kps: ["频数与频数分布表", "组距与组数", "频数分布直方图", "从直方图中获取信息", "用样本估计总体"],
    params: [
      { key: "data", label: "数据", type: "json", desc: "数组，20~40 个数（最多一位小数，写出来不超过 5 个字符，如 152、−3.5、99.5），按原始顺序写，如 [158, 163, 149, 172, 155, ……]" },
      { key: "width", label: "组距", min: 0.5, max: 10, step: 0.5 },
      { key: "start", label: "第一组起点", type: "json", optional: true, desc: "数，第一组从哪里开始，不能大于最小值，且与最小值相差不到一个组距，如最小值 52、组距 10 时可填 50；不填就从最小值开始（教材的做法）" },
      { key: "from", label: "读图：不低于", type: "json", optional: true, desc: "数，读图时统计“不低于这个数”的数据有多少、占百分之几；必须是某个分组的分界点（不能是第一个和最后一个）。不填自动取中间的分界点" },
      { key: "title", label: "标题", type: "json", optional: true, desc: "字符串，这组数据是什么，不超过 20 个字，如 \"某班 40 名同学的身高\"" },
      { key: "unit", label: "单位", type: "json", optional: true, desc: "字符串，数据的单位，不超过 2 个字，如 \"cm\"、\"分\"、\"千克\"" } ],
    presets: [
      { name: "身高（教材的分法）", p: { data: [158, 163, 149, 172, 155, 160, 166, 152, 158, 161, 157, 164, 150, 168, 159, 154, 162, 156, 165, 158, 153, 160, 170, 157, 162, 151, 159, 163, 156, 161], width: 3, title: "某班 30 名同学的身高", unit: "cm" } },
      { name: "成绩，从整十分开始", p: { data: [72, 85, 91, 66, 78, 88, 95, 81, 74, 69, 83, 90, 77, 86, 58, 92, 80, 75, 84, 98, 63, 79, 87, 71, 82, 94, 76, 89, 85, 73, 80, 67, 88, 93, 79, 84], width: 10, start: 50, from: 80, title: "某班 36 名同学的数学成绩", unit: "分" } },
      { name: "极差正好是组距的整数倍", p: { data: [12, 15, 18, 20, 14, 16, 22, 24, 19, 13, 17, 21, 15, 18, 23, 16, 20, 14, 19, 17], width: 3, title: "20 名同学一个月的课外阅读时间", unit: "小时" } },
      { name: "组数较多（含小数）", p: { data: [4.2, 5.1, 3.8, 6.5, 4.9, 5.6, 4.4, 7.2, 5.3, 4.7, 6.1, 3.5, 5.8, 4.1, 6.8, 5.0, 4.6, 5.4, 3.9, 6.3, 5.2, 4.8, 7.6, 5.7, 4.3], width: 0.5, title: "25 户家庭某月的用水量", unit: "吨" } },
      { name: "填错的例子（组距太小）", bad: true, p: { data: [158, 163, 149, 172, 155, 160, 166, 152, 158, 161, 157, 164, 150, 168, 159, 154, 162, 156, 165, 158], width: 1 } } ],
    validate(P){
      const d = P.data;
      if (!Array.isArray(d)) return "“data”必须是数的数组，如 [158, 163, 149, ……]。";
      if (d.length < 20 || d.length > 40) return `“data”有 ${d.length} 个数，需要 20~40 个（太少不必画直方图，太多屏幕放不下）。`;
      for (const v of d){
        if (typeof v !== "number" || !isFinite(v)) return `“data”里的“${v}”不是数，每一项都必须是数。`;
        if (!exact(v, 1)) return `数据 ${v} 的小数位太多，请最多保留一位小数。`;
        if (num(v).length > 5) return `数据 ${num(v)} 写出来太长，格子里放不下。请让每个数不超过 5 个字符（可以换个单位）。`;
      }
      const min = Math.min(...d), max = Math.max(...d);
      if (max - min < 1e-9) return "数据全都一样，没法分组。";
      if (P.start != null){
        if (typeof P.start !== "number" || !isFinite(P.start) || !exact(P.start, 1)) return "“start”必须是数（最多一位小数）。";
        if (P.start > min + 1e-9) return `起点 ${num(P.start)} 比最小值 ${num(min)} 还大，最小值就分不进任何一组了。请让起点不大于 ${num(min)}。`;
        if (min - P.start >= P.width - 1e-9) return `起点 ${num(P.start)} 离最小值 ${num(min)} 超过了一个组距 ${num(P.width)}，第一组会是空的。请让起点大于 ${num(min - P.width)}。`;
      }
      const st = P.start == null ? min : P.start, k = Math.floor((ten(max) - ten(st)) / ten(P.width)) + 1;
      if (k > 12 || k < 3){
        const ok = []; for (let w = 0.5; w <= 10; w += 0.5){ const kk = Math.floor((ten(max) - ten(st)) / ten(w)) + 1; if (kk >= 3 && kk <= 12) ok.push(w); }
        const hint = ok.length ? `请把组距取在 ${num(ok[0])} ~ ${num(ok[ok.length - 1])} 之间` : "这组数据的跨度不适合画直方图";
        return `数据从 ${num(st)} 到 ${num(max)}，组距 ${num(P.width)} 要分成 ${k} 组，${k > 12 ? "太多了，画不下" : "太少了，看不出分布"}。${hint}（分 3~12 组）。`;
      }
      if (P.from != null){
        const bnd = []; for (let j = 1; j < k; j++) bnd.push((ten(st) + j * ten(P.width)) / 10);
        if (typeof P.from !== "number" || !bnd.some(b => Math.abs(b - P.from) < 1e-9)) return `“from”必须是分组的分界点，可选：${bnd.map(b => num(b)).join("、")}。`;
      }
      if (P.title != null && (typeof P.title !== "string" || [...P.title].length > 20)) return "“title”必须是不超过 20 个字的字符串。";
      if (P.unit != null && (typeof P.unit !== "string" || wu(P.unit) > 2.4)) return "“unit”必须是不超过 2 个字的字符串，如 \"cm\"、\"分\"。";
      return null;
    },
    stepNames: ["原始数据", "最值与组数", "分组计数", "画直方图", "读图"],
    caption(P, s){
      const b = build(P), u = b.unit;
      switch (s){
        case 0: return `${b.title || "这组数据"}，共 ${b.n} 个数。数据又多又乱，直接看不出规律，下面用频数分布直方图来整理。`;
        case 1: {
          const tail = b.divisible ? `，正好是整数，但每组含左不含右，最大值 ${num(b.max)} 要再放一组，所以分成 <b>${b.k} 组</b>。` : `，所以分成 <b>${b.k} 组</b>。`;
          return b.start === b.min ? `最大值 ${num(b.max)}，最小值 ${num(b.min)}，相差 ${num(b.span)}。组距是 ${num(b.w)}，${num(b.span)} ÷ ${num(b.w)} ${b.divisible ? "= " + num(b.q) : eqs(b.q, 1) + " " + num(b.q, 1)}${tail}`
            : `最大值 ${num(b.max)}，最小值 ${num(b.min)}，从 ${num(b.start)} 起每 ${num(b.w)} 一组：(${num(b.max)} − ${num(b.start)}) ÷ ${num(b.w)} ${b.divisible ? "= " + num(b.q) : eqs(b.q, 1) + " " + num(b.q, 1)}${tail}`;
        }
        case 2: { const j = b.onB == null ? -1 : Math.floor((ten(b.onB) - ten(b.start)) / ten(b.w));
          return `每组<b>含左端点、不含右端点</b>${j >= 0 ? `，如 ${num(b.onB)} 算在 ${rangeH(b, j)} 这一组` : ""}。逐个数出每组有几个数，就是<b>频数</b>，频数之和是 ${b.n}。`; }
        case 3: return `画直方图：横轴标出分界点，每组画一个<b>宽等于组距、高等于频数</b>的长方形，相邻的长方形挨在一起。`;
        default: return `${b.tops.length > 1 ? `并列最高的有 ${b.tops.length} 组，各有 ${b.maxF} 个，这几组的数据最多` : `最高的是 ${rangeH(b, b.tops[0])} 这一组，有 ${b.maxF} 个，这一组的数据最多`}。不低于 ${num(b.from)}${u ? " " + u : " "}的共 ${b.cnt} 个，占 ${b.cnt} ÷ ${b.n} ${pct(b.cnt, b.n)}。`;
      }
    },
    dur: [1300, 1700, 5200, 2000, 2000],
    draw(g, P, s, k){
      const b = build(P), n = b.n, K = b.k;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, b.title || "频数分布直方图", { size: 27, fill: "main", weight: 600, halo: false });

      /* ---------- 原始数据格子 ---------- */
      const tally = s === 2 ? sub(a2, 0.22, 0.97) * n : s > 2 ? n : -1;   // 已经数过几个
      const cur = s === 2 && tally < n ? Math.floor(tally) : -1;
      const isMax = v => v === b.max, isMin = v => v === b.min;
      b.d.forEach((v, i) => {
        const r = Math.floor(i / COLS), c = i % COLS, x = GX + c * GW, y = GY + r * GH, op = sub(a0, 0.6 * i / n, 0.6 * i / n + 0.4); if (op <= 0) return;
        const hl = a1 > 0 && (isMax(v) || isMin(v)) ? (isMax(v) ? "key" : "main") : null, done = s === 2 && i < tally && i !== cur;
        S(g, "rect", { x: x + 2, y: y + 2, width: GW - 4, height: GH - 4, rx: 4, fill: hl ? hl + "S" : "soft", stroke: i === cur ? "key" : hl || "none", "stroke-width": i === cur ? 2.6 : 1.8,
          opacity: op * (done ? 0.45 : 1) * (hl ? 1 : 1) });
        T(g, x + GW / 2, y + GH / 2 + 6, num(v), { size: 17, anchor: "middle", fill: hl || "ink", weight: hl ? 600 : 400, opacity: op * (done ? 0.45 : 1), halo: false });
      });

      /* ---------- 最值与组数 ---------- */
      if (a1 > 0){
        const gy = GY + Math.ceil(n / COLS) * GH;
        const l1 = b.start === b.min ? `最大值 − 最小值 = ${num(b.max)} − ${num(b.min)} = ${num(b.span)}` : `最大值 − 起点 = ${num(b.max)} − ${num(b.start)} = ${num(b.span)}`;
        const l2 = b.divisible ? `${num(b.span)} ÷ ${num(b.w)} = ${num(b.q)}，最大值另放一组 → ${K} 组` : `${num(b.span)} ÷ ${num(b.w)} ${eqs(b.q, 1)} ${num(b.q, 1)} → 分成 ${K} 组`;
        T(g, GX + 4, gy + 30, l1, { size: 19, opacity: sub(a1, 0.2, 0.5) });
        T(g, GX + 4, gy + 58, l2, { size: 19, fill: "key", weight: 600, opacity: sub(a1, 0.55, 0.9) });
      }

      /* ---------- 频数分布表 ---------- */
      if (a2 > 0){
        const gy = GY + Math.ceil(n / COLS) * GH, ty = Math.max(TY, gy + 78), rh = Math.min(30, (TB - ty) / (K + 2)), fs = rh >= 26 ? 17 : rh >= 22 ? 16 : 15;
        const xs = [TX, TX + TW[0], TX + TW[0] + TW[1]], ry = r => ty + r * rh, cy = r => ry(r) + rh / 2 + fs * 0.36;
        const rowsP = r => sub(a2, 0.02 + 0.18 * r / (K + 1), 0.06 + 0.18 * (r + 1) / (K + 1));
        S(g, "rect", { x: xs[0], y: ry(0), width: xs[2] - xs[0], height: rh, fill: "soft", opacity: rowsP(0) });
        const live = new Array(K).fill(0); b.grp.forEach((j, i) => { if (i < tally) live[j]++; });
        const curJ = cur >= 0 ? b.grp[cur] : -1;
        if (curJ >= 0) S(g, "rect", { x: xs[0], y: ry(curJ + 1), width: xs[2] - xs[0], height: rh, fill: "keyS" });
        for (let r = 0; r <= K + 2; r++){ const p = r <= K + 1 ? rowsP(Math.max(0, r - 1)) : sub(a2, 0.97, 1); if (r === K + 2 && s === 2 && a2 < 0.97) continue;
          S(g, "line", { x1: xs[0], y1: ry(r), x2: xs[2], y2: ry(r), stroke: "ink", "stroke-width": r === 0 || r === K + 1 || r === K + 2 ? 1.8 : 1.1, opacity: p }); }
        const vb = s === 2 && a2 < 0.97 ? ry(K + 1) : ry(K + 2);
        xs.forEach(x => S(g, "line", { x1: x, y1: ry(0), x2: x, y2: vb, stroke: "ink", "stroke-width": 1.1, opacity: rowsP(0) }));
        T(g, (xs[0] + xs[1]) / 2, cy(0), "分组", { size: fs, anchor: "middle", weight: 600, opacity: rowsP(0) });
        T(g, (xs[1] + xs[2]) / 2, cy(0), "频数", { size: fs, anchor: "middle", weight: 600, fill: "key", opacity: rowsP(0) });
        for (let j = 0; j < K; j++){
          const p = rowsP(j + 1);
          T(g, (xs[0] + xs[1]) / 2, cy(j + 1), rangeT(b, j), { size: fs, anchor: "middle", opacity: p, halo: false });
          const v = s === 2 ? live[j] : b.freq[j];
          if (s > 2 || tally >= 0 && (v > 0 || tally >= n)) T(g, (xs[1] + xs[2]) / 2, cy(j + 1), String(v), { size: fs, anchor: "middle", fill: j === curJ ? "key" : "ink", weight: j === curJ ? 600 : 400, halo: false });
        }
        const pt = s === 2 ? sub(a2, 0.97, 1) : 1;
        T(g, (xs[0] + xs[1]) / 2, cy(K + 1), "合计", { size: fs, anchor: "middle", weight: 600, opacity: pt, halo: false });
        T(g, (xs[1] + xs[2]) / 2, cy(K + 1), String(n), { size: fs, anchor: "middle", weight: 600, opacity: pt, halo: false });
      }

      /* ---------- 直方图 ---------- */
      const slot = (BX1 - BX0) / K, bx = j => BX0 + j * slot, top = b.ax.top, yv = f => AY - (AY - PTOP) * f / top;
      if (a3 > 0){
        const pa = ease(sub(a3, 0, 0.3));
        T(g, 484, 80, "频数分布直方图", { size: 21, weight: 600, fill: "main", opacity: pa, halo: false });
        // 纵轴与刻度
        for (let f = b.ax.step; f <= top + 1e-9; f += b.ax.step){
          S(g, "line", { x1: AX, y1: yv(f), x2: BX1 + 6, y2: yv(f), stroke: "grid", "stroke-width": 1.2, opacity: pa });
          S(g, "line", { x1: AX, y1: yv(f), x2: AX + 5, y2: yv(f), stroke: "ink", "stroke-width": 1.6, opacity: pa });
          T(g, AX - 8, yv(f) + 5.5, num(f), { size: 16, anchor: "end", fill: "aux", opacity: pa });
        }
        T(g, AX - 8, AY + 5.5, "0", { size: 16, anchor: "end", fill: "aux", opacity: pa });
        arrow(g, AX, AY, AX, lerp(AY, PTOP - 26, pa), "ink", 2.4);
        T(g, AX - 8, PTOP - 14, "频数", { size: 17, anchor: "end", opacity: pa });
        // 横轴：原点附近画折断号（横轴不是从 0 开始）
        S(g, "line", { x1: AX, y1: AY, x2: AX + 8, y2: AY, stroke: "ink", "stroke-width": 2.4, opacity: pa });
        poly(g, [[AX + 8, AY], [AX + 11, AY - 6], [AX + 16, AY + 6], [AX + 19, AY]], { close: false, width: 2, opacity: pa });
        if (pa > 0) arrow(g, AX + 19, AY, lerp(AX + 19, 944, pa), AY, "ink", 2.4);
        if (b.unit) T(g, 944, AY - 10, b.unit, { size: 17, anchor: "end", opacity: pa });
        // 分界点
        const bw = Math.max(...b.bnd.map(v => numW(num(v)))) * 15, every = bw > slot - 6 ? 2 : 1;
        b.bnd.forEach((v, j) => { const x = bx(j), op = sub(a3, 0.15 + 0.15 * j / K, 0.25 + 0.15 * j / K);
          S(g, "line", { x1: x, y1: AY, x2: x, y2: AY + 6, stroke: "ink", "stroke-width": 1.6, opacity: op });
          if (j % every === 0 || j === K && every === 1) T(g, x, AY + 24, num(v), { size: 15, anchor: "middle", opacity: op }); });
        // 长方形
        const hiT = sub(a4, 0, 0.4), rgT = sub(a4, 0.5, 0.9);
        b.freq.forEach((f, j) => {
          const t = ease(sub(a3, 0.35 + 0.55 * j / K, 0.45 + 0.55 * (j + 1) / K)); if (t <= 0) return;
          const y = AY - (AY - yv(f)) * t, inR = j >= b.fromJ && rgT > 0, isTop = b.tops.includes(j) && hiT > 0;
          if (f > 0) S(g, "rect", { x: bx(j), y, width: slot, height: AY - y, fill: inR ? "okS" : isTop ? "keyS" : "mainS", stroke: isTop ? "key" : inR ? "ok" : "main", "stroke-width": isTop ? 3 : 2 });
          if (f > 0) T(g, bx(j) + slot / 2, y - 8, String(f), { size: 16, anchor: "middle", fill: isTop ? "key" : "main", weight: 600, opacity: sub(t, 0.6, 1) });
        });
      }

      /* ---------- 读图 ---------- */
      if (a4 > 0){
        const hiT = sub(a4, 0, 0.4), rgT = sub(a4, 0.5, 0.9);
        if (s === 4) b.tops.forEach(j => pulse(g, [bx(j) + slot / 2, yv(b.maxF)], hiT, "key", 6));
        const tl = b.tops.length > 1 ? `频数最大的有 ${b.tops.length} 组，各 ${b.maxF} 个` : `最多的一组：${rangeT(b, b.tops[0])}，有 ${b.maxF} 个`;
        T(g, 710, 116, tl, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(hiT, 0.3, 1) });
        T(g, 710, 144, `\`x\` ≥ ${num(b.from)} 的有 ${b.cnt} 个，占 ${b.cnt} ÷ ${n} ${pct(b.cnt, n)}`, { size: 19, anchor: "middle", fill: "ok", weight: 600, opacity: sub(rgT, 0.4, 1) });
        // 横轴下的范围括号
        const xa = bx(b.fromJ), xb = BX1, yb = AY + 36, p = ease(rgT);
        if (p > 0) poly(g, [[xa, yb - 6], [xa, yb], [lerp(xa, xb, p), yb], ...(p >= 1 ? [[xb, yb - 6]] : [])], { close: false, stroke: "ok", width: 2.4 });
      }
    }
  };
})());
