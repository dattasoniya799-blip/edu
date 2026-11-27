/* 尺规作图：作一个角等于已知角 / 作角的平分线 / 作线段的垂直平分线 / 过直线外一点作垂线 / 过直线上一点作垂线 */
JY.register((() => {
  const { T, vis, sub, ease, easeOut, num, geo, seg, dot, arc, angleMark, rightAngle, tick, labelPt, pulse, fitPoints, extend } = JY;

  const TITLE = { copyAngle: "作一个角等于已知角", bisectAngle: "作已知角的平分线", perpBisector: "作线段的垂直平分线", perpOut: "过直线外一点作垂线", perpOn: "过直线上一点作垂线" };
  const deg = r => r * 180 / Math.PI;
  const angS = (O, X) => deg(Math.atan2(X[1] - O[1], X[0] - O[0]));            // 屏幕角（度）
  /* 以 O 为圆心、过点 X 的一小段弧（弧长约 2·px 像素） */
  const around = (O, X, px = 30) => { const c = angS(O, X), w = deg(px / geo.dist(O, X)); return [c - w, c + w]; };
  /* 点 p 处已有若干条线或弧（targets 是这些线上的点），挑一个离它们都最远的方向写名字 */
  function freeDir(p, targets, pref){
    const as = targets.map(q => Math.atan2(q[1] - p[1], q[0] - p[0]));
    let best = [0, -1], bv = -1;
    for (let i = 0; i < 36; i++){ const a = i * Math.PI / 18; let m = Math.PI;
      as.forEach(b => { let d = Math.abs(a - b) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; m = Math.min(m, d); });
      const v = m + (pref ? 0.2 * (Math.cos(a) * pref[0] + Math.sin(a) * pref[1]) : 0);
      if (v > bv + 1e-9){ bv = v; best = [Math.cos(a), Math.sin(a)]; } }
    return best;
  }
  /* 弧在点 X 处的两个切线方向（用于给交点写名字时避开弧） */
  const tangents = (O, X) => { const d = geo.unit(geo.sub(X, O)), t = [-d[1], d[0]]; return [geo.add(X, t), geo.sub(X, t)]; };

  function build(P){
    const r = geo.rad, ty = P.type, a = P.angle == null ? 60 : P.angle, tilt = P.tilt == null ? 0 : P.tilt;
    const R = { type: ty };
    if (ty === "copyAngle"){
      const rr = 0.5, m = { O: [0, 0], A: [1, 0], B: [Math.cos(r(a)), Math.sin(r(a))] };
      const ext = [m.O, m.A, m.B, [rr * Math.cos(r(-14)), rr * Math.sin(r(-14))]];
      const xs = ext.map(p => p[0]), ys = ext.map(p => p[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
      const u = Math.min(360 / w, 340 / h, 330), cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
      const L = p => [250 + (p[0] - cx) * u, 290 - (p[1] - cy) * u], Rt = p => [710 + (p[0] - cx) * u, 290 - (p[1] - cy) * u];
      const C = [rr, 0], D = geo.mul(m.B, rr);
      Object.assign(R, { u, rr: rr * u, O: L(m.O), A: L(m.A), B: L(m.B), C: L(C), D: L(D), O2: Rt(m.O), A2: Rt(m.A), B2: Rt(m.B), C2: Rt(C), D2: Rt(D) });
    } else if (ty === "bisectAngle"){
      const r1 = 0.42, m = { O: [0, 0], A: [1, 0], B: [Math.cos(r(a)), Math.sin(r(a))] };
      const M = [r1, 0], N = geo.mul(m.B, r1), MN = geo.dist(M, N), r2 = Math.max(0.72 * MN, 0.62 * r1);
      const cs = geo.circleCircle(M, r2, N, r2), C = geo.len(cs[0]) > geo.len(cs[1]) ? cs[0] : cs[1];
      const bis = [Math.cos(r(a / 2)), Math.sin(r(a / 2))];
      const f = fitPoints([m.O, m.A, m.B, geo.mul(bis, 1), [r1 * Math.cos(r(-14)), r1 * Math.sin(r(-14))]], [110, 92, 850, 478], { maxU: 480 });
      Object.assign(R, { u: f.u, O: f.P(m.O), A: f.P(m.A), B: f.P(m.B), M: f.P(M), N: f.P(N), C: f.P(C), E: f.P(geo.mul(bis, 1)), r1: r1 * f.u, r2: r2 * f.u });
    } else {
      const dir = [Math.cos(r(tilt)), Math.sin(r(tilt))], nor = [-dir[1], dir[0]], at = (s, t) => geo.add(geo.mul(dir, s), geo.mul(nor, t));
      if (ty === "perpBisector"){
        const A = at(-0.5, 0), B = at(0.5, 0), rad = 0.68, cs = geo.circleCircle(A, rad, B, rad);
        const C = geo.dot(geo.sub(cs[0], A), nor) > 0 ? cs[0] : cs[1], D = C === cs[0] ? cs[1] : cs[0];
        const Ce = geo.lerp(D, C, 1.2), De = geo.lerp(C, D, 1.2);
        const f = fitPoints([A, B, Ce, De, at(-0.75, 0), at(0.75, 0)], [150, 92, 810, 482], { maxU: 520 });
        Object.assign(R, { u: f.u, A: f.P(A), B: f.P(B), C: f.P(C), D: f.P(D), Ce: f.P(Ce), De: f.P(De), M: f.P(at(0, 0)), rad: rad * f.u });
      } else if (ty === "perpOut"){
        const Pp = at(0.3, 1), rad = 1.5, ab = geo.lineCircle(at(-5, 0), at(5, 0), Pp, rad), A = ab[0], B = ab[1];
        const r2 = 0.75 * geo.dist(A, B), cs = geo.circleCircle(A, r2, B, r2), Q = geo.dot(cs[0], nor) < 0 ? cs[0] : cs[1];
        const H = geo.foot(Pp, A, B), L0 = geo.sub(A, geo.mul(dir, 0.55)), L1 = geo.add(B, geo.mul(dir, 0.55));
        const Pe = geo.lerp(Q, Pp, 1.22), Qe = geo.lerp(Pp, Q, 1.15);
        const f = fitPoints([L0, L1, Pe, Qe], [130, 96, 830, 482], { maxU: 520 });
        Object.assign(R, { u: f.u, P: f.P(Pp), A: f.P(A), B: f.P(B), Q: f.P(Q), H: f.P(H), L0: f.P(L0), L1: f.P(L1), Pe: f.P(Pe), Qe: f.P(Qe), rad: rad * f.u, r2: r2 * f.u });
      } else {
        const Pp = at(0, 0), rad = 0.55, A = at(-rad, 0), B = at(rad, 0), r2 = 0.95, cs = geo.circleCircle(A, r2, B, r2), Q = geo.dot(cs[0], nor) > 0 ? cs[0] : cs[1];
        const L0 = at(-1.05, 0), L1 = at(1.05, 0), Qe = geo.lerp(Pp, Q, 1.25), Pe = geo.lerp(Q, Pp, 1.35);
        const f = fitPoints([L0, L1, Qe, Pe], [130, 96, 830, 482], { maxU: 520 });
        Object.assign(R, { u: f.u, P: f.P(Pp), A: f.P(A), B: f.P(B), Q: f.P(Q), L0: f.P(L0), L1: f.P(L1), Pe: f.P(Pe), Qe: f.P(Qe), rad: rad * f.u, r2: r2 * f.u });
      }
    }
    return R;
  }

  /* 圆规画弧：t 是画出的比例；画到一半时显示圆规的“腿”（从圆心到笔尖的灰线） */
  function compass(g, O, r, span, t){
    if (t <= 0) return;
    const a0 = span[0], a1 = span[0] + (span[1] - span[0]) * t;
    arc(g, O, r, a0, a1, { color: "aux", width: 2.2 });
    if (t < 1){ const tip = [O[0] + r * Math.cos(a1 * Math.PI / 180), O[1] + r * Math.sin(a1 * Math.PI / 180)];
      seg(g, O, tip, { color: "aux", width: 1.4, dash: "4 4" }); dot(g, O, { r: 3.5, color: "aux" }); dot(g, tip, { r: 3.5, color: "key" }); }
  }
  /* 交点出现：点 + 名字 */
  function pt(g, p, name, dir, o, col = "key"){ if (o <= 0) return; dot(g, p, { r: 4.5, color: col, opacity: o }); labelPt(g, p, name, { dir, dist: 20, fill: col, weight: 600, opacity: o }); }
  /* 位于射线（从 O 出发）上、又被弧横穿的点：名字写在“射线外侧 + 往前”的斜方向上 */
  const rayArcDir = (O, X, inside) => { const f = geo.unit(geo.sub(X, O)), n = geo.unit(geo.sub(geo.foot(inside, O, X), inside)); return geo.unit(geo.add(f, n)); };

  return {
    id: "math-tri-ruler-compass", subject: "数学", module: "三角形", title: "尺规作图",
    desc: "五种基本尺规作图：作一个角等于已知角、作角的平分线、作线段的垂直平分线、过直线外一点作垂线、过直线上一点作垂线。圆规的弧一段段画出并保留作图痕迹，最后说明作图依据（SSS 或垂直平分线的判定）。",
    kps: ["基本尺规作图", "作一个角等于已知角", "作角的平分线", "作线段的垂直平分线", "过一点作已知直线的垂线", "尺规作图的依据"],
    params: [
      { key: "type", label: "作图类型", values: ["copyAngle", "bisectAngle", "perpBisector", "perpOut", "perpOn"],
        names: ["作一个角等于已知角", "作角的平分线", "作线段的垂直平分线", "过直线外一点作垂线", "过直线上一点作垂线"] },
      { key: "angle", label: "已知角（角类作图用）", min: 30, max: 150, step: 5, unit: "°", optional: true },
      { key: "tilt", label: "直线的倾斜角（线类作图用）", min: -30, max: 30, step: 5, unit: "°", optional: true } ],
    presets: [
      { name: "作角的平分线", p: { type: "bisectAngle", angle: 70, tilt: 0 } },
      { name: "作一个角等于已知角", p: { type: "copyAngle", angle: 50, tilt: 0 } },
      { name: "作线段的垂直平分线", p: { type: "perpBisector", angle: 60, tilt: 0 } },
      { name: "过直线外一点作垂线（斜线）", p: { type: "perpOut", angle: 60, tilt: 15 } },
      { name: "过直线上一点作垂线", p: { type: "perpOn", angle: 60, tilt: 0 } },
      { name: "钝角的平分线", p: { type: "bisectAngle", angle: 140, tilt: 0 } } ],
    stepNames: ["已知", "作图①", "作图②", "作图③", "作图④", "作图依据"],
    dur: [1200, 2000, 2000, 2000, 1500, 1800],
    caption(P, s){
      const a = num(P.angle == null ? 60 : P.angle), ty = P.type;
      const C = {
        copyAngle: [`已知 ∠<i>AOB</i> = ${a}°。求作 ∠<i>A</i>′<i>O</i>′<i>B</i>′，使它等于 ∠<i>AOB</i>。`,
          `以 <i>O</i> 为圆心、任意长为半径画弧，交 <i>OA</i> 于 <i>C</i>，交 <i>OB</i> 于 <i>D</i>。`,
          `画射线 <i>O</i>′<i>A</i>′，以 <i>O</i>′ 为圆心、<i>OC</i> 长为半径画弧，交 <i>O</i>′<i>A</i>′ 于 <i>C</i>′。`,
          `以 <i>C</i>′ 为圆心、<i>CD</i> 长为半径画弧，与前一条弧交于 <i>D</i>′。`,
          `过点 <i>D</i>′ 画射线 <i>O</i>′<i>B</i>′，∠<i>A</i>′<i>O</i>′<i>B</i>′ 就是所求的角。`,
          `由作法，<i>O</i>′<i>C</i>′ = <i>OC</i>，<i>O</i>′<i>D</i>′ = <i>OD</i>，<i>C</i>′<i>D</i>′ = <i>CD</i>，所以 △<i>O</i>′<i>C</i>′<i>D</i>′ ≌ △<i>OCD</i>（SSS），<b>∠<i>A</i>′<i>O</i>′<i>B</i>′ = ∠<i>AOB</i></b>。`],
        bisectAngle: [`已知 ∠<i>AOB</i> = ${a}°。求作它的平分线。`,
          `以 <i>O</i> 为圆心、适当长为半径画弧，交 <i>OA</i> 于 <i>M</i>，交 <i>OB</i> 于 <i>N</i>。`,
          `以 <i>M</i> 为圆心、大于 ${JY.fracH(1, 2)}<i>MN</i> 的长为半径，在角的内部画弧。`,
          `以 <i>N</i> 为圆心、同样长为半径画弧，两弧在角的内部交于点 <i>C</i>。`,
          `画射线 <i>OC</i>，<i>OC</i> 就是 ∠<i>AOB</i> 的平分线。`,
          `连接 <i>MC</i>、<i>NC</i>。<i>OM</i> = <i>ON</i>，<i>MC</i> = <i>NC</i>，<i>OC</i> = <i>OC</i>，所以 △<i>OMC</i> ≌ △<i>ONC</i>（SSS），<b>∠<i>AOC</i> = ∠<i>BOC</i></b>。`],
        perpBisector: [`已知线段 <i>AB</i>。求作它的垂直平分线。`,
          `以 <i>A</i> 为圆心、大于 ${JY.fracH(1, 2)}<i>AB</i> 的长为半径，在 <i>AB</i> 两侧画弧。`,
          `以 <i>B</i> 为圆心、同样长为半径画弧，两弧交于 <i>C</i>、<i>D</i> 两点。`,
          `作直线 <i>CD</i>。`,
          `直线 <i>CD</i> 交 <i>AB</i> 于 <i>M</i>：<i>AM</i> = <i>BM</i>，<i>CD</i> ⊥ <i>AB</i>，<i>CD</i> 就是 <i>AB</i> 的垂直平分线。`,
          `<i>CA</i> = <i>CB</i>，<i>DA</i> = <i>DB</i>，<i>C</i>、<i>D</i> 都在 <i>AB</i> 的垂直平分线上；<b>两点确定一条直线</b>，所以直线 <i>CD</i> 就是它。`],
        perpOut: [`已知直线 <i>l</i> 和 <i>l</i> 外一点 <i>P</i>。求作过 <i>P</i> 且垂直于 <i>l</i> 的直线。`,
          `以 <i>P</i> 为圆心、适当长为半径画弧，交直线 <i>l</i> 于 <i>A</i>、<i>B</i> 两点。`,
          `以 <i>A</i> 为圆心、大于 ${JY.fracH(1, 2)}<i>AB</i> 的长为半径，在 <i>l</i> 的另一侧画弧。`,
          `以 <i>B</i> 为圆心、同样长为半径画弧，两弧交于点 <i>Q</i>。`,
          `作直线 <i>PQ</i>，交 <i>l</i> 于 <i>H</i>，直线 <i>PQ</i> 就是所求的垂线。`,
          `<i>PA</i> = <i>PB</i>，<i>QA</i> = <i>QB</i>，<i>P</i>、<i>Q</i> 都在 <i>AB</i> 的垂直平分线上，所以 <b><i>PQ</i> ⊥ <i>l</i></b>。`],
        perpOn: [`已知直线 <i>l</i> 和 <i>l</i> 上一点 <i>P</i>。求作过 <i>P</i> 且垂直于 <i>l</i> 的直线。`,
          `以 <i>P</i> 为圆心、适当长为半径画弧，交直线 <i>l</i> 于 <i>A</i>、<i>B</i> 两点，<i>PA</i> = <i>PB</i>。`,
          `以 <i>A</i> 为圆心、大于 <i>PA</i> 的长为半径画弧。`,
          `以 <i>B</i> 为圆心、同样长为半径画弧，两弧交于点 <i>Q</i>。`,
          `作直线 <i>PQ</i>，它就是过点 <i>P</i> 的垂线。`,
          `<i>PA</i> = <i>PB</i>，<i>QA</i> = <i>QB</i>，<i>QP</i> = <i>QP</i>，△<i>QPA</i> ≌ △<i>QPB</i>（SSS），∠<i>QPA</i> = ∠<i>QPB</i> = 90°，<b><i>PQ</i> ⊥ <i>l</i></b>。`] };
      return C[ty][s];
    },
    draw(g, P, s, k){
      const R = build(P), ty = P.type, a = P.angle == null ? 60 : P.angle;
      T(g, 24, 38, "尺规作图：" + TITLE[ty], { size: 27, fill: "main", weight: 600, halo: false });
      const v = [0, 1, 2, 3, 4, 5].map(i => vis(s, k, i));
      const cp = (i, O, r, span, t0 = 0, t1 = 1) => compass(g, O, r, span, ease(sub(v[i], t0, t1)));
      const bottom = (txt, col = "ok") => { if (v[5] > 0) T(g, 480, 556, txt, { size: 26, anchor: "middle", fill: col, weight: 600, opacity: sub(v[5], 0.4, 1) }); };

      if (ty === "copyAngle"){
        const { O, A, B, C, D, O2, A2, B2, C2, D2, rr } = R, inner = geo.lerp(A, B, 0.5), inner2 = geo.lerp(A2, B2, 0.5);
        // 已知角
        seg(g, O, A, { progress: ease(sub(v[0], 0, 0.4)) }); seg(g, O, B, { progress: ease(sub(v[0], 0, 0.4)) });
        angleMark(g, A, O, B, { r: 28, color: "main", label: num(a) + "°", labelR: a < 50 ? 50 : 44, progress: sub(v[0], 0.5, 1) });
        const lo = sub(v[0], 0.3, 0.7);
        labelPt(g, O, "`O`", { dir: freeDir(O, [A, B]), opacity: lo }); labelPt(g, A, "`A`", { dir: geo.unit(geo.sub(A, O)), opacity: lo }); labelPt(g, B, "`B`", { dir: geo.unit(geo.sub(B, O)), opacity: lo });
        dot(g, O, { r: 4, opacity: v[0] });
        // ① 以 O 为圆心画弧
        const sp = [14, -(a + 14)];
        if (v[1] > 0){ cp(1, O, rr, sp, 0, 0.8);
          pt(g, C, "`C`", rayArcDir(O, C, inner), sub(v[1], 0.4, 0.6)); pt(g, D, "`D`", rayArcDir(O, D, inner), sub(v[1], 0.8, 1)); }
        // ② 射线 O′A′，以 O′ 为圆心、OC 为半径画弧
        if (v[2] > 0){
          seg(g, O2, A2, { progress: ease(sub(v[2], 0, 0.25)) }); dot(g, O2, { r: 4, opacity: sub(v[2], 0, 0.1) });
          labelPt(g, O2, "`O`′", { dir: [-0.6, 0.8], opacity: sub(v[2], 0, 0.2) }); labelPt(g, A2, "`A`′", { dir: [1, 0], opacity: sub(v[2], 0.15, 0.3) });
          cp(2, O2, rr, sp, 0.3, 1); pt(g, C2, "`C`′", rayArcDir(O2, C2, inner2), sub(v[2], 0.45, 0.6));
        }
        // ③ 量 CD，以 C′ 为圆心画弧交于 D′
        if (v[3] > 0){
          seg(g, C, D, { color: "key", width: 2.2, dash: "6 5", progress: ease(sub(v[3], 0, 0.3)), opacity: s === 3 ? 1 : 0 });
          cp(3, C2, geo.dist(C, D), around(C2, D2, 32), 0.3, 1);
          pt(g, D2, "`D`′", freeDir(D2, [O2, B2, C2, ...tangents(O2, D2), ...tangents(C2, D2)], geo.unit(geo.sub(D2, O2))), sub(v[3], 0.85, 1));
        }
        // ④ 射线 O′B′
        if (v[4] > 0){
          seg(g, O2, B2, { color: "main", width: 3, progress: ease(sub(v[4], 0, 0.6)) });
          labelPt(g, B2, "`B`′", { dir: geo.unit(geo.sub(B2, O2)), fill: "main", opacity: sub(v[4], 0.5, 0.8) });
          angleMark(g, A2, O2, B2, { r: 28, color: "main", label: num(a) + "°", labelR: a < 50 ? 50 : 44, progress: sub(v[4], 0.6, 1) });
        }
        // ⑤ 依据：SSS
        if (v[5] > 0){ const o = sub(v[5], 0, 0.4);
          seg(g, C, D, { color: "key", width: 2.4, dash: "6 5", opacity: o }); seg(g, C2, D2, { color: "key", width: 2.4, dash: "6 5", opacity: o });
          [[O, C], [O, D], [O2, C2], [O2, D2]].forEach(([p, q]) => tick(g, p, q, 1, { color: "key", opacity: o }));
          tick(g, C, D, 2, { color: "key", opacity: o }); tick(g, C2, D2, 2, { color: "key", opacity: o });
          bottom("△`O`′`C`′`D`′ ≌ △`OCD`（SSS）  ⇒  ∠`A`′`O`′`B`′ = ∠`AOB`");
        }
      } else if (ty === "bisectAngle"){
        const { O, A, B, M, N, C, E, r1, r2 } = R, inner = E;
        if (v[5] > 0){ const o = sub(v[5], 0, 0.4);
          const small = a < 60;                                    // 角太小写不下度数，只画等角弧
          angleMark(g, A, O, E, { r: 34, color: "ok", fill: "okS", opacity: o, label: small ? null : num(a / 2) + "°", labelR: small ? 50 : 52 });
          angleMark(g, E, O, B, { r: 40, color: "ok", fill: "okS", opacity: o, label: small ? null : num(a / 2) + "°", labelR: small ? 56 : 58 }); }
        seg(g, O, A, { progress: ease(sub(v[0], 0, 0.5)) }); seg(g, O, B, { progress: ease(sub(v[0], 0, 0.5)) });
        if (v[4] < 1) angleMark(g, A, O, B, { r: 28, color: "main", label: num(a) + "°", labelR: a < 50 ? 52 : 46, progress: sub(v[0], 0.5, 1), opacity: 1 - v[4] });   // 射线 OC 画出时让位
        const lo = sub(v[0], 0.3, 0.7);
        labelPt(g, O, "`O`", { dir: freeDir(O, [A, B]), opacity: lo }); labelPt(g, A, "`A`", { dir: geo.unit(geo.sub(A, O)), opacity: lo }); labelPt(g, B, "`B`", { dir: geo.unit(geo.sub(B, O)), opacity: lo });
        dot(g, O, { r: 4, opacity: v[0] });
        if (v[1] > 0){ cp(1, O, r1, [14, -(a + 14)], 0, 0.8);
          pt(g, M, "`M`", rayArcDir(O, M, inner), sub(v[1], 0.4, 0.6)); pt(g, N, "`N`", rayArcDir(O, N, inner), sub(v[1], 0.8, 1)); }
        if (v[2] > 0) cp(2, M, r2, around(M, C, 40));
        if (v[3] > 0){ cp(3, N, r2, around(N, C, 40), 0, 0.85);
          pt(g, C, "`C`", freeDir(C, [O, E, M, N, ...tangents(M, C), ...tangents(N, C)], geo.unit(geo.sub(C, O))), sub(v[3], 0.85, 1)); }
        if (v[4] > 0){ seg(g, O, E, { color: "main", width: 3, progress: ease(sub(v[4], 0, 0.7)) }); }
        if (v[5] > 0){ const o = sub(v[5], 0, 0.4);
          seg(g, M, C, { color: "key", width: 2.4, dash: "6 5", opacity: o }); seg(g, N, C, { color: "key", width: 2.4, dash: "6 5", opacity: o });
          tick(g, O, M, 1, { color: "key", opacity: o }); tick(g, O, N, 1, { color: "key", opacity: o });
          tick(g, M, C, 2, { color: "key", opacity: o }); tick(g, N, C, 2, { color: "key", opacity: o });
          bottom("△`OMC` ≌ △`ONC`（SSS）  ⇒  ∠`AOC` = ∠`BOC`");
        }
        if (v[3] >= 1) dot(g, C, { r: 4.5, color: "key" });
      } else if (ty === "perpBisector"){
        const { A, B, C, D, Ce, De, M, rad } = R;
        seg(g, A, B, { progress: ease(sub(v[0], 0, 0.6)) });
        const away = geo.unit(geo.sub(A, B));
        labelPt(g, A, "`A`", { dir: geo.unit(geo.add(away, [0, 0.6])), opacity: sub(v[0], 0.4, 0.8) }); labelPt(g, B, "`B`", { dir: geo.unit(geo.sub([0, 0.6], away)), opacity: sub(v[0], 0.4, 0.8) });
        [A, B].forEach(p => dot(g, p, { r: 4, opacity: v[0] }));
        if (v[1] > 0){ cp(1, A, rad, around(A, C, 44), 0, 0.5); cp(1, A, rad, around(A, D, 44), 0.5, 1); }
        if (v[2] > 0){ cp(2, B, rad, around(B, C, 44), 0, 0.45); cp(2, B, rad, around(B, D, 44), 0.5, 0.92);
          const lc = p => freeDir(p, [M, A, B, p === C ? Ce : De, ...tangents(A, p), ...tangents(B, p)], geo.unit(geo.sub(p, M)));
          pt(g, C, "`C`", lc(C), sub(v[2], 0.45, 0.55)); pt(g, D, "`D`", lc(D), sub(v[2], 0.9, 1)); }
        if (v[3] > 0){ const t = ease(v[3]); seg(g, M, Ce, { color: "main", width: 3, progress: t }); seg(g, M, De, { color: "main", width: 3, progress: t }); }
        if (v[4] > 0){ const o = sub(v[4], 0, 0.6);
          rightAngle(g, B, M, C, { opacity: o, color: "ok", width: 2.2 }); tick(g, A, M, 1, { color: "ok", opacity: o }); tick(g, M, B, 1, { color: "ok", opacity: o });
          pt(g, M, "`M`", freeDir(M, [A, B, C, D], geo.unit(geo.sub(D, B))), o, "ok"); }
        if (v[5] > 0){ const o = sub(v[5], 0, 0.4);
          [[C, A], [C, B], [D, A], [D, B]].forEach(([p, q], i) => { seg(g, p, q, { color: "key", width: 2.2, dash: "6 5", opacity: o }); tick(g, p, q, i < 2 ? 2 : 3, { color: "key", opacity: o }); });
          bottom("`CA` = `CB`，`DA` = `DB`  ⇒  `CD` 垂直平分 `AB`");
        }
        if (v[2] >= 1){ dot(g, C, { r: 4.5, color: "key" }); dot(g, D, { r: 4.5, color: "key" }); }
      } else {
        const { P: Pp, A, B, Q, L0, L1, Pe, Qe, rad, r2 } = R, out = ty === "perpOut";
        seg(g, L0, L1, { progress: ease(sub(v[0], 0, 0.5)) });
        labelPt(g, L1, "`l`", { dir: geo.unit(geo.sub(L1, L0)), dist: 14, opacity: sub(v[0], 0.4, 0.7) });
        const side = geo.unit(geo.sub(Pp, Q));                    // 从 Q 指向 P 的方向（P 一侧）
        if (v[0] > 0){ dot(g, Pp, { r: 5, color: "main", opacity: sub(v[0], 0.5, 0.8) });
          labelPt(g, Pp, "`P`", { dir: out ? freeDir(Pp, [Pe, Q, A, B], geo.unit(geo.sub(L1, L0))) : geo.unit(geo.add(side, geo.unit(geo.sub(L1, L0)))), dist: 21, fill: "main", weight: 600, opacity: sub(v[0], 0.5, 0.8) }); }
        // ① 以 P 为圆心画弧交 l 于 A、B
        if (v[1] > 0){
          if (out){ const sA = angS(Pp, A), sB = angS(Pp, B), w = deg(26 / rad); let s0 = sB - w, s1 = sA + w; if (s1 < s0) s1 += 360; cp(1, Pp, rad, [s0, s1], 0, 0.8); }
          else { cp(1, Pp, rad, around(Pp, A, 26), 0, 0.4); cp(1, Pp, rad, around(Pp, B, 26), 0.4, 0.8); }
          const ld = p => freeDir(p, [L0, L1, Pp, Q, ...tangents(Pp, p)], geo.unit(geo.add(geo.mul(side, out ? 1 : -1), geo.unit(geo.sub(p, Pp)))));
          pt(g, A, "`A`", ld(A), sub(v[1], 0.7, 0.9)); pt(g, B, "`B`", ld(B), sub(v[1], 0.75, 0.95));
        }
        if (v[2] > 0) cp(2, A, r2, around(A, Q, 40));
        if (v[3] > 0){ cp(3, B, r2, around(B, Q, 40), 0, 0.85);
          pt(g, Q, "`Q`", freeDir(Q, [Pp, Qe, A, B, ...tangents(A, Q), ...tangents(B, Q)], geo.unit(geo.sub(Q, Pp))), sub(v[3], 0.85, 1)); }
        if (v[4] > 0){ const t = ease(sub(v[4], 0, 0.7)); seg(g, Pp, Pe, { color: "main", width: 3, progress: t }); seg(g, Pp, Qe, { color: "main", width: 3, progress: t });
          const o = sub(v[4], 0.6, 1);
          if (out){ const H = R.H; rightAngle(g, L1, H, Pp, { opacity: o, color: "ok", width: 2.2, size: 14 });
            labelPt(g, H, "`H`", { dir: geo.unit(geo.add(geo.unit(geo.sub(L0, L1)), geo.mul(side, -1))), dist: 20, fill: "ok", opacity: o }); dot(g, H, { r: 4, color: "ok", opacity: o }); }
          else rightAngle(g, L1, Pp, Q, { opacity: o, color: "ok", width: 2.2, size: 14 }); }
        if (v[5] > 0){ const o = sub(v[5], 0, 0.4);
          [[Pp, A, 1], [Pp, B, 1], [Q, A, 2], [Q, B, 2]].forEach(([p, q, n]) => { seg(g, p, q, { color: "key", width: 2.2, dash: "6 5", opacity: o }); tick(g, p, q, n, { color: "key", opacity: o }); });
          bottom(out ? "`PA` = `PB`，`QA` = `QB`  ⇒  `PQ` ⊥ `l`" : "△`QPA` ≌ △`QPB`（SSS）  ⇒  `PQ` ⊥ `l`");
        }
        if (v[3] >= 1) dot(g, Q, { r: 4.5, color: "key" });
        if (v[0] > 0) dot(g, Pp, { r: 5, color: "main", opacity: sub(v[0], 0.5, 0.8) });
      }
    }
  };
})());
