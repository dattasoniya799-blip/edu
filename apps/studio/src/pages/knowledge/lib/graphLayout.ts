/**
 * 知识图谱分层有向无环图（DAG）纯布局引擎与上游/下游链路高亮算法。
 *
 * 设计要点：
 * 1. 聚焦子图裁剪：面对 500+ 节点的全学科图谱，只渲染「当前章节（或检索命中）核心节点 + 1 跳前置先修 + 1 跳后续延伸 + 跨学科先修」，
 *    保证画布清晰可读、杜绝面条式连线。
 * 2. 拓扑分层与环路免疫：基于 Kahn 拓扑排序按 prerequisite 边分层；若数据存在环路，
 *    自动按最小入度剥离打破环，确保零死循环且每个节点均获得稳定有限层级。
 * 3. 重心排序减交叉：同一层节点按前驱节点平均纵坐标排序，大幅降低连线交叉。
 */
import type { EdgeRelation, KpEdgeDto, KpGraphDto } from '@jingyun/contracts';

export type LayoutNodeRole = 'core' | 'upstream' | 'downstream' | 'cross_subject';

export interface GraphNodeInput {
  id: number;
  code: string;
  name: string;
  subject: string;
  chapter?: string | null;
  section?: string | null;
  grade?: string | null;
  summary?: string | null;
  stars?: number | null;
  mastery?: number | null;
  hasLesson?: boolean;
  animCount?: number;
  /** 是否来自跨学科先修边（不在当前图谱节点列表内） */
  external?: boolean;
}

export interface GraphFocusOptions {
  nodes: readonly GraphNodeInput[];
  edges: readonly KpEdgeDto[];
  /** 聚焦章节名；为空时由 focusNodeIds 或限量切片决定核心节点 */
  focusChapter?: string | null;
  /** 显式指定核心节点集合（如关键词检索结果） */
  focusNodeIds?: ReadonlySet<number>;
  /** 单画布核心节点上限（超出自动截断并标记 truncated） */
  maxFocusNodes?: number;
  nodeWidth?: number;
  nodeHeight?: number;
  columnGap?: number;
  rowGap?: number;
  paddingX?: number;
  paddingY?: number;
}

export interface LayoutNode extends GraphNodeInput {
  layer: number;
  orderInLayer: number;
  x: number;
  y: number;
  width: number;
  height: number;
  role: LayoutNodeRole;
}

export interface LayoutEdge {
  id: number;
  fromNodeId: number;
  toNodeId: number;
  relation: EdgeRelation;
  crossSubject: boolean;
  rationale: string | null;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  path: string;
}

export interface GraphLayoutResult {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  width: number;
  height: number;
  layerCount: number;
  truncated: boolean;
  totalCandidateCount: number;
  hasCycle: boolean;
}

export interface TopologicalLayerResult {
  layers: Map<number, number>;
  layerCount: number;
  hasCycle: boolean;
}

export interface ChainHighlightResult {
  selectedId: number;
  upstreamNodes: Set<number>;
  downstreamNodes: Set<number>;
  relatedNodes: Set<number>;
  upstreamEdgeIds: Set<number>;
  downstreamEdgeIds: Set<number>;
  relatedEdgeIds: Set<number>;
}

/** 是否为标准课程主干图谱 */
export function isPrimaryCurriculumGraph(g: Pick<KpGraphDto, 'code'>): boolean {
  return g.code.includes('kb53');
}

/** 中性化图谱版本展示文案（面向学习者，不暴露任何第三方教辅名称） */
export function formatGraphLabel(g: Pick<KpGraphDto, 'code' | 'subject'>): string {
  if (isPrimaryCurriculumGraph(g)) return '标准课程主干图谱';
  if (/_zk\w*_v\d+$/i.test(g.code)) return '专题冲刺图谱';
  if (/_v2$/i.test(g.code)) return '教材同步图谱';
  return `扩展图谱 (${g.code})`;
}

/** 筛选当前学科的教材知识图谱列表（标准课程主干置顶，其余按 id 保序） */
export function curriculumGraphsForSubject(
  graphs: readonly KpGraphDto[],
  subject: string,
): KpGraphDto[] {
  const cur = graphs.filter((g) => g.graphType === 'curriculum_knowledge');
  const bySubj = subject ? cur.filter((g) => g.subject === subject) : cur;
  const pool = bySubj.length > 0 ? bySubj : cur;
  return [...pool].sort(
    (a, b) => Number(isPrimaryCurriculumGraph(b)) - Number(isPrimaryCurriculumGraph(a)) || a.id - b.id,
  );
}

