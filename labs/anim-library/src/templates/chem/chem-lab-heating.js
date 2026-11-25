/* 给物质加热：酒精灯火焰 → 火柴梗实验 → 试管夹 → 装药与倾斜角度 → 预热 → 外焰加热 → 灯帽盖灭 */
JY.register((() => {
  const { S, T, ease, clamp, lerp, vis, sub, geo, seg, poly, angleMark, pulse, arrow } = JY;
  const LX = 220, TABLE = 560, WICK = 441, FH = 150, FW = 84;           // 酒精灯位置、桌面、灯芯顶端、火焰高和宽
  const TL = 215, TR = 16, RI = TR - 2.6, XC = TL - (TL + TR) / 3;       // 试管：管底圆心到管口的长、外半径、内半径、试管夹位置（距管口 1/3）
  const ST = [430, 175];                                                  // 不在火焰上时试管夹的位置
  const AMT = { "1/6": 1 / 6, "1/5": 1 / 5, "1/4": 1 / 4, "1/3": 1 / 3, "1/2": 1 / 2 };
  const CARD = { x: 598, y: 64, w: 338 };
  // 火焰三层的颜色（表现火焰本身的颜色，两种外观下都加 ink 描边）
  const FLAME = [["#F3A43B", 1, 1], ["#F9D86A", 0.62, 0.62], ["#A8D2F0", 0.3, 0.38]];

  const U = a => [Math.cos(geo.rad(a)), Math.sin(geo.rad(a))];
  /* 试管的位置：C 是试管夹夹住的点，a 是管底→管口方向（屏幕角，度）。返回局部坐标（沿管轴 x、垂直 y）到舞台坐标的变换 */
  function frame(C, a){ const u = U(a), v = [-u[1], u[0]], B = geo.sub(C, geo.mul(u, XC));
    return { u, v, B, C, W: (x, y) => [B[0] + u[0] * x + v[0] * y, B[1] + u[1] * x + v[1] * y] }; }
  function tubeLocal(r, closed){ const pts = [[TL, r], [0, r]];
    for (let i = 1; i < 18; i++){ const t = Math.PI / 2 + Math.PI * i / 18; pts.push([r * Math.cos(t), r * Math.sin(t)]); }
    pts.push([0, -r], [TL, -r]); return pts; }
  const INNER = tubeLocal(RI, true), OUTER = tubeLocal(TR, false);
  function clipHalf(pts, f){ const out = [];
    for (let i = 0; i < pts.length; i++){ const p = pts[i], q = pts[(i + 1) % pts.length], fp = f(p), fq = f(q);
      if (fp >= 0) out.push(p); if ((fp >= 0) !== (fq >= 0)){ const t = fp / (fp - fq); out.push(geo.lerp(p, q, t)); } }
    return out; }
  const areaOf = pts => pts.length < 3 ? 0 : geo.area(pts);
  /* 液体：液面水平，面积占试管内部的 frac */
  function liquidPoly(F, frac){
    const inner = INNER.map(p => F.W(p[0], p[1])), total = areaOf(inner), ys = inner.map(p => p[1]);
    let lo = Math.min(...ys), hi = Math.max(...ys);
    for (let i = 0; i < 40; i++){ const m = (lo + hi) / 2; areaOf(clipHalf(inner, p => p[1] - m)) > frac * total ? lo = m : hi = m; }
    const lev = (lo + hi) / 2; return { pts: clipHalf(inner, p => p[1] - lev), lev };
  }
  /* 火焰：t（0 底 → 1 顶）处的半宽 */
  const hw = (t, w) => t < 0 || t > 1 ? 0 : w / 2 * Math.sin(Math.PI * (0.12 + 0.88 * Math.pow(t, 0.6)));
  function flamePts(cx, base, h, w){ const L = [], R = [];
    for (let i = 0; i <= 24; i++){ const t = i / 24, x = hw(t, w); L.push([cx - x, base - h * t]); R.unshift([cx + x, base - h * t]); }
    return [...L, ...R]; }
  function drawFlame(g, sc, op){
    if (sc <= 0.01) return;
    FLAME.forEach(([c, kh, kw]) => poly(g, flamePts(LX, WICK, FH * kh * sc, FW * kw * Math.sqrt(sc)), { fill: c, stroke: "ink", width: 1.2, opacity: op }));
  }
  const layerHW = (y, i) => { const h = FH * FLAME[i][1], w = FW * FLAME[i][2]; return hw((WICK - y) / h, w); };

  function drawLamp(g){
    const L = LX;
    const body = `M${L - 80} ${TABLE} L${L + 80} ${TABLE} C${L + 94} ${TABLE - 42} ${L + 62} ${TABLE - 80} ${L + 24} ${TABLE - 84} L${L + 24} ${TABLE - 98} L${L - 24} ${TABLE - 98} L${L - 24} ${TABLE - 84} C${L - 62} ${TABLE - 80} ${L - 94} ${TABLE - 42} ${L - 80} ${TABLE} Z`;
    S(g, "path", { d: body, fill: "soft", stroke: "none" });
    const id = JY.uid("lamp"), cp = S(S(g, "defs", {}), "clipPath", { id }); S(cp, "path", { d: body });
    S(g, "rect", { x: L - 100, y: TABLE - 58, width: 200, height: 60, fill: "liquid", "clip-path": `url(#${id})` });
    S(g, "line", { x1: L, y1: WICK + 12, x2: L + 3, y2: TABLE - 8, stroke: "aux", "stroke-width": 3 });          // 灯芯
    S(g, "path", { d: body, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
    S(g, "rect", { x: L - 9, y: WICK + 9, width: 18, height: TABLE - 98 - WICK - 9, fill: "shade", stroke: "ink", "stroke-width": 1.6 }); // 瓷套管
    S(g, "rect", { x: L - 4, y: WICK, width: 8, height: 10, fill: "aux", stroke: "ink", "stroke-width": 1.2 });
  }
  function drawCap(g, x, yb, op){   // 灯帽：yb 是帽口（下沿）的位置
    S(g, "path", { d: `M${x - 30} ${yb} L${x - 27} ${yb - 30} Q${x - 24} ${yb - 50} ${x} ${yb - 50} Q${x + 24} ${yb - 50} ${x + 27} ${yb - 30} L${x + 30} ${yb} Z`,
      fill: "shade", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round", opacity: op });
  }
  function drawTube(g, F, o){
    const inner = INNER.map(p => F.W(p[0], p[1]));
    poly(g, inner, { fill: "bg", stroke: "none", opacity: 0.55 });
    if (o.liquid) poly(g, o.liquid, { fill: "liquid", stroke: "none" });
    if (o.liquidLine) seg(g, o.liquidLine[0], o.liquidLine[1], { color: "main", width: 2 });
    if (o.solid && o.solid.op > 0) o.solid.parts.forEach(p => poly(g, p.pts, { fill: "obj", stroke: "ink", width: 1.4, opacity: o.solid.op * p.op }));
    poly(g, OUTER.map(p => F.W(p[0], p[1])), { close: false, stroke: "ink", width: 2.6 });
    seg(g, F.W(TL, TR), F.W(TL + 2, TR + 4), { width: 2.6 }); seg(g, F.W(TL, -TR), F.W(TL + 2, -TR - 4), { width: 2.6 });
  }
  function drawHolder(g, F, x, op){   // 试管夹：夹在局部坐标 x 处，手柄垂直管轴伸出
    const j0 = F.W(x - 6, -TR - 5), j1 = F.W(x + 6, -TR - 5), j2 = F.W(x + 6, TR + 5), j3 = F.W(x - 6, TR + 5);
    const h0 = F.W(x - 6, TR + 2), h1 = F.W(x + 6, TR + 2), h2 = F.W(x + 5, TR + 125), h3 = F.W(x - 5, TR + 125);
    poly(g, [h0, h1, h2, h3], { fill: "obj", stroke: "ink", width: 2, opacity: op });
    poly(g, [j0, j1, j2, j3], { fill: "none", stroke: "ink", width: 2.4, opacity: op });
  }
  // 文字自动换行（逐字量宽度）
  function wrap(g, x, y, str, maxW, o){
    const toks = String(str).match(/[A-Za-z0-9./°]+|./g) || [], lines = []; let cur = "";
    const meas = s => { const t = T(g, -999, -999, s, { size: o.size, halo: false }); let w = 0; try { w = t.getComputedTextLength(); } catch (e){} t.remove(); return w || s.length * o.size; };
    toks.forEach(tk => { const nx = cur + tk; if (cur && meas(nx) > maxW && !/^[，。；、：）]$/.test(tk)){ lines.push(cur); cur = tk; } else cur = nx; });
    if (cur) lines.push(cur);
    lines.forEach((l, i) => T(g, x, y + i * o.lh, l, { size: o.size, fill: o.fill, weight: o.weight, opacity: o.opacity, halo: false }));
    return lines.length;
  }
  const amtOf = P => AMT[P.amount || "1/4"];
  function notes(P){
    return ["火焰分为外焰、内焰、焰心", "外焰温度最高，用外焰加热", "试管夹从试管底部往上套，夹在距管口约 1/3 处",
      P.target === "liquid" ? "液体不超过试管容积的 1/3；试管与桌面约成 45°，管口不对着自己或他人" : "固体平铺在试管底部；管口略向下倾斜，防止冷凝水倒流使试管炸裂",
      "先预热，使试管均匀受热", "再用外焰对准药品部位加热", "用灯帽盖灭，不能用嘴吹灭"];
  }
  // 试管各时刻的位置
  function workC(P){
    if (P.target === "liquid"){ const u = U(-45), B = [LX, 330 - TR]; return geo.add(B, geo.mul(u, XC)); }
    const u = U(10), v = [-u[1], u[0]], B = geo.sub(geo.sub([LX, 316], geo.mul(u, 24)), geo.mul(v, TR)); return geo.add(B, geo.mul(u, XC));
  }
  const tiltA = P => P.target === "liquid" ? -45 : 10;

  return {
    id: "chem-lab-heating", subject: "化学", module: "实验基本操作", title: "给物质加热",
    desc: "用酒精灯给试管里的液体或固体加热：火焰三层与火柴梗实验、试管夹的夹法、液体量与 45° 角或管口略向下、预热后外焰加热、灯帽盖灭。讲“给物质加热”的操作要点和原因时选它。",
    kps: ["酒精灯的使用（外焰温度最高）", "给试管里的液体加热", "给试管里的固体加热（试管口略向下倾斜）", "试管夹的使用", "实验操作要点及原因"],
    params: [
      { key: "target", label: "加热对象", values: ["liquid", "solid"], names: ["试管里的液体", "试管里的固体"] },
      { key: "amount", label: "液体占试管容积", values: ["1/6", "1/5", "1/4", "1/3", "1/2"], names: ["约 1/6", "约 1/5", "约 1/4", "1/3", "1/2"], optional: true } ],
    presets: [
      { name: "加热试管里的液体", p: { target: "liquid", amount: "1/4" } },
      { name: "加热试管里的固体", p: { target: "solid" } },
      { name: "液体最多（1/3）", p: { target: "liquid", amount: "1/3" } },
      { name: "液体较少（约 1/6）", p: { target: "liquid", amount: "1/6" } },
      { name: "填错的例子（液体占 1/2）", p: { target: "liquid", amount: "1/2" }, bad: true } ],
    validate(P){
      if (P.target === "liquid" && amtOf(P) > 1 / 3 + 1e-9) return `液体占试管容积的 ${P.amount}，超过了 1/3，加热沸腾时容易溅出伤人。请把 amount 改成 "1/3" 或更少，如 "1/4"。`;
      return null;
    },
    stepNames: ["火焰分三层", "火柴梗实验", "夹持试管", "装药与角度", "预热", "外焰加热", "熄灭酒精灯"],
    caption(P, s){
      const liq = P.target === "liquid";
      switch (s){
        case 0: return `点燃酒精灯。火焰分为三层：最外面是<b>外焰</b>，中间是<b>内焰</b>，靠近灯芯的是<b>焰心</b>。`;
        case 1: return `把一根火柴梗平放入火焰中，约 1 s 后取出：处在外焰的两端最先变黑（炭化）。说明<b>外焰温度最高</b>，加热要用外焰。`;
        case 2: return `用试管夹夹持试管：从试管<b>底部往上套</b>，夹在距试管口<b>约 1/3 处</b>。取下时也从底部取下。`;
        case 3: return liq ? `倒入液体，<b>不超过试管容积的 1/3</b>（这里约 ${P.amount || "1/4"}），太多沸腾时易溅出。试管与桌面约成 <b>45°</b>，管口不对着自己或他人。`
          : `固体平铺在试管底部，试管口<b>略向下倾斜</b>：防止冷凝水倒流到热的试管底部，使试管炸裂。`;
        case 4: return `先<b>预热</b>：让试管在火焰上方来回移动，使试管均匀受热，防止局部受热不均使试管炸裂。`;
        case 5: return liq ? `再用<b>外焰</b>对准药品所在部位加热。液体沸腾时管口仍不能对着人。`
          : `再用<b>外焰</b>对准药品所在部位加热。管口附近若凝结出水珠，会流向管口，不会倒流回热的管底。`;
        default: return `加热完毕，<b>用灯帽盖灭</b>酒精灯，不能用嘴吹灭（以免火焰进入灯内，引起着火）。`;
      }
    },
    draw(g, P, s, k){
      const liq = P.target === "liquid", frac = amtOf(P);
      const a = [0, 1, 2, 3, 4, 5, 6].map(i => vis(s, k, i));
      T(g, 24, 38, "给物质加热", { size: 27, fill: "main", weight: 600, halo: false });
      S(g, "line", { x1: 40, y1: TABLE + 1.5, x2: 570, y2: TABLE + 1.5, stroke: "ink", "stroke-width": 2 });

      // ---- 要点卡片 ----
      const NT = notes(P); let cy = CARD.y + 78;
      const cardG = S(g, "g", {});
      S(cardG, "rect", { x: CARD.x, y: CARD.y, width: CARD.w, height: 496, rx: 10, fill: "soft" });
      T(cardG, CARD.x + 18, CARD.y + 38, "操作要点", { size: 22, weight: 600, halo: false });
      NT.forEach((t, i) => { const op = a[i]; if (op <= 0) return;
        const cur = i === s, gg = S(cardG, "g", { opacity: op });
        S(gg, "circle", { cx: CARD.x + 28, cy: cy - 6, r: 11, fill: cur ? "key" : "aux" });
        T(gg, CARD.x + 28, cy, String(i + 1), { size: 16, anchor: "middle", fill: "bg", weight: 600, halo: false });
        const n = wrap(gg, CARD.x + 48, cy, t, CARD.w - 64, { size: 18, lh: 25, fill: cur ? "key" : "ink", weight: cur ? 600 : 400 });
        cy += n * 25 + 12; });

      // ---- 酒精灯与火焰 ----
      drawLamp(g);
      // 灯帽：先放在桌上，最后一步盖上
      const capT = s === 6 ? sub(k, 0.38, 0.8) : s > 6 ? 1 : 0, capOn = [LX, TABLE - 76], capOff = [LX + 130, TABLE];
      const capP = [lerp(capOff[0], capOn[0], ease(capT)), lerp(capOff[1], capOn[1], ease(capT)) - 150 * Math.sin(Math.PI * capT) * (capT < 1 ? 1 : 0)];
      const flameSc = s === 6 ? 1 - sub(k, 0.62, 0.8) : 1;
      if (a[0] > 0) drawFlame(g, ease(sub(a[0], 0, 0.4)) * flameSc, 1);
      // 三层的名字
      const lab = [["外焰", 0.62, 0, 1], ["内焰", 0.32, 1, 2], ["焰心", 0.12, 2, 3]];
      lab.forEach(([name, t, i, j], n) => { const op = sub(a[0], 0.4 + n * 0.18, 0.58 + n * 0.18) * (flameSc > 0.5 ? 1 : 0); if (op <= 0) return;
        const y = WICK - FH * t, x2 = LX - (layerHW(y, i) + (j < 3 ? layerHW(y, j) : 0)) / 2;
        seg(g, [LX - 132, y], [x2, y], { color: "ink", width: 1.4, opacity: op }); S(g, "circle", { cx: x2, cy: y, r: 2.6, fill: "ink", opacity: op });
        T(g, LX - 138, y + 7, name, { size: 19, anchor: "end", opacity: op, weight: i === 0 && s >= 1 ? 600 : 400, fill: i === 0 && s >= 1 ? "key" : "ink" }); });

      // ---- 火柴梗实验 ----
      if (a[1] > 0 && a[2] < 1){
        const yM = WICK - FH * 0.17, half = 76, slide = 1 - ease(sub(a[1], 0, 0.2)), burn = sub(a[1], 0.2, 0.5), mv = ease(sub(a[1], 0.5, 0.78));
        const tx = lerp(LX + slide * 240, 205, mv), ty = lerp(yM, 175, mv), sc = lerp(1, 1.9, mv), op = 1 - a[2];
        const gg = S(g, "g", { opacity: op, transform: `translate(${tx} ${ty}) scale(${sc})` });
        S(gg, "rect", { x: -half, y: -4, width: half * 2, height: 8, rx: 2, fill: "obj", stroke: "none" });
        const ho = layerHW(yM, 0), hi = layerHW(yM, 1), hc = layerHW(yM, 2);
        [[-ho, -hi, "#3A2618", 1], [hi, ho, "#3A2618", 1], [-hi, -hc, "#9A6A3A", 0.6], [hc, hi, "#9A6A3A", 0.6]].forEach(([x0, x1, c, d]) =>
          S(gg, "rect", { x: x0, y: -4, width: x1 - x0, height: 8, fill: c, opacity: clamp(burn * 1.4 * d, 0, 1) }));
        S(gg, "rect", { x: -half, y: -4, width: half * 2, height: 8, rx: 2, fill: "none", stroke: "ink", "stroke-width": 1.6 / sc });
        const lo = sub(a[1], 0.8, 1) * op;
        if (lo > 0){
          T(g, 205, 132, "外焰温度最高", { size: 22, anchor: "middle", fill: "key", weight: 600, opacity: lo });
          T(g, 205, 220, "两端（外焰处）最先炭化", { size: 18, anchor: "middle", opacity: lo });
          [-1, 1].forEach(d => arrow(g, 205 + d * 112, 204, 205 + d * (ho + hi) / 2 * 1.9, 186, "aux", 1.8, { head: 8, opacity: lo }));
        }
      }

      // ---- 试管与试管夹 ----
      if (a[2] > 0){
        const tA = tiltA(P), WC = workC(P);
        // 角度与位置
        let ang = -90, C = ST;
        if (s === 3) ang = lerp(-90, tA, ease(sub(k, 0.5, 0.9)));
        else if (s > 3) ang = tA;
        if (s === 4){ const mvT = ease(sub(k, 0, 0.3)), osc = sub(k, 0.3, 1); C = geo.add(geo.lerp(ST, WC, mvT), [32 * Math.sin(osc * Math.PI * 4), 0]); }
        else if (s === 5) C = WC;
        else if (s === 6) C = geo.lerp(WC, ST, ease(sub(k, 0, 0.32)));
        const F = frame(C, ang), op = sub(a[2], 0, 0.25);
        // 药品
        const o = {};
        if (liq){ const fill = s > 3 ? 1 : s === 3 ? ease(sub(k, 0, 0.4)) : 0;
          if (fill > 0){ const L = liquidPoly(F, frac * fill); o.liquid = L.pts; } }
        else {
          const fill = s > 3 ? 1 : s === 3 ? ease(sub(k, 0, 0.4)) : 0, t = s > 3 ? 1 : s === 3 ? sub(k, 0.6, 0.9) : 0;
          if (fill > 0){
            const heap = INNER.map(p => F.W(p[0], p[1])), hp = clipHalf(INNER, p => (-RI + 4 + 30 * fill) - p[0]).map(p => F.W(p[0], p[1]));
            const layer = clipHalf(clipHalf(INNER, p => p[1] - RI * 0.12), p => 70 - p[0]).map(p => F.W(p[0], p[1]));
            o.solid = { op: 1, parts: [{ pts: hp, op: 1 - t }, { pts: layer, op: t }] }; void heap;
          }
        }
        const tg = S(g, "g", { opacity: op });
        drawTube(tg, F, o);
        // 气泡（液体沸腾）/ 冷凝水
        const a5 = s === 5 ? k : s > 5 ? 1 : 0;
        if (a5 > 0 && s === 5 && liq && o.liquid){
          const ys = o.liquid.map(p => p[1]), top = Math.min(...ys), bot = Math.max(...ys), xs = o.liquid.map(p => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
          for (let i = 0; i < 16; i++){ const ph = (k * 1.3 + i * 0.37) % 1, p = [lerp(x0, x1, ((i * 0.618) % 1)), lerp(bot - 3, top + 2, ph)];
            p[0] += 2.5 * Math.sin(ph * 10 + i);
            if (inside(p, o.liquid) && p[1] > top + 4) S(tg, "circle", { cx: p[0], cy: p[1], r: 2 + ph * 2.2, fill: "bg", stroke: "main", "stroke-width": 1.4 }); }
        }
        if (!liq && a5 > 0){ const dop = s === 5 ? sub(k, 0.35, 0.8) : s === 6 ? 1 - sub(k, 0, 0.3) : 0;
          if (dop > 0){ [168, 184, 198].forEach((x, i) => S(tg, "ellipse", { cx: F.W(x, RI - 3)[0], cy: F.W(x, RI - 3)[1], rx: 3.6, ry: 2.6, fill: "liquid", stroke: "main", "stroke-width": 1.4, opacity: dop }));
            const m = F.W(TL, TR); T(g, m[0] - 40, m[1] + 26, "冷凝水流向管口", { size: 17, fill: "main", opacity: dop }); }
        }
        // 试管夹：第 3 步从管底往上套
        const hx = s === 2 ? lerp(-TR - 70, XC, ease(sub(k, 0.1, 0.75))) : XC;
        drawHolder(tg, F, hx, 1);
        if (s === 2){ const lo = sub(k, 0.75, 1);
          if (lo > 0){ const x = F.W(0, -TR - 16)[0], yT = F.W(TL, 0)[1], yC = F.W(XC, 0)[1];
            seg(g, [x, yT], [x, yC], { color: "key", width: 2, opacity: lo }); seg(g, [x - 5, yT], [x + 5, yT], { color: "key", width: 2, opacity: lo }); seg(g, [x - 5, yC], [x + 5, yC], { color: "key", width: 2, opacity: lo });
            T(g, x - 10, (yT + yC) / 2 + 7, "约 1/3", { size: 19, anchor: "end", fill: "key", weight: 600, opacity: lo }); }
        }
        // 第 4 步：液体量的 1/3 刻度线、角度
        if (s === 3){
          const show13 = liq ? sub(k, 0.05, 0.25) * (1 - sub(k, 0.45, 0.55)) : 0;
          if (show13 > 0){ const L13 = liquidPoly(frame(ST, -90), 1 / 3), xl = ST[0] - TR - 6, xr = ST[0] + TR + 6;
            seg(g, [xl, L13.lev], [xr, L13.lev], { color: "key", width: 2, dash: "5 4", opacity: show13 });
            T(g, xl - 6, L13.lev + 7, "容积的 1/3", { size: 18, anchor: "end", fill: "key", weight: 600, opacity: show13 }); }
        }
        const angOp = s === 3 ? sub(k, 0.88, 1) : s === 4 ? 1 - sub(k, 0, 0.12) : s === 6 ? sub(k, 0.3, 0.42) : 0;
        if (angOp > 0){
          const Fs = frame(ST, tA), B = Fs.B, M = Fs.W(TL, 0);
          if (liq){ seg(g, B, [B[0] + 130, B[1]], { color: "aux", width: 2, dash: true, opacity: angOp });
            angleMark(g, [B[0] + 130, B[1]], B, M, { r: 46, color: "key", opacity: angOp });
            T(g, B[0] + 80, B[1] - 14, "45°", { size: 19, fill: "key", weight: 600, opacity: angOp }); }
          else { seg(g, [B[0] - 26, B[1]], [M[0] + 40, B[1]], { color: "aux", width: 2, dash: true, opacity: angOp });
            arrow(g, M[0] + 26, B[1] + 3, M[0] + 26, M[1] + 4, "key", 2.2, { head: 9, opacity: angOp });
            T(g, M[0] + 6, M[1] + 46, "管口略向下", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: angOp }); }
        }
        // 预热：来回移动的箭头；加热：对准药品
        if (s === 4){ const lo = sub(k, 0.3, 0.5), y = liq ? 236 : 268, x0 = liq ? 112 : 150;
          arrow(g, x0 + 58, y, x0, y, "key", 2.4, { head: 10, opacity: lo }); arrow(g, x0 + 58, y, x0 + 116, y, "key", 2.4, { head: 10, opacity: lo });
          T(g, x0 + 58, y - 14, "来回移动", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: lo }); }
        if (s === 5) pulse(g, liq ? [LX, 322] : [LX, 310], sub(k, 0, 0.5), "key", 12);
      }
      drawCap(g, capP[0], capP[1], 1);
    }
  };
  function inside(p, pts){ let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++){ const a = pts[i], b = pts[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
})());
