/* 圆周角定理：弧 AB 的度数 θ、C 在优弧 / 劣弧上的位置 → ∠ACB、推论 */
JY.register((() => {
  const { S, T, vis, sub, ease, num, geo, seg, dot, circle, arc, angleMark, rightAngle, labelPt, pulse } = JY;
  const O = [310, 305], R = 200, PX = 590;

  const P2 = a => [O[0] + R * Math.cos(geo.rad(a)), O[1] + R * Math.sin(geo.rad(a))];
  const norm = a => ((a % 360) + 360) % 360;
  function build(P){
    const th = P.arc, major = P.side !== "minor" || Math.abs(th - 180) < 1e-9;   // 180° 时两段弧都是半圆，按“优弧”处理
    const aA = 90 + th / 2, aB = 90 - th / 2;                     // 屏幕角：劣弧 AB 在下方（经过 90°）
    const posOn = f => major ? aA + f * (360 - th) : aA - f * th;  // C 所在弧上、从 A 走到 B 的比例 f
    const phi = major ? th / 2 : 180 - th / 2;
    const gh = [], cands = [0.2, 0.8, 0.5, 0.35, 0.65];
    for (const f of cands) if (Math.abs(f - P.pos) >= 0.15 - 1e-9 && gh.every(q => Math.abs(q - f) >= 0.25 - 1e-9) && gh.length < 2) gh.push(f);
    return { th, major, aA, aB, phi, posOn, A: P2(aA), B: P2(aB), C: P2(posOn(P.pos)), aD: major ? 90 : 270, D: P2(major ? 90 : 270), ghosts: gh, diam: Math.abs(th - 180) < 1e-9 };
  }
  /* 圆心 O 的标注方向：避开 OA、OB、CA、CB、DA、DB 和下方的圆心角 */
  function oDir(b){
    const segs = [[O, b.A], [O, b.B], [b.C, b.A], [b.C, b.B], [b.D, b.A], [b.D, b.B]];
    const dSeg = (p, a, c) => { const d = geo.sub(c, a), t = JY.clamp(geo.dot(geo.sub(p, a), d) / (geo.dot(d, d) || 1), 0, 1); return geo.dist(p, geo.lerp(a, c, t)); };
    let best = [0, -1], bs = -1e9;
    for (let a = -90; a < 270; a += 15){
      const u = [Math.cos(geo.rad(a)), Math.sin(geo.rad(a))], L = geo.add(O, geo.mul(u, 20));
      let sc = Math.min(...segs.map(q => dSeg(L, q[0], q[1])));
      if (norm(a - b.aB) < b.th + 10 || norm(a - b.aB) > 350) sc -= 100;
      sc -= Math.abs(a + 90) * 0.01;
      if (sc > bs){ bs = sc; best = u; }
    }
    return best;
  }
  const cR = th => th < 50 ? 64 : 56;                                 // 圆心角标记的半径
  const arcR = d => d < 35 ? 50 : d < 60 ? 38 : d < 100 ? 30 : 24;
  /* 圆周角标记：直角用直角符号 */
  function angAt(g, A, V, B, val, col, fill, o = {}){
    if (Math.abs(val - 90) < 1e-6){
      const op = o.opacity == null ? 1 : o.opacity, t = o.progress == null ? 1 : o.progress; if (t <= 0) return;
      rightAngle(g, A, V, B, { color: col, size: 15, opacity: op * t, width: 2.2 });
      const m = geo.unit(geo.add(geo.unit(geo.sub(A, V)), geo.unit(geo.sub(B, V))));
      if (o.label !== false && t > 0.5) T(g, V[0] + m[0] * 40, V[1] + m[1] * 40 + 6, "90°", { size: 17, anchor: "middle", fill: col, opacity: op * sub(t, 0.5, 1) });
      return;
    }
    angleMark(g, A, V, B, { r: arcR(val), color: col, fill, label: o.label === false ? null : num(val) + "°", progress: o.progress, opacity: o.opacity });
  }

  return {
    id: "math-circle-angles", subject: "数学", module: "圆", title: "圆周角定理",
    desc: "给出弧 AB 的度数（圆心角）和圆周角顶点 C 在优弧或劣弧上的位置，画出圆心角、圆周角，演示 C 移动时角不变、圆周角等于圆心角的一半，以及直径所对圆周角是直角、圆内接四边形对角互补。",
    kps: ["圆心角与圆周角", "圆周角定理", "同弧所对的圆周角相等", "直径所对的圆周角是直角", "圆内接四边形对角互补"],
    params: [
      { key: "arc", label: "弧 AB 的度数（∠AOB）", min: 30, max: 180, step: 5, unit: "°" },
      { key: "side", label: "点 C 在", values: ["major", "minor"], names: ["优弧上", "劣弧上"] },
      { key: "pos", label: "C 在所在弧上的位置（0.5 是中点）", min: 0.2, max: 0.8, step: 0.05 } ],
    presets: [
      { name: "一般情形", p: { arc: 100, side: "major", pos: 0.35 } },
      { name: "直径所对的圆周角是 90°", p: { arc: 180, side: "major", pos: 0.3 } },
      { name: "圆内接四边形对角互补（C 在劣弧上）", p: { arc: 140, side: "minor", pos: 0.4 } },
      { name: "圆心在角的外部", p: { arc: 60, side: "major", pos: 0.2 } },
      { name: "填错的例子（劣弧太小）", p: { arc: 40, side: "minor", pos: 0.5 }, bad: true } ],
    validate(P){
      if (P.side === "minor" && P.arc < 100) return `点 C 在劣弧上时，劣弧 AB 至少要 100°（现在是 ${num(P.arc)}°），否则 C 挤在 A、B 之间画不清。请把 arc 调到 100 以上，或让 C 在优弧上。`;
      return null;
    },
    stepNames: ["圆与弧AB", "圆心角", "圆周角", "C 动角不变", "等于圆心角一半", "推论"],
    caption(P, s){
      const b = build(P), th = num(b.th), phi = num(b.phi), where = b.major ? "优弧" : "劣弧";
      switch (s){
        case 0: return b.diam ? `<i>AB</i> 是⊙<i>O</i> 的直径，它把圆分成两个半圆，弧 <i>AB</i> 的度数是 180°。` : `⊙<i>O</i> 上有两点 <i>A</i>、<i>B</i>，劣弧 <i>AB</i> 的度数是 ${th}°。`;
        case 1: return `顶点在圆心的角叫<b>圆心角</b>：∠<i>AOB</i> = ${th}°${b.diam ? "，是一个平角" : ""}。`;
        case 2: return `顶点在圆上、两边都和圆相交的角叫<b>圆周角</b>。点 <i>C</i> 在${b.diam ? "半圆" : where}上，∠<i>ACB</i> = ${phi}°。`;
        case 3: return `让点 <i>C</i> 在${b.diam ? "半圆" : where}上移动，∠<i>ACB</i> 始终是 ${phi}°：<b>同弧所对的圆周角相等</b>。`;
        case 4: return b.major ? `两个 ∠<i>ACB</i> 正好拼满 ∠<i>AOB</i>：<b>一条弧所对的圆周角等于它所对的圆心角的一半</b>，${phi}° = ½ × ${th}°。`
          : `∠<i>ACB</i> 所对的是优弧，度数为 360° − ${th}° = ${num(360 - b.th)}°。两个 ∠<i>ACB</i> 正好拼满它：<b>∠<i>ACB</i> = ${phi}°</b>。`;
        default: return b.diam ? `推论：<b>半圆（或直径）所对的圆周角是直角</b>；反过来，90° 的圆周角所对的弦是直径。`
          : `推论：在另一段弧上取点 <i>D</i>，∠<i>ADB</i> = ${num(180 - b.phi)}°，∠<i>ACB</i> + ∠<i>ADB</i> = 180°，<b>圆内接四边形的对角互补</b>。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P), { A, B, C, D, aA, aB, phi, th, major } = b;
      T(g, 24, 38, "圆周角定理", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);

      // 第 1 步：圆、劣弧 AB
      circle(g, O, R, { progress: ease(sub(a0, 0, 0.5)), start: -90 });
      const t0 = ease(sub(a0, 0.5, 0.9));
      if (t0 > 0) arc(g, O, R, aB, aB + th * t0, { color: "main", width: 4.6 });
      if (a4 > 0 && !major) arc(g, O, R, aA, aA + (360 - th) * ease(sub(a4, 0, 0.4)), { color: "key", width: 4.6 });
      labelPt(g, A, "`A`", { away: O, dist: 20, opacity: sub(a0, 0.5, 0.8) });
      labelPt(g, B, "`B`", { away: O, dist: 20, opacity: sub(a0, 0.5, 0.8) });

      // 第 2 步：圆心角
      if (a1 > 0){
        const rr = cR(th), t = ease(sub(a1, 0.4, 0.9));
        seg(g, O, A, { progress: ease(sub(a1, 0, 0.4)) }); seg(g, O, B, { progress: ease(sub(a1, 0, 0.4)) });
        if (t > 0){
          arc(g, O, rr, aB, aB + th * t, { color: "none", fill: "mainS", sector: true });
          arc(g, O, rr, aB, aB + th * t, { color: "main", width: 2.2 });
        }
        T(g, PX, 140, "圆心角 ∠`AOB` = " + num(th) + "°", { size: 24, fill: "main", weight: 600, opacity: sub(a1, 0.6, 1) });
      }

      // 第 4 步：C 沿弧移动（移动中的 C 代替原来的 C），结束后留下两个位置
      let Cn = C;
      if (s === 3 && k < 0.75){
        const L = (0.9 - P.pos) + 0.8 + (P.pos - 0.1), u = ease(k / 0.75) * L;
        const f = u < 0.9 - P.pos ? P.pos + u : u < 1.7 - P.pos ? 0.9 - (u - (0.9 - P.pos)) : 0.1 + (u - (1.7 - P.pos));
        Cn = P2(b.posOn(f));
      }
      if (a3 > 0){
        const op = sub(a3, 0.75, 1) * (1 - a4);
        if (op > 0) b.ghosts.forEach(f => { const G = P2(b.posOn(f));
          seg(g, G, A, { color: "aux", width: 2.2, dash: true, opacity: op }); seg(g, G, B, { color: "aux", width: 2.2, dash: true, opacity: op });
          angAt(g, A, G, B, phi, "key", "keyS", { opacity: op });
          dot(g, G, { r: 5, hollow: true, color: "key", opacity: op }); });
        T(g, PX, 232, "同弧所对的圆周角相等", { size: 24, fill: "ok", weight: 600, opacity: sub(a3, 0.75, 1) });
      }

      // 第 3 步：圆周角 ∠ACB
      if (a2 > 0){
        seg(g, Cn, A, { progress: ease(sub(a2, 0, 0.4)) }); seg(g, Cn, B, { progress: ease(sub(a2, 0, 0.4)) });
        angAt(g, A, Cn, B, phi, "key", "keyS", { progress: sub(a2, 0.4, 0.9) });
        labelPt(g, Cn, "`C`", { away: O, dist: 20, opacity: sub(a2, 0, 0.3) });
        T(g, PX, 186, "圆周角 ∠`ACB` = " + num(phi) + "°", { size: 24, fill: "key", weight: 600, opacity: sub(a2, 0.6, 1) });
      }

      // 第 5 步：两个 ∠ACB 拼成（优弧时是凹的那一侧）圆心角
      if (a4 > 0){
        const cA = geo.deg(Math.atan2(A[1] - C[1], A[0] - C[0])), cB = geo.deg(Math.atan2(B[1] - C[1], B[0] - C[0]));
        const st0 = Math.abs(norm(cA - cB) - phi) < 1e-6 ? cB : cA;          // 在 C 处：从 st0 顺时针转 phi
        const base = major ? aB : aA, rw = major ? cR(th) - 7 : 62;
        [0, 1].forEach(i => {
          const t = ease(sub(a4, 0.25 + i * 0.3, 0.6 + i * 0.3)); if (t <= 0) return;
          const tgt = base + i * phi; let dlt = norm(tgt - st0); if (dlt > 180) dlt -= 360;
          const V = geo.lerp(C, O, t), st = st0 + dlt * t, rr = arcR(phi) + (rw - arcR(phi)) * t;
          arc(g, V, rr, st, st + phi, { color: "none", fill: "keyS", sector: true, opacity: 0.9 });
          arc(g, V, rr, st, st + phi, { color: "key", width: 2.4, sector: true });
        });
        T(g, PX, 300, major ? "∠`ACB` = ½∠`AOB`" : "∠`ACB` = ½(360° − ∠`AOB`)", { size: 26, fill: "key", weight: 600, opacity: sub(a4, 0.85, 1) });
        T(g, PX, 344, major ? `= ½ × ${num(th)}° = ${num(phi)}°` : `= ½ × ${num(360 - th)}° = ${num(phi)}°`, { size: 24, fill: "key", opacity: sub(a4, 0.9, 1) });
      }

      // 第 6 步：推论
      if (a5 > 0){
        seg(g, D, A, { color: "alt", progress: ease(sub(a5, 0.1, 0.5)) }); seg(g, D, B, { color: "alt", progress: ease(sub(a5, 0.1, 0.5)) });
        angAt(g, A, D, B, 180 - phi, "alt", "altS", { progress: sub(a5, 0.45, 0.85) });
        labelPt(g, D, "`D`", { away: O, dist: 20, opacity: sub(a5, 0, 0.3) });
        dot(g, D, { r: 4.5, color: "alt", opacity: sub(a5, 0, 0.3) });
        if (b.diam){
          T(g, PX, 420, "∠`ACB` = ∠`ADB` = 90°", { size: 26, fill: "ok", weight: 600, opacity: sub(a5, 0.7, 1) });
          T(g, PX, 462, "直径所对的圆周角是直角", { size: 24, fill: "ok", weight: 600, opacity: sub(a5, 0.8, 1) });
        } else {
          T(g, PX, 420, "∠`ACB` + ∠`ADB` = 180°", { size: 26, fill: "ok", weight: 600, opacity: sub(a5, 0.7, 1) });
          T(g, PX, 462, "圆内接四边形对角互补", { size: 24, fill: "ok", weight: 600, opacity: sub(a5, 0.8, 1) });
        }
        if (s === 5) pulse(g, D, sub(a5, 0, 0.4), "alt", 8);
      }

      // 圆心角的度数、圆心的名字压在拼角上面
      if (a1 > 0) T(g, O[0], O[1] + cR(th) + 20, num(th) + "°", { size: 17, anchor: "middle", fill: "main", opacity: sub(a1, 0.8, 1) });
      labelPt(g, O, "`O`", { dir: oDir(b), dist: 19, opacity: sub(a0, 0.3, 0.6) });
      // 点
      dot(g, O, { r: 4, opacity: sub(a0, 0.3, 0.6) });
      [A, B].forEach(p => dot(g, p, { r: 4.5, opacity: sub(a0, 0.5, 0.8) }));
      if (a2 > 0) dot(g, Cn, { r: 5, color: "key", opacity: sub(a2, 0, 0.3) });
    }
  };
})());
