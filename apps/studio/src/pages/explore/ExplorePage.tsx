/**
 * 智学工坊首页 · 探索台（/）
 * Hyperknow 风格单工作台入口：顶部融合「知识/动画即时检索」与「直接问小启」，
 * 下方左右双栏呈现「今日科学记忆卡预览 + 薄弱点续学推荐」与「4 张工坊快捷入口 + 本周学习进度」。
 */
import type { FormEvent } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { StudentKpCatalogItemDto, TodayFlashcardsDto } from '@jingyun/contracts';
import { Button, Card, EmptyState, ProgressBar, Skeleton, Tag, TexText } from '@jingyun/ui';
import { api, errorMessage, fetchAnimCatalog, type GetData } from '../../api';
import { useAuth } from '../../auth/AuthProvider';
import { AiTutorDrawer, type AiTutorContext } from '../../components/AiTutorDrawer';
import { FEATURE_FLASHCARD_FSRS, useFeatures } from '../../features/FeaturesProvider';
import type { AnimTemplateMeta } from '../../lib/animCatalog';
import { loadFullStudioCatalog, resetFullStudioCatalogCache } from '../../lib/kpCatalog';
import { ExamSprintPanel } from './ExamSprintPanel';

type ReportData = GetData<'/student/report'>;
type HeroMode = 'search' | 'ask';
type WorkspaceMode = 'daily' | 'sprint';

const QUICK_TOPICS = ['二次函数', '浮力', '欧姆定律', '酸碱盐', '全等三角形', '化学方程式'];

const SUGGESTED_AI_PROMPTS = [
  '帮我用直观例子讲清浮力产生的原因',
  '二次函数顶点式和一般式怎么互化',
  '化学方程式配平有什么通用技巧',
];

function masteryTone(mastery: number | null): 'green' | 'primary' | 'orange' | 'red' | 'gray' {
  if (mastery == null) return 'gray';
  if (mastery >= 80) return 'green';
  if (mastery >= 60) return 'primary';
  if (mastery >= 40) return 'orange';
  return 'red';
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0 分钟';
  if (sec < 3600) return `${Math.max(1, Math.round(sec / 60))} 分钟`;
  return `${(sec / 3600).toFixed(1)} 小时`;
}

function formatRate(rate: number | null): string {
  if (rate == null || !Number.isFinite(rate)) return '—';
  const pct = rate <= 1 ? Math.round(rate * 100) : Math.round(rate);
  return `${pct}%`;
}

