/* 场景 · 电解水微观重组。n 个 H2O → n 个 H2 + n/2 个 O2。 */
window.__scene = {
  params: {
    n: { label: '水分子', min: 2, max: 6, step: 2, def: 2, digits: 0 },
    v: { label: '电压', min: 0, max: 1, step: 1, def: 0, digits: 0 }
  },
  stages: ['水分子', '通电拆成原子', '重组成氢气和氧气'],
  init: function () {},
  mol: function (g, x, y, colO, colH, T) {
    g.fillStyle = colO; g.beginPath(); g.arc(x, y, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = colH; g.beginPath(); g.arc(x - 14, y + 8, 7, 0, Math.PI * 2); g.arc(x + 14, y + 8, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = T.ink1; g.font = '10px ' + T.mono; g.fillText('O', x - 4, y + 3);
  },
  atom: function (g, x, y, r, col, lab, T) {
    g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.fillStyle = T.ink1; g.font = '10px ' + T.mono; g.fillText(lab, x - 4, y + 3);
  },
  pair: function (g, x, y, col, lab, T) {
    g.fillStyle = col; g.beginPath(); g.arc(x - 8, y, 7, 0, Math.PI * 2); g.arc(x + 8, y, 7, 0, Math.PI * 2); g.fill();
    g.fillStyle = T.ink1; g.font = '10px ' + T.mono; g.fillText(lab, x - 6, y - 12);
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, n = Math.round(ctx.cur.n / 2) * 2, on = ctx.cur.v > 0.5;
    var a2 = ctx.stageAlpha(1), a3 = ctx.stageAlpha(2);
    g.fillStyle = T.ink2; g.font = '13px ' + T.font;
    g.fillText(on ? '正在通电' : '尚未通电', w * 0.08, h * 0.10);
    var i, x, y;
    if (a3 < 0.4) {
      for (i = 0; i < n; i++) {
        x = w * (0.16 + (i % 3) * 0.24); y = h * (0.28 + Math.floor(i / 3) * 0.22);
        if (a2 > 0.5 && on) {
          this.atom(g, x - 18, y, 7, T.hiA, 'H', T);
          this.atom(g, x + 18, y, 7, T.hiA, 'H', T);
          this.atom(g, x, y - 6, 11, T.hiB, 'O', T);
        } else {
          this.mol(g, x, y, T.hiB, T.hiA, T);
        }
      }
    }
    if (a3 > 0.01) {
      g.globalAlpha = a3;
      g.fillStyle = T.hiASoft; g.fillRect(w * 0.06, h * 0.20, w * 0.40, h * 0.58);
      g.fillStyle = T.hiBSoft; g.fillRect(w * 0.54, h * 0.20, w * 0.40, h * 0.58);
      g.fillStyle = T.hiA; g.font = 'bold 13px ' + T.font; g.fillText('氢气 H₂ × ' + n, w * 0.10, h * 0.28);
      g.fillStyle = T.hiB; g.fillText('氧气 O₂ × ' + (n / 2), w * 0.58, h * 0.28);
      for (i = 0; i < n; i++) this.pair(g, w * (0.14 + (i % 2) * 0.16), h * (0.40 + Math.floor(i / 2) * 0.14), T.hiA, 'H₂', T);
      for (i = 0; i < n / 2; i++) this.pair(g, w * (0.66 + (i % 2) * 0.14), h * (0.44 + Math.floor(i / 2) * 0.16), T.hiB, 'O₂', T);
      g.fillStyle = T.hiC; g.font = 'bold 13px ' + T.mono;
      g.fillText('原子守恒: H ' + (2 * n) + ' 个, O ' + n + ' 个; 体积比 2 : 1', w * 0.10, h * 0.88);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('v', 0); ctx.say('先数一数:每个水分子里有 2 个 H、1 个 O。分子可以拆,原子不再拆。');
      ctx.after(1400, function () { ctx.reveal(1); ctx.tween('v', 1, 800); ctx.say('通电:水分子拆开,变成单独的氢原子和氧原子。'); });
      ctx.after(3200, function () { ctx.reveal(2); ctx.say('原子重新组合:氢两两成 H₂,氧两两成 O₂。个数比正好 2:1。'); });
    },
    electrolyze: function (ctx) { ctx.reveal(1); ctx.tween('v', 1, 600); ctx.after(700, function () { ctx.reveal(2); }); },
    addWater: function (ctx) { ctx.tween('n', Math.min(6, Math.round(ctx.cur.n) + 2), 700); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var n = Math.round(ctx.cur.n / 2) * 2;
    if (ctx.stage === 0) return n + ' 个水分子。化学变化拆的是分子,不是把原子砸碎。';
    if (ctx.stage === 1) return '拆开后有 ' + (2 * n) + ' 个 H、' + n + ' 个 O。原子种类和个数都没变。';
    return n + ' 个 H₂ 和 ' + (n / 2) + ' 个 O₂。气体体积比 2:1,因为氢原子本来就是氧的两倍。';
  },
  probe: function (ctx) { var n = Math.round(ctx.cur.n / 2) * 2; return { H2: n, O2: n / 2 }; }
};
