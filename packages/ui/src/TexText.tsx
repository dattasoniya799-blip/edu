/**
 * TexText · 标准 Markdown + 标准 LaTeX + 安全结构化表格混排渲染(C2 #6 / P1-20)
 *
 * - 标准 LaTeX:$行内$、$$行间$$、\(..\)、\[..\],KaTeX 渲染(含 mhchem \ce{});语法错误红色 mono 提示。
 * - 标准 Markdown:**加粗** / *斜体*(及 __ / _ 变体)、`行内代码`、有序/无序列表、软换行 → <br>。
 * - 安全表格与配图占位清理(P1-20):
 *   1) 自动清理残留 `[图:xxx]` 源码占位符,杜绝标签外露;
 *   2) 在交给转义/KaTeX 之前安全提取 `<table>...</table>` 的 `<tr>`/`<th>`/`<td>` 纯文本内容,
 *      使用 React 原生 `<div className="my-2 overflow-x-auto"><table ...>` + 递归 `<TexText>` 渲染单元格。
 */
import { useMemo } from 'react';
import katex from 'katex';
import 'katex/contrib/mhchem';
import 'katex/dist/katex.min.css';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** 清理教材/题干中残留的 `[图:xxx]` 占位标记,避免源码外露 */
export function stripFigurePlaceholders(src: string): string {
  if (!src) return src;
  return src
    .replace(/^[ \t]*\[图\s*[:：][^\n\]]*\][ \t]*\r?\n/gm, '')
    .replace(/[ \t]*\[图\s*[:：][^\n\]]*\][ \t]*/g, (match, offset: number, full: string) => {
      const prev = offset > 0 ? full[offset - 1] : '';
      const next = offset + match.length < full.length ? full[offset + match.length] : '';
      return /[A-Za-z0-9]/.test(prev) && /[A-Za-z0-9]/.test(next) ? ' ' : '';
    });
}

function stripOrphanTableTags(s: string): string {
  return s.replace(/<\/?(?:table|thead|tbody|tfoot|tr|th|td)\b[^>]*>/gi, '');
}

export interface ParsedTableCell {
  isHeader: boolean;
  content: string;
  colSpan?: number;
  rowSpan?: number;
}

export type TexSegment =
  | { kind: 'text'; content: string }
  | { kind: 'table'; rows: ParsedTableCell[][] };

function cleanTableCellText(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p\b[^>]*>/gi, '\n')
    .replace(/<(?:b|strong)\b[^>]*>([\s\S]*?)<\/(?:b|strong)>/gi, '**$1**')
    .replace(/<\/?(?:p|div|span|thead|tbody|tfoot)\b[^>]*>/gi, '')
    .replace(/&nbsp;/gi, ' ')
    .trim();
}

function parseSpanAttr(attrs: string, name: 'colspan' | 'rowspan'): number | undefined {
  const m = new RegExp(`\\b${name}\\s*=\\s*["']?(\\d+)["']?`, 'i').exec(attrs);
  if (!m) return undefined;
  const n = Number(m[1]);
  return Number.isInteger(n) && n > 1 && n <= 20 ? n : undefined;
}

function parseTableRows(tableInner: string): ParsedTableCell[][] {
  const rows: ParsedTableCell[][] = [];
  const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch: RegExpExecArray | null;
  while ((trMatch = trRegex.exec(tableInner)) !== null) {
    const rowCells: ParsedTableCell[] = [];
    const cellRegex = /<(th|td)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRegex.exec(trMatch[1])) !== null) {
      const isHeader = cellMatch[1].toLowerCase() === 'th';
      const attrs = cellMatch[2] ?? '';
      const content = cleanTableCellText(cellMatch[3] ?? '');
      const colSpan = parseSpanAttr(attrs, 'colspan');
      const rowSpan = parseSpanAttr(attrs, 'rowspan');
      rowCells.push({
        isHeader,
        content,
        ...(colSpan ? { colSpan } : {}),
        ...(rowSpan ? { rowSpan } : {}),
      });
    }
    if (rowCells.length > 0) {
      rows.push(rowCells);
    }
  }
  return rows;
}

function countUnescapedDollars(s: string): number {
  let count = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '$' && (i === 0 || s[i - 1] !== '\\')) count++;
  }
  return count;
}

