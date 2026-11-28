import type {
  DiagnosisNodeStateDto,
  DiagnosisPathItemDto,
  DiagnosisRootGapDto,
  MasteryBand,
  QuestionType,
} from '@jingyun/contracts';

export interface GraphCatNodeInput {
  nodeId: number;
  code: string;
  name: string;
  chapter: string | null;
  questionIds: number[];
  priorMastery?: number | null;
  /** 本章/目标范围种子节点为 true，纯上游回溯辅助前置节点为 false（未传默认 true） */
  isSeedTarget?: boolean;
  /** 距离种子节点的上游先修跳数：0=种子，1=直接前置，2=二级前置 */
  hopDist?: number;
}

export interface GraphCatEdgeInput {
  fromNodeId: number; // 前置地基节点
  toNodeId: number;   // 后续进阶节点
}

export type PosteriorMap = Record<string, number>;

export const BKT_SLIP = 0.06;
export const BKT_GUESS = 0.2;
export const BKT_TRANSIT = 0.1;
export const PROB_MIN = 0.03;
export const PROB_MAX = 0.98;
export const UNCERTAIN_LOW = 0.25;
export const UNCERTAIN_HIGH = 0.78;
export const UNTESTED_DELTA_THRESHOLD = 0.05;

export function guessRateForQuestionType(type: QuestionType | string, skipped?: boolean): number {
  if (skipped) return 0;
  switch (type) {
    case 'single':
      return 0.25;
    case 'multi':
      return 0.1;
    case 'blank':
      return 0.05;
    default:
      return BKT_GUESS;
  }
}

export function clampProb(p: number): number {
  if (!Number.isFinite(p)) return 0.5;
  return Math.min(PROB_MAX, Math.max(PROB_MIN, p));
}

export function toPercentProb(p: number): number {
  return Math.round(clampProb(p) * 100);
}

export function toMasteryBand(prob: number): MasteryBand {
  if (prob >= 80) return 'mastered';
  if (prob >= 55) return 'partial';
  if (prob >= 30) return 'weak';
  return 'gap';
}

export function binaryEntropy(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  return -p * Math.log2(p) - (1 - p) * Math.log2(1 - p);
}

/**
 * 有向先修子图裁剪算子（D-3）：
 * 从匹配的 seedNodeIds 出发，仅沿 prerequisite 反向边（toNodeId -> fromNodeId）向上游回溯最多 maxUpstreamHops 跳，
 * 严禁向下游扩散或做无向连通分量扩展。
 */
export function prunePrerequisiteSubgraph(params: {
  allNodeIds: number[];
  seedNodeIds: number[];
  edges: GraphCatEdgeInput[];
  maxUpstreamHops?: number;
}): {
  candidateNodeIds: number[];
  candidateEdges: GraphCatEdgeInput[];
  hopDistMap: Map<number, number>;
} {
  const { allNodeIds, seedNodeIds, edges } = params;
  const maxHops = params.maxUpstreamHops ?? 2;
  const validSet = new Set(allNodeIds);

  const reversePrereqAdj = new Map<number, number[]>();
  for (const e of edges) {
    if (!validSet.has(e.fromNodeId) || !validSet.has(e.toNodeId)) continue;
    if (e.fromNodeId === e.toNodeId) continue;
    const list = reversePrereqAdj.get(e.toNodeId) ?? [];
    list.push(e.fromNodeId);
    reversePrereqAdj.set(e.toNodeId, list);
  }

  const hopDistMap = new Map<number, number>();
  const queue: Array<{ id: number; dist: number }> = [];
  for (const sid of seedNodeIds) {
    if (!validSet.has(sid) || hopDistMap.has(sid)) continue;
    hopDistMap.set(sid, 0);
    queue.push({ id: sid, dist: 0 });
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.dist >= maxHops) continue;
    for (const prevId of reversePrereqAdj.get(cur.id) ?? []) {
      if (hopDistMap.has(prevId)) continue;
      hopDistMap.set(prevId, cur.dist + 1);
      queue.push({ id: prevId, dist: cur.dist + 1 });
    }
  }

  const candidateNodeIds = allNodeIds.filter((id) => hopDistMap.has(id));
  const candidateSet = new Set(candidateNodeIds);
  const candidateEdges = edges.filter(
    (e) => candidateSet.has(e.fromNodeId) && candidateSet.has(e.toNodeId),
  );

  return { candidateNodeIds, candidateEdges, hopDistMap };
}

