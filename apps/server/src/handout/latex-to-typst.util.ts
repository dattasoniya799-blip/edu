/**
 * LaTeX (含 \ce{} 化学式、\xlongequal、\xrightarrow、\overset、物理单位与 HTML <table>)
 * → Typst 出版级标记与数学公式转换器
 *
 * 核心保障：
 * 1. 自动记号隔离（appendMathToken）：彻底杜绝 -asqrt(a)、a7、U_LI_L、hcases(...)、Deltaupright(...) 粘连报错
 * 2. 平行符号防护：数学内 // 统一映射为 parallel，正文内非协议 // 映射为 ∥，绝不触发 Typst 行注释吞掉闭合 $
 * 3. 无底数混合上下标预处理：m$^2$、cm$^3$、kg/m$^3$、R$_1$、10$^{-5}$ 自动并入同一数学块，孤立上下标兜底挂载空原子 ""
 * 4. 空根号与占位符：\sqrt{} / \sqrt{\ } / \sqrt{~} / \sqrt{\phantom{a}} → sqrt(space.en)
 * 5. 高频化学/几何宏：\xlongequal、\xrightarrow、\xrightleftharpoons、\overset{\frown}、\widehat、\overparen、\mathrm 物理单位精准渲染，未知宏剥除反斜杠命令名绝不裸印
 * 6. HTML <table> 网格解析（含 colspan / rowspan / th 表头着色）与 [图:xxx] 裸占位符清理
 */

const KNOWN_TYPST_MATH_WORDS = new Set([
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'arcsin',
  'arccos',
  'arctan',
  'sinh',
  'cosh',
  'tanh',
  'log',
  'ln',
  'lg',
  'exp',
  'lim',
  'max',
  'min',
  'sup',
  'inf',
  'det',
  'gcd',
  'lcm',
  'mod',
  'deg',
  'dim',
  'arg',
]);

const LATEX_SYMBOL_MAP: Record<string, string> = {
  // 运算与关系
  times: 'times',
  div: 'div',
  cdot: 'dot.op',
  pm: 'plus.minus',
  mp: 'minus.plus',
  ast: '*',
  star: 'star',
  circ: 'degree',
  degree: 'degree',
  le: '<=',
  leq: '<=',
  leqslant: '<=',
  ge: '>=',
  geq: '>=',
  geqslant: '>=',
  neq: '!=',
  ne: '!=',
  approx: 'approx',
  equiv: 'equiv',
  cong: 'tilde.equiv',
  sim: 'tilde',
  propto: 'prop',
  infty: 'infinity',
  // 箭头与可逆符号
  Rightarrow: '=>',
  Leftarrow: 'arrow.l.double',
  Leftrightarrow: '<=>',
  Longrightarrow: 'arrow.r.double.long',
  Longleftarrow: 'arrow.l.double.long',
  Longleftrightarrow: 'arrow.l.r.double.long',
  iff: '<=>',
  implies: '=>',
  rightarrow: '->',
  longrightarrow: 'arrow.r.long',
  to: '->',
  leftarrow: '<-',
  longleftarrow: 'arrow.l.long',
  gets: '<-',
  leftrightarrow: '<->',
  longleftrightarrow: 'arrow.l.r.long',
  uparrow: 'arrow.t',
  downarrow: 'arrow.b',
  rightleftharpoons: 'harpoons.rtlb',
  leftrightharpoons: 'harpoons.ltrb',
  rightleftarrows: 'arrows.rl',
  leftrightarrows: 'arrows.lr',
  // 逻辑与集合
  because: 'because',
  therefore: 'therefore',
  forall: 'forall',
  exists: 'exists',
  in: 'in',
  notin: 'notin',
  ni: 'in.rev',
  subset: 'subset',
  subseteq: 'subset.eq',
  supset: 'supset',
  supseteq: 'supset.eq',
  cup: 'union',
  cap: 'sect',
  emptyset: 'emptyset',
  varnothing: 'emptyset',
  // 几何与物理
  angle: 'angle',
  measuredangle: 'angle.arc',
  triangle: 'triangle.stroked.t',
  bigtriangleup: 'triangle.stroked.t',
  square: 'square.stroked',
  Box: 'square.stroked',
  lozenge: 'lozenge.stroked',
  diamond: 'diamond.stroked',
  frown: 'paren.t',
  smile: 'paren.b',
  perp: 'perp',
  parallel: 'parallel',
  odot: 'dot.circle',
  oplus: 'plus.circle',
  otimes: 'times.circle',
  // 微积分与大型算符
  sum: 'sum',
  prod: 'product',
  int: 'integral',
  partial: 'diff',
  nabla: 'nabla',
  cdots: 'dots.c',
  ldots: 'dots.h',
  dots: 'dots',
  vdots: 'dots.v',
  ddots: 'dots.down',
  // 常见函数
  sin: 'sin',
  cos: 'cos',
  tan: 'tan',
  cot: 'cot',
  sec: 'sec',
  csc: 'csc',
  arcsin: 'arcsin',
  arccos: 'arccos',
  arctan: 'arctan',
  sinh: 'sinh',
  cosh: 'cosh',
  tanh: 'tanh',
  log: 'log',
  ln: 'ln',
  lg: 'lg',
  exp: 'exp',
  lim: 'lim',
  max: 'max',
  min: 'min',
  sup: 'sup',
  inf: 'inf',
  det: 'det',
  gcd: 'gcd',
  // 希腊字母（小写）
  alpha: 'alpha',
  beta: 'beta',
  gamma: 'gamma',
  delta: 'delta',
  epsilon: 'epsilon',
  varepsilon: 'epsilon.alt',
  zeta: 'zeta',
  eta: 'eta',
  theta: 'theta',
  vartheta: 'theta.alt',
  iota: 'iota',
  kappa: 'kappa',
  lambda: 'lambda',
  mu: 'mu',
  nu: 'nu',
  xi: 'xi',
  pi: 'pi',
  varpi: 'pi.alt',
  rho: 'rho',
  varrho: 'rho.alt',
  sigma: 'sigma',
  varsigma: 'sigma.alt',
  tau: 'tau',
  upsilon: 'upsilon',
  phi: 'phi',
  varphi: 'phi.alt',
  chi: 'chi',
  psi: 'psi',
  omega: 'omega',
  ell: 'ell',
  // 希腊字母（大写）
  Gamma: 'Gamma',
  Delta: 'Delta',
  Theta: 'Theta',
  Lambda: 'Lambda',
  Xi: 'Xi',
  Pi: 'Pi',
  Sigma: 'Sigma',
  Upsilon: 'Upsilon',
  Phi: 'Phi',
  Psi: 'Psi',
  Omega: 'Omega',
  // 定界符、间距与杂项
  lbrace: '\\{',
  rbrace: '\\}',
  vert: '|',
  Vert: '||',
  mid: '|',
  ',': 'thin',
  ';': 'med',
  ':': 'med',
  '!': '',
  ' ': ' ',
  quad: 'quad',
  qquad: 'wide',
  '%': '%',
  '{': '\\{',
  '}': '\\}',
  '&': '&',
  $: '\\$',
  '#': '\\#',
  _: '\\_',
};

const UNICODE_MATH_REPLACEMENTS: Record<string, string> = {
  '×': ' times ',
  '÷': ' div ',
  '±': ' plus.minus ',
  '∓': ' minus.plus ',
  '·': ' dot.op ',
  '≤': ' <= ',
  '≥': ' >= ',
  '≠': ' != ',
  '≈': ' approx ',
  '≡': ' equiv ',
  '≌': ' tilde.equiv ',
  '∽': ' tilde ',
  '°': ' degree ',
  '℃': ' degree "C" ',
  '△': ' triangle.stroked.t ',
  '∠': ' angle ',
  '⊥': ' perp ',
  '∥': ' parallel ',
  '∵': ' because ',
  '∴': ' therefore ',
  '∞': ' infinity ',
  '∈': ' in ',
  '∉': ' notin ',
  '∪': ' union ',
  '∩': ' sect ',
  '∅': ' emptyset ',
  '→': ' -> ',
  '←': ' <- ',
  '↔': ' <-> ',
  '⇒': ' => ',
  '⇔': ' <=> ',
  '↑': ' arrow.t ',
  '↓': ' arrow.b ',
  '²': '^(2) ',
  '³': '^(3) ',
  α: ' alpha ',
  β: ' beta ',
  γ: ' gamma ',
  δ: ' delta ',
  ε: ' epsilon ',
  θ: ' theta ',
  λ: ' lambda ',
  μ: ' mu ',
  π: ' pi ',
  ρ: ' rho ',
  σ: ' sigma ',
  φ: ' phi ',
  ω: ' omega ',
  Δ: ' Delta ',
  Ω: ' Omega ',
};