/** 将源文本拆分为普通混排段与结构化表格段(纯解析函数,兼容 SSR 与浏览器) */
export function parseTexSegments(rawSrc: string): TexSegment[] {
  const cleaned = stripFigurePlaceholders(rawSrc ?? '');
  if (!/<table\b/i.test(cleaned)) {
    return [{ kind: 'text', content: stripOrphanTableTags(cleaned) }];
  }

  const segments: TexSegment[] = [];
  const tableRegex = /<table\b[^>]*>([\s\S]*?)<\/table>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tableRegex.exec(cleaned)) !== null) {
    // 若落在未闭合的 $...$ 公式内部则跳过
    if (countUnescapedDollars(cleaned.slice(0, match.index)) % 2 === 1) {
      continue;
    }
    if (match.index > lastIndex) {
      const before = stripOrphanTableTags(cleaned.slice(lastIndex, match.index)).replace(
        /^\r?\n+|\r?\n+$/g,
        (nl, off, str) => (off === 0 && segments.length > 0 ? '' : off + nl.length === str.length ? '' : nl),
      );
      if (before) segments.push({ kind: 'text', content: before });
    }
    const rows = parseTableRows(match[1] ?? '');
    if (rows.length > 0) {
      segments.push({ kind: 'table', rows });
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < cleaned.length) {
    let tail = stripOrphanTableTags(cleaned.slice(lastIndex));
    if (segments.length > 0) {
      tail = tail.replace(/^\r?\n+/, '');
    }
    if (tail) segments.push({ kind: 'text', content: tail });
  }

  return segments.length > 0 ? segments : [{ kind: 'text', content: '' }];
}

function safeTex(t: string, disp: boolean): string {
  try {
    return katex.renderToString(t, {
      displayMode: disp,
      throwOnError: true,
      // 真题数学模式内嵌中文(如 ρ_{水} / v_物)每次渲染都会刷 unicodeTextInMathMode 警告;
      // 仅静默此一项,其余问题仍照常 warn。throwOnError 维持不变。
      strict: (code: string) => (code === 'unicodeTextInMathMode' ? 'ignore' : 'warn'),
    });
  } catch {
    // 颜色用语义类(tex-error),由组件内联到 design-tokens 的 red —— 不写裸色值
    return `<span class="qm-tex-error" style="font-size:12px">[公式语法错误] ${esc(t)}</span>`;
  }
}

// 数学占位符:Unicode 私有区字符,esc() 与 Markdown 正则都不会匹配
const PH_OPEN = '';
const PH_CLOSE = '';
const ph = (i: number) => `${PH_OPEN}${i}${PH_CLOSE}`;

