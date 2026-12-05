import type { KpGraphDto, KpNodeDto } from '@jingyun/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api';
import {
  filterLeafKpNodes,
  kpNodeToCatalogItem,
  loadFullStudioCatalog,
  pickPrimaryCurriculumGraphs,
  resetFullStudioCatalogCache,
} from '../kpCatalog';

function makeNode(overrides: Partial<KpNodeDto> & Pick<KpNodeDto, 'id' | 'code' | 'name'>): KpNodeDto {
  return {
    graphId: 1,
    parentCode: null,
    level: 3,
    category: null,
    grade: '九年级上',
    chapter: '二次函数',
    section: '二次函数的图象和性质',
    difficulty: 2,
    examWeight: 3,
    summary: '核心概念摘要',
    content: null,
    ...overrides,
  };
}

describe('filterLeafKpNodes', () => {
  it('returns empty array for empty input', () => {
    expect(filterLeafKpNodes([])).toEqual([]);
  });

  it('drops level 1/2 container nodes when level 3 leaf nodes exist', () => {
    const nodes: KpNodeDto[] = [
      makeNode({ id: 1, code: 'M_CH1', name: '第一章 二次函数', level: 1, parentCode: null }),
      makeNode({ id: 2, code: 'M_CH1_S1', name: '1.1 图象和性质', level: 2, parentCode: 'M_CH1' }),
      makeNode({ id: 3, code: 'M_CH1_S1_K1', name: '二次函数定义', level: 3, parentCode: 'M_CH1_S1' }),
      makeNode({ id: 4, code: 'M_CH1_S1_K2', name: '顶点式与对称轴', level: 3, parentCode: 'M_CH1_S1' }),
    ];
    const leaves = filterLeafKpNodes(nodes);
    expect(leaves.map((n) => n.id)).toEqual([3, 4]);
  });

  it('falls back to parentCode leaf check when no level 3 nodes exist', () => {
    const nodes: KpNodeDto[] = [
      makeNode({ id: 10, code: 'P_CH1', name: '浮力', level: 1, parentCode: null }),
      makeNode({ id: 11, code: 'P_CH1_K1', name: '浮力产生原因', level: 2, parentCode: 'P_CH1' }),
      makeNode({ id: 12, code: 'P_CH1_K2', name: '阿基米德原理', level: 2, parentCode: 'P_CH1' }),
    ];
    const leaves = filterLeafKpNodes(nodes);
    expect(leaves.map((n) => n.id)).toEqual([11, 12]);
  });

  it('returns all nodes when no parentCode hierarchy exists', () => {
    const nodes: KpNodeDto[] = [
      makeNode({ id: 20, code: 'C_1', name: '酸碱指示剂', level: null, parentCode: null }),
      makeNode({ id: 21, code: 'C_2', name: '中和反应', level: null, parentCode: null }),
    ];
    expect(filterLeafKpNodes(nodes).map((n) => n.id)).toEqual([20, 21]);
  });
});

describe('pickPrimaryCurriculumGraphs', () => {
  const graphs: KpGraphDto[] = [
    { id: 10, code: 'chem_v2', graphType: 'curriculum_knowledge', subject: '化学', nodeCount: 120 },
    { id: 11, code: 'chem_kb53_v1', graphType: 'curriculum_knowledge', subject: '化学', nodeCount: 235 },
    { id: 20, code: 'math_ability_v1', graphType: 'problem_solving_ability', subject: '数学', nodeCount: 40 },
    { id: 21, code: 'math_v2', graphType: 'curriculum_knowledge', subject: '数学', nodeCount: 400 },
    { id: 22, code: 'math_kb53_v1', graphType: 'curriculum_knowledge', subject: '数学', nodeCount: 963 },
    { id: 30, code: 'phy_sync_v1', graphType: 'curriculum_knowledge', subject: '物理', nodeCount: 443 },
    { id: 40, code: 'bio_v1', graphType: 'curriculum_knowledge', subject: '生物', nodeCount: 80 },
  ];

  it('prefers primary kb53 curriculum graph per subject and orders 数学/物理/化学 first', () => {
    const picked = pickPrimaryCurriculumGraphs(graphs);
    expect(picked.map((g) => `${g.subject}:${g.code}`)).toEqual([
      '数学:math_kb53_v1',
      '物理:phy_sync_v1',
      '化学:chem_kb53_v1',
      '生物:bio_v1',
    ]);
  });

  it('ignores non-curriculum graphs', () => {
    const onlyAbility: KpGraphDto[] = [
      { id: 99, code: 'math_strategy', graphType: 'problem_solving_strategy', subject: '数学', nodeCount: 12 },
    ];
    expect(pickPrimaryCurriculumGraphs(onlyAbility)).toEqual([]);
  });
});

