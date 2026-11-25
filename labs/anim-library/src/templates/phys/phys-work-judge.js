/* 做功的两个必要因素：按情景逐条判断“有没有力、有没有距离、是不是沿力的方向”，再用 W = Fs 计算 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, seg, poly, dot, pulse, rightAngle } = JY;
  const GY = 420, PXM = 34, LIFTM = 22, CX0 = 612, CW = 324, PS = 1.22;        // 地面、水平每米像素、楼高每米像素、右侧卡片
  const FSC = 0.25;                                                   // 力的箭头：每牛像素

  /* 每种情景的文字 */
  const SC = {
    push_still: { obj: "箱子", fName: "推力", type: "有力无距离：劳而无功", work: false },
    carry:      { obj: "水桶", fName: "提力", type: "力与距离垂直：垂直无功", work: false },
    ball:       { obj: "足球", fName: "脚的力", type: "有距离无力：不劳无功", work: false },
    push_move:  { obj: "箱子", fName: "推力", type: "沿力的方向移动了距离", work: true },
    lift:       { obj: "箱子", fName: "向上的力", type: "竖直方向上升了高度", work: true } };

  function derive(P){
    const c = SC[P.scene], F = P.F, s = P.s;
    const Fon = P.scene !== "ball";                                   // 人对物体有没有力
    const moved = P.scene !== "push_still";                           // 有没有移动
    const sPar = P.scene === "push_move" || P.scene === "lift" ? s : 0; // 在力的方向上移动的距离
    const W = Fon ? F * sPar : 0;
    return { ...c, Fon, moved, sPar, W };
  }

  /* 画一个人：x 是两脚中点，yf 是脚底；lean 身体前倾；hand 两手的位置；walk 走路相位 */
  function person(g, x, yf, o = {}){
    const lean = (o.lean || 0) * PS, w = o.walk || 0, gg = S(g, "g", { opacity: o.opacity });
    const head = [x + lean, yf - 92 * PS], sh = [x + lean * 0.8, yf - 76 * PS], hip = [x, yf - 42 * PS];
    const st = { color: "ink", width: 3.4 };
    seg(gg, hip, [x - (11 - w * 9) * PS, yf], st); seg(gg, hip, [x + (11 - w * 9) * PS, yf], st);
    seg(gg, sh, hip, st);
    const hand = o.hand || [x + lean * 0.6 + 6, yf - 44 * PS];
    const el = [lerp(sh[0], hand[0], 0.5) - 3, lerp(sh[1], hand[1], 0.5) + 8];
    poly(gg, [sh, el, hand], { close: false, stroke: "ink", width: 3.4 });
    S(gg, "circle", { cx: head[0], cy: head[1], r: 12 * PS, fill: "bg", stroke: "ink", "stroke-width": 3 });
    return gg;
  }
  function box(g, cx, yb, w, h, o = {}){
    return S(g, "rect", { x: cx - w / 2, y: yb - h, width: w, height: h, rx: 3, fill: o.ghost ? "none" : "obj", stroke: o.ghost ? "aux" : "ink",
      "stroke-width": o.ghost ? 2 : 2.6, "stroke-dasharray": o.ghost ? "7 6" : null, opacity: o.opacity });
  }
  function bucket(g, cx, ytop, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), w1 = 36, w2 = 28, h = 38;
    if (!o.ghost) poly(gg, [[cx - w1 / 2 + 2, ytop + 9], [cx + w1 / 2 - 2, ytop + 9], [cx + w2 / 2, ytop + h], [cx - w2 / 2, ytop + h]], { fill: "liquid", stroke: "none" });
    poly(gg, [[cx - w1 / 2, ytop], [cx + w1 / 2, ytop], [cx + w2 / 2, ytop + h], [cx - w2 / 2, ytop + h]], { stroke: o.ghost ? "aux" : "ink", dash: o.ghost ? "7 6" : null, width: o.ghost ? 2 : 2.6 });
    JY.arc(gg, [cx, ytop], w1 / 2, 180, 360, { color: o.ghost ? "aux" : "ink", width: 2, dash: o.ghost ? "5 5" : null });
    return gg;
  }
  function ball(g, c, rot, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), r = 17;
    S(gg, "circle", { cx: c[0], cy: c[1], r, fill: o.ghost ? "none" : "bg", stroke: o.ghost ? "aux" : "ink", "stroke-width": o.ghost ? 2 : 2.6, "stroke-dasharray": o.ghost ? "6 5" : null });
    if (!o.ghost){ const pts = []; for (let i = 0; i < 5; i++){ const a = rot + i * 2 * Math.PI / 5; pts.push([c[0] + Math.cos(a) * 7, c[1] + Math.sin(a) * 7]); }
      poly(gg, pts, { fill: "ink", stroke: "none" });
      for (let i = 0; i < 5; i++){ const a = rot + i * 2 * Math.PI / 5; seg(gg, [c[0] + Math.cos(a) * 7, c[1] + Math.sin(a) * 7], [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r], { width: 1.6 }); } }
    return gg;
  }
  /* 楼梯：从 x0 到 x1 共 n 级，总高 H；顶上平台到 x2 */
  const ST = { x0: 160, x1: 440, x2: 560 };
  function stairY(x, H, n){
    if (x <= ST.x0) return GY; if (x >= ST.x1) return GY - H;
    const i = Math.floor((x - ST.x0) / ((ST.x1 - ST.x0) / n)); return GY - H * (i + 1) / n;
  }

  /* 情景里物体在进度 t（0 起点，1 终点）时的位置。返回 { personX, personY, obj:[x,y] 物体中心, fAt:[x,y] 力的作用点, ... } */
  function scene(P, t){
    const L = P.s * PXM;
    switch (P.scene){
      case "push_still": { const shake = t > 0 && t < 1 ? Math.sin(t * 40) * 2.2 * Math.sin(Math.PI * t) : 0;
        const cx = 300 + shake; return { px: 200, py: GY, lean: 16, hand: [cx - 58, GY - 58], obj: [cx, GY - 52], w: 116, h: 104, start: [300, GY - 52] }; }
      case "push_move": { const cx = 180 + L * ease(t); return { px: cx - 92, py: GY, lean: 14, hand: [cx - 46, GY - 48], walk: Math.sin(t * P.s * 5), obj: [cx, GY - 41], w: 92, h: 82, start: [180, GY - 41] }; }
      case "carry": { const x = 120 + L * ease(t), bx = x + 34; return { px: x, py: GY, hand: [bx, GY - 64], walk: Math.sin(t * P.s * 5), obj: [bx, GY - 44], btop: GY - 62, start: [120 + 34, GY - 44] }; }
      case "ball": { const tt = easeOut(t), cx = 150 + L * tt; return { px: 92, py: GY, kick: t, obj: [cx, GY - 17], rot: L * tt / 17, start: [150, GY - 17] }; }
      case "lift": { const H = P.s * LIFTM, n = clamp(Math.round(P.s * 2), 2, 14), x = lerp(90, 476, ease(t)), y = stairY(x, H, n);
        return { px: x, py: y, hand: [x + 34, y - 54], obj: [x + 42, y - 74], w: 48, h: 40, H, n, start: [132, GY - 74], end: [518, GY - H - 74] }; }
    }
  }

  function check(g, x, y, kind, a){
    const gg = S(g, "g", { opacity: a });
    if (kind === "yes") poly(gg, [[x - 8, y - 6], [x - 2, y + 1], [x + 9, y - 12]], { close: false, stroke: "ok", width: 3.4 });
    else if (kind === "no"){ seg(gg, [x - 7, y - 12], [x + 7, y + 2], { color: "key", width: 3.4 }); seg(gg, [x + 7, y - 12], [x - 7, y + 2], { color: "key", width: 3.4 }); }
    else seg(gg, [x - 7, y - 5], [x + 7, y - 5], { color: "aux", width: 3.4 });
  }

  function answers(P, d){
    const F = num(P.F), s = num(P.s);
    const q1 = d.Fon ? ["yes", `有：${d.fName} \`F\` = ${F} N`] : ["no", "没有：球已离开了脚"];
    const q2 = P.scene === "push_still" ? ["no", "没有：箱子没动，`s` = 0"] : P.scene === "carry" ? ["yes", `有：水平走了 ${s} m`]
      : P.scene === "ball" ? ["yes", `有：球滚了 ${s} m`] : P.scene === "push_move" ? ["yes", `有：前进了 ${s} m`] : ["yes", `有：搬上了 ${s} m 高的楼`];
    const q3 = P.scene === "push_still" ? ["na", "没有移动，不用再看"] : P.scene === "ball" ? ["na", "没有力，不用再看"]
      : P.scene === "carry" ? ["no", "不是：`F` 竖直，`s` 水平"] : P.scene === "push_move" ? ["yes", "是：`F` 与 `s` 方向相同"] : ["yes", `是：竖直向上升高 ${s} m`];
    return [q1, q2, q3];
  }

  return {
    id: "phys-work-judge", subject: "物理", module: "功和机械能", title: "做功的两个必要因素",
    desc: "给出生活情景（推箱子没推动、提水桶水平走、足球离脚后滚动、推箱子前进、搬箱子上楼）和力、距离的数值，按“有没有力、有没有距离、是不是沿力的方向”逐条判断人是否做功，做功时用 W = Fs 计算。判断力是否做功的题用它。",
    kps: ["做功的两个必要因素", "不做功的三种情况", "功的计算 W = Fs", "克服重力做功 W = Gh"],
    params: [
      { key: "scene", label: "情景", values: ["push_still", "carry", "ball", "push_move", "lift"],
        names: ["推箱子没推动", "提着水桶水平走", "踢出去的足球在地上滚", "推箱子在水平地面前进", "把箱子搬上楼"] },
      { key: "F", label: "人用的力 F（踢球时是脚的力）", min: 50, max: 400, step: 10, unit: "N" },
      { key: "s", label: "移动的距离 s（搬上楼时是楼高）", min: 1, max: 10, step: 0.5, unit: "m" } ],
    presets: [
      { name: "推箱子前进（做功）", p: { scene: "push_move", F: 200, s: 6 } },
      { name: "推箱子没推动", p: { scene: "push_still", F: 300, s: 3 } },
      { name: "提着水桶水平走", p: { scene: "carry", F: 150, s: 8 } },
      { name: "足球离脚后滚动", p: { scene: "ball", F: 100, s: 9 } },
      { name: "把箱子搬上楼", p: { scene: "lift", F: 200, s: 6 } } ],
    stepNames: ["看情景", "有没有力", "有没有移动", "沿力的方向吗", "做没做功", "算一算功"],
    dur: [1800, 1300, 1400, 1300, 1300, 1300],
    caption(P, s){
      const d = derive(P), F = num(P.F), ds = num(P.s);
      switch (s){
        case 0: return { push_still: `用 ${F} N 的力推一个很重的箱子，箱子纹丝不动。人对箱子做功了吗？`,
          carry: `提着一桶水（提力 ${F} N）在水平路面上走了 ${ds} m。人对水桶做功了吗？`,
          ball: `把足球踢出去，球离开脚后在草地上又滚了 ${ds} m。滚动过程中人对足球做功了吗？`,
          push_move: `用 ${F} N 的水平推力推着箱子在地面上前进了 ${ds} m。人对箱子做功了吗？`,
          lift: `用 ${F} N 竖直向上的力托着箱子，沿楼梯走上 ${ds} m 高的楼。人对箱子做功了吗？` }[P.scene];
        case 1: return d.Fon ? `第一看<b>有没有力</b>作用在${d.obj}上：有，${d.fName} <i>F</i> = ${F} N。`
          : `第一看<b>有没有力</b>：脚只在踢的一瞬间对球有力，球离开脚后，<b>脚对球没有力</b>。`;
        case 2: return P.scene === "push_still" ? `第二看${d.obj}<b>有没有移动距离</b>：箱子没动，<i>s</i> = 0。` : P.scene === "lift" ? `第二看箱子<b>有没有移动距离</b>：有，箱子被搬到了 ${ds} m 高的楼上。` : `第二看${d.obj}<b>有没有移动距离</b>：有，移动了 ${ds} m。`;
        case 3: return P.scene === "carry" ? `第三看是不是<b>沿力的方向</b>移动：提力竖直向上，水桶水平移动，<b>力与距离垂直</b>，沿力的方向没有移动。`
          : P.scene === "push_move" ? `第三看是不是<b>沿力的方向</b>移动：推力水平向前，箱子也水平向前移动，方向一致。`
          : P.scene === "lift" ? `第三看是不是<b>沿力的方向</b>移动：力竖直向上，箱子在竖直方向上升高了 <i>h</i> = ${ds} m。`
          : `前两条里已经有一条不满足，第三条不用再看。`;
        case 4: return d.work ? `两个必要因素都满足：<b>人对${d.obj}做了功</b>。` : `${d.type.split("：")[0]}，缺了一个必要因素：<b>人对${d.obj}没有做功</b>（${d.type.split("：")[1]}）。`;
        default: return d.work ? (P.scene === "lift" ? `功等于力与物体在力的方向上移动距离的乘积：<i>W</i> = <i>Fh</i> = ${F} N × ${ds} m = <b>${num(d.W)} J</b>。`
            : `功等于力与物体在力的方向上移动距离的乘积：<i>W</i> = <i>Fs</i> = ${F} N × ${ds} m = <b>${num(d.W)} J</b>。`)
          : P.scene === "ball" ? `用 <i>W</i> = <i>Fs</i> 算：脚对球的力 <i>F</i> = 0，所以 <i>W</i> = 0 × ${ds} m = <b>0</b>。`
          : P.scene === "carry" ? `用 <i>W</i> = <i>Fs</i> 算：沿力的方向移动的距离是 0，所以 <i>W</i> = ${F} N × 0 = <b>0</b>。`
          : `用 <i>W</i> = <i>Fs</i> 算：<i>s</i> = 0，所以 <i>W</i> = ${F} N × 0 = <b>0</b>。`;
      }
    },
    draw(g, P, s, k){
      const d = derive(P), a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const sc = scene(P, s === 0 ? k : 1), Lf = P.F * (P.scene === "lift" ? FSC : 0.32);
      T(g, 24, 38, "做功的两个必要因素", { size: 27, fill: "main", weight: 600, halo: false });

      // 地面 / 楼梯
      if (P.scene === "lift"){
        const { H, n } = sc, pts = [[30, GY]]; for (let i = 0; i < n; i++){ const x = ST.x0 + (ST.x1 - ST.x0) * i / n; pts.push([x, GY - H * i / n], [x, GY - H * (i + 1) / n]); }
        pts.push([ST.x2, GY - H], [ST.x2, GY]);
        poly(g, pts.concat([[30, GY]]), { fill: "soft", stroke: "none" });
        poly(g, pts, { close: false, stroke: "ink", width: 2.6 });
      }
      seg(g, [30, GY], [P.scene === "lift" ? ST.x2 + 20 : 590, GY], { width: 2.6 });
      for (let x = 40; x < (P.scene === "lift" ? ST.x2 : 590); x += 22) seg(g, [x, GY], [x - 10, GY + 10], { color: "aux", width: 1.4 });

      // 起点的虚影（第 3 步：有没有移动）
      if (a2 > 0 && d.moved){
        const st = sc.start, o = sub(a2, 0, 0.4);
        if (P.scene === "push_move") box(g, st[0], GY, sc.w, sc.h, { ghost: true, opacity: o });
        if (P.scene === "carry") bucket(g, st[0], GY - 62, { ghost: true, opacity: o });
        if (P.scene === "ball") ball(g, st, 0, { ghost: true, opacity: o });
        if (P.scene === "lift") S(g, "rect", { x: st[0] - sc.w / 2, y: st[1] - sc.h / 2, width: sc.w, height: sc.h, rx: 3, fill: "none", stroke: "aux", "stroke-width": 2, "stroke-dasharray": "7 6", opacity: o });
      }

      // 人和物体
      if (P.scene === "ball"){
        const kick = sc.kick == null ? 1 : sc.kick, swing = s === 0 ? Math.sin(Math.PI * clamp(kick / 0.25, 0, 1)) : 0, hip = [sc.px, GY - 42 * PS];
        person(g, sc.px, sc.py, { hand: [sc.px + 16, GY - 52] });
        S(g, "line", { x1: hip[0], y1: hip[1], x2: hip[0] + 14 + 30 * swing, y2: GY - 14 * swing, stroke: "ink", "stroke-width": 3.4, "stroke-linecap": "round" });
        ball(g, sc.obj, sc.rot);
      } else if (P.scene === "carry"){
        person(g, sc.px, sc.py, { hand: sc.hand, walk: sc.walk });
        bucket(g, sc.obj[0], sc.btop);
      } else if (P.scene === "lift"){
        person(g, sc.px, sc.py, { hand: sc.hand, lean: 4 });
        S(g, "rect", { x: sc.obj[0] - sc.w / 2, y: sc.obj[1] - sc.h / 2, width: sc.w, height: sc.h, rx: 3, fill: "obj", stroke: "ink", "stroke-width": 2.6 });
      } else {
        person(g, sc.px, sc.py, { hand: sc.hand, lean: sc.lean, walk: sc.walk });
        box(g, sc.obj[0], GY, sc.w, sc.h);
      }

      // 第 2 步：力（箭头长短与 F 成正比）
      if (a1 > 0){
        const e = easeOut(sub(a1, 0, 0.7)), lo = sub(a1, 0.5, 1), lab = `\`F\` = ${num(P.F)} N`, st = { size: 20, fill: "main", weight: 600, opacity: lo };
        if (P.scene === "push_still" || P.scene === "push_move"){
          const y = sc.obj[1] + 10, x0 = sc.obj[0] - sc.w / 2;
          arrow(g, x0, y, x0 + Lf * e, y, "main", 4);
          T(g, sc.obj[0] + 14, GY - sc.h - 14, lab, { ...st, anchor: "middle" });
        } else if (P.scene === "carry"){
          const x = sc.obj[0] + 28, y0 = sc.btop + 20;
          arrow(g, x, y0, x, y0 - Lf * e, "main", 4);
          T(g, x + 10, y0 - Lf * 0.5 + 2, lab, st);
        } else if (P.scene === "lift"){
          const x = sc.obj[0] + sc.w / 2 + 12, y0 = sc.obj[1] + sc.h / 2;
          arrow(g, x, y0, x, y0 - Lf * e, "main", 4);
          T(g, x, y0 + 24, lab, { ...st, anchor: "middle" });
        } else {
          T(g, sc.obj[0], sc.obj[1] - 34, "脚对球的力 `F` = 0", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: lo });
        }
      }

      // 第 3 步：距离
      if (a2 > 0){
        const e = ease(sub(a2, 0.2, 0.9)), lo = sub(a2, 0.6, 1), ya = GY + 34;
        if (P.scene === "push_still"){
          T(g, sc.obj[0], ya + 16, "`s` = 0（没有移动）", { size: 20, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a2, 0.3, 1) });
        } else if (P.scene === "lift"){
          const p0 = sc.start, u = JY.geo.unit(JY.geo.sub(sc.end, p0)), p1 = [sc.end[0] - u[0] * 40, sc.end[1] - u[1] * 40], m = [lerp(p0[0], p1[0], e), lerp(p0[1], p1[1], e)];
          if (e > 0.02) arrow(g, p0[0], p0[1], m[0], m[1], "alt", 2.6, { dash: "8 6" });
          T(g, 290, GY + 36, "箱子沿楼梯被搬到了楼上", { size: 19, anchor: "middle", fill: "alt", opacity: lo });
        } else {
          const x0 = sc.start[0], x1 = sc.obj[0];
          seg(g, [x0, ya - 9], [x0, ya + 9], { color: "alt", width: 2 });
          arrow(g, x0, ya, lerp(x0, x1, e), ya, "alt", 3);
          T(g, (x0 + x1) / 2, ya + 30, `\`s\` = ${num(P.s)} m`, { size: 20, anchor: "middle", fill: "alt", weight: 600, opacity: lo });
        }
      }

      // 第 4 步：方向关系
      if (a3 > 0){
        const o = sub(a3, 0, 0.6);
        if (P.scene === "carry"){
          const c = [sc.obj[0] + 28, sc.btop + 20];
          arrow(g, c[0], c[1], c[0] + 46 * ease(o), c[1], "alt", 2.4, { dash: "5 4", head: 9 });
          rightAngle(g, [c[0], c[1] - 16], c, [c[0] + 16, c[1]], { color: "key", width: 2.2, opacity: o });
          T(g, c[0] + 10, c[1] + 26, "`F` ⊥ `s`", { size: 20, fill: "key", weight: 600, opacity: o });
        } else if (P.scene === "lift"){
          const x = ST.x2 + 18, y0 = GY, y1 = GY - sc.H;
          seg(g, [ST.x2 - 4, y1], [x + 8, y1], { color: "aux", width: 1.6, dash: "5 4", opacity: o });
          seg(g, [x - 7, y0], [x + 7, y0], { color: "ok", width: 2.2, opacity: o });
          arrow(g, x, y0, x, lerp(y0, y1, ease(o)), "ok", 3, { head: Math.min(12, sc.H * 0.4) });
          const inner = sc.H >= 36;
          T(g, x - 12, inner ? (y0 + y1) / 2 + 7 : GY + 30, `\`h\` = ${num(P.s)} m`, { size: 20, anchor: "end", fill: "ok", weight: 600, opacity: sub(a3, 0.4, 1) });
        } else if (P.scene === "push_move"){
          T(g, (sc.start[0] + sc.obj[0]) / 2, GY + 90, "`F` 与 `s` 方向相同", { size: 19, anchor: "middle", fill: "ok", weight: 600, opacity: o });
        }
      }

      // 右侧判断卡
      const cx = CX0, cy = 74, ch = 336;
      S(g, "rect", { x: cx, y: cy, width: CW, height: ch, rx: 10, fill: "soft" });
      T(g, cx + 16, cy + 34, `人对${d.obj}做功了吗？`, { size: 22, weight: 600, halo: false });
      const qs = ["① 有力作用在物体上吗？", "② 物体移动了距离吗？", "③ 是沿力的方向移动的吗？"], ans = answers(P, d);
      [a1, a2, a3].forEach((a, i) => { if (a <= 0) return; const y = cy + 76 + i * 72, o = sub(a, 0, 0.5), o2 = sub(a, 0.5, 1);
        T(g, cx + 16, y, qs[i], { size: 19, opacity: o, halo: false });
        check(g, cx + 30, y + 32, ans[i][0], o2);
        T(g, cx + 46, y + 32, ans[i][1], { size: 19, fill: ans[i][0] === "yes" ? "ok" : ans[i][0] === "no" ? "key" : "aux", opacity: o2, halo: false }); });
      if (a4 > 0){
        const y = cy + ch - 34, col = d.work ? "ok" : "key";
        S(g, "line", { x1: cx + 14, y1: y - 40, x2: cx + CW - 14, y2: y - 40, stroke: "grid", "stroke-width": 2, opacity: a4 });
        T(g, cx + 16, y - 6, d.work ? `做了功` : `没有做功`, { size: 26, fill: col, weight: 600, opacity: sub(a4, 0, 0.5), halo: false });
        T(g, cx + 16, y + 22, d.type, { size: 18, fill: col, opacity: sub(a4, 0.3, 0.8), halo: false });
        if (s === 4) pulse(g, [cx + 60, y - 14], a4, col, 20);
      }

      // 第 6 步：计算
      if (a5 > 0){
        const o = sub(a5, 0, 0.7), F = num(P.F), ds = num(P.s);
        const txt = d.work ? (P.scene === "lift" ? `\`W\` = \`Fh\` = ${F} N × ${ds} m = ${num(d.W)} J` : `\`W\` = \`Fs\` = ${F} N × ${ds} m = ${num(d.W)} J`)
          : P.scene === "ball" ? `\`W\` = \`Fs\` = 0 × ${ds} m = 0` : `\`W\` = \`Fs\` = ${F} N × 0 = 0`;
        T(g, 480, 556, txt, { size: 27, anchor: "middle", fill: d.work ? "ok" : "key", weight: 600, opacity: o });
      }
    }
  };
})());
