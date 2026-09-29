/**
 * 真题导入工具(走运行中后端的 HTTP API,不直连数据库、不影响 :3000 进程)
 * 用法: npm run import:exams -- [--base http://localhost:3000] [--phone 13800000002]
 *       [--password Teacher@123] [--dir data/exam-import] [--dry-run]
 * 输入: <dir>/*.json,每文件一套卷:
 *   { subject, sourceName, year, region, sourceUrl, questions: [{ type: single|multi|blank|solution,
 *     stemLatex, options?[{key,textLatex}], answer({choice}|{choices}|{texts}|{referenceLatex}),
 *     analysisLatex?, difficulty?(1-5), chapter?, kpKeywords?[], kpCodes?[] }] }
 * 知识点标签两种写法(可同时写,结果取并集,即 v1 + v2 双标并存):
 *   - kpCodes(2026-09-29 M0-2,推荐):直接写节点 code,在该学科**全部** curriculum_knowledge 图谱
 *     (旧 v1、教材轨 v2、中考轨 zk53)里精确查找,如 "MATH-9A-26-02-09"、"PHY-8B-10-02-03";
 *     code 查不到即该题失败(不猜)。只写 kpCodes 时不再做关键词兜底。
 *   - kpKeywords(旧写法):只在 v1 教材图谱(code 以 _v1 结尾且非 zk53)里做子串匹配,取前 1-2 个节点,
 *     容易挂错节点;已有题照旧可用。
 *   已入库的题(题干全等命中)若写了 kpCodes 而库里还缺这些标签,会**只增不减**地补上
 *   (GET 详情 → 原样回填 + 并入新标签 → PUT),其余字段与原有标签一概不动。
 * 契约要点(openapi QuestionInput + question.service 校验):
 *   - 必填: type/stage/subject/stemLatex/answer;difficulty 契约为 1-3(源 1-5 在此折算);
 *   - 选择题 options 必填(label/contentLatex/isCorrect,single 恰 1 个正确);
 *   - 解答题 rubric 必填(≥1 步);
 *   - tagNodeIds 必填且至少 1 个教材知识点(curriculum_knowledge)——该学科若无图谱/无匹配节点,
 *     题目无法通过服务端校验,只能记失败并附原因(subject/chapter 仍是检索字段,但契约不允许无 kp 标签);
 *   - POST /questions 存为草稿,需再 POST /questions/{id}/publish 入库(published)。
 * 幂等: 登录后分页拉取全库题目建 stemLatex 全等索引,命中即跳过(命中 draft 则补发布)。
 *   历史教训: 旧版用 keyword=<题干前18字> contains 检索去重,LaTeX 题干检索不可靠,
 *   重跑会大量漏判重复造成重复入库——全等索引才是可靠幂等。配套 cleanup-exam-dups.ts 清历史重复。
 */
import * as fs from 'fs';
import * as path from 'path';

// ---------------- 参数 ----------------

