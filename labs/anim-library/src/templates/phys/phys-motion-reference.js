/* 参照物与运动的相对性：先以地面为参照物，再让画面跟着车走（换参照物），位移按速度真实计算 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, pulse } = JY;
  const SC = {
    train: { R: "列车", rows: ["乘客", "站台上的人"], R0: 60, S0: 60, LM: 560 },
    cars: { R: "甲车", rows: ["乙车", "路边的树"], R0: 120, S0: 280, LM: 560 },
    refuel: { R: "加油机", rows: ["受油机", "地面上的房屋"], R0: 330, S0: 330, LM: 600 } };
  const D = 260, TY = 428;                                        // 每步最大位移（像素）、表格上沿
  function build(P){
    const c = SC[P.scene], vR = P.v1, vS = P.scene === "cars" ? (P.v2 != null ? P.v2 : 25) : P.v1;
    const sc = D / Math.max(vR, vS), av = 96 / Math.max(vR, vS);   // 位移比例、速度箭头比例
    const rel = vS - vR;
    return { c, vR, vS, sc, av, rel };
  }
  const pos = (d, t) => ({ xR: d.c.R0 + d.vR * d.sc * t, xS: d.c.S0 + d.vS * d.sc * t, cam: t <= 1 ? 0 : d.vR * d.sc * (t - 1) });
  const tOf = (s, k) => s === 0 ? 0 : s === 1 ? ease(k) : s === 2 ? 1 + ease(k) : 2;
  const relWord = (d, num1) => Math.abs(d.rel) < 1e-9 ? "静止" : (d.rel > 0 ? "向前运动" : "向后运动") + num1;

  /* ---------- 画各种东西（x 是屏幕坐标） ---------- */
  function person(g, x, yFoot, o = {}){
    const gg = S(g, "g", { opacity: o.opacity, "stroke-dasharray": o.dash ? "5 4" : null });
    S(gg, "circle", { cx: x, cy: yFoot - 58, r: 9, fill: "bg", stroke: o.color || "ink", "stroke-width": 2.4 });
    S(gg, "path", { d: `M${x} ${yFoot - 49} L${x} ${yFoot - 22} M${x - 14} ${yFoot - 40} L${x} ${yFoot - 34} L${x + 14} ${yFoot - 40} M${x - 10} ${yFoot} L${x} ${yFoot - 22} L${x + 10} ${yFoot}`, fill: "none", stroke: o.color || "ink", "stroke-width": 2.6, "stroke-linecap": "round", "stroke-linejoin": "round" });
  }
  function train(g, x, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), y0 = 196, y1 = 290, L = 360, dash = o.ghost ? "7 6" : null;
    S(gg, "path", { d: `M${x} ${y0} L${x + L - 50} ${y0} Q${x + L} ${y0} ${x + L} ${y0 + 50} L${x + L} ${y1} L${x} ${y1} Z`, fill: o.ghost ? "none" : "soft", stroke: o.ghost ? "aux" : "main", "stroke-width": 2.6, "stroke-dasharray": dash });
    if (o.ghost) return gg;
    for (let i = 0; i < 5; i++) S(gg, "rect", { x: x + 20 + i * 62, y: y0 + 18, width: 44, height: 34, rx: 4, fill: "bg", stroke: "main", "stroke-width": 2 });
    S(gg, "path", { d: `M${x + L - 42} ${y0 + 10} Q${x + L - 8} ${y0 + 12} ${x + L - 6} ${y0 + 44} L${x + L - 42} ${y0 + 44} Z`, fill: "bg", stroke: "main", "stroke-width": 2 });
    // 乘客（第 5 个窗口）
    const px = x + 20 + 4 * 62 + 22;
    S(gg, "circle", { cx: px, cy: y0 + 33, r: 8, fill: "bg", stroke: "key", "stroke-width": 2.4 });
    S(gg, "path", { d: `M${px - 12} ${y0 + 52} Q${px} ${y0 + 38} ${px + 12} ${y0 + 52}`, fill: "none", stroke: "key", "stroke-width": 2.4 });
    S(gg, "line", { x1: x + 8, y1: y0 + 64, x2: x + L - 8, y2: y0 + 64, stroke: "main", "stroke-width": 2 });
    [40, 100, 260, 320].forEach(dx => S(gg, "circle", { cx: x + dx, cy: y1 + 8, r: 8, fill: "bg", stroke: "ink", "stroke-width": 2.4 }));
    T(gg, x + 120, y1 - 14, "列车", { size: 20, anchor: "middle", fill: "main", weight: 600, halo: false });
    return { px };
  }
  function car(g, x, y, name, color, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), w = 104, h = 44;
    S(gg, "rect", { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: 12, fill: o.ghost ? "none" : "soft", stroke: o.ghost ? "aux" : color, "stroke-width": 2.6, "stroke-dasharray": o.ghost ? "7 6" : null });
    if (o.ghost) return;
    S(gg, "rect", { x: x + 16, y: y - h / 2 + 6, width: 16, height: h - 12, rx: 4, fill: color, opacity: 0.35 });
    S(gg, "rect", { x: x - 38, y: y - h / 2 + 7, width: 12, height: h - 14, rx: 3, fill: color, opacity: 0.25 });
    T(gg, x - 8, y + 7, name, { size: 19, anchor: "middle", fill: color, weight: 600, halo: false });
  }
  function plane(g, x, y, L, h, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), c = o.ghost ? "aux" : o.color, f = o.ghost ? "none" : "soft", dash = o.ghost ? "7 6" : null;
    const x0 = x - L / 2, x1 = x + L / 2;
    S(gg, "path", { d: `M${x0 + 4} ${y - h * 0.5} L${x0 + L * 0.18} ${y - h * 0.5} L${x0 + L * 0.06} ${y - h * 1.8} L${x0 - 2} ${y - h * 1.8} Z`, fill: f, stroke: c, "stroke-width": 2.2, "stroke-linejoin": "round", "stroke-dasharray": dash });
    S(gg, "path", { d: `M${x0} ${y - h / 2} L${x1 - h * 0.9} ${y - h / 2} Q${x1} ${y - h / 2} ${x1} ${y} Q${x1} ${y + h / 2} ${x1 - h * 0.9} ${y + h / 2} L${x0 + 10} ${y + h / 2} Q${x0} ${y + h / 2} ${x0} ${y} Z`, fill: f, stroke: c, "stroke-width": 2.4, "stroke-dasharray": dash });
    if (o.ghost) return;
    S(gg, "path", { d: `M${x - L * 0.02} ${y + 2} L${x + L * 0.14} ${y + 2} L${x - L * 0.08} ${y + h * 1.5} L${x - L * 0.2} ${y + h * 1.5} Z`, fill: c, opacity: 0.35, stroke: c, "stroke-width": 1.6 });
    for (let i = 0; i < Math.floor(L / 40); i++) S(gg, "circle", { cx: x1 - h - 12 - i * 22, cy: y - h * 0.12, r: Math.min(3.5, h * 0.12), fill: c, opacity: 0.6 });
  }
  function house(g, x, yb, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), c = o.ghost ? "aux" : "key", dash = o.ghost ? "6 5" : null;
    S(gg, "rect", { x: x - 24, y: yb - 34, width: 48, height: 34, fill: o.ghost ? "none" : "soft", stroke: c, "stroke-width": 2.4, "stroke-dasharray": dash });
    S(gg, "path", { d: `M${x - 32} ${yb - 32} L${x} ${yb - 58} L${x + 32} ${yb - 32}`, fill: "none", stroke: c, "stroke-width": 2.4, "stroke-linejoin": "round", "stroke-dasharray": dash });
    if (!o.ghost) S(gg, "rect", { x: x - 7, y: yb - 20, width: 14, height: 20, fill: c, opacity: 0.4 });
  }
  function tree(g, x, y, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), c = o.ghost ? "aux" : o.mark ? "key" : "ok";
    S(gg, "circle", { cx: x, cy: y, r: 17, fill: o.ghost ? "none" : o.mark ? "keyS" : "okS", stroke: c, "stroke-width": o.mark ? 2.8 : 2, "stroke-dasharray": o.ghost ? "6 5" : null });
    if (!o.ghost) S(gg, "circle", { cx: x, cy: y, r: 4, fill: c });
  }

  /* 情景：t 是时间（0~2），返回关键位置 */
  function scene(g, P, d, t, s, k){
    const p = pos(d, t), cam = p.cam, X = wx => wx - cam, gh = s === 1 ? sub(k, 0, 0.15) : s >= 2 ? 0 : 0;
    const ghostLM = s >= 2 ? (s === 2 ? sub(k, 0, 0.15) : 1) : 0;
    const out = {};
    if (P.scene === "train"){
      S(g, "line", { x1: 0, y1: 308, x2: 960, y2: 308, stroke: "ink", "stroke-width": 3 });
      for (let i = Math.floor((cam - 40) / 40); i * 40 < cam + 1000; i++) S(g, "line", { x1: X(i * 40), y1: 308, x2: X(i * 40) - 8, y2: 318, stroke: "aux", "stroke-width": 2 });
      if (gh > 0) train(g, d.c.R0, { ghost: true, opacity: 0.8 * gh });
      const tr = train(g, X(p.xR));
      out.R = [X(p.xR) + 180, 243, 180]; out.S = [tr.px, 222, 0];
      S(g, "rect", { x: -10, y: 350, width: 980, height: 32, fill: "soft", stroke: "none" });
      S(g, "line", { x1: 0, y1: 350, x2: 960, y2: 350, stroke: "ink", "stroke-width": 2.6 });
      for (let i = Math.floor((cam - 90) / 90); i * 90 < cam + 1060; i++) S(g, "line", { x1: X(i * 90), y1: 352, x2: X(i * 90), y2: 382, stroke: "aux", "stroke-width": 1.6 });
      if (ghostLM > 0) person(g, d.c.LM, 350, { color: "aux", opacity: 0.7 * ghostLM, dash: true });
      person(g, X(d.c.LM), 350, { color: "key" });
      T(g, X(d.c.LM) + 16, 338, "站台上的人", { size: 18, fill: "key" });
      T(g, X(d.c.LM) - 150, 373, "站台", { size: 18, anchor: "middle", fill: "aux", halo: false });
      T(g, tr.px, 182, "乘客", { size: 18, anchor: "middle", fill: "key" });
      out.LM = [X(d.c.LM), 400];
    } else if (P.scene === "cars"){
      S(g, "rect", { x: -10, y: 212, width: 980, height: 136, fill: "soft" });
      S(g, "line", { x1: 0, y1: 212, x2: 960, y2: 212, stroke: "ink", "stroke-width": 2.6 });
      S(g, "line", { x1: 0, y1: 348, x2: 960, y2: 348, stroke: "ink", "stroke-width": 2.6 });
      for (let i = Math.floor((cam - 60) / 60); i * 60 < cam + 1020; i++) S(g, "line", { x1: X(i * 60), y1: 280, x2: X(i * 60) + 30, y2: 280, stroke: "aux", "stroke-width": 3 });
      for (let i = Math.floor((cam - 150) / 150); i * 150 < cam + 1110; i++){ tree(g, X(i * 150 + 40), 180); if (Math.abs(i * 150 + 110 - d.c.LM) > 1) tree(g, X(i * 150 + 110), 382); }
      if (ghostLM > 0) tree(g, d.c.LM, 382, { ghost: true, opacity: ghostLM });
      tree(g, X(d.c.LM), 382, { mark: true });
      T(g, X(d.c.LM) + 26, 389, "树", { size: 18, fill: "key" });
      if (gh > 0){ car(g, d.c.R0, 314, "", "main", { ghost: true, opacity: gh }); car(g, d.c.S0, 246, "", "alt", { ghost: true, opacity: gh }); }
      car(g, X(p.xR), 314, "甲车", "main"); car(g, X(p.xS), 246, "乙车", "alt");
      out.R = [X(p.xR), 314, 52]; out.S = [X(p.xS), 246, 52]; out.LM = [X(d.c.LM), 412];
    } else {
      for (let i = Math.floor((cam - 230) / 230); i * 230 < cam + 1190; i++){ const x = X(i * 230);
        S(g, "path", { d: `M${x - 90} 392 L${x - 20} 340 L${x + 40} 380 L${x + 80} 356 L${x + 140} 392`, fill: "shade", stroke: "aux", "stroke-width": 2, "stroke-linejoin": "round" }); }
      S(g, "line", { x1: 0, y1: 392, x2: 960, y2: 392, stroke: "ink", "stroke-width": 2.6 });
      if (ghostLM > 0) house(g, d.c.LM, 392, { ghost: true, opacity: ghostLM });
      house(g, X(d.c.LM), 392);
      T(g, X(d.c.LM) + 40, 384, "房屋", { size: 18, fill: "key" });
      const xr = X(p.xR), xs = X(p.xS) - 190;
      if (gh > 0){ plane(g, d.c.R0, 196, 240, 34, { ghost: true, opacity: gh }); plane(g, d.c.S0 - 190, 286, 130, 20, { ghost: true, opacity: gh }); }
      // 输油管：加油机机腹 → 锥套；受油机的受油管插进锥套
      plane(g, xr, 196, 240, 34, { color: "main" }); plane(g, xs, 286, 130, 20, { color: "alt" });
      const a = [xr - 56, 212], b = [xs + 96, 268];
      S(g, "path", { d: `M${a[0]} ${a[1]} Q${a[0] - 6} ${b[1] - 4} ${b[0]} ${b[1]}`, fill: "none", stroke: "ink", "stroke-width": 2.4 });
      S(g, "line", { x1: xs + 52, y1: 280, x2: xs + 88, y2: 268, stroke: "ink", "stroke-width": 2.4, "stroke-linecap": "round" });
      S(g, "path", { d: `M${b[0]} ${b[1] - 3} L${b[0] - 14} ${b[1] - 10} L${b[0] - 14} ${b[1] + 10} L${b[0]} ${b[1] + 3} Z`, fill: "bg", stroke: "ink", "stroke-width": 2 });
      T(g, xr + 10, 202, "加油机", { size: 19, anchor: "middle", fill: "main", weight: 600, halo: false });
      T(g, xs - 30, 323, "受油机", { size: 18, anchor: "middle", fill: "alt", weight: 600 });
      out.R = [xr, 196, 120]; out.S = [xs, 286, 66]; out.LM = [X(d.c.LM), 412];
    }
    return out;
  }

  return {
    id: "phys-motion-reference", subject: "物理", module: "机械运动", title: "参照物与运动的相对性",
    desc: "三种情景（列车与站台、同向行驶的两辆车、空中加油）：先以地面为参照物看谁在动，再换以车（飞机）为参照物、画面跟着它走，比较同一物体运动情况的变化，最后讲相对静止的条件。位移按速度真实计算。讲参照物、判断运动还是静止时用。",
    kps: ["参照物", "运动和静止的相对性", "相对静止的条件", "以不同参照物判断物体的运动情况"],
    params: [
      { key: "scene", label: "情景", values: ["train", "cars", "refuel"], names: ["列车与站台", "同向行驶的两辆车", "空中加油"] },
      { key: "v1", label: "列车或甲车的速度", min: 5, max: 30, step: 1, unit: "m/s" },
      { key: "v2", label: "乙车的速度（只用于两车）", min: 5, max: 30, step: 1, unit: "m/s", optional: true } ],
    presets: [
      { name: "列车与站台", p: { scene: "train", v1: 20 } },
      { name: "乙车比甲车快", p: { scene: "cars", v1: 15, v2: 25 } },
      { name: "乙车比甲车慢", p: { scene: "cars", v1: 25, v2: 10 } },
      { name: "两车速度相同", p: { scene: "cars", v1: 20, v2: 20 } },
      { name: "空中加油", p: { scene: "refuel", v1: 20 } } ],
    stepNames: ["情景", "以地面为参照物", "换一个参照物", "运动的相对性", "相对静止"],
    dur: [1400, 2600, 2600, 1600, 1600],
    caption(P, s){
      const d = build(P), R = d.c.R, r = d.c.rows, v1 = num(d.vR), v2 = num(d.vS), dv = num(Math.abs(d.rel));
      switch (s){
        case 0: return P.scene === "train" ? `列车以 ${v1} m/s 的速度驶过站台，车厢里坐着乘客，站台上站着一个人。乘客是运动的还是静止的？`
          : P.scene === "cars" ? `甲、乙两车在平直公路上同向行驶，甲车 ${v1} m/s，乙车 ${v2} m/s。乙车是运动的还是静止的？`
          : `加油机给受油机在空中加油，两架飞机沿同一方向、以相同的速度飞行。`;
        case 1: return `以<b>地面</b>为参照物：${r[0]}的位置在变，是<b>运动</b>的；${r[1]}的位置不变，是静止的。`;
        case 2: return `改以<b>${R}</b>为参照物（画面跟着${R}走）：${r[0]}${Math.abs(d.rel) < 1e-9 ? "位置不变，是<b>静止</b>的" : `<b>${relWord(d, "")}</b>`}；${r[1]}向后运动。`;
        case 3: return `同一个物体，选择的参照物不同，运动情况可能不同。这就是<b>运动和静止的相对性</b>。说物体运动还是静止，要先说明参照物。`;
        default: return Math.abs(d.rel) < 1e-9 ? `${R}和${r[0]}速度大小相同、方向相同，它们<b>相对静止</b>${P.scene === "refuel" ? "，这样才能顺利加油" : ""}。`
          : `两车速度不同（${v1} m/s 和 ${v2} m/s），乙车相对甲车在运动。只有速度大小、方向都相同，两车才<b>相对静止</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), t = tOf(s, k);
      T(g, 24, 38, "参照物与运动的相对性", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), gs = S(g, "g", { opacity: sub(a0, 0, 0.4) });
      const o = scene(gs, P, d, t, s, k);
      // 速度箭头
      const ar = (p, v, col, op) => { if (Math.abs(v) < 1e-9 || op <= 0) return; const L = Math.max(16, Math.abs(v) * d.av) * Math.sign(v), x = p[0] + Math.sign(v) * ((p[2] || 0) + 8);
        arrow(g, x, p[1], x + L, p[1], col, 3.2, { head: 12, opacity: op }); };
      if (s === 1){ const op = sub(k, 0, 0.15);
        ar(o.R, d.vR, "main", op); if (P.scene !== "train") ar(o.S, d.vS, "alt", op); }
      if (s >= 2){ const op = s === 2 ? sub(k, 0, 0.15) : 1;
        if (P.scene === "cars") ar(o.S, d.rel, "alt", op);
        ar(o.LM, -d.vR, "key", op); }
      // 上方横幅：参照物 / 结论
      const ban = (txt, op, col = "key", size = 24, y = 86) => { if (op > 0) T(g, 480, y, txt, { size, anchor: "middle", fill: col, weight: 600, opacity: op }); };
      const a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      ban("参照物：地面", sub(a1, 0, 0.2) * (1 - sub(a2, 0, 0.2)));
      ban("参照物：" + d.c.R + "（画面跟着" + d.c.R + "走）", sub(a2, 0.1, 0.3) * (1 - sub(a3, 0, 0.2)));
      ban("同一物体，参照物不同，运动情况可能不同", sub(a3, 0.1, 0.4) * (1 - sub(a4, 0, 0.2)));
      if (a4 > 0){ const same = Math.abs(d.rel) < 1e-9;
        ban("相对静止：速度大小相同、方向相同", sub(a4, 0.1, 0.4), "ok");
        ban(P.scene === "train" ? "乘客与列车速度相同，相对静止" : P.scene === "refuel" ? "受油机与加油机速度相同，相对静止" : same ? "两车速度相同，相对静止" : "两车速度不同（" + num(d.vR) + " m/s ≠ " + num(d.vS) + " m/s），不是相对静止",
          sub(a4, 0.4, 0.7), same ? "ok" : "key", 20, 120); }
      // 下方表格
      const tb = S(g, "g", { opacity: sub(a0, 0.3, 0.7) }), cx = [60, 250, 580, 900], ry = [TY, TY + 50, TY + 104, TY + 158];
      S(tb, "rect", { x: cx[0], y: ry[0], width: cx[3] - cx[0], height: ry[3] - ry[0], rx: 8, fill: "soft" });
      [1, 2].forEach(i => S(tb, "line", { x1: cx[0] + 10, y1: ry[i], x2: cx[3] - 10, y2: ry[i], stroke: "grid", "stroke-width": 2 }));
      [1, 2].forEach(i => S(tb, "line", { x1: cx[i], y1: ry[0] + 8, x2: cx[i], y2: ry[3] - 8, stroke: "grid", "stroke-width": 2 }));
      T(tb, (cx[0] + cx[1]) / 2, ry[0] + 33, "研究对象", { size: 20, anchor: "middle", fill: "aux", halo: false });
      T(tb, (cx[1] + cx[2]) / 2, ry[0] + 33, "以地面为参照物", { size: 21, anchor: "middle", weight: 600, halo: false });
      T(tb, (cx[2] + cx[3]) / 2, ry[0] + 33, "以" + d.c.R + "为参照物", { size: 21, anchor: "middle", weight: 600, halo: false });
      d.c.rows.forEach((r, i) => T(tb, (cx[0] + cx[1]) / 2, ry[i + 1] + 35, r, { size: 21, anchor: "middle", fill: i ? "key" : P.scene === "train" ? "key" : "alt", weight: 600, halo: false }));
      const sp = v => P.scene === "refuel" ? "" : "（" + num(v) + " m/s）";
      const cells = [["向前运动" + sp(d.vS), "静止"], [relWord(d, Math.abs(d.rel) < 1e-9 ? "" : sp(Math.abs(d.rel))), "向后运动" + sp(d.vR)]];
      const c1 = sub(a1, 0.7, 1), c2 = sub(a2, 0.7, 1);
      cells.forEach((col, j) => col.forEach((txt, i) => {
        const op = j ? c2 : c1; if (op <= 0) return;
        const still = txt === "静止", hl = a4 > 0 && j === 1 && i === 0;
        if (a3 > 0 && i === 0 && j === 1 && cells[0][0] !== cells[1][0]) S(g, "rect", { x: cx[2] + 8, y: ry[1] + 6, width: cx[3] - cx[2] - 16, height: ry[2] - ry[1] - 12, rx: 6, fill: still ? "okS" : "keyS", opacity: sub(a3, 0, 0.4) });
        T(g, (cx[j + 1] + cx[j + 2]) / 2, ry[i + 1] + 35, txt, { size: 21, anchor: "middle", fill: still ? "ok" : "ink", weight: still || hl ? 600 : 400, halo: false, opacity: op });
      }));
      if (s === 4 && Math.abs(d.rel) < 1e-9) pulse(g, o.S, k, "ok", 14);
    }
  };
})());
