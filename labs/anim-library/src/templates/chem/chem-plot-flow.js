/* 工艺流程图与推断框图 —— 给“流程题”“框图推断题”配图。
 * 节点：方框是物质，椭圆是操作，产品加粗框；箭头上写试剂、条件（上下各一行）；branch 的箭头向下分出支线（滤渣、滤液、气体）；
 * recycle 画成绿色虚线回头箭头（可循环利用的物质）；notes 在节点旁写说明。
 * 排版：按“最长路径”分层（主线从左到右），支线向下；太宽就折成几段（段与段之间用折线连接）；所有连线横平竖直。
 * 排完后做一遍碰撞检查（线穿过方框、文字互相压住、出界），画不好的参数直接拒绝并说明原因。
 * parse(P) 一次算完，validate、caption、draw 共用；排版不量 DOM（用估算的字宽）。 */
JY.register((() => {
  const { S, T, arrow, ease, easeOut, clamp, vis, sub, pulse } = JY;
  let FN = 20, FL = 17, PAD = 30, MINGAP = 54, LH = 24;      // 节点字号、箭头文字字号、框的左右留白、最小列间距、行距（排不下时逐级缩小）
  const LEVELS = [{ fn: 22, fl: 18, pad: 34, mg: 62, lh: 26 }, { fn: 20, fl: 17, pad: 30, mg: 54, lh: 24 }, { fn: 18, fl: 16, pad: 26, mg: 48, lh: 22 }, { fn: 17, fl: 15, pad: 22, mg: 42, lh: 21 }, { fn: 16, fl: 15, pad: 18, mg: 38, lh: 20 }];
  const useZ = z => { FN = z.fn; FL = z.fl; PAD = z.pad; MINGAP = z.mg; LH = z.lh; };
  const FNOTE = 16, ROWGAP = 62, X_L = 24, X_R = 936, Y_TOP = 66, Y_BOT = 548, Y_SUM = 580;
  const KINDS = ["material", "operation", "product"];

  /* ---------- 文字 ---------- */
  function tw(s, size){
    let w = 0; const t = String(s).replace(/`/g, "").replace(/[_^]\{([^}]*)\}/g, (m, a) => "\u0001".repeat(a.length));
    for (const ch of t){ const c = ch.charCodeAt(0);
      w += ch === "\u0001" ? 0.42 : c >= 0x2000 ? 1 : /[A-Z]/.test(ch) ? 0.72 : /[a-z0-9]/.test(ch) ? 0.55 : ch === " " ? 0.28 : 0.62; }
    return w * size;
  }
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  function chemT(s){                                             // H2SO4 → H_{2}SO_{4}，Fe3+ → Fe^{3+}
    s = String(s); if (/[_^]\{/.test(s)) return s;
    return s.replace(/([A-Za-z)\]])(\d*)([+\-−])(?=$|[\s，。、；：）)\]])/g, (m, a, d, g) => a + "^{" + d + (g === "+" ? "+" : "−") + "}")
      .replace(/([A-Za-z)\]])(\d+)/g, "$1_{$2}");
  }
  const chemH = s => esc(chemT(s)).replace(/_\{([^}]*)\}/g, "<sub>$1</sub>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>");
  const str = v => typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
  const isObj = v => v && typeof v === "object" && !Array.isArray(v);
  const js = v => { try { return JSON.stringify(v); } catch (e){ return String(v); } };
  // 太长的一行折成两行：优先在标点处断，不在化学式中间断
  function split2(s, maxW, size){
    if (tw(chemT(s), size) <= maxW) return [s];
    const cs = [...s], n = cs.length; let best = -1, bs = 1e9;
    for (let i = 1; i < n; i++){
      if (/[A-Za-z0-9()]/.test(cs[i - 1]) && /[A-Za-z0-9()]/.test(cs[i])) continue;
      if (/[）)、，,；。]/.test(cs[i]) || /[（(]/.test(cs[i - 1])) continue;          // 不把右括号、标点放到行首，不把左括号留在行尾
      const a = cs.slice(0, i).join(""), b = cs.slice(i).join(""), depth = (a.match(/[（(]/g) || []).length - (a.match(/[）)]/g) || []).length;
      const sc = Math.abs(tw(a, size) - tw(b, size)) - (/[、，,；]/.test(cs[i - 1]) ? 40 : /[（(]/.test(cs[i]) ? 80 : 0) + (depth > 0 ? 60 : 0);   // 尽量不在括号里面断
      if (sc < bs){ bs = sc; best = i; } }
    if (best < 0) return [s];
    return [cs.slice(0, best).join("").replace(/[、，,；]$/, ""), cs.slice(best).join("")];
  }

  /* ---------- 解析与排版 ---------- */
  const cache = new WeakMap();
  function parse(P){
    if (P && typeof P === "object" && cache.has(P)) return cache.get(P);
    const M = parse0(P); if (P && typeof P === "object") cache.set(P, M); return M;
  }
  function parse0(P){
    const E = m => ({ error: m });
    const ns = P.nodes;
    if (!Array.isArray(ns)) return E("“nodes” 必须是数组，每项形如 {\"id\":\"a\",\"text\":\"废铜料\"}。");
    if (ns.length < 3 || ns.length > 12) return E(`节点有 ${ns.length} 个，要 3~12 个。`);
    const nodes = [], byId = {};
    for (const it of ns){
      if (!isObj(it)) return E(`nodes 的每一项要写成 {"id":"a","text":"废铜料"}，这一项写成了 ${js(it)}。`);
      const id = str(it.id); if (!id) return E(`有一个节点没写 id：${js(it)}。`);
      if (byId[id]) return E(`节点 id “${id}” 重复了，每个节点的 id 要不同。`);
      const text = str(it.text != null ? it.text : it.name != null ? it.name : it.label != null ? it.label : id);
      if (!text) return E(`节点 “${id}” 的 text 是空的。`);
      if ([...text].length > 16) return E(`节点文字“${text}”太长，请不超过 16 个字。`);
      const kind = it.kind == null || it.kind === "" ? "material" : String(it.kind);
      if (!KINDS.includes(kind)) return E(`节点 “${id}” 的 kind 只能是 "material"（物质，方框）、"operation"（操作，椭圆）或 "product"（产品，加粗方框），现在是 ${js(it.kind)}。`);
      const n = { id, text, kind, in: [], out: [], i: nodes.length }; nodes.push(n); byId[id] = n;
    }
    const ref = (v, what) => { const id = str(v); return byId[id] ? byId[id] : null; };
    const es = P.edges;
    if (!Array.isArray(es) || !es.length) return E("“edges” 必须是非空数组，每项形如 {\"from\":\"a\",\"to\":\"b\",\"label\":\"过量稀硫酸\"}。");
    const edges = [], seen = {};
    for (const it of es){
      if (!isObj(it)) return E(`edges 的每一项要写成 {"from":"a","to":"b"}，这一项写成了 ${js(it)}。`);
      const u = ref(it.from != null ? it.from : it.source), v = ref(it.to != null ? it.to : it.target);
      if (!u || !v) return E(`箭头 ${js(it)} 里的 ${!u ? "from" : "to"}（${js(!u ? (it.from != null ? it.from : it.source) : (it.to != null ? it.to : it.target))}）不是任何节点的 id。现有的 id：${nodes.map(n => n.id).join("、")}。`);
      if (u === v) return E(`箭头不能从“${u.text}”指向它自己。`);
      if (seen[u.id + ">" + v.id]) return E(`从“${u.text}”到“${v.text}”的箭头写了两次。`);
      seen[u.id + ">" + v.id] = 1;
      const side = it.side == null || it.side === "" ? (it.branch === true ? "branch" : "main") : String(it.side);
      if (side !== "main" && side !== "branch") return E(`箭头的 side 只能是 "branch"（向下分出的支线）或不写，现在是 ${js(it.side)}。`);
      let label = str(it.label != null ? it.label : it.text), below = str(it.below);
      for (const t of [label, below]) if ([...t].length > 10) return E(`箭头上的文字“${t}”太长，每行不超过 10 个字（可以用 label 写在箭头上方、below 写在下方）。`);
      if (!below && [...label].length > 4 && /[、，,；]/.test(label) && side === "main"){ const k = label.search(/[、，,；]/); if (k > 0 && k < label.length - 1){ below = label.slice(k + 1).trim(); label = label.slice(0, k).trim(); } }
      const e = { u, v, label, below, branch: side === "branch", i: edges.length }; edges.push(e); u.out.push(e); v.in.push(e);
    }
    // 连通、无环
    const lone = nodes.find(n => !n.in.length && !n.out.length); if (lone) return E(`节点“${lone.text}”没有和任何箭头相连。`);
    { const seen2 = new Set([nodes[0]]), st = [nodes[0]];
      while (st.length){ const n = st.pop(); [...n.in.map(e => e.u), ...n.out.map(e => e.v)].forEach(m => { if (!seen2.has(m)){ seen2.add(m); st.push(m); } }); }
      if (seen2.size < nodes.length) return E(`流程图没有连成一个整体（“${nodes.find(n => !seen2.has(n)).text}”和前面的部分不相连）。`); }
    const indeg = new Map(nodes.map(n => [n, n.in.length])), topo = [], q = nodes.filter(n => !n.in.length);
    while (q.length){ q.sort((a, b) => a.i - b.i); const n = q.shift(); topo.push(n); n.out.forEach(e => { indeg.set(e.v, indeg.get(e.v) - 1); if (!indeg.get(e.v)) q.push(e.v); }); }
    if (topo.length < nodes.length){
      const rest = nodes.filter(n => !topo.includes(n)); let c = rest[0]; const path = [];
      while (!path.includes(c)){ path.push(c); c = c.out.map(e => e.v).find(m => rest.includes(m)); }
      const cyc = path.slice(path.indexOf(c)).concat([c]).map(n => n.text).join(" → ");
      return E(`箭头连成了环：${cyc}。往回指的箭头（循环利用的物质）请写进 recycle，例如 [{"from":"…","to":"…"}]。`);
    }
    topo.forEach((n, i) => n.ti = i);
    // 循环利用、说明
    const rs = P.recycle == null ? [] : P.recycle;
    if (!Array.isArray(rs)) return E("“recycle” 要写成数组，每项形如 {\"from\":\"e\",\"to\":\"b\"}。");
    if (rs.length > 3) return E("recycle 最多 3 条。");
    const recycle = [];
    for (const it of rs){
      if (!isObj(it)) return E(`recycle 的每一项要写成 {"from":"e","to":"b"}，这一项写成了 ${js(it)}。`);
      const u = ref(it.from), v = ref(it.to);
      if (!u || !v) return E(`recycle ${js(it)} 里的 ${!u ? "from" : "to"} 不是任何节点的 id。`);
      if (u === v) return E("recycle 不能从一个节点指向它自己。");
      const label = str(it.label); if ([...label].length > 8) return E(`回头箭头上的文字“${label}”太长，请不超过 8 个字。`);
      recycle.push({ u, v, label, rec: true });
    }
    const nt = P.notes == null ? [] : P.notes;
    if (!Array.isArray(nt)) return E("“notes” 要写成数组，每项形如 {\"at\":\"b\",\"text\":\"操作 a 是过滤\"}。");
    if (nt.length > 4) return E("notes 最多 4 条。");
    const notes = [];
    for (const it of nt){
      if (!isObj(it)) return E(`notes 的每一项要写成 {"at":"b","text":"…"}，这一项写成了 ${js(it)}。`);
      const at = ref(it.at); if (!at) return E(`notes ${js(it)} 里的 at 不是任何节点的 id。`);
      const text = str(it.text); if (!text) return E("notes 里有一条没写 text。");
      if (tw(chemT(text), FNOTE) > 210) return E(`说明“${text}”太长，请不超过 12 个字（化学式算半个字）。`);
      if (notes.some(x => x.at === at)) return E(`节点“${at.text}”写了两条说明，请合成一条。`);
      notes.push({ at, text });
    }
    const title = str(P.title) || "流程图";
    if ([...title].length > 16) return E(`标题“${title}”太长，请不超过 16 个字。`);
    const summary0 = str(P.summary);
    if ([...summary0].length > 40) return E(`summary“${summary0}”太长，请不超过 40 个字。`);

    // 主线（从起点只走非 branch 箭头能到的）与支线
    const sources = topo.filter(n => !n.in.length), main = new Set(sources), st2 = sources.slice();
    while (st2.length){ const n = st2.pop(); n.out.forEach(e => { if (!e.branch && !main.has(e.v)){ main.add(e.v); st2.push(e.v); } }); }
    nodes.forEach(n => n.main = main.has(n));
    let products = nodes.filter(n => n.kind === "product");
    if (!products.length) products = nodes.filter(n => n.main && !n.out.length);
    const raw = sources.filter(n => n.main);
    const summary = summary0 || (products.length ? `由${raw.map(n => n.text).join("、")}得到${products.map(n => n.text).join("、")}` : "");
    const M = { nodes, edges, recycle, notes, title, summary, byId, topo, products, raw, sources };
    const err = layout(M); if (err) return E(err);
    return M;
  }

  function layout(M){                                          // 先试一行排下（字号逐级缩小），不行再折成几段
    let last = null;
    for (const band of [false, true]) for (const z of LEVELS){ useZ(z); const err = layout1(M, band); if (!err){ M.Z = z; return null; } last = err; }
    return last;
  }
  function layout1(M, allowBand){
    const { nodes, edges, recycle, notes, topo } = M;
    [...edges, ...recycle].forEach(e => { e.labs = []; delete e.lane; });
    // 节点尺寸
    nodes.forEach(n => { delete n.row; n.lines = split2(n.text, FN * 6.6, FN); const w = Math.max(...n.lines.map(l => tw(chemT(l), FN)));
      n.w = Math.max(FN * 2.7, w + (n.kind === "operation" ? PAD + 12 : PAD)); n.h = n.lines.length > 1 ? LH * 2 + 16 : FN + 22; });
    // 分层：主线箭头 +1 列，支线箭头同一列（画在下面）；起点尽量靠近它连到的节点
    nodes.forEach(n => n.col = 0);
    topo.forEach(v => v.in.forEach(e => v.col = Math.max(v.col, e.u.col + (e.branch ? 0 : 1))));
    topo.forEach(v => { if (!v.in.length) v.col = Math.max(0, Math.min(...v.out.map(e => e.v.col - (e.branch ? 0 : 1)))); });
    const nCol = Math.max(...nodes.map(n => n.col)) + 1;
    // 行：沿用父节点的行（支线 +1），被占了就往下挪
    const occ = {}, K = (c, r) => c + "," + r;
    const late = n => !n.in.length && n.col > 0 ? 1 : 0;           // 被拉到右边的起点（另加的原料）让主线先占位置
    nodes.slice().sort((a, b) => a.col - b.col || late(a) - late(b) || a.ti - b.ti).forEach(v => {
      const pe = v.in.slice().sort((a, b) => a.i - b.i).find(e => e.u.row != null);
      let r = pe ? pe.u.row + (pe.branch ? 1 : 0) : 0; while (occ[K(v.col, r)]) r++;
      v.row = r; occ[K(v.col, r)] = v; });
    const at = (c, r) => occ[K(c, r)];
    const emptyAbove = n => { for (let r = 0; r < n.row; r++) if (at(n.col, r)) return false; return true; };
    const emptyBelow = n => { for (let r = n.row + 1; r < 12; r++) if (at(n.col, r)) return false; return true; };
    // 列宽、列间距
    const colW = []; for (let c = 0; c < nCol; c++) colW[c] = Math.max(FN * 2.7, ...nodes.filter(n => n.col === c).map(n => n.w));
    const gapW = []; for (let c = 0; c < nCol - 1; c++) gapW[c] = MINGAP;
    edges.forEach(e => { if (e.branch || e.v.col !== e.u.col + 1) return;
      const need = Math.max(tw(chemT(e.label), FL), tw(chemT(e.below), FL)) + 40 + (e.u.row !== e.v.row ? 16 : 0);
      gapW[e.u.col] = Math.max(gapW[e.u.col], need); });
    recycle.forEach(e => { if (!emptyAbove(e.u) && e.u.col < nCol - 1) gapW[e.u.col] += 18; if (!emptyAbove(e.v) && e.v.col > 0) gapW[e.v.col - 1] += 18; });
    // 分段：一行放不下就折成几段
    const total = colW.reduce((a, b) => a + b, 0) + gapW.reduce((a, b) => a + b, 0);
    const bands = [];
    if (total <= X_R - X_L - 24) bands.push({ c0: 0, c1: nCol - 1, w: total });
    else if (!allowBand) return "流程太宽，一行放不下。";
    else { const AV = 846, cut = lim => { const bs = []; let cur = { c0: 0, w: colW[0] };
        for (let c = 1; c < nCol; c++){ const add = gapW[c - 1] + colW[c]; if (cur.w + add > lim){ cur.c1 = c - 1; bs.push(cur); cur = { c0: c, w: colW[c] }; } else cur.w += add; }
        cur.c1 = nCol - 1; bs.push(cur); return bs; };
      let bs = cut(AV); const n0 = bs.length;
      for (let lim = Math.max(...colW, total / n0); lim < AV; lim += 12){ const t = cut(lim); if (t.length === n0){ bs = t; break; } }   // 各段尽量一样长
      bands.push(...bs); }
    if (bands.length > 3) return "流程太长，折成三段也放不下。请减少节点，或把一些操作写成箭头上的文字。";
    const bandOf = c => bands.findIndex(b => c >= b.c0 && c <= b.c1);
    const colX = [];
    bands.forEach((b, bi) => { let x = bands.length === 1 ? 480 - b.w / 2 : 52; b.x0 = x; for (let c = b.c0; c <= b.c1; c++){ colX[c] = x; x += colW[c] + (c < b.c1 ? gapW[c] : 0); } b.x1 = x; });
    nodes.forEach(n => { n.band = bandOf(n.col); n.cx = colX[n.col] + colW[n.col] / 2; });
    // 需要走“车道”的连线：跨好几列的箭头、回头箭头；跨段的箭头走段与段之间
    const all = [...edges, ...recycle];
    all.forEach(e => { e.kind = e.rec ? "rec" : e.u.band !== e.v.band ? "cross" : e.branch ? "branch" : e.v.col === e.u.col + 1 ? "next" : "long"; });
    const topUse = bands.map(() => []), botUse = bands.map(() => []), crossUse = bands.map(() => []);
    for (const e of all){
      if (e.kind === "long"){
        let free = e.u.row === e.v.row; for (let c = e.u.col + 1; c < e.v.col && free; c++) if (at(c, e.u.row)) free = false;
        if (free) e.kind = "straight";
        else if (emptyAbove(e.u) && emptyAbove(e.v)){ e.lane = "top"; topUse[e.u.band].push(e); }
        else if (emptyBelow(e.u) && emptyBelow(e.v)){ e.lane = "bot"; botUse[e.u.band].push(e); }
        else return `从“${e.u.text}”到“${e.v.text}”的箭头跨了好几列，绕不开中间的方框。请调整 edges（例如让它只连到相邻的一步）。`;
      } else if (e.kind === "rec"){ topUse[e.u.band].push(e); if (e.v.band !== e.u.band) topUse[e.v.band].push(e); }
      else if (e.kind === "cross"){
        if (e.v.band !== e.u.band + 1) return `从“${e.u.text}”到“${e.v.text}”的箭头跨过了两处折行，画不清楚。请减少节点或缩短文字。`;
        e.plain = e.u.col === bands[e.u.band].c1 && e.v.col === bands[e.v.band].c0;   // 从上一段的最后一列连到下一段的第一列
        crossUse[e.u.band].push(e);
      }
    }
    for (const b of crossUse) if (b.length > 2) return "折行处要穿过的箭头太多，画不清楚。请减少节点或缩短文字。";
    const span = e => Math.abs(e.u.cx - e.v.cx);
    topUse.forEach(l => l.sort((a, b) => span(a) - span(b))); botUse.forEach(l => l.sort((a, b) => span(a) - span(b)));
    // 纵向
    let y = Y_TOP;
    const laneStep = l => l.some(e => e.label) ? 24 : 15;
    bands.forEach((b, bi) => {
      const tl = topUse[bi], bl = botUse[bi];
      if (tl.length) y += tl.length * laneStep(tl) + 10;
      b.top = y;
      const rows = [...new Set(nodes.filter(n => n.band === bi).map(n => n.row))].sort((p, q) => p - q);
      b.rowY = {}; rows.forEach((r, i) => { const h = Math.max(40, ...nodes.filter(n => n.band === bi && n.row === r).map(n => n.h)); if (i) y += ROWGAP; b.rowY[r] = y + h / 2; y += h; });
      b.bottom = y;
      if (bl.length) y += bl.length * laneStep(bl) + 10;
      b.end = y;
      if (bi < bands.length - 1){ const cu = crossUse[bi], st = cu.some(x => x.below) ? 46 : cu.some(x => x.label) ? 24 : 14;
        b.crossY = cu.map((e, i) => y + 30 + i * st); y += 30 + Math.max(0, cu.length - 1) * st + (cu.some(x => x.below) ? 22 : 0) + 22; }
    });
    if (y > Y_BOT) return "流程图太高，画不下（支线太多或折成了好几段）。请减少节点、缩短文字，或把一些物质写成箭头上的文字。";
    const dy = Math.min(150, (Y_BOT - y) / 2);
    bands.forEach(b => { b.top += dy; b.bottom += dy; b.end += dy; for (const r in b.rowY) b.rowY[r] += dy; if (b.crossY) b.crossY = b.crossY.map(v => v + dy); });
    nodes.forEach(n => { n.cy = bands[n.band].rowY[n.row]; n.x0 = n.cx - n.w / 2; n.x1 = n.cx + n.w / 2; n.y0 = n.cy - n.h / 2; n.y1 = n.cy + n.h / 2; });
    const laneY = (bi, e, top) => { const l = top ? topUse[bi] : botUse[bi], i = l.indexOf(e), st = laneStep(l); return top ? bands[bi].top - 12 - i * st : bands[bi].bottom + 12 + i * st; };
    // 连线（全部横平竖直）与文字
    const labs = [];
    const lab = (e, text, x, y, anchor, fill) => { if (!text) return; const t = chemT(text), w = tw(t, FL);
      const x0 = anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x; const L = { e, text: t, x, y, anchor, fill, r: [x0, y - FL * 0.82, x0 + w, y + FL * 0.22] }; labs.push(L); (e.labs = e.labs || []).push(L); };
    const maxR = Math.max(...bands.map(b => b.x1));
    let recI = 0;
    const horiz = e => e.kind === "next" || e.kind === "straight" || (e.kind === "cross" && e.plain);
    const rightOut = n => all.filter(e => e.u === n && horiz(e)).length, leftIn = n => all.filter(e => e.v === n && horiz(e)).length;
    for (const e of all){
      const { u, v } = e;
      if (e.kind === "next" || e.kind === "straight"){
        if (u.row === v.row){ e.pts = [[u.x1, u.cy], [v.x0, v.cy]]; const mx = e.kind === "next" ? (colX[u.col] + colW[u.col] + colX[v.col]) / 2 : (u.x1 + v.x0) / 2; lab(e, e.label, mx, u.cy - 8, "middle"); lab(e, e.below, mx, u.cy + 22, "middle"); }
        else if (v.row > u.row){                                  // 分叉向下：在出发的一列右边拐弯，文字写在后一段上
          const xg = colX[u.col] + colW[u.col] + 14, oy = rightOut(u) > 1 ? 10 : 0, iy = leftIn(v) > 1 ? 10 : 0; e.pts = [[u.x1, u.cy + oy], [xg, u.cy + oy], [xg, v.cy - iy], [v.x0, v.cy - iy]]; const mx = (xg + colX[v.col]) / 2; lab(e, e.label, mx, v.cy - 8, "middle"); lab(e, e.below, mx, v.cy + 22, "middle"); }
        else {                                                     // 汇合向上：在到达的一列左边拐弯，文字写在前一段上
          const xg = colX[v.col] - 14, oy = leftIn(v) > 1 ? 10 : 0, ox = rightOut(u) > 1 ? 10 : 0; e.pts = [[u.x1, u.cy - ox], [xg, u.cy - ox], [xg, v.cy + oy], [v.x0, v.cy + oy]]; const mx = (colX[u.col] + colW[u.col] + xg) / 2; lab(e, e.label, mx, u.cy - 8, "middle"); lab(e, e.below, mx, u.cy + 22, "middle"); }
      } else if (e.kind === "branch"){
        if (v.col === u.col){ e.pts = [[u.cx, u.y1], [u.cx, v.y0]]; } else e.pts = [[u.cx, u.y1], [u.cx, v.cy], [v.x0, v.cy]];
        const my = (u.y1 + Math.min(v.y0, v.cy - 8)) / 2 + 6; lab(e, e.label, u.cx + 9, my, "start"); lab(e, e.below, u.cx - 9, my, "end");
      } else if (e.kind === "long"){
        const top = e.lane === "top", ly = laneY(u.band, e, top);
        e.pts = top ? [[u.cx, u.y0], [u.cx, ly], [v.cx, ly], [v.cx, v.y0]] : [[u.cx, u.y1], [u.cx, ly], [v.cx, ly], [v.cx, v.y1]];
        lab(e, e.label, (u.cx + v.cx) / 2, top ? ly - 6 : ly + 20, "middle");
      } else if (e.kind === "cross"){
        const b = bands[u.band], i = crossUse[u.band].indexOf(e), yL = b.crossY[i];
        let xR, xL;
        if (e.plain){ xR = b.x1 + 16 + i * 10; xL = bands[v.band].x0 - 16 - i * 10; e.pts = [[u.x1, u.cy], [xR, u.cy], [xR, yL], [xL, yL], [xL, v.cy], [v.x0, v.cy]]; }
        else {                                                     // 其他跨段的箭头：从下面出来，走段间的车道，从上面（或左边）进去
          xR = emptyBelow(u) ? u.cx + 10 : colX[u.col] + colW[u.col] + 12; xL = emptyAbove(v) ? v.cx - 10 : colX[v.col] - 12;
          const st = emptyBelow(u) ? [[xR, u.y1], [xR, yL]] : [[u.x1, u.cy], [xR, u.cy], [xR, yL]];
          const en = emptyAbove(v) ? [[xL, yL], [xL, v.y0]] : [[xL, yL], [xL, v.cy], [v.x0, v.cy]];
          e.pts = [...st, ...en]; }
        lab(e, e.label, (xR + xL) / 2, yL - 6, "middle"); lab(e, e.below, (xR + xL) / 2, yL + 20, "middle");
      } else {                                                    // 回头箭头：从上方的车道绕回去
        const ub = u.band, vb = v.band, ly1 = laneY(ub, e, true), ly2 = laneY(vb, e, true);
        const xr = colX[u.col] + colW[u.col] + 12;
        const start = emptyAbove(u) ? [[u.cx + 10, u.y0], [u.cx + 10, ly1]] : [[u.x1, u.cy], [xr, u.cy], [xr, ly1]];
        const endT = emptyAbove(v), ex = endT ? v.cx - 10 : colX[v.col] - 12;
        const end = endT ? [[ex, ly2], [ex, v.y0]] : [[ex, ly2], [ex, v.cy], [v.x0, v.cy]];
        let mid = [];
        if (ub !== vb){ const xm = maxR + 28 + recI * 10; recI++; mid = [[xm, ly1], [xm, ly2]]; }
        e.pts = [...start, ...mid, ...end];
        const hs = []; for (let i = 0; i < e.pts.length - 1; i++){ const a = e.pts[i], c = e.pts[i + 1]; if (Math.abs(a[1] - c[1]) < 0.5 && Math.abs(a[0] - c[0]) > 20) hs.push([a, c]); }
        const h = hs.sort((p, q) => Math.abs(q[1][0] - q[0][0]) - Math.abs(p[1][0] - p[0][0]))[0];
        if (h) lab(e, e.label, (h[0][0] + h[1][0]) / 2, h[0][1] - 6, "middle", "ok");
      }
    }
    // 说明：试着放在节点下、上、右、左
    const segs = []; all.forEach(e => { for (let i = 0; i < e.pts.length - 1; i++) segs.push({ e, a: e.pts[i], b: e.pts[i + 1] }); });
    const hit = (r, s) => r[0] < s[2] && r[2] > s[0] && r[1] < s[3] && r[3] > s[1];
    const segR = s => [Math.min(s.a[0], s.b[0]) - 1, Math.min(s.a[1], s.b[1]) - 1, Math.max(s.a[0], s.b[0]) + 1, Math.max(s.a[1], s.b[1]) + 1];
    const nodeR = (n, p = 3) => [n.x0 - p, n.y0 - p, n.x1 + p, n.y1 + p];
    const inStage = r => r[0] >= X_L - 4 && r[2] <= X_R + 4 && r[1] >= 50 && r[3] <= Y_BOT + 8;
    const free = (r, skipNode) => inStage(r) && !nodes.some(n => n !== skipNode && hit(r, nodeR(n))) && !labs.some(l => hit(r, l.r)) && !segs.some(s => hit(r, segR(s)));
    for (const nt of notes){
      const n = nt.at, t = chemT(nt.text), w = tw(t, FNOTE), cands = [
        [n.cx, n.y1 + 22, "middle"], [n.cx, n.y0 - 11, "middle"], [n.x1 + 8, n.cy + 6, "start"], [n.x0 - 8, n.cy + 6, "end"], [n.cx, n.y1 + 48, "middle"], [n.cx, n.y1 + 72, "middle"]];
      let ok = null;
      for (const [x, y, a] of cands){ const x0 = a === "middle" ? x - w / 2 : a === "end" ? x - w : x, r = [x0 - 8, y - FNOTE * 0.82 - 5, x0 + w + 8, y + FNOTE * 0.25 + 5];
        if (free(r, n) && !hit(r, nodeR(n, 1))){ ok = { x, y, a, r }; break; } }
      if (!ok) return `说明“${nt.text}”在“${n.text}”旁边放不下。请缩短说明，或写在 summary 里。`;
      const le = { u: n, v: n };
      nt.x = ok.x; nt.y = ok.y; nt.anchor = ok.a; nt.r = ok.r; nt.t = t; labs.push({ text: t, r: ok.r, e: le });
      nt.lead = ok.y > n.y1 + 30 ? [[n.cx, n.y1 + 2], [n.cx, ok.y - FNOTE * 0.82 - 2]] : null;      // 离得远时画一条细线连到节点
      if (nt.lead) segs.push({ e: le, a: nt.lead[0], b: nt.lead[1] });
    }
    // 碰撞检查
    const nm = e => `“${e.u.text}”→“${e.v.text}”`;
    for (const s of segs){ const R = segR(s);
      const n = nodes.find(n => n !== s.e.u && n !== s.e.v && hit(R, nodeR(n, 2)));
      if (n) return `${s.e.rec ? "回头箭头" : "箭头"}${nm(s.e)}会穿过“${n.text}”，画不清楚。请调整 edges，或减少节点。`;
      if (R[0] < 18 || R[2] > 944) return "流程图太宽，连线出界了。请减少节点或缩短文字。"; }
    for (let i = 0; i < labs.length; i++){ const L = labs[i];
      if (!inStage(L.r)) return `文字“${L.text.replace(/[_^{}]/g, "")}”出界了。请减少节点或缩短文字。`;
      const n = nodes.find(n => hit(L.r, nodeR(n, 2))); if (n) return `文字“${L.text.replace(/[_^{}]/g, "")}”和“${n.text}”挤在一起。请缩短箭头上的文字，或减少节点。`;
      for (let j = i + 1; j < labs.length; j++) if (hit(L.r, labs[j].r)) return `文字“${L.text.replace(/[_^{}]/g, "")}”和“${labs[j].text.replace(/[_^{}]/g, "")}”挤在一起。请缩短文字。`;
      const s = segs.find(s => s.e !== L.e && hit([L.r[0] - 4, L.r[1] - 2, L.r[2] + 4, L.r[3] + 2], segR(s))); if (s) return `文字“${L.text.replace(/[_^{}]/g, "")}”压在了箭头${nm(s.e)}上。请缩短文字，或调整 edges。`; }
    for (const n of nodes){ if (n.x0 < X_L - 4 || n.x1 > X_R + 4) return "流程图太宽，画不下。请减少节点或缩短文字。";
      for (const m of nodes) if (m !== n && m.i > n.i && hit(nodeR(n, 4), nodeR(m, 4))) return `“${n.text}”和“${m.text}”挤在一起。`; }
    if (M.summary && tw(M.summary, 21) > 900) return "summary 太长，最下面一行写不下。";
    // 出现的先后：原料 → 主线（逐个节点）→ 支线（逐个节点）、回头箭头
    const mainSeq = topo.filter(n => n.main && n.in.length), brSeq = topo.filter(n => !n.main);
    nodes.forEach(n => { n.step = !n.in.length ? 0 : n.main ? 1 : 2; n.ord = n.step === 1 ? mainSeq.indexOf(n) : n.step === 2 ? brSeq.indexOf(n) : 0; });
    M.nMain = mainSeq.length; M.nBr = brSeq.length + recycle.length;
    edges.forEach(e => { if (e.u.step <= e.v.step){ e.step = e.v.step; e.ord = e.v.ord; } else { e.step = 2; e.ord = brSeq.length; } });
    recycle.forEach((e, i) => { e.step = 2; e.ord = brSeq.length + i; });
    M.bands = bands; M.labs = labs;
    return null;
  }

  /* ---------- 画法 ---------- */
  function path(g, pts, t, color, o = {}){                       // 折线箭头，t 是画出的比例
    if (t <= 0) return;
    const L = []; let tot = 0; for (let i = 0; i < pts.length - 1; i++){ const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); L.push(l); tot += l; }
    let rem = tot * t; const out = [pts[0]];
    for (let i = 0; i < L.length && rem > 0; i++){ const f = Math.min(1, rem / L[i]); out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]); rem -= L[i]; }
    const n = out.length, a = out[n - 2], b = out[n - 1];
    if (n > 2) S(g, "polyline", { points: out.slice(0, n - 1).map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), fill: "none", stroke: color, "stroke-width": o.w || 2.4, "stroke-linejoin": "round", "stroke-dasharray": o.dash, opacity: o.opacity });
    arrow(g, a[0], a[1], b[0], b[1], color, o.w || 2.4, { head: 11, dash: o.dash, opacity: o.opacity });
  }
  function nodeShape(g, n, o){
    const op = o.op, hl = o.hl || 0;
    const stroke = hl > 0 ? "key" : "ink", sw = (n.kind === "product" ? 3.2 : 2) + hl * 1.2;
    if (n.kind === "operation") S(g, "ellipse", { cx: n.cx, cy: n.cy, rx: n.w / 2, ry: n.h / 2, fill: "bg", stroke, "stroke-width": sw, opacity: op });
    else {
      S(g, "rect", { x: n.x0, y: n.y0, width: n.w, height: n.h, rx: 6, fill: n.kind === "product" ? "okS" : "soft", stroke, "stroke-width": sw, opacity: op });
      if (n.kind === "product") S(g, "rect", { x: n.x0 + 4, y: n.y0 + 4, width: n.w - 8, height: n.h - 8, rx: 4, fill: "none", stroke, "stroke-width": 1.2, opacity: op });
    }
    n.lines.forEach((l, i) => T(g, n.cx, n.cy + (i - (n.lines.length - 1) / 2) * LH + FN * 0.35, chemT(l), { size: FN, anchor: "middle", weight: 600, halo: false, opacity: op }));
  }
  const listH = (l, max = 4) => l.slice(0, max).map(n => chemH(n.text)).join("、") + (l.length > max ? " 等" : "");

  return {
    id: "chem-plot-flow", subject: "化学", module: "通用画图", title: "工艺流程图与推断框图",
    desc: "给工艺流程题、框图推断题配图：节点（方框是物质、椭圆是操作、加粗框是产品）用箭头连起来，箭头上写试剂和条件；支线（滤渣、滤液、气体）向下分出，循环利用的物质画虚线回头箭头。自动排版，太长自动折行；画不清楚的参数会被拒绝并说明原因。",
    kps: ["工艺流程题的读图方法", "物质的推断（框图推断题）", "混合物的分离与提纯流程", "可循环利用的物质"],
    params: [
      { key: "nodes", label: "节点", type: "json", desc: "数组，3~12 个，每项 { id, text, kind? }。text 是框里的字（16 字以内，化学式里的数字自动变下标，如 \"CuSO4溶液\"）；kind：\"material\"（物质，方框，默认）/\"operation\"（操作，椭圆，如“过滤”）/\"product\"（产品，加粗框）。如 [{\"id\":\"a\",\"text\":\"废铜料\"},{\"id\":\"b\",\"text\":\"CuO\"}]" },
      { key: "edges", label: "箭头", type: "json", desc: "数组，每项 { from, to, label?, below?, side? }。label 写在箭头上方（试剂），below 写在下方（条件、操作），各 10 字以内；side: \"branch\" 表示向下分出的支线（滤渣、气体等）。不能连成环。如 [{\"from\":\"a\",\"to\":\"b\",\"label\":\"空气\",\"below\":\"加热\"}]" },
      { key: "recycle", label: "循环利用", type: "json", optional: true, desc: "回头的虚线箭头（可循环利用的物质），数组，最多 3 条，每项 { from, to, label? }，如 [{\"from\":\"e\",\"to\":\"b\"}]" },
      { key: "notes", label: "说明", type: "json", optional: true, desc: "在节点旁写的说明，数组，最多 4 条，每项 { at: 节点 id, text: 12 字以内（化学式算半个字） }，如 [{\"at\":\"c\",\"text\":\"操作Ⅰ是过滤\"}]" },
      { key: "title", label: "标题", type: "json", optional: true, desc: "字符串，16 字以内，默认“流程图”" },
      { key: "summary", label: "小结", type: "json", optional: true, desc: "最后一步写在下方的一句话（40 字以内），如“A 是 CaCO3”；不写就自动写“由 原料 得到 产品”" } ],
    presets: [
      { name: "废铜料制硫酸铜", p: { title: "用废铜料制取硫酸铜晶体",
        nodes: [{ id: "a", text: "废铜料" }, { id: "b", text: "CuO（含杂质）" }, { id: "c", text: "混合物" }, { id: "d", text: "CuSO4溶液" }, { id: "e", text: "CuSO4·5H2O", kind: "product" }, { id: "f", text: "滤渣（杂质）" }],
        edges: [{ from: "a", to: "b", label: "足量空气", below: "加热" }, { from: "b", to: "c", label: "过量稀硫酸" }, { from: "c", to: "d", label: "过滤" }, { from: "c", to: "f", label: "过滤", side: "branch" }, { from: "d", to: "e", label: "蒸发浓缩", below: "冷却结晶" }],
        notes: [{ at: "d", text: "溶质是 CuSO4、H2SO4" }] } },
      { name: "海水制镁（有循环）", p: { title: "从海水中提取镁",
        nodes: [{ id: "a", text: "海水（含MgCl2）" }, { id: "b", text: "Mg(OH)2沉淀" }, { id: "c", text: "MgCl2溶液" }, { id: "d", text: "无水MgCl2" }, { id: "e", text: "Mg", kind: "product" }, { id: "f", text: "Cl2" }, { id: "g", text: "HCl" }],
        edges: [{ from: "a", to: "b", label: "石灰乳", below: "过滤" }, { from: "b", to: "c", label: "盐酸" }, { from: "c", to: "d", label: "蒸发结晶", below: "一定条件" }, { from: "d", to: "e", label: "通电" }, { from: "d", to: "f", label: "通电", side: "branch" }, { from: "f", to: "g", label: "H2", below: "点燃" }],
        recycle: [{ from: "g", to: "c", label: "制盐酸" }] } },
      { name: "粗盐提纯（物理方法，操作写成椭圆）", p: { title: "粗盐提纯",
        nodes: [{ id: "a", text: "粗盐" }, { id: "b", text: "溶解", kind: "operation" }, { id: "c", text: "过滤", kind: "operation" }, { id: "d", text: "蒸发", kind: "operation" }, { id: "e", text: "精盐", kind: "product" }, { id: "f", text: "泥沙" }],
        edges: [{ from: "a", to: "b", label: "加水" }, { from: "b", to: "c" }, { from: "c", to: "d", label: "滤液" }, { from: "c", to: "f", side: "branch" }, { from: "d", to: "e" }],
        notes: [{ at: "d", text: "玻璃棒不断搅拌" }], summary: "溶解、过滤、蒸发：除去粗盐中的不溶性杂质" } },
      { name: "框图推断（A~F）", p: { title: "物质推断框图",
        nodes: [{ id: "A", text: "A" }, { id: "B", text: "B" }, { id: "C", text: "C" }, { id: "D", text: "D" }, { id: "E", text: "E" }, { id: "F", text: "F" }],
        edges: [{ from: "A", to: "B", label: "高温" }, { from: "A", to: "C", label: "高温", side: "branch" }, { from: "B", to: "D", label: "+水" }, { from: "D", to: "E", label: "+Na2CO3溶液" }, { from: "D", to: "F", label: "通入C", side: "branch" }],
        notes: [{ at: "A", text: "大理石的主要成分" }], summary: "A 是 CaCO3，B 是 CaO，C 是 CO2，D 是 Ca(OH)2" } },
      { name: "填错的例子（连成了环）", bad: true, p: { nodes: [{ id: "a", text: "甲" }, { id: "b", text: "乙" }, { id: "c", text: "丙" }],
        edges: [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "a" }] } } ],
    validate(P){ return parse(P).error || null; },
    stepNames: ["原料", "主线流程", "产品与支线", "完整流程图"],
    dur: (s, P) => { const M = parse(P); if (M.error) return 1300; return s === 1 ? Math.max(1400, 700 * M.nMain) : s === 2 ? Math.max(1400, 650 * (M.nBr + 1)) : 1300; },
    caption(P, s){
      const M = parse(P); if (M.error) return esc(M.error);
      const ops = M.nodes.some(n => n.kind === "operation");
      const br = M.nodes.filter(n => !n.main), mainN = M.topo.filter(n => n.main && n.in.length);
      switch (s){
        case 0: return `从左边看起：${M.nodes.some(n => n.kind !== "material") ? "原料" : "起点"}是${listH(M.sources)}。方框里是物质${ops ? "，椭圆里是操作" : ""}，箭头上写的是加入的试剂和条件。`;
        case 1: { const opN = mainN.filter(n => n.kind === "operation"), matN = mainN.filter(n => n.kind !== "operation");
          const t = `沿主线往右走，${opN.length ? `依次经过${listH(opN, 4)}${matN.length ? "，" : ""}` : ""}${matN.length ? `依次得到${listH(matN, 5)}` : ""}。每一步看清加了什么、发生了什么变化。`;
          return t.replace(/<[^>]+>/g, "").length <= 70 ? t : `沿主线往右走，一共 ${mainN.length} 步。每一步看清加了什么、发生了什么变化。`; }
        case 2: { const parts = [];
          if (br.length) parts.push(`向下分出的是支线：${listH(br, 3)}`);
          if (M.recycle.length) parts.push(`虚线箭头表示${listH(M.recycle.map(e => e.u), 2)}可以<b>循环利用</b>`);
          parts.push(M.nodes.some(n => n.kind === "product") ? `最后得到的产品是<b>${listH(M.products, 3)}</b>` : `主线的终点是<b>${listH(M.products, 3)}</b>`);
          return parts.join("；") + "。"; }
        default: return `${M.summary ? chemH(M.summary) + "。" : ""}` + (M.nodes.some(n => n.kind !== "material") ? "看流程图：先找原料和产品，再看每一步加了什么、分出了什么。" : "做推断题：先找题眼（特殊的颜色、条件、用途），再顺着箭头推。");
      }
    },
    draw(g, P, s, k){
      const M = parse(P); if (M.error) return;
      useZ(M.Z);
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3);
      T(g, 24, 38, M.title, { size: 27, fill: "main", weight: 600, halo: false });
      const seq = (a, i, n) => { const span = Math.min(0.55, 1.6 / Math.max(1, n)), st = n <= 1 ? 0 : (1 - span) * i / (n - 1); return sub(a, st, st + span); };
      const tN = n => n.step === 0 ? a0 : n.step === 1 ? seq(a1, n.ord, M.nMain) : seq(a2 / 0.85, n.ord, M.nBr);
      const tE = e => e.step === 1 ? seq(a1, e.ord, M.nMain) : seq(a2 / 0.85, e.ord, M.nBr);
      // 连线在下，节点在上
      for (const e of [...M.edges, ...M.recycle]){
        const t = tE(e); if (t <= 0) continue;
        path(g, e.pts, ease(sub(t, 0, 0.6)), e.rec ? "ok" : "ink", { w: e.rec ? 2.2 : 2.4, dash: e.rec ? "8 6" : null });
        (e.labs || []).forEach(L => T(g, L.x, L.y, L.text, { size: FL, anchor: L.anchor, fill: L.fill || (e.rec ? "ok" : "ink"), opacity: sub(t, 0.3, 0.7), haloW: 4 }));
      }
      const hl = sub(a2, 0.85, 1);
      for (const n of M.nodes){
        const t = tN(n); if (t <= 0) continue;
        const isP = M.products.includes(n);
        nodeShape(g, n, { op: easeOut(sub(t, 0.35, 1)), hl: isP ? hl : 0 });
        if (isP && s === 2 && hl > 0 && hl < 1) pulse(g, [n.cx, n.cy], hl, "key", Math.max(n.w, n.h) / 2);
      }
      // 说明与小结
      if (a3 > 0){
        M.notes.forEach((nt, i) => { const t = sub(a3, i * 0.15, i * 0.15 + 0.5); if (t <= 0) return;
          if (nt.lead) S(g, "line", { x1: nt.lead[0][0], y1: nt.lead[0][1], x2: nt.lead[1][0], y2: nt.lead[1][1], stroke: "alt", "stroke-width": 1.4, "stroke-dasharray": "3 3", opacity: t });
          T(g, nt.x, nt.y, nt.t, { size: FNOTE, anchor: nt.anchor, fill: "alt", weight: 600, opacity: t, haloW: 4 }); });
        if (M.summary) T(g, 480, Y_SUM, chemT(M.summary), { size: 21, anchor: "middle", fill: "ok", weight: 600, opacity: sub(a3, 0.3, 1), halo: false });
      }
    }
  };
})());
