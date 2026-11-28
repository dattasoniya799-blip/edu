/**
 * TexText / renderMix · 25 条公式用例(样例取自原型 v0.4 实际出现的公式)
 * 约定:
 *  - 渲染成功 → 输出含 class="katex"(行内)或 katex-display(块级),且不残留原始 $ 定界符
 *  - 语法错误 → 红色 mono 提示 [公式语法错误](与原型 safeTex 一致)
 *  - 纯文本 → HTML 转义,\n → <br>
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseTexSegments, renderMix, stripFigurePlaceholders, TexText } from '../TexText';

const okInline = (html: string) => {
  expect(html).toContain('class="katex"');
  expect(html).not.toContain('[公式语法错误]');
};

describe('renderMix · 25 条公式用例', () => {
  // ---- 行内公式(原型题干/选项样例) ----
  it('01 幂:$x^{2}$', () => okInline(renderMix('$x^{2}$')));
  it('02 分式:$\\dfrac{a}{b}$', () => okInline(renderMix('$\\dfrac{a}{b}$')));
  it('03 根式:$\\sqrt{x}$', () => okInline(renderMix('$\\sqrt{x}$')));
  it('04 角度:$\\angle A=90^{\\circ}$', () => okInline(renderMix('$\\angle A=90^{\\circ}$')));
  it('05 三角形:$\\triangle ABC$', () => okInline(renderMix('$\\triangle ABC$')));
  it('06 物理公式:$v=v_0+at$', () => okInline(renderMix('$v=v_0+at$')));
  it('07 单位:$a=4\\,\\text{m/s}^2$', () => okInline(renderMix('$a=4\\,\\text{m/s}^2$')));
  it('08 负分数:$k=\\dfrac{-6}{2}=-3$', () => okInline(renderMix('$k=\\dfrac{-6}{2}=-3$')));
  it('09 一次函数:$y=2x+1$', () => okInline(renderMix('$y=2x+1$')));
  it('10 坐标:$(0,\\ b)$', () => okInline(renderMix('$(0,\\ b)$')));
  it('11 下标:$x_{1}$', () => okInline(renderMix('$x_{1}$')));
  it('12 行内方程组:$\\begin{cases} k+b=3 \\\\ -k+b=-1 \\end{cases}$', () =>
    okInline(renderMix('$\\begin{cases} k+b=3 \\\\ -k+b=-1 \\end{cases}$')));

  // ---- mhchem 化学式 ----
  it('13 化学式:$\\ce{Cl2}$', () => okInline(renderMix('$\\ce{Cl2}$')));
  it('14 化学方程式:$\\ce{2H2 + O2 -> 2H2O}$', () => okInline(renderMix('$\\ce{2H2 + O2 -> 2H2O}$')));
  it('15 加热条件+气体符号:$\\ce{MnO2 + 4HCl ->[\\Delta] MnCl2 + Cl2 ^ + 2H2O}$', () =>
    okInline(renderMix('$\\ce{MnO2 + 4HCl ->[\\Delta] MnCl2 + Cl2 ^ + 2H2O}$')));
  it('16 摩尔混排:$1\\,\\text{mol}\\ \\ce{Cl2}$', () => okInline(renderMix('$1\\,\\text{mol}\\ \\ce{Cl2}$')));

  // ---- 块级公式 ----
  it('17 块级方程组:$$\\begin{cases} x+y=5 \\\\ x-y=1 \\end{cases}$$', () => {
    const html = renderMix('$$\\begin{cases} x+y=5 \\\\ x-y=1 \\end{cases}$$');
    expect(html).toContain('katex-display');
    expect(html).not.toContain('[公式语法错误]');
  });
  it('18 块级方程组:$$\\begin{cases} y=2x+1 \\\\ y=-x+4 \\end{cases}$$', () => {
    const html = renderMix('$$\\begin{cases} y=2x+1 \\\\ y=-x+4 \\end{cases}$$');
    expect(html).toContain('katex-display');
  });

  // ---- 文本/公式混排 ----
  it('19 题干混排(原型 seed 题干)', () => {
    const html = renderMix('将直线 $y=2x+1$ 向下平移 $3$ 个单位长度后,所得直线的解析式为(  )');
    expect(html).toContain('将直线');
    expect(html).toContain('class="katex"');
    expect(html).toContain('个单位长度后');
  });
  it('20 多公式混排:$A(1,3)$ 与 $B(-1,-1)$', () => {
    const html = renderMix('经过点 $A(1,3)$ 与点 $B(-1,-1)$');
    expect(html.match(/class="katex"/g)?.length).toBeGreaterThanOrEqual(2);
  });
  it('21 换行转 <br>', () => {
    const html = renderMix('第一行\n第二行 $x=2$');
    expect(html).toContain('第一行<br>第二行');
    expect(html).toContain('class="katex"');
  });

  // ---- 错误与边界(与原型行为一致) ----
  it('22 语法错误 → 红色 mono 提示', () => {
    const html = renderMix('$\\frac{1}{$');
    expect(html).toContain('[公式语法错误]');
    expect(html).toContain('qm-tex-error');
    expect(html).not.toContain('class="katex"');
  });
  it('23 未闭合 $ → 按原文转义输出', () => {
    const html = renderMix('价格为 $9.9');
    expect(html).toBe('价格为 $9.9');
  });
  it('24 未闭合 $$ → 按原文转义输出', () => {
    const html = renderMix('$$x+1');
    expect(html).toBe('$$x+1');
  });
  it('25 纯文本 HTML 转义(防注入)', () => {
    const html = renderMix('a<b & c>d <script>alert(1)</script>');
    expect(html).toContain('a&lt;b &amp; c&gt;d');
    expect(html).not.toContain('<script>');
  });
});

describe('renderMix · 标准 Markdown(C2 #6)', () => {
  it('M1 加粗 **text** → <strong>', () => {
    const html = renderMix('这是 **重点内容** 哦');
    expect(html).toContain('<strong>重点内容</strong>');
  });
  it('M2 加粗 __text__ → <strong>', () => {
    expect(renderMix('__关键__')).toContain('<strong>关键</strong>');
  });
  it('M3 斜体 *text* → <em>', () => {
    const html = renderMix('注意 *斜体* 部分');
    expect(html).toContain('<em>斜体</em>');
  });
  it('M4 斜体 _text_(词边界)→ <em>', () => {
    expect(renderMix('值 _x_ 变化')).toContain('<em>x</em>');
  });
  it('M5 行内代码 `code`', () => {
    expect(renderMix('调用 `useState` 即可')).toContain('<code class="qm-md-code">useState</code>');
  });
  it('M6 无序列表 → <ul><li>', () => {
    const html = renderMix('要点:\n- 第一点\n- 第二点');
    expect(html).toContain('<ul class="qm-md-ul">');
    expect(html).toContain('<li>第一点</li>');
    expect(html).toContain('<li>第二点</li>');
  });
  it('M7 有序列表 → <ol><li>', () => {
    const html = renderMix('1. 设式\n2. 代入\n3. 求解');
    expect(html).toContain('<ol class="qm-md-ol">');
    expect(html.match(/<li>/g)?.length).toBe(3);
  });
  it('M8 Markdown + 行内公式混排', () => {
    const html = renderMix('**结论**:函数为 $y=2x+1$,*斜率* 为 2');
    expect(html).toContain('<strong>结论</strong>');
    expect(html).toContain('<em>斜率</em>');
    expect(html).toContain('class="katex"');
  });
  it('M9 列表项内含行内公式', () => {
    const html = renderMix('- 当 $x=1$ 时 $y=3$\n- 当 $x=-1$ 时 $y=-1$');
    expect(html).toContain('<li>');
    expect(html.match(/class="katex"/g)?.length).toBeGreaterThanOrEqual(2);
  });
  it('M10 加粗内含行间公式', () => {
    const html = renderMix('强调:$$a^2+b^2=c^2$$ 是勾股定理');
    expect(html).toContain('katex-display');
    expect(html).toContain('是勾股定理');
  });
  it('M11 公式内的 * 与 _ 不被 Markdown 解析', () => {
    const html = renderMix('$a_1 \\cdot b_2$');
    expect(html).toContain('class="katex"');
    expect(html).not.toContain('<em>');
    expect(html).not.toContain('<strong>');
  });
  it('M12 错误公式仍红色提示,Markdown 正常', () => {
    const html = renderMix('**注意** $\\frac{1}{$ 语法错误');
    expect(html).toContain('<strong>注意</strong>');
    expect(html).toContain('[公式语法错误]');
    expect(html).toContain('qm-tex-error');
  });
});

describe('renderMix · 标准 LaTeX 定界符 \\(..\\) / \\[..\\](大模型默认输出)', () => {
  it('L1 行内 \\(x^2\\) → katex', () => okInline(renderMix('结果是 \\(x^2\\) 哦')));
  it('L2 行内 \\(\\frac{a}{b}\\) → katex,无残留定界符', () => {
    const html = renderMix('比值 \\(\\frac{a}{b}\\) 为常数');
    expect(html).toContain('class="katex"');
    expect(html).not.toContain('\\(');
    expect(html).not.toContain('\\)');
  });
  it('L3 块级 \\[a^2+b^2=c^2\\] → katex-display', () => {
    const html = renderMix('勾股定理:\\[a^2+b^2=c^2\\]');
    expect(html).toContain('katex-display');
    expect(html).not.toContain('[公式语法错误]');
  });
  it('L4 与 $..$ 混用', () => {
    const html = renderMix('已知 $y=2x$,则 \\(y(1)=2\\)');
    expect(html.match(/class="katex"/g)?.length).toBeGreaterThanOrEqual(2);
  });
  it('L5 Markdown + \\(..\\) 混排', () => {
    const html = renderMix('**结论**:斜率 \\(k=2\\)');
    expect(html).toContain('<strong>结论</strong>');
    expect(html).toContain('class="katex"');
  });
  it('L6 未闭合 \\( → 按原文输出', () => {
    expect(renderMix('遗漏闭合 \\(x+1')).toBe('遗漏闭合 \\(x+1');
  });
  it('L7 列表项内含 \\(..\\)', () => {
    const html = renderMix('- 当 \\(x=1\\) 时\n- 当 \\(x=-1\\) 时');
    expect(html).toContain('<li>');
    expect(html.match(/class="katex"/g)?.length).toBeGreaterThanOrEqual(2);
  });
});

describe('TexText 组件', () => {
  it('渲染公式且错误提示挂红色类', () => {
    const ok = renderToStaticMarkup(<TexText src="掌握 $y=kx+b$ 即可" />);
    expect(ok).toContain('class="katex"');
    const bad = renderToStaticMarkup(<TexText src="$\\frac{$" />);
    expect(bad).toContain('[公式语法错误]');
    expect(bad).toContain('.qm-tex-error]:text-red');
  });

  it('P1-20：安全识别并渲染 <table>...</table> 结构与单元格 KaTeX 公式，杜绝标签源码外露与脚本注入', () => {
    const src = [
      '函数变化规律表 [图:math_p108_f02]：',
      '<table>',
      '  <tr><th>参数条件</th><th>图象经过象限</th></tr>',
      '  <tr><td>$k>0, b>0$</td><td>一、二、三象限<br>递增</td></tr>',
      '  <tr><td colspan="2">特殊情形：$\\ce{H2O}$ 与 <script>alert(1)</script></td></tr>',
      '</table>',
      '请结合图象记忆。',
    ].join('\n');

    const segments = parseTexSegments(src);
    expect(segments.some((s) => s.kind === 'table')).toBe(true);

    const html = renderToStaticMarkup(<TexText src={src} />);
    expect(html).toContain('overflow-x-auto');
    expect(html).toContain('<table');
    expect(html).toContain('<thead');
    expect(html).toContain('<th');
    expect(html).toContain('<td');
    expect(html.toLowerCase()).toContain('colspan="2"');
    expect(html).toContain('class="katex"');
    expect(html).not.toContain('&lt;table&gt;');
    expect(html).not.toContain('&lt;tr&gt;');
    expect(html).not.toContain('&lt;td&gt;');
    expect(html).not.toContain('[图:');
    expect(html).not.toContain('math_p108_f02');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('P1-20：彻底清理残留的 [图:id] 占位符', () => {
    expect(stripFigurePlaceholders('如图 [图:phys_17_01] 所示电路')).toBe('如图所示电路');
    expect(stripFigurePlaceholders('[图:chem_01]\n酸碱中和曲线')).toBe('酸碱中和曲线');
    const html = renderToStaticMarkup(<TexText src="光滑水平面 [图:fig-99] 上滑块质量 $m=2\\text{ kg}$" />);
    expect(html).not.toContain('[图:');
    expect(html).not.toContain('fig-99');
    expect(html).toContain('class="katex"');
  });

  it('修复多空填空题连续下划线 ____ ... ____ 被误解析为 <strong> 加粗', () => {
    const stem = '(1)明矾的作用是____，图中还缺少的一种仪器是____。';
    const html = renderMix(stem);
    expect(html).not.toContain('<strong>');
    expect(html).not.toContain('<em>');
    expect(html).toBe('(1)明矾的作用是____，图中还缺少的一种仪器是____。');

    // 三连及六连下划线同样保持填空横线，同时标准双下划线 __加粗__ 仍正常生效
    const mixed = renderMix('填空一 ___ 与填空二 ______，但 __重点词汇__ 仍加粗');
    expect(mixed).toContain('___');
    expect(mixed).toContain('______');
    expect(mixed).toContain('<strong>重点词汇</strong>');
    expect(mixed).not.toContain('<strong> 与填空二 ');
  });

  it('支持嵌套 <table>（如 PHY-KB-17-01-K01 实验表格内嵌数据表）且不丢失外层后续行或外露标签', () => {
    const nestedSrc = [
      '<table>',
      '  <tr><td>实验目的</td><td>探究电流与电压的关系</td><td>探究电流与电阻的关系</td></tr>',
      '  <tr>',
      '    <td>实验表格</td>',
      '    <td><table><tr><th>数据序号</th><th>1</th><th>2</th></tr><tr><td>电阻/$\\Omega$</td><td colspan="2">5</td></tr></table></td>',
      '    <td><table><tr><th>数据序号</th><th>1</th><th>2</th></tr><tr><td>电压/V</td><td colspan="2">3</td></tr></table></td>',
      '  </tr>',
      '  <tr><td>实验结论</td><td colspan="2">电阻一定时，电流与电压成正比</td></tr>',
      '</table>',
    ].join('');

    const segments = parseTexSegments(nestedSrc);
    expect(segments).toHaveLength(1);
    expect(segments[0]?.kind).toBe('table');
    if (segments[0]?.kind === 'table') {
      expect(segments[0].rows).toHaveLength(3);
    }

    const html = renderToStaticMarkup(<TexText src={nestedSrc} />);
    expect(html.match(/<table\b/g)?.length).toBe(3);
    expect(html).toContain('探究电流与电压的关系');
    expect(html).toContain('数据序号');
    expect(html).toContain('电阻一定时，电流与电压成正比');
    expect(html).toContain('class="katex"');
    expect(html).not.toContain('&lt;table');
    expect(html).not.toContain('&lt;/table');
    expect(html).not.toContain('&lt;tr');
    expect(html).not.toContain('&lt;/tr');
    expect(html).not.toContain('&lt;td');
    expect(html).not.toContain('&lt;/td');
  });
});
