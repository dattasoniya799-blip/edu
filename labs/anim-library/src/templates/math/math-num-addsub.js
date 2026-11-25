/* 有理数的加减：在数轴上移动 */
JY.register((() => {
  const { S, T, arrow, vis, sub, ease, easeOut, num, seg, dot, pulse, lerp, clamp } = JY;
  const Y = 312;
  const par = v => v < 0 ? `(${num(v)})` : num(v);          // 第二个数是负数要加括号
  const tw = (s, size) => [...String(s).replace(/[`]/g, "")].reduce((w, c) => w + (/[一-鿿，。（）：]/.test(c) ? size : size * 0.56), 0);
  const cxIn = (x, w) => Math.max(26 + w / 2, Math.min(934 - w / 2, x));

  function build(P){
    const { a, b } = P, minus = P.op === "减", sym = minus ? "−" : "+";
    const c = minus ? -b : b, r = a + c;                     // 减法先变成加上相反数
    let lo = Math.min(0, a, r) - 1, hi = Math.max(0, a, r) + 1;
    if (hi - lo < 12){ const m = (hi + lo) / 2; lo = Math.floor(m - 6); hi = lo + 12; }
    const u = 840 / (hi - lo), X = v => 480 + (v - (lo + hi) / 2) * u;
    const xa = X(a), xr = X(r), dir = Math.sign(c);
    // 起点、落点的标注写在数轴下方；挨得近就向两边推开
    const L = [{ x: xa, t: "起点 " + num(a), col: "main" }, { x: xr, t: "落点 " + num(r), col: "ok" }];
    L.forEach(o => { o.w = tw(o.t, 19); o.cx = o.x; });
    if (c !== 0){ const [l, rr] = xa < xr ? [L[0], L[1]] : [L[1], L[0]], gap = (l.w + rr.w) / 2 + 14;
      if (rr.cx - l.cx < gap){ const m = (l.cx + rr.cx) / 2; l.cx = m - gap / 2; rr.cx = m + gap / 2; } }
    L.forEach(o => { o.cx = cxIn(o.cx, o.w); });
    // 算式与法则
    const e1 = `${num(a)} ${sym} ${par(b)}`, e2 = minus ? `${num(a)} + ${par(c)}` : e1;
    let kind, how, rule;
    if (c === 0){ kind = "zero"; how = num(r); rule = "一个数同 0 相加，仍得这个数"; }
    else if (a === 0){ kind = "zero"; how = num(r); rule = "一个数同 0 相加，仍得这个数"; }
    else if (a + c === 0){ kind = "opp"; how = "0"; rule = "互为相反数的两个数相加得 0"; }
    else if (Math.sign(a) === Math.sign(c)){ kind = "same"; how = `${r < 0 ? "−" : "+"}(${Math.abs(a)} + ${Math.abs(c)}) = ${num(r)}`; rule = "同号两数相加，取相同的符号，并把绝对值相加"; }
    else { kind = "diff"; const big = Math.max(Math.abs(a), Math.abs(c)), sm = Math.min(Math.abs(a), Math.abs(c));
      how = `${r < 0 ? "−" : "+"}(${big} − ${sm}) = ${num(r)}`; rule = "异号两数相加，取绝对值较大的加数的符号，再用较大的绝对值减去较小的绝对值"; }
    return { a, b, c, r, minus, lo, hi, u, X, xa, xr, dir, L, e1, e2, kind, how, rule };
  }

  return {
    id: "math-num-addsub", subject: "数学", module: "数与式", title: "有理数的加减",
    desc: "给出两个整数 a、b（−9~9）和运算（加或减），在数轴上从 a 出发移动 |b| 个单位（减法先化成加上相反数），得到结果并对应加法法则。讲有理数加减法的意义与法则时用。",
    kps: ["有理数的加法法则", "有理数的减法法则（减去一个数等于加上它的相反数）", "用数轴表示有理数的加减", "相反数"],
    params: [
      { key: "a", label: "a（起点）", min: -9, max: 9, step: 1 },
      { key: "b", label: "b", min: -9, max: 9, step: 1 },
      { key: "op", label: "运算", values: ["加", "减"], names: ["加法 a + b", "减法 a − b"] } ],
    presets: [
      { name: "异号相加 5 + (−3)", p: { a: 5, b: -3, op: "加" } },
      { name: "同号相加 (−2) + (−4)", p: { a: -2, b: -4, op: "加" } },
      { name: "减去负数 3 − (−4)", p: { a: 3, b: -4, op: "减" } },
      { name: "小减大 2 − 7", p: { a: 2, b: 7, op: "减" } },
      { name: "互为相反数相加", p: { a: -6, b: 6, op: "加" } },
      { name: "填错的例子（a 不是整数）", p: { a: 2.5, b: 3, op: "加" }, bad: true } ],
    validate(P){
      if (!Number.isInteger(P.a) || !Number.isInteger(P.b)) return `a、b 必须是 −9 到 9 的整数（现在 a = ${num(P.a)}，b = ${num(P.b)}），这样才能在数轴上一格一格地移动。`;
      return null; },
    stepNames: ["找起点", "判断方向", "移动", "落点", "算式与法则"],
    dur: [1300, 1300, 2200, 1300, 1300],
    caption(P, s){
      const B = build(P), { a, b, c, r, minus } = B, dirW = c > 0 ? "右" : "左";
      switch (s){
        case 0: return `要算 <b>${B.e1}</b>。先在数轴上找到起点 ${num(a)}。`;
        case 1: if (minus) return `<b>减去一个数，等于加上这个数的相反数</b>：${B.e1} = ${B.e2}。` + (c === 0 ? `加 0，不用移动。` : `加${c > 0 ? "正" : "负"}数，向${dirW}移动。`);
          return c === 0 ? `加上 0，点不用移动。` : `加正数向右移动，加负数向左移动。这里加的是 ${num(c)}，所以<b>向${dirW}</b>移动。`;
        case 2: return c === 0 ? `移动 0 个单位，点留在原地。` : `从 ${num(a)} 出发，向${dirW}移动 |${num(c)}| = ${Math.abs(c)} 个单位长度。`;
        case 3: return `落点表示的数是 ${num(r)}，所以 <b>${B.e1} = ${num(r)}</b>。`;
        default: { const pre = minus ? "化成加法后，" : "", A = num(a), C = num(c);
          if (B.kind === "same") return `${pre}${A} 与 ${C} 同号，<b>取相同的符号，并把绝对值相加</b>，得 ${num(r)}。`;
          if (B.kind === "diff"){ const big = Math.abs(a) > Math.abs(c) ? A : C;
            return `${pre}${A} 与 ${C} 异号，${big} 的绝对值较大，<b>取它的符号，再用较大的绝对值减去较小的绝对值</b>，得 ${num(r)}。`; }
          if (B.kind === "opp") return `${pre}${A} 与 ${C} 互为相反数，<b>互为相反数的两个数相加得 0</b>。`;
          return `${pre}<b>一个数同 0 相加，仍得这个数</b>，结果是 ${num(r)}。`; }
      }
    },
    draw(g, P, s, k){
      const B = build(P), { a, c, r, lo, hi, u, X, xa, xr, dir, L } = B;
      T(g, 24, 38, "有理数的加减", { size: 27, fill: "main", weight: 600, halo: false });
      const back = S(g, "g", {});

      // 数轴（一开始就有）+ 第 1 步的起点
      const a0 = vis(s, k, 0), pa = ease(sub(a0, 0, 0.45));
      arrow(g, X(lo) - 22, Y, lerp(X(lo), X(hi) + 32, pa), Y, "ink", 2.6);
      for (let i = Math.ceil(lo); i <= hi; i++){ const t = sub(a0, 0.2 + (i - lo) / (hi - lo) * 0.25, 0.3 + (i - lo) / (hi - lo) * 0.25); if (t <= 0) continue;
        seg(g, [X(i), Y - 7], [X(i), Y], { width: i === 0 ? 2.6 : 1.8, opacity: t });
        T(g, X(i), Y + 25, num(i), { size: 16, anchor: "middle", fill: i === 0 ? "ink" : "aux", weight: i === 0 ? 600 : 400, opacity: t }); }

      const a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      const n = Math.abs(c), hH = Math.min(u * 0.45, 26);

      // 第 2 步：减法化加法（上方），方向箭头
      if (a1 > 0 && B.minus)
        T(g, 480, 118, `${B.e1} = ${B.e2}`, { size: 27, anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0, 0.5) * (1 - 0.65 * a4) });
      const ay = Y - 84;
      if (a1 > 0 && n > 0){
        const stub = Math.min(58, Math.abs(xr - xa)), x2 = lerp(xa + dir * stub, xr, ease(sub(a2, 0, 1)));
        const t1 = ease(sub(a1, 0.4, 0.9));
        arrow(g, xa, ay, lerp(xa, x2, t1), ay, "key", 3.2);
        const txt = a2 > 0.5 ? `向${dir > 0 ? "右" : "左"}移动 ${n} 个单位` : `向${dir > 0 ? "右" : "左"}`;
        const tx = a2 > 0.5 ? (xa + xr) / 2 : xa + dir * stub / 2;
        T(g, cxIn(tx, tw(txt, 20)), ay - 14, txt, { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0.6, 1) });
        seg(back, [xa, Y - 10], [xa, ay + 6], { color: "aux", width: 1.6, dash: "4 5", opacity: t1 });
      }
      if (a1 > 0 && n === 0) T(g, xa, ay - 14, "不移动", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0.4, 1) });

      // 第 3 步：一格一格地跳
      if (a2 > 0 && n > 0){
        const prog = a2 * n;
        for (let i = 0; i < n; i++){ const t = clamp(prog - i, 0, 1); if (t <= 0) break;
          const x0 = X(a + dir * i), x1 = X(a + dir * (i + 1)), xm = (x0 + x1) / 2;
          const p = S(g, "path", { d: `M${x0} ${Y - 3} Q${xm} ${Y - 2 * hH} ${x1} ${Y - 3}`, fill: "none", stroke: "key", "stroke-width": 2.4, "stroke-linecap": "round", opacity: 0.85 });
          if (t < 1){ const L2 = 200; p.setAttribute("stroke-dasharray", `${L2 * t} ${L2}`); p.setAttribute("pathLength", L2); }
          if (t >= 1 && u >= 30) T(g, xm, Y - hH - 9, String(i + 1), { size: 16, anchor: "middle", fill: "key", opacity: 0.9 });
        }
        if (a2 < 1){ const i = Math.min(n - 1, Math.floor(prog)), t = prog - i, x0 = X(a + dir * i), x1 = X(a + dir * (i + 1));
          const xx = lerp(x0, x1, t), yy = (1 - t) * (1 - t) * (Y - 3) + 2 * t * (1 - t) * (Y - 2 * hH) + t * t * (Y - 3);
          dot(g, [xx, yy], { r: 7, color: "key" }); }
      }

      // 起点
      if (a0 > 0){ const t = sub(a0, 0.6, 1), o = L[0];
        dot(g, [xa, Y], { r: 7 * easeOut(t), color: "main" });
        if (s === 0) pulse(g, [xa, Y], t, "main", 7);
        if (Math.abs(o.cx - o.x) > 6) seg(back, [o.x, Y + 9], [o.cx, Y + 44], { color: "main", width: 1.4, opacity: t * 0.7 });
        T(g, o.cx, Y + 62, o.t, { size: 19, anchor: "middle", fill: "main", weight: 600, opacity: t }); }

      // 第 4 步：落点
      if (a3 > 0){ const o = L[1];
        dot(g, [xr, Y], { r: 8 * easeOut(a3), color: "ok" });
        if (s === 3) pulse(g, [xr, Y], a3, "ok", 8);
        if (Math.abs(o.cx - o.x) > 6) seg(back, [o.x, Y + 9], [o.cx, Y + 44], { color: "ok", width: 1.4, opacity: a3 * 0.7 });
        T(g, o.cx, Y + 62, o.t, { size: 19, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a3, 0.3, 1) });
        T(g, 480, 478, `${B.e1} = ${num(r)}`, { size: 28, anchor: "middle", fill: s === 3 ? "ok" : "ink", weight: 600, opacity: sub(a3, 0.4, 1) * (1 - a4) });
      }

      // 第 5 步：算式与法则
      if (a4 > 0){
        const parts = [B.e1]; if (B.minus) parts.push(B.e2); if (B.kind === "same" || B.kind === "diff") parts.push(B.how); else parts.push(num(r));
        T(g, 480, 478, parts.join(" = "), { size: 28, anchor: "middle", fill: "ok", weight: 600, opacity: a4 });
        const rule = B.rule, size = tw(rule, 21) > 860 ? 19 : 21;
        T(g, 480, 540, rule, { size, anchor: "middle", fill: "ink", opacity: sub(a4, 0.4, 1) });
      }
    }
  };
})());
