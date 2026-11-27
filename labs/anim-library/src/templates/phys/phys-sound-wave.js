/* 声音的产生与传播：音叉振动 → 介质中疏密相间的声波 → 人耳；真空罩实验；三种介质中的声速比较（按声速比例画） */
JY.register((() => {
  const { S, T, arrow, vis, sub, ease, easeOut, clamp, lerp, num, seg, pulse } = JY;
  const MED = {
    air:   { name: "空气", state: "气体", v: 340 },
    water: { name: "水", state: "液体", v: 1500 },
    steel: { name: "钢铁", state: "固体", v: 5200 } };
  const ORDER = ["steel", "water", "air"];
  const BX0 = 200, BX1 = 790, BY0 = 165, BY1 = 435;        // 介质区
  const XS = 196, LAM = 112, AMP = 10, KAP = 2 * Math.PI / LAM; // 声源位置、波长、粒子振幅（像素）
  const X_EAR = 806, TAU1 = 700 - XS, TAU2 = X_EAR - XS;     // 第 2 步结束时波前到 700，第 3 步到人耳
  const rnd = i => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
  const tFmt = t => t >= 10 ? num(t, 1) : t >= 1 ? num(t, 2) : num(t, 3);

  /* 介质里的粒子（平衡位置） */
  const PARTS = {};
  function parts(m){
    if (PARTS[m]) return PARTS[m];
    const sp = m === "air" ? 17 : m === "water" ? 13 : 13, jit = m === "air" ? 5 : m === "water" ? 2.5 : 0, out = [];
    let i = 0;
    for (let y = BY0 + 14; y <= BY1 - 12; y += sp) for (let x = BX0 + 10; x <= BX1 - 8; x += sp){
      i++; const row = Math.round((y - BY0) / sp);
      const xx = x + (m === "steel" && row % 2 ? sp / 2 : 0) + (rnd(i) - 0.5) * 2 * jit, yy = y + (rnd(i + 999) - 0.5) * 2 * jit;
      if (xx < BX1 - 6) out.push([xx, yy]);
    }
    return (PARTS[m] = out);
  }
  /* 音叉：叉股张开 d 像素 */
  function fork(g, d, o = {}){
    const p = `M${150 - d} 172 L150 330 Q150 352 170 352 Q190 352 190 330 L${190 + d} 172`;
    S(g, "path", { d: p, fill: "none", stroke: o.color || "ink", "stroke-width": o.w || 7, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: o.opacity });
  }
  /* 人耳（朝左），cx, cy 为耳道口；flip=true 时朝右 */
  function ear(g, cx, cy, o = {}){
    const gg = S(g, "g", { opacity: o.opacity, transform: o.flip ? `translate(${2 * cx} 0) scale(-1 1)` : null });
    const x = cx, y = cy;
    S(gg, "path", { d: `M${x - 6} ${y - 40} C${x + 18} ${y - 70} ${x + 70} ${y - 58} ${x + 66} ${y - 10} C${x + 64} ${y + 16} ${x + 46} ${y + 22} ${x + 40} ${y + 40} C${x + 34} ${y + 58} ${x + 24} ${y + 70} ${x + 6} ${y + 64} C${x - 6} ${y + 60} ${x - 6} ${y + 48} ${x - 2} ${y + 42}`,
      fill: "obj", stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
    S(gg, "path", { d: `M${x + 10} ${y - 24} C${x + 30} ${y - 40} ${x + 50} ${y - 22} ${x + 40} ${y - 4} C${x + 34} ${y + 6} ${x + 24} ${y + 8} ${x + 22} ${y + 22}`,
      fill: "none", stroke: "ink", "stroke-width": 2.2, "stroke-linecap": "round" });
    S(gg, "ellipse", { cx: x + 6, cy: y + 2, rx: 6, ry: 9, fill: "ink" });
  }

  return {
    id: "phys-sound-wave", subject: "物理", module: "声现象", title: "声音的产生与传播",
    desc: "音叉振动发声（弹开乒乓球），声波在所选介质中疏密相间地传到人耳；真空罩实验说明真空不能传声；按比例比较钢铁、水、空气中的声速并算出传播一段距离的用时。讲声音的产生、传播条件、声速时用。",
    kps: ["声音是由物体振动产生的", "声音的传播需要介质，真空不能传声", "声波：疏密相间", "声速与介质种类有关", "真空罩实验（理想实验推理法）"],
    params: [
      { key: "medium", label: "传声的介质", values: ["air", "water", "steel"], names: ["空气", "水", "钢铁"] },
      { key: "dist", label: "传播距离 s", min: 100, max: 3400, step: 10, unit: "m" } ],
    presets: [
      { name: "在空气中传播", p: { medium: "air", dist: 1020 } },
      { name: "在水中传播", p: { medium: "water", dist: 1500 } },
      { name: "在钢铁中传播", p: { medium: "steel", dist: 1020 } },
      { name: "长铁管两次声音", p: { medium: "steel", dist: 3400 } },
      { name: "短距离", p: { medium: "air", dist: 100 } } ],
    stepNames: ["振动发声", "疏密相间", "传到人耳", "真空罩实验", "声速不同"],
    dur: [1600, 1800, 1500, 2600, 2200],
    caption(P, s){
      const m = MED[P.medium], tA = P.dist / 340, tS = P.dist / 5200;
      switch (s){
        case 0: return `敲击音叉，音叉发声。发声的音叉把轻触它的乒乓球<b>弹开</b>，说明<b>声音是由物体的振动产生的</b>。`;
        case 1: return `振动的音叉推挤旁边的${m.name}，${m.name}的微粒跟着振动，形成<b>疏密相间</b>的波向外传播，这就是<b>声波</b>。`;
        case 2: return P.medium === "air" ? `声波在空气中以 340 m/s 传到人耳，引起<b>鼓膜振动</b>，人就听到了声音。气体能传声。`
          : P.medium === "water" ? `声波在水中以约 1500 m/s 传到人耳，引起<b>鼓膜振动</b>。在水下也能听到声音，液体能传声。`
          : `耳朵贴在钢铁上，声波以约 5200 m/s 传来，引起<b>鼓膜振动</b>。固体也能传声。`;
        case 3: return `闹钟放在玻璃罩内，用抽气机抽气，铃声越来越小。推理：抽成真空就听不到，<b>真空不能传声</b>。`;
        default: return `一般情况下 <b><i>v</i><sub>固</sub> &gt; <i>v</i><sub>液</sub> &gt; <i>v</i><sub>气</sub></b>。传 ${num(P.dist)} m，钢铁中要 ${tFmt(tS)} s，空气中要 ${tFmt(tA)} s，相差 ${tFmt(tA - tS)} s。`;
      }
    },
    draw(g, P, s, k){
      const m = MED[P.medium];
      T(g, 24, 38, "声音的产生与传播", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);

      /* ======== 场景一：音叉 → 介质 → 人耳（第 1~3 步） ======== */
      const oA = 1 - sub(a3, 0, 0.3);
      if (oA > 0){
        const gA = S(g, "g", { opacity: oA });
        // 时间：波前走过的距离
        const tau = s === 1 ? TAU1 * k : s >= 2 ? lerp(TAU1, TAU2, sub(s === 2 ? k : 1, 0, 0.55)) : 0;
        const struck = s > 0 || k > 0.18;
        // 介质
        const box = { x: BX0, y: BY0, width: BX1 - BX0, height: BY1 - BY0, rx: 10 };
        if (P.medium === "air") S(gA, "rect", { ...box, fill: "none", stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "6 6", opacity: a0 });
        else S(gA, "rect", { ...box, fill: P.medium === "water" ? "liquid" : "shade", stroke: P.medium === "water" ? "main" : "ink", "stroke-width": 2, opacity: a0 * (P.medium === "steel" ? 0.75 : 1) });
        T(gA, BX0 + 4, BY0 - 13, "介质：" + m.name + "（" + m.state + "）", { size: 19, fill: "aux", opacity: a0 });
        // 粒子：平衡位置 x0，位移 u = A sin(κ(x0 − xs − τ))，波前以外不动
        const pg = S(gA, "g", { opacity: a0 });
        const pc = P.medium === "water" ? "main" : "ink";
        for (const [x0, y0] of parts(P.medium)){
          const ph = x0 - XS - tau, u = ph < 0 ? AMP * Math.sin(KAP * ph) * clamp(-ph / 20, 0, 1) : 0;
          S(pg, "circle", { cx: x0 + u, cy: y0, r: P.medium === "air" ? 3.2 : 2.8, fill: pc });
        }
        // 密部、疏部（跟着同一个密部走）
        if (a1 > 0){
          const j = Math.round((XS + TAU1 + LAM / 2 - 470) / LAM);
          const xc = XS + tau + LAM / 2 - j * LAM, xr = xc + LAM / 2, op = sub(a1, 0.6, 1);
          if (op > 0 && xc > BX0 + 20 && xr < XS + tau - 10){
            const lg = S(gA, "g", { opacity: op });
            [[xc, "密部", "key"], [xr, "疏部", "main"]].forEach(([x, t, c]) => {
              seg(lg, [x, BY1 + 3], [x, BY1 + 12], { color: c, width: 2 });
              T(lg, x, BY1 + 34, t, { size: 19, anchor: "middle", fill: c, weight: 600 });
            });
          }
          // 波前箭头
          if (s <= 2 && XS + tau < BX1 - 4){ const xf = XS + tau; arrow(gA, xf - 4, BY0 - 2 + 0, xf + 30, BY0 - 2, "key", 2.6, { opacity: sub(a1, 0, 0.2) * (s === 2 ? 1 - sub(k, 0.45, 0.6) : 1) }); }
        }
        // 支架与乒乓球
        S(gA, "line", { x1: 30, y1: 102, x2: 30, y2: 482, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round", opacity: a0 });
        S(gA, "line", { x1: 18, y1: 482, x2: 92, y2: 482, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round", opacity: a0 });
        S(gA, "line", { x1: 30, y1: 104, x2: 132, y2: 104, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round", opacity: a0 });
        const th = geo2rad(30) * easeOut(s > 0 ? 1 : sub(k, 0.22, 0.6)), Lb = 134, piv = [132, 104];
        const ball = [piv[0] - Lb * Math.sin(th), piv[1] + Lb * Math.cos(th)];
        if (th > 0.05){ S(gA, "path", { d: `M${piv[0]} ${piv[1] + Lb} A${Lb} ${Lb} 0 0 1 ${ball[0].toFixed(1)} ${ball[1].toFixed(1)}`, fill: "none", stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "5 5", opacity: a0 }); }
        S(gA, "line", { x1: piv[0], y1: piv[1], x2: ball[0], y2: ball[1], stroke: "ink", "stroke-width": 1.5, opacity: a0 });
        S(gA, "circle", { cx: ball[0], cy: ball[1], r: 12, fill: "bg", stroke: "ink", "stroke-width": 2.2, opacity: a0 });
        if (th > 0.3) T(gA, ball[0], ball[1] + 42, "被弹开", { size: 18, anchor: "middle", fill: "key", opacity: sub(a0, 0.55, 0.85) });
        // 音叉：底座、叉柄、叉股（振动时画出两侧的虚影）
        S(gA, "rect", { x: 140, y: 438, width: 60, height: 16, rx: 3, fill: "obj", stroke: "ink", "stroke-width": 2, opacity: a0 });
        S(gA, "line", { x1: 170, y1: 352, x2: 170, y2: 438, stroke: "ink", "stroke-width": 7, "stroke-linecap": "round", opacity: a0 });
        if (struck){
          fork(gA, -5, { color: "aux", w: 3, opacity: 0.55 * a0 }); fork(gA, 5, { color: "aux", w: 3, opacity: 0.55 * a0 });
          const tt = s === 0 ? k : s === 1 ? k : s === 2 ? k : 1;
          fork(gA, 4 * Math.sin(2 * Math.PI * 9 * tt), { opacity: a0 });
          T(gA, 170, 150, "振动", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: s === 0 ? sub(k, 0.25, 0.5) : 1 });
        } else fork(gA, 0, { opacity: a0 });
        T(gA, 170, 482, "音叉", { size: 19, anchor: "middle", opacity: a0 });
        // 人耳
        ear(gA, X_EAR + 6, 300, { opacity: a0 });
        T(gA, X_EAR + 40, 222, "人耳", { size: 19, anchor: "middle", opacity: a0 });
        if (a2 > 0){
          const h = sub(a2, 0.5, 1);
          if (s === 2) pulse(gA, [X_EAR + 12, 302], sub(k, 0.5, 1), "key", 10);
          T(gA, X_EAR + 40, 404, "鼓膜振动", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: h });
          T(gA, X_EAR + 40, 430, "听到声音", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: h });
        }
        // 每步的结论（同一位置，后一步的替换前一步的）
        const c0 = sub(a0, 0.6, 1) * (1 - sub(a1, 0, 0.25)), c1 = sub(a1, 0.6, 1) * (1 - sub(a2, 0, 0.25)), c2 = sub(a2, 0.6, 1);
        if (c0 > 0) T(gA, 480, 552, "声音是由物体的振动产生的", { size: 27, anchor: "middle", fill: "key", weight: 600, opacity: c0 });
        if (c1 > 0) T(gA, 480, 552, "声波：疏密相间，向外传播", { size: 27, anchor: "middle", fill: "key", weight: 600, opacity: c1 });
        if (c2 > 0) T(gA, 480, 552, "声音的传播需要介质（" + m.state + "能传声）", { size: 27, anchor: "middle", fill: "key", weight: 600, opacity: c2 });
      }

      /* ======== 场景二：真空罩实验（第 4 步） ======== */
      const oB = sub(a3, 0.2, 0.45) * (1 - sub(a4, 0, 0.3));
      if (oB > 0){
        const gB = S(g, "g", { opacity: oB });
        const p = s === 3 ? ease(sub(k, 0.45, 0.92)) : s > 3 ? 1 : 0, f = 1 - 0.93 * p;      // 罩内剩下的空气（比例）
        // 底板、玻璃罩
        S(gB, "rect", { x: 250, y: 470, width: 300, height: 16, rx: 3, fill: "soft", stroke: "ink", "stroke-width": 2 });
        // 罩内空气微粒
        const pts = []; for (let i = 0; pts.length < 70 && i < 2000; i++){ const x = 292 + rnd(i * 3 + 1) * 216, y = 190 + rnd(i * 3 + 2) * 268;
          const inDome = y > 250 || Math.hypot((x - 400) / 108, (y - 250) / 78) < 1; if (inDome && Math.hypot(x - 400, y - 388) > 70) pts.push([x, y]); }
        const nVis = pts.length * f;
        pts.forEach((q, i) => { const o = clamp(nVis - i, 0, 1); if (o > 0) S(gB, "circle", { cx: q[0], cy: q[1], r: 3, fill: "ink", opacity: o }); });
        // 闹钟
        S(gB, "line", { x1: 372, y1: 420, x2: 362, y2: 468, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round" });
        S(gB, "line", { x1: 428, y1: 420, x2: 438, y2: 468, stroke: "ink", "stroke-width": 4, "stroke-linecap": "round" });
        [[372, 338, -1], [428, 338, 1]].forEach(([x, y, d]) => S(gB, "path", { d: `M${x - 18} ${y + 8} A18 18 0 0 1 ${x + 18} ${y + 8} Z`, fill: "obj", stroke: "ink", "stroke-width": 2.2, transform: `rotate(${d * 28} ${x} ${y + 8})` }));
        S(gB, "circle", { cx: 400, cy: 388, r: 44, fill: "bg", stroke: "ink", "stroke-width": 3 });
        S(gB, "line", { x1: 400, y1: 388, x2: 400, y2: 360, stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" });
        S(gB, "line", { x1: 400, y1: 388, x2: 420, y2: 398, stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" });
        S(gB, "circle", { cx: 400, cy: 388, r: 3.5, fill: "ink" });
        S(gB, "path", { d: "M280 470 L280 250 Q280 172 400 172 Q520 172 520 250 L520 470", fill: "none", stroke: "main", "stroke-width": 3.2, "stroke-linejoin": "round" });
        T(gB, 400, 160, "玻璃罩", { size: 18, anchor: "middle", fill: "main" });
        // 抽气管、抽气机
        S(gB, "path", { d: "M520 478 L640 478", stroke: "ink", "stroke-width": 8, "stroke-linecap": "round", fill: "none" });
        S(gB, "path", { d: "M520 478 L640 478", stroke: "soft", "stroke-width": 3, fill: "none" });
        S(gB, "rect", { x: 640, y: 446, width: 104, height: 64, rx: 8, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
        T(gB, 692, 485, "抽气机", { size: 19, anchor: "middle" });
        if (p > 0 && p < 1){ const x = 540 + ((k * 6) % 1) * 70; arrow(gB, x, 458, x + 26, 458, "key", 2.4); }
        if (p > 0) T(gB, 580, 436, "抽气", { size: 18, anchor: "middle", fill: "key", opacity: s === 3 ? 1 - sub(k, 0.92, 1) * 0 : 1 });
        // 铃声：罩外的声波，空气越少越弱
        const ring = sub(a3, 0.3, 0.45);
        [130, 158, 186].forEach((r, i) => { const o = ring * f * (1 - i * 0.15);
          if (o > 0.02) JY.arc(gB, [400, 388], r, 180 - 20, 180 + 20, { color: "key", width: 1.2 + 2.4 * f, opacity: o }); });
        ear(gB, 120, 380, { flip: true });
        T(gB, 104, 308, "人耳", { size: 19, anchor: "middle" });
        // 右侧：听到的铃声
        const mx = 770, mw = 150;
        T(gB, mx, 210, "听到的铃声", { size: 19 });
        S(gB, "rect", { x: mx, y: 224, width: mw, height: 18, rx: 4, fill: "soft", stroke: "ink", "stroke-width": 1.6 });
        S(gB, "rect", { x: mx, y: 224, width: mw * f * ring, height: 18, rx: 4, fill: "key" });
        T(gB, mx, 290, "罩内空气", { size: 19 });
        S(gB, "rect", { x: mx, y: 304, width: mw, height: 18, rx: 4, fill: "soft", stroke: "ink", "stroke-width": 1.6 });
        S(gB, "rect", { x: mx, y: 304, width: mw * f, height: 18, rx: 4, fill: "main" });
        T(gB, mx, 372, "空气越少", { size: 19, fill: "key", opacity: sub(p, 0.3, 0.6) });
        T(gB, mx, 400, "铃声越小", { size: 19, fill: "key", opacity: sub(p, 0.3, 0.6) });
        T(gB, 480, 552, "真空不能传声", { size: 28, anchor: "middle", fill: "key", weight: 600, opacity: s === 3 ? sub(k, 0.9, 1) : 1 });
      }

      /* ======== 场景三：三种介质中的声速（第 5 步），长条长度按声速比例 ======== */
      if (a4 > 0){
        const gC = S(g, "g", { opacity: sub(a4, 0.2, 0.4) });
        const X0 = 200, X1 = 680, tEnd = P.dist / 5200, tt = tEnd * sub(a4, 0.4, 0.85);
        T(gC, 40, 104, "同样传播 `s` = " + num(P.dist) + " m", { size: 21 });
        T(gC, 745, 104, "声速", { size: 19, anchor: "middle", fill: "aux" });
        T(gC, 875, 104, "用时 `t` = `s`/`v`", { size: 19, anchor: "middle", fill: "aux" });
        ORDER.forEach((key, i) => {
          const md = MED[key], y = 180 + i * 96, sel = key === P.medium, c = sel ? "key" : "main";
          T(gC, 40, y + 7, md.name + "（" + md.state + "）", { size: 20, fill: sel ? "key" : "ink", weight: sel ? 600 : 400 });
          S(gC, "rect", { x: X0, y: y - 13, width: X1 - X0, height: 26, rx: 5, fill: "soft", stroke: "ink", "stroke-width": 1.4 });
          const fr = clamp(md.v * tt / P.dist, 0, 1);
          if (fr > 0) S(gC, "rect", { x: X0, y: y - 13, width: (X1 - X0) * fr, height: 26, rx: 5, fill: c, opacity: sel ? 1 : 0.75 });
          T(gC, 745, y + 7, md.v + " m/s", { size: 20, anchor: "middle", fill: sel ? "key" : "ink", weight: sel ? 600 : 400 });
          T(gC, 875, y + 7, tFmt(P.dist / md.v) + " s", { size: 20, anchor: "middle", fill: sel ? "key" : "ink", weight: sel ? 600 : 400, opacity: sub(a4, 0.85, 1) });
        });
        S(gC, "line", { x1: X1, y1: 150, x2: X1, y2: 400, stroke: "aux", "stroke-width": 2, "stroke-dasharray": "6 6" });
        T(gC, X1, 428, "终点", { size: 18, anchor: "middle", fill: "aux" });
        T(gC, 440, 474, "钢铁中的声音到达终点时，水中、空气中的只走了一部分", { size: 19, anchor: "middle", fill: "aux", opacity: sub(a4, 0.8, 1) });
        T(gC, 480, 552, "一般情况下 `v`_{固} > `v`_{液} > `v`_{气}", { size: 28, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.85, 1) });
      }
    }
  };
  function geo2rad(d){ return d * Math.PI / 180; }
})());
