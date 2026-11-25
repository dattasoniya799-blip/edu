/* 解直角三角形的应用：仰角俯角 / 坡度坡角 / 方位角 / 两次观测 */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, num, geo, seg, dot, poly, fracT, angleMark, rightAngle, labelPt, pulse, arrow, fitPoints } = JY;
  const PX = 566;                                             // 右侧算式左端
  const f1 = v => num(v, 1), f3 = v => num(v, 3);
  const ap = v => Math.abs(v * 10 - Math.round(v * 10)) > 1e-6 ? "≈" : "=";
  const tg = d => Math.tan(geo.rad(d)), sn = d => Math.sin(geo.rad(d)), cs = d => Math.cos(geo.rad(d));
  const SCENE = { updown: "仰角俯角测楼高", slope: "坡度与坡角", bearing: "方位角与航行", double: "两次观测测高" };

  function validate(P){
    const { scene: sc, a1, a2 } = P;
    if ((sc === "updown" || sc === "double") && P.a2 == null) return `${SCENE[sc]}要给出第二个角 a2（度）。`;
    if (sc === "updown" && tg(a1) + tg(a2) > 3) return `仰角 ${a1}°、俯角 ${a2}° 太大，对面的楼高是水平距离的 ${num(tg(a1) + tg(a2), 1)} 倍，画面放不下。请让 tan a1 + tan a2 ≤ 3（例如两个角都不超过 55°）。`;
    if (sc === "double"){
      if (a2 < a1 + 8) return `两次观测：走近以后的仰角 a2 = ${a2}° 应该比原来的仰角 a1 = ${a1}° 大，且至少大 8°，请调大 a2 或调小 a1。`;
      if (tg(a1) / (tg(a2) - tg(a1)) < 0.15) return `仰角 ${a1}° 和 ${a2}° 相差太大，第二个观测点几乎就在楼脚下，画不清楚。请让 a2 小一些。`;
    }
    return null;
  }

  /* 由参数算出：数学坐标的点、要填的三角形、答案 */
  function build(P){
    const sc = P.scene, L = P.len, a = P.a1, b = P.a2 == null ? 45 : P.a2, d = { sc, L, a, b, unit: sc === "bearing" ? "海里" : "m" };
    if (sc === "updown"){
      const h1 = L * tg(b), AC = L * tg(a), H = AC + h1, w = 0.22 * L;
      Object.assign(d, { h1, AC, BC: h1, H, w, m: { P: [0, h1], A: [L, H], B: [L, 0], C: [L, h1] }, extra: [[-w, 0], [L + w, H]] });
    } else if (sc === "double"){
      const x = L * tg(a) / (tg(b) - tg(a)), H = x * tg(b), w = 0.16 * (x + L);
      Object.assign(d, { x, H, w, m: { A: [0, H], B: [0, 0], D: [-x, 0], C: [-x - L, 0] }, extra: [[w, 0]] });
    } else if (sc === "slope"){
      const BC = L / tg(a), AB = L / sn(a), tw = 0.45 * BC + 0.6 * L;
      Object.assign(d, { BC, AB, tw, m: { B: [0, 0], A: [BC, L], C: [BC, 0], A2: [BC + tw, L], B2: [2 * BC + tw, 0] }, extra: [] });
    } else {
      const OC = L * cs(a), AC = L * sn(a);
      Object.assign(d, { OC, AC, m: { O: [0, 0], A: [AC, OC], C: [0, OC] }, extra: [[0, OC + 0.25 * L], [AC + 0.2 * L, 0], [-0.12 * L, -0.12 * L]] });
    }
    const all = [...Object.values(d.m), ...d.extra];
    const box = sc === "bearing" ? [110, 110, 480, 470] : sc === "slope" ? [90, 120, 510, 450] : [80, 120, 440, 450];
    const F = fitPoints(all, box);
    d.p = {}; for (const k in d.m) d.p[k] = F.P(d.m[k]); d.F = F;
    return d;
  }
  /* 一行算式（左对齐）：parts 是字符串或 [分子, 分母]；y 是分数线位置 */
  function eqn(g, x, y, parts, o = {}){
    const size = o.size || 21, gg = S(g, "g", { opacity: o.opacity }), inner = S(gg, "g", { transform: `translate(${x},0)` }); let w0 = 0;
    parts.forEach((p, i) => {
      if (i) w0 += 7;
      if (Array.isArray(p)){ const fg = S(inner, "g", {}); const w = fracT(fg, 0, y, p[0], p[1], { size: size - 2, fill: o.fill, weight: o.weight, halo: false }); fg.setAttribute("transform", `translate(${(w0 + w / 2).toFixed(1)},0)`); w0 += w; }
      else { const t = T(inner, w0, y + size * 0.35, p, { size, fill: o.fill, weight: o.weight, halo: false }); let w = size * 0.55 * p.length; try { w = t.getComputedTextLength(); } catch (e) {} w0 += w; }
    });
  }
  /* 各情景的算式：lines3 列式，lines4 计算，ans 结论 */
  function work(d){
    const u = d.unit, a = d.a, b = d.b;
    if (d.sc === "updown") return {
      l3: [["tan ∠`APC` =", ["`AC`", "`PC`"]], ["tan ∠`BPC` =", ["`BC`", "`PC`"]]],
      l4: [[`\`AC\` = ${f1(d.L)} × tan ${a}° ${ap(d.AC)} ${f1(d.AC)}`], [`\`BC\` = ${f1(d.L)} × tan ${b}° ${ap(d.BC)} ${f1(d.BC)}`]],
      ans: `\`AB\` = \`AC\` + \`BC\` ${ap(d.H)} ${f1(d.H)} ${u}`, val: d.H };
    if (d.sc === "double") return {
      l3: [["`BD` =", ["`x`", `tan ${b}°`], "，`BC` =", ["`x`", `tan ${a}°`]], [["`x`", `tan ${a}°`], "−", ["`x`", `tan ${b}°`], `= ${f1(d.L)}`]],
      l4: [[`\`x\` = ${f1(d.L)} ÷ (${f3(1 / tg(a))} − ${f3(1 / tg(b))})`], [`\`x\` ${ap(d.H)} ${f1(d.H)}`]],
      ans: `楼高 \`AB\` ${ap(d.H)} ${f1(d.H)} ${u}`, val: d.H };
    if (d.sc === "slope"){ const m = 1 / tg(a); return {
      l3: [["坡度 `i` =", ["`AC`", "`BC`"], "= tan `α`"], ["sin `α` =", ["`AC`", "`AB`"]]],
      l4: [[`\`BC\` = ${f1(d.L)} ÷ tan ${a}° ${ap(d.BC)} ${f1(d.BC)}`], [`\`AB\` = ${f1(d.L)} ÷ sin ${a}° ${ap(d.AB)} ${f1(d.AB)}`]],
      ans: `\`i\` ${Math.abs(m * 100 - Math.round(m * 100)) > 1e-6 ? "≈" : "="} 1 : ${num(m, 2)}，\`AB\` ${ap(d.AB)} ${f1(d.AB)} ${u}`, val: d.AB }; }
    return {
      l3: [["cos `α` =", ["`OC`", "`OA`"]], ["sin `α` =", ["`AC`", "`OA`"]]],
      l4: [[`\`OC\` = ${f1(d.L)} × cos ${a}° ${ap(d.OC)} ${f1(d.OC)}`], [`\`AC\` = ${f1(d.L)} × sin ${a}° ${ap(d.AC)} ${f1(d.AC)}`]],
      ans: `正北 ${ap(d.OC)} ${f1(d.OC)}，正东 ${ap(d.AC)} ${f1(d.AC)} ${u}`, val: d.OC };
  }

  return {
    id: "math-trig-apply", subject: "数学", module: "锐角三角函数", title: "解直角三角形的应用",
    desc: "四种情景：仰角俯角测楼高、坡度与坡角、方位角航行、两次观测（双直角三角形）测高。画出情景图，从水平线（或正北方向）标出角，抽象出直角三角形，选三角函数列式计算并写出结论。",
    kps: ["仰角、俯角的概念", "坡度（坡比）与坡角", "方位角", "解直角三角形的实际应用", "双直角三角形（背靠背、母子型）"],
    params: [
      { key: "scene", label: "情景", values: ["updown", "slope", "bearing", "double"], names: ["仰角俯角测楼高", "坡度与坡角", "方位角航行", "两次观测测高"] },
      { key: "a1", label: "角 a1：仰角/坡角/北偏东/第一次仰角", min: 10, max: 55, step: 1, unit: "°" },
      { key: "a2", label: "角 a2：俯角/第二次仰角", min: 15, max: 80, step: 1, unit: "°", optional: true },
      { key: "len", label: "长度：水平距离/坡高/航程/两观测点距离", min: 5, max: 100, step: 1 } ],
    presets: [
      { name: "仰角 30°、俯角 45° 测楼高", p: { scene: "updown", a1: 30, a2: 45, len: 40 } },
      { name: "坡角 30°、坡高 10 m", p: { scene: "slope", a1: 30, len: 10 } },
      { name: "北偏东 40° 航行 30 海里", p: { scene: "bearing", a1: 40, len: 30 } },
      { name: "两次观测：30° 与 60°", p: { scene: "double", a1: 30, a2: 60, len: 20 } },
      { name: "缓坡：坡角 16°", p: { scene: "slope", a1: 16, len: 52 } },
      { name: "填错的例子（第二次仰角更小）", p: { scene: "double", a1: 45, a2: 30, len: 20 }, bad: true } ],
    validate,
    stepNames: ["情景", "标出角", "直角三角形", "选函数列式", "计算", "结论"],
    caption(P, s){
      const d = build(P), i = x => `<i>${x}</i>`, a = d.a, b = d.b, L = f1(d.L), w = work(d);
      const ansH = w.ans.replace(/`([^`]*)`/g, "<i>$1</i>");
      if (d.sc === "updown") return [
        `从楼上 ${i("P")} 处看对面的楼，测得楼顶 ${i("A")} 的仰角 ${a}°、楼底 ${i("B")} 的俯角 ${b}°，两楼相距 ${L} m。对面的楼多高？`,
        `过 ${i("P")} 作水平线 ${i("PC")}。<b>仰角</b>是向上看时视线与水平线的夹角，<b>俯角</b>是向下看时的夹角：∠${i("APC")} = ${a}°，∠${i("BPC")} = ${b}°。`,
        `水平线 ${i("PC")} ⊥ ${i("AB")}，得到两个直角三角形 Rt△${i("APC")} 和 Rt△${i("BPC")}，它们公用直角边 ${i("PC")} = ${L} m。`,
        `已知邻边 ${i("PC")}、求对边，所以选<b>正切</b>：tan ∠${i("APC")} = ${JY.fracH(i("AC"), i("PC"))}，tan ∠${i("BPC")} = ${JY.fracH(i("BC"), i("PC"))}。`,
        `${i("AC")} = ${L} × tan ${a}° ${ap(d.AC)} ${f1(d.AC)} m，${i("BC")} = ${L} × tan ${b}° ${ap(d.BC)} ${f1(d.BC)} m（保留一位小数）。`,
        `所以 <b>${ansH}</b>，对面的楼高约 ${f1(d.H)} m。`][s];
      if (d.sc === "double") return [
        `在 ${i("C")} 处测得楼顶 ${i("A")} 的仰角 ${a}°，向楼前进 ${L} m 到 ${i("D")} 处，测得仰角 ${b}°。楼高 ${i("AB")} 是多少？（测角仪高度不计）`,
        `仰角从水平线量起：∠${i("ACB")} = ${a}°，∠${i("ADB")} = ${b}°。`,
        `${i("AB")} ⊥ 地面，得到两个有公共直角边 ${i("AB")} 的直角三角形 Rt△${i("ABC")} 和 Rt△${i("ABD")}。`,
        `设 ${i("AB")} = ${i("x")}，用正切表示 ${i("BD")}、${i("BC")}，再由 ${i("BC")} − ${i("BD")} = ${i("CD")} = ${L} 列方程。`,
        `解方程：${i("x")} = ${L} ÷ (${f3(1 / tg(a))} − ${f3(1 / tg(b))}) ${ap(d.H)} ${f1(d.H)}（保留一位小数）。`,
        `所以 <b>${ansH}</b>。`][s];
      if (d.sc === "slope") return [
        `一段堤坝的横截面，迎水坡 ${i("AB")} 的坡角是 ${a}°，坝高 ${L} m。求坡度、坡底宽 ${i("BC")} 和坡面长 ${i("AB")}。`,
        `<b>坡角</b>是坡面与水平面的夹角：∠${i("ABC")} = ${a}°。`,
        `过 ${i("A")} 作 ${i("AC")} ⊥ ${i("BC")} 于 ${i("C")}，得 Rt△${i("ABC")}，${i("AC")} = ${L} m。`,
        `<b>坡度</b> ${i("i")} 是铅直高度与水平宽度的比，${i("i")} = ${i("AC")} : ${i("BC")} = tan ${a}°；求 ${i("AB")} 用正弦。`,
        `${i("BC")} = ${L} ÷ tan ${a}° ${ap(d.BC)} ${f1(d.BC)} m，${i("AB")} = ${L} ÷ sin ${a}° ${ap(d.AB)} ${f1(d.AB)} m。`,
        `所以 <b>${ansH}</b>。坡度常写成 1 : ${i("m")} 的形式。`][s];
      return [
        `一艘船从港口 ${i("O")} 出发，沿北偏东 ${a}° 方向航行 ${L} 海里到 ${i("A")} 处。${i("A")} 在港口正北、正东方向各多远？`,
        `<b>方位角</b>从正北方向量起：射线 ${i("OA")} 与正北方向的夹角是 ${a}°。`,
        `过 ${i("A")} 作 ${i("AC")} ⊥ 正北方向于 ${i("C")}，得 Rt△${i("OCA")}，斜边 ${i("OA")} = ${L} 海里。`,
        `已知斜边，求 ∠${i("O")} 的邻边用<b>余弦</b>，求对边用<b>正弦</b>。`,
        `${i("OC")} = ${L} × cos ${a}° ${ap(d.OC)} ${f1(d.OC)}，${i("AC")} = ${L} × sin ${a}° ${ap(d.AC)} ${f1(d.AC)}（海里，保留一位小数）。`,
        `所以 ${i("A")} 在港口<b>${ansH}</b>处。`][s];
    },
    draw(g, P, s, k){
      const d = build(P), p = d.p, sc = d.sc, nm = n => "`" + n + "`", w = work(d), F = d.F;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "解直角三角形：" + SCENE[sc], { size: 27, fill: "main", weight: 600, halo: false });
      const op = sub(a0, 0.5, 0.9), uS = d.unit === "m" ? " m" : " 海里";
      const tri = (pts, fill, o) => poly(g, pts, { fill, stroke: "none", opacity: o });
      const qmark = (x, y, anchor, val) => { T(g, x, y, "?", { size: 22, fill: "key", weight: 600, anchor, opacity: sub(a2, 0.5, 1) * (1 - a5) });
        if (a5 > 0) T(g, x, y, f1(val) + uS, { size: 19, fill: "key", weight: 600, anchor, opacity: sub(a5, 0.3, 0.8) }); };
      const groundY = F.sy(0);

      if (sc === "updown"){
        const { P: Pp, A, B, C } = p, wpx = d.w * F.u;
        if (a2 > 0){ tri([Pp, A, C], "keyS", sub(a2, 0, 0.5)); tri([Pp, B, C], "mainS", sub(a2, 0, 0.5)); }
        seg(g, [F.sx(-d.w) - 50, groundY], [B[0] + wpx + 50, groundY], { progress: ease(sub(a0, 0, 0.3)) });
        S(g, "rect", { x: Pp[0] - wpx, y: Pp[1], width: wpx, height: groundY - Pp[1], fill: "soft", stroke: "ink", "stroke-width": 2.2, opacity: sub(a0, 0.1, 0.4) });
        S(g, "rect", { x: A[0], y: A[1], width: wpx, height: groundY - A[1], fill: "soft", stroke: "ink", "stroke-width": 2.2, opacity: sub(a0, 0.1, 0.4) });
        seg(g, A, B, { width: 3.2, opacity: sub(a0, 0.1, 0.4) });
        seg(g, Pp, A, { color: "key", width: 2.4, progress: ease(sub(a0, 0.4, 0.8)) });
        seg(g, Pp, B, { color: "main", width: 2.4, progress: ease(sub(a0, 0.4, 0.8)) });
        // 距离
        const dy = groundY + 40, gg = S(g, "g", { opacity: op });
        seg(gg, [Pp[0], dy], [B[0], dy], { color: "aux", width: 1.6 }); seg(gg, [Pp[0], dy - 6], [Pp[0], dy + 6], { color: "aux", width: 1.6 }); seg(gg, [B[0], dy - 6], [B[0], dy + 6], { color: "aux", width: 1.6 });
        T(gg, (Pp[0] + B[0]) / 2, dy + 24, f1(d.L) + " m", { size: 18, anchor: "middle" });
        labelPt(g, Pp, nm("P"), { dir: [-1, -1], dist: 16, opacity: op });
        labelPt(g, A, nm("A"), { dir: [-0.6, -1], dist: 18, opacity: op });
        labelPt(g, B, nm("B"), { dir: [0, 1], dist: 20, opacity: op });
        if (a1 > 0){
          seg(g, Pp, C, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0, 0.4)) });
          labelPt(g, C, nm("C"), { dir: [1, 0], dist: 16, opacity: sub(a1, 0.3, 0.5) });
          angleMark(g, C, Pp, A, { r: d.a < 22 ? 70 : 48, color: "key", fill: "keyS", label: d.a + "°", progress: sub(a1, 0.3, 0.7) });
          angleMark(g, C, Pp, B, { r: d.b < 22 ? 70 : 48, color: "main", fill: "mainS", label: d.b + "°", progress: sub(a1, 0.5, 0.9) });
          dot(g, C, { r: 3.5, opacity: sub(a1, 0.3, 0.5) });
        }
        if (a2 > 0){ rightAngle(g, Pp, C, A, { opacity: sub(a2, 0, 0.5) }); rightAngle(g, Pp, C, B, { opacity: sub(a2, 0, 0.5) });
          const x = A[0] + wpx + 10; const o2 = sub(a2, 0.5, 1);
          // 两段：AC、BC 写在楼的右边
          T(g, x, (A[1] + C[1]) / 2 + 7, "`AC`", { size: 19, fill: "key", opacity: o2 * (1 - a4) });
          if (a4 > 0) T(g, x, (A[1] + C[1]) / 2 + 7, `\`AC\` ${ap(d.AC)} ${f1(d.AC)}`, { size: 18, fill: "key", opacity: sub(a4, 0.3, 0.8) });
          T(g, x, (B[1] + C[1]) / 2 + 7, "`BC`", { size: 19, fill: "main", opacity: o2 * (1 - a4) });
          if (a4 > 0) T(g, x, (B[1] + C[1]) / 2 + 7, `\`BC\` ${ap(d.BC)} ${f1(d.BC)}`, { size: 18, fill: "main", opacity: sub(a4, 0.3, 0.8) });
        }
        [Pp, A, B].forEach(q => dot(g, q, { r: 4, opacity: op }));
        if (s === 5) pulse(g, A, sub(a5, 0, 0.6), "key", 8);
      }

      if (sc === "double"){
        const { A, B, C, D } = p, wpx = d.w * F.u;
        if (a2 > 0){ tri([A, B, C], "keyS", sub(a2, 0, 0.5) * 0.8); tri([A, B, D], "mainS", sub(a2, 0, 0.5)); }
        seg(g, [C[0] - 50, groundY], [B[0] + wpx + 50, groundY], { progress: ease(sub(a0, 0, 0.3)) });
        S(g, "rect", { x: A[0], y: A[1], width: wpx, height: groundY - A[1], fill: "soft", stroke: "ink", "stroke-width": 2.2, opacity: sub(a0, 0.1, 0.4) });
        seg(g, A, B, { width: 3.2, opacity: sub(a0, 0.1, 0.4) });
        seg(g, C, A, { color: "key", width: 2.4, progress: ease(sub(a0, 0.4, 0.8)) });
        seg(g, D, A, { color: "main", width: 2.4, progress: ease(sub(a0, 0.5, 0.9)) });
        const dy = groundY + 40, gg = S(g, "g", { opacity: op });
        seg(gg, [C[0], dy], [D[0], dy], { color: "aux", width: 1.6 }); seg(gg, [C[0], dy - 6], [C[0], dy + 6], { color: "aux", width: 1.6 }); seg(gg, [D[0], dy - 6], [D[0], dy + 6], { color: "aux", width: 1.6 });
        T(gg, (C[0] + D[0]) / 2, dy + 24, f1(d.L) + " m", { size: 18, anchor: "middle" });
        labelPt(g, A, nm("A"), { dir: [-0.5, -1], dist: 18, opacity: op });
        [[C, "C"], [D, "D"], [B, "B"]].forEach(([q, n]) => labelPt(g, q, nm(n), { dir: [0, 1], dist: 20, opacity: op }));
        if (a1 > 0){
          angleMark(g, B, C, A, { r: d.a < 22 ? 76 : 50, color: "key", fill: "keyS", label: d.a + "°", progress: sub(a1, 0, 0.5) });
          angleMark(g, B, D, A, { r: Math.min(d.b < 22 ? 70 : 40, 0.6 * (B[0] - D[0])), color: "main", fill: "mainS", label: d.b + "°", labelR: Math.min(d.b < 22 ? 70 : 40, 0.6 * (B[0] - D[0])) + 18, progress: sub(a1, 0.4, 0.9) });
        }
        if (a2 > 0){ rightAngle(g, A, B, C, { opacity: sub(a2, 0, 0.5) }); qmark(A[0] + wpx + 10, (A[1] + B[1]) / 2 + 7, "start", d.H);
          T(g, A[0] + wpx + 10, (A[1] + B[1]) / 2 - 22, "`x`", { size: 20, fill: "key", opacity: sub(a3, 0, 0.5) * (1 - a5) }); }
        [A, B, C, D].forEach(q => dot(g, q, { r: 4, opacity: op }));
        if (s === 5) pulse(g, A, sub(a5, 0, 0.6), "key", 8);
      }

      if (sc === "slope"){
        const { A, B, C, A2, B2 } = p;
        if (a2 > 0) tri([A, B, C], "keyS", sub(a2, 0, 0.5));
        seg(g, [B[0] - 50, groundY], [B2[0] + 50, groundY], { progress: ease(sub(a0, 0, 0.3)) });
        poly(g, [B, A, A2, B2], { fill: "soft", stroke: "ink", width: 2.6, opacity: sub(a0, 0.2, 0.6) });
        seg(g, B, A, { color: "ok", width: 3.4, progress: ease(sub(a0, 0.4, 0.8)) });
        T(g, (A[0] + A2[0]) / 2, A[1] - 12, "坝顶", { size: 17, anchor: "middle", fill: "aux", opacity: op });
        labelPt(g, A, nm("A"), { dir: [-0.4, -1], dist: 18, opacity: op });
        labelPt(g, B, nm("B"), { dir: [-0.5, 1], dist: 20, opacity: op });
        T(g, A[0] + 10, (A[1] + groundY) / 2 + 7, f1(d.L) + " m", { size: 18, opacity: op });
        if (a1 > 0) angleMark(g, C, B, A, { r: d.a < 22 ? 70 : 44, color: "key", fill: "keyS", label: d.a + "°", progress: sub(a1, 0, 0.7) });
        if (a2 > 0){
          seg(g, A, C, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a2, 0, 0.4)) });
          rightAngle(g, A, C, B, { opacity: sub(a2, 0.3, 0.6) });
          labelPt(g, C, nm("C"), { dir: [0.3, 1], dist: 20, opacity: sub(a2, 0.3, 0.6) });
          // BC 写在地面下，AB 写在坡面外侧
          const by = groundY + 48;
          T(g, (B[0] + C[0]) / 2, by, "?", { size: 22, fill: "key", weight: 600, anchor: "middle", opacity: sub(a2, 0.5, 1) * (1 - a4) });
          if (a4 > 0) T(g, (B[0] + C[0]) / 2, by, f1(d.BC) + " m", { size: 19, fill: "key", weight: 600, anchor: "middle", opacity: sub(a4, 0.3, 0.8) });
          const m = geo.lerp(B, A, 0.72), n = geo.unit([A[1] - B[1], -(A[0] - B[0])]), lp = [m[0] + n[0] * 26, m[1] + n[1] * 26];
          T(g, lp[0], lp[1] + 6, "?", { size: 22, fill: "ok", weight: 600, anchor: "middle", opacity: sub(a2, 0.5, 1) * (1 - a4) });
          if (a4 > 0) T(g, lp[0], lp[1] + 6, f1(d.AB) + " m", { size: 19, fill: "ok", weight: 600, anchor: "middle", opacity: sub(a4, 0.3, 0.8) });
        }
        [A, B].forEach(q => dot(g, q, { r: 4, opacity: op }));
        if (a2 > 0) dot(g, C, { r: 4, opacity: sub(a2, 0.3, 0.6) });
      }

      if (sc === "bearing"){
        const { O, A, C } = p, top = F.P([0, d.OC + 0.25 * d.L]), east = F.P([d.AC + 0.2 * d.L, 0]);
        if (a2 > 0) tri([O, C, A], "keyS", sub(a2, 0, 0.5));
        const ax = S(g, "g", { opacity: sub(a0, 0, 0.3) });
        arrow(ax, O[0], O[1] + 30, top[0], top[1], "ink", 2.2);
        arrow(ax, O[0] - 30, O[1], east[0], east[1], "ink", 2.2);
        T(ax, top[0] + 12, top[1] + 14, "北", { size: 19, weight: 600 });
        T(ax, east[0] - 4, east[1] + 26, "东", { size: 19, weight: 600, anchor: "middle" });
        const sh = sub(a0, 0.3, 0.9);
        if (sh > 0){ const cur = geo.lerp(O, A, ease(sh)); seg(g, O, cur, { color: "main", width: 3.2 });
          const dir = geo.unit(geo.sub(A, O)); arrow(g, cur[0] - dir[0] * 14, cur[1] - dir[1] * 14, cur[0] + dir[0] * 2, cur[1] + dir[1] * 2, "main", 3, { head: 14 }); }
        labelPt(g, O, nm("O"), { dir: [-1, 1], dist: 18, opacity: op });
        labelPt(g, A, nm("A"), { dir: [1, -0.3], dist: 18, opacity: op });
        // 航程写在 OA 外侧（右下方）
        const m = geo.mid(O, A), n = geo.unit([A[1] - O[1], -(A[0] - O[0])]);
        T(g, m[0] - n[0] * 16, m[1] - n[1] * 16 + 6, f1(d.L) + " 海里", { size: 18, fill: "main", opacity: op });
        if (a1 > 0) angleMark(g, top, O, A, { r: d.a < 22 ? 78 : 50, color: "key", fill: "keyS", label: d.a + "°", progress: sub(a1, 0, 0.7) });
        if (a2 > 0){
          seg(g, A, C, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a2, 0, 0.4)) });
          rightAngle(g, O, C, A, { opacity: sub(a2, 0.3, 0.6) });
          labelPt(g, C, nm("C"), { dir: [-1, 0], dist: 16, opacity: sub(a2, 0.3, 0.6) });
          const o2 = sub(a2, 0.5, 1);
          T(g, C[0] - 14, (O[1] + C[1]) / 2 + 7, "?", { size: 22, fill: "key", weight: 600, anchor: "end", opacity: o2 * (1 - a4) });
          T(g, (C[0] + A[0]) / 2, C[1] - 12, "?", { size: 22, fill: "key", weight: 600, anchor: "middle", opacity: o2 * (1 - a4) });
          if (a4 > 0){ const o4 = sub(a4, 0.3, 0.8);
            T(g, C[0] - 14, (O[1] + C[1]) / 2 + 7, f1(d.OC), { size: 19, fill: "key", weight: 600, anchor: "end", opacity: o4 });
            T(g, (C[0] + A[0]) / 2, C[1] - 12, f1(d.AC), { size: 19, fill: "key", weight: 600, anchor: "middle", opacity: o4 }); }
          dot(g, C, { r: 4, opacity: sub(a2, 0.3, 0.6) });
        }
        // 船
        const bo = sub(a0, 0.8, 1);
        if (bo > 0) poly(g, [[A[0] - 12, A[1] - 4], [A[0] + 12, A[1] - 4], [A[0] + 7, A[1] + 5], [A[0] - 7, A[1] + 5]], { fill: "mainS", stroke: "main", width: 2, opacity: bo });
        [O, A].forEach(q => dot(g, q, { r: 4, opacity: op }));
        if (s === 5) pulse(g, A, sub(a5, 0, 0.6), "key", 8);
      }

      // 右侧：列式与计算
      const ys = [118, 196, 300, 352];
      w.l3.forEach((parts, j) => { const o = sub(a3, j * 0.4, j * 0.4 + 0.6); if (o > 0) eqn(g, PX, ys[j], parts, { size: 21, opacity: o }); });
      w.l4.forEach((parts, j) => { const o = sub(a4, j * 0.4, j * 0.4 + 0.6); if (o > 0) eqn(g, PX, ys[2 + j], parts, { size: 21, opacity: o }); });
      if (a5 > 0){
        const gg = S(g, "g", { opacity: sub(a5, 0, 0.5) });
        S(gg, "rect", { x: PX - 14, y: 420, width: 382, height: 64, rx: 10, fill: "soft" });
        S(gg, "rect", { x: PX - 14, y: 420, width: 6, height: 64, fill: "key" });
        T(gg, PX + 6, 462, w.ans, { size: w.ans.length > 26 ? 21 : 24, fill: "key", weight: 600, halo: false });
      }
    }
  };
})());