/** 选择当前学科默认图谱：优先 kb53 主干图谱，其次首个 curriculum_knowledge 图谱 */
export function pickDefaultGraph(graphs: readonly KpGraphDto[], subject: string): KpGraphDto | null {
  return curriculumGraphsForSubject(graphs, subject)[0] ?? graphs[0] ?? null;
}

/**
 * 基于 prerequisite 有向边（from -> to）进行环路安全拓扑分层。
 * 保证无环时每条边满足 layer(from) < layer(to)；有环时标记 hasCycle=true 并稳定收敛。
 */
export function computeTopologicalLayers(
  nodeIds: readonly number[],
  prereqEdges: readonly Pick<KpEdgeDto, 'fromNodeId' | 'toNodeId'>[],
): TopologicalLayerResult {
  const uniqueIds = [...new Set(nodeIds)];
  const idSet = new Set(uniqueIds);
  if (uniqueIds.length === 0) {
    return { layers: new Map(), layerCount: 0, hasCycle: false };
  }

  const adj = new Map<number, number[]>();
  const inDegree = new Map<number, number>();
  const preds = new Map<number, number[]>();

  for (const id of uniqueIds) {
    adj.set(id, []);
    inDegree.set(id, 0);
    preds.set(id, []);
  }

  const seenEdge = new Set<string>();
  for (const e of prereqEdges) {
    if (e.fromNodeId === e.toNodeId) continue;
    if (!idSet.has(e.fromNodeId) || !idSet.has(e.toNodeId)) continue;
    const key = `${e.fromNodeId}->${e.toNodeId}`;
    if (seenEdge.has(key)) continue;
    seenEdge.add(key);

    adj.get(e.fromNodeId)!.push(e.toNodeId);
    preds.get(e.toNodeId)!.push(e.fromNodeId);
    inDegree.set(e.toNodeId, (inDegree.get(e.toNodeId) ?? 0) + 1);
  }

  const layers = new Map<number, number>();
  const processed = new Set<number>();

  // Kahn 拓扑排序（按 id 排序以保持完全确定性）
  const queue: number[] = uniqueIds
    .filter((id) => (inDegree.get(id) ?? 0) === 0)
    .sort((a, b) => a - b);

  for (const id of queue) {
    layers.set(id, 0);
  }

  const drainQueue = () => {
    while (queue.length > 0) {
      const u = queue.shift()!;
      if (processed.has(u)) continue;
      processed.add(u);
      const uLayer = layers.get(u) ?? 0;

      for (const v of adj.get(u) ?? []) {
        const prevLayer = layers.get(v) ?? 0;
        if (uLayer + 1 > prevLayer) {
          layers.set(v, uLayer + 1);
        }
        const nextDeg = (inDegree.get(v) ?? 1) - 1;
        inDegree.set(v, nextDeg);
        if (nextDeg === 0 && !processed.has(v)) {
          queue.push(v);
        }
      }
    }
  };

  drainQueue();

  let hasCycle = false;
  if (processed.size < uniqueIds.length) {
    hasCycle = true;
    while (processed.size < uniqueIds.length) {
      const remaining = uniqueIds.filter((id) => !processed.has(id));
      // 优先选择剩余入度最小、且 id 最小的节点打破环
      remaining.sort(
        (a, b) => (inDegree.get(a) ?? 0) - (inDegree.get(b) ?? 0) || a - b,
      );
      const pick = remaining[0]!;
      let pickLayer = layers.get(pick) ?? 0;
      for (const p of preds.get(pick) ?? []) {
        if (processed.has(p)) {
          pickLayer = Math.max(pickLayer, (layers.get(p) ?? 0) + 1);
        }
      }
      layers.set(pick, pickLayer);
      queue.push(pick);
      drainQueue();
    }
  }

  // 压缩层号，确保从 0 连续递增
  const distinctLayers = [...new Set(layers.values())].sort((a, b) => a - b);
  const compactMap = new Map(distinctLayers.map((raw, idx) => [raw, idx]));
  for (const id of uniqueIds) {
    layers.set(id, compactMap.get(layers.get(id) ?? 0) ?? 0);
  }

  return {
    layers,
    layerCount: distinctLayers.length,
    hasCycle,
  };
}

/**
 * 计算选中节点的完整上游前置链与下游依赖链（环路安全 BFS）及直接关联节点。
 */