const NON_BASE_MATH_TOKENS = new Set([
  '',
  '(',
  '[',
  '\\{',
  '+',
  '-',
  '*',
  '/',
  '=',
  '<',
  '>',
  '<=',
  '>=',
  '!=',
  '->',
  '<-',
  '<->',
  '=>',
  '<=>',
  'arrow.r.long',
  'arrow.l.long',
  'arrow.l.r.long',
  'harpoons.rtlb',
  'harpoons.ltrb',
  'arrows.rl',
  'arrows.lr',
  ',',
  ';',
  ':',
  '&',
  '\\',
  'times',
  'div',
  'dot.op',
  'plus.minus',
  'minus.plus',
  'approx',
  'equiv',
  'tilde.equiv',
  'tilde',
  'prop',
  'because',
  'therefore',
  'in',
  'notin',
  'subset',
  'subset.eq',
  'supset',
  'supset.eq',
  'union',
  'sect',
  'perp',
  'parallel',
  'angle',
  'angle.arc',
]);

const SINGLE_LETTER_UNITS = new Set(['m', 's', 'g', 'L', 'A', 'V', 'W', 'J', 'N', 'C']);

const STYLING_IGNORE_CMDS = new Set([
  'displaystyle',
  'textstyle',
  'scriptstyle',
  'scriptscriptstyle',
  'limits',
  'nolimits',
  'small',
  'large',
  'Large',
  'bf',
  'it',
  'cal',
  'allowbreak',
  'noindent',
]);

/** Typst 字符串字面量 `"..."` 内部转义 */
export function escapeTypstString(raw: string): string {
  return String(raw ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '');
}

/** 清理《53》语料中的 `[图:xxx]` 裸占位符 */
export function cleanBareFigureTags(raw: string): string {
  if (!raw) return '';
  return String(raw)
    .replace(/^[ \t]*\[图:[^\]]+\][ \t]*\r?\n?/gm, '')
    .replace(/\[图:[^\]]+\]/g, '')
    .replace(/\n{3,}/g, '\n\n');
}

/**
 * 普通 Typst 标记正文安全转义：
 * - 非协议裸 `//` 先映射为几何平行号 `∥`
 * - 转义 \, #, *, _, $, @, <, >, [, ], `, ~, =, /, 以及行首 +/- 防止列表/标题/注释注入
 */
export function escapeTypstText(raw: string): string {
  if (!raw) return '';
  const normalized = String(raw)
    .replace(/\r\n?/g, '\n')
    .replace(/(^|[^:])\/\/+/g, '$1∥');
  let out = '';
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    switch (ch) {
      case '\\':
      case '#':
      case '*':
      case '_':
      case '$':
      case '@':
      case '<':
      case '>':
      case '[':
      case ']':
      case '`':
      case '~':
      case '=':
      case '/':
        out += '\\' + ch;
        break;
      case '-':
      case '+': {
        const prev = i === 0 ? '\n' : normalized[i - 1];
        if (prev === '\n') {
          out += '\\' + ch;
        } else {
          out += ch;
        }
        break;
      }
      default:
        out += ch;
    }
  }
  return out;
}

/** 支持正文中的 `**加粗**` 渲染为 `#strong[...];`（末尾分号终结 `#` 表达式，防止后接 `.如` 或 `(` 被解析成属性/函数调用） */
function renderPlainTextWithBold(raw: string): string {
  if (!raw) return '';
  const parts: string[] = [];
  let last = 0;
  const re = /\*\*([^*\n]+)\*\*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    if (m.index > last) {
      parts.push(escapeTypstText(raw.slice(last, m.index)));
    }
    parts.push(`#strong[${escapeTypstText(m[1])}];`);
    last = m.index + m[0].length;
  }
  if (last < raw.length) {
    parts.push(escapeTypstText(raw.slice(last)));
  }
  return parts.join('');
}

function skipSpaces(s: string, pos: number): number {
  let i = pos;
  while (i < s.length && /\s/.test(s[i])) i++;
  return i;
}

/** 读取 `{...}`（支持嵌套花括号）；若当前位置不是 `{`，返回 null */
function readBracedArg(s: string, pos: number): { value: string; next: number } | null {
  const start = skipSpaces(s, pos);
  if (start >= s.length || s[start] !== '{') return null;
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s[i] === '\\' && i + 1 < s.length) {
      i++;
      continue;
    }
    if (s[i] === '{') depth++;
    else if (s[i] === '}') {
      depth--;
      if (depth === 0) {
        return { value: s.slice(start + 1, i), next: i + 1 };
      }
    }
  }
  return { value: s.slice(start + 1), next: s.length };
}

/** 读取 `[...]`（支持嵌套）；若不是 `[`，返回 null */
function readBracketArg(s: string, pos: number): { value: string; next: number } | null {
  const start = skipSpaces(s, pos);
  if (start >= s.length || s[start] !== '[') return null;
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s[i] === '\\' && i + 1 < s.length) {
      i++;
      continue;
    }
    if (s[i] === '[') depth++;
    else if (s[i] === ']') {
      depth--;
      if (depth === 0) {
        return { value: s.slice(start + 1, i), next: i + 1 };
      }
    }
  }
  return { value: s.slice(start + 1), next: s.length };
}

/** 读取单个数学原子（`{...}` 或 `\cmd` 或单字符） */
function readSingleAtom(s: string, pos: number): { value: string; next: number } {
  const start = skipSpaces(s, pos);
  if (start >= s.length) return { value: '', next: start };
  if (s[start] === '{') {
    const braced = readBracedArg(s, start);
    if (braced) return braced;
  }
  if (s[start] === '\\') {
    const m = s.slice(start).match(/^\\([A-Za-z]+|.)/);
    if (m) return { value: m[0], next: start + m[0].length };
  }
  return { value: s[start], next: start + 1 };
}

/** 包装分数分子/分母 */
function wrapMathGroup(inner: string): string {
  const t = inner.trim();
  if (!t) return '""';
  return `(${t})`;
}

/** 判断根号内部是否为空占位（如 `\sqrt{}`、`\sqrt{\ }`、`\sqrt{~}`、`\sqrt{\phantom{a}}`） */
function isBlankRadicand(raw: string): boolean {
  const cleaned = raw
    .replace(/\\(?:h?v?phantom)\s*\{[^{}]*\}/g, '')
    .replace(/\\(?:quad|qquad|,|;|:|!| )/g, '')
    .replace(/[~\\\s{}]/g, '');
  return cleaned.length === 0;
}

/** 获取 `out` 中最后一个非空白 token */
function getLastNonSpaceToken(out: string[]): string {
  for (let idx = out.length - 1; idx >= 0; idx--) {
    const t = out[idx].trim();
    if (t) return t;
  }
  return '';
}

/** 获取 `out` 末尾字符 */
function getLastChar(out: string[]): string {
  for (let idx = out.length - 1; idx >= 0; idx--) {
    const s = out[idx];
    if (s.length > 0) return s[s.length - 1];
  }
  return '';
}

/**
 * 安全推入 Typst Math 记号，自动在相邻标识符/数字/函数/符号之间补齐空格，
 * 从根源上消灭 `-asqrt(a)`、`a7`、`U_LI_L`、`hcases(...)`、`triangle.stroked.t2C` 等记号粘连报错。
 */
