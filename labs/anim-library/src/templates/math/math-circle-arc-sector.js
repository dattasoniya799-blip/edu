/* 弧长与扇形面积（结果保留 π），可选：弓形面积 = 扇形 ∓ 三角形 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, dot, circle, arc, labelPt, pulse, card, fracT } = JY;

  const OX = 285, OY = 318, RP = 188;
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b){ [a, b] = [b, a % b]; } return a || 1; };
  const red = (a, b) => { const g = gcd(a, b); return { a: a / g, b: b / g }; };
  /* 系数 a/b 乘上 tail（如 "π"、"√3"）：返回 { s: 行内写法, n, d } */
  const term = (f, tail) => { const top = (f.a === 1 && tail ? "" : String(f.a)) + tail; return f.b === 1 ? { s: top } : { n: top, d: String(f.b) }; };
  const SIN = { 30: [1, 2, 1], 45: [1, 2, 2], 60: [1, 2, 3], 90: [1, 1, 1], 120: [1, 2, 3], 135: [1, 2, 2], 150: [1, 2, 1] };
  const pt = deg => [OX + RP * Math.cos(geo.rad(deg)), OY + RP * Math.sin(geo.rad(deg))];

  function build(P){
    const r = P.r, n = P.n, a0 = -90 - n / 2, a1 = -90 + n / 2;
    const fl = red(n * r, 180), fs = red(n * r * r, 360);
    const l = n * Math.PI * r / 180, Sf = n * Math.PI * r * r / 360;
    const m = n <= 180 ? n : 360 - n, St = 0.5 * r * r * Math.sin(geo.rad(m));
    const sv = SIN[m], tri = n === 180 ? { s: "0" } : sv ? term(red(r * r * sv[0], 2 * sv[1]), sv[2] === 1 ? "" : "√" + sv[2]) : null;
    const Sseg = n < 180 ? Sf - St : n > 180 ? Sf + St : Sf;
    return { r, n, a0, a1, A: pt(a0), B: pt(a1), O: [OX, OY], fl, fs, l, Sf, St, tri, Sseg, L: term(fl, "π"), SF: term(fs, "π") };
  }
  const plain = t => t.s != null ? t.s : `${t.n}/${t.d}`;
  const html = t => t.s != null ? t.s : JY.fracH(t.n, t.d);

  /* 一行公式：parts 里字符串是文字，{n,d} 是竖式分数。x 起点，y 文字基线 */
  function inl(g, x, y, parts, o = {}){
    const size = o.size || 20, gg = S(g, "g", { opacity: o.opacity });
    let cx = x;
    for (const p of parts){
      if (typeof p === "string"){ if (!p) continue; const t = T(gg, cx, y, p, { size, fill: o.fill, weight: o.weight, halo: false }); t.style.whiteSpace = "pre";
        let w = p.replace(/[`_^{}]/g, "").length * size * 0.55; try { w = t.getComputedTextLength(); } catch (e) {} cx += w; }
      else if (p.s != null){ const t = T(gg, cx, y, p.s, { size, fill: o.fill, weight: o.weight, halo: false }); let w = p.s.length * size * 0.55; try { w = t.getComputedTextLength(); } catch (e) {} cx += w; }
      else { const fg = S(gg, "g", {}); const w = fracT(fg, 0, y - size * 0.33, p.n, p.d, { size, fill: o.fill, weight: o.weight, halo: false });
        fg.setAttribute("transform", `translate(${cx + w / 2 + 3} 0)`); cx += w + 6; }
    }
    return cx - x;
  }

  return {
    id: "math-circle-arc-sector", subject: "数学", module: "圆", title: "弧长与扇形面积",
    desc: "给出半径 r 和圆心角 n°，画出扇形，说明它占整圆的 n/360，推出弧长 l = nπr/180、扇形面积 S = nπr²/360 = ½lr（结果保留 π）；可选再算弓形面积 = 扇形面积 ∓ 三角形面积。求弧长、扇形面积、阴影（弓形）面积时用。",
    kps: ["弧长公式 l = nπr/180", "扇形面积公式 S = nπr²/360 = ½lr", "弓形面积（扇形面积减三角形面积）", "求阴影部分面积", "扇形的周长"],
    params: [
      { key: "r", label: "半径 r", min: 1, max: 12, step: 1 },
      { key: "n", label: "圆心角 n", min: 20, max: 340, step: 5, unit: "°" },
      { key: "seg", label: "算弓形面积", type: "bool" } ],
    presets: [
      { name: "r = 6，n = 60°", p: { r: 6, n: 60, seg: false } },
      { name: "弓形面积（120°）", p: { r: 6, n: 120, seg: true } },
      { name: "直角扇形的弓形", p: { r: 4, n: 90, seg: true } },
      { name: "优弧所对的扇形", p: { r: 3, n: 240, seg: false } },
      { name: "优弧弓形（300°）", p: { r: 2, n: 300, seg: true } },
      { name: "圆心角 50°", p: { r: 9, n: 50, seg: true } } ],
    stepNames: ["画圆", "扇形", "占整圆几分之几", "弧长", "扇形面积", "弓形 / 周长"],
    caption(P, s){
      const b = build(P), n = P.n, r = P.r;
      switch (s){
        case 0: return `画半径 <i>r</i> = ${r} 的⊙<i>O</i>。整个圆周长 2π<i>r</i>，面积 π<i>r</i><sup>2</sup>，对应的圆心角是 360°。`;
        case 1: return `两条半径 <i>OA</i>、<i>OB</i> 和弧 <i>AB</i> 围成<b>扇形</b>，它的圆心角 ∠<i>AOB</i> = ${n}°。`;
        case 2: return `1° 的圆心角对应整圆的 ${JY.fracH(1, 360)}，${n}° 的扇形就占整个圆的 ${JY.fracH(n, 360)}${red(n, 360).b !== 360 ? " = " + html(term(red(n, 360), "")) : ""}。`;
        case 3: return `弧长 = 圆周长 × ${JY.fracH(n, 360)}：<b><i>l</i> = ${JY.fracH("<i>n</i>π<i>r</i>", 180)}</b> = ${html(b.L)}（≈ ${num(b.l)}）。`;
        case 4: return `扇形面积 = 圆面积 × ${JY.fracH(n, 360)}：<b><i>S</i> = ${JY.fracH("<i>n</i>π<i>r</i><sup>2</sup>", 360)} = ½<i>lr</i></b> = ${html(b.SF)}（≈ ${num(b.Sf)}）。`;
        default:
          if (!P.seg) return `扇形的周长 = 两条半径 + 弧长 = 2<i>r</i> + <i>l</i> = ${2 * r} + ${html(b.L)} ≈ ${num(2 * r + b.l)}。`;
          if (n === 180) return `<i>AB</i> 是直径，弓形就是半圆，<b>弓形面积 = 扇形面积</b> = ${html(b.SF)}。`;
          return n < 180 ? `连接 <i>AB</i>。<b>弓形面积 = 扇形面积 − △<i>OAB</i> 的面积</b> ≈ ${num(b.Sseg)}。阴影面积常这样“割补”着算。`
            : `连接 <i>AB</i>。优弧所对的<b>弓形面积 = 扇形面积 + △<i>OAB</i> 的面积</b> ≈ ${num(b.Sseg)}。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { A, B, O, a0, a1 } = b, n = P.n, r = P.r, big = n > 180;
      T(g, 24, 38, "弧长与扇形面积", { size: 27, fill: "main", weight: 600, halo: false });
      const v0 = vis(s, k, 0), v1 = vis(s, k, 1), v2 = vis(s, k, 2), v3 = vis(s, k, 3), v4 = vis(s, k, 4), v5 = vis(s, k, 5);

      // 右侧板书
      const X = 598; let Y = 108;
      card(g, 582, 70, 356, 438, { opacity: v0 });
      const row = (parts, op, h, o = {}) => { const y = Y; Y += h; if (op > 0.01) inl(g, X, y, parts, { opacity: op, ...o }); };

      // ---- 图 ----
      const segShow = P.seg && n !== 180;
      // 第 3 步：其余部分（浅底）与同样大小的扇形
      if (v2 > 0){
        arc(g, O, RP, a1, a0 + 360, { color: "none", fill: "soft", sector: true, opacity: sub(v2, 0, 0.5) });
        if (360 % n === 0 && n >= 30 && n <= 120) for (let j = 1; j < 360 / n; j++){ const q = pt(a1 + j * n); seg(g, O, q, { color: "aux", width: 1.8, dash: "6 6", opacity: sub(v2, 0.2 + j * 0.05, 0.6 + j * 0.05) }); }
      }
      // 第 2 步起：扇形底色（第 6 步算弓形时淡出，换成弓形与三角形）
      const fanOp = v1 > 0 ? sub(v1, 0.4, 1) * (segShow ? 1 - 0.85 * sub(v5, 0, 0.4) : 1) : 0;
      if (fanOp > 0) arc(g, O, RP, a0, a1, { color: "none", fill: v4 > 0 ? "keyS" : "mainS", sector: true, opacity: fanOp });
      if (segShow && v5 > 0){
        S(g, "polygon", { points: `${O[0]},${O[1]} ${A[0]},${A[1]} ${B[0]},${B[1]}`, fill: "okS", opacity: sub(v5, 0.2, 0.6) });
        arc(g, O, RP, a0, a1, { color: "none", fill: "altS", opacity: sub(v5, 0.4, 0.8) });
      }
      // 第 1 步：圆、圆心、半径 r
      circle(g, O, RP, { progress: ease(sub(v0, 0, 0.6)), start: a0, width: 2.4 });
      seg(g, O, A, { progress: ease(sub(v0, 0.5, 0.9)), width: 2.6, color: v1 > 0 ? "key" : "ink" });
      // 第 2 步：另一条半径 + 圆心角
      if (v1 > 0){
        seg(g, O, B, { color: "key", progress: ease(sub(v1, 0, 0.4)) });
        const ar = big ? 40 : 32, sweep = sub(v1, 0.3, 0.8);
        if (sweep > 0) arc(g, O, ar, a0, a0 + n * sweep, { color: "key", width: 2.2 });
        let lr = big ? 66 : Math.min(0.72 * RP, Math.max(56, 24 / Math.tan(geo.rad(n / 4))));
        if (P.seg && n < 180){ const d = RP * Math.cos(geo.rad(n / 2)); if (Math.abs(lr - d) < 18) lr = Math.max(d + 24, ar + 22); }   // 别压在弦 AB 上
        if (sweep >= 1) T(g, OX, OY - lr + 6, num(n) + "°", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(v1, 0.8, 1) });
      }
      // 第 4 步：弧 AB
      if (v3 > 0){
        arc(g, O, RP, a0, a0 + n * ease(sub(v3, 0, 0.6)), { color: "main", width: 5 });
        T(g, OX, OY - RP - 16, "`l`", { size: 22, anchor: "middle", fill: "main", weight: 600, opacity: sub(v3, 0.5, 1) });
      }
      // 第 6 步：弦 AB 或者扇形的边界
      if (v5 > 0){
        if (P.seg){ if (n !== 180) seg(g, A, B, { color: "alt", width: 2.8, progress: ease(sub(v5, 0, 0.4)) }); }
        else { const t = sub(v5, 0, 0.6); seg(g, O, A, { color: "key", width: 4.5, opacity: t }); seg(g, O, B, { color: "key", width: 4.5, opacity: t }); arc(g, O, RP, a0, a1, { color: "key", width: 5, opacity: t }); }
      }
      // 半径标注：写在空的那一侧
      if (v0 > 0.6){
        const u = geo.unit(geo.sub(A, O)), nrm = [-u[1], u[0]], mid = geo.lerp(O, A, 0.55);
        const toFan = geo.dot(nrm, geo.sub(pt(-90), mid)) > 0 ? 1 : -1, side = big ? toFan : -toFan;
        const off = 10 + 27 * Math.abs(nrm[0]) + 11 * Math.abs(nrm[1]);
        T(g, mid[0] + nrm[0] * off * side, mid[1] + nrm[1] * off * side + 7, "`r` = " + r, { size: 19, anchor: "middle", fill: "ink", opacity: sub(v0, 0.7, 1) });
      }
      // 点
      dot(g, O, { r: 4.5, opacity: sub(v0, 0, 0.3) });
      labelPt(g, O, "`O`", { dir: big ? [-1, 0] : [0, 1], dist: big ? 22 : 20, opacity: sub(v0, 0, 0.3) });
      const tan = (deg, sgn) => { const rr = geo.rad(deg); return [Math.cos(rr) + sgn * Math.sin(rr) * 0.8, Math.sin(rr) - sgn * Math.cos(rr) * 0.8]; };
      if (v0 > 0.5){ dot(g, A, { r: 4, opacity: sub(v0, 0.6, 0.9) }); labelPt(g, A, "`A`", { dir: tan(a0, 1), dist: 20, opacity: sub(v0, 0.6, 0.9) }); }
      if (v1 > 0){ dot(g, B, { r: 4, opacity: sub(v1, 0, 0.4) }); labelPt(g, B, "`B`", { dir: tan(a1, -1), dist: 20, opacity: sub(v1, 0, 0.4) }); }
      if (s === 1) pulse(g, O, sub(v1, 0.3, 0.8), "key", 8);

      // ---- 板书 ----
      row([`半径 \`r\` = ${r}`], sub(v0, 0.5, 1), 36);
      row([`圆心角 \`n\` = ${n}°`], sub(v1, 0.5, 1), 50, { fill: "key" });
      const f = red(n, 360);
      row(["占整个圆的 ", { n: String(n), d: "360" }, ...(f.b !== 360 ? [" = ", term(f, "")] : [])], sub(v2, 0.4, 1), 54);
      row(["弧长 `l` = ", { n: "`n`π`r`", d: "180" }, " = ", b.L], sub(v3, 0.4, 1), 54, { fill: "main", weight: 600 });
      row(["扇形面积 `S` = ", { n: "`n`π`r`^{2}", d: "360" }, " = ", b.SF], sub(v4, 0.2, 0.7), 46, { fill: "key", weight: 600 });
      row(["也可以写成 `S` = ", { n: "1", d: "2" }, "`lr`"], sub(v4, 0.6, 1), 52);
      if (P.seg){
        if (n === 180) row(["`AB` 是直径，弓形就是半圆"], sub(v5, 0.3, 0.7), 36);
        else {
          row(["△`OAB` 的面积 ", b.tri ? "= " : "≈ ", b.tri || num(b.St)], sub(v5, 0.3, 0.6), b.tri && b.tri.n ? 50 : 38, { fill: "ok" });
          row([`弓形 = 扇形 ${n < 180 ? "−" : "+"} △\`OAB\``], sub(v5, 0.45, 0.75), 46, { fill: "alt", weight: 600 });
        }
        const exact = n === 180 ? [b.SF] : b.tri ? [b.SF, n < 180 ? " − " : " + ", b.tri] : [];
        row([exact.length ? "弓形面积 = " : "弓形面积 ", ...exact, exact.length ? " ≈ " : "≈ ", num(b.Sseg)], sub(v5, 0.6, 1), 40, { fill: "alt", weight: 600 });
      } else {
        row(["扇形周长 = 2`r` + `l`"], sub(v5, 0.3, 0.7), 46, { fill: "key" });
        row([`= ${2 * r} + `, b.L, ` ≈ ${num(2 * r + b.l)}`], sub(v5, 0.5, 1), 40, { fill: "key", weight: 600 });
      }
    }
  };
})());
