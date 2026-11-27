/* 压力的作用效果与压强：小桌—海绵实验，凹陷深度按压强（同一比例）画，最后用 p = F/S 计算 */
JY.register((() => {
  const { S, T, fracT, ease, easeOut, clamp, lerp, vis, sub, num, poly, seg, pulse } = JY;
  const CX = [170, 480, 790], Y0 = 290, SW = 240, SH = 80, DMAX = 46, TW = 150, TH = 14, LH = 80, WW = 52;
  const NAME = ["甲", "乙", "丙"], DESC = ["桌腿朝下", "桌腿朝下，加砝码", "桌面朝下，加砝码"];

  /* x>0 写成 a×10^{n}（T 的写法）；整十整百不写成科学记数 */
  function sciT(x){
    let e = Math.floor(Math.log10(x) + 1e-9), m = Math.round(x / 10 ** e * 1000) / 1000;
    if (m >= 10){ m /= 10; e += 1; }
    return num(m, 3) + "×10^{" + (e < 0 ? "−" + (-e) : e) + "}";
  }
  /* 压强的写法：≥ 10⁴ Pa 用科学记数法，并标出是否约等 */
  function pFmt(p){
    if (p >= 1e4){ let e = Math.floor(Math.log10(p) + 1e-9), m = p / 10 ** e, mr = Math.round(m * 1000) / 1000; if (mr >= 10){ mr /= 10; e += 1; m /= 10; }
      return { s: num(mr, 3) + "×10^{" + e + "}", ap: Math.abs(mr - m) > 1e-9 }; }
    const r = Math.round(p * 10) / 10; return { s: num(r, 1), ap: Math.abs(r - p) > 1e-9 };
  }
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>").replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");

  function build(P){
    const F = [P.Gt, P.Gt + P.Gw, P.Gt + P.Gw], Sa = [P.Sl, P.Sl, P.St];
    const p = F.map((f, i) => f / (Sa[i] * 1e-4));                       // Pa
    const pm = Math.max(...p), d = p.map(x => Math.max(1.5, DMAX * x / pm)); // 凹陷深度与压强成正比（同一比例）
    const lw = 5 + P.Sl * 0.6;                                              // 桌腿画的粗细随桌腿面积变
    return { F, Sa, p, d, lw, legOff: TW / 2 - 12 - lw / 2, wh: 20 + P.Gw * 1.5 };
  }

  /* 一个物体从上往下压出凹陷的海绵：返回海绵顶面折线 */
  function spongeTop(cx, B, i, dd){
    const pts = [[cx - SW / 2, Y0]], w = 5 + dd * 0.6;
    const dent = (a, b) => { pts.push([a - w, Y0], [a, Y0 + dd], [b, Y0 + dd], [b + w, Y0]); };
    if (i < 2){ dent(cx - B.legOff - B.lw / 2, cx - B.legOff + B.lw / 2); dent(cx + B.legOff - B.lw / 2, cx + B.legOff + B.lw / 2); }
    else dent(cx - TW / 2, cx + TW / 2);
    pts.push([cx + SW / 2, Y0]); return pts;
  }
  function weight(g, cx, yb, h){
    poly(g, [[cx - WW / 2, yb], [cx - WW / 2, yb - h], [cx + WW / 2, yb - h], [cx + WW / 2, yb]], { fill: "aux", width: 2.2 });
    poly(g, [[cx - 8, yb - h], [cx - 8, yb - h - 8], [cx + 8, yb - h - 8], [cx + 8, yb - h]], { fill: "aux", width: 2 });
  }
  function rect(g, x0, y0, x1, y1, o = {}){ return poly(g, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { fill: o.fill || "soft", width: o.width || 2.4, stroke: o.stroke }); }

  function drawScene(g, P, B, i, a, hi){
    const cx = CX[i], t1 = ease(sub(a, 0, 0.5)), t2 = easeOut(sub(a, 0.45, 1)), dd = B.d[i] * t2, yo = -40 * (1 - t1);
    // 海绵
    const top = spongeTop(cx, B, i, a > 0 ? dd : 0);
    poly(g, [...top, [cx + SW / 2, Y0 + SH], [cx - SW / 2, Y0 + SH]], { fill: "obj", width: 2.2 });
    if (hi > 0){
      seg(g, [cx - SW / 2 - 14, Y0], [cx + SW / 2 + 14, Y0], { color: "aux", width: 2, dash: "6 5", opacity: hi });
      poly(g, top, { close: false, stroke: "key", width: 3.2, opacity: hi });
    }
    if (a <= 0) return;
    const ga = S(g, "g", { opacity: clamp(a * 4, 0, 1) });
    if (i < 2){
      const yb = Y0 + dd + yo;
      [-1, 1].forEach(sg => rect(ga, cx + sg * B.legOff - B.lw / 2, yb - LH, cx + sg * B.legOff + B.lw / 2, yb));
      rect(ga, cx - TW / 2, yb - LH - TH, cx + TW / 2, yb - LH);
      if (i === 1) weight(ga, cx, yb - LH - TH, B.wh);
    } else {
      const yb = Y0 + dd + yo;
      rect(ga, cx - TW / 2, yb - TH, cx + TW / 2, yb);
      [-1, 1].forEach(sg => rect(ga, cx + sg * B.legOff - B.lw / 2, yb - TH - LH, cx + sg * B.legOff + B.lw / 2, yb - TH));
      weight(ga, cx, yb - TH, B.wh);
    }
    T(g, cx, 80, NAME[i] + "：" + DESC[i], { size: 19, anchor: "middle", opacity: sub(a, 0, 0.3) });
    T(g, cx, 404, "`F` = " + num(B.F[i]) + " N，`S` = " + num(B.Sa[i]) + " cm^{2}", { size: 19, anchor: "middle", opacity: sub(a, 0.5, 1) });
  }

  /* 一行里依次排文字和竖式分数，整体居中 */
  function row(g, cx, y, items, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), size = o.size || 20; let x = 0;
    for (const it of items){
      if (typeof it === "string"){ const t = T(gg, x, y + size * 0.33, it, { size, fill: o.fill, weight: o.weight, halo: false }); x += t.getComputedTextLength(); }
      else if (it.gap) x += it.gap;
      else if (it.text){ const t = T(gg, x, y + size * 0.33, it.text, { size, fill: it.fill || o.fill, weight: it.weight || o.weight, halo: false }); x += t.getComputedTextLength(); }
      else { const fg = S(gg, "g", {}); const w = fracT(fg, 0, y, it.top, it.bot, { size: size * 0.9, fill: o.fill, halo: false }); fg.setAttribute("transform", `translate(${x + w / 2 + 3},0)`); x += w + 6; }
    }
    gg.setAttribute("transform", `translate(${cx - x / 2},0)`);
    return x;
  }

  return {
    id: "phys-pressure-solid", subject: "物理", module: "压强", title: "压力的作用效果与压强",
    desc: "小桌和海绵的实验：桌腿朝下、加砝码、桌面朝下三种情况，海绵凹陷深浅按压强成比例画出；再用 p = F/S 算出压强（含 cm² 化 m²），最后举增大、减小压强的例子。讲压力作用效果的探究实验和压强计算时用。",
    kps: ["压力的作用效果与哪些因素有关（控制变量法、转换法）", "压强的定义式 p = F/S", "压强的单位与面积单位换算", "增大和减小压强的方法"],
    params: [
      { key: "Gt", label: "小桌重", min: 2, max: 6, step: 0.5, unit: "N" },
      { key: "Gw", label: "砝码重", min: 2, max: 20, step: 1, unit: "N" },
      { key: "Sl", label: "桌腿总面积", min: 2, max: 16, step: 1, unit: "cm²" },
      { key: "St", label: "桌面面积", min: 100, max: 500, step: 50, unit: "cm²" } ],
    presets: [
      { name: "标准实验", p: { Gt: 3, Gw: 10, Sl: 8, St: 300 } },
      { name: "砝码较轻", p: { Gt: 4, Gw: 3, Sl: 8, St: 300 } },
      { name: "桌腿很细", p: { Gt: 2, Gw: 15, Sl: 2, St: 400 } },
      { name: "桌腿较粗、桌面较小", p: { Gt: 5, Gw: 20, Sl: 16, St: 100 } } ],
    stepNames: ["桌腿朝下", "加砝码", "桌面朝下", "比较凹陷", "得出结论", "计算压强", "增减压强"],
    caption(P, s){
      const B = build(P), F = n => num(B.F[n]), r = B.d[2] / B.d[1];
      switch (s){
        case 0: return `小桌桌腿朝下放在海绵上，海绵被压下去。压力等于小桌重：<i>F</i> = ${F(0)} N，受力面积是四条桌腿的面积 ${num(P.Sl)} cm²。`;
        case 1: return `桌上再放 ${num(P.Gw)} N 的砝码：压力增大到 ${F(1)} N，受力面积不变，海绵<b>陷得更深</b>。`;
        case 2: return `把小桌翻过来桌面朝下，砝码不变：压力仍是 ${F(2)} N，受力面积变成 ${num(P.St)} cm²，海绵${r < 0.15 ? "<b>几乎不凹陷</b>" : "<b>凹陷变浅</b>"}。`;
        case 3: return `比较凹陷：甲、乙受力面积相同，压力大的乙陷得深；乙、丙压力相同，受力面积小的乙陷得深。`;
        case 4: return `结论：<b>压力越大、受力面积越小，压力的作用效果越明显</b>。`;
        case 5: { const q = pFmt(B.p[1]); return `用压强表示压力的作用效果：<i>p</i> = <i>F</i>/<i>S</i>，面积要化成 m²。乙中 <i>p</i> ${q.ap ? "≈" : "="} ${html(q.s)} Pa。`; }
        default: return `<b>增大压强</b>：增大压力或减小受力面积；<b>减小压强</b>：减小压力或增大受力面积。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P);
      T(g, 24, 38, "压力的作用效果", { size: 27, fill: "main", weight: 600, halo: false });
      const a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);
      // 三组实验（海绵先摆好，各步依次放上小桌）
      for (let i = 0; i < 3; i++) drawScene(g, P, B, i, vis(s, k, i), sub(a3, 0, 0.5));
      S(g, "line", { x1: 30, y1: Y0 + SH + 2, x2: 930, y2: Y0 + SH + 2, stroke: "ink", "stroke-width": 2 });

      // 第 4 步：两两比较
      if (a3 > 0){
        const o = sub(a3, 0.3, 1) * (1 - a5), br = (x0, x1, txt) => {
          poly(g, [[x0, 448], [x0, 458], [x1, 458], [x1, 448]], { close: false, stroke: "key", width: 2, opacity: o });
          T(g, (x0 + x1) / 2, 486, txt, { size: 18, anchor: "middle", fill: "key", opacity: o });
        };
        if (o > 0){
          br(CX[0] + 10, CX[1] - 10, "受力面积相同：压力越大，凹陷越深");
          br(CX[1] + 10, CX[2] - 10, "压力相同：受力面积越小，凹陷越深");
        }
      }
      // 第 5 步：结论
      if (a4 > 0 && a5 < 1){
        const gg = S(g, "g", { opacity: a4 * (1 - a5) });
        S(gg, "rect", { x: 150, y: 500, width: 660, height: 84, rx: 10, fill: "soft" });
        T(gg, 480, 532, "压力的作用效果与压力大小和受力面积有关：", { size: 21, anchor: "middle", halo: false });
        T(gg, 480, 566, "压力越大、受力面积越小，作用效果越明显", { size: 22, anchor: "middle", fill: "key", weight: 600, halo: false });
      }
      // 第 6 步：p = F/S，各组压强
      if (a5 > 0){
        for (let i = 0; i < 3; i++){ const q = pFmt(B.p[i]);
          T(g, CX[i], 432, "`p` " + (q.ap ? "≈" : "=") + " " + q.s + " Pa", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(a5, 0.15 + i * 0.12, 0.45 + i * 0.12) }); }
        if (s === 5) pulse(g, [CX[1], 432], sub(a5, 0.5, 1), "key", 30);
        const o = sub(a5, 0.3, 0.8) * (1 - a6), q = pFmt(B.p[1]);
        if (o > 0){
          row(g, 480, 482, ["压强", { gap: 8 }, "`p` =", { gap: 4 }, { top: "`F`", bot: "`S`" }, { gap: 36 }, "单位：帕斯卡（Pa），1 Pa = 1 N/m^{2}"], { size: 21, opacity: o });
          row(g, 480, 548, ["乙：`S` = " + num(P.Sl) + " cm^{2} = " + sciT(P.Sl * 1e-4) + " m^{2}", { gap: 30 }, "`p` =", { gap: 4 },
            { top: num(B.F[1]) + " N", bot: sciT(P.Sl * 1e-4) + " m^{2}" }, { gap: 4 }, { text: (q.ap ? "≈ " : "= ") + q.s + " Pa", fill: "key", weight: 600 }], { size: 21, opacity: o });
        }
      }
      // 第 7 步：增大和减小压强的例子
      if (a6 > 0){
        const box = (x, col, head, lines, o) => { const gg = S(g, "g", { opacity: o });
          S(gg, "rect", { x, y: 452, width: 430, height: 132, rx: 10, fill: "soft" });
          S(gg, "rect", { x, y: 452, width: 6, height: 132, fill: col });
          T(gg, x + 22, 484, head, { size: 21, fill: col, weight: 600, halo: false });
          lines.forEach((l, j) => T(gg, x + 22, 518 + j * 32, l, { size: 18, halo: false })); };
        box(40, "key", "增大压强：增大 `F` 或减小 `S`", ["刀刃磨得很薄、图钉尖做得很尖", "压路机的碾子做得很重"], sub(a6, 0.2, 0.6));
        box(490, "ok", "减小压强：减小 `F` 或增大 `S`", ["书包带做得较宽、铁轨下铺枕木", "坦克装履带、货车限制载重"], sub(a6, 0.5, 0.9));
      }
    }
  };
})());
