/**
 * 生产/演示库预发布工具：
 * 1. 清洗数据库知识点与题目中残留的第三方教辅品牌词（《53知识清单》/《53》/原书页码/原书典例等，不动数学数值与内部 code）；
 * 2. 为机构内全部核心知识点幂等预生成并发布八母版双模精讲课（kp_lessons, status='published'）；
 * 3. 为机构内全部已发布题目幂等预生成并发布三色审题双模讲解（question_explainers, status='published'）；
 * 4. 补齐已发布讲次（ready/in_progress）缺失的课堂会话（class_sessions），并将演示课第 4 讲排期同步至今日窗口，开箱即可上课。
 *
 * 用法：
 *   npx tsx tools/publish-dual-corpus.ts --org 1
 */
import 'dotenv/config';
import { Client } from 'pg';
import type {
  KpNodeMetaDto,
  QuestionAnswer,
  QuestionFigure,
  QuestionType,
  RubricStep,
} from '@jingyun/contracts';
import { stripAnalysisFigures } from '../src/lecture/in-flight-homework.util';
import {
  LectureScriptBuilder,
  validateUnifiedScript,
  type RealCheckpointQuestionInput,
} from '../src/lecture/lecture-script.builder';

const DB =
  process.env.DATABASE_URL ?? 'postgresql://jingyun:jingyun_dev@127.0.0.1:5432/jingyun_dev';

function arg(name: string, dflt: string): string {
  const i = process.argv.indexOf(`--${name}`);
  if (i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) {
    return process.argv[i + 1];
  }
  return dflt;
}

function scrubBrandText(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  return raw
    .replace(/《\s*5\s*[·.]?\s*3[^》]*》/g, '课程核心讲义')
    .replace(/5\s*[·.]?\s*3\s*(?:初中|高中)?\s*知识清单/g, '学科知识体系')
    .replace(/《知识清单》/g, '核心考点体系')
    .replace(/知识清单/g, '核心考点')
    .replace(/方法清单/g, '解题方法')
    .replace(/考试清单/g, '常考题型')
    .replace(/原书(?:经典)?(?:典例|例题)/g, '典型母题')
    .replace(/原书页码[:：]?\s*P?[\d,\sP-]*/g, '')
    .replace(/原书/g, '教材');
}

function scrubJsonValue(val: unknown): unknown {
  if (typeof val === 'string') return scrubBrandText(val);
  if (Array.isArray(val)) return val.map(scrubJsonValue);
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      if (k === 'bookPages') continue;
      out[k] = scrubJsonValue(v);
    }
    return out;
  }
  return val;
}

