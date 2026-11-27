/* 通用受力分析图 —— 给力学题配受力示意图：物体（方块 / 小球 / 质点）+ 接触情况 + 若干个力。
 * 力都从重心（作用点）画起，箭头长短与大小成比例；同方向的力并排画；标注自动找空位，不压线、不打架。 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, num, clamp, arrow, pulse } = JY;
  const AREA = [30, 64, 930, 528];                 // 图可以占的范围（上面是标题和运动状态，下面留给结论）
  const LB = [26, 58, 934, 532];                   // 标注不能出这个框
  const BW = 42, BH = 28, BR = 30;                 // 方块半宽、半高，小球半径
  const LS = 21;                                   // 力的标注字号
  const SUPPORTS = ["ground", "incline", "wall", "hang", "none", "water"];
  const KEYS = ["up", "down", "left", "right", "normal", "press", "upSlope", "downSlope"];
  const COLS = ["main", "key", "ok", "alt"];
  const NAME_RE = /^[A-Za-z一-龥][A-Za-z0-9一-龥]{0,3}$/;
  const isNum = v => typeof v === "number" && isFinite(v);
  const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
  const norm180 = a => { a = ((a % 360) + 360) % 360; return a > 180 ? a - 360 : a; };

  /* ---------- 文字 ---------- */
  const fmt = s => { const m = String(s).match(/^([A-Za-z])(.+)$/); return m ? "`" + m[1] + "`_{" + m[2] + "}" : /^[A-Za-z]$/.test(s) ? "`" + s + "`" : String(s); };
  const fmtH = s => { const m = String(s).match(/^([A-Za-z])(.+)$/); return m ? `<i>${m[1]}</i><sub>${m[2]}</sub>` : /^[A-Za-z]$/.test(s) ? `<i>${s}</i>` : String(s); };
  const cwid = c => /[⺀-￿]/.test(c) ? 1 : /[A-Z]/.test(c) ? 0.7 : /[a-z]/.test(c) ? 0.53 : /[0-9]/.test(c) ? 0.56 : c === " " ? 0.28 : /[.,:;°]/.test(c) ? 0.32 : 0.62;
  function estT(s, size){ const re = /`([^`]*)`|_\{([^}]*)\}|\^\{([^}]*)\}|([^`_^]+|[_^])/g; let w = 0, m;
    while ((m = re.exec(String(s)))){ const txt = m[1] != null ? m[1] : m[2] != null ? m[2] : m[3] != null ? m[3] : m[4], f = m[2] != null || m[3] != null ? 0.68 : 1;
      for (const c of txt) w += size * f * cwid(c); }
    return w * 1.05; }
  const uName = s => s.replace(/`/g, "");
  const val = f => num(f.size) + (f.unit ? " " + f.unit : "");

  /* ---------- 方向 ---------- */
  function geomBase(P){
    const th = P.support === "incline" ? (isNum(P.angle) ? P.angle : 30) : 0, m = P.mirror ? -1 : 1;
    return { th, m };
  }
  /* 关键词 → 数学角度（0 向右、90 向上）。返回 null 表示这个接触情况下不能用这个词 */
  function keyAngle(k, P, gb, rope){
    const { th, m } = gb, sp = P.support;
    switch (k){
      case "up": return 90; case "down": return -90; case "right": return 0; case "left": return 180;
      case "normal": case "press": {
        const n = sp === "ground" || sp === "water" ? 90 : sp === "incline" ? (m > 0 ? 90 + th : 90 - th) : sp === "wall" ? (m > 0 ? 0 : 180) : sp === "hang" ? rope : null;
        return n == null ? null : k === "normal" ? n : (sp === "hang" ? null : n + 180); }
      case "upSlope": return sp === "incline" ? (m > 0 ? th : 180 - th) : null;
      case "downSlope": return sp === "incline" ? (m > 0 ? 180 + th : -th) : null;
    }
    return null;
  }
  const dirWord = (a, P, gb) => {
    a = norm180(a); const near = (x, y) => Math.abs(norm180(x - y)) < 2.5;
    if (near(a, 90)) return "竖直向上"; if (near(a, -90)) return "竖直向下"; if (near(a, 0)) return "水平向右"; if (near(a, 180)) return "水平向左";
    if (P.support === "incline"){ if (near(a, keyAngle("upSlope", P, gb))) return "沿斜面向上"; if (near(a, keyAngle("downSlope", P, gb))) return "沿斜面向下";
      if (near(a, keyAngle("normal", P, gb))) return "垂直斜面向上"; if (near(a, keyAngle("press", P, gb))) return "垂直斜面向下"; }
    const c = Math.cos(rad(a)), s = Math.sin(rad(a)); return "斜向" + (c > 0 ? "右" : "左") + (s > 0 ? "上方" : "下方");
  };

  /* ---------- 解析 + 校验 ---------- */
  function parse(P){
    const o = P.object;
    if (!o || typeof o !== "object" || Array.isArray(o)) return { error: `object 必须是对象，如 {"shape":"block","label":"A"}。` };
    if (!["block", "ball", "point"].includes(o.shape)) return { error: `object.shape 只能是 "block"（方块）、"ball"（小球）或 "point"（质点）。` };
    if (o.label != null && !(typeof o.label === "string" && /^[A-Za-z0-9一-龥]{1,4}$/.test(o.label))) return { error: `object.label 只能是 1~4 个字母、数字或汉字，如 "A"、"木块"。` };
    if (o.inWater != null && !["float", "inside", "bottom"].includes(o.inWater)) return { error: `object.inWater 只能是 "float"（漂浮）、"inside"（浸没在液体中）或 "bottom"（沉底）。` };
    if (P.motion != null && !(typeof P.motion === "string" && P.motion.length >= 1 && P.motion.length <= 12 && !/[`{}_^<>]/.test(P.motion))) return { error: `motion 必须是 12 个字以内的一句话，如 "静止"、"匀速向右"、"沿斜面匀速下滑"。` };
    const F = P.forces;
    if (!Array.isArray(F) || !F.length) return { error: `forces 必须是非空数组，如 [{"name":"G","angle":-90,"size":20}]。` };
    if (F.length > 6) return { error: `力最多 6 个，现在有 ${F.length} 个。受力分析一般只画研究对象受到的力。` };
    const gb = geomBase(P), names = [];
    for (const [i, f] of F.entries()){
      if (!f || typeof f !== "object") return { error: `forces 的第 ${i + 1} 项必须是对象，如 {"name":"G","angle":-90,"size":20}。` };
      if (typeof f.name !== "string" || !NAME_RE.test(f.name)) return { error: `第 ${i + 1} 个力的名字 ${JSON.stringify(f.name)} 不合适：用 1~4 个字，字母开头，如 "G"、"F浮"、"f"、"F1"。` };
      if (names.includes(f.name)) return { error: `力的名字“${f.name}”重复了。每个力的名字必须不同，如 F1、F2。` };
      names.push(f.name);
      if (!isNum(f.size) || f.size <= 0) return { error: `力 ${f.name} 的大小 size 必须是正数，现在是 ${JSON.stringify(f.size)}。` };
      if (f.size > 1e6) return { error: `力 ${f.name} 的大小太大了。` };
      if (!(isNum(f.angle) && Math.abs(f.angle) <= 360) && !KEYS.includes(f.angle)) return { error: `力 ${f.name} 的方向 angle 要么是数学角度（0 向右、90 向上、−90 向下、180 向左），要么是 ${KEYS.map(k => `"${k}"`).join("、")} 之一。` };
      if (f.unit != null && !(typeof f.unit === "string" && f.unit.length <= 4 && !/[`{}_^]/.test(f.unit))) return { error: `力 ${f.name} 的单位 unit 写得不对，一般就是 "N"。` };
      if (f.color != null && !COLS.includes(f.color)) return { error: `力 ${f.name} 的颜色 color 只能是 ${COLS.join("、")}。` };
    }
    // 悬挂时绳子的方向：用了 normal 的就是竖直；否则取向上分量最大的那个力（绳子的拉力）
    let rope = 90;
    if (P.support === "hang" && !F.some(f => f.angle === "normal")){
      let best = null; F.forEach(f => { if (isNum(f.angle)){ const s = Math.sin(rad(f.angle)); if (s > 0.5 && (!best || s * f.size > best.v)) best = { v: s * f.size, a: f.angle }; } });
      if (best) rope = best.a;
    }
    const forces = [];
    for (const f of F){
      let a = f.angle;
      if (typeof a === "string"){ a = keyAngle(a, P, gb, rope);
        if (a == null) return { error: `力 ${f.name} 的方向 "${f.angle}" 在接触情况 "${P.support}" 下没有意义。${f.angle.includes("Slope") ? "upSlope、downSlope 只能用在斜面（incline）上。" : P.support === "none" ? "物体不接触别的物体时没有支持面，请直接写角度。" : "请直接写角度。"}` }; }
      const nm = f.name, color = f.color || (/^G/.test(nm) ? "key" : /^N|支|持/.test(nm) || f.angle === "normal" ? "ok" : /^f|摩/.test(nm) ? "alt" : "main");
      forces.push({ name: nm, t: fmt(nm), h: fmtH(nm), size: f.size, unit: f.unit == null ? "N" : f.unit, a: norm180(a), color, key: typeof f.angle === "string" ? f.angle : null });
    }
    // 合力
    let nx = 0, ny = 0, tot = 0; forces.forEach(f => { nx += f.size * Math.cos(rad(f.a)); ny += f.size * Math.sin(rad(f.a)); tot += f.size; });
    const net = Math.hypot(nx, ny), bal = net <= 0.02 * tot + 1e-9, sameUnit = forces.every(f => f.unit === forces[0].unit);
    const mo = P.motion || "", mustBal = /静止|匀速|漂浮|悬浮|沉底|平衡/.test(mo), mustNot = /加速|减速/.test(mo);
    const netA = deg(Math.atan2(ny, nx));
    if (mustBal && !bal) return { error: `“${mo}”是平衡状态，各力的合力应为零，但按给的数，合力约 ${num(net)} ${forces[0].unit}，方向${dirWord(netA, P, gb)}。请检查力的大小和方向（平衡时向上的力之和等于向下的力之和，向左的等于向右的）。` };
    if (mustNot && bal) return { error: `“${mo}”说明运动状态在改变，物体受力不平衡，但按给的数各力的合力为零。请检查力的大小。` };
    const waterPos = o.inWater || (/沉底/.test(mo) ? "bottom" : /悬浮|浸没|上浮|下沉/.test(mo) ? "inside" : "float");
    return { forces, gb, rope, net, netA, bal, tot, sameUnit, shape: o.shape, label: o.label || null, waterPos, motion: mo };
  }

  /* ---------- 几何（先以重心为原点算，再整体挪进舞台） ---------- */
  const ptIn = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++){ const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  function segRect(a, b, r, pad = 0){
    const x0 = r[0] - pad, y0 = r[1] - pad, x1 = r[2] + pad, y1 = r[3] + pad, dx = b[0] - a[0], dy = b[1] - a[1]; let t0 = 0, t1 = 1;
    const clip = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const t = q / p; if (p < 0){ if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } return true; };
    return clip(-dx, a[0] - x0) && clip(dx, x1 - a[0]) && clip(-dy, a[1] - y0) && clip(dy, y1 - a[1]);
  }
  function geom(Pp, Lmax, sl){
    const { forces, gb, shape } = Pp, P = Pp.P, { th, m } = gb, sp = P.support;
    const rot = sp === "incline" ? -m * th : 0;                         // 方块在斜面上转过的角度（屏幕上，度）
    const ext = d => { if (shape === "ball") return BR; if (shape === "point") return 6;
      const c = Math.cos(rad(-rot)), s = Math.sin(rad(-rot)), lx = d[0] * c - d[1] * s, ly = d[0] * s + d[1] * c;
      return Math.min(Math.abs(lx) > 1e-9 ? BW / Math.abs(lx) : 1e9, Math.abs(ly) > 1e-9 ? BH / Math.abs(ly) : 1e9); };
    const max = Math.max(...forces.map(f => f.size));
    const fs = forces.map(f => ({ ...f, d: [Math.cos(rad(f.a)), -Math.sin(rad(f.a))] }));
    const Lmin = Math.max(45, ...fs.map(f => ext(f.d) + 24));
    fs.forEach(f => { f.L = Math.max(Lmin, f.size / max * Lmax); f.clamped = f.size / max * Lmax < Lmin - 0.5; });
    // 方向相同（相差 6° 以内）的力并排画，起点左右错开
    const done = new Set();
    fs.forEach((f, i) => { if (done.has(i)) return; const grp = fs.map((g, j) => j).filter(j => !done.has(j) && Math.abs(norm180(fs[j].a - f.a)) < 6);
      grp.forEach((j, k) => { done.add(j); const off = (k - (grp.length - 1) / 2) * 16, p = [-fs[j].d[1], fs[j].d[0]]; fs[j].s = [p[0] * off, p[1] * off]; }); });
    fs.forEach(f => { f.tip = [f.s[0] + f.d[0] * f.L, f.s[1] + f.d[1] * f.L]; });
    // 物体轮廓
    const objPoly = shape === "block" ? [[-BW, -BH], [BW, -BH], [BW, BH], [-BW, BH]].map(p => { const c = Math.cos(rad(rot)), s = Math.sin(rad(rot)); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; }) : null;
    const objR = shape === "ball" ? BR : shape === "point" ? 6 : null;
    const objBox = objPoly ? [Math.min(...objPoly.map(p => p[0])), Math.min(...objPoly.map(p => p[1])), Math.max(...objPoly.map(p => p[0])), Math.max(...objPoly.map(p => p[1]))] : [-objR, -objR, objR, objR];
    const bottom = objBox[3], top = objBox[1];
    // 估计标注占的地方（放在箭头尖外面）
    fs.forEach(f => { f.text = f.t + (P.showValues ? " = " + val(f) : ""); f.w = estT(f.text, LS) + 4; f.hh = 14; });
    const pts = [[objBox[0], objBox[1]], [objBox[2], objBox[3]]];
    fs.forEach(f => { const pj = Math.abs(f.d[0]) * f.w / 2 + Math.abs(f.d[1]) * f.hh + 6, c = [f.tip[0] + f.d[0] * pj, f.tip[1] + f.d[1] * pj];
      pts.push([c[0] - f.w / 2, c[1] - f.hh], [c[0] + f.w / 2, c[1] + f.hh], f.tip); });
    const tipsX = fs.map(f => f.tip[0]), tipsY = fs.map(f => f.tip[1]);
    const sup = { kind: sp };
    if (sp === "ground"){ sup.y = shape === "point" ? 6 : bottom; pts.push([0, sup.y + 16]); }
    else if (sp === "incline"){
      const us = [m * Math.cos(rad(th)), -Math.sin(rad(th))], ns = [-m * Math.sin(rad(th)), -Math.cos(rad(th))], h0 = shape === "block" ? BH : shape === "ball" ? BR : 6;
      const Pc = [-ns[0] * h0, -ns[1] * h0], lo = [Pc[0] - us[0] * sl, Pc[1] - us[1] * sl], hi = [Pc[0] + us[0] * sl * 0.85, Pc[1] + us[1] * sl * 0.85];
      Object.assign(sup, { us, ns, Pc, lo, hi, rv: [hi[0], lo[1]] }); pts.push(lo, hi, [hi[0], lo[1] + 16]);
    }
    else if (sp === "wall"){ sup.x = shape === "block" ? -m * BW : shape === "ball" ? -m * BR : -m * 6; sup.y0 = Math.min(-150, top - 40); sup.y1 = Math.max(150, bottom + 40); pts.push([sup.x - m * 16, sup.y0], [sup.x, sup.y1]); }
    else if (sp === "hang"){
      const rd = [Math.cos(rad(Pp.rope)), -Math.sin(rad(Pp.rope))], at = [rd[0] * ext(rd), rd[1] * ext(rd)];
      const upTips = fs.filter(f => f.d[1] < -0.3).map(f => f.tip[1] - 34), yc = Math.min(top - 80, ...upTips);
      const len = (at[1] - yc) / -rd[1], q = [at[0] + rd[0] * len, yc];
      Object.assign(sup, { at, q, yc }); pts.push([q[0] - 90, yc - 14], [q[0] + 90, yc]);
    }
    else if (sp === "water"){
      const wp = Pp.waterPos, ys = wp === "float" ? (shape === "point" ? -30 : top + (bottom - top) * 0.4) : top - 64;
      const yb = wp === "bottom" ? bottom : Math.max(bottom + 70, ...tipsY.map(y => y + 30));
      const xw = Math.max(200, ...tipsX.map(x => Math.abs(x) + 36));
      Object.assign(sup, { ys, yb, xw, yt: ys - 46 }); pts.push([-xw - 4, ys - 46], [xw + 4, yb + 4]);
    }
    const bb = [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
    return { fs, rot, objPoly, objR, objBox, sup, bb, Lmin, ext };
  }

  /* ---------- 摆进舞台 + 标注找位置 ---------- */
  const cache = new Map();
  function build(P){
    const key = JSON.stringify(P); if (cache.has(key)) return cache.get(key);
    const r = layout(P); if (cache.size > 60) cache.clear(); cache.set(key, r); return r;
  }
  function layout(P){
    const Pp = parse(P); if (Pp.error) return Pp; Pp.P = P;
    let G = null;
    const W = AREA[2] - AREA[0], H = AREA[3] - AREA[1];
    outer: for (let sl = 210; sl >= 120; sl -= 30) for (let L = 170; L >= 100; L -= 10){
      G = geom(Pp, L, sl); if (G.bb[2] - G.bb[0] <= W && G.bb[3] - G.bb[1] <= H) break outer; }
    const C = [(AREA[0] + AREA[2]) / 2 - (G.bb[0] + G.bb[2]) / 2, (AREA[1] + AREA[3]) / 2 - (G.bb[1] + G.bb[3]) / 2];
    const A = p => [C[0] + p[0], C[1] + p[1]];
    const fs = G.fs.map(f => ({ ...f, s: A(f.s), tip: A(f.tip) }));
    const sup = { ...G.sup }, obs = [];
    const xs = [AREA[0], AREA[2]];
    // 接触面（画在舞台坐标里）
    if (sup.kind === "ground"){ sup.y += C[1]; const minX = Math.min(C[0] - 210, ...fs.map(f => f.tip[0] - 40)), maxX = Math.max(C[0] + 210, ...fs.map(f => f.tip[0] + 40));
      sup.x0 = Math.max(xs[0] + 10, minX); sup.x1 = Math.min(xs[1] - 10, maxX); obs.push({ r: [sup.x0, sup.y - 2, sup.x1, sup.y + 14] }); }
    else if (sup.kind === "incline"){ ["Pc", "lo", "hi", "rv"].forEach(k => sup[k] = A(sup[k]));
      sup.gx0 = Math.max(xs[0] + 6, Math.min(sup.lo[0], sup.rv[0]) - 40); sup.gx1 = Math.min(xs[1] - 6, Math.max(sup.lo[0], sup.rv[0]) + 40);
      obs.push({ a: sup.lo, b: sup.hi, w: 4 }, { a: sup.hi, b: sup.rv, w: 4 }, { r: [sup.gx0, sup.lo[1] - 2, sup.gx1, sup.lo[1] + 14] }); }
    else if (sup.kind === "wall"){ sup.x += C[0]; sup.y0 += C[1]; sup.y1 += C[1]; const m = Pp.gb.m;
      obs.push({ r: [Math.min(sup.x, sup.x - m * 16) - 1, sup.y0, Math.max(sup.x, sup.x - m * 16) + 1, sup.y1] }); }
    else if (sup.kind === "hang"){ sup.at = A(sup.at); sup.q = A(sup.q); sup.yc += C[1]; obs.push({ a: sup.at, b: sup.q, w: 4 }, { r: [sup.q[0] - 100, sup.yc - 14, sup.q[0] + 100, sup.yc + 2] }); }
    else if (sup.kind === "water"){ ["ys", "yb", "yt"].forEach(k => sup[k] += C[1]); sup.xl = C[0] - sup.xw; sup.xr = C[0] + sup.xw;
      obs.push({ a: [sup.xl, sup.yt], b: [sup.xl, sup.yb], w: 5 }, { a: [sup.xr, sup.yt], b: [sup.xr, sup.yb], w: 5 }, { a: [sup.xl, sup.yb], b: [sup.xr, sup.yb], w: 5 }, { a: [sup.xl, sup.ys], b: [sup.xr, sup.ys], w: 3 }); }
    // 物体、箭头
    const objPoly = G.objPoly && G.objPoly.map(A);
    if (objPoly) obs.push({ poly: objPoly }); else obs.push({ c: C, rad: G.objR + 2 });
    fs.forEach(f => obs.push({ a: f.s, b: f.tip, w: 9, arrow: true }));
    // 固定的文字：标题、运动状态、斜面角度
    obs.push({ r: [20, 10, 200, 50] });
    const motion = Pp.motion, mdir = motionDir(motion, P, Pp.gb);
    let mbox = null;
    if (motion){ const w = estT(motion, 22), xr = mdir != null ? 878 : 934; mbox = { x: xr, y: 41, dir: mdir, ar: mdir != null ? [906, 33] : null }; obs.push({ r: [xr - w - 4, 14, 936, 52] }); }
    let angLab = null;
    if (sup.kind === "incline"){
      // 倾角的度数：角够大写在角里面，太小就写在斜面上方紧挨着顶点的地方；都避开箭头
      const lo = sup.lo, u = Pp.gb.m, th = Pp.gb.th, w = estT(num(th) + "°", 18), at = (ang, r) => [lo[0] + u * (Math.cos(rad(ang)) * r), lo[1] - Math.sin(rad(ang)) * r];
      const cands = (th >= 25 ? [at(th / 2, 64), at(th / 2, 82), at(th / 2, 100)] : []).concat([at(th + 15, 66), at(th + 24, 70), at(th / 2, Math.min(0.7 * Math.hypot(sup.hi[0] - lo[0], sup.hi[1] - lo[1]), 16 / Math.sin(rad(th / 2))))]);
      let best = null;
      cands.forEach((c, k) => { const r = [c[0] - w / 2, c[1] - 11, c[0] + w / 2, c[1] + 11];
        const cost = fs.filter(f => segRect(f.s, f.tip, r, 5)).length * 10 + (segRect(sup.lo, sup.hi, r, 2) ? 5 : 0) + (r[3] > lo[1] - 2 ? 5 : 0) + k * 0.1; if (!best || cost < best.cost) best = { cost, c, r }; });
      angLab = { c: best.c, w, r: best.r }; obs.push({ r: best.r, text: true }); }
    // 一个标注框压到了什么：出界、压字、压线、压物体都记分
    const hitCost = r => { let c = 0;
      if (r[0] < LB[0] || r[1] < LB[1] || r[2] > LB[2] || r[3] > LB[3]) c += 100;
      obs.forEach(o => {
        if (o.r){ const w = Math.min(r[2], o.r[2]) - Math.max(r[0], o.r[0]), h = Math.min(r[3], o.r[3]) - Math.max(r[1], o.r[1]); if (w > -3 && h > -3) c += o.text ? 30 : 6; }
        else if (o.poly){ if (o.poly.some((p, i) => segRect(p, o.poly[(i + 1) % o.poly.length], r, 1)) || ptIn([(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], o.poly)) c += 5; }
        else if (o.c){ const q = [clamp(o.c[0], r[0], r[2]), clamp(o.c[1], r[1], r[3])]; if (Math.hypot(q[0] - o.c[0], q[1] - o.c[1]) < o.rad) c += 5; }
        else if (segRect(o.a, o.b, r, o.w / 2)) c += o.arrow ? 12 : 6; });
      return c; };
    // 在 anchor 周围一圈圈地找空位：先近后远，方向上偏向 pref
    const ring = (anchor, hw, hh, pref, base, extra) => {
      let best = null; const pj = v => Math.abs(v[0]) * hw + Math.abs(v[1]) * hh;
      (extra || []).forEach((c, k) => { const r = [c[0] - hw, c[1] - hh, c[0] + hw, c[1] + hh], cost = hitCost(r) * 1000 + k; if (!best || cost < best.cost) best = { cost, c, r }; });
      [6, 18, 34, 56, 84].forEach(rr => { for (let j = 0; j < 24; j++){ const an = j * Math.PI / 12, v = [Math.cos(an), Math.sin(an)], R = base(v) + rr + pj(v);
        const c = [anchor[0] + v[0] * R, anchor[1] + v[1] * R], r = [c[0] - hw, c[1] - hh, c[0] + hw, c[1] + hh];
        const dev = pref ? Math.acos(clamp(v[0] * pref[0] + v[1] * pref[1], -1, 1)) : 0;
        const cost = hitCost(r) * 1000 + rr + dev * 9 + 40; if (!best || cost < best.cost) best = { cost, c, r }; } });
      return best; };
    fs.forEach(f => {
      const best = ring(f.tip, f.w / 2, f.hh, f.d, () => 0);
      f.lab = best; obs.push({ r: best.r, text: true });
      // 对齐方式：标注在箭头尖左边就右对齐，右边就左对齐（标数值时字变长，名字的位置不动）
      f.anchor = best.c[0] < f.tip[0] - 8 ? "end" : best.c[0] > f.tip[0] + 8 ? "start" : "middle";
    });
    // 物体的名字：方块里面的角上，或者物体外面一圈
    let objLab = null;
    if (Pp.label){
      const w = estT(Pp.label, 20) + 4, hw = w / 2, hh = 13, ob = [C[0] + G.objBox[0], C[1] + G.objBox[1], C[0] + G.objBox[2], C[1] + G.objBox[3]];
      const inner = Pp.shape === "block" && !G.rot ? [[ob[0] + hw + 7, ob[1] + hh + 4], [ob[2] - hw - 7, ob[1] + hh + 4], [ob[0] + hw + 7, ob[3] - hh - 4], [ob[2] - hw - 7, ob[3] - hh - 4]] : [];
      const objO = obs.find(o => o.poly || o.c === C), save = obs.indexOf(objO);
      let bi = null; if (inner.length){ obs.splice(save, 1); inner.forEach((c, k) => { const r = [c[0] - hw, c[1] - hh, c[0] + hw, c[1] + hh], cost = hitCost(r) * 1000 + k; if (!bi || cost < bi.cost) bi = { cost, c, r }; }); obs.splice(save, 0, objO); }
      const bo = ring(C, hw, hh, [-0.6, -0.8], v => G.ext ? G.ext(v) : 0);
      objLab = bi && bi.cost < 1000 ? bi : bo;
    }
    return { Pp, C, fs, sup, objPoly, rot: G.rot, objBox: G.objBox, objR: G.objR, mbox, angLab, objLab, Lmin: G.Lmin };
  }
  function motionDir(mo, P, gb){
    if (!mo || /静止|漂浮|悬浮|沉底|平衡/.test(mo)) return null;
    if (/沿斜面/.test(mo) && P.support === "incline"){ const a = /上/.test(mo) ? keyAngle("upSlope", P, gb) : /下/.test(mo) ? keyAngle("downSlope", P, gb) : null; return a == null ? null : a; }
    if (/右/.test(mo)) return 0; if (/左/.test(mo)) return 180; if (/上/.test(mo)) return 90; if (/下/.test(mo)) return -90;
    return null;
  }

  /* ---------- 讲解用的句子 ---------- */
  function words(b){
    const Pp = b.Pp, P = Pp.P, fs = b.fs, sp = P.support, gb = Pp.gb;
    const objH = Pp.label ? (/^[\u4e00-\u9fa5]/.test(Pp.label) ? Pp.label : `物体 ${fmtH(Pp.label)} `) : { block: "物块", ball: "小球", point: "物体" }[Pp.shape];
    const pos = { ground: "放在水平地面上", incline: `放在倾角为 ${num(gb.th)}° 的斜面上`, wall: "贴在竖直墙面上", hang: "用细绳悬挂着", none: "不与其他物体接触",
      water: Pp.waterPos === "float" ? "漂浮在液面上" : Pp.waterPos === "bottom" ? "沉在容器底部" : "浸没在液体中" }[sp];
    // 同一直线上的力：比较大小
    const ax = f => { const a = f.a; return Math.abs(norm180(a - 90)) < 1 ? "u" : Math.abs(norm180(a + 90)) < 1 ? "d" : Math.abs(norm180(a)) < 1 ? "r" : Math.abs(norm180(a - 180)) < 1 ? "l" : null; };
    const axial = fs.every(f => ax(f)), rel = [];
    const sum = l => l.reduce((s, f) => s + f.size, 0), same = Pp.sameUnit, u = fs[0].unit ? " " + fs[0].unit : "";
    if (axial) [["u", "d"], ["r", "l"]].forEach(([p, q]) => { const A = fs.filter(f => ax(f) === p), B = fs.filter(f => ax(f) === q); if (!A.length || !B.length) return;
      const sa = sum(A), sb = sum(B), eq = Math.abs(sa - sb) <= 0.02 * (sa + sb), op = eq ? "=" : sa > sb ? ">" : "<";
      const ja = A.map(f => f.t).join(" + "), jb = B.map(f => f.t).join(" + ");
      const ha = A.map(f => f.h).join(" + "), hb = B.map(f => f.h).join(" + ");
      if (P.showValues && same) rel.push({ t: eq ? `${ja} = ${jb} = ${num(sa)}${u}` : `${ja} ${op} ${jb}（${num(sa)}${u} ${op} ${num(sb)}${u}）`, h: eq ? `${ha} = ${hb} = ${num(sa)}${u}` : `${ha} ${op === ">" ? "&gt;" : "&lt;"} ${hb}` });
      else rel.push({ t: `${ja} ${op} ${jb}`, h: `${ha} ${op === "=" ? "=" : op === ">" ? "&gt;" : "&lt;"} ${hb}` }); });
    const netDir = dirWord(Pp.netA, P, gb);
    return { objH, pos, rel, axial, netDir };
  }
  const plain = h => h.replace(/<[^>]+>/g, "");

  return {
    id: "phys-plot-forces", subject: "物理", module: "通用画图", title: "通用受力分析图",
    desc: "给力学题配受力示意图：给出研究对象（方块、小球、质点）、接触情况（地面、斜面、墙、悬挂、液体、不接触）和各个力的名称、方向、大小，自动画成标准受力示意图，箭头长短按大小成比例，并判断是否平衡。",
    kps: ["力的示意图", "受力分析", "二力平衡", "同一直线上二力的合成", "重力、弹力、摩擦力、浮力的方向"],
    params: [
      { key: "object", label: "研究对象", type: "json", desc: "{\"shape\":\"block\"|\"ball\"|\"point\",\"label\":\"A\"}，label 可省略；在液体中可加 \"inWater\":\"float\"(漂浮，默认)|\"inside\"(浸没)|\"bottom\"(沉底)" },
      { key: "support", label: "接触情况", values: SUPPORTS, names: ["放在水平地面上", "放在斜面上", "贴在竖直墙面上", "用细绳悬挂", "不接触（空中）", "在液体中"] },
      { key: "angle", label: "斜面倾角", min: 10, max: 60, step: 5, unit: "°", optional: true },
      { key: "forces", label: "各个力", type: "json", desc: "数组，1~6 个，按画的顺序，每项 {\"name\":\"G\",\"angle\":-90,\"size\":20}。angle 是数学角度（0 向右、90 向上、−90 向下、180 向左），也可写 \"up\" \"down\" \"left\" \"right\"、\"normal\"（支持面给物体的支持力方向：垂直于接触面指向物体外 / 悬挂时沿绳向上）、\"press\"（压向接触面）、\"upSlope\" \"downSlope\"（沿斜面向上 / 向下）。size 是大小（正数，决定箭头长短）；可选 \"unit\"（默认 \"N\"）、\"color\"（main/key/ok/alt）。例：[{\"name\":\"G\",\"angle\":\"down\",\"size\":20},{\"name\":\"F支\",\"angle\":\"normal\",\"size\":20}]" },
      { key: "showValues", label: "标出数值", type: "bool", optional: true },
      { key: "motion", label: "运动状态", type: "json", optional: true, desc: "字符串，12 字以内，如 \"静止\"、\"匀速向右\"、\"向右加速\"、\"沿斜面匀速下滑\"。写了“静止 / 匀速 / 漂浮 / 悬浮”时会检查合力是否为零" },
      { key: "mirror", label: "左右翻转（墙在右边、斜面左高右低）", type: "bool", optional: true } ],
    presets: [
      { name: "水平面上匀速拉动", p: { object: { shape: "block", label: "A" }, support: "ground", forces: [{ name: "G", angle: "down", size: 20 }, { name: "F支", angle: "normal", size: 20 }, { name: "F", angle: "right", size: 6 }, { name: "f", angle: "left", size: 6 }], showValues: true, motion: "匀速向右" } },
      { name: "斜面上静止的物块", p: { object: { shape: "block" }, support: "incline", angle: 30, forces: [{ name: "G", angle: "down", size: 10 }, { name: "F支", angle: "normal", size: 8.66 }, { name: "f", angle: "upSlope", size: 5 }], motion: "静止" } },
      { name: "压在墙上的木块", p: { object: { shape: "block" }, support: "wall", forces: [{ name: "F", angle: "press", size: 30 }, { name: "F支", angle: "normal", size: 30 }, { name: "G", angle: "down", size: 10 }, { name: "f", angle: "up", size: 10 }], showValues: true, motion: "静止" } },
      { name: "细绳悬挂的小球", p: { object: { shape: "ball" }, support: "hang", forces: [{ name: "G", angle: "down", size: 5 }, { name: "F拉", angle: "normal", size: 5 }], showValues: true, motion: "静止" } },
      { name: "漂浮的木块", p: { object: { shape: "block", label: "木块" }, support: "water", forces: [{ name: "G", angle: "down", size: 6 }, { name: "F浮", angle: "up", size: 6 }], showValues: true, motion: "漂浮" } },
      { name: "竖直上抛的小球（只受重力）", p: { object: { shape: "ball" }, support: "none", forces: [{ name: "G", angle: -90, size: 2 }], showValues: true, motion: "竖直向上运动" } },
      { name: "填错的例子（说匀速但力不平衡）", bad: true, p: { object: { shape: "block" }, support: "ground", forces: [{ name: "G", angle: "down", size: 20 }, { name: "F支", angle: "normal", size: 20 }, { name: "F", angle: "right", size: 8 }, { name: "f", angle: "left", size: 5 }], motion: "匀速向右" } } ],
    validate(P){ const b = build(P); return b.error || null; },
    stepNames: ["物体与接触面", "确定作用点", "逐个画力", "标出大小", "完整受力图"],
    caption(P, s){
      const b = build(P); if (b.error) return b.error;
      const Pp = b.Pp, fs = b.fs, w = words(b), mo = Pp.motion;
      switch (s){
        case 0: return `${w.objH}${w.pos}${mo ? "，" + mo : ""}。下面画出它受到的力（受力示意图）。`;
        case 1: return Pp.shape === "point" ? `把物体看成一个点，各个力都从这个点（作用点）画起。` : `先确定作用点：画受力示意图时，把各个力的作用点都画在物体的<b>重心</b>上。`;
        case 2: { const cl = fs.filter(f => f.clamped);
          const t = `从作用点沿力的方向画带箭头的线段，依次画出 ${fs.map(f => f.h).join("、")}。箭头越长，力越大。`;
          return cl.length && plain(t).length < 52 ? t + `（${cl.map(f => f.h).join("、")} 较小，按最短长度画）` : t; }
        case 3: { if (P.showValues){ const t = `在箭头旁标出大小：${fs.map(f => `${f.h} = ${val(f)}`).join("，")}。`; return plain(t).length <= 70 ? t : `在每个箭头旁标出力的大小，同一直线上的力可以直接比较。`; }
          if (w.rel.length) return `比较同一直线上的力：${w.rel.map(r => r.h).join("；")}。`;
          const so = [...fs].sort((a, c) => c.size - a.size);
          return `箭头的长短表示力的大小：${so.map((f, i) => (i ? (Math.abs(so[i - 1].size - f.size) < 1e-9 ? " = " : " &gt; ") : "") + f.h).join("")}。`; }
        default: {
          if (Pp.bal) return `这些力的合力为零，物体受<b>平衡力</b>${/静止|漂浮|悬浮|沉底/.test(mo) ? "，所以保持静止" : /匀速/.test(mo) ? "，所以做匀速直线运动" : "，运动状态不变"}。`;
          return `这些力的合力不为零${P.showValues && Pp.sameUnit ? `（约 ${num(Pp.net)} ${fs[0].unit}）` : ""}，方向${w.netDir}，物体的<b>运动状态会改变</b>。`;
        }
      }
    },
    draw(g, P, s, k){
      const b = build(P), Pp = b.Pp, C = b.C, sup = b.sup, fs = b.fs, w = words(b), m = Pp.gb.m;
      T(g, 24, 38, "受力示意图", { size: 27, fill: "main", weight: 600, halo: false });
      const A = [0, 1, 2, 3, 4].map(i => vis(s, k, i)), a0 = A[0];
      const L = (x1, y1, x2, y2, o = {}) => S(g, "line", { x1, y1, x2, y2, stroke: o.c || "ink", "stroke-width": o.w || 2.6, "stroke-linecap": "round", opacity: o.op });
      const hatch = (x0, x1, y, dir, op) => { for (let x = x0 + 6; x < x1; x += 13) L(x, y, x - 9, y + dir * 11, { c: "aux", w: 1.6, op }); };
      // 接触面
      const sa = ease(sub(a0, 0, 0.6));
      if (sup.kind === "ground" && sa > 0){ L(sup.x0, sup.y, sup.x0 + (sup.x1 - sup.x0) * sa, sup.y, { w: 2.8 }); hatch(sup.x0, sup.x0 + (sup.x1 - sup.x0) * sa, sup.y + 2, 1); }
      if (sup.kind === "incline" && sa > 0){ const gg = S(g, "g", { opacity: sa });
        JY.poly(gg, [sup.lo, sup.hi, sup.rv], { fill: "soft", stroke: "ink", width: 2.6 });
        L(sup.gx0, sup.lo[1], sup.gx1, sup.lo[1], { w: 2.8, op: sa }); hatch(sup.gx0, sup.gx1, sup.lo[1] + 2, 1, sa);
        JY.angleMark(gg, sup.hi, sup.lo, sup.rv, { r: 40, color: "ink", width: 2 });
        if (b.angLab) T(gg, b.angLab.c[0], b.angLab.c[1] + 18 * 0.35, num(Pp.gb.th) + "°", { size: 18, anchor: "middle" }); }
      if (sup.kind === "wall" && sa > 0){ const x = sup.x, y1 = sup.y0 + (sup.y1 - sup.y0) * sa;
        S(g, "rect", { x: Math.min(x, x - m * 16), y: sup.y0, width: 16, height: y1 - sup.y0, fill: "soft" });
        L(x, sup.y0, x, y1, { w: 2.8 }); for (let y = sup.y0 + 8; y < y1; y += 13) L(x, y, x - m * 11, y + 9, { c: "aux", w: 1.6 }); }
      if (sup.kind === "hang" && sa > 0){ const q = sup.q; L(q[0] - 90, sup.yc, q[0] + 90, sup.yc, { w: 2.8, op: sa }); for (let x = q[0] - 84; x < q[0] + 90; x += 13) L(x, sup.yc - 2, x + 9, sup.yc - 13, { c: "aux", w: 1.6, op: sa });
        const t = sub(a0, 0.3, 0.8); if (t > 0) L(q[0], q[1], q[0] + (sup.at[0] - q[0]) * t, q[1] + (sup.at[1] - q[1]) * t, { w: 2.2 }); }
      if (sup.kind === "water" && sa > 0){ const gg = S(g, "g", { opacity: sa });
        S(gg, "rect", { x: sup.xl, y: sup.ys, width: sup.xr - sup.xl, height: sup.yb - sup.ys, fill: "liquid" });
        S(gg, "path", { d: `M${sup.xl} ${sup.yt} L${sup.xl} ${sup.yb} L${sup.xr} ${sup.yb} L${sup.xr} ${sup.yt}`, fill: "none", stroke: "ink", "stroke-width": 3.2, "stroke-linejoin": "round" }); }
      // 物体
      const oa = sub(a0, 0.25, 0.85);
      if (oa > 0){ const gg = S(g, "g", { opacity: oa });
        if (Pp.shape === "block") S(gg, "rect", { x: C[0] - BW, y: C[1] - BH, width: 2 * BW, height: 2 * BH, rx: 3, fill: "obj", stroke: "ink", "stroke-width": 2.6, transform: b.rot ? `rotate(${b.rot} ${C[0]} ${C[1]})` : null });
        else if (Pp.shape === "ball") S(gg, "circle", { cx: C[0], cy: C[1], r: BR, fill: "obj", stroke: "ink", "stroke-width": 2.6 });
        else S(gg, "circle", { cx: C[0], cy: C[1], r: 6, fill: "ink" });
        if (sup.kind === "water" && Pp.shape !== "point"){   // 浸在液体里的部分罩一层液体色
          const id = JY.uid("wc"), cp = S(S(gg, "defs", {}), "clipPath", { id }); S(cp, "rect", { x: sup.xl, y: sup.ys, width: sup.xr - sup.xl, height: sup.yb - sup.ys });
          if (Pp.shape === "block") S(gg, "rect", { x: C[0] - BW, y: C[1] - BH, width: 2 * BW, height: 2 * BH, rx: 3, fill: "liquid", opacity: 0.45, "clip-path": `url(#${id})` });
          else S(gg, "circle", { cx: C[0], cy: C[1], r: BR, fill: "liquid", opacity: 0.45, "clip-path": `url(#${id})` });
          S(gg, "line", { x1: sup.xl, y1: sup.ys, x2: sup.xr, y2: sup.ys, stroke: "main", "stroke-width": 2 }); }
        if (b.objLab) T(gg, b.objLab.c[0], b.objLab.c[1] + 20 * 0.35, fmt(Pp.label), { size: 20, anchor: "middle", weight: 600 }); }
      // 运动状态（右上角）
      if (b.mbox && a0 > 0){ const mb = b.mbox, gg = S(g, "g", { opacity: sub(a0, 0.5, 1) });
        T(gg, mb.x, mb.y, Pp.motion, { size: 22, anchor: "end", halo: false });
        if (mb.dir != null){ const d = [Math.cos(rad(mb.dir)), -Math.sin(rad(mb.dir))], c = mb.ar; arrow(gg, c[0] - d[0] * 20, c[1] - d[1] * 20, c[0] + d[0] * 20, c[1] + d[1] * 20, "aux", 3, { head: 11 }); } }
      // 力
      const a2 = A[2], n = fs.length;
      fs.forEach((f, i) => { const t = sub(a2, i / n, (i + 1) / n); if (t <= 0) return;
        const grow = easeOut(sub(t, 0, 0.7)), e = [f.s[0] + (f.tip[0] - f.s[0]) * grow, f.s[1] + (f.tip[1] - f.s[1]) * grow];
        if (grow > 0.02) arrow(g, f.s[0], f.s[1], e[0], e[1], f.color, 3.6, { head: 15 });
        const lo = sub(t, 0.6, 1); if (lo <= 0) return;
        const c = f.lab.c, x = f.anchor === "end" ? f.lab.r[2] - 2 : f.anchor === "start" ? f.lab.r[0] + 2 : c[0], y = c[1] + LS * 0.35;
        const full = P.showValues ? A[3] : 0;
        if (full < 1) T(g, x, y, f.t, { size: LS, anchor: f.anchor, fill: f.color, weight: 600, opacity: lo * (1 - full) });
        if (full > 0) T(g, x, y, f.text, { size: LS, anchor: f.anchor, fill: f.color, weight: 600, opacity: lo * full }); });
      // 作用点
      const a1 = A[1];
      if (a1 > 0){ JY.dot(g, C, { r: Pp.shape === "point" ? 6 : 5, color: Pp.shape === "point" ? "ink" : "key", opacity: Math.min(1, a1 * 2) }); if (s === 1) pulse(g, C, k, "key", 8); }
      // 下方的一句话
      const relT = w.rel.map(r => r.t).join("；");
      const lines = [
        [`${Pp.label ? "物体 " + fmt(Pp.label) + " " : { block: "物块", ball: "小球", point: "物体" }[Pp.shape]}${w.pos}${Pp.motion ? "，" + Pp.motion : ""}`.replace(/([\u4e00-\u9fa5]) (?=[\u4e00-\u9fa5])/g, "$1"), "ink"],
        [Pp.shape === "point" ? "各个力都从这一点画起" : "作用点：画在物体的重心上", "key"],
        [`共受 ${n} 个力：${fs.map(f => f.t).join("、")}`, "main"],
        [P.showValues ? (relT || fs.map(f => f.t + " = " + val(f)).join("，")) : (relT || "箭头越长，力越大"), "main"],
        [Pp.bal ? "合力为零：物体受平衡力" : P.showValues && Pp.sameUnit ? `合力约 ${num(Pp.net)} ${fs[0].unit}，方向${w.netDir}` : `合力不为零，方向${w.netDir}`, Pp.bal ? "ok" : "key"] ];
      lines.forEach(([t, col], i) => { const o = A[i] * (i < 4 ? 1 - A[i + 1] : 1); if (o > 0.01) bottomText(g, t, { fill: col, opacity: o }); });
    }
  };
  function bottomText(g, s, o){
    let t = T(g, 480, 562, s, { size: 24, anchor: "middle", weight: 600, fill: o.fill, opacity: o.opacity }), w = 0;
    try { w = t.getComputedTextLength(); } catch (e) {}
    if (w > 880){ t.remove(); T(g, 480, 562, s, { size: Math.max(16, Math.floor(24 * 880 / w)), anchor: "middle", weight: 600, fill: o.fill, opacity: o.opacity }); }
  }
})());
