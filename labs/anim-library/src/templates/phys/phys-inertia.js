/* 惯性 —— 四个生活情景：急刹车前倾、突然启动后仰、击打棋子、拍打衣服除尘。
 * 统一讲法：原来的运动状态 → 一部分受力改变了运动状态 → 另一部分由于惯性保持原状 → 现象 → 理解惯性 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, pulse } = JY;
  const NAMES = { brake: "急刹车时乘客前倾", start: "突然启动时乘客后仰", coins: "击打一摞棋子", dust: "拍打衣服除尘" };
  const CARD_Y = 452;

  /* ---------- 公共 ---------- */
  function note(g, x, y, lines, o = {}){                 // 多行说明文字
    lines.forEach((l, i) => T(g, x, y + i * 26, l, { size: 20, anchor: o.anchor || "start", fill: o.fill || "ink", weight: o.weight || 400, opacity: o.opacity }));
  }
  function conclusionCard(g, op){
    const gg = S(g, "g", { opacity: op });
    S(gg, "rect", { x: 60, y: CARD_Y, width: 840, height: 132, rx: 10, fill: "soft" });
    S(gg, "rect", { x: 60, y: CARD_Y, width: 6, height: 132, fill: "key" });
    T(gg, 86, CARD_Y + 34, "惯性：一切物体都有保持原来运动状态不变的性质。", { size: 22, weight: 600, fill: "key", halo: false });
    T(gg, 86, CARD_Y + 72, "惯性的大小只与质量有关：质量越大，惯性越大；与速度、是否受力无关。", { size: 20, halo: false });
    T(gg, 86, CARD_Y + 110, "√ 可以说“由于惯性”“具有惯性”", { size: 20, fill: "ok", weight: 600, halo: false });
    T(gg, 470, CARD_Y + 110, "× 不能说“受到惯性”“惯性力”", { size: 20, fill: "key", weight: 600, halo: false });
  }

  /* ---------- 公交车（急刹车 / 突然启动） ---------- */
  const BX0 = 200, BX1 = 760, BY0 = 96, FLOOR = 332, BY1 = 352, ROAD = 386, FX = 480;
  function busDist(brake, s, k){                         // 车相对地面走过的距离（像素），用来让路面标线后退
    if (brake) return s === 0 ? 220 * k : s === 1 ? 220 + 110 * (1 - (1 - k) * (1 - k)) : 330;
    return s === 0 ? 0 : s === 1 ? 110 * k * k : 110 + 220 * (s - 2 + k);
  }
  function busSpeed(brake, s, k){ return brake ? (s === 0 ? 1 : s === 1 ? 1 - k : 0) : (s === 0 ? 0 : s === 1 ? k : 1); }
  function person(g, F, phi, o = {}){
    const legs = o.legs || "ink", up = o.up || "ink";
    const gg = S(g, "g", { transform: `rotate(${phi.toFixed(2)} ${F[0]} ${F[1]})` });
    const P = (x, y) => [F[0] + x, F[1] + y];
    const L = (a, b, c, w = 5) => S(gg, "line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: c, "stroke-width": w, "stroke-linecap": "round" });
    L(P(-9, 0), P(0, -64), legs); L(P(9, 0), P(0, -64), legs);
    L(P(-14, 0), P(-4, 0), legs, 6); L(P(4, 0), P(14, 0), legs, 6);
    L(P(0, -64), P(0, -124), up, 6);
    L(P(0, -118), P(-13, -76), up, 4); L(P(0, -118), P(13, -76), up, 4);
    S(gg, "circle", { cx: F[0], cy: F[1] - 142, r: 16, fill: "bg", stroke: up, "stroke-width": 4 });
    return gg;
  }
  function drawBus(g, P, s, k){
    const brake = P.scene === "brake", a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3);
    // 路面
    S(g, "line", { x1: 30, y1: ROAD, x2: 930, y2: ROAD, stroke: "ink", "stroke-width": 2.4 });
    const off = busDist(brake, s, k) % 80;
    for (let x = 30 - off; x < 930; x += 80){ const x0 = Math.max(30, x), x1 = Math.min(930, x + 40); if (x1 > x0) S(g, "line", { x1: x0, y1: ROAD + 18, x2: x1, y2: ROAD + 18, stroke: "aux", "stroke-width": 4 }); }
    // 车身
    S(g, "rect", { x: BX0, y: BY0, width: BX1 - BX0, height: BY1 - BY0, rx: 18, fill: "soft", stroke: "ink", "stroke-width": 3 });
    for (let i = 0; i < 5; i++){ const x = BX0 + 22 + i * 106; S(g, "rect", { x, y: BY0 + 20, width: 88, height: 64, rx: 6, fill: "mainS", stroke: "ink", "stroke-width": 2 }); }
    S(g, "line", { x1: BX0 + 8, y1: FLOOR, x2: BX1 - 8, y2: FLOOR, stroke: "ink", "stroke-width": 2.4 });
    S(g, "circle", { cx: BX1 - 14, cy: BY1 - 30, r: 7, fill: "key" });           // 车头灯：车头在右
    [300, 660].forEach(x => { S(g, "circle", { cx: x, cy: ROAD - 26, r: 26, fill: "ink" }); S(g, "circle", { cx: x, cy: ROAD - 26, r: 9, fill: "soft" }); });
    // 速度
    const v = busSpeed(brake, s, k);
    if (v > 0.02) { arrow(g, 430, 70, 430 + 130 * v, 70, "main", 3.4); T(g, 436 + 130 * v, 77, "`v`", { size: 21, fill: "main" }); }
    const state = brake ? (s === 0 ? "汽车向前行驶" : s === 1 && k < 1 ? "急刹车" : "汽车停下") : (s === 0 ? "汽车静止" : s === 1 && k < 1 ? "突然启动" : "汽车向前行驶");
    T(g, 936, 77, state, { size: 21, anchor: "end", fill: "main", weight: 600 });
    // 乘客：受力的脚、由于惯性的上身、倾斜
    const phi = (brake ? 1 : -1) * 15 * ease(a3);
    const legsCol = s >= 1 ? "key" : "ink", upCol = s >= 2 ? "main" : "ink";
    person(g, [FX, FLOOR], phi, { legs: legsCol, up: upCol });
    const side = brake ? -1 : 1, nx = FX + side * 34, anc = brake ? "end" : "start";   // 说明写在与倾倒方向相反的一侧
    if (a1 > 0){
      arrow(g, FX + side * 16, FLOOR - 7, FX + side * 76, FLOOR - 7, "alt", 3.4, { opacity: sub(a1, 0, 0.4), head: 11 });
      T(g, FX + side * 84, FLOOR - 1, "`f`", { size: 20, anchor: anc, fill: "alt", weight: 600, opacity: sub(a1, 0, 0.4) });
      note(g, nx, FLOOR - 48, ["脚受摩擦力", brake ? "随车停下" : "随车向前运动"], { anchor: anc, fill: "key", opacity: sub(a1, 0.3, 0.8) });
    }
    if (a2 > 0){
      note(g, nx, FLOOR - 112, ["上身由于惯性", brake ? "保持向前运动" : "保持静止"], { anchor: anc, fill: "main", weight: 600, opacity: sub(a2, 0, 0.5) });
      if (brake) arrow(g, FX + 26, FLOOR - 112, FX + 26 + 60 * sub(a2, 0.3, 1), FLOOR - 112, "main", 3.2, { head: 11, opacity: 1 - a3 * 0.6 });
    }
    if (a3 > 0){
      const head = [FX + Math.sin(phi * Math.PI / 180) * 142, FLOOR - Math.cos(phi * Math.PI / 180) * 142];
      T(g, head[0] - side * 28, head[1] + 12, brake ? "向前倾" : "向后仰", { size: 28, anchor: brake ? "start" : "end", fill: "key", weight: 600, opacity: sub(a3, 0.5, 1) });
    }
  }

  /* ---------- 一摞棋子 ---------- */
  const TOP = 402, PW = 112, PH = 26, SX = 480;
  function drawCoins(g, P, s, k){
    const n = P.n || 5, hit = Math.min(P.hit || 2, n - 1), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3);
    // 桌子
    S(g, "rect", { x: 150, y: TOP, width: 660, height: 14, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
    [180, 780].forEach(x => S(g, "line", { x1: x, y1: TOP + 14, x2: x, y2: CARD_Y - 10, stroke: "ink", "stroke-width": 4 }));
    const yOf = i => TOP - (i + 1) * PH;                // 第 i 个（从 0 数，最下面是 0）的上沿
    const piece = (x, y, col, op, dash) => S(g, "rect", { x: x - PW / 2, y, width: PW, height: PH - 2, rx: 9, fill: dash ? "none" : "obj", stroke: col, "stroke-width": dash ? 2 : 2.6, "stroke-dasharray": dash ? "6 5" : null, opacity: op });
    const hi = hit - 1, fall = PH * easeOut(a3) ** 1.6;     // 上面的棋子下落一格
    // 尺子
    const rY = yOf(hi) + PH / 2 - 4, rx1 = lerp(370, SX - PW / 2, ease(sub(a1, 0, 0.25))) - (a1 > 0.25 ? 18 * sub(a1, 0.3, 0.7) : 0);
    S(g, "rect", { x: rx1 - 230, y: rY, width: 230, height: 9, rx: 2, fill: "soft", stroke: "ink", "stroke-width": 2 });
    for (let x = rx1 - 220; x < rx1 - 4; x += 14) S(g, "line", { x1: x, y1: rY, x2: x, y2: rY + 4, stroke: "ink", "stroke-width": 1.2 });
    if (s === 0) arrow(g, 260, rY - 20, 330, rY - 20, "aux", 2.4, { head: 10, opacity: sub(k, 0.4, 1) });
    // 被击打的棋子飞出：先水平飞，再落到桌面滑一段停下
    const t = sub(a1, 0.22, 1), xEnd = 726, yStart = yOf(hi), yLand = yOf(0);
    const fx = lerp(SX, xEnd, easeOut(t)), fy = yStart + (yLand - yStart) * clamp((fx - (SX + PW / 2 + 10)) / 150, 0, 1) ** 2;
    // 原来的位置（虚线）
    if (a1 > 0.3 && a3 < 1) piece(SX, yStart, "aux", 1 - a3, true);
    for (let i = 0; i < n; i++){
      if (i === hi){ piece(fx, a1 > 0 ? fy : yStart, a1 > 0 && s >= 1 ? "key" : "ink", 1); continue; }
      const above = i > hi, y = yOf(i) + (above ? fall : 0);
      piece(SX, y, above && s >= 2 ? "main" : "ink", 1);
    }
    if (a1 > 0 && t > 0 && t < 1) [0, 1, 2].forEach(j => S(g, "line", { x1: fx - PW / 2 - 14 - j * 16, y1: fy + 6 + j * 6, x2: fx - PW / 2 - 4 - j * 12, y2: fy + 6 + j * 6, stroke: "aux", "stroke-width": 2 }));
    const topY = yOf(n - 1);
    if (a1 > 0) note(g, xEnd, yLand - 58, ["受到尺子的力", "飞了出去"], { anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0.5, 1) });
    if (a2 > 0) note(g, SX - PW / 2 - 22, topY + 20, ["上面的棋子", "由于惯性", "保持静止"], { anchor: "end", fill: "main", weight: 600, opacity: sub(a2, 0, 0.5) });
    if (a3 > 0){
      const gx = SX + PW / 2 + 14, gy = topY + fall + (n - hit) * PH / 2;
      arrow(g, gx, gy - 22, gx, gy + 26, "key", 3.4, { head: 11, opacity: sub(a3, 0, 0.3) });
      T(g, gx + 10, gy + 30, "`G`", { size: 21, fill: "key", weight: 600, opacity: sub(a3, 0, 0.3) });
      note(g, SX + PW / 2 + 52, Math.min(topY - 14, yLand - 112), ["在重力作用下", hit === 1 ? "落到桌面上" : "落到下面的棋子上"], { fill: "key", weight: 600, opacity: sub(a3, 0.4, 1) });
    }
  }

  /* ---------- 拍打衣服 ---------- */
  const PIV = [430, 104], RL = 300, RW = 14;
  const DUST = [[0.13, 4], [0.22, 8], [0.31, 3], [0.40, 7], [0.62, 5], [0.71, 9], [0.80, 4], [0.89, 7], [0.97, 3]];  // [沿衣服的位置, 离开衣服面的距离]
  function drawDust(g, P, s, k){
    const a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3);
    const swing = 11 * easeOut(sub(a1, 0.28, 0.75));            // 衣服被打后偏转的角度（屏幕顺时针，下端向左）
    const rot = (p, deg) => JY.geo.rot(p, PIV, deg * Math.PI / 180);
    // 晾衣绳
    S(g, "line", { x1: 120, y1: PIV[1] - 6, x2: 840, y2: PIV[1] - 6, stroke: "ink", "stroke-width": 2.4 });
    S(g, "circle", { cx: PIV[0], cy: PIV[1] - 6, r: 6, fill: "ink" });
    // 衣服（侧面看是一条厚布）
    const cloth = [[PIV[0] - RW / 2, PIV[1]], [PIV[0] + RW / 2, PIV[1]], [PIV[0] + RW / 2, PIV[1] + RL], [PIV[0] - RW / 2, PIV[1] + RL]].map(p => rot(p, swing));
    JY.poly(g, cloth, { fill: "obj", stroke: s >= 1 ? "key" : "ink", width: 2.6 });
    // 拍子：打在衣服中间偏上
    const hitY = 0.5, contact = rot([PIV[0] + RW / 2, PIV[1] + RL * hitY], swing);
    const back = 1 - ease(sub(a1, 0, 0.28)), hx = contact[0] + 8 + 90 * back, hy = contact[1] - 30 * back;
    S(g, "line", { x1: hx + 10, y1: hy + 6, x2: hx + 250, y2: hy + 126, stroke: "ink", "stroke-width": 7, "stroke-linecap": "round" });
    S(g, "ellipse", { cx: hx + 6, cy: hy, rx: 7, ry: 30, fill: "soft", stroke: "ink", "stroke-width": 2.6 });
    if (s === 0) arrow(g, hx + 60, hy - 40, hx + 14, hy - 40, "aux", 2.4, { head: 10, opacity: sub(k, 0.4, 1) });
    if (a1 > 0){
      const L = rot([PIV[0] - RW / 2, PIV[1] + RL * hitY], swing);
      arrow(g, L[0] - 4, L[1], L[0] - 70, L[1], "main", 3.6, { head: 12, opacity: sub(a1, 0.25, 0.5) });
      T(g, L[0] - 78, L[1] + 7, "`F`", { size: 21, anchor: "end", fill: "main", weight: 600, opacity: sub(a1, 0.25, 0.5) });
      note(g, PIV[0] - 70, PIV[1] + 46, ["衣服受力", "由静止变为运动"], { anchor: "end", fill: "key", weight: 600, opacity: sub(a1, 0.5, 1) });
    }
    // 灰尘：原来贴在衣服右面；衣服被打走后，它们留在原处，再落下
    DUST.forEach(([f, d], i) => {
      const p0 = [PIV[0] + RW / 2 + 4 + d * 0.3, PIV[1] + RL * f];
      const onCloth = rot([PIV[0] + RW / 2 + 4 + d * 0.3, PIV[1] + RL * f], swing);
      let p = s >= 1 && a1 > 0.28 ? p0 : onCloth;
      const drop = (34 + (i % 3) * 14) * Math.pow(a3, 1.6);
      p = [p[0] + (i % 2 ? 3 : -2) * a3, p[1] + drop];
      if (a3 > 0) S(g, "line", { x1: p0[0], y1: p0[1] + 4, x2: p[0], y2: p[1] - 5, stroke: "aux", "stroke-width": 1.4, "stroke-dasharray": "3 4" });
      S(g, "circle", { cx: p[0], cy: p[1], r: 4, fill: s >= 2 ? "key" : "aux" });
    });
    if (a2 > 0) note(g, 560, 150, ["灰尘由于惯性", "保持原来的静止状态", "和衣服分开了"], { fill: "main", weight: 600, opacity: sub(a2, 0, 0.5) });
    if (a3 > 0) note(g, PIV[0] + 44, PIV[1] + 298, ["灰尘在重力作用下", "落下"], { fill: "key", weight: 600, opacity: sub(a3, 0.4, 1) });
  }

  return {
    id: "phys-inertia", subject: "物理", module: "运动和力", title: "惯性",
    desc: "四个生活中的惯性现象（急刹车乘客前倾、突然启动后仰、击打一摞棋子、拍打衣服除尘），按“原来状态 → 一部分受力 → 另一部分由于惯性保持原状 → 现象”分步解释，最后讲惯性只与质量有关。",
    kps: ["惯性", "用惯性解释生活现象", "惯性的大小只与质量有关", "“由于惯性”与“受到惯性”的辨析"],
    params: [
      { key: "scene", label: "情景", values: ["brake", "start", "coins", "dust"], names: ["急刹车时乘客前倾", "突然启动时乘客后仰", "击打一摞棋子中的一个", "拍打衣服除尘"] },
      { key: "n", label: "棋子个数（只用于击打棋子）", min: 4, max: 6, step: 1, optional: true },
      { key: "hit", label: "被击打的棋子（从下往上数第几个）", min: 1, max: 3, step: 1, optional: true } ],
    presets: [
      { name: "急刹车时乘客前倾", p: { scene: "brake" } },
      { name: "突然启动时乘客后仰", p: { scene: "start" } },
      { name: "击打一摞棋子中的一个", p: { scene: "coins", n: 5, hit: 2 } },
      { name: "击打最下面的棋子", p: { scene: "coins", n: 4, hit: 1 } },
      { name: "拍打衣服除尘", p: { scene: "dust" } } ],
    stepNames: ["原来的状态", "受力的部分", "由于惯性", "出现的现象", "理解惯性"],
    dur: [1500, 1800, 1500, 1600, 1300],
    caption(P, s){
      const sc = P.scene, hit = Math.min(P.hit || 2, (P.n || 5) - 1);
      if (s === 4) return `惯性是物体保持原来运动状态不变的性质，一切物体都有惯性，大小只与<b>质量</b>有关。要说“由于惯性”，不能说“受到惯性”。`;
      const C = {
        brake: [`汽车载着乘客向前行驶，乘客和车一起<b>向前运动</b>。`,
          `汽车急刹车，乘客的脚受到车厢地板的摩擦力，<b>随车一起停下</b>。`,
          `乘客的上身<b>由于惯性</b>，仍要保持原来的运动状态，继续向前运动。`,
          `脚停下了而上身还在向前，乘客<b>向前倾</b>。所以乘车要系好安全带、扶好扶手。`],
        start: [`汽车停在站台，乘客和车都处于<b>静止</b>状态。`,
          `汽车突然启动，乘客的脚受到车厢地板的摩擦力，<b>随车一起向前运动</b>。`,
          `乘客的上身<b>由于惯性</b>，仍要保持原来的静止状态。`,
          `脚随车向前了而上身还留在原处，乘客<b>向后仰</b>。`],
        coins: [`一摞棋子静止在桌面上。用尺子迅速击打从下往上数第 ${hit} 个棋子。`,
          `被击打的棋子受到尺子的力，<b>运动状态改变</b>，飞了出去。`,
          `上面的棋子没有受到这个力，<b>由于惯性</b>仍保持原来的静止状态，留在原处。`,
          `它们在<b>重力</b>作用下竖直落下，落到${hit === 1 ? "桌面" : "下面的棋子"}上，整摞棋子不会倒。`],
        dust: [`衣服和附在它表面的灰尘原来都<b>静止</b>。`,
          `用力拍打衣服，衣服受到力，<b>由静止变为运动</b>。`,
          `灰尘没有受到拍打的力，<b>由于惯性</b>仍保持原来的静止状态，于是和衣服分离。`,
          `离开衣服的灰尘在<b>重力</b>作用下落下，衣服就被拍干净了。`] };
      return C[sc][s];
    },
    draw(g, P, s, k){
      T(g, 24, 38, "惯性：" + NAMES[P.scene], { size: 27, fill: "main", weight: 600, halo: false });
      if (P.scene === "brake" || P.scene === "start") drawBus(g, P, s, k);
      else if (P.scene === "coins") drawCoins(g, P, s, k);
      else drawDust(g, P, s, k);
      const a4 = vis(s, k, 4);
      if (a4 > 0) conclusionCard(g, a4);
    }
  };
})());