function pushMathToken(out: string[], token: string): void {
  if (!token) return;
  if (token === ' ') {
    if (out.length > 0 && getLastChar(out) !== ' ') {
      out.push(' ');
    }
    return;
  }
  const prevCh = getLastChar(out);
  const firstCh = token[0];
  if (prevCh && prevCh !== ' ') {
    const prevNeedsSep = /[A-Za-z0-9.")\]]/.test(prevCh);
    const nextNeedsSep = /[A-Za-z0-9"#]/.test(firstCh);
    // 防止两个 `/` 拼成 Typst 行注释 `//`，或 `.` 后紧跟字母变成属性访问
    const slashCollision = prevCh === '/' && firstCh === '/';
    const dotCollision = prevCh === '.' && /[A-Za-z]/.test(firstCh);
    if ((prevNeedsSep && nextNeedsSep) || slashCollision || dotCollision) {
      out.push(' ');
    }
  }
  out.push(token);
}

/**
 * 安全挂载上下标 `_(...)` / `^(...)`：
 * - 移除紧邻底数右侧的多余空格，使其紧贴底数
 * - 若左侧无合法底数（孤立上下标如 `$^2$`、`$_1$`），自动补空字符串底数 `""`
 * - 末尾追加安全空格，彻底防止 `A_mB_n`、`P_Lt`、`U_LI_L` 后续字母粘连进上下标
 */
function pushMathScript(out: string[], op: '_' | '^', innerTypst: string): void {
  while (out.length > 0 && out[out.length - 1].trim() === '') {
    out.pop();
  }
  const lastTok = getLastNonSpaceToken(out);
  const lastTrimmed = lastTok.trim();
  const hasAttachableBase =
    lastTrimmed.length > 0 &&
    !NON_BASE_MATH_TOKENS.has(lastTrimmed) &&
    !/[(+\-*/=<>,;:&\\]$/.test(lastTrimmed);

  if (!hasAttachableBase) {
    pushMathToken(out, '""');
  } else if (out.length > 0) {
    out[out.length - 1] = out[out.length - 1].replace(/\s+$/, '');
  }
  const safeInner = innerTypst.trim() || '""';
  out.push(`${op}(${safeInner})`);
  out.push(' ');
}

/** 渲染反应等号/长箭头上方或下方的条件文本（如 `\xlongequal{点燃}`、`\xlongequal{\triangle}`、`\xlongequal{\mathrm{MnO_2}}`） */
function renderExtensibleArrowLabel(condRaw: string | null | undefined): string | null {
  if (!condRaw) return null;
  let c = condRaw.trim();
  if (!c) return null;

  // 将加热三角符号统一替换为美观稳健的 △ 文本字符
  c = c
    .replace(/\\(?:bigtriangleup|triangle|Delta)(?![A-Za-z])/g, '△')
    .replace(/\\(?:quad|qquad|,|;|:| )/g, ' ');

  // 剥离外层纯文本 \text{...} / \mathrm{...}
  c = c.replace(/\\(?:text|textbf|textrm|mbox|mathrm|rm)\s*\{([^{}\\_^]+)\}/g, '$1').trim();
  if (!c) return null;

  // 纯中文/符号/字母文本直接走安全标记输出
  if (!/[\\^_{}]/.test(c)) {
    return `[#text(size: 7pt)[${escapeTypstText(c)}]]`;
  }

  // 含化学下标/公式的条件（如 \mathrm{MnO_2}、300^\circ\mathrm{C}）进入嵌套数学块
  const innerMath = latexMathToTypst(condRaw.replace(/\\(?:bigtriangleup|triangle|Delta)(?![A-Za-z])/g, '△'));
  if (!innerMath) return null;
  return `[#text(size: 7pt)[$${innerMath}$]]`;
}

/** 构建 `\xlongequal[bot]{top}` / `\xrightarrow[bot]{top}` 等可伸展条件符号 */
function buildExtensibleArrow(
  s: string,
  pos: number,
  stretchTarget: string,
): { expr: string; next: number } {
  let cur = pos;
  const botArg = readBracketArg(s, cur);
  if (botArg) cur = botArg.next;
  const topArg = readBracedArg(s, cur);
  if (topArg) cur = topArg.next;

  const topLabel = renderExtensibleArrowLabel(topArg?.value);
  const botLabel = renderExtensibleArrowLabel(botArg?.value);
  const stretched = `stretch(${stretchTarget}, size: #220%)`;

  if (topLabel && botLabel) {
    return { expr: `attach(${stretched}, t: ${topLabel}, b: ${botLabel})`, next: cur };
  }
  if (topLabel) {
    return { expr: `attach(${stretched}, t: ${topLabel})`, next: cur };
  }
  if (botLabel) {
    return { expr: `attach(${stretched}, b: ${botLabel})`, next: cur };
  }
  return { expr: stretched, next: cur };
}

/**
 * 化学式 / 化学方程式 `\ce{...}` 转为 Typst Math 语法
 */
export function ceToTypst(chemRaw: string): string {
  const s = chemRaw.trim();
  if (!s) return '';

  const out: string[] = [];
  let i = 0;

  const isDigit = (c: string) => c >= '0' && c <= '9';
  const isUpper = (c: string) => c >= 'A' && c <= 'Z';
  const isLower = (c: string) => c >= 'a' && c <= 'z';

  while (i < s.length) {
    const ch = s[i];

    if (/\s/.test(ch)) {
      pushMathToken(out, ' ');
      i++;
      continue;
    }

    // 双向平衡箭头 <=> 或 <->
    if (s.startsWith('<=>', i)) {
      i += 3;
      const condTop = readBracketArg(s, i);
      if (condTop) {
        i = condTop.next;
        const topLabel = renderExtensibleArrowLabel(condTop.value);
        if (topLabel) {
          pushMathToken(out, `attach(stretch(harpoons.rtlb, size: #220%), t: ${topLabel})`);
          continue;
        }
      }
      pushMathToken(out, 'harpoons.rtlb');
      continue;
    }

    if (s.startsWith('<->', i)) {
      i += 3;
      pushMathToken(out, '<->');
      continue;
    }

    // 反应箭头 -> 或 ->[条件][下条件]
    if (s.startsWith('->', i)) {
      i += 2;
      const condTop = readBracketArg(s, i);
      if (condTop) {
        i = condTop.next;
        const condBot = readBracketArg(s, i);
        const topLabel = renderExtensibleArrowLabel(condTop.value);
        if (condBot) {
          i = condBot.next;
          const botLabel = renderExtensibleArrowLabel(condBot.value);
          if (topLabel && botLabel) {
            pushMathToken(out, `attach(stretch(->, size: #220%), t: ${topLabel}, b: ${botLabel})`);
            continue;
          }
        }
        if (topLabel) {
          pushMathToken(out, `attach(stretch(->, size: #220%), t: ${topLabel})`);
          continue;
        }
      }
      pushMathToken(out, '->');
      continue;
    }

    if (s.startsWith('<-', i)) {
      i += 2;
      pushMathToken(out, '<-');
      continue;
    }

    // 单独的气体/沉淀符号：空白后的 ^ 或 v
    const prevIsSpaceOrStart = i === 0 || /\s/.test(s[i - 1]);
    const nextIsSpaceOrEnd = i + 1 >= s.length || /\s|[+=]/.test(s[i + 1]);
    if (ch === '^' && prevIsSpaceOrStart && nextIsSpaceOrEnd) {
      pushMathToken(out, 'arrow.t');
      i++;
      continue;
    }
    if (ch === 'v' && prevIsSpaceOrStart && nextIsSpaceOrEnd) {
      pushMathToken(out, 'arrow.b');
      i++;
      continue;
    }

    // 显式上标电荷 ^2-, ^3+, ^+, ^-, ^{2-}
    if (ch === '^') {
      i++;
      if (s[i] === '{') {
        const br = readBracedArg(s, i);
        if (br) {
          i = br.next;
          pushMathScript(out, '^', escapeChemCharge(br.value));
          continue;
        }
      }
      const m = s.slice(i).match(/^(\d*[+-]|[A-Za-z0-9+-])/);
      if (m) {
        i += m[0].length;
        pushMathScript(out, '^', escapeChemCharge(m[0]));
        continue;
      }
      continue;
    }

    // 显式下标 _2, _{n}
    if (ch === '_') {
      i++;
      if (s[i] === '{') {
        const br = readBracedArg(s, i);
        if (br) {
          i = br.next;
          pushMathScript(out, '_', latexMathToTypst(br.value));
          continue;
        }
      }
      const m = s.slice(i).match(/^([0-9]+|[A-Za-z])/);
      if (m) {
        i += m[0].length;
        pushMathScript(out, '_', m[0]);
      }
      continue;
    }

    // LaTeX 命令如 \Delta, \uparrow, \downarrow, \cdot, \text{...}
    if (ch === '\\') {
      const m = s.slice(i).match(/^\\([A-Za-z]+)/);
      if (m) {
        const cmd = m[1];
        i += m[0].length;
        if (cmd === 'text' || cmd === 'mathrm' || cmd === 'rm') {
          const br = readBracedArg(s, i);
          if (br) {
            i = br.next;
            pushMathToken(out, `"${escapeTypstString(br.value)}"`);
            continue;
          }
        }
        const mapped = LATEX_SYMBOL_MAP[cmd];
        if (mapped) {
          pushMathToken(out, mapped);
        }
        // 未知宏：剥除反斜杠命令名，绝不印出裸命令名
        continue;
      }
      i++;
      continue;
    }

    // + / - 符号：判断是加号还是离子末尾电荷（如 Na+, OH-, Fe^3+）
    if (ch === '+' || ch === '-') {
      const prev = i > 0 ? s[i - 1] : '';
      const next = i + 1 < s.length ? s[i + 1] : '';
      const isTrailingCharge =
        (isUpper(prev) || isLower(prev) || isDigit(prev) || prev === ')' || prev === ']') &&
        (next === '' || /\s|[,;.)\]]/.test(next));
      if (isTrailingCharge) {
        pushMathScript(out, '^', ch);
      } else {
        pushMathToken(out, ch);
      }
      i++;
      continue;
    }

    if (ch === '=') {
      pushMathToken(out, '=');
      i++;
      continue;
    }

    // 前导计量数与元素下标数字
    if (isDigit(ch)) {
      const prev = i > 0 ? s[i - 1] : '';
      let j = i;
      while (j < s.length && isDigit(s[j])) j++;
      const digits = s.slice(i, j);
      const isCoeff =
        i === 0 ||
        /\s|[+=><]/.test(prev) ||
        prev === '(' ||
        prev === '[' ||
        prev === '{';
      if (isCoeff) {
        pushMathToken(out, digits);
      } else {
        pushMathScript(out, '_', digits);
      }
      i = j;
      continue;
    }

    // 连续化学元素字母（如 CaCO, OH, H, Fe）直立输出
    if (isUpper(ch) || isLower(ch)) {
      let j = i;
      while (j < s.length && (isUpper(s[j]) || isLower(s[j]))) j++;
      const word = s.slice(i, j);
      pushMathToken(out, `"${escapeTypstString(word)}"`);
      i = j;
      continue;
    }

    // 括号与标点
    if (ch === '(' || ch === ')' || ch === '[' || ch === ']') {
      pushMathToken(out, ch);
      i++;
      continue;
    }

    // 其他非 ASCII（如中文状态标注）
    if (/[\u4e00-\u9fff]/.test(ch)) {
      let j = i;
      while (j < s.length && /[\u4e00-\u9fff]/.test(s[j])) j++;
      pushMathToken(out, `"${escapeTypstString(s.slice(i, j))}"`);
      i = j;
      continue;
    }

    pushMathToken(out, ch);
    i++;
  }

  return out.join('').replace(/\s{2,}/g, ' ').trim();
}

function escapeChemCharge(charge: string): string {
  return charge.trim().replace(/\s+/g, '');
}

/**
 * 专门转换 `\mathrm{...}` / `\rm{...}` 内部内容：
 * - 纯文本或带斜杠单位（如 `\mathrm{m/s}`、`\mathrm{Pa}`）→ `"m/s"`
 * - 带斜杠单位加上标（如 `\mathrm{kg/m^3}`、`\mathrm{g/cm^3}`、`\mathrm{m/s^2}`）→ `"kg/m"^(3)`
 * - 含下标或整条化学方程式（如 `\mathrm{A_mB_n}`、`\mathrm{2Mg+O_2\xlongequal{点燃}2MgO}`）→ 逐段直立安全转换
 */
function convertMathrmInner(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // 1) 纯字母/斜杠/点号单位（无 \ ^ _ { }）
  if (!/[\\^_{}]/.test(trimmed)) {
    return `"${escapeTypstString(trimmed)}"`;
  }

  // 2) 物理带斜杠单位 + 末尾上下标（如 kg/m^3, g/cm^3, m/s^2, m/s^{-1}）
  const unitPowMatch = trimmed.match(/^([A-Za-z]+\/[A-Za-z]+)\s*(\^|_)\s*(\{[^{}]+\}|[A-Za-z0-9+-]+)$/);
  if (unitPowMatch) {
    const unitBase = unitPowMatch[1];
    const op = unitPowMatch[2] as '^' | '_';
    const rawExp = unitPowMatch[3].startsWith('{') && unitPowMatch[3].endsWith('}')
      ? unitPowMatch[3].slice(1, -1)
      : unitPowMatch[3];
    const expTypst = latexMathToTypst(rawExp);
    return `"${escapeTypstString(unitBase)}"${op}(${expTypst || '""'})`;
  }

  // 3) 通用直立数学模式（如 A_mB_n、Al_2(SO_4)_3、N\cdot m、含 \xlongequal 的化学方程式）
  return latexMathToTypst(trimmed, { uprightLetters: true });
}

export interface MathConvertOptions {
  /** `\mathrm{...}` 内部启用：连续字母以 `upright("...")` 输出，斜杠保持行内 `"/"` 不变竖式分式 */
  uprightLetters?: boolean;
}

/**
 * 将 LaTeX 数学表达式（不含外层 `$`）转为 Typst Math 语法
 */
export function latexMathToTypst(texRaw: string, opts?: MathConvertOptions): string {
  if (!texRaw) return '';
  let s = String(texRaw).trim();
  if (!s) return '';

  const uprightLetters = Boolean(opts?.uprightLetters);

  // 先统一部分 Unicode 数学字符
  let normalized = '';
  for (const ch of s) {
    if (ch in UNICODE_MATH_REPLACEMENTS) {
      normalized += UNICODE_MATH_REPLACEMENTS[ch];
    } else {
      normalized += ch;
    }
  }
  s = normalized;

  const out: string[] = [];
  let i = 0;

  while (i < s.length) {
    const ch = s[i];

    // 空白
    if (/\s/.test(ch)) {
      pushMathToken(out, ' ');
      i++;
      continue;
    }

    // 平行符号 `//` → `parallel`（绝不让裸 `//` 进入 Typst 数学块变成行注释！）
    if (s.startsWith('//', i)) {
      pushMathToken(out, 'parallel');
      i += 2;
      while (i < s.length && s[i] === '/') i++;
      continue;
    }

    // 识别 `\left\{ \begin{array}{...} ... \end{array} \right.` 方程组结构 → 直接转为 `cases(...)`
    if (s.startsWith('\\left', i) && (i + 5 >= s.length || !/[A-Za-z]/.test(s[i + 5]))) {
      const afterLeft = skipSpaces(s, i + 5);
      if (s.startsWith('\\{', afterLeft)) {
        const afterBrace = skipSpaces(s, afterLeft + 2);
        if (s.startsWith('\\begin{array}', afterBrace)) {
          const bodyStart = afterBrace + '\\begin{array}'.length;
          const endIdx = findMatchingEndEnv(s, bodyStart, 'array');
          if (endIdx !== -1) {
            const rawBody = s.slice(bodyStart, endIdx);
            let afterEnd = skipSpaces(s, endIdx + '\\end{array}'.length);
            if (s.startsWith('\\right', afterEnd) && (afterEnd + 6 >= s.length || !/[A-Za-z]/.test(s[afterEnd + 6]))) {
              const rPos = skipSpaces(s, afterEnd + 6);
              if (s[rPos] === '.') afterEnd = rPos + 1;
              else if (s.startsWith('\\}', rPos)) afterEnd = rPos + 2;
            }
            i = afterEnd;
            const cleanBody = stripArrayAlignmentSpec(rawBody);
            const rows = splitLatexRows(cleanBody).map((r) => latexMathToTypst(r.replace(/&/g, ' '), opts));
            pushMathToken(out, `cases(${rows.join(', ')})`);
            continue;
          }
        }
      }
    }

    // 环境 \begin{...} ... \end{...}
    if (s.startsWith('\\begin{', i)) {
      const envArg = readBracedArg(s, i + '\\begin'.length);
      if (envArg) {
        const envName = envArg.value.trim();
        const endTag = `\\end{${envName}}`;
        const endIdx = findMatchingEndEnv(s, envArg.next, envName);
        if (endIdx !== -1) {
          const body = s.slice(envArg.next, endIdx);
          i = endIdx + endTag.length;
          pushMathToken(out, convertLatexEnvironment(envName, body, opts));
          continue;
        }
      }
    }

    // \left / \right 伸缩定界符（花括号统一用转义 `\{` / `\}` 防未闭合分隔符报错）
    if (s.startsWith('\\left', i) && (i + 5 >= s.length || !/[A-Za-z]/.test(s[i + 5]))) {
      const j = skipSpaces(s, i + 5);
      if (s[j] === '.') {
        i = j + 1;
        continue;
      }
      if (s.startsWith('\\{', j)) {
        pushMathToken(out, '\\{');
        i = j + 2;
        continue;
      }
      if (s.startsWith('\\|', j)) {
        pushMathToken(out, '||');
        i = j + 2;
        continue;
      }
      if (s[j] === '(' || s[j] === '[' || s[j] === '|') {
        pushMathToken(out, s[j]);
        i = j + 1;
        continue;
      }
      i = j;
      continue;
    }
    if (s.startsWith('\\right', i) && (i + 6 >= s.length || !/[A-Za-z]/.test(s[i + 6]))) {
      const j = skipSpaces(s, i + 6);
      if (s[j] === '.') {
        i = j + 1;
        continue;
      }
      if (s.startsWith('\\}', j)) {
        pushMathToken(out, '\\}');
        i = j + 2;
        continue;
      }
      if (s.startsWith('\\|', j)) {
        pushMathToken(out, '||');
        i = j + 2;
        continue;
      }
      if (s[j] === ')' || s[j] === ']' || s[j] === '|') {
        pushMathToken(out, s[j]);
        i = j + 1;
        continue;
      }
      i = j;
      continue;
    }

    // 反斜杠命令
    if (ch === '\\') {
      // `\\` 换行
      if (s[i + 1] === '\\') {
        pushMathToken(out, '\\');
        out.push(' ');
        i += 2;
        continue;
      }

      const cmdMatch = s.slice(i).match(/^\\([A-Za-z]+|.)/);
      if (!cmdMatch) {
        i++;
        continue;
      }
      const cmd = cmdMatch[1];
      i += cmdMatch[0].length;

      // 分数：\frac{A}{B}, \dfrac{A}{B}, \tfrac{A}{B}, \cfrac{A}{B}
      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac' || cmd === 'cfrac') {
        const arg1 = readBracedArg(s, i) ?? readSingleAtom(s, i);
        const arg2 = readBracedArg(s, arg1.next) ?? readSingleAtom(s, arg1.next);
        i = arg2.next;
        const numExpr = latexMathToTypst(arg1.value);
        const denExpr = latexMathToTypst(arg2.value);
        pushMathToken(out, `${wrapMathGroup(numExpr)}/${wrapMathGroup(denExpr)}`);
        continue;
      }

      // 根号：\sqrt[n]{X} 或 \sqrt{X}（空根号转为 sqrt(space.en)）
      if (cmd === 'sqrt') {
        const rootIdx = readBracketArg(s, i);
        if (rootIdx) {
          const rad = readBracedArg(s, rootIdx.next) ?? readSingleAtom(s, rootIdx.next);
          i = rad.next;
          const nExpr = latexMathToTypst(rootIdx.value).trim();
          const xExpr = isBlankRadicand(rad.value) ? 'space.en' : latexMathToTypst(rad.value);
          if (nExpr) {
            pushMathToken(out, `root(${nExpr}, ${xExpr || 'space.en'})`);
          } else {
            pushMathToken(out, `sqrt(${xExpr || 'space.en'})`);
          }
        } else {
          const rad = readBracedArg(s, i) ?? readSingleAtom(s, i);
          i = rad.next;
          const xExpr = isBlankRadicand(rad.value) ? 'space.en' : latexMathToTypst(rad.value);
          pushMathToken(out, `sqrt(${xExpr || 'space.en'})`);
        }
        continue;
      }

      // 高频化学反应长等号与长箭头：\xlongequal, \xrightarrow, \xleftarrow, \xrightleftharpoons, \xleftrightarrow
      if (cmd === 'xlongequal') {
        const built = buildExtensibleArrow(s, i, '=');
        i = built.next;
        pushMathToken(out, built.expr);
        continue;
      }
      if (cmd === 'xrightarrow') {
        const built = buildExtensibleArrow(s, i, '->');
        i = built.next;
        pushMathToken(out, built.expr);
        continue;
      }
      if (cmd === 'xleftarrow') {
        const built = buildExtensibleArrow(s, i, '<-');
        i = built.next;
        pushMathToken(out, built.expr);
        continue;
      }
      if (cmd === 'xrightleftharpoons') {
        const built = buildExtensibleArrow(s, i, 'harpoons.rtlb');
        i = built.next;
        pushMathToken(out, built.expr);
        continue;
      }
      if (cmd === 'xleftrightarrow') {
        const built = buildExtensibleArrow(s, i, '<->');
        i = built.next;
        pushMathToken(out, built.expr);
        continue;
      }

      // 圆弧与上下附标：\overset{\frown}{AB}, \widehat{AB}, \overparen{AB}, \overset{+2}{Cu}, \underset{65\ g}{Zn}
      if (cmd === 'overparen' || cmd === 'widehat') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        const inner = latexMathToTypst(arg.value, opts) || '""';
        pushMathToken(out, `accent(${inner}, paren.t)`);
        continue;
      }
      if (cmd === 'overset' || cmd === 'stackrel') {
        const topArg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        const baseArg = readBracedArg(s, topArg.next) ?? readSingleAtom(s, topArg.next);
        i = baseArg.next;
        const rawTop = topArg.value.trim();
        const baseExpr = latexMathToTypst(baseArg.value, opts) || '""';
        if (
          rawTop === '\\frown' ||
          rawTop === '\\smile' ||
          rawTop === '\\cap' ||
          rawTop === '︵' ||
          rawTop === '\\widehat'
        ) {
          pushMathToken(out, `accent(${baseExpr}, paren.t)`);
        } else {
          const topExpr = latexMathToTypst(rawTop, opts) || '""';
          pushMathToken(out, `attach(${baseExpr}, t: (${topExpr}))`);
        }
        continue;
      }
      if (cmd === 'underset') {
        const botArg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        const baseArg = readBracedArg(s, botArg.next) ?? readSingleAtom(s, botArg.next);
        i = baseArg.next;
        const baseExpr = latexMathToTypst(baseArg.value, opts) || '""';
        const botExpr = latexMathToTypst(botArg.value, opts) || '""';
        pushMathToken(out, `attach(${baseExpr}, b: (${botExpr}))`);
        continue;
      }

      // 下括弧/上括弧：\underbrace{...}_{...} / \overbrace{...}^{...}
      if (cmd === 'underbrace' || cmd === 'overbrace') {
        const exprArg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = exprArg.next;
        const mainExpr = latexMathToTypst(exprArg.value, opts) || '""';
        const expectedOp = cmd === 'underbrace' ? '_' : '^';
        const nextPos = skipSpaces(s, i);
        if (nextPos < s.length && s[nextPos] === expectedOp) {
          const noteArg =
            readBracedArg(s, nextPos + 1) ?? readSingleAtom(s, nextPos + 1);
          i = noteArg.next;
          const noteExpr = latexMathToTypst(noteArg.value, opts) || '""';
          pushMathToken(out, `${cmd}(${mainExpr}, ${noteExpr})`);
        } else {
          pushMathToken(out, `${cmd}(${mainExpr})`);
        }
        continue;
      }

      // 占位宽度：\phantom{...} / \hphantom{...} / \vphantom{...}
      if (cmd === 'phantom' || cmd === 'hphantom' || cmd === 'vphantom') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        pushMathToken(out, 'space.en');
        continue;
      }

      // 化学式：\ce{...}
      if (cmd === 'ce') {
        const chem = readBracedArg(s, i);
        if (chem) {
          i = chem.next;
          pushMathToken(out, ceToTypst(chem.value));
          continue;
        }
      }

      // 文本类：\text{...}, \textbf{...}, \textit{...}, \mbox{...}, \operatorname{...}
      if (
        cmd === 'text' ||
        cmd === 'textbf' ||
        cmd === 'textit' ||
        cmd === 'mbox' ||
        cmd === 'textrm' ||
        cmd === 'operatorname'
      ) {
        const txt = readBracedArg(s, i);
        if (txt) {
          i = txt.next;
          if (/[\\^_{}]/.test(txt.value)) {
            pushMathToken(out, convertMathrmInner(txt.value));
          } else {
            pushMathToken(out, `"${escapeTypstString(txt.value)}"`);
          }
          continue;
        }
      }

      // 直立族与物理单位/化学式：\mathrm{...}, \rm{...}
      if (cmd === 'mathrm' || cmd === 'rm') {
        const txt = readBracedArg(s, i);
        if (txt) {
          i = txt.next;
          pushMathToken(out, convertMathrmInner(txt.value));
          continue;
        }
        continue;
      }

      // 修饰符类
      if (cmd === 'mathbf' || cmd === 'boldsymbol' || cmd === 'bm') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        pushMathToken(out, `bold(${latexMathToTypst(arg.value, opts) || '""'})`);
        continue;
      }
      if (cmd === 'overline' || cmd === 'bar') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        pushMathToken(out, `overline(${latexMathToTypst(arg.value, opts) || '""'})`);
        continue;
      }
      if (cmd === 'underline') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        pushMathToken(out, `underline(${latexMathToTypst(arg.value, opts) || '""'})`);
        continue;
      }
      if (cmd === 'vec' || cmd === 'overrightarrow') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        pushMathToken(out, `arrow(${latexMathToTypst(arg.value, opts) || '""'})`);
        continue;
      }
      if (cmd === 'hat') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        pushMathToken(out, `hat(${latexMathToTypst(arg.value, opts) || '""'})`);
        continue;
      }
      if (cmd === 'tilde' || cmd === 'widetilde') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        pushMathToken(out, `tilde(${latexMathToTypst(arg.value, opts) || '""'})`);
        continue;
      }
      if (cmd === 'boxed') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        pushMathToken(out, `rect(${latexMathToTypst(arg.value, opts) || '""'})`);
        continue;
      }
      if (cmd === 'textcolor' || cmd === 'color') {
        const colorArg = readBracedArg(s, i);
        if (colorArg) {
          i = colorArg.next;
          if (cmd === 'textcolor') {
            const textArg = readBracedArg(s, i);
            if (textArg) {
              i = textArg.next;
              pushMathToken(out, latexMathToTypst(textArg.value, opts));
            }
          }
          continue;
        }
      }

      if (STYLING_IGNORE_CMDS.has(cmd)) {
        continue;
      }

      // 符号/希腊字母查表
      if (cmd in LATEX_SYMBOL_MAP) {
        const mapped = LATEX_SYMBOL_MAP[cmd];
        if (mapped) pushMathToken(out, mapped);
        continue;
      }

      // 未知 LaTeX 宏兜底：剥除反斜杠命令名本身（后续若有 `{...}` 会自动被分组解析保留内容），绝不印出裸宏名
      const optBrk = readBracketArg(s, i);
      if (optBrk) i = optBrk.next;
      continue;
    }

    // 下标与上标：_{...} / ^{...}
    if (ch === '_' || ch === '^') {
      const op = ch;
      i++;
      const nextSkip = skipSpaces(s, i);
      // 特殊处理 ^\circ → degree
      if (op === '^' && s.startsWith('\\circ', nextSkip) && !/[A-Za-z]/.test(s[nextSkip + 5] ?? '')) {
        i = nextSkip + '\\circ'.length;
        pushMathToken(out, 'degree');
        continue;
      }
      if (op === '^' && s[nextSkip] === '{') {
        const br = readBracedArg(s, nextSkip);
        if (br && br.value.trim() === '\\circ') {
          i = br.next;
          pushMathToken(out, 'degree');
          continue;
        }
      }

      if (s[nextSkip] === '{') {
        const br = readBracedArg(s, nextSkip);
        if (br) {
          i = br.next;
          const inner = latexMathToTypst(br.value, opts);
          pushMathScript(out, op, inner);
          continue;
        }
      }
      const atom = readSingleAtom(s, nextSkip);
      i = atom.next;
      const converted = latexMathToTypst(atom.value, opts);
      pushMathScript(out, op, converted);
      continue;
    }

    // 分组花括号 `{...}`（若为空分组 `{}` 且紧跟 `_` 或 `^`，如 `{}_{2}`，补空底数 `""`）
    if (ch === '{') {
      const br = readBracedArg(s, i);
      if (br) {
        i = br.next;
        const inner = latexMathToTypst(br.value, opts);
        if (inner) {
          pushMathToken(out, inner);
        } else {
          const afterGroup = skipSpaces(s, i);
          if (afterGroup < s.length && (s[afterGroup] === '_' || s[afterGroup] === '^')) {
            pushMathToken(out, '""');
          }
        }
        continue;
      }
      i++;
      continue;
    }
    if (ch === '}') {
      i++;
      continue;
    }

    // `\mathrm{...}` 模式下斜杠作为行内单位斜杠 `"/"`（如 kg/m^3）
    if (ch === '/' && uprightLetters) {
      pushMathToken(out, '"/"');
      i++;
      continue;
    }

    // 连续数字（含小数点，避免 1.4 被拆散，同时与前后字母自动空格隔离）
    if (ch >= '0' && ch <= '9') {
      let j = i;
      while (j < s.length && s[j] >= '0' && s[j] <= '9') j++;
      if (s[j] === '.' && j + 1 < s.length && s[j + 1] >= '0' && s[j + 1] <= '9') {
        j++;
        while (j < s.length && s[j] >= '0' && s[j] <= '9') j++;
      }
      pushMathToken(out, s.slice(i, j));
      i = j;
      continue;
    }

    // 连续 ASCII 字母
    if (/[A-Za-z]/.test(ch)) {
      let j = i;
      while (j < s.length && /[A-Za-z]/.test(s[j])) j++;
      const word = s.slice(i, j);
      if (uprightLetters) {
        pushMathToken(out, `upright("${escapeTypstString(word)}")`);
      } else if (word.length === 1) {
        pushMathToken(out, word);
      } else if (KNOWN_TYPST_MATH_WORDS.has(word)) {
        pushMathToken(out, word);
      } else {
        for (const letter of word) {
          pushMathToken(out, letter);
        }
      }
      i = j;
      continue;
    }

    // 连续 CJK 中文/全角字符在数学模式中加双引号包裹
    if (/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch)) {
      let j = i;
      while (j < s.length && /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(s[j])) j++;
      pushMathToken(out, `"${escapeTypstString(s.slice(i, j))}"`);
      i = j;
      continue;
    }

    // 双引号转义
    if (ch === '"') {
      out.push('\\"');
      i++;
      continue;
    }

    // 普通运算符与标点
    pushMathToken(out, ch);
    i++;
  }

  return out.join('').replace(/\s{2,}/g, ' ').trim();
}

