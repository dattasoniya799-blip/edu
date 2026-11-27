/**
 * LaTeX (含 \ce{} 化学式) → Typst Math 转换器与 Typst 文本安全转义器
 * - 纯正文字段走 escapeTypstText，彻底防止 [1]、#、*、_、$、@、<、>、// 等破坏 Typst 语法
 * - 数学公式段走递归花括号/方括号解析的 latexMathToTypst，支持嵌套分数、根号、化学式、上下标、希腊字母与几何符号
 * - 内置双保险纯文本降级渲染器 renderFallbackSafeTypst，确保极端冷门宏下也 100% 不崩溃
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
  'sqrt',
  'root',
  'abs',
  'norm',
  'floor',
  'ceil',
  'cases',
  'mat',
  'vec',
  'binom',
  'upright',
  'bold',
  'italic',
  'serif',
  'sans',
  'frak',
  'mono',
  'bb',
  'cal',
  'overline',
  'underline',
  'hat',
  'tilde',
  'arrow',
  'stretch',
  'rect',
  'box',
  'lr',
  'thin',
  'med',
  'quad',
  'wide',
  'times',
  'div',
  'dot',
  'plus',
  'minus',
  'approx',
  'equiv',
  'prop',
  'infinity',
  'because',
  'therefore',
  'angle',
  'triangle',
  'perp',
  'parallel',
  'degree',
  'in',
  'notin',
  'subset',
  'union',
  'sect',
  'emptyset',
  'forall',
  'exists',
  'sum',
  'product',
  'integral',
  'diff',
  'dots',
  'harpoons',
  'alpha',
  'beta',
  'gamma',
  'delta',
  'epsilon',
  'zeta',
  'eta',
  'theta',
  'iota',
  'kappa',
  'lambda',
  'mu',
  'nu',
  'xi',
  'pi',
  'rho',
  'sigma',
  'tau',
  'upsilon',
  'phi',
  'chi',
  'psi',
  'omega',
  'Gamma',
  'Delta',
  'Theta',
  'Lambda',
  'Xi',
  'Pi',
  'Sigma',
  'Upsilon',
  'Phi',
  'Psi',
  'Omega',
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
  // 箭头
  Rightarrow: '=>',
  Leftarrow: 'arrow.l.double',
  Leftrightarrow: '<=>',
  iff: '<=>',
  implies: '=>',
  rightarrow: '->',
  to: '->',
  leftarrow: '<-',
  gets: '<-',
  leftrightarrow: '<->',
  uparrow: 'arrow.t',
  downarrow: 'arrow.b',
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
  // 间距与杂项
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
  '²': '^2',
  '³': '^3',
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

/** Typst 字符串字面量 `"..."` 内部转义 */
export function escapeTypstString(raw: string): string {
  return String(raw ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '');
}

/**
 * 普通 Typst 标记正文安全转义：
 * 转义 \, #, *, _, $, @, <, >, [, ], `, ~, =, /, 以及行首 +/- 防止列表/标题/注释注入
 */
