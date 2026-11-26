/**
 * C1 round3 #2:知识点内容库能从真实知识图谱加载并搜索。
 * 纯逻辑:① 选 curriculum_knowledge 图谱;② 关键词过滤。
 * 真因:此前页面把知识点树与内容包/资源/卷放在同一个 Promise.all,
 *       内容包接口失败(404)→ 整个 then 抛错 → setNodes 从未执行 → 树/搜索全空。
 * 容错验收(msw):内容包 404 时,/kp/nodes 仍正常返回节点(树不再被次要数据拖垮)。
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { KpEdgeDto, KpGraphDto, KpNodeDto } from '@jingyun/contracts';
import { createClient } from '@jingyun/contracts';
import { handlers } from '../../../../mocks/handlers';
import {
  curriculumGraphsForSubject, curriculumSubjects, defaultKnowledgeSubject, filterNodesByKeyword,
  graphOptionLabel, graphTrack, graphTrackLabel, partitionNodeEdges, pickKnowledgeGraph,
} from '../knowledge';

describe('双轨(2026-09-19):graphTrack / pickKnowledgeGraph(track)', () => {
  const g = (id: number, code: string, subject = '数学'): KpGraphDto => ({ id, code, graphType: 'curriculum_knowledge', subject, nodeCount: 0 });
  const graphs = [g(1, 'math_junior_pep_v1'), g(2, 'math_junior_pep_v2'), g(3, 'math_junior_zk53_v1'), g(4, 'chemistry_junior_kyb_v2', '化学')];
  it('按 code 后缀识别轨道', () => {
    expect(graphTrack('math_junior_zk53_v1')).toBe('exam');
    expect(graphTrack('chemistry_junior_kyb_v2')).toBe('textbook');
    expect(graphTrack('math_junior_pep_v1')).toBe('legacy');
    expect(graphTrackLabel({ code: 'math_junior_zk53_v1' })).toBe('中考');
    expect(graphTrackLabel({ code: 'math_junior_pep_v1' })).toBe('教材(旧)');
  });
  it('教材轨优先 v2,其次 v1;中考轨选 zk53;该学科无中考轨 → 退回教材轨', () => {
    expect(pickKnowledgeGraph(graphs, '数学', 'textbook')?.id).toBe(2);
    expect(pickKnowledgeGraph(graphs, '数学', 'exam')?.id).toBe(3);
    expect(pickKnowledgeGraph(graphs, '化学', 'exam')?.id).toBe(4);
    expect(pickKnowledgeGraph([g(1, 'math_junior_pep_v1')], '数学', 'textbook')?.id).toBe(1);
  });
  it('《53知识清单》统一主干(kb53):教材轨默认优先选中,并标识清晰,旧图谱保留可切换', () => {
    const withKb53 = [...graphs, g(5, 'math_junior_kb53_v2')];
    expect(pickKnowledgeGraph(withKb53, '数学', 'textbook')?.id).toBe(5);
    expect(graphTrackLabel({ code: 'math_junior_kb53_v2' })).toBe('《53知识清单》统一主干');
    expect(graphOptionLabel({ code: 'math_junior_kb53_v2' })).toBe('《53知识清单》统一主干');
    expect(curriculumGraphsForSubject(withKb53, '数学').map((x) => x.id)).toEqual([5, 1, 2, 3]);
  });
});

describe('partitionNodeEdges(先修/后续支撑/关联关系归类)', () => {
  const edges: KpEdgeDto[] = [
    {
      id: 1, graphId: 4,
      fromNodeId: 401, fromCode: 'C1', fromName: '前置点', fromSubject: '数学',
      toNodeId: 402, toCode: 'C2', toName: '当前点', toSubject: '数学',
      relation: 'prerequisite', confidence: 0.9, rationale: null, crossSubject: false,
    },
    {
      id: 2, graphId: 5,
      fromNodeId: 402, fromCode: 'C2', fromName: '当前点', fromSubject: '数学',
      toNodeId: 501, toCode: 'P1', toName: '物理支撑点', toSubject: '物理',
      relation: 'prerequisite', confidence: 0.9, rationale: '跨学科', crossSubject: true,
    },
    {
      id: 3, graphId: 4,
      fromNodeId: 403, fromCode: 'F1', fromName: '关联方法', fromSubject: '数学',
      toNodeId: 402, toCode: 'C2', toName: '当前点', toSubject: '数学',
      relation: 'related', confidence: 0.95, rationale: null, crossSubject: false,
    },
  ];

  it('精确区分前置先修、后续支撑(含跨科)与关联方法/题型', () => {
    const p = partitionNodeEdges(edges, 402);
    expect(p.prerequisites.map((x) => x.peerName)).toEqual(['前置点']);
    expect(p.dependents.map((x) => ({ name: x.peerName, cross: x.crossSubject, subj: x.peerSubject }))).toEqual([
      { name: '物理支撑点', cross: true, subj: '物理' },
    ]);
    expect(p.related.map((x) => x.peerName)).toEqual(['关联方法']);
  });
});

describe('pickKnowledgeGraph', () => {
  const g = (id: number, graphType: KpGraphDto['graphType'], subject = '数学'): KpGraphDto =>
    ({ id, code: `g${id}`, graphType, subject, nodeCount: 0 });

  it('优先选 curriculum_knowledge 图谱(即使不在首位)', () => {
    const graphs = [g(1, 'problem_solving_ability'), g(2, 'curriculum_knowledge'), g(3, 'problem_solving_strategy')];
    expect(pickKnowledgeGraph(graphs)?.id).toBe(2);
  });
  it('无教材图谱 → 退回第一个', () => {
    expect(pickKnowledgeGraph([g(7, 'problem_solving_ability')])?.id).toBe(7);
  });
  it('空数组 → undefined', () => {
    expect(pickKnowledgeGraph([])).toBeUndefined();
  });
  // 走查 A-1:化学图谱恰好排第一时,数学老师此前只能看到化学
  it('给了学科 → 选该学科的教材图谱,不受导入顺序影响;该学科无教材图谱 → 退回第一张教材图谱', () => {
    const graphs = [g(1, 'curriculum_knowledge', '化学'), g(2, 'problem_solving_ability'), g(3, 'curriculum_knowledge', '数学')];
    expect(pickKnowledgeGraph(graphs, '数学')?.id).toBe(3);
    expect(pickKnowledgeGraph(graphs, '化学')?.id).toBe(1);
    expect(pickKnowledgeGraph(graphs, '语文')?.id).toBe(1);
  });
});

describe('curriculumSubjects / defaultKnowledgeSubject(走查 A-1)', () => {
  const g = (id: number, graphType: KpGraphDto['graphType'], subject: string): KpGraphDto =>
    ({ id, code: `g${id}`, graphType, subject, nodeCount: 0 });
  const graphs = [g(1, 'curriculum_knowledge', '化学'), g(2, 'problem_solving_ability', '数学'), g(3, 'curriculum_knowledge', '数学'), g(5, 'curriculum_knowledge', '物理')];

  it('学科切换项 = 有教材图谱的学科,按图谱顺序去重(能力/策略图谱不算)', () => {
    expect(curriculumSubjects(graphs)).toEqual(['化学', '数学', '物理']);
  });
  it('默认学科:优先教师在带课程的学科,其次第一张教材图谱', () => {
    expect(defaultKnowledgeSubject(graphs, [{ subject: '数学' }])).toBe('数学');
    expect(defaultKnowledgeSubject(graphs, [{ subject: '语文' }, { subject: '物理' }])).toBe('物理');
    expect(defaultKnowledgeSubject(graphs, [])).toBe('化学');
    expect(defaultKnowledgeSubject([], [])).toBe('');
  });
});

describe('filterNodesByKeyword', () => {
  const nodes = [
    { id: 1, name: '一次函数的概念' },
    { id: 2, name: '二次函数' },
    { id: 3, name: '正数和负数' },
  ] as KpNodeDto[];
  it('空关键词 → 全部(副本)', () => {
    expect(filterNodesByKeyword(nodes, '   ').map((n) => n.id)).toEqual([1, 2, 3]);
  });
  it('按名称子串过滤', () => {
    expect(filterNodesByKeyword(nodes, '函数').map((n) => n.id)).toEqual([1, 2]);
  });
});

describe('知识点树不被次要数据(内容包/资源/卷)拖垮(round3 #2)', () => {
  const server = setupServer(...handlers);
  let token: string | null = null;
  const api = createClient({
    baseUrl: 'http://localhost/api/v1',
    getToken: () => token,
    fetchImpl: (...args: Parameters<typeof fetch>) => globalThis.fetch(...args),
  });
  beforeAll(async () => {
    server.listen({ onUnhandledRequest: 'error' });
    const login = await api.post('/auth/login', { body: { phone: '13800000002', password: 'Teacher@123' } });
    token = login.data.accessToken;
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('内容包 404 时,/kp/nodes 仍正常返回教材知识点(可渲染/搜索)', async () => {
    // 复刻"内容包接口不可用"的线上故障
    server.use(http.get('*/api/v1/knowledge/content-packs', () =>
      HttpResponse.json({ code: 404, message: 'Cannot GET /knowledge/content-packs' }, { status: 404 })));

    const graphs = (await api.get('/kp/graphs')).data as KpGraphDto[];
    const graph = pickKnowledgeGraph(graphs)!;
    expect(graph.graphType).toBe('curriculum_knowledge');

    // 主数据:节点照常加载(与内容包解耦)
    const nodes = (await api.get('/kp/nodes', { query: { graphId: graph.id } })).data as KpNodeDto[];
    expect(nodes.length).toBeGreaterThan(0);
    expect(filterNodesByKeyword(nodes, '函数').length).toBeGreaterThan(0);

    // 次要数据:内容包确实 404(页面对其单独 catch,不影响树)
    await expect(api.get('/knowledge/content-packs', { query: { graphId: graph.id } }))
      .rejects.toMatchObject({ httpStatus: 404 });
  });

  it('GET /kp/edges 支持 includeCrossSubject 返回同图谱先修/关联与跨学科边', async () => {
    const graphs = (await api.get('/kp/graphs')).data as KpGraphDto[];
    const kb53 = pickKnowledgeGraph(graphs, '数学', 'textbook')!;
    expect(kb53.code).toContain('kb53');

    const withCross = (await api.get('/kp/edges', { query: { graphId: kb53.id, includeCrossSubject: true } })).data as KpEdgeDto[];
    expect(withCross.some((e) => e.crossSubject)).toBe(true);

    const withoutCross = (await api.get('/kp/edges', { query: { graphId: kb53.id, includeCrossSubject: false } })).data as KpEdgeDto[];
    expect(withoutCross.every((e) => !e.crossSubject)).toBe(true);
  });
});
