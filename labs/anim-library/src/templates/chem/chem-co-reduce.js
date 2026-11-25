/* 一氧化碳 / 木炭还原氧化铜 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, uid, pulse } = JY;

  const BLACK = "#26292B", COPPER = "#C3532B", MURKY = "#E4E4DC", TABLE = 430, LX = 470;
  const path = (g, d, o = {}) => S(g, "path", { d, fill: o.fill || "none", stroke: o.stroke === undefined ? "ink" : o.stroke, "stroke-width": o.width || 2.6,
    "stroke-linejoin": "round", "stroke-linecap": "round", opacity: o.opacity, "clip-path": o.clip, "stroke-dasharray": o.dash, transform: o.transform });
  function clipOf(g, d){ const id = uid("cp"); const cp = S(S(g, "defs", {}), "clipPath", { id }); S(cp, "path", { d }); return `url(#${id})`; }
  function tube(g, pts, o = {}){ const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("");
    path(g, d, { width: 9, opacity: o.opacity }); path(g, d, { width: 4.6, stroke: "bg", opacity: o.opacity }); }
  function along(pts, d){ for (let i = 1; i < pts.length; i++){ const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (d <= l) return [lerp(pts[i - 1][0], pts[i][0], d / l), lerp(pts[i - 1][1], pts[i][1], d / l)]; d -= l; } return pts[pts.length - 1]; }
  const plen = pts => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
  function flow(g, pts, t, n, o = 1){ if (o <= 0) return; const L = plen(pts); for (let i = 0; i < n; i++){ const p = along(pts, ((t * 0.5 + i / n) % 1) * L); S(g, "circle", { cx: p[0], cy: p[1], r: 2, fill: "main", opacity: o }); } }
  function bubbles(g, x0, x1, yb, yt, t, n, o = 1){
    for (let i = 0; i < n; i++){ const ph = (t * (0.9 + (i % 3) * 0.25) + i * 0.618) % 1, x = x0 + (x1 - x0) * ((i * 0.37 + 0.13) % 1) + 2 * Math.sin(ph * 9 + i);
      S(g, "circle", { cx: x, cy: lerp(yb, yt, ph), r: 2.2 + (i % 3) * 0.8, fill: "bg", stroke: "ink", "stroke-width": 1.2, opacity: o * (ph < 0.9 ? 1 : (1 - ph) / 0.1) }); }
  }
  function flame(g, x, y, h, o = {}){
    if (h <= 0.8) return; const w = h * 0.3;
    path(g, `M${x} ${y}C${x - w} ${y - h * 0.15} ${x - w * 0.8} ${y - h * 0.6} ${x} ${y - h}C${x + w * 0.8} ${y - h * 0.6} ${x + w} ${y - h * 0.15} ${x} ${y}Z`, { fill: "#F39C33", stroke: "ink", width: 1.2, opacity: o.opacity });
    path(g, `M${x} ${y - 1}C${x - w * 0.45} ${y - h * 0.15} ${x - w * 0.35} ${y - h * 0.4} ${x} ${y - h * 0.55}C${x + w * 0.35} ${y - h * 0.4} ${x + w * 0.45} ${y - h * 0.15} ${x} ${y - 1}Z`, { fill: "#FFE27A", stroke: "none", opacity: o.opacity });
  }
  /* 酒精灯：底在 TABLE；fh 火焰高度；cap 0~1 盖上灯帽 */
  function lamp(g, x, fh, cap = 0){
    const b = TABLE;
    S(g, "path", { d: `M${x - 36} ${b} L${x - 36} ${b - 34} Q${x - 36} ${b - 50} ${x - 14} ${b - 52} L${x - 10} ${b - 60} L${x + 10} ${b - 60} L${x + 14} ${b - 52} Q${x + 36} ${b - 50} ${x + 36} ${b - 34} L${x + 36} ${b} Z`, fill: "bg", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
    S(g, "rect", { x: x - 34, y: b - 26, width: 68, height: 25, fill: "liquid" });
    S(g, "line", { x1: x, y1: b - 60, x2: x, y2: b - 68, stroke: "ink", "stroke-width": 3 });
    if (fh > 0) flame(g, x, b - 66, fh);
    if (cap > 0){ const y = lerp(b - 110, b - 62, ease(cap));
      S(g, "path", { d: `M${x - 13} ${y + 10} L${x - 13} ${y - 10} Q${x} ${y - 20} ${x + 13} ${y - 10} L${x + 13} ${y + 10} Z`, fill: "shade", stroke: "ink", "stroke-width": 2, opacity: cap }); }
  }
  const mixC = (a, b, t) => { const A = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16)), B = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
    return "#" + A.map((v, i) => Math.round(lerp(v, B[i], clamp(t, 0, 1))).toString(16).padStart(2, "0")).join(""); };
  /* 方程式（cx 居中） */
  function eqn(g, cx, y, L, R, cond, o = {}){
    const size = o.size || 26, gg = S(g, "g", { opacity: o.opacity });
    const t1 = T(gg, 0, y, L, { size, weight: 600, halo: false, fill: o.fill }); let x = t1.getComputedTextLength() + 10;
    const cs = Math.max(16, Math.round(size * 0.66)), w = Math.max(size * 2, (cond || "").length * cs + 18);
    S(gg, "line", { x1: x, y1: y - size * 0.42, x2: x + w, y2: y - size * 0.42, stroke: o.fill || "ink", "stroke-width": 2.2 });
    S(gg, "line", { x1: x, y1: y - size * 0.18, x2: x + w, y2: y - size * 0.18, stroke: o.fill || "ink", "stroke-width": 2.2 });
    if (cond) T(gg, x + w / 2, y - size * 0.42 - 6, cond, { size: cs, anchor: "middle", halo: false, fill: o.fill });
    x += w + 10; const t2 = T(gg, x, y, R, { size, weight: 600, halo: false, fill: o.fill }); x += t2.getComputedTextLength();
    gg.setAttribute("transform", `translate(${cx - x / 2},0)`);
  }
  /* 澄清石灰水试管（在试管架上）；m 浑浊程度 */
  function limeTube(g, cx, m, t, bub){
    const td = `M${cx - 18} 316 L${cx - 18} 400 A18 18 0 0 0 ${cx + 18} 400 L${cx + 18} 316`;
    S(g, "rect", { x: cx - 32, y: 372, width: 64, height: 7, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
    S(g, "line", { x1: cx - 26, y1: 379, x2: cx - 26, y2: TABLE, stroke: "ink", "stroke-width": 3 });
    S(g, "line", { x1: cx + 26, y1: 379, x2: cx + 26, y2: TABLE, stroke: "ink", "stroke-width": 3 });
    const cl = clipOf(g, td + " Z");
    S(g, "rect", { x: cx - 20, y: 352, width: 40, height: 70, fill: "liquid", "clip-path": cl });
    if (m > 0){ S(g, "rect", { x: cx - 20, y: 352, width: 40, height: 70, fill: MURKY, opacity: 0.88 * m, "clip-path": cl });
      for (let i = 0; i < 22; i++) S(g, "circle", { cx: cx - 14 + (i * 7.3) % 28, cy: 356 + (i * 13.7) % 62, r: 1.6, fill: "aux", opacity: m, "clip-path": cl }); }
    if (bub > 0) bubbles(g, cx - 10, cx + 2, 404, 356, t * 1.4, 5, bub);
    path(g, td);
  }

  /* ---------- 文字 ---------- */
  const BOX = {
    co: [["装置", "CO 从左边通入硬质玻璃管，经过氧化铜，再通入澄清石灰水，最后处理尾气。"],
      ["为什么先通 CO，再加热？", "排尽玻璃管里的空气，防止 CO 与空气混合，加热时发生爆炸。"],
      ["现象", "黑色的氧化铜粉末逐渐变成红色——氧化铜被一氧化碳还原成了铜。"],
      ["现象", "澄清石灰水变浑浊——反应生成了二氧化碳。"],
      ["为什么要处理尾气？", "CO 有毒，直接排放会污染空气。"],
      ["为什么先停止加热，继续通 CO？", "防止灼热的铜重新被氧化成氧化铜，同时防止石灰水倒吸。"]],
    carbon: [["装置", "木炭粉和氧化铜粉末混合均匀后装进试管，加热；生成的气体通入澄清石灰水。"],
      ["为什么酒精灯要加网罩？", "使火焰集中，提高温度——木炭还原氧化铜需要高温。"],
      ["现象", "黑色粉末逐渐变成红色——氧化铜被木炭还原成了铜。"],
      ["现象", "澄清石灰水变浑浊——反应生成了二氧化碳。"],
      ["为什么试管口要略向下倾斜？", "防止冷凝水回流到热的试管底部，使试管炸裂。"],
      ["为什么先撤导管，再熄灭酒精灯？", "防止石灰水倒吸入热的试管，使试管炸裂。"]] };
  const KEY = {
    co: [["① 先通 CO，再加热"], ["② 黑色粉末变红"], ["③ 石灰水变浑浊"], ["④ 尾气点燃（CO 有毒）"], ["⑤ 先停止加热，", "继续通 CO 至冷却"]],
    co_b: [["① 先通 CO，再加热"], ["② 黑色粉末变红"], ["③ 石灰水变浑浊"], ["④ 气球收集尾气"], ["⑤ 先停止加热，", "继续通 CO 至冷却"]],
    carbon: [["① 酒精灯加网罩"], ["② 黑色粉末变红"], ["③ 石灰水变浑浊"], ["④ 试管口略向下倾斜"], ["⑤ 先撤导管，", "再熄灭酒精灯"]] };

  return {
    id: "chem-co-reduce", subject: "化学", module: "碳和碳的氧化物", title: "一氧化碳还原氧化铜",
    desc: "一氧化碳（尾气点燃或气球收集）或木炭还原氧化铜的实验：装置、操作顺序及原因、现象、尾气处理、停止实验的顺序、方程式，并按氧化铜质量算出铜和二氧化碳的质量。",
    kps: ["一氧化碳的还原性", "木炭的还原性", "一氧化碳还原氧化铜的操作顺序与尾气处理", "木炭还原氧化铜的装置要点", "固体减少的质量与氧元素质量的关系"],
    params: [
      { key: "exp", label: "实验", values: ["co_burn", "co_balloon", "carbon"], names: ["一氧化碳（尾气点燃）", "一氧化碳（尾气用气球收集）", "木炭"] },
      { key: "m", label: "氧化铜质量", min: 2, max: 24, step: 2, unit: "g" } ],
    presets: [
      { name: "一氧化碳还原氧化铜", p: { exp: "co_burn", m: 8 } },
      { name: "尾气用气球收集", p: { exp: "co_balloon", m: 4 } },
      { name: "木炭还原氧化铜", p: { exp: "carbon", m: 16 } },
      { name: "木炭还原 24 g 氧化铜", p: { exp: "carbon", m: 24 } } ],
    stepNames: ["实验装置", "加热之前", "加热反应", "检验产物", "安全要点", "停止实验", "方程式"],
    dur: [1400, 2000, 2600, 1800, 1600, 2400, 1600],
    caption(P, s){
      const co = P.exp !== "carbon", m = P.m;
      switch (s){
        case 0: return co ? "硬质玻璃管里放黑色的氧化铜粉末，左边通入一氧化碳，右边接澄清石灰水，最后处理尾气。"
          : "把木炭粉和氧化铜粉末（都是黑色）混合均匀装进试管，试管口略向下倾斜，导管通入澄清石灰水。";
        case 1: return co ? "<b>先通一会儿一氧化碳，再加热</b>，排尽管内空气，防止一氧化碳与空气混合，加热时发生爆炸。"
          : "酒精灯加上<b>网罩</b>，使火焰集中、提高温度，因为木炭还原氧化铜需要<b>高温</b>。";
        case 2: return co ? "加热后，<b>黑色粉末逐渐变成红色</b>：氧化铜失去氧，被一氧化碳还原成了铜。"
          : "加热一段时间后，<b>黑色粉末逐渐变成红色</b>：氧化铜被木炭还原成了铜。";
        case 3: return "<b>澄清石灰水变浑浊</b>，说明反应生成了二氧化碳。";
        case 4: return co ? (P.exp === "co_burn" ? "一氧化碳<b>有毒</b>。尾气用酒精灯<b>点燃</b>，一氧化碳燃烧生成二氧化碳，防止污染空气。" : "一氧化碳<b>有毒</b>。尾气用<b>气球收集</b>起来再处理，防止污染空气。")
          : "<b>试管口略向下倾斜</b>，防止冷凝水回流到热的试管底部，使试管炸裂。";
        case 5: return co ? "实验结束，<b>先熄灭酒精灯，继续通一氧化碳</b>直到玻璃管冷却，防止灼热的铜又被氧化。"
          : "实验结束，<b>先把导管从石灰水中撤出，再熄灭酒精灯</b>，防止石灰水倒吸，使热的试管炸裂。";
        default: return co ? `一氧化碳具有<b>还原性</b>。${num(m)} g 氧化铜全部被还原，得到 ${num(0.8 * m, 3)} g 铜，固体减少的 ${num(0.2 * m, 3)} g 就是氧元素的质量。`
          : `木炭具有<b>还原性</b>。${num(m)} g 氧化铜与 ${num(0.075 * m, 3)} g 木炭恰好反应，得到 ${num(0.8 * m, 3)} g 铜和 ${num(0.275 * m, 3)} g 二氧化碳。`;
      }
    },
    draw(g, P, s, k){
      const co = P.exp !== "carbon", t = s + k, m = P.m;
      const A = i => vis(s, k, i), a0 = A(0), a1 = A(1), a2 = A(2), a3 = A(3), a4 = A(4), a5 = A(5), a6 = A(6);
      T(g, 24, 38, co ? "一氧化碳还原氧化铜" : "木炭还原氧化铜", { size: 27, fill: "main", weight: 600, halo: false });
      S(g, "line", { x1: 24, y1: TABLE, x2: co ? 660 : 540, y2: TABLE, stroke: "ink", "stroke-width": 2.4 });
      const red = ease(sub(a2, 0.2, 0.95));                                   // 黑 → 红
      const powder = mixC(BLACK, COPPER, red);
      const heat = a2 > 0 ? (s === 2 ? ease(sub(k, 0, 0.2)) : 1) * (co ? 1 - ease(sub(a5, 0, 0.3)) : 1 - ease(sub(a5, 0.55, 0.85))) : 0;
      const capOn = co ? sub(a5, 0.1, 0.4) : sub(a5, 0.6, 0.9);
      const turbid = ease(sub(a3, 0, 0.8));

      if (co){
        // 铁架台
        S(g, "rect", { x: 104, y: TABLE - 10, width: 90, height: 10, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 2 });
        S(g, "line", { x1: 150, y1: TABLE - 10, x2: 150, y2: 240, stroke: "ink", "stroke-width": 5, "stroke-linecap": "round" });
        // 硬质玻璃管
        const tg = "M116 275 L394 275 L394 305 L116 305 Z";
        S(g, "path", { d: `M210 305 Q214 290 236 289 L264 289 Q286 290 290 305 Z`, fill: powder, stroke: "ink", "stroke-width": 1.2 });
        S(g, "path", { d: tg, fill: "none", stroke: "ink", "stroke-width": 2.6 });
        S(g, "rect", { x: 100, y: 278, width: 18, height: 24, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 2 });
        S(g, "rect", { x: 392, y: 278, width: 18, height: 24, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 2 });
        S(g, "rect", { x: 140, y: 268, width: 20, height: 44, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
        tube(g, [[54, 290], [104, 290]]);
        const outA = [[406, 290], [LX - 6, 290], [LX - 6, 404]];
        tube(g, outA);
        // 石灰水
        limeTube(g, LX, turbid, t, a1 > 0 && a5 < 1 ? 1 : (s === 5 ? 1 - k : 0));
        S(g, "rect", { x: LX - 21, y: 306, width: 42, height: 14, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
        // 尾气
        const outB = P.exp === "co_burn" ? [[LX + 7, 306], [LX + 7, 262], [590, 262], [590, 318]] : [[LX + 7, 306], [LX + 7, 262], [560, 262]];
        tube(g, outB);
        if (P.exp === "co_burn"){ lamp(g, 590, 64 * sub(a1, 0, 0.25)); path(g, "M584 318 L590 326 L596 318", { width: 2 }); }
        else { const r = 6 + 30 * clamp((t - 1) / 5, 0, 1);
          S(g, "ellipse", { cx: 560 + r, cy: 262, rx: r, ry: r * 0.82, fill: "altS", stroke: "alt", "stroke-width": 2.2 }); }
        // 主酒精灯
        lamp(g, 250, 52 * heat, capOn);
        // 气流
        const going = a1 > 0 ? sub(a1, 0, 0.2) * (s === 6 ? 0 : 1) : 0;
        if (going > 0){ flow(g, [[54, 290], [104, 290], [394, 290]], t, 10, going); flow(g, [...outA], t, 5, going * 0.9); flow(g, outB, t, 4, going * 0.9); }
        arrow(g, 24, 290, 48, 290, "main", 2.6, { head: 9, opacity: a0 });
        T(g, 40, 270, "CO", { size: 20, anchor: "middle", fill: "main", weight: 600, opacity: a0 });
        // 标注
        T(g, 250, 262, red > 0.5 ? "红色的铜" : "CuO（黑色）", { size: 18, anchor: "middle", fill: red > 0.5 ? "key" : "ink", weight: red > 0.5 ? 600 : 400, opacity: a0 });
        T(g, LX, 454, turbid > 0.5 ? "变浑浊" : "澄清石灰水", { size: 17, anchor: "middle", fill: turbid > 0.5 ? "key" : "ink", weight: turbid > 0.5 ? 600 : 400, opacity: a0 });
        if (a4 > 0){ const tx = P.exp === "co_burn" ? 590 : 596;
          T(g, tx, P.exp === "co_burn" ? 454 : 324, P.exp === "co_burn" ? "点燃尾气" : "气球收集尾气", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: a4 });
          if (s === 4) pulse(g, P.exp === "co_burn" ? [590, 318] : [596, 262], k, "key", 18); }
        T(g, 250, 454, "酒精灯", { size: 17, anchor: "middle", opacity: a0 });
      } else {
        // 木炭：试管口略向下倾斜
        const ang = 5, x0 = 112, y0 = 270, Lt = 222, rad = ang * Math.PI / 180, W = (lx, ly) => [x0 + lx * Math.cos(rad) - ly * Math.sin(rad), y0 + lx * Math.sin(rad) + ly * Math.cos(rad)];
        const mouth = W(Lt + 16, 0);
        // 铁架台
        S(g, "rect", { x: 236, y: TABLE - 10, width: 100, height: 10, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 2 });
        S(g, "line", { x1: 300, y1: TABLE - 10, x2: 300, y2: 236, stroke: "ink", "stroke-width": 5, "stroke-linecap": "round" });
        const tgp = S(g, "g", { transform: `translate(${x0},${y0}) rotate(${ang})` });
        S(tgp, "path", { d: `M20 15 Q16 4 34 3 L104 3 Q118 4 116 15 Z`, fill: powder, stroke: "ink", "stroke-width": 1.2 });
        S(tgp, "path", { d: `M${Lt} -15 L15 -15 A15 15 0 0 0 15 15 L${Lt} 15`, fill: "none", stroke: "ink", "stroke-width": 2.6 });
        S(tgp, "rect", { x: Lt - 4, y: -13, width: 20, height: 26, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 2 });
        const cp = W(178, 0);
        S(g, "rect", { x: cp[0] - 10, y: cp[1] - 22, width: 20, height: 44, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
        // 导管：撤出时竖直段缩短
        const lift = ease(sub(a5, 0, 0.45)), yEnd = lerp(404, 336, lift);
        tube(g, [mouth, [LX - 4, mouth[1]], [LX - 4, yEnd]]);
        limeTube(g, LX, turbid, t, a2 > 0 && lift < 0.5 ? (s === 2 ? sub(k, 0.2, 0.4) : 1) : 0);
        // 酒精灯 + 网罩
        lamp(g, 176, 62 * heat, capOn);
        const gz = S(g, "g", {});
        S(gz, "rect", { x: 156, y: 302, width: 40, height: 58, fill: "none", stroke: "ink", "stroke-width": 1.8 });
        for (let x = 163; x < 196; x += 7) S(gz, "line", { x1: x, y1: 302, x2: x, y2: 360, stroke: "aux", "stroke-width": 1 });
        for (let y = 312; y < 360; y += 10) S(gz, "line", { x1: 156, y1: y, x2: 196, y2: y, stroke: "aux", "stroke-width": 1 });
        if (s === 1) pulse(g, [176, 330], k, "key", 26);
        if (a2 > 0 && lift < 0.5) flow(g, [mouth, [LX - 4, mouth[1]], [LX - 4, yEnd]], t, 5, (s === 2 ? sub(k, 0.2, 0.4) : 1) * (1 - lift * 2));
        // 标注
        T(g, 180, 220, red > 0.5 ? "红色的铜" : "C 和 CuO（黑色）", { size: 18, anchor: "middle", fill: red > 0.5 ? "key" : "ink", weight: red > 0.5 ? 600 : 400, opacity: a0 });
        T(g, 106, 340, "网罩", { size: 17, anchor: "end", fill: a1 > 0 ? "key" : "ink", weight: a1 > 0 ? 600 : 400, opacity: a0 });
        S(g, "line", { x1: 110, y1: 334, x2: 154, y2: 330, stroke: "aux", "stroke-width": 1.4, opacity: a0 });
        T(g, LX, 454, turbid > 0.5 ? "变浑浊" : "澄清石灰水", { size: 17, anchor: "middle", fill: turbid > 0.5 ? "key" : "ink", weight: turbid > 0.5 ? 600 : 400, opacity: a0 });
        T(g, 176, 454, "酒精灯", { size: 17, anchor: "middle", opacity: a0 });
        if (a4 > 0){ const p0 = W(0, -26), p1 = W(Lt + 30, -26);
          S(g, "line", { x1: p0[0], y1: p0[1], x2: p0[0] + 240, y2: p0[1], stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "6 5", opacity: a4 });
          S(g, "line", { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], stroke: "key", "stroke-width": 2, opacity: a4 });
          T(g, p0[0] + 248, p0[1] + 2, "口略向下", { size: 17, fill: "key", weight: 600, opacity: a4 }); }
      }

      // 右上：操作要点（逐步累积）
      const keys = KEY[P.exp === "co_burn" ? "co" : P.exp === "co_balloon" ? "co_b" : "carbon"];
      const KX = co ? 684 : 590, KW = co ? 252 : 346;
      let ky = 96;
      if (a1 > 0){ S(g, "rect", { x: KX, y: 62, width: KW, height: 240, rx: 10, fill: "soft", opacity: sub(a1, 0, 0.3) });
        T(g, KX + 16, 88, "操作要点", { size: 20, weight: 600, fill: "main", halo: false, opacity: sub(a1, 0, 0.3) }); }
      ky = 122;
      keys.forEach((rows, i) => { const a = A(i + 1);
        rows.forEach((r, j) => { if (a > 0) T(g, KX + 16 + (j ? 24 : 0), ky, r, { size: 18, halo: false, fill: i === 4 || i === 0 ? "key" : "ink", weight: 600, opacity: sub(a, 0.1, 0.6) }); ky += 28; });
        ky += 4; });

      // 下方：为什么 / 结论
      const bx = 24, by = 470, bw = 912, bh = 112;
      S(g, "rect", { x: bx, y: by, width: bw, height: bh, rx: 10, fill: "soft" });
      const B = BOX[co ? "co" : "carbon"];
      for (let i = 0; i < 6; i++){
        const o = A(i) * (1 - A(i + 1)); if (o <= 0.01) continue;
        T(g, bx + 22, by + 38, B[i][0], { size: 21, weight: 600, fill: i === 0 ? "ink" : i === 2 || i === 3 ? "key" : "main", halo: false, opacity: o });
        let line = B[i][1];
        if (co && i === 4) line += P.exp === "co_burn" ? "用酒精灯点燃，使 CO 燃烧生成 CO_{2}。" : "用气球把尾气收集起来，再集中处理。";
        T(g, bx + 22, by + 78, line, { size: 19, halo: false, opacity: o });
      }
      if (a6 > 0){
        const o = a6;
        if (co) eqn(g, 480, by + 42, "CO + CuO", "Cu + CO_{2}", "△", { size: 27, opacity: o });
        else eqn(g, 480, by + 42, "C + 2CuO", "2Cu + CO_{2}↑", "高温", { size: 27, opacity: o });
        const q = co ? `${num(m)} g CuO 全部被还原，得到 Cu ${num(0.8 * m, 3)} g；固体减少的 ${num(0.2 * m, 3)} g 就是 CuO 中氧元素的质量`
          : `${num(m)} g CuO 与 ${num(0.075 * m, 3)} g C 恰好完全反应，得到 Cu ${num(0.8 * m, 3)} g，生成 CO_{2} ${num(0.275 * m, 3)} g（固体减少的质量）`;
        T(g, 480, by + 90, q, { size: 18, anchor: "middle", halo: false, opacity: sub(o, 0.4, 1), fill: "ok", weight: 600 });
      }
    }
  };
})());
