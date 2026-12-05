/**
 * 交互知识图谱纯 SVG 画布 + 右侧节点详情抽屉
 * - 分层 DAG 布局来自 graphLayout.ts（聚焦章节 + 1 跳前置先修 + 1 跳后续依赖 + 跨学科先修）
 * - 支持缩放（+/- / 重置）、拖拽平移与滚轮浏览、点击节点高亮完整上游前置链与下游延伸链
 * - 严格遵守风格基线：零裸十六进制色值，所有 SVG 填充与描边均使用 design-tokens Tailwind 类名
 */
import type { MouseEvent as ReactMouseEvent } from 'react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { KpEdgeDto } from '@jingyun/contracts';
import { Button, EmptyState, ProgressBar, Tag, TexText } from '@jingyun/ui';
import { matchAnimationsForNode, type AnimTemplateMeta } from '../../lib/animCatalog';
import {
  computeChainHighlight,
  layoutKnowledgeGraph,
  type GraphNodeInput,
  type LayoutNode,
} from './lib/graphLayout';

export interface KnowledgeGraphCanvasProps {
  nodes: readonly GraphNodeInput[];
  edges: readonly KpEdgeDto[];
  focusChapter?: string | null;
  focusNodeIds?: ReadonlySet<number>;
  animTemplates?: readonly AnimTemplateMeta[];
  onOpenNode: (nodeId: number) => void;
}

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 1.6;
const ZOOM_STEP = 0.15;

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

function masteryDotFill(mastery: number | null | undefined): string {
  if (mastery == null) return 'fill-ink-3';
  if (mastery >= 80) return 'fill-green';
  if (mastery >= 60) return 'fill-primary';
  if (mastery >= 40) return 'fill-orange';
  return 'fill-red';
}

function masteryTagTone(mastery: number | null | undefined): 'green' | 'primary' | 'orange' | 'red' | 'gray' {
  if (mastery == null) return 'gray';
  if (mastery >= 80) return 'green';
  if (mastery >= 60) return 'primary';
  if (mastery >= 40) return 'orange';
  return 'red';
}

function roleLabel(role: LayoutNode['role']): string {
  switch (role) {
    case 'core':
      return '本章核心';
    case 'upstream':
      return '前置基础';
    case 'downstream':
      return '后续延伸';
    case 'cross_subject':
      return '跨学科先修';
  }
}

