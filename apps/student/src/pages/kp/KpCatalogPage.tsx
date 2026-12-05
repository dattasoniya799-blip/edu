/**
 * 章节微课与考点精讲目录（/kp）
 * 支持按学科、年级、章节三级引导筛选，章节较多时默认按章折叠呈现结构化课程大纲，避免海量卡片平铺堆砌。
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { StudentKpCatalogItemDto } from '@jingyun/contracts';
import { Button, Card, EmptyState, Skeleton, Tag } from '@jingyun/ui';
import { api, errorMessage, type GetData } from '../../api';

const DEFAULT_SUBJECTS = ['数学', '物理', '化学'];
const CATALOG_LIMIT = 300;
const CHAPTER_PILL_COLLAPSE_THRESHOLD = 8;

type CatalogData = GetData<'/student/kp/catalog'>;
type ChapterSummary = NonNullable<CatalogData['chapters']>[number];

function masteryTone(mastery: number | null): 'green' | 'primary' | 'orange' | 'red' | 'gray' {
  if (mastery == null) return 'gray';
  if (mastery >= 80) return 'green';
  if (mastery >= 60) return 'primary';
  if (mastery >= 40) return 'orange';
  return 'red';
}

function formatStars(stars: number | null): string | null {
  if (!stars || stars <= 0) return null;
  const clamped = Math.min(5, Math.max(1, Math.round(stars)));
  return '★'.repeat(clamped) + '☆'.repeat(5 - clamped);
}

function deriveChaptersFromItems(list: StudentKpCatalogItemDto[]): ChapterSummary[] {
  const map = new Map<string, ChapterSummary>();
  for (const it of list) {
    const g = it.grade?.trim() || null;
    const ch = it.chapter?.trim() || '核心专题';
    const key = `${g ?? ''}||${ch}`;
    const prev = map.get(key);
    if (prev) prev.count += 1;
    else map.set(key, { grade: g, chapter: ch, count: 1 });
  }
  return [...map.values()];
}

export function KpCatalogPage() {
  const navigate = useNavigate();
  const [subject, setSubject] = useState<string>('');
  const [grade, setGrade] = useState<string>('');
  const [chapter, setChapter] = useState<string>('');
  const [showAllChapterPills, setShowAllChapterPills] = useState(false);
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});
  const [kwInput, setKwInput] = useState('');
  const [appliedKw, setAppliedKw] = useState('');
  const [subjects, setSubjects] = useState<string[]>(DEFAULT_SUBJECTS);
  const [chaptersMeta, setChaptersMeta] = useState<ChapterSummary[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [items, setItems] = useState<StudentKpCatalogItemDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    setItems(null);
    setError(null);
    api.get('/student/kp/catalog', {
      query: {
        ...(subject ? { subject } : {}),
        ...(grade ? { grade } : {}),
        ...(chapter ? { chapter } : {}),
        ...(appliedKw ? { keyword: appliedKw } : {}),
        limit: CATALOG_LIMIT,
      },
    })
      .then((r) => {
        if (!alive) return;
        if (Array.isArray(r.data.subjects) && r.data.subjects.length > 0) {
          setSubjects(r.data.subjects);
        }
        if (Array.isArray(r.data.chapters) && (!grade && !chapter || chaptersMeta.length === 0)) {
          setChaptersMeta(r.data.chapters);
        } else if (!grade && !chapter && !Array.isArray(r.data.chapters)) {
          setChaptersMeta(deriveChaptersFromItems(r.data.items));
        }
        setTotal(typeof r.data.total === 'number' ? r.data.total : r.data.items.length);
        setItems(r.data.items);
        setExpandedChapters({});
      })
      .catch((e) => {
        if (!alive) return;
        setError(errorMessage(e, '知识库加载失败，请重试'));
      });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject, grade, chapter, appliedKw, reload]);

  const grades = useMemo(
    () => [...new Set(chaptersMeta.map((c) => c.grade).filter((g): g is string => !!g))],
    [chaptersMeta],
  );

  const visibleChapters = useMemo(() => {
    const filtered = grade ? chaptersMeta.filter((c) => c.grade === grade) : chaptersMeta;
    const agg = new Map<string, { chapter: string; grade: string | null; count: number }>();
    for (const c of filtered) {
      const prev = agg.get(c.chapter);
      if (prev) prev.count += c.count;
      else agg.set(c.chapter, { chapter: c.chapter, grade: c.grade, count: c.count });
    }
    return [...agg.values()];
  }, [chaptersMeta, grade]);

  const displayedChapterPills = useMemo(() => {
    if (showAllChapterPills || visibleChapters.length <= CHAPTER_PILL_COLLAPSE_THRESHOLD) {
      return visibleChapters;
    }
    const base = visibleChapters.slice(0, CHAPTER_PILL_COLLAPSE_THRESHOLD);
    if (chapter && !base.some((c) => c.chapter === chapter)) {
      const picked = visibleChapters.find((c) => c.chapter === chapter);
      if (picked) base.push(picked);
    }
    return base;
  }, [visibleChapters, showAllChapterPills, chapter]);

  const grouped = useMemo(() => {
    const map = new Map<string, StudentKpCatalogItemDto[]>();
    for (const it of items ?? []) {
      const ch = it.chapter?.trim() || '核心专题';
      const list = map.get(ch) ?? [];
      list.push(it);
      map.set(ch, list);
    }
    return [...map.entries()];
  }, [items]);

  const autoExpandAll = grouped.length <= 4 || Boolean(chapter) || Boolean(appliedKw);
  const isChapterOpen = (ch: string, idx: number): boolean => {
    if (ch in expandedChapters) return expandedChapters[ch];
    if (autoExpandAll) return true;
    return idx === 0;
  };
  const toggleChapterOpen = (ch: string, idx: number) => {
    const cur = isChapterOpen(ch, idx);
    setExpandedChapters((prev) => ({ ...prev, [ch]: !cur }));
  };

  const selectSubject = (nextSubject: string) => {
    setSubject(nextSubject);
    setGrade('');
    setChapter('');
    setShowAllChapterPills(false);
    setChaptersMeta([]);
  };

  const selectGrade = (nextGrade: string) => {
    setGrade(nextGrade);
    setChapter('');
    setShowAllChapterPills(false);
  };

  const submitSearch = () => setAppliedKw(kwInput.trim());
  const clearSearch = () => {
    setKwInput('');
    setAppliedKw('');
  };
  const resetAllFilters = () => {
    selectSubject('');
    clearSearch();
  };

  const displayTotal = total ?? items?.length ?? 0;
  const isTruncated = items != null && displayTotal > items.length;

  return (
    <div className="mx-auto max-w-[1160px]">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[21px] font-extrabold text-ink">章节微课与考点精讲</h2>
            {items != null && (
              <Tag tone="primary">共 {displayTotal} 个知识点</Tag>
            )}
          </div>
          <p className="mt-1 text-[13px] text-ink-2">
            课前预习与课后靶向查漏补缺 · 按章节目录进入「动态课件 + AI 演算白板」双模精讲微课与母题自测
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={kwInput}
            placeholder="搜索考点名称 / 章节…"
            aria-label="搜索知识点"
            onChange={(e) => setKwInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') submitSearch(); }}
            className="min-h-touch w-56 rounded-[10px] border-[1.5px] border-line bg-card px-3 text-[13px] text-ink outline-none transition-all focus:border-primary"
          />
          <Button variant="primary" className="min-h-touch" onClick={submitSearch}>
            搜索
          </Button>
          {(appliedKw || kwInput) && (
            <Button className="min-h-touch" onClick={clearSearch}>
              清空
            </Button>
          )}
        </div>
      </div>

      {/* 学科 + 年级 + 章节筛选栏 */}
      <div className="mb-5 flex flex-col gap-3 rounded-lg border border-line bg-card p-4 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-10 shrink-0 text-xs font-semibold text-ink-3">学科</span>
          <button
            type="button"
            aria-pressed={subject === ''}
            onClick={() => selectSubject('')}
            className={`min-h-touch rounded-pill border-[1.5px] px-4 text-[13px] font-semibold transition-all ${
              subject === ''
                ? 'border-primary bg-primary text-card shadow-btn-sm'
                : 'border-line bg-card text-ink-2 hover:border-ink-3'
            }`}
          >
            全部学科
          </button>
          {subjects.map((s) => {
            const active = subject === s;
            return (
              <button
                key={s}
                type="button"
                aria-pressed={active}
                onClick={() => selectSubject(active ? '' : s)}
                className={`min-h-touch rounded-pill border-[1.5px] px-4 text-[13px] font-semibold transition-all ${
                  active
                    ? 'border-primary bg-primary text-card shadow-btn-sm'
                    : 'border-line bg-card text-ink-2 hover:border-ink-3'
                }`}
              >
                {s}
              </button>
            );
          })}
        </div>

        {grades.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line/60 pt-3">
            <span className="w-10 shrink-0 text-xs font-semibold text-ink-3">年级</span>
            <button
              type="button"
              aria-pressed={grade === ''}
              onClick={() => selectGrade('')}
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
                  onClick={() => selectGrade(active ? '' : g)}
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

        {visibleChapters.length > 0 && (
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
              const prefix = !grade && grades.length > 1 && c.grade ? `${c.grade}·` : '';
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
                  {prefix}{c.chapter} ({c.count})
                </button>
              );
            })}
            {visibleChapters.length > CHAPTER_PILL_COLLAPSE_THRESHOLD && (
              <button
                type="button"
                onClick={() => setShowAllChapterPills((v) => !v)}
                className="min-h-touch rounded-pill border border-dashed border-primary/50 bg-primary-soft/50 px-3.5 text-xs font-semibold text-primary hover:border-primary"
              >
                {showAllChapterPills ? '收起章节列表' : `展开全部 ${visibleChapters.length} 章 ▾`}
              </button>
            )}
          </div>
        )}

        {isTruncated && items && (
          <div
            role="status"
            className="rounded-md border border-primary/30 bg-primary-soft/60 px-3.5 py-2 text-xs font-medium text-primary"
          >
            当前匹配共 {displayTotal} 个知识点，已先展示前 {items.length} 条；可点击上方具体学科、年级或章节精准浏览对应微课。
          </div>
        )}
      </div>

      {error ? (
        <Card>
          <EmptyState
            icon="⚠"
            text="知识库加载失败"
            hint={error}
            action={
              <Button variant="primary" className="min-h-touch" onClick={() => setReload((n) => n + 1)}>
                重新加载
              </Button>
            }
          />
        </Card>
      ) : !items ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-32" lines={3} />
          <Skeleton className="h-32" lines={3} />
        </div>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon="📚"
            text="暂无匹配的章节微课"
            hint="可以切换其他学科、年级/章节或清空搜索关键词试试"
            action={
              (subject || grade || chapter || appliedKw) ? (
                <Button className="min-h-touch" onClick={resetAllFilters}>
                  查看全部知识点
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {grouped.map(([ch, list], idx) => {
            const open = isChapterOpen(ch, idx);
            const lessonCount = list.filter((x) => x.hasPublishedLesson).length;
            const testedCount = list.filter((x) => x.mastery != null).length;
            return (
              <section key={ch} className="overflow-hidden rounded-lg border border-line bg-card shadow-card">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => toggleChapterOpen(ch, idx)}
                  className="min-h-touch flex w-full flex-wrap items-center justify-between gap-3 bg-bg/45 px-4 py-3.5 text-left transition-colors hover:bg-bg"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary-soft text-xs font-extrabold text-primary">
                      {open ? '▾' : '▸'}
                    </span>
                    <h3 className="text-[15px] font-extrabold text-ink">{ch}</h3>
                    <Tag tone="gray">{list.length} 节考点</Tag>
                    {lessonCount > 0 && <Tag tone="violet">🎬 {lessonCount} 节双模微课</Tag>}
                    {testedCount > 0 && <Tag tone="green">已测 {testedCount}/{list.length}</Tag>}
                  </div>
                  <span className="text-xs font-semibold text-primary">
                    {open ? '收起本章' : '展开本章微课 ›'}
                  </span>
                </button>

                {open && (
                  <div className="grid grid-cols-1 gap-3.5 border-t border-line p-4 md:grid-cols-2">
                    {list.map((it) => {
                      const starsLabel = formatStars(it.stars);
                      return (
                        <button
                          key={it.nodeId}
                          type="button"
                          onClick={() => navigate(`/kp/${it.nodeId}`)}
                          className="min-h-touch flex flex-col justify-between gap-3 rounded-lg border border-line bg-card p-4 text-left transition-all hover:border-primary hover:shadow-card"
                        >
                          <div className="flex w-full items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Tag tone="primary">{it.subject}</Tag>
                                {it.grade && <Tag tone="gray">{it.grade}</Tag>}
                                {it.section && <span className="text-xs font-semibold text-ink-3">{it.section}</span>}
                              </div>
                              <div className="mt-2 text-[15px] font-extrabold text-ink">{it.name}</div>
                            </div>
                            <Tag tone={masteryTone(it.mastery)} className="shrink-0">
                              {it.mastery != null ? `掌握 ${it.mastery}%` : '待练习'}
                            </Tag>
                          </div>

                          <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              {starsLabel && (
                                <span className="text-xs font-bold text-orange" title={`重要程度 ${it.stars} 星`}>
                                  {starsLabel}
                                </span>
                              )}
                              {it.hasPublishedLesson && <Tag tone="violet">🎬 双模精讲课</Tag>}
                            </div>
                            <span className="text-xs font-semibold text-primary">进入微课 ›</span>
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
