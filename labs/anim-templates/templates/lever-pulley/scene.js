/* 场景 · 杠杆平衡。乘积 M=F·l 决定倾斜;只经 ctx 与壳交互。 */
window.__scene = {
  params: {
    F1: { label: 'F₁', min: 1, max: 8, step: 0.5, def: 4, digits: 1 },
    l1: { label: 'l₁', min: 1, max: 5, step: 0.5, def: 2, digits: 1 },
    F2: { label: 'F₂', min: 1, max: 8, step: 0.5, def: 2, digits: 1 },
    l2: { label: 'l₂', min: 1, max: 5, step: 0.5, def: 4, digits: 1 }
  },
  stages: ['杠杆与两侧钩码', '力的箭头与力臂', '乘积读数与平衡判据'],
  init: function () {},
  model: function (c) {
    var L = c.F1 * c.l1, R = c.F2 * c.l2, d = L - R;
    var tilt = Math.max(-0.28, Math.min(0.28, d * 0.035));
    var state = Math.abs(d) < 0.15 ? 'level' : (d > 0 ? 'left' : 'right');
    return { L: L, R: R, d: d, tilt: tilt, state: state };
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, c = ctx.cur, M = this.model(c);
    var cx = w * 0.5, cy = h * 0.48, half = Math.min(w, h) * 0.38, unit = half / 5;
    var ang = M.tilt;
    var px = function (x, y) { return { x: cx + x * Math.cos(ang) - y * Math.sin(ang), y: cy + x * Math.sin(ang) + y * Math.cos(ang) }; };
    g.fillStyle = T.sub; g.fillRect(0, h * 0.78, w, h * 0.22);
    g.fillStyle = T.ink3; g.fillRect(cx - 8, cy, 16, h * 0.30);
    g.beginPath(); g.moveTo(cx - 18, h * 0.78); g.lineTo(cx, cy + 4); g.lineTo(cx + 18, h * 0.78); g.closePath(); g.fill();
    var a = px(-half, 0), b = px(half, 0);
    g.strokeStyle = T.axis; g.lineWidth = 8; g.lineCap = 'round';
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    g.fillStyle = T.ink1; g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = T.ink2; g.font = '12px ' + T.mono; g.fillText('O 支点', cx + 10, cy - 10);
    var hang = function (side, F, l, col, name) {
      var x = side * l * unit, p = px(x, 0), q = px(x, 18 + F * 6);
      g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
      g.fillStyle = col; g.fillRect(q.x - 10, q.y, 20, 10 + F * 3);
      g.font = 'bold 12px ' + T.mono; g.fillText(name, q.x - 10, q.y + 22 + F * 3);
    };
    hang(-1, c.F1, c.l1, T.hiA, 'F₁');
    hang(1, c.F2, c.l2, T.hiB, 'F₂');
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2;
      var arm = function (side, l, col, lab) {
        var p0 = px(0, -16), p1 = px(side * l * unit, -16);
        g.strokeStyle = col; g.lineWidth = 2; g.setLineDash([5, 4]);
        g.beginPath(); g.moveTo(p0.x, p0.y); g.lineTo(p1.x, p1.y); g.stroke(); g.setLineDash([]);
        g.fillStyle = col; g.font = '12px ' + T.mono;
        g.fillText(lab + '=' + ctx.fmt(l), (p0.x + p1.x) / 2 - 10, Math.min(p0.y, p1.y) - 6);
      };
      arm(-1, c.l1, T.hiA, 'l₁'); arm(1, c.l2, T.hiB, 'l₂');
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3;
      g.fillStyle = T.sub; g.fillRect(w * 0.06, h * 0.06, w * 0.88, 54);
      g.font = '13px ' + T.mono;
      g.fillStyle = T.hiA; g.fillText('F₁l₁ = ' + ctx.fmt(c.F1) + '×' + ctx.fmt(c.l1) + ' = ' + ctx.fmt(M.L), w * 0.08, h * 0.10);
      g.fillStyle = T.hiB; g.fillText('F₂l₂ = ' + ctx.fmt(c.F2) + '×' + ctx.fmt(c.l2) + ' = ' + ctx.fmt(M.R), w * 0.08, h * 0.16);
      g.fillStyle = T.hiC; g.font = 'bold 13px ' + T.font;
      g.fillText(M.state === 'level' ? '两边相等 → 水平平衡' : (M.state === 'left' ? '左边乘积更大 → 左端下沉' : '右边乘积更大 → 右端下沉'), w * 0.50, h * 0.13);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      ctx.set('F2', 1); ctx.reveal(1);
      ctx.say('左边 4×2=8,右边还很小:杆向左倒。力大的一边不一定赢,要看乘积。');
      ctx.after(1600, function () { ctx.tween('F2', 2, 1400); ctx.say('把右侧力加到 2 N:4×2 = 2×4,两边乘积一样。'); });
      ctx.after(3400, function () { ctx.reveal(2); ctx.say('F₁l₁ = F₂l₂ 时杠杆才水平停住。'); });
    },
    balance: function (ctx) { ctx.reveal(2); ctx.tween('F2', (ctx.cur.F1 * ctx.cur.l1) / Math.max(0.5, ctx.cur.l2), 1200); },
    tipLeft: function (ctx) { ctx.reveal(1); ctx.tween('F1', Math.min(8, ctx.cur.F1 + 2), 900); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var c = ctx.cur, M = this.model(c);
    if (ctx.stage === 0) return '左侧 ' + ctx.fmt(c.F1) + ' N,右侧 ' + ctx.fmt(c.F2) + ' N。点「播放演示」看它会不会水平。';
    if (ctx.stage === 1) return '力臂是支点到力的作用线的垂直距离,不是斜杆上的挂钩距离。';
    if (M.state === 'level') return 'F₁l₁ = ' + ctx.fmt(M.L) + ' = F₂l₂:两边乘积相等,杠杆水平。';
    return (M.state === 'left' ? '左边' : '右边') + '乘积更大(' + ctx.fmt(M.L) + ' vs ' + ctx.fmt(M.R) + '):杆往乘积大的一端倒。';
  },
  probe: function (ctx) { var M = this.model(ctx.cur); return { L: M.L, R: M.R, tilt: M.tilt }; }
};
