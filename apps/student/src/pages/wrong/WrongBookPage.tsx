/**
 * 错题本(原型 s-wrong 段):状态 Tab(待消灭/已消灭) + 分页 + 错因筛选 + 列表/解析折叠 + 重做单题 + 一键重练全部
 * 重做对 2 次自动移出(消灭);分页保证第 51+ 道错题绝不截断隐藏
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ErrorCause, HandoutPaperSize, HandoutPdfResultDto, WrongStatus } from '@jingyun/contracts';
import { Button, Card, EmptyState, Skeleton, useToast } from '@jingyun/ui';
import { api, errorMessage } from '../../api';
import { HandoutPdfBanner } from '../../components/HandoutPdfBanner';
import { ERROR_CAUSES, ERROR_CAUSE_LABEL } from './causes';
import { WrongItemCard } from './WrongItemCard';
import { deriveSubjects, filterBySubject, type WrongBookItemView } from './subjects';

const PAGE_SIZE = 20;

export function WrongBookPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [statusTab, setStatusTab] = useState<WrongStatus>('open');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<WrongBookItemView[] | null>(null);
  const [error, setError] = useState(false); // REV-front #2:加载失败别停在骨架(可重试)
  const [reload, setReload] = useState(0);
  const [subject, setSubject] = useState<string | null>(null); // FIX3 问题5:学科筛选(null=全部)
  const [causeFilter, setCauseFilter] = useState<ErrorCause | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savingCauseQid, setSavingCauseQid] = useState<number | null>(null);
  const [paperSize, setPaperSize] = useState<HandoutPaperSize>('A4');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfResult, setPdfResult] = useState<HandoutPdfResultDto | null>(null);
  // M4 配套:存在已提交未出分(myAttempt.status='submitted')的作业 → 提示出分后错题自动收进来
  const [pendingGrading, setPendingGrading] = useState(false);

  useEffect(() => {
    // 契约 WrongBookItem 暂无 subject(见 README 契约变更申请 FIX3-1);view 容忍缺失,mock 先行附带
    let alive = true;
    setItems(null);
    setError(false);
    api.get('/student/wrong-book', { query: { page, size: PAGE_SIZE, status: statusTab } })
      .then((r) => {
        if (!alive) return;
        const list = r.data.items as WrongBookItemView[];
        setItems(list);
        setTotal(typeof r.data.total === 'number' ? r.data.total : list.length);
      })
      .catch(() => {
        if (alive) setError(true);
      });
    return () => { alive = false; };
  }, [page, statusTab, reload]);

  useEffect(() => {
    // 复用既有契约接口判定「待出分」,不发明新接口;失败静默(提示属锦上添花)
    api.get('/student/assignments', { query: { status: 'all' } })
      .then((r) => setPendingGrading(r.data.some((a) => a.myAttempt?.status === 'submitted')))
      .catch(() => setPendingGrading(false));
  }, [reload]);

  const currentItems = useMemo(
    () => (items ?? []).filter((w) => !w.status || w.status === statusTab),
    [items, statusTab],
  );
  // 后端只允许客观题重做:全部待消灭均为解答题(主观题)时,「一键重练全部」预禁用
  const allSolution = useMemo(
    () => statusTab === 'open' && currentItems.length > 0 && currentItems.every((w) => w.type === 'solution'),
    [statusTab, currentItems],
  );
  // 学科分组:≥2 学科才显示筛选,单科优雅退化(对照原型单科口径)
  const subjects = useMemo(() => deriveSubjects(currentItems), [currentItems]);
  const bySubject = useMemo(
    () => filterBySubject(currentItems, subjects.length > 1 ? subject : null),
    [currentItems, subjects, subject],
  );
  const causeCounts = useMemo(() => {
    const m: Record<ErrorCause, number> = { reading: 0, concept: 0, calculation: 0, method: 0 };
    for (const w of bySubject) {
      if (w.errorCause && w.errorCause in m) m[w.errorCause] += 1;
    }
    return m;
  }, [bySubject]);
  const tagCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const w of bySubject) for (const t of w.errorTags) m.set(t, (m.get(t) ?? 0) + 1);
    return [...m.entries()];
  }, [bySubject]);
  const visible = bySubject.filter((w) => {
    if (causeFilter && w.errorCause !== causeFilter) return false;
    if (filter && !w.errorTags.includes(filter)) return false;
    return true;
  });
  const pickSubject = (s: string | null) => { setSubject(s); setCauseFilter(null); setFilter(null); }; // 切学科重置错因筛选
  const switchStatusTab = (next: WrongStatus) => {
    if (next === statusTab) return;
    setStatusTab(next);
    setPage(1);
    setSubject(null);
    setCauseFilter(null);
    setFilter(null);
  };
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const selectCause = async (questionId: number, cause: ErrorCause) => {
    const prev = items;
    if (!prev) return;
    const target = prev.find((w) => w.questionId === questionId);
    if (target?.errorCauseBy === 'teacher') {
      toast('教师已定因，不可覆盖');
      return;
    }
    setItems((cur) =>
      cur?.map((w) =>
        w.questionId === questionId ? { ...w, errorCause: cause, errorCauseBy: 'student' } : w,
      ) ?? null,
    );
    setSavingCauseQid(questionId);
    try {
      await api.put('/student/wrong-book/cause', { body: { questionId, cause } });
      toast(`已标记错因：${ERROR_CAUSE_LABEL[cause]}`);
    } catch (e) {
      setItems(prev);
      toast(errorMessage(e, '保存错因失败'));
    } finally {
      setSavingCauseQid(null);
    }
  };

  const go = (a: { id: number }) => navigate(`/homework/${a.id}`);

  const redoOne = async (id: number) => {
    setBusy(true);
    try {
      const r = await api.post('/student/wrong-book/{id}/redo', { params: { id } });
      go(r.data);
    } catch (e) {
      toast(errorMessage(e, '生成重做卷失败'));
    } finally {
      setBusy(false);
    }
  };

  const redoAll = async () => {
    setBusy(true);
    try {
      const r = await api.post('/student/wrong-book/redo-all');
      go(r.data);
    } catch (e) {
      toast(errorMessage(e, '生成重练卷失败'));
    } finally {
      setBusy(false);
    }
  };

  const exportWrongBooklet = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const selectedSubject = subjects.length > 1 ? subject : null;
      const r = await api.post('/handouts/pdf', {
        body: {
          kind: 'student_wrong_booklet',
          subject: selectedSubject || undefined,
          paperSize,
        },
      });
      setPdfResult(r.data);
      toast(`错题周清册 PDF 已生成（共 ${r.data.pageCount} 页）`, { variant: 'success' });
    } catch (e) {
      toast(errorMessage(e, '导出错题周清册 PDF 失败'));
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="mx-auto max-w-[920px]">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[21px] font-extrabold">错题本</h2>
          <p className="mt-1 text-[13px] text-ink-2">
            {error
              ? '加载失败'
              : items
                ? statusTab === 'open'
                  ? `共 ${total} 道待消灭 · 重做对 2 次自动移出错题本`
                  : `共 ${total} 道已消灭错题`
                : '加载中…'}
          </p>
        </div>
        {statusTab === 'open' && items && currentItems.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-pill border border-line bg-card p-0.5" role="group" aria-label="纸张规格">
              {(['A4', 'B5'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  aria-pressed={paperSize === sz}
                  onClick={() => setPaperSize(sz)}
                  className={`min-h-touch rounded-pill px-3 text-xs font-semibold transition-all ${
                    paperSize === sz
                      ? 'bg-primary text-card shadow-btn-sm'
                      : 'text-ink-2 hover:text-ink'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
            <Button
              variant="secondary"
              className="min-h-touch shrink-0"
              loading={exportingPdf}
              onClick={exportWrongBooklet}
            >
              🖨 导出错题周清册 PDF
            </Button>
            <Button variant="primary" className="min-h-touch shrink-0" disabled={busy || allSolution} onClick={redoAll}
              title={allSolution ? '当前待消灭均为主观题,暂不支持重做' : undefined}>
              一键重练全部
            </Button>
          </div>
        )}
      </div>

      {/* 状态切换 Tab:待消灭 vs 已消灭 */}
      <div className="mb-4 inline-flex rounded-pill border border-line bg-card p-1 shadow-card" role="tablist" aria-label="错题状态">
        {([
          { key: 'open' as const, label: '待消灭' },
          { key: 'cleared' as const, label: '已消灭' },
        ]).map((tab) => {
          const active = statusTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchStatusTab(tab.key)}
              className={`min-h-touch rounded-pill px-4 text-[13px] font-semibold transition-all ${
                active ? 'bg-primary text-card shadow-btn-sm' : 'text-ink-2 hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {pdfResult && (
        <HandoutPdfBanner
          result={pdfResult}
          onRegenerate={exportWrongBooklet}
          regenerating={exportingPdf}
          onClose={() => setPdfResult(null)}
        />
      )}

      {error ? (
        <Card>
          <EmptyState icon="⚠" text="错题本加载失败" hint="可能是网络波动,请重试"
            action={<Button variant="primary" className="min-h-touch" onClick={() => setReload((n) => n + 1)}>重新加载</Button>} />
        </Card>
      ) : !items ? (
        <Skeleton className="h-32" lines={3} />
      ) : currentItems.length === 0 ? (
        <Card>
          {statusTab === 'open' ? (
            <EmptyState icon="✓" text="太棒了,没有待消灭的错题"
              hint={pendingGrading
                ? '有作业待老师出分,出分后错题会自动收进来'
                : '答错的题会自动收进来,重做对 2 次自动移出'} />
          ) : (
            <EmptyState icon="🎉" text="还没有已消灭的错题" hint="在「待消灭」中同一道错题重做对 2 次会自动归入这里" />
          )}
        </Card>
      ) : (
        <>
          {statusTab === 'open' && pendingGrading && (
            <div role="status" className="mb-4 rounded-lg border border-line bg-primary-soft px-4 py-3 text-[13px] text-ink-2">
              有作业待老师出分,出分后错题会自动收进来
            </div>
          )}
          {/* 学科筛选(FIX3 问题5):≥2 学科才显示,单科退化隐藏 */}
          {subjects.length > 1 && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-ink-3">学科</span>
              <FilterChip active={subject == null} label={`全部 (${currentItems.length})`} onClick={() => pickSubject(null)} />
              {subjects.map((s) => (
                <FilterChip
                  key={s}
                  active={subject === s}
                  label={`${s} (${currentItems.filter((w) => (w.subject ?? '') === s).length})`}
                  onClick={() => pickSubject(subject === s ? null : s)}
                />
              ))}
            </div>
          )}
          {statusTab === 'open' && (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="text-xs text-ink-3">错因</span>
                <FilterChip active={causeFilter == null} label={`全部 (${bySubject.length})`} onClick={() => setCauseFilter(null)} />
                {ERROR_CAUSES.map((c) => (
                  <FilterChip
                    key={c.key}
                    active={causeFilter === c.key}
                    label={`${c.label} (${causeCounts[c.key]})`}
                    onClick={() => setCauseFilter(causeFilter === c.key ? null : c.key)}
                  />
                ))}
              </div>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <span className="text-xs text-ink-3">标签</span>
                <FilterChip active={filter == null} label={`全部 (${bySubject.length})`} onClick={() => setFilter(null)} />
                {tagCounts.map(([t, n]) => (
                  <FilterChip key={t} active={filter === t} label={`${t} (${n})`} onClick={() => setFilter(filter === t ? null : t)} />
                ))}
              </div>
            </>
          )}
          <div className="flex flex-col gap-3.5">
            {visible.length === 0 ? (
              <Card><EmptyState text="该筛选条件下没有错题" /></Card>
            ) : (
              visible.map((w) => (
                <WrongItemCard
                  key={w.id}
                  item={w}
                  subjectLabel={subjects.length > 1 ? w.subject : undefined}
                  onRedo={redoOne}
                  redoing={busy}
                  onSelectCause={statusTab === 'open' ? selectCause : undefined}
                  savingCause={savingCauseQid === w.questionId}
                />
              ))
            )}
          </div>
        </>
      )}

      {!error && items != null && totalPages > 1 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-card px-4 py-2.5 shadow-card">
          <span className="text-xs tabular-nums text-ink-2">
            第 {page} / {totalPages} 页 · 共 {total} 道
          </span>
          <div className="flex items-center gap-2">
            <Button
              className="min-h-touch"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              ← 上一页
            </Button>
            <Button
              className="min-h-touch"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              下一页 →
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function FilterChip({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`min-h-touch rounded-pill border-[1.5px] px-4 text-[13px] font-semibold transition-all ${
        active ? 'border-primary bg-primary text-card shadow-btn-sm' : 'border-line bg-card text-ink-2 hover:border-ink-3'
      }`}>
      {label}
    </button>
  );
}
