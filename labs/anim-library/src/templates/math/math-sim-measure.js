/* 相似的应用：测量高度（影子法 / 标杆法 / 镜面反射法） */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, lerp, num, geo, seg, dot, poly, fracT, angleMark, rightAngle, parMark, labelPt, pulse, card, arrow } = JY;
  const GY = 462;                                   // 地面在舞台上的 y
  const fm = v => num(v, 2);
  const eqs = v => Math.abs(v * 100 - Math.round(v * 100)) > 1e-6 ? "≈" : "=";
  const METHOD = { shadow: "影子法", pole: "标杆法", mirror: "镜面反射法" };
  const val = P => ({ m: P.method, near: P.near, far: P.far, pole: P.pole == null ? 2 : P.pole, eye: P.eye == null ? 1.6 : P.eye, tree: P.obj === "tree", obj: P.obj === "tree" ? "树" : "旗杆" });

  /* 由数据算出物体高度 */
  function model(P){
    const v = val(P);
    if (v.m === "shadow") return { ...v, H: v.pole * v.far / v.near };
    if (v.m === "mirror") return { ...v, H: v.eye * v.far / v.near };
    const AH = (v.pole - v.eye) * (v.near + v.far) / v.near;
    return { ...v, AH, H: v.eye + AH };
  }

  /* 场景布局：米 → 舞台像素（同一比例尺） */
  function layout(P){
    const d = model(P), { m, near, far, pole, eye, H } = d;
    let L, R, gap = 0;
    if (m === "shadow"){ L = 170; R = 540; gap = 120; }
    else if (m === "mirror"){ L = 170; R = 500; }
    else { L = 130; R = 468; }
    const u = Math.min((R - L - gap) / (near + far), 340 / H, 80);
    const wpx = (near + far) * u + gap, x0 = L + (R - L - wpx) / 2, Y = h => GY - h * u, p = {};
    if (m === "shadow"){
      p.B = [x0, GY]; p.A = [x0, Y(H)]; p.C = [x0 + far * u, GY]; p.E = [p.C[0] + gap, GY]; p.D = [p.E[0], Y(pole)]; p.F = [p.E[0] + near * u, GY];
    } else if (m === "mirror"){
      p.B = [x0, GY]; p.A = [x0, Y(H)]; p.C = [x0 + far * u, GY]; p.E = [p.C[0] + near * u, GY]; p.D = [p.E[0], Y(eye)];
    } else {
      p.F = [x0, GY]; p.E = [x0, Y(eye)]; p.D = [x0 + near * u, GY]; p.C = [p.D[0], Y(pole)]; p.B = [x0 + (near + far) * u, GY]; p.A = [p.B[0], Y(H)];
      p.G = [p.D[0], Y(eye)]; p.H = [p.B[0], Y(eye)];
    }
    return { d, u, p, nearPx: near * u, farPx: far * u };
  }

  /* 抽出来的两个直角三角形：top 是竖直直角边的上端，ra 是直角顶点，ac 是那个相等的锐角 */
  function tris(d){
    if (d.m === "shadow") return { raLeft: true,
      big: { n: ["A", "B", "C"], v: d.H, w: d.far, wl: fm(d.far) + " m" }, small: { n: ["D", "E", "F"], v: d.pole, w: d.near, vl: fm(d.pole) + " m", wl: fm(d.near) + " m" } };
    if (d.m === "mirror") return { raLeft: true,
      big: { n: ["A", "B", "C"], v: d.H, w: d.far, wl: fm(d.far) + " m" }, small: { n: ["D", "E", "C"], v: d.eye, w: d.near, vl: fm(d.eye) + " m", wl: fm(d.near) + " m" } };
    return { raLeft: false,
      big: { n: ["A", "H", "E"], v: d.AH, w: d.near + d.far, wl: fm(d.near + d.far) + " m" }, small: { n: ["C", "G", "E"], v: d.pole - d.eye, w: d.near, vl: fm(d.pole - d.eye) + " m", wl: fm(d.near) + " m" } };
  }
  function panel(d){
    const t = tris(d), b = t.big, s = t.small, f = clamp(s.w / b.w, 0.45, 0.8);
    const sb = Math.min(150 / b.w, 126 / b.v, 222 / ((1 + f) * b.w)), W1 = b.w * sb, V1 = b.v * sb, W2 = W1 * f, V2 = V1 * f;
    const used = 62 + W1 + 74 + W2, x = 576 + (360 - used) / 2, BY = 232;
    const mk = (q, ra, W, V) => { const ac = [t.raLeft ? ra + W : ra - W, BY]; return { ...q, top: [ra, BY - V], ra: [ra, BY], ac, W, V }; };
    if (t.raLeft) return { raLeft: true, big: mk(b, x + 62, W1, V1), small: mk(s, x + 62 + W1 + 74, W2, V2) };
    return { raLeft: false, big: mk(b, x + W1, W1, V1), small: mk(s, x + W1 + 74 + W2, W2, V2) };
  }

  function validate(P){
    const d = val(P);
    if ((d.m === "shadow" || d.m === "pole") && P.pole == null) return `${METHOD[d.m]}要给出标杆高 pole（米）。`;
    if ((d.m === "mirror" || d.m === "pole") && P.eye == null) return `${METHOD[d.m]}要给出人眼离地的高度 eye（米）。`;
    if (d.m !== "pole"){
      const r = d.far / d.near, who = d.m === "shadow" ? "标杆" : "人眼";
      if (r < 1.2) return `far ÷ near = ${num(r)}，算出的高度只有${who}高的 ${num(r)} 倍，物体并不比${who}高多少。请让 far 至少是 near 的 1.2 倍。`;
      if (r > 12) return `far ÷ near = ${num(r)}，物体高是${who}高的 ${num(r)} 倍，${who}在画面里小得看不清。请让 far 不超过 near 的 12 倍。`;
      const L = layout(P);
      if ((d.m === "shadow" ? d.pole : d.eye) * L.u < 20) return `near + far = ${fm(d.near + d.far)} m，场景太宽，${d.m === "shadow" ? "标杆" : "人"}在画面里只有几个像素高。请把 near、far 都减小一些（如 far 不超过 ${fm(Math.floor((d.m === "shadow" ? d.pole : d.eye) * 15))} m）。`;
      return null;
    }
    if (d.pole < d.eye + 0.2) return `标杆高 ${fm(d.pole)} m 必须比人眼高 ${fm(d.eye)} m 至少高 0.2 m，视线才能越过杆顶看到物体顶端。`;
    if (d.far < d.near) return `标杆到物体的距离 far = ${fm(d.far)} m 比人到标杆的距离 near = ${fm(d.near)} m 还小。标杆法里标杆应在人和物体之间、离人较近，请让 far ≥ near。`;
    if ((d.pole - d.eye) / d.near < 0.1) return `标杆只比人眼高 ${fm(d.pole - d.eye)} m，人却离标杆 ${fm(d.near)} m，视线几乎是水平的，画不清楚。请加高标杆或让人靠近标杆。`;
    const H = model(P).H;
    if (H > 12 * d.eye) return `算出物体高约 ${fm(H)} m，是人眼高的 ${num(H / d.eye, 1)} 倍，人在画面里小得看不清。请减小 far 或降低标杆。`;
    const L = layout(P);
    if (L.nearPx < 36) return `人到标杆的距离 ${fm(d.near)} m 相对整个场景太小，人和标杆挤在一起画不清楚。请加大 near（或减小 far）。`;
    if (L.farPx < 80 && L.nearPx < 90) return `人、标杆、物体挤在一起，画不清楚。请把 near 和 far 都加大一些。`;
    if (d.eye * L.u < 20) return `near + far = ${fm(d.near + d.far)} m，场景太宽，人在画面里只有几个像素高。请把 near、far 都减小一些。`;
    return null;
  }

  /* 画小人：脚在 footX，眼睛（头的中心）在 eyeY */
  function person(g, footX, eyeY, u, op){
    const h = GY - eyeY, rh = clamp(0.11 * u, 3.5, 11), gg = S(g, "g", { opacity: op }), w = Math.max(1.6, Math.min(2.6, h / 18));
    S(gg, "circle", { cx: footX, cy: eyeY, r: rh, fill: "bg", stroke: "ink", "stroke-width": w });
    const neck = eyeY + rh, hip = GY - 0.47 * h, sh = neck + 0.1 * h, lw = 0.13 * h;
    seg(gg, [footX, neck], [footX, hip], { width: w });
    seg(gg, [footX, hip], [footX - lw, GY], { width: w }); seg(gg, [footX, hip], [footX + lw, GY], { width: w });
    seg(gg, [footX, sh], [footX - lw * 1.1, hip - 0.04 * h], { width: w }); seg(gg, [footX, sh], [footX + lw * 1.1, hip - 0.04 * h], { width: w });
    return Math.max(rh, lw * 1.1);
  }
  /* 画被测物体：旗杆或树。out = 旗子/标注朝哪边（-1 左，1 右） */
  function object(g, B, A, tree, out, op){
    const hp = B[1] - A[1], gg = S(g, "g", { opacity: op });
    if (tree){
      const rx = clamp(0.17 * hp, 9, 30), ry = 0.3 * hp;
      seg(gg, B, [B[0], B[1] - 0.55 * hp], { width: clamp(0.035 * hp, 3, 7) });
      S(gg, "ellipse", { cx: A[0], cy: A[1] + ry, rx, ry, fill: "okS", stroke: "ok", "stroke-width": 2 });
      return rx;
    }
    seg(gg, B, A, { width: 3.4 });
    const fs = clamp(0.1 * hp, 9, 24);
    poly(gg, [A, [A[0] + out * fs * 1.3, A[1] + fs * 0.45], [A[0], A[1] + fs * 0.9]], { fill: "keyS", stroke: "key", width: 1.8 });
    return 3;
  }
  /* 地面上的尺寸线 */
  function dim(g, a, b, text, op){
    const y = GY + 36, gg = S(g, "g", { opacity: op });
    seg(gg, [a, y], [b, y], { color: "aux", width: 1.6 });
    seg(gg, [a, y - 6], [a, y + 6], { color: "aux", width: 1.6 }); seg(gg, [b, y - 6], [b, y + 6], { color: "aux", width: 1.6 });
    T(gg, (a + b) / 2, y + 23, text, { size: 17, anchor: "middle" });
  }
  /* 地面上的点名：太近就左右错开 */
  function groundNames(g, list, op){
    list.sort((p, q) => p[0][0] - q[0][0]);
    const off = list.map(() => 0);
    for (let i = 1; i < list.length; i++) if (list[i][0][0] - list[i - 1][0][0] < 28){ off[i - 1] -= 8; off[i] += 8; }
    list.forEach(([p, n], i) => T(g, p[0] + off[i], GY + 24, "`" + n + "`", { size: 19, anchor: "middle", opacity: op }));
  }
  /* 一行算式：parts 是字符串或 [分子, 分母]，在 cx 居中，y 是分数线的位置 */
  function eqn(g, cx, y, parts, o = {}){
    const size = o.size || 22, gg = S(g, "g", { opacity: o.opacity }), inner = S(gg, "g", {}); let x = 0;
    parts.forEach((p, i) => {
      if (i) x += 8;
      if (Array.isArray(p)){ const fg = S(inner, "g", {}); const w = fracT(fg, 0, y, p[0], p[1], { size, fill: o.fill, weight: o.weight, halo: false }); fg.setAttribute("transform", `translate(${(x + w / 2).toFixed(1)},0)`); x += w; }
      else { const t = T(inner, x, y + size * 0.35, p, { size, fill: o.fill, weight: o.weight, halo: false }); let w = size * 0.55 * p.length; try { w = t.getComputedTextLength(); } catch (e) {} x += w; }
    });
    inner.setAttribute("transform", `translate(${(cx - x / 2).toFixed(1)},0)`);
  }

  return {
    id: "math-sim-measure", subject: "数学", module: "相似", title: "相似的应用：测量高度",
    desc: "用影子法、标杆法或镜面反射法测量旗杆或树的高度：画出情景，抽象成两个相似的直角三角形，说明相似的理由，列比例式算出高度。相似测高的应用题用它。",
    kps: ["相似三角形的判定（两角分别相等）", "相似三角形的对应边成比例", "利用相似测量物高（影子法、标杆法、镜面反射法）", "平行光与影长"],
    params: [
      { key: "method", label: "测量方法", values: ["shadow", "pole", "mirror"], names: ["影子法", "标杆法", "镜面反射法"] },
      { key: "pole", label: "标杆高", min: 1.5, max: 3.5, step: 0.1, unit: "m", optional: true },
      { key: "eye", label: "人眼离地高", min: 1.2, max: 1.8, step: 0.1, unit: "m", optional: true },
      { key: "near", label: "near：杆影长/人到杆/人到镜", min: 1, max: 5, step: 0.1, unit: "m" },
      { key: "far", label: "far：物影长/杆到物/镜到物", min: 2, max: 25, step: 0.5, unit: "m" },
      { key: "obj", label: "被测物体", values: ["flag", "tree"], names: ["旗杆", "树"], optional: true } ],
    presets: [
      { name: "影子法测旗杆", p: { method: "shadow", pole: 1.5, near: 2, far: 12, obj: "flag" } },
      { name: "标杆法测树高", p: { method: "pole", pole: 2.5, eye: 1.6, near: 2, far: 15, obj: "tree" } },
      { name: "镜面反射法测树高", p: { method: "mirror", eye: 1.5, near: 2.5, far: 18, obj: "tree" } },
      { name: "影子法·太阳较低", p: { method: "shadow", pole: 1.6, near: 2.4, far: 12, obj: "tree" } },
      { name: "标杆法测旗杆", p: { method: "pole", pole: 3, eye: 1.5, near: 3, far: 9, obj: "flag" } },
      { name: "填错的例子（标杆比人眼还低）", p: { method: "pole", pole: 1.5, eye: 1.6, near: 2, far: 10 }, bad: true } ],
    validate,
    stepNames: ["情景", "抽象成三角形", "相似的理由", "列比例式", "算出高度"],
    caption(P, s){
      const d = model(P), o = d.obj, i = x => `<i>${x}</i>`, F = JY.fracH;
      if (d.m === "shadow") switch (s){
        case 0: return `同一时刻，${fm(d.pole)} m 高的标杆 ${i("DE")} 影长 ${fm(d.near)} m，${o} ${i("AB")} 的影长 ${fm(d.far)} m。${o}有多高？`;
        case 1: return `把实物抽象成图形：${o}、标杆和各自的影子组成两个直角三角形 △${i("ABC")} 和 △${i("DEF")}。`;
        case 2: return `太阳光是平行光，${i("AC")} ∥ ${i("DF")}，所以 ∠${i("ACB")} = ∠${i("DFE")}；又 ∠${i("B")} = ∠${i("E")} = 90°，所以 <b>△${i("ABC")} ∽ △${i("DEF")}</b>。`;
        case 3: return `相似三角形的对应边成比例：${F(i("AB"), i("DE"))} = ${F(i("BC"), i("EF"))}。`;
        default: return `代入数据：${F(i("AB"), fm(d.pole))} = ${F(fm(d.far), fm(d.near))}，解得 ${i("AB")} ${eqs(d.H)} <b>${fm(d.H)} m</b>，${o}高${eqs(d.H) === "=" ? " " : "约 "}${fm(d.H)} m。`;
      }
      if (d.m === "mirror") switch (s){
        case 0: return `镜子放在 ${i("C")} 处，人退到 ${i("E")} 处恰好在镜中看到${o}顶 ${i("A")}。人眼高 ${fm(d.eye)} m，${i("EC")} = ${fm(d.near)} m，${i("CB")} = ${fm(d.far)} m。`;
        case 1: return `${o}、人和地面组成两个直角三角形 △${i("ABC")} 和 △${i("DEC")}。`;
        case 2: return `入射角等于反射角，它们的余角也相等：∠${i("ACB")} = ∠${i("DCE")}；又 ∠${i("B")} = ∠${i("E")} = 90°，所以 <b>△${i("ABC")} ∽ △${i("DEC")}</b>。`;
        case 3: return `相似三角形的对应边成比例：${F(i("AB"), i("DE"))} = ${F(i("BC"), i("EC"))}。`;
        default: return `代入数据：${F(i("AB"), fm(d.eye))} = ${F(fm(d.far), fm(d.near))}，解得 ${i("AB")} ${eqs(d.H)} <b>${fm(d.H)} m</b>，${o}高${eqs(d.H) === "=" ? " " : "约 "}${fm(d.H)} m。`;
      }
      switch (s){
        case 0: return `人眼 ${i("E")} 离地 ${fm(d.eye)} m，标杆 ${i("CD")} 高 ${fm(d.pole)} m，人看到杆顶 ${i("C")} 与${o}顶 ${i("A")} 在一条直线上，${i("FD")} = ${fm(d.near)} m，${i("DB")} = ${fm(d.far)} m。`;
        case 1: return `过 ${i("E")} 作 ${i("EH")} ⊥ ${i("AB")} 于 ${i("H")}，交 ${i("CD")} 于 ${i("G")}，得到两个直角三角形 △${i("ECG")} 和 △${i("EAH")}。`;
        case 2: return `∠${i("E")} 是公共角，∠${i("EGC")} = ∠${i("EHA")} = 90°，所以 <b>△${i("ECG")} ∽ △${i("EAH")}</b>。`;
        case 3: return `对应边成比例：${F(i("CG"), i("AH"))} = ${F(i("EG"), i("EH"))}。其中 ${i("CG")} = ${fm(d.pole)} − ${fm(d.eye)} = ${fm(d.pole - d.eye)} m，${i("EH")} = ${i("FB")} = ${fm(d.near + d.far)} m。`;
        default: return `解得 ${i("AH")} ${eqs(d.AH)} ${fm(d.AH)} m，所以 ${i("AB")} = ${i("AH")} + ${i("HB")} ${eqs(d.H)} ${fm(d.AH)} + ${fm(d.eye)} ${eqs(d.H)} <b>${fm(d.H)} m</b>。`;
      }
    },
    draw(g, P, s, k){
      const L = layout(P), d = L.d, p = L.p, u = L.u, m = d.m, out = m === "pole" ? 1 : -1;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, `测量${d.obj}的高度：${METHOD[m]}`, { size: 27, fill: "main", weight: 600, halo: false });

      // 地面
      const xs = Object.values(p).map(q => q[0]);
      seg(g, [Math.min(...xs) - 60, GY], [Math.max(...xs) + 60, GY], { progress: ease(sub(a0, 0, 0.3)) });
      // 情景里的光线 / 视线
      const lineOp = sub(a0, 0.35, 0.8);
      if (m === "shadow" && lineOp > 0){
        const dir = geo.unit(geo.sub(p.A, p.C));
        const reach = Q => Math.max(0, Math.min(130, (Q[1] - 104) / -dir[1], (Q[0] - 56) / -dir[0]));
        const lA = reach(p.A), S1 = geo.add(p.A, geo.mul(dir, lA)), S2 = geo.add(p.D, geo.mul(dir, Math.min(lA + 20, reach(p.D))));
        seg(g, S1, p.C, { color: "key", width: 2, progress: ease(lineOp) });
        seg(g, S2, p.F, { color: "key", width: 2, progress: ease(lineOp) });
        if (lA > 44){ const sg = S(g, "g", { opacity: lineOp });
          for (let i = 0; i < 8; i++){ const an = i * Math.PI / 4, c = Math.cos(an), q = Math.sin(an); seg(sg, [S1[0] + c * 17, S1[1] + q * 17], [S1[0] + c * 24, S1[1] + q * 24], { color: "key", width: 2 }); }
          S(sg, "circle", { cx: S1[0], cy: S1[1], r: 12, fill: "keyS", stroke: "key", "stroke-width": 2 }); }
      }
      if (m === "mirror" && lineOp > 0){
        seg(g, p.A, p.C, { color: "key", width: 2, progress: ease(sub(lineOp, 0, 0.5)) });
        seg(g, p.C, p.D, { color: "key", width: 2, progress: ease(sub(lineOp, 0.5, 1)) });
        [[p.A, p.C], [p.C, p.D]].forEach(([a, b], i) => { if (lineOp > 0.5 * i + 0.4){ const mm = geo.lerp(a, b, 0.5), dd = geo.unit(geo.sub(b, a)); arrow(g, mm[0] - dd[0] * 5, mm[1] - dd[1] * 5, mm[0] + dd[0] * 5, mm[1] + dd[1] * 5, "key", 2, { head: 11 }); } });
      }
      if (m === "pole" && lineOp > 0) seg(g, p.E, p.A, { color: "key", width: 2, progress: ease(lineOp) });

      // 第 2 步：场景里的三角形
      const tp = panel(d), src = m === "shadow" ? [["A", "B", "C"], ["D", "E", "F"]] : m === "mirror" ? [["A", "B", "C"], ["D", "E", "C"]] : [["A", "H", "E"], ["C", "G", "E"]];
      if (a1 > 0){
        if (m === "pole"){
          seg(g, p.E, p.H, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a1, 0, 0.35)) });
        }
        const fo = sub(a1, 0.1, 0.45);
        poly(g, src[0].map(n => p[n]), { fill: "mainS", stroke: "main", width: 2.4, opacity: fo });
        poly(g, src[1].map(n => p[n]), { fill: "okS", stroke: "ok", width: 2.4, opacity: fo });
      }
      // 物体、标杆、人、镜子
      const ow = object(g, p.B, p.A, d.tree, out, sub(a0, 0.15, 0.5));
      let pw = 0;
      if (m === "shadow"){ seg(g, p.E, p.D, { width: 3.4, opacity: sub(a0, 0.15, 0.5) }); }
      else pw = person(g, (m === "pole" ? p.F : p.E)[0], (m === "pole" ? p.E : p.D)[1], u, sub(a0, 0.15, 0.5));
      if (m === "pole") seg(g, p.D, p.C, { width: 3.4, opacity: sub(a0, 0.15, 0.5) });
      if (m === "mirror") seg(g, [p.C[0] - 11, GY - 2], [p.C[0] + 11, GY - 2], { color: "alt", width: 5, opacity: sub(a0, 0.15, 0.5) });

      // 第 3 步：场景里的相等关系
      if (a2 > 0){
        if (m === "shadow"){ parMark(g, geo.lerp(p.A, p.C, 0.35), geo.lerp(p.A, p.C, 0.65), 1, { color: "key", opacity: a2 }); parMark(g, p.D, p.F, 1, { color: "key", opacity: a2 }); }
        if (m === "mirror"){ seg(g, p.C, [p.C[0], p.C[1] - Math.min(70, (GY - p.D[1]) * 1.2 + 20)], { color: "aux", width: 2, dash: "6 5", progress: ease(a2) }); }
      }

      // 点名与长度
      const op = sub(a0, 0.5, 0.9), nm = n => "`" + n + "`", hl = hp => Math.min(GY - hp / 2 + 6, GY - 12);
      const named = m === "shadow" ? [[p.B, "B"], [p.C, "C"], [p.E, "E"], [p.F, "F"]] : m === "mirror" ? [[p.B, "B"], [p.C, "C"], [p.E, "E"]] : [[p.F, "F"], [p.D, "D"], [p.B, "B"]];
      groundNames(g, named, op);
      if (m === "pole"){
        const dd = geo.unit(geo.sub(p.A, p.E));
        labelPt(g, p.C, nm("C"), { dir: [dd[1] - 0.3, -dd[0]], dist: 18, opacity: op, size: 19 });
        labelPt(g, p.A, nm("A"), { dir: [0.6, -1], dist: 18, opacity: op, size: 19 });
        labelPt(g, p.E, nm("E"), { dir: [-0.4, -1], dist: pw + 13, opacity: op, size: 19 });
      } else {
        labelPt(g, p.A, nm("A"), { dir: [0.75, -0.7], dist: 18, opacity: op, size: 19 });
        labelPt(g, p.D, nm("D"), { dir: m === "mirror" ? [-0.5, -1] : [0.75, -0.7], dist: m === "mirror" ? pw + 12 : 18, opacity: op, size: 19 });
      }
      if (m === "shadow"){ dim(g, p.B[0], p.C[0], fm(d.far) + " m", op); dim(g, p.E[0], p.F[0], fm(d.near) + " m", op);
        T(g, p.D[0] - 10, hl(GY - p.D[1]), fm(d.pole) + " m", { size: 18, anchor: "end", opacity: op }); }
      if (m === "mirror"){ dim(g, p.B[0], p.C[0], fm(d.far) + " m", op); dim(g, p.C[0], p.E[0], fm(d.near) + " m", op);
        T(g, p.E[0] + pw + 10, hl(GY - p.D[1]), fm(d.eye) + " m", { size: 18, opacity: op }); }
      if (m === "pole"){ dim(g, p.F[0], p.D[0], fm(d.near) + " m", op); dim(g, p.D[0], p.B[0], fm(d.far) + " m", op);
        T(g, p.F[0] - pw - 10, hl(GY - p.E[1]), fm(d.eye) + " m", { size: 18, anchor: "end", opacity: op });
        const right = L.farPx >= 80, roomy = GY - p.E[1] >= 72;
        T(g, p.D[0] + (right ? 10 : -10), hl(GY - p.E[1]), fm(d.pole) + " m", { size: 18, anchor: right ? "start" : "end", opacity: op * (roomy ? 1 : 1 - sub(a1, 0, 0.25)) });
        if (a1 > 0){ const o1 = sub(a1, 0.25, 0.45);
          labelPt(g, p.G, nm("G"), { dir: right ? [-1, 1] : [1, 1], dist: 16, opacity: o1, size: 19 });
          labelPt(g, p.H, nm("H"), { dir: [1, 0.7], dist: (d.tree ? 6 : 4) + 13, opacity: o1, size: 19 }); }
      }
      // 物体高度：先是“？”，最后一步换成算出的数
      const hp = GY - p.A[1], lhY = m !== "pole" ? (d.tree ? 0.22 * hp : 0.45 * hp) : ((d.H - d.eye) * u >= 60 ? (GY - p.H[1] + hp) / 2 : (GY - p.H[1]) / 2);
      const hx = p.B[0] + out * ((d.tree && (m === "pole" && lhY > 0.4 * hp) ? ow : 4) + 10), hy = Math.min(GY - lhY + 6, GY - 12), an = out < 0 ? "end" : "start";
      T(g, hx, hy, "?", { size: 22, fill: "key", weight: 600, anchor: an, opacity: op * (1 - a4) });
      if (a4 > 0) T(g, hx, hy, fm(d.H) + " m", { size: 20, fill: "key", weight: 600, anchor: an, opacity: sub(a4, 0.5, 1) });

      // 已知数据卡片（第 1 步），第 2 步淡出
      const cardOp = a0 * (1 - sub(a1, 0, 0.3));
      if (cardOp > 0){
        const rows = m === "shadow" ? [`标杆高 \`DE\` = ${fm(d.pole)} m`, `标杆影长 \`EF\` = ${fm(d.near)} m`, `${d.obj}影长 \`BC\` = ${fm(d.far)} m`]
          : m === "mirror" ? [`人眼高 \`DE\` = ${fm(d.eye)} m`, `人到镜子 \`EC\` = ${fm(d.near)} m`, `镜子到${d.obj} \`CB\` = ${fm(d.far)} m`]
          : [`人眼高 \`EF\` = ${fm(d.eye)} m`, `标杆高 \`CD\` = ${fm(d.pole)} m`, `人到标杆 \`FD\` = ${fm(d.near)} m`, `标杆到${d.obj} \`DB\` = ${fm(d.far)} m`];
        const cg = card(g, 600, 84, 320, rows.length * 36 + 66, { opacity: cardOp * sub(a0, 0.5, 1) });
        T(cg, 620, 118, "已知", { size: 20, fill: "main", weight: 600, halo: false });
        rows.forEach((r, i) => T(cg, 620, 154 + i * 36, r, { size: 20, halo: false }));
      }
      if (a1 > 0){
        const known = m === "shadow" ? `\`DE\` = ${fm(d.pole)} m，\`EF\` = ${fm(d.near)} m，\`BC\` = ${fm(d.far)} m`
          : m === "mirror" ? `\`DE\` = ${fm(d.eye)} m，\`EC\` = ${fm(d.near)} m，\`CB\` = ${fm(d.far)} m`
          : `\`EF\` = ${fm(d.eye)} m，\`CD\` = ${fm(d.pole)} m，\`FD\` = ${fm(d.near)} m，\`DB\` = ${fm(d.far)} m`;
        T(g, 24, 74, "已知：" + known, { size: 18, fill: "aux", halo: false, opacity: sub(a1, 0.1, 0.4) });
      }

      // 抽出来的两个三角形
      if (a1 > 0){
        const t = ease(sub(a1, 0.35, 0.9)), lo = sub(a1, 0.85, 1);
        [["big", "main", "mainS", 0], ["small", "ok", "okS", 1]].forEach(([key, c, cf, j]) => {
          const q = tp[key], from = src[j].map(n => p[n]), to = [q.top, q.ra, q.ac], cur = from.map((f, i) => geo.lerp(f, to[i], t));
          poly(g, cur, { fill: cf, stroke: c, width: 2.6, opacity: t > 0 ? 1 : 0 });
          if (lo > 0){
            const sideX = tp.raLeft ? -1 : 1, cen = geo.centroid(to);
            labelPt(g, q.top, nm(q.n[0]), { dir: [0, -1], dist: 16, opacity: lo, size: 19 });
            labelPt(g, q.ra, nm(q.n[1]), { dir: [sideX * 0.55, 1], dist: 20, opacity: lo, size: 19 });
            labelPt(g, q.ac, nm(q.n[2]), { dir: [-sideX * 0.55, 1], dist: 20, opacity: lo, size: 19 });
            T(g, (q.ra[0] + q.ac[0]) / 2, q.ra[1] + 46, q.wl, { size: 17, anchor: "middle", fill: c, opacity: lo });
            const vx = q.ra[0] + sideX * 10, vy = q.ra[1] - q.V / 2 + 6, anc = sideX < 0 ? "end" : "start";
            if (q.vl) T(g, vx, vy, q.vl, { size: 17, anchor: anc, fill: c, opacity: lo });
            else { T(g, vx, vy, "?", { size: 20, anchor: anc, fill: "key", weight: 600, opacity: lo * (1 - a4) });
              if (a4 > 0) T(g, vx, vy, fm(m === "pole" ? d.AH : d.H) + " m", { size: 17, anchor: anc, fill: "key", weight: 600, opacity: sub(a4, 0.5, 1) }); }
            void cen;
          }
        });
      }
      // 第 3 步：直角和相等的角
      if (a2 > 0){
        ["big", "small"].forEach((key, j) => { const q = tp[key];
          rightAngle(g, q.top, q.ra, q.ac, { size: Math.min(11, q.V * 0.4, q.W * 0.4), opacity: sub(a2, 0, 0.3) });
          const r = clamp(Math.min(q.W, q.V * 3) * 0.32, 12, 26);
          angleMark(g, q.ra, q.ac, q.top, { r, color: "key", fill: "keyS", progress: sub(a2, 0.15 + 0.15 * j, 0.5 + 0.15 * j) }); });
        const r1 = m === "shadow" ? "∠`B` = ∠`E` = 90°，∠`ACB` = ∠`DFE`" : m === "mirror" ? "∠`B` = ∠`E` = 90°，∠`ACB` = ∠`DCE`" : "∠`EGC` = ∠`EHA` = 90°，∠`E` = ∠`E`";
        const r2 = m === "shadow" ? "∴ △`ABC` ∽ △`DEF`" : m === "mirror" ? "∴ △`ABC` ∽ △`DEC`" : "∴ △`ECG` ∽ △`EAH`";
        T(g, 756, 314, r1, { size: 19, anchor: "middle", opacity: sub(a2, 0.5, 0.8) });
        T(g, 756, 348, r2, { size: 22, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a2, 0.7, 1) });
      }
      // 第 4 步：比例式
      if (a3 > 0){
        const parts = m === "shadow" ? [["`AB`", "`DE`"], "=", ["`BC`", "`EF`"]] : m === "mirror" ? [["`AB`", "`DE`"], "=", ["`BC`", "`EC`"]] : [["`CG`", "`AH`"], "=", ["`EG`", "`EH`"]];
        eqn(g, 756, 408, parts, { size: 23, fill: "main", opacity: sub(a3, 0, 0.6) });
      }
      // 第 5 步：代入、算出
      if (a4 > 0){
        if (m === "pole"){
          eqn(g, 756, 474, [[fm(d.pole - d.eye), "`AH`"], "=", [fm(d.near), fm(d.near + d.far)], "，`AH` " + eqs(d.AH) + " " + fm(d.AH) + " m"], { size: 21, opacity: sub(a4, 0, 0.4) });
          T(g, 756, 546, `\`AB\` = \`AH\` + \`HB\` ${eqs(d.H)} ${fm(d.H)} m`, { size: 25, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.4, 0.8) });
        } else {
          eqn(g, 756, 474, [["`AB`", fm(m === "shadow" ? d.pole : d.eye)], "=", [fm(d.far), fm(d.near)]], { size: 21, opacity: sub(a4, 0, 0.4) });
          T(g, 756, 546, `\`AB\` ${eqs(d.H)} ${fm(d.H)} m`, { size: 26, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.4, 0.8) });
        }
        if (s === 4) pulse(g, p.A, sub(a4, 0.4, 1), "key", 8);
      }
      // 顶点
      const pts = m === "shadow" ? ["A", "B", "C", "D", "E", "F"] : m === "mirror" ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D", "E", "F"];
      pts.forEach(n => dot(g, p[n], { r: 3.5, opacity: op }));
      if (m === "pole" && a1 > 0) ["G", "H"].forEach(n => dot(g, p[n], { r: 3.5, opacity: sub(a1, 0.25, 0.45) }));
    }
  };
})());
