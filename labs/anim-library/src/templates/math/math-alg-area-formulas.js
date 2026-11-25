/* 乘法公式的面积解释：(a+b)²、(a−b)²、(a+b)(a−b)、(a+b)(c+d) */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, num, geo, seg, poly, pulse, card } = JY;
  const BX0 = 100, BY0 = 104, BW = 395, BH = 424;     // 左侧图形区（四周留出尺寸标注的位置）
  const PX = 580, PW = 355;                           // 右侧算式区
  const NAMES = { sum2: "完全平方公式（和）", diff2: "完全平方公式（差）", sqdiff: "平方差公式", poly: "多项式乘多项式" };

  /* 估计文字宽度（写法同 T：`斜体`、_{下标}、^{上标}） */
  function textW(s, size){
    let w = 0, m; const re = /`([^`]*)`|_\{([^}]*)\}|\^\{([^}]*)\}|([^`_^]+|[_^])/g;
    while ((m = re.exec(String(s)))){ const t = m[1] != null ? m[1] : m[2] != null ? m[2] : m[3] != null ? m[3] : m[4], f = m[2] != null || m[3] != null ? 0.68 : 1;
      for (const ch of t) w += f * (/[　-鿿＀-￯]/.test(ch) ? 1 : ch === " " ? 0.27 : /[()]/.test(ch) ? 0.36 : 0.58); }
    return w * size;
  }
  /* 在 w×h 的块里放得下这段字吗：先试横写，再试竖写（转 90°），字号 21→15 */
  function fitLabel(w, h, txt, max = 21){
    for (let z = max; z >= 15; z--) if (textW(txt, z) + 14 <= w && z * 1.1 + 8 <= h) return { size: z, rot: 0 };
    for (let z = max; z >= 15; z--) if (textW(txt, z) + 14 <= h && z * 1.1 + 8 <= w) return { size: z, rot: -90 };
    return null;
  }

  function build(P){
    const t = P.type, a = P.a, b = P.b, c = P.c, d = P.d, m = a - b;
    let Wu, Hu;
    if (t === "sum2"){ Wu = Hu = a + b; } else if (t === "diff2"){ Wu = Hu = a; } else if (t === "sqdiff"){ Wu = a + b; Hu = a; } else { Wu = a + b; Hu = c + d; }
    const u = Math.min(BW / Wu, BH / Hu), ox = BX0 + (BW - Wu * u) / 2, oy = BY0 + (BH - Hu * u) / 2;
    const R = (x, y) => [ox + x * u, oy + y * u];
    const rect = (x, y, w, h) => [R(x, y), R(x + w, y), R(x + w, y + h), R(x, y + h)];
    const pc = (x, y, w, h, txt, fill) => ({ pts: rect(x, y, w, h), c: R(x + w / 2, y + h / 2), w: w * u, h: h * u, txt, fill, fit: fitLabel(w * u, h * u, txt) });
    const AB = "(`a` − `b`)";
    let pieces;
    if (t === "sum2") pieces = [pc(0, 0, a, a, "`a`^{2}", "mainS"), pc(a, 0, b, a, "`ab`", "keyS"), pc(0, a, a, b, "`ab`", "keyS"), pc(a, a, b, b, "`b`^{2}", "okS")];
    else if (t === "diff2") pieces = [pc(0, 0, m, m, AB + "^{2}", "mainS"), pc(m, 0, b, m, "`b`" + AB, "keyS"), pc(0, m, m, b, "`b`" + AB, "keyS"), pc(m, m, b, b, "`b`^{2}", "okS")];
    else if (t === "sqdiff") pieces = [pc(0, 0, a, m, "`a`" + AB, "mainS"), pc(0, m, m, b, "`b`" + AB, "keyS"), pc(a, 0, b, m, "`b`" + AB, "keyS"), pc(m, m, b, b, "`b`^{2}", "aux")];
    else pieces = [pc(0, 0, a, c, "`ac`", "mainS"), pc(a, 0, b, c, "`bc`", "keyS"), pc(0, c, a, d, "`ad`", "okS"), pc(a, c, b, d, "`bd`", "altS")];
    const extra = t === "sqdiff" ? { ...pieces[0], txt: "`a`^{2} − `b`^{2}", fit: fitLabel(pieces[0].w, pieces[0].h, "`a`^{2} − `b`^{2}") } : null;
    return { t, a, b, c, d, m, Wu, Hu, u, ox, oy, R, rect, pieces, extra };
  }

  /* 右侧算式：每步若干行（L 说明，E 式子），最后一步是结论卡片 */
  function panelSpec(P){
    const { type: t, a, b, c, d } = P;
    const L = (txt, o = {}) => ({ txt, size: 19, fill: "aux", gap: 32, ...o }), E = (txt, o = {}) => ({ txt, size: 24, fill: "main", gap: 42, ...o });
    const when = t === "poly" ? `当 \`a\` = ${a}，\`b\` = ${b}，\`c\` = ${c}，\`d\` = ${d} 时：` : `当 \`a\` = ${a}，\`b\` = ${b} 时：`;
    if (t === "sum2") return { lines: [
        [L("边长为 `a` + `b` 的正方形"), E("`S` = (`a` + `b`)^{2}")],
        [L("分成四块：两个正方形、两个长方形", { fill: "ink" })],
        [L("四块面积相加"), E("`S` = `a`^{2} + `ab` + `ab` + `b`^{2}")],
        [L("两个 `ab` 是同类项，合并"), E("`S` = `a`^{2} + 2`ab` + `b`^{2}", { fill: "key" })] ],
      formula: "(`a` + `b`)^{2} = `a`^{2} + 2`ab` + `b`^{2}", check: [when, `${a + b}^{2} = ${(a + b) ** 2}，${a * a} + ${2 * a * b} + ${b * b} = ${(a + b) ** 2}`] };
    if (t === "diff2") return { lines: [
        [L("边长为 `a` 的正方形"), E("`S` = `a`^{2}")],
        [L("每边分成 `a` − `b` 和 `b` 两段", { fill: "ink" })],
        [L("四块面积相加"), E("`a`^{2} = (`a` − `b`)^{2} + 2`b`(`a` − `b`) + `b`^{2}")],
        [L("从 `a`^{2} 中减去其余三块"), E("(`a` − `b`)^{2} = `a`^{2} − 2`b`(`a` − `b`) − `b`^{2}"), E("= `a`^{2} − 2`ab` + `b`^{2}", { fill: "key", indent: 58 })] ],
      formula: "(`a` − `b`)^{2} = `a`^{2} − 2`ab` + `b`^{2}", check: [when, `${a - b}^{2} = ${(a - b) ** 2}，${a * a} − ${2 * a * b} + ${b * b} = ${(a - b) ** 2}`] };
    if (t === "sqdiff") return { lines: [
        [L("边长为 `a` 的正方形"), E("`S` = `a`^{2}")],
        [L("剪去边长为 `b` 的小正方形"), E("剩下 `S` = `a`^{2} − `b`^{2}")],
        [L("沿虚线分成两个长方形"), E("`S` = `a`(`a` − `b`) + `b`(`a` − `b`)")],
        [L("拼成长 `a` + `b`、宽 `a` − `b` 的长方形"), E("`S` = (`a` + `b`)(`a` − `b`)", { fill: "key" })] ],
      formula: "(`a` + `b`)(`a` − `b`) = `a`^{2} − `b`^{2}", check: [when, `${a + b} × ${a - b} = ${a * a - b * b}，${a * a} − ${b * b} = ${a * a - b * b}`] };
    return { lines: [
        [L("长 `a` + `b`、宽 `c` + `d` 的长方形"), E("`S` = (`a` + `b`)(`c` + `d`)")],
        [L("长、宽各分成两段，得到四块", { fill: "ink" })],
        [L("每块面积 = 长 × 宽"), E("`ac`，`bc`，`ad`，`bd`")],
        [L("四块面积相加"), E("`S` = `ac` + `ad` + `bc` + `bd`", { fill: "key" })] ],
      formula: "(`a` + `b`)(`c` + `d`) = `ac` + `ad` + `bc` + `bd`", check: [when, `${a + b} × ${c + d} = ${(a + b) * (c + d)}，${a * c} + ${a * d} + ${b * c} + ${b * d} = ${(a + b) * (c + d)}`] };
  }
  const fitSize = (txt, size, w) => Math.max(15, Math.min(size, Math.floor(w / (textW(txt, 1) || 1))));
  function drawPanel(g, P, s, k){
    const sp = panelSpec(P); let y = 128;
    sp.lines.forEach((ls, i) => { const op = vis(s, k, i);
      ls.forEach((l, j) => { const x = PX + (l.indent || 0), z = fitSize(l.txt, l.size, PW - (l.indent || 0));
        if (op > 0) T(g, x, y, l.txt, { size: z, fill: l.fill, weight: l.fill === "key" ? 600 : 400, opacity: sub(op, j * 0.2, j * 0.2 + 0.45) });
        y += l.gap; });
      y += 8; });
    const a4 = vis(s, k, 4); if (a4 <= 0) return;
    // 公式太长就在“=”处断成两行
    const fl = textW(sp.formula, 26) > PW - 28 ? (i => [sp.formula.slice(0, i), "= " + sp.formula.slice(i + 3)])(sp.formula.indexOf(" = ")) : [sp.formula];
    const fz = Math.min(...fl.map(l => fitSize(l, 26, PW - 28))), fh = fl.length * (fz + 10), h = 22 + fh + 10 + sp.check.length * 26, y0 = Math.min(y - 6, 578 - h);
    const cg = card(g, PX - 12, y0, PW + 10, h, { opacity: ease(a4), stroke: "key" });
    fl.forEach((l, i) => T(cg, PX + 2 + (i ? 28 : 0), y0 + 16 + fz + i * (fz + 10), l, { size: fz, fill: "key", weight: 600, halo: false }));
    sp.check.forEach((l, i) => T(cg, PX + 2, y0 + 22 + fh + 10 + 6 + i * 26, l, { size: fitSize(l, 18, PW - 20), fill: "ink", halo: false }));
  }

  /* 尺寸标注：沿边 p1→p2，在 side 一侧画带端线的细线和文字 */
  function dim(g, p1, p2, side, txt, op){
    if (op <= 0) return;
    const n = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[side], q1 = geo.add(p1, geo.mul(n, 14)), q2 = geo.add(p2, geo.mul(n, 14)), gg = S(g, "g", { opacity: op });
    seg(gg, q1, q2, { color: "aux", width: 1.6 });
    [q1, q2].forEach(q => seg(gg, geo.add(q, geo.mul(n, -6)), geo.add(q, geo.mul(n, 6)), { color: "aux", width: 1.6 }));
    const mm = geo.mid(q1, q2), z = 20;
    if (side === "top") T(gg, mm[0], mm[1] - 9, txt, { size: z, anchor: "middle" });
    else if (side === "bottom") T(gg, mm[0], mm[1] + 9 + z * 0.75, txt, { size: z, anchor: "middle" });
    else if (side === "left") T(gg, mm[0] - 9, mm[1] + z * 0.35, txt, { size: z, anchor: "end" });
    else T(gg, mm[0] + 9, mm[1] + z * 0.35, txt, { size: z, anchor: "start" });
  }
  /* 依次画出多边形各边 */
  function outline(g, pts, t, o = {}){ const n = pts.length; for (let i = 0; i < n; i++) seg(g, pts[i], pts[(i + 1) % n], { ...o, progress: clamp(t * n - i, 0, 1) }); }
  function pieceLabel(g, p, op, fill = "ink"){
    if (op <= 0 || !p.fit) return; const { size, rot } = p.fit;
    if (rot) T(g, p.c[0] + size * 0.35, p.c[1], p.txt, { size, anchor: "middle", rotate: -90, opacity: op, fill, halo: false });
    else T(g, p.c[0], p.c[1] + size * 0.35, p.txt, { size, anchor: "middle", opacity: op, fill, halo: false });
  }
  const fillPiece = (g, p, op, o = {}) => { if (op > 0) poly(g, p.pts, { fill: o.fill || p.fill, stroke: o.stroke === undefined ? "ink" : o.stroke, width: o.width || 2, opacity: op }); };

  return {
    id: "math-alg-area-formulas", subject: "数学", module: "数与式", title: "乘法公式的面积解释",
    desc: "用正方形、长方形面积的分割与拼补解释乘法公式：(a+b)²、(a−b)²、平方差 (a+b)(a−b)、多项式乘法 (a+b)(c+d)。讲公式的几何意义或数形结合题时用。",
    kps: ["完全平方公式", "平方差公式", "多项式与多项式相乘", "乘法公式的几何解释（面积法）"],
    params: [
      { key: "type", label: "公式", values: ["sum2", "diff2", "sqdiff", "poly"], names: ["(a+b)²", "(a−b)²", "(a+b)(a−b)", "(a+b)(c+d)"] },
      { key: "a", label: "a", min: 1, max: 8, step: 1 },
      { key: "b", label: "b", min: 1, max: 6, step: 1 },
      { key: "c", label: "c（只用于 (a+b)(c+d)）", min: 1, max: 8, step: 1, optional: true },
      { key: "d", label: "d（只用于 (a+b)(c+d)）", min: 1, max: 6, step: 1, optional: true } ],
    presets: [
      { name: "(a + b)²", p: { type: "sum2", a: 5, b: 3 } },
      { name: "(a − b)²", p: { type: "diff2", a: 5, b: 2 } },
      { name: "平方差 (a + b)(a − b)", p: { type: "sqdiff", a: 5, b: 2 } },
      { name: "(a + b)(c + d)", p: { type: "poly", a: 4, b: 2, c: 3, d: 2 } },
      { name: "a 比 b 大得多", p: { type: "sum2", a: 7, b: 1 } },
      { name: "填错的例子（a 不大于 b）", p: { type: "sqdiff", a: 2, b: 5 }, bad: true } ],
    validate(P){
      const t = P.type;
      if ((t === "diff2" || t === "sqdiff") && P.a <= P.b) return `画 ${t === "diff2" ? "(a − b)²" : "(a + b)(a − b)"} 要求 a > b（现在 a = ${P.a}，b = ${P.b}）。请把较大的数给 a。`;
      if (t === "poly" && (P.c == null || P.d == null)) return "类型是 (a + b)(c + d) 时还要给出 c（1~8）和 d（1~6）。";
      const B = build(P), bad = [...B.pieces, ...(B.extra ? [B.extra] : [])].some(p => !p.fit || Math.min(p.w, p.h) < 24);
      if (bad) return t === "sqdiff" ? `a − b = ${P.a - P.b} 相对 a + b = ${P.a + P.b} 太小，拼成的长方形太扁，写不下面积。请减小 b 或增大 a，例如 a = ${P.a}，b = ${Math.max(1, Math.floor(P.a / 2))}。`
        : t === "diff2" ? `a − b = ${P.a - P.b} 相对 a = ${P.a} 太小，左上角的正方形写不下面积。请减小 b，让 a − b 至少是 a 的 1/6。`
        : "两段长度相差太悬殊，小块里写不下面积。请让较长的一段不超过较短一段的 7 倍。";
      return null;
    },
    stepNames: ["大图形", "分割", "各块面积", "拼合整理", "得出公式"],
    caption(P, s){
      const t = P.type, a = P.a, b = P.b, c = P.c, d = P.d, I = x => `<i>${x}</i>`, sq = x => `${x}<sup>2</sup>`;
      const AB = `(${I("a")} − ${I("b")})`;
      if (t === "sum2") return [
        `边长为 ${I("a")} + ${I("b")} 的正方形，面积是 ${sq(`(${I("a")} + ${I("b")})`)}。这里 ${I("a")} = ${a}，${I("b")} = ${b}。`,
        `把每条边分成 ${I("a")}、${I("b")} 两段，过分点画线，大正方形被分成四块。`,
        `四块的面积：两个正方形 ${sq(I("a"))} 和 ${sq(I("b"))}，两个长方形都是 ${I("ab")}。`,
        `大正方形的面积等于四块之和。两个 ${I("ab")} 是同类项，合并成 2${I("ab")}。`,
        `<b>${sq(`(${I("a")} + ${I("b")})`)} = ${sq(I("a"))} + 2${I("ab")} + ${sq(I("b"))}</b>。代入检验：${(a + b) ** 2} = ${a * a} + ${2 * a * b} + ${b * b}。` ][s];
      if (t === "diff2") return [
        `边长为 ${I("a")} 的正方形，面积是 ${sq(I("a"))}。这里 ${I("a")} = ${a}，${I("b")} = ${b}。`,
        `每条边截出长 ${I("b")} 的一段，剩下 ${I("a")} − ${I("b")}；过分点画线，正方形被分成四块。`,
        `左上角就是 ${sq(AB)}；两个长方形都是 ${I("b")}${AB}，右下角是 ${sq(I("b"))}。`,
        `从 ${sq(I("a"))} 中减去其余三块：${sq(I("a"))} − 2${I("ab")} + 2${sq(I("b"))} − ${sq(I("b"))}，<b>合并同类项</b>得 ${sq(I("a"))} − 2${I("ab")} + ${sq(I("b"))}。`,
        `<b>${sq(AB)} = ${sq(I("a"))} − 2${I("ab")} + ${sq(I("b"))}</b>。代入检验：${(a - b) ** 2} = ${a * a} − ${2 * a * b} + ${b * b}。` ][s];
      if (t === "sqdiff") return [
        `边长为 ${I("a")} 的正方形，面积是 ${sq(I("a"))}。这里 ${I("a")} = ${a}，${I("b")} = ${b}。`,
        `从一角剪去边长为 ${I("b")} 的小正方形，剩下部分的面积是 <b>${sq(I("a"))} − ${sq(I("b"))}</b>。`,
        `沿虚线把剩下部分分成两个长方形，面积分别是 ${I("a")}${AB} 和 ${I("b")}${AB}。`,
        `把下面的长方形剪下，转过来拼到右边，拼成长 ${I("a")} + ${I("b")}、宽 ${I("a")} − ${I("b")} 的长方形。`,
        `拼前拼后面积不变，所以 <b>(${I("a")} + ${I("b")})${AB} = ${sq(I("a"))} − ${sq(I("b"))}</b>。代入检验：${a + b} × ${a - b} = ${a * a} − ${b * b}。` ][s];
      return [
        `长为 ${I("a")} + ${I("b")}、宽为 ${I("c")} + ${I("d")} 的长方形，面积是 (${I("a")} + ${I("b")})(${I("c")} + ${I("d")})。`,
        `把长分成 ${I("a")}、${I("b")} 两段，宽分成 ${I("c")}、${I("d")} 两段，长方形被分成四块。`,
        `每块都是长方形，面积 = 长 × 宽，分别是 ${I("ac")}、${I("bc")}、${I("ad")}、${I("bd")}。`,
        `大长方形的面积等于四块面积之和：${I("ac")} + ${I("ad")} + ${I("bc")} + ${I("bd")}。`,
        `<b>(${I("a")} + ${I("b")})(${I("c")} + ${I("d")}) = ${I("ac")} + ${I("ad")} + ${I("bc")} + ${I("bd")}</b>，每一项乘每一项再相加。代入检验：${(a + b) * (c + d)} = ${a * c} + ${a * d} + ${b * c} + ${b * d}。` ][s];
    },
    draw(g, P, s, k){
      const B = build(P), { t, a, b, m, R, rect, pieces: pcs } = B, Wu = B.Wu, Hu = B.Hu;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, NAMES[t], { size: 27, fill: "main", weight: 600, halo: false });
      const top = (x1, x2, txt, op) => dim(g, R(x1, 0), R(x2, 0), "top", txt, op), left = (y1, y2, txt, op) => dim(g, R(0, y1), R(0, y2), "left", txt, op);
      const bottom = (x1, x2, y, txt, op) => dim(g, R(x1, y), R(x2, y), "bottom", txt, op), right = (y1, y2, x, txt, op) => dim(g, R(x, y1), R(x, y2), "right", txt, op);

      if (t === "sum2" || t === "poly"){
        const H1 = t === "sum2" ? a : P.c, H2 = t === "sum2" ? b : P.d, hn = t === "sum2" ? ["`a`", "`b`"] : ["`c`", "`d`"];
        const big = rect(0, 0, Wu, Hu);
        if (a0 > 0) poly(g, big, { fill: "soft", stroke: "none", opacity: a0 * (1 - a2) });
        pcs.forEach((p, i) => { const op = sub(a2, i * 0.2, i * 0.2 + 0.4); fillPiece(g, p, op); });
        if (a1 > 0 && a2 < 1){ const op = 1 - a2;
          seg(g, R(a, 0), R(a, Hu), { color: "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0, 0.5)), opacity: op });
          seg(g, R(0, H1), R(Wu, H1), { color: "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0.25, 0.75)), opacity: op }); }
        outline(g, big, ease(sub(a0, 0, 0.7)), { width: 2.6 });
        if (a3 > 0){
          if (t === "sum2") [pcs[1], pcs[2]].forEach((p, i) => { poly(g, p.pts, { stroke: "key", width: 3.6, opacity: sub(a3, i * 0.3, i * 0.3 + 0.4) }); if (s === 3) pulse(g, p.c, sub(a3, i * 0.3, i * 0.3 + 0.6), "key", 14); });
          else { pcs.forEach((p, i) => { if (s === 3) pulse(g, p.c, sub(a3, i * 0.18, i * 0.18 + 0.4), "key", 14); }); poly(g, big, { stroke: "key", width: 3.6, opacity: sub(a3, 0.7, 1) }); }
        }
        pcs.forEach((p, i) => pieceLabel(g, p, sub(a2, i * 0.2 + 0.15, i * 0.2 + 0.4)));
        const op0 = sub(a0, 0.6, 1), op1 = sub(a1, 0.5, 1);
        top(0, Wu, "`a` + `b`", op0); left(0, Hu, hn[0] + " + " + hn[1], op0);
        bottom(0, a, Hu, "`a`", op1); bottom(a, Wu, Hu, "`b`", op1);
        right(0, H1, Wu, hn[0], op1); right(H1, Hu, Wu, hn[1], op1);
      }

      else if (t === "diff2"){
        const big = rect(0, 0, a, a);
        if (a0 > 0) poly(g, big, { fill: "soft", stroke: "none", opacity: a0 * (1 - a2) });
        pcs.forEach((p, i) => { const op = sub(a2, i * 0.2, i * 0.2 + 0.4) * (i > 0 ? 1 - 0.6 * sub(a3, 0, 0.5) : 1); fillPiece(g, p, op); });
        if (a1 > 0 && a2 < 1){ const op = 1 - a2;
          seg(g, R(m, 0), R(m, a), { color: "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0, 0.5)), opacity: op });
          seg(g, R(0, m), R(a, m), { color: "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0.25, 0.75)), opacity: op }); }
        outline(g, big, ease(sub(a0, 0, 0.7)), { width: 2.6 });
        if (a3 > 0){ poly(g, pcs[0].pts, { stroke: "key", width: 3.6, opacity: sub(a3, 0.3, 0.7) }); if (s === 3) pulse(g, pcs[0].c, sub(a3, 0.3, 0.9), "key", 14); }
        pcs.forEach((p, i) => pieceLabel(g, p, sub(a2, i * 0.2 + 0.15, i * 0.2 + 0.4) * (i > 0 ? 1 - 0.55 * sub(a3, 0, 0.5) : 1), i === 0 && a3 > 0 ? "key" : "ink"));
        const op0 = sub(a0, 0.6, 1), op1 = sub(a1, 0.5, 1);
        top(0, a, "`a`", op0); left(0, a, "`a`", op0);
        bottom(0, m, a, "`a` − `b`", op1); bottom(m, a, a, "`b`", op1);
        right(0, m, a, "`a` − `b`", op1); right(m, a, a, "`b`", op1);
      }

      else { // sqdiff：平方差
        const [pTop, pBL, pMoved, pCorner] = pcs, L = [R(0, 0), R(a, 0), R(a, m), R(m, m), R(m, a), R(0, a)];
        const cutT = sub(a1, 0, 0.35), gone = sub(a1, 0.35, 1), fadeOld = 1 - sub(a3, 0, 0.2);
        // 剪掉的角：虚线框 + b²
        if (a1 > 0 && fadeOld > 0){
          poly(g, pCorner.pts, { stroke: "aux", width: 2, dash: "7 6", opacity: sub(a1, 0.35, 0.6) * fadeOld });
          pieceLabel(g, pCorner, sub(a1, 0.6, 1) * fadeOld, "aux");
        }
        if (a1 < 0.35){ // 还没剪：整块正方形
          poly(g, rect(0, 0, a, a), { fill: "mainS", stroke: "none", opacity: a0 });
          outline(g, rect(0, 0, a, a), ease(sub(a0, 0, 0.7)), { width: 2.6 });
          if (a1 > 0){ seg(g, R(m, a), R(m, m), { color: "key", width: 3, dash: "8 6", progress: ease(sub(cutT, 0, 0.5)) }); seg(g, R(m, m), R(a, m), { color: "key", width: 3, dash: "8 6", progress: ease(sub(cutT, 0.5, 1)) }); }
        } else if (a3 <= 0){ // 剪掉后的 L 形
          poly(g, L, { fill: "mainS", stroke: "ink", width: 2.6 });
          const off = 26 * ease(gone); if (gone < 1) poly(g, pCorner.pts.map(p => [p[0] + off, p[1] + off]), { fill: "mainS", stroke: "ink", width: 2.6, opacity: 1 - gone });
          if (a2 > 0){
            poly(g, pBL.pts, { fill: "keyS", stroke: "none", opacity: sub(a2, 0.4, 0.8) });
            poly(g, L, { stroke: "ink", width: 2.6 });
            seg(g, R(0, m), R(m, m), { color: "aux", width: 2.2, dash: true, progress: ease(sub(a2, 0, 0.4)) });
          }
        } else { // 第 4 步：下面一块转 90° 拼到右边
          fillPiece(g, pTop, 1, { width: 2.6 });
          // 先向右移出并转 90°（底边不超出原正方形），再向上推到位
          const e1 = ease(sub(a3, 0.12, 0.5)), e2 = ease(sub(a3, 0.5, 0.85)), C0 = [m / 2, a - b / 2], C1 = [a + b / 2, m / 2], th = -Math.PI / 2 * e1;
          const ext = Math.abs(m / 2 * Math.sin(th)) + Math.abs(b / 2 * Math.cos(th));
          const Ct = [C0[0] + (C1[0] - C0[0]) * e1, (a - ext) + (C1[1] - (a - ext)) * e2];
          const cs = [[-m / 2, -b / 2], [m / 2, -b / 2], [m / 2, b / 2], [-m / 2, b / 2]].map(v => { const r = geo.rot(v, [0, 0], th); return R(Ct[0] + r[0], Ct[1] + r[1]); });
          poly(g, cs, { fill: "keyS", stroke: "ink", width: 2.6 });
        }
        if (a4 > 0) poly(g, rect(0, 0, a + b, m), { stroke: "key", width: 3.6, opacity: ease(a4) });
        // 面积标注
        pieceLabel(g, B.extra, sub(a1, 0.6, 1) * (1 - sub(a2, 0, 0.4)));
        pieceLabel(g, pTop, sub(a2, 0.4, 0.8));
        pieceLabel(g, pBL, sub(a2, 0.5, 0.9) * (1 - sub(a3, 0, 0.15)));
        pieceLabel(g, pMoved, sub(a3, 0.85, 1));
        // 尺寸
        const op0 = sub(a0, 0.6, 1), op1 = sub(a1, 0.6, 1) * fadeOld, op3 = sub(a3, 0.8, 1);
        top(0, a, "`a`", op0); left(0, a, "`a`", op0 * fadeOld);
        bottom(0, m, a, "`a` − `b`", op1); bottom(m, a, a, "`b`", op1);
        right(0, m, a, "`a` − `b`", op1); right(m, a, a, "`b`", op1);
        top(a, a + b, "`b`", op3); left(0, m, "`a` − `b`", op3); bottom(0, a + b, m, "`a` + `b`", op3);
      }
      drawPanel(g, P, s, k);
    }
  };
})());