export function escapeTypstText(raw: string): string {
  if (!raw) return '';
  const normalized = String(raw).replace(/\r\n?/g, '\n');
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

/** 包装分数分子/分母，避免括号缺失或冗余外层括号 */
function wrapMathGroup(inner: string): string {
  const t = inner.trim();
  if (!t) return '""';
  return `(${t})`;
}

/**
 * 化学式 / 化学方程式 `\ce{...}` 转为 Typst Math 语法：
 * - 元素符号直立："H"_2 "O", "CaCO"_3, "Cu"("OH")_2
 * - 离子电荷："SO"_4^(2-), "Fe"^(3+), "OH"^-
 * - 反应箭头与条件：->, <=>, ->[加热] -> stretch(->)^("加热")
 * - 气体/沉淀符号：^ -> arrow.t, v -> arrow.b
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
      out.push(' ');
      i++;
      continue;
    }

    // 双向平衡箭头 <=> 或 <->
    if (s.startsWith('<=>', i)) {
      i += 3;
      const condTop = readBracketArg(s, i);
      let condStr = '';
      if (condTop) {
        i = condTop.next;
        const cText = renderChemCondition(condTop.value);
        condStr = `^(${cText})`;
      }
      out.push(` harpoons.rtlb${condStr} `);
      continue;
    }

    if (s.startsWith('<->', i)) {
      i += 3;
      out.push(' <-> ');
      continue;
    }

    // 反应箭头 -> 或 ->[条件] 或 ->[\Delta]
    if (s.startsWith('->', i)) {
      i += 2;
      const condTop = readBracketArg(s, i);
      if (condTop) {
        i = condTop.next;
        const condBot = readBracketArg(s, i);
        const topExpr = renderChemCondition(condTop.value);
        if (condBot) {
          i = condBot.next;
          const botExpr = renderChemCondition(condBot.value);
          out.push(` stretch(->)^(${topExpr})_(${botExpr}) `);
        } else {
          out.push(` stretch(->)^(${topExpr}) `);
        }
      } else {
        out.push(' -> ');
      }
      continue;
    }

    if (s.startsWith('<-', i)) {
      i += 2;
      out.push(' <- ');
      continue;
    }

    // 单独的气体/沉淀符号：空白后的 ^ 或 v
    const prevIsSpaceOrStart = i === 0 || /\s/.test(s[i - 1]);
    const nextIsSpaceOrEnd = i + 1 >= s.length || /\s|[+=]/.test(s[i + 1]);
    if (ch === '^' && prevIsSpaceOrStart && nextIsSpaceOrEnd) {
      out.push(' arrow.t ');
      i++;
      continue;
    }
    if (ch === 'v' && prevIsSpaceOrStart && nextIsSpaceOrEnd) {
      out.push(' arrow.b ');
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
          out.push(`^(${escapeChemCharge(br.value)})`);
          continue;
        }
      }
      const m = s.slice(i).match(/^(\d*[+-]|\\?[A-Za-z0-9+-])/);
      if (m) {
        i += m[0].length;
        const val = m[0];
        if (val.length > 1) out.push(`^(${escapeChemCharge(val)})`);
        else out.push(`^${val}`);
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
          out.push(`_(${latexMathToTypst(br.value)})`);
          continue;
        }
      }
      const m = s.slice(i).match(/^([0-9]+|[A-Za-z])/);
      if (m) {
        i += m[0].length;
        out.push(m[0].length > 1 ? `_(${m[0]})` : `_${m[0]}`);
      }
      continue;
    }

    // LaTeX 命令如 \Delta, \uparrow, \downarrow, \cdot, \text{...}
    if (ch === '\\') {
      const m = s.slice(i).match(/^\\([A-Za-z]+)/);
      if (m) {
        const cmd = m[1];
        i += m[0].length;
        if (cmd === 'text' || cmd === 'mathrm') {
          const br = readBracedArg(s, i);
          if (br) {
            i = br.next;
            out.push(`"${escapeTypstString(br.value)}"`);
            continue;
          }
        }
        const mapped = LATEX_SYMBOL_MAP[cmd];
        if (mapped) {
          out.push(` ${mapped} `);
          continue;
        }
        out.push(` "${escapeTypstString(cmd)}" `);
        continue;
      }
      i++;
      continue;
    }

    // + / = 符号：判断是加号还是离子末尾电荷（如 Na+, OH-, Fe^3+）
    if (ch === '+' || ch === '-') {
      const prev = i > 0 ? s[i - 1] : '';
      const next = i + 1 < s.length ? s[i + 1] : '';
      const isTrailingCharge =
        (isUpper(prev) || isLower(prev) || isDigit(prev) || prev === ')' || prev === ']') &&
        (next === '' || /\s|[,;.)\]]/.test(next));
      if (isTrailingCharge) {
        out.push(`^${ch}`);
      } else {
        out.push(` ${ch} `);
      }
      i++;
      continue;
    }

    if (ch === '=') {
      out.push(' = ');
      i++;
      continue;
    }

    // 前导计量数（在开头或空白/加号/箭头/等号之后出现的数字）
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
        out.push(digits);
      } else {
        out.push(digits.length > 1 ? `_(${digits})` : `_${digits}`);
      }
      i = j;
      continue;
    }

    // 连续化学元素字母（如 CaCO, OH, H, Fe）直立输出
    if (isUpper(ch) || isLower(ch)) {
      let j = i;
      while (j < s.length && (isUpper(s[j]) || isLower(s[j]))) j++;
      const word = s.slice(i, j);
      out.push(`"${escapeTypstString(word)}"`);
      i = j;
      continue;
    }

    // 括号与标点
    if (ch === '(' || ch === ')' || ch === '[' || ch === ']') {
      out.push(ch);
      i++;
      continue;
    }

    // 其他非 ASCII（如中文状态标注）
    if (/[\u4e00-\u9fff]/.test(ch)) {
      let j = i;
      while (j < s.length && /[\u4e00-\u9fff]/.test(s[j])) j++;
      out.push(`"${escapeTypstString(s.slice(i, j))}"`);
      i = j;
      continue;
    }

    out.push(ch);
    i++;
  }

  return out.join('').replace(/\s{2,}/g, ' ').trim();
}

function escapeChemCharge(charge: string): string {
  return charge.trim().replace(/\s+/g, '');
}

function renderChemCondition(cond: string): string {
  const c = cond.trim();
  if (!c) return '""';
  if (c.includes('\\')) {
    return latexMathToTypst(c);
  }
  return `"${escapeTypstString(c)}"`;
}

/**
 * 将 LaTeX 数学表达式（不含外层 `$`）转为 Typst Math 语法
 */
export function latexMathToTypst(texRaw: string): string {
  if (!texRaw) return '';
  let s = String(texRaw).trim();
  if (!s) return '';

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
      if (out.length && out[out.length - 1] !== ' ') out.push(' ');
      i++;
      continue;
    }

    // 环境 \begin{...} ... \end{...}
    if (s.startsWith('\\begin{', i)) {
      const envArg = readBracedArg(s, i + '\\begin'.length);
      if (envArg) {
        const envName = envArg.value.trim();
        const endTag = `\\end{${envName}}`;
        const endIdx = s.indexOf(endTag, envArg.next);
        if (endIdx !== -1) {
          const body = s.slice(envArg.next, endIdx);
          i = endIdx + endTag.length;
          out.push(convertLatexEnvironment(envName, body));
          continue;
        }
      }
    }

    // \left / \right 伸缩定界符
    if (s.startsWith('\\left', i) && (i + 5 >= s.length || !/[A-Za-z]/.test(s[i + 5]))) {
      let j = skipSpaces(s, i + 5);
      if (s[j] === '.') {
        i = j + 1;
        continue;
      }
      if (s.startsWith('\\{', j)) {
        out.push('{');
        i = j + 2;
        continue;
      }
      if (s[j] === '(' || s[j] === '[' || s[j] === '|') {
        out.push(s[j]);
        i = j + 1;
        continue;
      }
      i = j;
      continue;
    }
    if (s.startsWith('\\right', i) && (i + 6 >= s.length || !/[A-Za-z]/.test(s[i + 6]))) {
      let j = skipSpaces(s, i + 6);
      if (s[j] === '.') {
        i = j + 1;
        continue;
      }
      if (s.startsWith('\\}', j)) {
        out.push('}');
        i = j + 2;
        continue;
      }
      if (s[j] === ')' || s[j] === ']' || s[j] === '|') {
        out.push(s[j]);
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
        out.push(' \\ ');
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
        out.push(`${wrapMathGroup(numExpr)}/${wrapMathGroup(denExpr)}`);
        continue;
      }

      // 根号：\sqrt[n]{X} 或 \sqrt{X}
      if (cmd === 'sqrt') {
        const rootIdx = readBracketArg(s, i);
        if (rootIdx) {
          const rad = readBracedArg(s, rootIdx.next) ?? readSingleAtom(s, rootIdx.next);
          i = rad.next;
          const nExpr = latexMathToTypst(rootIdx.value);
          const xExpr = latexMathToTypst(rad.value);
          out.push(`root(${nExpr}, ${xExpr})`);
        } else {
          const rad = readBracedArg(s, i) ?? readSingleAtom(s, i);
          i = rad.next;
          const xExpr = latexMathToTypst(rad.value);
          out.push(`sqrt(${xExpr})`);
        }
        continue;
      }

      // 化学式：\ce{...}
      if (cmd === 'ce') {
        const chem = readBracedArg(s, i);
        if (chem) {
          i = chem.next;
          out.push(ceToTypst(chem.value));
          continue;
        }
      }

      // 文本类：\text{...}, \mathrm{...}, \textbf{...}, \textit{...}, \mbox{...}, \operatorname{...}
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
          out.push(`"${escapeTypstString(txt.value)}"`);
          continue;
        }
      }

      if (cmd === 'mathrm' || cmd === 'rm') {
        const txt = readBracedArg(s, i);
        if (txt) {
          i = txt.next;
          // 若内部含上下标/分数等公式，递归转；纯单位/字母直接字符串直立
          if (/[\\^_{}]/.test(txt.value)) {
            out.push(`upright(${latexMathToTypst(txt.value)})`);
          } else {
            out.push(`"${escapeTypstString(txt.value)}"`);
          }
          continue;
        }
      }

      // 修饰符类：\mathbf, \boldsymbol, \overline, \bar, \underline, \vec, \overrightarrow, \hat, \widehat, \tilde, \widetilde, \boxed
      if (cmd === 'mathbf' || cmd === 'boldsymbol' || cmd === 'bm') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        out.push(`bold(${latexMathToTypst(arg.value)})`);
        continue;
      }
      if (cmd === 'overline' || cmd === 'bar') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        out.push(`overline(${latexMathToTypst(arg.value)})`);
        continue;
      }
      if (cmd === 'underline') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        out.push(`underline(${latexMathToTypst(arg.value)})`);
        continue;
      }
      if (cmd === 'vec' || cmd === 'overrightarrow') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        out.push(`arrow(${latexMathToTypst(arg.value)})`);
        continue;
      }
      if (cmd === 'hat' || cmd === 'widehat') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        out.push(`hat(${latexMathToTypst(arg.value)})`);
        continue;
      }
      if (cmd === 'tilde' || cmd === 'widetilde') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        out.push(`tilde(${latexMathToTypst(arg.value)})`);
        continue;
      }
      if (cmd === 'boxed') {
        const arg = readBracedArg(s, i) ?? readSingleAtom(s, i);
        i = arg.next;
        out.push(`rect(${latexMathToTypst(arg.value)})`);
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
              out.push(latexMathToTypst(textArg.value));
            }
          }
          continue;
        }
      }

      // 未知带参样式命令（如 \displaystyle, \limits, \nolimits）忽略
      if (cmd === 'displaystyle' || cmd === 'textstyle' || cmd === 'limits' || cmd === 'nolimits') {
        continue;
      }

      // 符号/希腊字母查表
      if (cmd in LATEX_SYMBOL_MAP) {
        const mapped = LATEX_SYMBOL_MAP[cmd];
        if (mapped) out.push(` ${mapped} `);
        continue;
      }

      // 未知 LaTeX 宏：安全降级为字符串，防止 Typst 报 unknown variable
      out.push(` "${escapeTypstString(cmd)}" `);
      continue;
    }

    // 下标与上标：_{...} / ^{...}
    if (ch === '_' || ch === '^') {
      const op = ch;
      i++;
      const nextSkip = skipSpaces(s, i);
      // 特殊处理 ^\circ → degree
      if (op === '^' && s.startsWith('\\circ', nextSkip)) {
        i = nextSkip + '\\circ'.length;
        out.push(' degree ');
        continue;
      }
      if (op === '^' && s[nextSkip] === '{') {
        const br = readBracedArg(s, nextSkip);
        if (br && br.value.trim() === '\\circ') {
          i = br.next;
          out.push(' degree ');
          continue;
        }
      }

      if (s[nextSkip] === '{') {
        const br = readBracedArg(s, nextSkip);
        if (br) {
          i = br.next;
          const inner = latexMathToTypst(br.value);
          out.push(`${op}(${inner})`);
          continue;
        }
      }
      const atom = readSingleAtom(s, nextSkip);
      i = atom.next;
      const converted = latexMathToTypst(atom.value);
      if (converted.length > 1 && !converted.startsWith('(')) {
        out.push(`${op}(${converted})`);
      } else {
        out.push(`${op}${converted}`);
      }
      continue;
    }

    // 多余未配对花括号（分组用）转为圆括号或内部内容
    if (ch === '{') {
      const br = readBracedArg(s, i);
      if (br) {
        i = br.next;
        out.push(latexMathToTypst(br.value));
        continue;
      }
    }
    if (ch === '}') {
      i++;
      continue;
    }

    // 连续 ASCII 字母：保留已知 Typst math 词，其余拆分为空格分隔单字母（如 AB -> A B, xy -> x y）
    if (/[A-Za-z]/.test(ch)) {
      let j = i;
      while (j < s.length && /[A-Za-z]/.test(s[j])) j++;
      const word = s.slice(i, j);
      if (word.length === 1) {
        out.push(word);
      } else if (KNOWN_TYPST_MATH_WORDS.has(word)) {
        out.push(` ${word} `);
      } else {
        out.push(word.split('').join(' '));
      }
      i = j;
      continue;
    }

    // 连续 CJK 中文/全角字符在数学模式中需加引号
    if (/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(ch)) {
      let j = i;
      while (j < s.length && /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/.test(s[j])) j++;
      out.push(`"${escapeTypstString(s.slice(i, j))}"`);
      i = j;
      continue;
    }

    // 双引号直接安全处理
    if (ch === '"') {
      out.push('\\"');
      i++;
      continue;
    }

    // 普通数字、运算符、标点
    out.push(ch);
    i++;
  }

  return out.join('').replace(/\s{2,}/g, ' ').trim();
}

