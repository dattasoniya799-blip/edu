/**
 * 《53 初中知识清单》真实语料 Graph-CAT 自适应诊断模拟验证脚本
 *
 * 直接运行：
 *   npx tsx apps/server/src/diagnosis/__tests__/graph-cat-kb53.sim.ts
 */
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { QuestionType } from '@jingyun/contracts';
import { questionNeedsReview } from '../../grading/formula-blank.util';
import {
  buildGraphTopology,
  buildNodeStates,
  buildRecommendedPath,
  buildRootGaps,
  computeEstimatedMasteryAvg,
  type GraphCatEdgeInput,
  type GraphCatNodeInput,
  guessRateForQuestionType,
  initPosterior,
  prunePrerequisiteSubgraph,
  selectNextProbe,
  shouldStopDiagnosis,
  updatePosterior,
} from '../graph-cat.engine';

type SubjectKey = 'math' | 'physics' | 'chem';
type ItemCategory = 'kp' | 'method' | 'exam';

interface SimQuestion {
  id: number;
  type: QuestionType;
}

interface SimNode {
  id: number;
  code: string;
  name: string;
  subject: '数学' | '物理' | '化学';
  chapter: string;
  questionIds: number[];
}

interface CorpusGraph {
  nodes: SimNode[];
  edges: GraphCatEdgeInput[];
  questionMap: Map<number, SimQuestion>;
}

const SUBJECT_DEFS: Array<{
  key: SubjectKey;
  label: '数学' | '物理' | '化学';
  prefix: 'MATH' | 'PHY' | 'CHE';
}> = [
  { key: 'math', label: '数学', prefix: 'MATH' },
  { key: 'physics', label: '物理', prefix: 'PHY' },
  { key: 'chem', label: '化学', prefix: 'CHE' },
];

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

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizeChapterQuery(s: string): string {
  return s.replace(/[、，,·\s\-—:：()（）]/g, '').toLowerCase();
}

function formatChapterName(subj: SubjectKey, ch: Record<string, unknown>): string {
  const title = String(ch.title ?? '').trim();
  const no = ch.no != null ? String(ch.no).trim() : '';
  if (subj === 'chem') {
    return (Number(ch.index) === 12 ? `第二部分 ${title}` : `第${no}单元 ${title}`).slice(0, 64);
  }
  return (no ? `第${no}章 ${title}` : title).slice(0, 64);
}