export interface GraphTopology {
  prereqsMap: Map<number, number[]>;
  nextMap: Map<number, number[]>;
  topoLayer: Map<number, number>;
  ancestorsWithDist: (nodeId: number) => Array<{ nodeId: number; dist: number }>;
  descendantsWithDist: (nodeId: number) => Array<{ nodeId: number; dist: number }>;
}

/**
 * 构建候选图谱的先修 DAG 拓扑索引（仅包含候选节点集内部的 prerequisite 边，内置环保护）。
 */
export function buildGraphTopology(nodeIds: number[], edges: GraphCatEdgeInput[]): GraphTopology {
  const validSet = new Set(nodeIds);
  const prereqsMap = new Map<number, number[]>();
  const nextMap = new Map<number, number[]>();
  const inDegree = new Map<number, number>();

  for (const id of nodeIds) {
    prereqsMap.set(id, []);
    nextMap.set(id, []);
    inDegree.set(id, 0);
  }

  const seenEdge = new Set<string>();
  for (const e of edges) {
    if (!validSet.has(e.fromNodeId) || !validSet.has(e.toNodeId)) continue;
    if (e.fromNodeId === e.toNodeId) continue;
    const key = `${e.fromNodeId}->${e.toNodeId}`;
    if (seenEdge.has(key)) continue;
    seenEdge.add(key);

    nextMap.get(e.fromNodeId)!.push(e.toNodeId);
    prereqsMap.get(e.toNodeId)!.push(e.fromNodeId);
    inDegree.set(e.toNodeId, (inDegree.get(e.toNodeId) ?? 0) + 1);
  }

  // Kahn 拓扑分层：前置层数更小，同层按 nodeId 确定性排序
  const topoLayer = new Map<number, number>();
  const queue: number[] = [];
  for (const id of nodeIds) {
    if ((inDegree.get(id) ?? 0) === 0) {
      queue.push(id);
      topoLayer.set(id, 0);
    }
  }
  queue.sort((a, b) => a - b);

  let maxLayer = 0;
  let head = 0;
  while (head < queue.length) {
    const u = queue[head++];
    const uLayer = topoLayer.get(u) ?? 0;
    for (const v of nextMap.get(u) ?? []) {
      const candidateLayer = uLayer + 1;
      if (candidateLayer > (topoLayer.get(v) ?? 0)) {
        topoLayer.set(v, candidateLayer);
        if (candidateLayer > maxLayer) maxLayer = candidateLayer;
      }
      const nextDeg = (inDegree.get(v) ?? 0) - 1;
      inDegree.set(v, nextDeg);
      if (nextDeg === 0) {
        queue.push(v);
      }
    }
  }

  for (const id of nodeIds) {
    if (!topoLayer.has(id)) {
      topoLayer.set(id, maxLayer + 1);
    }
  }

  const bfsCollect = (
    startId: number,
    adj: Map<number, number[]>,
  ): Array<{ nodeId: number; dist: number }> => {
    const visited = new Set<number>([startId]);
    const out: Array<{ nodeId: number; dist: number }> = [];
    const q: Array<{ nodeId: number; dist: number }> = [{ nodeId: startId, dist: 0 }];
    let idx = 0;
    while (idx < q.length) {
      const cur = q[idx++];
      for (const nxt of adj.get(cur.nodeId) ?? []) {
        if (visited.has(nxt)) continue;
        visited.add(nxt);
        const item = { nodeId: nxt, dist: cur.dist + 1 };
        out.push(item);
        q.push(item);
      }
    }
    return out;
  };

  return {
    prereqsMap,
    nextMap,
    topoLayer,
    ancestorsWithDist: (nodeId: number) => bfsCollect(nodeId, prereqsMap),
    descendantsWithDist: (nodeId: number) => bfsCollect(nodeId, nextMap),
  };
}

/**
 * 初始化节点后验概率：
 * 默认 0.50；若存在历史 MasterySnapshot，则温和融合 0.3 * (mastery / 100) + 0.7 * 0.50 并限定在 [0.15, 0.85]。
 */
