/* 量筒的读数：平视 / 仰视 / 俯视，读数与量取两种情形。视线与刻度的交点按几何关系算 */
JY.register((() => {
  const { S, T, arrow, ease, clamp, lerp, vis, sub, num, seg, dot, poly, pulse } = JY;
  const CX = 400, HW = 40, XW = CX - HW, XE = 130, BOT = 530, PXL = 8;   // 量筒中心、内半宽、刻度所在的壁、眼睛的横坐标、0 刻度、每毫升像素
  const yW = v => BOT - PXL * v;                                         // 刻度 v 在舞台上的高度
  const F1 = (XW - XE) / (CX - XE), DEYE = 2 * PXL / (1 - F1);           // 眼睛偏离液面 DEYE 时，读数差 2 mL
  const IN = { x0: 520, y0: 56, x1: 936, y1: 396, X: 680, Y: 226, Z: 3 }; // 放大图
  const VIEW = { level: "平视", up: "仰视", down: "俯视" };
  const MEN = 6;                                                          // 凹液面边缘比最低处高多少（像素）

  function build(P){
    const V = P.vol, view = P.view || "level", meas = P.mode === "measure", d = view === "up" ? DEYE : view === "down" ? -DEYE : 0;
    let ym, yr, ye;
    if (!meas){ ym = yW(V); ye = ym + d; yr = ye + (ym - ye) * F1; }
    else { yr = yW(V); ym = yr - d * (1 - F1); ye = ym + d; }
    const actual = (BOT - ym) / PXL, reading = (BOT - yr) / PXL, init = V - 5;
    const yc = (ym + yr) / 2;
    return { V, view, meas, d, ym, yr, ye, actual, reading, init, yInit: yW(init), yc };
  }
  const zX = x => IN.X + (x - CX) * IN.Z;
  const zY = (y, b) => IN.Y + (y - b.yc) * IN.Z;
  const menY = (x, ym) => ym - MEN * Math.pow((x - CX) / HW, 2);

  function drawEye(g, x, y, ang, color, op){
    const gg = S(g, "g", { opacity: op, transform: `translate(${x} ${y}) rotate(${ang})` });
    S(gg, "path", { d: "M-19 0 Q0 -15 19 0 Q0 15 -19 0 Z", fill: "bg", stroke: color, "stroke-width": 2.4 });
    S(gg, "circle", { cx: 4, cy: 0, r: 6.5, fill: "main" }); S(gg, "circle", { cx: 5, cy: 0, r: 2.8, fill: "ink" });
  }
  function liquidPts(ym, zx, zy){ const pts = [[zx(XW), zy(BOT + 2)]];
    for (let i = 0; i <= 20; i++){ const x = XW + 2 * HW * i / 20; pts.push([zx(x), zy(menY(x, ym))]); }
    pts.push([zx(XW + 2 * HW), zy(BOT + 2)]); return pts; }

  return {
    id: "chem-lab-cylinder", subject: "化学", module: "实验基本操作", title: "量筒的读数",
    desc: "量筒读数或量取一定体积液体时，平视、仰视、俯视三种视线：按几何关系画出视线与刻度的交点，放大图里比较读数和实际体积，得出“仰视读数偏小、俯视读数偏大”及量取时的偏多偏少。",
    kps: ["量筒的使用与读数", "视线与凹液面最低处保持水平", "仰视、俯视造成的读数误差", "量取一定体积液体的误差分析"],
    params: [
      { key: "vol", label: "体积（读数时是实际体积，量取时是要量取的体积）", min: 10, max: 45, step: 1, unit: "mL" },
      { key: "view", label: "视线", values: ["level", "up", "down"], names: ["平视", "仰视", "俯视"] },
      { key: "mode", label: "操作", values: ["read", "measure"], names: ["读数", "量取一定体积"] } ],
    presets: [
      { name: "平视读数（正确）", p: { vol: 30, view: "level", mode: "read" } },
      { name: "仰视读数（偏小）", p: { vol: 36, view: "up", mode: "read" } },
      { name: "俯视读数（偏大）", p: { vol: 22, view: "down", mode: "read" } },
      { name: "仰视量取（偏多）", p: { vol: 20, view: "up", mode: "measure" } },
      { name: "俯视量取（偏少）", p: { vol: 42, view: "down", mode: "measure" } } ],
    stepNames: ["量程和分度值", "凹液面最低处", "眼睛的位置", "沿视线读数", "比较误差", "结论"],
    caption(P, s){
      const b = build(P), vw = VIEW[b.view], V = num(b.V), A = num(b.actual), R = num(b.reading);
      const pos = b.view === "up" ? "眼睛低于液面，从下往上看凹液面的最低处" : b.view === "down" ? "眼睛高于液面，从上往下看凹液面的最低处" : "眼睛与凹液面的最低处在同一高度，视线水平";
      if (!b.meas) switch (s){
        case 0: return `量筒放在水平桌面上。先看<b>量程</b>和<b>分度值</b>：这个量筒量程 50 mL，每小格 1 mL。`;
        case 1: return `读数时，视线要与量筒内<b>凹液面的最低处保持水平</b>。这里液体的实际体积是 ${V} mL。`;
        case 2: return `本题<b>${vw}</b>：${pos}。`;
        case 3: return b.view === "level" ? `视线水平地经过刻度，读数为 <b>${R} mL</b>。` : `视线穿过刻度的那一点就是读到的数：读数为 <b>${R} mL</b>。`;
        case 4: return b.view === "level" ? `读数 ${R} mL 等于实际体积，<b>平视读数准确</b>。` : b.view === "up" ? `读数 ${R} mL 小于实际的 ${V} mL：<b>仰视读数偏小</b>。` : `读数 ${R} mL 大于实际的 ${V} mL：<b>俯视读数偏大</b>。`;
        default: return `结论：读数时视线与凹液面最低处保持水平；<b>仰视读数偏小，俯视读数偏大</b>。`;
      }
      switch (s){
        case 0: return `要量取 ${V} mL 液体。量筒放平，量程 50 mL，每小格 1 mL。先倒入接近 ${V} mL 的液体。`;
        case 1: return `读数看<b>凹液面的最低处</b>，视线与它保持水平。现在是 ${num(b.init)} mL，还差一些。`;
        case 2: return `本题<b>${vw}</b>：${b.view === "up" ? "眼睛低于" : b.view === "down" ? "眼睛高于" : "眼睛平齐"} ${V} mL 刻度，视线对准 ${V} mL 刻度。`;
        case 3: return `改用胶头滴管（垂直悬空在量筒口上方）滴加，直到凹液面最低处“看上去”与 ${V} mL 刻度相平。`;
        case 4: return b.view === "level" ? `凹液面最低处正好在 ${A} mL，<b>平视量取准确</b>。` : `凹液面最低处实际在 ${A} mL：<b>${vw}时实际量取的液体偏${b.view === "up" ? "多" : "少"}</b>。`;
        default: return `结论：量取液体时，<b>仰视使实际量取的液体偏多，俯视使实际量取的偏少</b>。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), a = [0, 1, 2, 3, 4, 5].map(i => vis(s, k, i)), vw = VIEW[b.view];
      T(g, 24, 38, "量筒的读数", { size: 27, fill: "main", weight: 600, halo: false });
      // 液面：量取时第 4 步从 init 升到 ym
      const yLiq = !b.meas ? b.ym : s < 3 ? b.yInit : s === 3 ? lerp(b.yInit, b.ym, ease(sub(k, 0.15, 0.85))) : b.ym;
      // 眼睛：第 2 步出现在“平视”位置，第 3 步移到本题位置
      const yLevel = b.meas ? b.yInit : b.ym, mv = ease(a[2]);
      const eyeY = lerp(yLevel, b.ye, mv), aimY = b.meas ? b.yr : b.ym, aimX = b.meas ? XW : CX;
      const lineAng = Math.atan2((b.meas ? lerp(yLevel, b.yr, mv) : b.ym) - eyeY, (b.meas ? XW : CX) - XE) * 180 / Math.PI;

      // ---- 量筒（主图） ----
      S(g, "line", { x1: 300, y1: BOT + 18, x2: 500, y2: BOT + 18, stroke: "ink", "stroke-width": 2 });
      poly(g, liquidPts(yLiq, x => x, y => y), { fill: "liquid", stroke: "none" });
      S(g, "path", { d: "M" + Array.from({ length: 21 }, (_, i) => { const x = XW + 2 * HW * i / 20; return x.toFixed(1) + " " + menY(x, yLiq).toFixed(1); }).join(" L"), fill: "none", stroke: "main", "stroke-width": 2 });
      for (let v = 1; v <= 50; v++){ const L = v % 10 === 0 ? 18 : v % 5 === 0 ? 13 : 8;
        S(g, "line", { x1: XW, y1: yW(v), x2: XW + L, y2: yW(v), stroke: "ink", "stroke-width": v % 5 ? 1 : 1.5 });
      }
      const tickNums = () => { for (let v = 10; v <= 50; v += 10) T(g, XW - 8, yW(v) + 5.5, String(v), { size: 16, anchor: "end", fill: "ink" }); };
      S(g, "path", { d: `M${XW - 9} ${yW(50) - 34} L${XW} ${yW(50) - 26} L${XW} ${BOT} L${XW + 2 * HW} ${BOT} L${XW + 2 * HW} ${yW(50) - 28}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round" });
      S(g, "path", { d: `M${CX - 72} ${BOT + 16} L${CX - 60} ${BOT} L${CX + 60} ${BOT} L${CX + 72} ${BOT + 16} Z`, fill: "soft", stroke: "ink", "stroke-width": 2.2, "stroke-linejoin": "round" });
      T(g, CX + 14, yW(50) - 6, "mL", { size: 16, anchor: "middle", fill: "aux" });
      if (s === 0){ pulse(g, [XW, yW(50)], sub(k, 0.2, 0.8), "key", 8);
        T(g, XW - 36, yW(50) + 5.5, "量程", { size: 17, anchor: "end", fill: "key", weight: 600, opacity: sub(k, 0.2, 0.5) }); }

      // ---- 胶头滴管（量取时第 4 步）----
      if (b.meas && s === 3){ const op = sub(k, 0, 0.12) * (1 - sub(k, 0.9, 1)), tip = yW(50) - 40;
        const gg = S(g, "g", { opacity: op });
        S(gg, "path", { d: `M${CX - 4} ${tip - 52} L${CX - 4} ${tip - 8} L${CX - 1.5} ${tip} L${CX + 1.5} ${tip} L${CX + 4} ${tip - 8} L${CX + 4} ${tip - 52} Z`, fill: "bg", stroke: "ink", "stroke-width": 2 });
        S(gg, "path", { d: `M${CX - 10} ${tip - 52} L${CX - 10} ${tip - 72} Q${CX - 10} ${tip - 88} ${CX} ${tip - 88} Q${CX + 10} ${tip - 88} ${CX + 10} ${tip - 72} L${CX + 10} ${tip - 52} Z`, fill: "shade", stroke: "ink", "stroke-width": 2 });
        for (let i = 0; i < 3; i++){ const ph = (k * 5 + i / 3) % 1, y = lerp(tip + 4, yLiq - 4, ph);
          if (k < 0.85) S(gg, "ellipse", { cx: CX, cy: y, rx: 2.6, ry: 3.6, fill: "liquid", stroke: "main", "stroke-width": 1.2 }); } }

      // ---- 平视时的视线（第 2 步）----
      const okOp = !b.meas ? a[1] : a[1] * (1 - a[2]);
      if (okOp > 0){ seg(g, [lerp(XE + 22, XW - 40, b.meas || b.view === "level" ? 0 : mv), b.meas ? b.yInit : b.ym], [CX, b.meas ? b.yInit : b.ym], { color: "ok", width: 2.2, dash: "8 6", progress: ease(sub(a[1], 0.2, 0.8)), opacity: okOp }); }
      if (b.meas && a[4] > 0) seg(g, [XW, b.ym], [CX, b.ym], { color: "ok", width: 2.2, dash: "8 6", progress: ease(a[4]) });
      // ---- 本题视线 ----
      if (a[2] > 0){ const p = ease(sub(a[2], 0.3, 1));
        if (!b.meas) seg(g, [XE + 22, eyeY], [CX, b.ym], { color: "key", width: 2.4, progress: p });
        else { seg(g, [XE + 22, eyeY], [XW, b.yr], { color: "key", width: 2.4, progress: p });
          const ext = [CX + 30, b.yr + (b.ym - b.yr) * (CX + 30 - XW) / (CX - XW)];
          if (p >= 1) seg(g, [XW, b.yr], ext, { color: "key", width: 2, dash: "6 5", progress: ease(sub(a[2], 0.6, 1)) }); }
      }
      tickNums();
      if (a[3] > 0){ dot(g, [XW, b.yr], { r: 4.5, color: "key", opacity: sub(a[3], 0, 0.3) }); }
      if (a[1] > 0) dot(g, [CX, yLiq], { r: 3.5, color: "ok", opacity: a[1] });
      // 眼睛
      if (a[1] > 0){ const op = sub(a[1], 0, 0.3);
        drawEye(g, XE, eyeY, clamp(lineAng, -40, 40), a[2] > 0.5 ? "key" : "ok", op);
        const name = a[2] > 0.5 ? vw : "平视";
        T(g, XE - 28, eyeY + 7, name, { size: 19, anchor: "end", fill: a[2] > 0.5 ? "key" : "ok", weight: 600, opacity: op }); }

      // ---- 放大图 ----
      if (a[1] > 0){
        const op = sub(a[1], 0, 0.35), gg = S(g, "g", { opacity: op }), zy = y => zY(y, b);
        const rx0 = CX + (IN.x0 - IN.X) / IN.Z, rx1 = CX + (IN.x1 - IN.X) / IN.Z, ry0 = b.yc + (IN.y0 - IN.Y) / IN.Z, ry1 = b.yc + (IN.y1 - IN.Y) / IN.Z;
        S(gg, "rect", { x: rx0, y: ry0, width: rx1 - rx0, height: ry1 - ry0, fill: "none", stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "5 4" });
        seg(gg, [rx1, ry0], [IN.x0, IN.y0], { color: "aux", width: 1.4 }); seg(gg, [rx1, ry1], [IN.x0, IN.y1], { color: "aux", width: 1.4 });
        T(gg, IN.x1, IN.y0 - 10, "放大图", { size: 17, anchor: "end", fill: "aux" });
        const id = JY.uid("zoom"), cp = S(S(gg, "defs", {}), "clipPath", { id }); S(cp, "rect", { x: IN.x0, y: IN.y0, width: IN.x1 - IN.x0, height: IN.y1 - IN.y0 });
        S(gg, "rect", { x: IN.x0, y: IN.y0, width: IN.x1 - IN.x0, height: IN.y1 - IN.y0, fill: "bg", stroke: "none" });
        const z = S(gg, "g", { "clip-path": `url(#${id})` });
        poly(z, liquidPts(yLiq, zX, zy), { fill: "liquid", stroke: "none" });
        S(z, "path", { d: "M" + Array.from({ length: 41 }, (_, i) => { const x = XW + 2 * HW * i / 40; return zX(x).toFixed(1) + " " + zy(menY(x, yLiq)).toFixed(1); }).join(" L"), fill: "none", stroke: "main", "stroke-width": 2.6 });
        // 视线（放大图里）
        const lineY = X => { const Yr = zy(b.yr), Ym = zy(b.meas ? b.ym : b.ym); return Yr + (Ym - Yr) * (X - zX(XW)) / (zX(CX) - zX(XW)); };
        for (let v = Math.floor((b.yc - BOT) / -PXL - 12); v <= 50; v++){ if (v < 1) continue; const Y = zy(yW(v)); if (Y < IN.y0 + 6 || Y > IN.y1 - 6) continue;
          const L = v % 10 === 0 ? 46 : v % 5 === 0 ? 34 : 22;
          S(z, "line", { x1: zX(XW), y1: Y, x2: zX(XW) + L, y2: Y, stroke: "ink", "stroke-width": v % 5 ? 1.6 : 2.2 });
          const hide = a[2] > 0 && Math.abs(lineY(zX(XW) - 16) - Y) < 16;
          if (v % 5 === 0 && !hide) T(z, zX(XW) - 10, Y + 6, String(v), { size: 17, anchor: "end" }); }
        S(z, "line", { x1: zX(XW), y1: IN.y0, x2: zX(XW), y2: IN.y1, stroke: "ink", "stroke-width": 3 });
        S(z, "line", { x1: zX(XW + 2 * HW), y1: IN.y0, x2: zX(XW + 2 * HW), y2: IN.y1, stroke: "ink", "stroke-width": 3 });
        const Ym = zy(yLiq), Lx = 812;
        dot(z, [IN.X, Ym], { r: 5, color: "ok" });
        const lop = sub(a[1], 0.4, 0.8) * (1 - sub(a[2], 0, 0.4));
        if (lop > 0) T(z, IN.X, Ym - 30, "凹液面最低处", { size: 18, anchor: "middle", fill: "ok", weight: 600, opacity: lop });
        // 实际体积
        const showA = !b.meas ? a[1] : (s < 3 ? a[1] : s === 3 ? 0 : a[4]);
        if (showA > 0){ const Y = zy(b.meas && s < 3 ? b.yInit : yLiq), val = (BOT - (b.meas && s < 3 ? b.yInit : yLiq)) / PXL;
          seg(z, [zX(XW), Y], [Lx - 8, Y], { color: "ok", width: 2, dash: "7 5", opacity: showA });
          const same = !b.meas ? b.view === "level" && a[3] > 0 : b.view === "level";
          if (!same || !(a[3] > 0)) T(z, Lx, Y + 7, (b.meas && s < 3 ? "现在 " : "实际 ") + num(val) + " mL", { size: 19, fill: "ok", weight: 600, opacity: showA }); }
        // 视线与读数
        const rv = b.meas ? a[2] : a[3];
        if (rv > 0){ const X0 = IN.x0, Y0 = lineY(X0), X1 = IN.X, Y1 = lineY(X1);
          seg(z, [X0, Y0], [X1, Y1], { color: "key", width: 2.6, progress: ease(sub(rv, 0, 0.6)) });
          if (b.meas) seg(z, [X1, Y1], [X1 + 60, lineY(X1 + 60)], { color: "key", width: 2, dash: "6 5", opacity: sub(rv, 0.6, 1) });
          const Yr = zy(b.yr), rop = sub(rv, 0.5, 1);
          dot(z, [zX(XW), Yr], { r: 5.5, color: "key", opacity: rop });
          if (!b.meas || a[3] > 0 || true){ seg(z, [zX(XW), Yr], [Lx - 8, Yr], { color: "key", width: 2, dash: "3 5", opacity: rop * (b.view === "level" ? 0 : 1) });
            T(z, Lx, Yr + (b.view === "level" ? -6 : 7), "读数 " + num(b.reading) + " mL", { size: 19, fill: "key", weight: 600, opacity: rop });
            if (b.view === "level" && !b.meas) T(z, Lx, Yr + 22, "（准确）", { size: 18, fill: "ok", opacity: rop }); }
        }
        // 误差
        if (a[4] > 0 && b.view !== "level"){ const Y1 = zy(b.yr), Y2 = zy(b.ym), X = 780, e = ease(a[4]);
          arrow(z, X, (Y1 + Y2) / 2, X, lerp((Y1 + Y2) / 2, Y1, e), "key", 2.2, { head: 9 }); arrow(z, X, (Y1 + Y2) / 2, X, lerp((Y1 + Y2) / 2, Y2, e), "key", 2.2, { head: 9 }); }
        S(gg, "rect", { x: IN.x0, y: IN.y0, width: IN.x1 - IN.x0, height: IN.y1 - IN.y0, fill: "none", stroke: "ink", "stroke-width": 2, rx: 4 });
      }

      // ---- 说明卡片 ----
      const cg = S(g, "g", {}), cx0 = IN.x0, cy0 = 412;
      S(cg, "rect", { x: cx0, y: cy0, width: IN.x1 - IN.x0, height: 164, rx: 10, fill: "soft" });
      const rows = [];
      rows.push([a[0], (b.meas ? `要量取 ${num(b.V)} mL　` : "") + "量程 50 mL，分度值 1 mL", "ink", 400]);
      rows.push([a[2], `视线：${vw}` + (b.view === "level" ? "（正确）" : "（错误）"), b.view === "level" ? "ok" : "key", 600]);
      const res = !b.meas ? (b.view === "level" ? "读数 = 实际体积" : `读数 ${num(b.reading)} mL ${b.view === "up" ? "<" : ">"} 实际 ${num(b.V)} mL，偏${b.view === "up" ? "小" : "大"}`)
        : (b.view === "level" ? `实际量取 ${num(b.actual)} mL，准确` : `实际量取 ${num(b.actual)} mL，偏${b.view === "up" ? "多" : "少"}`);
      rows.push([a[4], res, b.view === "level" ? "ok" : "key", 600]);
      rows.push([a[5], b.meas ? "仰视量取偏多，俯视量取偏少" : "仰视读数偏小，俯视读数偏大", "main", 600]);
      rows.forEach(([op, t, c, w], i) => { if (op > 0) T(cg, cx0 + 20, cy0 + 36 + i * 36, t, { size: 20, fill: c, weight: w, opacity: op, halo: false }); });
    }
  };
})());
