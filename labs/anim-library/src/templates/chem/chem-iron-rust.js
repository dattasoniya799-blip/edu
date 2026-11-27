/* 铁生锈的条件：三支试管对照实验 → 放置几天 → 两两对比 → 结论 → 防锈 */
JY.register((() => {
  const { S, T, ease, easeOut, clamp, lerp, vis, sub, pulse, uid } = JY;
  // 物质本身的颜色（允许写色值，都配 ink 描边）
  const NAIL = "#8A9096", RUST = "#A4502A", OIL = "#E9C85A", DRY = "#F2F2EC", COTTON = "#FFFFFF";
  const X = [120, 320, 520], TW = 60, TT = 150, TB = 420;
  const tubePath = (x, top, bot, w) => `M${x - w / 2} ${top} L${x - w / 2} ${bot - w / 2} A${w / 2} ${w / 2} 0 0 0 ${x + w / 2} ${bot - w / 2} L${x + w / 2} ${top}`;
  // 每支试管：铁钉上下端、液面、油层
  const NAILS = [[224, 388], [236, 400], [168, 336]], WL1 = 306, WL2 = 206, OIL_T = 186;
  const rustAmt = d => 1 - Math.exp(-d / 4.5);                      // 锈的多少（0~1），随天数增加
  function nail(g, x, y0, y1, op){
    S(g, "path", { d: `M${x - 5} ${y0 + 6} L${x - 5} ${y1 - 12} L${x} ${y1} L${x + 5} ${y1 - 12} L${x + 5} ${y0 + 6}Z`, fill: NAIL, stroke: "ink", "stroke-width": 1.6, opacity: op });
    S(g, "rect", { x: x - 13, y: y0, width: 26, height: 7, rx: 2, fill: NAIL, stroke: "ink", "stroke-width": 1.6, opacity: op });
  }
  function tubeShell(g, x, cid){
    const cp = S(S(g, "defs", {}), "clipPath", { id: cid }); S(cp, "path", { d: tubePath(x, TT, TB, TW) + "Z" });
  }
  function outline(g, x, col, w){
    S(g, "path", { d: tubePath(x, TT, TB, TW), fill: "none", stroke: col || "ink", "stroke-width": w || 2.6, "stroke-linejoin": "round" });
    S(g, "path", { d: `M${x - TW / 2 - 6} ${TT - 4} L${x - TW / 2} ${TT + 2} M${x + TW / 2 + 6} ${TT - 4} L${x + TW / 2} ${TT + 2}`, fill: "none", stroke: col || "ink", "stroke-width": w || 2.6, "stroke-linecap": "round" });
  }
  const side = (g, x, y, s, o = {}) => { const xx = x + TW / 2 + 12; S(g, "line", { x1: o.from || x + 8, y1: y - 6, x2: xx - 3, y2: y - 6, stroke: "aux", "stroke-width": 1.4 }); T(g, xx, y, s, { size: 17, ...o }); };
  return {
    id: "chem-iron-rust", subject: "化学", module: "金属和金属材料", title: "铁生锈的条件",
    desc: "用三支试管的对照实验（水和空气 / 只有水 / 只有空气）探究铁生锈的条件，按放置天数画出锈的多少，两两对比得出结论，最后列出防锈方法。",
    kps: ["铁生锈的条件", "控制变量法与对照实验", "铁锈的成分与颜色", "防止铁生锈的方法"],
    params: [ { key: "days", label: "放置天数", min: 1, max: 14, step: 1, unit: "天" } ],
    presets: [
      { name: "一周后（标准）", p: { days: 7 } },
      { name: "刚放一天", p: { days: 1 } },
      { name: "三天后", p: { days: 3 } },
      { name: "两周后", p: { days: 14 } } ],
    stepNames: ["试管①", "试管②", "试管③", "几天后", "对比①②", "对比①③", "结论", "防锈方法"],
    caption(P, s){
      const d = P.days, few = d <= 2;
      switch (s){
        case 0: return `① 铁钉<b>一半浸在蒸馏水里</b>，上半截露在空气中：铁钉同时接触<b>水和空气（氧气）</b>。`;
        case 1: return `② 铁钉全部浸在<b>煮沸过</b>的蒸馏水里，水面上加一层<b>植物油</b>：煮沸除去水中溶解的氧气，油层隔绝空气，铁钉<b>只接触水</b>。`;
        case 2: return `③ 铁钉放在<b>干燥</b>的试管里，底部放干燥剂，<b>塞紧</b>橡皮塞：铁钉<b>只接触干燥的空气</b>。`;
        case 3: return few ? `放置 ${d} 天后，①中的铁钉开始出现少量<b>红棕色</b>锈斑，水面附近最先出现；②③中的铁钉没有生锈。`
          : `放置 ${d} 天后，<b>只有①中的铁钉生锈</b>，而且<b>水面附近锈得最厉害</b>；②③中的铁钉没有生锈。`;
        case 4: return `①和②的区别只是有没有氧气：①生锈、②不生锈，说明铁生锈<b>需要氧气</b>。`;
        case 5: return `①和③的区别只是有没有水：①生锈、③不生锈，说明铁生锈<b>需要水</b>。`;
        case 6: return `结论：铁与<b>氧气、水同时接触</b>才会生锈。铁锈的主要成分是 Fe<sub>2</sub>O<sub>3</sub>·<i>x</i>H<sub>2</sub>O，红棕色，疏松多孔。`;
        default: return `防锈就是破坏生锈的条件：<b>隔绝氧气或水</b>。常用方法有保持干燥、涂油、刷漆、镀其他金属等。`;
      }
    },
    draw(g, P, s, k){
      const A = i => vis(s, k, i), a3 = A(3), a4 = A(4), a5 = A(5), a6 = A(6), a7 = A(7);
      T(g, 24, 38, "铁生锈的条件", { size: 27, fill: "main", weight: 600, halo: false });
      const R = rustAmt(P.days) * ease(sub(a3, 0.1, 0.9));
      const conds = ["水 + 空气", "只有水", "只有空气"];
      // 三支试管依次出现
      [0, 1, 2].forEach(i => {
        const t = A(i); if (t <= 0) return;
        const x = X[i], gg = S(g, "g", { opacity: easeOut(sub(t, 0, 0.35)) }), cid = uid("rt"); tubeShell(gg, x, cid);
        const inner = S(gg, "g", { "clip-path": `url(#${cid})` }), fillK = ease(sub(t, 0.25, 0.7)), dropK = ease(sub(t, 0.55, 0.95));
        const [n0, n1] = NAILS[i], dy = (1 - dropK) * -60;
        if (i === 0){
          const lv = lerp(TB, WL1, fillK); S(inner, "rect", { x: x - TW, y: lv, width: TW * 2, height: TB - lv + 4, fill: "liquid", opacity: 0.75 });
          nail(inner, x, n0 + dy, n1 + dy, dropK > 0 ? 1 : 0);
          S(inner, "line", { x1: x - TW, y1: lv, x2: x + TW, y2: lv, stroke: "main", "stroke-width": 1.6 });
          side(gg, x, 372, "蒸馏水", { opacity: sub(t, 0.6, 1) });
        } else if (i === 1){
          const lv = lerp(TB, WL2, fillK), oil = ease(sub(t, 0.75, 1));
          S(inner, "rect", { x: x - TW, y: lv, width: TW * 2, height: TB - lv + 4, fill: "liquid", opacity: 0.75 });
          nail(inner, x, n0 + dy, n1 + dy, dropK > 0 ? 1 : 0);
          if (oil > 0) S(inner, "rect", { x: x - TW, y: lerp(WL2, OIL_T, oil), width: TW * 2, height: (WL2 - OIL_T) * oil, fill: OIL, stroke: "ink", "stroke-width": 1.2 });
          side(gg, x, 202, "植物油", { opacity: sub(t, 0.8, 1) });
          side(gg, x, 330, "煮沸过的", { opacity: sub(t, 0.6, 1) }); T(gg, x + TW / 2 + 12, 352, "蒸馏水", { size: 17, opacity: sub(t, 0.6, 1) });
        } else {
          const dK = ease(sub(t, 0.2, 0.55));
          for (let j = 0; j < 14; j++){ const px = x - TW / 2 + 7 + (j * 13) % (TW - 12), py = TB - 8 - ((j * 7) % 4) * 9; if (py > TB - 6) continue;
            S(inner, "circle", { cx: px, cy: lerp(TT - 20, py, dK), r: 5, fill: DRY, stroke: "ink", "stroke-width": 1.1, opacity: dK }); }
          S(inner, "path", { d: `M${x - TW / 2} 366 Q${x - 15} 348 ${x} 358 Q${x + 15} 346 ${x + TW / 2} 362 L${x + TW / 2} 386 L${x - TW / 2} 386Z`, fill: COTTON, stroke: "ink", "stroke-width": 1.2, opacity: ease(sub(t, 0.45, 0.6)) });
          nail(inner, x, n0 + dy, n1 + dy, dropK > 0 ? 1 : 0);
          const st = ease(sub(t, 0.8, 1));
          if (st > 0) S(gg, "path", { d: `M${x - TW / 2 - 7} ${TT - 22 - (1 - st) * 30} L${x + TW / 2 + 7} ${TT - 22 - (1 - st) * 30} L${x + TW / 2 - 2} ${TT + 14 - (1 - st) * 30} L${x - TW / 2 + 2} ${TT + 14 - (1 - st) * 30}Z`, fill: "shade", stroke: "ink", "stroke-width": 2 });
          side(gg, x, 404, "干燥剂", { opacity: sub(t, 0.4, 1) });
          side(gg, x, 372, "棉花", { opacity: sub(t, 0.6, 1) });
          side(gg, x, TT, "塞紧", { opacity: sub(t, 0.85, 1), from: x + TW / 2 + 6 });
        }
        // 铁锈：只在①里，水面附近最多
        if (i === 0 && R > 0){
          const n = Math.round(6 + 34 * R);
          for (let j = 0; j < n; j++){
            const u = ((j * 0.618034) % 1), v = ((j * 0.414214 + 0.3) % 1), spread = 14 + 70 * Math.pow(u, 1.6);
            const yy = WL1 + (v < 0.5 ? -1 : 1) * spread * (v < 0.5 ? v * 2 : (v - 0.5) * 2) * (v < 0.5 ? 1.1 : 0.7);
            if (yy < n0 + 10 || yy > n1 - 14) continue;
            const near = Math.exp(-Math.abs(yy - WL1) / 22), rr = (1.3 + 3.7 * near) * (0.3 + R);
            S(inner, "ellipse", { cx: x + (j % 2 ? 1 : -1) * (5 + rr * 0.3), cy: yy, rx: rr, ry: rr * 1.3, fill: RUST, opacity: Math.min(1, 0.5 + near) });
          }
          S(inner, "rect", { x: x - 7, y: WL1 - 10 * (0.4 + R), width: 14, height: 20 * (0.4 + R), rx: 4, fill: RUST, opacity: 0.85 * Math.min(1, R * 2.2) });
        }
        outline(gg, x);
        if (i === 0) S(gg, "line", { x1: x - TW / 2 + 1, y1: WL1, x2: x + TW / 2 - 1, y2: WL1, stroke: "main", "stroke-width": 1.6 });
        T(gg, x, TT - (i === 2 ? 40 : 22), "①②③"[i], { size: 24, anchor: "middle", weight: 600, halo: false });
        T(gg, x, 458, conds[i], { size: 19, anchor: "middle", fill: "main", weight: 600, opacity: sub(t, 0.6, 1), halo: false });
      });
      // 第 4 步：结果
      if (a3 > 0){
        T(g, X[1], 84, `放置 ${P.days} 天后`, { size: 22, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0, 0.3), halo: false });
        [0, 1, 2].forEach(i => T(g, X[i], 488, i === 0 ? (P.days <= 2 ? "开始生锈" : "生锈") : "不生锈", { size: 20, anchor: "middle", weight: 600, fill: i === 0 ? "key" : "ok", opacity: sub(a3, 0.6 + i * 0.1, 0.9 + i * 0.03), halo: false }));
        const lo = sub(a3, 0.7, 1);
        if (lo > 0){ S(g, "line", { x1: 44, y1: WL1 + 18, x2: X[0] - 8, y2: WL1 + 2, stroke: "aux", "stroke-width": 1.4, opacity: lo });
          T(g, 40, WL1 + 40, "铁锈", { size: 17, anchor: "middle", fill: "key", opacity: lo }); }
        if (s === 3) pulse(g, [X[0], WL1], sub(k, 0.5, 1), "key", 16);
      }
      // 对比时把两支试管描成重点色
      const hl = (i, o) => { if (o > 0.001){ const gg = S(g, "g", { opacity: o }); outline(gg, X[i], "key", 4); } };
      if (a4 > 0 && s <= 4){ hl(0, a4); hl(1, a4); }
      if (a5 > 0 && s <= 5){ hl(0, a5); hl(2, a5); }
      // 右侧：对比得出的结论
      const PX = 646, PW = 960 - 22 - PX;
      const box = (y, h, t, head, l1, l2) => { if (t <= 0) return; const gg = S(g, "g", { opacity: sub(t, 0, 0.6) });
        S(gg, "rect", { x: PX, y, width: PW, height: h, rx: 10, fill: "soft" });
        T(gg, PX + 16, y + 32, head, { size: 20, weight: 600, halo: false });
        T(gg, PX + 16, y + 62, l1, { size: 17, halo: false });
        T(gg, PX + 16, y + 94, l2, { size: 22, weight: 600, fill: "key", halo: false, opacity: sub(t, 0.4, 1) }); };
      box(70, 110, a4, "对比 ① 和 ②", "② 隔绝了氧气，不生锈", "→ 铁生锈需要氧气");
      box(194, 110, a5, "对比 ① 和 ③", "③ 没有水，不生锈", "→ 铁生锈需要水");
      // 第 7 步：结论
      if (a6 > 0){ const o = sub(a6, 0.2, 0.8);
        T(g, 480, 566, "铁与氧气、水同时接触才会生锈", { size: 28, anchor: "middle", fill: "ok", weight: 600, opacity: o, halo: false });
        if (s === 6) pulse(g, [480, 556], sub(k, 0.5, 1), "ok", 30); }
      // 第 8 步：防锈方法
      if (a7 > 0){ const y0 = 318, gg = S(g, "g", { opacity: sub(a7, 0, 0.4) });
        S(gg, "rect", { x: PX, y: y0, width: PW, height: 204, rx: 10, fill: "soft" });
        S(gg, "rect", { x: PX, y: y0, width: 6, height: 204, fill: "ok" });
        T(gg, PX + 18, y0 + 32, "防锈：隔绝氧气或水", { size: 20, weight: 600, fill: "ok", halo: false });
        [["保持干燥", "菜刀用后擦干"], ["涂油", "自行车链条"], ["刷漆", "铁栏杆"], ["镀其他金属", "镀锌、镀铬"]].forEach(([m, e], j) => {
          const o = sub(a7, 0.2 + j * 0.15, 0.45 + j * 0.15), y = y0 + 68 + j * 37;
          S(gg, "circle", { cx: PX + 24, cy: y - 6, r: 4, fill: "ok", opacity: o });
          const t1 = T(gg, PX + 36, y, m, { size: 18, weight: 600, halo: false, opacity: o });
          T(gg, PX + 36 + t1.getComputedTextLength() + 10, y, "（如" + e + "）", { size: 16, fill: "aux", halo: false, opacity: o }); });
      }
    }
  };
})());
