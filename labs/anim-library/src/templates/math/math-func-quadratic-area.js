/* 抛物线中的三角形面积最值 —— 铅垂高 × 水平宽 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, lerp, clamp, num, rat, seg, poly, dot, card, pulse } = JY;
  const BOX = [56, 86, 596, 566];                 // 主坐标系
  const PAN = [628, 70, 312, 512];                // 右侧说明卡片 x, y, w, h
  const MINI = [674, 414, 906, 516];              // 卡片里 S–t 小图

  /* ---- 标注自动避让：候选方向里挑一个不压线、不压字、不出界的位置 ---- */
  function placer(bound){
    const lines = [], boxes = [];
    const DIR = { r: [1, 0], l: [-1, 0], u: [0, -1], d: [0, 1], ur: [1, -1], ul: [-1, -1], dr: [1, 1], dl: [-1, 1] };
    const hit = (a, b, r) => { let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
      const c = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const t = q / p; if (p < 0){ if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } return true; };
      return c(-dx, a[0] - r[0]) && c(dx, r[2] - a[0]) && c(-dy, a[1] - r[1]) && c(dy, r[3] - a[1]); };
    const ovl = (r, q, m) => r[0] < q[2] + m && r[2] > q[0] - m && r[1] < q[3] + m && r[3] > q[1] - m;
    return {
      line(pts){ if (pts.length > 1) lines.push(pts); },
      box(r){ boxes.push(r); },
      pt(p, rad = 7){ boxes.push([p[0] - rad, p[1] - rad, p[0] + rad, p[1] + rad]); },
      put(g, p, text, o = {}){
        const size = o.size || 20, el = T(g, p[0], p[1], text, { size, anchor: "middle", fill: o.fill || "ink", weight: o.weight, opacity: o.opacity });
        let w = String(text).replace(/[`{}_^]/g, "").length * size * 0.56;
        try { const m = el.getComputedTextLength(); if (m > 0) w = m; } catch (e) {}
        const h = size * 0.86, dist = o.dist == null ? 9 : o.dist;
        let best = null;
        (o.dirs || ["ur", "u", "ul", "r", "l", "dr", "dl", "d"]).forEach((nm, i) => { const d = DIR[nm], f = d[0] && d[1] ? 0.72 : 1;
          [0, 12].forEach(ex => {
            const cx = p[0] + d[0] * (dist * f + ex + w / 2), cy = p[1] + d[1] * (dist * f + ex + h / 2), r = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
            let pen = i * 3 + ex;
            if (r[0] < bound[0] || r[1] < bound[1] || r[2] > bound[2] || r[3] > bound[3]) pen += 2000;
            boxes.forEach(q => { if (ovl(r, q, 3)) pen += 150; });
            const rr = [r[0] - 2, r[1] - 1, r[2] + 2, r[3] + 1];
            lines.forEach(L => { for (let j = 0; j + 1 < L.length; j++) if (hit(L[j], L[j + 1], rr)){ pen += 70; break; } });
            if (!best || pen < best.pen) best = { pen, cx, cy, r };
          }); });
        el.setAttribute("x", best.cx.toFixed(1)); el.setAttribute("y", (best.cy + size * 0.35).toFixed(1));
        boxes.push(best.r); return el;
      }
    };
  }

  /* 数值显示：简单分数写成 a/b，否则保留两位小数 */
  const ratX = x => rat(x, 12) || (Math.abs(x * 100 - Math.round(x * 100)) < 1e-7 ? null : rat(x, 64));
  const fv = x => { const r = ratX(x); if (!r) return num(x); return r.d === 1 ? num(r.n) : (r.n < 0 ? "−" : "") + Math.abs(r.n) + "/" + r.d; };
  const numH = x => { const r = ratX(x); if (!r) return num(x); return r.d === 1 ? num(r.n) : (r.n < 0 ? "−" : "") + JY.fracH(Math.abs(r.n), r.d); };
  const exact = x => !!rat(x, 12);
  /* 多项式 c2·v² + c1·v + c0（v 是变量名），给舞台用（反引号斜体） */
  function poly2(c2, c1, c0, v){
    const parts = [];
    const term = (c, pw) => { if (Math.abs(c) < 1e-12) return;
      const m = Math.abs(c), sgn = c < 0 ? "−" : "+", body = pw === 0 ? num(m) : (Math.abs(m - 1) < 1e-12 ? "" : num(m)) + "`" + v + "`" + (pw === 2 ? "^{2}" : "");
      parts.push(parts.length ? ` ${sgn} ${body}` : (c < 0 ? "−" : "") + body); };
    term(c2, 2); term(c1, 1); term(c0, 0);
    return parts.length ? parts.join("") : "0";
  }
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");

  function build(P){
    const { a, b, c } = P, D = b * b - 4 * a * c, sq = Math.sqrt(D);
    const xA = (-b + sq) / (2 * a), xB = (-b - sq) / (2 * a);          // a < 0：xA < 0 < xB
    const kv = c - b * b / (4 * a), m = -c / xB;                         // 顶点纵坐标、直线 BC 的斜率
    const f = x => a * x * x + b * x + c, gl = x => m * x + c;
    const tStar = xB / 2, Smax = -a * xB * xB * xB / 8;
    // 画面范围：A、O、B、顶点都在里面；两轴单位长度之比不超过 2
    const x0 = Math.min(xA, 0), span = xB - x0;
    let xmin = x0 - 0.15 * span, xmax = xB + 0.15 * span, ymin = -0.17 * kv, ymax = kv * 1.14;
    const Wb = BOX[2] - BOX[0], Hb = BOX[3] - BOX[1];
    let ux = Wb / (xmax - xmin), uy = Hb / (ymax - ymin);
    if (ux > 2 * uy) ux = 2 * uy; if (uy > 2 * ux) uy = 2 * ux;
    const cx = (xmin + xmax) / 2, cy = (ymin + ymax) / 2;
    xmin = cx - Wb / 2 / ux; xmax = cx + Wb / 2 / ux;
    const ylo = Math.max(cy - Hb / 2 / uy, ymin); ymin = ylo; ymax = ylo + Hb / uy;
    const pl = JY.plane({ xmin, xmax, ymin, ymax, box: BOX, equal: false, tickX: JY.niceStep(ux, 50), tickY: JY.niceStep(uy, 46) });
    return { xA, xB, kv, m, f, gl, tStar, Smax, pl, approx: !exact(xA) || !exact(xB),
      PQ: t => f(t) - gl(t), S: t => (f(t) - gl(t)) * xB / 2 };
  }
  /* 第 6 步里 P 的位置：先往 C 走，再走到 B 附近，最后停在中间 */
  function tAt(P, B, a5){
    if (a5 <= 0) return P.t;
    const lo = 0.15 * B.xB, hi = 0.85 * B.xB;
    if (a5 < 0.25) return lerp(P.t, lo, ease(sub(a5, 0, 0.25)));
    if (a5 < 0.65) return lerp(lo, hi, ease(sub(a5, 0.25, 0.65)));
    return lerp(hi, B.tStar, ease(sub(a5, 0.65, 0.9)));
  }

  return {
    id: "math-func-quadratic-area", subject: "数学", module: "函数", title: "抛物线中的三角形面积最值",
    desc: "开口向下的抛物线 y = ax² + bx + c（c > 0）与 x 轴交于 A、B，与 y 轴交于 C，P 是直线 BC 上方抛物线上的动点：用铅垂高 PQ × 水平宽求 △PBC 的面积，并求面积最大值。二次函数综合题求三角形面积最值时用。",
    kps: ["二次函数与三角形面积", "铅垂高、水平宽求面积", "待定系数法求一次函数解析式", "二次函数的最值", "动点问题"],
    params: [
      { key: "a", label: "a（a < 0）", min: -2, max: -0.25, step: 0.25 },
      { key: "b", label: "b", min: -1, max: 4, step: 0.5 },
      { key: "c", label: "c（c > 0）", min: 1, max: 6, step: 0.5 },
      { key: "t", label: "P 的横坐标 t", min: 0.25, max: 4, step: 0.25 } ],
    presets: [
      { name: "y = −x² + 2x + 3", p: { a: -1, b: 2, c: 3, t: 2 } },
      { name: "y = −½x² + 3/2·x + 2", p: { a: -0.5, b: 1.5, c: 2, t: 1 } },
      { name: "对称轴在 y 轴左侧", p: { a: -1, b: -1, c: 6, t: 0.5 } },
      { name: "开口较大", p: { a: -0.25, b: 1, c: 3, t: 4 } },
      { name: "交点不是整数", p: { a: -1, b: 1, c: 3, t: 1 } },
      { name: "填错的例子（P 在 BC 下方）", p: { a: -1, b: 2, c: 3, t: 3.5 }, bad: true } ],
    validate(P){
      if (!(P.a < 0)) return "a 必须小于 0（抛物线开口向下），这样直线 BC 上方才有抛物线。";
      if (!(P.c > 0)) return "c 必须大于 0，让 C 在 y 轴正半轴上。";
      const B = build(P);
      if (B.xB / (B.xB - B.xA) < 0.25) return `B(${num(B.xB)}, 0) 离 y 轴太近，直线 BC 上方的部分太窄，画不清楚。请把 b 调大一些。`;
      const lo = 0.1 * B.xB, hi = 0.9 * B.xB;
      if (P.t < lo || P.t > hi) return `P 要在直线 BC 上方，横坐标 t 必须在 0 和 x_B = ${num(B.xB)} 之间，且别贴着 B、C。请让 t 在 ${num(Math.ceil(lo * 100) / 100)} ~ ${num(Math.floor(hi * 100) / 100)} 之间。`;
      return null;
    },
    stepNames: ["抛物线", "直线 BC", "点 P", "铅垂高", "面积公式", "面积最值"],
    dur: [1300, 1300, 1200, 1400, 1700, 3600],
    caption(P, s){
      const B = build(P), t = P.t, e = html("`y` = " + poly2(P.a, P.b, P.c, "x"));
      const pt = (x, y) => `(${fv(x)}, ${fv(y)})`;
      switch (s){
        case 0: return `抛物线 ${e} 与 <i>x</i> 轴交于 <i>A</i>${pt(B.xA, 0)}、<i>B</i>${pt(B.xB, 0)}，与 <i>y</i> 轴交于 <i>C</i>${pt(0, P.c)}。${B.approx ? "（坐标保留两位小数）" : ""}`;
        case 1: return `连接 <i>BC</i>。把 <i>B</i>、<i>C</i> 两点代入 <i>y</i> = <i>kx</i> + <i>b</i>，求得直线 <i>BC</i>：${html("`y` = " + poly2(0, B.m, P.c, "x"))}。`;
        case 2: return `点 <i>P</i> 在直线 <i>BC</i> 上方的抛物线上，横坐标 <i>t</i> = ${numH(t)}，所以 <i>P</i>${pt(t, B.f(t))}。`;
        case 3: return `过 <i>P</i> 作 <i>y</i> 轴的平行线交 <i>BC</i> 于 <i>Q</i>${pt(t, B.gl(t))}。<b>铅垂高 <i>PQ</i> = <i>y</i><sub>P</sub> − <i>y</i><sub>Q</sub> = ${numH(B.PQ(t))}</b>。`;
        case 4: return `<i>PQ</i> 把 △<i>PBC</i> 分成两个三角形，两条高之和就是水平宽 <i>x</i><sub>B</sub> − <i>x</i><sub>C</sub>，所以 <b><i>S</i> = ½·<i>PQ</i>·(<i>x</i><sub>B</sub> − <i>x</i><sub>C</sub>) = ${numH(B.S(t))}</b>。`;
        default: return `<i>PQ</i> = ${html(poly2(P.a, -P.a * B.xB, 0, "t"))}，当 <i>t</i> = ${fracHx(B)} 时 <i>PQ</i> 最长，<b>△<i>PBC</i> 面积最大，是 ${numH(B.Smax)}</b>，这时 <i>P</i> 的横坐标是 <i>B</i>、<i>C</i> 横坐标的平均数。`;
      }
      function fracHx(B){ return `${JY.fracH("<i>x</i><sub>B</sub>", 2)} = ${numH(B.tStar)}`; }
    },
    draw(g, P, s, k){
      const B = build(P), { pl } = B, { sx, sy } = pl, X0 = pl.X0, X1 = pl.X1, Y0 = pl.Y0, Y1 = pl.Y1;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const t = tAt(P, B, a5);
      const A = [sx(B.xA), sy(0)], Bp = [sx(B.xB), sy(0)], C = [sx(0), sy(P.c)], O = [sx(0), sy(0)];
      const Pp = [sx(t), sy(B.f(t))], Q = [sx(t), sy(B.gl(t))], Dp = [sx(t), sy(0)];
      T(g, 24, 38, "抛物线中的三角形面积最值", { size: 27, fill: "main", weight: 600, halo: false });

      pl.grid(g, { opacity: a0 * 0.8 });
      pl.axes(g, { opacity: a0, progress: a0 });
      pl.plot(g, B.f, { progress: sub(a0, 0.2, 0.9) });

      // 第 5 步：三角形 PBC 着色、水平宽
      if (a4 > 0){
        poly(g, [Pp, C, Bp], { stroke: null, fill: "mainS", opacity: 0.75 * sub(a4, 0, 0.4) });
        seg(g, O, Bp, { color: "alt", width: 6, progress: ease(sub(a4, 0.45, 0.85)), opacity: 0.85 });
      }
      // 第 2 步：直线 BC
      if (a1 > 0) seg(g, C, Bp, { color: "ink", width: 2.8, progress: ease(a1) });
      // 第 5 步：PC、PB
      if (a4 > 0){ seg(g, Pp, C, { progress: ease(sub(a4, 0.1, 0.45)) }); seg(g, Pp, Bp, { progress: ease(sub(a4, 0.1, 0.45)) }); }
      // 第 4 步：过 P 作 y 轴的平行线
      if (a3 > 0){
        seg(g, Q, Dp, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a3, 0.3, 0.7)) });
        seg(g, Pp, Q, { color: "key", width: 4.2, progress: ease(sub(a3, 0, 0.55)) });
      }

      // 标注：位置用整张最后的图来算，前后各步不跳
      const lab = placer([X0 - 40, 52, X1 + 14, 592]);
      const curve = []; for (let i = 0; i <= 120; i++){ const x = pl.xl + (pl.xr - pl.xl) * i / 120, y = sy(B.f(x)); if (y > Y0 - 40 && y < Y1 + 40) curve.push([sx(x), y]); }
      lab.line(curve); lab.line([[X0, O[1]], [X1 + 20, O[1]]]); lab.line([[O[0], Y0 - 20], [O[0], Y1]]);
      lab.line([C, Bp]); lab.line([Pp, Dp]); lab.line([Pp, C]); lab.line([Pp, Bp]);
      [A, Bp, C, O, Pp, Q].forEach(p => lab.pt(p, 6));
      lab.box([O[0] - 24, O[1] + 6, O[0] - 6, O[1] + 26]);                      // 原点 O
      lab.box([X1, O[1] + 6, X1 + 22, O[1] + 30]); lab.box([O[0] - 26, Y0 - 30, O[0] - 6, Y0 - 4]);
      const lo = { size: 21 };
      lab.put(g, A, "`A`", { ...lo, dirs: ["dl", "ul", "d", "l"], opacity: sub(a0, 0.6, 1) });
      lab.put(g, Bp, "`B`", { ...lo, dirs: ["dr", "ur", "d", "r"], opacity: sub(a0, 0.6, 1) });
      lab.put(g, C, "`C`", { ...lo, dirs: ["ul", "l", "dl", "ur"], opacity: sub(a0, 0.6, 1) });
      if (a2 > 0) lab.put(g, Pp, "`P`", { ...lo, fill: "key", dirs: ["u", "ur", "ul", "r", "l"], opacity: sub(a2, 0.4, 1) });
      if (a3 > 0){
        const n = JY.geo.unit([-(Bp[1] - C[1]), Bp[0] - C[0]]);             // BC 的左下侧
        const dirs = n[0] < -0.6 ? ["dl", "l", "dr", "d"] : ["dl", "dr", "d", "l", "r"];
        lab.put(g, Q, "`Q`", { ...lo, dirs, opacity: sub(a3, 0.5, 1) });
      }

      // 点
      [A, Bp, C].forEach(p => dot(g, p, { r: 4.5, opacity: sub(a0, 0.5, 1) }));
      if (a3 > 0) dot(g, Q, { r: 4.5, opacity: sub(a3, 0.4, 0.8) });
      if (a2 > 0){ if (s === 2) pulse(g, Pp, a2, "key"); dot(g, Pp, { r: 6 * easeOut(a2), color: "key" }); }
      if (s === 5 && a5 > 0.9) pulse(g, Pp, sub(a5, 0.9, 1), "key", 9);

      // ---- 右侧卡片 ----
      const [cx0, cy0, cw, ch] = PAN, x = cx0 + 16, maxW = cw - 30;
      card(g, cx0, cy0, cw, ch, { opacity: a0 });
      const line = (y, s1, o) => { const el = T(g, x, y, s1, { size: 19, halo: false, ...o });
        try { const w = el.getComputedTextLength(); if (w > maxW) el.setAttribute("font-size", Math.max(15, 19 * maxW / w).toFixed(1)); } catch (e) {} return el; };
      const ptS = (x1, y1) => `(${fv(x1)}, ${fv(y1)})`;
      line(104, "`y` = " + poly2(P.a, P.b, P.c, "x"), { size: 21, fill: "main", weight: 600, opacity: a0 });
      line(136, "`A`" + ptS(B.xA, 0) + "，`B`" + ptS(B.xB, 0), { opacity: sub(a0, 0.6, 1) });
      line(164, "`C`" + ptS(0, P.c), { opacity: sub(a0, 0.6, 1) });
      line(198, "直线 `BC`：`y` = " + poly2(0, B.m, P.c, "x"), { opacity: a1 });
      if (a2 > 0) line(232, "`P`" + ptS(t, B.f(t)) + (a3 > 0 ? "，`Q`" + ptS(t, B.gl(t)) : ""), { fill: "key", opacity: a2 });
      if (a3 > 0) line(264, "铅垂高 `PQ` = " + fv(B.f(t)) + " − " + fv(B.gl(t)).replace(/^−(.*)$/, "(−$1)") + " = " + fv(B.PQ(t)), { fill: "key", weight: 600, opacity: sub(a3, 0.4, 1) });
      if (a4 > 0){
        line(296, "水平宽 `x`_{B} − `x`_{C} = " + fv(B.xB), { fill: "alt", weight: 600, opacity: sub(a4, 0.45, 0.85) });
        line(332, "`S`_{△PBC} = ½ · `PQ` · (`x`_{B} − `x`_{C})", { opacity: sub(a4, 0.6, 1) });
        line(364, "= ½ × " + fv(B.PQ(t)) + " × " + fv(B.xB) + " = " + fv(B.S(t)), { weight: 600, opacity: sub(a4, 0.7, 1) });
      }
      // 第 6 步：S 随 t 变化的小图
      if (a5 > 0){
        const mp = JY.plane({ xmin: 0, xmax: B.xB * 1.08, ymin: 0, ymax: B.Smax * 1.25, box: MINI, equal: false });
        const ga = sub(a5, 0, 0.15);
        mp.axes(g, { opacity: ga, progress: ga, ticks: false, xName: "`t`", yName: "`S`" });
        mp.plot(g, B.S, { from: 0, to: B.xB, width: 3, progress: sub(a5, 0.05, 0.3) });
        const xbP = [mp.sx(B.xB), mp.sy(0)];
        dot(g, xbP, { r: 3.5, opacity: ga });
        T(g, xbP[0], xbP[1] + 21, fv(B.xB), { size: 16, anchor: "middle", fill: "aux", halo: false, opacity: ga });
        const fin = sub(a5, 0.9, 1);
        if (fin > 0){
          mp.drop(g, B.tStar, B.Smax, { opacity: fin });
          T(g, mp.sx(B.tStar), mp.sy(0) + 21, fv(B.tStar), { size: 16, anchor: "middle", fill: "key", halo: false, opacity: fin });
          T(g, mp.sx(0) - 8, mp.sy(B.Smax) + 5, fv(B.Smax), { size: 16, anchor: "end", fill: "key", halo: false, opacity: fin });
          line(566, "`t` = " + fv(B.tStar) + " 时，`S`_{最大} = " + fv(B.Smax), { fill: "key", weight: 600, opacity: fin });
        }
        dot(g, [mp.sx(t), mp.sy(B.S(t))], { r: 5.5, color: "key", opacity: sub(a5, 0.15, 0.3) });
      }
    }
  };
})());
