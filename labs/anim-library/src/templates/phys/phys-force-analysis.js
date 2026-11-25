/* 受力分析 —— 六种常见情景：按“研究对象 → 重力 → 弹力 → 摩擦力 → 平衡关系”分步画受力示意图。
 * 所有力都从重心画出，箭头长短与力的大小成比例；标注位置自动避让。 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, lerp, vis, sub, num, pulse } = JY;
  const HW = 22, HH = 15, BR = 18, LMAX = 192;          // 方块半宽、半高；小球半径；最大的力画多长
  const LS = 21;                                         // 力的标注字号
  const SCENES = ["ground", "pull", "incline", "hang", "wall", "fall"];
  const SNAMES = ["水平面上静止", "水平面上被匀速拉动", "斜面上静止", "悬挂静止", "被压在竖直墙上静止", "竖直匀速下落"];
  const STATE = { ground: "静止", pull: "向右匀速直线运动", incline: "静止", hang: "静止", wall: "静止", fall: "向下匀速直线运动" };
  const rad = d => d * Math.PI / 180;

  /* ---------- 文字宽度估计（用于标注避让） ---------- */
  const cw = c => /[⺀-￿]/.test(c) ? 1 : /[A-Z]/.test(c) ? 0.68 : /[a-z]/.test(c) ? 0.5 : /[0-9]/.test(c) ? 0.55 : c === " " ? 0.27 : 0.55;
  function estW(s, size){ const re = /`([^`]*)`|_\{([^}]*)\}|\^\{([^}]*)\}|([^`_^]+|[_^])/g; let w = 0, m;
    while ((m = re.exec(s))){ const t = m[1] != null ? m[1] : m[2] != null ? m[2] : m[3] != null ? m[3] : m[4], f = m[2] != null || m[3] != null ? 0.68 : 1; for (const c of t) w += size * f * cw(c); }
    return w * 1.04 + 4; }
  /* 线段 ab 是否穿过矩形 r=[x0,y0,x1,y1] */
  function segHit(a, b, r){
    const dx = b[0] - a[0], dy = b[1] - a[1]; let t0 = 0, t1 = 1;
    const clip = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const t = q / p; if (p < 0){ if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } return true; };
    return clip(-dx, a[0] - r[0]) && clip(dx, r[2] - a[0]) && clip(-dy, a[1] - r[1]) && clip(dy, r[3] - a[1]);
  }
  const boxHit = (a, b, m = 0) => a[0] < b[2] + m && a[2] > b[0] - m && a[1] < b[3] + m && a[3] > b[1] - m;

  /* ---------- 由参数算出：物体位置、环境、各个力、标注位置 ---------- */
  function build(P){
    const sc = P.scene, G = P.G, F = P.F == null ? 0 : P.F, th = P.angle == null ? 30 : P.angle;
    let C, rot = 0, env = [], extra = {};
    if (sc === "ground" || sc === "pull"){ C = [430, 282]; env.push({ kind: "ground", y: C[1] + HH, x0: 170, x1: 720 });
      if (sc === "pull") env.push({ kind: "rope", a: [C[0] + HW, C[1]], b: [800, C[1]] }); }
    else if (sc === "hang"){ C = [480, 300]; env.push({ kind: "ceiling", y: 70, x0: 380, x1: 580 }, { kind: "rope", a: [C[0], 70], b: [C[0], C[1] - HH] }); }
    else if (sc === "wall"){ C = [470, 290]; env.push({ kind: "wall", x: C[0] + HW, y0: 96, y1: 486 }); }
    else if (sc === "fall"){ C = [480, 290]; }
    else {                                                    // 斜面：向右上方升起
      const t = Math.tan(rad(th)), B0 = [470, 302], base = 458;
      let xA = B0[0] - (base - B0[1]) / t, xR = Math.min(820, B0[0] + (B0[1] - 84) / t);
      const yAt = x => B0[1] - (x - B0[0]) * t;
      const pts = xA >= 50 ? [[xA, base]] : [[50, base], [50, yAt(50)]];
      pts.push([xR, yAt(xR)], [xR, base]);
      const nrm = [-Math.sin(rad(th)), -Math.cos(rad(th))];
      C = [B0[0] + nrm[0] * HH, B0[1] + nrm[1] * HH]; rot = -th;
      env.push({ kind: "slope", pts, a: xA >= 50 ? [xA, base] : [50, yAt(50)], b: [xR, yAt(xR)] });
      extra = { nrm, up: [Math.cos(rad(th)), -Math.sin(rad(th))] };
    }
    // 力：{ name(舞台写法), h(字幕写法), size, d(屏幕单位向量), color, step(第几步出现), val(是否写数值) }
    const fs = [], down = [0, 1], upv = [0, -1];
    fs.push({ id: "G", name: "`G`", size: G, d: down, color: "key", step: 1, val: true });
    if (sc === "ground") fs.push({ id: "N", name: "`F`_{支}", size: G, d: upv, color: "ok", step: 2, val: true });
    if (sc === "pull") fs.push({ id: "N", name: "`F`_{支}", size: G, d: upv, color: "ok", step: 2, val: true }, { id: "F", name: "`F`", size: F, d: [1, 0], color: "main", step: 2, val: true },
      { id: "f", name: "`f`", size: F, d: [-1, 0], color: "alt", step: 3, val: true });
    if (sc === "incline") fs.push({ id: "N", name: "`F`_{支}", size: G * Math.cos(rad(th)), d: extra.nrm, color: "ok", step: 2, val: false },
      { id: "f", name: "`f`", size: G * Math.sin(rad(th)), d: extra.up, color: "alt", step: 3, val: false });
    if (sc === "hang") fs.push({ id: "T", name: "`F`_{拉}", size: G, d: upv, color: "main", step: 2, val: true });
    if (sc === "wall") fs.push({ id: "F", name: "`F`", size: F, d: [1, 0], color: "main", step: 2, val: true }, { id: "N", name: "`F`_{支}", size: F, d: [-1, 0], color: "ok", step: 2, val: true },
      { id: "f", name: "`f`", size: G, d: upv, color: "alt", step: 3, val: true });
    if (sc === "fall") fs.push({ id: "f", name: "`f`", size: G, d: upv, color: "alt", step: 3, val: true });
    const max = Math.max(...fs.map(f => f.size));
    fs.forEach(f => { f.L = f.size / max * LMAX; f.tip = [C[0] + f.d[0] * f.L, C[1] + f.d[1] * f.L]; f.text = f.name + (f.val ? " = " + num(f.size) + " N" : ""); });
    // 同一直线上方向相反的两个力（如 F 与 f）没问题；方向相同的力本模板里不会出现
    // 物体占的范围
    const body = sc === "fall" ? [C[0] - BR, C[1] - BR, C[0] + BR, C[1] + BR] : (() => { const c = Math.cos(rad(rot)), s = Math.sin(rad(rot));
      const xs = [-HW, HW].flatMap(x => [-HH, HH].map(y => C[0] + x * c - y * s)), ys = [-HW, HW].flatMap(x => [-HH, HH].map(y => C[1] + x * s + y * c));
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; })();
    // 障碍：环境里的线
    const segs = [];
    env.forEach(e => {
      if (e.kind === "ground") segs.push([[e.x0, e.y], [e.x1, e.y]], [[e.x0, e.y + 12], [e.x1, e.y + 12]]);
      if (e.kind === "ceiling") segs.push([[e.x0, e.y], [e.x1, e.y]], [[e.x0, e.y - 12], [e.x1, e.y - 12]]);
      if (e.kind === "rope") segs.push([e.a, e.b]);
      if (e.kind === "wall") segs.push([[e.x, e.y0], [e.x, e.y1]], [[e.x + 16, e.y0], [e.x + 16, e.y1]]);
      if (e.kind === "slope") for (let i = 0; i < e.pts.length; i++) segs.push([e.pts[i], e.pts[(i + 1) % e.pts.length]]);
    });
    fs.forEach(f => segs.push([C, f.tip]));
    // 标注位置
    const placed = [[20, 10, 470, 50], [700, 10, 940, 50]];          // 标题、右上角状态
    const bounds = [24, 14, 936, 508];
    fs.forEach(f => {
      const w = estW(f.text, LS), h = LS * 1.15, d = f.d, p = [-d[1], d[0]];
      const along = 10 + Math.abs(d[0]) * w / 2 + Math.abs(d[1]) * h / 2, side = 10 + Math.abs(p[0]) * w / 2 + Math.abs(p[1]) * h / 2;
      const cands = [
        [f.tip[0] + d[0] * along, f.tip[1] + d[1] * along],
        [f.tip[0] - d[0] * 14 + p[0] * side, f.tip[1] - d[1] * 14 + p[1] * side],
        [f.tip[0] - d[0] * 14 - p[0] * side, f.tip[1] - d[1] * 14 - p[1] * side],
        [f.tip[0] + d[0] * (along + 18) + p[0] * side * 0.8, f.tip[1] + d[1] * (along + 18) + p[1] * side * 0.8],
        [f.tip[0] + d[0] * (along + 18) - p[0] * side * 0.8, f.tip[1] + d[1] * (along + 18) - p[1] * side * 0.8],
        [C[0] + d[0] * f.L * 0.55 + p[0] * side, C[1] + d[1] * f.L * 0.55 + p[1] * side],
        [C[0] + d[0] * f.L * 0.55 - p[0] * side, C[1] + d[1] * f.L * 0.55 - p[1] * side] ];
      let best = null;
      cands.forEach((c, i) => {
        const b = [c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2];
        let sc2 = i * 2;
        if (b[0] < bounds[0] || b[1] < bounds[1] || b[2] > bounds[2] || b[3] > bounds[3]) sc2 += 2000;
        placed.forEach(q => { if (boxHit(b, q, 5)) sc2 += 600; });
        if (boxHit(b, body, 5)) sc2 += 400;
        segs.forEach(sg => { if (segHit(sg[0], sg[1], [b[0] - 3, b[1] - 3, b[2] + 3, b[3] + 3])) sc2 += 150; });
        if (!best || sc2 < best.s) best = { s: sc2, c, b };
      });
      f.lab = best.c; placed.push(best.b);
    });
    return { sc, G, F, th, C, rot, env, fs, body, extra };
  }

  /* ---------- 画环境 ---------- */
  function hatch(g, x0, y0, x1, y1, dx, dy, op){
    const gg = S(g, "g", { opacity: op });
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 14));
    for (let i = 0; i <= n; i++){ const x = lerp(x0, x1, i / n), y = lerp(y0, y1, i / n); S(gg, "line", { x1: x, y1: y, x2: x + dx, y2: y + dy, stroke: "aux", "stroke-width": 1.6 }); }
  }
  function drawEnv(g, B, op){
    B.env.forEach(e => {
      if (e.kind === "ground"){ S(g, "line", { x1: e.x0, y1: e.y, x2: e.x1, y2: e.y, stroke: "ink", "stroke-width": 2.6, opacity: op }); hatch(g, e.x0 + 6, e.y, e.x1 - 6, e.y, -10, 12, op); }
      if (e.kind === "ceiling"){ S(g, "line", { x1: e.x0, y1: e.y, x2: e.x1, y2: e.y, stroke: "ink", "stroke-width": 2.6, opacity: op }); hatch(g, e.x0 + 6, e.y, e.x1 - 6, e.y, 10, -12, op); }
      if (e.kind === "rope") S(g, "line", { x1: e.a[0], y1: e.a[1], x2: e.b[0], y2: e.b[1], stroke: "ink", "stroke-width": 1.8, opacity: op });
      if (e.kind === "wall"){ S(g, "line", { x1: e.x, y1: e.y0, x2: e.x, y2: e.y1, stroke: "ink", "stroke-width": 2.6, opacity: op }); hatch(g, e.x, e.y0 + 6, e.x, e.y1 - 6, 14, -10, op); }
      if (e.kind === "slope") JY.poly(g, e.pts, { fill: "soft", stroke: "ink", width: 2.6, opacity: op });
    });
    if (B.sc === "pull"){ const e = B.env[1]; S(g, "circle", { cx: e.b[0] + 8, cy: e.b[1], r: 9, fill: "soft", stroke: "ink", "stroke-width": 2, opacity: op }); T(g, e.b[0] + 22, e.b[1] + 7, "手", { size: 18, fill: "aux", opacity: op }); }
    if (B.sc === "wall"){ T(g, B.C[0] + HW + 24, 120, "墙", { size: 18, fill: "aux", opacity: op }); }
  }
  function drawBody(g, B, col){
    if (B.sc === "fall") S(g, "circle", { cx: B.C[0], cy: B.C[1], r: BR, fill: "obj", stroke: col, "stroke-width": 2.6 });
    else S(g, "rect", { x: B.C[0] - HW, y: B.C[1] - HH, width: 2 * HW, height: 2 * HH, rx: 3, fill: "obj", stroke: col, "stroke-width": 2.6, transform: B.rot ? `rotate(${B.rot} ${B.C[0]} ${B.C[1]})` : null });
  }

  /* ---------- 文字 ---------- */
  const fH = { G: "<i>G</i>", N: "<i>F</i><sub>支</sub>", F: "<i>F</i>", f: "<i>f</i>", T: "<i>F</i><sub>拉</sub>" };
  function notes(B){   // 每步舞台下方的一句话（第 5 步是关系式，单独处理）
    const sc = B.sc;
    return [
      "研究对象：这个物体（只画它受到的力）",
      "重力：竖直向下，作用在重心",
      { ground: "支持力：垂直于地面向上", pull: "支持力竖直向上；拉力沿绳子水平向右", incline: "支持力：垂直于斜面向上", hang: "拉力：沿绳子竖直向上",
        wall: "压力 `F` 垂直墙面；墙的支持力垂直墙面向左", fall: "不与其他物体接触，不受弹力" }[sc],
      { ground: "没有相对运动趋势，不受摩擦力", pull: "滑动摩擦力：与相对运动方向相反", incline: "有下滑趋势，静摩擦力沿斜面向上", hang: "没有相对运动趋势，不受摩擦力",
        wall: "有下滑趋势，静摩擦力竖直向上", fall: "空气阻力：与运动方向相反" }[sc] ];
  }
  function equations(B){
    const G = num(B.G), F = num(B.F);
    return { ground: ["物体静止，受力平衡", "`F`_{支} = `G` = " + G + " N"],
      pull: ["竖直方向：`F`_{支} = `G` = " + G + " N", "水平方向：`f` = `F` = " + F + " N"],
      incline: ["物体静止，三个力平衡", "`F`_{支} 和 `f` 的合力与 `G` 大小相等、方向相反"],
      hang: ["物体静止，二力平衡", "`F`_{拉} = `G` = " + G + " N"],
      wall: ["竖直方向：`f` = `G` = " + G + " N", "水平方向：`F`_{支} = `F` = " + F + " N"],
      fall: ["匀速直线运动，二力平衡", "`f` = `G` = " + G + " N"] }[B.sc];
  }

  return {
    id: "phys-force-analysis", subject: "物理", module: "运动和力", title: "受力分析",
    desc: "六种常见情景（水平面静止、被匀速拉动、斜面上静止、悬挂、压在墙上、匀速下落）的受力分析：按重力、弹力、摩擦力的顺序从重心画力，箭头长短按大小，最后由平衡列关系式求各力。",
    kps: ["受力分析", "力的示意图", "二力平衡的应用", "摩擦力的方向", "平衡状态求力的大小"],
    params: [
      { key: "scene", label: "情景", values: SCENES, names: SNAMES },
      { key: "G", label: "物重 G", min: 1, max: 200, step: 1, unit: "N" },
      { key: "F", label: "拉力或压力 F（拉动、压墙时用）", min: 1, max: 200, step: 1, unit: "N", optional: true },
      { key: "angle", label: "斜面倾角（斜面时用）", min: 15, max: 45, step: 5, unit: "°", optional: true } ],
    presets: [
      { name: "水平面上被匀速拉动", p: { scene: "pull", G: 30, F: 10 } },
      { name: "水平面上静止", p: { scene: "ground", G: 20 } },
      { name: "斜面上静止", p: { scene: "incline", G: 20, angle: 30 } },
      { name: "悬挂静止", p: { scene: "hang", G: 8 } },
      { name: "被压在竖直墙上静止", p: { scene: "wall", G: 10, F: 30 } },
      { name: "竖直匀速下落", p: { scene: "fall", G: 5 } },
      { name: "填错的例子（拉动时没给拉力）", p: { scene: "pull", G: 50 }, bad: true } ],
    validate(P){
      const need = P.scene === "pull" || P.scene === "wall";
      if (need && P.F == null) return P.scene === "pull" ? "“水平面上被匀速拉动”需要给拉力 F（单位 N），如 \"F\": 10。" : "“被压在竖直墙上”需要给水平压力 F（单位 N），如 \"F\": 30。";
      if (need){ const r = Math.max(P.G, P.F) / Math.min(P.G, P.F);
        if (r > 5) return `G = ${num(P.G)} N 与 F = ${num(P.F)} N 相差 ${num(r, 1)} 倍，按比例画时小的那个力短得看不清。请让两者相差不超过 5 倍。`; }
      return null;
    },
    stepNames: ["研究对象", "画重力", "画弹力", "摩擦力（阻力）", "列平衡关系"],
    dur: [1300, 1300, 1600, 1500, 1500],
    caption(P, s){
      const B = build(P), G = num(B.G), F = num(B.F), sc = B.sc;
      const ctx = { ground: `重 ${G} N 的物体静止在水平地面上`, pull: `重 ${G} N 的物体在 ${F} N 的水平拉力作用下向右匀速运动`, incline: `重 ${G} N 的物体静止在倾角 ${num(B.th)}° 的斜面上`,
        hang: `重 ${G} N 的物体用细绳悬挂着，静止`, wall: `用 ${F} N 的水平力把重 ${G} N 的物体压在竖直墙上，物体静止`, fall: `重 ${G} N 的物体竖直向下做匀速直线运动` }[sc];
      switch (s){
        case 0: return `${ctx}。研究对象是这个物体，只画它<b>受到</b>的力，都从重心画起。`;
        case 1: return `地球附近的物体都受<b>重力</b>：${fH.G} = ${G} N，方向<b>竖直向下</b>。`;
        case 2: return { ground: `物体压着地面，地面对它有<b>支持力</b> ${fH.N}，方向垂直于地面向上。`,
          pull: `地面对物体有<b>支持力</b> ${fH.N}，竖直向上；绳子对物体有<b>拉力</b> ${fH.F} = ${F} N，水平向右。`,
          incline: `斜面对物体有<b>支持力</b> ${fH.N}，方向<b>垂直于斜面向上</b>，不是竖直向上。`,
          hang: `细绳对物体有<b>拉力</b> ${fH.T}，方向沿绳子竖直向上。`,
          wall: `手对物体有水平<b>压力</b> ${fH.F} = ${F} N；墙对物体有<b>支持力</b> ${fH.N}，垂直墙面向左。`,
          fall: `物体不与其他物体接触，<b>不受弹力</b>。` }[sc];
        case 3: return { ground: `物体静止，相对地面没有运动的趋势，<b>不受摩擦力</b>。`,
          pull: `物体向右滑动，受到<b>滑动摩擦力</b> ${fH.f}，方向与相对运动方向相反，水平向左。`,
          incline: `物体有沿斜面下滑的趋势，受到<b>静摩擦力</b> ${fH.f}，方向沿斜面向上。`,
          hang: `物体与绳子之间没有相对运动的趋势，<b>不受摩擦力</b>。`,
          wall: `物体有向下滑的趋势，墙对它有<b>静摩擦力</b> ${fH.f}，方向竖直向上。`,
          fall: `空气对下落的物体有<b>阻力</b> ${fH.f}，方向与运动方向相反，竖直向上。` }[sc];
        default: return { ground: `物体静止，受力平衡：<b>${fH.N} = ${fH.G} = ${G} N</b>。`,
          pull: `匀速直线运动，受力平衡：竖直方向 <b>${fH.N} = ${fH.G} = ${G} N</b>，水平方向 <b>${fH.f} = ${fH.F} = ${F} N</b>。`,
          incline: `物体静止，三个力平衡：${fH.N} 和 ${fH.f} 的合力与 ${fH.G} 大小相等、方向相反，所以 ${fH.N}、${fH.f} 都小于 ${fH.G}。`,
          hang: `物体静止，二力平衡：<b>${fH.T} = ${fH.G} = ${G} N</b>。`,
          wall: `物体静止：竖直方向 <b>${fH.f} = ${fH.G} = ${G} N</b>（与压力无关），水平方向 <b>${fH.N} = ${fH.F} = ${F} N</b>。`,
          fall: `匀速直线运动，二力平衡：<b>${fH.f} = ${fH.G} = ${G} N</b>。` }[sc];
      }
    },
    draw(g, P, s, k){
      const B = build(P), a0 = vis(s, k, 0);
      T(g, 24, 38, "受力分析：" + SNAMES[SCENES.indexOf(B.sc)], { size: 27, fill: "main", weight: 600, halo: false });
      T(g, 936, 38, "状态：" + STATE[B.sc], { size: 20, anchor: "end", fill: "aux", weight: 600, halo: false });
      drawEnv(g, B, 1);
      drawBody(g, B, s === 0 ? "key" : "ink");
      if (s === 0){
        const r = B.sc === "fall" ? BR + 12 : Math.hypot(HW, HH) + 12;
        S(g, "circle", { cx: B.C[0], cy: B.C[1], r, fill: "none", stroke: "key", "stroke-width": 2.2, "stroke-dasharray": "7 6", opacity: sub(k, 0.2, 0.7) });
        pulse(g, B.C, sub(k, 0.5, 1), "key", 10);
      }
      if (B.sc === "fall"){                      // 运动方向（不是力）
        const x = B.C[0] - 120;
        S(g, "line", { x1: x, y1: B.C[1] - 50, x2: x, y2: B.C[1] + 30, stroke: "aux", "stroke-width": 2, "stroke-dasharray": "6 5" });
        arrow(g, x, B.C[1] + 20, x, B.C[1] + 46, "aux", 2, { head: 10 });
        T(g, x - 10, B.C[1] + 4, "运动方向", { size: 17, anchor: "end", fill: "aux" });
      }
      // 力
      B.fs.forEach(f => {
        const a = vis(s, k, f.step); if (a <= 0) return;
        const t = easeOut(sub(a, 0, 0.6)), tip = [lerp(B.C[0], f.tip[0], t), lerp(B.C[1], f.tip[1], t)];
        arrow(g, B.C[0], B.C[1], tip[0], tip[1], f.color, 3.6);
        T(g, f.lab[0], f.lab[1] + LS * 0.35, f.text, { size: LS, anchor: "middle", fill: f.color, weight: 600, opacity: sub(a, 0.5, 1) });
      });
      dot(g, B);
      // 下方的说明 / 关系式
      const ns = notes(B);
      for (let i = 0; i < 4; i++){
        const a = vis(s, k, i), nx = vis(s, k, i + 1); if (a <= 0 || nx >= 1) continue;
        T(g, 480, 556, ns[i], { size: 22, anchor: "middle", fill: i === 0 ? "key" : "ink", opacity: sub(a, 0.3, 0.8) * (1 - nx) });
      }
      const a4 = vis(s, k, 4);
      if (a4 > 0){
        const eq = equations(B);
        T(g, 480, 540, eq[0], { size: 23, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0.2, 0.6) });
        T(g, 480, 578, eq[1], { size: 23, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0.5, 1) });
      }
    }
  };
  function dot(g, B){ S(g, "circle", { cx: B.C[0], cy: B.C[1], r: 4.2, fill: "ink" }); }
})());
