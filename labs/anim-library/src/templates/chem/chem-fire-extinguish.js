/* 灭火的原理和方法 —— 燃烧三角形：破坏哪一个条件 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, geo, seg, poly, pulse } = JY;
  // 物质本身的颜色（规范允许），都配描边
  const FLAME = "#F59F2A", FLAME_IN = "#FFE27A", OIL = "#E3B23C", CANDLE = "#F4EEDC", SMOKE = "#F2F2EC";
  const SCENES = {
    pan:    { name: "油锅着火", act: "盖上锅盖", side: 1 },
    forest: { name: "森林着火", act: "开辟隔离带", side: 0 },
    water:  { name: "木材着火", act: "用水浇灭", side: 2 },
    blow:   { name: "蜡烛燃烧", act: "用嘴吹灭", side: 2 },
    lamp:   { name: "酒精灯燃烧", act: "用灯帽盖灭", side: 1 } };
  const SIDE = ["可燃物", "氧气（空气）", "温度达到着火点"];
  const SIDE_FULL = ["可燃物", "与氧气接触", "温度达到着火点"];
  const PRIN = ["清除或隔离可燃物", "隔绝氧气（或空气）", "使温度降到着火点以下"];
  // 燃烧三角形：左边=可燃物，右边=氧气，底边=温度
  const TA = [700, 96], TB = [575, 312], TC = [825, 312], TG = [700, 245];
  const SIDES = [[TB, TA], [TA, TC], [TB, TC]];

  function flame(g, x, yb, h, o = {}){
    if (h <= 1) return;
    const w = h * 0.3, lean = (o.lean || 0) * h, tx = x + lean;
    S(g, "path", { d: `M${tx} ${yb - h} C${x + w * 0.5 + lean * 0.6} ${yb - h * 0.6} ${x + w * 1.1 + lean * 0.2} ${yb - h * 0.35} ${x + w * 0.8} ${yb - h * 0.1} Q${x} ${yb + h * 0.08} ${x - w * 0.8} ${yb - h * 0.1} C${x - w * 1.1 + lean * 0.2} ${yb - h * 0.35} ${x - w * 0.5 + lean * 0.6} ${yb - h * 0.6} ${tx} ${yb - h}Z`,
      fill: FLAME, stroke: "key", "stroke-width": 1.6, opacity: o.opacity });
    const h2 = h * 0.5, w2 = w * 0.5, l2 = lean * 0.5;
    S(g, "path", { d: `M${x + l2} ${yb - h2} C${x + w2 + l2 * 0.5} ${yb - h2 * 0.5} ${x + w2} ${yb - h2 * 0.1} ${x} ${yb - h2 * 0.02} C${x - w2} ${yb - h2 * 0.1} ${x - w2 + l2 * 0.5} ${yb - h2 * 0.5} ${x + l2} ${yb - h2}Z`, fill: FLAME_IN, opacity: o.opacity });
  }
  function smoke(g, x, y, t){
    if (t <= 0) return;
    S(g, "path", { d: `M${x} ${y} c-10 -14 10 -24 0 -38 c-10 -14 10 -24 0 -38`, fill: "none", stroke: "aux", "stroke-width": 2.4, "stroke-linecap": "round", opacity: t, "stroke-dasharray": `${90 * t} 200` });
  }
  function mark(g, cx, cy, ok, o = 1){
    const gg = S(g, "g", { opacity: o });
    if (ok) poly(gg, [[cx - 8, cy], [cx - 2, cy + 7], [cx + 9, cy - 8]], { close: false, stroke: "ok", width: 3 });
    else { seg(gg, [cx - 7, cy - 7], [cx + 7, cy + 7], { color: "key", width: 3 }); seg(gg, [cx + 7, cy - 7], [cx - 7, cy + 7], { color: "key", width: 3 }); }
  }

  /* ---------- 五种情景（t：灭火动作的进度 0→1） ---------- */
  const DRAW = {
    pan(g, t){
      // 灶台
      S(g, "rect", { x: 130, y: 380, width: 240, height: 34, rx: 4, fill: "shade", stroke: "ink", "stroke-width": 2.4 });
      // 锅、油
      S(g, "path", { d: "M150 300 Q250 392 350 300", fill: "none", stroke: "ink", "stroke-width": 3.4, "stroke-linecap": "round" });
      S(g, "path", { d: "M184 330 Q250 366 316 330 Z", fill: OIL, stroke: "ink", "stroke-width": 1.4 });
      seg(g, [350, 302], [420, 286], { width: 6 });
      const L = ease(sub(t, 0, 0.7)), fh = 1 - ease(sub(t, 0.45, 0.85));
      [[205, 70], [250, 96], [295, 74], [228, 52], [274, 56]].forEach(([x, h]) => flame(g, x, 332, h * fh));
      // 锅盖：从上方落下，扣在锅口
      const dy = lerp(-150, 0, L);
      S(g, "path", { d: `M144 ${300 + dy} Q250 ${226 + dy} 356 ${300 + dy} Z`, fill: "shade", stroke: "ink", "stroke-width": 2.6, opacity: t > 0 ? 1 : 0 });
      if (t > 0) S(g, "rect", { x: 236, y: 252 + dy, width: 28, height: 12, rx: 4, fill: "ink", opacity: 1 });
      T(g, 366, 262, "锅盖", { size: 18, opacity: sub(t, 0.6, 1) });
      T(g, 120, 352, "油锅", { size: 18, anchor: "end" });
    },
    forest(g, t){
      seg(g, [44, 400], [456, 400], { width: 2.4 });
      const xs = [76, 128, 180, 232, 284, 336, 388, 440 - 10];
      const cut = i => i === 3 || i === 4, burn = i => i <= 2;
      xs.forEach((x, i) => {
        const gone = cut(i) ? ease(sub(t, 0, 0.6)) : 0;
        const ty = lerp(362, 388, gone);
        S(g, "rect", { x: x - 5, y: ty, width: 10, height: 400 - ty, fill: "obj", stroke: "ink", "stroke-width": 1.8 });
        if (gone < 1) S(g, "path", { d: `M${x} ${294} L${x + 22} ${366} L${x - 22} ${366} Z`, fill: "okS", stroke: "ok", "stroke-width": 2.2, opacity: 1 - gone });
        if (burn(i)) flame(g, x, 318, [62, 74, 58][i]);
      });
      // 蔓延方向
      arrow(g, 70, 200, 200, 200, "key", 3);
      T(g, 135, 186, "火势蔓延", { size: 17, anchor: "middle", fill: "key" });
      const a = sub(t, 0.5, 1);
      if (a > 0){
        const gg = S(g, "g", { opacity: a });
        S(gg, "rect", { x: 204, y: 300, width: 108, height: 98, rx: 6, fill: "keyS", stroke: "key", "stroke-width": 2, "stroke-dasharray": "7 5", opacity: 0.6 });
        T(gg, 258, 430, "隔离带", { size: 19, anchor: "middle", fill: "key", weight: 600 });
      }
    },
    water(g, t){
      // 木柴
      [[190, 386], [282, 386], [236, 358]].forEach(([x, y]) => {
        S(g, "rect", { x: x - 52, y: y - 14, width: 104, height: 28, rx: 14, fill: "obj", stroke: "ink", "stroke-width": 2.2 });
        S(g, "ellipse", { cx: x + 38, cy: y, rx: 8, ry: 13, fill: "none", stroke: "ink", "stroke-width": 1.6 }); });
      seg(g, [120, 401], [380, 401], { width: 2.4 });
      const fh = 1 - ease(sub(t, 0.3, 0.9));
      [[200, 80], [240, 110], [280, 84], [220, 60], [262, 64]].forEach(([x, h]) => flame(g, x, 350, h * fh));
      if (t > 0){
        // 水桶倾倒，水流落到火上
        const tilt = 40 * ease(sub(t, 0, 0.3)), gb = S(g, "g", { transform: `rotate(${-tilt} 400 170)` });
        S(gb, "path", { d: "M372 132 L428 132 L420 200 L380 200 Z", fill: "soft", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
        S(gb, "path", { d: "M372 132 Q400 100 428 132", fill: "none", stroke: "ink", "stroke-width": 2 });
        const wq = sub(t, 0.2, 1);
        if (wq > 0) for (let i = 0; i < 9; i++){
          const u = (i / 9 + wq * 1.2) % 1, x = lerp(366, 252, u), y = 150 + (300 - 150) * u * u;
          S(g, "ellipse", { cx: x, cy: y, rx: 5, ry: 7, fill: "liquid", stroke: "main", "stroke-width": 1.8, opacity: Math.min(1, wq * 4) * (1 - sub(t, 0.92, 1)) });
        }
        T(g, 342, 268, "水蒸发吸热", { size: 18, fill: "main", weight: 600, opacity: sub(t, 0.5, 0.8) });
      }
      [210, 252].forEach((x, i) => smoke(g, x, 340, sub(t, 0.8 + i * 0.05, 1)));
    },
    blow(g, t){
      S(g, "rect", { x: 236, y: 290, width: 32, height: 110, rx: 3, fill: CANDLE, stroke: "ink", "stroke-width": 2.4 });
      seg(g, [252, 290], [252, 274], { width: 2.6 });
      seg(g, [150, 401], [350, 401], { width: 2.4 });
      const fh = 1 - ease(sub(t, 0.35, 0.8)), lean = 0.9 * ease(sub(t, 0.1, 0.45));
      flame(g, 252, 278, 64 * fh, { lean });
      if (t > 0){
        const a = sub(t, 0, 0.4), gg = S(g, "g", { opacity: Math.min(1, a * 3) * (1 - sub(t, 0.85, 1) * 0.6) });
        [[212, 0], [234, -14], [256, 12]].forEach(([y, dx]) => arrow(gg, 70 + dx, y, lerp(80, 200, ease(a)) + dx, y, "main", 2.6));
        T(gg, 70, 194, "吹气", { size: 18, fill: "main", weight: 600 });
      }
      T(g, 300, 196, "气流带走热量", { size: 18, fill: "main", weight: 600, opacity: sub(t, 0.5, 0.8) });
      smoke(g, 252, 270, sub(t, 0.8, 1));
    },
    lamp(g, t){
      // 酒精灯：灯体、灯颈、灯芯
      S(g, "path", { d: "M180 400 Q160 340 214 322 L286 322 Q340 340 320 400 Z", fill: "soft", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
      S(g, "path", { d: "M172 372 L328 372 Q331 386 320 400 L180 400 Q169 386 172 372 Z", fill: "liquid", stroke: "none" });
      S(g, "rect", { x: 234, y: 302, width: 32, height: 20, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2.2 });
      seg(g, [250, 302], [250, 288], { width: 4 });
      seg(g, [140, 401], [360, 401], { width: 2.4 });
      T(g, 168, 360, "酒精", { size: 17, anchor: "end", fill: "main" });
      const L = ease(sub(t, 0, 0.75)), fh = 1 - ease(sub(t, 0.45, 0.8));
      flame(g, 250, 292, 66 * fh);
      if (t > 0){
        const dy = lerp(-140, 0, L);
        S(g, "path", { d: `M224 ${326 + dy} L224 ${262 + dy} Q224 ${232 + dy} 250 ${232 + dy} Q276 ${232 + dy} 276 ${262 + dy} L276 ${326 + dy}`, fill: "soft", stroke: "ink", "stroke-width": 2.6, "fill-opacity": 0.92 });
        T(g, 290, 262 + dy * 0.3, "灯帽", { size: 18, opacity: sub(t, 0.6, 1) });
      }
    }
  };

  return {
    id: "chem-fire-extinguish", subject: "化学", module: "燃料及其利用", title: "灭火的原理和方法",
    desc: "用“燃烧三角形”讲灭火：选一种生活中的灭火情景，演示这种做法破坏了燃烧的哪一个条件，归纳三条灭火原理，并提醒不能说“降低着火点”。",
    kps: ["灭火的原理", "常见的灭火方法", "燃烧的条件", "着火点是物质的固有属性"],
    params: [ { key: "scene", label: "情景", values: ["pan", "forest", "water", "blow", "lamp"],
      names: ["油锅着火盖上锅盖", "森林着火开辟隔离带", "用水浇灭木材的火", "吹灭蜡烛", "用灯帽盖灭酒精灯"] } ],
    presets: [
      { name: "油锅着火盖锅盖", p: { scene: "pan" } },
      { name: "森林开辟隔离带", p: { scene: "forest" } },
      { name: "用水浇灭木材", p: { scene: "water" } },
      { name: "吹灭蜡烛", p: { scene: "blow" } },
      { name: "灯帽盖灭酒精灯", p: { scene: "lamp" } } ],
    stepNames: ["燃烧三条件", "灭火的做法", "破坏了哪一条", "灭火的原理", "注意说法"],
    dur: [1300, 1900, 1500, 1400, 1300],
    caption(P, s){
      const sc = SCENES[P.scene];
      switch (s){
        case 0: return `燃烧要同时具备三个条件：可燃物、氧气（或空气）、温度达到着火点。像三角形的三条边，<b>缺一条就围不成</b>。`;
        case 1: return {
          pan: `油锅着火，<b>迅速盖上锅盖</b>。千万不能用水浇：油比水轻，会浮在水面上继续燃烧，还会溅出。`,
          forest: `森林着火，在火势蔓延的前方<b>砍掉一片树木，开辟隔离带</b>，火烧到这里就停下了。`,
          water: `木材着火，<b>用水浇灭</b>。水落到燃烧的木材上，蒸发时吸收大量的热。`,
          blow: `<b>用嘴吹蜡烛</b>，流动的空气把火焰附近的热量带走，蜡烛熄灭。`,
          lamp: `用完酒精灯，<b>用灯帽盖灭</b>。不能用嘴吹灭，以免引燃灯内的酒精。` }[P.scene];
        case 2: return {
          pan: `锅盖把油和空气隔开，破坏了“<b>与氧气接触</b>”这个条件，火就熄灭了。`,
          forest: `隔离带上没有了树木，火遇不到新的可燃物，破坏了“<b>可燃物</b>”这个条件。`,
          water: `水蒸发吸热，使木材的温度降低，破坏了“<b>温度达到着火点</b>”这个条件。`,
          blow: `气流带走热量，使温度降低，破坏了“<b>温度达到着火点</b>”这个条件。`,
          lamp: `灯帽罩住火焰，隔绝了空气，破坏了“<b>与氧气接触</b>”这个条件。` }[P.scene];
        case 3: return `灭火只要破坏一个条件。原理有三条，${sc.act}用的是<b>${PRIN[sc.side]}</b>。`;
        default: return `着火点是物质本身的属性，一般不会改变。只能说“使温度降到着火点以下”，<b>不能说“降低着火点”</b>。`;
      }
    },
    draw(g, P, s, k){
      const sc = SCENES[P.scene], a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, "灭火的原理和方法", { size: 27, fill: "main", weight: 600, halo: false });

      // ---- 左：情景 ----
      const cg = S(g, "g", { opacity: clamp(a0 * 2, 0, 1) });
      S(cg, "rect", { x: 30, y: 64, width: 440, height: 386, rx: 12, fill: "soft" });
      T(cg, 48, 98, sc.name, { size: 21, weight: 600, halo: false });
      if (a1 > 0) T(cg, 452, 98, "→ " + sc.act, { size: 21, weight: 600, fill: "key", anchor: "end", halo: false, opacity: sub(a1, 0, 0.3) });
      DRAW[P.scene](cg, a1);

      // ---- 右：燃烧三角形 ----
      const br = ease(sub(a2, 0, 0.6));
      SIDES.forEach((sd, i) => {
        const pr = ease(sub(a0, 0.1 + i * 0.2, 0.4 + i * 0.2)); if (pr <= 0) return;
        const broken = i === sc.side && br > 0;
        if (!broken){ seg(g, sd[0], geo.lerp(sd[0], sd[1], 1), { color: "main", width: 7, progress: pr }); return; }
        const M = geo.mid(sd[0], sd[1]), u = geo.unit(geo.sub(sd[1], sd[0])), gap = 34 * br, ang = geo.rad(9) * br;
        const outward = geo.unit(geo.sub(M, TG)), turn = -(Math.sign(geo.cross(u, outward)) || 1);   // 断开的两半向三角形里折，不碰边外的名字
        const e1 = geo.rot(geo.sub(M, geo.mul(u, gap / 2)), sd[0], ang * turn), e2 = geo.rot(geo.add(M, geo.mul(u, gap / 2)), sd[1], -ang * turn);
        seg(g, sd[0], e1, { color: "key", width: 7 }); seg(g, e2, sd[1], { color: "key", width: 7 });
        mark(g, M[0], M[1], false, sub(a2, 0.4, 0.8));
      });
      // 边的名字
      const la = sub(a0, 0.5, 1);
      if (la > 0){
        const col = i => i === sc.side && a2 > 0 ? "key" : "ink";
        T(g, 618, 200, SIDE[0], { size: 20, anchor: "end", fill: col(0), weight: 600, opacity: la });
        T(g, 782, 200, SIDE[1], { size: 20, fill: col(1), weight: 600, opacity: la });
        T(g, 700, 342, SIDE[2], { size: 20, anchor: "middle", fill: col(2), weight: 600, opacity: la });
      }
      // 三角形里的火：条件被破坏后熄灭
      const fOn = ease(sub(a0, 0.6, 1)) * (1 - ease(sub(a2, 0.3, 0.8)));
      flame(g, TG[0], TG[1] + 40, 76 * fOn);
      if (a2 > 0) smoke(g, TG[0], TG[1] + 34, sub(a2, 0.7, 1));
      if (s === 2) pulse(g, geo.mid(...SIDES[sc.side]), sub(a2, 0.5, 1), "key", 12);

      // ---- 注意 ----
      if (a4 > 0){
        const ng = S(g, "g", { opacity: a4 });
        S(ng, "rect", { x: 500, y: 362, width: 430, height: 88, rx: 10, fill: "keyS" });
        T(ng, 518, 392, "注意：着火点一般不能改变", { size: 20, weight: 600, fill: "key", halo: false });
        mark(ng, 528, 424, true);
        T(ng, 546, 431, "降温到着火点以下", { size: 19, halo: false });
        mark(ng, 762, 424, false, sub(a4, 0.4, 0.8));
        T(ng, 780, 431, "降低着火点", { size: 19, halo: false, fill: "aux" });
        seg(ng, [778, 424], [780 + 19 * 5 + 2, 424], { color: "key", width: 2.4, progress: ease(sub(a4, 0.5, 1)) });
      }

      // ---- 下：灭火的三条原理 ----
      if (a3 > 0){
        const xs = [30, 340, 650];
        PRIN.forEach((pTxt, i) => {
          const o = sub(a3, i * 0.2, 0.4 + i * 0.2); if (o <= 0) return;
          const hit = i === sc.side, gg = S(g, "g", { opacity: o });
          S(gg, "rect", { x: xs[i], y: 470, width: 280, height: 82, rx: 10, fill: hit ? "okS" : "soft", stroke: hit ? "ok" : "none", "stroke-width": 2.6 });
          T(gg, xs[i] + 140, 504, pTxt, { size: 20, anchor: "middle", weight: 600, fill: hit ? "ok" : "ink", halo: false });
          T(gg, xs[i] + 140, 536, "破坏“" + SIDE_FULL[i] + "”", { size: 17, anchor: "middle", fill: "aux", halo: false });
        });
      }
    }
  };
})());