function splitLatexRows(body: string): string[] {
  const rows: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '{') depth++;
    else if (body[i] === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0 && body[i] === '\\' && body[i + 1] === '\\') {
      rows.push(body.slice(start, i));
      i++;
      start = i + 1;
    }
  }
  rows.push(body.slice(start));
  return rows.map((r) => r.trim()).filter(Boolean);
}

function convertLatexEnvironment(envName: string, body: string): string {
  const rows = splitLatexRows(body);
  if (envName === 'cases') {
    const convertedRows = rows.map((r) => latexMathToTypst(r.replace(/&/g, ' ')));
    return `cases(${convertedRows.join(', ')})`;
  }
  if (envName === 'pmatrix' || envName === 'bmatrix' || envName === 'vmatrix' || envName === 'matrix') {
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
        .map((c) => latexMathToTypst(c))
        .join(', '),
    );
    return `mat(delim: ${delim}, ${matRows.join('; ')})`;
  }
  // aligned / align / array / gathered
  const convertedRows = rows.map((r) => latexMathToTypst(r.replace(/&/g, ' ')));
  return convertedRows.join(' \\ ');
}

interface TextSegment {
  type: 'text' | 'inline_math' | 'block_math';
  value: string;
}

/** 将混排文本切分为纯文本、行内公式、块级公式 */
export function splitMixedLatex(input: string): TextSegment[] {
  if (!input) return [];
  const s = String(input);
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

/**
 * 混排文本渲染为 Typst 标记语言：
 * - 普通正文段安全转义
 * - 公式段转换为 Typst Math 并包入 `$...$`（行内）或 `$ ... $`（块级）
 */
export function renderMixedToTypst(text: string | null | undefined): string {
  if (!text) return '';
  const segs = splitMixedLatex(String(text));
  return segs
    .map((seg) => {
      if (seg.type === 'text') {
        return escapeTypstText(seg.value);
      }
      const typstMath = latexMathToTypst(seg.value);
      if (!typstMath) return '';
      if (seg.type === 'block_math') {
        return `\n$ ${typstMath} $\n`;
      }
      // 行内公式：紧贴 `$` 与内容，Typst 识别为 inline math
      return `$${typstMath}$`;
    })
    .join('');
}

/**
 * 降级纯文本安全渲染器（双保险回退路径）：
 * 不进入 `$...$` 数学模式，直接将公式源码以安全转义/代码形式输出，确保 100% 不抛 Typst 语法错误。
 */
export function renderFallbackSafeTypst(text: string | null | undefined): string {
  if (!text) return '';
  return escapeTypstText(String(text));
}
