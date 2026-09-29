/* 场景 · 角与相交线/平行线。截线转交角;对顶角守恒,平行时同位角相等。 */
window.__scene = {
  params: {
    angle: { label: '交角', min: 25, max: 75, step: 1, def: 55, digits: 0 },
    parallel: { label: '平行', min: 0, max: 1, step: 1, def: 0, digits: 0 }
  },
  stages: ['两条线与截线', '标出对顶角', '平行时同位角'],
  init: function () {},
  geo: function (ctx, w, h) {
    var c = ctx.cur, th = c.angle * Math.PI / 180;
    var par = Math.max(0, Math.min(1, c.parallel));
    var skewDeg = (1 - par) * 22, skew = skewDeg * Math.PI / 180;
    var A = { x: w * 0.34, y: h * 0.34 };
    var dist = Math.min(w, h) * 0.40;
    var B = { x: A.x + Math.cos(th) * dist, y: A.y + Math.sin(th) * dist };
    return {
      A: A, B: B, th: th, skew: skew, par: par,
      vert: c.angle, corr: Math.abs(c.angle - skewDeg)
    };
  },
  drawThru: function (g, P, dx, dy, color, lw) {
    var n = Math.sqrt(dx * dx + dy * dy) || 1;
    dx /= n; dy /= n;
    var L = 900;
    g.strokeStyle = color; g.lineWidth = lw;
    g.beginPath(); g.moveTo(P.x - dx * L, P.y - dy * L); g.lineTo(P.x + dx * L, P.y + dy * L); g.stroke();
  },
  wedge: function (g, P, a0, a1, r, fill, stroke) {
    g.beginPath(); g.moveTo(P.x, P.y); g.arc(P.x, P.y, r, a0, a1, false); g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.8; g.stroke(); }
  },
  tick: function (g, P, dx, dy, color) {
    var n = Math.sqrt(dx * dx + dy * dy) || 1;
    var px = -dy / n, py = dx / n;
    g.strokeStyle = color; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(P.x + dx * 18 - px * 6, P.y + dy * 18 - py * 6);
    g.lineTo(P.x + dx * 18 + px * 6, P.y + dy * 18 + py * 6);
    g.moveTo(P.x + dx * 26 - px * 6, P.y + dy * 26 - py * 6);
    g.lineTo(P.x + dx * 26 + px * 6, P.y + dy * 26 + py * 6);
    g.stroke();
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, G = this.geo(ctx, w, h), th = G.th, sk = G.skew;
    this.drawThru(g, G.A, 1, 0, T.hiB, 2.5);
    this.drawThru(g, G.B, Math.cos(sk), Math.sin(sk), T.hiB, 2.5);
    this.drawThru(g, G.A, Math.cos(th), Math.sin(th), T.hiA, 2.5);
    if (G.par > 0.7) {
      this.tick(g, G.A, 1, 0, T.hiC);
      this.tick(g, G.B, Math.cos(sk), Math.sin(sk), T.hiC);
    }
    g.fillStyle = T.hiA; g.beginPath(); g.arc(G.A.x, G.A.y, 4, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(G.B.x, G.B.y, 4, 0, Math.PI * 2); g.fill();
    g.fillStyle = T.ink1; g.font = 'bold 14px ' + T.mono;
    g.fillText('A', G.A.x - 16, G.A.y - 8); g.fillText('B', G.B.x + 8, G.B.y + 16);
    g.fillStyle = T.ink2; g.font = '12px ' + T.font;
    g.fillText('l1', G.A.x + 72, G.A.y - 10); g.fillText('l2', G.B.x + 72, G.B.y - 10);
    g.fillText('截线', G.A.x + Math.cos(th) * 70, G.A.y + Math.sin(th) * 70 + 14);
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2;
      this.wedge(g, G.A, 0, th, 24, T.hiASoft, T.hiA);
      this.wedge(g, G.A, Math.PI, Math.PI + th, 24, T.hiASoft, T.hiA);
      g.fillStyle = T.hiA; g.font = '12px ' + T.mono;
      g.fillText(ctx.fmt(G.vert, 0) + '°', G.A.x + Math.cos(th / 2) * 38, G.A.y + Math.sin(th / 2) * 38);
      g.fillText(ctx.fmt(G.vert, 0) + '°', G.A.x + Math.cos(Math.PI + th / 2) * 38, G.A.y + Math.sin(Math.PI + th / 2) * 38);
      g.font = '12px ' + T.font; g.fillText('对顶角', G.A.x - 52, G.A.y + 28);
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3;
      this.wedge(g, G.A, 0, th, 38, T.hiCSoft, T.hiC);
      this.wedge(g, G.B, sk, th, 38, T.hiCSoft, T.hiC);
      g.fillStyle = T.hiC; g.font = '12px ' + T.mono;
      g.fillText(ctx.fmt(G.vert, 0) + '°', G.A.x + Math.cos(th / 2) * 52, G.A.y + Math.sin(th / 2) * 52 - 2);
      g.fillText(ctx.fmt(G.corr, 0) + '°', G.B.x + Math.cos((sk + th) / 2) * 52, G.B.y + Math.sin((sk + th) / 2) * 52);
      g.fillStyle = T.sub; g.fillRect(w * 0.52, h * 0.04, Math.min(w * 0.46, 220), 52);
      g.font = '12px ' + T.font; g.fillStyle = T.ink1;
      g.fillText('对顶角始终相等', w * 0.54, h * 0.08);
      g.fillStyle = G.par > 0.7 ? T.hiC : T.ink2;
      g.fillText(G.par > 0.7 ? '平行:同位角也相等' : '不平行:同位角不等', w * 0.54, h * 0.14);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('parallel', 0); ctx.set('angle', 35);
      ctx.say('两条直线被一条截线所截。先转动交角,盯住对着的那一对角。');
      ctx.tween('angle', 70, 1400);
      ctx.after(1800, function () {
        ctx.reveal(1);
        ctx.say('对顶角是对着的一对角,读数始终相同。');
        ctx.tween('angle', 55, 1000);
      });
      ctx.after(3400, function () {
        ctx.reveal(2); ctx.set('parallel', 1);
        ctx.say('两线平行时,同位角也相等;内错角同样相等。');
      });
    },
    markVertical: function (ctx) { ctx.reveal(1); },
    showCorresponding: function (ctx) { ctx.reveal(2); ctx.set('parallel', 1); }
  },
  feedback: function (ctx) {
    var G = this.geo(ctx, 400, 250);
    if (ctx.stage === 0) return '交角 = ' + ctx.fmt(G.vert, 0) + '°。两条线被截线所截,点「播放演示」看哪些角不变。';
    if (ctx.stage === 1) return '对顶角都是 ' + ctx.fmt(G.vert, 0) + '°,对着的一对角始终相等。';
    if (G.par > 0.7) return '平行:对顶角 = ' + ctx.fmt(G.vert, 0) + '°,同位角 = ' + ctx.fmt(G.corr, 0) + '°,两者都守恒。';
    return '对顶角仍是 ' + ctx.fmt(G.vert, 0) + '°;不平行时同位角 = ' + ctx.fmt(G.corr, 0) + '°,不再相等。';
  },
  probe: function (ctx) { var G = this.geo(ctx, 400, 250); return { vert: G.vert, corr: G.corr }; }
};