function arg(name: string, dflt: string): string {
  const i = process.argv.indexOf(`--${name}`);
  if (i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) return process.argv[i + 1];
  return dflt;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

const BASE = arg('base', 'http://localhost:3000').replace(/\/$/, '');
const PHONE = arg('phone', '13800000002');
const PASSWORD = arg('password', 'Teacher@123');
const DIR_ARG = arg('dir', 'data/exam-import');
const DRY_RUN = flag('dry-run');

/** 目录解析: 先按 cwd,再按仓库根(tools/ 的上三级),与 npm run(cwd=apps/server)兼容 */
function resolveDir(dir: string): string {
  const candidates = [path.resolve(dir), path.resolve(path.dirname(process.argv[1]), '../../..', dir)];
  for (const c of candidates) if (fs.existsSync(c) && fs.statSync(c).isDirectory()) return c;
  console.error(`目录不存在: ${candidates.join(' 或 ')}`);
  process.exit(1);
}

// ---------------- 输入/契约类型 ----------------

interface SourceQuestion {
  type: 'single' | 'multi' | 'blank' | 'solution';
  /** 缺图停用:题面依赖插图但源数据无图(如图/电路图),不导入;补图后去掉该标记即恢复 */
  missingFigure?: boolean;
  stemLatex: string;
  options?: { key: string; textLatex: string }[];
  answer: { choice?: string; choices?: string[]; texts?: string[]; referenceLatex?: string };
  analysisLatex?: string;
  difficulty?: number; // 源 1-5
  chapter?: string;
  kpKeywords?: string[];
  /** 节点 code 精确挂标签(任一 curriculum_knowledge 图谱;见文件头) */
  kpCodes?: string[];
}
interface ExamFile {
  subject: string;
  sourceName: string;
  year?: number;
  region?: string;
  sourceUrl?: string;
  questions: SourceQuestion[];
}
interface KpNode { id: number; code: string; name: string; chapter: string | null; section: string | null }
interface KpGraph { id: number; code: string; graphType: string; subject: string }
/** 学科的标签解析上下文:keywordNodes = v1 教材图谱节点(kpKeywords 用);codeIndex = 全部教材类图谱 code → id(kpCodes 用,按需加载) */
interface SubjectKp { keywordNodes: KpNode[]; codeIndex: () => Promise<Map<string, number>> }
/** GET /questions/{id} 里本工具用到的字段(契约 QuestionDto 的子集) */
interface QuestionDetail {
  id: number; type: string; stage: string; subject: string;
  textbookVersion: string | null; chapter: string | null; stemLatex: string;
  figures: unknown[]; options: { label: string; contentLatex: string; isCorrect?: boolean }[];
  answer: Record<string, unknown> | null; rubric: { step: number; desc: string; score: number }[];
  analysisLatex: string | null; analysisBriefLatex: string | null; analysisDetailLatex: string | null;
  difficulty: number; tags: { nodeId: number; code: string }[];
}
interface QuestionInput {
  type: string;
  stage: string;
  subject: string;
  textbookVersion?: string;
  chapter?: string;
  stemLatex: string;
  options?: { label: string; contentLatex: string; isCorrect?: boolean }[];
  answer: Record<string, unknown>;
  rubric?: { step: number; desc: string; score: number }[];
  analysisLatex?: string;
  difficulty?: number; // 契约 1-3
  tagNodeIds?: number[];
  figures?: unknown[];
  analysisBriefLatex?: string;
  analysisDetailLatex?: string;
}

// ---------------- HTTP(统一信封 {code,message,data}) ----------------

let token = '';
async function api<T = any>(method: string, pathname: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}/api/v1${pathname}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let env: any;
  try { env = await res.json(); } catch { throw new Error(`HTTP ${res.status} ${method} ${pathname}(非 JSON 响应)`); }
  if (!res.ok || env.code !== 0) {
    const msg = Array.isArray(env?.message) ? env.message.join('; ') : env?.message;
    throw new Error(`${method} ${pathname} → HTTP ${res.status} code=${env?.code}: ${msg ?? '未知错误'}`);
  }
  return env.data as T;
}

// ---------------- 字段映射 ----------------

/** 源难度 1-5 → 契约 1-3(1-2→1,3→2,4-5→3;缺省 2) */
function mapDifficulty(d?: number): number {
  if (d == null || !Number.isFinite(d)) return 2;
  return d <= 2 ? 1 : d === 3 ? 2 : 3;
}

/** chapter = 卷源短标 + 题目章节,如 "2024内蒙古包头中考 · 二次函数" */
function buildChapter(exam: ExamFile, q: SourceQuestion): string {
  const src = exam.year && exam.region ? `${exam.year}${exam.region}中考` : exam.sourceName;
  return (q.chapter ? `${src} · ${q.chapter}` : src).slice(0, 120);
}

/** 解答题 rubric:解析按空行/换行可拆 2-3 步则拆步给分(总 10 分),否则单步满分 */
function buildRubric(q: SourceQuestion): { step: number; desc: string; score: number }[] {
  const segs = (q.analysisLatex ?? '')
    .split(/\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 3);
  if (segs.length >= 2) {
    const scores = segs.length === 2 ? [5, 5] : [3, 3, 4];
    return segs.map((s, i) => ({ step: i + 1, desc: s.slice(0, 80), score: scores[i] }));
  }
  return [{ step: 1, desc: '完整解答:过程正确、结果正确', score: 10 }];
}

/**
 * kp 匹配:kpKeywords 逐词与 curriculum 节点的 name/chapter/section 做包含匹配,
 * 按匹配强度排序(name 全等 > name 包含关键词/关键词包含 name > chapter/section 包含关键词),
 * 兜底用题目 chapter 再匹配一轮;取前 1-2 个 nodeId。
 */
