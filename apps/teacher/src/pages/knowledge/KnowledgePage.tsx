/**
 * 知识点内容库(C3 #5,核心)
 *
 * 左:教材知识点树(/kp/graphs + /kp/nodes,显示 content 教材正文)。
 * 右:选中知识点 → 维护其「内容包」(GET/PUT /knowledge/content-packs/{kpNodeId}):
 *      挂讲解课件(resource)/ 随堂练卷(practice paper)/ 小结模板(summaryConfig)。
 * 这份内容包被编排页复用:某讲选知识点单元的 kpNode 后,自动按内容包预填讲解/练/小结(可覆盖)。
 * 资源选择可按 kpNode 过滤(ResourceDto.kpNodeId)。
 */
import { useEffect, useMemo, useState } from 'react';
import type { KpContentPackDto, KpEdgeDto, KpGraphDto, KpNodeDto, PaperDto, ResourceDto } from '@jingyun/contracts';
import { Button, Card, EmptyState, Modal, Skeleton, Tag, TexText, useToast } from '@jingyun/ui';
import { api } from '../../api';
import { HandoutExportModal } from '../../components/HandoutExportModal';
import { PageHead } from '../Shell';
import { collectPaperPages, paperQuestions } from '../paper/lib/paperLibrary';
import { collectResourcePages } from '../resources/lib/resource';
import { KpDualLessonPanel } from './components/KpDualLessonPanel';
import {
  curriculumGraphsForSubject, curriculumSubjects, defaultKnowledgeSubject, filterNodesByKeyword,
  graphOptionLabel, isKb53Graph, partitionNodeEdges, pickKnowledgeGraph, type KpTrack, type NodeEdgeLink,
} from './lib/knowledge';

const LINK_CLS = 'text-[13px] font-semibold text-primary hover:underline';

/** 小结模板:个性化巩固题量区间(与编排页 summary.config 同形) */
interface SummaryTpl { min: number; max: number }
function tplFromConfig(config: Record<string, unknown>): SummaryTpl {
  const pc = (config?.personal_consolidation ?? {}) as { min?: unknown; max?: unknown };
  return { min: typeof pc.min === 'number' ? pc.min : 2, max: typeof pc.max === 'number' ? pc.max : 4 };
}
function configFromTpl(t: SummaryTpl): Record<string, unknown> {
  return { personal_consolidation: { min: t.min, max: t.max } };
}

