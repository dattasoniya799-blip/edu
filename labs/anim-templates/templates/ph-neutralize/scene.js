/* 场景 · 酸碱中和。excess = acid-base; pH 用简化滴定曲线。 */
window.__scene = {
  params: {
    acid: { label: '酸', min: 4, max: 16, step: 1, def: 10, digits: 0 },
    base: { label: '滴入碱', min: 0, max: 20, step: 0.5, def: 4, digits: 1 }
  },
  stages: ['盛酸的烧杯', '滴碱与粒子配对', 'pH 与指示剂'],
  init: function () {},
  model: function (c) {
    var ex = c.acid - c.base;
    var pH = ex > 0.3 ? 3 + (1 - ex / c.acid) * 3.5 : (ex < -0.3 ? 7.5 + Math.min(3.5, (-ex / 8) * 3.5) : 7);
    var state = ex > 0.3 ? 'acid' : (ex < -0.3 ? 'base' : 'neutral');
    return { ex: ex, pH: pH, state: state, water: Math.min(c.acid, c.base) };
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, c = ctx.cur, M = this.model(c);
    var col = M.state === 'acid' ? T.hiA : (M.state === 'base' ? T.hiC : T.hiB);
    var bx = w * 0.18, by = h * 0.28, bw = w * 0.28, bh = h * 0.48;
    g.strokeStyle = T.axis; g.lineWidth = 3;
    g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by + bh); g.lineTo(bx + bw, by + bh); g.lineTo(bx + bw, by); g.stroke();
    g.fillStyle = col; g.globalAlpha = 0.35; g.fillRect(bx + 3, by + 40, bw - 6, bh - 44); g.globalAlpha = 1;
    g.fillStyle = T.ink2; g.font = '12px ' + T.font; g.fillText('反应烧杯', bx, by - 8);
    var i, nH = Math.max(0, Math.round(M.ex)), nOH = Math.max(0, Math.round(-M.ex));
    g.fillStyle = T.hiA;
    for (i = 0; i < Math.min(8, nH); i++) { g.beginPath(); g.arc(bx + 18 + (i % 4) * 22, by + 70 + Math.floor(i / 4) * 22, 7, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = T.hiC;
    for (i = 0; i < Math.min(8, nOH); i++) { g.beginPath(); g.arc(bx + 18 + (i % 4) * 22, by + 70 + Math.floor(i / 4) * 22, 7, 0, Math.PI * 2); g.fill(); }
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2;
      g.strokeStyle = T.hiC; g.lineWidth = 2;
      g.beginPath(); g.moveTo(w * 0.62, h * 0.16); g.lineTo(w * 0.62, by + 20); g.stroke();
      g.fillStyle = T.hiC; g.fillRect(w * 0.58, h * 0.10, w * 0.08, 18);
      g.fillStyle = T.ink1; g.font = '12px ' + T.mono; g.fillText('碱 ' + ctx.fmt(c.base), w * 0.68, h * 0.14);
      g.fillStyle = T.hiB; g.font = '12px ' + T.font;
      g.fillText('已结合成水: ' + ctx.fmt(M.water, 0) + ' 份 H⁺ + OH⁻', w * 0.52, h * 0.42);
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3;
      g.fillStyle = T.sub; g.fillRect(w * 0.52, h * 0.50, w * 0.40, h * 0.36);
      g.fillStyle = col; g.font = 'bold 28px ' + T.mono; g.fillText('pH ' + ctx.fmt(M.pH, 1), w * 0.56, h * 0.62);
      g.font = '14px ' + T.font;
      g.fillText(M.state === 'acid' ? '酸性 · 指示剂偏暖色' : (M.state === 'base' ? '碱性 · 指示剂偏冷色' : '中性 · 恰好中和'), w * 0.56, h * 0.72);
      g.fillStyle = T.ink2; g.font = '12px ' + T.mono;
      g.fillText('剩余 H⁺ ' + ctx.fmt(Math.max(0, M.ex), 1) + '  剩余 OH⁻ ' + ctx.fmt(Math.max(0, -M.ex), 1), w * 0.56, h * 0.80);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('acid', 10); ctx.set('base', 2); ctx.reveal(1);
      ctx.say('酸还很多:H⁺ 有剩余,溶液显酸性。中和看的是粒子个数,不是体积随便相等。');
      ctx.after(1500, function () { ctx.tween('base', 10, 1600); ctx.say('碱加到和酸一样多:H⁺ 与 OH⁻ 配平,pH 靠近 7。'); });
      ctx.after(3600, function () { ctx.reveal(2); ctx.tween('base', 16, 1200); ctx.say('再多加碱:OH⁻ 剩余,溶液变成碱性,指示剂换一种颜色。'); });
    },
    toNeutral: function (ctx) { ctx.reveal(2); ctx.tween('base', ctx.cur.acid, 1200); },
    toBasic: function (ctx) { ctx.reveal(2); ctx.tween('base', Math.min(20, ctx.cur.acid + 6), 1200); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var M = this.model(ctx.cur);
    if (ctx.stage === 0) return '烧杯里先盛酸。点「播放演示」看往里滴碱时 pH 怎么变。';
    if (ctx.stage === 1) return '已结合 ' + ctx.fmt(M.water, 0) + ' 份。剩下的 H⁺ 或 OH⁻ 决定酸碱性。';
    if (M.state === 'neutral') return 'pH = ' + ctx.fmt(M.pH, 1) + ':H⁺ 与 OH⁻ 配平,恰好中和。';
    return 'pH = ' + ctx.fmt(M.pH, 1) + (M.state === 'acid' ? ':H⁺ 有剩余,仍显酸性。' : ':OH⁻ 有剩余,已显碱性。');
  },
  probe: function (ctx) { var M = this.model(ctx.cur); return { pH: M.pH, excess: M.ex }; }
};
