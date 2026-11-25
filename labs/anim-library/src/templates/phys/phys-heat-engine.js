/* 汽油机的四个冲程：曲柄连杆按真实运动关系画，气门开闭、活塞方向随冲程变化 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, pulse } = JY;
  const CX = 280, BX0 = 210, BX1 = 350, WO0 = 196, WO1 = 364;   // 汽缸中线、内壁、外壁
  const HT = 70, CEIL = 140, WB = 352;                          // 缸盖顶、燃烧室顶、缸壁下端
  const CY = 430, R = 55, L = 165, FW = 66;                     // 曲轴中心、曲柄半径、连杆长、飞轮半径
  const IV = 238, EV = 2 * CX - IV, LMAX = 16, NP = 22;         // 进气门、排气门位置、最大升程、气体粒子数
  const ST = [
    { key: "intake", name: "吸气冲程", short: "吸气", iv: true, ev: false, down: true, en: "—" },
    { key: "compress", name: "压缩冲程", short: "压缩", iv: false, ev: false, down: false, en: "机械能 → 内能" },
    { key: "power", name: "做功冲程", short: "做功", iv: false, ev: false, down: true, en: "内能 → 机械能" },
    { key: "exhaust", name: "排气冲程", short: "排气", iv: false, ev: true, down: false, en: "—" } ];
  const rad = d => d * Math.PI / 180;
  const pinY = th => CY - (R * Math.cos(rad(th)) + Math.sqrt(L * L - R * R * Math.sin(rad(th)) ** 2));
  const crank = th => [CX + R * Math.sin(rad(th)), CY - R * Math.cos(rad(th))];
  const TOP0 = pinY(0) - 30, TOP1 = pinY(180) - 30;              // 上止点、下止点时活塞顶面
  const hash = i => { const v = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };
  // 按曲轴转角给出的气门升程（0~1），用于连续转动的画面
  const liftI = th => { const m = ((th % 720) + 720) % 720; return m <= 180 ? Math.min(1, m / 14) : m < 194 ? 1 - (m - 180) / 14 : 0; };
  const liftE = th => { const m = ((th % 720) + 720) % 720; return m >= 540 ? Math.min(1, (m - 540) / 14, (720 - m) / 14) : 0; };
  const strokeOf = th => clamp(Math.floor((((th % 720) + 720) % 720) / 180), 0, 3);
  const idx = P => ST.findIndex(x => x.key === P.ask);

  /* 当前步、进度下的发动机状态 */
  function state(P, s, k){
    const st = { th: 0, li: 0, le: 0, gas: 0, burnt: 0, hot: 0, spark: 0, cur: -1, flow: 0, flowK: 0, push: 0 };
    const mv = t => ease(sub(t, 0.1, 0.95));
    if (s === 1){ st.li = ease(sub(k, 0, 0.1)); st.th = 180 * mv(k); st.cur = 0; st.flow = st.li; st.flowK = k; }
    else if (s === 2){ st.li = 1 - sub(k, 0, 0.1); st.th = 180 + 180 * mv(k); st.cur = 1; st.hot = mv(k); }
    else if (s === 3){ st.th = 360 + 180 * ease(sub(k, 0.18, 0.95)); st.cur = 2; st.spark = k < 0.3 ? Math.sin(Math.PI * sub(k, 0, 0.3)) : 0; st.burnt = sub(k, 0.05, 0.2); st.hot = 1; st.push = sub(k, 0.15, 0.3); }
    else if (s === 4){ st.le = ease(sub(k, 0, 0.1)); st.th = 540 + 180 * mv(k); st.cur = 3; st.burnt = 1; st.flow = st.le; st.flowK = k; }
    else if (s === 5){ st.th = 720 * sub(k, 0.04, 1); st.li = liftI(st.th); st.le = s === 5 && k < 0.04 ? 1 - sub(k, 0, 0.04) : liftE(st.th); st.cur = k >= 1 ? -1 : strokeOf(st.th); }
    else if (s >= 6){ const i = idx(P); st.th = i * 180 + 60 + 60 * ease(k); st.li = liftI(st.th); st.le = liftE(st.th); st.cur = i; if (i === 2){ st.spark = 0.75; st.push = 1; } }
    // 气体：吸进去的粒子数随活塞下行增多；排气时随活塞上行减少
    const top = pinY(st.th) - 30, m = ((st.th % 720) + 720) % 720;
    if (s >= 5 || s === 0){
      const c = strokeOf(st.th);
      st.burnt = c >= 2 ? 1 : 0; st.hot = c === 1 ? (m - 180) / 180 : c === 2 ? 1 : 0;
      st.gas = c === 0 ? (top - TOP0) / (TOP1 - TOP0) : c === 3 ? (top - CEIL) / (TOP1 - CEIL) : 1;
      if (s === 0) st.gas = 0;
      if (s >= 5 && c === 0) st.flow = st.li; if (s >= 5 && c === 3) st.flow = st.le;
      st.flowK = m / 180; if (s === 6 && c === 2) st.burnt = 1;
    } else if (s === 1) st.gas = (top - TOP0) / (TOP1 - TOP0);
    else if (s === 4) st.gas = (top - CEIL) / (TOP1 - CEIL);
    else if (s >= 2) st.gas = 1;
    st.top = top; st.dir = s === 0 ? 0 : (m % 360) < 180 ? 1 : -1;     // 1 向下，-1 向上
    if (s >= 1 && s <= 4 && k >= 0.95) st.dir = ST[s - 1].down ? 1 : -1;
    if (s === 5 && k >= 1) st.dir = 0;
    st.ph = st.cur >= 0 ? st.cur : strokeOf(st.th);
    return st;
  }

  function valve(g, x, lift){
    const y = CEIL + lift * LMAX;
    S(g, "line", { x1: x, y1: 56 + lift * LMAX, x2: x, y2: y - 7, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round" });
    S(g, "polygon", { points: `${x - 10},${y - 8} ${x + 10},${y - 8} ${x + 17},${y} ${x - 17},${y}`, fill: "ink" });
  }
  function engine(g, st, op){
    const gg = S(g, "g", { opacity: op }), top = st.top, pin = [CX, top + 30], cp = crank(st.th);
    // 燃烧室里的气体
    const gasFill = st.burnt > 0 ? "keyS" : "mainS";
    if (st.gas > 0 || st.burnt > 0){
      S(gg, "rect", { x: BX0, y: CEIL, width: BX1 - BX0, height: top - CEIL, fill: "mainS", opacity: st.burnt ? 0 : clamp(st.gas, 0, 1) * (1 - st.hot * 0.4) });
      if (st.hot > 0 && !st.burnt) S(gg, "rect", { x: BX0, y: CEIL, width: BX1 - BX0, height: top - CEIL, fill: "keyS", opacity: st.hot * 0.75 });
      if (st.burnt > 0) S(gg, "rect", { x: BX0, y: CEIL, width: BX1 - BX0, height: top - CEIL, fill: gasFill, opacity: st.burnt * (st.ph === 3 ? 0.35 + 0.4 * clamp(st.gas, 0, 1) : 1) });
    }
    const n = Math.round(NP * clamp(st.gas, 0, 1)), pc = st.burnt >= 1 && st.ph === 3 ? "aux" : st.burnt > 0.5 ? "key" : "main";
    for (let i = 0; i < n; i++){ const u = hash(i), v = hash(i + 50);
      S(gg, "circle", { cx: BX0 + 8 + u * (BX1 - BX0 - 16), cy: CEIL + 6 + v * Math.max(0, top - CEIL - 12), r: 3.6, fill: pc }); }
    // 缸盖与气道
    S(gg, "rect", { x: WO0, y: HT, width: WO1 - WO0, height: CEIL - HT, fill: "soft", stroke: "ink", "stroke-width": 2.6 });
    [1, -1].forEach(sd => {
      const X = x => sd > 0 ? x : 2 * CX - x;
      S(gg, "polygon", { points: [[150, 84], [252, 84], [252, CEIL], [224, CEIL], [224, 108], [150, 108]].map(p => X(p[0]) + "," + p[1]).join(" "), fill: "bg" });
      S(gg, "path", { d: `M${X(150)} 84 L${X(252)} 84 L${X(252)} ${CEIL} M${X(150)} 108 L${X(224)} 108 L${X(224)} ${CEIL}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    });
    // 气流（进气、排气）
    if (st.flow > 0.3){
      const path = st.ph === 3 ? [[EV + 6, CEIL + 4], [EV + 6, 96], [2 * CX - 140, 96]] : [[140, 96], [IV + 6, 96], [IV + 6, CEIL + 4]];
      const segL = [Math.abs(path[1][0] - path[0][0]) + Math.abs(path[1][1] - path[0][1]), Math.abs(path[2][0] - path[1][0]) + Math.abs(path[2][1] - path[1][1])];
      for (let j = 0; j < 6; j++){ let t = ((st.flowK * 3 + j / 6) % 1) * (segL[0] + segL[1]);
        const p = t < segL[0] ? JY.geo.lerp(path[0], path[1], t / segL[0]) : JY.geo.lerp(path[1], path[2], (t - segL[0]) / segL[1]);
        S(gg, "circle", { cx: p[0], cy: p[1], r: 3.6, fill: pc === "aux" ? "aux" : "main", opacity: clamp((st.flow - 0.3) / 0.4, 0, 1) }); }
    }
    valve(gg, IV, st.li); valve(gg, EV, st.le);
    // 火花塞
    S(gg, "rect", { x: CX - 5, y: 36, width: 10, height: 10, fill: "ink" });
    S(gg, "rect", { x: CX - 9, y: 46, width: 18, height: 30, rx: 3, fill: "bg", stroke: "ink", "stroke-width": 2.2 });
    S(gg, "rect", { x: CX - 14, y: 76, width: 28, height: 12, fill: "ink" });
    S(gg, "line", { x1: CX, y1: 88, x2: CX, y2: CEIL + 6, stroke: "ink", "stroke-width": 3 });
    if (st.spark > 0){ const sp = S(gg, "g", { opacity: clamp(st.spark * 1.4, 0, 1) });
      for (let i = 0; i < 8; i++){ const a = i * Math.PI / 4, r1 = 4, r2 = (i % 2 ? 11 : 18) * (0.6 + 0.4 * st.spark);
        S(sp, "line", { x1: CX + Math.cos(a) * r1, y1: CEIL + 12 + Math.sin(a) * r1, x2: CX + Math.cos(a) * r2, y2: CEIL + 12 + Math.sin(a) * r2, stroke: "key", "stroke-width": 3, "stroke-linecap": "round" }); } }
    // 汽缸壁
    S(gg, "rect", { x: WO0, y: CEIL, width: BX0 - WO0, height: WB - CEIL, fill: "soft", stroke: "ink", "stroke-width": 2.6 });
    S(gg, "rect", { x: BX1, y: CEIL, width: WO1 - BX1, height: WB - CEIL, fill: "soft", stroke: "ink", "stroke-width": 2.6 });
    // 飞轮
    S(gg, "circle", { cx: CX, cy: CY, r: FW, fill: "none", stroke: "ink", "stroke-width": 5 });
    for (let i = 0; i < 3; i++){ const a = rad(st.th + 60 + i * 120);
      S(gg, "line", { x1: CX, y1: CY, x2: CX + Math.sin(a) * (FW - 2), y2: CY - Math.cos(a) * (FW - 2), stroke: "aux", "stroke-width": 3 }); }
    // 连杆、曲柄
    S(gg, "line", { x1: pin[0], y1: pin[1], x2: cp[0], y2: cp[1], stroke: "ink", "stroke-width": 13, "stroke-linecap": "round" });
    S(gg, "line", { x1: pin[0], y1: pin[1], x2: cp[0], y2: cp[1], stroke: "soft", "stroke-width": 7, "stroke-linecap": "round" });
    S(gg, "line", { x1: CX, y1: CY, x2: cp[0], y2: cp[1], stroke: "ink", "stroke-width": 12, "stroke-linecap": "round" });
    S(gg, "circle", { cx: cp[0], cy: cp[1], r: 5, fill: "bg", stroke: "ink", "stroke-width": 2 });
    S(gg, "circle", { cx: CX, cy: CY, r: 8, fill: "bg", stroke: "ink", "stroke-width": 3 });
    // 活塞
    S(gg, "rect", { x: BX0 + 1, y: top, width: BX1 - BX0 - 2, height: 56, rx: 3, fill: "obj", stroke: "ink", "stroke-width": 2.6 });
    [10, 18].forEach(d => S(gg, "line", { x1: BX0 + 1, y1: top + d, x2: BX1 - 1, y2: top + d, stroke: "ink", "stroke-width": 1.4 }));
    S(gg, "circle", { cx: pin[0], cy: pin[1], r: 6, fill: "bg", stroke: "ink", "stroke-width": 2.4 });
    // 燃气推活塞
    if (st.push > 0) for (let i = 0; i < 3; i++){ const x = BX0 + 30 + i * 40;
      arrow(gg, x, top - 30, x, top - 4, "key", 3, { head: 10, opacity: st.push }); }
    return gg;
  }

  function panelStroke(g, i, op, P, s){
    const t = ST[i], gg = S(g, "g", { opacity: op }), x = 560;
    T(gg, x, 118, s === 6 ? "这是哪个冲程？" : t.name, { size: 34, fill: "key", weight: 600, halo: false });
    const rows = [["进气门", t.iv ? "打开" : "关闭", t.iv ? "ok" : "aux"], ["排气门", t.ev ? "打开" : "关闭", t.ev ? "ok" : "aux"],
      ["活塞", t.down ? "向下运动" : "向上运动", "main"]];
    if (s === 6){ if (i === 2) rows.push(["火花塞", "产生电火花", "key"]); }
    else rows.push(["能量转化", t.en, t.en === "—" ? "aux" : "key"]);
    rows.forEach((r, j) => { T(gg, x, 178 + j * 46, r[0], { size: 23, halo: false }); T(gg, x + 120, 178 + j * 46, r[1], { size: 23, fill: r[2], weight: 600, halo: false }); });
    return gg;
  }
  function strip(g, cur, done, op, y = 400){
    const gg = S(g, "g", { opacity: op });
    ST.forEach((t, i) => { const x = 556 + i * 94, on = i === cur, dn = i < done;
      S(gg, "rect", { x, y, width: 84, height: 46, rx: 8, fill: on ? "keyS" : dn ? "soft" : "bg", stroke: on ? "key" : "aux", "stroke-width": on ? 2.6 : 1.6 });
      T(gg, x + 42, y + 31, t.short, { size: 21, anchor: "middle", fill: on ? "key" : dn ? "ink" : "aux", weight: on ? 600 : 400, halo: false });
      if (i < 3) T(gg, x + 89, y + 30, "›", { size: 20, anchor: "middle", fill: "aux", halo: false }); });
    return gg;
  }

  return {
    id: "phys-heat-engine", subject: "物理", module: "内能的利用", title: "汽油机的四个冲程",
    desc: "画出汽油机的汽缸、活塞、气门、火花塞和曲轴，按真实的曲柄连杆运动依次演示吸气、压缩、做功、排气四个冲程，讲工作循环、飞轮转速换算做功次数，最后按气门开闭和活塞方向判断指定的冲程。讲热机工作过程、做“判断是哪个冲程”“每秒做功几次”的题时用。",
    kps: ["汽油机的四个冲程", "冲程的判断（气门开闭、活塞运动方向）", "压缩冲程和做功冲程中的能量转化", "工作循环、飞轮转速与做功次数"],
    params: [
      { key: "ask", label: "最后判断的冲程", values: ["intake", "compress", "power", "exhaust"], names: ["吸气冲程", "压缩冲程", "做功冲程", "排气冲程"] },
      { key: "rpm", label: "飞轮转速", min: 600, max: 3600, step: 600, unit: "r/min" } ],
    presets: [
      { name: "判断做功冲程（2400 r/min）", p: { ask: "power", rpm: 2400 } },
      { name: "判断压缩冲程（1800 r/min）", p: { ask: "compress", rpm: 1800 } },
      { name: "判断吸气冲程（3000 r/min）", p: { ask: "intake", rpm: 3000 } },
      { name: "判断排气冲程（1200 r/min）", p: { ask: "exhaust", rpm: 1200 } },
      { name: "高转速（3600 r/min）", p: { ask: "power", rpm: 3600 } } ],
    stepNames: ["构造", "吸气冲程", "压缩冲程", "做功冲程", "排气冲程", "工作循环", "判断冲程"],
    dur: [1800, 2400, 2400, 2600, 2400, 5200, 2000],
    caption(P, s){
      const ps = P.rpm / 60, w = ps / 2, t = ST[idx(P)];
      switch (s){
        case 0: return `汽油机的汽缸顶部有进气门、排气门和火花塞，活塞通过连杆带动曲轴转动。活塞从汽缸一端运动到另一端叫做<b>一个冲程</b>。`;
        case 1: return `吸气冲程：<b>进气门打开、排气门关闭</b>，活塞向下运动，汽油和空气的混合物被吸进汽缸。`;
        case 2: return `压缩冲程：<b>两个气门都关闭</b>，活塞向上运动，压缩混合物，温度升高、压强增大，<b>机械能转化为内能</b>。`;
        case 3: return `做功冲程：火花塞产生电火花，混合物猛烈燃烧，高温高压的燃气推动活塞向下运动，<b>内能转化为机械能</b>。`;
        case 4: return `排气冲程：<b>进气门关闭、排气门打开</b>，活塞向上运动，把废气排出汽缸。`;
        case 5: return `一个工作循环有 4 个冲程，活塞往复 2 次，曲轴转 2 周，对外做功 1 次。转速 ${num(P.rpm)} r/min 即每秒 ${num(ps)} 转，<b>每秒做功 ${num(w)} 次</b>。`;
        default: return `判断冲程先看气门、再看活塞：${t.iv ? "进气门打开、排气门关闭" : t.ev ? "进气门关闭、排气门打开" : "两个气门都关闭"}，活塞${t.down ? "向下" : "向上"}${t.key === "power" ? "，火花塞点火" : ""}，是<b>${t.name}</b>。`;
      }
    },
    draw(g, P, s, k){
      T(g, 24, 38, "汽油机的四个冲程", { size: 27, fill: "main", weight: 600, halo: false });
      const st = state(P, s, k), a0 = vis(s, k, 0);
      engine(g, st, sub(a0, 0, 0.35));
      // 部件名称：第 1 步写出，之后只留两个气门
      const lab = (x, y, txt, p, anc, o, keep) => { const op = keep ? o : o * (1 - sub(vis(s, k, 1), 0, 0.3)); if (op <= 0) return;
        S(g, "line", { x1: anc === "end" ? x + 6 : x - 6, y1: y - 7, x2: p[0], y2: p[1], stroke: "aux", "stroke-width": 1.6, opacity: op });
        T(g, x, y, txt, { size: 19, anchor: anc, opacity: op }); };
      const lp = (i) => sub(a0, 0.3 + i * 0.08, 0.45 + i * 0.08);
      lab(160, 168, "进气门", [IV - 14, CEIL - 3], "end", lp(0), true);
      lab(406, 168, "排气门", [EV + 14, CEIL - 3], "start", lp(0), true);
      lab(352, 44, "火花塞", [CX + 11, 56], "start", lp(1));
      lab(150, 258, "汽缸", [WO0, 258], "end", lp(2));
      lab(150, 212, "活塞", [BX0 + 14, st.top + 28], "end", lp(3));
      lab(150, 322, "连杆", [CX - 5, 310], "end", lp(4));
      lab(150, 436, "曲轴", [CX - 12, CY + 2], "end", lp(5));
      lab(410, 470, "飞轮", [CX + FW * 0.8, CY + FW * 0.6], "start", lp(6));
      // 活塞运动方向、飞轮转向
      if (s >= 1 && st.dir){
        const y = st.top + 28, d = st.dir;
        arrow(g, 392, y - d * 26, 392, y + d * 26, "key", 3.4, { head: 12 });
        const ar = 82, a1 = -35, a2 = 35;
        JY.arc(g, [CX, CY], ar, a1, a2, { color: "aux", width: 2.4 });
        const e = rad(a2), tip = [CX + ar * Math.cos(e), CY + ar * Math.sin(e)], tg = [-Math.sin(e), Math.cos(e)];
        arrow(g, tip[0] - tg[0] * 12, tip[1] - tg[1] * 12, tip[0] + tg[0] * 2, tip[1] + tg[1] * 2, "aux", 2.4, { head: 10 });
      }
      // 右栏
      if (s === 0){
        const gg = S(g, "g", { opacity: sub(a0, 0.4, 0.8) });
        T(gg, 560, 118, "四冲程汽油机", { size: 34, fill: "key", weight: 600, halo: false });
        T(gg, 560, 178, "冲程：活塞从汽缸的一端", { size: 23, halo: false });
        T(gg, 560, 212, "运动到另一端", { size: 23, halo: false });
        T(gg, 560, 270, "一个工作循环有四个冲程：", { size: 23, halo: false });
        strip(gg, -1, 0, 1, 300);
      }
      if (s >= 1 && s <= 4){
        const i = s - 1, fin = sub(k, 0, 0.25);
        if (i > 0 && fin < 1) panelStroke(g, i - 1, 1 - fin, P, s);
        panelStroke(g, i, i === 0 ? 1 : fin, P, s);
        strip(g, i, i, 1);
        T(g, 560, 490, "曲轴转过 " + num(Math.round(st.th / 180 * 100) / 200, 2) + " 周", { size: 22, fill: "aux", halo: false });
      }
      if (s === 5){
        const fo = sub(k, 0, 0.12);
        if (fo < 1) panelStroke(g, 3, 1 - fo, P, 4);
        const gg = S(g, "g", { opacity: fo });
        T(gg, 560, 118, "一个工作循环", { size: 34, fill: "key", weight: 600, halo: false });
        strip(gg, st.cur, k >= 1 ? 4 : st.cur, 1, 146);
        T(gg, 560, 236, "活塞往复 2 次，曲轴转 2 周", { size: 23, halo: false });
        T(gg, 560, 274, "对外做功 1 次（只有做功冲程）", { size: 23, halo: false });
        T(gg, 560, 312, "其余三个冲程靠飞轮的惯性完成", { size: 21, fill: "aux", halo: false });
        T(g, 560, 490, "曲轴转过 " + num(Math.floor(st.th / 90 + 1e-9) / 4, 2) + " 周", { size: 22, fill: "aux", halo: false, opacity: k >= 1 ? 0 : fo });
        const a5 = sub(k, 0.9, 1);
        if (a5 > 0){ const gc = S(g, "g", { opacity: a5 }), ps = P.rpm / 60;
          S(gc, "rect", { x: 548, y: 350, width: 382, height: 152, rx: 10, fill: "soft" });
          T(gc, 564, 386, "转速 " + num(P.rpm) + " r/min = " + num(ps) + " r/s", { size: 22, halo: false });
          T(gc, 564, 424, "每秒：" + num(ps / 2) + " 个工作循环，" + num(ps * 2) + " 个冲程", { size: 22, halo: false });
          T(gc, 564, 470, "每秒对外做功 " + num(ps / 2) + " 次", { size: 26, fill: "key", weight: 600, halo: false }); }
      }
      if (s === 6){
        const i = idx(P), op = sub(k, 0, 0.3);
        panelStroke(g, i, op, P, 6);
        const a = sub(k, 0.5, 1);
        if (a > 0){
          const gc = S(g, "g", { opacity: a });
          S(gc, "rect", { x: 548, y: 380, width: 382, height: 96, rx: 10, fill: "soft" });
          T(gc, 739, 440, "→ 这是" + ST[i].name, { size: 30, anchor: "middle", fill: "key", weight: 600, halo: false });
        }
        if (k < 1) pulse(g, [i === 3 ? EV : IV, CEIL + 8], k, "key", 12);
      }
    }
  };
})());
