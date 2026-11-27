/** 知识点内容库的纯逻辑(学科 / 图谱选择、关键词过滤、关系边归类),便于单测 */
import type { CourseDto, KpEdgeDto, KpGraphDto, KpNodeDto } from '@jingyun/contracts';

/** 是否为《53知识清单》统一主干图谱 */
export function isKb53Graph(g: Pick<KpGraphDto, 'code'>): boolean {
  return g.code.includes('kb53');
}

/** 有教材知识图谱的学科(按图谱顺序去重);知识点库的学科切换项来源 */
export function curriculumSubjects(graphs: readonly KpGraphDto[]): string[] {
  const out: string[] = [];
  for (const g of graphs) if (g.graphType === 'curriculum_knowledge' && !out.includes(g.subject)) out.push(g.subject);
  return out;
}

/**
 * 默认学科:优先教师在带课程的学科(第一门),其次第一张教材图谱的学科。
 * 2026-09-02 走查 A-1 之前页面直接取第一张教材图谱(导入顺序决定,演示库恰为化学),数学老师看不到数学知识点。
 */
export function defaultKnowledgeSubject(graphs: readonly KpGraphDto[], courses: readonly Pick<CourseDto, 'subject'>[]): string {
  const subjects = curriculumSubjects(graphs);
  const fromCourse = courses.map((c) => c.subject).find((s) => subjects.includes(s));
  return fromCourse ?? subjects[0] ?? '';
}

/** 知识点轨道(2026-09-19 双轨):教材同步 / 中考冲刺 */
export type KpTrack = 'textbook' | 'exam';

/** 图谱轨道:code 后缀 `_zk53_vN` 为中考轨,`_v2` 为教材轨,其余(v1)为旧教材图谱(仍供既有标签使用) */
export function graphTrack(code: string): KpTrack | 'legacy' {
  if (/_zk53_v\d+$/.test(code)) return 'exam';
  if (/_v2$/.test(code)) return 'textbook';
  return 'legacy';
}

export function graphTrackLabel(g: { code: string }): string {
  if (isKb53Graph(g)) return '《53知识清单》统一主干';
  const t = graphTrack(g.code);
  return t === 'exam' ? '中考' : t === 'textbook' ? '教材' : '教材(旧)';
}

/** 图谱版本下拉选项文案:《53》统一主干醒目标识,旧版保留代码后缀便于区分切换 */
export function graphOptionLabel(g: Pick<KpGraphDto, 'code'>): string {
  if (isKb53Graph(g)) return '《53知识清单》统一主干';
  const t = graphTrack(g.code);
  const prefix = t === 'exam' ? '中考冲刺' : t === 'textbook' ? '教材同步' : '教材(旧版)';
  return `${prefix} · ${g.code}`;
}

/** 当前学科可用的教材图谱列表(kb53 排最前,其余按轨道/id 保序供切换) */
export function curriculumGraphsForSubject(graphs: readonly KpGraphDto[], subject: string): KpGraphDto[] {
  const cur = graphs.filter((g) => g.graphType === 'curriculum_knowledge');
  const bySubject = subject ? cur.filter((g) => g.subject === subject) : cur;
  const pool = bySubject.length ? bySubject : cur;
  return [...pool].sort((a, b) => Number(isKb53Graph(b)) - Number(isKb53Graph(a)) || a.id - b.id);
}

/**
 * 选教材知识图谱:同学科的 curriculum_knowledge 里按轨道排序——
 * 要教材轨时 kb53 > v2 > v1(旧) > 中考轨;要中考轨时 zk53 > kb53 > v2 > v1;同序按 id。
 * 该学科没有 curriculum 图谱 → 全部 curriculum 图谱同样排序;再没有 → 第一个图谱。
 * 树渲染只依赖此图谱的 /kp/nodes,不依赖内容包/资源/卷等次要数据。
 */
export function pickKnowledgeGraph(graphs: readonly KpGraphDto[], subject = '', track: KpTrack = 'textbook'): KpGraphDto | undefined {
  const cur = graphs.filter((g) => g.graphType === 'curriculum_knowledge');
  const bySubject = subject ? cur.filter((g) => g.subject === subject) : cur;
  const pool = bySubject.length ? bySubject : cur;
  const rank = (g: KpGraphDto): number => {
    const t = graphTrack(g.code);
    if (track === 'exam') return t === 'exam' ? 0 : isKb53Graph(g) ? 1 : t === 'textbook' ? 2 : 3;
    if (isKb53Graph(g)) return 0;
    return t === 'textbook' ? 1 : t === 'legacy' ? 2 : 3;
  };
  return [...pool].sort((a, b) => rank(a) - rank(b) || a.id - b.id)[0] ?? graphs[0];
}

/** 按名称关键词过滤知识点(空关键词=全部) */
export function filterNodesByKeyword(nodes: readonly KpNodeDto[], keyword: string): KpNodeDto[] {
  const kw = keyword.trim();
  return kw ? nodes.filter((n) => n.name.includes(kw)) : [...nodes];
}

export interface NodeEdgeLink {
  edgeId: number;
  peerId: number;
  peerCode: string;
  peerName: string;
  peerSubject: string;
  crossSubject: boolean;
  rationale: string | null;
}

export interface PartitionedNodeEdges {
  prerequisites: NodeEdgeLink[];
  dependents: NodeEdgeLink[];
  related: NodeEdgeLink[];
}

/** 将某节点的先修/后续支撑/关联边按语义分组,并按 peerId+方向去重 */
export function partitionNodeEdges(edges: readonly KpEdgeDto[], nodeId: number): PartitionedNodeEdges {
  const prerequisites: NodeEdgeLink[] = [];
  const dependents: NodeEdgeLink[] = [];
  const related: NodeEdgeLink[] = [];
  const seen = new Set<string>();

  for (const e of edges) {
    if (e.relation === 'prerequisite') {
      if (e.toNodeId === nodeId) {
        const key = `pre:${e.fromNodeId}`;
        if (!seen.has(key)) {
          seen.add(key);
          prerequisites.push({
            edgeId: e.id,
            peerId: e.fromNodeId,
            peerCode: e.fromCode,
            peerName: e.fromName,
            peerSubject: e.fromSubject,
            crossSubject: e.crossSubject,
            rationale: e.rationale,
          });
        }
      } else if (e.fromNodeId === nodeId) {
        const key = `dep:${e.toNodeId}`;
        if (!seen.has(key)) {
          seen.add(key);
          dependents.push({
            edgeId: e.id,
            peerId: e.toNodeId,
            peerCode: e.toCode,
            peerName: e.toName,
            peerSubject: e.toSubject,
            crossSubject: e.crossSubject,
            rationale: e.rationale,
          });
        }
      }
    } else if (e.relation === 'related') {
      if (e.fromNodeId === nodeId || e.toNodeId === nodeId) {
        const fromMe = e.fromNodeId === nodeId;
        const peerId = fromMe ? e.toNodeId : e.fromNodeId;
        const key = `rel:${peerId}`;
        if (!seen.has(key)) {
          seen.add(key);
          related.push({
            edgeId: e.id,
            peerId,
            peerCode: fromMe ? e.toCode : e.fromCode,
            peerName: fromMe ? e.toName : e.fromName,
            peerSubject: fromMe ? e.toSubject : e.fromSubject,
            crossSubject: e.crossSubject,
            rationale: e.rationale,
          });
        }
      }
    }
  }

  return { prerequisites, dependents, related };
}
