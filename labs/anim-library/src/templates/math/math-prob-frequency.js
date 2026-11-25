/* 用频率估计概率：固定种子的伪随机试验，累计频率折线逐渐稳定 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, seg, dot, pulse } = JY;
  const BOX = [400, 104, 890, 468];

  /* 线性同余伪随机数：同一个种子每次得到同一串数 */
  function lcg(seed){ let s = (Math.round(seed) * 2654435761 + 12345) >>> 0; return () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 4294967296; }; }

  function build(P){
    const rnd = lcg(P.seed), n = P.n, hit = [], freq = [0]; let c = 0;
    for (let i = 1; i <= n; i++){ const h = rnd() < P.p; hit.push(h); if (h) c++; freq.push(c / i); }
    const coin = Math.abs(P.p - 0.5) < 1e-9, ev = coin ? "正面朝上" : "钉尖朝上";
    const marks = [1, 2, 3, 4, 5].map(j => { const t = n * j / 5; return { t, m: Math.round(freq[t] * t), f: freq[t] }; });
    const range = (a, b) => { let lo = 1, hi = 0; for (let i = a; i <= b; i++){ lo = Math.min(lo, freq[i]); hi = Math.max(hi, freq[i]); } return [lo, hi]; };
    const first20 = hit.slice(0, 20), m20 = first20.filter(x => x).length;
    return { n, hit, freq, coin, ev, marks, first20, m20, early: range(1, n / 5), late: range(n * 4 / 5, n), fn: freq[n] };
  }
  const f3 = x => num(x, 3);

  /* 试验的小图标：硬币（正/反），图钉（钉尖朝上 / 钉尖着地） */
  function icon(g, x, y, coin, up, t){
    if (t <= 0) return;
    const gg = S(g, "g", { opacity: Math.min(1, t * 1.5) });
    if (coin){
      S(gg, "ellipse", { cx: x, cy: y, rx: 16, ry: Math.max(1, 16 * easeOut(t)), fill: up ? "mainS" : "soft", stroke: up ? "main" : "aux", "stroke-width": 2 });
      if (t >= 0.7) T(gg, x, y + 5.5, up ? "正" : "反", { size: 15, anchor: "middle", fill: up ? "main" : "aux", weight: 600, halo: false });
    } else {
      const p = S(gg, "g", { transform: `rotate(${up ? 0 : 118} ${x} ${y})` }), c = up ? "main" : "aux";
      S(p, "line", { x1: x, y1: y + 2, x2: x, y2: y - 17, stroke: c, "stroke-width": 2.4, "stroke-linecap": "round" });
      S(p, "path", { d: `M${x - 13} ${y + 9}Q${x} ${y - 5} ${x + 13} ${y + 9}Z`, fill: up ? "mainS" : "soft", stroke: c, "stroke-width": 2 });
    }
  }

  return {
    id: "math-prob-frequency", subject: "数学", module: "统计与概率", title: "用频率估计概率",
    desc: "模拟大量重复试验（抛硬币、抛图钉），画出累计频率的折线，说明试验次数越多频率越稳定，用稳定值估计概率。随机数用固定种子，同一组参数每次画得一样。",
    kps: ["频率与概率的关系", "用频率估计概率", "大量重复试验中频率的稳定性"],
    params: [
      { key: "p", label: "概率 p（0.5 为抛硬币，其余为抛图钉）", min: 0.1, max: 0.9, step: 0.05 },
      { key: "n", label: "试验总次数", min: 500, max: 3000, step: 500, unit: "次" },
      { key: "seed", label: "随机种子", min: 1, max: 99, step: 1 } ],
    presets: [
      { name: "抛硬币 1000 次", p: { p: 0.5, n: 1000, seed: 7 } },
      { name: "抛图钉（约 0.6）", p: { p: 0.6, n: 2000, seed: 3 } },
      { name: "只做 500 次", p: { p: 0.5, n: 500, seed: 11 } },
      { name: "概率较小（约 0.2）", p: { p: 0.2, n: 3000, seed: 5 } },
      { name: "换一组随机数", p: { p: 0.5, n: 1000, seed: 42 } } ],
    stepNames: ["做试验", "累计频率", "越多越稳定", "稳定在哪", "估计概率"],
    caption(P, s){
      const b = build(P), what = b.coin ? "抛一枚硬币" : "抛一枚图钉";
      switch (s){
        case 0: return `${what}，记下是否${b.ev}。前 20 次${b.ev} ${b.m20} 次，频率是 ${b.m20} ÷ 20 = ${f3(b.m20 / 20)}。`;
        case 1: return `一直做到 ${b.n} 次，每做一次算一次<b>累计频率</b>（${b.ev}的次数 ÷ 试验次数），连成折线。`;
        case 2: return `次数少时频率忽高忽低（${f3(b.early[0])}～${f3(b.early[1])}）；次数多了，波动越来越小（${f3(b.late[0])}～${f3(b.late[1])}）。`;
        case 3: return `频率<b>稳定在 ${num(P.p)} 附近</b>摆动。做完 ${b.n} 次时，频率是 ${f3(b.fn)}。`;
        default: return `大量重复试验中，频率稳定在的常数就是概率的估计值：<b><i>P</i>（${b.ev}）≈ ${num(P.p)}</b>。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), n = b.n;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, "用频率估计概率", { size: 27, fill: "main", weight: 600, halo: false });
      T(g, 24, 76, (b.coin ? "抛硬币，看是否正面朝上" : "抛图钉，看是否钉尖朝上"), { size: 20 });

      // ---- 左：前 20 次试验 ----
      b.first20.forEach((h, i) => { const x = 54 + (i % 5) * 52, y = 124 + Math.floor(i / 5) * 46;
        icon(g, x, y, b.coin, h, sub(a0, 0.03 * i, 0.03 * i + 0.15)); });
      const c0 = sub(a0, 0.7, 1);
      T(g, 28, 322, `前 20 次：${b.ev} ${b.m20} 次`, { size: 19, opacity: c0 });
      T(g, 28, 352, `频率 = ${b.m20} ÷ 20 = ${f3(b.m20 / 20)}`, { size: 19, fill: "main", weight: 600, opacity: c0 });

      // ---- 右：累计频率折线 ----
      if (a1 <= 0) return;
      const ty = 0.1, busyY = a3 > 0 ? [0] : [];
      const pl = JY.plane({ xmin: 0, xmax: n, ymin: 0, ymax: 1, box: BOX, equal: false, tickY: ty });
      const { sx, sy } = pl;
      if (a3 > 0) [0, 0.05, -0.05].forEach(e => busyY.push(sy(P.p + e)));
      pl.grid(g, { opacity: sub(a1, 0, 0.3), stepY: 0.1, stepX: pl.tickX });
      pl.axes(g, { opacity: sub(a1, 0, 0.3), xName: "次数", yName: "频率", busyY });
      // 波动的范围（第 3 步）
      if (a2 > 0){
        const o = sub(a2, 0, 0.4) * (1 - 0.6 * a3);
        const band = (x0, x1, r, fill, color) => S(g, "rect", { x: sx(x0), y: sy(r[1]) - 3, width: sx(x1) - sx(x0), height: sy(r[0]) - sy(r[1]) + 6, rx: 4, fill, stroke: color, "stroke-width": 1.6, opacity: o });
        band(1, n / 5, b.early, "keyS", "key"); band(n * 4 / 5, n, b.late, "okS", "ok");
      }
      // 折线
      const shown = Math.max(1, Math.floor(n * ease(sub(a1, 0.15, 1))));
      let d = ""; for (let i = 1; i <= shown; i++) d += (i === 1 ? "M" : "L") + sx(i).toFixed(1) + " " + sy(b.freq[i]).toFixed(1);
      S(g, "path", { d, fill: "none", stroke: "main", "stroke-width": 2.4, "stroke-linejoin": "round" });
      // 稳定值的参考线（第 4 步）
      if (a3 > 0){
        seg(g, [sx(0), sy(P.p)], [sx(n), sy(P.p)], { color: "ok", width: 2.4, dash: "9 7", progress: ease(sub(a3, 0, 0.6)) });
        T(g, pl.sx(0) - 9, sy(P.p) + 6, num(P.p), { size: 18, anchor: "end", fill: "ok", weight: 600, opacity: sub(a3, 0.4, 0.8) });
      }
      if (a2 > 0){
        const o = sub(a2, 0.4, 0.8) * (1 - a3);
        T(g, (sx(1) + sx(n / 5)) / 2, sy(b.early[1]) - 12, "波动大", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: o });
        const ly = sy(b.late[1]) - 12 > BOX[1] + 30 ? sy(b.late[1]) - 12 : sy(b.late[0]) + 26;
        T(g, (sx(n * 4 / 5) + sx(n)) / 2, ly, "波动小", { size: 18, anchor: "middle", fill: "ok", weight: 600, opacity: o });
      }
      // 终点的频率
      if (a3 > 0){
        dot(g, [sx(n), sy(b.fn)], { r: 5, color: "key", opacity: sub(a3, 0.5, 0.8) });
        T(g, sx(n) + 10, sy(b.fn) + 6, f3(b.fn), { size: 17, fill: "key", weight: 600, opacity: sub(a3, 0.6, 1) });
      }
      // 左下：几个整数次时的频率表（第 2 步）
      const tb = sub(a1, 0.3, 0.7);
      if (tb > 0){
        const cols = [72, 172, 262], y0 = 398;
        S(g, "line", { x1: 28, y1: y0 + 8, x2: 312, y2: y0 + 8, stroke: "aux", "stroke-width": 1.4, opacity: tb });
        ["次数", b.coin ? "正面次数" : "朝上次数", "频率"].forEach((h, i) => T(g, cols[i], y0, h, { size: 17, anchor: "middle", fill: "aux", opacity: tb }));
        b.marks.forEach((r, j) => { const o = sub(a1, 0.35 + 0.12 * j, 0.5 + 0.12 * j), y = y0 + 30 + j * 27;
          if (o <= 0) return;
          T(g, cols[0], y, String(r.t), { size: 17, anchor: "middle", opacity: o });
          T(g, cols[1], y, String(r.m), { size: 17, anchor: "middle", opacity: o });
          T(g, cols[2], y, f3(r.f), { size: 17, anchor: "middle", fill: "main", weight: 600, opacity: o });
          dot(g, [sx(r.t), sy(r.f)], { r: 4.5, color: "main", opacity: o }); });
      }
      // 结论（第 5 步）
      if (a4 > 0){
        if (s === 4) pulse(g, [sx(n), sy(P.p)], a4, "ok", 8);
        T(g, (BOX[0] + BOX[2]) / 2, 556, `\`P\`（${b.ev}）≈ ${num(P.p)}`, { size: 27, anchor: "middle", fill: "key", weight: 600, opacity: easeOut(a4) });
      }
    }
  };
})());