/** 行内 Markdown(输入须已 HTML 转义):代码 → 加粗 → 斜体 */
function renderInline(escaped: string): string {
  let s = escaped;
  // 行内代码优先(其内部不再解析强调)
  s = s.replace(/`([^`\n]+)`/g, '<code class="qm-md-code">$1</code>');
  // 加粗 **…** / __…__
  s = s.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__([^_\n]+?)__/g, '<strong>$1</strong>');
  // 斜体 *…*(剩余单星号)/ _…_(要求词边界,避免误伤普通下划线)
  s = s.replace(/\*([^*\n]+?)\*/g, '<em>$1</em>');
  s = s.replace(/(^|[^\w])_([^_\n]+?)_(?![\w])/g, '$1<em>$2</em>');
  return s;
}

/** 块级 Markdown:有序/无序列表 + 段落(软换行 → <br>,空行 → 段落分隔) */
function renderBlocks(src: string): string {
  const lines = src.split('\n');
  const parts: string[] = [];
  let text: string[] = [];
  const flushText = () => {
    if (text.length) {
      parts.push(text.join('<br>'));
      text = [];
    }
  };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const ul = /^[ \t]*[-*+][ \t]+(.*)$/.exec(line);
    const ol = /^[ \t]*\d+\.[ \t]+(.*)$/.exec(line);
    if (ul || ol) {
      flushText();
      const ordered = !ul;
      const items: string[] = [];
      while (i < lines.length) {
        const m = ordered
          ? /^[ \t]*\d+\.[ \t]+(.*)$/.exec(lines[i])
          : /^[ \t]*[-*+][ \t]+(.*)$/.exec(lines[i]);
        if (!m) break;
        items.push(`<li>${renderInline(esc(m[1]))}</li>`);
        i++;
      }
      parts.push(
        ordered
          ? `<ol class="qm-md-ol">${items.join('')}</ol>`
          : `<ul class="qm-md-ul">${items.join('')}</ul>`,
      );
      continue;
    }
    if (line.trim() === '') {
      flushText();
      if (parts.length && parts[parts.length - 1] !== '<br>') parts.push('<br>');
      i++;
      continue;
    }
    text.push(renderInline(esc(line)));
    i++;
  }
  flushText();
  return parts.join('');
}

/** 文本段中下一个公式定界符($ / \( / \[)的位置,无则 -1 */
function nextDelim(src: string, from: number): number {
  const cands = [src.indexOf('$', from), src.indexOf('\\(', from), src.indexOf('\\[', from)].filter(
    (x) => x >= 0,
  );
  return cands.length ? Math.min(...cands) : -1;
}

/**
 * 标准 Markdown + LaTeX 混排 → HTML(纯函数,便于单测)。
 * 兼容旧行为:$..$ 行内、$$..$$ 块级、\ce{} 化学式、未闭合按原文输出、纯文本 HTML 转义。
 * 另支持标准 LaTeX 定界符 \(..\) 行内、\[..\] 块级(大模型/DeepSeek 默认输出此形式)。
 */
export function renderMix(rawSrc: string): string {
  const src = stripOrphanTableTags(stripFigurePlaceholders(rawSrc ?? ''));
  const tokens: string[] = [];
  let work = '';
  let i = 0;
  const emit = (tex: string, disp: boolean) => {
    tokens.push(safeTex(tex, disp));
    work += ph(tokens.length - 1);
  };
  while (i < src.length) {
    if (src.startsWith('$$', i)) {
      const j = src.indexOf('$$', i + 2);
      if (j < 0) {
        work += src.slice(i);
        break;
      }
      emit(src.slice(i + 2, j), true);
      i = j + 2;
    } else if (src.startsWith('\\[', i)) {
      const j = src.indexOf('\\]', i + 2);
      if (j < 0) {
        work += src.slice(i);
        break;
      }
      emit(src.slice(i + 2, j), true);
      i = j + 2;
    } else if (src.startsWith('\\(', i)) {
      const j = src.indexOf('\\)', i + 2);
      if (j < 0) {
        work += src.slice(i);
        break;
      }
      emit(src.slice(i + 2, j), false);
      i = j + 2;
    } else if (src[i] === '$') {
      const j = src.indexOf('$', i + 1);
      if (j < 0) {
        work += src.slice(i);
        break;
      }
      emit(src.slice(i + 1, j), false);
      i = j + 1;
    } else {
      let j = nextDelim(src, i);
      if (j < 0) j = src.length;
      work += src.slice(i, j);
      i = j;
    }
  }
  let html = renderBlocks(work);
  // 占位符还原为已渲染公式(放在 Markdown 之后,避免公式内字符被解析)
  html = html.replace(
    new RegExp(`${PH_OPEN}(\\d+)${PH_CLOSE}`, 'g'),
    (_, n) => tokens[Number(n)] ?? '',
  );
  return html;
}

const BASE_TEX_CLS =
  'qm-tex text-current [&_.qm-tex-error]:text-red [&_.qm-tex-error]:font-mono [&_.qm-md-ul]:list-disc [&_.qm-md-ul]:pl-5 [&_.qm-md-ol]:list-decimal [&_.qm-md-ol]:pl-5 [&_li]:my-0.5 [&_.qm-md-code]:rounded [&_.qm-md-code]:bg-bg [&_.qm-md-code]:px-1 [&_.qm-md-code]:font-mono [&_.qm-md-code]:text-[0.9em]';

export interface TexTextProps {
  /** 混排源文本(标准 Markdown + $..$ 行内 / $$..$$ 块级 / \ce{} 化学式 / 安全结构化 <table>) */
  src: string;
  className?: string;
}

function LeafTexSpan({ src, className = '' }: TexTextProps) {
  const html = useMemo(() => renderMix(src), [src]);
  return (
    <span
      className={`${BASE_TEX_CLS} ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function TexText({ src, className = '' }: TexTextProps) {
  const segments = useMemo(() => parseTexSegments(src), [src]);
  const hasTable = segments.some((seg) => seg.kind === 'table');

  if (!hasTable) {
    return <LeafTexSpan src={segments[0]?.kind === 'text' ? segments[0].content : ''} className={className} />;
  }

  return (
    <div className={`${BASE_TEX_CLS} ${className}`.trim()}>
      {segments.map((seg, idx) => {
        if (seg.kind === 'text') {
          if (!seg.content.trim()) return null;
          return <LeafTexSpan key={`txt-${idx}`} src={seg.content} className="block" />;
        }

        const firstRowIsHeader = seg.rows[0]?.every((c) => c.isHeader) ?? false;
        const headRow = firstRowIsHeader ? seg.rows[0] : null;
        const bodyRows = firstRowIsHeader ? seg.rows.slice(1) : seg.rows;

        return (
          <div key={`tbl-${idx}`} className="my-2 overflow-x-auto">
            <table className="w-full border-collapse border border-line text-left text-[13px]">
              {headRow && (
                <thead>
                  <tr className="bg-bg">
                    {headRow.map((cell, cIdx) => (
                      <th
                        key={cIdx}
                        colSpan={cell.colSpan}
                        rowSpan={cell.rowSpan}
                        className="border border-line px-2.5 py-1.5 font-semibold text-ink"
                      >
                        <TexText src={cell.content} />
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              {bodyRows.length > 0 && (
                <tbody>
                  {bodyRows.map((row, rIdx) => (
                    <tr key={rIdx} className="bg-card">
                      {row.map((cell, cIdx) =>
                        cell.isHeader ? (
                          <th
                            key={cIdx}
                            colSpan={cell.colSpan}
                            rowSpan={cell.rowSpan}
                            className="border border-line bg-bg px-2.5 py-1.5 font-semibold text-ink"
                          >
                            <TexText src={cell.content} />
                          </th>
                        ) : (
                          <td
                            key={cIdx}
                            colSpan={cell.colSpan}
                            rowSpan={cell.rowSpan}
                            className="border border-line px-2.5 py-1.5 align-top text-ink"
                          >
                            <TexText src={cell.content} />
                          </td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              )}
            </table>
          </div>
        );
      })}
    </div>
  );
}