function EdgePillRow({
  label, items, nodeIdSet, onJump,
}: {
  label: string;
  items: NodeEdgeLink[];
  nodeIdSet: ReadonlySet<number>;
  onJump: (nodeId: number) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap items-start gap-2">
      <span className="mt-1 w-24 shrink-0 text-[12px] font-semibold text-ink-2">{label}</span>
      <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
        {items.map((item) => {
          const canJump = !item.crossSubject && nodeIdSet.has(item.peerId);
          const content = (
            <>
              {item.crossSubject && (
                <span className="rounded-pill bg-violet-soft px-1.5 py-px text-[10.5px] font-bold text-violet">
                  跨科·{item.peerSubject}
                </span>
              )}
              <span className="truncate">{item.peerName}</span>
            </>
          );
          if (canJump) {
            return (
              <button
                key={item.edgeId}
                type="button"
                onClick={() => onJump(item.peerId)}
                title={item.rationale ?? '点击跳转到该知识点'}
                className="inline-flex items-center gap-1.5 rounded-pill border border-line bg-bg px-2.5 py-1 text-[12px] font-medium text-ink transition-colors hover:border-primary hover:bg-primary-soft hover:text-primary"
              >
                {content}
              </button>
            );
          }
          return (
            <span
              key={item.edgeId}
              title={item.rationale ?? undefined}
              className="inline-flex items-center gap-1.5 rounded-pill border border-violet bg-card px-2.5 py-1 text-[12px] font-medium text-ink-2"
            >
              {content}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function KnowledgePage() {
  const { toast } = useToast();
  const [graphs, setGraphs] = useState<KpGraphDto[]>([]);
  /** 学科切换(走查 A-1):有教材图谱的学科;默认教师在带课程的学科 */
  const [subject, setSubject] = useState<string>('');
  /** 轨道切换(2026-09-19 双轨):教材同步(v2)/ 中考冲刺(zk53) */
  const [track, setTrack] = useState<KpTrack>('textbook');
  /** 当前激活的图谱 id(默认优先选中《53》统一主干图谱,允许切换到旧版图谱) */
  const [activeGraphId, setActiveGraphId] = useState<number | null>(null);
  const [nodes, setNodes] = useState<KpNodeDto[]>([]);
  const [edges, setEdges] = useState<KpEdgeDto[]>([]);
  const [edgesError, setEdgesError] = useState(false);
  const [edgesReload, setEdgesReload] = useState(0);
  const [treeError, setTreeError] = useState(false);
  const [treeReload, setTreeReload] = useState(0);
  const [packed, setPacked] = useState<Set<number>>(new Set()); // 已维护内容包的 kpNodeId
  const [resources, setResources] = useState<ResourceDto[]>([]);
  const [papers, setPapers] = useState<PaperDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [keyword, setKeyword] = useState('');

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showQuickAnswer, setShowQuickAnswer] = useState(false);
  const [pack, setPack] = useState<KpContentPackDto | null>(null);
  const [tpl, setTpl] = useState<SummaryTpl>({ min: 2, max: 4 });
  const [packLoading, setPackLoading] = useState(false);
  /** 内容包拉取失败:此前 pack 留在 null,右侧骨架屏永远不消失 */
  const [packError, setPackError] = useState(false);
  const [packReload, setPackReload] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  /** 挂载弹窗:讲解课件 / 随堂练卷 */
  const [mount, setMount] = useState<'lecture' | 'practice' | null>(null);
  const [handoutOpen, setHandoutOpen] = useState(false);

  const resourceById = useMemo(() => new Map(resources.map((r) => [r.id, r])), [resources]);
  const paperById = useMemo(() => new Map(papers.map((p) => [p.id, p])), [papers]);
  const nodeIdSet = useMemo(() => new Set(nodes.map((n) => n.id)), [nodes]);
  const selectedNode = useMemo(() => nodes.find((n) => n.id === selectedId) ?? null, [nodes, selectedId]);
  const activeGraph = useMemo(() => graphs.find((g) => g.id === activeGraphId) ?? null, [graphs, activeGraphId]);
  const subjectGraphs = useMemo(() => curriculumGraphsForSubject(graphs, subject), [graphs, subject]);
  const nodeEdges = useMemo(
    () => (selectedNode ? partitionNodeEdges(edges, selectedNode.id) : { prerequisites: [], dependents: [], related: [] }),
    [edges, selectedNode],
  );

  // 初始:图谱 + 教师课程(定默认学科与默认《53》图谱);次要数据(资源 / 卷)各自容错
  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([api.get('/kp/graphs'), api.get('/teacher/courses').catch(() => ({ data: [] as { subject: string }[] }))])
      .then(([g, c]) => {
        if (!alive) return;
        setGraphs(g.data);
        const initSubj = defaultKnowledgeSubject(g.data, c.data);
        setSubject(initSubj);
        const initGraph = pickKnowledgeGraph(g.data, initSubj, 'textbook');
        setActiveGraphId(initGraph?.id ?? null);
        if (!g.data.length || !initGraph) setLoading(false); // 一张图谱都没有:直接进空态,不留骨架
      })
      .catch(() => { if (alive) { setTreeError(true); setLoading(false); } });
    collectResourcePages((page, size) => api.get('/resources', { query: { page, size } }).then((r) => r.data))
      .then((items) => { if (alive) setResources(items); })
      .catch(() => undefined);
    collectPaperPages((page, size) => api.get('/papers', { query: { page, size } }).then((r) => r.data))
      .then((items) => { if (alive) setPapers(items); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const switchGraph = (nextGraphId: number | null) => {
    setEdges([]);
    setEdgesError(false);
    setActiveGraphId(nextGraphId);
  };

  const onSubjectChange = (nextSubj: string) => {
    setSubject(nextSubj);
    const nextGraph = pickKnowledgeGraph(graphs, nextSubj, track);
    switchGraph(nextGraph?.id ?? null);
  };

  const onTrackChange = (nextTrack: KpTrack) => {
    setTrack(nextTrack);
    const nextGraph = pickKnowledgeGraph(graphs, subject, nextTrack);
    switchGraph(nextGraph?.id ?? null);
  };

  // 激活图谱 → 节点树(主数据)+ 已建包标记
  useEffect(() => {
    if (activeGraphId == null) { setNodes([]); setEdges([]); setEdgesError(false); return; }
    let alive = true;
    setLoading(true);
    setTreeError(false);
    setEdges([]);
    setEdgesError(false);
    api.get('/kp/nodes', { query: { graphId: activeGraphId } })
      .then((n) => {
        if (!alive) return;
        setNodes(n.data);
        setSelectedId(n.data[0]?.id ?? null);
        setKeyword('');
        setLoading(false);
      })
      .catch(() => { if (alive) { setTreeError(true); setLoading(false); } });
    api.get('/knowledge/content-packs', { query: { graphId: activeGraphId } })
      .then((r) => { if (alive) setPacked(new Set(r.data.map((x) => x.kpNodeId))); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [activeGraphId, treeReload]);

  // 先修与关联边独立拉取:切换图谱立即清空旧边,加载失败显示可重试提示而非静默吞错
  useEffect(() => {
    setEdges([]);
    setEdgesError(false);
    if (activeGraphId == null) return;
    let alive = true;
    api.get('/kp/edges', { query: { graphId: activeGraphId, includeCrossSubject: true } })
      .then((r) => {
        if (alive) {
          setEdges(r.data);
          setEdgesError(false);
        }
      })
      .catch(() => {
        if (alive) {
          setEdges([]);
          setEdgesError(true);
        }
      });
    return () => { alive = false; };
  }, [activeGraphId, treeReload, edgesReload]);

  // 选中知识点 → 重置自测展开态 & 拉内容包
  useEffect(() => {
    setShowQuickAnswer(false);
    if (selectedId == null) { setPack(null); return; }
    let alive = true;
    setPackLoading(true);
    setPackError(false);
    setDirty(false);
    api.get('/knowledge/content-packs/{kpNodeId}', { params: { kpNodeId: selectedId } })
      .then((r) => {
        if (!alive) return;
        const p = r.data;
        setPack(p);
        setTpl(tplFromConfig(p.summaryConfig));
      })
      .catch(() => { if (alive) { setPack(null); setPackError(true); } })
      .finally(() => { if (alive) setPackLoading(false); });
    return () => { alive = false; };
  }, [selectedId, packReload]);

  const patchPack = (patch: Partial<KpContentPackDto>) => { setPack((p) => (p ? { ...p, ...patch } : p)); setDirty(true); };
  const patchTpl = (patch: Partial<SummaryTpl>) => { setTpl((t) => ({ ...t, ...patch })); setDirty(true); };

  const save = async () => {
    if (!pack || selectedId == null) return;
    setBusy(true);
    try {
      await api.put('/knowledge/content-packs/{kpNodeId}', {
        params: { kpNodeId: selectedId },
        body: {
          lectureResourceId: pack.lectureResourceId,
          practicePaperId: pack.practicePaperId,
          summaryConfig: configFromTpl(tpl),
        },
      });
      // 回读以拿到只读名;标记该知识点已维护
      const r = await api.get('/knowledge/content-packs/{kpNodeId}', { params: { kpNodeId: selectedId } });
      const fresh = r.data;
      setPack(fresh);
      setTpl(tplFromConfig(fresh.summaryConfig));
      setPacked((prev) => new Set(prev).add(selectedId));
      setDirty(false);
      toast('内容包已保存,编排时可自动复用到该知识点单元');
    } catch (e) {
      toast(e instanceof Error ? e.message : '保存失败');
    } finally {
      setBusy(false);
    }
  };

  // 挂载弹窗候选(讲解=资源,按当前知识点置顶;随堂练=practice 卷)
  const mountItems: { id: number; name: string; meta: string }[] =
    mount === 'lecture'
      ? (selectedId == null ? resources : [...resources.filter((r) => r.kpNodeId === selectedId), ...resources.filter((r) => r.kpNodeId !== selectedId)])
          .map((r) => ({ id: r.id, name: r.name, meta: r.kpNodeId === selectedId ? `${r.type} · 本知识点` : r.type }))
      : mount === 'practice'
        ? papers.filter((p) => p.type === 'practice').map((p) => ({ id: p.id, name: p.name, meta: `${paperQuestions(p).length} 题 · ${p.totalScore} 分` }))
        : [];

  if (loading) {
    return (
      <div>
        <Skeleton className="mb-5 h-9 w-2/3" />
        <div className="grid gap-4" style={{ gridTemplateColumns: '320px minmax(0,1fr)' }}>
          <Skeleton lines={6} className="h-80 w-full" />
          <Skeleton lines={5} className="h-80 w-full" />
        </div>
      </div>
    );
  }

  const filtered = filterNodesByKeyword(nodes, keyword);
  const subjects = curriculumSubjects(graphs);

  return (
    <div>
      <PageHead
        title="知识点内容库"
        sub="按教材知识点沉淀可复用内容:讲解课件 / 随堂练卷 / 小结模板。编排课堂选该知识点时自动预填(可覆盖)"
        actions={(
          <div className="flex flex-wrap items-center gap-3">
            <div role="tablist" aria-label="知识点轨道" className="flex rounded-[10px] border-[1.5px] border-line bg-card p-[2px]">
              {(['textbook', 'exam'] as const).map((t) => (
                <button
                  key={t} type="button" role="tab" aria-selected={track === t}
                  onClick={() => onTrackChange(t)}
                  className={`rounded-[8px] px-3 py-[5px] text-[12.5px] font-semibold transition-colors ${
                    track === t ? 'bg-primary text-card' : 'text-ink-2 hover:text-ink'
                  }`}
                >
                  {t === 'textbook' ? '教材同步' : '中考冲刺'}
                </button>
              ))}
            </div>
            {subjectGraphs.length > 0 && (
              <label className="flex items-center gap-2 text-[12.5px] font-semibold text-ink-2">
                图谱
                <select
                  value={activeGraphId ?? ''}
                  onChange={(e) => switchGraph(Number(e.target.value))}
                  aria-label="知识图谱版本"
                  className="rounded-[10px] border-[1.5px] border-line bg-card px-3 py-[7px] text-[13px] font-medium text-ink outline-none focus:border-primary"
                >
                  {subjectGraphs.map((g) => (
                    <option key={g.id} value={g.id}>{graphOptionLabel(g)}</option>
                  ))}
                </select>
              </label>
            )}
            {subjects.length > 1 && (
              <label className="flex items-center gap-2 text-[12.5px] font-semibold text-ink-2">
                学科
                <select
                  value={subject}
                  onChange={(e) => onSubjectChange(e.target.value)}
                  aria-label="学科(切换教材知识图谱)"
                  className="rounded-[10px] border-[1.5px] border-line bg-card px-3 py-[7px] text-[13px] font-medium text-ink outline-none focus:border-primary"
                >
                  {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
            )}
          </div>
        )}
      />

      <div className="grid items-start gap-4" style={{ gridTemplateColumns: '320px minmax(0,1fr)' }}>
        {/* 左:知识点树 */}
        <div className="rounded-lg border border-line bg-card shadow-card">
          <div className="border-b border-line p-3">
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜索知识点名称"
              aria-label="搜索知识点"
              className="w-full rounded-[10px] border-[1.5px] border-line px-3 py-2 text-[13px] outline-none focus:border-primary"
            />
          </div>
          {treeError ? (
            <EmptyState icon="⚠" text="知识点加载失败" hint="可能是网络波动,请重试" action={<Button variant="primary" onClick={() => setTreeReload((n) => n + 1)}>重新加载</Button>} />
          ) : nodes.length === 0 ? (
            <EmptyState icon="▦" text={subject ? `「${subject}」暂无${track === 'exam' ? '中考' : '教材'}知识图谱` : '暂无知识点'} hint="请联系管理员导入该学科的知识图谱" />
          ) : filtered.length === 0 ? (
            <EmptyState icon="◌" text={`没有匹配「${keyword.trim()}」的知识点`} hint={`当前是「${subject}」图谱;换个关键词,或切换学科再搜`} />
          ) : (
            <div className="flex max-h-[70vh] flex-col overflow-auto p-2">
              {filtered.map((n) => {
                const active = n.id === selectedId;
                return (
                  <button
                    key={n.id} type="button"
                    onClick={() => setSelectedId(n.id)}
                    className={`flex flex-col gap-0.5 rounded-md border-[1.5px] px-3 py-2 text-left transition-colors ${
                      active ? 'border-primary bg-primary-soft' : 'border-transparent hover:bg-bg'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className={`text-[13.5px] font-semibold ${active ? 'text-primary' : 'text-ink'}`}>{n.name}</span>
                      {n.meta?.stars != null && n.meta.stars > 0 && (
                        <span className="shrink-0 text-[11px] font-bold text-orange" aria-label={`重要度 ${n.meta.stars} 星`}>
                          {'★'.repeat(n.meta.stars)}
                        </span>
                      )}
                      {n.category && n.category !== '知识点' && <Tag tone="orange">{n.category}</Tag>}
                      {packed.has(n.id) && <Tag tone="green">已建包</Tag>}
                    </div>
                    {n.chapter && <span className="text-[11.5px] text-ink-3">{n.chapter}{n.section ? ` · ${n.section}` : ''}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 右:详情 + 内容包维护 */}
        {selectedNode == null ? (
          <div className="rounded-lg border border-line bg-card shadow-card">
            <EmptyState icon="📘" text="从左侧选择一个知识点" hint="维护它的讲解 / 随堂练 / 小结内容包" />
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            {/* 教材正文 + 考情徽章 */}
            <Card
              title={(
                <span className="inline-flex flex-wrap items-center gap-2">
                  📘 <TexText src={selectedNode.name} />
                  {activeGraph && isKb53Graph(activeGraph) && <Tag tone="primary">《53知识清单》统一主干</Tag>}
                  {selectedNode.meta?.stars != null && selectedNode.meta.stars > 0 && (
                    <Tag tone="orange">
                      {'★'.repeat(selectedNode.meta.stars)}
                      {'☆'.repeat(Math.max(0, 5 - selectedNode.meta.stars))}
                    </Tag>
                  )}
                  {selectedNode.meta?.freq && <Tag tone="violet">{selectedNode.meta.freq}</Tag>}
                  {selectedNode.meta?.pedagogicalKind && <Tag tone="gray">{selectedNode.meta.pedagogicalKind}</Tag>}
                  {dirty && <Tag tone="orange">未保存</Tag>}
                </span>
              )}
              extra={(
                <div className="flex flex-wrap items-center gap-2">
                  {(selectedNode.level == null || selectedNode.level >= 3) && (
                    <Button variant="secondary" onClick={() => setHandoutOpen(true)}>
                      🖨 导出纸质讲义 PDF
                    </Button>
                  )}
                  <Button variant="primary" onClick={save} disabled={busy || !dirty || packLoading}>保存内容包</Button>
                </div>
              )}
            >
              {(selectedNode.meta?.tags?.length || selectedNode.meta?.bookPages?.length || selectedNode.meta?.pedagogicalNote) && (
                <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-2">
                  {selectedNode.meta.tags?.map((t) => <Tag key={t} tone="gray">{t}</Tag>)}
                  {selectedNode.meta.bookPages?.length ? (
                    <span className="text-ink-3">原书页码:P{selectedNode.meta.bookPages.join(', P')}</span>
                  ) : null}
                  {selectedNode.meta.pedagogicalNote && (
                    <span className="text-ink-2">· <TexText src={selectedNode.meta.pedagogicalNote} /></span>
                  )}
                </div>
              )}
              <div className="text-[13.5px] leading-[1.9] text-ink-2">
                {selectedNode.content
                  ? <TexText src={selectedNode.content} />
                  : <span className="text-ink-3">该知识点暂无教材正文(content)</span>}
              </div>
            </Card>

            {/* 《53》分层精讲元信息 cards */}
            {selectedNode.meta?.aiIntuition && (
              <Card title="💡 直观导读">
                <div className="rounded-md bg-primary-soft px-3.5 py-2.5 text-[13.5px] leading-[1.85] text-ink">
                  <TexText src={selectedNode.meta.aiIntuition} />
                </div>
              </Card>
            )}

            {selectedNode.meta?.imageSummary && (
              <Card title="🖼 图示精要">
                <div className="rounded-md border border-line bg-bg px-3.5 py-2.5 text-[13.5px] leading-[1.85] text-ink-2">
                  <TexText src={selectedNode.meta.imageSummary} />
                </div>
              </Card>
            )}

            {selectedNode.meta?.quickCheck && (
              <Card
                title="⚡ 一句话自测"
                extra={(
                  <button
                    type="button"
                    onClick={() => setShowQuickAnswer((v) => !v)}
                    className={LINK_CLS}
                  >
                    {showQuickAnswer ? '收起答案' : '查看答案'}
                  </button>
                )}
              >
                <div className="text-[13.5px] leading-[1.85] text-ink">
                  <TexText src={selectedNode.meta.quickCheck.q} />
                </div>
                {showQuickAnswer && (
                  <div className="mt-3 rounded-md border border-green bg-green-soft px-3.5 py-2.5 text-[13px] leading-[1.8] text-ink">
                    <span className="mr-1.5 font-bold text-green">参考答案:</span>
                    <TexText src={selectedNode.meta.quickCheck.a} />
                  </div>
                )}
              </Card>
            )}

            {selectedNode.meta?.sides && selectedNode.meta.sides.length > 0 && (
              <Card title="📌 易错与拓展侧栏">
                <div className="flex flex-col gap-2.5">
                  {selectedNode.meta.sides.map((side, idx) => (
                    <div key={`${side.kind}-${side.no ?? idx}`} className="rounded-md border border-line bg-bg px-3.5 py-2.5">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <Tag tone={side.kind.includes('易错') || side.kind.includes('误区') ? 'orange' : 'violet'}>
                          {side.kind}
                        </Tag>
                        {side.title && <b className="text-[13px] text-ink">{side.title}</b>}
                      </div>
                      <div className="text-[13px] leading-[1.8] text-ink-2">
                        <TexText src={side.body} />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* 先修与关联关系(来自 GET /kp/edges;加载失败时提供重试而非静默吞错) */}
            {edgesError ? (
              <Card title="🔗 知识脉络与先修关系">
                <div
                  role="alert"
                  data-testid="kp-edges-error"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-orange bg-orange-soft px-3.5 py-2.5 text-[13px] text-ink"
                >
                  <span>知识脉络与先修关系加载失败，请重试连接。</span>
                  <Button variant="secondary" onClick={() => setEdgesReload((n) => n + 1)}>
                    重试加载脉络
                  </Button>
                </div>
              </Card>
            ) : (nodeEdges.prerequisites.length > 0 || nodeEdges.dependents.length > 0 || nodeEdges.related.length > 0) ? (
              <Card title="🔗 知识脉络与先修关系">
                <div className="flex flex-col gap-2.5">
                  <EdgePillRow label="前置先修" items={nodeEdges.prerequisites} nodeIdSet={nodeIdSet} onJump={setSelectedId} />
                  <EdgePillRow label="后续支撑" items={nodeEdges.dependents} nodeIdSet={nodeIdSet} onJump={setSelectedId} />
                  <EdgePillRow label="关联方法/题型" items={nodeEdges.related} nodeIdSet={nodeIdSet} onJump={setSelectedId} />
                </div>
              </Card>
            ) : null}

            {/* 同源双模课工坊 + 学生视角预览 */}
            {(selectedNode.level == null || selectedNode.level >= 3) && (
              <KpDualLessonPanel node={selectedNode} />
            )}

            {packLoading ? (
              <Skeleton lines={3} className="h-40 w-full" />
            ) : packError || !pack ? (
              <Card title="内容包">
                <EmptyState
                  icon="⚠"
                  text="内容包加载失败"
                  hint="可能是网络波动,请重试"
                  className="py-6"
                  action={<Button variant="primary" onClick={() => setPackReload((n) => n + 1)}>重新加载</Button>}
                />
              </Card>
            ) : (
              <Card title="内容包" bodyClassName="p-0">
                {/* 讲解课件 */}
                <div className="flex items-center gap-3.5 border-b border-line px-5 py-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-[15px] text-primary">▶</div>
                  <div className="min-w-0 flex-1">
                    <b className="text-[13.5px]">讲解课件</b>
                    <div className="mt-0.5 truncate text-[12.5px] text-ink-2">
                      {pack.lectureResourceId != null
                        ? <>《{resourceById.get(pack.lectureResourceId)?.name ?? pack.lectureResourceName ?? `资源 #${pack.lectureResourceId}`}》</>
                        : <span className="text-ink-3">未挂课件</span>}
                    </div>
                  </div>
                  <button type="button" className={LINK_CLS} onClick={() => setMount('lecture')}>
                    {pack.lectureResourceId != null ? '更换' : '挂载课件'}
                  </button>
                  {pack.lectureResourceId != null && (
                    <button type="button" className="text-[13px] font-medium text-red hover:underline" onClick={() => patchPack({ lectureResourceId: null, lectureResourceName: null })}>移除</button>
                  )}
                </div>

                {/* 随堂练卷 */}
                <div className="flex items-center gap-3.5 border-b border-line px-5 py-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-violet-soft text-[15px] text-violet">✎</div>
                  <div className="min-w-0 flex-1">
                    <b className="text-[13.5px]">随堂练卷</b>
                    <div className="mt-0.5 truncate text-[12.5px] text-ink-2">
                      {pack.practicePaperId != null
                        ? (() => {
                          const p = paperById.get(pack.practicePaperId!);
                          return p
                            ? <>《{p.name}》 · {paperQuestions(p).length} 题 · 共 {p.totalScore} 分</>
                            : <>《{pack.practicePaperName ?? `试卷 #${pack.practicePaperId}`}》</>;
                        })()
                        : <span className="text-ink-3">未挂随堂练卷</span>}
                    </div>
                  </div>
                  <button type="button" className={LINK_CLS} onClick={() => setMount('practice')}>
                    {pack.practicePaperId != null ? '更换' : '选择试卷'}
                  </button>
                  {pack.practicePaperId != null && (
                    <button type="button" className="text-[13px] font-medium text-red hover:underline" onClick={() => patchPack({ practicePaperId: null, practicePaperName: null })}>移除</button>
                  )}
                </div>

                {/* 小结模板 */}
                <div className="flex items-center gap-3.5 px-5 py-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-green-soft text-[15px] text-green">◎</div>
                  <div className="min-w-0 flex-1">
                    <b className="text-[13.5px]">小结模板</b>
                    <div className="mt-0.5 text-[12.5px] text-ink-2">课堂小结阶段的巩固题量区间(按本单元错题回顾;个性化生成能力未上线,此处仅作编排默认值)</div>
                  </div>
                  <label className="flex items-center gap-1.5 text-[12.5px] text-ink-2">
                    题量
                    <input
                      type="number" min={0} max={20} value={tpl.min}
                      onChange={(e) => patchTpl({ min: Math.max(0, Number(e.target.value) || 0) })}
                      aria-label="巩固题量下限"
                      className="w-14 rounded-[8px] border-[1.5px] border-line px-2 py-1 text-center text-[13px] tabular-nums focus:border-primary focus:outline-none"
                    />
                    –
                    <input
                      type="number" min={0} max={20} value={tpl.max}
                      onChange={(e) => patchTpl({ max: Math.max(0, Number(e.target.value) || 0) })}
                      aria-label="巩固题量上限"
                      className="w-14 rounded-[8px] border-[1.5px] border-line px-2 py-1 text-center text-[13px] tabular-nums focus:border-primary focus:outline-none"
                    />
                    道
                  </label>
                </div>
              </Card>
            )}
          </div>
        )}
      </div>

      {/* 挂载弹窗 */}
      <Modal
        open={mount != null}
        title={mount === 'lecture' ? '挂载讲解课件' : '选择随堂练试卷'}
        onClose={() => setMount(null)}
      >
        {mountItems.length === 0 ? (
          <EmptyState icon="▣" text={mount === 'lecture' ? '资源库暂无课件' : '暂无可用随堂练试卷'} hint="可先到「资源库 / 题库」准备" />
        ) : (
          <div className="flex flex-col gap-2">
            {mountItems.map((it) => {
              const selected = mount === 'lecture' ? pack?.lectureResourceId === it.id : pack?.practicePaperId === it.id;
              return (
                <button
                  key={it.id} type="button"
                  className={`flex items-center justify-between rounded-md border-[1.5px] px-3.5 py-2.5 text-left text-[13.5px] ${
                    selected ? 'border-primary bg-primary-soft font-bold text-primary' : 'border-line hover:border-ink-3'
                  }`}
                  onClick={() => {
                    if (mount === 'lecture') patchPack({ lectureResourceId: it.id, lectureResourceName: it.name });
                    else patchPack({ practicePaperId: it.id, practicePaperName: it.name });
                    setMount(null);
                  }}
                >
                  <span>{it.name}</span>
                  <small className="text-xs text-ink-3">{it.meta}</small>
                </button>
              );
            })}
          </div>
        )}
      </Modal>
      {/* 出版级讲义 PDF 导出弹窗 */}
      <HandoutExportModal
        open={handoutOpen && selectedNode != null}
        target={selectedNode ? {
          title: selectedNode.name,
          kpNodeIds: [selectedNode.id],
          subject: activeGraph?.subject ?? (subject || undefined),
        } : null}
        onClose={() => setHandoutOpen(false)}
      />
    </div>
  );
}
