/* 燃烧的条件 —— 铜片上的白磷、红磷与水中白磷的对比实验 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, pulse } = JY;
  // 物质本身的颜色（规范允许），都配 ink 描边
  const SMOKE = "#F2F2EC", COPPER = "#C77B3B", WHITE_P = "#F3EED2", RED_P = "#A8322A", FLAME = "#F59F2A", FLAME_IN = "#FFE27A";
  const BL = 120, BR = 420, BT = 262, BB = 532, WL = 300;          // 烧杯左右壁、杯口、杯底、水面
  const PLATE = { x0: 88, x1: 452, y0: 242, y1: 252 };
  const WP1 = [175, 236], RP = [370, 242], WP2 = [270, 523];          // 铜片上的白磷、红磷、水中的白磷
  const TUBE = [[330, 104], [330, 488], [296, 510]];
  const IGN = { white: 40, red: 240 };

  function build(P){
    const t = P.temp, hot = t > IGN.white;
    // 四次观察：[行名, 着火点, 有氧气, 温度够, 燃烧]
    const rows = [
      ["铜片上白磷", IGN.white, true, hot, hot],
      ["铜片上红磷", IGN.red, true, false, false],
      ["水中白磷", IGN.white, false, hot, false],
      ["水中白磷通O_{2}", IGN.white, true, hot, hot] ];
    return { t, hot, rows };
  }

  function flame(g, x, yb, h, o = 1){
    if (h <= 1) return;
    const w = h * 0.3;
    S(g, "path", { d: `M${x} ${yb - h} C${x + w * 0.5} ${yb - h * 0.6} ${x + w * 1.1} ${yb - h * 0.35} ${x + w * 0.8} ${yb - h * 0.1} Q${x} ${yb + h * 0.08} ${x - w * 0.8} ${yb - h * 0.1} C${x - w * 1.1} ${yb - h * 0.35} ${x - w * 0.5} ${yb - h * 0.6} ${x} ${yb - h}Z`,
      fill: FLAME, stroke: "key", "stroke-width": 1.6, opacity: o });
    const h2 = h * 0.5, w2 = w * 0.5;
    S(g, "path", { d: `M${x} ${yb - h2} C${x + w2} ${yb - h2 * 0.5} ${x + w2} ${yb - h2 * 0.1} ${x} ${yb - h2 * 0.02} C${x - w2} ${yb - h2 * 0.1} ${x - w2} ${yb - h2 * 0.5} ${x} ${yb - h2}Z`, fill: FLAME_IN, opacity: o });
  }
  function check(g, cx, cy, ok, t){
    if (t <= 0) return;
    const gg = S(g, "g", { opacity: clamp(t * 2, 0, 1) });
    if (ok) JY.poly(gg, [[cx - 9, cy - 1], [cx - 3, cy + 7], [cx + 10, cy - 9]], { close: false, stroke: "ok", width: 3.2 });
    else { JY.seg(gg, [cx - 7, cy - 7], [cx + 7, cy + 7], { color: "key", width: 3.2 }); JY.seg(gg, [cx + 7, cy - 7], [cx - 7, cy + 7], { color: "key", width: 3.2 }); }
  }
  function ring(g, p, rx, ry, t){
    if (t <= 0) return;
    S(g, "ellipse", { cx: p[0], cy: p[1], rx, ry, fill: "none", stroke: "key", "stroke-width": 2.4, "stroke-dasharray": "7 5", opacity: t });
  }
  /* 方程式：等号上写条件 */
  function equation(g, cx, y, left, cond, right, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), size = o.size || 24;
    const a = T(gg, 0, y, left, { size, weight: 600, halo: false }); let x = a.getComputedTextLength() + 10;
    const eqW = Math.max(56, cond.length * 17 + 22);
    S(gg, "line", { x1: x, y1: y - size * 0.42, x2: x + eqW, y2: y - size * 0.42, stroke: "ink", "stroke-width": 2 });
    S(gg, "line", { x1: x, y1: y - size * 0.18, x2: x + eqW, y2: y - size * 0.18, stroke: "ink", "stroke-width": 2 });
    T(gg, x + eqW / 2, y - size * 0.62, cond, { size: 16, anchor: "middle", halo: false }); x += eqW + 10;
    const b = T(gg, x, y, right, { size, weight: 600, halo: false }); x += b.getComputedTextLength();
    gg.setAttribute("transform", `translate(${cx - x / 2},0)`);
    return gg;
  }

  return {
    id: "chem-burning-conditions", subject: "化学", module: "燃料及其利用", title: "燃烧的条件",
    desc: "课本探究实验：热水中放白磷、烧杯上铜片放白磷和红磷，再向水中白磷通氧气，逐一对比得出燃烧的三个条件。参数是热水温度，低于 40 ℃ 时白磷也不燃烧。",
    kps: ["燃烧的条件", "着火点", "控制变量法（对比实验）", "白磷与红磷的燃烧实验"],
    params: [ { key: "temp", label: "热水温度", min: 20, max: 90, step: 5, unit: "℃" } ],
    presets: [
      { name: "80 ℃ 热水（课本实验）", p: { temp: 80 } },
      { name: "60 ℃ 热水", p: { temp: 60 } },
      { name: "30 ℃ 温水（白磷也不燃烧）", p: { temp: 30 } },
      { name: "20 ℃ 冷水", p: { temp: 20 } },
      { name: "填错的例子（恰好 40 ℃）", p: { temp: 40 }, bad: true } ],
    validate(P){
      return Math.abs(P.temp - IGN.white) < 1e-6 ? "40 ℃ 恰好等于白磷的着火点，铜片温度又略低于水温，白磷燃不燃烧说不准。请取 45 ℃ 以上（白磷燃烧）或 35 ℃ 以下（白磷不燃烧）。" : null;
    },
    stepNames: ["实验装置", "铜片上的白磷", "铜片上的红磷", "水中的白磷", "通入氧气", "燃烧的条件"],
    dur: [1300, 1600, 1300, 1300, 1800, 1400],
    caption(P, s){
      const { t, hot } = build(P), T0 = num(t);
      switch (s){
        case 0: return `烧杯里是 ${T0} ℃ 的水，铜片上放白磷和红磷，水底也放一小块白磷。着火点：白磷 40 ℃，红磷 240 ℃。`;
        case 1: return hot ? `铜片被热水加热到约 ${T0} ℃，超过白磷的着火点，白磷又接触空气：<b>白磷燃烧，产生大量白烟</b>。`
          : `铜片只有约 ${T0} ℃，<b>没有达到白磷的着火点 40 ℃</b>，白磷虽然接触空气，也<b>不燃烧</b>。`;
        case 2: return hot ? `红磷也接触空气、温度相同，但着火点 240 ℃ 没达到，<b>红磷不燃烧</b>。对比白磷：燃烧需要<b>温度达到着火点</b>。`
          : `红磷的着火点是 240 ℃，比白磷高得多，${T0} ℃ 更达不到，<b>红磷不燃烧</b>。`;
        case 3: return hot ? `水中的白磷温度也够，但被水隔绝了氧气，<b>不燃烧</b>。对比铜片上的白磷：燃烧需要<b>与氧气接触</b>。`
          : `水中的白磷既没有接触氧气，温度也没达到着火点，<b>不燃烧</b>。`;
        case 4: return hot ? `用导管向水中的白磷通入氧气，白磷接触了氧气，<b>在水下燃烧起来</b>。热水既提供热量，又隔绝氧气。`
          : `通入氧气后白磷接触了氧气，但温度仍没达到 40 ℃，<b>还是不燃烧</b>。只有氧气是不够的。`;
        default: return (hot ? "" : `${T0} ℃ 达不到白磷的着火点，所以都不燃烧。`) + `<b>燃烧需要可燃物、与氧气（或空气）接触、温度达到着火点，三者缺一不可。</b>`;
      }
    },
    draw(g, P, s, k){
      const { t, hot, rows } = build(P);
      T(g, 24, 38, "燃烧的条件", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);

      // ---- 装置 ----
      const ga = S(g, "g", { opacity: clamp(a0 * 2, 0, 1) });
      const wTop = lerp(BB, WL, ease(sub(a0, 0.15, 0.6)));
      if (wTop < BB) S(ga, "rect", { x: BL, y: wTop, width: BR - BL, height: BB - wTop, fill: "liquid" });
      S(ga, "line", { x1: BL, y1: wTop, x2: BR, y2: wTop, stroke: "main", "stroke-width": 2 });
      S(ga, "path", { d: `M${BL - 14} ${BT - 10} L${BL} ${BT} L${BL} ${BB - 8} Q${BL} ${BB} ${BL + 8} ${BB} L${BR - 8} ${BB} Q${BR} ${BB} ${BR} ${BB - 8} L${BR} ${BT} L${BR + 14} ${BT - 10}`,
        fill: "none", stroke: "ink", "stroke-width": 3.4, "stroke-linejoin": "round", "stroke-linecap": "round" });
      S(ga, "line", { x1: BL - 50, y1: BB + 3, x2: BR + 50, y2: BB + 3, stroke: "ink", "stroke-width": 2 });
      // 水中的白磷
      S(ga, "ellipse", { cx: WP2[0], cy: WP2[1], rx: 16, ry: 8, fill: WHITE_P, stroke: "ink", "stroke-width": 2, opacity: sub(a0, 0.4, 0.7) });
      // 铜片（放在杯口上）
      const pa = sub(a0, 0.5, 0.85), py = lerp(PLATE.y0 - 40, PLATE.y0, easeOut(pa));
      if (pa > 0){
        S(ga, "rect", { x: PLATE.x0, y: py, width: PLATE.x1 - PLATE.x0, height: PLATE.y1 - PLATE.y0, rx: 2, fill: COPPER, stroke: "ink", "stroke-width": 2, opacity: pa });
        const dy = py - PLATE.y0;
        S(ga, "ellipse", { cx: WP1[0], cy: WP1[1] + dy, rx: 16, ry: 7, fill: WHITE_P, stroke: "ink", "stroke-width": 2, opacity: pa });
        S(ga, "path", { d: `M${RP[0] - 18} ${RP[1] + dy} Q${RP[0] - 10} ${RP[1] - 13 + dy} ${RP[0]} ${RP[1] - 13 + dy} Q${RP[0] + 10} ${RP[1] - 13 + dy} ${RP[0] + 18} ${RP[1] + dy}Z`, fill: RED_P, stroke: "ink", "stroke-width": 2, opacity: pa });
      }
      const la = sub(a0, 0.75, 1);
      if (la > 0){
        const gl = S(g, "g", { opacity: la });
        T(gl, 113, 228, "白磷", { size: 18, anchor: "middle" });
        T(gl, 422, 228, "红磷", { size: 18, anchor: "middle" });
        T(gl, 462, 254, "铜片", { size: 18, fill: "aux" });
        T(gl, 220, 529, "白磷", { size: 18, anchor: "end", halo: false });
        T(gl, 134, 330, (t >= 50 ? "热水 " : t >= 30 ? "温水 " : "冷水 ") + num(t) + " ℃", { size: 19, fill: "main", weight: 600, halo: false });
      }

      // ---- 当前观察对象的提示圈 ----
      if (s === 1) ring(g, [WP1[0], WP1[1] - 4], 32, 22, a1);
      if (s === 2) ring(g, [RP[0], RP[1] - 6], 34, 20, a2);
      if (s === 3) ring(g, [WP2[0], WP2[1] - 3], 30, 17, a3);

      // ---- 铜片上的白磷燃烧 ----
      if (hot && a1 > 0){
        const f = ease(sub(a1, 0.1, 0.55));
        flame(g, WP1[0], WP1[1] - 4, 50 * f, 1);
        const smoke = [[160, 168, 11], [188, 156, 13], [168, 136, 15], [200, 124, 12], [178, 108, 16], [154, 116, 10]];
        const sg = S(g, "g", {});
        smoke.forEach((c, i) => { const o = sub(a1, 0.35 + i * 0.07, 0.6 + i * 0.07);
          if (o > 0) S(sg, "circle", { cx: c[0], cy: c[1] + (1 - o) * 30, r: c[2], fill: SMOKE, stroke: "aux", "stroke-width": 1.4, opacity: 0.9 * o }); });
        T(g, 216, 104, "白烟", { size: 18, fill: "aux", opacity: sub(a1, 0.7, 1) });
        equation(g, 270, 578, "4P + 5O_{2}", "点燃", "2P_{2}O_{5}", { size: 24, opacity: sub(a1, 0.6, 1) });
      }

      // ---- 通入氧气 ----
      if (a4 > 0){
        const tp = ease(sub(a4, 0, 0.4));
        const L1 = TUBE[1][1] - TUBE[0][1], L2 = Math.hypot(TUBE[2][0] - TUBE[1][0], TUBE[2][1] - TUBE[1][1]), d = tp * (L1 + L2);
        const pts = [TUBE[0]];
        if (d <= L1) pts.push([TUBE[0][0], TUBE[0][1] + d]);
        else { pts.push(TUBE[1]); pts.push(JY.geo.lerp(TUBE[1], TUBE[2], (d - L1) / L2)); }
        JY.poly(g, pts, { close: false, stroke: "ink", width: 9 });
        JY.poly(g, pts, { close: false, stroke: "bg", width: 4 });
        T(g, 330, 94, "通入氧气", { size: 18, anchor: "middle", fill: "main", weight: 600, opacity: sub(a4, 0, 0.3) });
        arrow(g, 352, 112, 352, 160, "main", 2.6, { opacity: sub(a4, 0.1, 0.4) });
        // 气泡：从导管口冒出，在白磷周围往上升
        const bq = sub(a4, 0.4, 1);
        if (bq > 0){
          const bub = [[0.0, -6, 5], [0.18, 10, 4], [0.36, -14, 6], [0.54, 6, 4.5], [0.72, -4, 5.5], [0.9, 14, 4]];
          bub.forEach(([ph, dx, r]) => { const u = (ph + bq * 0.9) % 1, y = lerp(WP2[1] - 14, WL + 14, u), x = WP2[0] + 26 + dx + Math.sin(u * 9) * 4;
            S(g, "circle", { cx: x, cy: y, r, fill: "none", stroke: "main", "stroke-width": 2, opacity: Math.min(1, bq * 3) }); });
        }
        if (hot) flame(g, WP2[0], WP2[1] - 5, 36 * ease(sub(a4, 0.55, 1)), 1);
        if (s === 4) ring(g, [WP2[0], WP2[1] - 3], 30, 17, sub(a4, 0.5, 1));
      }

      // ---- 右侧记录表 ----
      const X0 = 530, X1 = 940, Y0 = 72, RH = 46, cx = [694, 760, 826, 896];
      const tg = S(g, "g", { opacity: sub(a0, 0.5, 1) });
      S(tg, "rect", { x: X0, y: Y0, width: X1 - X0, height: 48 + RH * 4 + 10, rx: 10, fill: "soft" });
      ["着火点", "有氧气", "温度够", "现象"].forEach((h, i) => T(tg, cx[i], Y0 + 30, h, { size: 16, anchor: "middle", fill: "aux", halo: false }));
      S(tg, "line", { x1: X0 + 10, y1: Y0 + 44, x2: X1 - 10, y2: Y0 + 44, stroke: "aux", "stroke-width": 1.4 });
      const av = [a1, a2, a3, a4];
      rows.forEach((r, i) => {
        const y = Y0 + 48 + RH * i + 30, on = av[i], cur = s === i + 1;
        if (cur && on > 0) S(tg, "rect", { x: X0 + 6, y: y - 30, width: X1 - X0 - 12, height: RH - 2, rx: 6, fill: "keyS", opacity: on });
        T(tg, X0 + 12, y, r[0], { size: 18, halo: false, fill: on > 0 ? "ink" : "aux" });
        T(tg, cx[0], y, r[1] + " ℃", { size: 17, anchor: "middle", halo: false });
        check(tg, cx[1], y - 6, r[2], sub(on, 0.2, 0.5));
        check(tg, cx[2], y - 6, r[3], sub(on, 0.35, 0.65));
        if (on > 0.6) T(tg, cx[3], y, r[4] ? "燃烧" : "不燃烧", { size: 18, anchor: "middle", weight: 600, fill: r[4] ? "key" : "aux", halo: false, opacity: sub(on, 0.6, 1) });
      });

      // ---- 结论 ----
      if (a5 > 0){
        const cy0 = 352, cg = S(g, "g", { opacity: a5 });
        S(cg, "rect", { x: X0, y: cy0, width: X1 - X0, height: 196, rx: 10, fill: "okS" });
        S(cg, "rect", { x: X0, y: cy0, width: 6, height: 196, fill: "ok" });
        T(cg, X0 + 22, cy0 + 36, "燃烧的条件（同时满足）", { size: 22, weight: 600, fill: "ok", halo: false });
        const items = ["① 可燃物", "② 与氧气（或空气）接触", "③ 温度达到可燃物的着火点"];
        items.forEach((it, i) => T(cg, X0 + 22, cy0 + 76 + i * 34, it, { size: 20, halo: false, opacity: sub(a5, 0.15 + i * 0.2, 0.45 + i * 0.2) }));
        T(cg, X0 + 22, cy0 + 178, "三个条件缺一不可", { size: 21, weight: 600, fill: "key", halo: false, opacity: sub(a5, 0.75, 1) });
        if (s === 5) pulse(g, [X0 + 22 + 80, cy0 + 172], sub(a5, 0.75, 1), "key", 10);
      }
    }
  };
})());