function loadKb53Corpus(): Record<'数学' | '物理' | '化学', CorpusGraph> {
  const kb53Dir = path.resolve(__dirname, '../../../../../data/kb53');
  const book = JSON.parse(fs.readFileSync(path.join(kb53Dir, 'book.json'), 'utf8')) as Record<
    SubjectKey,
    any[]
  >;
  const rel = JSON.parse(fs.readFileSync(path.join(kb53Dir, 'relations.json'), 'utf8')) as {
    prereq: Array<{ from: string; to: string }>;
    uses: Array<{ item: string; kp: string; role?: string }>;
  };

  const usesMain = new Map<string, string[]>();
  for (const u of rel.uses) {
    if (u.role === 'main') {
      const list = usesMain.get(u.item) ?? [];
      list.push(u.kp);
      usesMain.set(u.item, list);
    }
  }

  let nextNodeId = 1;
  let nextQuestionId = 1;
  const result = {} as Record<'数学' | '物理' | '化学', CorpusGraph>;

  for (const sm of SUBJECT_DEFS) {
    const kpByCode = new Map<string, SimNode>();
    const allKfeCodes = new Set<string>();
    const questionMap = new Map<number, SimQuestion>();

    for (const ch of book[sm.key] ?? []) {
      if (ch.index == null) continue;
      const chIdx = Number(ch.index);
      const ch2 = String(chIdx).padStart(2, '0');
      const chName = formatChapterName(sm.key, ch);

      const sections = Array.isArray(ch.sections) ? ch.sections : [];
      for (let sIdx = 0; sIdx < sections.length; sIdx++) {
        const sec = sections[sIdx];
        const sec2 = String(sIdx + 1).padStart(2, '0');

        const sideNoById = new Map<string, number | null>();
        const sides = Array.isArray(sec.sides) ? sec.sides : [];
        for (let i = 0; i < sides.length; i++) {
          const sid = `${sm.prefix}-SIDE-${ch2}-${sec2}-S${String(i + 1).padStart(2, '0')}`;
          sideNoById.set(sid, typeof sides[i].no === 'number' ? sides[i].no : null);
        }

        const sideToItems = new Map<number, Array<{ code: string; cat: ItemCategory }>>();
        const secKpCodes: string[] = [];
        const counters: Record<ItemCategory, number> = { kp: 0, method: 0, exam: 0 };

        for (const [listName, listBlock] of Object.entries<any>(sec.lists ?? {})) {
          for (const it of listBlock?.items ?? []) {
            const cat: ItemCategory =
              (it.type as ItemCategory) || LIST_TO_TYPE[listName] || 'kp';
            counters[cat] += 1;
            const code = `${sm.prefix}-KB-${ch2}-${sec2}-${TYPE_CODE[cat]}${String(
              counters[cat],
            ).padStart(2, '0')}`;
            allKfeCodes.add(code);

            if (cat === 'kp') {
              secKpCodes.push(code);
              kpByCode.set(code, {
                id: nextNodeId++,
                code,
                name: String(it.title || it.label || code),
                subject: sm.label,
                chapter: chName,
                questionIds: [],
              });
            }

            if (Array.isArray(it.side_refs)) {
              for (const sr of it.side_refs) {
                const list = sideToItems.get(sr) ?? [];
                list.push({ code, cat });
                sideToItems.set(sr, list);
              }
            }
          }
        }

        for (const ex of sec.examples ?? []) {
          const qtype = (ex.qtype || 'solution') as QuestionType;
          if (qtype !== 'single' && qtype !== 'multi' && qtype !== 'blank') continue;

          let answer: Record<string, unknown>;
          if (qtype === 'single') {
            answer = { choice: String(ex.answer ?? '').trim() };
          } else if (qtype === 'multi') {
            answer = {
              choices: String(ex.answer ?? '')
                .replace(/[^A-Z]/g, '')
                .split('')
                .filter(Boolean),
            };
          } else {
            const parts =
              Array.isArray(ex.answer_parts) && ex.answer_parts.length > 0
                ? ex.answer_parts.map((p: unknown) => String(p ?? '').trim() || '见解析')
                : typeof ex.answer === 'string' && ex.answer.trim()
                  ? [ex.answer.trim()]
                  : ['见解析'];
            answer = { texts: parts };
          }

          if (questionNeedsReview(qtype, answer)) continue;

          const parentId = String(ex.parent_id ?? '');
          const tagCodes: string[] = [];
          if (allKfeCodes.has(parentId)) {
            tagCodes.push(parentId);
            for (const mk of usesMain.get(parentId) ?? []) tagCodes.push(mk);
          } else if (sideNoById.has(parentId)) {
            const sno = sideNoById.get(parentId);
            const linked = sno != null ? (sideToItems.get(sno) ?? []) : [];
            for (const lk of linked) {
              tagCodes.push(lk.code);
              if (lk.cat !== 'kp') {
                for (const mk of usesMain.get(lk.code) ?? []) tagCodes.push(mk);
              }
            }
            if (tagCodes.length === 0) tagCodes.push(...secKpCodes);
          }

          const qid = nextQuestionId++;
          questionMap.set(qid, { id: qid, type: qtype });
          for (const tc of new Set(tagCodes)) {
            const kpNode = kpByCode.get(tc);
            if (kpNode && !kpNode.questionIds.includes(qid)) {
              kpNode.questionIds.push(qid);
            }
          }
        }
      }
    }

    const edges: GraphCatEdgeInput[] = [];
    for (const p of rel.prereq) {
      const fromNode = kpByCode.get(p.from);
      const toNode = kpByCode.get(p.to);
      if (!fromNode || !toNode) continue; // 同图谱先修边
      edges.push({ fromNodeId: fromNode.id, toNodeId: toNode.id });
    }

    result[sm.label] = {
      nodes: [...kpByCode.values()],
      edges,
      questionMap,
    };
  }

  return result;
}

