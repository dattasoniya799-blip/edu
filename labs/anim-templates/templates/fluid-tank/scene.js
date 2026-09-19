/* 场景 · 液槽压强。h m,ρ kg/m³,V ×10⁻⁴ m³;g=10。比的是同液不同深、同深不同 ρ。 */
window.__scene = {
  params: {
    h: { label: 'h', min: 0.05, max: 0.40, step: 0.01, def: 0.20, digits: 2 },
    rho: { label: 'ρ', min: 800, max: 1400, step: 20, def: 1000, digits: 0 },
    V: { label: 'V排', min: 1, max: 6, step: 0.5, def: 2, digits: 1 }
  },
  stages: ['液槽与测点', '压强/浮力箭头', '读数 p=ρgh'],
  G: 10, HMAX: 0.40,
  init: function () {},
  model: function (c) {
    var p = c.rho * this.G * c.h, Fb = c.rho * this.G * c.V * 1e-4;
    return { p: p, Fb: Fb };
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, c = ctx.cur, M = this.model(c);
    var x0 = w * 0.10, tw = w * 0.56, top = h * 0.14, bot = h * 0.90;
    var water = top + h * 0.08, depthPx = bot - water - 6;
    var py = water + (c.h / this.HMAX) * depthPx;
    var cx = x0 + tw * 0.38;
    g.strokeStyle = T.axis; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(x0, top); g.lineTo(x0, bot); g.lineTo(x0 + tw, bot); g.lineTo(x0 + tw, top); g.stroke();
    g.fillStyle = T.hiBSoft; g.fillRect(x0 + 2, water, tw - 4, bot - water - 2);
    g.strokeStyle = T.hiB; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x0, water); g.lineTo(x0 + tw, water); g.stroke();
    g.fillStyle = T.ink3; g.font = '11px ' + T.font; g.fillText('液面', x0 + tw - 36, water - 6);
    var i, tick;
    g.strokeStyle = T.ink3; g.lineWidth = 1; g.fillStyle = T.ink3; g.font = '10px ' + T.mono;
    for (i = 0; i <= 4; i++) {
      tick = water + (i / 4) * depthPx;
      g.beginPath(); g.moveTo(x0, tick); g.lineTo(x0 + 8, tick); g.stroke();
      g.fillText(ctx.fmt(i * 0.10, 2), x0 - w * 0.075, tick + 3);
    }
    g.strokeStyle = T.ink2; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(cx, water - 10); g.lineTo(cx, py); g.stroke();
    g.fillStyle = T.hiA; g.beginPath(); g.arc(cx, py, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = T.ink1; g.font = '11px ' + T.mono; g.fillText('测点', cx + 10, py + 4);
    var bx = x0 + tw * 0.72, bw = 18 + c.V * 3, bh = 16 + c.V * 2, by = water + depthPx * 0.55 - bh / 2;
    g.fillStyle = T.hiC; g.fillRect(bx - bw / 2, by, bw, bh);
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2;
      var plen = Math.min(bot - py - 12, Math.max(16, M.p * 0.018));
      g.strokeStyle = T.hiA; g.fillStyle = T.hiA; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx, py); g.lineTo(cx, py + plen); g.stroke();
      g.beginPath(); g.moveTo(cx, py + plen); g.lineTo(cx - 6, py + plen - 9); g.lineTo(cx + 6, py + plen - 9); g.closePath(); g.fill();
      g.font = 'bold 11px ' + T.mono; g.fillText('p', cx - 16, py + plen * 0.55);
      var fl = Math.min(h * 0.28, M.Fb * 14);
      g.strokeStyle = T.hiC; g.fillStyle = T.hiC;
      g.beginPath(); g.moveTo(bx, by + bh / 2); g.lineTo(bx, by + bh / 2 - fl); g.stroke();
      g.beginPath(); g.moveTo(bx, by + bh / 2 - fl); g.lineTo(bx - 6, by + bh / 2 - fl + 9); g.lineTo(bx + 6, by + bh / 2 - fl + 9); g.closePath(); g.fill();
      g.fillText('F浮', bx + 8, by + bh / 2 - fl * 0.5);
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3;
      var rx = w * 0.70, ry = h * 0.10;
      g.fillStyle = T.sub; g.fillRect(rx - 6, ry - 12, w * 0.28, 78);
      g.fillStyle = T.ink1; g.font = '11px ' + T.mono;
      g.fillText('p = ρgh', rx, ry + 4);
      g.fillStyle = T.hiA; g.font = 'bold 12px ' + T.mono;
      g.fillText(ctx.fmt(M.p, 0) + ' Pa', rx, ry + 22);
      g.fillStyle = T.hiC; g.font = '11px ' + T.mono;
      g.fillText('F浮 ' + ctx.fmt(M.Fb, 1) + ' N', rx, ry + 40);
      g.fillStyle = T.ink2; g.font = '10px ' + T.font;
      g.fillText('浸没后与 h 无关', rx, ry + 56);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('rho', 1000); ctx.set('h', 0.08); ctx.set('V', 2);
      ctx.say('先看浅处:测点离液面近,这一层液体还压得不重。');
      ctx.tween('h', 0.32, 1500);
      ctx.after(1600, function () { ctx.reveal(1); ctx.say('同一杯水,越深压强越大。旁边物块已经浸没,浮力并不跟着变深。'); });
      ctx.after(3400, function () { ctx.reveal(2); ctx.tween('rho', 1300, 1400); ctx.say('深度不动,换成更密的液体:p=ρgh 变大,F浮=ρgV 也变大。'); });
    },
    compareH: function (ctx) { ctx.reveal(1); ctx.tween('h', 0.32, 1200); },
    compareRho: function (ctx) { ctx.reveal(2); ctx.tween('rho', 1300, 1200); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var c = ctx.cur, M = this.model(c);
    if (ctx.stage === 0) return '测点深度 h = ' + ctx.fmt(c.h, 2) + ' m,ρ = ' + ctx.fmt(c.rho, 0) + ' kg/m³。压强只看这两项,不看水槽宽窄。';
    if (ctx.stage === 1) return 'p = ' + ctx.fmt(M.p, 0) + ' Pa 随深度变长;F浮 = ' + ctx.fmt(M.Fb, 1) + ' N,浸没后不再随 h 变。';
    return 'p = ρgh = ' + ctx.fmt(c.rho, 0) + '×10×' + ctx.fmt(c.h, 2) + ' = ' + ctx.fmt(M.p, 0) + ' Pa。同深比 ρ,同液比 h;F浮 = ρgV = ' + ctx.fmt(M.Fb, 1) + ' N。';
  },
  probe: function (ctx) { var M = this.model(ctx.cur); return { p: M.p, Fb: M.Fb, h: ctx.cur.h, rho: ctx.cur.rho }; }
};
