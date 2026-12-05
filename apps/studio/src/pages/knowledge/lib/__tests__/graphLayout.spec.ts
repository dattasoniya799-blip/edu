import { describe, expect, it } from 'vitest';
import type { KpEdgeDto, KpGraphDto } from '@jingyun/contracts';
import {
  computeChainHighlight,
  computeTopologicalLayers,
  formatGraphLabel,
  isPrimaryCurriculumGraph,
  layoutKnowledgeGraph,
  pickDefaultGraph,
  type GraphNodeInput,
} from '../graphLayout';

function makeEdge(
  id: number,
  fromNodeId: number,
  toNodeId: number,
  opts: Partial<KpEdgeDto> = {},
): KpEdgeDto {
  return {
    id,
    graphId: 1,
    fromNodeId,
    fromCode: `N${fromNodeId}`,
    fromName: `节点${fromNodeId}`,
    fromSubject: '物理',
    toNodeId,
    toCode: `N${toNodeId}`,
    toName: `节点${toNodeId}`,
    toSubject: '物理',
    relation: 'prerequisite',
    confidence: 0.9,
    rationale: null,
    crossSubject: false,
    ...opts,
  };
}

describe('computeTopologicalLayers', () => {
  it('assigns strictly increasing layers for a chain and diamond DAG', () => {
    // 1 -> 2, 1 -> 3, 2 -> 4, 3 -> 4, 4 -> 5
    const edges = [
      makeEdge(1, 1, 2),
      makeEdge(2, 1, 3),
      makeEdge(3, 2, 4),
      makeEdge(4, 3, 4),
      makeEdge(5, 4, 5),
    ];
    const res = computeTopologicalLayers([1, 2, 3, 4, 5], edges);
    expect(res.hasCycle).toBe(false);
    expect(res.layerCount).toBe(4);
    expect(res.layers.get(1)).toBe(0);
    expect(res.layers.get(2)).toBe(1);
    expect(res.layers.get(3)).toBe(1);
    expect(res.layers.get(4)).toBe(2);
    expect(res.layers.get(5)).toBe(3);
  });

  it('ignores self-loops and handles disconnected nodes cleanly', () => {
    const res = computeTopologicalLayers([10, 20, 30], [makeEdge(1, 10, 10)]);
    expect(res.hasCycle).toBe(false);
    expect(res.layerCount).toBe(1);
    expect(res.layers.get(10)).toBe(0);
    expect(res.layers.get(20)).toBe(0);
    expect(res.layers.get(30)).toBe(0);
  });

  it('terminates safely on cycles and assigns deterministic finite layers to all nodes', () => {
    // 1 -> 2 -> 3 -> 1 (cycle) and 3 -> 4 (tail)
    const edges = [
      makeEdge(1, 1, 2),
      makeEdge(2, 2, 3),
      makeEdge(3, 3, 1),
      makeEdge(4, 3, 4),
    ];
    const res = computeTopologicalLayers([1, 2, 3, 4], edges);
    expect(res.hasCycle).toBe(true);
    expect(res.layers.size).toBe(4);
    for (const id of [1, 2, 3, 4]) {
      const layer = res.layers.get(id);
      expect(typeof layer).toBe('number');
      expect(Number.isFinite(layer)).toBe(true);
      expect(layer!).toBeGreaterThanOrEqual(0);
    }
    expect(res.layers.get(4)!).toBeGreaterThan(res.layers.get(3)!);
  });
});

describe('computeChainHighlight', () => {
  it('traces full transitive upstream prereqs, downstream dependents, and direct related peers', () => {
    // 1 -> 2 -> 3 -> 4 -> 5, plus related 3 <-> 6
    const edges = [
      makeEdge(10, 1, 2),
      makeEdge(11, 2, 3),
      makeEdge(12, 3, 4),
      makeEdge(13, 4, 5),
      makeEdge(14, 3, 6, { relation: 'related' }),
    ];
    const hl = computeChainHighlight(edges, 3);
    expect([...hl.upstreamNodes].sort((a, b) => a - b)).toEqual([1, 2]);
    expect([...hl.downstreamNodes].sort((a, b) => a - b)).toEqual([4, 5]);
    expect([...hl.relatedNodes]).toEqual([6]);
    expect([...hl.upstreamEdgeIds].sort((a, b) => a - b)).toEqual([10, 11]);
    expect([...hl.downstreamEdgeIds].sort((a, b) => a - b)).toEqual([12, 13]);
    expect([...hl.relatedEdgeIds]).toEqual([14]);
  });

  it('does not loop infinitely when highlighting inside a cyclic prerequisite graph', () => {
    const edges = [makeEdge(1, 10, 20), makeEdge(2, 20, 30), makeEdge(3, 30, 10)];
    const hl = computeChainHighlight(edges, 10);
    expect(hl.upstreamNodes.has(20)).toBe(true);
    expect(hl.upstreamNodes.has(30)).toBe(true);
    expect(hl.downstreamNodes.has(20)).toBe(true);
    expect(hl.downstreamNodes.has(30)).toBe(true);
  });
});

