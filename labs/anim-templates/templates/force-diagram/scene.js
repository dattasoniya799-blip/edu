/* 场景 · 二力平衡。同一直线等大反向则合力为零。 */
window.__scene = {
  params: {
    FL: { label: 'F左', min: 0, max: 8, step: 0.5, def: 4, digits: 1 },
    FR: { label: 'F右', min: 0, max: 8, step: 0.5, def: 4, digits: 1 },
    x: { label: '位置', min: -2, max: 2, step: 0.05, def: 0, digits: 2, hidden: true }
  },
  stages: ['木块与两个力', '合力条', '平衡判据'],
  init: function () {},
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, c = ctx.cur, net = c.FR - c.FL, cx = w * (0.5 + c.x * 0.12), cy = h * 0.48;
    g.strokeStyle = T.axis; g.lineWidth = 3; g.beginPath(); g.moveTo(w * 0.08, cy + 30); g.lineTo(w * 0.92, cy + 30); g.stroke();
    g.fillStyle = T.hiC; g.fillRect(cx - 28, cy - 18, 56, 36);
    g.fillStyle = T.ink1; g.font = 'bold 13px ' + T.mono; g.fillText('木块', cx - 16, cy + 4);
    var arrow = function (x0, dir, F, col, lab) {
      if (F < 0.05) return;
      var L = F * 18; g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x0, cy); g.lineTo(x0 + dir * L, cy); g.stroke();
      g.beginPath(); g.moveTo(x0 + dir * L, cy); g.lineTo(x0 + dir * L - dir * 10, cy - 5); g.lineTo(x0 + dir * L - dir * 10, cy + 5); g.fill();
      g.font = '12px ' + T.mono; g.fillText(lab + ' ' + ctx.fmt(F) + 'N', x0 + dir * 8, cy - 12);
    };
    arrow(cx - 30, -1, c.FL, T.hiA, 'F左'); arrow(cx + 30, 1, c.FR, T.hiB, 'F右');
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2;
      var mid = w * 0.5, by = h * 0.72, u = 16;
      g.fillStyle = T.ink2; g.font = '12px ' + T.font; g.fillText('合力', mid - 80, by - 8);
      g.fillStyle = net >= 0 ? T.hiB : T.hiA;
      g.fillRect(Math.min(mid, mid + net * u), by, Math.abs(net) * u, 10);
      g.strokeStyle = T.axis; g.beginPath(); g.moveTo(mid, by - 4); g.lineTo(mid, by + 14); g.stroke();
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3; g.fillStyle = T.sub; g.fillRect(w * 0.08, h * 0.08, w * 0.84, 40);
      g.fillStyle = Math.abs(net) < 0.15 ? T.hiB : T.hiA; g.font = 'bold 14px ' + T.font;
      g.fillText(Math.abs(net) < 0.15 ? '二力平衡:合力为 0,运动状态不变' : ('合力 ' + ctx.fmt(net) + ' N,木块向' + (net > 0 ? '右' : '左') + '加速'), w * 0.10, h * 0.14);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('FL', 2); ctx.set('FR', 5); ctx.set('x', 0); ctx.reveal(1);
      ctx.say('右力更大:合力向右,木块会向右加速。力是改变运动的原因,不是维持运动的原因。');
      ctx.tween('x', 1.2, 1400);
      ctx.after(1600, function () { ctx.tween('FL', 5, 1200); ctx.tween('x', 1.2, 200); ctx.say('把左力也加到 5 N:两力等大反向,合力为零。'); });
      ctx.after(3200, function () { ctx.reveal(2); ctx.say('平衡时木块保持原来的运动状态——现在是停住。'); });
    },
    balance: function (ctx) { ctx.reveal(2); ctx.tween('FL', ctx.cur.FR, 900); },
    unbalance: function (ctx) { ctx.reveal(1); ctx.tween('FR', Math.min(8, ctx.cur.FR + 2), 800); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var n = ctx.cur.FR - ctx.cur.FL;
    if (ctx.stage === 0) return '左右各拉一次。点「播放演示」看合力为零时木块会怎样。';
    if (ctx.stage === 1) return '合力 = F右 − F左 = ' + ctx.fmt(n) + ' N。';
    return Math.abs(n) < 0.15 ? '二力平衡:等大、反向、共线,运动状态不变。' : '不平衡:木块沿合力方向改变运动状态。';
  },
  probe: function (ctx) { return { net: ctx.cur.FR - ctx.cur.FL }; }
};
