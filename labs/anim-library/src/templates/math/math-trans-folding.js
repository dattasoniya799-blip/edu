/* 折叠问题：矩形沿折痕翻折，折叠前后全等，设未知数用勾股定理求线段长 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, rat, fracH, geo, seg, poly, dot, angleMark, rightAngle, tick, labelPt, pulse, fitPoints, card } = JY;
  const TYPES = ["diag", "edge", "diagpt"], NAMES = ["沿对角线折", "顶点折到对边上", "顶点折到对角线上"];

  /* 数的写法：有限小数直接写，简单分数写成 a/b，算不尽的写近似值（ex=false） */
  function V(v){
    const r = rat(v, 60);
    if (r){ let d = r.d; while (d % 2 === 0) d /= 2; while (d % 5 === 0) d /= 5;
      if (d === 1){ const s = num(v, 6); return { s, h: s, ex: true }; }
      const sg = r.n < 0 ? "−" : ""; return { s: sg + Math.abs(r.n) + "/" + r.d, h: sg + fracH(Math.abs(r.n), r.d), ex: true, frac: true }; }
    const s = num(v, 2); return { s, h: s, ex: false };
  }
  const eq = v => (v.ex ? " = " : " ≈ ") + v.s, eqh = v => (v.ex ? " = " : " ≈ ") + v.h;
  const sq = v => (v.frac ? "(" + v.s + ")" : v.s) + "^{2}";
  const H = s => String(s).replace(/`([^`]*)`/g, "<i>$1</i>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");
  const textW = (s, size) => { let w = 0; for (const ch of String(s).replace(/[`{}_^]/g, "")) w += ch.charCodeAt(0) >= 0x2e80 ? 1 : 0.56; return w * size; };

  /* 点 p 处，几条线把周围分成几块，标注写在最大的空隙中间 */
  function freeDir(p, nb){
    const angs = nb.filter(q => geo.dist(p, q) > 1).map(q => Math.atan2(q[1] - p[1], q[0] - p[0])).sort((a, b) => a - b);
    if (!angs.length) return { d: [0, -1], gap: 7 };
    let best = -1, at = 0;
    angs.forEach((a, i) => { const b = i + 1 < angs.length ? angs[i + 1] : angs[0] + 2 * Math.PI; if (b - a > best){ best = b - a; at = (a + b) / 2; } });
    return { d: [Math.cos(at), Math.sin(at)], gap: best };
  }
  /* 线段标注：写在背离 away 点的一侧；线段太短写不下就不写 */
  function segLab(g, a, b, text, away, o = {}){
    const size = o.size || 18, w = textW(text, size);
    if (geo.dist(a, b) < w + 30) return;
    const m = geo.mid(a, b), u = geo.unit(geo.sub(b, a)); let n = [-u[1], u[0]];
    if (geo.dot(n, geo.sub(away, m)) > 0) n = [-n[0], -n[1]];
    const ext = Math.abs(n[0]) * w / 2 + Math.abs(n[1]) * size * 0.45, d = (o.dist || 15) + ext;
    T(g, m[0] + n[0] * d, m[1] + n[1] * d + size * 0.35, text, { size, anchor: "middle", fill: o.fill || "ink", opacity: o.opacity, weight: o.weight });
  }

  function build(P){
    const L = P.len, w = P.wid, t = P.fold, Ls = num(L), ws = num(w);
    const m = { A: [0, w], B: [0, 0], C: [L, 0], D: [L, w] };
    let c;
    if (t === "diag"){
      const x = (L * L + w * w) / (2 * L), xv = V(x), ae = V(L - x);
      m.F = geo.reflect(m.C, m.B, m.D); m.E = [L - x, w];
      c = { crease: ["B", "D"], flap: ["B", "C", "D"], fixed: ["A", "B", "D"], mover: "C", Fname: "`C`′", Eat: 2,
        solid: [["A", "B"], ["A", "D"]], dashed: [["B", "C"], ["C", "D"]], lenSide: "bottom",
        nb: { A: "BD", B: "ACDF", C: "BD", D: "ACBF", F: "BD", E: "ADBF" },
        ticks: [["E", "B", 1, "key"], ["E", "D", 1, "key"]], angles: [["C", "B", "D"], ["D", "B", "F"], ["A", "D", "B"]], right3: ["B", "F", "D"],
        rt: [["A", "B", "E"]], right4: [["B", "A", "E"]], ans: ["D", "E"],
        segs: [["D", "E", "`x`", "F"], ["B", "E", "`x`", "A"], ["A", "E", Ls + " − `x`", "B"]],
        lines3: ["折叠前后 △`BC`′`D` ≌ △`BCD`", "∴ ∠`C`′`BD` = ∠`CBD`", "∵ `AD` ∥ `BC`，∴ ∠`ADB` = ∠`CBD`", { t: "∴ ∠`EBD` = ∠`EDB`，`EB` = `ED`", c: "key" }],
        lines4: ["设 `DE` = `x`，则 `BE` = `DE` = `x`，", "`AE` = " + Ls + " − `x`。在 Rt△`ABE` 中，", "`AE`^{2} + `AB`^{2} = `BE`^{2}", { t: `(${Ls} − \`x\`)^{2} + ${ws}^{2} = \`x\`^{2}`, c: "main" }],
        lines5: ["解得 `x`" + eq(xv), "∴ `DE`" + eq(xv) + "，`AE`" + eq(ae)],
        cap: [`矩形 <i>ABCD</i> 中，<i>AB</i> = ${ws}，<i>BC</i> = ${Ls}。把它沿对角线 <i>BD</i> 折叠。`,
          `折痕就是对角线 <i>BD</i>。折痕是对称轴，翻过去的部分和原来的位置关于它对称。`,
          `把 △<i>BCD</i> 沿 <i>BD</i> 翻折，点 <i>C</i> 落到 <i>C</i>′ 处，<i>BC</i>′ 与 <i>AD</i> 交于点 <i>E</i>。`,
          `折叠前后全等：∠<i>C</i>′<i>BD</i> = ∠<i>CBD</i>。又 <i>AD</i> ∥ <i>BC</i>，得 ∠<i>EBD</i> = ∠<i>EDB</i>，所以 <b><i>EB</i> = <i>ED</i></b>。`,
          `设 <i>DE</i> = <i>x</i>，则 <i>BE</i> = <i>x</i>，<i>AE</i> = ${Ls} − <i>x</i>。在 Rt△<i>ABE</i> 中用勾股定理列方程。`,
          `解方程 (${Ls} − <i>x</i>)<sup>2</sup> + ${ws}<sup>2</sup> = <i>x</i><sup>2</sup>，得 <b><i>DE</i>${eqh(xv)}</b>，<i>AE</i>${eqh(ae)}。`] };
    } else if (t === "edge"){
      const bf = Math.sqrt(L * L - w * w), fc = L - bf, x = (w * w - fc * fc) / (2 * w), bfv = V(bf), fcv = V(fc), xv = V(x), efv = V(w - x);
      m.F = [bf, 0]; m.E = [L, x];
      c = { crease: ["A", "E"], flap: ["A", "D", "E"], fixed: ["A", "B", "C", "E"], mover: "D", Fname: "`F`", Eat: 1,
        solid: [["A", "B"], ["B", "C"], ["C", "E"]], dashed: [["A", "D"], ["D", "E"]], lenSide: "top",
        nb: { A: "BDEF", B: "ACF", C: "BE", D: "AE", E: "CDAF", F: "BCAE" },
        ticks: [["A", "D", 1, "main"], ["A", "F", 1, "main"], ["E", "D", 2, "main"], ["E", "F", 2, "main"]], angles: [], right3: ["A", "F", "E"],
        rt: [["A", "B", "F"], ["E", "C", "F"]], right4: [["A", "B", "F"], ["E", "C", "F"]], ans: ["C", "E"],
        segs: [["C", "E", "`x`", "A"], ["E", "F", ws + " − `x`", "C"]],
        lines3: ["折叠前后 △`AFE` ≌ △`ADE`", "∴ `AF` = `AD` = " + Ls + "，`EF` = `ED`，", "∠`AFE` = ∠`D` = 90°"],
        lines4: ["在 Rt△`ABF` 中，", "`BF` = √(`AF`^{2} − `AB`^{2})" + eq(bfv), "∴ `FC` = `BC` − `BF`" + eq(fcv), "设 `CE` = `x`，则 `EF` = `ED` = " + ws + " − `x`。", "在 Rt△`ECF` 中，`CE`^{2} + `FC`^{2} = `EF`^{2}",
          { t: fcv.ex ? `\`x\`^{2} + ${sq(fcv)} = (${ws} − \`x\`)^{2}` : `\`x\`^{2} + \`FC\`^{2} = (${ws} − \`x\`)^{2}`, c: "main" }],
        lines5: ["解得 `x`" + eq(xv), "∴ `CE`" + eq(xv) + "，`EF` = `DE`" + eq(efv)],
        cap: [`矩形 <i>ABCD</i> 中，<i>AB</i> = ${ws}，<i>BC</i> = ${Ls}。沿 <i>AE</i> 折叠，使点 <i>D</i> 落在 <i>BC</i> 边上。`,
          `折痕 <i>AE</i> 的端点 <i>E</i> 在 <i>CD</i> 上。折痕是对称轴，点 <i>D</i> 和它的落点关于 <i>AE</i> 对称。`,
          `把 △<i>ADE</i> 沿 <i>AE</i> 翻折，点 <i>D</i> 落在 <i>BC</i> 边上的点 <i>F</i> 处。`,
          `折叠前后 △<i>AFE</i> ≌ △<i>ADE</i>：<b><i>AF</i> = <i>AD</i> = ${Ls}，<i>EF</i> = <i>ED</i></b>，∠<i>AFE</i> = ∠<i>D</i> = 90°。`,
          `先在 Rt△<i>ABF</i> 中求出 <i>BF</i>${eqh(bfv)}，<i>FC</i>${eqh(fcv)}；再设 <i>CE</i> = <i>x</i>，在 Rt△<i>ECF</i> 中列方程。`,
          `解方程 <i>x</i><sup>2</sup> + <i>FC</i><sup>2</sup> = (${ws} − <i>x</i>)<sup>2</sup>，得 <b><i>CE</i>${eqh(xv)}</b>，<i>EF</i> = <i>DE</i>${eqh(efv)}。`] };
    } else {
      const ac = Math.sqrt(L * L + w * w), fc = ac - w, x = (L * L - fc * fc) / (2 * L), acv = V(ac), fcv = V(fc), xv = V(x);
      m.F = geo.lerp(m.A, m.C, w / ac); m.E = [x, 0];
      c = { crease: ["A", "E"], flap: ["A", "B", "E"], fixed: ["A", "E", "C", "D"], mover: "B", Fname: "`F`", Eat: 1, diagAC: true,
        solid: [["A", "D"], ["D", "C"], ["C", "E"]], dashed: [["A", "B"], ["B", "E"]], lenSide: "top",
        nb: { A: "BDEC", B: "AE", C: "DEA", D: "AC", E: "BCAF", F: "ACE" },
        ticks: [["A", "B", 1, "main"], ["A", "F", 1, "main"], ["E", "B", 2, "main"], ["E", "F", 2, "main"]], angles: [], right3: ["A", "F", "E"],
        rt: [["E", "F", "C"]], right4: [["E", "F", "C"]], ans: ["B", "E"],
        segs: [["B", "E", "`x`", "A"], ["E", "F", "`x`", "C"], ["E", "C", Ls + " − `x`", "A"]],
        lines3: ["折叠前后 △`AFE` ≌ △`ABE`", "∴ `AF` = `AB` = " + ws + "，`EF` = `EB`，", "∠`AFE` = ∠`B` = 90°，∴ ∠`EFC` = 90°"],
        lines4: ["`AC` = √(`AB`^{2} + `BC`^{2})" + eq(acv), "∴ `FC` = `AC` − `AF`" + eq(fcv), "设 `BE` = `x`，则 `EF` = `x`，", "`EC` = " + Ls + " − `x`。在 Rt△`EFC` 中，", "`EF`^{2} + `FC`^{2} = `EC`^{2}",
          { t: fcv.ex ? `\`x\`^{2} + ${sq(fcv)} = (${Ls} − \`x\`)^{2}` : `\`x\`^{2} + \`FC\`^{2} = (${Ls} − \`x\`)^{2}`, c: "main" }],
        lines5: ["解得 `x`" + eq(xv), "∴ `BE`" + eq(xv)],
        cap: [`矩形 <i>ABCD</i> 中，<i>AB</i> = ${ws}，<i>BC</i> = ${Ls}，连接对角线 <i>AC</i>。沿 <i>AE</i> 折叠，使点 <i>B</i> 落在 <i>AC</i> 上。`,
          `折痕 <i>AE</i> 的端点 <i>E</i> 在 <i>BC</i> 上。折痕是对称轴，点 <i>B</i> 和它的落点关于 <i>AE</i> 对称。`,
          `把 △<i>ABE</i> 沿 <i>AE</i> 翻折，点 <i>B</i> 落在对角线 <i>AC</i> 上的点 <i>F</i> 处。`,
          `折叠前后 △<i>AFE</i> ≌ △<i>ABE</i>：<b><i>AF</i> = <i>AB</i> = ${ws}，<i>EF</i> = <i>EB</i></b>，∠<i>AFE</i> = ∠<i>B</i> = 90°。`,
          `<i>AC</i>${eqh(acv)}，<i>FC</i>${eqh(fcv)}。设 <i>BE</i> = <i>x</i>，则 <i>EF</i> = <i>x</i>，<i>EC</i> = ${Ls} − <i>x</i>，在 Rt△<i>EFC</i> 中列方程。`,
          `解方程 <i>x</i><sup>2</sup> + <i>FC</i><sup>2</sup> = (${Ls} − <i>x</i>)<sup>2</sup>，得 <b><i>BE</i>${eqh(xv)}</b>。`] };
    }
    const keys = Object.keys(m), f = fitPoints(keys.map(k => m[k]), [80, 100, 535, 525], { maxU: 90 });
    const Q = {}; keys.forEach(k => { Q[k] = f.P(m[k]); });
    c.Q = Q; c.G = geo.centroid([Q.A, Q.B, Q.C, Q.D]);
    c.lines = [];
    c.lines3.forEach(x => c.lines.push({ ...(typeof x === "string" ? { t: x } : x), st: 3 }));
    c.lines4.forEach(x => c.lines.push({ ...(typeof x === "string" ? { t: x } : x), st: 4 }));
    c.lines5.forEach(x => c.lines.push({ ...(typeof x === "string" ? { t: x } : x), st: 5, c: "key", wt: 600 }));
    return c;
  }

  return {
    id: "math-trans-folding", subject: "数学", module: "图形变换", title: "矩形的折叠问题",
    desc: "给出矩形两边长和折法（沿对角线折 / 把顶点折到对边上 / 把顶点折到对角线上），画出翻折过程，用折叠前后全等找等量，设未知数在直角三角形里用勾股定理求线段长。",
    kps: ["轴对称（翻折）的性质", "折叠前后图形全等", "勾股定理与方程思想", "矩形中的折叠问题"],
    params: [
      { key: "fold", label: "折法", values: TYPES, names: NAMES },
      { key: "len", label: "BC 的长", min: 4, max: 12, step: 1 },
      { key: "wid", label: "AB 的长", min: 3, max: 9, step: 1 } ],
    presets: [
      { name: "沿对角线折", p: { fold: "diag", len: 8, wid: 4 } },
      { name: "顶点折到对边上", p: { fold: "edge", len: 10, wid: 8 } },
      { name: "顶点折到对角线上", p: { fold: "diagpt", len: 4, wid: 3 } },
      { name: "折到对角线（6 和 8）", p: { fold: "diagpt", len: 8, wid: 6 } },
      { name: "沿对角线折（接近正方形）", p: { fold: "diag", len: 10, wid: 9 } },
      { name: "填错的例子（宽不小于长）", p: { fold: "edge", len: 6, wid: 6 }, bad: true } ],
    validate(P){
      if (P.fold !== "diagpt" && P.len - P.wid < 1 - 1e-9)
        return `${NAMES[TYPES.indexOf(P.fold)]}时，AB（${num(P.wid)}）必须比 BC（${num(P.len)}）至少小 1，否则折过去的点落不到矩形边上。请减小 wid 或增大 len。`;
      if (P.fold === "edge" && P.wid < P.len / 2 - 1e-9)
        return `把顶点折到对边上时，AB（${num(P.wid)}）至少要是 BC（${num(P.len)}）的一半，否则落点 F 紧挨着 C，图挤成一团。请增大 wid 或减小 len。`;
      return null;
    },
    stepNames: ["矩形", "折痕", "翻折过去", "折叠前后全等", "设未知数列方程", "解出结果"],
    dur: [1400, 1200, 2200, 1700, 1800, 1400],
    caption(P, s){ return build(P).cap[s]; },
    draw(g, P, s, k){
      const c = build(P), Q = c.Q, G = c.G;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "折叠问题 · " + NAMES[TYPES.indexOf(P.fold)], { size: 27, fill: "main", weight: 600, halo: false });
      const pts = ks => ks.split ? ks.split("").map(x => Q[x]) : ks.map(x => Q[x]);

      // 纸：折之前是整张矩形，开始折以后是不动的部分
      if (a2 <= 0) poly(g, pts("ABCD"), { fill: "soft", stroke: "none", opacity: sub(a0, 0.6, 1) });
      else poly(g, pts(c.fixed), { fill: "soft", stroke: "none" });
      // 第 5 步：直角三角形涂色
      if (a4 > 0) c.rt.forEach((tri, i) => poly(g, pts(tri), { fill: i === c.rt.length - 1 ? "keyS" : "okS", stroke: "none", opacity: sub(a4, i * 0.3, i * 0.3 + 0.4) }));
      // 矩形的边
      if (a2 <= 0){
        [["B", "C"], ["C", "D"], ["D", "A"], ["A", "B"]].forEach(([p, q], i) => seg(g, Q[p], Q[q], { progress: ease(sub(a0, i * 0.15, i * 0.15 + 0.2)) }));
      } else {
        c.dashed.forEach(([p, q]) => seg(g, Q[p], Q[q], { color: "aux", width: 2.2, dash: true }));
      }
      if (c.diagAC) seg(g, Q.A, Q.C, { width: 2, progress: ease(sub(a0, 0.65, 0.95)) });

      // 翻折：翻过去的部分到折痕的垂直距离按 cos 变化，看起来是绕折痕翻过去
      const c1 = Q[c.crease[0]], c2 = Q[c.crease[1]];
      if (a2 > 0){
        const tf = ease(sub(a2, 0.05, 0.85)), cs = Math.cos(Math.PI * tf);
        const fl = c.flap.map(x => { const p = Q[x], ft = geo.foot(p, c1, c2); return geo.add(ft, geo.mul(geo.sub(p, ft), cs)); });
        poly(g, fl, { fill: cs > 0 ? "soft" : "mainS", stroke: "main", width: 2.6 });
        c.solid.forEach(([p, q]) => seg(g, Q[p], Q[q]));      // 纸的边压在翻过来的部分上面，题图里线都要看得见
      }
      // 折痕
      if (a1 > 0) seg(g, c1, c2, { color: "key", width: 2.8, progress: ease(sub(a1, 0, 0.8)) });

      // 第 4 步：相等的线段和角
      if (a3 > 0){
        const n = c.ticks.length;
        c.ticks.forEach(([p, q, m, col], i) => tick(g, Q[p], Q[q], m, { color: col, opacity: sub(a3, 0.1 + i * 0.4 / n, 0.3 + i * 0.4 / n) }));
        c.angles.forEach(([p, o, q], i) => angleMark(g, Q[p], Q[o], Q[q], { r: 40, color: "ok", fill: "okS", progress: sub(a3, i * 0.2, i * 0.2 + 0.4) }));
        const [p, o, q] = c.right3; rightAngle(g, Q[p], Q[o], Q[q], { opacity: sub(a3, 0.6, 0.9) });
      }
      if (a4 > 0){
        c.right4.forEach(([p, o, q], i) => rightAngle(g, Q[p], Q[o], Q[q], { color: "key", opacity: sub(a4, i * 0.3, i * 0.3 + 0.4) }));
        c.segs.forEach(([p, q, t, aw], i) => segLab(g, Q[p], Q[q], t, Q[aw], { fill: "key", opacity: sub(a4, 0.4 + i * 0.15, 0.6 + i * 0.15) }));
      }
      // 第 6 步：答案所在的线段
      if (a5 > 0){
        const [p, q] = c.ans; seg(g, Q[p], Q[q], { color: "key", width: 5, progress: ease(sub(a5, 0, 0.6)) });
        if (s === 5) pulse(g, geo.mid(Q[p], Q[q]), sub(a5, 0.4, 1), "key", 10);
      }

      // 点和标注
      const show = { A: a0, B: a0, C: a0, D: a0, E: c.Eat === 1 ? sub(a1, 0.6, 1) : sub(a2, 0.85, 1), F: sub(a2, 0.85, 1) };
      Object.keys(show).forEach(x => {
        if (show[x] <= 0) return;
        dot(g, Q[x], { r: 4, opacity: show[x] });
        const fd = freeDir(Q[x], c.nb[x].split("").map(y => Q[y]));
        labelPt(g, Q[x], x === "F" ? c.Fname : "`" + x + "`", { dir: fd.d, dist: fd.gap < 1.7 ? 24 : 19, opacity: show[x] });
      });
      if (s === 2) pulse(g, Q.F, sub(a2, 0.85, 1), "key", 8);
      // 边长
      const la = sub(a0, 0.7, 1), mAB = geo.mid(Q.A, Q.B);
      T(g, mAB[0] - 14, mAB[1] + 7, num(P.wid), { size: 19, anchor: "end", opacity: la });
      if (c.lenSide === "bottom"){ const mb = geo.mid(Q.B, Q.C); T(g, mb[0], mb[1] + 30, num(P.len), { size: 19, anchor: "middle", opacity: la }); }
      else { const mt = geo.mid(Q.A, Q.D); T(g, mt[0], mt[1] - 14, num(P.len), { size: 19, anchor: "middle", opacity: la }); }

      // 右侧板书
      if (a3 > 0){
        const n = c.lines.length, X = 572, Y = 92, LH = 31;
        card(g, X, Y, 368, 22 + n * LH, { opacity: Math.min(1, a3 * 3) });
        c.lines.forEach((ln, i) => {
          const av = vis(s, k, ln.st); if (av <= 0) return;
          const same = c.lines.filter(z => z.st === ln.st), j = same.indexOf(ln), m = same.length;
          T(g, X + 14, Y + 34 + i * LH, ln.t, { size: 19, fill: ln.c || "ink", weight: ln.wt, halo: false, opacity: sub(av, j / (m + 1), (j + 1.5) / (m + 1)) });
        });
      }
    }
  };
})());
