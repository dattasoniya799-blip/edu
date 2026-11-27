/* 小立方块搭成的几何体的三视图：立体图（等轴测）→ 主视图 → 左视图 → 俯视图 → 长对正、高平齐、宽相等 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, lerp, num, geo, seg, poly, arrow, pulse } = JY;
  const CX = 0.70710678, CY = 0.40824829;
  const FILL = { top: 0.35, front: 1, left: 0.62 };
  const HL = { front: "keyS", left: "okS", top: "altS" };

  function build(P){
    const H = P.heights;
    let i0 = 3, i1 = -1, j0 = 3, j1 = -1;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (H[i][j] > 0){ i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
    const R = i1 - i0 + 1, C = j1 - j0 + 1;
    // h(X, Y)：X 从左到右，Y 从前到后（Y = 0 是最前排）
    const h = (X, Y) => X < 0 || X >= C || Y < 0 || Y >= R ? 0 : H[i1 - Y][j0 + X];
    const has = (X, Y, Z) => Z >= 0 && Z < h(X, Y);
    let Hm = 0, N = 0; for (let X = 0; X < C; X++) for (let Y = 0; Y < R; Y++){ Hm = Math.max(Hm, h(X, Y)); N += h(X, Y); }
    const mainH = Array.from({ length: C }, (_, X) => Math.max(...Array.from({ length: R }, (_, Y) => h(X, Y))));
    const leftH = Array.from({ length: R }, (_, c) => Math.max(...Array.from({ length: C }, (_, X) => h(X, R - 1 - c))));   // 左视图第 c 列（左边是后排）
    // 立体图（等轴测，从左前上方看：看得到前面、左面、上面）
    const wu = (C + R) * CX, hu = (C + R + 2 * Hm) * CY;
    const u = Math.min(250 / wu, 260 / hu, 70);
    const bx0 = -R * CX, by0 = -(C + R + 2 * Hm) * CY;              // 包围盒（u = 1，原点在 (0,0,0)）
    const ox = 252 - (bx0 + wu / 2) * u, oy = 305 - (by0 + hu / 2) * u;
    const Pj = (X, Y, Z) => [ox + (X - Y) * CX * u, oy - (X + Y + 2 * Z) * CY * u];
    const cubes = [];
    for (let X = 0; X < C; X++) for (let Y = 0; Y < R; Y++) for (let Z = 0; Z < h(X, Y); Z++) cubes.push({ X, Y, Z, d: -X - Y + Z });
    cubes.sort((a, b) => a.d - b.d || a.Z - b.Z);
    // 三个视图的位置
    const q = Math.min(60, 360 / (C + R), 384 / (Hm + R)), gx = 70, gy = 64;
    const bw = C * q + gx + R * q, bh = 32 + Hm * q + gy + R * q + 30;
    const Xm = 715 - bw / 2, Ym = 325 - bh / 2 + 32 + Hm * q, Xl = Xm + C * q + gx, Yt = Ym + gy;
    // 视线箭头：从远处沿着视线方向往里走，碰到图形轮廓就停
    const faces = c => [[[c.X, c.Y, c.Z + 1], [c.X + 1, c.Y, c.Z + 1], [c.X + 1, c.Y + 1, c.Z + 1], [c.X, c.Y + 1, c.Z + 1]],
      [[c.X, c.Y, c.Z], [c.X + 1, c.Y, c.Z], [c.X + 1, c.Y, c.Z + 1], [c.X, c.Y, c.Z + 1]],
      [[c.X, c.Y, c.Z], [c.X, c.Y + 1, c.Z], [c.X, c.Y + 1, c.Z + 1], [c.X, c.Y, c.Z + 1]]].map(f => f.map(p => Pj(...p)));
    const polys = cubes.flatMap(faces);
    const inPoly = (p, pg) => { let s = 0; for (let i = 0; i < pg.length; i++){ const a = pg[i], b = pg[(i + 1) % pg.length], c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); if (Math.abs(c) < 1e-9) continue; if (s === 0) s = Math.sign(c); else if (Math.sign(c) !== s) return false; } return true; };
    const hit = p => polys.some(pg => inPoly(p, pg));
    function ray(aim, dir){
      for (let t = 420; t >= 0; t -= 2){ const p = [aim[0] + dir[0] * t, aim[1] + dir[1] * t]; if (hit(p)){ const tip = [aim[0] + dir[0] * (t + 12), aim[1] + dir[1] * (t + 12)]; return { tip, start: geo.add(tip, geo.mul(dir, 62)) }; } }
      const tip = aim; return { tip, start: geo.add(tip, geo.mul(dir, 62)) };
    }
    const arrows = {
      front: ray(Pj(C / 2, R / 2, Hm / 2), [0.866, 0.5]),
      left: ray(Pj(C / 2, R / 2, Hm / 2), [-0.866, 0.5]),
      top: ray(Pj(C / 2, R / 2, Hm), [0, -1]) };
    return { H, R, C, h, has, Hm, N, mainH, leftH, u, Pj, cubes, q, gx, gy, Xm, Ym, Xl, Yt, arrows };
  }

  /* 在视图里“看得到”的面：前面看得到的前侧面、左面看得到的左侧面、上面看得到的顶面 */
  function seenFront(B, c){ for (let Y = 0; Y < c.Y; Y++) if (B.h(c.X, Y) > c.Z) return false; return true; }
  function seenLeft(B, c){ for (let X = 0; X < c.X; X++) if (B.h(X, c.Y) > c.Z) return false; return true; }
  const seenTop = (B, c) => c.Z === B.h(c.X, c.Y) - 1;

  const listTxt = a => a.join("、");
  const fmtRow = r => "[" + r.join(",") + "]";

  return {
    id: "math-view-three-views", subject: "数学", module: "视图与投影", title: "小立方块的三视图",
    desc: "给出 3×3 的格子里每一格摞的小立方块个数，画出立体图（等轴测），再依次画主视图、左视图、俯视图，最后说明“长对正、高平齐、宽相等”。由几何体画三视图、由俯视图上的数字想象几何体时用。",
    kps: ["简单组合体的三视图", "主视图、左视图、俯视图的画法", "长对正、高平齐、宽相等", "由俯视图及小正方体个数还原几何体"],
    params: [
      { key: "heights", label: "每格的块数", type: "json", desc: "3×3 数组，按俯视图摆放：第一行是最后面一排，最后一行是最前面一排，每行从左到右；每格是这一位置摞的小立方块个数（整数 0~3），如 [[1,2,1],[0,3,1],[1,1,0]]" } ],
    presets: [
      { name: "常见的 7 块组合", p: { heights: [[1, 0, 0], [2, 1, 0], [1, 1, 1]] } },
      { name: "台阶形", p: { heights: [[3, 2, 1], [2, 1, 0], [1, 0, 0]] } },
      { name: "前低后高", p: { heights: [[2, 3, 2], [0, 1, 0], [1, 0, 1]] } },
      { name: "L 形一排", p: { heights: [[0, 0, 0], [0, 0, 0], [3, 1, 1]] } },
      { name: "九格都摆满", p: { heights: [[3, 2, 3], [2, 1, 2], [1, 1, 1]] } },
      { name: "填错的例子（不是 3×3）", p: { heights: [[1, 2], [2, 1]] }, bad: true } ],
    validate(P){
      const H = P.heights;
      if (!Array.isArray(H) || H.length !== 3 || H.some(r => !Array.isArray(r) || r.length !== 3)) return "heights 必须是 3 行、每行 3 个数的数组，如 [[1,2,1],[0,3,1],[1,1,0]]。";
      for (const r of H) for (const v of r) if (!Number.isInteger(v) || v < 0 || v > 3) return `heights 里每格只能是 0~3 的整数（这一格有几块），现在有一格是 ${JSON.stringify(v)}。`;
      if (H.every(r => r.every(v => v === 0))) return "heights 全是 0，一个立方块也没有。请至少在一格里放 1 块。";
      return null;
    },
    stepNames: ["立体图", "主视图", "左视图", "俯视图", "三视图的关系"],
    dur: [2200, 1700, 1700, 1700, 1800],
    caption(P, s){
      const B = build(P);
      switch (s){
        case 0: return `这个几何体由 <b>${B.N} 个</b>同样大的小立方块搭成。俯视图上每格的块数，从后排到前排依次是 ${P.heights.map(fmtRow).join("、")}。`;
        case 1: return `<b>从正面看</b>得到主视图：每一列只看得到最高的那一摞，从左到右依次是 ${listTxt(B.mainH)} 层。`;
        case 2: return `<b>从左面看</b>得到左视图，画在主视图的右边。它的左边是后排、右边是前排，每排取最高的：${listTxt(B.leftH)} 层。`;
        case 3: return `<b>从上面看</b>得到俯视图，画在主视图的下面。凡是放了立方块的位置都看得到，共 ${B.cubes.filter(c => seenTop(B, c)).length} 个正方形。`;
        default: return `主视图与俯视图<b>长对正</b>，主视图与左视图<b>高平齐</b>，俯视图与左视图<b>宽相等</b>。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { Pj, q, Xm, Ym, Xl, Yt, C, R, Hm } = B;
      T(g, 24, 38, "小立方块的三视图", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      // 各视图在立体图上的高亮：本步出现，下一步淡去
      const hl = { front: a1 * (1 - a2), left: a2 * (1 - a3), top: a3 * (1 - a4) };

      // —— 立体图 ——
      const n = B.cubes.length, landed = new Set();
      const tOf = idx => ease(sub(a0, idx / n * 0.75, idx / n * 0.75 + 0.25));
      B.cubes.forEach((c, idx) => { if (tOf(idx) >= 1) landed.add(c.X + "," + c.Y + "," + c.Z); });
      const on = (X, Y, Z) => landed.has(X + "," + Y + "," + Z);
      B.cubes.forEach((c, idx) => {
        const t = tOf(idx); if (t <= 0) return;
        const dz = (1 - t) * 1.6, op = clamp(t * 2, 0, 1), P3 = (x, y, z) => Pj(x, y, z + dz);
        const fs = [];
        if (!on(c.X, c.Y, c.Z + 1)) fs.push(["top", [[c.X, c.Y, c.Z + 1], [c.X + 1, c.Y, c.Z + 1], [c.X + 1, c.Y + 1, c.Z + 1], [c.X, c.Y + 1, c.Z + 1]], seenTop(B, c)]);
        if (!on(c.X - 1, c.Y, c.Z)) fs.push(["left", [[c.X, c.Y, c.Z], [c.X, c.Y + 1, c.Z], [c.X, c.Y + 1, c.Z + 1], [c.X, c.Y, c.Z + 1]], seenLeft(B, c)]);
        if (!on(c.X, c.Y - 1, c.Z)) fs.push(["front", [[c.X, c.Y, c.Z], [c.X + 1, c.Y, c.Z], [c.X + 1, c.Y, c.Z + 1], [c.X, c.Y, c.Z + 1]], seenFront(B, c)]);
        const gg = S(g, "g", { opacity: op });
        fs.forEach(([kind, pts, seen]) => {
          const sp = pts.map(p => P3(...p));
          poly(gg, sp, { fill: "bg", stroke: "none" });
          poly(gg, sp, { fill: "mainS", stroke: "none", fillOpacity: FILL[kind] });
          if (seen && hl[kind] > 0) poly(gg, sp, { fill: HL[kind], stroke: "none", opacity: hl[kind] });
          poly(gg, sp, { stroke: "ink", width: 1.8 });
        });
      });

      // 视线箭头
      const arr = (key, a, col, label, lo) => {
        if (a <= 0) return; const A = B.arrows[key], t = ease(sub(a, 0, 0.35));
        arrow(g, A.start[0], A.start[1], lerp(A.start[0], A.tip[0], t), lerp(A.start[1], A.tip[1], t), col, 3.2, { opacity: a });
        T(g, A.start[0] + lo[0], A.start[1] + lo[1], label, { size: 19, anchor: "middle", fill: col, weight: 600, opacity: sub(a, 0.2, 0.45) });
      };
      arr("front", a1 * (1 - a4 * 0.6), "key", "从正面看", [8, 30]);
      arr("left", a2 * (1 - a4 * 0.6), "ok", "从左面看", [-8, 30]);
      arr("top", a3 * (1 - a4 * 0.6), "alt", "从上面看", [0, -12]);

      // —— 三个视图 ——
      const sq = (x, y, col, colS, op) => { S(g, "rect", { x, y, width: q, height: q, fill: colS, stroke: col, "stroke-width": 2.4, opacity: op }); };
      if (a1 > 0){
        const tt = sub(a1, 0.3, 1), tot = B.mainH.reduce((x, y) => x + y, 0); let cnt = 0;
        B.mainH.forEach((hh, X) => { for (let z = 0; z < hh; z++){ const o = clamp(tt * tot - cnt, 0, 1); cnt++; if (o > 0) sq(Xm + X * q, Ym - (z + 1) * q, "key", "keyS", o); } });
        T(g, Xm + C * q / 2, Ym - Hm * q - 14, "主视图", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: sub(a1, 0.6, 1) });
      }
      if (a2 > 0){
        const tt = sub(a2, 0.3, 1), tot = B.leftH.reduce((x, y) => x + y, 0); let cnt = 0;
        B.leftH.forEach((hh, c) => { for (let z = 0; z < hh; z++){ const o = clamp(tt * tot - cnt, 0, 1); cnt++; if (o > 0) sq(Xl + c * q, Ym - (z + 1) * q, "ok", "okS", o); } });
        T(g, Xl + R * q / 2, Ym - Hm * q - 14, "左视图", { size: 20, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a2, 0.6, 1) });
      }
      if (a3 > 0){
        const tt = sub(a3, 0.3, 1), cells = [];
        for (let Y = R - 1; Y >= 0; Y--) for (let X = 0; X < C; X++) if (B.h(X, Y) > 0) cells.push([X, Y]);
        cells.forEach(([X, Y], idx) => { const o = clamp(tt * cells.length - idx, 0, 1); if (o > 0) sq(Xm + X * q, Yt + (R - 1 - Y) * q, "alt", "altS", o); });
        T(g, Xm + C * q / 2, Yt + R * q + 28, "俯视图", { size: 20, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a3, 0.6, 1) });
      }

      // —— 长对正、高平齐、宽相等 ——
      if (a4 > 0){
        const d = { color: "aux", width: 2, dash: "6 5" }, p1 = ease(sub(a4, 0, 0.4)), p2 = ease(sub(a4, 0.25, 0.65)), p3 = ease(sub(a4, 0.45, 0.9));
        const occ = (X, r) => B.h(X, R - 1 - r) > 0;                         // 俯视图第 r 行（从上数）第 X 列有没有
        const firstR = X => { for (let r = 0; r < R; r++) if (occ(X, r)) return r; return 0; };
        const lastX = r => { for (let X = C - 1; X >= 0; X--) if (occ(X, r)) return X; return C - 1; };
        // 长对正：主视图左右两边竖直向下，对到俯视图同一列
        seg(g, [Xm, Ym], [Xm, Yt + firstR(0) * q], { ...d, progress: p1 });
        seg(g, [Xm + C * q, Ym], [Xm + C * q, Yt + firstR(C - 1) * q], { ...d, progress: p1 });
        T(g, Xm + C * q / 2, Ym + B.gy / 2 + 6, "长对正", { size: 18, anchor: "middle", fill: "key", weight: 600, opacity: sub(a4, 0.25, 0.45) });
        // 高平齐：最高处、底面各一条水平线
        const mTop = B.mainH.lastIndexOf(Hm), lTop = B.leftH.indexOf(Hm);
        seg(g, [Xm + (mTop + 1) * q, Ym - Hm * q], [Xl + lTop * q, Ym - Hm * q], { ...d, progress: p2 });
        seg(g, [Xm + C * q, Ym], [Xl, Ym], { ...d, progress: p2 });
        T(g, Xm + C * q + B.gx / 2, Ym - Hm * q / 2 + 6, "高平齐", { size: 18, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a4, 0.5, 0.7) });
        // 宽相等：俯视图的前后两边经过 45° 线转到左视图
        const e0 = [Xl, Yt], e1 = [Xl + R * q, Yt + R * q];
        seg(g, e0, e1, { ...d, progress: p3 });
        seg(g, [Xm + (lastX(0) + 1) * q, Yt], e0, { ...d, progress: p3 }); seg(g, [Xm + (lastX(R - 1) + 1) * q, Yt + R * q], e1, { ...d, progress: p3 });
        seg(g, e0, [Xl, Ym], { ...d, progress: p3 }); seg(g, e1, [Xl + R * q, Ym], { ...d, progress: p3 });
        T(g, (Xm + C * q + Xl + R * q / 2) / 2, Yt + R * q / 2 + 6, "宽相等", { size: 18, anchor: "middle", fill: "alt", weight: 600, opacity: sub(a4, 0.75, 0.95) });
      }
    }
  };
})());
