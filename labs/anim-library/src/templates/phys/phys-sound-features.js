/* 音调、响度与音色：示波器上的波形按频率、振幅、发声体真实计算；最后把两个声音的波形上下并排比较 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, num, seg, card } = JY;
  const SRC = { fork: "音叉", piano: "钢琴", flute: "长笛" }, KEYS = ["fork", "piano", "flute"];
  /* 一个周期内的波形（θ 是相位），之后统一缩放到最大偏离 = 1。只用奇次谐波，波峰和波谷一样高，振幅标得准 */
  const RAW = {
    fork: th => Math.sin(th),
    piano: th => Math.sin(th) + 0.5 * Math.sin(3 * th + 0.6) + 0.22 * Math.sin(5 * th + 1.4),
    flute: th => Math.sin(th) + 0.3 * Math.sin(3 * th) };
  const NORM = {}; KEYS.forEach(k => { let m = 0; for (let i = 0; i < 720; i++) m = Math.max(m, Math.abs(RAW[k](i / 720 * 2 * Math.PI))); NORM[k] = m; });
  const wf = (src, th) => RAW[src](th) / NORM[src];

  const SX0 = 120, SX1 = 600, WIN = 10, PXMS = (SX1 - SX0) / WIN, U = 20;   // 示波器屏：10 ms，每格 20 像素
  const SCR1 = { y0: 80, y1: 310, yc: 195 }, SCR2 = { y0: 372, y1: 548, yc: 460 };
  const CX = 630, CW = 306;                                                  // 右栏卡片

  function screen(g, sc, o = {}){
    const gg = S(g, "g", { opacity: o.opacity });
    S(gg, "rect", { x: SX0, y: sc.y0, width: SX1 - SX0, height: sc.y1 - sc.y0, rx: 6, fill: "soft", stroke: "ink", "stroke-width": 2 });
    for (let i = 1; i < WIN; i++) S(gg, "line", { x1: SX0 + i * PXMS, y1: sc.y0 + 2, x2: SX0 + i * PXMS, y2: sc.y1 - 2, stroke: "grid", "stroke-width": 1 });
    for (let j = -5; j <= 5; j++){ const y = sc.yc - j * U; if (y > sc.y0 + 4 && y < sc.y1 - 4) S(gg, "line", { x1: SX0 + 2, y1: y, x2: SX1 - 2, y2: y, stroke: j === 0 ? "aux" : "grid", "stroke-width": j === 0 ? 1.4 : 1 }); }
    for (let i = 0; i <= WIN; i += 2) T(gg, SX0 + i * PXMS, sc.y1 + 20, i === WIN ? "10 ms" : String(i), { size: 16, anchor: i === WIN ? "end" : "middle", fill: "aux" });
    return gg;
  }
  /* 波形：时间窗 [0, win] ms，频率 f Hz，振幅 a 像素，画到 [x0, x1] */
  function wave(g, x0, x1, yc, win, f, a, src, o = {}){
    const p = o.progress == null ? 1 : clamp(o.progress, 0, 1); if (p <= 0) return;
    const n = 500, tEnd = win * p; let d = "";
    for (let i = 0; i <= n; i++){ const t = tEnd * i / n, x = x0 + (x1 - x0) * t / win, y = yc - a * wf(src, 2 * Math.PI * f * t / 1000);
      d += (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1); }
    S(g, "path", { d, fill: "none", stroke: o.color || "main", "stroke-width": o.width || 3, "stroke-linejoin": "round", "stroke-linecap": "round", opacity: o.opacity });
  }
  const cyc = f => f * WIN / 1000;                                  // 10 ms 内振动的次数
  const Tms = f => 1000 / f;
  function cmp(P){
    const pitch = P.f > P.f2 ? "甲的音调高" : P.f < P.f2 ? "乙的音调高" : "音调相同";
    const loud = P.A > P.A2 ? "甲的响度大" : P.A < P.A2 ? "乙的响度大" : "响度相同";
    return { pitch, loud };
  }

  return {
    id: "phys-sound-features", subject: "物理", module: "声现象", title: "音调、响度与音色",
    desc: "按频率、振幅和发声体（音叉 / 钢琴 / 长笛）画出声音的波形，依次说明频率决定音调、振幅决定响度、波形形状决定音色，最后把甲、乙两个声音的波形上下并排比较。看波形判断音调、响度、音色的题用它。",
    kps: ["音调与频率的关系", "响度与振幅的关系", "音色（波形形状）", "根据波形图比较音调、响度、音色", "声音的三个特性"],
    params: [
      { key: "src", label: "发声体", values: ["fork", "piano", "flute"], names: ["音叉", "钢琴", "长笛"] },
      { key: "f", label: "甲的频率", min: 200, max: 1000, step: 50, unit: "Hz" },
      { key: "A", label: "甲的振幅", min: 1, max: 4, step: 0.5, unit: "格" },
      { key: "f2", label: "乙的频率", min: 200, max: 1000, step: 50, unit: "Hz" },
      { key: "A2", label: "乙的振幅", min: 1, max: 4, step: 0.5, unit: "格" } ],
    presets: [
      { name: "音调不同、响度相同", p: { src: "fork", f: 400, A: 3, f2: 200, A2: 3 } },
      { name: "音调相同、响度不同", p: { src: "piano", f: 300, A: 1.5, f2: 300, A2: 3.5 } },
      { name: "音调、响度都不同", p: { src: "flute", f: 800, A: 2, f2: 400, A2: 3.5 } },
      { name: "高频小振幅", p: { src: "fork", f: 1000, A: 1, f2: 200, A2: 4 } },
      { name: "钢琴低音", p: { src: "piano", f: 200, A: 4, f2: 250, A2: 2.5 } } ],
    stepNames: ["一段波形", "频率与音调", "振幅与响度", "波形与音色", "比较两个声音"],
    dur: [1600, 1800, 1500, 1800, 1800],
    caption(P, s){
      const n = cyc(P.f), c = cmp(P), src = SRC[P.src];
      switch (s){
        case 0: return `这是${src}发声时的波形（甲）。横向是时间，共 10 ms；上下偏离中线的多少表示振动的幅度。`;
        case 1: return `1 s 内振动的次数叫<b>频率</b>。甲 10 ms 内振动 ${num(n)} 次，<i>f</i> = ${num(P.f)} Hz。频率越高，波形越密，<b>音调越高</b>。`;
        case 2: return `振动的幅度叫<b>振幅</b>，甲的振幅 <i>A</i> = ${num(P.A)} 格。振幅越大，波峰越高，<b>响度越大</b>。`;
        case 3: return `频率、振幅都相同，音叉、钢琴、长笛的波形<b>形状不同</b>，听起来不同，这就是<b>音色</b>不同。`;
        default: return `乙也是${src}发声：${num(P.f2)} Hz，振幅 ${num(P.A2)} 格。<b>${c.pitch}，${c.loud}</b>；同一发声体，音色相同。`;
      }
    },
    draw(g, P, s, k){
      T(g, 24, 38, "音调、响度与音色", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const src = SRC[P.src], n = cyc(P.f), per = Tms(P.f) * PXMS, ap = P.A * U, yc = SCR1.yc;

      /* ---- 甲的示波器屏 ---- */
      screen(g, SCR1, { opacity: sub(a0, 0, 0.3) });
      T(g, SX0, SCR1.y0 - 10, "甲：" + src + "，" + num(P.f) + " Hz", { size: 20, fill: "main", weight: 600, opacity: sub(a0, 0, 0.3) });
      // 第 2 步：一个个周期（交替的底色 + 序号）
      if (a1 > 0){
        const full = Math.floor(n + 1e-9);
        for (let i = 0; i < full; i++){
          const t = clamp(a1 * (full + 2) - i, 0, 1); if (t <= 0) continue;
          const x = SX0 + i * per;
          if (i % 2 === 0) S(g, "rect", { x, y: SCR1.y0 + 2, width: per, height: SCR1.y1 - SCR1.y0 - 4, fill: "keyS", opacity: 0.6 * t });
          T(g, x + per / 2, SCR1.y0 + 21, String(i + 1), { size: 16, anchor: "middle", fill: "key", weight: 600, opacity: t });
        }
      }
      wave(g, SX0, SX1, yc, WIN, P.f, ap, P.src, { progress: ease(sub(a0, 0.25, 1)) });
      // 第 3 步：振幅（左侧标尺 + 虚线）
      if (a2 > 0){
        const t = easeOut(sub(a2, 0, 0.6)), yt = yc - ap * t;
        S(g, "line", { x1: SX0 - 18, y1: yc, x2: SX0 - 18, y2: yt, stroke: "key", "stroke-width": 3, "stroke-linecap": "round" });
        S(g, "line", { x1: SX0 - 26, y1: yc, x2: SX0 - 10, y2: yc, stroke: "key", "stroke-width": 2 });
        S(g, "line", { x1: SX0 - 26, y1: yt, x2: SX0 - 10, y2: yt, stroke: "key", "stroke-width": 2 });
        S(g, "line", { x1: SX0 + 2, y1: yc - ap, x2: SX1 - 2, y2: yc - ap, stroke: "key", "stroke-width": 1.6, "stroke-dasharray": "6 6", opacity: sub(a2, 0.5, 1) });
        T(g, SX0 - 34, yc - ap / 2 + 7, "`A`", { size: 21, anchor: "end", fill: "key", weight: 600, opacity: sub(a2, 0.4, 0.8) });
      }

      /* ---- 第 4 步：三种发声体（同频率、同振幅） ---- */
      const oM = sub(a3, 0, 0.4) * (1 - sub(a4, 0, 0.3));
      if (oM > 0){
        const pw = 150, gap = 15, my = 448, mh = 128, am = 44;
        KEYS.forEach((key, i) => {
          const x = SX0 + i * (pw + gap), sel = key === P.src, t = sub(a3, i * 0.2, i * 0.2 + 0.4);
          if (t <= 0) return;
          const gg = S(g, "g", { opacity: oM * t });
          S(gg, "rect", { x, y: my - mh / 2, width: pw, height: mh, rx: 6, fill: "soft", stroke: sel ? "key" : "ink", "stroke-width": sel ? 3 : 1.6 });
          S(gg, "line", { x1: x + 4, y1: my, x2: x + pw - 4, y2: my, stroke: "aux", "stroke-width": 1.2 });
          wave(gg, x + 8, x + pw - 8, my, 2.5, 1000, am, key, { width: 2.6, color: sel ? "key" : "main" });
          T(gg, x + pw / 2, my + mh / 2 + 28, SRC[key], { size: 20, anchor: "middle", fill: sel ? "key" : "ink", weight: sel ? 600 : 400 });
        });
      }

      /* ---- 第 5 步：乙的示波器屏 ---- */
      if (a4 > 0){
        const o = sub(a4, 0.2, 0.5);
        screen(g, SCR2, { opacity: o });
        T(g, SX0, SCR2.y0 - 10, "乙：" + src + "，" + num(P.f2) + " Hz", { size: 20, fill: "alt", weight: 600, opacity: o });
        wave(g, SX0, SX1, SCR2.yc, WIN, P.f2, P.A2 * U, P.src, { color: "alt", progress: ease(sub(a4, 0.35, 0.9)) });
        const ap2 = P.A2 * U, t = sub(a4, 0.5, 0.9);
        if (t > 0){
          const gg = S(g, "g", { opacity: t });
          S(gg, "line", { x1: SX0 - 18, y1: SCR2.yc, x2: SX0 - 18, y2: SCR2.yc - ap2, stroke: "alt", "stroke-width": 3, "stroke-linecap": "round" });
          S(gg, "line", { x1: SX0 - 26, y1: SCR2.yc, x2: SX0 - 10, y2: SCR2.yc, stroke: "alt", "stroke-width": 2 });
          S(gg, "line", { x1: SX0 - 26, y1: SCR2.yc - ap2, x2: SX0 - 10, y2: SCR2.yc - ap2, stroke: "alt", "stroke-width": 2 });
          T(gg, SX0 - 34, SCR2.yc - ap2 / 2 + 7, "`A`", { size: 21, anchor: "end", fill: "alt", weight: 600 });
        }
      }

      /* ---- 右栏：结论卡片 ---- */
      const cardAt = (y, h, op, accent, l1, l2, o = {}) => {
        if (op <= 0) return;
        const gg = card(g, CX, y, CW, h, { opacity: op });
        S(gg, "rect", { x: CX, y, width: 6, height: h, fill: accent });
        T(gg, CX + 20, y + 33, l1, { size: 21, halo: false });
        T(gg, CX + 20, y + 68, l2, { size: 20, fill: "key", weight: 600, halo: false });
      };
      cardAt(80, 88, sub(a1, 0.4, 1), "main", "`f` = " + num(P.f) + " Hz，`T` = " + num(Tms(P.f)) + " ms", "频率越高，音调越高");
      cardAt(180, 88, sub(a2, 0.4, 1), "main", "振幅 `A` = " + num(P.A) + " 格", "振幅越大，响度越大");
      cardAt(280, 88, sub(a3, 0.6, 1), "main", "发声体：" + src, "波形形状不同，音色不同");
      if (a4 > 0){
        const c = cmp(P), op = sub(a4, 0.7, 1), y = 388, h = 160;
        const gg = card(g, CX, y, CW, h, { opacity: op });
        S(gg, "rect", { x: CX, y, width: 6, height: h, fill: "alt" });
        T(gg, CX + 20, y + 32, "比较甲、乙", { size: 21, weight: 600, halo: false });
        const sgn = (a, b) => a > b ? ">" : a < b ? "<" : "=";
        T(gg, CX + 20, y + 66, "音调：" + (P.f > P.f2 ? "甲高" : P.f < P.f2 ? "乙高" : "相同"), { size: 20, fill: "key", weight: 600, halo: false });
        T(gg, CX + 150, y + 66, "`f`_{甲} " + sgn(P.f, P.f2) + " `f`_{乙}", { size: 18, fill: "aux", halo: false });
        T(gg, CX + 20, y + 100, "响度：" + (P.A > P.A2 ? "甲大" : P.A < P.A2 ? "乙大" : "相同"), { size: 20, fill: "key", weight: 600, halo: false });
        T(gg, CX + 150, y + 100, "`A`_{甲} " + sgn(P.A, P.A2) + " `A`_{乙}", { size: 18, fill: "aux", halo: false });
        T(gg, CX + 20, y + 134, "音色：相同（波形形状一样）", { size: 20, fill: "key", weight: 600, halo: false });
      }
    }
  };
})());
