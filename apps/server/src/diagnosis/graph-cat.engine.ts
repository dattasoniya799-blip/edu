import type {
  DiagnosisNodeStateDto,
  DiagnosisPathItemDto,
  DiagnosisRootGapDto,
  MasteryBand,
} from '@jingyun/contracts';

export interface GraphCatNodeInput {
  nodeId: number;
  code: string;
  name: string;
  chapter: string | null;
  questionIds: number[];
  priorMastery?: number | null;
}

export interface GraphCatEdgeInput {
  fromNodeId: number; // 前置地基节点
  toNodeId: number;   // 后续进阶节点
}

export type PosteriorMap = Record<string, number>;

export const BKT_SLIP = 0.1;
export const BKT_GUESS = 0.2;
export const PROB_MIN = 0.03;
export const PROB_MAX = 0.98;
export const UNCERTAIN_LOW = 0.25;
export const UNCERTAIN_HIGH = 0.78;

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

  // 若历史脏数据存在环路，兜底赋予剩余节点层号避免无限循环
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
 * 图谱二分自适应选题算子：
 * 优先从未直接测过的节点中选择 `H(p[u]) * leverage(u)` 最大的中枢节点及其未测代表母题；
 * 同分时优先选不确定祖先与不确定后代更均衡（拓扑二分中枢）的节点。
 */
export function selectNextProbe(params: {
  nodes: GraphCatNodeInput[];
  edges: GraphCatEdgeInput[];
  posterior: PosteriorMap;
  askedQuestionIds: Set<number>;
  testedNodeIds: Set<number>;
  topology?: GraphTopology;
}): { nodeId: number; questionId: number } | null {
  const { nodes, edges, posterior, askedQuestionIds, testedNodeIds } = params;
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

  let best: {
    nodeId: number;
    questionId: number;
    score: number;
    minSide: number;
    diffSide: number;
  } | null = null;

  for (const { node, unasked } of pool) {
    const p = clampProb(posterior[String(node.nodeId)] ?? 0.5);
    const h = binaryEntropy(p);

    const uncertainAnc = topology
      .ancestorsWithDist(node.nodeId)
      .filter((a) => isUncertainProb(clampProb(posterior[String(a.nodeId)] ?? 0.5))).length;
    const uncertainDesc = topology
      .descendantsWithDist(node.nodeId)
      .filter((d) => isUncertainProb(clampProb(posterior[String(d.nodeId)] ?? 0.5))).length;

    const leverage = 1 + 0.4 * uncertainAnc + 0.4 * uncertainDesc;
    const score = h * leverage;
    const minSide = Math.min(uncertainAnc, uncertainDesc);
    const diffSide = Math.abs(uncertainAnc - uncertainDesc);

    if (!best) {
      best = { nodeId: node.nodeId, questionId: unasked[0], score, minSide, diffSide };
      continue;
    }

    const eps = 1e-9;
    if (
      score > best.score + eps ||
      (Math.abs(score - best.score) <= eps &&
        (minSide > best.minSide ||
          (minSide === best.minSide &&
            (diffSide < best.diffSide ||
              (diffSide === best.diffSide && node.nodeId < best.nodeId)))))
    ) {
      best = { nodeId: node.nodeId, questionId: unasked[0], score, minSide, diffSide };
    }
  }

  return best ? { nodeId: best.nodeId, questionId: best.questionId } : null;
}

/**
 * 在线 BKT 贝叶斯更新 + 沿 prerequisite 边双向拓扑传播更新后验概率。
 */
export function updatePosterior(params: {
  nodeId: number;
  isCorrect: boolean;
  posterior: PosteriorMap;
  nodeIds: number[];
  edges: GraphCatEdgeInput[];
  topology?: GraphTopology;
}): PosteriorMap {
  const { nodeId, isCorrect, posterior, nodeIds, edges } = params;
  const topology = params.topology ?? buildGraphTopology(nodeIds, edges);
  const next: PosteriorMap = { ...posterior };

  const pOld = clampProb(next[String(nodeId)] ?? 0.5);

  if (isCorrect) {
    const numVal = pOld * (1 - BKT_SLIP);
    const denVal = numVal + (1 - pOld) * BKT_GUESS;
    const pNew = clampProb(denVal > 0 ? numVal / denVal : pOld);
    next[String(nodeId)] = pNew;

    const gain = Math.max(0, pNew - pOld);
    if (gain > 0) {
      for (const anc of topology.ancestorsWithDist(nodeId)) {
        const decay = Math.pow(0.5, anc.dist - 1);
        const pAnc = clampProb(next[String(anc.nodeId)] ?? 0.5);
        next[String(anc.nodeId)] = clampProb(pAnc + 0.32 * decay * (1 - pAnc) * gain);
      }
    }
  } else {
    const numVal = pOld * BKT_SLIP;
    const denVal = numVal + (1 - pOld) * (1 - BKT_GUESS);
    const pNew = clampProb(denVal > 0 ? numVal / denVal : pOld);
    next[String(nodeId)] = pNew;

    const drop = Math.max(0, pOld - pNew);
    if (drop > 0) {
      for (const desc of topology.descendantsWithDist(nodeId)) {
        const decay = Math.pow(0.5, desc.dist - 1);
        const pDesc = clampProb(next[String(desc.nodeId)] ?? 0.5);
        next[String(desc.nodeId)] = clampProb(pDesc * (1 - 0.38 * decay * drop));
      }
    }
  }

  return next;
}

