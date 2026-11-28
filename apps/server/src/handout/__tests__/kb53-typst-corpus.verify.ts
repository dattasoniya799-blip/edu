/**
 * D-8 全量语料实测验证脚本：
 * 遍历 /data/kb53/book.json 全部数学/物理/化学知识条目 body（含扩展字段）、sides[].body、
 * 1,409 道例题 stem / options[].text / answer / answer_parts / analysis / note（共 7,840+ 文本字段），
 * 逐条经 renderMixedToTypst 转换并调用真实 @myriaddreamin/typst-ts-node-compiler 编译 PDF：
 * - 单字段 Typst 编译失败数必须 = 0
 * - 转换产物中残留裸宏名（xlongequal / xrightarrow / overset / widehat / mathrm 等）与裸 <table> / [图:] 必须 = 0
 *
 * 运行方式：
 *   npx --prefix /Users/apple1/Desktop/edu/jingyun tsx apps/server/src/handout/__tests__/kb53-typst-corpus.verify.ts
 */
import { NodeCompiler } from '@myriaddreamin/typst-ts-node-compiler';
import * as fs from 'fs';
import * as path from 'path';
import { renderMixedToTypst } from '../latex-to-typst.util';

interface CorpusFieldEntry {
  id: string;
  subject: string;
  kind: string;
  raw: string;
}

const FORBIDDEN_RAW_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'xlongequal', regex: /xlongequal/ },
  { label: 'xrightarrow', regex: /xrightarrow/ },
  { label: 'xleftarrow', regex: /xleftarrow/ },
  { label: 'xrightleftharpoons', regex: /xrightleftharpoons/ },
  { label: 'overset', regex: /"overset"|\boverset\b/ },
  { label: 'underset', regex: /"underset"|\bunderset\b/ },
  { label: 'widehat', regex: /"widehat"|\bwidehat\b/ },
  { label: 'overparen', regex: /"overparen"|\boverparen\b/ },
  { label: 'phantom', regex: /"phantom"|\bphantom\b/ },
  { label: 'raw <table>', regex: /\\?<table\b/i },
  { label: 'orphan table tag', regex: /\\?<\/?(?:table|tr|td|th|thead|tbody)\b/i },
  { label: 'raw [图:xxx]', regex: /\\?\[图:/ },
];

