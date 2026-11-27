/* 通用电路图 —— 给电学题配图：串联、并联（可嵌套两层）、电压表、电流方向。
 * 布局：最外层是矩形回路，电源在上边；最外层的元件分到上、下两条边，并联部分画成并排的支路（向回路里面排）。 */
JY.register((() => {
  const { S, T, vis, sub, ease, clamp, pulse, arrow } = JY;
  const KINDS = ["battery", "switch", "lamp", "resistor", "rheostat", "ammeter", "motor", "bell"];
  const KNAME = { battery: "电源", switch: "开关", lamp: "灯泡", resistor: "电阻", rheostat: "滑动变阻器", ammeter: "电流表", motor: "电动机", bell: "电铃" };
  const LOADS = new Set(["lamp", "resistor", "rheostat", "motor", "bell"]);
  /* 元件符号（局部坐标：导线在 y=0，电流沿 +x，“上”是 −y）：hw 接线端到中心的距离，up/down 符号伸出导线的高度，slot 占的宽度 */
  const SYM = {
    battery: { hw: 7, up: 26, down: 26, slot: 76 }, switch: { hw: 24, up: 26, down: 6, slot: 98 },
    lamp: { hw: 18, up: 18, down: 18, slot: 92 }, resistor: { hw: 28, up: 10, down: 10, slot: 102 },
    rheostat: { hw: 37, up: 38, down: 10, slot: 114 }, ammeter: { hw: 18, up: 18, down: 18, slot: 92 },
    motor: { hw: 18, up: 18, down: 18, slot: 92 }, bell: { hw: 19, up: 33, down: 2, slot: 92 } };
  const LS = 20, PADX = 38, RUNG_GAP = 4, RUNG_MIN = 66, END = 40, VR = 18;
  const AREA = [40, 62, 920, 530];                     // 电路图可用的范围（下面留给结论）
  const LAB_RE = /^[A-Za-z0-9一-龥]{1,4}$/;

  /* ---------- 文字 ---------- */
  /* 标注：首字母斜体、其余写成下标（L1 → L₁）；电表的字母用正体（A₁、V₂） */
  const labT = (s, up) => { const m = String(s).match(/^([A-Za-z])(.+)$/), q = c => up ? c : "`" + c + "`"; return m ? q(m[1]) + "_{" + m[2] + "}" : /^[A-Za-z]$/.test(s) ? q(s) : String(s); };
  const labH = (s, up) => { const m = String(s).match(/^([A-Za-z])(.+)$/), q = c => up ? c : `<i>${c}</i>`; return m ? `${q(m[1])}<sub>${m[2]}</sub>` : /^[A-Za-z]$/.test(s) ? q(s) : String(s); };
  const cw = (c, z) => /[⺀-￿]/.test(c) ? z : /[0-9]/.test(c) ? z * 0.56 : /[A-Z]/.test(c) ? z * 0.7 : z * 0.56;
  const estW = (s, z) => { const m = String(s).match(/^([A-Za-z])(.+)$/); if (!m) return [...String(s)].reduce((w, c) => w + cw(c, z), 0);
    return cw(m[1], z) + [...m[2]].reduce((w, c) => w + cw(c, z * 0.68), 0); };
  /* 电流表写 "A"、电动机写 "M" 时圈里已经有这个字母，不再在旁边重复 */
  const showLab = e => !!e.label && !(e.kind === "ammeter" && e.label === "A") && !(e.kind === "motor" && e.label === "M");
  const nameT = e => e.label ? labT(e.label, e.kind === "ammeter") : KNAME[e.kind];
  const nameH = e => e.label ? labH(e.label, e.kind === "ammeter") : KNAME[e.kind];
  const listH = (arr, sep = "、") => arr.map(nameH).join(sep);
  const vmT = v => labT(v.label, true), vmH = v => labH(v.label, true);

  /* ---------- 解析 + 校验 ---------- */
  function parse(P){
    let msg = null; const els = [];
    const fail = m => { if (!msg) msg = m; return null; };
    function norm(node, path){
      if (msg) return null;
      if (Array.isArray(node)) node = { type: "series", items: node };
      if (!node || typeof node !== "object") return fail(`${path} 必须是对象：元件写成 {"kind":"lamp","label":"L1"}，串联、并联写成 {"type":"series"|"parallel","items":[...]}。`);
      if (node.kind != null){
        if (node.kind === "voltmeter") return fail(`电压表不要写进 circuit，请写在 voltmeters 里，如 [{"across":["L1"]}]。`);
        if (!KINDS.includes(node.kind)) return fail(`元件种类“${node.kind}”不认识（${path}）。只能用：${KINDS.join("、")}。`);
        if (node.label != null && !(typeof node.label === "string" && LAB_RE.test(node.label))) return fail(`元件标注 ${JSON.stringify(node.label)} 不合适：只能是 1~4 个字母、数字或汉字，如 "L1"、"R"、"S"。`);
        if (node.closed != null && typeof node.closed !== "boolean") return fail(`开关的 closed 只能是 true（闭合）或 false（断开）。`);
        const e = { t: "el", kind: node.kind, label: node.label || null, closed: node.kind !== "switch" || node.closed !== false, id: els.length };
        els.push(e); return e;
      }
      if (node.type !== "series" && node.type !== "parallel") return fail(`${path} 既没有 kind（元件），type 也不是 "series" 或 "parallel"。`);
      if (!Array.isArray(node.items) || !node.items.length) return fail(`${path} 的 items 必须是非空数组。`);
      const kids = node.items.map((it, i) => norm(it, `${path}.items[${i}]`)); if (msg) return null;
      if (node.type === "series"){ const items = []; kids.forEach(n => n.t === "ser" ? items.push(...n.items) : items.push(n)); return { t: "ser", items, spans: [] }; }
      const br = []; kids.forEach(n => n.t === "par" ? br.push(...n.items) : br.push(n.t === "ser" ? n : { t: "ser", items: [n], spans: [] }));
      return br.length === 1 ? br[0] : { t: "par", items: br };
    }
    let c = P.circuit; if (Array.isArray(c)) c = { type: "series", items: c };
    if (!c || typeof c !== "object" || Array.isArray(c)) return { error: `circuit 必须是一个对象，如 {"type":"series","items":[{"kind":"battery"},{"kind":"lamp","label":"L"}]}。` };
    if (c.kind != null || c.type !== "series") return { error: `circuit 最外层必须是 {"type":"series","items":[...]}：电源直接放在最外层的 items 里，并联部分写成其中的一项。` };
    let root = norm(c, "circuit"); if (msg) return { error: msg };
    if (root.t !== "ser") root = { t: "ser", items: [root], spans: [] };
    const bats = els.filter(e => e.kind === "battery");
    if (bats.length !== 1) return { error: `电路里必须恰好有一个电源（kind "battery"），现在有 ${bats.length} 个。` };
    const ib = root.items.indexOf(bats[0]);
    if (ib < 0) return { error: `电源必须直接放在最外层 series 的 items 里，不能放在并联支路中。` };
    if (els.length > 10) return { error: `元件一共 ${els.length} 个，最多 10 个（不含电压表）。请删去次要的元件。` };
    if (els.length < 2) return { error: `除了电源，电路里至少还要有一个元件。` };
    const labs = els.filter(e => e.label).map(e => e.label), dup = labs.find((l, i) => labs.indexOf(l) !== i);
    if (dup) return { error: `元件标注“${dup}”重复了。每个元件的 label 必须不同，如 L1、L2。` };
    const depth = n => n.t === "el" ? 0 : n.t === "ser" ? Math.max(0, ...n.items.map(depth)) : 1 + Math.max(...n.items.map(depth));
    if (depth(root) > 2) return { error: `并联里面又套并联，最多两层。请简化电路。` };
    root.items = root.items.slice(ib).concat(root.items.slice(0, ib));      // 电源放第一个
    const nRoot = root.items.length;
    // 每个元件在哪个 series 里、排第几
    const where = new Map();
    (function walk(n){ if (n.t === "ser") n.items.forEach((it, i) => { if (it.t === "el") where.set(it, { ser: n, i }); else walk(it); }); else if (n.t === "par") n.items.forEach(walk); })(root);
    // 电压表
    let vms = P.voltmeters == null ? [] : P.voltmeters;
    if (!Array.isArray(vms)) return { error: `voltmeters 必须是数组，如 [{"across":["L1"],"label":"V"}]；没有电压表就不填。` };
    if (vms.length > 3) return { error: `电压表最多 3 个，现在有 ${vms.length} 个。` };
    const vlist = [];
    for (const [k, v] of vms.entries()){
      if (!v || typeof v !== "object") return { error: `voltmeters 的每一项必须是对象，如 {"across":["L1"],"label":"V1"}。` };
      let ac = v.across; if (typeof ac === "string") ac = [ac];
      if (!Array.isArray(ac) || !ac.length || ac.some(a => typeof a !== "string")) return { error: `第 ${k + 1} 个电压表的 across 必须是元件标注的数组，如 ["L1"] 或 ["L1","L2"]。` };
      if (v.label != null && !(typeof v.label === "string" && LAB_RE.test(v.label))) return { error: `电压表标注 ${JSON.stringify(v.label)} 不合适：只能是 1~4 个字母、数字或汉字，如 "V1"。` };
      const tg = [];
      for (const a of ac){ const e = els.find(x => x.label === a);
        if (!e) return { error: `电压表跨接的元件“${a}”不存在。circuit 里有标注的元件：${labs.join("、") || "（都没有写 label）"}。请先给要测的元件加上 label。` };
        if (tg.includes(e)) return { error: `电压表的 across 里“${a}”写了两次。` }; tg.push(e); }
      const ws = tg.map(e => where.get(e));
      if (ws.some(w => w.ser !== ws[0].ser)) return { error: `电压表跨接的 ${ac.join("、")} 不在同一段串联导线上，没法用一个电压表并联在它们两端。请只跨接相邻的元件。` };
      const ser = ws[0].ser, idx = ws.map(w => w.i).sort((a, b) => a - b);
      let ok;
      if (ser === root){ const N = nRoot; ok = idx.length < N && idx.some(s0 => idx.every(i => (i - s0 + N) % N < idx.length)); }
      else ok = idx[idx.length - 1] - idx[0] === idx.length - 1;
      if (!ok) return { error: `电压表跨接的 ${ac.join("、")} 不相邻（中间隔着别的元件或并联部分）。请只跨接首尾相连的几个元件。` };
      vlist.push({ tg, ser, idx, label: v.label || null, k });
    }
    if (vlist.length){ const used = new Set([...labs, ...vlist.filter(v => v.label).map(v => v.label)]);
      vlist.forEach((v, i) => { if (!v.label){ if (vlist.length === 1 && !used.has("V")) v.label = "V"; else { let j = i + 1; while (used.has("V" + j)) j++; v.label = "V" + j; } used.add(v.label); } });
      const vl = vlist.map(v => v.label), d2 = vl.find((l, i) => vl.indexOf(l) !== i || labs.includes(l));
      if (d2) return { error: `电压表标注“${d2}”和别的标注重复了。` }; }
    vlist.forEach(v => { if (v.ser !== root) v.ser.spans.push({ i0: v.idx[0], i1: v.idx[v.idx.length - 1], vm: v }); });
    // 电流分析：open 断路 / short 没有电阻 / load 有用电器
    const state = n => {
      if (n.t === "el") return n.st = n.kind === "switch" ? (n.closed ? "short" : "open") : n.kind === "ammeter" || n.kind === "battery" ? "short" : "load";
      const st = n.items.map(state);
      if (n.t === "ser") return n.st = st.includes("open") ? "open" : st.every(x => x === "short") ? "short" : "load";
      return n.st = st.includes("short") ? "short" : st.every(x => x === "open") ? "open" : "load";
    };
    root.items.forEach(state);
    const restSt = (rs => rs.includes("open") ? "open" : rs.every(x => x === "short") ? "short" : "load")(root.items.slice(1).map(n => n.st));
    const status = restSt === "open" ? "open" : restSt === "short" ? "short" : "ok";
    const notes = [];
    const assign = (n, on) => { n.cur = on; if (n.t === "el") return;
      if (n.t === "ser"){ n.items.forEach(i => assign(i, on)); return; }
      const hasShort = n.items.some(b => b.st === "short");
      n.items.forEach(b => { const c = on && b.st !== "open" && (!hasShort || b.st === "short"); assign(b, c);
        if (on && !c){ const ld = elsOf(b).filter(e => LOADS.has(e.kind)); if (ld.length) notes.push({ why: b.st === "open" ? "open" : "short", ld, sw: elsOf(b).filter(e => e.kind === "switch" && !e.closed) }); } }); };
    assign(root, status !== "open");
    const groups = []; (function walk(n, top){ if (n.t === "par"){ groups.push({ n, top }); n.items.forEach(b => walk(b, false)); } else if (n.t === "ser") n.items.forEach(i => walk(i, top)); })(root, true);
    // 造成断路的开关：干路上断开的开关，或者各条支路都断开时每条支路上断开的开关
    const cause = n => n.t === "el" ? (n.kind === "switch" && !n.closed ? [n] : []) : n.t === "ser" ? n.items.filter(i => i.st === "open").flatMap(cause) : n.items.flatMap(cause);
    const openSw = status === "open" ? root.items.slice(1).filter(i => i.st === "open").flatMap(cause) : [];
    return { root, els, vlist, status, notes, groups, nRoot, openSw };
  }
  const elsOf = n => n.t === "el" ? [n] : n.items.flatMap(elsOf);

  /* ---------- 量尺寸 ---------- */
  function measure(n){
    if (n.t === "el"){ const s = SYM[n.kind], sl = showLab(n); n.w = Math.max(s.slot, sl ? estW(n.label, LS) + 28 : 0); n.up = s.up + (sl ? 28 : 0); n.down = s.down; return; }
    n.items.forEach(measure);
    if (n.t === "par"){
      const br = n.items; n.w = Math.max(...br.map(b => b.w)) + 2 * PADX; n.off = [0];
      for (let i = 1; i < br.length; i++) n.off.push(n.off[i - 1] + Math.max(RUNG_MIN, br[i - 1].down + br[i].up + RUNG_GAP));
      n.up = br[0].up; n.down = n.off[br.length - 1] + br[br.length - 1].down; return;
    }
    n.w = n.items.reduce((s, i) => s + i.w, 0); n.up = Math.max(...n.items.map(i => i.up)); n.down = Math.max(...n.items.map(i => i.down));
    const sp = n.spans.slice().sort((a, b) => (a.i1 - a.i0) - (b.i1 - b.i0));
    sp.forEach((a, k) => { a.lv = 1; sp.slice(0, k).forEach(b => { if (!(b.i1 < a.i0 || a.i1 < b.i0)) a.lv = Math.max(a.lv, b.lv + 1); }); });
    if (sp.length){
      const base = Math.max(...sp.map(a => Math.max(...n.items.slice(a.i0, a.i1 + 1).map(i => i.down)))) + VR + 11, H = [0, base];
      const top = Math.max(...sp.map(a => a.lv));
      const lab = l => sp.some(a => a.lv === l && a.vm.label !== "V");
      for (let l = 2; l <= top; l++) H[l] = H[l - 1] + 2 * VR + 14 + (lab(l - 1) ? 26 : 0);
      sp.forEach(a => a.h = H[a.lv]);
      n.down = Math.max(n.down, H[top] + VR + (lab(top) ? 30 : 0) + 4);
    }
  }

  /* ---------- 布局 ---------- */
  const cache = new Map();
  function build(P){
    const key = JSON.stringify([P.circuit, P.voltmeters]); if (cache.has(key)) return cache.get(key);
    const r = layout(P); if (cache.size > 50) cache.clear(); cache.set(key, r); return r;
  }
  function layout(P){
    const C = parse(P); if (C.error) return C;
    const { root, nRoot: N } = C, n = N - 1, rootV = C.vlist.filter(v => v.ser === root);
    let best = null;
    for (let a = 0; a <= n - 1; a++) for (let b = 0; a + b <= n - 1; b++){
      const topPos = [], botPos = [];
      for (let i = n - a + 1; i <= n; i++) topPos.push(i);
      for (let i = 0; i <= b; i++) topPos.push(i);
      for (let i = b + 1; i <= n - a; i++) botPos.push(i);
      const mk = pos => ({ t: "ser", items: pos.map(i => root.items[i]), spans: [], cur: root.cur, run: true });
      const top = mk(topPos), bot = mk(botPos); let ok = true;
      for (const v of rootV){ const inT = v.idx.every(i => topPos.includes(i)), inB = v.idx.every(i => botPos.includes(i));
        if (!inT && !inB){ ok = false; break; }
        const pos = inT ? topPos : botPos, ri = v.idx.map(i => pos.indexOf(i));
        (inT ? top : bot).spans.push({ i0: Math.min(...ri), i1: Math.max(...ri), vm: v }); }
      if (!ok) continue;
      measure(top); measure(bot);
      const nat = Math.max(top.w, bot.w) + 2 * END, H = Math.max(230, top.down + bot.down + 40), total = top.up + H + bot.up;
      const room = r => r.w + 24 * (r.items.length + 1) + 2 * END;      // 每个空隙至少留 24
      const W = Math.min(AREA[2] - AREA[0], Math.max(560, nat * 1.22, room(top), room(bot)));
      const fits = nat <= AREA[2] - AREA[0] && total <= AREA[3] - AREA[1];
      const gTop = top.items.filter(i => i.t === "par").length;
      const cost = Math.max(top.w, bot.w) + 0.6 * Math.abs(top.w - bot.w) + 90 * gTop + 12 * Math.abs(a - b) + 0.2 * total;
      if (fits && (!best || cost < best.cost)) best = { cost, top, bot, W, H, total };
    }
    if (!best) return { error: `电路太大，画不下：并联支路太多或一条线上的元件太多。请减少元件、支路或电压表。` };
    const { top, bot, W, H, total } = best;
    const xL = 480 - W / 2, xR = xL + W, yT = AREA[1] + top.up + (AREA[3] - AREA[1] - total) / 2, yB = yT + H;
    const ctx = { wires: [], els: [], vms: [], cnt: 0, N: C.groups.reduce((s, g) => s + g.n.items.length, 0), stage: 1, win: null, cid: 0 };
    ctx.tf = p => [xL + p[0], yT + p[1]]; ctx.flip = false; place(top, 0, 0, W, ctx, END);
    ctx.tf = p => [xR - p[0], yB - p[1]]; ctx.flip = true; place(bot, 0, 0, W, ctx, END);
    addWire(ctx, [xR, yT], [xR, yB], root.cur, { stage: 1, kind: "edge" });
    addWire(ctx, [xL, yB], [xL, yT], root.cur, { stage: 1, kind: "edge" });
    // 第 2 步（干路）按“从电源正极出发绕一圈”的顺序画出来
    const xb = ctx.els.find(e => e.el.kind === "battery").c[0], Pm = 2 * W + 2 * H;
    const perim = p => { const [x, y] = p;
      if (Math.abs(y - yT) < 1 && x >= xb - 0.5) return x - xb;
      if (Math.abs(x - xR) < 1) return (xR - xb) + (y - yT);
      if (Math.abs(y - yB) < 1) return (xR - xb) + H + (xR - x);
      if (Math.abs(x - xL) < 1 && y > yT + 0.5) return (xR - xb) + H + W + (yB - y);
      return (xR - xb) + 2 * H + W + (x - xL); };
    ctx.wires.forEach(w => { if (w.stage === 1){ w.win = [perim(w.a) / Pm * 0.92, Math.max(perim(w.a) + 1, perim(w.b) === 0 ? Pm : perim(w.b)) / Pm * 0.92]; } });
    ctx.els.forEach(e => { if (e.stage === 1){ const t = perim(e.c) / Pm * 0.92; e.win = [t, t + 0.08]; } });
    // 电压表
    ctx.vms.forEach((v, i) => { const m = ctx.vms.length; v.win = [i / m, (i + 1) / m];
      [[v.A, v.A2], [v.A2, v.B2], [v.B2, v.B]].forEach(([p, q], j) => addWire(ctx, p, q, false, { stage: 3, kind: "vm", win: [v.win[0] + (v.win[1] - v.win[0]) * j * 0.22, v.win[0] + (v.win[1] - v.win[0]) * (0.22 + j * 0.22)] })); });
    // 连接点（三根及以上导线相交）
    const dots = junctions(ctx.wires);
    // 电流方向的箭头
    // 每段导线上避开连接点，取最长的一段空白，箭头画在它的中点
    const piece = w => { const pts = [0, 1], u = [w.b[0] - w.a[0], w.b[1] - w.a[1]], L = Math.hypot(u[0], u[1]), L2 = L * L;
      dots.forEach(d => { const t = ((d.p[0] - w.a[0]) * u[0] + (d.p[1] - w.a[1]) * u[1]) / L2, q = [w.a[0] + u[0] * t, w.a[1] + u[1] * t];
        if (t > 0.01 && t < 0.99 && Math.hypot(q[0] - d.p[0], q[1] - d.p[1]) < 1) pts.push(t); });
      pts.sort((a, b) => a - b); let bi = 0; for (let i = 1; i < pts.length - 1; i++) if (pts[i + 1] - pts[i] > pts[bi + 1] - pts[bi]) bi = i;
      const t = (pts[bi] + pts[bi + 1]) / 2; return { len: (pts[bi + 1] - pts[bi]) * L, p: [w.a[0] + u[0] * t, w.a[1] + u[1] * t], d: [u[0] / L, u[1] / L] }; };
    const arrows = [];
    if (C.status !== "open"){
      const byC = new Map();
      ctx.wires.forEach(w => { if (!w.cur || !["edge", "bus", "ser"].includes(w.kind)) return; const pc = piece(w);
        if (w.kind === "edge" || (w.kind === "bus" && pc.len >= 46)) arrows.push(pc);
        else if (w.kind === "ser" && pc.len >= 46){ const o = byC.get(w.cont); if (!o || pc.len > o.len) byC.set(w.cont, pc); } });
      byC.forEach(o => arrows.push(o));
    }
    return { C, ctx, dots, arrows, box: { xL, xR, yT, yB } };
  }
  function addWire(ctx, a, b, cur, o){
    const w = { a, b, cur: !!cur, stage: o.stage, kind: o.kind, win: o.win || [0, 1], cont: o.cont };
    ctx.wires.push(w); return w;
  }
  function place(n, x, y, W, ctx, endPad = 0){
    const tf = ctx.tf;
    if (n.t === "el"){ const s = SYM[n.kind], c = [x + W / 2, y];
      ctx.els.push({ el: n, c: tf(c), flip: ctx.flip, stage: n.kind === "battery" ? 0 : ctx.stage, win: ctx.win || [0, 1] });
      return { L: [c[0] - s.hw, y], R: [c[0] + s.hw, y] }; }
    if (n.t === "par"){
      const x0 = x, x1 = x + W, ys = n.off.map(o => y + o), win = ctx.win || [0, 0.22], st = ctx.stage, sw = ctx.win;
      const busCur = i => n.items.slice(i).some(b => b.cur);
      for (let i = 1; i < ys.length; i++){
        addWire(ctx, tf([x0, ys[i - 1]]), tf([x0, ys[i]]), busCur(i), { stage: 2, kind: i === 1 ? "bus" : "bus2", win });
        addWire(ctx, tf([x1, ys[i]]), tf([x1, ys[i - 1]]), busCur(i), { stage: 2, kind: i === 1 ? "bus" : "bus2", win }); }
      n.items.forEach((b, i) => { const c = ctx.cnt++; ctx.stage = 2; ctx.win = [0.2 + 0.8 * c / ctx.N, 0.2 + 0.8 * (c + 1) / ctx.N];
        place(b, x0, ys[i], W, ctx, PADX); ctx.stage = st; ctx.win = sw; });
      return { L: [x0, y], R: [x1, y] };
    }
    // 外圈的一条边：多出来的宽度一部分给并联部分（支路拉长），其余平均分到元件之间
    const m = n.items.length, extra = W - n.w - 2 * endPad, pars = n.items.filter(i => i.t === "par").length;
    const pAdd = n.run && pars ? extra * (pars === m ? 1 : 0.45) / pars : 0, g = (extra - pAdd * pars) / (m + 1), ports = [], cid = ctx.cid++;
    let cx = x + endPad + g;
    n.items.forEach(it => { const wi = it.w + (it.t === "par" ? pAdd : 0); ports.push(place(it, cx, y, wi, ctx)); cx += wi + g; });
    const wl = [];
    for (let k = 0; k <= m; k++){ const a = k === 0 ? [x, y] : ports[k - 1].R, b = k === m ? [x + W, y] : ports[k].L;
      wl.push([a, b]); if (b[0] - a[0] > 0.5) addWire(ctx, tf(a), tf(b), n.cur, { stage: ctx.stage, kind: "ser", win: ctx.win, cont: cid }); }
    // 电压表的接点：靠近被测元件（离元件接线端 26 左右），免得和并联部分的连接点挤在一起
    // 两个电压表首尾相接（共用中间那段导线）时共用一个接点，取导线中点
    const shared = new Set(n.spans.map(a => a.i1 + 1).filter(i => n.spans.some(b => b.i0 === i)));
    const midX = q => (q[0][0] + q[1][0]) / 2;
    n.spans.forEach(sp => { const wa = wl[sp.i0], wb = wl[sp.i1 + 1], h = sp.h;
      const A = [shared.has(sp.i0) ? midX(wa) : wa[1][0] - Math.min(26, (wa[1][0] - wa[0][0]) / 2), y], B = [shared.has(sp.i1 + 1) ? midX(wb) : wb[0][0] + Math.min(26, (wb[1][0] - wb[0][0]) / 2), y];
      ctx.vms.push({ vm: sp.vm, A: tf(A), B: tf(B), A2: tf([A[0], y + h]), B2: tf([B[0], y + h]), c: tf([(A[0] + B[0]) / 2, y + h]), lab: tf([(A[0] + B[0]) / 2, y + h + VR + 15]) }); });
    return { L: [x, y], R: [x + W, y] };
  }
  function junctions(wires){
    const key = p => Math.round(p[0] * 2) + "," + Math.round(p[1] * 2), M = new Map();
    const add = (p, st) => { const k = key(p); if (!M.has(k)) M.set(k, { p, st: [] }); M.get(k).st.push(st); };
    wires.forEach(w => { add(w.a, w.stage); add(w.b, w.stage); });
    M.forEach(o => wires.forEach(w => { const [a, b] = [w.a, w.b], p = o.p;
      const onX = Math.abs(a[1] - b[1]) < 0.6 && Math.abs(p[1] - a[1]) < 0.6 && p[0] > Math.min(a[0], b[0]) + 0.6 && p[0] < Math.max(a[0], b[0]) - 0.6;
      const onY = Math.abs(a[0] - b[0]) < 0.6 && Math.abs(p[0] - a[0]) < 0.6 && p[1] > Math.min(a[1], b[1]) + 0.6 && p[1] < Math.max(a[1], b[1]) - 0.6;
      if (onX || onY) o.st.push(w.stage, w.stage); }));
    return [...M.values()].filter(o => o.st.length >= 3).map(o => ({ p: o.p, stage: o.st.sort((a, b) => a - b)[2] }));
  }

  /* ---------- 画元件 ---------- */
  function drawEl(g, e, op){
    const [x, y] = e.c, d = e.flip ? -1 : 1, v = e.flip ? -1 : 1, kind = e.el.kind, gg = S(g, "g", { opacity: op }), s = SYM[kind];
    const L = (x1, y1, x2, y2, w = 2.6) => S(gg, "line", { x1, y1, x2, y2, stroke: "ink", "stroke-width": w, "stroke-linecap": "round" });
    const ring = (r = 18) => S(gg, "circle", { cx: x, cy: y, r, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
    const letter = t => T(gg, x, y + 7.4, t, { size: 21, anchor: "middle", halo: false, weight: 600 });
    switch (kind){
      case "battery": L(x + d * 7, y - 26, x + d * 7, y + 26, 2.8); L(x - d * 7, y - 13, x - d * 7, y + 13, 7); break;
      case "switch": {
        const h = [x - d * 24, y], c = [x + d * 24, y], a = 28 * Math.PI / 180;
        const end = e.el.closed ? c : [h[0] + d * 50 * Math.cos(a), y - v * 50 * Math.sin(a)];
        L(h[0], h[1], end[0], end[1], 2.6);
        S(gg, "circle", { cx: h[0], cy: h[1], r: 4, fill: "ink" }); S(gg, "circle", { cx: c[0], cy: c[1], r: 4, fill: "bg", stroke: "ink", "stroke-width": 2.2 }); break; }
      case "lamp": ring(); { const q = 18 * 0.7071; L(x - q, y - q, x + q, y + q, 2.4); L(x - q, y + q, x + q, y - q, 2.4); } break;
      case "resistor": S(gg, "rect", { x: x - 28, y: y - 9, width: 56, height: 18, fill: "bg", stroke: "ink", "stroke-width": 2.6 }); break;
      case "rheostat":
        L(x - 37, y, x - 28, y); L(x + 28, y, x + 37, y);
        S(gg, "rect", { x: x - 28, y: y - 9, width: 56, height: 18, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
        S(gg, "polyline", { points: `${x + d * 37},${y} ${x + d * 37},${y - v * 34} ${x},${y - v * 34}`, fill: "none", stroke: "ink", "stroke-width": 2.4, "stroke-linejoin": "round" });
        arrow(gg, x, y - v * 34, x, y - v * 10, "ink", 2.4, { head: 10 }); break;
      case "ammeter": ring(); letter("A"); break;
      case "motor": ring(); letter("M"); break;
      case "bell": {
        const yb = y - v * 12;
        JY.arc(gg, [x, yb], 20, v > 0 ? 180 : 0, v > 0 ? 360 : 180, { color: "ink", width: 2.6, fill: "bg" });
        L(x - 20, yb, x + 20, yb); L(x - 19, y, x - 9, y); L(x - 9, y, x - 9, yb); L(x + 19, y, x + 9, y); L(x + 9, y, x + 9, yb); break; }
    }
    if (showLab(e.el)) T(gg, x, y - v * (s.up + 14) + LS * 0.35, nameT(e.el), { size: LS, anchor: "middle" });
  }
  /* 结论文字：放不下就缩小字号 */
  function bottomText(g, s, o){
    let size = 24, t = T(g, 480, 562, s, { size, anchor: "middle", weight: 600, fill: o.fill, opacity: o.opacity });
    let w = 0; try { w = t.getComputedTextLength(); } catch (e) {}
    if (w > 870){ t.remove(); size = Math.max(16, Math.floor(24 * 870 / w)); T(g, 480, 562, s, { size, anchor: "middle", weight: 600, fill: o.fill, opacity: o.opacity }); }
  }

  /* ---------- 讲解用的文字 ---------- */
  function words(b){
    const C = b.C, root = C.root, main = root.items.slice(1).filter(i => i.t === "el");
    const vis2 = (arr, n = 4) => arr.length > n ? arr.slice(0, n).concat([{ kind: "x", label: null, more: true }]) : arr;
    // 一处并联的说法：每条支路取直接接在这条支路上的用电器（没有就取全部直接元件），里面再套的并联另说
    const grpDesc = (grp, html) => { const nm = html ? nameH : nameT;
      return grp.items.map(bb => { const dir = bb.items.filter(i => i.t === "el"), ld = dir.filter(e => LOADS.has(e.kind)), l = ld.length ? ld : dir;
        return !l.length ? "并联部分" : l.length > 1 ? "（" + l.map(nm).join("、") + "）" : nm(l[0]); }).join("、"); };
    const vmDesc = (v, html) => { const nm = html ? nameH : nameT, tg = v.tg; if (tg.length === 1 && tg[0].kind === "battery") return "电源"; return tg.map(nm).join(html ? " 和 " : "和"); };
    return { main, vis2, grpDesc, vmDesc, open: C.openSw };
  }
  const plain = h => h.replace(/<[^>]+>/g, "");
  const cj = t => t.replace(/([\u4e00-\u9fa5]) (?=[\u4e00-\u9fa5])/g, "$1");     // 汉字和汉字之间不留空格

  return {
    id: "phys-plot-circuit", subject: "物理", module: "通用画图", title: "通用电路图",
    desc: "给电学题配电路图：用一棵串并联树描述电路（电源、开关、灯、电阻、滑动变阻器、电流表、电动机、电铃），另给电压表接在哪些元件两端，自动排版成标准电路图，可画电流方向，并判断断路、短路。",
    kps: ["电路图的画法", "串联电路和并联电路", "电流表、电压表的连接", "电流的方向", "短路和断路"],
    params: [
      { key: "circuit", label: "电路", type: "json", desc: "最外层 {\"type\":\"series\",\"items\":[...]}，电源必须直接放在最外层；items 依电流方向排列（从电源正极出发）。每项是元件 {\"kind\":\"battery|switch|lamp|resistor|rheostat|ammeter|motor|bell\",\"label\":\"L1\"}（开关可加 \"closed\":false 表示断开，默认闭合），或并联 {\"type\":\"parallel\",\"items\":[支路, 支路]}，支路是一个元件或 {\"type\":\"series\",\"items\":[...]}。并联最多套两层，元件最多 10 个，label 不能重复。例：{\"type\":\"series\",\"items\":[{\"kind\":\"battery\"},{\"kind\":\"switch\",\"label\":\"S\"},{\"type\":\"parallel\",\"items\":[{\"kind\":\"lamp\",\"label\":\"L1\"},{\"kind\":\"lamp\",\"label\":\"L2\"}]}]}" },
      { key: "voltmeters", label: "电压表", type: "json", optional: true, desc: "数组，最多 3 个，每项 {\"across\":[\"L1\"],\"label\":\"V1\"}：电压表并联在这些元件两端（必须是同一段导线上首尾相连的元件；测电源电压就给电源加 label 再写它）。没有就不填。" },
      { key: "flow", label: "画电流方向", type: "bool", optional: true } ],
    presets: [
      { name: "两灯串联", p: { circuit: { type: "series", items: [{ kind: "battery" }, { kind: "switch", label: "S" }, { kind: "lamp", label: "L1" }, { kind: "lamp", label: "L2" }] }, flow: true } },
      { name: "两灯并联带支路开关", p: { circuit: { type: "series", items: [{ kind: "battery" }, { kind: "switch", label: "S" }, { type: "parallel", items: [
        { type: "series", items: [{ kind: "switch", label: "S1" }, { kind: "lamp", label: "L1" }] }, { type: "series", items: [{ kind: "switch", label: "S2", closed: false }, { kind: "lamp", label: "L2" }] }] }] }, flow: true } },
      { name: "伏安法测电阻", p: { circuit: { type: "series", items: [{ kind: "battery" }, { kind: "switch", label: "S" }, { kind: "ammeter" }, { kind: "resistor", label: "Rx" }, { kind: "rheostat", label: "RP" }] },
        voltmeters: [{ across: ["Rx"] }], flow: false } },
      { name: "滑动变阻器调光", p: { circuit: { type: "series", items: [{ kind: "battery" }, { kind: "switch", label: "S" }, { kind: "rheostat", label: "R" }, { kind: "lamp", label: "L" }] }, flow: true } },
      { name: "混联", p: { circuit: { type: "series", items: [{ kind: "battery" }, { kind: "switch", label: "S" }, { kind: "ammeter", label: "A" }, { kind: "resistor", label: "R1" },
        { type: "parallel", items: [{ kind: "lamp", label: "L1" }, { type: "series", items: [{ kind: "ammeter", label: "A2" }, { kind: "lamp", label: "L2" }] }] }] }, voltmeters: [{ across: ["R1"], label: "V1" }, { across: ["L1"], label: "V2" }], flow: true } },
      { name: "填错的例子（两个电源）", bad: true, p: { circuit: { type: "series", items: [{ kind: "battery" }, { kind: "lamp", label: "L1" }, { kind: "battery" }] } } } ],
    validate(P){ const b = build(P); return b.error || null; },
    stepNames: ["电源", "干路元件", "各条支路", "电压表", "电流方向"],
    caption(P, s){
      const b = build(P); if (b.error) return b.error;
      const C = b.C, w = words(b);
      switch (s){
        case 0: return `先画电源：<b>长线是正极，短线是负极</b>。电流从正极出发，经过外电路回到负极。`;
        case 1: return w.main.length ? `干路上依次接着 ${listH(w.vis2(w.main, 5).filter(e => !e.more))}${w.main.length > 5 ? " 等" : ""}${C.groups.length ? "，中间留出分支的位置" : ""}。` : `这个电路的干路上只有导线${C.groups.length ? "，其余元件都在支路上" : ""}。`;
        case 2: { if (!C.groups.length) return `所有元件首尾依次相连，电流只有一条路径，这是<b>串联电路</b>。`;
          const t = C.groups.length === 1 ? `${w.grpDesc(C.groups[0].n, true)} 分别在 ${C.groups[0].n.items.length} 条支路上，它们<b>并联</b>。`
            : `电流在连接点分开：` + C.groups.map(gp => `${w.grpDesc(gp.n, true)} <b>并联</b>`).join("；") + "。";
          return cj(plain(t).length <= 66 ? t : `电流在连接点分成几路：${w.grpDesc(C.groups[0].n, true)} 等支路<b>并联</b>。`); }
        case 3: { if (!C.vlist.length) return `这个电路没有接电压表。`;
          const t = C.vlist.map(v => `电压表 ${vmH(v)} 与 ${w.vmDesc(v, true)} <b>并联</b>，测 ${w.vmDesc(v, true)} 两端的电压`).join("；") + "。";
          return cj(plain(t).length <= 68 ? t : "电压表与被测部分<b>并联</b>：" + C.vlist.map(v => `${vmH(v)} 测 ${w.vmDesc(v, true)}`).join("，") + " 两端的电压。"); }
        default: {
          if (C.status === "open") return `开关 ${listH(w.open)} 断开，电路是<b>断路</b>，没有电流，用电器都不工作。`;
          if (C.status === "short") return `电流可以不经过用电器直接回到负极，<b>电源被短路</b>，电流很大，会烧坏电源！`;
          let t = `闭合电路中，电流从电源正极出发，${C.groups.length ? "在连接点分开、再汇合，" : "依次经过各元件，"}回到负极。`;
          const nt = C.notes.map(o => o.why === "open" ? `${listH(o.sw)} 断开，${listH(o.ld)} 没有电流` : `${listH(o.ld)} 被短路`).join("；");
          if (nt) t = `电流从正极出发回到负极；${nt}。`;
          return plain(t).length <= 70 ? t : `电流从正极出发回到负极；有的支路没有电流。`;
        }
      }
    },
    draw(g, P, s, k){
      const b = build(P), C = b.C, ctx = b.ctx, w = words(b);
      T(g, 24, 38, "电路图", { size: 27, fill: "main", weight: 600, halo: false });
      const A = [0, 1, 2, 3, 4].map(i => vis(s, k, i));
      // 导线
      ctx.wires.forEach(wr => { const a = sub(A[wr.stage], wr.win[0], wr.win[1]); if (a <= 0) return;
        JY.seg(g, wr.a, wr.b, { progress: a, width: 2.6, color: "ink" }); });
      // 元件
      ctx.els.forEach(e => { const a = e.stage === 0 ? A[0] : sub(A[e.stage], e.win[0], e.stage === 1 ? e.win[1] : e.win[0] + (e.win[1] - e.win[0]) * 0.7);
        if (a > 0) drawEl(g, e, a); });
      if (s === 0) pulse(g, ctx.els.find(e => e.el.kind === "battery").c, k, "key", 24);
      // 电压表
      ctx.vms.forEach(v => { const a = sub(A[3], v.win[0] + (v.win[1] - v.win[0]) * 0.5, v.win[1]); if (a <= 0) return;
        const gg = S(g, "g", { opacity: a });
        S(gg, "circle", { cx: v.c[0], cy: v.c[1], r: VR, fill: "bg", stroke: "ink", "stroke-width": 2.6 });
        T(gg, v.c[0], v.c[1] + 6.6, "V", { size: 19, anchor: "middle", halo: false, weight: 600 });
        if (v.vm.label !== "V") T(gg, v.lab[0], v.lab[1] + LS * 0.35, vmT(v.vm), { size: LS, anchor: "middle" }); });
      // 连接点
      b.dots.forEach(d => { const a = sub(A[d.stage], 0.3, 1); if (a > 0) JY.dot(g, d.p, { r: 4.6, opacity: a }); });
      // 电流方向
      if (P.flow && A[4] > 0) b.arrows.forEach((ar, i) => { const a = sub(A[4], i / b.arrows.length * 0.6, i / b.arrows.length * 0.6 + 0.4); if (a <= 0) return;
        const [x, y] = ar.p, [ux, uy] = ar.d, h = 12, wd = 6.5, tip = [x + ux * h * 0.55, y + uy * h * 0.55], bk = [x - ux * h * 0.45, y - uy * h * 0.45];
        S(g, "polygon", { points: `${tip[0]},${tip[1]} ${bk[0] - uy * wd},${bk[1] + ux * wd} ${bk[0] + uy * wd},${bk[1] - ux * wd}`, fill: C.status === "short" ? "key" : "key", opacity: a }); });
      // 下方的一句话（每步一句，后一句出来前一句淡出）
      const main = w.main, gs = C.groups;
      const lines = [
        ["电源：长线为正极，短线为负极", "ink"],
        [main.length ? "干路：" + w.vis2(main, 5).map(e => e.more ? "…" : nameT(e)).join(" → ") : "干路上只有导线", "main"],
        [gs.length ? gs.map(gp => w.grpDesc(gp.n, false) + " 并联").join("；") : "串联电路：电流只有一条路径", "main"],
        [C.vlist.length ? C.vlist.map(v => "电压表 " + vmT(v) + " 测 " + w.vmDesc(v, false) + " 两端的电压").join("；") : "本电路没有电压表", C.vlist.length ? "main" : "aux"],
        [C.status === "open" ? "断路：电路中没有电流" : C.status === "short" ? "电源短路！电流不经过用电器" : gs.length ? "干路电流等于各支路电流之和" : "串联电路中电流处处相等", C.status === "ok" ? "ok" : "key"] ];
      lines.forEach(([t, col], i) => { const o = A[i] * (i < 4 ? 1 - A[i + 1] : 1); if (o > 0.01) bottomText(g, cj(t), { fill: col, opacity: o }); });
    }
  };
})());