/** 查找配对的 `\end{envName}` 索引（支持同名环境嵌套） */
function findMatchingEndEnv(s: string, fromPos: number, envName: string): number {
  const beginTag = `\\begin{${envName}}`;
  const endTag = `\\end{${envName}}`;
  let depth = 1;
  let pos = fromPos;
  while (pos < s.length) {
    const nextBegin = s.indexOf(beginTag, pos);
    const nextEnd = s.indexOf(endTag, pos);
    if (nextEnd === -1) return -1;
    if (nextBegin !== -1 && nextBegin < nextEnd) {
      depth++;
      pos = nextBegin + beginTag.length;
    } else {
      depth--;
      if (depth === 0) return nextEnd;
      pos = nextEnd + endTag.length;
    }
  }
  return -1;
}

/** 剥除 `\begin{array}[pos]{cols}` 开头的列对齐参数（如 `{cc}`、`{l}`） */
function stripArrayAlignmentSpec(body: string): string {
  let cur = 0;
  const optPos = readBracketArg(body, cur);
  if (optPos) cur = optPos.next;
  const colSpec = readBracedArg(body, cur);
  if (colSpec) cur = colSpec.next;
  return body.slice(cur);
}

function splitLatexRows(body: string): string[] {
  const rows: string[] = [];
  let braceDepth = 0;
  let envDepth = 0;
  let start = 0;
  for (let i = 0; i < body.length; i++) {
    if (body.startsWith('\\begin{', i)) {
      envDepth++;
    } else if (body.startsWith('\\end{', i)) {
      envDepth = Math.max(0, envDepth - 1);
    }
    if (body[i] === '{') braceDepth++;
    else if (body[i] === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (braceDepth === 0 && envDepth === 0 && body[i] === '\\' && body[i + 1] === '\\') {
      rows.push(body.slice(start, i));
      i++;
      const optSpace = readBracketArg(body, i + 1);
      if (optSpace) i = optSpace.next - 1;
      start = i + 1;
    }
  }
  rows.push(body.slice(start));
  return rows.map((r) => r.trim()).filter(Boolean);
}

function convertLatexEnvironment(
  envName: string,
  body: string,
  opts?: MathConvertOptions,
): string {
  if (envName === 'cases') {
    const rows = splitLatexRows(body);
    const convertedRows = rows.map((r) => latexMathToTypst(r.replace(/&/g, ' '), opts));
    return `cases(${convertedRows.join(', ')})`;
  }
  if (envName === 'array') {
    const cleanBody = stripArrayAlignmentSpec(body);
    const rows = splitLatexRows(cleanBody);
    const matRows = rows.map((r) =>
      r
        .split('&')
        .map((c) => latexMathToTypst(c, opts))
        .join(', '),
    );
    return `mat(delim: #none, ${matRows.join('; ')})`;
  }
  if (
    envName === 'pmatrix' ||
    envName === 'bmatrix' ||
    envName === 'vmatrix' ||
    envName === 'matrix'
  ) {
    const rows = splitLatexRows(body);
    const delim =
      envName === 'bmatrix'
        ? '"["'
        : envName === 'vmatrix'
          ? '"|"'
          : envName === 'matrix'
            ? '#none'
            : '"("';
    const matRows = rows.map((r) =>
      r
        .split('&')
        .map((c) => latexMathToTypst(c, opts))
        .join(', '),
    );
    return `mat(delim: ${delim}, ${matRows.join('; ')})`;
  }
  // aligned / align / gathered
  const rows = splitLatexRows(body);
  const convertedRows = rows.map((r) => latexMathToTypst(r.replace(/&/g, ' '), opts));
  return convertedRows.join(' \\ ');
}

/**
 * 切分 `$...$` 前的预处理：
 * 把紧贴在 `$^...$` 或 `$_...$` 左侧的字母/数字/带斜杠单位并入同一个数学块，
 * 如 `m$^2$` → `$\mathrm{m}^2$`，`cm$^3$` → `$\mathrm{cm}^3$`，`kg/m$^3$` → `$\mathrm{kg/m}^3$`，
 * `R$_1$` → `$R_1$`，`10$^{-5}$` → `$10^{-5}$`。
 */
export function preprocessOrphanMixedScripts(input: string): string {
  if (!input || !input.includes('$')) return input;
  let cur = input;
  for (let pass = 0; pass < 3; pass++) {
    // 1. 带斜杠复合单位紧接上下标：kg/m$^3$、g/cm$^3$、m/s$^2$
    const afterSlashUnit = cur.replace(
      /(?<![$\\A-Za-z0-9])([A-Za-z]+\/[A-Za-z]+)\$(\s*[\^_](?:\\\$|[^$])+?)\$/g,
      (_m, unit: string, script: string) => `$\\mathrm{${unit}}${script}$`,
    );
    // 2. 字母/数字底数紧接上下标：cm$^2$、m$^2$、R$_1$、10$^{-5}$
    const afterWordBase = afterSlashUnit.replace(
      /(?<![$\\A-Za-z0-9])([A-Za-z0-9]+)\$(\s*[\^_](?:\\\$|[^$])+?)\$/g,
      (_m, base: string, script: string) => {
        if (/^\d+$/.test(base)) {
          return `$${base}${script}$`;
        }
        if (base.length >= 2) {
          return `$\\mathrm{${base}}${script}$`;
        }
        if (script.trimStart().startsWith('^') && SINGLE_LETTER_UNITS.has(base)) {
          return `$\\mathrm{${base}}${script}$`;
        }
        return `$${base}${script}$`;
      },
    );
    if (afterWordBase === cur) break;
    cur = afterWordBase;
  }
  return cur;
}

export interface TextSegment {
  type: 'text' | 'inline_math' | 'block_math';
  value: string;
}

/** 将混排文本切分为纯文本、行内公式、块级公式 */
export function splitMixedLatex(input: string): TextSegment[] {
  if (!input) return [];
  const s = preprocessOrphanMixedScripts(String(input));
  const segs: TextSegment[] = [];
  let buf = '';
  let i = 0;

  const flushText = () => {
    if (buf) {
      segs.push({ type: 'text', value: buf });
      buf = '';
    }
  };

  while (i < s.length) {
    // 独立出现在纯文本中的 \ce{...}
    if (s.startsWith('\\ce{', i)) {
      const arg = readBracedArg(s, i + 3);
      if (arg) {
        flushText();
        segs.push({ type: 'inline_math', value: `\\ce{${arg.value}}` });
        i = arg.next;
        continue;
      }
    }

    // 转义 \$ 视作普通文本
    if (s[i] === '\\' && s[i + 1] === '$') {
      buf += '$';
      i += 2;
      continue;
    }

    // 块级公式 $$...$$
    if (s.startsWith('$$', i)) {
      const close = s.indexOf('$$', i + 2);
      if (close !== -1) {
        flushText();
        segs.push({ type: 'block_math', value: s.slice(i + 2, close) });
        i = close + 2;
        continue;
      }
    }

    // 块级公式 \[...\]
    if (s.startsWith('\\[', i)) {
      const close = s.indexOf('\\]', i + 2);
      if (close !== -1) {
        flushText();
        segs.push({ type: 'block_math', value: s.slice(i + 2, close) });
        i = close + 2;
        continue;
      }
    }

    // 行内公式 \(...\)
    if (s.startsWith('\\(', i)) {
      const close = s.indexOf('\\)', i + 2);
      if (close !== -1) {
        flushText();
        segs.push({ type: 'inline_math', value: s.slice(i + 2, close) });
        i = close + 2;
        continue;
      }
    }

    // 行内公式 $...$
    if (s[i] === '$') {
      let close = -1;
      for (let j = i + 1; j < s.length; j++) {
        if (s[j] === '\\' && j + 1 < s.length) {
          j++;
          continue;
        }
        if (s[j] === '$') {
          close = j;
          break;
        }
      }
      if (close !== -1) {
        flushText();
        segs.push({ type: 'inline_math', value: s.slice(i + 1, close) });
        i = close + 1;
        continue;
      }
    }

    buf += s[i];
    i++;
  }
  flushText();
  return segs;
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&');
}

interface ParsedHtmlCell {
  isHeader: boolean;
  colspan: number;
  rowspan: number;
  content: string;
}

export interface BalancedHtmlTableSegment {
  isTable: boolean;
  raw: string;
}

function stripOrphanHtmlTableTags(raw: string): string {
  return raw.replace(/<\/?(?:table|thead|tbody|tfoot|tr|th|td)\b[^>]*>/gi, '');
}

function countUnescapedMathDollars(s: string): number {
  let count = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '$' && (i === 0 || s[i - 1] !== '\\')) count++;
  }
  return count;
}

