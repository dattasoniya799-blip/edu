/* 二氧化碳的性质：四个课本实验 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, uid } = JY;

  const PURPLE = "#8E5AB5", RED = "#D9403A", CANDLE = "#F3E9CF", MURKY = "#E4E4DC";
  const TABLE = 472;

  /* ---------- 小工具 ---------- */
  const path = (g, d, o = {}) => S(g, "path", { d, fill: o.fill || "none", stroke: o.stroke === undefined ? "ink" : o.stroke, "stroke-width": o.width || 2.6,
    "stroke-linejoin": "round", "stroke-linecap": "round", opacity: o.opacity, "clip-path": o.clip, "stroke-dasharray": o.dash });
  function clipOf(g, d){ const id = uid("cp"); const cp = S(S(g, "defs", {}), "clipPath", { id }); S(cp, "path", { d }); return `url(#${id})`; }
  function tube(g, pts, o = {}){
    const d = pts.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join("");
    path(g, d, { width: 9, opacity: o.opacity }); path(g, d, { width: 4.6, stroke: "bg", opacity: o.opacity });
  }
  function bubbles(g, x0, x1, yb, yt, t, n, o = {}){
    if (yb - yt < 6) return;
    for (let i = 0; i < n; i++){ const ph = (t * (0.9 + (i % 3) * 0.25) + i * 0.618) % 1, x = x0 + (x1 - x0) * ((i * 0.37 + 0.13) % 1) + 3 * Math.sin(ph * 9 + i);
      S(g, "circle", { cx: x, cy: lerp(yb, yt, ph), r: 2.4 + (i % 3) * 0.9, fill: "bg", stroke: "ink", "stroke-width": 1.2, opacity: (o.opacity == null ? 1 : o.opacity) * (ph < 0.9 ? 1 : (1 - ph) / 0.1) }); }
  }
  function flame(g, x, y, h, o = {}){
    if (h <= 0.8) return; const w = h * 0.36;
    path(g, `M${x} ${y}C${x - w} ${y - h * 0.15} ${x - w * 0.8} ${y - h * 0.6} ${x} ${y - h}C${x + w * 0.8} ${y - h * 0.6} ${x + w} ${y - h * 0.15} ${x} ${y}Z`, { fill: "#F39C33", stroke: "ink", width: 1.2, opacity: o.opacity });
    path(g, `M${x} ${y - 1}C${x - w * 0.45} ${y - h * 0.15} ${x - w * 0.35} ${y - h * 0.4} ${x} ${y - h * 0.58}C${x + w * 0.35} ${y - h * 0.4} ${x + w * 0.45} ${y - h * 0.15} ${x} ${y - 1}Z`, { fill: "#FFE27A", stroke: "none", opacity: o.opacity });
  }
  function smoke(g, x, y, o){ path(g, `M${x} ${y} C${x - 9} ${y - 12} ${x + 8} ${y - 22} ${x - 3} ${y - 36}`, { stroke: "aux", width: 2, opacity: o }); }
  const hex2 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mixC = (a, b, t) => { const A = hex2(a), B = hex2(b); return "#" + A.map((v, i) => Math.round(lerp(v, B[i], clamp(t, 0, 1))).toString(16).padStart(2, "0")).join(""); };
  /* 集气瓶：口在 (cx, top)，底在 bottom */
  function jarPath(cx, top, bottom, hw = 44){ const nk = hw * 0.66;
    return `M${cx - nk} ${top} L${cx - nk} ${top + 12} L${cx - hw} ${top + 30} L${cx - hw} ${bottom - 12} Q${cx - hw} ${bottom} ${cx - hw + 12} ${bottom} L${cx + hw - 12} ${bottom} Q${cx + hw} ${bottom} ${cx + hw} ${bottom - 12} L${cx + hw} ${top + 30} L${cx + nk} ${top + 12} L${cx + nk} ${top}`; }
  /* 方程式（左对齐 x 起），返回宽度 */
  function eqn(g, x0, y, L, R, cond, o = {}){
    const size = o.size || 20, gg = S(g, "g", { opacity: o.opacity });
    const t1 = T(gg, 0, y, L, { size, weight: 600, halo: false, fill: o.fill }); let x = t1.getComputedTextLength() + 9;
    const cs = Math.max(15, Math.round(size * 0.7)), w = Math.max(size * 2, (cond || "").length * cs + 16);
    S(gg, "line", { x1: x, y1: y - size * 0.42, x2: x + w, y2: y - size * 0.42, stroke: o.fill || "ink", "stroke-width": 2 });
    S(gg, "line", { x1: x, y1: y - size * 0.18, x2: x + w, y2: y - size * 0.18, stroke: o.fill || "ink", "stroke-width": 2 });
    if (cond) T(gg, x + w / 2, y - size * 0.42 - 6, cond, { size: cs, anchor: "middle", halo: false, fill: o.fill });
    x += w + 9; const t2 = T(gg, x, y, R, { size, weight: 600, halo: false, fill: o.fill }); x += t2.getComputedTextLength();
    gg.setAttribute("transform", `translate(${x0},0)`);
    return x;
  }

  /* ---------- 各实验的文字（右栏笔记，按步出现） ---------- */
  const EXP = {
    candle: { title: "二氧化碳的性质 · 倾倒实验",
      notes: [
        ["阶梯架上放高、低两支燃着的蜡烛"],
        ["沿烧杯内壁慢慢倾倒 CO_{2}"],
        ["下层的蜡烛先熄灭，", "上层的蜡烛后熄灭"],
        ["CO_{2} 沉到杯底，由下往上充满烧杯，", "蜡烛周围没有了氧气，火焰熄灭"],
        ["密度比空气大（物理性质）；", "不能燃烧，也不支持燃烧（化学性质）"],
        ["灭火：既利用了它的物理性质，", "又利用了它的化学性质"] ] },
    litmus: { title: "二氧化碳的性质 · 石蕊纸花",
      notes: [
        ["四朵用紫色石蕊溶液染成紫色的", "干燥纸花"],
        ["按 Ⅰ、Ⅱ、Ⅲ、Ⅳ 分别处理（见图）"],
        ["Ⅰ、Ⅳ 变红；Ⅱ、Ⅲ 不变色"],
        ["水、CO_{2} 都不能使石蕊变红（Ⅱ、Ⅲ）；", "CO_{2} 与水反应生成碳酸，碳酸使石蕊变红", { eq: ["H_{2}O + CO_{2}", "H_{2}CO_{3}", ""] }],
        ["CO_{2} 能与水反应生成碳酸", "（化学性质）"],
        ["制汽水等碳酸饮料。碳酸不稳定：", { eq: ["H_{2}CO_{3}", "H_{2}O + CO_{2}↑", ""] }, "把纸花 Ⅳ 取出烘烤，又变回紫色"] ] },
    lime: { title: "二氧化碳的性质 · 与石灰水反应",
      notes: [
        ["试管里装澄清石灰水", "（氢氧化钙溶液）"],
        ["向澄清石灰水中通入 CO_{2}"],
        ["澄清石灰水变浑浊"],
        ["CO_{2} 与 Ca(OH)_{2} 反应，生成难溶于水", "的白色固体 CaCO_{3}", { eq: ["CO_{2} + Ca(OH)_{2}", "CaCO_{3}↓ + H_{2}O", ""] }],
        ["CO_{2} 能与氢氧化钙反应", "（化学性质）"],
        ["用澄清石灰水检验 CO_{2}；", "石灰浆抹墙，墙面慢慢变硬"] ] },
    bottle: { title: "二氧化碳的性质 · 软塑料瓶实验",
      notes: [
        ["收集满 CO_{2} 的软塑料瓶"],
        ["倒入约 1/3 体积的水，立即旋紧", "瓶盖，振荡"],
        ["塑料瓶变瘪"],
        ["CO_{2} 溶于水，瓶内气体减少、压强", "减小，外界大气压把瓶子压瘪"],
        ["CO_{2} 能溶于水（物理性质）", "仅凭这个实验不能证明 CO_{2} 与水反应"],
        ["制汽水；收集 CO_{2} 一般不用排水法"] ] } };
  const HEADS = [["装置", "ink"], ["操作", "ink"], ["现象", "key"], ["原理", "main"], ["性质", "ok"], ["用途", "alt"]];
  const NX = 572;

  function drawNotes(g, E, s, k){
    let y = 78;
    for (let i = 0; i < 6; i++){
      const a = vis(s, k, i); if (a <= 0) break;
      const o = sub(a, 0.1, 0.6), [h, col] = HEADS[i];
      S(g, "rect", { x: NX, y: y - 18, width: 40, height: 24, rx: 5, fill: col === "ink" ? "soft" : col + "S", opacity: o });
      T(g, NX + 20, y, h, { size: 17, anchor: "middle", weight: 600, fill: col, halo: false, opacity: o });
      E.notes[i].forEach(r => {
        if (typeof r === "string"){ T(g, NX + 50, y, r, { size: 17, halo: false, opacity: o, fill: i === 2 ? "key" : "ink", weight: i === 2 ? 600 : 400 }); y += 25; }
        else { y += 9; eqn(g, NX + 56, y, r.eq[0], r.eq[1], r.eq[2], { size: 19, opacity: sub(a, 0.3, 0.8) }); y += 27; }
      });
      y += 11;
    }
  }

  /* ---------- 实验一：倾倒二氧化碳 ---------- */
  function drawCandle(g, s, k){
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3);
    const bk = "M190 222 L198 230 L198 460 Q198 470 208 470 L392 470 Q402 470 402 460 L402 230 L410 222";
    // CO2 在烧杯里由下往上
    const lv = a2 > 0 ? lerp(468, 292, ease(sub(a2, 0, 0.92))) : 470;
    const clip = clipOf(g, "M198 226 L198 470 L402 470 L402 226 Z");
    if (lv < 468) S(g, "rect", { x: 190, y: lv, width: 220, height: 470 - lv, fill: "mainS", opacity: 0.85, "clip-path": clip });
    // 倾倒的气流
    const tilt = ease(sub(a1, 0, 0.45)), pour = sub(a1, 0.45, 1);
    if (pour > 0){
      const pts = [[404, 232], [392, 260], [390, 330], [390, 440], [384, 462], [330, 466], [260, 466]], n = pts.length - 1, m = pour * n;
      let d = "M404 232"; for (let i = 1; i <= n; i++){ if (i - 1 > m) break; const t = Math.min(1, m - (i - 1)), p = [lerp(pts[i - 1][0], pts[i][0], t), lerp(pts[i - 1][1], pts[i][1], t)]; d += `L${p[0]} ${p[1]}`; }
      path(g, d, { stroke: "main", width: 10, opacity: 0.35 * (1 - 0.6 * sub(a3, 0, 1)) });
    }
    // 阶梯架、蜡烛
    path(g, "M214 470 L214 430 L300 430 L300 360 L386 360 L386 470", { width: 4 });
    const cand = (x, top, base, lvl, out) => {
      S(g, "rect", { x: x - 9, y: top, width: 18, height: base - top, rx: 2, fill: CANDLE, stroke: "ink", "stroke-width": 2 });
      S(g, "line", { x1: x, y1: top, x2: x, y2: top - 6, stroke: "ink", "stroke-width": 2 });
      const f = clamp((lvl - (top - 18)) / 16, 0, 1);
      flame(g, x, top - 5, 28 * f * a0, {});
      if (f < 1 && s >= 2) smoke(g, x, top - 10, (1 - f) * 0.9);
      return f;
    };
    const fLow = cand(256, 392, 430, lv), fHigh = cand(343, 322, 360, lv);
    path(g, bk, { width: 2.8 });
    T(g, 300, 500, "烧杯", { size: 17, anchor: "middle", opacity: a0 });
    // 集气瓶：立着 → 倾斜
    const mx = lerp(498, 410, tilt), my = lerp(300, 226, tilt), ang = lerp(0, -128, tilt);
    const jg = S(g, "g", { transform: `translate(${mx},${my}) rotate(${ang})` });
    const jd = jarPath(0, 0, 168, 40);
    S(jg, "path", { d: jd + " Z", fill: "mainS", stroke: "none", opacity: 0.85 * (1 - 0.5 * pour) });
    path(jg, jd);
    if (tilt < 0.05) S(jg, "rect", { x: -28, y: -6, width: 56, height: 6, rx: 1.5, fill: "soft", stroke: "ink", "stroke-width": 1.6 });
    const jc = [mx + Math.sin(-ang * Math.PI / 180) * 100, my + Math.cos(ang * Math.PI / 180) * 100];
    T(g, jc[0], jc[1] + 7, "CO_{2}", { size: 19, anchor: "middle", fill: "main", weight: 600, opacity: a0 });
    // 现象标注
    if (a2 > 0){
      const o1 = 1 - fLow, o2 = 1 - fHigh;
      if (o1 > 0){ S(g, "line", { x1: 184, y1: 380, x2: 242, y2: 376, stroke: "aux", "stroke-width": 1.4, opacity: o1 }); T(g, 180, 386, "先熄灭", { size: 19, anchor: "end", fill: "key", weight: 600, opacity: o1 }); }
      if (o2 > 0){ S(g, "line", { x1: 184, y1: 306, x2: 329, y2: 306, stroke: "aux", "stroke-width": 1.4, opacity: o2 }); T(g, 180, 312, "后熄灭", { size: 19, anchor: "end", fill: "key", weight: 600, opacity: o2 }); }
    }
    if (a3 > 0){ for (let i = 0; i < 3; i++) arrow(g, 228 + i * 60, 462 - 0, 228 + i * 60, 462 - 34 * ease(a3), "main", 2.4, { head: 9, opacity: a3 * (1 - vis(s, k, 4)) }); }
    S(g, "line", { x1: 150, y1: TABLE, x2: 555, y2: TABLE, stroke: "ink", "stroke-width": 2.4 });
  }

  /* ---------- 实验二：石蕊纸花 ---------- */
  const CX = [104, 226, 348, 470];
  function petal(g, x, y, col, o = 1){
    const gg = S(g, "g", { opacity: o });
    S(gg, "line", { x1: x, y1: y + 6, x2: x, y2: y + 62, stroke: "aux", "stroke-width": 2.4 });
    for (let i = 0; i < 5; i++){ const a = -Math.PI / 2 + i * 2 * Math.PI / 5; S(gg, "circle", { cx: x + Math.cos(a) * 12, cy: y + Math.sin(a) * 12, r: 11, fill: col, stroke: "ink", "stroke-width": 1.4 }); }
    S(gg, "circle", { cx: x, cy: y, r: 7, fill: col, stroke: "ink", "stroke-width": 1.4 });
  }
  function sprayer(g, x, y, name, mist, tgt, o = 1){
    const gg = S(g, "g", { opacity: o });
    S(gg, "rect", { x: x - 13, y: y, width: 26, height: 40, rx: 5, fill: "liquid", stroke: "ink", "stroke-width": 2 });
    S(gg, "rect", { x: x - 5, y: y - 10, width: 10, height: 10, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
    S(gg, "line", { x1: x + 5, y1: y - 6, x2: x + 17, y2: y - 2, stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" });
    T(gg, x, y - 18, name, { size: 16, anchor: "middle" });
    if (mist > 0){ const nx = x + 18, ny = y - 2, base = Math.atan2(tgt[1] - ny, tgt[0] - nx), L = Math.hypot(tgt[0] - nx, tgt[1] - ny);
      for (let i = 0; i < 10; i++){ const f = ((i * 0.37) % 1), r = 6 + (L - 6) * ((mist * 1.7 + f) % 1), a = base + 0.5 * (((i * 0.61) % 1) - 0.5);
        S(gg, "circle", { cx: nx + Math.cos(a) * r, cy: ny + Math.sin(a) * r, r: 1.8, fill: "main", opacity: Math.sin(Math.PI * mist) }); } }
  }
  function drawLitmus(g, s, k){
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2);
    const names = [["喷稀醋酸"], ["喷水"], ["直接放入", "CO_{2} 中"], ["喷水后放入", "CO_{2} 中"]], red = [true, false, false, true];
    S(g, "line", { x1: CX[2] - 70, y1: TABLE, x2: CX[3] + 70, y2: TABLE, stroke: "ink", "stroke-width": 2.4, opacity: a0 });
    CX.forEach((x, i) => {
      T(g, x, 98, ["Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ"][i], { size: 24, anchor: "middle", weight: 600, fill: "main", opacity: a0 });
      const inJar = i >= 2;
      if (inJar){ const jd = jarPath(x, 300, 470, 44);
        S(g, "path", { d: jd + " Z", fill: "mainS", stroke: "none", opacity: 0.8 * a0 });
        T(g, x + 22, 460, "CO_{2}", { size: 16, anchor: "middle", fill: "main", weight: 600, opacity: a0 }); }
      // 喷：Ⅰ Ⅱ Ⅳ 在 a1 的前半段；放入：Ⅲ Ⅳ 在后半段
      const sp = i === 2 ? 0 : sub(a1, 0, 0.45), drop = inJar ? ease(sub(a1, 0.5, 0.95)) : 0;
      const fy = inJar ? lerp(214, 384, drop) : 250;
      const sy0 = inJar ? 214 : 250;
      if (i !== 2) sprayer(g, x - 54, sy0 - 22, i === 0 ? "稀醋酸" : "水", s === 1 ? sp : 0, [x - 10, sy0], a0 * (inJar ? 1 - drop * 0.6 : 1));
      const c = red[i] ? ease(sub(a2, 0.15, 0.85)) : 0;
      petal(g, x, fy, mixC(PURPLE, RED, c), a0);
      if (sp > 0 && i !== 2) for (let j = 0; j < 6; j++){ const r = (j * 0.53) % 1; S(g, "circle", { cx: x - 14 + 28 * r, cy: fy - 16 + 30 * ((j * 0.29) % 1), r: 1.8, fill: "main", opacity: 0.8 * (1 - drop) }); }
      if (inJar) path(g, jarPath(x, 300, 470, 44), { opacity: a0 });
      names[i].forEach((n, j) => T(g, x, 500 + j * 22, n, { size: 17, anchor: "middle", opacity: a0 }));
      if (a2 > 0) T(g, x, 560, red[i] ? "变红" : "不变色", { size: 20, anchor: "middle", weight: 600, fill: red[i] ? "key" : "aux", opacity: sub(a2, 0.5, 1) });
    });
  }

  /* ---------- 实验三：通入澄清石灰水 ---------- */
  function drawLime(g, s, k){
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), t = s + k;
    const cx = 300, td = `M${cx - 32} 196 L${cx - 32} 420 A32 32 0 0 0 ${cx + 32} 420 L${cx + 32} 196`;
    // 铁架台
    S(g, "rect", { x: 380, y: TABLE - 10, width: 130, height: 10, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 2 });
    S(g, "line", { x1: 470, y1: TABLE - 10, x2: 470, y2: 150, stroke: "ink", "stroke-width": 5, "stroke-linecap": "round" });
    S(g, "line", { x1: 470, y1: 240, x2: cx + 42, y2: 240, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round" });
    S(g, "rect", { x: cx + 32, y: 231, width: 10, height: 18, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
    S(g, "rect", { x: cx - 42, y: 231, width: 10, height: 18, rx: 2, fill: "shade", stroke: "ink", "stroke-width": 1.6 });
    const cl = clipOf(g, td + " Z");
    S(g, "rect", { x: cx - 40, y: 300, width: 80, height: 160, fill: "liquid", "clip-path": cl });
    const m = ease(sub(a2, 0, 0.85));
    if (m > 0){ S(g, "rect", { x: cx - 40, y: 300, width: 80, height: 160, fill: MURKY, opacity: 0.88 * m, "clip-path": cl });
      for (let i = 0; i < 44; i++) S(g, "circle", { cx: cx - 28 + (i * 7.3) % 56, cy: 306 + (i * 17.3) % 140, r: 1.8, fill: "aux", opacity: m, "clip-path": cl }); }
    path(g, td);
    if (a1 > 0){
      tube(g, [[110, 150], [cx, 150], [cx, 436]], { opacity: sub(a1, 0, 0.3) });
      if (s >= 1 && s <= 2) bubbles(g, cx - 10, cx + 10, 432, 306, t * 1.3, 8, { opacity: sub(a1, 0.3, 0.6) });
      arrow(g, 60, 150, 104, 150, "main", 2.6, { head: 10, opacity: sub(a1, 0.2, 0.5) });
      T(g, 82, 136, "CO_{2}", { size: 19, anchor: "middle", fill: "main", weight: 600, opacity: sub(a1, 0.2, 0.5) });
    }
    S(g, "line", { x1: 196, y1: 372, x2: cx - 34, y2: 352, stroke: "aux", "stroke-width": 1.4, opacity: a0 });
    T(g, 192, 378, m > 0.5 ? "变浑浊" : "澄清石灰水", { size: 18, anchor: "end", fill: m > 0.5 ? "key" : "ink", weight: m > 0.5 ? 600 : 400, opacity: a0 });
    if (a3 > 0){ S(g, "line", { x1: 196, y1: 432, x2: cx - 14, y2: 426, stroke: "aux", "stroke-width": 1.4, opacity: a3 });
      T(g, 192, 438, "白色固体 CaCO_{3}", { size: 18, anchor: "end", fill: "ink", opacity: a3 }); }
    S(g, "line", { x1: 60, y1: TABLE, x2: 540, y2: TABLE, stroke: "ink", "stroke-width": 2.4 });
  }

  /* ---------- 实验四：软塑料瓶 ---------- */
  function bottlePath(cx, c){
    // 左侧轮廓（自上而下），c=0 原样，c=1 压瘪
    const dent = y => c * 34 * Math.max(0, Math.sin(Math.PI * clamp((y - 292) / 160, 0, 1))) * (1 + 0.25 * Math.sin(y / 9));
    const L = [[cx - 16, 214], [cx - 16, 238], [cx - 40, 258], [cx - 60, 282]];
    for (let y = 292; y <= 452; y += 10) L.push([cx - 62 + dent(y), y]);
    L.push([cx - 56, 468]);
    const R = L.map(([x, y]) => [2 * cx - x, y]).reverse();
    return "M" + L.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L") + " L" + R.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L");
  }
  function drawBottle(g, s, k){
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), cx = 300;
    const pourW = sub(a1, 0, 0.5), cap = sub(a1, 0.5, 0.62), shake = sub(a1, 0.62, 1), c = ease(sub(a2, 0, 0.9));
    const wl = lerp(468, 394, ease(pourW));
    const ang = s === 1 ? 9 * Math.sin(shake * Math.PI * 6) * (1 - shake) : 0;
    const bg = S(g, "g", { transform: `rotate(${ang.toFixed(2)} ${cx} 468)` });
    const d = bottlePath(cx, c), cl = clipOf(bg, d + " Z");
    S(bg, "rect", { x: cx - 70, y: 214, width: 140, height: 260, fill: "mainS", opacity: 0.8, "clip-path": cl });
    if (wl < 467) S(bg, "rect", { x: cx - 70, y: wl, width: 140, height: 470 - wl, fill: "liquid", "clip-path": cl });
    path(bg, d + " Z", { width: 2.6 });
    T(bg, cx, 330, "CO_{2}", { size: 20, anchor: "middle", fill: "main", weight: 600 });
    if (cap > 0) S(bg, "rect", { x: cx - 20, y: lerp(186, 202, ease(cap)), width: 40, height: 18, rx: 3, fill: "key", stroke: "ink", "stroke-width": 1.8, opacity: cap });
    // 倒水
    if (s === 1 && pourW > 0 && pourW < 1){
      const bx = 200, by = 150, gg = S(g, "g", { transform: `translate(${bx},${by}) rotate(${lerp(-20, -62, ease(sub(pourW, 0, 0.3)))})` });
      S(gg, "rect", { x: -24, y: -10, width: 48, height: 60, fill: "liquid", stroke: "ink", "stroke-width": 2 });
      path(g, `M${bx + 34} ${by - 4} Q${cx} ${by - 6} ${cx} 214 L${cx} ${wl}`, { stroke: "main", width: 4, opacity: 0.6 });
    }
    T(g, cx, 500, "软塑料瓶", { size: 17, anchor: "middle", opacity: a0 });
    if (a1 > 0.5) T(bg, cx, 452, "水", { size: 18, anchor: "middle", fill: "main", weight: 600, opacity: sub(a1, 0.5, 0.7) });
    if (a2 > 0) T(g, cx, 182 - 6, "变瘪", { size: 21, anchor: "middle", fill: "key", weight: 600, opacity: sub(a2, 0.6, 1) });
    if (a3 > 0){
      [[318, -1], [372, -1], [418, -1], [318, 1], [372, 1], [418, 1]].forEach(([y, sd]) => {
        const x0 = cx + sd * 132, x1 = cx + sd * 72; arrow(g, x0, y, lerp(x0, x1, ease(a3)), y, "key", 3, { head: 11, opacity: a3 }); });
      T(g, cx - 160, 300, "大气压", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: a3 });
      T(g, cx + 160, 300, "大气压", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: a3 });
    }
    S(g, "line", { x1: 150, y1: TABLE, x2: 450, y2: TABLE, stroke: "ink", "stroke-width": 2.4 });
  }

  const DRAW = { candle: drawCandle, litmus: drawLitmus, lime: drawLime, bottle: drawBottle };

  return {
    id: "chem-co2-properties", subject: "化学", module: "碳和碳的氧化物", title: "二氧化碳的性质",
    desc: "人教版四个二氧化碳性质实验之一：倾倒二氧化碳使高低蜡烛熄灭、石蕊纸花四组对比、通入澄清石灰水、软塑料瓶加水变瘪。依次讲装置、操作、现象、原理（方程式）、性质和用途。",
    kps: ["二氧化碳的物理性质（密度比空气大、能溶于水）", "二氧化碳不能燃烧也不支持燃烧", "二氧化碳与水反应生成碳酸（石蕊纸花对比实验）", "二氧化碳与氢氧化钙反应", "二氧化碳的用途（灭火、制汽水）"],
    params: [
      { key: "exp", label: "实验", values: ["candle", "litmus", "lime", "bottle"], names: ["倾倒 CO₂，高低蜡烛", "石蕊纸花四组对比", "通入澄清石灰水", "软塑料瓶加水"] } ],
    presets: [
      { name: "倾倒二氧化碳（高低蜡烛）", p: { exp: "candle" } },
      { name: "石蕊纸花四组对比", p: { exp: "litmus" } },
      { name: "通入澄清石灰水", p: { exp: "lime" } },
      { name: "软塑料瓶变瘪", p: { exp: "bottle" } } ],
    stepNames: ["实验装置", "进行操作", "观察现象", "分析原理", "得出性质", "联系用途"],
    dur: [1300, 2600, 2400, 1600, 1300, 1300],
    caption(P, s){
      const C = {
        candle: ["烧杯里有阶梯形铁架，高、低两级上各放一支燃着的蜡烛。旁边是一瓶二氧化碳。",
          "拿开玻璃片，把二氧化碳<b>沿烧杯内壁慢慢倒入</b>烧杯。",
          "<b>下层的蜡烛先熄灭，上层的蜡烛后熄灭</b>。",
          "二氧化碳比空气重，先沉到杯底，再由下往上充满烧杯，下面的火焰先被它“淹没”。",
          "说明二氧化碳<b>密度比空气大</b>，<b>不能燃烧，也不支持燃烧</b>。",
          "所以二氧化碳可以<b>灭火</b>：既用到它的物理性质，又用到它的化学性质。"],
        litmus: ["取四朵用紫色石蕊溶液染成紫色的干燥纸花。",
          "Ⅰ 喷稀醋酸，Ⅱ 喷水，Ⅲ 直接放入二氧化碳中，Ⅳ 喷水后放入二氧化碳中。",
          "<b>Ⅰ 和 Ⅳ 变红</b>，Ⅱ 和 Ⅲ 不变色。",
          "Ⅱ、Ⅲ 说明水和 CO<sub>2</sub> 都不能使石蕊变红。Ⅳ 变红，是 CO<sub>2</sub> 与水反应生成的<b>碳酸</b>使石蕊变红。",
          "说明二氧化碳<b>能与水反应生成碳酸</b>，碳酸能使紫色石蕊变红。",
          "汽水里就有碳酸。碳酸<b>不稳定，容易分解</b>：把纸花 Ⅳ 取出烘烤，红色又变回紫色。"],
        lime: ["试管里装着澄清石灰水，也就是氢氧化钙溶液。",
          "向澄清石灰水中<b>通入二氧化碳</b>。",
          "澄清的石灰水<b>变浑浊</b>了。",
          "二氧化碳与氢氧化钙反应，生成<b>难溶于水的白色碳酸钙</b>，所以变浑浊。",
          "说明二氧化碳<b>能与氢氧化钙反应</b>。",
          "实验室用<b>澄清石灰水检验二氧化碳</b>；用石灰浆抹的墙，会慢慢变得坚硬。"],
        bottle: ["一个收集满二氧化碳的软塑料瓶。",
          "向瓶内倒入约 1/3 体积的水，<b>立即旋紧瓶盖</b>，振荡。",
          "<b>塑料瓶变瘪</b>了。",
          "二氧化碳溶于水，瓶内气体减少、压强减小，外面的大气压把瓶子压瘪。",
          "说明二氧化碳<b>能溶于水</b>。只凭这个实验，还不能证明它与水发生了反应。",
          "二氧化碳能溶于水，可用来制汽水；收集二氧化碳一般<b>不用排水法</b>。"] };
      return C[P.exp][s];
    },
    draw(g, P, s, k){
      const E = EXP[P.exp];
      T(g, 24, 38, E.title, { size: 27, fill: "main", weight: 600, halo: false });
      DRAW[P.exp](g, s, k);
      drawNotes(g, E, s, k);
    }
  };
})());
