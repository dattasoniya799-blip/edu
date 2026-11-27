/* 通路、断路与短路：同一个串联电路（电源、开关、L1、L2），四种状态，用流动的小点表示电流 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, geo, pulse } = JY;
  const XL = 80, XR = 540, YT = 120, YB = 420, XB = 310;                 // 电路框、电源位置
  const L1 = [215, 420], L2 = [405, 420], LR = 20, SWP = [540, 304], SWL = 62;   // 灯、开关（下端为转轴）
  const SHORT = [[XB - 7, YT], [250, YT], [250, 70], [370, 70], [370, YT], [XB + 7, YT]];
  const BYP = [[150, YB], [150, 482], [280, 482], [280, YB]];
  const MAIN = [[XB - 7, YT], [XL, YT], [XL, YB], [XR, YB], [XR, YT], [XB + 7, YT]];
  const PATHS = {
    closed: MAIN,
    bypass: [[XB - 7, YT], [XL, YT], [XL, YB], ...BYP, [XR, YB], [XR, YT], [XB + 7, YT]],
    short: SHORT };
  const SPEED = { closed: 40, bypass: 80, short: 360 };
  const BRK = { switch: [XR + 14, 272], wire: [XL, 270], lamp: L1 };
  const NAME = { closed: "通路", open: "断路", short: "电源短路", bypass: "用电器被短接" };
  const BRK_TXT = { switch: "开关断开", wire: "导线接头松脱", lamp: "灯丝断了" };

  function plen(pts){ let s = 0; for (let i = 1; i < pts.length; i++) s += geo.dist(pts[i - 1], pts[i]); return s; }
  function along(pts, d){ for (let i = 1; i < pts.length; i++){ const L = geo.dist(pts[i - 1], pts[i]); if (d <= L) return geo.lerp(pts[i - 1], pts[i], d / L); d -= L; } return pts[pts.length - 1]; }
  /* 折线的前一部分（画线动画） */
  function partial(pts, t){ const tot = plen(pts) * clamp(t, 0, 1), out = [pts[0]]; let acc = 0;
    for (let i = 1; i < pts.length; i++){ const L = geo.dist(pts[i - 1], pts[i]); if (acc + L >= tot){ out.push(geo.lerp(pts[i - 1], pts[i], L ? (tot - acc) / L : 0)); break; } out.push(pts[i]); acc += L; }
    return out; }
  const pl = (g, pts, o) => JY.poly(g, pts, { close: false, ...o });

  function lamp(g, c, lit, o = {}){
    if (lit > 0){ const L = o.bright ? 16 : 9;
      for (let i = 0; i < 8; i++){ const a = i * Math.PI / 4 + Math.PI / 8, cs = Math.cos(a), sn = Math.sin(a);
        if (sn > 0.8) continue;                                     // 下方留给名字
        S(g, "line", { x1: c[0] + cs * (LR + 5), y1: c[1] + sn * (LR + 5), x2: c[0] + cs * (LR + 5 + L), y2: c[1] + sn * (LR + 5 + L), stroke: "key", "stroke-width": 2.4, "stroke-linecap": "round", opacity: lit }); } }
    S(g, "circle", { cx: c[0], cy: c[1], r: LR, fill: lit > 0.5 ? "keyS" : "bg", stroke: "ink", "stroke-width": 2.4 });
    const q = LR * 0.7;
    S(g, "line", { x1: c[0] - q, y1: c[1] - q, x2: c[0] + q, y2: c[1] + q, stroke: "ink", "stroke-width": 2 });
    if (o.broken){ S(g, "line", { x1: c[0] - q, y1: c[1] + q, x2: c[0] - 5, y2: c[1] + 6, stroke: "key", "stroke-width": 2.6, "stroke-linecap": "round" }); S(g, "line", { x1: c[0] + 6, y1: c[1] - 4, x2: c[0] + q, y2: c[1] - q, stroke: "key", "stroke-width": 2.6, "stroke-linecap": "round" }); }
    else S(g, "line", { x1: c[0] - q, y1: c[1] + q, x2: c[0] + q, y2: c[1] - q, stroke: "ink", "stroke-width": 2 });
  }

  function texts(P){
    const st = P.state, brk = P.brk || "switch";
    const L1t = "`L`_{1}", L2t = "`L`_{2}";
    if (st === "closed") return { c: ["开关闭合，电路处处连通。"], p: ["电流从正极出发，经 " + L1t + "、", L2t + "、开关回到负极。"], l: [L1t + "、" + L2t + " 都发光。"] };
    if (st === "open") return { c: [{ switch: "开关断开了。", wire: "导线接头松脱了。", lamp: L1t + " 的灯丝断了。" }[brk]], p: ["电路在这里断开，", "没有闭合回路，没有电流。"], l: [L1t + "、" + L2t + " 都不发光。"] };
    if (st === "short") return { c: ["开关闭合；一根导线", "直接接在电源两极。"], p: ["电流不经过用电器，", "从正极直接回到负极。"], l: ["两灯都不亮；电流很大，", "电源会发热，甚至烧坏。"] };
    return { c: ["开关闭合；一根导线", "接在 " + L1t + " 两端。"], p: ["电流从这根导线绕过 " + L1t + "，", "再经过 " + L2t + " 回到负极。"], l: [L1t + " 被短接，不亮；", L2t + " 仍发光，而且更亮。"] };
  }

  return {
    id: "phys-elec-circuit-states", subject: "物理", module: "电流和电路", title: "通路、断路与短路",
    desc: "同一个含电源、开关和两个灯泡的串联电路，演示通路、断路（开关断开/接头松脱/灯丝断）、电源短路、用电器被短接四种状态，用流动的小点表示电流。讲电路的组成和三种状态时用。",
    kps: ["电路的组成", "通路、断路、短路", "电源短路的危害", "用电器被短接"],
    params: [
      { key: "state", label: "电路状态", values: ["closed", "open", "short", "bypass"], names: ["通路", "断路", "电源短路", "用电器被短接"] },
      { key: "brk", label: "断路的原因", values: ["switch", "wire", "lamp"], names: ["开关断开", "导线接头松脱", "灯丝断了"], optional: true } ],
    presets: [
      { name: "通路", p: { state: "closed" } },
      { name: "断路（开关断开）", p: { state: "open", brk: "switch" } },
      { name: "断路（灯丝断了）", p: { state: "open", brk: "lamp" } },
      { name: "电源短路", p: { state: "short" } },
      { name: "用电器被短接", p: { state: "bypass" } },
      { name: "断路（导线接头松脱）", p: { state: "open", brk: "wire" } } ],
    stepNames: ["电路的组成", "连接情况", "电流的路径", "用电器工作吗", "结论"],
    caption(P, s){
      const st = P.state, brk = P.brk || "switch";
      switch (s){
        case 0: return `电路由<b>电源、用电器、开关、导线</b>组成。这里电源、开关 <i>S</i> 和两个灯泡 <i>L</i><sub>1</sub>、<i>L</i><sub>2</sub> 依次连接。`;
        case 1: return st === "closed" ? `闭合开关，从电源正极到负极，各元件都连通了。`
          : st === "open" ? `${BRK_TXT[brk]}：电路中有一处断开了。`
          : st === "short" ? `闭合开关，再用一根导线<b>直接连接电源的两极</b>。`
          : `闭合开关，再用一根导线连接 <i>L</i><sub>1</sub> 的两端。`;
        case 2: return st === "closed" ? `电流从电源正极出发，依次流过 <i>L</i><sub>1</sub>、<i>L</i><sub>2</sub>、开关，回到负极，是一条<b>闭合回路</b>。`
          : st === "open" ? `电路在断开处不通，构不成闭合回路，<b>电路中没有电流</b>。`
          : st === "short" ? `电流“抄近路”，从这根导线直接流回负极，<b>不经过任何用电器</b>，电流非常大。`
          : `电流从导线绕过 <i>L</i><sub>1</sub>，再流过 <i>L</i><sub>2</sub> 回到负极。导线几乎没有电阻，电流不走 <i>L</i><sub>1</sub>。`;
        case 3: return st === "closed" ? `有电流通过，两个灯泡都发光。`
          : st === "open" ? `没有电流，两个灯泡都不发光。`
          : st === "short" ? `两灯都不亮。电流很大，电源和导线会严重发热，可能<b>烧坏电源</b>，甚至引起火灾。`
          : `<i>L</i><sub>1</sub> 没有电流，不亮；<i>L</i><sub>2</sub> 两端电压变大，仍然发光，而且比原来更亮。`;
        default: return st === "closed" ? `<b>通路</b>：正常接通的电路，处处连通，用电器能够工作。`
          : st === "open" ? `<b>断路</b>（开路）：某处被切断的电路，电路中没有电流，用电器不工作。`
          : st === "short" ? `<b>电源短路</b>：导线不经过用电器直接连到电源两极。电流很大，<b>绝不允许</b>。`
          : `<b>用电器被短接</b>：导线接在用电器两端，电流从导线流过，这个用电器不工作。`;
      }
    },
    draw(g, P, s, k){
      const st = P.state, brk = P.brk || "switch", tx = texts(P);
      T(g, 24, 38, "通路、断路与短路", { size: 27, fill: "main", weight: 600, halo: false });
      const a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const isOpen = st === "open";
      // 开关：第 2 步闭合（断路且原因是开关断开时保持断开）
      const swClose = isOpen && brk === "switch" ? 0 : ease(sub(a1, 0, 0.4));
      // 导线
      const W = pts => pl(g, pts, { stroke: "ink", width: 2.6 });
      const brkWire = isOpen && brk === "wire" ? sub(a1, 0, 0.5) : 0;
      W([[XB - 7, YT], [XL, YT], [XL, 270 - 10 * brkWire]]);
      W([[XL, 270 + 10 * brkWire], [XL, YB], [L1[0] - LR, YB]]);
      W([[L1[0] + LR, YB], [L2[0] - LR, YB]]);
      W([[L2[0] + LR, YB], [XR, YB], [XR, SWP[1]]]);
      W([[XR, SWP[1] - SWL], [XR, YT], [XB + 7, YT]]);
      if (brkWire > 0){ const e = [XL - 16 * brkWire, 270 - 10 * brkWire + 6 * brkWire];
        S(g, "line", { x1: XL, y1: 270 - 10 * brkWire, x2: e[0], y2: e[1], stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" }); }
      // 开关
      const sa = geo.rad(lerp(32, 0, swClose));
      S(g, "line", { x1: SWP[0], y1: SWP[1], x2: SWP[0] + SWL * Math.sin(sa), y2: SWP[1] - SWL * Math.cos(sa), stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round" });
      [SWP, [XR, SWP[1] - SWL]].forEach(p => S(g, "circle", { cx: p[0], cy: p[1], r: 3.8, fill: "bg", stroke: "ink", "stroke-width": 2 }));
      // 电源：长线正极在左
      S(g, "line", { x1: XB - 7, y1: YT - 20, x2: XB - 7, y2: YT + 20, stroke: "ink", "stroke-width": 2.4 });
      S(g, "line", { x1: XB + 7, y1: YT - 10, x2: XB + 7, y2: YT + 10, stroke: "ink", "stroke-width": 5.5 });
      T(g, XB - 22, YT - 14, "+", { size: 22, anchor: "middle", fill: "key", weight: 600 });
      T(g, XB + 22, YT - 14, "−", { size: 22, anchor: "middle", fill: "main", weight: 600 });
      // 第 2 步：多出来的导线（短路 / 短接）
      const extra = st === "short" ? SHORT.slice(1, 5) : st === "bypass" ? BYP : null;
      if (extra && a1 > 0){
        const t = ease(sub(a1, 0.35, 1));
        if (t > 0) pl(g, partial(extra, t), { stroke: "key", width: 3.2 });
        if (t > 0) dot(extra[0]); if (t >= 1) dot(extra[extra.length - 1]);
        if (s === 1 && t > 0) pulse(g, extra[0], k, "key", 6);
      }
      function dot(p){ S(g, "circle", { cx: p[0], cy: p[1], r: 4.5, fill: "ink" }); }
      // 灯
      const flowing = st !== "open" && a2 > 0, litT = flowing ? sub(a2, 0, 0.3) : 0;
      const lit1 = st === "closed" ? litT : 0, lit2 = st === "closed" || st === "bypass" ? litT : 0;
      lamp(g, L1, lit1, { broken: isOpen && brk === "lamp" && a1 > 0.5 });
      lamp(g, L2, lit2, { bright: st === "bypass" });
      T(g, L1[0], YB + 46, "`L`_{1}", { size: 20, anchor: "middle" });
      T(g, L2[0], YB + 46, "`L`_{2}", { size: 20, anchor: "middle" });
      // 第 1 步：各部分名称
      T(g, XB, YT + 42, "电源", { size: 19, anchor: "middle", fill: "aux" });
      T(g, XR + 40, 270, "开关 `S`", { size: 19, fill: "aux" });
      T(g, XL + 14, 200, "导线", { size: 19, fill: "aux" });
      T(g, (L1[0] + L2[0]) / 2, YB - 30, "用电器（灯泡）", { size: 19, anchor: "middle", fill: "aux" });
      const R = 650;
      const rows = [["电源", "提供电能"], ["用电器", "消耗电能"], ["开关", "控制电路通断"], ["导线", "输送电能"]];
      rows.forEach(([a, b], i) => { T(g, R, 104 + i * 30, a + "：" + b, { size: 19 }); });
      // 断开处
      if (isOpen && a1 > 0){
        const B = BRK[brk], t = sub(a1, 0.4, 1);
        if (s === 1) pulse(g, B, k, "key", 12);
        const lb = brk === "lamp" ? [L1[0], YB + 76] : brk === "wire" ? [XL + 14, 276] : [XR + 40, 300];
        T(g, lb[0], lb[1], BRK_TXT[brk], { size: 19, fill: "key", weight: 600, anchor: brk === "lamp" ? "middle" : "start", opacity: t });
      }
      // 右栏：连接情况
      const lines = (arr, y0, color, op) => arr.forEach((t, i) => T(g, R, y0 + i * 30, t, { size: 20, fill: color, weight: 600, opacity: op }));
      if (a1 > 0) lines(tx.c, 248, "key", sub(a1, 0.5, 1));
      // 第 3 步：电流
      if (a2 > 0){
        if (flowing){
          const path = PATHS[st], len = plen(path), sp = st === "short" ? 16 : 28, tf = s === 2 ? k : (s - 2) + k, off = SPEED[st] * tf;
          const n = Math.floor(len / sp), fade = sub(a2, 0, 0.25);
          for (let i = 0; i < n; i++){ const dd = ((i * sp + off) % len + len) % len, p = along(path, dd);
            if (geo.dist(p, L1) < LR + 4 || geo.dist(p, L2) < LR + 4) continue;
            if (Math.abs(p[0] - XB) < 12 && Math.abs(p[1] - YT) < 4) continue;
            S(g, "circle", { cx: p[0], cy: p[1], r: st === "short" ? 4.2 : 4.6, fill: "main", opacity: fade }); }
          // 方向箭头
          const cen = geo.centroid(path);
          [0.13, 0.5, 0.87].forEach(f => { const dd = f * len, p = along(path, dd), q = along(path, dd + 1), u = geo.unit(geo.sub(q, p));
            let v = [-u[1], u[0]]; if (geo.dot(v, geo.sub(p, cen)) < 0) v = [-v[0], -v[1]];
            const c = geo.add(p, geo.mul(v, 17));
            arrow(g, c[0] - u[0] * 12, c[1] - u[1] * 12, c[0] + u[0] * 12, c[1] + u[1] * 12, "main", 2.6, { head: 10, opacity: sub(a2, 0.3, 0.6) }); });
        } else {
          const B = BRK[brk];
          const t = sub(a2, 0, 0.6);
          if (t > 0){ const c = { switch: [512, 272], wire: [XL - 30, 300], lamp: [L1[0], YB - 36] }[brk], r = 9;
            S(g, "line", { x1: c[0] - r, y1: c[1] - r, x2: c[0] + r, y2: c[1] + r, stroke: "key", "stroke-width": 3.4, "stroke-linecap": "round", opacity: t });
            S(g, "line", { x1: c[0] - r, y1: c[1] + r, x2: c[0] + r, y2: c[1] - r, stroke: "key", "stroke-width": 3.4, "stroke-linecap": "round", opacity: t }); }
        }
        lines(tx.p, 328, "main", sub(a2, 0.4, 1));
      }
      // 第 4 步：用电器工作吗
      if (a3 > 0){
        const op = sub(a3, 0, 0.5);
        const tag = (c, on, br) => T(g, c[0] + (c === L1 ? -LR - 18 : LR + 18), c[1] - 30, on ? (br ? "更亮" : "亮") : "不亮", { size: 19, anchor: c === L1 ? "end" : "start", fill: on ? "key" : "aux", weight: 600, opacity: op });
        tag(L1, st === "closed", false); tag(L2, st === "closed" || st === "bypass", st === "bypass");
        if (st === "short"){ const gg = S(g, "g", { opacity: op });
          for (let i = -1; i <= 1; i++){ const x = XB + i * 16; S(gg, "path", { d: `M${x} ${YT + 96} q 6 -7 0 -14 q -6 -7 0 -14`, fill: "none", stroke: "key", "stroke-width": 2.2, "stroke-linecap": "round" }); }
          T(gg, XB, YT + 122, "发热！", { size: 19, anchor: "middle", fill: "key", weight: 600 }); }
        lines(tx.l, 408, "ink", sub(a3, 0.3, 1));
      }
      // 第 5 步：结论
      if (a4 > 0){
        const gg = S(g, "g", { opacity: a4 }), danger = st === "short";
        S(gg, "rect", { x: 40, y: 506, width: 880, height: 72, rx: 10, fill: "soft" });
        S(gg, "rect", { x: 40, y: 506, width: 6, height: 72, fill: danger ? "key" : "ok" });
        const nm = T(gg, 62, 552, NAME[st], { size: 28, fill: danger ? "key" : "ok", weight: 600, halo: false });
        let w = 28 * NAME[st].length; try { w = nm.getComputedTextLength(); } catch (e) {}
        const def = st === "closed" ? "处处连通，有电流，用电器工作。" : st === "open" ? "某处断开，没有电流，用电器不工作。"
          : st === "short" ? "电流很大，会烧坏电源，绝不允许！" : "电流从导线流过，被短接的用电器不工作。";
        T(gg, 62 + w + 20, 551, def, { size: 21, halo: false, weight: danger ? 600 : 400, fill: danger ? "key" : "ink" });
      }
    }
  };
})());