/**
 * 按深度平衡切分顶层 `<table>...</table>` 段（支持单元格内嵌套 `<table>`，跳过 `$...$` 内部伪标签）
 */
export function splitBalancedHtmlTables(src: string): BalancedHtmlTableSegment[] {
  if (!src || !/<table\b/i.test(src)) {
    return src ? [{ isTable: false, raw: src }] : [];
  }

  const segments: BalancedHtmlTableSegment[] = [];
  const tagRe = /<\/?table\b[^>]*>/gi;
  let depth = 0;
  let outerStart = -1;
  let lastIdx = 0;
  let m: RegExpExecArray | null;

  while ((m = tagRe.exec(src)) !== null) {
    const isClose = m[0].startsWith('</');
    if (!isClose) {
      if (depth === 0) {
        if (countUnescapedMathDollars(src.slice(0, m.index)) % 2 === 1) {
          continue;
        }
        depth = 1;
        outerStart = m.index;
      } else {
        depth++;
      }
    } else if (depth > 0) {
      depth--;
      if (depth === 0 && outerStart >= 0) {
        if (outerStart > lastIdx) {
          segments.push({ isTable: false, raw: src.slice(lastIdx, outerStart) });
        }
        const outerEnd = m.index + m[0].length;
        segments.push({ isTable: true, raw: src.slice(outerStart, outerEnd) });
        lastIdx = outerEnd;
        outerStart = -1;
      }
    }
  }

  if (lastIdx < src.length) {
    segments.push({ isTable: false, raw: src.slice(lastIdx) });
  }
  return segments;
}

