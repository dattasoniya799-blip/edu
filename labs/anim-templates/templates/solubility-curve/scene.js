/* 场景 · 溶解度曲线(近似 KNO3: S≈13+0.6T+0.016T²)。100 g 水。 */
window.__scene = {
  params: {
    T: { label: '温度', min: 0, max: 80, step: 1, def: 20, digits: 0 },
    m: { label: '溶质 g', min: 0, max: 160, step: 2, def: 20, digits: 0 }
  },
  stages: ['坐标轴与溶解度曲线', '当前工作点', '饱和判断与结晶'],
  init: function () {},
  S: function (T) { return 13 + 0.6 * T + 0.016 * T * T; },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, c = ctx.cur, S = this.S(c.T);
    var x0 = w * 0.10, y0 = h * 0.82, gw = w * 0.56, gh = h * 0.68;
    var X = function (t) { return x0 + t / 80 * gw; };
    var Y = function (s) { return y0 - s / 180 * gh; };
    g.strokeStyle = T.axis; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x0, y0 - gh); g.lineTo(x0, y0); g.lineTo(x0 + gw + 8, y0); g.stroke();
    g.fillStyle = T.ink2; g.font = '11px ' + T.mono; g.fillText('T / ℃', x0 + gw - 10, y0 + 16); g.fillText('S / g', x0 - 28, y0 - gh + 10);
    var t;
    g.strokeStyle = T.hiB; g.lineWidth = 2.6; g.beginPath();
    for (t = 0; t <= 80; t += 2) { var yy = Y(this.S(t)); if (t === 0) g.moveTo(X(t), yy); else g.lineTo(X(t), yy); }
    g.stroke();
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2;
      g.strokeStyle = T.hiA; g.setLineDash([4, 3]);
      g.beginPath(); g.moveTo(X(c.T), y0); g.lineTo(X(c.T), Y(Math.max(c.m, S))); g.stroke();
      g.setLineDash([]);
      g.fillStyle = T.hiA; g.beginPath(); g.arc(X(c.T), Y(c.m), 5, 0, Math.PI * 2); g.fill();
      g.fillStyle = T.hiB; g.beginPath(); g.arc(X(c.T), Y(S), 4, 0, Math.PI * 2); g.fill();
      g.font = '12px ' + T.mono; g.fillStyle = T.hiB; g.fillText('曲线 S=' + ctx.fmt(S, 0) + ' g', X(c.T) + 8, Y(S) - 8);
      g.fillStyle = T.hiA; g.fillText('加入 m=' + ctx.fmt(c.m, 0) + ' g', X(c.T) + 8, Y(c.m) + 14);
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3;
      var state = c.m < S - 1 ? 'unsat' : (c.m > S + 1 ? 'over' : 'sat');
      g.fillStyle = T.sub; g.fillRect(w * 0.70, h * 0.10, w * 0.26, h * 0.44);
      g.font = '13px ' + T.font;
      g.fillStyle = state === 'unsat' ? T.hiB : (state === 'over' ? T.hiA : T.hiC);
      g.fillText(state === 'unsat' ? '不饱和' : (state === 'over' ? '有固体析出' : '刚好饱和'), w * 0.72, h * 0.18);
      g.fillStyle = T.ink1; g.font = '12px ' + T.mono;
      g.fillText('还可溶 ' + ctx.fmt(Math.max(0, S - c.m), 0) + ' g', w * 0.72, h * 0.28);
      g.fillText('析出 ' + ctx.fmt(Math.max(0, c.m - S), 0) + ' g', w * 0.72, h * 0.36);
      g.fillStyle = T.ink2; g.font = '12px ' + T.font;
      g.fillText(state === 'over' ? '降温或蒸发都会让点相对曲线更高' : '升温让曲线升高,点容易回到曲线下', w * 0.70, h * 0.62);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('T', 20); ctx.set('m', 16); ctx.reveal(1);
      ctx.say('20 ℃ 时曲线大约 32 g。现在只加了 16 g,点在曲线下方,还能再溶。');
      ctx.after(1600, function () { ctx.tween('m', 50, 1400); ctx.say('溶质加到 50 g,点穿过曲线,多出来的固体溶不下。'); });
      ctx.after(3400, function () { ctx.reveal(2); ctx.tween('T', 10, 1200); ctx.say('再降温:曲线下降,析出更多。受温度影响大的固体用降温结晶。'); });
    },
    saturate: function (ctx) { ctx.reveal(1); ctx.tween('m', this_(ctx).S(ctx.cur.T), 1000); },
    cool: function (ctx) { ctx.reveal(2); ctx.tween('T', Math.max(0, ctx.cur.T - 20), 1000); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var c = ctx.cur, S = this.S(c.T);
    if (ctx.stage === 0) return '溶解度是 100 g 溶剂里、该温度下刚好饱和时溶质的质量。';
    if (ctx.stage === 1) return ctx.fmt(c.T, 0) + ' ℃ 曲线读数 ' + ctx.fmt(S, 0) + ' g,加入 ' + ctx.fmt(c.m, 0) + ' g。';
    if (c.m < S - 1) return '点在曲线下:不饱和,最多还能再溶 ' + ctx.fmt(S - c.m, 0) + ' g。';
    if (c.m > S + 1) return '点在曲线上:多出的 ' + ctx.fmt(c.m - S, 0) + ' g 会以固体析出。';
    return '刚好落在曲线上:饱和溶液。';
  },
  probe: function (ctx) { return { S: this.S(ctx.cur.T), m: ctx.cur.m }; }
};
function this_() { return window.__scene; }
