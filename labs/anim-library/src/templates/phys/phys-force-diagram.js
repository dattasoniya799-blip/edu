/* 力的示意图 —— 给出力的大小、方向（与水平方向的夹角）和作用点，一步步画出力的示意图，再讲力的三要素。
 * 线段长短与力的大小成正比（每牛 3.6 像素）；标注用矩形占位检测找空位，不压线、不压物体。 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, arrow, seg, dot, angleMark, pulse, card } = JY;
  const BOX = { x0: 250, x1: 450, y0: 290, y1: 430 }, GY = 430, PXN = 4;       // 木箱、地面、每牛的像素
  const CARD = [690, 132, 936, 336];                                           // 三要素卡片
  const BC = [350, 360], PTS = { center: BC, left: [250, 360], right: [450, 360], top: [350, 290] };
  const PNAME = { center: "物体中心", left: "左侧面中点", right: "右侧面中点", top: "上表面中点" };
  const PCAP = { center: "中心", left: "左侧面中点", right: "右侧面中点", top: "上表面中点" };
  const LS = 22;                                                               // 力的标注字号
  const rad = d => d * Math.PI / 180;

  /* ---------- 文字宽度估计与占位 ---------- */
  const cw = c => /[⺀-￿]/.test(c) ? 1 : /[A-Z]/.test(c) ? 0.7 : /[a-z]/.test(c) ? 0.53 : /[0-9]/.test(c) ? 0.56 : c === " " ? 0.28 : /[.,:;°]/.test(c) ? 0.32 : 0.62;
  function estW(s, size){ const re = /`([^`]*)`|_\{([^}]*)\}|\^\{([^}]*)\}|([^`_^]+|[_^])/g; let w = 0, m;
    while ((m = re.exec(String(s)))){ const t = m[1] != null ? m[1] : m[2] != null ? m[2] : m[3] != null ? m[3] : m[4], f = m[2] != null || m[3] != null ? 0.68 : 1;
      for (const c of t) w += size * f * cw(c); }
    return w * 1.05; }
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const segHit = (r, p, q, pad = 5) => { const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4) + 1;
    for (let i = 0; i <= n; i++){ const x = p[0] + (q[0] - p[0]) * i / n, y = p[1] + (q[1] - p[1]) * i / n;
      if (x > r[0] - pad && x < r[2] + pad && y > r[1] - pad && y < r[3] + pad) return true; } return false; };
  const inStage = r => r[0] >= 24 && r[1] >= 56 && r[2] <= 936 && r[3] <= 584;

  /* ---------- 方向的说法 ---------- */
  function dirInfo(a){
    a = ((a % 360) + 360) % 360;
    if (a === 0) return { word: "水平向右", short: "水平向右", ref: null };
    if (a === 90) return { word: "竖直向上", short: "竖直向上", ref: null };
    if (a === 180) return { word: "水平向左", short: "水平向左", ref: null };
    if (a === 270) return { word: "竖直向下", short: "竖直向下", ref: null };
    const right = a < 90 || a > 270, up = a < 180, deg = a < 90 ? a : a < 180 ? 180 - a : a < 270 ? a - 180 : 360 - a;
    const s = "斜向" + (right ? "右" : "左") + (up ? "上方" : "下方");
    return { word: `${s}，与水平方向成 ${num(deg)}°`, short: s, deg, ref: right ? 0 : 180 };
  }

  function build(P){
    const O = PTS[P.pt], L = P.F * PXN, d = [Math.cos(rad(P.ang)), -Math.sin(rad(P.ang))], tip = [O[0] + d[0] * L, O[1] + d[1] * L];
    const di = dirInfo(P.ang), occ = [[BOX.x0 - 4, BOX.y0 - 4, BOX.x1 + 4, BOX.y1 + 4], [60, GY - 3, 660, GY + 18], [20, 12, 210, 50], CARD];
    // 方向角：灰色虚线参考（水平方向）+ 角弧
    let ang = null;
    if (di.ref != null){
      const r = Math.min(40, L * 0.55), refEnd = [O[0] + (di.ref === 0 ? 1 : -1) * (r + 26), O[1]];
      const mid = rad(di.ref === 0 ? (P.ang > 270 ? P.ang - 360 : P.ang) / 2 : (180 + P.ang) / 2), lw = estW(num(di.deg) + "°", 17);
      const rectAt = lr => { const lp = [O[0] + Math.cos(mid) * lr, O[1] - Math.sin(mid) * lr]; return { lp, rect: [lp[0] - lw / 2 - 2, lp[1] - 10, lp[0] + lw / 2 + 2, lp[1] + 10] }; };
      let best = null;
      for (let lr = r + 17; lr <= r + 90 && !best; lr += 4){ const c = rectAt(lr); if (!segHit(c.rect, O, tip, 3) && !segHit(c.rect, O, refEnd, 2)) best = c; }
      ang = { r, refEnd, ...(best || rectAt(r + 19)) };
      occ.push(ang.rect);
    }
    // 力的标注：在箭头末端附近找空位
    const text = "`F` = " + num(P.F) + " N", w = estW(text, LS), h = LS * 1.05, hw = w / 2, hh = h / 2;
    const pp = [-d[1], d[0]], cands = [];
    const perpOff = Math.abs(pp[0]) * hw + Math.abs(pp[1]) * hh + 9, tipOff = Math.abs(d[0]) * hw + Math.abs(d[1]) * hh + 12;
    for (const t of [0.82, 1, 0.62, 0.45]) for (const sd of [1, -1]) cands.push([O[0] + d[0] * L * t + pp[0] * sd * perpOff, O[1] + d[1] * L * t + pp[1] * sd * perpOff]);
    cands.splice(2, 0, [tip[0] + d[0] * tipOff, tip[1] + d[1] * tipOff]);
    for (const dx of [-1, 1]) for (const dy of [-1, 1]) cands.push([tip[0] + dx * (hw + 10), tip[1] + dy * (hh + 10)]);
    const R = Math.hypot(hw, hh);
    for (const m of [1.15, 1.6, 2.2]) for (let i = 0; i < 16; i++){ const a = i * Math.PI / 8; cands.push([tip[0] + Math.cos(a) * R * m, tip[1] + Math.sin(a) * R * m]); }
    for (const m of [1.15, 1.6]) for (let i = 0; i < 16; i++){ const a = i * Math.PI / 8, c = [O[0] + d[0] * L / 2, O[1] + d[1] * L / 2]; cands.push([c[0] + Math.cos(a) * R * m, c[1] + Math.sin(a) * R * m]); }
    const rectOf = c => [c[0] - hw, c[1] - hh, c[0] + hw, c[1] + hh];
    const inBox = r => r[0] > BOX.x0 + 4 && r[2] < BOX.x1 - 4 && r[1] > BOX.y0 + 4 && r[3] < BOX.y1 - 4;
    const ok = (c, box) => { const r = rectOf(c); return inStage(r) && !occ.slice(1).some(o => hit(r, o)) && (!hit(r, occ[0]) || !box && inBox(r)) && !segHit(r, O, tip) && !(ang && segHit(r, O, ang.refEnd)); };
    const near = cands.slice(0, 13), far = cands.slice(13);
    let lab = near.find(c => ok(c, true)) || far.slice(0, 16).find(c => ok(c, true)) || near.find(c => ok(c, false)) || far.find(c => ok(c, false));
    if (!lab){ const free = cands.filter(c => inStage(rectOf(c)) && !segHit(rectOf(c), O, tip)); lab = free[0] || cands[0]; }
    const lr = rectOf(lab);
    return { O, L, d, tip, di, ang, text, lab, labIn: hit(lr, occ[0]) };
  }

  return {
    id: "phys-force-diagram", subject: "物理", module: "力", title: "力的示意图",
    desc: "给出力的大小、方向（与水平方向的夹角）和作用点，在木箱上一步步画出力的示意图（作用点→线段→箭头→标注），并讲力的三要素。画推力、拉力、压力等单个力的示意图时用。",
    kps: ["力的示意图", "力的三要素", "力的作用效果与三要素的关系"],
    params: [
      { key: "F", label: "力的大小", min: 10, max: 50, step: 1, unit: "N" },
      { key: "ang", label: "方向（从水平向右起，逆时针转过的角）", min: 0, max: 345, step: 15, unit: "°" },
      { key: "pt", label: "作用点", values: ["right", "left", "top", "center"], names: ["右侧面中点", "左侧面中点", "上表面中点", "物体中心"] } ],
    presets: [
      { name: "水平向右拉", p: { F: 30, ang: 0, pt: "right" } },
      { name: "斜向右上方拉（30°）", p: { F: 40, ang: 30, pt: "right" } },
      { name: "水平向左推", p: { F: 25, ang: 180, pt: "right" } },
      { name: "竖直向上提", p: { F: 50, ang: 90, pt: "top" } },
      { name: "斜向下推（30°）", p: { F: 25, ang: 330, pt: "left" } },
      { name: "作用点画在物体中心", p: { F: 20, ang: 135, pt: "center" } } ],
    stepNames: ["受力物体", "确定作用点", "沿方向画线", "末端画箭头", "标符号大小", "力的三要素"],
    caption(P, s){
      const di = dirInfo(P.ang), F = num(P.F);
      switch (s){
        case 0: return `木箱放在水平地面上。要画它受到的一个力 <i>F</i>：大小 ${F} N，方向${di.word}。`;
        case 1: return `先找<b>作用点</b>：这个力作用在木箱的${PCAP[P.pt]}，在那里画一个点。`;
        case 2: return `从作用点出发，<b>沿力的方向</b>（${di.short}）画一条线段。力越大，线段画得越长。`;
        case 3: return `在线段的末端画上<b>箭头</b>，箭头指的就是力的方向。`;
        case 4: return `在箭头旁标出力的符号和大小 <b><i>F</i> = ${F} N</b>，力的示意图就画好了。`;
        default: return `力的大小、方向、作用点叫做<b>力的三要素</b>，其中任何一个改变，力的作用效果都可能改变。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { O, L, d, tip, di, ang } = b;
      T(g, 24, 38, "力的示意图", { size: 27, fill: "main", weight: 600, halo: false });

      // 第 1 步：地面与木箱
      const a0 = vis(s, k, 0);
      const ga = S(g, "g", { opacity: sub(a0, 0, 0.5) });
      S(ga, "line", { x1: 70, y1: GY, x2: 650, y2: GY, stroke: "ink", "stroke-width": 2.6 });
      for (let x = 80; x <= 640; x += 18) S(ga, "line", { x1: x, y1: GY + 2, x2: x - 10, y2: GY + 13, stroke: "aux", "stroke-width": 1.6 });
      const bh = (BOX.y1 - BOX.y0) * easeOut(sub(a0, 0.3, 1));
      if (bh > 0){
        S(g, "rect", { x: BOX.x0, y: BOX.y1 - bh, width: BOX.x1 - BOX.x0, height: bh, rx: 3, fill: "obj", stroke: "ink", "stroke-width": 2.6 });
      }

      // 第 2 步：作用点（“作用点”字样在开始画线后淡出）
      const a1 = vis(s, k, 1), a2 = vis(s, k, 2);
      if (a1 > 0){
        if (s === 1) pulse(g, O, k, "key", 9);
        const tagA = a1 * (1 - sub(a2, 0, 0.4));
        if (tagA > 0){
          const away = P.pt === "center" ? [-0.6, -0.8] : JY.geo.unit(JY.geo.sub(O, BC)), dt = P.pt === "center" ? 46 : 62, tp = [O[0] + away[0] * dt, O[1] + away[1] * dt];
          const lead = [O[0] + away[0] * 12, O[1] + away[1] * 12], le = [O[0] + away[0] * (dt - 20), O[1] + away[1] * (dt - 20)];
          seg(g, lead, le, { color: "key", width: 1.8, opacity: tagA });
          const anc = away[0] > 0.3 ? "start" : away[0] < -0.3 ? "end" : "middle";
          T(g, tp[0] + (anc === "start" ? -6 : anc === "end" ? 6 : 0), tp[1] + (away[1] < -0.3 ? 0 : 7), "作用点", { size: 19, fill: "key", weight: 600, anchor: anc, opacity: tagA });
        }
      }

      // 第 3 步：方向角 + 线段
      if (a2 > 0){
        if (ang){
          const pa = sub(a2, 0, 0.4);
          seg(g, O, ang.refEnd, { color: "aux", width: 2.2, dash: "7 6", progress: ease(pa) });
          const ref = [O[0] + (di.ref === 0 ? 1 : -1) * 50, O[1]];
          angleMark(g, ref, O, tip, { r: ang.r, color: "alt", progress: sub(a2, 0.2, 0.5) });
          if (sub(a2, 0.3, 0.6) > 0) T(g, ang.lp[0], ang.lp[1] + 6, num(di.deg) + "°", { size: 17, anchor: "middle", fill: "alt", halo: false, opacity: sub(a2, 0.3, 0.6) });
        }
        const a3 = vis(s, k, 3);
        if (a3 <= 0) seg(g, O, tip, { color: "main", width: 3.6, progress: ease(sub(a2, ang ? 0.35 : 0, 1)) });
      }
      // 第 4 步：箭头
      const a3 = vis(s, k, 3);
      if (a3 > 0){
        const head = 4 + 11 * easeOut(a3);
        arrow(g, O[0], O[1], tip[0], tip[1], "main", 3.6, { head });
        if (s === 3) pulse(g, tip, a3, "main", 6);
      }
      // 第 5 步：标注
      const a4 = vis(s, k, 4);
      if (a4 > 0) T(g, b.lab[0], b.lab[1] + LS * 0.36, b.text, { size: LS, anchor: "middle", fill: "main", weight: 600, opacity: a4, halo: !b.labIn });

      // 作用点（压在线上面）
      if (a1 > 0) dot(g, O, { r: 5.5 * easeOut(Math.min(1, a1 * 1.6)), color: "key" });

      // 第 6 步：三要素卡片
      const a5 = vis(s, k, 5);
      if (a5 > 0){
        const [x0, y0, x1, y1] = CARD, cg = card(g, x0, y0, x1 - x0, y1 - y0, { opacity: a5 });
        S(cg, "rect", { x: x0, y: y0, width: 6, height: y1 - y0, fill: "key" });
        T(cg, x0 + 20, y0 + 38, "力的三要素", { size: 23, fill: "key", weight: 600, halo: false });
        const rows = [["大小", num(P.F) + " N"], ["方向", di.short]];
        if (di.ref != null) rows.push(["", "与水平成 " + num(di.deg) + "°"]);
        rows.push(["作用点", PNAME[P.pt]]);
        const gap = rows.length > 3 ? 36 : 42;
        rows.forEach((r, i) => { const y = y0 + 84 + i * gap;
          if (r[0]) T(cg, x0 + 20, y, r[0], { size: 20, fill: "aux", halo: false });
          T(cg, x0 + 90, y, r[1], { size: 20, halo: false }); });
        if (s === 5) pulse(g, O, sub(k, 0.4, 1), "key", 9);
      }
    }
  };
})());