export function initPosterior(nodes: GraphCatNodeInput[]): PosteriorMap {
  const out: PosteriorMap = {};
  for (const n of nodes) {
    if (n.priorMastery != null && Number.isFinite(n.priorMastery)) {
      const blended = 0.3 * (n.priorMastery / 100) + 0.7 * 0.5;
      out[String(n.nodeId)] = Math.min(0.85, Math.max(0.15, blended));
    } else {
      out[String(n.nodeId)] = 0.5;
    }
  }
  return out;
}

function isUncertainProb(p: number): boolean {
  return p > UNCERTAIN_LOW && p < UNCERTAIN_HIGH;
}

/**
 * 图谱二分自适应选题算子（D-3）：
 * - 未产生错题信号前，优先在 isSeedTarget === true 的目标范围内挑选高熵拓扑中枢节点（权重 × 1.8）；
 * - 一旦某节点 u 答错（或跳过），立即对 u 的未测直接前置节点施加 × 3.0 回溯追测加权；
 * - 分差 < 5% 的候选节点以及节点内多道 unasked 题目支持可控随机抽样（rng 默认 Math.random）。
 */
export function selectNextProbe(params: {
  nodes: GraphCatNodeInput[];
  edges: GraphCatEdgeInput[];
  posterior: PosteriorMap;
  askedQuestionIds: Set<number>;
  testedNodeIds: Set<number>;
  failedNodeIds?: Set<number>;
  topology?: GraphTopology;
  rng?: () => number;
}): { nodeId: number; questionId: number } | null {
  const { nodes, edges, posterior, askedQuestionIds, testedNodeIds } = params;
  const failedNodeIds = params.failedNodeIds ?? new Set<number>();
  const rand = params.rng ?? Math.random;
  const topology =
    params.topology ??
    buildGraphTopology(
      nodes.map((n) => n.nodeId),
      edges,
    );

  const candidatesWithUnasked = nodes
    .map((n) => ({
      node: n,
      unasked: n.questionIds.filter((qid) => !askedQuestionIds.has(qid)),
    }))
    .filter((item) => item.unasked.length > 0);

  if (candidatesWithUnasked.length === 0) return null;

  const untried = candidatesWithUnasked.filter((item) => !testedNodeIds.has(item.node.nodeId));
  const pool = untried.length > 0 ? untried : candidatesWithUnasked;

  const scored: Array<{
    nodeId: number;
    unasked: number[];
    score: number;
    minSide: number;
    diffSide: number;
  }> = [];

  for (const { node, unasked } of pool) {
    const p = clampProb(posterior[String(node.nodeId)] ?? 0.5);
    const h = binaryEntropy(p);

    const uncertainAnc = topology
      .ancestorsWithDist(node.nodeId)
      .filter((a) => isUncertainProb(clampProb(posterior[String(a.nodeId)] ?? 0.5))).length;
    const uncertainDesc = topology
      .descendantsWithDist(node.nodeId)
      .filter((d) => isUncertainProb(clampProb(posterior[String(d.nodeId)] ?? 0.5))).length;

    const minSide = Math.min(uncertainAnc, uncertainDesc);
    const diffSide = Math.abs(uncertainAnc - uncertainDesc);
    const leverage = 1 + 0.4 * (uncertainAnc + uncertainDesc) + 0.5 * minSide;

    const isSeed = node.isSeedTarget !== false;
    const hopDist = node.hopDist ?? (isSeed ? 0 : 1);
    const baseScopeWeight = isSeed ? 1.8 : hopDist <= 1 ? 1.0 : 0.7;

    const isDirectUntestedPrereqOfFailed =
      !testedNodeIds.has(node.nodeId) &&
      (topology.nextMap.get(node.nodeId) ?? []).some((childId) => failedNodeIds.has(childId));

    const priorityWeight = isDirectUntestedPrereqOfFailed
      ? Math.max(1.8, baseScopeWeight) * 3.0
      : baseScopeWeight;

    scored.push({
      nodeId: node.nodeId,
      unasked,
      score: h * leverage * priorityWeight,
      minSide,
      diffSide,
    });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.minSide - a.minSide ||
      a.diffSide - b.diffSide ||
      a.nodeId - b.nodeId,
  );

  const maxScore = scored[0].score;
  const topBand = scored.filter((item) =>
    maxScore <= 1e-9 ? true : (maxScore - item.score) / maxScore < 0.05,
  );

  const chosenIdx = Math.min(topBand.length - 1, Math.max(0, Math.floor(rand() * topBand.length)));
  const chosen = topBand[chosenIdx];
  const qIdx = Math.min(
    chosen.unasked.length - 1,
    Math.max(0, Math.floor(rand() * chosen.unasked.length)),
  );

  return { nodeId: chosen.nodeId, questionId: chosen.unasked[qIdx] };
}