function matchKpNodes(nodes: KpNode[], q: SourceQuestion): number[] {
  const scored = new Map<number, number>();
  const tryWord = (word: string, weightBase: number) => {
    const w = word.trim();
    if (!w) return;
    for (const n of nodes) {
      let s = 0;
      if (n.name === w) s = weightBase + 3;
      else if (n.name.includes(w) || w.includes(n.name)) s = weightBase + 2;
      else if ((n.chapter ?? '').includes(w) || (n.section ?? '').includes(w)) s = weightBase + 1;
      if (s > (scored.get(n.id) ?? 0)) scored.set(n.id, s);
    }
  };
  for (const kw of q.kpKeywords ?? []) tryWord(kw, 10);
  if (scored.size === 0 && q.chapter) tryWord(q.chapter, 0); // 兜底:题目章节
  return [...scored.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => id);
}

/** kpCodes → nodeId(全部要查到,否则抛错);未写 kpCodes 返回 [] */
async function resolveKpCodes(exam: ExamFile, q: SourceQuestion, kp: SubjectKp): Promise<number[]> {
  const codes = [...new Set((q.kpCodes ?? []).map((c) => c.trim()).filter(Boolean))];
  if (codes.length === 0) return [];
  const idx = await kp.codeIndex();
  const missing = codes.filter((c) => !idx.has(c));
  if (missing.length > 0) throw new Error(`kpCodes[${missing.join(',')}] 在「${exam.subject}」的教材类图谱里找不到`);
  return codes.map((c) => idx.get(c)!);
}

/** 标签 = kpKeywords 匹配(v1)∪ kpCodes 精确(任一教材类图谱);只写 kpCodes 时不做章节兜底 */
function resolveTags(q: SourceQuestion, kp: SubjectKp, codeIds: number[]): number[] {
  const kwIds = (q.kpKeywords?.length || codeIds.length === 0) ? matchKpNodes(kp.keywordNodes, q) : [];
  return [...new Set([...kwIds, ...codeIds])];
}

/** 已入库题:详情原样回填成 QuestionInput,标签换成 tagNodeIds(PUT 是全量替换,故一个字段都不能漏) */
function detailToInput(d: QuestionDetail, tagNodeIds: number[]): QuestionInput {
  return {
    type: d.type,
    stage: d.stage,
    subject: d.subject,
    ...(d.textbookVersion ? { textbookVersion: d.textbookVersion } : {}),
    ...(d.chapter ? { chapter: d.chapter } : {}),
    stemLatex: d.stemLatex,
    ...(d.figures?.length ? { figures: d.figures } : {}),
    ...(d.options?.length ? { options: d.options } : {}),
    answer: d.answer ?? {},
    ...(d.rubric?.length ? { rubric: d.rubric } : {}),
    ...(d.analysisLatex ? { analysisLatex: d.analysisLatex } : {}),
    ...(d.analysisBriefLatex ? { analysisBriefLatex: d.analysisBriefLatex } : {}),
    ...(d.analysisDetailLatex ? { analysisDetailLatex: d.analysisDetailLatex } : {}),
    difficulty: d.difficulty,
    tagNodeIds,
  };
}

/** 单题映射为契约 QuestionInput;映射不合法时抛错(计入失败) */
function toQuestionInput(exam: ExamFile, q: SourceQuestion, kp: SubjectKp | null, codeIds: number[]): QuestionInput {
  if (!['single', 'multi', 'blank', 'solution'].includes(q.type)) throw new Error(`未知题型 ${q.type}`);
  if (!q.stemLatex?.trim()) throw new Error('stemLatex 为空');

  // options + answer
  let options: QuestionInput['options'];
  let answer: Record<string, unknown>;
  if (q.type === 'single' || q.type === 'multi') {
    const correct = q.type === 'single' ? [q.answer.choice].filter(Boolean) as string[] : q.answer.choices ?? [];
    if (correct.length === 0) throw new Error('选择题 answer 缺 choice/choices');
    options = (q.options ?? []).map((o) => ({ label: o.key, contentLatex: o.textLatex, isCorrect: correct.includes(o.key) }));
    if (options.length < 2) throw new Error('选择题 options 少于 2 项');
    if (options.filter((o) => o.isCorrect).length !== correct.length) throw new Error('answer 的选项 key 与 options 不匹配');
    answer = q.type === 'single' ? { choice: correct[0] } : { choices: correct };
  } else if (q.type === 'blank') {
    if (!Array.isArray(q.answer.texts) || q.answer.texts.length === 0) throw new Error('填空题 answer.texts 为空');
    answer = { texts: q.answer.texts };
  } else {
    if (!q.answer.referenceLatex?.trim()) throw new Error('解答题 answer.referenceLatex 为空');
    answer = { referenceLatex: q.answer.referenceLatex };
  }

  // tagNodeIds(契约硬性要求 ≥1 教材知识点,无法满足即失败)
  if (!kp) throw new Error(`学科「${exam.subject}」无 curriculum 图谱,契约要求 tagNodeIds ≥1 教材知识点,无法导入`);
  const tagNodeIds = resolveTags(q, kp, codeIds);
  if (tagNodeIds.length === 0)
    throw new Error(`kpKeywords[${(q.kpKeywords ?? []).join(',')}] 未匹配到任何图谱节点(契约要求 tagNodeIds 必填)`);

  return {
    type: q.type,
    stage: '初中',
    subject: exam.subject,
    chapter: buildChapter(exam, q),
    stemLatex: q.stemLatex,
    ...(options ? { options } : {}),
    answer,
    ...(q.type === 'solution' ? { rubric: buildRubric(q) } : {}),
    ...(q.analysisLatex ? { analysisLatex: q.analysisLatex } : {}),
    difficulty: mapDifficulty(q.difficulty),
    tagNodeIds,
  };
}

