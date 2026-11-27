/* 回声测距：人对山崖喊（空气 340 m/s）或声呐测海深（海水 1500 m/s）。声波按比例传播：去程用 t/2，回程用 t/2；s = vt，距离 = vt/2 */
JY.register((() => {
  const { S, T, arrow, vis, sub, ease, easeOut, clamp, lerp, num, seg, arc, pulse, niceStep } = JY;
  const MED = { air: { name: "空气", v: 340 }, sea: { name: "海水", v: 1500 } };
  /* 两种情景的布局：声源 src、反射面位置 wall、方向 dir（屏幕角，度） */
  const LAY = {
    air: { src: [124, 318], wall: 830, dir: 0 },
    sea: { src: [360, 197], wall: 468, dir: 90 } };
  function build(P){
    const m = MED[P.medium], L = LAY[P.medium], s = m.v * P.t, d = s / 2;
    const air = P.medium === "air", dpx = air ? L.wall - L.src[0] : L.wall - L.src[1];
    const img = air ? [2 * L.wall - L.src[0], L.src[1]] : [L.src[0], 2 * L.wall - L.src[1]];
    return { m, L, s, d, air, dpx, img, scale: dpx / d };
  }
  const f2 = x => (Math.round(x * 100) / 100).toFixed(2);
  /* 声波：r 是波前走过的路程（像素）。r ≤ dpx 时从声源发出，之后是从“像点”发出的反射波 */
  function waves(g, B, r, o = {}){
    const S0 = B.L.src, dir = B.L.dir;
    for (let j = 0; j < 3; j++){
      const rj = r - 13 * j; if (rj <= 2 || rj > 2 * B.dpx + 0.5) continue;
      const refl = rj > B.dpx, c = refl ? B.img : S0, a = refl ? dir + 180 : dir;
      const h = Math.min(24, Math.asin(Math.min(1, 58 / rj)) * 180 / Math.PI);
      arc(g, c, rj, a - h, a + h, { color: refl ? "key" : "main", width: 3, opacity: (o.opacity == null ? 1 : o.opacity) * [1, 0.6, 0.35][j] });
    }
  }
  function ruler(g, B, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), st = niceStep(B.scale, 64), S0 = B.L.src;
    const n = Math.floor(B.d / st + 1e-9);
    if (B.air){
      const y = 470; seg(gg, [S0[0], y], [B.L.wall, y], { width: 2 });
      for (let i = 0; i <= n; i++){ const x = S0[0] + i * st * B.scale; seg(gg, [x, y - 7], [x, y], { width: 1.8 });
        T(gg, x, y + 24, num(i * st) + (i === n ? " m" : ""), { size: 16, anchor: "middle", fill: "aux" }); }
      seg(gg, [B.L.wall, y - 7], [B.L.wall, y + 7], { width: 1.8 });
    } else {
      const x = 560; seg(gg, [x, S0[1]], [x, B.L.wall], { width: 2 });
      for (let i = 0; i <= n; i++){ const y = S0[1] + i * st * B.scale; seg(gg, [x, y], [x + 7, y], { width: 1.8 });
        T(gg, x + 13, y + (B.L.wall - y < 14 ? -4 : 6), num(i * st) + (i === n ? " m" : ""), { size: 16, fill: "aux", halo: true }); }
      seg(gg, [x - 7, B.L.wall], [x + 7, B.L.wall], { width: 1.8 });
    }
  }
  /* 尺寸线 */
  function dim(g, a, b, txt, col, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), hz = a[1] === b[1];
    seg(gg, a, b, { color: col, width: 2 });
    if (hz){ seg(gg, [a[0], a[1] - 8], [a[0], a[1] + 8], { color: col, width: 2 }); seg(gg, [b[0], b[1] - 8], [b[0], b[1] + 8], { color: col, width: 2 });
      T(gg, (a[0] + b[0]) / 2, a[1] - 12, txt, { size: 22, anchor: "middle", fill: col, weight: 600 }); }
    else { seg(gg, [a[0] - 8, a[1]], [a[0] + 8, a[1]], { color: col, width: 2 }); seg(gg, [b[0] - 8, b[1]], [b[0] + 8, b[1]], { color: col, width: 2 });
      T(gg, a[0] - 12, (a[1] + b[1]) / 2 + 8, txt, { size: 22, anchor: "end", fill: col, weight: 600 }); }
  }
  function person(g, x){
    S(g, "circle", { cx: x, cy: 318, r: 15, fill: "obj", stroke: "ink", "stroke-width": 2.4 });
    S(g, "path", { d: `M${x} 334 L${x} 386 M${x} 386 L${x - 14} 428 M${x} 386 L${x + 14} 428 M${x} 348 L${x + 12} 340 L${x + 19} 322 M${x} 348 L${x - 14} 372`,
      fill: "none", stroke: "ink", "stroke-width": 3, "stroke-linecap": "round", "stroke-linejoin": "round" });
  }
  function ship(g, x){
    S(g, "path", { d: `M${x - 90} 150 L${x + 90} 150 L${x + 70} 190 L${x - 70} 190 Z`, fill: "obj", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    S(g, "rect", { x: x - 40, y: 118, width: 64, height: 32, rx: 3, fill: "soft", stroke: "ink", "stroke-width": 2.4 });
    S(g, "line", { x1: x + 8, y1: 118, x2: x + 8, y2: 92, stroke: "ink", "stroke-width": 2.4 });
    S(g, "path", { d: `M${x - 9} 190 A9 7 0 0 0 ${x + 9} 190 Z`, fill: "ink" });
  }

  return {
    id: "phys-sound-echo", subject: "物理", module: "声现象", title: "回声测距",
    desc: "给出声速（空气中对山崖喊话 340 m/s，或海水中声呐测海深 1500 m/s）和从发声到听到回声的时间 t，按比例画出声波传到障碍物再反射回来，算出总路程 s = vt 和距离 vt/2。回声测距、声呐测海深的题用它。",
    kps: ["回声", "回声测距：距离 = vt/2", "声呐（超声波）测海深", "速度公式 s = vt"],
    params: [
      { key: "medium", label: "情景", values: ["air", "sea"], names: ["对山崖喊（空气 340 m/s）", "声呐测海深（海水 1500 m/s）"] },
      { key: "t", label: "听到回声的时间 t", min: 0.2, max: 10, step: 0.1, unit: "s" } ],
    presets: [
      { name: "对山崖喊，2 s 后听到回声", p: { medium: "air", t: 2 } },
      { name: "声呐测海深，4 s 收到回波", p: { medium: "sea", t: 4 } },
      { name: "近处的山崖（0.2 s）", p: { medium: "air", t: 0.2 } },
      { name: "深海（10 s）", p: { medium: "sea", t: 10 } },
      { name: "远处的山（5.5 s）", p: { medium: "air", t: 5.5 } } ],
    stepNames: ["发出声音", "传向障碍物", "反射回来", "总路程", "求距离"],
    dur: [1300, 2000, 2000, 1500, 1500],
    caption(P, s){
      const B = build(P), v = B.m.v, t = num(P.t), h = num(P.t / 2), air = B.air, what = air ? "人到山崖的距离" : "海深";
      switch (s){
        case 0: return air ? `人对着远处的山崖大喊一声，同时开始计时，经过 ${t} s 听到回声。山崖离人多远？`
          : `测量船上的声呐向海底发出<b>超声波</b>，同时开始计时，经过 ${t} s 收到回波。这里的海有多深？`;
        case 1: return `声音在${B.m.name}中以 ${v} m/s 传播，用 ${h} s 到达${air ? "山崖" : "海底"}，正好是总时间的一半。`;
        case 2: return `声音被${air ? "山崖" : "海底"}<b>反射</b>回来，又用了 ${h} s，在 <i>t</i> = ${t} s 时${air ? "人听到<b>回声</b>" : "声呐收到回波"}。`;
        case 3: return `从发出到${air ? "听到回声" : "收到回波"}，声音走了一个来回：<b><i>s</i> = <i>vt</i></b> = ${v} m/s × ${t} s = ${num(B.s)} m。`;
        default: return `${what}是来回路程的一半：<b>${air ? "<i>d</i>" : "<i>h</i>"} = <i>vt</i>/2</b> = ${num(B.s)} m ÷ 2 = <b>${num(B.d)} m</b>。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), S0 = B.L.src, air = B.air, sym = air ? "`d`" : "`h`";
      const a0 = vis(s, k, 0), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, air ? "回声测距" : "回声测距：声呐测海深", { size: 27, fill: "main", weight: 600, halo: false });
      // 时间与声波位置（按比例）
      const tau = s === 0 ? 0 : s === 1 ? P.t / 2 * k : s === 2 ? P.t / 2 * (1 + k) : P.t;
      const r = tau / P.t * 2 * B.dpx;
      /* ---- 场景 ---- */
      const gs = S(g, "g", { opacity: sub(a0, 0, 0.4) });
      if (air){
        S(gs, "path", { d: "M830 430 L826 390 L832 350 L828 300 L834 250 L828 200 L846 150 L938 150 L938 430 Z", fill: "shade", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
        T(gs, 884, 138, "山崖", { size: 20, anchor: "middle" });
        S(gs, "line", { x1: 24, y1: 430, x2: 938, y2: 430, stroke: "ink", "stroke-width": 2.6 });
        person(gs, 100);
      } else {
        S(gs, "rect", { x: 24, y: 170, width: 914, height: 330, fill: "liquid" });
        S(gs, "path", { d: "M24 470 Q120 458 220 470 T420 468 T620 472 T820 466 L938 470 L938 506 L24 506 Z", fill: "shade", stroke: "ink", "stroke-width": 2.4 });
        T(gs, 880, 496, "海底", { size: 20, anchor: "middle" });
        S(gs, "line", { x1: 24, y1: 170, x2: 938, y2: 170, stroke: "main", "stroke-width": 2 });
        T(gs, 40, 160, "海面", { size: 18, fill: "main" });
        ship(gs, S0[0]);
        T(gs, S0[0], 182, "声呐", { size: 17, anchor: "middle", halo: false });
      }
      ruler(g, B, { opacity: sub(a0, 0.2, 0.6) });
      // 计时器
      const gt = S(g, "g", { opacity: sub(a0, 0.3, 0.7) });
      S(gt, "rect", { x: 712, y: 56, width: 220, height: 52, rx: 10, fill: "soft", stroke: "ink", "stroke-width": 1.6 });
      T(gt, 822, 91, "计时 `t` = " + f2(tau) + " s", { size: 24, anchor: "middle", fill: tau >= P.t - 1e-9 && s >= 2 ? "key" : "ink", weight: 600, halo: false });
      // 距离（未知 → 求出）
      const dA = air ? [S0[0], 196] : [290, S0[1]], dB = air ? [B.L.wall, 196] : [290, B.L.wall];
      if (a4 <= 0) dim(g, dA, dB, sym + " = ?", "aux", { opacity: sub(a0, 0.5, 1) * (1 - sub(a3, 0, 0.3)) });
      // 发声的“嘴边短线”
      if (s === 0){ const o = sub(k, 0.5, 1); [12, 22].forEach(rr => arc(g, S0, rr, B.L.dir - 30, B.L.dir + 30, { color: "main", width: 2.4, opacity: o })); }
      /* ---- 声波 ---- */
      const ow = 1 - sub(a3, 0, 0.3);
      if (s >= 1 && ow > 0) waves(g, B, r, { opacity: ow });
      if (s >= 1 && s <= 2){
        // 到达障碍物时闪一下
        const hit = air ? [B.L.wall, S0[1]] : [S0[0], B.L.wall];
        if (s === 1) pulse(g, hit, sub(k, 0.8, 1), "key", 8);
      }
      const heard = s === 2 ? sub(k, 0.9, 1) : s > 2 ? 1 - sub(a3, 0, 0.3) : 0;
      if (heard > 0){
        if (s === 2) pulse(g, S0, sub(k, 0.9, 1), "key", 10);
        if (air) T(g, 100, 246, "听到回声", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: heard });
        else T(g, S0[0] + 102, 214, "收到回波", { size: 19, fill: "key", weight: 600, opacity: heard });
      }
      /* ---- 第 4 步：来回的路程 ---- */
      if (a3 > 0){
        const p1 = ease(sub(a3, 0.2, 0.6)), p2 = ease(sub(a3, 0.55, 0.95));
        if (air){
          const x0 = S0[0], x1 = B.L.wall - 4;
          if (p1 > 0) arrow(g, x0, 250, lerp(x0, x1, p1), 250, "main", 3);
          if (p2 > 0) arrow(g, x1, 280, lerp(x1, x0, p2), 280, "key", 3);
          T(g, (x0 + x1) / 2, 240, "去：`v` × " + num(P.t / 2) + " s", { size: 19, anchor: "middle", fill: "main", opacity: sub(a3, 0.4, 0.6) });
          T(g, (x0 + x1) / 2, 304, "回：`v` × " + num(P.t / 2) + " s", { size: 19, anchor: "middle", fill: "key", opacity: sub(a3, 0.8, 1) });
        } else {
          const y0 = S0[1] + 14, y1 = B.L.wall - 4;
          if (p1 > 0) arrow(g, 440, y0, 440, lerp(y0, y1, p1), "main", 3);
          if (p2 > 0) arrow(g, 480, y1, 480, lerp(y1, y0, p2), "key", 3);
          T(g, 428, (y0 + y1) / 2 - 12, "去", { size: 19, anchor: "end", fill: "main", opacity: sub(a3, 0.4, 0.6) });
          T(g, 492, (y0 + y1) / 2 + 22, "回", { size: 19, fill: "key", opacity: sub(a3, 0.8, 1) });
        }
        T(g, 480, 552, "`s` = `v``t` = " + B.m.v + " m/s × " + num(P.t) + " s = " + num(B.s) + " m", { size: 27, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.6, 1) * (1 - sub(a4, 0, 0.3)) });
      }
      /* ---- 第 5 步：距离 = s / 2 ---- */
      if (a4 > 0){
        dim(g, dA, dB, sym + " = " + num(B.d) + " m", "ok", { opacity: sub(a4, 0.1, 0.6) });
        T(g, 480, 552, sym + " = `s`/2 = `v``t`/2 = " + num(B.s) + " m ÷ 2 = " + num(B.d) + " m", { size: 27, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0.4, 1) });
      }
    }
  };
})());
