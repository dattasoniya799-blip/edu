/* 多边形的内角和与外角和：对角线分三角形 → 内角和；外角平移拼成周角 → 外角和；最后变成正多边形 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, poly, dot, arc, angleMark, pulse, lerp } = JY;
  const LET = "ABCDEFGHIJ", CN = ["", "", "", "三", "四", "五", "六", "七", "八", "九", "十"];
  const NM = n => n === 3 ? "三角形" : CN[n] + "边形", RNM = n => n === 3 ? "正三角形" : n === 4 ? "正方形" : "正" + CN[n] + "边形";
  const CX = 272, CY = 305, PX = 742, PY = 332, PR = 62, PANEL = 556;
  const FILLS = ["mainS", "okS", "keyS", "altS"], COLS = ["main", "ok", "key", "alt"];

  /* 不规则凸 n 边形（椭圆上取点，保证是凸的）和同样摆法的正 n 边形 */
  function fitTo(pts, w, h){
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const u = Math.min(w / (x1 - x0), h / (y1 - y0)), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    return pts.map(p => [CX + (p[0] - mx) * u, CY + (p[1] - my) * u]);
  }
  function shapes(n){
    const st = 2 * Math.PI / n, base = Math.PI / 2 + Math.PI / n, amp = n === 3 ? 0.12 : 0.24;
    const irr = [], reg = [];
    for (let i = 0; i < n; i++){
      const t = base + st * i + st * amp * Math.sin(2.1 * i + 0.7);
      irr.push([1.16 * Math.cos(t), Math.sin(t)]);
      const r = base + st * i;
      reg.push([Math.cos(r), Math.sin(r)]);
    }
    return { irr: fitTo(irr, 410, 350), reg: fitTo(reg, 390, 370) };
  }
  /* 由顶点算出：各内角、外角（屏幕角，度），外角扇形的起止角 */
  function angles(V){
    const n = V.length, d = i => geo.sub(V[(i + 1) % n], V[i]), ang = v => Math.atan2(v[1], v[0]) * 180 / Math.PI;
    const out = [];
    for (let i = 0; i < n; i++){
      const din = d((i - 1 + n) % n), dout = d(i);
      let a0 = ang(din), phi = ang(dout) - a0; while (phi < 0) phi += 360; while (phi >= 360) phi -= 360;
      const sideMin = Math.min(geo.len(din), geo.len(dout));
      out.push({ a0, phi, inner: 180 - phi, ext: geo.add(V[i], geo.mul(geo.unit(din), 44)), r: Math.min(27, sideMin * 0.3) });
    }
    return out;
  }
  const degTxt = v => Math.abs(v - Math.round(v)) < 1e-6 ? num(v) + "°" : "≈ " + num(v, 1) + "°";

  return {
    id: "math-tri-polygon-angles", subject: "数学", module: "三角形", title: "多边形的内角和与外角和",
    desc: "给出边数 n（3~10），从一个顶点引对角线把多边形分成 n − 2 个三角形，得出内角和 (n − 2)·180°；再把各顶点的外角平移拼成周角，得出外角和 360°；最后算正 n 边形每个内角、外角。",
    kps: ["多边形的对角线", "多边形的内角和公式 (n − 2)·180°", "多边形的外角和等于 360°", "正多边形每个内角、外角的度数", "由内角和或外角求边数"],
    params: [ { key: "n", label: "边数 n", min: 3, max: 10, step: 1 } ],
    presets: [
      { name: "六边形", p: { n: 6 } },
      { name: "五边形", p: { n: 5 } },
      { name: "四边形", p: { n: 4 } },
      { name: "三角形", p: { n: 3 } },
      { name: "十边形", p: { n: 10 } } ],
    stepNames: ["画多边形", "引对角线", "内角和", "外角", "外角拼周角", "正多边形"],
    caption(P, s){
      const n = P.n, nm = NM(n), sum = (n - 2) * 180;
      switch (s){
        case 0: return `画一个${nm} ${LET.slice(0, n).split("").map(c => "<i>" + c + "</i>").join("")}，它有 ${n} 个内角。这些内角加起来是多少？`;
        case 1: return n === 3 ? `三角形从一个顶点引不出对角线，它本身就是 1 个三角形（3 − 2 = 1）。`
          : `从顶点 <i>A</i> 出发，可以引 ${n} − 3 = ${n - 3} 条对角线，把${nm}分成 ${n} − 2 = <b>${n - 2} 个三角形</b>。`;
        case 2: return n === 3 ? `三角形的内角和是 180°，也符合这个公式：<b>内角和 = (<i>n</i> − 2) × 180° = 180°</b>。` : `${n - 2} 个三角形的内角正好拼成${nm}的内角，所以<b>内角和 = (<i>n</i> − 2) × 180° = ${sum}°</b>。`;
        case 3: return `在每个顶点处，顺着同一方向延长一条边，得到一个外角。每个外角与它相邻的内角互补。`;
        case 4: return `把 ${n} 个外角平移到同一点，它们一个接一个，正好拼成一个周角：<b>多边形的外角和 = 360°</b>，与边数无关。`;
        default: return `${RNM(n)}各角都相等：每个内角 = ${sum}° ÷ ${n} = <b>${degTxt(sum / n)}</b>，每个外角 = 360° ÷ ${n} = <b>${degTxt(360 / n)}</b>。`;
      }
    },
    draw(g, P, s, k){
      const n = P.n, sum = (n - 2) * 180, sh = shapes(n);
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const m = ease(a5), V = sh.irr.map((p, i) => geo.lerp(p, sh.reg[i], m)), AN = angles(V), C0 = geo.centroid(V);
      T(g, 24, 38, "多边形的内角和与外角和", { size: 27, fill: "main", weight: 600, halo: false });

      // 第 2 步：对角线把多边形分成三角形（到第 4 步以后变淡）
      const dim = 1 - 0.7 * sub(a3, 0, 0.6);
      if (a1 > 0){
        for (let j = 1; j <= n - 2; j++){
          const op = sub(a1, 0.3 + 0.5 * (j - 1) / Math.max(1, n - 2), 0.45 + 0.5 * j / Math.max(1, n - 2));
          if (op > 0) poly(g, [V[0], V[j], V[j + 1]], { stroke: "none", fill: FILLS[(j - 1) % 2 ? 1 : 0], opacity: 0.85 * op * dim });
        }
        for (let j = 2; j <= n - 2; j++) seg(g, V[0], V[j], { color: "main", width: 2.4, progress: ease(sub(a1, 0, 0.5)), opacity: dim });
      }
      // 第 1 步：多边形的边
      for (let i = 0; i < n; i++) seg(g, V[i], V[(i + 1) % n], { progress: ease(sub(a0, i / n * 0.8, i / n * 0.8 + 0.25)) });

      // 第 3 步：内角
      if (a2 > 0) for (let i = 0; i < n; i++){
        angleMark(g, V[(i - 1 + n) % n], V[i], V[(i + 1) % n], { r: 17, color: "key", fill: "keyS", progress: sub(a2, i / n * 0.5, i / n * 0.5 + 0.4), opacity: 1 - 0.55 * sub(a3, 0, 0.6) });
      }

      // 第 4 步：外角（延长线 + 彩色扇形）
      if (a3 > 0) for (let i = 0; i < n; i++){
        const q = AN[i], t = sub(a3, i / n * 0.5, i / n * 0.5 + 0.5);
        if (t <= 0) continue;
        seg(g, V[i], q.ext, { color: "aux", width: 2.2, dash: "7 6", progress: ease(sub(t, 0, 0.5)) });
        const sw = sub(t, 0.4, 1);
        if (sw > 0) arc(g, V[i], q.r, q.a0, q.a0 + q.phi * sw, { color: COLS[i % 4], width: 2, fill: FILLS[i % 4], sector: true, opacity: s >= 4 ? 0.75 : 1 });
      }

      // 第 5 步：外角平移到一点，拼成周角
      if (a4 > 0){
        for (let i = 0; i < n; i++){
          const q = AN[i], t = ease(sub(a4, i / n * 0.55, i / n * 0.55 + 0.4));
          if (t <= 0) continue;
          const c = geo.lerp(V[i], [PX, PY], t), r = lerp(q.r, PR, t);
          arc(g, c, r, q.a0, q.a0 + q.phi, { color: COLS[i % 4], width: 2, fill: FILLS[i % 4], sector: true, opacity: t < 1 ? 0.85 : 1 });
        }
        const done = sub(a4, 0.92, 1);
        if (done > 0){ JY.circle(g, [PX, PY], PR, { stroke: "ok", width: 3, opacity: done }); if (s === 4) pulse(g, [PX, PY], done, "ok", PR - 8); }
        dot(g, [PX, PY], { r: 4, opacity: sub(a4, 0, 0.2) });
        T(g, PX, PY + PR + 48, "外角和 = 360°", { size: 25, anchor: "middle", fill: "ok", weight: 600, opacity: done });
      }

      // 顶点、名字
      for (let i = 0; i < n; i++){
        // 名字写在“来边”的外侧垂直方向：离开内角、外角扇形和延长线都最远
        const p = V[i], din = geo.unit(geo.sub(p, V[(i - 1 + n) % n])), outw = [din[1], -din[0]];
        dot(g, p, { r: 4, opacity: sub(a0, i / n * 0.8, i / n * 0.8 + 0.2) });
        T(g, p[0] + outw[0] * 20, p[1] + outw[1] * 20 + 7, "`" + LET[i] + "`", { size: 20, anchor: "middle", opacity: sub(a0, i / n * 0.8, i / n * 0.8 + 0.3) });
      }

      // 右侧板书
      const L1 = n === 3 ? "三角形：引不出对角线" : `从 \`A\` 引对角线 ${n} − 3 = ${n - 3} 条`;
      T(g, PANEL, 108, L1, { size: 22, opacity: sub(a1, 0, 0.5) });
      T(g, PANEL, 142, `分成 ${n} − 2 = ${n - 2} 个三角形`, { size: 22, opacity: sub(a1, 0.5, 1) });
      T(g, PANEL, 196, `内角和 = (${n} − 2) × 180° = ${sum}°`, { size: 25, fill: "key", weight: 600, opacity: sub(a2, 0.5, 1) });
      if (a5 > 0){
        T(g, PANEL, 488, `${RNM(n)}：`, { size: 22, weight: 600, opacity: sub(a5, 0.3, 0.7) });
        T(g, PANEL, 522, `每个内角 = ${sum}° ÷ ${n} = ${degTxt(sum / n)}`, { size: 22, fill: "key", weight: 600, opacity: sub(a5, 0.5, 0.85) });
        T(g, PANEL, 556, `每个外角 = 360° ÷ ${n} = ${degTxt(360 / n)}`, { size: 22, fill: "main", weight: 600, opacity: sub(a5, 0.65, 1) });
        // 在最上面的顶点标出这两个角的度数
        const top = V.reduce((b, p, i) => p[1] < V[b][1] - 0.5 ? i : b, 0), q = AN[top], vt = V[top], op = sub(a5, 0.7, 1);
        const inDir = geo.unit(geo.sub(geo.add(geo.unit(geo.sub(V[(top - 1 + n) % n], vt)), geo.unit(geo.sub(V[(top + 1) % n], vt))), [0, 0]));
        T(g, vt[0] + inDir[0] * 40, vt[1] + inDir[1] * 40 + 6, num(sum / n, 1) + "°", { size: 17, anchor: "middle", fill: "key", weight: 600, opacity: op });
        const mid = geo.rad(q.a0 + q.phi / 2), er = q.r + 22;
        T(g, vt[0] + Math.cos(mid) * er, vt[1] + Math.sin(mid) * er + 6, num(360 / n, 1) + "°", { size: 17, anchor: "middle", fill: "main", weight: 600, opacity: op });
      }
    }
  };
})());
