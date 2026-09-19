/* 场景 · 二次函数与直线相交。抛物线 y=ax²+bx+c 与直线 y=kx+m;交点由 ax²+(b−k)x+(c−m)=0 解出。 */
window.__scene = {
  params: {
    a: { label: 'a', min: -3, max: 3, step: 0.1, def: 1, digits: 1 },
    b: { label: 'b', min: -6, max: 6, step: 0.1, def: 0, digits: 1 },
    c: { label: 'c', min: -6, max: 6, step: 0.1, def: -2, digits: 1 },
    k: { label: 'k', min: -4, max: 4, step: 0.1, def: 1, digits: 1 },
    m: { label: 'm', min: -8, max: 8, step: 0.1, def: 1, digits: 1 }
  },
  stages: ['抛物线与顶点', '直线与交点', '联立方程与判别式'],
  view: { xMin: -6, xMax: 6, yMin: -6, yMax: 8 },
  init: function () {},
  map: function (w, h) {
    var v = this.view, pad = Math.min(w, h) * 0.06;
    var sx = (w - 2 * pad) / (v.xMax - v.xMin), sy = (h - 2 * pad) / (v.yMax - v.yMin);
    return { x: function (x) { return pad + (x - v.xMin) * sx; }, y: function (y) { return h - pad - (y - v.yMin) * sy; } };
  },
  safeA: function (a) { return Math.abs(a) < 0.1 ? (a < 0 ? -0.1 : 0.1) : a; },
  solve: function (c) {
    var a = this.safeA(c.a), B = c.b - c.k, C = c.c - c.m;
    var D = B * B - 4 * a * C;
    var roots = [];
    if (D >= 0) { var s = Math.sqrt(D); roots = [(-B - s) / (2 * a), (-B + s) / (2 * a)]; if (D === 0) roots = [roots[0]]; }
    return { D: D, roots: roots, a: a, B: B, C: C };
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, m = this.map(w, h), v = this.view, c = ctx.cur, a = this.safeA(c.a);
    g.lineWidth = 1; g.strokeStyle = T.grid;
    for (var x = Math.ceil(v.xMin); x <= v.xMax; x++) { g.beginPath(); g.moveTo(m.x(x), m.y(v.yMin)); g.lineTo(m.x(x), m.y(v.yMax)); g.stroke(); }
    for (var y = Math.ceil(v.yMin); y <= v.yMax; y++) { g.beginPath(); g.moveTo(m.x(v.xMin), m.y(y)); g.lineTo(m.x(v.xMax), m.y(y)); g.stroke(); }
    g.strokeStyle = T.axis; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(m.x(v.xMin), m.y(0)); g.lineTo(m.x(v.xMax), m.y(0)); g.moveTo(m.x(0), m.y(v.yMin)); g.lineTo(m.x(0), m.y(v.yMax)); g.stroke();
    g.fillStyle = T.ink3; g.font = '12px ' + T.mono; g.fillText('x', m.x(v.xMax) - 12, m.y(0) - 6); g.fillText('y', m.x(0) + 6, m.y(v.yMax) + 12);
    // 抛物线
    g.strokeStyle = T.hiB; g.lineWidth = 3; g.beginPath();
    var first = true;
    for (var px = v.xMin; px <= v.xMax; px += 0.05) {
      var py = a * px * px + c.b * px + c.c;
      if (py < v.yMin - 5 || py > v.yMax + 5) { first = true; continue; }
      if (first) { g.moveTo(m.x(px), m.y(py)); first = false; } else g.lineTo(m.x(px), m.y(py));
    }
    g.stroke();
    var vx = -c.b / (2 * a), vy = a * vx * vx + c.b * vx + c.c;
    g.fillStyle = T.hiB; g.beginPath(); g.arc(m.x(vx), m.y(vy), 5, 0, Math.PI * 2); g.fill();
    g.font = '12px ' + T.mono; g.fillText('顶点 (' + ctx.fmt(vx) + ', ' + ctx.fmt(vy) + ')', m.x(vx) + 8, m.y(vy) + (a > 0 ? 16 : -8));
    var a2 = ctx.stageAlpha(1), sol = this.solve(c);
    if (a2 > 0.01) {
      g.globalAlpha = a2; g.strokeStyle = T.hiA; g.lineWidth = 3; g.beginPath();
      g.moveTo(m.x(v.xMin), m.y(c.k * v.xMin + c.m)); g.lineTo(m.x(v.xMax), m.y(c.k * v.xMax + c.m)); g.stroke();
      g.fillStyle = T.hiC;
      sol.roots.forEach(function (r) {
        var ry = c.k * r + c.m;
        g.beginPath(); g.arc(m.x(r), m.y(ry), 6, 0, Math.PI * 2); g.fill();
        g.fillText('(' + ctx.fmt(r) + ', ' + ctx.fmt(ry) + ')', m.x(r) + 8, m.y(ry) - 8);
      });
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3;
      var lines = ['联立:' + ctx.fmt(sol.a) + 'x² + ' + ctx.fmt(sol.B) + 'x + ' + ctx.fmt(sol.C) + ' = 0',
        'Δ = ' + ctx.fmt(sol.D, 2) + (sol.D > 0.001 ? ' > 0 → 2 个交点' : sol.D < -0.001 ? ' < 0 → 无交点' : ' = 0 → 相切,1 个交点')];
      g.font = 'bold 13px ' + T.mono; g.fillStyle = T.ink1;
      g.fillStyle = T.sub; g.fillRect(w * 0.03, h * 0.03, Math.min(w * 0.62, 360), 46);
      g.fillStyle = T.ink1; g.fillText(lines[0], w * 0.04, h * 0.03 + 18);
      g.fillStyle = T.hiC; g.fillText(lines[1], w * 0.04, h * 0.03 + 38);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      var m0 = ctx.cfg.values && ctx.cfg.values.m != null ? ctx.cfg.values.m : 1;
      ctx.set('m', 8);
      ctx.say('先看抛物线:a 管开口,顶点在对称轴上。');
      ctx.after(1000, function () { ctx.reveal(1); ctx.tween('m', m0, 2200); ctx.say('直线从上往下平移,看它与抛物线相遇几次。'); });
      ctx.after(3600, function () { ctx.reveal(2); ctx.say('交点个数就是联立后一元二次方程的实根个数,由 Δ 的符号决定。'); });
    },
    drawLine: function (ctx) { ctx.reveal(1); },
    showDelta: function (ctx) { ctx.reveal(2); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var c = ctx.cur, sol = this.solve(c);
    if (ctx.stage === 0) return 'a = ' + ctx.fmt(c.a) + (c.a > 0 ? ' > 0,开口向上' : ' < 0,开口向下') + ';对称轴 x = ' + ctx.fmt(-c.b / (2 * this.safeA(c.a))) + '。';
    var n = sol.D > 0.001 ? 2 : sol.D < -0.001 ? 0 : 1;
    if (ctx.stage === 1) return '直线 y = ' + ctx.fmt(c.k) + 'x + ' + ctx.fmt(c.m) + ' 与抛物线有 ' + n + ' 个交点。';
    return 'Δ = ' + ctx.fmt(sol.D, 2) + (n === 2 ? ' > 0:两个交点。' : n === 1 ? ' = 0:恰好相切,只有一个交点。' : ' < 0:直线与抛物线不相交。');
  },
  probe: function (ctx) { return { delta: this.solve(ctx.cur).D }; }
};
