/* 图形中的规律：火柴棒、点阵 */
JY.register((() => {
  const { S, T, arrow, vis, sub, ease, easeOut, num, seg, dot, pulse, lerp, clamp, fracT } = JY;
  const H3 = Math.sqrt(3) / 2;
  const tw = (s, size) => [...String(s).replace(/[`]/g, "")].reduce((w, c) => w + (/[一-鿿，。（）：…]/.test(c) ? size : size * 0.56), 0);

  /* 每种图形：第 k 个由哪些元素组成（按“先有前一个，再添新的”的顺序排列），新添的是哪些 */
  const TYPES = {
    tri: { unit: "根", stick: true, count: n => 2 * n + 1, rule: "2`n` + 1", inc: () => 2,
      gen(k){ const B = j => [j, H3], Tp = j => [j + 0.5, 0], e = [[B(0), B(1)], [B(0), Tp(0)], [Tp(0), B(1)]];
        for (let i = 2; i <= k; i++){ if (i % 2 === 0){ const m = i / 2; e.push([Tp(m - 1), Tp(m)], [Tp(m), B(m)]); } else { const j = (i - 1) / 2; e.push([B(j), B(j + 1)], [B(j + 1), Tp(j)]); } }
        return e; },
      isNew: (k, i) => i >= 2 * (k - 1) + 1 },
    sq: { unit: "根", stick: true, count: n => 3 * n + 1, rule: "3`n` + 1", inc: () => 3,
      gen(k){ const e = [[[0, 0], [0, 1]], [[0, 1], [1, 1]], [[0, 0], [1, 0]], [[1, 0], [1, 1]]];
        for (let i = 2; i <= k; i++) e.push([[i - 1, 1], [i, 1]], [[i - 1, 0], [i, 0]], [[i, 0], [i, 1]]);
        return e; },
      isNew: (k, i) => i >= 3 * (k - 1) + 1 },
    tridot: { unit: "个", stick: false, count: n => n * (n + 1) / 2, rule: null, inc: k => k,
      gen(k){ const e = []; for (let r = 1; r <= k; r++) for (let j = 0; j < r; j++) e.push([j - (r - 1) / 2, (r - 1) * H3]); return e; },
      isNew: (k, i) => i >= (k - 1) * k / 2 },
    sqframe: { unit: "个", stick: false, count: n => 4 * n, rule: "4`n`", inc: () => 4,
      gen(k){ const e = [];
        for (let i = 0; i < k; i++) e.push([i, 0]);
        for (let i = 0; i < k; i++) e.push([k, i]);
        for (let i = 0; i < k; i++) e.push([k - i, k]);
        for (let i = 0; i < k; i++) e.push([0, k - i]);
        return e; },
      isNew: (k, i) => k > 1 && i % k === k - 1 } };

  /* 把一组元素按比例 sc 摆到舞台上：水平居中于 cx，底边对齐 by */
  function place(type, k, sc, cx, by){
    const t = TYPES[type], els = t.gen(k), pts = t.stick ? els.flat() : els;
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys), y0 = Math.min(...ys);
    const M = p => [cx + (p[0] - (x0 + x1) / 2) * sc, by - (y1 - p[1]) * sc];
    return { els, M, w: (x1 - x0) * sc, h: (y1 - y0) * sc, box: [M([x0, y0]), M([x1, y1])] };
  }
  const fitScale = (type, k, base, W, H) => { const f = place(type, k, 1, 0, 0); return Math.min(base, f.w > 0 ? W / f.w : base, f.h > 0 ? H / f.h : base); };

  /* 画一个图形。prog：已出现的比例（元素依次出现）；hl：新添部分用 key 色 */
  function drawFig(g, type, k, F, o = {}){
    const t = TYPES[type], N = F.els.length, prog = o.prog == null ? 1 : o.prog, shown = prog * N, sc = o.sc;
    if (type === "sqframe" && prog > 0){ const [a, b] = F.box;
      JY.poly(g, [a, [b[0], a[1]], b, [a[0], b[1]]], { stroke: "aux", width: 1.6, dash: "6 6", opacity: 0.8 * clamp(shown, 0, 1) }); }
    for (let i = 0; i < N; i++){ const p = clamp(shown - i, 0, 1); if (p <= 0) break;
      const col = o.hl && t.isNew(k, i) ? "key" : "main";
      if (t.stick){ let [a, b] = F.els[i]; a = F.M(a); b = F.M(b);
        const u = JY.geo.unit(JY.geo.sub(b, a)), gap = Math.min(5, sc * 0.07), A = [a[0] + u[0] * gap, a[1] + u[1] * gap], B = [b[0] - u[0] * gap, b[1] - u[1] * gap];
        seg(g, A, B, { color: col, width: o.w || 6, progress: ease(p) });
        if (p >= 1) dot(g, B, { r: (o.w || 6) * 0.78, color: "ink" }); }
      else dot(g, F.M(F.els[i]), { r: o.r * easeOut(p), color: col });
    }
  }

  function build(P){
    const t = TYPES[P.type], n = P.n, c = t.count(n), cs = [1, 2, 3].map(t.count);
    const COLS = [165, 480, 795], BY = 236;
    const base = t.stick ? 86 : P.type === "tridot" ? 52 : 48;
    const top = [1, 2, 3].map((k, i) => place(P.type, k, base, COLS[i], BY));
    const sb = fitScale(P.type, n, base, 430, 166), big = place(P.type, n, sb, 695, 476);
    let check;
    if (P.type === "tri") check = `2×${n} + 1 = ${c}`;
    else if (P.type === "sq") check = `3×${n} + 1 = ${c}`;
    else if (P.type === "tridot") check = `${n}×${n + 1}÷2 = ${c}`;
    else check = `4×${n} = ${c}`;
    return { t, n, c, cs, COLS, BY, base, top, sb, big, check };
  }

  return {
    id: "math-num-pattern", subject: "数学", module: "数与式", title: "图形中的规律",
    desc: "用火柴棒摆三角形（2n+1）、摆正方形（3n+1）、三角形点阵（n(n+1)/2）或正方形边框点阵（4n），依次画出第 1、2、3 个，标出每次多出的部分，归纳第 n 个的个数，再画出第 n 个验证。讲找规律、列代数式时用。",
    kps: ["探索图形中的规律", "用代数式表示规律", "代数式求值", "数式规律（等差、1 + 2 + … + n）"],
    params: [
      { key: "type", label: "图形", values: ["tri", "sq", "tridot", "sqframe"], names: ["火柴棒摆三角形（2n+1）", "火柴棒摆正方形（3n+1）", "三角形点阵（n(n+1)/2）", "正方形边框点阵（4n）"] },
      { key: "n", label: "验证第 n 个", min: 1, max: 6, step: 1 } ],
    presets: [
      { name: "火柴棒摆正方形", p: { type: "sq", n: 5 } },
      { name: "火柴棒摆三角形", p: { type: "tri", n: 6 } },
      { name: "三角形点阵", p: { type: "tridot", n: 5 } },
      { name: "正方形边框点阵", p: { type: "sqframe", n: 6 } },
      { name: "验证第 2 个", p: { type: "tri", n: 2 } },
      { name: "填错的例子（n 不是整数）", p: { type: "sq", n: 2.5 }, bad: true } ],
    validate(P){ return Number.isInteger(P.n) ? null : `n 表示第几个图形，必须是 1~6 的整数（现在是 ${num(P.n)}）。`; },
    stepNames: ["第 1 个", "第 2 个", "第 3 个", "多了什么", "第 n 个", "画出验证"],
    dur: [1300, 1300, 1500, 1300, 1300, 2600],
    caption(P, s){
      const { t, n, c, cs, check } = build(P), U = t.unit, ty = P.type, N = "<i>n</i>";
      const what = t.stick ? "火柴棒" : "点";
      switch (s){
        case 0: return `观察第 1 个图形，数一数：用了 <b>${cs[0]} ${U}</b>${what}。`;
        case 1: return `第 2 个图形，一共 <b>${cs[1]} ${U}</b>${what}。`;
        case 2: return `第 3 个图形，一共 <b>${cs[2]} ${U}</b>${what}。个数依次是 ${cs.join("，")}，…`;
        case 3: return ty === "tri" ? `每多摆一个三角形，只要再添 <b>2 根</b>（红色），因为有一条边和前一个三角形共用。`
          : ty === "sq" ? `每多摆一个正方形，只要再添 <b>3 根</b>（红色），因为左边那根和前一个正方形共用。`
          : ty === "tridot" ? `每次在下面多一行：第 2 个多 2 个，第 3 个多 3 个……<b>第 ${N} 个比前一个多 ${N} 个</b>。`
          : `每条边上各多 1 个点（红色），所以每次<b>多 4 个</b>。`;
        case 4: return ty === "tri" ? `第 1 个 3 根，以后每个多 2 根，第 ${N} 个有 3 + 2(${N} − 1) = <b>2${N} + 1</b> 根。`
          : ty === "sq" ? `第 1 个 4 根，以后每个多 3 根，第 ${N} 个有 4 + 3(${N} − 1) = <b>3${N} + 1</b> 根。`
          : ty === "tridot" ? `第 ${N} 个有 1 + 2 + 3 + … + ${N} = <b>${JY.fracH(`${N}(${N} + 1)`, 2)}</b> 个点。`
          : `第 ${N} 个每条边 ${N} 个点（角上的点只算一次），4 条边共 <b>4${N}</b> 个点。`;
        default: return `画出第 ${n} 个，数一数共 ${c} ${U}；用规律算：${check}。<b>两者相符</b>。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { t, n, c, cs, COLS, BY, base, top, sb, big, check } = B, U = t.unit, ty = P.type;
      T(g, 24, 38, "图形中的规律", { size: 27, fill: "main", weight: 600, halo: false });
      const a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const r1 = ty === "tridot" ? 8 : 7.5, w1 = 6;

      // 第 1~3 步：第 1、2、3 个
      for (let i = 0; i < 3; i++){ const a = vis(s, k, i); if (a <= 0) continue;
        drawFig(g, ty, i + 1, top[i], { prog: sub(a, 0, 0.8), hl: a3 > 0 && i > 0, sc: base, r: r1, w: w1 });
        T(g, COLS[i], BY + 44, `第 ${i + 1} 个：${cs[i]} ${U}`, { size: 20, anchor: "middle", weight: 600, opacity: sub(a, 0.7, 1) }); }

      // 第 4 步：每次多了什么
      if (a3 > 0){
        [0, 1].forEach(i => { const t1 = sub(a3, i * 0.3, 0.5 + i * 0.3); if (t1 <= 0) return;
          const L0 = top[i].box[1][0] + 14, R0 = top[i + 1].box[0][0] - 14, len = Math.min(56, R0 - L0), xa = (L0 + R0) / 2 - len / 2;
          const y = BY - Math.max(...top.map(f => f.h)) / 2 + 6;
          arrow(g, xa, y, xa + len * ease(t1), y, "key", 3);
          T(g, xa + len / 2, y - 14, `+${t.inc(i + 2)}`, { size: 22, anchor: "middle", fill: "key", weight: 600, opacity: t1 }); });
      }

      // 第 5 步：第 n 个的个数（左下）
      if (a4 > 0){ const o1 = sub(a4, 0, 0.5), o2 = sub(a4, 0.4, 1), X = 240;
        if (ty === "tridot"){
          T(g, X, 372, "1 + 2 + 3 + … + `n`", { size: 22, anchor: "middle", fill: "ink", opacity: o1 });
          const gg = S(g, "g", { opacity: o2 }), wOf = (el, est) => { try { return el.getComputedTextLength() || est; } catch (e){ return est; } };
          const t1 = T(gg, 0, 440, "第 `n` 个：", { size: 28, fill: "key", weight: 600 }), wl = wOf(t1, tw("第 n 个：", 28));
          const fg = S(gg, "g", {}), fw = fracT(fg, 0, 430, "`n`(`n` + 1)", "2", { size: 28, fill: "key", weight: 600 });
          fg.setAttribute("transform", `translate(${wl + 4 + fw / 2} 0)`);
          const t3 = T(gg, wl + fw + 10, 440, "个", { size: 28, fill: "key", weight: 600 }), wu = wOf(t3, 28);
          gg.setAttribute("transform", `translate(${X - (wl + fw + 10 + wu) / 2} 0)`);
        } else {
          const seq = ty === "tri" ? "3 + 2(`n` − 1)" : ty === "sq" ? "4 + 3(`n` − 1)" : "4 条边 × 每边 `n` 个";
          T(g, X, 372, seq, { size: 22, anchor: "middle", fill: "ink", opacity: o1 });
          T(g, X, 432, `第 \`n\` 个：${t.rule} ${U}`, { size: 28, anchor: "middle", fill: "key", weight: 600, opacity: o2 });
        }
      }

      // 第 6 步：画出第 n 个验证（右下）
      if (a5 > 0){ const pg = sub(a5, 0, 0.8), shown = Math.min(c, Math.floor(pg * c + 1e-6));
        drawFig(g, ty, n, big, { prog: pg, sc: sb, r: Math.min(r1, sb * 0.24), w: Math.min(w1, Math.max(4, sb * 0.08)) });
        T(g, 695, 517, `第 ${n} 个：数一数 ${shown} ${U}`, { size: 21, anchor: "middle", weight: 600 });
        T(g, 695, 554, `${check}，相符`, { size: 22, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a5, 0.8, 1) });
      }
    }
  };
})());
