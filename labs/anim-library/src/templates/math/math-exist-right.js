/* 直角三角形的存在性（两线一圆）：已知 A、B，在直线（x 轴 / y 轴 / x = c / y = c）上找点 P，使 △PAB 是直角三角形 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, geo, seg, dot, circle, labelPt, pulse, rightAngle, tick, extend, sqrtH, fracH, freeDir, card } = JY;
  const NB = " ";
  const BOX = [44, 74, 584, 568], BW = BOX[2] - BOX[0], BH = BOX[3] - BOX[1];
  const CX = 612, CW = 324, CY = 66;
  const CATS = [
    { color: "main", head: "① ∠`A` = 90°（过 `A` 的垂线）" },
    { color: "ok", head: "② ∠`B` = 90°（过 `B` 的垂线）" },
    { color: "alt", head: "③ ∠`P` = 90°（以 `AB` 为直径）" } ];

  /* ---- 精确值 (a + m√r) / d ---- */
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b){ [a, b] = [b, a % b]; } return a; };
  function surd(n){ let k = 1, r = n; for (let i = 2; i * i <= r; i++) while (r % (i * i) === 0){ r /= i * i; k *= i; } return { k, r }; }
  function V(a, m, r, d){
    if (!m || r === 0){ m = 0; r = 1; } if (r === 1){ a += m; m = 0; } if (d < 0){ a = -a; m = -m; d = -d; }
    const g = gcd(gcd(a, m), d) || 1; a /= g; m /= g; d /= g;
    return { a, m, r, d, v: (a + m * Math.sqrt(r)) / d };
  }
  /* 舞台用的片段：字符串 | {sqrt} | {frac:[上, 下]} */
  function parts(x){
    const { a, m, r, d } = x;
    if (m === 0) return d === 1 ? [num(a)] : [a < 0 ? "−" : "", { frac: [[String(Math.abs(a))], [String(d)]] }];
    const neg = d > 1 && a <= 0 && m < 0, A = neg ? -a : a, M = neg ? -m : m, co = Math.abs(M) === 1 ? "" : String(Math.abs(M));
    const top = [A !== 0 ? num(A) + " " + (M < 0 ? "−" : "+") + " " + co : (M < 0 ? "−" : "") + co, { sqrt: String(r) }];
    return d === 1 ? top : [neg ? "−" : "", { frac: [top, [String(d)]] }];
  }
  function html(x){
    const { a, m, r, d } = x;
    if (m === 0) return d === 1 ? num(a) : (a < 0 ? "−" : "") + fracH(Math.abs(a), d);
    const neg = d > 1 && a <= 0 && m < 0, A = neg ? -a : a, M = neg ? -m : m, co = Math.abs(M) === 1 ? "" : String(Math.abs(M));
    const top = (A !== 0 ? num(A) + " " + (M < 0 ? "−" : "+") + " " : (M < 0 ? "−" : "")) + co + sqrtH(r);
    return d === 1 ? top : (neg ? "−" : "") + fracH(top, d);
  }
  const rootH = n => { const { k, r } = surd(n); return r === 1 ? String(k) : (k === 1 ? "" : k) + sqrtH(r); };

  /* 一行“富文本”：依次排字符串、带横线的根号、竖式分数。返回宽度 */
  function rich(g, x, y, items, o = {}){
    const size = o.size || 19, fill = o.fill || "ink", gg = S(g, "g", { opacity: o.opacity });
    const run = (par, list, sz) => {
      const h = S(par, "g", {}); let cx = 0;
      for (const it of list){
        if (it == null || it === "") continue;
        if (typeof it === "string"){ const t = T(h, cx, 0, it.replace(/ /g, NB), { size: sz, fill, weight: o.weight }); cx += t.getComputedTextLength(); }
        else if (it.sqrt != null){
          const t1 = T(h, cx, 0, "√", { size: sz, fill, weight: o.weight }), w1 = t1.getComputedTextLength();
          const t2 = T(h, cx + w1, 0, it.sqrt, { size: sz, fill, weight: o.weight }), w2 = t2.getComputedTextLength();
          S(h, "line", { x1: cx + w1 - sz * 0.05, y1: -sz * 0.84, x2: cx + w1 + w2 + 1, y2: -sz * 0.84, stroke: fill, "stroke-width": Math.max(1.3, sz / 14) });
          cx += w1 + w2 + 2;
        } else if (it.frac){
          const fs = sz * 0.8, tp = run(h, it.frac[0], fs), bt = run(h, it.frac[1], fs), W = Math.max(tp.w, bt.w) + 6, by = -sz * 0.32;
          tp.g.setAttribute("transform", `translate(${(cx + 2 + (W - tp.w) / 2).toFixed(1)},${(by - fs * 0.3).toFixed(1)})`);
          bt.g.setAttribute("transform", `translate(${(cx + 2 + (W - bt.w) / 2).toFixed(1)},${(by + fs * 0.98).toFixed(1)})`);
          S(h, "line", { x1: cx + 2, y1: by, x2: cx + 2 + W, y2: by, stroke: fill, "stroke-width": Math.max(1.3, sz / 14) });
          cx += W + 4;
        }
      }
      return { g: h, w: cx };
    };
    const r = run(gg, items, size), dx = o.anchor === "middle" ? -r.w / 2 : o.anchor === "end" ? -r.w : 0;
    r.g.setAttribute("transform", `translate(${(x + dx).toFixed(1)},${y})`);
    return r.w;
  }
  const hasFrac = x => x.d > 1;

  /* ---- 计算 ---- */
  function lineOf(P){
    const hor = P.line === "x" || P.line === "y=c", c = (P.line === "x" || P.line === "y") ? 0 : (P.c || 0);
    const name = hor ? (c === 0 ? "`x` 轴" : `直线 \`y\` = ${num(c)}`) : (c === 0 ? "`y` 轴" : `直线 \`x\` = ${num(c)}`);
    const w = (name.startsWith("`") ? " " : "") + name + (/\d$/.test(name) ? " " : "");   // 前后补空格：“在 x 轴上”“在直线 x = 1 上”
    return { hor, c, name, w, wH: w.replace(/`([^`]*)`/g, "<i>$1</i>") };
  }
  /* 圆心 (s0, p0)、半径² = R2 的圆与直线（p = 0）的交点 */
  function circleHits(s0, p0, R2){
    const D = R2 - p0 * p0; if (D < 0) return []; if (D === 0) return [V(s0, 0, 1, 1)];
    const { k, r } = surd(D); return [V(s0, -k, r, 1), V(s0, k, r, 1)];
  }
  function build(P){
    const L = lineOf(P), { hor, c } = L;
    const toS = q => hor ? [q[0], q[1] - c] : [q[1], q[0] - c];
    const fromT = t => hor ? [t, c] : [c, t];
    const A = [P.ax, P.ay], B = [P.bx, P.by], [as, ap] = toS(A), [bs, bp] = toS(B);
    const AB2 = (P.ax - P.bx) ** 2 + (P.ay - P.by) ** 2;
    // ∠A = 90°：(P − A)·(B − A) = 0；∠B = 90° 同理；∠P = 90°：P 在以 AB 为直径的圆上
    const N = AB2 - (ap + bp) ** 2, cir = N < 0 ? [] : N === 0 ? [V(as + bs, 0, 1, 2)] : (({ k, r }) => [V(as + bs, -k, r, 2), V(as + bs, k, r, 2)])(surd(N));
    const lists = bs !== as ? [[V(as * (bs - as) + ap * (bp - ap), 0, 1, bs - as)], [V(bs * (bs - as) + bp * (bp - ap), 0, 1, bs - as)], cir] : [[], [], cir];
    const cands = [], valid = [];
    lists.forEach((lst, ci) => lst.forEach(val => {
      const M = fromT(val.v), cd = { ci, val, M, why: null };
      if (geo.dist(M, A) < 1e-9) cd.why = "与 `A` 重合，舍去";
      else if (geo.dist(M, B) < 1e-9) cd.why = "与 `B` 重合，舍去";
      else if (Math.abs(geo.cross(geo.sub(B, A), geo.sub(M, A))) < 1e-9) cd.why = "三点共线，舍去";
      else if (valid.some(q => geo.dist(q.M, M) < 1e-9)) cd.why = "重复，舍去";
      if (!cd.why){ cd.name = "`P`_{" + (valid.length + 1) + "}"; valid.push(cd); }
      cands.push(cd);
    }));
    // 画面范围
    const pts = [[0, 0], A, B, fromT(as), fromT(bs), ...cands.map(q => q.M)];
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    let x0 = Math.min(...xs) - 0.6, x1 = Math.max(...xs) + 0.6, y0 = Math.min(...ys) - 0.6, y1 = Math.max(...ys) + 0.6;
    let u = Math.min(BW / (x1 - x0), BH / (y1 - y0));
    x0 -= 36 / u; x1 += 36 / u; y0 -= 36 / u; y1 += 36 / u;
    u = Math.min(BW / (x1 - x0), BH / (y1 - y0), 58);
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const pl = JY.plane({ xmin: mx - BW / 2 / u, xmax: mx + BW / 2 / u, ymin: my - BH / 2 / u, ymax: my + BH / 2 / u, box: BOX });
    cands.forEach(q => { q.p = pl.P(q.M); });
    return { L, A, B, AB2, as, ap, bs, bp, lists, cands, valid, pl, sA: pl.P(A), sB: pl.P(B), sM: pl.P(geo.mid(A, B)), fromT };
  }
  const ptParts = (L, val) => L.hor ? ["(", ...parts(val), ", " + num(L.c) + ")"] : ["(" + num(L.c) + ", ", ...parts(val), ")"];
  const ptHtml = (L, val) => L.hor ? `(${html(val)}, ${num(L.c)})` : `(${num(L.c)}, ${html(val)})`;
  const ptsHtml = (L, lst) => lst.map(v => ptHtml(L, v)).join("、");

  /* 点名的位置：沿直线排开，互不重叠；obst 是要避开的矩形 [x0,y0,x1,y1] */
  function placeNames(items, hor, Lpos, obst){
    if (!items.length) return [];
    const gap = hor ? 34 : 26, lo = hor ? BOX[0] + 16 : BOX[1] + 16, hi = hor ? BOX[2] - 16 : BOX[3] - 16;
    const along = items.map(it => hor ? it.p[0] : it.p[1]);
    const order = along.map((v, i) => i).sort((i, j) => along[i] - along[j]);
    const pos = order.map(i => along[i]);
    for (let it = 0; it < 80; it++){
      let moved = false;
      for (let i = 1; i < pos.length; i++){ const d = pos[i] - pos[i - 1]; if (d < gap - 0.01){ const e = (gap - d) / 2; pos[i - 1] -= e; pos[i] += e; moved = true; } }
      for (let i = 0; i < pos.length; i++) pos[i] = Math.max(lo, Math.min(hi, pos[i]));
      if (!moved) break;
    }
    const res = [], boxOf = (side, q) => hor ? [q - 16, Lpos + side * 26 - 13, q + 16, Lpos + side * 26 + 13] : [Lpos + side * 28 - 16, q - 12, Lpos + side * 28 + 16, q + 12];
    const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    const pen = side => pos.reduce((s, q) => { const bx = boxOf(side, q); return s + obst.filter(o => hit(bx, o)).length + (hor ? (bx[1] < BOX[1] || bx[3] > BOX[3]) : (bx[0] < BOX[0] || bx[2] > BOX[2])) * 3; }, 0);
    const side = pen(-1) <= pen(1) ? -1 : 1;
    order.forEach((i, j) => { const q = pos[j]; res[i] = hor ? { at: [q, Lpos + side * 26], from: items[i].p, side } : { at: [Lpos + side * 28, q], from: items[i].p, side }; });
    return res;
  }

  return {
    id: "math-exist-right", subject: "数学", module: "几何模型", title: "直角三角形的存在性（两线一圆）",
    desc: "坐标系里已知点 A、B，在 x 轴、y 轴或直线 x = c / y = c 上找点 P 使 △PAB 为直角三角形：分 ∠A、∠B、∠P 为直角三类，过 A、B 作 AB 的垂线，再以 AB 为直径画圆，求出全部点（圆可能有 0、1、2 个交点），给出精确坐标。",
    kps: ["直角三角形的存在性问题", "两线一圆（分类讨论）", "直径所对的圆周角是直角", "勾股定理与两点间距离公式", "抛物线对称轴上的动点问题"],
    params: [
      { key: "ax", label: "点 A 的横坐标", min: -4, max: 4, step: 1 },
      { key: "ay", label: "点 A 的纵坐标", min: -4, max: 4, step: 1 },
      { key: "bx", label: "点 B 的横坐标", min: -4, max: 4, step: 1 },
      { key: "by", label: "点 B 的纵坐标", min: -4, max: 4, step: 1 },
      { key: "line", label: "点 P 所在的直线", values: ["x", "y", "x=c", "y=c"], names: ["x 轴", "y 轴", "直线 x = c（竖直）", "直线 y = c（水平）"] },
      { key: "c", label: "c（直线 x = c 或 y = c 中的 c）", min: -3, max: 3, step: 1, optional: true } ],
    presets: [
      { name: "x 轴上找点（4 个解）", p: { ax: 0, ay: 2, bx: 4, by: 1, line: "x" } },
      { name: "A 在 x 轴上（要舍去 A）", p: { ax: -1, ay: 0, bx: 0, by: 3, line: "x" } },
      { name: "y 轴上找点", p: { ax: -2, ay: 1, bx: 2, by: 3, line: "y" } },
      { name: "抛物线对称轴 x = 1 上找点", p: { ax: -1, ay: 0, bx: 0, by: 3, line: "x=c", c: 1 } },
      { name: "圆与直线相切", p: { ax: 0, ay: 4, bx: 4, by: 1, line: "x" } },
      { name: "填错的例子（A 在 x 轴上且 AB ⊥ x 轴）", p: { ax: 2, ay: 0, bx: 2, by: 3, line: "x" }, bad: true } ],
    validate(P){
      const L = lineOf(P);
      if (![P.ax, P.ay, P.bx, P.by, L.c].every(Number.isInteger)) return "点的坐标和 c 都请填整数。";
      if (P.ax === P.bx && P.ay === P.by) return "A、B 两点重合了，构不成三角形。请给两个不同的点。";
      const toS = q => L.hor ? [q[0], q[1] - L.c] : [q[1], q[0] - L.c];
      const [as, ap] = toS([P.ax, P.ay]), [bs, bp] = toS([P.bx, P.by]);
      if (ap === 0 && bp === 0) return `A、B 都在${L.w.replace(/`/g, "")}上，P 也在这条直线上，三点共线，构不成三角形。请让 A、B 至少一个不在这条直线上。`;
      if (as === bs && (ap === 0 || bp === 0)){ const Q = ap === 0 ? "A" : "B";
        return `${Q} 在${L.w.replace(/`/g, "")}上，且 AB 与这条直线垂直，直线上除 ${Q} 外每一点都使 ∠${Q} = 90°，有无数个解。请换一组点。`; }
      return null;
    },
    stepNames: ["两点一线", "∠A = 90°", "∠B = 90°", "∠P = 90°", "检验取舍", "写出答案"],
    caption(P, s){
      const R = build(P), { L, lists, cands, valid } = R, ln = L.wH, par = R.as === R.bs;
      const bad = cands.filter(q => q.why).filter((q, i, arr) => arr.findIndex(z => geo.dist(z.M, q.M) < 1e-9) === i);
      const same = v => { const M = R.fromT(v.v); return geo.dist(M, R.A) < 1e-9 ? "（即点 <i>A</i>）" : geo.dist(M, R.B) < 1e-9 ? "（即点 <i>B</i>）" : ""; };
      const ptsHtml = (L, lst) => lst.map(v => ptHtml(L, v) + same(v)).join("、");
      const hits = (lst, what) => lst.length === 0 ? `${what}与${ln}<b>${what === "圆" ? "没有交点" : "平行，没有交点"}</b>。` : lst.length === 1 && what === "圆" ? `圆与${ln}<b>相切</b>，切点 ${ptsHtml(L, lst)}。` : `${what}与${ln}交于 ${ptsHtml(L, lst)}。`;

      switch (s){
        case 0: return `已知 <i>A</i>(${num(P.ax)}, ${num(P.ay)})、<i>B</i>(${num(P.bx)}, ${num(P.by)})，在${ln}上找点 <i>P</i>，使 △<i>PAB</i> 是直角三角形。按哪个角是直角分三类。`;
        case 1: return `① ∠<i>A</i> = 90°：<i>P</i> 在过 <i>A</i> 且垂直于 <i>AB</i> 的直线上，` + hits(lists[0], "它");
        case 2: return `② ∠<i>B</i> = 90°：<i>P</i> 在过 <i>B</i> 且垂直于 <i>AB</i> 的直线上，` + hits(lists[1], "它");
        case 3: return `③ ∠<i>P</i> = 90°：直径所对的圆周角是直角，以 <i>AB</i> 为直径画圆，` + hits(lists[2], "圆");
        case 4: return `检验：与 <i>A</i>、<i>B</i> 重合的点构不成三角形，要舍去。` + (bad.length ? `舍去 ${bad.map(q => ptHtml(L, q.val)).join("、")}。` : "这里<b>没有要舍去的点</b>。");
        default: return valid.length ? `<b>符合条件的点 <i>P</i> 共有 ${valid.length} 个</b>。“两线一圆”：过 <i>A</i>、<i>B</i> 作 <i>AB</i> 的垂线，再以 <i>AB</i> 为直径画圆，最后检验。`
          : `三类都找不到合格的点，<b>不存在</b>这样的点 <i>P</i>。`;
      }
    },
    draw(g, P, s, k){
      const R = build(P), { L, pl, sA, sB, sM, cands, valid, lists } = R;
      const a0 = vis(s, k, 0), a = [1, 2, 3].map(i => vis(s, k, i)), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "直角三角形的存在性", { size: 27, fill: "main", weight: 600, halo: false });
      pl.grid(g, { opacity: a0 });
      pl.axes(g, { opacity: a0, progress: a0 });
      const clip = pl.clip(g);

      // 直线 L
      const Lpos = L.hor ? pl.sy(L.c) : pl.sx(L.c), lt = ease(sub(a0, 0.2, 0.7));
      if (L.hor) seg(g, [BOX[0], Lpos], [BOX[2], Lpos], { color: "key", width: 3.4, progress: lt, opacity: 0.7 });
      else seg(g, [Lpos, BOX[3]], [Lpos, BOX[1]], { color: "key", width: 3.4, progress: lt, opacity: 0.7 });
      const obst = [];

      // AB
      seg(g, sA, sB, { progress: ease(sub(a0, 0.3, 0.8)) });

      // ① ② 过 A、B 作 AB 的垂线
      const dAB = geo.unit(geo.sub(sB, sA)), nAB = [-dAB[1], dAB[0]], far = geo.dist(sA, sB) > 30;
      [[sA, sB, 0], [sB, sA, 1]].forEach(([O, Q, i]) => {
        if (a[i] <= 0) return;
        const e = extend(O, geo.add(O, nAB), [BOX[0], BOX[1], BOX[2], BOX[3]]), t = ease(sub(a[i], 0, 0.6));
        if (e){ seg(g, O, e[0], { color: CATS[i].color, width: 2.4, progress: t }); seg(g, O, e[1], { color: CATS[i].color, width: 2.4, progress: t }); }
        const hit = cands.find(q => q.ci === i && !q.why), dir = hit && geo.dist(hit.p, O) > 1 ? hit.p : geo.add(O, nAB);
        if (far) rightAngle(g, Q, O, dir, { color: CATS[i].color, opacity: sub(a[i], 0.3, 0.6) });
        if (s === i + 1) cands.filter(q => q.ci === i && geo.dist(q.p, O) > 1).forEach(q => seg(g, q.p, Q, { color: CATS[i].color, width: 2, dash: "6 6", progress: ease(sub(a[i], 0.6, 1)) }));
      });
      // ③ 以 AB 为直径的圆
      if (a[2] > 0){
        const gc = S(g, "g", { "clip-path": clip });
        circle(gc, sM, geo.dist(sA, sB) / 2, { stroke: "alt", width: 2.4, progress: ease(sub(a[2], 0, 0.6)), start: Math.atan2(sA[1] - sM[1], sA[0] - sM[0]) * 180 / Math.PI });
        dot(g, sM, { r: 3.5, color: "alt", opacity: sub(a[2], 0.3, 0.6) });
        if (s === 3) cands.filter(q => q.ci === 2 && !q.why).forEach(q => { const t = ease(sub(a[2], 0.6, 1));
          seg(g, q.p, sA, { color: "alt", width: 2, dash: "6 6", progress: t }); seg(g, q.p, sB, { color: "alt", width: 2, dash: "6 6", progress: t });
          if (Math.min(geo.dist(q.p, sA), geo.dist(q.p, sB)) > 30) rightAngle(g, sA, q.p, sB, { color: "alt", opacity: sub(a[2], 0.8, 1) }); });
      }
      // 共线要舍去的点：把 AB 延长过去
      if (a4 > 0) cands.filter(q => q.why === "三点共线，舍去").forEach(q => { const far = geo.dist(q.p, sA) > geo.dist(q.p, sB) ? sA : sB; seg(g, far, q.p, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a4, 0, 0.6)) }); });

      // 交点
      cands.forEach(q => {
        const ai = a[q.ci]; if (ai <= 0) return; const t = sub(ai, 0.55, 0.85);
        if (t <= 0) return;
        if (q.why && a4 > 0){
          const o = sub(a4, 0.3, 0.8);
          dot(g, q.p, { r: 6 * easeOut(t), color: CATS[q.ci].color, opacity: 1 - o });
          dot(g, q.p, { r: 6, hollow: true, color: "aux", width: 2.4, opacity: o });
          const c = 9; seg(g, [q.p[0] - c, q.p[1] - c], [q.p[0] + c, q.p[1] + c], { color: "aux", width: 2.4, opacity: o }); seg(g, [q.p[0] - c, q.p[1] + c], [q.p[0] + c, q.p[1] - c], { color: "aux", width: 2.4, opacity: o });
        } else {
          dot(g, q.p, { r: 6 * easeOut(t), color: CATS[q.ci].color });
          if (s === q.ci + 1) pulse(g, q.p, sub(ai, 0.7, 1), CATS[q.ci].color, 7);
        }
      });

      // 与 L 平行的另一条坐标轴（连同刻度数字）也要让开
      if (L.c !== 0){ const ax0 = Math.max(BOX[1], Math.min(BOX[3], pl.sy(0))), ay0 = Math.max(BOX[0], Math.min(BOX[2], pl.sx(0)));
        obst.push(L.hor ? [BOX[0], ax0 - 4, BOX[2], ax0 + 30] : [ay0 - 36, BOX[1], ay0 + 4, BOX[3]]); }
      // A、B 的名字
      const nearL = p => Math.abs((L.hor ? p[1] : p[0]) - Lpos) < 44;
      const dirs = L.hor ? [[60, 0], [-60, 0]] : [[0, 60], [0, -60]];
      const nameAt = (p, other) => { const ex = [other]; if (nearL(p)) dirs.forEach(d => ex.push(geo.add(p, d)));
        if (Math.abs(p[1] - pl.sy(0)) < 3) ex.push([p[0] + 60, p[1]], [p[0] - 60, p[1]]); if (Math.abs(p[0] - pl.sx(0)) < 3) ex.push([p[0], p[1] + 60], [p[0], p[1] - 60]); const d = freeDir(p, ex); return [p[0] + d[0] * 20, p[1] + d[1] * 20 + 7]; };
      const nA = nameAt(sA, sB), nB = nameAt(sB, sA);
      obst.push([nA[0] - 12, nA[1] - 18, nA[0] + 12, nA[1] + 4], [nB[0] - 12, nB[1] - 18, nB[0] + 12, nB[1] + 4], [sA[0] - 8, sA[1] - 8, sA[0] + 8, sA[1] + 8], [sB[0] - 8, sB[1] - 8, sB[0] + 8, sB[1] + 8]);
      T(g, nA[0], nA[1], "`A`", { size: 21, anchor: "middle", opacity: sub(a0, 0.4, 0.8) });
      T(g, nB[0], nB[1], "`B`", { size: 21, anchor: "middle", opacity: sub(a0, 0.4, 0.8) });
      dot(g, sA, { r: 5, opacity: sub(a0, 0.2, 0.5) });
      dot(g, sB, { r: 5, opacity: sub(a0, 0.2, 0.5) });

      // 合格点名字的位置（每一步都算，直线名字要避开它们）
      const lay = placeNames(valid, L.hor, Lpos, obst);
      if (L.c !== 0){
        const busy = obst.concat(lay.map(q => [q.at[0] - 18, q.at[1] - 14, q.at[0] + 18, q.at[1] + 14]));
        const hit = r => busy.some(o => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]);
        const tries = L.hor ? [[BOX[2] - 4, Lpos - 10, "end"], [BOX[2] - 4, Lpos + 26, "end"], [BOX[0] + 4, Lpos - 10, "start"], [BOX[0] + 4, Lpos + 26, "start"]]
          : [[Lpos + 8, BOX[1] + 18, "start"], [Lpos - 8, BOX[1] + 18, "end"], [Lpos + 8, BOX[3] - 8, "start"], [Lpos - 8, BOX[3] - 8, "end"]];
        const rectOf = t => t[2] === "end" ? [t[0] - 72, t[1] - 18, t[0], t[1] + 5] : [t[0], t[1] - 18, t[0] + 72, t[1] + 5];
        const lp = tries.find(t => !hit(rectOf(t))) || tries[0];
        T(g, lp[0], lp[1], L.hor ? `\`y\` = ${num(L.c)}` : `\`x\` = ${num(L.c)}`, { size: 19, fill: "key", anchor: lp[2], opacity: sub(a0, 0.5, 1) });
      }
      // 最后一步：合格点的名字
      if (a5 > 0){
        const o = sub(a5, 0, 0.6);
        valid.forEach((q, i) => { const { at, from } = lay[i];
          if (geo.dist(at, from) > 34) seg(g, from, geo.lerp(from, at, 1 - 14 / geo.dist(at, from)), { color: CATS[q.ci].color, width: 1.4, opacity: o });
          T(g, at[0], at[1] + 7, q.name, { size: 20, anchor: "middle", fill: CATS[q.ci].color, weight: 600, opacity: o }); });
      }

      // 右侧卡片
      const rows = [];
      rows.push({ h: 30, f: (y, op) => rich(g, CX + 16, y, [`\`A\`(${num(P.ax)}, ${num(P.ay)})，\`B\`(${num(P.bx)}, ${num(P.by)})`], { size: 19, opacity: op }), op: a0 });
      rows.push({ h: 34, f: (y, op) => T(g, CX + 16, y, `点 \`P\` 在${L.w}上`, { size: 19, fill: "key", opacity: op }), op: a0 });
      CATS.forEach((ct, i) => {
        rows.push({ h: 31, gapBefore: 6, f: (y, op) => T(g, CX + 16, y, ct.head, { size: 18, fill: ct.color, weight: 600, opacity: op }), op: sub(a[i], 0, 0.4) });
        const lst = cands.filter(q => q.ci === i);
        if (!lst.length) rows.push({ h: 29, f: (y, op) => T(g, CX + 52, y, i < 2 ? "与直线平行，无交点" : "与直线没有交点", { size: 17, fill: "aux", opacity: op }), op: sub(a[i], 0.6, 1) });
        lst.forEach(q => {
          const fr = hasFrac(q.val);
          rows.push({ h: fr ? 48 : 30, pre: fr ? 8 : 0, op: sub(a[i], 0.6, 1), f: (y, op) => {
            const out = q.why && a4 > 0, col = out ? "aux" : "ink";
            const w = rich(g, CX + 52, y, ptParts(L, q.val), { size: 19, fill: col, opacity: op });
            if (out){ const o = sub(a4, 0.3, 0.8);
              S(g, "line", { x1: CX + 50, y1: y - 6, x2: CX + 54 + w, y2: y - 6, stroke: "aux", "stroke-width": 2, opacity: o });
              T(g, CX + 62 + w, y, q.why, { size: 16, fill: "aux", opacity: o }); }
            if (q.name && a5 > 0) T(g, CX + 16, y, q.name, { size: 19, fill: CATS[q.ci].color, weight: 600, opacity: sub(a5, 0, 0.6) });
          } });
        });
      });
      const nb = cands.filter(q => q.why).length;
      rows.push({ h: 34, gapBefore: 6, op: a4, f: (y, op) => T(g, CX + 16, y, nb ? `检验：舍去 ${nb} 个点` : "检验：没有要舍去的点", { size: 18, fill: "aux", weight: 600, opacity: op }) });
      rows.push({ h: 34, op: a5, f: (y, op) => T(g, CX + 16, y, valid.length ? `符合条件的点 \`P\` 共 ${valid.length} 个` : "不存在符合条件的点 `P`", { size: 20, fill: "key", weight: 600, opacity: op }) });
      const H = rows.reduce((s0, r) => s0 + r.h + (r.gapBefore || 0), 0) + 16;
      card(g, CX, CY, CW, H, { opacity: a0 });
      let y = CY + 8;
      rows.forEach(r => { y += (r.gapBefore || 0); const base = y + 22 + (r.pre || 0); if (r.op > 0) r.f(base, r.op); y += r.h; });
    }
  };
})());