describe('layoutKnowledgeGraph', () => {
  const nodes: GraphNodeInput[] = [
    { id: 1, code: 'P-1', name: '压强基础', subject: '物理', chapter: '压强' },
    { id: 2, code: 'P-2', name: '浮力产生原因', subject: '物理', chapter: '浮力' },
    { id: 3, code: 'P-3', name: '阿基米德原理', subject: '物理', chapter: '浮力' },
    { id: 4, code: 'P-4', name: '物体的浮沉条件', subject: '物理', chapter: '浮力' },
    { id: 5, code: 'P-5', name: '机械效率综合', subject: '物理', chapter: '功和机械能' },
  ];

  const edges: KpEdgeDto[] = [
    makeEdge(101, 1, 2, { fromName: '压强基础', toName: '浮力产生原因' }),
    makeEdge(102, 2, 3, { fromName: '浮力产生原因', toName: '阿基米德原理' }),
    makeEdge(103, 3, 4, { fromName: '阿基米德原理', toName: '物体的浮沉条件' }),
    makeEdge(104, 4, 5, { fromName: '物体的浮沉条件', toName: '机械效率综合' }),
    makeEdge(105, 999, 3, {
      fromCode: 'M-VOL',
      fromName: '立体几何体积公式',
      fromSubject: '数学',
      toName: '阿基米德原理',
      crossSubject: true,
    }),
  ];

  it('focuses active chapter + 1-hop upstream/downstream + synthesized cross-subject prereq node', () => {
    const layout = layoutKnowledgeGraph({ nodes, edges, focusChapter: '浮力' });
    const byId = new Map(layout.nodes.map((n) => [n.id, n]));

    expect(byId.get(1)?.role).toBe('upstream');
    expect(byId.get(2)?.role).toBe('core');
    expect(byId.get(3)?.role).toBe('core');
    expect(byId.get(4)?.role).toBe('core');
    expect(byId.get(5)?.role).toBe('downstream');
    expect(byId.get(999)?.role).toBe('cross_subject');
    expect(byId.get(999)?.external).toBe(true);
    expect(byId.get(999)?.subject).toBe('数学');

    // Left-to-right topological ordering holds for prereq edges
    expect(byId.get(1)!.x).toBeLessThan(byId.get(2)!.x);
    expect(byId.get(2)!.x).toBeLessThan(byId.get(3)!.x);
    expect(byId.get(3)!.x).toBeLessThan(byId.get(4)!.x);
    expect(byId.get(4)!.x).toBeLessThan(byId.get(5)!.x);
    expect(byId.get(999)!.x).toBeLessThan(byId.get(3)!.x);

    // Every layout edge has a valid SVG cubic Bezier path
    expect(layout.edges).toHaveLength(5);
    for (const e of layout.edges) {
      expect(e.path.startsWith('M ')).toBe(true);
      expect(e.path).toContain(' C ');
    }
  });

  it('truncates very large node lists safely to prevent spaghetti rendering', () => {
    const largeNodes: GraphNodeInput[] = Array.from({ length: 120 }, (_, i) => ({
      id: i + 1,
      code: `N-${i + 1}`,
      name: `考点 ${i + 1}`,
      subject: '数学',
      chapter: '全学科',
    }));
    const layout = layoutKnowledgeGraph({
      nodes: largeNodes,
      edges: [],
      maxFocusNodes: 20,
    });
    expect(layout.truncated).toBe(true);
    expect(layout.totalCandidateCount).toBe(120);
    expect(layout.nodes).toHaveLength(20);
  });
});

describe('graph selection & neutral formatting helpers', () => {
  const graphs: KpGraphDto[] = [
    { id: 2, code: 'math_v2', graphType: 'curriculum_knowledge', subject: '数学', nodeCount: 180 },
    { id: 5, code: 'math_kb53_v1', graphType: 'curriculum_knowledge', subject: '数学', nodeCount: 240 },
    { id: 9, code: 'phys_zk53_v1', graphType: 'curriculum_knowledge', subject: '物理', nodeCount: 150 },
  ];

  it('prioritizes kb53 curriculum graph and uses neutral learner-facing labels', () => {
    const picked = pickDefaultGraph(graphs, '数学');
    expect(picked?.id).toBe(5);
    expect(isPrimaryCurriculumGraph(picked!)).toBe(true);

    for (const g of graphs) {
      const label = formatGraphLabel(g);
      expect(label).not.toContain('53');
      expect(label.length).toBeGreaterThan(2);
    }
  });
});
