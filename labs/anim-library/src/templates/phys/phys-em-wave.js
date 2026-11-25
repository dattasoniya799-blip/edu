/* 电磁波：变化的电流产生电磁波 → 真空中传播、c = 3×10⁸ m/s → c = λf（波形随频率变）→ 电磁波谱 → 应用
 * 频率写成 f = m × 10^e Hz。波形是示意：屏幕上的波长按频率的数量级缩放，不按真实比例。 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, seg, dot, arc, poly, pulse } = JY;
  const C = 3e8, WY = 158, WA = 44, WX0 = 92, WX1 = 900;               // 波形的中线、振幅、左右端
  const BX = 80, BY = 380, BH = 50;                                   // 电磁波谱条
  const BANDS = [
    { n: "无线电波", lo: 1e3, hi: 3e8, w: 160, fill: "mainS", use: ["广播、电视", "无线电通信（对讲机、导航）"] },
    { n: "微波", lo: 3e8, hi: 3e11, w: 115, fill: "okS", use: ["手机通信、卫星通信、Wi-Fi", "雷达、微波炉"] },
    { n: "红外线", lo: 3e11, hi: 3.95e14, w: 115, fill: "keyS", use: ["遥控器、红外测温（测温枪）", "夜视仪、红外线加热"] },
    { n: "可见光", lo: 3.95e14, hi: 7.9e14, w: 90, fill: "shade", use: ["人眼能看见：照明、拍照", "激光、光纤通信"] },
    { n: "紫外线", lo: 7.9e14, hi: 3e16, w: 105, fill: "altS", use: ["杀菌消毒、验钞（使荧光物质发光）", "适量照射促进人体合成维生素 D"] },
    { n: "X 射线", lo: 3e16, hi: 3e19, w: 115, fill: "mainS", use: ["医学透视（拍 X 光片、CT）", "机场安检"] },
    { n: "γ 射线", lo: 3e19, hi: 1e21, w: 100, fill: "okS", use: ["放射治疗（γ 刀治肿瘤）", "工业探伤"] } ];
  const TICKS = ["1 m", "1 mm", "760 nm", "380 nm", "10 nm", "0.01 nm"];  // 各波段分界处的波长
  (() => { let x = BX; BANDS.forEach(b => { b.x0 = x; x += b.w; b.x1 = x; }); })();

  const sig = (v, n = 3) => { const r = Number(v.toPrecision(n)); return num(r, 6); };
  function lenStr(l, html){
    const sup = e => html ? `<sup>${e}</sup>` : `^{${e}}`;
    if (l >= 1000) return sig(l / 1000) + " km";
    if (l >= 1) return sig(l) + " m";
    if (l >= 0.01) return sig(l * 100) + " cm";
    if (l >= 1e-3) return sig(l * 1000) + " mm";
    if (l >= 1e-6) return sig(l * 1e6) + " μm";
    if (l >= 1e-9) return sig(l * 1e9) + " nm";
    const e = Math.floor(Math.log10(l)), m = l / 10 ** e;
    return sig(m) + "×10" + sup(String(e).replace("-", "−")) + " m";
  }
  function derive(P){
    const f = P.m * 10 ** P.e, lg = Math.log10(f), lam = C / f;
    const bi = Math.max(0, BANDS.findIndex(b => f < b.hi)), b = BANDS[bi === -1 ? 6 : bi];
    const t = clamp((lg - Math.log10(b.lo)) / (Math.log10(b.hi) - Math.log10(b.lo)), 0, 1), mx = b.x0 + b.w * t;
    let color = "";
    if (b.n === "可见光"){ const nm = lam * 1e9; color = nm >= 620 ? "红光" : nm >= 590 ? "橙光" : nm >= 570 ? "黄光" : nm >= 495 ? "绿光" : nm >= 450 ? "蓝光" : "紫光"; }
    const lw = 360 * Math.pow(16 / 360, (lg - 3) / 18);                // 屏幕上的波长（示意）
    let fr = "";
    if (f < 1e6) fr = sig(f / 1e3) + " kHz"; else if (f < 1e9) fr = sig(f / 1e6) + " MHz"; else if (f < 1e12) fr = sig(f / 1e9) + " GHz";
    return { f, lg, lam, b, bi, mx, color, lw, fr };
  }
  const textW = (t, sz) => { const u = t.replace(/[`{}^_]/g, ""); let w = 0; for (const ch of u) w += /[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? sz : sz * 0.55; return w; };
  const fT = P => `${num(P.m)}×10^{${P.e}} Hz`, fH = P => `${num(P.m)}×10<sup>${P.e}</sup> Hz`;

  return {
    id: "phys-em-wave", subject: "物理", module: "信息的传递", title: "电磁波",
    desc: "给出电磁波的频率 f = m×10^e Hz，讲电磁波的产生、真空中的速度 c = 3×10⁸ m/s、用 c = λf 算波长（波形随频率变疏密），并在电磁波谱上标出它属于哪个波段和用途。讲电磁波、算波长或判断波段时用。",
    kps: ["电磁波的产生与传播", "电磁波的波速 c = 3×10⁸ m/s", "波速、波长和频率的关系 c = λf", "电磁波谱", "电磁波的应用"],
    params: [
      { key: "m", label: "频率的系数 m（f = m×10^e Hz）", min: 1, max: 9.9, step: 0.1 },
      { key: "e", label: "频率的指数 e", min: 3, max: 20, step: 1 } ],
    presets: [
      { name: "调频广播 100 MHz", p: { m: 1, e: 8 } },
      { name: "手机、Wi-Fi 2.4 GHz", p: { m: 2.4, e: 9 } },
      { name: "红外线", p: { m: 3.5, e: 14 } },
      { name: "可见光（绿光）", p: { m: 5.6, e: 14 } },
      { name: "紫外线", p: { m: 1.5, e: 15 } },
      { name: "X 射线", p: { m: 3, e: 18 } } ],
    stepNames: ["产生", "真空中传播", "波长与频率", "电磁波谱", "应用"],
    dur: [1800, 1800, 1600, 1800, 1300],
    caption(P, s){
      const d = derive(P), fr = d.fr ? `（${d.fr}）` : "", name = d.b.n + (d.color ? `中的${d.color}` : "");
      switch (s){
        case 0: return `导线中有<b>迅速变化的电流</b>时，周围就会产生<b>电磁波</b>，向四面八方传播。广播、手机的天线就是这样发射的。`;
        case 1: return `电磁波的传播<b>不需要介质</b>，在真空中也能传播，速度 <i>c</i> = 3×10<sup>8</sup> m/s，和光速一样。`;
        case 2: return `<i>c</i> = <i>λf</i>。<i>f</i> = ${fH(P)}${fr}，<i>λ</i> = <i>c</i>/<i>f</i> = <b>${lenStr(d.lam, true)}</b>。<i>c</i> 一定，<b>频率越高，波长越短</b>。`;
        case 3: return `按频率（或波长）排列就是<b>电磁波谱</b>。<i>f</i> = ${fH(P)} 的电磁波属于<b>${name}</b>。`;
        default: return `<b>${d.b.n}</b>的用途：${d.b.use.join("；")}。`;
      }
    },
    draw(g, P, s, k){
      const d = derive(P);
      T(g, 24, 38, "电磁波", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);

      // 天线与交流电源
      const ao = sub(a0, 0, 0.3), AX = 62;
      seg(g, [AX, 106], [AX, 244], { width: 3.4, opacity: ao });
      S(g, "circle", { cx: AX, cy: 260, r: 16, fill: "bg", stroke: "ink", "stroke-width": 2.6, opacity: ao });
      T(g, AX, 268, "~", { size: 24, anchor: "middle", weight: 600, halo: false, opacity: ao });
      seg(g, [AX, 276], [AX, 288], { width: 2.6, opacity: ao });
      [[14, 288], [9, 294], [4, 300]].forEach(([w, y]) => seg(g, [AX - w, y], [AX + w, y], { width: 2.2, opacity: ao }));
      // 天线里来回变化的电流
      const ph = s === 0 ? Math.sin(2 * Math.PI * 2.5 * k) : 1, up = ph >= 0;
      if (a0 > 0){
        const amp = s === 0 ? Math.abs(ph) : 1, y0 = 200, L = 46 * Math.max(0.25, amp);
        arrow(g, AX + 16, up ? y0 + L / 2 : y0 - L / 2, AX + 16, up ? y0 - L / 2 : y0 + L / 2, "key", 2.8, { opacity: sub(a0, 0.1, 0.35), head: 10 });
        T(g, AX + 26, 266, "迅速变化的电流", { size: 17, fill: "key", opacity: sub(a0, 0.2, 0.5) });
      }
      // 第 1 步：一圈圈向外的电磁波
      const ringO = a0 * (1 - sub(a1, 0, 0.5));
      if (ringO > 0){
        const ph2 = s === 0 ? k * 2 % 1 : 0;
        for (let i = 0; i < 5; i++){ const r = 46 + (i + ph2) * 52; if (r > 300) continue;
          arc(g, [AX, WY], r, -42, 42, { color: "main", width: 2.6, opacity: ringO * (1 - r / 340) * sub(a0, 0.2 + i * 0.12, 0.35 + i * 0.12) }); }
      }
      // 第 2 步起：波形（按频率缩放的示意）
      if (a1 > 0){
        const t = s === 1 ? ease(sub(a1, 0.2, 1)) : 1, xe = lerp(WX0, WX1, t), n = Math.max(60, Math.ceil((xe - WX0) / d.lw * 14)), pts = [];
        for (let i = 0; i <= n; i++){ const x = WX0 + (xe - WX0) * i / n; pts.push([x, WY - WA * Math.sin(2 * Math.PI * (x - WX0) / d.lw)]); }
        if (xe > WX0 + 1) S(g, "polyline", { points: pts.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), fill: "none", stroke: "main", "stroke-width": 3, "stroke-linejoin": "round", opacity: sub(a1, 0.15, 0.3) });
        seg(g, [WX0, WY], [WX1, WY], { color: "aux", width: 1.6, dash: "4 6", opacity: sub(a1, 0.15, 0.3) * 0.8 });
        if (t >= 1) arrow(g, WX1 + 6, WY, WX1 + 40, WY, "main", 3.2, { opacity: s === 1 ? sub(a1, 0.85, 1) : 1 });
        T(g, 520, 256, "真空中电磁波的速度 `c` = 3×10^{8} m/s", { size: 22, anchor: "middle", fill: "ink", weight: 600, opacity: sub(a1, 0.5, 0.9) });
        T(g, WX1 + 36, WY + 62, "示意图", { size: 15, anchor: "end", fill: "aux", opacity: sub(a1, 0.5, 0.9) });
      }
      // 第 3 步：标出一个波长，c = λf
      if (a2 > 0){
        const lw = d.lw, c0 = WX0 + lw / 4;
        let n = Math.round((470 - c0) / lw); n = Math.min(n, Math.floor((WX1 - c0 - lw) / lw)); n = Math.max(0, n);
        const x1 = c0 + n * lw, x2 = x1 + lw, yb = WY - WA - 12, p = ease(sub(a2, 0, 0.5));
        [x1, x2].forEach(x => seg(g, [x, WY - WA - 3], [x, yb - 7], { color: "key", width: 2, opacity: p }));
        seg(g, [x1, yb], [lerp(x1, x2, p), yb], { color: "key", width: 2.4 });
        T(g, (x1 + x2) / 2, yb - 12, "`λ`", { size: 22, anchor: "middle", fill: "key", weight: 600, opacity: p });
        T(g, 520, 298, `\`c\` = \`λf\`，\`λ\` = \`c\`/\`f\` = 3×10^{8} m/s ÷ ${fT(P)} = ${lenStr(d.lam, false)}`, { size: 22, anchor: "middle", fill: "key", weight: 600, opacity: sub(a2, 0.4, 0.9) });
      }
      // 第 4 步：电磁波谱
      if (a3 > 0){
        BANDS.forEach((b, i) => {
          const o = sub(a3, i * 0.07, i * 0.07 + 0.2); if (o <= 0) return;
          S(g, "rect", { x: b.x0, y: BY, width: b.w, height: BH, fill: b.fill, stroke: "ink", "stroke-width": 1.6, opacity: o });
          T(g, (b.x0 + b.x1) / 2, BY + BH / 2 + 6, b.n, { size: 17, anchor: "middle", halo: false, opacity: o });
          if (i > 0) T(g, b.x0, BY + BH + 22, TICKS[i - 1], { size: 15, anchor: "middle", fill: "aux", opacity: o });
        });
        const to = sub(a3, 0.45, 0.65);
        T(g, BX, BY + BH + 22, "波长 `λ`", { size: 15, anchor: "start", fill: "aux", opacity: to });
        arrow(g, 560, BY + BH + 42, 880, BY + BH + 42, "aux", 2, { opacity: to, head: 10 });
        T(g, 552, BY + BH + 48, "频率越来越高，波长越来越短", { size: 16, anchor: "end", fill: "aux", opacity: to });
        // 标出这个频率
        const mo = sub(a3, 0.6, 1);
        if (mo > 0){
          S(g, "rect", { x: d.b.x0, y: BY, width: d.b.w, height: BH, fill: "none", stroke: "key", "stroke-width": 3.4, opacity: mo });
          const mx = d.mx, ty = BY - 4;
          S(g, "polygon", { points: `${mx},${ty} ${mx - 8},${ty - 14} ${mx + 8},${ty - 14}`, fill: "key", opacity: mo });
          const lab = `${fT(P)}（${d.b.n}${d.color ? "·" + d.color : ""}）`, half = textW(lab, 19) / 2 + 6;
          const lx = clamp(mx, 30 + half, 930 - half);
          T(g, lx, ty - 22, lab, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: mo });
        }
      }
      // 第 5 步：用途
      if (a4 > 0){
        const y0 = 494, o = sub(a4, 0, 0.5);
        S(g, "rect", { x: BX, y: y0, width: 800, height: 84, rx: 10, fill: "soft", opacity: o });
        S(g, "rect", { x: BX, y: y0, width: 6, height: 84, fill: "key", opacity: o });
        T(g, BX + 24, y0 + 50, `${d.b.n}的用途`, { size: 22, fill: "key", weight: 600, halo: false, opacity: o });
        d.b.use.forEach((u, i) => T(g, BX + 200, y0 + 34 + i * 32, "· " + u, { size: 20, halo: false, opacity: sub(a4, 0.25 + i * 0.25, 0.6 + i * 0.25) }));
        if (s === 4) pulse(g, [d.mx, BY + BH / 2], sub(a4, 0, 0.6), "key", 10);
      }
    }
  };
})());