/**
 * 在线 BKT 贝叶斯更新 + 沿 prerequisite 边双向拓扑传播更新后验概率（D-4）：
 * - 支持按题型传入 guessRate（单选 0.25 / 多选 0.10 / 填空 0.05 / skipped 0）；
 * - 答错时除向下游压低掌握概率外，对未测直接前置轻微下调先验（如 0.50 → 0.44），配合回溯探针形成真实联动。
 */
export function updatePosterior(params: {
  nodeId: number;
  isCorrect: boolean;
  posterior: PosteriorMap;
  nodeIds: number[];
  edges: GraphCatEdgeInput[];
  guessRate?: number;
  testedNodeIds?: Set<number>;
  topology?: GraphTopology;
}): PosteriorMap {
  const { nodeId, isCorrect, posterior, nodeIds, edges } = params;
  const guess =
    params.guessRate != null && Number.isFinite(params.guessRate)
      ? Math.min(0.5, Math.max(0, params.guessRate))
      : BKT_GUESS;
  const testedNodeIds = params.testedNodeIds;
  const topology = params.topology ?? buildGraphTopology(nodeIds, edges);
  const next: PosteriorMap = { ...posterior };

  const pOld = clampProb(next[String(nodeId)] ?? 0.5);

  if (isCorrect) {
    const numVal = pOld * (1 - BKT_SLIP);
    const denVal = numVal + (1 - pOld) * guess;
    const pBayes = denVal > 0 ? numVal / denVal : pOld;
    const pNew = clampProb(pBayes + (1 - pBayes) * BKT_TRANSIT);
    next[String(nodeId)] = pNew;

    const gain = Math.max(0, pNew - pOld);
    if (gain > 0) {
      for (const anc of topology.ancestorsWithDist(nodeId)) {
        const decay = Math.pow(0.25, anc.dist - 1);
        const pAnc = clampProb(next[String(anc.nodeId)] ?? 0.5);
        next[String(anc.nodeId)] = clampProb(pAnc + 0.4 * decay * (1 - pAnc) * gain);
      }
    }
  } else {
    const numVal = pOld * BKT_SLIP;
    const denVal = numVal + (1 - pOld) * (1 - guess);
    const pNew = clampProb(denVal > 0 ? numVal / denVal : pOld);
    next[String(nodeId)] = pNew;

    const drop = Math.max(0, pOld - pNew);
    if (drop > 0) {
      for (const desc of topology.descendantsWithDist(nodeId)) {
        const decay = Math.pow(0.6, desc.dist - 1);
        const pDesc = clampProb(next[String(desc.nodeId)] ?? 0.5);
        next[String(desc.nodeId)] = clampProb(pDesc * (1 - 0.65 * decay * drop));
      }
      // 对未直接测过的直接前置轻微下调先验（如 0.50 -> 0.44），引导与回溯探针协同
      for (const prereqId of topology.prereqsMap.get(nodeId) ?? []) {
        if (testedNodeIds?.has(prereqId)) continue;
        const pPrereq = clampProb(next[String(prereqId)] ?? 0.5);
        next[String(prereqId)] = clampProb(pPrereq - 0.14 * drop);
      }
    }
  }

  return next;
}

/**
 * 自适应停机准则：
 * 1) 达到 maxQuestions
 * 2) 候选池已无未做题目
 * 3) 已作答 >= Math.min(6, maxQuestions) 且目标范围内带题节点均已收敛 (p <= 0.25 || p >= 0.80)，
 *    且不存在待回溯追测的错题直接未测前置
 */