export function ExplorePage() {
  const { me } = useAuth();
  const features = useFeatures();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const workspaceMode: WorkspaceMode = searchParams.get('mode') === 'sprint' ? 'sprint' : 'daily';

  const switchWorkspaceMode = (next: WorkspaceMode) => {
    if (next === workspaceMode) return;
    setSearchParams((prev) => {
      const updated = new URLSearchParams(prev);
      if (next === 'sprint') {
        updated.set('mode', 'sprint');
      } else {
        updated.delete('mode');
      }
      return updated;
    }, { replace: true });
  };

  const [heroMode, setHeroMode] = useState<HeroMode>('search');
  const [query, setQuery] = useState('');
  const [aiInput, setAiInput] = useState('');
  const [tutorCtx, setTutorCtx] = useState<AiTutorContext | null>(null);

  // 数据源 1：全学科知识点目录（无截断覆盖数理化全部叶子考点，供搜索、续学与考前冲刺）
  const [baseCatalog, setBaseCatalog] = useState<StudentKpCatalogItemDto[] | null>(null);
  const [catalogErr, setCatalogErr] = useState<string | null>(null);
  const [catalogReload, setCatalogReload] = useState(0);

  // 数据源 2：232 交互动画目录（供即时搜索与入口角标）
  const [animTemplates, setAnimTemplates] = useState<AnimTemplateMeta[] | null>(null);
  const [animErr, setAnimErr] = useState<string | null>(null);
  const [animReload, setAnimReload] = useState(0);

  // 数据源 3：今日科学记忆卡
  const [flashcards, setFlashcards] = useState<TodayFlashcardsDto | null>(null);
  const [flashErr, setFlashErr] = useState<string | null>(null);
  const [flashReload, setFlashReload] = useState(0);

  // 数据源 4：学习报告（薄弱知识点 + 本周学习进度）
  const [report, setReport] = useState<ReportData | null>(null);
  const [reportErr, setReportErr] = useState<string | null>(null);
  const [reportReload, setReportReload] = useState(0);

  useEffect(() => {
    let alive = true;
    setBaseCatalog(null);
    setCatalogErr(null);
    loadFullStudioCatalog()
      .then((r) => {
        if (alive) setBaseCatalog(r.items);
      })
      .catch((e) => {
        if (alive) setCatalogErr(errorMessage(e, '知识点目录加载失败'));
      });
    return () => {
      alive = false;
    };
  }, [catalogReload]);

  const retryCatalog = () => {
    resetFullStudioCatalogCache();
    setCatalogReload((n) => n + 1);
  };

  useEffect(() => {
    let alive = true;
    setAnimTemplates(null);
    setAnimErr(null);
    fetchAnimCatalog()
      .then((c) => {
        if (alive) setAnimTemplates(c.templates);
      })
      .catch((e) => {
        if (alive) setAnimErr(errorMessage(e, '交互动画目录加载失败'));
      });
    return () => {
      alive = false;
    };
  }, [animReload]);

  const flashcardEnabled = features.has(FEATURE_FLASHCARD_FSRS);
  useEffect(() => {
    if (!flashcardEnabled) return;
    let alive = true;
    setFlashcards(null);
    setFlashErr(null);
    api
      .get('/student/flashcards/today', { query: { limit: 5 } })
      .then((r) => {
        if (alive) setFlashcards(r.data);
      })
      .catch((e) => {
        if (alive) setFlashErr(errorMessage(e, '今日记忆卡加载失败'));
      });
    return () => {
      alive = false;
    };
  }, [flashcardEnabled, flashReload]);

  useEffect(() => {
    let alive = true;
    setReport(null);
    setReportErr(null);
    api
      .get('/student/report')
      .then((r) => {
        if (alive) setReport(r.data);
      })
      .catch((e) => {
        if (alive) setReportErr(errorMessage(e, '学习统计加载失败'));
      });
    return () => {
      alive = false;
    };
  }, [reportReload]);

  // 将 /student/report 的实时掌握度叠加到全学科目录
  const catalog = useMemo<StudentKpCatalogItemDto[] | null>(() => {
    if (!baseCatalog) return null;
    if (!report?.mastery?.length) return baseCatalog;
    const masteryByNodeId = new Map<number, number>();
    for (const m of report.mastery) {
      if (Number.isFinite(m.mastery)) masteryByNodeId.set(m.nodeId, m.mastery);
    }
    if (masteryByNodeId.size === 0) return baseCatalog;
    return baseCatalog.map((it) => {
      const m = masteryByNodeId.get(it.nodeId);
      return m != null ? { ...it, mastery: m } : it;
    });
  }, [baseCatalog, report]);

  // 即时过滤知识点 & 232 动画
  const trimmedQuery = query.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();

  const matchedNodes = useMemo(() => {
    if (!normalizedQuery || !catalog) return [];
    return catalog
      .filter((it) => {
        const hay = `${it.name} ${it.subject} ${it.chapter ?? ''} ${it.section ?? ''} ${it.grade ?? ''}`.toLowerCase();
        return hay.includes(normalizedQuery);
      })
      .slice(0, 8);
  }, [normalizedQuery, catalog]);

  const matchedAnims = useMemo(() => {
    if (!normalizedQuery || !animTemplates) return [];
    return animTemplates
      .filter((tpl) => {
        const hay = `${tpl.title} ${tpl.subject} ${tpl.module} ${tpl.kps.join(' ')} ${tpl.desc ?? ''}`.toLowerCase();
        return hay.includes(normalizedQuery);
      })
      .slice(0, 6);
  }, [normalizedQuery, animTemplates]);

  // 薄弱知识点与续学推荐：优先从 report.mastery 按掌握度从低到高排序，并结合 catalog 补全学科/章节/微课状态
  const catalogById = useMemo(
    () => new Map((catalog ?? []).map((it) => [it.nodeId, it])),
    [catalog],
  );

  const focusRecommendations = useMemo(() => {
    const out: {
      nodeId: number;
      name: string;
      subject?: string;
      chapter?: string | null;
      mastery: number | null;
      sampleCount?: number;
      hasLesson?: boolean;
      reason: string;
    }[] = [];
    const seen = new Set<number>();

    if (report?.mastery?.length) {
      const sorted = [...report.mastery].sort((a, b) => a.mastery - b.mastery);
      for (const m of sorted) {
        if (seen.has(m.nodeId)) continue;
        seen.add(m.nodeId);
        const cat = catalogById.get(m.nodeId);
        out.push({
          nodeId: m.nodeId,
          name: m.nodeName,
          subject: cat?.subject,
          chapter: cat?.chapter,
          mastery: m.mastery,
          sampleCount: m.sampleCount,
          hasLesson: cat?.hasPublishedLesson,
          reason: m.mastery < 60 ? '薄弱待突破' : m.mastery < 80 ? '建议巩固提升' : '保持熟练度',
        });
        if (out.length >= 5) break;
      }
    }

    // 若已测节点不足 5 个，用带双模微课或高星级考点补齐续学推荐
    if (out.length < 5 && catalog?.length) {
      const candidates = [...catalog].sort(
        (a, b) =>
          Number(b.hasPublishedLesson) - Number(a.hasPublishedLesson) ||
          (b.stars ?? 0) - (a.stars ?? 0) ||
          a.nodeId - b.nodeId,
      );
      for (const c of candidates) {
        if (seen.has(c.nodeId)) continue;
        seen.add(c.nodeId);
        out.push({
          nodeId: c.nodeId,
          name: c.name,
          subject: c.subject,
          chapter: c.chapter,
          mastery: c.mastery,
          hasLesson: c.hasPublishedLesson,
          reason: c.hasPublishedLesson ? '推荐双模微课' : '高频核心考点',
        });
        if (out.length >= 5) break;
      }
    }

    return out;
  }, [report, catalog, catalogById]);

  const openAskXiaoqi = (promptText: string) => {
    const clean = promptText.trim();
    if (!clean) return;
    setAiInput('');
    setTutorCtx({
      title: '探索台 · 直接问小启',
      subtitle: '结合学科知识图谱为你一对一拆解概念、公式与解题思路',
      initialPrompt: clean,
    });
  };

  const handleAskSubmit = (e: FormEvent) => {
    e.preventDefault();
    openAskXiaoqi(aiInput);
  };

  const animCountLabel = animTemplates ? `${animTemplates.length}` : '232';
  const firstFlashcard = flashcards?.cards[0] ?? null;

  // 本周练习目标进度（以 30 题为温和自习目标）
  const weekAnswered = report?.weekStats.answeredCount ?? 0;
  const weekTarget = 30;
  const weekProgressPct = Math.min(100, Math.round((weekAnswered / weekTarget) * 100));

  const WORKSHOP_CARDS = [
    {
      icon: '🕸',
      title: '全景知识图谱',
      badge: catalog ? `${catalog.length}+ 考点` : '大纲 + 图谱',
      tone: 'primary' as const,
      desc: '按大纲目录或交互依赖 DAG 视图浏览数理化全学科脉络',
      to: '/knowledge',
    },
    {
      icon: '🎬',
      title: `${animCountLabel} 交互动画`,
      badge: '参数化实验',
      tone: 'violet' as const,
      desc: '可调参数、多步演进的数学、物理、化学互动教学动画画廊',
      to: '/animations',
    },
    {
      icon: '🧭',
      title: '图谱自适应诊断',
      badge: '追根溯源',
      tone: 'green' as const,
      desc: '沿前置先修链快速摸底定位知识断点，生成个人补牢路线',
      to: '/review?tab=diagnosis',
    },
    {
      icon: '📓',
      title: '错题本与速查讲义',
      badge: 'PDF 讲义',
      tone: 'orange' as const,
      desc: '错因分类复盘、双模讲题回看与出版级纸质速查讲义导出',
      to: '/wrong',
    },
  ];

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-6">
      {/* 顶部双学习模式切换头：日常同步学 ⇄ 考前冲刺 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-pill bg-primary-soft px-3 py-1 text-xs font-bold text-primary">
            <span>✨ 你好，{me?.name ?? '同学'}</span>
            <span className="opacity-60">·</span>
            <span>智学工坊</span>
          </div>
          <span className="text-xs text-ink-2">
            {workspaceMode === 'sprint'
              ? '考前冲刺模式：圈定考试章节、自检考点把握度，一键联动摸底、速查讲义与错题清册'
              : '日常同步学模式：秒搜知识点与交互动画，紧跟今日记忆闪卡与薄弱续学流'}
          </span>
        </div>

        <div
          role="tablist"
          aria-label="学习模式切换"
          className="inline-flex rounded-pill border border-line bg-card p-1 shadow-card"
        >
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === 'daily'}
            onClick={() => switchWorkspaceMode('daily')}
            className={`min-h-touch rounded-pill px-4 text-[13px] font-bold transition-all ${
              workspaceMode === 'daily'
                ? 'bg-primary text-card shadow-btn-sm'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            📚 日常同步学
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === 'sprint'}
            onClick={() => switchWorkspaceMode('sprint')}
            className={`min-h-touch rounded-pill px-4 text-[13px] font-bold transition-all ${
              workspaceMode === 'sprint'
                ? 'bg-primary text-card shadow-btn-sm'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            🎯 考前冲刺
          </button>
        </div>
      </div>

      {workspaceMode === 'sprint' ? (
        <ExamSprintPanel
          userId={me?.id}
          catalog={catalog}
          catalogErr={catalogErr}
          onRetryCatalog={retryCatalog}
          reportMastery={report?.mastery}
        />
      ) : (
        <>
          {/* 顶部居中 Hyperknow 风格 Hero 探索卡 */}
          <section className="rounded-lg border border-line bg-card p-6 shadow-card lg:px-10 lg:py-8">
            <div className="mx-auto max-w-[780px] text-center">
              <h1 className="text-[24px] font-extrabold tracking-tight text-ink sm:text-[28px]">
                一个工坊搞定所有个人学习
              </h1>
          <p className="mt-1.5 text-[13.5px] text-ink-2">
            秒搜学科知识点与 {animCountLabel} 个数理化交互动画，或随时向小启发起一对一启发提问
          </p>

          {/* 模式切换胶囊 */}
          <div
            role="tablist"
            aria-label="探索台模式切换"
            className="mx-auto mt-5 inline-flex rounded-pill border border-line bg-bg p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={heroMode === 'search'}
              onClick={() => setHeroMode('search')}
              className={`min-h-touch rounded-pill px-5 text-[13.5px] font-bold transition-all ${
                heroMode === 'search'
                  ? 'bg-primary text-card shadow-btn-sm'
                  : 'text-ink-2 hover:text-ink'
              }`}
            >
              🔍 搜知识点 / 动画
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={heroMode === 'ask'}
              onClick={() => setHeroMode('ask')}
              className={`min-h-touch rounded-pill px-5 text-[13.5px] font-bold transition-all ${
                heroMode === 'ask'
                  ? 'bg-violet text-card shadow-tab'
                  : 'text-ink-2 hover:text-violet'
              }`}
            >
              ✨ 直接问小启
            </button>
          </div>
        </div>

        {/* 模式 A：即时搜索知识点 & 交互动画 */}
        {heroMode === 'search' ? (
          <div className="mx-auto mt-5 max-w-[780px]">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="输入知识点、章节或动画关键词（如 二次函数、浮力、欧姆定律）…"
                  aria-label="搜索知识点或交互动画"
                  className="min-h-touch w-full rounded-[12px] border-[1.5px] border-line bg-bg/50 px-4 pr-16 text-sm text-ink outline-none transition-all focus:border-primary focus:bg-card"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-pill px-2 py-1 text-xs font-semibold text-ink-3 hover:bg-bg hover:text-ink"
                  >
                    清空
                  </button>
                )}
              </div>
              <Button
                variant="primary"
                className="min-h-touch shrink-0"
                onClick={() =>
                  navigate(
                    trimmedQuery
                      ? `/knowledge?q=${encodeURIComponent(trimmedQuery)}`
                      : '/knowledge',
                  )
                }
              >
                去知识全景查找 →
              </Button>
            </div>

            {/* 快捷专题胶囊 */}
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs font-semibold text-ink-3">热门探索：</span>
              {QUICK_TOPICS.map((topic) => {
                const active = trimmedQuery === topic;
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => setQuery(active ? '' : topic)}
                    className={`rounded-pill border px-3 py-1 text-xs font-semibold transition-all ${
                      active
                        ? 'border-primary bg-primary-soft text-primary'
                        : 'border-line bg-card text-ink-2 hover:border-primary hover:text-primary'
                    }`}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>

            {/* 数据源加载异常提示（不吞错） */}
            {(catalogErr || animErr) && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-orange/35 bg-orange-soft/60 px-3.5 py-2 text-xs text-orange">
                <span>
                  {catalogErr ?? animErr}，部分实时检索结果暂不可用
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (catalogErr) retryCatalog();
                    if (animErr) setAnimReload((n) => n + 1);
                  }}
                  className="font-bold underline"
                >
                  重试加载
                </button>
              </div>
            )}

            {/* 即时检索结果浮层区 */}
            {trimmedQuery && (
              <div className="mt-4 rounded-lg border border-line bg-bg/50 p-4 text-left">
                {catalog === null && animTemplates === null ? (
                  <Skeleton className="h-16" lines={2} />
                ) : matchedNodes.length === 0 && matchedAnims.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 py-4 text-center">
                    <div className="text-sm font-semibold text-ink-2">
                      暂未直接匹配到「{trimmedQuery}」的目录条目
                    </div>
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button
                        variant="primary"
                        className="min-h-touch !border-violet !bg-violet"
                        onClick={() => openAskXiaoqi(`请帮我讲清「${trimmedQuery}」的核心概念和常见考法`)}
                      >
                        ✨ 直接让小启讲解「{trimmedQuery}」
                      </Button>
                      <Button
                        className="min-h-touch"
                        onClick={() => navigate(`/knowledge?q=${encodeURIComponent(trimmedQuery)}`)}
                      >
                        去知识全景深度检索
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    {matchedNodes.length > 0 && (
                      <div>
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-ink-2">
                            📚 匹配的知识点（{matchedNodes.length}）
                          </span>
                          <button
                            type="button"
                            onClick={() => navigate(`/knowledge?q=${encodeURIComponent(trimmedQuery)}`)}
                            className="text-xs font-semibold text-primary hover:underline"
                          >
                            前往知识全景查看全部 →
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {matchedNodes.map((n) => (
                            <button
                              key={n.nodeId}
                              type="button"
                              onClick={() => navigate(`/kp/${n.nodeId}`)}
                              className="min-h-touch inline-flex items-center gap-2 rounded-[10px] border border-line bg-card px-3 py-1.5 text-left text-xs transition-all hover:border-primary hover:bg-primary-soft/50"
                            >
                              <Tag tone="primary">{n.subject}</Tag>
                              <span className="font-bold text-ink">{n.name}</span>
                              {n.hasPublishedLesson && <Tag tone="violet">微课</Tag>}
                              {n.mastery != null && (
                                <span className="tabular-nums font-semibold text-ink-3">
                                  {n.mastery}%
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {matchedAnims.length > 0 && (
                      <div className={matchedNodes.length > 0 ? 'border-t border-line pt-3' : undefined}>
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-ink-2">
                            🎬 匹配的交互动画（{matchedAnims.length}）
                          </span>
                          <button
                            type="button"
                            onClick={() => navigate('/animations')}
                            className="text-xs font-semibold text-primary hover:underline"
                          >
                            浏览全部 {animCountLabel} 动画 →
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {matchedAnims.map((tpl) => (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() => navigate(`/animations?t=${encodeURIComponent(tpl.id)}`)}
                              className="min-h-touch inline-flex items-center gap-2 rounded-[10px] border border-line bg-card px-3 py-1.5 text-left text-xs transition-all hover:border-violet hover:bg-violet-soft/50"
                            >
                              <Tag tone="violet">{tpl.subject}</Tag>
                              <span className="font-bold text-ink">{tpl.title}</span>
                              <span className="text-ink-3">· {tpl.module}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* 模式 B：直接问小启 */
          <div className="mx-auto mt-5 max-w-[780px]">
            <form onSubmit={handleAskSubmit} className="flex flex-col gap-2 sm:flex-row">
              <input
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                placeholder="把卡壳的概念、公式推导或错题思路直接告诉小启…"
                aria-label="向小启提问"
                className="min-h-touch flex-1 rounded-[12px] border-[1.5px] border-violet/45 bg-violet-soft/30 px-4 text-sm text-ink outline-none transition-all focus:border-violet focus:bg-card"
              />
              <Button
                type="submit"
                variant="primary"
                disabled={!aiInput.trim()}
                className="min-h-touch shrink-0 !border-violet !bg-violet"
              >
                ✨ 立即问小启
              </Button>
            </form>

            <div className="mt-3.5 flex flex-col gap-2">
              <div className="text-center text-xs font-semibold text-ink-3">
                点击下方任意学习问题，立即呼出小启启发讲解：
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTED_AI_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => openAskXiaoqi(prompt)}
                    className="min-h-touch rounded-pill border border-violet/30 bg-violet-soft/60 px-3.5 py-1.5 text-xs font-semibold text-violet transition-all hover:border-violet hover:bg-violet hover:text-card"
                  >
                    ✦ {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 下方双栏：今日个人学习流 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 左栏：今日科学记忆卡预览 + 薄弱知识点与续学推荐 */}
        <div className="flex flex-col gap-5 lg:col-span-7">
          {/* 今日科学记忆卡预览 */}
          <Card
            title={
              <span className="flex items-center gap-2">
                <span>🧠 今日科学记忆卡</span>
                {flashcards && (
                  <Tag tone={flashcards.dueCount > 0 ? 'orange' : 'green'}>
                    {flashcards.dueCount > 0 ? `待复习 ${flashcards.dueCount} 张` : '今日已清空'}
                  </Tag>
                )}
              </span>
            }
            extra={
              <button
                type="button"
                onClick={() => navigate('/review?tab=flashcards')}
                className="font-semibold text-primary hover:underline"
              >
                进入复习 →
              </button>
            }
          >
            {!flashcardEnabled ? (
              <EmptyState
                icon="🧠"
                text="当前账号暂未开启科学记忆卡"
                hint="你仍可通过知识全景与诊断中心开展自主学习"
                className="py-8"
              />
            ) : flashErr ? (
              <EmptyState
                icon="⚠"
                text="今日记忆卡加载失败"
                hint={flashErr}
                className="py-8"
                action={
                  <Button
                    variant="primary"
                    className="min-h-touch"
                    onClick={() => setFlashReload((n) => n + 1)}
                  >
                    重新加载
                  </Button>
                }
              />
            ) : !flashcards ? (
              <Skeleton className="h-24" lines={3} />
            ) : !firstFlashcard ? (
              <EmptyState
                icon="🎉"
                text="今日待复习记忆卡已全部完成"
                hint="系统会根据遗忘曲线在最佳记忆临界点再次提醒你"
                className="py-8"
                action={
                  <Button
                    className="min-h-touch"
                    onClick={() => navigate('/review?tab=flashcards')}
                  >
                    查看复习队列
                  </Button>
                }
              />
            ) : (
              <div className="flex flex-col gap-3.5">
                <div className="rounded-md border border-line bg-bg/60 p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Tag tone="primary">{firstFlashcard.subject}</Tag>
                      <Tag tone={firstFlashcard.cardKind === 'wrong_question' ? 'orange' : 'violet'}>
                        {firstFlashcard.cardKind === 'wrong_question' ? '错题记忆卡' : '概念闪卡'}
                      </Tag>
                      <span className="text-xs font-bold text-ink">{firstFlashcard.kpName}</span>
                    </div>
                    <span className="text-xs tabular-nums text-ink-3">
                      已复习 {firstFlashcard.reps} 次
                    </span>
                  </div>
                  <div className="line-clamp-3 text-[13.5px] leading-6 text-ink">
                    <TexText src={firstFlashcard.frontText} />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-ink-2">
                    共 <b className="tabular-nums text-ink">{flashcards.dueCount}</b> 张卡片等待今日巩固，预计 3~5 分钟
                  </span>
                  <Button
                    variant="primary"
                    className="min-h-touch"
                    onClick={() => navigate('/review?tab=flashcards')}
                  >
                    开始今日闪卡复习 →
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {/* 薄弱知识点与续学推荐 */}
          <Card
            title="🎯 薄弱知识点与续学推荐"
            extra={
              <button
                type="button"
                onClick={() => navigate('/knowledge')}
                className="font-semibold text-primary hover:underline"
              >
                全部图谱 →
              </button>
            }
          >
            {reportErr && catalogErr ? (
              <EmptyState
                icon="⚠"
                text="推荐知识点加载失败"
                hint={reportErr}
                className="py-8"
                action={
                  <Button
                    variant="primary"
                    className="min-h-touch"
                    onClick={() => {
                      setReportReload((n) => n + 1);
                      retryCatalog();
                    }}
                  >
                    重新加载
                  </Button>
                }
              />
            ) : report === null && catalog === null ? (
              <Skeleton className="h-32" lines={4} />
            ) : focusRecommendations.length === 0 ? (
              <EmptyState
                icon="📚"
                text="暂无个性化推荐记录"
                hint="去知识全景挑一个章节开始学习，或做一次自适应摸底吧"
                className="py-8"
                action={
                  <Button variant="primary" className="min-h-touch" onClick={() => navigate('/knowledge')}>
                    探索知识全景
                  </Button>
                }
              />
            ) : (
              <div className="flex flex-col gap-2.5">
                {focusRecommendations.map((item) => (
                  <button
                    key={item.nodeId}
                    type="button"
                    onClick={() => navigate(`/kp/${item.nodeId}`)}
                    className="min-h-touch flex w-full flex-col gap-2 rounded-[12px] border border-line bg-card px-4 py-3 text-left transition-all hover:border-primary hover:bg-primary-soft/30"
                  >
                    <div className="flex w-full flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        {item.subject && <Tag tone="primary">{item.subject}</Tag>}
                        <span className="truncate text-[14px] font-bold text-ink">{item.name}</span>
                        {item.hasLesson && <Tag tone="violet">双模微课</Tag>}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Tag tone={masteryTone(item.mastery)}>
                          {item.mastery != null ? `掌握 ${item.mastery}%` : item.reason}
                        </Tag>
                        <span className="text-xs font-semibold text-primary">去学习 ›</span>
                      </div>
                    </div>

                    <div className="flex w-full items-center gap-3">
                      {item.mastery != null ? (
                        <>
                          <ProgressBar className="flex-1" value={item.mastery} />
                          <span className="shrink-0 text-xs tabular-nums text-ink-3">
                            {item.sampleCount != null ? `${item.sampleCount} 题样本` : item.reason}
                          </span>
                        </>
                      ) : (
                        <span className="text-xs text-ink-3">
                          {item.chapter ? `${item.chapter} · ` : ''}
                          {item.reason}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* 右栏：4 张清爽工坊入口卡 + 本周学习进度 */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {WORKSHOP_CARDS.map((card) => (
              <button
                key={card.to}
                type="button"
                onClick={() => navigate(card.to)}
                className="flex flex-col justify-between gap-3 rounded-lg border border-line bg-card p-4 text-left shadow-card transition-all hover:-translate-y-0.5 hover:border-primary"
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <span
                    aria-hidden
                    className="flex h-10 w-10 items-center justify-center rounded-[11px] bg-bg text-lg"
                  >
                    {card.icon}
                  </span>
                  <Tag tone={card.tone}>{card.badge}</Tag>
                </div>
                <div>
                  <div className="text-[14.5px] font-extrabold text-ink">{card.title}</div>
                  <p className="mt-1 text-xs leading-5 text-ink-2">{card.desc}</p>
                </div>
                <div className="text-xs font-semibold text-primary">进入模块 →</div>
              </button>
            ))}
          </div>

          {/* 本周学习进度条 */}
          <Card title="📈 本周自主学习进度">
            {reportErr ? (
              <EmptyState
                icon="⚠"
                text="本周进度加载失败"
                hint={reportErr}
                className="py-6"
                action={
                  <Button
                    variant="primary"
                    className="min-h-touch"
                    onClick={() => setReportReload((n) => n + 1)}
                  >
                    重新加载
                  </Button>
                }
              />
            ) : !report ? (
              <Skeleton className="h-28" lines={3} />
            ) : (
              <div className="flex flex-col gap-4">
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <span className="text-xs font-semibold text-ink-2">本周自测练习目标</span>
                    <span className="text-xs font-bold tabular-nums text-ink">
                      {weekAnswered} / {weekTarget} 题（{weekProgressPct}%）
                    </span>
                  </div>
                  <ProgressBar value={weekProgressPct} tone={weekProgressPct >= 80 ? 'green' : 'primary'} />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-md border border-line bg-bg/60 p-3">
                    <div className="text-[11.5px] text-ink-3">本周正确率</div>
                    <div className="mt-1 text-[18px] font-extrabold tabular-nums text-green">
                      {formatRate(report.weekStats.correctRate)}
                    </div>
                  </div>
                  <div className="rounded-md border border-line bg-bg/60 p-3">
                    <div className="text-[11.5px] text-ink-3">累计学习时长</div>
                    <div className="mt-1 text-[18px] font-extrabold tabular-nums text-primary">
                      {formatDuration(report.weekStats.studySec)}
                    </div>
                  </div>
                  <div className="rounded-md border border-line bg-bg/60 p-3">
                    <div className="text-[11.5px] text-ink-3">已测知识点</div>
                    <div className="mt-1 text-[18px] font-extrabold tabular-nums text-ink">
                      {report.mastery.length} 个
                    </div>
                  </div>
                  <div className="rounded-md border border-line bg-bg/60 p-3">
                    <div className="text-[11.5px] text-ink-3">待消灭错题</div>
                    <div className="mt-1 text-[18px] font-extrabold tabular-nums text-orange">
                      {report.weekStats.wrongOpenCount} 题
                    </div>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>
        </>
      )}

      {/* 全局小启伴学抽屉（由探索台直接问小启触发） */}
      <AiTutorDrawer
        open={tutorCtx != null}
        context={tutorCtx}
        onClose={() => setTutorCtx(null)}
      />
    </div>
  );
}
