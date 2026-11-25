/* 实验室制取氧气的步骤：加热高锰酸钾、排水法收集，按“查、装、定、点、收、离、熄”演示；可选一种错误操作看后果 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, pulse } = JY;

  /* ---------- 小工具 ---------- */
  const pathD = pts => "M" + pts.map(p => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L");
  function glass(g, pts, o = {}){
    const d = pathD(pts), w = o.w || 9;
    S(g, "path", { d, fill: "none", stroke: "ink", "stroke-width": w, "stroke-linejoin": "round", opacity: o.opacity });
    S(g, "path", { d, fill: "none", stroke: "bg", "stroke-width": w - 4.4, "stroke-linejoin": "round", opacity: o.opacity });
  }
  const plen = p => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L || 1; };
  function partial(pts, t){
    if (t >= 1) return pts; if (t <= 0) return [pts[0], pts[0]];
    let rem = plen(pts) * t; const out = [pts[0]];
    for (let i = 1; i < pts.length; i++){ const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (rem >= d){ out.push(pts[i]); rem -= d; } else { const f = rem / d; out.push([lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)]); break; } }
    return out;
  }
  function flame(g, x, y, h, w = 12){
    if (h <= 1) return;
    const pts = []; for (let j = 0; j <= 14; j++){ const a = Math.PI * j / 14, r = Math.sin(a); pts.push([x - w * Math.cos(a) * (0.5 + 0.5 * r), y - h * Math.pow(r, 0.8)]); }
    JY.poly(g, pts, { fill: "key", stroke: "none", opacity: 0.92 });
    JY.poly(g, pts.map(p => [x + (p[0] - x) * 0.45, y - (y - p[1]) * 0.5]), { fill: "obj", stroke: "none" });
  }
  function bubbles(g, x, yb, yt, t, a, n = 5, r0 = 4){
    if (a <= 0 || yb - yt < 6) return;
    for (let i = 0; i < n; i++){ const ph = (t * 2.2 + i / n) % 1, y = lerp(yb - 4, yt + 5, ph);
      S(g, "circle", { cx: x + 4 * Math.sin(ph * 7 + i * 2.1), cy: y, r: r0 + 2 * ph, fill: "bg", stroke: "ink", "stroke-width": 1.5, opacity: a * Math.min(1, ph / 0.12) }); }
  }
  function dots(g, x0, x1, y0, y1, color, seed = 0){
    if (y1 - y0 < 6) return;
    const n = Math.round((x1 - x0) * (y1 - y0) / 850);
    for (let j = 0; j < n; j++){ const u = (0.37 + (j + seed) * 0.7548777) % 1, v = (0.61 + (j + seed) * 0.5698403) % 1;
      S(g, "circle", { cx: x0 + 5 + (x1 - x0 - 10) * u, cy: y0 + 4 + (y1 - y0 - 8) * v, r: 2.2, fill: color, opacity: 0.85 }); }
  }

  /* ---------- 几何 ---------- */
  const TM = [330, 372], TL = 220, TR = 18, TILT = 6 * Math.PI / 180, LAMP = 160;
  const TWf = ang => { const u = [-Math.cos(ang), -Math.sin(ang)], v = [u[1], -u[0]]; return (lx, ly) => [TM[0] + u[0] * lx + v[0] * ly, TM[1] + u[1] * lx + v[1] * ly]; };
  const WS = 404, TXL = 400, TXR = 620, TBOT = 505;          // 水槽
  const BC = 530, BM = 452, BH = 242;                         // 集气瓶（倒立时）中心 x、瓶口 y、瓶高
  const UP = [672, TBOT - BH];                                // 取出后正放的位置（瓶口）
  const LIFT = 110;
  const piece2 = dy => [[420, 340 - dy], [440, 340 - dy], [440, 478 - dy], [516, 478 - dy], [516, 448 - dy]];
  function bottleShape(){       // 局部坐标：瓶口在原点，瓶身向 −y 伸出
    const hn = 34, hb = 42, nk = 20;
    return `M${-hn} 0 L${-hn} ${-nk} Q${-hb} ${-nk} ${-hb} ${-nk - 12} L${-hb} ${-BH + 10} Q${-hb} ${-BH} ${-hb + 10} ${-BH} L${hb - 10} ${-BH} Q${hb} ${-BH} ${hb} ${-BH + 10} L${hb} ${-nk - 12} Q${hb} ${-nk} ${hn} ${-nk} L${hn} 0`;
  }

  /* ---------- 状态：由错误类型、步、进度算出各部件 ---------- */
  function state(P, s, k){
    const E = P.error, v = i => vis(s, k, i);
    const st = {};
    st.tilt = TILT * ease(v(2));
    st.grip = s === 0 ? easeOut(sub(k, 0, 0.4)) : 0;
    // 酒精灯：点燃、预热时来回移动；熄灭
    const lit3 = v(3);
    st.flame = lit3 > 0 ? (s === 3 ? sub(k, 0, 0.15) : 1) : 0;
    st.lampX = LAMP + (s === 3 && k > 0.15 && k < 0.6 ? 60 * Math.sin(2 * Math.PI * 2 * (k - 0.15) / 0.45) : 0);
    st.preheat = s === 3 && k < 0.6;
    const offStep = E === "lampFirst" ? 5 : 6;                   // 哪一步熄灯
    const off = v(offStep), offT = offStep === 5 ? sub(off, 0.45, 0.7) : sub(off, 0, 0.6);
    st.cap = off > 0 ? offT : 0;
    if (st.cap > 0) st.flame *= 1 - sub(st.cap, 0.7, 1);
    // 集气瓶
    const early = E === "earlyCollect";
    st.bottle = early ? sub(v(3), 0.62, 0.85) : sub(v(4), 0, 0.25);
    st.air = early ? 0.3 * sub(v(3), 0.85, 1) : 0;                  // 先收进的空气（占瓶的比例）
    st.fill = early ? (s >= 4 ? lerp(0.3, 1, ease(sub(v(4), 0, 0.9))) : st.air) : ease(sub(v(4), 0.25, 0.95));
    st.move = ease(sub(v(5), 0, 0.42));                              // 取出、正放
    // 导管移出水面
    st.lift = E === "lampFirst" ? 0 : ease(sub(v(5), 0.5, 1)) * LIFT;
    // 倒吸
    st.suck = E === "lampFirst" ? (s === 5 ? 0.35 * sub(k, 0.7, 1) : s >= 6 ? lerp(0.35, 1, ease(sub(v(6), 0, 0.6))) : 0) : 0;
    st.crack = E === "lampFirst" ? sub(v(6), 0.6, 0.85) : 0;
    // 产生气体（导管里有气流、气泡）
    st.gas = (s === 3 ? sub(k, 0.6, 0.7) : s === 4 ? 1 : s === 5 ? 1 - sub(k, 0, 0.4) : 0);
    st.dense = s === 4;                                             // 连续均匀
    // 紫红色的水
    st.purple = E === "noCotton" ? (s === 3 ? 0.3 * sub(k, 0.7, 1) : s === 4 ? lerp(0.3, 1, sub(k, 0, 0.8)) : s > 4 ? 1 : 0) : 0;
    return st;
  }

  /* ---------- 右侧卡片 ---------- */
  const KX = 728, KW = 216;
  const ROWS = [["查", "检查装置气密性"], ["装", "装药品，塞棉花"], ["定", "固定，管口略向下"], ["点", "先预热再集中加热"], ["收", "气泡连续均匀再收集"], ["离", "先把导管移出水面"], ["熄", "再熄灭酒精灯"]];
  const WRONG = { noCotton: { 1: "装药品，没放棉花" }, earlyCollect: { 3: "刚有气泡就收集", 4: "收集到的氧气不纯" }, lampFirst: { 5: "导管还在水中", 6: "先熄灭了酒精灯" } };
  const RESULT = { none: ["操作规范", "收集到较纯净的氧气", "集气瓶正放在桌上"], noCotton: ["忘放棉花", "粉末进入导管", "水槽中的水变红"],
    earlyCollect: ["过早收集", "混有装置里的空气", "收集的氧气不纯"], lampFirst: ["先熄灯后移导管", "水倒吸入热的试管", "试管炸裂"] };
  function card(g, P, s, k){
    S(g, "rect", { x: KX, y: 64, width: KW, height: 456, rx: 12, fill: "soft", opacity: vis(s, k, 0) });
    ROWS.forEach(([ch, txt], i) => {
      const a = vis(s, k, i); if (a <= 0) return;
      const bad = WRONG[P.error] && WRONG[P.error][i], y = 100 + i * 42, cur = s === i, col = bad ? "key" : "main";
      const gg = S(g, "g", { opacity: easeOut(sub(a, 0, 0.4)) });
      S(gg, "circle", { cx: KX + 26, cy: y - 6, r: 15, fill: cur ? col : "bg", stroke: col, "stroke-width": 2 });
      T(gg, KX + 26, y, ch, { size: 18, anchor: "middle", weight: 600, fill: cur ? "bg" : col, halo: false });
      T(gg, KX + 50, y, bad || txt, { size: 17, fill: bad ? "key" : "ink", weight: cur || bad ? 600 : 400, halo: false });
    });
    const a7 = vis(s, k, 7);
    if (a7 > 0){
      const r = RESULT[P.error], ok = P.error === "none", gg = S(g, "g", { opacity: easeOut(a7) }), y0 = 400;
      S(gg, "rect", { x: KX + 10, y: y0, width: KW - 20, height: 108, rx: 10, fill: ok ? "okS" : "keyS", stroke: ok ? "ok" : "key", "stroke-width": 2 });
      T(gg, KX + KW / 2, y0 + 34, r[0], { size: ok ? 24 : 22, anchor: "middle", weight: 600, fill: ok ? "ok" : "key", halo: false });
      T(gg, KX + KW / 2, y0 + 66, r[1], { size: 17, anchor: "middle", halo: false });
      T(gg, KX + KW / 2, y0 + 92, r[2], { size: 17, anchor: "middle", halo: false });
    }
  }

  /* ---------- 方程式 ---------- */
  function equation(g, cx, y, op){
    if (op <= 0) return;
    const gg = S(g, "g", { opacity: op }); let x = 0;
    const word = t => { const e = T(gg, x, y, t, { size: 27, weight: 600, halo: false }); x += e.getComputedTextLength(); };
    const plus = () => { x += 11; const e = T(gg, x, y, "+", { size: 27, halo: false }); x += e.getComputedTextLength() + 11; };
    word("2KMnO_{4}"); x += 10;
    S(gg, "line", { x1: x, y1: y - 12, x2: x + 56, y2: y - 12, stroke: "ink", "stroke-width": 2.2 });
    S(gg, "line", { x1: x, y1: y - 5, x2: x + 56, y2: y - 5, stroke: "ink", "stroke-width": 2.2 });
    T(gg, x + 28, y - 20, "△", { size: 18, anchor: "middle", halo: false }); x += 66;
    word("K_{2}MnO_{4}"); plus(); word("MnO_{2}"); plus(); word("O_{2}↑");
    gg.setAttribute("transform", `translate(${(cx - x / 2).toFixed(1)},0)`);
  }

  return {
    id: "chem-o2-prepare", subject: "化学", module: "气体的制取", title: "实验室制取氧气的步骤",
    desc: "加热高锰酸钾、排水法收集氧气，按“查、装、定、点、收、离、熄”七步演示操作并说明理由；可选一种错误操作（忘放棉花、刚有气泡就收集、先熄灯后移导管）演示后果。讲高锰酸钾制氧气的步骤、注意事项和错误操作分析时用。",
    kps: ["高锰酸钾制取氧气的步骤", "实验操作的注意事项及原因", "排水法收集氧气", "错误操作的后果分析", "2KMnO₄ ═△═ K₂MnO₄ + MnO₂ + O₂↑"],
    params: [
      { key: "error", label: "错误操作", values: ["none", "noCotton", "earlyCollect", "lampFirst"], names: ["无（规范操作）", "忘放棉花", "刚有气泡就收集", "先熄灯后移导管"] } ],
    presets: [
      { name: "规范操作", p: { error: "none" } },
      { name: "错误：忘放棉花", p: { error: "noCotton" } },
      { name: "错误：刚有气泡就收集", p: { error: "earlyCollect" } },
      { name: "错误：先熄灯后移导管", p: { error: "lampFirst" } } ],
    stepNames: ["查：检查气密性", "装：装药品", "定：固定试管", "点：点燃加热", "收：收集氧气", "离：先移导管", "熄：后熄灯", "小结"],
    dur: [1500, 1400, 1400, 2400, 2600, 2400, 2000, 1300],
    caption(P, s){
      const E = P.error;
      switch (s){
        case 0: return `<b>查</b>：先检查装置的气密性。导管一端浸入水中，用手紧握试管，导管口有气泡冒出，说明不漏气。`;
        case 1: return E === "noCotton" ? `<b>装</b>：装入高锰酸钾，但<b>忘了在试管口放一团棉花</b>。看看加热后会怎样。`
          : `<b>装</b>：把高锰酸钾装入试管底部，试管口放一团<b>棉花</b>，防止加热时粉末进入导管。`;
        case 2: return `<b>定</b>：铁夹夹在离试管口约 1/3 处，<b>试管口略向下倾斜</b>，防止冷凝水回流到热的试管底部，使试管炸裂。`;
        case 3: return E === "earlyCollect" ? `<b>点</b>：先预热，再集中加热。导管口<b>刚有气泡冒出就开始收集</b>，而这时冒出的是装置里的空气。`
          : E === "noCotton" ? `<b>点</b>：先预热，再对准药品集中加热。没有棉花挡着，<b>高锰酸钾粉末随气流进入导管</b>。`
          : `<b>点</b>：点燃酒精灯，先<b>预热</b>，再对准药品集中加热。刚冒出的气泡是装置里的空气，先不收集。`;
        case 4: return E === "earlyCollect" ? `<b>收</b>：瓶里先收进了一部分空气，后面才是氧气，<b>收集到的氧气不纯</b>。`
          : E === "noCotton" ? `<b>收</b>：气泡连续均匀时收集氧气。粉末进入水槽，<b>水槽中的水变成了紫红色</b>。`
          : `<b>收</b>：等气泡<b>连续均匀</b>冒出时开始收集。氧气把瓶中的水排出，瓶口有大气泡冒出时就集满了。`;
        case 5: return E === "lampFirst" ? `取出集气瓶后，<b>先熄灭了酒精灯</b>，导管还在水里。试管内气体冷却，压强减小，水开始沿导管倒流。`
          : `<b>离</b>：在水下盖好玻璃片，取出集气瓶<b>正放</b>在桌上；然后<b>先把导管移出水面</b>。`;
        case 6: return E === "lampFirst" ? `水被大气压压进导管，<b>倒吸进热的试管，使试管炸裂</b>。所以一定要先移导管、后熄灯。`
          : `<b>熄</b>：最后用灯帽盖灭酒精灯。先移导管后熄灯，是为了<b>防止水槽中的水倒吸</b>，炸裂热的试管。`;
        default: return E === "none" ? `七个步骤：<b>查、装、定、点、收、离、熄</b>（谐音“茶庄定点收利息”）。每一步的先后都有道理。`
          : E === "noCotton" ? `<b>忘放棉花的后果</b>：高锰酸钾粉末进入导管，水槽中的水变红。所以试管口要放一团棉花。`
          : E === "earlyCollect" ? `<b>过早收集的后果</b>：收集到的氧气混有空气，不纯。要等气泡连续均匀冒出时再收集。`
          : `<b>先熄灯后移导管的后果</b>：水倒吸入热的试管，使试管炸裂。一定要先移导管、后熄灯。`;
      }
    },
    draw(g, P, s, k){
      T(g, 24, 38, "实验室制取氧气的步骤", { size: 27, fill: "main", weight: 600, halo: false });
      const st = state(P, s, k), TW = TWf(st.tilt), E = P.error;
      const v = i => vis(s, k, i);
      const tt = s + k * 2.5;                                          // 动画时间
      card(g, P, s, k);

      // 水槽和水
      S(g, "rect", { x: TXL, y: WS, width: TXR - TXL, height: TBOT - WS, fill: "liquid" });
      if (st.purple > 0) S(g, "rect", { x: TXL, y: WS, width: TXR - TXL, height: TBOT - WS, fill: "alt", opacity: 0.32 * st.purple });

      // 铁架台（定）
      const a2 = v(2);
      if (a2 > 0){
        const gg = S(g, "g", { opacity: easeOut(a2) }), cl = TWf(TILT)(TL / 3, -TR - 4);
        S(gg, "rect", { x: 24, y: TBOT, width: 190, height: 10, rx: 2, fill: "aux", stroke: "ink", "stroke-width": 1.6 });
        S(gg, "line", { x1: 44, y1: 150, x2: 44, y2: TBOT, stroke: "ink", "stroke-width": 4.5, "stroke-linecap": "round" });
        S(gg, "line", { x1: 44, y1: cl[1] - 2, x2: cl[0], y2: cl[1] - 2, stroke: "ink", "stroke-width": 4 });
        S(gg, "rect", { x: 38, y: cl[1] - 9, width: 14, height: 14, fill: "aux", stroke: "ink", "stroke-width": 1.6 });
        // 酒精灯
        const lx = st.lampX;
        S(gg, "path", { d: `M${lx - 40} ${TBOT} L${lx - 34} 448 Q${lx} 432 ${lx + 34} 448 L${lx + 40} ${TBOT} Z`, fill: "mainS", stroke: "ink", "stroke-width": 2.2, "stroke-linejoin": "round" });
        S(gg, "rect", { x: lx - 8, y: 426, width: 16, height: 12, fill: "soft", stroke: "ink", "stroke-width": 1.6 });
        S(gg, "line", { x1: lx, y1: 426, x2: lx, y2: 418, stroke: "ink", "stroke-width": 2.4 });
        T(gg, lx + 48, 490, "酒精灯", { size: 17, fill: "aux" });
      }

      // 试管
      const R = TR, out = [TW(0, -R), TW(TL - R, -R)];
      for (let j = 1; j < 18; j++){ const f = -Math.PI / 2 + Math.PI * j / 18; out.push(TW(TL - R + R * Math.cos(f), R * Math.sin(f))); }
      out.push(TW(TL - R, R), TW(0, R));
      JY.poly(g, out, { fill: "bg", stroke: "none" });
      const a1 = v(1);
      if (a1 > 0){
        // 高锰酸钾（暗紫色粉末）
        const Rr = R - 1.6, f0 = Math.asin(0.3 * R / Rr), pw = [TW(TL - 84, R - 1.5), TW(TL - 64, R * 0.3)];
        for (let j = 0; j <= 10; j++){ const f = f0 + (Math.PI / 2 - f0) * j / 10; pw.push(TW(TL - R + Rr * Math.cos(f), Rr * Math.sin(f))); }
        JY.poly(g, pw, { fill: "alt", stroke: "none", opacity: easeOut(sub(a1, 0, 0.5)) });
      }
      // 倒吸进来的水（在管口一端）
      if (st.suck >= 1 || st.crack > 0){
        const w = sub(v(6), 0.45, 0.75), pts = [TW(24, R - 1), TW(24, R * (1 - 0.9 * w)), TW(24 + 70 * w, R * 0.4), TW(24 + 90 * w, R - 1)];
        JY.poly(g, pts, { fill: "liquid", stroke: "main", width: 1.4 });
      }
      JY.poly(g, out, { close: false, stroke: "ink", width: 2.6 });
      if (st.crack > 0){
        const cg = S(g, "g", { opacity: st.crack });
        [[60, -R], [86, -R], [74, R]].forEach(([lx, ly], i) => { const sg = ly < 0 ? 1 : -1, pts = [TW(lx, ly), TW(lx + 6, ly + sg * 6), TW(lx - 2, ly + sg * 11), TW(lx + 7, ly + sg * 17)];
          JY.poly(cg, pts, { close: false, stroke: "key", width: 2.4 }); });
        const p = TW(70, R + 34); T(cg, p[0] + 20, p[1], "试管炸裂", { size: 20, anchor: "middle", fill: "key", weight: 600 });
      }
      // 棉花
      if (a1 > 0){
        const o = sub(a1, 0.4, 0.9);
        if (E !== "noCotton") [[34, -6], [42, 5], [30, 6], [47, -4]].forEach(([lx, ly]) => { const p = TW(lx, ly); S(g, "circle", { cx: p[0], cy: p[1], r: 7.5, fill: "bg", stroke: "aux", "stroke-width": 1.4, opacity: o }); });
        else { const p = TW(40, 0); S(g, "circle", { cx: p[0], cy: p[1], r: 15, fill: "none", stroke: "key", "stroke-width": 2, "stroke-dasharray": "4 4", opacity: o }); }
        const lo = sub(a1, 0.5, 1), q1 = TW(TL - 62, -R - 16), q2 = TW(40, -R - 16);
        T(g, q1[0], q1[1], "高锰酸钾", { size: 17, anchor: "middle", fill: "alt", weight: 600, opacity: lo });
        T(g, q2[0], q2[1], E === "noCotton" ? "没放棉花" : "棉花", { size: 17, anchor: "middle", fill: E === "noCotton" ? "key" : "aux", weight: E === "noCotton" ? 600 : 400, opacity: lo });
      }
      // 夹子
      if (a2 > 0) [-1, 1].forEach(sg => { const p = TW(TL / 3, sg * (R + 4)); S(g, "rect", { x: p[0] - 8, y: p[1] - 3.5, width: 16, height: 7, rx: 2, fill: "aux", stroke: "ink", "stroke-width": 1.4, opacity: easeOut(a2) }); });

      // 导管：试管内一段 + 胶皮管 + 水槽里的一段
      const p1 = [TW(26, 0), TW(-30, 0), [376, TW(-30, 0)[1]], [376, 340], [394, 340]], p2 = piece2(st.lift);
      glass(g, p1);
      S(g, "path", { d: `M392 340 C410 340 404 ${340 - st.lift} 422 ${340 - st.lift}`, fill: "none", stroke: "ink", "stroke-width": 13 });
      S(g, "path", { d: `M392 340 C410 340 404 ${340 - st.lift} 422 ${340 - st.lift}`, fill: "none", stroke: "shade", "stroke-width": 8.6 });
      glass(g, p2);
      JY.poly(g, [TW(-12, -R - 4), TW(22, -R + 1), TW(22, R - 1), TW(-12, R + 4)], { fill: "shade", stroke: "ink", width: 2 });
      S(g, "line", { x1: TW(-12, 0)[0], y1: TW(-12, 0)[1], x2: TW(22, 0)[0], y2: TW(22, 0)[1], stroke: "bg", "stroke-width": 4.6 });
      const full = [...p1, ...p2];
      // 管内的水：导管口在水下时，管口那一小段有水
      if (st.suck > 0){
        const rev = full.slice().reverse(), wp = partial(rev, st.suck);
        S(g, "path", { d: pathD(wp), fill: "none", stroke: "main", "stroke-width": 4.6, "stroke-linejoin": "round" });
        if (s === 5) T(g, 470, 300, "水倒流", { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: sub(k, 0.75, 1) });
        if (s >= 6) T(g, 470, 300, "水倒吸", { size: 19, anchor: "middle", fill: "key", weight: 600 });
      }
      // 气流、粉末
      if (st.gas > 0){
        S(g, "path", { d: pathD(full), fill: "none", stroke: "ok", "stroke-width": 3, "stroke-dasharray": "6 12", "stroke-dashoffset": (-tt * 90).toFixed(1), opacity: st.gas * 0.9, "stroke-linecap": "round" });
        if (E === "noCotton") S(g, "path", { d: pathD(full), fill: "none", stroke: "alt", "stroke-width": 4.4, "stroke-dasharray": "1 23", "stroke-dashoffset": (-tt * 70).toFixed(1), opacity: st.gas, "stroke-linecap": "round" });
      }

      // 集气瓶
      if (st.bottle > 0){
        const t = st.move, cx = lerp(BC + 90 * (1 - st.bottle), UP[0], t), my = lerp(BM, UP[1], t) - 70 * Math.sin(Math.PI * t), rot = 180 * t;
        const bg = S(g, "g", { opacity: easeOut(st.bottle), transform: `translate(${cx.toFixed(1)},${my.toFixed(1)}) rotate(${rot.toFixed(1)})` });
        const d = bottleShape(), id = JY.uid("btl"), cp = S(S(bg, "defs", {}), "clipPath", { id }); S(cp, "path", { d: d + " Z" });
        const wl = -BH + (BH - 4) * st.fill;                            // 局部坐标里的水面（气体在上）
        S(bg, "rect", { x: -50, y: -BH - 2, width: 100, height: BH + 4, fill: "liquid", "clip-path": `url(#${id})` });
        if (st.purple > 0) S(bg, "rect", { x: -50, y: -BH - 2, width: 100, height: BH + 4, fill: "alt", opacity: 0.32 * st.purple, "clip-path": `url(#${id})` });
        if (st.fill > 0){
          S(bg, "rect", { x: -50, y: -BH - 2, width: 100, height: wl + BH + 2, fill: t > 0 ? "okS" : "okS", "clip-path": `url(#${id})` });
          if (t > 0) S(bg, "rect", { x: -50, y: wl - 1, width: 100, height: -wl + 2, fill: "okS", opacity: t, "clip-path": `url(#${id})` });
          const airH = st.air * (BH - 4);
          if (airH > 0 && t < 1){ const ag = S(bg, "g", { opacity: 1 - t }); S(ag, "rect", { x: -50, y: -BH - 2, width: 100, height: airH + 2, fill: "soft", "clip-path": `url(#${id})` }); dots(ag, -42, 42, -BH, -BH + airH, "aux", 5); }
          dots(bg, -42, 42, -BH + airH * (1 - t), t > 0 ? -4 : wl, "ok", 1);
          if (airH > 0 && t > 0){ const mg = S(bg, "g", { opacity: t }); for (let j = 0; j < 14; j++){ const u = (0.13 + j * 0.618) % 1, w = (0.71 + j * 0.414) % 1; S(mg, "circle", { cx: -36 + 72 * u, cy: -BH + 8 + (BH - 20) * w, r: 2.4, fill: "aux" }); } }
        }
        S(bg, "path", { d, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
        if (st.move > 0 || v(5) > 0) S(bg, "rect", { x: -44, y: 1, width: 88, height: 6, rx: 1.5, fill: "soft", stroke: "ink", "stroke-width": 1.6, opacity: sub(v(5), 0, 0.15) });
        // 瓶上的字（不旋转，写在瓶的中部）
        const midY = t >= 1 ? UP[1] + BH * 0.55 : my - BH * 0.55;
        if (st.fill > 0.35) T(g, cx, midY, "O_{2}", { size: 20, anchor: "middle", fill: "ok", weight: 600, opacity: easeOut(st.bottle) });
        if (E === "earlyCollect" && st.air > 0.1 && t <= 0) T(g, cx, my - BH + 34, "空气", { size: 17, anchor: "middle", fill: "aux", weight: 600, opacity: sub(st.air, 0.1, 0.3) });
        if (E === "earlyCollect" && t >= 1) T(g, UP[0] - 2, UP[1] + BH + 26, "混有空气", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: sub(v(5), 0.42, 0.6) });
        if (t >= 1) T(g, UP[0], UP[1] - 22, "正放", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(v(5), 0.42, 0.55) });
      }
      // 气泡
      if (s === 0) bubbles(g, 516, 448, WS, tt, sub(k, 0.35, 0.5), 5);
      if (st.gas > 0 && st.lift < 30){
        const inB = st.bottle >= 1 && st.move <= 0, top = inB ? BM - BH + (BH - 4) * st.fill : WS;
        if (s === 3 || (s === 4 && inB)) bubbles(g, 516, 448, top, s === 3 ? tt * 0.6 : tt, st.gas, st.dense ? 6 : 2);
        if (s === 4 && st.fill > 0.92 && inB) for (let j = 0; j < 3; j++){ const ph = (tt * 0.9 + j / 3) % 1; S(g, "circle", { cx: BC + 52 + 4 * Math.sin(ph * 6), cy: lerp(BM - 2, WS + 8, ph), r: 7 + 3 * ph, fill: "bg", stroke: "ink", "stroke-width": 1.5, opacity: sub(st.fill, 0.92, 1) * Math.min(1, ph / 0.1) }); }
      }
      // 水槽轮廓（压在瓶子上面一点也无妨）
      S(g, "path", { d: `M${TXL - 8} 380 L${TXL} 388 L${TXL} ${TBOT} L${TXR} ${TBOT} L${TXR} 388 L${TXR + 8} 380`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round", "stroke-linecap": "round" });
      S(g, "line", { x1: TXL, y1: WS, x2: TXR, y2: WS, stroke: "main", "stroke-width": 1.6 });

      // 灯焰与灯帽
      if (st.flame > 0) flame(g, st.lampX, 420, 64 * st.flame * (0.93 + 0.07 * Math.sin(tt * 40)));
      if (st.cap > 0){
        const y = lerp(360, 414, ease(st.cap)), lx = st.lampX;
        S(g, "path", { d: `M${lx - 13} ${y + 24} L${lx - 13} ${y + 6} Q${lx} ${y - 6} ${lx + 13} ${y + 6} L${lx + 13} ${y + 24} Z`, fill: "aux", stroke: "ink", "stroke-width": 1.8, "stroke-linejoin": "round" });
        if (s === (E === "lampFirst" ? 5 : 6)) T(g, lx + 26, 414, "灯帽盖灭", { size: 18, fill: E === "lampFirst" ? "key" : "ink", weight: 600, opacity: sub(st.cap, 0.6, 1) });
      }

      // 手（查气密性）
      if (st.grip > 0){
        const hx = 210, hy = TM[1], gg = S(g, "g", { opacity: st.grip, transform: `translate(0,${(40 * (1 - st.grip)).toFixed(1)})` });
        S(gg, "path", { d: `M${hx - 46} ${hy + 22} Q${hx - 50} ${hy + 60} ${hx - 30} ${hy + 80} L${hx - 40} 520 L${hx + 36} 520 L${hx + 34} ${hy + 80} Q${hx + 56} ${hy + 58} ${hx + 48} ${hy + 22} Z`, fill: "obj", stroke: "ink", "stroke-width": 2 });
        [0, 1, 2, 3].forEach(i => S(gg, "rect", { x: hx - 44 + i * 23, y: hy - 30, width: 22, height: 62 - (i === 0 || i === 3 ? 6 : 0), rx: 11, fill: "obj", stroke: "ink", "stroke-width": 2 }));
        T(g, hx, hy - 46, "手握试管", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: st.grip });
        T(g, 510, 534, "导管口有气泡冒出", { size: 18, anchor: "middle", fill: "ok", weight: 600, opacity: sub(k, 0.45, 0.7) });
      }

      // 点：预热 / 集中加热；收集时机
      if (s === 3){
        T(g, st.lampX + 46, 450, st.preheat ? "预热" : "集中加热", { size: 19, fill: "key", weight: 600, opacity: sub(k, 0.1, 0.25) });
        if (k > 0.6) T(g, 510, 534, E === "earlyCollect" ? "刚有气泡就收集 ✗" : "刚冒出的是空气，先不收集", { size: 18, anchor: "middle", fill: E === "earlyCollect" ? "key" : "ok", weight: 600, opacity: sub(k, 0.62, 0.75) });
      }
      if (s === 4 && E !== "earlyCollect") T(g, 510, 534, "气泡连续均匀，开始收集", { size: 18, anchor: "middle", fill: "ok", weight: 600, opacity: sub(k, 0, 0.2) * (1 - sub(k, 0.85, 1)) });
      if (s === 2) { const p = TM; T(g, p[0] - 10, p[1] + 52, "试管口略向下倾斜", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(k, 0.5, 1) }); }
      if (s === 5 && E !== "lampFirst") T(g, 470, 210, "导管移出水面", { size: 18, anchor: "middle", fill: "ok", weight: 600, opacity: sub(k, 0.8, 1) });
      if (E === "noCotton" && s >= 4) T(g, TXR - 10, TBOT - 12, "水变红", { size: 18, anchor: "end", fill: "key", weight: 600, opacity: s === 4 ? sub(k, 0.6, 0.9) : 1 });

      // 小结：标出后果的位置
      const a7 = v(7);
      if (a7 > 0 && s === 7){
        const at = E === "noCotton" ? [500, 460] : E === "earlyCollect" ? [UP[0], UP[1] + 50] : E === "lampFirst" ? TW(78, 0) : [UP[0], UP[1] + 120];
        pulse(g, at, a7, E === "none" ? "ok" : "key", 24);
      }
      // 方程式
      equation(g, 360, 568, easeOut(v(3)));
    }
  };
})());
