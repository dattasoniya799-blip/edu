/**
 * 《53》知识点自学目录（/kp）
 * 调用升级后的 GET /student/kp/catalog（支持 subject / grade / chapter / keyword / limit: 300），
 * 渲染学科、年级、章节三级筛选栏与总数提示，支持按章节完整浏览全部《53》知识点，不再静默截断前 200 条。
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { StudentKpCatalogItemDto } from '@jingyun/contracts';
import { Button, Card, EmptyState, Skeleton, Tag } from '@jingyun/ui';
import { api, errorMessage, type GetData } from '../../api';
import { FEATURE_GRAPH_DIAGNOSIS, useFeatures } from '../../features/FeaturesProvider';

const DEFAULT_SUBJECTS = ['数学', '物理', '化学'];
const CATALOG_LIMIT = 300;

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
  const features = useFeatures();
  const [subject, setSubject] = useState<string>('');
  const [grade, setGrade] = useState<string>('');
  const [chapter, setChapter] = useState<string>('');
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

  const selectSubject = (nextSubject: string) => {
    setSubject(nextSubject);
    setGrade('');
    setChapter('');
    setChaptersMeta([]);
  };

  const selectGrade = (nextGrade: string) => {
    setGrade(nextGrade);
    setChapter('');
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
    <div className="mx-auto max-w-[1040px]">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[21px] font-extrabold text-ink">《53》知识库自学中心</h2>
            {items != null && (
              <Tag tone="primary">共 {displayTotal} 个知识点</Tag>
            )}
          </div>
          <p className="mt-1 text-[13px] text-ink-2">
            按年级与章节梳理数理化高频核心条目 · 点开可看「动态 PPT + AI 演算白板」双模精讲与典例自测
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            value={kwInput}
            placeholder="搜索知识点名称 / 章节…"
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

      {/* 🧭 Graph-CAT 极速知识摸底入口 */}
      {features.has(FEATURE_GRAPH_DIAGNOSIS) && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-lg border-[1.5px] border-violet/30 bg-violet-soft/60 p-4">
          <div className="min-w-0 flex-1">
            <div className="text-[14.5px] font-extrabold text-ink">🧭 12 分钟极速知识摸底（Graph-CAT）</div>
            <p className="mt-0.5 text-xs text-ink-2">
              不确定从哪一章开始学？支持按全学科或指定章节做自适应诊断，直接定位薄弱基础并跳转精讲
            </p>
          </div>
          <Button
            variant="primary"
            className="min-h-touch shrink-0 !border-violet !bg-violet"
            onClick={() => navigate('/diagnosis')}
          >
            进入知识摸底
          </Button>
        </div>
      )}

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
            {visibleChapters.map((c) => {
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
          </div>
        )}

        {isTruncated && items && (
          <div
            role="status"
            className="rounded-md border border-primary/30 bg-primary-soft/60 px-3.5 py-2 text-xs font-medium text-primary"
          >
            当前匹配共 {displayTotal} 个知识点，已先展示前 {items.length} 条；可点击上方具体年级或章节完整浏览该章全部条目。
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
            text="暂无匹配的《53》知识点"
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
        <div className="flex flex-col gap-6">
          {grouped.map(([ch, list]) => (
            <section key={ch}>
              <div className="mb-3 flex items-center gap-2">
                <h3 className="text-[15px] font-bold text-ink">{ch}</h3>
                <span className="text-xs font-semibold text-ink-3">{list.length} 个核心条目</span>
              </div>
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {list.map((it) => {
                  const starsLabel = formatStars(it.stars);
                  return (
                    <button
                      key={it.nodeId}
                      type="button"
                      onClick={() => navigate(`/kp/${it.nodeId}`)}
                      className="min-h-touch flex flex-col justify-between gap-3 rounded-lg border border-line bg-card p-4 text-left shadow-card transition-all hover:border-primary"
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
                          {it.mastery != null ? `掌握 ${it.mastery}%` : '未测'}
                        </Tag>
                      </div>

                      <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {starsLabel && (
                            <span className="text-xs font-bold text-orange" title={`考频星级 ${it.stars} 星`}>
                              {starsLabel}
                            </span>
                          )}
                          {it.hasPublishedLesson && <Tag tone="violet">🎬 双模精讲课</Tag>}
                        </div>
                        <span className="text-xs font-semibold text-primary">进入学习 ›</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
