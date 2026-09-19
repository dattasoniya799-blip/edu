/* 场景 · 坐标系函数族。一次 y=kx+b 与二次 y=kx²+b;只经 ctx 与壳交互。 */
window.__scene = {
  params: {
    k: { label: 'k', min: -3, max: 3, step: 0.1, def: 1.5, digits: 1 },
    b: { label: 'b', min: -6, max: 6, step: 0.1, def: 1, digits: 1 },
    family: { label: '族', min: 0, max: 1, step: 1, def: 0, digits: 0 }
  },
  stages: ['坐标系与一条曲线', '参数怎样转、怎样移', '解析式与变换规律'],
  view: { xMin: -5, xMax: 5, yMin: -6, yMax: 8 },
  init: function () {},
  map: function (w, h) {
    var v = this.view, pad = Math.min(w, h) * 0.06;
    var sx = (w - 2 * pad) / (v.xMax - v.xMin), sy = (h - 2 * pad) / (v.yMax - v.yMin);
    return { x: function (x) { return pad + (x - v.xMin) * sx; }, y: function (y) { return h - pad - (y - v.yMin) * sy; } };
  },
  fam: function (c) { return Math.max(0, Math.min(1, c.family)); },
  qk: function (k) { return Math.abs(k) < 0.08 ? (k < 0 ? -0.08 : 0.08) : k; },
  yAt: function (x, c) {
    var f = this.fam(c);
    return (1 - f) * (c.k * x + c.b) + f * (this.qk(c.k) * x * x + c.b);
  },
  drawCurve: function (g, m, v, c, bOff, color, alpha, dash) {
    var self = this;
    g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = 3;
    if (dash) g.setLineDash([5, 4]);
    g.beginPath();
    var first = true, px, py, cc = { k: c.k, b: c.b + bOff, family: c.family };
    for (px = v.xMin; px <= v.xMax; px += 0.05) {
      py = self.yAt(px, cc);
      if (py < v.yMin - 4 || py > v.yMax + 4) { first = true; continue; }
      if (first) { g.moveTo(m.x(px), m.y(py)); first = false; } else g.lineTo(m.x(px), m.y(py));
    }
    g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, m = this.map(w, h), v = this.view, c = ctx.cur, f = this.fam(c);
    var x, y;
    g.lineWidth = 1; g.strokeStyle = T.grid;
    for (x = Math.ceil(v.xMin); x <= v.xMax; x++) { g.beginPath(); g.moveTo(m.x(x), m.y(v.yMin)); g.lineTo(m.x(x), m.y(v.yMax)); g.stroke(); }
    for (y = Math.ceil(v.yMin); y <= v.yMax; y++) { g.beginPath(); g.moveTo(m.x(v.xMin), m.y(y)); g.lineTo(m.x(v.xMax), m.y(y)); g.stroke(); }
    g.strokeStyle = T.axis; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(m.x(v.xMin), m.y(0)); g.lineTo(m.x(v.xMax), m.y(0)); g.moveTo(m.x(0), m.y(v.yMin)); g.lineTo(m.x(0), m.y(v.yMax)); g.stroke();
    g.fillStyle = T.ink3; g.font = '12px ' + T.mono;
    g.fillText('x', m.x(v.xMax) - 12, m.y(0) - 6); g.fillText('y', m.x(0) + 6, m.y(v.yMax) + 12); g.fillText('O', m.x(0) - 12, m.y(0) + 14);
    this.drawCurve(g, m, v, c, 0, T.hiB, 1, false);
    g.fillStyle = T.hiB; g.beginPath(); g.arc(m.x(0), m.y(c.b), 5, 0, Math.PI * 2); g.fill();
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      this.drawCurve(g, m, v, c, -c.b, T.hiA, a2, true);
      g.globalAlpha = a2; g.strokeStyle = T.hiA; g.lineWidth = 2; g.setLineDash([4, 4]);
      var xs = [-2, 0, 2], i, y0, y1;
      for (i = 0; i < xs.length; i++) {
        y0 = this.yAt(xs[i], { k: c.k, b: 0, family: c.family });
        y1 = this.yAt(xs[i], c);
        g.beginPath(); g.moveTo(m.x(xs[i]), m.y(y0)); g.lineTo(m.x(xs[i]), m.y(y1)); g.stroke();
      }
      g.setLineDash([]);
      g.fillStyle = T.hiA; g.font = '12px ' + T.mono;
      g.fillText('b = ' + ctx.fmt(c.b), m.x(2) + 8, m.y((this.yAt(2, c) + this.yAt(2, { k: c.k, b: 0, family: c.family })) / 2));
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3; g.font = 'bold 14px ' + T.mono;
      g.fillStyle = T.hiB;
      if (f < 0.5) g.fillText('y = ' + ctx.fmt(c.k) + 'x + ' + ctx.fmt(c.b), w * 0.52, h * 0.10);
      else g.fillText('y = ' + ctx.fmt(this.qk(c.k)) + 'x² + ' + ctx.fmt(c.b), w * 0.52, h * 0.10);
      g.fillStyle = T.ink2; g.font = '12px ' + T.font;
      g.fillText(f < 0.5 ? 'k 管倾斜,b 只平移' : 'k 管开口,b 只平移', w * 0.52, h * 0.18);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('family', 0); ctx.set('b', 1); ctx.set('k', 0.4);
      ctx.say('先看一次函数:k 管倾斜,直线绕着截距转。');
      ctx.tween('k', 2.6, 1400);
      ctx.after(1800, function () {
        ctx.reveal(1); ctx.set('family', 1); ctx.set('k', 0.4);
        ctx.tween('k', 1.6, 1400);
        ctx.say('换成二次函数:同一个 k 现在管开口大小和方向。');
      });
      ctx.after(3600, function () {
        ctx.reveal(2); ctx.tween('b', -2, 1200);
        ctx.say('再拖 b:整条图象上下平移,倾斜或开口一点没变。');
      });
    },
    switchFamily: function (ctx, p) {
      ctx.reveal(1);
      ctx.set('family', p && p.family != null ? Number(p.family) : 1);
    },
    showFormula: function (ctx) { ctx.reveal(2); }
  },
  feedback: function (ctx) {
    var c = ctx.cur, f = this.fam(c), kind = f < 0.5 ? '一次' : '二次';
    if (ctx.stage === 0) return '族 = ' + kind + ',k = ' + ctx.fmt(c.k) + ',b = ' + ctx.fmt(c.b) + ':过 (0, ' + ctx.fmt(c.b) + ')。';
    if (ctx.stage === 1) return 'k = ' + ctx.fmt(c.k) + (f < 0.5 ? ':直线变陡或变缓;' : ':开口变尖或变扁;') + '虚线是 b = 0 的参照。';
    return 'b = ' + ctx.fmt(c.b) + ':整条' + kind + '图象' + (c.b >= 0 ? '上' : '下') + '移。k 管形状,b 只平移,形状不变。';
  },
  probe: function (ctx) { return { y1: this.yAt(1, ctx.cur) }; }
};