function runSessionSimulation(params: {
  engineNodes: GraphCatNodeInput[];
  candidateEdges: GraphCatEdgeInput[];
  hopDistMap: Map<number, number>;
  questionMap: Map<number, SimQuestion>;
  maxQuestions: number;
  seed: number;
  answerOracle: (nodeId: number, questionId: number) => { isCorrect: boolean; skipped?: boolean };
}) {
  const { engineNodes, candidateEdges, hopDistMap, questionMap, maxQuestions, answerOracle } =
    params;
  const rng = createSeededRng(params.seed);
  const candidateNodeIds = engineNodes.map((n) => n.nodeId);
  const topology = buildGraphTopology(candidateNodeIds, candidateEdges);
  const initialPosterior = initPosterior(engineNodes);
  let posterior = { ...initialPosterior };

  const askedQuestionIds = new Set<number>();
  const testedNodeIds = new Set<number>();
  const failedNodeIds = new Set<number>();
  const history: Array<{
    step: number;
    nodeId: number;
    questionId: number;
    hopDist: number;
    isCorrect: boolean;
  }> = [];

  while (true) {
    const stop = shouldStopDiagnosis({
      answeredCount: history.length,
      maxQuestions,
      nodes: engineNodes,
      posterior,
      askedQuestionIds,
      testedNodeIds,
      failedNodeIds,
      topology,
    });
    if (stop) break;

    const probe = selectNextProbe({
      nodes: engineNodes,
      edges: candidateEdges,
      posterior,
      askedQuestionIds,
      testedNodeIds,
      failedNodeIds,
      topology,
      rng,
    });
    if (!probe) break;

    const q = questionMap.get(probe.questionId)!;
    const outcome = answerOracle(probe.nodeId, probe.questionId);
    const guessRate = guessRateForQuestionType(q.type, outcome.skipped);

    posterior = updatePosterior({
      nodeId: probe.nodeId,
      isCorrect: outcome.isCorrect,
      posterior,
      nodeIds: candidateNodeIds,
      edges: candidateEdges,
      guessRate,
      testedNodeIds,
      topology,
    });

    askedQuestionIds.add(probe.questionId);
    testedNodeIds.add(probe.nodeId);
    if (!outcome.isCorrect) failedNodeIds.add(probe.nodeId);

    history.push({
      step: history.length + 1,
      nodeId: probe.nodeId,
      questionId: probe.questionId,
      hopDist: hopDistMap.get(probe.nodeId) ?? 0,
      isCorrect: outcome.isCorrect,
    });
  }

  const nodeStates = buildNodeStates({
    nodes: engineNodes,
    edges: candidateEdges,
    posterior,
    testedNodeIds,
    initialPosterior,
    topology,
  });
  const overallScore = computeEstimatedMasteryAvg(nodeStates);
  const rootGaps = buildRootGaps({ nodeStates, edges: candidateEdges, topology });
  const recommendedPath = buildRecommendedPath({
    nodeStates,
    edges: candidateEdges,
    publishedLessonNodeIds: new Set(),
    topology,
  });

  const inChapterOrHop1 = history.filter((h) => h.hopDist <= 1).length;
  const focusRatio = history.length > 0 ? inChapterOrHop1 / history.length : 1;

  return {
    history,
    nodeStates,
    overallScore,
    rootGaps,
    recommendedPath,
    focusRatio,
  };
}

