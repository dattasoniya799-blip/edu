/**
 * 《53 初中知识清单》（数学/物理/化学）全量幂等导入器 (Stage 2 C-1)
 *
 * 用法:
 *   npx tsx tools/import-kb53.ts --org 1 --dir ../../data/kb53 [--report IMPORT_REPORT-kb53.md]
 *
 * 功能:
 *   1. 三张统一图谱 upsert: math_junior_kb53_v2 / physics_junior_kb53_v2 / chemistry_junior_kb53_v2
 *   2. 三级节点全量 upsert: 65 章(level=1) + 210 节(level=2) + 1,644 条 K/F/E(level=3, 含 meta/sides/stage1 充实)
 *   3. 关系边 kp_edges 事务内先删后插(幂等重建): parent_child + 1,375 prereq(含跨学科) + 1,981 uses
 *   4. 2,349 张插图增量同步至 <UPLOAD_ROOT>/question_figure/<orgId>/kb53/
 *   5. 1,409 道原书例题全量幂等入库(questions + question_options + question_tags, 按 stats->>'kb53Key' 去重)
 */
import 'dotenv/config';
import { createHash } from 'crypto';
import { Client } from 'pg';
import * as fs from 'fs';
import * as path from 'path';

const DB = process.env.DATABASE_URL ?? 'postgresql://jingyun:jingyun_dev@127.0.0.1:5432/jingyun_dev';

type SubjectKey = 'math' | 'physics' | 'chem';
type ItemCategory = 'kp' | 'method' | 'exam';
type QType = 'single' | 'multi' | 'blank' | 'solution';

interface SubjectMeta {
  key: SubjectKey;
  graphCode: string;
  subject: '数学' | '物理' | '化学';
  prefix: 'MATH' | 'PHY' | 'CHE';
}

const SUBJECTS: SubjectMeta[] = [
  { key: 'math', graphCode: 'math_junior_kb53_v2', subject: '数学', prefix: 'MATH' },
  { key: 'physics', graphCode: 'physics_junior_kb53_v2', subject: '物理', prefix: 'PHY' },
  { key: 'chem', graphCode: 'chemistry_junior_kb53_v2', subject: '化学', prefix: 'CHE' },
];

const SUBJECT_MAP = new Map<SubjectKey, SubjectMeta>(SUBJECTS.map((s) => [s.key, s]));

const LIST_TO_TYPE: Record<string, ItemCategory> = {
  知识清单: 'kp',
  方法清单: 'method',
  考试清单: 'exam',
};

const TYPE_CODE: Record<ItemCategory, 'K' | 'F' | 'E'> = {
  kp: 'K',
  method: 'F',
  exam: 'E',
};

const MATH_GRADE_BY_CH: Record<number, string> = {
  1: '初一', 2: '初一', 3: '初二', 4: '初一', 5: '初二', 6: '初二', 7: '初一', 8: '初一',
  9: '初三', 10: '初二', 11: '初一', 12: '初一', 13: '初二', 14: '初三', 15: '初三', 16: '初一',
  17: '初一', 18: '初一', 19: '初二', 20: '初二', 21: '初二', 22: '初二', 23: '初二', 24: '初三',
  25: '初三', 26: '初三', 27: '初三', 28: '初三', 29: '初一', 30: '初二', 31: '初三',
};

function chapterGrade(subj: SubjectKey, chIndex: number): string {
  if (subj === 'chem') return '初三';
  if (subj === 'physics') return chIndex <= 12 ? '初二' : '初三';
  return MATH_GRADE_BY_CH[chIndex] ?? '初二';
}

function formatChapterName(subj: SubjectKey, ch: any): string {
  const title = String(ch.title ?? '').trim();
  const no = ch.no != null ? String(ch.no).trim() : '';
  let raw = title;
  if (subj === 'chem') {
    raw = Number(ch.index) === 12 ? `第二部分 ${title}` : `第${no}单元 ${title}`;
  } else if (no) {
    raw = `第${no}章 ${title}`;
  }
  return raw.slice(0, 64);
}

function arg(name: string, dflt?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  if (i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) return process.argv[i + 1];
  if (dflt !== undefined) return dflt;
  console.error(`缺少参数 --${name}`);
  process.exit(1);
}

function resolveDir(dirArg: string): string {
  const scriptDir = path.dirname(process.argv[1]);
  const candidates = [
    path.resolve(dirArg),
    path.resolve(scriptDir, '../../..', dirArg),
    path.resolve(scriptDir, '..', dirArg),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isDirectory()) return c;
  }
  console.error(`目录不存在: ${candidates.join(' 或 ')}`);
  process.exit(1);
}

function figIdOf(f: any): string | null {
  if (!f) return null;
  if (typeof f === 'string') return f.trim() || null;
  if (typeof f === 'object' && typeof f.id === 'string') return f.id.trim() || null;
  return null;
}

function figOssKey(orgId: number, subj: SubjectKey, figId: string): string {
  const clean = figId.replace(/\.jpg$/i, '');
  const fileName = clean.startsWith(`${subj}_`) ? `${clean}.jpg` : `${subj}_${clean}.jpg`;
  return `question_figure/${orgId}/kb53/${fileName}`;
}

function extractInlineFigIds(text: string | null | undefined): string[] {
  if (!text) return [];
  const out: string[] = [];
  for (const m of text.matchAll(/\[图:([^\]]+)\]/g)) {
    if (m[1]?.trim()) out.push(m[1].trim());
  }
  return out;
}

