/* 平均数、中位数、众数与方差：点图上看数据的集中趋势和波动 */
JY.register((() => {
  const { S, T, arrow, vis, sub, ease, easeOut, clamp, lerp, num, seg, dot, poly, pulse, card } = JY;
  const AY = 372, XL = 70, XR = 890, TOPY = 172;          // 数轴的位置、点图能摞到的最高处
  const exact = (x, d) => Math.abs(x * 10 ** d - Math.round(x * 10 ** d)) < 1e-7;
  const eqs = (x, d) => exact(x, d) ? "=" : "≈";
  const XBAR = "`x̄`";

  function axisOf(lo, hi, intOnly){
    if (hi - lo < 1e-9){ const st = Math.max(1, Math.pow(10, Math.floor(Math.log10(Math.abs(lo) || 1)) - 1)); return { a0: lo - 3 * st, a1: lo + 3 * st, step: st }; }
    const raw = (hi - lo) / 8, e = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / e;
    let step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e;
    if (intOnly && step < 1) step = 1;
    let a0 = Math.floor(lo / step + 1e-9) * step, a1 = Math.ceil(hi / step - 1e-9) * step;
    if (lo - a0 < 0.3 * step && !(lo >= 0 && a0 - step < -1e-9)) a0 -= step;      // 全是非负数时数轴不伸到负数去
    if (a1 - hi < 0.3 * step) a1 += step;
    return { a0, a1, step };
  }

  function build(P){
    const d = P.data, n = d.length;
    const order = d.map((v, i) => i).sort((i, j) => d[i] - d[j] || i - j), rank = []; order.forEach((i, r) => rank[i] = r);
    const sorted = order.map(i => d[i]);
    const sum = d.reduce((s, v) => s + v, 0), mean = sum / n;
    const med = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
    const midIdx = n % 2 ? [(n - 1) / 2] : [n / 2 - 1, n / 2];
    const cnt = new Map(); d.forEach(v => cnt.set(v, (cnt.get(v) || 0) + 1));
    const maxc = Math.max(...cnt.values()), distinct = [...cnt.keys()].sort((a, b) => a - b);
    const noMode = distinct.length > 1 && distinct.every(v => cnt.get(v) === maxc);
    const modes = noMode ? [] : distinct.filter(v => cnt.get(v) === maxc);
    const ss = d.reduce((s, v) => s + (v - mean) ** 2, 0), vari = ss / n;
    const ax = axisOf(sorted[0], sorted[n - 1], d.every(v => Number.isInteger(v))), u = (XR - XL) / (ax.a1 - ax.a0), X = v => XL + (v - ax.a0) * u;
    let minGap = Infinity, gapPair = null;
    for (let i = 1; i < distinct.length; i++){ const gp = distinct[i] - distinct[i - 1]; if (gp < minGap){ minGap = gp; gapPair = [distinct[i - 1], distinct[i]]; } }
    const gapPx = minGap * u;
    const r = Math.max(4.5, Math.min(11, isFinite(gapPx) ? gapPx / 2 + 0.5 : 9, ((AY - TOPY) / maxc - 2) / 2));
    const lvl = new Map(), level = d.map(v => { const l = lvl.get(v) || 0; lvl.set(v, l + 1); return l; });
    const pos = d.map((v, i) => [X(v), AY - r - 2 - level[i] * (2 * r + 2)]);
    // 方差那一步：每个点单独占一行（从小到大自下而上），好看清它到平均数的距离
    const rowH = Math.min(26, (AY - 14 - TOPY) / Math.max(1, n - 1)), rr = Math.min(r, rowH / 2 - 1.5, 9);
    const rowPos = d.map((v, i) => [X(v), AY - 14 - rank[i] * rowH]);
    const vd = vari > 1e-12 && vari < 0.1 ? 4 : 2;                       // 方差很小时多保留几位
    return { vd, d, n, order, rank, sorted, sum, mean, med, midIdx, cnt, maxc, modes, noMode, ss, vari, ax, X, r, rr, pos, rowPos, gapPx, gapPair, distinct };
  }

  // 数据格子
  function cells(n){ const w = Math.min(72, 880 / n), x0 = 480 - w * n / 2; return { w, x: i => x0 + w * (i + 0.5), x0 }; }
  const CY = 64, CH = 40;
  const fmtList = a => a.map(v => num(v, 2)).join("、");

  return {
    id: "math-stat-center", subject: "数学", module: "统计与概率", title: "平均数、中位数、众数与方差",
    desc: "给出 5~12 个数，画成数轴上的点图（相同的数摞起来），依次求平均数（平衡点）、中位数（排序后正中间）、众数（最高的一摞）和方差（各点到平均数的远近）。讲数据的集中趋势与波动程度时用。",
    kps: ["平均数", "中位数", "众数", "方差", "用样本数据的集中趋势和波动程度分析问题"],
    params: [
      { key: "data", label: "数据", type: "json", desc: "数组，5~12 个数（绝对值小于 1000，最多一位小数），按原始顺序写，如 [7, 9, 8, 6, 8, 10, 8, 7]" },
      { key: "title", label: "标题", type: "json", optional: true, desc: "字符串，这组数据是什么，不超过 20 个字，如 \"某组 8 名同学的投篮命中次数\"；不填就写模板名" } ],
    presets: [
      { name: "有一个众数（标准）", p: { data: [7, 9, 8, 6, 8, 10, 8, 7], title: "某组 8 名同学的投篮命中次数" } },
      { name: "奇数个数据", p: { data: [85, 92, 78, 92, 88, 95, 70], title: "7 名同学的数学成绩" } },
      { name: "众数不止一个", p: { data: [3, 5, 2, 5, 4, 3, 6, 1, 4.5, 3, 5, 2], title: "12 天里每天的降雨时长" } },
      { name: "没有众数", p: { data: [-3, 2, 0, -1, 4, 1], title: "某地 6 天的最低气温" } },
      { name: "数据很集中（方差小）", p: { data: [10, 10, 9, 11, 10, 10, 9, 11, 10], title: "甲射击 9 次的环数" } },
      { name: "填错的例子（只有 3 个数）", bad: true, p: { data: [1, 2, 3] } } ],
    validate(P){
      const d = P.data;
      if (!Array.isArray(d)) return "“data”必须是数的数组，如 [7, 9, 8, 6, 8]。";
      if (d.length < 5 || d.length > 12) return `“data”有 ${d.length} 个数，需要 5~12 个。`;
      for (const v of d){
        if (typeof v !== "number" || !isFinite(v)) return `“data”里的“${v}”不是数，每一项都必须是数。`;
        if (Math.abs(v) >= 1000) return `数据 ${num(v)} 太大，请让每个数的绝对值小于 1000（可以换个单位）。`;
        if (!exact(v, 1)) return `数据 ${v} 的小数位太多，请最多保留一位小数。`;
      }
      if (P.title != null && (typeof P.title !== "string" || [...P.title].length > 20)) return "“title”必须是不超过 20 个字的字符串。";
      const b = build(P);
      if (b.gapPx < 5) return `数据中 ${num(b.gapPair[0])} 和 ${num(b.gapPair[1])} 相差太小，而整组数据从 ${num(b.sorted[0])} 到 ${num(b.sorted[b.n - 1])}，在数轴上分不开。请换一组跨度小一些的数据。`;
      return null;
    },
    stepNames: ["原始数据", "画点图", "排序", "平均数", "中位数", "众数", "方差"],
    caption(P, s){
      const b = build(P), n = b.n, xb = "<i>x̄</i>";
      switch (s){
        case 0: return `${P.title ? P.title + "，" : "这组数据"}共 ${n} 个数。下面分别求它的平均数、中位数、众数和方差。`;
        case 1: return `在数轴上给每个数画一个点，<b>相同的数摞起来</b>，这就是点图。哪一摞越高，那个数出现的次数越多。`;
        case 2: return `把数据<b>从小到大排序</b>：最小是 ${num(b.sorted[0])}，最大是 ${num(b.sorted[n - 1])}。求中位数前一定要先排序。`;
        case 3: return `<b>平均数</b> ${xb} = 总和 ÷ 个数 = ${num(b.sum, 2)} ÷ ${n} ${eqs(b.mean, 2)} <b>${num(b.mean, 2)}</b>。把数轴看成跷跷板，平均数就是让它平衡的支点。`;
        case 4: return n % 2 ? `${n} 个数排好序后，<b>正中间</b>的是第 ${(n + 1) / 2} 个数，所以<b>中位数是 ${num(b.med, 2)}</b>。`
          : `${n} 是偶数，正中间有两个数（第 ${n / 2}、${n / 2 + 1} 个），中位数取它们的平均数：(${num(b.sorted[n / 2 - 1])} + ${num(b.sorted[n / 2])}) ÷ 2 = <b>${num(b.med, 2)}</b>。`;
        case 5: return b.noMode ? `每个数出现的次数都一样（都是 ${b.maxc} 次），没有哪个数出现得最多，这组数据<b>没有众数</b>。`
          : b.modes.length > 1 ? `出现次数最多的数叫<b>众数</b>。${fmtList(b.modes)} 都出现了 ${b.maxc} 次，并列最多，所以<b>众数有 ${b.modes.length} 个</b>。`
          : `出现次数最多的数叫<b>众数</b>。${num(b.modes[0])} 出现了 ${b.maxc} 次，是最高的一摞，所以<b>众数是 ${num(b.modes[0])}</b>。`;
        default: return `<b>方差</b> <i>s</i><sup>2</sup> = ${JY.fracH(1, "<i>n</i>")}[(<i>x</i><sub>1</sub> − ${xb})<sup>2</sup> + … + (<i>x<sub>n</sub></i> − ${xb})<sup>2</sup>] ${eqs(b.vari, b.vd)} <b>${num(b.vari, b.vd)}</b>。各点离平均数越远（越分散），方差越大。`;
      }
    },
    dur: [1300, 2000, 1700, 1500, 1500, 1400, 1700],
    draw(g, P, s, k){
      const b = build(P), n = b.n, C = cells(n), X = b.X, r = b.r;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
      T(g, 24, 38, P.title || "平均数、中位数、众数与方差", { size: 27, fill: "main", weight: 600, halo: false });
      const mx = X(b.mean), mdx = X(b.med);
      const isMode = v => b.modes.some(m => Math.abs(m - v) < 1e-9);

      /* ---------- 数据格子：先按原始顺序，排序那一步移到从小到大的位置 ---------- */
      const tS = ease(a2);
      b.d.forEach((v, i) => {
        const t = ease(clamp(tS * 1.3 - 0.3 * (i / n), 0, 1)), x = lerp(C.x(i), C.x(b.rank[i]), t);
        const appear = sub(a0, 0.6 * i / n, 0.6 * i / n + 0.4); if (appear <= 0) return;
        const moving = t > 0 && t < 1 && b.rank[i] !== i, y = CY + (b.rank[i] > i ? -1 : 1) * 14 * Math.sin(Math.PI * t) * (b.rank[i] !== i ? 1 : 0);
        const hl = a5 > 0 && isMode(v);
        S(g, "rect", { x: x - C.w / 2 + 3, y, width: C.w - 6, height: CH, rx: 6, fill: hl ? "keyS" : "soft", stroke: moving ? "main" : hl ? "key" : "aux", "stroke-width": moving || hl ? 2 : 1.2, opacity: appear });
        T(g, x, y + CH / 2 + 7, num(v), { size: 19, anchor: "middle", fill: hl ? "key" : "ink", weight: hl ? 600 : 400, opacity: appear });
      });
      // 排序后：中间的格子（中位数）
      if (a4 > 0){
        const ids = b.midIdx, xa = C.x(ids[0]) - C.w / 2 + 3, xb = C.x(ids[ids.length - 1]) + C.w / 2 - 3, p = ease(sub(a4, 0, 0.4));
        S(g, "rect", { x: xa, y: CY, width: xb - xa, height: CH, rx: 6, fill: "none", stroke: "ok", "stroke-width": 3, opacity: p });
        const yb = CY + CH + 6;
        poly(g, [[xa, yb], [xa, yb + 7], [xb, yb + 7], [xb, yb]], { close: false, stroke: "ok", width: 2, opacity: p });
        T(g, (xa + xb) / 2, yb + 30, ids.length === 1 ? `第 ${ids[0] + 1} 个` : `第 ${ids[0] + 1}、${ids[1] + 1} 个`, { size: 17, anchor: "middle", fill: "ok", opacity: sub(a4, 0.2, 0.5) });
      }

      /* ---------- 数轴 ---------- */
      if (a1 > 0){
        const pa = ease(sub(a1, 0, 0.3));
        arrow(g, XL - 30, AY, lerp(XL - 30, XR + 34, pa), AY, "ink", 2.4);
        const { a0: v0, a1: v1, step } = b.ax;
        for (let j = 0; v0 + j * step <= v1 + 1e-9; j++){
          const v = v0 + j * step, x = X(v), op = sub(pa, (x - XL) / (XR - XL) * 0.8, (x - XL) / (XR - XL) * 0.8 + 0.2);
          S(g, "line", { x1: x, y1: AY, x2: x, y2: AY + 6, stroke: "ink", "stroke-width": 1.6, opacity: op });
          if (a3 > 0 && Math.abs(x - mx) < 26) continue;                  // 给平均数的支点让位
          T(g, x, AY + 25, num(v, 4), { size: 16, anchor: "middle", fill: "aux", opacity: op });
        }
      }

      /* ---------- 方差：平均数竖线 + 每个点到它的距离（画在点下面） ---------- */
      if (a6 > 0){
        const p = ease(sub(a6, 0, 0.3));
        seg(g, [mx, AY], [mx, lerp(AY, TOPY - 6, p)], { color: "key", width: 2.2, dash: true });
                b.rowPos.forEach((q, i) => { const t = ease(sub(a6, 0.45 + 0.45 * b.rank[i] / n, 0.55 + 0.45 * b.rank[i] / n)); if (t > 0) seg(g, [mx, q[1]], q, { color: "alt", width: 3, progress: t }); });
      }
      // 中位数的竖线
      if (a4 > 0){
        const p = ease(sub(a4, 0.3, 0.8));
        seg(g, [mdx, AY + 8], [mdx, lerp(AY + 8, TOPY - 6, p)], { color: "ok", width: 2.4, dash: "7 5" });
      }

      /* ---------- 点：从格子里落到数轴上 ---------- */
      if (a1 > 0){
        b.d.forEach((v, i) => {
          const t = ease(sub(a1, 0.3 + 0.55 * i / n, 0.3 + 0.55 * i / n + 0.2)); if (t <= 0) return;
          const m6 = ease(sub(a6, 0.1, 0.45)), to = [b.pos[i][0], lerp(b.pos[i][1], b.rowPos[i][1], m6)];
          const from = [C.x(i), CY + CH / 2], x = lerp(from[0], to[0], t), y = lerp(from[1], to[1], t);
          const col = a5 > 0 && isMode(v) ? "key" : "main";
          S(g, "circle", { cx: x, cy: y, r: lerp(r, b.rr, m6), fill: col, stroke: "bg", "stroke-width": 1.6 });
        });
      }
      // 众数：最高的一摞
      if (a5 > 0 && b.modes.length){
        const xs = b.modes.map(X), top = AY - 2 - b.maxc * (2 * r + 2), groups = [];
        xs.forEach(x => { const gp = groups[groups.length - 1]; if (gp && x - gp[gp.length - 1] < 48) gp.push(x); else groups.push([x]); });
        xs.forEach(x => { if (s === 5) pulse(g, [x, top + r], a5, "key", r); });
        groups.forEach(gp => T(g, (gp[0] + gp[gp.length - 1]) / 2, top - 10, "众数", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(a5, 0.3, 0.7) * (1 - sub(a6, 0, 0.15)) }));
      }

      /* ---------- 平均数：支点 ---------- */
      if (a3 > 0){
        const p = easeOut(sub(a3, 0, 0.5)), h = 24 * p;
        poly(g, [[mx, AY + 2], [mx - 13 * p, AY + 2 + h], [mx + 13 * p, AY + 2 + h]], { fill: "key", stroke: "key", width: 2 });
        if (s === 3) pulse(g, [mx, AY], sub(a3, 0.4, 1), "key", 8);
        T(g, clamp(mx, 60, 900), AY + 52, "平均数", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.4, 0.7) });
      }
      if (a4 > 0) T(g, clamp(mdx, 60, 900), AY + 78, "中位数", { size: 18, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0.5, 0.8) });

      /* ---------- 结果卡片 ---------- */
      const box = (i, op, label, col, text) => {
        if (op <= 0) return; const x = i % 2 ? 488 : 24, y = i < 2 ? 468 : 524;
        const cg = card(g, x, y, 448, 48, { opacity: op });
        T(cg, x + 14, y + 31, label, { size: 19, weight: 600, fill: col, halo: false });
        T(cg, x + 92, y + 31, text, { size: 20, halo: false });
      };
      box(0, sub(a3, 0.5, 0.9), "平均数", "key", `${XBAR} = ${num(b.sum, 2)} ÷ ${n} ${eqs(b.mean, 2)} ${num(b.mean, 2)}`);
      box(1, sub(a4, 0.6, 1), "中位数", "ok", n % 2 ? `第 ${(n + 1) / 2} 个数：${num(b.med, 2)}` : `(${num(b.sorted[n / 2 - 1])} + ${num(b.sorted[n / 2])}) ÷ 2 = ${num(b.med, 2)}`);
      box(2, sub(a5, 0.5, 0.9), "众数", "key", b.noMode ? `没有（每个数都出现 ${b.maxc} 次）` : `${fmtList(b.modes)}（${b.modes.length > 1 ? "各" : ""}出现 ${b.maxc} 次）`);
      const vd = b.vd;
      box(3, sub(a6, 0.7, 1), "方差", "alt", `\`s\`^{2} ${eqs(b.ss, vd)} ${num(b.ss, vd)} ÷ ${n} ${eqs(b.vari, vd)} ${num(b.vari, vd)}`);
    }
  };
})());
