/**
 * 知识全景（/knowledge）
 * 融合「大纲目录视图」与「交互知识图谱视图」：
 * - 拉取 /kp/graphs、/kp/nodes、/kp/edges（含跨学科先修）、/student/kp/catalog（叠加掌握度与双模微课状态）及 232 交互动画目录
 * - 学科切换（数学 / 物理 / 化学）、图谱版本切换（默认优先标准课程主干图谱）、年级与章节筛选、实时关键词检索
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ApiError,
  type KpEdgeDto,
  type KpGraphDto,
  type KpNodeDto,
  type StudentKpCatalogItemDto,
} from '@jingyun/contracts';
import { Button, Card, EmptyState, Skeleton, Tag, TexText } from '@jingyun/ui';
import { api, errorMessage, fetchAnimCatalog } from '../../api';
import { matchAnimationsForNode, type AnimTemplateMeta } from '../../lib/animCatalog';
import { filterLeafKpNodes } from '../../lib/kpCatalog';
import { PageHead } from '../Shell';
import { KnowledgeGraphCanvas } from './KnowledgeGraphCanvas';
import {
  curriculumGraphsForSubject,
  formatGraphLabel,
  pickDefaultGraph,
  type GraphNodeInput,
} from './lib/graphLayout';

const DEFAULT_SUBJECTS = ['数学', '物理', '化学'];
const CHAPTER_PILL_COLLAPSE = 8;

type ViewMode = 'outline' | 'graph';

function masteryTone(mastery: number | null | undefined): 'green' | 'primary' | 'orange' | 'red' | 'gray' {
  if (mastery == null) return 'gray';
  if (mastery >= 80) return 'green';
  if (mastery >= 60) return 'primary';
  if (mastery >= 40) return 'orange';
  return 'red';
}

function formatStars(stars: number | null | undefined): string | null {
  if (!stars || stars <= 0) return null;
  const n = Math.min(5, Math.max(1, Math.round(stars)));
  return '★'.repeat(n);
}

interface EnrichedNode extends GraphNodeInput {
  prereqCount: number;
  dependentCount: number;
  freq?: string | null;
}

export function KnowledgeUniversePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialQuery = searchParams.get('q') ?? '';
  const initialSubject = searchParams.get('subject') ?? '数学';
  const initialView: ViewMode = searchParams.get('view') === 'graph' ? 'graph' : 'outline';

  const [viewMode, setViewMode] = useState<ViewMode>(initialView);
  const [subject, setSubject] = useState<string>(
    DEFAULT_SUBJECTS.includes(initialSubject) ? initialSubject : '数学',
  );
  const [graphs, setGraphs] = useState<KpGraphDto[]>([]);
  const [graphsReady, setGraphsReady] = useState(false);
  const [graphsFallbackOnly, setGraphsFallbackOnly] = useState(false);
  const [graphsError, setGraphsError] = useState<string | null>(null);
  const [graphsReload, setGraphsReload] = useState(0);

  const [activeGraphId, setActiveGraphId] = useState<number | null>(null);
  const [nodes, setNodes] = useState<KpNodeDto[]>([]);
  const [edges, setEdges] = useState<KpEdgeDto[]>([]);
  const [graphDataLoading, setGraphDataLoading] = useState(false);
  const [graphDataError, setGraphDataError] = useState<string | null>(null);
  const [edgesWarning, setEdgesWarning] = useState<string | null>(null);
  const [graphDataReload, setGraphDataReload] = useState(0);

  // 学生目录叠加层（双模微课标识 + 权限受限时兜底节点列表）与全量学习报告掌握度叠加层
  const [catalogItems, setCatalogItems] = useState<StudentKpCatalogItemDto[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [reportMasteryMap, setReportMasteryMap] = useState<Map<number, number>>(new Map());

  // 232 交互动画目录（用于显示每个知识点的匹配动画数）
  const [animTemplates, setAnimTemplates] = useState<AnimTemplateMeta[]>([]);

  // 筛选状态
  const [grade, setGrade] = useState('');
  const [chapter, setChapter] = useState('');
  const [keyword, setKeyword] = useState(initialQuery);
  const [showAllChapters, setShowAllChapters] = useState(false);
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});

  // 1. 拉取全部图谱列表（支持 403 时优雅降级为学生目录模式）
  useEffect(() => {
    let alive = true;
    setGraphsReady(false);
    setGraphsError(null);
    setGraphsFallbackOnly(false);

    api
      .get('/kp/graphs')
      .then((r) => {
        if (!alive) return;
        setGraphs(r.data);
        setGraphsReady(true);
      })
      .catch((e) => {
        if (!alive) return;
        if (e instanceof ApiError && e.httpStatus === 403) {
          // 仅学生目录可访问时降级为目录模式，但保留提示，不阻断阅读
          setGraphs([]);
          setGraphsFallbackOnly(true);
          setGraphsReady(true);
        } else {
          setGraphsError(errorMessage(e, '学科知识图谱加载失败，请重试'));
          setGraphsReady(true);
        }
      });

    return () => {
      alive = false;
    };
  }, [graphsReload]);

  // 2. 拉取 232 交互动画目录（静态同源资源，容错不阻塞主流程）
  useEffect(() => {
    let alive = true;
    fetchAnimCatalog()
      .then((c) => {
        if (alive) setAnimTemplates(c.templates);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  // 3. 拉取当前学科的 /student/kp/catalog（可选 hasPublishedLesson 徽标叠加 + 403 降级兜底）
  useEffect(() => {
    let alive = true;
    setCatalogLoading(true);
    setCatalogError(null);
    api
      .get('/student/kp/catalog', {
        query: { subject, limit: 600 },
      })
      .then((r) => {
        if (alive) setCatalogItems(r.data.items);
      })
      .catch((e) => {
        if (alive) setCatalogError(errorMessage(e, '学习掌握度目录加载失败'));
      })
      .finally(() => {
        if (alive) setCatalogLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [subject, graphsReload]);

  // 3b. 拉取 /student/report 叠加全学科全部叶子考点的实时掌握度（不受 catalog limit 截断）
  useEffect(() => {
    let alive = true;
    api
      .get('/student/report')
      .then((r) => {
        if (!alive) return;
        const map = new Map<number, number>();
        for (const m of r.data.mastery ?? []) {
          if (Number.isFinite(m.mastery)) map.set(m.nodeId, m.mastery);
        }
        setReportMasteryMap(map);
      })
      .catch(() => {
        // 掌握度叠加失败不阻断图谱主视图浏览
      });
    return () => {
      alive = false;
    };
  }, [graphsReload]);

  const availableSubjects = useMemo(() => {
    const out = [...DEFAULT_SUBJECTS];
    for (const g of graphs) {
      if (g.graphType === 'curriculum_knowledge' && g.subject && !out.includes(g.subject)) {
        out.push(g.subject);
      }
    }
    return out;
  }, [graphs]);

  const subjectGraphs = useMemo(
    () => curriculumGraphsForSubject(graphs, subject),
    [graphs, subject],
  );

  // 当图谱列表就绪或切换学科时，默认选中该学科的 kb53 主干图谱（回退首个课程图谱）
  useEffect(() => {
    if (!graphsReady || graphsFallbackOnly || graphs.length === 0) {
      setActiveGraphId(null);
      return;
    }
    const stillValid = subjectGraphs.some((g) => g.id === activeGraphId);
    if (!stillValid) {
      const def = pickDefaultGraph(graphs, subject);
      setActiveGraphId(def?.id ?? null);
    }
  }, [graphsReady, graphsFallbackOnly, graphs, subjectGraphs, subject, activeGraphId]);

  // 4. 拉取当前图谱的节点与先修/跨学科关系边
  useEffect(() => {
    if (activeGraphId == null) {
      setNodes([]);
      setEdges([]);
      setGraphDataLoading(false);
      setGraphDataError(null);
      setEdgesWarning(null);
      return;
    }
    let alive = true;
    setGraphDataLoading(true);
    setGraphDataError(null);
    setEdgesWarning(null);

    Promise.all([
      api.get('/kp/nodes', { query: { graphId: activeGraphId } }),
      api
        .get('/kp/edges', { query: { graphId: activeGraphId, includeCrossSubject: true } })
        .then((r) => ({ ok: true as const, data: r.data }))
        .catch((e) => ({ ok: false as const, msg: errorMessage(e, '关系边加载失败') })),
    ])
      .then(([nodesRes, edgesRes]) => {
        if (!alive) return;
        setNodes(nodesRes.data);
        if (edgesRes.ok) {
          setEdges(edgesRes.data);
        } else {
          setEdges([]);
          setEdgesWarning(edgesRes.msg);
        }
      })
      .catch((e) => {
        if (!alive) return;
        setGraphDataError(errorMessage(e, '知识点列表加载失败，请重试'));
      })
      .finally(() => {
        if (alive) setGraphDataLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [activeGraphId, graphDataReload]);

  // 目录叠加映射（nodeId → catalog item）
  const catalogById = useMemo(
    () => new Map(catalogItems.map((it) => [it.nodeId, it])),
    [catalogItems],
  );

  // 过滤空壳 L1 章 / L2 节容器节点，仅保留可学习的叶子知识点及对应关系边
  const leafNodes = useMemo(() => filterLeafKpNodes(nodes), [nodes]);
  const droppedContainerIds = useMemo(() => {
    if (leafNodes.length === nodes.length) return new Set<number>();
    const leafIdSet = new Set(leafNodes.map((n) => n.id));
    return new Set(nodes.filter((n) => !leafIdSet.has(n.id)).map((n) => n.id));
  }, [nodes, leafNodes]);
  const leafEdges = useMemo(
    () =>
      droppedContainerIds.size === 0
        ? edges
        : edges.filter((e) => !droppedContainerIds.has(e.fromNodeId) && !droppedContainerIds.has(e.toNodeId)),
    [edges, droppedContainerIds],
  );

  // 统计每个节点的先修数与后续延伸数
  const edgeCounts = useMemo(() => {
    const pre = new Map<number, number>();
    const dep = new Map<number, number>();
    for (const e of leafEdges) {
      if (e.relation !== 'prerequisite' || e.fromNodeId === e.toNodeId) continue;
      pre.set(e.toNodeId, (pre.get(e.toNodeId) ?? 0) + 1);
      dep.set(e.fromNodeId, (dep.get(e.fromNodeId) ?? 0) + 1);
    }
    return { pre, dep };
  }, [leafEdges]);

  // 同学科交互动画子集（加速匹配）
  const subjectAnimTemplates = useMemo(
    () => animTemplates.filter((t) => !t.subject || t.subject === subject),
    [animTemplates, subject],
  );

  // 统一合并后的基础节点列表（优先使用过滤后的叶子 /kp/nodes，权限降级时回退 /student/kp/catalog）
  const baseNodes: EnrichedNode[] = useMemo(() => {
    if (!graphsFallbackOnly && leafNodes.length > 0) {
      return leafNodes.map((n) => {
        const cat = catalogById.get(n.id);
        const reportMastery = reportMasteryMap.get(n.id);
        return {
          id: n.id,
          code: n.code,
          name: n.name,
          subject,
          chapter: n.chapter,
          section: n.section,
          grade: n.grade,
          summary: n.summary,
          stars: n.meta?.stars ?? cat?.stars ?? null,
          freq: n.meta?.freq ?? null,
          mastery: reportMastery ?? cat?.mastery ?? null,
          hasLesson: cat?.hasPublishedLesson ?? false,
          prereqCount: edgeCounts.pre.get(n.id) ?? 0,
          dependentCount: edgeCounts.dep.get(n.id) ?? 0,
        };
      });
    }
    if (graphsFallbackOnly) {
      return catalogItems.map((it) => {
        const reportMastery = reportMasteryMap.get(it.nodeId);
        return {
          id: it.nodeId,
          code: it.code,
          name: it.name,
          subject: it.subject,
          chapter: it.chapter,
          section: it.section,
          grade: it.grade,
          summary: null,
          stars: it.stars,
          freq: null,
          mastery: reportMastery ?? it.mastery,
          hasLesson: it.hasPublishedLesson,
          prereqCount: 0,
          dependentCount: 0,
        };
      });
    }
    return [];
  }, [graphsFallbackOnly, leafNodes, catalogItems, catalogById, reportMasteryMap, subject, edgeCounts]);

  // 年级与章节选项
  const grades = useMemo(
    () => [...new Set(baseNodes.map((n) => n.grade).filter((g): g is string => Boolean(g)))],
    [baseNodes],
  );

  const chapterSummaries = useMemo(() => {
    const pool = grade ? baseNodes.filter((n) => n.grade === grade) : baseNodes;
    const map = new Map<string, { chapter: string; grade: string | null; count: number }>();
    for (const n of pool) {
      const ch = n.chapter?.trim() || '核心专题';
      const prev = map.get(ch);
      if (prev) prev.count += 1;
      else map.set(ch, { chapter: ch, grade: n.grade ?? null, count: 1 });
    }
    return [...map.values()];
  }, [baseNodes, grade]);

  const displayedChapterPills = useMemo(() => {
    if (showAllChapters || chapterSummaries.length <= CHAPTER_PILL_COLLAPSE) {
      return chapterSummaries;
    }
    const head = chapterSummaries.slice(0, CHAPTER_PILL_COLLAPSE);
    if (chapter && !head.some((c) => c.chapter === chapter)) {
      const picked = chapterSummaries.find((c) => c.chapter === chapter);
      if (picked) head.push(picked);
    }
    return head;
  }, [chapterSummaries, showAllChapters, chapter]);

  // 应用年级 + 章节 + 关键词筛选
  const normalizedKw = keyword.trim().toLowerCase();
  const filteredNodes = useMemo(() => {
    return baseNodes.filter((n) => {
      if (grade && n.grade !== grade) return false;
      const ch = n.chapter?.trim() || '核心专题';
      if (chapter && ch !== chapter) return false;
      if (normalizedKw) {
        const hay = `${n.name} ${n.chapter ?? ''} ${n.section ?? ''} ${n.summary ?? ''}`.toLowerCase();
        if (!hay.includes(normalizedKw)) return false;
      }
      return true;
    });
  }, [baseNodes, grade, chapter, normalizedKw]);

  // 为当前筛选出的节点计算匹配交互动画数量（仅按当前视图集合计算，保持流畅）
  const animCountByNodeId = useMemo(() => {
    const map = new Map<number, number>();
    if (subjectAnimTemplates.length === 0) return map;
    for (const n of filteredNodes) {
      const hits = matchAnimationsForNode(
        subjectAnimTemplates,
        { subject: n.subject, name: n.name, chapter: n.chapter, section: n.section },
        6,
      );
      if (hits.length > 0) map.set(n.id, hits.length);
    }
    return map;
  }, [filteredNodes, subjectAnimTemplates]);

  // 为交互图谱画布注入动画数（覆盖全学科节点中即将入图的节点）
  const graphNodesWithAnims = useMemo(
    () =>
      baseNodes.map((n) => ({
        ...n,
        animCount: animCountByNodeId.get(n.id) ?? 0,
      })),
    [baseNodes, animCountByNodeId],
  );

  // 按章节分组（用于大纲目录视图）
  const groupedChapters = useMemo(() => {
    const map = new Map<string, EnrichedNode[]>();
    for (const n of filteredNodes) {
      const ch = n.chapter?.trim() || '核心专题';
      const arr = map.get(ch) ?? [];
      arr.push(n);
      map.set(ch, arr);
    }
    return [...map.entries()];
  }, [filteredNodes]);

  // 图谱视图聚焦策略：优先选中章节 -> 关键词命中集合 -> 若全学科节点过多则默认聚焦第一章防止面条图
  const graphFocus = useMemo(() => {
    if (normalizedKw) {
      return {
        focusChapter: null as string | null,
        focusNodeIds: new Set(filteredNodes.map((n) => n.id)),
        autoFocusedChapter: null as string | null,
      };
    }
    if (chapter) {
      return {
        focusChapter: chapter,
        focusNodeIds: grade ? new Set(filteredNodes.map((n) => n.id)) : undefined,
        autoFocusedChapter: null as string | null,
      };
    }
    if (filteredNodes.length > 26 && groupedChapters.length > 0) {
      const firstCh = groupedChapters[0]![0];
      return {
        focusChapter: firstCh,
        focusNodeIds: grade
          ? new Set(groupedChapters[0]![1].map((n) => n.id))
          : undefined,
        autoFocusedChapter: firstCh,
      };
    }
    return {
      focusChapter: null as string | null,
      focusNodeIds: grade ? new Set(filteredNodes.map((n) => n.id)) : undefined,
      autoFocusedChapter: null as string | null,
    };
  }, [normalizedKw, chapter, grade, filteredNodes, groupedChapters]);

  const autoExpandAll = groupedChapters.length <= 4 || Boolean(chapter) || Boolean(normalizedKw);
  const isChapterOpen = (ch: string, idx: number): boolean => {
    if (ch in expandedChapters) return expandedChapters[ch]!;
    if (autoExpandAll) return true;
    return idx === 0;
  };
  const toggleChapterOpen = (ch: string, idx: number) => {
    const cur = isChapterOpen(ch, idx);
    setExpandedChapters((prev) => ({ ...prev, [ch]: !cur }));
  };

  const handleSwitchSubject = (nextSubj: string) => {
    setSubject(nextSubj);
    setGrade('');
    setChapter('');
    setShowAllChapters(false);
    setExpandedChapters({});
  };

  const handleSwitchGraph = (nextId: number) => {
    setActiveGraphId(nextId);
    setGrade('');
    setChapter('');
    setShowAllChapters(false);
    setExpandedChapters({});
  };

  const isLoading =
    !graphsReady ||
    (!graphsFallbackOnly && activeGraphId != null && graphDataLoading) ||
    (graphsFallbackOnly && catalogLoading);

  const fatalError =
    graphsError ??
    graphDataError ??
    (graphsFallbackOnly && catalogError ? catalogError : null);

  const totalLessonCount = useMemo(
    () => filteredNodes.filter((n) => n.hasLesson).length,
    [filteredNodes],
  );

  return (
    <div className="mx-auto max-w-[1220px]">
      <PageHead
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span>知识全景</span>
            {!isLoading && !fatalError && (
              <>
                <Tag tone="primary">{filteredNodes.length} 个核心考点</Tag>
                {totalLessonCount > 0 && <Tag tone="violet">🎓 {totalLessonCount} 节双模微课</Tag>}
              </>
            )}
          </span>
        }
        sub="大纲目录与交互依赖图谱双视图自由切换，点击任一知识点直达精读、双模微课、交互动画与母题自测"
        actions={
          <div
            role="tablist"
            aria-label="知识全景视图切换"
            className="inline-flex rounded-pill border border-line bg-card p-1 shadow-card"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'outline'}
              onClick={() => setViewMode('outline')}
              className={`min-h-touch rounded-pill px-4 text-[13px] font-bold transition-all ${
                viewMode === 'outline'
                  ? 'bg-primary text-card shadow-btn-sm'
                  : 'text-ink-2 hover:text-ink'
              }`}
            >
              📚 大纲目录视图
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'graph'}
              onClick={() => setViewMode('graph')}
              className={`min-h-touch rounded-pill px-4 text-[13px] font-bold transition-all ${
                viewMode === 'graph'
                  ? 'bg-primary text-card shadow-btn-sm'
                  : 'text-ink-2 hover:text-ink'
              }`}
            >
              🕸 交互知识图谱视图
            </button>
          </div>
        }
      />

      {/* 学科 + 图谱版本 + 年级 + 章节 + 关键词筛选栏 */}
      <section className="mb-5 flex flex-col gap-3 rounded-lg border border-line bg-card p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* 学科标签 */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-10 shrink-0 text-xs font-semibold text-ink-3">学科</span>
            {availableSubjects.map((s) => {
              const active = subject === s;
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSwitchSubject(s)}
                  className={`min-h-touch rounded-pill border-[1.5px] px-4 text-[13px] font-bold transition-all ${
                    active
                      ? 'border-primary bg-primary text-card shadow-btn-sm'
                      : 'border-line bg-card text-ink-2 hover:border-ink-3'
                  }`}
                >
                  {s}
                </button>
              );
            })}

            {/* 图谱版本切换 */}
            {subjectGraphs.length > 0 && (
              <label className="ml-1 inline-flex items-center gap-1.5 text-xs text-ink-2">
                <span className="hidden font-semibold text-ink-3 sm:inline">图谱</span>
                <select
                  aria-label="选择学科知识图谱"
                  value={activeGraphId ?? ''}
                  onChange={(e) => handleSwitchGraph(Number(e.target.value))}
                  className="min-h-touch rounded-[10px] border-[1.5px] border-line bg-bg/60 px-3 text-xs font-semibold text-ink outline-none focus:border-primary"
                >
                  {subjectGraphs.map((g) => (
                    <option key={g.id} value={g.id}>
                      {formatGraphLabel(g)} ({g.nodeCount})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* 关键词搜索框 */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="筛选考点名、章节或要点…"
              aria-label="检索当前图谱知识点"
              className="min-h-touch w-56 rounded-[10px] border-[1.5px] border-line bg-bg/40 px-3 text-[13px] text-ink outline-none transition-all focus:border-primary focus:bg-card"
            />
            {keyword && (
              <Button className="min-h-touch !px-3" onClick={() => setKeyword('')}>
                清空
              </Button>
            )}
          </div>
        </div>

        {/* 年级筛选 */}
        {grades.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line/60 pt-3">
            <span className="w-10 shrink-0 text-xs font-semibold text-ink-3">年级</span>
            <button
              type="button"
              aria-pressed={grade === ''}
              onClick={() => {
                setGrade('');
                setChapter('');
              }}
              className={`min-h-touch rounded-pill border-[1.5px] px-3.5 text-xs font-semibold transition-all ${
                grade === ''
                  ? 'border-primary bg-primary text-card shadow-btn-sm'
                  : 'border-line bg-card text-ink-2 hover:border-ink-3'
              }`}
            >
              全部年级
            </button>
            {grades.map((g) => {
              const active = grade === g;
              return (
                <button
                  key={g}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setGrade(active ? '' : g);
                    setChapter('');
                  }}
                  className={`min-h-touch rounded-pill border-[1.5px] px-3.5 text-xs font-semibold transition-all ${
                    active
                      ? 'border-primary bg-primary text-card shadow-btn-sm'
                      : 'border-line bg-card text-ink-2 hover:border-ink-3'
                  }`}
                >
                  {g}
                </button>
              );
            })}
          </div>
        )}

        {/* 章节筛选 */}
        {chapterSummaries.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line/60 pt-3">
            <span className="w-10 shrink-0 text-xs font-semibold text-ink-3">章节</span>
            <button
              type="button"
              aria-pressed={chapter === ''}
              onClick={() => setChapter('')}
              className={`min-h-touch rounded-pill border-[1.5px] px-3.5 text-xs font-semibold transition-all ${
                chapter === ''
                  ? 'border-primary bg-primary text-card shadow-btn-sm'
                  : 'border-line bg-card text-ink-2 hover:border-ink-3'
              }`}
            >
              全部章节
            </button>
            {displayedChapterPills.map((c) => {
              const active = chapter === c.chapter;
              return (
                <button
                  key={c.chapter}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setChapter(active ? '' : c.chapter)}
                  className={`min-h-touch rounded-pill border-[1.5px] px-3.5 text-xs font-semibold transition-all ${
                    active
                      ? 'border-primary bg-primary text-card shadow-btn-sm'
                      : 'border-line bg-card text-ink-2 hover:border-ink-3'
                  }`}
                >
                  {c.chapter} ({c.count})
                </button>
              );
            })}
            {chapterSummaries.length > CHAPTER_PILL_COLLAPSE && (
              <button
                type="button"
                onClick={() => setShowAllChapters((v) => !v)}
                className="min-h-touch rounded-pill border border-dashed border-primary/50 bg-primary-soft/50 px-3.5 text-xs font-semibold text-primary hover:border-primary"
              >
                {showAllChapters ? '收起章节列表' : `展开全部 ${chapterSummaries.length} 章 ▾`}
              </button>
            )}
          </div>
        )}

        {(graphsFallbackOnly || edgesWarning) && (
          <div className="rounded-md border border-orange/30 bg-orange-soft/60 px-3.5 py-2 text-xs text-orange">
            {graphsFallbackOnly
              ? '当前模式已自动切换为学科目录视图；点击任意知识点进入超级学习台后仍可查看完整前置/后续关系。'
              : `提示：部分图谱先修连线暂未加载（${edgesWarning}），大纲目录可正常使用。`}
          </div>
        )}
      </section>

      {/* 主体内容区：错误 / 加载 / 空态 / 大纲视图 or 交互图谱视图 */}
      {fatalError ? (
        <Card>
          <EmptyState
            icon="⚠"
            text="知识全景加载失败"
            hint={fatalError}
            action={
              <Button
                variant="primary"
                className="min-h-touch"
                onClick={() => {
                  setGraphsReload((n) => n + 1);
                  setGraphDataReload((n) => n + 1);
                }}
              >
                重新加载
              </Button>
            }
          />
        </Card>
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-36" lines={3} />
          <Skeleton className="h-36" lines={3} />
          <Skeleton className="h-36" lines={3} />
          <Skeleton className="h-36" lines={3} />
        </div>
      ) : filteredNodes.length === 0 ? (
        <Card>
          <EmptyState
            icon="📚"
            text="未找到匹配的知识点"
            hint="可以切换其他学科、年级、章节或清空搜索关键词试试"
            action={
              grade || chapter || keyword ? (
                <Button
                  className="min-h-touch"
                  onClick={() => {
                    setGrade('');
                    setChapter('');
                    setKeyword('');
                  }}
                >
                  重置筛选条件
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : viewMode === 'graph' ? (
        <div className="flex flex-col gap-3">
          {graphFocus.autoFocusedChapter && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/30 bg-primary-soft/60 px-4 py-2.5 text-xs text-primary"
            >
              <span>
                当前已自动聚焦第一章 <b>「{graphFocus.autoFocusedChapter}」</b> 及其 1 跳前置/延伸关系，避免全学科数百节点重叠；点击上方任意章节可自由切换图谱视野。
              </span>
            </div>
          )}
          <KnowledgeGraphCanvas
            nodes={graphNodesWithAnims}
            edges={leafEdges}
            focusChapter={graphFocus.focusChapter}
            focusNodeIds={graphFocus.focusNodeIds}
            animTemplates={subjectAnimTemplates}
            onOpenNode={(id) => navigate(`/kp/${id}`)}
          />
        </div>
      ) : (
        /* 大纲目录视图（章节可折叠手风琴） */
        <div className="flex flex-col gap-4">
          {groupedChapters.map(([ch, list], idx) => {
            const open = isChapterOpen(ch, idx);
            const lessonCnt = list.filter((x) => x.hasLesson).length;
            const testedCnt = list.filter((x) => x.mastery != null).length;
            const animNodesCnt = list.filter((x) => (animCountByNodeId.get(x.id) ?? 0) > 0).length;

            return (
              <section
                key={ch}
                className="overflow-hidden rounded-lg border border-line bg-card shadow-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 bg-bg/45 px-4 py-3">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => toggleChapterOpen(ch, idx)}
                    className="min-h-touch flex min-w-0 flex-1 flex-wrap items-center gap-2.5 text-left"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary-soft text-xs font-extrabold text-primary">
                      {open ? '▾' : '▸'}
                    </span>
                    <h2 className="text-[15px] font-extrabold text-ink">{ch}</h2>
                    <Tag tone="gray">{list.length} 个考点</Tag>
                    {lessonCnt > 0 && <Tag tone="violet">🎓 {lessonCnt} 节微课</Tag>}
                    {animNodesCnt > 0 && <Tag tone="primary">🎬 {animNodesCnt} 节含动画</Tag>}
                    {testedCnt > 0 && (
                      <Tag tone="green">
                        已测 {testedCnt}/{list.length}
                      </Tag>
                    )}
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setChapter(ch);
                        setViewMode('graph');
                      }}
                      className="min-h-touch rounded-pill border border-primary/35 bg-primary-soft/60 px-3 text-xs font-semibold text-primary transition-colors hover:border-primary hover:bg-primary hover:text-card"
                    >
                      🕸 图谱查看本章
                    </button>
                  </div>
                </div>

                {open && (
                  <div className="grid grid-cols-1 gap-3.5 border-t border-line p-4 md:grid-cols-2">
                    {list.map((node) => {
                      const animCnt = animCountByNodeId.get(node.id) ?? 0;
                      const starsLabel = formatStars(node.stars);
                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => navigate(`/kp/${node.id}`)}
                          className="min-h-touch flex flex-col justify-between gap-3 rounded-lg border border-line bg-card p-4 text-left transition-all hover:border-primary hover:shadow-card"
                        >
                          <div className="flex w-full items-start justify-between gap-2.5">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {node.grade && <Tag tone="gray">{node.grade}</Tag>}
                                {node.section && (
                                  <span className="text-xs font-semibold text-ink-3">
                                    {node.section}
                                  </span>
                                )}
                                {starsLabel && (
                                  <span className="text-xs font-bold text-orange">
                                    {starsLabel}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1.5 text-[15px] font-extrabold text-ink">
                                {node.name}
                              </div>
                              {node.summary && (
                                <div className="mt-1 line-clamp-2 text-xs leading-5 text-ink-2">
                                  <TexText src={node.summary} />
                                </div>
                              )}
                            </div>

                            <Tag tone={masteryTone(node.mastery)} className="shrink-0 tabular-nums">
                              {node.mastery != null ? `掌握 ${node.mastery}%` : '待测评'}
                            </Tag>
                          </div>

                          <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {node.hasLesson && <Tag tone="violet">🎓 双模微课</Tag>}
                              {animCnt > 0 && <Tag tone="primary">🎬 {animCnt} 动画</Tag>}
                              {node.prereqCount > 0 && (
                                <Tag tone="orange">前置 {node.prereqCount}</Tag>
                              )}
                              {node.freq && <Tag tone="gray">{node.freq}</Tag>}
                            </div>
                            <span className="text-xs font-semibold text-primary">
                              进入超级学习台 ›
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
