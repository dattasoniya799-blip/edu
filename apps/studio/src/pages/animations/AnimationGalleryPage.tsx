/**
 * 智学工坊 · 数理化交互动画实验室（/animations）
 * - 加载 labs/anim-library 全部 232 枚参数化模板（数学 / 物理 / 化学）
 * - 支持 `?t=<templateId>` 深链直达定位，学科 Tab + 模块折叠筛选 + 关键词检索
 * - 右侧互动舞台：<AnimEmbedPlayer /> + 示例预设快切 + 可折叠「自由调参试验」JSON 编辑器 + 「关联知识点学习台」反查跳转
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { StudentKpCatalogItemDto } from '@jingyun/contracts';
import { Button, Card, EmptyState, Skeleton, Tag, useToast } from '@jingyun/ui';
import { api, errorMessage, fetchAnimCatalog, resetAnimCatalogCache } from '../../api';
import { AnimEmbedPlayer } from '../../components/AnimEmbedPlayer';
import {
  matchNodesForAnimation,
  type AnimCatalog,
  type AnimTemplateMeta,
} from '../../lib/animCatalog';

const SUBJECT_TABS = ['全部', '数学', '物理', '化学'] as const;
const MODULE_COLLAPSE_LIMIT = 10;

interface MatchableKpNode {
  id: number;
  code: string;
  name: string;
  chapter: string | null;
  subject: string;
  grade: string | null;
}

function buildDefaultParams(tpl: AnimTemplateMeta): Record<string, unknown> {
  if (tpl.examples.length > 0 && tpl.examples[0]?.params) {
    return tpl.examples[0].params;
  }
  const out: Record<string, unknown> = {};
  for (const p of tpl.params) {
    if (p.default !== undefined) out[p.key] = p.default;
  }
  return out;
}

function getPresetParams(tpl: AnimTemplateMeta, presetIdx: number): Record<string, unknown> {
  return tpl.examples[presetIdx]?.params ?? buildDefaultParams(tpl);
}

export function AnimationGalleryPage() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryTemplateId = searchParams.get('t')?.trim() ?? '';

  const [catalog, setCatalog] = useState<AnimCatalog | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  const [kpNodes, setKpNodes] = useState<MatchableKpNode[]>([]);

  const [subject, setSubject] = useState<string>('全部');
  const [moduleFilter, setModuleFilter] = useState<string>('');
  const [modulesExpanded, setModulesExpanded] = useState(false);
  const [keyword, setKeyword] = useState('');

  const [selectedId, setSelectedId] = useState<string>(queryTemplateId);
  const [presetIdx, setPresetIdx] = useState<number>(0);
  const [paramEditorOpen, setParamEditorOpen] = useState(false);
  const [jsonDraft, setJsonDraft] = useState<string>('{}');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [appliedCustomParams, setAppliedCustomParams] = useState<Record<string, unknown> | null>(null);

  // 加载 232 枚动画目录
  useEffect(() => {
    let alive = true;
    setCatalogError(null);
    fetchAnimCatalog()
      .then((data) => {
        if (!alive) return;
        setCatalog(data);
        if (queryTemplateId) {
          const hit = data.templates.find((t) => t.id === queryTemplateId);
          if (hit) {
            setSelectedId(hit.id);
            return;
          }
        }
        setSelectedId((prev) =>
          prev && data.templates.some((t) => t.id === prev)
            ? prev
            : data.templates[0]?.id ?? '',
        );
      })
      .catch((e) => {
        if (alive) setCatalogError(errorMessage(e, '交互动画目录加载失败，请重试'));
      });
    return () => { alive = false; };
    // 仅挂载与重试时拉取目录；URL ?t= 变更由下方同步 effect 处理
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadCount]);

  // 响应 URL ?t= 变化（例如从其他页面跳转过来）
  useEffect(() => {
    if (!queryTemplateId || !catalog) return;
    const hit = catalog.templates.find((t) => t.id === queryTemplateId);
    if (hit && hit.id !== selectedId) {
      setSelectedId(hit.id);
    }
  }, [queryTemplateId, catalog, selectedId]);

  // 可选拉取学科知识目录，用于「关联知识点学习台」反查跳转（失败优雅降级）
  useEffect(() => {
    let alive = true;
    api.get('/student/kp/catalog', { query: { limit: 300 } })
      .then((r) => {
        if (!alive) return;
        const items: StudentKpCatalogItemDto[] = r.data?.items ?? [];
        setKpNodes(
          items.map((it) => ({
            id: it.nodeId,
            code: it.code,
            name: it.name,
            chapter: it.chapter,
            subject: it.subject,
            grade: it.grade,
          })),
        );
      })
      .catch(() => {
        if (alive) setKpNodes([]);
      });
    return () => { alive = false; };
  }, []);

  const templates = catalog?.templates ?? [];

  const subjectCounts = useMemo(() => {
    const counts: Record<string, number> = { 全部: templates.length };
    for (const t of templates) {
      counts[t.subject] = (counts[t.subject] ?? 0) + 1;
    }
    return counts;
  }, [templates]);

  const subjectTemplates = useMemo(
    () => (subject === '全部' ? templates : templates.filter((t) => t.subject === subject)),
    [templates, subject],
  );

  const modules = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of subjectTemplates) {
      map.set(t.module, (map.get(t.module) ?? 0) + 1);
    }
    return [...map.entries()];
  }, [subjectTemplates]);

  const filteredTemplates = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return subjectTemplates.filter((t) => {
      if (moduleFilter && t.module !== moduleFilter) return false;
      if (!kw) return true;
      return (
        t.title.toLowerCase().includes(kw)
        || t.id.toLowerCase().includes(kw)
        || t.module.toLowerCase().includes(kw)
        || (t.desc ?? '').toLowerCase().includes(kw)
        || t.kps.some((k) => k.toLowerCase().includes(kw))
      );
    });
  }, [subjectTemplates, moduleFilter, keyword]);

  const selectedTemplate = useMemo(
    () =>
      templates.find((t) => t.id === selectedId)
      ?? filteredTemplates[0]
      ?? templates[0]
      ?? null,
    [templates, filteredTemplates, selectedId],
  );

  // 切换模板时重置预设、自定义参数和 JSON 编辑区
  useEffect(() => {
    if (!selectedTemplate) return;
    setPresetIdx(0);
    setAppliedCustomParams(null);
    setJsonError(null);
    setJsonDraft(JSON.stringify(getPresetParams(selectedTemplate, 0), null, 2));
  }, [selectedTemplate?.id]);

  const matchedKpNodes = useMemo(
    () => (selectedTemplate && kpNodes.length > 0 ? matchNodesForAnimation(selectedTemplate, kpNodes, 6) : []),
    [selectedTemplate, kpNodes],
  );

  const handleSelectSubject = (next: string) => {
    setSubject(next);
    setModuleFilter('');
    setModulesExpanded(false);
  };

  const handleSelectTemplate = (tpl: AnimTemplateMeta) => {
    setSelectedId(tpl.id);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('t', tpl.id);
      return next;
    }, { replace: true });
  };

  const handleSelectPreset = (idx: number) => {
    if (!selectedTemplate) return;
    setPresetIdx(idx);
    setAppliedCustomParams(null);
    setJsonError(null);
    setJsonDraft(JSON.stringify(getPresetParams(selectedTemplate, idx), null, 2));
  };

  const handleApplyCustomParams = () => {
    try {
      const parsed: unknown = JSON.parse(jsonDraft);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setJsonError('参数根结构必须为 JSON 对象（例如 {"k": 2, "b": 1}）');
        return;
      }
      setJsonError(null);
      setAppliedCustomParams(parsed as Record<string, unknown>);
      toast('已应用自定义参数并重绘动画舞台', { variant: 'success' });
    } catch (e) {
      setJsonError(`JSON 解析失败：${e instanceof Error ? e.message : '请检查引号、逗号与括号匹配'}`);
    }
  };

  const handleResetParams = () => {
    if (!selectedTemplate) return;
    setAppliedCustomParams(null);
    setJsonError(null);
    setJsonDraft(JSON.stringify(getPresetParams(selectedTemplate, presetIdx), null, 2));
    toast('已恢复当前预设默认参数');
  };

  const hasMoreModules = modules.length > MODULE_COLLAPSE_LIMIT;
  const visibleModules = useMemo(() => {
    if (!hasMoreModules || modulesExpanded) return modules;
    const head = modules.slice(0, MODULE_COLLAPSE_LIMIT);
    if (moduleFilter && !head.some(([m]) => m === moduleFilter)) {
      const activeEntry = modules.find(([m]) => m === moduleFilter);
      if (activeEntry) return [...head, activeEntry];
    }
    return head;
  }, [modules, hasMoreModules, modulesExpanded, moduleFilter]);

  return (
    <div className="mx-auto flex max-w-[1380px] flex-col gap-5">
      {/* 顶栏 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[21px] font-extrabold text-ink">🎬 交互动画实验室</h2>
          <p className="mt-1 text-[13px] text-ink-2">
            数理化全学科 {catalog?.count ?? 232} 枚参数化互动仿真模板，支持动态演练、自由调参试验与知识点反向直达
          </p>
        </div>
        {catalog && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Tag tone="primary">数学 {subjectCounts['数学'] ?? 0}</Tag>
            <Tag tone="violet">物理 {subjectCounts['物理'] ?? 0}</Tag>
            <Tag tone="green">化学 {subjectCounts['化学'] ?? 0}</Tag>
          </div>
        )}
      </div>

      {/* 筛选栏 */}
      <Card>
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* 学科 Tab */}
            <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="动画学科筛选">
              {SUBJECT_TABS.map((s) => {
                const active = subject === s;
                return (
                  <button
                    key={s}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleSelectSubject(s)}
                    className={`min-h-touch rounded-pill border-[1.5px] px-4 text-[13px] font-semibold tabular-nums transition-all ${
                      active
                        ? 'border-primary bg-primary text-card shadow-btn-sm'
                        : 'border-line bg-card text-ink-2 hover:border-ink-3'
                    }`}
                  >
                    {s}
                    {catalog ? ` (${subjectCounts[s] ?? 0})` : ''}
                  </button>
                );
              })}
            </div>

            {/* 关键词检索 */}
            <div className="flex w-full items-center gap-2 sm:w-auto sm:min-w-[300px]">
              <input
                type="search"
                value={keyword}
                aria-label="搜索动画模板"
                placeholder="搜标题、模块、知识点或模板 ID…"
                onChange={(e) => setKeyword(e.target.value)}
                className="min-h-touch min-w-0 flex-1 rounded-[10px] border-[1.5px] border-line bg-bg/50 px-3.5 text-[13px] text-ink outline-none transition-all focus:border-primary focus:bg-card"
              />
              {keyword && (
                <Button
                  className="min-h-touch shrink-0 !px-3 !text-xs"
                  onClick={() => setKeyword('')}
                >
                  清空
                </Button>
              )}
            </div>
          </div>

          {/* 模块胶囊筛选（超过 10 个支持折叠） */}
          {modules.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
              <span className="mr-1 text-xs font-semibold text-ink-3">知识模块</span>
              <button
                type="button"
                aria-pressed={moduleFilter === ''}
                onClick={() => setModuleFilter('')}
                className={`min-h-touch rounded-pill border px-3 text-xs font-semibold transition-all ${
                  moduleFilter === ''
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-line bg-card text-ink-2 hover:border-ink-3'
                }`}
              >
                全部模块 ({subjectTemplates.length})
              </button>
              {visibleModules.map(([mod, count]) => {
                const active = moduleFilter === mod;
                return (
                  <button
                    key={mod}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setModuleFilter(active ? '' : mod)}
                    className={`min-h-touch rounded-pill border px-3 text-xs font-semibold tabular-nums transition-all ${
                      active
                        ? 'border-primary bg-primary-soft text-primary'
                        : 'border-line bg-card text-ink-2 hover:border-ink-3'
                    }`}
                  >
                    {mod} ({count})
                  </button>
                );
              })}
              {hasMoreModules && (
                <button
                  type="button"
                  onClick={() => setModulesExpanded((v) => !v)}
                  className="min-h-touch rounded-pill border border-dashed border-primary/50 bg-primary-soft/40 px-3 text-xs font-semibold text-primary hover:border-primary"
                >
                  {modulesExpanded ? '收起模块 ▴' : `展开全部 ${modules.length} 个模块 ▾`}
                </button>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* 主体：错误 / 加载 / 双栏舞台 */}
      {catalogError ? (
        <Card>
          <EmptyState
            icon="⚠"
            text="动画实验室目录加载失败"
            hint={catalogError}
            action={
              <Button
                variant="primary"
                className="min-h-touch"
                onClick={() => {
                  resetAnimCatalogCache();
                  setReloadCount((n) => n + 1);
                }}
              >
                重新加载
              </Button>
            }
          />
        </Card>
      ) : !catalog ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          <Card><Skeleton className="h-[460px]" lines={8} /></Card>
          <Card><Skeleton className="h-[460px]" lines={6} /></Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          {/* 左侧：模板目录列表 */}
          <Card
            title="模板目录"
            extra={<span className="tabular-nums">匹配 {filteredTemplates.length} / {catalog.count}</span>}
          >
            {filteredTemplates.length === 0 ? (
              <EmptyState
                icon="🔍"
                text="没有找到匹配的动画模板"
                hint="试试切换学科、清空模块筛选或更换搜索关键词"
                action={
                  <Button
                    className="min-h-touch"
                    onClick={() => {
                      setSubject('全部');
                      setModuleFilter('');
                      setKeyword('');
                    }}
                  >
                    重置全部筛选
                  </Button>
                }
              />
            ) : (
              <div
                className="flex max-h-[680px] flex-col gap-2.5 overflow-y-auto pr-1"
                role="listbox"
                aria-label="交互动画模板列表"
              >
                {filteredTemplates.map((tpl) => {
                  const active = selectedTemplate?.id === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => handleSelectTemplate(tpl)}
                      className={`flex w-full flex-col gap-2 rounded-md border-[1.5px] p-3.5 text-left transition-all ${
                        active
                          ? 'border-primary bg-primary-soft/60 shadow-card'
                          : 'border-line bg-bg/40 hover:border-ink-3 hover:bg-card'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Tag tone={tpl.subject === '数学' ? 'primary' : tpl.subject === '物理' ? 'violet' : 'green'}>
                          {tpl.subject}
                        </Tag>
                        <Tag tone="gray">{tpl.module}</Tag>
                        <span className="ml-auto text-[11px] font-semibold tabular-nums text-ink-3">
                          {tpl.steps.length} 步演示
                        </span>
                      </div>

                      <div className={`text-[14px] font-extrabold leading-5 ${active ? 'text-primary' : 'text-ink'}`}>
                        {tpl.title}
                      </div>

                      {tpl.kps.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {tpl.kps.slice(0, 3).map((kp) => (
                            <span
                              key={kp}
                              className="rounded-pill border border-line bg-card px-2 py-0.5 text-[11px] text-ink-2"
                            >
                              {kp}
                            </span>
                          ))}
                          {tpl.kps.length > 3 && (
                            <span className="px-1 text-[11px] text-ink-3">+{tpl.kps.length - 3}</span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {/* 右侧：交互动画舞台 + 调参试验 + 关联知识点 */}
          {selectedTemplate ? (
            <div className="flex min-w-0 flex-col gap-4">
              <AnimEmbedPlayer
                template={selectedTemplate}
                initialPreset={presetIdx}
                customParams={appliedCustomParams}
                minHeight={480}
              />

              {/* 预设快切 + 动画分步大纲 */}
              <Card>
                <div className="flex flex-col gap-3.5">
                  {selectedTemplate.examples.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-ink-2">经典示例预设：</span>
                      {selectedTemplate.examples.map((ex, idx) => {
                        const active = !appliedCustomParams && presetIdx === idx;
                        return (
                          <button
                            key={`${selectedTemplate.id}-preset-${idx}`}
                            type="button"
                            aria-pressed={active}
                            onClick={() => handleSelectPreset(idx)}
                            className={`min-h-touch rounded-pill border-[1.5px] px-3.5 text-xs font-semibold transition-all ${
                              active
                                ? 'border-primary bg-primary text-card shadow-btn-sm'
                                : 'border-line bg-card text-ink-2 hover:border-ink-3'
                            }`}
                          >
                            {ex.name}
                          </button>
                        );
                      })}
                      {appliedCustomParams && (
                        <Tag tone="violet">自定义参数已生效</Tag>
                      )}
                    </div>
                  )}

                  {selectedTemplate.steps.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
                      <span className="mr-1 text-xs font-bold text-ink-2">演示步骤：</span>
                      {selectedTemplate.steps.map((step, i) => (
                        <span
                          key={`${selectedTemplate.id}-step-${i}`}
                          className="inline-flex items-center gap-1 rounded-pill bg-bg px-2.5 py-1 text-xs text-ink-2"
                        >
                          <span className="font-bold tabular-nums text-primary">{i + 1}.</span>
                          {step}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </Card>

              {/* 可折叠「自由调参试验」面板 */}
              <div className="overflow-hidden rounded-lg border border-line bg-card shadow-card">
                <button
                  type="button"
                  aria-expanded={paramEditorOpen}
                  onClick={() => setParamEditorOpen((v) => !v)}
                  className="min-h-touch flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-bg/50"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[14.5px] font-extrabold text-ink">🎛 自由调参试验</span>
                    <Tag tone="gray">{selectedTemplate.params.length} 个可调参数</Tag>
                    <span className="font-mono text-xs text-ink-3">{selectedTemplate.id}</span>
                  </div>
                  <span className="text-xs font-semibold text-primary">
                    {paramEditorOpen ? '收起面板 ▴' : '展开调参 ▾'}
                  </span>
                </button>

                {paramEditorOpen && (
                  <div className="flex flex-col gap-4 border-t border-line p-5">
                    {/* 参数说明表 */}
                    {selectedTemplate.params.length > 0 && (
                      <div>
                        <div className="mb-2 text-xs font-bold text-ink-2">参数说明</div>
                        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                          {selectedTemplate.params.map((p) => (
                            <div
                              key={p.key}
                              className="rounded-md border border-line bg-bg/50 p-3 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono font-bold text-primary">{p.key}</span>
                                <span className="font-semibold text-ink">{p.label}</span>
                                <Tag tone="gray">{p.type}</Tag>
                                {p.optional && <Tag tone="gray">可选</Tag>}
                              </div>
                              {(p.min != null || p.max != null || p.options?.length) && (
                                <div className="mt-1 font-mono text-[11px] text-ink-3">
                                  {p.min != null || p.max != null
                                    ? `范围：${p.min ?? '-∞'} ~ ${p.max ?? '+∞'}${p.step != null ? `（步长 ${p.step}）` : ''}`
                                    : null}
                                  {p.options && p.options.length > 0 ? `可选值：${p.options.join(' / ')}` : null}
                                </div>
                              )}
                              {p.desc && (
                                <p className="mt-1 leading-5 text-ink-2">{p.desc}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 实时 JSON 编辑区 */}
                    <div>
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="anim-custom-params-json"
                          className="text-xs font-bold text-ink-2"
                        >
                          实时参数 JSON（改完点击「应用参数重绘」立即更新上方舞台）
                        </label>
                        {appliedCustomParams && (
                          <Tag tone="green">当前使用自定义参数</Tag>
                        )}
                      </div>
                      <textarea
                        id="anim-custom-params-json"
                        value={jsonDraft}
                        rows={8}
                        spellCheck={false}
                        onChange={(e) => {
                          setJsonDraft(e.target.value);
                          if (jsonError) setJsonError(null);
                        }}
                        className="w-full rounded-md border-[1.5px] border-line bg-bg/50 p-3 font-mono text-xs leading-5 text-ink outline-none transition-all focus:border-primary focus:bg-card"
                      />
                      {jsonError && (
                        <div role="alert" className="mt-2 rounded-md border border-red/35 bg-red-soft px-3 py-2 text-xs font-medium text-red">
                          {jsonError}
                        </div>
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-2.5">
                        <Button
                          variant="primary"
                          className="min-h-touch"
                          onClick={handleApplyCustomParams}
                        >
                          应用参数重绘
                        </Button>
                        <Button
                          variant="secondary"
                          className="min-h-touch"
                          onClick={handleResetParams}
                        >
                          恢复默认
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 关联知识点学习台 */}
              <Card
                title="🌌 关联知识点学习台"
                extra={matchedKpNodes.length > 0 ? `匹配 ${matchedKpNodes.length} 个核心考点` : undefined}
              >
                {matchedKpNodes.length > 0 ? (
                  <div className="flex flex-wrap gap-2.5">
                    {matchedKpNodes.map((node) => (
                      <Link
                        key={node.id}
                        to={`/kp/${node.id}`}
                        className="min-h-touch inline-flex items-center gap-2 rounded-pill border-[1.5px] border-primary/35 bg-primary-soft/70 px-4 py-1.5 text-xs font-bold text-primary transition-all hover:border-primary hover:bg-primary hover:text-card"
                      >
                        <span>{node.code} · {node.name}</span>
                        <span aria-hidden>→</span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
                      <span>对应考点标签：</span>
                      {selectedTemplate.kps.map((kp) => (
                        <Tag key={kp} tone="primary">{kp}</Tag>
                      ))}
                    </div>
                    <Link
                      to="/knowledge"
                      className="min-h-touch inline-flex items-center rounded-pill border border-line bg-bg/60 px-3.5 text-xs font-semibold text-primary hover:border-primary"
                    >
                      去知识图谱星图探索 →
                    </Link>
                  </div>
                )}
              </Card>
            </div>
          ) : (
            <Card>
              <EmptyState icon="🎬" text="请选择左侧的交互动画模板开始实验" />
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
