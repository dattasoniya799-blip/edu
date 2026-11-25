/* 正方体的展开图（11 种）：展开图 → 编号 → 折成正方体 → 相对面 → 找规律 */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, lerp, num, geo, poly, seg, pulse } = JY;
  // 11 种展开图，每格 [行, 列]（行从上往下数）
  const NETS = [
    [[0, 1], [1, 0], [1, 1], [1, 2], [1, 3], [2, 1]],
    [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 0]],
    [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 1]],
    [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 2]],
    [[0, 0], [1, 0], [1, 1], [1, 2], [1, 3], [2, 3]],
    [[0, 1], [1, 0], [1, 1], [1, 2], [1, 3], [2, 2]],
    [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3], [2, 1]],
    [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3], [2, 2]],
    [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3], [2, 3]],
    [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2], [2, 3]],
    [[0, 0], [0, 1], [0, 2], [1, 2], [1, 3], [1, 4]] ];
  const TYPE = n => n <= 6 ? "1-4-1" : n <= 9 ? "2-3-1" : n === 10 ? "2-2-2" : "3-3";
  const PAIRC = [["key", "keyS"], ["ok", "okS"], ["alt", "altS"]];
  const EL1 = geo.rad(36), AZ1 = geo.rad(-28);

  const cache = {};
  function build(P){
    const id = P.net; if (cache[id]) return cache[id];
    const cells = NETS[id - 1], n = 6, rows = Math.max(...cells.map(c => c[0])) + 1, cols = Math.max(...cells.map(c => c[1])) + 1;
    const adj = i => cells.map((_, j) => j).filter(j => Math.abs(cells[i][0] - cells[j][0]) + Math.abs(cells[i][1] - cells[j][1]) === 1);
    const deg = cells.map((_, i) => adj(i).length), base = deg.indexOf(Math.max(...deg));
    const par = Array(n).fill(-2), depth = Array(n).fill(0); par[base] = -1; const qu = [base];
    while (qu.length){ const i = qu.shift(); for (const j of adj(i)) if (par[j] === -2){ par[j] = i; depth[j] = depth[i] + 1; qu.push(j); } }
    const maxD = Math.max(...depth);
    // 折痕：与父面共用的那条边。nrm 是从折痕指向本面的平面方向
    const hinge = cells.map(([r, c], i) => { if (par[i] < 0) return null; const [pr, pc] = cells[par[i]];
      if (r === pr){ const x = Math.max(c, pc); return { P: [x, -r - 1, 0], e: [0, 1, 0], nrm: [c > pc ? 1 : -1, 0, 0] }; }
      const y = r > pr ? -r : -pr; return { P: [c, y, 0], e: [1, 0, 0], nrm: [0, r > pr ? -1 : 1, 0] }; });
    // 向下折（−z），这样正方体在纸面下方，纸面朝上的一侧就是正方体的外表面
    const rot = (i, v, th) => { const h = hinge[i], d = [v[0] - h.P[0], v[1] - h.P[1], v[2] - h.P[2]];
      const de = d[0] * h.e[0] + d[1] * h.e[1], dn = d[0] * h.nrm[0] + d[1] * h.nrm[1], dz = d[2];
      const nn = dn * Math.cos(th) + dz * Math.sin(th), zz = -dn * Math.sin(th) + dz * Math.cos(th);
      return [h.P[0] + h.e[0] * de + h.nrm[0] * nn, h.P[1] + h.e[1] * de + h.nrm[1] * nn, zz]; };
    const place = (i, v, ang) => { while (par[i] >= 0){ v = rot(i, v, ang[i]); i = par[i]; } return v; };
    const corners = ([r, c]) => [[c, -r, 0], [c + 1, -r, 0], [c + 1, -r - 1, 0], [c, -r - 1, 0]];
    const faces = ang => cells.map((cell, i) => { const cs = corners(cell).map(v => place(i, v, ang)), ce = place(i, [cell[1] + 0.5, -cell[0] - 0.5, 0], ang), up = place(i, [cell[1] + 0.5, -cell[0] - 0.5, 1], ang);
      return { i, cs, ce, nm: [up[0] - ce[0], up[1] - ce[1], up[2] - ce[2]] }; });
    const angAt = t => cells.map((_, i) => par[i] < 0 ? 0 : Math.PI / 2 * ease(sub(t, (depth[i] - 1) / maxD * 0.35, (depth[i] - 1) / maxD * 0.35 + 0.65)));
    const fin = faces(cells.map(() => Math.PI / 2));
    // 相对面：外法向相反
    const pairs = [], used = new Set();
    for (let i = 0; i < n; i++){ if (used.has(i)) continue; for (let j = i + 1; j < n; j++){ if (used.has(j)) continue;
      const a = fin[i].nm, b = fin[j].nm; if (Math.abs(a[0] + b[0]) + Math.abs(a[1] + b[1]) + Math.abs(a[2] + b[2]) < 1e-6){ pairs.push([i, j]); used.add(i); used.add(j); break; } } }
    const pairOf = Array(n); pairs.forEach((p, k) => { pairOf[p[0]] = k; pairOf[p[1]] = k; });
    const kind = ([i, j]) => { const [a, b] = [cells[i], cells[j]]; return (a[0] === b[0] && Math.abs(a[1] - b[1]) === 2) || (a[1] === b[1] && Math.abs(a[0] - b[0]) === 2) ? "隔一个" : "Z 字两端"; };
    // 左边：平铺的展开图
    const s = Math.min(390 / cols, 330 / rows, 92), nx = 245 - cols * s / 2, ny = 290 - rows * s / 2;
    const cellXY = ([r, c]) => [nx + c * s, ny + r * s];
    // 右边：折叠的副本。相机从正上方慢慢转到斜上方，看的中心从展开图中心移到正方体中心
    const netC = [cols / 2, -rows / 2, 0], bc = cells[base], cubeC = [bc[1] + 0.5, -bc[0] - 0.5, -0.5];
    const cam = t => { const e = ease(t); return { tg: netC.map((v, k) => lerp(v, cubeC[k], e)), el: lerp(Math.PI / 2, EL1, e), az: lerp(0, AZ1, e) }; };
    const proj = (v, cm, sc, C) => { const x = v[0] - cm.tg[0], y = v[1] - cm.tg[1], z = v[2] - cm.tg[2], ca = Math.cos(cm.az), sa = Math.sin(cm.az);
      const x1 = x * ca - y * sa, y1 = x * sa + y * ca; return [C[0] + x1 * sc, C[1] - (y1 * Math.sin(cm.el) + z * Math.cos(cm.el)) * sc]; };
    const dep = (v, cm) => { const ca = Math.cos(cm.az), sa = Math.sin(cm.az), y1 = v[0] * sa + v[1] * ca; return -y1 * Math.cos(cm.el) + v[2] * Math.sin(cm.el); };
    // 右边副本的大小：平铺时与左边一样大，折好后放大；检查全过程不出界
    const C0 = [245, 290], C1 = [705, 300];
    let s1 = 170; const fitsAll = () => { for (let k = 0; k <= 20; k++){ const t = k / 20, cm = cam(t), sc = lerp(s, s1, Math.pow(ease(t), 3)), fs = faces(angAt(t));
      for (const f of fs) for (const v of f.cs){ const p = proj(v, cm, sc, C1); if (p[0] < 490 || p[0] > 930 || p[1] < 80 || p[1] > 500) return false; } } return true; };
    while (s1 > s && !fitsAll()) s1 -= 4;
    return (cache[id] = { cells, rows, cols, base, par, depth, faces, angAt, fin, pairs, pairOf, kind, s, cellXY, cam, proj, dep, C0, C1, s1 });
  }

  /* 画（展开中/折好的）立体副本 */
  function drawFolded(g, B, t, slide, colorK, showNum){
    const cm = B.cam(t), sc = lerp(B.s, B.s1, Math.pow(ease(t), 3)), C = geo.lerp(B.C0, B.C1, ease(slide));
    const fs = B.faces(B.angAt(t)).map(f => ({ ...f, d: B.dep(f.ce.map((v, k) => v - cm.tg[k]), cm), face: B.dep(f.nm, cm) }));
    fs.sort((a, b) => a.d - b.d);
    for (const f of fs){
      const pts = f.cs.map(v => B.proj(v, cm, sc, C));
      poly(g, pts, { fill: "bg", stroke: "none" });
      const pc = PAIRC[B.pairOf[f.i]];
      poly(g, pts, { fill: "mainS", stroke: "none", fillOpacity: f.face > 0 ? 0.55 + 0.45 * f.face : 0.35 });
      if (colorK > 0) poly(g, pts, { fill: pc[1], stroke: "none", opacity: colorK });
      poly(g, pts, { stroke: "ink", width: 2.4 });
      const op = sub(f.face, 0.12, 0.3) * showNum;
      if (op > 0){ const c = B.proj(f.ce, cm, sc, C); T(g, c[0], c[1] + 10, String(f.i + 1), { size: 28, anchor: "middle", weight: 600, fill: colorK > 0.5 ? pc[0] : "ink", opacity: op }); }
    }
  }

  return {
    id: "math-view-cube-net", subject: "数学", module: "视图与投影", title: "正方体的展开图",
    desc: "给出正方体展开图的编号（1~11 共 11 种：1~6 是“1-4-1”型，1 号是十字形；7~9 是“2-3-1”型；10 是“2-2-2”阶梯型；11 是“3-3”型），给面编号后折成正方体，标出三组相对面并总结找相对面的规律。",
    kps: ["正方体的 11 种展开图", "展开图折叠成正方体", "正方体相对面的判断（隔一个、“Z”字两端）"],
    params: [ { key: "net", label: "展开图编号（1~11）", min: 1, max: 11, step: 1 } ],
    presets: [
      { name: "十字形（1-4-1 型）", p: { net: 1 } },
      { name: "1-4-1 型（上下不对齐）", p: { net: 4 } },
      { name: "2-3-1 型", p: { net: 8 } },
      { name: "2-2-2 阶梯型", p: { net: 10 } },
      { name: "3-3 型", p: { net: 11 } },
      { name: "填错的例子（编号不是整数）", p: { net: 2.5 }, bad: true } ],
    validate(P){ return Number.isInteger(P.net) ? null : `展开图编号必须是 1~11 的整数，现在是 ${num(P.net)}。` },
    stepNames: ["展开图", "给面编号", "折成正方体", "三组相对面", "找规律"],
    dur: [1500, 1500, 3600, 1600, 1800],
    caption(P, s){
      const B = build(P), pr = B.pairs.map(([i, j]) => `${i + 1} 与 ${j + 1}`).join("、");
      switch (s){
        case 0: return `这是第 ${P.net} 种正方体展开图，属于“${TYPE(P.net)}”型，由 6 个同样大的正方形连成。`;
        case 1: return `把六个面按从上到下、从左到右的顺序编上号：1 ~ 6。`;
        case 2: return `以 ${B.base + 1} 号面为顶面，其余各面沿着棱依次折下去，正好围成一个正方体。`;
        case 3: return `折好后，<b>${pr}</b> 是三组相对的面，用三种颜色标出。相对的面在正方体上不相邻。`;
        default: return `规律：相对的两个面在展开图上<b>同一行或同一列隔一个</b>，或者在<b>“Z”字形的两端</b>。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { s: sz, cells } = B;
      T(g, 24, 38, "正方体的展开图", { size: 27, fill: "main", weight: 600, halo: false });
      T(g, 245, 82, `第 ${P.net} 种（${TYPE(P.net)} 型）`, { size: 20, anchor: "middle", fill: "aux" });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);

      // —— 左边：展开图 ——
      cells.forEach((c, i) => {
        const o = ease(sub(a0, i / 6 * 0.7, i / 6 * 0.7 + 0.3)); if (o <= 0) return;
        const [x, y] = B.cellXY(c), pc = PAIRC[B.pairOf[i]], sh = sz * (1 - o) * 0.5;
        S(g, "rect", { x: x + sh, y: y + sh, width: sz - 2 * sh, height: sz - 2 * sh, fill: "mainS", stroke: "ink", "stroke-width": 2.4, opacity: o });
        if (a3 > 0) S(g, "rect", { x, y, width: sz, height: sz, fill: pc[1], stroke: "ink", "stroke-width": 2.4, opacity: a3 });
        if (a1 > 0) T(g, x + sz / 2, y + sz / 2 + 11, String(i + 1), { size: 30, anchor: "middle", weight: 600, fill: a3 > 0.5 ? pc[0] : "ink", opacity: ease(sub(a1, i / 6 * 0.7, i / 6 * 0.7 + 0.3)) });
        if (i === B.base && a2 > 0) S(g, "rect", { x: x + 4, y: y + 4, width: sz - 8, height: sz - 8, fill: "none", stroke: "main", "stroke-width": 2.4, "stroke-dasharray": "6 5", opacity: sub(a2, 0, 0.15) * (1 - a3) });
      });

      // —— 右边：折叠 ——
      if (a2 > 0){
        const slide = sub(a2, 0, 0.25), t = sub(a2, 0.2, 1);
        drawFolded(g, B, t, slide, a3, 1);
      }

      // —— 找规律：在展开图上把相对面连起来 ——
      if (a4 > 0){
        B.pairs.forEach(([i, j], kk) => {
          const pa = geo.add(B.cellXY(cells[i]), [sz / 2, sz / 2]), pb = geo.add(B.cellXY(cells[j]), [sz / 2, sz / 2]);
          const m = geo.mid(pa, pb), dv = geo.unit(geo.sub(pb, pa)), nv = [-dv[1], dv[0]], bend = 0.45 * sz * (kk % 2 ? -1 : 1);
          const c1 = geo.add(m, geo.mul(nv, bend)), ta = geo.add(pa, geo.mul(geo.unit(geo.sub(c1, pa)), 24)), tb = geo.add(pb, geo.mul(geo.unit(geo.sub(c1, pb)), 24));
          const tt = ease(sub(a4, kk * 0.22, kk * 0.22 + 0.4)); if (tt <= 0) return;
          const N = 30, pts = []; for (let q = 0; q <= Math.round(N * tt); q++){ const u = q / N; pts.push([(1 - u) * (1 - u) * ta[0] + 2 * u * (1 - u) * c1[0] + u * u * tb[0], (1 - u) * (1 - u) * ta[1] + 2 * u * (1 - u) * c1[1] + u * u * tb[1]]); }
          if (pts.length > 1) poly(g, pts, { close: false, stroke: PAIRC[kk][0], width: 3, dash: "7 5" });
        });
        const items = B.pairs.map(([i, j], kk) => ({ t: `${i + 1} 与 ${j + 1}：${B.kind([i, j])}`, c: PAIRC[kk][0] }));
        const w = 200, x0 = 480 - w * 1.5;
        items.forEach((it, kk) => T(g, x0 + w * kk + w / 2, 556, it.t, { size: 22, anchor: "middle", fill: it.c, weight: 600, opacity: sub(a4, 0.3 + kk * 0.2, 0.5 + kk * 0.2) }));
      }
    }
  };
})());
