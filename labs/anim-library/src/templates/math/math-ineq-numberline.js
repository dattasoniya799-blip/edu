/* 在数轴上表示不等式（组）的解集 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, lerp, num, seg, dot, arrow, pulse } = JY;
  const AXY = 324, LX0 = 90, LX1 = 870, EDGE_L = 66, EDGE_R = 892;   // 数轴位置、刻度区、折线画到的两端
  const H1 = 46, H2 = 86;                                              // 两条折线的高度
  const OPS = [">", "≥", "<", "≤"];
  const isLow = op => op === ">" || op === "≥";                        // 大于型（向右）
  const closed = op => op === "≥" || op === "≤";
  const flip = op => ({ ">": "<", "≥": "≤", "<": ">", "≤": "≥" })[op];
  const opH = op => ({ ">": "&gt;", "≥": "≥", "<": "&lt;", "≤": "≤" })[op];

  function build(P){
    const sys = P.mode === "system";
    const items = [{ v: P.a, op: P.opA, col: "main", h: H1, n: "①" }];
    if (sys) items.push({ v: P.b, op: P.opB, col: "alt", h: H2, n: "②" });
    const vs = items.map(t => t.v).concat(0);
    let lo = Math.floor(Math.min(...vs)) - 2, hi = Math.ceil(Math.max(...vs)) + 2;
    while (hi - lo < 10){ lo -= 1; if (hi - lo < 10) hi += 1; }
    const u = (LX1 - LX0) / (hi - lo), X = v => LX0 + (v - lo) * u, labStep = u >= 34 ? 1 : 2;
    // 解集（交集）：下界 L（含/不含）、上界 R
    let L = -Infinity, Lc = false, R = Infinity, Rc = false;
    items.forEach(t => { if (isLow(t.op)){ if (t.v > L || (t.v === L && !closed(t.op))){ L = t.v; Lc = closed(t.op); } }
      else { if (t.v < R || (t.v === R && !closed(t.op))){ R = t.v; Rc = closed(t.op); } } });
    const empty = L > R || (L === R && !(Lc && Rc)), point = L === R && Lc && Rc;
    // 口诀
    let rule = "";
    if (sys){ const l1 = isLow(P.opA), l2 = isLow(P.opB);
      rule = l1 && l2 ? "同大取大" : !l1 && !l2 ? "同小取小" : empty ? "大大小小找不到" : point ? "两界点重合且都含等号，只剩一个数" : "大小小大中间找"; }
    return { sys, items, lo, hi, u, X, labStep, L, Lc, R, Rc, empty, point, rule };
  }
  /* 解集的写法（舞台用） */
  function answer(B){
    if (B.empty) return "无解";
    if (B.point) return "`x` = " + num(B.L);
    const l = B.L > -Infinity ? num(B.L) + (B.Lc ? " ≤ " : " < ") : "", r = B.R < Infinity ? (B.Rc ? " ≤ " : " < ") + num(B.R) : "";
    if (l && r) return l + "`x`" + r;
    if (l) return "`x`" + (B.Lc ? " ≥ " : " > ") + num(B.L);
    return "`x`" + r;
  }
  const ineq = t => "`x` " + t.op + " " + num(t.v);
  const ineqH = t => `<i>x</i> ${opH(t.op)} ${num(t.v)}`;
  const toH = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/</g, "&lt;").replace(/&lt;(\/?i)>/g, "<$1>");
  /* 单个不等式“取数检验”用的两个数：一个在解集里，一个不在 */
  const tests = t => isLow(t.op) ? { vi: Math.floor(t.v) + 1, vo: Math.ceil(t.v) - 1 } : { vi: Math.ceil(t.v) - 1, vo: Math.floor(t.v) + 1 };
  const holds = (x, t) => ({ ">": x > t.v, "≥": x >= t.v, "<": x < t.v, "≤": x <= t.v })[t.op];

  function marker(g, p, t, o = 1){
    if (closed(t.op)) dot(g, p, { r: 6.5, color: t.col, opacity: o });
    else dot(g, p, { r: 7, hollow: true, color: t.col, width: 3, opacity: o });
  }
  function brace(g, x, ya, yb, o = {}){
    const ym = (ya + yb) / 2;
    S(g, "path", { d: `M${x + 8} ${ya}Q${x} ${ya} ${x} ${ya + 9}L${x} ${ym - 7}Q${x} ${ym} ${x - 7} ${ym}Q${x} ${ym} ${x} ${ym + 7}L${x} ${yb - 9}Q${x} ${yb} ${x + 8} ${yb}`,
      fill: "none", stroke: "ink", "stroke-width": 2.2, "stroke-linecap": "round", opacity: o.opacity });
  }
  function tc(g, cx, y, s, o){
    const t = T(g, cx, y, s, { ...o, anchor: "middle" }); let w = 0; try { w = t.getComputedTextLength(); } catch (e){}
    const x = clamp(cx, 26 + w / 2, 934 - w / 2); if (x !== cx) t.setAttribute("x", x); return t;
  }

  return {
    id: "math-ineq-numberline", subject: "数学", module: "方程与不等式", title: "不等式（组）的解集",
    desc: "在数轴上表示一个不等式或由两个不等式组成的不等式组的解集：画界点（实心/空心）和折线，找公共部分，写出解集和口诀。参数填化简后的形式 x > a、x ≤ b 等；无解也能画。",
    kps: ["在数轴上表示不等式的解集", "一元一次不等式组的解集", "实心点与空心圈", "确定不等式组解集的口诀"],
    params: [
      { key: "mode", label: "类型", values: ["single", "system"], names: ["一个不等式", "不等式组"] },
      { key: "a", label: "a（第一个：x 符号A a）", min: -10, max: 10, step: 0.5 },
      { key: "opA", label: "符号 A", values: OPS },
      { key: "b", label: "b（第二个：x 符号B b）", min: -10, max: 10, step: 0.5, optional: true },
      { key: "opB", label: "符号 B", values: OPS, optional: true } ],
    presets: [
      { name: "大小小大中间找", p: { mode: "system", a: -1, opA: ">", b: 3, opB: "≤" } },
      { name: "一个不等式 x ≥ 2", p: { mode: "single", a: 2, opA: "≥", b: 0, opB: ">" } },
      { name: "同大取大", p: { mode: "system", a: 1, opA: "≥", b: 4, opB: ">" } },
      { name: "同小取小", p: { mode: "system", a: -2, opA: "<", b: 2.5, opB: "<" } },
      { name: "大大小小找不到（无解）", p: { mode: "system", a: 3, opA: ">", b: -1, opB: "<" } },
      { name: "填错的例子（不等式组缺 b）", p: { mode: "system", a: 2, opA: ">" }, bad: true } ],
    validate(P){
      if (P.mode !== "system") return null;
      if (P.b == null || P.opB == null) return "不等式组需要两个不等式：请同时给出 b 和 opB（如 b: 5, opB: \"≤\"）。";
      if (P.a === P.b && P.opA !== P.opB && closed(P.opA) !== closed(P.opB)){
        const B = build(P);
        return `两个界点都是 ${num(P.a)}，一个含等号一个不含，同一点既要实心又要空心，画不清。这组不等式的解集是：${answer(B).replace(/`/g, "")}，可直接写出。`;
      }
      return null;
    },
    stepNames: ["画数轴", "标界点", "画方向", "找解集", "写出解集"],
    caption(P, s){
      const B = build(P), [t1, t2] = B.items, ans = toH(answer(B));
      const pt = t => `${num(t.v)} 处画<b>${closed(t.op) ? "实心点" : "空心圈"}</b>`;
      switch (s){
        case 0: return B.sys ? `不等式组由 ${ineqH(t1)} 和 ${ineqH(t2)} 组成。先画数轴：原点、正方向、单位长度。`
          : `要在数轴上表示 ${ineqH(t1)} 的解集。先画数轴：原点、正方向、单位长度。`;
        case 1: return B.sys ? `标出两个界点：${pt(t1)}，${pt(t2)}。含等号画实心点，不含等号画空心圈。`
          : `界点是 ${num(t1.v)}。“${opH(t1.op)}”${closed(t1.op) ? "含等号，" + num(t1.v) + " 在解集里，画<b>实心点</b>" : "不含等号，" + num(t1.v) + " 不在解集里，画<b>空心圈</b>"}。`;
        case 2: { const d = t => `${ineqH(t)} 向${isLow(t.op) ? "右" : "左"}画`;
          return B.sys ? `大于向右画，小于向左画：① ${d(t1)}，② ${d(t2)}。两条折线画在不同高度。`
            : `${ineqH(t1)} 表示比 ${num(t1.v)} ${isLow(t1.op) ? "大" : "小"}的数，在界点<b>${isLow(t1.op) ? "右" : "左"}边</b>，从界点向${isLow(t1.op) ? "右" : "左"}画。`; }
        case 3: { if (!B.sys){ const { vi, vo } = tests(t1);
            return `取数检验：${num(vi)} ${opH(t1.op)} ${num(t1.v)} 成立，${num(vo)} ${opH(t1.op)} ${num(t1.v)} 不成立。解集就是折线盖住的部分。`; }
          if (B.empty) return `两条折线<b>没有重叠</b>的部分，找不到同时满足两个不等式的数。`;
          if (B.point) return `两条折线只在 ${num(B.L)} 这一点重合，这个数同时满足两个不等式。`;
          return `两条折线都盖住的部分是<b>公共部分</b>，其中的数同时满足两个不等式。`; }
        default: return B.sys ? `不等式组的解集是 <b>${ans}</b>。口诀：<b>${B.rule}</b>。`
          : `不等式的解集是 <b>${ans}</b>。记住：大于向右，小于向左；有等号实心，无等号空心。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { sys, items, lo, hi, u, X, labStep } = B;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, sys ? "不等式组的解集" : "不等式的解集", { size: 27, fill: "main", weight: 600, halo: false });
      // 左上：题目
      if (sys){
        brace(g, 40, 64, 144, { opacity: sub(a0, 0, 0.4) });
        items.forEach((t, i) => T(g, 56, 96 + i * 38, ineq(t) + "　" + t.n, { size: 24, fill: t.col, weight: 600, halo: false, opacity: sub(a0, 0.1 + 0.2 * i, 0.5 + 0.2 * i) }));
      } else T(g, 40, 98, ineq(items[0]), { size: 26, fill: "main", weight: 600, halo: false, opacity: sub(a0, 0, 0.4) });

      // 数轴：箭头、刻度、刻度数字（界点附近的刻度数字让给界点）
      const ax = ease(sub(a0, 0, 0.6));
      arrow(g, 50, AXY, lerp(50, 912, ax), AXY, "ink", 2.4);
      const bl = items.map((t, i) => ({ x: X(t.v), t }));
      // 两个界点的数字离得太近时，第二个往下挪一行
      if (bl.length === 2 && bl[0].t.v !== bl[1].t.v && Math.abs(bl[0].x - bl[1].x) < 44) bl[1].row = 1;
      for (let v = lo; v <= hi; v++){
        const px = X(v), o = sub(a0, 0.3 + 0.4 * (v - lo) / (hi - lo), 0.5 + 0.4 * (v - lo) / (hi - lo)); if (o <= 0) continue;
        seg(g, [px, AXY - 6], [px, AXY], { width: 1.8, opacity: o });
        const near = a1 > 0 && bl.some(q => !q.row && Math.abs(q.x - px) < 0.3 * (18 * num(q.t.v).length + 17 * num(v).length) + 8);   // 按两边数字的宽度让位
        if (v % labStep === 0 && !near) T(g, px, AXY + 28, num(v), { size: 17, anchor: "middle", fill: v === 0 ? "ink" : "aux", opacity: o });
      }

      // 第 4 步：解集（公共部分）的底色，先画，压在折线下面
      if (a3 > 0){
        const xl = B.L > -Infinity ? X(B.L) : EDGE_L, xr = B.R < Infinity ? X(B.R) : EDGE_R, top = sys ? AXY - H2 - 6 : AXY - H1 - 6;
        const ob = sub(a3, sys ? 0 : 0.5, sys ? 0.6 : 1);
        if (!B.empty && !B.point && ob > 0){
          const w = (xr - xl) * ease(ob);
          const x0 = B.L > -Infinity ? xl : xr - w;
          S(g, "rect", { x: x0, y: top, width: w, height: AXY - top, fill: "okS", opacity: 0.75 });
          seg(g, [x0, AXY], [x0 + w, AXY], { color: "ok", width: 6 });
          if (ob > 0.5) tc(g, (xl + xr) / 2, top - 12, sys ? "公共部分" : "解集", { size: 20, fill: "ok", weight: 600, opacity: sub(ob, 0.5, 1) });
        }
        if (B.point && ob > 0){
          const p = [X(B.L), AXY];
          S(g, "circle", { cx: p[0], cy: p[1], r: 13, fill: "okS", stroke: "ok", "stroke-width": 2.4, opacity: ob });
          tc(g, p[0], AXY - H2 - 18, "公共部分只有一个点", { size: 20, fill: "ok", weight: 600, opacity: ob });
        }
        if (B.empty && ob > 0){
          tc(g, (X(B.L) + X(B.R)) / 2, AXY - H2 - 18, "没有公共部分", { size: 20, fill: "key", weight: 600, opacity: ob });
        }
      }

      // 第 3 步：折线（先竖着升起，再朝解集方向画出去）
      if (a2 > 0){
        items.forEach((t, i) => {
          const r = sys ? sub(a2, i * 0.5, i * 0.5 + 0.5) : a2; if (r <= 0) return;
          const px = X(t.v), y = AXY - t.h, end = isLow(t.op) ? EDGE_R : EDGE_L;
          seg(g, [px, AXY], [px, y], { color: t.col, width: 2.6, progress: ease(sub(r, 0, 0.3)) });
          seg(g, [px, y], [end, y], { color: t.col, width: 2.6, progress: ease(sub(r, 0.3, 1)) });
          if (sys && r > 0.6){
            const lx = isLow(t.op) ? Math.min(end - 20, px + 26) : Math.max(end + 20, px - 26);
            T(g, lx, y - 9, t.n, { size: 18, anchor: isLow(t.op) ? "start" : "end", fill: t.col, weight: 600, opacity: sub(r, 0.6, 1) });
          }
        });
      }

      // 第 2 步：界点（实心 / 空心）和界点的数
      if (a1 > 0){
        items.forEach((t, i) => {
          const r = sys ? sub(a1, i * 0.4, i * 0.4 + 0.6) : a1; if (r <= 0) return;
          const p = [X(t.v), AXY];
          marker(g, p, t, easeOut(r));
          if (s === 1) pulse(g, p, r, t.col, 9);
          const q = bl[i]; if (i === 1 && items[0].v === t.v) return;   // 两界点相同，数只写一次
          T(g, p[0], AXY + 28 + (q.row ? 22 : 0), num(t.v), { size: 18, anchor: "middle", fill: t.col, weight: 600, opacity: r });
        });
      }

      // 一个不等式：第 4 步取数检验
      if (!sys && a3 > 0){
        const t = items[0], { vi, vo } = tests(t);
        [[vi, true], [vo, false]].forEach(([v, ok], j) => {
          const p = [X(v), AXY], o = sub(a3, j * 0.25, j * 0.25 + 0.3); if (o <= 0) return;
          dot(g, p, { r: 5, color: ok ? "ok" : "key", opacity: o });
          T(g, p[0], AXY - 16, ok ? "✓" : "✗", { size: 20, anchor: "middle", fill: ok ? "ok" : "key", weight: 600, opacity: o });
          tc(g, 480, 420 + j * 38, `取 \`x\` = ${num(v)}：${num(v)} ${t.op} ${num(t.v)} ${ok ? "成立 ✓" : "不成立 ✗"}`, { size: 21, fill: ok ? "ok" : "key", opacity: o });
        });
      }

      // 第 5 步：解集与口诀
      if (a4 > 0){
        tc(g, 480, 508, (sys ? "不等式组的解集是 " : "不等式的解集是 ") + answer(B), { size: 28, fill: B.empty ? "key" : "ok", weight: 600, opacity: sub(a4, 0, 0.5) });
        tc(g, 480, 552, sys ? "口诀：" + B.rule : "大于向右画，小于向左画；有等号实心，无等号空心", { size: 22, fill: "key", opacity: sub(a4, 0.4, 1) });
      }
    }
  };
})());
