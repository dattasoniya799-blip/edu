/* 场景 · 气密性检验。密封+捂热冒泡,冷却回升水柱;漏气则两者都弱。 */
window.__scene = {
  params: {
    heat: { label: '捂热', min: 0, max: 1, step: 0.05, def: 0, digits: 2 },
    leak: { label: '漏气', min: 0, max: 1, step: 0.05, def: 0, digits: 2 }
  },
  stages: ['试管导管与烧杯', '气泡或漏气缝', '气密性判定'],
  init: function () { this._phase = 0; },
  model: function (c) {
    var sealed = c.leak < 0.25;
    var bubble = sealed && c.heat > 0.35 ? (c.heat - 0.35) : 0;
    var column = sealed && c.heat < 0.25 ? (0.25 - c.heat) * 80 : 0;
    return { sealed: sealed, bubble: bubble, column: column };
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, c = ctx.cur, M = this.model(c);
    var tx = w * 0.28, ty = h * 0.22, tw = 54, th = h * 0.38;
    g.fillStyle = T.sub; g.fillRect(tx, ty, tw, th);
    g.strokeStyle = T.axis; g.lineWidth = 2; g.strokeRect(tx, ty, tw, th);
    g.fillStyle = T.hiBSoft; g.fillRect(tx + 4, ty + th * 0.45, tw - 8, th * 0.5);
    g.fillStyle = T.ink2; g.font = '12px ' + T.font; g.fillText('试管', tx, ty - 8);
    g.strokeStyle = T.ink2; g.lineWidth = 3;
    g.beginPath(); g.moveTo(tx + tw / 2, ty); g.lineTo(tx + tw / 2, ty - 24); g.lineTo(w * 0.62, ty - 24); g.lineTo(w * 0.62, h * 0.62); g.stroke();
    var bx = w * 0.50, by = h * 0.58, bw = w * 0.28, bh = h * 0.22;
    g.fillStyle = T.hiBSoft; g.fillRect(bx, by, bw, bh);
    g.strokeStyle = T.axis; g.strokeRect(bx, by, bw, bh);
    g.fillStyle = T.ink2; g.fillText('水槽', bx, by - 6);
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2;
      if (M.bubble > 0) {
        g.fillStyle = T.hiA;
        for (var i = 0; i < 5; i++) {
          var yy = h * 0.62 - (ctx.cur.heat * 40 + i * 10) % 50;
          g.beginPath(); g.arc(w * 0.62 + Math.sin(i) * 6, yy, 3 + M.bubble * 2, 0, Math.PI * 2); g.fill();
        }
        g.font = '12px ' + T.font; g.fillText('冒泡:管内气体受热膨胀', w * 0.66, h * 0.36);
      }
      if (!M.sealed) {
        g.strokeStyle = T.hiA; g.setLineDash([3, 3]);
        g.beginPath(); g.moveTo(tx + tw, ty + 20); g.lineTo(tx + tw + 18, ty + 8); g.stroke(); g.setLineDash([]);
        g.fillStyle = T.hiA; g.fillText('漏气缝', tx + tw + 8, ty + 6);
      }
      if (M.column > 2) {
        g.fillStyle = T.hiC; g.fillRect(w * 0.62 - 4, h * 0.62 - M.column, 8, M.column);
        g.fillText('水柱 ' + ctx.fmt(M.column, 0) + ' mm', w * 0.66, h * 0.50);
      }
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3;
      g.fillStyle = T.sub; g.fillRect(w * 0.06, h * 0.06, w * 0.88, 40);
      g.fillStyle = M.sealed ? T.hiB : T.hiA; g.font = 'bold 14px ' + T.font;
      g.fillText(M.sealed ? '气密性良好:冒泡后能升起稳定水柱' : '装置漏气:没有稳定水柱,不能用来制气', w * 0.08, h * 0.12);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('leak', 0); ctx.set('heat', 0); ctx.reveal(1);
      ctx.say('先密封。捂热试管,管内气体膨胀,导管口应该冒泡。');
      ctx.tween('heat', 1, 1400);
      ctx.after(1800, function () { ctx.tween('heat', 0, 1400); ctx.say('松手冷却:气压变小,大气压把水压进导管,升起一段水柱。'); });
      ctx.after(3600, function () { ctx.reveal(2); ctx.say('有稳定水柱才算气密性好。只看见气泡还不够。'); });
    },
    heat: function (ctx) { ctx.reveal(1); ctx.tween('heat', 1, 900); },
    cool: function (ctx) { ctx.tween('heat', 0, 900); },
    leak: function (ctx) { ctx.reveal(2); ctx.tween('leak', 1, 800); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var M = this.model(ctx.cur);
    if (ctx.stage === 0) return '左边试管、右边水槽。点「播放演示」做一次气密性检验。';
    if (ctx.stage === 1) return M.sealed ? (M.bubble > 0 ? '正在冒泡:气体受热膨胀。' : (M.column > 2 ? '水柱回升 ' + ctx.fmt(M.column, 0) + ' mm。' : '密封着,下一步捂热或松手。')) : '漏气缝开着,压强差留不住。';
    return M.sealed ? '不漏气:捂热冒泡、冷却有稳定水柱,可以用来制气。' : '漏气:气泡和水柱都靠不住,先堵漏再检验。';
  },
  probe: function (ctx) { var M = this.model(ctx.cur); return { column: M.column, sealed: M.sealed ? 1 : 0 }; }
};
