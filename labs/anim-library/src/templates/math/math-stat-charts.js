/* 条形图、扇形图与折线图：同一组数据用三种统计图表示 */
JY.register((() => {
  const { S, T, arrow, vis, sub, ease, easeOut, clamp, num, seg, dot, arc, pulse, card } = JY;
  // 扇形的颜色：[颜色名, 填充透明度]
  const PAL = [["main", 0.38], ["key", 0.38], ["ok", 0.4], ["alt", 0.4], ["obj", 1], ["aux", 0.38]];
  const wu = s => [...String(s)].reduce((a, c) => a + (/[⺀-￿]/.test(c) ? 1 : 0.58), 0);   // 视觉宽度（一个汉字算 1）
  const fmt = v => num(v, 1);
  const exact = (x, d) => Math.abs(x * 10 ** d - Math.round(x * 10 ** d)) < 1e-7;
  const eqs = (x, d) => exact(x, d) ? "=" : "≈";

  /* 纵轴刻度：取 1、2、5 × 10ⁿ，刻度不超过 5 格 */
  function niceAxis(max){
    const raw = max / 5, e = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / e;
    const step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e;
    return { step, top: Math.ceil(max / step - 1e-9) * step };
  }

  // 版面：左上表格，右上条形图，左下扇形图，右下折线图
  const TB = { x: 30, y: 60, w: [96, 116, 96, 106], h: 236 };
  const BAR = { ax: 534, ay: 272, top: 122, right: 930 };
  const LINE = { ax: 534, ay: 538, top: 392, right: 930 };
  const PIE = { c: [146, 466], r: 100, lx: 280 };

  function build(P){
    const d = P.data, n = d.length, total = d.reduce((s, x) => s + x.value, 0);
    let acc = 0;
    const items = d.map(x => { const p = x.value / total, it = { name: x.name, v: x.value, p, deg: p * 360, a0: acc }; acc += p * 360; it.a1 = acc; return it; });
    const max = Math.max(...items.map(i => i.v)), ax = niceAxis(max);
    const tops = items.filter(i => Math.abs(i.v - max) < 1e-9).map(i => i.name);
    return { n, total, items, max, tops, step: ax.step, top: ax.top, unit: P.unit || "", title: P.title || "" };
  }

  /* 坐标：条形图和折线图共用 */
  function frame(b, F){
    const slot = (F.right - F.ax) / b.n;
    return { slot, cx: i => F.ax + slot * (i + 0.5), y: v => F.ay - (F.ay - F.top) * v / b.top };
  }
  function axes(g, b, F, op, prog){
    const fr = frame(b, F), t = ease(prog);
    if (t <= 0) return fr;
    const gg = S(g, "g", { opacity: op });
    for (let v = b.step; v <= b.top + 1e-9; v += b.step){
      const y = fr.y(v);
      S(gg, "line", { x1: F.ax, y1: y, x2: F.right, y2: y, stroke: "grid", "stroke-width": 1.2, opacity: t });
      S(gg, "line", { x1: F.ax, y1: y, x2: F.ax + 5, y2: y, stroke: "ink", "stroke-width": 1.6, opacity: t });
      T(gg, F.ax - 8, y + 5.5, num(v, 2), { size: 16, anchor: "end", fill: "aux", opacity: t });
    }
    T(gg, F.ax - 8, F.ay + 5.5, "0", { size: 16, anchor: "end", fill: "aux", opacity: t });
    arrow(gg, F.ax - 6, F.ay, F.ax - 6 + (F.right + 12 - F.ax) * t, F.ay, "ink", 2.4);
    arrow(gg, F.ax, F.ay + 6, F.ax, F.ay + 6 - (F.ay + 6 - F.top + 24) * t, "ink", 2.4);
    return fr;
  }
  /* 横轴下的项目名：放不下就折成两行 */
  function names(g, b, F, fr, op){
    const size = b.n >= 6 ? 15 : 16;
    b.items.forEach((it, i) => {
      const ch = [...it.name];
      if (wu(it.name) * size <= fr.slot - 14 || ch.length < 2){ T(g, fr.cx(i), F.ay + 23, it.name, { size, anchor: "middle", opacity: op }); return; }
      let cut = 1; while (cut < ch.length - 1 && wu(ch.slice(0, cut + 1).join("")) <= wu(it.name) / 2) cut++;
      T(g, fr.cx(i), F.ay + 22, ch.slice(0, cut).join(""), { size, anchor: "middle", opacity: op });
      T(g, fr.cx(i), F.ay + 40, ch.slice(cut).join(""), { size, anchor: "middle", opacity: op });
    });
  }
  function panelTitle(g, x, y, name, color, extra, extraFill, op, extraOp){
    T(g, x, y, name, { size: 21, weight: 600, fill: color, opacity: op, halo: false });
    if (extra) T(g, x + 74, y, extra, { size: 17, fill: extraFill || "aux", opacity: (extraOp == null ? 1 : extraOp) * op, halo: false });
  }

  return {
    id: "math-stat-charts", subject: "数学", module: "统计与概率", title: "条形图、扇形图与折线图",
    desc: "给出 3~6 个项目及其数量，依次画出数据表、条形图、各部分占比、扇形图（圆心角 = 占比 × 360°）和折线图，最后比较三种统计图各适合看什么。讲统计图的画法、读图或比较统计图时用。",
    kps: ["条形图", "扇形图", "扇形统计图中圆心角的计算", "折线图", "三种统计图的特点与选择"],
    params: [
      { key: "data", label: "数据", type: "json", desc: "数组，3~6 项，每项 { name: 项目名（不超过 4 个汉字）, value: 数量（正数，最多一位小数，不超过 10000）}，如 [{\"name\":\"篮球\",\"value\":12},{\"name\":\"足球\",\"value\":8},{\"name\":\"跳绳\",\"value\":15}]。折线图按数组顺序连线，表示时间变化的数据请按时间先后排列" },
      { key: "title", label: "标题", type: "json", optional: true, desc: "字符串，这组数据是什么，不超过 20 个字，如 \"某班同学最喜欢的运动\"；不填就写“统计图”" },
      { key: "unit", label: "单位", type: "json", optional: true, desc: "字符串，数量的单位，不超过 3 个字，如 \"人\"、\"千克\"；没有就不填" } ],
    presets: [
      { name: "最喜欢的运动（标准）", p: { data: [{ name: "篮球", value: 12 }, { name: "足球", value: 8 }, { name: "乒乓球", value: 10 }, { name: "跳绳", value: 6 }, { name: "其他", value: 4 }], title: "某班 40 名同学最喜欢的运动", unit: "人" } },
      { name: "按月份的变化", p: { data: [{ name: "1月", value: 120 }, { name: "2月", value: 150 }, { name: "3月", value: 135 }, { name: "4月", value: 180 }, { name: "5月", value: 210 }, { name: "6月", value: 195 }], title: "某家庭上半年的用电量", unit: "千瓦时" } },
      { name: "只有三项", p: { data: [{ name: "优秀", value: 18 }, { name: "良好", value: 27 }, { name: "合格", value: 5 }], title: "某次测试成绩的等级", unit: "人" } },
      { name: "差别很大（有很小的一项）", p: { data: [{ name: "公交", value: 420 }, { name: "步行", value: 260 }, { name: "骑车", value: 180 }, { name: "私家车", value: 125 }, { name: "其他", value: 15 }], title: "某校学生上学的方式", unit: "人" } },
      { name: "小数数据", p: { data: [{ name: "周一", value: 2.5 }, { name: "周二", value: 3.2 }, { name: "周三", value: 1.8 }, { name: "周四", value: 4 }], title: "小明一周前四天的运动时间", unit: "小时" } },
      { name: "填错的例子（数量是负数）", bad: true, p: { data: [{ name: "篮球", value: 12 }, { name: "足球", value: -3 }, { name: "跳绳", value: 6 }] } } ],
    validate(P){
      const d = P.data, eg = "如 {\"name\":\"篮球\",\"value\":12}";
      if (!Array.isArray(d)) return `“data”必须是数组，每项形如 ${eg}。`;
      if (d.length < 3 || d.length > 6) return `“data”有 ${d.length} 项，需要 3~6 项。项目太多请把小的几项合并成“其他”。`;
      const seen = new Set();
      for (const x of d){
        if (!x || typeof x !== "object" || typeof x.name !== "string" || !x.name.trim()) return `“data”的每一项都要有 name（项目名，字符串）和 value（数量），${eg}。`;
        if (wu(x.name) > 4) return `项目名“${x.name}”太长，图上写不下。请不超过 4 个汉字，如“乒乓球”。`;
        if (seen.has(x.name)) return `项目名“${x.name}”重复了，每个项目名要不一样。`;
        seen.add(x.name);
        if (typeof x.value !== "number" || !isFinite(x.value)) return `“${x.name}”的 value 必须是数。`;
        if (x.value <= 0) return `“${x.name}”的数量是 ${num(x.value)}，必须是正数（数量为 0 的项目请删掉）。`;
        if (x.value > 10000) return `“${x.name}”的数量 ${num(x.value)} 太大，请不超过 10000（可以换个单位，如“千人”）。`;
        if (!exact(x.value, 1)) return `“${x.name}”的数量 ${x.value} 小数位太多，请最多保留一位小数。`;
      }
      const tot = d.reduce((s, x) => s + x.value, 0), tiny = d.find(x => x.value < tot / 100);
      if (tiny) return `“${tiny.name}”只占合计的 ${num(tiny.value / tot * 100, 2)}%，在扇形图里几乎看不见。请让每项至少占合计的 1%，太小的项目可并入“其他”。`;
      if (P.title != null && (typeof P.title !== "string" || wu(P.title) > 20)) return "“title”必须是不超过 20 个字的字符串。";
      if (P.unit != null && (typeof P.unit !== "string" || wu(P.unit) > 3)) return "“unit”必须是不超过 3 个字的字符串，如 \"人\"、\"千克\"。";
      return null;
    },
    stepNames: ["数据表", "画条形图", "算占比", "画扇形图", "画折线图", "三种图比较"],
    caption(P, s){
      const b = build(P), u = b.unit, it = b.items[0], pc = it.p * 100;
      const q = x => `“${x}”`;
      switch (s){
        case 0: return `表中是${b.title || "一组数据"}的统计结果，共 ${b.n} 个项目。下面用三种统计图把它表示出来。`;
        case 1: return `画<b>条形图</b>：每个项目画一个宽度相同的长条，条的高度表示数量。最高的是${b.tops.map(q).join("和")}，有 ${fmt(b.max)}${u}。`;
        case 2: return `合计 ${fmt(b.total)}${u}。每项的<b>占比 = 该项数量 ÷ 合计</b>，如${q(it.name)}：${fmt(it.v)} ÷ ${fmt(b.total)} ${eqs(pc, 1)} ${num(pc, 1)}%。`;
        case 3: return `画<b>扇形图</b>：整个圆表示总体，<b>圆心角 = 占比 × 360°</b>。如${q(it.name)}的圆心角是 ${exact(pc, 1) ? num(pc, 1) + "%" : fmt(it.v) + " ÷ " + fmt(b.total)} × 360° ${eqs(it.deg, 1)} ${num(it.deg, 1)}°。`;
        case 4: return `画<b>折线图</b>：按顺序描出表示各项数量的点，再用线段依次连起来。线段往上表示增加，往下表示减少。`;
        default: return `条形图便于看出<b>每个项目的具体数目</b>；扇形图便于看出<b>各部分占总体的百分比</b>；折线图便于看出<b>数量的增减变化</b>。`;
      }
    },
    dur: [1500, 1800, 1500, 2000, 1800, 1300],
    draw(g, P, s, k){
      const b = build(P), n = b.n;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, b.title || "统计图", { size: 27, fill: "main", weight: 600, halo: false });

      /* ---------- 数据表（最后一步淡出，换成比较卡片） ---------- */
      const tOp = 1 - ease(a5);
      if (tOp > 0){
        const tg = S(g, "g", { opacity: tOp });
        const rows = n + 2, rh = Math.min(32, TB.h / rows), xs = [TB.x];
        TB.w.forEach(w => xs.push(xs[xs.length - 1] + w));
        const cols = a3 > 0 ? 4 : a2 > 0 ? 3 : 2;
        const ry = r => TB.y + r * rh, cy = r => TB.y + r * rh + rh / 2 + 6;
        const shownRows = 1 + n + (a2 > 0 ? 1 : 0);
        // 表格线：行依次出现
        const rowP = r => r === 0 ? sub(a0, 0, 0.2) : r <= n ? sub(a0, 0.1 + 0.7 * (r - 1) / n, 0.1 + 0.7 * r / n + 0.05) : sub(a2, 0, 0.3);
        const right = xs[2] + (cols >= 3 ? TB.w[2] * (s === 2 ? ease(sub(a2, 0, 0.3)) : 1) : 0) + (cols >= 4 ? TB.w[3] * (s === 3 ? ease(sub(a3, 0, 0.25)) : 1) : 0);
        S(tg, "rect", { x: xs[0], y: ry(0), width: xs[2] - xs[0], height: rh, fill: "soft", opacity: rowP(0) });
        if (cols >= 3) S(tg, "rect", { x: xs[2], y: ry(0), width: right - xs[2], height: rh, fill: "soft" });
        for (let r = 0; r <= shownRows; r++){
          const p = r === 0 ? rowP(0) : rowP(r - 1);
          if (p > 0) S(tg, "line", { x1: xs[0], y1: ry(r), x2: xs[0] + (right - xs[0]) * ease(p), y2: ry(r), stroke: "ink", "stroke-width": r === 0 || r === shownRows ? 1.8 : 1.1 });
        }
        const hTop = ry(0), bottom = ry(n + 1) + (a2 > 0 ? rh * ease(sub(a2, 0, 0.3)) : 0);
        const vb = a2 > 0 ? bottom : ry(1) + (ry(n + 1) - ry(1)) * ease(sub(a0, 0.05, 0.85));
        [xs[0], xs[1], xs[2]].forEach(x => S(tg, "line", { x1: x, y1: hTop, x2: x, y2: vb, stroke: "ink", "stroke-width": 1.1, opacity: rowP(0) }));
        if (cols >= 3) S(tg, "line", { x1: xs[3], y1: hTop, x2: xs[3], y2: bottom, stroke: "ink", "stroke-width": 1.1, opacity: s === 2 ? sub(a2, 0.2, 0.35) : 1 });
        if (cols >= 4) S(tg, "line", { x1: xs[4], y1: hTop, x2: xs[4], y2: bottom, stroke: "ink", "stroke-width": 1.1, opacity: s === 3 ? sub(a3, 0.15, 0.3) : 1 });
        // 表头
        const mid = c => (xs[c] + xs[c + 1]) / 2;
        T(tg, mid(0), cy(0), "项目", { size: 17, anchor: "middle", weight: 600, opacity: rowP(0) });
        const hd = b.unit ? "数量/" + b.unit : "数量";
        T(tg, mid(1), cy(0), hd, { size: Math.min(17, (TB.w[1] - 14) / wu(hd)), anchor: "middle", weight: 600, opacity: rowP(0) });
        if (cols >= 3) T(tg, mid(2), cy(0), "占比", { size: 17, anchor: "middle", weight: 600, fill: "key", opacity: s === 2 ? sub(a2, 0.2, 0.4) : 1 });
        if (cols >= 4) T(tg, mid(3), cy(0), "圆心角", { size: 17, anchor: "middle", weight: 600, fill: "ok", opacity: s === 3 ? sub(a3, 0.15, 0.3) : 1 });
        b.items.forEach((it, i) => {
          const r = i + 1, p = sub(rowP(r), 0.4, 1);
          T(tg, mid(0), cy(r), it.name, { size: 17, anchor: "middle", opacity: p });
          T(tg, mid(1), cy(r), fmt(it.v), { size: 17, anchor: "middle", opacity: p });
          if (cols >= 3){ const pp = s === 2 ? sub(a2, 0.35 + 0.55 * i / n, 0.35 + 0.55 * (i + 1) / n) : 1;
            T(tg, mid(2), cy(r), num(it.p * 100, 1) + "%", { size: 17, anchor: "middle", fill: "key", opacity: pp }); }
          if (cols >= 4){ const pp = s === 3 ? sub(a3, 0.25 + 0.6 * it.a0 / 360, 0.3 + 0.6 * it.a1 / 360) : 1;
            T(tg, mid(3), cy(r), num(it.deg, 1) + "°", { size: 17, anchor: "middle", fill: "ok", opacity: pp }); }
        });
        if (a2 > 0){
          const p = sub(a2, 0.15, 0.35), r = n + 1;
          T(tg, mid(0), cy(r), "合计", { size: 17, anchor: "middle", weight: 600, opacity: p });
          T(tg, mid(1), cy(r), fmt(b.total), { size: 17, anchor: "middle", weight: 600, opacity: p });
          T(tg, mid(2), cy(r), "100%", { size: 17, anchor: "middle", weight: 600, fill: "key", opacity: s === 2 ? sub(a2, 0.9, 1) : 1 });
          if (cols >= 4) T(tg, mid(3), cy(r), "360°", { size: 17, anchor: "middle", weight: 600, fill: "ok", opacity: s === 3 ? sub(a3, 0.85, 1) : 1 });
        }
      }

      /* ---------- 条形图 ---------- */
      if (a1 > 0){
        panelTitle(g, 484, 80, "条形图", "main", b.unit ? "单位：" + b.unit : "", "aux", sub(a1, 0, 0.2));
        const fr = axes(g, b, BAR, 1, sub(a1, 0, 0.3)), bw = Math.min(56, fr.slot * 0.56);
        names(g, b, BAR, fr, sub(a1, 0.15, 0.35));
        b.items.forEach((it, i) => {
          const t = ease(sub(a1, 0.3 + 0.55 * i / n, 0.3 + 0.55 * (i + 1) / n + 0.08)); if (t <= 0) return;
          const top = BAR.ay - (BAR.ay - fr.y(it.v)) * t;
          S(g, "rect", { x: fr.cx(i) - bw / 2, y: top, width: bw, height: BAR.ay - top, fill: "mainS", stroke: "main", "stroke-width": 2.2 });
          T(g, fr.cx(i), top - 8, fmt(it.v), { size: 16, anchor: "middle", fill: "main", weight: 600, opacity: sub(t, 0.7, 1) });
        });
      }

      /* ---------- 占比：举一个算的例子（画扇形图时淡出） ---------- */
      if (a2 > 0 && a3 < 1){
        const it = b.items[0], pc = it.p * 100, op = sub(a2, 0.3, 0.6) * (1 - sub(a3, 0, 0.3));
        T(g, 240, 420, "占比 = 该项数量 ÷ 合计", { size: 24, anchor: "middle", fill: "key", weight: 600, opacity: op });
        T(g, 240, 470, `${it.name}：${fmt(it.v)} ÷ ${fmt(b.total)} ${eqs(pc, 1)} ${num(pc, 1)}%`, { size: 21, anchor: "middle", opacity: op });
      }

      /* ---------- 扇形图 ---------- */
      if (a3 > 0){
        const { c, r } = PIE, sweep = 360 * ease(sub(a3, 0.25, 0.9));
        panelTitle(g, 34, 344, "扇形图", "ok", "圆心角 = 占比 × 360°", "ok", sub(a3, 0, 0.2), sub(a3, 0.1, 0.3));
        b.items.forEach((it, i) => {
          const e = Math.min(it.a1, sweep); if (e <= it.a0 + 0.01) return;
          const [col, fo] = PAL[i];
          if (it.deg > 359.99 && e >= it.a1) S(g, "circle", { cx: c[0], cy: c[1], r, fill: col, "fill-opacity": fo, stroke: "ink", "stroke-width": 2 });
          else arc(g, c, r, it.a0 - 90, e - 90, { sector: true, fill: col, fillOpacity: fo, color: "ink", width: 2 });
        });
        // 圆心角写在扇形里（扇形够大才写）
        b.items.forEach((it, i) => {
          const op = sweep >= 359.999 ? 1 : sub(sweep, it.a1, it.a1 + 25); if (op <= 0 || it.deg < 40) return;
          const m = (it.a0 + it.a1) / 2 - 90, rr = r * 0.6, rad = m * Math.PI / 180;
          T(g, c[0] + rr * Math.cos(rad), c[1] + rr * Math.sin(rad) + 6, num(it.deg, 1) + "°", { size: 16, anchor: "middle", opacity: op });
        });
        dot(g, c, { r: 3.5, opacity: sub(a3, 0.2, 0.3) });
        // 图例
        const lh = Math.min(32, 200 / n), ly0 = c[1] - lh * (n - 1) / 2;
        b.items.forEach((it, i) => {
          const op = sub(a3, 0.3 + 0.6 * it.a0 / 360, 0.35 + 0.6 * it.a1 / 360), y = ly0 + i * lh, [col, fo] = PAL[i];
          S(g, "rect", { x: PIE.lx, y: y - 8, width: 16, height: 16, fill: col, "fill-opacity": fo, stroke: "ink", "stroke-width": 1.4, opacity: op });
          T(g, PIE.lx + 24, y + 6, it.name, { size: 17, opacity: op });
          T(g, PIE.lx + 24 + 4 * 17 + 12, y + 6, num(it.p * 100, 1) + "%", { size: 17, fill: "key", opacity: op });
        });
      }

      /* ---------- 折线图 ---------- */
      if (a4 > 0){
        panelTitle(g, 484, 344, "折线图", "key", b.unit ? "单位：" + b.unit : "", "aux", sub(a4, 0, 0.2));
        const fr = axes(g, b, LINE, 1, sub(a4, 0, 0.25));
        names(g, b, LINE, fr, sub(a4, 0.1, 0.3));
        const pts = b.items.map((it, i) => [fr.cx(i), fr.y(it.v)]);
        // 连线（后半段）
        const lp = ease(sub(a4, 0.6, 1)) * (n - 1);
        for (let i = 0; i < n - 1; i++){ const t = clamp(lp - i, 0, 1); if (t > 0) seg(g, pts[i], pts[i + 1], { color: "key", width: 3.4, progress: t }); }
        // 描点（前半段）与数值
        b.items.forEach((it, i) => {
          const t = sub(a4, 0.25 + 0.35 * i / n, 0.25 + 0.35 * (i + 1) / n); if (t <= 0) return;
          const p = pts[i];
          if (s === 4 && t < 1) pulse(g, p, t, "key", 6);
          dot(g, p, { r: 5.5 * easeOut(t), color: "key" });
          const prev = i > 0 ? b.items[i - 1].v : -Infinity, next = i < n - 1 ? b.items[i + 1].v : -Infinity;
          const low = (i === 0 || prev > it.v) && (i === n - 1 || next > it.v);       // 两边都比它高：数写在下面
          const below = low && LINE.ay - p[1] > 34;
          T(g, p[0], below ? p[1] + 26 : p[1] - 12, fmt(it.v), { size: 16, anchor: "middle", fill: "key", weight: 600, opacity: sub(t, 0.5, 1) });
        });
      }

      /* ---------- 三种图的比较 ---------- */
      if (a5 > 0){
        const cg = card(g, 24, 58, 430, 240, { opacity: ease(a5) });
        T(cg, 44, 92, "三种统计图的特点", { size: 21, weight: 600, halo: false });
        const rows = [["条形图", "main", "能清楚地表示出每个项目的具体数目"], ["扇形图", "ok", "能清楚地表示出各部分占总体的百分比"], ["折线图", "key", "能清楚地反映数量的增减变化"]];
        rows.forEach(([nm, col, txt], i) => {
          const y = 136 + i * 56, op = sub(a5, 0.2 + 0.25 * i, 0.45 + 0.25 * i);
          T(cg, 44, y, nm, { size: 19, weight: 600, fill: col, opacity: op, halo: false });
          T(cg, 44, y + 26, txt, { size: 17, opacity: op, halo: false });
        });
      }
    }
  };
})());
