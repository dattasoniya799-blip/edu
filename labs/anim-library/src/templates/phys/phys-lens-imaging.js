/* 凸透镜成像规律：按 1/u + 1/v = 1/f 算像距和像的大小，用两条特殊光线找像 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, lerp, geo, seg, dot, pulse, num } = JY;
  const AX = 232, RAIL = 392, X0 = 40, X1 = 920, EPS = 1e-9;
  function derive(P){
    const { f, u } = P;
    const kind = Math.abs(u - f) < EPS ? "none" : u < f ? "virtual" : Math.abs(u - 2 * f) < EPS ? "equal" : u > 2 * f ? "small" : "large";
    const v = kind === "none" ? Infinity : u * f / (u - f), m = kind === "none" ? Infinity : Math.abs(v) / u;
    return { kind, v, m, real: kind === "small" || kind === "equal" || kind === "large" };
  }
  /* 画面：横向按厘米等比缩放；纵向另取比例（只改高度不影响光线交点） */
  function layout(P){
    const d = derive(P), { f, u } = P;
    const Lc = Math.max(u, d.kind === "virtual" ? Math.abs(d.v) : 0, 2 * f), Rc = Math.max(d.real ? d.v : 0, 2 * f);
    const ML = d.kind === "virtual" ? 76 : 34, MR = 64, avail = X1 - X0 - ML - MR;
    const s = Math.min(30, avail / (Lc + Rc)), XL = X0 + ML + Lc * s + (avail - (Lc + Rc) * s) / 2;
    let Ho = 112; if (d.real) Ho = Math.min(Ho, 128 / d.m); if (d.kind === "virtual") Ho = Math.min(Ho, 160 / d.m); Ho = clamp(Ho, 40, 112);
    const xc = XL - u * s, LH = Math.max(Ho + 18, 64);
    const img = d.kind === "none" ? null : { x: XL + d.v * s, h: d.m * Ho, tip: [XL + d.v * s, AX + (d.real ? 1 : -1) * d.m * Ho] };
    const xs = d.real ? img.x : XL + 2 * f * s;
    return { ...d, s, XL, Ho, xc, LH, img, xs, Lc, Rc, tip: [xc, AX - Ho] };
  }
  /* 蜡烛：底在 (x, AX)，高 h（到火焰尖），dir=1 向上、-1 向下（倒立的像） */
  function candle(g, x, h, dir, o = {}){
    const w = clamp(16 * (o.scale || 1), o.minW || 5, 34), yb = AX, y1 = yb - dir * h * 0.74, yt = yb - dir * h, gg = S(g, "g", { opacity: o.opacity });
    const dash = o.dash ? "5 4" : null;
    S(gg, "rect", { x: x - w / 2, y: Math.min(yb, y1), width: w, height: Math.abs(yb - y1), fill: o.body || "obj", stroke: o.stroke || "ink", "stroke-width": 2, "stroke-dasharray": dash });
    const fw = w * 0.42, fy = y1 - dir * h * 0.04;
    S(gg, "path", { d: `M${x} ${yt} Q${x + fw * 1.5} ${lerp(fy, yt, 0.45)} ${x} ${fy} Q${x - fw * 1.5} ${lerp(fy, yt, 0.45)} ${x} ${yt} Z`, fill: o.flame || "key", stroke: o.stroke || "key", "stroke-width": 1.6, "stroke-dasharray": dash });
  }
  const clipRail = (a, b, xs) => { // 光线画到导轨上方、光屏为止
    const d = geo.sub(b, a); let t = 1;
    if (b[1] > RAIL - 6) t = Math.min(t, (RAIL - 6 - a[1]) / d[1]);
    if (b[0] > xs - 3) t = Math.min(t, (xs - 3 - a[0]) / d[0]);
    return geo.add(a, geo.mul(d, Math.max(0, t))); };
  function rayLine(g, a, b, col, t, op){ if (t <= 0) return; const e = geo.lerp(a, b, clamp(t, 0, 1));
    seg(g, a, e, { color: col, width: 2.8, opacity: op });
    if (t > 0.6 && geo.dist(a, b) > 50){ const m = geo.lerp(a, b, 0.5), u = geo.unit(geo.sub(b, a)), s = 8;
      S(g, "polygon", { points: `${m[0] + u[0] * s},${m[1] + u[1] * s} ${m[0] - u[0] * s - u[1] * s * 0.75},${m[1] - u[1] * s + u[0] * s * 0.75} ${m[0] - u[0] * s + u[1] * s * 0.75},${m[1] - u[1] * s - u[0] * s * 0.75}`, fill: col, opacity: op }); } }
  const PROP = { small: "倒立、缩小的实像", equal: "倒立、等大的实像", large: "倒立、放大的实像", none: "不成像", virtual: "正立、放大的虚像" };
  const COND = { small: "`u` > 2`f`", equal: "`u` = 2`f`", large: "`f` < `u` < 2`f`", none: "`u` = `f`", virtual: "`u` < `f`" };
  const CONDH = { small: "<i>u</i> &gt; 2<i>f</i>", equal: "<i>u</i> = 2<i>f</i>", large: "<i>f</i> &lt; <i>u</i> &lt; 2<i>f</i>", none: "<i>u</i> = <i>f</i>", virtual: "<i>u</i> &lt; <i>f</i>" };
  const APP = { small: "应用：照相机", equal: "应用：测凸透镜的焦距（`u` = `v` = 2`f`）", large: "应用：投影仪", none: "应用：光源放在焦点上，得到平行光", virtual: "应用：放大镜" };

  return {
    id: "phys-lens-imaging", subject: "物理", module: "透镜", title: "凸透镜成像规律",
    desc: "给出凸透镜焦距 f 和物距 u（cm），在光具座上用两条特殊光线作图找像，按成像公式算出像距和像的大小，说明像的性质和应用（照相机、投影仪、放大镜）。",
    kps: ["凸透镜成像规律", "凸透镜成像作图", "照相机、投影仪、放大镜的原理", "物距、像距与像的大小的关系"],
    params: [
      { key: "f", label: "焦距 f", min: 5, max: 15, step: 1, unit: "cm" },
      { key: "u", label: "物距 u", min: 2, max: 40, step: 1, unit: "cm" } ],
    presets: [
      { name: "u > 2f（照相机）", p: { f: 10, u: 30 } },
      { name: "f < u < 2f（投影仪）", p: { f: 10, u: 15 } },
      { name: "u = 2f（等大）", p: { f: 10, u: 20 } },
      { name: "u < f（放大镜）", p: { f: 10, u: 6 } },
      { name: "u = f（不成像）", p: { f: 10, u: 10 } },
      { name: "填错的例子（u 太接近 f）", p: { f: 10, u: 11 }, bad: true } ],
    validate(P){
      const { f, u } = P;
      if (u > f + EPS && u < 4 * f / 3 - EPS) return `物距 u = ${num(u)} cm 太接近焦距 f = ${num(f)} cm：像距 v = ${num(u * f / (u - f), 1)} cm，像放大 ${num(f / (u - f), 1)} 倍，画不下。请让 u ≥ ${num(4 * f / 3, 1)} cm（约 4f/3），或 u ≤ f。`;
      if (u < f - EPS && u > 2 * f / 3 + EPS) return `物距 u = ${num(u)} cm 只比焦距 f = ${num(f)} cm 小一点，虚像放大 ${num(f / (f - u), 1)} 倍，画不下。请让 u ≤ ${num(2 * f / 3, 1)} cm（约 2f/3），或 u ≥ f。`;
      return null;
    },
    stepNames: ["光具座", "两条特殊光线", "找到像", "像的性质", "应用", "规律小结"],
    caption(P, s){
      const d = derive(P), f = num(P.f), u = num(P.u), v = num(Math.abs(d.v), 1);
      switch (s){
        case 0: return `光具座上依次放蜡烛、凸透镜（焦距 <i>f</i> = ${f} cm）和光屏，物距 <i>u</i> = ${u} cm。先标出 <i>F</i> 和 2<i>F</i> 的位置。`;
        case 1: return `从烛焰顶端画两条特殊光线：平行于主光轴的光线折射后过焦点，过光心的光线方向不变。`;
        case 2: return d.real ? `两条折射光线的交点就是烛焰顶端的像。光屏放在这里（像距 <i>v</i> = ${v} cm），能接到清晰的像。`
          : d.kind === "none" ? `两条折射光线互相<b>平行</b>，不会相交：<i>u</i> = <i>f</i> 时<b>不成像</b>。`
          : `两条折射光线是发散的，不会相交；它们的<b>反向延长线</b>交于一点，这里就是虚像的顶端。`;
        case 3: return d.kind === "small" ? `${CONDH.small}：成<b>倒立、缩小的实像</b>，像距在 <i>f</i> 和 2<i>f</i> 之间。`
          : d.kind === "equal" ? `${CONDH.equal}：成<b>倒立、等大的实像</b>，像距也等于 2<i>f</i>。`
          : d.kind === "large" ? `${CONDH.large}：成<b>倒立、放大的实像</b>，像距大于 2<i>f</i>。`
          : d.kind === "none" ? `${CONDH.none}：折射光是平行光，<b>不成像</b>，光屏上只有一个光斑。`
          : `${CONDH.virtual}：成<b>正立、放大的虚像</b>，像与物在透镜同侧，光屏接不到，要透过透镜观察。`;
        case 4: return { small: "照相机就是这样：景物离镜头远（在 2<i>f</i> 以外），底片上得到倒立、缩小的实像。",
          equal: "这时 <i>u</i> = <i>v</i> = 2<i>f</i>，量出物距或像距就能求出焦距。",
          large: "投影仪就是这样：投影片在 <i>f</i> 和 2<i>f</i> 之间，屏幕上得到倒立、放大的实像。",
          none: "反过来，把小灯泡放在凸透镜的焦点上，射出的就是平行光。",
          virtual: "放大镜就是这样：物体放在焦点以内，透过透镜看到正立、放大的虚像。" }[d.kind];
        default: return `一倍焦距分虚实，二倍焦距分大小。成实像时，物距越小，像距越大，像越大（物近像远像变大）。`;
      }
    },
    draw(g, P, s, k){
      const L = layout(P), { XL, Ho, xc, LH, img, xs, tip, kind, real } = L, f = P.f, sc = L.s;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "凸透镜成像规律", { size: 27, fill: "main", weight: 600, halo: false });
      // 光具座导轨与刻度
      S(g, "rect", { x: X0, y: RAIL - 5, width: X1 - X0, height: 10, rx: 3, fill: "soft", stroke: "ink", "stroke-width": 2, opacity: a0 });
      if (a5 > 0){ // 小结：物距、像距所在区间
        const zx = c => XL + c * sc, zone = (c0, c1, col) => { let x0 = zx(c0), x1 = zx(c1); if (Math.abs(x1 - x0) < 8){ x0 -= 5; x1 += 5; }
          S(g, "rect", { x: Math.min(x0, x1), y: RAIL - 7, width: Math.abs(x1 - x0), height: 14, rx: 3, fill: col + "S", stroke: col, "stroke-width": 2, opacity: a5 }); };
        const left = -(L.Lc + 1);
        if (kind === "small"){ zone(left, -2 * f, "key"); zone(f, 2 * f, "ok"); }
        else if (kind === "equal"){ zone(-2 * f, -2 * f, "key"); zone(2 * f, 2 * f, "ok"); }
        else if (kind === "large"){ zone(-2 * f, -f, "key"); zone(2 * f, L.Rc + 1.5, "ok"); }
        else if (kind === "none") zone(-f, -f, "key");
        else zone(-f, 0, "key");
      }
      const ticks = [[-2 * f, "2`F`"], [-f, "`F`"], [0, "`O`"], [f, "`F`"], [2 * f, "2`F`"]];
      ticks.forEach(([c, t]) => { const x = XL + c * sc; seg(g, [x, RAIL + 5], [x, RAIL + 12], { color: "ink", width: 1.8, opacity: a0 });
        T(g, x, RAIL + 31, t, { size: 18, anchor: "middle", fill: c === 0 ? "ink" : "key", opacity: a0 }); });
      // 主光轴
      seg(g, [X0, AX], [X1, AX], { color: "aux", width: 1.6, dash: "10 5 2 5", opacity: a0 });
      [-2 * f, -f, f, 2 * f].forEach(c => dot(g, [XL + c * sc, AX], { r: 4, color: "key", opacity: a0 }));
      // 支架
      [xc, XL, xs].forEach((x, i) => seg(g, [x, i === 0 ? AX : i === 1 ? AX + LH : AX + Math.max(img && real ? img.h : 0, 60) + 20], [x, RAIL - 5], { color: "ink", width: 2.4, opacity: a0 }));
      // 透镜
      S(g, "path", { d: `M${XL} ${AX - LH} Q${XL + 30} ${AX} ${XL} ${AX + LH} Q${XL - 30} ${AX} ${XL} ${AX - LH} Z`, fill: "mainS", stroke: "ink", "stroke-width": 2.4, opacity: a0 });
      // 光屏
      const sTop = AX - 70, sBot = AX + Math.max(img && real ? img.h : 0, 60) + 20;
      S(g, "rect", { x: xs - 3, y: sTop, width: 6, height: sBot - sTop, fill: "bg", stroke: "ink", "stroke-width": 2.2, opacity: a0 });
      // 蜡烛
      candle(g, xc, Ho, 1, { opacity: a0 });
      // 器材名称（只在第 1 步）
      const nameOp = a0 * (1 - a1);
      if (nameOp > 0){
        const near = Math.abs(XL - xc) < 76;
        T(g, near ? xc - 16 : xc, near ? AX - Ho * 0.4 : AX - Ho - 16, "蜡烛", { size: 19, anchor: near ? "end" : "middle", opacity: nameOp });
        T(g, XL, AX - LH - 12, "凸透镜", { size: 19, anchor: "middle", opacity: nameOp });
        T(g, xs, sTop - 12, "光屏", { size: 19, anchor: "middle", opacity: nameOp });
      }
      // 物距、像距
      const dimY = 438, dim = (x0, x1, y, txt, col, op) => { if (op <= 0) return; const gg = S(g, "g", { opacity: op });
        seg(gg, [x0, y], [x1, y], { color: col, width: 1.8 }); [x0, x1].forEach(x => seg(gg, [x, y - 6], [x, y + 6], { color: col, width: 1.8 }));
        T(gg, (x0 + x1) / 2, y + 22, txt, { size: 18, anchor: "middle", fill: col }); };
      dim(xc, XL, dimY, "`u` = " + num(P.u) + " cm", "ink", a0);
      if (img) dim(XL, img.x, real ? dimY : dimY + 32, "`v` = " + num(Math.abs(L.v), 1) + " cm", "ok", sub(a2, 0.6, 1));
      // 两条特殊光线
      const F2 = [XL + f * sc, AX], A = [XL, AX - Ho], O = [XL, AX];
      let endA, endB;
      if (real){ endA = img.tip; endB = img.tip; }
      else { endA = clipRail(A, geo.add(A, geo.mul(geo.sub(F2, A), 20)), xs); endB = clipRail(O, geo.add(O, geo.mul(geo.sub(O, tip), 20)), xs); }
      if (a1 > 0){
        rayLine(g, tip, A, "main", ease(sub(a1, 0, 0.3)), 1); rayLine(g, A, endA, "main", ease(sub(a1, 0.25, 0.55)), 1);
        rayLine(g, tip, endB, "ok", ease(sub(a1, 0.5, 1)), 1);
      }
      // 像
      if (a2 > 0){
        if (kind === "virtual"){
          seg(g, A, img.tip, { color: "aux", width: 2, dash: "7 6", progress: ease(sub(a2, 0, 0.5)) });
          seg(g, tip, img.tip, { color: "aux", width: 2, dash: "7 6", progress: ease(sub(a2, 0, 0.5)) });
        }
        if (img){
          const t = easeOut(sub(a2, 0.4, 0.9));
          if (t > 0) candle(g, img.x, img.h * t, real ? -1 : 1, { scale: L.m, minW: 12, body: real ? "keyS" : "none", flame: real ? "key" : "none", stroke: "key", dash: !real, opacity: Math.min(1, t * 2) });
          if (s === 2) pulse(g, img.tip, sub(a2, 0.6, 1), "key", 8);
          const op = sub(a2, 0.7, 1), yl = real ? AX + img.h / 2 + 7 : AX - img.h / 2 + 7, wd = clamp(16 * L.m, 12, 34) / 2;
          if (real){ const right = img.x + wd + 64 < X1 + 20; T(g, right ? img.x + wd + 14 : img.x - wd - 14, yl, "实像", { size: 19, fill: "key", weight: 600, anchor: right ? "start" : "end", opacity: op }); }
          else T(g, img.x - wd - 12, yl, "虚像", { size: 19, fill: "key", weight: 600, anchor: "end", opacity: op });
        } else {
          const op = sub(a2, 0.3, 1);
          T(g, xs + 14, AX - 40, "光屏上", { size: 18, fill: "key", weight: 600, opacity: op, anchor: xs + 80 < X1 + 20 ? "start" : "end" });
          T(g, xs + 14, AX - 16, "没有像", { size: 18, fill: "key", weight: 600, opacity: op, anchor: xs + 80 < X1 + 20 ? "start" : "end" });
        }
      }
      // 像的性质、应用
      if (a3 > 0) T(g, 480, 530, COND[kind] + "：" + PROP[kind], { size: 25, anchor: "middle", fill: "key", weight: 600, opacity: a3 });
      if (a4 > 0) T(g, 480, 566, APP[kind], { size: 22, anchor: "middle", fill: "ok", weight: 600, opacity: a4 });
      if (a5 > 0) T(g, 936, 38, "一倍焦距分虚实，二倍焦距分大小", { size: 22, anchor: "end", fill: "main", weight: 600, opacity: a5 });
      dot(g, tip, { r: 3.5, color: "key", opacity: a1 });
    }
  };
})());