// ---------------- 幂等查重(全量拉取 + stemLatex 全等索引) ----------------

interface StemHit { id: number; status: string }

/** 分页拉取全库题目(含 draft),建 stemLatex → {id,status} 索引;导入中新建的题随手入索引 */
async function fetchStemIndex(): Promise<Map<string, StemHit>> {
  const idx = new Map<string, StemHit>();
  for (let page = 1; ; page++) {
    const data = await api<{ items: { id: number; stemLatex: string; status?: string }[]; total: number }>(
      'GET', `/questions?size=50&page=${page}`);
    for (const it of data.items)
      if (!idx.has(it.stemLatex)) idx.set(it.stemLatex, { id: it.id, status: it.status ?? 'published' });
    if (page * 50 >= data.total || data.items.length === 0) break;
  }
  return idx;
}

// ---------------- 主流程 ----------------

interface FileStat { file: string; total: number; imported: number; skipped: number; retagged: number; failed: number; errors: string[] }

async function main() {
  const dir = resolveDir(DIR_ARG);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  if (files.length === 0) { console.error(`目录 ${dir} 下没有 JSON 文件`); process.exit(1); }
  console.log(`目标: ${BASE}(${DRY_RUN ? 'dry-run,不写库' : '真实导入'})  目录: ${dir}  文件: ${files.length} 个\n`);

  // 登录(教师)
  const login = await api<{ accessToken: string; me: { name: string; role: string } }>(
    'POST', '/auth/login', { phone: PHONE, password: PASSWORD });
  token = login.accessToken;
  console.log(`登录成功: ${login.me?.name ?? PHONE}(${login.me?.role ?? '?'})`);

  const stemIndex = await fetchStemIndex();
  console.log(`查重索引: 现库 ${stemIndex.size} 道题干\n`);

  // 知识点上下文缓存(按学科);无教材类图谱的学科 → null
  // kpKeywords 只匹配 v1 教材图谱(双轨合并后同学科有 v1 / v2 / zk53 三张 curriculum_knowledge 图,
  // 不钉死会随导入顺序漂移);kpCodes 在全部教材类图谱里按 code 精确查,首次用到才拉节点
  const graphs = await api<KpGraph[]>('GET', '/kp/graphs');
  const kpCache = new Map<string, SubjectKp | null>();
  async function kpFor(subject: string): Promise<SubjectKp | null> {
    if (!kpCache.has(subject)) {
      const cur = graphs.filter((x) => x.graphType === 'curriculum_knowledge' && x.subject === subject);
      const kwGraph = cur.find((x) => /_v1$/.test(x.code) && !/_zk53_/.test(x.code)) ?? cur[0];
      let idx: Map<string, number> | null = null;
      kpCache.set(subject, kwGraph ? {
        keywordNodes: await api<KpNode[]>('GET', `/kp/nodes?graphId=${kwGraph.id}`),
        codeIndex: async () => {
          if (!idx) {
            idx = new Map();
            for (const g of cur) for (const n of await api<KpNode[]>('GET', `/kp/nodes?graphId=${g.id}`)) idx.set(n.code, n.id);
          }
          return idx;
        },
      } : null);
    }
    return kpCache.get(subject)!;
  }

  /** 命中已入库题且写了 kpCodes:缺哪些补哪些(只增不减);返回补上的个数 */
  async function retag(id: number, codeIds: number[], label: string): Promise<number> {
    if (codeIds.length === 0) return 0;
    const d = await api<QuestionDetail>('GET', `/questions/${id}`);
    const have = new Set(d.tags.map((t) => t.nodeId));
    const add = codeIds.filter((x) => !have.has(x));
    if (add.length === 0) return 0;
    if (DRY_RUN) { console.log(`   ⊕ ${label} [dry-run] id=${id} 将补标签 +[${add.join(',')}]`); return add.length; }
    await api('PUT', `/questions/${id}`, detailToInput(d, [...have, ...add]));
    console.log(`   ⊕ ${label} id=${id} 补标签 +[${add.join(',')}](原 ${have.size} 个保留)`);
    return add.length;
  }

  const stats: FileStat[] = [];
  for (const file of files) {
    let exam: ExamFile;
    try {
      exam = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      if (!exam.subject || !exam.sourceName || !Array.isArray(exam.questions)) throw new Error('缺 subject/sourceName/questions');
    } catch (e) {
      stats.push({ file, total: 0, imported: 0, skipped: 0, retagged: 0, failed: 1, errors: [`文件解析失败: ${(e as Error).message}`] });
      continue;
    }
    const st: FileStat = { file, total: exam.questions.length, imported: 0, skipped: 0, retagged: 0, failed: 0, errors: [] };
    const kp = await kpFor(exam.subject);
    console.log(`── ${file}(${exam.sourceName},${exam.questions.length} 题)`);

    for (let i = 0; i < exam.questions.length; i++) {
      const label = `第${i + 1}题(${exam.questions[i].type})`;
      try {
        if (exam.questions[i].missingFigure) {
          st.skipped++;
          console.log(`   ↷ ${label} 跳过:缺图停用(missingFigure,补图后恢复)`);
          continue;
        }
        const codeIds = kp ? await resolveKpCodes(exam, exam.questions[i], kp) : [];
        const input = toQuestionInput(exam, exam.questions[i], kp, codeIds);
        const hit = stemIndex.get(input.stemLatex);
        if (hit && hit.id > 0 && (await retag(hit.id, codeIds, label)) > 0) st.retagged++;
        if (hit && hit.status !== 'draft') {
          st.skipped++;
          console.log(`   ↷ ${label} 跳过:已存在 id=${hit.id}`);
          continue;
        }
        if (DRY_RUN) {
          st.imported++;
          stemIndex.set(input.stemLatex, { id: -1, status: 'published' });
          console.log(`   ✓ ${label} [dry-run] 将导入 tags=[${input.tagNodeIds!.join(',')}] difficulty=${input.difficulty}`);
          continue;
        }
        if (hit && hit.status === 'draft') {
          await api('POST', `/questions/${hit.id}/publish`);
          hit.status = 'published';
          st.imported++;
          console.log(`   ✓ ${label} 已有草稿 id=${hit.id},补发布(published)`);
          continue;
        }
        const created = await api<{ id: number }>('POST', '/questions', input);
        try {
          await api('POST', `/questions/${created.id}/publish`);
        } catch (e) {
          throw new Error(`已建草稿 id=${created.id} 但发布失败: ${(e as Error).message}`);
        }
        st.imported++;
        stemIndex.set(input.stemLatex, { id: created.id, status: 'published' });
        console.log(`   ✓ ${label} 导入 id=${created.id}(published) tags=[${input.tagNodeIds!.join(',')}]`);
      } catch (e) {
        st.failed++;
        st.errors.push(`${label}: ${(e as Error).message}`);
        console.log(`   ✗ ${label} 失败: ${(e as Error).message}`);
      }
    }
    console.log(`   小计: 导入 ${st.imported} / 跳过 ${st.skipped} / 补标签 ${st.retagged} / 失败 ${st.failed}\n`);
    stats.push(st);
  }

  // 总表
  console.log('════════ 导入总表 ════════');
  let ti = 0, ts = 0, tr = 0, tf = 0;
  for (const s of stats) {
    ti += s.imported; ts += s.skipped; tr += s.retagged; tf += s.failed;
    console.log(`  ${s.file}  题数 ${s.total}  导入 ${s.imported}  跳过 ${s.skipped}  补标签 ${s.retagged}  失败 ${s.failed}`);
    for (const e of s.errors) console.log(`      - ${e}`);
  }
  console.log(`  合计: 导入 ${ti}  跳过 ${ts}  补标签 ${tr}  失败 ${tf}${DRY_RUN ? '(dry-run,未写库)' : ''}`);
  if (tf > 0) process.exit(2);
}

main().catch((e) => { console.error('执行失败:', (e as Error).message); process.exit(3); });
