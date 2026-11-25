/* 锐角三角函数的定义 */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, lerp, num, geo, seg, dot, poly, fracT, angleMark, rightAngle, labelPt, pulse, arc } = JY;
  const BY = 430, PX = 560;                                       // 底边 y；右侧算式左端 x
  const fm = v => num(v, 2);
  const R3 = "√3", R2 = "√2";
  /* 特殊角：边长与精确值（frac: [分子, 分母] 或字符串） */
  const SPECIAL = {
    30: { c: 2, s: ["1", R3, "2"], s2: ["2", "2" + R3, "4"], sin: ["1", "2"], cos: [R3, "2"], tan: [R3, "3"], tanRaw: ["1", R3] },
    45: { c: Math.SQRT2, s: ["1", "1", R2], s2: ["2", "2", "2" + R2], sin: [R2, "2"], cos: [R2, "2"], tan: "1", sinRaw: ["1", R2], cosRaw: ["1", R2], tanRaw: ["1", "1"] },
    60: { c: 2, s: [R3, "1", "2"], s2: ["2" + R3, "2", "4"], sin: [R3, "2"], cos: ["1", "2"], tan: R3, tanRaw: [R3, "1"] } };
  function build(P){
    const al = P.alpha, sp = SPECIAL[al] || null, r = geo.rad(al), c = sp ? sp.c : 5, a = c * Math.sin(r), b = c * Math.cos(r);
    const al2 = al <= 60 ? al + 20 : al - 20, r2 = geo.rad(al2);
    const F = sp ? 2 : 1.5, sides = sp ? sp.s : [fm(a), fm(b), "5"], sides2 = sp ? sp.s2 : [fm(F * a), fm(F * b), "7.5"];
    // 画面：放大 2 倍的三角形和“斜边不变、角变了”的三角形都要放得下
    const Wm = Math.max(F * b, c * Math.cos(r2)), Hm = Math.max(F * a, c * Math.sin(r2));
    const u = Math.min(420 / Wm, 322 / Hm), x0 = 76 + (420 - Wm * u) / 2;
    const A = [x0, BY], C = [x0 + b * u, BY], B = [x0 + b * u, BY - a * u], C1 = [x0 + F * b * u, BY], B1 = [x0 + F * b * u, BY - F * a * u];
    const C2 = [x0 + c * Math.cos(r2) * u, BY], B2 = [C2[0], BY - c * Math.sin(r2) * u];
    const val = d => ({ sin: Math.sin(geo.rad(d)), cos: Math.cos(geo.rad(d)), tan: Math.tan(geo.rad(d)) });
    return { al, al2, sp, F, a, b, c, u, A, B, C, B1, C1, B2, C2, sides, sides2, v: val(al), v2: val(al2) };
  }
  /* 一行算式：parts 是字符串或 [分子, 分母]；y 是分数线位置；left=true 时从 x 起左对齐，否则以 x 为中心 */
  function eqn(g, x, y, parts, o = {}){
    const size = o.size || 22, gg = S(g, "g", { opacity: o.opacity }), inner = S(gg, "g", {}); let w0 = 0;
    parts.forEach((p, i) => {
      if (i) w0 += 7;
      const col = o.colors && o.colors[i] || o.fill;
      if (Array.isArray(p)){ const fg = S(inner, "g", {}); const w = fracT(fg, 0, y, p[0], p[1], { size: o.fsize || size, fill: col, weight: o.weight, halo: false }); fg.setAttribute("transform", `translate(${(w0 + w / 2).toFixed(1)},0)`); w0 += w; }
      else { const t = T(inner, w0, y + size * 0.35, p, { size, fill: col, weight: o.weight, halo: false }); let w = size * 0.55 * p.length; try { w = t.getComputedTextLength(); } catch (e) {} w0 += w; }
    });
    inner.setAttribute("transform", `translate(${(o.left ? x : x - w0 / 2).toFixed(1)},0)`);
  }
  /* sin / cos / tan 三行的内容 */
  function rows(d){
    const sp = d.sp, [aS, bS, cS] = d.sides, [a2, b2, c2] = d.sides2, val = (key, v) => {
      if (!sp) return ["≈ " + fm(v)];
      const raw = sp[key + "Raw"], ex = sp[key];
      return raw ? ["=", ex] : [];
    };
    const sub3 = (n1, d1, v1, v2) => sp ? [[n1, d1], "=", [v1, v2], "=", sp.__k] : [[n1, d1], "=", [v1, v2], "≈ "];
    void sub3;
    return [
      { f: "sin", name: ["对边", "斜边"], lt: ["`BC`", "`AB`"], num: sp && sp.sinRaw ? sp.sinRaw : [aS, cS], tail: sp ? val("sin") : ["≈ " + fm(d.v.sin)], big: ["`B`′`C`′", "`AB`′"], bnum: [a2, c2], key: "sin", cols: ["key", "ok"] },
      { f: "cos", name: ["邻边", "斜边"], lt: ["`AC`", "`AB`"], num: sp && sp.cosRaw ? sp.cosRaw : [bS, cS], tail: sp ? val("cos") : ["≈ " + fm(d.v.cos)], big: ["`AC`′", "`AB`′"], bnum: [b2, c2], key: "cos", cols: ["main", "ok"] },
      { f: "tan", name: ["对边", "邻边"], lt: ["`BC`", "`AC`"], num: sp && sp.tanRaw ? sp.tanRaw : [aS, bS], tail: sp ? val("tan") : ["≈ " + fm(d.v.tan)], big: ["`B`′`C`′", "`AC`′"], bnum: [a2, b2], key: "tan", cols: ["key", "main"] } ];
  }
  const exactStr = (sp, key) => { const e = sp[key]; return Array.isArray(e) ? e : e; };
  /* ∠A 度数写在哪：角大、邻边短时要写到对边外面去 */
  const lrA = d => { const r0 = (d.al < 25 ? 44 : 36) + 22, c = Math.cos(geo.rad(d.al / 2)); return r0 * c + 16 > d.b * d.u ? (d.b * d.u + 24) / c : r0; };
  const html = e => Array.isArray(e) ? JY.fracH(e[0], e[1]) : e;

  return {
    id: "math-trig-definition", subject: "数学", module: "锐角三角函数", title: "锐角三角函数的定义",
    desc: "给出锐角 α，画直角三角形，标出对边、邻边、斜边，依次定义 sin A、cos A、tan A，放大三角形说明比值不变，比较角变大时三个值的变化，最后列出 30°、45°、60° 的特殊值。α 取 30、45、60 时写精确值。",
    kps: ["正弦、余弦、正切的定义", "锐角三角函数值只与角的大小有关", "锐角三角函数的增减性", "特殊角的三角函数值"],
    params: [ { key: "alpha", label: "∠A（α）", min: 10, max: 80, step: 1, unit: "°" } ],
    presets: [
      { name: "∠A = 40°", p: { alpha: 40 } },
      { name: "30° 角", p: { alpha: 30 } },
      { name: "45° 角", p: { alpha: 45 } },
      { name: "60° 角", p: { alpha: 60 } },
      { name: "很小的角 12°", p: { alpha: 12 } },
      { name: "很大的角 78°", p: { alpha: 78 } } ],
    stepNames: ["对边邻边斜边", "正弦", "余弦和正切", "放大比值不变", "角变大时", "特殊角"],
    caption(P, s){
      const d = build(P), i = x => `<i>${x}</i>`, F = JY.fracH, A = i("A"), sp = d.sp;
      const show = key => sp ? html(exactStr(sp, key)) : "≈ " + fm(d.v[key]);
      const eqv = key => sp ? "= " + show(key) : show(key);
      switch (s){
        case 0: return `Rt△${i("ABC")} 中，∠${i("C")} = 90°，∠${A} = ${d.al}°。${i("BC")} 是 ∠${A} 的<b>对边</b>，${i("AC")} 是 ∠${A} 的<b>邻边</b>，${i("AB")} 是<b>斜边</b>。`;
        case 1: return `∠${A} 的对边与斜边的比叫做 ∠${A} 的<b>正弦</b>，记作 sin ${A}，即 sin ${A} = ${F("∠" + A + " 的对边", "斜边")} ${eqv("sin")}。`;
        case 2: return `邻边与斜边的比叫<b>余弦</b>：cos ${A} ${eqv("cos")}；对边与邻边的比叫<b>正切</b>：tan ${A} ${eqv("tan")}。`;
        case 3: return `把三角形放大到原来的 ${d.F === 2 ? 2 : 1.5} 倍，各边都变了，∠${A} 没变，三个比值也<b>都不变</b>：它们只由 ∠${A} 的大小决定。`;
        case 4: { const up = d.al2 > d.al, lo = Math.min(d.al, d.al2), hi = Math.max(d.al, d.al2);
          return `斜边不变，∠${A} 从 ${d.al}° ${up ? "增大" : "减小"}到 ${d.al2}°。比较 ${lo}° 和 ${hi}°：<b>角越大，sin ${A}、tan ${A} 越大，cos ${A} 越小</b>。`; }
        default: return sp ? `30°、45°、60° 的三角函数值要记熟。本题 ∠${A} = ${d.al}°：sin ${A} = ${show("sin")}，cos ${A} = ${show("cos")}，tan ${A} = ${show("tan")}。`
          : `30°、45°、60° 的三角函数值要记熟。${d.al}° 不是特殊角，它的三角函数值用计算器求。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), { A, B, C, B1, C1, B2, C2 } = d, nm = n => "`" + n + "`";
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "锐角三角函数", { size: 27, fill: "main", weight: 600, halo: false });
      const up = d.al2 > d.al;

      // 第 4 步：放大 2 倍（第 5 步淡出）
      const big = a3 * (1 - sub(a4, 0, 0.35));
      if (big > 0){
        const t = ease(sub(a3, 0, 0.6));
        const Bt = geo.lerp(B, B1, t), Ct = geo.lerp(C, C1, t);
        seg(g, A, Ct, { color: "main", width: 2.4, opacity: big });
        seg(g, A, Bt, { color: "ok", width: 2.4, opacity: big });
        seg(g, Bt, Ct, { color: "key", width: 2.4, opacity: big });
        const lo = big * sub(a3, 0.6, 1);
        rightAngle(g, A, C1, B1, { opacity: lo });
        labelPt(g, B1, nm("B") + "′", { dir: [0.4, -1], dist: 18, opacity: lo });
        labelPt(g, C1, nm("C") + "′", { dir: [0.3, 1], dist: 22, opacity: lo });
        dot(g, B1, { r: 4, opacity: lo }); dot(g, C1, { r: 4, opacity: lo });
      }
      // 第 5 步：斜边不变，角变了
      if (a4 > 0){
        const t = ease(sub(a4, 0.2, 0.8)), ang = geo.rad(lerp(d.al, d.al2, t)), cu = d.c * d.u;
        const Bm = [A[0] + cu * Math.cos(ang), BY - cu * Math.sin(ang)], Cm = [Bm[0], BY];
        const ao = sub(a4, 0.1, 0.3);
        arc(g, A, cu, -Math.max(d.al, d.al2), -Math.min(d.al, d.al2), { color: "aux", width: 2, dash: "6 6", opacity: ao });
        poly(g, [A, Bm, Cm], { stroke: "alt", width: 2.6, opacity: ao });
        if (t >= 1){ rightAngle(g, A, C2, B2, { color: "alt", opacity: sub(a4, 0.8, 1) }); dot(g, B2, { r: 4, color: "alt" }); }
        const r2 = Math.max(66, lrA(d) + 8);
        angleMark(g, Cm[0] > A[0] + 2 ? Cm : [A[0] + 10, BY], A, Bm, { r: r2, color: "alt", label: t >= 1 ? d.al2 + "°" : null, labelR: r2 + 24, opacity: ao });
      }

      // 第 1 步：Rt△ABC，三条边按名字着色
      seg(g, A, C, { color: "main", width: 3.4, progress: ease(sub(a0, 0, 0.3)) });
      seg(g, C, B, { color: "key", width: 3.4, progress: ease(sub(a0, 0.25, 0.5)) });
      seg(g, A, B, { color: "ok", width: 3.4, progress: ease(sub(a0, 0.45, 0.75)) });
      const op = sub(a0, 0.6, 1);
      rightAngle(g, A, C, B, { opacity: op });
      angleMark(g, C, A, B, { r: d.al < 25 ? 44 : 36, color: "alt", fill: "altS", label: d.al + "°", labelR: lrA(d), progress: sub(a0, 0.6, 1) });
      // 点名
      const bis = geo.rad(135 + d.al / 2);
      labelPt(g, A, nm("A"), { dir: [-1, 0.6], dist: 18, opacity: op });
      labelPt(g, C, nm("C"), { dir: [0.3, 1], dist: 22, opacity: op });
      labelPt(g, B, nm("B"), { dir: [Math.cos(bis), -Math.sin(bis)], dist: 18, opacity: op });
      // 边的名字与长度
      const [aS, bS, cS] = d.sides, lab = (txt, x, y, col, anchor, o) => T(g, x, y, txt, { size: 19, fill: col, anchor, weight: 600, opacity: o });
      const hideOpp = !up ? sub(a4, 0, 0.3) : 0, hideHyp = up ? sub(a4, 0, 0.3) : 0;
      const roomOpp = (C1[0] - C[0]) > 70;
      lab(`对边 ${aS}`, C[0] + 10, (B[1] + C[1]) / 2 + 7, "key", "start", op * (1 - hideOpp) * (roomOpp ? 1 : 1 - sub(a3, 0, 0.3)));
      lab(`邻边 ${bS}`, (A[0] + C[0]) / 2, BY + 50, "main", "middle", op);
      const mAB = geo.mid(A, B), n = [-Math.sin(geo.rad(d.al)), -Math.cos(geo.rad(d.al))], endA = n[0] < -0.45;
      lab(`斜边 ${cS}`, mAB[0] + n[0] * (endA ? 12 : 18), mAB[1] + n[1] * (endA ? 12 : 18) + 7, "ok", endA ? "end" : "middle", op * (1 - hideHyp));
      [A, B, C].forEach(p => dot(g, p, { r: 4, opacity: op }));

      // 右侧：定义式
      const R = rows(d), ys = [104, 206, 308];
      R.forEach((r, j) => {
        const o = j === 0 ? sub(a1, 0, 0.6) : sub(a2, (j - 1) * 0.45, (j - 1) * 0.45 + 0.55);
        if (o <= 0) return;
        const parts = [r.f + " `A` =", r.name, "=", r.lt, "=", r.num, ...r.tail];
        const cols = [null, "key", null, null, null, null, "key", "key"];
        if (r.key !== "sin") cols[1] = "key";
        eqn(g, PX, ys[j], parts, { size: 22, fsize: 20, left: true, opacity: o, colors: cols.map((c, i) => i === 1 ? null : c) });
        // 放大后同一个比值
        const ob = sub(a3, 0.5 + j * 0.15, 0.8 + j * 0.15);
        if (ob > 0){
          const tail = d.sp ? (d.sp[r.key + "Raw"] || ["1", "1"]) && ["=", d.sp[r.key]] : ["≈ " + fm(d.v[r.key])];
          eqn(g, PX + 18, ys[j] + 50, ["放大后", r.big, "=", r.bnum, ...tail], { size: 17, fsize: 16, left: true, fill: "aux", opacity: ob });
        }
      });

      // 第 5 步：比较表
      const cmp = a4 * (1 - sub(a5, 0, 0.35));
      if (cmp > 0){
        const lo = Math.min(d.al, d.al2), hi = Math.max(d.al, d.al2), vl = d.al < d.al2 ? d.v : d.v2, vh = d.al < d.al2 ? d.v2 : d.v;
        const xs = [610, 700, 790, 880], gg = S(g, "g", { opacity: cmp * sub(a4, 0.5, 1) });
        S(gg, "rect", { x: 566, y: 396, width: 364, height: 158, rx: 10, fill: "soft" });
        ["∠`A`", "sin `A`", "cos `A`", "tan `A`"].forEach((h, i) => T(gg, xs[i], 426, h, { size: 19, anchor: "middle", fill: "aux", halo: false }));
        [[lo, vl], [hi, vh]].forEach(([an, v], r) => { const y = 462 + r * 34, c = an === d.al ? "ink" : "alt";
          T(gg, xs[0], y, an + "°", { size: 19, anchor: "middle", fill: c, halo: false });
          ["sin", "cos", "tan"].forEach((f, i) => T(gg, xs[i + 1], y, fm(v[f]), { size: 19, anchor: "middle", fill: c, halo: false })); });
        T(gg, xs[0], 532, "角变大", { size: 17, anchor: "middle", fill: "key", halo: false });
        ["变大 ↑", "变小 ↓", "变大 ↑"].forEach((t, i) => T(gg, xs[i + 1], 532, t, { size: 17, anchor: "middle", fill: "key", weight: 600, halo: false }));
      }
      // 第 6 步：特殊角表
      if (a5 > 0){
        const gg = S(g, "g", { opacity: sub(a5, 0.3, 0.9) }), xs = [606, 702, 794, 886];
        S(gg, "rect", { x: 566, y: 384, width: 364, height: 196, rx: 10, fill: "soft" });
        const ci = { 30: 1, 45: 2, 60: 3 }[d.al];
        if (ci) S(gg, "rect", { x: xs[ci] - 40, y: 390, width: 80, height: 184, rx: 8, fill: "keyS" });
        ["30°", "45°", "60°"].forEach((h, i) => T(gg, xs[i + 1], 414, h, { size: 19, anchor: "middle", weight: 600, fill: ci === i + 1 ? "key" : "ink", halo: false }));
        const tab = { sin: [["1", "2"], [R2, "2"], [R3, "2"]], cos: [[R3, "2"], [R2, "2"], ["1", "2"]], tan: [[R3, "3"], "1", R3] };
        ["sin", "cos", "tan"].forEach((f, r) => { const y = 452 + r * 50;
          T(gg, xs[0], y + 7, f + " `α`", { size: 19, anchor: "middle", fill: "aux", halo: false });
          tab[f].forEach((v, i) => { if (Array.isArray(v)) fracT(gg, xs[i + 1], y, v[0], v[1], { size: 18, halo: false }); else T(gg, xs[i + 1], y + 7, v, { size: 19, anchor: "middle", halo: false }); }); });
        if (s === 5 && ci) pulse(g, A, sub(a5, 0.3, 1), "key", 8);
      }
    }
  };
})());
