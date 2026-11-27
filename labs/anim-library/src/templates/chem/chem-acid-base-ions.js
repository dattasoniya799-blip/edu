/* 酸、碱、盐溶液中的离子：导电性实验 + 微观粒子 + 分类对比 */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, lerp, pulse } = JY;
  /* 离子：半径、球的颜色、球上文字颜色、舞台标注、字幕标注 */
  const ION = {
    H:   { r: 16, fill: "aH",  tc: "tH", lab: "H^{+}",        h: "H<sup>+</sup>" },
    Cl:  { r: 21, fill: "aCl", tc: "tX", lab: "Cl^{−}",       h: "Cl<sup>−</sup>" },
    Na:  { r: 20, fill: "alt", tc: "tX", lab: "Na^{+}",       h: "Na<sup>+</sup>" },
    OH:  { r: 21, fill: "aO",  tc: "tX", lab: "OH^{−}",       h: "OH<sup>−</sup>" },
    SO4: { r: 27, fill: "main", tc: "tX", lab: "SO_{4}^{2−}", h: "SO<sub>4</sub><sup>2−</sup>" },
    Ca:  { r: 22, fill: "aux", tc: "tX", lab: "Ca^{2+}",      h: "Ca<sup>2+</sup>" } };
  const G = (r, c) => [165 + 75 * c, 320 + 80 * r];
  /* 两种离子 1:1，4 个“分子单元”；cation/anion 的最终位置 */
  const PAIR = [[G(0, 0), G(0, 1)], [G(1, 2), G(0, 2)], [G(2, 0), G(1, 0)], [G(2, 1), G(2, 2)]];
  /* 1 个大离子配 2 个小离子，2 个单元：[大, 小, 小] */
  const TRIO = [[[245, 330], [165, 318], [185, 405]], [[255, 470], [322, 392], [335, 492]]];
  const SUB = {
    HCl:     { name: "盐酸", short: "盐酸", f: "HCl", cls: "acid", ions: ["H", "Cl"], ratio: "1 : 1" },
    H2SO4:   { name: "稀硫酸", short: "稀硫酸", f: "H_{2}SO_{4}", fh: "H<sub>2</sub>SO<sub>4</sub>", cls: "acid", ions: ["H", "SO4"], big: "SO4", small: "H", ratio: "2 : 1" },
    NaOH:    { name: "氢氧化钠溶液", short: "氢氧化钠", f: "NaOH", cls: "base", ions: ["Na", "OH"], ratio: "1 : 1" },
    CaOH2:   { name: "氢氧化钙溶液", short: "氢氧化钙", f: "Ca(OH)_{2}", fh: "Ca(OH)<sub>2</sub>", cls: "base", ions: ["Ca", "OH"], big: "Ca", small: "OH", ratio: "1 : 2" },
    NaCl:    { name: "氯化钠溶液", short: "氯化钠", f: "NaCl", cls: "salt", ions: ["Na", "Cl"], ratio: "1 : 1" },
    sucrose: { name: "蔗糖溶液", short: "蔗糖", f: "C_{12}H_{22}O_{11}", fh: "C<sub>12</sub>H<sub>22</sub>O<sub>11</sub>", cls: "mol", mol: "蔗糖分子" },
    ethanol: { name: "酒精溶液", short: "酒精", f: "C_{2}H_{5}OH", fh: "C<sub>2</sub>H<sub>5</sub>OH", cls: "mol", mol: "酒精分子" } };
  const ROWS = [   // 右侧对比表
    { grp: "acid", key: "HCl", name: "盐酸", ions: ["H", "Cl"] }, { grp: "acid", key: "H2SO4", name: "稀硫酸", ions: ["H", "SO4"] },
    { grp: "base", key: "NaOH", name: "氢氧化钠", ions: ["Na", "OH"] }, { grp: "base", key: "CaOH2", name: "氢氧化钙", ions: ["Ca", "OH"] },
    { grp: "salt", key: "NaCl", name: "氯化钠", ions: ["Na", "Cl"] },
    { grp: "mol", key: "sucrose", name: "蔗糖", mol: "C_{12}H_{22}O_{11} 分子" }, { grp: "mol", key: "ethanol", name: "酒精", mol: "C_{2}H_{5}OH 分子" } ];
  const GRP = { acid: { y: 64, n: 2, head: "酸：都能解离出 ", hl: "H", step: 2, color: "key" },
    base: { y: 184, n: 2, head: "碱：都能解离出 ", hl: "OH", step: 3, color: "main" },
    salt: { y: 304, n: 1, head: "盐：金属离子 + 酸根离子", step: 4, color: "alt" },
    mol: { y: 392, n: 2, head: "不解离，以分子形式存在", step: 4, color: "aux" } };
  const BK = { x0: 70, x1: 410, top: 230, lvl: 270, bot: 540 }, EL = [110, 370];
  const fh = s => s.fh || s.f;
  const ionsH = s => s.ions.map(i => ION[i].h).join(" 和 ");

  function ion(g, sp, x, y, o = 1){
    const d = ION[sp];
    S(g, "circle", { cx: x, cy: y, r: d.r, fill: d.fill, stroke: "ink", "stroke-width": 1.8, opacity: o });
    T(g, x, y + 5.5, d.lab, { size: 15, anchor: "middle", fill: d.tc, weight: 600, halo: false, opacity: o });
  }
  /* 分子模型（示意）：乙醇 C2H5OH；蔗糖画成两个相连的环 */
  function ethanol(g, x, y, o = 1){
    const at = (e, dx, dy, r) => S(g, "circle", { cx: x + dx, cy: y + dy, r, fill: "a" + e, stroke: "ink", "stroke-width": 1.4, opacity: o });
    [[-31, -8], [-25, 13], [-16, -19], [3, -21], [8, 14], [36, -8]].forEach(p => at("H", p[0], p[1], 6));
    at("C", -16, 0, 10); at("C", 4, -5, 10); at("O", 23, 2, 9);
  }
  function sucrose(g, x, y, o = 1){
    const ring = (cx, cy, oi) => { const pts = []; for (let i = 0; i < 6; i++){ const a = Math.PI / 6 + i * Math.PI / 3; pts.push([cx + 13 * Math.cos(a), cy + 13 * Math.sin(a)]); }
      S(g, "polygon", { points: pts.map(p => p.map(v => v.toFixed(1)).join(",")).join(" "), fill: "none", stroke: "ink", "stroke-width": 1.6, opacity: o });
      pts.forEach((p, i) => S(g, "circle", { cx: p[0], cy: p[1], r: 4.6, fill: i === oi ? "aO" : "aC", stroke: "ink", "stroke-width": 1, opacity: o })); };
    S(g, "line", { x1: x - 6, y1: y + 4, x2: x + 8, y2: y + 4, stroke: "ink", "stroke-width": 1.6, opacity: o });
    ring(x - 19, y, 4); ring(x + 21, y + 2, 1);
    S(g, "circle", { cx: x + 1, cy: y + 4, r: 4.6, fill: "aO", stroke: "ink", "stroke-width": 1, opacity: o });
  }
  /* 每个粒子：初始位置（未解离、挨在一起）与最终位置 */
  function particles(sb){
    const out = [];
    if (sb.cls === "mol"){
      const pos = sb.mol === "蔗糖分子" ? [[190, 330], [305, 395], [200, 470], [310, 495]] : [[180, 325], [300, 335], [205, 420], [315, 430], [190, 500], [300, 505]];
      pos.forEach((p, i) => out.push({ mol: true, x0: p[0] + (i % 2 ? 8 : -8), y0: p[1] - 6, x1: p[0], y1: p[1] }));
      return out;
    }
    if (sb.big){
      TRIO.forEach(u => { const c = [(u[0][0] + u[1][0] + u[2][0]) / 3, (u[0][1] + u[1][1] + u[2][1]) / 3], rb = ION[sb.big].r, rs = ION[sb.small].r;
        out.push({ sp: sb.big, x0: c[0], y0: c[1], x1: u[0][0], y1: u[0][1] });
        out.push({ sp: sb.small, x0: c[0] - rb - rs + 2, y0: c[1], x1: u[1][0], y1: u[1][1] });
        out.push({ sp: sb.small, x0: c[0] + rb + rs - 2, y0: c[1], x1: u[2][0], y1: u[2][1] }); });
      return out;
    }
    PAIR.forEach(([pc, pa]) => { const m = [(pc[0] + pa[0]) / 2, (pc[1] + pa[1]) / 2], u = JY.geo.unit(JY.geo.sub(pa, pc)), d = (ION[sb.ions[0]].r + ION[sb.ions[1]].r - 2) / 2;
      out.push({ sp: sb.ions[0], x0: m[0] - u[0] * d, y0: m[1] - u[1] * d, x1: pc[0], y1: pc[1] });
      out.push({ sp: sb.ions[1], x0: m[0] + u[0] * d, y0: m[1] + u[1] * d, x1: pa[0], y1: pa[1] }); });
    return out;
  }
  /* 一行里的几段文字依次排开（不靠空格） */
  function line(g, x, y, parts, o = {}){
    let cx = x; parts.forEach(([t, f, w]) => { const e = T(g, cx, y, t, { size: o.size || 19, fill: f || "ink", weight: w || 400, halo: false, opacity: o.opacity }); cx += e.getComputedTextLength() + (o.gap == null ? 4 : o.gap); });
    return cx;
  }
  return {
    id: "chem-acid-base-ions", subject: "化学", module: "酸和碱", title: "酸、碱、盐溶液中的离子",
    desc: "选一种溶液（盐酸、稀硫酸、氢氧化钠、氢氧化钙、氯化钠、蔗糖、酒精），演示导电性实验和溶液中的微观粒子，再对比说明酸溶液都有 H⁺、碱溶液都有 OH⁻，蔗糖和酒精以分子形式存在、不导电。",
    kps: ["溶液的导电性", "酸在水溶液中解离出 H⁺", "碱在水溶液中解离出 OH⁻", "酸、碱各自具有相似化学性质的原因", "盐的构成"],
    params: [
      { key: "sub", label: "物质", values: ["HCl", "H2SO4", "NaOH", "CaOH2", "NaCl", "sucrose", "ethanol"],
        names: ["盐酸", "稀硫酸", "氢氧化钠溶液", "氢氧化钙溶液", "氯化钠溶液", "蔗糖溶液", "酒精溶液"] } ],
    presets: [
      { name: "盐酸", p: { sub: "HCl" } },
      { name: "稀硫酸（H⁺ 与 SO₄²⁻ 为 2 : 1）", p: { sub: "H2SO4" } },
      { name: "氢氧化钠溶液", p: { sub: "NaOH" } },
      { name: "氢氧化钙溶液", p: { sub: "CaOH2" } },
      { name: "氯化钠溶液（盐）", p: { sub: "NaCl" } },
      { name: "蔗糖溶液（不导电）", p: { sub: "sucrose" } },
      { name: "酒精溶液（不导电）", p: { sub: "ethanol" } } ],
    stepNames: ["导电实验", "溶液中的粒子", "酸中都有H⁺", "碱中都有OH⁻", "盐和分子", "小结"],
    dur: [1500, 2000, 1400, 1400, 1500, 1300],
    caption(P, s){
      const sb = SUB[P.sub], ionic = sb.cls !== "mol";
      switch (s){
        case 0: return `把两个电极插进${sb.name}，接通电源：灯泡${ionic ? "<b>亮了</b>，溶液能导电" : "<b>不亮</b>，溶液不导电"}。`;
        case 1: return ionic ? `${fh(sb)} 在水中解离出 ${ionsH(sb)}（个数比 ${sb.ratio}）。溶液里有<b>自由移动的离子</b>，所以能导电。`
          : `${sb.short}溶于水时以<b>${sb.mol}</b>的形式分散，不解离出离子，溶液里没有自由移动的离子。`;
        case 2: return `盐酸、稀硫酸中都有 <b>H<sup>+</sup></b>。酸在水中都能解离出 H<sup>+</sup>，所以<b>酸有相似的化学性质</b>。`;
        case 3: return `氢氧化钠、氢氧化钙的溶液中都有 <b>OH<sup>−</sup></b>，所以<b>碱有相似的化学性质</b>。`;
        case 4: return `氯化钠解离出金属离子 Na<sup>+</sup> 和酸根离子 Cl<sup>−</sup>，属于盐；蔗糖、酒精的溶液里只有分子，不导电。`;
        default: return sb.cls === "acid" ? `${sb.name}属于酸的溶液，含有 <b>H<sup>+</sup></b>，能导电。`
          : sb.cls === "base" ? `${sb.name}属于碱的溶液，含有 <b>OH<sup>−</sup></b>，能导电。`
          : sb.cls === "salt" ? `氯化钠属于<b>盐</b>，溶液中有 Na<sup>+</sup> 和 Cl<sup>−</sup>，能导电。`
          : `${sb.name}里只有${sb.mol}和水分子，<b>没有自由移动的离子，不导电</b>。`;
      }
    },
    draw(g, P, s, k){
      const sb = SUB[P.sub], ionic = sb.cls !== "mol";
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a5 = vis(s, k, 5);
      T(g, 24, 38, "酸、碱、盐溶液中的离子", { size: 27, fill: "main", weight: 600, halo: false });

      // ---- 导电性实验装置 ----
      const d0 = sub(a0, 0, 0.5);
      // 液体与烧杯
      S(g, "rect", { x: BK.x0, y: BK.lvl, width: BK.x1 - BK.x0, height: BK.bot - BK.lvl, fill: "liquid" });
      S(g, "line", { x1: BK.x0, y1: BK.lvl, x2: BK.x1, y2: BK.lvl, stroke: "main", "stroke-width": 1.8 });
      S(g, "path", { d: `M${BK.x0 - 12} ${BK.top} L${BK.x0} ${BK.top + 8} L${BK.x0} ${BK.bot} L${BK.x1} ${BK.bot} L${BK.x1} ${BK.top + 8} L${BK.x1 + 12} ${BK.top}`, fill: "none", stroke: "ink", "stroke-width": 3.4, "stroke-linejoin": "round", "stroke-linecap": "round" });
      T(g, 240, BK.top + 4, sb.name, { size: 20, anchor: "middle", weight: 600 });
      // 电极、导线、电源、灯泡
      const cg = S(g, "g", { opacity: d0 });
      EL.forEach(x => S(cg, "rect", { x: x - 5, y: 185, width: 10, height: 320, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 1.8 }));
      S(cg, "path", { d: `M${EL[0]} 185 L${EL[0]} 100 L180 100 M240 100 L300 100 L300 119 L361 119 M370 126 L370 185`, fill: "none", stroke: "ink", "stroke-width": 2.2, "stroke-linejoin": "round" });
      S(cg, "rect", { x: 180, y: 86, width: 60, height: 28, rx: 4, fill: "soft", stroke: "ink", "stroke-width": 2 });
      T(cg, 210, 106, "电源", { size: 16, anchor: "middle", halo: false });
      const lit = ionic ? sub(a0, 0.55, 0.9) : 0, bc = [370, 92];
      if (lit > 0) for (let i = 0; i < 8; i++){ const a = i * Math.PI / 4 - Math.PI / 2; if (Math.abs(Math.sin(a) - 1) < 1e-6) continue;
        S(g, "line", { x1: bc[0] + 30 * Math.cos(a), y1: bc[1] + 30 * Math.sin(a), x2: bc[0] + 42 * Math.cos(a), y2: bc[1] + 42 * Math.sin(a), stroke: "#E8A900", "stroke-width": 3, "stroke-linecap": "round", opacity: lit }); }
      S(cg, "circle", { cx: bc[0], cy: bc[1], r: 22, fill: "bg", stroke: "ink", "stroke-width": 2 });
      if (lit > 0) S(g, "circle", { cx: bc[0], cy: bc[1], r: 22, fill: "#FFD84D", stroke: "ink", "stroke-width": 2, opacity: lit });
      S(cg, "path", { d: `M${bc[0] - 7} ${bc[1] + 12} L${bc[0] - 3} ${bc[1] - 4} L${bc[0] + 3} ${bc[1] - 4} L${bc[0] + 7} ${bc[1] + 12}`, fill: "none", stroke: "ink", "stroke-width": 1.6 });
      S(cg, "rect", { x: bc[0] - 9, y: bc[1] + 20, width: 18, height: 14, fill: "shade", stroke: "ink", "stroke-width": 1.8 });
      const st = sub(a0, 0.6, 1);
      T(g, 388, 168, ionic ? "灯泡发光" : "灯泡不亮", { size: 19, fill: ionic ? "key" : "aux", weight: 600, opacity: st });

      // ---- 溶液中的粒子 ----
      if (a1 > 0){
        const appear = sub(a1, 0, 0.25), sep = ease(sub(a1, 0.3, 0.95));
        const ps = particles(sb);
        ps.forEach((p, i) => {
          const x = lerp(p.x0, p.x1, sep), y = lerp(p.y0, p.y1, sep);
          if (p.mol){ (sb.mol === "蔗糖分子" ? sucrose : ethanol)(g, x, y, appear); }
          else ion(g, p.sp, x, y, appear);
        });
        T(g, 240, 566, ionic ? "（图中没有画出水分子）" : `图中是${sb.mol}（没有画出水分子）`, { size: 16, anchor: "middle", fill: "aux", opacity: sub(a1, 0.6, 1), halo: false });
      }

      // ---- 右侧对比表 ----
      const TX = 500, TW = 440;
      Object.entries(GRP).forEach(([gk, gr]) => {
        const a = vis(s, k, gr.step); if (a <= 0) return;
        const o = sub(a, 0, 0.6), gg = S(g, "g", { opacity: o }), h = 34 + gr.n * 34;
        S(gg, "rect", { x: TX, y: gr.y, width: TW, height: h, rx: 8, fill: "soft" });
        S(gg, "rect", { x: TX, y: gr.y, width: 6, height: h, fill: gr.color });
        const hx = line(gg, TX + 18, gr.y + 25, [[gr.head, gr.color, 600]], { size: 20 });
        if (gr.hl) T(gg, hx - 4, gr.y + 25, ION[gr.hl].lab, { size: 20, fill: gr.color, weight: 600, halo: false });
        ROWS.filter(r => r.grp === gk).forEach((r, j) => {
          const y = gr.y + 34 + j * 34 + 22, ro = sub(a, 0.25 + j * 0.2, 0.75 + j * 0.2);
          const rg = S(gg, "g", { opacity: ro });
          T(rg, TX + 18, y, r.name, { size: 19, halo: false });
          if (r.mol) T(rg, TX + 120, y, r.mol, { size: 19, halo: false });
          else r.ions.forEach((sp, m) => { const on = sp === gr.hl;
            if (on) S(rg, "rect", { x: TX + 116 + m * 86, y: y - 20, width: sp === "OH" ? 50 : 38, height: 28, rx: 6, fill: gr.color + "S", stroke: gr.color, "stroke-width": 1.6 });
            T(rg, TX + 120 + m * 86, y, ION[sp].lab, { size: 19, fill: on ? gr.color : "ink", weight: on ? 600 : 400, halo: false }); });
          T(rg, TX + TW - 14, y, r.mol ? "不导电" : "导电", { size: 18, anchor: "end", fill: r.mol ? "aux" : "ok", halo: false });
          // 小结：本题的那一行
          if (r.key === P.sub && a5 > 0) S(g, "rect", { x: TX + 6, y: y - 25, width: TW - 10, height: 34, rx: 6, fill: "none", stroke: "key", "stroke-width": 3, opacity: a5 * o });
        });
      });

      // ---- 右下：这种溶液里有什么（第 2 步）→ 结论（第 6 步）----
      const BY = 508, a1b = sub(a1, 0.7, 1) * (1 - a5);
      const box = (o, l1, l2) => { if (o <= 0) return; const gg = S(g, "g", { opacity: o });
        S(gg, "rect", { x: TX, y: BY, width: TW, height: 72, rx: 8, fill: "none", stroke: "key", "stroke-width": 2, "stroke-dasharray": "7 5" });
        line(gg, TX + 16, BY + 30, l1, { size: 20 }); line(gg, TX + 16, BY + 60, l2, { size: 18 }); };
      if (ionic){
        const il = []; sb.ions.forEach((sp, i) => { if (i) il.push(["和", "ink"]); il.push([ION[sp].lab, "ink", 600]); });
        box(a1b, [[sb.short + "解离出", "ink"], ...il], [[`个数比 ${sb.ratio}，都能在溶液中自由移动`, "aux"]]);
        const cls = { acid: ["属于酸", "H^{+}", "key"], base: ["属于碱", "OH^{−}", "main"], salt: ["属于盐", "", "alt"] }[sb.cls];
        box(a5, [[sb.short, "ink", 600], [cls[0], cls[2], 600]],
          sb.cls === "salt" ? [["由金属离子和酸根离子构成，溶液能导电", "ink"]] : [["溶液中含有", "ink"], [cls[1], cls[2], 600], ["，能导电", "ink"]]);
      } else {
        box(a1b, [["只有" + sb.mol + "和水分子", "ink"]], [["没有自由移动的离子", "aux"]]);
        box(a5, [[sb.name, "ink", 600], ["不导电", "aux", 600]], [["溶质以分子形式存在，没有自由移动的离子", "ink"]]);
      }
      if (s === 5) pulse(g, [TX + TW - 30, BY + 36], k, "key", 12);
    }
  };
})());
