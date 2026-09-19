/* 场景 · 一次函数图象与平移。只经 ctx 与壳交互;颜色只用 ctx.tokens;坐标按 w/h 比例算。 */
window.__scene = {
  params: {
    k: { label: 'k', min: -4, max: 4, step: 0.1, def: 2, digits: 1 },
    b: { label: 'b', min: -8, max: 8, step: 0.1, def: 4, digits: 1 },
    d: { label: '平移量', min: -8, max: 8, step: 0.1, def: -3, digits: 1 }
  },
  stages: ['坐标系与原直线', '平移后的直线与等长台阶', '解析式与规律'],
  view: { xMin: -5, xMax: 5, yMin: -6, yMax: 8 },
  init: function (ctx) { this._t = 0; },
  map: function (w, h) {
    var v = this.view, pad = Math.min(w, h) * 0.06;
    var sx = (w - 2 * pad) / (v.xMax - v.xMin), sy = (h - 2 * pad) / (v.yMax - v.yMin);
    return { x: function (x) { return pad + (x - v.xMin) * sx; }, y: function (y) { return h - pad - (y - v.yMin) * sy; } };
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, m = this.map(w, h), v = this.view, c = ctx.cur;
    g.lineWidth = 1; g.strokeStyle = T.grid;
    for (var x = Math.ceil(v.xMin); x <= v.xMax; x++) { g.beginPath(); g.moveTo(m.x(x), m.y(v.yMin)); g.lineTo(m.x(x), m.y(v.yMax)); g.stroke(); }
    for (var y = Math.ceil(v.yMin); y <= v.yMax; y++) { g.beginPath(); g.moveTo(m.x(v.xMin), m.y(y)); g.lineTo(m.x(v.xMax), m.y(y)); g.stroke(); }
    g.strokeStyle = T.axis; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(m.x(v.xMin), m.y(0)); g.lineTo(m.x(v.xMax), m.y(0)); g.moveTo(m.x(0), m.y(v.yMin)); g.lineTo(m.x(0), m.y(v.yMax)); g.stroke();
    g.fillStyle = T.ink3; g.font = '12px ' + T.mono;
    g.fillText('x', m.x(v.xMax) - 12, m.y(0) - 6); g.fillText('y', m.x(0) + 6, m.y(v.yMax) + 12); g.fillText('O', m.x(0) - 12, m.y(0) + 14);
    var line = function (k, b, color, alpha) {
      g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = 3; g.beginPath();
      g.moveTo(m.x(v.xMin), m.y(k * v.xMin + b)); g.lineTo(m.x(v.xMax), m.y(k * v.xMax + b)); g.stroke(); g.globalAlpha = 1;
    };
    line(c.k, c.b, T.hiB, 1);
    g.fillStyle = T.hiB; g.beginPath(); g.arc(m.x(0), m.y(c.b), 5, 0, Math.PI * 2); g.fill();
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      line(c.k, c.b + c.d, T.hiA, a2);
      g.globalAlpha = a2; g.strokeStyle = T.hiA; g.lineWidth = 2; g.setLineDash([4, 4]);
      [-2, 0, 2].forEach(function (x) { var y0 = c.k * x + c.b; g.beginPath(); g.moveTo(m.x(x), m.y(y0)); g.lineTo(m.x(x), m.y(y0 + c.d)); g.stroke(); });
      g.setLineDash([]);
      g.fillStyle = T.hiA; g.beginPath(); g.arc(m.x(0), m.y(c.b + c.d), 5, 0, Math.PI * 2); g.fill();
      g.font = '12px ' + T.mono; g.fillText('d = ' + ctx.fmt(c.d), m.x(2) + 8, m.y(c.k * 2 + c.b + c.d / 2));
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3; g.font = 'bold 14px ' + T.mono;
      g.fillStyle = T.hiB; g.fillText('y = ' + ctx.fmt(c.k) + 'x + ' + ctx.fmt(c.b), w * 0.60, h * 0.10);
      g.fillStyle = T.hiA; g.fillText('y = ' + ctx.fmt(c.k) + 'x + ' + ctx.fmt(c.b + c.d), w * 0.60, h * 0.17);
      g.fillStyle = T.ink2; g.font = '12px ' + T.font; g.fillText('k 不变,只有截距 b → b + d', w * 0.60, h * 0.24);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      var d0 = ctx.cfg.values && ctx.cfg.values.d != null ? ctx.cfg.values.d : -3;
      ctx.set('d', 0);
      ctx.say('先看原直线:k 管倾斜,b 是它穿过 y 轴的位置。');
      ctx.after(1200, function () { ctx.reveal(1); ctx.tween('d', d0, 1600); ctx.say('整条直线竖直平移 d,每一点都走同样的距离。'); });
      ctx.after(3400, function () { ctx.reveal(2); ctx.say('平移后 k 一点没变,只有截距从 b 变成 b + d。'); });
    },
    shift: function (ctx, p) { ctx.reveal(1); ctx.tween('d', p && p.d != null ? Number(p.d) : ctx.target.d, 1200); },
    showEquation: function (ctx) { ctx.reveal(2); }
  },
  feedback: function (ctx) {
    var c = ctx.cur;
    if (ctx.stage === 0) return 'k = ' + ctx.fmt(c.k) + ':x 每往右 1 格,y 就变 ' + ctx.fmt(c.k) + ' 格;直线过 (0, ' + ctx.fmt(c.b) + ')。';
    if (ctx.stage === 1) return '平移量 d = ' + ctx.fmt(c.d) + ':整条直线' + (c.d >= 0 ? '上' : '下') + '移,倾斜程度一点没变。';
    return '平移只改截距:b → b + d = ' + ctx.fmt(c.b + c.d) + ';k = ' + ctx.fmt(c.k) + ' 始终不变。';
  },
  probe: function (ctx) { return { shifted_b: ctx.cur.b + ctx.cur.d }; }
};
