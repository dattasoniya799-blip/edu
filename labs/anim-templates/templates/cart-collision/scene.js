/* 场景 · 一维小车碰撞。内部时间参数 t(s)驱动位置;B 车起点固定 7 m;碰后速度按恢复系数 e 计算。 */
window.__scene = {
  params: {
    m1: { label: 'm₁', min: 0.5, max: 5, step: 0.1, def: 2, digits: 1 },
    m2: { label: 'm₂', min: 0.5, max: 5, step: 0.1, def: 1, digits: 1 },
    v1: { label: 'v₁', min: -4, max: 4, step: 0.1, def: 3, digits: 1 },
    v2: { label: 'v₂', min: -4, max: 4, step: 0.1, def: 0, digits: 1 },
    x1: { label: 'A 起点', min: 0.5, max: 5, step: 0.1, def: 1, digits: 1 },
    e: { label: 'e', min: 0, max: 1, step: 0.05, def: 1, digits: 2 },
    t: { label: '时间 t', min: 0, max: 6, step: 0.05, def: 0, digits: 2, hidden: true }
  },
  stages: ['轨道与两辆车', '速度箭头与动量条', '碰前碰后读数'],
  CART: 0.9, XB: 7, TRACK: 12,
  init: function () {},
  model: function (c) {
    var gap = this.XB - (c.x1 + this.CART), rel = c.v1 - c.v2;
    var tc = rel > 0.01 ? gap / rel : Infinity;
    var M = c.m1 + c.m2;
    var u1 = (c.m1 * c.v1 + c.m2 * c.v2 + c.m2 * c.e * (c.v2 - c.v1)) / M;
    var u2 = (c.m1 * c.v1 + c.m2 * c.v2 + c.m1 * c.e * (c.v1 - c.v2)) / M;
    var t = c.t, xa, xb, va, vb, phase;
    if (t < tc) { xa = c.x1 + c.v1 * t; xb = this.XB + c.v2 * t; va = c.v1; vb = c.v2; phase = 'before'; }
    else { var dt = t - tc; xa = c.x1 + c.v1 * tc + u1 * dt; xb = this.XB + c.v2 * tc + u2 * dt; va = u1; vb = u2; phase = 'after'; }
    return { tc: tc, xa: xa, xb: xb, va: va, vb: vb, u1: u1, u2: u2, phase: phase, pBefore: c.m1 * c.v1 + c.m2 * c.v2, pAfter: c.m1 * u1 + c.m2 * u2 };
  },
  draw: function (ctx, g, w, h) {
    var T = ctx.tokens, c = ctx.cur, M = this.model(c), self = this;
    var pad = w * 0.05, s = (w - 2 * pad) / this.TRACK, y0 = h * 0.62;
    var X = function (x) { return pad + x * s; };
    g.strokeStyle = T.axis; g.lineWidth = 3; g.beginPath(); g.moveTo(pad, y0); g.lineTo(w - pad, y0); g.stroke();
    g.fillStyle = T.ink3; g.font = '11px ' + T.mono;
    for (var i = 0; i <= this.TRACK; i += 2) { g.fillText(i + ' m', X(i) - 8, y0 + 16); g.beginPath(); g.moveTo(X(i), y0); g.lineTo(X(i), y0 + 5); g.stroke(); }
    var cart = function (x, m, col, name) {
      var cw = self.CART * s, ch = Math.min(h * 0.12, 20 + m * 6);
      g.fillStyle = col; g.fillRect(X(x), y0 - ch - 6, cw, ch);
      g.fillStyle = T.ink1; g.beginPath(); g.arc(X(x) + cw * 0.25, y0 - 4, 4, 0, Math.PI * 2); g.arc(X(x) + cw * 0.75, y0 - 4, 4, 0, Math.PI * 2); g.fill();
      g.fillStyle = col; g.font = 'bold 13px ' + T.mono; g.fillText(name + ' ' + ctx.fmt(m) + 'kg', X(x), y0 - ch - 12);
      return { cx: X(x) + cw / 2, top: y0 - ch - 6 };
    };
    var A = cart(M.xa, c.m1, T.hiA, 'A'), B = cart(M.xb, c.m2, T.hiB, 'B');
    var a2 = ctx.stageAlpha(1);
    if (a2 > 0.01) {
      g.globalAlpha = a2;
      var arrow = function (cx, top, v, col) {
        if (Math.abs(v) < 0.05) return;
        var L = v * s * 0.5, y = top - 14; g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(cx, y); g.lineTo(cx + L, y); g.stroke();
        g.beginPath(); g.moveTo(cx + L, y); g.lineTo(cx + L - Math.sign(v) * 8, y - 5); g.lineTo(cx + L - Math.sign(v) * 8, y + 5); g.closePath(); g.fill();
      };
      arrow(A.cx, A.top, M.va, T.hiA); arrow(B.cx, B.top, M.vb, T.hiB);
      // 动量条
      var bx = pad, by = h * 0.82, unit = (w - 2 * pad) / 24;
      var bar = function (yy, p1, p2, label) {
        g.fillStyle = T.ink2; g.font = '11px ' + T.mono; g.fillText(label, bx, yy - 4);
        var o = bx + 12 * unit; g.strokeStyle = T.rule; g.beginPath(); g.moveTo(o, yy - 2); g.lineTo(o, yy + 12); g.stroke();
        g.fillStyle = T.hiA; g.fillRect(Math.min(o, o + p1 * unit), yy, Math.abs(p1) * unit, 5);
        g.fillStyle = T.hiB; g.fillRect(Math.min(o + p1 * unit, o + p1 * unit + p2 * unit), yy + 6, Math.abs(p2) * unit, 5);
      };
      bar(by, c.m1 * M.va, c.m2 * M.vb, '动量 m·v(A 橙、B 绿):总长 = ' + ctx.fmt(c.m1 * M.va + c.m2 * M.vb, 2));
      g.globalAlpha = 1;
    }
    var a3 = ctx.stageAlpha(2);
    if (a3 > 0.01) {
      g.globalAlpha = a3; var x0 = w * 0.55, yy = h * 0.08;
      g.fillStyle = T.sub; g.fillRect(x0 - 6, yy - 14, w * 0.42, 66);
      g.font = '12px ' + T.mono; g.fillStyle = T.ink1;
      g.fillText('碰前 v₁=' + ctx.fmt(c.v1) + ' v₂=' + ctx.fmt(c.v2) + '  p=' + ctx.fmt(M.pBefore, 2), x0, yy + 2);
      g.fillText('碰后 v₁\'=' + ctx.fmt(M.u1) + ' v₂\'=' + ctx.fmt(M.u2) + '  p=' + ctx.fmt(M.pAfter, 2), x0, yy + 20);
      g.fillStyle = T.hiC; g.fillText(M.phase === 'before' ? '尚未接触(t = ' + ctx.fmt(c.t, 2) + ' s)' : '已碰撞:总动量不变,速度重新分配', x0, yy + 40);
      g.globalAlpha = 1;
    }
  },
  actions: {
    play: function (ctx) {
      var M = this_(ctx).model(ctx.target); ctx.set('t', 0); ctx.reveal(1);
      ctx.say('A 车向 B 车滑去。盯住两根动量条的总长。');
      var tc = Math.min(M.tc, 5);
      ctx.tween('t', tc, tc * 700);
      ctx.after(tc * 700 + 300, function () { ctx.reveal(2); ctx.tween('t', Math.min(6, tc + 1.5), 1500); ctx.say('碰后两车速度都变了,但动量条总长一点没变。'); });
    },
    approach: function (ctx) { var M = this_(ctx).model(ctx.target); ctx.set('t', 0); ctx.tween('t', Math.min(M.tc, 5), 1400); },
    collide: function (ctx) { var M = this_(ctx).model(ctx.target); ctx.set('t', 0); ctx.tween('t', Math.min(M.tc, 5), 1400); ctx.reveal(1); },
    rebound: function (ctx) { var M = this_(ctx).model(ctx.target); ctx.reveal(2); ctx.set('t', Math.min(M.tc, 5)); ctx.tween('t', Math.min(6, Math.min(M.tc, 5) + 1.5), 1500); },
    move: function (ctx, p) { if (p && p.param) ctx.tween(p.param, Number(p.to), p.durationMs || 1200); }
  },
  feedback: function (ctx) {
    var c = ctx.cur, M = this.model(c);
    if (ctx.stage === 0) return 'A:' + ctx.fmt(c.m1) + ' kg,' + ctx.fmt(c.v1) + ' m/s;B:' + ctx.fmt(c.m2) + ' kg,' + ctx.fmt(c.v2) + ' m/s。点「播放演示」看它们相撞。';
    if (ctx.stage === 1) return M.phase === 'before' ? '碰前总动量 ' + ctx.fmt(M.pBefore, 2) + ':两根条加起来这么长。' : '碰后 A ' + ctx.fmt(M.va) + ' m/s、B ' + ctx.fmt(M.vb) + ' m/s:各自变了,总长仍是 ' + ctx.fmt(M.pAfter, 2) + '。';
    return 'e = ' + ctx.fmt(c.e, 2) + (c.e < 0.05 ? ':完全非弹性,碰后两车同速 ' + ctx.fmt(M.u1) + ' m/s。' : ':碰后 A ' + ctx.fmt(M.u1) + '、B ' + ctx.fmt(M.u2) + ' m/s,总动量 ' + ctx.fmt(M.pAfter, 2) + ' 与碰前相等。');
  },
  probe: function (ctx) { var M = this.model(ctx.cur); return { xa: M.xa, xb: M.xb }; }
};
/* actions 里用 this_ 取场景对象(actions 由壳以 actions[name](ctx) 调用,this 不是场景) */
function this_() { return window.__scene; }
