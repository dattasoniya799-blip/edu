/* 通用几何图形 —— 给任意几何题配图：点、线段、虚线（辅助线）、圆，标角、直角、等长、平行、长度，涂色与强调。
 * 一切从 parse(P) 开始：validate 和 draw 用同一份解析结果；layout 负责缩放进舞台、摆放各种标记，并给所有文字找不打架的位置。 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, num, geo, seg, poly, dot, arc, circle, freeDir, fitPoints, sqrtH, pulse } = JY;

  const MAX = { points: 12, segs: 40, circles: 4, angles: 10, rightAngles: 6, equal: 4, parallel: 3, lengths: 12, fills: 4, highlight: 8 };
  const KEYS = ["points", "segments", "dashed", "circles", "angles", "rightAngles", "equal", "parallel", "lengths", "fills", "highlight", "title"];
  const ALIAS = { lines: "segments", line: "segments", segment: "segments", sides: "segments", edges: "segments", solid: "segments", dash: "dashed", dashes: "dashed", aux: "dashed", auxLines: "dashed", dashedSegments: "dashed",
    circle: "circles", angle: "angles", marks: "angles", right: "rightAngles", rightAngle: "rightAngles", right_angles: "rightAngles", perpendicular: "rightAngles", perp: "rightAngles",
    equals: "equal", equalSegments: "equal", ticks: "equal", parallels: "parallel", length: "lengths", labels: "lengths", sideLengths: "lengths", fill: "fills", shade: "fills", shades: "fills", highlights: "highlight", emphasis: "highlight", name: "title", caption: "title" };
  const EX = {
    segments: `["AB", "BC", "CA"]`, dashed: `["AD"]`, highlight: `["AD"]`,
    circles: `[{"center": "O", "through": "A"}] 或 [{"center": "O", "r": 2}]`,
    angles: `[{"at": "B", "from": "A", "to": "C", "label": "60°"}]`, rightAngles: `["ADB"]`,
    equal: `[["AB", "AC"], ["BD", "DC"]]`, parallel: `[["AB", "DC"], ["AD", "BC"]]`,
    lengths: `[{"seg": "AB", "text": "5"}]`, fills: `[{"poly": "ABC", "color": "mainS"}]` };
  const ANG_COLS = ["key", "main", "ok", "alt"], FILL_COLS = ["mainS", "okS", "altS", "keyS", "soft"];
  const NAME_RE = /^[A-Z](?:'{1,2}|\d{1,2})?$/;
  const SZ = { pt: 21, ang: 17, len: 18 };
  const isNum = v => typeof v === "number" && isFinite(v);
  const js = v => { try { return JSON.stringify(v); } catch (e) { return String(v); } };

  /* ---------- 点名 ---------- */
  const norm = s => String(s).replace(/\s+/g, "").replace(/[’′‘´]/g, "'");
  function splitNames(s){                                  // "A'B1" → ["A'", "B1"]
    const t = norm(s), out = [], re = /[A-Z](?:'{1,2}|\d{1,2})?/y; let i = 0;
    while (i < t.length){ re.lastIndex = i; const m = re.exec(t); if (!m) return { bad: t[i] }; out.push(m[0]); i = re.lastIndex; }
    return { list: out };
  }
  const nT = n => "`" + n[0] + "`" + n.slice(1).replace(/'/g, "′").replace(/(\d+)/, "_{$1}");
  const nH = n => "<i>" + n[0] + "</i>" + n.slice(1).replace(/'/g, "′").replace(/(\d+)/, "<sub>$1</sub>");
  const nP = n => n.replace(/'/g, "′");                    // 报错信息里的写法
  const lnH = (a, b) => nH(a) + nH(b);

  /* ---------- 用户写的文字：大写字母斜体（点名），单个小写字母、希腊字母斜体，cm 这类单位正体，A1 → A₁，x^2 → x² ---------- */
  const TOK = /([A-Z][a-z]+)|([A-Z])(′{0,2})(\d{0,2})|([a-z]{2,})|([a-zα-ω])|\^\{?(\d+)\}?|_\{?(\d+)\}?|([\s\S])/g;
  function fmtT(s){
    s = String(s); if (s.includes("`")) return s;
    s = s.replace(/-/g, "−").replace(/['’]/g, "′"); let out = "", m; TOK.lastIndex = 0;
    while ((m = TOK.exec(s))){
      if (m[1] || m[5]) out += m[1] || m[5];
      else if (m[2]) out += "`" + m[2] + "`" + m[3] + (m[4] ? "_{" + m[4] + "}" : "");
      else if (m[6]) out += "`" + m[6] + "`";
      else if (m[7]) out += "^{" + m[7] + "}";
      else if (m[8]) out += "_{" + m[8] + "}";
      else out += m[9];
    }
    return out;
  }
  function fmtH(s){
    s = String(s).replace(/`/g, "").replace(/-/g, "−").replace(/['’]/g, "′").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    let out = "", m; TOK.lastIndex = 0;
    while ((m = TOK.exec(s))){
      if (m[1] || m[5]) out += m[1] || m[5];
      else if (m[2]) out += "<i>" + m[2] + "</i>" + m[3] + (m[4] ? "<sub>" + m[4] + "</sub>" : "");
      else if (m[6]) out += "<i>" + m[6] + "</i>";
      else if (m[7]) out += "<sup>" + m[7] + "</sup>";
      else if (m[8]) out += "<sub>" + m[8] + "</sub>";
      else out += m[9];
    }
    return out.replace(/√(\([^)]*\)|[0-9.]+|<i>[^<]*<\/i>)/g, (x, r) => sqrtH(r.replace(/^\((.*)\)$/, "$1")));
  }
  /* 估算文字宽度（布局时还没有 DOM 可量） */
  function tw(s, size){
    let w = 0; s = String(s).replace(/[`{}]/g, "");
    for (const ch of s){ w += /[⺀-鿿＀-￯]/.test(ch) ? 1 : /[A-Z]/.test(ch) ? 0.68 : /[a-zα-ω]/.test(ch) ? 0.54 : /\d/.test(ch) ? 0.57 : /[°′'.,:\s]/.test(ch) ? 0.32 : /[√∠△⊙=+−×]/.test(ch) ? 0.75 : 0.62; }
    return w * size;
  }
  const nameW = n => (0.7 + (n.match(/'/g) || []).length * 0.3 + (n.match(/\d/g) || []).length * 0.4) * SZ.pt;

  /* ---------- 小几何 ---------- */
  const wrap = x => { while (x > Math.PI) x -= 2 * Math.PI; while (x <= -Math.PI) x += 2 * Math.PI; return x; };
  function ptSeg(p, a, b){ const d = [b[0] - a[0], b[1] - a[1]], L2 = d[0] * d[0] + d[1] * d[1]; const t = L2 ? clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / L2, 0, 1) : 0;
    return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t); }
  const ptRect = (p, R) => Math.hypot(Math.max(R[0] - p[0], 0, p[0] - R[2]), Math.max(R[1] - p[1], 0, p[1] - R[3]));
  const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const cross4 = (p1, p2, p3, p4) => orient(p1, p2, p3) * orient(p1, p2, p4) < 0 && orient(p3, p4, p1) * orient(p3, p4, p2) < 0;
  const corners = R => [[R[0], R[1]], [R[2], R[1]], [R[2], R[3]], [R[0], R[3]]];
  function rectSegDist(R, a, b){
    if (ptRect(a, R) === 0 || ptRect(b, R) === 0) return 0;
    const C = corners(R); for (let i = 0; i < 4; i++) if (cross4(a, b, C[i], C[(i + 1) % 4])) return 0;
    return Math.min(...C.map(c => ptSeg(c, a, b)), ptRect(a, R), ptRect(b, R));
  }
  function rectCircDist(R, c, r){ const dmin = ptRect(c, R), dmax = Math.max(...corners(R).map(q => geo.dist(q, c)));
    return dmin <= r && r <= dmax ? 0 : r < dmin ? dmin - r : r - dmax; }
  function inSector(p, sc){ const v = geo.sub(p, sc.O), l = geo.len(v); if (l > sc.r + 2 || l < 1) return false;
    let rel = (Math.atan2(v[1], v[0]) - sc.a0) * Math.sign(sc.d); rel = ((rel % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return rel <= Math.abs(sc.d); }
  const rectAt = (c, w, h) => [c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2];
  const support = (d, w, h) => Math.abs(d[0]) * w / 2 + Math.abs(d[1]) * h / 2;

  /* ---------- 解析与校验（validate 和 draw 共用） ---------- */
  function parseNames(item, where, need, pts){        // need: 2 线段，3 角，0 多边形（≥3）
    let list;
    const shown = typeof item === "string" ? item : js(item);
    if (Array.isArray(item) && item.length && item.every(x => typeof x === "string")){
      list = []; for (const x of item){ const r = splitNames(x); if (r.bad != null || r.list.length !== 1) return { err: `${where}的“${shown}”里，“${x}”不是一个点名。点名是一个大写字母，可带撇或数字下标，如 "A"、"A'"、"O1"。` }; list.push(r.list[0]); } }
    else if (typeof item === "string"){
      const r = splitNames(item);
      if (r.bad != null) return { err: `${where}的“${item}”看不懂：“${r.bad}”不是点名的一部分。点名是一个大写字母，可带撇或数字下标，如 "A"、"A'"、"O1"；线段写成 "AB"。` };
      list = r.list; }
    else return { err: `${where}应该是由点名组成的字符串，如 ${need === 3 ? `"ABC"` : need === 0 ? `"ABC"` : `"AB"`}，现在是 ${shown}。` };
    if (need === 2 && list.length !== 2) return { err: `${where}的“${shown}”应该正好是两个点，如 "AB"。` + (list.length > 2 ? `多边形要把每条边分开写，如 "AB", "BC", "CA"。` : "") };
    if (need === 3 && list.length !== 3) return { err: `${where}的“${shown}”应该正好是三个点，中间那个是顶点，如 "ADB" 表示 ∠ADB。` };
    if (need === 0 && list.length < 3) return { err: `${where}的“${shown}”至少要三个点，按顺序连成多边形，如 "ABC"。` };
    for (const n of list) if (!pts[n]) return { err: `${where}的“${shown}”用到了点 ${nP(n)}，但 points 里没有 ${nP(n)}。现有的点：${Object.keys(pts).map(nP).join("、")}。请在 points 里给出 ${nP(n)} 的坐标，或改用已有的点。` };
    if (new Set(list).size !== list.length) return { err: `${where}的“${shown}”里有重复的点。` };
    return { list };
  }
  const segKey = (a, b) => a < b ? a + "|" + b : b + "|" + a;
  function numVal(t){
    t = String(t).replace(/\s*(cm|mm|dm|km|m|厘米|毫米|分米|千米|米)$/, "").trim();
    let m = t.match(/^(\d+(?:\.\d+)?)$/); if (m) return +m[1];
    m = t.match(/^(\d+(?:\.\d+)?)?√(\d+(?:\.\d+)?)$/); if (m) return (m[1] ? +m[1] : 1) * Math.sqrt(+m[2]);
    return null;
  }

  function parse(P){
    const E = err => ({ err });
    if (!P || typeof P !== "object" || Array.isArray(P)) return E("参数必须是一个对象，如 {\"points\": {...}, \"segments\": [...]}。");
    for (const k of Object.keys(P)) if (!KEYS.includes(k)) return E(`不认识的参数“${k}”。` + (ALIAS[k] ? `应该写成“${ALIAS[k]}”。` : "") + `可用的参数：${KEYS.join("、")}。`);
    /* 点 */
    const raw = P.points;
    if (raw == null) return E(`缺少 points。写法：{"A": [0, 4], "B": [-3, 0], "C": [3, 0]}。`);
    if (Array.isArray(raw) || typeof raw !== "object") return E(`points 必须是对象（点名 → [x, y]），如 {"A": [0, 4], "B": [-3, 0], "C": [3, 0]}，不要写成数组。`);
    const pts = {}, order = [];
    for (const k0 of Object.keys(raw)){
      const k = norm(k0);
      if (!NAME_RE.test(k)){
        const why = /^[a-z]/.test(k) ? `点名要用大写字母（改成“${k0.toUpperCase()}”）。` : /^[A-Z]{2,}/.test(k) ? `一个点只能用一个字母。` : /^[A-Z][_^]/.test(k) ? `下标直接写数字，如 "P1"。` : "";
        return E(`点名“${k0}”不合规。${why}点名必须是一个大写字母，可带撇（"A'"）或 1~2 位数字下标（"A1"），如 "A"、"B'"、"O1"。`);
      }
      if (pts[k]) return E(`点名“${nP(k)}”重复了。`);
      const v = raw[k0];
      if (!Array.isArray(v) || v.length !== 2 || !v.every(isNum)) return E(`点 ${nP(k)} 的坐标要写成两个数的数组 [x, y]，如 "${k0}": [2, 3]；现在是 ${js(v)}。`);
      if (Math.abs(v[0]) > 1000 || Math.abs(v[1]) > 1000) return E(`点 ${nP(k)} 的坐标 ${js(v)} 太大，每个数的绝对值不要超过 1000。`);
      pts[k] = [v[0], v[1]]; order.push(k);
    }
    if (order.length < 2) return E(`points 至少要 2 个点，现在只有 ${order.length} 个。`);
    if (order.length > MAX.points) return E(`点太多：${order.length} 个，最多 ${MAX.points} 个。请只保留图里要标名字的点。`);
    const arr = key => { const v = P[key]; if (v == null) return { v: [] };
      if (!Array.isArray(v)) return { err: `${key} 必须是数组，如 ${EX[key]}；现在是 ${js(v).slice(0, 40)}。` };
      const mx = key === "dashed" || key === "segments" ? MAX.segs : MAX[key];
      if (v.length > mx) return { err: `${key} 最多 ${mx} 项，现在 ${v.length} 项。` };
      return { v }; };
    const allowKeys = (o, keys, where) => { const bad = Object.keys(o).find(k => !keys.includes(k));
      return bad ? `${where}里有不认识的字段“${bad}”。可用的字段：${keys.join("、")}。` + (bad === "radius" ? `半径写成 "r"。` : bad === "vertex" ? `顶点写成 "at"。` : "") : null; };
    /* 线段 */
    const lines = { segments: [], dashed: [], highlight: [] }, where = {};
    for (const key of ["segments", "dashed", "highlight"]){
      const a = arr(key); if (a.err) return E(a.err);
      for (let i = 0; i < a.v.length; i++){
        const r = parseNames(a.v[i], `${key} 第 ${i + 1} 项`, 2, pts); if (r.err) return E(r.err);
        const sk = segKey(r.list[0], r.list[1]);
        if (key !== "highlight" && where[sk] && where[sk] !== key) return E(`${nP(r.list[0] + r.list[1])} 同时出现在 segments 和 dashed 里。实线、虚线只能选一种，请删掉一处。`);
        if (key !== "highlight") where[sk] = key;
        if (!lines[key].some(l => segKey(l[0], l[1]) === sk)) lines[key].push(r.list);
      }
    }
    if (lines.segments.length + lines.dashed.length + lines.highlight.length > MAX.segs) return E(`线段一共最多 ${MAX.segs} 条。`);
    const solid = lines.segments.slice(), dashed = lines.dashed.slice();
    const hl = lines.highlight.map(l => { const sk = segKey(l[0], l[1]); if (!where[sk]){ solid.push(l); where[sk] = "segments"; } return { a: l[0], b: l[1], dashed: where[sk] === "dashed" }; });
    /* 圆 */
    const ca = arr("circles"); if (ca.err) return E(ca.err);
    const circles = [];
    for (let i = 0; i < ca.v.length; i++){
      const c = ca.v[i], w = `circles 第 ${i + 1} 项`;
      if (!c || typeof c !== "object" || Array.isArray(c)) return E(`${w}要写成对象，如 {"center": "O", "through": "A"} 或 {"center": "O", "r": 2}。`);
      const bk = allowKeys(c, ["center", "through", "r", "dashed"], w); if (bk) return E(bk);
      if (typeof c.center !== "string" || !pts[norm(c.center)]) return E(`${w}的圆心 center ${c.center == null ? "没有写" : `“${c.center}”不在 points 里`}。圆心要写成已有的点名，如 "center": "O"。现有的点：${order.map(nP).join("、")}。`);
      const o = norm(c.center);
      if ((c.through == null) === (c.r == null)) return E(`${w}要给 through（圆经过的点）或 r（半径）中的一个，而且只给一个，如 {"center": "${nP(o)}", "through": "A"}。`);
      let r, th = null;
      if (c.through != null){
        if (typeof c.through !== "string" || !pts[norm(c.through)]) return E(`${w}的 through “${c.through}”不在 points 里。现有的点：${order.map(nP).join("、")}。`);
        th = norm(c.through); if (th === o) return E(`${w}的 through 不能是圆心本身。`);
        r = geo.dist(pts[o], pts[th]);
      } else { if (!isNum(c.r) || c.r <= 0 || c.r > 1000) return E(`${w}的半径 r 必须是正数，现在是 ${js(c.r)}。`); r = c.r; }
      if (c.dashed != null && typeof c.dashed !== "boolean") return E(`${w}的 dashed 只能是 true 或 false。`);
      circles.push({ c: o, r, through: th, dashed: !!c.dashed });
    }
    if (!solid.length && !dashed.length && !circles.length) return E(`segments、dashed、circles 都是空的，图里只有点。请至少给出一条线段（如 "segments": ["AB", "BC", "CA"]）或一个圆。`);
    /* 缩放进舞台：之后“太近”“太小”都按屏幕上的像素判断 */
    const all = order.map(n => pts[n]);
    circles.forEach(c => { const o = pts[c.c]; all.push([o[0] - c.r, o[1] - c.r], [o[0] + c.r, o[1] + c.r]); });
    const title = P.title == null ? "" : P.title;
    if (typeof title !== "string") return E(`title 必须是字符串，如 "等腰三角形 ABC"。`);
    if (title.length > 16) return E(`title 太长（${title.length} 个字），请不超过 16 个字。`);
    const fit = fitPoints(all, [92, title ? 98 : 60, 868, 546]), u = fit.u;
    for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++){
      const A = order[i], B = order[j], d = geo.dist(pts[A], pts[B]) * u;
      if (d < 12) return E(`点 ${nP(A)} ${js(pts[A])} 和点 ${nP(B)} ${js(pts[B])} ${d < 0.5 ? "重合了" : "离得太近，画出来会挤在一起"}。如果是同一个点，只保留一个名字；否则请把它们拉开。`);
    }
    for (const c of circles) if (c.r * u < 10) return E(`圆 ${nP(c.c)} 的半径相对整幅图太小，画出来只有一个小点。请检查 r 或 through。`);
    const eps = 3.2 / u;                                  // 判断“点在线段上”的容差：屏幕上约 3 像素
    const drawn = [...solid, ...dashed].map(l => [pts[l[0]], pts[l[1]]]);
    const onDrawn = (a, b) => drawn.some(([p, q]) => ptSeg(pts[a], p, q) < eps && ptSeg(pts[b], p, q) < eps);
    const armDrawn = (o, t) => { const O = pts[o], v = geo.unit(geo.sub(pts[t], O)), q = geo.add(O, geo.mul(v, 10 / u));
      return drawn.some(([p, r]) => ptSeg(O, p, r) < eps && ptSeg(q, p, r) < eps); };
    const needDrawn = (a, b, w) => onDrawn(a, b) ? null : `${w}的 ${nP(a + b)} 没有画出来：segments、dashed 里都没有包含 ${nP(a + b)} 的线段，标记会悬在空中。请把 "${a + b}"（或包含它的线段）加进 segments 或 dashed。`;
    const len = (a, b) => geo.dist(pts[a], pts[b]);
    /* 角 */
    const aa = arr("angles"); if (aa.err) return E(aa.err);
    const angles = [];
    for (let i = 0; i < aa.v.length; i++){
      const it = aa.v[i], w = `angles 第 ${i + 1} 项`; let at, from, to, label = null, arcs = 1, color = "key";
      if (typeof it === "string" || Array.isArray(it)){ const r = parseNames(it, w, 3, pts); if (r.err) return E(r.err); [from, at, to] = r.list; }
      else if (it && typeof it === "object"){
        const bk = allowKeys(it, ["at", "from", "to", "label", "arcs", "color"], w); if (bk) return E(bk);
        for (const f of ["at", "from", "to"]){ const v = it[f];
          if (typeof v !== "string" || !NAME_RE.test(norm(v))) return E(`${w}的 ${f} ${v == null ? "没有写" : `“${v}”不是点名`}。写法：{"at": "B", "from": "A", "to": "C"} 表示 ∠ABC（at 是顶点）。`);
          if (!pts[norm(v)]) return E(`${w}的 ${f} 是 ${v}，但 points 里没有 ${v}。现有的点：${order.map(nP).join("、")}。`); }
        at = norm(it.at); from = norm(it.from); to = norm(it.to);
        if (new Set([at, from, to]).size < 3) return E(`${w}的 at、from、to 必须是三个不同的点。`);
        if (it.label != null){ if (typeof it.label === "number") label = num(it.label) + "°"; else if (typeof it.label === "string") label = it.label.trim(); else return E(`${w}的 label 要写成字符串，如 "60°"、"α"、"1"。`);
          if (label.length > 7) return E(`${w}的 label “${label}”太长，请不超过 7 个字符。`); if (!label) label = null; }
        if (it.arcs != null){ if (![1, 2, 3].includes(it.arcs)) return E(`${w}的 arcs 只能是 1、2、3（几道弧，相等的角画同样道数）。`); arcs = it.arcs; }
        if (it.color != null){ const cc = String(it.color).replace(/S$/, ""); if (!ANG_COLS.includes(cc)) return E(`${w}的 color 只能是 ${ANG_COLS.join("、")}。`); color = cc; }
      } else return E(`${w}要写成 {"at": "B", "from": "A", "to": "C"}（∠ABC）或字符串 "ABC"。`);
      const deg = geo.angle(pts[from], pts[at], pts[to]);
      if (deg < 3 || deg > 177) return E(`${w}：∠${nP(from + at + to)} 按坐标算是 ${num(deg, 1)}°，三点几乎在一条直线上，没法标角。请检查坐标或点的顺序（at 是顶点）。`);
      for (const [x, y] of [[at, from], [at, to]]) if (!armDrawn(x, y)) return E(`${w}：∠${nP(from + at + to)} 的边 ${nP(x + y)} 没有画出来，角标会悬在空中。请把 "${x + y}"（或沿这个方向的线段）加进 segments 或 dashed。`);
      const lv = label && label.match(/^(\d+(?:\.\d+)?)\s*°$/);
      if (lv && Math.abs(+lv[1] - deg) > 3.5) return E(`${w}：∠${nP(from + at + to)} 标的是 ${label}，按坐标算却是 ${num(deg, 1)}°，图和数对不上。请改坐标让它真是 ${label}，或把 label 改成字母（如 "α"）。`);
      if (angles.some(q => q.at === at && ((q.from === from && q.to === to) || (q.from === to && q.to === from)))) continue;
      angles.push({ at, from, to, label, arcs, color, deg });
    }
    /* 直角 */
    const ra = arr("rightAngles"); if (ra.err) return E(ra.err);
    const rights = [];
    for (let i = 0; i < ra.v.length; i++){
      const w = `rightAngles 第 ${i + 1} 项`, r = parseNames(ra.v[i], w, 3, pts); if (r.err) return E(r.err);
      const [a, o, b] = r.list, deg = geo.angle(pts[a], pts[o], pts[b]);
      if (Math.abs(deg - 90) > 3) return E(`${w}：∠${nP(a + o + b)} 按坐标算是 ${num(deg, 1)}°，不是直角。请把坐标改成真正的直角（例如 ${nP(o)} 取垂足），或去掉这个直角标记。中间的字母是顶点。`);
      for (const [x, y] of [[o, a], [o, b]]) if (!armDrawn(x, y)) return E(`${w}：直角 ∠${nP(a + o + b)} 的边 ${nP(x + y)} 没有画出来。请把 "${x + y}"（或沿这个方向的线段）加进 segments 或 dashed。`);
      if (!rights.some(q => q[1] === o && ((q[0] === a && q[2] === b) || (q[0] === b && q[2] === a)))) rights.push([a, o, b]);
    }
    /* 等长、平行 */
    const groups = (key, mx) => {
      const g = arr(key); if (g.err) return g; const out = [], seen = {};
      for (let i = 0; i < g.v.length; i++){
        const grp = g.v[i], w = `${key} 第 ${i + 1} 组`;
        if (typeof grp === "string") return { err: `${key} 要写成两层数组：每组本身是一个数组，如 ${EX[key]}。现在第 ${i + 1} 组是字符串 "${grp}"，外面少了一层方括号。` };
        if (!Array.isArray(grp) || grp.length < 2) return { err: `${w}要写成至少两条线段的数组，如 ${key === "equal" ? `["AB", "AC"]` : `["AB", "DC"]`}；整体是 ${EX[key]}。` };
        if (grp.length > 4) return { err: `${w}最多 4 条线段。` };
        const list = [];
        for (const s0 of grp){ const r = parseNames(s0, w, 2, pts); if (r.err) return { err: r.err };
          const sk = segKey(r.list[0], r.list[1]);
          if (seen[sk]) return { err: `${nP(r.list.join(""))} 在 ${key} 里出现了两次（${seen[sk]}和第 ${i + 1} 组）。同一条线段只能放在一组里。` };
          seen[sk] = `第 ${i + 1} 组`; const nd = needDrawn(r.list[0], r.list[1], w); if (nd) return { err: nd }; list.push(r.list); }
        out.push(list);
      }
      return { v: out }; };
    const eq = groups("equal"); if (eq.err) return E(eq.err);
    for (let i = 0; i < eq.v.length; i++){ const ls = eq.v[i].map(l => len(l[0], l[1])), mx = Math.max(...ls), mn = Math.min(...ls);
      if ((mx - mn) / mx > 0.05){ const ia = ls.indexOf(mx), ib = ls.indexOf(mn), A = eq.v[i][ia], B = eq.v[i][ib];
        return E(`equal 第 ${i + 1} 组：按坐标 ${nP(A.join(""))} 长 ${num(mx)}，${nP(B.join(""))} 长 ${num(mn)}，并不相等。请改坐标让它们真的相等，或去掉这组等长标记。`); } }
    const pa = groups("parallel"); if (pa.err) return E(pa.err);
    for (let i = 0; i < pa.v.length; i++){ const g0 = pa.v[i][0], d0 = geo.unit(geo.sub(pts[g0[1]], pts[g0[0]]));
      for (const l of pa.v[i].slice(1)){ const d = geo.unit(geo.sub(pts[l[1]], pts[l[0]])), ang = Math.asin(clamp(Math.abs(geo.cross(d0, d)), 0, 1)) * 180 / Math.PI;
        if (ang > 2) return E(`parallel 第 ${i + 1} 组：${nP(g0.join(""))} 和 ${nP(l.join(""))} 按坐标并不平行（方向相差 ${num(ang, 1)}°）。请改坐标让它们平行，或去掉这组平行标记。`); } }
    /* 长度 */
    const la = arr("lengths"); if (la.err) return E(la.err);
    const lengths = [], seenL = {};
    for (let i = 0; i < la.v.length; i++){
      const it = la.v[i], w = `lengths 第 ${i + 1} 项`;
      if (!it || typeof it !== "object" || Array.isArray(it)) return E(`${w}要写成 {"seg": "AB", "text": "5"}。`);
      const bk = allowKeys(it, ["seg", "text"], w); if (bk) return E(bk);
      const r = parseNames(it.seg == null ? "" : it.seg, w + "的 seg", 2, pts); if (r.err) return E(r.err);
      if (it.text == null || (typeof it.text !== "string" && !isNum(it.text)) || !String(it.text).trim()) return E(`${w}的 text 要写成字符串，如 "5"、"x"、"2√3"、"6 cm"。`);
      const text = String(typeof it.text === "number" ? num(it.text) : it.text).trim();
      if (text.length > 10) return E(`${w}的 text “${text}”太长，请不超过 10 个字符。`);
      const sk = segKey(r.list[0], r.list[1]); if (seenL[sk]) return E(`${nP(r.list.join(""))} 在 lengths 里写了两次。`); seenL[sk] = 1;
      const nd = needDrawn(r.list[0], r.list[1], w); if (nd) return E(nd);
      lengths.push({ a: r.list[0], b: r.list[1], text, v: numVal(text), L: len(r.list[0], r.list[1]) });
    }
    const nums = lengths.filter(l => l.v != null && l.v > 0);
    if (nums.length >= 2){ const rs = nums.map(l => l.v / l.L), hi = rs.indexOf(Math.max(...rs)), lo = rs.indexOf(Math.min(...rs));
      if (rs[hi] / rs[lo] > 1.08){ const A = nums[hi], B = nums[lo];
        return E(`lengths 标的数和坐标不成比例：${nP(A.a + A.b)} 标 ${A.text}、坐标里长 ${num(A.L)}；${nP(B.a + B.b)} 标 ${B.text}、坐标里长 ${num(B.L)}。请按题目的真实长度给坐标，或者用字母标。`); } }
    /* 涂色 */
    const fa = arr("fills"); if (fa.err) return E(fa.err);
    const fills = [];
    for (let i = 0; i < fa.v.length; i++){
      const it = fa.v[i], w = `fills 第 ${i + 1} 项`; let polyS, color = FILL_COLS[i % 4];
      if (typeof it === "string") polyS = it;
      else if (it && typeof it === "object" && !Array.isArray(it)){ const bk = allowKeys(it, ["poly", "color"], w); if (bk) return E(bk); polyS = it.poly;
        if (it.color != null){ const cc = String(it.color), c2 = ANG_COLS.includes(cc) ? cc + "S" : cc; if (!FILL_COLS.includes(c2)) return E(`${w}的 color 只能是 ${FILL_COLS.join("、")}。`); color = c2; } }
      else return E(`${w}要写成 {"poly": "ABC"}，可加 "color": "mainS"。`);
      const r = parseNames(polyS == null ? "" : polyS, w + "的 poly", 0, pts); if (r.err) return E(r.err);
      if (geo.area(r.list.map(n => pts[n])) * u * u < 60) return E(`${w}的多边形 ${nP(r.list.join(""))} 面积几乎是 0（点在一条直线上），没法涂色。`);
      fills.push({ list: r.list, color });
    }
    return { pts, order, solid, dashed, hl, circles, angles, rights, equal: eq.v, parallel: pa.v, lengths, fills, title, fit };
  }

  /* ---------- 布局：所有标记的位置、所有文字的位置 ---------- */
  function layout(M){
    const SP = {}; M.order.forEach(n => SP[n] = M.fit.P(M.pts[n]));
    const u = M.fit.u, L = { segs: [], circs: [], dots: M.order.map(n => SP[n]), rects: [], sectors: [] };
    const addSeg = (a, b, w = 1) => L.segs.push({ a, b, w });
    M.solid.forEach(l => addSeg(SP[l[0]], SP[l[1]]));
    M.dashed.forEach(l => addSeg(SP[l[0]], SP[l[1]], 0.85));
    const circs = M.circles.map(c => ({ c: SP[c.c], r: c.r * u, dashed: c.dashed, name: c.c, through: c.through, rM: c.r }));
    circs.forEach(c => L.circs.push(c));
    const cen = geo.centroid(L.dots);
    if (M.title) L.rects.push([16, 10, 30 + tw(M.title, 27), 48]);

    /* 直角 */
    const rights = M.rights.map(([a, o, b]) => { const O = SP[o], A = SP[a], B = SP[b], s = clamp(Math.min(geo.dist(O, A), geo.dist(O, B)) * 0.3, 8, 14);
      const ua = geo.unit(geo.sub(A, O)), ub = geo.unit(geo.sub(B, O)), p1 = geo.add(O, geo.mul(ua, s)), p3 = geo.add(O, geo.mul(ub, s)), p2 = geo.add(p1, geo.mul(ub, s));
      addSeg(p1, p2); addSeg(p2, p3); L.sectors.push({ O, a0: Math.atan2(ua[1], ua[0]), d: wrap(Math.atan2(ub[1], ub[0]) - Math.atan2(ua[1], ua[0])), r: s * 1.42 });
      return { O, A, B, pts: [p1, p2, p3], s, ua, ub, names: [a, o, b] }; });

    /* 角：半径按角的大小和边长取；同一顶点上互相盖住的角，后来的画在外圈 */
    const angs = M.angles.map(a => { const O = SP[a.at], A = SP[a.from], B = SP[a.to];
      const a0 = Math.atan2(A[1] - O[1], A[0] - O[0]), d = wrap(Math.atan2(B[1] - O[1], B[0] - O[0]) - a0);
      const base = a.deg < 15 ? 66 : a.deg < 30 ? 44 : a.deg < 50 ? 34 : a.deg < 80 ? 29 : 25, arm = Math.min(geo.dist(O, A), geo.dist(O, B));
      const ua = geo.unit(geo.sub(A, O)), ub = geo.unit(geo.sub(B, O));
      const isRight = rights.find(r => r.O === O && ((Math.abs(geo.cross(r.ua, ua)) < 0.02 && geo.dot(r.ua, ua) > 0 && Math.abs(geo.cross(r.ub, ub)) < 0.02 && geo.dot(r.ub, ub) > 0) ||
        (Math.abs(geo.cross(r.ua, ub)) < 0.02 && geo.dot(r.ua, ub) > 0 && Math.abs(geo.cross(r.ub, ua)) < 0.02 && geo.dot(r.ub, ua) > 0)));
      return { ...a, O, a0, d, r: clamp(arm * 0.42, 13, base), isRight }; });
    const inside = (th, q) => { let rel = (th - q.a0) * Math.sign(q.d); rel = ((rel % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return rel > 0.03 && rel < Math.abs(q.d) - 0.03; };
    const overlaps = (p, q) => { for (let i = 1; i < 10; i++) if (inside(p.a0 + p.d * i / 10, q) || inside(q.a0 + q.d * i / 10, p)) return true; return false; };
    angs.slice().sort((p, q) => p.deg - q.deg).forEach((a, i, arr2) => {
      if (a.isRight) return;
      for (const b of arr2.slice(0, i)) if (!b.isRight && b.O === a.O && overlaps(a, b)) a.r = Math.max(a.r, b.r + (b.arcs - 1) * 5 + 9);
    });
    angs.forEach(a => { a.outer = a.isRight ? a.isRight.s * 1.42 : a.r + (a.arcs - 1) * 5;
      if (a.isRight) return;
      L.sectors.push({ O: a.O, a0: a.a0, d: a.d, r: a.outer });
      for (let j = 0; j < 10; j++){ const t0 = a.a0 + a.d * j / 10, t1 = a.a0 + a.d * (j + 1) / 10;
        addSeg([a.O[0] + a.outer * Math.cos(t0), a.O[1] + a.outer * Math.sin(t0)], [a.O[0] + a.outer * Math.cos(t1), a.O[1] + a.outer * Math.sin(t1)], 0.8); } });

    /* 等长短线（尽量在中点）与平行箭头（避开点、短线和交叉处） */
    const markers = [];                                   // 已占用的标记中心
    const crossNear = (c, A, B) => L.segs.some(s => s.w === 1 && ptSeg(c, s.a, s.b) < 9 && Math.abs(geo.cross(geo.unit(geo.sub(s.b, s.a)), geo.unit(geo.sub(B, A)))) > 0.1);
    const pickT = (A, B, ts, wt) => { let best = null;
      for (const t of ts){ const c = geo.lerp(A, B, t); let cost = Math.abs(t - 0.5) * wt;
        L.dots.forEach(p => { const d = geo.dist(p, c); if (d < 18) cost += 60 + (18 - d) * 3; });
        markers.forEach(m => { const d = geo.dist(m, c); if (d < 20) cost += 60 + (20 - d) * 3; });
        if (crossNear(c, A, B)) cost += 30;
        if (!best || cost < best.cost) best = { t, cost }; }
      return best.t; };
    const ticks = [];
    M.equal.forEach((grp, gi) => grp.forEach(([a, b]) => { const A = SP[a], B = SP[b], t = pickT(A, B, [0.5, 0.42, 0.58, 0.35, 0.65], 40);
      const c0 = geo.lerp(A, B, t), uu = geo.unit(geo.sub(B, A)), v = [-uu[1], uu[0]], n = gi + 1, ls = [];
      for (let i = 0; i < n; i++){ const off = (i - (n - 1) / 2) * 5.5, c = geo.add(c0, geo.mul(uu, off));
        const p = [c[0] - v[0] * 7, c[1] - v[1] * 7], q = [c[0] + v[0] * 7, c[1] + v[1] * 7]; ls.push([p, q]); addSeg(p, q); }
      markers.push(c0); ticks.push(ls); }));
    const pars = [];
    M.parallel.forEach((grp, gi) => { const g0 = grp[0], d0 = geo.sub(SP[g0[1]], SP[g0[0]]);
      grp.forEach(([a, b]) => { let A = SP[a], B = SP[b]; if (geo.dot(geo.sub(B, A), d0) < 0) [A, B] = [B, A];
        const t = pickT(A, B, [0.5, 0.4, 0.6, 0.32, 0.68, 0.25, 0.75], 15), c0 = geo.lerp(A, B, t), uu = geo.unit(geo.sub(B, A)), v = [-uu[1], uu[0]], n = gi + 1, ls = [];
        for (let i = 0; i < n; i++){ const c = geo.add(c0, geo.mul(uu, (i - (n - 1) / 2) * 10 + 3));
          const p = [c[0] - uu[0] * 7 + v[0] * 6, c[1] - uu[1] * 7 + v[1] * 6], q = [c[0] - uu[0] * 7 - v[0] * 6, c[1] - uu[1] * 7 - v[1] * 6];
          ls.push([p, c, q]); addSeg(p, c); addSeg(c, q); }
        markers.push(c0); pars.push(ls); }); });

    /* 文字避让：给一个矩形打分，越小越好 */
    function cost(R, self, vertex){
      let c = 0; const m = 18;
      c += 300 * (Math.max(0, m - R[0]) + Math.max(0, m - R[1]) + Math.max(0, R[2] - (960 - m)) + Math.max(0, R[3] - (600 - m)));
      for (const s of L.segs){ const d = rectSegDist(R, s.a, s.b); if (d < 1.5) c += 50 * s.w; else if (d < 7) c += (7 - d) * 4 * s.w; }
      for (const q of L.circs){ const d = rectCircDist(R, q.c, q.r); if (d < 1.5) c += 50; else if (d < 7) c += (7 - d) * 4; }
      for (const p of L.dots){ if (p === self) continue; const d = ptRect(p, R); if (d < 5) c += 90; else if (d < 13) c += (13 - d) * 3; }
      for (const r of L.rects){ const ox = Math.min(R[2], r[2]) - Math.max(R[0], r[0]) + 4, oy = Math.min(R[3], r[3]) - Math.max(R[1], r[1]) + 4; if (ox > 0 && oy > 0) c += 120 + ox * oy * 0.5; }
      const cc = [(R[0] + R[2]) / 2, (R[1] + R[3]) / 2], pts5 = [cc, ...corners(R)];
      for (const sc of L.sectors){ if (sc.O === vertex) continue; c += pts5.filter(p => inSector(p, sc)).length * 7; }
      return c;
    }
    /* 点名 */
    const nbr = n => { const p = SP[n], out = [];
      [...M.solid, ...M.dashed].forEach(([a, b]) => { const A = SP[a], B = SP[b];
        if (a === n) out.push(B); else if (b === n) out.push(A); else if (ptSeg(p, A, B) < 2.5){ out.push(A, B); } });
      circs.forEach(c => { if (Math.abs(geo.dist(p, c.c) - c.r) < 2.5){ const v = geo.unit(geo.sub(p, c.c)), tg = [-v[1], v[0]]; out.push(geo.add(p, geo.mul(tg, 40)), geo.add(p, geo.mul(tg, -40))); } });
      return out; };
    const ptLab = {};
    const placePt = n => { const p = SP[n], w = nameW(n) + 2, h = SZ.pt * 0.8, nb = nbr(n);
      let pref = nb.length ? freeDir(p, nb) : geo.unit(geo.sub(p, cen)); if (!isFinite(pref[0]) || (pref[0] === 0 && pref[1] === 0)) pref = [0, -1];
      let best = null;
      for (let i = 0; i < 24; i++){ const th = i * Math.PI / 12, d = [Math.cos(th), Math.sin(th)];
        for (const gap of [5, 9, 14, 20]){ const c = geo.add(p, geo.mul(d, gap + 4 + support(d, w, h))), R = rectAt(c, w, h);
          const k = cost(R, p) + (1 - geo.dot(d, pref)) * 5 + gap * 0.5; if (!best || k < best.k) best = { k, c, R }; } }
      return best; };
    const ordPts = M.order.slice().sort((a, b) => nbr(b).length - nbr(a).length);
    ordPts.forEach(n => { const b = placePt(n); ptLab[n] = b; L.rects.push(b.R); });
    for (let pass = 0; pass < 2; pass++) ordPts.forEach(n => { const i = L.rects.indexOf(ptLab[n].R); L.rects.splice(i, 1); const b = placePt(n); ptLab[n] = b; L.rects.push(b.R); });
    /* 角的标注：沿角平分线往外找 */
    angs.forEach(a => { if (!a.label) return; const w = tw(a.label, SZ.ang) + 4, h = SZ.ang * 0.8, mid = a.a0 + a.d / 2; let best = null;
      for (const fr of [0, -0.3, 0.3, -0.6, 0.6]) for (const ex of [3, 7, 12, 18, 26, 36, 48]){
        const th = mid + fr * a.d / 2, d = [Math.cos(th), Math.sin(th)], c = geo.add(a.O, geo.mul(d, a.outer + ex + support(d, w, h))), R = rectAt(c, w, h);
        const k = cost(R, null, a.O) + ex * 0.35 + Math.abs(fr) * 6; if (!best || k < best.k) best = { k, c, R }; }
      a.lab = best.c; L.rects.push(best.R); });
    /* 线段长度：两侧、沿线段前后挪，优先写在图形外侧 */
    const lens = M.lengths.map(l => { const A = SP[l.a], B = SP[l.b], w = tw(l.text, SZ.len) + 4, h = SZ.len * 0.8, uu = geo.unit(geo.sub(B, A)), nv0 = [-uu[1], uu[0]]; let best = null;
      for (const side of [1, -1]){ const nv = geo.mul(nv0, side), outward = geo.dot(nv, geo.sub(geo.mid(A, B), cen)) >= 0 ? 0 : 4;
        for (const t of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74]) for (const gap of [4, 8, 13, 19]){
          const c = geo.add(geo.lerp(A, B, t), geo.mul(nv, gap + 2 + support(nv, w, h))), R = rectAt(c, w, h);
          const k = cost(R) + Math.abs(t - 0.5) * 14 + gap * 0.4 + outward; if (!best || k < best.k) best = { k, c, R }; } }
      L.rects.push(best.R); return { ...l, A, B, c: best.c }; });

    return { ...M, SP, circs, rights, angs, ticks, pars, ptLab, lens,
      fillPts: M.fills.map(f => ({ pts: f.list.map(n => SP[n]), color: f.color, list: f.list })),
      hlS: M.hl.map(h => ({ A: SP[h.a], B: SP[h.b], dashed: h.dashed, a: h.a, b: h.b })) };
  }
  let cacheK = null, cacheV = null;
  function build(P){
    let key; try { key = JSON.stringify(P); } catch (e) { key = null; }
    if (key && key === cacheK) return cacheV;
    const M = parse(P), v = M.err ? M : layout(M);
    cacheK = key; cacheV = v; return v;
  }

  /* 带根号横线的文字（长度、角度标注里可能出现 2√3） */
  function rich(g, x, y, s, o){
    s = String(s);
    if (!s.includes("√")) return T(g, x, y, fmtT(s), { size: o.size, fill: o.fill, opacity: o.opacity, anchor: "middle" });
    const gg = S(g, "g", { opacity: o.opacity }), size = o.size; let cur = 0; const bars = [];
    const put = txt => { if (!txt) return 0; const t = T(gg, cur, y, fmtT(txt), { size, fill: o.fill }); let w = tw(txt, size);
      try { const m = t.getComputedTextLength(); if (m > 0) w = m; } catch (e) {} cur += w; return w; };
    const parts = s.split("√"); put(parts[0]);
    for (const p of parts.slice(1)){ const m = p.match(/^(\([^)]*\)|[0-9.]+|[A-Za-z])([\s\S]*)$/), rad = m ? m[1].replace(/^\((.*)\)$/, "$1") : p, rest = m ? m[2] : "";
      put("√"); const x0 = cur - 1; put(rad); bars.push([x0, cur + 1]); put(rest); }
    bars.forEach(([a, b]) => { S(gg, "line", { x1: a, y1: y - size * 0.86, x2: b, y2: y - size * 0.86, stroke: "bg", "stroke-width": 5, "stroke-linecap": "round" });
      S(gg, "line", { x1: a, y1: y - size * 0.86, x2: b, y2: y - size * 0.86, stroke: o.fill || "ink", "stroke-width": Math.max(1.4, size / 13) }); });
    gg.setAttribute("transform", `translate(${(x - cur / 2).toFixed(1)},0)`);
    return gg;
  }

  /* ---------- 讲解文字 ---------- */
  const plain = h => h.replace(/<[^>]+>/g, "");
  function listH(items, budget){ const out = []; let n = 0;
    for (const it of items){ const l = plain(it).length + 1; if (out.length && n + l > budget) return out.join("，") + " 等"; out.push(it); n += l; }
    return out.join("，"); }
  const circH = c => `⊙${nH(c.name)}`;
  const angH = a => `∠${nH(a.from)}${nH(a.at)}${nH(a.to)}`;
  function condItems(B){
    const it = [];
    if (B.rights.length) it.push(B.rights.map(r => `∠${r.names.map(nH).join("")}`).join(" = ") + " = 90°");
    B.parallel.forEach(g => it.push(g.map(l => lnH(l[0], l[1])).join(" ∥ ")));
    B.equal.forEach(g => it.push(g.map(l => lnH(l[0], l[1])).join(" = ")));
    const groups = {};
    B.angs.forEach(a => { if (a.label){ const m = a.label.match(/^∠?(\d+)$/); it.push(m ? `${angH(a)}（∠${m[1]}）` : `${angH(a)} = ${fmtH(a.label)}`); }
      else (groups[a.arcs + a.color] = groups[a.arcs + a.color] || []).push(a); });
    Object.values(groups).forEach(g => it.push(g.length > 1 ? g.map(angH).join(" = ") : angH(g[0])));
    B.lens.forEach(l => it.push(`${lnH(l.a, l.b)} = ${fmtH(l.text)}`));
    return it;
  }
  const polyName = l => (l.length === 3 ? "△" : l.length === 4 ? "四边形 " : "多边形 ") + l.map(nH).join("");

  return {
    id: "math-plot-geometry", subject: "数学", module: "通用画图", title: "通用几何图形",
    desc: "给任意几何题配图：按坐标画点、线段、虚线辅助线和圆，标角、直角、等长、平行、线段长度，可涂色、可加粗强调。题目带几何图形时选它（函数图象用 math-plot-functions）。",
    kps: ["几何题配图（三角形、四边形、圆）", "辅助线的画法", "角、直角、等长、平行的标记", "已知条件在图上的标注"],
    params: [
      { key: "points", label: "点", type: "json", desc: "对象，点名 → 数学坐标 [x, y]（y 向上），2~12 个。点名是一个大写字母，可带撇或数字下标，如 \"A\"、\"B'\"、\"O1\"。坐标要按题目真实比例给（直角就是直角，相等就是相等），如 {\"A\": [0, 4], \"B\": [-3, 0], \"C\": [3, 0], \"D\": [0, 0]}" },
      { key: "segments", label: "实线", type: "json", optional: true, desc: "数组，每项两个点名，如 [\"AB\", \"BC\", \"CA\"]。多边形要把每条边都写出来" },
      { key: "dashed", label: "虚线（辅助线）", type: "json", optional: true, desc: "数组，写法同 segments，如 [\"AD\"]" },
      { key: "circles", label: "圆", type: "json", optional: true, desc: "数组，最多 4 个。每项 {\"center\": \"O\", \"through\": \"A\"}（圆心 O、过点 A）或 {\"center\": \"O\", \"r\": 2}（半径，与坐标同单位）；虚线圆加 \"dashed\": true" },
      { key: "angles", label: "角", type: "json", optional: true, desc: "数组，最多 10 个。每项 {\"at\": \"B\", \"from\": \"A\", \"to\": \"C\"} 表示 ∠ABC（at 是顶点，标小于 180° 的一侧），可加 \"label\": \"60°\" / \"α\" / \"1\"，\"arcs\": 2（弧的道数，相等的角写同样的道数），\"color\": \"key\"|\"main\"|\"ok\"|\"alt\"。写度数时必须和坐标一致" },
      { key: "rightAngles", label: "直角", type: "json", optional: true, desc: "数组，每项三个点名、中间是顶点，如 [\"ADB\"] 表示 ∠ADB = 90°（坐标必须真的垂直）" },
      { key: "equal", label: "等长", type: "json", optional: true, desc: "数组，每组是相等的几条线段，如 [[\"AB\", \"AC\"], [\"BD\", \"DC\"]]；第 1 组画 1 道短线，第 2 组 2 道……最多 4 组。线段要画出来（可以是某条线段的一部分）" },
      { key: "parallel", label: "平行", type: "json", optional: true, desc: "数组，每组是互相平行的线段，如 [[\"AB\", \"DC\"], [\"AD\", \"BC\"]]；第 1 组 1 个箭头，第 2 组 2 个……最多 3 组" },
      { key: "lengths", label: "长度", type: "json", optional: true, desc: "数组，每项 {\"seg\": \"AB\", \"text\": \"5\"}，text 可以是 \"5\"、\"x\"、\"2√3\"、\"6 cm\"。写数时各条要和坐标成比例" },
      { key: "fills", label: "涂色", type: "json", optional: true, desc: "数组，最多 4 个。每项 {\"poly\": \"ABC\"}（按顺序连成多边形），可加 \"color\": \"mainS\"|\"okS\"|\"altS\"|\"keyS\"" },
      { key: "highlight", label: "强调", type: "json", optional: true, desc: "数组，要加粗强调的线段，如 [\"AD\"]（没写在 segments 里的会当实线补上）" },
      { key: "title", label: "标题", type: "json", optional: true, desc: "字符串，左上角标题，不超过 16 个字，如 \"等腰三角形 ABC\"" } ],
    presets: [
      { name: "等腰三角形带高", p: { title: "等腰三角形底边上的高", points: { A: [0, 4], B: [-3, 0], C: [3, 0], D: [0, 0] }, segments: ["AB", "AC", "BC"], dashed: ["AD"],
        rightAngles: ["ADB"], equal: [["AB", "AC"], ["BD", "DC"]], angles: [{ at: "B", from: "A", to: "C" }, { at: "C", from: "A", to: "B" }], lengths: [{ seg: "AB", text: "5" }, { seg: "BC", text: "6" }], highlight: ["AD"] } },
      { name: "圆内接三角形", p: { title: "圆周角与圆心角", points: { O: [0, 0], A: [-0.521, 2.954], B: [-2.598, -1.5], C: [2.598, -1.5] }, circles: [{ center: "O", through: "A" }],
        segments: ["AB", "BC", "CA"], dashed: ["OB", "OC"], angles: [{ at: "A", from: "B", to: "C", label: "60°" }, { at: "O", from: "B", to: "C", label: "120°", color: "main" }] } },
      { name: "平行四边形带对角线", p: { title: "平行四边形 ABCD", points: { A: [0, 0], B: [5, 0], C: [7, 3], D: [2, 3], O: [3.5, 1.5] }, segments: ["AB", "BC", "CD", "DA", "AC", "BD"],
        parallel: [["AB", "DC"], ["AD", "BC"]], equal: [["AO", "OC"], ["BO", "OD"]], fills: [{ poly: "AOD", color: "mainS" }] } },
      { name: "直角梯形", p: { title: "直角梯形 ABCD", points: { A: [0, 3], B: [0, 0], C: [6, 0], D: [3, 3], E: [3, 0] }, segments: ["AB", "BC", "CD", "DA"], dashed: ["DE"],
        rightAngles: ["ABC", "BAD", "DEC"], parallel: [["AD", "BC"]], angles: [{ at: "C", from: "D", to: "B", label: "45°" }], lengths: [{ seg: "AD", text: "3" }, { seg: "BC", text: "6" }, { seg: "AB", text: "3" }] } },
      { name: "两圆相交", p: { title: "两圆相交与公共弦", points: { O1: [0, 0], O2: [4, 0], A: [2.344, 1.873], B: [2.344, -1.873], M: [2.344, 0] }, circles: [{ center: "O1", r: 3 }, { center: "O2", r: 2.5 }],
        segments: ["AB", "O1O2"], dashed: ["O1A", "O2A"], rightAngles: ["AMO2"], equal: [["AM", "MB"]] } },
      { name: "三角形中位线", p: { title: "三角形的中位线", points: { A: [1, 4], B: [0, 0], C: [5, 0], D: [0.5, 2], E: [3, 2] }, segments: ["AB", "AC", "BC", "DE"],
        parallel: [["DE", "BC"]], equal: [["AD", "DB"], ["AE", "EC"]], angles: [{ at: "D", from: "E", to: "A" }, { at: "B", from: "C", to: "A" }], lengths: [{ seg: "BC", text: "6" }, { seg: "DE", text: "3" }], highlight: ["DE"] } },
      { name: "填错的例子（引用了不存在的点）", bad: true, p: { points: { A: [0, 4], B: [-3, 0], C: [3, 0] }, segments: ["AB", "AC", "BC", "AE"] } },
      { name: "填错的例子（标的直角不是直角）", bad: true, p: { points: { A: [1, 4], B: [-3, 0], C: [3, 0], D: [0, 0] }, segments: ["AB", "AC", "BC"], dashed: ["AD"], rightAngles: ["ADB"] } } ],
    validate(P){ const r = parse(P); return r.err || null; },
    stepNames: ["描点", "连线画圆", "作辅助线", "标注条件", "完整图"],
    dur: [1500, 1900, 1400, 2300, 1400],
    caption(P, s){
      const B = build(P); if (B.err) return `<b>参数有问题，没有画图。</b>${B.err}`;
      switch (s){
        case 0: return `先描出图中的 ${B.order.length} 个点：${B.order.map(nH).join("、")}。`;
        case 1: { const segs = B.solid.map(l => lnH(l[0], l[1])), cs = B.circles.filter(c => !c.dashed).map(c => c.through ? `过点 ${nH(c.through)} 的 ${circH({ name: c.c })}` : `半径为 ${num(c.r)} 的 ${circH({ name: c.c })}`);
          const sh = segs.length > 6 ? segs.slice(0, 5).join("、") + ` 等 ${segs.length} 条线段` : segs.join("、");
          return (segs.length ? `连接 ${sh}` : "") + (segs.length && cs.length ? "，" : "") + (cs.length ? `画出${cs.join("、")}` : "") + (segs.length && !cs.length ? "，图形的主体就画好了。" : "。"); }
        case 2: { const ds = B.dashed.map(l => lnH(l[0], l[1])), cs = B.circles.filter(c => c.dashed).map(c => circH({ name: c.c }));
          if (!ds.length && !cs.length) return `这个图不需要辅助线，主体图形已经完整。`;
          return `作辅助线（虚线）：${[...ds.slice(0, 6), ...cs].join("、")}${ds.length > 6 ? " 等" : ""}。`; }
        case 3: { const it = condItems(B); return it.length ? `标出已知条件：${listH(it, 56)}。` : `这个图没有要标的角、直角、等长、平行或长度。`; }
        default: { const parts = [];
          if (B.fills.length) { const fl = B.fills.map(f => polyName(f.list)).join("、"); parts.push(`涂色部分是${fl[0] === "△" ? " " : ""}${fl}`); }
          if (B.hl.length) parts.push(`加粗强调的是 ${B.hl.map(h => lnH(h.a, h.b)).join("、")}`);
          return parts.length ? `完整的题图：${parts.join("，")}。` : `图形和条件都画好了，这就是完整的题图。`; }
      }
    },
    draw(g, P, s, k){
      const B = build(P); if (B.err){ JY.errorCard(g, B.err); return; }
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4);
      if (B.title) T(g, 24, 38, fmtT(B.title), { size: 27, fill: "main", weight: 600, halo: false });
      const seq = (t, i, n, lo = 0, hi = 1) => { const span = hi - lo, st = lo + span * 0.8 * i / Math.max(1, n); return sub(t, st, st + span * 0.2 + span * 0.8 / Math.max(1, n)); };

      // 涂色（第 5 步，垫在最底下）
      if (a4 > 0) B.fillPts.forEach((f, i) => poly(g, f.pts, { fill: f.color, stroke: "none", opacity: sub(a4, 0.1 * i, 0.5 + 0.1 * i) }));
      // 角的扇形底色（第 4 步）
      const angT = i => seq(a3, i, B.angs.length, 0, 0.45);
      if (a3 > 0) B.angs.forEach((a, i) => { const t = angT(i); if (t <= 0 || a.isRight) return;
        const A0 = a.a0 * 180 / Math.PI, A1 = (a.a0 + a.d * t) * 180 / Math.PI;
        arc(g, a.O, a.r, A0, A1, { color: "none", fill: a.color + "S", sector: true, fillOpacity: 0.9 }); });
      // 第 2 步：实线与圆
      const c1 = s === 1 ? "main" : "ink", nC = B.circs.filter(c => !c.dashed).length, nS = B.solid.length;
      const segHi = nC ? (nS ? 0.62 : 0) : 1, cirLo = nS ? 0.55 : 0;
      if (a1 > 0){
        B.circs.filter(c => !c.dashed).forEach((c, i) => circle(g, c.c, c.r, { stroke: c1, start: -90, progress: ease(seq(a1, i, nC, cirLo, 1)) }));
        B.solid.forEach((l, i) => seg(g, B.SP[l[0]], B.SP[l[1]], { color: c1, progress: ease(seq(a1, i, nS, 0, segHi)) }));
      }
      // 第 3 步：辅助线（灰色虚线）
      if (a2 > 0){
        const nD = B.dashed.length + B.circs.filter(c => c.dashed).length;
        const w2 = s === 2 ? 2.8 : 2.2;
        B.dashed.forEach((l, i) => seg(g, B.SP[l[0]], B.SP[l[1]], { color: "aux", width: w2, dash: true, progress: ease(seq(a2, i, nD)) }));
        B.circs.filter(c => c.dashed).forEach((c, i) => circle(g, c.c, c.r, { stroke: "aux", width: w2, dash: true, start: -90, progress: ease(seq(a2, B.dashed.length + i, nD)) }));
      }
      // 第 5 步：强调的线段
      if (a4 > 0) B.hlS.forEach((h, i) => seg(g, h.A, h.B, { color: "key", width: 3.8, dash: h.dashed ? "9 7" : null, progress: ease(seq(a4, i, B.hlS.length, 0.15, 0.8)) }));
      // 第 4 步：角、直角、等长、平行、长度
      const c3 = s === 3 ? "main" : "ink";
      if (a3 > 0){
        B.angs.forEach((a, i) => { const t = angT(i); if (t <= 0 || a.isRight) return; const A0 = a.a0 * 180 / Math.PI, A1 = (a.a0 + a.d * t) * 180 / Math.PI;
          for (let j = 0; j < a.arcs; j++) arc(g, a.O, a.r + j * 5, A0, A1, { color: a.color, width: s === 3 ? 2.8 : 2.2 }); });
        const tr = sub(a3, 0.3, 0.6);
        if (tr > 0) B.rights.forEach(r => poly(g, r.pts, { close: false, stroke: c3, width: 2, opacity: tr }));
        const tm = sub(a3, 0.45, 0.8);
        if (tm > 0){
          B.ticks.forEach(ls => ls.forEach(([p, q]) => seg(g, p, q, { color: c3, width: 2.2, opacity: tm })));
          B.pars.forEach(ls => ls.forEach(pl => poly(g, pl, { close: false, stroke: c3, width: 2.2, opacity: tm })));
        }
      }
      // 第 1 步：点（压在线上面）
      B.order.forEach((n, i) => { const t = seq(a0, i, B.order.length); if (t > 0) dot(g, B.SP[n], { r: 4.2 * easeOut(t) }); });
      if (s === 0) B.order.forEach((n, i) => pulse(g, B.SP[n], seq(a0, i, B.order.length), "main", 6));
      // 文字最后画
      B.order.forEach((n, i) => { const t = sub(seq(a0, i, B.order.length), 0.3, 1); if (t <= 0) return; const c = B.ptLab[n].c;
        T(g, c[0], c[1] + SZ.pt * 0.35, nT(n), { size: SZ.pt, anchor: "middle", opacity: t }); });
      if (a3 > 0){
        B.angs.forEach((a, i) => { if (!a.lab) return; const t = sub(angT(i), 0.5, 1); if (t > 0) rich(g, a.lab[0], a.lab[1] + SZ.ang * 0.35, a.label, { size: SZ.ang, fill: a.color, opacity: t }); });
        const tl = sub(a3, 0.65, 1);
        if (tl > 0) B.lens.forEach(l => rich(g, l.c[0], l.c[1] + SZ.len * 0.35, l.text, { size: SZ.len, fill: c3, opacity: tl }));
      }
    }
  };
})());
