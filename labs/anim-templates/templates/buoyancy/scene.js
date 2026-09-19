/* 场景 · 浮力与浮沉(潜艇模型)。V ×10⁻⁴ m³,m0/mw kg,S ×10⁻³ m²,h m;内部参数 phase 0=桌面 1=水中。 */
window.__scene = {
  params: {
    V: { label: 'V', min: 2, max: 10, step: 0.1, def: 6, digits: 1 },
    m0: { label: 'm₀', min: 0.1, max: 1.5, step: 0.01, def: 0.5, digits: 2 },
    mw: { label: '注水 m水', min: 0, max: 1.2, step: 0.01, def: 0.6, digits: 2 },
    S: { label: 'S', min: 2, max: 20, step: 0.5, def: 10, digits: 1 },
    h: { label: '上浮 h', min: 0, max: 0.4, step: 0.01, def: 0.2, digits: 2 },
    phase: { label: '入水', min: 0, max: 1, step: 0.01, def: 0, digits: 2, hidden: true }
  },
  stages: ['桌面上的模型与压强', '入水:浮力与重力', '浮沉判据与读数'],
  G: 10, RHO: 1000,
  init: function () {},
  model: function (c) {
    var G = (c.m0 + c.mw) * this.G, Fmax = this.RHO * this.G * c.V * 1e-4, p = G / (c.S * 1e-3);
    var state = G > Fmax + 1e-6 ? '下沉' : G < Fmax - 1e-6 ? '漂浮' : '悬浮';
    var Vsub = state === '漂浮' ? G / (this.RHO * this.G) : c.V * 1e-4;
    var Fb = this.RHO * this.G * Vsub;
    return { G: G, Fmax: Fmax, Fb: Fb, p: p, state: state, frac: Vsub / (c.V * 1e-4) };
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, c = ctx.cur, M = this.model(c);
    var deskX = w * 0.04, deskW = w * 0.28, deskY = h * 0.72;
    var tankX = w * 0.40, tankW = w * 0.56, tankTop = h * 0.14, tankBot = h * 0.92, waterTop = h * 0.30;
    // 桌面
    g.fillStyle = T.sub; g.fillRect(deskX, deskY, deskW, 8); g.fillStyle = T.ink3; g.font = '11px ' + T.font; g.fillText('桌面', deskX, deskY + 22);
    // 水槽
    g.strokeStyle = T.axis; g.lineWidth = 2; g.beginPath(); g.moveTo(tankX, tankTop); g.lineTo(tankX, tankBot); g.lineTo(tankX + tankW, tankBot); g.lineTo(tankX + tankW, tankTop); g.stroke();
    g.fillStyle = T.hiBSoft; g.fillRect(tankX + 1, waterTop, tankW - 2, tankBot - waterTop - 1);
    g.strokeStyle = T.hiB; g.lineWidth = 1.5; g.beginPath(); g.moveTo(tankX, waterTop); g.lineTo(tankX + tankW, waterTop); g.stroke();
    // 模型几何:宽随 V,高固定比例
    var mw_ = Math.min(tankW * 0.45, 30 + c.V * 8), mh = h * 0.16;
    var deskCx = deskX + deskW / 2, tankCx = tankX + tankW / 2;
    var depthSink = tankBot - mh - 4, depthFloat = waterTop - mh * (1 - M.frac), depthHover = (waterTop + depthSink) / 2;
    var restY = M.state === '下沉' ? depthSink : M.state === '漂浮' ? depthFloat : depthHover;
    if (M.state === '下沉' || M.state === '悬浮') restY -= c.h * (depthSink - waterTop) * 0.8 * ctx.stageAlpha(2) * (M.state === '下沉' ? 0 : 1);
    var cx = deskCx + (tankCx - deskCx) * c.phase, cy = (deskY - mh) + (restY - (deskY - mh)) * c.phase;
    // 潜艇(圆角矩形 + 水舱水位)
    g.fillStyle = T.hiA; g.beginPath(); g.roundRect ? g.roundRect(cx - mw_ / 2, cy, mw_, mh, 10) : g.rect(cx - mw_ / 2, cy, mw_, mh); g.fill();
    var lvl = c.mw / 1.2; g.fillStyle = T.hiC; g.fillRect(cx - mw_ / 2 + 6, cy + mh - 4 - (mh - 8) * lvl, mw_ - 12, (mh - 8) * lvl);
    g.fillStyle = T.sheet; g.font = '11px ' + T.mono; g.fillText('水舱 ' + ctx.fmt(c.mw, 2) + 'kg', cx - mw_ / 2 + 6, cy + 13);
    // 阶段 1:压强
    if (c.phase < 0.5) { g.fillStyle = T.ink1; g.font = '12px ' + T.mono; g.fillText('p = G/S = ' + ctx.fmt(M.p, 0) + ' Pa', deskX, deskY - mh - 12); }
    var a2 = ctx.stageAlpha(1) * c.phase;
    if (a2 > 0.01) {
      g.globalAlpha = a2;
      var arrow = function (x, y1, y2, col, label) {
        g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y1); g.lineTo(x, y2); g.stroke();
        var d = Math.sign(y2 - y1); g.beginPath(); g.moveTo(x, y2); g.lineTo(x - 6, y2 - d * 9); g.lineTo(x + 6, y2 - d * 9); g.closePath(); g.fill();
        g.font = 'bold 12px ' + T.mono; g.fillText(label, x + 8, (y1 + y2) / 2);
      };
      var k = 6; // px / N
      arrow(cx - 12, cy + mh / 2, cy + mh / 2 + M.G * k, T.hiA, 'G = ' + ctx.fmt(M.G, 1) + ' N');
      arrow(cx + 12, cy + mh / 2, cy + mh / 2 - M.Fb * k, T.hiB, 'F浮 = ' + ctx.fmt(M.Fb, 1) + ' N');
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3; var x0 = w * 0.04, y0 = h * 0.08, unit = (w * 0.3) / 15;
      g.fillStyle = T.sub; g.fillRect(x0 - 4, y0 - 12, w * 0.32, 74);
      g.font = '12px ' + T.mono; g.fillStyle = T.hiA; g.fillText('G总', x0, y0 + 2); g.fillRect(x0 + 30, y0 - 7, M.G * unit, 8);
      g.fillStyle = T.hiB; g.fillText('F浮', x0, y0 + 20); g.fillRect(x0 + 30, y0 + 11, M.Fmax * unit, 8);
      g.fillStyle = T.ink1; g.font = 'bold 12px ' + T.mono; g.fillText(M.G > M.Fmax ? 'G总 > F浮 → 下沉' : M.G < M.Fmax ? 'G总 < F浮 → 上浮至漂浮' : 'G总 = F浮 → 悬浮', x0, y0 + 42);
      g.fillStyle = T.ink2; g.font = '11px ' + T.mono; g.fillText('浸没 F浮 = ρgV = ' + ctx.fmt(M.Fmax, 1) + ' N', x0, y0 + 58);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      var mw0 = ctx.cfg.values && ctx.cfg.values.mw != null ? ctx.cfg.values.mw : 0.6;
      ctx.set('phase', 0); ctx.set('mw', mw0);
      ctx.say('模型先放在桌面上:压力等于总重,压强 p = G/S。');
      ctx.after(1200, function () { ctx.reveal(1); ctx.tween('phase', 1, 1500); ctx.say('放进水里:浮力竖直向上,由排开的水决定;重力竖直向下。'); });
      ctx.after(3000, function () { ctx.reveal(2); ctx.say('比较 G总 与 F浮:谁大谁赢。现在排水让 G 变小——'); });
      ctx.after(4200, function () { ctx.tween('mw', 0.05, 1600); ctx.say('排水后 G总 < F浮,模型上浮,直到露出水面浮力减到等于重力才停下。'); });
    },
    toWater: function (ctx) { ctx.reveal(1); ctx.tween('phase', 1, 1500); },
    drain: function (ctx, p) { ctx.reveal(2); ctx.tween('mw', p && p.mw != null ? Number(p.mw) : 0.05, 1600); },
    rise: function (ctx) { ctx.reveal(2); ctx.tween('mw', Math.min(ctx.target.mw, 0.05), 1200); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var c = ctx.cur, M = this.model(c);
    if (ctx.stage === 0) return '总重 G = (m₀ + m水)g = ' + ctx.fmt(M.G, 1) + ' N;桌面压强 p = G/S = ' + ctx.fmt(M.p, 0) + ' Pa。';
    if (ctx.stage === 1) return '浸没时 F浮 = ρgV = ' + ctx.fmt(M.Fmax, 1) + ' N,与深度无关;G总 = ' + ctx.fmt(M.G, 1) + ' N。';
    return 'G总 ' + ctx.fmt(M.G, 1) + ' N ' + (M.G > M.Fmax ? '> ' : M.G < M.Fmax ? '< ' : '= ') + 'F浮 ' + ctx.fmt(M.Fmax, 1) + ' N → ' + M.state + (M.state === '漂浮' ? ',此时 F浮 = G = ' + ctx.fmt(M.Fb, 1) + ' N。' : '。');
  },
  probe: function (ctx) { var M = this.model(ctx.cur); return { G: M.G, Fb: M.Fb }; }
};
