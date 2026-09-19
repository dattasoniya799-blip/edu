/* 场景 · 通电螺线管。I 可负;N 10–200;core 0/1。强弱 ~ |I|·N·(1+铁芯);方向管极性。 */
window.__scene = {
  params: {
    I: { label: 'I', min: -3, max: 3, step: 0.1, def: 1.5, digits: 1 },
    N: { label: 'N', min: 10, max: 200, step: 10, def: 50, digits: 0 },
    core: { label: '铁芯', min: 0, max: 1, step: 1, def: 1, digits: 0 }
  },
  stages: ['螺线管外形', '磁感线与极性', '电流/匝数对强弱'],
  init: function () {},
  model: function (c) {
    var B = Math.abs(c.I) * c.N * (1 + c.core);
    var on = Math.abs(c.I) >= 0.08;
    var rightN = on && c.I > 0;
    return { B: B, on: on, rightN: rightN, leftLab: !on ? '' : (rightN ? 'S' : 'N'), rightLab: !on ? '' : (rightN ? 'N' : 'S') };
  },
  oval: function (g, x, y, rx, ry, a0, a1) {
    g.beginPath();
    g.ellipse ? g.ellipse(x, y, rx, ry, 0, a0, a1) : g.arc(x, y, rx, a0, a1);
    g.stroke();
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, c = ctx.cur, M = this.model(c);
    var left = w * 0.22, right = w * 0.78, cy = h * 0.46, rx = Math.min(14, w * 0.035), ry = h * 0.16;
    var nVis = 6 + Math.round((c.N - 10) / 190 * 6), i, x, dir;
    g.fillStyle = T.hiC; g.fillRect(w * 0.06, cy - 16, 22, 32);
    g.fillStyle = T.ink1; g.font = '10px ' + T.mono;
    g.fillText(c.I >= 0 ? '+' : '−', w * 0.07, cy - 20);
    g.fillText(c.I >= 0 ? '−' : '+', w * 0.07, cy + 42);
    g.strokeStyle = T.axis; g.lineWidth = 2;
    g.beginPath(); g.moveTo(w * 0.17, cy - 10); g.lineTo(left, cy - ry * 0.2);
    g.moveTo(w * 0.17, cy + 10); g.lineTo(left, cy + ry * 0.2); g.stroke();
    g.strokeStyle = T.ink3; g.lineWidth = 1.4;
    for (i = 0; i < nVis; i++) { x = left + (right - left) * i / Math.max(1, nVis - 1); this.oval(g, x, cy, rx, ry, Math.PI, Math.PI * 2); }
    if (c.core > 0.05) {
      g.fillStyle = T.hiCSoft; g.globalAlpha = 0.35 + 0.55 * c.core;
      g.fillRect(left - 4, cy - ry * 0.42, right - left + 8, ry * 0.84);
      g.globalAlpha = 1;
      g.strokeStyle = T.hiC; g.lineWidth = 1; g.strokeRect(left - 4, cy - ry * 0.42, right - left + 8, ry * 0.84);
    }
    g.strokeStyle = T.axis; g.lineWidth = 2.2;
    for (i = 0; i < nVis; i++) { x = left + (right - left) * i / Math.max(1, nVis - 1); this.oval(g, x, cy, rx, ry, 0, Math.PI); }
    dir = c.I >= 0 ? -1 : 1;
    g.strokeStyle = T.hiA; g.fillStyle = T.hiA; g.lineWidth = 1.6;
    for (i = 0; i < nVis; i += 2) {
      x = left + (right - left) * i / Math.max(1, nVis - 1);
      g.beginPath(); g.moveTo(x - dir * 7, cy + ry - 2); g.lineTo(x + dir * 7, cy + ry - 2); g.stroke();
      g.beginPath(); g.moveTo(x + dir * 7, cy + ry - 2); g.lineTo(x + dir * 7 - dir * 5, cy + ry - 6); g.lineTo(x + dir * 7 - dir * 5, cy + ry + 2); g.closePath(); g.fill();
    }
    g.fillStyle = T.ink2; g.font = '11px ' + T.mono; g.fillText('I', w * 0.12, cy - 14);
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01 && M.on) {
      g.globalAlpha = a2 * Math.min(1, 0.25 + M.B / 800);
      var rise = h * 0.22, spread = w * 0.10, k, nx, sx;
      nx = M.rightN ? right + 8 : left - 8; sx = M.rightN ? left - 8 : right + 8;
      g.strokeStyle = T.hiB; g.lineWidth = 1.5 + Math.min(2.5, M.B / 400);
      for (k = -1; k <= 1; k++) {
        g.beginPath(); g.moveTo(nx, cy);
        g.bezierCurveTo(nx + (M.rightN ? 1 : -1) * spread, cy + k * rise, sx - (M.rightN ? 1 : -1) * spread, cy + k * rise, sx, cy);
        g.stroke();
      }
      g.globalAlpha = a2;
      g.fillStyle = T.hiA; g.font = 'bold 16px ' + T.mono;
      g.fillText(M.leftLab, left - 22, cy + 6); g.fillText(M.rightLab, right + 10, cy + 6);
      var cx = right + w * 0.08, ang = M.rightN ? 0 : Math.PI;
      g.strokeStyle = T.axis; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, 14, 0, Math.PI * 2); g.stroke();
      g.fillStyle = T.hiA;
      g.beginPath(); g.moveTo(cx + Math.cos(ang) * 12, cy + Math.sin(ang) * 12); g.lineTo(cx + Math.cos(ang + 2.6) * 5, cy + Math.sin(ang + 2.6) * 5); g.lineTo(cx + Math.cos(ang - 2.6) * 5, cy + Math.sin(ang - 2.6) * 5); g.closePath(); g.fill();
      g.fillStyle = T.hiB;
      g.beginPath(); g.moveTo(cx - Math.cos(ang) * 12, cy - Math.sin(ang) * 12); g.lineTo(cx + Math.cos(ang + 2.6) * 5, cy + Math.sin(ang + 2.6) * 5); g.lineTo(cx + Math.cos(ang - 2.6) * 5, cy + Math.sin(ang - 2.6) * 5); g.closePath(); g.fill();
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3;
      g.fillStyle = T.sub; g.fillRect(w * 0.06, h * 0.74, w * 0.88, h * 0.20);
      g.fillStyle = T.ink2; g.font = '11px ' + T.font;
      g.fillText('强弱 ~ |I|×N' + (c.core > 0.5 ? '×铁芯' : ''), w * 0.08, h * 0.81);
      g.fillStyle = T.hiC; g.fillRect(w * 0.08, h * 0.84, Math.min(w * 0.70, M.B * 0.22), 10);
      g.fillStyle = T.ink1; g.font = '11px ' + T.mono;
      g.fillText('|I|×N = ' + ctx.fmt(Math.abs(c.I) * c.N, 0) + (M.on ? '  ' + (M.rightN ? '右 N' : '右 S') : '  断电'), w * 0.08, h * 0.91);
      g.fillStyle = T.ink2; g.font = '10px ' + T.font;
      g.fillText('右手四指顺电流,大拇指指 N 极', w * 0.48, h * 0.81);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('N', 50); ctx.set('core', 1); ctx.set('I', 0.8);
      ctx.say('先通较小电流:螺线管已经像一根条形磁铁。');
      ctx.tween('I', 2.4, 1400);
      ctx.after(1600, function () { ctx.reveal(1); ctx.say('磁感线从 N 极出来、回到 S 极。右手握住螺线管,四指顺电流,大拇指是 N 极。'); });
      ctx.after(3400, function () { ctx.reveal(2); ctx.tween('I', -2.4, 1400); ctx.say('电流反向,N/S 对调。强弱看 |I|×N,极性只看电流方向。'); });
    },
    reverse: function (ctx) {
      var I = ctx.cur.I, mag = Math.max(1, Math.abs(I));
      ctx.reveal(1); ctx.tween('I', I >= 0 ? -mag : mag, 900);
    },
    moreTurns: function (ctx) { ctx.reveal(2); ctx.tween('N', 160, 1200); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var c = ctx.cur, M = this.model(c);
    if (ctx.stage === 0) return 'I = ' + ctx.fmt(c.I, 1) + ' A,N = ' + ctx.fmt(c.N, 0) + ' 匝。通电才有磁性,铁芯只是把已有的磁场加强。';
    if (ctx.stage === 1) return M.on ? ('右端是 ' + M.rightLab + ' 极。磁感线外部从 N 回到 S,不相交。|I|×N = ' + ctx.fmt(Math.abs(c.I) * c.N, 0) + '。') : 'I ≈ 0:断电几乎没有磁场,两端不再标 N/S。';
    return M.on ? ('|I|×N = ' + ctx.fmt(Math.abs(c.I) * c.N, 0) + (c.core > 0.5 ? ',有铁芯更强' : ',空心较弱') + '。电流反向则 N/S 对调,乘积大小不变。右手四指顺电流,拇指指 N。') : '断电:I = ' + ctx.fmt(c.I, 1) + ' A,磁性消失。';
  },
  probe: function (ctx) { var M = this.model(ctx.cur); return { B: M.B, I: ctx.cur.I, N: ctx.cur.N, rightN: M.rightN ? 1 : 0 }; }
};