async function main() {
  const orgId = Number(arg('org', '1'));
  if (!Number.isInteger(orgId) || orgId <= 0) {
    throw new Error(`非法 --org 参数: ${orgId}`);
  }

  const client = new Client({ connectionString: DB });
  await client.connect();
  const builder = new LectureScriptBuilder(null as never);

  try {
    await client.query('BEGIN');

    // 0. 取机构内一位教师（优先 T-0001，否则任意教师/管理员）作为预发布创建人
    const actorRes = await client.query<{ id: string }>(
      `SELECT id FROM users WHERE org_id = $1 AND role IN ('teacher', 'admin')
       ORDER BY CASE WHEN role = 'teacher' THEN 0 ELSE 1 END, id ASC LIMIT 1`,
      [orgId],
    );
    if (actorRes.rows.length === 0) {
      throw new Error(`org_id=${orgId} 下不存在教师或管理员账号，请先执行 seed`);
    }
    const creatorId = Number(actorRes.rows[0].id);

    // 1. 清洗残留的教辅品牌字样（仅处理命中的行，保证幂等且不碰正常数字如 1.539 / 53%）
    const dirtyNodes = await client.query<{
      id: string;
      name: string;
      summary: string | null;
      content: string | null;
      meta: unknown;
    }>(
      `SELECT id, name, summary, content, meta FROM kp_nodes
       WHERE org_id = $1 AND (
         name ~ '《?5[·.]?3|知识清单|方法清单|考试清单|原书'
         OR COALESCE(summary, '') ~ '《?5[·.]?3|知识清单|方法清单|考试清单|原书'
         OR COALESCE(content, '') ~ '《?5[·.]?3|知识清单|方法清单|考试清单|原书'
         OR COALESCE(meta::text, '') ~ '《?5[·.]?3|知识清单|方法清单|考试清单|原书|bookPages'
       )`,
      [orgId],
    );
    let scrubbedNodeCount = 0;
    for (const row of dirtyNodes.rows) {
      const nextName = scrubBrandText(row.name) ?? row.name;
      const nextSummary = scrubBrandText(row.summary);
      const nextContent = scrubBrandText(row.content);
      const nextMeta = scrubJsonValue(row.meta ?? {});
      await client.query(
        `UPDATE kp_nodes SET name = $2, summary = $3, content = $4, meta = $5::jsonb WHERE id = $1`,
        [row.id, nextName, nextSummary, nextContent, JSON.stringify(nextMeta)],
      );
      scrubbedNodeCount += 1;
    }

    const dirtyQuestions = await client.query<{
      id: string;
      stem_latex: string;
      analysis_latex: string | null;
      analysis_brief_latex: string | null;
      analysis_detail_latex: string | null;
    }>(
      `SELECT id, stem_latex, analysis_latex, analysis_brief_latex, analysis_detail_latex
       FROM questions
       WHERE org_id = $1 AND (
         stem_latex ~ '《?5[·.]?3|知识清单|原书'
         OR COALESCE(analysis_latex, '') ~ '《?5[·.]?3|知识清单|原书'
         OR COALESCE(analysis_brief_latex, '') ~ '《?5[·.]?3|知识清单|原书'
         OR COALESCE(analysis_detail_latex, '') ~ '《?5[·.]?3|知识清单|原书'
       )`,
      [orgId],
    );
    let scrubbedQuestionCount = 0;
    for (const q of dirtyQuestions.rows) {
      await client.query(
        `UPDATE questions
         SET stem_latex = $2,
             analysis_latex = $3,
             analysis_brief_latex = $4,
             analysis_detail_latex = $5
         WHERE id = $1`,
        [
          q.id,
          scrubBrandText(q.stem_latex) ?? q.stem_latex,
          scrubBrandText(q.analysis_latex),
          scrubBrandText(q.analysis_brief_latex),
          scrubBrandText(q.analysis_detail_latex),
        ],
      );
      scrubbedQuestionCount += 1;
    }

    // 2. 预加载题目、选项、标签供 KP 秒测题与题目双模讲解共用
    const questionsRes = await client.query<{
      id: string;
      type: QuestionType;
      stage: string;
      subject: string;
      chapter: string | null;
      stem_latex: string;
      figures: QuestionFigure[] | null;
      answer: QuestionAnswer | null;
      rubric: RubricStep[] | null;
      analysis_latex: string | null;
      analysis_brief_latex: string | null;
      analysis_detail_latex: string | null;
    }>(
      `SELECT id, type, stage, subject, chapter, stem_latex, figures, answer, rubric,
              analysis_latex, analysis_brief_latex, analysis_detail_latex
       FROM questions
       WHERE org_id = $1 AND status = 'published' AND deleted_at IS NULL
       ORDER BY id ASC`,
      [orgId],
    );

    const optionsRes = await client.query<{
      question_id: string;
      label: string;
      content_latex: string;
      is_correct: boolean;
    }>(
      `SELECT question_id, label, content_latex, is_correct
       FROM question_options
       WHERE org_id = $1
       ORDER BY question_id ASC, label ASC`,
      [orgId],
    );
    const optionsByQ = new Map<
      string,
      { label: string; contentLatex: string; isCorrect: boolean }[]
    >();
    for (const o of optionsRes.rows) {
      const list = optionsByQ.get(o.question_id) ?? [];
      list.push({ label: o.label, contentLatex: o.content_latex, isCorrect: o.is_correct });
      optionsByQ.set(o.question_id, list);
    }

    const qTagsRes = await client.query<{
      question_id: string;
      node_id: string;
      code: string;
      name: string;
    }>(
      `SELECT qt.question_id, qt.node_id, n.code, n.name
       FROM question_tags qt
       JOIN kp_nodes n ON n.id = qt.node_id
       WHERE qt.org_id = $1
       ORDER BY qt.question_id ASC, qt.node_id ASC`,
      [orgId],
    );
    const tagsByQ = new Map<string, { nodeId: number; code: string; name: string }[]>();
    const singleQuestionsByNode = new Map<string, RealCheckpointQuestionInput[]>();
    const qRowById = new Map(questionsRes.rows.map((r) => [r.id, r]));

    for (const t of qTagsRes.rows) {
      const list = tagsByQ.get(t.question_id) ?? [];
      list.push({ nodeId: Number(t.node_id), code: t.code, name: t.name });
      tagsByQ.set(t.question_id, list);

      const qRow = qRowById.get(t.question_id);
      if (qRow && qRow.type === 'single') {
        const opts = optionsByQ.get(t.question_id) ?? [];
        const choice = (qRow.answer as { choice?: unknown } | null)?.choice;
        if (
          typeof choice === 'string' &&
          choice.trim() &&
          opts.length >= 2 &&
          opts.some((o) => o.label === choice.trim() && o.contentLatex.trim().length > 0)
        ) {
          const cpList = singleQuestionsByNode.get(t.node_id) ?? [];
          cpList.push({
            id: Number(qRow.id),
            stemLatex: qRow.stem_latex,
            options: opts.map((o) => ({ label: o.label, contentLatex: o.contentLatex })),
            correctLabel: choice.trim(),
            analysisLatex:
              qRow.analysis_latex ??
              qRow.analysis_brief_latex ??
              qRow.analysis_detail_latex ??
              null,
          });
          singleQuestionsByNode.set(t.node_id, cpList);
        }
      }
    }

    // 3. 批量预发布知识点双模精讲课（覆盖教材知识图谱叶节点 + 讲次挂载节点）
    const existingPublishedKpRes = await client.query<{ kp_node_id: string }>(
      `SELECT DISTINCT kp_node_id FROM kp_lessons WHERE org_id = $1 AND status = 'published'`,
      [orgId],
    );
    const publishedKpSet = new Set(existingPublishedKpRes.rows.map((r) => r.kp_node_id));

    const maxKpVerRes = await client.query<{ kp_node_id: string; max_ver: number }>(
      `SELECT kp_node_id, MAX(version)::int AS max_ver FROM kp_lessons WHERE org_id = $1 GROUP BY kp_node_id`,
      [orgId],
    );
    const maxKpVer = new Map(maxKpVerRes.rows.map((r) => [r.kp_node_id, Number(r.max_ver)]));

    const prereqRes = await client.query<{
      to_node_id: string;
      from_id: string;
      from_code: string;
      from_name: string;
      from_subject: string;
      to_subject: string;
    }>(
      `SELECT e.to_node_id, fn.id AS from_id, fn.code AS from_code, fn.name AS from_name,
              fg.subject AS from_subject, tg.subject AS to_subject
       FROM kp_edges e
       JOIN kp_nodes fn ON fn.id = e.from_node_id
       JOIN kp_graphs fg ON fg.id = fn.graph_id
       JOIN kp_nodes tn ON tn.id = e.to_node_id
       JOIN kp_graphs tg ON tg.id = tn.graph_id
       WHERE e.org_id = $1 AND e.relation = 'prerequisite'
       ORDER BY e.id ASC`,
      [orgId],
    );
    const prereqsByNode = new Map<
      string,
      { nodeId: number; code: string; name: string; crossSubject: boolean }[]
    >();
    for (const e of prereqRes.rows) {
      const list = prereqsByNode.get(e.to_node_id) ?? [];
      if (list.length < 6) {
        list.push({
          nodeId: Number(e.from_id),
          code: e.from_code,
          name: e.from_name,
          crossSubject: e.from_subject !== e.to_subject,
        });
        prereqsByNode.set(e.to_node_id, list);
      }
    }

    const targetNodesRes = await client.query<{
      id: string;
      code: string;
      name: string;
      subject: string;
      grade: string | null;
      chapter: string | null;
      section: string | null;
      summary: string | null;
      content: string | null;
      meta: KpNodeMetaDto | null;
    }>(
      `SELECT n.id, n.code, n.name, g.subject, n.grade, n.chapter, n.section,
              n.summary, n.content, n.meta
       FROM kp_nodes n
       JOIN kp_graphs g ON g.id = n.graph_id
       WHERE n.org_id = $1
         AND g.graph_type = 'curriculum_knowledge'
         AND (
           n.category IN ('kp', 'method', 'exam')
           OR COALESCE(n.level, 3) >= 3
           OR n.id IN (SELECT kp_node_id FROM lesson_segments WHERE org_id = $1 AND kp_node_id IS NOT NULL)
         )
       ORDER BY n.id ASC`,
      [orgId],
    );

    let createdKpLessons = 0;
    const now = new Date();
    for (const node of targetNodesRes.rows) {
      if (publishedKpSet.has(node.id)) continue;
      const meta =
        node.meta && typeof node.meta === 'object' && !Array.isArray(node.meta)
          ? node.meta
          : ({} as KpNodeMetaDto);
      const checkpointQuestion = singleQuestionsByNode.get(node.id)?.[0] ?? null;
      const script = builder.buildDeterministicKpLesson({
        orgId,
        userId: creatorId,
        node: {
          id: Number(node.id),
          code: node.code,
          name: node.name,
          subject: node.subject,
          grade: node.grade,
          chapter: node.chapter,
          section: node.section,
          summary: node.summary,
          content: node.content,
          meta,
        },
        prereqs: prereqsByNode.get(node.id) ?? [],
        checkpointQuestion,
        defaultSkin: 'academic',
      });
      validateUnifiedScript(script, 'kp_lesson');

      const nextVer = (maxKpVer.get(node.id) ?? 0) + 1;
      await client.query(
        `INSERT INTO kp_lessons (org_id, kp_node_id, version, status, default_skin, title, script, created_by, published_at)
         VALUES ($1, $2, $3, 'published', 'academic', $4, $5::jsonb, $6, $7)`,
        [
          orgId,
          node.id,
          nextVer,
          script.title.slice(0, 128),
          JSON.stringify(script),
          creatorId,
          now,
        ],
      );
      createdKpLessons += 1;
    }

    // 4. 批量预发布全部已入库题目的三色审题双模讲解
    const existingExplainerRes = await client.query<{ question_id: string }>(
      `SELECT DISTINCT question_id FROM question_explainers WHERE org_id = $1 AND status = 'published'`,
      [orgId],
    );
    const publishedExplainerSet = new Set(existingExplainerRes.rows.map((r) => r.question_id));

    const maxExpVerRes = await client.query<{ question_id: string; max_ver: number }>(
      `SELECT question_id, MAX(version)::int AS max_ver FROM question_explainers WHERE org_id = $1 GROUP BY question_id`,
      [orgId],
    );
    const maxExpVer = new Map(maxExpVerRes.rows.map((r) => [r.question_id, Number(r.max_ver)]));

    let createdExplainers = 0;
    for (const q of questionsRes.rows) {
      if (publishedExplainerSet.has(q.id)) continue;
      const script = builder.buildDeterministicQuestionExplainer({
        orgId,
        userId: creatorId,
        question: {
          id: Number(q.id),
          type: q.type,
          stage: q.stage,
          subject: q.subject,
          chapter: q.chapter,
          stemLatex: q.stem_latex,
          figures: stripAnalysisFigures(q.figures),
          options: optionsByQ.get(q.id) ?? [],
          answer: q.answer,
          rubric: Array.isArray(q.rubric) ? q.rubric : [],
          analysisLatex: q.analysis_latex,
          analysisBriefLatex: q.analysis_brief_latex,
          analysisDetailLatex: q.analysis_detail_latex,
          tags: tagsByQ.get(q.id) ?? [],
        },
        defaultSkin: 'academic',
      });
      validateUnifiedScript(script, 'question_explainer');

      const nextVer = (maxExpVer.get(q.id) ?? 0) + 1;
      await client.query(
        `INSERT INTO question_explainers (org_id, question_id, version, status, script, created_by, published_at)
         VALUES ($1, $2, $3, 'published', $4::jsonb, $5, $6)`,
        [orgId, q.id, nextVer, JSON.stringify(script), creatorId, now],
      );
      createdExplainers += 1;
    }

    // 5. 确保所有 ready / in_progress 讲次拥有未结束的课堂会话，并将演示待上课讲次对齐到今日窗口
    const readyLessonsRes = await client.query<{ id: string; title: string }>(
      `SELECT id, title FROM lessons WHERE org_id = $1 AND status IN ('ready', 'in_progress') ORDER BY id ASC`,
      [orgId],
    );
    let ensuredSessions = 0;
    for (let idx = 0; idx < readyLessonsRes.rows.length; idx++) {
      const l = readyLessonsRes.rows[idx];
      if (idx === 0) {
        const start = new Date(Date.now() - 10 * 60_000);
        const end = new Date(Date.now() + 110 * 60_000);
        await client.query(
          `UPDATE lessons SET scheduled_start = $2, scheduled_end = $3 WHERE id = $1`,
          [l.id, start, end],
        );
      }
      const openSess = await client.query(
        `SELECT id FROM class_sessions WHERE org_id = $1 AND lesson_id = $2 AND status <> 'ended' LIMIT 1`,
        [orgId, l.id],
      );
      if (openSess.rows.length === 0) {
        await client.query(
          `INSERT INTO class_sessions (org_id, lesson_id, status, mode)
           VALUES ($1, $2, 'scheduled', '{"guideOnly":true,"stuckAlertMin":3}'::jsonb)`,
          [orgId, l.id],
        );
        ensuredSessions += 1;
      }
    }

    await client.query('COMMIT');
    console.log(
      `✓ publish-dual-corpus 完成 (org=${orgId}): 清洗知识点=${scrubbedNodeCount}, 清洗题目=${scrubbedQuestionCount}, 新发布微课=${createdKpLessons}, 新发布讲题=${createdExplainers}, 补齐课堂会话=${ensuredSessions}`,
    );
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('publish-dual-corpus 失败，已回滚:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

void main();
