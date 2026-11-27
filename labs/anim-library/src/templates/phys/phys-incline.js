/* 斜面：直接提升与沿斜面拉的比较，FL = Gh + fL，斜面越缓越省力，机械效率 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, vis, sub, num, seg, poly, dot, pulse } = JY;
  const GY = 480, CX = 420, RX = 610, BOX = 40, LIFT = CX + 40;      // 地面、直角顶点 x、右栏、物体边长、竖直提升那一列
  const eq = x => (Math.abs(x * 10 - Math.round(x * 10)) > 1e-6 ? "≈ " : "= ") + num(x, 1);
  const pct = x => { const v = x * 100; return (Math.abs(v * 10 - Math.round(v * 10)) > 1e-6 ? "≈ " : "= ") + num(v, 1) + "%"; };

  function derive(P){
    const F0 = P.G * P.h / P.L, F = F0 + P.f, sn = P.h / P.L;
    // 对比用一个同样高、更陡的斜面：缓的时候长度减半，本来就陡的时候取 sin 更接近 1 的那个
    const L2 = sn <= 0.4 ? P.L / 2 : Math.round(P.h / ((1 + sn) / 2) * 10) / 10;
    return { F0, F, L2, F2: P.G * P.h / L2, Wy: P.G * P.h, Wt: F * P.L, eta: P.G * P.h / (F * P.L), sc: 70 / P.G };
  }
  function geom(P, d){
    const sin = P.h / P.L, cos = Math.sqrt(1 - sin * sin), base = l => Math.sqrt(l * l - P.h * P.h);
    const K = Math.min(330 / P.h, 380 / Math.max(base(P.L), base(d.L2)), (CX - 30 - 90 * sin) / base(P.L));
    const C = [CX, GY], B = [CX, GY - P.h * K], A = [CX - base(P.L) * K, GY], A2 = [CX - base(d.L2) * K, GY];
    const e = [cos, -sin], nr = [-sin, -cos], Lp = P.L * K;
    const at = (p, k1, k2) => [p[0] + e[0] * k1 + nr[0] * k2, p[1] + e[1] * k1 + nr[1] * k2];
    const boxAt = u => { const P0 = at(A, (Lp - BOX) * u, 0); return { P0, pts: [P0, at(P0, BOX, 0), at(P0, BOX, BOX), at(P0, 0, BOX)], ctr: at(P0, BOX / 2, BOX / 2) }; };
    return { sin, cos, K, A, B, C, A2, e, nr, Lp, at, boxAt };
  }
  /* 线段 a→b 的倾角（度）和朝右下的法向 */
  function geo2(a, b){ const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return { deg: Math.atan2(-dy, dx) * 180 / Math.PI, n: [dy / l, -dx / l] }; }
  function bracketV(g, x, y1, y2, col){
    seg(g, [x, y1], [x, y2], { color: col, width: 2 });
    [y1, y2].forEach(y => seg(g, [x - 6, y], [x + 6, y], { color: col, width: 2 }));
  }

  return {
    id: "phys-incline", subject: "物理", module: "简单机械", title: "斜面",
    desc: "给出斜面高、斜面长、物重和摩擦力，比较直接提升与沿斜面拉的力，得出斜面省力费距离、FL = Gh + fL、斜面越缓越省力，并算机械效率。",
    kps: ["斜面是省力的简单机械", "斜面省力但费距离", "不计摩擦时 FL = Gh，有摩擦时 FL = Gh + fL", "斜面越缓越省力", "斜面的机械效率"],
    params: [
      { key: "h", label: "斜面高 h", min: 0.5, max: 2, step: 0.1, unit: "m" },
      { key: "L", label: "斜面长 L", min: 2, max: 10, step: 0.5, unit: "m" },
      { key: "G", label: "物重 G", min: 100, max: 1000, step: 10, unit: "N" },
      { key: "f", label: "摩擦力 f（0 表示不计摩擦）", min: 0, max: 100, step: 5, unit: "N" } ],
    presets: [
      { name: "有摩擦的斜面", p: { h: 1, L: 5, G: 200, f: 10 } },
      { name: "不计摩擦", p: { h: 1, L: 4, G: 500, f: 0 } },
      { name: "较陡的斜面", p: { h: 1.5, L: 2.5, G: 300, f: 20 } },
      { name: "很缓的斜面", p: { h: 0.5, L: 10, G: 800, f: 30 } },
      { name: "填错的例子（摩擦力太大，不省力）", p: { h: 1.5, L: 2, G: 100, f: 40 }, bad: true } ],
    validate(P){
      if (P.L <= P.h) return `斜面长 L = ${num(P.L)} m 不大于斜面高 h = ${num(P.h)} m，这不是斜面。请让 L 大于 h。`;
      if (P.h / P.L > 0.75) return `斜面高 ${num(P.h)} m、长 ${num(P.L)} m，太陡了（h/L 超过 0.75）。请加长斜面或降低高度。`;
      const F = P.G * P.h / P.L + P.f;
      if (F >= P.G) return `沿斜面的拉力 F = Gh/L + f = ${num(F, 1)} N，不小于物重 ${num(P.G)} N，斜面不省力，讲不了“省力”。请减小摩擦力 f 或让斜面更长。`;
      return null;
    },
    stepNames: ["竖直提升", "沿斜面拉", "省力费距离", "功的关系", "越缓越省力", "机械效率"],
    dur: [1700, 1600, 1300, 1500, 1500, 1300],
    caption(P, s){
      const d = derive(P), F = `<i>F</i>`, G = `<i>G</i>`, L = `<i>L</i>`, h = `<i>h</i>`;
      switch (s){
        case 0: return `把重 ${num(P.G)} N 的物体直接竖直提高 ${h} = ${num(P.h)} m，匀速提升时拉力 <i>F</i><sub>1</sub> = ${G} = <b>${num(P.G)} N</b>。`;
        case 1: return `改成沿斜面匀速拉上去：拉力只要 ${F} ${eq(d.F)} N，比 ${G} = ${num(P.G)} N <b>小</b>。`;
        case 2: return `省了力，却多走了路：沿斜面要移动 ${L} = ${num(P.L)} m，比 ${h} = ${num(P.h)} m 长。斜面<b>省力、费距离</b>。`;
        case 3: return P.f === 0 ? `不计摩擦时，拉力做的功等于直接提升做的功：<b>${F}${L} = ${G}${h}</b>，所以 ${F} = ${G}${h}/${L} ${eq(d.F0)} N。`
          : `有摩擦时还要克服摩擦做功：<b>${F}${L} = ${G}${h} + <i>f</i>${L}</b>，${F} = ${G}${h}/${L} + <i>f</i> ${eq(d.F0)} N + ${num(P.f)} N ${eq(d.F)} N。`;
        case 4: return `高度不变，换成更陡的斜面 ${L}′ = ${num(d.L2)} m：不计摩擦时 ${F}′ = ${G}${h}/${L}′ ${eq(d.F2)} N，大于 ${G}${h}/${L} ${eq(d.F0)} N。<b>斜面越缓越省力</b>。`;
        default: return P.f === 0 ? `不计摩擦时 ${F}${L} = ${G}${h}，<i>η</i> = 100%，这是理想斜面；实际斜面总有摩擦，<i>η</i> &lt; 100%。`
          : `机械效率 <i>η</i> = ${G}${h}/(${F}${L}) = ${num(d.Wy)} J/${num(d.Wt, 1)} J <b>${pct(d.eta)}</b>。摩擦越小，效率越高。`;
      }
    },
    draw(g, P, s, k){
      const d = derive(P), I = geom(P, d), { A, B, C, A2, e, at } = I;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "斜面", { size: 27, fill: "main", weight: 600, halo: false });

      // ---- 右栏 ----
      const o0 = sub(a0, 0.3, 0.8), line = (y, txt, o, op) => T(g, RX, y, txt, { size: 20, halo: false, ...o, opacity: op });
      line(84, `\`G\` = ${num(P.G)} N，${P.f === 0 ? "不计摩擦" : `\`f\` = ${num(P.f)} N`}`, {}, o0);
      line(112, `\`L\` = ${num(P.L)} m，\`h\` = ${num(P.h)} m`, {}, o0);
      if (a0 > 0) line(152, `竖直提升：\`F\`_{1} = \`G\` = ${num(P.G)} N`, { fill: "key", weight: 600 }, sub(a0, 0.7, 1));
      if (a1 > 0) line(182, `沿斜面拉：\`F\` ${eq(d.F)} N`, { fill: "main", weight: 600 }, sub(a1, 0.6, 1));
      if (a2 > 0){ line(222, "`F` < `G`  →  省力", { fill: "ok", weight: 600 }, sub(a2, 0.2, 0.6)); line(250, "`L` > `h`  →  费距离", { fill: "ok", weight: 600 }, sub(a2, 0.5, 0.9)); }
      if (a3 > 0){
        line(292, "不计摩擦：`FL` = `Gh`", {}, sub(a3, 0, 0.4));
        line(320, "有摩擦：`FL` = `Gh` + `fL`", {}, sub(a3, 0.2, 0.6));
        line(352, P.f === 0 ? "本题不计摩擦：`F` = `Gh` / `L`" : "`F` = `Gh` / `L` + `f`", { fill: "main" }, sub(a3, 0.4, 0.8));
        line(382, P.f === 0 ? `${eq(d.F0)} N` : `${eq(d.F0)} N + ${num(P.f)} N ${eq(d.F)} N`, { fill: "main", weight: 600 }, sub(a3, 0.6, 1));
      }
      if (a4 > 0){
        line(424, "`h` 一定时，`L` 越长，`F` 越小", { fill: "alt", weight: 600 }, sub(a4, 0.5, 0.8));
        line(452, `\`L\`′ = ${num(d.L2)} m：\`F\`′ = \`Gh\` / \`L\`′ ${eq(d.F2)} N`, { fill: "alt" }, sub(a4, 0.6, 1));
      }
      if (a5 > 0){
        line(496, "`η` = `W`_{有} / `W`_{总} = `Gh` / `FL`", {}, sub(a5, 0, 0.5));
        T(g, RX + 18, 534, P.f === 0 ? "= 100%（理想斜面）" : `= ${num(d.Wy)} J / ${num(d.Wt, 1)} J ${pct(d.eta)}`, { size: 24, fill: "key", weight: 600, halo: false, opacity: sub(a5, 0.4, 1) });
      }

      // ---- 斜面 ----
      const c0 = sub(a0, 0, 0.3);
      seg(g, [24, GY], [LIFT + 50, GY], { width: 2.4, opacity: c0 });
      poly(g, [A, B, C], { fill: "soft", opacity: c0 });
      // 对比用的另一个斜面（虚线），L′ 沿虚线写在内侧
      if (a4 > 0){
        seg(g, A2, B, { color: "alt", width: 2.4, dash: "9 7", progress: ease(sub(a4, 0, 0.5)) });
        const u2 = geo2(A2, B), tq = 0.62, m = [A2[0] + (B[0] - A2[0]) * tq - u2.n[0] * 16, A2[1] + (B[1] - A2[1]) * tq - u2.n[1] * 16];
        T(g, m[0], m[1] + 6, `\`L\`′ = ${num(d.L2)} m`, { size: 18, anchor: "middle", fill: "alt", weight: 600, rotate: -u2.deg, opacity: sub(a4, 0.4, 0.8) });
        if (s === 4) pulse(g, A2, sub(a4, 0, 0.6), "alt", 6);
      }
      // L：沿斜面，画在外侧
      if (a2 > 0){
        const off = BOX + 50, p1 = at(A, 0, off), p2 = at(B, 0, off), g2 = S(g, "g", { opacity: sub(a2, 0.3, 0.8) });
        seg(g2, p1, p2, { color: "ok", width: 2 });
        [A, B].forEach(q => seg(g2, at(q, 0, off - 7), at(q, 0, off + 7), { color: "ok", width: 2 }));
        const m = at([(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], 0, off + 18);
        T(g2, m[0], m[1] + 6, `\`L\` = ${num(P.L)} m`, { size: 19, anchor: "middle", fill: "ok", weight: 600, rotate: -Math.asin(I.sin) * 180 / Math.PI });
      }

      // ---- 竖直提升（紧挨着直角边 BC）：提升的距离就是 h ----
      const lift = ease(sub(a0, 0.25, 0.75)), ly = GY - BOX / 2 - lift * (GY - B[1]);
      const lg = S(g, "g", { opacity: sub(a0, 0.1, 0.3) });
      if (lift > 0 && a2 <= 0) seg(lg, [LIFT, GY], [LIFT, ly + BOX / 2], { color: "aux", width: 2, dash: "5 5" });
      if (a2 > 0){
        const gg = S(g, "g", { opacity: sub(a2, 0, 0.5) }), hy = GY - B[1] < 34 ? GY + 24 : (B[1] + GY) / 2 + 6;
        bracketV(gg, LIFT, B[1], GY, "ok");
        T(gg, LIFT + 12, hy, `\`h\` = ${num(P.h)} m`, { size: 19, fill: "ok", weight: 600 });
      }
      S(lg, "rect", { x: LIFT - BOX / 2, y: ly - BOX / 2, width: BOX, height: BOX, rx: 3, fill: "obj", stroke: "ink", "stroke-width": 2.4 });
      if (a0 > 0.75){
        const fa = easeOut(sub(a0, 0.75, 1)), L1 = P.G * d.sc;
        dot(g, [LIFT, ly], { r: 3.5 });
        arrow(g, LIFT, ly, LIFT, ly - L1 * fa, "key", 3.6);
        T(g, LIFT + 14, ly - L1 / 2 + 6, `\`F\`_{1} = \`G\` = ${num(P.G)} N`, { size: 19, fill: "key", weight: 600, opacity: fa });
      }

      // ---- 斜面上的物体：重力 G、拉力 F、摩擦力 f ----
      const u = 0.5 * ease(sub(a1, 0, 0.7)), bx = I.boxAt(u);
      if (a1 > 0) poly(g, I.boxAt(0).pts, { stroke: "aux", width: 2, dash: "7 6", opacity: sub(a1, 0, 0.3) });
      poly(g, bx.pts, { fill: "obj", opacity: sub(a0, 0.2, 0.6) });
      if (a1 > 0){
        const ea = easeOut(sub(a1, 0, 0.5)), LF0 = Math.max(14, d.F * d.sc), LF = LF0 * ea, LG = P.G * d.sc, fr = at(bx.P0, BOX, BOX / 2), tip = [fr[0] + e[0] * LF, fr[1] + e[1] * LF];
        arrow(g, bx.ctr[0], bx.ctr[1], bx.ctr[0], bx.ctr[1] + LG * ea, "key", 3.4);
        T(g, bx.ctr[0], Math.max(bx.ctr[1] + LG + 22, GY + 24), `\`G\` = ${num(P.G)} N`, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0.4, 0.8) });
        if (LF > 1) arrow(g, fr[0], fr[1], tip[0], tip[1], "main", 3.6);   // 拉力画在绳子拉着的前表面上
        dot(g, bx.ctr, { r: 3.5 });
        const tl = at([fr[0] + e[0] * LF0, fr[1] + e[1] * LF0], 6, 16);
        T(g, tl[0], tl[1] + 6, `\`F\` ${eq(d.F)} N`, { size: 19, fill: "main", weight: 600, opacity: sub(a1, 0.4, 0.8) });
      }
      // 摩擦力：沿斜面向下，画在接触面
      if (a3 > 0 && P.f > 0){
        const lf = Math.max(16, P.f * d.sc), p = at(bx.P0, 0, -4), q = [p[0] - e[0] * lf * easeOut(sub(a3, 0, 0.5)), p[1] - e[1] * lf * easeOut(sub(a3, 0, 0.5))];
        arrow(g, p[0], p[1], q[0], q[1], "alt", 3.4);
        const ql = at([p[0] - e[0] * lf, p[1] - e[1] * lf], -4, 16);
        T(g, ql[0], ql[1] + 6, `\`f\` = ${num(P.f)} N`, { size: 18, anchor: "end", fill: "alt", weight: 600, opacity: sub(a3, 0.3, 0.7) });
      }
    }
  };
})());
