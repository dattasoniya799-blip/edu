/* 平行线与三线八角：同位角、内错角、同旁内角 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, clamp, geo, seg, dot, poly, arc, parMark, pulse, card } = JY;
  const XL = 50, XR = 600, YA = 190, YB = 400, XM = 320, ARM = 110;   // 两条平行线的范围；截线经过 (XM, 两线中间)
  const dir = (deg) => [Math.cos(geo.rad(deg)), -Math.sin(geo.rad(deg))];       // 数学角 → 屏幕方向
  const at = (O, deg, r) => geo.add(O, geo.mul(dir(deg), r));
  /* 写在角 [t1,t2] 正中间的文字离顶点多远才不压线 */
  const fitR = (t1, t2, hw, hh) => { const half = geo.rad((t2 - t1) / 2);
    const need = Math.max(...[t1, t2].map(t => hw * Math.abs(Math.sin(geo.rad(t))) + hh * Math.abs(Math.cos(geo.rad(t))) + 4));
    return need / Math.sin(half); };

  function build(P, delta = 0){
    const f = P.phi, cot = 1 / Math.tan(geo.rad(f)), h = (YB - YA) / 2;
    const E = [XM + h * cot, YA], F = [XM - h * cot, YB];
    // 截线两端各伸出 110，但不伸到右侧板书区，也不贴左边
    const cs = Math.cos(geo.rad(f)), room = (x, dx) => dx > 0.01 ? Math.min(110, (585 - x) / dx) : dx < -0.01 ? Math.min(110, (x - 45) / -dx) : 110;
    const cTop = at(E, f, room(E[0], cs)), cBot = at(F, f + 180, room(F[0], -cs));
    // b 绕 F 转 delta 度（最后一步用）；不转时就是水平线
    const bL = at(F, 180 + delta, (F[0] - XL) / Math.cos(geo.rad(delta))), bR = at(F, delta, (XR - F[0]) / Math.cos(geo.rad(delta)));
    const secE = [[0, f], [f, 180], [180, 180 + f], [180 + f, 360]];
    const secF = [[delta, f], [f, 180 + delta], [180 + delta, 180 + f], [180 + f, 360 + delta]];
    return { f, E, F, cTop, cBot, bL, bR, secE, secF, delta };
  }
  const RD = (t1, t2) => clamp(fitR(t1, t2, 6, 8), 30, 120);
  /* 沿折线按进度画（字母形状用） */
  function path(g, pts, t, color){
    if (t <= 0) return; const L = []; let tot = 0; for (let i = 1; i < pts.length; i++){ L.push(geo.dist(pts[i - 1], pts[i])); tot += L[i - 1]; }
    let rem = tot * t; const out = [pts[0]];
    for (let i = 1; i < pts.length && rem > 0; i++){ const u = Math.min(1, rem / L[i - 1]); out.push(geo.lerp(pts[i - 1], pts[i], u)); rem -= L[i - 1]; }
    poly(g, out, { close: false, stroke: color, width: 9, opacity: 0.38 });
  }
  /* 强调一个角：扇形 + 弧 */
  function sector(g, O, t1, t2, color, t, r = 40){ if (t <= 0) return;
    arc(g, O, r, -t1, -(t1 + (t2 - t1) * t), { color, width: 2.6, fill: color + "S", sector: true, fillOpacity: 0.9 }); }

  return {
    id: "math-geo-parallel", subject: "数学", module: "图形初步", title: "平行线与三线八角",
    desc: "两条平行线被一条截线所截（参数是截线的倾斜角），给八个角编号，用 F、Z、U 形分别描出同位角、内错角、同旁内角，讲平行线的性质，最后说明反过来就是平行线的判定。",
    kps: ["同位角、内错角、同旁内角", "平行线的性质", "平行线的判定", "三线八角"],
    params: [ { key: "phi", label: "截线的倾斜角（∠1 的度数）", min: 30, max: 150, step: 1, unit: "°" } ],
    presets: [
      { name: "截线倾斜 60°", p: { phi: 60 } },
      { name: "截线倾斜 45°", p: { phi: 45 } },
      { name: "截线向左倾（120°）", p: { phi: 120 } },
      { name: "截线垂直于平行线", p: { phi: 90 } },
      { name: "截线很斜（30°）", p: { phi: 30 } } ],
    stepNames: ["两线一截", "八个角", "同位角", "内错角", "同旁内角", "反过来：判定"],
    caption(P, s){
      const a = num(P.phi), b = num(180 - P.phi);
      switch (s){
        case 0: return `直线 <i>a</i> ∥ <i>b</i>，直线 <i>c</i> 与它们都相交，<i>c</i> 叫做<b>截线</b>。`;
        case 1: return `截线与两条直线在两个交点处一共形成 8 个角，依次编号 ∠1 ~ ∠8。`;
        case 2: return `∠1 与 ∠5 在截线同侧、两直线同一方，像字母 F，是<b>同位角</b>。两直线平行，<b>同位角相等</b>：∠1 = ∠5 = ${a}°。`;
        case 3: return `∠3 与 ∠5 在截线两侧、两直线之间，像字母 Z，是<b>内错角</b>。两直线平行，<b>内错角相等</b>：∠3 = ∠5 = ${a}°。`;
        case 4: return `∠4 与 ∠5 在截线同侧、两直线之间，像字母 U，是<b>同旁内角</b>。两直线平行，<b>同旁内角互补</b>：${b}° + ${a}° = 180°。`;
        default: return `反过来也成立：转动 <i>b</i>，∠5 变到与 ∠1 相等时，<i>a</i> 与 <i>b</i> 恰好平行。这就是<b>平行线的判定</b>。`;
      }
    },
    dur: [1300, 1600, 1600, 1600, 1600, 2600],
    draw(g, P, s, k){
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const delta = s === 5 ? 14 * (1 - ease(sub(a5, 0.25, 0.85))) : 0;
      const B = build(P, delta), { f, E, F } = B, par = delta < 1e-6;
      T(g, 24, 38, "平行线与三线八角", { size: 27, fill: "main", weight: 600, halo: false });

      // 字母形状（每步一种，下一步淡出）
      // 字母的横画沿平行线伸出去，但不超出直线的端点
      const aE = [Math.min(E[0] + ARM, XR - 8), YA], aEl = [Math.max(E[0] - ARM, XL + 8), YA], up = at(E, f, 80);
      const bF = at(F, delta, Math.min(ARM, XR - 8 - F[0]));
      if (a2 > 0 && a3 < 1){ const gg = S(g, "g", { opacity: 1 - a3 });          // F 形：竖是截线，两横同向
        path(gg, [up, E, F], ease(sub(a2, 0, 0.5)), "main"); path(gg, [E, aE], ease(sub(a2, 0.3, 0.6)), "main"); path(gg, [F, bF], ease(sub(a2, 0.4, 0.7)), "main"); }
      if (a3 > 0 && a4 < 1) path(S(g, "g", { opacity: 1 - a4 }), [aEl, E, F, bF], ease(sub(a3, 0, 0.6)), "key");
      if (a4 > 0 && a5 < 1) path(S(g, "g", { opacity: 1 - a5 }), [aE, E, F, bF], ease(sub(a4, 0, 0.6)), "ok");

      // 被强调的角
      const hl = (O, sec, col, t, op) => { if (op <= 0) return; const gg = S(g, "g", { opacity: op }), rd = RD(sec[0], sec[1]);
        sector(gg, O, sec[0], sec[1], col, t, rd > 31 && rd < 50 ? Math.max(22, rd - 15) : 40); };   // 弧别压在编号上
      hl(E, B.secE[0], "main", sub(a2, 0.5, 0.8), 1 - a3); hl(F, B.secF[0], "main", sub(a2, 0.6, 0.9), 1 - a3);
      hl(E, B.secE[2], "key", sub(a3, 0.5, 0.8), 1 - a4); hl(F, B.secF[0], "key", sub(a3, 0.6, 0.9), 1 - a4);
      hl(E, B.secE[3], "ok", sub(a4, 0.5, 0.8), 1 - a5); hl(F, B.secF[0], "ok", sub(a4, 0.6, 0.9), 1 - a5);
      if (a5 > 0){ hl(E, B.secE[0], "main", sub(a5, 0, 0.2), 1); hl(F, B.secF[0], "main", sub(a5, 0, 0.2), 1); }

      // 三条直线
      seg(g, [XL, YA], [XR, YA], { progress: ease(sub(a0, 0, 0.35)) });
      seg(g, B.bL, B.bR, { progress: ease(sub(a0, 0.15, 0.5)) });
      seg(g, B.cBot, B.cTop, { progress: ease(sub(a0, 0.5, 0.9)) });
      T(g, XL - 16, YA + 7, "`a`", { size: 21, anchor: "middle", opacity: sub(a0, 0.2, 0.4) });
      T(g, B.bL[0] - 16, B.bL[1] + 7, "`b`", { size: 21, anchor: "middle", opacity: sub(a0, 0.35, 0.55) });
      const cl = at(B.cTop, f, 16); T(g, cl[0], cl[1] + 7, "`c`", { size: 21, anchor: "middle", opacity: sub(a0, 0.8, 1) });
      // 平行记号：放在离交点远的一侧
      const pa = sub(a0, 0.9, 1) * (s === 5 ? (par ? sub(a5, 0.85, 1) : 0) : 1);
      if (pa > 0){ const xa = E[0] > XM ? 120 : 530, xb = F[0] > XM ? 120 : 530;
        parMark(g, [xa - 10, YA], [xa + 10, YA], 1, { opacity: pa, color: s === 5 ? "ok" : "ink", width: s === 5 ? 2.6 : 2 });
        parMark(g, [xb - 10, YB], [xb + 10, YB], 1, { opacity: pa, color: s === 5 ? "ok" : "ink", width: s === 5 ? 2.6 : 2 }); }

      // 八个角的编号
      if (a1 > 0){
        const hot = s === 2 ? [0, 4] : s === 3 ? [2, 4] : s === 4 ? [3, 4] : s === 5 ? [0, 4] : [];
        const hc = s === 2 || s === 5 ? "main" : s === 3 ? "key" : "ok";
        [[E, B.secE, 0], [F, B.secF, 4]].forEach(([O, secs, base]) => secs.forEach(([t1, t2], i) => {
          const n = base + i, c = at(O, (t1 + t2) / 2, RD(t1, t2)), p = sub(a1, n * 0.1, n * 0.1 + 0.25);
          T(g, c[0], c[1] + 7, String(n + 1), { size: 20, anchor: "middle", weight: 600, fill: hot.includes(n) ? hc : "ink", opacity: p });
        }));
      }
      // 最后一步：∠1、∠5 的度数随 b 的转动变化
      if (a5 > 0){
        const v1 = B.secE[0], v5 = B.secF[0];
        [[E, v1, f], [F, v5, f - delta]].forEach(([O, [t1, t2], v]) => { const r = Math.max(RD(t1, t2) + 28, clamp(fitR(t1, t2, 18, 8), 60, 170)), c = at(O, (t1 + t2) / 2, r);
          T(g, c[0], c[1] + 6, num(v, 0) + "°", { size: 18, anchor: "middle", fill: par ? "ok" : "main", weight: 600, opacity: sub(a5, 0.1, 0.25) }); });
        if (par) pulse(g, geo.mid(E, F), sub(a5, 0.85, 1), "ok", 12);
      }
      [E, F].forEach(p => dot(g, p, { r: 3.5, opacity: sub(a0, 0.8, 1) }));

      // 右侧板书
      if (a2 > 0){
        const X = 640, cg = card(g, 628, 72, 312, s >= 5 ? 452 : 300, { opacity: sub(a2, 0, 0.3) });
        T(cg, X + 8, 106, "性质：`a` ∥ `b` ⇒", { size: 21, weight: 600 });
        const rows = [["同位角相等（F 形）", `∠1 = ∠5 = ${num(f)}°`, "main", a2], ["内错角相等（Z 形）", `∠3 = ∠5 = ${num(f)}°`, "key", a3],
          ["同旁内角互补（U 形）", `∠4 + ∠5 = ${num(180 - f)}° + ${num(f)}° = 180°`, "ok", a4]];
        rows.forEach(([h, e, c, v], i) => { if (v <= 0) return; const y = 146 + i * 74;
          T(cg, X + 8, y, h, { size: 20, fill: c, weight: 600, opacity: sub(v, 0.5, 0.8) });
          T(cg, X + 24, y + 31, e, { size: 20, opacity: sub(v, 0.65, 1) }); });
        if (a5 > 0){ const o = sub(a5, 0.05, 0.3);
          T(cg, X + 8, 376, "判定：反过来 ⇒ `a` ∥ `b`", { size: 21, weight: 600, opacity: o });
          ["同位角相等，两直线平行", "内错角相等，两直线平行", "同旁内角互补，两直线平行"].forEach((t, i) =>
            T(cg, X + 24, 412 + i * 34, t, { size: 19, fill: ["main", "key", "ok"][i], opacity: sub(a5, 0.15 + i * 0.12, 0.35 + i * 0.12) })); }
      }
    }
  };
})());
