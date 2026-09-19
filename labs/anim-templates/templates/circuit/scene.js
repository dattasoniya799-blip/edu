/* 场景 · 串并联电流。U=3 V;串联 I=U/(R1+R2);并联 I1=U/R1。 */
window.__scene = {
  params: {
    p: { label: '并联', min: 0, max: 1, step: 0.05, def: 0, digits: 2 },
    R1: { label: 'R₁', min: 5, max: 20, step: 1, def: 10, digits: 0 },
    R2: { label: 'R₂', min: 5, max: 20, step: 1, def: 10, digits: 0 }
  },
  stages: ['电路与电流路径', '各处电流读数', '串并联规律'],
  init: function () {},
  model: function (c) {
    var U = 3, Is = U / (c.R1 + c.R2), I1p = U / c.R1, I2p = U / c.R2;
    var I1 = Is * (1 - c.p) + I1p * c.p, I2 = Is * (1 - c.p) + I2p * c.p;
    var It = Is * (1 - c.p) + (I1p + I2p) * c.p;
    return { I1: I1, I2: I2, It: It };
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, c = ctx.cur, M = this.model(c), split = 30 + c.p * 50;
    var x1 = w * 0.18, x2 = w * 0.82, y0 = h * 0.42, y1 = y0 - split, y2 = y0 + split;
    g.strokeStyle = T.axis; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x1, y0); g.lineTo(x1, y1); g.lineTo(x2, y1); g.lineTo(x2, y0); g.stroke();
    g.beginPath(); g.moveTo(x1, y0); g.lineTo(x1, y2); g.lineTo(x2, y2); g.lineTo(x2, y0); g.stroke();
    g.fillStyle = T.hiA; g.fillRect(w * 0.40, y1 - 10, 50, 20);
    g.fillStyle = T.hiB; g.fillRect(w * 0.40, y2 - 10, 50, 20);
    g.fillStyle = T.ink1; g.font = '12px ' + T.mono;
    g.fillText('灯1', w * 0.41, y1 - 14); g.fillText('灯2', w * 0.41, y2 + 24);
    g.fillStyle = T.hiC; g.fillRect(x1 - 16, y0 - 12, 20, 24);
    g.fillStyle = T.ink1; g.fillText('电源', x1 - 22, y0 - 18);
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2; g.font = '13px ' + T.mono;
      g.fillStyle = T.hiC; g.fillText('I干 ' + ctx.fmt(M.It, 2) + ' A', w * 0.70, y0 - 8);
      g.fillStyle = T.hiA; g.fillText('I₁ ' + ctx.fmt(M.I1, 2) + ' A', w * 0.62, y1 - 16);
      g.fillStyle = T.hiB; g.fillText('I₂ ' + ctx.fmt(M.I2, 2) + ' A', w * 0.62, y2 + 28);
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3;
      g.fillStyle = T.sub; g.fillRect(w * 0.08, h * 0.72, w * 0.84, h * 0.20);
      g.fillStyle = T.ink1; g.font = '13px ' + T.font;
      g.fillText(c.p < 0.5 ? '串联为主:一条路,I干 = I₁ = I₂,电流不会在灯上被用掉。' : '并联为主:节点分流,I干 = I₁ + I₂。', w * 0.10, h * 0.82);
      g.font = '12px ' + T.mono; g.fillStyle = T.ink2;
      g.fillText('I干=' + ctx.fmt(M.It, 2) + '  I₁+I₂=' + ctx.fmt(M.I1 + M.I2, 2), w * 0.10, h * 0.90);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('p', 0); ctx.reveal(1);
      ctx.say('先串联:两个灯共用一条路,三处电流表读数相同。');
      ctx.after(1600, function () { ctx.tween('p', 1, 1600); ctx.say('改成并联:电流在节点分开,两支路相加等于干路。'); });
      ctx.after(3600, function () { ctx.reveal(2); ctx.say('认电路先看电流能不能分叉:不分叉是串,分叉是并。'); });
    },
    toSeries: function (ctx) { ctx.reveal(1); ctx.tween('p', 0, 900); },
    toParallel: function (ctx) { ctx.reveal(2); ctx.tween('p', 1, 900); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var M = this.model(ctx.cur);
    if (ctx.stage === 0) return '两个灯、一个电源。点「播放演示」看串并联电流怎么走。';
    if (ctx.stage === 1) return 'I干=' + ctx.fmt(M.It, 2) + ' A, I₁=' + ctx.fmt(M.I1, 2) + ' A, I₂=' + ctx.fmt(M.I2, 2) + ' A。';
    return ctx.cur.p < 0.5 ? '串联时电流处处相等。' : '并联时干路电流等于两支路之和。';
  },
  probe: function (ctx) { return this.model(ctx.cur); }
};