export function shouldStopDiagnosis(params: {
  answeredCount: number;
  maxQuestions: number;
  nodes: GraphCatNodeInput[];
  posterior: PosteriorMap;
  askedQuestionIds: Set<number>;
  testedNodeIds?: Set<number>;
  failedNodeIds?: Set<number>;
  topology?: GraphTopology;
}): boolean {
  const { answeredCount, maxQuestions, nodes, posterior, askedQuestionIds } = params;
  if (answeredCount >= maxQuestions) return true;

  const hasUnasked = nodes.some((n) => n.questionIds.some((qid) => !askedQuestionIds.has(qid)));
  if (!hasUnasked) return true;

  if (answeredCount >= Math.min(6, maxQuestions)) {
    if (params.failedNodeIds && params.failedNodeIds.size > 0 && params.topology) {
      const tested = params.testedNodeIds ?? new Set<number>();
      const nodeMap = new Map(nodes.map((n) => [n.nodeId, n]));
      for (const fid of params.failedNodeIds) {
        for (const pid of params.topology.prereqsMap.get(fid) ?? []) {
          const pNode = nodeMap.get(pid);
          if (
            pNode &&
            !tested.has(pid) &&
            pNode.questionIds.some((qid) => !askedQuestionIds.has(qid))
          ) {
            return false;
          }
        }
      }
    }

    const targetQuestionNodes = nodes.filter(
      (n) => n.questionIds.length > 0 && n.isSeedTarget !== false,
    );
    const checkPool =
      targetQuestionNodes.length > 0
        ? targetQuestionNodes
        : nodes.filter((n) => n.questionIds.length > 0);
    const allConverged = checkPool.every((n) => {
      const p = clampProb(posterior[String(n.nodeId)] ?? 0.5);
      return p <= 0.25 || p >= 0.8;
    });
    if (allConverged) return true;
  }

  return false;
}

/**
 * 构建节点掌握状态列表（D-4）：
 * 凡 !testedDirect 且后验相对初始先验变化 < 5%（且无历史 priorMastery）的节点，band 一律标为 'untested'。
 */
export function buildNodeStates(params: {
  nodes: GraphCatNodeInput[];
  edges: GraphCatEdgeInput[];
  posterior: PosteriorMap;
  testedNodeIds: Set<number>;
  initialPosterior?: PosteriorMap;
  topology?: GraphTopology;
}): DiagnosisNodeStateDto[] {
  const { nodes, edges, posterior, testedNodeIds, initialPosterior } = params;
  const topology =
    params.topology ??
    buildGraphTopology(
      nodes.map((n) => n.nodeId),
      edges,
    );

  return [...nodes]
    .sort((a, b) => {
      const la = topology.topoLayer.get(a.nodeId) ?? 0;
      const lb = topology.topoLayer.get(b.nodeId) ?? 0;
      return la - lb || a.nodeId - b.nodeId;
    })
    .map((n) => {
      const hasPriorMastery = n.priorMastery != null && Number.isFinite(n.priorMastery);
      const defaultInit = hasPriorMastery
        ? Math.min(0.85, Math.max(0.15, 0.3 * (n.priorMastery! / 100) + 0.7 * 0.5))
        : 0.5;
      const initP = clampProb(initialPosterior?.[String(n.nodeId)] ?? defaultInit);
      const curP = clampProb(posterior[String(n.nodeId)] ?? initP);
      const prob = toPercentProb(curP);
      const testedDirect = testedNodeIds.has(n.nodeId);
      const hasQuestions = n.questionIds.length > 0;

      // 无可用探测母题且未直接测过的节点一律保持 untested，防止被下游错题反向传播误标为假根因断点
      const isUntested =
        !testedDirect &&
        (!hasQuestions ||
          (!hasPriorMastery && Math.abs(curP - initP) < UNTESTED_DELTA_THRESHOLD));

      return {
        nodeId: n.nodeId,
        code: n.code,
        name: n.name,
        chapter: n.chapter,
        prob,
        band: isUntested ? 'untested' : toMasteryBand(prob),
        testedDirect,
      };
    });
}

/**
 * 计算预估掌握度总分（D-4）：
 * 仅对 band !== 'untested' 的有证据节点求加权平均（0 题时默认 50）。
 */
export function computeEstimatedMasteryAvg(nodeStates: DiagnosisNodeStateDto[]): number {
  const evidenced = nodeStates.filter((n) => n.band !== 'untested');
  if (evidenced.length === 0) return 50;

  const hasDirect = evidenced.some((n) => n.testedDirect);
  let weightedSum = 0;
  let totalWeight = 0;
  for (const n of evidenced) {
    const w = !hasDirect || n.testedDirect ? 1.0 : 0.08;
    weightedSum += n.prob * w;
    totalWeight += w;
  }
  return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 50;
}

