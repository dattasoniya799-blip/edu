/* 转盘与面积中的概率：P = 该区域圆心角 / 360°；转两次时把转盘分成相同的小扇形再列表 */
JY.register((() => {
  const { S, T, fracT, vis, sub, ease, easeOut, arc, arrow, dot, pulse } = JY;
  const O = [300, 322], R = 175, RX = 575;
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  const COLOR = [["红", "keyS"], ["蓝", "mainS"], ["绿", "okS"], ["紫", "altS"], ["黄", "obj"], ["白", "bg"]];
  const SPARE = ["mainS", "okS", "altS", "obj", "liquid", "soft", "keyS"];
  const rad = d => d * Math.PI / 180, at = (deg, r) => [O[0] + r * Math.cos(rad(deg)), O[1] + r * Math.sin(rad(deg))];
  const tw = (s, size) => [...String(s).replace(/`|_\{|\^\{|\}/g, "")].reduce((w, c) => w + (/[\x00-\xff]/.test(c) ? 0.55 : 1) * size, 0);

  function build(P){
    const secs = P.sectors, names = [...new Set(secs.map(s => s.name))];
    const target = P.target == null ? secs[0].name : P.target;
    // 颜色：名字里带颜色字的用对应颜色，其余依次取
    const used = new Set(), col = {};
    names.forEach(n => { const c = COLOR.find(([w]) => n.includes(w)); if (c && !used.has(c[1])){ col[n] = c[1]; used.add(c[1]); } });
    names.forEach(n => { if (!col[n]){ const c = SPARE.find(x => !used.has(x)); col[n] = c; used.add(c); } });
    let a = -90;
    const S2 = secs.map(s => { const o = { ...s, a0: a, a1: a + s.angle, mid: a + s.angle / 2, fill: col[s.name], hit: s.name === target }; a += s.angle; return o; });
    // 标注：放得下就写在扇形里，否则写在圆外。扇形要被等分线平分时，标注挪到一个小扇形的正中，避开等分线
    const gg = S2.reduce((t, s) => gcd(t, s.angle), 0), uu = 360 / gg, eq = uu === S2.length && S2.every(s => s.angle === gg);
    S2.forEach(s => { const np = s.angle / gg; s.lm = !eq && uu <= 36 && np % 2 === 0 ? s.mid - gg / 2 : s.mid; });
    S2.forEach(s => { const w = Math.max(tw(s.name, 19), tw(s.angle + "°", 17)) + 10;
      const inside = c => [[-w / 2, -20], [w / 2, -20], [-w / 2, 26], [w / 2, 26]].every(([dx, dy]) => { const x = c[0] + dx - O[0], y = c[1] + dy - O[1];
        if (Math.hypot(x, y) > R - 6) return false; let d = Math.atan2(y, x) * 180 / Math.PI; while (d < s.a0) d += 360; while (d > s.a0 + 360) d -= 360; return d >= s.a0 + 1 && d <= s.a1 - 1; });
      const c = [0.64, 0.56, 0.72].map(f => at(s.lm, R * f)).find(inside);
      if (c){ s.lab = c; s.out = false; }
      else { const d = [Math.cos(rad(s.lm)), Math.sin(rad(s.lm))], ext = Math.abs(d[0]) * w / 2 + Math.abs(d[1]) * 24; s.lab = at(s.lm, R + 12 + ext); s.lab[1] -= 3; s.out = true; } });
    const M = S2.filter(s => s.hit).reduce((t, s) => t + s.angle, 0), g0 = S2.reduce((t, s) => gcd(t, s.angle), 0), u = 360 / g0, t = M / g0;
    // 等分后的小扇形（用于列表）
    const cnt = {}, tot = {}; S2.forEach(s => tot[s.name] = (tot[s.name] || 0) + s.angle / g0);
    const parts = []; S2.forEach(s => { for (let i = 0; i < s.angle / g0; i++){ cnt[s.name] = (cnt[s.name] || 0) + 1; parts.push({ name: s.name, hit: s.hit, label: s.name + (tot[s.name] > 1 ? `_{${cnt[s.name]}}` : "") }); } });
    const cw = Math.min(62, 340 / (u + 1)), ch = Math.min(38, 236 / (u + 1));
    const table = u <= 6 && parts.every(p => tw(p.label, 15) <= cw - 6);
    return { S: S2, target, M, g0, u, t, parts, table, cw, ch, equal: u === S2.length && S2.every(s => s.angle === g0) };
  }
  /* 一行式子：parts 里是文字或 {f:[上,下]}，以 x 为左端（anchor="start"）或中心 */
  function eqLine(g, x, y, parts, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), size = o.size || 24, st = { size, weight: 600, fill: o.fill || "key" }; let cx = 0;
    parts.forEach(p => { if (typeof p === "string"){ const t = T(gg, cx, y + size * 0.35, p, st); cx += t.getComputedTextLength() + 9; }
      else { const fg = S(gg, "g", {}), w = fracT(fg, 0, y, String(p.f[0]), String(p.f[1]), st); fg.setAttribute("transform", `translate(${cx + w / 2},0)`); cx += w + 9; } });
    gg.setAttribute("transform", `translate(${o.anchor === "middle" ? x - (cx - 9) / 2 : x},0)`);
    return cx - 9;
  }
  const red = (a, b) => { const d = gcd(a, b); return [a / d, b / d]; };
  const fracPart = (a, b) => { const [p, q] = red(a, b); return q === 1 ? String(p) : { f: [p, q] }; };
  const fracHr = (a, b) => { const [p, q] = red(a, b); return q === 1 ? String(p) : JY.fracH(p, q); };
  /* 字幕：a/b，能约分才写“= 约分后” */
  const pH = (a, b) => { const q = red(a, b)[1], f = JY.fracH(a, b);
    return q === b ? `<b>${f}</b>` : `${f} = <b>${fracHr(a, b)}</b>`; };

  return {
    id: "math-prob-area", subject: "数学", module: "统计与概率", title: "转盘与面积中的概率",
    desc: "给出转盘各扇形的名字和圆心角，画出转盘，求指针落在某区域的概率（圆心角 ÷ 360°），并提示转两次时把转盘分成相同的小扇形再列表。转盘、几何概率（面积比）类题目用它。",
    kps: ["几何概率：概率 = 区域面积 ÷ 总面积", "转盘问题：概率 = 圆心角 ÷ 360°", "转盘转两次用列表法求概率"],
    params: [
      { key: "sectors", label: "扇形", type: "json", desc: "数组，按顺时针排列，每项 { name: 名字（1～3 个字，同名的扇形算同一区域）, angle: 圆心角（整数度，至少 20） }，2～8 项，角度之和必须是 360。如 [{\"name\":\"红\",\"angle\":120},{\"name\":\"蓝\",\"angle\":240}]" },
      { key: "target", label: "所求区域", type: "json", optional: true, desc: "字符串，要求概率的区域名字，必须是 sectors 里的某个 name；不填就用第一个扇形" } ],
    validate(P){
      const s = P.sectors;
      if (!Array.isArray(s) || s.length < 2 || s.length > 8) return "“sectors”必须是 2～8 项的数组，每项形如 { \"name\": \"红\", \"angle\": 120 }。";
      for (const x of s){
        if (!x || typeof x.name !== "string" || !x.name.trim() || [...x.name].length > 3) return "每个扇形的 name 必须是 1～3 个字的字符串，如 \"红\"、\"一等奖\"。";
        if (typeof x.angle !== "number" || !Number.isInteger(x.angle)) return `扇形“${x.name}”的 angle 必须是整数（度）。`;
        if (x.angle < 20) return `扇形“${x.name}”的圆心角只有 ${x.angle}°，太小画不清。请让每个扇形至少 20°。`;
      }
      const sum = s.reduce((t, x) => t + x.angle, 0);
      if (sum !== 360) return `各扇形的圆心角之和是 ${sum}°，不是 360°。请调整角度，让它们加起来正好 360°。`;
      const names = [...new Set(s.map(x => x.name))];
      if (names.length < 2) return "所有扇形同名，指针一定落在这个区域（必然事件），不用画。请至少给出两个不同的区域。";
      if (names.length > 6) return `不同的区域有 ${names.length} 个，颜色分不清。请不超过 6 个。`;
      if (P.target != null && (typeof P.target !== "string" || !names.includes(P.target))) return `target 必须是 sectors 里的某个名字（${names.join("、")}）。`;
      return null;
    },
    presets: [
      { name: "三等分（红黄蓝）", p: { sectors: [{ name: "红", angle: 120 }, { name: "黄", angle: 120 }, { name: "蓝", angle: 120 }], target: "红" } },
      { name: "不等分（红 120° 蓝 240°）", p: { sectors: [{ name: "红", angle: 120 }, { name: "蓝", angle: 240 }], target: "蓝" } },
      { name: "同色分成两块", p: { sectors: [{ name: "红", angle: 60 }, { name: "白", angle: 120 }, { name: "红", angle: 60 }, { name: "白", angle: 120 }], target: "红" } },
      { name: "四个区域", p: { sectors: [{ name: "红", angle: 90 }, { name: "黄", angle: 90 }, { name: "蓝", angle: 60 }, { name: "绿", angle: 120 }], target: "绿" } },
      { name: "抽奖转盘（小扇形）", p: { sectors: [{ name: "一等奖", angle: 20 }, { name: "二等奖", angle: 40 }, { name: "三等奖", angle: 60 }, { name: "谢谢", angle: 240 }], target: "一等奖" } },
      { name: "填错的例子（角度和不是 360°）", p: { sectors: [{ name: "红", angle: 100 }, { name: "蓝", angle: 250 }] }, bad: true } ],
    stepNames: ["转盘", "各圆心角", "求概率", "转两次", "结论"],
    caption(P, s){
      const b = build(P), tg = `“${b.target}”`;
      switch (s){
        case 0: return `转盘被分成 ${b.S.length} 个扇形。转动转盘，指针停下时落在哪个区域是随机的。`;
        case 1: return `各扇形的圆心角：${b.S.map(x => x.angle + "°").join(" + ")} = 360°。圆心角越大，扇形面积越大。`;
        case 2: return `指针落在某区域的概率 = 该区域的圆心角 ÷ 360°。所以 <i>P</i>（落在${tg}）= ${JY.fracH(b.M + "°", "360°")} = <b>${fracHr(b.M, 360)}</b>。`;
        case 3: return b.equal ? `转两次时，${b.u} 个扇形一样大，每次落在各扇形的可能性相等，可以列表：共 ${b.u} × ${b.u} = ${b.u * b.u} 种结果。`
          : `转两次时，各扇形不一样大，要先按 ${b.g0}° 把转盘分成 ${b.u} 个相同的小扇形，${tg}占 ${b.t} 个${b.table ? "，再列表" : ""}。`;
        default: return b.table ? `表中两次都落在${tg}的有 ${b.t * b.t} 种，所以 <i>P</i>（两次都落在${tg}）= ${pH(b.t * b.t, b.u * b.u)}。`
          : `${b.u} 个小扇形等可能，${tg}占 ${b.t} 个，<i>P</i>（落在${tg}）= ${pH(b.t, b.u)}，与按圆心角算的一致。`;
      }
    },
    draw(g, P, s, k){
      const b = build(P);
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      T(g, 24, 38, "转盘中的概率", { size: 27, fill: "main", weight: 600, halo: false });
      // 扇形
      const sw = ease(sub(a0, 0, 0.5)) * 360;
      b.S.forEach(x => { const e = Math.min(x.a1, -90 + sw); if (e <= x.a0) return;
        arc(g, O, R, x.a0, e, { sector: true, color: "ink", width: 2.2, fill: x.fill, opacity: x.hit || a2 <= 0 ? 1 : 1 - 0.55 * a2 }); });
      // 等分线（第 4 步）
      if (a3 > 0 && !b.equal && b.u <= 36){
        const bounds = new Set(b.S.map(x => ((x.a0 % 360) + 360) % 360));
        for (let i = 0; i < b.u; i++){ const d = -90 + i * b.g0; if (bounds.has(((d % 360) + 360) % 360)) continue;
          JY.seg(g, O, at(d, R), { color: "aux", width: 1.8, dash: "6 5", progress: ease(sub(a3, 0, 0.5)) }); }
      }
      // 所求区域的轮廓
      if (a2 > 0) b.S.forEach(x => { if (x.hit) arc(g, O, R, x.a0, x.a0 + x.angle * ease(sub(a2, 0, 0.6)), { sector: true, color: "key", width: 4, opacity: 1 }); });
      // 标注：名字（第 1 步），圆心角（第 2 步）
      b.S.forEach(x => { const [lx, ly] = x.lab;
        T(g, lx, ly + 2, x.name, { size: 19, anchor: "middle", weight: 600, fill: x.hit && a2 > 0 ? "key" : "ink", opacity: sub(a0, 0.4, 0.7) });
        if (a1 > 0) T(g, lx, ly + 24, x.angle + "°", { size: 17, anchor: "middle", fill: "main", weight: 600, opacity: sub(a1, 0.2, 0.8) }); });
      // 圆心角的弧（第 2 步，靠近圆心）
      if (a1 > 0) b.S.forEach((x, i) => { const n = b.S.length, st = 0.6 * i / n;
        arc(g, O, 26, x.a0 + 3, x.a0 + 3 + (x.angle - 6) * ease(sub(a1, st, st + 0.4)), { color: "main", width: 2 }); });
      // 指针：转几圈后停在所求区域
      const tgt = b.S.find(x => x.hit), stop = tgt.a0 + Math.min(tgt.angle * 0.35, 30);
      const ang = -90 + (stop + 90 + 720) * easeOut(sub(a0, 0.3, 1));
      const tip = at(ang, R * 0.44);
      arrow(g, O[0], O[1], tip[0], tip[1], "ink", 4, { head: 14 });
      dot(g, O, { r: 8, color: "ink" });

      // ---- 右侧 ----
      if (a2 > 0){
        const o = sub(a2, 0.4, 1);
        T(g, RX, 112, `指针落在“${b.target}”的概率：`, { size: 20, opacity: o });
        const hits = b.S.filter(x => x.hit), top = hits.length > 1 ? hits.map(x => x.angle + "°").join(" + ") : b.M + "°";
        eqLine(g, RX, 160, ["`P` =", { f: [top, "360°"] }, "=", fracPart(b.M, 360)], { opacity: o });
      }
      if (a3 > 0){
        const o = sub(a3, 0.3, 0.8);
        T(g, RX, 230, b.equal ? (b.table ? `转两次（列表法）：` : `${b.u} 个扇形一样大，转两次可列 ${b.u} × ${b.u} 的表`) : `按 ${b.g0}° 等分成 ${b.u} 个小扇形，“${b.target}”占 ${b.t} 个`, { size: 18, fill: "aux", opacity: o });
        if (b.table){
          const { cw, ch, parts, u } = b, x0 = RX, y0 = 246, W = cw * (u + 1), H = ch * (u + 1), tb = S(g, "g", { opacity: o });
          S(tb, "rect", { x: x0, y: y0 + ch, width: cw, height: ch * u, fill: "soft" });
          S(tb, "rect", { x: x0 + cw, y: y0, width: cw * u, height: ch, fill: "soft" });
          parts.forEach((pi, i) => parts.forEach((pj, j) => { if (pi.hit && pj.hit && a4 > 0)
            S(tb, "rect", { x: x0 + cw * (j + 1) + 3, y: y0 + ch * (i + 1) + 3, width: cw - 6, height: ch - 6, rx: 4, fill: "okS", stroke: "ok", "stroke-width": 1.6, opacity: sub(a4, 0, 0.5) }); }));
          S(tb, "rect", { x: x0, y: y0, width: W, height: H, fill: "none", stroke: "ink", "stroke-width": 1.8 });
          for (let i = 1; i <= u; i++){
            S(tb, "line", { x1: x0, y1: y0 + ch * i, x2: x0 + W, y2: y0 + ch * i, stroke: "ink", "stroke-width": i === 1 ? 1.8 : 1 });
            S(tb, "line", { x1: x0 + cw * i, y1: y0, x2: x0 + cw * i, y2: y0 + H, stroke: "ink", "stroke-width": i === 1 ? 1.8 : 1 }); }
          S(tb, "line", { x1: x0, y1: y0, x2: x0 + cw, y2: y0 + ch, stroke: "ink", "stroke-width": 1 });
          parts.forEach((p, i) => {
            T(tb, x0 + cw * (i + 1.5), y0 + ch / 2 + 5.5, p.label, { size: 15, anchor: "middle", fill: p.hit ? "key" : "ink", weight: 600, halo: false });
            T(tb, x0 + cw / 2, y0 + ch * (i + 1.5) + 5.5, p.label, { size: 15, anchor: "middle", fill: p.hit ? "key" : "ink", weight: 600, halo: false }); });
          if (a4 > 0) parts.forEach((pi, i) => parts.forEach((pj, j) => { if (pi.hit && pj.hit)
            T(g, x0 + cw * (j + 1.5), y0 + ch * (i + 1.5) + 6, "✓", { size: 17, anchor: "middle", fill: "ok", weight: 600, halo: false, opacity: sub(a4, 0.2, 0.6) }); }));
        }
      }
      if (a4 > 0){
        const o = sub(a4, 0.4, 1);
        if (b.table){
          T(g, RX, 512, `两次都落在“${b.target}”的概率：`, { size: 20, opacity: o });
          eqLine(g, RX, 552, ["`P` =", { f: [b.t * b.t, b.u * b.u] }, ...(red(b.t * b.t, b.u * b.u)[1] !== b.u * b.u ? ["=", fracPart(b.t * b.t, b.u * b.u)] : [])], { opacity: o });
        } else {
          T(g, RX, 300, `${b.u} 个小扇形等可能，所以`, { size: 20, opacity: o });
          eqLine(g, RX, 350, ["`P` =", { f: [b.t, b.u] }, ...(red(b.t, b.u)[1] !== b.u ? ["=", fracPart(b.t, b.u)] : [])], { opacity: o, fill: "ok" });
        }
        if (s === 4) pulse(g, at(tgt.mid, R * 0.6), a4, "key", 10);
      }
    }
  };
})());
