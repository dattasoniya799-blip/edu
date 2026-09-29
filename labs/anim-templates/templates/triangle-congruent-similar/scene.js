/* 场景 · 三角形内角和。拖 C,三角之和恒为 180°。 */
window.__scene = {
  params: {
    cx: { label: 'Cₓ', min: 0.12, max: 0.88, step: 0.01, def: 0.55, digits: 2 },
    cy: { label: 'Cᵧ', min: 0.12, max: 0.62, step: 0.01, def: 0.22, digits: 2 }
  },
  stages: ['三角形 ABC', '三个内角读数', '拼成一条平角'],
  init: function () {},
  ang: function (p, q, r) {
    var a1 = Math.atan2(p.y - q.y, p.x - q.x), a2 = Math.atan2(r.y - q.y, r.x - q.x);
    var d = a2 - a1; while (d <= -Math.PI) d += Math.PI * 2; while (d > Math.PI) d -= Math.PI * 2;
    return Math.abs(d) * 180 / Math.PI;
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, c = ctx.cur;
    var A = { x: w * 0.18, y: h * 0.72 }, B = { x: w * 0.78, y: h * 0.72 }, C = { x: w * c.cx, y: h * (0.12 + c.cy * 0.7) };
    var aA = this.ang(C, A, B), aB = this.ang(A, B, C), aC = this.ang(A, C, B);
    g.strokeStyle = T.axis; g.lineWidth = 3;
    g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.lineTo(C.x, C.y); g.closePath(); g.stroke();
    g.fillStyle = T.hiASoft; g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1;
    g.fillStyle = T.ink1; g.font = 'bold 14px ' + T.mono;
    g.fillText('A', A.x - 16, A.y + 16); g.fillText('B', B.x + 6, B.y + 16); g.fillText('C', C.x - 4, C.y - 8);
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2;
      g.fillStyle = T.hiA; g.fillText('∠A ' + ctx.fmt(aA, 0) + '°', A.x + 8, A.y - 10);
      g.fillStyle = T.hiB; g.fillText('∠B ' + ctx.fmt(aB, 0) + '°', B.x - 70, B.y - 10);
      g.fillStyle = T.hiC; g.fillText('∠C ' + ctx.fmt(aC, 0) + '°', C.x + 10, C.y + 18);
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3;
      var y = h * 0.10, x0 = w * 0.16, u = w * 0.68 / 180;
      g.fillStyle = T.hiA; g.fillRect(x0, y, aA * u, 16);
      g.fillStyle = T.hiB; g.fillRect(x0 + aA * u, y, aB * u, 16);
      g.fillStyle = T.hiC; g.fillRect(x0 + (aA + aB) * u, y, aC * u, 16);
      g.strokeStyle = T.axis; g.strokeRect(x0, y, 180 * u, 16);
      g.fillStyle = T.ink1; g.font = '13px ' + T.mono;
      g.fillText('三角拼成平角 = ' + ctx.fmt(aA + aB + aC, 0) + '°', x0, y - 8);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('cx', 0.55); ctx.set('cy', 0.22); ctx.reveal(1);
      ctx.say('先看一个锐角三角形:三个角都小于 90°,加起来是多少?');
      ctx.after(1500, function () { ctx.tween('cx', 0.16, 1400); ctx.say('把 C 拉到左边,∠C 变成钝角。另外两个角变小。'); });
      ctx.after(3300, function () { ctx.reveal(2); ctx.say('三个角无论怎么变,拼起来始终是一条平角,180°。'); });
    },
    makeObtuse: function (ctx) { ctx.reveal(1); ctx.tween('cx', 0.16, 1000); },
    makeRight: function (ctx) { ctx.reveal(1); ctx.tween('cx', 0.18, 800); ctx.tween('cy', 0.55, 800); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var c = ctx.cur, A = { x: 0.18, y: 0.72 }, B = { x: 0.78, y: 0.72 }, C = { x: c.cx, y: 0.12 + c.cy * 0.7 };
    var aA = this.ang(C, A, B), aB = this.ang(A, B, C), aC = this.ang(A, C, B);
    if (ctx.stage === 0) return '拖 C 改变三角形形状。点「播放演示」看内角和会不会变。';
    if (ctx.stage === 1) return '∠A=' + ctx.fmt(aA, 0) + '°  ∠B=' + ctx.fmt(aB, 0) + '°  ∠C=' + ctx.fmt(aC, 0) + '°。';
    return '三角之和 ' + ctx.fmt(aA + aB + aC, 0) + '°:形状变了,和不变。';
  },
  probe: function (ctx) {
    var c = ctx.cur, A = { x: 0.18, y: 0.72 }, B = { x: 0.78, y: 0.72 }, C = { x: c.cx, y: 0.12 + c.cy * 0.7 };
    return { sum: this.ang(C, A, B) + this.ang(A, B, C) + this.ang(A, C, B) };
  }
};