export function resolveFigSrcPath(
  figsRoot: string,
  subj: SubjectKey,
  figId: string,
): string | null {
  const clean = figId.replace(/\.(jpg|jpeg|png)$/i, '');
  const withoutPrefix = clean.startsWith(`${subj}_`) ? clean.slice(subj.length + 1) : clean;
  const candidates = [
    path.join(figsRoot, subj, figId),
    path.join(figsRoot, subj, `${clean}.jpg`),
    path.join(figsRoot, subj, `${withoutPrefix}.jpg`),
    path.join(figsRoot, subj, `${subj}_${withoutPrefix}.jpg`),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
  }
  return null;
}

export function cleanFigPlaceholders(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/^[ \t]*\[图:[^\]]+\][ \t]*$/gm, '')
    .replace(/\[图:[^\]]+\]/g, '（见附图）')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function normalizeBlankAnswerPart(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '见解析';
  // P1-13: 单空答案形如 $-0.8$、$3.5$、$12$(外层 $...$ 且内部仅正负号/纯数字/小数点)剥去外层 $
  const m = trimmed.match(/^\$\s*([+-]?\d+(?:\.\d+)?)\s*\$$/);
  if (m) return m[1];
  return trimmed;
}

function buildRubric(analysis: string, fallbackRef: string): { step: number; desc: string; score: number }[] {
  const src = analysis || fallbackRef;
  const segs = src
    .split(/\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== '见解析附图')
    .slice(0, 3);
  if (segs.length >= 2) {
    const scores = segs.length === 2 ? [5, 5] : [3, 3, 4];
    return segs.map((s, i) => ({ step: i + 1, desc: s.slice(0, 120), score: scores[i] }));
  }
  return [{ step: 1, desc: '完整解答:过程正确、结果正确', score: 10 }];
}

export function renderItemContent(it: any): string | null {
  const rawBody = typeof it.body === 'string' ? it.body.trim() : '';
  const imgSum = cleanFigPlaceholders(typeof it.image_summary === 'string' ? it.image_summary : '');
  if (!rawBody) return imgSum || null;
  // P1-20: 清洗正文 [图:xxx] 占位符,纯图条目优先使用结构化转写或可读说明,不留源码残渣
  const cleanedBody = cleanFigPlaceholders(rawBody);
  if (!cleanedBody) {
    return imgSum || '（详见教材配图）';
  }
  return cleanedBody;
}

interface NodeDraft {
  subj: SubjectKey;
  graphCode: string;
  code: string;
  name: string;
  parentCode: string | null;
  level: number;
  category: ItemCategory | null;
  grade: string | null;
  chapter: string | null;
  section: string | null;
  difficulty: number | null;
  examWeight: number | null;
  summary: string | null;
  content: string | null;
  meta: Record<string, unknown>;
  sourceRefs: unknown[];
}

interface EdgeDraft {
  graphCode: string;
  fromCode: string;
  toCode: string;
  relation: 'parent_child' | 'prerequisite' | 'related';
  confidence: number | null;
  rationale: string | null;
}

interface QuestionFigure {
  ossKey: string;
  position: number;
  anchor: { target: 'stem' | 'option' | 'analysis'; ref?: string };
}

interface QuestionDraft {
  kb53Key: string;
  legacyKb53Key: string;
  subject: '数学' | '物理' | '化学';
  chapter: string;
  qtype: QType;
  stemLatex: string;
  figures: QuestionFigure[];
  options: { label: string; contentLatex: string; isCorrect: boolean }[];
  answer: Record<string, unknown>;
  rubric: { step: number; desc: string; score: number }[];
  analysisLatex: string | null;
  difficulty: number;
  tagCodes: string[];
  source: string | null;
}

