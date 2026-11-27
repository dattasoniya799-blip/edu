/* 元素周期表（前 20 号元素） */
JY.register((() => {
  const { S, T, arc, ease, vis, sub, pulse, lerp } = JY;
  const SYM = ["H", "He", "Li", "Be", "B", "C", "N", "O", "F", "Ne", "Na", "Mg", "Al", "Si", "P", "S", "Cl", "Ar", "K", "Ca"];
  const NAME = ["氢", "氦", "锂", "铍", "硼", "碳", "氮", "氧", "氟", "氖", "钠", "镁", "铝", "硅", "磷", "硫", "氯", "氩", "钾", "钙"];
  // 课本元素周期表上的相对原子质量，以及计算时常用的近似值
  const MASS = ["1.008", "4.003", "6.941", "9.012", "10.81", "12.01", "14.01", "16.00", "19.00", "20.18", "22.99", "24.31", "26.98", "28.09", "30.97", "32.06", "35.45", "39.95", "39.10", "40.08"];
  const MAPPROX = ["1", "4", "7", "9", "11", "12", "14", "16", "19", "20", "23", "24", "27", "28", "31", "32", "35.5", "40", "39", "40"];
  const METAL = new Set([3, 4, 11, 12, 13, 19, 20]), NOBLE = new Set([2, 10, 18]);
  const GROUP = ["ⅠA", "ⅡA", "ⅢA", "ⅣA", "ⅤA", "ⅥA", "ⅦA", "0"];
  const X0 = 74, Y0 = 92, CW = 64, CH = 72;            // 表格左上角、格子宽高
  const pos = Z => Z === 1 ? [1, 1] : Z === 2 ? [1, 8] : Z <= 10 ? [2, Z - 2] : Z <= 18 ? [3, Z - 10] : [4, Z - 18];
  const shells = Z => Z <= 2 ? [Z] : Z <= 10 ? [2, Z - 2] : Z <= 18 ? [2, 8, Z - 10] : [2, 8, 8, Z - 18];
  const cell = Z => { const [r, c] = pos(Z); return { x: X0 + (c - 1) * CW, y: Y0 + (r - 1) * CH, r, c }; };
  const kind = Z => METAL.has(Z) ? "金属元素" : NOBLE.has(Z) ? "稀有气体元素" : "非金属元素";
  const kindCol = Z => METAL.has(Z) ? "mainS" : NOBLE.has(Z) ? "altS" : "okS";
  const inPeriod = r => { const out = []; for (let Z = 1; Z <= 20; Z++) if (pos(Z)[0] === r) out.push(Z); return out; };
  const inGroup = c => { const out = []; for (let Z = 1; Z <= 20; Z++) if (pos(Z)[1] === c) out.push(Z); return out; };

  function diagram(g, cx, cy, Z, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), sh = shells(Z);
    S(gg, "circle", { cx, cy, r: 20, fill: o.hiN ? "keyS" : "bg", stroke: o.hiN ? "key" : "ink", "stroke-width": 2 });
    T(gg, cx, cy + 6, "+" + Z, { size: 17, anchor: "middle", weight: 600, fill: o.hiN ? "key" : "ink", halo: false });
    sh.forEach((n, i) => { const R = 38 + 21 * i, last = i === sh.length - 1;
      arc(gg, [cx, cy], R, -36, 36, { color: "ink", width: 2 });
      T(gg, cx + R, cy + 6.5, String(n), { size: 18, anchor: "middle", fill: last && o.hiOut ? "key" : "ink", weight: last && o.hiOut ? 600 : 400, haloW: 6 }); });
  }

  return {
    id: "chem-periodic-table", subject: "化学", module: "物质构成的奥秘", title: "元素周期表",
    desc: "画出前 20 号元素的周期表，选中一种元素（原子序数 1~20），讲一格里的四种信息、周期与族的规律、金属与非金属的分布，以及原子序数 = 质子数 = 核电荷数。",
    kps: ["元素周期表的结构（周期、族）", "元素周期表中一格的含义", "原子序数与质子数、核电荷数的关系", "同周期、同族元素原子结构的规律", "金属元素、非金属元素与稀有气体元素"],
    params: [ { key: "Z", label: "原子序数", min: 1, max: 20, step: 1 } ],
    presets: [
      { name: "钠（第 3 周期 ⅠA 族）", p: { Z: 11 } },
      { name: "氯（非金属）", p: { Z: 17 } },
      { name: "氢（第 1 周期）", p: { Z: 1 } },
      { name: "氩（稀有气体）", p: { Z: 18 } },
      { name: "碳（第 2 周期）", p: { Z: 6 } },
      { name: "钙（第 4 周期）", p: { Z: 20 } } ],
    stepNames: ["周期表结构", "认识一格", "同一周期", "同一族", "元素的分布", "原子序数"],
    caption(P, s){
      const Z = P.Z, i = Z - 1, [r, c] = pos(Z), sh = shells(Z), out = sh[sh.length - 1], sy = SYM[i], nm = NAME[i];
      switch (s){
        case 0: return `元素周期表中，每一<b>横行</b>叫做一个<b>周期</b>，每一<b>纵行</b>叫做一个<b>族</b>。这里画的是前 20 号元素。`;
        case 1: return `看${nm}这一格：左上角 ${Z} 是<b>原子序数</b>，右上角 ${sy} 是<b>元素符号</b>，中间是<b>元素名称</b>，下面 ${MASS[i]} 是<b>相对原子质量</b>。`;
        case 2: return `${nm}在第 ${r} 周期。同一周期的元素原子<b>电子层数相同</b>（都是 ${r} 层），从左到右最外层电子数依次增加。`;
        case 3: return c === 8 ? `${nm}在 0 族（稀有气体）。最外层都是 8 个电子（氦为 2 个），都是<b>相对稳定结构</b>，化学性质很不活泼。`
          : c === 1 ? `${nm}在 ⅠA 族。同一族的元素原子<b>最外层电子数相同</b>（都是 1 个）。锂、钠、钾化学性质相似；氢是非金属，比较特殊。`
          : `${nm}在 ${GROUP[c - 1]} 族。同一族的元素原子<b>最外层电子数相同</b>（都是 ${out} 个），化学性质相似。`;
        case 4: return `蓝色是金属元素，绿色是非金属元素，紫色是稀有气体元素。${nm}是<b>${kind(Z)}</b>。`;
        default: return `${nm}原子核内有 ${Z} 个质子，核电荷数为 ${Z}，核外有 ${Z} 个电子：<b>原子序数 = 核电荷数 = 质子数 = 核外电子数</b>。`;
      }
    },
    draw(g, P, s, k){
      const Z = P.Z, i = Z - 1, me = cell(Z), sh = shells(Z), out = sh[sh.length - 1];
      T(g, 24, 38, "元素周期表（前 20 号元素）", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);

      // 第 3、4 步：周期行、族列的高亮底色
      if (a2 > 0){ const y = Y0 + (me.r - 1) * CH, n = inPeriod(me.r), xr = X0 + (pos(n[n.length - 1])[1]) * CW;
        S(g, "rect", { x: X0 - 4, y: y - 4, width: (xr - X0 + 8) * ease(sub(a2, 0, 0.5)), height: CH + 8, rx: 8, fill: "keyS", opacity: 0.9 }); }
      if (a3 > 0){ const n = inGroup(me.c), x = X0 + (me.c - 1) * CW, yb = Y0 + pos(n[n.length - 1])[0] * CH;
        S(g, "rect", { x: x - 4, y: Y0 - 4, width: CW + 8, height: (yb - Y0 + 8) * ease(sub(a3, 0, 0.5)), rx: 8, fill: "altS", opacity: 0.9 }); }

      // 表格：周期号、族号、格子
      const lab = sub(a0, 0, 0.3);
      for (let c = 1; c <= 8; c++) T(g, X0 + (c - 0.5) * CW, Y0 - 10, GROUP[c - 1], { size: 16, anchor: "middle", fill: me.c === c && a3 > 0 ? "alt" : "aux", weight: me.c === c && a3 > 0 ? 600 : 400, opacity: lab });
      for (let r = 1; r <= 4; r++) T(g, X0 - 14, Y0 + (r - 0.5) * CH + 6, String(r), { size: 18, anchor: "middle", fill: me.r === r && a2 > 0 ? "key" : "aux", weight: me.r === r && a2 > 0 ? 600 : 400, opacity: lab });
      T(g, X0 - 24, Y0 - 10, "周期", { size: 15, anchor: "middle", fill: "aux", opacity: lab });
      for (let z = 1; z <= 20; z++){
        const C = cell(z), op = sub(a0, 0.1 + (z - 1) * 0.03, 0.3 + (z - 1) * 0.03);
        if (op <= 0) continue;
        const gg = S(g, "g", { opacity: op });
        const fillK = a4 > 0 ? kindCol(z) : "bg";
        S(gg, "rect", { x: C.x + 2, y: C.y + 2, width: CW - 4, height: CH - 4, rx: 5, fill: "bg", stroke: "ink", "stroke-width": 1.4 });
        if (a4 > 0) S(gg, "rect", { x: C.x + 2, y: C.y + 2, width: CW - 4, height: CH - 4, rx: 5, fill: fillK, opacity: ease(sub(a4, 0, 0.6)) });
        T(gg, C.x + 7, C.y + 19, String(z), { size: 15, fill: "aux", halo: false });
        T(gg, C.x + CW / 2, C.y + 46, SYM[z - 1], { size: 24, anchor: "middle", weight: 600, halo: false });
        T(gg, C.x + CW / 2, C.y + 65, NAME[z - 1], { size: 15, anchor: "middle", halo: false });
      }
      // 选中的格子
      if (a1 > 0){
        S(g, "rect", { x: me.x + 1, y: me.y + 1, width: CW - 2, height: CH - 2, rx: 6, fill: "none", stroke: "key", "stroke-width": 3.4, opacity: sub(a1, 0, 0.3) });
        if (s === 1) pulse(g, [me.x + CW / 2, me.y + CH / 2], sub(a1, 0, 0.6), "key", 30);
      }

      // 右侧：放大的一格
      if (a1 > 0){
        const op = sub(a1, 0.2, 0.7), gg = S(g, "g", { opacity: op }), bx = 726, by = 70, bw = 132, bh = 166;
        S(gg, "rect", { x: bx, y: by, width: bw, height: bh, rx: 8, fill: "bg", stroke: "key", "stroke-width": 2.6 });
        T(gg, bx + 12, by + 34, String(Z), { size: 26, fill: "key", weight: 600, halo: false });
        T(gg, bx + bw - 12, by + 36, SYM[i], { size: 32, anchor: "end", weight: 600, halo: false });
        T(gg, bx + bw / 2, by + 98, NAME[i], { size: 32, anchor: "middle", weight: 600, halo: false });
        T(gg, bx + bw / 2, by + 146, MASS[i], { size: 24, anchor: "middle", halo: false });
        const L = (x, y, t, a) => T(gg, x, y, t, { size: 16, anchor: a, fill: "aux" });
        L(bx - 10, by + 31, "原子序数", "end"); L(bx + bw + 8, by + 31, "元素", "start"); L(bx + bw + 8, by + 51, "符号", "start");
        L(bx - 10, by + 93, "元素名称", "end"); L(bx - 10, by + 140, "相对原子质量", "end");
        T(gg, bx + bw / 2, by + bh + 26, "计算时常取 " + MAPPROX[i], { size: 16, anchor: "middle", fill: "aux" });
      }

      // 右下：原子结构示意图（第 3 步出现，第 6 步高亮原子核）
      if (a2 > 0){
        const op = sub(a2, 0.3, 0.8), cx = sh.length >= 3 ? 700 : 724, cy = 352;
        diagram(g, cx, cy, Z, { opacity: op, hiOut: a3 > 0 && s < 5, hiN: a5 > 0 });
        T(g, 776, 430, `${sh.length} 个电子层，最外层 ${out} 个电子`, { size: 18, anchor: "middle", opacity: op });
      }

      // 下方：周期、族的规律
      const bx0 = X0;
      if (a2 > 0){
        const op = sub(a2, 0.4, 0.9), list = inPeriod(me.r);
        T(g, bx0, 418, `第 ${me.r} 周期：都有 ${me.r} 个电子层；最外层电子数`, { size: 18, opacity: op });
        list.forEach(z => { const C = cell(z), sz = shells(z);
          T(g, C.x + CW / 2, 452, String(sz[sz.length - 1]), { size: 20, anchor: "middle", fill: z === Z ? "key" : "ink", weight: 600, opacity: op }); });
        if (list.length > 1){ const xa = cell(list[0]).x + CW / 2 - 8, xb = cell(list[list.length - 1]).x + CW / 2 + 8;
          if (xb - xa > 30) JY.arrow(g, xa, 467, xb, 467, "aux", 1.8, { opacity: op * 0.8, head: 9 }); }
      }
      if (a3 > 0){
        const op = sub(a3, 0.4, 0.9);
        const txt = me.c === 8 ? "0 族：最外层 8 个电子（He 为 2 个），都是稳定结构" : me.c === 1 ? "ⅠA 族：最外层都是 1 个电子（其中氢是非金属）" : `${GROUP[me.c - 1]} 族：最外层都是 ${out} 个电子，化学性质相似`;
        T(g, bx0, 494, txt, { size: 18, fill: "alt", weight: 600, opacity: op });
      }
      if (a4 > 0){
        const op = sub(a4, 0.3, 0.8), gg = S(g, "g", { opacity: op });
        [["mainS", "金属"], ["okS", "非金属"], ["altS", "稀有气体"]].forEach(([f, t], j) => { const x = bx0 + j * 130;
          S(gg, "rect", { x, y: 524, width: 26, height: 20, rx: 4, fill: f, stroke: "ink", "stroke-width": 1.2 });
          T(gg, x + 34, 541, t, { size: 17 }); });
        T(gg, bx0, 574, `${NAME[i]}：${kind(Z)}`, { size: 18, fill: "key", weight: 600 });
      }
      if (a5 > 0){
        const op = sub(a5, 0.3, 0.8), gg = S(g, "g", { opacity: op });
        T(gg, 776, 488, "原子序数 = 核电荷数", { size: 19, anchor: "middle", weight: 600, fill: "key" });
        T(gg, 776, 520, "= 质子数 = 核外电子数", { size: 19, anchor: "middle", weight: 600, fill: "key" });
        T(gg, 776, 556, `${NAME[i]}：都是 ${Z}`, { size: 20, anchor: "middle", weight: 600 });
      }
    }
  };
})());
