/* 实验室制取二氧化碳：药品、发生装置、收集、验满、检验 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, uid } = JY;

  const MARBLE = "#E3E1D8", MURKY = "#E4E4DC", WOOD = "#B9874E";
  const TABLE = 472, JX = 372, JB = 470, JT = 300, LX = 482;           // 桌面；集气瓶中心、底、口；石灰水试管中心
  const DEV = {
    long:   { vessel: "flask", funnel: "long",  name: "长颈漏斗", vName: "锥形瓶", out: 182 },
    sep:    { vessel: "flask", funnel: "sep",   name: "分液漏斗", vName: "锥形瓶", out: 182 },
    simple: { vessel: "tube",  funnel: null,    name: "",        vName: "大试管", out: 165 },
    plate:  { vessel: "big",   funnel: "long",  name: "长颈漏斗", vName: "大试管", out: 182 } };

  /* ---------- 画法小工具 ---------- */
  const path = (g, d, o = {}) => S(g, "path", { d, fill: o.fill || "none", stroke: o.stroke === undefined ? "ink" : o.stroke, "stroke-width": o.width || 2.6,
    "stroke-linejoin": "round", "stroke-linecap": "round", opacity: o.opacity, "clip-path": o.clip });
  /* 玻璃导管：粗线描边 + 细线挖空，看起来是空心的 */
  function tube(g, pts, o = {}){
    const d = pts.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join("");
    path(g, d, { width: 9, opacity: o.opacity }); path(g, d, { width: 4.6, stroke: "bg", opacity: o.opacity });
  }
  function polyLen(pts){ let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; }
  function along(pts, d){ for (let i = 1; i < pts.length; i++){ const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (d <= l) return [lerp(pts[i - 1][0], pts[i][0], d / l), lerp(pts[i - 1][1], pts[i][1], d / l)]; d -= l; } return pts[pts.length - 1]; }
  function clipOf(g, d){ const id = uid("cp"); const cp = S(S(g, "defs", {}), "clipPath", { id }); S(cp, "path", { d }); return `url(#${id})`; }
  /* 气泡：在 [x0,x1] × [yb → yt] 里上升；t 是连续的时间 */
  function bubbles(g, x0, x1, yb, yt, t, n, o = {}){
    if (yb - yt < 6) return;
    for (let i = 0; i < n; i++){ const ph = (t * (0.9 + (i % 3) * 0.25) + i * 0.618) % 1, x = x0 + (x1 - x0) * ((i * 0.37 + 0.13) % 1) + 3 * Math.sin(ph * 9 + i);
      S(g, "circle", { cx: x, cy: lerp(yb, yt, ph), r: 2.2 + (i % 3) * 0.9, fill: "bg", stroke: "ink", "stroke-width": 1.2, opacity: (o.opacity == null ? 1 : o.opacity) * (ph < 0.92 ? 1 : (1 - ph) / 0.08) }); }
  }
  function marble(g, pts, o = {}){ pts.forEach(([x, y, r], i) => { const a = []; for (let j = 0; j < 6; j++){ const an = j * Math.PI / 3 + i; a.push([x + Math.cos(an) * r * (0.8 + 0.25 * ((i + j) % 2)), y + Math.sin(an) * r * 0.75]); }
    S(g, "polygon", { points: a.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), fill: MARBLE, stroke: "ink", "stroke-width": 1.6, opacity: o.opacity }); }); }
  function flame(g, x, y, h, o = {}){
    if (h <= 0.5) return; const w = h * 0.36;
    path(g, `M${x} ${y}C${x - w} ${y - h * 0.15} ${x - w * 0.8} ${y - h * 0.6} ${x} ${y - h}C${x + w * 0.8} ${y - h * 0.6} ${x + w} ${y - h * 0.15} ${x} ${y}Z`, { fill: "#F39C33", stroke: "ink", width: 1.2, opacity: o.opacity });
    path(g, `M${x} ${y - 1}C${x - w * 0.45} ${y - h * 0.15} ${x - w * 0.35} ${y - h * 0.4} ${x} ${y - h * 0.58}C${x + w * 0.35} ${y - h * 0.4} ${x + w * 0.45} ${y - h * 0.15} ${x} ${y - 1}Z`, { fill: "#FFE27A", stroke: "none", opacity: o.opacity });
  }
  function stand(g, cx, yClamp, o = {}){
    const gg = S(g, "g", { opacity: o.opacity });
    S(gg, "rect", { x: 40, y: TABLE - 10, width: 112, height: 10, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 2 });
    S(gg, "line", { x1: 60, y1: TABLE - 10, x2: 60, y2: 178, stroke: "ink", "stroke-width": 5, "stroke-linecap": "round" });
    S(gg, "line", { x1: 60, y1: yClamp, x2: cx - 34, y2: yClamp, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round" });
    S(gg, "rect", { x: cx - 36, y: yClamp - 9, width: 10, height: 18, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
    S(gg, "rect", { x: cx + 26, y: yClamp - 9, width: 10, height: 18, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
  }
  /* 方程式：等号画两条线，条件写在上面；返回宽度。cx 为中心 */
  function eqn(g, cx, y, L, R, cond, o = {}){
    const size = o.size || 24, gg = S(g, "g", { opacity: o.opacity });
    const t1 = T(gg, 0, y, L, { size, weight: 600, halo: false, fill: o.fill }); let x = t1.getComputedTextLength() + 10;
    const cs = Math.max(16, Math.round(size * 0.68)), w = Math.max(size * 1.9, (cond || "").length * cs + 18);
    S(gg, "line", { x1: x, y1: y - size * 0.42, x2: x + w, y2: y - size * 0.42, stroke: o.fill || "ink", "stroke-width": 2.2 });
    S(gg, "line", { x1: x, y1: y - size * 0.18, x2: x + w, y2: y - size * 0.18, stroke: o.fill || "ink", "stroke-width": 2.2 });
    if (cond) T(gg, x + w / 2, y - size * 0.42 - 7, cond, { size: cs, anchor: "middle", halo: false, fill: o.fill });
    x += w + 10; const t2 = T(gg, x, y, R, { size, weight: 600, halo: false, fill: o.fill }); x += t2.getComputedTextLength();
    gg.setAttribute("transform", `translate(${o.left ? cx : cx - x / 2},0)`);
    return x;
  }
  function label(g, x0, y0, x1, y1, text, o = {}){
    const gg = S(g, "g", { opacity: o.opacity });
    S(gg, "line", { x1: x0, y1: y0, x2: x1 - 4, y2: y1, stroke: "aux", "stroke-width": 1.4 });
    T(gg, x1, y1 + 6, text, { size: 17, fill: o.fill || "ink" });
  }

  /* ---------- 发生装置（返回液面、导管路径等，供后面几步用） ---------- */
  function vesselShape(v){
    if (v === "flask") return { d: "M143 262 L143 330 L82 452 Q74 470 94 470 L236 470 Q256 470 248 452 L187 330 L187 262", inner: "M145 262 L145 330 L84 452 Q76 468 94 468 L236 468 Q254 468 246 452 L185 330 L185 262 Z", top: 262, cx: 165, half: 22, stopW: 27 };
    if (v === "tube") return { d: "M142 262 L142 432 A23 23 0 0 0 188 432 L188 262", inner: "M144 262 L144 432 A21 21 0 0 0 186 432 L186 262 Z", top: 262, cx: 165, half: 23, stopW: 27 };
    return { d: "M137 250 L137 430 A28 28 0 0 0 193 430 L193 250", inner: "M139 250 L139 430 A26 26 0 0 0 191 430 L191 250 Z", top: 250, cx: 165, half: 28, stopW: 32 };
  }
  function outPath(dev){ const x = DEV[dev].out; return [[x, 296], [x, 215], [JX - 10, 215], [JX - 10, 455]]; }
  /* 多孔隔板装置：c=1 表示弹簧夹关闭 */
  function plateLevels(c){ return { yT: lerp(352, 432, c), yF: lerp(352, 168, c) }; }

  function drawGenerator(g, P, t, a, closed){
    const dv = DEV[P.dev], V = vesselShape(dv.vessel), gg = S(g, "g", { opacity: a }), cx = V.cx;
    if (dv.vessel !== "flask") stand(gg, cx, dv.vessel === "tube" ? 322 : 312);
    const clip = clipOf(gg, V.inner);
    let yL, react = true;
    if (P.dev === "plate"){ const L = plateLevels(closed); yL = L.yT; react = L.yT < 392; }
    else yL = dv.vessel === "flask" ? 418 : 392;
    // 液体
    S(gg, "rect", { x: 60, y: yL, width: 220, height: 480 - yL, fill: "liquid", "clip-path": clip });
    // 固体
    if (P.dev === "plate"){
      S(gg, "line", { x1: 140, y1: 396, x2: 190, y2: 396, stroke: "ink", "stroke-width": 4 });
      for (let x = 146; x < 190; x += 9) S(gg, "line", { x1: x, y1: 394, x2: x + 3, y2: 394, stroke: "bg", "stroke-width": 2 });
      marble(gg, [[176, 385, 9], [160, 384, 10], [148, 387, 7]]);
      if (react) bubbles(gg, 148, 186, 378, yL + 6, t, 6);
    } else if (dv.vessel === "flask"){
      marble(gg, [[118, 458, 11], [142, 456, 12], [168, 459, 10], [192, 456, 12], [214, 459, 10]]);
      bubbles(gg, 112, 218, 446, yL + 6, t, 10);
    } else {
      marble(gg, [[154, 438, 9], [174, 440, 9], [164, 424, 8]]);
      bubbles(gg, 150, 180, 416, yL + 6, t, 6);
    }
    path(gg, V.d);
    // 塞子
    const sw = V.stopW, top = V.top - 10;
    S(gg, "polygon", { points: `${cx - sw},${top} ${cx + sw},${top} ${cx + V.half - 1},${top + 32} ${cx - V.half + 1},${top + 32}`, fill: "shade", stroke: "ink", "stroke-width": 2 });
    // 漏斗
    if (dv.funnel === "long"){
      const fx = 150, end = P.dev === "plate" ? 446 : 448;
      if (P.dev === "plate"){ const { yF } = plateLevels(closed);
        if (yF < 196){ const hw = y => 4 + (196 - y) * (30 / 54); S(gg, "polygon", { points: `${fx - hw(yF)},${yF} ${fx + hw(yF)},${yF} ${fx + 4},196 ${fx - 4},196`, fill: "liquid" }); }
        S(gg, "rect", { x: fx - 2.4, y: Math.min(yF, 440), width: 4.8, height: end - Math.min(yF, 440), fill: "liquid" }); }
      else S(gg, "rect", { x: fx - 2.4, y: yL, width: 4.8, height: end - yL, fill: "liquid" });
      path(gg, `M${fx - 4} 196 L${fx - 4} ${end} M${fx + 4} 196 L${fx + 4} ${end}`, { width: 2.2 });
      path(gg, `M${fx - 34} 142 L${fx - 4} 196 M${fx + 34} 142 L${fx + 4} 196`, { width: 2.4 });
      S(gg, "ellipse", { cx: fx, cy: 142, rx: 34, ry: 4, fill: "none", stroke: "ink", "stroke-width": 2.2 });
    } else if (dv.funnel === "sep"){
      const fx = 150, end = 304;
      S(gg, "path", { d: `M${fx - 7} 120 C${fx - 34} 140 ${fx - 30} 186 ${fx - 4} 208 L${fx + 4} 208 C${fx + 30} 186 ${fx + 34} 140 ${fx + 7} 120 Z`, fill: "bg", stroke: "none" });
      const lc = clipOf(gg, `M${fx - 7} 120 C${fx - 34} 140 ${fx - 30} 186 ${fx - 4} 208 L${fx + 4} 208 C${fx + 30} 186 ${fx + 34} 140 ${fx + 7} 120 Z`);
      S(gg, "rect", { x: fx - 40, y: 160 + 8 * Math.min(1, t / 6), width: 80, height: 60, fill: "liquid", "clip-path": lc });
      path(gg, `M${fx - 7} 120 C${fx - 34} 140 ${fx - 30} 186 ${fx - 4} 208 M${fx + 7} 120 C${fx + 34} 140 ${fx + 30} 186 ${fx + 4} 208`, { width: 2.4 });
      S(gg, "rect", { x: fx - 8, y: 106, width: 16, height: 14, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
      path(gg, `M${fx - 4} 208 L${fx - 4} ${end} M${fx + 4} 208 L${fx + 4} ${end}`, { width: 2.2 });
      S(gg, "circle", { cx: fx, cy: 228, r: 7, fill: "bg", stroke: "ink", "stroke-width": 2 });
      S(gg, "rect", { x: fx - 20, y: 225, width: 40, height: 6, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
      // 液滴
      for (let i = 0; i < 2; i++){ const ph = (t * 1.3 + i * 0.5) % 1, y = lerp(end + 6, yL - 4, ph * ph); S(gg, "ellipse", { cx: fx, cy: y, rx: 3, ry: 4, fill: "liquid", stroke: "main", "stroke-width": 1.2 }); }
    }
    return { yL, V, gg };
  }

  /* 右栏笔记 */
  const NOTE_DEV = {
    long: ["固液不加热型。长颈漏斗下端伸到液面以下", "（液封），防止气体从漏斗逸出"],
    sep: ["固液不加热型。分液漏斗能控制滴加液体", "的速率，从而控制反应速率"],
    simple: ["固液不加热型。装置简单，", "适合制取少量气体"],
    plate: ["固液不加热型。关闭弹簧夹，气体把酸液", "压回漏斗，固液分离，反应停止；打开弹簧", "夹，反应又开始：可控制反应的发生和停止"] };
  const WHY = [["不用稀硫酸：生成微溶的硫酸钙，覆盖在", "大理石表面，阻止反应继续进行"], ["不用浓盐酸：易挥发，CO_{2} 中会混有 HCl"], ["不用碳酸钠：反应太快，不便控制和收集"]];

  return {
    id: "chem-co2-prepare", subject: "化学", module: "碳和碳的氧化物", title: "实验室制取二氧化碳",
    desc: "实验室制取二氧化碳的全过程：药品选择及原因、发生装置（可选长颈漏斗、分液漏斗、简易试管、带多孔隔板可控制发生和停止）、向上排空气法收集、验满、检验。",
    kps: ["实验室制取二氧化碳的药品和反应原理", "发生装置的选择与优点比较", "向上排空气法收集二氧化碳", "二氧化碳的验满与检验", "长颈漏斗液封、多孔隔板装置原理"],
    params: [
      { key: "dev", label: "发生装置", values: ["long", "sep", "simple", "plate"], names: ["锥形瓶 + 长颈漏斗", "锥形瓶 + 分液漏斗", "大试管 + 单孔塞（简易）", "带多孔隔板（可控制发生和停止）"] } ],
    presets: [
      { name: "长颈漏斗（课本装置）", p: { dev: "long" } },
      { name: "分液漏斗：控制反应速率", p: { dev: "sep" } },
      { name: "简易装置", p: { dev: "simple" } },
      { name: "多孔隔板：控制发生和停止", p: { dev: "plate" } } ],
    stepNames: ["药品和原理", "发生装置", "收集", "验满", "检验"],
    dur: [1600, 3200, 2200, 2200, 2000],
    caption(P, s){
      switch (s){
        case 0: return "实验室用<b>大理石（或石灰石）和稀盐酸</b>反应制取二氧化碳。不用稀硫酸、浓盐酸、碳酸钠，原因见右边。";
        case 1: return P.dev === "long" ? "固体和液体反应、不需加热，用<b>固液不加热型</b>装置。长颈漏斗下端要<b>伸到液面以下</b>，防止气体从漏斗逸出。"
          : P.dev === "sep" ? "固液不加热型装置。用分液漏斗滴加稀盐酸，转动活塞能<b>控制滴加速率，从而控制反应速率</b>。"
          : P.dev === "simple" ? "固液不加热型装置。大试管配单孔塞，<b>装置简单</b>，适合制取少量二氧化碳。"
          : "关闭弹簧夹，气体把酸液压回漏斗，固液分离，反应停止；打开又开始。能<b>控制反应的发生和停止</b>。";
        case 2: return "CO<sub>2</sub> <b>密度比空气大</b>，又能溶于水，用<b>向上排空气法</b>收集。导管伸到集气瓶底部，便于排尽空气。";
        case 3: return "验满：把<b>燃着的木条放在集气瓶口</b>（不要伸入瓶内），木条熄灭，说明已经集满。";
        default: return "检验：把气体通入<b>澄清石灰水</b>，石灰水<b>变浑浊</b>，证明是二氧化碳。";
      }
    },
    draw(g, P, s, k){
      const dv = DEV[P.dev], t = s + k;
      T(g, 24, 38, "实验室制取二氧化碳", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      // 桌面
      S(g, "line", { x1: 30, y1: TABLE, x2: 525, y2: TABLE, stroke: "ink", "stroke-width": 2.4 });
      // 第 0 步：药品瓶（下一步淡出，换成装置）
      const bo = a0 * (1 - sub(a1, 0, 0.3));
      if (bo > 0){
        const gg = S(g, "g", { opacity: bo });
        // 广口瓶 + 大理石
        path(gg, "M70 340 L70 462 Q70 470 78 470 L162 470 Q170 470 170 462 L170 340 Q170 330 160 326 L150 322 L150 306 L90 306 L90 322 L80 326 Q70 330 70 340 Z", { fill: "bg" });
        marble(gg, [[92, 456, 12], [118, 457, 13], [146, 456, 12], [104, 438, 11], [134, 438, 12]]);
        S(gg, "rect", { x: 86, y: 296, width: 68, height: 12, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2 });
        S(gg, "rect", { x: 82, y: 360, width: 76, height: 34, rx: 4, fill: "bg", stroke: "ink", "stroke-width": 1.6 });
        T(gg, 120, 384, "大理石", { size: 18, anchor: "middle", halo: false });
        // 细口瓶 + 稀盐酸
        path(gg, "M206 470 L206 360 Q206 336 236 330 L236 300 L256 300 L256 330 Q286 336 286 360 L286 470 Z", { fill: "bg" });
        S(gg, "rect", { x: 208, y: 400, width: 76, height: 68, fill: "liquid" });
        path(gg, "M206 470 L206 360 Q206 336 236 330 L236 300 L256 300 L256 330 Q286 336 286 360 L286 470 Z");
        S(gg, "rect", { x: 232, y: 286, width: 28, height: 16, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2 });
        S(gg, "rect", { x: 212, y: 352, width: 68, height: 34, rx: 4, fill: "bg", stroke: "ink", "stroke-width": 1.6 });
        T(gg, 246, 376, "稀盐酸", { size: 18, anchor: "middle", halo: false });
      }
      // 方程式
      eqn(g, 300, 548, "CaCO_{3} + 2HCl", "CaCl_{2} + H_{2}O + CO_{2}↑", "", { size: 26, opacity: sub(a0, 0.3, 1) });

      // 第 1 步：发生装置
      const ga = sub(a1, 0.25, 0.75);
      let closed = 0;
      if (P.dev === "plate" && s === 1) closed = k < 0.3 ? 0 : k < 0.45 ? ease((k - 0.3) / 0.15) : k < 0.7 ? 1 : k < 0.85 ? 1 - ease((k - 0.7) / 0.15) : 0;
      if (ga > 0){
        const G = drawGenerator(g, P, t, ga, closed);
        const op = outPath(P.dev), L = polyLen(op);
        if (P.dev === "plate"){
          tube(g, op.slice(0, 2), { opacity: ga });
          // 乳胶管 + 弹簧夹
          S(g, "line", { x1: op[0][0], y1: 215, x2: 300, y2: 215, stroke: "ink", "stroke-width": 11, "stroke-linecap": "round", opacity: ga });
          S(g, "line", { x1: op[0][0], y1: 215, x2: 300, y2: 215, stroke: "shade", "stroke-width": 7, "stroke-linecap": "round", opacity: ga });
          tube(g, [[300, 215], [JX - 10, 215], [JX - 10, 455]], { opacity: ga });
          const gap = lerp(9, 3, closed), cxp = 252;
          path(g, `M${cxp - 12} ${215 - gap - 4} L${cxp + 12} ${215 - gap} M${cxp - 12} ${215 + gap + 4} L${cxp + 12} ${215 + gap} M${cxp + 12} ${215 - gap} Q${cxp + 22} 215 ${cxp + 12} ${215 + gap}`, { width: 3, stroke: "key", opacity: ga });
          T(g, cxp, 186, closed > 0.5 ? "弹簧夹（关闭）" : "弹簧夹", { size: 17, anchor: "middle", fill: closed > 0.5 ? "key" : "ink", opacity: ga });
        } else tube(g, op, { opacity: ga });
        // 管里流动的气体
        if (closed < 0.2) for (let i = 0; i < 7; i++){ const d = ((t * 0.6 + i / 7) % 1) * (L - 30) + 20, p = along(op, d);
          S(g, "circle", { cx: p[0], cy: p[1], r: 1.8, fill: "main", opacity: ga * 0.9 }); }
        // 名称
        const lo = sub(a1, 0.6, 1);
        if (dv.funnel) T(g, 192, 150, dv.name, { size: 17, opacity: lo });
        T(g, 165, 500, dv.vName, { size: 17, anchor: "middle", opacity: lo });
        if (P.dev === "plate"){
          label(g, 186, Math.max(G.yL + 10, 366), 216, 340, "稀盐酸", { opacity: lo });
          label(g, 184, 386, 216, 372, "大理石", { opacity: lo });
          label(g, 190, 397, 216, 402, "多孔隔板", { opacity: lo });
        } else if (dv.vessel === "flask"){
          label(g, 225, 432, 262, 410, "稀盐酸", { opacity: lo });
          label(g, 214, 458, 262, 448, "大理石", { opacity: lo });
        } else {
          label(g, 184, 405, 216, 392, "稀盐酸", { opacity: lo });
          label(g, 180, 438, 216, 434, "大理石", { opacity: lo });
        }
        if (P.dev === "long" && a1 > 0) { S(g, "circle", { cx: 150, cy: 440, r: 15, fill: "none", stroke: "key", "stroke-width": 2.4, "stroke-dasharray": "5 4", opacity: sub(a1, 0.6, 1) }); }
      }

      // 第 2 步：集气瓶，CO2 由下往上充满
      if (a2 > 0){
        const jd = `M${JX - 30} ${JT} L${JX - 30} 312 L${JX - 46} 330 L${JX - 46} 458 Q${JX - 46} ${JB} ${JX - 34} ${JB} L${JX + 34} ${JB} Q${JX + 46} ${JB} ${JX + 46} 458 L${JX + 46} 330 L${JX + 30} 312 L${JX + 30} ${JT}`;
        const gg = S(g, "g", { opacity: sub(a2, 0, 0.3) });
        const cl = clipOf(gg, jd + " Z"), lv = lerp(JB, JT, ease(sub(a2, 0.3, 1)));
        S(gg, "rect", { x: JX - 50, y: lv, width: 100, height: JB - lv, fill: "mainS", "clip-path": cl });
        S(gg, "rect", { x: JX - 33, y: JT - 6, width: 33, height: 6, fill: "none", stroke: "none" });
        path(gg, jd);
        S(gg, "rect", { x: JX + 2, y: JT - 6, width: 42, height: 6, rx: 1.5, fill: "soft", stroke: "ink", "stroke-width": 1.6 });   // 玻璃片
        if (JB - lv > 40) T(g, JX + 18, Math.min(JB - 16, lv + 34), "CO_{2}", { size: 18, anchor: "middle", fill: "main", weight: 600, opacity: sub(a2, 0.5, 0.8) });
        T(g, JX, 500, "集气瓶", { size: 17, anchor: "middle", opacity: sub(a2, 0.2, 0.5) });
        // 空气被排出
        if (s === 2 && k < 1){ const o = Math.sin(Math.PI * sub(a2, 0.3, 1));
          for (let i = 0; i < 2; i++){ const y = JT - 14 - ((k * 3 + i * 0.5) % 1) * 40; arrow(g, JX - 22 + i * 14, y + 16, JX - 22 + i * 14, y, "aux", 2, { opacity: o, head: 8 }); } }
        tube(g, [[JX - 10, 215], [JX - 10, 455]], { opacity: 1 });
      }

      // 第 3 步：验满
      if (a3 > 0){
        const tip = [JX - 34, JT - 4], tail = [252, JT + 6], gg = S(g, "g", { opacity: sub(a3, 0, 0.25) });
        S(gg, "line", { x1: tail[0], y1: tail[1], x2: tip[0], y2: tip[1], stroke: "ink", "stroke-width": 8, "stroke-linecap": "round" });
        S(gg, "line", { x1: tail[0], y1: tail[1], x2: tip[0], y2: tip[1], stroke: WOOD, "stroke-width": 5, "stroke-linecap": "round" });
        S(gg, "circle", { cx: tip[0], cy: tip[1], r: 3.5, fill: "ink" });
        const fh = 30 * (1 - ease(sub(a3, 0.35, 0.75)));
        flame(g, tip[0] - 2, tip[1] - 2, fh, { opacity: sub(a3, 0, 0.25) });
        if (a3 > 0.7){ const o = sub(a3, 0.7, 0.9);
          path(g, `M${tip[0]} ${tip[1] - 6} C${tip[0] - 10} ${tip[1] - 18} ${tip[0] + 8} ${tip[1] - 28} ${tip[0] - 4} ${tip[1] - 44}`, { stroke: "aux", width: 2, opacity: o }); }
        T(g, 300, 284, a3 > 0.75 ? "木条熄灭" : "燃着的木条", { size: 17, anchor: "end", fill: a3 > 0.75 ? "key" : "ink", weight: a3 > 0.75 ? 600 : 400, opacity: sub(a3, 0.1, 0.4) });
      }

      // 第 4 步：通入澄清石灰水
      if (a4 > 0){
        const gg = S(g, "g", { opacity: sub(a4, 0, 0.3) }), td = `M${LX - 17} 340 L${LX - 17} 436 A17 17 0 0 0 ${LX + 17} 436 L${LX + 17} 340`;
        // 试管架
        S(gg, "rect", { x: LX - 32, y: 404, width: 64, height: 7, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
        S(gg, "line", { x1: LX - 26, y1: 411, x2: LX - 26, y2: TABLE, stroke: "ink", "stroke-width": 3 });
        S(gg, "line", { x1: LX + 26, y1: 411, x2: LX + 26, y2: TABLE, stroke: "ink", "stroke-width": 3 });
        const cl = clipOf(gg, td + " Z");
        S(gg, "rect", { x: LX - 20, y: 380, width: 40, height: 80, fill: "liquid", "clip-path": cl });
        const m = ease(sub(a4, 0.4, 1));
        if (m > 0){ S(gg, "rect", { x: LX - 20, y: 380, width: 40, height: 80, fill: MURKY, opacity: 0.85 * m, "clip-path": cl });
          for (let i = 0; i < 26; i++) S(gg, "circle", { cx: LX - 13 + (i * 7.3) % 26, cy: 386 + (i * 13.7) % 66, r: 1.6, fill: "aux", opacity: m, "clip-path": cl }); }
        path(gg, td);
        tube(gg, [[LX, 318], [LX, 448]]);
        if (s === 4 && k < 1) bubbles(gg, LX - 4, LX + 4, 446, 384, t * 1.5, 4);
        arrow(gg, LX, 294, LX, 316, "main", 2.6, { head: 9 });
        T(gg, LX, 288, "CO_{2}", { size: 18, anchor: "middle", fill: "main", weight: 600 });
        T(g, LX, 500, m > 0.5 ? "石灰水变浑浊" : "澄清石灰水", { size: 17, anchor: "middle", fill: m > 0.5 ? "key" : "ink", weight: m > 0.5 ? 600 : 400, opacity: sub(a4, 0.1, 0.4) });
      }

      // 右栏：笔记
      const X = 548; let y = 74;
      const row = (txt, yy, o) => T(g, X + 26, yy, txt, { size: 18, halo: false, fill: o.fill || "ink", opacity: o.opacity, weight: o.weight });
      const head = (n, txt, yy, o, col) => { T(g, X, yy, n, { size: 20, weight: 600, fill: col, halo: false, opacity: o }); T(g, X + 26, yy, txt, { size: 19, weight: 600, fill: col, halo: false, opacity: o }); };
      if (a0 > 0){
        head("①", "药品：大理石（或石灰石）和稀盐酸", y, sub(a0, 0, 0.6), "main"); y += 28;
        const wo = sub(a0, 0.4, 1) * (1 - sub(a1, 0, 0.35)), sh = 1 - ease(sub(a1, 0, 0.45));
        if (wo > 0.01){ let yy = y + 2; WHY.forEach(w => w.forEach((l, i) => { row((i ? "    " : "") + l, yy, { opacity: wo, fill: "aux" }); if (i) S(g, "g", {}); yy += 25; })); }
        y += (WHY.flat().length * 25 + 4) * sh + 10;
      }
      if (a1 > 0){ const o = sub(a1, 0.35, 0.8);
        head("②", "发生装置", y, o, "main"); y += 27;
        NOTE_DEV[P.dev].forEach(l => { row(l, y, { opacity: o }); y += 25; }); y += 10; }
      if (a2 > 0){ const o = sub(a2, 0.1, 0.5);
        head("③", "收集：向上排空气法", y, o, "main"); y += 27;
        ["CO_{2} 密度比空气大；能溶于水，一般不用", "排水法。导管伸到集气瓶底部"].forEach(l => { row(l, y, { opacity: o }); y += 25; }); y += 10; }
      if (a3 > 0){ const o = sub(a3, 0.1, 0.5);
        head("④", "验满", y, o, "key"); y += 27;
        row("燃着的木条放在集气瓶口，熄灭则已集满", y, { opacity: o }); y += 35; }
      if (a4 > 0){ const o = sub(a4, 0.1, 0.5);
        head("⑤", "检验", y, o, "ok"); y += 27;
        row("通入澄清石灰水，石灰水变浑浊", y, { opacity: o }); y += 38;
        eqn(g, X + 26, y, "CO_{2} + Ca(OH)_{2}", "CaCO_{3}↓ + H_{2}O", "", { size: 19, left: true, opacity: sub(a4, 0.3, 0.8) }); }
    }
  };
})());