function main() {
  const corpus = loadKb53Corpus();

  const scenarios: Array<{
    title: string;
    subject: '数学' | '物理' | '化学';
    chapterQuery: string;
  }> = [
    { title: '数学·二次函数', subject: '数学', chapterQuery: '二次函数' },
    { title: '物理·浮力', subject: '物理', chapterQuery: '浮力' },
    { title: '化学·酸碱盐', subject: '化学', chapterQuery: '酸碱盐' },
  ];

  console.log('=== 《53 初中知识清单》Graph-CAT 真实语料模拟验收 ===\n');

  for (const sc of scenarios) {
    const graph = corpus[sc.subject];
    const normQuery = normalizeChapterQuery(sc.chapterQuery);
    const seedNodes = graph.nodes.filter(
      (n) =>
        n.chapter.includes(sc.chapterQuery) ||
        normalizeChapterQuery(n.chapter).includes(normQuery),
    );
    assert.ok(seedNodes.length > 0, `${sc.title}: 未匹配到章节种子节点`);

    const allNodeIds = graph.nodes.map((n) => n.id);
    const seedIds = seedNodes.map((n) => n.id);
    const { candidateNodeIds, candidateEdges, hopDistMap } = prunePrerequisiteSubgraph({
      allNodeIds,
      seedNodeIds: seedIds,
      edges: graph.edges,
      maxUpstreamHops: 2,
    });

    // 1. 断言有向先修子图收敛（< 80 而非全学科连通分量 376）
    assert.ok(
      candidateNodeIds.length < 80,
      `${sc.title}: 候选子图节点数过大 (${candidateNodeIds.length} >= 80)`,
    );

    const seedSet = new Set(seedIds);
    const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
    const engineNodes: GraphCatNodeInput[] = candidateNodeIds.map((nid) => {
      const n = nodeById.get(nid)!;
      return {
        nodeId: nid,
        code: n.code,
        name: n.name,
        chapter: n.chapter,
        questionIds: n.questionIds,
        isSeedTarget: seedSet.has(nid),
        hopDist: hopDistMap.get(nid) ?? 0,
      };
    });

    const topology = buildGraphTopology(candidateNodeIds, candidateEdges);

    // 2. 全对学生模拟
    const allCorrect = runSessionSimulation({
      engineNodes,
      candidateEdges,
      hopDistMap,
      questionMap: graph.questionMap,
      maxQuestions: 12,
      seed: 20261127,
      answerOracle: () => ({ isCorrect: true }),
    });

    assert.ok(
      allCorrect.focusRatio >= 0.6,
      `${sc.title}[全对]: 本章+1跳前置占比 ${(allCorrect.focusRatio * 100).toFixed(1)}% < 60%`,
    );
    assert.ok(
      allCorrect.overallScore >= 80,
      `${sc.title}[全对]: overallScore=${allCorrect.overallScore} < 80`,
    );
    assert.equal(
      allCorrect.rootGaps.length,
      0,
      `${sc.title}[全对]: rootGaps 应为空，实际=${allCorrect.rootGaps.length}`,
    );
    assert.equal(
      allCorrect.recommendedPath.length,
      0,
      `${sc.title}[全对]: recommendedPath 应为空，实际=${allCorrect.recommendedPath.length}`,
    );
    const untestedCount = allCorrect.nodeStates.filter((n) => n.band === 'untested').length;
    assert.ok(untestedCount > 0, `${sc.title}[全对]: 应存在 untested 未测隔离节点`);

    // 3. 全错学生模拟
    const allWrong = runSessionSimulation({
      engineNodes,
      candidateEdges,
      hopDistMap,
      questionMap: graph.questionMap,
      maxQuestions: 12,
      seed: 20261127,
      answerOracle: () => ({ isCorrect: false }),
    });

    assert.ok(
      allWrong.focusRatio >= 0.6,
      `${sc.title}[全错]: 本章+1跳前置占比 ${(allWrong.focusRatio * 100).toFixed(1)}% < 60%`,
    );
    assert.ok(
      allWrong.overallScore <= 20,
      `${sc.title}[全错]: overallScore=${allWrong.overallScore} > 20`,
    );
    assert.ok(allWrong.rootGaps.length >= 1, `${sc.title}[全错]: 应识别出至少 1 个根源断点`);
    assert.ok(
      allWrong.recommendedPath.length >= 1,
      `${sc.title}[全错]: 应生成至少 1 条补弱路径`,
    );

    // 4. 前置缺口学生模拟：掌握二级基础(hop=2)，但直接 1 跳前置(hop=1)断层并牵连本章(hop=0)失分
    const hop1Candidates = engineNodes.filter(
      (n) => n.hopDist === 1 && n.questionIds.length > 0,
    );
    assert.ok(hop1Candidates.length > 0, `${sc.title}: 至少存在 1 个带题的 1 跳前置节点`);

    const brokenSet = new Set<number>(
      engineNodes.filter((n) => (n.hopDist ?? 0) <= 1).map((n) => n.nodeId),
    );
    const hop1Ids = new Set(hop1Candidates.map((n) => n.nodeId));

    const prereqGapSim = runSessionSimulation({
      engineNodes,
      candidateEdges,
      hopDistMap,
      questionMap: graph.questionMap,
      maxQuestions: 12,
      seed: 20261127,
      answerOracle: (nid) => ({ isCorrect: !brokenSet.has(nid) }),
    });

    assert.ok(
      prereqGapSim.focusRatio >= 0.6,
      `${sc.title}[前置缺口]: 本章+1跳前置占比 ${(prereqGapSim.focusRatio * 100).toFixed(1)}% < 60%`,
    );
    assert.ok(
      prereqGapSim.overallScore <= 25,
      `${sc.title}[前置缺口]: overallScore=${prereqGapSim.overallScore} > 25`,
    );
    const recalledRootOrPathIds = new Set([
      ...prereqGapSim.rootGaps.map((g) => g.rootNodeId),
      ...prereqGapSim.recommendedPath.map((p) => p.nodeId),
    ]);
    const hitBrokenPrereq = [...hop1Ids].some((rid) => recalledRootOrPathIds.has(rid));
    assert.ok(
      hitBrokenPrereq,
      `${sc.title}[前置缺口]: 未能在 rootGaps / recommendedPath 中精准召回 1 跳前置断点`,
    );

    console.log(
      `✓ ${sc.title} | 全科KP=${graph.nodes.length} -> 子图=${candidateNodeIds.length} (种子=${seedNodes.length})`,
    );
    console.log(
      `  · 全对: 题数=${allCorrect.history.length}, 本章+1跳=${(allCorrect.focusRatio * 100).toFixed(0)}%, 总分=${allCorrect.overallScore}, untested=${untestedCount}, rootGaps=${allCorrect.rootGaps.length}, path=${allCorrect.recommendedPath.length}`,
    );
    console.log(
      `  · 全错: 题数=${allWrong.history.length}, 本章+1跳=${(allWrong.focusRatio * 100).toFixed(0)}%, 总分=${allWrong.overallScore}, 首推根因=${allWrong.rootGaps[0]?.rootName ?? 'N/A'}`,
    );
    console.log(
      `  · 前置缺口: 题数=${prereqGapSim.history.length}, 本章+1跳=${(prereqGapSim.focusRatio * 100).toFixed(0)}%, 总分=${prereqGapSim.overallScore}, 召回前置=${prereqGapSim.rootGaps.map((g) => g.rootName).join(' / ')}\n`,
    );
  }

  console.log('ALL 3 KB53 REAL-CORPUS SCENARIOS PASSED!');
}

main();
