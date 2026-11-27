/* 角的度量、角平分线、余角与补角 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, clamp, geo, seg, dot, arc, angleMark, rightAngle, labelPt, pulse } = JY;
  const O = [480, 372], R = 290, RE = 120, PR = 200;      // 顶点、射线长、反向延长线长、量角器半径
  const at = (deg, r) => [O[0] + r * Math.cos(geo.rad(deg)), O[1] - r * Math.sin(geo.rad(deg))];   // 数学角（逆时针为正）→ 屏幕点
  const labR = d => clamp(22 / Math.sin(geo.rad(d / 2)), 72, 150);   // 角越小，度数写得越远
  /* 度数写在两条射线（方向 t1、t2）正中间时，离顶点多远才不压线：按文字框（半宽 hw、半高 hh）到两条射线的距离算 */
  const fitR = (t1, t2, hw, hh) => { const half = geo.rad((t2 - t1) / 2);
    const need = Math.max(...[t1, t2].map(t => hw * Math.abs(Math.sin(geo.rad(t))) + hh * Math.abs(Math.cos(geo.rad(t))) + 4));
    return clamp(need / Math.sin(half), 72, 230); };

  function build(P){
    const a = P.alpha, hasC = a < 90;
    return { a, hasC, A: at(0, R), B: at(a, R), M: at(a / 2, R), C: at(90, R), D: at(180, R), E: at(180 + a, RE) };
  }
  /* 射线端点的字母：都在半径 R+20 的圆上，按角度排开，挨得太近就往两边推 */
  function rayLabels(list){
    const L = list.map(x => ({ ...x, d: x.deg })).sort((p, q) => p.deg - q.deg), gap = 6.5;
    for (let it = 0; it < 30; it++){
      for (let i = 1; i < L.length; i++){ const p = L[i - 1], q = L[i], need = gap - (q.d - p.d);
        if (need > 0){ if (p.fixed){ q.d += need; } else if (q.fixed){ p.d -= need; } else { p.d -= need / 2; q.d += need / 2; } } }
    }
    return L;
  }

  return {
    id: "math-geo-angle", subject: "数学", module: "图形初步", title: "角平分线、余角与补角",
    desc: "给出 ∠AOB 的度数 α，用量角器读数，作角平分线，再作出它的余角（α < 90° 时）和补角，最后说明同角的补角相等。角的度量、角平分线、余角补角计算题用它。",
    kps: ["角的度量（量角器）", "角的平分线", "余角和补角", "同角（等角）的补角相等"],
    params: [ { key: "alpha", label: "∠AOB 的度数 α", min: 10, max: 170, step: 1, unit: "°" } ],
    presets: [
      { name: "锐角 50°", p: { alpha: 50 } },
      { name: "锐角 30°", p: { alpha: 30 } },
      { name: "直角（没有余角）", p: { alpha: 90 } },
      { name: "钝角 120°（没有余角）", p: { alpha: 120 } },
      { name: "接近 90° 的锐角", p: { alpha: 84 } },
      { name: "很小的角 15°", p: { alpha: 15 } } ],
    stepNames: ["画角", "量角器读数", "角平分线", "余角", "补角", "同角的补角"],
    caption(P, s){
      const a = P.alpha, h = num(a / 2), A = "∠<i>AOB</i>";
      switch (s){
        case 0: return `以 <i>O</i> 为顶点，画两条射线 <i>OA</i>、<i>OB</i>，组成 ${A}。`;
        case 1: return `量角器的中心对准顶点 <i>O</i>，0 刻度线对准 <i>OA</i>，<i>OB</i> 所对的刻度就是度数：${A} = ${num(a)}°。`;
        case 2: return `射线 <i>OM</i> 把 ${A} 分成两个相等的角，<i>OM</i> 叫<b>角平分线</b>：∠<i>AOM</i> = ∠<i>MOB</i> = ${h}°。`;
        case 3: return a < 90 ? `作 <i>OC</i> ⊥ <i>OA</i>。∠<i>BOC</i> + ${A} = 90°，两角<b>互为余角</b>，∠<i>BOC</i> = 90° − ${num(a)}° = ${num(90 - a)}°。`
          : `两个角的和是 90° 才互为余角。${A} = ${num(a)}°，已经${a === 90 ? "等于" : "大于"} 90°，所以<b>它没有余角</b>。`;
        case 4: return `反向延长 <i>AO</i> 得射线 <i>OD</i>。∠<i>BOD</i> + ${A} = 180°，两角<b>互为补角</b>，∠<i>BOD</i> = ${num(180 - a)}°。`;
        default: return `反向延长 <i>BO</i> 得 <i>OE</i>，∠<i>AOE</i> 也是 ${A} 的补角，所以 <b>∠<i>AOE</i> = ∠<i>BOD</i></b>：同角的补角相等。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), a = b.a;
      T(g, 24, 38, "角平分线、余角与补角", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);

      // 第 2 步：量角器（下一步淡出）
      const pa = a1 * (1 - a2);
      if (pa > 0){
        const pg = S(g, "g", { opacity: pa });
        S(pg, "path", { d: `M${O[0] - PR - 10} ${O[1]}A${PR + 10} ${PR + 10} 0 0 1 ${O[0] + PR + 10} ${O[1]}Z`, fill: "soft", stroke: "aux", "stroke-width": 1.6 });
        for (let d = 0; d <= 180; d++){ const len = d % 10 === 0 ? 15 : d % 5 === 0 ? 10 : 5, p1 = at(d, PR + 10), p2 = at(d, PR + 10 - len);
          S(pg, "line", { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: "aux", "stroke-width": d % 10 === 0 ? 1.4 : 0.9 }); }
        for (let d = 0; d <= 180; d += 10){ const p = at(d, PR - 20); T(pg, p[0], p[1] + (d % 180 === 0 ? -4 : 5), String(d), { size: 15, anchor: "middle", fill: "aux", halo: false }); }
        S(pg, "line", { x1: O[0] - 8, y1: O[1], x2: O[0] + 8, y2: O[1], stroke: "key", "stroke-width": 2 });
        S(pg, "line", { x1: O[0], y1: O[1] - 8, x2: O[0], y2: O[1], stroke: "key", "stroke-width": 2 });
        // 读数：从 0 刻度扫到 OB
        const sw = ease(sub(a1, 0.3, 0.8));
        if (sw > 0){ arc(pg, O, PR + 4, 0, -a * sw, { color: "key", width: 3.4 });
          const q1 = at(a * sw, PR + 10), q2 = at(a * sw, PR - 6); S(pg, "line", { x1: q1[0], y1: q1[1], x2: q2[0], y2: q2[1], stroke: "key", "stroke-width": 3 }); }
      }

      // 第 5、6 步的延长线（先画，压在下面）
      if (a4 > 0) seg(g, O, b.D, { progress: ease(sub(a4, 0, 0.5)) });
      if (a5 > 0) seg(g, O, b.E, { progress: ease(sub(a5, 0, 0.5)) });
      // 第 4 步：OC（α ≥ 90° 时只画一条灰色虚线作对照）
      if (a3 > 0){
        if (b.hasC) seg(g, O, b.C, { progress: ease(sub(a3, 0, 0.45)) });
        else if (a !== 90) seg(g, O, b.C, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a3, 0, 0.45)), opacity: 1 - sub(a4, 0, 0.5) });   // 对照线，下一步淡出
        rightAngle(g, b.A, O, a === 90 ? b.B : b.C, { size: 14, opacity: sub(a3, 0.4, 0.6) * (b.hasC || a === 90 ? 1 : 1 - sub(a4, 0, 0.5)), color: b.hasC ? "ink" : "aux" });
      }
      // 第 3 步：角平分线
      if (a2 > 0) seg(g, O, b.M, { color: "key", width: 2.8, progress: ease(sub(a2, 0, 0.5)) });
      // 第 1 步：两条射线
      seg(g, O, b.A, { progress: ease(sub(a0, 0, 0.45)) });
      seg(g, O, b.B, { progress: ease(sub(a0, 0.3, 0.75)) });

      // 角的标记（度数自己写：角太小就写在角外侧，免得压线）
      const lab = (t1, t2, text, color, op, rArc, side, dirOverride) => { if (op <= 0) return;
        const d = t2 - t1; let dir, r;
        if (d >= 20){ dir = dirOverride == null ? (t1 + t2) / 2 : dirOverride; r = labR(d); } else { dir = side > 0 ? t2 + 16 : t1 - 16; r = rArc + 22; }
        const c = at(dir, r); T(g, c[0], c[1] + 6, text, { size: 18, anchor: "middle", fill: color, opacity: op }); };
      angleMark(g, b.A, O, b.B, { r: 40, color: "main", fill: "mainS", progress: sub(a0, 0.6, 1) });
      if (a1 > 0){ // ∠AOB 的度数：有了平分线后换成两半各自的度数（角太小就一直写在 OA 下方）
        const c = a < 20 ? at(-16, 62) : at(a / 2, labR(a)), op = sub(a1, 0.5, 1) * (a < 20 ? 1 : 1 - sub(a2, 0.3, 0.6));
        if (op > 0) T(g, c[0], c[1] + 6, num(a) + "°", { size: 18, anchor: "middle", fill: "main", opacity: op });
        if (a >= 20 && a2 > 0) [[0, a / 2], [a / 2, a]].forEach(([t1, t2]) => { const q = at((t1 + t2) / 2, fitR(t1, t2, 17, 8));
          T(g, q[0], q[1] + 6, num(a / 2) + "°", { size: 18, anchor: "middle", fill: "key", opacity: sub(a2, 0.7, 1) }); }); }
      if (a2 > 0){
        const t = sub(a2, 0.5, 0.9);
        [[b.A, b.M, a / 4], [b.M, b.B, a * 3 / 4]].forEach(([p, q, mid]) => { angleMark(g, p, O, q, { r: 27, color: "key", progress: t });
          if (t >= 1){ const u = at(mid, 22), v = at(mid, 32); S(g, "line", { x1: u[0], y1: u[1], x2: v[0], y2: v[1], stroke: "key", "stroke-width": 2 }); } });
      }
      if (a3 > 0 && b.hasC){ angleMark(g, b.B, O, b.C, { r: 56, color: "ok", width: 2.6, progress: sub(a3, 0.45, 1) });
        lab(a, 90, num(90 - a) + "°", "ok", sub(a3, 0.7, 1), 56, 1); }
      if (a3 > 0 && a === 90) rightAngle(g, b.A, O, b.B, { size: 17, color: "key", width: 2.2, opacity: sub(a3, 0.4, 0.7) });
      if (a4 > 0){ angleMark(g, b.B, O, b.D, { r: 40, color: "alt", width: 2.6, progress: sub(a4, 0.45, 1) });
        lab(a, 180, num(180 - a) + "°", "alt", sub(a4, 0.7, 1), 40, 1, b.hasC ? (90 - a < 20 ? 140 : Math.max((a + 180) / 2, 112)) : null); }
      if (a5 > 0){ angleMark(g, b.A, O, b.E, { r: 40, color: "alt", width: 2.6, progress: sub(a5, 0.45, 1) });
        lab(a - 180, 0, num(180 - a) + "°", "alt", sub(a5, 0.7, 1), 40, -1); }

      // 射线端点的字母
      const items = [{ n: "A", deg: 0, op: sub(a0, 0.2, 0.5), fixed: true }, { n: "B", deg: a, op: sub(a0, 0.6, 0.9) }];
      if (a2 > 0) items.push({ n: "M", deg: a / 2, op: sub(a2, 0.3, 0.6), fill: "key" });
      if (a3 > 0 && b.hasC) items.push({ n: "C", deg: 90, op: sub(a3, 0.3, 0.6) });
      if (a4 > 0) items.push({ n: "D", deg: 180, op: sub(a4, 0.3, 0.6), fixed: true });
      rayLabels(items).forEach(x => { const p = at(x.d, R + 20); T(g, p[0], p[1] + 7, "`" + x.n + "`", { size: 20, anchor: "middle", fill: x.fill || "ink", opacity: x.op }); });
      if (a5 > 0){ // E 写在 OE 外侧（背离 ∠AOE 的那一边）
        const u = geo.unit(geo.sub(b.E, O)), n = [-u[1], u[0]], side = geo.dot(n, geo.sub(b.A, O)) > 0 ? -1 : 1;
        const p = geo.add(b.E, geo.add(geo.mul(u, 12), geo.mul(n, 14 * side)));
        T(g, p[0], p[1] + 7, "`E`", { size: 20, anchor: "middle", opacity: sub(a5, 0.3, 0.6) });
      }
      // 顶点 O
      const od = a >= 50 ? geo.sub(at(180 + a / 2, 1), O) : [0.25, 1];     // 放在 ∠DOE 里（那里一直空着）
      labelPt(g, O, "`O`", { dir: od, dist: 24, opacity: sub(a0, 0, 0.3) });
      dot(g, O, { r: 4, opacity: sub(a0, 0, 0.3) });
      if (s === 1) pulse(g, b.B, sub(a1, 0.7, 1), "key", 6);

      // 底部的式子：每步一句，后一句出现时前一句淡出
      const lines = [null, `∠\`AOB\` = ${num(a)}°`, `∠\`AOM\` = ∠\`MOB\` = ½∠\`AOB\` = ${num(a / 2)}°`,
        b.hasC ? `∠\`BOC\` = 90° − ${num(a)}° = ${num(90 - a)}°，∠\`BOC\` 是 ∠\`AOB\` 的余角` : (a === 90 ? `∠\`AOB\` = 90°，它没有余角` : `∠\`AOB\` = ${num(a)}° > 90°，它没有余角`),
        `∠\`BOD\` = 180° − ${num(a)}° = ${num(180 - a)}°，∠\`BOD\` 是 ∠\`AOB\` 的补角`,
        `∠\`AOE\` = ∠\`BOD\` = ${num(180 - a)}°（同角的补角相等）`];
      const cols = [null, "main", "key", b.hasC ? "ok" : "key", "alt", "alt"];
      for (let i = 1; i <= 5; i++){ const op = sub(vis(s, k, i), 0.5, 1) * (1 - sub(vis(s, k, i + 1), 0, 0.4));
        if (op > 0) T(g, 480, 552, lines[i], { size: 26, anchor: "middle", fill: cols[i], weight: 600, opacity: op }); }
    }
  };
})());
