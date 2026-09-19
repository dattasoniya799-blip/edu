/* 场景 · 圆与圆周角。A、B、C 在圆上(屏幕角度,顺时针,度),同弧 AB 所对圆周角 ∠ACB = ½∠AOB。E 在 AC 延长线上(tE>1)。 */
window.__scene = {
  params: {
    thetaA: { label: 'A 位置', min: 95, max: 175, step: 1, def: 135, digits: 0 },
    thetaB: { label: 'B 位置', min: 5, max: 85, step: 1, def: 45, digits: 0 },
    thetaC: { label: 'C 位置', min: 270, max: 360, step: 1, def: 300, digits: 0 },
    tE: { label: 'E 比例', min: 1.15, max: 2.2, step: 0.01, def: 1.6, digits: 2 }
  },
  stages: ['圆与内接三角形 ABC', '半径 OA、OB 与圆心角', '角的读数与 2 倍关系'],
  init: function () {},
  geo: function (ctx, w, h) {
    var c = ctx.cur, O = { x: w * 0.42, y: h * 0.5 }, R = Math.min(w, h) * 0.38;
    var P = function (deg) { var r = deg * Math.PI / 180; return { x: O.x + R * Math.cos(r), y: O.y + R * Math.sin(r) }; };
    var A = P(c.thetaA), B = P(c.thetaB), C = P(c.thetaC);
    var E = { x: A.x + (C.x - A.x) * c.tE, y: A.y + (C.y - A.y) * c.tE };
    return { O: O, R: R, A: A, B: B, C: C, E: E };
  },
  angle: function (P, Q, Rr) { // ∠PQR(度)
    var v1 = { x: P.x - Q.x, y: P.y - Q.y }, v2 = { x: Rr.x - Q.x, y: Rr.y - Q.y };
    var d = (v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y));
    return Math.acos(Math.max(-1, Math.min(1, d))) * 180 / Math.PI;
  },
  arc: function (g, Q, P, Rr, r, color) {
    var a1 = Math.atan2(P.y - Q.y, P.x - Q.x), a2 = Math.atan2(Rr.y - Q.y, Rr.x - Q.x);
    var d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); g.arc(Q.x, Q.y, r, a1, a1 + d, d < 0); g.stroke();
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, G = this.geo(ctx, w, h), fontL = 'bold 14px ' + T.mono;
    var label = function (P, t, dx, dy, color) { g.fillStyle = color || T.ink1; g.font = fontL; g.fillText(t, P.x + dx, P.y + dy); };
    g.strokeStyle = T.axis; g.lineWidth = 2; g.beginPath(); g.arc(G.O.x, G.O.y, G.R, 0, Math.PI * 2); g.stroke();
    g.fillStyle = T.ink2; g.beginPath(); g.arc(G.O.x, G.O.y, 3, 0, Math.PI * 2); g.fill(); label(G.O, 'O', 6, -6, T.ink2);
    g.strokeStyle = T.hiB; g.lineWidth = 2.5; g.beginPath(); g.moveTo(G.A.x, G.A.y); g.lineTo(G.B.x, G.B.y); g.lineTo(G.C.x, G.C.y); g.closePath(); g.stroke();
    [['A', G.A, -16, 6], ['B', G.B, 8, 6], ['C', G.C, 4, -8]].forEach(function (p) { g.fillStyle = T.hiB; g.beginPath(); g.arc(p[1].x, p[1].y, 4, 0, Math.PI * 2); g.fill(); label(p[1], p[0], p[2], p[3], T.hiB); });
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2; g.strokeStyle = T.hiA; g.lineWidth = 2; g.setLineDash([5, 4]);
      g.beginPath(); g.moveTo(G.O.x, G.O.y); g.lineTo(G.A.x, G.A.y); g.moveTo(G.O.x, G.O.y); g.lineTo(G.B.x, G.B.y); g.stroke(); g.setLineDash([]);
      this.arc(g, G.O, G.A, G.B, 22, T.hiA);
      this.arc(g, G.C, G.A, G.B, 22, T.hiC);
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3;
      var aob = this.angle(G.A, G.O, G.B), acb = this.angle(G.A, G.C, G.B);
      var x0 = w * 0.74, y0 = h * 0.12;
      g.fillStyle = T.sub; g.fillRect(x0 - 8, y0 - 18, w * 0.25, 78);
      g.font = fontL; g.fillStyle = T.hiA; g.fillText('∠AOB = ' + ctx.fmt(aob) + '°', x0, y0);
      g.fillStyle = T.hiC; g.fillText('∠ACB = ' + ctx.fmt(acb) + '°', x0, y0 + 22);
      g.fillStyle = T.ink2; g.font = '12px ' + T.font; g.fillText('∠ACB = ½ ∠AOB', x0, y0 + 46);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      var c0 = ctx.cfg.values && ctx.cfg.values.thetaC != null ? ctx.cfg.values.thetaC : 300;
      ctx.set('thetaC', 272);
      ctx.say('先看圆上的三个点:A、B 固定,C 可以在优弧上滑动。');
      ctx.after(900, function () { ctx.reveal(1); ctx.tween('thetaC', Math.min(358, c0 + 40), 2200); ctx.say('C 一路滑过去,△ABC 形状在变,盯住 C 处那个角。'); });
      ctx.after(3300, function () { ctx.reveal(2); ctx.tween('thetaC', c0, 1200); ctx.say('∠ACB 的读数一直没变,而且正好是 ∠AOB 的一半。'); });
    },
    moveC: function (ctx, p) { ctx.tween('thetaC', p && p.to != null ? Number(p.to) : ctx.target.thetaC, p && p.durationMs || 1500); },
    showRadii: function (ctx) { ctx.reveal(1); },
    showAngles: function (ctx) { ctx.reveal(2); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var G = this.geo(ctx, 400, 250), aob = this.angle(G.A, G.O, G.B), acb = this.angle(G.A, G.C, G.B);
    if (ctx.stage === 0) return 'C 在 ' + ctx.fmt(ctx.cur.thetaC, 0) + '° 位置;拖动它,△ABC 会变形,但 ∠ACB 呢?';
    if (ctx.stage === 1) return '∠AOB 是弧 AB 对的圆心角,∠ACB 是同一条弧对的圆周角。';
    return '∠AOB = ' + ctx.fmt(aob) + '°,∠ACB = ' + ctx.fmt(acb) + '°:圆周角始终是圆心角的一半,与 C 的位置无关。';
  },
  probe: function (ctx) { var G = this.geo(ctx, 400, 250); return { acb: this.angle(G.A, G.C, G.B) }; }
};
