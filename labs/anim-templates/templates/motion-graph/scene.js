/* 场景 · s-t / v-t。内部时间 t 推进小车;s=v·t。 */
window.__scene = {
  params: {
    v: { label: 'v', min: 0, max: 5, step: 0.1, def: 2, digits: 1 },
    t: { label: 't', min: 0, max: 6, step: 0.05, def: 0, digits: 2, hidden: true }
  },
  stages: ['轨道与小车', 's-t 图像', 'v-t 图像对照'],
  TRACK: 12,
  init: function () {},
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, c = ctx.cur, s = Math.min(this.TRACK, c.v * c.t);
    var pad = w * 0.05, y0 = h * 0.22, scale = (w - 2 * pad) / this.TRACK;
    g.strokeStyle = T.axis; g.lineWidth = 3; g.beginPath(); g.moveTo(pad, y0); g.lineTo(w - pad, y0); g.stroke();
    g.fillStyle = T.ink3; g.font = '11px ' + T.mono;
    for (var i = 0; i <= this.TRACK; i += 2) { g.fillText(i + ' m', pad + i * scale - 8, y0 + 16); }
    var cx = pad + s * scale, ch = 22, cw = 36;
    g.fillStyle = T.hiA; g.fillRect(cx - cw / 2, y0 - ch - 4, cw, ch);
    g.fillStyle = T.ink1; g.beginPath(); g.arc(cx - 10, y0 - 2, 4, 0, Math.PI * 2); g.arc(cx + 10, y0 - 2, 4, 0, Math.PI * 2); g.fill();
    g.fillStyle = T.hiA; g.font = 'bold 12px ' + T.mono; g.fillText('v=' + ctx.fmt(c.v) + ' m/s', cx - 24, y0 - ch - 10);
    var gx = pad, gy = h * 0.36, gw = w * 0.42, gh = h * 0.52;
    var plot = function (x0, y0b, title, xlabel, ylabel, yMax, series, yNow, col, dashedH) {
      g.fillStyle = T.sub; g.fillRect(x0, y0b, gw, gh);
      g.strokeStyle = T.axis; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(x0 + 28, y0b + 16); g.lineTo(x0 + 28, y0b + gh - 22); g.lineTo(x0 + gw - 10, y0b + gh - 22); g.stroke();
      g.fillStyle = T.ink2; g.font = '12px ' + T.font; g.fillText(title, x0 + 36, y0b + 14);
      g.font = '11px ' + T.mono; g.fillText(xlabel, x0 + gw - 22, y0b + gh - 6); g.fillText(ylabel, x0 + 4, y0b + 14);
      var X = function (t) { return x0 + 28 + t / 6 * (gw - 42); };
      var Y = function (y) { return y0b + gh - 22 - (y / yMax) * (gh - 42); };
      g.strokeStyle = col; g.lineWidth = 2.4; g.beginPath();
      for (var t = 0; t <= 6.01; t += 0.1) {
        var yy = series(t);
        if (t === 0) g.moveTo(X(t), Y(yy)); else g.lineTo(X(t), Y(yy));
      }
      g.stroke();
      g.fillStyle = col; g.beginPath(); g.arc(X(c.t), Y(yNow), 4, 0, Math.PI * 2); g.fill();
      if (dashedH != null) {
        g.strokeStyle = T.hiC; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(x0 + 28, Y(dashedH)); g.lineTo(x0 + gw - 10, Y(dashedH)); g.stroke(); g.setLineDash([]);
      }
    };
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2;
      plot(gx, gy, 's-t 图', 't', 's', 30, function (t) { return c.v * t; }, s, T.hiA, null);
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3;
      plot(w * 0.52, gy, 'v-t 图', 't', 'v', 5, function () { return c.v; }, c.v, T.hiB, c.v);
      g.fillStyle = T.ink2; g.font = '12px ' + T.font;
      g.fillText('s-t 斜率 = v = v-t 高度', w * 0.54, h * 0.33);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('t', 0); ctx.set('v', 1.2); ctx.reveal(1);
      ctx.say('慢速匀速:s-t 是较缓的斜线。斜线不是爬坡,是路程随时间均匀增加。');
      ctx.tween('t', 2.4, 1800);
      ctx.after(2000, function () { ctx.set('t', 0); ctx.tween('v', 3.6, 800); ctx.say('速度加大:同一时间里路程更多,s-t 更陡。'); ctx.tween('t', 2.4, 1600); });
      ctx.after(4200, function () { ctx.reveal(2); ctx.say('v-t 是水平线,高度就是速度,和 s-t 的斜率是同一个数。'); });
    },
    speedUp: function (ctx) { ctx.reveal(1); ctx.tween('v', 4, 900); },
    stop: function (ctx) { ctx.reveal(2); ctx.tween('v', 0, 900); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var c = ctx.cur, s = Math.min(12, c.v * c.t);
    if (ctx.stage === 0) return '小车速度 ' + ctx.fmt(c.v) + ' m/s。点「播放演示」看它怎么在图上留下痕迹。';
    if (ctx.stage === 1) return 't = ' + ctx.fmt(c.t, 1) + ' s 时 s = ' + ctx.fmt(s) + ' m。s-t 越陡,速度越大。';
    return 'v-t 高度 ' + ctx.fmt(c.v) + ' m/s,就是 s-t 的斜率。两张图读的是同一个速度。';
  },
  probe: function (ctx) { return { s: ctx.cur.v * ctx.cur.t }; }
};