function unwrapOuterTableTag(tableHtml: string): string {
  const openMatch = /^[\s\S]*?<table\b[^>]*>/i.exec(tableHtml);
  if (!openMatch) return tableHtml;
  const afterOpen = tableHtml.slice(openMatch[0].length);
  const closeIdx = afterOpen.toLowerCase().lastIndexOf('</table>');
  return closeIdx >= 0 ? afterOpen.slice(0, closeIdx) : afterOpen;
}

function extractTopLevelTableRows(tableInner: string): string[] {
  const rows: string[] = [];
  const re = /<(\/?)(table|tr)\b[^>]*>/gi;
  let nestedTableDepth = 0;
  let trDepth = 0;
  let trInnerStart = -1;
  let m: RegExpExecArray | null;

  while ((m = re.exec(tableInner)) !== null) {
    const isClose = m[1] === '/';
    const tag = m[2].toLowerCase();
    if (tag === 'table') {
      if (!isClose) nestedTableDepth++;
      else nestedTableDepth = Math.max(0, nestedTableDepth - 1);
      continue;
    }
    if (nestedTableDepth > 0) continue;

    if (!isClose) {
      if (trDepth === 0) {
        trDepth = 1;
        trInnerStart = m.index + m[0].length;
      } else {
        trDepth++;
      }
    } else if (trDepth > 0) {
      trDepth--;
      if (trDepth === 0 && trInnerStart >= 0) {
        rows.push(tableInner.slice(trInnerStart, m.index));
        trInnerStart = -1;
      }
    }
  }
  return rows;
}

