/* 大气压与托里拆利实验 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, geo, pulse } = JY;
  const MM = 0.34;                       // 每毫米像素
  const LT = 1150, DEP = 35;             // 管长 mm、管口在槽内水银面下的深度 mm
  const X_MAIN = 330, Y_SURF = 500;      // 主管位置、槽内水银面
  const TL = 140, TR = 610, TB = 556, TTOP = 468;   // 水银槽
  const W_IN = 8, W_THICK = 15;          // 管的内半径（像素）
  const PX = 652;                        // 右栏左边
  const LPX = LT * MM, OY = Y_SURF + DEP * MM;
  const HG = "aux", HGO = 0.55;          // 水银的颜色

  // 3 位有效数字的科学计数法（舞台文字用）
  function sciT(v){ const e = Math.floor(Math.log10(v)); const m = v / 10 ** e; return `${m.toFixed(2)}×10^{${e}}`; }
  function sciH(v){ const e = Math.floor(Math.log10(v)); const m = v / 10 ** e; return `${m.toFixed(2)}×10<sup>${e}</sup>`; }
  function build(P){
    const h = P.p0, hpx = h * MM, th = geo.rad(P.tilt);
    const pa = 13.6e3 * 9.8 * h / 1000;
    const Lmm = h / Math.cos(th);
    return { h, hpx, th, pa, Lmm, yTop: Y_SURF - hpx };
  }
  /* 管：O 是管口中心，phi（弧度）是管轴偏离竖直向上的角（向右为正），L 管长，w 内半径。
     local(t, s)：沿轴 t（从管口量起），横向 s */
  function frame(O, phi){ const u = [Math.sin(phi), -Math.cos(phi)], n = [Math.cos(phi), Math.sin(phi)];
    return (t, s) => [O[0] + u[0] * t + n[0] * s, O[1] + u[1] * t + n[1] * s]; }
  const hw = (t, L, w) => t <= L - w ? w : Math.sqrt(Math.max(0, w * w - (t - (L - w)) ** 2));
  // 管内 a ≤ t ≤ b 的区域
  function region(F, L, w, a, b){
    a = clamp(a, 0, L); b = clamp(b, 0, L); if (b - a < 0.3) return null;
    const ts = [a]; const c0 = L - w;
    if (b > c0){ if (a < c0) ts.push(c0); for (let i = 1; i <= 12; i++){ const t = Math.max(a, c0) + (b - Math.max(a, c0)) * i / 12; ts.push(t); } } else ts.push(b);
    const left = ts.map(t => F(t, -hw(t, L, w))), right = ts.slice().reverse().map(t => F(t, hw(t, L, w)));
    return left.concat(right);
  }
  function outline(F, L, w){
    const c0 = L - w, pts = [F(0, -w), F(c0, -w)];
    for (let i = 1; i < 18; i++){ const a = Math.PI * i / 18; pts.push(F(c0 + w * Math.sin(a), -w * Math.cos(a))); }
    pts.push(F(c0, w), F(0, w)); return pts;
  }
  const P2 = pts => pts.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
  function tube(g, O, phi, L, w, o){
    const F = frame(O, phi);
    if (o.vac){ const r = region(F, L, w, o.vac[0], o.vac[1]); if (r) S(g, "polygon", { points: P2(r), fill: "soft", opacity: o.vacO }); }
    if (o.hg){ const r = region(F, L, w, o.hg[0], o.hg[1]); if (r) S(g, "polygon", { points: P2(r), fill: HG, opacity: HGO }); }
    S(g, "polyline", { points: P2(outline(F, L, w)), fill: "none", stroke: o.stroke || "ink", "stroke-width": o.width || 2.6, "stroke-linejoin": "round", "stroke-linecap": "round",
      "stroke-dasharray": o.dash, opacity: o.opacity });
    return F;
  }
  const dimV = (g, x, y0, y1, color, op) => { arrow(g, x, (y0 + y1) / 2, x, y0, color, 2, { head: 10, opacity: op }); arrow(g, x, (y0 + y1) / 2, x, y1, color, 2, { head: 10, opacity: op }); };

  return {
    id: "phys-pressure-atmosphere", subject: "物理", module: "压强", title: "大气压与托里拆利实验",
    desc: "给出当地大气压（mm 水银柱）和玻璃管倾斜角，演示托里拆利实验：灌水银、倒插、管内真空、大气压支持水银柱、p₀ = ρgh 计算，倾斜后水银柱变长而竖直高度不变。讲大气压的测量时用。",
    kps: ["大气压的存在", "托里拆利实验", "标准大气压 760 mm 水银柱", "液体压强公式 p = ρgh 的应用", "水银柱高度与管的粗细、倾斜无关"],
    params: [
      { key: "p0", label: "当地大气压（水银柱高）", min: 700, max: 780, step: 5, unit: "mm" },
      { key: "tilt", label: "玻璃管倾斜角", min: 10, max: 40, step: 5, unit: "°" } ],
    presets: [
      { name: "标准大气压", p: { p0: 760, tilt: 30 } },
      { name: "高山上（气压较低）", p: { p0: 700, tilt: 25 } },
      { name: "管倾斜 40°", p: { p0: 760, tilt: 40 } },
      { name: "气压偏高（780 mm）", p: { p0: 780, tilt: 15 } } ],
    stepNames: ["灌满水银", "倒插入槽", "管内真空", "量高度", "大气压支持", "把管倾斜", "结论"],
    caption(P, s){
      const d = build(P), h = num(d.h);
      switch (s){
        case 0: return `取一根一端封闭、长 1 米多的玻璃管，在管里<b>灌满水银</b>。`;
        case 1: return `用手指堵住管口，把管倒插在水银槽中，再松开手指：管内水银柱<b>下降</b>，降到一定高度就不再下降了。`;
        case 2: return `水银柱上方没有空气，是<b>真空</b>，那里对水银柱没有向下的压强。`;
        case 3: return `量出管内外水银面的<b>竖直高度差</b>：<i>h</i> = ${h} mm。`;
        case 4: return `是管外水银面上的<b>大气压支持着</b>这段水银柱：<i>p</i><sub>0</sub> = <i>ρ</i><sub>水银</sub><i>gh</i> ≈ ${sciH(d.pa)} Pa（<i>g</i> 取 9.8 N/kg）。`
          + (d.h === 760 ? `这就是<b>标准大气压</b>。` : d.h < 760 ? `比标准大气压（760 mm）低。` : `比标准大气压（760 mm）高。`);
        case 5: return `把管倾斜 ${num(P.tilt)}°，管内水银柱变长到约 ${num(d.Lmm, 0)} mm，但<b>竖直高度仍是 ${h} mm</b>。`;
        default: return `换粗一些的管、插得深一些，高度差也不变：<b>水银柱的竖直高度只由大气压决定</b>，与管的粗细、倾斜、插入深浅无关。`;
      }
    },
    draw(g, P, s, k){
      const d = build(P), { hpx, th } = d;
      T(g, 24, 38, "托里拆利实验", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5), a6 = vis(s, k, 6);

      // 水银槽里的水银
      S(g, "rect", { x: TL, y: Y_SURF, width: TR - TL, height: TB - Y_SURF, fill: HG, opacity: HGO });
      T(g, TR - 12, TB - 13, "水银", { size: 17, anchor: "end" });

      // ---- 粗管（结论步）：插得更深，水银面一样高
      if (a6 > 0){
        const O2 = [215, Y_SURF + 40], L2 = O2[1] - 150, tc = O2[1] - (Y_SURF - hpx);
        const gg = S(g, "g", { opacity: easeOut(sub(a6, 0, 0.5)) });
        tube(gg, O2, 0, L2, W_THICK, { hg: [0, tc * ease(sub(a6, 0.2, 0.8)) + (O2[1] - Y_SURF) * (1 - ease(sub(a6, 0.2, 0.8)))], vac: [tc, L2], vacO: 1 });
      }

      // ---- 主管
      const Opre = [X_MAIN, 266 - LPX / 2];                                   // 灌水银时：管口朝上
      const Ofin = [X_MAIN, OY];
      let phi = 0, O = Ofin, full = 1, finger = 0;
      if (s === 0){ phi = Math.PI; O = Opre; full = ease(sub(a0, 0.35, 1)); }
      else if (s === 1){
        const r = ease(sub(a1, 0, 0.5));
        phi = Math.PI * (1 - r);
        const C = [X_MAIN, lerp(266, OY - LPX / 2, r)];                           // 绕中心转、同时下移
        O = [C[0] - Math.sin(phi) * LPX / 2, C[1] + Math.cos(phi) * LPX / 2];
        finger = a1 < 0.58 ? clamp(a1 / 0.08, 0, 1) : 1 - sub(a1, 0.58, 0.66);
      }
      else if (s >= 5) phi = th * ease(a5);
      // 管内水银柱顶（沿管）：竖直高度保持 hpx
      const tFin = (DEP * MM + hpx) / Math.cos(phi);
      let tTop = tFin;
      if (s === 0) tTop = LPX;
      else if (s === 1) tTop = lerp(LPX, tFin, easeOut(sub(a1, 0.62, 1)));
      // 倾斜后留下竖直位置的虚影
      if (a5 > 0) tube(g, Ofin, 0, LPX, W_IN, { stroke: "aux", width: 2, dash: "7 6", opacity: a5 });
      const F = (s === 0)
        ? tube(g, O, phi, LPX, W_IN, { hg: [LPX * (1 - full), LPX], opacity: easeOut(sub(a0, 0, 0.35)) })
        : tube(g, O, phi, LPX, W_IN, { hg: [0, tTop], vac: [tTop, LPX], vacO: a2 });
      if (finger > 0){ S(g, "ellipse", { cx: O[0], cy: O[1], rx: 14, ry: 10, fill: "obj", stroke: "ink", "stroke-width": 2, opacity: finger }); }

      // 水银槽器壁
      S(g, "path", { d: `M${TL} ${TTOP} L${TL} ${TB} L${TR} ${TB} L${TR} ${TTOP}`, fill: "none", stroke: "ink", "stroke-width": 3.4, "stroke-linejoin": "round", "stroke-linecap": "round" });
      S(g, "line", { x1: TL - 30, y1: TB + 3, x2: TR + 30, y2: TB + 3, stroke: "ink", "stroke-width": 2 });

      // ---- 真空
      if (a2 > 0 && s >= 2){
        const tm = (tTop + LPX) / 2, c = F(tm, W_IN + 12), n = [Math.cos(phi), Math.sin(phi)];
        T(g, c[0] + n[0] * 4, c[1] + 7, "真空", { size: 20, fill: "key", weight: 600, opacity: a2 });
        if (s === 2) pulse(g, F(tm, 0), a2, "key", 6);
      }

      // ---- 竖直高度 h
      const yTop = Y_SURF - hpx, xD = 118;
      if (a3 > 0){
        const top = F(tTop, 0), op = a3;
        const gg = S(g, "g", { opacity: op });
        S(gg, "line", { x1: xD - 10, y1: yTop, x2: lerp(xD, top[0], ease(sub(a3, 0, 0.5))), y2: yTop, stroke: "aux", "stroke-width": 2, "stroke-dasharray": "7 6" });
        S(gg, "line", { x1: xD - 10, y1: Y_SURF, x2: TL, y2: Y_SURF, stroke: "aux", "stroke-width": 2, "stroke-dasharray": "7 6" });
        if (a3 > 0.3) dimV(gg, xD, Y_SURF, Y_SURF - hpx * 1, "key", sub(a3, 0.3, 0.7));
        const ym = Y_SURF - hpx / 2;
        T(gg, xD - 12, ym - 4, "`h`", { size: 22, anchor: "end", fill: "key", weight: 600, opacity: sub(a3, 0.5, 1) });
        T(gg, xD - 12, ym + 22, num(d.h) + " mm", { size: 19, anchor: "end", fill: "key", weight: 600, opacity: sub(a3, 0.5, 1) });
      }
      // 右栏
      let py = 104;
      if (a3 > 0){ T(g, PX, py, "水银柱高 `h` = " + num(d.h) + " mm", { size: 21, opacity: sub(a3, 0.4, 1), halo: false }); }
      py += 50;

      // ---- 大气压
      if (a4 > 0){
        const len = 36 * d.h / 760 * easeOut(sub(a4, 0, 0.5));
        [176, 268, 430, 500, 570].forEach(x => arrow(g, x, Y_SURF - 6 - len, x, Y_SURF - 2, "main", 3, { head: 11, opacity: a4 > 0 ? 1 : 0 }));
        T(g, 535, Y_SURF - 50 - 6, "大气压 `p`_{0}", { size: 19, anchor: "middle", fill: "main", weight: 600, opacity: sub(a4, 0.3, 0.6) });
        const gg = S(g, "g", { opacity: sub(a4, 0.4, 1) });
        T(gg, PX, py, "`p`_{0} = `ρ`_{水银}`gh`", { size: 22, fill: "main", weight: 600, halo: false });
        T(gg, PX, py + 34, "= 13.6×10^{3} kg/m^{3} × 9.8 N/kg", { size: 19, halo: false });
        T(gg, PX + 13, py + 66, "× " + num(d.h / 1000, 3) + " m ≈ " + sciT(d.pa) + " Pa", { size: 19, halo: false });
        if (d.h === 760) T(gg, PX, py + 100, "（1 标准大气压）", { size: 19, fill: "ok", weight: 600, halo: false });
      }
      py += 140;

      // ---- 倾斜
      if (a5 > 0 && P.tilt > 0){
        const ts = DEP * MM / Math.cos(phi), A = F(ts, W_IN + 14), B = F(tTop, W_IN + 14), op = sub(a5, 0.5, 1);
        if (op > 0){
          const gg = S(g, "g", { opacity: op });
          arrow(gg, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, B[0], B[1], "alt", 2, { head: 10 });
          arrow(gg, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, A[0], A[1], "alt", 2, { head: 10 });
          const m = F((ts + tTop) / 2, W_IN + 26);
          T(gg, m[0], m[1] + 7, "`L` ≈ " + num(d.Lmm, 0) + " mm", { size: 19, fill: "alt", weight: 600 });
        }
        const g2 = S(g, "g", { opacity: op });
        T(g2, PX, py, "倾斜 " + num(P.tilt) + "° 后：", { size: 20, halo: false });
        T(g2, PX, py + 32, "水银柱长 `L` ≈ " + num(d.Lmm, 0) + " mm", { size: 20, fill: "alt", halo: false });
        T(g2, PX, py + 64, "竖直高度仍是 " + num(d.h) + " mm", { size: 20, fill: "key", halo: false });
      }

      // ---- 结论
      if (a6 > 0){
        const gg = S(g, "g", { opacity: sub(a6, 0.5, 1) }), y0 = 424;
        S(gg, "rect", { x: PX - 14, y: y0, width: 300, height: 128, rx: 8, fill: "soft" });
        S(gg, "rect", { x: PX - 14, y: y0, width: 6, height: 128, fill: "ok" });
        T(gg, PX + 4, y0 + 36, "竖直高度 `h` 只由", { size: 21, fill: "ok", weight: 600, halo: false });
        T(gg, PX + 4, y0 + 70, "大气压决定，与管的粗细、", { size: 19, halo: false });
        T(gg, PX + 4, y0 + 102, "倾斜、插入深浅都无关", { size: 19, halo: false });
      }
    }
  };
})());
