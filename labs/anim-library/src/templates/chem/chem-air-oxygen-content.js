/* 测定空气中氧气的含量（红磷燃烧法）：规范操作与四种常见失误 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, pulse, uid } = JY;
  // 集气瓶：瓶身 BX0~BX1，瓶颈 NX0~NX1，瓶口 YM，瓶颈下沿 YN，瓶肩下沿 YS，瓶底 YB；原有水面 YW0，水面以上分 5 等份
  const BX0 = 90, BX1 = 290, NX0 = 158, NX1 = 222, YM = 250, YN = 272, YS = 302, YB = 548, YW0 = 520, DV = (YW0 - YS) / 5;
  const SB = 266, CUPX = 178, CUPD = 92, TUBX = 206, RX0 = 330, RX1 = 410, TY = 200, CLX = 370;   // 塞子下沿、燃烧匙、导管、乳胶管、止水夹
  const BK0 = 440, BK1 = 560, BKT = 360, BKW = 405, TX2 = 495, TEND = 528;                        // 烧杯与伸入烧杯的导管
  const PX = 604;                                                                                  // 右栏
  const P_RED = "#B23A2E", P_EDGE = "#5E1A14", SMOKE = "#E4E9E7", FL1 = "#FFB52E", FL2 = "#E8590C";
  const CASES = {
    normal:  { f: 1,    res: "约 1/5", verdict: "操作规范，结果准确", obs3: "③ 冷却到室温，打开止水夹", obs4: "④ 水进入瓶中，约占 1/5",
               why: ["红磷燃烧耗尽瓶内氧气，生成", "五氧化二磷固体，瓶内气压减小，", "水被压入，进水体积≈氧气体积。"] },
    lessP:   { f: 0.62, res: "不到 1/5", verdict: "测得结果偏小", obs3: "③ 冷却到室温，打开止水夹", obs4: "④ 进入瓶中的水不到 1/5",
               why: ["红磷的量不足，", "瓶内的氧气没有耗尽，", "进入瓶中的水少于 1/5。"] },
    leak:    { f: 0.6,  res: "不到 1/5", verdict: "测得结果偏小", obs3: "③ 冷却时空气从漏气处进入", obs4: "④ 进入瓶中的水不到 1/5",
               why: ["装置漏气，冷却时外面的空气", "进入瓶内补充，", "进入瓶中的水少于 1/5。"] },
    hot:     { f: 0.52, res: "不到 1/5", verdict: "测得结果偏小", obs3: "③ 没冷却就打开止水夹", obs4: "④ 进入瓶中的水不到 1/5",
               why: ["没冷却就打开止水夹，", "瓶内气体仍受热膨胀，", "进入瓶中的水少于 1/5。"] },
    noclamp: { f: 1.38, res: "超过 1/5", verdict: "测得结果偏大", obs3: "③ 冷却到室温，打开止水夹", obs4: "④ 进入瓶中的水超过 1/5",
               why: ["止水夹没夹紧，燃烧时瓶内气体", "受热膨胀，部分沿导管逸出，", "冷却后进入的水多于 1/5。"] }
  };
  // 集气瓶轮廓（开口）与瓶内区域（封闭，用来裁剪水和白烟）
  const bottleD = `M${NX0 - 6} ${YM} L${NX0} ${YM + 5} L${NX0} ${YN} Q${BX0} ${YN} ${BX0} ${YS} L${BX0} ${YB - 14} Q${BX0} ${YB} ${BX0 + 14} ${YB} L${BX1 - 14} ${YB} Q${BX1} ${YB} ${BX1} ${YB - 14} L${BX1} ${YS} Q${BX1} ${YN} ${NX1} ${YN} L${NX1} ${YM + 5} L${NX1 + 6} ${YM}`;
  const innerD = `M${NX0} ${YM} L${NX0} ${YN} Q${BX0} ${YN} ${BX0} ${YS} L${BX0} ${YB - 14} Q${BX0} ${YB} ${BX0 + 14} ${YB} L${BX1 - 14} ${YB} Q${BX1} ${YB} ${BX1} ${YB - 14} L${BX1} ${YS} Q${BX1} ${YN} ${NX1} ${YN} L${NX1} ${YM} Z`;
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  /* 化学方程式：L、R 是各项（如 "5O_{2}"），cond 写在等号上方。返回整式宽度 */
  function equation(g, cx, y, L, cond, R, o = {}){
    const size = o.size || 26, gg = S(g, "g", { opacity: o.opacity }); let x = 0;
    const put = s => { const t = T(gg, x, y, s, { size, weight: 600, halo: false }); x += t.getComputedTextLength(); };
    const side = arr => arr.forEach((m, i) => { if (i){ x += size * 0.3; put("+"); x += size * 0.3; } put(m); });
    side(L); x += 10;
    const ct = T(gg, 0, y - size * 0.62, cond, { size: Math.round(size * 0.66), anchor: "middle", halo: false });
    const w = Math.max(size * 2.3, ct.getComputedTextLength() + 16);
    ct.setAttribute("x", x + w / 2);
    S(gg, "line", { x1: x, y1: y - size * 0.47, x2: x + w, y2: y - size * 0.47, stroke: "ink", "stroke-width": 2.2 });
    S(gg, "line", { x1: x, y1: y - size * 0.22, x2: x + w, y2: y - size * 0.22, stroke: "ink", "stroke-width": 2.2 });
    x += w + 10; side(R);
    gg.setAttribute("transform", `translate(${(cx - x / 2).toFixed(1)},0)`);
    return x;
  }
  function flame(g, x, y, h, o = 1){       // 火焰：底部在 (x, y)，高 h
    if (h <= 1 || o <= 0) return;
    const w = h * 0.42, d = (hh, ww) => `M${x} ${y - hh} C${x + ww * 0.9} ${y - hh * 0.55} ${x + ww} ${y - hh * 0.05} ${x} ${y} C${x - ww} ${y - hh * 0.05} ${x - ww * 0.9} ${y - hh * 0.55} ${x} ${y - hh} Z`;
    S(g, "path", { d: d(h, w), fill: FL1, stroke: FL2, "stroke-width": 1.6, opacity: o });
    S(g, "path", { d: d(h * 0.55, w * 0.5), fill: "#FFE680", opacity: o });
  }

  return {
    id: "chem-air-oxygen-content", subject: "化学", module: "空气和氧气", title: "测定空气中氧气的含量",
    desc: "红磷燃烧法测定空气中氧气含量的全过程：装置、点燃塞紧、白烟、冷却后打开止水夹、进水约 1/5；可选规范操作或红磷不足、漏气、未冷却、止水夹没夹紧，按情形画进水量并分析偏大偏小。",
    kps: ["空气中氧气含量的测定", "红磷燃烧的现象和化学方程式", "实验误差分析（结果偏大、偏小的原因）", "氧气约占空气体积的 1/5"],
    params: [
      { key: "case", label: "操作情形", values: ["normal", "lessP", "leak", "hot", "noclamp"],
        names: ["规范操作", "红磷不足", "装置漏气", "没冷却就打开止水夹", "止水夹没夹紧"] } ],
    presets: [
      { name: "规范操作", p: { case: "normal" } },
      { name: "红磷不足（偏小）", p: { case: "lessP" } },
      { name: "装置漏气（偏小）", p: { case: "leak" } },
      { name: "没冷却就打开（偏小）", p: { case: "hot" } },
      { name: "止水夹没夹紧（偏大）", p: { case: "noclamp" } } ],
    stepNames: ["实验装置", "点燃塞紧", "燃烧白烟", "冷却后打开", "水进入瓶中", "结论分析"],
    dur: [1300, 2400, 1800, 2200, 2000, 1300],
    caption(P, s){
      const c = P.case, C = CASES[c];
      switch (s){
        case 0: return c === "lessP" ? `集气瓶内加少量水，水面以上分成五等份。燃烧匙里<b>只放了少量红磷</b>，夹紧止水夹。`
          : c === "leak" ? `集气瓶内加少量水，水面以上分成五等份，放好红磷、夹紧止水夹。但<b>没检查气密性，塞子处漏气</b>。`
          : c === "noclamp" ? `集气瓶内加少量水，水面以上分成五等份，燃烧匙里放足量红磷，但<b>止水夹没有夹紧</b>。`
          : `检查气密性后，集气瓶内加少量水，水面以上分成五等份。燃烧匙里放<b>足量</b>红磷，夹紧止水夹。`;
        case 1: return `点燃红磷后<b>迅速</b>伸入瓶中，并<b>塞紧</b>塞子。伸入太慢，瓶内空气会受热逸出，结果偏大。`;
        case 2: return c === "noclamp" ? `红磷燃烧，产生<b>大量白烟</b>，放出热量。瓶内气体受热膨胀，因止水夹没夹紧，部分气体<b>沿导管逸出</b>。`
          : c === "lessP" ? `红磷燃烧，产生<b>大量白烟</b>，放出热量。红磷太少，很快烧完熄灭，<b>瓶内还剩有氧气</b>。`
          : `红磷燃烧，产生<b>大量白烟</b>，放出热量。红磷与氧气反应生成五氧化二磷（白色固体），不生成气体。`;
        case 3: return c === "hot" ? `火焰熄灭后<b>没等冷却</b>就打开了止水夹，这时瓶内气体温度高、仍处于膨胀状态。`
          : c === "leak" ? `火焰熄灭后瓶内气压减小，<b>外面的空气从漏气处进入</b>瓶内。冷却到室温后打开止水夹。`
          : `火焰熄灭，白烟逐渐消失。等集气瓶<b>冷却到室温</b>，再打开止水夹。`;
        case 4: return c === "normal" ? `氧气被消耗，瓶内气压减小，烧杯里的水沿导管进入集气瓶，<b>约占原空气体积的 1/5</b>。`
          : `烧杯里的水沿导管进入集气瓶，但进入的水<b>${C.res}</b>。`;
        default: return c === "normal" ? `结论：<b>氧气约占空气体积的 1/5</b>。红磷足量、装置不漏气、冷却后再打开止水夹，结果才准确。`
          : `结论：氧气约占空气体积的 1/5。本次${C.why.join("").replace(/。$/, "")}，<b>${C.verdict.replace("测得", "")}</b>。`;
      }
    },
    draw(g, P, s, k){
      const c = P.case, C = CASES[c];
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, "测定空气中氧气的含量", { size: 27, fill: "main", weight: 600, halo: false });
      const defs = S(g, "defs", {}), cid = uid("bot"), cp = S(defs, "clipPath", { id: cid }); S(cp, "path", { d: innerD });

      // ---- 时间线上的各个量 ----
      // 塞子组件的抬起量（第 2 步：取出 → 点燃 → 迅速伸入）
      const dy = s === 1 ? -120 * (k < 0.25 ? ease(sub(k, 0, 0.22)) : 1 - ease(sub(k, 0.45, 0.85))) : 0;
      // 火焰高度
      let fh = 0;
      if (s === 1) fh = 26 * ease(sub(k, 0.25, 0.42));
      else if (s === 2) fh = c === "lessP" ? (k < 0.6 ? lerp(26, 40, ease(sub(k, 0, 0.3))) : 40 * (1 - ease(sub(k, 0.6, 0.9)))) : lerp(26, 42, ease(sub(k, 0, 0.3)));
      else if (s === 3) fh = c === "lessP" ? 0 : 42 * (1 - ease(sub(k, 0, 0.2)));
      // 红磷的量（半径）
      const r0 = c === "lessP" ? 5 : 9, r1 = c === "lessP" ? 0 : 5.5, pr = s < 2 ? r0 : s === 2 ? lerp(r0, r1, ease(sub(k, 0, c === "lessP" ? 0.85 : 1))) : r1;
      // 白烟浓度
      const hotLeft = 0.45;
      const smoke = s < 2 ? 0 : s === 2 ? ease(sub(k, 0.05, 0.9)) : s === 3 ? (c === "hot" ? lerp(1, hotLeft + 0.2, ease(sub(k, 0, 0.35))) : 1 - ease(sub(k, 0.1, 0.6)))
        : c === "hot" ? lerp(hotLeft + 0.2, hotLeft, a4) : 0;
      // 止水夹：张开程度 0 夹紧，1 打开
      const tOpen = c === "hot" ? [0.3, 0.5] : [0.7, 0.9];
      const open = c === "noclamp" ? (s >= 3 ? 1 : 0.45) : s < 3 ? 0 : s === 3 ? ease(sub(k, tOpen[0], tOpen[1])) : 1;
      // 进水
      const rise = C.f * DV * ease(sub(a4, 0.1, 0.9)), yW = YW0 - rise, yBk = BKW + rise * 0.9;
      const flowing = s === 4 && k > 0.05 && k < 0.92;

      // ---- 烧杯 ----
      S(g, "rect", { x: BK0, y: yBk, width: BK1 - BK0, height: YB - yBk, fill: "liquid" });
      S(g, "path", { d: `M${BK0 - 8} ${BKT} L${BK0} ${BKT + 8} L${BK0} ${YB} L${BK1} ${YB} L${BK1} ${BKT + 8} L${BK1 + 8} ${BKT}`, fill: "none", stroke: "ink", "stroke-width": 3, "stroke-linejoin": "round", "stroke-linecap": "round" });
      S(g, "line", { x1: BK0, y1: yBk, x2: BK1, y2: yBk, stroke: "main", "stroke-width": 2 });
      // 止水夹没夹紧：燃烧时导管口冒气泡
      if (c === "noclamp" && s === 2){
        const on = sub(k, 0.15, 0.3) * (1 - sub(k, 0.92, 1) * 0);
        for (let i = 0; i < 7; i++){ const ph = (k * 2.2 + i / 7) % 1, y = lerp(TEND - 4, BKW + 10, ph);
          if (on > 0) S(g, "circle", { cx: TX2 + Math.sin(i * 2.1 + ph * 6) * 6, cy: y, r: 4 + 2 * rnd(i), fill: "none", stroke: "ink", "stroke-width": 1.6, opacity: on * (1 - ph * 0.5) }); }
      }

      // ---- 集气瓶里的水、白烟 ----
      const cg = S(g, "g", { "clip-path": `url(#${cid})` });
      S(cg, "rect", { x: BX0 - 5, y: yW, width: BX1 - BX0 + 10, height: YB - yW + 5, fill: "liquid" });
      S(cg, "line", { x1: BX0, y1: yW, x2: BX1, y2: yW, stroke: "main", "stroke-width": 2 });
      if (flowing) S(cg, "line", { x1: TUBX, y1: SB + 12, x2: TUBX, y2: yW, stroke: "liquid", "stroke-width": 5, "stroke-linecap": "round" });
      if (smoke > 0.01){
        for (let i = 0; i < 34; i++){
          const born = rnd(i + 50) * 0.75, t = s === 2 ? clamp((smoke - born) / 0.25, 0, 1) : smoke;
          if (t <= 0) continue;
          const x = lerp(BX0 + 14, BX1 - 14, rnd(i)), y = lerp(YN - 10, yW - 12, rnd(i + 9)), r = 14 + 10 * rnd(i + 3);
          S(cg, "circle", { cx: x, cy: y, r, fill: SMOKE, stroke: "aux", "stroke-width": 1, "stroke-opacity": 0.35, opacity: 0.85 * t });
        }
      }

      // ---- 五等份刻度 ----
      const mk = S(g, "g", { opacity: a0 });
      for (let i = 1; i <= 5; i++){ const y = YW0 - i * DV;
        S(mk, "line", { x1: BX0, y1: y, x2: BX0 + 16, y2: y, stroke: "ink", "stroke-width": 2 });
        T(mk, BX0 - 12, y + 6, String(i), { size: 17, anchor: "end", halo: false }); }

      // ---- 燃烧匙、塞子、瓶内一段导管（随 dy 移动）----
      const sb = SB + dy, cy = sb + CUPD;
      const ag = S(g, "g", { opacity: a0 });
      S(ag, "line", { x1: CUPX, y1: sb - 46, x2: CUPX, y2: cy - 2, stroke: "ink", "stroke-width": 3 });
      S(ag, "line", { x1: CUPX - 9, y1: sb - 46, x2: CUPX + 9, y2: sb - 46, stroke: "ink", "stroke-width": 3, "stroke-linecap": "round" });
      if (pr > 0.3){ S(ag, "ellipse", { cx: CUPX, cy: cy - pr * 0.45, rx: pr * 1.25, ry: pr * 0.85, fill: P_RED, stroke: P_EDGE, "stroke-width": 1.4 }); }
      S(ag, "path", { d: `M${CUPX - 16} ${cy - 3} Q${CUPX} ${cy + 18} ${CUPX + 16} ${cy - 3}`, fill: "soft", "fill-opacity": 0.4, stroke: "ink", "stroke-width": 2.6 });
      const tubeA = [[TUBX, sb + 12], [TUBX, sb - 66], [RX0, sb - 66]];
      // 乳胶管（左端随塞子移动）
      S(ag, "line", { x1: RX0 - 4, y1: sb - 66, x2: RX1 + 4, y2: TY, stroke: "aux", "stroke-width": 11, "stroke-linecap": "round" });
      const pts = a => a.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
      const tubeB = [[RX1, TY], [TX2, TY], [TX2, TEND]];
      [tubeA, tubeB].forEach(tp => { S(ag, "polyline", { points: pts(tp), fill: "none", stroke: "ink", "stroke-width": 8, "stroke-linejoin": "round" });
        S(ag, "polyline", { points: pts(tp), fill: "none", stroke: "bg", "stroke-width": 3.6, "stroke-linejoin": "round" }); });
      // 导管里的水（第 5 步）
      if (a4 > 0){ const wl = sub(a4, 0, 0.15);
        const all = [[TX2, TEND], [TX2, TY], [RX1, TY], [RX0, TY], [TUBX, TY], [TUBX, SB + 12]];
        let L = 0; const segs = []; for (let i = 1; i < all.length; i++){ const d = Math.hypot(all[i][0] - all[i - 1][0], all[i][1] - all[i - 1][1]); segs.push(d); L += d; }
        let rem = L * wl; const out = [all[0]];
        for (let i = 1; i < all.length && rem > 0; i++){ const d = segs[i - 1], t = Math.min(1, rem / d); out.push([lerp(all[i - 1][0], all[i][0], t), lerp(all[i - 1][1], all[i][1], t)]); rem -= d; }
        if (out.length > 1) S(ag, "polyline", { points: pts(out), fill: "none", stroke: "main", "stroke-width": 3.6, "stroke-linejoin": "round", opacity: 0.7 }); }
      // 塞子
      S(ag, "polygon", { points: `${NX0 - 8},${sb - 30} ${NX1 + 8},${sb - 30} ${NX1 - 2},${sb} ${NX0 + 2},${sb}`, fill: "shade", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
      // 止水夹（画在乳胶管中点，随管子的方向转）
      { const m = [(RX0 + RX1) / 2, (sb - 66 + TY) / 2], ang = Math.atan2(TY - (sb - 66), RX1 - RX0) * 180 / Math.PI, gap = 7 + 9 * open;
        const cg2 = S(ag, "g", { transform: `rotate(${ang.toFixed(2)} ${m[0]} ${m[1]})` });
        S(cg2, "rect", { x: m[0] - 18, y: m[1] - gap - 5, width: 34, height: 5, rx: 2, fill: "ink" });
        S(cg2, "rect", { x: m[0] - 18, y: m[1] + gap, width: 34, height: 5, rx: 2, fill: "ink" });
        S(cg2, "path", { d: `M${m[0] + 16} ${m[1] - gap - 3} Q${m[0] + 26} ${m[1]} ${m[0] + 16} ${m[1] + gap + 3}`, fill: "none", stroke: "ink", "stroke-width": 2.4 });
        if (dy === 0){
          const lab = c === "noclamp" && s < 3 ? "止水夹（没夹紧）" : s === 3 && open > 0.5 ? "打开止水夹" : "止水夹";
          T(ag, CLX, TY - 26, lab, { size: 17, anchor: "middle", fill: (c === "noclamp" && s < 3) || (s === 3 && open > 0.5) ? "key" : "ink" });
        } }
      // 火焰
      flame(g, CUPX, cy - pr * 0.6 - 1, fh);
      // 瓶子轮廓
      S(g, "path", { d: bottleD, fill: "none", stroke: "ink", "stroke-width": 3, "stroke-linejoin": "round", "stroke-linecap": "round", opacity: a0 });

      // ---- 第 1 步：名称 ----
      if (a0 > 0){
        const lg = S(g, "g", { opacity: sub(a0, 0.4, 1) });
        T(lg, 190, 584, "集气瓶", { size: 18, anchor: "middle", halo: false });
        T(lg, 500, 584, "烧杯", { size: 18, anchor: "middle", halo: false });
        T(lg, 528, 500, "水", { size: 18, anchor: "middle", fill: "main" });
        if (dy === 0) T(lg, CUPX - 24, cy + 2, "红磷", { size: 17, anchor: "end" });
      }
      if (s === 1) pulse(g, [190, SB - 15], sub(k, 0.82, 1), "key", 30);

      // ---- 漏气：冷却时空气从塞子边进入 ----
      if (c === "leak" && a3 > 0){
        const t = sub(a3, 0.15, 0.6), on = s === 3 ? t : 1;
        for (let i = 0; i < 2; i++){ const sh = i * 10, ph = s === 3 ? ((k * 2.5 + i * 0.5) % 1) : 0.7;
          arrow(g, 262 + sh, 228 + sh, lerp(250, 228, ph) + sh * 0.4, lerp(236, 252, ph) + sh * 0.4, "key", 2.4, { opacity: on, head: 9 }); }
        T(g, 268, 228, "漏气", { size: 17, fill: "key", weight: 600, opacity: on });
      }

      // ---- 第 5 步：进水量 ----
      if (a4 > 0.05){
        const ok = c === "normal", col = ok ? "ok" : "key", x = BX1 + 12, y0 = YW0, y1 = yW;
        const gg = S(g, "g", { opacity: sub(a4, 0.3, 0.7) });
        S(gg, "path", { d: `M${x} ${y0} L${x + 8} ${y0} L${x + 8} ${y1} L${x} ${y1}`, fill: "none", stroke: col, "stroke-width": 2.2 });
        T(gg, x + 16, (y0 + y1) / 2 + 7, C.res, { size: 19, fill: col, weight: 600 });
      }

      // ---- 右栏：方程式、现象记录 ----
      if (a2 > 0) equation(g, 770, 96, ["4P", "5O_{2}"], "点燃", ["2P_{2}O_{5}"], { size: 26, opacity: sub(a2, 0.3, 0.8) });
      const obs = [[1, "① 点燃红磷，迅速伸入、塞紧"], [2, "② 红磷燃烧，产生大量白烟"], [3, C.obs3], [4, C.obs4]];
      obs.forEach(([i, txt], j) => { const a = vis(s, k, i); if (a <= 0) return;
        const bad = (i === 3 && (c === "hot" || c === "leak")) || (i === 4 && c !== "normal");
        T(g, PX, 152 + j * 40, txt, { size: 19, fill: bad ? "key" : "ink", opacity: sub(a, 0.2, 0.7), halo: false }); });

      // ---- 第 6 步：结论卡片 ----
      if (a5 > 0){
        const gg = S(g, "g", { opacity: a5 }), y0 = 322, h = 232, ok = c === "normal";
        S(gg, "rect", { x: PX - 10, y: y0, width: 342, height: h, rx: 10, fill: "soft" });
        S(gg, "rect", { x: PX - 10, y: y0, width: 6, height: h, fill: ok ? "ok" : "key" });
        T(gg, PX + 8, y0 + 40, "氧气约占空气体积的 1/5", { size: 23, weight: 600, fill: "ok", halo: false });
        T(gg, PX + 8, y0 + 80, C.verdict, { size: 21, weight: 600, fill: ok ? "ink" : "key", halo: false });
        C.why.forEach((l, i) => T(gg, PX + 8, y0 + 120 + i * 32, l, { size: 18, halo: false }));
      }
    }
  };
})());