function extractTopLevelRowCells(
  rowHtml: string,
): Array<{ tag: 'th' | 'td'; attrs: string; inner: string }> {
  const cells: Array<{ tag: 'th' | 'td'; attrs: string; inner: string }> = [];
  const re = /<(\/?)(table|th|td)\b([^>]*)>/gi;
  let nestedTableDepth = 0;
  let activeTag: 'th' | 'td' | null = null;
  let activeAttrs = '';
  let cellDepth = 0;
  let cellInnerStart = -1;
  let m: RegExpExecArray | null;

  while ((m = re.exec(rowHtml)) !== null) {
    const isClose = m[1] === '/';
    const name = m[2].toLowerCase() as 'table' | 'th' | 'td';
    const attrs = m[3] ?? '';
    if (name === 'table') {
      if (!isClose) nestedTableDepth++;
      else nestedTableDepth = Math.max(0, nestedTableDepth - 1);
      continue;
    }
    if (nestedTableDepth > 0) continue;

    if (!isClose) {
      if (cellDepth === 0) {
        activeTag = name;
        activeAttrs = attrs;
        cellDepth = 1;
        cellInnerStart = m.index + m[0].length;
      } else if (activeTag === name) {
        cellDepth++;
      }
    } else if (cellDepth > 0 && activeTag === name) {
      cellDepth--;
      if (cellDepth === 0 && cellInnerStart >= 0) {
        cells.push({
          tag: activeTag,
          attrs: activeAttrs,
          inner: rowHtml.slice(cellInnerStart, m.index),
        });
        activeTag = null;
        activeAttrs = '';
        cellInnerStart = -1;
      }
    }
  }
  return cells;
}

