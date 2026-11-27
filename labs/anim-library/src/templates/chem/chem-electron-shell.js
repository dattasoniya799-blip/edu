/* 原子结构示意图与离子：核外电子分层排布 → 结构示意图的画法 → 最外层电子与性质 → 得失电子成离子 → 离子符号 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, pulse } = JY;
  // [符号, 名称, 类别 metal / non / noble, 得失电子数（正数=失去，负数=得到，0=不易得失）]
  const EL = [null, ["H", "氢", "non", 1], ["He", "氦", "noble", 0], ["Li", "锂", "metal", 1], ["Be", "铍", "metal", 2], ["B", "硼", "non", 0], ["C", "碳", "non", 0],
    ["N", "氮", "non", -3], ["O", "氧", "non", -2], ["F", "氟", "non", -1], ["Ne", "氖", "noble", 0], ["Na", "钠", "metal", 1], ["Mg", "镁", "metal", 2],
    ["Al", "铝", "metal", 3], ["Si", "硅", "non", 0], ["P", "磷", "non", -3], ["S", "硫", "non", -2], ["Cl", "氯", "non", -1], ["Ar", "氩", "noble", 0], ["K", "钾", "metal", 1], ["Ca", "钙", "metal", 2]];
  const CN = ["一", "二", "三", "四"];
  const BC = [170, 250], BR = [38, 70, 102, 134];               // 左边的分层模型
  const AC = [410, 250], IC = [728, 250], NR = 30, ARC = i => 58 + 34 * i, HALF = 42;   // 示意图：原子、离子
  function config(Z){ const c = []; let r = Z; [2, 8, 8, 8].forEach(m => { if (r > 0){ c.push(Math.min(r, m)); r -= m; } }); return c; }
  function build(P){
    const Z = P.Z, e = EL[Z], sh = config(Z), outer = sh[sh.length - 1], d = e[3];
    let ion = null;
    if (d > 0) ion = sh.slice(0, -1);                                  // 失去最外层电子
    else if (d < 0) ion = sh.slice(0, -1).concat([outer - d]);           // 得到电子，最外层变成 8 个
    const q = d, sym = q === 0 ? null : e[0] + "^{" + (Math.abs(q) > 1 ? Math.abs(q) : "") + (q > 0 ? "+" : "−") + "}";
    const symH = q === 0 ? null : e[0] + "<sup>" + (Math.abs(q) > 1 ? Math.abs(q) : "") + (q > 0 ? "+" : "−") + "</sup>";
    return { Z, e, sh, outer, d, ion, sym, symH, ionName: e[1] + "离子" };
  }
  // 结构示意图：o.hi 让最外层高亮
  function diagram(g, c, Z, sh, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), pa = o.progress == null ? 1 : o.progress;
    S(gg, "circle", { cx: c[0], cy: c[1], r: NR, fill: "keyS", stroke: "ink", "stroke-width": 2.4, opacity: sub(pa, 0, 0.2) });
    T(gg, c[0], c[1] + 7.5, "+" + Z, { size: 22, anchor: "middle", weight: 600, halo: false, opacity: sub(pa, 0.1, 0.3) });
    sh.forEach((n, i) => {
      const t = sub(pa, 0.25 + 0.6 * i / Math.max(1, sh.length), 0.25 + 0.6 * (i + 1) / Math.max(1, sh.length)), R = ARC(i), hi = o.hi && i === sh.length - 1;
      if (t <= 0) return;
      const a0 = -HALF, a1 = -HALF + 2 * HALF * easeOut(t), P = a => [c[0] + R * Math.cos(a * Math.PI / 180), c[1] + R * Math.sin(a * Math.PI / 180)], p0 = P(a0), p1 = P(a1);
      S(gg, "path", { d: `M${p0[0].toFixed(1)} ${p0[1].toFixed(1)} A${R} ${R} 0 0 1 ${p1[0].toFixed(1)} ${p1[1].toFixed(1)}`, fill: "none", stroke: hi ? "key" : "ink", "stroke-width": hi ? 3 : 2.4, "stroke-linecap": "round" });
      T(gg, c[0] + R, c[1] + 7, String(n), { size: 21, anchor: "middle", weight: 600, fill: hi ? "key" : "ink", haloW: 7, opacity: sub(t, 0.5, 1) });
    });
    return gg;
  }

  return {
    id: "chem-electron-shell", subject: "化学", module: "物质构成的奥秘", title: "原子结构示意图与离子",
    desc: "给出质子数（1~20），画核外电子分层排布、原子结构示意图，按最外层电子数说明是易失电子、易得电子还是相对稳定，并画出形成的离子的结构示意图和离子符号（不易得失电子的照常说明）。",
    kps: ["核外电子的分层排布", "原子结构示意图", "最外层电子数与元素的化学性质", "离子的形成与离子结构示意图", "离子符号的写法与意义"],
    params: [ { key: "Z", label: "质子数", min: 1, max: 20, step: 1 } ],
    presets: [
      { name: "钠原子 → 钠离子", p: { Z: 11 } },
      { name: "氯原子 → 氯离子", p: { Z: 17 } },
      { name: "镁原子 → 镁离子", p: { Z: 12 } },
      { name: "氧原子 → 氧离子", p: { Z: 8 } },
      { name: "稀有气体：氖原子", p: { Z: 10 } },
      { name: "不易得失电子：碳原子", p: { Z: 6 } },
      { name: "填错的例子（质子数超出 20）", p: { Z: 26 }, bad: true } ],
    validate(P){ return Number.isInteger(P.Z) ? null : `质子数 Z = ${P.Z} 不是整数。请填 1~20 的整数。`; },
    stepNames: ["分层排布", "示意图画法", "最外层电子", "得失电子", "离子符号"],
    caption(P, s){
      const b = build(P), nm = b.e[1], sh = b.sh.join("、");
      switch (s){
        case 0: return b.Z <= 2 ? `${nm}原子有 ${b.Z} 个电子，都排在<b>第一层</b>（第一层最多排 2 个电子）。` : `${nm}原子有 ${b.Z} 个电子，<b>分层排布</b>：先排第一层（最多 2 个），再排第二层（最多 8 个），最外层不超过 8 个。`;
        case 1: return `画原子结构示意图：圆圈表示原子核，圈内 +${b.Z} 是质子数；弧线表示电子层，弧线上的数是该层电子数（${sh}）。`;
        case 2: {
          const o = b.outer, t = b.e[2];
          if (b.Z === 1) return `氢是非金属，但最外层只有 1 个电子，可以失去这个电子形成 H<sup>+</sup>。`;
          if (t === "noble") return `${nm}是稀有气体，最外层 ${o} 个电子${b.Z === 2 ? "（只有一层）" : ""}，是<b>相对稳定结构</b>，不易得失电子。`;
          if (t === "metal") return `${nm}是金属，最外层 ${o} 个电子（少于 4 个），化学反应中<b>易失去</b>最外层电子。`;
          if (b.d === 0) return `${nm}最外层 ${o} 个电子，${o === 4 ? "既不易失去也不易得到电子" : "一般不形成简单离子"}，常与其他原子共用电子。`;
          return `${nm}是非金属，最外层 ${o} 个电子（多于 4 个），化学反应中<b>易得到</b>电子，使最外层达到 8 个。`;
        }
        case 3: return b.d > 0 ? `${nm}原子<b>失去 ${b.d} 个电子</b>，${b.ion.length ? `次外层变成最外层，有 ${b.ion[b.ion.length - 1]} 个电子，达到相对稳定结构` : "只剩下原子核（H<sup>+</sup> 没有电子）"}。`
          : b.d < 0 ? `${nm}原子<b>得到 ${-b.d} 个电子</b>，最外层变成 8 个电子，达到相对稳定结构。` : `${nm}原子在一般的化学反应中不易得失电子，<b>不形成离子</b>，所以右边没有离子。`;
        default: return b.d > 0 ? `失电子后，质子数 ${b.Z} &gt; 电子数 ${b.Z - b.d}，带正电，是<b>阳离子</b>，写作 <b>${b.symH}</b>（${b.ionName}）。`
          : b.d < 0 ? `得电子后，质子数 ${b.Z} &lt; 电子数 ${b.Z - b.d}，带负电，是<b>阴离子</b>，写作 <b>${b.symH}</b>（${b.ionName}）。`
          : b.e[2] === "noble" ? `${nm}原子最外层是相对稳定结构，<b>化学性质很不活泼</b>，不易形成离子。` : `${nm}原子不易形成离子；在化合物中，${nm}原子常与其他原子<b>共用电子</b>。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), Z = b.Z, n = b.sh.length;
      T(g, 24, 38, "原子结构示意图与离子", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);

      // 第 1 步：分层模型，电子一层一层排进去
      S(g, "circle", { cx: BC[0], cy: BC[1], r: 18, fill: "keyS", stroke: "ink", "stroke-width": 1.8, opacity: sub(a0, 0, 0.15) });
      T(g, BC[0], BC[1] + 5.5, "+" + Z, { size: 15, anchor: "middle", weight: 600, halo: false, opacity: sub(a0, 0, 0.15) });
      b.sh.forEach((m, i) => {
        const t0 = 0.1 + 0.7 * i / n, t1 = 0.1 + 0.7 * (i + 1) / n, ring = sub(a0, t0, t0 + 0.08);
        S(g, "circle", { cx: BC[0], cy: BC[1], r: BR[i], fill: "none", stroke: "aux", "stroke-width": 1.4, "stroke-dasharray": "4 5", opacity: ring });
        for (let j = 0; j < m; j++){
          const o = sub(a0, lerp(t0, t1, j / m), lerp(t0, t1, (j + 1) / m)), ang = (j / m) * 2 * Math.PI - Math.PI / 2 + i * 0.4, hi = i === n - 1 && a2 > 0;
          S(g, "circle", { cx: BC[0] + BR[i] * Math.cos(ang), cy: BC[1] + BR[i] * Math.sin(ang), r: 6, fill: hi ? "key" : "main", stroke: "ink", "stroke-width": 1.2, opacity: o });
        }
      });
      ["第一层最多 2 个电子", "第二层最多 8 个电子", "最外层最多 8 个电子", "（只有一层时最多 2 个）"].forEach((l, i) =>
        T(g, 36, 418 + i * 27, l, { size: 17, fill: i === 3 ? "aux" : "ink", opacity: sub(a0, 0.3 + i * 0.15, 0.5 + i * 0.15) }));

      // 第 2 步：原子结构示意图
      if (a1 > 0){
        diagram(g, AC, Z, b.sh, { progress: s === 1 ? sub(k, 0, 0.75) : 1, hi: a2 > 0 });
        T(g, AC[0], AC[1] + ARC(n - 1) * Math.sin(HALF * Math.PI / 180) + 32, b.e[1] + "原子", { size: 19, anchor: "middle", weight: 600, opacity: sub(a1, 0.6, 1) });
        // 各部分的名称（画法讲完后淡出）
        const lo = sub(a1, 0.75, 1) * (1 - sub(a2, 0, 0.3));
        if (lo > 0){
          const gg = S(g, "g", { opacity: lo }), R0 = ARC(0), Rn = ARC(n - 1), s42 = Math.sin(HALF * Math.PI / 180), c42 = Math.cos(HALF * Math.PI / 180);
          const lead = (x1, y1, x2, y2) => S(gg, "line", { x1, y1, x2, y2, stroke: "aux", "stroke-width": 1.4 });
          lead(AC[0], AC[1] - 18, AC[0], 146); T(gg, AC[0], 136, "核内质子数", { size: 17, anchor: "middle", fill: "key", weight: 600 });
          lead(AC[0] - 22, AC[1] + 20, AC[0] - 50, 336); T(gg, AC[0] - 56, 352, "原子核", { size: 17, anchor: "end", fill: "key", weight: 600 });
          lead(AC[0] + R0 * c42 + 2, AC[1] + R0 * s42 + 4, AC[0] + R0 * c42 + 40, 362); T(gg, AC[0] + R0 * c42 + 44, 378, "电子层", { size: 17, fill: "key", weight: 600 });
          lead(AC[0] + Rn + 6, AC[1] - 14, AC[0] + Rn + 26, AC[1] - 64); T(gg, AC[0] + Rn + 26, AC[1] - 72, "该层电子数", { size: 17, anchor: "middle", fill: "key", weight: 600 });
        }
      }

      // 第 3 步：最外层电子数与性质
      if (a2 > 0){
        if (s === 2) pulse(g, [AC[0] + ARC(n - 1), AC[1]], sub(a2, 0.1, 0.6), "key", 14);
        const X = 300, Y = 404, gg = S(g, "g", { opacity: sub(a2, 0, 0.3) }), t = b.e[2];
        S(gg, "rect", { x: X, y: Y, width: 636, height: 128, rx: 10, fill: "soft" });
        const rows = [["metal", "金属原子：最外层电子一般少于 4 个，易失去电子"], ["non", "非金属原子：最外层电子一般多于 4 个，易得到电子"], ["noble", "稀有气体原子：最外层 8 个电子（氦 2 个），相对稳定"]];
        const typical = t === "metal" || t === "noble" || (t === "non" && b.d < 0);
        rows.forEach(([ty, txt], i) => { const me = typical && ty === t, y = Y + 30 + i * 30;
          if (me) S(gg, "rect", { x: X + 8, y: y - 21, width: 620, height: 28, rx: 6, fill: "keyS", opacity: sub(a2, 0.3, 0.6) });
          T(gg, X + 18, y, txt, { size: 17, halo: false, fill: me ? "key" : "ink", weight: me ? 600 : 400 }); });
        const o = b.outer, nm = b.e[1];
        const mine = b.Z === 1 ? "氢原子：最外层 1 个电子，可以失去这个电子" : t === "metal" ? `${nm}原子：最外层 ${o} 个电子 → 易失去 ${o} 个电子` : t === "noble" ? `${nm}原子：最外层 ${o} 个电子 → 相对稳定结构` :
          b.d < 0 ? `${nm}原子：最外层 ${o} 个电子 → 易得到 ${-b.d} 个电子` : `${nm}原子：最外层 ${o} 个电子 → 不易得失电子`;
        T(gg, X + 18, Y + 117, mine, { size: 18, halo: false, fill: "key", weight: 600, opacity: sub(a2, 0.5, 0.9) });
      }

      // 第 4 步：得失电子，画出离子
      if (a3 > 0){
        if (b.ion){
          const lab = b.d > 0 ? `失去 ${b.d} 个电子` : `得到 ${-b.d} 个电子`, ax0 = AC[0] + ARC(n - 1) + 24, ax1 = IC[0] - NR - 18;
          arrow(g, ax0, AC[1], lerp(ax0, ax1, easeOut(sub(a3, 0, 0.4))), AC[1], "ink", 2.6);
          T(g, (ax0 + ax1) / 2, AC[1] - 14, lab, { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.2, 0.5) });
          // 电子飞走 / 飞来
          const fly = sub(a3, 0.1, 0.7), cnt = Math.abs(b.d);
          if (fly > 0 && fly < 1) for (let j = 0; j < cnt; j++){
            const st = b.d > 0 ? [AC[0] + ARC(n - 1), AC[1] - 18 - j * 14] : [IC[0] + 40 + j * 22, 120], en = b.d > 0 ? [(ax0 + ax1) / 2 + j * 16, 150] : [IC[0] + ARC(b.ion.length - 1), AC[1] - 16 - j * 12];
            const t = ease(fly), p = [lerp(st[0], en[0], t), lerp(st[1], en[1], t) - 30 * Math.sin(Math.PI * t)];
            S(g, "circle", { cx: p[0], cy: p[1], r: 6, fill: "main", stroke: "ink", "stroke-width": 1.2, opacity: b.d > 0 ? 1 - sub(fly, 0.7, 1) : sub(fly, 0, 0.2) });
          }
          diagram(g, IC, Z, b.ion, { opacity: sub(a3, 0.45, 0.9) });
          if (!b.ion.length) T(g, IC[0], IC[1] + 66, "没有核外电子", { size: 17, anchor: "middle", fill: "aux", opacity: sub(a3, 0.6, 1) });
          else T(g, IC[0], AC[1] + ARC(b.ion.length - 1) * Math.sin(HALF * Math.PI / 180) + 40, b.ionName, { size: 19, anchor: "middle", weight: 600, opacity: sub(a3, 0.6, 1) });
        } else {
          const gg = S(g, "g", { opacity: sub(a3, 0, 0.5) });
          S(gg, "rect", { x: 620, y: 196, width: 300, height: 104, rx: 10, fill: "none", stroke: "aux", "stroke-width": 1.6, "stroke-dasharray": "7 6" });
          T(gg, 770, 238, b.e[2] === "noble" ? "已是相对稳定结构" : "不易得失电子", { size: 20, anchor: "middle", weight: 600, fill: "key", halo: false });
          T(gg, 770, 272, "不形成离子", { size: 19, anchor: "middle", halo: false });
        }
      }

      // 第 5 步：离子符号
      if (a4 > 0){
        if (b.ion){
          const top = b.ion.length ? AC[1] - ARC(b.ion.length - 1) * Math.sin(HALF * Math.PI / 180) : AC[1] - NR;
          T(g, IC[0], top - 44, b.sym, { size: 36, anchor: "middle", weight: 600, fill: "key", opacity: sub(a4, 0, 0.5) });
          T(g, IC[0], top - 16, b.d > 0 ? "阳离子" : "阴离子", { size: 17, anchor: "middle", fill: "key", opacity: sub(a4, 0.2, 0.6) });
          const ne = Z - b.d;
          T(g, 480, 568, `${b.sym}：质子数 ${Z} ${b.d > 0 ? ">" : "<"} 电子数 ${ne}，带 ${Math.abs(b.d)} 个单位${b.d > 0 ? "正" : "负"}电荷`, { size: 24, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0.4, 1) });
        } else T(g, 480, 568, b.e[2] === "noble" ? `${b.e[1]}原子化学性质很不活泼，不易形成离子` : `${b.e[1]}原子不易得失电子，一般不形成离子`, { size: 24, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0.2, 1) });
      }
    }
  };
})());
