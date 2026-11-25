/* 通用光路图 —— 给光学作图题配图：平面镜（反射定律 / 成像）、光的折射、凸透镜、凹透镜 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, geo, seg, dot, poly, angleMark, rightAngle, tick, labelSeg, pulse, freeDir, fitPoints, extend } = JY;
  const MED = { air: { n: 1, name: "空气", fill: null }, water: { n: 1.33, name: "水", fill: "liquid" }, glass: { n: 1.5, name: "玻璃", fill: "mainS" } };
  const RAYC = ["main", "ok", "alt"];
  const LCOL = { parallel: "main", center: "ok", focus: "alt", beam: "main" };
  const LNAME = { parallel: "平行于主光轴的光线", center: "过光心的光线", focus: "过焦点的光线", beam: "一束平行于主光轴的光" };
  const RTYPES = ["parallel", "center", "focus", "beam"];
  const isNum = v => typeof v === "number" && isFinite(v);
  const isObj = v => v != null && typeof v === "object" && !Array.isArray(v);
  const D = Math.PI / 180;
  const BOXR = [40, 64, 920, 534];                    // 光线画到这个框的边上为止
  const exitPt = (p, d) => { const e = extend(p, [p[0] + d[0], p[1] + d[1]], BOXR); return e ? e[1] : p; };
  const rankOf = list => { const r = []; list.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).forEach(([, i], j) => { r[i] = j; }); return r; };
  const dg = v => num(v, 1) + "°";
  const dgH = list => list.map(dg).join("、");

  /* 带箭头的光线 a→b：progress 画出的比例，箭头在中间 */
  function ray(g, a, b, col, t, o = {}){
    t = clamp(t, 0, 1); if (t <= 0) return;
    const e = geo.lerp(a, b, t);
    S(g, "line", { x1: a[0], y1: a[1], x2: e[0], y2: e[1], stroke: col, "stroke-width": o.width || 3, "stroke-linecap": "round", opacity: o.opacity });
    const L = geo.dist(a, b), at = o.at || 0.55; if (L < 36 || t < at) return;
    const m = geo.lerp(a, b, at), u = geo.unit(geo.sub(b, a)), n = [-u[1], u[0]], s = 12;
    const tip = geo.add(m, geo.mul(u, s * 0.55)), bk = geo.sub(m, geo.mul(u, s * 0.55));
    poly(g, [tip, geo.add(bk, geo.mul(n, s * 0.48)), geo.sub(bk, geo.mul(n, s * 0.48))], { fill: col, stroke: col, width: 1.2, opacity: o.opacity });
  }
  /* 线段 ab 落在矩形 r=[x0,y0,x1,y1] 里的长度 */
  function clipLen(a, b, r){
    let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
    const cl = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const t = q / p; if (p < 0){ if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } return true; };
    return cl(-dx, a[0] - r[0]) && cl(dx, r[2] - a[0]) && cl(-dy, a[1] - r[1]) && cl(dy, r[3] - a[1]) ? Math.max(0, t1 - t0) * Math.hypot(dx, dy) : 0;
  }
  /* 文字摆放：在候选位置（按偏好排序）里挑一个不压线、不压别的字的。segs 是要避开的线段 */
  function placer(segs){
    const boxes = [];
    const pl = (cands, txt, size = 20) => {
      const w = String(txt).replace(/[`{}_^]/g, "").length * size * 0.56 + 6, h = size * 0.9;
      let best = null, bs = Infinity;
      cands.forEach((c, i) => { const r = [c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2]; let sc = i * 4;
        if (r[0] < 6 || r[2] > 954 || r[1] < 52 || r[3] > 592) sc += 5000;
        segs.forEach(q => { sc += 14 * clipLen(q[0], q[1], [r[0] - 3, r[1] - 3, r[2] + 3, r[3] + 3]); });
        boxes.forEach(q => { const ow = Math.min(r[2], q[2]) - Math.max(r[0], q[0]), oh = Math.min(r[3], q[3]) - Math.max(r[1], q[1]); if (ow > -2 && oh > -2) sc += 3000; });
        if (sc < bs){ bs = sc; best = { c, r }; } });
      boxes.push(best.r); return [best.c[0], best.c[1] + size * 0.35];
    };
    pl.block = r => boxes.push(r);
    return pl;
  }
  /* 角 ∠P1-O-P2 的弧：返回弧上的折线段（给 placer 避让）和标注候选位置 */
  function arcGeo(O, P1, P2, r, rayAt, w = 34){
    const a0 = Math.atan2(P1[1] - O[1], P1[0] - O[0]), a1 = Math.atan2(P2[1] - O[1], P2[0] - O[0]); let d = a1 - a0;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const at = (f, R) => [O[0] + R * Math.cos(a0 + d * f), O[1] + R * Math.sin(a0 + d * f)], segs = [];
    for (let i = 0; i < 8; i++) segs.push([at(i / 8, r), at((i + 1) / 8, r)]);
    const cands = []; [r + 15, r + 26].forEach(R => [0.5, 0.35, 0.65, 0.2, 0.8].forEach(f => cands.push(at(f, R)))); [r + 40, r + 56].forEach(R => [0.5, 0.25, 0.75].forEach(f => cands.push(at(f, R))));
    // 角太小、夹角里放不下时：写在光线外侧、紧挨弧的末端
    if (rayAt != null && Math.abs(d) > 1e-6) [r + 2, r + 14].forEach(R => { const phi = (w / 2 + 9) / R / Math.abs(d); cands.push(at(rayAt ? 1 + phi : -phi, R)); });
    return { segs, cands };
  }
  const around = (p, d, first) => { const ds = [[0, -1], [-0.8, -0.6], [0.8, -0.6], [-1, 0], [1, 0], [-0.8, 0.6], [0.8, 0.6], [0, 1]];
    if (first) ds.sort((a, b) => geo.dot(b, first) - geo.dot(a, first)); return ds.map(v => [p[0] + v[0] * d, p[1] + v[1] * d]); };
  const auxLine = (g, a, b, t, o = {}) => seg(g, a, b, { color: o.color || "aux", width: o.width || 2.2, dash: o.dash || "8 6", progress: t, opacity: o.opacity });

  /* ---------- 入射角列表 ---------- */
  function angList(P){
    const v = P.incidentAngles == null ? [40] : P.incidentAngles;
    if (!Array.isArray(v) || !v.length || v.length > 3 || v.some(a => !isNum(a))) return { error: "incidentAngles 必须是 1~3 个数组成的数组（单位：度），如 [30, 50]。" };
    if (v.some(a => a < 0 || a > 80)) return { error: `入射角要在 0°~80° 之间（现在是 ${v.map(a => num(a)).join("、")}）。注意入射角是光线与法线的夹角，不是与镜面或界面的夹角。` };
    const s = [...v].sort((a, b) => a - b);
    for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] < 10) return { error: `几个入射角至少要相差 10°，否则光线挤在一起（现在有 ${num(s[i - 1])}° 和 ${num(s[i])}°）。` };
    return { list: v.slice() };
  }

  /* ---------- 平面镜：反射定律 ---------- */
  function buildMirrorA(P){
    const r = angList(P); if (r.error) return r;
    const O = [330, 430], L = 270, rk = rankOf(r.list);
    const rays = r.list.map((i, j) => { const s = Math.sin(i * D), c = Math.cos(i * D), off = i === 0 ? 5 : 0;
      return { i, col: RAYC[j], rad: 48 + 38 * rk[j], E: [O[0] - L * s - off, O[1] - L * c], Oi: [O[0] - off, O[1]], Oo: [O[0] + off, O[1]], R: [O[0] + L * s + off, O[1] - L * c] }; });
    return { kind: "mirrorA", O, rays, list: r.list, title: "光的反射" };
  }

  /* ---------- 平面镜：成像 ---------- */
  function buildMirrorI(P){
    const ob = P.object;
    if (!isObj(ob) || !isNum(ob.x)) return { error: "平面镜成像的 object 要写成 { \"x\": 物体到镜面的距离（cm）, \"h\": 物高（cm，不写或 0 表示点光源 S） }，如 { \"x\": 4, \"h\": 3 }。" };
    const h = ob.h == null ? 0 : ob.h, y = ob.y == null ? 0 : ob.y, tilt = ob.tilt == null ? 0 : ob.tilt;
    if (!isNum(h) || !isNum(y) || !isNum(tilt)) return { error: "object 里的 h、y、tilt 必须是数。" };
    if (ob.x <= 0 || ob.x > 100) return { error: `物体到镜面的距离 x = ${num(ob.x)} cm，要在 0 ~ 100 cm 之间（大于 0）。` };
    if (h < 0) return { error: "物高 h 不能是负数（点光源写 0 或不写）。" };
    if (h > 0 && (h < 0.15 * ob.x || h > 4 * ob.x)) return { error: `物高 h = ${num(h)} cm 与距离 x = ${num(ob.x)} cm 相差太悬殊，画出来看不清。请让 h 在 ${num(0.15 * ob.x)} ~ ${num(4 * ob.x)} cm 之间。` };
    if (Math.abs(y) > 4 * ob.x + 4 * h) return { error: `y = ${num(y)} 太大了。y 是物体下端相对镜子下端的高度，一般写 0 或不写。` };
    if (tilt < -60 || tilt > 60) return { error: "物体倾斜角 tilt 要在 −60° ~ 60° 之间（0 表示竖直，正数表示上端向镜面倾斜）。" };
    const B = [-ob.x, y], A = h > 0 ? [-ob.x + h * Math.sin(tilt * D), y + h * Math.cos(tilt * D)] : null;
    if (A && A[0] > -0.15 * ob.x) return { error: `物体倾斜得太厉害，上端碰到或穿过了镜面。请减小 tilt（现在 ${num(tilt)}°）。` };
    const src = A || B, d = 0.55 * -src[0], M1 = [0, src[1] + d], M2 = [0, src[1] - d];
    const im = p => [-p[0], p[1]], A2 = A && im(A), B2 = im(B);
    const ys = [B[1], M1[1], M2[1], ...(A ? [A[1]] : [])], lo0 = Math.min(...ys), hi0 = Math.max(...ys), span = hi0 - lo0;
    const lo = lo0 - 0.14 * span, hi = hi0 + 0.14 * span;
    const f = fitPoints([B, B2, M1, M2, [0, lo], [0, hi], ...(A ? [A, A2] : [])], [150, 96, 810, 470]);
    const s = { B: f.P(B), B2: f.P(B2), M1: f.P(M1), M2: f.P(M2), top: f.P([0, hi]), bot: f.P([0, lo]) };
    if (A){ s.A = f.P(A); s.A2 = f.P(A2); }
    s.src = s.A || s.B; s.img = s.A2 || s.B2;
    s.R1 = exitPt(s.M1, [-(s.M1[0] - s.src[0]), s.M1[1] - s.src[1]]);
    s.R2 = exitPt(s.M2, [-(s.M2[0] - s.src[0]), s.M2[1] - s.src[1]]);
    return { kind: "mirrorI", point: !A, x: ob.x, h, s, title: "平面镜成像" };
  }

  /* ---------- 折射 ---------- */
  function buildRefr(P){
    const from = P.from || "air", to = P.to || (from === "air" ? "water" : "air");
    if (from === to) return { error: `光从${MED[from].name}射入${MED[to].name}？两种介质必须不同，请修改 from 或 to。` };
    const r = angList(P); if (r.error) return r;
    const n1 = MED[from].n, n2 = MED[to].n;
    for (const i of r.list){ if (n1 * Math.sin(i * D) / n2 > 0.99){ const lim = Math.floor(Math.asin(0.99 * n2 / n1) / D);
      return { error: `光从${MED[from].name}射入${MED[to].name}、入射角 ${num(i)}° 时会发生全反射（没有折射光），画不出折射光线。请把入射角减小到 ${lim}° 以下。` }; } }
    const airIn = from === "air" || to === "air";
    const top = airIn ? "air" : "water", bot = airIn ? (from === "air" ? to : from) : "glass", fromTop = from === top, sg = fromTop ? 1 : -1;
    const O = [330, 290], L = 215, rk = rankOf(r.list);
    const rays = r.list.map((i, j) => { const rr = Math.asin(n1 * Math.sin(i * D) / n2) / D, si = Math.sin(i * D), ci = Math.cos(i * D), sr = Math.sin(rr * D), cr = Math.cos(rr * D), off = i === 0 ? 6 : 0;
      return { i, r: rr, col: RAYC[j], rad: 46 + 36 * rk[j], E: [O[0] - L * si, O[1] - sg * L * ci], Rf: [O[0] + L * sr, O[1] + sg * L * cr],
        Ro: [O[0] + off, O[1]], Rl: [O[0] + L * si + off, O[1] - sg * L * ci] }; });
    return { kind: "refr", from, to, top, bot, fromTop, sg, O, rays, list: r.list, n1, n2, refl: !!P.showReflection, title: "光的折射" };
  }

  /* ---------- 透镜 ---------- */
  function buildLens(P){
    const convex = P.scene === "convex", f = P.f == null ? 10 : P.f, name = convex ? "凸透镜" : "凹透镜";
    let rays = P.rays;
    if (rays != null && (!Array.isArray(rays) || !rays.length || rays.some(x => !RTYPES.includes(x))))
      return { error: "rays 必须是数组，元素只能是 \"parallel\"（平行于主光轴）、\"center\"（过光心）、\"focus\"（过焦点），没有物体时还可以用 \"beam\"（一束平行光），如 [\"parallel\", \"center\"]。" };
    if (rays) rays = RTYPES.filter(t => rays.includes(t));
    const ob = P.object, out = { kind: "lens", convex, f, name };
    if (ob != null){
      if (!isObj(ob) || !isNum(ob.u) || !isNum(ob.h)) return { error: "透镜场景的 object 要写成 { \"u\": 物距（cm）, \"h\": 物高（cm） }，如 { \"u\": 30, \"h\": 3 }。" };
      if (ob.h <= 0 || ob.h > 100) return { error: `物高 h = ${num(ob.h)} cm，要大于 0、不超过 100 cm。` };
      if (ob.u < 0.4 * f || ob.u > 8 * f) return { error: `物距 u = ${num(ob.u)} cm，要在 0.4f ~ 8f（${num(0.4 * f)} ~ ${num(8 * f)} cm）之间，否则画不下。` };
      if (rays && rays.includes("beam")) return { error: "\"beam\"（一束平行光）只在不放物体时使用。画成像请用 \"parallel\"、\"center\"、\"focus\" 中的两三条。" };
      rays = rays || ["parallel", "center"];
      if (rays.length < 2) return { error: "画成像至少要两条特殊光线（两条光线才能交出像点），如 [\"parallel\", \"center\"]。" };
      const u = ob.u, h = ob.h;
      let v = null, hp = null, noImage = false;
      if (convex){
        if (Math.abs(u - f) < 1e-9){ noImage = true; if (rays.includes("focus")) return { error: "u = f 时物体就在焦点上，“过焦点射向透镜的光线”沿着物体本身，画不出来。请把 \"focus\" 去掉。" }; }
        else if (Math.abs(u - f) < 0.25 * f) return { error: `物距 u = ${num(u)} cm 太接近焦距 f = ${num(f)} cm，像在很远处、非常大，画不下。请让 u ≤ ${num(0.75 * f)} cm 或 u ≥ ${num(1.25 * f)} cm（u = f 时不成像，也可以画）。` };
        else { v = u * f / (u - f); hp = -h * v / u; }
      } else { v = -u * f / (u + f); hp = -h * v / u; }
      Object.assign(out, { obj: true, u, h, v, hp, noImage, real: v != null && v > 0, rays });
      // 横向：物、像、2F 都要放得下；纵向：可以和横向不同比例（作图规则在横纵分别缩放下不变）
      const xs = [-u, -2 * f, 2 * f, ...(v != null ? [v] : [])];
      let x0 = Math.min(...xs), x1 = Math.max(...xs); const pad = 0.12 * (x1 - x0); x0 -= pad; x1 += pad;
      const sx = 860 / (x1 - x0), maxH = Math.max(h, hp != null ? Math.abs(hp) : 0);
      const sy = Math.min(200 / maxH, Math.max(sx, 110 / h, hp != null ? Math.min(34 / Math.abs(hp), 150 / h) : 0));
      Object.assign(out, { sx, sy, lx: 50 - x0 * sx });
    } else {
      rays = rays || ["parallel", "center", "focus"];
      if (rays.includes("beam")) rays = rays.filter(t => t !== "parallel");
      const sx = 160 / f; Object.assign(out, { obj: false, rays, sx, sy: sx, lx: 480 });
    }
    const { sx, sy, lx } = out, X = x => lx + x * sx, Y = y => 300 - y * sy, Pt = p => [X(p[0]), Y(p[1])];
    out.X = X; out.Y = Y; out.Pt = Pt;
    const Fl = [-f, 0], Fr = [f, 0], list = [];
    const add = (type, start, hit, dir, extra = {}) => {
      const s0 = Pt(start), h0 = Pt(hit), dS = [dir[0] * sx, -dir[1] * sy];
      list.push({ type, col: LCOL[type], s: s0, hit: h0, end: exitPt(h0, dS), ...extra });
    };
    if (out.obj){
      const { u, h, v, hp } = out, A = [-u, h], Ai = v != null ? [v, hp] : null, virt = v != null && v < 0;
      out.A = Pt(A); out.B = Pt([-u, 0]); if (Ai){ out.A2 = Pt(Ai); out.B2 = Pt([v, 0]); }
      for (const t of out.rays){
        if (t === "parallel") add(t, A, [0, h], convex ? [f, -h] : [f, h], { back: convex ? (virt ? Pt(Ai) : null) : Pt(Fl) });
        if (t === "center") add(t, A, [0, 0], [u, -h], { back: virt ? Pt(Ai) : null });
        if (t === "focus"){
          if (convex){ const yh = h * f / (f - u); add(t, A, [0, yh], [1, 0], { aim: u < f ? [Pt(Fl), Pt(A)] : null, back: virt ? Pt(Ai) : null }); }
          else { const yh = h * f / (u + f); add(t, A, [0, yh], [1, 0], { aim: [Pt([0, yh]), Pt(Fr)], back: Pt(Ai) }); }
        }
      }
      const hits = list.map(r => Math.abs(r.hit[1] - 300));
      out.H = clamp(Math.max(...hits) + 24, 110, 228);
    } else {
      const a = 0.5 * f, L = -2.75 * f;
      for (const t of out.rays){
        if (t === "parallel") add(t, [L, a], [0, a], convex ? [f, -a] : [f, a], { back: convex ? null : Pt(Fl) });
        if (t === "beam") [a, 0, -a].forEach(y0 => add(t, [L, y0], [0, y0], convex ? [f, -y0] : [f, y0], { back: convex || y0 === 0 ? null : Pt(Fl) }));
        if (t === "center") add(t, [L, -0.65 * f], [0, 0], [2.75, 0.65]);
        if (t === "focus"){
          if (convex) add(t, [L, -a * (L + f) / f], [0, -a], [1, 0]);
          else { const b = 0.3 * f; add(t, [L, -b * (1 - L / f)], [0, -b], [1, 0], { aim: [Pt([0, -b]), Pt(Fr)] }); }
        }
      }
      out.H = 150;
    }
    out.list = list;
    out.title = name + (out.obj ? "成像" : "对光的作用");
    return out;
  }

  function build(P){
    if (P.scene === "mirror"){
      if (P.object != null && P.incidentAngles != null) return { error: "平面镜场景里 incidentAngles（画反射定律）和 object（画成像）只能给一个。" };
      return P.object != null ? buildMirrorI(P) : buildMirrorA(P);
    }
    if (P.scene === "refraction") return buildRefr(P);
    return buildLens(P);
  }

  /* 角度标注的位置：在每个角的弧外找不压线、不压字的地方。arcs: [{P1, P2, r, txt}]，lines 是要避开的线 */
  function angleLayout(O, arcs, lines, blocks = []){
    const geos = arcs.map(a => arcGeo(O, a.P1, a.P2, a.r, a.rayAt)), pl = placer([...lines, ...geos.flatMap(q => q.segs)]);
    blocks.forEach(r => pl.block(r));
    const pos = []; arcs.map((a, i) => i).sort((i, j) => arcs[i].r - arcs[j].r).forEach(i => { pos[i] = pl(geos[i].cands, arcs[i].txt, 17); });
    return pos;
  }
  /* 右侧数据卡片：cols = 表头，rows = [[文字, 颜色]...] */
  function dataCard(g, cols, rows, op){
    const x0 = 676, y0 = 92, w = 260, cw = cols.length === 3 ? 84 : 118, h = 34 * (rows.length + 1) + 22, gg = S(g, "g", { opacity: op });
    S(gg, "rect", { x: x0, y: y0, width: w, height: h, rx: 10, fill: "soft" });
    cols.forEach((c, i) => T(gg, x0 + 18 + i * cw, y0 + 34, c, { size: 18, fill: "aux", halo: false }));
    rows.forEach((r, j) => r.forEach(([t, col], i) => T(gg, x0 + 18 + i * cw, y0 + 34 * (j + 2), t, { size: 21, fill: col, weight: 600, halo: false })));
  }
  const bottomText = (g, lines, col, op) => lines.forEach((l, i) => T(g, 480, (lines.length > 1 ? 552 : 560) + i * 31, l, { size: lines.length > 1 ? 21 : 23, anchor: "middle", fill: col, weight: 600, opacity: op }));

  /* ---------- 画：平面镜反射 ---------- */
  function drawMirrorA(g, b, s, k){
    const O = b.O, a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
    seg(g, [70, 430], [590, 430], { width: 3.4, progress: ease(sub(a0, 0, 0.45)) });
    const hg = S(g, "g", { opacity: sub(a0, 0.25, 0.55) });
    for (let x = 80; x <= 590; x += 16) S(hg, "line", { x1: x, y1: 432, x2: x - 10, y2: 446, stroke: "ink", "stroke-width": 1.6 });
    T(g, 590, 474, "平面镜", { size: 18, anchor: "end", opacity: sub(a0, 0.3, 0.6) });
    auxLine(g, O, [O[0], 152], ease(sub(a0, 0.5, 1)));
    T(g, O[0], 140, "法线", { size: 18, anchor: "middle", fill: "aux", opacity: sub(a0, 0.8, 1) });
    T(g, O[0], 472, "`O`", { size: 20, anchor: "middle", opacity: sub(a0, 0.5, 0.8) });
    const n = b.rays.length, single = n === 1, N = [O[0], O[1] - 100];
    if (a3 > 0){
      const arcs = [], lines = [[[70, 430], [590, 430]], [O, [O[0], 152]]];
      b.rays.forEach((r, j) => { lines.push([r.E, r.Oi], [r.Oo, r.R]); if (r.i > 0) arcs.push({ j, r: r.rad, P1: r.E, P2: N, txt: dg(r.i), rayAt: 0 }, { j, r: r.rad, P1: N, P2: r.R, txt: dg(r.i), second: true, rayAt: 1 }); });
      const pos = angleLayout(O, arcs, lines, [[676, 92, 936, 200]]);
      arcs.forEach((a, q) => { const r = b.rays[a.j], t = sub(a3, a.j / n * 0.6, a.j / n * 0.6 + 0.4), tt = a.second ? sub(t, 0.5, 1) : sub(t, 0, 0.5);
        angleMark(g, a.P1, O, a.P2, { r: a.r, color: r.col, fill: single ? r.col + "S" : null, progress: tt });
        T(g, pos[q][0], pos[q][1], a.txt, { size: 17, anchor: "middle", fill: r.col, weight: 600, opacity: sub(tt, 0.5, 1) }); });
    }
    b.rays.forEach((r, j) => {
      if (a1 > 0) ray(g, r.E, r.Oi, r.col, ease(sub(a1, j / n * 0.5, j / n * 0.5 + 0.5)));
      if (a2 > 0) ray(g, r.Oo, r.R, r.col, ease(sub(a2, j / n * 0.5, j / n * 0.5 + 0.5))); });
    dot(g, O, { r: 4.5, opacity: a0 });
    if (a3 > 0) dataCard(g, ["入射角", "反射角"], b.rays.map(r => [[dg(r.i), r.col], [dg(r.i), r.col]]), sub(a3, 0.3, 0.8));
    if (a4 > 0){ if (s === 4) pulse(g, O, a4, "key", 10);
      bottomText(g, ["反射角 = 入射角，反射光线与入射光线分居法线两侧"], "key", sub(a4, 0.2, 1)); }
  }

  /* ---------- 画：平面镜成像 ---------- */
  function drawMirrorI(g, b, s, k){
    const p = b.s, a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), mx = p.top[0];
    const src = p.src, img = p.img, pairs = b.point ? [[p.B, p.B2, 1]] : [[p.A, p.A2, 2], [p.B, p.B2, 1]];
    // 文字位置：避开所有的线
    const segs = [[p.bot, p.top], [[mx + 9, p.bot[1]], [mx + 9, p.top[1]]], [src, p.M1], [src, p.M2], [p.M1, p.R1], [p.M2, p.R2], [p.M1, img], [p.M2, img],
      [p.M1, [p.M1[0] - 58, p.M1[1]]], [p.M2, [p.M2[0] - 58, p.M2[1]]], ...pairs.map(q => [q[0], q[1]])];
    if (!b.point) segs.push([p.B, p.A], [p.B2, p.A2]);
    const pl = placer(segs), dir = (q, o) => geo.unit(geo.sub(q, o));
    const Ls = pl(around(src, 22, b.point ? [-1, -0.3] : dir(p.A, p.B)), "A"), Lb = b.point ? null : pl(around(p.B, 22, dir(p.B, p.A)), "B");
    const Li = pl(around(img, 22, b.point ? [1, -0.3] : dir(p.A2, p.B2)), "A′"), Lb2 = b.point ? null : pl(around(p.B2, 22, dir(p.B2, p.A2)), "B′");
    const yB = p.B[1], dc = (q1, q2) => { const out = []; [0.5, 0.3, 0.7].forEach(t => [1, -1].forEach(sd => { const m = geo.lerp(q1, q2, t); out.push([m[0], m[1] + sd * 17]); })); return out; };
    const xt = num(b.x) + " cm", Ld1 = pl(dc(p.B, [mx, yB]), xt, 17), Ld2 = pl(dc([mx, yB], p.B2), xt, 17);
    const Lm = pl([[mx, p.bot[1] + 22], [mx, p.top[1] - 16], [mx + 40, p.bot[1] + 22], [mx - 40, p.bot[1] + 22]], "平面镜", 18);
    // 镜子
    seg(g, p.bot, p.top, { width: 3.4, progress: ease(sub(a0, 0, 0.4)) });
    const hg = S(g, "g", { opacity: sub(a0, 0.2, 0.5) });
    for (let y = p.top[1] + 6; y <= p.bot[1]; y += 15) S(hg, "line", { x1: mx + 2, y1: y, x2: mx + 12, y2: y - 10, stroke: "ink", "stroke-width": 1.6 });
    T(g, Lm[0], Lm[1], "平面镜", { size: 18, anchor: "middle", opacity: sub(a0, 0.3, 0.6) });
    const ao = sub(a0, 0.5, 1);
    // 第 4 步：反向延长线、连线、像（画在光线下面）
    if (a3 > 0){
      auxLine(g, p.M1, img, ease(sub(a3, 0, 0.35))); auxLine(g, p.M2, img, ease(sub(a3, 0.05, 0.4)));
      const c = sub(a3, 0.35, 0.65);
      pairs.forEach(([q, q2, n]) => { const foot = [mx, q[1]];
        seg(g, q, q2, { color: "aux", width: 1.8, dash: "4 5", progress: ease(c) });
        if (c >= 1){ rightAngle(g, q, foot, p.top[1] < q[1] - 20 ? p.top : p.bot, { color: "aux", size: 11 });
          tick(g, q, foot, n, { color: "aux" }); tick(g, foot, q2, n, { color: "aux" }); } });
      const dl = sub(a3, 0.6, 0.9);
      T(g, Ld1[0], Ld1[1], xt, { size: 17, anchor: "middle", fill: "aux", opacity: dl });
      T(g, Ld2[0], Ld2[1], xt, { size: 17, anchor: "middle", fill: "aux", opacity: dl });
      const ai = sub(a3, 0.65, 1);
      if (b.point) dot(g, img, { r: 6, hollow: true, color: "key", opacity: ai });
      else if (ai > 0) arrow(g, p.B2[0], p.B2[1], p.A2[0], p.A2[1], "key", 3, { dash: "8 6", opacity: ai });
      T(g, Li[0], Li[1], b.point ? "`S`′" : "`A`′", { size: 20, anchor: "middle", fill: "key", opacity: sub(a3, 0.2, 0.4) });
      if (!b.point) T(g, Lb2[0], Lb2[1], "`B`′", { size: 20, anchor: "middle", fill: "key", opacity: ai });
      if (s === 3) pulse(g, img, sub(a3, 0.2, 0.6), "key", 8);
    }
    // 物体
    if (b.point) dot(g, src, { r: 6, opacity: ao });
    else if (ao > 0) arrow(g, p.B[0], p.B[1], p.A[0], p.A[1], "ink", 3.2, { opacity: ao });
    T(g, Ls[0], Ls[1], b.point ? "`S`" : "`A`", { size: 20, anchor: "middle", opacity: ao });
    if (!b.point) T(g, Lb[0], Lb[1], "`B`", { size: 20, anchor: "middle", opacity: ao });
    // 入射、反射
    if (a2 > 0){ [p.M1, p.M2].forEach(M => auxLine(g, M, [M[0] - 58, M[1]], sub(a2, 0, 0.3), { width: 1.8, dash: "5 5" })); }
    if (a1 > 0){ ray(g, src, p.M1, "main", ease(sub(a1, 0, 0.6))); ray(g, src, p.M2, "ok", ease(sub(a1, 0.3, 1))); }
    if (a2 > 0){ ray(g, p.M1, p.R1, "main", ease(sub(a2, 0.2, 0.7))); ray(g, p.M2, p.R2, "ok", ease(sub(a2, 0.4, 1))); }
    if (a4 > 0) bottomText(g, [b.point ? "像与物关于镜面对称：到镜面的距离相等，是虚像" : "像与物大小相等、到镜面的距离相等，连线与镜面垂直，是虚像"], "key", sub(a4, 0.2, 1));
  }

  /* ---------- 画：折射 ---------- */
  function drawRefr(g, b, s, k){
    const O = b.O, a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
    const X0 = 50, X1 = 610, Yt = 70, Yb = 520, mo = sub(a0, 0, 0.4);
    [[b.top, Yt, O[1]], [b.bot, O[1], Yb]].forEach(([m, y0, y1]) => { if (MED[m].fill) S(g, "rect", { x: X0, y: y0, width: X1 - X0, height: y1 - y0, fill: MED[m].fill, opacity: mo }); });
    seg(g, [X0, O[1]], [X1, O[1]], { width: 2.8, progress: ease(sub(a0, 0, 0.4)) });
    T(g, X0 + 12, Yt + 30, MED[b.top].name, { size: 20, opacity: mo, weight: 600 });
    T(g, X0 + 12, Yb - 14, MED[b.bot].name, { size: 20, opacity: mo, weight: 600 });
    auxLine(g, [O[0], Yt + 4], [O[0], Yb - 4], ease(sub(a0, 0.4, 0.9)));
    T(g, O[0], Yt - 6, "法线", { size: 18, anchor: "middle", fill: "aux", opacity: sub(a0, 0.7, 1) });
    const n = b.rays.length, single = n === 1, Nf = [O[0], O[1] - b.sg * 100], Nt = [O[0], O[1] + b.sg * 100];
    if (a3 > 0){
      const arcs = [], lines = [[[X0, O[1]], [X1, O[1]]], [[O[0], Yt], [O[0], Yb]]];
      b.rays.forEach((r, j) => { lines.push([r.E, O], [O, r.Rf]); if (b.refl) lines.push([r.Ro, r.Rl]);
        if (r.i > 0){ arcs.push({ j, r: r.rad, P1: r.E, P2: Nf, txt: dg(r.i), ph: 0, fill: true, rayAt: 0 }, { j, r: r.rad, P1: Nt, P2: r.Rf, txt: dg(Math.round(r.r)), ph: 1, fill: true, rayAt: 1 });
          if (b.refl) arcs.push({ j, r: r.rad, P1: Nf, P2: r.Rl, txt: dg(r.i), ph: 1, rayAt: 1 }); } });
      const ol = b.fromTop ? [O[0] - 26, O[1] + 8, O[0] - 8, O[1] + 30] : [O[0] - 26, O[1] - 30, O[0] - 8, O[1] - 8];
      const pos = angleLayout(O, arcs, lines, [[676, 92, 936, 240], ol]);
      arcs.forEach((a, q) => { const r = b.rays[a.j], t = sub(a3, a.j / n * 0.6, a.j / n * 0.6 + 0.4), tt = a.ph ? sub(t, 0.5, 1) : sub(t, 0, 0.5);
        angleMark(g, a.P1, O, a.P2, { r: a.r, color: r.col, fill: single && a.fill ? r.col + "S" : null, progress: tt });
        T(g, pos[q][0], pos[q][1], a.txt, { size: 17, anchor: "middle", fill: r.col, weight: 600, opacity: sub(tt, 0.5, 1) }); });
    }
    b.rays.forEach((r, j) => { const t1 = sub(a1, j / n * 0.5, j / n * 0.5 + 0.5), t2 = sub(a2, j / n * 0.5, j / n * 0.5 + 0.5);
      if (a1 > 0) ray(g, r.E, O, r.col, ease(t1));
      if (a2 > 0){ ray(g, O, r.Rf, r.col, ease(t2)); if (b.refl) ray(g, r.Ro, r.Rl, r.col, ease(t2), { width: 2.2, opacity: 0.75 }); } });
    dot(g, O, { r: 4.5, opacity: a0 });
    T(g, O[0] - 10, O[1] + (b.fromTop ? 24 : -12), "`O`", { size: 19, anchor: "end", opacity: sub(a0, 0.5, 0.8) });
    if (a3 > 0){
      const cols = b.refl ? ["入射角", "折射角", "反射角"] : ["入射角", "折射角"];
      dataCard(g, cols, b.rays.map(r => [[dg(r.i), r.col], [(r.i === 0 ? "" : "≈") + dg(Math.round(r.r)), r.col], ...(b.refl ? [[dg(r.i), r.col]] : [])]), sub(a3, 0.3, 0.8));
    }
    if (a4 > 0){ if (s === 4) pulse(g, O, a4, "key", 10); bottomText(g, refrConcl(b, false), "key", sub(a4, 0.2, 1)); }
  }
  function refrConcl(b, html){
    const f = MED[b.from].name, t = MED[b.to].name, bend = b.list.some(i => i > 0), zero = b.list.some(i => i === 0), less = b.n2 > b.n1, L = [];
    if (bend) L.push(`光从${f}斜射入${t}中时，折射角${less ? "小于" : "大于"}入射角` + (b.list.length > 1 && !zero ? "；入射角增大，折射角也增大" : ""));
    if (zero) L.push("光垂直射到界面上时，传播方向不变");
    if (b.refl && L.length < 2) L.push("在界面上同时发生反射，反射角等于入射角");
    return html ? L.join("；") : L;
  }

  /* ---------- 画：透镜 ---------- */
  function drawLens(g, b, s, k){
    const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), lx = b.lx, ay = 300, { X } = b;
    seg(g, [40, ay], [920, ay], { width: 1.8, progress: ease(sub(a0, 0, 0.35)) });
    // 透镜外形
    const H = b.H, lo = sub(a0, 0.2, 0.55), w = Math.max(11, H * 0.085);
    if (lo > 0){
      const d = b.convex ? `M${lx} ${ay - H} Q${lx + 2 * w} ${ay} ${lx} ${ay + H} Q${lx - 2 * w} ${ay} ${lx} ${ay - H}Z`
        : `M${lx - w} ${ay - H} L${lx + w} ${ay - H} Q${lx - 0.4 * w} ${ay} ${lx + w} ${ay + H} L${lx - w} ${ay + H} Q${lx + 0.4 * w} ${ay} ${lx - w} ${ay - H}Z`;
      S(g, "path", { d, fill: "mainS", stroke: "ink", "stroke-width": 2.4, opacity: lo, "fill-opacity": 0.7 });
    }
    // 文字位置：避开光线、透镜、箭头
    const segs = [[[lx - w, ay - H], [lx - w, ay + H]], [[lx, ay - H], [lx, ay + H]], [[lx + w, ay - H], [lx + w, ay + H]]];
    b.list.forEach(r => { segs.push([r.s, r.hit], [r.hit, r.end]); if (r.aim) segs.push(r.aim); if (r.back) segs.push([r.hit, r.back]); });
    if (b.obj){ segs.push([b.B, b.A]); if (b.A2) segs.push([b.B2, b.A2]); }
    const pl = placer(segs), axC = (x, up) => { const dn = [[x, ay + 22], [x - 17, ay + 22], [x + 17, ay + 22], [x, ay + 45]], uc = [[x, ay - 20], [x - 17, ay - 20], [x + 17, ay - 20], [x, ay - 43]]; return up ? [...uc, ...dn] : [...dn, ...uc]; };
    const L = {};
    if (b.obj){
      L.A = pl(around(b.A, 20, [-0.3, -1]), "A");
      if (b.A2 && !b.noImage) L.A2 = pl(around(b.A2, 21, b.real ? [0, 1] : [-1, -0.5]), "A′");
      L.B = pl(axC(b.B[0], false), "B", 19);
      if (b.A2 && !b.noImage) L.B2 = pl(axC(b.B2[0], b.real), "B′", 19);
    }
    L.O = pl([[lx - 16, ay + 22], [lx - 16, ay - 20], [lx + 16, ay + 22], [lx + 16, ay - 20]], "O", 19);
    const mk = [[-1, "`F`"], [1, "`F`"], [-2, "2`F`"], [2, "2`F`"]].map(([m, t]) => ({ x: X(m * b.f), t })).filter(q => q.x > 44 && q.x < 916);
    mk.forEach(q => { q.p = pl(axC(q.x, false), q.t, 19); });
    const mo = sub(a0, 0.45, 0.75);
    mk.forEach(q => { dot(g, [q.x, ay], { r: 3.6, opacity: mo }); T(g, q.p[0], q.p[1], q.t, { size: 19, anchor: "middle", opacity: mo }); });
    T(g, L.O[0], L.O[1], "`O`", { size: 19, anchor: "middle", opacity: mo });
    // 物体
    if (b.obj){ const oo = sub(a0, 0.7, 1);
      if (oo > 0) arrow(g, b.B[0], b.B[1], b.A[0], b.A[1], "ink", 3.2, { opacity: oo });
      T(g, L.A[0], L.A[1], "`A`", { size: 20, anchor: "middle", opacity: oo });
      T(g, L.B[0], L.B[1], "`B`", { size: 19, anchor: "middle", opacity: oo }); }
    // 信息
    T(g, 936, 38, "`f` = " + num(b.f) + " cm" + (b.obj ? "，`u` = " + num(b.u) + " cm" : ""), { size: 20, anchor: "end", opacity: a0, halo: false });
    const n = b.list.length;
    // 瞄准线（入射光线的延长线过焦点）
    if (a1 > 0) b.list.forEach((r, j) => { if (r.aim) auxLine(g, r.aim[0], r.aim[1], sub(a1, 0.5, 1), { width: 1.8, dash: "5 5" }); });
    // 第 4 步：反向延长线（虚像、凹透镜）
    if (a3 > 0) b.list.forEach(r => { if (r.back) auxLine(g, r.hit, r.back, ease(sub(a3, 0, 0.45))); });
    b.list.forEach((r, j) => {
      if (a1 > 0) ray(g, r.s, r.hit, r.col, ease(sub(a1, j / n * 0.5, j / n * 0.5 + 0.5)));
      if (a2 > 0) ray(g, r.hit, r.end, r.col, ease(sub(a2, j / n * 0.5, j / n * 0.5 + 0.5)), { at: clamp(75 / (geo.dist(r.hit, r.end) || 1), 0.1, 0.5) }); });
    if (a3 > 0){
      if (b.obj && !b.noImage){ const ai = sub(a3, 0.45, 1), A2 = b.A2, B2 = b.B2;
        if (ai > 0) arrow(g, B2[0], B2[1], A2[0], A2[1], "key", 3.2, { dash: b.real ? null : "8 6", opacity: ai });
        dot(g, A2, { r: 5, color: "key", opacity: sub(a3, 0.4, 0.6) });
        T(g, L.A2[0], L.A2[1], "`A`′", { size: 20, anchor: "middle", fill: "key", opacity: ai });
        T(g, L.B2[0], L.B2[1], "`B`′", { size: 19, anchor: "middle", fill: "key", opacity: ai });
        if (s === 3) pulse(g, A2, sub(a3, 0.4, 0.9), "key", 8);
      } else if (b.obj){
        T(g, (lx + 920) / 2, ay - 60, "折射光线平行，不成像", { size: 21, anchor: "middle", fill: "key", weight: 600, opacity: sub(a3, 0.3, 1) });
      } else {
        // 没有物体：标出焦点和焦距
        const Fx = b.convex ? X(b.f) : X(-b.f), yd = ay + H + 30, t = sub(a3, 0.3, 1);
        seg(g, [lx, ay + 8], [lx, yd + 8], { color: "aux", width: 1.4, opacity: t }); seg(g, [Fx, ay + 8], [Fx, yd + 8], { color: "aux", width: 1.4, opacity: t });
        if (t > 0){ arrow(g, (lx + Fx) / 2, yd, lx, yd, "aux", 1.8, { head: 10, opacity: t }); arrow(g, (lx + Fx) / 2, yd, Fx, yd, "aux", 1.8, { head: 10, opacity: t }); }
        T(g, (lx + Fx) / 2, yd + 26, "焦距 `f` = " + num(b.f) + " cm", { size: 19, anchor: "middle", fill: "aux", opacity: t });
        if (s === 3) pulse(g, [Fx, ay], sub(a3, 0, 0.6), "key", 8);
        dot(g, [Fx, ay], { r: 5, color: "key", opacity: sub(a3, 0, 0.4) });
      }
    }
    if (a4 > 0) bottomText(g, [lensConcl(b, false)], "key", sub(a4, 0.2, 1));
  }
  function lensRule(b){
    const u = b.u, f = b.f, e = 1e-9;
    if (!b.convex) return ["凹透镜成正立、缩小的虚像", "像和物在透镜同侧"];
    if (b.noImage) return ["u = f", "不成像"];
    if (u > 2 * f + e) return ["u > 2f", "倒立、缩小的实像", "照相机"];
    if (Math.abs(u - 2 * f) <= e) return ["u = 2f", "倒立、等大的实像", ""];
    if (u > f) return ["f < u < 2f", "倒立、放大的实像", "投影仪"];
    return ["u < f", "正立、放大的虚像", "放大镜"];
  }
  function lensConcl(b, html){
    const it = x => html ? x.replace(/([uvf])/g, "<i>$1</i>") : x.replace(/([uvf])/g, "`$1`");
    if (b.obj){ const r = lensRule(b);
      if (!b.convex) return `凹透镜成正立、缩小的虚像，像距 ${it("v")} ≈ ${num(Math.abs(b.v), 1)} cm（与物同侧）`;
      if (b.noImage) return it("u = f") + "：折射光线平行，不成像";
      return `${it(r[0])}：成${r[1]}${r[2] ? "（" + r[2] + "）" : ""}，像距 ${it("v")} ≈ ${num(Math.abs(b.v), 1)} cm`;
    }
    if (b.rays.length === 1 && b.rays[0] === "center") return "过光心的光线，经透镜后传播方向不变";
    return b.convex ? "凸透镜对光有会聚作用，平行于主光轴的光会聚于焦点" : "凹透镜对光有发散作用，折射光线的反向延长线过焦点";
  }

  return {
    id: "phys-plot-optics", subject: "物理", module: "通用画图", title: "通用光路图",
    desc: "光学作图题配图：平面镜（按入射角画反射定律，或给物体画平面镜成像）、两种介质界面的折射、凸透镜和凹透镜的特殊光线与成像。角度、像的位置都按参数真实计算，虚像和反向延长线用虚线。",
    kps: ["光的反射定律", "平面镜成像特点", "光的折射规律", "凸透镜成像规律", "透镜的三条特殊光线", "光学作图题"],
    params: [
      { key: "scene", label: "场景", values: ["mirror", "refraction", "convex", "concave"], names: ["平面镜", "光的折射", "凸透镜", "凹透镜"] },
      { key: "incidentAngles", label: "入射角", type: "json", optional: true, desc: "mirror（不画成像时）和 refraction 用：入射角（光线与法线的夹角，度）的数组，1~3 个，0~80，相差至少 10°，如 [30, 50]。不填默认 [40]" },
      { key: "object", label: "物体", type: "json", optional: true, desc: "mirror 画成像：{ \"x\": 物到镜面距离 cm, \"h\": 物高 cm（不写或 0 为点光源 S）, \"tilt\"?: 倾斜角（度，正数上端向镜面倾斜） }，如 {\"x\":4,\"h\":3}；convex / concave：{ \"u\": 物距 cm, \"h\": 物高 cm }，如 {\"u\":30,\"h\":3}。透镜不填 object 时画特殊光线" },
      { key: "from", label: "光从（折射）", values: ["air", "water", "glass"], names: ["空气", "水", "玻璃"], optional: true },
      { key: "to", label: "射入（折射）", values: ["air", "water", "glass"], names: ["空气", "水", "玻璃"], optional: true },
      { key: "showReflection", label: "折射时也画反射光线", type: "bool", optional: true },
      { key: "f", label: "焦距 f（透镜）", min: 5, max: 20, step: 1, unit: "cm", optional: true },
      { key: "rays", label: "特殊光线", type: "json", optional: true, desc: "透镜用：数组，元素取 \"parallel\"（平行于主光轴）、\"center\"（过光心）、\"focus\"（过焦点）；不放物体时还可用 \"beam\"（一束平行光）。如 [\"parallel\", \"center\"]。不填：成像默认前两条，不放物体默认三条" } ],
    presets: [
      { name: "光的反射（入射角 40°）", p: { scene: "mirror", incidentAngles: [40] } },
      { name: "光从空气斜射入水中（含反射）", p: { scene: "refraction", from: "air", to: "water", incidentAngles: [45], showReflection: true } },
      { name: "凸透镜成缩小实像", p: { scene: "convex", f: 10, object: { u: 30, h: 3 }, rays: ["parallel", "center", "focus"] } },
      { name: "放大镜（u < f）", p: { scene: "convex", f: 10, object: { u: 6, h: 2 } } },
      { name: "平面镜成像", p: { scene: "mirror", object: { x: 4, h: 3, tilt: 20 } } },
      { name: "凹透镜的三条特殊光线", p: { scene: "concave", f: 10 } },
      { name: "填错的例子（全反射）", p: { scene: "refraction", from: "glass", to: "air", incidentAngles: [50] }, bad: true } ],
    validate(P){ return build(P).error || null; },
    stepNames: ["光学元件", "入射光线", "反射或折射", "像或角度", "完整光路"],
    caption(P, s){
      const b = build(P); if (b.error) return b.error;
      if (b.kind === "mirrorA"){ const L = dgH(b.list), many = b.list.length > 1, zero = b.list.includes(0);
        return [`平面镜水平放置，<i>O</i> 是入射点。过 <i>O</i> 作垂直于镜面的<b>法线</b>（虚线）。`,
          `入射光线射到 <i>O</i> 点，它与法线的夹角是<b>入射角</b>：${L}。`,
          `光被镜面反射。反射光线与入射光线<b>分居法线两侧</b>${zero ? "；垂直入射的光沿原路返回" : ""}。`,
          `量一量：反射角${many ? "分别" : ""}是 ${L}，<b>反射角等于入射角</b>。`,
          `光的反射定律：三线共面，两线分居法线两侧，<b>反射角等于入射角</b>。`][s]; }
      if (b.kind === "mirrorI"){ const o = b.point ? "点光源 <i>S</i>" : "物体 <i>AB</i>", p = b.point ? "<i>S</i>" : "<i>A</i>", p2 = b.point ? "<i>S</i>′" : "<i>A</i>′";
        return [`${o}在平面镜前 ${num(b.x)} cm 处，镜子背面画短斜线。`,
          `从 ${p} 点画两条射向平面镜的入射光线。`,
          `过入射点作法线，按<b>反射角等于入射角</b>画出两条反射光线。`,
          `反射光线的<b>反向延长线</b>交于 ${p2}，就是 ${p} 的像${b.point ? "" : "；同理作出 <i>B</i>′，连成 <i>A</i>′<i>B</i>′"}。像是<b>虚像</b>，用虚线画。`,
          b.point ? `像与物关于镜面对称：<i>SS</i>′ 垂直于镜面，像到镜面的距离也是 ${num(b.x)} cm。` : `平面镜成像：像与物<b>等大</b>，到镜面的<b>距离相等</b>（${num(b.x)} cm），连线垂直于镜面，是虚像。`][s]; }
      if (b.kind === "refr"){ const f = MED[b.from].name, t = MED[b.to].name, L = dgH(b.list), R = b.rays.map(r => dg(Math.round(r.r))).join("、"), many = b.list.length > 1, less = b.n2 > b.n1;
        const bend = b.list.some(i => i > 0);
        return [`${MED[b.top].name}和${MED[b.bot].name}的界面，<i>O</i> 是入射点。过 <i>O</i> 作垂直于界面的<b>法线</b>。`,
          `光从${f}射向界面，入射角${many ? "分别" : ""}是 ${L}。`,
          bend ? `光进入${t}时<b>传播方向发生偏折</b>，折射光线${less ? "偏向" : "偏离"}法线。${b.refl ? "界面上同时有一部分光被反射回去。" : ""}` : `光垂直射到界面上，<b>传播方向不变</b>。${b.refl ? "同时有一部分光沿原路反射回去。" : ""}`,
          bend ? `折射角约为 ${R}，${less ? "<b>小于</b>" : "<b>大于</b>"}入射角${b.refl ? "；反射角等于入射角" : ""}。` : `入射角为 0°，折射角也为 0°。`,
          `结论：${refrConcl(b, true)}。`][s]; }
      const nm = b.name, rs = b.rays.map(t => LNAME[t]).join("、");
      if (b.obj){ const r = lensRule(b);
        const out = b.list.map(q => q.type === "center" ? "过光心的光线方向不变" : q.type === "parallel" ? (b.convex ? "平行光线过焦点" : "平行光线发散，反向延长线过焦点") : "过焦点的光线变得平行于主光轴").join("，");
        return [`${nm}焦距 <i>f</i> = ${num(b.f)} cm，物体 <i>AB</i> 放在物距 <i>u</i> = ${num(b.u)} cm 处（${r[0].replace(/([uf])/g, "<i>$1</i>")}）。`,
          `从 <i>A</i> 点画${b.rays.length === 2 ? "两" : "三"}条特殊光线射向透镜：${rs}。`,
          `经透镜折射后：${out}。`,
          b.noImage ? `折射光线互相平行，不会相交，<b>不成像</b>。` : b.real ? `折射光线交于 <i>A</i>′，作 <i>A</i>′<i>B</i>′ 垂直主光轴，得到<b>${r[1]}</b>，像距约 ${num(b.v, 1)} cm。`
            : `折射光线是发散的，它们的<b>反向延长线</b>交于 <i>A</i>′，得到<b>${b.convex ? r[1] : "正立、缩小的虚像"}</b>。`,
          `结论：${lensConcl(b, true)}。`][s]; }
      const out = b.rays.map(t => t === "center" ? "过光心的光线方向不变" : t === "focus" ? (b.convex ? "过焦点的光线变得平行于主光轴" : "射向另一侧焦点的光线变得平行于主光轴") : (b.convex ? "平行光会聚于焦点" : "平行光发散")).join("；");
      return [`${nm}的焦距 <i>f</i> = ${num(b.f)} cm。<i>F</i> 是焦点，<i>O</i> 是光心。`,
        `射向透镜的光线：${rs}。`,
        `经透镜折射：${out}。`,
        b.convex ? `焦点到光心的距离就是<b>焦距</b> <i>f</i> = ${num(b.f)} cm。` : `发散光线的<b>反向延长线</b>交于焦点（虚焦点），焦距 <i>f</i> = ${num(b.f)} cm。`,
        `结论：${lensConcl(b, true)}。`][s];
    },
    draw(g, P, s, k){
      const b = build(P);
      T(g, 24, 38, b.title, { size: 27, fill: "main", weight: 600, halo: false });
      if (b.kind === "mirrorA") drawMirrorA(g, b, s, k);
      else if (b.kind === "mirrorI") drawMirrorI(g, b, s, k);
      else if (b.kind === "refr") drawRefr(g, b, s, k);
      else drawLens(g, b, s, k);
    }
  };
})());
