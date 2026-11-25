/* 三角形的高、中线与角平分线：三条依次画出，交于一点（垂心 / 重心 / 内心） */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, poly, dot, circle, angleMark, rightAngle, tick, pulse, fitPoints } = JY;
  const TYPES = ["altitude", "median", "bisector"];
  const NAME = { altitude: "高", median: "中线", bisector: "角平分线" };
  const CENTER = { altitude: "垂心", median: "重心", bisector: "内心" };
  const XL = { altitude: "H", median: "G", bisector: "I" };

  /* —— 标注自动摆放：在点周围找一个不压别的字、不压点、尽量不压线的位置 —— */
  function segHitsBox(a, b, x0, y0, x1, y1){
    let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
    const clip = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const r = q / p; if (p < 0){ if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } return true; };
    return clip(-dx, a[0] - x0) && clip(dx, x1 - a[0]) && clip(-dy, a[1] - y0) && clip(dy, y1 - a[1]);
  }
  function placeLabels(items, segs, dots){
    const boxes = [], out = [];
    for (const it of items){
      if (it.skip){ out.push(null); continue; }
      const size = it.size || 20, w = it.w || size * 0.7, h = size * 0.8, base = Math.atan2(it.dir[1], it.dir[0]);
      let best = null;
      for (const d of [17, 23, 30, 38]) for (const da of [0, 25, -25, 50, -50, 75, -75, 100, -100, 130, -130, 160, -160, 180]){
        const an = base + da * Math.PI / 180, ux = Math.cos(an), uy = Math.sin(an);
        const dd = d + Math.abs(ux) * (w / 2 - 6) + Math.abs(uy) * (h / 2 - 6);
        const c = [it.p[0] + ux * dd, it.p[1] + uy * dd], x0 = c[0] - w / 2, x1 = c[0] + w / 2, y0 = c[1] - h / 2, y1 = c[1] + h / 2;
        let sc = Math.abs(da) * 0.25 + (d - 17) * 0.8;
        if (x0 < 24 || x1 > 936 || y0 < 60 || y1 > 520) sc += 5000;
        for (const b of boxes) if (x0 < b[2] + 4 && x1 > b[0] - 4 && y0 < b[3] + 3 && y1 > b[1] - 3) sc += 2000;
        for (const p of dots) if (p[0] > x0 - 6 && p[0] < x1 + 6 && p[1] > y0 - 6 && p[1] < y1 + 6) sc += 600;
        for (const s of segs) if (segHitsBox(s[0], s[1], x0 - 4, y0 - 3, x1 + 4, y1 + 3)) sc += 150;
        if (!best || sc < best.sc) best = { sc, c, box: [x0, y0, x1, y1] };
      }
      boxes.push(best.box); out.push(best.c);
    }
    return out;
  }

  function build(P){
    const r = geo.rad, angA = 180 - P.angB - P.angC, type = P.type;
    const c = Math.sin(r(P.angC)) / Math.sin(r(angA));
    const mA = [c * Math.cos(r(P.angB)), c * Math.sin(r(P.angB))], mB = [0, 0], mC = [1, 0];
    let mD, mE, mF, mX;
    if (type === "altitude"){ mD = geo.foot(mA, mB, mC); mE = geo.foot(mB, mC, mA); mF = geo.foot(mC, mA, mB); mX = geo.orthocenter(mA, mB, mC); }
    else if (type === "median"){ mD = geo.mid(mB, mC); mE = geo.mid(mC, mA); mF = geo.mid(mA, mB); mX = geo.centroid([mA, mB, mC]); }
    else { mX = geo.incenter(mA, mB, mC); mD = geo.inter(mA, mX, mB, mC); mE = geo.inter(mB, mX, mC, mA); mF = geo.inter(mC, mX, mA, mB); }
    const f = fitPoints([mA, mB, mC, mD, mE, mF, mX], [150, 104, 810, 458], { maxU: 560 });
    const [A, B, C, D, E, F, X] = [mA, mB, mC, mD, mE, mF, mX].map(f.P);
    const G = geo.centroid([A, B, C]);
    // 三条线：顶点、垂足/中点/交点、对边两端
    const cev = [{ V: A, Q: D, s1: B, s2: C, n: "A", q: "D", side: "BC" }, { V: B, Q: E, s1: C, s2: A, n: "B", q: "E", side: "CA" }, { V: C, Q: F, s1: A, s2: B, n: "C", q: "F", side: "AB" }];
    cev.forEach(o => {
      const L = geo.dist(o.s1, o.s2), t = geo.dot(geo.sub(o.Q, o.s1), geo.sub(o.s2, o.s1)) / (L * L);
      o.atVertex = geo.dist(o.Q, o.s1) < 0.5 ? o.s1 : geo.dist(o.Q, o.s2) < 0.5 ? o.s2 : null;  // 垂足就是顶点（直角）
      o.outside = !o.atVertex && (t < 0 || t > 1);                                                 // 垂足在对边的延长线上
      o.near = t < 0.5 ? o.s1 : o.s2; o.far = t < 0.5 ? o.s2 : o.s1;
      o.ext = o.outside ? [o.near, geo.add(o.Q, geo.mul(geo.unit(geo.sub(o.Q, o.near)), 18))] : null;
      // 高所在直线延长到垂心
      if (type === "altitude"){
        const tv = geo.dot(geo.sub(X, o.V), geo.sub(o.Q, o.V)) / (geo.dist(o.V, o.Q) ** 2 || 1);
        o.toX = tv < -0.002 ? [o.V, X] : tv > 1.002 ? [o.Q, X] : null;
        if (o.toX) o.toX = [o.toX[0], geo.add(X, geo.mul(geo.unit(geo.sub(X, o.toX[0])), 16))];
      }
    });
    const big = Math.max(angA, P.angB, P.angC), kind = big > 90.001 ? "obtuse" : big > 89.999 ? "right" : "acute";
    const rightV = kind === "right" ? (angA >= 89.999 ? "A" : P.angB >= 89.999 ? "B" : "C") : null;
    const obtV = kind === "obtuse" ? (angA > 90 ? "A" : P.angB > 90 ? "B" : "C") : null;
    // 内心到三边的垂足
    const inFeet = type === "bisector" ? [geo.foot(X, B, C), geo.foot(X, C, A), geo.foot(X, A, B)] : null;
    const rIn = inFeet ? geo.dist(X, inFeet[0]) : 0;

    // 标注位置（按最终画面一次算好，各步共用）
    const segs = [[A, B], [B, C], [C, A]];
    cev.forEach(o => { segs.push([o.V, o.Q]); if (o.ext) segs.push(o.ext); if (o.toX) segs.push(o.toX); });
    if (inFeet) inFeet.forEach(p => segs.push([X, p]));
    const dots = [A, B, C, X, ...cev.filter(o => !o.atVertex).map(o => o.Q)];
    const items = [
      { p: A, dir: geo.sub(A, G) }, { p: B, dir: geo.sub(B, G) }, { p: C, dir: geo.sub(C, G) },
      ...cev.map(o => ({ p: o.Q, dir: geo.sub(o.Q, o.V), skip: !!o.atVertex })),
      { p: X, dir: type === "altitude" && kind !== "acute" ? geo.sub(X, G) : [0.9, 0.45] } ];
    const L = placeLabels(items, segs, dots);
    return { angA, type, A, B, C, D, E, F, X, G, cev, kind, rightV, obtV, inFeet, rIn, lab: { A: L[0], B: L[1], C: L[2], D: L[3], E: L[4], F: L[5], X: L[6] } };
  }

  const iH = s => s.replace(/`([^`]*)`/g, "<i>$1</i>");
  return {
    id: "math-tri-cevians", subject: "数学", module: "三角形", title: "三角形的高、中线与角平分线",
    desc: "给出三角形的两个内角和线的种类（高 / 中线 / 角平分线），依次画出三条线并找出交点（垂心 / 重心 / 内心）。钝角三角形的高画在外部、重心分中线 2 : 1、内心到三边距离相等都会演示。",
    kps: ["三角形的高、中线、角平分线", "钝角三角形的高（延长对边作垂线）", "三角形的重心，重心分中线为 2 : 1", "三角形的三条角平分线交于一点（内心）"],
    params: [
      { key: "angB", label: "∠B", min: 20, max: 130, step: 5, unit: "°" },
      { key: "angC", label: "∠C", min: 20, max: 130, step: 5, unit: "°" },
      { key: "type", label: "画哪种线", values: TYPES, names: ["高", "中线", "角平分线"] } ],
    presets: [
      { name: "锐角三角形的三条高", p: { angB: 65, angC: 55, type: "altitude" } },
      { name: "钝角三角形的高（在外部）", p: { angB: 115, angC: 30, type: "altitude" } },
      { name: "直角三角形的高", p: { angB: 90, angC: 35, type: "altitude" } },
      { name: "三条中线与重心", p: { angB: 60, angC: 45, type: "median" } },
      { name: "三条角平分线与内心", p: { angB: 70, angC: 40, type: "bisector" } },
      { name: "填错的例子（两角之和太大）", p: { angB: 120, angC: 50, type: "median" }, bad: true } ],
    validate(P){
      const s = P.angB + P.angC;
      return s > 155 ? `∠B + ∠C = ${num(s)}°，剩给 ∠A 的只有 ${num(Math.max(0, 180 - s))}°，三角形太扁${s >= 180 ? "（其实根本围不成）" : ""}。请让 ∠B + ∠C 不超过 155°。` : null;
    },
    stepNames: ["画三角形", "第一条", "第二条", "第三条", "交于一点", "特别说明"],
    caption(P, s){
      const R = build(P), t = P.type, nm = NAME[t], X = XL[t], angs = { A: R.angA, B: P.angB, C: P.angC };
      if (s === 0) return `画 △<i>ABC</i>，∠<i>A</i> = ${num(R.angA)}°，∠<i>B</i> = ${num(P.angB)}°，∠<i>C</i> = ${num(P.angC)}°。下面依次画出它的三条${nm}。`;
      if (s <= 3){
        const o = R.cev[s - 1], V = o.n, Q = o.q, sd = iH("`" + o.side + "`"), vq = `<i>${V}${Q}</i>`;
        if (t === "altitude"){
          if (o.atVertex){ const w = o.atVertex === o.s1 ? o.side[0] : o.side[1];
            return `∠<i>${w}</i> = 90°，从 <i>${V}</i> 向 ${sd} 作垂线，垂足就是 <i>${w}</i>，所以<b>直角边 <i>${V}${w}</i> 就是 ${sd} 边上的高</b>。`; }
          if (o.outside){ const nn = o.near === o.s1 ? o.side[0] : o.side[1], ff = nn === o.side[0] ? o.side[1] : o.side[0];
            return `∠<i>${nn}</i> 是钝角，垂足落在外面：先<b>延长 <i>${ff}${nn}</i></b>，再从 <i>${V}</i> 作垂线，垂足为 <i>${Q}</i>，${vq} 是 ${sd} 边上的高。`; }
          return `从顶点 <i>${V}</i> 向对边 ${sd} 作垂线，垂足为 <i>${Q}</i>，线段 <b>${vq} 是 ${sd} 边上的高</b>。`;
        }
        if (t === "median") return `连接顶点 <i>${V}</i> 和对边 ${sd} 的中点 <i>${Q}</i>，线段 <b>${vq} 是 ${sd} 边上的中线</b>，${iH("`" + o.side[0] + Q + "` = `" + Q + o.side[1] + "`")}。`;
        return `作 ∠<i>${V}</i> 的平分线交 ${sd} 于 <i>${Q}</i>，两个小角都是 ${num(angs[V] / 2, 1)}°，线段 <b>${vq} 是 △<i>ABC</i> 的角平分线</b>。`;
      }
      if (s === 4){
        if (t === "altitude") return R.kind === "obtuse" ? `三条高本身不相交，把它们<b>延长</b>，所在直线交于一点 <i>H</i>，叫三角形的<b>垂心</b>。`
          : R.kind === "right" ? `三条高交于直角顶点 <i>${R.rightV}</i>，这一点就是<b>垂心 <i>H</i></b>。` : `三条高交于一点 <i>H</i>，叫三角形的<b>垂心</b>。`;
        return t === "median" ? `三条中线交于一点 <i>G</i>，叫三角形的<b>重心</b>，它总在三角形内部。` : `三条角平分线交于一点 <i>I</i>，叫三角形的<b>内心</b>，它总在三角形内部。`;
      }
      if (t === "altitude") return R.kind === "acute" ? `锐角三角形的三条高都在三角形<b>内部</b>，垂心 <i>H</i> 也在内部。`
        : R.kind === "right" ? `直角三角形有两条高就是直角边，第三条在内部，垂心是<b>直角顶点</b> <i>${R.rightV}</i>。`
        : `钝角三角形有<b>两条高在三角形外部</b>（画时要延长对边），垂心 <i>H</i> 也在外部。`;
      if (t === "median") return `重心把每条中线分成 2 : 1 两段：<b><i>AG</i> = 2<i>GD</i>，<i>BG</i> = 2<i>GE</i>，<i>CG</i> = 2<i>GF</i></b>。`;
      return `角平分线上的点到角两边距离相等，所以<b>内心 <i>I</i> 到三边的距离相等</b>，虚线圆与三边都相切。`;
    },
    draw(g, P, s, k){
      const R = build(P), { A, B, C, X, cev, lab, type } = R, xName = XL[type];
      T(g, 24, 38, "三角形的" + NAME[type], { size: 27, fill: "main", weight: 600, halo: false });
      T(g, 936, 38, `∠\`A\` = ${num(R.angA)}°，∠\`B\` = ${num(P.angB)}°，∠\`C\` = ${num(P.angC)}°`, { size: 18, anchor: "end", fill: "aux", halo: false, opacity: vis(s, k, 0) });

      const a0 = vis(s, k, 0), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      // 第 6 步（高，锐角）：三角形内部浅色
      if (type === "altitude" && R.kind === "acute" && a5 > 0) poly(g, [A, B, C], { stroke: "none", fill: "okS", opacity: 0.7 * sub(a5, 0, 0.6) });
      seg(g, B, C, { progress: ease(sub(a0, 0, 0.4)) });
      seg(g, C, A, { progress: ease(sub(a0, 0.3, 0.7)) });
      seg(g, A, B, { progress: ease(sub(a0, 0.6, 1)) });

      // 第 5 步：延长线交到垂心（钝角）
      if (type === "altitude" && a4 > 0) cev.forEach(o => { if (o.toX) seg(g, o.toX[0], o.toX[1], { color: "aux", width: 2.2, dash: true, progress: ease(sub(a4, 0, 0.6)) }); });

      // 第 2~4 步：三条线
      cev.forEach((o, i) => {
        const a = vis(s, k, i + 1); if (a <= 0) return;
        if (type === "altitude"){
          const hot = s === 5 && R.kind === "obtuse" && o.outside;
          if (o.ext) seg(g, o.ext[0], o.ext[1], { color: hot ? "key" : "aux", width: hot ? 3 : 2.2, dash: true, progress: ease(sub(a, 0, 0.4)) });
          const t0 = o.ext ? 0.35 : 0;
          seg(g, o.V, o.Q, { color: s === 5 && R.kind === "right" && o.atVertex ? "key" : "main", width: 3.4, progress: ease(sub(a, t0, t0 + 0.5)) });
          const ra = sub(a, t0 + 0.5, t0 + 0.65);
          if (ra > 0) rightAngle(g, o.V, o.Q, o.far, { color: "main", opacity: ra });
        } else if (type === "median"){
          seg(g, o.V, o.Q, { color: "main", width: 3.4, progress: ease(sub(a, 0, 0.6)) });
          const tk = sub(a, 0.6, 0.9);
          if (tk > 0){ tick(g, o.s1, o.Q, i + 1, { color: "key", opacity: tk }); tick(g, o.Q, o.s2, i + 1, { color: "key", opacity: tk }); }
        } else {
          seg(g, o.V, o.Q, { color: "main", width: 3.4, progress: ease(sub(a, 0, 0.6)) });
          const am = sub(a, 0.55, 1), col = ["key", "ok", "alt"][i], half = [R.angA, P.angB, P.angC][i] / 2, rr = half < 14 ? 50 : half < 22 ? 42 : 34;
          if (am > 0) [o.s1, o.s2].forEach(e => {
            angleMark(g, e, o.V, o.Q, { r: rr, color: col, progress: am, double: i >= 1 });
            if (i === 2) angleMark(g, e, o.V, o.Q, { r: rr + 10, color: col, progress: am });
          });
        }
        if (!o.atVertex){ const lp = lab[o.q]; T(g, lp[0], lp[1] + 7, "`" + o.q + "`", { size: 20, anchor: "middle", fill: "main", opacity: sub(a, 0.5, 0.9) }); }
      });

      // 第 6 步：中线 2 : 1 / 内心到三边距离相等
      if (a5 > 0 && type === "median"){
        cev.forEach(o => { seg(g, o.V, X, { color: "key", width: 4.6, progress: ease(sub(a5, 0, 0.5)) }); seg(g, X, o.Q, { color: "ok", width: 4.6, progress: ease(sub(a5, 0.3, 0.7)) }); });
      }
      if (a5 > 0 && type === "bisector"){
        R.inFeet.forEach((p, i) => {
          seg(g, X, p, { color: "aux", width: 2.2, dash: "6 5", progress: ease(sub(a5, 0, 0.4)) });
          const o = cev[i], far = geo.dist(p, o.s1) > geo.dist(p, o.s2) ? o.s1 : o.s2;
          if (a5 > 0.4) rightAngle(g, X, p, far, { color: "aux", size: 10, opacity: sub(a5, 0.4, 0.6) });
          if (a5 > 0.4) tick(g, X, p, 1, { color: "ok", opacity: sub(a5, 0.4, 0.6) });
        });
        circle(g, X, R.rIn, { stroke: "ok", width: 2.2, dash: "8 6", progress: ease(sub(a5, 0.55, 1)) });
      }

      // 交点
      if (a4 > 0){
        if (s === 4) pulse(g, X, sub(a4, 0.5, 1), "key", 9);
        dot(g, X, { r: 6, color: "key", opacity: sub(a4, 0.5, 0.8) });
        T(g, lab.X[0], lab.X[1] + 7, "`" + xName + "`", { size: 21, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.6, 1) });
        const txt = type === "altitude" ? (R.kind === "obtuse" ? "三条高所在的直线交于一点 `H`（垂心）" : "三条高交于一点 `H`（垂心）")
          : type === "median" ? "三条中线交于一点 `G`（重心）" : "三条角平分线交于一点 `I`（内心）";
        T(g, 480, 556, txt, { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.6, 1) * (1 - sub(a5, 0, 0.4)) });
      }
      if (a5 > 0){
        const txt = type === "altitude" ? (R.kind === "acute" ? "锐角三角形：三条高都在内部，垂心在内部"
            : R.kind === "right" ? `直角三角形：直角边就是高，垂心是直角顶点 \`${R.rightV}\`` : "钝角三角形：两条高在外部，垂心在外部")
          : type === "median" ? "`AG` = 2`GD`，`BG` = 2`GE`，`CG` = 2`GF`" : "内心 `I` 到三边的距离相等";
        T(g, 480, 556, txt, { size: 26, anchor: "middle", fill: type === "median" ? "key" : "ok", weight: 600, opacity: sub(a5, 0.4, 1) });
      }

      // 顶点与标注最后画
      [["A", A], ["B", B], ["C", C]].forEach(([n, p]) => { T(g, lab[n][0], lab[n][1] + 7, "`" + n + "`", { size: 21, anchor: "middle", opacity: sub(a0, 0.2, 0.7) }); dot(g, p, { r: 4, opacity: a0 }); });
      cev.forEach((o, i) => { if (!o.atVertex && vis(s, k, i + 1) > 0.5) dot(g, o.Q, { r: 4, color: "main" }); });
    }
  };
})());
