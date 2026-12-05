/**
 * 智学工坊全量知识点加载与叶子节点过滤工具。
 *
 * 背景：GET /student/kp/catalog 单次 limit 上限 600，在真实三科全库（1,641 叶子知识点：数学 963 / 物理 443 / 化学 235）
 * 下无 subject 截断会丢失物理、化学及大部分数学高年级章节。
 * 本模块通过已对学生放行的只读图谱接口（GET /kp/graphs + GET /kp/nodes）并发拉齐全部学科主干图谱，
 * 过滤掉空壳章/节容器节点（level 1/2），并融合学习报告的个人掌握度，确保探索搜索、考前冲刺、速查讲义与动画反查零截断。
 */
import type { KpGraphDto, KpNodeDto, StudentKpCatalogItemDto } from '@jingyun/contracts';
import { api } from '../api';

const SUBJECT_ORDER = ['数学', '物理', '化学'];

/**
 * 过滤掉空壳章/节容器节点，仅保留可学习的叶子知识点（与后端 LectureService.studentKpCatalog 口径一致）。
 */
export function filterLeafKpNodes(nodes: readonly KpNodeDto[]): KpNodeDto[] {
  if (nodes.length === 0) return [];
  if (nodes.some((n) => n.level === 3)) {
    return nodes.filter((n) => n.level === 3);
  }
  const parentCodes = new Set(nodes.map((n) => n.parentCode).filter((p): p is string => Boolean(p)));
  const leaves = nodes.filter((n) => !parentCodes.has(n.code));
  return leaves.length > 0 ? leaves : [...nodes];
}

/**
 * 为每个学科挑选一张主干课程知识图谱（优先结构化主干图谱，其次首张 curriculum_knowledge 图谱）。
 */
export function pickPrimaryCurriculumGraphs(graphs: readonly KpGraphDto[]): KpGraphDto[] {
  const curriculum = graphs.filter((g) => g.graphType === 'curriculum_knowledge');
  const bySubject = new Map<string, KpGraphDto[]>();
  for (const g of curriculum) {
    const list = bySubject.get(g.subject) ?? [];
    list.push(g);
    bySubject.set(g.subject, list);
  }

  const picked: KpGraphDto[] = [];
  const subjects = [...bySubject.keys()].sort((a, b) => {
    const ia = SUBJECT_ORDER.indexOf(a);
    const ib = SUBJECT_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b, 'zh-CN');
  });

  for (const subj of subjects) {
    const list = bySubject.get(subj) ?? [];
    const primary = list.find((g) => g.code.includes('kb53')) ?? list[0];
    if (primary) picked.push(primary);
  }
  return picked;
}

export function kpNodeToCatalogItem(
  node: KpNodeDto,
  subject: string,
  masteryMap?: ReadonlyMap<number, number>,
): StudentKpCatalogItemDto {
  const m = masteryMap?.get(node.id);
  return {
    nodeId: node.id,
    code: node.code,
    name: node.name,
    subject,
    grade: node.grade ?? null,
    chapter: node.chapter ?? null,
    section: node.section ?? null,
    category: node.category ?? null,
    stars: node.meta?.stars ?? null,
    hasPublishedLesson: false,
    mastery: m != null ? m : null,
  };
}

export interface FullStudioCatalogResult {
  subjects: string[];
  total: number;
  items: StudentKpCatalogItemDto[];
}

let cachedGraphsNodes: { subjects: string[]; items: StudentKpCatalogItemDto[] } | null = null;
let inflightLoad: Promise<{ subjects: string[]; items: StudentKpCatalogItemDto[] }> | null = null;

export function resetFullStudioCatalogCache(): void {
  cachedGraphsNodes = null;
  inflightLoad = null;
}

/**
 * 拉取全部学科（数学/物理/化学）主干图谱的完整叶子知识点并合并个人掌握度。
 * 优先走无截断的 /kp/graphs + /kp/nodes；如图谱接口不可用则按学科并发回退到 /student/kp/catalog。
 */
export async function loadFullStudioCatalog(
  masteryByNodeId?: ReadonlyMap<number, number>,
): Promise<FullStudioCatalogResult> {
  if (!cachedGraphsNodes) {
    if (!inflightLoad) {
      inflightLoad = (async () => {
        try {
          const gRes = await api.get('/kp/graphs');
          const primaryGraphs = pickPrimaryCurriculumGraphs(gRes.data);
          if (primaryGraphs.length > 0) {
            const perGraph = await Promise.all(
              primaryGraphs.map(async (g) => {
                const nRes = await api.get('/kp/nodes', { query: { graphId: g.id } });
                const leaves = filterLeafKpNodes(nRes.data);
                return {
                  subject: g.subject,
                  items: leaves.map((n) => kpNodeToCatalogItem(n, g.subject)),
                };
              }),
            );
            const items = perGraph.flatMap((x) => x.items);
            const subjects = perGraph.map((x) => x.subject);
            cachedGraphsNodes = { subjects, items };
            return cachedGraphsNodes;
          }
        } catch {
          // 降级回退至分学科 catalog 拉取
        }

        const perSubject = await Promise.all(
          SUBJECT_ORDER.map(async (subj) => {
            try {
              const r = await api.get('/student/kp/catalog', { query: { subject: subj, limit: 600 } });
              return r.data.items;
            } catch {
              return [] as StudentKpCatalogItemDto[];
            }
          }),
        );
        const flat = perSubject.flat();
        const subjects = [...new Set(flat.map((x) => x.subject))];
        cachedGraphsNodes = { subjects: subjects.length > 0 ? subjects : [...SUBJECT_ORDER], items: flat };
        return cachedGraphsNodes;
      })().finally(() => {
        inflightLoad = null;
      });
    }
    await inflightLoad;
  }

  const base = cachedGraphsNodes ?? { subjects: [...SUBJECT_ORDER], items: [] };
  const items = masteryByNodeId && masteryByNodeId.size > 0
    ? base.items.map((it) => {
        const m = masteryByNodeId.get(it.nodeId);
        return m != null ? { ...it, mastery: m } : it;
      })
    : base.items;

  return {
    subjects: base.subjects,
    total: items.length,
    items,
  };
}
