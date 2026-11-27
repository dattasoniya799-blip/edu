/* 二元一次方程组的图象解法 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, num, rat, numFrac, numH, seg, dot, extend, parMark, pulse, geo } = JY;
  const BOX = [360, 72, 916, 566];                       // 坐标区（右边）；左边写方程组、解和检验
  const fr = x => numFrac(x, 24);
  const frP = x => x < 0 ? "(" + fr(x) + ")" : fr(x);
  const frH = x => numH(x, 24);
  /* y = kx + b 的写法（舞台用，`x` 斜体） */
  function lineExpr(k, b){
    if (k === 0) return "`y` = " + num(b);
    let s = "`y` = " + (k === 1 ? "" : k === -1 ? "−" : num(k)) + "`x`";
    if (b !== 0) s += (b > 0 ? " + " : " − ") + num(Math.abs(b));
    return s;
  }
  const toH = s => s.replace(/`([^`]*)`/g, "<i>$1</i>");
  /* 把 x 代入 kx + b 的算式 */
  function subst(k, b, x){
    if (k === 0) return num(b);
    let s = k === 1 ? fr(x) : k === -1 ? "−" + frP(x) : num(k) + " × " + frP(x);
    if (b !== 0) s += (b > 0 ? " + " : " − ") + num(Math.abs(b));
    return s;
  }
  const parGap = k => Math.ceil(Math.sqrt(1 + k * k) * 2 - 1e-9) / 2;   // 平行时 b 至少要差这么多，两线才分得开

  /* 线段 ab 是否穿过矩形 [x0,y0,x1,y1] */
  function segHits(a, b, r){
    let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
    const clip = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const t = q / p; if (p < 0){ if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } return true; };
    return clip(-dx, a[0] - r[0]) && clip(dx, r[2] - a[0]) && clip(-dy, a[1] - r[1]) && clip(dy, r[3] - a[1]);
  }
  /* 在点 p 附近给一块宽 2hw、高 2hh 的文字找位置：不压 segs 里的线段，不压 occ 里的文字框，不出坐标区。离 p 越近越好 */
  function place(p, hw, hh, segs, occ, rmin = 12){
    let best = null;
    for (let i = 0; i < 16; i++){
      const an = i * Math.PI / 8, dv = [Math.cos(an), Math.sin(an)];
      for (let R = rmin; R <= 200; R += 3){
        const c = [p[0] + dv[0] * R, p[1] + dv[1] * R], r = [c[0] - hw - 3, c[1] - hh - 3, c[0] + hw + 3, c[1] + hh + 3];
        if (r[0] < BOX[0] + 2 || r[2] > BOX[2] - 2 || r[1] < BOX[1] + 2 || r[3] > BOX[3] - 2) continue;
        if (segs.some(sg => segHits(sg[0], sg[1], r))) continue;
        if (occ.some(o => Math.abs(o.c[0] - c[0]) < o.hw + hw + 4 && Math.abs(o.c[1] - c[1]) < o.hh + hh + 4)) continue;
        const sc = -R + (dv[1] < -0.3 ? 3 : 0); if (!best || sc > best.sc) best = { c, sc }; break;
      }
    }
    return best ? best.c : [p[0], p[1] - 24];
  }
  function build(P){
    const { k1, b1, k2, b2 } = P, par = k1 === k2;
    const X = par ? null : (b2 - b1) / (k1 - k2), Y = par ? null : k1 * X + b1;
    let x0 = par ? -5 : Math.min(0, X) - 3, x1 = par ? 5 : Math.max(0, X) + 3;
    const ys = par ? [0, b1, b2] : [0, b1, b2, Y], y0 = Math.min(...ys) - 2.5, y1 = Math.max(...ys) + 2.5;
    const W = BOX[2] - BOX[0], H = BOX[3] - BOX[1], u = Math.min(W / (x1 - x0), H / (y1 - y0), 56);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const pl = JY.plane({ xmin: cx - W / 2 / u, xmax: cx + W / 2 / u, ymin: cy - H / 2 / u, ymax: cy + H / 2 / u, box: BOX });
    const f1 = x => k1 * x + b1, f2 = x => k2 * x + b2;
    const ends = (f) => extend(pl.P([0, f(0)]), pl.P([1, f(1)]), [BOX[0] + 34, BOX[1] + 30, BOX[2] - 30, BOX[3] - 30]);
    const E1 = ends(f1), E2 = ends(f2), Ps = par ? null : pl.P([X, Y]);
    const ax = [pl.sx(0), pl.sy(0)];
    const distLine = (p, f) => { const a = pl.P([0, f(0)]), b = pl.P([1, f(1)]), d = geo.unit(geo.sub(b, a)); return Math.abs(geo.cross(d, geo.sub(p, a))); };
    const okPos = (p, m) => p[0] > BOX[0] + m && p[0] < BOX[2] - m && p[1] > BOX[1] + m && p[1] < BOX[3] - m;
    /* 直线编号 ①② 的位置：沿可见部分挑一个离交点、另一条线、坐标轴、已放标注都远的地方 */
    const placed = [];
    function tagPos(E, fSelf, fOther){
      if (!E) return null; const d = geo.unit(geo.sub(E[1], E[0])), n = [-d[1], d[0]];
      const fs = [0.92, 0.08, 0.8, 0.2, 0.7, 0.3, 0.6, 0.4, 0.5]; let first = null;
      for (const f of fs) for (const sd of [1, -1]){
        const c = geo.add(geo.lerp(E[0], E[1], f), geo.mul(n, 22 * sd)); if (!first) first = c;
        if (!okPos(c, 22)) continue;
        if (Ps && geo.dist(c, Ps) < 80) continue;
        if (distLine(c, fOther) < 24 || distLine(c, fSelf) < 16) continue;
        if (Math.abs(c[1] - ax[1]) < 20 || Math.abs(c[0] - ax[0]) < 22) continue;
        if (placed.some(q => geo.dist(q, c) < 70)) continue;
        placed.push(c); return c;
      }
      placed.push(first); return first;
    }
    const tag1 = tagPos(E1, f1, f2), tag2 = tagPos(E2, f2, f1);
    /* 直线上的两个示例点（方程的解）：横坐标取使 y 好算的数 */
    function samples(k, f, fOther){
      const stepx = Number.isInteger(k) ? 1 : 2, out = [];
      const xs = []; for (let i = 0; i <= 12; i++){ xs.push(i * stepx); if (i) xs.push(-i * stepx); }
      for (const x of xs){
        const y = f(x), p = pl.P([x, y]);
        if (!okPos(p, 40)) continue;
        if (Ps && geo.dist(p, Ps) < 70) continue;
        if (out.some(q => geo.dist(q.p, p) < 110)) continue;
        if (placed.some(q => geo.dist(q, p) < 60)) continue;
        out.push({ x, y, p }); if (out.length === 2) break;
      }
      // 标注：找一个不压两条直线、不压坐标轴、不压已放标注的位置
      return out.map(o => { const hw = (`(${num(o.x)}, ${num(o.y)})`.length * 17 * 0.5) / 2 + 3, c = place(o.p, hw, 11, lines, occ);
        occ.push({ c, hw, hh: 11 }); return { ...o, lab: c }; });
    }
    const full = f => extend(pl.P([0, f(0)]), pl.P([1, f(1)]), BOX), ya = clamp(pl.sy(0), BOX[1], BOX[3]), xa = clamp(pl.sx(0), BOX[0], BOX[2]);
    const lines = [full(f1), full(f2), [[BOX[0], ya], [BOX[2], ya]], [[xa, BOX[1]], [xa, BOX[3]]]].filter(Boolean), occ = [tag1, tag2].filter(Boolean).map(c => ({ c, hw: 12, hh: 12 }));
    const S1 = samples(k1, f1, f2), S2 = samples(k2, f2, f1);
    return { par, X, Y, pl, f1, f2, E1, E2, Ps, tag1, tag2, S1, S2, lines, occ: [tag1, tag2].filter(Boolean).map(c => ({ c, hw: 12, hh: 12 })) };
  }

  /* 写一行字，太宽就缩小字号 */
  function fitT(g, x, y, s, o, maxW){
    const t = T(g, x, y, s, o); let w = 0; try { w = t.getComputedTextLength(); } catch (e){}
    if (w > maxW){ const sz = Math.max(15, Math.floor((o.size || 20) * maxW / w)); t.setAttribute("font-size", sz); t.querySelectorAll("tspan[font-size]").forEach(ts => ts.setAttribute("font-size", sz * 0.68)); }
    return t;
  }
  function brace(g, x, ya, yb, o = {}){
    const ym = (ya + yb) / 2;
    S(g, "path", { d: `M${x + 8} ${ya}Q${x} ${ya} ${x} ${ya + 9}L${x} ${ym - 7}Q${x} ${ym} ${x - 7} ${ym}Q${x} ${ym} ${x} ${ym + 7}L${x} ${yb - 9}Q${x} ${yb} ${x + 8} ${yb}`,
      fill: "none", stroke: o.color || "ink", "stroke-width": 2.2, "stroke-linecap": "round", opacity: o.opacity });
  }

  return {
    id: "math-eq-system-graph", subject: "数学", module: "方程与不等式", title: "二元一次方程组的图象解法",
    desc: "给出两个化成 y = kx + b 形式的二元一次方程，画出两条直线，用交点坐标得到方程组的解并代入检验；两线平行时说明方程组无解。先把方程化成 y = kx + b 再填参数。",
    kps: ["二元一次方程组的图象解法", "二元一次方程与一次函数的关系", "方程组的解与两直线交点", "方程组无解与两直线平行"],
    params: [
      { key: "k1", label: "k₁（直线①）", min: -3, max: 3, step: 0.5 },
      { key: "b1", label: "b₁（直线①）", min: -6, max: 6, step: 0.5 },
      { key: "k2", label: "k₂（直线②）", min: -3, max: 3, step: 0.5 },
      { key: "b2", label: "b₂（直线②）", min: -6, max: 6, step: 0.5 } ],
    presets: [
      { name: "y = 2x + 1 与 y = −x + 4", p: { k1: 2, b1: 1, k2: -1, b2: 4 } },
      { name: "x + y = 3 与 2x − y = 0", p: { k1: -1, b1: 3, k2: 2, b2: 0 } },
      { name: "解是分数", p: { k1: 1, b1: 1, k2: -2, b2: 3 } },
      { name: "有一条是水平线", p: { k1: 0.5, b1: -2, k2: 0, b2: 1 } },
      { name: "两直线平行（无解）", p: { k1: 1, b1: 2, k2: 1, b2: -2 } },
      { name: "填错的例子（两线重合）", p: { k1: 2, b1: 1, k2: 2, b2: 1 }, bad: true } ],
    validate(P){
      const { k1, b1, k2, b2 } = P;
      if (k1 === k2 && b1 === b2) return `两个方程都是 ${lineExpr(k1, b1).replace(/`/g, "")}，是同一条直线（重合），方程组有无数个解，这个模板不画。请检查第二个方程。`;
      if (k1 === k2){ const need = parGap(k1);
        return Math.abs(b1 - b2) < need ? `两直线平行，但 b₁、b₂ 只差 ${num(Math.abs(b1 - b2))}，画出来几乎贴在一起。请让 b₁ 与 b₂ 至少相差 ${num(need)}。` : null; }
      const X = (b2 - b1) / (k1 - k2), Y = k1 * X + b1;
      if (Math.abs(X) > 10 || Math.abs(Y) > 10) return `两直线的交点 (${num(X)}, ${num(Y)}) 离原点太远，画不清楚。请调整参数，让方程组的解 x、y 都在 −10 ~ 10 之间。`;
      return null;
    },
    stepNames: ["建立坐标系", "画直线①", "画直线②", "找交点", "写出解", "代入检验"],
    caption(P, s){
      const B = build(P), { par, X, Y } = B, e1 = toH(lineExpr(P.k1, P.b1)), e2 = toH(lineExpr(P.k2, P.b2));
      const pt = q => `(${num(q.x)}, ${num(q.y)})`, ex = arr => arr.length ? "如 " + arr.map(pt).join("、") + "，" : "";
      switch (s){
        case 0: return `方程组里的两个方程 ${e1}、${e2} 都可以看成一次函数。先建立平面直角坐标系。`;
        case 1: return `方程① 的每一组解都对应一个点，${ex(B.S1)}这些点组成<b>直线①</b>。`;
        case 2: return `同样，方程② 的解组成<b>直线②</b>，${ex(B.S2)}都在直线②上。`;
        case 3: return par ? `<i>k</i><sub>1</sub> = <i>k</i><sub>2</sub> = ${num(P.k1)}，<i>b</i><sub>1</sub> ≠ <i>b</i><sub>2</sub>，两条直线<b>平行</b>，没有交点。`
          : `两直线交于点 <i>P</i>。<i>P</i> 既在直线①上又在直线②上，它的坐标<b>同时满足两个方程</b>。`;
        case 4: return par ? `没有一个点同时在两条直线上，所以方程组<b>无解</b>。`
          : `交点 <i>P</i>(${frH(X)}, ${frH(Y)}) 的坐标就是方程组的解：<b><i>x</i> = ${frH(X)}，<i>y</i> = ${frH(Y)}</b>。`;
        default: return par ? `代数验证：两个方程相减得 0 = ${num(P.b1 - P.b2)}，不成立，方程组确实无解。`
          : `把 <i>x</i> = ${frH(X)}，<i>y</i> = ${frH(Y)} 代入两个方程，左右两边都相等，解正确。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { par, X, Y, pl, f1, f2, Ps } = B;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "方程组的图象解法", { size: 27, fill: "main", weight: 600, halo: false });

      // 左栏：方程组
      brace(g, 40, 76, 160, { opacity: sub(a0, 0, 0.4) });
      fitT(g, 56, 108, lineExpr(P.k1, P.b1) + "　①", { size: 23, fill: "main", weight: 600, halo: false, opacity: sub(a0, 0, 0.4) }, 280);
      fitT(g, 56, 148, lineExpr(P.k2, P.b2) + "　②", { size: 23, fill: "alt", weight: 600, halo: false, opacity: sub(a0, 0.2, 0.6) }, 280);

      // 坐标系
      const busyX = [], busyY = [];
      if (s >= 4 && !par){ busyX.push([pl.sx(X) - 30, pl.sx(X) + 30]); busyY.push(pl.sy(Y)); }
      pl.grid(g, { opacity: a0 });
      pl.axes(g, { opacity: a0, progress: a0, busyX, busyY });

      // 直线①②（从左到右画出来）+ 编号 + 示例点
      const drawLine = (f, col, a, tag, txt) => {
        if (a <= 0) return;
        pl.plot(g, f, { color: col, progress: sub(a, 0, 0.6), width: 3.4 });
        if (tag) T(g, tag[0], tag[1] + 7, txt, { size: 21, anchor: "middle", fill: col, weight: 600, opacity: sub(a, 0.5, 0.8) });
      };
      drawLine(f1, "main", a1, B.tag1, "①");
      drawLine(f2, "alt", a2, B.tag2, "②");
      const samp = (arr, col, a, fade) => { const o = sub(a, 0.6, 1) * (1 - fade); if (o <= 0.01) return;
        arr.forEach(q => { dot(g, q.p, { r: 5.5, hollow: true, color: col, opacity: o });
          T(g, q.lab[0], q.lab[1] + 6, `(${num(q.x)}, ${num(q.y)})`, { size: 17, anchor: "middle", fill: col, opacity: o }); }); };
      samp(B.S1, "main", a1, a2);
      samp(B.S2, "alt", a2, a3);

      // 交点（或平行）
      if (a3 > 0){
        if (par){
          const m = (E, col) => { if (E) parMark(g, geo.lerp(E[0], E[1], 0.47), geo.lerp(E[0], E[1], 0.53), 1, { color: col, size: 8, width: 2.6, opacity: a3 }); };
          m(B.E1, "main"); m(B.E2, "alt");
        } else {
          if (a4 > 0) pl.drop(g, X, Y, { opacity: a4 });
          dot(g, Ps, { r: 7.5 * easeOut(sub(a3, 0, 0.5)), color: "key" });
          if (s === 3) pulse(g, Ps, sub(a3, 0.3, 1), "key", 10);
        }
      }
      if (!par && a3 > 0){
        // 交点的名字 / 坐标：放在两线夹角较大、离坐标轴较远的一侧
        const lab = a4 > 0 ? `\`P\`(${fr(X)}, ${fr(Y)})` : "`P`";
        const t = T(g, 0, 0, lab, { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: a4 > 0 ? a4 : sub(a3, 0.4, 1) });
        let w = 60; try { w = t.getComputedTextLength(); } catch (e){}
        // 读坐标的两条虚线也要避开（第 5 步才有，但位置从第 4 步就按它算，免得标注跳动）
        const drops = [[Ps, [Ps[0], clamp(pl.sy(0), BOX[1], BOX[3])]], [Ps, [clamp(pl.sx(0), BOX[0], BOX[2]), Ps[1]]]];
        const best = { c: place(Ps, w / 2 + 2, 11, [...B.lines, ...drops], B.occ, 14) };
        t.setAttribute("x", best.c[0]); t.setAttribute("y", best.c[1] + 7);
      }

      // 左栏：解
      if (a4 > 0){
        const go = S(g, "g", { opacity: a4 });
        if (par){
          T(go, 34, 236, "方程组无解", { size: 25, fill: "key", weight: 600, halo: false });
          T(go, 34, 272, "（两直线平行，没有交点）", { size: 18, halo: false });
        } else {
          T(go, 34, 212, "方程组的解：", { size: 20, halo: false });
          brace(go, 40, 226, 306, { color: "ok" });
          fitT(go, 56, 257, "`x` = " + fr(X), { size: 23, fill: "ok", weight: 600, halo: false }, 270);
          fitT(go, 56, 296, "`y` = " + fr(Y), { size: 23, fill: "ok", weight: 600, halo: false }, 270);
        }
      }
      // 左栏：检验
      if (a5 > 0){
        T(g, 34, 362, "代入检验", { size: 20, halo: false, opacity: sub(a5, 0, 0.3) });
        if (par){
          fitT(g, 34, 400, "① − ② 得：", { size: 20, fill: "ink", halo: false, opacity: sub(a5, 0.2, 0.5) }, 296);
          fitT(g, 34, 440, `0 = ${num(P.b1)} − ${P.b2 < 0 ? "(" + num(P.b2) + ")" : num(P.b2)} = ${num(P.b1 - P.b2)}`, { size: 21, fill: "key", weight: 600, halo: false, opacity: sub(a5, 0.4, 0.7) }, 296);
          fitT(g, 34, 480, "不成立，方程组无解", { size: 20, fill: "key", halo: false, opacity: sub(a5, 0.7, 1) }, 296);
        } else {
          fitT(g, 34, 400, `①：${fr(Y)} = ${subst(P.k1, P.b1, X)} ✓`, { size: 20, fill: "main", halo: false, opacity: sub(a5, 0.2, 0.5) }, 296);
          fitT(g, 34, 440, `②：${fr(Y)} = ${subst(P.k2, P.b2, X)} ✓`, { size: 20, fill: "alt", halo: false, opacity: sub(a5, 0.45, 0.75) }, 296);
          fitT(g, 34, 480, "两个方程都成立，解正确", { size: 20, fill: "ok", weight: 600, halo: false, opacity: sub(a5, 0.7, 1) }, 296);
        }
      }
    }
  };
})());
