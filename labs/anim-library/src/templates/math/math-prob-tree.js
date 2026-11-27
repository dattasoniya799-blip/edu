/* 树状图与列表法：摸两次球（放回 / 不放回）、掷两枚骰子（列表）、抛三枚硬币 */
JY.register((() => {
  const { S, T, fracT, vis, sub, ease, easeOut, seg } = JY;
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  const SCENE = { replace: "摸两次球（放回）", noreplace: "摸两次球（不放回）", dice: "掷两枚骰子", coins: "抛三枚硬币" };
  const CN = ["零", "一", "两", "三"];

  /* 事件的文字说明 */
  function evText(P){
    const m = P.m, e = P.event;
    if (P.scene === "dice") return e === "same" ? "两枚骰子的点数相同" : e === "eq" ? `两枚骰子的点数之和为 ${P.sum}` : `两枚骰子的点数之和不小于 ${P.sum}`;
    if (P.scene === "coins"){
      if (e === "same") return "三枚硬币朝上的面都相同";
      if (e === "eq") return ["三枚都反面朝上", "一枚正面朝上、两枚反面朝上", "两枚正面朝上、一枚反面朝上", "三枚都正面朝上"][m];
      return m === 3 ? "三枚都正面朝上" : `至少${CN[m]}枚正面朝上`;
    }
    if (e === "same") return "两次摸到的球颜色相同";
    if (e === "eq") return ["两次都摸到白球", "摸到一个红球、一个白球", "两次都摸到红球"][m];
    return m === 1 ? "至少有一次摸到红球" : "两次都摸到红球";
  }

  /* 所有计算：等可能的结果、符合事件的结果、画面位置 */
  function build(P){
    const e = P.event, m = P.m, sm = P.sum;
    if (P.scene === "dice"){
      const cells = [];
      for (let i = 1; i <= 6; i++) for (let j = 1; j <= 6; j++)
        cells.push({ i, j, hit: e === "same" ? i === j : e === "eq" ? i + j === sm : i + j >= sm });
      return { dice: true, cells, N: 36, M: cells.filter(c => c.hit).length };
    }
    let D, choices, items = null;
    if (P.scene === "coins"){ D = 3; const opts = [{ id: "h", c: "h", label: "正" }, { id: "t", c: "t", label: "反" }]; choices = () => opts; }
    else {
      const r = P.red == null ? 2 : P.red, w = P.white == null ? 1 : P.white; items = [];
      for (let i = 1; i <= r; i++) items.push({ id: "r" + i, c: "r", no: r > 1 ? i : 0, label: "红" + (r > 1 ? `_{${i}}` : "") });
      for (let i = 1; i <= w; i++) items.push({ id: "w" + i, c: "w", no: w > 1 ? i : 0, label: "白" + (w > 1 ? `_{${i}}` : "") });
      D = 2; choices = path => P.scene === "noreplace" ? items.filter(it => !path.includes(it)) : items;
    }
    const leaves = [], rec = path => { if (path.length === D){ leaves.push(path); return; } choices(path).forEach(c => rec([...path, c])); };
    rec([]);
    const L = leaves.length, pitch = Math.min(100, 790 / (L - 1)), cx = 530, x0 = cx - pitch * (L - 1) / 2;
    const ys = D === 2 ? [196, 304] : [182, 262, 342];
    const nodes = [], map = {}, key = p => p.map(q => q.id).join("|"), cnt = [0, 0, 0, 0];
    leaves.forEach((pth, li) => { for (let d = 1; d <= D; d++){ const k = key(pth.slice(0, d)); let nd = map[k];
      if (!nd){ nd = map[k] = { d, item: pth[d - 1], xs: [], parent: d > 1 ? key(pth.slice(0, d - 1)) : null, idx: cnt[d]++ }; nodes.push(nd); }
      nd.xs.push(x0 + li * pitch); } });
    nodes.forEach(nd => { nd.x = nd.xs.reduce((a, b) => a + b, 0) / nd.xs.length; nd.y = ys[nd.d - 1]; });
    const res = leaves.map((pth, li) => { const k = pth.filter(q => q.c === "r" || q.c === "h").length;
      return { pth, x: x0 + li * pitch, leaf: map[key(pth)], hit: e === "same" ? pth.every(q => q.c === pth[0].c) : e === "eq" ? k === m : k >= m }; });
    return { tree: true, D, nodes, map, res, L, pitch, ys, cnt, items, root: [cx, 112], N: L, M: res.filter(r => r.hit).length,
      per: D === 2 ? [items.length, P.scene === "noreplace" ? items.length - 1 : items.length] : [2, 2, 2] };
  }

  /* 小球：红球 aO，白球 aH */
  function ball(g, x, y, r, it, o){
    S(g, "circle", { cx: x, cy: y, r, fill: it.c === "r" ? "aO" : "aH", stroke: "ink", "stroke-width": 1.6, opacity: o });
    if (r >= 13 && it.no) T(g, x, y + 5.5, String(it.no), { size: 15, anchor: "middle", fill: it.c === "r" ? "tX" : "tH", weight: 600, halo: false, opacity: o });
  }
  /* P(A) = M/N（= 约分后） */
  function probFormula(g, cx, y, M, N, o){
    const gg = S(g, "g", { opacity: o }), size = 27, st = { size, weight: 600, fill: "key" }; let x = 0;
    const txt = s => { const t = T(gg, x, y + 9, s, st); x += t.getComputedTextLength() + 10; };
    const fr = (a, b) => { const fg = S(gg, "g", {}); const w = fracT(fg, 0, y, String(a), String(b), st); fg.setAttribute("transform", `translate(${x + w / 2},0)`); x += w + 10; };
    txt("`P`(`A`) ="); fr(M, N); const d = gcd(M, N);
    if (M === 0) txt("= 0"); else if (M === N) txt("= 1"); else if (d > 1){ txt("="); fr(M / d, N / d); }
    gg.setAttribute("transform", `translate(${cx - (x - 10) / 2},0)`);
  }
  /* 字幕里的 P(A) = M/N（能约分才写 = 约分后） */
  const pStr = (M, N) => { const d = gcd(M, N) || 1, f = JY.fracH(M, N);
    return M === 0 ? `${f} = <b>0</b>` : M === N ? `${f} = <b>1</b>` : d > 1 ? `${f} = <b>${JY.fracH(M / d, N / d)}</b>` : `<b>${f}</b>`; };

  return {
    id: "math-prob-tree", subject: "数学", module: "统计与概率", title: "树状图与列表法",
    desc: "用画树状图或列表的方法列出两步（或三步）试验的所有等可能结果，标出所求事件包含的结果，求概率 P(A) = m/n。摸球（放回/不放回）、掷两枚骰子、抛三枚硬币的求概率题用它。",
    kps: ["用画树状图法求概率", "用列表法求概率", "放回与不放回的摸球问题", "等可能事件的概率 P(A) = m/n"],
    params: [
      { key: "scene", label: "情景", values: ["replace", "noreplace", "dice", "coins"], names: ["摸两次球（放回）", "摸两次球（不放回）", "掷两枚骰子（列表法）", "抛三枚硬币"] },
      { key: "red", label: "红球个数", min: 1, max: 3, step: 1, optional: true },
      { key: "white", label: "白球个数", min: 1, max: 3, step: 1, optional: true },
      { key: "event", label: "所求事件", values: ["eq", "ge", "same"], names: ["恰好 m 个红球/正面（骰子：点数和 = sum）", "至少 m 个红球/正面（骰子：点数和 ≥ sum）", "全都相同（同色/同面/同点数）"] },
      { key: "m", label: "m（红球或正面的个数）", min: 0, max: 3, step: 1, optional: true },
      { key: "sum", label: "点数之和（骰子用）", min: 2, max: 12, step: 1, optional: true } ],
    presets: [
      { name: "放回：两次都是红球", p: { scene: "replace", red: 2, white: 1, event: "eq", m: 2 } },
      { name: "不放回：一红一白", p: { scene: "noreplace", red: 2, white: 2, event: "eq", m: 1 } },
      { name: "两枚骰子：点数和为 7", p: { scene: "dice", event: "eq", sum: 7 } },
      { name: "三枚硬币：两正一反", p: { scene: "coins", event: "eq", m: 2 } },
      { name: "5 个球放回：至少一次红球", p: { scene: "replace", red: 3, white: 2, event: "ge", m: 1 } },
      { name: "填错的例子（摸两次却要 3 个红球）", p: { scene: "replace", red: 2, white: 1, event: "eq", m: 3 }, bad: true } ],
    validate(P){
      const ball = P.scene === "replace" || P.scene === "noreplace";
      if (ball && (P.red == null ? 2 : P.red) + (P.white == null ? 1 : P.white) > 5) return `袋中一共 ${P.red + P.white} 个球，树状图画不下。请让红球和白球一共不超过 5 个。`;
      if (P.event === "same") return null;
      if (P.scene === "dice"){
        const t = P.sum;
        if (t == null) return "掷骰子求“点数之和”的事件时，必须给出 sum（点数之和，2～12）。";
        if (!Number.isInteger(t)) return `sum = ${t} 不是整数。点数之和必须是 2～12 的整数。`;
        if (P.event === "ge" && t <= 2) return `点数之和不小于 ${t} 一定发生（必然事件），没必要列表。请取 sum = 3～12。`;
        return null;
      }
      const m = P.m;
      if (m == null) return "所求事件是“恰好”或“至少”时，必须给出 m（红球或正面的个数）。";
      if (!Number.isInteger(m)) return `m = ${m} 不是整数。m 表示个数，必须是整数。`;
      const max = P.scene === "coins" ? 3 : 2, what = P.scene === "coins" ? "正面朝上的硬币最多 3 枚" : "摸两次，红球最多摸到 2 个";
      if (m > max) return `${what}，m = ${m} 不行。请取 m = ${P.event === "ge" ? 1 : 0}～${max}。`;
      if (P.event === "ge" && m < 1) return `“至少 0 个”一定发生（必然事件），没必要画图。请取 m = 1～${max}。`;
      return null;
    },
    stepNames: ["第一步的可能", "第二步的可能", "列出所有结果", "标出所求事件", "计算概率"],
    caption(P, s){
      const b = build(P), ev = evText(P);
      if (b.dice){
        switch (s){
          case 0: return `用<b>列表法</b>。第一枚骰子的点数可能是 1～6 中的任意一个，写在表格左边一列。`;
          case 1: return `第二枚骰子的点数也可能是 1～6 中的任意一个，写在表格最上面一行。`;
          case 2: return `每一格是一个结果，共 6 × 6 = <b>36 种</b>，这些结果出现的<b>可能性相等</b>。`;
          case 3: return b.M ? `事件 <i>A</i>：${ev}。符合的结果标出来，共 <b>${b.M} 种</b>。` : `事件 <i>A</i>：${ev}。没有一格符合，<i>A</i> 是不可能事件。`;
          default: return `所以 <i>P</i>(<i>A</i>) = ${pStr(b.M, 36)}。`;
        }
      }
      const coins = P.scene === "coins", n = b.per[0];
      switch (s){
        case 0: return coins ? `用<b>树状图</b>。第一枚硬币可能正面朝上，也可能反面朝上，共 2 种可能。`
          : `袋中有 ${P.red == null ? 2 : P.red} 个红球、${P.white == null ? 1 : P.white} 个白球，给球编号。第一次可能摸到其中任意一个，共 ${n} 种可能。`;
        case 1: return coins ? `第二枚、第三枚硬币也各有正、反 2 种可能，在每个分支后面依次画出。`
          : P.scene === "replace" ? `摸出后<b>放回</b>，第二次仍有 ${n} 种可能，每个分支后面再画 ${n} 个分支。`
          : `摸出后<b>不放回</b>，袋中只剩 ${n - 1} 个球，所以第二次只有 ${n - 1} 种可能。`;
        case 2: return `每条路径对应一个结果，共 ${b.per.join(" × ")} = <b>${b.N} 种</b>，这些结果出现的<b>可能性相等</b>。`;
        case 3: return b.M ? `事件 <i>A</i>：${ev}。符合的结果标出来，共 <b>${b.M} 种</b>。` : `事件 <i>A</i>：${ev}。没有一个结果符合，<i>A</i> 是不可能事件。`;
        default: return `所以 <i>P</i>(<i>A</i>) = ${pStr(b.M, b.N)}。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P);
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, (b.dice ? "列表法：" : "树状图：") + SCENE[P.scene], { size: 27, fill: "main", weight: 600, halo: false });
      T(g, 24, 76, "事件 `A`：" + evText(P), { size: 20, opacity: Math.max(sub(a0, 0, 0.3), 0) });

      if (b.dice){
        const X0 = 180, HW = 78, CW = 64, Y0 = 118, HH = 44, RH = 46, W = HW + 6 * CW, H = HH + 6 * RH;
        const cx = j => X0 + HW + (j - 0.5) * CW, cy = i => Y0 + HH + (i - 0.5) * RH;
        // 表头底色
        S(g, "rect", { x: X0, y: Y0 + HH, width: HW, height: 6 * RH, fill: "soft", opacity: sub(a0, 0, 0.3) });
        if (a1 > 0) S(g, "rect", { x: X0 + HW, y: Y0, width: 6 * CW, height: HH, fill: "soft", opacity: sub(a1, 0, 0.3) });
        // 符合事件的格子
        if (a3 > 0) b.cells.forEach((c, n) => { if (!c.hit) return; const o = sub(a3, 0.6 * n / 36, 0.6 * n / 36 + 0.4);
          S(g, "rect", { x: X0 + HW + (c.j - 1) * CW + 3, y: Y0 + HH + (c.i - 1) * RH + 3, width: CW - 6, height: RH - 6, rx: 6, fill: "okS", stroke: "ok", "stroke-width": 1.8, opacity: o }); });
        // 表格线
        const lo = sub(a0, 0, 0.3), gl = S(g, "g", { opacity: lo });
        S(gl, "rect", { x: X0, y: Y0, width: W, height: H, fill: "none", stroke: "ink", "stroke-width": 2 });
        for (let i = 0; i <= 6; i++){ const y = Y0 + HH + i * RH, x = X0 + HW + i * CW;
          S(gl, "line", { x1: X0, y1: y, x2: X0 + W, y2: y, stroke: "ink", "stroke-width": i === 0 ? 2 : 1.2 });
          S(gl, "line", { x1: x, y1: Y0, x2: x, y2: Y0 + H, stroke: "ink", "stroke-width": i === 0 ? 2 : 1.2 }); }
        S(gl, "line", { x1: X0, y1: Y0, x2: X0 + HW, y2: Y0 + HH, stroke: "ink", "stroke-width": 1.2 });
        // 第一枚（左列）
        T(g, X0 - 12, Y0 + HH + 3 * RH + 7, "第一枚", { size: 19, anchor: "end", fill: "main", weight: 600, opacity: sub(a0, 0.1, 0.4) });
        for (let i = 1; i <= 6; i++) T(g, X0 + HW / 2, cy(i) + 7, String(i), { size: 20, anchor: "middle", fill: "main", weight: 600, opacity: sub(a0, 0.25 + 0.1 * (i - 1), 0.45 + 0.1 * (i - 1)) });
        // 第二枚（上行）
        if (a1 > 0){
          T(g, X0 + HW + 3 * CW, Y0 - 12, "第二枚", { size: 19, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a1, 0, 0.3) });
          for (let j = 1; j <= 6; j++) T(g, cx(j), Y0 + HH / 2 + 7, String(j), { size: 20, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a1, 0.15 + 0.12 * (j - 1), 0.35 + 0.12 * (j - 1)) });
        }
        // 所有结果
        if (a2 > 0){
          b.cells.forEach((c, n) => { const o = sub(a2, 0.7 * n / 36, 0.7 * n / 36 + 0.3); if (o <= 0) return;
            const on = c.hit && a3 > 0;
            T(g, cx(c.j), cy(c.i) + 6, `(${c.i}, ${c.j})`, { size: 17, anchor: "middle", fill: on ? "ok" : "ink", weight: on ? 600 : 400, opacity: o, halo: false }); });
          const tx = X0 + W + 28;
          T(g, tx, 262, `共 ${b.N} 种等可能的结果`, { size: 20, opacity: sub(a2, 0.7, 1) });
          if (a3 > 0) T(g, tx, 300, `事件 \`A\` 包含其中 ${b.M} 种`, { size: 20, fill: "ok", weight: 600, opacity: sub(a3, 0.5, 1) });
        }
        if (a4 > 0) probFormula(g, 480, 540, b.M, b.N, easeOut(a4));
        return;
      }

      // ---------- 树状图 ----------
      const { nodes, map, res, ys, root, cnt, D } = b, coins = P.scene === "coins";
      const rows = coins ? ["第一枚", "第二枚", "第三枚"] : ["第一次", "第二次"];
      // 袋中的球（右上角）
      if (b.items){
        const n = b.items.length, x1 = 930 - 14, gap = 34, xs = x1 - (n - 1) * gap;
        T(g, xs - 26, 44, "袋中", { size: 18, anchor: "end", fill: "aux", opacity: sub(a0, 0, 0.3) });
        b.items.forEach((it, i) => ball(g, xs + i * gap, 38, 14, it, sub(a0, 0, 0.3)));
      }
      T(g, root[0], 118, "开始", { size: 18, anchor: "middle", fill: "aux", opacity: sub(a0, 0, 0.2) });
      // 每一层的出现进度
      const win = d => d === 1 ? [a0, 0.15, 1] : !coins ? [a1, 0, 1] : d === 2 ? [a1, 0, 0.5] : [a1, 0.5, 1];
      const nodeT = nd => { const [a, w0, w1] = win(nd.d), c = cnt[nd.d], st = w0 + (w1 - w0) * 0.55 * nd.idx / c, len = (w1 - w0) * 0.45;
        return { edge: ease(sub(a, st, st + 0.7 * len)), lab: sub(a, st + 0.45 * len, st + len) }; };
      // 符合事件的结果：底色（压在最下面）
      const resY = coins ? ys[2] + 52 : ys[1] + 42;
      if (a3 > 0) res.forEach((r, i) => { if (!r.hit) return; const o = sub(a3, 0.5 * i / b.L, 0.5 * i / b.L + 0.5), w = Math.min(b.pitch - 6, 64);
        S(g, "rect", { x: r.x - w / 2, y: coins ? resY - 22 : resY - 16, width: w, height: coins ? 34 : 58, rx: 6, fill: "okS", stroke: "ok", "stroke-width": 1.8, opacity: o }); });
      // 树枝
      nodes.forEach(nd => { const t = nodeT(nd); if (t.edge <= 0) return;
        const p = nd.parent ? map[nd.parent] : null, from = p ? [p.x, p.y + 12] : [root[0], 126];
        seg(g, from, [nd.x, nd.y - 16], { width: 2, progress: t.edge }); });
      if (a3 > 0) res.forEach((r, i) => { if (!r.hit) return; const nd = r.leaf, p = map[nd.parent];
        seg(g, [p.x, p.y + 12], [nd.x, nd.y - 16], { color: "ok", width: 3.2, opacity: sub(a3, 0.5 * i / b.L, 0.5 * i / b.L + 0.5) }); });
      // 结点文字
      nodes.forEach(nd => { const t = nodeT(nd); if (t.lab <= 0) return;
        const on = a3 > 0 && nd.d === D && res.find(r => r.leaf === nd).hit;
        T(g, nd.x, nd.y + 6, nd.item.label, { size: 18, anchor: "middle", weight: 600, fill: on ? "ok" : nd.item.c === "r" ? "aO" : "ink", opacity: t.lab }); });
      // 行名
      rows.forEach((name, d) => { const o = d === 0 ? sub(a0, 0.1, 0.4) : coins ? sub(a1, d === 1 ? 0 : 0.5, d === 1 ? 0.3 : 0.8) : sub(a1, 0, 0.3);
        if (o > 0) T(g, 24, ys[d] + 6, name, { size: 18, fill: "aux", opacity: o }); });
      // 所有结果
      if (a2 > 0){
        T(g, 24, coins ? resY + 6 : resY + 19, "结果", { size: 18, fill: "aux", opacity: sub(a2, 0, 0.3) });
        res.forEach((r, i) => { const o = sub(a2, 0.6 * i / b.L, 0.6 * i / b.L + 0.4); if (o <= 0) return;
          if (coins) T(g, r.x, resY + 6, r.pth.map(q => q.label).join(""), { size: 18, anchor: "middle", fill: r.hit && a3 > 0 ? "ok" : "ink", weight: 600, opacity: o, halo: false });
          else r.pth.forEach((it, j) => ball(g, r.x, resY + j * 26, 10, it, o)); });
        T(g, 480, 444, `共 ${b.N} 种等可能的结果`, { size: 20, anchor: "middle", opacity: sub(a2, 0.6, 1) });
        if (a3 > 0) T(g, 480, 478, `事件 \`A\` 包含其中 ${b.M} 种`, { size: 20, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a3, 0.5, 1) });
      }
      if (a4 > 0) probFormula(g, 480, 540, b.M, b.N, easeOut(a4));
    }
  };
})());
