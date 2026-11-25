/* 化合价与化学式：根据化合价写化学式（交叉法）并读出名称 */
JY.register((() => {
  const { S, T, ease, lerp, vis, sub, pulse } = JY;
  const POS = {
    Na: { s: "Na", v: 1, n: "钠" }, K: { s: "K", v: 1, n: "钾" }, Ag: { s: "Ag", v: 1, n: "银" }, H: { s: "H", v: 1, n: "氢" },
    NH4: { s: "NH_{4}", v: 1, n: "铵", root: "铵根" }, Ca: { s: "Ca", v: 2, n: "钙" }, Mg: { s: "Mg", v: 2, n: "镁" }, Ba: { s: "Ba", v: 2, n: "钡" },
    Zn: { s: "Zn", v: 2, n: "锌" }, Cu: { s: "Cu", v: 2, n: "铜" }, Fe2: { s: "Fe", v: 2, n: "亚铁" }, Fe3: { s: "Fe", v: 3, n: "铁" }, Al: { s: "Al", v: 3, n: "铝" } };
  const NEG = {
    Cl: { s: "Cl", v: 1, n: "氯" }, OH: { s: "OH", v: 1, n: "氢氧", root: "氢氧根" }, NO3: { s: "NO_{3}", v: 1, n: "硝酸", root: "硝酸根" },
    O: { s: "O", v: 2, n: "氧" }, S: { s: "S", v: 2, n: "硫" }, SO4: { s: "SO_{4}", v: 2, n: "硫酸", root: "硫酸根" }, CO3: { s: "CO_{3}", v: 2, n: "碳酸", root: "碳酸根" } };
  const BAD = {
    "H+OH": "H 与 OH 结合就是水，化学式写 H₂O，不写 HOH，也不读“氢氧化氢”。请换一组，如 Na 与 OH。",
    "NH4+OH": "NH₄ 与 OH 结合成氨水，化学式写作 NH₃·H₂O，不写 NH₄OH。请换一组，如 NH₄ 与 Cl。",
    "NH4+O": "铵根不与氧元素组成氧化物，没有“氧化铵”。请换一组，如 NH₄ 与 NO₃。",
    "Ag+OH": "氢氧化银在溶解性表中是“—”（不存在或遇水就分解），初中不写它的化学式。请换一组，如 Ag 与 NO₃。",
    "Al+CO3": "碳酸铝在溶解性表中是“—”（不存在或遇水就分解），初中不写它的化学式。请换一组，如 Al 与 SO₄。",
    "Fe3+CO3": "碳酸铁在溶解性表中是“—”（不存在或遇水就分解），初中不写它的化学式。请换一组，如 Fe（+2）与 CO₃。",
    "Cu+CO3": "碳酸铜在溶解性表中是“—”（不存在或遇水就分解），初中不写它的化学式。请换一组，如 Cu 与 SO₄。",
    "Fe3+S": "+3 价的铁与 −2 价的硫不能稳定地组成 Fe₂S₃，初中不写这个化学式。请换一组，如 Fe（+2）与 S（硫化亚铁）。" };
  const FS = 54, SUBF = FS * 0.68, SUBDY = FS * 0.2, XP = 370, XN = 590, YV = 138, Y1 = 214, Y2 = 396;
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  const vT = v => (v > 0 ? "+" : "−") + Math.abs(v);
  const html = s => s.replace(/_\{([^}]*)\}/g, "<sub>$1</sub>");

  function build(P){
    const p = POS[P.pos], q = NEG[P.neg], g = gcd(p.v, q.v), np = q.v / g, nn = p.v / g;
    const pp = np > 1 ? (p.root ? `(${p.s})_{${np}}` : `${p.s}_{${np}}`) : p.s;
    const qq = nn > 1 ? (q.root ? `(${q.s})_{${nn}}` : `${q.s}_{${nn}}`) : q.s;
    let name;
    if (P.pos === "H") name = P.neg === "O" ? "水" : q.root ? q.n : q.n + "化氢";
    else name = q.root ? (P.neg === "OH" ? "氢氧化" + p.n : q.n + p.n) : q.n + "化" + p.n;
    const paren = (np > 1 && !!p.root) || (nn > 1 && !!q.root), one = np === 1 || nn === 1;
    return { p, q, g, np, nn, f: pp + qq, name, paren, one };
  }
  function width(g, s, size){ const t = T(g, 0, -200, s, { size, weight: 600, halo: false }); let w = s.replace(/[_{}]/g, "").length * size * 0.5; try { w = t.getComputedTextLength(); } catch (e) {} t.remove(); return w; }

  return {
    id: "chem-formula-valence", subject: "化学", module: "物质构成的奥秘", title: "化合价与化学式",
    desc: "给出正价部分（元素或原子团）和负价部分，用“正左负右、标价、交叉、约简”写出化合物的化学式，检验正负化合价代数和为零，并读出名称（如氢氧化钙、硫酸铝、氯化亚铁）。",
    kps: ["根据化合价写化学式", "化合物中正负化合价代数和为零", "常见元素和原子团的化合价", "化学式的读法", "含原子团的化学式加括号"],
    params: [
      { key: "pos", label: "正价部分", values: ["Na", "K", "Ag", "H", "NH4", "Ca", "Mg", "Ba", "Zn", "Cu", "Fe2", "Fe3", "Al"],
        names: ["Na（+1）", "K（+1）", "Ag（+1）", "H（+1）", "NH₄ 铵根（+1）", "Ca（+2）", "Mg（+2）", "Ba（+2）", "Zn（+2）", "Cu（+2）", "Fe 亚铁（+2）", "Fe 铁（+3）", "Al（+3）"] },
      { key: "neg", label: "负价部分", values: ["Cl", "OH", "NO3", "O", "S", "SO4", "CO3"],
        names: ["Cl（−1）", "OH 氢氧根（−1）", "NO₃ 硝酸根（−1）", "O（−2）", "S（−2）", "SO₄ 硫酸根（−2）", "CO₃ 碳酸根（−2）"] } ],
    validate(P){ return BAD[P.pos + "+" + P.neg] || null; },
    presets: [
      { name: "硫酸铝（交叉、加括号）", p: { pos: "Al", neg: "SO4" } },
      { name: "氧化钙（先约分）", p: { pos: "Ca", neg: "O" } },
      { name: "氢氧化钙", p: { pos: "Ca", neg: "OH" } },
      { name: "硫酸铵（正价原子团）", p: { pos: "NH4", neg: "SO4" } },
      { name: "氯化亚铁（+2 价铁）", p: { pos: "Fe2", neg: "Cl" } },
      { name: "氧化铁（+3 价铁）", p: { pos: "Fe3", neg: "O" } },
      { name: "填错的例子（H 与 OH）", bad: true, p: { pos: "H", neg: "OH" } } ],
    stepNames: ["写出符号", "标化合价", "交叉约简", "写出个数", "代数和为零", "读出名称"],
    caption(P, s){
      const B = build(P), { p, q, g, np, nn } = B, ps = html(p.s), qs = html(q.s);
      const nm = (x, r) => r ? `${html(x.s)}（${r}）` : html(x.s);
      switch (s){
        case 0: return `写出组成部分的符号：<b>正价的写在左边，负价的写在右边</b>，即 ${ps} 在左、${qs} 在右。`;
        case 1: return `在符号正上方标出化合价：${nm(p, p.root)} 为 ${vT(p.v)} 价，${nm(q, q.root)} 为 ${vT(-q.v)} 价。`;
        case 2: return g > 1 ? `化合价的绝对值是 ${p.v} 和 ${q.v}，<b>先约分</b>成 ${np} : ${nn}，再交叉写到对方符号的右下角。`
          : `把化合价的绝对值<b>交叉</b>写到对方符号的右下角：${p.v} 写给 ${qs}，${q.v} 写给 ${ps}。${p.v} : ${q.v} 已是最简比。`;
        case 3: return `写出个数：${B.paren ? "原子团的个数大于 1 时要<b>加括号</b>；" : ""}${B.one ? "个数是 1 的<b>省略不写</b>；" : ""}得到 <b>${html(B.f)}</b>。`;
        case 4: return `检验：正、负化合价的代数和 (${vT(p.v)}) × ${np} + (${vT(-q.v)}) × ${nn} = 0，化学式正确。`;
        default:
          if (P.pos === "H") return P.neg === "O" ? `H<sub>2</sub>O 就是<b>水</b>。` : q.root ? `${html(B.f)} 读作<b>“${B.name}”</b>，它是一种酸。` : `${html(B.f)} 读作<b>“${B.name}”</b>，两种元素组成的化合物读作“某化某”。`;
          return (P.pos === "Fe2" ? "铁显 +2 价时读“亚铁”。" : "") + (q.root ? (P.neg === "OH" ? `含氢氧根的读作“氢氧化某”：<b>${B.name}</b>。` : `含酸根的读作“某酸某”：<b>${B.name}</b>。`)
            : `两种元素组成的，从右往左读作“某化某”：<b>${B.name}</b>。`);
      }
    },
    draw(g, P, s, k){
      const B = build(P), { p, q, g: gd, np, nn } = B;
      T(g, 24, 38, "根据化合价写化学式", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const note = (y, t, o, fill = "aux") => { if (o > 0) T(g, 40, y, t, { size: 18, fill, opacity: o }); };

      // 第 1 步：符号，正左负右
      T(g, XP, Y1, p.s, { size: FS, anchor: "middle", weight: 600, fill: "ink", opacity: sub(a0, 0, 0.5) });
      T(g, XN, Y1, q.s, { size: FS, anchor: "middle", weight: 600, fill: "ink", opacity: sub(a0, 0.3, 0.8) });
      note(Y1 - 10, "正价在左，负价在右", sub(a0, 0.5, 1));
      // 第 2 步：化合价
      if (a1 > 0){
        T(g, XP, YV, vT(p.v), { size: 30, anchor: "middle", fill: "main", weight: 600, opacity: sub(a1, 0, 0.5) });
        T(g, XN, YV, vT(-q.v), { size: 30, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a1, 0.3, 0.8) });
        note(YV - 4, "化合价标在正上方", sub(a1, 0.5, 1));
        if (p.root) T(g, XP, YV - 36, p.root, { size: 17, anchor: "middle", fill: "aux", opacity: sub(a1, 0.5, 1) });
        if (q.root) T(g, XN, YV - 36, q.root, { size: 17, anchor: "middle", fill: "aux", opacity: sub(a1, 0.5, 1) });
      }
      // 第 3 步：交叉（先在下面一行按“未整理”的样子写出来）
      const wp = width(g, p.s, FS), wq = width(g, q.s, FS), wn1 = width(g, String(np), SUBF), wn2 = width(g, String(nn), SUBF);
      const rawW = wp + 4 + wn1 + 10 + wq + 4 + wn2, rx0 = 480 - rawW / 2;
      const rP = rx0, rN1 = rP + wp + 4, rQ = rN1 + wn1 + 10, rN2 = rQ + wq + 4;
      const raw = 1 - sub(a3, 0, 0.45);
      // 整理好的化学式里两个下标的位置（个数为 1 时没有下标，就指向符号的右下角）
      const pp = B.f.slice(0, B.f.length - (nn > 1 ? (q.root ? `(${q.s})_{${nn}}` : `${q.s}_{${nn}}`) : q.s).length);
      const wf = width(g, B.f, FS), fx = 480 - wf / 2;
      const fP = fx + width(g, np > 1 && p.root ? `(${p.s})` : p.s, FS), fQ = fx + width(g, pp + (nn > 1 && q.root ? `(${q.s})` : q.s), FS);
      const f1 = [fQ + (nn > 1 ? wn2 / 2 : 4), Y2 + SUBDY], f2 = [fP + (np > 1 ? wn1 / 2 : 4), Y2 + SUBDY];
      if (a2 > 0){
        const gl = sub(a2, 0, 0.35), mv = ease(sub(a2, 0.3, 0.85)), fm = ease(sub(a3, 0, 0.6));
        const t1 = [rN2 + wn2 / 2, Y2 + SUBDY], t2 = [rN1 + wn1 / 2, Y2 + SUBDY];
        const e1 = [lerp(t1[0], f1[0], fm), t1[1] - 56], e2 = [lerp(t2[0], f2[0], fm), t2[1] - 56];
        S(g, "line", { x1: XP, y1: Y1 + 22, x2: lerp(XP, e1[0], gl), y2: lerp(Y1 + 22, e1[1], gl), stroke: "aux", "stroke-width": 2.2, "stroke-dasharray": "9 7" });
        S(g, "line", { x1: XN, y1: Y1 + 22, x2: lerp(XN, e2[0], gl), y2: lerp(Y1 + 22, e2[1], gl), stroke: "aux", "stroke-width": 2.2, "stroke-dasharray": "9 7" });
        if (raw > 0){
          const og = S(g, "g", { opacity: raw * sub(a2, 0.25, 0.4) });
          T(og, rP, Y2, p.s, { size: FS, weight: 600 }); T(og, rQ, Y2, q.s, { size: FS, weight: 600 });
          // 两个数从上面移到对方的右下角（能约分的先变成约简后的数）
          const red = gd > 1 ? sub(a2, 0.15, 0.3) : 1;
          const mvNum = (from, to, vAbs, nRed, col) => { const x = lerp(from[0], to[0], mv), y = lerp(from[1], to[1], mv), sz = lerp(30, SUBF, mv);
            T(g, x, y, red < 1 ? String(vAbs) : String(nRed), { size: sz, anchor: "middle", fill: col, weight: 600, opacity: raw }); };
          mvNum([XP, Y1 + 52], t1, p.v, nn, "main");
          mvNum([XN, Y1 + 52], t2, q.v, np, "ok");
        }
        // 右侧：约分说明；左侧：交叉的说法
        const ro = sub(a2, 0, 0.3);
        T(g, 690, 300, `|${vT(p.v)}| : |${vT(-q.v)}| = ${p.v} : ${q.v}`, { size: 22, weight: 600, opacity: ro });
        T(g, 690, 336, gd > 1 ? `先约分 → ${np} : ${nn}` : "已是最简比", { size: 20, fill: "key", weight: 600, opacity: ro });
        note(300, "绝对值交叉写到右下角", sub(a2, 0.4, 0.9));
      }
      // 第 4 步：整理成化学式
      if (a3 > 0){
        const fo = sub(a3, 0.4, 1);
        T(g, fx, Y2, B.f, { size: FS, weight: 600, fill: "ink", opacity: fo });
        let ny = Y2 - 14;
        if (B.paren){ note(ny, "原子团个数大于 1，加括号", fo, "key"); ny += 30; }
        if (B.one) note(ny, "个数为 1，省略不写", fo, "key");
        if (s === 3) pulse(g, [480, Y2 - 18], sub(a3, 0.5, 1), "key", 40);
      }
      // 第 5 步：检验
      if (a4 > 0) T(g, 480, 486, `(${vT(p.v)}) × ${np} + (${vT(-q.v)}) × ${nn} = 0`, { size: 27, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0, 0.6) });
      // 第 6 步：读法
      if (a5 > 0) T(g, 480, 556, "读作：" + B.name, { size: 30, anchor: "middle", fill: "key", weight: 600, opacity: sub(a5, 0, 0.6) });
    }
  };
})());
