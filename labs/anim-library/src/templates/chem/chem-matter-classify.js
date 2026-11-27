/* 物质的分类（微观示意图） */
JY.register((() => {
  const { S, T, ease, clamp, vis, sub, pulse, geo } = JY;
  const R = { H: 15, O: 22, C: 22, N: 21, Cl: 24, S: 24, He: 17, Ne: 18, Ar: 20, Fe: 23, Cu: 23, Hg: 24 };
  const FILL = { H: "aH", O: "aO", C: "aC", N: "aN", Cl: "aCl", S: "alt", He: "aux", Ne: "aux", Ar: "aux", Fe: "aux", Cu: "alt", Hg: "aux" };
  const ENAME = { H: "氢", O: "氧", C: "碳", N: "氮", Cl: "氯", S: "硫", He: "氦", Ne: "氖", Ar: "氩", Fe: "铁", Cu: "铜", Hg: "汞" };
  const ORDER = ["C", "N", "O", "S", "Cl", "H", "He", "Ne", "Ar", "Fe", "Cu", "Hg"];
  const MOL = {
    H2: [["H", -13, 0], ["H", 13, 0]], O2: [["O", -19, 0], ["O", 19, 0]], N2: [["N", -18, 0], ["N", 18, 0]], Cl2: [["Cl", -21, 0], ["Cl", 21, 0]],
    H2O: [["O", 0, -5], ["H", -25, 14], ["H", 25, 14]], CO2: [["C", 0, 0], ["O", -38, 0], ["O", 38, 0]], CO: [["C", -19, 0], ["O", 19, 0]],
    CH4: [["C", 0, 0], ["H", -24, -21], ["H", 24, -21], ["H", -24, 21], ["H", 24, 21]], NH3: [["N", 0, -4], ["H", -27, 13], ["H", 0, 27], ["H", 27, 13]],
    HCl: [["H", -19, 0], ["Cl", 15, 0]], C: [["C", 0, 0]],
    He: [["He", 0, 0]], Ne: [["Ne", 0, 0]], Ar: [["Ar", 0, 0]], Fe: [["Fe", 0, 0]], Cu: [["Cu", 0, 0]], Hg: [["Hg", 0, 0]],
    SO2: [["S", 0, -7], ["O", -35, 13], ["O", 35, 13]], NO2: [["N", 0, -6], ["O", -33, 12], ["O", 33, 12]], O3: [["O", 0, -9], ["O", -35, 10], ["O", 35, 10]],
    H2O2: [["O", -19, 0], ["O", 19, 0], ["H", -34, -19], ["H", 34, 19]] };
  const SNAME = { H2: "氢气", O2: "氧气", N2: "氮气", Cl2: "氯气", H2O: "水", CO2: "二氧化碳", CO: "一氧化碳", CH4: "甲烷", NH3: "氨气", HCl: "氯化氢", C: "碳",
    He: "氦气", Ne: "氖气", Ar: "氩气", Fe: "铁", Cu: "铜", Hg: "汞", SO2: "二氧化硫", NO2: "二氧化氮", O3: "臭氧", H2O2: "过氧化氢" };
  const PACKED = new Set(["C", "Fe", "Cu", "Hg"]);           // 由原子直接构成的固体（液体）：原子紧密排列
  const BOX = { x: 40, y: 74, w: 420, h: 346 };
  const fT = f => f.replace(/(\d+)/g, "_{$1}");               // 舞台上的化学式
  const fH = f => f.replace(/(\d+)/g, "<sub>$1</sub>");        // 字幕里的化学式
  const isAtom = f => MOL[f].length === 1;

  function parse(P){
    const L = P.molecules;
    if (!Array.isArray(L) || !L.length) return { error: "“molecules”必须是非空数组，每项形如 { \"f\": \"O2\", \"n\": 3 }。" };
    const cnt = {}, order = [];
    for (const m of L){
      if (!m || typeof m.f !== "string" || !Number.isInteger(m.n) || m.n < 1) return { error: "“molecules”的每一项必须形如 { \"f\": \"O2\", \"n\": 3 }，n 是正整数。" };
      if (!MOL[m.f]) return { error: `模板库里没有“${m.f}”。可用的有：${Object.keys(MOL).join("、")}。` };
      if (!cnt[m.f]){ cnt[m.f] = 0; order.push(m.f); } cnt[m.f] += m.n;
    }
    if (order.length > 4) return { error: `粒子有 ${order.length} 种，最多画 4 种。请减少种类。` };
    const total = order.reduce((s, f) => s + cnt[f], 0);
    if (total > 12) return { error: `粒子一共 ${total} 个，容器里最多画 12 个。请按比例减少个数。` };
    const kinds = order.map(f => { const els = [...new Set(f.match(/[A-Z][a-z]?/g))];
      return { f, n: cnt[f], els, simple: els.length === 1, oxide: els.length === 2 && els.includes("O"), atom: isAtom(f) }; });
    const allEls = ORDER.filter(e => kinds.some(q => q.els.includes(e)));
    const pure = kinds.length === 1, unit = kinds.every(q => q.atom) ? "原子" : kinds.every(q => !q.atom) ? "分子" : "粒子";
    return { kinds, allEls, pure, unit, total };
  }

  function layout(D){
    const parts = [];
    if (D.kinds.every(q => PACKED.has(q.f))){                 // 固体：从容器底部一排排紧密堆起来
      const list = []; D.kinds.forEach(q => { for (let i = 0; i < q.n; i++) list.push(q.f); });
      const r = Math.max(...list.map(f => R[f])) * 1.25, d = 2 * r, per = Math.min(6, Math.max(3, Math.ceil(Math.sqrt(list.length * 2.5))));
      list.forEach((f, i) => { const row = Math.floor(i / per), inRow = Math.min(per, list.length - row * per), c = i % per;
        parts.push({ f, x: BOX.x + BOX.w / 2 + (c - (inRow - 1) / 2) * d, y: BOX.y + BOX.h - 22 - r - row * d * 0.95, rot: 0 }); });
      return { parts, K: 1.25 };
    }
    // 气体：按种类轮流排，混合得匀一些；每格里稍微错开、转一点角度
    const left = {}; D.kinds.forEach(q => left[q.f] = q.n); const list = [];
    while (list.length < D.total) D.kinds.forEach(q => { if (left[q.f] > 0){ list.push(q.f); left[q.f]--; } });
    const n = list.length, cols = n <= 2 ? n : n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), cw = BOX.w / cols, ch = BOX.h / rows;
    const ext = f => { let w = 0, h = 0; MOL[f].forEach(([e, dx, dy]) => { w = Math.max(w, Math.abs(dx) + R[e]); h = Math.max(h, Math.abs(dy) + R[e]); }); return [2 * w, 2 * h]; };
    const mw = Math.max(...list.map(f => ext(f)[0])), mh = Math.max(...list.map(f => ext(f)[1]));
    const K = clamp(Math.min((cw - 26) / mw, (ch - 26) / Math.max(mh, mw * 0.45)), 0.85, 1.3);
    list.forEach((f, i) => { const r = Math.floor(i / cols), c = i % cols, inRow = r === rows - 1 && n % cols ? n % cols : cols;
      const [w, h] = ext(f), jx = Math.max(0, (cw - w * K) / 2 - 10), jy = Math.max(0, (ch - h * K) / 2 - 10);
      const sx = ((i * 37 + 11) % 13) / 6 - 1, sy = ((i * 53 + 5) % 11) / 5 - 1;
      parts.push({ f, x: BOX.x + (inRow < cols ? (BOX.w - inRow * cw) / 2 : 0) + cw * (c + 0.5) + sx * Math.min(jx, 22), y: BOX.y + ch * (r + 0.5) + sy * Math.min(jy, 16),
        rot: MOL[f].length > 1 ? (((i * 29) % 7) - 3) * (w > 100 ? 4 : 8) : 0 }); });
    return { parts, K };
  }

  function atom(g, e, x, y, r, o = 1){
    S(g, "circle", { cx: x, cy: y, r, fill: FILL[e], stroke: "ink", "stroke-width": 2, opacity: o });
    const fs = Math.max(15, r * (e.length > 1 ? 0.8 : 0.98));
    const t = S(g, "text", { x, y: y + fs * 0.34, "text-anchor": "middle", "font-size": fs, "font-weight": 600, fill: e === "H" ? "tH" : "tX", opacity: o });
    t.style.fontFamily = "var(--font-fig)"; t.textContent = e;
  }
  function node(g, x, y, txt, on, o){
    const w = txt.length * 19 + 24, gg = S(g, "g", { opacity: o });
    S(gg, "rect", { x: x - w / 2, y: y - 16, width: w, height: 32, rx: 16, fill: on ? "keyS" : "soft", stroke: on ? "key" : "aux", "stroke-width": on ? 2.6 : 1.6 });
    T(gg, x, y + 6.5, txt, { size: 18, anchor: "middle", fill: on ? "key" : "ink", weight: on ? 600 : 400, halo: false });
  }
  const TREE = { "物质": [640, 392], "混合物": [530, 446], "纯净物": [750, 446], "单质": [680, 500], "化合物": [820, 500], "氧化物": [820, 554] };
  const EDGES = [["物质", "混合物"], ["物质", "纯净物"], ["纯净物", "单质"], ["纯净物", "化合物"], ["化合物", "氧化物"]];

  return {
    id: "chem-matter-classify", subject: "化学", module: "物质构成的奥秘", title: "物质的分类（微观示意图）",
    desc: "给出容器里有哪些分子（原子）和各有几个，按微观示意图判断：几种分子→纯净物或混合物，几种元素→单质或化合物，再判断是否氧化物，最后在分类树上标出位置。",
    kps: ["纯净物和混合物", "单质和化合物", "氧化物", "用微观示意图判断物质类别", "由分子、原子构成的物质"],
    params: [
      { key: "molecules", label: "容器里的粒子", type: "json",
        desc: "数组，每项 { f: 化学式, n: 个数 }，最多 4 种、一共不超过 12 个，如 [{\"f\":\"N2\",\"n\":4},{\"f\":\"O2\",\"n\":1}]。可用：H2 O2 N2 Cl2 O3 H2O H2O2 CO2 CO SO2 NO2 CH4 NH3 HCl，以及由原子直接构成的 C Fe Cu Hg He Ne Ar" } ],
    validate(P){ return parse(P).error || null; },
    presets: [
      { name: "混合物（空气）", p: { molecules: [{ f: "N2", n: 4 }, { f: "O2", n: 1 }] } },
      { name: "单质（氧气）", p: { molecules: [{ f: "O2", n: 5 }] } },
      { name: "化合物（氨气）", p: { molecules: [{ f: "NH3", n: 4 }] } },
      { name: "氧化物（水）", p: { molecules: [{ f: "H2O", n: 6 }] } },
      { name: "由原子直接构成的单质（铁）", p: { molecules: [{ f: "Fe", n: 10 }] } },
      { name: "只含一种元素的混合物（O₂ 与 O₃）", p: { molecules: [{ f: "O2", n: 3 }, { f: "O3", n: 2 }] } },
      { name: "填错的例子（库里没有 NaCl）", bad: true, p: { molecules: [{ f: "NaCl", n: 4 }] } } ],
    stepNames: ["容器里的粒子", "几种粒子", "几种元素", "是否氧化物", "在分类树上"],
    caption(P, s){
      const D = parse(P); if (D.error) return `<b>参数有问题，没有画图。</b>${D.error}`;
      const K = D.kinds, q = K[0], els = x => x.els.map(e => ENAME[e]).join("、");
      const list = K.map(x => `${x.n} 个 ${fH(x.f)} ${x.atom ? "原子" : "分子"}`).join("和");
      switch (s){
        case 0: return D.unit === "原子" ? `容器里有 ${list}。每个小球代表一个原子，这些原子没有结合成分子，直接聚集成物质。`
          : `容器里有 ${list}。不同颜色的小球代表不同的原子，挨在一起的小球是一个分子。`;
        case 1: return D.pure ? `只有一种${D.unit}（${SNAME[q.f]}），由一种物质组成，是<b>纯净物</b>。`
          : `有 ${K.length} 种${D.unit}，即 ${K.length} 种物质混在一起，是<b>混合物</b>。`;
        case 2: if (D.pure) return q.atom ? `${SNAME[q.f]}由${ENAME[q.els[0]]}原子直接构成，只含${ENAME[q.els[0]]}元素，是<b>单质</b>。`
            : q.simple ? `${fH(q.f)} 分子只由${els(q)}原子构成，由同种元素组成的纯净物是<b>单质</b>。`
            : `${fH(q.f)} 分子由${els(q)}两种原子构成，由不同种元素组成的纯净物是<b>化合物</b>。`;
          return D.allEls.length === 1 ? `${K.map(x => fH(x.f)).join(" 和 ")} 都只含${ENAME[D.allEls[0]]}元素，但它们是不同的分子，所以<b>只含一种元素的物质不一定是单质</b>。`
            : `混合物不分单质、化合物，但其中的每种成分可以分别判断：${K.map(x => `${fH(x.f)} 是${x.simple ? "单质" : "化合物"}`).join("，")}。`;
        case 3: if (D.pure) return q.oxide ? `${fH(q.f)} 由两种元素组成，其中一种是氧元素，是<b>氧化物</b>。`
            : q.simple ? `氧化物属于化合物，${fH(q.f)} 是单质，<b>不是氧化物</b>。` : `${fH(q.f)} 中不含氧元素，<b>不是氧化物</b>。`;
          { const ox = K.filter(x => x.oxide); return `混合物本身不是氧化物。` + (ox.length ? `其中的 ${ox.map(x => fH(x.f)).join("、")} 是氧化物。` : `其中也没有氧化物。`); }
        default: return D.pure ? `它在分类树上的位置：<b>${pathOf(D).join(" → ")}</b>。` : `它在分类树上的位置：<b>物质 → 混合物</b>。`;
      }
    },
    draw(g, P, s, k){
      const D = parse(P);
      if (D.error){
        S(g, "rect", { x: 150, y: 190, width: 660, height: 200, rx: 10, fill: "soft", stroke: "key", "stroke-width": 2.5, "stroke-dasharray": "10 7" });
        T(g, 480, 262, "参数没有通过校验", { size: 30, fill: "key", weight: 600, anchor: "middle", halo: false });
        T(g, 480, 318, "模板拒绝画图，并把原因返回给调用方", { size: 19, fill: "aux", anchor: "middle", halo: false });
        return;
      }
      T(g, 24, 38, "物质的分类", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      // 容器
      S(g, "rect", { x: BOX.x, y: BOX.y, width: BOX.w, height: BOX.h, rx: 14, fill: "soft", stroke: "aux", "stroke-width": 1.8, "stroke-dasharray": "8 6" });
      const { parts, K } = layout(D);
      const kindIdx = f => D.kinds.findIndex(q => q.f === f);
      parts.forEach((p, i) => {
        const o = clamp(a0 * 1.7 - (i / parts.length) * 0.7, 0, 1); if (o <= 0) return;
        const ki = kindIdx(p.f), hi = s === 1 && D.kinds.length > 1 ? sub(a1, 0.1 + ki * 0.2, 0.4 + ki * 0.2) * (1 - sub(a1, 0.5 + ki * 0.2, 0.7 + ki * 0.2)) : 0;
        if (hi > 0) S(g, "circle", { cx: p.x, cy: p.y, r: 46 * K, fill: "keyS", opacity: hi });
        const atoms = MOL[p.f].map(([e, dx, dy]) => { const v = geo.rot([dx * K, dy * K], [0, 0], p.rot * Math.PI / 180); return [e, p.x + v[0], p.y + v[1]]; })
          .sort((a, b) => R[b[0]] - R[a[0]]);
        atoms.forEach(([e, x, y]) => atom(g, e, x, y, R[e] * K, o));
      });
      // 图例
      D.allEls.forEach((e, j) => { const x = BOX.x + 14 + (j % 3) * 140, y = BOX.y + BOX.h + 34 + Math.floor(j / 3) * 40;
        const o = sub(a0, 0.5, 1); if (o <= 0) return;
        atom(g, e, x + 13, y, 14, o); T(g, x + 34, y + 6, ENAME[e] + "原子", { size: 18, opacity: o }); });

      // 右上：判断表
      const cx = [526, 612, 700, 790, 884], ty = 104, rh = 34, hdr = ["化学式", "个数", "元素", "类别", "氧化物"];
      const colOp = [a1, a1, a2, a2, a3];
      hdr.forEach((h, j) => { const o = sub(colOp[j], 0, 0.4); if (o > 0) T(g, cx[j], ty, h, { size: 17, anchor: "middle", fill: "aux", opacity: o }); });
      if (a1 > 0) S(g, "line", { x1: 486, y1: ty + 10, x2: 486 + 444 * ease(sub(a1, 0, 0.4)), y2: ty + 10, stroke: "aux", "stroke-width": 1.4 });
      D.kinds.forEach((q, j) => { const y = ty + 34 + j * rh;
        const o1 = sub(a1, 0.2 + j * 0.1, 0.5 + j * 0.1), o2 = sub(a2, 0.2 + j * 0.1, 0.5 + j * 0.1), o3 = sub(a3, 0.2 + j * 0.1, 0.5 + j * 0.1);
        if (o1 > 0){ T(g, cx[0], y, fT(q.f), { size: 20, anchor: "middle", weight: 600, opacity: o1 }); T(g, cx[1], y, String(q.n), { size: 19, anchor: "middle", opacity: o1 }); }
        if (o2 > 0){ T(g, cx[2], y, q.els.join("、"), { size: 19, anchor: "middle", opacity: o2 });
          T(g, cx[3], y, q.simple ? "单质" : "化合物", { size: 19, anchor: "middle", fill: D.pure ? "key" : "ink", weight: D.pure ? 600 : 400, opacity: o2 }); }
        if (o3 > 0) T(g, cx[4], y, q.oxide ? "是" : "否", { size: 19, anchor: "middle", fill: q.oxide ? "key" : "ink", weight: q.oxide ? 600 : 400, opacity: o3 });
      });
      // 每一步的判断
      const vy = ty + 34 + D.kinds.length * rh + 16, VX = 490, VS = 19;
      const q = D.kinds[0], ox = D.kinds.filter(x => x.oxide);
      if (a1 > 0) T(g, VX, vy, D.pure ? `只有 1 种${D.unit} → 纯净物` : `有 ${D.kinds.length} 种${D.unit} → 混合物`, { size: VS, fill: "key", weight: 600, opacity: sub(a1, 0.5, 1) });
      if (a2 > 0) T(g, VX, vy + 30, D.pure ? (q.simple ? "由同种元素组成 → 单质" : `由 ${q.els.length} 种元素组成 → 化合物`)
        : D.allEls.length === 1 ? "只含一种元素，但仍是混合物" : "各成分分别判断（见上表）", { size: VS, fill: D.pure ? "key" : "ink", weight: 600, opacity: sub(a2, 0.5, 1) });
      if (a3 > 0) T(g, VX, vy + 60, D.pure ? (q.oxide ? "两种元素、其中一种是氧 → 氧化物" : q.simple ? "单质不是氧化物" : "不含氧元素 → 不是氧化物")
        : ox.length ? "其中的氧化物：" + ox.map(x => fT(x.f)).join("、") : "其中没有氧化物", { size: VS, fill: D.pure && q.oxide ? "key" : "ink", weight: 600, opacity: sub(a3, 0.5, 1) });

      // 分类树
      if (a4 > 0){
        const path = D.pure ? pathOf(D) : ["物质", "混合物"];
        const grow = sub(a4, 0, 0.5), lit = sub(a4, 0.4, 0.9);
        EDGES.forEach(([p, c]) => { const A = TREE[p], B = TREE[c], on = path.includes(p) && path.includes(c) && lit > 0;
          S(g, "line", { x1: A[0], y1: A[1] + 16, x2: B[0], y2: B[1] - 16, stroke: on ? "key" : "aux", "stroke-width": on ? 3 : 1.6, opacity: grow }); });
        Object.keys(TREE).forEach(nm => node(g, TREE[nm][0], TREE[nm][1], nm, path.includes(nm) && lit > 0.5, grow));
        const last = path[path.length - 1], P0 = TREE[last], lo = sub(a4, 0.7, 1);
        if (lo > 0){
          const txt = D.pure ? fT(q.f) : D.kinds.map(x => fT(x.f)).join("、");
          if (last === "混合物") T(g, P0[0], P0[1] + 48, txt, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: lo });
          else if (last === "单质") T(g, P0[0] - 38, P0[1] + 7, txt, { size: 20, anchor: "end", fill: "key", weight: 600, opacity: lo });
          else T(g, P0[0] + 48, P0[1] + 7, txt, { size: 20, fill: "key", weight: 600, opacity: lo });
          if (s === 4) pulse(g, P0, lo, "key", 26);
        }
      }
    }
  };
  function pathOf(D){ const q = D.kinds[0]; return q.simple ? ["物质", "纯净物", "单质"] : q.oxide ? ["物质", "纯净物", "化合物", "氧化物"] : ["物质", "纯净物", "化合物"]; }
})());