describe('kpNodeToCatalogItem', () => {
  it('maps KpNodeDto fields and overlays mastery from masteryMap (including 0)', () => {
    const node = makeNode({
      id: 301,
      code: 'PHY_FL_01',
      name: '阿基米德原理',
      grade: '八年级下',
      chapter: '第十章 浮力',
      section: '第2节 阿基米德原理',
      category: '力学',
      meta: { stars: 5, freq: '高频必考' },
    });

    expect(kpNodeToCatalogItem(node, '物理')).toEqual({
      nodeId: 301,
      code: 'PHY_FL_01',
      name: '阿基米德原理',
      subject: '物理',
      grade: '八年级下',
      chapter: '第十章 浮力',
      section: '第2节 阿基米德原理',
      category: '力学',
      stars: 5,
      hasPublishedLesson: false,
      mastery: null,
    });

    const withZero = kpNodeToCatalogItem(node, '物理', new Map([[301, 0]]));
    expect(withZero.mastery).toBe(0);

    const withScore = kpNodeToCatalogItem(node, '物理', new Map([[301, 86]]));
    expect(withScore.mastery).toBe(86);
  });
});

describe('loadFullStudioCatalog', () => {
  afterEach(() => {
    resetFullStudioCatalogCache();
    vi.restoreAllMocks();
  });

  it('loads all primary curriculum graphs, strips container nodes, caches base data, and overlays mastery', async () => {
    const getSpy = vi.spyOn(api, 'get').mockImplementation((async (path: string, opts?: { query?: { graphId?: number } }) => {
      if (path === '/kp/graphs') {
        return {
          code: 0,
          message: 'ok',
          data: [
            { id: 1, code: 'math_kb53', graphType: 'curriculum_knowledge', subject: '数学', nodeCount: 3 },
            { id: 2, code: 'phy_kb53', graphType: 'curriculum_knowledge', subject: '物理', nodeCount: 2 },
          ],
        };
      }
      if (path === '/kp/nodes' && opts?.query?.graphId === 1) {
        return {
          code: 0,
          message: 'ok',
          data: [
            makeNode({ id: 100, graphId: 1, code: 'M_CH1', name: '二次函数章', level: 1 }),
            makeNode({ id: 101, graphId: 1, code: 'M_K1', name: '二次函数顶点式', level: 3 }),
          ],
        };
      }
      if (path === '/kp/nodes' && opts?.query?.graphId === 2) {
        return {
          code: 0,
          message: 'ok',
          data: [
            makeNode({ id: 200, graphId: 2, code: 'P_CH1', name: '浮力章', level: 1 }),
            makeNode({ id: 201, graphId: 2, code: 'P_K1', name: '阿基米德原理', level: 3 }),
          ],
        };
      }
      throw new Error(`Unexpected call: ${path}`);
    }) as typeof api.get);

    const first = await loadFullStudioCatalog();
    expect(first.subjects).toEqual(['数学', '物理']);
    expect(first.total).toBe(2);
    expect(first.items.map((it) => `${it.subject}:${it.nodeId}:${it.name}`)).toEqual([
      '数学:101:二次函数顶点式',
      '物理:201:阿基米德原理',
    ]);
    expect(getSpy).toHaveBeenCalledTimes(3);

    // Second call uses cache and overlays mastery without extra HTTP calls
    const second = await loadFullStudioCatalog(new Map([[201, 72]]));
    expect(getSpy).toHaveBeenCalledTimes(3);
    expect(second.items.find((it) => it.nodeId === 201)?.mastery).toBe(72);
    expect(second.items.find((it) => it.nodeId === 101)?.mastery).toBeNull();
  });
});
