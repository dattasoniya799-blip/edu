/* 场景 · 轴对称翻折 + 平移。轴为竖直中线。 */
window.__scene = {
  params: {
    u: { label: '翻折', min: 0, max: 1, step: 0.02, def: 0.35, digits: 2 },
    dx: { label: '平移', min: -40, max: 120, step: 2, def: 0, digits: 0 }
  },
  stages: ['原三角形与对称轴', '翻折后的像', '对应点连线'],
  init: function () {},
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, axis = w * 0.46, d = ctx.cur.dx, u = ctx.cur.u;
    var src = [{ x: axis - 110, y: h * 0.62 }, { x: axis - 40, y: h * 0.62 }, { x: axis - 80, y: h * 0.32 }];
    var mid = src.map(function (p) { return { x: axis + (p.x - axis) * (1 - 2 * u), y: p.y }; });
    var dst = mid.map(function (p) { return { x: p.x + d, y: p.y }; });
    g.strokeStyle = T.hiC; g.lineWidth = 2; g.setLineDash([6, 4]);
    g.beginPath(); g.moveTo(axis, h * 0.12); g.lineTo(axis, h * 0.82); g.stroke(); g.setLineDash([]);
    g.fillStyle = T.hiC; g.font = '12px ' + T.font; g.fillText('对称轴', axis + 8, h * 0.12);
    var poly = function (pts, col, fill) {
      g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath();
      g.moveTo(pts[0].x, pts[0].y); g.lineTo(pts[1].x, pts[1].y); g.lineTo(pts[2].x, pts[2].y); g.closePath(); g.stroke();
      if (fill) { g.fillStyle = fill; g.globalAlpha = 0.28; g.fill(); g.globalAlpha = 1; }
    };
    poly(src, T.hiA, T.hiASoft);
    g.fillStyle = T.hiA; g.font = 'bold 13px ' + T.mono;
    g.fillText('A', src[0].x - 14, src[0].y + 16); g.fillText('B', src[1].x + 6, src[1].y + 16); g.fillText('C', src[2].x - 6, src[2].y - 8);
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2; poly(dst, T.hiB, T.hiBSoft);
      g.fillStyle = T.hiB; g.fillText('A′', dst[0].x + 6, dst[0].y + 16); g.fillText('B′', dst[1].x + 6, dst[1].y + 16); g.fillText('C′', dst[2].x - 6, dst[2].y - 8);
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3; g.strokeStyle = T.ink2; g.lineWidth = 1.4;
      for (var i = 0; i < 3; i++) { g.beginPath(); g.moveTo(src[i].x, src[i].y); g.lineTo(dst[i].x, dst[i].y); g.stroke(); }
      g.fillStyle = T.ink1; g.font = '12px ' + T.mono;
      g.fillText('对应点连线被轴垂直平分;平移后形状大小不变', w * 0.08, h * 0.90);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('u', 0); ctx.set('dx', 0); ctx.reveal(1);
      ctx.say('橙色是原三角形。沿虚线轴翻折,对应点到轴的距离始终相等。');
      ctx.tween('u', 1, 1600);
      ctx.after(1800, function () { ctx.tween('dx', 70, 1200); ctx.say('再整体向右平移:每条对应边走同样的位移。'); });
      ctx.after(3400, function () { ctx.reveal(2); ctx.say('翻折是轴对称,平移不改变形状和大小。'); });
    },
    flip: function (ctx) { ctx.reveal(1); ctx.tween('u', 1, 1000); },
    slide: function (ctx) { ctx.reveal(2); ctx.tween('dx', 80, 1000); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    if (ctx.stage === 0) return '虚线是对称轴。点「播放演示」看三角形怎么翻过去。';
    if (ctx.stage === 1) return '翻折进度 ' + ctx.fmt(ctx.cur.u, 2) + ':对应点始终和原像关于轴对称。';
    return '平移 ' + ctx.fmt(ctx.cur.dx, 0) + ' px。变换改的是位置,全等关系不变。';
  },
  probe: function (ctx) { return { u: ctx.cur.u, dx: ctx.cur.dx }; }
};