export function computeChainHighlight(
  edges: readonly Pick<KpEdgeDto, 'id' | 'fromNodeId' | 'toNodeId' | 'relation'>[],
  selectedNodeId: number,
): ChainHighlightResult {
  const incomingPrereq = new Map<number, { peer: number; edgeId: number }[]>();
  const outgoingPrereq = new Map<number, { peer: number; edgeId: number }[]>();
  const relatedNodes = new Set<number>();
  const relatedEdgeIds = new Set<number>();

  for (const e of edges) {
    if (e.fromNodeId === e.toNodeId) continue;
    if (e.relation === 'prerequisite') {
      const inc = incomingPrereq.get(e.toNodeId) ?? [];
      inc.push({ peer: e.fromNodeId, edgeId: e.id });
      incomingPrereq.set(e.toNodeId, inc);

      const out = outgoingPrereq.get(e.fromNodeId) ?? [];
      out.push({ peer: e.toNodeId, edgeId: e.id });
      outgoingPrereq.set(e.fromNodeId, out);
    } else if (e.relation === 'related') {
      if (e.fromNodeId === selectedNodeId) {
        relatedNodes.add(e.toNodeId);
        relatedEdgeIds.add(e.id);
      } else if (e.toNodeId === selectedNodeId) {
        relatedNodes.add(e.fromNodeId);
        relatedEdgeIds.add(e.id);
      }
    }
  }

  const upstreamNodes = new Set<number>();
  const upstreamEdgeIds = new Set<number>();
  const upQueue: number[] = [selectedNodeId];
  const upVisited = new Set<number>([selectedNodeId]);

  while (upQueue.length > 0) {
    const cur = upQueue.shift()!;
    for (const link of incomingPrereq.get(cur) ?? []) {
      upstreamEdgeIds.add(link.edgeId);
      if (!upVisited.has(link.peer)) {
        upVisited.add(link.peer);
        upstreamNodes.add(link.peer);
        upQueue.push(link.peer);
      }
    }
  }

  const downstreamNodes = new Set<number>();
  const downstreamEdgeIds = new Set<number>();
  const downQueue: number[] = [selectedNodeId];
  const downVisited = new Set<number>([selectedNodeId]);

  while (downQueue.length > 0) {
    const cur = downQueue.shift()!;
    for (const link of outgoingPrereq.get(cur) ?? []) {
      downstreamEdgeIds.add(link.edgeId);
      if (!downVisited.has(link.peer)) {
        downVisited.add(link.peer);
        downstreamNodes.add(link.peer);
        downQueue.push(link.peer);
      }
    }
  }

  return {
    selectedId: selectedNodeId,
    upstreamNodes,
    downstreamNodes,
    relatedNodes,
    upstreamEdgeIds,
    downstreamEdgeIds,
    relatedEdgeIds,
  };
}

interface SubgraphBuildResult {
  nodes: (GraphNodeInput & { role: LayoutNodeRole })[];
  edges: KpEdgeDto[];
  truncated: boolean;
  totalCandidateCount: number;
}

/**
 * 构建聚焦子图：核心节点（章节/筛选）+ 1 跳前置先修 + 1 跳后续依赖 + 跨学科先修节点。
 */
