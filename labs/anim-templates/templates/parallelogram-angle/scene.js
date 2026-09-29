/* 场景 · 平行四边形与对角线:▱ABCD,已知 ∠DBC=β、∠DCB=γ、CD=AB,过 D 作高 DM 垂足 M 在 BC 上。 */
window.__scene = {
  params: {
    beta: { label: '∠DBC', min: 30, max: 60, step: 1, def: 45, digits: 0 },
    gamma: { label: '∠DCB', min: 40, max: 75, step: 1, def: 60, digits: 0 },
    AB: { label: 'CD', min: 4, max: 9, step: 0.1, def: 6, digits: 1 }
  },
  stages: ['▱ABCD 与对角线 BD', '作高 DM', 'BC = BM + CM 的计算链'],
  init: function () {},
  calc: function (c) {
    var b = c.beta * Math.PI / 180, g = c.gamma * Math.PI / 180, CD = c.AB;
    var DM = CD * Math.sin(g), CM = CD * Math.cos(g), BM = DM / Math.tan(b), BC = BM + CM;
    return { DM: DM, CM: CM, BM: BM, BC: BC };
  },
  geo: function (ctx, w, h) {
    var c = ctx.cur, k = this.calc(c);
    // 单位坐标:B(0,0) C(BC,0) M(BM,0) D(BM,-DM) A(BM-BC,-DM);按包围盒缩放并居中
    var pts = { B: { x: 0, y: 0 }, C: { x: k.BC, y: 0 }, M: { x: k.BM, y: 0 }, D: { x: k.BM, y: -k.DM }, A: { x: k.BM - k.BC, y: -k.DM } };
    var xs = Object.keys(pts).map(function (n) { return pts[n].x; }), ys = Object.keys(pts).map(function (n) { return pts[n].y; });
    var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs), minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
    var s = Math.min((w * 0.86) / (maxX - minX), (h * 0.62) / (maxY - minY));
    var ox = w * 0.5 - s * (minX + maxX) / 2, oy = h * 0.58 - s * (minY + maxY) / 2;
    var G = {};
    Object.keys(pts).forEach(function (n) { G[n] = { x: ox + s * pts[n].x, y: oy + s * pts[n].y }; });
    G.s = s; G.k = k;
    return G;
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, G = this.geo(ctx, w, h), c = ctx.cur, font = 'bold 14px ' + T.mono;
    var lab = function (P, t, dx, dy, col) { g.fillStyle = col || T.ink1; g.font = font; g.fillText(t, P.x + dx, P.y + dy); };
    g.strokeStyle = T.hiB; g.lineWidth = 2.5; g.beginPath();
    g.moveTo(G.A.x, G.A.y); g.lineTo(G.B.x, G.B.y); g.lineTo(G.C.x, G.C.y); g.lineTo(G.D.x, G.D.y); g.closePath(); g.stroke();
    g.strokeStyle = T.hiA; g.lineWidth = 2; g.beginPath(); g.moveTo(G.B.x, G.B.y); g.lineTo(G.D.x, G.D.y); g.stroke();
    lab(G.A, 'A', -16, -6, T.hiB); lab(G.B, 'B', -16, 18, T.hiB); lab(G.C, 'C', 6, 18, T.hiB); lab(G.D, 'D', 6, -6, T.hiB);
    // 角标注
    var arc = function (Q, P, R, r, col) {
      var a1 = Math.atan2(P.y - Q.y, P.x - Q.x), a2 = Math.atan2(R.y - Q.y, R.x - Q.x), d = a2 - a1;
      while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); g.arc(Q.x, Q.y, r, a1, a1 + d, d < 0); g.stroke();
    };
    arc(G.B, G.C, G.D, 26, T.hiA); lab(G.B, ctx.fmt(c.beta, 0) + '°', 30, -8, T.hiA);
    arc(G.C, G.D, G.B, 26, T.hiC); lab(G.C, ctx.fmt(c.gamma, 0) + '°', -46, -8, T.hiC);
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2; g.strokeStyle = T.hiC; g.lineWidth = 2; g.setLineDash([5, 4]);
      g.beginPath(); g.moveTo(G.D.x, G.D.y); g.lineTo(G.M.x, G.M.y); g.stroke(); g.setLineDash([]);
      g.strokeStyle = T.ink2; g.lineWidth = 1.5; g.beginPath(); g.moveTo(G.M.x - 10, G.M.y); g.lineTo(G.M.x - 10, G.M.y - 10); g.lineTo(G.M.x, G.M.y - 10); g.stroke();
      lab(G.M, 'M', -6, 18, T.hiC);
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3; var k = G.k, x0 = w * 0.52, y0 = h * 0.06;
      g.fillStyle = T.sub; g.fillRect(x0 - 4, y0 - 14, Math.min(w * 0.46, 260), 86);
      g.font = '13px ' + T.mono;
      g.fillStyle = T.hiC; g.fillText('DM = CD·sin' + ctx.fmt(c.gamma, 0) + '° = ' + ctx.fmt(k.DM, 2), x0, y0 + 4);
      g.fillText('CM = CD·cos' + ctx.fmt(c.gamma, 0) + '° = ' + ctx.fmt(k.CM, 2), x0, y0 + 24);
      g.fillStyle = T.hiA; g.fillText('BM = DM / tan' + ctx.fmt(c.beta, 0) + '° = ' + ctx.fmt(k.BM, 2), x0, y0 + 44);
      g.fillStyle = T.ink1; g.font = 'bold 13px ' + T.mono; g.fillText('BC = BM + CM = ' + ctx.fmt(k.BC, 2), x0, y0 + 66);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.say('▱ABCD 里 AB = CD,对角线 BD 把它分成两个三角形。');
      ctx.after(1200, function () { ctx.reveal(1); ctx.say('过 D 作 BC 的高 DM:一条高把 △BCD 拆成两个直角三角形。'); });
      ctx.after(2800, function () { ctx.reveal(2); ctx.say('在 △DCM 里算 DM、CM;在 △DBM 里由 DM 算 BM;BC 就是两段相加。'); });
    },
    drawHeight: function (ctx) { ctx.reveal(1); },
    showChain: function (ctx) { ctx.reveal(2); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var c = ctx.cur, k = this.calc(c);
    if (ctx.stage === 0) return '∠DBC = ' + ctx.fmt(c.beta, 0) + '°,∠DCB = ' + ctx.fmt(c.gamma, 0) + '°,CD = AB = ' + ctx.fmt(c.AB) + '。想求 BC,先想办法造直角。';
    if (ctx.stage === 1) return '高 DM 落在 BC 上,BC 被拆成 BM 与 CM,两个直角三角形分别有一个已知角。';
    return 'DM = ' + ctx.fmt(k.DM, 2) + ',CM = ' + ctx.fmt(k.CM, 2) + ',BM = ' + ctx.fmt(k.BM, 2) + ':BC = BM + CM = ' + ctx.fmt(k.BC, 2) + '。';
  },
  probe: function (ctx) { return { BC: this.calc(ctx.cur).BC }; }
};