function renderCellContentToTypst(rawCellHtml: string, safeMode: boolean): string {
  if (!rawCellHtml) return '';
  if (!/<table\b/i.test(rawCellHtml)) {
    return safeMode
      ? escapeTypstText(stripOrphanHtmlTableTags(decodeHtmlEntities(cleanBareFigureTags(rawCellHtml)).trim()))
      : renderNonTableMixedToTypst(rawCellHtml.trim());
  }
  const segs = splitBalancedHtmlTables(cleanBareFigureTags(rawCellHtml));
  return segs
    .map((seg) => {
      if (seg.isTable) {
        return convertHtmlTableToTypst(seg.raw, safeMode, true);
      }
      const trimmed = seg.raw.trim();
      if (!trimmed) return '';
      return safeMode
        ? escapeTypstText(stripOrphanHtmlTableTags(decodeHtmlEntities(trimmed)))
        : renderNonTableMixedToTypst(trimmed);
    })
    .filter(Boolean)
    .join('\n');
}

/**
 * 将 HTML `<table>...</table>` 解析转换为整洁的 Typst `#table(...)` 网格，
 * 完整支持嵌套 `<table>`、`<th>`/`<td>`、`colspan`、`rowspan`、单元格内 `<br>` 与 LaTeX 公式。
 */
export function convertHtmlTableToTypst(
  tableHtml: string,
  safeMode = false,
  isNested = false,
): string {
  const tableInner = unwrapOuterTableTag(tableHtml);
  const trInners = extractTopLevelTableRows(tableInner);
  if (!trInners.length) return '';

  const parsedRows: ParsedHtmlCell[][] = [];
  for (const rowHtml of trInners) {
    const rawCells = extractTopLevelRowCells(rowHtml);
    if (!rawCells.length) continue;
    const cells: ParsedHtmlCell[] = rawCells.map((cm) => {
      const csMatch = cm.attrs.match(/\bcolspan\s*=\s*["']?(\d+)["']?/i);
      const rsMatch = cm.attrs.match(/\browspan\s*=\s*["']?(\d+)["']?/i);
      const colspan = Math.max(1, Math.min(20, csMatch ? Number(csMatch[1]) : 1));
      const rowspan = Math.max(1, Math.min(50, rsMatch ? Number(rsMatch[1]) : 1));
      return {
        isHeader: cm.tag === 'th',
        colspan,
        rowspan,
        content: cm.inner.trim(),
      };
    });
    parsedRows.push(cells);
  }

  const totalRows = parsedRows.length;
  if (totalRows === 0) return '';

  // 计算二维网格占用，精确推导总列数并防止 rowspan 越出总行数
  const occupied: boolean[][] = Array.from({ length: totalRows }, () => []);
  let maxCols = 0;

  const normalizedRows: Array<{
    cells: ParsedHtmlCell[];
  }> = [];

  for (let r = 0; r < totalRows; r++) {
    let col = 0;
    const rowCells: ParsedHtmlCell[] = [];
    for (const cell of parsedRows[r]) {
      while (occupied[r][col]) col++;
      const effRowspan = Math.min(cell.rowspan, totalRows - r);
      const effColspan = cell.colspan;
      for (let dr = 0; dr < effRowspan; dr++) {
        for (let dc = 0; dc < effColspan; dc++) {
          occupied[r + dr][col + dc] = true;
        }
      }
      if (col + effColspan > maxCols) {
        maxCols = col + effColspan;
      }
      rowCells.push({
        ...cell,
        colspan: effColspan,
        rowspan: effRowspan,
      });
      col += effColspan;
    }
    normalizedRows.push({ cells: rowCells });
  }

  if (maxCols === 0) return '';

  const typstCells: string[] = [];
  for (let r = 0; r < totalRows; r++) {
    for (const cell of normalizedRows[r].cells) {
      const renderedInner = renderCellContentToTypst(cell.content, safeMode);
      const bodyMarkup = cell.isHeader && renderedInner
        ? `#strong[${renderedInner}];`
        : renderedInner;

      const props: string[] = [];
      if (cell.colspan > 1) props.push(`colspan: ${cell.colspan}`);
      if (cell.rowspan > 1) props.push(`rowspan: ${cell.rowspan}`);
      if (cell.isHeader) props.push(`fill: rgb("#f1f5f9")`);

      if (props.length > 0) {
        typstCells.push(`table.cell(${props.join(', ')})[${bodyMarkup}]`);
      } else {
        typstCells.push(`[${bodyMarkup}]`);
      }
    }
    // 若某行因源 HTML 缺列未填满 maxCols，自动补齐空单元格防网格错位
    let filled = 0;
    for (let c = 0; c < maxCols; c++) {
      if (occupied[r][c]) filled++;
    }
    for (let pad = filled; pad < maxCols; pad++) {
      typstCells.push('[]');
    }
  }

  const colSpec = Array.from({ length: maxCols }, () => '1fr').join(', ');
  if (isNested) {
    return `#table(\n  columns: (${colSpec}),\n  inset: 3.5pt,\n  stroke: 0.4pt + rgb("#cbd5e1"),\n  ${typstCells.join(',\n  ')}\n)`;
  }
  return `\n#block(width: 100%, breakable: true)[\n  #set text(size: 8.5pt)\n  #table(\n    columns: (${colSpec}),\n    inset: 5pt,\n    stroke: 0.5pt + rgb("#cbd5e1"),\n    ${typstCells.join(',\n    ')}\n  )\n]\n`;
}

/** 不含外层 `<table>` 与跨公式 `**` 的核心混排渲染 */
function renderNonTableMixedCore(cleaned: string): string {
  if (!cleaned) return '';
  const segs = splitMixedLatex(cleaned);
  return segs
    .map((seg) => {
      if (seg.type === 'text') {
        return renderPlainTextWithBold(seg.value);
      }
      const typstMath = latexMathToTypst(seg.value);
      if (!typstMath) return '';
      if (seg.type === 'block_math') {
        return `\n$ ${typstMath} $\n`;
      }
      return `$${typstMath}$`;
    })
    .join('');
}

/** 不含外层 `<table>` 的单段混排文本转 Typst（支持跨 `$...$` 的 `**加粗**`） */
function renderNonTableMixedToTypst(rawText: string): string {
  const cleaned = stripOrphanHtmlTableTags(decodeHtmlEntities(stripOrphanHtmlTableTags(cleanBareFigureTags(rawText))));
  if (!cleaned) return '';
  if (!cleaned.includes('**')) {
    return renderNonTableMixedCore(cleaned);
  }
  const out: string[] = [];
  let last = 0;
  const boldSpanRe = /\*\*((?:(?!\*\*)[^\r\n])+)\*\*/g;
  let m: RegExpExecArray | null;
  while ((m = boldSpanRe.exec(cleaned)) !== null) {
    const inner = m[1];
    // 仅当内部未转义 `$` 成对闭合时才跨段包裹 `#strong[...];`，避免切断数学块定界符
    const dollarMatches = inner.match(/(?<!\\)\$/g);
    if ((dollarMatches ? dollarMatches.length : 0) % 2 !== 0) {
      continue;
    }
    if (m.index > last) {
      out.push(renderNonTableMixedCore(cleaned.slice(last, m.index)));
    }
    out.push(`#strong[${renderNonTableMixedCore(inner)}];`);
    last = m.index + m[0].length;
  }
  if (last < cleaned.length) {
    out.push(renderNonTableMixedCore(cleaned.slice(last)));
  }
  return out.join('');
}

/**
 * 混排文本（含 HTML `<table>`、`[图:xxx]`、LaTeX 公式、`\ce{}` 化学式）渲染为 Typst 标记语言
 */
export function renderMixedToTypst(text: string | null | undefined): string {
  if (!text) return '';
  const cleaned = cleanBareFigureTags(String(text));
  if (!cleaned) return '';

  if (!/<table\b/i.test(cleaned)) {
    return renderNonTableMixedToTypst(cleaned);
  }

  return splitBalancedHtmlTables(cleaned)
    .map((seg) =>
      seg.isTable ? convertHtmlTableToTypst(seg.raw, false, false) : renderNonTableMixedToTypst(seg.raw),
    )
    .join('');
}

/**
 * 降级纯文本安全渲染器（双保险回退路径）：
 * 不进入 `$...$` 数学模式，同时清理 `[图:xxx]` 并将 HTML `<table>` 安全转为纯文本网格，确保 100% 永不抛语法错。
 */
export function renderFallbackSafeTypst(text: string | null | undefined): string {
  if (!text) return '';
  const cleaned = cleanBareFigureTags(String(text));
  if (!cleaned) return '';

  if (!/<table\b/i.test(cleaned)) {
    return escapeTypstText(stripOrphanHtmlTableTags(decodeHtmlEntities(stripOrphanHtmlTableTags(cleaned))));
  }

  return splitBalancedHtmlTables(cleaned)
    .map((seg) =>
      seg.isTable
        ? convertHtmlTableToTypst(seg.raw, true, false)
        : escapeTypstText(stripOrphanHtmlTableTags(decodeHtmlEntities(stripOrphanHtmlTableTags(seg.raw)))),
    )
    .join('');
}