async function main() {
  const orgId = Number(arg('org'));
  if (!Number.isInteger(orgId) || orgId <= 0) {
    console.error(`--org 必须为正整数: ${orgId}`);
    process.exit(1);
  }
  const dataDir = resolveDir(arg('dir', '../../data/kb53'));
  const reportArg = arg('report', 'IMPORT_REPORT-kb53.md');
  const allowMissingFigs = process.argv.includes('--allow-missing-figs');

  const bookPath = path.join(dataDir, 'book.json');
  const relPath = path.join(dataDir, 'relations.json');
  if (!fs.existsSync(bookPath) || !fs.existsSync(relPath)) {
    console.error(`缺少 book.json 或 relations.json: ${dataDir}`);
    process.exit(1);
  }

  const book = JSON.parse(fs.readFileSync(bookPath, 'utf8')) as Record<SubjectKey, any[]>;
  const rel = JSON.parse(fs.readFileSync(relPath, 'utf8')) as {
    meta?: Record<string, unknown>;
    items: Array<{ id: string; [k: string]: unknown }>;
    prereq: Array<{ from: string; to: string; strength?: string; why?: string; also_indirect?: boolean }>;
    uses: Array<{ item: string; kp: string; role?: string }>;
    roots: string[];
  };

  // ---------------- 1. D-2 插图目录强校验与增量同步 ----------------
  const figsRoot = path.join(dataDir, 'figs');
  if (!allowMissingFigs) {
    if (!fs.existsSync(figsRoot) || !fs.statSync(figsRoot).isDirectory()) {
      throw new Error(
        `插图根目录缺失: ${figsRoot}（如在无图测试环境请显式传 --allow-missing-figs）`,
      );
    }
    for (const s of SUBJECTS) {
      const subjFigsDir = path.join(figsRoot, s.key);
      if (!fs.existsSync(subjFigsDir) || !fs.statSync(subjFigsDir).isDirectory()) {
        throw new Error(
          `学科插图目录缺失: ${subjFigsDir}（如在无图测试环境请显式传 --allow-missing-figs）`,
        );
      }
    }
  }
  const assertFigFileExists = (subj: SubjectKey, figId: string, refOwner: string) => {
    if (allowMissingFigs) return;
    if (!resolveFigSrcPath(figsRoot, subj, figId)) {
      throw new Error(
        `插图源文件缺失: ${refOwner} 引用了 figs/${subj}/${figId}，但在磁盘上未找到`,
      );
    }
  };
  const uploadRoot = process.env.UPLOAD_ROOT
    ? path.resolve(process.env.UPLOAD_ROOT)
    : path.resolve(path.dirname(process.argv[1]), '..', 'storage');
  let figCopied = 0;
  let figSkipped = 0;
  if (fs.existsSync(figsRoot) && fs.statSync(figsRoot).isDirectory()) {
    const destDir = path.join(uploadRoot, 'question_figure', String(orgId), 'kb53');
    fs.mkdirSync(destDir, { recursive: true });
    for (const s of SUBJECTS) {
      const subjFigsDir = path.join(figsRoot, s.key);
      if (!fs.existsSync(subjFigsDir)) continue;
      for (const file of fs.readdirSync(subjFigsDir)) {
        if (file.startsWith('.')) continue;
        const src = path.join(subjFigsDir, file);
        const srcStat = fs.statSync(src);
        if (!srcStat.isFile()) continue;
        const targetName = file.startsWith(`${s.key}_`) ? file : `${s.key}_${file}`;
        const dest = path.join(destDir, targetName);
        if (fs.existsSync(dest) && fs.statSync(dest).size === srcStat.size) {
          figSkipped++;
        } else {
          fs.copyFileSync(src, dest);
          figCopied++;
        }
      }
    }
  }

  // ---------------- 2. 解析 book.json 与 relations.json ----------------
  const nodes: NodeDraft[] = [];
  const edges: EdgeDraft[] = [];
  const questions: QuestionDraft[] = [];
  const nodeSubjectMap = new Map<string, SubjectMeta>();
  const allKfeCodes = new Set<string>();
  const secKpCodes = new Map<string, string[]>();
  const sideToItems = new Map<string, Array<{ code: string; cat: ItemCategory }>>();
  const sideNoMap = new Map<string, { subj: SubjectKey; chIdx: number; secPos: number; no: number | null }>();

  const usesMain = new Map<string, string[]>();
  const usesAux = new Map<string, string[]>();
  for (const u of rel.uses) {
    const targetMap = u.role === 'main' ? usesMain : usesAux;
    const arr = targetMap.get(u.item) ?? [];
    arr.push(u.kp);
    targetMap.set(u.item, arr);
  }

  for (const sm of SUBJECTS) {
    const chapters = book[sm.key] ?? [];
    for (const ch of chapters) {
      if (ch.index === null || ch.index === undefined) continue; // 跳过「起始页之前的章」
      const chIdx = Number(ch.index);
      const ch2 = String(chIdx).padStart(2, '0');
      const chCode = `${sm.prefix}-KB-CH${ch2}`;
      const chName = formatChapterName(sm.key, ch);
      const grade = chapterGrade(sm.key, chIdx);

      nodes.push({
        subj: sm.key,
        graphCode: sm.graphCode,
        code: chCode,
        name: chName.slice(0, 128),
        parentCode: null,
        level: 1,
        category: null,
        grade,
        chapter: chName,
        section: null,
        difficulty: null,
        examWeight: null,
        summary: null,
        content: null,
        meta: ch.page ? { bookPages: [Number(ch.page)] } : {},
        sourceRefs: ch.page ? [{ source: '53初中知识清单', pages: [Number(ch.page)] }] : [],
      });

      const sections = Array.isArray(ch.sections) ? ch.sections : [];
      for (let secIdx0 = 0; secIdx0 < sections.length; secIdx0++) {
        const sec = sections[secIdx0];
        const secPos = secIdx0 + 1;
        const sec2 = String(secPos).padStart(2, '0');
        const secCode = `${sm.prefix}-KB-${ch2}-${sec2}`;
        const secNo = sec.no != null ? String(sec.no).trim() : '';
        const secTitle = String(sec.title ?? '').trim();
        const secName = (secNo ? `${secNo} ${secTitle}` : secTitle || secCode).slice(0, 128);
        const sectionCol = (secNo || secCode).slice(0, 16);

        nodes.push({
          subj: sm.key,
          graphCode: sm.graphCode,
          code: secCode,
          name: secName,
          parentCode: chCode,
          level: 2,
          category: null,
          grade,
          chapter: chName,
          section: sectionCol,
          difficulty: null,
          examWeight: null,
          summary: null,
          content: null,
          meta: sec.page ? { bookPages: [Number(sec.page)] } : {},
          sourceRefs: sec.page ? [{ source: '53初中知识清单', pages: [Number(sec.page)] }] : [],
        });
        edges.push({
          graphCode: sm.graphCode,
          fromCode: chCode,
          toCode: secCode,
          relation: 'parent_child',
          confidence: 1.0,
          rationale: null,
        });

        // 侧栏索引 (按 side.no)
        const sides = Array.isArray(sec.sides) ? sec.sides : [];
        const sideByNo = new Map<number, any>();
        for (let sIdx0 = 0; sIdx0 < sides.length; sIdx0++) {
          const s = sides[sIdx0];
          const sId = `${sm.prefix}-SIDE-${ch2}-${sec2}-S${String(sIdx0 + 1).padStart(2, '0')}`;
          sideNoMap.set(sId, { subj: sm.key, chIdx, secPos, no: s.no ?? null });
          if (typeof s.no === 'number') sideByNo.set(s.no, s);
        }

        // 三级 K/F/E 条目
        const typeCounters: Record<ItemCategory, number> = { kp: 0, method: 0, exam: 0 };
        const listsObj = sec.lists && typeof sec.lists === 'object' ? sec.lists : {};
        for (const [listName, listBlock] of Object.entries<any>(listsObj)) {
          const items = Array.isArray(listBlock?.items) ? listBlock.items : [];
          for (const it of items) {
            const cat: ItemCategory = (it.type as ItemCategory) || LIST_TO_TYPE[listName] || 'kp';
            typeCounters[cat] += 1;
            const code = `${sm.prefix}-KB-${ch2}-${sec2}-${TYPE_CODE[cat]}${String(typeCounters[cat]).padStart(2, '0')}`;
            allKfeCodes.add(code);
            nodeSubjectMap.set(code, sm);

            const secKey = `${sm.key}:${chIdx}:${secPos}`;
            if (cat === 'kp') {
              const arr = secKpCodes.get(secKey) ?? [];
              arr.push(code);
              secKpCodes.set(secKey, arr);
            }

            const attachedSides: Array<{ no: number | null; kind: string; title?: string | null; body: string }> = [];
            if (Array.isArray(it.figures)) {
              for (const nf of it.figures) {
                const nfid = figIdOf(nf);
                if (nfid) assertFigFileExists(sm.key, nfid, `节点 ${code}`);
              }
            }
            for (const inf of extractInlineFigIds(it.body)) {
              assertFigFileExists(sm.key, inf, `节点 ${code}`);
            }
            if (Array.isArray(it.side_refs)) {
              for (const sr of it.side_refs) {
                const itemsArr = sideToItems.get(`${secKey}:${sr}`) ?? [];
                itemsArr.push({ code, cat });
                sideToItems.set(`${secKey}:${sr}`, itemsArr);

                const s = sideByNo.get(sr);
                if (s) {
                  for (const sf of extractInlineFigIds(s.body)) {
                    assertFigFileExists(sm.key, sf, `侧栏 ${code}#${sr}`);
                  }
                  if (Array.isArray(s.figures)) {
                    for (const sfObj of s.figures) {
                      const sfid = figIdOf(sfObj);
                      if (sfid) assertFigFileExists(sm.key, sfid, `侧栏 ${code}#${sr}`);
                    }
                  }
                  attachedSides.push({
                    no: s.no ?? null,
                    kind: String(s.kind ?? ''),
                    ...(s.title ? { title: String(s.title) } : {}),
                    body: cleanFigPlaceholders(String(s.body ?? '')),
                  });
                }
              }
            }

            const meta: Record<string, unknown> = {};
            if (typeof it.stars === 'number') meta.stars = it.stars;
            if (it.freq) meta.freq = String(it.freq);
            if (Array.isArray(it.tags) && it.tags.length > 0) meta.tags = it.tags;
            if (typeof it.image_summary === 'string' && it.image_summary.trim()) {
              meta.imageSummary = it.image_summary.trim();
            }
            if (typeof it.ai_intuition === 'string' && it.ai_intuition.trim()) {
              meta.aiIntuition = it.ai_intuition.trim();
            }
            if (it.quick_check && typeof it.quick_check === 'object') {
              meta.quickCheck = {
                q: String(it.quick_check.q ?? ''),
                a: String(it.quick_check.a ?? ''),
              };
            }
            if (it.pedagogical_meta && typeof it.pedagogical_meta === 'object') {
              if (it.pedagogical_meta.pedagogical_kind) {
                meta.pedagogicalKind = String(it.pedagogical_meta.pedagogical_kind);
              }
              if (it.pedagogical_meta.pedagogical_note) {
                meta.pedagogicalNote = String(it.pedagogical_meta.pedagogical_note);
              }
            }
            if (attachedSides.length > 0) meta.sides = attachedSides;
            if (Array.isArray(it.book_pages) && it.book_pages.length > 0) meta.bookPages = it.book_pages;

            const examWeight =
              it.stars === 3 ? 1.0 : it.stars === 2 ? 0.7 : it.stars === 1 ? 0.4 : null;
            const summary =
              (typeof it.ai_intuition === 'string' && it.ai_intuition.trim()) ||
              (typeof it.image_summary === 'string' && it.image_summary.trim()) ||
              null;

            nodes.push({
              subj: sm.key,
              graphCode: sm.graphCode,
              code,
              name: String(it.title || it.label || code).slice(0, 128),
              parentCode: secCode,
              level: 3,
              category: cat,
              grade,
              chapter: chName,
              section: sectionCol,
              difficulty: null,
              examWeight,
              summary,
              content: renderItemContent(it),
              meta,
              sourceRefs: Array.isArray(it.pages) && it.pages.length
                ? [{ source: '53初中知识清单', pages: it.pages, bookPages: it.book_pages ?? [] }]
                : [],
            });
            edges.push({
              graphCode: sm.graphCode,
              fromCode: secCode,
              toCode: code,
              relation: 'parent_child',
              confidence: 1.0,
              rationale: null,
            });
          }
        }

        // 例题
        const examples = Array.isArray(sec.examples) ? sec.examples : [];
        const stableKeyCounts = new Map<string, number>();
        for (let exIdx = 0; exIdx < examples.length; exIdx++) {
          const ex = examples[exIdx];
          const qtype = (ex.qtype || 'solution') as QType;
          const parentId = String(ex.parent_id ?? '');
          const cleanedStem = cleanFigPlaceholders(ex.stem) || String(ex.stem ?? '').trim();
          const stemHash = createHash('sha1').update(cleanedStem).digest('hex').slice(0, 10);
          const baseKey = `${sm.key}:${ch2}:${sec2}:${parentId}:${stemHash}`;
          const dupCount = (stableKeyCounts.get(baseKey) ?? 0) + 1;
          stableKeyCounts.set(baseKey, dupCount);
          const kb53Key = dupCount === 1 ? baseKey : `${baseKey}#${dupCount}`;
          const legacyKb53Key = `${sm.key}:${ch2}:${sec2}:ex:${exIdx}:${parentId}`;

          // 挂接标签: parent_id + (F/E 的主 K) 或 SIDE 关联 K
          const tagCodes: string[] = [];
          if (allKfeCodes.has(parentId)) {
            tagCodes.push(parentId);
            for (const mk of usesMain.get(parentId) ?? []) tagCodes.push(mk);
          } else if (sideNoMap.has(parentId)) {
            const sInfo = sideNoMap.get(parentId)!;
            const sKey = `${sInfo.subj}:${sInfo.chIdx}:${sInfo.secPos}`;
            const linked = sInfo.no != null ? (sideToItems.get(`${sKey}:${sInfo.no}`) ?? []) : [];
            for (const lk of linked) {
              tagCodes.push(lk.code);
              if (lk.cat !== 'kp') {
                for (const mk of usesMain.get(lk.code) ?? []) tagCodes.push(mk);
              }
            }
            if (tagCodes.length === 0) {
              for (const kc of secKpCodes.get(sKey) ?? []) tagCodes.push(kc);
            }
          }
          const uniqTagCodes = [...new Set(tagCodes)].filter((c) => allKfeCodes.has(c));
          if (uniqTagCodes.length === 0) {
            throw new Error(`例题 ${kb53Key} 未能解析到任何 kp_nodes 节点 (parent_id=${parentId})`);
          }

          // 插图抽取 (stem / option / analysis) + D-2 源文件存在性校验
          const figures: QuestionFigure[] = [];
          let figPos = 0;
          const seenStem = new Set<string>();
          for (const f of ex.stem_figures ?? []) {
            const fid = figIdOf(f);
            if (fid && !seenStem.has(fid)) {
              assertFigFileExists(sm.key, fid, `例题 ${kb53Key} 题干图`);
              seenStem.add(fid);
              figures.push({ ossKey: figOssKey(orgId, sm.key, fid), position: figPos++, anchor: { target: 'stem' } });
            }
          }
          for (const fid of extractInlineFigIds(ex.stem)) {
            if (!seenStem.has(fid)) {
              assertFigFileExists(sm.key, fid, `例题 ${kb53Key} 题干内嵌图`);
              seenStem.add(fid);
              figures.push({ ossKey: figOssKey(orgId, sm.key, fid), position: figPos++, anchor: { target: 'stem' } });
            }
          }

          const rawOptions = Array.isArray(ex.options) ? ex.options : [];
          for (const o of rawOptions) {
            const label = String(o.label ?? '').trim();
            const seenOpt = new Set<string>();
            const fid = figIdOf(o.figure);
            if (fid && !seenOpt.has(fid)) {
              assertFigFileExists(sm.key, fid, `例题 ${kb53Key} 选项${label}图`);
              seenOpt.add(fid);
              figures.push({ ossKey: figOssKey(orgId, sm.key, fid), position: figPos++, anchor: { target: 'option', ref: label } });
            }
            for (const inf of extractInlineFigIds(o.text)) {
              if (!seenOpt.has(inf)) {
                assertFigFileExists(sm.key, inf, `例题 ${kb53Key} 选项${label}内嵌图`);
                seenOpt.add(inf);
                figures.push({ ossKey: figOssKey(orgId, sm.key, inf), position: figPos++, anchor: { target: 'option', ref: label } });
              }
            }
          }

          const seenAna = new Set<string>();
          for (const f of ex.analysis_figures ?? []) {
            const fid = figIdOf(f);
            if (fid && !seenAna.has(fid)) {
              assertFigFileExists(sm.key, fid, `例题 ${kb53Key} 解析图`);
              seenAna.add(fid);
              figures.push({ ossKey: figOssKey(orgId, sm.key, fid), position: figPos++, anchor: { target: 'analysis' } });
            }
          }
          for (const fid of extractInlineFigIds(ex.analysis)) {
            if (!seenAna.has(fid)) {
              assertFigFileExists(sm.key, fid, `例题 ${kb53Key} 解析内嵌图`);
              seenAna.add(fid);
              figures.push({ ossKey: figOssKey(orgId, sm.key, fid), position: figPos++, anchor: { target: 'analysis' } });
            }
          }

          const cleanedAna = cleanFigPlaceholders(ex.analysis);
          const noteStr = typeof ex.note === 'string' && ex.note.trim() ? `【注意】${ex.note.trim()}` : '';
          let analysisLatex: string | null = [cleanedAna, noteStr].filter(Boolean).join('\n\n') || null;
          if (!analysisLatex && seenAna.size > 0) analysisLatex = '见解析附图';

          // 选项 & 答案 & 评分细则
          let options: QuestionDraft['options'] = [];
          let answer: Record<string, unknown>;
          let rubric: QuestionDraft['rubric'] = [];

          if (qtype === 'single') {
            const choice = String(ex.answer ?? '').trim();
            options = rawOptions.map((o: any) => {
              const label = String(o.label ?? '').trim().slice(0, 4);
              const text = cleanFigPlaceholders(o.text) || (o.figure ? '[见选项图]' : label);
              return { label, contentLatex: text, isCorrect: label === choice };
            });
            answer = { choice };
          } else if (qtype === 'multi') {
            const choices = String(ex.answer ?? '')
              .replace(/[^A-Z]/g, '')
              .split('')
              .filter(Boolean);
            options = rawOptions.map((o: any) => {
              const label = String(o.label ?? '').trim().slice(0, 4);
              const text = cleanFigPlaceholders(o.text) || (o.figure ? '[见选项图]' : label);
              return { label, contentLatex: text, isCorrect: choices.includes(label) };
            });
            answer = { choices };
          } else if (qtype === 'blank') {
            const parts = Array.isArray(ex.answer_parts) && ex.answer_parts.length > 0
              ? ex.answer_parts.map((p: unknown) => normalizeBlankAnswerPart(String(p ?? '')))
              : typeof ex.answer === 'string' && ex.answer.trim()
                ? [normalizeBlankAnswerPart(ex.answer)]
                : ['见解析'];
            answer = { texts: parts };
          } else {
            const refLatex =
              (typeof ex.answer === 'string' && ex.answer.trim()) ||
              analysisLatex ||
              '见解析';
            answer = { referenceLatex: refLatex };
            rubric = buildRubric(analysisLatex ?? '', refLatex);
          }

          const diff =
            typeof ex.difficulty_est === 'number' && [1, 2, 3].includes(ex.difficulty_est)
              ? ex.difficulty_est
              : 2;

          questions.push({
            kb53Key,
            legacyKb53Key,
            subject: sm.subject,
            chapter: chName,
            qtype,
            stemLatex: cleanedStem,
            figures,
            options,
            answer,
            rubric,
            analysisLatex,
            difficulty: diff,
            tagCodes: uniqTagCodes,
            source: typeof ex.source === 'string' && ex.source.trim() ? ex.source.trim() : null,
          });
        }
      }
    }
  }

  // relations.json: 1,375 prereq + 1,981 uses
  for (const e of rel.prereq) {
    const fromSm = nodeSubjectMap.get(e.from);
    const toSm = nodeSubjectMap.get(e.to);
    if (!fromSm || !toSm) throw new Error(`prereq 断链: ${e.from} -> ${e.to}`);
    const cross = fromSm.key !== toSm.key;
    const strength = e.strength === 'soft' ? 'soft' : 'hard';
    const conf = strength === 'hard' ? 1.0 : 0.6;
    const tagParts = [cross ? 'cross_subject' : null, strength, e.also_indirect ? 'indirect' : null].filter(Boolean);
    const rationale = `[${tagParts.join('|')}] ${e.why ?? ''}`.trim();
    edges.push({
      graphCode: toSm.graphCode, // 跨学科边统一挂在 toNode 所属 graph_id 下
      fromCode: e.from,
      toCode: e.to,
      relation: 'prerequisite',
      confidence: conf,
      rationale,
    });
  }

  for (const u of rel.uses) {
    const fromSm = nodeSubjectMap.get(u.item);
    const toSm = nodeSubjectMap.get(u.kp);
    if (!fromSm || !toSm) throw new Error(`uses 断链: ${u.item} -> ${u.kp}`);
    const cross = fromSm.key !== toSm.key;
    const role = u.role === 'main' ? 'main' : 'aux';
    const conf = role === 'main' ? 1.0 : 0.6;
    const rationale = cross ? `[${role}|cross_subject]` : `[${role}]`;
    edges.push({
      graphCode: toSm.graphCode, // 统一挂在 toNode 所属 graph_id 下
      fromCode: u.item,
      toCode: u.kp,
      relation: 'related',
      confidence: conf,
      rationale,
    });
  }

  // ---------------- 3. PG 事务入库 ----------------
  const client = new Client({ connectionString: DB });
  await client.connect();

  const graphIdByCode = new Map<string, string>();
  const nodeIdByCode = new Map<string, string>();
  let nodesInserted = 0;
  let nodesUpdated = 0;
  let qInserted = 0;
  let qUpdated = 0;

  try {
    await client.query('BEGIN');

    const orgRes = await client.query('SELECT id FROM orgs WHERE id=$1', [orgId]);
    if (orgRes.rowCount === 0) throw new Error(`org_id=${orgId} 不存在,请先执行基础 seed`);

    const ownerRes = await client.query(
      `SELECT id FROM users
       WHERE org_id=$1 AND role IN ('admin', 'teacher') AND deleted_at IS NULL
       ORDER BY CASE WHEN role='admin' THEN 0 ELSE 1 END, id ASC LIMIT 1`,
      [orgId],
    );
    if (ownerRes.rowCount === 0) throw new Error(`org_id=${orgId} 下没有可用的 teacher/admin 用户作为例题 owner_id`);
    const ownerId = String(ownerRes.rows[0].id);

    // 3.1 Upsert 3 张图谱
    for (const sm of SUBJECTS) {
      const metadata = JSON.stringify({
        code: sm.graphCode,
        graph_type: 'curriculum_knowledge',
        subject: sm.subject,
        grade_range: ['初一', '初二', '初三'],
        version: 2,
        source: '53初中知识清单(2026全彩版)',
        relationsMeta: rel.meta ?? null,
      });
      const gr = await client.query(
        `INSERT INTO kp_graphs(org_id, code, graph_type, subject, grade_range, metadata, version)
         VALUES ($1, $2, 'curriculum_knowledge', $3, $4::jsonb, $5::jsonb, 2)
         ON CONFLICT (org_id, code) DO UPDATE
           SET subject = EXCLUDED.subject,
               grade_range = EXCLUDED.grade_range,
               metadata = EXCLUDED.metadata,
               version = EXCLUDED.version
         RETURNING id`,
        [orgId, sm.graphCode, sm.subject, JSON.stringify(['初一', '初二', '初三']), metadata],
      );
      graphIdByCode.set(sm.graphCode, String(gr.rows[0].id));
    }

    // 3.2 记录现有节点 code 以统计新增/更新
    const graphIds = [...graphIdByCode.values()];
    const existingNodesRes = await client.query(
      'SELECT code FROM kp_nodes WHERE graph_id = ANY($1::bigint[])',
      [graphIds],
    );
    const existingCodes = new Set<string>(existingNodesRes.rows.map((r: any) => String(r.code)));

    // 3.3 Upsert 全部三级节点
    for (const n of nodes) {
      const graphId = graphIdByCode.get(n.graphCode)!;
      const r = await client.query(
        `INSERT INTO kp_nodes(
           org_id, graph_id, code, name, parent_code, level, category, grade, chapter, section,
           difficulty, exam_weight, ability_tags, summary, content, meta, source_refs, version
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
           $11, $12, '[]'::jsonb, $13, $14, $15::jsonb, $16::jsonb, 2
         )
         ON CONFLICT (graph_id, code) DO UPDATE SET
           name = EXCLUDED.name,
           parent_code = EXCLUDED.parent_code,
           level = EXCLUDED.level,
           category = EXCLUDED.category,
           grade = EXCLUDED.grade,
           chapter = EXCLUDED.chapter,
           section = EXCLUDED.section,
           difficulty = EXCLUDED.difficulty,
           exam_weight = EXCLUDED.exam_weight,
           summary = EXCLUDED.summary,
           content = EXCLUDED.content,
           meta = EXCLUDED.meta,
           source_refs = EXCLUDED.source_refs,
           version = EXCLUDED.version
         RETURNING id`,
        [
          orgId,
          graphId,
          n.code,
          n.name,
          n.parentCode,
          n.level,
          n.category,
          n.grade,
          n.chapter,
          n.section,
          n.difficulty,
          n.examWeight,
          n.summary,
          n.content,
          JSON.stringify(n.meta),
          JSON.stringify(n.sourceRefs),
        ],
      );
      nodeIdByCode.set(n.code, String(r.rows[0].id));
      if (existingCodes.has(n.code)) nodesUpdated++;
      else nodesInserted++;
    }

    // 3.4 重建 kp_edges (先删后批量插)
    await client.query('DELETE FROM kp_edges WHERE graph_id = ANY($1::bigint[])', [graphIds]);
    const EDGE_CHUNK = 400;
    for (let i = 0; i < edges.length; i += EDGE_CHUNK) {
      const chunk = edges.slice(i, i + EDGE_CHUNK);
      const vals: unknown[] = [];
      const placeholders: string[] = [];
      chunk.forEach((e, idx) => {
        const base = idx * 7;
        placeholders.push(`($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7})`);
        vals.push(
          orgId,
          graphIdByCode.get(e.graphCode)!,
          nodeIdByCode.get(e.fromCode)!,
          nodeIdByCode.get(e.toCode)!,
          e.relation,
          e.confidence,
          e.rationale,
        );
      });
      await client.query(
        `INSERT INTO kp_edges(org_id, graph_id, from_node_id, to_node_id, relation, confidence, rationale)
         VALUES ${placeholders.join(',')}
         ON CONFLICT (graph_id, from_node_id, to_node_id, relation) DO NOTHING`,
        vals,
      );
    }

    // 3.5 例题全量幂等入库 (D-9: 按稳定内容锚定键查重,并平滑升级旧位置键)
    const existQRes = await client.query(
      `SELECT id, stats->>'kb53Key' AS k, stem_latex
       FROM questions
       WHERE org_id=$1 AND deleted_at IS NULL AND stats ? 'kb53Key'`,
      [orgId],
    );
    const existingQMap = new Map<string, { id: string; stemLatex: string }>();
    for (const r of existQRes.rows) {
      if (r.k) {
        existingQMap.set(String(r.k), {
          id: String(r.id),
          stemLatex: String(r.stem_latex ?? ''),
        });
      }
    }
    const normStem = (s: string) => s.replace(/\s+/g, '');
    const usedQuestionIds = new Set<string>();

    for (const q of questions) {
      const statsJson = JSON.stringify({
        kb53Key: q.kb53Key,
        ...(q.source ? { source: q.source } : {}),
        correctRate: null,
        usedInPapers: 0,
      });
      const figuresJson = JSON.stringify(q.figures);
      const answerJson = JSON.stringify(q.answer);
      const rubricJson = JSON.stringify(q.rubric);

      let existId: string | undefined;
      const byStable = existingQMap.get(q.kb53Key);
      if (byStable && !usedQuestionIds.has(byStable.id)) {
        existId = byStable.id;
      } else {
        const byLegacy = existingQMap.get(q.legacyKb53Key);
        if (
          byLegacy &&
          !usedQuestionIds.has(byLegacy.id) &&
          normStem(byLegacy.stemLatex) === normStem(q.stemLatex)
        ) {
          existId = byLegacy.id;
        }
      }

      let questionId: string;
      if (existId) {
        await client.query(
          `UPDATE questions
           SET owner_id=$2, scope='shared', type=$3, stage='初中', subject=$4,
               textbook_version='53知识清单', chapter=$5, stem_latex=$6,
               figures=$7::jsonb, answer=$8::jsonb, rubric=$9::jsonb,
               analysis_latex=$10, difficulty=$11, status='published', stats=$12::jsonb,
               updated_at=NOW()
           WHERE id=$1`,
          [
            existId,
            ownerId,
            q.qtype,
            q.subject,
            q.chapter,
            q.stemLatex,
            figuresJson,
            answerJson,
            rubricJson,
            q.analysisLatex,
            q.difficulty,
            statsJson,
          ],
        );
        questionId = existId;
        await client.query('DELETE FROM question_options WHERE question_id=$1', [questionId]);
        await client.query('DELETE FROM question_tags WHERE question_id=$1', [questionId]);
        qUpdated++;
      } else {
        const ins = await client.query(
          `INSERT INTO questions(
             org_id, owner_id, scope, type, stage, subject, textbook_version, chapter,
             stem_latex, figures, answer, rubric, analysis_latex, difficulty, status, stats, updated_at
           ) VALUES (
             $1, $2, 'shared', $3, '初中', $4, '53知识清单', $5,
             $6, $7::jsonb, $8::jsonb, $9::jsonb, $10, $11, 'published', $12::jsonb, NOW()
           ) RETURNING id`,
          [
            orgId,
            ownerId,
            q.qtype,
            q.subject,
            q.chapter,
            q.stemLatex,
            figuresJson,
            answerJson,
            rubricJson,
            q.analysisLatex,
            q.difficulty,
            statsJson,
          ],
        );
        questionId = String(ins.rows[0].id);
        qInserted++;
      }
      usedQuestionIds.add(questionId);
      existingQMap.set(q.kb53Key, { id: questionId, stemLatex: q.stemLatex });

      if (q.options.length > 0) {
        const optVals: unknown[] = [];
        const optPh: string[] = [];
        q.options.forEach((o, idx) => {
          const base = idx * 5;
          optPh.push(`($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5})`);
          optVals.push(orgId, questionId, o.label, o.contentLatex, o.isCorrect);
        });
        await client.query(
          `INSERT INTO question_options(org_id, question_id, label, content_latex, is_correct)
           VALUES ${optPh.join(',')}`,
          optVals,
        );
      }

      const tagVals: unknown[] = [];
      const tagPh: string[] = [];
      q.tagCodes.forEach((code, idx) => {
        const nodeId = nodeIdByCode.get(code)!;
        const base = idx * 3;
        tagPh.push(`($${base + 1},$${base + 2},$${base + 3})`);
        tagVals.push(orgId, questionId, nodeId);
      });
      await client.query(
        `INSERT INTO question_tags(org_id, question_id, node_id)
         VALUES ${tagPh.join(',')}
         ON CONFLICT (question_id, node_id) DO NOTHING`,
        tagVals,
      );
    }

    // 3.6 对账统计
    const edgeStats = await client.query(
      `SELECT relation, count(*)::int AS c FROM kp_edges WHERE graph_id = ANY($1::bigint[]) GROUP BY relation ORDER BY relation`,
      [graphIds],
    );
    const nodeStats = await client.query(
      `SELECT g.code, count(n.id)::int AS c
       FROM kp_graphs g LEFT JOIN kp_nodes n ON n.graph_id = g.id
       WHERE g.id = ANY($1::bigint[])
       GROUP BY g.code ORDER BY g.code`,
      [graphIds],
    );

    await client.query('COMMIT');

    const reportLines = [
      `# 《53 初中知识清单》全量导入对账报告`,
      ``,
      `- 目标机构 org_id: ${orgId}`,
      `- 数据目录: ${dataDir}`,
      `- 存储目录: ${uploadRoot}`,
      `- 导入时间: ${new Date().toISOString()}`,
      ``,
      `## 1. 知识图谱与节点`,
      `- 节点解析总数: ${nodes.length} (新增 ${nodesInserted} / 更新 ${nodesUpdated})`,
      ...nodeStats.rows.map((r: any) => `  - ${r.code}: ${r.c} 节点`),
      ``,
      `## 2. 关系边 (kp_edges)`,
      `- 源文件边数: ${edges.length} (parent_child=${edges.filter((e) => e.relation === 'parent_child').length}, prerequisite=${rel.prereq.length}, related=${rel.uses.length})`,
      ...edgeStats.rows.map((r: any) => `  - ${r.relation}: ${r.c}`),
      ``,
      `## 3. 插图同步`,
      `- 复制新增/更新: ${figCopied} 张, 幂等跳过: ${figSkipped} 张 (合计 ${figCopied + figSkipped} 张)`,
      ``,
      `## 4. 原书例题`,
      `- 例题总数: ${questions.length} (新增 ${qInserted} / 更新 ${qUpdated})`,
      `- 零孤儿校验: 全部 ${questions.length} 题均已挂接 ≥1 个 kp_nodes 节点`,
      ``,
    ];
    const reportOut = path.isAbsolute(reportArg) ? reportArg : path.join(dataDir, reportArg);
    const reportBody = reportLines.join('\n');
    console.log(reportBody);
    try {
      fs.writeFileSync(reportOut, reportBody, 'utf8');
      console.log(`报告已写入: ${reportOut}`);
    } catch (writeErr) {
      const code = (writeErr as NodeJS.ErrnoException)?.code;
      console.warn(
        `警告: 数据库事务已成功 COMMIT,但无法写入报告文件 ${reportOut}${code ? ` (${code})` : ''}，请改用 --report /tmp/kb53-report.md 指定可写路径。`,
      );
    }
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('导入失败,已回滚:', err);
    process.exit(3);
  } finally {
    await client.end();
  }
}

if (process.argv[1] && /import-kb53/.test(process.argv[1])) {
  main().catch((err) => {
    console.error('导入前置校验失败:', err);
    process.exit(2);
  });
}