function isConfirmedWeak(node: DiagnosisNodeStateDto): boolean {
  return node.band === 'gap' || node.band === 'weak';
}

/**
 * 根源前置断点链 rootGaps（最多前 5 条）：
 * 仅在有真实薄弱证据（band === 'gap' || band === 'weak'）的节点中查找最上游源头薄弱点。
 */
export function buildRootGaps(params: {
  nodeStates: DiagnosisNodeStateDto[];
  edges: GraphCatEdgeInput[];
  topology?: GraphTopology;
}): DiagnosisRootGapDto[] {
  const { nodeStates, edges } = params;
  const topology =
    params.topology ??
    buildGraphTopology(
      nodeStates.map((n) => n.nodeId),
      edges,
    );
  const stateMap = new Map(nodeStates.map((n) => [n.nodeId, n]));

  const rootGaps: DiagnosisRootGapDto[] = [];

  for (const node of nodeStates) {
    if (!isConfirmedWeak(node)) continue;
    // 未直接测试且仅受单次轻微先验下调（prob > 40）的节点不单独冒充根因，除非其本身已被测错或被多路显著压低
    if (!node.testedDirect && node.prob > 40) continue;

    const prereqIds = topology.prereqsMap.get(node.nodeId) ?? [];
    const hasWeakPrereq = prereqIds.some((pid) => {
      const pNode = stateMap.get(pid);
      if (!pNode || !isConfirmedWeak(pNode)) return false;
      return pNode.testedDirect || pNode.prob <= 40;
    });
    if (hasWeakPrereq) continue;

    const descendants = topology.descendantsWithDist(node.nodeId);
    const affected = descendants
      .map((d) => ({ dist: d.dist, state: stateMap.get(d.nodeId) }))
      .filter(
        (x): x is { dist: number; state: DiagnosisNodeStateDto } =>
          x.state != null && x.state.prob < 80,
      )
      .sort(
        (a, b) =>
          a.dist - b.dist || a.state.prob - b.state.prob || a.state.nodeId - b.state.nodeId,
      )
      .map((x) => ({
        nodeId: x.state.nodeId,
        code: x.state.code,
        name: x.state.name,
      }));

    const reason =
      affected.length > 0
        ? `「${node.name}」掌握概率仅 ${node.prob}%，直接牵连下游「${affected[0].name}」${
            affected.length > 1 ? `等 ${affected.length} 个进阶知识点` : '进阶知识点'
          }，建议优先回补`
        : `「${node.name}」掌握概率仅 ${node.prob}%，属于当前薄弱根源知识点，建议优先回补`;

    rootGaps.push({
      rootNodeId: node.nodeId,
      rootCode: node.code,
      rootName: node.name,
      prob: node.prob,
      affectedNodes: affected,
      reason,
    });
  }

  return rootGaps
    .sort(
      (a, b) =>
        b.affectedNodes.length - a.affectedNodes.length ||
        a.prob - b.prob ||
        a.rootNodeId - b.rootNodeId,
    )
    .slice(0, 5);
}

/**
 * 推荐补弱路径 recommendedPath（D-4）：
 * 只纳入 band === 'gap' || band === 'weak' 的节点（untested 与已达标节点绝不进入补弱处方）。
 */
export function buildRecommendedPath(params: {
  nodeStates: DiagnosisNodeStateDto[];
  edges: GraphCatEdgeInput[];
  publishedLessonNodeIds: Set<number>;
  topology?: GraphTopology;
}): DiagnosisPathItemDto[] {
  const { nodeStates, edges, publishedLessonNodeIds } = params;
  const topology =
    params.topology ??
    buildGraphTopology(
      nodeStates.map((n) => n.nodeId),
      edges,
    );

  return nodeStates
    .filter((n) => n.band === 'gap' || n.band === 'weak')
    .sort((a, b) => {
      const la = topology.topoLayer.get(a.nodeId) ?? 0;
      const lb = topology.topoLayer.get(b.nodeId) ?? 0;
      return la - lb || a.prob - b.prob || a.nodeId - b.nodeId;
    })
    .slice(0, 8)
    .map((n, idx) => ({
      seq: idx + 1,
      nodeId: n.nodeId,
      code: n.code,
      name: n.name,
      prob: n.prob,
      hasDualLesson: publishedLessonNodeIds.has(n.nodeId),
    }));
}