export function KnowledgeGraphCanvas({
  nodes,
  edges,
  focusChapter,
  focusNodeIds,
  animTemplates = [],
  onOpenNode,
}: KnowledgeGraphCanvasProps) {
  const navigate = useNavigate();
  const rawUid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const [zoom, setZoom] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [panning, setPanning] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const panOriginRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  const layout = useMemo(
    () =>
      layoutKnowledgeGraph({
        nodes,
        edges,
        focusChapter,
        focusNodeIds,
      }),
    [nodes, edges, focusChapter, focusNodeIds],
  );

  // 当切换学科/章节导致之前选中节点不在当前子图时，清空选中态
  useEffect(() => {
    if (selectedId != null && !layout.nodes.some((n) => n.id === selectedId)) {
      setSelectedId(null);
    }
  }, [layout.nodes, selectedId]);

  const layoutNodeById = useMemo(
    () => new Map(layout.nodes.map((n) => [n.id, n])),
    [layout.nodes],
  );

  const selectedNode = selectedId != null ? layoutNodeById.get(selectedId) ?? null : null;

  const highlight = useMemo(
    () => (selectedId != null ? computeChainHighlight(layout.edges, selectedId) : null),
    [layout.edges, selectedId],
  );

  // 选中节点的直接先修 / 后续关联（从完整 edges 中提取，便于侧栏查看全貌）
  const directLinks = useMemo(() => {
    if (!selectedNode) return { prereqs: [], dependents: [] };
    const prereqs: { id: number; name: string; subject: string; crossSubject: boolean; inCanvas: boolean }[] = [];
    const dependents: { id: number; name: string; subject: string; crossSubject: boolean; inCanvas: boolean }[] = [];
    const seenPre = new Set<number>();
    const seenDep = new Set<number>();

    for (const e of edges) {
      if (e.relation !== 'prerequisite') continue;
      if (e.toNodeId === selectedNode.id && !seenPre.has(e.fromNodeId)) {
        seenPre.add(e.fromNodeId);
        prereqs.push({
          id: e.fromNodeId,
          name: e.fromName,
          subject: e.fromSubject,
          crossSubject: e.crossSubject,
          inCanvas: layoutNodeById.has(e.fromNodeId),
        });
      } else if (e.fromNodeId === selectedNode.id && !seenDep.has(e.toNodeId)) {
        seenDep.add(e.toNodeId);
        dependents.push({
          id: e.toNodeId,
          name: e.toName,
          subject: e.toSubject,
          crossSubject: e.crossSubject,
          inCanvas: layoutNodeById.has(e.toNodeId),
        });
      }
    }
    return { prereqs, dependents };
  }, [edges, selectedNode, layoutNodeById]);

  const matchedAnims = useMemo(() => {
    if (!selectedNode || animTemplates.length === 0) return [];
    return matchAnimationsForNode(
      animTemplates,
      {
        subject: selectedNode.subject,
        name: selectedNode.name,
        chapter: selectedNode.chapter,
        section: selectedNode.section,
      },
      4,
    );
  }, [selectedNode, animTemplates]);

  const handleResetView = () => {
    setZoom(1);
    if (viewportRef.current) {
      viewportRef.current.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
    }
  };

  const handleMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    // 仅在点击空白画布背景时启用拖拽平移
    if ((e.target as HTMLElement).closest('[data-graph-node="true"]')) return;
    const el = viewportRef.current;
    if (!el) return;
    setPanning(true);
    panOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      left: el.scrollLeft,
      top: el.scrollTop,
    };
  };

  const handleMouseMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!panning || !panOriginRef.current || !viewportRef.current) return;
    const dx = e.clientX - panOriginRef.current.x;
    const dy = e.clientY - panOriginRef.current.y;
    viewportRef.current.scrollLeft = panOriginRef.current.left - dx;
    viewportRef.current.scrollTop = panOriginRef.current.top - dy;
  };

  const stopPan = () => {
    setPanning(false);
    panOriginRef.current = null;
  };

  if (layout.nodes.length === 0) {
    return (
      <div className="rounded-lg border border-line bg-card p-6 shadow-card">
        <EmptyState
          icon="🕸"
          text="当前筛选条件下暂无可展示的图谱节点"
          hint="请切换其他章节或清空搜索关键词后查看知识依赖关系"
        />
      </div>
    );
  }

  const scaledWidth = Math.round(layout.width * zoom);
  const scaledHeight = Math.round(layout.height * zoom);
  const markerDefault = `arrow-default-${rawUid}`;
  const markerOrange = `arrow-orange-${rawUid}`;
  const markerPrimary = `arrow-primary-${rawUid}`;
  const markerViolet = `arrow-violet-${rawUid}`;
  const dotPatternId = `grid-dots-${rawUid}`;

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
      {/* 左侧交互画布区 */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-line bg-card shadow-card">
        {/* 画布工具条 + 图例 */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line bg-bg/60 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-2">
            <span className="font-bold text-ink tabular-nums">
              {layout.nodes.length} 节点 · {layout.edges.length} 条关系
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-pill border border-primary bg-primary-soft" />
              核心 / 下游延伸
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-pill border border-orange bg-orange-soft" />
              前置基础
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-pill border border-dashed border-violet bg-violet-soft" />
              跨学科先修
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {selectedId != null && (
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-[8px] border border-line bg-card px-2.5 py-1 text-xs font-semibold text-ink-2 hover:border-primary hover:text-primary"
              >
                取消高亮
              </button>
            )}
            <div className="inline-flex items-center rounded-[8px] border border-line bg-card p-0.5 text-xs">
              <button
                type="button"
                aria-label="缩小画布"
                onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))}
                className="rounded-[6px] px-2.5 py-1 font-bold text-ink-2 hover:bg-bg hover:text-ink"
              >
                −
              </button>
              <span className="w-12 text-center font-semibold tabular-nums text-ink">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="放大画布"
                onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))}
                className="rounded-[6px] px-2.5 py-1 font-bold text-ink-2 hover:bg-bg hover:text-ink"
              >
                +
              </button>
              <button
                type="button"
                onClick={handleResetView}
                className="ml-0.5 rounded-[6px] border-l border-line px-2.5 py-1 font-semibold text-ink-2 hover:bg-bg hover:text-primary"
              >
                重置
              </button>
            </div>
          </div>
        </div>

        {layout.truncated && (
          <div className="border-b border-primary/25 bg-primary-soft/60 px-4 py-2 text-xs text-primary">
            当前范围共 {layout.totalCandidateCount} 个核心节点，为保持图谱清晰已先展示前{' '}
            {layout.nodes.filter((n) => n.role === 'core').length} 个核心节点及其 1 跳先修/延伸关系；选择上方具体章节可查看完整单章图谱。
          </div>
        )}

        {/* 可拖拽平移 + 滚动缩放 SVG 视口 */}
        <div
          ref={viewportRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={stopPan}
          onMouseLeave={stopPan}
          className={`relative h-[540px] w-full overflow-auto bg-bg/40 select-none ${
            panning ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          <svg
            width={scaledWidth}
            height={scaledHeight}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            role="img"
            aria-label="交互知识依赖图谱"
            className="block"
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedId(null);
            }}
          >
            <defs>
              <pattern id={dotPatternId} width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.1" className="fill-line" />
              </pattern>
              <marker
                id={markerDefault}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 10 5 L 0 8.5 z" className="fill-ink-3" />
              </marker>
              <marker
                id={markerOrange}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 10 5 L 0 8.5 z" className="fill-orange" />
              </marker>
              <marker
                id={markerPrimary}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 10 5 L 0 8.5 z" className="fill-primary" />
              </marker>
              <marker
                id={markerViolet}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="7"
                markerHeight="7"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 10 5 L 0 8.5 z" className="fill-violet" />
              </marker>
            </defs>

            <rect
              x="0"
              y="0"
              width={layout.width}
              height={layout.height}
              fill={`url(#${dotPatternId})`}
              onClick={() => setSelectedId(null)}
            />

            {/* 关系连线层 */}
            <g>
              {layout.edges.map((edge) => {
                const isUp = highlight?.upstreamEdgeIds.has(edge.id) ?? false;
                const isDown = highlight?.downstreamEdgeIds.has(edge.id) ?? false;
                const isRel = highlight?.relatedEdgeIds.has(edge.id) ?? false;
                const isHighlighted = isUp || isDown || isRel;
                const dimmed = highlight != null && !isHighlighted;

                let strokeCls = 'stroke-line';
                let markerEnd = edge.relation === 'prerequisite' ? `url(#${markerDefault})` : undefined;
                let strokeWidth = 1.6;

                if (isUp) {
                  strokeCls = edge.crossSubject ? 'stroke-violet' : 'stroke-orange';
                  markerEnd = `url(#${edge.crossSubject ? markerViolet : markerOrange})`;
                  strokeWidth = 2.4;
                } else if (isDown) {
                  strokeCls = edge.crossSubject ? 'stroke-violet' : 'stroke-primary';
                  markerEnd = `url(#${edge.crossSubject ? markerViolet : markerPrimary})`;
                  strokeWidth = 2.4;
                } else if (isRel) {
                  strokeCls = 'stroke-violet';
                  strokeWidth = 2;
                } else if (edge.crossSubject) {
                  strokeCls = 'stroke-violet/60';
                  markerEnd = edge.relation === 'prerequisite' ? `url(#${markerViolet})` : undefined;
                }

                const dash =
                  edge.relation === 'related'
                    ? '4 4'
                    : edge.crossSubject
                      ? '6 4'
                      : undefined;

                return (
                  <path
                    key={`${edge.relation}-${edge.id}`}
                    d={edge.path}
                    fill="none"
                    strokeWidth={strokeWidth}
                    strokeDasharray={dash}
                    markerEnd={markerEnd}
                    className={`transition-opacity ${strokeCls} ${dimmed ? 'opacity-25' : 'opacity-100'}`}
                  >
                    {edge.rationale && <title>{edge.rationale}</title>}
                  </path>
                );
              })}
            </g>

            {/* 知识点节点层 */}
            <g>
              {layout.nodes.map((node) => {
                const isSelected = selectedId === node.id;
                const isUp = highlight?.upstreamNodes.has(node.id) ?? false;
                const isDown = highlight?.downstreamNodes.has(node.id) ?? false;
                const isRel = highlight?.relatedNodes.has(node.id) ?? false;
                const inChain = isSelected || isUp || isDown || isRel;
                const dimmed = highlight != null && !inChain;

                let rectCls = 'fill-card stroke-line hover:stroke-primary';
                let strokeW = 1.5;
                let dash: string | undefined;

                if (isSelected) {
                  rectCls = 'fill-primary-soft stroke-primary';
                  strokeW = 2.6;
                } else if (isUp) {
                  rectCls = node.role === 'cross_subject'
                    ? 'fill-violet-soft stroke-violet'
                    : 'fill-orange-soft stroke-orange';
                  strokeW = 2.2;
                } else if (isDown) {
                  rectCls = 'fill-primary-soft stroke-primary';
                  strokeW = 2.2;
                } else if (isRel) {
                  rectCls = 'fill-violet-soft stroke-violet';
                  strokeW = 2;
                } else if (node.role === 'cross_subject') {
                  rectCls = 'fill-violet-soft/60 stroke-violet';
                  dash = '5 3';
                } else if (node.role === 'upstream') {
                  rectCls = 'fill-orange-soft/50 stroke-orange/60';
                } else if (node.role === 'downstream') {
                  rectCls = 'fill-primary-soft/45 stroke-primary/50';
                }

                const titleText = truncateLabel(node.name, 13);
                const subText = node.external
                  ? `跨科 · ${node.subject}`
                  : node.mastery != null
                    ? `掌握 ${node.mastery}%`
                    : node.section
                      ? truncateLabel(node.section, 14)
                      : roleLabel(node.role);

                return (
                  <g
                    key={node.id}
                    data-graph-node="true"
                    role="button"
                    tabIndex={0}
                    aria-label={`${node.name}（${roleLabel(node.role)}）`}
                    aria-pressed={isSelected}
                    transform={`translate(${node.x}, ${node.y})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedId((prev) => (prev === node.id ? null : node.id));
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onOpenNode(node.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedId(node.id);
                      }
                    }}
                    className={`cursor-pointer outline-none transition-opacity ${
                      dimmed ? 'opacity-35' : 'opacity-100'
                    }`}
                  >
                    <title>
                      {node.name}
                      {node.chapter ? ` · ${node.chapter}` : ''}
                      {node.mastery != null ? `（掌握 ${node.mastery}%）` : ''}
                    </title>
                    <rect
                      x={0}
                      y={0}
                      width={node.width}
                      height={node.height}
                      rx={12}
                      ry={12}
                      strokeWidth={strokeW}
                      strokeDasharray={dash}
                      className={rectCls}
                    />
                    {/* 顶部掌握度圆点 + 角色标签 + 资源小标识 */}
                    <circle cx={14} cy={17} r={4} className={masteryDotFill(node.mastery)} />
                    <text
                      x={24}
                      y={21}
                      className="fill-ink-3 text-[10.5px] font-semibold"
                    >
                      {node.role === 'cross_subject' ? `跨科·${node.subject}` : roleLabel(node.role)}
                    </text>

                    {(node.hasLesson || (node.animCount ?? 0) > 0) && (
                      <text
                        x={node.width - 12}
                        y={21}
                        textAnchor="end"
                        className="fill-violet text-[10.5px] font-bold"
                      >
                        {node.hasLesson ? '微课' : ''}
                        {node.hasLesson && (node.animCount ?? 0) > 0 ? '·' : ''}
                        {(node.animCount ?? 0) > 0 ? `${node.animCount}动` : ''}
                      </text>
                    )}

                    {/* 知识点主标题 */}
                    <text
                      x={12}
                      y={42}
                      className="fill-ink text-[13px] font-bold"
                    >
                      {titleText}
                    </text>

                    {/* 底部状态/节次 */}
                    <text
                      x={12}
                      y={59}
                      className={`text-[10.5px] font-medium ${
                        isSelected ? 'fill-primary' : 'fill-ink-2'
                      }`}
                    >
                      {subText}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      </div>

      {/* 右侧节点详情检查抽屉 */}
      <aside
        aria-label="图谱节点详情"
        className="flex w-full shrink-0 flex-col gap-3.5 rounded-lg border border-line bg-card p-4 shadow-card lg:w-[328px]"
      >
        {!selectedNode ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-primary-soft text-sm text-primary">
                🕸
              </span>
              <div>
                <div className="text-[14px] font-extrabold text-ink">交互图谱说明</div>
                <div className="text-[11.5px] text-ink-3">点击画布中任意节点查看知识链路</div>
              </div>
            </div>
            <p className="rounded-md bg-bg/70 p-3 text-xs leading-5 text-ink-2">
              点击节点后将高亮它的完整<b className="text-orange">上游前置基础链</b>与
              <b className="text-primary">下游延伸链</b>，双击节点或点击按钮可直达超级学习台。
            </p>
            <div>
              <div className="mb-2 text-xs font-bold text-ink-2">
                快速定位本章节点（{layout.nodes.filter((n) => n.role === 'core').length}）
              </div>
              <div className="flex max-h-[320px] flex-col gap-1.5 overflow-auto pr-1">
                {layout.nodes
                  .filter((n) => n.role === 'core')
                  .slice(0, 12)
                  .map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => setSelectedId(n.id)}
                      className="flex items-center justify-between gap-2 rounded-[9px] border border-line bg-card px-3 py-2 text-left text-xs transition-colors hover:border-primary hover:bg-primary-soft/50"
                    >
                      <span className="truncate font-semibold text-ink">{n.name}</span>
                      {n.mastery != null && (
                        <span className="shrink-0 tabular-nums text-[11px] font-bold text-ink-3">
                          {n.mastery}%
                        </span>
                      )}
                    </button>
                  ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                  <Tag tone="primary">{selectedNode.subject}</Tag>
                  <Tag tone={selectedNode.role === 'cross_subject' ? 'violet' : 'gray'}>
                    {roleLabel(selectedNode.role)}
                  </Tag>
                  {selectedNode.grade && <Tag tone="gray">{selectedNode.grade}</Tag>}
                </div>
                <h3 className="text-[16px] font-extrabold leading-snug text-ink">
                  {selectedNode.name}
                </h3>
                {selectedNode.chapter && (
                  <div className="mt-1 text-xs text-ink-3">
                    {selectedNode.chapter}
                    {selectedNode.section ? ` · ${selectedNode.section}` : ''}
                  </div>
                )}
              </div>
              <button
                type="button"
                aria-label="关闭节点详情"
                onClick={() => setSelectedId(null)}
                className="rounded-md px-2 py-1 text-xs font-semibold text-ink-3 hover:bg-bg hover:text-ink"
              >
                ✕
              </button>
            </div>

            {/* 掌握度与资源徽标 */}
            <div className="rounded-md border border-line bg-bg/50 p-3">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-2">当前掌握度</span>
                <Tag tone={masteryTagTone(selectedNode.mastery)}>
                  {selectedNode.mastery != null ? `${selectedNode.mastery}%` : '暂未测评'}
                </Tag>
              </div>
              {selectedNode.mastery != null && <ProgressBar value={selectedNode.mastery} />}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selectedNode.hasLesson && <Tag tone="violet">🎓 含双模微课</Tag>}
                {matchedAnims.length > 0 && (
                  <Tag tone="primary">🎬 {matchedAnims.length} 个相关动画</Tag>
                )}
              </div>
            </div>

            {selectedNode.summary && (
              <div className="rounded-md bg-bg/50 p-3 text-xs leading-5 text-ink-2">
                <TexText src={selectedNode.summary} />
              </div>
            )}

            {/* 前置基础胶囊 */}
            <div>
              <div className="mb-1.5 text-xs font-bold text-ink-2">
                前置基础（{directLinks.prereqs.length}）
              </div>
              {directLinks.prereqs.length === 0 ? (
                <div className="text-xs text-ink-3">该节点为当前脉络起始基础点</div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {directLinks.prereqs.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => (p.inCanvas ? setSelectedId(p.id) : onOpenNode(p.id))}
                      className={`inline-flex items-center gap-1 rounded-pill border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        p.crossSubject
                          ? 'border-violet/40 bg-violet-soft/60 text-violet hover:border-violet'
                          : 'border-orange/40 bg-orange-soft/60 text-orange hover:border-orange'
                      }`}
                    >
                      <span>← {p.name}</span>
                      {p.crossSubject && <span>({p.subject})</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 后续延伸胶囊 */}
            <div>
              <div className="mb-1.5 text-xs font-bold text-ink-2">
                后续延伸（{directLinks.dependents.length}）
              </div>
              {directLinks.dependents.length === 0 ? (
                <div className="text-xs text-ink-3">暂无后续衍生节点</div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {directLinks.dependents.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => (d.inCanvas ? setSelectedId(d.id) : onOpenNode(d.id))}
                      className="inline-flex items-center gap-1 rounded-pill border border-primary/35 bg-primary-soft/60 px-2.5 py-1 text-xs font-semibold text-primary transition-colors hover:border-primary"
                    >
                      <span>{d.name} →</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 匹配交互动画 */}
            {matchedAnims.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs font-bold text-ink-2">关联交互动画</div>
                <div className="flex flex-col gap-1.5">
                  {matchedAnims.map((m) => (
                    <button
                      key={m.template.id}
                      type="button"
                      onClick={() => navigate(`/animations?t=${encodeURIComponent(m.template.id)}`)}
                      className="flex items-center justify-between gap-2 rounded-[9px] border border-line bg-bg/50 px-3 py-2 text-left text-xs transition-colors hover:border-violet hover:bg-violet-soft/40"
                    >
                      <span className="truncate font-semibold text-ink">🎬 {m.template.title}</span>
                      <span className="shrink-0 text-[11px] font-semibold text-violet">播放 ›</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <Button
              variant="primary"
              block
              className="min-h-touch mt-1"
              onClick={() => onOpenNode(selectedNode.id)}
            >
              进入超级学习台 →
            </Button>
          </>
        )}
      </aside>
    </div>
  );
}