/**
 * 自适应停机准则：
 * 1) 达到 maxQuestions
 * 2) 候选池已无未做题目
 * 3) 已作答 >= Math.min(6, maxQuestions) 且所有带题候选节点均已收敛 (p <= 0.25 || p >= 0.80)
 */
export function shouldStopDiagnosis(params: {
  answeredCount: number;
  maxQuestions: number;
  nodes: GraphCatNodeInput[];
  posterior: PosteriorMap;
  askedQuestionIds: Set<number>;
}): boolean {
  const { answeredCount, maxQuestions, nodes, posterior, askedQuestionIds } = params;
  if (answeredCount >= maxQuestions) return true;

  const hasUnasked = nodes.some((n) => n.questionIds.some((qid) => !askedQuestionIds.has(qid)));
  if (!hasUnasked) return true;

  if (answeredCount >= Math.min(6, maxQuestions)) {
    const questionBearingNodes = nodes.filter((n) => n.questionIds.length > 0);
    const allConverged = questionBearingNodes.every((n) => {
      const p = clampProb(posterior[String(n.nodeId)] ?? 0.5);
      return p <= 0.25 || p >= 0.8;
    });
    if (allConverged) return true;
  }

  return false;
}

export function buildNodeStates(params: {
  nodes: GraphCatNodeInput[];
  edges: GraphCatEdgeInput[];
  posterior: PosteriorMap;
  testedNodeIds: Set<number>;
  topology?: GraphTopology;
}): DiagnosisNodeStateDto[] {
  const { nodes, edges, posterior, testedNodeIds } = params;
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
      const prob = toPercentProb(posterior[String(n.nodeId)] ?? 0.5);
      return {
        nodeId: n.nodeId,
        code: n.code,
        name: n.name,
        chapter: n.chapter,
        prob,
        band: toMasteryBand(prob),
        testedDirect: testedNodeIds.has(n.nodeId),
      };
    });
}

export function computeEstimatedMasteryAvg(nodeStates: DiagnosisNodeStateDto[]): number {
  if (nodeStates.length === 0) return 0;
  return Math.round(nodeStates.reduce((sum, n) => sum + n.prob, 0) / nodeStates.length);
}

function isEvidencedWeak(node: DiagnosisNodeStateDto): boolean {
  // 排除“从未测过且仍停留在初始中立先验 50%”的无证据节点，避免误判为已确认薄弱根源
  return node.prob < 55 && (node.testedDirect || node.prob < 50);
}

/**
 * 根源前置断点链 rootGaps（最多前 5 条）：
 * 找出薄弱节点（prob < 55 且非无证据初始先验）中，同范围直接前置均已达标（prob >= 55 或无负面证据）
 * 的最上游“源头薄弱节点”，并列出受其牵连的未掌握下游节点。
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
    if (!isEvidencedWeak(node)) continue;

    const prereqIds = topology.prereqsMap.get(node.nodeId) ?? [];
    const hasWeakPrereq = prereqIds.some((pid) => {
      const pNode = stateMap.get(pid);
      return pNode != null && isEvidencedWeak(pNode);
    });
    if (hasWeakPrereq) continue;

    const descendants = topology.descendantsWithDist(node.nodeId);
    const affected = descendants
      .map((d) => ({ dist: d.dist, state: stateMap.get(d.nodeId) }))
      .filter((x): x is { dist: number; state: DiagnosisNodeStateDto } => x.state != null && x.state.prob < 80)
      .sort((a, b) => a.dist - b.dist || a.state.prob - b.state.prob || a.state.nodeId - b.state.nodeId)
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
 * 推荐补弱路径 recommendedPath：
 * 对所有 prob < 65 的节点按 prerequisite 拓扑序（前置优先、同层按 prob 升序）取前 8 个。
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
    .filter((n) => n.prob < 65)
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
