/* 场景 · 光的反射。入射角 i = 反射角。 */
window.__scene = {
  params: {
    i: { label: '入射角', min: 10, max: 70, step: 1, def: 35, digits: 0 }
  },
  stages: ['镜面、法线与入射光线', '反射光线', '两角读数'],
  init: function () {},
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, i = ctx.cur.i * Math.PI / 180;
    var ox = w * 0.50, oy = h * 0.70, L = Math.min(w, h) * 0.42;
    g.strokeStyle = T.axis; g.lineWidth = 4; g.beginPath(); g.moveTo(w * 0.12, oy); g.lineTo(w * 0.88, oy); g.stroke();
    g.fillStyle = T.ink2; g.font = '12px ' + T.font; g.fillText('镜面', w * 0.80, oy + 18);
    g.strokeStyle = T.hiC; g.lineWidth = 1.6; g.setLineDash([5, 4]);
    g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox, oy - L); g.stroke(); g.setLineDash([]);
    g.fillStyle = T.hiC; g.fillText('法线', ox + 8, oy - L + 4);
    var ix = ox - Math.sin(i) * L, iy = oy - Math.cos(i) * L;
    var rx = ox + Math.sin(i) * L, ry = oy - Math.cos(i) * L;
    g.strokeStyle = T.hiA; g.lineWidth = 3;
    g.beginPath(); g.moveTo(ix, iy); g.lineTo(ox, oy); g.stroke();
    g.fillStyle = T.hiA; g.beginPath(); g.moveTo(ox - 8, oy - 14); g.lineTo(ox, oy); g.lineTo(ox - 16, oy - 4); g.fill();
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2; g.strokeStyle = T.hiB; g.lineWidth = 3;
      g.beginPath(); g.moveTo(ox, oy); g.lineTo(rx, ry); g.stroke();
      g.fillStyle = T.hiB; g.beginPath(); g.moveTo(rx - 6, ry + 12); g.lineTo(rx, ry); g.lineTo(rx - 14, ry + 2); g.fill();
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3;
      g.fillStyle = T.hiA; g.font = 'bold 14px ' + T.mono;
      g.fillText('入射角 i = ' + ctx.fmt(ctx.cur.i, 0) + '°', w * 0.10, h * 0.16);
      g.fillStyle = T.hiB; g.fillText('反射角 r = ' + ctx.fmt(ctx.cur.i, 0) + '°', w * 0.58, h * 0.16);
      g.fillStyle = T.ink2; g.font = '12px ' + T.font;
      g.fillText('角是光线与法线的夹角,不是与镜面的夹角', w * 0.18, h * 0.88);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('i', 20); ctx.reveal(1);
      ctx.say('先看小入射角。反射光线在法线另一侧,两角相等。');
      ctx.tween('i', 55, 1800);
      ctx.after(2000, function () { ctx.reveal(2); ctx.say('入射角变大,反射角跟着变大,永远相等。量的是跟法线的夹角。'); });
    },
    setAngle: function (ctx, p) { ctx.reveal(1); ctx.tween('i', p && p.deg != null ? Number(p.deg) : ctx.target.i, 900); },
    showAngles: function (ctx) { ctx.reveal(2); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    if (ctx.stage === 0) return '橙色是入射光线。点「播放演示」看法线另一侧怎么对称。';
    if (ctx.stage === 1) return '反射光线已经画出。两个角都从法线量起。';
    return 'i = r = ' + ctx.fmt(ctx.cur.i, 0) + '°。入射角变,反射角同步变,不会自己变小。';
  },
  probe: function (ctx) { return { i: ctx.cur.i, r: ctx.cur.i }; }
};