export function buildFocusedSubgraph(options: GraphFocusOptions): SubgraphBuildResult {
  const { nodes, edges, focusChapter, focusNodeIds, maxFocusNodes = 26 } = options;
  const nodeById = new Map<number, GraphNodeInput>(nodes.map((n) => [n.id, n]));

  let candidates: GraphNodeInput[];
  if (focusNodeIds && focusNodeIds.size > 0) {
    candidates = nodes.filter((n) => focusNodeIds.has(n.id));
  } else if (focusChapter) {
    candidates = nodes.filter((n) => (n.chapter?.trim() || '核心专题') === focusChapter);
  } else {
    candidates = [...nodes];
  }

  const totalCandidateCount = candidates.length;
  const truncated = candidates.length > maxFocusNodes;
  const coreList = truncated ? candidates.slice(0, maxFocusNodes) : candidates;
  const coreIds = new Set(coreList.map((n) => n.id));

  const included = new Map<number, GraphNodeInput & { role: LayoutNodeRole }>();
  for (const n of coreList) {
    included.set(n.id, { ...n, role: 'core' });
  }

  // 拉入 1 跳先修与后续依赖（含跨学科外部节点）
  for (const e of edges) {
    if (e.relation !== 'prerequisite') continue;
    if (e.fromNodeId === e.toNodeId) continue;

    // 1 跳上游前置：e.toNodeId 在核心集合中 -> 引入 e.fromNodeId
    if (coreIds.has(e.toNodeId) && !included.has(e.fromNodeId)) {
      const existing = nodeById.get(e.fromNodeId);
      if (existing) {
        included.set(existing.id, {
          ...existing,
          role: e.crossSubject ? 'cross_subject' : 'upstream',
        });
      } else {
        included.set(e.fromNodeId, {
          id: e.fromNodeId,
          code: e.fromCode,
          name: e.fromName,
          subject: e.fromSubject,
          chapter: e.crossSubject ? `跨学科先修 · ${e.fromSubject}` : null,
          external: true,
          role: e.crossSubject ? 'cross_subject' : 'upstream',
        });
      }
    }

    // 1 跳下游依赖：e.fromNodeId 在核心集合中 -> 引入 e.toNodeId
    if (coreIds.has(e.fromNodeId) && !included.has(e.toNodeId)) {
      const existing = nodeById.get(e.toNodeId);
      if (existing) {
        included.set(existing.id, {
          ...existing,
          role: e.crossSubject ? 'cross_subject' : 'downstream',
        });
      } else {
        included.set(e.toNodeId, {
          id: e.toNodeId,
          code: e.toCode,
          name: e.toName,
          subject: e.toSubject,
          chapter: e.crossSubject ? `跨学科延伸 · ${e.toSubject}` : null,
          external: true,
          role: e.crossSubject ? 'cross_subject' : 'downstream',
        });
      }
    }
  }

  // 收集两端均在聚焦节点内的关系边（先修优先 + 直接关联），并去重
  const keptEdges: KpEdgeDto[] = [];
  const edgeDedup = new Set<string>();
  for (const e of edges) {
    if (e.fromNodeId === e.toNodeId) continue;
    if (e.relation !== 'prerequisite' && e.relation !== 'related') continue;
    if (!included.has(e.fromNodeId) || !included.has(e.toNodeId)) continue;
    const key = `${e.relation}:${e.fromNodeId}->${e.toNodeId}`;
    if (edgeDedup.has(key)) continue;
    edgeDedup.add(key);
    keptEdges.push(e);
  }

  return {
    nodes: [...included.values()],
    edges: keptEdges,
    truncated,
    totalCandidateCount,
  };
}

function buildEdgePath(
  from: LayoutNode,
  to: LayoutNode,
): { x1: number; y1: number; x2: number; y2: number; path: string } {
  const fromCy = from.y + from.height / 2;
  const toCy = to.y + to.height / 2;

  if (to.layer > from.layer) {
    const x1 = from.x + from.width;
    const y1 = fromCy;
    const x2 = to.x;
    const y2 = toCy;
    const dx = Math.max(32, (x2 - x1) * 0.48);
    return {
      x1,
      y1,
      x2,
      y2,
      path: `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`,
    };
  }

  if (to.layer === from.layer) {
    // 同层关联边：从右侧拱起连接
    const x1 = from.x + from.width;
    const y1 = fromCy;
    const x2 = to.x + to.width;
    const y2 = toCy;
    const bulge = 34;
    return {
      x1,
      y1,
      x2,
      y2,
      path: `M ${x1} ${y1} C ${x1 + bulge} ${y1}, ${x2 + bulge} ${y2}, ${x2} ${y2}`,
    };
  }

  // 环路回边（右向左）：从顶部弧线绕回，避免穿过节点正文
  const x1 = from.x + from.width / 2;
  const y1 = from.y;
  const x2 = to.x + to.width / 2;
  const y2 = to.y;
  const lift = Math.max(28, Math.min(72, Math.abs(x1 - x2) * 0.16));
  const topY = Math.min(y1, y2) - lift;
  return {
    x1,
    y1,
    x2,
    y2,
    path: `M ${x1} ${y1} C ${x1} ${topY}, ${x2} ${topY}, ${x2} ${y2}`,
  };
}

/**
 * 计算聚焦知识图谱的完整分层坐标与平滑 SVG 贝塞尔连线。
 */
