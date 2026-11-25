/* 垂径定理：半径 r、弦心距 d → 弦长 AB = 2√(r² − d²) */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, poly, dot, circle, arc, rightAngle, tick, labelPt, pulse } = JY;
  const O = [320, 300], R = 205, PX = 600;            // 圆心、屏幕上的半径、右侧算式的左边界

  /* √n 化简：n 是整数时写成 a√b，否则给近似值 */
  function root(n){
    if (Math.abs(n - Math.round(n)) > 1e-9) return { exact: false, v: Math.sqrt(n) };
    n = Math.round(n); let a = 1, b = n;
    for (let i = Math.floor(Math.sqrt(n)); i >= 2; i--) if (n % (i * i) === 0){ a = i; b = n / (i * i); break; }
    return { exact: true, a, b, v: Math.sqrt(n) };
  }
  const rootT = (q, m = 1) => !q.exact ? null : q.b === 1 ? num(q.a * m) : (q.a * m === 1 ? "" : num(q.a * m)) + "√" + q.b;

  function build(P){
    const { r, d } = P, dp = d / r * R, hp = Math.sqrt(R * R - dp * dp);
    const M = [O[0], O[1] + dp], A = [O[0] - hp, M[1]], B = [O[0] + hp, M[1]], C = [O[0], O[1] - R], D = [O[0], O[1] + R];
    const deg = p => Math.atan2(p[1] - O[1], p[0] - O[0]) * 180 / Math.PI;
    const n = r * r - d * d, q = root(n);
    return { dp, hp, M, A, B, C, D, angA: deg(A), angB: deg(B), n, q,
      am: q.exact ? rootT(q) : "≈ " + num(q.v), ab: q.exact ? rootT(q, 2) : "≈ " + num(2 * q.v), irr: !q.exact || q.b !== 1 };
  }
  /* 右侧算式第 5、6 行 */
  function calcLines(P, b){
    const l1 = `\`AM\` = √(${num(P.r)}^{2} − ${num(P.d)}^{2})` + (b.q.exact ? (b.q.a !== 1 ? ` = √${num(b.n)}` : "") + " = " + b.am : " " + b.am);
    const l2 = "`AB` = 2`AM`" + (b.q.exact ? " = " + b.ab + (b.irr ? " ≈ " + num(2 * b.q.v) : "") : " " + b.ab);
    return [l1, l2];
  }
  const html = s => s.replace(/`([^`]*)`/g, "<i>$1</i>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>")
    .replace(/√\(([^)]*)\)/g, (m, x) => JY.sqrtH(x)).replace(/√(\d+)/g, (m, x) => JY.sqrtH(x));

  return {
    id: "math-circle-chord", subject: "数学", module: "圆", title: "垂径定理",
    desc: "给出圆的半径 r 和弦心距 d，画弦 AB 与垂直于弦的直径，演示对折重合得出平分弦和弧，再用 r² = d² + (AB/2)² 算出弦长。讲垂径定理或求弦长、弦心距、半径时用。",
    kps: ["垂径定理", "垂径定理的推论", "弦心距", "利用勾股定理求弦长、半径"],
    params: [
      { key: "r", label: "半径 r", min: 5, max: 13, step: 1 },
      { key: "d", label: "弦心距 d", min: 1, max: 9, step: 1 } ],
    presets: [
      { name: "r = 5，d = 3", p: { r: 5, d: 3 } },
      { name: "r = 13，d = 5", p: { r: 13, d: 5 } },
      { name: "弦长不是整数", p: { r: 6, d: 4 } },
      { name: "弦离圆心很近", p: { r: 10, d: 2 } },
      { name: "弦离圆心很远", p: { r: 10, d: 8 } },
      { name: "填错的例子（d ≥ r）", p: { r: 5, d: 6 }, bad: true } ],
    validate(P){
      if (P.d >= P.r) return `弦心距 d = ${num(P.d)} 不小于半径 r = ${num(P.r)}，这时直线与圆最多只有一个公共点，没有弦。请让 d < r。`;
      if (P.d < P.r / 5) return `弦心距 d = ${num(P.d)} 不到半径的五分之一，弦几乎就是直径，图上看不清弦心距。请让 d ≥ r ÷ 5（这里至少 ${num(P.r / 5)}）。`;
      return null;
    },
    stepNames: ["圆和弦", "作OM⊥AB", "沿直径对折", "平分弦和弧", "连半径OA", "算弦长"],
    caption(P, s){
      const b = build(P), r = num(P.r), d = num(P.d);
      switch (s){
        case 0: return `⊙<i>O</i> 的半径 <i>r</i> = ${r}，<i>AB</i> 是它的一条弦。`;
        case 1: return `过圆心 <i>O</i> 作 <i>OM</i> ⊥ <i>AB</i>，垂足为 <i>M</i>。<i>OM</i> 的长叫<b>弦心距</b>，这里 <i>d</i> = ${d}。`;
        case 2: return `把 <i>OM</i> 延长成直径 <i>CD</i>，沿 <i>CD</i> 对折：两个半圆重合，点 <i>A</i> 正好落在点 <i>B</i> 上。`;
        case 3: return `所以 <b><i>AM</i> = <i>BM</i>，弧 <i>AD</i> = 弧 <i>BD</i>，弧 <i>AC</i> = 弧 <i>BC</i></b>：垂直于弦的直径平分弦，并且平分弦所对的两条弧。`;
        case 4: return `连接 <i>OA</i>，得到 Rt△<i>OAM</i>：斜边 <i>OA</i> = <i>r</i>，直角边 <i>OM</i> = <i>d</i>，由勾股定理 <i>r</i><sup>2</sup> = <i>d</i><sup>2</sup> + <i>AM</i><sup>2</sup>。`;
        default: { const [l1, l2] = calcLines(P, b); return `${html(l1)}，所以弦长 <b>${html(l2)}</b>。`; }
      }
    },
    draw(g, P, s, k){
      const b = build(P), { M, A, B, C, D, angA, angB, dp } = b;
      T(g, 24, 38, "垂径定理", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);

      // 第 4 步：Rt△OAM 的浅色填充（压在最底下）
      if (a4 > 0) poly(g, [O, A, M], { stroke: "none", fill: "mainS", opacity: sub(a4, 0.4, 1) });

      // 第 3 步：直径 CD（辅助线）
      if (a2 > 0){
        seg(g, C, D, { color: "aux", width: 2.2, dash: true, progress: ease(sub(a2, 0, 0.35)) });
        labelPt(g, C, "`C`", { dir: [0, -1], dist: 19, opacity: sub(a2, 0.2, 0.4) });
        labelPt(g, D, "`D`", { dir: [0, 1], dist: 19, opacity: sub(a2, 0.2, 0.4) });
      }

      // 第 1 步：圆与弦
      circle(g, O, R, { progress: ease(sub(a0, 0, 0.55)), start: -90 });
      seg(g, A, B, { progress: ease(sub(a0, 0.5, 0.9)) });
      labelPt(g, O, "`O`", { dir: [-1, -1], dist: 19, opacity: sub(a0, 0.3, 0.6) });
      labelPt(g, A, "`A`", { away: O, dist: 19, opacity: sub(a0, 0.6, 0.9) });
      labelPt(g, B, "`B`", { away: O, dist: 19, opacity: sub(a0, 0.6, 0.9) });

      // 第 4 步：弧相等（先画，弦和半径压在上面）
      if (a3 > 0){
        const t1 = ease(sub(a3, 0.25, 0.6)), t2 = ease(sub(a3, 0.55, 0.9));
        const hi = (a0d, a1d, t, col) => { if (t > 0) arc(g, O, R, a0d, a0d + (a1d - a0d) * t, { color: col, width: 4.6 }); };
        hi(angA, 90, t1, "ok"); hi(angB, 90, t1, "ok");
        hi(angA, 270, t2, "alt"); hi(angB, -90, t2, "alt");
        const arcTick = (deg, n, col, op) => { const a = geo.rad(deg), p = [O[0] + R * Math.cos(a), O[1] + R * Math.sin(a)], t = [-Math.sin(a) * 7, Math.cos(a) * 7];
          tick(g, geo.sub(p, t), geo.add(p, t), n, { color: col, opacity: op, size: 8 }); };
        if (t1 >= 1){ arcTick((angA + 90) / 2, 1, "ok", sub(a3, 0.6, 0.7)); arcTick((angB + 90) / 2, 1, "ok", sub(a3, 0.6, 0.7)); }
        if (t2 >= 1){ arcTick((angA + 270) / 2, 2, "alt", sub(a3, 0.9, 1)); arcTick((angB - 90) / 2, 2, "alt", sub(a3, 0.9, 1)); }
        tick(g, A, M, 1, { color: "ok", opacity: sub(a3, 0, 0.25), size: 8 }); tick(g, M, B, 1, { color: "ok", opacity: sub(a3, 0, 0.25), size: 8 });
        T(g, PX, 150, "`AM` = `BM`", { size: 24, fill: "ok", weight: 600, opacity: sub(a3, 0, 0.3) });
        T(g, PX, 196, "弧`AD` = 弧`BD`", { size: 24, fill: "ok", weight: 600, opacity: sub(a3, 0.4, 0.7) });
        T(g, PX, 242, "弧`AC` = 弧`BC`", { size: 24, fill: "alt", weight: 600, opacity: sub(a3, 0.7, 1) });
      }

      // 第 6 步：弦 AB 强调
      if (a5 > 0) seg(g, A, B, { color: "key", width: 4.4, progress: ease(sub(a5, 0, 0.5)) });

      // 第 2 步：OM ⊥ AB，弦心距 d
      if (a1 > 0){
        seg(g, O, M, { color: "main", width: 3.4, progress: ease(sub(a1, 0, 0.6)) });
        rightAngle(g, B, M, O, { opacity: sub(a1, 0.55, 0.8), color: "main" });
        labelPt(g, M, "`M`", { dir: R - dp > 60 ? [-1, 1] : [-1, -1.1], dist: 19, opacity: sub(a1, 0.5, 0.8) });
        T(g, O[0] + (dp < 75 ? 19 : 10), O[1] + dp / 2 + 7, "`d` = " + num(P.d), { size: 20, fill: "main", opacity: sub(a1, 0.6, 1) });
      }

      // 第 5 步：半径 OA = r
      if (a4 > 0){
        seg(g, O, A, { color: "main", width: 3.4, progress: ease(sub(a4, 0, 0.5)) });
        const mid = geo.mid(O, A), v = geo.unit(geo.sub(A, O)); let n = [v[1], -v[0]];
        if (geo.dot(n, geo.sub(M, mid)) > 0) n = [-n[0], -n[1]];
        const dist = 10 + Math.abs(n[0]) * 34 + Math.abs(n[1]) * 11;
        T(g, mid[0] + n[0] * dist, mid[1] + n[1] * dist + 7, "`r` = " + num(P.r), { size: 20, fill: "main", anchor: "middle", opacity: sub(a4, 0.4, 0.8) });
        T(g, PX, 310, "`OA`^{2} = `OM`^{2} + `AM`^{2}", { size: 24, fill: "main", weight: 600, opacity: sub(a4, 0.5, 1) });
      }

      // 第 6 步：算出弦长
      if (a5 > 0){
        const [l1, l2] = calcLines(P, b);
        T(g, PX, 372, l1, { size: 24, fill: "key", opacity: sub(a5, 0.3, 0.65) });
        T(g, PX, 424, l2, { size: 26, fill: "key", weight: 600, opacity: sub(a5, 0.65, 1) });
      }

      // 第 3 步：对折动画（左半圆和 AM 绕 CD 翻到右边）
      if (a2 > 0 && s <= 3){
        const t = ease(sub(a2, 0.35, 1)), c = Math.cos(Math.PI * t), fx = p => [O[0] + (p[0] - O[0]) * c, p[1]];
        if (t > 0){
          const pts = []; for (let i = 0; i <= 60; i++){ const a = geo.rad(90 + 180 * i / 60); pts.push(fx([O[0] + R * Math.cos(a), O[1] + R * Math.sin(a)])); }
          const op = 0.65 * (1 - a3);
          poly(g, pts, { close: false, stroke: "key", width: 5, opacity: op });
          seg(g, fx(A), M, { color: "key", width: 5, opacity: op });
          dot(g, fx(A), { r: 6, color: "key", opacity: op });
          if (s === 2) pulse(g, B, sub(a2, 0.8, 1), "key", 9);
          T(g, PX, 150, "沿 `CD` 对折，点 `A` 落在点 `B` 上", { size: 22, fill: "key", opacity: sub(a2, 0.8, 1) * (1 - a3) });
        }
      }

      // 点压在最上面
      [O, A, B].forEach(p => dot(g, p, { r: 4, opacity: sub(a0, 0.3, 0.6) }));
      if (a1 > 0) dot(g, M, { r: 4, opacity: sub(a1, 0.5, 0.8) });
      if (a2 > 0) [C, D].forEach(p => dot(g, p, { r: 4, opacity: sub(a2, 0.2, 0.4) }));
    }
  };
})());
