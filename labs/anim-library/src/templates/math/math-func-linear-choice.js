/* 一次函数的应用：方案选择（两种收费方式比较） */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, rat, fracH, seg, dot, pulse, card, geo } = JY;
  const X0 = 92, Y0 = 84, X1 = 586, Y1 = 516;          // 坐标区（右侧留给式子）
  const PX = 656;                                      // 右侧文字区左边
  const UNIT = { "次": "每次", "千米": "每千米", "分钟": "每分钟", "件": "每件" };

  /* 数的写法：最多两位小数能写尽的直接写；否则写成简单分数；再不行写约等于 */
  const isShort = v => Math.abs(v * 100 - Math.round(v * 100)) < 1e-7;
  function fmt(v){ if (isShort(v)) return { s: num(v), approx: false };
    const r = rat(v, 12); if (r && Math.abs(r.n) < 1000) return { s: (r.n < 0 ? "−" : "") + Math.abs(r.n) + "/" + r.d, approx: false, r };
    return { s: num(v, 2), approx: true }; }
  const eqT = v => { const f = fmt(v); return (f.approx ? " ≈ " : " = ") + f.s; };              // 舞台用
  const valH = v => { const f = fmt(v); return f.r ? fracH(Math.abs(f.r.n), f.r.d) : f.s; };     // 字幕用
  const eqH = v => (fmt(v).approx ? " ≈ " : " = ") + valH(v);

  /* k x + b 的写法（k、b ≥ 0） */
  function rhs(k, b){
    const kx = k === 0 ? "" : (k === 1 ? "" : num(k)) + "`x`";
    if (!kx) return num(b);
    return b === 0 ? kx : kx + " + " + num(b);
  }
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");

  function build(P){
    const x0 = (P.b2 - P.b1) / (P.k1 - P.k2), y0 = P.k1 * x0 + P.b1;
    const xmax = 2 * x0, f1 = x => P.k1 * x + P.b1, f2 = x => P.k2 * x + P.b2;
    const ymax = Math.max(f1(xmax), f2(xmax)) * 1.1;
    const left = P.b1 < P.b2 ? "甲" : "乙", right = left === "甲" ? "乙" : "甲";  // x < x0 时谁便宜
    return { x0, y0, xmax, ymax, f1, f2, left, right };
  }

  return {
    id: "math-func-linear-choice", subject: "数学", module: "函数", title: "一次函数应用：方案选择",
    desc: "两种收费方式“起步价 + 单价×数量”的比较：画出两条一次函数图象，求交点，分段比较哪种更省钱。方案选择、费用比较类应用题用它。",
    kps: ["一次函数的应用", "方案选择问题", "一次函数与一元一次方程", "一次函数与一元一次不等式", "利用图象比较函数值大小"],
    params: [
      { key: "b1", label: "甲的起步价（固定费用）", min: 0, max: 300, step: 5, unit: "元" },
      { key: "k1", label: "甲的单价", min: 0, max: 50, step: 0.1, unit: "元" },
      { key: "b2", label: "乙的起步价（固定费用）", min: 0, max: 300, step: 5, unit: "元" },
      { key: "k2", label: "乙的单价", min: 0, max: 50, step: 0.1, unit: "元" },
      { key: "unit", label: "数量的单位", values: ["次", "千米", "分钟", "件"], names: ["次（健身、游泳）", "千米（租车、打车）", "分钟（通话）", "件（印刷、购物）"] } ],
    presets: [
      { name: "健身：办卡还是不办卡", p: { b1: 0, k1: 40, b2: 200, k2: 20, unit: "次" } },
      { name: "租车：两家公司", p: { b1: 50, k1: 2.5, b2: 120, k2: 1.5, unit: "千米" } },
      { name: "通话套餐", p: { b1: 15, k1: 0.1, b2: 0, k2: 0.25, unit: "分钟" } },
      { name: "包月不限次（单价为 0）", p: { b1: 0, k1: 3, b2: 60, k2: 0, unit: "次" } },
      { name: "交点不是整数", p: { b1: 0, k1: 1.2, b2: 20, k2: 0.5, unit: "件" } },
      { name: "填错的例子（甲处处更便宜）", p: { b1: 10, k1: 2, b2: 20, k2: 3, unit: "件" }, bad: true } ],
    validate(P){
      if (Math.abs(P.k1 - P.k2) < 1e-9) return `两个单价都是 ${num(P.k1)} 元，两条直线平行或重合，没有交点，无需分段比较。请让甲、乙的单价不同。`;
      if (P.b1 === P.b2) return `两个起步价都是 ${num(P.b1)} 元，两条线只在 x = 0 处相交，单价低的总是更省。请让起步价不同。`;
      const x0 = (P.b2 - P.b1) / (P.k1 - P.k2);
      if (x0 <= 0){ const c = P.b1 < P.b2 ? "甲" : "乙", o = c === "甲" ? "乙" : "甲";
        return `${c}的起步价和单价都不高于${o}，x > 0 时${c}总是更便宜，两条线在 x > 0 内没有交点。请让起步价低的方案单价更高。`; }
      return null;
    },
    stepNames: ["列出表达式", "画甲的图象", "画乙的图象", "求交点", "分段比较", "得出结论"],
    caption(P, s){
      const { x0, y0, left, right } = build(P), u = P.unit, per = UNIT[u];
      const e1 = html("`y`_{甲} = " + rhs(P.k1, P.b1)), e2 = html("`y`_{乙} = " + rhs(P.k2, P.b2));
      const pr = k => k === 0 ? "不再另外收费" : `${per} ${num(k)} 元`;
      const ray = (k, b) => `从 (0, ${num(b)}) 出发的射线${k === 0 ? "，平行于 <i>x</i> 轴" : ""}`;
      switch (s){
        case 0: return `设数量为 <i>x</i> ${u}。甲：起步 ${num(P.b1)} 元，${pr(P.k1)}，${e1}；乙：起步 ${num(P.b2)} 元，${pr(P.k2)}，${e2}。`;
        case 1: return `${e1}（<i>x</i> ≥ 0）${P.k1 === 0 ? "" : "是一次函数，"}图象是${ray(P.k1, P.b1)}。`;
        case 2: return `${e2}（<i>x</i> ≥ 0）的图象是${ray(P.k2, P.b2)}。`;
        case 3: return `令 <i>y</i><sub>甲</sub> = <i>y</i><sub>乙</sub>，解得 <i>x</i>${eqH(x0)}，此时两种方案都花 ${valH(y0)} 元，就是两线的交点 <i>P</i>。`;
        case 4: return `交点左边，${left}的图象在下方，${left}更省；交点右边，${right}的图象在下方，${right}更省。`;
        default: return `<b>少于 ${valH(x0)} ${u}选${left}，恰好 ${valH(x0)} ${u}两种一样，多于 ${valH(x0)} ${u}选${right}。</b>`;
      }
    },
    draw(g, P, s, k){
      const { x0, y0, xmax, ymax, f1, f2, left, right } = build(P);
      const pl = JY.plane({ xmin: 0, xmax, ymin: 0, ymax, box: [X0, Y0, X1, Y1], equal: false });
      const { sx, sy } = pl, col = { "甲": "main", "乙": "alt" };
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "方案选择：哪种更省钱", { size: 27, fill: "main", weight: 600, halo: false });

      pl.grid(g, { opacity: a0 });
      const busyX = a3 > 0 ? [[sx(x0) - 30, sx(x0) + 30]] : [], busyY = a3 > 0 ? [sy(y0)] : [];
      pl.axes(g, { progress: a0, opacity: a0, xName: "`x`/" + P.unit, yName: "`y`/元", busyX, busyY });

      // 右侧：两个表达式
      T(g, PX, 120, "甲：`y`_{甲} = " + rhs(P.k1, P.b1), { size: 22, fill: "main", weight: 600, opacity: sub(a0, 0.2, 0.6) });
      T(g, PX, 158, "乙：`y`_{乙} = " + rhs(P.k2, P.b2), { size: 22, fill: "alt", weight: 600, opacity: sub(a0, 0.5, 0.9) });

      // 第 4 步的“下方”高亮放在线的下面
      if (a4 > 0){
        const cl = col[left], cr = col[right], fl = left === "甲" ? f1 : f2, fr = left === "甲" ? f2 : f1;
        const t1 = ease(sub(a4, 0, 0.5)), t2 = ease(sub(a4, 0.5, 1));
        if (t1 > 0){ const xe = x0 * t1;
          seg(g, [sx(0), sy(fl(0))], [sx(xe), sy(fl(xe))], { color: cl + "S", width: 12 });
          seg(g, [sx(0), sy(0)], [sx(xe), sy(0)], { color: cl, width: 7 }); }
        if (t2 > 0){ const xe = x0 + (xmax - x0) * t2;
          seg(g, [sx(x0), sy(fr(x0))], [sx(xe), sy(fr(xe))], { color: cr + "S", width: 12 });
          seg(g, [sx(x0), sy(0)], [sx(xe), sy(0)], { color: cr, width: 7 }); }
      }

      // 两条射线 + 线尾标注（两个标注至少隔开 28）
      let e1 = sy(f1(xmax)), e2 = sy(f2(xmax));
      if (Math.abs(e1 - e2) < 28){ const m = (e1 + e2) / 2, d = e1 <= e2 ? -14 : 14; e1 = m + d; e2 = m - d; }
      if (a1 > 0){
        pl.plot(g, f1, { from: 0, progress: a1, color: "main" });
        dot(g, [sx(0), sy(P.b1)], { r: 5, color: "main", opacity: sub(a1, 0, 0.2) });
        T(g, X1 + 8, e1 + 7, "`y`_{甲}", { size: 20, fill: "main", weight: 600, opacity: sub(a1, 0.8, 1) });
      }
      if (a2 > 0){
        pl.plot(g, f2, { from: 0, progress: a2, color: "alt" });
        dot(g, [sx(0), sy(P.b2)], { r: 5, color: "alt", opacity: sub(a2, 0, 0.2) });
        T(g, X1 + 8, e2 + 7, "`y`_{乙}", { size: 20, fill: "alt", weight: 600, opacity: sub(a2, 0.8, 1) });
      }

      // 交点
      if (a3 > 0){
        const Pp = [sx(x0), sy(y0)], t = sub(a3, 0, 0.5);
        pl.drop(g, x0, y0, { opacity: sub(a3, 0.3, 0.7) });
        if (s === 3) pulse(g, Pp, sub(a3, 0, 0.6), "key", 9);
        dot(g, Pp, { r: 6.5 * easeOut(t) + 0.01, color: "key" });
        // “P” 写在两条线夹出的上方空隙里
        const kH = Math.max(P.k1, P.k2), kL = Math.min(P.k1, P.k2);
        const dR = geo.unit([pl.ux, -kH * pl.uy]), dL = geo.unit([-pl.ux, kL * pl.uy]);
        let bis = geo.unit(geo.add(dR, dL)); if (!isFinite(bis[0]) || geo.len(bis) < 0.5) bis = [0, -1];
        const half = Math.acos(Math.max(-1, Math.min(1, geo.dot(dR, dL)))) / 2, dist = Math.min(64, Math.max(20, 15 / Math.max(0.05, Math.sin(half))));
        const lp = [Pp[0] + bis[0] * dist, Math.max(Y0 + 4, Pp[1] + bis[1] * dist)];
        T(g, lp[0], lp[1] + 7, "`P`", { size: 21, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.4, 0.8) });
        const o = sub(a3, 0.5, 0.9);
        T(g, sx(x0), sy(0) + 23, fmt(x0).s, { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: o });
        T(g, sx(0) - 9, sy(y0) + 6, fmt(y0).s, { size: 17, anchor: "end", fill: "key", weight: 600, opacity: o });
        T(g, PX, 214, "令 `y`_{甲} = `y`_{乙}：", { size: 19, opacity: sub(a3, 0.2, 0.5) });
        T(g, PX, 246, rhs(P.k1, P.b1) + " = " + rhs(P.k2, P.b2), { size: 19, opacity: sub(a3, 0.3, 0.6) });
        T(g, PX, 280, "`x`" + eqT(x0) + "，`y`" + eqT(y0), { size: 20, fill: "key", weight: 600, opacity: sub(a3, 0.6, 1) });
      }

      // 分段比较
      if (a4 > 0){
        const xs = fmt(x0).s, cmpL = left === "甲" ? "<" : ">";
        const cmpR = cmpL === "<" ? ">" : "<";
        T(g, PX, 338, "0 ≤ `x` < " + xs + "：`y`_{甲} " + cmpL + " `y`_{乙}", { size: 19, fill: col[left], weight: 600, opacity: sub(a4, 0.2, 0.5) });
        T(g, PX, 372, "`x` > " + xs + "：`y`_{甲} " + cmpR + " `y`_{乙}", { size: 19, fill: col[right], weight: 600, opacity: sub(a4, 0.7, 1) });
      }

      // 结论
      if (a5 > 0){
        const xs = fmt(x0).s, cg = card(g, PX - 14, 404, 300, 124, { opacity: sub(a5, 0, 0.4), stroke: "ok" });
        T(cg, PX, 438, "0 ≤ `x` < " + xs + "，选" + left, { size: 21, fill: "ok", weight: 600, opacity: sub(a5, 0.2, 0.5) });
        T(cg, PX, 474, "`x` = " + xs + "，两种一样", { size: 21, fill: "ok", weight: 600, opacity: sub(a5, 0.45, 0.75) });
        T(cg, PX, 510, "`x` > " + xs + "，选" + right, { size: 21, fill: "ok", weight: 600, opacity: sub(a5, 0.7, 1) });
      }
    }
  };
})());
