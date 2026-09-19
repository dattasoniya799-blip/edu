/* 场景 · 垂径定理。半径 1,弦心距 d,半弦 = sqrt(1-d²)。 */
window.__scene = {
  params: {
    d: { label: '弦心距', min: 0.05, max: 0.85, step: 0.01, def: 0.4, digits: 2 }
  },
  stages: ['圆与弦', '垂直直径与垂足', '两半弦等长'],
  init: function () {},
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, R = Math.min(w, h) * 0.32, ox = w * 0.42, oy = h * 0.50, d = ctx.cur.d;
    var half = Math.sqrt(Math.max(0, 1 - d * d)), y = oy + d * R, x1 = ox - half * R, x2 = ox + half * R;
    g.strokeStyle = T.axis; g.lineWidth = 2; g.beginPath(); g.arc(ox, oy, R, 0, Math.PI * 2); g.stroke();
    g.fillStyle = T.ink1; g.beginPath(); g.arc(ox, oy, 4, 0, Math.PI * 2); g.fill();
    g.font = '12px ' + T.mono; g.fillText('O', ox + 6, oy - 6);
    g.strokeStyle = T.hiA; g.lineWidth = 3; g.beginPath(); g.moveTo(x1, y); g.lineTo(x2, y); g.stroke();
    g.fillStyle = T.hiA; g.beginPath(); g.arc(x1, y, 4, 0, Math.PI * 2); g.arc(x2, y, 4, 0, Math.PI * 2); g.fill();
    g.fillText('A', x1 - 14, y - 6); g.fillText('B', x2 + 6, y - 6);
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2; g.strokeStyle = T.hiC; g.lineWidth = 2; g.setLineDash([5, 4]);
      g.beginPath(); g.moveTo(ox, oy - R); g.lineTo(ox, oy + R); g.stroke(); g.setLineDash([]);
      g.fillStyle = T.hiC; g.beginPath(); g.arc(ox, y, 5, 0, Math.PI * 2); g.fill();
      g.fillText('M', ox + 8, y + 16); g.fillText('直径 ⊥ 弦', ox + 14, oy - R + 14);
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3; g.fillStyle = T.sub; g.fillRect(w * 0.70, h * 0.16, w * 0.26, h * 0.36);
      g.fillStyle = T.ink1; g.font = '13px ' + T.mono;
      g.fillText('AM = ' + ctx.fmt(half, 2), w * 0.72, h * 0.26);
      g.fillText('MB = ' + ctx.fmt(half, 2), w * 0.72, h * 0.34);
      g.fillStyle = T.hiB; g.fillText('AM = MB', w * 0.72, h * 0.44);
      g.fillStyle = T.ink2; g.font = '12px ' + T.font; g.fillText('垂径平分弦', w * 0.72, h * 0.52);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('d', 0.2); ctx.reveal(1);
      ctx.say('直径垂直于弦,垂足 M 在弦上。先看弦比较靠近圆心的时候。');
      ctx.after(1400, function () { ctx.tween('d', 0.7, 1600); ctx.say('把弦推远:弦变短,但 M 仍然是中点。'); });
      ctx.after(3400, function () { ctx.reveal(2); ctx.say('AM 与 MB 始终相等。垂直于弦的直径平分这条弦。'); });
    },
    nearCenter: function (ctx) { ctx.reveal(1); ctx.tween('d', 0.12, 900); },
    showSplit: function (ctx) { ctx.reveal(2); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var half = Math.sqrt(Math.max(0, 1 - ctx.cur.d * ctx.cur.d));
    if (ctx.stage === 0) return '橙色是弦。点「播放演示」看直径怎样平分它。';
    if (ctx.stage === 1) return 'OM ⊥ AB。垂足在弦上,不是在延长线上。';
    return 'AM = MB = ' + ctx.fmt(half, 2) + '。弦心距变了,平分关系不变。';
  },
  probe: function (ctx) { return { half: Math.sqrt(Math.max(0, 1 - ctx.cur.d * ctx.cur.d)) }; }
};