function resolveBookJsonPath(): string {
  const candidates = [
    path.resolve(process.cwd(), 'data/kb53/book.json'),
    path.resolve(process.cwd(), '../../data/kb53/book.json'),
    path.resolve(__dirname, '../../../../../data/kb53/book.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(`未找到 book.json，已检查路径: ${candidates.join(', ')}`);
}

function collectCorpusFields(book: Record<string, unknown[]>): {
  entries: CorpusFieldEntry[];
  exampleCount: number;
} {
  const entries: CorpusFieldEntry[] = [];
  let exampleCount = 0;

  for (const [subj, chapters] of Object.entries(book)) {
    if (!Array.isArray(chapters)) continue;
    for (const chRaw of chapters) {
      const ch = chRaw as Record<string, unknown>;
      const chTag = `${subj}:ch${String(ch.index ?? '0')}`;
      const sections = Array.isArray(ch.sections) ? ch.sections : [];

      for (const secRaw of sections) {
        const sec = secRaw as Record<string, unknown>;
        const secPrefix = `${chTag}:sec${String(sec.no ?? sec.title ?? '')}`;

        // 1. 侧栏 sides[].body
        const sides = Array.isArray(sec.sides) ? sec.sides : [];
        for (let sIdx = 0; sIdx < sides.length; sIdx++) {
          const side = sides[sIdx] as Record<string, unknown>;
          if (typeof side.body === 'string' && side.body.trim()) {
            entries.push({
              id: `${secPrefix}:side${String(side.no ?? sIdx)}`,
              subject: subj,
              kind: 'side.body',
              raw: side.body,
            });
          }
        }

        // 2. 知识/方法/考试清单条目 body 及扩展讲解字段
        const listsObj =
          sec.lists && typeof sec.lists === 'object'
            ? (sec.lists as Record<string, { items?: unknown[] }>)
            : {};
        for (const [listName, listBlock] of Object.entries(listsObj)) {
          const items = Array.isArray(listBlock?.items) ? listBlock.items : [];
          for (let iIdx = 0; iIdx < items.length; iIdx++) {
            const it = items[iIdx] as Record<string, unknown>;
            const itemPrefix = `${secPrefix}:${listName}[${iIdx}]`;
            for (const key of ['body', 'image_summary', 'ai_intuition'] as const) {
              const val = it[key];
              if (typeof val === 'string' && val.trim()) {
                entries.push({
                  id: `${itemPrefix}:${key}`,
                  subject: subj,
                  kind: `item.${key}`,
                  raw: val,
                });
              }
            }
            const qc = it.quick_check as { q?: unknown; a?: unknown } | undefined;
            if (qc && typeof qc === 'object') {
              if (typeof qc.q === 'string' && qc.q.trim()) {
                entries.push({
                  id: `${itemPrefix}:quick_check.q`,
                  subject: subj,
                  kind: 'item.quick_check.q',
                  raw: qc.q,
                });
              }
              if (typeof qc.a === 'string' && qc.a.trim()) {
                entries.push({
                  id: `${itemPrefix}:quick_check.a`,
                  subject: subj,
                  kind: 'item.quick_check.a',
                  raw: qc.a,
                });
              }
            }
          }
        }

        // 3. 1,409 道原书例题 stem / options[].text / answer / answer_parts / analysis / note
        const examples = Array.isArray(sec.examples) ? sec.examples : [];
        for (let exIdx = 0; exIdx < examples.length; exIdx++) {
          exampleCount++;
          const ex = examples[exIdx] as Record<string, unknown>;
          const exPrefix = `${secPrefix}:ex[${exIdx}]`;

          for (const key of ['stem', 'answer', 'analysis', 'note'] as const) {
            const val = ex[key];
            if (typeof val === 'string' && val.trim()) {
              entries.push({
                id: `${exPrefix}:${key}`,
                subject: subj,
                kind: `example.${key}`,
                raw: val,
              });
            }
          }

          if (Array.isArray(ex.answer_parts)) {
            for (let pIdx = 0; pIdx < ex.answer_parts.length; pIdx++) {
              const part = ex.answer_parts[pIdx];
              if (typeof part === 'string' && part.trim()) {
                entries.push({
                  id: `${exPrefix}:answer_parts[${pIdx}]`,
                  subject: subj,
                  kind: 'example.answer_part',
                  raw: part,
                });
              }
            }
          }

          const options = Array.isArray(ex.options) ? ex.options : [];
          for (const optRaw of options) {
            const opt = optRaw as { label?: unknown; text?: unknown };
            if (typeof opt.text === 'string' && opt.text.trim()) {
              entries.push({
                id: `${exPrefix}:opt[${String(opt.label ?? '')}]`,
                subject: subj,
                kind: 'example.option',
                raw: opt.text,
              });
            }
          }
        }
      }
    }
  }

  return { entries, exampleCount };
}

function main(): void {
  const t0 = Date.now();
  const bookPath = resolveBookJsonPath();
  const book = JSON.parse(fs.readFileSync(bookPath, 'utf8')) as Record<string, unknown[]>;
  const { entries, exampleCount } = collectCorpusFields(book);

  console.log(
    `[kb53-typst-verify] 已加载 ${bookPath}：例题总数=${exampleCount}，待验证非空文本字段=${entries.length}`,
  );

  const compiler = NodeCompiler.create();
  const preamble = `#set text(font: ("Noto Sans CJK SC", "PingFang SC", "Source Han Sans SC", "Songti SC", "SimHei"), size: 10pt, lang: "zh")\n`;

  const compileFailures: Array<{ id: string; err: string; raw: string; typst: string }> = [];
  const rawMacroHits: Array<{ id: string; label: string; raw: string; typst: string }> = [];

  for (let idx = 0; idx < entries.length; idx++) {
    const entry = entries[idx];
    const typst = renderMixedToTypst(entry.raw);

    for (const pat of FORBIDDEN_RAW_PATTERNS) {
      if (pat.regex.test(typst)) {
        rawMacroHits.push({
          id: entry.id,
          label: pat.label,
          raw: entry.raw.slice(0, 200),
          typst: typst.slice(0, 200),
        });
      }
    }

    try {
      compiler.pdf({ mainFileContent: preamble + typst });
    } catch (e) {
      compileFailures.push({
        id: entry.id,
        err: e instanceof Error ? e.message : String(e),
        raw: entry.raw.slice(0, 240),
        typst: typst.slice(0, 240),
      });
    }

    if ((idx + 1) % 2000 === 0) {
      console.log(
        `[kb53-typst-verify] 进度 ${idx + 1}/${entries.length} · 当前编译失败=${compileFailures.length} · 残留裸宏=${rawMacroHits.length}`,
      );
    }
  }

  const elapsedSec = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(
    `\n[kb53-typst-verify] 完成！总字段=${entries.length}（>=7840），耗时=${elapsedSec}s，编译失败=${compileFailures.length}，残留裸宏/裸标签=${rawMacroHits.length}`,
  );

  if (rawMacroHits.length > 0) {
    console.error('\n=== 发现残留裸宏/标签样本 ===');
    for (const h of rawMacroHits.slice(0, 20)) {
      console.error(`  [${h.id}] 命中 ${h.label}\n    RAW: ${JSON.stringify(h.raw)}\n    TYP: ${JSON.stringify(h.typst)}`);
    }
  }

  if (compileFailures.length > 0) {
    console.error('\n=== 发现 Typst 编译失败样本 ===');
    for (const f of compileFailures.slice(0, 25)) {
      console.error(`  [${f.id}] ${f.err.split('\n')[0]}\n    RAW: ${JSON.stringify(f.raw)}\n    TYP: ${JSON.stringify(f.typst)}`);
    }
  }

  if (entries.length < 7840 || compileFailures.length > 0 || rawMacroHits.length > 0) {
    process.exit(1);
  }
}

main();