export function layoutKnowledgeGraph(options: GraphFocusOptions): GraphLayoutResult {
  const nodeWidth = options.nodeWidth ?? 198;
  const nodeHeight = options.nodeHeight ?? 70;
  const columnGap = options.columnGap ?? 74;
  const rowGap = options.rowGap ?? 22;
  const paddingX = options.paddingX ?? 36;
  const paddingY = options.paddingY ?? 36;

  const sub = buildFocusedSubgraph(options);
  if (sub.nodes.length === 0) {
    return {
      nodes: [],
      edges: [],
      width: 640,
      height: 300,
      layerCount: 0,
      truncated: sub.truncated,
      totalCandidateCount: sub.totalCandidateCount,
      hasCycle: false,
    };
  }

  const prereqEdges = sub.edges.filter((e) => e.relation === 'prerequisite');
  const topo = computeTopologicalLayers(
    sub.nodes.map((n) => n.id),
    prereqEdges,
  );

  // 按层分组
  const roleWeight: Record<LayoutNodeRole, number> = {
    cross_subject: 0,
    upstream: 1,
    core: 2,
    downstream: 3,
  };

  const buckets: (GraphNodeInput & { role: LayoutNodeRole })[][] = Array.from(
    { length: Math.max(1, topo.layerCount) },
    () => [],
  );
  for (const n of sub.nodes) {
    const l = topo.layers.get(n.id) ?? 0;
    buckets[l]!.push(n);
  }

  // 构建前驱映射用于重心排序减交叉
  const predsByNode = new Map<number, number[]>();
  for (const e of prereqEdges) {
    const arr = predsByNode.get(e.toNodeId) ?? [];
    arr.push(e.fromNodeId);
    predsByNode.set(e.toNodeId, arr);
  }

  const orderIndex = new Map<number, number>();
  for (let layerIdx = 0; layerIdx < buckets.length; layerIdx++) {
    const col = buckets[layerIdx]!;
    if (layerIdx === 0) {
      col.sort((a, b) => roleWeight[a.role] - roleWeight[b.role] || a.id - b.id);
    } else {
      col.sort((a, b) => {
        const bary = (id: number): number => {
          const ps = (predsByNode.get(id) ?? []).filter((p) => orderIndex.has(p));
          if (ps.length === 0) return Number.POSITIVE_INFINITY;
          return ps.reduce((sum, p) => sum + (orderIndex.get(p) ?? 0), 0) / ps.length;
        };
        const ba = bary(a.id);
        const bb = bary(b.id);
        if (ba !== bb) return ba - bb;
        return roleWeight[a.role] - roleWeight[b.role] || a.id - b.id;
      });
    }
    col.forEach((n, idx) => orderIndex.set(n.id, idx));
  }

  const maxRows = Math.max(1, ...buckets.map((b) => b.length));
  const contentHeight = maxRows * nodeHeight + Math.max(0, maxRows - 1) * rowGap;
  const contentWidth =
    buckets.length * nodeWidth + Math.max(0, buckets.length - 1) * columnGap;
  const width = Math.max(640, paddingX * 2 + contentWidth);
  const height = Math.max(320, paddingY * 2 + contentHeight);

  const layoutNodes: LayoutNode[] = [];
  const nodePosById = new Map<number, LayoutNode>();

  buckets.forEach((col, layerIdx) => {
    const colHeight = col.length * nodeHeight + Math.max(0, col.length - 1) * rowGap;
    const startY = paddingY + (contentHeight - colHeight) / 2;
    const x = paddingX + layerIdx * (nodeWidth + columnGap);

    col.forEach((n, rowIdx) => {
      const y = startY + rowIdx * (nodeHeight + rowGap);
      const ln: LayoutNode = {
        ...n,
        layer: layerIdx,
        orderInLayer: rowIdx,
        x,
        y,
        width: nodeWidth,
        height: nodeHeight,
      };
      layoutNodes.push(ln);
      nodePosById.set(ln.id, ln);
    });
  });

  const layoutEdges: LayoutEdge[] = [];
  for (const e of sub.edges) {
    const from = nodePosById.get(e.fromNodeId);
    const to = nodePosById.get(e.toNodeId);
    if (!from || !to) continue;
    const geom = buildEdgePath(from, to);
    layoutEdges.push({
      id: e.id,
      fromNodeId: e.fromNodeId,
      toNodeId: e.toNodeId,
      relation: e.relation,
      crossSubject: e.crossSubject,
      rationale: e.rationale,
      ...geom,
    });
  }

  return {
    nodes: layoutNodes,
    edges: layoutEdges,
    width,
    height,
    layerCount: buckets.length,
    truncated: sub.truncated,
    totalCandidateCount: sub.totalCandidateCount,
    hasCycle: topo.hasCycle,
  };
}
