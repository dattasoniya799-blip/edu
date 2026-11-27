/* 全等三角形的判定：SSS / SAS / ASA / AAS / HL，以及“边边角”反例 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, geo, seg, poly, dot, arc, angleMark, rightAngle, tick, labelPt, pulse } = JY;

  const NAMES = { SSS: "边边边", SAS: "边角边", ASA: "角边角", AAS: "角角边", HL: "斜边、直角边", SSA: "边边角" };
  /* 每种方法的三个条件：["s", 边, 几道短线] / ["a", 角] / ["r", 直角] */
  const CONDS = {
    SSS: [["s", "AB", 1], ["s", "BC", 2], ["s", "CA", 3]],
    SAS: [["s", "AB", 1], ["a", "B"], ["s", "BC", 2]],
    ASA: [["a", "B"], ["s", "BC", 2], ["a", "C"]],
    AAS: [["a", "B"], ["a", "C"], ["s", "AB", 1]],
    HL:  [["r", "C"], ["s", "AB", 1], ["s", "BC", 2]],
    SSA: [["s", "AB", 1], ["s", "CA", 3], ["a", "B"]] };
  const RULE = {
    SSS: "三边分别相等的两个三角形全等（“边边边”或“SSS”）",
    SAS: "两边和它们的夹角分别相等的两个三角形全等（“边角边”或“SAS”）",
    ASA: "两角和它们的夹边分别相等的两个三角形全等（“角边角”或“ASA”）",
    AAS: "两角分别相等且其中一组等角的对边相等的两个三角形全等（“角角边”或“AAS”）",
    HL: "斜边和一条直角边分别相等的两个直角三角形全等（“斜边、直角边”或“HL”）" };

  const pr = s => s.split("").map(c => "`" + c + "`′").join("");            // A′B′ 这样的带撇记号（舞台）
  const prH = s => s.split("").map(c => "<i>" + c + "</i>′").join("");       // 同上（讲解文字）
  const it = s => "`" + s + "`", itH = s => "<i>" + s + "</i>";
  const condT = (c, P) => c[0] === "s" ? `${it(c[1])} = ${pr(c[1])}` : c[0] === "a" ? `∠${it(c[1])} = ∠${pr(c[1])} = ${num(c[1] === "B" ? P.angB : P.angC)}°` : `∠${it(c[1])} = ∠${pr(c[1])} = 90°`;
  const condH = (c, P) => c[0] === "s" ? `${itH(c[1])} = ${prH(c[1])}` : c[0] === "a" ? `∠${itH(c[1])} = ∠${prH(c[1])} = ${num(c[1] === "B" ? P.angB : P.angC)}°` : `∠${itH(c[1])} = ∠${prH(c[1])} = 90°`;

  function build(P){
    const r = geo.rad, B0 = P.angB, C0 = P.angC, A0 = 180 - B0 - C0;
    const c = Math.sin(r(C0)) / Math.sin(r(A0)), b = Math.sin(r(B0)) / Math.sin(r(A0));      // 取 BC = 1
    const m = { A: [c * Math.cos(r(B0)), c * Math.sin(r(B0))], B: [0, 0], C: [1, 0] };
    let C2 = null;
    if (P.method === "SSA"){
      const h = c * Math.cos(r(B0)), d = Math.sqrt(Math.max(0, b * b - (c * Math.sin(r(B0))) ** 2));
      C2 = [Math.abs(h - d - 1) > Math.abs(h + d - 1) ? h - d : h + d, 0];
    }
    // 第二个图里作图痕迹要占的地方
    const ext = [m.A, m.B, m.C, [0, -0.04]], far = (p, q, t) => geo.lerp(p, q, t);
    if (P.method === "ASA"){ ext.push(far(m.B, m.A, 1.15), far(m.C, m.A, 1.15)); }
    if (P.method === "SAS"){ ext.push(far(m.B, m.A, 1.12)); }
    if (P.method === "AAS"){ ext.push([1.2, 0], far(m.A, m.C, 1.12)); }
    if (P.method === "HL"){ ext.push([1, m.A[1] * 1.15]); }
    if (P.method === "SSA"){ ext.push([Math.max(1, C2[0]) + 0.2, 0]); }
    const xs = ext.map(p => p[0]), ys = ext.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), xc = (x0 + x1) / 2, yc = (y0 + y1) / 2;
    const u = Math.min(395 / (x1 - x0), 340 / (y1 - y0), 340);
    const sy = y => 300 - (y - yc) * u;
    const L = p => [250 + (p[0] - xc) * u, sy(p[1])];
    const R = p => [710 + (P.flip ? xc - p[0] : p[0] - xc) * u, sy(p[1])];
    const mk = f => ({ A: f(m.A), B: f(m.B), C: f(m.C), C2: C2 && f(C2) });
    return { A0, b, c, u, m, C2m: C2, Lp: mk(L), Rp: mk(R), L, R, ext: (p, q, t) => far(p, q, t) };
  }

  /* 点 p 处已有若干条线（指向 targets），挑一个离这些线都最远的方向写名字 */
  function freeDir(p, targets, pref){
    const as = targets.map(q => Math.atan2(q[1] - p[1], q[0] - p[0]));
    let best = null, bv = -1;
    for (let i = 0; i < 24; i++){ const a = i * Math.PI / 12; let m = Math.PI;
      as.forEach(b => { let d = Math.abs(a - b) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; m = Math.min(m, d); });
      const v = m + (pref ? 0.15 * (Math.cos(a) * pref[0] + Math.sin(a) * pref[1]) : 0);
      if (v > bv + 1e-9){ bv = v; best = [Math.cos(a), Math.sin(a)]; } }
    return best;
  }
  const arcR = d => d < 40 ? 40 : d < 60 ? 33 : 28;
  /* 画一个条件的标记。X: {A,B,C}；t: 出现进度 */
  function mark(g, X, cond, t, P, o = {}){
    if (t <= 0) return;
    const col = o.color || "key";
    if (cond[0] === "s"){ const [p, q] = cond[1].split("").map(ch => X[ch]); tick(g, p, q, cond[2], { color: col, opacity: t, width: 2.2 }); }
    else if (cond[0] === "a"){
      const v = cond[1], deg = v === "B" ? P.angB : P.angC, O = X[v], other = v === "B" ? X.C : X.B;
      angleMark(g, other, O, X.A, { r: arcR(deg), color: col, fill: col + "S", double: v === "C", label: num(deg) + "°", progress: t });
    } else rightAngle(g, X.A, X.C, X.B, { color: col, opacity: t, size: 15, width: 2.2 });
  }

  return {
    id: "math-tri-congruent", subject: "数学", module: "三角形", title: "全等三角形的判定",
    desc: "选一种判定方法（SSS、SAS、ASA、AAS、HL 或“边边角”反例）和三角形的两个角，先在 △ABC 上标出相等条件，再按条件画出 △A′B′C′，平移（翻折）过去与 △ABC 重合，得出判定结论；“边边角”会画出两个满足条件却不全等的三角形。",
    kps: ["全等三角形的判定（SSS、SAS、ASA、AAS）", "直角三角形全等的判定（HL）", "“边边角”不能判定全等", "全等三角形的对应边、对应角"],
    params: [
      { key: "method", label: "判定方法", values: ["SSS", "SAS", "ASA", "AAS", "HL", "SSA"], names: ["边边边 SSS", "边角边 SAS", "角边角 ASA", "角角边 AAS", "斜边、直角边 HL", "边边角（反例）"] },
      { key: "angB", label: "∠B", min: 30, max: 80, step: 5, unit: "°" },
      { key: "angC", label: "∠C", min: 30, max: 100, step: 5, unit: "°" },
      { key: "flip", label: "第二个三角形是翻折的", type: "bool", optional: true } ],
    presets: [
      { name: "边角边 SAS", p: { method: "SAS", angB: 50, angC: 65, flip: false } },
      { name: "边边边 SSS（翻折）", p: { method: "SSS", angB: 60, angC: 45, flip: true } },
      { name: "角边角 ASA", p: { method: "ASA", angB: 45, angC: 70, flip: false } },
      { name: "角角边 AAS（钝角三角形）", p: { method: "AAS", angB: 35, angC: 100, flip: true } },
      { name: "直角三角形 HL", p: { method: "HL", angB: 35, angC: 90, flip: false } },
      { name: "边边角不能判定", p: { method: "SSA", angB: 35, angC: 65, flip: false } },
      { name: "填错的例子（边边角但 ∠B > ∠C）", p: { method: "SSA", angB: 70, angC: 50 }, bad: true } ],
    validate(P){
      const A = 180 - P.angB - P.angC;
      if (A < 30) return `∠A = 180° − ${num(P.angB)}° − ${num(P.angC)}° = ${num(A)}°，三角形太扁。请让 ∠B + ∠C 不超过 150°。`;
      if (P.method === "HL" && P.angC !== 90) return `HL 只用于直角三角形，直角放在 C 处：请把 angC 设为 90（现在是 ${num(P.angC)}）。`;
      if (P.method === "SSA"){
        if (P.angB >= P.angC) return `“边边角”反例要能画出两个三角形，需要 ∠B < ∠C（即 AC < AB）。现在 ∠B = ${num(P.angB)}°，∠C = ${num(P.angC)}°，请把 ∠B 调小或 ∠C 调大。`;
        if (Math.abs(P.angC - 90) < 15) return `∠C = ${num(P.angC)}° 太接近 90°，画出的两个三角形几乎重合。请让 ∠C 不超过 75° 或不小于 105°。`;
      }
      return null;
    },
    stepNames: ["已知三角形", "相等的条件", "按条件画图", "移动重合", "得出结论"],
    dur: [1200, 1800, 3400, 2400, 1400],
    caption(P, s){
      const conds = CONDS[P.method].map(c => condH(c, P)).join("，");
      const { A0 } = build(P);
      switch (s){
        case 0: return P.method === "HL" ? `已知 Rt△<i>ABC</i>，∠<i>C</i> = 90°。另一个直角三角形满足哪些条件，就一定和它全等？` : `已知 △<i>ABC</i>。另一个三角形满足哪些条件，就一定和它全等？`;
        case 1: return `条件（${NAMES[P.method]}）：${conds}。`;
        case 2: switch (P.method){
          case "SSS": return `画 ${prH("BC")} = <i>BC</i>，再分别以 <i>B</i>′、<i>C</i>′ 为圆心，<i>BA</i>、<i>CA</i> 为半径画弧，两弧交于 <i>A</i>′。`;
          case "SAS": return `画 ${prH("BC")} = <i>BC</i>，在 <i>B</i>′ 处画 ∠<i>B</i>′ = ${num(P.angB)}°，截取 ${prH("BA")} = <i>BA</i>，连接 ${prH("AC")}。`;
          case "ASA": return `画 ${prH("BC")} = <i>BC</i>，在 <i>B</i>′、<i>C</i>′ 处分别画 ${num(P.angB)}° 和 ${num(P.angC)}° 的角，两边交于 <i>A</i>′。`;
          case "AAS": return `画 ∠<i>B</i>′ = ${num(P.angB)}°，截取 ${prH("BA")} = <i>BA</i>。∠<i>A</i>′ = 180° − ${num(P.angB)}° − ${num(P.angC)}° = ${num(A0)}° 也定了，于是交出 <i>C</i>′。`;
          case "HL": return `画直角 ∠<i>C</i>′，截取 ${prH("CB")} = <i>CB</i>，以 <i>B</i>′ 为圆心、<i>BA</i> 为半径画弧，交直角的另一边于 <i>A</i>′。`;
          default: return `画 ∠<i>B</i>′ = ${num(P.angB)}°，截取 ${prH("BA")} = <i>BA</i>；以 <i>A</i>′ 为圆心、<i>AC</i> 为半径画弧，与另一边交于 <i>C</i>′、<i>C</i>″ <b>两点</b>。`;
        }
        case 3: return P.method === "SSA" ? `把画出的图${P.flip ? "翻折后" : ""}移到 △<i>ABC</i> 上：△<i>A</i>′<i>B</i>′<i>C</i>′ 与它重合，△<i>A</i>′<i>B</i>′<i>C</i>″ 却<b>不能重合</b>。`
          : `把 △${prH("ABC")} ${P.flip ? "翻折过来再" : ""}移到 △<i>ABC</i> 上，三个顶点分别重合，两个三角形<b>完全重合</b>。`;
        default: return P.method === "SSA" ? `两边和其中一边的对角分别相等，画出的三角形不唯一，所以<b>“边边角”不能判定两个三角形全等</b>。`
          : `按条件画出的三角形是唯一的，所以 <b>${RULE[P.method]}</b>。`;
      }
    },
    draw(g, P, s, k){
      const D = build(P), { Lp, Rp, A0 } = D, conds = CONDS[P.method], ssa = P.method === "SSA";
      T(g, 24, 38, `全等三角形的判定（${P.method === "SSA" ? "边边角反例" : P.method}）`, { size: 27, fill: "main", weight: 600, halo: false });

      // 第 4 步：把画出的三角形（复制一份）翻折、平移到 △ABC 上。先铺底色，边最后画在最上层
      const a3 = vis(s, k, 3), X = Rp;
      let over = null;
      if (a3 > 0){
        const tf = P.flip ? ease(sub(a3, 0, 0.4)) : 0, tm = ease(P.flip ? sub(a3, 0.4, 0.9) : sub(a3, 0, 0.85));
        const Mv = p => { const x = 710 + (p[0] - 710) * Math.cos(Math.PI * tf); return [x - 460 * tm, p[1]]; };
        over = { A: Mv(X.A), B: Mv(X.B), C: Mv(X.C), C2: ssa ? Mv(X.C2) : null };
        if (ssa) poly(g, [over.A, over.B, over.C2], { stroke: "none", fill: "keyS", fillOpacity: 0.35 });
        poly(g, [over.A, over.B, over.C], { stroke: "none", fill: "mainS", fillOpacity: 0.55 });
      }

      // 第 1 步：△ABC
      const a0 = vis(s, k, 0), GL = geo.centroid([Lp.A, Lp.B, Lp.C]);
      seg(g, Lp.B, Lp.C, { progress: ease(sub(a0, 0, 0.4)) });
      seg(g, Lp.C, Lp.A, { progress: ease(sub(a0, 0.3, 0.7)) });
      seg(g, Lp.A, Lp.B, { progress: ease(sub(a0, 0.6, 1)) });
      ["A", "B", "C"].forEach(v => labelPt(g, Lp[v], it(v), { dir: freeDir(Lp[v], ["A", "B", "C"].filter(w => w !== v).map(w => Lp[w]), geo.unit(geo.sub(Lp[v], GL))), dist: 20, opacity: sub(a0, 0.4, 0.9) }));

      // 第 2 步：在 △ABC 上标条件
      const a1 = vis(s, k, 1);
      conds.forEach((c, i) => mark(g, Lp, c, sub(a1, i * 0.3, i * 0.3 + 0.35), P));
      const a4 = vis(s, k, 4);
      if (a1 > 0) T(g, 480, 552, conds.map(c => condT(c, P)).join("，"), { size: 24, anchor: "middle", weight: 600, opacity: sub(a1, 0.6, 1) * (1 - a4) });

      // 第 3 步：按条件画 △A′B′C′（右边）
      const a2 = vis(s, k, 2);
      if (a2 > 0){
        const AUX = { color: "aux", width: 2.2, dash: true }, LINE = { color: "main", width: 2.8 };
        const ang = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI;
        const compass = (O, Pt, t, span = 13) => { const a = ang(O, Pt), r = geo.dist(O, Pt); if (t > 0) arc(g, O, r, a - span, a - span + 2 * span * t, { color: "aux", width: 2 }); };
        const toward = (p, q, t) => geo.lerp(p, q, t);
        const ca = i => conds[i];
        const M = P.method;
        if (M === "SSS"){
          seg(g, X.B, X.C, { ...LINE, progress: ease(sub(a2, 0, 0.2)) });
          compass(X.B, X.A, ease(sub(a2, 0.22, 0.45)));
          compass(X.C, X.A, ease(sub(a2, 0.47, 0.7)));
          seg(g, X.B, X.A, { ...LINE, progress: ease(sub(a2, 0.72, 0.9)) });
          seg(g, X.C, X.A, { ...LINE, progress: ease(sub(a2, 0.72, 0.9)) });
          conds.forEach((c, i) => mark(g, X, c, sub(a2, 0.86, 1), P));
        } else if (M === "SAS"){
          seg(g, X.B, X.C, { ...LINE, progress: ease(sub(a2, 0, 0.2)) });
          mark(g, X, ca(2), sub(a2, 0.14, 0.22), P);
          seg(g, X.B, toward(X.B, X.A, 1.12), { ...AUX, progress: ease(sub(a2, 0.22, 0.45)) });
          mark(g, X, ca(1), sub(a2, 0.25, 0.47), P);
          seg(g, X.B, X.A, { ...LINE, progress: ease(sub(a2, 0.48, 0.7)) });
          mark(g, X, ca(0), sub(a2, 0.62, 0.72), P);
          seg(g, X.A, X.C, { ...LINE, progress: ease(sub(a2, 0.74, 1)) });
        } else if (M === "ASA"){
          seg(g, X.B, X.C, { ...LINE, progress: ease(sub(a2, 0, 0.2)) });
          mark(g, X, ca(1), sub(a2, 0.14, 0.22), P);
          seg(g, X.B, toward(X.B, X.A, 1.15), { ...AUX, progress: ease(sub(a2, 0.22, 0.45)) });
          mark(g, X, ca(0), sub(a2, 0.25, 0.47), P);
          seg(g, X.C, toward(X.C, X.A, 1.15), { ...AUX, progress: ease(sub(a2, 0.47, 0.7)) });
          mark(g, X, ca(2), sub(a2, 0.5, 0.72), P);
          seg(g, X.B, X.A, { ...LINE, progress: ease(sub(a2, 0.74, 1)) });
          seg(g, X.C, X.A, { ...LINE, progress: ease(sub(a2, 0.74, 1)) });
        } else if (M === "AAS"){
          seg(g, X.B, toward(X.B, X.C, 1.2), { ...AUX, progress: ease(sub(a2, 0, 0.18)) });
          mark(g, X, ca(0), sub(a2, 0.18, 0.36), P);
          seg(g, X.B, X.A, { ...LINE, progress: ease(sub(a2, 0.2, 0.38)) });
          mark(g, X, ca(2), sub(a2, 0.32, 0.4), P);
          angleMark(g, X.B, X.A, X.C, { r: arcR(A0), color: "aux", label: num(A0) + "°", progress: sub(a2, 0.42, 0.6) });
          seg(g, X.A, toward(X.A, X.C, 1.12), { ...AUX, progress: ease(sub(a2, 0.5, 0.7)) });
          seg(g, X.A, X.C, { ...LINE, progress: ease(sub(a2, 0.72, 0.88)) });
          seg(g, X.B, X.C, { ...LINE, progress: ease(sub(a2, 0.72, 0.88)) });
          mark(g, X, ca(1), sub(a2, 0.82, 1), P);
        } else if (M === "HL"){
          seg(g, X.C, X.B, { ...LINE, progress: ease(sub(a2, 0, 0.2)) });
          mark(g, X, ca(2), sub(a2, 0.14, 0.22), P);
          const top = [X.C[0], X.C[1] - (X.C[1] - X.A[1]) * 1.15];
          seg(g, X.C, top, { ...AUX, progress: ease(sub(a2, 0.22, 0.42)) });
          mark(g, X, ca(0), sub(a2, 0.3, 0.42), P);
          compass(X.B, X.A, ease(sub(a2, 0.45, 0.7)));
          seg(g, X.B, X.A, { ...LINE, progress: ease(sub(a2, 0.74, 0.92)) });
          seg(g, X.C, X.A, { ...LINE, progress: ease(sub(a2, 0.74, 0.92)) });
          mark(g, X, ca(1), sub(a2, 0.88, 1), P);
        } else {  // SSA
          const end = D.R([Math.max(1, D.C2m[0]) + 0.2, 0]);
          seg(g, X.B, end, { ...AUX, progress: ease(sub(a2, 0, 0.18)) });
          mark(g, X, ca(2), sub(a2, 0.18, 0.36), P);
          seg(g, X.B, X.A, { ...LINE, progress: ease(sub(a2, 0.2, 0.38)) });
          mark(g, X, ca(0), sub(a2, 0.32, 0.4), P);
          // 以 A′ 为圆心、AC 为半径的弧，扫过 C′、C″ 两点
          const t3 = ease(sub(a2, 0.42, 0.7)), r = geo.dist(X.A, X.C);
          let a1_ = ang(X.A, X.C), a2_ = ang(X.A, X.C2); if (a1_ > a2_){ const tt = a1_; a1_ = a2_; a2_ = tt; }
          if (t3 > 0) arc(g, X.A, r, a1_ - 9, a1_ - 9 + (a2_ - a1_ + 18) * t3, { color: "aux", width: 2 });
          const t4 = ease(sub(a2, 0.72, 0.9));
          seg(g, X.B, X.C, { ...LINE, progress: t4 });
          seg(g, X.A, X.C, { ...LINE, progress: t4 });
          if (geo.dist(X.B, X.C2) > geo.dist(X.B, X.C)) seg(g, X.C, X.C2, { color: "key", width: 2.8, progress: t4 });
          seg(g, X.A, X.C2, { color: "key", width: 2.8, progress: t4 });
          mark(g, X, ca(1), sub(a2, 0.86, 1), P);
          mark(g, { A: X.A, B: X.B, C: X.C2 }, ca(1), sub(a2, 0.86, 1), P);
        }
        // 右图的点与名字
        const GR = geo.centroid([X.A, X.B, X.C]), lines = { A: [X.B, X.C], B: [X.A, X.C], C: [X.A, X.B] };
        const away = (p, q) => geo.add(p, geo.sub(p, q));
        if (M === "SAS") lines.A.push(away(X.A, X.B));
        if (M === "ASA") lines.A.push(away(X.A, X.B), away(X.A, X.C));
        if (M === "AAS"){ lines.C.push(away(X.C, X.A), away(X.C, X.B)); }
        if (M === "HL") lines.A.push(away(X.A, X.C));
        if (ssa){ lines.A.push(X.C2); lines.C.push(away(X.C, X.B)); }
        const show = { B: sub(a2, 0, 0.15), C: M === "AAS" ? sub(a2, 0.72, 0.85) : M === "SSA" ? sub(a2, 0.68, 0.8) : sub(a2, 0.1, 0.22),
          A: M === "SSS" || M === "ASA" || M === "HL" ? sub(a2, 0.7, 0.8) : sub(a2, 0.3, 0.4) };
        ["A", "B", "C"].forEach(v => { if (show[v] <= 0) return; dot(g, X[v], { r: 4, color: "main", opacity: show[v] });
          labelPt(g, X[v], pr(v), { dir: ssa && v === "C" ? [0, 1] : freeDir(X[v], lines[v], geo.unit(geo.sub(X[v], GR))), dist: ssa && v === "C" ? 22 : 20, fill: "main", opacity: show[v] }); });
        if (ssa && show.C > 0){ dot(g, X.C2, { r: 4, color: "key", opacity: show.C });
          labelPt(g, X.C2, "`C`″", { dir: [0, 1], dist: 22, fill: "key", opacity: show.C }); }
      }

      // 第 5 步：结论
      if (a4 > 0){
        const txt = ssa ? "条件都满足，三角形却不唯一：“边边角”不能判定全等" : `△${it("ABC")} ≌ △${pr("ABC")}（${P.method}）`;
        T(g, 480, 552, txt, { size: ssa ? 26 : 28, anchor: "middle", fill: ssa ? "key" : "ok", weight: 600, opacity: a4 });
      }

      [Lp.A, Lp.B, Lp.C].forEach(p => dot(g, p, { r: 4, opacity: a0 }));
      if (over){
        if (ssa) poly(g, [over.A, over.B, over.C2], { stroke: "key", width: 3, fill: "none" });
        poly(g, [over.A, over.B, over.C], { stroke: "main", width: 3, fill: "none" });
        if (s === 3 && a3 > 0.88){ const pk = sub(a3, 0.88, 1); [Lp.A, Lp.B, Lp.C].forEach(p => pulse(g, p, pk, "ok", 7)); }
      }
    }
  };
})());
