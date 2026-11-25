/* 行程问题的线段图：相遇与追及 */
JY.register((() => {
  const { S, T, vis, sub, ease, easeOut, clamp, lerp, num, rat, numH, numFrac, seg, dot, arrow, pulse } = JY;
  const UNITS = { "km/h": { d: "km", t: "h", per: "每小时" }, "m/min": { d: "m", t: "min", per: "每分钟" }, "m/s": { d: "m", t: "s", per: "每秒" } };
  const XA = 110, XB = 850, YR = 284, Y1 = YR - 48, Y2 = YR + 58, YD = YR - 116;   // 路线、甲的路程线、乙的路程线、全程（相距）标注线
  const YL1 = 440, YL2 = 492, YL3 = 542;                                         // 下方三行文字
  const dec2 = x => Math.abs(x * 100 - Math.round(x * 100)) < 1e-7;
  /* 数的写法：两位以内的小数照写；简单分数写成分数；其余约等于 */
  const fS = x => dec2(x) ? { eq: "=", s: num(x) } : rat(x, 30) ? { eq: "=", s: numFrac(x, 30) } : { eq: "≈", s: num(x) };
  const fH = x => dec2(x) ? { eq: "=", s: num(x) } : rat(x, 30) ? { eq: "=", s: numH(x, 30) } : { eq: "≈", s: num(x) };
  /* 第 3 步演示的一段时间：能取 1 个时间单位就取 1，否则取 1、2、5 系列里不超过总时间一半的整齐数 */
  const cf = v => v === 1 ? "" : num(v);                                          // 系数 1 不写
  function niceT(t){
    if (t >= 1 / 0.6 && t <= 1 / 0.15) return 1;
    const c = []; for (let e = -4; e <= 4; e++) for (const m of [1, 2, 5]) c.push(Math.round(m * 10 ** e * 1e6) / 1e6);
    c.sort((a, b) => b - a); return c.find(x => x <= 0.5 * t + 1e-12 && x >= 0.15 * t) || t / 2;
  }
  function build(P){
    const meet = P.type === "meet", v1 = P.v1, v2 = P.v2, d = P.d, U = UNITS[P.unit || "km/h"];
    const t = meet ? d / (v1 + v2) : d / (v1 - v2), s1 = v1 * t, s2 = v2 * t;
    const L = meet ? d : s1, X = x => XA + (XB - XA) * x / L;                      // 线段图比例：相遇画全程，追及画到追上的地点
    const p1 = tau => X(v1 * tau), p2 = tau => meet ? X(d - v2 * tau) : X(d + v2 * tau);
    return { meet, v1, v2, d, U, t, s1, s2, X, p1, p2, t1: niceT(t), xB: X(d), xC: X(s1) };
  }
  /* 居中写字，但整段不出舞台 */
  function tc(g, cx, y, s, o){
    const t = T(g, cx, y, s, { ...o, anchor: "middle" });
    let w = 0; try { w = t.getComputedTextLength(); } catch (e){}
    const x = clamp(cx, 26 + w / 2, 934 - w / 2); if (x !== cx) t.setAttribute("x", x);
    return t;
  }

  return {
    id: "math-eq-travel", subject: "数学", module: "方程与不等式", title: "行程问题的线段图",
    desc: "相遇或追及问题：给出两人速度和相距路程，按真实速度比画线段图和两人的运动，找出等量关系，列一元一次方程求出时间和地点。",
    kps: ["一元一次方程的应用（行程问题）", "相遇问题：路程和 = 总路程", "追及问题：路程差 = 相距路程", "速度和、速度差"],
    params: [
      { key: "type", label: "类型", values: ["meet", "chase"], names: ["相遇（相向而行）", "追及（同向，乙在前）"] },
      { key: "v1", label: "甲的速度", min: 1, max: 120, step: 1 },
      { key: "v2", label: "乙的速度", min: 1, max: 120, step: 1 },
      { key: "d", label: "相距路程", min: 10, max: 1000, step: 10 },
      { key: "unit", label: "单位", values: ["km/h", "m/min", "m/s"], names: ["千米、小时", "米、分钟", "米、秒"], optional: true } ],
    presets: [
      { name: "相遇问题", p: { type: "meet", v1: 60, v2: 40, d: 360, unit: "km/h" } },
      { name: "追及问题", p: { type: "chase", v1: 60, v2: 40, d: 50, unit: "km/h" } },
      { name: "步行相遇（米、分钟）", p: { type: "meet", v1: 70, v2: 50, d: 960, unit: "m/min" } },
      { name: "跑步追及（米、秒）", p: { type: "chase", v1: 6, v2: 4, d: 100, unit: "m/s" } },
      { name: "时间是分数", p: { type: "meet", v1: 45, v2: 30, d: 200, unit: "km/h" } },
      { name: "填错的例子（追及时甲更慢）", p: { type: "chase", v1: 40, v2: 60, d: 50, unit: "km/h" }, bad: true } ],
    validate(P){
      const hi = Math.max(P.v1, P.v2), lo = Math.min(P.v1, P.v2);
      if (P.type === "chase" && P.v1 <= P.v2) return `追及问题里后面的甲必须比前面的乙快：现在甲 ${num(P.v1)}、乙 ${num(P.v2)}，甲永远追不上。请让 v1 大于 v2（或把两人对调）。`;
      if (hi > lo * 6) return `两人速度相差太大（${num(hi)} 是 ${num(lo)} 的 ${num(hi / lo, 1)} 倍），慢的那段在线段图上太短画不清。请让快的速度不超过慢的 6 倍。`;
      if (P.type === "chase" && P.v1 > 8 * (P.v1 - P.v2)) return `甲只比乙快一点（${num(P.v1)} 对 ${num(P.v2)}），相距的那一小段在线段图上太短画不清。请让乙的速度不超过甲的 7/8。`;
      return null;
    },
    stepNames: ["画线段图", "同时出发", "行进中", "相遇或追上", "找等量关系", "列方程求解"],
    caption(P, s){
      const B = build(P), { meet, v1, v2, d, U } = B, du = U.d, tu = U.t;
      const x = fH(B.t), sC = fH(B.s1);
      switch (s){
        case 0: return meet ? `<i>A</i>、<i>B</i> 两地相距 ${num(d)} ${du}。先画一条线段表示全程，左端是 <i>A</i> 地，右端是 <i>B</i> 地。`
          : `乙在甲前方 ${num(d)} ${du} 处。画线段图：甲在 <i>A</i> 地，乙在 <i>B</i> 地，<i>AB</i> = ${num(d)} ${du}。`;
        case 1: return meet ? `甲从 <i>A</i>、乙从 <i>B</i> 同时出发，<b>相向而行</b>：甲${U.per}行 ${num(v1)} ${du}，乙${U.per}行 ${num(v2)} ${du}。`
          : `甲、乙同时出发，<b>同向而行</b>：甲${U.per}行 ${num(v1)} ${du}，乙${U.per}行 ${num(v2)} ${du}，甲比乙快。`;
        case 2: { const t1 = num(B.t1);
          return meet ? `${t1} ${tu} 后甲行 ${num(v1 * B.t1)} ${du}，乙行 ${num(v2 * B.t1)} ${du}。两人${U.per}共靠近 ${num(v1 + v2)} ${du}，这是<b>速度和</b>。`
            : `${t1} ${tu} 后甲行 ${num(v1 * B.t1)} ${du}，乙行 ${num(v2 * B.t1)} ${du}。甲${U.per}追近 ${num(v1 - v2)} ${du}，这是<b>速度差</b>。`; }
        case 3: return meet ? `两人在 <i>C</i> 点相遇，所用时间相同。设出发 <i>x</i> ${tu} 后相遇，甲行 ${cf(v1)}<i>x</i> ${du}，乙行 ${cf(v2)}<i>x</i> ${du}。`
          : `甲在 <i>C</i> 点追上乙，所用时间相同。设出发 <i>x</i> ${tu} 后追上，甲行 ${cf(v1)}<i>x</i> ${du}，乙行 ${cf(v2)}<i>x</i> ${du}。`;
        case 4: return meet ? `看线段图：两段路程合起来正好是全程，即 <b>甲行的路程 + 乙行的路程 = 全程</b>。`
          : `看线段图：甲比乙多走的正好是 <i>AB</i>，即 <b>甲行的路程 − 乙行的路程 = 相距的路程</b>。`;
        default: return `列方程 ${cf(v1)}<i>x</i> ${meet ? "+" : "−"} ${cf(v2)}<i>x</i> = ${num(d)}，解得 <b><i>x</i> ${x.eq} ${x.s}</b>。${meet ? "相遇点" : "追上时"}离 <i>A</i> 地 ${sC.eq === "=" ? "" : "约 "}${sC.s} ${du}。`;
      }
    },
    draw(g, P, s, k){
      const B = build(P), { meet, v1, v2, d, U, X, p1, p2, xB, xC } = B, du = U.d, tu = U.t;
      const a0 = vis(s, k, 0), a1 = vis(s, k, 1), a2 = vis(s, k, 2), a3 = vis(s, k, 3), a4 = vis(s, k, 4), a5 = vis(s, k, 5);
      T(g, 24, 38, meet ? "行程问题·相遇" : "行程问题·追及", { size: 27, fill: "main", weight: 600, halo: false });

      // 第 1 步：线段图（路线、地名、全程或相距）
      const roadEnd = meet ? XB : XB + 46;
      if (meet) seg(g, [XA, YR], [XB, YR], { width: 3, progress: ease(sub(a0, 0, 0.5)) });
      else if (sub(a0, 0, 0.5) > 0) arrow(g, XA, YR, lerp(XA, roadEnd, ease(sub(a0, 0, 0.5))), YR, "ink", 3, { head: 12 });
      [XA, xB].forEach(x => seg(g, [x, YR - 8], [x, YR + 8], { width: 2.4, opacity: sub(a0, 0.3, 0.6) }));
      T(g, XA, YR + 36, "`A`", { size: 20, anchor: "middle", opacity: sub(a0, 0.3, 0.6) });
      T(g, xB, YR + 36, "`B`", { size: 20, anchor: "middle", opacity: sub(a0, 0.3, 0.6) });
      const ad = sub(a0, 0.5, 1);
      if (ad > 0){
        const gd = S(g, "g", { opacity: ad });
        seg(gd, [XA, YD], [xB, YD], { width: 2, color: a4 > 0 && s === 4 ? "key" : "ink" });
        [XA, xB].forEach(x => seg(gd, [x, YD - 7], [x, YD + 7], { width: 2 }));
        tc(gd, (XA + xB) / 2, YD - 13, (meet ? "全程 " : "相距 ") + num(d) + " " + du, { size: 20, fill: s >= 4 ? "key" : "ink", weight: s >= 4 ? 600 : 400 });
      }

      // 时间：第 3 步走到 t1，第 4 步走到相遇（追上）。匀速，所以按时间线性
      const tau = s < 2 ? 0 : s === 2 ? B.t1 * k : s === 3 ? lerp(B.t1, B.t, k) : B.t;
      const x1 = p1(tau), x2 = p2(tau), x2s = meet ? XB : xB;

      // 第 2 步：图例 + 出发方向
      if (a1 > 0){
        const gl = S(g, "g", { opacity: sub(a1, 0.3, 0.8) });
        const t2 = T(gl, 934, 38, `乙 ${num(v2)} ${du}/${tu}`, { size: 20, anchor: "end", fill: "alt", weight: 600, halo: false });
        let w2 = 120; try { w2 = t2.getComputedTextLength(); } catch (e){}
        dot(gl, [934 - w2 - 12, 31], { r: 6, color: "alt" });
        const t1 = T(gl, 934 - w2 - 34, 38, `甲 ${num(v1)} ${du}/${tu}`, { size: 20, anchor: "end", fill: "main", weight: 600, halo: false });
        let w1 = 120; try { w1 = t1.getComputedTextLength(); } catch (e){}
        dot(gl, [934 - w2 - 34 - w1 - 12, 31], { r: 6, color: "main" });
        if (s === 1){
          const ar = ease(sub(a1, 0.4, 1));
          if (ar > 0){
            arrow(g, XA, Y1, XA + 64 * ar, Y1, "main", 3);
            arrow(g, x2s, Y2, x2s + (meet ? -64 : 64) * ar, Y2, "alt", 3);
            T(g, XA + 76, Y1 + 7, "甲", { size: 20, fill: "main", weight: 600, opacity: ar });
            T(g, x2s + (meet ? -76 : 76), Y2 + 7, "乙", { size: 20, fill: "alt", weight: 600, anchor: meet ? "end" : "start", opacity: ar });
          }
        }
      }

      // 第 3、4 步：两人走过的路程（带箭头的线），线上写走了多少
      if (a2 > 0){
        const tr = (xs, xe, y, col) => { seg(g, [xs, y - 7], [xs, y + 7], { color: col, width: 2.4 }); if (Math.abs(xe - xs) > 2) arrow(g, xs, y, xe, y, col, 3.6, { head: 12 }); };
        tr(XA, x1, Y1, "main"); tr(x2s, x2, Y2, "alt");
        const numA = s === 2 ? 1 : 1 - sub(a3, 0, 0.3), expA = sub(a3, 0.6, 1);
        if (numA > 0){
          tc(g, (XA + x1) / 2, Y1 - 14, `甲行 ${num(v1 * tau)} ${du}`, { size: 19, fill: "main", opacity: numA });
          tc(g, (x2s + x2) / 2, Y2 + 30, `乙行 ${num(v2 * tau)} ${du}`, { size: 19, fill: "alt", opacity: numA });
        }
        if (expA > 0){
          tc(g, (XA + x1) / 2, Y1 - 14, `甲行 ${cf(v1)}\`x\` ${du}`, { size: 20, fill: "main", weight: 600, opacity: expA });
          tc(g, (x2s + x2) / 2, Y2 + 30, `乙行 ${cf(v2)}\`x\` ${du}`, { size: 20, fill: "alt", weight: 600, opacity: expA });
        }
        // 下方说明：这一段时间里的速度和（差）
        const o2 = a2 * (1 - a3);
        if (o2 > 0.01){
          const t1 = num(B.t1), y1 = num(v1 * B.t1), y2 = num(v2 * B.t1);
          tc(g, 480, YL1, meet ? `${t1} ${tu} 后：甲行 ${y1} ${du}，乙行 ${y2} ${du}，共靠近 ${num((v1 + v2) * B.t1)} ${du}`
            : `${t1} ${tu} 后：甲行 ${y1} ${du}，乙行 ${y2} ${du}，甲追近了 ${num((v1 - v2) * B.t1)} ${du}`, { size: 22, opacity: o2 * sub(a2, 0.5, 1) });
        }
      }

      // 两个人（点）：甲蓝、乙紫；相遇（追上）后合成一个红点
      if (a1 > 0){
        const r = 8 * easeOut(sub(a1, 0, 0.4));
        dot(g, [x2, YR], { r, color: "alt" });
        dot(g, [x1, YR], { r, color: "main" });
      }

      // 第 4 步：相遇点 / 追上的地点 C
      const ac = s > 3 ? 1 : s === 3 ? sub(k, 0.85, 1) : 0;
      if (ac > 0){
        dot(g, [xC, YR], { r: 9, color: "key" });
        if (s === 3) pulse(g, [xC, YR], sub(k, 0.85, 1), "key", 10);
        T(g, xC, YR + 36, "`C`", { size: 20, anchor: "middle", fill: "key", weight: 600, opacity: ac });
        const o3 = ac * (1 - a4);
        if (o3 > 0.01) tc(g, 480, YL1, `${meet ? "相遇" : "追上"}时两人用的时间相同，设为 \`x\` ${tu}`, { size: 22, fill: "key", opacity: o3 });
      }

      // 第 5 步：等量关系
      if (a4 > 0){
        tc(g, 480, YL1, meet ? "甲行的路程 + 乙行的路程 = 全程" : "甲行的路程 − 乙行的路程 = 相距的路程", { size: 24, fill: "key", weight: 600, opacity: a4 });
      }

      // 第 6 步：方程与解
      if (a5 > 0){
        const x = fS(B.t), sc = fS(B.s1);
        tc(g, 480, YL2, `${cf(v1)}\`x\` ${meet ? "+" : "−"} ${cf(v2)}\`x\` = ${num(d)}`, { size: 27, weight: 600, opacity: sub(a5, 0, 0.45) });
        tc(g, 480, YL3, `\`x\` ${x.eq} ${x.s}，\`AC\` = ${cf(v1)}\`x\` ${sc.eq} ${sc.s} ${du}`, { size: 24, fill: "ok", weight: 600, opacity: sub(a5, 0.5, 1) });
      }
    }
  };
})());
