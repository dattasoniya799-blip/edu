/* 场景 · 单摆机械能。phi 0°=左高点,90°=最低,180°=右高点。 */
window.__scene = {
  params: {
    phi: { label: '相位', min: 0, max: 180, step: 1, def: 0, digits: 0 }
  },
  stages: ['摆球轨迹', '动能与势能条', '总量不变'],
  init: function () {},
  model: function (c) {
    var a = (c.phi - 90) * Math.PI / 180, h = 1 - Math.cos(a);
    var Ep = h, Ek = 1 - h;
    return { a: a, Ep: Ep, Ek: Ek, E: 1 };
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, M = this.model(ctx.cur);
    var ox = w * 0.38, oy = h * 0.16, L = h * 0.52;
    var bx = ox + Math.sin(M.a) * L, by = oy + Math.cos(M.a) * L;
    g.strokeStyle = T.axis; g.lineWidth = 2;
    g.beginPath(); g.moveTo(ox, oy); g.lineTo(bx, by); g.stroke();
    g.fillStyle = T.ink2; g.beginPath(); g.arc(ox, oy, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = T.hiA; g.beginPath(); g.arc(bx, by, 14, 0, Math.PI * 2); g.fill();
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2;
      var x0 = w * 0.70, y0 = h * 0.28, H = h * 0.46, Wd = 22;
      g.fillStyle = T.hiB; g.fillRect(x0, y0 + H * (1 - M.Ep), Wd, H * M.Ep);
      g.fillStyle = T.hiA; g.fillRect(x0 + 40, y0 + H * (1 - M.Ek), Wd, H * M.Ek);
      g.strokeStyle = T.axis; g.strokeRect(x0, y0, Wd, H); g.strokeRect(x0 + 40, y0, Wd, H);
      g.fillStyle = T.ink2; g.font = '12px ' + T.mono;
      g.fillText('Ep', x0, y0 - 6); g.fillText('Ek', x0 + 40, y0 - 6);
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3; g.fillStyle = T.sub; g.fillRect(w * 0.08, h * 0.82, w * 0.84, 36);
      g.fillStyle = T.hiC; g.font = '13px ' + T.mono;
      g.fillText('Ep ' + ctx.fmt(M.Ep, 2) + ' + Ek ' + ctx.fmt(M.Ek, 2) + ' = ' + ctx.fmt(M.E, 2) + '  总量不变', w * 0.10, h * 0.90);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('phi', 0); ctx.reveal(1);
      ctx.say('从最高点放下:势能大、动能几乎为 0。');
      ctx.tween('phi', 90, 1400);
      ctx.after(1500, function () { ctx.say('到最低点:势能最小,动能最大。能量没有多出来。'); ctx.tween('phi', 180, 1400); });
      ctx.after(3200, function () { ctx.reveal(2); ctx.say('再到另一侧高点:动能又变回势能。两份加起来始终一样。'); });
    },
    toBottom: function (ctx) { ctx.reveal(1); ctx.tween('phi', 90, 1000); },
    toTop: function (ctx) { ctx.reveal(2); ctx.tween('phi', 0, 1000); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var M = this.model(ctx.cur);
    if (ctx.stage === 0) return '单摆从一侧高点荡到另一侧。点「播放演示」看能量怎么换形式。';
    if (ctx.stage === 1) return 'Ep=' + ctx.fmt(M.Ep, 2) + '  Ek=' + ctx.fmt(M.Ek, 2) + '。此消彼长。';
    return '机械能总量 ' + ctx.fmt(M.E, 2) + ':没有摩擦时能量不消失,只是在动能和势能之间搬家。';
  },
  probe: function (ctx) { return this.model(ctx.cur); }
};
