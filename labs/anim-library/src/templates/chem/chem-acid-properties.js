/* 酸的化学性质：五条通性总图 → 所选性质的实验 → 现象 → 规律与方程式 → 应用 → 共同原因（H⁺） */
JY.register((() => {
  const { S, T, ease, clamp, lerp, vis, sub, pulse } = JY;
  // 物质本身的颜色（只用于溶液、铁锈等，均加 ink 描边或画在有 ink 轮廓的容器里）
  const C = { litmus: "#8B5CB8", red: "#D93A4A", green: "#B5DC8E", yellow: "#EBC53A", phph: "#E2457A", turbid: "#E4E7E1", rust: "#9A4422" };
  const ACID = {
    HCl: { name: "稀盐酸", f: "HCl", fH: "HCl", anion: "Cl^{−}", anionH: "Cl<sup>−</sup>", aCol: "aCl", nH: 3, nA: 3 },
    H2SO4: { name: "稀硫酸", f: "H_{2}SO_{4}", fH: "H<sub>2</sub>SO<sub>4</sub>", anion: "SO_{4}^{2−}", anionH: "SO<sub>4</sub><sup>2−</sup>", aCol: "alt", nH: 4, nA: 2 }
  };
  const NODES = [
    { key: "indicator", title: "酸碱指示剂", sub: "石蕊变红，酚酞不变色" },
    { key: "metal", title: "活泼金属", sub: "→ 盐 + 氢气" },
    { key: "oxide", title: "金属氧化物", sub: "→ 盐 + 水" },
    { key: "base", title: "碱", sub: "→ 盐 + 水" },
    { key: "salt", title: "某些盐", sub: "→ 新盐 + 新酸" } ];
  const fH = s => s.replace(/_\{([^}]*)\}/g, "<sub>$1</sub>").replace(/\^\{([^}]*)\}/g, "<sup>$1</sup>");

  /* 由参数得到这一种性质的全部内容（讲解文字和画面共用） */
  function info(P){
    const A = ACID[P.acid], h = P.acid === "HCl", an = A.name;
    const node = NODES.findIndex(n => n.key === P.prop);
    switch (P.prop){
      case "indicator": return { node, A,
        op: `向紫色石蕊溶液和无色酚酞溶液中分别滴入几滴${an}，振荡。`,
        ph: `紫色石蕊溶液<b>变成红色</b>，无色酚酞溶液<b>不变色</b>。`,
        ruleCap: `规律：<b>酸溶液能使紫色石蕊溶液变红，不能使无色酚酞溶液变色。</b>`,
        rule: null, eq: null, eqText: "酸使紫色石蕊溶液变红，不能使无色酚酞溶液变色",
        app: "用紫色石蕊溶液检验溶液是否显酸性",
        appCap: `紫色石蕊溶液遇酸变红，所以可以用它<b>检验溶液是否显酸性</b>；无色酚酞遇酸不变色，不能用来检验酸。` };
      case "metal": return { node, A,
        op: `先把铁钉放进试管（试管横放，铁钉放在管口，再慢慢竖起），再倒入${an}。`,
        ph: `铁钉表面<b>产生气泡</b>（氢气），溶液由无色逐渐变成<b>浅绿色</b>。`,
        ruleCap: `酸 + 活泼金属 → 盐 + 氢气。铁与酸反应生成<b>亚铁盐</b>（${h ? "氯化亚铁" : "硫酸亚铁"}），所以溶液是浅绿色。`,
        rule: "酸 + 活泼金属 → 盐 + 氢气", eq: h ? ["Fe + 2HCl", "FeCl_{2} + H_{2}↑"] : ["Fe + H_{2}SO_{4}", "FeSO_{4} + H_{2}↑"],
        app: "实验室常用锌与稀硫酸反应制取氢气；铁制容器不能盛放酸",
        appCap: `实验室常用<b>锌和稀硫酸</b>反应制取氢气；铁会被酸腐蚀，所以铁制容器不能用来盛放酸。` };
      case "oxide": return { node, A,
        op: `把生锈的铁钉放进试管，再倒入适量${an}。`,
        ph: `铁锈逐渐<b>溶解</b>，铁钉变得光亮，溶液由无色变成<b>黄色</b>。`,
        ruleCap: `酸 + 金属氧化物 → 盐 + 水。铁锈的主要成分是 Fe<sub>2</sub>O<sub>3</sub>，生成的是<b>铁盐</b>（${h ? "氯化铁" : "硫酸铁"}），溶液呈黄色。`,
        rule: "酸 + 金属氧化物 → 盐 + 水", eq: h ? ["Fe_{2}O_{3} + 6HCl", "2FeCl_{3} + 3H_{2}O"] : ["Fe_{2}O_{3} + 3H_{2}SO_{4}", "Fe_{2}(SO_{4})_{3} + 3H_{2}O"],
        app: "用稀盐酸或稀硫酸除铁锈，但不能长时间浸泡",
        appCap: `应用：用${an}<b>除铁锈</b>。铁锈除净后铁也会与酸反应，所以<b>不能长时间浸泡</b>。` };
      case "base": return { node, A,
        op: `在氢氧化钠溶液中滴入几滴酚酞溶液，溶液变红；再用滴管慢慢滴入${an}，边滴边振荡。`,
        ph: `溶液的红色逐渐变浅，最后<b>变成无色</b>：氢氧化钠被酸反应掉了。这个反应本身没有明显现象，要借助酚酞。`,
        ruleCap: `酸 + 碱 → 盐 + 水。酸与碱作用生成盐和水的反应，叫做<b>中和反应</b>。`,
        rule: "酸 + 碱 → 盐 + 水（中和反应）", eq: h ? ["NaOH + HCl", "NaCl + H_{2}O"] : ["2NaOH + H_{2}SO_{4}", "Na_{2}SO_{4} + 2H_{2}O"],
        app: h ? "用含氢氧化铝的药物治疗胃酸（含盐酸）过多" : "用熟石灰中和硫酸厂的酸性废水",
        appCap: h ? `应用：胃酸的主要成分是盐酸，胃酸过多时可服用<b>含氢氧化铝的药物</b>来中和。` : `应用：硫酸厂的废水含硫酸，可以用<b>熟石灰</b>（氢氧化钙）进行中和处理。` };
      default: return { node, A,
        op: `向盛有碳酸钠粉末的试管中加入${an}，迅速塞上带导管的塞子，把导管伸入澄清石灰水中。`,
        ph: `试管里<b>产生大量气泡</b>，澄清石灰水<b>变浑浊</b>，说明生成的气体是二氧化碳。`,
        ruleCap: `酸 + 盐 → 新盐 + 新酸。这里生成的碳酸不稳定，立即分解成水和二氧化碳。`,
        rule: "酸 + 碳酸盐 → 盐 + 水 + 二氧化碳", eq: h ? ["Na_{2}CO_{3} + 2HCl", "2NaCl + H_{2}O + CO_{2}↑"] : ["Na_{2}CO_{3} + H_{2}SO_{4}", "Na_{2}SO_{4} + H_{2}O + CO_{2}↑"],
        app: h ? "实验室用大理石与稀盐酸制取二氧化碳" : "检验碳酸盐：加酸，看是否产生使石灰水变浑浊的气体",
        appCap: h ? `应用：实验室用<b>大理石（或石灰石）与稀盐酸</b>反应制取二氧化碳；也可用稀盐酸检验碳酸盐。` : `应用：<b>检验碳酸盐</b>——加入稀酸，若产生能使澄清石灰水变浑浊的气体，说明含碳酸根。` };
    }
  }

  /* ---------- 仪器 ---------- */
  const tubeD = (cx, top, w, h) => { const r = w / 2, yb = top + h - r; return `M${cx - r} ${top} L${cx - r} ${yb} A${r} ${r} 0 0 0 ${cx + r} ${yb} L${cx + r} ${top}`; };
  function liquid(g, cx, top, w, h, level, fill, o = {}){
    const r = w / 2 - 2.4, yb = top + h - w / 2; if (level > yb) level = yb;
    return S(g, "path", { d: `M${cx - r} ${level} L${cx - r} ${yb} A${r} ${r} 0 0 0 ${cx + r} ${yb} L${cx + r} ${level} Z`, fill, opacity: o.opacity });
  }
  function tube(g, cx, top, w, h, o = {}){
    S(g, "path", { d: tubeD(cx, top, w, h), fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linejoin": "round", opacity: o.opacity });
    S(g, "path", { d: `M${cx - w / 2 - 5} ${top - 3} Q${cx - w / 2} ${top - 1} ${cx - w / 2} ${top + 5} M${cx + w / 2 + 5} ${top - 3} Q${cx + w / 2} ${top - 1} ${cx + w / 2} ${top + 5}`, fill: "none", stroke: "ink", "stroke-width": 2.6, "stroke-linecap": "round", opacity: o.opacity });
  }
  function dropper(g, x, tip, o = {}){
    const gg = S(g, "g", { opacity: o.opacity });
    S(gg, "path", { d: `M${x - 4} ${tip - 62} L${x - 4} ${tip - 8} L${x} ${tip} L${x + 4} ${tip - 8} L${x + 4} ${tip - 62}`, fill: "bg", stroke: "ink", "stroke-width": 2, "stroke-linejoin": "round" });
    S(gg, "ellipse", { cx: x, cy: tip - 76, rx: 10, ry: 16, fill: "shade", stroke: "ink", "stroke-width": 2 });
    return gg;
  }
  /* 液滴：从 y0 落到 y1，t 是下落进度 */
  function drop(g, x, y0, y1, t, fill){ if (t <= 0 || t >= 1) return; S(g, "ellipse", { cx: x, cy: lerp(y0, y1, t * t), rx: 4, ry: 5.5, fill, stroke: "ink", "stroke-width": 1.2 }); }
  /* 气泡：在 [x0,x1] 内从 yb 升到 yt；phase 让气泡移动 */
  function bubbles(g, x0, x1, yb, yt, n, phase, o = {}){
    const gg = S(g, "g", { opacity: o.opacity });
    for (let i = 0; i < n; i++){
      const f = ((i * 0.618 + phase) % 1 + 1) % 1, x = x0 + (x1 - x0) * ((i * 0.37 + 0.13) % 1) + Math.sin(f * 9 + i) * 2;
      S(gg, "circle", { cx: x, cy: lerp(yb, yt, f), r: 2.6 + (i % 3) * 1.1, fill: "bg", "fill-opacity": 0.6, stroke: "ink", "stroke-width": 1.3 });
    }
    return gg;
  }
  function leader(g, p, q, o = {}){ S(g, "line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: o.color || "aux", "stroke-width": 1.4, opacity: o.opacity }); }
  /* 铁钉：从 (x, yTop) 到 (x + dx, yBot)，rust 是锈的多少 0~1 */
  function nail(g, x, yTop, dx, yBot, rust, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), len = Math.hypot(dx, yBot - yTop), ang = Math.atan2(yBot - yTop, dx) * 180 / Math.PI - 90;
    const ng = S(gg, "g", { transform: `translate(${x} ${yTop}) rotate(${ang})` });
    S(ng, "path", { d: `M-4 6 L-4 ${len - 12} L0 ${len} L4 ${len - 12} L4 6 Z`, fill: "aux", stroke: "ink", "stroke-width": 1.8, "stroke-linejoin": "round" });
    S(ng, "rect", { x: -10, y: 0, width: 20, height: 6, rx: 2, fill: "aux", stroke: "ink", "stroke-width": 1.8 });
    if (rust > 0) [[14, 22], [46, 30], [86, 26], [124, 18]].forEach(([y0, hh]) => { if (y0 + hh < len - 10) S(ng, "rect", { x: -5.5, y: y0, width: 11, height: hh, rx: 4, fill: C.rust, stroke: "ink", "stroke-width": 1.2, opacity: rust }); });
    return gg;
  }

  /* ---------- 五条通性总图：t=0 在舞台中间（大），t=1 缩到左上角（小） ---------- */
  function overview(g, D, a0, t, hPlus){
    const cx = lerp(480, 192, t), cy = lerp(312, 215, t), R = lerp(200, 110, t), bw = lerp(200, 118, t), bh = lerp(72, 38, t), ts = lerp(25, 17, t), cr = lerp(62, 40, t);
    const subO = clamp(1 - t * 3, 0, 1);
    const grow = ease(sub(a0, 0, 0.25));
    NODES.forEach((n, i) => {
      const ap = sub(a0, 0.2 + i * 0.12, 0.45 + i * 0.12); if (ap <= 0) return;
      const ang = (-90 + 72 * i) * Math.PI / 180, x = cx + R * Math.cos(ang), y = cy + R * Math.sin(ang), sel = i === D.node;
      const hl = sel ? sub(a0, 0.85, 1) : 0;
      S(g, "line", { x1: cx + cr * Math.cos(ang), y1: cy + cr * Math.sin(ang), x2: lerp(cx + cr * Math.cos(ang), x - Math.cos(ang) * bh * 0.5, ease(ap)), y2: lerp(cy + cr * Math.sin(ang), y - Math.sin(ang) * bh * 0.5, ease(ap)), stroke: hl > 0.5 ? "key" : "aux", "stroke-width": hl > 0.5 ? 2.6 : 2 });
      const gg = S(g, "g", { opacity: ap });
      S(gg, "rect", { x: x - bw / 2, y: y - bh / 2, width: bw, height: bh, rx: 9, fill: hl > 0.5 ? "keyS" : "soft", stroke: hl > 0.5 ? "key" : "aux", "stroke-width": hl > 0.5 ? 2.6 : 1.6 });
      if (subO > 0){
        T(gg, x, y - 6, n.title, { size: ts, anchor: "middle", weight: 600, fill: hl > 0.5 ? "key" : "ink", halo: false });
        T(gg, x, y + 22, n.sub, { size: 17, anchor: "middle", fill: "ink", opacity: subO, halo: false });
        // 过渡中标题往下移到中间
      } else T(gg, x, y + ts * 0.35, n.title, { size: ts, anchor: "middle", weight: 600, fill: hl > 0.5 ? "key" : "ink", halo: false });
    });
    if (grow > 0){
      S(g, "circle", { cx, cy, r: cr * grow, fill: "mainS", stroke: "main", "stroke-width": 2.6 });
      if (hPlus > 0){
        T(g, cx, cy - cr * 0.12, "酸", { size: lerp(34, 24, t), anchor: "middle", weight: 600, fill: "main", halo: false, opacity: grow });
        T(g, cx, cy + cr * 0.55, "H^{+}", { size: 19, anchor: "middle", weight: 600, fill: "key", halo: false, opacity: hPlus });
      } else T(g, cx, cy + lerp(34, 24, t) * 0.35, "酸", { size: lerp(34, 24, t), anchor: "middle", weight: 600, fill: "main", halo: false, opacity: grow });
    }
    return { cx, cy };
  }

  /* ---------- 各性质的实验画面。op：操作进度（第 2 步），ph：现象进度（第 3 步），lab：现象标注透明度 ---------- */
  function experiment(g, P, D, op, ph, lab){
    const A = D.A, an = A.name;
    if (P.prop === "indicator"){
      const xs = [560, 760], top = 176, w = 48, h = 214, lev = top + 96;
      xs.forEach((x, i) => {
        const gg = S(g, "g", { opacity: clamp(op * 3, 0, 1) });
        liquid(gg, x, top, w, h, lev, i === 0 ? C.litmus : "liquid");
        if (i === 0 && ph > 0) liquid(gg, x, top, w, h, lev, C.red, { opacity: ease(ph) });
        tube(gg, x, top, w, h);
        T(gg, x, top + h + 32, i === 0 ? "紫色石蕊溶液" : "无色酚酞溶液", { size: 18, anchor: "middle", halo: false });
        // 滴管
        const dOp = sub(op, 0.25, 0.55) * (1 - sub(ph, 0.6, 1));
        if (dOp > 0){ dropper(g, x, top - 22, { opacity: dOp }); for (let j = 0; j < 2; j++) drop(g, x, top - 18, lev, sub(op, 0.55 + j * 0.2, 0.75 + j * 0.2), "liquid"); }
      });
      const dl = sub(op, 0.25, 0.55) * (1 - sub(ph, 0.6, 1));
      if (dl > 0) T(g, 660, 120, "滴入" + an, { size: 19, anchor: "middle", fill: "main", halo: false, opacity: dl });
      if (lab > 0){
        T(g, 598, lev + 50, "变红", { size: 21, weight: 600, fill: "key", halo: false, opacity: lab });
        T(g, 798, lev + 50, "不变色", { size: 21, weight: 600, fill: "key", halo: false, opacity: lab });
      }
      return;
    }
    if (P.prop === "metal" || P.prop === "oxide"){
      const x = 610, top = 150, w = 62, h = 250, lev = top + 110, yb = top + h - 6, rust = P.prop === "oxide" ? 1 - ease(ph) : 0;
      const go = clamp(op * 3, 0, 1), slide = ease(sub(op, 0.3, 0.65)), fill = sub(op, 0.65, 1);
      const gg = S(g, "g", { opacity: go });
      if (fill > 0){ liquid(gg, x, top, w, h, lerp(yb, lev, ease(fill)), "liquid");
        if (ph > 0) liquid(gg, x, top, w, h, lev, P.prop === "metal" ? C.green : C.yellow, { opacity: P.prop === "metal" ? ease(ph) * 0.9 : ease(ph) }); }
      // 铁钉滑进试管
      const yN = lerp(top - 150, top + 26, slide);
      if (slide > 0 || op > 0.3) nail(gg, x - 12, yN, 22, yN + 190, P.prop === "oxide" ? rust : 0);
      if (P.prop === "metal" && ph > 0) bubbles(gg, x - 14, x + 14, top + 200, lev + 6, 9, ph * 2.2, { opacity: clamp(ph * 4, 0, 1) });
      tube(gg, x, top, w, h);
      // 标注
      const nm = P.prop === "metal" ? "铁钉" : "生锈的铁钉";
      leader(gg, [x - 18, top + 80], [x - 92, top + 62], { opacity: sub(op, 0.5, 0.8) });
      T(gg, x - 98, top + 68, nm, { size: 19, anchor: "end", halo: false, opacity: sub(op, 0.5, 0.8) });
      leader(gg, [x + 24, lev + 18], [x + 82, lev + 18], { opacity: fill });
      T(gg, x + 88, lev + 24, an, { size: 19, halo: false, opacity: fill });
      if (lab > 0){
        if (P.prop === "metal"){
          T(gg, x + 88, lev + 62, "溶液变成浅绿色", { size: 20, weight: 600, fill: "key", halo: false, opacity: lab });
          leader(gg, [x + 14, top + 175], [x + 82, top + 205], { opacity: lab });
          T(gg, x + 88, top + 211, "产生气泡", { size: 20, weight: 600, fill: "key", halo: false, opacity: lab });
        } else {
          T(gg, x + 88, lev + 62, "溶液变成黄色", { size: 20, weight: 600, fill: "key", halo: false, opacity: lab });
          leader(gg, [x - 16, top + 140], [x - 92, top + 160], { opacity: lab });
          T(gg, x - 98, top + 166, "铁锈溶解", { size: 20, weight: 600, fill: "key", anchor: "end", halo: false, opacity: lab });
        }
      }
      return;
    }
    if (P.prop === "base"){
      const x = 610, top = 176, w = 56, h = 220, lev = top + 100 - 18 * ease(ph);
      const gg = S(g, "g", { opacity: clamp(op * 3, 0, 1) });
      liquid(gg, x, top, w, h, lev, "liquid");
      const red = sub(op, 0.2, 0.45) * (1 - ease(ph));
      if (red > 0) liquid(gg, x, top, w, h, lev, C.phph, { opacity: red });
      tube(gg, x, top, w, h);
      const dOp = sub(op, 0.5, 0.75);
      if (dOp > 0){
        dropper(g, x, top - 22, { opacity: dOp });
        for (let j = 0; j < 3; j++) drop(g, x, top - 18, lev, ((ph * 5 + j / 3) % 1) * (ph > 0 && ph < 1 ? 1 : 0), "liquid");
        T(g, x + 24, top - 84, an, { size: 19, fill: "main", halo: false, opacity: dOp });
      }
      T(gg, x, top + h + 32, "滴有酚酞的氢氧化钠溶液", { size: 18, anchor: "middle", halo: false, opacity: sub(op, 0.2, 0.5) });
      if (lab > 0){
        leader(gg, [x + 26, lev + 40], [x + 76, lev + 40], { opacity: lab });
        T(gg, x + 82, lev + 36, "红色逐渐褪去", { size: 20, weight: 600, fill: "key", halo: false, opacity: lab });
        T(gg, x + 82, lev + 64, "最后变成无色", { size: 20, weight: 600, fill: "key", halo: false, opacity: lab });
      }
      return;
    }
    // 碳酸钠 + 酸，气体通入澄清石灰水
    const x1 = 520, x2 = 760, t1 = 176, h1 = 220, w1 = 54, t2 = 206, h2 = 190, w2 = 50, lev1 = t1 + 120, lev2 = t2 + 74;
    const go = clamp(op * 3, 0, 1), fill = sub(op, 0.3, 0.6), conn = sub(op, 0.6, 1);
    const gg = S(g, "g", { opacity: go });
    // 碳酸钠粉末（白色固体）
    const yb1 = t1 + h1 - 3;
    S(gg, "path", { d: `M${x1 - 20} ${yb1 - 14} Q${x1} ${yb1 - 30 + 16 * ease(ph)} ${x1 + 20} ${yb1 - 14} A20 20 0 0 1 ${x1 - 20} ${yb1 - 14} Z`, fill: "bg", stroke: "ink", "stroke-width": 1.4, opacity: 1 - 0.7 * ease(ph) });
    if (fill > 0) liquid(gg, x1, t1, w1, h1, lerp(yb1, lev1, ease(fill)), "liquid", { opacity: 0.85 });
    if (ph > 0) bubbles(gg, x1 - 18, x1 + 18, yb1 - 10, lev1 + 4, 12, ph * 2.4, { opacity: clamp(ph * 4, 0, 1) });
    tube(gg, x1, t1, w1, h1);
    liquid(gg, x2, t2, w2, h2, lev2, "liquid");
    if (ph > 0){ liquid(gg, x2, t2, w2, h2, lev2, C.turbid, { opacity: 0.85 * ease(sub(ph, 0.25, 1)) });
      for (let i = 0; i < 14; i++) S(gg, "circle", { cx: x2 - 16 + ((i * 0.37) % 1) * 32, cy: lev2 + 12 + ((i * 0.61) % 1) * (h2 - 74 - 34), r: 1.6, fill: "aux", opacity: ease(sub(ph, 0.25, 1)) }); }
    tube(gg, x2, t2, w2, h2);
    if (conn > 0){
      const cg = S(gg, "g", { opacity: ease(conn) });
      S(cg, "rect", { x: x1 - w1 / 2 - 2, y: t1 - 10, width: w1 + 4, height: 24, rx: 3, fill: "shade", stroke: "ink", "stroke-width": 2 });
      S(cg, "path", { d: `M${x1} ${t1 + 12} L${x1} ${t1 - 60} Q${x1} ${t1 - 72} ${x1 + 12} ${t1 - 72} L${x2 - 12} ${t1 - 72} Q${x2} ${t1 - 72} ${x2} ${t1 - 60} L${x2} ${t2 + h2 - 46}`, fill: "none", stroke: "ink", "stroke-width": 7, "stroke-linejoin": "round" });
      S(cg, "path", { d: `M${x1} ${t1 + 12} L${x1} ${t1 - 60} Q${x1} ${t1 - 72} ${x1 + 12} ${t1 - 72} L${x2 - 12} ${t1 - 72} Q${x2} ${t1 - 72} ${x2} ${t1 - 60} L${x2} ${t2 + h2 - 46}`, fill: "none", stroke: "bg", "stroke-width": 3, "stroke-linejoin": "round" });
    }
    if (ph > 0) bubbles(gg, x2 - 6, x2 + 6, t2 + h2 - 44, lev2 + 4, 4, ph * 3, { opacity: clamp(ph * 4, 0, 1) });
    T(gg, x1, t1 + h1 + 32, "碳酸钠 + " + an, { size: 18, anchor: "middle", halo: false, opacity: sub(op, 0.3, 0.6) });
    T(gg, x2, t1 + h1 + 32, "澄清石灰水", { size: 18, anchor: "middle", halo: false });
    if (lab > 0){
      T(gg, x1 + 44, lev1 + 52, "产生大量气泡", { size: 20, weight: 600, fill: "key", halo: false, opacity: lab });
      T(gg, x2 + 38, lev2 + 46, "变浑浊", { size: 20, weight: 600, fill: "key", halo: false, opacity: lab });
    }
  }

  /* 方程式：左边 ═ 右边，居中在 cx */
  function equation(g, cx, y, left, right, o = {}){
    const gg = S(g, "g", { opacity: o.opacity }), size = o.size || 30;
    const a = T(gg, 0, y, left, { size, weight: 600, halo: false }); let x = a.getComputedTextLength() + 12;
    const eqW = 46;
    S(gg, "line", { x1: x, y1: y - size * 0.42, x2: x + eqW, y2: y - size * 0.42, stroke: "ink", "stroke-width": 2.4 });
    S(gg, "line", { x1: x, y1: y - size * 0.2, x2: x + eqW, y2: y - size * 0.2, stroke: "ink", "stroke-width": 2.4 }); x += eqW + 12;
    const b = T(gg, x, y, right, { size, weight: 600, halo: false }); x += b.getComputedTextLength();
    gg.setAttribute("transform", `translate(${cx - x / 2},0)`);
    return gg;
  }

  return {
    id: "chem-acid-properties", subject: "化学", module: "酸和碱", title: "酸的化学性质",
    desc: "酸的五条化学性质（与指示剂、活泼金属、金属氧化物、碱、某些盐作用）。选一条性质和一种酸（稀盐酸 / 稀硫酸），演示实验操作、现象、方程式和应用，最后说明酸有通性是因为溶液中都有 H⁺。",
    kps: ["酸的化学性质（通性）", "酸与指示剂作用", "酸与金属、金属氧化物反应（除铁锈）", "中和反应", "酸与碳酸盐反应", "酸具有通性的原因"],
    params: [
      { key: "prop", label: "性质", values: ["indicator", "metal", "oxide", "base", "salt"], names: ["与指示剂作用", "与活泼金属（铁）", "与金属氧化物（铁锈）", "与碱（氢氧化钠）", "与某些盐（碳酸钠）"] },
      { key: "acid", label: "酸", values: ["HCl", "H2SO4"], names: ["稀盐酸", "稀硫酸"] } ],
    presets: [
      { name: "除铁锈（稀盐酸）", p: { prop: "oxide", acid: "HCl" } },
      { name: "与指示剂作用", p: { prop: "indicator", acid: "HCl" } },
      { name: "铁与稀硫酸", p: { prop: "metal", acid: "H2SO4" } },
      { name: "中和反应（稀硫酸）", p: { prop: "base", acid: "H2SO4" } },
      { name: "与碳酸钠反应", p: { prop: "salt", acid: "HCl" } } ],
    stepNames: ["五条通性", "实验操作", "实验现象", "规律与方程式", "应用", "通性的原因"],
    caption(P, s){
      const D = info(P), A = D.A;
      switch (s){
        case 0: return `酸有五条相似的化学性质：能与指示剂、活泼金属、金属氧化物、碱和某些盐作用。这里看<b>与${NODES[D.node].title}</b>的反应。`;
        case 1: return D.op;
        case 2: return D.ph;
        case 3: return D.ruleCap;
        case 4: return D.appCap;
        default: return `不同的酸为什么有相似的化学性质？因为酸溶液中都含有<b>氢离子 H<sup>+</sup></b>。${A.name}中有 H<sup>+</sup> 和 ${A.anionH}。`;
      }
    },
    draw(g, P, s, k){
      const D = info(P), A = D.A;
      T(g, 24, 38, "酸的化学性质", { size: 27, fill: "main", weight: 600, halo: false });
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      const o = overview(g, D, a0, ease(sub(a1, 0, 0.4)), sub(a5, 0.3, 0.7));
      if (s === 0) pulse(g, [o.cx, o.cy], sub(a0, 0.85, 1) > 0 && k < 1 ? sub(a0, 0.85, 1) : 0, "key", 60);
      // 实验
      const op = sub(a1, 0.35, 1);
      if (op > 0) experiment(g, P, D, op, a2, sub(a2, 0.55, 1));
      // 规律与方程式
      if (a3 > 0){
        if (D.eq){
          T(g, 480, 468, D.rule, { size: 21, anchor: "middle", fill: "main", weight: 600, halo: false, opacity: sub(a3, 0, 0.4) });
          equation(g, 480, 516, D.eq[0], D.eq[1], { opacity: sub(a3, 0.3, 1) });
        } else T(g, 480, 506, D.eqText, { size: 26, anchor: "middle", weight: 600, halo: false, opacity: sub(a3, 0, 0.6) });
      }
      if (a4 > 0) T(g, 480, 566, "应用：" + D.app, { size: 20, anchor: "middle", fill: "ok", weight: 600, halo: false, opacity: a4 });
      // 共同原因：溶液中的离子
      if (a5 > 0){
        const gg = S(g, "g", { opacity: sub(a5, 0, 0.4) }), y0 = 338;
        S(gg, "rect", { x: 22, y: y0, width: 334, height: 94, rx: 10, fill: "soft", stroke: "aux", "stroke-width": 1.4 });
        T(gg, 36, y0 + 26, A.name + "中：", { size: 17, halo: false });
        T(gg, 120, y0 + 26, "（水分子没有画出）", { size: 15, fill: "aux", halo: false });
        const ions = []; const nH = A.nH, nA = A.nA;
        for (let i = 0, a = 0, h = 0; i < nH + nA; i++){ if ((h * nA <= a * nH) && h < nH){ ions.push("H"); h++; } else { ions.push("A"); a++; } }
        const big = P.acid === "H2SO4", wsum = ions.reduce((t, e) => t + (e === "H" ? 36 : big ? 50 : 38) + 8, -8);
        let x = 189 - wsum / 2;
        ions.forEach((e, i) => {
          const r = e === "H" ? 17 : big ? 24 : 18, cx = x + r, cy = y0 + 62 + (i % 2 ? 3 : -3), t = sub(a5, 0.1 + i * 0.05, 0.4 + i * 0.05);
          if (t > 0){
            S(gg, "circle", { cx, cy, r: r * ease(t), fill: e === "H" ? "aH" : A.aCol, stroke: e === "H" && a5 >= 0.7 ? "key" : "ink", "stroke-width": e === "H" && a5 >= 0.7 ? 3 : 1.8 });
            if (t >= 1) T(gg, cx, cy + 5, e === "H" ? "H^{+}" : A.anion, { size: 15, anchor: "middle", weight: 600, fill: e === "H" ? "tH" : "tX", halo: false });
          }
          x += 2 * r + 8;
        });
      }
    }
  };
})());
