/* 数轴、相反数与绝对值 */
JY.register((() => {
  const { S, T, arrow, vis, sub, ease, easeOut, num, seg, dot, pulse, lerp } = JY;
  const Y = 300, OX = 480, U = 44;                 // 数轴所在高度、原点位置、单位长度（像素）
  const X = v => OX + v * U;
  const paren = v => v < 0 ? `(${num(v)})` : num(v);
  const absH = v => `|${num(v)}|`;
  /* 文字宽度估算（汉字 1 个字号，其余 0.55 个字号） */
  const tw = (s, size) => [...String(s).replace(/[`]/g, "").replace(/[_^]\{([^}]*)\}/g, "$1")].reduce((w, c) => w + (/[一-鿿，。（）]/.test(c) ? size : size * 0.56), 0);
  const cx = (x, w) => Math.max(26 + w / 2, Math.min(934 - w / 2, x));   // 文字中心不出界

  function build(P){
    const { a, b } = P;
    const L = [                                       // 上方：a、b 的标注；下方：−a、−b 的标注
      { x: X(a), t: "`a` = " + num(a), col: "main" },
      { x: X(b), t: "`b` = " + num(b), col: "alt" } ];
    const O = [
      { x: X(-a), t: "−`a` = " + num(-a), col: "main" },
      { x: X(-b), t: "−`b` = " + num(-b), col: "alt" } ];
    /* 两个标注放在同一行；挨得近就向两边推开，再整体收进舞台 */
    const spread = arr => { arr.forEach(o => { o.w = tw(o.t, 19); o.cx = o.x; });
      const [l, r] = arr[0].x <= arr[1].x ? [arr[0], arr[1]] : [arr[1], arr[0]], gap = (l.w + r.w) / 2 + 14;
      if (r.cx - l.cx < gap){ const m = (l.cx + r.cx) / 2; l.cx = m - gap / 2; r.cx = m + gap / 2; }
      const lo = 26 + l.w / 2 - l.cx, hi = r.cx + r.w / 2 - 934;
      if (lo > 0){ l.cx += lo; r.cx += lo; } else if (hi > 0){ l.cx -= hi; r.cx -= hi; } };
    spread(L); spread(O);
    L.forEach(o => { o.y = Y - 24; o.top = o.y - 16; });
    O.forEach(o => { o.y = Y + 62; });
    const big = a > b ? "a" : "b";
    return { a, b, L, O, big, d: Math.abs(a - b) };
  }
  /* 竖直虚线：从 y1 往下到 y2，但遇到 x 处的上方标注就停在它上面 */
  const dropStop = (L, x, yTo) => L.reduce((m, o) => Math.abs(x - o.cx) < o.w / 2 + 4 ? Math.min(m, o.top - 4) : m, yTo);
  function bracket(g, x1, x2, y, color, t, op){
    if (t <= 0) return;
    const xe = lerp(x1, x2, ease(t)), gg = S(g, "g", { opacity: op });
    seg(gg, [x1, y - 7], [x1, y + 7], { color, width: 2.4 });
    if (Math.abs(x2 - x1) > 1) seg(gg, [x1, y], [xe, y], { color, width: 2.8 });
    if (t >= 1) seg(gg, [x2, y - 7], [x2, y + 7], { color, width: 2.4 });
  }

  return {
    id: "math-num-line", subject: "数学", module: "数与式", title: "数轴、相反数与绝对值",
    desc: "给出两个数 a、b（−8~8），在数轴上标出它们，依次讲相反数（关于原点对称）、绝对值（到原点的距离）、比较大小（右边的大）和两点间的距离 |a − b|。",
    kps: ["数轴的三要素", "用数轴上的点表示有理数", "相反数", "绝对值的几何意义", "利用数轴比较有理数的大小", "数轴上两点间的距离"],
    params: [
      { key: "a", label: "a", min: -8, max: 8, step: 0.5 },
      { key: "b", label: "b", min: -8, max: 8, step: 0.5 } ],
    presets: [
      { name: "一负一正", p: { a: -3.5, b: 2 } },
      { name: "两个负数", p: { a: -2, b: -5.5 } },
      { name: "互为相反数", p: { a: 4, b: -4 } },
      { name: "有一个是 0", p: { a: 0, b: 6.5 } },
      { name: "两个正数离得很近", p: { a: 7.5, b: 8 } },
      { name: "填错的例子（a 与 b 相等）", p: { a: 3, b: 3 }, bad: true } ],
    validate(P){ return P.a === P.b ? `a 和 b 都是 ${num(P.a)}，是同一个点，没法比较大小和求距离。请取两个不相等的数。` : null; },
    stepNames: ["画数轴", "标出 a、b", "相反数", "绝对值", "比较大小", "两点间距离"],
    caption(P, s){
      const { a, b, d } = build(P), A = "<i>a</i>", B = "<i>b</i>";
      switch (s){
        case 0: return `数轴有三要素：<b>原点、正方向、单位长度</b>。这里向右为正方向，每一格表示 1。`;
        case 1: return `在数轴上找到表示 ${A} = ${num(a)} 和 ${B} = ${num(b)} 的点。原点右边是正数，左边是负数。`;
        case 2: return a === -b ? `只有符号不同的两个数互为相反数，对应的点<b>关于原点对称</b>。这里 −${A} = ${num(-a)} = ${B}，${A} 与 ${B} 恰好互为相反数。`
          : `只有符号不同的两个数互为相反数，对应的点<b>关于原点对称</b>：−${A} = ${num(-a)}，−${B} = ${num(-b)}。${a === 0 || b === 0 ? "0 的相反数是 0。" : ""}`;
        case 3: return `绝对值是数轴上的点到<b>原点的距离</b>：${absH(a)} = ${num(Math.abs(a))}，${absH(b)} = ${num(Math.abs(b))}。互为相反数的两个数绝对值相等。`;
        case 4: { const lo = a < b ? A : B, hi = a < b ? B : A, rel = a < b ? `${A} &lt; ${B}` : `${A} &gt; ${B}`;
          if (a < 0 && b < 0) return `两个负数比较，<b>绝对值大的反而小</b>：${absH(a)} ${Math.abs(a) > Math.abs(b) ? "&gt;" : "&lt;"} ${absH(b)}，所以 <b>${rel}</b>。`;
          return `数轴上右边的点表示的数总比左边的大。${hi} 在 ${lo} 的右边，所以 <b>${rel}</b>。`; }
        default: return `两点间的距离等于两数差的绝对值：|${A} − ${B}| = |${num(a)} − ${paren(b)}| = <b>${num(d)}</b>，也就是相隔 ${num(d)} 个单位长度。`;
      }
    },
    draw(g, P, s, k){
      const { a, b, L, O, big, d } = build(P), xa = X(a), xb = X(b);
      T(g, 24, 38, "数轴、相反数与绝对值", { size: 27, fill: "main", weight: 600, halo: false });

      const back = S(g, "g", {});                          // 压在刻度数字下面的引线
      // 第 1 步：数轴（直线、原点、正方向、单位长度）
      const a0 = vis(s, k, 0), pa = ease(sub(a0, 0, 0.5));
      arrow(g, 50, Y, lerp(60, 918, pa), Y, "ink", 2.6);
      for (let i = -9; i <= 9; i++){ const t = sub(a0, 0.35 + (i + 9) * 0.025, 0.5 + (i + 9) * 0.025); if (t <= 0) continue;
        seg(g, [X(i), Y - 7], [X(i), Y], { width: i === 0 ? 2.6 : 1.8, opacity: t });
        T(g, X(i), Y + 25, num(i), { size: 16, anchor: "middle", fill: i === 0 ? "ink" : "aux", weight: i === 0 ? 600 : 400, opacity: t }); }

      const a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const fadeOpp = 1 - 0.72 * a4;                      // 比较大小以后，相反数退到后面

      // 第 4 步：绝对值（到原点的距离），画在上方
      if (a3 > 0){
        const items = [[a, xa, "main", 0, "`a`"], [b, xb, "alt", 1, "`b`"]].map(([v, x, col, i, nm]) => ({ v, x, col, nm, by: Y - 104 - i * 42, t: sub(a3, i * 0.45, 0.55 + i * 0.45) }));
        items.forEach(({ v, x, col, by, t }) => { if (t <= 0) return;          // 先画线，再写字（字的白边盖住穿过的虚线）
          seg(g, [OX, by + 8], [OX, dropStop(L, OX, Y - 4)], { color: "aux", width: 1.8, dash: "5 5", opacity: t });
          if (v !== 0){ seg(g, [x, by + 8], [x, dropStop(L, x, Y - 4)], { color: "aux", width: 1.8, dash: "5 5", opacity: t }); bracket(g, OX, x, by, col, t); } });
        items.forEach(({ v, x, col, nm, by, t }) => { if (t <= 0) return;
          const txt = "|" + nm + "| = " + num(Math.abs(v)), w = tw(txt, 19);
          T(g, cx((OX + x) / 2, w), by - 11, txt, { size: 19, anchor: "middle", fill: col, weight: 600, opacity: sub(t, 0.5, 1) }); });
      }

      // 第 6 步：两点间距离，画在下方
      if (a5 > 0){
        const by = Y + 118, t = sub(a5, 0, 0.6);
        [xa, xb].forEach(x => seg(g, [x, Y + 6], [x, by - 8], { color: "aux", width: 1.8, dash: "5 5", opacity: t }));
        bracket(g, xa, xb, by, "key", t);
        const txt = "|`a` − `b`| = " + num(d), w = tw(txt, 19);
        T(g, cx((xa + xb) / 2, w), by + 28, txt, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a5, 0.5, 0.8) });
        T(g, 480, 558, `|\`a\` − \`b\`| = |${num(a)} − ${paren(b)}| = ${num(d)}`, { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: sub(a5, 0.6, 1) });
      }

      // 第 3 步：相反数（空心点，标在下方）。动画：点沿数轴滑到对称位置
      if (a2 > 0){
        [[a, "main", 0], [b, "alt", 1]].forEach(([v, col, i]) => {
          const t = sub(a2, i * 0.45, 0.55 + i * 0.45); if (t <= 0) return;
          const o = O[i];
          if (t < 1) dot(g, [lerp(X(v), X(-v), ease(sub(t, 0, 0.8))), Y], { r: 6, color: col, opacity: 0.6 });
          const tt = sub(t, 0.75, 1);
          if (tt > 0){ dot(g, [X(-v), Y], { r: 6.5, hollow: true, color: col, opacity: tt * fadeOpp });
            T(g, o.cx, o.y, o.t, { size: 19, anchor: "middle", fill: col, opacity: tt * fadeOpp });
            if (Math.abs(o.cx - X(-v)) > 6) seg(back, [X(-v), Y + 9], [o.cx, o.y - 18], { color: col, width: 1.4, opacity: tt * fadeOpp * 0.7 }); }
        });
      }

      // 第 2 步：a、b 两点
      if (a1 > 0){
        L.forEach((o, i) => { const t = sub(a1, i * 0.4, 0.6 + i * 0.4); if (t <= 0) return;
          dot(g, [o.x, Y], { r: 7 * easeOut(t), color: o.col });
          if (s === 1) pulse(g, [o.x, Y], t, o.col, 7);
          if (Math.abs(o.cx - o.x) > 6) seg(g, [o.x, Y - 9], [o.cx, o.y + 5], { color: o.col, width: 1.4, opacity: sub(t, 0.5, 1) * 0.7 });
          T(g, o.cx, o.y, o.t, { size: 19, anchor: "middle", fill: o.col, weight: 600, opacity: sub(t, 0.5, 1) }); });
      }

      // 第 5 步：比较大小
      if (a4 > 0){
        const ta = sub(a4, 0, 0.5);
        arrow(g, 330, 104, lerp(330, 630, ease(ta)), 104, "key", 3);
        T(g, 480, 90, "越往右，数越大", { size: 19, anchor: "middle", fill: "key", opacity: ta });
        if (s === 4) pulse(g, [big === "a" ? xa : xb, Y], sub(a4, 0.4, 1), "key", 9);
        const rel = a < b ? "<" : ">";
        T(g, 480, 508, `${num(a)} ${rel} ${num(b)}，即 \`a\` ${rel} \`b\``, { size: 26, anchor: "middle", fill: s === 4 ? "key" : "ink", weight: 600, opacity: sub(a4, 0.5, 1) });
      }
    }
  };
})());
