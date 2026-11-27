/* 通用实验装置图 —— 把若干个装置从左到右用导管连起来，画气体流向、标作用和规范要点 */
JY.register((() => {
  const { S, T, ease, clamp, lerp, vis, sub, poly, seg, pulse } = JY;
  const BASE = 392, GAP = 46, LEFT = 24, RIGHT = 936, SKY = 64, SMAX = 1.45;

  /* ---------- 文字小工具 ---------- */
  const fml = s => String(s).replace(/_\{/g, "\u0001").replace(/([A-Za-z)\]])(\d+)/g, "$1_{$2}").replace(/\u0001/g, "_{");
  const H = s => fml(s).replace(/_\{([^}]*)\}/g, "<sub>$1</sub>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>");
  const plain = s => String(s).replace(/_\{([^}]*)\}/g, "$1").replace(/\^\{([^}]*)\}/g, "$1");
  const cw = (ch, size) => /[　-鿿＀-￯]/.test(ch) ? size : size * 0.56;
  /* 按宽度折行（_{..} 跟着前一个字走） */
  function wrap(s, maxW, size){
    const toks = []; const re = /_\{[^}]*\}|\^\{[^}]*\}|./g; let m;
    while ((m = re.exec(s))){ const t = m[0]; if (t.length > 1 && toks.length) toks[toks.length - 1] += t; else toks.push(t); }
    const W = t => [...plain(t)].reduce((a, ch) => a + cw(ch, size) * (t.length > 1 && /[_^]/.test(t) ? 0.85 : 1), 0);
    const lines = []; let cur = [];
    toks.forEach(t => {
      const w = cur.reduce((a, x) => a + W(x), 0) + W(t);
      if (w > maxW && cur.length && !/^[）)，。、；：！？]/.test(t)){
        let cut = -1; for (let j = cur.length - 1; j >= Math.ceil(cur.length * 0.4); j--) if (/^[，；、]/.test(cur[j])){ cut = j; break; }
        if (cut >= 0){ lines.push(cur.slice(0, cut + 1).join("")); cur = cur.slice(cut + 1); }
        else { lines.push(cur.join("")); cur = []; }
      }
      if (!(cur.length === 0 && t === " ")) cur.push(t); });
    if (cur.length) lines.push(cur.join(""));
    return lines.map(l => l.replace(/[，、；]$/, "").trim());
  }
  /* 折行后不超过 maxLines 行：先按 17 号排，排不下再缩到 15 号 */
  function block(s, maxW, maxLines){
    let best = null;
    for (const size of [17, 16, 15]){ const n = wrap(s, maxW, size).length; if (!best || n < best.n) best = { n, size }; }
    const size = best.size, n = best.n;
    let lo = maxW * 0.35, hi = maxW; for (let i = 0; i < 14; i++){ const m = (lo + hi) / 2; if (wrap(s, m, size).length <= n) hi = m; else lo = m; }
    return { lines: wrap(s, hi + 0.5, size), size };
  }

  /* ---------- 装置库 ---------- */
  const NAME = { "tube-heat": "试管（加热固体）", "flask-funnel": "锥形瓶和长颈漏斗", "flask-sep": "锥形瓶和分液漏斗", wash: "洗气瓶", "dry-tube": "球形干燥管",
    "u-tube": "U 形管", "hard-tube": "硬质玻璃管", "collect-up": "向上排空气法", "collect-down": "向下排空气法", "collect-water": "排水法",
    "beaker-absorb": "烧杯（吸收尾气）", "burn-tail": "尾气点燃", balloon: "气球收集尾气" };
  const KINDS = Object.keys(NAME);
  const GEN = ["tube-heat", "flask-funnel", "flask-sep"], END = ["collect-up", "collect-down", "collect-water", "beaker-absorb", "burn-tail", "balloon"];
  const reducing = g => /CO(?![_\d{]|₂)|一氧化碳|H_?\{?2\}?(?!O)|H2(?!O)|氢气/.test(g || "");

  /* 由装置里的药品推出作用、现象和颜色（只认课本常见试剂，认不出就用装置的通用说法） */
  function chemOf(c){
    c = String(c || "");
    if (/浓硫酸/.test(c)) return { note: "吸收水蒸气（干燥）" };
    if (/石灰水|Ca\(OH\)/.test(c)) return { note: "检验二氧化碳", key: "变浑浊：有 CO_{2}" };
    if (/硝酸银|AgNO/.test(c)) return { note: "检验氯化氢", key: "白色沉淀：有 HCl" };
    if (/碳酸氢钠|NaHCO/.test(c)) return { note: "除去氯化氢气体" };
    if (/氢氧化钠|NaOH/.test(c)) return { note: "吸收 CO_{2} 等酸性气体" };
    if (/硫酸铜|CuSO/.test(c)) return { note: "检验水蒸气", key: "白色变蓝：有水", col: "bg" };
    if (/碱石灰/.test(c)) return { note: "吸收水蒸气和 CO_{2}" };
    if (/氯化钙|CaCl/.test(c)) return { note: "吸收水蒸气（干燥）" };
    if (/氧化铁|Fe_?\{?2\}?O_?\{?3|Fe2O3/.test(c)) return { note: "还原氧化铁", key: "红棕色粉末变黑", col: "#A0462D", hot: true };
    if (/四氧化三铁|Fe_?\{?3\}?O_?\{?4|Fe3O4/.test(c)) return { note: "还原四氧化三铁", col: "#2B2B2B", hot: true };
    if (/氧化铜|CuO/.test(c)) return { note: "还原氧化铜", key: "黑色粉末变红", col: "#2B2B2B", hot: /碳|木炭/.test(c) };
    if (/铜/.test(c)) return { note: "铜与氧气反应", key: "红色粉末变黑", col: "#C0612B" };
    if (/高锰酸钾|KMnO/.test(c)) return { col: "#5B2C6F", cotton: true };
    return {};
  }

  /* 每种装置：宽 w、进气口 inP / 出气口 outP（d 是导管接进来或接出去的方向）、要点标记位置 keyPt、画法 draw。
   * 模型坐标：x 向右，y 向上为负，桌面 y = 0。 */
  function unitGeo(u, gas){
    const ch = chemOf(u.content), k = u.kind;
    let G;
    if (k === "tube-heat"){
      const L = 160, r = 12, th = 7 * Math.PI / 180, dir = [Math.cos(th), Math.sin(th)], B = [30, -103.9], M = [B[0] + L * dir[0], B[1] + L * dir[1]];
      const at = t => [B[0] + L * t * dir[0], B[1] + L * t * dir[1]], Q = [M[0] + 14 * dir[0], M[1] + 14 * dir[1]];
      G = { w: 214, top: -140, outP: { x: Q[0] + 10, y: Q[1], d: "right" }, keyPt: M,
        draw(g, D){
          const lampX = at(0.3)[0], C = at(2 / 3);
          D.rect(g, C[0] - 34, -7, 74, 7, "shade");                                  // 铁架台底座
          D.line(g, [[C[0] + 14, -7], [C[0] + 14, C[1] - 34]], { width: 4, color: "aux" });
          D.line(g, [[C[0] + 14, C[1]], [C[0], C[1]]], { width: 4, color: "aux" });
          D.lamp(g, lampX);
          D.testTube(g, B, M, r, dir);
          D.solidIn(g, B, dir, r, 0.05, 0.42, ch.col || "obj");
          if (ch.cotton) D.cotton(g, at(0.86), r);
          D.stopper(g, at(0.93), at(1.03), r + 2, dir);
          D.tube(g, [at(0.95), Q, [Q[0] + 10, Q[1]]]);
          D.clamp(g, C, dir, r);
        } };
    }
    else if (k === "flask-funnel" || k === "flask-sep"){
      const sep = k === "flask-sep";
      G = { w: 150, top: -272, outP: { x: 84, y: -172, d: "up" }, keyPt: sep ? [67, -186] : [67, -16],
        draw(g, D){
          D.flask(g, 75, ch);
          if (sep){
            D.tube(g, [[67, -122], [67, -204]]);
            D.sepFunnel(g, 67, -204);
          } else {
            D.tube(g, [[67, -16], [67, -214]]);
            D.funnelBowl(g, 67, -214);
          }
          D.stopper(g, [75, -148], [75, -128], 22, [0, 1], 2);
          D.tube(g, [[84, -124], [84, -172]]);
        } };
    }
    else if (k === "wash"){
      G = { w: 110, top: -172, inP: { x: 42, y: -172, d: "up" }, outP: { x: 68, y: -172, d: "up" }, keyPt: [42, -14],
        draw(g, D, st){
          D.bottle(g, 55, 43, 112, { level: -60, liquid: true });
          D.tube(g, [[42, -172], [42, -12]]);
          D.tube(g, [[68, -172], [68, -120]]);
          D.stopper(g, [55, -146], [55, -126], 25, [0, 1], 2);
          if (st.flow > 0) D.bubbles(g, 42, -12, -60, st.flow, 5);
        } };
    }
    else if (k === "dry-tube"){
      const y = -100;
      G = { w: 150, top: -140, inP: { x: 0, y, d: "left" }, outP: { x: 142, y, d: "right" }, keyPt: [26, y],
        draw(g, D){
          D.line(g, [[70, -6], [70, y + 36]], { width: 4, color: "aux" }); D.rect(g, 44, -7, 52, 7, "shade");
          D.dryTube(g, y, ch);
          D.tube(g, [[0, y], [34, y]]);
        } };
    }
    else if (k === "u-tube"){
      G = { w: 110, top: -170, inP: { x: 30, y: -170, d: "up" }, outP: { x: 80, y: -170, d: "up" }, keyPt: [55, -18],
        draw(g, D){
          D.rect(g, 30, -8, 50, 8, "shade");
          D.uTube(g, ch);
          D.tube(g, [[30, -170], [30, -122]]); D.tube(g, [[80, -170], [80, -122]]);
          D.stopper(g, [30, -138], [30, -122], 13, [0, 1], 1); D.stopper(g, [80, -138], [80, -122], 13, [0, 1], 1);
        } };
    }
    else if (k === "hard-tube"){
      const hot = !!ch.hot, yc = hot ? -123 : -97;
      G = { w: 240, top: yc - 45, inP: { x: 0, y: yc, d: "left" }, outP: { x: 240, y: yc, d: "right" }, keyPt: [120, yc], hot,
        draw(g, D){
          D.line(g, [[44, -7], [44, yc - 30]], { width: 4, color: "aux" }); D.rect(g, 20, -7, 60, 7, "shade");
          if (hot) D.burner(g, 120); else D.lamp(g, 120);
          D.hardTube(g, yc, ch);
          D.tube(g, [[0, yc], [34, yc]]); D.tube(g, [[206, yc], [240, yc]]);
          D.clamp(g, [44, yc], [1, 0], 13);
        } };
    }
    else if (k === "collect-up"){
      G = { w: 96, top: -172, inP: { x: 37, y: -172, d: "up" }, keyPt: [37, -10],
        draw(g, D, st){
          D.bottle(g, 48, 34, 110, {});
          D.tube(g, [[37, -172], [37, -8]]);
          D.rect(g, 43, -136, 48, 4, "soft", { stroke: "ink", width: 1.6 });       // 玻璃片
        } };
    }
    else if (k === "collect-down"){
      G = { w: 116, top: -170, inP: { x: 0, y: -20, d: "left" }, keyPt: [58, -160],
        draw(g, D){
          D.rect(g, 70, -7, 44, 7, "shade"); D.line(g, [[104, -7], [104, -150]], { width: 4, color: "aux" }); D.line(g, [[104, -120], [88, -120]], { width: 4, color: "aux" });
          D.bottleDown(g, 58, 34, -44, 118);
          D.tube(g, [[0, -20], [58, -20], [58, -158]]);
        } };
    }
    else if (k === "collect-water"){
      G = { w: 200, top: -152, inP: { x: 0, y: -86, d: "left" }, keyPt: [130, -22],
        draw(g, D, st){
          D.trough(g);
          D.bottleWater(g, 130, st.flow);
          D.tube(g, [[0, -86], [24, -86], [24, -10], [130, -10], [130, -20]]);
          if (st.flow > 0) D.bubbles(g, 130, -22, -150 + 128 * (1 - 0.6 * st.flow), st.flow, 4);
        } };
    }
    else if (k === "beaker-absorb"){
      const fun = !!u.funnel;
      G = { w: 112, top: -160, inP: { x: 56, y: -160, d: "up" }, keyPt: fun ? [56, -52] : [56, -22],
        draw(g, D){
          D.beaker(g, 56);
          if (fun){ D.tube(g, [[56, -160], [56, -86]]); D.funnelDown(g, 56, -86, -52); }
          else D.tube(g, [[56, -160], [56, -20]]);
        } };
    }
    else if (k === "burn-tail"){
      G = { w: 100, top: -166, inP: { x: 0, y: -96, d: "left" }, keyPt: [52, -146],
        draw(g, D, st){
          D.tube(g, [[0, -96], [52, -96], [52, -122]]);
          D.nozzle(g, 52, -122);
          D.flame(g, 52, -128, 34, 1, "main");
        } };
    }
    else { // balloon
      G = { w: 92, top: -196, inP: { x: 0, y: -96, d: "left" }, keyPt: [46, -170],
        draw(g, D, st){
          D.tube(g, [[0, -96], [46, -96], [46, -128]]);
          D.balloon(g, 46, -128, 0.5 + 0.5 * st.flow);
        } };
    }
    G.kind = k; G.ch = ch;
    return G;
  }

  /* 两个口之间走直角导管 */
  function route(a, b){
    if (a.d === "up" && b.d === "up"){ const Y = Math.min(a.y, b.y) - 24; return [[a.x, a.y], [a.x, Y], [b.x, Y], [b.x, b.y]]; }
    if (a.d === "right" && b.d === "up"){
      if (a.y <= b.y - 12) return [[a.x, a.y], [b.x, a.y], [b.x, b.y]];
      const Y = b.y - 24, x1 = a.x + 16; return [[a.x, a.y], [x1, a.y], [x1, Y], [b.x, Y], [b.x, b.y]]; }
    if (a.d === "up" && b.d === "left"){
      const xb = b.x - 16;
      if (b.y < a.y - 8) return [[a.x, a.y], [a.x, b.y], [b.x, b.y]];
      const Y = a.y - 24; return [[a.x, a.y], [a.x, Y], [xb, Y], [xb, b.y], [b.x, b.y]]; }
    if (Math.abs(a.y - b.y) < 0.5) return [[a.x, a.y], [b.x, b.y]];
    const mx = (a.x + b.x) / 2; return [[a.x, a.y], [mx, a.y], [mx, b.y], [b.x, b.y]];
  }
  const tlen = t => { try { return t.getComputedTextLength(); } catch (e){ return 0; } };
  const plen = pts => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
  function partial(pts, t){
    if (t >= 1) return pts; const L = plen(pts) * t; let acc = 0; const out = [pts[0]];
    for (let i = 1; i < pts.length; i++){ const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (acc + l >= L){ const f = (L - acc) / (l || 1); out.push([lerp(a[0], b[0], f), lerp(a[1], b[1], f)]); return out; }
      acc += l; out.push(b); }
    return out;
  }

  /* ---------- 参数检查与布局 ---------- */
  const UKEYS = ["kind", "label", "content", "note", "funnel"];
  function problem(P){
    for (const k of Object.keys(P)) if (!["units", "gas", "title"].includes(k)) return `不认识的参数“${k}”。可用的参数：units、gas、title。`;
    const U = P.units;
    if (!Array.isArray(U) || U.length < 2 || U.length > 6) return `units 必须是 2~6 个装置组成的数组，每项如 { "kind": "wash", "content": "浓硫酸" }。`;
    for (let i = 0; i < U.length; i++){
      const u = U[i], n = `第 ${i + 1} 个装置`;
      if (!u || typeof u !== "object" || Array.isArray(u)) return `${n}必须是对象，如 { "kind": "wash", "content": "浓硫酸" }。`;
      for (const k of Object.keys(u)) if (!UKEYS.includes(k)) return `${n}里有不认识的字段“${k}”。只能有：kind、label、content、note、funnel。`;
      if (!KINDS.includes(u.kind)) return `${n}的 kind “${u.kind}”不在装置库里。可用：${KINDS.join("、")}。`;
      for (const [f, max] of [["label", 6], ["content", 14], ["note", 24]]) if (u[f] != null && (typeof u[f] !== "string" || !plain(u[f]).trim() || plain(u[f]).length > max)) return `${n}的 ${f} 必须是不超过 ${max} 个字的文字。`;
      if (u.funnel != null && typeof u.funnel !== "boolean") return `${n}的 funnel 只能是 true 或 false。`;
      if (u.funnel != null && u.kind !== "beaker-absorb") return `${n}：funnel（倒扣漏斗）只能用在 beaker-absorb 上。`;
      if (GEN.includes(u.kind) && i > 0) return `${n}是发生装置（${NAME[u.kind]}），只能放在第一个。`;
      if (END.includes(u.kind) && i < U.length - 1) return `${n}（${NAME[u.kind]}）后面不能再接装置，只能放在最后一个。`;
    }
    if (P.gas != null && (typeof P.gas !== "string" || !P.gas.trim() || plain(P.gas).length > 10)) return `gas 是气体名称，不超过 10 个字，如 "CO2"、"氧气"。`;
    if (P.title != null && (typeof P.title !== "string" || plain(P.title).length > 24)) return `title 是标题文字，不超过 24 个字。`;
    const L = layout(P);
    if (L.s < 0.55) return `这 ${U.length} 个装置太宽，一行画不下。请减少装置，或把同类装置合并。`;
    return null;
  }

  function layout(P){
    const U = P.units, geos = U.map(u => unitGeo(u, P.gas)), first = geos[0], last = geos[geos.length - 1];
    const inlet = !GEN.includes(U[0].kind), outlet = !END.includes(U[U.length - 1].kind);
    const padL = inlet ? 78 : 0, padR = outlet ? 46 : 0;
    const tot = geos.reduce((s, g) => s + g.w, 0) + GAP * (geos.length - 1) + padL + padR;
    let hi = Math.min(...geos.map(g => g.top));
    for (let i = 0; i + 1 < geos.length; i++){ const r = route(geos[i].outP, { ...geos[i + 1].inP, x: geos[i + 1].inP.x + geos[i].w + GAP }); hi = Math.min(hi, ...r.map(p => p[1] - (i === 0 && P.gas ? 54 : 24))); }
    if (inlet) hi = Math.min(hi, (first.inP.d === "up" ? first.inP.y - 24 : first.inP.y) - (P.gas ? 54 : 24));
    const s = Math.min(SMAX, (RIGHT - LEFT) / tot, (BASE - SKY) / -hi), x0 = LEFT + ((RIGHT - LEFT) - tot * s) / 2 + padL * s;
    let x = x0; const X = geos.map(g => { const v = x; x += (g.w + GAP) * s; return v; });
    const toS = (i, p) => [X[i] + p[0] * s, BASE + p[1] * s];
    const routes = [];
    for (let i = 0; i + 1 < geos.length; i++){
      const a = geos[i].outP, b = geos[i + 1].inP, m = (X[i + 1] - X[i]) / s;
      routes.push(route(a, { ...b, x: b.x + m }).map(p => toS(i, p)));
    }
    let inR = null, outR = null;
    if (inlet){ const b = first.inP; inR = (b.d === "up" ? [[-padL + 4, b.y - 24], [b.x, b.y - 24], [b.x, b.y]] : [[-padL + 4, b.y], [b.x, b.y]]).map(p => toS(0, p)); }
    if (outlet){ const a = last.outP; outR = (a.d === "up" ? [[a.x, a.y], [a.x, a.y - 24], [a.x + padR + last.w - a.x - 8, a.y - 24]] : [[a.x, a.y], [last.w + padR - 6, a.y]]).map(p => toS(geos.length - 1, p)); }
    return { geos, X, s, routes, inR, outR, toS, inlet, outlet };
  }

  /* ---------- 画法（模型坐标 → 舞台） ---------- */
  function painter(X0, s, op){
    const P = (x, y) => [X0 + x * s, BASE + y * s], PP = pts => pts.map(p => P(p[0], p[1]));
    const tw = Math.max(5.5, 8.5 * s), tin = Math.max(2.4, 4 * s), lw = 2.4;
    const D = {
      line(g, pts, o = {}){ poly(g, PP(pts), { close: false, stroke: o.color || "ink", width: o.width || lw, opacity: op, dash: o.dash }); },
      rect(g, x, y, w, h, fill, o = {}){ const a = P(x, y); S(g, "rect", { x: a[0], y: a[1], width: w * s, height: h * s, rx: 2, fill, stroke: o.stroke || "ink", "stroke-width": o.width || 1.6, opacity: op }); },
      shape(g, pts, fill, o = {}){ poly(g, PP(pts), { fill, stroke: o.stroke === undefined ? "ink" : o.stroke, width: o.width || lw, opacity: op, close: o.close }); },
      path(g, d, fill, o = {}){ S(g, "path", { d, fill, stroke: o.stroke === undefined ? "ink" : o.stroke, "stroke-width": o.width || lw, "stroke-linejoin": "round", opacity: op }); },
      tube(g, pts){ const q = PP(pts); poly(g, q, { close: false, stroke: "ink", width: tw, opacity: op }); poly(g, q, { close: false, stroke: "bg", width: tin, opacity: op }); },
      /* 塞子：从 a 到 b（沿轴），半宽 hw，taper 让上口略宽 */
      stopper(g, a, b, hw, dir, taper = 0){ const n = [-dir[1], dir[0]];
        const pts = [[a[0] + n[0] * (hw + taper), a[1] + n[1] * (hw + taper)], [b[0] + n[0] * hw, b[1] + n[1] * hw], [b[0] - n[0] * hw, b[1] - n[1] * hw], [a[0] - n[0] * (hw + taper), a[1] - n[1] * (hw + taper)]];
        poly(g, PP(pts), { fill: "shade", stroke: "ink", width: 1.8, opacity: op }); },
      flame(g, cx, yb, h, o = 1, col = "key"){
        const a = P(cx, yb), t = P(cx, yb - h), w = 10 * s;
        S(g, "path", { d: `M${a[0]} ${a[1]} C${a[0] + w * 1.3} ${a[1] - h * s * 0.15} ${a[0] + w} ${a[1] - h * s * 0.62} ${t[0]} ${t[1]} C${a[0] - w} ${a[1] - h * s * 0.62} ${a[0] - w * 1.3} ${a[1] - h * s * 0.15} ${a[0]} ${a[1]} Z`,
          fill: col + "S", stroke: col, "stroke-width": 1.8, opacity: op * o }); },
      lamp(g, cx){
        const dome = Array.from({ length: 13 }, (_, i) => { const a = Math.PI * i / 12; return [cx + 31 * Math.cos(a), -6 - 34 * Math.sin(a)]; });
        D.shape(g, [[cx - 31, 0], [cx + 31, 0], ...dome], "soft", { width: 2.2 });
        D.rect(g, cx - 8, -47, 16, 8, "shade");
        D.line(g, [[cx, -47], [cx, -53]], { width: 2 });
        D.flame(g, cx, -52, 40);
      },
      burner(g, cx){
        D.rect(g, cx - 28, -12, 56, 12, "shade"); D.rect(g, cx - 6, -80, 12, 68, "soft");
        const c = P(cx + 22, -36); S(g, "circle", { cx: c[0], cy: c[1], r: 12 * s, fill: "soft", stroke: "ink", "stroke-width": 1.8, opacity: op });
        D.line(g, [[cx + 6, -36], [cx + 10, -36]], { width: 2 });
        D.flame(g, cx, -80, 42);
      },
      testTube(g, B, M, r, dir){ const n = [-dir[1], dir[0]], pts = [];
        pts.push([M[0] - n[0] * r, M[1] - n[1] * r]);
        for (let i = 0; i <= 16; i++){ const a = Math.atan2(-n[1], -n[0]) - Math.PI * i / 16, v = [Math.cos(a), Math.sin(a)]; pts.push([B[0] + v[0] * r, B[1] + v[1] * r]); }
        pts.push([M[0] + n[0] * r, M[1] + n[1] * r]);
        D.shape(g, pts, "bg", { close: false }); },
      solidIn(g, B, dir, r, t0, t1, col){ const n = [-dir[1], dir[0]], L = 160, pts = [];
        for (let i = 0; i <= 10; i++){ const t = lerp(t0, t1, i / 10), c = [B[0] + dir[0] * L * t, B[1] + dir[1] * L * t]; pts.push([c[0] + n[0] * (r - 2), c[1] + n[1] * (r - 2)]); }
        for (let i = 10; i >= 0; i--){ const t = lerp(t0, t1, i / 10), c = [B[0] + dir[0] * L * t, B[1] + dir[1] * L * t]; pts.push([c[0] + n[0] * (r - 11), c[1] + n[1] * (r - 11)]); }
        D.shape(g, pts, col, { width: 1.4 }); },
      cotton(g, c, r){ [[-4, 3], [3, -2], [5, 5], [-2, -5]].forEach(([dx, dy]) => { const q = P(c[0] + dx, c[1] + dy); S(g, "circle", { cx: q[0], cy: q[1], r: 6.5 * s, fill: "soft", stroke: "aux", "stroke-width": 1.2, opacity: op }); }); },
      clamp(g, C, dir, r){ const n = [-dir[1], dir[0]], w = 7;
        const pts = [[-w, -(r + 4)], [w, -(r + 4)], [w, r + 4], [-w, r + 4]].map(([a, b]) => [C[0] + dir[0] * a + n[0] * b, C[1] + dir[1] * a + n[1] * b]);
        D.shape(g, pts, "none", { stroke: "aux", width: 3 }); },
      flask(g, cx, ch){
        const body = [[cx - 60, 0], [cx + 60, 0], [cx + 17, -112], [cx + 17, -140], [cx - 17, -140], [cx - 17, -112]];
        D.shape(g, body, "bg", { close: true });
        const lv = -46, xl = cx - 60 + 43 * (-lv / 112);
        D.shape(g, [[cx - 58, -2], [cx + 58, -2], [cx + 60 - 43 * (-lv / 112) - 2, lv], [xl + 2, lv]], "liquid", { stroke: "none" });
        [[-34, 6], [-12, 8], [10, 7], [30, 6], [-22, 7], [20, 7]].forEach(([dx, h], i) => { const x = cx + dx; D.shape(g, [[x - 9, -2], [x + 9, -2], [x + 6, -2 - h - (i % 2) * 3], [x - 4, -2 - h]], "obj", { width: 1.3 }); });
        D.line(g, [[xl + 1, lv], [cx + 60 - 43 * (-lv / 112) - 1, lv]], { color: "main", width: 1.8 });
        D.shape(g, body, "none", { close: true });
      },
      funnelBowl(g, x, y){ D.shape(g, [[x - 26, y - 46], [x + 26, y - 46], [x + 4, y - 4], [x + 4, y], [x - 4, y], [x - 4, y - 4]], "bg", { close: true }); },
      sepFunnel(g, x, y){
        const bulb = [[x - 4, y], [x - 22, y - 26], ...Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1 + i / 12); return [x + 22 * Math.cos(a), y - 34 + 26 * Math.sin(a)]; }), [x + 22, y - 26], [x + 4, y]];
        D.shape(g, bulb, "bg", { close: true });
        D.shape(g, [[x - 18, y - 22], [x + 18, y - 22], [x + 4, y - 4], [x - 4, y - 4]], "liquid", { stroke: "none" });
        D.shape(g, bulb, "none", { close: true });
        D.rect(g, x - 6, y - 66, 12, 8, "shade");
        D.rect(g, x - 16, y + 14, 32, 7, "shade"); const c = P(x, y + 17.5); S(g, "circle", { cx: c[0], cy: c[1], r: 5 * s, fill: "bg", stroke: "ink", "stroke-width": 1.6, opacity: op });
      },
      bottle(g, cx, hw, h, o){
        const nw = hw * 0.48, body = [[cx - nw, -h - 26], [cx - nw, -h - 14], [cx - hw, -h], [cx - hw, 0], [cx + hw, 0], [cx + hw, -h], [cx + nw, -h - 14], [cx + nw, -h - 26]];
        D.shape(g, body, "bg", { close: false });
        if (o.liquid){ D.shape(g, [[cx - hw + 2, -2], [cx + hw - 2, -2], [cx + hw - 2, o.level], [cx - hw + 2, o.level]], "liquid", { stroke: "none" }); D.line(g, [[cx - hw + 2, o.level], [cx + hw - 2, o.level]], { color: "main", width: 1.8 }); }
        D.shape(g, body, "none", { close: false });
      },
      bottleDown(g, cx, hw, mouthY, h){
        const nw = hw * 0.48, y0 = mouthY, body = [[cx - nw, y0], [cx - nw, y0 - 12], [cx - hw, y0 - 26], [cx - hw, y0 - h], [cx + hw, y0 - h], [cx + hw, y0 - 26], [cx + nw, y0 - 12], [cx + nw, y0]];
        D.shape(g, body, "bg", { close: false });
      },
      bottleWater(g, cx, flow){
        const hw = 28, nw = 13, mouth = -24, top = -150, body = [[cx - nw, mouth], [cx - nw, mouth - 10], [cx - hw, mouth - 22], [cx - hw, top], [cx + hw, top], [cx + hw, mouth - 22], [cx + nw, mouth - 10], [cx + nw, mouth]];
        D.shape(g, body, "bg", { close: false });
        const gasY = top + (mouth - 22 - top) * 0.6 * flow;
        D.shape(g, [[cx - nw + 1, mouth], [cx - nw + 1, mouth - 10], [cx - hw + 2, mouth - 22], [cx - hw + 2, gasY], [cx + hw - 2, gasY], [cx + hw - 2, mouth - 22], [cx + nw - 1, mouth - 10], [cx + nw - 1, mouth]], "liquid", { stroke: "none" });
        if (flow > 0) D.line(g, [[cx - hw + 2, gasY], [cx + hw - 2, gasY]], { color: "main", width: 1.6 });
        D.shape(g, body, "none", { close: false });
      },
      trough(g){
        D.shape(g, [[10, -58], [10, 0], [190, 0], [190, -58]], "liquid", { stroke: "none" });
        D.line(g, [[10, -58], [190, -58]], { color: "main", width: 1.8 });
        D.shape(g, [[10, -72], [10, 0], [190, 0], [190, -72]], "none", { close: false, width: 2.6 });
      },
      beaker(g, cx){
        D.shape(g, [[cx - 38, -2], [cx + 38, -2], [cx + 38, -54], [cx - 38, -54]], "liquid", { stroke: "none" });
        D.line(g, [[cx - 38, -54], [cx + 38, -54]], { color: "main", width: 1.8 });
        D.shape(g, [[cx - 46, -96], [cx - 40, -90], [cx - 40, 0], [cx + 40, 0], [cx + 40, -92]], "none", { close: false });
      },
      funnelDown(g, x, yTop, yRim){ D.shape(g, [[x - 4, yTop], [x + 4, yTop], [x + 4, yTop + 12], [x + 26, yRim], [x - 26, yRim], [x - 4, yTop + 12]], "bg", { close: true }); },
      nozzle(g, x, y){ D.shape(g, [[x - 5, y + 4], [x - 2.5, y - 6], [x + 2.5, y - 6], [x + 5, y + 4]], "bg", { close: true, width: 1.8 }); },
      balloon(g, x, y, f){ const c = P(x, y - 6 - 30 * f); S(g, "ellipse", { cx: c[0], cy: c[1], rx: 22 * f * s, ry: 28 * f * s, fill: "keyS", stroke: "key", "stroke-width": 2, opacity: op });
        D.shape(g, [[x - 6, y - 2], [x + 6, y - 2], [x + 3, y - 8], [x - 3, y - 8]], "key", { stroke: "key", width: 1.4 }); },
      dryTube(g, y, ch){
        const c = 70, R = 36, a0 = Math.asin(12 / R), a1 = Math.asin(4.5 / R), arc = (from, to) => Array.from({ length: 25 }, (_, i) => { const a = lerp(from, to, i / 24); return [c + R * Math.cos(a), y + R * Math.sin(a)]; });
        const top = [[22, y - 12], ...arc(-(Math.PI - a0), -a1), [142, y - 4.5]], bot = [[142, y + 4.5], ...arc(a1, Math.PI - a0), [22, y + 12]];
        D.shape(g, [...top, ...bot], "bg", { stroke: "none" });
        const gc = ch.col || "obj";
        for (let i = 0; i < 18; i++){ const a = i * 2.4, rr = 5 + (i * 7) % 24, p = P(c + 2 + rr * Math.cos(a), y + rr * Math.sin(a)); S(g, "circle", { cx: p[0], cy: p[1], r: 4.2 * s, fill: gc, stroke: "ink", "stroke-width": 1, opacity: op }); }
        D.cotton(g, [37, y], 8); D.cotton(g, [104, y], 4);
        D.shape(g, top, "none", { close: false }); D.shape(g, bot, "none", { close: false });
        D.stopper(g, [14, y], [32, y], 13, [1, 0]);
      },
      uTube(g, ch){
        const a = P(30, -122), b = P(30, -40), c = P(80, -40), d = P(80, -122), r = 25 * s;
        const path = `M${a[0]} ${a[1]} L${b[0]} ${b[1]} A${r} ${r} 0 0 0 ${c[0]} ${c[1]} L${d[0]} ${d[1]}`;
        S(g, "path", { d: path, fill: "none", stroke: "ink", "stroke-width": 24 * s, "stroke-linecap": "butt", opacity: op });
        S(g, "path", { d: path, fill: "none", stroke: "bg", "stroke-width": 24 * s - 4.4, "stroke-linecap": "butt", opacity: op });
        const gc = ch.col || "obj";
        const pts = []; for (let i = 0; i < 9; i++) pts.push([30 + ((i % 2) ? 4 : -4), -108 + i * 9]);
        for (let i = 0; i < 9; i++) pts.push([80 + ((i % 2) ? -4 : 4), -108 + i * 9]);
        for (let i = 0; i < 7; i++){ const t = Math.PI * i / 6; pts.push([55 - 25 * Math.cos(t), -40 + 25 * Math.sin(t)]); }
        pts.forEach(p => { const q = P(p[0], p[1]); S(g, "circle", { cx: q[0], cy: q[1], r: 4 * s, fill: gc, stroke: "ink", "stroke-width": 1, opacity: op }); });
      },
      hardTube(g, yc, ch){
        D.shape(g, [[20, yc - 13], [220, yc - 13], [220, yc + 13], [20, yc + 13]], "bg", { close: true });
        const col = ch.col || "obj", pts = [];
        for (let i = 0; i <= 12; i++){ const x = 92 + 56 * i / 12; pts.push([x, yc + 11 - 8 * Math.sin(Math.PI * i / 12)]); }
        D.shape(g, [[92, yc + 11], ...pts, [148, yc + 11]], col, { width: 1.3 });
        D.stopper(g, [14, yc], [32, yc], 15, [1, 0]); D.stopper(g, [226, yc], [208, yc], 15, [1, 0]);
      },
      bubbles(g, x, yFrom, yTo, flow, n){
        for (let i = 0; i < n; i++){ const f = ((i / n) + flow * 1.7) % 1, y = lerp(yFrom - 6, yTo + 4, f), q = P(x + Math.sin(i * 2.1 + flow * 9) * 4, y);
          S(g, "circle", { cx: q[0], cy: q[1], r: (2.6 + (i % 3)) * s, fill: "bg", stroke: "main", "stroke-width": 1.4, opacity: op * clamp(flow * 4, 0, 1) }); }
      }
    };
    return D;
  }

  /* ---------- 各装置下方的文字（作用、要点）---------- */
  function texts(P, L){
    const gas = P.gas, red = reducing(gas);
    return P.units.map((u, i) => {
      const G = L.geos[i], ch = G.ch, k = u.kind;
      const label = u.label || "ABCDEF"[i];
      let note = u.note, keys = [];
      if (!note){
        if (["wash", "dry-tube", "u-tube", "hard-tube"].includes(k) && ch.note) note = (k === "hard-tube" && red && /^还原/.test(ch.note) && plain(gas).length <= 4 ? plain(gas).replace(/\s/g, "") + " " : "") + ch.note;
        else note = { "tube-heat": "加热固体制取气体", "flask-funnel": "固体和液体常温制气体", "flask-sep": "固体和液体常温制气体", wash: "洗气（除杂或检验）", "dry-tube": "干燥气体",
          "u-tube": "干燥或检验气体", "hard-tube": "气体与固体加热反应", "collect-up": "收集密度比空气大的气体", "collect-down": "收集密度比空气小的气体",
          "collect-water": "收集不易溶于水的气体", "beaker-absorb": "吸收尾气，防止污染空气", "burn-tail": "点燃尾气，防止污染空气", balloon: "收集尾气，防止污染空气" }[k];
      }
      if (k === "tube-heat"){ keys.push("管口略向下倾斜"); if (ch.cotton) keys.push("管口放一团棉花"); }
      if (k === "flask-funnel") keys.push("漏斗下端伸入液面下");
      if (k === "flask-sep") keys.push("活塞控制加液速度");
      if (k === "wash") keys.push("长管进，短管出");
      if (k === "dry-tube") keys.push("大口进，小口出");
      if (k === "hard-tube" && (red || ch.hot != null && /还原/.test(ch.note || "") && !/碳|木炭/.test(u.content || ""))) keys.push("先通气排尽空气再加热");
      if (["wash", "dry-tube", "u-tube", "hard-tube"].includes(k) && ch.key) keys.push(ch.key);
      if (k === "collect-up" || k === "collect-down") keys.push("导管伸到集气瓶底部");
      if (k === "collect-water") keys.push("气泡连续均匀冒出再收集");
      if (k === "beaker-absorb") keys.push(u.funnel ? "倒扣漏斗，防止倒吸" : "导管伸入液面以下");
      if (k === "burn-tail" || k === "balloon") keys.push("有毒尾气要处理");
      return { label, content: u.content ? fml(u.content) : null, note: fml(note), keys: keys.map(fml), key: keys.map(fml).join("；") };
    });
  }

  return {
    id: "chem-plot-apparatus", subject: "化学", module: "通用画图", title: "通用实验装置图",
    desc: "给实验题配装置图：把 2~6 个装置（发生、洗气、干燥、加热反应、收集、尾气处理）从左到右用导管连起来，画气体流向，在每个装置下方标作用和操作要点。题目里有气体制取、除杂、检验、还原氧化铁等装置连接时选它。",
    kps: ["气体发生装置与收集装置的选择", "洗气瓶长进短出", "气体的除杂与检验顺序", "一氧化碳还原氧化铁的装置与尾气处理", "实验装置的连接与操作要点"],
    params: [
      { key: "units", label: "装置", type: "json", desc: "数组，2~6 项，按气体经过的顺序从左到右。每项 { \"kind\": 装置, \"label\"?: 编号（默认 A、B、C…）, \"content\"?: 装的药品（如 \"浓硫酸\" \"澄清石灰水\" \"氧化铁\" \"高锰酸钾\"）, \"note\"?: 作用（不填按药品自动写）, \"funnel\"?: true（只用于 beaker-absorb，带倒扣漏斗） }。kind 可选：tube-heat（试管加热固体）、flask-funnel（锥形瓶+长颈漏斗）、flask-sep（锥形瓶+分液漏斗）、wash（洗气瓶）、dry-tube（球形干燥管）、u-tube（U 形管）、hard-tube（硬质玻璃管，药品为氧化铁等时自动用酒精喷灯）、collect-up（向上排空气法）、collect-down（向下排空气法）、collect-water（排水法）、beaker-absorb（烧杯吸收尾气）、burn-tail（尾气点燃）、balloon（气球收集尾气）。发生装置只能在第一个；收集和尾气装置只能在最后。如 [{\"kind\":\"flask-funnel\",\"content\":\"石灰石和稀盐酸\"},{\"kind\":\"wash\",\"content\":\"浓硫酸\"},{\"kind\":\"collect-up\"}]" },
      { key: "gas", label: "气体", type: "json", optional: true, desc: "字符串，气体名称或化学式，如 \"CO2\"、\"氧气\"、\"CO\"、\"混合气体\"。写了就在导管上标出流向" },
      { key: "title", label: "标题", type: "json", optional: true, desc: "字符串，舞台左上角的标题，不超过 24 字；不填写“实验装置图”" } ],
    presets: [
      { name: "制取并收集干燥的二氧化碳", p: { title: "制取并收集干燥的二氧化碳", gas: "CO2", units: [{ kind: "flask-funnel", content: "石灰石和稀盐酸" }, { kind: "wash", content: "浓硫酸" }, { kind: "collect-up" }] } },
      { name: "一氧化碳还原氧化铁", p: { title: "一氧化碳还原氧化铁", gas: "CO", units: [{ kind: "hard-tube", content: "氧化铁" }, { kind: "wash", content: "澄清石灰水" }, { kind: "burn-tail" }] } },
      { name: "加热高锰酸钾制氧气（排水法）", p: { title: "加热高锰酸钾制取氧气", gas: "O2", units: [{ kind: "tube-heat", content: "高锰酸钾" }, { kind: "collect-water" }] } },
      { name: "检验水蒸气和二氧化碳", p: { title: "检验气体中的水蒸气和二氧化碳", gas: "混合气体", units: [{ kind: "u-tube", content: "无水硫酸铜" }, { kind: "wash", content: "澄清石灰水" }] } },
      { name: "分液漏斗制氢气（向下排空气）", p: { title: "制取并收集干燥的氢气", gas: "H2", units: [{ kind: "flask-sep", content: "锌粒和稀硫酸" }, { kind: "dry-tube", content: "碱石灰" }, { kind: "collect-down" }] } },
      { name: "检验水、二氧化碳和一氧化碳（6 个装置）", p: { title: "检验混合气体中的 H2O、CO2 和 CO", gas: "混合气体", units: [{ kind: "u-tube", content: "无水硫酸铜" }, { kind: "wash", content: "澄清石灰水" }, { kind: "wash", content: "氢氧化钠溶液" }, { kind: "hard-tube", content: "氧化铜" }, { kind: "wash", content: "澄清石灰水" }, { kind: "balloon" }] } },
      { name: "填错的例子（发生装置放在后面）", bad: true, p: { gas: "CO2", units: [{ kind: "wash", content: "浓硫酸" }, { kind: "flask-funnel" }, { kind: "collect-up" }] } } ],
    validate(P){ return problem(P); },
    stepNames: ["画出装置", "连接导管", "气体流向", "各装置作用", "规范要点"],
    dur: [1800, 1500, 2000, 1600, 1600],
    caption(P, s){
      const L = layout(P), tx = texts(P, L), U = P.units, n = U.length, gas = P.gas ? H(P.gas) : "气体";
      const cut = (head, items) => { let out = head; for (let i = 0; i < items.length; i++){ const nx = out + (i ? "；" : "") + items[i]; if (nx.replace(/<[^>]+>/g, "").length > 72){ out += "……"; break; } out = nx; } return out + "。"; };
      switch (s){
        case 0: return cut(`按气体经过的顺序从左到右摆好 ${n} 个装置：`, U.map((u, i) => `${tx[i].label} ${NAME[u.kind]}`));
        case 1: { const pts = []; if (U.some(u => u.kind === "wash")) pts.push("洗气瓶要长管进、短管出"); if (U.some(u => u.kind === "dry-tube")) pts.push("干燥管大口进、小口出");
          if (U.some(u => GEN.includes(u.kind))) pts.push("伸进发生装置的导管刚露出塞子就好");
          return `用导管把装置依次连起来${pts.length ? "：" + pts.slice(0, 2).join("，") : "，接口要严密不漏气"}。`; }
        case 2: return `箭头是气体流向：${gas}${/[A-Za-z0-9>]$/.test(gas) ? " " : ""}依次经过 ${tx.map(t => t.label).join(" → ")}。${U.some(u => u.kind === "wash") ? "在洗气瓶里气体从液体中冒泡穿过。" : ""}`;
        case 3: return cut("各装置的作用：", tx.map(t => `${t.label} ${H(t.note)}`));
        default: return cut("<b>规范要点</b>：", tx.filter(t => t.key).map(t => `${t.label} ${H(t.key)}`));
      }
    },
    draw(g, P, s, k){
      const L = layout(P), tx = texts(P, L), n = L.geos.length, A = [0, 1, 2, 3, 4].map(i => vis(s, k, i));
      T(g, 24, 38, P.title ? fml(P.title) : "实验装置图", { size: 27, fill: "main", weight: 600, halo: false });
      // 桌面
      S(g, "line", { x1: LEFT, y1: BASE + 1.5, x2: RIGHT, y2: BASE + 1.5, stroke: "aux", "stroke-width": 2 });
      const flow = A[2];
      // 导管（先画，装置盖在上面）
      const tubeW = Math.max(5.5, 8.5 * L.s), tubeIn = Math.max(2.4, 4 * L.s);
      const drawTube = (pts, t) => { if (t <= 0) return; const q = partial(pts, ease(t)); poly(g, q, { close: false, stroke: "ink", width: tubeW }); poly(g, q, { close: false, stroke: "bg", width: tubeIn }); };
      L.routes.forEach((r, i) => drawTube(r, sub(A[1], i / Math.max(1, n - 1) * 0.6, i / Math.max(1, n - 1) * 0.6 + 0.4)));
      if (L.inR) drawTube(L.inR, sub(A[1], 0, 0.4));
      if (L.outR) drawTube(L.outR, sub(A[1], 0.6, 1));
      // 装置
      L.geos.forEach((G, i) => {
        const a = sub(A[0], i / n * 0.75, i / n * 0.75 + 0.25); if (a <= 0) return;
        const gg = S(g, "g", { opacity: a });
        if (a < 1) gg.setAttribute("transform", `translate(0 ${(1 - ease(a)) * 14})`);
        G.draw(gg, painter(L.X[i], L.s, 1), { flow: s >= 2 ? (s === 2 ? k : 1) : 0 });
      });
      // 下方：编号、药品
      const cen = L.geos.map((G, i) => L.X[i] + G.w * L.s / 2);
      const slot = i => { const c = cen[i], lo = i > 0 ? (c + cen[i - 1]) / 2 + 7 : LEFT, hi = i < n - 1 ? (cen[i + 1] + c) / 2 - 7 : RIGHT;
        const w = Math.min(hi - lo, 190, 2 * Math.min(c - lo, hi - c) + 70); return { c, w, lo, hi }; };
      const blocks = tx.map((t, i) => { const sl = slot(i);
        return { sl, content: t.content ? block(t.content, sl.w, 2) : null, note: block(t.note, sl.w, 3), key: t.keys.length ? t.keys.map(x => block(x, sl.w * 0.94, 2)).reduce((a, b) => ({ lines: [...a.lines, ...b.lines], size: Math.min(a.size, b.size) })) : null }; });
      const cl = Math.max(0, ...blocks.map(b => b.content ? b.content.lines.length : 0)), nl = Math.max(...blocks.map(b => b.note.lines.length));
      const kl = Math.max(0, ...blocks.map(b => b.key ? b.key.lines.length : 0));
      let lh = 22; const yLab = BASE + 31; let yC = yLab + 25, yN = yC + cl * lh + (cl ? 4 : 0), yK = yN + nl * lh + 4;
      const over = yK + kl * lh - 6 - 582; if (over > 0){ lh = Math.max(17, lh - over / (cl + nl + kl)); yC = yLab + Math.min(25, lh + 3); yN = yC + cl * lh + (cl ? 4 : 0); yK = yN + nl * lh + 4; }
      /* 一行字：量出实际宽度，超宽就缩小，并保证不出舞台 */
      const line = (sl, y, str, o) => {
        const x = sl.c; let t = T(g, x, y, str, { ...o, anchor: "middle" }), w = tlen(t);
        if (w > sl.w){ t.remove(); const sz = Math.max(15, o.size * sl.w / w); t = T(g, x, y, str, { ...o, size: sz, anchor: "middle" }); w = tlen(t); }
        const cx = clamp(x, Math.max(LEFT - 2, sl.lo) + w / 2, Math.min(RIGHT + 2, sl.hi) - w / 2); if (cx !== x) t.setAttribute("x", cx);
      };
      blocks.forEach((b, i) => {
        const a = sub(A[0], i / n * 0.75, i / n * 0.75 + 0.25); if (a <= 0) return;
        T(g, b.sl.c, yLab, tx[i].label, { size: 21, anchor: "middle", weight: 600, opacity: a });
        if (b.content) b.content.lines.forEach((ln, j) => line(b.sl, yC + j * lh, ln, { size: b.content.size, fill: "main", opacity: a }));
        const an = sub(A[3], i / n * 0.7, i / n * 0.7 + 0.3);
        if (an > 0) b.note.lines.forEach((ln, j) => line(b.sl, yN + j * lh, ln, { size: b.note.size, opacity: an }));
        const ak = sub(A[4], i / n * 0.7, i / n * 0.7 + 0.3);
        if (ak > 0 && b.key){ b.key.lines.forEach((ln, j) => line(b.sl, yK + j * lh, ln, { size: b.key.size, fill: "key", weight: 600, opacity: ak }));
          const q = L.toS(i, L.geos[i].keyPt);
          S(g, "circle", { cx: q[0], cy: q[1], r: 14, fill: "none", stroke: "key", "stroke-width": 2.4, opacity: ak });
          if (s === 4) pulse(g, q, ak, "key", 14); }
      });
      // 气体流向
      if (flow > 0){
        const arr = (pts, t, label) => {
          let best = 0, bi = 1, bh = 0, bhi = 0;
          for (let j = 1; j < pts.length; j++){ const l = Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]); if (l > best){ best = l; bi = j; }
            if (Math.abs(pts[j][1] - pts[j - 1][1]) < 0.5 && l > bh){ bh = l; bhi = j; } }
          if (bh >= 44){ best = bh; bi = bhi; }
          const a = pts[bi - 1], b = pts[bi], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], u = [(b[0] - a[0]) / (best || 1), (b[1] - a[1]) / (best || 1)], h = Math.min(15, best / 2 - 2);
          const off = u[1] === 0 ? [0, -14] : [-14, 0];
          JY.arrow(g, m[0] + off[0] - u[0] * h, m[1] + off[1] - u[1] * h, m[0] + off[0] + u[0] * h, m[1] + off[1] + u[1] * h, "key", 2.6, { head: 10, opacity: t });
          if (label){ if (u[1] === 0) T(g, m[0], m[1] - 30, label, { size: 19, anchor: "middle", fill: "key", weight: 600, opacity: t });
            else T(g, m[0] - 26, m[1] + 6, label, { size: 19, anchor: "end", fill: "key", weight: 600, opacity: t }); }
        };
        const gl = P.gas ? fml(P.gas) : null;
        const all = []; if (L.inR) all.push(L.inR); L.routes.forEach(r => all.push(r)); if (L.outR) all.push(L.outR);
        all.forEach((r, j) => arr(r, sub(flow, j / all.length * 0.7, j / all.length * 0.7 + 0.3), j === 0 ? gl : null));
      }
    }
  };
})());
